import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withDelay,
  withSequence,
  Easing,
  FadeInDown,
  FadeIn,
  runOnJS,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, fontSize, borderRadius } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { API_BASE_URL } from '../../constants/api';
import SyncIndicator from '../../components/SyncIndicator';
import { useDashboard } from '../../hooks/useApi';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ── Quotes ──

const QUOTES = [
  'Самый трудный шаг — первый. Ты уже его сделал.',
  'Ты сильнее, чем думаешь, и не один в этом пути.',
  'Каждая секунда без игры — это победа.',
  'Вчера ты мечтал о сегодняшнем дне без игры.',
  'Прогресс — это не прямая линия. Ты на верном пути.',
  'Твоя жизнь стоит больше, чем любая ставка.',
  'Свобода начинается с одного решения — и ты его принял.',
  'Мужество — не отсутствие страха, а решимость действовать.',
  'Каждый день — шанс стать лучшей версией себя.',
  'Ты заслуживаешь жизнь, свободную от зависимости.',
];

// ── Achievements ──

const ACHIEVEMENTS = [
  { id: '1', icon: '🌱', title: 'Первый день', desc: '1 день без игры', days: 1 },
  { id: '2', icon: '💪', title: 'Неделя силы', desc: '7 дней без игры', days: 7 },
  { id: '3', icon: '⭐', title: 'Две недели', desc: '14 дней без игры', days: 14 },
  { id: '4', icon: '🔥', title: 'Месяц свободы', desc: '30 дней без игры', days: 30 },
  { id: '5', icon: '🏆', title: 'Квартал', desc: '90 дней без игры', days: 90 },
  { id: '6', icon: '👑', title: 'Полгода', desc: '180 дней без игры', days: 180 },
  { id: '7', icon: '💎', title: 'Год!', desc: '365 дней без игры', days: 365 },
];

// ── CountUp Component ──

function CountUp({ target, duration = 1500 }: { target: number; duration?: number }) {
  const [display, setDisplay] = useState(0);
  const animValue = useSharedValue(0);

  useEffect(() => {
    setDisplay(0);
    animValue.value = 0;
    animValue.value = withTiming(target, {
      duration,
      easing: Easing.out(Easing.cubic),
    });

    // Manual JS update for display
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease out cubic
      setDisplay(Math.round(eased * target));
      if (progress >= 1) clearInterval(interval);
    }, 16);

    return () => clearInterval(interval);
  }, [target]);

  const scaleStyle = useAnimatedStyle(() => {
    const scale = animValue.value === 0 && target > 0 ? 0.5 : 1;
    return {
      transform: [{ scale: withSpring(scale > 0 ? 1 : 0.5) }],
    };
  });

  return (
    <Animated.Text style={[styles.streakNumber, scaleStyle]}>
      {display}
    </Animated.Text>
  );
}

// ── Risk Card Gradient ──

function getRiskConfig(score: number) {
  if (score <= 30) return {
    colors: ['#22c55e20', '#22c55e08'] as const,
    borderColor: '#22c55e40',
    textColor: '#22c55e',
    label: 'Низкий риск',
    message: 'Вы на правильном пути! Продолжайте следить за своими привычками.',
    icon: 'shield-checkmark' as const,
  };
  if (score <= 60) return {
    colors: ['#f9731620', '#f9731608'] as const,
    borderColor: '#f9731640',
    textColor: '#f97316',
    label: 'Умеренный риск',
    message: 'Обратите внимание на триггеры и поговорите с AI-помощником.',
    icon: 'alert-circle' as const,
  };
  return {
    colors: ['#ef444420', '#ef444408'] as const,
    borderColor: '#ef444440',
    textColor: '#ef4444',
    label: 'Высокий риск',
    message: 'Рекомендуем обратиться к специалисту. Мы рядом и готовы помочь.',
    icon: 'warning' as const,
  };
}

// ── Week Day Dot ──

function WeekDayDot({ label, hasEpisode, isToday }: { label: string; hasEpisode: boolean | null; isToday: boolean }) {
  return (
    <View style={styles.weekDayItem}>
      <Text style={[styles.weekDayLabel, isToday && styles.weekDayLabelActive]}>{label}</Text>
      <View style={[
        styles.weekDot,
        hasEpisode === true && styles.weekDotRed,
        hasEpisode === false && styles.weekDotGreen,
        hasEpisode === null && styles.weekDotEmpty,
        isToday && styles.weekDotToday,
      ]}>
        {hasEpisode === false && (
          <Ionicons name="checkmark" size={12} color={colors.bg} />
        )}
        {hasEpisode === true && (
          <Ionicons name="close" size={12} color={colors.white} />
        )}
      </View>
    </View>
  );
}

// ── Main Screen ──

interface DashboardData {
  streak: number;
  riskScore: number;
  weekDays: { label: string; hasEpisode: boolean | null; isToday: boolean }[];
  totalEpisodes: number;
  totalCleanDays: number;
}

const DAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function getDefaultWeekDays(): DashboardData['weekDays'] {
  const today = new Date();
  const dayOfWeek = today.getDay(); // 0=Sun
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

  return DAY_LABELS.map((label, i) => ({
    label,
    hasEpisode: i <= mondayOffset ? false : null,
    isToday: i === mondayOffset,
  }));
}

export default function HomeScreen() {
  const { user, token } = useAuth();
  const navigation = useNavigation<any>();
  const dashQuery = useDashboard();
  const [refreshing, setRefreshing] = useState(false);

  const dashData = dashQuery.data?.data;
  const data: DashboardData = {
    streak: dashData?.streak ?? 0,
    riskScore: dashData?.user?.risk_score ?? 0,
    weekDays: getDefaultWeekDays(),
    totalEpisodes: dashData?.weeklyStats?.episodeCount ?? 0,
    totalCleanDays: 0,
  };

  const todayQuote = QUOTES[new Date().getDate() % QUOTES.length];
  const riskConfig = getRiskConfig(data.riskScore);
  const earnedAchievements = ACHIEVEMENTS.filter(a => data.streak >= a.days);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await dashQuery.refetch();
    setRefreshing(false);
  }, [dashQuery]);

  // Format today's date
  const todayStr = new Date().toLocaleDateString('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.bgCard}
          />
        }
      >
        {/* ── Header ── */}
        <Animated.View entering={FadeInDown.delay(50).duration(400)} style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>
              Привет{user?.name ? `, ${user.name}` : ''} 👋
            </Text>
            <Text style={styles.dateText}>{todayStr}</Text>
          </View>
          <SyncIndicator compact />
          <TouchableOpacity style={styles.bellBtn}>
            <Ionicons name="notifications-outline" size={24} color={colors.textMuted} />
          </TouchableOpacity>
        </Animated.View>

        {/* ── Streak Card ── */}
        <Animated.View entering={FadeInDown.delay(100).duration(500)} style={styles.streakCard}>
          <View style={styles.streakTop}>
            <View style={styles.streakIconCircle}>
              <Text style={{ fontSize: 32 }}>🔥</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.streakLabel}>Серия без игры</Text>
              <View style={styles.streakRow}>
                <CountUp target={data.streak} />
                <Text style={styles.streakUnit}>
                  {data.streak === 1 ? 'день' : data.streak >= 2 && data.streak <= 4 ? 'дня' : 'дней'}
                </Text>
              </View>
            </View>
          </View>

          {/* Progress to next achievement */}
          {(() => {
            const next = ACHIEVEMENTS.find(a => a.days > data.streak);
            if (!next) return null;
            const prev = ACHIEVEMENTS.filter(a => a.days <= data.streak).pop();
            const from = prev?.days ?? 0;
            const progress = Math.min((data.streak - from) / (next.days - from), 1);
            return (
              <View style={styles.progressSection}>
                <View style={styles.progressBarBg}>
                  <View style={[styles.progressBarFill, { width: `${progress * 100}%` }]} />
                </View>
                <Text style={styles.progressText}>
                  До "{next.title}": {next.days - data.streak} дн.
                </Text>
              </View>
            );
          })()}

          <Text style={styles.streakMotivation}>
            {data.streak === 0
              ? 'Начни сегодня. Каждый путь начинается с первого шага.'
              : data.streak < 7
              ? 'Отличное начало! Каждый день — это победа.'
              : data.streak < 30
              ? 'Потрясающая серия! Ты доказываешь свою силу.'
              : 'Невероятный результат! Ты вдохновляешь других.'}
          </Text>
        </Animated.View>

        {/* ── Risk Card ── */}
        <Animated.View entering={FadeInDown.delay(200).duration(500)}>
          <View style={[styles.riskCard, { borderColor: riskConfig.borderColor }]}>
            <LinearGradient
              colors={[riskConfig.colors[0], riskConfig.colors[1]]}
              style={styles.riskGradient}
            >
              <View style={styles.riskHeader}>
                <View style={[styles.riskIconCircle, { backgroundColor: riskConfig.textColor + '20' }]}>
                  <Ionicons name={riskConfig.icon} size={24} color={riskConfig.textColor} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.riskTitle}>Уровень риска</Text>
                  <Text style={[styles.riskLevel, { color: riskConfig.textColor }]}>
                    {riskConfig.label}
                  </Text>
                </View>
                <Text style={[styles.riskScore, { color: riskConfig.textColor }]}>
                  {data.riskScore}%
                </Text>
              </View>
              <Text style={styles.riskMessage}>{riskConfig.message}</Text>
              <TouchableOpacity style={[styles.riskBtn, { borderColor: riskConfig.textColor + '40' }]}>
                <Text style={[styles.riskBtnText, { color: riskConfig.textColor }]}>Подробнее</Text>
                <Ionicons name="arrow-forward" size={14} color={riskConfig.textColor} />
              </TouchableOpacity>
            </LinearGradient>
          </View>
        </Animated.View>

        {/* ── Quick Actions ── */}
        <Animated.View entering={FadeInDown.delay(300).duration(500)}>
          <Text style={styles.sectionTitle}>Быстрые действия</Text>
          <View style={styles.actionsGrid}>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => navigation.navigate('Diary')}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#3b82f620' }]}>
                <Ionicons name="pencil" size={24} color="#3b82f6" />
              </View>
              <Text style={styles.actionLabel}>Записать{'\n'}эпизод</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => navigation.navigate('SOS')}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#ef444420' }]}>
                <Ionicons name="alert-circle" size={24} color="#ef4444" />
              </View>
              <Text style={styles.actionLabel}>Я хочу{'\n'}играть</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => navigation.navigate('Chat')}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#22c55e20' }]}>
                <Ionicons name="chatbubble" size={24} color="#22c55e" />
              </View>
              <Text style={styles.actionLabel}>Написать{'\n'}в чат</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionCard}>
              <View style={[styles.actionIcon, { backgroundColor: '#a855f720' }]}>
                <Ionicons name="analytics" size={24} color="#a855f7" />
              </View>
              <Text style={styles.actionLabel}>Моя{'\n'}аналитика</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* ── Week Stats ── */}
        <Animated.View entering={FadeInDown.delay(400).duration(500)}>
          <Text style={styles.sectionTitle}>Эта неделя</Text>
          <View style={styles.weekCard}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.weekRow}>
              {data.weekDays.map((day, i) => (
                <WeekDayDot key={i} {...day} />
              ))}
            </ScrollView>
            <View style={styles.weekLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.accent }]} />
                <Text style={styles.legendText}>Чистый день</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#ef4444' }]} />
                <Text style={styles.legendText}>Был эпизод</Text>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* ── Achievements ── */}
        <Animated.View entering={FadeInDown.delay(500).duration(500)}>
          <Text style={styles.sectionTitle}>Достижения</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.achievementsRow}
          >
            {ACHIEVEMENTS.map((ach) => {
              const earned = data.streak >= ach.days;
              return (
                <View key={ach.id} style={[styles.achievementCard, !earned && styles.achievementLocked]}>
                  <Text style={{ fontSize: 32, opacity: earned ? 1 : 0.3 }}>{ach.icon}</Text>
                  <Text style={[styles.achievementTitle, !earned && { color: colors.textDim }]}>
                    {ach.title}
                  </Text>
                  <Text style={styles.achievementDesc}>{ach.desc}</Text>
                  {earned && (
                    <View style={styles.achievedBadge}>
                      <Ionicons name="checkmark-circle" size={14} color={colors.accent} />
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* ── Daily Quote ── */}
        <Animated.View entering={FadeInDown.delay(600).duration(500)}>
          <View style={styles.quoteCard}>
            <View style={styles.quoteIcon}>
              <Ionicons name="chatbubble-ellipses" size={20} color={colors.accent} />
            </View>
            <Text style={styles.quoteText}>"{todayQuote}"</Text>
            <Text style={styles.quoteAuthor}>— Ежедневная мотивация</Text>
          </View>
        </Animated.View>

        {/* ── SOS ── */}
        <Animated.View entering={FadeInDown.delay(700).duration(500)}>
          <TouchableOpacity
            style={styles.sosCard}
            onPress={() => Linking.openURL('tel:88002000122')}
          >
            <View style={styles.sosIconCircle}>
              <Ionicons name="call" size={24} color="#ef4444" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sosTitle}>Экстренная помощь</Text>
              <Text style={styles.sosNumber}>8-800-2000-122</Text>
              <Text style={styles.sosHint}>Бесплатно, круглосуточно</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
          </TouchableOpacity>
        </Animated.View>

      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ──

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: 100,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  greeting: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.white,
    fontFamily: 'Inter_700Bold',
  },
  dateText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
    textTransform: 'capitalize',
  },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Streak Card
  streakCard: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  streakTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  streakIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#f9731615',
    justifyContent: 'center',
    alignItems: 'center',
  },
  streakLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontFamily: 'Inter_500Medium',
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  streakNumber: {
    fontSize: 48,
    fontWeight: '800',
    color: colors.accent,
    fontFamily: 'Inter_700Bold',
  },
  streakUnit: {
    fontSize: fontSize.lg,
    color: colors.textMuted,
    fontFamily: 'Inter_500Medium',
  },
  progressSection: {
    marginTop: spacing.md,
  },
  progressBarBg: {
    height: 6,
    backgroundColor: colors.bgLighter,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.accent,
    borderRadius: 3,
  },
  progressText: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    marginTop: spacing.xs,
    fontFamily: 'Inter_400Regular',
  },
  streakMotivation: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: spacing.md,
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
  },

  // Risk Card
  riskCard: {
    borderWidth: 1,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  riskGradient: {
    padding: spacing.lg,
  },
  riskHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  riskIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  riskTitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontFamily: 'Inter_400Regular',
  },
  riskLevel: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  riskScore: {
    fontSize: fontSize.xxl,
    fontWeight: '800',
    fontFamily: 'Inter_700Bold',
  },
  riskMessage: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: spacing.md,
    fontFamily: 'Inter_400Regular',
  },
  riskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: borderRadius.sm,
  },
  riskBtnText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },

  // Section
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.white,
    marginBottom: spacing.md,
    marginTop: spacing.sm,
    fontFamily: 'Inter_600SemiBold',
  },

  // Quick Actions
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  actionCard: {
    width: (SCREEN_WIDTH - spacing.lg * 2 - spacing.sm) / 2,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.sm,
  },
  actionIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    fontFamily: 'Inter_500Medium',
  },

  // Week Stats
  weekCard: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
    width: '100%',
  },
  weekDayItem: {
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  weekDayLabel: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    fontFamily: 'Inter_500Medium',
  },
  weekDayLabelActive: {
    color: colors.accent,
    fontWeight: '700',
  },
  weekDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekDotGreen: {
    backgroundColor: colors.accent,
  },
  weekDotRed: {
    backgroundColor: '#ef4444',
  },
  weekDotEmpty: {
    backgroundColor: colors.bgLighter,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  weekDotToday: {
    borderWidth: 2,
    borderColor: colors.white,
  },
  weekLegend: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.md,
    justifyContent: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },

  // Achievements
  achievementsRow: {
    gap: spacing.sm,
    paddingRight: spacing.lg,
    marginBottom: spacing.md,
  },
  achievementCard: {
    width: 120,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    alignItems: 'center',
    gap: 6,
    position: 'relative',
  },
  achievementLocked: {
    opacity: 0.5,
    borderStyle: 'dashed',
  },
  achievementTitle: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.white,
    textAlign: 'center',
    fontFamily: 'Inter_600SemiBold',
  },
  achievementDesc: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
  },
  achievedBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
  },

  // Quote
  quoteCard: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  quoteIcon: {
    marginBottom: spacing.sm,
  },
  quoteText: {
    fontSize: fontSize.md,
    color: colors.text,
    fontStyle: 'italic',
    lineHeight: 24,
    fontFamily: 'Inter_400Regular',
  },
  quoteAuthor: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    marginTop: spacing.sm,
    fontFamily: 'Inter_400Regular',
  },

  // SOS
  sosCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#ef444410',
    borderWidth: 1,
    borderColor: '#ef444430',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  sosIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ef444420',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sosTitle: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: '#ef4444',
    fontFamily: 'Inter_600SemiBold',
  },
  sosNumber: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.white,
    fontFamily: 'Inter_700Bold',
  },
  sosHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontFamily: 'Inter_400Regular',
  },
});
