import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ImageSourcePropType,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Mic, SendHorizontal, Volume2, VolumeX, X } from 'lucide-react-native';
import { COLORS, useReduceMotion, useThemeStyles } from '../constants/theme';
import { ProgramTemplate, UserProfile, WorkoutSessionLog } from '../types';
import { hapticLight, hapticSelect } from '../utils/haptics';
import {
  CHUGGER_QUICK_PROMPTS,
  ChuggerLine,
  ChuggerMood,
  getChuggerLines,
  getChuggerReply,
} from '../utils/chuggerAssistant';
import {
  hasRecordedChuggerVoice,
  loadChuggerVoiceEnabled,
  saveChuggerVoiceEnabled,
  speakChugger,
  stopChuggerSpeech,
} from '../utils/chuggerVoice';
import { useChuggerVoice } from './chugger/useChuggerVoice';

const SPRITES: Record<ChuggerMood, ImageSourcePropType> = {
  greek: require('../../assets/mascot/chugger_main.png'),
  hype: require('../../assets/mascot/chugger_hype.png'),
  party: require('../../assets/mascot/chugger_party.png'),
  idle: require('../../assets/mascot/chugger_idle.png'),
};
const BREATH_FRAMES: ImageSourcePropType[] = [
  require('../../assets/mascot/chugger_breath_1.png'),
  require('../../assets/mascot/chugger_breath_2.png'),
  require('../../assets/mascot/chugger_breath_3.png'),
  require('../../assets/mascot/chugger_breath_4.png'),
];
const TALK_FRAMES: ImageSourcePropType[] = [
  require('../../assets/mascot/chugger_talk_1.png'),
  require('../../assets/mascot/chugger_talk_2.png'),
];

const MOOD_LABEL: Record<ChuggerMood, string> = {
  greek: 'ОЛИМПИЕЦ',
  hype: 'ЗАРЯЖЕН',
  party: 'ПРАЗДНУЕТ',
  idle: 'НА ПОЗИТИВЕ',
};

export type ChuggerTab = 'workouts' | 'analytics' | 'nutrition' | 'profiles';

interface Props {
  profile: UserProfile | null;
  sessions: WorkoutSessionLog[];
  program?: ProgramTemplate | null;
  tab: ChuggerTab;
  /** Скрыть виджет (открытая тренировка, модалки). */
  hidden?: boolean;
  onAskAi?: () => void;
  onDisable?: () => void;
}

interface ChatMessage {
  id: string;
  from: 'user' | 'chugger';
  text: string;
}

const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

/** Отслеживает высоту экранной клавиатуры, чтобы диалог не прятался под ней. */
function useKeyboardOffset(): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => setOffset(e.endCoordinates?.height || 0));
    const hide = Keyboard.addListener(hideEvent, () => setOffset(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return offset;
}

/**
 * «Хирон» — плавающий помощник-качок в греческой теме (как Git Guru в правом нижнем углу).
 * Тап — мини-диалог с живыми репликами, долгое нажатие — голосовой ввод.
 * Спрайты отрендерены из design/mascot/kalos_chugger.blend (Blender 5.3, EEVEE).
 */
export const ChuggerAssistant: React.FC<Props> = React.memo(({
  profile,
  sessions,
  program,
  tab,
  hidden = false,
  onAskAi,
  onDisable,
}) => {
  const styles = useThemeStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const keyboardOffset = useKeyboardOffset();
  const bubbleWidth = Math.max(220, Math.min(318, width - 86));

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [animFrame, setAnimFrame] = useState(0);
  const [lineIndex, setLineIndex] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollView>(null);
  const replyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressRef = useRef(false);
  const sendTextRef = useRef<(text: string, opts?: { silent?: boolean }, fromVoice?: boolean) => void>(() => {});
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;
  const speakingRef = useRef(false);
  speakingRef.current = speaking;
  const openRef = useRef(false);
  openRef.current = open;
  const voiceOnRef = useRef(true);
  voiceOnRef.current = voiceOn;
  const greetingSpokenRef = useRef(false);

  const context = useMemo(
    () => ({ profile, sessions, program: program || null, tab }),
    [profile, sessions, program, tab],
  );
  const contextRef = useRef(context);
  contextRef.current = context;

  const lines: ChuggerLine[] = useMemo(
    () => getChuggerLines({ ...context }),
    [context, refreshTick],
  );
  const line: ChuggerLine = lines[lineIndex % Math.max(1, lines.length)] || {
    mood: 'greek',
    text: 'Атлет, я на связи.',
  };
  const mood: ChuggerMood = line.mood;

  // ------------------------------------------------------------------ voice input
  const handleVoiceFinal = useCallback((text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    sendTextRef.current(cleaned, {}, true);
  }, []);

  const showVoiceError = useCallback((message: string) => {
    if (!message) return;
    setThinking(false);
    setMessages((prev) => [
      ...prev.slice(-29),
      { id: uid('err'), from: 'chugger', text: `⚠️ ${message}` },
    ]);
  }, []);

  const { listening, interim, start: startVoice, stop: stopVoice } = useChuggerVoice({
    onFinal: handleVoiceFinal,
    onError: showVoiceError,
  });

  // ------------------------------------------------------------------ storage & lifecycle
  useEffect(() => {
    let mounted = true;
    loadChuggerVoiceEnabled().then((enabled) => {
      if (mounted) setVoiceOn(enabled);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setLineIndex(0);
  }, [tab]);

  useEffect(() => {
    if (hidden) {
      setOpen(false);
      try { stopVoice(); } catch {}
      void stopChuggerSpeech();
      setSpeaking(false);
    }
  }, [hidden, stopVoice]);

  useEffect(() => () => {
    if (replyTimer.current) clearTimeout(replyTimer.current);
    try { stopVoice(); } catch {}
    void stopChuggerSpeech();
  }, [stopVoice]);

  useEffect(() => {
    Animated.timing(fade, {
      toValue: open ? 1 : 0,
      duration: reduceMotion ? 0 : 190,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [open, fade, reduceMotion]);

  // idle bob
  useEffect(() => {
    if (reduceMotion) {
      bob.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob, reduceMotion]);

  // pulsing ring while listening
  useEffect(() => {
    if (!listening || reduceMotion) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 520, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 520, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulse, reduceMotion]);

  // breathing / talking frame loop (~5 fps, only when needed)
  const needsFrameLoop = !reduceMotion && !speaking && (mood === 'greek' || mood === 'idle');
  useEffect(() => {
    if (!needsFrameLoop) return;
    const id = setInterval(() => {
      setAnimFrame((f) => f + 1);
    }, 260);
    return () => clearInterval(id);
  }, [needsFrameLoop]);

  useEffect(() => {
    if (!speaking || reduceMotion) return;
    const id = setInterval(() => {
      setAnimFrame((f) => f + 1);
    }, 120);
    return () => clearInterval(id);
  }, [speaking, reduceMotion]);

  // auto-scroll chat to the newest message
  useEffect(() => {
    const id = setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 60);
    return () => clearTimeout(id);
  }, [messages.length, thinking, open]);

  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -4] });

  // ------------------------------------------------------------------ chat
  const speakReply = useCallback((text: string) => {
    if (!voiceOnRef.current) return;
    void speakChugger(text, {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
    });
  }, []);

  const sendText = useCallback((rawText: string, opts?: { silent?: boolean }, fromVoice = false) => {
    const text = (rawText || '').trim();
    if (!text) return;
    if (!fromVoice) {
      setInput('');
      hapticLight();
    }
    // stop current speech; a new reply will be voiced when ready
    void stopChuggerSpeech();
    setSpeaking(false);
    setMessages((prev) => [
      ...prev.slice(-29),
      { id: uid('u'), from: 'user', text },
    ]);
    setThinking(true);
    if (replyTimer.current) clearTimeout(replyTimer.current);
    const delay = reduceMotion ? 120 : 420;
    replyTimer.current = setTimeout(() => {
      let reply = '';
      try {
        reply = getChuggerReply(text, contextRef.current);
      } catch {
        reply = 'Что-то я задумался. Повтори, атлет?';
      }
      setMessages((prev) => [
        ...prev.slice(-29),
        { id: uid('c'), from: 'chugger', text: reply },
      ]);
      setThinking(false);
      if (!opts?.silent) speakReply(reply);
    }, delay);
  }, [reduceMotion, speakReply]);

  sendTextRef.current = sendText;

  const handleOpen = useCallback(() => {
    hapticSelect();
    setOpen(true);
    if (messagesRef.current.length === 0) {
      let greeting = 'Здорово, атлет! Я Хирон — твой тренер-олимпиец. Спрашивай или жми на микрофон.';
      try {
        const pool = getChuggerLines({ ...contextRef.current });
        // При включённом голосе выбираем приветствие, для которого есть записанная озвучка.
        const voiced = voiceOnRef.current ? pool.filter((l) => hasRecordedChuggerVoice(l.text)) : [];
        const pickFromPool = voiced.length ? voiced : pool;
        greeting = pickFromPool[Math.floor(Math.random() * pickFromPool.length)]?.text || greeting;
      } catch {
        // keep default greeting
      }
      setMessages([{ id: uid('c'), from: 'chugger', text: greeting }]);
      if (!greetingSpokenRef.current && voiceOnRef.current) {
        greetingSpokenRef.current = true;
        setTimeout(() => speakReply(greeting), 220);
      }
    }
  }, [speakReply]);

  const handleClose = useCallback(() => {
    hapticLight();
    setOpen(false);
    try { stopVoice(); } catch {}
    void stopChuggerSpeech();
    setSpeaking(false);
  }, [stopVoice]);

  const handleToggleVoice = useCallback(() => {
    hapticSelect();
    setVoiceOn((prev) => {
      const next = !prev;
      void saveChuggerVoiceEnabled(next);
      if (!next) {
        void stopChuggerSpeech();
        setSpeaking(false);
      }
      return next;
    });
  }, []);

  const handleToggleMic = useCallback(async () => {
    hapticSelect();
    if (listening) {
      stopVoice();
      return;
    }
    void stopChuggerSpeech();
    setSpeaking(false);
    if (!open) {
      // открыть диалог и сразу начать слушать
      setOpen(true);
      if (messagesRef.current.length === 0) {
        setMessages([{ id: uid('c'), from: 'chugger', text: 'Слушаю тебя, атлет. Говори!' }]);
      }
    }
    await startVoice();
  }, [listening, open, startVoice, stopVoice]);

  const handleAvatarPress = useCallback(() => {
    if (longPressRef.current) {
      longPressRef.current = false;
      return;
    }
    if (listening) {
      stopVoice();
      return;
    }
    if (open) handleClose();
    else handleOpen();
  }, [handleClose, handleOpen, listening, open, stopVoice]);

  const handleAvatarLongPress = useCallback(() => {
    longPressRef.current = true;
    hapticLight();
    if (!openRef.current) {
      setOpen(true);
      if (messagesRef.current.length === 0) {
        setMessages([{ id: uid('c'), from: 'chugger', text: 'Слушаю тебя, атлет. Говори!' }]);
      }
    }
    void stopChuggerSpeech();
    setSpeaking(false);
    setTimeout(() => { void startVoice(); }, 120);
  }, [startVoice]);

  const handleSend = useCallback(() => {
    sendText(input);
  }, [input, sendText]);

  // ------------------------------------------------------------------ sprite selection
  let sprite: ImageSourcePropType = SPRITES.greek;
  if (speaking) {
    sprite = TALK_FRAMES[animFrame % TALK_FRAMES.length];
  } else if (listening) {
    sprite = SPRITES.hype;
  } else if (mood === 'hype') {
    sprite = SPRITES.hype;
  } else if (mood === 'party') {
    sprite = SPRITES.party;
  } else if (mood === 'idle') {
    sprite = SPRITES.idle;
  } else if (!open) {
    sprite = BREATH_FRAMES[animFrame % BREATH_FRAMES.length];
  } else {
    sprite = SPRITES.greek;
  }

  if (hidden) return null;

  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] });
  const pulseOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0.05] });
  const maxChatHeight = Math.max(150, Math.min(300, height - keyboardOffset - 330));

  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: 88 + keyboardOffset }]}>
      {open && (
        <Animated.View
          style={[
            styles.dialog,
            {
              width: bubbleWidth,
              opacity: fade,
              transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerDot} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.headerTitle} numberOfLines={1}>ХИРОН</Text>
                <Text style={styles.headerSub} numberOfLines={1}>
                  {listening ? 'СЛУШАЕТ ТЕБЯ…' : speaking ? 'ГОВОРИТ…' : `ТРЕНЕР-ОЛИМПИЕЦ · ${MOOD_LABEL[mood]}`}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={handleToggleVoice}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={voiceOn ? 'Выключить голос Хирона' : 'Включить голос Хирона'}
            >
              {voiceOn ? <Volume2 size={15} color={COLORS.gold} /> : <VolumeX size={15} color={COLORS.textMuted} />}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={handleClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Свернуть чат с Хироном"
            >
              <X size={15} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            ref={scrollRef}
            style={[styles.chatScroll, { maxHeight: maxChatHeight }]}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {messages.map((msg) => (
              <View
                key={msg.id}
                style={[styles.msgRow, msg.from === 'user' ? styles.msgRowUser : styles.msgRowChugger]}
              >
                <View style={[styles.msgBubble, msg.from === 'user' ? styles.msgBubbleUser : styles.msgBubbleChugger]}>
                  <Text style={[styles.msgText, msg.from === 'user' ? styles.msgTextUser : styles.msgTextChugger]}>
                    {msg.text}
                  </Text>
                </View>
              </View>
            ))}
            {thinking && (
              <View style={[styles.msgRow, styles.msgRowChugger]}>
                <View style={[styles.msgBubble, styles.msgBubbleChugger]}>
                  <Text style={styles.thinkingText}>Хирон напрягает извилины…</Text>
                </View>
              </View>
            )}
            {listening && (
              <View style={styles.voiceStatus}>
                <View style={styles.voiceDot} />
                <Text style={styles.voiceStatusText} numberOfLines={2}>
                  {interim ? `«${interim}»` : 'Слушаю… скажи коротко, о чём ты'}
                </Text>
              </View>
            )}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chipsRow}
            keyboardShouldPersistTaps="handled"
          >
            {CHUGGER_QUICK_PROMPTS.map((prompt) => (
              <TouchableOpacity
                key={prompt}
                style={styles.chip}
                onPress={() => sendText(prompt)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`Быстрый вопрос: ${prompt}`}
              >
                <Text style={styles.chipText}>{prompt}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Напиши Хирону…"
              placeholderTextColor={COLORS.textMuted}
              returnKeyType="send"
              onSubmitEditing={handleSend}
              blurOnSubmit={false}
              editable={!thinking}
              maxLength={240}
              accessibilityLabel="Сообщение для Хирона"
            />
            <TouchableOpacity
              style={[styles.inputBtn, listening && styles.inputBtnRecording]}
              onPress={handleToggleMic}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={listening ? 'Остановить голосовой ввод' : 'Говорить голосом'}
            >
              <Mic size={16} color={listening ? COLORS.onAccent : COLORS.gold} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.inputBtn, styles.inputBtnSend, !input.trim() && styles.inputBtnDisabled]}
              onPress={handleSend}
              disabled={!input.trim() || thinking}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Отправить сообщение Хирону"
            >
              <SendHorizontal size={15} color={COLORS.onAccent} />
            </TouchableOpacity>
          </View>

          <View style={styles.footerRow}>
            <Text style={styles.footerHint} numberOfLines={1}>
              Зажми Хирона — и говори. Голос: низкий, олимпийский.
            </Text>
            {onAskAi ? (
              <TouchableOpacity
                onPress={() => {
                  hapticSelect();
                  setOpen(false);
                  void stopChuggerSpeech();
                  onAskAi();
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Открыть полный ИИ-чат"
              >
                <Text style={styles.footerLink}>ИИ-чат →</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </Animated.View>
      )}

      <TouchableOpacity
        testID="chugger-avatar"
        activeOpacity={0.9}
        onPress={handleAvatarPress}
        onLongPress={handleAvatarLongPress}
        delayLongPress={280}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Свернуть чат с Хироном' : 'Хирон — тренер-качок. Нажми, чтобы поговорить, зажми для голоса'}
        accessibilityHint="Долгое нажатие включает голосовой ввод"
        accessibilityState={{ expanded: open }}
        style={styles.avatarButton}
      >
        <View style={styles.avatarHalo} pointerEvents="none" />
        {listening && (
          <Animated.View
            pointerEvents="none"
            style={[styles.listeningRing, { opacity: pulseOpacity, transform: [{ scale: pulseScale }] }]}
          />
        )}
        <Animated.Image
          source={sprite}
          style={[styles.avatarImg, { transform: [{ translateY }] }]}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        {!open && !listening && (
          <View style={styles.badge} pointerEvents="none">
            <Text style={styles.badgeText}>?</Text>
          </View>
        )}
        {listening && (
          <View style={styles.micBadge} pointerEvents="none">
            <Mic size={11} color={COLORS.onAccent} />
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
});

const createStyles = () => StyleSheet.create({
  host: {
    position: 'absolute',
    right: 6,
    alignItems: 'flex-end',
    zIndex: 720,
  },
  avatarButton: {
    width: 100,
    height: 104,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  avatarHalo: {
    position: 'absolute',
    right: 7,
    bottom: 1,
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(216, 178, 110, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(216, 178, 110, 0.45)',
  },
  listeningRing: {
    position: 'absolute',
    right: 9,
    bottom: 12,
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: COLORS.gold,
  },
  avatarImg: {
    width: 104,
    height: 104,
    marginBottom: -2,
  },
  badge: {
    position: 'absolute',
    right: 2,
    bottom: 18,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  badgeText: {
    color: '#1A1408',
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 14,
  },
  micBadge: {
    position: 'absolute',
    right: 2,
    bottom: 18,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialog: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(216, 178, 110, 0.55)',
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 8,
    marginBottom: 6,
    marginRight: 2,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 4,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  headerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.gold,
  },
  headerTitle: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  headerSub: {
    color: COLORS.textMuted,
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginTop: 1,
  },
  headerBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgInput,
    marginLeft: 2,
  },
  chatScroll: {
    marginBottom: 6,
  },
  chatContent: {
    gap: 6,
    paddingVertical: 4,
  },
  msgRow: {
    flexDirection: 'row',
  },
  msgRowUser: {
    justifyContent: 'flex-end',
  },
  msgRowChugger: {
    justifyContent: 'flex-start',
  },
  msgBubble: {
    maxWidth: '88%',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 14,
  },
  msgBubbleUser: {
    backgroundColor: COLORS.gold,
    borderBottomRightRadius: 4,
  },
  msgBubbleChugger: {
    backgroundColor: COLORS.bgCard,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4,
  },
  msgText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
  },
  msgTextUser: {
    color: '#1A1408',
    fontWeight: '600',
  },
  msgTextChugger: {
    color: COLORS.textPrimary,
  },
  thinkingText: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontStyle: 'italic',
    fontWeight: '500',
  },
  voiceStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(216, 178, 110, 0.1)',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(216, 178, 110, 0.4)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 2,
  },
  voiceDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.gold,
  },
  voiceStatusText: {
    flex: 1,
    color: COLORS.gold,
    fontSize: 11.5,
    fontWeight: '600',
  },
  chipsScroll: {
    marginBottom: 6,
  },
  chipsRow: {
    gap: 5,
    paddingRight: 4,
  },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(216, 178, 110, 0.42)',
    backgroundColor: 'rgba(216, 178, 110, 0.08)',
  },
  chipText: {
    color: COLORS.gold,
    fontSize: 10.5,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  input: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 0,
    backgroundColor: COLORS.bgInput,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '500',
  },
  inputBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgInput,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(216, 178, 110, 0.45)',
  },
  inputBtnRecording: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  inputBtnSend: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  inputBtnDisabled: {
    opacity: 0.45,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
  },
  footerHint: {
    flex: 1,
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '500',
  },
  footerLink: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '800',
  },
});
