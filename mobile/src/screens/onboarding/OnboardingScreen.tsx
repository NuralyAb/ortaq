import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  FlatList,
  TouchableOpacity,
  ViewToken,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withDelay,
  FadeInDown,
  FadeInUp,
  SlideInRight,
} from 'react-native-reanimated';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { AuthStackParamList } from '../../navigation/AppNavigator';

const { width, height } = Dimensions.get('window');

// ── Slide data ──

interface Slide {
  id: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconBg: string;
  title: string;
  subtitle: string;
  isLast?: boolean;
}

const slides: Slide[] = [
  {
    id: '1',
    icon: 'heart',
    iconBg: '#ef444420',
    title: 'Ты не один',
    subtitle:
      'Платформа, которая помогает справиться с игровой зависимостью без осуждения',
  },
  {
    id: '2',
    icon: 'analytics',
    iconBg: '#3b82f620',
    title: 'Пойми себя',
    subtitle:
      'Веди дневник, отслеживай триггеры и настроение. AI-аналитика покажет паттерны и поможет их преодолеть',
  },
  {
    id: '3',
    icon: 'rocket',
    iconBg: '#22c55e20',
    title: 'Сделай первый шаг',
    subtitle:
      'Присоединяйся к сообществу людей, которые уже на пути к свободной жизни',
    isLast: true,
  },
];

// ── Animated Illustration ──

function SlideIllustration({ icon, iconBg, isActive }: { icon: Slide['icon']; iconBg: string; isActive: boolean }) {
  const scale = useSharedValue(0.8);
  const opacity = useSharedValue(0);

  React.useEffect(() => {
    if (isActive) {
      scale.value = withSpring(1, { damping: 12 });
      opacity.value = withTiming(1, { duration: 400 });
    } else {
      scale.value = withTiming(0.8, { duration: 200 });
      opacity.value = withTiming(0, { duration: 200 });
    }
  }, [isActive]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  // Animated rings
  const ring1 = useSharedValue(0.6);
  const ring2 = useSharedValue(0.4);

  React.useEffect(() => {
    if (isActive) {
      ring1.value = withDelay(200, withSpring(1, { damping: 8 }));
      ring2.value = withDelay(400, withSpring(1, { damping: 8 }));
    }
  }, [isActive]);

  const ring1Style = useAnimatedStyle(() => ({
    transform: [{ scale: ring1.value }],
    opacity: ring1.value,
  }));

  const ring2Style = useAnimatedStyle(() => ({
    transform: [{ scale: ring2.value }],
    opacity: ring2.value,
  }));

  return (
    <View style={styles.illustrationContainer}>
      <Animated.View style={[styles.ring2, ring2Style]} />
      <Animated.View style={[styles.ring1, ring1Style]} />
      <Animated.View style={[styles.iconCircle, { backgroundColor: iconBg }, animatedStyle]}>
        <Ionicons name={icon} size={64} color={colors.accent} />
      </Animated.View>
    </View>
  );
}

// ── Dot indicator ──

function DotIndicator({ total, activeIndex }: { total: number; activeIndex: number }) {
  return (
    <View style={styles.dotsRow}>
      {Array.from({ length: total }).map((_, i) => {
        const isActive = i === activeIndex;
        return (
          <View
            key={i}
            style={[
              styles.dot,
              isActive && styles.dotActive,
            ]}
          />
        );
      })}
    </View>
  );
}

// ── Main Screen ──

export default function OnboardingScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();
  const { completeOnboarding } = useAuth();
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems.length > 0 && viewableItems[0].index != null) {
        setActiveIndex(viewableItems[0].index);
      }
    }
  ).current;

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const goNext = () => {
    if (activeIndex < slides.length - 1) {
      flatListRef.current?.scrollToIndex({ index: activeIndex + 1 });
    }
  };

  const handleRegister = async () => {
    await completeOnboarding();
    navigation.navigate('Register');
  };

  const handleLogin = async () => {
    await completeOnboarding();
    navigation.navigate('Login');
  };

  const renderSlide = ({ item, index }: { item: Slide; index: number }) => (
    <View style={styles.slide}>
      <SlideIllustration
        icon={item.icon}
        iconBg={item.iconBg}
        isActive={index === activeIndex}
      />

      <Animated.Text
        entering={FadeInUp.delay(200).duration(500)}
        style={styles.title}
      >
        {item.title}
      </Animated.Text>

      <Animated.Text
        entering={FadeInUp.delay(350).duration(500)}
        style={styles.subtitle}
      >
        {item.subtitle}
      </Animated.Text>

      {item.isLast && (
        <Animated.View entering={FadeInDown.delay(500).duration(500)} style={styles.lastSlideButtons}>
          <TouchableOpacity style={styles.btnPrimary} onPress={handleRegister}>
            <Text style={styles.btnPrimaryText}>Зарегистрироваться</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.btnSecondary} onPress={handleLogin}>
            <Text style={styles.btnSecondaryText}>Уже есть аккаунт</Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Skip button */}
      {activeIndex < slides.length - 1 && (
        <TouchableOpacity style={styles.skipBtn} onPress={handleLogin}>
          <Text style={styles.skipText}>Пропустить</Text>
        </TouchableOpacity>
      )}

      <FlatList
        ref={flatListRef}
        data={slides}
        renderItem={renderSlide}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        bounces={false}
      />

      {/* Bottom section */}
      <View style={styles.bottomSection}>
        <DotIndicator total={slides.length} activeIndex={activeIndex} />

        {activeIndex < slides.length - 1 && (
          <TouchableOpacity style={styles.nextBtn} onPress={goNext}>
            <Ionicons name="arrow-forward" size={24} color={colors.bg} />
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

// ── Styles ──

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  skipBtn: {
    position: 'absolute',
    top: 60,
    right: 20,
    zIndex: 10,
    padding: 8,
  },
  skipText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  slide: {
    width,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  illustrationContainer: {
    width: 200,
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  iconCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ring1: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1.5,
    borderColor: colors.accent + '30',
  },
  ring2: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 1,
    borderColor: colors.accent + '15',
  },
  title: {
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: colors.white,
    textAlign: 'center',
    marginBottom: spacing.md,
    fontFamily: 'Inter_700Bold',
  },
  subtitle: {
    fontSize: fontSize.md,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 320,
    fontFamily: 'Inter_400Regular',
  },
  lastSlideButtons: {
    marginTop: spacing.xxl,
    width: '100%',
    gap: spacing.sm,
  },
  btnPrimary: {
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  btnPrimaryText: {
    color: colors.bg,
    fontSize: fontSize.lg,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  btnSecondary: {
    paddingVertical: 16,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnSecondaryText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    fontFamily: 'Inter_500Medium',
  },
  bottomSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  dotActive: {
    backgroundColor: colors.accent,
    width: 24,
  },
  nextBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
