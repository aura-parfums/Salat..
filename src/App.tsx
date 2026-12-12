import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CITIES, CityLocation, DEFAULT_CITY } from './data/cities';
import { getDailyHadithIndex, HADITHS } from './data/hadiths';
import { calculateDailySchedule, MOSQUE_IMAGES, PrayerEntry, PrayerId } from './utils/prayerService';
import { adhanAudio } from './utils/adhanAudio';
import { quranAudio } from './utils/quranAudio';
import { ApiPrayerTimingDay, fetchPrayerTimesByCityId } from './utils/salahApi';
import { HomeScreen } from './components/HomeScreen';
import type { PendingPrayerLock } from './components/ReminderScreen';
import type { RewardState } from './components/PrayerRewardModal';
import { AppTab, BottomNav } from './components/BottomNav';
import { SplashScreen } from './components/SplashScreen';
import { OfflineIndicator } from './components/PWAInstallBanner';
import type { AdhkarScreenTab } from './components/AdhkarScreen';
import { QuranMiniPlayerBar } from './components/QuranMiniPlayerBar';
import { TasbihMiniWidget } from './components/TasbihMiniWidget';
import { MihrabPinIcon } from './components/SalatIcons';
import {
  getKhatmahRewardState,
  getSurahRewardState,
  QuranRewardState,
} from './data/quranRewards';
import { getSunnahFastingStatus } from './utils/sunnahFasting';
import {
  showAdhanNotification,
  showReminderNotification,
} from './utils/notificationService';
import {
  loadSalatSettings,
  SalatSettings,
  saveSalatSettings,
} from './utils/salatSettings';
import { triggerHaptic } from './utils/haptics';
import { uiSounds } from './utils/uiSounds';
import { tasbihStore } from './utils/tasbihStore';
import {
  buildAchievementsSummary,
  claimNewlyUnlockedBadges,
  countPrayerDayCompleted,
} from './utils/achievementsEngine';

const QuranScreen = lazy(() =>
  import('./components/QuranScreen').then((m) => ({ default: m.QuranScreen }))
);
const AdhkarScreen = lazy(() =>
  import('./components/AdhkarScreen').then((m) => ({ default: m.AdhkarScreen }))
);
const SettingsScreen = lazy(() =>
  import('./components/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const WebsitePortal = lazy(() =>
  import('./components/WebsitePortal').then((m) => ({ default: m.WebsitePortal }))
);
const CitySelectorModal = lazy(() =>
  import('./components/CitySelectorModal').then((m) => ({ default: m.CitySelectorModal }))
);
const HadithModal = lazy(() =>
  import('./components/HadithModal').then((m) => ({ default: m.HadithModal }))
);
const DevPreviewModal = lazy(() =>
  import('./components/DevPreviewModal').then((m) => ({ default: m.DevPreviewModal }))
);
const AdhanScreen = lazy(() =>
  import('./components/AdhanScreen').then((m) => ({ default: m.AdhanScreen }))
);
const ReminderScreen = lazy(() =>
  import('./components/ReminderScreen').then((m) => ({ default: m.ReminderScreen }))
);
const PrayerRewardModal = lazy(() =>
  import('./components/PrayerRewardModal').then((m) => ({ default: m.PrayerRewardModal }))
);

const EMPTY_COMPLETED_MAP: Record<string, boolean> = {};

function getQuickLocalDateKey(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone,
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local date
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
const QuranRewardModal = lazy(() =>
  import('./components/QuranRewardModal').then((m) => ({ default: m.QuranRewardModal }))
);
const AchievementsModal = lazy(() =>
  import('./components/AchievementsModal').then((m) => ({ default: m.AchievementsModal }))
);

function TabFallback() {
  return (
    <div className="w-full py-20 flex items-center justify-center text-xs font-medium text-[#6B5D4D] dark:text-[#98A0B0]">
      جارٍ التحميل...
    </div>
  );
}

const STORAGE_CITY_KEY = 'prayer_app_city_v1';
const STORAGE_THEME_KEY = 'prayer_app_theme_v1';
const STORAGE_LOG_KEY = 'prayer_app_completed_v1';
const STORAGE_LOCKS_KEY = 'prayer_app_pending_locks_v1';
const STORAGE_REPEAT_KEY = 'prayer_app_active_repeat_v1';

const OBLIGATORY_IDS: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_ORDER: Record<PrayerId, number> = {
  fajr: 0,
  sunrise: 1,
  dhuhr: 2,
  asr: 3,
  maghrib: 4,
  isha: 5,
};

function countDayCompleted(dayMap?: Record<string, boolean>): number {
  return countPrayerDayCompleted(dayMap);
}

function pruneOldLogs(
  logs: Record<string, Record<string, boolean>>
): Record<string, Record<string, boolean>> {
  const sortedKeys = Object.keys(logs).sort();
  if (sortedKeys.length <= 60) return logs;
  const keepKeys = new Set(sortedKeys.slice(-60));
  const pruned: Record<string, Record<string, boolean>> = {};
  for (const key of keepKeys) {
    pruned[key] = logs[key];
  }
  return pruned;
}

function loadSavedCity(): CityLocation {
  try {
    const raw = localStorage.getItem(STORAGE_CITY_KEY);
    if (!raw) return DEFAULT_CITY;
    const parsed = JSON.parse(raw) as CityLocation;
    if (parsed && typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') {
      if (parsed.apiCityId === undefined) {
        const match = CITIES.find((c) => c.id === parsed.id);
        if (match?.apiCityId !== undefined) {
          return { ...parsed, apiCityId: match.apiCityId };
        }
      }
      return parsed;
    }
    const found = CITIES.find((c) => c.id === parsed?.id);
    return found ?? DEFAULT_CITY;
  } catch {
    return DEFAULT_CITY;
  }
}

function loadSavedTheme(): 'dark' | 'light' {
  try {
    const raw = localStorage.getItem(STORAGE_THEME_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function loadSavedLogs(): Record<string, Record<string, boolean>> {
  try {
    const raw = localStorage.getItem(STORAGE_LOG_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, Record<string, boolean>>;
  } catch {
    return {};
  }
}

function loadSavedPendingLocks(): PendingPrayerLock[] {
  try {
    const raw = localStorage.getItem(STORAGE_LOCKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PendingPrayerLock[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface ActiveRepeatPrayer {
  key: string;
  dateKey: string;
  prayerId: PrayerId;
  prayerNameAr: string;
  time24h: string;
  triggeredAt: number;
  lastNotifiedAt: number;
  repeatCount: number;
}

function loadSavedRepeatPrayer(): ActiveRepeatPrayer | null {
  try {
    const raw = localStorage.getItem(STORAGE_REPEAT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveRepeatPrayer>;
    if (
      parsed &&
      typeof parsed.key === 'string' &&
      typeof parsed.dateKey === 'string' &&
      typeof parsed.prayerId === 'string' &&
      typeof parsed.prayerNameAr === 'string' &&
      typeof parsed.time24h === 'string' &&
      typeof parsed.triggeredAt === 'number' &&
      typeof parsed.lastNotifiedAt === 'number'
    ) {
      return {
        key: parsed.key,
        dateKey: parsed.dateKey,
        prayerId: parsed.prayerId,
        prayerNameAr: parsed.prayerNameAr,
        time24h: parsed.time24h,
        triggeredAt: parsed.triggeredAt,
        lastNotifiedAt: parsed.lastNotifiedAt,
        repeatCount: typeof parsed.repeatCount === 'number' ? parsed.repeatCount : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [city, setCity] = useState<CityLocation>(loadSavedCity);
  const [theme, setTheme] = useState<'dark' | 'light'>(loadSavedTheme);
  const [now, setNow] = useState<Date>(() => new Date());
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [apiTimings, setApiTimings] = useState<ApiPrayerTimingDay[] | null>(null);

  // Silent background Focus state: Adhan overlay & persistent pending prayer locks + repeat reminder state
  const [activeAdhanPrayer, setActiveAdhanPrayer] = useState<PendingPrayerLock | null>(null);
  const [pendingLocks, setPendingLocks] = useState<PendingPrayerLock[]>(loadSavedPendingLocks);
  const [activeRepeatPrayer, setActiveRepeatPrayer] = useState<ActiveRepeatPrayer | null>(
    loadSavedRepeatPrayer
  );

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [adhkarInitialTab, setAdhkarInitialTab] = useState<AdhkarScreenTab | undefined>(undefined);
  const [isQuranAudioActive, setIsQuranAudioActive] = useState<boolean>(
    () => quranAudio.getSnapshot().status !== 'idle'
  );
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [hadithModalOpen, setHadithModalOpen] = useState(false);
  const [settings, setSettings] = useState<SalatSettings>(loadSalatSettings);
  const [devPreviewOpen, setDevPreviewOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('test') === '1';
  });
  const [hadithIndex, setHadithIndex] = useState<number>(() =>
    getDailyHadithIndex(getQuickLocalDateKey(city.timeZone))
  );
  const [activeReward, setActiveReward] = useState<RewardState | null>(null);
  const [achievementsModalOpen, setAchievementsModalOpen] = useState(false);
  const [devQuranReward, setDevQuranReward] = useState<QuranRewardState | null>(null);
  const [devForceLockPreview, setDevForceLockPreview] = useState(false);
  const [previewMobileApp, setPreviewMobileApp] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('mode') === 'app') return true;
    const isStandalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    return isStandalone && sp.get('mode') !== 'web';
  });

  const isAndroidNativeShell =
    typeof window !== 'undefined' && Boolean((window as { SalatNative?: unknown }).SalatNative);
  const useNativeAppShell = isAndroidNativeShell || previewMobileApp;

  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const native = (
      window as { SalatNative?: { consumeShouldShowSplash?: () => boolean } }
    ).SalatNative;
    if (native?.consumeShouldShowSplash) {
      try {
        return Boolean(native.consumeShouldShowSplash());
      } catch {
        return false;
      }
    }
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('mode') === 'app') return true;
    const isStandalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    return isStandalone && sp.get('mode') !== 'web';
  });
  const [completedByDate, setCompletedByDate] = useState<Record<string, Record<string, boolean>>>(
    loadSavedLogs
  );

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  const handleUpdateSettings = useCallback((next: SalatSettings) => {
    setSettings(next);
    saveSalatSettings(next);
    if (next.reminderMode === 'repeat_reminder') {
      setActiveAdhanPrayer(null);
      setPendingLocks([]);
    } else {
      setActiveRepeatPrayer(null);
    }
    const nativeBridge = (window as { SalatNative?: { syncSettings?: (s: string) => void } })
      .SalatNative;
    nativeBridge?.syncSettings?.(JSON.stringify(next));
  }, []);

  // Sync Lite Mode CSS class for low-end / very weak phones
  useEffect(() => {
    document.documentElement.classList.toggle('lite-mode', Boolean(settings.liteMode));
  }, [settings.liteMode]);

  // Track background Quran playback so QuranScreen stays mounted only when active or playing
  useEffect(() => {
    return quranAudio.subscribe((snap) => {
      setIsQuranAudioActive(snap.status !== 'idle');
    });
  }, []);

  // Sync Android Home Screen Tasbih Widget state on startup and resume
  useEffect(() => {
    tasbihStore.syncFromNativeWidget();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tasbihStore.syncFromNativeWidget();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Ensure Android shell always receives current settings (including default strict_lock) and logs on startup
  useEffect(() => {
    const nativeBridge = (
      window as {
        SalatNative?: {
          syncSettings?: (s: string) => void;
          syncCompleted?: (c: string) => void;
        };
      }
    ).SalatNative;
    if (!nativeBridge) return;
    try {
      nativeBridge.syncSettings?.(JSON.stringify(loadSalatSettings()));
      const logsRaw = localStorage.getItem(STORAGE_LOG_KEY);
      if (logsRaw) nativeBridge.syncCompleted?.(logsRaw);
    } catch {
      // Ignore bridge error
    }
  }, []);

  // Sync native Android confirmations and display PrayerRewardModal immediately
  const scheduleDateKeyRef = useRef<string>('');
  const syncFromNativeConfirmations = useCallback((confirmedItems?: Array<{ dateKey: string; prayerId: PrayerId }>) => {
    const win = window as {
      __salatPendingRewardConfirmations?: Array<{ dateKey: string; prayerId: PrayerId }>;
    };
    const items =
      confirmedItems && confirmedItems.length > 0
        ? confirmedItems
        : Array.isArray(win.__salatPendingRewardConfirmations)
        ? win.__salatPendingRewardConfirmations
        : [];
    win.__salatPendingRewardConfirmations = [];

    const freshLogs = loadSavedLogs();
    setCompletedByDate(freshLogs);
    setPendingLocks(loadSavedPendingLocks());

    if (items.length === 0) return;
    const latest = items[items.length - 1];
    const targetDateKey = scheduleDateKeyRef.current || latest.dateKey;
    const dayMap = freshLogs[targetDateKey] ?? {};
    const nextCount = countDayCompleted(dayMap);
    const nextSummary = buildAchievementsSummary(freshLogs, targetDateKey);
    const newlyUnlockedBadges = claimNewlyUnlockedBadges(nextSummary.badges);

    const prayerNames: Record<PrayerId, string> = {
      fajr: 'الفجر',
      sunrise: 'الشروق',
      dhuhr: 'الظهر',
      asr: 'العصر',
      maghrib: 'المغرب',
      isha: 'العشاء',
    };
    const prayerNameAr = prayerNames[latest.prayerId] ?? 'الصلاة';

    if (nextCount === 5) {
      triggerHaptic('milestone');
      uiSounds.playFullDayCelebrationSound();
      setActiveReward({
        type: 'full-day',
        prayerId: latest.prayerId,
        prayerNameAr,
        completedCount: 5,
        streakDays: nextSummary.streak.currentStreakDays,
        bestStreakDays: nextSummary.streak.bestStreakDays,
        totalFullDays: nextSummary.streak.totalFullDays,
        totalPrayersCompleted: nextSummary.streak.totalPrayersCompleted,
        last7Days: nextSummary.streak.last7Days,
        nextMilestone: nextSummary.streak.nextMilestone,
        newlyUnlockedBadges,
      });
    } else {
      if (newlyUnlockedBadges.length > 0) {
        triggerHaptic('milestone');
        uiSounds.playHonorRankUpSound();
      } else {
        triggerHaptic('success');
        uiSounds.playPrayerCheckSound();
      }
      setActiveReward({
        type: 'single',
        prayerId: latest.prayerId,
        prayerNameAr,
        completedCount: nextCount,
        streakDays: nextSummary.streak.currentStreakDays,
        bestStreakDays: nextSummary.streak.bestStreakDays,
        totalFullDays: nextSummary.streak.totalFullDays,
        totalPrayersCompleted: nextSummary.streak.totalPrayersCompleted,
        last7Days: nextSummary.streak.last7Days,
        nextMilestone: nextSummary.streak.nextMilestone,
        newlyUnlockedBadges,
      });
    }
  }, []);

  useEffect(() => {
    // Consume any native confirmation that arrived right before React mounted
    syncFromNativeConfirmations();

    const handleNativeSynced = (e: Event) => {
      const detail = (e as CustomEvent<Array<{ dateKey: string; prayerId: PrayerId }>>).detail;
      syncFromNativeConfirmations(Array.isArray(detail) ? detail : undefined);
    };
    window.addEventListener('salat-native-synced', handleNativeSynced);
    return () => {
      window.removeEventListener('salat-native-synced', handleNativeSynced);
    };
  }, [syncFromNativeConfirmations]);

  // Secret keyboard shortcut Ctrl+Shift+T (or Cmd+Shift+T) to open private developer test panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setDevPreviewOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const schedule = useMemo(
    () => calculateDailySchedule(city, now, apiTimings),
    [city, now, apiTimings]
  );
  scheduleDateKeyRef.current = schedule.localDateKey;

  // Fetch official Habous prayer timings from api-salah.vercel.app proxy (renews cleanly on city or day change)
  useEffect(() => {
    if (city.apiCityId === undefined) {
      setApiTimings(null);
      return;
    }

    let active = true;
    void fetchPrayerTimesByCityId(city.apiCityId)
      .then((res) => {
        if (!active) return;
        setApiTimings(res.data?.timings ?? null);
      })
      .catch(() => {
        if (!active) return;
        setApiTimings(null);
      });

    return () => {
      active = false;
    };
  }, [city.apiCityId, schedule.localDateKey]);

  // Daily automatic renewal when local calendar date flips (Hadith, stale repeat alerts, in-memory trigger cache)
  const prevDateKeyRef = useRef<string>(schedule.localDateKey);
  useEffect(() => {
    if (prevDateKeyRef.current !== schedule.localDateKey) {
      prevDateKeyRef.current = schedule.localDateKey;
      setHadithIndex(getDailyHadithIndex(schedule.localDateKey));
      setActiveRepeatPrayer((prev) =>
        prev && prev.dateKey !== schedule.localDateKey ? null : prev
      );
      triggeredKeysRef.current.clear();
      triggeredAlertsRef.current.clear();
    }
  }, [schedule.localDateKey]);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  const locksMountedRef = useRef(false);
  // Persist Focus Lock queue & Repeat Reminder state across page reloads
  useEffect(() => {
    if (!locksMountedRef.current) {
      locksMountedRef.current = true;
      return;
    }
    try {
      localStorage.setItem(STORAGE_LOCKS_KEY, JSON.stringify(pendingLocks));
    } catch {
      // Ignore storage error
    }
  }, [pendingLocks]);

  const repeatMountedRef = useRef(false);
  useEffect(() => {
    if (!repeatMountedRef.current) {
      repeatMountedRef.current = true;
      return;
    }
    try {
      if (activeRepeatPrayer) {
        localStorage.setItem(STORAGE_REPEAT_KEY, JSON.stringify(activeRepeatPrayer));
      } else {
        localStorage.removeItem(STORAGE_REPEAT_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }, [activeRepeatPrayer]);

  // Smooth heartbeat clock (pauses when tab is hidden) + exact midnight wakeup + visibility refresh
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setNow(new Date());
    }, 30_000);

    // Compute ms until local midnight so daily renewal fires promptly even if app stays open
    let midnightTimerId: number | null = null;
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone: city.timeZone,
      }).formatToParts(new Date());
      const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
      const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
      const ss = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
      const secsLeftToday = Math.max(2, 86400 - (hh * 3600 + mm * 60 + ss) + 1);
      midnightTimerId = window.setTimeout(() => {
        setNow(new Date());
      }, secsLeftToday * 1000);
    } catch {
      // Fallback ignored; 20s heartbeat still refreshes midnight cleanly
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(id);
      if (midnightTimerId !== null) window.clearTimeout(midnightTimerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [city.timeZone, schedule.localDateKey]);

  // Silently unlock background audio on the user's first interaction
  useEffect(() => {
    if (audioUnlocked) return;
    const handleFirstGesture = () => {
      void adhanAudio.unlock().then((ok) => {
        if (ok) setAudioUnlocked(true);
      });
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [audioUnlocked]);

  // Exact millisecond trigger at the upcoming prayer time so Adhan/Alert fires promptly even with 20s heartbeat
  useEffect(() => {
    const delayMs = schedule.nextPrayer.time.getTime() - Date.now() + 80;
    if (delayMs <= 0 || delayMs > 25_000) return;
    const timerId = window.setTimeout(() => {
      setNow(new Date());
    }, delayMs);
    return () => window.clearTimeout(timerId);
  }, [schedule.nextPrayer.time]);

  // Sync exact calculated/Habous prayer times & city to Android native alarms + home widget
  useEffect(() => {
    const native = (
      window as {
        SalatNative?: {
          syncCity?: (c: string) => void;
          syncUpcomingSchedule?: (s: string) => void;
        };
      }
    ).SalatNative;
    if (!native) return;

    try {
      native.syncCity?.(JSON.stringify(city));
      if (native.syncUpcomingSchedule) {
        const todayDate = new Date();
        const tomorrowDate = new Date(todayDate.getTime() + 24 * 60 * 60 * 1000);
        const todaySched = calculateDailySchedule(city, todayDate, apiTimings);
        const tomorrowSched = calculateDailySchedule(city, tomorrowDate, apiTimings);

        const entries = [
          ...todaySched.prayers
            .filter((p) => p.isObligatory)
            .map((p) => ({
              id: p.id,
              nameAr: p.nameAr,
              triggerAtMs: p.time.getTime(),
              time24h: p.formatted24h,
              dateKey: todaySched.localDateKey,
            })),
          ...tomorrowSched.prayers
            .filter((p) => p.isObligatory)
            .map((p) => ({
              id: p.id,
              nameAr: p.nameAr,
              triggerAtMs: p.time.getTime(),
              time24h: p.formatted24h,
              dateKey: tomorrowSched.localDateKey,
            })),
        ];

        native.syncUpcomingSchedule(
          JSON.stringify({
            cityId: city.id,
            prayers: entries,
          })
        );
      }
    } catch {
      // Ignore bridge error
    }
  }, [city, apiTimings, schedule.localDateKey]);

  const enqueueLock = useCallback((lockItem: PendingPrayerLock) => {
    setPendingLocks((prev) => {
      if (prev.some((item) => item.key === lockItem.key)) {
        return prev;
      }
      const next = [...prev, lockItem];
      // Always sort chronologically (dateKey ascending, then Fajr -> Isha order)
      next.sort((a, b) => {
        if (a.dateKey !== b.dateKey) {
          return a.dateKey.localeCompare(b.dateKey);
        }
        return (PRAYER_ORDER[a.prayerId] ?? 0) - (PRAYER_ORDER[b.prayerId] ?? 0);
      });
      return next;
    });
  }, []);

  const triggerPrayerArrival = useCallback(
    (prayer: PrayerEntry, options?: { forceLock?: boolean }) => {
      if (!prayer.isObligatory) return;
      quranAudio.stop();
      setShowSplash(false);
      const key = `${schedule.localDateKey}-${prayer.id}`;

      if (settings.reminderMode === 'repeat_reminder' && !options?.forceLock) {
        const nowTs = Date.now();
        setActiveRepeatPrayer({
          key,
          dateKey: schedule.localDateKey,
          prayerId: prayer.id,
          prayerNameAr: prayer.nameAr,
          time24h: prayer.formatted24h,
          triggeredAt: nowTs,
          lastNotifiedAt: nowTs,
          repeatCount: 0,
        });
        void showAdhanNotification({
          prayerId: prayer.id,
          prayerNameAr: prayer.nameAr,
          cityNameAr: city.nameAr,
          time24h: prayer.formatted24h,
          dateKey: schedule.localDateKey,
        });
        return;
      }

      const lockItem: PendingPrayerLock = {
        key,
        dateKey: schedule.localDateKey,
        prayerId: prayer.id,
        prayerNameAr: prayer.nameAr,
        time24h: prayer.formatted24h,
        triggeredAt: Date.now(),
      };
      enqueueLock(lockItem);
      setActiveAdhanPrayer(lockItem);
      void showAdhanNotification({
        prayerId: prayer.id,
        prayerNameAr: prayer.nameAr,
        cityNameAr: city.nameAr,
        time24h: prayer.formatted24h,
        dateKey: schedule.localDateKey,
      });
    },
    [enqueueLock, schedule.localDateKey, city.nameAr, settings.reminderMode]
  );

  // Schedule an exact timeout for the next prayer so background tabs trigger immediately at Adhan time
  useEffect(() => {
    const msUntilNext = schedule.nextPrayer.time.getTime() - Date.now();
    if (msUntilNext <= 0 || msUntilNext > 24 * 60 * 60 * 1000) return;

    const timerId = window.setTimeout(() => {
      setNow(new Date());
    }, msUntilNext + 50);

    return () => window.clearTimeout(timerId);
  }, [schedule.nextPrayer.id, schedule.nextPrayer.time]);

  // Listen to Service Worker notification clicks/actions & URL query launch actions
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const actionParam = params.get('action');
      const adhanParam = params.get('adhan') as PrayerId | null;
      const dateKeyParam = params.get('dateKey');
      if (actionParam === 'confirm' && adhanParam && OBLIGATORY_IDS.includes(adhanParam)) {
        const targetDateKey = dateKeyParam || scheduleDateKeyRef.current;
        setShowSplash(false);
        setActiveAdhanPrayer(null);
        setPendingLocks((prev) => prev.filter((item) => item.prayerId !== adhanParam));
        setActiveRepeatPrayer((prev) => (prev?.prayerId === adhanParam ? null : prev));
        if (targetDateKey) {
          setCompletedByDate((prevLogs) => {
            const prevDayMap = prevLogs[targetDateKey] ?? {};
            const updatedDayMap = { ...prevDayMap, [adhanParam]: true };
            const updatedLogs = pruneOldLogs({ ...prevLogs, [targetDateKey]: updatedDayMap });
            try {
              localStorage.setItem(STORAGE_LOG_KEY, JSON.stringify(updatedLogs));
            } catch {
              // Ignore storage error
            }
            return updatedLogs;
          });
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // Ignore URL parse error
    }

    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        action?: string;
        prayer?: { prayerId?: PrayerId; prayerNameAr?: string; dateKey?: string };
      };
      if (payload?.type !== 'ADHAN_NOTIFICATION_ACTION') return;
      setShowSplash(false);
      if (payload.action === 'confirm' && payload.prayer?.prayerId) {
        const pid = payload.prayer.prayerId;
        const targetDateKey = payload.prayer.dateKey || scheduleDateKeyRef.current;
        setActiveAdhanPrayer(null);
        setPendingLocks((prev) => prev.filter((item) => item.prayerId !== pid));
        setActiveRepeatPrayer((prev) => (prev?.prayerId === pid ? null : prev));

        if (targetDateKey) {
          setCompletedByDate((prevLogs) => {
            const prevDayMap = prevLogs[targetDateKey] ?? {};
            const updatedDayMap = { ...prevDayMap, [pid]: true };
            const updatedLogs = pruneOldLogs({ ...prevLogs, [targetDateKey]: updatedDayMap });
            try {
              localStorage.setItem(STORAGE_LOG_KEY, JSON.stringify(updatedLogs));
            } catch {
              // Ignore storage error
            }
            return updatedLogs;
          });
        }
      }
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, []);

  // Silent Background Watcher: detects whenever any obligatory prayer time, repeat reminder, or Sunnah alert crosses between ticks
  const lastCheckedMsRef = useRef<number>(Date.now());
  const triggeredKeysRef = useRef<Set<string>>(new Set());
  const triggeredAlertsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    // On Android APK, native PrayerScheduler + PrayerOverlayService + PrayerAlarmReceiver exclusively handles background alerts
    // In regular website visitor mode, avoid background Adhan/Focus-Lock alarm loops
    if (isAndroidNativeShell || !useNativeAppShell) return;

    const prevMs = lastCheckedMsRef.current;
    const currMs = now.getTime();
    lastCheckedMsRef.current = currMs;

    if (currMs <= prevMs) return;

    // Only fire reminder notifications if they happened within the last 2 minutes (prevents stale blasts after waking from sleep)
    const MAX_STALE_MS = 2 * 60 * 1000;

    // 1. Pre-Adhan Alerts (#3)
    if (settings.preAdhanMinutes > 0) {
      const leadMs = settings.preAdhanMinutes * 60 * 1000;
      for (const prayer of schedule.prayers) {
        if (!prayer.isObligatory) continue;
        const alertAtMs = prayer.time.getTime() - leadMs;
        if (
          alertAtMs > prevMs &&
          alertAtMs <= currMs &&
          currMs - alertAtMs <= MAX_STALE_MS &&
          currMs < prayer.time.getTime() - 60_000
        ) {
          const alertKey = `pre-${schedule.localDateKey}-${prayer.id}-${settings.preAdhanMinutes}`;
          if (!triggeredAlertsRef.current.has(alertKey)) {
            triggeredAlertsRef.current.add(alertKey);
            void showReminderNotification({
              tag: alertKey,
              title: `اقترب موعد صلاة ${prayer.nameAr}`,
              body: `تبقّت ${settings.preAdhanMinutes} ${settings.preAdhanMinutes <= 10 ? 'دقائق' : 'دقيقة'} · استعدّ للوضوء والصلاة (${city.nameAr})`,
            });
          }
        }
      }
    }

    // 2. Last Third of Night Alert (#3)
    if (settings.lastThirdNightEnabled) {
      const lastThirdMs = schedule.lastThirdNightTime.getTime();
      if (lastThirdMs > prevMs && lastThirdMs <= currMs && currMs - lastThirdMs <= MAX_STALE_MS) {
        const alertKey = `last-third-${schedule.localDateKey}`;
        if (!triggeredAlertsRef.current.has(alertKey)) {
          triggeredAlertsRef.current.add(alertKey);
          void showReminderNotification({
            tag: alertKey,
            title: 'دخل الثلث الأخير من الليل',
            body: `وقت مبارك للدعاء والوتر والاستغفار (${schedule.lastThirdNightFormatted})`,
          });
        }
      }
    }

    // 3. Friday Reminders (#3): Surat Al-Kahf & Hour of Response
    if (settings.fridayRemindersEnabled) {
      const weekday = new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        timeZone: city.timeZone,
      }).format(now);
      if (weekday === 'Fri') {
        const dhuhr = schedule.prayers.find((p) => p.id === 'dhuhr');
        const maghrib = schedule.prayers.find((p) => p.id === 'maghrib');

        if (dhuhr) {
          const kahfAtMs = dhuhr.time.getTime() - 2 * 60 * 60 * 1000;
          if (kahfAtMs > prevMs && kahfAtMs <= currMs && currMs - kahfAtMs <= MAX_STALE_MS) {
            const alertKey = `friday-kahf-${schedule.localDateKey}`;
            if (!triggeredAlertsRef.current.has(alertKey)) {
              triggeredAlertsRef.current.add(alertKey);
              void showReminderNotification({
                tag: alertKey,
                title: 'جمعة مباركة · تذكير سورة الكهف',
                body: 'لا تنسَ قراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ',
              });
            }
          }
        }

        if (maghrib) {
          const duaAtMs = maghrib.time.getTime() - 45 * 60 * 1000;
          if (duaAtMs > prevMs && duaAtMs <= currMs && currMs - duaAtMs <= MAX_STALE_MS) {
            const alertKey = `friday-dua-${schedule.localDateKey}`;
            if (!triggeredAlertsRef.current.has(alertKey)) {
              triggeredAlertsRef.current.add(alertKey);
              void showReminderNotification({
                tag: alertKey,
                title: 'ساعة الاستجابة يوم الجمعة',
                body: 'أوشكت الشمس على الغروب · اغتنم هذه الساعة بالدعاء',
              });
            }
          }
        }
      }
    }

    // 4. Sunnah Fasting Reminders (Mondays, Thursdays & Hijri White Days 13/14/15)
    if (settings.sunnahFastingEnabled) {
      const fasting = getSunnahFastingStatus(
        now,
        city.timeZone,
        schedule.todayHijriDay,
        schedule.tomorrowHijriDay
      );
      const isha = schedule.prayers.find((p) => p.id === 'isha');
      const fajr = schedule.prayers.find((p) => p.id === 'fajr');

      if (fasting.tomorrow.isFasting && isha) {
        const eveAtMs = isha.time.getTime() + 20 * 60 * 1000;
        if (eveAtMs > prevMs && eveAtMs <= currMs && currMs - eveAtMs <= MAX_STALE_MS) {
          const alertKey = `fasting-eve-${fasting.tomorrow.dateKey}`;
          if (!triggeredAlertsRef.current.has(alertKey)) {
            triggeredAlertsRef.current.add(alertKey);
            void showReminderNotification({
              tag: alertKey,
              title: `تذكير بصيام الغد · ${fasting.tomorrow.labelAr}`,
              body: 'اعقد النية لصيام غدٍ وتجهّز للسحور قبل الفجر بإذن الله',
            });
          }
        }
      }

      if (fasting.today.isFasting && fajr) {
        const suhoorAtMs = fajr.time.getTime() - 40 * 60 * 1000;
        if (suhoorAtMs > prevMs && suhoorAtMs <= currMs && currMs - suhoorAtMs <= MAX_STALE_MS) {
          const alertKey = `fasting-suhoor-${fasting.today.dateKey}`;
          if (!triggeredAlertsRef.current.has(alertKey)) {
            triggeredAlertsRef.current.add(alertKey);
            void showReminderNotification({
              tag: alertKey,
              title: `وقت السحور · ${fasting.today.labelAr}`,
              body: `متبقٍّ نحو ٤٠ دقيقة على أذان الفجر (${city.nameAr})`,
            });
          }
        }
      }
    }

    // 5. Repeat Prayer Reminder Loop (when Strict Lock is off)
    if (settings.reminderMode === 'repeat_reminder' && activeRepeatPrayer) {
      const isConfirmed = Boolean(
        completedByDate[activeRepeatPrayer.dateKey]?.[activeRepeatPrayer.prayerId]
      );
      if (isConfirmed) {
        setActiveRepeatPrayer(null);
      } else {
        const intervalMs = settings.repeatReminderMinutes * 60 * 1000;
        const maxWindowMs = 4 * 60 * 60 * 1000;
        if (currMs - activeRepeatPrayer.triggeredAt > maxWindowMs) {
          setActiveRepeatPrayer(null);
        } else if (currMs - activeRepeatPrayer.lastNotifiedAt >= intervalMs) {
          const nextCount = activeRepeatPrayer.repeatCount + 1;
          const elapsedMins = nextCount * settings.repeatReminderMinutes;
          setActiveRepeatPrayer((prev) =>
            prev && prev.key === activeRepeatPrayer.key
              ? { ...prev, lastNotifiedAt: currMs, repeatCount: nextCount }
              : prev
          );
          void showReminderNotification({
            tag: `repeat-${activeRepeatPrayer.key}`,
            title: `تذكير: صلاة ${activeRepeatPrayer.prayerNameAr}`,
            body: `${elapsedMins >= 3 && elapsedMins <= 10 ? `مرّت ${elapsedMins} دقائق` : `مرّ ${elapsedMins} دقيقة`} على الأذان · اضغط «صلّيت ✓» عند الانتهاء`,
            renotify: true,
            data: {
              prayerId: activeRepeatPrayer.prayerId,
              dateKey: activeRepeatPrayer.dateKey,
              prayerNameAr: activeRepeatPrayer.prayerNameAr,
            },
            actions: [{ action: 'confirm', title: 'صلّيت ✓' }],
          });
        }
      }
    }

    // 6. Obligatory Prayer Arrival
    const crossedPrayers = schedule.prayers.filter((p) => {
      if (!p.isObligatory) return false;
      const tMs = p.time.getTime();
      return tMs > prevMs && tMs <= currMs;
    });

    if (crossedPrayers.length === 0) return;

    let latestPrayer: PrayerEntry | null = null;
    for (const prayer of crossedPrayers) {
      const key = `${schedule.localDateKey}-${prayer.id}`;
      if (triggeredKeysRef.current.has(key)) continue;
      if (completedByDate[schedule.localDateKey]?.[prayer.id]) continue;

      triggeredKeysRef.current.add(key);
      if (settings.reminderMode === 'strict_lock') {
        enqueueLock({
          key,
          dateKey: schedule.localDateKey,
          prayerId: prayer.id,
          prayerNameAr: prayer.nameAr,
          time24h: prayer.formatted24h,
          triggeredAt: currMs,
        });
      }
      latestPrayer = prayer;
    }

    if (latestPrayer) {
      triggerPrayerArrival(latestPrayer);
    }
  }, [
    isAndroidNativeShell,
    useNativeAppShell,
    now,
    schedule,
    completedByDate,
    settings,
    city.nameAr,
    city.timeZone,
    activeRepeatPrayer,
    enqueueLock,
    triggerPrayerArrival,
  ]);

  const handleSelectCity = useCallback((nextCity: CityLocation) => {
    setCity(nextCity);
    try {
      localStorage.setItem(STORAGE_CITY_KEY, JSON.stringify(nextCity));
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleOpenCityPicker = useCallback(() => {
    setCityModalOpen(true);
  }, []);

  const handleCloseCityPicker = useCallback(() => {
    setCityModalOpen(false);
  }, []);

  const handleOpenHadith = useCallback(() => {
    setHadithModalOpen(true);
  }, []);

  const handleCloseHadith = useCallback(() => {
    setHadithModalOpen(false);
  }, []);

  const activeTabRef = useRef<AppTab>('home');
  activeTabRef.current = activeTab;

  const handleSelectTab = useCallback((tab: AppTab) => {
    if (tab !== 'adhkar') {
      setAdhkarInitialTab(undefined);
    }
    if (activeTabRef.current !== tab) {
      uiSounds.playSoftTap();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setActiveTab(tab);
  }, []);

  const handleOpenFullTasbih = useCallback(() => {
    setAdhkarInitialTab('tasbih');
    uiSounds.playSoftTap();
    window.scrollTo({ top: 0, behavior: 'auto' });
    setActiveTab('adhkar');
  }, []);

  const handleOpenQuranTab = useCallback(() => {
    handleSelectTab('quran');
  }, [handleSelectTab]);

  const handleOpenDevPreview = useCallback(() => {
    setDevPreviewOpen(true);
  }, []);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const handleToggleUiSoundsSetting = useCallback(() => {
    const curr = settingsRef.current;
    const nextEnabled = !curr.uiSoundsEnabled;
    handleUpdateSettings({ ...curr, uiSoundsEnabled: nextEnabled });
    if (nextEnabled) {
      uiSounds.setEnabled(true);
      uiSounds.playTasbihTick();
    }
  }, [handleUpdateSettings]);

  const handleToggleFloatingTasbihWidget = useCallback(() => {
    const curr = settingsRef.current;
    handleUpdateSettings({
      ...curr,
      floatingTasbihWidget: !curr.floatingTasbihWidget,
    });
  }, [handleUpdateSettings]);

  const heroImageSrc = MOSQUE_IMAGES[schedule.celestialPeriod];

  const todayCompleted = completedByDate[schedule.localDateKey] ?? EMPTY_COMPLETED_MAP;
  const achievementsSummary = useMemo(
    () => buildAchievementsSummary(completedByDate, schedule.localDateKey),
    [completedByDate, schedule.localDateKey, activeTab, achievementsModalOpen]
  );

  const markPrayerCompleted = (
    dateKey: string,
    prayerId: PrayerId,
    value?: boolean,
    prayerNameAr?: string,
    showSingleReward?: boolean
  ) => {
    const prevDayMap = completedByDate[dateKey] ?? {};
    const prevCount = countDayCompleted(prevDayMap);
    const nextVal = value !== undefined ? value : !prevDayMap[prayerId];

    const updatedDayMap = { ...prevDayMap, [prayerId]: nextVal };
    const updatedLogs = pruneOldLogs({ ...completedByDate, [dateKey]: updatedDayMap });

    setCompletedByDate(updatedLogs);
    try {
      localStorage.setItem(STORAGE_LOG_KEY, JSON.stringify(updatedLogs));
    } catch {
      // Ignore storage error
    }

    if (
      nextVal &&
      activeRepeatPrayer &&
      activeRepeatPrayer.dateKey === dateKey &&
      activeRepeatPrayer.prayerId === prayerId
    ) {
      setActiveRepeatPrayer(null);
    }

    const nextSummary = buildAchievementsSummary(updatedLogs, schedule.localDateKey);

    const resolvedPrayerName =
      prayerNameAr ?? schedule.prayers.find((item) => item.id === prayerId)?.nameAr;

    if (nextVal) {
      const nextCount = dateKey === schedule.localDateKey ? countDayCompleted(updatedDayMap) : 0;
      const newlyUnlockedBadges = claimNewlyUnlockedBadges(nextSummary.badges);
      const isFullDayNow = dateKey === schedule.localDateKey && nextCount === 5 && prevCount < 5;

      if (isFullDayNow) {
        triggerHaptic('milestone');
        uiSounds.playFullDayCelebrationSound();
      } else if (newlyUnlockedBadges.length > 0) {
        triggerHaptic('milestone');
        uiSounds.playHonorRankUpSound();
      } else {
        triggerHaptic('success');
        uiSounds.playPrayerCheckSound();
      }

      if (dateKey === schedule.localDateKey) {
        if (isFullDayNow) {
          setActiveReward({
            type: 'full-day',
            prayerId,
            prayerNameAr: resolvedPrayerName,
            completedCount: 5,
            streakDays: nextSummary.streak.currentStreakDays,
            bestStreakDays: nextSummary.streak.bestStreakDays,
            totalFullDays: nextSummary.streak.totalFullDays,
            totalPrayersCompleted: nextSummary.streak.totalPrayersCompleted,
            last7Days: nextSummary.streak.last7Days,
            nextMilestone: nextSummary.streak.nextMilestone,
            newlyUnlockedBadges,
          });
        } else if (showSingleReward) {
          setActiveReward({
            type: 'single',
            prayerId,
            prayerNameAr: resolvedPrayerName,
            completedCount: nextCount,
            streakDays: nextSummary.streak.currentStreakDays,
            bestStreakDays: nextSummary.streak.bestStreakDays,
            totalFullDays: nextSummary.streak.totalFullDays,
            totalPrayersCompleted: nextSummary.streak.totalPrayersCompleted,
            last7Days: nextSummary.streak.last7Days,
            nextMilestone: nextSummary.streak.nextMilestone,
            newlyUnlockedBadges,
          });
        }
      }
    } else if (prevDayMap[prayerId]) {
      triggerHaptic('tap');
      uiSounds.playHonorDropSound();
    }
  };

  const homeStateRef = useRef({
    schedule,
    todayCompleted,
    achievementsSummary,
    markPrayerCompleted,
  });
  homeStateRef.current = {
    schedule,
    todayCompleted,
    achievementsSummary,
    markPrayerCompleted,
  };

  const handleOpenFullDayReward = useCallback(() => {
    const { achievementsSummary: sum } = homeStateRef.current;
    uiSounds.playFullDayCelebrationSound();
    setActiveReward({
      type: 'full-day',
      completedCount: 5,
      streakDays: sum.streak.currentStreakDays,
      bestStreakDays: sum.streak.bestStreakDays,
      totalFullDays: sum.streak.totalFullDays,
      totalPrayersCompleted: sum.streak.totalPrayersCompleted,
      last7Days: sum.streak.last7Days,
      nextMilestone: sum.streak.nextMilestone,
    });
  }, []);

  const handleOpenAchievements = useCallback(() => {
    setAchievementsModalOpen(true);
  }, []);

  const handleTogglePrayerFromHome = useCallback((prayerId: PrayerId) => {
    const { schedule: sched, todayCompleted: doneMap, markPrayerCompleted: mark } = homeStateRef.current;
    if (doneMap[prayerId]) return;
    const p = sched.prayers.find((item) => item.id === prayerId);
    if (p?.isObligatory && p.time.getTime() > Date.now()) {
      return;
    }
    mark(sched.localDateKey, prayerId, true, p?.nameAr, true);
  }, []);

  const handleConfirmCurrentLock = (lockItem: PendingPrayerLock) => {
    const remaining = pendingLocks.filter((item) => item.key !== lockItem.key);
    const willUnlockScreen = remaining.length === 0;
    if (willUnlockScreen) {
      setDevForceLockPreview(false);
    }

    setPendingLocks(remaining);
    markPrayerCompleted(
      lockItem.dateKey,
      lockItem.prayerId,
      true,
      lockItem.prayerNameAr,
      willUnlockScreen
    );
  };

  const activeRepeatRef = useRef(activeRepeatPrayer);
  activeRepeatRef.current = activeRepeatPrayer;

  const handleConfirmRepeatPrayer = useCallback((prayerId: PrayerId, dateKey: string) => {
    const { schedule: sched, markPrayerCompleted: mark } = homeStateRef.current;
    const currRepeat = activeRepeatRef.current;
    const prayerNameAr =
      currRepeat?.prayerId === prayerId
        ? currRepeat.prayerNameAr
        : sched.prayers.find((p) => p.id === prayerId)?.nameAr;
    setActiveRepeatPrayer(null);
    mark(dateKey, prayerId, true, prayerNameAr, true);
  }, []);

  const handleAdhanFinish = useCallback(() => {
    setActiveAdhanPrayer(null);
  }, []);

  // Focus Interrupt 1 (Strict Lock or Dev Preview): Adhan Screen
  if (useNativeAppShell && (settings.reminderMode === 'strict_lock' || devForceLockPreview) && activeAdhanPrayer) {
    const shouldFadeIn =
      settings.fadeInMode === 'all' ||
      (settings.fadeInMode === 'fajr' && activeAdhanPrayer.prayerId === 'fajr');

    return (
      <Suspense fallback={<TabFallback />}>
        <AdhanScreen
          prayerKey={`${activeAdhanPrayer.key}-${activeAdhanPrayer.triggeredAt}`}
          city={city}
          prayerNameAr={activeAdhanPrayer.prayerNameAr}
          voiceId={settings.adhanVoiceId}
          fadeInSeconds={shouldFadeIn ? 10 : 0}
          onFinishOrDismiss={handleAdhanFinish}
        />
      </Suspense>
    );
  }

  // Focus Interrupt 2 (Strict Lock or Dev Preview): Inescapable Reminder Lock Screen
  if (useNativeAppShell && (settings.reminderMode === 'strict_lock' || devForceLockPreview) && pendingLocks.length > 0) {
    return (
      <Suspense fallback={<TabFallback />}>
        <ReminderScreen
          pendingQueue={pendingLocks}
          todayDateKey={schedule.localDateKey}
          onConfirmCurrentPrayer={handleConfirmCurrentLock}
        />
      </Suspense>
    );
  }

  // Website Visitor Experience: App Showcase, APK Download & Islamic Web Portal
  if (!useNativeAppShell) {
    return (
      <Suspense fallback={<TabFallback />}>
        <WebsitePortal
          city={city}
          now={now}
          schedule={schedule}
          currentHadith={HADITHS[hadithIndex]}
          theme={theme}
          uiSoundsEnabled={settings.uiSoundsEnabled}
          onToggleUiSounds={() => {
            const nextEnabled = !settings.uiSoundsEnabled;
            handleUpdateSettings({ ...settings, uiSoundsEnabled: nextEnabled });
            if (nextEnabled) {
              uiSounds.setEnabled(true);
              uiSounds.playTasbihTick();
            }
          }}
          onToggleTheme={handleToggleTheme}
          onOpenCityPicker={handleOpenCityPicker}
          onOpenHadith={handleOpenHadith}
          onEnterMobileAppPreview={() => {
            setShowSplash(false);
            setPreviewMobileApp(true);
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
        />

        {cityModalOpen && (
          <CitySelectorModal
            isOpen={cityModalOpen}
            selectedCity={city}
            onSelectCity={handleSelectCity}
            onClose={handleCloseCityPicker}
          />
        )}

        {hadithModalOpen && (
          <HadithModal
            isOpen={hadithModalOpen}
            hadith={HADITHS[hadithIndex]}
            currentIndex={hadithIndex}
            totalCount={HADITHS.length}
            onPrev={() =>
              setHadithIndex((prev) => (prev - 1 + HADITHS.length) % HADITHS.length)
            }
            onNext={() => setHadithIndex((prev) => (prev + 1) % HADITHS.length)}
            onClose={handleCloseHadith}
          />
        )}
      </Suspense>
    );
  }

  // Native Android App Shell (or Interactive Mobile App Preview)
  return (
    <div className="min-h-screen w-full bg-[#F9F9FF] dark:bg-[#10131A] text-[#191C23] dark:text-[#F5F6FA] flex flex-col">
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
      <OfflineIndicator />
      {!isAndroidNativeShell && previewMobileApp && (
        <div className="bg-[#191C23] text-[#F5F6FA] border-b border-[#2A2E37] px-4 py-2 flex items-center justify-between text-xs">
          <span>معاينة واجهة تطبيق الأندرويد التفاعلية</span>
          <button
            type="button"
            onClick={() => setPreviewMobileApp(false)}
            className="rounded-lg bg-[#F4B858] text-[#281800] px-3 py-1 font-bold hover:opacity-90 transition-opacity"
          >
            العودة لموقع التحميل
          </button>
        </div>
      )}
      {/* Desktop Top Bar */}
      <header className="hidden md:block border-b border-[#D4C4B1]/70 dark:border-[#2A2E37] bg-[#F9F9FF]/[0.96] dark:bg-[#10131A]/[0.96] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleSelectTab('home')}
            className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] rounded-lg"
          >
            صلاتك
          </button>

          <nav aria-label="التنقل العلوي" className="flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'home', label: 'الرئيسية' },
                { id: 'adhkar', label: 'الأذكار' },
                { id: 'quran', label: 'القرآن' },
                { id: 'settings', label: 'الإعدادات' },
              ] as Array<{ id: AppTab; label: string }>
            ).map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#191C23] dark:text-[#F5F6FA] font-semibold'
                      : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#805600] dark:bg-[#F4B858]"
                    />
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setHadithModalOpen(true)}
              className="py-2 text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] transition-colors whitespace-nowrap shrink-0"
            >
              حديث اليوم
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#805600] text-[#F9F9FF] dark:bg-[#F4B858] dark:text-[#281800] text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
            >
              <MihrabPinIcon className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>{city.nameAr}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content (unmounts inactive tabs to minimize DOM & RAM usage on weak phones) */}
      <main id="top" className="flex-1 w-full">
        {activeTab === 'home' && (
          <HomeScreen
            city={city}
            now={now}
            schedule={schedule}
            completedPrayers={todayCompleted}
            completedByDate={completedByDate}
            streakDays={achievementsSummary.streak.currentStreakDays}
            achievementsSummary={achievementsSummary}
            currentHadith={HADITHS[hadithIndex]}
            theme={theme}
            sunnahFastingEnabled={settings.sunnahFastingEnabled}
            activeRepeatPrayer={activeRepeatPrayer}
            onConfirmRepeatPrayer={handleConfirmRepeatPrayer}
            onToggleTheme={handleToggleTheme}
            onOpenCityPicker={handleOpenCityPicker}
            onOpenHadith={handleOpenHadith}
            onOpenFullDayReward={handleOpenFullDayReward}
            onOpenAchievements={handleOpenAchievements}
            onTogglePrayerCompleted={handleTogglePrayerFromHome}
            onSecretTrigger={handleOpenDevPreview}
          />
        )}

        {activeTab === 'adhkar' && (
          <Suspense fallback={<TabFallback />}>
            <AdhkarScreen
              todayDateKey={schedule.localDateKey}
              celestialPeriod={schedule.celestialPeriod}
              cityNameAr={city.nameAr}
              theme={theme}
              initialTab={adhkarInitialTab}
              uiSoundsEnabled={settings.uiSoundsEnabled}
              floatingTasbihWidget={settings.floatingTasbihWidget}
              onToggleUiSounds={handleToggleUiSoundsSetting}
              onToggleFloatingTasbihWidget={handleToggleFloatingTasbihWidget}
              onToggleTheme={handleToggleTheme}
              onOpenCityPicker={handleOpenCityPicker}
            />
          </Suspense>
        )}

        {(activeTab === 'quran' || isQuranAudioActive) && (
          <div className={activeTab === 'quran' ? '' : 'hidden'}>
            <Suspense fallback={<TabFallback />}>
              <QuranScreen
                celestialPeriod={schedule.celestialPeriod}
                cityNameAr={city.nameAr}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                onOpenCityPicker={handleOpenCityPicker}
              />
            </Suspense>
          </div>
        )}

        {activeTab === 'settings' && (
          <Suspense fallback={<TabFallback />}>
            <SettingsScreen
              settings={settings}
              cityNameAr={city.nameAr}
              theme={theme}
              celestialPeriod={schedule.celestialPeriod}
              lastThirdNightTimeFormatted={schedule.lastThirdNightFormatted}
              onUpdateSettings={handleUpdateSettings}
              onToggleTheme={handleToggleTheme}
              onOpenCityPicker={handleOpenCityPicker}
            />
          </Suspense>
        )}
      </main>

      {/* Persistent Background Quran Mini-Player when browsing other tabs */}
      <QuranMiniPlayerBar
        visible={activeTab !== 'quran'}
        onOpenQuran={handleOpenQuranTab}
        bottomOffsetClass="bottom-24 md:bottom-5"
      />

      {/* Lightweight Floating Tasbih Mini-Widget */}
      <TasbihMiniWidget
        visible={
          settings.floatingTasbihWidget &&
          activeTab !== 'adhkar' &&
          !activeAdhanPrayer &&
          pendingLocks.length === 0
        }
        onOpenFullTasbih={handleOpenFullTasbih}
        bottomOffsetClass={
          isQuranAudioActive && activeTab !== 'quran'
            ? 'bottom-40 md:bottom-20'
            : 'bottom-24 md:bottom-5'
        }
      />

      {/* Floating Oval Bottom Navigation Dock (Home, Quran & Settings; never shown on Focus Lock screens) */}
      <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />

      {/* Lazy-Mounted Modals (zero RAM cost when closed) */}
      <Suspense fallback={null}>
        {cityModalOpen && (
          <CitySelectorModal
            isOpen={cityModalOpen}
            selectedCity={city}
            onSelectCity={handleSelectCity}
            onClose={handleCloseCityPicker}
          />
        )}

        {hadithModalOpen && (
          <HadithModal
            isOpen={hadithModalOpen}
            hadith={HADITHS[hadithIndex]}
            currentIndex={hadithIndex}
            totalCount={HADITHS.length}
            onPrev={() =>
              setHadithIndex((prev) => (prev - 1 + HADITHS.length) % HADITHS.length)
            }
            onNext={() => setHadithIndex((prev) => (prev + 1) % HADITHS.length)}
            onClose={handleCloseHadith}
          />
        )}

        {activeReward && (
          <PrayerRewardModal
            reward={activeReward}
            completedPrayers={todayCompleted}
            onOpenAchievements={handleOpenAchievements}
            onClose={() => setActiveReward(null)}
          />
        )}

        {achievementsModalOpen && (
          <AchievementsModal
            isOpen={achievementsModalOpen}
            summary={achievementsSummary}
            onOpenFullDayReward={handleOpenFullDayReward}
            onClose={() => setAchievementsModalOpen(false)}
          />
        )}

        {devQuranReward && (
          <QuranRewardModal
            reward={devQuranReward}
            onStartNewKhatmah={() => setDevQuranReward(null)}
            onClose={() => setDevQuranReward(null)}
          />
        )}

        {devPreviewOpen && (
          <DevPreviewModal
            isOpen={devPreviewOpen}
            prayers={schedule.prayers}
            onTriggerAdhanFlow={(prayer) => {
              setDevForceLockPreview(true);
              triggerPrayerArrival(prayer, { forceLock: true });
            }}
        onTriggerReminderDirect={(prayer) => {
          setDevForceLockPreview(true);
          enqueueLock({
            key: `${schedule.localDateKey}-${prayer.id}`,
            dateKey: schedule.localDateKey,
            prayerId: prayer.id,
            prayerNameAr: prayer.nameAr,
            time24h: prayer.formatted24h,
            triggeredAt: Date.now(),
          });
        }}
        onTriggerOverlapFlow={() => {
          const maghrib = schedule.prayers.find((p) => p.id === 'maghrib');
          const isha = schedule.prayers.find((p) => p.id === 'isha');
          if (!maghrib || !isha) return;
          setDevForceLockPreview(true);
          const mLock: PendingPrayerLock = {
            key: `${schedule.localDateKey}-maghrib`,
            dateKey: schedule.localDateKey,
            prayerId: 'maghrib',
            prayerNameAr: maghrib.nameAr,
            time24h: maghrib.formatted24h,
            triggeredAt: Date.now(),
          };
          const iLock: PendingPrayerLock = {
            key: `${schedule.localDateKey}-isha`,
            dateKey: schedule.localDateKey,
            prayerId: 'isha',
            prayerNameAr: isha.nameAr,
            time24h: isha.formatted24h,
            triggeredAt: Date.now() + 1000,
          };
          enqueueLock(mLock);
          enqueueLock(iLock);
          setActiveAdhanPrayer(iLock);
        }}
        onTriggerRepeatReminderTest={() => {
          const targetPrayer =
            (schedule.nextPrayer.isObligatory && !todayCompleted[schedule.nextPrayer.id]
              ? schedule.nextPrayer
              : schedule.prayers.find((p) => p.isObligatory && !todayCompleted[p.id])) ??
            schedule.prayers.find((p) => p.isObligatory) ??
            schedule.nextPrayer;
          if (todayCompleted[targetPrayer.id]) {
            setCompletedByDate((prev) => {
              const prevDay = prev[schedule.localDateKey] ?? {};
              const updatedDay = { ...prevDay, [targetPrayer.id]: false };
              return pruneOldLogs({ ...prev, [schedule.localDateKey]: updatedDay });
            });
          }
          const nowTs = Date.now();
          setActiveTab('home');
          setActiveRepeatPrayer({
            key: `${schedule.localDateKey}-${targetPrayer.id}`,
            dateKey: schedule.localDateKey,
            prayerId: targetPrayer.id,
            prayerNameAr: targetPrayer.nameAr,
            time24h: targetPrayer.formatted24h,
            triggeredAt: nowTs,
            lastNotifiedAt: nowTs,
            repeatCount: 1,
          });
          void showAdhanNotification({
            prayerId: targetPrayer.id,
            prayerNameAr: targetPrayer.nameAr,
            cityNameAr: city.nameAr,
            time24h: targetPrayer.formatted24h,
            dateKey: schedule.localDateKey,
          });
        }}
        onTriggerTestNotification={() => {
          const target = schedule.nextPrayer;
          void (async () => {
            if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
              await Notification.requestPermission();
            }
            await showAdhanNotification({
              prayerId: target.id,
              prayerNameAr: target.nameAr,
              cityNameAr: city.nameAr,
              time24h: target.formatted24h,
              dateKey: schedule.localDateKey,
            });
          })();
        }}
        onCompleteAllTodayPrayers={() => {
          setCompletedByDate((prev) => {
            const updatedDay: Record<string, boolean> = {
              fajr: true,
              dhuhr: true,
              asr: true,
              maghrib: true,
              isha: true,
            };
            const updated = pruneOldLogs({
              ...prev,
              [schedule.localDateKey]: updatedDay,
            });
            try {
              localStorage.setItem(STORAGE_LOG_KEY, JSON.stringify(updated));
            } catch {
              // Ignore storage error
            }
            const nextSummary = buildAchievementsSummary(updated, schedule.localDateKey);
            const newlyUnlockedBadges = claimNewlyUnlockedBadges(nextSummary.badges);
            setActiveReward({
              type: 'full-day',
              prayerId: 'isha',
              prayerNameAr: 'العشاء',
              completedCount: 5,
              streakDays: nextSummary.streak.currentStreakDays,
              bestStreakDays: nextSummary.streak.bestStreakDays,
              totalFullDays: nextSummary.streak.totalFullDays,
              totalPrayersCompleted: nextSummary.streak.totalPrayersCompleted,
              last7Days: nextSummary.streak.last7Days,
              nextMilestone: nextSummary.streak.nextMilestone,
              newlyUnlockedBadges,
            });
            return updated;
          });
          triggerHaptic('milestone');
          uiSounds.playFullDayCelebrationSound();
        }}
        onResetTodayCompleted={() => {
          setActiveRepeatPrayer(null);
          setPendingLocks([]);
          setDevForceLockPreview(false);
          setCompletedByDate((prev) => {
            const updated = { ...prev, [schedule.localDateKey]: {} };
            try {
              localStorage.setItem(STORAGE_LOG_KEY, JSON.stringify(updated));
            } catch {
              // Ignore storage error
            }
            return updated;
          });
          uiSounds.playSoftTap();
        }}
        onPreviewSurahReward={() => {
          triggerHaptic('celebrate');
          uiSounds.playQuranRewardSound(false);
          setDevQuranReward(
            getSurahRewardState({
              surahNumber: 18,
              surahName: 'سُورَةُ ٱلْكَهْفِ',
              completedSurahsCount: 18,
              readPagesCount: 304,
              khatmahCount: 1,
            })
          );
        }}
        onPreviewKhatmahReward={() => {
          triggerHaptic('milestone');
          uiSounds.playQuranRewardSound(true);
          setDevQuranReward(
            getKhatmahRewardState({
              completedSurahsCount: 114,
              readPagesCount: 604,
              khatmahCount: 1,
            })
          );
        }}
            onReplaySplash={() => {
              setShowSplash(true);
            }}
            onClose={() => setDevPreviewOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
