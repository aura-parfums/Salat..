import type { QuranPageData, QuranSurahMeta } from './quranApi';

const DB_NAME = 'salat_quran_offline_v1';
const DB_VERSION = 1;
const STORE_META = 'meta';
const STORE_PAGES = 'pages';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
        if (!db.objectStoreNames.contains(STORE_PAGES)) {
          db.createObjectStore(STORE_PAGES, { keyPath: 'number' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getOfflineSurahList(): Promise<QuranSurahMeta[] | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('surahs');
      req.onsuccess = () => {
        resolve(Array.isArray(req.result) ? (req.result as QuranSurahMeta[]) : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineSurahList(surahs: QuranSurahMeta[]): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put(surahs, 'surahs');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOfflineMushafPage(pageNumber: number): Promise<QuranPageData | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).get(pageNumber);
      req.onsuccess = () => {
        const res = req.result as QuranPageData | undefined;
        resolve(res && Array.isArray(res.ayahs) ? res : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineMushafPage(page: QuranPageData): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_PAGES, 'readwrite');
      tx.objectStore(STORE_PAGES).put(page);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function countOfflineMushafPages(): Promise<number> {
  const db = await openDb();
  if (!db) return 0;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).count();
      req.onsuccess = () => resolve(typeof req.result === 'number' ? req.result : 0);
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function getOfflineCachedPageNumbers(): Promise<Set<number>> {
  const db = await openDb();
  if (!db) return new Set();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result : [];
        resolve(new Set(keys.map((k) => Number(k)).filter((n) => Number.isInteger(n))));
      };
      req.onerror = () => resolve(new Set());
    } catch {
      resolve(new Set());
    }
  });
}
