const AUDIO_DB_NAME = 'salat_quran_audio_v1';
const AUDIO_DB_VERSION = 1;
const STORE_AUDIO = 'audio_files';

interface StoredAudioRecord {
  key: string;
  reciterId: string;
  surahNumber: number;
  numberInSurah: number;
  buffer: ArrayBuffer;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function buildAudioKey(reciterId: string, surahNumber: number, numberInSurah: number): string {
  return `${reciterId}:${surahNumber}:${numberInSurah}`;
}

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(AUDIO_DB_NAME, AUDIO_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_AUDIO)) {
          const store = db.createObjectStore(STORE_AUDIO, { keyPath: 'key' });
          store.createIndex('by_reciter', 'reciterId', { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function getOfflineAudioAyah(
  reciterId: string,
  surahNumber: number,
  numberInSurah: number
): Promise<ArrayBuffer | null> {
  const db = await openAudioDb();
  if (!db) return null;
  const key = buildAudioKey(reciterId, surahNumber, numberInSurah);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_AUDIO).get(key);
      req.onsuccess = () => {
        const record = req.result as StoredAudioRecord | undefined;
        resolve(record?.buffer instanceof ArrayBuffer ? record.buffer : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineAudioAyah(
  reciterId: string,
  surahNumber: number,
  numberInSurah: number,
  buffer: ArrayBuffer
): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;
  const record: StoredAudioRecord = {
    key: buildAudioKey(reciterId, surahNumber, numberInSurah),
    reciterId,
    surahNumber,
    numberInSurah,
    buffer,
  };
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      tx.objectStore(STORE_AUDIO).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOfflineAyahKeysForReciter(reciterId: string): Promise<Set<string>> {
  const db = await openAudioDb();
  if (!db) return new Set();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const index = tx.objectStore(STORE_AUDIO).index('by_reciter');
      const req = index.getAllKeys(IDBKeyRange.only(reciterId));
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result : [];
        resolve(new Set(keys.map((k) => String(k))));
      };
      req.onerror = () => resolve(new Set());
    } catch {
      resolve(new Set());
    }
  });
}

export async function getOfflineSurahCountsForReciter(
  reciterId: string
): Promise<{ totalAyahs: number; bySurah: Record<number, number> }> {
  const keys = await getOfflineAyahKeysForReciter(reciterId);
  const bySurah: Record<number, number> = {};
  for (const key of keys) {
    const parts = key.split(':');
    if (parts.length >= 3) {
      const surahNum = Number(parts[1]);
      if (Number.isInteger(surahNum) && surahNum >= 1 && surahNum <= 114) {
        bySurah[surahNum] = (bySurah[surahNum] ?? 0) + 1;
      }
    }
  }
  return { totalAyahs: keys.size, bySurah };
}

export async function clearOfflineAudioForReciter(reciterId: string): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;
  const keys = await getOfflineAyahKeysForReciter(reciterId);
  if (keys.size === 0) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      const store = tx.objectStore(STORE_AUDIO);
      for (const key of keys) {
        store.delete(key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearOfflineSurahAudioForReciter(
  reciterId: string,
  surahNumber: number
): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;
  const keys = await getOfflineAyahKeysForReciter(reciterId);
  const prefix = `${reciterId}:${surahNumber}:`;
  const matching = Array.from(keys).filter((k) => k.startsWith(prefix));
  if (matching.length === 0) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      const store = tx.objectStore(STORE_AUDIO);
      for (const key of matching) {
        store.delete(key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
