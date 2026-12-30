import React, { useState } from 'react';
import {
  FlatList,
  Image,
  LayoutAnimation,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Droplets,
  Dumbbell,
  FileText,
  Flame,
  Moon,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  ShoppingBag,
  Activity,
  SlidersHorizontal,
  Trash2,
  Utensils,
  Wallet,
  X,
} from 'lucide-react-native';
import { AttachmentPickerMenu } from '../AttachmentPickerMenu';
import { ChatAttachment } from '../globalAiChat/attachments';
import { hapticSelect } from '../../utils/haptics';
import { COLORS } from '../../constants/theme';
import { MealType } from '../../types';
import { AiOrbBadge } from '../AiOrbBadge';
import { ThinkingStatusPill } from '../globalAiChat/ThinkingStatusPill';
import { AnimatedPressableCard } from '../AnimatedPressableCard';
import {
  ChatMessage,
  ChatSession,
  formatShortRu,
  isChatOverLimit,
  MEAL_LABEL_MAP,
  MEAL_OPTIONS,
} from './types';

const NUTRITION_RELATED_FOLLOWUPS = [
  'Чем лучше добрать белок до конца дня?',
  'Проверь мой баланс БЖУ на сегодня',
  'Предложи быстрый ужин в рамках нормы',
];

const NUTRITION_BENTO_PROMPTS = [
  {
    id: 'protein_gap',
    title: 'Добрать белок',
    subtitle: 'Без перебора жиров',
    tag: 'БЕЛОК',
    Icon: Flame,
    prompt: 'Чем добрать остаток белка сегодня без перебора жиров и калорий? Дай 3 конкретных варианта с граммовками.',
  },
  {
    id: 'quick_dinner',
    title: 'Быстрый ужин',
    subtitle: 'До 15 мин в норму',
    tag: '15 МИН',
    Icon: Clock,
    prompt: 'Собери 3 быстрых варианта ужина под мой остаток КБЖУ сегодня (готовка до 15 минут).',
  },
  {
    id: 'today_audit',
    title: 'Разбор рациона',
    subtitle: 'Просадки и баланс',
    tag: 'АУДИТ',
    Icon: Activity,
    prompt: 'Разбери мой рацион за сегодня: где просадки по белку, клетчатке или жирам и что лучше улучшить?',
  },
  {
    id: 'calorie_adjust',
    title: 'Коррекция ккал',
    subtitle: 'По весу за неделю',
    tag: 'ВЕС',
    Icon: Scale,
    prompt: 'Оцени моё питание и динамику веса за неделю: нужно ли сейчас менять целевой калораж?',
  },
  {
    id: 'pre_post_workout',
    title: 'До и после зала',
    subtitle: 'Энергия и отклик',
    tag: 'ТАЙМИНГ',
    Icon: Dumbbell,
    prompt: 'Что лучше съесть за 1.5 часа до силовой тренировки и сразу после неё с учётом моей цели и КБЖУ?',
  },
  {
    id: 'tomorrow_plan',
    title: 'Меню на завтра',
    subtitle: 'Весь день в цель',
    tag: 'ПЛАН',
    Icon: Calendar,
    prompt: 'Составь чёткое меню на завтра (завтрак, обед, ужин, перекус) с граммовками ровно под мою норму КБЖУ.',
  },
  {
    id: 'on_the_go',
    title: 'Перекусы с собой',
    subtitle: 'Без готовки',
    tag: 'ДОРОГА',
    Icon: ShoppingBag,
    prompt: 'Подбери 5 высокобелковых перекусов из обычного магазина, которые не нужно готовить и удобно взять с собой.',
  },
  {
    id: 'budget_diet',
    title: 'Бюджетный рацион',
    subtitle: 'Выгодно по белку',
    tag: 'ЭКОНОМ',
    Icon: Wallet,
    prompt: 'Собери бюджетный набор продуктов на день, чтобы добрать мою норму белка и калорий максимально выгодно.',
  },
  {
    id: 'after_cheat',
    title: 'После переедания',
    subtitle: 'Мягкий откат',
    tag: 'БАЛАНС',
    Icon: RefreshCw,
    prompt: 'Если я перебрал по калориям вчера, как мягко выровнять рацион за ближайшие 2–3 дня без жёстких голодовок?',
  },
  {
    id: 'hydration',
    title: 'Вода и соль',
    subtitle: 'Гидрация и памп',
    tag: 'ВОДА',
    Icon: Droplets,
    prompt: 'Рассчитай оптимальный объём воды и электролитов на день под мой вес и режим тренировок.',
  },
  {
    id: 'night_hunger',
    title: 'Вечерний голод',
    subtitle: 'Лёгкое до сна',
    tag: 'ВЕЧЕР',
    Icon: Moon,
    prompt: 'Что съесть поздно вечером при сильном голоде, чтобы не вылететь из калоража и не испортить сон?',
  },
  {
    id: 'food_swaps',
    title: 'Замены продуктов',
    subtitle: 'Чище по составу',
    tag: 'СВАП',
    Icon: Utensils,
    prompt: 'Какие 5 умных замен привычных продуктов помогут мне легче держать белок и не перебирать скрытые жиры?',
  },
];

function renderPerplexityRichText(text: string, baseStyle: any, boldStyle: any) {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={baseStyle} selectable>
      {segments.map((seg, i) => {
        if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
          return (
            <Text key={i} style={boldStyle}>
              {seg.slice(2, -2)}
            </Text>
          );
        }
        return <React.Fragment key={i}>{seg}</React.Fragment>;
      })}
    </Text>
  );
}

export interface AiChatTabProps {
  styles: any;
  selectedMeal: MealType;
  setSelectedMeal: (m: MealType) => void;
  showChatHistory: boolean;
  chatSessions: ChatSession[];
  activeSessionId: string | null;
  handleStartNewChat: () => void;
  handleSelectSession: (s: ChatSession) => void;
  handleRenameSession?: (id: string, newTitle: string) => void;
  handleDeleteSession: (id: string) => void;
  chatMessages: ChatMessage[];
  chatScrollRef: React.RefObject<FlatList<ChatMessage>>;
  copiedMsgId: string | null;
  editingMsgId: string | null;
  handleCopyMessage: (msgId: string, text: string) => void | Promise<void>;
  handleStartEditMessage: (msg: ChatMessage) => void;
  handleCancelEdit: () => void;
  handleDeleteMessage?: (msgId: string) => void;
  handleToggleChatDraftItem: (msgId: string, itemId: string) => void;
  handleCommitChatDrafts: (msgId: string) => void;
  chatBusy: boolean;
  chatAbortRef: React.MutableRefObject<AbortController | null>;
  chatError: string | null;
  lastFailedQuery: string | null;
  chatInput: string;
  setChatInput: (s: string) => void;
  chatInputRef: React.RefObject<TextInput>;
  handleSendChatQuestion: (override?: string) => void;
  handleCalculateTextMacros: () => void | Promise<void>;
  pendingAttachments: ChatAttachment[];
  setPendingAttachments: React.Dispatch<React.SetStateAction<ChatAttachment[]>>;
  showAttachMenu: boolean;
  setShowAttachMenu: React.Dispatch<React.SetStateAction<boolean>>;
  handlePickPhotos: () => void;
  handlePickCamera: () => void;
  handlePickDocument: () => void;
}

export const AiChatTab: React.FC<AiChatTabProps> = React.memo(({
  styles,
  selectedMeal,
  setSelectedMeal,
  showChatHistory,
  chatSessions,
  activeSessionId,
  handleStartNewChat,
  handleSelectSession,
  handleRenameSession,
  handleDeleteSession,
  chatMessages,
  chatScrollRef,
  copiedMsgId,
  editingMsgId,
  handleCopyMessage,
  handleStartEditMessage,
  handleCancelEdit,
  handleDeleteMessage,
  handleToggleChatDraftItem,
  handleCommitChatDrafts,
  chatBusy,
  chatAbortRef,
  chatError,
  lastFailedQuery,
  chatInput,
  setChatInput,
  chatInputRef,
  handleSendChatQuestion,
  handleCalculateTextMacros,
  pendingAttachments,
  setPendingAttachments,
  showAttachMenu,
  setShowAttachMenu,
  handlePickPhotos,
  handlePickCamera,
  handlePickDocument,
}) => {
  const canSend = (chatInput.trim().length > 0 || pendingAttachments.length > 0) && !chatBusy;
  const [promptsExpanded, setPromptsExpanded] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const togglePrompts = () => {
    hapticSelect();
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setPromptsExpanded((v) => !v);
  };

  return (
    <View style={styles.chatContainer}>
      {/* Sleek Meal Segmented Control */}
      <View style={styles.mealSegment}>
        {MEAL_OPTIONS.map((m) => {
          const active = selectedMeal === m.id;
          return (
            <TouchableOpacity
              key={m.id}
              style={[styles.mealChip, active && styles.mealChipActive]}
              onPress={() => setSelectedMeal(m.id)}
              activeOpacity={0.8}
            >
              <Text style={[styles.mealChipText, active && styles.mealChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.76}>{m.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {showChatHistory && (
        <View style={styles.historyDrawer}>
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Библиотека ({chatSessions.length})</Text>
            <TouchableOpacity
              style={styles.historyNewBtn}
              onPress={handleStartNewChat}
              activeOpacity={0.8}
            >
              <Plus size={12} color={COLORS.neon} />
              <Text style={styles.historyNewText}>Новый тред</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={{ maxHeight: 184 }} showsVerticalScrollIndicator={false}>
            {chatSessions.map((s) => {
              const isActive = s.id === activeSessionId;
              const isRenaming = renamingId === s.id;
              if (isRenaming) {
                return (
                  <View
                    key={s.id}
                    style={[styles.historyRow, styles.historyRowActive, { gap: 6 }]}
                  >
                    <TextInput
                      style={{
                        flex: 1,
                        height: 32,
                        paddingHorizontal: 9,
                        borderRadius: 8,
                        backgroundColor: COLORS.bgInput,
                        borderWidth: 1,
                        borderColor: COLORS.neon,
                        color: COLORS.textPrimary,
                        fontSize: 12.5,
                        fontWeight: '600',
                      }}
                      value={renameDraft}
                      onChangeText={setRenameDraft}
                      maxLength={60}
                      autoFocus
                      selectTextOnFocus
                      returnKeyType="done"
                      onSubmitEditing={() => {
                        if (renameDraft.trim() && handleRenameSession) {
                          handleRenameSession(s.id, renameDraft.trim());
                        }
                        setRenamingId(null);
                      }}
                    />
                    <TouchableOpacity
                      style={[styles.historyDelBtn, { backgroundColor: COLORS.neon }]}
                      onPress={() => {
                        if (renameDraft.trim() && handleRenameSession) {
                          handleRenameSession(s.id, renameDraft.trim());
                        }
                        setRenamingId(null);
                      }}
                      activeOpacity={0.75}
                    >
                      <Check size={13} color={COLORS.onAccent} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.historyDelBtn}
                      onPress={() => setRenamingId(null)}
                      activeOpacity={0.75}
                    >
                      <X size={13} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>
                );
              }
              return (
                <View
                  key={s.id}
                  style={[styles.historyRow, isActive && styles.historyRowActive]}
                >
                  <View style={[styles.historyAccentBar, isActive && styles.historyAccentBarActive]} />
                  <TouchableOpacity
                    style={{ flex: 1, minWidth: 0, paddingVertical: 2 }}
                    onPress={() => handleSelectSession(s)}
                    activeOpacity={0.75}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text
                        style={[styles.historyRowTitle, isActive && { color: COLORS.textPrimary }]}
                        numberOfLines={1}
                      >
                        {s.title}
                      </Text>
                      {isActive && (
                        <View style={styles.historyActivePill}>
                          <Text style={styles.historyActivePillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>текущий</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.historyRowMeta}>
                      {formatShortRu(s.updatedAt.slice(0, 10))} ({s.messages.length} сообщ.)
                    </Text>
                  </TouchableOpacity>
                  {!!handleRenameSession && (
                    <TouchableOpacity
                      style={styles.historyDelBtn}
                      onPress={() => {
                        hapticSelect();
                        setRenamingId(s.id);
                        setRenameDraft(s.title);
                      }}
                      activeOpacity={0.7}
                      hitSlop={8}
                    >
                      <Pencil size={13} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.historyDelBtn}
                    onPress={() => handleDeleteSession(s.id)}
                    activeOpacity={0.7}
                    hitSlop={8}
                  >
                    <Trash2 size={14} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}

      {isChatOverLimit(chatMessages) && (
        <View style={styles.rolloverNotice}>
          <Text style={styles.rolloverNoticeText}>
            Тред стал длинным — следующий запрос откроет новый, этот сохранится в истории.
          </Text>
        </View>
      )}

      <FlatList
        ref={chatScrollRef}
        data={chatMessages}
        keyExtractor={(msg) => msg.id}
        style={styles.chatScroll}
        contentContainerStyle={styles.chatContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews
        initialNumToRender={12}
        windowSize={7}
        ListEmptyComponent={
          <View style={styles.emptyChatBox}>
            <AiOrbBadge size={48} style={{ marginBottom: 6 }} />
            <Text style={styles.emptyChatTitle}>AI Нутрициолог</Text>
            <Text style={styles.emptyChatSub}>
              Напиши, что съел, или прикрепи фото — посчитаю КБЖУ и добавлю в дневник.
            </Text>

            <TouchableOpacity
              style={styles.promptsToggleCard}
              onPress={togglePrompts}
              activeOpacity={0.8}
            >
              <View style={styles.promptsToggleLeft}>
                <View style={styles.promptsToggleIcon}>
                  <SlidersHorizontal size={14} color={COLORS.neon} />
                </View>
                <View>
                  <Text style={styles.promptsToggleTitle}>Быстрые запросы</Text>
                  <Text style={styles.promptsToggleSub}>
                    {promptsExpanded ? 'Нажми, чтобы свернуть' : `${NUTRITION_BENTO_PROMPTS.length} готовых сценариев питания`}
                  </Text>
                </View>
              </View>
              <View style={styles.promptsTogglePill}>
                <Text style={styles.promptsTogglePillText}>
                  {promptsExpanded ? 'Свернуть' : 'Открыть'}
                </Text>
                {promptsExpanded ? (
                  <ChevronUp size={13} color={COLORS.neon} />
                ) : (
                  <ChevronDown size={13} color={COLORS.neon} />
                )}
              </View>
            </TouchableOpacity>

            {promptsExpanded && (
              <View style={styles.bentoGrid}>
                {NUTRITION_BENTO_PROMPTS.map(({ id, title, subtitle, prompt, Icon }) => (
                  <AnimatedPressableCard
                    key={id}
                    style={styles.bentoCard}
                    scaleTo={0.96}
                    onPress={() => {
                      hapticSelect();
                      handleSendChatQuestion(prompt);
                    }}
                  >
                    <View
                      style={[
                        styles.bentoIconWrap,
                        { backgroundColor: COLORS.neonDim },
                      ]}
                    >
                      <Icon size={14} color={COLORS.neon} strokeWidth={2.1} />
                    </View>
                    <View>
                      <Text style={styles.bentoTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                        {title}
                      </Text>
                      <Text style={styles.bentoSub} numberOfLines={1}>
                        {subtitle}
                      </Text>
                    </View>
                  </AnimatedPressableCard>
                ))}
              </View>
            )}
          </View>
        }
        renderItem={({ item: msg, index }) => {
          const isUser = msg.role === 'user';
          const isCopied = copiedMsgId === msg.id;
          const isEditing = editingMsgId === msg.id;
          const isLastAi = !isUser && index === chatMessages.length - 1;
          const msgMealLabel = MEAL_LABEL_MAP[msg.meal || selectedMeal];
          const selectedDrafts = (msg.drafts || []).filter((d) => d.selected);
          const totalDraftKcal = Math.round(selectedDrafts.reduce((acc, d) => acc + (d.kcal || 0), 0));

          if (isUser) {
            return (
              <View
                key={msg.id}
                style={[
                  styles.pplxQueryBlock,
                  index > 0 && styles.pplxQuerySeparated,
                  isEditing && styles.msgEditing,
                ]}
              >
                <Text selectable style={styles.pplxQueryTitle}>
                  {msg.text}
                </Text>
                <View style={styles.msgActionRow}>
                  <TouchableOpacity
                    style={styles.msgActionBtn}
                    onPress={() => handleStartEditMessage(msg)}
                    activeOpacity={0.75}
                  >
                    <Pencil size={11} color={COLORS.textMuted} />
                    <Text style={styles.msgActionText}>Изменить</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.msgActionBtn}
                    onPress={() => handleCopyMessage(msg.id, msg.text)}
                    activeOpacity={0.75}
                  >
                    {isCopied ? (
                      <Check size={11} color={COLORS.success} />
                    ) : (
                      <Copy size={11} color={COLORS.textMuted} />
                    )}
                    <Text style={[styles.msgActionText, isCopied && { color: COLORS.success }]}>
                      {isCopied ? 'Скопировано' : 'Копировать'}
                    </Text>
                  </TouchableOpacity>
                  {!!handleDeleteMessage && (
                    <TouchableOpacity
                      style={styles.msgActionBtn}
                      onPress={() => handleDeleteMessage(msg.id)}
                      activeOpacity={0.75}
                    >
                      <Trash2 size={11} color={COLORS.danger} />
                      <Text style={[styles.msgActionText, { color: COLORS.danger }]}>Удалить</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }

          return (
            <View key={msg.id} style={styles.pplxAnswerBlock}>
              {/* Perplexity Answer Header */}
              <View style={styles.pplxAnswerHeader}>
                <View style={styles.pplxAnswerHeaderLeft}>
                  <AiOrbBadge size={18} />
                  <Text style={styles.pplxAnswerLabel}>Ответ</Text>
                </View>
                {!!msg.modelUsed && (
                  <View style={styles.pplxModelPill}>
                    <Text style={styles.msgModelMeta}>{msg.modelUsed}</Text>
                  </View>
                )}
              </View>

              {renderPerplexityRichText(msg.text, styles.msgAiText, styles.msgAiBold)}

              {msg.drafts && msg.drafts.length > 0 && (
                <View style={styles.draftsList}>
                  {msg.drafts.map((d) => (
                    <TouchableOpacity
                      key={d.id}
                      style={[
                        styles.draftItemRow,
                        !d.selected && styles.draftItemRowMuted,
                      ]}
                      onPress={() => handleToggleChatDraftItem(msg.id, d.id)}
                      disabled={msg.committed}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.checkBox, d.selected && styles.checkBoxOn]}>
                        {d.selected && <Check size={10} color={COLORS.onAccent} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.draftName}>{d.name}, {d.grams} г</Text>
                        <Text style={styles.draftMacros}>
                          {d.kcal} ккал · Б {d.protein} · Ж {d.fats} · У {d.carbs}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={[
                      styles.commitBtn,
                      msg.committed && styles.commitBtnDone,
                      (!msg.committed && selectedDrafts.length === 0) && styles.btnDisabled,
                    ]}
                    onPress={() => handleCommitChatDrafts(msg.id)}
                    disabled={msg.committed || selectedDrafts.length === 0}
                    activeOpacity={0.82}
                  >
                    <Check size={14} color={msg.committed ? COLORS.success : COLORS.onAccent} />
                    <Text style={[styles.commitBtnText, msg.committed && { color: COLORS.success }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                      {msg.committed
                        ? `Внесено в ${msgMealLabel} (+${totalDraftKcal} ккал)`
                        : `Внести в ${msgMealLabel} (+${totalDraftKcal} ккал)`}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.msgFooterRow}>
                <View style={styles.msgActionRow}>
                  <TouchableOpacity
                    style={styles.msgActionBtn}
                    onPress={() => handleCopyMessage(msg.id, msg.text)}
                    activeOpacity={0.75}
                  >
                    {isCopied ? (
                      <Check size={11} color={COLORS.success} />
                    ) : (
                      <Copy size={11} color={COLORS.textMuted} />
                    )}
                    <Text style={[styles.msgActionText, isCopied && { color: COLORS.success }]}>
                      {isCopied ? 'Скопировано' : 'Копировать'}
                    </Text>
                  </TouchableOpacity>
                  {!!handleDeleteMessage && (
                    <TouchableOpacity
                      style={styles.msgActionBtn}
                      onPress={() => handleDeleteMessage(msg.id)}
                      activeOpacity={0.75}
                      accessibilityLabel="Удалить ответ"
                    >
                      <Trash2 size={11} color={COLORS.danger} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {isLastAi && !chatBusy && (
                <View style={styles.pplxRelatedWrap}>
                  <Text style={styles.pplxRelatedHeading}>Спроси дальше</Text>
                  {NUTRITION_RELATED_FOLLOWUPS.map((q) => (
                    <TouchableOpacity
                      key={q}
                      style={styles.pplxRelatedRow}
                      onPress={() => handleSendChatQuestion(q)}
                      activeOpacity={0.78}
                    >
                      <Text style={styles.pplxRelatedText} numberOfLines={2}>{q}</Text>
                      <View style={styles.pplxRelatedPlus}>
                        <Plus size={12} color={COLORS.neon} strokeWidth={2.4} />
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          );
        }}
        ListFooterComponent={
          <>
            {chatBusy && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <ThinkingStatusPill statusLabel="Считаю КБЖУ…" />
                <TouchableOpacity
                  style={styles.msgActionBtn}
                  onPress={() => chatAbortRef.current?.abort()}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.msgActionText, { color: COLORS.danger }]}>Отмена</Text>
                </TouchableOpacity>
              </View>
            )}

            {!!chatError && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{chatError}</Text>
                {!!lastFailedQuery && !chatBusy && (
                  <TouchableOpacity
                    style={styles.retryBtn}
                    onPress={() => handleSendChatQuestion(lastFailedQuery)}
                    activeOpacity={0.8}
                  >
                    <RotateCcw size={12} color={COLORS.textPrimary} />
                    <Text style={styles.retryBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Повторить</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        }
      />

      {/* Perplexity-Style Floating Ask Box Composer */}
      <View style={styles.chatComposer}>
        {editingMsgId && (
          <View style={styles.editingBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pencil size={11} color={COLORS.neon} />
              <Text style={styles.editingBannerText}>Редактирование запроса</Text>
            </View>
            <TouchableOpacity onPress={handleCancelEdit} hitSlop={8}>
              <X size={14} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
        )}

        <AttachmentPickerMenu
          visible={showAttachMenu}
          onPickPhotos={handlePickPhotos}
          onPickCamera={handlePickCamera}
          onPickDocument={handlePickDocument}
          onClose={() => setShowAttachMenu(false)}
        />

        {pendingAttachments.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
          >
            {pendingAttachments.map((att) =>
              att.kind === 'image' && att.uri ? (
                <View key={att.id} style={{ position: 'relative', width: 54, height: 54, borderRadius: 11, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.borderStrong }}>
                  <Image source={{ uri: att.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  <TouchableOpacity
                    style={{ position: 'absolute', top: 3, right: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center' }}
                    onPress={() => setPendingAttachments((p) => p.filter((x) => x.id !== att.id))}
                  >
                    <X size={10} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              ) : (
                <View key={att.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 11, backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.border }}>
                  <FileText size={13} color={COLORS.warning} />
                  <Text style={{ color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '600', maxWidth: 120 }} numberOfLines={1}>
                    {att.name}
                  </Text>
                  <TouchableOpacity onPress={() => setPendingAttachments((p) => p.filter((x) => x.id !== att.id))}>
                    <X size={12} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>
              )
            )}
          </ScrollView>
        )}

        <View style={[styles.composerCard, (inputFocused || canSend) && styles.composerCardActive]}>
          <TextInput
            ref={chatInputRef}
            style={styles.chatInput}
            value={chatInput}
            onChangeText={setChatInput}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            placeholder="Спроси или прикрепи фото/файл…"
            placeholderTextColor={COLORS.textMuted}
            multiline
            maxLength={700}
          />
          <View style={styles.composerBottomRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 }}>
              <TouchableOpacity
                style={[
                  styles.chatCalcPill,
                  (showAttachMenu || pendingAttachments.length > 0) && {
                    backgroundColor: COLORS.neonDim,
                    borderColor: COLORS.borderStrong,
                  },
                ]}
                onPress={() => {
                  hapticSelect();
                  setShowAttachMenu((v) => !v);
                }}
                activeOpacity={0.8}
                accessibilityLabel="Прикрепить фото или файл"
              >
                <Paperclip size={12} color={showAttachMenu || pendingAttachments.length > 0 ? COLORS.neon : COLORS.textSecondary} />
                <Text style={[styles.chatCalcPillText, (showAttachMenu || pendingAttachments.length > 0) && { color: COLORS.neon }]} numberOfLines={1}>
                  Прикрепить
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.chatCalcPill, (!chatInput.trim() || chatBusy) && styles.btnDisabled]}
                onPress={() => handleCalculateTextMacros()}
                disabled={!chatInput.trim() || chatBusy}
                activeOpacity={0.82}
              >
                <Utensils size={12} color={COLORS.neon} />
                <Text style={styles.chatCalcPillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Только КБЖУ</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.pplxSendCircle, !canSend && styles.pplxSendCircleIdle]}
              onPress={() => handleSendChatQuestion()}
              disabled={!canSend}
              activeOpacity={0.84}
              accessibilityLabel={editingMsgId ? 'Сохранить' : 'Отправить'}
            >
              <ArrowUp size={16} strokeWidth={2.5} color={canSend ? COLORS.onAccent : COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
});
