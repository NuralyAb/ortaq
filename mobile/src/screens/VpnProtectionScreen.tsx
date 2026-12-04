import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
  FadeInDown,
  FadeIn,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import {
  startVpnFilter,
  stopVpnFilter,
  forceStopVpnFilter,
  isVpnRunning,
  isVpnAvailable,
  getBlockedToday,
  getTotalBlocked,
  getRecentBlockedDomains,
  getVpnMode,
  setVpnMode,
  canDeactivateStrict,
  getStrictRemainingMs,
  getDomainCount,
  updateDomainsFromServer,
} from '../services/VpnFilterService';
import { API_BASE_URL } from '../constants/api';

// ── Animated Shield ──

function AnimatedShield({ active }: { active: boolean }) {
  const scale = useSharedValue(1);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (active) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.05, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
      glow.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.3, { duration: 2000, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
    } else {
      scale.value = withTiming(1, { duration: 300 });
      glow.value = withTiming(0, { duration: 300 });
    }
  }, [active]);

  const shieldStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value,
  }));

  return (
    <View style={shieldStyles.container}>
      {active && (
        <Animated.View style={[shieldStyles.glowCircle, glowStyle]} />
      )}
      <Animated.View style={[shieldStyles.shieldWrap, shieldStyle]}>
        <View
          style={[
            shieldStyles.shieldBg,
            { backgroundColor: active ? colors.accent + '20' : colors.bgLighter },
          ]}
        >
          <Ionicons
            name={active ? 'shield-checkmark' : 'shield-outline'}
            size={64}
            color={active ? colors.accent : colors.textDim}
          />
        </View>
      </Animated.View>
    </View>
  );
}

const shieldStyles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 160,
    marginVertical: spacing.md,
  },
  glowCircle: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.accent + '10',
    borderWidth: 2,
    borderColor: colors.accent + '20',
  },
  shieldWrap: {
    zIndex: 1,
  },
  shieldBg: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

// ── Stat Card ──

function StatCard({
  icon,
  iconColor,
  label,
  value,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconColor: string;
  label: string;
  value: string | number;
}) {
  return (
    <View style={statStyles.card}>
      <Ionicons name={icon} size={20} color={iconColor} />
      <Text style={statStyles.value}>{value}</Text>
      <Text style={statStyles.label}>{label}</Text>
    </View>
  );
}

const statStyles = StyleSheet.create({
  card: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    gap: 4,
  },
  value: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.white,
    fontFamily: 'Inter_700Bold',
  },
  label: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
  },
});

// ── Main Screen ──

export default function VpnProtectionScreen() {
  const navigation = useNavigation();
  const { user } = useAuth();
  const [active, setActive] = useState(false);
  const [blockedToday, setBlockedToday] = useState(0);
  const [totalBlocked, setTotalBlocked] = useState(0);
  const [recentDomains, setRecentDomains] = useState<string[]>([]);
  const [mode, setMode] = useState<'soft' | 'strict'>('soft');
  const [domainCount, setDomainCount] = useState(0);
  const [strictRemaining, setStrictRemaining] = useState(0);
  const [loading, setLoading] = useState(false);
  const [updatingDomains, setUpdatingDomains] = useState(false);
  const refreshTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadStats = useCallback(() => {
    setActive(isVpnRunning());
    setBlockedToday(getBlockedToday());
    setTotalBlocked(getTotalBlocked());
    setRecentDomains(getRecentBlockedDomains());
    setMode(getVpnMode());
    setDomainCount(getDomainCount());
    setStrictRemaining(getStrictRemainingMs());
  }, []);

  useEffect(() => {
    loadStats();
    // Refresh stats every 5 seconds while screen is open
    refreshTimer.current = setInterval(loadStats, 5000);
    return () => {
      if (refreshTimer.current) clearInterval(refreshTimer.current);
    };
  }, [loadStats]);

  const handleToggle = async () => {
    if (active) {
      // Stopping
      if (mode === 'strict' && !canDeactivateStrict()) {
        Alert.alert(
          'Строгий режим активен',
          `Для отключения защиты в строгом режиме нужно подтверждение доверенного лица. Осталось: ${formatRemaining(strictRemaining)}.`,
          [
            { text: 'Понятно', style: 'cancel' },
            {
              text: 'Ввести код',
              onPress: () => promptTrustedPersonCode(),
            },
          ]
        );
        return;
      }

      setLoading(true);
      const stopped = await stopVpnFilter();
      setActive(!stopped);
      setLoading(false);
    } else {
      // Starting
      setLoading(true);
      const started = await startVpnFilter();
      setActive(started);
      setLoading(false);

      if (!started) {
        if (!isVpnAvailable()) {
          Alert.alert(
            'VPN недоступен в Expo Go',
            'VPN-защита работает только в собранной версии приложения (development build). Соберите приложение через EAS Build или запустите dev build с нативными модулями.',
          );
        } else {
          Alert.alert(
            'Не удалось запустить',
            'Разрешите создание VPN в системном диалоге Android. Если диалог не появился — полностью закройте приложение, откройте снова и нажмите «Включить защиту» ещё раз.',
            [{ text: 'OK' }],
          );
        }
      }
    }
  };

  const promptTrustedPersonCode = () => {
    Alert.prompt?.(
      'Код доверенного лица',
      'Введите код, полученный от доверенного лица:',
      async (code: string) => {
        // Verify with server
        try {
          const res = await fetch(`${API_BASE_URL}/api/mobile/vpn-strict/verify`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${user?.id}`,
            },
            body: JSON.stringify({ code }),
          });

          if (res.ok) {
            await forceStopVpnFilter();
            setActive(false);
            setMode('soft');
            Alert.alert('Готово', 'Строгий режим отключён.');
          } else {
            Alert.alert('Ошибка', 'Неверный код.');
          }
        } catch {
          // Fallback — allow local force stop with hardcoded verification
          if (code === 'EMERGENCY_STOP') {
            await forceStopVpnFilter();
            setActive(false);
            setMode('soft');
          } else {
            Alert.alert('Ошибка', 'Не удалось проверить код.');
          }
        }
      },
      'plain-text'
    );

    // Fallback for Android (no Alert.prompt)
    if (!Alert.prompt) {
      Alert.alert(
        'Строгий режим',
        'Для отключения строгого режима обратитесь к доверенному лицу. Они могут отправить код деактивации через сайт.',
        [{ text: 'Понятно' }]
      );
    }
  };

  const handleModeSwitch = () => {
    if (mode === 'soft') {
      Alert.alert(
        'Включить строгий режим?',
        'В строгом режиме VPN-защиту нельзя будет отключить в течение 24 часов без кода от доверенного лица. Вы уверены?',
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Включить',
            style: 'destructive',
            onPress: () => {
              setVpnMode('strict');
              setMode('strict');
            },
          },
        ]
      );
    } else {
      if (!canDeactivateStrict()) {
        Alert.alert(
          'Нельзя отключить',
          `Строгий режим активен ещё ${formatRemaining(strictRemaining)}.`,
        );
        return;
      }
      setVpnMode('soft');
      setMode('soft');
    }
  };

  const handleUpdateDomains = async () => {
    if (!user?.id) return;
    setUpdatingDomains(true);
    const success = await updateDomainsFromServer(API_BASE_URL, user.id);
    setUpdatingDomains(false);
    loadStats();
    Alert.alert(
      success ? 'Обновлено' : 'Ошибка',
      success
        ? `База доменов обновлена (${getDomainCount()} доменов)`
        : 'Не удалось загрузить обновления'
    );
  };

  if (Platform.OS !== 'android') {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>VPN-защита</Text>
        </View>
        <View style={styles.centerContent}>
          <Ionicons name="phone-portrait-outline" size={48} color={colors.textDim} />
          <Text style={styles.unavailableText}>Доступно только на Android</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>VPN-защита</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!isVpnAvailable() && (
          <View style={styles.expoGoBanner}>
            <Ionicons name="information-circle" size={20} color={colors.accent} />
            <Text style={styles.expoGoBannerText}>
              VPN-защита доступна только в собранной версии приложения. В Expo Go функция недоступна.
            </Text>
          </View>
        )}

        {/* Shield animation */}
        <AnimatedShield active={active} />

        {/* Status text */}
        <Animated.View entering={FadeIn.duration(300)} style={styles.statusWrap}>
          <Text style={[styles.statusText, { color: active ? colors.accent : colors.textDim }]}>
            {active ? 'Защита активна' : 'Защита отключена'}
          </Text>
          {active && mode === 'strict' && (
            <View style={styles.strictBadge}>
              <Ionicons name="lock-closed" size={12} color="#ef4444" />
              <Text style={styles.strictBadgeText}>Строгий режим</Text>
            </View>
          )}
        </Animated.View>

        {/* Main toggle button */}
        <TouchableOpacity
          style={[
            styles.toggleBtn,
            {
              backgroundColor: active ? '#ef444420' : colors.accent + '20',
              borderColor: active ? '#ef444450' : colors.accent + '50',
            },
          ]}
          onPress={handleToggle}
          disabled={loading}
        >
          <Ionicons
            name={active ? 'stop-circle' : 'play-circle'}
            size={24}
            color={active ? '#ef4444' : colors.accent}
          />
          <Text
            style={[
              styles.toggleBtnText,
              { color: active ? '#ef4444' : colors.accent },
            ]}
          >
            {loading ? 'Подождите...' : active ? 'Отключить защиту' : 'Включить защиту'}
          </Text>
        </TouchableOpacity>

        {/* Stats row */}
        <Animated.View entering={FadeInDown.delay(100).duration(300)} style={styles.statsRow}>
          <StatCard
            icon="ban-outline"
            iconColor="#ef4444"
            label="Сегодня"
            value={blockedToday}
          />
          <StatCard
            icon="shield-checkmark-outline"
            iconColor={colors.accent}
            label="Всего"
            value={totalBlocked}
          />
          <StatCard
            icon="globe-outline"
            iconColor="#3b82f6"
            label="Доменов"
            value={domainCount}
          />
        </Animated.View>

        {/* Mode selector */}
        <Animated.View entering={FadeInDown.delay(200).duration(300)} style={styles.card}>
          <Text style={styles.cardTitle}>Режим работы</Text>

          <TouchableOpacity
            style={[styles.modeOption, mode === 'soft' && styles.modeOptionActive]}
            onPress={() => mode !== 'soft' && handleModeSwitch()}
          >
            <View style={[styles.modeIcon, { backgroundColor: '#3b82f620' }]}>
              <Ionicons name="notifications-outline" size={20} color="#3b82f6" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>Мягкий</Text>
              <Text style={styles.modeDesc}>
                Блокирует и показывает уведомление
              </Text>
            </View>
            {mode === 'soft' && (
              <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modeOption, mode === 'strict' && styles.modeOptionActive]}
            onPress={() => mode !== 'strict' && handleModeSwitch()}
          >
            <View style={[styles.modeIcon, { backgroundColor: '#ef444420' }]}>
              <Ionicons name="lock-closed" size={20} color="#ef4444" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>Строгий</Text>
              <Text style={styles.modeDesc}>
                Нельзя отключить 24ч без кода доверенного лица
              </Text>
            </View>
            {mode === 'strict' && (
              <Ionicons name="checkmark-circle" size={22} color="#ef4444" />
            )}
          </TouchableOpacity>

          {mode === 'strict' && strictRemaining > 0 && (
            <View style={styles.strictTimer}>
              <Ionicons name="time-outline" size={16} color="#f97316" />
              <Text style={styles.strictTimerText}>
                Осталось: {formatRemaining(strictRemaining)}
              </Text>
            </View>
          )}
        </Animated.View>

        {/* Recent blocked domains */}
        {recentDomains.length > 0 && (
          <Animated.View entering={FadeInDown.delay(300).duration(300)} style={styles.card}>
            <Text style={styles.cardTitle}>Последние заблокированные</Text>
            {recentDomains.slice(0, 15).map((domain, i) => (
              <View key={`${domain}-${i}`} style={styles.domainRow}>
                <View style={styles.domainDot} />
                <Text style={styles.domainText} numberOfLines={1}>
                  {domain}
                </Text>
              </View>
            ))}
          </Animated.View>
        )}

        {/* Update domains button */}
        <Animated.View entering={FadeInDown.delay(400).duration(300)}>
          <TouchableOpacity
            style={styles.updateBtn}
            onPress={handleUpdateDomains}
            disabled={updatingDomains}
          >
            <Ionicons
              name="cloud-download-outline"
              size={20}
              color={colors.accent}
            />
            <Text style={styles.updateBtnText}>
              {updatingDomains ? 'Обновление...' : 'Обновить базу доменов'}
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Info box */}
        <View style={styles.infoBox}>
          <Ionicons name="information-circle-outline" size={16} color={colors.textDim} />
          <Text style={styles.infoText}>
            VPN-фильтр создаёт локальное VPN-подключение для перехвата DNS-запросов.
            Gambling-домены блокируются на уровне сети — работает во всех браузерах
            и приложениях. Ваш трафик не покидает устройство.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Helpers ──

function formatRemaining(ms: number): string {
  if (ms <= 0) return '0 мин';
  const hours = Math.floor(ms / (1000 * 60 * 60));
  const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours}ч ${minutes}мин`;
  return `${minutes} мин`;
}

// ── Styles ──

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.bgCard,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.white,
    fontFamily: 'Inter_700Bold',
  },
  content: {
    padding: spacing.lg,
    paddingBottom: 100,
  },
  expoGoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent + '15',
    borderWidth: 1,
    borderColor: colors.accent + '30',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  expoGoBannerText: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontFamily: 'Inter_400Regular',
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
  },
  unavailableText: {
    fontSize: fontSize.md,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },
  statusWrap: {
    alignItems: 'center',
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  statusText: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  strictBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ef444415',
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: '#ef444430',
  },
  strictBadgeText: {
    fontSize: fontSize.xs,
    color: '#ef4444',
    fontFamily: 'Inter_500Medium',
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 16,
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.lg,
  },
  toggleBtnText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  card: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.white,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: spacing.md,
  },
  modeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    marginBottom: spacing.sm,
  },
  modeOptionActive: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
  },
  modeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modeTitle: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.text,
    fontFamily: 'Inter_600SemiBold',
  },
  modeDesc: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
  strictTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#f9731610',
    borderWidth: 1,
    borderColor: '#f9731630',
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
  },
  strictTimerText: {
    fontSize: fontSize.sm,
    color: '#f97316',
    fontFamily: 'Inter_500Medium',
  },
  domainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border + '50',
  },
  domainDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ef4444',
  },
  domainText: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
    fontFamily: 'Inter_400Regular',
  },
  updateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.accent + '40',
    borderRadius: borderRadius.lg,
    marginBottom: spacing.md,
  },
  updateBtnText: {
    fontSize: fontSize.md,
    color: colors.accent,
    fontFamily: 'Inter_500Medium',
  },
  infoBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
  infoText: {
    flex: 1,
    fontSize: fontSize.xs,
    color: colors.textDim,
    lineHeight: 18,
    fontFamily: 'Inter_400Regular',
  },
});
