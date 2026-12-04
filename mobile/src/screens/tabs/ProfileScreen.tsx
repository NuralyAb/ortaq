import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Switch,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, fontSize, borderRadius } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useNotifications, NotificationSettings } from '../../contexts/NotificationContext';
import AppMonitorSettings from '../../components/AppMonitorSettings';

// ── Time Picker (simple hour selector) ──

function TimePicker({
  hour,
  minute,
  onChange,
}: {
  hour: number;
  minute: number;
  onChange: (h: number, m: number) => void;
}) {
  const adjustHour = (delta: number) => {
    const newH = (hour + delta + 24) % 24;
    onChange(newH, minute);
  };

  const adjustMinute = (delta: number) => {
    let newM = minute + delta;
    let newH = hour;
    if (newM >= 60) { newM = 0; newH = (newH + 1) % 24; }
    if (newM < 0) { newM = 45; newH = (newH - 1 + 24) % 24; }
    onChange(newH, newM);
  };

  const pad = (n: number) => n.toString().padStart(2, '0');

  return (
    <View style={tpStyles.container}>
      <View style={tpStyles.col}>
        <TouchableOpacity onPress={() => adjustHour(1)} style={tpStyles.arrow}>
          <Ionicons name="chevron-up" size={18} color={colors.textMuted} />
        </TouchableOpacity>
        <Text style={tpStyles.value}>{pad(hour)}</Text>
        <TouchableOpacity onPress={() => adjustHour(-1)} style={tpStyles.arrow}>
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
      <Text style={tpStyles.colon}>:</Text>
      <View style={tpStyles.col}>
        <TouchableOpacity onPress={() => adjustMinute(15)} style={tpStyles.arrow}>
          <Ionicons name="chevron-up" size={18} color={colors.textMuted} />
        </TouchableOpacity>
        <Text style={tpStyles.value}>{pad(minute)}</Text>
        <TouchableOpacity onPress={() => adjustMinute(-15)} style={tpStyles.arrow}>
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const tpStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  col: {
    alignItems: 'center',
  },
  arrow: {
    padding: 4,
  },
  value: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.white,
    fontFamily: 'Inter_700Bold',
    width: 36,
    textAlign: 'center',
  },
  colon: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textDim,
    fontFamily: 'Inter_700Bold',
  },
});

// ── Notification Toggle Row ──

function NotifToggle({
  icon,
  iconColor,
  title,
  description,
  value,
  onValueChange,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconColor: string;
  title: string;
  description: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View style={toggleStyles.row}>
      <View style={[toggleStyles.iconWrap, { backgroundColor: iconColor + '15' }]}>
        <Ionicons name={icon} size={18} color={iconColor} />
      </View>
      <View style={toggleStyles.textWrap}>
        <Text style={toggleStyles.title}>{title}</Text>
        <Text style={toggleStyles.desc}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.bgLighter, true: colors.accent + '50' }}
        thumbColor={value ? colors.accent : colors.textDim}
      />
    </View>
  );
}

const toggleStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: fontSize.md,
    color: colors.text,
    fontFamily: 'Inter_500Medium',
  },
  desc: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
});

// ── Main Screen ──

export default function ProfileScreen() {
  const navigation = useNavigation<any>();
  const { user, logout } = useAuth();
  const {
    permissionGranted,
    settings,
    updateSettings,
    requestPermission,
  } = useNotifications();
  const [showNotifSettings, setShowNotifSettings] = useState(false);

  const handleLogout = () => {
    Alert.alert('Выход', 'Вы уверены, что хотите выйти?', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: logout },
    ]);
  };

  const handleToggle = (key: keyof NotificationSettings, value: boolean) => {
    if (!permissionGranted) {
      requestPermission().then((granted) => {
        if (granted) updateSettings({ [key]: value });
      });
      return;
    }
    updateSettings({ [key]: value });
  };

  const menuItems = [
    { icon: 'person-outline' as const, label: 'Редактировать профиль', color: colors.accent },
    { icon: 'shield-checkmark-outline' as const, label: 'Тест PGSI', color: '#3b82f6' },
    { icon: 'analytics-outline' as const, label: 'Аналитика', color: '#a855f7' },
    {
      icon: 'notifications-outline' as const,
      label: 'Уведомления',
      color: '#f97316',
      onPress: () => setShowNotifSettings(!showNotifSettings),
      chevron: showNotifSettings ? 'chevron-up' as const : 'chevron-down' as const,
    },
    {
      icon: 'shield-outline' as const,
      label: 'VPN-защита',
      color: '#8b5cf6',
      onPress: () => navigation.navigate('VpnProtection'),
    },
    { icon: 'extension-puzzle-outline' as const, label: 'Расширение Chrome', color: '#06b6d4' },
    { icon: 'help-circle-outline' as const, label: 'Помощь', color: colors.textMuted },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Профиль</Text>

        {/* User card */}
        <View style={styles.userCard}>
          <View style={styles.avatarLarge}>
            <Ionicons name="person" size={32} color={colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{user?.name || 'Пользователь'}</Text>
            <Text style={styles.userEmail}>{user?.email}</Text>
          </View>
        </View>

        {/* Menu */}
        <View style={styles.menu}>
          {menuItems.map((item, i) => (
            <React.Fragment key={i}>
              <TouchableOpacity style={styles.menuItem} onPress={item.onPress}>
                <View style={[styles.menuIcon, { backgroundColor: item.color + '15' }]}>
                  <Ionicons name={item.icon} size={20} color={item.color} />
                </View>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Ionicons
                  name={item.chevron || 'chevron-forward'}
                  size={18}
                  color={colors.textDim}
                />
              </TouchableOpacity>

              {/* Notification settings panel */}
              {item.icon === 'notifications-outline' && showNotifSettings && (
                <View style={styles.notifPanel}>
                  {!permissionGranted && (
                    <TouchableOpacity style={styles.enableNotifBtn} onPress={requestPermission}>
                      <Ionicons name="notifications" size={18} color={colors.bg} />
                      <Text style={styles.enableNotifText}>Включить уведомления</Text>
                    </TouchableOpacity>
                  )}

                  <NotifToggle
                    icon="sunny-outline"
                    iconColor="#f97316"
                    title="Утренний check-in"
                    description="Напоминание вести дневник"
                    value={settings.morningCheckin}
                    onValueChange={(v) => handleToggle('morningCheckin', v)}
                  />

                  {settings.morningCheckin && (
                    <View style={styles.timePickerRow}>
                      <Text style={styles.timePickerLabel}>Время утреннего уведомления</Text>
                      <TimePicker
                        hour={settings.morningHour}
                        minute={settings.morningMinute}
                        onChange={(h, m) => updateSettings({ morningHour: h, morningMinute: m })}
                      />
                    </View>
                  )}

                  <NotifToggle
                    icon="analytics-outline"
                    iconColor="#3b82f6"
                    title="Еженедельный обзор"
                    description="Воскресенье в 21:00"
                    value={settings.weeklyReview}
                    onValueChange={(v) => handleToggle('weeklyReview', v)}
                  />

                  <NotifToggle
                    icon="shield-checkmark-outline"
                    iconColor="#ef4444"
                    title="Уведомления о риске"
                    description="Когда AI обнаружит высокий риск"
                    value={settings.riskAlerts}
                    onValueChange={(v) => handleToggle('riskAlerts', v)}
                  />

                  <NotifToggle
                    icon="trophy-outline"
                    iconColor="#eab308"
                    title="Достижения"
                    description="Новые достижения и стрики"
                    value={settings.achievements}
                    onValueChange={(v) => handleToggle('achievements', v)}
                  />

                  <NotifToggle
                    icon="flame-outline"
                    iconColor="#f97316"
                    title="Напоминание о стрике"
                    description="Если не заходишь 2 дня"
                    value={settings.streakReminder}
                    onValueChange={(v) => handleToggle('streakReminder', v)}
                  />
                </View>
              )}
            </React.Fragment>
          ))}
        </View>

        {/* App monitoring (Android only) */}
        <AppMonitorSettings />

        {/* Logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color="#ef4444" />
          <Text style={styles.logoutText}>Выйти из аккаунта</Text>
        </TouchableOpacity>

        <Text style={styles.version}>SafeBet AI Mobile v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: 100,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.white,
    marginBottom: spacing.lg,
    fontFamily: 'Inter_700Bold',
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  avatarLarge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accent + '15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userName: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.white,
    fontFamily: 'Inter_600SemiBold',
  },
  userEmail: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
  menu: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    marginBottom: spacing.lg,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuLabel: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.text,
    fontFamily: 'Inter_500Medium',
  },
  notifPanel: {
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  enableNotifBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent,
    margin: spacing.md,
    paddingVertical: 12,
    borderRadius: borderRadius.md,
  },
  enableNotifText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.bg,
    fontFamily: 'Inter_600SemiBold',
  },
  timePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  timePickerLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontFamily: 'Inter_400Regular',
    flex: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: '#ef444430',
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
  },
  logoutText: {
    fontSize: fontSize.md,
    color: '#ef4444',
    fontFamily: 'Inter_500Medium',
  },
  version: {
    textAlign: 'center',
    fontSize: fontSize.xs,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },
});
