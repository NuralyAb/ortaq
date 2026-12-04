import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Conditionally import native module
let VpnFilter: typeof import('../../modules/vpn-filter/src/index') | null = null;
try {
  if (Platform.OS === 'android') {
    VpnFilter = require('../../modules/vpn-filter/src/index');
  }
} catch {
  // Not available
}

const STORAGE_KEY = 'vpn_filter_settings';

export interface VpnFilterSettings {
  enabled: boolean;
  mode: 'soft' | 'strict';
}

const DEFAULT_SETTINGS: VpnFilterSettings = {
  enabled: false,
  mode: 'soft',
};

// ── Settings persistence ──

export async function getVpnSettings(): Promise<VpnFilterSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_SETTINGS;
}

export async function saveVpnSettings(settings: Partial<VpnFilterSettings>): Promise<void> {
  const current = await getVpnSettings();
  const merged = { ...current, ...settings };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
}

// ── VPN control ──

/** VPN works only in development/build; not available in Expo Go */
export function isVpnAvailable(): boolean {
  return Boolean(VpnFilter?.isAvailable());
}

export async function startVpnFilter(): Promise<boolean> {
  if (!VpnFilter || !VpnFilter.isAvailable()) return false;

  const started = await VpnFilter.startVpn();
  if (started) {
    await saveVpnSettings({ enabled: true });
  }
  return started;
}

export async function stopVpnFilter(): Promise<boolean> {
  if (!VpnFilter) return false;

  const stopped = VpnFilter.stopVpn();
  if (stopped) {
    await saveVpnSettings({ enabled: false });
  }
  return stopped;
}

export async function forceStopVpnFilter(): Promise<boolean> {
  if (!VpnFilter) return false;

  const stopped = VpnFilter.forceStopVpn();
  if (stopped) {
    await saveVpnSettings({ enabled: false, mode: 'soft' });
  }
  return stopped;
}

export function isVpnRunning(): boolean {
  return VpnFilter?.isRunning() ?? false;
}

export function getBlockedToday(): number {
  return VpnFilter?.getBlockedToday() ?? 0;
}

export function getTotalBlocked(): number {
  return VpnFilter?.getTotalBlocked() ?? 0;
}

export function getRecentBlockedDomains(): string[] {
  return VpnFilter?.getRecentBlockedDomains() ?? [];
}

export function getVpnMode(): 'soft' | 'strict' {
  return (VpnFilter?.getMode() ?? 'soft') as 'soft' | 'strict';
}

export function setVpnMode(mode: 'soft' | 'strict'): void {
  VpnFilter?.setMode(mode);
  saveVpnSettings({ mode });
}

export function canDeactivateStrict(): boolean {
  return VpnFilter?.canDeactivateStrict() ?? true;
}

export function getStrictRemainingMs(): number {
  return VpnFilter?.getStrictRemainingMs() ?? 0;
}

export function getDomainCount(): number {
  return VpnFilter?.getDomainCount() ?? 0;
}

// ── Domain list update from server ──

export async function updateDomainsFromServer(apiBaseUrl: string, authToken: string): Promise<boolean> {
  if (!VpnFilter) return false;

  try {
    const res = await fetch(`${apiBaseUrl}/api/mobile/vpn-domains`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    if (!res.ok) return false;

    const data = await res.json();
    if (Array.isArray(data.domains)) {
      return VpnFilter.updateDomains(data.domains);
    }
    return false;
  } catch {
    return false;
  }
}

// ── Auto-start on app launch if was enabled ──

export async function initVpnFilter(): Promise<void> {
  if (Platform.OS !== 'android' || !VpnFilter?.isAvailable()) return;

  const settings = await getVpnSettings();
  if (settings.enabled && !VpnFilter.isRunning()) {
    try {
      await VpnFilter.startVpn();
    } catch {
      // Permission may need re-granting
    }
  }
}
