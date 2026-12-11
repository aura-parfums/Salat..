const DB_NAME = 'salat_custom_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'voices';
const CUSTOM_KEY = 'custom_adhan';

export interface CustomAdhanRecord {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  updatedAt: number;
}

let cachedObjectUrl: string | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open custom audio DB'));
  });
}

export async function saveCustomAdhanBlob(file: File): Promise<CustomAdhanRecord> {
  const db = await openDb();
  const record: CustomAdhanRecord = {
    id: CUSTOM_KEY,
    fileName: file.name || 'أذان مخصص',
    mimeType: file.type || 'audio/mpeg',
    sizeBytes: file.size,
    blob: file,
    updatedAt: Date.now(),
  };

  if (cachedObjectUrl) {
    URL.revokeObjectURL(cachedObjectUrl);
    cachedObjectUrl = null;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save custom audio'));
  });
}

export async function loadCustomAdhanRecord(): Promise<CustomAdhanRecord | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(CUSTOM_KEY);
      req.onsuccess = () => resolve((req.result as CustomAdhanRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getCustomAdhanObjectUrl(): Promise<string | null> {
  if (cachedObjectUrl) return cachedObjectUrl;
  const record = await loadCustomAdhanRecord();
  if (!record?.blob) return null;
  cachedObjectUrl = URL.createObjectURL(record.blob);
  return cachedObjectUrl;
}

export async function deleteCustomAdhanRecord(): Promise<void> {
  if (cachedObjectUrl) {
    URL.revokeObjectURL(cachedObjectUrl);
    cachedObjectUrl = null;
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(CUSTOM_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore delete errors
  }
}

export function fileToBase64Payload(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to encode audio'));
    reader.readAsDataURL(file);
  });
}
