import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AlertTriangle, ChevronDown, ChevronUp, Moon, Zap } from 'lucide-react-native';
import { COLORS, HIT_SLOP_SM } from '../../constants/theme';
import { playUiFeedbackSound } from '../../utils/calculations';
import { activateDeloadWeek, cancelDeloadWeek } from '../../utils/deloadEngine';
import {
  addSleepSession,
  dismissAutoSleepSuggestion,
  formatSleepBreakdown,
  PendingAutoSleep,
  saveSleepLog,
  SleepLogEntry,
} from '../../utils/sleepTracker';
import { WorkoutSessionLog } from '../../types';

export interface SleepWidgetCardProps {
  styles: any;
  sessions: WorkoutSessionLog[];
  deloadAssessment: any;
  setDeloadUntilIso: (iso: string | null) => void;
  sleepSummary: any;
  sleepEditorOpen: boolean;
  setSleepEditorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleAskSleepAi: () => void;
  sleepAiBusy: boolean;
  sleepAiAdvice: string | null;
  setSleepAiAdvice: (s: string | null) => void;
  pendingAutoSleep: PendingAutoSleep | null;
  setPendingAutoSleep: React.Dispatch<React.SetStateAction<PendingAutoSleep | null>>;
  setSleepLogs: React.Dispatch<React.SetStateAction<SleepLogEntry[]>>;
  setBedtimeActive: (v: boolean) => void;
  handleRemoveSleepSession: (date: string, sessionId: string) => void;
  customSleepInput: string;
  setCustomSleepInput: (s: string) => void;
  parsedSleepDraft: number;
  handleCommitSleepDraft: (isNapAuto: boolean) => void;
  randomQuoteIndex: number;
  showExplicitQuote: boolean;
  setShowExplicitQuote: React.Dispatch<React.SetStateAction<boolean>>;
  handleNextRandomQuote: () => void;
}

export const SleepWidgetCard: React.FC<SleepWidgetCardProps> = React.memo(({
  styles,
  sessions,
  deloadAssessment,
  setDeloadUntilIso,
  sleepSummary,
  sleepEditorOpen,
  setSleepEditorOpen,
  handleAskSleepAi,
  sleepAiBusy,
  sleepAiAdvice,
  setSleepAiAdvice,
  pendingAutoSleep,
  setPendingAutoSleep,
  setSleepLogs,
  setBedtimeActive,
  handleRemoveSleepSession,
  customSleepInput,
  setCustomSleepInput,
  parsedSleepDraft,
  handleCommitSleepDraft,
  randomQuoteIndex,
  showExplicitQuote,
  setShowExplicitQuote,
  handleNextRandomQuote,
}) => {
  const [expanded, setExpanded] = React.useState(false);
  const isOpen = expanded || sleepEditorOpen || Boolean(pendingAutoSleep);

  const cnsShort =
    deloadAssessment.activeDaysLeft > 0
      ? `Разгрузка (${deloadAssessment.activeDaysLeft} дн.)`
      : sleepSummary.readinessBadge === 'green'
      ? 'ЦНС свежая'
      : sleepSummary.readinessBadge === 'yellow'
      ? 'ЦНС средняя'
      : 'ЦНС устала';
  const dotColor =
    deloadAssessment.activeDaysLeft > 0 || sleepSummary.readinessBadge === 'yellow'
      ? COLORS.gold
      : sleepSummary.readinessBadge === 'green'
      ? COLORS.success
      : COLORS.warning;
  const lastSleepH = Number(sleepSummary.todayTotalHours || sleepSummary.avgHours || 0);
  const sleepH = Math.floor(lastSleepH);
  const sleepM = Math.round((lastSleepH - sleepH) * 60);
  const sleepText = lastSleepH > 0 ? `Сон ${sleepH}ч ${sleepM > 0 ? `${sleepM}м` : ''}`.trim() : 'Сон не внесён';
  const deloadShort =
    deloadAssessment.activeDaysLeft > 0
      ? `активна`
      : deloadAssessment.level === 'deload_recommended'
      ? 'нужна разгрузка'
      : typeof deloadAssessment.daysUntilRecommended === 'number' && deloadAssessment.daysUntilRecommended > 0
      ? `Разгрузка через ${deloadAssessment.daysUntilRecommended} дн.`
      : 'Без усталости';

  if (!isOpen) {
    return (
      <TouchableOpacity
        style={styles.compactStatusBar}
        activeOpacity={0.82}
        onPress={() => {
          playUiFeedbackSound('tap');
          setExpanded(true);
        }}
        accessibilityLabel="Открыть готовность ЦНС и сон"
      >
        <View style={[styles.compactStatusDot, { backgroundColor: dotColor }]} />
        <Text style={styles.compactStatusText} numberOfLines={1}>
          {cnsShort}  •  {sleepText}  •  {deloadShort}
        </Text>
        <ChevronDown size={16} color={COLORS.textSecondary} />
      </TouchableOpacity>
    );
  }

  return (
    <>
      <TouchableOpacity
        style={styles.compactStatusCollapseRow}
        activeOpacity={0.8}
        onPress={() => {
          playUiFeedbackSound('tap');
          setSleepEditorOpen(false);
          setExpanded(false);
        }}
      >
        <View style={[styles.compactStatusDot, { backgroundColor: dotColor }]} />
        <Text style={styles.compactStatusCollapseText}>Свернуть ЦНС и сон</Text>
        <ChevronUp size={15} color={COLORS.textSecondary} />
      </TouchableOpacity>
      {/* ЕДИНАЯ КАРТОЧКА: ГОТОВНОСТЬ ЦНС, СОН И АВТО-РАЗГРУЗКА */}
      <View
        style={[
          styles.deloadCard,
          deloadAssessment.activeDaysLeft > 0
            ? styles.deloadCardActive
            : deloadAssessment.level === 'deload_recommended'
            ? styles.deloadCardWarn
            : null,
        ]}
      >
        <View style={styles.deloadTopRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 }}>
              {sleepSummary.readinessBadge === 'green' ? (
                <Zap size={12} color={COLORS.success} />
              ) : sleepSummary.readinessBadge === 'yellow' ? (
                <Moon size={12} color={COLORS.gold} />
              ) : (
                <AlertTriangle size={12} color="#F59E0B" />
              )}
              <Text
                style={[
                  styles.deloadEyebrow,
                  sleepSummary.readinessBadge === 'green'
                    ? { color: COLORS.success }
                    : sleepSummary.readinessBadge === 'yellow'
                    ? { color: COLORS.gold }
                    : { color: '#F59E0B' },
                ]}
                numberOfLines={1}
              >
                {deloadAssessment.activeDaysLeft > 0
                  ? `Разгрузка активна: осталось ${deloadAssessment.activeDaysLeft} дн.`
                  : `Готовность: ${sleepSummary.readinessBadge === 'green' ? 'высокая' : sleepSummary.readinessBadge === 'yellow' ? 'средняя' : 'низкая'}`}
              </Text>
            </View>
            <Text style={styles.deloadHeadline}>
              {deloadAssessment.activeDaysLeft === 0 &&
              deloadAssessment.level !== 'deload_recommended' &&
              sleepSummary.readinessBadge === 'red'
                ? 'Недосып снижает готовность — побереги ЦНС'
                : deloadAssessment.headline}
            </Text>
          </View>
          {deloadAssessment.activeDaysLeft > 0 ? (
            <TouchableOpacity
              style={styles.deloadStopBtn}
              onPress={() => {
                playUiFeedbackSound('tap');
                void cancelDeloadWeek().then(() => setDeloadUntilIso(null));
              }}
              activeOpacity={0.82}
            >
              <Text style={styles.deloadStopBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Снять</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.deloadStartBtn,
                deloadAssessment.level === 'deload_recommended' && styles.deloadStartBtnUrgent,
              ]}
              onPress={() => {
                playUiFeedbackSound('finishSet');
                void activateDeloadWeek(7).then(setDeloadUntilIso);
              }}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.deloadStartBtnText,
                  deloadAssessment.level === 'deload_recommended' && { color: COLORS.onAccent },
                ]}
               numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                Разгрузка 7 дн.
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.deloadBarTrack}>
          <View
            style={[
              styles.deloadBarFill,
              {
                width: `${Math.max(8, sleepSummary.readinessScore)}%`,
                backgroundColor:
                  sleepSummary.readinessBadge === 'green'
                    ? COLORS.success
                    : sleepSummary.readinessBadge === 'yellow'
                    ? COLORS.gold
                    : '#F59E0B',
              },
            ]}
          />
        </View>

        <Text style={styles.deloadReasonText}>{sleepSummary.readinessAdvice}</Text>

        {/* УМНЫЙ ТРЕКЕР СНА (СВОЙ ВВОД 0.5–14 Ч + АВТО-СОН + AI-СОМНОЛОГ) */}
        <View style={styles.sleepStripBox}>
          {pendingAutoSleep ? (
            <View style={styles.sleepAutoRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.sleepStripLabel}>
                  {pendingAutoSleep.isNap ? 'Дневной сон' : 'Авто-сон'}: {pendingAutoSleep.bedTime} → {pendingAutoSleep.wakeTime}
                </Text>
                <Text style={styles.sleepStripSub}>
                  {pendingAutoSleep.isNap ? 'Прибавится к сегодняшнему итогу' : 'Подтверди или скорректируй'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.sleepStepBtn}
                onPress={() =>
                  setPendingAutoSleep((p) => (p ? { ...p, hours: Math.max(0.5, Math.round((p.hours - 0.5) * 10) / 10) } : p))
                }
              >
                <Text style={styles.sleepStepBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>−0.5</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sleepConfirmBtn}
                onPress={() => {
                  playUiFeedbackSound('finishSet');
                  const saveOp = pendingAutoSleep.isNap
                    ? addSleepSession({
                        hours: pendingAutoSleep.hours,
                        kind: 'nap',
                        bedTime: pendingAutoSleep.bedTime,
                        wakeTime: pendingAutoSleep.wakeTime,
                        source: pendingAutoSleep.isFromBedtimeBtn ? 'bedtime' : 'auto',
                      })
                    : saveSleepLog({
                        hours: pendingAutoSleep.hours,
                        bedTime: pendingAutoSleep.bedTime,
                        wakeTime: pendingAutoSleep.wakeTime,
                        source: pendingAutoSleep.isFromBedtimeBtn ? 'bedtime' : 'auto',
                      });
                  void saveOp.then((next: SleepLogEntry[]) => {
                    setSleepLogs(next);
                    setCustomSleepInput('');
                    setPendingAutoSleep(null);
                    setBedtimeActive(false);
                  });
                }}
              >
                <Text style={styles.sleepConfirmText}>
                  {pendingAutoSleep.isNap ? `+${pendingAutoSleep.hours} ч` : `${pendingAutoSleep.hours} ч`}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sleepStepBtn}
                onPress={() =>
                  setPendingAutoSleep((p) => (p ? { ...p, hours: Math.min(14, Math.round((p.hours + 0.5) * 10) / 10) } : p))
                }
              >
                <Text style={styles.sleepStepBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>+0.5</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ gap: 9 }}>
              {(() => {
                const hasTodaySleep = Boolean(sleepSummary.todayLog);
                const isNapNext = hasTodaySleep;
                const isDraftValid =
                  Number.isFinite(parsedSleepDraft) &&
                  (isNapNext
                    ? parsedSleepDraft >= 0.2 && parsedSleepDraft <= 12
                    : parsedSleepDraft >= 0.5 && parsedSleepDraft <= 16);
                const presets = isNapNext ? [0.5, 1, 1.5, 2, 3] : [4, 6, 7, 7.5, 8.5];

                return (
                  <>
                    <View style={styles.sleepHeaderRow}>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}
                        onPress={() => {
                          playUiFeedbackSound('tap');
                          setSleepEditorOpen((v) => !v);
                        }}
                        activeOpacity={0.78}
                      >
                        <View style={styles.sleepMoonBadge}>
                          <Moon size={13} color={COLORS.neon} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.sleepStripLabel} numberOfLines={1}>
                            {sleepSummary.todayLog
                              ? `Сон сегодня · ${sleepSummary.todayLog.hours} ч`
                              : 'Сон сегодня'}
                          </Text>
                          <Text
                            style={styles.sleepStripSub}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.82}
                          >
                            {formatSleepBreakdown(sleepSummary.todayLog)
                              ? `${formatSleepBreakdown(sleepSummary.todayLog)}${sleepSummary.sleepDebtHours > 0 ? ` · −${sleepSummary.sleepDebtHours} ч` : ''}`
                              : sleepSummary.sleepDebtHours > 0
                              ? `Долг: −${sleepSummary.sleepDebtHours} ч`
                              : sleepSummary.avg7dHours !== null
                              ? `Средн.: ${sleepSummary.avg7dHours} ч`
                              : 'Ночной и дневной сон'}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <View style={styles.sleepHeaderActions}>
                        <TouchableOpacity
                          style={[styles.sleepToggleBtn, sleepEditorOpen && styles.sleepToggleBtnOpen]}
                          onPress={() => {
                            playUiFeedbackSound('tap');
                            setSleepEditorOpen((v) => !v);
                          }}
                          activeOpacity={0.8}
                        >
                          <Text style={[styles.sleepToggleBtnText, sleepEditorOpen && { color: COLORS.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                            {sleepEditorOpen ? 'Свернуть' : 'Развернуть'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.sleepAiMiniBtn}
                          onPress={() => void handleAskSleepAi()}
                          activeOpacity={0.82}
                        >
                          <Text style={[styles.sleepAiMiniText, sleepAiBusy && { color: COLORS.danger }]}>
                            {sleepAiBusy ? 'Отмена' : 'План сна'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Компактный лог только за сегодня (с удалением по нажатию) */}
                    {sleepSummary.todayLog && (
                      <View style={styles.sleepSegmentsRow}>
                        {(sleepSummary.todayLog.sessions && sleepSummary.todayLog.sessions.length > 0
                          ? sleepSummary.todayLog.sessions
                          : [{ id: 'primary', hours: sleepSummary.todayLog.hours, kind: 'night' as const }]
                        ).map((seg: any) => (
                          <TouchableOpacity
                            key={seg.id}
                            style={[
                              styles.sleepSegPill,
                              seg.kind === 'nap' && styles.sleepSegPillNap,
                            ]}
                            onPress={() => handleRemoveSleepSession(sleepSummary.todayLog!.date, seg.id)}
                            activeOpacity={0.75}
                            hitSlop={6}
                          >
                            <View
                              style={[
                                styles.sleepSegDot,
                                { backgroundColor: seg.kind === 'nap' ? COLORS.neon : '#94A3B8' },
                              ]}
                            />
                            <Text
                              style={[
                                styles.sleepSegText,
                                seg.kind === 'nap' && styles.sleepSegTextNap,
                              ]}
                            >
                              {seg.kind === 'nap' ? `Днём +${seg.hours} ч` : `Ночь ${seg.hours} ч`}
                            </Text>
                            <Text style={styles.sleepSegRemove}>×</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}

                    {sleepEditorOpen && (
                      <View style={styles.sleepEditorWrap}>
                        {/* Единая стеклянная капсула степпера: [ −0.5 | поле | +0.5 ] */}
                        <View style={styles.sleepStepperCapsule}>
                          <TouchableOpacity
                            style={styles.sleepStepZone}
                            onPress={() => {
                              playUiFeedbackSound('tap');
                              const fallback = isNapNext ? 1.5 : 7;
                              const cur = Number.isFinite(parsedSleepDraft) ? parsedSleepDraft : fallback;
                              const nextVal = Math.max(0.5, Math.round((cur - 0.5) * 10) / 10);
                              setCustomSleepInput(String(nextVal));
                            }}
                            activeOpacity={0.75}
                          >
                            <Text style={styles.sleepStepBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>−0.5</Text>
                          </TouchableOpacity>

                          <View style={styles.sleepStepDivider} />

                          <View style={styles.sleepInputCenter}>
                            <TextInput
                              style={styles.sleepManualInput}
                              value={customSleepInput}
                              onChangeText={setCustomSleepInput}
                              keyboardType="decimal-pad"
                              placeholder={isNapNext ? 'Днём, ч (напр. 1.5)' : 'Ночью, ч (напр. 7.5)'}
                              placeholderTextColor={COLORS.textMuted}
                              onSubmitEditing={() => handleCommitSleepDraft(isNapNext)}
                            />
                          </View>

                          <View style={styles.sleepStepDivider} />

                          <TouchableOpacity
                            style={styles.sleepStepZone}
                            onPress={() => {
                              playUiFeedbackSound('tap');
                              const fallback = isNapNext ? 0.5 : 6.5;
                              const cur = Number.isFinite(parsedSleepDraft) ? parsedSleepDraft : fallback;
                              const maxVal = isNapNext ? 12 : 16;
                              const nextVal = Math.min(maxVal, Math.round((cur + 0.5) * 10) / 10);
                              setCustomSleepInput(String(nextVal));
                            }}
                            activeOpacity={0.75}
                          >
                            <Text style={styles.sleepStepBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>+0.5</Text>
                          </TouchableOpacity>
                        </View>

                        <View style={styles.sleepChipsRow}>
                          {presets.map((hrs) => {
                            const active = Number.isFinite(parsedSleepDraft) && Math.abs(parsedSleepDraft - hrs) < 0.01;
                            return (
                              <TouchableOpacity
                                key={hrs}
                                style={[styles.sleepPresetPill, active && styles.sleepPresetPillActive]}
                                onPress={() => {
                                  playUiFeedbackSound('tap');
                                  setCustomSleepInput(String(hrs));
                                }}
                                activeOpacity={0.8}
                              >
                                <Text style={[styles.sleepPresetText, active && styles.sleepPresetTextActive]}>
                                  {isNapNext ? `+${hrs}` : `${hrs} ч`}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>

                        <TouchableOpacity
                          style={[styles.sleepSavePrimaryBtn, !isDraftValid && styles.sleepSavePrimaryBtnIdle]}
                          onPress={() => handleCommitSleepDraft(isNapNext)}
                          disabled={!isDraftValid}
                          activeOpacity={0.85}
                        >
                          <Text style={[styles.sleepSavePrimaryText, !isDraftValid && styles.sleepSavePrimaryTextIdle]}>
                            {isDraftValid
                              ? isNapNext
                                ? `Добавить дневной · +${Math.round(parsedSleepDraft * 10) / 10} ч`
                                : `Сохранить · ${Math.round(parsedSleepDraft * 10) / 10} ч`
                              : isNapNext
                              ? 'Добавить дневной сон'
                              : 'Сохранить'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                );
              })()}

              {sleepAiAdvice && (
                <View style={styles.sleepAiResultBox}>
                  <View style={styles.sleepAiResultHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      
                      <Text style={styles.sleepAiResultTitle}>Режим сна на сегодня</Text>
                    </View>
                    <TouchableOpacity onPress={() => setSleepAiAdvice(null)}>
                      <Text style={styles.sleepAiCloseText}>Скрыть</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.sleepAiResultText}>{sleepAiAdvice}</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </View>

    </>
  );
});
