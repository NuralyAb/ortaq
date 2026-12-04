import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Switch,
  TouchableOpacity,
  FlatList,
  Platform,
  Alert,
  Linking,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';
import {
  isMonitoringEnabled,
  setMonitoringEnabled,
  getDetections,
  checkForGamblingApps,
  DetectedApp,
} from '../services/AppMonitorService';

// Conditionally import native module
let UsageStats: {
  isAvailable: () => boolean;
  hasPermission: () => boolean;
  openUsageAccessSettings: () => void;
} | null = null;

try {
  if (Platform.OS === 'android') {
    UsageStats = require('../../modules/usage-stats/src/index');
  }
} catch {}

function openUsageAccessSettingsOrFallback() {
  if (Platform.OS !== 'android') return;
  if (UsageStats?.isAvailable?.()) {
    try {
      UsageStats.openUsageAccessSettings();
    } catch {
      Linking.openSettings().catch(() => {});
    }
  } else {
    Linking.openSettings().catch(() => {});
  }
}

const USAGE_ACCESS_HINT =
  'Настройки → Приложения → SafeBet AI (или Expo Go) → Специальный доступ → Доступ к данным об использовании.';

export default function AppMonitorSettings() {
  const [enabled, setEnabled] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [detections, setDetections] = useState<DetectedApp[]>([]);
  const [loading, setLoading] = useState(true);
  const isAvailable = UsageStats?.isAvailable?.() ?? false;

  const loadData = useCallback(async () => {
    setLoading(true);
    const [isEnabled, dets] = await Promise.all([
      isMonitoringEnabled(),
      getDetections(20),
    ]);
    setEnabled(isEnabled);
    setDetections(dets);
    if (UsageStats) {
      setHasPermission(UsageStats.hasPermission());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggle = async (value: boolean) => {
    if (value && !hasPermission) {
      Alert.alert(
        'Требуется разрешение',
        'Для мониторинга приложений нужно предоставить доступ к статистике использования в настройках Android. ' +
          (UsageStats?.isAvailable?.() ? '' : `\n\nЕсли экран «Доступ к данным» не открылся: ${USAGE_ACCESS_HINT}`),
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Открыть настройки',
            onPress: openUsageAccessSettingsOrFallback,
          },
        ]
      );
      return;
    }

    setEnabled(value);
    await setMonitoringEnabled(value);

    if (value) {
      // Run an immediate check
      const found = await checkForGamblingApps();
      if (found.length > 0) {
        await loadData();
      }
    }
  };

  const handleManualCheck = async () => {
    const found = await checkForGamblingApps();
    await loadData();
    Alert.alert(
      'Проверка завершена',
      found.length > 0
        ? `Обнаружено ${found.length} gambling-приложений`
        : 'Gambling-приложений не обнаружено'
    );
  };

  if (Platform.OS !== 'android') {
    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={[styles.iconWrap, { backgroundColor: '#06b6d420' }]}>
            <Ionicons name="phone-portrait-outline" size={20} color="#06b6d4" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Мониторинг приложений</Text>
            <Text style={styles.desc}>Доступно только на Android</Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {/* Header toggle */}
      <View style={styles.headerRow}>
        <View style={[styles.iconWrap, { backgroundColor: '#06b6d420' }]}>
          <Ionicons name="eye-outline" size={20} color="#06b6d4" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Мониторинг приложений</Text>
          <Text style={styles.desc}>
            Отслеживает открытие gambling-приложений и предупреждает
          </Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={handleToggle}
          trackColor={{ false: colors.bgLighter, true: colors.accent + '50' }}
          thumbColor={enabled ? colors.accent : colors.textDim}
        />
      </View>

      {/* Permission warning */}
      {enabled && !hasPermission && (
        <Animated.View entering={FadeInDown.duration(300)} style={styles.warningBox}>
          <Ionicons name="warning" size={18} color="#f97316" />
          <Text style={styles.warningText}>
            Нужно разрешение на доступ к статистике использования
          </Text>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={openUsageAccessSettingsOrFallback}
          >
            <Text style={styles.settingsBtnText}>Открыть настройки</Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Manual check button */}
      {enabled && hasPermission && (
        <TouchableOpacity style={styles.checkBtn} onPress={handleManualCheck}>
          <Ionicons name="refresh" size={16} color={colors.accent} />
          <Text style={styles.checkBtnText}>Проверить сейчас</Text>
        </TouchableOpacity>
      )}

      {/* Recent detections */}
      {detections.length > 0 && (
        <View style={styles.detectionsSection}>
          <Text style={styles.detectionsTitle}>Последние обнаружения</Text>
          {detections.slice(0, 10).map((det, i) => (
            <Animated.View
              key={det.id}
              entering={FadeInDown.delay(i * 50).duration(200)}
              style={styles.detectionRow}
            >
              <View style={styles.detectionDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.detectionApp}>{det.app_name}</Text>
                <Text style={styles.detectionPkg}>{det.package_name}</Text>
              </View>
              <Text style={styles.detectionTime}>
                {new Date(det.detected_at).toLocaleString('ru-RU', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </Animated.View>
          ))}
        </View>
      )}

      {/* Info */}
      <View style={styles.infoBox}>
        <Ionicons name="information-circle-outline" size={16} color={colors.textDim} />
        <Text style={styles.infoText}>
          Проверка происходит каждые 15 минут в фоне. Все данные хранятся локально и синхронизируются с вашим профилем.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.white,
    fontFamily: 'Inter_600SemiBold',
  },
  desc: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    marginTop: 2,
    lineHeight: 16,
    fontFamily: 'Inter_400Regular',
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    backgroundColor: '#f9731610',
    borderWidth: 1,
    borderColor: '#f9731630',
    borderRadius: borderRadius.sm,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  warningText: {
    flex: 1,
    fontSize: fontSize.xs,
    color: '#f97316',
    fontFamily: 'Inter_400Regular',
  },
  settingsBtn: {
    backgroundColor: '#f97316',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.sm,
  },
  settingsBtnText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.white,
    fontFamily: 'Inter_600SemiBold',
  },
  checkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.accent + '40',
    borderRadius: borderRadius.sm,
  },
  checkBtnText: {
    fontSize: fontSize.sm,
    color: colors.accent,
    fontFamily: 'Inter_500Medium',
  },
  detectionsSection: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  detectionsTitle: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: spacing.sm,
    fontFamily: 'Inter_600SemiBold',
  },
  detectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border + '50',
  },
  detectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
  },
  detectionApp: {
    fontSize: fontSize.sm,
    color: colors.text,
    fontFamily: 'Inter_500Medium',
  },
  detectionPkg: {
    fontSize: 10,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },
  detectionTime: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },
  infoBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  infoText: {
    flex: 1,
    fontSize: fontSize.xs,
    color: colors.textDim,
    lineHeight: 16,
    fontFamily: 'Inter_400Regular',
  },
});
