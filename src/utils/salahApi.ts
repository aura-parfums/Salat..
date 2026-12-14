import { CalculationPreset, CityLocation } from '../data/cities';

export interface ApiCityRecord {
  id: number;
  arabicCityName: string;
  frenchCityName: string | null;
  ar: string;
  fr: string | null;
}

export interface ApiPrayerTimingDay {
  source?: 'habous-api' | 'aladhan-api';
  date: {
    readable: string;
    formatedDate: string;
    gregorian: {
      day: number;
      month: string;
      year: number;
    };
    hijri: {
      day: number;
      month: string;
      year: number;
    };
  };
  prayers: {
    fajr: string;
    sunrise: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    ishaa: string;
  };
}

export interface ApiPrayerTimesResponse {
  data: {
    city: {
      ar: string;
      fr: string | null;
    };
    timings: ApiPrayerTimingDay[];
  };
}

interface AlAdhanDayItem {
  timings: {
    Fajr: string;
    Sunrise: string;
    Dhuhr: string;
    Asr: string;
    Maghrib: string;
    Isha: string;
  };
  date: {
    readable: string;
    gregorian: {
      date: string;
      day: string;
      month: { number: number; en: string };
      year: string;
    };
    hijri: {
      day: string;
      month: { ar: string; en: string };
      year: string;
    };
  };
}

interface AlAdhanCalendarResponse {
  code?: number;
  data?: AlAdhanDayItem[];
}

const STORAGE_CITIES_CACHE_KEY = 'prayer_app_api_cities_v1';
const STORAGE_TIMINGS_PREFIX = 'prayer_app_api_timings_v1_';
const STORAGE_ALADHAN_PREFIX = 'prayer_app_aladhan_timings_v1_';

const SUPABASE_API_ENDPOINT = 'https://favwbudzhsblilrujtcw.supabase.co/functions/v1/salat-api';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vfGYCB7UIndhht__iKYMRg_vw7wbLyH';
function resolveBackendUrl(url: string): string {
  return url.startsWith('/api/') || url.startsWith('/api-docs.json')
    ? `${SUPABASE_API_ENDPOINT}?path=${encodeURIComponent(url)}`
    : url;
}
const UPSTREAM_SALAH_BASE = 'https://api-salah.vercel.app';
const UPSTREAM_ALADHAN_BASE = 'https://api.aladhan.com/v1';

const MONTH_NAME_TO_NUMBER: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

const memoryTimingsCache = new Map<string, ApiPrayerTimingDay[]>();
const inFlightCityFetches = new Map<
  string,
  Promise<{ timings: ApiPrayerTimingDay[]; source: 'habous-api' | 'aladhan-api' }>
>();

async function safeFetchJson<T>(url: string, timeoutMs = 4800): Promise<T | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const backendUrl = resolveBackendUrl(url);
    const res = await fetch(backendUrl, {
      headers: {
        Accept: 'application/json',
        ...(backendUrl.startsWith(SUPABASE_API_ENDPOINT) ? { apikey: SUPABASE_PUBLISHABLE_KEY } : {}),
      },
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const raw = await res.text();
    const trimmed = raw.replace(/^\uFEFF/, '').trim();
    if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
      return null;
    }
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

function getLocalYmd(now: Date, timeZone: string): { year: number; month: number; day: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone,
    }).formatToParts(now);
    return {
      year: Number(parts.find((p) => p.type === 'year')?.value ?? now.getFullYear()),
      month: Number(parts.find((p) => p.type === 'month')?.value ?? now.getMonth() + 1),
      day: Number(parts.find((p) => p.type === 'day')?.value ?? now.getDate()),
    };
  } catch {
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  }
}

function hasTimingForYmd(
  timings: ApiPrayerTimingDay[] | null | undefined,
  ymd: { year: number; month: number; day: number }
): boolean {
  if (!Array.isArray(timings) || timings.length === 0) return false;
  return timings.some((entry) => {
    const mNum = MONTH_NAME_TO_NUMBER[entry?.date?.gregorian?.month?.toLowerCase?.() ?? ''] ?? 0;
    return (
      entry?.date?.gregorian?.year === ymd.year &&
      mNum === ymd.month &&
      entry?.date?.gregorian?.day === ymd.day
    );
  });
}

function cleanHhmm(raw: string): string {
  const match = String(raw || '').match(/\b(\d{1,2}):(\d{2})\b/);
  if (!match) return '00:00';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function mapPresetToAlAdhanMethod(preset: CalculationPreset): number {
  switch (preset) {
    case 'morocco':
      return 21; // Moroccan Ministry of Habous and Islamic Affairs
    case 'ummAlQura':
      return 4;
    case 'egyptian':
      return 5;
    case 'dubai':
      return 8;
    case 'mwl':
    default:
      return 3;
  }
}

function normalizeAlAdhanCalendar(items: AlAdhanDayItem[]): ApiPrayerTimingDay[] {
  return items.map((item) => ({
    source: 'aladhan-api',
    date: {
      readable: item.date.readable,
      formatedDate: item.date.gregorian.date,
      gregorian: {
        day: Number(item.date.gregorian.day),
        month: item.date.gregorian.month.en,
        year: Number(item.date.gregorian.year),
      },
      hijri: {
        day: Number(item.date.hijri.day),
        month: item.date.hijri.month.ar || item.date.hijri.month.en,
        year: Number(item.date.hijri.year),
      },
    },
    prayers: {
      fajr: cleanHhmm(item.timings.Fajr),
      sunrise: cleanHhmm(item.timings.Sunrise),
      dhuhr: cleanHhmm(item.timings.Dhuhr),
      asr: cleanHhmm(item.timings.Asr),
      maghrib: cleanHhmm(item.timings.Maghrib),
      ishaa: cleanHhmm(item.timings.Isha),
    },
  }));
}

function getCityCacheKey(city: CityLocation, ymd: { year: number; month: number }): string {
  if (city.apiCityId !== undefined) {
    return `${STORAGE_TIMINGS_PREFIX}${city.apiCityId}`;
  }
  return `${STORAGE_ALADHAN_PREFIX}${city.id}_${ymd.year}_${ymd.month}_${city.latitude.toFixed(2)}_${city.longitude.toFixed(2)}_${city.method}`;
}

export function getCachedCityPrayerTimingsSync(
  city: CityLocation,
  now: Date = new Date()
): ApiPrayerTimingDay[] | null {
  const ymd = getLocalYmd(now, city.timeZone);
  const cacheKey = getCityCacheKey(city, ymd);

  const mem = memoryTimingsCache.get(cacheKey);
  if (mem && hasTimingForYmd(mem, ymd)) {
    return mem;
  }

  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as ApiPrayerTimesResponse | ApiPrayerTimingDay[];
      const timings = Array.isArray(parsed) ? parsed : parsed?.data?.timings;
      if (Array.isArray(timings) && hasTimingForYmd(timings, ymd)) {
        memoryTimingsCache.set(cacheKey, timings);
        return timings;
      }
    }
  } catch {
    // Ignore parse error
  }

  if (city.apiCityId !== undefined) {
    // Also check fallback AlAdhan cache if Habous cache is unavailable
    const altKey = `${STORAGE_ALADHAN_PREFIX}${city.id}_${ymd.year}_${ymd.month}_${city.latitude.toFixed(2)}_${city.longitude.toFixed(2)}_${city.method}`;
    try {
      const rawAlt = localStorage.getItem(altKey);
      if (rawAlt) {
        const parsedAlt = JSON.parse(rawAlt) as ApiPrayerTimingDay[];
        if (Array.isArray(parsedAlt) && hasTimingForYmd(parsedAlt, ymd)) {
          return parsedAlt;
        }
      }
    } catch {
      // Ignore
    }
  }

  return null;
}

export async function fetchApiHealth(): Promise<boolean> {
  const json = await safeFetchJson<{ status?: string }>('/api/v1/health');
  return json?.status === 'ok';
}

export async function fetchAvailableMoroccanCities(): Promise<ApiCityRecord[]> {
  let json = await safeFetchJson<{ cities?: ApiCityRecord[] }>('/api/v1/available-cities', 4500);
  if (!json?.cities?.length) {
    json = await safeFetchJson<{ cities?: ApiCityRecord[] }>(
      `${UPSTREAM_SALAH_BASE}/api/v1/available-cities`,
      5500
    );
  }
  const list = Array.isArray(json?.cities) ? json.cities : [];
  if (list.length > 0) {
    try {
      localStorage.setItem(STORAGE_CITIES_CACHE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota error
    }
    return list;
  }

  try {
    const raw = localStorage.getItem(STORAGE_CITIES_CACHE_KEY);
    if (raw) {
      const cached = JSON.parse(raw) as ApiCityRecord[];
      if (Array.isArray(cached) && cached.length > 0) return cached;
    }
  } catch {
    // Ignore parse error
  }

  throw new Error('تعذر تحميل قائمة المدن');
}

export async function fetchPrayerTimesByCityId(cityId: number): Promise<ApiPrayerTimesResponse> {
  const cacheKey = `${STORAGE_TIMINGS_PREFIX}${cityId}`;
  const path = `/api/v1/prayer-times?cityId=${encodeURIComponent(cityId)}`;

  let data = await safeFetchJson<ApiPrayerTimesResponse>(path, 4500);
  if (!data?.data?.timings?.length) {
    // Direct upstream fallback when static/preview origin or local proxy fails
    data = await safeFetchJson<ApiPrayerTimesResponse>(`${UPSTREAM_SALAH_BASE}${path}`, 5500);
  }

  if (data?.data?.timings?.length) {
    const tagged: ApiPrayerTimesResponse = {
      ...data,
      data: {
        ...data.data,
        timings: data.data.timings.map((t) => ({ ...t, source: 'habous-api' as const })),
      },
    };
    memoryTimingsCache.set(cacheKey, tagged.data.timings);
    try {
      localStorage.setItem(cacheKey, JSON.stringify(tagged));
    } catch {
      // Ignore storage quota error
    }
    return tagged;
  }

  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      return JSON.parse(raw) as ApiPrayerTimesResponse;
    }
  } catch {
    // Ignore parse error
  }

  throw new Error('تعذر تحميل مواقيت الصلاة');
}

async function fetchAlAdhanCalendarForCity(
  city: CityLocation,
  ymd: { year: number; month: number; day: number }
): Promise<ApiPrayerTimingDay[]> {
  const cacheKey = `${STORAGE_ALADHAN_PREFIX}${city.id}_${ymd.year}_${ymd.month}_${city.latitude.toFixed(2)}_${city.longitude.toFixed(2)}_${city.method}`;
  const method = mapPresetToAlAdhanMethod(city.method);
  const query = new URLSearchParams({
    year: String(ymd.year),
    month: String(ymd.month),
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    method: String(method),
    timezonestring: city.timeZone,
  }).toString();

  let res = await safeFetchJson<AlAdhanCalendarResponse>(`/api/v1/aladhan-calendar?${query}`, 4500);
  if (!res?.data?.length) {
    const directParams = new URLSearchParams({
      latitude: String(city.latitude),
      longitude: String(city.longitude),
      method: String(method),
      timezonestring: city.timeZone,
    }).toString();
    res = await safeFetchJson<AlAdhanCalendarResponse>(
      `${UPSTREAM_ALADHAN_BASE}/calendar/${ymd.year}/${ymd.month}?${directParams}`,
      5500
    );
  }

  if (res?.data?.length) {
    const normalized = normalizeAlAdhanCalendar(res.data);
    memoryTimingsCache.set(cacheKey, normalized);
    try {
      localStorage.setItem(cacheKey, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota error
    }
    return normalized;
  }

  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as ApiPrayerTimingDay[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore
  }

  throw new Error('تعذر تحميل مواقيت الصلاة من الخادم');
}

export async function fetchPrayerTimesForCity(
  city: CityLocation,
  now: Date = new Date()
): Promise<{ timings: ApiPrayerTimingDay[]; source: 'habous-api' | 'aladhan-api' }> {
  const ymd = getLocalYmd(now, city.timeZone);
  const dedupeKey = `${city.id}|${city.apiCityId ?? 'none'}|${ymd.year}-${ymd.month}-${ymd.day}|${city.latitude.toFixed(2)},${city.longitude.toFixed(2)}`;
  const existing = inFlightCityFetches.get(dedupeKey);
  if (existing) {
    return existing;
  }

  const run = (async (): Promise<{
    timings: ApiPrayerTimingDay[];
    source: 'habous-api' | 'aladhan-api';
  }> => {
    try {
      if (city.apiCityId !== undefined) {
        try {
          const habous = await fetchPrayerTimesByCityId(city.apiCityId);
          if (hasTimingForYmd(habous.data?.timings, ymd)) {
            return { timings: habous.data.timings, source: 'habous-api' };
          }
        } catch {
          // Fall through to AlAdhan Morocco Method 21 API before ever falling back to local math
        }
      }

      const aladhanTimings = await fetchAlAdhanCalendarForCity(city, ymd);
      return { timings: aladhanTimings, source: 'aladhan-api' };
    } finally {
      inFlightCityFetches.delete(dedupeKey);
    }
  })();

  inFlightCityFetches.set(dedupeKey, run);
  return run;
}
