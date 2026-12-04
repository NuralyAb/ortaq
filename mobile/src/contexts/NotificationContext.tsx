import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Platform, Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../constants/api';

// ── Configure notification handler ──

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// ── Types ──

export interface NotificationSettings {
  morningCheckin: boolean;
  weeklyReview: boolean;
  riskAlerts: boolean;
  achievements: boolean;
  streakReminder: boolean;
  morningHour: number;
  morningMinute: number;
}

const DEFAULT_SETTINGS: NotificationSettings = {
  morningCheckin: true,
  weeklyReview: true,
  riskAlerts: true,
  achievements: true,
  streakReminder: true,
  morningHour: 9,
  morningMinute: 0,
};

interface NotificationContextType {
  expoPushToken: string | null;
  permissionGranted: boolean | null;
  settings: NotificationSettings;
  requestPermission: () => Promise<boolean>;
  updateSettings: (partial: Partial<NotificationSettings>) => Promise<void>;
  scheduleLocalNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType>({} as NotificationContextType);

export function useNotifications() {
  return useContext(NotificationContext);
}

// ── Provider ──

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { token: authToken, user } = useAuth();
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS);
  const notificationListener = useRef<Notifications.EventSubscription>(null);
  const responseListener = useRef<Notifications.EventSubscription>(null);

  // Load saved settings
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem('notification_settings');
        if (saved) {
          setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(saved) });
        }
      } catch {}
    })();
  }, []);

  // Check permission status on mount
  useEffect(() => {
    (async () => {
      const { status } = await Notifications.getPermissionsAsync();
      setPermissionGranted(status === 'granted');
      if (status === 'granted') {
        await registerForPushNotifications();
      }
    })();
  }, []);

  // Set up notification listeners
  useEffect(() => {
    notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
      // Handle foreground notification
    });

    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      // Navigate based on notification data
      // This will be handled by the navigation container
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  // Register push token with server when auth token changes
  useEffect(() => {
    if (expoPushToken && authToken) {
      registerTokenOnServer(expoPushToken, authToken);
    }
  }, [expoPushToken, authToken]);

  // Re-schedule local notifications when settings change
  useEffect(() => {
    if (permissionGranted) {
      scheduleLocalNotifications();
    }
  }, [settings, permissionGranted]);

  // ── Register for push ──

  async function registerForPushNotifications() {
    if (!Device.isDevice) {
      // Emulator — generate a fake token for testing
      setExpoPushToken('ExponentPushToken[simulator]');
      return;
    }

    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId,
      });
      setExpoPushToken(tokenData.data);

      if (Platform.OS === 'android') {
        Notifications.setNotificationChannelAsync('default', {
          name: 'default',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#22c55e',
        });
      }
    } catch (e) {
      console.error('Push token error:', e);
    }
  }

  // ── Register token on server ──

  async function registerTokenOnServer(pushToken: string, authTok: string) {
    try {
      await fetch(`${API_BASE_URL}/api/mobile/push-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authTok}`,
        },
        body: JSON.stringify({
          token: pushToken,
          platform: Platform.OS,
        }),
      });
    } catch {
      // Silent fail
    }
  }

  // ── Request permission ──

  const requestPermission = useCallback(async (): Promise<boolean> => {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();

    if (existingStatus === 'granted') {
      setPermissionGranted(true);
      await registerForPushNotifications();
      return true;
    }

    const { status } = await Notifications.requestPermissionsAsync();
    const granted = status === 'granted';
    setPermissionGranted(granted);

    if (granted) {
      await registerForPushNotifications();
    }

    return granted;
  }, []);

  // ── Update settings ──

  const updateSettings = useCallback(async (partial: Partial<NotificationSettings>) => {
    const updated = { ...settings, ...partial };
    setSettings(updated);
    await AsyncStorage.setItem('notification_settings', JSON.stringify(updated));
  }, [settings]);

  // ── Schedule local notifications ──

  const scheduleLocalNotifications = useCallback(async () => {
    // Cancel all existing scheduled notifications
    await Notifications.cancelAllScheduledNotificationsAsync();

    if (!permissionGranted) return;

    // Morning check-in
    if (settings.morningCheckin) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Доброе утро! ☀️',
          body: 'Как ты сегодня? Сделай запись в дневнике.',
          data: { screen: 'Diary' },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: settings.morningHour,
          minute: settings.morningMinute,
        },
      });
    }

    // Weekly review — Sunday at 21:00
    if (settings.weeklyReview) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Итоги недели 📊',
          body: 'Как прошла неделя? Посмотри свою аналитику.',
          data: { screen: 'Analytics' },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: 1, // Sunday
          hour: 21,
          minute: 0,
        },
      });
    }

    // Streak reminder — daily at 20:00 (server will filter who gets it)
    if (settings.streakReminder) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Не забудь зайти! 🔥',
          body: 'Твой стрик под угрозой. Сделай запись, чтобы сохранить серию.',
          data: { screen: 'Diary' },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 20,
          minute: 0,
        },
      });
    }
  }, [settings, permissionGranted]);

  return (
    <NotificationContext.Provider
      value={{
        expoPushToken,
        permissionGranted,
        settings,
        requestPermission,
        updateSettings,
        scheduleLocalNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
