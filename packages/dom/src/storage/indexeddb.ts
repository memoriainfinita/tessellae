// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Saving in IndexedDB (`diseno-ajustes.md`, H, H2 and G): database
 * `tessellae`, store `docs` by dock name and store `backups` with what could
 * not be read, never deleted. After each save a `BroadcastChannel` message
 * tells the other tabs of the same origin, which read again and merge.
 * Without IndexedDB nothing is read and saving fails, so `saveFailed` says it.
 */
import type { StorageAdapter, StoredBackup } from '@tessellae/core';

/** What `indexedDbStorage` takes. */
export interface IndexedDbOptions {
  /** The dock's name: two docks of one app need two names. */
  readonly name: string;
  /** Database name; `tessellae` by default. */
  readonly database?: string;
}

const VERSION = 1;
const DOCS = 'docs';
const BACKUPS = 'backups';

interface BackupRecord {
  readonly id: string;
  readonly name: string;
  readonly date: string;
  readonly reason: string;
  readonly original: unknown;
  readonly seen: boolean;
}

const done = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const finished = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('tessellae: transaction aborted'));
  });

/** Saves the dock in the browser, with IndexedDB; tabs of the same app keep each other up to date. */
export function indexedDbStorage(options: IndexedDbOptions): StorageAdapter {
  const name = options.name;
  if (!name) throw new Error('tessellae: indexedDbStorage needs a name');
  const dbName = options.database ?? 'tessellae';
  const idb: IDBFactory | undefined = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  // Each adapter tells its own messages apart: two docks of one page do not answer each other's saves.
  const sender = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const channelName = `tessellae:${dbName}`;
  let db: Promise<IDBDatabase> | null = null;

  const open = (): Promise<IDBDatabase> => {
    if (!idb) return Promise.reject(new Error('tessellae: IndexedDB is not available'));
    db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = idb.open(dbName, VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(DOCS)) d.createObjectStore(DOCS);
        if (!d.objectStoreNames.contains(BACKUPS)) d.createObjectStore(BACKUPS, { keyPath: 'id' }).createIndex('name', 'name');
      };
      req.onsuccess = () => {
        const d = req.result;
        // A newer version of the app in another tab: let it upgrade, open again next time.
        d.onversionchange = () => {
          d.close();
          db = null;
        };
        // The browser closed it (its data was cleared, or its disk failed): open again next time.
        d.onclose = () => {
          db = null;
        };
        resolve(d);
      };
      req.onerror = () => {
        db = null;
        reject(req.error);
      };
      req.onblocked = () => {
        db = null;
        reject(new Error('tessellae: IndexedDB is blocked by another tab'));
      };
    });
    return db;
  };

  const channel = (): BroadcastChannel | null => (typeof BroadcastChannel === 'function' ? new BroadcastChannel(channelName) : null);
  let out: BroadcastChannel | null = null;
  let kept = 0;
  // Only once it is written: a tab that reads on the message finds it.
  const tell = (): void => {
    out ??= channel();
    out?.postMessage({ dock: name, sender });
  };

  return {
    async load() {
      if (!idb) return null;
      const d = await open();
      const v = await done(d.transaction(DOCS, 'readonly').objectStore(DOCS).get(name));
      return v ?? null;
    },
    async save(doc) {
      const d = await open();
      const tx = d.transaction(DOCS, 'readwrite');
      tx.objectStore(DOCS).put(doc, name);
      await finished(tx);
      tell();
    },
    async update(change) {
      const d = await open();
      // One read-write transaction: those of other tabs on the same store wait for it.
      const tx = d.transaction(DOCS, 'readwrite');
      const store = tx.objectStore(DOCS);
      const get = store.get(name);
      let failure: unknown;
      get.onsuccess = () => {
        try {
          store.put(change(get.result ?? null), name);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      try {
        await finished(tx);
      } catch (error) {
        throw failure ?? error;
      }
      tell();
    },
    async backup(original, reason) {
      const d = await open();
      const tx = d.transaction(BACKUPS, 'readwrite');
      // Time, then a count of this tab's own: two in the same millisecond keep their order.
      const stamp = `${Date.now().toString(36).padStart(9, '0')}:${(kept++).toString(36).padStart(4, '0')}`;
      const rec: BackupRecord = { id: `${name}:${stamp}:${Math.random().toString(36).slice(2, 8)}`, name, date: new Date().toISOString(), reason, original, seen: false };
      tx.objectStore(BACKUPS).put(rec);
      await finished(tx);
    },
    async backups() {
      if (!idb) return [];
      const d = await open();
      const all = (await done(d.transaction(BACKUPS, 'readonly').objectStore(BACKUPS).index('name').getAll(name))) as BackupRecord[];
      return all
        .map((r): StoredBackup => ({ id: r.id, date: r.date, reason: r.reason, original: r.original, seen: r.seen }))
        // Newest first, by the time in the id.
        .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
    },
    async markSeen(id) {
      const d = await open();
      const tx = d.transaction(BACKUPS, 'readwrite');
      const store = tx.objectStore(BACKUPS);
      const rec = (await done(store.get(id))) as BackupRecord | undefined;
      if (rec) store.put({ ...rec, seen: true });
      await finished(tx);
    },
    async persisted() {
      const s = (globalThis as { navigator?: Navigator }).navigator?.storage;
      return s?.persisted ? s.persisted() : false;
    },
    async persist() {
      const s = (globalThis as { navigator?: Navigator }).navigator?.storage;
      return s?.persist ? s.persist() : false;
    },
    watch(changed) {
      // On a server there is nothing to watch, and an open channel keeps Node from ending (`diseno-adaptadores.md`, hueco 13).
      if (!idb) return () => {};
      const ch = channel();
      if (!ch) return () => {};
      ch.onmessage = (e: MessageEvent<{ dock?: string; sender?: string }>) => {
        if (e.data?.dock === name && e.data.sender !== sender) changed();
      };
      return () => ch.close();
    },
  };
}
