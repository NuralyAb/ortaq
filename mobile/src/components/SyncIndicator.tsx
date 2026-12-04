import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSyncStatus, SyncStatus } from '../contexts/SyncContext';
import { colors, fontSize, spacing } from '../constants/theme';

const STATUS_CONFIG: Record<
  SyncStatus,
  {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    color: string;
    label: string;
  }
> = {
  synced: {
    icon: 'cloud-done-outline',
    color: colors.accent,
    label: 'Синхронизировано',
  },
  syncing: {
    icon: 'cloud-upload-outline',
    color: '#3b82f6',
    label: 'Синхронизация...',
  },
  offline: {
    icon: 'cloud-offline-outline',
    color: '#f97316',
    label: 'Офлайн',
  },
  pending: {
    icon: 'cloud-upload-outline',
    color: '#eab308',
    label: 'Ожидает отправки',
  },
};

export default function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const { syncStatus, pendingCount, triggerSync, lastSyncTime } = useSyncStatus();
  const config = STATUS_CONFIG[syncStatus];

  const rotation = useSharedValue(0);

  React.useEffect(() => {
    if (syncStatus === 'syncing') {
      rotation.value = withRepeat(
        withTiming(360, { duration: 2000, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      rotation.value = withTiming(0, { duration: 300 });
    }
  }, [syncStatus]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  if (compact) {
    return (
      <TouchableOpacity
        style={styles.compactWrap}
        onPress={triggerSync}
        activeOpacity={0.7}
      >
        <Animated.View style={syncStatus === 'syncing' ? animatedStyle : undefined}>
          <Ionicons name={config.icon} size={20} color={config.color} />
        </Animated.View>
        {pendingCount > 0 && syncStatus !== 'synced' && (
          <View style={[styles.badge, { backgroundColor: config.color }]}>
            <Text style={styles.badgeText}>{pendingCount}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={styles.fullWrap}
      onPress={triggerSync}
      activeOpacity={0.7}
    >
      <Animated.View style={syncStatus === 'syncing' ? animatedStyle : undefined}>
        <Ionicons name={config.icon} size={18} color={config.color} />
      </Animated.View>
      <Text style={[styles.label, { color: config.color }]}>
        {config.label}
        {pendingCount > 0 && syncStatus !== 'synced' && ` (${pendingCount})`}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  compactWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.bgCard,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.bg,
    fontFamily: 'Inter_700Bold',
  },
  fullWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    fontSize: fontSize.xs,
    fontFamily: 'Inter_500Medium',
  },
});
