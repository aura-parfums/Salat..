import {
  countOfflineMushafPages,
  getOfflineCachedPageNumbers,
  getOfflineMushafPage,
  getOfflineSurahList,
  saveOfflineMushafPage,
  saveOfflineSurahList,
} from './quranOfflineDb';
import {
  getOfflineAyahKeysForReciter,
  saveOfflineAudioAyah,
} from './quranAudioOfflineDb';

export interface QuranSurahMeta {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: 'Meccan' | 'Medinan';
}

export interface QuranAyah {
  number: number;
  text: string;
  numberInSurah: number;
  juz: number;
  page: number;
  hizbQuarter: number;
  sajda: boolean | { id: number; recommended: boolean; obligatory: boolean };
  surah?: QuranSurahMeta;
}

export interface QuranSurahDetail extends QuranSurahMeta {
  ayahs: QuranAyah[];
}

export interface QuranPageData {
  number: number;
  ayahs: QuranAyah[];
}

export interface QuranReciter {
  id: string;
  nameAr: string;
  styleAr: string;
  defaultBitrate: 128 | 64;
  everyAyahFolder: string;
  supportsIslamicNetworkFallback: boolean;
}

export const QURAN_RECITERS: QuranReciter[] = [
  {
    id: 'ar.yasseraldossari',
    nameAr: 'ياسر الدوسري',
    styleAr: 'مرتل',
    defaultBitrate: 128,
    everyAyahFolder: 'Yasser_Ad-Dussary_128kbps',
    supportsIslamicNetworkFallback: false,
  },
  {
    id: 'ar.alafasy',
    nameAr: 'مشاري راشد العفاسي',
    styleAr: 'مرتل',
    defaultBitrate: 128,
    everyAyahFolder: 'Alafasy_128kbps',
    supportsIslamicNetworkFallback: true,
  },
  {
    id: 'ar.husary',
    nameAr: 'محمود خليل الحصري',
    styleAr: 'مرتل',
    defaultBitrate: 128,
    everyAyahFolder: 'Husary_128kbps',
    supportsIslamicNetworkFallback: true,
  },
  {
    id: 'ar.minshawi',
    nameAr: 'محمد صديق المنشاوي',
    styleAr: 'مرتل',
    defaultBitrate: 128,
    everyAyahFolder: 'Minshawy_Murattal_128kbps',
    supportsIslamicNetworkFallback: true,
  },
  {
    id: 'ar.abdulbasitmurattal',
    nameAr: 'عبد الباسط عبد الصمد',
    styleAr: 'مرتل',
    defaultBitrate: 64,
    everyAyahFolder: 'Abdul_Basit_Murattal_64kbps',
    supportsIslamicNetworkFallback: true,
  },
  {
    id: 'ar.mahermuaiqly',
    nameAr: 'ماهر المعيقلي',
    styleAr: 'مرتل',
    defaultBitrate: 128,
    everyAyahFolder: 'MaherAlMuaiqly128kbps',
    supportsIslamicNetworkFallback: true,
  },
];

// Exact Madani Mushaf start pages (1..604) for all 114 Surahs
export const SURAH_START_PAGES: number[] = [
  1, 2, 50, 77, 106, 128, 151, 177, 187, 208,
  221, 235, 249, 255, 262, 267, 282, 293, 305, 312,
  322, 332, 342, 350, 359, 367, 377, 385, 396, 404,
  411, 415, 418, 428, 434, 440, 446, 453, 458, 467,
  477, 483, 489, 496, 499, 502, 507, 511, 515, 518,
  520, 523, 526, 528, 531, 534, 537, 542, 545, 549,
  551, 553, 554, 556, 558, 560, 562, 564, 566, 568,
  570, 572, 574, 575, 577, 578, 580, 582, 583, 585,
  586, 587, 587, 589, 590, 591, 591, 592, 593, 594,
  595, 595, 596, 596, 597, 597, 598, 598, 599, 599,
  600, 600, 601, 601, 601, 602, 602, 602, 603, 603,
  603, 604, 604, 604,
];

export const JUZ_START_PAGES: number[] = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

export function getSurahStartPage(surahNumber: number): number {
  return SURAH_START_PAGES[surahNumber - 1] ?? 1;
}

export interface AyahAudioTarget {
  globalAyahNumber: number;
  surahNumber?: number;
  numberInSurah?: number;
}

export function getAyahAudioUrl(
  reciterId: string,
  target: number | AyahAudioTarget
): string {
  const reciter = QURAN_RECITERS.find((r) => r.id === reciterId) ?? QURAN_RECITERS[0];
  const resolved: AyahAudioTarget =
    typeof target === 'number' ? { globalAyahNumber: target } : target;

  if (resolved.surahNumber && resolved.numberInSurah) {
    const sss = String(resolved.surahNumber).padStart(3, '0');
    const aaa = String(resolved.numberInSurah).padStart(3, '0');
    return `https://everyayah.com/data/${reciter.everyAyahFolder}/${sss}${aaa}.mp3`;
  }

  return `https://cdn.islamic.network/quran/audio/${reciter.defaultBitrate}/${reciter.id}/${resolved.globalAyahNumber}.mp3`;
}

export function getFallbackAyahAudioUrl(
  reciterId: string,
  target: number | AyahAudioTarget
): string | null {
  const reciter = QURAN_RECITERS.find((r) => r.id === reciterId);
  if (!reciter || !reciter.supportsIslamicNetworkFallback) return null;
  const globalNum = typeof target === 'number' ? target : target.globalAyahNumber;
  return `https://cdn.islamic.network/quran/audio/${reciter.defaultBitrate}/${reciter.id}/${globalNum}.mp3`;
}

import { BUNDLED_SURAHS_META } from '../data/surahsMeta';

const SUPABASE_API_ENDPOINT = 'https://favwbudzhsblilrujtcw.supabase.co/functions/v1/salat-api';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vfGYCB7UIndhht__iKYMRg_vw7wbLyH';
function resolveQuranApiUrl(url: string): string {
  return url.startsWith('/api/')
    ? `${SUPABASE_API_ENDPOINT}?path=${encodeURIComponent(url)}`
    : url;
}

const DIRECT_QURAN_API_BASE = 'https://api.alquran.cloud/v1';

let cachedSurahList: QuranSurahMeta[] | null = null;
const pageCache = new Map<number, QuranPageData>();
const inflightPages = new Map<number, Promise<QuranPageData>>();

async function fetchSafeJson<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const resolvedUrl = resolveQuranApiUrl(url);
    const res = await fetch(resolvedUrl, {
      headers: {
        Accept: 'application/json',
        ...(resolvedUrl.startsWith(SUPABASE_API_ENDPOINT) ? { apikey: SUPABASE_PUBLISHABLE_KEY } : {}),
      },
      signal,
    });
    if (!res.ok) return null;
    const rawText = await res.text();
    const trimmed = rawText.replace(/^\uFEFF/, '').trim();
    if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
      return null;
    }
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

export async function fetchSurahList(): Promise<QuranSurahMeta[]> {
  if (cachedSurahList && cachedSurahList.length === 114) return cachedSurahList;

  const offlineList = await getOfflineSurahList();
  if (offlineList && offlineList.length === 114) {
    cachedSurahList = offlineList;
    return offlineList;
  }

  const localPayload = await fetchSafeJson<{ data?: QuranSurahMeta[] }>('/api/v1/quran/surahs');
  if (localPayload && Array.isArray(localPayload.data) && localPayload.data.length === 114) {
    cachedSurahList = localPayload.data;
    void saveOfflineSurahList(localPayload.data);
    return localPayload.data;
  }

  const directPayload = await fetchSafeJson<{ data?: QuranSurahMeta[] }>(
    `${DIRECT_QURAN_API_BASE}/surah`
  );
  if (directPayload && Array.isArray(directPayload.data) && directPayload.data.length === 114) {
    cachedSurahList = directPayload.data;
    void saveOfflineSurahList(directPayload.data);
    return directPayload.data;
  }

  if (offlineList && offlineList.length > 0) {
    cachedSurahList = offlineList;
    return offlineList;
  }

  cachedSurahList = BUNDLED_SURAHS_META;
  void saveOfflineSurahList(BUNDLED_SURAHS_META);
  return BUNDLED_SURAHS_META;
}

export async function fetchSurahDetail(surahNumber: number): Promise<QuranSurahDetail> {
  const localPayload = await fetchSafeJson<{ data?: QuranSurahDetail }>(
    `/api/v1/quran/surah/${surahNumber}`
  );
  if (localPayload?.data && Array.isArray(localPayload.data.ayahs)) {
    return localPayload.data;
  }

  const directPayload = await fetchSafeJson<{ data?: QuranSurahDetail }>(
    `${DIRECT_QURAN_API_BASE}/surah/${surahNumber}/quran-uthmani`
  );
  if (directPayload?.data && Array.isArray(directPayload.data.ayahs)) {
    return directPayload.data;
  }

  throw new Error('تعذر تحميل بيانات السورة، تأكد من الاتصال بالإنترنت');
}

export async function fetchMushafPage(pageNumber: number): Promise<QuranPageData> {
  const cached = pageCache.get(pageNumber);
  if (cached) return cached;

  const existing = inflightPages.get(pageNumber);
  if (existing) return existing;

  const promise = (async () => {
    const offlinePage = await getOfflineMushafPage(pageNumber);
    if (offlinePage) {
      pageCache.set(pageNumber, offlinePage);
      return offlinePage;
    }

    const localPayload = await fetchSafeJson<{ data?: QuranPageData }>(
      `/api/v1/quran/page/${pageNumber}`
    );
    if (localPayload?.data && Array.isArray(localPayload.data.ayahs)) {
      pageCache.set(pageNumber, localPayload.data);
      void saveOfflineMushafPage(localPayload.data);
      return localPayload.data;
    }

    const directPayload = await fetchSafeJson<{ data?: QuranPageData }>(
      `${DIRECT_QURAN_API_BASE}/page/${pageNumber}/quran-uthmani`
    );
    if (directPayload?.data && Array.isArray(directPayload.data.ayahs)) {
      pageCache.set(pageNumber, directPayload.data);
      void saveOfflineMushafPage(directPayload.data);
      return directPayload.data;
    }

    throw new Error('تعذر تحميل صفحة المصحف، تأكد من الاتصال بالإنترنت');
  })();

  inflightPages.set(pageNumber, promise);
  try {
    return await promise;
  } finally {
    inflightPages.delete(pageNumber);
  }
}

export function prefetchMushafPage(pageNumber: number): void {
  if (pageNumber < 1 || pageNumber > 604) return;
  if (pageCache.has(pageNumber) || inflightPages.has(pageNumber)) return;
  void fetchMushafPage(pageNumber).catch(() => {
    // Silent background prefetch
  });
}

export async function getOfflineQuranPageCount(): Promise<number> {
  return countOfflineMushafPages();
}

export async function downloadFullQuranOffline(
  onProgress: (downloaded: number, total: number) => void,
  signal?: AbortSignal
): Promise<number> {
  await fetchSurahList();
  const cachedSet = await getOfflineCachedPageNumbers();
  const missingPages: number[] = [];
  for (let p = 1; p <= 604; p++) {
    if (!cachedSet.has(p)) {
      missingPages.push(p);
    }
  }

  let completed = cachedSet.size;
  onProgress(completed, 604);

  const CONCURRENCY = 6;
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < missingPages.length) {
      if (signal?.aborted) return;
      const pageNum = missingPages[cursor++];
      try {
        await fetchMushafPage(pageNum);
        completed++;
        onProgress(completed, 604);
      } catch {
        // Continue trying remaining pages
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  return countOfflineMushafPages();
}

export interface AudioDownloadProgress {
  completed: number;
  total: number;
  failed: number;
}

export async function downloadQuranAudioForReciter(
  reciterId: string,
  surahs: QuranSurahMeta[],
  options?: {
    surahNumbers?: number[];
    onProgress?: (progress: AudioDownloadProgress) => void;
    signal?: AbortSignal;
  }
): Promise<AudioDownloadProgress> {
  const cachedKeys = await getOfflineAyahKeysForReciter(reciterId);
  const selectedSet = options?.surahNumbers ? new Set(options.surahNumbers) : null;

  interface AudioTask {
    surahNumber: number;
    numberInSurah: number;
    globalAyahNumber: number;
  }

  const missingTasks: AudioTask[] = [];
  let totalTargetAyahs = 0;
  let alreadyCachedCount = 0;
  let runningGlobal = 0;

  const sortedSurahs = [...surahs].sort((a, b) => a.number - b.number);
  for (const surah of sortedSurahs) {
    const inSelection = !selectedSet || selectedSet.has(surah.number);
    for (let ayah = 1; ayah <= surah.numberOfAyahs; ayah++) {
      runningGlobal++;
      if (!inSelection) continue;
      totalTargetAyahs++;
      const key = `${reciterId}:${surah.number}:${ayah}`;
      if (cachedKeys.has(key)) {
        alreadyCachedCount++;
      } else {
        missingTasks.push({
          surahNumber: surah.number,
          numberInSurah: ayah,
          globalAyahNumber: runningGlobal,
        });
      }
    }
  }

  let completed = alreadyCachedCount;
  let failed = 0;
  options?.onProgress?.({ completed, total: totalTargetAyahs, failed });

  if (missingTasks.length === 0) {
    return { completed, total: totalTargetAyahs, failed };
  }

  const CONCURRENCY = 4;
  let cursor = 0;

  async function fetchAudioBuffer(url: string, useCors: boolean): Promise<ArrayBuffer | null> {
    try {
      const isSupabaseProxy = url.startsWith(SUPABASE_API_ENDPOINT);
      const res = await fetch(url, {
        mode: useCors || isSupabaseProxy ? 'cors' : 'same-origin',
        headers: isSupabaseProxy ? { apikey: SUPABASE_PUBLISHABLE_KEY } : undefined,
        signal: options?.signal,
      });
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      return buf.byteLength > 256 ? buf : null;
    } catch {
      return null;
    }
  }

  async function downloadOne(task: AudioTask): Promise<void> {
    const target: AyahAudioTarget = {
      globalAyahNumber: task.globalAyahNumber,
      surahNumber: task.surahNumber,
      numberInSurah: task.numberInSurah,
    };
    const primaryUrl = getAyahAudioUrl(reciterId, target);
    const proxyPath = `/api/v1/recitation-audio/${encodeURIComponent(reciterId)}/${task.surahNumber}/${task.numberInSurah}`;
    const proxyUrl = `${SUPABASE_API_ENDPOINT}?path=${encodeURIComponent(proxyPath)}`;

    try {
      let buffer = await fetchAudioBuffer(primaryUrl, true);
      if (!buffer && !options?.signal?.aborted) {
        buffer = await fetchAudioBuffer(proxyUrl, true);
      }
      if (!buffer) {
        if (!options?.signal?.aborted) {
          failed++;
        }
        return;
      }
      await saveOfflineAudioAyah(reciterId, task.surahNumber, task.numberInSurah, buffer);
      completed++;
    } catch {
      if (!options?.signal?.aborted) {
        failed++;
      }
    } finally {
      options?.onProgress?.({ completed, total: totalTargetAyahs, failed });
    }
  }

  async function worker(): Promise<void> {
    while (cursor < missingTasks.length) {
      if (options?.signal?.aborted) return;
      const task = missingTasks[cursor++];
      await downloadOne(task);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  return { completed, total: totalTargetAyahs, failed };
}

/**
 * Normalizes Arabic text for forgiving search (removes tashkeel, tatweel,
 * alif wasl, and unifies hamza forms).
 */
export function normalizeArabicSearch(input: string): string {
  return input
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/سورة\s+/g, '')
    .trim();
}

/**
 * Strips the prepended Basmalah returned on Ayah 1 of Surahs 2..114 (except 9),
 * including Surahs 95 & 97 where Uthmani script puts a shadda on the initial Ba (بِّسْمِ).
 */
export function formatAyahText(
  rawText: string,
  surahNumber: number,
  numberInSurah: number
): string {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (surahNumber === 1 || surahNumber === 9 || numberInSurah !== 1) {
    return cleaned;
  }

  const basmalahPattern =
    /^ب[\u064B-\u065F]*سْمِ\s+[ٱا]للَّهِ\s+[ٱا]لرَّحْمَٰنِ\s+[ٱا]لرَّحِيمِ\s*/u;
  if (basmalahPattern.test(cleaned)) {
    return cleaned.replace(basmalahPattern, '').trim();
  }
  return cleaned;
}

export function formatQuranPluralAyahs(count: number): string {
  if (count === 1) return 'آية واحدة';
  if (count === 2) return 'آيتان';
  if (count >= 3 && count <= 10) return `${count} آيات`;
  return `${count} آية`;
}
