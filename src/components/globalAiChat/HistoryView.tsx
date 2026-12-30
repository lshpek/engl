import React, { useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Check, ChevronLeft, Pencil, Plus, Search, Trash2, X } from 'lucide-react-native';
import { COLORS, HIT_SLOP_SM } from '../../constants/theme';
import { hapticLight, hapticSelect } from '../../utils/haptics';

export interface HistorySessionItem {
  id: string;
  title: string;
  updatedAt: number;
  messages: Array<{ text: string }>;
}

interface Props {
  styles: any;
  historyQuery: string;
  setHistoryQuery: (v: string) => void;
  filteredHistory: HistorySessionItem[];
  activeSessionId?: string;
  formatDateShort: (ts: number) => string;
  onCloseHistory: () => void;
  onSelectSession: (id: string) => void;
  onRenameSession: (id: string, newTitle: string) => void;
  onDeleteSession: (id: string) => void;
  onNewChat: () => void;
}

export const GlobalAiHistoryView: React.FC<Props> = React.memo(({
  styles,
  historyQuery,
  setHistoryQuery,
  filteredHistory,
  activeSessionId,
  formatDateShort,
  onCloseHistory,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  onNewChat,
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const startRename = (s: HistorySessionItem) => {
    hapticSelect();
    setRenamingId(s.id);
    setRenameDraft(s.title);
  };

  const commitRename = () => {
    if (!renamingId) return;
    const clean = renameDraft.trim();
    if (clean.length > 0) {
      hapticLight();
      onRenameSession(renamingId, clean);
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const cancelRename = () => {
    hapticSelect();
    setRenamingId(null);
    setRenameDraft('');
  };

  return (
    <View style={styles.historyFullScreen}>
      <View style={styles.historyTopBar}>
        <TouchableOpacity
          style={styles.historyBackBtn}
          onPress={() => {
            hapticSelect();
            onCloseHistory();
          }}
          activeOpacity={0.8}
        >
          <ChevronLeft size={14} color={COLORS.textSecondary} />
          <Text style={styles.historyBackText}>К чату</Text>
        </TouchableOpacity>
        <Text style={styles.historyHeading}>История чатов</Text>
        <View style={{ width: 68 }} />
      </View>

      <View style={styles.historySearchBox}>
        <Search size={14} color={COLORS.textMuted} />
        <TextInput
          style={styles.historySearchInput}
          value={historyQuery}
          onChangeText={setHistoryQuery}
          placeholder="Поиск по чатам…"
          placeholderTextColor={COLORS.textMuted}
        />
        {!!historyQuery && (
          <TouchableOpacity onPress={() => setHistoryQuery('')} hitSlop={HIT_SLOP_SM}>
            <X size={13} color={COLORS.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        style={styles.historyFullList}
        contentContainerStyle={styles.historyFullContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {filteredHistory.length === 0 ? (
          <Text style={styles.historyEmptyText}>Ничего не найдено</Text>
        ) : (
          filteredHistory.map((s) => {
            const isCur = s.id === activeSessionId;
            const isRenaming = renamingId === s.id;
            const lastMsg = s.messages[s.messages.length - 1];

            if (isRenaming) {
              return (
                <View key={s.id} style={[styles.historyCard, styles.historyCardActive]}>
                  {isCur && <View style={styles.historyActiveBar} />}
                  <View style={styles.historyRenameRow}>
                    <TextInput
                      style={styles.historyRenameInput}
                      value={renameDraft}
                      onChangeText={setRenameDraft}
                      placeholder="Название чата…"
                      placeholderTextColor={COLORS.textMuted}
                      maxLength={60}
                      autoFocus
                      selectTextOnFocus
                      returnKeyType="done"
                      onSubmitEditing={commitRename}
                    />
                    <TouchableOpacity
                      style={styles.historyRenameSaveBtn}
                      hitSlop={HIT_SLOP_SM}
                      onPress={commitRename}
                      activeOpacity={0.8}
                      accessibilityLabel="Сохранить название"
                    >
                      <Check size={14} color={COLORS.onAccent} strokeWidth={2.6} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.historyRenameCancelBtn}
                      hitSlop={HIT_SLOP_SM}
                      onPress={cancelRename}
                      activeOpacity={0.8}
                      accessibilityLabel="Отмена"
                    >
                      <X size={14} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            }

            return (
              <TouchableOpacity
                key={s.id}
                style={[styles.historyCard, isCur && styles.historyCardActive]}
                onPress={() => onSelectSession(s.id)}
                activeOpacity={0.82}
              >
                {isCur && <View style={styles.historyActiveBar} />}
                <View style={styles.historyCardBody}>
                  <Text style={styles.historyCardTitle} numberOfLines={1}>
                    {s.title}
                  </Text>
                  {!!lastMsg?.text && (
                    <Text style={styles.historyCardPreview} numberOfLines={2}>
                      {lastMsg.text.replace(/\s+/g, ' ').trim()}
                    </Text>
                  )}
                  <Text style={styles.historyCardMeta} numberOfLines={1}>
                    {s.messages.length} сообщ. · {formatDateShort(s.updatedAt)}
                  </Text>
                </View>
                <View style={styles.historyCardActions}>
                  <TouchableOpacity
                    style={styles.historyRenameBtn}
                    hitSlop={HIT_SLOP_SM}
                    onPress={() => startRename(s)}
                    activeOpacity={0.78}
                    accessibilityLabel="Переименовать чат"
                  >
                    <Pencil size={13} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.historyDeleteBtn}
                    hitSlop={HIT_SLOP_SM}
                    onPress={() => onDeleteSession(s.id)}
                    activeOpacity={0.78}
                    accessibilityLabel="Удалить чат"
                  >
                    <Trash2 size={14} color="#F87171" />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      <TouchableOpacity style={styles.historyNewCta} onPress={onNewChat} activeOpacity={0.85}>
        <Plus size={16} color={COLORS.onAccent} strokeWidth={2.6} />
        <Text style={styles.historyNewCtaText}>Новый чат</Text>
      </TouchableOpacity>
    </View>
  );
});
