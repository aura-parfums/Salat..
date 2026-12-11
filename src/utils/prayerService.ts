import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  Madhab,
  PrayerTimes,
  Qibla,
} from 'adhan';
import { CalculationPreset, CityLocation } from '../data/cities';
import { ApiPrayerTimingDay } from './salahApi';

export type PrayerId = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface PrayerEntry {
  id: PrayerId;
  nameAr: string;
  time: Date;
  formatted12h: string;
  formatted24h: string;
  isObligatory: boolean;
}

export type CelestialPeriod = 'dawn' | 'noon' | 'afternoon' | 'sunset' | 'night';

export interface DailyPrayerSchedule {
  prayers: PrayerEntry[];
  nextPrayer: PrayerEntry;
  remainingSeconds: number;
  countdownFormatted: string;
  cycleProgress: number;
  celestialPeriod: CelestialPeriod;
  qiblaDegrees: number;
  qiblaExactDegrees: number;
  hijriDateAr: string;
  gregorianDateAr: string;
  localDateKey: string;
  todayHijriDay?: number;
  tomorrowHijriDay?: number;
  source: 'habous-api' | 'astronomical';
  lastThirdNightTime: Date;
  lastThirdNightFormatted: string;
}

function getCalculationParams(preset: CalculationPreset): CalculationParameters {
  switch (preset) {
    case 'morocco': {
      const params = CalculationMethod.MuslimWorldLeague();
      params.fajrAngle = 19;
      params.ishaAngle = 17;
      params.madhab = Madhab.Shafi;
      return params;
    }
    case 'ummAlQura':
      return CalculationMethod.UmmAlQura();
    case 'egyptian':
      return CalculationMethod.Egyptian();
    case 'dubai':
      return CalculationMethod.Dubai();
    case 'mwl':
    default:
      return CalculationMethod.MuslimWorldLeague();
  }
}

export function formatTime12hArabic(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const dayPeriod = parts.find((p) => p.type === 'dayPeriod')?.value ?? 'AM';
  const suffix = dayPeriod === 'AM' ? 'ص' : 'م';

  return `${hour}:${minute} ${suffix}`;
}

export function formatTime24h(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(date);
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  return [hours, minutes, seconds]
    .map((val) => String(val).padStart(2, '0'))
    .join(':');
}

function getDatePartsInTimeZone(date: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).formatToParts(date);

  return {
    year: Number(parts.find((p) => p.type === 'year')?.value ?? date.getFullYear()),
    month: Number(parts.find((p) => p.type === 'month')?.value ?? date.getMonth() + 1),
    day: Number(parts.find((p) => p.type === 'day')?.value ?? date.getDate()),
  };
}

/**
 * Convert a wall-clock HH:MM string on a specific YYYY-MM-DD date inside `timeZone`
 * into an exact UTC Date instant without timezone drift.
 */
function wallClockToDate(
  year: number,
  month: number,
  day: number,
  hhmm: string,
  timeZone: string
): Date {
  const [hourStr, minStr] = hhmm.split(':');
  const targetHour = Number(hourStr);
  const targetMinute = Number(minStr);

  // Start from a UTC guess and refine by comparing formatted parts in target timeZone
  const utcGuess = Date.UTC(year, month - 1, day, targetHour, targetMinute, 0);
  const guessDate = new Date(utcGuess);

  const tzParts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).formatToParts(guessDate);

  const tzY = Number(tzParts.find((p) => p.type === 'year')?.value ?? year);
  const tzM = Number(tzParts.find((p) => p.type === 'month')?.value ?? month);
  const tzD = Number(tzParts.find((p) => p.type === 'day')?.value ?? day);
  const tzH = Number(tzParts.find((p) => p.type === 'hour')?.value ?? targetHour) % 24;
  const tzMin = Number(tzParts.find((p) => p.type === 'minute')?.value ?? targetMinute);

  const actualAsUtc = Date.UTC(tzY, tzM - 1, tzD, tzH, tzMin, 0);
  const wantedAsUtc = Date.UTC(year, month - 1, day, targetHour, targetMinute, 0);
  const diffMs = wantedAsUtc - actualAsUtc;

  return new Date(utcGuess + diffMs);
}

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

export function calculateDailySchedule(
  city: CityLocation,
  now: Date,
  apiTimings?: ApiPrayerTimingDay[] | null
): DailyPrayerSchedule {
  const coordinates = new Coordinates(city.latitude, city.longitude);
  const params = getCalculationParams(city.method);

  const localParts = getDatePartsInTimeZone(now, city.timeZone);
  const todayLocalDate = new Date(localParts.year, localParts.month - 1, localParts.day);
  const tomorrowLocalDate = new Date(localParts.year, localParts.month - 1, localParts.day + 1);

  const todayTimes = new PrayerTimes(coordinates, todayLocalDate, params);
  const tomorrowTimes = new PrayerTimes(coordinates, tomorrowLocalDate, params);

  const buildEntry = (id: PrayerId, nameAr: string, time: Date, isObligatory: boolean): PrayerEntry => ({
    id,
    nameAr,
    time,
    formatted12h: formatTime12hArabic(time, city.timeZone),
    formatted24h: formatTime24h(time, city.timeZone),
    isObligatory,
  });

  // Match today & tomorrow from api-salah.vercel.app if available
  const findApiDay = (y: number, m: number, d: number): ApiPrayerTimingDay | undefined =>
    apiTimings?.find((entry) => {
      const mNum = MONTH_NAME_TO_NUMBER[entry.date.gregorian.month.toLowerCase()] ?? 0;
      return (
        entry.date.gregorian.year === y &&
        mNum === m &&
        entry.date.gregorian.day === d
      );
    });

  const todayApi = findApiDay(localParts.year, localParts.month, localParts.day);
  const tomorrowDateObj = new Date(Date.UTC(localParts.year, localParts.month - 1, localParts.day + 1));
  const tomorrowApi = findApiDay(
    tomorrowDateObj.getUTCFullYear(),
    tomorrowDateObj.getUTCMonth() + 1,
    tomorrowDateObj.getUTCDate()
  );

  let prayers: PrayerEntry[];
  let tomorrowFajrDate: Date;
  let hijriDateAr = '';
  let todayHijriDay: number | undefined;
  let tomorrowHijriDay: number | undefined;
  let source: 'habous-api' | 'astronomical' = 'astronomical';

  if (todayApi) {
    source = 'habous-api';
    const mk = (id: PrayerId, nameAr: string, hhmm: string, isObligatory: boolean): PrayerEntry => {
      const dt = wallClockToDate(localParts.year, localParts.month, localParts.day, hhmm, city.timeZone);
      return buildEntry(id, nameAr, dt, isObligatory);
    };

    prayers = [
      mk('fajr', 'الفجر', todayApi.prayers.fajr, true),
      mk('sunrise', 'الشروق', todayApi.prayers.sunrise, false),
      mk('dhuhr', 'الظهر', todayApi.prayers.dhuhr, true),
      mk('asr', 'العصر', todayApi.prayers.asr, true),
      mk('maghrib', 'المغرب', todayApi.prayers.maghrib, true),
      mk('isha', 'العشاء', todayApi.prayers.ishaa, true),
    ];

    tomorrowFajrDate = tomorrowApi
      ? wallClockToDate(
          tomorrowDateObj.getUTCFullYear(),
          tomorrowDateObj.getUTCMonth() + 1,
          tomorrowDateObj.getUTCDate(),
          tomorrowApi.prayers.fajr,
          city.timeZone
        )
      : tomorrowTimes.fajr;

    hijriDateAr = `${todayApi.date.hijri.day} ${todayApi.date.hijri.month} ${todayApi.date.hijri.year}`;
    todayHijriDay = Number(todayApi.date.hijri.day) || undefined;
    tomorrowHijriDay = tomorrowApi ? Number(tomorrowApi.date.hijri.day) || undefined : undefined;
  } else {
    prayers = [
      buildEntry('fajr', 'الفجر', todayTimes.fajr, true),
      buildEntry('sunrise', 'الشروق', todayTimes.sunrise, false),
      buildEntry('dhuhr', 'الظهر', todayTimes.dhuhr, true),
      buildEntry('asr', 'العصر', todayTimes.asr, true),
      buildEntry('maghrib', 'المغرب', todayTimes.maghrib, true),
      buildEntry('isha', 'العشاء', todayTimes.isha, true),
    ];
    tomorrowFajrDate = tomorrowTimes.fajr;

    try {
      hijriDateAr = new Intl.DateTimeFormat('ar-MA-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: city.timeZone,
      }).format(now);
    } catch {
      hijriDateAr = new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: city.timeZone,
      }).format(now);
    }
  }

  const nowMs = now.getTime();
  const nextIndex = prayers.findIndex((entry) => entry.time.getTime() > nowMs);
  let nextPrayer = nextIndex >= 0 ? prayers[nextIndex] : undefined;

  if (!nextPrayer) {
    nextPrayer = buildEntry('fajr', 'الفجر', tomorrowFajrDate, true);
  }

  let prevAnchorMs: number;
  if (nextIndex > 0) {
    prevAnchorMs = prayers[nextIndex - 1].time.getTime();
  } else if (nextIndex === 0) {
    const yesterdayDate = new Date(localParts.year, localParts.month - 1, localParts.day - 1);
    const yesterdayTimes = new PrayerTimes(coordinates, yesterdayDate, params);
    prevAnchorMs = yesterdayTimes.isha.getTime();
  } else {
    prevAnchorMs = prayers[prayers.length - 1]?.time.getTime() ?? nowMs - 3600_000;
  }

  const totalCycleMs = Math.max(60_000, nextPrayer.time.getTime() - prevAnchorMs);
  const elapsedCycleMs = Math.max(0, nowMs - prevAnchorMs);
  const cycleProgress = Math.min(1, Math.max(0.03, elapsedCycleMs / totalCycleMs));

  const remainingSeconds = Math.max(0, Math.floor((nextPrayer.time.getTime() - nowMs) / 1000));

  const gregorianDateAr = new Intl.DateTimeFormat('ar-MA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: city.timeZone,
  }).format(now);

  const localDateKey = `${localParts.year}-${String(localParts.month).padStart(2, '0')}-${String(localParts.day).padStart(2, '0')}`;

  const maghribMs =
    prayers.find((p) => p.id === 'maghrib')?.time.getTime() ?? todayTimes.maghrib.getTime();
  const nightDurationMs = Math.max(0, tomorrowFajrDate.getTime() - maghribMs);
  const lastThirdNightTime = new Date(maghribMs + Math.round((nightDurationMs * 2) / 3));
  const lastThirdNightFormatted = formatTime12hArabic(lastThirdNightTime, city.timeZone);

  const fajrMs = prayers.find((p) => p.id === 'fajr')?.time.getTime() ?? 0;
  const sunriseMs = prayers.find((p) => p.id === 'sunrise')?.time.getTime() ?? 0;
  const asrMs = prayers.find((p) => p.id === 'asr')?.time.getTime() ?? 0;
  const ishaMs = prayers.find((p) => p.id === 'isha')?.time.getTime() ?? 0;

  let celestialPeriod: CelestialPeriod = 'night';
  if (nowMs < fajrMs || nowMs >= ishaMs) {
    celestialPeriod = 'night';
  } else if (nowMs < sunriseMs + 40 * 60 * 1000) {
    celestialPeriod = 'dawn';
  } else if (nowMs < asrMs) {
    celestialPeriod = 'noon';
  } else if (nowMs < maghribMs - 25 * 60 * 1000) {
    celestialPeriod = 'afternoon';
  } else {
    celestialPeriod = 'sunset';
  }

  const rawQibla = Qibla(coordinates);

  return {
    prayers,
    nextPrayer,
    remainingSeconds,
    countdownFormatted: formatCountdown(remainingSeconds),
    cycleProgress,
    celestialPeriod,
    qiblaDegrees: Math.round(rawQibla),
    qiblaExactDegrees: Math.round(rawQibla * 10) / 10,
    hijriDateAr,
    gregorianDateAr,
    localDateKey,
    todayHijriDay,
    tomorrowHijriDay,
    source,
    lastThirdNightTime,
    lastThirdNightFormatted,
  };
}

export const MOSQUE_IMAGES: Record<'dawn' | 'noon' | 'afternoon' | 'sunset' | 'night', string> = {
  dawn: '/src/assets/images/mosque_fajr_dawn_1796943976518.jpg',
  noon: '/src/assets/images/mosque_dhuhr_noon_1796943976038.jpg',
  afternoon: '/src/assets/images/mosque_asr_afternoon_1796943976038.jpg',
  sunset: '/src/assets/images/mosque_sunset_hero_1796942301475.jpg',
  night: '/src/assets/images/mosque_isha_night_1796943976480.jpg',
};

export function getMosqueImageForPrayer(prayerId: PrayerId): { src: string; alt: string } {
  switch (prayerId) {
    case 'fajr':
    case 'sunrise':
      return {
        src: MOSQUE_IMAGES.dawn,
        alt: 'مسجد الحسن الثاني عند الفجر والشروق',
      };
    case 'dhuhr':
      return {
        src: MOSQUE_IMAGES.noon,
        alt: 'مسجد الحسن الثاني في وضح النهار وقت الظهر',
      };
    case 'asr':
      return {
        src: MOSQUE_IMAGES.afternoon,
        alt: 'مسجد الحسن الثاني وقت العصر',
      };
    case 'maghrib':
      return {
        src: MOSQUE_IMAGES.sunset,
        alt: 'مسجد الحسن الثاني عند غروب الشمس وقت المغرب',
      };
    case 'isha':
    default:
      return {
        src: MOSQUE_IMAGES.night,
        alt: 'مسجد الحسن الثاني ليلاً وقت العشاء',
      };
  }
}

export function getCurrentMosqueImage(
  schedule: DailyPrayerSchedule,
  now: Date
): { src: string; alt: string } {
  const nowMs = now.getTime();
  const findTime = (id: PrayerId) =>
    schedule.prayers.find((p) => p.id === id)?.time.getTime() ?? 0;

  const fajrMs = findTime('fajr');
  const sunriseMs = findTime('sunrise');
  const asrMs = findTime('asr');
  const maghribMs = findTime('maghrib');
  const ishaMs = findTime('isha');

  if (nowMs < fajrMs || nowMs >= ishaMs) {
    return getMosqueImageForPrayer('isha');
  }
  if (nowMs < sunriseMs + 40 * 60 * 1000) {
    return getMosqueImageForPrayer('fajr');
  }
  if (nowMs < asrMs) {
    return getMosqueImageForPrayer('dhuhr');
  }
  if (nowMs < maghribMs - 25 * 60 * 1000) {
    return getMosqueImageForPrayer('asr');
  }
  if (nowMs < ishaMs) {
    return getMosqueImageForPrayer('maghrib');
  }

  return getMosqueImageForPrayer(schedule.nextPrayer.id);
}
