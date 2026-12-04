import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Linking,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedProps,
  withTiming,
  withSpring,
  withDelay,
  withSequence,
  withRepeat,
  Easing,
  FadeInDown,
  FadeIn,
  FadeOut,
  SlideInUp,
  interpolate,
  runOnJS,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const TIMER_DURATION = 60;
const CIRCLE_SIZE = 200;
const STROKE_WIDTH = 6;
const RADIUS = (CIRCLE_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// ── Grounding techniques ──

interface Technique {
  id: string;
  emoji: string;
  title: string;
  short: string;
  detail: string;
}

const TECHNIQUES: Technique[] = [
  {
    id: '1',
    emoji: '🖐️',
    title: '5-4-3-2-1 заземление',
    short: 'Вернись в настоящий момент через 5 чувств',
    detail:
      'Назови 5 вещей, которые видишь.\n' +
      'Назови 4 вещи, которые слышишь.\n' +
      'Назови 3 вещи, которые чувствуешь на ощупь.\n' +
      'Назови 2 запаха вокруг.\n' +
      'Назови 1 вкус.\n\n' +
      'Сосредоточься на каждом ощущении. Это вернёт тебя в «здесь и сейчас».',
  },
  {
    id: '2',
    emoji: '🚶',
    title: 'Выйди на улицу',
    short: 'Смени обстановку на 10 минут',
    detail:
      'Встань и выйди из помещения.\n' +
      'Пройдись хотя бы 10 минут.\n' +
      'Обрати внимание на деревья, небо, звуки.\n' +
      'Глубоко дыши: вдох на 4 счёта, выдох на 6.\n\n' +
      'Смена обстановки разрывает цикл навязчивых мыслей.',
  },
  {
    id: '3',
    emoji: '💧',
    title: 'Вода + звонок другу',
    short: 'Выпей стакан воды и позвони кому-нибудь',
    detail:
      'Налей стакан холодной воды.\n' +
      'Пей медленно, ощущая каждый глоток.\n' +
      'Позвони другу, родственнику или кому-то, кому доверяешь.\n' +
      'Не обязательно говорить о желании играть — просто поговори.\n\n' +
      'Человеческий контакт — мощнейшее средство от тяги.',
  },
  {
    id: '4',
    emoji: '🧊',
    title: 'Ледяная техника',
    short: 'Физический способ переключить мозг',
    detail:
      'Возьми кубик льда и сожми в кулаке.\n' +
      'Сосредоточься на ощущении холода.\n' +
      'Держи 30-60 секунд.\n' +
      'Повтори с другой рукой.\n\n' +
      'Резкое физическое ощущение «переключает» мозг с тяги на реальность.',
  },
  {
    id: '5',
    emoji: '📝',
    title: 'Запиши свои мысли',
    short: 'Выплесни то, что чувствуешь, на бумагу',
    detail:
      'Открой заметки или возьми бумагу.\n' +
      'Напиши: «Я хочу играть, потому что...»\n' +
      'Напиши: «Если я сыграю, я почувствую...»\n' +
      'Напиши: «Через час после игры я буду...»\n\n' +
      'Запись мыслей снижает их интенсивность и помогает увидеть ситуацию ясно.',
  },
];

// ── Questions ──

const QUESTIONS = [
  'Что ты сейчас чувствуешь?',
  'Что произошло сегодня?',
  'Позвони кому-нибудь прямо сейчас?',
];

// ── Timer Circle ──

function TimerCircle({ timeLeft }: { timeLeft: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(1 - timeLeft / TIMER_DURATION, {
      duration: 900,
      easing: Easing.linear,
    });
  }, [timeLeft]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE * (1 - progress.value),
  }));

  // Pulse animation for center
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 1000 }),
        withTiming(1, { duration: 1000 })
      ),
      -1,
      true
    );
  }, []);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  return (
    <View style={timerStyles.container}>
      <Svg width={CIRCLE_SIZE} height={CIRCLE_SIZE} style={{ transform: [{ rotate: '-90deg' }] }}>
        {/* Background circle */}
        <Circle
          cx={CIRCLE_SIZE / 2}
          cy={CIRCLE_SIZE / 2}
          r={RADIUS}
          stroke={colors.border}
          strokeWidth={STROKE_WIDTH}
          fill="none"
        />
        {/* Progress circle */}
        <AnimatedCircle
          cx={CIRCLE_SIZE / 2}
          cy={CIRCLE_SIZE / 2}
          r={RADIUS}
          stroke={timeLeft > 30 ? colors.accent : timeLeft > 10 ? '#f97316' : '#ef4444'}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          animatedProps={animatedProps}
          fill="none"
        />
      </Svg>
      {/* Center text */}
      <Animated.View style={[timerStyles.centerText, pulseStyle]}>
        <Text style={timerStyles.timeNumber}>{timeLeft}</Text>
        <Text style={timerStyles.timeLabel}>сек</Text>
      </Animated.View>
    </View>
  );
}

const timerStyles = StyleSheet.create({
  container: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerText: {
    position: 'absolute',
    alignItems: 'center',
  },
  timeNumber: {
    fontSize: 56,
    fontWeight: '800',
    color: colors.white,
    fontFamily: 'Inter_700Bold',
  },
  timeLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: -4,
    fontFamily: 'Inter_400Regular',
  },
});

// ── Technique Card ──

function TechniqueCard({ technique, index }: { technique: Technique; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const height = useSharedValue(0);

  const toggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExpanded(!expanded);
    height.value = withSpring(expanded ? 0 : 1, { damping: 15 });
  };

  const expandStyle = useAnimatedStyle(() => ({
    maxHeight: interpolate(height.value, [0, 1], [0, 400]),
    opacity: height.value,
    marginTop: interpolate(height.value, [0, 1], [0, 12]),
  }));

  return (
    <Animated.View entering={FadeInDown.delay(800 + index * 150).duration(400)}>
      <Pressable onPress={toggle} style={techStyles.card}>
        <View style={techStyles.cardHeader}>
          <Text style={techStyles.emoji}>{technique.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={techStyles.title}>{technique.title}</Text>
            <Text style={techStyles.short}>{technique.short}</Text>
          </View>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={colors.textDim}
          />
        </View>

        <Animated.View style={[techStyles.detailWrap, expandStyle]}>
          <Text style={techStyles.detail}>{technique.detail}</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const techStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  emoji: {
    fontSize: 28,
  },
  title: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.white,
    fontFamily: 'Inter_600SemiBold',
  },
  short: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
  detailWrap: {
    overflow: 'hidden',
  },
  detail: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 22,
    fontFamily: 'Inter_400Regular',
    paddingLeft: 44,
  },
});

// ── Main SOS Screen ──

interface SOSScreenProps {
  onClose: () => void;
  onOpenChat: () => void;
}

export default function SOSScreen({ onClose, onOpenChat }: SOSScreenProps) {
  const [timeLeft, setTimeLeft] = useState(TIMER_DURATION);
  const [timerDone, setTimerDone] = useState(false);

  // Haptic on mount
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  }, []);

  // Countdown
  useEffect(() => {
    if (timeLeft <= 0) {
      setTimerDone(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }
    const t = setTimeout(() => setTimeLeft(prev => prev - 1), 1000);
    return () => clearTimeout(t);
  }, [timeLeft]);

  const handleCall = () => {
    Linking.openURL('tel:88002000122');
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Close button */}
        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
          <Ionicons name="close" size={28} color={colors.textMuted} />
        </TouchableOpacity>

        {/* Warning icon */}
        <Animated.View entering={FadeIn.duration(600)} style={styles.warningIcon}>
          <View style={styles.warningPulseOuter} />
          <View style={styles.warningPulseInner} />
          <Ionicons name="hand-left" size={40} color="#ef4444" />
        </Animated.View>

        {/* Title */}
        <Animated.Text entering={FadeInDown.delay(200).duration(500)} style={styles.title}>
          Стоп. Сделай паузу.
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(350).duration(500)} style={styles.subtitle}>
          Подожди и подумай, прежде чем действовать
        </Animated.Text>

        {/* Timer */}
        <Animated.View entering={FadeIn.delay(400).duration(600)} style={styles.timerWrapper}>
          <TimerCircle timeLeft={timeLeft} />
        </Animated.View>

        {/* Questions */}
        <View style={styles.questionsBlock}>
          {QUESTIONS.map((q, i) => (
            <Animated.View
              key={i}
              entering={FadeInDown.delay(600 + i * 800).duration(600)}
              style={styles.questionRow}
            >
              <View style={styles.questionDot} />
              <Text style={styles.questionText}>{q}</Text>
            </Animated.View>
          ))}
        </View>

        {/* Action buttons after timer */}
        {timerDone && (
          <Animated.View entering={FadeInDown.duration(500)} style={styles.actionsBlock}>
            <TouchableOpacity
              style={styles.btnGreen}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onClose();
              }}
            >
              <Ionicons name="checkmark-circle" size={22} color={colors.bg} />
              <Text style={styles.btnGreenText}>Мне лучше, закрыть</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btnBlue}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onOpenChat();
              }}
            >
              <Ionicons name="chatbubble-ellipses" size={20} color={colors.white} />
              <Text style={styles.btnBlueText}>Написать в чат поддержки</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.btnGray} onPress={handleCall}>
              <Ionicons name="call" size={20} color={colors.textMuted} />
              <Text style={styles.btnGrayText}>Позвонить на горячую линию</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Techniques */}
        <View style={styles.techniquesSection}>
          <Animated.Text
            entering={FadeInDown.delay(700).duration(400)}
            style={styles.techniquesTitle}
          >
            Техники быстрой помощи
          </Animated.Text>
          {TECHNIQUES.map((tech, i) => (
            <TechniqueCard key={tech.id} technique={tech} index={i} />
          ))}
        </View>

        {/* Bottom SOS */}
        <Animated.View entering={FadeInDown.delay(1500).duration(400)} style={styles.bottomSOS}>
          <Ionicons name="call" size={18} color="#ef4444" />
          <Text style={styles.bottomSOSText}>
            Горячая линия: 8-800-2000-122 (бесплатно, 24/7)
          </Text>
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
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 60,
    alignItems: 'center',
  },

  // Close
  closeBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: 0,
    padding: spacing.sm,
    zIndex: 10,
  },

  // Warning icon
  warningIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#ef444420',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
  },
  warningPulseOuter: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    borderColor: '#ef444415',
  },
  warningPulseInner: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 1,
    borderColor: '#ef444425',
  },

  // Title
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.white,
    textAlign: 'center',
    fontFamily: 'Inter_700Bold',
  },
  subtitle: {
    fontSize: fontSize.md,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
    fontFamily: 'Inter_400Regular',
  },

  // Timer
  timerWrapper: {
    marginBottom: spacing.xl,
  },

  // Questions
  questionsBlock: {
    width: '100%',
    marginBottom: spacing.xl,
    gap: spacing.md,
  },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
  },
  questionDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
  },
  questionText: {
    fontSize: fontSize.lg,
    fontWeight: '500',
    color: colors.text,
    flex: 1,
    fontFamily: 'Inter_500Medium',
  },

  // Actions
  actionsBlock: {
    width: '100%',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  btnGreen: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: borderRadius.md,
  },
  btnGreenText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.bg,
    fontFamily: 'Inter_600SemiBold',
  },
  btnBlue: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: '#3b82f6',
    paddingVertical: 16,
    borderRadius: borderRadius.md,
  },
  btnBlueText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.white,
    fontFamily: 'Inter_600SemiBold',
  },
  btnGray: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 16,
    borderRadius: borderRadius.md,
  },
  btnGrayText: {
    fontSize: fontSize.md,
    color: colors.textMuted,
    fontFamily: 'Inter_500Medium',
  },

  // Techniques
  techniquesSection: {
    width: '100%',
    marginBottom: spacing.lg,
  },
  techniquesTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.white,
    marginBottom: spacing.md,
    fontFamily: 'Inter_600SemiBold',
  },

  // Bottom SOS
  bottomSOS: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: '#ef444410',
    borderWidth: 1,
    borderColor: '#ef444425',
    borderRadius: borderRadius.md,
    width: '100%',
  },
  bottomSOSText: {
    fontSize: fontSize.sm,
    color: '#ef4444',
    fontFamily: 'Inter_500Medium',
  },
});
