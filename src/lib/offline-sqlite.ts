'use client';

import { openDB, type IDBPDatabase } from 'idb';
import initSqlJs, { type Database } from 'sql.js';
import { handleLocalErpRequest } from './local-erp-store';

let preferLocalErpEngine = false;

export function setPreferLocalErpEngine(val: boolean): void {
  preferLocalErpEngine = val;
}

const IDB_NAME = 'mcw_erp_offline_store';
const IDB_VERSION = 1;
const OPFS_FILE_NAME = 'muslim-construction-erp.sqlite';

export interface SyncQueueItem {
  id: string;
  endpoint: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  payload: Record<string, unknown>;
  idempotencyKey: string;
  entityType: string;
  createdAt: string;
  retries: number;
  lastError?: string;
  status: 'pending' | 'syncing' | 'failed';
}

export interface OfflineStatus {
  online: boolean;
  sqliteReady: boolean;
  storageBackend: 'OPFS' | 'IndexedDB' | 'Initializing';
  pendingCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
  localSnapshotSizeKB: number;
}

let sqlDb: Database | null = null;
let idbPromise: Promise<IDBPDatabase> | null = null;
let storageBackend: 'OPFS' | 'IndexedDB' | 'Initializing' = 'Initializing';
let lastSyncedAt: string | null = null;

function getIdb(): Promise<IDBPDatabase> {
  if (!idbPromise) {
    idbPromise = openDB(IDB_NAME, IDB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sync_queue')) {
          db.createObjectStore('sync_queue', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sqlite_fallback')) {
          db.createObjectStore('sqlite_fallback');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    });
  }
  return idbPromise;
}

async function readOpfsBytes(): Promise<Uint8Array | null> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && 'getDirectory' in navigator.storage) {
      const root = await navigator.storage.getDirectory();
      try {
        const handle = await root.getFileHandle(OPFS_FILE_NAME);
        const file = await handle.getFile();
        const buf = await file.arrayBuffer();
        storageBackend = 'OPFS';
        return new Uint8Array(buf);
      } catch {
        storageBackend = 'OPFS';
        return null;
      }
    }
  } catch {
    // Fallback to IndexedDB
  }
  const db = await getIdb();
  const saved = await db.get('sqlite_fallback', OPFS_FILE_NAME);
  storageBackend = 'IndexedDB';
  return saved ? new Uint8Array(saved) : null;
}

async function writeOpfsBytes(bytes: Uint8Array): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && 'getDirectory' in navigator.storage) {
      const root = await navigator.storage.getDirectory();
      const handle = await root.getFileHandle(OPFS_FILE_NAME, { create: true });
      // iOS Safari does not support createWritable on OPFS handles — fall back safely to IndexedDB
      if (typeof (handle as any).createWritable === 'function') {
        const writable = await handle.createWritable();
        await writable.write(bytes as unknown as BufferSource);
        await writable.close();
        storageBackend = 'OPFS';
        return;
      }
    }
  } catch {
    // Fallback to IndexedDB
  }
  const db = await getIdb();
  await db.put('sqlite_fallback', bytes, OPFS_FILE_NAME);
  storageBackend = 'IndexedDB';
}

export async function initOfflineSqlite(): Promise<Database> {
  if (sqlDb) return sqlDb;

  const SQL = await initSqlJs({
    locateFile: () => '/sql-wasm.wasm',
  });

  const existingBytes = await readOpfsBytes();
  sqlDb = existingBytes && existingBytes.length > 0 ? new SQL.Database(existingBytes) : new SQL.Database();

  sqlDb.run(`
    CREATE TABLE IF NOT EXISTS offline_cache (
      cache_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS local_roznamcha_drafts (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  await persistOfflineSqlite();
  const idb = await getIdb();
  lastSyncedAt = (await idb.get('meta', 'lastSyncedAt')) || null;
  return sqlDb;
}

export async function persistOfflineSqlite(): Promise<number> {
  if (!sqlDb) return 0;
  const bytes = sqlDb.export();
  await writeOpfsBytes(bytes);
  return Math.round(bytes.byteLength / 1024);
}

export async function cacheDatasetOffline(key: string, data: unknown): Promise<void> {
  try {
    const db = await initOfflineSqlite();
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO offline_cache (cache_key, payload_json, updated_at) VALUES (?, ?, ?)`
    );
    stmt.run([key, JSON.stringify(data), new Date().toISOString()]);
    stmt.free();
    await persistOfflineSqlite();
  } catch (err) {
    console.warn('Offline SQLite cache write skipped:', err);
  }
}

export async function readCachedDatasetOffline<T>(key: string): Promise<T | null> {
  try {
    const db = await initOfflineSqlite();
    const stmt = db.prepare(`SELECT payload_json FROM offline_cache WHERE cache_key = ?`);
    stmt.bind([key]);
    if (stmt.step()) {
      const row = stmt.getAsObject();
      stmt.free();
      return JSON.parse(String(row.payload_json)) as T;
    }
    stmt.free();
    return null;
  } catch {
    return null;
  }
}

export async function exportLocalSqliteFile(): Promise<Uint8Array> {
  const db = await initOfflineSqlite();
  return db.export();
}

export async function enqueueOfflineMutation(item: Omit<SyncQueueItem, 'retries' | 'status' | 'createdAt'>): Promise<void> {
  const idb = await getIdb();
  const fullItem: SyncQueueItem = {
    ...item,
    createdAt: new Date().toISOString(),
    retries: 0,
    status: 'pending',
  };
  await idb.put('sync_queue', fullItem);

  // Also mirror into local SQLite WASM for restart persistence
  try {
    const db = await initOfflineSqlite();
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO local_roznamcha_drafts (id, payload_json, synced, created_at) VALUES (?, ?, 0, ?)`
    );
    stmt.run([item.idempotencyKey, JSON.stringify(fullItem), fullItem.createdAt]);
    stmt.free();
    await persistOfflineSqlite();
  } catch {
    // Non-fatal
  }
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  const idb = await getIdb();
  const items = (await idb.getAll('sync_queue')) as SyncQueueItem[];
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function flushSyncQueue(): Promise<{ synced: number; failed: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }

  const idb = await getIdb();
  const items = await getSyncQueue();
  let synced = 0;
  let failed = 0;

  for (const item of items) {
    try {
      const res = await fetch(item.endpoint, {
        method: item.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...item.payload, idempotencyKey: item.idempotencyKey }),
      });

      if (res.ok || res.status === 409) {
        await idb.delete('sync_queue', item.id);
        synced += 1;
      } else {
        const errBody = await res.text();
        await idb.put('sync_queue', {
          ...item,
          retries: item.retries + 1,
          status: 'failed',
          lastError: errBody.slice(0, 200),
        });
        failed += 1;
      }
    } catch (err) {
      await idb.put('sync_queue', {
        ...item,
        retries: item.retries + 1,
        status: 'failed',
        lastError: err instanceof Error ? err.message : 'Network error',
      });
      failed += 1;
    }
  }

  if (synced > 0) {
    lastSyncedAt = new Date().toISOString();
    await idb.put('meta', lastSyncedAt, 'lastSyncedAt');
  }

  return { synced, failed };
}

export async function getOfflineStatus(): Promise<OfflineStatus> {
  let sizeKB = 0;
  try {
    const db = await initOfflineSqlite();
    sizeKB = Math.round(db.export().byteLength / 1024);
  } catch {
    // ignore
  }
  const queue = await getSyncQueue();
  const idb = await getIdb();
  lastSyncedAt = (await idb.get('meta', 'lastSyncedAt')) || lastSyncedAt;

  return {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    sqliteReady: sqlDb !== null,
    storageBackend,
    pendingCount: queue.filter((q) => q.status === 'pending').length,
    failedCount: queue.filter((q) => q.status === 'failed').length,
    lastSyncedAt,
    localSnapshotSizeKB: sizeKB,
  };
}

/**
 * Offline-first API fetch helper:
 * - For GET: fetches online & updates local SQLite WASM cache; falls back to SQLite cache when offline.
 * - For POST/PUT/PATCH: tries online; if network fails, queues in IndexedDB + SQLite OPFS for automatic sync.
 */
export async function erpFetch<T = unknown>(
  endpoint: string,
  options?: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: Record<string, unknown>;
    entityType?: string;
    cacheKey?: string;
  }
): Promise<{ data: T; offlineQueued?: boolean; fromCache?: boolean }> {
  const method = options?.method || 'GET';
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  // When offline OR when server is running ephemeral Vercel /tmp without Turso yet,
  // execute directly against the persistent browser IndexedDB/SQLite local-first ERP engine!
  if (isOffline || preferLocalErpEngine) {
    const data = await handleLocalErpRequest<T>(endpoint, method, options?.body as Record<string, any>);
    return { data, fromCache: true, offlineQueued: false };
  }

  if (method === 'GET') {
    const cacheKey = options?.cacheKey || endpoint;
    try {
      const res = await fetch(endpoint, { cache: 'no-store' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error || `Request failed (${res.status})`);
      }
      const data = (await res.json()) as T;
      await cacheDatasetOffline(cacheKey, data);
      return { data, fromCache: false };
    } catch {
      const data = await handleLocalErpRequest<T>(endpoint, 'GET');
      return { data, fromCache: true };
    }
  }

  const idempotencyKey =
    (options?.body?.idempotencyKey as string) ||
    (typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const payload = { ...(options?.body || {}), idempotencyKey };

  try {
    const res = await fetch(endpoint, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `Request failed (${res.status})`);
    }
    const data = (await res.json()) as T;
    return { data, offlineQueued: false };
  } catch (err) {
    if (err instanceof TypeError) {
      // Network unreachable: save immediately to local ERP engine AND queue for cloud sync
      const localData = await handleLocalErpRequest<T>(endpoint, method, payload as Record<string, any>);
      await enqueueOfflineMutation({
        id: idempotencyKey,
        endpoint,
        method,
        payload,
        idempotencyKey,
        entityType: options?.entityType || 'mutation',
      });
      return { data: localData, offlineQueued: true };
    }
    throw err;
  }
}
