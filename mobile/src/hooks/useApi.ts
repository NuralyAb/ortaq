import { useQuery, useMutation, useQueryClient, QueryClient } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE_URL } from '../constants/api';
import {
  cacheDashboard,
  getCachedDashboard,
  cacheDiaryEntries,
  getCachedDiaryEntries,
  deleteCachedDiaryEntry,
  addToSyncQueue,
  CachedDiaryEntry,
} from '../services/OfflineDatabase';

// ── Query Client with offline-friendly defaults ──

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000, // 2 minutes
      retry: (failureCount, error: any) => {
        // Don't retry on 4xx errors
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < 3;
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30000),
    },
  },
});

// ── Helper to make API calls ──

async function apiFetch<T>(
  endpoint: string,
  token: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options?.headers || {}),
    },
  });

  if (!res.ok) {
    const err: any = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  return res.json();
}

// ══════════════════════════════════════════
// Dashboard Hook
// ══════════════════════════════════════════

export function useDashboard() {
  const { token } = useAuth();

  return useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      if (!token) throw new Error('No token');

      const netState = await NetInfo.fetch();
      const isOnline = netState.isConnected && netState.isInternetReachable !== false;

      if (isOnline) {
        try {
          const data = await apiFetch<any>('/api/mobile/dashboard', token);
          // Cache for offline use
          await cacheDashboard(data);
          return { data, fromCache: false, updatedAt: new Date().toISOString() };
        } catch (e) {
          // Fall through to cache
        }
      }

      // Return cached data
      const cached = await getCachedDashboard();
      if (cached) {
        return { data: cached.data, fromCache: true, updatedAt: cached.updatedAt };
      }

      throw new Error('No data available');
    },
    enabled: !!token,
    staleTime: 60_000,
  });
}

// ══════════════════════════════════════════
// Diary Hooks
// ══════════════════════════════════════════

export function useDiaryEntries(filter?: string) {
  const { token } = useAuth();

  return useQuery({
    queryKey: ['diary', filter],
    queryFn: async () => {
      if (!token) throw new Error('No token');

      const netState = await NetInfo.fetch();
      const isOnline = netState.isConnected && netState.isInternetReachable !== false;

      if (isOnline) {
        try {
          let url = '/api/mobile/diary?limit=50';
          if (filter === 'episode') url += '&type=episode';
          if (filter === 'positive') url += '&type=positive';
          if (filter === 'week') {
            const d = new Date();
            d.setDate(d.getDate() - 7);
            url += `&from=${d.toISOString().slice(0, 10)}`;
          }
          if (filter === 'month') {
            const d = new Date();
            d.setDate(d.getDate() - 30);
            url += `&from=${d.toISOString().slice(0, 10)}`;
          }

          const data = await apiFetch<{ entries: CachedDiaryEntry[] }>(url, token);
          // Cache entries
          if (data.entries?.length > 0) {
            await cacheDiaryEntries(data.entries);
          }
          return { entries: data.entries || [], fromCache: false };
        } catch {
          // Fall through to cache
        }
      }

      // Return cached entries
      const cached = await getCachedDiaryEntries(
        filter === 'all' ? undefined : filter,
        50
      );
      return { entries: cached, fromCache: true };
    },
    enabled: !!token,
  });
}

export function useCreateDiaryEntry() {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (entry: any) => {
      if (!token) throw new Error('No token');

      const netState = await NetInfo.fetch();
      const isOnline = netState.isConnected && netState.isInternetReachable !== false;

      if (isOnline) {
        try {
          const data = await apiFetch<{ ok: boolean; ids: string[] }>(
            '/api/mobile/diary',
            token,
            { method: 'POST', body: JSON.stringify(entry) }
          );

          // Also cache locally
          if (data.ids?.[0]) {
            await cacheDiaryEntries([{ ...entry, id: data.ids[0], created_at: new Date().toISOString() }]);
          }

          return { synced: true, data };
        } catch {
          // Fall through to offline queue
        }
      }

      // Save to offline queue
      const localId = `local_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      await cacheDiaryEntries([{ ...entry, id: localId, created_at: new Date().toISOString() }]);
      await addToSyncQueue('create_diary', '/api/mobile/diary', 'POST', entry);

      return { synced: false, localId };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['diary'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteDiaryEntry() {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      if (!token) throw new Error('No token');

      // Always delete locally first
      await deleteCachedDiaryEntry(id);

      // If it's a local entry that was never synced, no server call needed
      if (id.startsWith('local_')) return { synced: true };

      const netState = await NetInfo.fetch();
      const isOnline = netState.isConnected && netState.isInternetReachable !== false;

      if (isOnline) {
        try {
          await apiFetch(`/api/mobile/diary?id=${id}`, token, { method: 'DELETE' });
          return { synced: true };
        } catch {
          // Queue for later
        }
      }

      await addToSyncQueue('delete_diary', `/api/mobile/diary?id=${id}`, 'DELETE', { id });
      return { synced: false };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['diary'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
