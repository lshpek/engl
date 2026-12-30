import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Pressable,
  Platform,
} from 'react-native';
import { COLORS, getIconCircleStyle, getSheetContour, getSheetGrabberStyle, useThemeStyles } from '../constants/theme';
import { useSheetAnimation } from './ScreenReveal';
import {
  CachedBarcodeRecord,
  FoodReferenceRecord,
  deleteCachedBarcode,
  deleteFoodReference,
  loadCachedBarcodes,
  loadFoodReferenceDb,
  updateCachedBarcode,
  upsertFoodReference,
} from '../utils/foodReferenceDb';
import { playUiFeedbackSound } from '../utils/calculations';
import {
  Database,
  ScanBarcode,
  Search,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
} from 'lucide-react-native';

interface Props {
  visible: boolean;
  onClose: () => void;
  onCountsChanged?: (refsCount: number, barcodesCount: number) => void;
}

export const FoodDatabaseManagerModal: React.FC<Props> = ({
  visible,
  onClose,
  onCountsChanged,
}) => {
  const styles = useThemeStyles(createStyles);
  const [activeTab, setActiveTab] = useState<'refs' | 'barcodes'>('refs');
  const [refs, setRefs] = useState<FoodReferenceRecord[]>([]);
  const [barcodes, setBarcodes] = useState<CachedBarcodeRecord[]>([]);
  const [search, setSearch] = useState('');

  // Add / Edit form state
  const [editingMode, setEditingMode] = useState<null | { kind: 'ref'; key?: string } | { kind: 'barcode'; ean: string }>(null);
  const [formName, setFormName] = useState('');
  const [formKcal, setFormKcal] = useState('');
  const [formProt, setFormProt] = useState('');
  const [formFats, setFormFats] = useState('');
  const [formCarbs, setFormCarbs] = useState('');
  const [formGrams, setFormGrams] = useState('100');

  const reloadAll = async () => {
    const [r, b] = await Promise.all([loadFoodReferenceDb(), loadCachedBarcodes()]);
    setRefs(r);
    setBarcodes(b);
    onCountsChanged?.(r.length, b.length);
  };

  useEffect(() => {
    if (visible) {
      void reloadAll();
      setEditingMode(null);
      setSearch('');
    }
  }, [visible]);

  const q = search.trim().toLowerCase();
  const filteredRefs = useMemo(
    () => (q ? refs.filter((r) => r.name.toLowerCase().includes(q)) : refs),
    [refs, q]
  );
  const filteredBarcodes = useMemo(
    () =>
      q
        ? barcodes.filter(
            (b) => b.name.toLowerCase().includes(q) || b.ean.includes(q)
          )
        : barcodes,
    [barcodes, q]
  );

  const openAddRef = () => {
    playUiFeedbackSound('tap');
    setEditingMode({ kind: 'ref' });
    setFormName('');
    setFormKcal('');
    setFormProt('');
    setFormFats('');
    setFormCarbs('');
    setFormGrams('100');
  };

  const openEditRef = (rec: FoodReferenceRecord) => {
    playUiFeedbackSound('tap');
    setEditingMode({ kind: 'ref', key: rec.key });
    setFormName(rec.name);
    setFormKcal(String(rec.kcalPer100g));
    setFormProt(String(rec.proteinPer100g));
    setFormFats(String(rec.fatsPer100g));
    setFormCarbs(String(rec.carbsPer100g));
    setFormGrams(String(rec.defaultGrams || 100));
  };

  const openEditBarcode = (rec: CachedBarcodeRecord) => {
    playUiFeedbackSound('tap');
    setEditingMode({ kind: 'barcode', ean: rec.ean });
    setFormName(rec.name);
    setFormKcal(String(rec.kcalPer100g));
    setFormProt(String(rec.proteinPer100g));
    setFormFats(String(rec.fatsPer100g));
    setFormCarbs(String(rec.carbsPer100g));
    setFormGrams(String(rec.grams || 100));
  };

  const parseNum = (v: string) => {
    const n = parseFloat(String(v || '0').replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  const handleSaveForm = async () => {
    if (!editingMode || !formName.trim()) return;
    playUiFeedbackSound('finishSet');
    if (editingMode.kind === 'ref') {
      const next = await upsertFoodReference({
        key: editingMode.key,
        name: formName.trim(),
        kcalPer100g: parseNum(formKcal),
        proteinPer100g: parseNum(formProt),
        fatsPer100g: parseNum(formFats),
        carbsPer100g: parseNum(formCarbs),
        defaultGrams: Math.max(1, parseNum(formGrams) || 100),
      });
      setRefs(next);
      onCountsChanged?.(next.length, barcodes.length);
    } else {
      const next = await updateCachedBarcode({
        ean: editingMode.ean,
        name: formName.trim(),
        kcalPer100g: parseNum(formKcal),
        proteinPer100g: parseNum(formProt),
        fatsPer100g: parseNum(formFats),
        carbsPer100g: parseNum(formCarbs),
        grams: Math.max(1, parseNum(formGrams) || 100),
        updatedAt: new Date().toISOString(),
      });
      setBarcodes(next);
      onCountsChanged?.(refs.length, next.length);
    }
    setEditingMode(null);
  };

  const handleDeleteRef = async (key: string) => {
    playUiFeedbackSound('tap');
    const next = await deleteFoodReference(key);
    setRefs(next);
    onCountsChanged?.(next.length, barcodes.length);
  };

  const handleDeleteBarcode = async (ean: string) => {
    playUiFeedbackSound('tap');
    const next = await deleteCachedBarcode(ean);
    setBarcodes(next);
    onCountsChanged?.(refs.length, next.length);
  };

  const sheetAnim = useSheetAnimation(visible, { slideOffset: 28, onDismiss: onClose });
  if (!sheetAnim.mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[{ flex: 1 }, sheetAnim.backdropStyle]}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.sheet, sheetAnim.sheetStyle]}>
          <View style={{ paddingTop: 6, paddingBottom: 4 }} {...sheetAnim.dragHandleHandlers}>
            <View style={styles.grabber} />
          </View>
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.eyebrow}>База продуктов</Text>
              <Text style={styles.title}>Эталоны еды и штрихкоды</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8}>
              <X size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.subHint}>
            При повторном фото блюда сканер берёт твоё эталонное КБЖУ на 100 г и меняет только граммовку. Штрихкоды работают мгновенно офлайн.
          </Text>

          {/* Tabs */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'refs' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('refs');
                setEditingMode(null);
              }}
              activeOpacity={0.82}
            >
              <Database size={13} color={activeTab === 'refs' ? COLORS.onAccent : COLORS.textSecondary} />
              <Text style={[styles.tabText, activeTab === 'refs' && styles.tabTextActive]}>
                Эталоны ({refs.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'barcodes' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('barcodes');
                setEditingMode(null);
              }}
              activeOpacity={0.82}
            >
              <ScanBarcode size={13} color={activeTab === 'barcodes' ? COLORS.onAccent : COLORS.textSecondary} />
              <Text style={[styles.tabText, activeTab === 'barcodes' && styles.tabTextActive]}>
                Штрихкоды ({barcodes.length})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Search + Add */}
          <View style={styles.searchRow}>
            <View style={styles.searchBox}>
              <Search size={14} color={COLORS.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder={activeTab === 'refs' ? 'Поиск эталона…' : 'Поиск по названию или EAN…'}
                placeholderTextColor={COLORS.textMuted}
              />
            </View>
            {activeTab === 'refs' && (
              <TouchableOpacity style={styles.addBtn} onPress={openAddRef} activeOpacity={0.85}>
                <Plus size={15} color={COLORS.onAccent} />
                <Text style={styles.addBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Эталон</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Inline Editor */}
          {editingMode && (
            <View style={styles.editorBox}>
              <View style={styles.editorHeader}>
                <Text style={styles.editorTitle}>
                  {editingMode.kind === 'ref'
                    ? (editingMode.key ? 'Редактировать эталон (на 100 г)' : 'Новый эталон (на 100 г)')
                    : `Штрихкод ${editingMode.ean} (на 100 г)`}
                </Text>
                <TouchableOpacity onPress={() => setEditingMode(null)}>
                  <X size={15} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.nameInput}
                value={formName}
                onChangeText={setFormName}
                placeholder="Название продукта (напр. Куриная грудка варёная)"
                placeholderTextColor={COLORS.textMuted}
              />
              <View style={styles.macroGrid}>
                <View style={styles.macroCol}>
                  <Text style={styles.macroLbl}>Ккал</Text>
                  <TextInput style={styles.macroInput} value={formKcal} onChangeText={setFormKcal} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={COLORS.textMuted} />
                </View>
                <View style={styles.macroCol}>
                  <Text style={styles.macroLbl}>Белки</Text>
                  <TextInput style={styles.macroInput} value={formProt} onChangeText={setFormProt} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={COLORS.textMuted} />
                </View>
                <View style={styles.macroCol}>
                  <Text style={styles.macroLbl}>Жиры</Text>
                  <TextInput style={styles.macroInput} value={formFats} onChangeText={setFormFats} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={COLORS.textMuted} />
                </View>
                <View style={styles.macroCol}>
                  <Text style={styles.macroLbl}>Углев.</Text>
                  <TextInput style={styles.macroInput} value={formCarbs} onChangeText={setFormCarbs} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={COLORS.textMuted} />
                </View>
                <View style={styles.macroCol}>
                  <Text style={styles.macroLbl}>Порц. г</Text>
                  <TextInput style={styles.macroInput} value={formGrams} onChangeText={setFormGrams} keyboardType="numeric" placeholder="100" placeholderTextColor={COLORS.textMuted} />
                </View>
              </View>
              <TouchableOpacity style={styles.saveBtn} onPress={() => void handleSaveForm()} activeOpacity={0.85}>
                <Check size={14} color={COLORS.onAccent} />
                <Text style={styles.saveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Сохранить</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* List */}
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.listScroll} contentContainerStyle={{ gap: 7, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
            {activeTab === 'refs' ? (
              filteredRefs.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    {refs.length === 0
                      ? 'Пока нет сохранённых эталонов. Они добавляются автоматически после сканирования еды, или создай вручную кнопкой «+ Эталон».'
                      : 'Ничего не найдено по запросу.'}
                  </Text>
                </View>
              ) : (
                filteredRefs.map((rec) => (
                  <View key={rec.key} style={styles.itemRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.itemName} numberOfLines={1}>{rec.name}</Text>
                      <Text style={styles.itemMacros}>
                        На 100 г: {rec.kcalPer100g} ккал   Б {rec.proteinPer100g}  Ж {rec.fatsPer100g}  У {rec.carbsPer100g}
                      </Text>
                      <Text style={styles.itemMeta}>
                        Обычно {rec.defaultGrams} г, использован {rec.usesCount}×
                      </Text>
                    </View>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => openEditRef(rec)}>
                      <Pencil size={13} color={COLORS.neon} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => void handleDeleteRef(rec.key)}>
                      <Trash2 size={13} color={COLORS.danger} />
                    </TouchableOpacity>
                  </View>
                ))
              )
            ) : filteredBarcodes.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  {barcodes.length === 0
                    ? 'Кэш штрихкодов пока пуст. Отсканируй любой продукт в режиме «Штрихкод», и он сохранится здесь для мгновенной работы офлайн.'
                    : 'Ничего не найдено по запросу.'}
                </Text>
              </View>
            ) : (
              filteredBarcodes.map((rec) => (
                <View key={rec.ean} style={styles.itemRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName} numberOfLines={1}>{rec.name}</Text>
                    <Text style={styles.itemMacros}>
                      На 100 г: {rec.kcalPer100g} ккал   Б {rec.proteinPer100g}  Ж {rec.fatsPer100g}  У {rec.carbsPer100g}
                    </Text>
                    <Text style={styles.itemMeta}>
                      EAN {rec.ean}, порция {rec.grams} г
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => openEditBarcode(rec)}>
                    <Pencil size={13} color={COLORS.neon} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => void handleDeleteBarcode(rec.ean)}>
                    <Trash2 size={13} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
};

const createStyles = () =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlay,
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    grabber: {
      ...getSheetGrabberStyle(),
      marginBottom: 2,
    },
    sheet: {
      width: '94%',
      maxWidth: 398,
      maxHeight: '84%',
      backgroundColor: COLORS.bgSheet,
      borderRadius: 24,
      ...getSheetContour(true),
      padding: 15,
      marginBottom: 14,
      gap: 10,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.5,
      shadowRadius: 20,
      elevation: 20,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    eyebrow: {
      color: COLORS.neon,
      fontSize: 10,
      fontWeight: '600',
      letterSpacing: 0.2,
    },
    title: {
      color: COLORS.textPrimary,
      fontSize: 17,
      fontWeight: '700',
      marginTop: 1,
    },
    closeBtn: {
      ...getIconCircleStyle(36),
    },
    subHint: {
      color: COLORS.textMuted,
      fontSize: 11.5,
      lineHeight: 16,
    },
    tabRow: {
      flexDirection: 'row',
      backgroundColor: COLORS.bgInput,
      borderRadius: 12,
      padding: 3,
      gap: 4,
    },
    tabBtn: {
      flex: 1,
      height: 36,
      borderRadius: 9,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    tabBtnActive: {
      backgroundColor: COLORS.neon,
    },
    tabText: {
      color: COLORS.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    tabTextActive: {
      color: COLORS.onAccent,
      fontWeight: '700',
    },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    searchBox: {
      flex: 1,
      height: 38,
      borderRadius: 11,
      backgroundColor: COLORS.bgInput,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      paddingHorizontal: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    searchInput: {
      flex: 1,
      color: COLORS.textPrimary,
      fontSize: 13,
      fontWeight: '600',
    },
    addBtn: {
      height: 38,
      borderRadius: 11,
      backgroundColor: COLORS.neon,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    addBtnText: {
      color: COLORS.onAccent,
      fontSize: 12,
      fontWeight: '600',
    },
    editorBox: {
      backgroundColor: COLORS.bgCard,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: 11,
      gap: 8,
    },
    editorHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    editorTitle: {
      color: COLORS.neon,
      fontSize: 11.5,
      fontWeight: '600',
    },
    nameInput: {
      height: 38,
      borderRadius: 9,
      backgroundColor: COLORS.bgInput,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      paddingHorizontal: 10,
      color: COLORS.textPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
    macroGrid: {
      flexDirection: 'row',
      gap: 6,
    },
    macroCol: {
      flex: 1,
      gap: 3,
    },
    macroLbl: {
      color: COLORS.textMuted,
      fontSize: 10,
      fontWeight: '600',
      textAlign: 'center',
    },
    macroInput: {
      height: 34,
      borderRadius: 8,
      backgroundColor: COLORS.bgInput,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      textAlign: 'center',
      color: COLORS.textPrimary,
      fontSize: 12.5,
      fontWeight: '600',
    },
    saveBtn: {
      height: 38,
      borderRadius: 10,
      backgroundColor: COLORS.neon,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    saveBtnText: {
      color: COLORS.onAccent,
      fontSize: 13,
      fontWeight: '700',
    },
    listScroll: {
      maxHeight: 340,
    },
    emptyBox: {
      backgroundColor: COLORS.bgInput,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
    },
    emptyText: {
      color: COLORS.textSecondary,
      fontSize: 12,
      lineHeight: 17,
      textAlign: 'center',
    },
    itemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.bgCard,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      padding: 10,
    },
    itemName: {
      color: COLORS.textPrimary,
      fontSize: 13.5,
      fontWeight: '700',
    },
    itemMacros: {
      color: COLORS.textSecondary,
      fontSize: 11.5,
      fontWeight: '600',
      marginTop: 2,
    },
    itemMeta: {
      color: COLORS.textMuted,
      fontSize: 10.5,
      marginTop: 1,
    },
    iconBtn: {
      ...getIconCircleStyle(34),
    },
  });
