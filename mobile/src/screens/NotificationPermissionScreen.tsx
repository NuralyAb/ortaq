import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';
import { useNotifications } from '../contexts/NotificationContext';

interface Props {
  onDone: () => void;
}

const REASONS = [
  { icon: 'sunny-outline' as const, text: 'Утренний check-in и напоминание вести дневник' },
  { icon: 'flame-outline' as const, text: 'Напоминания о стрике, чтобы не потерять серию' },
  { icon: 'trophy-outline' as const, text: 'Уведомления о новых достижениях' },
  { icon: 'shield-checkmark-outline' as const, text: 'Предупреждения при высоком уровне риска' },
];

export default function NotificationPermissionScreen({ onDone }: Props) {
  const { requestPermission } = useNotifications();

  const handleAllow = async () => {
    await requestPermission();
    onDone();
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Icon */}
        <Animated.View entering={FadeInDown.delay(100).duration(400)} style={styles.iconWrap}>
          <View style={styles.bellCircle}>
            <Ionicons name="notifications" size={44} color={colors.accent} />
          </View>
          <View style={styles.ring1} />
          <View style={styles.ring2} />
        </Animated.View>

        {/* Title */}
        <Animated.Text entering={FadeInDown.delay(200).duration(400)} style={styles.title}>
          Включить уведомления?
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(300).duration(400)} style={styles.subtitle}>
          Мы не будем спамить. Уведомления помогут тебе на пути к свободной жизни:
        </Animated.Text>

        {/* Reasons */}
        <View style={styles.reasons}>
          {REASONS.map((r, i) => (
            <Animated.View
              key={i}
              entering={FadeInDown.delay(400 + i * 100).duration(400)}
              style={styles.reasonRow}
            >
              <View style={styles.reasonIcon}>
                <Ionicons name={r.icon} size={20} color={colors.accent} />
              </View>
              <Text style={styles.reasonText}>{r.text}</Text>
            </Animated.View>
          ))}
        </View>

        {/* Buttons */}
        <Animated.View entering={FadeInDown.delay(800).duration(400)} style={styles.buttons}>
          <TouchableOpacity style={styles.btnAllow} onPress={handleAllow}>
            <Ionicons name="notifications" size={20} color={colors.bg} />
            <Text style={styles.btnAllowText}>Включить уведомления</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.btnSkip} onPress={onDone}>
            <Text style={styles.btnSkipText}>Позже</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  iconWrap: {
    width: 140,
    height: 140,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  bellCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.accent + '15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ring1: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1.5,
    borderColor: colors.accent + '25',
  },
  ring2: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 1,
    borderColor: colors.accent + '10',
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.white,
    textAlign: 'center',
    marginBottom: spacing.sm,
    fontFamily: 'Inter_700Bold',
  },
  subtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.xl,
    fontFamily: 'Inter_400Regular',
  },
  reasons: {
    width: '100%',
    gap: spacing.md,
    marginBottom: spacing.xxl,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  reasonIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.accent + '10',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reasonText: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
  },
  buttons: {
    width: '100%',
    gap: spacing.sm,
  },
  btnAllow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: borderRadius.md,
  },
  btnAllowText: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.bg,
    fontFamily: 'Inter_600SemiBold',
  },
  btnSkip: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnSkipText: {
    fontSize: fontSize.md,
    color: colors.textMuted,
    fontFamily: 'Inter_500Medium',
  },
});
