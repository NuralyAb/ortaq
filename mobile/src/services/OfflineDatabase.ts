import * as SQLite from 'expo-sqlite';

const DB_NAME = 'offline_cache.db';

let db: SQLite.SQLiteDatabase | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    db = await SQLite.openDatabaseAsync(DB_NAME);
    await db.execAsync(`
      -- Cached diary entries from server
      CREATE TABLE IF NOT EXISTS diary_cache (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        date TEXT NOT NULL,
        duration INTEGER,
        amount REAL DEFAULT 0,
        platform TEXT,
        mood_before TEXT,
        mood_after TEXT,
        triggers TEXT DEFAULT '[]',
        notes TEXT,
        created_at TEXT
      );

      -- Cached dashboard data
      CREATE TABLE IF NOT EXISTS dashboard_cache (
        key TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- Cached profile data
      CREATE TABLE IF NOT EXISTS profile_cache (
        user_id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- Sync queue — pending mutations (create/update/delete)
      CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        method TEXT NOT NULL DEFAULT 'POST',
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        retries INTEGER DEFAULT 0,
        last_error TEXT
      );

      -- Metadata (last sync times, etc.)
      CREATE TABLE IF NOT EXISTS sync_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }
  return db;
}

// ══════════════════════════════════════════
// Diary Cache
// ══════════════════════════════════════════

export interface CachedDiaryEntry {
  id: string;
  type: 'episode' | 'positive';
  date: string;
  duration?: number;
  amount?: number;
  platform?: string;
  mood_before?: string;
  mood_after?: string;
  triggers?: string[];
  notes?: string;
  created_at?: string;
}

export async function cacheDiaryEntries(entries: CachedDiaryEntry[]): Promise<void> {
  const database = await getDb();
  if (entries.length === 0) return;

  // Use a transaction for bulk insert
  const placeholders = entries.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(',');
  const values: any[] = [];
  for (const e of entries) {
    values.push(
      e.id,
      e.type,
      e.date,
      e.duration ?? null,
      e.amount ?? 0,
      e.platform ?? null,
      e.mood_before ?? null,
      e.mood_after ?? null,
      JSON.stringify(e.triggers ?? []),
      e.notes ?? null,
      e.created_at ?? new Date().toISOString()
    );
  }

  await database.runAsync(
    `INSERT OR REPLACE INTO diary_cache (id, type, date, duration, amount, platform, mood_before, mood_after, triggers, notes, created_at)
     VALUES ${placeholders}`,
    values
  );

  await setMeta('diary_last_sync', new Date().toISOString());
}

export async function getCachedDiaryEntries(
  filter?: string,
  limit: number = 50
): Promise<CachedDiaryEntry[]> {
  const database = await getDb();

  let sql = 'SELECT * FROM diary_cache';
  const params: any[] = [];

  if (filter === 'episode' || filter === 'positive') {
    sql += ' WHERE type = ?';
    params.push(filter);
  } else if (filter === 'week') {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    sql += ' WHERE date >= ?';
    params.push(d.toISOString());
  } else if (filter === 'month') {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    sql += ' WHERE date >= ?';
    params.push(d.toISOString());
  }

  sql += ' ORDER BY date DESC LIMIT ?';
  params.push(limit);

  const rows = await database.getAllAsync<any>(sql, params);
  return rows.map(parseRow);
}

export async function deleteCachedDiaryEntry(id: string): Promise<void> {
  const database = await getDb();
  await database.runAsync('DELETE FROM diary_cache WHERE id = ?', [id]);
}

function parseRow(row: any): CachedDiaryEntry {
  return {
    ...row,
    triggers: row.triggers ? JSON.parse(row.triggers) : [],
  };
}

// ══════════════════════════════════════════
// Dashboard Cache
// ══════════════════════════════════════════

export async function cacheDashboard(data: any): Promise<void> {
  const database = await getDb();
  const now = new Date().toISOString();
  await database.runAsync(
    'INSERT OR REPLACE INTO dashboard_cache (key, data, updated_at) VALUES (?, ?, ?)',
    ['dashboard', JSON.stringify(data), now]
  );
}

export async function getCachedDashboard(): Promise<{ data: any; updatedAt: string } | null> {
  const database = await getDb();
  const row = await database.getFirstAsync<{ data: string; updated_at: string }>(
    'SELECT data, updated_at FROM dashboard_cache WHERE key = ?',
    ['dashboard']
  );
  if (!row) return null;
  return { data: JSON.parse(row.data), updatedAt: row.updated_at };
}

// ══════════════════════════════════════════
// Profile Cache
// ══════════════════════════════════════════

export async function cacheProfile(userId: string, data: any): Promise<void> {
  const database = await getDb();
  const now = new Date().toISOString();
  await database.runAsync(
    'INSERT OR REPLACE INTO profile_cache (user_id, data, updated_at) VALUES (?, ?, ?)',
    [userId, JSON.stringify(data), now]
  );
}

export async function getCachedProfile(userId: string): Promise<{ data: any; updatedAt: string } | null> {
  const database = await getDb();
  const row = await database.getFirstAsync<{ data: string; updated_at: string }>(
    'SELECT data, updated_at FROM profile_cache WHERE user_id = ?',
    [userId]
  );
  if (!row) return null;
  return { data: JSON.parse(row.data), updatedAt: row.updated_at };
}

// ══════════════════════════════════════════
// Sync Queue
// ══════════════════════════════════════════

export interface SyncQueueItem {
  id: number;
  action: string;
  endpoint: string;
  method: string;
  payload: any;
  created_at: string;
  retries: number;
  last_error: string | null;
}

export async function addToSyncQueue(
  action: string,
  endpoint: string,
  method: string,
  payload: any
): Promise<number> {
  const database = await getDb();
  const result = await database.runAsync(
    'INSERT INTO sync_queue (action, endpoint, method, payload, created_at) VALUES (?, ?, ?, ?, ?)',
    [action, endpoint, method, JSON.stringify(payload), new Date().toISOString()]
  );
  return result.lastInsertRowId;
}

export async function getPendingSyncItems(): Promise<SyncQueueItem[]> {
  const database = await getDb();
  const rows = await database.getAllAsync<any>(
    'SELECT * FROM sync_queue WHERE retries < 5 ORDER BY created_at ASC LIMIT 50'
  );
  return rows.map((r) => ({
    ...r,
    payload: JSON.parse(r.payload),
  }));
}

export async function getPendingSyncCount(): Promise<number> {
  const database = await getDb();
  const row = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM sync_queue'
  );
  return row?.count ?? 0;
}

export async function removeSyncItem(id: number): Promise<void> {
  const database = await getDb();
  await database.runAsync('DELETE FROM sync_queue WHERE id = ?', [id]);
}

export async function markSyncItemFailed(id: number, error: string): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'UPDATE sync_queue SET retries = retries + 1, last_error = ? WHERE id = ?',
    [error, id]
  );
}

export async function clearCompletedSyncItems(): Promise<void> {
  const database = await getDb();
  await database.runAsync('DELETE FROM sync_queue WHERE retries >= 5');
}

// ══════════════════════════════════════════
// Metadata
// ══════════════════════════════════════════

export async function setMeta(key: string, value: string): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    'INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)',
    [key, value]
  );
}

export async function getMeta(key: string): Promise<string | null> {
  const database = await getDb();
  const row = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM sync_meta WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

export async function getLastSyncTime(): Promise<string | null> {
  return getMeta('last_full_sync');
}

export async function setLastSyncTime(): Promise<void> {
  await setMeta('last_full_sync', new Date().toISOString());
}
