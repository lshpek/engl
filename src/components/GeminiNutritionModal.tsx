import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  FlatList,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { loadRawStorageItem, saveRawStorageItem, saveJsonStorage, removeStorageItem } from '../storage/uiPrefsStorage';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  Check,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Flame,
  KeyRound,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Settings2,

  Trash2,
  Utensils,
  X,
} from 'lucide-react-native';
import { COLORS, getIconCircleStyle, getSelectedContour, getSheetContour, getSheetGrabberStyle, useThemeStyles } from '../constants/theme';
import { AiOrbBadge } from './AiOrbBadge';
import { SkeletonLines } from './SkeletonBlock';
import { useSheetAnimation } from './ScreenReveal';
import { LoggedFoodEntry, MealType, UserProfile } from '../types';
import {
  CHAT_SHARE_PROMPT,
  DEFAULT_FOOD_PROMPT,
  GeminiModelId,
  ParsedFoodDraft,
  SmartReportRange,
  analyzeFoodWithGemini,
  askNutritionChatWithGemini,
  buildSmartNutritionReport,
  draftToLoggedEntry,
  humanizeAiError,
  inferMealByTime,
  loadGeminiApiKey,
  loadGeminiFoodPrompt,
  loadGeminiModel,
  parseNutritionText,
  saveGeminiApiKey,
  saveGeminiFoodPrompt,
  saveGeminiModel,
} from '../utils/geminiNutrition';

export type { GeminiModalTab } from './geminiNutrition/types';
import {
  GeminiModalTab, GeminiNutritionModalProps, ChatMessage, ChatSession,
  MEAL_LABEL_MAP, LEGACY_CHAT_STORAGE_PREFIX, CHAT_SESSIONS_STORAGE_PREFIX,
  ACTIVE_SESSION_STORAGE_PREFIX, MAX_MESSAGES_PER_CHAT, MAX_CHARS_PER_CHAT,
  MAX_SAVED_SESSIONS, isChatOverLimit, makeChatTitle, MEAL_OPTIONS,
  QUICK_CHAT_PROMPTS, round1,
} from './geminiNutrition/types';
import { createCombinedGeminiStyles } from './geminiNutrition/styles';
import { TextImportTab } from './geminiNutrition/TextImportTab';
import { NutritionReportTab } from './geminiNutrition/NutritionReportTab';
import { AiChatTab } from './geminiNutrition/AiChatTab';
import {
  ChatAttachment,
  MAX_ATTACHMENTS,
  pickChatCameraPhoto,
  pickChatDocument,
  pickChatPhotos,
} from './globalAiChat/attachments';
export default function GeminiNutritionModal({
  visible,
  initialTab,
  initialNote,
  selectedDate,
  activeProfile,
  targets,
  onClose,
  onAddEntries,
}: GeminiNutritionModalProps) {
  const styles = useThemeStyles(createCombinedGeminiStyles);
  const { width, height } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && width > 500;
  const frameHeight = Math.min(height - 24, 884);
  const frameWidth = Math.max(380, Math.min(430, Math.round((frameHeight * 9) / 16)));
  const sheetDynamicStyle = isDesktopWeb
    ? {
        width: frameWidth - 12,
        height: Math.round(frameHeight * 0.87),
        maxHeight: Math.round(frameHeight * 0.87),
        borderRadius: 26,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: COLORS.borderStrong,
      }
    : {
        width: '100%' as const,
        flex: 1,
        marginTop: Platform.OS === 'android' ? 40 : 52,
      };

  const [activeTab, setActiveTab] = useState<GeminiModalTab>(initialTab);
  const [selectedMeal, setSelectedMeal] = useState<MealType>(inferMealByTime());

  // Settings
  const [apiKey, setApiKey] = useState('');
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const [modelId, setModelId] = useState<GeminiModelId>('auto');
  const [customPrompt, setCustomPrompt] = useState(DEFAULT_FOOD_PROMPT);
  const [showSettings, setShowSettings] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [settingsSavedNotice, setSettingsSavedNotice] = useState(false);

  // Text-only AI Chat state (multi-chat history + auto-rollover)
  const [chatInput, setChatInput] = useState('');
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [showChatHistory, setShowChatHistory] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const chatAbortRef = useRef<AbortController | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [lastFailedQuery, setLastFailedQuery] = useState<string | null>(null);
  const chatScrollRef = useRef<FlatList<ChatMessage>>(null);
  const chatInputRef = useRef<TextInput>(null);
  const sessionsStorageKey = `${CHAT_SESSIONS_STORAGE_PREFIX}${activeProfile.id}`;
  const activeSessionKey = `${ACTIVE_SESSION_STORAGE_PREFIX}${activeProfile.id}`;
  const legacyChatKey = `${LEGACY_CHAT_STORAGE_PREFIX}${activeProfile.id}`;

  // Clipboard tab state
  const [clipText, setClipText] = useState('');
  const [clipDrafts, setClipDrafts] = useState<ParsedFoodDraft[]>([]);
  const [clipNotice, setClipNotice] = useState('');
  const [saveToCatalog, setSaveToCatalog] = useState(true);

  // Report tab state
  const [reportRange, setReportRange] = useState<SmartReportRange>(7);
  const [reportNotice, setReportNotice] = useState('');

  useEffect(() => {
    if (!visible) return;
    setActiveTab(initialTab);
    setChatError(null);
    setClipNotice('');
    setReportNotice('');
    if (initialNote && initialNote.trim()) {
      setChatInput(initialNote.trim());
    }
    Promise.all([
      loadGeminiApiKey(),
      loadGeminiModel(),
      loadGeminiFoodPrompt(),
      loadRawStorageItem(sessionsStorageKey),
      loadRawStorageItem(activeSessionKey),
      loadRawStorageItem(legacyChatKey),
    ])
      .then(([k, m, p, rawSessions, savedActiveId, rawLegacy]) => {
        setApiKey(k);
        setModelId(m);
        setCustomPrompt(p || DEFAULT_FOOD_PROMPT);
        let loaded: ChatSession[] = [];
        if (rawSessions) {
          try {
            const parsed = JSON.parse(rawSessions);
            if (Array.isArray(parsed)) loaded = parsed.filter((s) => s && Array.isArray(s.messages));
          } catch {}
        }
        if (loaded.length === 0 && rawLegacy) {
          try {
            const legacyMsgs = JSON.parse(rawLegacy);
            if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
              const nowIso = new Date().toISOString();
              loaded = [
                {
                  id: `chat_${Date.now()}`,
                  title: makeChatTitle(legacyMsgs),
                  createdAt: nowIso,
                  updatedAt: nowIso,
                  messages: legacyMsgs,
                },
              ];
              saveJsonStorage(sessionsStorageKey, loaded).catch(() => {});
              removeStorageItem(legacyChatKey).catch(() => {});
            }
          } catch {}
        }
        setChatSessions(loaded);
        if (loaded.length > 0) {
          const matched = (savedActiveId && loaded.find((s) => s.id === savedActiveId)) || loaded[0];
          setActiveSessionId(matched.id);
          setChatMessages(matched.messages);
        } else {
          setActiveSessionId(null);
          setChatMessages([]);
        }
      })
      .catch(() => {});
  }, [visible, initialTab, initialNote, sessionsStorageKey, activeSessionKey, legacyChatKey]);

  const persistChatMessages = (next: ChatMessage[], forcedSessionId?: string | null) => {
    setChatMessages(next);
    const nowIso = new Date().toISOString();
    const targetId = forcedSessionId !== undefined ? forcedSessionId : activeSessionId;

    if (next.length === 0) {
      if (targetId) {
        const updated = chatSessions.filter((s) => s.id !== targetId);
        setChatSessions(updated);
        saveJsonStorage(sessionsStorageKey, updated).catch(() => {});
      }
      setActiveSessionId(null);
      removeStorageItem(activeSessionKey).catch(() => {});
      return;
    }

    const sid = targetId || `chat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    if (sid !== activeSessionId) setActiveSessionId(sid);
    saveRawStorageItem(activeSessionKey, sid).catch(() => {});

    setChatSessions((prev) => {
      const existing = prev.find((s) => s.id === sid);
      const updatedSession: ChatSession = {
        id: sid,
        title: makeChatTitle(next),
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        messages: next,
      };
      const others = prev.filter((s) => s.id !== sid);
      const merged = [updatedSession, ...others].slice(0, MAX_SAVED_SESSIONS);
      saveJsonStorage(sessionsStorageKey, merged).catch(() => {});
      return merged;
    });
  };

  const handleStartNewChat = () => {
    if (chatBusy) return;
    setActiveSessionId(null);
    setChatMessages([]);
    setEditingMsgId(null);
    setChatError(null);
    setLastFailedQuery(null);
    setShowChatHistory(false);
    removeStorageItem(activeSessionKey).catch(() => {});
  };

  const handleSelectSession = (session: ChatSession) => {
    if (chatBusy) return;
    setActiveSessionId(session.id);
    setChatMessages(session.messages);
    setEditingMsgId(null);
    setChatError(null);
    setLastFailedQuery(null);
    setShowChatHistory(false);
    saveRawStorageItem(activeSessionKey, session.id).catch(() => {});
    setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: false }), 60);
  };

  const handleDeleteSession = (sessionId: string) => {
    const next = chatSessions.filter((s) => s.id !== sessionId);
    setChatSessions(next);
    saveJsonStorage(sessionsStorageKey, next).catch(() => {});
    removeStorageItem(legacyChatKey).catch(() => {});

    if (activeSessionId === sessionId) {
      if (next.length > 0) {
        setActiveSessionId(next[0].id);
        setChatMessages(next[0].messages);
        saveRawStorageItem(activeSessionKey, next[0].id).catch(() => {});
      } else {
        setActiveSessionId(null);
        setChatMessages([]);
        setShowChatHistory(false);
        removeStorageItem(activeSessionKey).catch(() => {});
      }
      setEditingMsgId(null);
      setChatError(null);
    } else if (next.length === 0) {
      setShowChatHistory(false);
    }
  };

  const handleRenameSession = (sessionId: string, newTitle: string) => {
    const clean = newTitle.trim();
    if (!clean) return;
    const next = chatSessions.map((s) => (s.id === sessionId ? { ...s, title: clean } : s));
    setChatSessions(next);
    saveJsonStorage(sessionsStorageKey, next).catch(() => {});
  };

  const todayLogs = useMemo(
    () => (activeProfile.foodLogs || []).filter((e) => String(e.date || '').slice(0, 10) === selectedDate),
    [activeProfile.foodLogs, selectedDate]
  );

  const todayTotals = useMemo(
    () =>
      todayLogs.reduce(
        (acc, e) => ({
          kcal: acc.kcal + (e.kcal || 0),
          protein: acc.protein + (e.protein || 0),
          fats: acc.fats + (e.fats || 0),
          carbs: acc.carbs + (e.carbs || 0),
        }),
        { kcal: 0, protein: 0, fats: 0, carbs: 0 }
      ),
    [todayLogs]
  );

  const todaySummaryText = useMemo(() => {
    if (todayLogs.length === 0) return 'записей за сегодня ещё нет (0 ккал)';
    const itemsList = todayLogs
      .slice(0, 8)
      .map((e) => `${e.name} ${e.grams}г (${Math.round(e.kcal)} ккал)`)
      .join(', ');
    return `${Math.round(todayTotals.kcal)} ккал (Б ${round1(todayTotals.protein)} / Ж ${round1(todayTotals.fats)} / У ${round1(todayTotals.carbs)}), блюда: ${itemsList}`;
  }, [todayLogs, todayTotals]);

  const report = useMemo(
    () =>
      buildSmartNutritionReport({
        foodLogs: activeProfile.foodLogs || [],
        targets,
        range: reportRange,
        profileName: activeProfile.name,
        todayIso: selectedDate,
      }),
    [activeProfile.foodLogs, activeProfile.name, targets, reportRange, selectedDate]
  );

  const handleSaveSettings = async () => {
    await Promise.all([
      saveGeminiApiKey(apiKey),
      saveGeminiModel(modelId),
      saveGeminiFoodPrompt(customPrompt),
    ]);
    setSettingsSavedNotice(true);
    setTimeout(() => setSettingsSavedNotice(false), 1800);
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        await Clipboard.setStringAsync(text);
      }
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId((cur) => (cur === msgId ? null : cur)), 1600);
    } catch {}
  };

  const handleStartEditMessage = (msg: ChatMessage) => {
    if (chatBusy) return;
    setEditingMsgId(msg.id);
    setChatInput(msg.text);
    setChatError(null);
    setTimeout(() => chatInputRef.current?.focus(), 60);
  };

  const handleCancelEdit = () => {
    setEditingMsgId(null);
    setChatInput('');
  };

  const handleDeleteMessage = (msgId: string) => {
    if (chatBusy) return;
    if (editingMsgId === msgId) {
      setEditingMsgId(null);
      setChatInput('');
    }
    const idx = chatMessages.findIndex((m) => m.id === msgId);
    if (idx < 0) return;
    const target = chatMessages[idx];
    const removeCount =
      target.role === 'user' && chatMessages[idx + 1]?.role === 'ai' ? 2 : 1;
    const next = [...chatMessages.slice(0, idx), ...chatMessages.slice(idx + removeCount)];
    persistChatMessages(next);
  };

  const handleClearChat = () => {
    if (chatBusy) return;
    persistChatMessages([]);
    setEditingMsgId(null);
    setChatError(null);
    setLastFailedQuery(null);
  };

  const handleToggleChatDraftItem = (msgId: string, draftId: string) => {
    const next = chatMessages.map((m) => {
      if (m.id !== msgId || m.committed || !m.drafts) return m;
      return {
        ...m,
        drafts: m.drafts.map((d) => (d.id === draftId ? { ...d, selected: !d.selected } : d)),
      };
    });
    persistChatMessages(next);
  };

  const handlePickPhotos = async () => {
    setShowAttachMenu(false);
    try {
      const added = await pickChatPhotos(pendingAttachments.length);
      if (added.length) {
        setPendingAttachments((prev) => [...prev, ...added].slice(0, MAX_ATTACHMENTS));
      }
    } catch {
      setChatError('Не удалось открыть галерею.');
    }
  };

  const handlePickCamera = async () => {
    setShowAttachMenu(false);
    try {
      const item = await pickChatCameraPhoto();
      if (item) {
        setPendingAttachments((prev) => [...prev, item].slice(0, MAX_ATTACHMENTS));
      }
    } catch {
      setChatError('Не удалось открыть камеру.');
    }
  };

  const handlePickDocument = async () => {
    setShowAttachMenu(false);
    try {
      const item = await pickChatDocument();
      if (item) {
        setPendingAttachments((prev) => [...prev, item].slice(0, MAX_ATTACHMENTS));
      }
    } catch {
      setChatError('Не удалось прочитать выбранный файл.');
    }
  };

  const handleSendChatQuestion = async (forcedText?: string) => {
    const rawQ = (forcedText ?? chatInput).trim();
    const attached = forcedText ? [] : pendingAttachments;
    if ((!rawQ && attached.length === 0) || chatBusy) return;
    const q = rawQ || 'Проанализируй прикреплённые материалы и посчитай КБЖУ';
    setChatError(null);
    setLastFailedQuery(null);

    let baseHistory = chatMessages;
    let targetSid: string | null | undefined = activeSessionId;
    if (editingMsgId && !forcedText) {
      const editIdx = chatMessages.findIndex((m) => m.id === editingMsgId);
      if (editIdx >= 0) {
        baseHistory = chatMessages.slice(0, editIdx);
      }
      setEditingMsgId(null);
    } else if (isChatOverLimit(chatMessages)) {
      // Контекст переполнен: старый чат остаётся в истории, начинаем чистый новый чат
      baseHistory = [];
      targetSid = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    }

    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: q };
    const nextHist = [...baseHistory, userMsg];
    persistChatMessages(nextHist, targetSid);
    if (!forcedText) {
      setChatInput('');
      setPendingAttachments([]);
      setShowAttachMenu(false);
    }
    setChatBusy(true);
    setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      chatAbortRef.current = ctrl;
      const res = await askNutritionChatWithGemini({
        signal: ctrl?.signal,
        apiKey,
        preferredModel: modelId,
        question: q,
        profile: {
          weight: activeProfile.weight,
          height: activeProfile.height,
          age: activeProfile.age,
          goal: activeProfile.goal,
        },
        targets,
        todaySummary: todaySummaryText,
        defaultMeal: selectedMeal,
        history: baseHistory.map((m) => ({ role: m.role, text: m.text })),
        attachments: attached.length > 0 ? attached : undefined,
      });

      let committed = false;
      if (res.autoLog && res.drafts.length > 0) {
        const entries = res.drafts.map((d) =>
          draftToLoggedEntry({ ...d, meal: res.meal || selectedMeal }, selectedDate)
        );
        if (entries.length > 0) {
          onAddEntries(entries, saveToCatalog);
          committed = true;
        }
      }

      const aiMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'ai',
        text: res.answer,
        modelUsed: res.modelUsed,
        drafts: res.drafts.length > 0 ? res.drafts : undefined,
        meal: res.meal || selectedMeal,
        committed,
        autoLogged: committed,
      };
      persistChatMessages([...nextHist, aiMsg], targetSid);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err: any) {
      setLastFailedQuery(q);
      setChatError(humanizeAiError(err?.message || 'Ошибка чата'));
    } finally {
      setChatBusy(false);
    }
  };

  const handleCalculateTextMacros = async () => {
    const q = chatInput.trim();
    if (!q || chatBusy) return;
    setChatError(null);
    setLastFailedQuery(null);
    setEditingMsgId(null);
    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: `Посчитай КБЖУ: ${q}` };
    const nextHist = [...chatMessages, userMsg];
    persistChatMessages(nextHist);
    setChatInput('');
    setChatBusy(true);
    setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      chatAbortRef.current = ctrl;
      const res = await analyzeFoodWithGemini({
        signal: ctrl?.signal,
        apiKey,
        preferredModel: modelId,
        systemPrompt: customPrompt,
        userNote: q,
        defaultMeal: selectedMeal,
      });
      const aiMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'ai',
        text: res.summary || `Рассчитано позиций: ${res.items.length}`,
        modelUsed: res.modelUsed,
        drafts: res.items,
        meal: selectedMeal,
        committed: false,
      };
      persistChatMessages([...nextHist, aiMsg]);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err: any) {
      setChatError(humanizeAiError(err?.message || 'Не удалось посчитать КБЖУ'));
    } finally {
      setChatBusy(false);
    }
  };

  const handleCommitChatDrafts = (msgId: string) => {
    const targetMsg = chatMessages.find((m) => m.id === msgId);
    if (!targetMsg?.drafts?.length || targetMsg.committed) return;
    const mealToUse = targetMsg.meal || selectedMeal;
    const entries = targetMsg.drafts
      .filter((d) => d.selected)
      .map((d) => draftToLoggedEntry({ ...d, meal: mealToUse }, selectedDate));
    if (!entries.length) return;
    onAddEntries(entries, saveToCatalog);
    persistChatMessages(
      chatMessages.map((m) => (m.id === msgId ? { ...m, committed: true } : m))
    );
  };

  const handlePasteFromClipboard = async () => {
    try {
      const txt = await Clipboard.getStringAsync();
      if (!txt.trim()) {
        setClipNotice('Буфер обмена пуст.');
        return;
      }
      setClipText(txt);
      const parsed = parseNutritionText(txt, selectedMeal);
      setClipDrafts(parsed);
      setClipNotice(
        parsed.length
          ? `Найдено позиций: ${parsed.length}`
          : 'Не удалось распознать КБЖУ в тексте. Проверь формат.'
      );
    } catch {
      setClipNotice('Нет доступа к буферу обмена.');
    }
  };

  const handleParseClipText = () => {
    const parsed = parseNutritionText(clipText, selectedMeal);
    setClipDrafts(parsed);
    setClipNotice(
      parsed.length
        ? `Распознано позиций: ${parsed.length}`
        : 'Не найдено строк с КБЖУ. Пример: Курица 200 г — 330 ккал | Б: 46 | Ж: 7 | У: 0'
    );
  };

  const handleAddClipDrafts = () => {
    const selected = clipDrafts.filter((d) => d.selected);
    if (!selected.length) return;
    const entries = selected.map((d) => draftToLoggedEntry({ ...d, meal: selectedMeal }, selectedDate));
    onAddEntries(entries, saveToCatalog);
    setClipDrafts([]);
    setClipText('');
    setClipNotice(`Добавлено в дневник: ${entries.length} поз.`);
  };

  const handleCopyPrompt = async () => {
    await Clipboard.setStringAsync(CHAT_SHARE_PROMPT);
    setClipNotice('Промпт для ChatGPT/Gemini скопирован.');
  };

  const handleCopyReport = async () => {
    await Clipboard.setStringAsync(report.textReport);
    setReportNotice('Отчёт скопирован в буфер обмена.');
    setTimeout(() => setReportNotice(''), 2200);
  };

  const handleExportReportTxt = async () => {
    const filename = `omega-nutrition-${report.startDate}_${report.endDate}.txt`;
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([report.textReport], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        setReportNotice('Файл .TXT скачан.');
        return;
      }
      const base = FileSystem.cacheDirectory || FileSystem.documentDirectory;
      if (base) {
        const uri = `${base}${filename}`;
        await FileSystem.writeAsStringAsync(uri, report.textReport, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'text/plain', dialogTitle: 'Отчёт по питанию' });
          setReportNotice('Отчёт готов к отправке.');
          return;
        }
      }
      await Share.share({ message: report.textReport, title: filename });
    } catch {
      await Clipboard.setStringAsync(report.textReport);
      setReportNotice('Отчёт скопирован в буфер обмена.');
    }
  };

  const remKcal = Math.round(targets.kcal - todayTotals.kcal);
  const sheetAnim = useSheetAnimation(visible, { slideOffset: 28, onDismiss: onClose });
  if (!sheetAnim.mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[{ flex: 1 }, sheetAnim.backdropStyle]}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.sheet, sheetDynamicStyle, sheetAnim.sheetStyle]}>
          <View {...sheetAnim.dragHandleHandlers}>
            <View style={styles.grabberTouch}>
              <View style={styles.grabber} />
            </View>

            {/* Header */}
            <View style={styles.header}>
              <AiOrbBadge size={34} />
              <View style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <Text style={styles.headerTitle} numberOfLines={1}>AI Питание</Text>
                <Text
                  style={[styles.headerKcal, { fontVariant: ['tabular-nums'], marginTop: 1 }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                >
                  {remKcal >= 0 ? `Остаток ${remKcal} ккал` : `Профицит +${Math.abs(remKcal)} ккал`} · {selectedDate.slice(8, 10)}.{selectedDate.slice(5, 7)}.{selectedDate.slice(2, 4)}
                </Text>
              </View>
              {activeTab === 'photo' && chatSessions.length > 0 && (
                <TouchableOpacity
                  style={[styles.iconBtn, showChatHistory && styles.iconBtnActive]}
                  onPress={() => setShowChatHistory((v) => !v)}
                  activeOpacity={0.8}
                >
                  <Clock size={15} color={showChatHistory ? COLORS.neon : COLORS.textSecondary} />
                </TouchableOpacity>
              )}
              {activeTab === 'photo' && chatMessages.length > 0 && (
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={handleStartNewChat}
                  activeOpacity={0.8}
                >
                  <Plus size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.iconBtn, showSettings && styles.iconBtnActive]}
                onPress={() => setShowSettings((v) => !v)}
                activeOpacity={0.8}
              >
                <Settings2 size={15} color={showSettings ? COLORS.neon : COLORS.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.iconBtn} onPress={onClose} activeOpacity={0.8}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Segmented Top Tabs: AI Чат | Из текста | Отчёт */}
          <View style={styles.tabBar}>
            {([
              { id: 'photo' as GeminiModalTab, label: 'Ассистент', Icon: MessageSquare },
              { id: 'clipboard' as GeminiModalTab, label: 'Из текста', Icon: ClipboardPaste },
              { id: 'report' as GeminiModalTab, label: 'Отчёт', Icon: FileText },
            ]).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <TouchableOpacity
                  key={id}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                  onPress={() => setActiveTab(id)}
                  activeOpacity={0.82}
                >
                  <Icon size={13} color={active ? COLORS.neon : COLORS.textMuted} />
                  <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Compact Inline AI Key Settings */}
          {showSettings && (
            <View style={styles.settingsBox}>
              <View style={styles.settingsTopRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <View style={styles.settingsKeyIcon}>
                    <KeyRound size={12} color={COLORS.neon} />
                  </View>
                  <Text style={styles.settingsTitle}>Ключ Gemini API</Text>
                  <View style={[styles.statusPill, apiKey.trim().length > 10 ? styles.statusPillOk : styles.statusPillOff]}>
                    <View style={[styles.statusDot, { backgroundColor: apiKey.trim().length > 10 ? COLORS.success : COLORS.textMuted }]} />
                    <Text style={[styles.statusPillText, apiKey.trim().length > 10 && { color: COLORS.success }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                      {apiKey.trim().length > 10 ? 'Активен' : 'Не задан'}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} activeOpacity={0.75}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={styles.linkText}>Получить</Text>
                    <ExternalLink size={11} color={COLORS.neon} />
                  </View>
                </TouchableOpacity>
              </View>
              <View style={styles.keyInputRow}>
                <View style={styles.keyInputWrap}>
                  <TextInput
                    style={styles.keyInput}
                    value={apiKey}
                    onChangeText={setApiKey}
                    secureTextEntry={!apiKeyVisible}
                    placeholder="AIzaSy... (или настрой в Профиле)"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TouchableOpacity style={styles.eyeInlineBtn} onPress={() => setApiKeyVisible((v) => !v)} hitSlop={8}>
                    {apiKeyVisible ? <EyeOff size={14} color={COLORS.textSecondary} /> : <Eye size={14} color={COLORS.textMuted} />}
                  </TouchableOpacity>
                </View>
                <TouchableOpacity style={styles.saveSmallBtn} onPress={handleSaveSettings} activeOpacity={0.82}>
                  <Check size={15} color={COLORS.onAccent} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
              {settingsSavedNotice && <Text style={styles.savedNotice}>Ключ сохранён и готов к работе.</Text>}
            </View>
          )}

          {/* TAB 1: TEXT-ONLY AI NUTRITION CHAT + AUTO-KBZHU LOGGING */}
          {activeTab === 'photo' && (
            <AiChatTab
              styles={styles}
              selectedMeal={selectedMeal}
              setSelectedMeal={setSelectedMeal}
              showChatHistory={showChatHistory}
              chatSessions={chatSessions}
              activeSessionId={activeSessionId}
              handleStartNewChat={handleStartNewChat}
              handleSelectSession={handleSelectSession}
              handleRenameSession={handleRenameSession}
              handleDeleteSession={handleDeleteSession}
              chatMessages={chatMessages}
              chatScrollRef={chatScrollRef}
              copiedMsgId={copiedMsgId}
              editingMsgId={editingMsgId}
              handleCopyMessage={handleCopyMessage}
              handleStartEditMessage={handleStartEditMessage}
              handleCancelEdit={handleCancelEdit}
              handleDeleteMessage={handleDeleteMessage}
              handleToggleChatDraftItem={handleToggleChatDraftItem}
              handleCommitChatDrafts={handleCommitChatDrafts}
              chatBusy={chatBusy}
              chatAbortRef={chatAbortRef}
              chatError={chatError}
              lastFailedQuery={lastFailedQuery}
              chatInput={chatInput}
              setChatInput={setChatInput}
              chatInputRef={chatInputRef}
              handleSendChatQuestion={handleSendChatQuestion}
              handleCalculateTextMacros={handleCalculateTextMacros}
              pendingAttachments={pendingAttachments}
              setPendingAttachments={setPendingAttachments}
              showAttachMenu={showAttachMenu}
              setShowAttachMenu={setShowAttachMenu}
              handlePickPhotos={handlePickPhotos}
              handlePickCamera={handlePickCamera}
              handlePickDocument={handlePickDocument}
            />
          )}

          {/* TAB 2: CLIPBOARD / TEXT IMPORT */}
          {activeTab === 'clipboard' && (
            <TextImportTab
              styles={styles}
              selectedMeal={selectedMeal}
              setSelectedMeal={setSelectedMeal}
              clipText={clipText}
              setClipText={setClipText}
              clipNotice={clipNotice}
              clipDrafts={clipDrafts}
              setClipDrafts={setClipDrafts}
              saveToCatalog={saveToCatalog}
              setSaveToCatalog={setSaveToCatalog}
              handlePasteFromClipboard={handlePasteFromClipboard}
              handleCopyPrompt={handleCopyPrompt}
              handleParseClipText={handleParseClipText}
              handleAddClipDrafts={handleAddClipDrafts}
            />
          )}

          {activeTab === 'report' && (
            <NutritionReportTab
              styles={styles}
              reportRange={reportRange}
              setReportRange={setReportRange}
              report={report}
              reportNotice={reportNotice}
              handleCopyReport={handleCopyReport}
              handleExportReportTxt={handleExportReportTxt}
            />
          )}
        </Animated.View>
      </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

