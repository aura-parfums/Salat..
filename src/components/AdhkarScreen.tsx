import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  MapPin,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ADHKAR_CATEGORIES,
  AdhkarCategoryId,
  FATIMA_TASBIH_PHASES,
  FREE_TASBIH_PHRASES,
} from '../data/adhkar';
import { CelestialPeriod } from '../utils/prayerService';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { SanctuaryHeroBanner } from './SanctuaryHeroBanner';

export type AdhkarScreenTab = AdhkarCategoryId | 'tasbih';

interface AdhkarScreenProps {
  todayDateKey: string;
  celestialPeriod: CelestialPeriod;
  heroImageSrc: string;
  cityNameAr: string;
  theme: 'dark' | 'light';
  uiSoundsEnabled?: boolean;
  onToggleUiSounds?: () => void;
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
}

const STORAGE_ADHKAR_PROGRESS_KEY = 'prayer_app_adhkar_progress_v1';

interface DailyWirdItem {
  id: string;
  titleAr: string;
  textAr: string;
  virtueAr: string;
  targetCount: number;
}

const DAILY_RENEWING_AWARD_ITEMS: DailyWirdItem[] = [
  {
    id: 'wird-subhanallah',
    titleAr: 'وِرد اليوم المتجدد',
    textAr: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
    virtueAr: 'كلمتان خفيفتان على اللسان ثقيلتان في الميزان',
    targetCount: 10,
  },
  {
    id: 'wird-istighfar',
    titleAr: 'وِرد اليوم المتجدد',
    textAr: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ وَأَتُوبُ إِلَيْهِ',
    virtueAr: 'من أسباب تفريج الهموم وسعة الرزق ومغفرة الذنوب',
    targetCount: 3,
  },
  {
    id: 'wird-tahlil',
    titleAr: 'وِرد اليوم المتجدد',
    textAr: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    virtueAr: 'كانت له عدل عشر رقاب وكُتبت له مئة حسنة',
    targetCount: 10,
  },
  {
    id: 'wird-salawat',
    titleAr: 'وِرد اليوم المتجدد',
    textAr: 'اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
    virtueAr: 'من صلى عليّ صلاة صلى الله عليه بها عشراً',
    targetCount: 10,
  },
  {
    id: 'wird-hawqalah',
    titleAr: 'وِرد اليوم المتجدد',
    textAr: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ',
    virtueAr: 'كنز من كنوز الجنة وعون في الشدائد',
    targetCount: 7,
  },
  {
    id: 'wird-dhikr-allah',
    titleAr: 'وِرد اليوم المتجدد',
    textAr: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ',
    virtueAr: 'دعاء جامع لخير الدنيا والآخرة والتوفيق في الطاعة',
    targetCount: 3,
  },
  {
    id: 'wird-yunus',
    titleAr: 'وِرد اليوم المتجدد',
    textAr: 'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ',
    virtueAr: 'دعاء ذي النون؛ ما دعا به مسلم في شيء إلا استُجيب له',
    targetCount: 3,
  },
];

function getDailyWirdForDate(dateKey: string): DailyWirdItem {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) | 0;
  }
  return DAILY_RENEWING_AWARD_ITEMS[Math.abs(hash) % DAILY_RENEWING_AWARD_ITEMS.length];
}

function getSuggestedTabForPeriod(period: CelestialPeriod): AdhkarScreenTab {
  if (period === 'dawn') return 'morning';
  if (period === 'afternoon' || period === 'sunset') return 'evening';
  return 'after_prayer';
}

interface StoredAdhkarProgress {
  dateKey: string;
  counts: Record<string, number>;
  tasbihFreeCount: number;
  fatimaCyclesToday: number;
}

function loadAdhkarProgress(todayDateKey: string): StoredAdhkarProgress {
  try {
    const raw = localStorage.getItem(STORAGE_ADHKAR_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredAdhkarProgress>;
      if (parsed.dateKey === todayDateKey && parsed.counts) {
        return {
          dateKey: todayDateKey,
          counts: parsed.counts,
          tasbihFreeCount:
            typeof parsed.tasbihFreeCount === 'number' ? parsed.tasbihFreeCount : 0,
          fatimaCyclesToday:
            typeof parsed.fatimaCyclesToday === 'number' ? parsed.fatimaCyclesToday : 0,
        };
      }
    }
  } catch {
    // Ignore parse errors
  }
  return { dateKey: todayDateKey, counts: {}, tasbihFreeCount: 0, fatimaCyclesToday: 0 };
}

function writeAdhkarProgressSync(state: StoredAdhkarProgress): void {
  try {
    localStorage.setItem(STORAGE_ADHKAR_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage error
  }
}

const TOTAL_DAILY_DHIKR_ITEMS =
  ADHKAR_CATEGORIES.reduce((sum, cat) => sum + cat.items.length, 0) + 1;

const RING_RADIUS = 102;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const AdhkarScreen: React.FC<AdhkarScreenProps> = React.memo(
  ({
    todayDateKey,
    celestialPeriod,
    heroImageSrc,
    cityNameAr,
    theme,
    uiSoundsEnabled = true,
    onToggleUiSounds,
    onToggleTheme,
    onOpenCityPicker,
  }) => {
    const [activeTab, setActiveTab] = useState<AdhkarScreenTab>(() =>
      getSuggestedTabForPeriod(celestialPeriod)
    );
    const manualTabDateRef = useRef<string | null>(null);

    const [progress, setProgress] = useState<StoredAdhkarProgress>(() =>
      loadAdhkarProgress(todayDateKey)
    );

    const [tasbihMode, setTasbihMode] = useState<'fatima' | 'free'>('fatima');
    const [fatimaIndex, setFatimaIndex] = useState(0);
    const [fatimaPhaseCount, setFatimaPhaseCount] = useState(0);
    const [freePhraseIndex, setFreePhraseIndex] = useState(0);
    const lastTapRef = useRef<number>(0);

    // Debounced eMMC storage flush to keep taps instant on weak flash storage
    const pendingPersistRef = useRef<StoredAdhkarProgress | null>(null);
    const persistTimerRef = useRef<number | null>(null);

    const schedulePersist = useCallback((nextState: StoredAdhkarProgress) => {
      pendingPersistRef.current = nextState;
      if (persistTimerRef.current !== null) return;
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null;
        if (pendingPersistRef.current) {
          writeAdhkarProgressSync(pendingPersistRef.current);
          pendingPersistRef.current = null;
        }
      }, 360);
    }, []);

    const flushPendingPersist = useCallback(() => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      if (pendingPersistRef.current) {
        writeAdhkarProgressSync(pendingPersistRef.current);
        pendingPersistRef.current = null;
      }
    }, []);

    useEffect(() => {
      const handleVisibilityOrHide = () => {
        if (document.visibilityState === 'hidden') {
          flushPendingPersist();
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityOrHide);
      window.addEventListener('pagehide', flushPendingPersist);
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityOrHide);
        window.removeEventListener('pagehide', flushPendingPersist);
        flushPendingPersist();
      };
    }, [flushPendingPersist]);

    useEffect(() => {
      setProgress(loadAdhkarProgress(todayDateKey));
      setFatimaIndex(0);
      setFatimaPhaseCount(0);
      if (manualTabDateRef.current !== todayDateKey) {
        setActiveTab(getSuggestedTabForPeriod(celestialPeriod));
      }
    }, [todayDateKey, celestialPeriod]);

    const dailyWird = useMemo(() => getDailyWirdForDate(todayDateKey), [todayDateKey]);
    const dailyWirdCount = progress.counts[dailyWird.id] ?? 0;
    const isDailyWirdDone = dailyWirdCount >= dailyWird.targetCount;
    const dailyWirdPct = Math.min(100, Math.round((dailyWirdCount / dailyWird.targetCount) * 100));

    const completedDailyDhikrItems = useMemo(() => {
      return (
        ADHKAR_CATEGORIES.reduce(
          (sum, cat) =>
            sum +
            cat.items.filter((i) => (progress.counts[i.id] ?? 0) >= i.targetCount).length,
          0
        ) + (isDailyWirdDone ? 1 : 0)
      );
    }, [progress.counts, isDailyWirdDone]);

    const dailyProgressPct = Math.min(
      100,
      Math.round((completedDailyDhikrItems / Math.max(1, TOTAL_DAILY_DHIKR_ITEMS)) * 100)
    );

    const activeCategory = useMemo(
      () =>
        activeTab !== 'tasbih'
          ? ADHKAR_CATEGORIES.find((c) => c.id === activeTab) ?? ADHKAR_CATEGORIES[0]
          : null,
      [activeTab]
    );

    const completedInCategory = useMemo(() => {
      if (!activeCategory) return 0;
      return activeCategory.items.filter(
        (i) => (progress.counts[i.id] ?? 0) >= i.targetCount
      ).length;
    }, [activeCategory, progress.counts]);

    const handleIncrementDhikr = useCallback(
      (itemId: string, targetCount: number) => {
        setProgress((prev) => {
          const current = prev.counts[itemId] ?? 0;
          if (current >= targetCount) return prev;
          const nextVal = current + 1;
          const nextState: StoredAdhkarProgress = {
            ...prev,
            dateKey: todayDateKey,
            counts: { ...prev.counts, [itemId]: nextVal },
          };
          schedulePersist(nextState);

          if (nextVal >= targetCount) {
            triggerHaptic('success');
            uiSounds.playTasbihCycleChime();
          } else {
            triggerHaptic('tap');
            uiSounds.playTasbihTick();
          }
          return nextState;
        });
      },
      [todayDateKey, schedulePersist]
    );

    const handleResetCategory = useCallback(() => {
      if (!activeCategory) return;
      triggerHaptic('tap');
      uiSounds.playSoftTap();
      setProgress((prev) => {
        const nextCounts = { ...prev.counts };
        for (const item of activeCategory.items) {
          delete nextCounts[item.id];
        }
        const nextState: StoredAdhkarProgress = {
          ...prev,
          dateKey: todayDateKey,
          counts: nextCounts,
        };
        schedulePersist(nextState);
        return nextState;
      });
    }, [activeCategory, todayDateKey, schedulePersist]);

    const handleTasbihTap = useCallback(() => {
      const nowMs = performance.now();
      if (nowMs - lastTapRef.current < 36) return;
      lastTapRef.current = nowMs;

      if (tasbihMode === 'fatima') {
        const currentPhase = FATIMA_TASBIH_PHASES[fatimaIndex];
        const nextCount = fatimaPhaseCount + 1;

        if (nextCount >= currentPhase.target) {
          if (fatimaIndex < FATIMA_TASBIH_PHASES.length - 1) {
            triggerHaptic('success');
            uiSounds.playTasbihCycleChime();
            setFatimaIndex((i) => i + 1);
            setFatimaPhaseCount(0);
          } else {
            triggerHaptic('celebrate');
            uiSounds.playSuccessChime();
            setProgress((prev) => {
              const nextState: StoredAdhkarProgress = {
                ...prev,
                dateKey: todayDateKey,
                fatimaCyclesToday: prev.fatimaCyclesToday + 1,
              };
              schedulePersist(nextState);
              return nextState;
            });
            setFatimaIndex(0);
            setFatimaPhaseCount(0);
          }
        } else {
          triggerHaptic('tap');
          uiSounds.playTasbihTick();
          setFatimaPhaseCount(nextCount);
        }
      } else {
        setProgress((prev) => {
          const nextVal = prev.tasbihFreeCount + 1;
          const nextState: StoredAdhkarProgress = {
            ...prev,
            dateKey: todayDateKey,
            tasbihFreeCount: nextVal,
          };
          schedulePersist(nextState);

          if (nextVal % 100 === 0) {
            triggerHaptic('celebrate');
            uiSounds.playSuccessChime();
          } else if (nextVal % 33 === 0) {
            triggerHaptic('success');
            uiSounds.playTasbihCycleChime();
          } else {
            triggerHaptic('tap');
            uiSounds.playTasbihTick();
          }
          return nextState;
        });
      }
    }, [tasbihMode, fatimaIndex, fatimaPhaseCount, todayDateKey, schedulePersist]);

    const handleResetTasbih = useCallback(() => {
      triggerHaptic('tap');
      uiSounds.playSoftTap();
      if (tasbihMode === 'fatima') {
        setFatimaIndex(0);
        setFatimaPhaseCount(0);
      } else {
        setProgress((prev) => {
          const nextState: StoredAdhkarProgress = {
            ...prev,
            dateKey: todayDateKey,
            tasbihFreeCount: 0,
          };
          schedulePersist(nextState);
          return nextState;
        });
      }
    }, [tasbihMode, todayDateKey, schedulePersist]);

    const currentFatimaPhase = FATIMA_TASBIH_PHASES[fatimaIndex];
    const fatimaTotalProgress =
      fatimaIndex === 0
        ? fatimaPhaseCount
        : fatimaIndex === 1
        ? 33 + fatimaPhaseCount
        : 66 + fatimaPhaseCount;

    // Dial ring calculation (lightweight — 3 SVG elements total!)
    const totalDialTarget = tasbihMode === 'fatima' ? currentFatimaPhase.target : 33;
    const rawDialCount =
      tasbihMode === 'fatima' ? fatimaPhaseCount : progress.tasbihFreeCount;
    const dialStepCount =
      tasbihMode === 'fatima' ? rawDialCount : rawDialCount % 33;
    const dialFraction =
      tasbihMode === 'fatima'
        ? Math.min(1, rawDialCount / totalDialTarget)
        : rawDialCount > 0 && rawDialCount % 33 === 0
        ? 1
        : dialStepCount / 33;
    const dashOffset = RING_CIRCUMFERENCE * (1 - dialFraction);
    const orbAngleDeg = dialFraction * 360;

    const DailyWirdBlock = (
      <button
        type="button"
        onClick={() => handleIncrementDhikr(dailyWird.id, dailyWird.targetCount)}
        className={`relative overflow-hidden w-full text-start rounded-2xl border p-4 sm:p-5 flex flex-col gap-2.5 transition-transform duration-100 active:scale-[0.985] ${
          isDailyWirdDone
            ? 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/85 dark:border-[#2A2E37] opacity-80'
            : 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] border-[#F4B858]/70 shadow-sm'
        }`}
      >
        <div className="w-full flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              isDailyWirdDone
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-[#FFD9A3] dark:text-[#805600]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{dailyWird.titleAr}</span>
          </span>

          <span
            className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
              isDailyWirdDone
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-[#F4B858] dark:text-[#805600]'
            }`}
          >
            {isDailyWirdDone ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                <span>مكتمل</span>
              </>
            ) : (
              <span>
                {Math.max(0, dailyWird.targetCount - dailyWirdCount)} / {dailyWird.targetCount}
              </span>
            )}
          </span>
        </div>

        <p
          className={`font-[var(--font-quran)] text-[19px] sm:text-[20px] leading-[1.9] ${
            isDailyWirdDone
              ? 'text-[#191C23] dark:text-[#F5F6FA]'
              : 'text-[#EFF0FA] dark:text-[#141619]'
          }`}
        >
          {dailyWird.textAr}
        </p>

        <span
          className={`text-[11px] leading-relaxed ${
            isDailyWirdDone
              ? 'text-[#504537] dark:text-[#A9ABB4]'
              : 'text-[#EFF0FA]/75 dark:text-[#141619]/75'
          }`}
        >
          {dailyWird.virtueAr} · يتجدد كل يوم
        </span>

        {!isDailyWirdDone && (
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 h-[3px] bg-[#F4B858] transition-[width] duration-150"
            style={{ width: `${dailyWirdPct}%` }}
          />
        )}
      </button>
    );

    return (
      <div className="w-full max-w-6xl mx-auto lg:px-6 lg:py-8 pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-8 items-start">
          {/* Column 1: Atmospheric Sanctuary Hero + Daily Renewing Wird (Desktop) */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <SanctuaryHeroBanner
              celestialPeriod={celestialPeriod}
              heroImageSrc={heroImageSrc}
              ariaLabel="حصن المسلم اليومي والأذكار"
              topStart={
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onOpenCityPicker();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] px-3.5 py-2 min-h-[44px] text-xs font-medium transition-transform duration-100 active:scale-[0.95] hover:border-[#F4B858]/40"
                >
                  <MapPin className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{cityNameAr}</span>
                </button>
              }
              topEnd={
                <>
                  {onToggleUiSounds && (
                    <button
                      type="button"
                      onClick={onToggleUiSounds}
                      aria-pressed={uiSoundsEnabled}
                      aria-label={
                        uiSoundsEnabled
                          ? 'كتم صوت المسبحة والأذكار'
                          : 'تفعيل صوت المسبحة والأذكار'
                      }
                      className={`inline-flex items-center justify-center rounded-full border min-w-[44px] min-h-[44px] transition-transform duration-100 active:scale-[0.95] ${
                        uiSoundsEnabled
                          ? 'bg-[#10131A]/75 border-[#F4B858]/45 text-[#FFD9A3]'
                          : 'bg-[#10131A]/75 border-white/15 text-[#A9ABB4]'
                      }`}
                    >
                      {uiSoundsEnabled ? (
                        <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      uiSounds.playSoftTap();
                      onToggleTheme();
                    }}
                    aria-label={
                      theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'
                    }
                    className="inline-flex items-center justify-center rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] min-w-[44px] min-h-[44px] transition-transform duration-100 active:scale-[0.95] hover:border-[#F4B858]/40"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
                    ) : (
                      <Moon className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
                    )}
                  </button>
                </>
              }
            >
              <div className="flex flex-col items-center text-center gap-1.5 pt-1 pb-1 w-full">
                <span className="font-title text-sm font-semibold text-[#FFD9A3] [text-shadow:0_1px_6px_rgba(0,0,0,0.75)]">
                  حصنك اليومي من الذكر
                </span>
                <h1 className="font-display text-[30px] sm:text-[34px] leading-tight font-bold text-[#F5F6FA] [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
                  الأذكار والمسبحة
                </h1>
                <p className="text-xs text-[#D6D8E0] [text-shadow:0_1px_6px_rgba(0,0,0,0.8)] tabular-nums">
                  أتممت اليوم {completedDailyDhikrItems} من {TOTAL_DAILY_DHIKR_ITEMS} ذكر (
                  {dailyProgressPct}%)
                </p>

                <div className="mt-2.5 w-full max-w-xs flex flex-col gap-1.5">
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F4B858] transition-[width] duration-200"
                      style={{ width: `${Math.max(4, dailyProgressPct)}%` }}
                    />
                  </div>
                  {progress.fatimaCyclesToday > 0 && (
                    <span className="text-[11px] font-medium text-[#FFD9A3] tabular-nums">
                      أتممت {progress.fatimaCyclesToday}{' '}
                      {progress.fatimaCyclesToday === 1
                        ? 'دورة تسبيح كاملة اليوم'
                        : 'دورات تسبيح كاملة اليوم'}
                    </span>
                  )}
                </div>
              </div>
            </SanctuaryHeroBanner>

            <div className="hidden lg:block">{DailyWirdBlock}</div>
          </div>

          {/* Column 2: Clean Category Switcher + Hairline Adhkar Table OR Nocturnal Tasbih Sanctuary */}
          <div className="lg:col-span-7 flex flex-col gap-4 px-5 lg:px-0">
            {/* Segmented Sanctuary Switcher */}
            <nav
              aria-label="أقسام الأذكار والمسبحة"
              className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37]"
            >
              {ADHKAR_CATEGORIES.map((cat) => {
                const isTabActive = activeTab === cat.id;
                const catLabel =
                  cat.id === 'morning'
                    ? 'الصباح'
                    : cat.id === 'evening'
                    ? 'المساء'
                    : 'بعد الصلاة';
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      uiSounds.playSoftTap();
                      manualTabDateRef.current = todayDateKey;
                      setActiveTab(cat.id);
                    }}
                    className={`min-h-[44px] py-2 px-1.5 rounded-xl text-xs sm:text-sm font-title font-bold transition-colors duration-100 ${
                      isTabActive
                        ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F4B858] dark:text-[#281800]'
                        : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                    }`}
                  >
                    {catLabel}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  manualTabDateRef.current = todayDateKey;
                  setActiveTab('tasbih');
                }}
                className={`min-h-[44px] py-2 px-1.5 rounded-xl text-xs sm:text-sm font-title font-bold transition-colors duration-100 ${
                  activeTab === 'tasbih'
                    ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F4B858] dark:text-[#281800]'
                    : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                }`}
              >
                المسبحة
              </button>
            </nav>

            {activeCategory ? (
              <div className="flex flex-col gap-4">
                <div className="lg:hidden">{DailyWirdBlock}</div>

                {/* Single Clean Timetable-Inspired Surface for Adhkar (matching HomeScreen prayer list) */}
                <section
                  aria-label={activeCategory.labelAr}
                  className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <h2 className="font-title text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                        {activeCategory.labelAr}
                      </h2>
                      <span className="text-xs text-[#504537] dark:text-[#A9ABB4] truncate">
                        {activeCategory.subtitleAr}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] tabular-nums">
                        {completedInCategory}/{activeCategory.items.length}
                      </span>

                      {completedInCategory > 0 && (
                        <button
                          type="button"
                          onClick={handleResetCategory}
                          aria-label="إعادة ضبط القسم"
                          className="inline-flex items-center gap-1 rounded-xl border border-[#D4C4B1]/80 dark:border-[#2A2E37] bg-[#ECEDF8] dark:bg-[#10131A] px-2.5 min-h-[36px] text-xs font-semibold text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>إعادة</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <ul className="flex flex-col divide-y divide-[#D4C4B1]/60 dark:divide-[#2A2E37]/65">
                    {activeCategory.items.map((item) => {
                      const count = progress.counts[item.id] ?? 0;
                      const isDone = count >= item.targetCount;
                      const remaining = Math.max(0, item.targetCount - count);
                      const pct = Math.min(100, Math.round((count / item.targetCount) * 100));

                      return (
                        <li key={item.id} className="cv-dhikr-item">
                          <button
                            type="button"
                            onClick={() => handleIncrementDhikr(item.id, item.targetCount)}
                            className={`relative w-full text-start px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-2.5 transition-colors duration-100 active:bg-[#ECEDF8] dark:active:bg-[#1D2027] ${
                              isDone ? 'opacity-65' : ''
                            }`}
                          >
                            <div className="w-full flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`inline-flex items-center justify-center w-6 h-6 rounded-full border shrink-0 transition-colors ${
                                    isDone
                                      ? 'bg-[#805600]/15 dark:bg-[#F4B858]/20 border-[#805600] dark:border-[#F4B858] text-[#805600] dark:text-[#F4B858]'
                                      : 'border-[#D4C4B1] dark:border-[#343946]'
                                  }`}
                                >
                                  {isDone && (
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                  )}
                                </span>
                                <span className="font-title text-xs sm:text-sm font-bold text-[#805600] dark:text-[#F4B858] truncate">
                                  {item.titleAr ?? 'ذكر'}
                                </span>
                              </div>

                              <span
                                className={`text-xs font-bold tabular-nums shrink-0 ${
                                  isDone
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-[#504537] dark:text-[#FFD9A3]'
                                }`}
                              >
                                {isDone ? 'تم ✓' : `${remaining} / ${item.targetCount}`}
                              </span>
                            </div>

                            <p className="font-[var(--font-quran)] text-[20px] sm:text-[21px] leading-[1.95] text-[#191C23] dark:text-[#F5F6FA]">
                              {item.textAr}
                            </p>

                            <span className="text-[11px] sm:text-xs leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
                              {item.virtueAr}
                            </span>

                            {pct > 0 && !isDone && (
                              <span
                                aria-hidden="true"
                                className="absolute bottom-0 right-0 h-[2px] bg-[#F4B858] transition-[width] duration-150"
                                style={{ width: `${pct}%` }}
                              />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>
            ) : (
              /* Complete Nocturnal Redesign of Tasbih Sanctuary — Zero Lag, 4 SVG primitives */
              <section
                aria-label="المسبحة الإلكترونية"
                className="relative overflow-hidden w-full rounded-3xl bg-[#10131A] border border-[#2A2E37] text-[#F5F6FA] p-5 sm:p-7 flex flex-col items-center gap-5 shadow-md dark:shadow-none"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_54%,rgba(244,184,88,0.14),transparent_68%)]"
                />

                {/* Top Tasbih Mode Switcher + Reset */}
                <div className="relative z-10 w-full flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#191C23] border border-[#2A2E37]">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        uiSounds.playSoftTap();
                        setTasbihMode('fatima');
                      }}
                      className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors tabular-nums ${
                        tasbihMode === 'fatima'
                          ? 'bg-[#F4B858] text-[#281800]'
                          : 'text-[#A9ABB4] hover:text-[#F5F6FA]'
                      }`}
                    >
                      تسبيح ٣٣/٣٣/٣٤
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        uiSounds.playSoftTap();
                        setTasbihMode('free');
                      }}
                      className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                        tasbihMode === 'free'
                          ? 'bg-[#F4B858] text-[#281800]'
                          : 'text-[#A9ABB4] hover:text-[#F5F6FA]'
                      }`}
                    >
                      تسبيح مفتوح
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleResetTasbih}
                    aria-label="تصفير العدّاد"
                    className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#191C23] border border-[#2A2E37] text-[#A9ABB4] hover:text-[#F5F6FA] active:scale-95 transition-transform"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Phase Bar OR Free Dhikr Selector */}
                {tasbihMode === 'fatima' ? (
                  <div className="relative z-10 w-full grid grid-cols-3 gap-2">
                    {FATIMA_TASBIH_PHASES.map((phase, idx) => {
                      const isActive = idx === fatimaIndex;
                      const isCompleted = idx < fatimaIndex;
                      return (
                        <button
                          key={phase.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap');
                            uiSounds.playSoftTap();
                            setFatimaIndex(idx);
                            setFatimaPhaseCount(0);
                          }}
                          className={`rounded-2xl border px-2 py-2.5 min-h-[54px] flex flex-col items-center justify-center gap-1 text-center transition-colors ${
                            isActive
                              ? 'bg-[#F2ECE4] border-[#F4B858] text-[#141619]'
                              : isCompleted
                              ? 'bg-[#191C23] border-emerald-500/45 text-emerald-300'
                              : 'bg-[#191C23]/80 border-[#2A2E37] text-[#A9ABB4]'
                          }`}
                        >
                          <span className="font-title text-xs font-bold truncate max-w-full">
                            {phase.phraseAr}
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums">
                            {isCompleted
                              ? `${phase.target}/${phase.target} ✓`
                              : isActive
                              ? `${fatimaPhaseCount}/${phase.target}`
                              : `0/${phase.target}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="relative z-10 w-full flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {FREE_TASBIH_PHRASES.map((phrase, idx) => (
                      <button
                        key={phrase}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          uiSounds.playSoftTap();
                          setFreePhraseIndex(idx);
                        }}
                        className={`shrink-0 rounded-xl border px-3.5 py-2 min-h-[40px] text-xs font-semibold transition-colors whitespace-nowrap ${
                          freePhraseIndex === idx
                            ? 'bg-[#F4B858] border-transparent text-[#281800]'
                            : 'bg-[#191C23] border-[#2A2E37] text-[#A9ABB4] hover:text-[#F5F6FA]'
                        }`}
                      >
                        {phrase}
                      </button>
                    ))}
                  </div>
                )}

                {/* Minimalist Hardware-Accelerated Nocturnal Tasbih Dial */}
                <div className="relative z-10 w-full h-[264px] flex items-center justify-center select-none">
                  <svg
                    viewBox="0 0 240 240"
                    className="pointer-events-none absolute w-[248px] h-[248px]"
                    aria-hidden="true"
                  >
                    <circle
                      cx="120"
                      cy="120"
                      r={RING_RADIUS}
                      fill="none"
                      stroke="#2A2E37"
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="120"
                      cy="120"
                      r={RING_RADIUS}
                      fill="none"
                      stroke="#F4B858"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 120 120)"
                    />
                    <g
                      style={{
                        transform: `rotate(${orbAngleDeg}deg)`,
                        transformOrigin: '120px 120px',
                      }}
                    >
                      <circle
                        cx="120"
                        cy={120 - RING_RADIUS}
                        r="6.5"
                        fill="#FFD9A3"
                        stroke="#10131A"
                        strokeWidth="2"
                      />
                    </g>
                  </svg>

                  <button
                    type="button"
                    onClick={handleTasbihTap}
                    className="relative z-10 w-44 h-44 rounded-full bg-gradient-to-b from-[#1A202C] to-[#0E121B] border-2 border-[#F4B858]/55 text-[#F5F6FA] flex flex-col items-center justify-center gap-1.5 transition-transform duration-75 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFD9A3]"
                  >
                    <span className="font-title text-xs font-bold text-[#FFD9A3] px-3 text-center line-clamp-1 max-w-full">
                      {tasbihMode === 'fatima'
                        ? currentFatimaPhase.phraseAr
                        : FREE_TASBIH_PHRASES[freePhraseIndex]}
                    </span>
                    <span className="inline-block min-w-[3ch] text-center font-display text-[46px] font-bold text-[#F5F6FA] tabular-nums leading-none">
                      {rawDialCount}
                    </span>
                    <span className="text-[11px] font-medium text-[#A9ABB4] tabular-nums whitespace-nowrap">
                      {tasbihMode === 'fatima'
                        ? `من ${currentFatimaPhase.target} · ${fatimaTotalProgress}/100`
                        : 'اضغط للتسبيح'}
                    </span>
                  </button>
                </div>

                {/* Bottom Unboxed Counter Footer */}
                <div className="relative z-10 flex items-center justify-center gap-2 text-xs text-[#A9ABB4] tabular-nums">
                  {tasbihMode === 'fatima' ? (
                    <span>
                      {progress.fatimaCyclesToday > 0
                        ? `أتممت اليوم ${progress.fatimaCyclesToday} ${
                            progress.fatimaCyclesToday === 1
                              ? 'دورة تسبيح كاملة'
                              : 'دورات تسبيح كاملة'
                          }`
                        : 'سُبْحَانَ اللَّهِ ٣٣ · الْحَمْدُ لِلَّهِ ٣٣ · اللَّهُ أَكْبَرُ ٣٤'}
                    </span>
                  ) : (
                    <span>تسبيح متواصل · يتم التذكير عند كل ٣٣ و ١٠٠ تسبيحة</span>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    );
  }
);

AdhkarScreen.displayName = 'AdhkarScreen';
