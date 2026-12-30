import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  Copy,
  Download,
  FileJson,
  FolderOpen,
  Shield,
  Upload,
  X,
} from 'lucide-react-native';
import { COLORS } from '../../constants/theme';
import { playUiFeedbackSound } from '../../utils/calculations';
import { AppDatabase, UserProfile } from '../../types';

export interface BackupSectionCardProps {
  styles: any;
  db: AppDatabase;
  activeProfile: UserProfile | undefined;
  showBackupCard: boolean;
  setShowBackupCard: React.Dispatch<React.SetStateAction<boolean>>;
  showBackupBox: boolean;
  setShowBackupBox: React.Dispatch<React.SetStateAction<boolean>>;
  backupJsonText: string;
  setBackupJsonText: (s: string) => void;
  backupStatus: string;
  setBackupStatus: React.Dispatch<React.SetStateAction<string>>;
  handleExportBackupFile: () => void;
  handleImportBackupFile: () => void;
  handleExportBackup: () => void;
  handleImportBackup: () => void;
}

export const BackupSectionCard: React.FC<BackupSectionCardProps> = React.memo(({
  styles,
  db,
  activeProfile,
  showBackupCard,
  setShowBackupCard,
  showBackupBox,
  setShowBackupBox,
  backupJsonText,
  setBackupJsonText,
  backupStatus,
  setBackupStatus,
  handleExportBackupFile,
  handleImportBackupFile,
  handleExportBackup,
  handleImportBackup,
}) => {
  return (
      <View style={styles.backupCard}>
        <TouchableOpacity
          style={styles.backupHeaderRow}
          onPress={() => {
            playUiFeedbackSound('tap');
            setShowBackupCard((v) => !v);
          }}
          activeOpacity={0.8}
        >
          <View style={styles.rowTitleInline}>
            <Shield size={14} color={COLORS.neon} />
            <Text style={styles.editorTitle}>Резервная копия</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={styles.backupStatPill}>
              <Text style={styles.backupStatText}>
                {db.sessions.length} трен., {activeProfile?.foodLogs?.length || 0} еды
              </Text>
            </View>
            <Text style={styles.expandHint}>{showBackupCard ? 'Свернуть' : 'Открыть'}</Text>
          </View>
        </TouchableOpacity>

        {showBackupCard && (
          <>
            <View style={styles.backupGrid}>
              <TouchableOpacity style={[styles.backupTile, styles.backupTilePrimary]} onPress={handleExportBackupFile} activeOpacity={0.8}>
                <View style={styles.backupTileIcon}><Download size={15} color={COLORS.neon} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.backupTileTitle}>Скачать JSON</Text>
                  <Text style={styles.backupTileSub}>Полный файл базы</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity style={styles.backupTile} onPress={handleImportBackupFile} activeOpacity={0.8}>
                <View style={[styles.backupTileIcon, styles.backupTileIconCyan]}><FolderOpen size={15} color={COLORS.cyan} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.backupTileTitle}>Загрузить файл</Text>
                  <Text style={styles.backupTileSub}>Из .json бэкапа</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity style={styles.backupTile} onPress={handleExportBackup} activeOpacity={0.8}>
                <View style={styles.backupTileIcon}><FileJson size={15} color={COLORS.neon} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.backupTileTitle}>Экспорт текста</Text>
                  <Text style={styles.backupTileSub}>Показать JSON</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.backupTile}
                activeOpacity={0.8}
                onPress={() => {
                  setBackupJsonText('');
                  setShowBackupBox(true);
                  setBackupStatus('Вставь JSON-строку бэкапа и нажми «Восстановить».');
                }}
              >
                <View style={[styles.backupTileIcon, styles.backupTileIconCyan]}><Upload size={15} color={COLORS.cyan} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.backupTileTitle}>Вставить JSON</Text>
                  <Text style={styles.backupTileSub}>Ручной импорт</Text>
                </View>
              </TouchableOpacity>
            </View>

            {backupStatus && !showBackupBox ? (
              <Text style={styles.backupHint}>{backupStatus}</Text>
            ) : null}

            {showBackupBox && (
              <View style={styles.backupDrawer}>
                <View style={styles.backupDrawerTop}>
                  <Text style={styles.backupHint}>{backupStatus || 'JSON резервной копии'}</Text>
                  <TouchableOpacity onPress={() => setShowBackupBox(false)} style={styles.backupCloseMini}>
                    <X size={14} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={styles.backupTextarea}
                  value={backupJsonText}
                  onChangeText={setBackupJsonText}
                  multiline
                  placeholder="Вставь JSON бэкапа..."
                  placeholderTextColor={COLORS.textMuted}
                />
                <View style={styles.backupDrawerActions}>
                  <TouchableOpacity
                    style={styles.backupCopyBtn}
                    onPress={async () => {
                      if (!backupJsonText.trim()) return;
                      try {
                        await Clipboard.setStringAsync(backupJsonText);
                        setBackupStatus('JSON скопирован в буфер обмена.');
                      } catch {}
                    }}
                  >
                    <Copy size={13} color={COLORS.textPrimary} />
                    <Text style={styles.backupCopyText}>Копировать</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.restoreConfirmBtn}
                    onPress={handleImportBackup}
                  >
                    <Text style={styles.restoreConfirmText}>Восстановить базу</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}
      </View>
  );
});
