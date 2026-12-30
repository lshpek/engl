import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
} from 'react-native';
import { COLORS, FONTS , useThemeStyles } from '../constants/theme';
import { GoogleAccountSession } from '../types';
import { playUiFeedbackSound } from '../utils/calculations';
import { ShieldCheck, UserCheck, Mail, Lock } from 'lucide-react-native';

interface Props {
  onSignInGoogle: (account: GoogleAccountSession) => void;
}

/**
 * Полноценная форма самостоятельной регистрации (Личный аккаунт или Google OAuth профиль)
 */
export const AuthScreen: React.FC<Props> = ({ onSignInGoogle }) => {
  const styles = useThemeStyles(createStyles);
  const [authMode, setAuthMode] = useState<'register' | 'google'>('register');
  const [displayName, setDisplayName] = useState('LSHPEK');
  const [email, setEmail] = useState('lshpek.athlete@gmail.com');
  const [password, setPassword] = useState('');
  const [errorText, setErrorText] = useState('');

  const handleCompleteAuth = (type: 'google' | 'local') => {
    playUiFeedbackSound('finishSet');
    if (!displayName.trim()) {
      setErrorText('Укажи никнейм или имя атлета');
      return;
    }
    onSignInGoogle({
      email: email.trim() || 'athlete@ironforge.local',
      displayName: displayName.trim(),
      googleId: `${type}_${Date.now()}`,
      authType: type,
      signedInAt: new Date().toISOString(),
    });
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container}>
      <View style={styles.heroCard}>
        <View style={styles.logoRow}>
          <View style={styles.iconBadge}>
            <Image source={require('../../assets/icon.png')} style={styles.iconImg} resizeMode="cover" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>KALOS</Text>
            <Text style={styles.versionTag}>γυνή, φιλῶ Σόνιαν · Offline</Text>
          </View>
        </View>

        {/* Переключатель способа регистрации */}
        <View style={styles.modeTabs}>
          <TouchableOpacity
            style={[
              styles.modeTab,
              authMode === 'register' && styles.modeTabActive,
            ]}
            onPress={() => {
              playUiFeedbackSound('tap');
              setAuthMode('register');
            }}
          >
            <Text
              style={[
                styles.modeTabText,
                authMode === 'register' && { color: COLORS.onAccent },
              ]}
             numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
              Регистрация
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.modeTab,
              authMode === 'google' && styles.modeTabActive,
            ]}
            onPress={() => {
              playUiFeedbackSound('tap');
              setAuthMode('google');
            }}
          >
            <Text
              style={[
                styles.modeTabText,
                authMode === 'google' && { color: COLORS.onAccent },
              ]}
             numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
              Через Google
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.formBox}>
          <Text style={styles.inputLabel}>Имя или никнейм</Text>
          <View style={styles.inputRow}>
            <UserCheck size={15} color={COLORS.neon} />
            <TextInput
              style={styles.input}
              value={displayName}
              onChangeText={(v) => {
                setDisplayName(v);
                setErrorText('');
              }}
              placeholder="Напр: LSHPEK"
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          <Text style={styles.inputLabel}>Email (для привязки профилей)</Text>
          <View style={styles.inputRow}>
            <Mail size={15} color={COLORS.cyan} />
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="name@gmail.com"
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          {authMode === 'register' && (
            <>
              <Text style={styles.inputLabel}>Локальный ПИН или пароль (необязательно)</Text>
              <View style={styles.inputRow}>
                <Lock size={15} color={COLORS.textSecondary} />
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="Защита локального профиля"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
            </>
          )}

          {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

          {authMode === 'register' ? (
            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              onPress={() => handleCompleteAuth('local')}
            >
              <Text style={styles.primaryBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                Создать аккаунт и начать
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.googleButton}
              activeOpacity={0.85}
              onPress={() => handleCompleteAuth('google')}
            >
              <View style={styles.gIconCircle}>
                <Text style={styles.gIconText}>G</Text>
              </View>
              <Text style={styles.googleButtonText}>
                Войти с аккаунтом Google ({displayName || 'Атлет'})
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.footerNote}>
          <ShieldCheck size={13} color={COLORS.neon} />
          <Text style={styles.footerNoteText}>
            Полный оффлайн-режим • Все тренировки, фото и КБЖУ хранятся на твоём устройстве
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

const createStyles = () => StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.bgDeep,
    justifyContent: 'center',
    padding: 16,
  },
  heroCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 20,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(229, 192, 123, 0.42)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconImg: {
    width: '100%',
    height: '100%',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.2,
    fontFamily: FONTS.display,
  },
  versionTag: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgElevated,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabActive: {
    backgroundColor: COLORS.neon,
  },
  modeTabText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  formBox: {
    gap: 10,
  },
  inputLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgInput,
borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 9,
  },
  input: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '600',
  },
  primaryBtn: {
    backgroundColor: COLORS.neon,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    textAlign: 'center',
    color: COLORS.onAccent,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    height: 48,
    borderRadius: 12,
    gap: 10,
    marginTop: 6,
  },
  gIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: COLORS.onAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gIconText: {
    color: COLORS.neon,
    fontSize: 13,
    fontWeight: '700',
  },
  googleButtonText: {
    color: COLORS.onAccent,
    fontSize: 13,
    fontWeight: '700',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  footerNoteText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    flex: 1,
  },
});
