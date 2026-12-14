import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CITIES, CityLocation, DEFAULT_CITY } from './data/cities';
import { getDailyHadithIndex, HADITHS } from './data/hadiths';
import { calculateDailySchedule, MOSQUE_IMAGES, PrayerEntry, PrayerId } from './utils/prayerService';
import { adhanAudio } from './utils/adhanAudio';
import { quranAudio } from './utils/quranAudio';
import {
  ApiPrayerTimingDay,
  fetchPrayerTimesForCity,
  getCachedCityPrayerTimingsSync,
} from './utils/salahApi';
import { HomeScreen } from './components/HomeScreen';
import { AdhanScreen } from './components/AdhanScreen';
import { PendingPrayerLock, ReminderScreen } from './components/ReminderScreen';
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
import { trackDailyActiveUser } from './utils/activeUsage';
import { uiSounds } from './utils/uiSounds';
import { tasbihStore } from './utils/tasbihStore';
import {
  buildAchievementsSummary,
  claimNewlyUnlockedBadges,
  countPrayerDayCompleted,
} from './utils/achievementsEngine';
import { Download, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  ApkInstallProgress,
  AvailableAppUpdate,
  checkLatestGithubRelease,
  dismissUpdateVersion,
  getDismissedUpdateVersion,
  markAutoUpdateCheckedNow,
  shouldAutoCheckUpdateNow,
  triggerNativeApkUpdate,
} from './utils/appUpdater';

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
const AdminPortal = lazy(() =>
  import('./components/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
const PromoVideoStudio = lazy(() =>
  import('./components/PromoVideoStudio').then((m) => ({ default: m.PromoVideoStudio }))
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

const OnboardingScreen = lazy(() =>
  import('./components/OnboardingScreen').then((m) => ({ default: m.OnboardingScreen }))
);
const QuranRewardModal = lazy(() =>
  import('./components/QuranRewardModal').then((m) => ({ default: m.QuranRewardModal }))
);
const AchievementsModal = lazy(() =>
  import('./components/AchievementsModal').then((m) => ({ default: m.AchievementsModal }))
);
const ReportBugModal = lazy(() =>
  import('./components/ReportBugModal').then((m) => ({ default: m.ReportBugModal }))
);

function TabFallback() {
  return (
    <div className="w-full py-20 flex items-center justify-center text-xs font-medium text-salat-muted">
      جارٍ التحميل...
    </div>
  );
}

const STORAGE_CITY_KEY = 'prayer_app_city_v1';
const STORAGE_THEME_KEY = 'prayer_app_theme_v1';
const STORAGE_LOG_KEY = 'prayer_app_completed_v1';
const STORAGE_LOCKS_KEY = 'prayer_app_pending_locks_v1';
const STORAGE_REPEAT_KEY = 'prayer_app_active_repeat_v1';
const STORAGE_ONBOARDING_KEY = 'prayer_app_onboarding_done_v1';

function hasCompletedOnboarding(): boolean {
  try {
    if (localStorage.getItem(STORAGE_ONBOARDING_KEY) === '1') return true;
    const native = (window as { SalatNative?: { isOnboardingCompleted?: () => boolean } })
      .SalatNative;
    if (native?.isOnboardingCompleted?.()) {
      localStorage.setItem(STORAGE_ONBOARDING_KEY, '1');
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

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
  const [apiTimings, setApiTimings] = useState<ApiPrayerTimingDay[] | null>(() =>
    getCachedCityPrayerTimingsSync(city)
  );

  // Silent background Focus state: Adhan overlay & persistent pending prayer locks + repeat reminder state
  const [activeAdhanPrayer, setActiveAdhanPrayer] = useState<PendingPrayerLock | null>(null);
  const [pendingLocks, setPendingLocks] = useState<PendingPrayerLock[]>(loadSavedPendingLocks);
  const [activeRepeatPrayer, setActiveRepeatPrayer] = useState<ActiveRepeatPrayer | null>(
    loadSavedRepeatPrayer
  );

  // Remove any persisted state from the retired no-lock repeat reminder feature.
  useEffect(() => {
    setActiveRepeatPrayer(null);
    try {
      localStorage.removeItem(STORAGE_REPEAT_KEY);
    } catch {
      // Ignore storage cleanup errors
    }
  }, []);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [adhkarInitialTab, setAdhkarInitialTab] = useState<AdhkarScreenTab | undefined>(undefined);
  const [isQuranAudioActive, setIsQuranAudioActive] = useState<boolean>(
    () => quranAudio.getSnapshot().status !== 'idle'
  );
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [hadithModalOpen, setHadithModalOpen] = useState(false);
  const [bugReportModalOpen, setBugReportModalOpen] = useState(false);
  const [settings, setSettings] = useState<SalatSettings>(loadSalatSettings);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [simOffsetMs, setSimOffsetMs] = useState<number>(0);
  const simOffsetRef = useRef<number>(0);
  simOffsetRef.current = simOffsetMs;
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

  // Count anonymous, unique app installations as active when the app is opened or resumed.
  useEffect(() => {
    if (!useNativeAppShell) return;
    const recordActivity = () => {
      if (document.visibilityState === 'visible') void trackDailyActiveUser();
    };
    recordActivity();
    document.addEventListener('visibilitychange', recordActivity);
    window.addEventListener('focus', recordActivity);
    return () => {
      document.removeEventListener('visibilitychange', recordActivity);
      window.removeEventListener('focus', recordActivity);
    };
  }, [useNativeAppShell]);

  const [adminOpen, setAdminOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return (
      window.location.pathname === '/admin' ||
      window.location.hash === '#admin' ||
      sp.get('admin') === '1'
    );
  });

  const [promoOpen, setPromoOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return (
      window.location.pathname === '/promo' ||
      window.location.hash === '#promo' ||
      sp.get('promo') === '1'
    );
  });

  const [websiteSplashVisible, setWebsiteSplashVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    const isDirectSubRoute =
      window.location.pathname === '/admin' ||
      window.location.hash === '#admin' ||
      sp.get('admin') === '1' ||
      window.location.pathname === '/promo' ||
      window.location.hash === '#promo' ||
      sp.get('promo') === '1' ||
      sp.get('test') === '1';
    const isAppMode =
      Boolean((window as { SalatNative?: unknown }).SalatNative) || sp.get('mode') === 'app';
    return !isDirectSubRoute && !isAppMode;
  });

  const [completedByDate, setCompletedByDate] = useState<Record<string, Record<string, boolean>>>(
    loadSavedLogs
  );
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !hasCompletedOnboarding());
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    // Onboarding always runs BEFORE Splash on first-ever launch
    if (!hasCompletedOnboarding()) return false;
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
  const [availableUpdate, setAvailableUpdate] = useState<AvailableAppUpdate | null>(null);
  const [updateProgress, setUpdateProgress] = useState<ApkInstallProgress | null>(null);

  useEffect(() => {
    const syncRoutes = () => {
      const sp = new URLSearchParams(window.location.search);
      setAdminOpen(
        window.location.pathname === '/admin' ||
          window.location.hash === '#admin' ||
          sp.get('admin') === '1'
      );
      setPromoOpen(
        window.location.pathname === '/promo' ||
          window.location.hash === '#promo' ||
          sp.get('promo') === '1'
      );
    };
    window.addEventListener('hashchange', syncRoutes);
    window.addEventListener('popstate', syncRoutes);
    return () => {
      window.removeEventListener('hashchange', syncRoutes);
      window.removeEventListener('popstate', syncRoutes);
    };
  }, []);

  const handleOpenAdmin = useCallback(() => {
    setWebsiteSplashVisible(false);
    setPromoOpen(false);
    setAdminOpen(true);
    try {
      window.location.hash = 'admin';
    } catch {
      // Ignore hash restriction
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleCloseAdmin = useCallback(() => {
    setAdminOpen(false);
    try {
      if (window.location.pathname === '/admin') {
        window.history.replaceState({}, '', '/');
      } else if (window.location.hash === '#admin') {
        window.history.replaceState({}, '', window.location.pathname + window.location.search);
      }
    } catch {
      // Ignore history restriction
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenPromoStudio = useCallback(() => {
    setAdminOpen(false);
    setPromoOpen(true);
    try {
      window.history.replaceState({}, '', '/#promo');
    } catch {
      // Ignore history restriction
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleClosePromoStudio = useCallback(() => {
    setPromoOpen(false);
    try {
      if (window.location.pathname === '/promo') {
        window.history.replaceState({}, '', '/');
      } else if (window.location.hash === '#promo') {
        window.history.replaceState({}, '', window.location.pathname + window.location.search);
      }
    } catch {
      // Ignore history restriction
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleEnterMobileApp = useCallback(() => {
    setAdminOpen(false);
    setPromoOpen(false);
    setWebsiteSplashVisible(false);
    setPreviewMobileApp(true);
    if (!hasCompletedOnboarding()) {
      setShowSplash(false);
      setShowOnboarding(true);
    } else {
      setShowOnboarding(false);
      setShowSplash(true);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  const handleCompleteOnboarding = useCallback(() => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(STORAGE_ONBOARDING_KEY, '1');
    } catch {
      // Ignore storage error
    }
    try {
      (
        window as { SalatNative?: { setOnboardingCompleted?: (done: boolean) => void } }
      ).SalatNative?.setOnboardingCompleted?.(true);
    } catch {
      // Ignore bridge error
    }
    // Show Splash smoothly right after Onboarding finishes
    setShowSplash(true);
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

  // Idle-preload Adhkar, Settings & Quran chunks after first paint for smooth 0ms tab switching
  useEffect(() => {
    const preload = () => {
      void import('./components/AdhkarScreen');
      void import('./components/SettingsScreen');
      void import('./components/QuranScreen');
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(preload, { timeout: 1400 });
      return () => w.cancelIdleCallback?.(idleId);
    }
    const tId = window.setTimeout(preload, 450);
    return () => window.clearTimeout(tId);
  }, []);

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

  // Silent startup check for new Android APK releases published on GitHub
  useEffect(() => {
    if (!useNativeAppShell || !isAndroidNativeShell) return;
    if (!shouldAutoCheckUpdateNow()) return;
    let active = true;
    const timerId = window.setTimeout(() => {
      void checkLatestGithubRelease().then((res) => {
        if (!active) return;
        markAutoUpdateCheckedNow();
        if (res?.hasUpdate && getDismissedUpdateVersion() !== res.latestVersion) {
          setAvailableUpdate(res);
        }
      });
    }, 2500);
    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [useNativeAppShell, isAndroidNativeShell]);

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

  // Secret keyboard shortcuts: Ctrl+Shift+T (Tester Lab) and Ctrl+Shift+A (Private Admin)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key === 't') {
        e.preventDefault();
        setDevPreviewOpen((prev) => !prev);
      } else if (key === 'a') {
        e.preventDefault();
        setWebsiteSplashVisible(false);
        setPreviewMobileApp(false);
        setAdminOpen((prev) => !prev);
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

  // Fetch official prayer timings from API for EVERY city (Moroccan Habous API or AlAdhan API)
  useEffect(() => {
    const syncCached = getCachedCityPrayerTimingsSync(city);
    if (syncCached) {
      setApiTimings(syncCached);
    }

    let active = true;
    void fetchPrayerTimesForCity(city)
      .then((res) => {
        if (!active) return;
        setApiTimings(res.timings);
      })
      .catch(() => {
        if (!active) return;
        if (!syncCached) {
          setApiTimings(null);
        }
      });

    return () => {
      active = false;
    };
  }, [city, schedule.localDateKey]);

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
  // Persist Focus Lock queue & sync safely with Android native SharedPreferences
  useEffect(() => {
    const nativeBridge = (
      window as {
        SalatNative?: {
          syncPendingLocks?: (l: string) => void;
          getPendingLocksJson?: () => string;
        };
      }
    ).SalatNative;

    if (!locksMountedRef.current) {
      locksMountedRef.current = true;
      // On initial mount, merge any locks created natively while WebView was closed instead of overwriting them
      try {
        const rawNative = nativeBridge?.getPendingLocksJson?.();
        if (rawNative && rawNative !== '[]') {
          const nativeList = JSON.parse(rawNative) as PendingPrayerLock[];
          if (Array.isArray(nativeList) && nativeList.length > 0) {
            const freshLogs = loadSavedLogs();
            setPendingLocks((prev) => {
              const merged = [...prev];
              let changed = false;
              for (const item of nativeList) {
                const done = Boolean(freshLogs[item.dateKey]?.[item.prayerId]);
                if (!done && !merged.some((x) => x.key === item.key)) {
                  merged.push(item);
                  changed = true;
                }
              }
              if (!changed) return prev;
              merged.sort((a, b) => {
                if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
                return (PRAYER_ORDER[a.prayerId] ?? 0) - (PRAYER_ORDER[b.prayerId] ?? 0);
              });
              try {
                localStorage.setItem(STORAGE_LOCKS_KEY, JSON.stringify(merged));
              } catch {
                // Ignore storage error
              }
              return merged;
            });
          }
        }
      } catch {
        // Ignore bridge error
      }
      return;
    }

    const serialized = JSON.stringify(pendingLocks);
    try {
      localStorage.setItem(STORAGE_LOCKS_KEY, serialized);
    } catch {
      // Ignore storage error
    }
    try {
      nativeBridge?.syncPendingLocks?.(serialized);
    } catch {
      // Ignore bridge error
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

  // Smooth heartbeat clock (1s when virtual time simulator is active, 30s normally for Infinix Hot 8 efficiency)
  useEffect(() => {
    const intervalMs = simOffsetMs !== 0 ? 1000 : 30_000;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setNow(new Date(Date.now() + simOffsetRef.current));
    }, intervalMs);

    // Compute ms until local midnight so daily renewal fires promptly even if app stays open
    let midnightTimerId: number | null = null;
    try {
      const simDate = new Date(Date.now() + simOffsetRef.current);
      const parts = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone: city.timeZone,
      }).formatToParts(simDate);
      const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
      const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
      const ss = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
      const secsLeftToday = Math.max(2, 86400 - (hh * 3600 + mm * 60 + ss) + 1);
      midnightTimerId = window.setTimeout(() => {
        setNow(new Date(Date.now() + simOffsetRef.current));
      }, secsLeftToday * 1000);
    } catch {
      // Fallback ignored; heartbeat still refreshes midnight cleanly
    }

    const handleWakeRefresh = () => {
      if (document.visibilityState !== 'hidden') {
        setNow(new Date(Date.now() + simOffsetRef.current));
      }
    };
    document.addEventListener('visibilitychange', handleWakeRefresh);
    window.addEventListener('focus', handleWakeRefresh);
    window.addEventListener('pageshow', handleWakeRefresh);

    return () => {
      window.clearInterval(id);
      if (midnightTimerId !== null) window.clearTimeout(midnightTimerId);
      document.removeEventListener('visibilitychange', handleWakeRefresh);
      window.removeEventListener('focus', handleWakeRefresh);
      window.removeEventListener('pageshow', handleWakeRefresh);
    };
  }, [city.timeZone, schedule.localDateKey, simOffsetMs]);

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

  // Sync exact API prayer times (up to 30 upcoming days) & city to Android native alarms + home widget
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
        const baseMs = Date.now();
        const entries: Array<{
          id: PrayerId;
          nameAr: string;
          triggerAtMs: number;
          time24h: string;
          dateKey: string;
        }> = [];
        const daysToSync = apiTimings && apiTimings.length > 0 ? 30 : 3;

        for (let offset = 0; offset < daysToSync; offset++) {
          const dayDate = new Date(baseMs + offset * 24 * 60 * 60 * 1000);
          const daySched = calculateDailySchedule(city, dayDate, apiTimings);
          if (offset >= 2 && daySched.source === 'astronomical') {
            break;
          }
          for (const p of daySched.prayers) {
            if (!p.isObligatory) continue;
            entries.push({
              id: p.id,
              nameAr: p.nameAr,
              triggerAtMs: p.time.getTime(),
              time24h: p.formatted24h,
              dateKey: daySched.localDateKey,
            });
          }
        }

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
      const nowTs = Date.now() + simOffsetRef.current;
      const key = `${schedule.localDateKey}-${prayer.id}`;

      if (settings.reminderMode === 'repeat_reminder' && !options?.forceLock) {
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
        triggeredAt: nowTs,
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

  // Schedule an exact timeout for the earliest upcoming prayer, pre-Adhan alert, or repeat reminder
  useEffect(() => {
    const nowMs = Date.now() + simOffsetRef.current;
    const maxAheadMs = 24 * 60 * 60 * 1000;
    const candidates: number[] = [];

    for (const p of schedule.prayers) {
      if (!p.isObligatory) continue;
      const t = p.time.getTime();
      if (t > nowMs && t - nowMs <= maxAheadMs) {
        candidates.push(t);
      }
      if (settings.preAdhanMinutes > 0) {
        const pre = t - settings.preAdhanMinutes * 60_000;
        if (pre > nowMs && pre - nowMs <= maxAheadMs) {
          candidates.push(pre);
        }
      }
    }

    if (settings.reminderMode === 'repeat_reminder' && activeRepeatPrayer) {
      const nextRepeatAt =
        activeRepeatPrayer.lastNotifiedAt + settings.repeatReminderMinutes * 60_000;
      if (nextRepeatAt > nowMs && nextRepeatAt - nowMs <= maxAheadMs) {
        candidates.push(nextRepeatAt);
      }
    }

    if (candidates.length === 0) return;
    const earliestMs = Math.min(...candidates);
    const delayMs = Math.max(50, earliestMs - nowMs + 80);

    const timerId = window.setTimeout(() => {
      setNow(new Date(Date.now() + simOffsetRef.current));
    }, delayMs);

    return () => window.clearTimeout(timerId);
  }, [
    schedule.prayers,
    settings.preAdhanMinutes,
    settings.reminderMode,
    settings.repeatReminderMinutes,
    activeRepeatPrayer,
    simOffsetMs,
  ]);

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
        setPendingLocks((prev) =>
          prev.filter((item) => !(item.prayerId === adhanParam && item.dateKey === targetDateKey))
        );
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
        setPendingLocks((prev) =>
          prev.filter((item) => !(item.prayerId === pid && item.dateKey === targetDateKey))
        );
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
    // On real Android APK without virtual simulation active, native services handle background alerts.
    // In interactive preview or virtual clock simulator, run web watcher seamlessly.
    if ((isAndroidNativeShell && simOffsetRef.current === 0) || !useNativeAppShell) return;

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
      if (settings.reminderMode === 'strict_lock' || settings.reminderMode === 'app_blocker') {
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
  const previousTabRef = useRef<AppTab>('home');

  const handleSelectTab = useCallback((tab: AppTab) => {
    if (tab !== 'adhkar') {
      setAdhkarInitialTab(undefined);
    }
    if (activeTabRef.current !== tab) {
      if (tab === 'settings') {
        previousTabRef.current = activeTabRef.current;
      }
      uiSounds.playSoftTap();
      window.scrollTo({ top: 0, behavior: 'auto' });
      if (tab !== 'home') {
        try {
          window.history.pushState({ salatTab: tab }, '', window.location.href);
        } catch {
          // Ignore history restriction
        }
      }
    }
    setActiveTab(tab);
  }, []);

  const handleExitSettings = useCallback(() => {
    const targetTab = previousTabRef.current === 'settings' ? 'home' : previousTabRef.current;
    uiSounds.playSoftTap();
    window.scrollTo({ top: 0, behavior: 'auto' });
    setActiveTab(targetTab);
  }, []);

  const backNavStateRef = useRef({
    activeTab,
    cityModalOpen,
    hadithModalOpen,
    bugReportModalOpen,
    achievementsModalOpen,
    activeReward,
    devPreviewOpen,
    showOnboarding,
    activeAdhanPrayer,
    pendingLocksLength: pendingLocks.length,
    settingsReminderMode: settings.reminderMode,
  });
  backNavStateRef.current = {
    activeTab,
    cityModalOpen,
    hadithModalOpen,
    bugReportModalOpen,
    achievementsModalOpen,
    activeReward,
    devPreviewOpen,
    showOnboarding,
    activeAdhanPrayer,
    pendingLocksLength: pendingLocks.length,
    settingsReminderMode: settings.reminderMode,
  };

  useEffect(() => {
    const win = window as unknown as {
      __salatHandleAndroidBack?: () => boolean;
    };

    const handleBackAction = (): boolean => {
      const s = backNavStateRef.current;
      if (
        (s.settingsReminderMode === 'strict_lock' && (s.activeAdhanPrayer || s.pendingLocksLength > 0)) ||
        (s.settingsReminderMode === 'app_blocker' && Boolean(s.activeAdhanPrayer))
      ) {
        return true; // Never allow backing out of strict prayer lock or active Adhan call
      }
      if (s.devPreviewOpen) {
        setDevPreviewOpen(false);
        return true;
      }
      if (s.bugReportModalOpen) {
        setBugReportModalOpen(false);
        return true;
      }
      if (s.cityModalOpen) {
        setCityModalOpen(false);
        return true;
      }
      if (s.showOnboarding) {
        handleCompleteOnboarding();
        return true;
      }
      if (s.hadithModalOpen) {
        setHadithModalOpen(false);
        return true;
      }
      if (s.achievementsModalOpen) {
        setAchievementsModalOpen(false);
        return true;
      }
      if (s.activeReward) {
        setActiveReward(null);
        return true;
      }
      if (s.activeTab === 'settings') {
        handleExitSettings();
        return true;
      }
      if (s.activeTab !== 'home') {
        setActiveTab('home');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return true;
      }
      return false;
    };

    win.__salatHandleAndroidBack = handleBackAction;

    const handlePopState = () => {
      const s = backNavStateRef.current;
      if (s.settingsReminderMode === 'strict_lock' && s.pendingLocksLength > 0) {
        return; // ReminderScreen handles lock popstate
      }
      if (s.activeTab === 'settings') {
        handleExitSettings();
      } else if (s.activeTab !== 'home') {
        setActiveTab('home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      delete win.__salatHandleAndroidBack;
      window.removeEventListener('popstate', handlePopState);
    };
  }, [handleExitSettings, handleCompleteOnboarding]);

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
    if (p?.isObligatory && p.time.getTime() > Date.now() + simOffsetRef.current) {
      return;
    }
    mark(sched.localDateKey, prayerId, true, p?.nameAr, true);
  }, []);

  const ensureInteractiveAppForSim = useCallback(() => {
    setAdminOpen(false);
    setWebsiteSplashVisible(false);
    setShowSplash(false);
    setShowOnboarding(false);
    setPreviewMobileApp(true);
  }, []);

  const jumpToVirtualMs = useCallback(
    (targetMs: number, clearTriggers = true) => {
      ensureInteractiveAppForSim();
      const nextOffset = targetMs - Date.now();
      simOffsetRef.current = nextOffset;
      setSimOffsetMs(nextOffset);
      lastCheckedMsRef.current = targetMs - 100;
      if (clearTriggers) {
        triggeredKeysRef.current.clear();
        triggeredAlertsRef.current.clear();
      }
      setNow(new Date(targetMs));
    },
    [ensureInteractiveAppForSim]
  );

  const handleJumpSimDays = useCallback(
    (days: number) => {
      const currentVirtual = Date.now() + simOffsetRef.current;
      jumpToVirtualMs(currentVirtual + days * 24 * 60 * 60 * 1000, true);
    },
    [jumpToVirtualMs]
  );

  const handleJumpBeforeMidnight = useCallback(() => {
    const currentVirtual = Date.now() + simOffsetRef.current;
    let deltaSecs = 10;
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone: city.timeZone,
      }).formatToParts(new Date(currentVirtual));
      const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
      const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
      const ss = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
      const targetSec = 23 * 3600 + 59 * 60 + 55;
      const currentSec = hh * 3600 + mm * 60 + ss;
      deltaSecs = targetSec - currentSec;
    } catch {
      deltaSecs = 10;
    }
    jumpToVirtualMs(currentVirtual + deltaSecs * 1000, true);
  }, [city.timeZone, jumpToVirtualMs]);

  const handleResetSimTime = useCallback(() => {
    const realMs = Date.now();
    simOffsetRef.current = 0;
    setSimOffsetMs(0);
    lastCheckedMsRef.current = realMs;
    triggeredKeysRef.current.clear();
    triggeredAlertsRef.current.clear();
    setNow(new Date(realMs));
  }, []);

  const handleJumpBeforePrayer = useCallback(
    (prayer: PrayerEntry) => {
      void adhanAudio.unlock();
      // If prayer was already marked completed during an earlier test, uncheck it so full arrival triggers cleanly
      if (completedByDate[schedule.localDateKey]?.[prayer.id]) {
        setCompletedByDate((prev) => {
          const prevDay = prev[schedule.localDateKey] ?? {};
          const updated = {
            ...prev,
            [schedule.localDateKey]: { ...prevDay, [prayer.id]: false },
          };
          try {
            localStorage.setItem(STORAGE_LOG_KEY, JSON.stringify(updated));
          } catch {
            // Ignore storage error
          }
          return updated;
        });
      }
      setActiveAdhanPrayer(null);
      setPendingLocks([]);
      setActiveRepeatPrayer(null);
      setActiveTab('home');
      jumpToVirtualMs(prayer.time.getTime() - 4000, true);
    },
    [completedByDate, schedule.localDateKey, jumpToVirtualMs]
  );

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
    setPendingLocks((prev) => prev.filter((item) => item.key !== `${dateKey}-${prayerId}`));
    mark(dateKey, prayerId, true, prayerNameAr, true);
  }, []);

  const handleAdhanFinish = useCallback(() => {
    setActiveAdhanPrayer(null);
  }, []);

  // Focus Interrupt 1 (Adhan Screen): displayed during Adhan in app_blocker, strict_lock, or Dev Preview
  if (
    useNativeAppShell &&
    (settings.reminderMode === 'strict_lock' ||
      settings.reminderMode === 'app_blocker' ||
      devForceLockPreview) &&
    activeAdhanPrayer
  ) {
    const shouldFadeIn =
      settings.fadeInMode === 'all' ||
      (settings.fadeInMode === 'fajr' && activeAdhanPrayer.prayerId === 'fajr');

    return (
      <AdhanScreen
        prayerKey={`${activeAdhanPrayer.key}-${activeAdhanPrayer.triggeredAt}`}
        city={city}
        prayerNameAr={activeAdhanPrayer.prayerNameAr}
        voiceId={settings.adhanVoiceId}
        fadeInSeconds={shouldFadeIn ? 10 : 0}
        onFinishOrDismiss={handleAdhanFinish}
      />
    );
  }

  // Focus Interrupt 2 (Strict Lock or Dev Preview): Inescapable Reminder Lock Screen inside Salat
  // In app_blocker mode, Salat stays accessible (Quran/Adhkar/Home confirmation) while other apps are blocked outside.
  if (useNativeAppShell && (settings.reminderMode === 'strict_lock' || devForceLockPreview) && pendingLocks.length > 0) {
    return (
      <ReminderScreen
        pendingQueue={pendingLocks}
        todayDateKey={schedule.localDateKey}
        onConfirmCurrentPrayer={handleConfirmCurrentLock}
      />
    );
  }

  // Build shared DevPreviewModal node so it can open from website OR app seamlessly
  const devPreviewModalNode = devPreviewOpen ? (
    <DevPreviewModal
      isOpen={devPreviewOpen}
      authToken={adminToken}
      onAuthTokenChange={setAdminToken}
      prayers={schedule.prayers}
      simulatedNow={now}
      simOffsetMs={simOffsetMs}
      hijriDateAr={schedule.hijriDateAr}
      gregorianDateAr={schedule.gregorianDateAr}
      timeZone={city.timeZone}
      onJumpDays={handleJumpSimDays}
      onJumpBeforeMidnight={handleJumpBeforeMidnight}
      onResetSimTime={handleResetSimTime}
      onJumpBeforePrayer={handleJumpBeforePrayer}
      onTriggerAdhanFlow={(prayer) => {
        ensureInteractiveAppForSim();
        setDevForceLockPreview(true);
        triggerPrayerArrival(prayer, { forceLock: true });
      }}
      onTriggerReminderDirect={(prayer) => {
        ensureInteractiveAppForSim();
        setDevForceLockPreview(true);
        enqueueLock({
          key: `${schedule.localDateKey}-${prayer.id}`,
          dateKey: schedule.localDateKey,
          prayerId: prayer.id,
          prayerNameAr: prayer.nameAr,
          time24h: prayer.formatted24h,
          triggeredAt: Date.now() + simOffsetRef.current,
        });
      }}
      onTriggerOverlapFlow={() => {
        const maghrib = schedule.prayers.find((p) => p.id === 'maghrib');
        const isha = schedule.prayers.find((p) => p.id === 'isha');
        if (!maghrib || !isha) return;
        ensureInteractiveAppForSim();
        setDevForceLockPreview(true);
        const nowTs = Date.now() + simOffsetRef.current;
        const mLock: PendingPrayerLock = {
          key: `${schedule.localDateKey}-maghrib`,
          dateKey: schedule.localDateKey,
          prayerId: 'maghrib',
          prayerNameAr: maghrib.nameAr,
          time24h: maghrib.formatted24h,
          triggeredAt: nowTs,
        };
        const iLock: PendingPrayerLock = {
          key: `${schedule.localDateKey}-isha`,
          dateKey: schedule.localDateKey,
          prayerId: 'isha',
          prayerNameAr: isha.nameAr,
          time24h: isha.formatted24h,
          triggeredAt: nowTs + 1000,
        };
        enqueueLock(mLock);
        enqueueLock(iLock);
        setActiveAdhanPrayer(iLock);
      }}
      onTriggerRepeatReminderTest={() => {
        ensureInteractiveAppForSim();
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
        const nowTs = Date.now() + simOffsetRef.current;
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
        ensureInteractiveAppForSim();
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
        ensureInteractiveAppForSim();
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
        ensureInteractiveAppForSim();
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
        ensureInteractiveAppForSim();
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
        ensureInteractiveAppForSim();
        setShowSplash(true);
      }}
      onReplayOnboarding={() => {
        ensureInteractiveAppForSim();
        setShowOnboarding(true);
      }}
      onClose={() => setDevPreviewOpen(false)}
    />
  ) : null;

  // Website Visitor Experience & Protected Admin Portal
  if (adminOpen || !useNativeAppShell) {
    if (adminOpen) {
      return (
        <Suspense fallback={<TabFallback />}>
          <AdminPortal
            authToken={adminToken}
            onAuthTokenChange={setAdminToken}
            onBackToWebsite={handleCloseAdmin}
            onOpenLabModal={() => {
              ensureInteractiveAppForSim();
              setDevPreviewOpen(true);
            }}
            onPreviewSplash={() => {
              handleCloseAdmin();
              setWebsiteSplashVisible(true);
            }}
            onPreviewOnboarding={() => {
              setAdminOpen(false);
              setPreviewMobileApp(true);
              setShowSplash(false);
              setShowOnboarding(true);
            }}
            onEnterMobilePreview={handleEnterMobileApp}
          />
          {devPreviewModalNode}
        </Suspense>
      );
    }

    if (promoOpen) {
      return (
        <Suspense fallback={<TabFallback />}>
          <PromoVideoStudio onBackToWebsite={handleClosePromoStudio} />
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<TabFallback />}>
        {websiteSplashVisible && (
          <SplashScreen
            subtitle="مواقيت الصلاة · المصحف · الأذكار"
            onComplete={() => setWebsiteSplashVisible(false)}
          />
        )}

        <WebsitePortal
          city={city}
          now={now}
          schedule={schedule}
          currentHadith={HADITHS[hadithIndex]}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onOpenCityPicker={handleOpenCityPicker}
          onOpenHadith={handleOpenHadith}
          onEnterMobileAppPreview={handleEnterMobileApp}
          onOpenPromoStudio={handleOpenPromoStudio}
          onOpenBugReport={() => setBugReportModalOpen(true)}
          onSecretLabTrigger={handleOpenDevPreview}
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

        {bugReportModalOpen && (
          <ReportBugModal
            isOpen={bugReportModalOpen}
            defaultCategory="website"
            cityNameAr={city.nameAr}
            theme={theme}
            screen="website"
            onClose={() => setBugReportModalOpen(false)}
          />
        )}

        {devPreviewModalNode}
      </Suspense>
    );
  }

  // Native Android App Shell (or Interactive Mobile App Preview)
  return (
    <div className="min-h-screen w-full bg-salat-bg text-salat-text flex flex-col transition-colors duration-200">
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
      {!showSplash && showOnboarding && (
        <Suspense fallback={null}>
          <OnboardingScreen
            cityNameAr={city.nameAr}
            reminderMode={settings.reminderMode}
            onSelectReminderMode={(mode) => handleUpdateSettings({ ...settings, reminderMode: mode })}
            onOpenCityPicker={handleOpenCityPicker}
            onComplete={handleCompleteOnboarding}
          />
        </Suspense>
      )}
      <OfflineIndicator />
      {!isAndroidNativeShell && (previewMobileApp || simOffsetMs !== 0) && (
        <div className="bg-salat-surface-soft text-salat-text border-b border-salat-border px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold truncate">
              {simOffsetMs !== 0
                ? `محاكاة: ${schedule.gregorianDateAr} · ${now.toLocaleTimeString('en-GB', { hour12: false })}`
                : 'معاينة تطبيق صلاتك التفاعلية'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {simOffsetMs !== 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setDevPreviewOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-salat-surface border border-salat-border px-2.5 py-1 font-semibold hover:border-salat-accent"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-salat-accent" aria-hidden="true" />
                  <span>المحاكي</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetSimTime}
                  className="inline-flex items-center gap-1 rounded-lg bg-salat-surface border border-salat-border px-2.5 py-1 font-semibold hover:border-salat-accent"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-salat-accent" aria-hidden="true" />
                  <span>الوقت الحقيقي</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setPreviewMobileApp(false)}
              className="rounded-lg bg-salat-accent text-salat-on-accent px-3 py-1 font-bold hover:opacity-90 transition-opacity"
            >
              العودة للموقع
            </button>
          </div>
        </div>
      )}
      {/* Desktop Top Bar */}
      <header className="hidden md:block border-b border-salat-border/70 bg-salat-bg/[0.96] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleSelectTab('home')}
            className="font-display text-lg font-bold text-salat-text whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-salat-accent rounded-lg"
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
                      ? 'text-salat-text font-semibold'
                      : 'text-salat-muted hover:text-salat-text'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-salat-accent"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-salat-accent text-salat-on-accent text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-salat-accent-glow"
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
          <div key="tab-home" className="animate-tab-enter">
            <HomeScreen
              city={city}
              now={now}
              simOffsetMs={simOffsetMs}
              schedule={schedule}
              completedPrayers={todayCompleted}
              completedByDate={completedByDate}
              streakDays={achievementsSummary.streak.currentStreakDays}
              achievementsSummary={achievementsSummary}
              currentHadith={HADITHS[hadithIndex]}
              theme={theme}
              sunnahFastingEnabled={settings.sunnahFastingEnabled}
              activeRepeatPrayer={
                activeRepeatPrayer ??
                (settings.reminderMode === 'app_blocker' && pendingLocks.length > 0
                  ? {
                      key: pendingLocks[0].key,
                      dateKey: pendingLocks[0].dateKey,
                      prayerId: pendingLocks[0].prayerId,
                      prayerNameAr: pendingLocks[0].prayerNameAr,
                      time24h: pendingLocks[0].time24h,
                      triggeredAt: pendingLocks[0].triggeredAt,
                      lastNotifiedAt: pendingLocks[0].triggeredAt,
                      repeatCount: 1,
                    }
                  : null)
              }
              onConfirmRepeatPrayer={handleConfirmRepeatPrayer}
              onToggleTheme={handleToggleTheme}
              onOpenCityPicker={handleOpenCityPicker}
              onOpenHadith={handleOpenHadith}
              onOpenFullDayReward={handleOpenFullDayReward}
              onOpenAchievements={handleOpenAchievements}
              onTogglePrayerCompleted={handleTogglePrayerFromHome}
              onSecretTrigger={handleOpenAdmin}
            />
          </div>
        )}

        {activeTab === 'adhkar' && (
          <div key="tab-adhkar" className="animate-tab-enter">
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
                onExitAdhkar={() => handleSelectTab('home')}
              />
            </Suspense>
          </div>
        )}

        {(activeTab === 'quran' || isQuranAudioActive) && (
          <div className={activeTab === 'quran' ? 'animate-tab-enter' : 'hidden'}>
            <Suspense fallback={<TabFallback />}>
              <QuranScreen
                celestialPeriod={schedule.celestialPeriod}
                cityNameAr={city.nameAr}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                onOpenCityPicker={handleOpenCityPicker}
                onExitQuran={() => handleSelectTab('home')}
              />
            </Suspense>
          </div>
        )}

        {activeTab === 'settings' && (
          <div key="tab-settings" className="animate-tab-enter">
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
                onReplayOnboarding={() => setShowOnboarding(true)}
                onOpenBugReport={() => setBugReportModalOpen(true)}
                onExitSettings={handleExitSettings}
              />
            </Suspense>
          </div>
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

      {/* In-App APK Auto-Update Banner (only when a newer GitHub release is available) */}
      {availableUpdate && !showSplash && !showOnboarding && (
        <div
          role="region"
          aria-label="تحديث جديد للتطبيق"
          className="fixed inset-x-4 bottom-24 md:bottom-6 md:max-w-md md:mx-auto z-40 rounded-2xl bg-salat-surface border border-salat-accent/45 shadow-[0_14px_34px_rgba(0,0,0,0.45)] p-3.5 flex items-center justify-between gap-3 animate-sheet-enter"
        >
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-title text-xs font-bold text-salat-text">
              يتوفر تحديث جديد · الإصدار {availableUpdate.latestVersion}
            </span>
            <span className="text-[11px] text-salat-muted truncate">
              {updateProgress?.status === 'downloading'
                ? `جارٍ تحميل التحديث: ${updateProgress.progress}%`
                : updateProgress?.message || 'تحسينات في الأداء والتنبيهات'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={updateProgress?.status === 'downloading'}
              onClick={() => {
                triggerHaptic('tap');
                triggerNativeApkUpdate(availableUpdate.downloadUrl, setUpdateProgress);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-salat-accent text-salat-on-accent px-3 py-2 min-h-[40px] text-xs font-bold disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>تحديث</span>
            </button>

            <button
              type="button"
              aria-label="إغلاق إشعار التحديث"
              onClick={() => {
                dismissUpdateVersion(availableUpdate.latestVersion);
                setAvailableUpdate(null);
              }}
              className="inline-flex items-center justify-center rounded-xl min-w-[36px] min-h-[40px] text-salat-muted hover:text-salat-text"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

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

        {bugReportModalOpen && (
          <ReportBugModal
            isOpen={bugReportModalOpen}
            defaultCategory={
              activeTab === 'quran'
                ? 'quran'
                : activeTab === 'adhkar'
                ? 'adhkar_tasbih'
                : activeTab === 'settings'
                ? 'settings_widget'
                : 'prayer_adhan'
            }
            cityNameAr={city.nameAr}
            theme={theme}
            screen={activeTab}
            onClose={() => setBugReportModalOpen(false)}
          />
        )}

        {devPreviewModalNode}
      </Suspense>
    </div>
  );
}
