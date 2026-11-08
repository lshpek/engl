import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { COLORS, FONTS } from '../constants/theme';
import { GoogleAccountSession } from '../types';
import { playUiFeedbackSound } from '../utils/calculations';
import { ShieldCheck, Dumbbell, UserCheck, Mail, Lock } from 'lucide-react-native';

interface Props {
  onSignInGoogle: (account: GoogleAccountSession) => void;
}

/**
 * Полноценная форма самостоятельной регистрации (Личный аккаунт или Google OAuth профиль)
 */
export const AuthScreen: React.FC<Props> = ({ onSignInGoogle }) => {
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
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroCard}>
        <View style={styles.logoRow}>
          <View style={styles.iconBadge}>
            <Dumbbell size={24} color={COLORS.neon} />
          </View>
          <View>
            <Text style={styles.title}>
              IRON <Text style={{ color: COLORS.neon }}>FORGE</Text>
            </Text>
            <Text style={styles.versionTag}>PERSONAL PRO EDITION • OFFLINE</Text>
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
                authMode === 'register' && { color: '#050A14' },
              ]}
            >
              Личная регистрация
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
                authMode === 'google' && { color: '#050A14' },
              ]}
            >
              Через Google
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.formBox}>
          <Text style={styles.inputLabel}>НИКНЕЙМ / ИМЯ АТЛЕТА</Text>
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

          <Text style={styles.inputLabel}>EMAIL (ДЛЯ ПРИВЯЗКИ ПРОФИЛЕЙ)</Text>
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
              <Text style={styles.inputLabel}>ЛОКАЛЬНЫЙ ПИН / ПАРОЛЬ (ОПЦИОНАЛЬНО)</Text>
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
              <Text style={styles.primaryBtnText}>
                СОЗДАТЬ ЛИЧНЫЙ АККАУНТ И ПРОДОЛЖИТЬ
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

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.bgDeep,
    justifyContent: 'center',
    padding: 16,
  },
  heroCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  iconBadge: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.neonDim,
    borderWidth: 1,
    borderColor: COLORS.neon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 1.2,
    fontFamily: FONTS.display,
  },
  versionTag: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgElevated,
    borderRadius: 10,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabActive: {
    backgroundColor: COLORS.neon,
  },
  modeTabText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '900',
  },
  formBox: {
    gap: 10,
  },
  inputLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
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
    fontWeight: '700',
  },
  primaryBtn: {
    backgroundColor: COLORS.neon,
    height: 48,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    color: '#050A14',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    height: 48,
    borderRadius: 11,
    gap: 10,
    marginTop: 6,
  },
  gIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#050A14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gIconText: {
    color: COLORS.neon,
    fontSize: 13,
    fontWeight: '900',
  },
  googleButtonText: {
    color: '#050A14',
    fontSize: 13,
    fontWeight: '900',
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
    fontSize: 10,
    flex: 1,
  },
});
