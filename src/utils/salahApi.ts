export interface ApiCityRecord {
  id: number;
  arabicCityName: string;
  frenchCityName: string | null;
  ar: string;
  fr: string | null;
}

export interface ApiPrayerTimingDay {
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

const STORAGE_CITIES_CACHE_KEY = 'prayer_app_api_cities_v1';
const STORAGE_TIMINGS_PREFIX = 'prayer_app_api_timings_v1_';

async function safeFetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const raw = await res.text();
    const trimmed = raw.replace(/^\uFEFF/, '').trim();
    if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
      return null;
    }
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

export async function fetchApiHealth(): Promise<boolean> {
  const json = await safeFetchJson<{ status?: string }>('/api/v1/health');
  return json?.status === 'ok';
}

export async function fetchAvailableMoroccanCities(): Promise<ApiCityRecord[]> {
  const json = await safeFetchJson<{ cities?: ApiCityRecord[] }>('/api/v1/available-cities');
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
      if (Array.isArray(cached)) return cached;
    }
  } catch {
    // Ignore parse error
  }

  throw new Error('تعذر تحميل قائمة المدن');
}

export async function fetchPrayerTimesByCityId(cityId: number): Promise<ApiPrayerTimesResponse> {
  const cacheKey = `${STORAGE_TIMINGS_PREFIX}${cityId}`;
  const data = await safeFetchJson<ApiPrayerTimesResponse>(
    `/api/v1/prayer-times?cityId=${encodeURIComponent(cityId)}`
  );
  if (data?.data?.timings?.length) {
    try {
      localStorage.setItem(cacheKey, JSON.stringify(data));
    } catch {
      // Ignore storage quota error
    }
    return data;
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
