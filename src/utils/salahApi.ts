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

export async function fetchApiHealth(): Promise<boolean> {
  try {
    const res = await fetch('/api/v1/health');
    if (!res.ok) return false;
    const json = (await res.json()) as { status?: string };
    return json.status === 'ok';
  } catch {
    return false;
  }
}

export async function fetchAvailableMoroccanCities(): Promise<ApiCityRecord[]> {
  const res = await fetch('/api/v1/available-cities');
  if (!res.ok) {
    throw new Error('تعذر تحميل قائمة المدن');
  }
  const json = (await res.json()) as { cities?: ApiCityRecord[] };
  return Array.isArray(json.cities) ? json.cities : [];
}

export async function fetchPrayerTimesByCityId(cityId: number): Promise<ApiPrayerTimesResponse> {
  const res = await fetch(`/api/v1/prayer-times?cityId=${encodeURIComponent(cityId)}`);
  if (!res.ok) {
    throw new Error('تعذر تحميل مواقيت الصلاة');
  }
  return (await res.json()) as ApiPrayerTimesResponse;
}
