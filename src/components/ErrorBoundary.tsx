import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, RADIUS, SPACE } from '../constants/theme';
import { loadJsonStorage, saveJsonStorage } from '../storage/uiPrefsStorage';

const CRASH_LOG_KEY = 'moya_crash_log_v1';
const MAX_CRASH_LOGS = 10;

interface CrashLogEntry {
  ts: string;
  screen: string;
  message: string;
  stackSnippet: string;
}

function sanitizeCrashText(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_\-]{10,}/g, '***')
    .replace(/sk-or-v1-[0-9A-Za-z]{10,}/g, '***')
    .replace(/sk-[0-9A-Za-z_\-]{16,}/g, '***')
    .slice(0, 260);
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  screenName?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : 'Неизвестная ошибка интерфейса';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const entry: CrashLogEntry = {
      ts: new Date().toISOString(),
      screen: this.props.screenName || 'root',
      message: sanitizeCrashText(error?.message || 'Unknown error'),
      stackSnippet: sanitizeCrashText(info?.componentStack || error?.stack || ''),
    };
    void loadJsonStorage<CrashLogEntry[]>(CRASH_LOG_KEY, []).then((prev) => {
      const next = [entry, ...(Array.isArray(prev) ? prev : [])].slice(0, MAX_CRASH_LOGS);
      return saveJsonStorage(CRASH_LOG_KEY, next);
    });
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={[styles.container, { backgroundColor: COLORS.bgDeep }]}>
          <View style={[styles.card, { backgroundColor: COLORS.bgCard }]}>
            <Text style={styles.badge}>
              {this.props.screenName ? `Ошибка: ${this.props.screenName}` : 'Ошибка экрана'}
            </Text>
            <Text style={[styles.title, { color: COLORS.textPrimary }]}>Экран столкнулся со сбоем</Text>
            <Text style={[styles.desc, { color: COLORS.textSecondary }]} numberOfLines={4}>
              {sanitizeCrashText(this.state.errorMessage) || 'Произошла внутренняя ошибка отображения.'}
            </Text>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: COLORS.neon }]}
              onPress={this.handleReset}
              activeOpacity={0.85}
            >
              <Text style={[styles.buttonText, { color: COLORS.onAccent }]}>Перезагрузить экран</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACE.lg,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    padding: SPACE.xl,
    gap: SPACE.md,
  },
  badge: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '700',
  },
  desc: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    marginTop: SPACE.sm,
    minHeight: 48,
    backgroundColor: COLORS.neon,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.lg,
  },
  buttonText: {
    color: COLORS.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
});
