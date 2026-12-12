import { PrayerId } from './prayerService';

export const STORAGE_PRAYER_LOG_KEY = 'prayer_app_completed_v1';
export const STORAGE_QURAN_ACHIEVEMENTS_KEY = 'prayer_app_quran_achievements_v1';
export const STORAGE_UNLOCKED_BADGES_KEY = 'prayer_app_unlocked_badges_v1';
export const STORAGE_BEST_STREAK_KEY = 'prayer_app_best_streak_v1';

const OBLIGATORY_IDS: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

const WEEKDAY_SHORT_AR = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];
const WEEKDAY_FULL_AR = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

export type PrayerLogMap = Record<string, Record<string, boolean>>;

export interface QuranAchievementsSnapshot {
  completedSurahs: number[];
  readPages: number[];
  khatmahCount: number;
}

export interface DayCommitmentItem {
  dateKey: string;
  dayShortAr: string;
  dayFullAr: string;
  completedCount: number;
  isComplete: boolean;
  isToday: boolean;
}

export interface StreakMilestone {
  targetDays: number;
  titleAr: string;
  remainingDays: number;
  progressPct: number;
}

export interface PrayerStreakMetrics {
  currentStreakDays: number;
  bestStreakDays: number;
  totalFullDays: number;
  totalPrayersCompleted: number;
  todayCompletedCount: number;
  last7Days: DayCommitmentItem[];
  nextMilestone: StreakMilestone;
  rankTitleAr: string;
}

export type BadgeEmblem =
  | 'first-prayer'
  | 'full-day'
  | 'streak-3'
  | 'streak-7'
  | 'streak-14'
  | 'streak-30'
  | 'prayers-100'
  | 'quran-first'
  | 'quran-50pages'
  | 'quran-khatmah';

export interface AchievementBadge {
  id: string;
  category: 'prayer' | 'streak' | 'quran';
  titleAr: string;
  subtitleAr: string;
  unlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
  emblem: BadgeEmblem;
}

export interface AchievementsSummary {
  streak: PrayerStreakMetrics;
  quran: {
    completedSurahsCount: number;
    readPagesCount: number;
    khatmahCount: number;
  };
  badges: AchievementBadge[];
  unlockedCount: number;
  totalCount: number;
}

export function isPrayerDayComplete(dayMap?: Record<string, boolean>): boolean {
  if (!dayMap) return false;
  return OBLIGATORY_IDS.every((id) => Boolean(dayMap[id]));
}

export function countPrayerDayCompleted(dayMap?: Record<string, boolean>): number {
  if (!dayMap) return 0;
  return OBLIGATORY_IDS.filter((id) => Boolean(dayMap[id])).length;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getWeekdayIndex(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function loadQuranAchievementsSnapshot(): QuranAchievementsSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_QURAN_ACHIEVEMENTS_KEY);
    if (!raw) return { completedSurahs: [], readPages: [], khatmahCount: 0 };
    const parsed = JSON.parse(raw) as Partial<QuranAchievementsSnapshot>;
    return {
      completedSurahs: Array.isArray(parsed.completedSurahs) ? parsed.completedSurahs : [],
      readPages: Array.isArray(parsed.readPages) ? parsed.readPages : [],
      khatmahCount: typeof parsed.khatmahCount === 'number' ? parsed.khatmahCount : 0,
    };
  } catch {
    return { completedSurahs: [], readPages: [], khatmahCount: 0 };
  }
}

function loadStoredBestStreak(): number {
  try {
    const raw = localStorage.getItem(STORAGE_BEST_STREAK_KEY);
    if (!raw) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function saveBestStreak(days: number): void {
  try {
    localStorage.setItem(STORAGE_BEST_STREAK_KEY, String(days));
  } catch {
    // Ignore storage error
  }
}

export function getPrayerRankTitleAr(streakDays: number, totalFullDays: number): string {
  if (streakDays >= 30 || totalFullDays >= 60) return 'حافظ العهد والمواظبة';
  if (streakDays >= 14 || totalFullDays >= 25) return 'قلب معلّق بالمساجد';
  if (streakDays >= 7 || totalFullDays >= 10) return 'ثابت على الصلوات الخمس';
  if (streakDays >= 3 || totalFullDays >= 3) return 'مواظب على الصلاة';
  if (totalFullDays >= 1) return 'بداية يوم عامر بالصلاة';
  return 'خطواتك الأولى في الالتزام';
}

function getNextStreakMilestone(currentStreakDays: number): StreakMilestone {
  const milestones = [
    { targetDays: 3, titleAr: 'ثبات ٣ أيام متواصلة' },
    { targetDays: 7, titleAr: 'أسبوع من الطمأنينة' },
    { targetDays: 14, titleAr: 'قلب معلّق بالصلاة' },
    { targetDays: 30, titleAr: 'شهر كامل من المواظبة' },
    { targetDays: 60, titleAr: 'ثبات شهرين متواصلين' },
    { targetDays: 100, titleAr: 'مئة يوم من المحافظة' },
  ];

  for (const m of milestones) {
    if (currentStreakDays < m.targetDays) {
      return {
        targetDays: m.targetDays,
        titleAr: m.titleAr,
        remainingDays: m.targetDays - currentStreakDays,
        progressPct: Math.min(100, Math.round((currentStreakDays / m.targetDays) * 100)),
      };
    }
  }

  return {
    targetDays: 100,
    titleAr: 'مئة يوم من المحافظة',
    remainingDays: 0,
    progressPct: 100,
  };
}

export function computePrayerStreakMetrics(
  logs: PrayerLogMap,
  todayKey: string
): PrayerStreakMetrics {
  const allKeys = Object.keys(logs).sort();
  let totalFullDays = 0;
  let totalPrayersCompleted = 0;
  let longestRunInLogs = 0;
  let activeRun = 0;
  let prevCompleteKey: string | null = null;

  for (const key of allKeys) {
    const dayMap = logs[key];
    const count = countPrayerDayCompleted(dayMap);
    totalPrayersCompleted += count;

    if (count === 5) {
      totalFullDays += 1;
      if (prevCompleteKey && shiftDateKey(prevCompleteKey, 1) === key) {
        activeRun += 1;
      } else {
        activeRun = 1;
      }
      if (activeRun > longestRunInLogs) {
        longestRunInLogs = activeRun;
      }
      prevCompleteKey = key;
    }
  }

  // Current streak (counting today if complete, otherwise up to yesterday so streak stays alive during the day)
  let currentStreakDays = 0;
  let cursor = isPrayerDayComplete(logs[todayKey]) ? todayKey : shiftDateKey(todayKey, -1);
  for (let i = 0; i < 365; i++) {
    if (isPrayerDayComplete(logs[cursor])) {
      currentStreakDays += 1;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  const storedBest = loadStoredBestStreak();
  const bestStreakDays = Math.max(storedBest, longestRunInLogs, currentStreakDays);
  if (bestStreakDays > storedBest) {
    saveBestStreak(bestStreakDays);
  }

  // Last 7 days ending today (chronological order: 6 days ago -> today)
  const last7Days: DayCommitmentItem[] = [];
  for (let delta = -6; delta <= 0; delta++) {
    const dateKey = shiftDateKey(todayKey, delta);
    const dayIndex = getWeekdayIndex(dateKey);
    const completedCount = countPrayerDayCompleted(logs[dateKey]);
    last7Days.push({
      dateKey,
      dayShortAr: WEEKDAY_SHORT_AR[dayIndex] ?? '',
      dayFullAr: WEEKDAY_FULL_AR[dayIndex] ?? '',
      completedCount,
      isComplete: completedCount === 5,
      isToday: delta === 0,
    });
  }

  const todayCompletedCount = countPrayerDayCompleted(logs[todayKey]);

  return {
    currentStreakDays,
    bestStreakDays,
    totalFullDays,
    totalPrayersCompleted,
    todayCompletedCount,
    last7Days,
    nextMilestone: getNextStreakMilestone(currentStreakDays),
    rankTitleAr: getPrayerRankTitleAr(currentStreakDays, totalFullDays),
  };
}

export function buildAchievementsSummary(
  logs: PrayerLogMap,
  todayKey: string,
  quranOverride?: QuranAchievementsSnapshot
): AchievementsSummary {
  const streak = computePrayerStreakMetrics(logs, todayKey);
  const quranSnap = quranOverride ?? loadQuranAchievementsSnapshot();
  const completedSurahsCount = quranSnap.completedSurahs.length;
  const readPagesCount = quranSnap.readPages.length;
  const khatmahCount = quranSnap.khatmahCount;

  const badges: AchievementBadge[] = [
    {
      id: 'first-prayer',
      category: 'prayer',
      titleAr: 'بداية مباركة',
      subtitleAr: 'سجّل أول صلاة مكتوبة لك',
      unlocked: streak.totalPrayersCompleted >= 1,
      progressCurrent: Math.min(1, streak.totalPrayersCompleted),
      progressTarget: 1,
      emblem: 'first-prayer',
    },
    {
      id: 'full-day',
      category: 'prayer',
      titleAr: 'يوم عامر بالصلاة',
      subtitleAr: 'أتمّ الصلوات الخمس في يوم واحد',
      unlocked: streak.totalFullDays >= 1,
      progressCurrent: Math.min(1, streak.totalFullDays),
      progressTarget: 1,
      emblem: 'full-day',
    },
    {
      id: 'streak-3',
      category: 'streak',
      titleAr: 'ثبات ٣ أيام',
      subtitleAr: 'حافظ على الصلوات الخمس ٣ أيام متتالية',
      unlocked: streak.bestStreakDays >= 3,
      progressCurrent: Math.min(3, Math.max(streak.currentStreakDays, streak.bestStreakDays)),
      progressTarget: 3,
      emblem: 'streak-3',
    },
    {
      id: 'streak-7',
      category: 'streak',
      titleAr: 'أسبوع من الطمأنينة',
      subtitleAr: 'أتمّ ٧ أيام متواصلة من الصلوات الخمس',
      unlocked: streak.bestStreakDays >= 7,
      progressCurrent: Math.min(7, Math.max(streak.currentStreakDays, streak.bestStreakDays)),
      progressTarget: 7,
      emblem: 'streak-7',
    },
    {
      id: 'streak-14',
      category: 'streak',
      titleAr: 'قلب معلّق بالمساجد',
      subtitleAr: '١٤ يوماً متواصلاً من الالتزام بالصلاة',
      unlocked: streak.bestStreakDays >= 14,
      progressCurrent: Math.min(14, Math.max(streak.currentStreakDays, streak.bestStreakDays)),
      progressTarget: 14,
      emblem: 'streak-14',
    },
    {
      id: 'streak-30',
      category: 'streak',
      titleAr: 'شهر من المواظبة',
      subtitleAr: '٣٠ يوماً متواصلاً على الصلوات الخمس',
      unlocked: streak.bestStreakDays >= 30,
      progressCurrent: Math.min(30, Math.max(streak.currentStreakDays, streak.bestStreakDays)),
      progressTarget: 30,
      emblem: 'streak-30',
    },
    {
      id: 'prayers-100',
      category: 'prayer',
      titleAr: 'حافظ الصلوات',
      subtitleAr: 'إتمام ١٠٠ صلاة مفروضة مسجّلة',
      unlocked: streak.totalPrayersCompleted >= 100,
      progressCurrent: Math.min(100, streak.totalPrayersCompleted),
      progressTarget: 100,
      emblem: 'prayers-100',
    },
    {
      id: 'quran-first',
      category: 'quran',
      titleAr: 'أنيس القرآن',
      subtitleAr: 'إتمام أول سورة من كتاب الله',
      unlocked: completedSurahsCount >= 1 || khatmahCount >= 1,
      progressCurrent: Math.min(1, completedSurahsCount + khatmahCount),
      progressTarget: 1,
      emblem: 'quran-first',
    },
    {
      id: 'quran-50pages',
      category: 'quran',
      titleAr: 'مداوم على التلاوة',
      subtitleAr: 'قراءة ٥٠ صفحة أو إتمام ١٠ سور',
      unlocked: readPagesCount >= 50 || completedSurahsCount >= 10 || khatmahCount >= 1,
      progressCurrent:
        khatmahCount >= 1
          ? 50
          : Math.min(50, Math.max(readPagesCount, completedSurahsCount * 5)),
      progressTarget: 50,
      emblem: 'quran-50pages',
    },
    {
      id: 'quran-khatmah',
      category: 'quran',
      titleAr: 'نور الختمة',
      subtitleAr: 'إتمام ختمة كاملة للقرآن الكريم',
      unlocked: khatmahCount >= 1,
      progressCurrent: Math.min(1, khatmahCount),
      progressTarget: 1,
      emblem: 'quran-khatmah',
    },
  ];

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return {
    streak,
    quran: {
      completedSurahsCount,
      readPagesCount,
      khatmahCount,
    },
    badges,
    unlockedCount,
    totalCount: badges.length,
  };
}

function loadKnownUnlockedBadgeIds(): Set<string> | null {
  try {
    const raw = localStorage.getItem(STORAGE_UNLOCKED_BADGES_KEY);
    if (!raw) return null;
    const arr = JSON.parse(raw) as string[];
    return Array.isArray(arr) ? new Set(arr) : null;
  } catch {
    return null;
  }
}

function saveKnownUnlockedBadgeIds(ids: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_UNLOCKED_BADGES_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage error
  }
}

/**
 * Checks for badges that just transitioned to unlocked and persists the updated set.
 * Returns only the newly unlocked badges for celebration callouts.
 */
export function claimNewlyUnlockedBadges(badges: AchievementBadge[]): AchievementBadge[] {
  const existing = loadKnownUnlockedBadgeIds();
  const currentUnlocked = badges.filter((b) => b.unlocked);

  if (existing === null) {
    // First-time baseline: if there is only 1 unlocked badge (e.g. just completed first prayer),
    // celebrate it! If user already has historical multi-badge progress, seed silently except latest.
    const nextSet = new Set(currentUnlocked.map((b) => b.id));
    saveKnownUnlockedBadgeIds(nextSet);
    if (currentUnlocked.length <= 2) {
      return currentUnlocked;
    }
    return [];
  }

  const newlyUnlocked = currentUnlocked.filter((b) => !existing.has(b.id));
  if (newlyUnlocked.length > 0) {
    for (const b of newlyUnlocked) {
      existing.add(b.id);
    }
    saveKnownUnlockedBadgeIds(existing);
  }
  return newlyUnlocked;
}

export function formatStreakDaysAr(days: number): string {
  if (days <= 0) return '0 أيام';
  if (days === 1) return 'يوم واحد';
  if (days === 2) return 'يومان';
  if (days <= 10) return `${days} أيام`;
  return `${days} يوماً`;
}
