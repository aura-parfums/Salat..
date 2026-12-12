export interface SunnahFastingDay {
  isFasting: boolean;
  isMonday: boolean;
  isThursday: boolean;
  isWhiteDay: boolean;
  hijriDay: number | null;
  labelAr: string | null;
  dateKey: string;
}

export interface SunnahFastingStatus {
  today: SunnahFastingDay;
  tomorrow: SunnahFastingDay;
}

const fastingFmtCache = new Map<string, Intl.DateTimeFormat>();

function getFastingFmt(
  key: string,
  locale: string,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  let fmt = fastingFmtCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    if (fastingFmtCache.size > 32) fastingFmtCache.clear();
    fastingFmtCache.set(key, fmt);
  }
  return fmt;
}

function getHijriDayNumber(date: Date, timeZone: string): number | null {
  for (const locale of ['en-US-u-ca-islamic-umalqura', 'en-US-u-ca-islamic']) {
    try {
      const parts = getFastingFmt(`hijri:${locale}:${timeZone}`, locale, {
        day: 'numeric',
        timeZone,
      }).formatToParts(date);
      const dayVal = Number(parts.find((p) => p.type === 'day')?.value ?? '');
      if (Number.isFinite(dayVal) && dayVal >= 1 && dayVal <= 30) {
        return dayVal;
      }
    } catch {
      // Try next calendar identifier
    }
  }
  return null;
}

function getLocalDateKey(date: Date, timeZone: string): string {
  const parts = getFastingFmt(`ymd:${timeZone}`, 'en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? String(date.getFullYear());
  const m = parts.find((p) => p.type === 'month')?.value ?? String(date.getMonth() + 1).padStart(2, '0');
  const d = parts.find((p) => p.type === 'day')?.value ?? String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function evaluateFastingDay(
  date: Date,
  timeZone: string,
  overrideHijriDay?: number
): SunnahFastingDay {
  const weekday = getFastingFmt(`wd:${timeZone}`, 'en-US', {
    weekday: 'short',
    timeZone,
  }).format(date);

  const hijriDay =
    overrideHijriDay !== undefined && overrideHijriDay >= 1 && overrideHijriDay <= 30
      ? overrideHijriDay
      : getHijriDayNumber(date, timeZone);

  const isMonday = weekday === 'Mon';
  const isThursday = weekday === 'Thu';
  const isWhiteDay = hijriDay === 13 || hijriDay === 14 || hijriDay === 15;
  const isFasting = isMonday || isThursday || isWhiteDay;

  let labelAr: string | null = null;
  if (isFasting) {
    const parts: string[] = [];
    if (isMonday) parts.push('الاثنين');
    if (isThursday) parts.push('الخميس');
    if (isWhiteDay && hijriDay) parts.push(`الأيام البيض (${hijriDay} هـ)`);
    labelAr = `صيام ${parts.join(' و')}`;
  }

  return {
    isFasting,
    isMonday,
    isThursday,
    isWhiteDay,
    hijriDay,
    labelAr,
    dateKey: getLocalDateKey(date, timeZone),
  };
}

let cachedFasting: { key: string; value: SunnahFastingStatus } | null = null;

export function getSunnahFastingStatus(
  now: Date,
  timeZone: string,
  todayHijriDayOverride?: number,
  tomorrowHijriDayOverride?: number
): SunnahFastingStatus {
  const todayKey = getLocalDateKey(now, timeZone);
  const cacheKey = `${todayKey}|${timeZone}|${todayHijriDayOverride ?? ''}|${tomorrowHijriDayOverride ?? ''}`;
  if (cachedFasting && cachedFasting.key === cacheKey) {
    return cachedFasting.value;
  }

  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const value: SunnahFastingStatus = {
    today: evaluateFastingDay(now, timeZone, todayHijriDayOverride),
    tomorrow: evaluateFastingDay(tomorrow, timeZone, tomorrowHijriDayOverride),
  };
  cachedFasting = { key: cacheKey, value };
  return value;
}
