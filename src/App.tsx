import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CITIES, CityLocation, DEFAULT_CITY } from './data/cities';
import { HADITHS } from './data/hadiths';
import { calculateDailySchedule, PrayerEntry, PrayerId } from './utils/prayerService';
import { adhanAudio } from './utils/adhanAudio';
import { quranAudio } from './utils/quranAudio';
import { ApiPrayerTimingDay, fetchPrayerTimesByCityId } from './utils/salahApi';
import { HomeScreen } from './components/HomeScreen';
import { AdhanScreen } from './components/AdhanScreen';
import { PendingPrayerLock, ReminderScreen } from './components/ReminderScreen';
import { CitySelectorModal } from './components/CitySelectorModal';
import { HadithModal } from './components/HadithModal';
import { DevPreviewModal } from './components/DevPreviewModal';
import { PrayerRewardModal, RewardState } from './components/PrayerRewardModal';
import { AppTab, BottomNav } from './components/BottomNav';
import { QuranScreen } from './components/QuranScreen';

const STORAGE_CITY_KEY = 'prayer_app_city_v1';
const STORAGE_THEME_KEY = 'prayer_app_theme_v1';
const STORAGE_LOG_KEY = 'prayer_app_completed_v1';
const STORAGE_LOCKS_KEY = 'prayer_app_pending_locks_v1';

const OBLIGATORY_IDS: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_ORDER: Record<PrayerId, number> = {
  fajr: 0,
  sunrise: 1,
  dhuhr: 2,
  asr: 3,
  maghrib: 4,
  isha: 5,
};

function isDayComplete(dayMap?: Record<string, boolean>): boolean {
  if (!dayMap) return false;
  return OBLIGATORY_IDS.every((id) => Boolean(dayMap[id]));
}

function countDayCompleted(dayMap?: Record<string, boolean>): number {
  if (!dayMap) return 0;
  return OBLIGATORY_IDS.filter((id) => Boolean(dayMap[id])).length;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function computeStreakStats(
  logs: Record<string, Record<string, boolean>>,
  todayKey: string
): { streakDays: number; totalFullDays: number } {
  const allKeys = Object.keys(logs);
  const totalFullDays = allKeys.filter((k) => isDayComplete(logs[k])).length;

  let streakDays = 0;
  let cursor = isDayComplete(logs[todayKey]) ? todayKey : shiftDateKey(todayKey, -1);

  for (let i = 0; i < 90; i++) {
    if (isDayComplete(logs[cursor])) {
      streakDays += 1;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  return { streakDays, totalFullDays };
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

export default function App() {
  const [city, setCity] = useState<CityLocation>(loadSavedCity);
  const [theme, setTheme] = useState<'dark' | 'light'>(loadSavedTheme);
  const [now, setNow] = useState<Date>(() => new Date());
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [apiTimings, setApiTimings] = useState<ApiPrayerTimingDay[] | null>(null);

  // Silent background Focus state: Adhan overlay & persistent pending prayer locks
  const [activeAdhanPrayer, setActiveAdhanPrayer] = useState<PendingPrayerLock | null>(null);
  const [pendingLocks, setPendingLocks] = useState<PendingPrayerLock[]>(loadSavedPendingLocks);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [hadithModalOpen, setHadithModalOpen] = useState(false);
  const [devPreviewOpen, setDevPreviewOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('test') === '1';
  });
  const [hadithIndex, setHadithIndex] = useState(0);
  const [activeReward, setActiveReward] = useState<RewardState | null>(null);
  const [completedByDate, setCompletedByDate] = useState<Record<string, Record<string, boolean>>>(
    loadSavedLogs
  );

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

  // Fetch official Habous prayer timings from api-salah.vercel.app proxy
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
  }, [city.apiCityId]);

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

  // Persist Focus Lock queue across page reloads
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOCKS_KEY, JSON.stringify(pendingLocks));
    } catch {
      // Ignore storage error
    }
  }, [pendingLocks]);

  // Live 1-second clock tick + refresh on tab focus
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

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

  const schedule = useMemo(
    () => calculateDailySchedule(city, now, apiTimings),
    [city, now, apiTimings]
  );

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
    (prayer: PrayerEntry) => {
      if (!prayer.isObligatory) return;
      quranAudio.stop();
      const lockItem: PendingPrayerLock = {
        key: `${schedule.localDateKey}-${prayer.id}`,
        dateKey: schedule.localDateKey,
        prayerId: prayer.id,
        prayerNameAr: prayer.nameAr,
        time24h: prayer.formatted24h,
        triggeredAt: Date.now(),
      };
      enqueueLock(lockItem);
      setActiveAdhanPrayer(lockItem);
    },
    [enqueueLock, schedule.localDateKey]
  );

  // Silent Background Watcher: detects whenever any obligatory prayer time crosses between ticks
  // (including if the tab/device slept in the background across one or multiple prayers)
  const lastCheckedMsRef = useRef<number>(Date.now());
  const triggeredKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const prevMs = lastCheckedMsRef.current;
    const currMs = now.getTime();
    lastCheckedMsRef.current = currMs;

    if (currMs <= prevMs) return;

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
      enqueueLock({
        key,
        dateKey: schedule.localDateKey,
        prayerId: prayer.id,
        prayerNameAr: prayer.nameAr,
        time24h: prayer.formatted24h,
        triggeredAt: currMs,
      });
      latestPrayer = prayer;
    }

    if (latestPrayer) {
      triggerPrayerArrival(latestPrayer);
    }
  }, [now, schedule, completedByDate, enqueueLock, triggerPrayerArrival]);

  const handleSelectCity = (nextCity: CityLocation) => {
    setCity(nextCity);
    try {
      localStorage.setItem(STORAGE_CITY_KEY, JSON.stringify(nextCity));
    } catch {
      // Ignore storage error
    }
  };

  const todayCompleted = completedByDate[schedule.localDateKey] ?? {};
  const streakStats = useMemo(
    () => computeStreakStats(completedByDate, schedule.localDateKey),
    [completedByDate, schedule.localDateKey]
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

    if (nextVal && dateKey === schedule.localDateKey) {
      const nextCount = countDayCompleted(updatedDayMap);
      const nextStats = computeStreakStats(updatedLogs, schedule.localDateKey);

      if (nextCount === 5 && prevCount < 5) {
        setActiveReward({
          type: 'full-day',
          prayerId,
          prayerNameAr,
          completedCount: 5,
          streakDays: nextStats.streakDays,
          totalFullDays: nextStats.totalFullDays,
        });
      } else if (showSingleReward) {
        setActiveReward({
          type: 'single',
          prayerId,
          prayerNameAr,
          completedCount: nextCount,
          streakDays: nextStats.streakDays,
          totalFullDays: nextStats.totalFullDays,
        });
      }
    }
  };

  const handleConfirmCurrentLock = (lockItem: PendingPrayerLock) => {
    const remaining = pendingLocks.filter((item) => item.key !== lockItem.key);
    const willUnlockScreen = remaining.length === 0;

    setPendingLocks(remaining);
    markPrayerCompleted(
      lockItem.dateKey,
      lockItem.prayerId,
      true,
      lockItem.prayerNameAr,
      willUnlockScreen
    );
  };

  const handleAdhanFinish = useCallback(() => {
    setActiveAdhanPrayer(null);
  }, []);

  // Focus Interrupt 1: Adhan Screen (plays Azan.mp3, then moves directly to Reminder Lock Screen)
  if (activeAdhanPrayer) {
    return (
      <AdhanScreen
        prayerKey={`${activeAdhanPrayer.key}-${activeAdhanPrayer.triggeredAt}`}
        city={city}
        prayerNameAr={activeAdhanPrayer.prayerNameAr}
        onFinishOrDismiss={handleAdhanFinish}
      />
    );
  }

  // Focus Interrupt 2: Inescapable Reminder Lock Screen
  if (pendingLocks.length > 0) {
    return (
      <ReminderScreen
        pendingQueue={pendingLocks}
        todayDateKey={schedule.localDateKey}
        onConfirmCurrentPrayer={handleConfirmCurrentLock}
      />
    );
  }

  // Clean Home Screen (Focus Lock runs silently in the background)
  return (
    <div className="min-h-screen w-full bg-[#F9F9FF] dark:bg-[#10131A] text-[#191C23] dark:text-[#F5F6FA] flex flex-col">
      {/* Desktop Top Bar (3-zone contract: Brand — Nav Links — Primary Action) */}
      <header className="hidden md:block border-b border-[#D4C4B1]/60 dark:border-[#2A2E37] bg-[#F9F9FF]/90 dark:bg-[#10131A]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] whitespace-nowrap shrink-0"
          >
            مواقيت الصلاة
          </button>

          <nav aria-label="التنقل العلوي" className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'home'
                  ? 'text-[#191C23] dark:text-[#F5F6FA] border-b-2 border-[#F4B858]'
                  : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
              }`}
            >
              الرئيسية
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quran')}
              className={`py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'quran'
                  ? 'text-[#191C23] dark:text-[#F5F6FA] border-b-2 border-[#F4B858]'
                  : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
              }`}
            >
              القرآن
            </button>
            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              className="py-2 text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] transition-colors whitespace-nowrap shrink-0"
            >
              المدن
            </button>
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
              className="px-4 py-2 min-h-[40px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
            >
              {city.nameAr}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 w-full">
        {activeTab === 'home' ? (
          <HomeScreen
            city={city}
            now={now}
            schedule={schedule}
            completedPrayers={todayCompleted}
            streakDays={streakStats.streakDays}
            currentHadith={HADITHS[hadithIndex]}
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            onOpenCityPicker={() => setCityModalOpen(true)}
            onOpenHadith={() => setHadithModalOpen(true)}
            onOpenFullDayReward={() =>
              setActiveReward({
                type: 'full-day',
                completedCount: 5,
                streakDays: streakStats.streakDays,
                totalFullDays: streakStats.totalFullDays,
              })
            }
            onTogglePrayerCompleted={(prayerId) => {
              const p = schedule.prayers.find((item) => item.id === prayerId);
              markPrayerCompleted(schedule.localDateKey, prayerId, undefined, p?.nameAr, false);
            }}
            onSecretTrigger={() => setDevPreviewOpen(true)}
          />
        ) : (
          <QuranScreen />
        )}
      </main>

      {/* Floating Oval Bottom Navigation Dock (Home & Quran only; never shown on Focus Lock screens) */}
      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      {/* City Selector & Hadith Reader Modals */}
      <CitySelectorModal
        isOpen={cityModalOpen}
        selectedCity={city}
        onSelectCity={handleSelectCity}
        onClose={() => setCityModalOpen(false)}
      />

      <HadithModal
        isOpen={hadithModalOpen}
        hadith={HADITHS[hadithIndex]}
        currentIndex={hadithIndex}
        totalCount={HADITHS.length}
        onPrev={() =>
          setHadithIndex((prev) => (prev - 1 + HADITHS.length) % HADITHS.length)
        }
        onNext={() => setHadithIndex((prev) => (prev + 1) % HADITHS.length)}
        onClose={() => setHadithModalOpen(false)}
      />

      <PrayerRewardModal
        reward={activeReward}
        completedPrayers={todayCompleted}
        onClose={() => setActiveReward(null)}
      />

      <DevPreviewModal
        isOpen={devPreviewOpen}
        prayers={schedule.prayers}
        onTriggerAdhanFlow={triggerPrayerArrival}
        onTriggerReminderDirect={(prayer) => {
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
        onResetTodayCompleted={() => {
          setCompletedByDate((prev) => {
            const updated = { ...prev, [schedule.localDateKey]: {} };
            try {
              localStorage.setItem(STORAGE_LOG_KEY, JSON.stringify(updated));
            } catch {
              // Ignore storage error
            }
            return updated;
          });
        }}
        onClose={() => setDevPreviewOpen(false)}
      />
    </div>
  );
}
