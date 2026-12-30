import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import {
  ChatAttachment,
  MAX_ATTACHMENTS,
  pickChatCameraPhoto,
  pickChatDocument,
  pickChatPhotos,
} from './globalAiChat/attachments';
import { AttachmentPickerMenu } from './AttachmentPickerMenu';
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';
import { COLORS, GOAL_LABELS, HIT_SLOP_SM, useThemeStyles } from '../constants/theme';
import { ProgramTemplate, UserProfile, WorkoutSessionLog } from '../types';
import { AiOrbBadge } from './AiOrbBadge';
import { AnimatedPressableCard } from './AnimatedPressableCard';
import { useSheetAnimation } from './ScreenReveal';
import { hapticLight, hapticMedium, hapticSelect } from '../utils/haptics';
import { callGeminiWithFallback } from '../utils/nutritionAi/geminiClient';
import { loadGeminiApiKey, loadGeminiModel } from '../storage/aiKeyStorage';
import {
  AnalysisKind,
  buildFullAppContext,
  GLOBAL_AI_SYSTEM_PROMPT,
} from './globalAiChat/buildAppContext';
import { GlobalAiHistoryView } from './globalAiChat/HistoryView';
import { ThinkingStatusPill } from './globalAiChat/ThinkingStatusPill';
import {
  deriveTitle,
  formatDateShort,
  formatTime,
  GlobalChatMessage as ChatMessage,
  GlobalChatSession as ChatSession,
  makeNewSession,
  RELATED_FOLLOWUPS,
  renderFormattedText,
  STARTER_CARDS,
} from './globalAiChat/helpers';
import { createStyles } from './globalAiChat/styles';

const STORAGE_KEY = 'moya_global_ai_chats_v1';
const MAX_CHATS = 30;
const MAX_MESSAGES_PER_CHAT = 60;

interface Props {
  visible: boolean;
  onClose: () => void;
  activeProfile: UserProfile | null;
  programs?: ProgramTemplate[];
  sessions?: WorkoutSessionLog[];
}

export const GlobalAiChatModal: React.FC<Props> = ({
  visible,
  onClose,
  activeProfile,
  programs = [],
  sessions = [],
}) => {
  const styles = useThemeStyles(createStyles);
  const sheetAnim = useSheetAnimation(visible, {
    slideOffset: 420,
    scaleFrom: 0.99,
    openMs: 260,
    closeMs: 185,
    dismissThreshold: 76,
    onDismiss: onClose,
  });

  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [loaded, setLoaded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyQuery, setHistoryQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Анализирую…');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);

  const scrollRef = useRef<ScrollView | null>(null);
  const inputRef = useRef<TextInput | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const persistSessions = useCallback(async (next: ChatSession[]) => {
    try {
      const compact = next.slice(0, MAX_CHATS).map((session) => ({
        ...session,
        messages: session.messages.slice(-MAX_MESSAGES_PER_CHAT).map((m) => ({
          ...m,
          attachments: m.attachments?.map((att) => ({
            kind: att.kind,
            name: att.name,
            uri:
              att.uri && !att.uri.startsWith('data:') && att.uri.length <= 512
                ? att.uri
                : undefined,
          })),
        })),
      }));
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      setErrorMsg('Не удалось сохранить историю чата: мало места в хранилище.');
    }
  }, []);

  useEffect(() => {
    if (!visible || loaded) return;
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (cancelled) return;
        const parsed: ChatSession[] = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sorted = [...parsed].sort((a, b) => b.updatedAt - a.updatedAt);
          setChatSessions(sorted);
          setActiveId(sorted[0].id);
        } else {
          const fresh = makeNewSession();
          setChatSessions([fresh]);
          setActiveId(fresh.id);
        }
      } catch {
        if (!cancelled) {
          const fresh = makeNewSession();
          setChatSessions([fresh]);
          setActiveId(fresh.id);
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, loaded]);

  useEffect(() => {
    if (!visible && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsSending(false);
    }
  }, [visible]);

  const activeSession = useMemo(() => {
    return chatSessions.find((s) => s.id === activeId) || chatSessions[0] || null;
  }, [chatSessions, activeId]);

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return chatSessions;
    return chatSessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [chatSessions, historyQuery]);

  const scrollToBottom = useCallback((animated = true) => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated });
    }, 60);
  }, []);

  const handlePickPhotos = useCallback(async () => {
    hapticSelect();
    setShowAttachMenu(false);
    try {
      const added = await pickChatPhotos(pendingAttachments.length);
      if (added.length) {
        setPendingAttachments((prev) => [...prev, ...added].slice(0, MAX_ATTACHMENTS));
      }
    } catch {
      setErrorMsg('Не удалось открыть галерею.');
    }
  }, [pendingAttachments.length]);

  const handlePickCamera = useCallback(async () => {
    hapticSelect();
    setShowAttachMenu(false);
    try {
      const item = await pickChatCameraPhoto();
      if (item) {
        setPendingAttachments((prev) => [...prev, item].slice(0, MAX_ATTACHMENTS));
      }
    } catch {
      setErrorMsg('Не удалось открыть камеру.');
    }
  }, []);

  const handlePickDocument = useCallback(async () => {
    hapticSelect();
    setShowAttachMenu(false);
    try {
      const item = await pickChatDocument();
      if (item) {
        setPendingAttachments((prev) => [...prev, item].slice(0, MAX_ATTACHMENTS));
      }
    } catch {
      setErrorMsg('Не удалось прочитать выбранный файл.');
    }
  }, []);

  const handleNewChat = useCallback(() => {
    hapticSelect();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsSending(false);
    }
    setErrorMsg(null);
    setPendingAttachments([]);
    setShowAttachMenu(false);
    const existingEmpty = chatSessions.find((s) => s.messages.length === 0);
    if (existingEmpty) {
      setActiveId(existingEmpty.id);
      setShowHistory(false);
      return;
    }
    const fresh = makeNewSession();
    const next = [fresh, ...chatSessions].slice(0, MAX_CHATS);
    setChatSessions(next);
    setActiveId(fresh.id);
    setShowHistory(false);
    persistSessions(next);
  }, [chatSessions, persistSessions]);

  const handleDeleteChat = useCallback(
    (id: string) => {
      hapticLight();
      const filtered = chatSessions.filter((s) => s.id !== id);
      if (filtered.length === 0) {
        const fresh = makeNewSession();
        setChatSessions([fresh]);
        setActiveId(fresh.id);
        persistSessions([fresh]);
        return;
      }
      setChatSessions(filtered);
      if (activeId === id) setActiveId(filtered[0].id);
      persistSessions(filtered);
    },
    [chatSessions, activeId, persistSessions]
  );

  const handleRenameChat = useCallback(
    (id: string, newTitle: string) => {
      const clean = newTitle.trim();
      if (!clean) return;
      setChatSessions((prev) => {
        const next = prev.map((s) => (s.id === id ? { ...s, title: clean } : s));
        persistSessions(next);
        return next;
      });
    },
    [persistSessions]
  );

  const handleStartEditMessage = useCallback((msg: ChatMessage) => {
    hapticSelect();
    setEditingMsgId(msg.id);
    setDraft(msg.text);
    setTimeout(() => inputRef.current?.focus(), 60);
  }, []);

  const handleCancelEdit = useCallback(() => {
    hapticSelect();
    setEditingMsgId(null);
    setDraft('');
  }, []);

  const handleDeleteMessage = useCallback(
    (msgId: string) => {
      if (!activeSession) return;
      hapticLight();
      if (editingMsgId === msgId) {
        setEditingMsgId(null);
        setDraft('');
      }
      setChatSessions((prev) => {
        const next = prev.map((s) => {
          if (s.id !== activeSession.id) return s;
          const idx = s.messages.findIndex((m) => m.id === msgId);
          if (idx < 0) return s;
          const target = s.messages[idx];
          const removeCount =
            target.role === 'user' && s.messages[idx + 1]?.role === 'assistant' ? 2 : 1;
          const msgs = [...s.messages.slice(0, idx), ...s.messages.slice(idx + removeCount)];
          return { ...s, updatedAt: Date.now(), messages: msgs };
        });
        persistSessions(next);
        return next;
      });
    },
    [activeSession, editingMsgId, persistSessions]
  );

  const handleCopy = useCallback(async (id: string, text: string) => {
    hapticLight();
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        await Clipboard.setStringAsync(text);
      }
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore
    }
  }, []);

  const handleStop = useCallback(() => {
    hapticLight();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsSending(false);
  }, []);

  const goalTag = activeProfile ? GOAL_LABELS[activeProfile.goal]?.tag || 'Масса' : 'Фитнес';

  const handleSend = useCallback(
    async (overrideText?: string, analysisKind: AnalysisKind | null = null) => {
      const attachmentsToSend = overrideText ? [] : [...pendingAttachments];
      const rawContent = (overrideText ?? draft).trim();
      const content = rawContent || (attachmentsToSend.length > 0 ? 'Проанализируй прикреплённые материалы.' : '');
      if (!content || isSending) return;

      hapticMedium();
      setErrorMsg(null);
      setDraft('');
      setPendingAttachments([]);
      setShowAttachMenu(false);
      setShowHistory(false);

      const currentSession = activeSession || makeNewSession();
      const editId = overrideText ? null : editingMsgId;
      if (editId) setEditingMsgId(null);

      let baseMessages = currentSession.messages;
      if (editId) {
        const editIdx = baseMessages.findIndex((m) => m.id === editId);
        if (editIdx >= 0) baseMessages = baseMessages.slice(0, editIdx);
      }

      const userMsg: ChatMessage = {
        id: `m_u_${Date.now()}`,
        role: 'user',
        text: content,
        createdAt: Date.now(),
        attachments: attachmentsToSend.length
          ? attachmentsToSend.map((a) => ({ kind: a.kind, name: a.name, uri: a.kind === 'image' ? a.uri : undefined }))
          : undefined,
      };

      const updatedMessages = [...baseMessages, userMsg].slice(-MAX_MESSAGES_PER_CHAT);
      const nextTitle =
        baseMessages.length === 0 ? deriveTitle(content) : currentSession.title;

      const updatedSession: ChatSession = {
        ...currentSession,
        title: nextTitle,
        updatedAt: Date.now(),
        messages: updatedMessages,
      };

      const nextSessions = [
        updatedSession,
        ...chatSessions.filter((s) => s.id !== updatedSession.id),
      ].slice(0, MAX_CHATS);

      setChatSessions(nextSessions);
      setActiveId(updatedSession.id);
      persistSessions(nextSessions);
      scrollToBottom(true);

      setIsSending(true);
      setStatusLabel(
        attachmentsToSend.length > 0
          ? 'Анализирую вложения…'
          : analysisKind
          ? 'Анализирую данные профиля…'
          : 'Думаю…'
      );

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const [apiKey, preferredModel] = await Promise.all([
          loadGeminiApiKey(),
          loadGeminiModel(),
        ]);

        const fullAppContext = buildFullAppContext(
          activeProfile,
          programs,
          sessions,
          analysisKind
        );

        const textFilesBlock = attachmentsToSend
          .filter((a) => !!a.textContent)
          .map((a) => `--- ФАЙЛ: ${a.name} ---\n${a.textContent}`)
          .join('\n\n');

        const historyTranscript = updatedMessages
          .slice(-14)
          .map((m) => `${m.role === 'user' ? 'Пользователь' : 'Ассистент'}: ${m.text}`)
          .join('\n\n');

        const promptText = [
          GLOBAL_AI_SYSTEM_PROMPT,
          `ПОЛНЫЕ ДАННЫЕ ПРИЛОЖЕНИЯ KALOS:\n${fullAppContext}`,
          textFilesBlock ? `ПРИКРЕПЛЁННЫЕ ФАЙЛЫ:\n${textFilesBlock}` : '',
          `ИСТОРИЯ ДИАЛОГА:\n${historyTranscript}`,
          'Ответь на последнее сообщение пользователя, строго соблюдая правила формата.',
        ]
          .filter(Boolean)
          .join('\n\n');

        const parts: Array<Record<string, unknown>> = [{ text: promptText }];
        for (const att of attachmentsToSend) {
          if (att.base64) {
            parts.push({
              inline_data: {
                mime_type: att.mimeType || 'image/jpeg',
                data: att.base64,
              },
            });
          }
        }

        const res = await callGeminiWithFallback({
          apiKey,
          preferredModel,
          task: attachmentsToSend.some((a) => !!a.base64) ? 'food' : 'chat',
          parts,
          signal: controller.signal,
          onProgress: (msg) => setStatusLabel(msg),
          fnName: 'globalAiChat',
        });

        const aiMsg: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: 'assistant',
          text: (res.text || '').trim() || 'Пустой ответ от модели. Попробуй переформулировать запрос.',
          createdAt: Date.now(),
          modelUsed: res.modelUsed,
        };

        setChatSessions((prev) => {
          const target = prev.find((s) => s.id === updatedSession.id);
          if (!target) return prev;
          const nextTarget: ChatSession = {
            ...target,
            updatedAt: Date.now(),
            messages: [...target.messages, aiMsg].slice(-MAX_MESSAGES_PER_CHAT),
          };
          const merged = [nextTarget, ...prev.filter((s) => s.id !== updatedSession.id)];
          persistSessions(merged);
          return merged;
        });
        scrollToBottom(true);
      } catch (err: any) {
        if (controller.signal.aborted) {
          setErrorMsg('Генерация остановлена.');
        } else {
          setErrorMsg(err?.message || 'Не удалось получить ответ AI. Проверь ключ и сеть.');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsSending(false);
      }
    },
    [draft, editingMsgId, pendingAttachments, isSending, activeSession, chatSessions, activeProfile, programs, sessions, persistSessions, scrollToBottom]
  );

  if (!sheetAnim.mounted) return null;

  const messages = activeSession?.messages || [];
  const canSend = draft.trim().length > 0 || pendingAttachments.length > 0;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, sheetAnim.backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          style={styles.sheetWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Animated.View style={[styles.sheet, sheetAnim.sheetStyle]}>
            {/* Draggable grabber + header */}
            <View style={styles.dragZone} {...sheetAnim.dragHandleHandlers}>
              <View style={styles.grabberWrap}>
                <View style={styles.grabber} />
              </View>
              <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                  <View style={styles.titleCol}>
                    <Text style={styles.headerTitle} numberOfLines={1}>
                      KALOS AI
                    </Text>
                    <Text style={styles.headerSub} numberOfLines={1}>
                      {showHistory ? `История · ${chatSessions.length}` : activeSession?.title || 'Новый чат'}
                    </Text>
                  </View>
                </View>

                <View style={styles.headerActions}>
                  <TouchableOpacity
                    style={[styles.headerActionBtn, showHistory && styles.headerActionBtnActive]}
                    hitSlop={HIT_SLOP_SM}
                    onPress={() => {
                      hapticSelect();
                      setShowHistory((v) => !v);
                    }}
                    activeOpacity={0.8}
                    accessibilityLabel="История чатов"
                  >
                    <Clock size={15} color={showHistory ? "#EFECE6" : "#9BA3B0"} />
                    {chatSessions.length > 0 && (
                      <View style={styles.historyCountPill}>
                        <Text style={styles.historyCountText}>{chatSessions.length}</Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.headerNewBtn}
                    hitSlop={HIT_SLOP_SM}
                    onPress={handleNewChat}
                    activeOpacity={0.82}
                    accessibilityLabel="Новый чат"
                  >
                    <Plus size={16} color="#EFECE6" strokeWidth={2.2} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.headerCloseBtn}
                    hitSlop={HIT_SLOP_SM}
                    onPress={() => {
                      hapticSelect();
                      onClose();
                    }}
                    activeOpacity={0.8}
                    accessibilityLabel="Закрыть AI-чат"
                  >
                    <X size={16} color="#9BA3B0" strokeWidth={2.2} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* FULL-MENU HISTORY VIEW */}
            {showHistory ? (
              <GlobalAiHistoryView
                styles={styles}
                historyQuery={historyQuery}
                setHistoryQuery={setHistoryQuery}
                filteredHistory={filteredHistory}
                activeSessionId={activeSession?.id}
                formatDateShort={formatDateShort}
                onCloseHistory={() => setShowHistory(false)}
                onSelectSession={(id) => {
                  hapticSelect();
                  setActiveId(id);
                  setShowHistory(false);
                  setErrorMsg(null);
                  scrollToBottom(false);
                }}
                onRenameSession={handleRenameChat}
                onDeleteSession={handleDeleteChat}
                onNewChat={handleNewChat}
              />
            ) : (
              <>
                {/* CHAT MESSAGES / COMPACT PHONE HERO */}
                <ScrollView
                  ref={scrollRef}
                  style={styles.chatScroll}
                  contentContainerStyle={styles.chatContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {messages.length === 0 ? (
                    <View style={styles.emptyWrap}>
                      <View style={styles.heroCenter}>
                        <View style={styles.heroAvatarGlowWrap}>
                          <View style={styles.heroAvatarGlowOuter} />
                          <View style={styles.heroAvatarGlowInner} />
                          <AiOrbBadge size={72} style={{ borderColor: 'rgba(255, 255, 255, 0.16)' }} />
                        </View>
                        <Text style={styles.heroTitle}>Спроси что угодно</Text>
                        <Text style={styles.heroSub}>
                          Знает твой профиль, тренировки и рацион.
                        </Text>
                        {activeProfile && (
                          <View style={styles.telemetryChip}>
                            <Text style={styles.telemetryText} numberOfLines={1}>
                              {activeProfile.name} • {activeProfile.weight} кг • {goalTag}
                            </Text>
                          </View>
                        )}
                      </View>

                      <Text style={styles.sectionEyebrow}>Быстрый старт</Text>
                      <View style={styles.bentoGrid}>
                        {STARTER_CARDS.map(({ id, title, subtitle, visiblePrompt, Icon }) => (
                          <AnimatedPressableCard
                            key={id}
                            style={styles.bentoCard}
                            scaleTo={0.98}
                            onPress={() => handleSend(visiblePrompt, id)}
                          >
                            <View style={styles.bentoIconWrap}>
                              <Icon size={16} color="#EFECE6" strokeWidth={2} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.bentoTitle} numberOfLines={1}>
                                {title}
                              </Text>
                              <Text style={styles.bentoSub} numberOfLines={1}>
                                {subtitle}
                              </Text>
                            </View>
                            <ArrowUpRight size={16} color="rgba(239, 236, 230, 0.35)" strokeWidth={2} />
                          </AnimatedPressableCard>
                        ))}
                      </View>
                    </View>
                  ) : (
                    messages.map((m, idx) => {
                      const isUser = m.role === 'user';
                      const isCopied = copiedId === m.id;
                      const isLastAi = !isUser && idx === messages.length - 1;
                      if (isUser) {
                        const isEditingThis = editingMsgId === m.id;
                        return (
                          <View
                            key={m.id}
                            style={[
                              styles.queryBlock,
                              idx > 0 && styles.queryBlockSeparated,
                              isEditingThis && styles.msgEditing,
                            ]}
                          >
                            <Text style={styles.queryHeading} selectable>
                              {m.text}
                            </Text>
                            <View style={styles.msgActionRow}>
                              <TouchableOpacity
                                style={styles.msgActionBtn}
                                onPress={() => handleStartEditMessage(m)}
                                activeOpacity={0.75}
                              >
                                <Pencil size={11} color={COLORS.textMuted} />
                                <Text style={styles.msgActionText}>Изменить</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.msgActionBtn}
                                onPress={() => handleCopy(m.id, m.text)}
                                activeOpacity={0.75}
                              >
                                {isCopied ? (
                                  <Check size={11} color="#10B981" />
                                ) : (
                                  <Copy size={11} color={COLORS.textMuted} />
                                )}
                                <Text style={[styles.msgActionText, isCopied && { color: '#10B981' }]}>
                                  {isCopied ? 'Скопировано' : 'Копировать'}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.msgActionBtn}
                                onPress={() => handleDeleteMessage(m.id)}
                                activeOpacity={0.75}
                              >
                                <Trash2 size={11} color="#F87171" />
                                <Text style={styles.msgActionTextDanger}>Удалить</Text>
                              </TouchableOpacity>
                            </View>
                            {!!m.attachments?.length && (
                              <View style={styles.msgAttachStrip}>
                                {m.attachments.map((att, aIdx) =>
                                  att.kind === 'image' && att.uri ? (
                                    <Image
                                      key={aIdx}
                                      source={{ uri: att.uri }}
                                      style={styles.msgAttachThumb}
                                      resizeMode="cover"
                                    />
                                  ) : (
                                    <View key={aIdx} style={styles.msgAttachFilePill}>
                                      <FileText size={12} color="#F59E0B" />
                                      <Text style={styles.msgAttachFileName} numberOfLines={1}>
                                        {att.name}
                                      </Text>
                                    </View>
                                  )
                                )}
                              </View>
                            )}
                          </View>
                        );
                      }

                      return (
                        <View key={m.id} style={styles.answerWrap}>
                          <View style={styles.answerHeader}>
                            <View style={styles.answerHeaderLeft}>
                              <AiOrbBadge size={20} />
                              <Text style={styles.answerTitle}>Ответ</Text>
                            </View>
                            {!!m.modelUsed && (
                              <View style={styles.answerModelPill}>
                                <Text style={styles.answerModelText}>{m.modelUsed}</Text>
                              </View>
                            )}
                          </View>

                          <View style={styles.answerBody}>
                            {renderFormattedText(m.text, styles.bubbleText, styles.bubbleBold)}
                          </View>

                          <View style={styles.answerFooter}>
                            <Text style={styles.bubbleMeta}>{formatTime(m.createdAt)}</Text>
                            <View style={styles.msgActionRow}>
                              <TouchableOpacity
                                style={styles.copyBtn}
                                onPress={() => handleCopy(m.id, m.text)}
                                activeOpacity={0.78}
                              >
                                {isCopied ? (
                                  <Check size={11} color="#10B981" />
                                ) : (
                                  <Copy size={11} color={COLORS.textSecondary} />
                                )}
                                <Text style={styles.copyBtnText}>
                                  {isCopied ? 'Скопировано' : 'Копировать'}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.copyBtn}
                                onPress={() => handleDeleteMessage(m.id)}
                                activeOpacity={0.78}
                                accessibilityLabel="Удалить ответ"
                              >
                                <Trash2 size={11} color="#F87171" />
                              </TouchableOpacity>
                            </View>
                          </View>

                          {isLastAi && !isSending && (
                            <View style={styles.relatedWrap}>
                              <Text style={styles.relatedHeading}>Спроси дальше</Text>
                              {RELATED_FOLLOWUPS.map((q) => (
                                <TouchableOpacity
                                  key={q}
                                  style={styles.relatedRow}
                                  onPress={() => handleSend(q)}
                                  activeOpacity={0.78}
                                >
                                  <Text style={styles.relatedText} numberOfLines={2}>{q}</Text>
                                  <View style={styles.relatedPlus}>
                                    <Plus size={12} color={COLORS.neon} strokeWidth={2.5} />
                                  </View>
                                </TouchableOpacity>
                              ))}
                            </View>
                          )}
                        </View>
                      );
                    })
                  )}

                  {isSending && <ThinkingStatusPill statusLabel={statusLabel} />}

                  {!!errorMsg && (
                    <View style={styles.errorBox}>
                      <Text style={styles.errorText}>{errorMsg}</Text>
                    </View>
                  )}
                </ScrollView>

                {/* PERPLEXITY-STYLE FLOATING ASK BOX COMPOSER */}
                <View style={styles.composerWrap}>
                  <AttachmentPickerMenu
                    visible={showAttachMenu}
                    onPickPhotos={handlePickPhotos}
                    onPickCamera={handlePickCamera}
                    onPickDocument={handlePickDocument}
                    onClose={() => setShowAttachMenu(false)}
                  />

                  {pendingAttachments.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pendingAttachRow}>
                      {pendingAttachments.map((att) =>
                        att.kind === 'image' && att.uri ? (
                          <View key={att.id} style={styles.pendingThumbWrap}>
                            <Image source={{ uri: att.uri }} style={styles.pendingThumbImg} resizeMode="cover" />
                            <TouchableOpacity
                              style={styles.pendingDelBadge}
                              onPress={() => setPendingAttachments((p) => p.filter((x) => x.id !== att.id))}
                            >
                              <X size={10} color="#F8FAFC" />
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <View key={att.id} style={styles.pendingFilePill}>
                            <FileText size={13} color="#F59E0B" />
                            <Text style={styles.pendingFileText} numberOfLines={1}>
                              {att.name}
                            </Text>
                            <TouchableOpacity onPress={() => setPendingAttachments((p) => p.filter((x) => x.id !== att.id))}>
                              <X size={12} color="#94A3B8" />
                            </TouchableOpacity>
                          </View>
                        )
                      )}
                    </ScrollView>
                  )}

                  {!!editingMsgId && (
                    <View style={styles.editingBanner}>
                      <View style={styles.editingBannerLeft}>
                        <Pencil size={12} color={COLORS.neon} />
                        <Text style={styles.editingBannerText}>Редактирование сообщения</Text>
                      </View>
                      <TouchableOpacity onPress={handleCancelEdit} hitSlop={HIT_SLOP_SM} activeOpacity={0.75}>
                        <Text style={styles.editingCancelText}>Отмена</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  <View style={[styles.composerBox, (inputFocused || canSend) && styles.composerBoxActive]}>
                    <TextInput
                      ref={inputRef}
                      style={styles.input}
                      value={draft}
                      onChangeText={setDraft}
                      onFocus={() => setInputFocused(true)}
                      onBlur={() => setInputFocused(false)}
                      placeholder="Задай вопрос или прикрепи фото/файл…"
                      placeholderTextColor={COLORS.textMuted}
                      multiline
                      maxLength={4000}
                      returnKeyType="default"
                    />

                    <View style={styles.composerToolbar}>
                      <View style={styles.composerLeftTools}>
                        <TouchableOpacity
                          style={[styles.attachPillBtn, (showAttachMenu || pendingAttachments.length > 0) && styles.attachPillBtnActive]}
                          onPress={() => {
                            hapticSelect();
                            setShowAttachMenu((v) => !v);
                          }}
                          activeOpacity={0.8}
                          accessibilityLabel="Прикрепить фото или файл"
                        >
                          <Paperclip
                            size={13}
                            color={showAttachMenu || pendingAttachments.length > 0 ? '#EFECE6' : '#9BA3B0'}
                            strokeWidth={2.2}
                          />
                          <Text style={styles.attachPillText}>
                            {pendingAttachments.length > 0 ? `Файлы (${pendingAttachments.length})` : 'Прикрепить'}
                          </Text>
                        </TouchableOpacity>

                        <View style={styles.focusPill}>
                          <View style={styles.focusDot} />
                          <Text style={styles.focusPillText}>Контекст: Всё</Text>
                        </View>
                      </View>

                      {isSending ? (
                        <TouchableOpacity
                          style={styles.stopBtn}
                          onPress={handleStop}
                          activeOpacity={0.82}
                          accessibilityLabel="Остановить генерацию"
                        >
                          <X size={14} color="#F87171" strokeWidth={2.6} />
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
                          onPress={() => handleSend()}
                          disabled={!canSend}
                          activeOpacity={0.84}
                          accessibilityLabel="Отправить сообщение"
                        >
                          <ArrowUp size={17} strokeWidth={2.5} color={canSend ? "#0A0B0D" : "#8D95A5"} />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </View>
              </>
            )}
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
};
