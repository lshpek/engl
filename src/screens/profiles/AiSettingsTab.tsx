import React from 'react';
import {
  ActivityIndicator,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
} from 'lucide-react-native';
import { COLORS } from '../../constants/theme';
import {
  BackupApiKeyEntry,
  DEFAULT_FOOD_PROMPT,
  detectApiKeyProvider,
  GeminiCoachTone,
  GeminiModelId,
  maskApiKey,
  ModelPingResult,
  saveGeminiFoodPrompt,
  saveHandMeasurements,
} from '../../utils/geminiNutrition';

export interface AiSettingsTabProps {
  styles: any;
  aiKeyInput: string;
  setAiKeyInput: (s: string) => void;
  aiKeyVisible: boolean;
  setAiKeyVisible: React.Dispatch<React.SetStateAction<boolean>>;
  handleSaveAiKey: () => void;
  handleTestAi: () => void;
  aiTesting: boolean;
  aiStatusMsg: string;
  setAiStatusMsg: React.Dispatch<React.SetStateAction<string>>;
  showBackupKeys: boolean;
  setShowBackupKeys: React.Dispatch<React.SetStateAction<boolean>>;
  backupApiKeys: BackupApiKeyEntry[];
  backupKeyTests: Record<string, { status: 'testing' | 'ok' | 'err'; msg?: string; models?: ModelPingResult[] }>;
  handleTestBackupKey: (entry: BackupApiKeyEntry) => void;
  handleDeleteBackupKey: (id: string) => void;
  newBackupKeyInput: string;
  setNewBackupKeyInput: (s: string) => void;
  handleAddBackupKey: () => void;
  showAdvancedAi: boolean;
  setShowAdvancedAi: React.Dispatch<React.SetStateAction<boolean>>;
  aiModel: GeminiModelId;
  handleSelectAiModel: (m: GeminiModelId) => void;
  aiModelChecks: ModelPingResult[];
  handleTestAllModels: () => void;
  aiTone: GeminiCoachTone;
  handleSelectAiTone: (t: GeminiCoachTone) => void;
  handLengthCm: string;
  setHandLengthCm: (s: string) => void;
  palmWidthCm: string;
  setPalmWidthCm: (s: string) => void;
  showPromptEditor: boolean;
  setShowPromptEditor: React.Dispatch<React.SetStateAction<boolean>>;
  aiPromptInput: string;
  setAiPromptInput: (s: string) => void;
}

export const AiSettingsTab: React.FC<AiSettingsTabProps> = React.memo(({
  styles,
  aiKeyInput,
  setAiKeyInput,
  aiKeyVisible,
  setAiKeyVisible,
  handleSaveAiKey,
  handleTestAi,
  aiTesting,
  aiStatusMsg,
  setAiStatusMsg,
  showBackupKeys,
  setShowBackupKeys,
  backupApiKeys,
  backupKeyTests,
  handleTestBackupKey,
  handleDeleteBackupKey,
  newBackupKeyInput,
  setNewBackupKeyInput,
  handleAddBackupKey,
  showAdvancedAi,
  setShowAdvancedAi,
  aiModel,
  handleSelectAiModel,
  aiModelChecks,
  handleTestAllModels,
  aiTone,
  handleSelectAiTone,
  handLengthCm,
  setHandLengthCm,
  palmWidthCm,
  setPalmWidthCm,
  showPromptEditor,
  setShowPromptEditor,
  aiPromptInput,
  setAiPromptInput,
}) => {
  return (
          <View style={styles.settingsPanel}>
            <TouchableOpacity
              style={styles.promptExpandBtn}
              onPress={() => setShowAdvancedAi((v) => !v)}
              activeOpacity={0.8}
            >
              <Sliders size={14} color={COLORS.neon} />
              <Text style={[styles.promptExpandText, { flex: 1, flexShrink: 1 }]} numberOfLines={2}>
                {showAdvancedAi ? 'Скрыть «Дополнительно» (AI и ладонь)' : 'Дополнительно: ключи AI, модель и ладонь'}
              </Text>
              <ChevronRight
                size={14}
                color={COLORS.neon}
                style={showAdvancedAi ? { transform: [{ rotate: '90deg' }] } : undefined}
              />
            </TouchableOpacity>
            {showAdvancedAi && (
              <>
                <Text style={styles.settingSubLabel}>Размеры руки для оценки порций, см</Text>
                <View style={styles.handRow}>
                  <View style={styles.handField}>
                    <Text style={styles.handFieldLabel}>Длина кисти</Text>
                    <TextInput
                      style={styles.handInput}
                      value={handLengthCm}
                      onChangeText={setHandLengthCm}
                      keyboardType="numeric"
                      placeholder="17.5"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>
                  <View style={styles.handField}>
                    <Text style={styles.handFieldLabel}>Ширина ладони</Text>
                    <TextInput
                      style={styles.handInput}
                      value={palmWidthCm}
                      onChangeText={setPalmWidthCm}
                      keyboardType="numeric"
                      placeholder="8.5"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.handSaveBtn}
                    onPress={async () => {
                      await saveHandMeasurements({ handLengthCm, palmWidthCm });
                      setAiStatusMsg('Размеры руки сохранены.');
                    }}
                    activeOpacity={0.82}
                  >
                    <Text style={styles.aiSaveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>ОК</Text>
                  </TouchableOpacity>
                </View>
            <Text style={styles.settingSubLabel}>Gemini API-ключ</Text>
            <View style={styles.aiKeyRow}>
              <TextInput
                style={styles.aiKeyInput}
                value={aiKeyInput}
                onChangeText={setAiKeyInput}
                secureTextEntry={!aiKeyVisible}
                placeholder="AIzaSy..."
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity style={styles.aiEyeBtn} onPress={() => setAiKeyVisible(!aiKeyVisible)}>
                {aiKeyVisible ? <EyeOff size={15} color={COLORS.textSecondary} /> : <Eye size={15} color={COLORS.textSecondary} />}
              </TouchableOpacity>
            </View>

            <View style={styles.aiActionRow}>
              <TouchableOpacity style={styles.aiSaveBtn} onPress={handleSaveAiKey} activeOpacity={0.82}>
                <CheckCircle2 size={13} color={COLORS.onAccent} />
                <Text style={styles.aiSaveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Сохранить ключ</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.aiTestBtn} onPress={handleTestAi} activeOpacity={0.82}>
                {aiTesting ? (
                  <Text style={[styles.aiTestBtnText, { color: COLORS.danger }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Отменить запрос</Text>
                ) : (
                  <>
                    
                    <Text style={styles.aiTestBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Тест связи</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.testAllRow}>
              <TouchableOpacity
                style={styles.testAllBtn}
                onPress={handleTestAllModels}
                activeOpacity={0.8}
              >
                <Text style={styles.testAllBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                  {aiTesting ? 'Отмена проверки' : 'Проверить все модели'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.testAllWarn}>Тратит по 1 запросу на каждую модель (учитывай лимит).</Text>
            </View>

            {(aiModelChecks.length > 0 || !!aiStatusMsg) && (
              <View style={styles.aiTestCard}>
                <View style={styles.aiTestCardHeader}>
                  <View
                    style={[
                      styles.backupProvPill,
                      detectApiKeyProvider(aiKeyInput) === 'openrouter' && styles.backupProvPillOr,
                    ]}
                  >
                    <Text
                      style={[
                        styles.backupProvText,
                        detectApiKeyProvider(aiKeyInput) === 'openrouter' && { color: COLORS.gold },
                      ]}
                    >
                      {detectApiKeyProvider(aiKeyInput) === 'openrouter' ? 'OR' : 'GM'}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.aiTestCardTitle} numberOfLines={1}>
                      {detectApiKeyProvider(aiKeyInput) === 'openrouter'
                        ? 'OpenRouter (все модели)'
                        : aiModel === 'auto'
                          ? 'Google Gemini — Авто-каскад'
                          : `Google Gemini — ${aiModel}`}
                    </Text>
                    {!!aiStatusMsg && (
                      <Text
                        style={[
                          styles.aiTestCardSub,
                          aiModelChecks.length > 0 && aiModelChecks.every((r) => r.status === 'err') && { color: '#FF7B7B' },
                          aiModelChecks.length > 0 && aiModelChecks.some((r) => r.status === 'ok') && !aiTesting && { color: COLORS.success },
                        ]}
                        numberOfLines={1}
                      >
                        {aiStatusMsg}
                      </Text>
                    )}
                  </View>
                </View>

                {aiModelChecks.length > 0 && (
                  <View style={styles.modelCheckList}>
                    {aiModelChecks.map((row) => (
                      <View key={row.model} style={styles.modelCheckRow}>
                        <View
                          style={[
                            styles.modelCheckDot,
                            row.status === 'ok' && { backgroundColor: COLORS.success },
                            row.status === 'err' && { backgroundColor: COLORS.danger },
                            row.status === 'testing' && { backgroundColor: COLORS.neon },
                          ]}
                        />
                        <Text style={styles.modelCheckName} numberOfLines={1}>
                          {row.resolvedModel ? `${row.model} → ${row.resolvedModel}` : row.model}
                        </Text>
                        <Text
                          style={[
                            styles.modelCheckVal,
                            row.status === 'ok' && { color: COLORS.success },
                            row.status === 'err' && { color: '#FF7B7B' },
                          ]}
                          numberOfLines={1}
                        >
                          {row.status === 'testing'
                            ? '…'
                            : row.status === 'ok'
                              ? `ОК (${row.ms} мс)`
                              : row.error || 'ошибка'}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            {/* КОМПАКТНЫЕ ЗАПАСНЫЕ API-КЛЮЧИ (GEMINI / OPENROUTER) */}
            <View style={styles.backupKeysBox}>
              <TouchableOpacity
                style={styles.backupKeysHeader}
                onPress={() => setShowBackupKeys((v) => !v)}
                activeOpacity={0.8}
              >
                <View style={styles.backupHeaderIcon}>
                  <Shield size={14} color={COLORS.cyan} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.backupKeysTitle}>Запасной пул AI</Text>
                    <View style={styles.backupCountBadge}>
                      <Text style={styles.backupCountBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{backupApiKeys.length}</Text>
                    </View>
                  </View>
                  <Text style={styles.backupKeysSub} numberOfLines={1}>
                    Авто-резерв Gemini и OpenRouter
                  </Text>
                </View>
                <View style={styles.backupTogglePill}>
                  <Text style={styles.backupKeysToggle}>
                    {showBackupKeys ? 'Скрыть' : 'Настроить'}
                  </Text>
                </View>
              </TouchableOpacity>

              {showBackupKeys && (
                <View style={styles.backupKeysBody}>
                  <View style={styles.backupKeyAddRow}>
                    <TextInput
                      style={styles.backupKeyInput}
                      value={newBackupKeyInput}
                      onChangeText={setNewBackupKeyInput}
                      placeholder="AIza... (Gemini) или sk-or-... (OpenRouter)"
                      placeholderTextColor={COLORS.textMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <TouchableOpacity
                      style={styles.backupKeyAddBtn}
                      onPress={handleAddBackupKey}
                      activeOpacity={0.82}
                    >
                      <Plus size={15} color={COLORS.onAccent} />
                    </TouchableOpacity>
                  </View>

                  {backupApiKeys.length > 0 ? (
                    <View style={styles.backupKeysList}>
                      {backupApiKeys.map((item, idx) => {
                        const tState = backupKeyTests[item.id];
                        const isTesting = tState?.status === 'testing';
                        return (
                          <View
                            key={item.id}
                            style={[
                              styles.backupKeyItemWrap,
                              idx < backupApiKeys.length - 1 && styles.backupKeyRowBorder,
                            ]}
                          >
                            <View style={styles.backupKeyRow}>
                              <View
                                style={[
                                  styles.backupProvPill,
                                  item.provider === 'openrouter' && styles.backupProvPillOr,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.backupProvText,
                                    item.provider === 'openrouter' && { color: COLORS.gold },
                                  ]}
                                >
                                  {item.provider === 'openrouter' ? 'OR' : 'GM'}
                                </Text>
                              </View>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={styles.backupKeyMask} numberOfLines={1}>
                                  #{idx + 1} {maskApiKey(item.key)}
                                </Text>
                                <Text style={styles.backupKeyProvLabel} numberOfLines={1}>
                                  {item.provider === 'openrouter' ? 'OpenRouter Free Vision' : 'Google Gemini'}
                                </Text>
                              </View>
                              <TouchableOpacity
                                style={[
                                  styles.backupKeyTestBtn,
                                  tState?.status === 'ok' && styles.backupKeyTestBtnOk,
                                  tState?.status === 'err' && styles.backupKeyTestBtnErr,
                                ]}
                                onPress={() => handleTestBackupKey(item)}
                                disabled={isTesting}
                                activeOpacity={0.8}
                              >
                                {isTesting ? (
                                  <ActivityIndicator size="small" color={COLORS.neon} />
                                ) : (
                                  <Text
                                    style={[
                                      styles.backupKeyTestBtnText,
                                      tState?.status === 'ok' && { color: COLORS.success },
                                      tState?.status === 'err' && { color: COLORS.danger },
                                    ]}
                                   numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                                    {tState?.status === 'ok' ? 'ОК' : 'Тест'}
                                  </Text>
                                )}
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.backupKeyDelBtn}
                                onPress={() => handleDeleteBackupKey(item.id)}
                                hitSlop={6}
                              >
                                <Trash2 size={13} color={COLORS.danger} />
                              </TouchableOpacity>
                            </View>
                            {!!tState?.msg && (
                              <Text
                                style={[
                                  styles.backupKeyTestMsg,
                                  tState.status === 'ok' && { color: COLORS.success },
                                  tState.status === 'err' && { color: '#FF7B7B' },
                                ]}
                                numberOfLines={2}
                              >
                                {tState.msg}
                              </Text>
                            )}
                            {Array.isArray(tState?.models) && tState.models.length > 0 && (
                              <View style={styles.modelCheckList}>
                                {tState.models.map((row) => (
                                  <View key={row.model} style={styles.modelCheckRow}>
                                    <View
                                      style={[
                                        styles.modelCheckDot,
                                        row.status === 'ok' && { backgroundColor: COLORS.success },
                                        row.status === 'err' && { backgroundColor: COLORS.danger },
                                        row.status === 'testing' && { backgroundColor: COLORS.neon },
                                      ]}
                                    />
                                    <Text style={styles.modelCheckName} numberOfLines={1}>
                                      {row.resolvedModel ? `${row.model} → ${row.resolvedModel}` : row.model}
                                    </Text>
                                    <Text
                                      style={[
                                        styles.modelCheckVal,
                                        row.status === 'ok' && { color: COLORS.success },
                                        row.status === 'err' && { color: '#FF7B7B' },
                                      ]}
                                      numberOfLines={1}
                                    >
                                      {row.status === 'testing'
                                        ? '…'
                                        : row.status === 'ok'
                                          ? `ОК (${row.ms} мс)`
                                          : row.error || 'ошибка'}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={styles.backupEmptyHint}>
                      Добавь запасной ключ Gemini или бесплатный OpenRouter (sk-or-...) — при КД сканер сам переключится на него.
                    </Text>
                  )}
                </View>
              )}
            </View>

            <Text style={[styles.settingSubLabel, { marginTop: 6 }]}>Модель Gemini</Text>
            <View style={styles.aiChipWrap}>
              {([
                ['auto', 'Авто-каскад'],
                ['gemini-4-hydrogen', '4 Hydrogen'],
                ['gemini-4-neon', '4 Neon'],
                ['gemini-4-carbon', '4 Carbon'],
                ['gemini-3.8-flash', '3.8 Flash'],
                ['gemini-3.6-flash', '3.6 Flash'],
                ['gemini-3.5-flash', '3.5 Flash'],
                ['gemini-3-flash-preview', '3 Flash'],
                ['gemini-3.5-flash-lite', '3.5 Lite'],
              ] as [GeminiModelId, string][]).map(([mId, mLabel]) => {
                const selected = aiModel === mId;
                return (
                  <TouchableOpacity
                    key={mId}
                    style={[styles.aiChip, selected && styles.aiChipActive]}
                    onPress={() => handleSelectAiModel(mId)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.aiChipText, selected && styles.aiChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{mLabel}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.settingSubLabel, { marginTop: 6 }]}>Стиль тренера и нутрициолога</Text>
            <View style={styles.aiToneRow}>
              {([
                ['strict', 'Строгий', 'Без воды, факты'],
                ['concise', 'Коротко', 'Только цифры'],
                ['friendly', 'Дружеский', 'Напарник'],
              ] as [GeminiCoachTone, string, string][]).map(([tId, tTitle, tSub]) => {
                const selected = aiTone === tId;
                return (
                  <TouchableOpacity
                    key={tId}
                    style={[styles.aiToneCard, selected && styles.aiToneCardActive]}
                    onPress={() => handleSelectAiTone(tId)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.aiToneTitle, selected && styles.aiToneTitleActive]}>{tTitle}</Text>
                    <Text style={styles.aiToneSub}>{tSub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.promptExpandBtn}
              onPress={() => setShowPromptEditor(!showPromptEditor)}
              activeOpacity={0.8}
            >
              <Sliders size={13} color={COLORS.cyan} />
              <Text style={styles.promptExpandText}>
                {showPromptEditor ? 'Скрыть промпт анализа фото еды' : 'Настроить промпт анализа фото еды'}
              </Text>
            </TouchableOpacity>

            {showPromptEditor && (
              <View style={{ gap: 8 }}>
                <TextInput
                  style={styles.aiPromptInput}
                  value={aiPromptInput}
                  onChangeText={setAiPromptInput}
                  multiline
                  placeholderTextColor={COLORS.textMuted}
                />
                <View style={styles.aiActionRow}>
                  <TouchableOpacity
                    style={styles.aiSaveBtn}
                    onPress={async () => {
                      await saveGeminiFoodPrompt(aiPromptInput);
                      setAiStatusMsg('Промпт для разбора еды сохранён.');
                    }}
                  >
                    <Text style={styles.aiSaveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Сохранить промпт</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.aiTestBtn}
                    onPress={async () => {
                      setAiPromptInput(DEFAULT_FOOD_PROMPT);
                      await saveGeminiFoodPrompt(DEFAULT_FOOD_PROMPT);
                      setAiStatusMsg('Промпт сброшен на эталонный.');
                    }}
                  >
                    <RotateCcw size={12} color={COLORS.neon} />
                    <Text style={styles.aiTestBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Сбросить</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
              </>
            )}
          </View>
  );
});
