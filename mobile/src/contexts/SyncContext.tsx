import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { API_BASE_URL } from '../constants/api';
import { useAuth } from './AuthContext';
import {
  getPendingSyncItems,
  getPendingSyncCount,
  removeSyncItem,
  markSyncItemFailed,
  setLastSyncTime,
  getLastSyncTime,
  cacheDiaryEntries,
  cacheDashboard,
} from '../services/OfflineDatabase';

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'pending';

interface SyncContextValue {
  isOnline: boolean;
  syncStatus: SyncStatus;
  pendingCount: number;
  lastSyncTime: string | null;
  triggerSync: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue>({
  isOnline: true,
  syncStatus: 'synced',
  pendingCount: 0,
  lastSyncTime: null,
  triggerSync: async () => {},
});

export function useSyncStatus() {
  return useContext(SyncContext);
}

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [isOnline, setIsOnline] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncTime, setLastSync] = useState<string | null>(null);
  const syncingRef = useRef(false);
  const wasOfflineRef = useRef(false);

  // ── Load initial state ──
  useEffect(() => {
    getLastSyncTime().then(setLastSync);
    getPendingSyncCount().then(setPendingCount);
  }, []);

  // ── Monitor connectivity ──
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      const online = state.isConnected === true && state.isInternetReachable !== false;
      setIsOnline(online);

      if (!online) {
        wasOfflineRef.current = true;
        setSyncStatus('offline');
      } else if (wasOfflineRef.current) {
        // Just came back online — trigger sync
        wasOfflineRef.current = false;
        processQueue();
      }
    });

    return () => unsubscribe();
  }, [token]);

  // ── Process sync queue ──
  const processQueue = useCallback(async () => {
    if (syncingRef.current || !token) return;
    syncingRef.current = true;

    const items = await getPendingSyncItems();
    if (items.length === 0) {
      syncingRef.current = false;
      setSyncStatus('synced');
      setPendingCount(0);
      return;
    }

    setSyncStatus('syncing');

    for (const item of items) {
      try {
        const url = `${API_BASE_URL}${item.endpoint}`;
        const options: RequestInit = {
          method: item.method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        };

        if (item.method !== 'GET' && item.method !== 'DELETE') {
          options.body = JSON.stringify(item.payload);
        }

        const res = await fetch(url, options);

        if (res.ok) {
          await removeSyncItem(item.id);
        } else if (res.status >= 400 && res.status < 500) {
          // Client error — remove item, won't succeed on retry
          await removeSyncItem(item.id);
        } else {
          // Server error — mark failed, will retry later
          await markSyncItemFailed(item.id, `HTTP ${res.status}`);
        }
      } catch (e: any) {
        await markSyncItemFailed(item.id, e.message || 'Network error');
      }
    }

    // Refresh data from server after sync
    await refreshServerData();

    const remaining = await getPendingSyncCount();
    setPendingCount(remaining);
    setSyncStatus(remaining > 0 ? 'pending' : 'synced');
    await setLastSyncTime();
    setLastSync(new Date().toISOString());
    syncingRef.current = false;
  }, [token]);

  // ── Refresh cached data from server ──
  const refreshServerData = useCallback(async () => {
    if (!token) return;

    try {
      // Fetch dashboard
      const dashRes = await fetch(`${API_BASE_URL}/api/mobile/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (dashRes.ok) {
        const dashData = await dashRes.json();
        await cacheDashboard(dashData);
      }

      // Fetch diary
      const diaryRes = await fetch(`${API_BASE_URL}/api/mobile/diary?limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (diaryRes.ok) {
        const diaryData = await diaryRes.json();
        if (diaryData.entries) {
          await cacheDiaryEntries(diaryData.entries);
        }
      }
    } catch {
      // Silently fail — cache stays as is
    }
  }, [token]);

  // ── Periodic sync check ──
  useEffect(() => {
    if (!token) return;

    // Check and sync every 2 minutes
    const interval = setInterval(async () => {
      const count = await getPendingSyncCount();
      setPendingCount(count);

      if (count > 0 && isOnline) {
        processQueue();
      }
    }, 120_000);

    // Initial sync
    if (isOnline) {
      processQueue();
    }

    return () => clearInterval(interval);
  }, [token, isOnline, processQueue]);

  const triggerSync = useCallback(async () => {
    if (!isOnline) return;
    await processQueue();
  }, [isOnline, processQueue]);

  return (
    <SyncContext.Provider
      value={{
        isOnline,
        syncStatus,
        pendingCount,
        lastSyncTime,
        triggerSync,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}
