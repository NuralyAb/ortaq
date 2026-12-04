import * as Notifications from 'expo-notifications';
import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';
import * as SQLite from 'expo-sqlite';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Conditionally import native module — will fail gracefully in Expo Go
let UsageStats: typeof import('../../modules/usage-stats/src/index') | null = null;
try {
  if (Platform.OS === 'android') {
    UsageStats = require('../../modules/usage-stats/src/index');
  }
} catch {
  // Not available
}

const BACKGROUND_TASK_NAME = 'GAMBLING_APP_MONITOR';
const DB_NAME = 'app_monitor.db';

// ── SQLite Database ──

let db: SQLite.SQLiteDatabase | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    db = await SQLite.openDatabaseAsync(DB_NAME);
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS detected_apps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        package_name TEXT NOT NULL,
        app_name TEXT NOT NULL,
        detected_at TEXT NOT NULL,
        duration_ms INTEGER DEFAULT 0,
        synced INTEGER DEFAULT 0
      );
    `);
  }
  return db;
}

// ── Detection types ──

export interface DetectedApp {
  id: number;
  package_name: string;
  app_name: string;
  detected_at: string;
  duration_ms: number;
  synced: number;
}

// ── Core check function ──

export async function checkForGamblingApps(): Promise<DetectedApp[]> {
  if (!UsageStats || !UsageStats.isAvailable() || !UsageStats.hasPermission()) {
    return [];
  }

  const detected = await UsageStats.checkGamblingApps(15);
  if (detected.length === 0) return [];

  const database = await getDb();
  const newDetections: DetectedApp[] = [];

  for (const app of detected) {
    // Check if we already logged this in the last 30 minutes
    const existing = await database.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM detected_apps
       WHERE package_name = ? AND detected_at > datetime('now', '-30 minutes')`,
      [app.packageName]
    );

    if (existing && existing.count > 0) continue;

    const now = new Date().toISOString();
    const result = await database.runAsync(
      `INSERT INTO detected_apps (package_name, app_name, detected_at, duration_ms) VALUES (?, ?, ?, ?)`,
      [app.packageName, app.appName, now, app.totalTimeInForeground]
    );

    newDetections.push({
      id: result.lastInsertRowId,
      package_name: app.packageName,
      app_name: app.appName,
      detected_at: now,
      duration_ms: app.totalTimeInForeground,
      synced: 0,
    });

    // Send notification
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Мы заметили...',
        body: `Ты открывал ${app.appName}. Всё в порядке?`,
        data: { screen: 'SOS', type: 'gambling_app_detected' },
        sound: true,
      },
      trigger: null, // immediate
    });
  }

  return newDetections;
}

// ── Get logged detections ──

export async function getDetections(limit: number = 50): Promise<DetectedApp[]> {
  const database = await getDb();
  const rows = await database.getAllAsync<DetectedApp>(
    `SELECT * FROM detected_apps ORDER BY detected_at DESC LIMIT ?`,
    [limit]
  );
  return rows;
}

// ── Sync with server ──

export async function syncDetections(apiBaseUrl: string, authToken: string): Promise<void> {
  const database = await getDb();
  const unsynced = await database.getAllAsync<DetectedApp>(
    `SELECT * FROM detected_apps WHERE synced = 0 ORDER BY detected_at ASC LIMIT 50`
  );

  if (unsynced.length === 0) return;

  try {
    const res = await fetch(`${apiBaseUrl}/api/mobile/app-detections`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        detections: unsynced.map((d) => ({
          packageName: d.package_name,
          appName: d.app_name,
          detectedAt: d.detected_at,
          durationMs: d.duration_ms,
        })),
      }),
    });

    if (res.ok) {
      const ids = unsynced.map((d) => d.id).join(',');
      await database.runAsync(`UPDATE detected_apps SET synced = 1 WHERE id IN (${ids})`);
    }
  } catch {
    // Silent fail — will retry next sync
  }
}

// ── Clear old detections ──

export async function clearOldDetections(daysToKeep: number = 30): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    `DELETE FROM detected_apps WHERE detected_at < datetime('now', '-${daysToKeep} days')`
  );
}

// ── Monitoring enable/disable ──

export async function isMonitoringEnabled(): Promise<boolean> {
  const val = await AsyncStorage.getItem('app_monitoring_enabled');
  return val === 'true';
}

export async function setMonitoringEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem('app_monitoring_enabled', enabled ? 'true' : 'false');
  if (enabled) {
    await registerBackgroundTask();
  } else {
    await unregisterBackgroundTask();
  }
}

// ── Background task ──

async function registerBackgroundTask() {
  try {
    await BackgroundFetch.registerTaskAsync(BACKGROUND_TASK_NAME, {
      minimumInterval: 15 * 60, // 15 minutes
      stopOnTerminate: false,
      startOnBoot: true,
    });
  } catch (e) {
    console.error('Background task registration failed:', e);
  }
}

async function unregisterBackgroundTask() {
  try {
    await BackgroundFetch.unregisterTaskAsync(BACKGROUND_TASK_NAME);
  } catch {
    // Task might not be registered
  }
}

// ── Define the background task ──

if (Platform.OS === 'android') {
  TaskManager.defineTask(BACKGROUND_TASK_NAME, async () => {
    try {
      const enabled = await isMonitoringEnabled();
      if (!enabled) return BackgroundFetch.BackgroundFetchResult.NoData;

      const detections = await checkForGamblingApps();

      // Try to sync
      const token = await AsyncStorage.getItem('auth_token');
      if (token) {
        const { API_BASE_URL } = require('../constants/api');
        await syncDetections(API_BASE_URL, token);
      }

      // Clean old data
      await clearOldDetections();

      return detections.length > 0
        ? BackgroundFetch.BackgroundFetchResult.NewData
        : BackgroundFetch.BackgroundFetchResult.NoData;
    } catch (e) {
      console.error('Background monitor error:', e);
      return BackgroundFetch.BackgroundFetchResult.Failed;
    }
  });
}

// ── Initialize monitoring on app start ──

export async function initMonitoring() {
  if (Platform.OS !== 'android') return;

  const enabled = await isMonitoringEnabled();
  if (enabled) {
    await registerBackgroundTask();
  }
}
