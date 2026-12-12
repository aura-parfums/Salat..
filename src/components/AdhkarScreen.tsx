import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  List,
  RotateCcw,
} from 'lucide-react';
import {
  CrescentMoonIcon,
  FajrDawnIcon,
  MaghribSunsetIcon,
  MosqueHomeIcon,
  SoundWaveOffIcon,
  SoundWaveOnIcon,
  SunRadiantIcon,
  TasbihBeadsIcon,
} from './SalatIcons';
import { ADHKAR_CATEGORIES, AdhkarCategoryId } from '../data/adhkar';
import { CelestialPeriod } from '../utils/prayerService';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { RealisticTasbih } from './RealisticTasbih';

export type AdhkarScreenTab = AdhkarCategoryId | 'tasbih';
type AdhkarViewMode = 'list' | 'focus';

interface AdhkarScreenProps {
  todayDateKey: string;
  celestialPeriod: CelestialPeriod;
  heroImageSrc?: string;
  cityNameAr: string;
  theme: 'dark' | 'light';
  initialTab?: AdhkarScreenTab;
  uiSoundsEnabled?: boolean;
  floatingTasbihWidget?: boolean;
  onToggleUiSounds?: () => void;
  onToggleFloatingTasbihWidget?: () => void;
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
  onExitAdhkar?: () => void;
}

const STORAGE_ADHKAR_PROGRESS_KEY = 'prayer_app_adhkar_progress_v1';
const STORAGE_ADHKAR_VIEW_KEY = 'prayer_app_adhkar_view_mode_v1';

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
    titleAr: 'وِرد اليوم',
    textAr: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
    virtueAr: 'كلمتان خفيفتان على اللسان ثقيلتان في الميزان',
    targetCount: 10,
  },
  {
    id: 'wird-istighfar',
    titleAr: 'وِرد اليوم',
    textAr: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ وَأَتُوبُ إِلَيْهِ',
    virtueAr: 'من أسباب تفريج الهموم وسعة الرزق ومغفرة الذنوب',
    targetCount: 3,
  },
  {
    id: 'wird-tahlil',
    titleAr: 'وِرد اليوم',
    textAr: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    virtueAr: 'كانت له عدل عشر رقاب وكُتبت له مئة حسنة',
    targetCount: 10,
  },
  {
    id: 'wird-salawat',
    titleAr: 'وِرد اليوم',
    textAr: 'اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
    virtueAr: 'من صلى عليّ صلاة صلى الله عليه بها عشراً',
    targetCount: 10,
  },
  {
    id: 'wird-hawqalah',
    titleAr: 'وِرد اليوم',
    textAr: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ',
    virtueAr: 'كنز من كنوز الجنة وعون في الشدائد',
    targetCount: 7,
  },
  {
    id: 'wird-dhikr-allah',
    titleAr: 'وِرد اليوم',
    textAr: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ',
    virtueAr: 'دعاء جامع لخير الدنيا والآخرة والتوفيق في الطاعة',
    targetCount: 3,
  },
  {
    id: 'wird-yunus',
    titleAr: 'وِرد اليوم',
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
}

function loadAdhkarProgress(todayDateKey: string): StoredAdhkarProgress {
  try {
    const raw = localStorage.getItem(STORAGE_ADHKAR_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredAdhkarProgress>;
      if (parsed.dateKey === todayDateKey && parsed.counts) {
        return { dateKey: todayDateKey, counts: parsed.counts };
      }
    }
  } catch {
    // Ignore parse error
  }
  return { dateKey: todayDateKey, counts: {} };
}

function writeAdhkarProgressSync(state: StoredAdhkarProgress): void {
  try {
    localStorage.setItem(STORAGE_ADHKAR_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage error
  }
}

function loadPreferredViewMode(): AdhkarViewMode {
  try {
    const raw = localStorage.getItem(STORAGE_ADHKAR_VIEW_KEY);
    if (raw === 'focus' || raw === 'list') return raw;
  } catch {
    // Ignore
  }
  return 'list';
}

const TOTAL_DAILY_DHIKR_ITEMS =
  ADHKAR_CATEGORIES.reduce((sum, cat) => sum + cat.items.length, 0) + 1;

/** Compact circular SVG ring for Dhikr counters */
const CounterRing: React.FC<{
  remaining: number;
  target: number;
  done: boolean;
  size?: 'sm' | 'lg';
}> = ({ remaining, target, done, size = 'sm' }) => {
  const isLg = size === 'lg';
  const dim = isLg ? 74 : 44;
  const stroke = isLg ? 4.5 : 3;
  const r = (dim - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const completedCount = Math.max(0, target - remaining);
  const ratio = target > 0 ? Math.min(1, completedCount / target) : 0;
  const dashOffset = circ * (1 - ratio);

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 tabular-nums ${
        isLg ? 'w-[74px] h-[74px]' : 'w-11 h-11'
      }`}
    >
      <svg
        width={dim}
        height={dim}
        viewBox={`0 0 ${dim} ${dim}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={dim / 2}
          cy={dim / 2}
          r={r}
          fill="none"
          className="stroke-salat-border/70"
          strokeWidth={stroke}
        />
        {(ratio > 0 || done) && (
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={r}
            fill="none"
            className={
              done ? 'stroke-[#175B36] dark:stroke-[#3BC493]' : 'stroke-salat-accent'
            }
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={done ? 0 : dashOffset}
            style={{ transition: 'stroke-dashoffset 180ms ease-out' }}
          />
        )}
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-display font-bold ${
          done
            ? 'text-[#175B36] dark:text-[#3BC493]'
            : 'text-salat-text'
        } ${isLg ? 'text-xl' : 'text-xs'}`}
      >
        {done ? (
          <Check className={isLg ? 'w-7 h-7 stroke-[2.6]' : 'w-4 h-4 stroke-[2.6]'} aria-hidden="true" />
        ) : (
          remaining
        )}
      </span>
    </span>
  );
};

export const AdhkarScreen: React.FC<AdhkarScreenProps> = React.memo(
  ({
    todayDateKey,
    celestialPeriod,
    theme,
    initialTab,
    uiSoundsEnabled = true,
    onToggleUiSounds,
    onToggleTheme,
    onExitAdhkar,
  }) => {
    const [activeTab, setActiveTab] = useState<AdhkarScreenTab>(
      () => initialTab ?? getSuggestedTabForPeriod(celestialPeriod)
    );
    const [viewMode, setViewMode] = useState<AdhkarViewMode>(loadPreferredViewMode);
    const [focusIndex, setFocusIndex] = useState<number>(0);
    // Completed Adhkar hide automatically by default so only remaining Adhkar stay on screen
    const [hideCompleted, setHideCompleted] = useState(true);
    const [justCompletedIds, setJustCompletedIds] = useState<Record<string, boolean>>({});
    const [progress, setProgress] = useState<StoredAdhkarProgress>(() =>
      loadAdhkarProgress(todayDateKey)
    );

    const pendingPersistRef = useRef<StoredAdhkarProgress | null>(null);
    const persistTimerRef = useRef<number | null>(null);
    const autoAdvanceTimerRef = useRef<number | null>(null);
    const vanishTimersRef = useRef<Record<string, number>>({});

    useEffect(() => {
      if (initialTab) {
        setActiveTab(initialTab);
      }
    }, [initialTab]);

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
      const handleHide = () => {
        if (document.visibilityState === 'hidden') flushPendingPersist();
      };
      document.addEventListener('visibilitychange', handleHide);
      window.addEventListener('pagehide', flushPendingPersist);
      return () => {
        document.removeEventListener('visibilitychange', handleHide);
        window.removeEventListener('pagehide', flushPendingPersist);
        if (autoAdvanceTimerRef.current !== null) {
          window.clearTimeout(autoAdvanceTimerRef.current);
        }
        Object.values(vanishTimersRef.current).forEach((tId) => window.clearTimeout(tId));
        flushPendingPersist();
      };
    }, [flushPendingPersist]);

    useEffect(() => {
      setProgress(loadAdhkarProgress(todayDateKey));
      setJustCompletedIds({});
    }, [todayDateKey]);

    const dailyWird = useMemo(() => getDailyWirdForDate(todayDateKey), [todayDateKey]);
    const dailyWirdCount = progress.counts[dailyWird.id] ?? 0;
    const isDailyWirdDone = dailyWirdCount >= dailyWird.targetCount;
    const dailyWirdRemaining = Math.max(0, dailyWird.targetCount - dailyWirdCount);
    const showDailyWird =
      !hideCompleted || !isDailyWirdDone || Boolean(justCompletedIds[dailyWird.id]);

    const completedDailyItems = useMemo(() => {
      return (
        ADHKAR_CATEGORIES.reduce(
          (sum, cat) =>
            sum + cat.items.filter((i) => (progress.counts[i.id] ?? 0) >= i.targetCount).length,
          0
        ) + (isDailyWirdDone ? 1 : 0)
      );
    }, [progress.counts, isDailyWirdDone]);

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

    const categoryPct = activeCategory
      ? Math.round((completedInCategory / Math.max(1, activeCategory.items.length)) * 100)
      : 0;

    // Visible items in List Mode: hides finished items automatically (after brief check flash) when hideCompleted is on
    const visibleItems = useMemo(() => {
      if (!activeCategory) return [];
      if (!hideCompleted) return activeCategory.items;
      return activeCategory.items.filter(
        (i) => (progress.counts[i.id] ?? 0) < i.targetCount || Boolean(justCompletedIds[i.id])
      );
    }, [activeCategory, hideCompleted, progress.counts, justCompletedIds]);

    // In Focus Mode: only walk through incomplete items when hideCompleted is active
    const focusItems = useMemo(() => {
      if (!activeCategory) return [];
      if (!hideCompleted) return activeCategory.items;
      const remaining = activeCategory.items.filter(
        (i) => (progress.counts[i.id] ?? 0) < i.targetCount || Boolean(justCompletedIds[i.id])
      );
      return remaining;
    }, [activeCategory, hideCompleted, progress.counts, justCompletedIds]);

    useEffect(() => {
      setFocusIndex(0);
    }, [activeCategory?.id]);

    const handleSwitchViewMode = (mode: AdhkarViewMode) => {
      if (mode === viewMode) return;
      triggerHaptic('tap');
      uiSounds.playSoftTap();
      setViewMode(mode);
      setFocusIndex(0);
      try {
        localStorage.setItem(STORAGE_ADHKAR_VIEW_KEY, mode);
      } catch {
        // Ignore storage error
      }
    };

    const triggerCompletionFlash = useCallback((itemId: string) => {
      setJustCompletedIds((prev) => ({ ...prev, [itemId]: true }));
      if (vanishTimersRef.current[itemId]) {
        window.clearTimeout(vanishTimersRef.current[itemId]);
      }
      vanishTimersRef.current[itemId] = window.setTimeout(() => {
        delete vanishTimersRef.current[itemId];
        setJustCompletedIds((prev) => {
          if (!prev[itemId]) return prev;
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
      }, 280);
    }, []);

    const handleIncrementDhikr = useCallback(
      (itemId: string, targetCount: number, advanceFocusAfterDone = false) => {
        setProgress((prev) => {
          const current = prev.counts[itemId] ?? 0;
          if (current >= targetCount) return prev;
          const nextVal = current + 1;
          const nextState: StoredAdhkarProgress = {
            dateKey: todayDateKey,
            counts: { ...prev.counts, [itemId]: nextVal },
          };
          schedulePersist(nextState);

          if (nextVal >= targetCount) {
            triggerHaptic('success');
            uiSounds.playTasbihCycleChime();
            triggerCompletionFlash(itemId);

            if (advanceFocusAfterDone && !hideCompleted && activeCategory) {
              if (autoAdvanceTimerRef.current !== null) {
                window.clearTimeout(autoAdvanceTimerRef.current);
              }
              autoAdvanceTimerRef.current = window.setTimeout(() => {
                setFocusIndex((curIdx) => {
                  const total = activeCategory.items.length;
                  return curIdx + 1 < total ? curIdx + 1 : curIdx;
                });
              }, 320);
            }
          } else {
            triggerHaptic('tap');
            uiSounds.playTasbihTick();
          }
          return nextState;
        });
      },
      [todayDateKey, schedulePersist, triggerCompletionFlash, hideCompleted, activeCategory]
    );

    const handleResetSingleDhikr = useCallback(
      (itemId: string, e?: React.MouseEvent) => {
        e?.stopPropagation();
        triggerHaptic('tap');
        uiSounds.playSoftTap();
        setProgress((prev) => {
          if (!prev.counts[itemId]) return prev;
          const nextCounts = { ...prev.counts };
          delete nextCounts[itemId];
          const nextState: StoredAdhkarProgress = {
            dateKey: todayDateKey,
            counts: nextCounts,
          };
          schedulePersist(nextState);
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
          dateKey: todayDateKey,
          counts: nextCounts,
        };
        schedulePersist(nextState);
        return nextState;
      });
      setFocusIndex(0);
    }, [activeCategory, todayDateKey, schedulePersist]);

    const safeFocusIndex = focusItems.length > 0 ? Math.min(Math.max(0, focusIndex), focusItems.length - 1) : 0;
    const focusedItem = focusItems[safeFocusIndex] ?? null;

    return (
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-28 flex flex-col gap-4">
        {/* Minimal Calm Header (consistent with Quran & Settings) */}
        <header className="flex items-center justify-between gap-3 pb-3 border-b border-salat-divider">
          <div className="flex items-center gap-3 min-w-0">
            {onExitAdhkar && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  onExitAdhkar();
                }}
                aria-label="الرجوع للرئيسية"
                className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-salat-surface-soft border border-salat-border text-salat-text hover:bg-salat-surface-alt active:scale-95 transition-transform shrink-0"
              >
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <CounterRing
              remaining={Math.max(0, TOTAL_DAILY_DHIKR_ITEMS - completedDailyItems)}
              target={TOTAL_DAILY_DHIKR_ITEMS}
              done={completedDailyItems >= TOTAL_DAILY_DHIKR_ITEMS}
            />
            <div className="flex flex-col gap-0.5 min-w-0">
              <h1 className="font-display text-2xl sm:text-[26px] font-bold text-salat-text leading-tight truncate">
                الأذكار والمسبحة
              </h1>
              <p className="text-xs text-salat-muted tabular-nums">
                {completedDailyItems >= TOTAL_DAILY_DHIKR_ITEMS
                  ? 'أتممت أذكار اليوم بحمد الله'
                  : (() => {
                      const rem = TOTAL_DAILY_DHIKR_ITEMS - completedDailyItems;
                      if (rem === 1) return 'تبقّى ذِكر واحد لليوم';
                      if (rem === 2) return 'تبقّى ذِكران لليوم';
                      if (rem >= 3 && rem <= 10) return `تبقّت ${rem} أذكار لليوم`;
                      return `تبقّى ${rem} ذِكراً لليوم`;
                    })()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleUiSounds && (
              <button
                type="button"
                onClick={onToggleUiSounds}
                aria-label={uiSoundsEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
                className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-salat-surface-soft border border-salat-border text-salat-muted active:scale-95 transition-transform"
              >
                {uiSoundsEnabled ? (
                  <SoundWaveOnIcon className="w-[18px] h-[18px] text-salat-accent" aria-hidden={true} />
                ) : (
                  <SoundWaveOffIcon className="w-[18px] h-[18px]" aria-hidden={true} />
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
              aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
              className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-salat-surface-soft border border-salat-border text-salat-accent-glow active:scale-95 transition-transform"
            >
              {theme === 'dark' ? (
                <SunRadiantIcon className="w-[18px] h-[18px]" aria-hidden={true} />
              ) : (
                <CrescentMoonIcon className="w-[18px] h-[18px]" aria-hidden={true} />
              )}
            </button>
          </div>
        </header>

        {/* Simple 4-Tab Bar */}
        <nav
          aria-label="أقسام الأذكار والمسبحة"
          className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-salat-surface-alt border border-salat-border"
        >
          {ADHKAR_CATEGORIES.map((cat) => {
            const isTabActive = activeTab === cat.id;
            const catLabel =
              cat.id === 'morning' ? 'الصباح' : cat.id === 'evening' ? 'المساء' : 'بعد الصلاة';
            const catRemaining = cat.items.filter(
              (i) => (progress.counts[i.id] ?? 0) < i.targetCount
            ).length;
            const catAllDone = catRemaining === 0;
            const CatIcon =
              cat.id === 'morning'
                ? FajrDawnIcon
                : cat.id === 'evening'
                ? MaghribSunsetIcon
                : MosqueHomeIcon;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  setActiveTab(cat.id);
                }}
                className={`min-h-[46px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors whitespace-nowrap ${
                  isTabActive
                    ? 'bg-salat-accent text-salat-on-accent'
                    : 'text-salat-muted hover:text-salat-text'
                }`}
              >
                <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-title font-bold">
                  <CatIcon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                  <span>{catLabel}</span>
                </span>
                <span
                  className={`text-[10px] tabular-nums ${
                    isTabActive
                      ? 'opacity-90'
                      : catAllDone
                      ? 'text-[#175B36] dark:text-[#3BC493] font-bold'
                      : 'opacity-70'
                  }`}
                >
                  {catAllDone ? 'مكتمل ✓' : `تبقّى ${catRemaining}`}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              uiSounds.playSoftTap();
              setActiveTab('tasbih');
            }}
            className={`min-h-[46px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors whitespace-nowrap ${
              activeTab === 'tasbih'
                ? 'bg-salat-accent text-salat-on-accent'
                : 'text-salat-muted hover:text-salat-text'
            }`}
          >
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-title font-bold">
              <TasbihBeadsIcon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
              <span>المسبحة</span>
            </span>
            <span className={`text-[10px] ${activeTab === 'tasbih' ? 'opacity-90' : 'opacity-70'}`}>
              تسبيح حر
            </span>
          </button>
        </nav>

        {/* Main Content */}
        {activeCategory ? (
          <div className="flex flex-col gap-4">
            {/* Compact Daily Wird Row (automatically hides once completed when hideCompleted is true) */}
            {showDailyWird && (
              <button
                type="button"
                onClick={() => handleIncrementDhikr(dailyWird.id, dailyWird.targetCount)}
                className={`w-full text-start rounded-3xl border px-4 sm:px-5 py-4 flex items-center justify-between gap-4 transition-all active:scale-[0.99] ${
                  isDailyWirdDone
                    ? 'bg-salat-surface-soft border-salat-border opacity-75'
                    : 'bg-salat-surface border-salat-accent/45 hover:border-salat-accent'
                }`}
              >
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <span className="text-[11px] font-title font-bold text-salat-accent">
                    {dailyWird.titleAr}
                  </span>
                  <p className="font-[var(--font-quran)] text-[19px] sm:text-[21px] leading-[1.85] text-salat-text">
                    {dailyWird.textAr}
                  </p>
                </div>

                <CounterRing
                  remaining={dailyWirdRemaining}
                  target={dailyWird.targetCount}
                  done={isDailyWirdDone}
                />
              </button>
            )}

            {/* Simple Category Reading Sheet */}
            <section
              aria-label={activeCategory.labelAr}
              className="rounded-3xl bg-salat-surface border border-salat-border overflow-hidden"
            >
              {/* Streamlined Header: Category Name, View Switch & Show/Hide Toggle */}
              <div className="px-4 sm:px-6 py-3.5 border-b border-salat-divider flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <h2 className="font-title text-base font-bold text-salat-text truncate">
                      {activeCategory.labelAr}
                    </h2>
                    <span className="text-xs text-salat-muted tabular-nums shrink-0">
                      ({completedInCategory}/{activeCategory.items.length})
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* List vs Focus switcher */}
                    <div className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-salat-surface-alt border border-salat-border">
                      <button
                        type="button"
                        onClick={() => handleSwitchViewMode('list')}
                        aria-label="عرض القائمة"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-bold transition-colors ${
                          viewMode === 'list'
                            ? 'bg-salat-accent text-salat-on-accent'
                            : 'text-salat-muted hover:text-salat-text'
                        }`}
                      >
                        <List className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>القائمة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchViewMode('focus')}
                        aria-label="ذِكر بذكر"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-bold transition-colors ${
                          viewMode === 'focus'
                            ? 'bg-salat-accent text-salat-on-accent'
                            : 'text-salat-muted hover:text-salat-text'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ذِكر بذكر</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Slim Progress Bar */}
                <div className="w-full h-[3px] rounded-full bg-salat-divider overflow-hidden">
                  <div
                    className="h-full rounded-full bg-salat-accent transition-[width] duration-300"
                    style={{ width: `${Math.max(completedInCategory > 0 ? 4 : 0, categoryPct)}%` }}
                  />
                </div>
              </div>

              {viewMode === 'focus' ? (
                focusedItem ? (
                  /* MODE A: ULTRA-SIMPLE GUIDED FOCUS CARD */
                  <div className="p-5 sm:p-7 flex flex-col items-center text-center gap-5">
                    {focusedItem.titleAr && (
                      <span className="font-title text-xs font-bold text-salat-accent">
                        {focusedItem.titleAr}
                      </span>
                    )}

                    <p className="font-[var(--font-quran)] text-[24px] sm:text-[28px] leading-[1.95] text-salat-text max-w-2xl">
                      {focusedItem.textAr}
                    </p>

                    <p className="text-xs text-salat-muted leading-relaxed max-w-md">
                      {focusedItem.virtueAr}
                    </p>

                    {(() => {
                      const count = progress.counts[focusedItem.id] ?? 0;
                      const isDone = count >= focusedItem.targetCount;
                      const remaining = Math.max(0, focusedItem.targetCount - count);
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            handleIncrementDhikr(focusedItem.id, focusedItem.targetCount, true)
                          }
                          aria-label={isDone ? 'تم إكمال هذا الذكر' : 'اضغط لعد الذكر'}
                          className={`flex flex-col items-center gap-2 rounded-3xl px-8 py-4 transition-transform active:scale-95 ${
                            isDone
                              ? 'bg-[#175B36]/12 dark:bg-[#3BC493]/14'
                              : 'bg-salat-surface-soft border border-salat-border hover:border-salat-accent'
                          }`}
                        >
                          <CounterRing
                            remaining={remaining}
                            target={focusedItem.targetCount}
                            done={isDone}
                            size="lg"
                          />
                          <span className="text-xs font-bold text-salat-muted">
                            {isDone ? 'اكتمل بحمد الله' : 'اضغط للتكرار'}
                          </span>
                        </button>
                      );
                    })()}

                    <div className="w-full pt-3 border-t border-salat-divider flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={safeFocusIndex <= 0}
                        onClick={() => {
                          triggerHaptic('tap');
                          setFocusIndex((i) => Math.max(0, i - 1));
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-salat-surface-soft border border-salat-border px-4 min-h-[44px] text-xs font-bold text-salat-text disabled:opacity-40"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        <span>السابق</span>
                      </button>

                      <span className="text-xs text-salat-muted tabular-nums">
                        {safeFocusIndex + 1} من {focusItems.length}
                      </span>

                      <button
                        type="button"
                        disabled={safeFocusIndex >= focusItems.length - 1}
                        onClick={() => {
                          triggerHaptic('tap');
                          setFocusIndex((i) => Math.min(focusItems.length - 1, i + 1));
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-salat-accent text-salat-on-accent px-4 min-h-[44px] text-xs font-bold disabled:opacity-40"
                      >
                        <span>التالي</span>
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
                    <span className="w-12 h-12 rounded-full bg-[#175B36]/15 dark:bg-[#3BC493]/18 text-[#175B36] dark:text-[#3BC493] flex items-center justify-center">
                      <Check className="w-6 h-6" aria-hidden="true" />
                    </span>
                    <p className="font-title text-sm font-bold text-salat-text">
                      أتممت جميع أذكار هذا القسم بحمد الله
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setHideCompleted(false)}
                        className="rounded-xl bg-salat-surface-alt border border-salat-border px-4 py-2.5 min-h-[44px] text-xs font-bold text-salat-text"
                      >
                        عرض الأذكار المكتملة
                      </button>
                      <button
                        type="button"
                        onClick={handleResetCategory}
                        className="rounded-xl bg-salat-accent text-salat-on-accent px-4 py-2.5 min-h-[44px] text-xs font-bold"
                      >
                        إعادة القراءة
                      </button>
                    </div>
                  </div>
                )
              ) : visibleItems.length === 0 ? (
                <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
                  <span className="w-12 h-12 rounded-full bg-[#175B36]/15 dark:bg-[#3BC493]/18 text-[#175B36] dark:text-[#3BC493] flex items-center justify-center">
                    <Check className="w-6 h-6" aria-hidden="true" />
                  </span>
                  <p className="font-title text-sm font-bold text-salat-text">
                    أتممت جميع أذكار هذا القسم اليوم، تقبّل الله منك
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setHideCompleted(false)}
                      className="rounded-xl bg-salat-surface-alt border border-salat-border px-4 py-2.5 min-h-[44px] text-xs font-bold text-salat-text"
                    >
                      عرض المكتمل
                    </button>
                    <button
                      type="button"
                      onClick={handleResetCategory}
                      className="rounded-xl bg-salat-accent text-salat-on-accent px-4 py-2.5 min-h-[44px] text-xs font-bold"
                    >
                      إعادة القراءة
                    </button>
                  </div>
                </div>
              ) : (
                /* MODE B: ULTRA-SIMPLE LIST (TAP ANYWHERE TO COUNT; FINISHED DISAPPEARS CLEANLY) */
                <ul className="divide-y divide-salat-divider">
                  {visibleItems.map((item) => {
                    const count = progress.counts[item.id] ?? 0;
                    const isDone = count >= item.targetCount;
                    const remaining = Math.max(0, item.targetCount - count);

                    return (
                      <li key={item.id} className="cv-dhikr-item">
                        <div
                          onClick={() => handleIncrementDhikr(item.id, item.targetCount)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleIncrementDhikr(item.id, item.targetCount);
                            }
                          }}
                          className={`w-full text-start px-4 sm:px-6 py-4 flex items-center justify-between gap-4 cursor-pointer active:bg-salat-surface-alt transition-opacity duration-200 ${
                            isDone ? 'opacity-50' : 'hover:bg-salat-surface-soft/50'
                          }`}
                        >
                          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                            {item.titleAr && (
                              <span className="font-title text-xs font-bold text-salat-accent">
                                {item.titleAr}
                              </span>
                            )}

                            <p className="font-[var(--font-quran)] text-[20px] sm:text-[22px] leading-[1.9] text-salat-text">
                              {item.textAr}
                            </p>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-salat-muted">
                              <span className="leading-relaxed">{item.virtueAr}</span>
                              {!hideCompleted && count > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => handleResetSingleDhikr(item.id, e)}
                                  className="text-salat-accent font-semibold underline shrink-0"
                                >
                                  إعادة
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0">
                            <CounterRing
                              remaining={remaining}
                              target={item.targetCount}
                              done={isDone}
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Subtle Footer Controls only when needed */}
              {(completedInCategory > 0 || !hideCompleted) && (
                <div className="px-4 sm:px-6 py-3 border-t border-salat-divider bg-salat-surface-soft/40 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setHideCompleted((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-2 text-xs font-semibold text-salat-muted hover:text-salat-text"
                  >
                    {hideCompleted ? (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>عرض المكتمل ({completedInCategory})</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>إخفاء المكتمل تلقائياً</span>
                      </>
                    )}
                  </button>

                  {completedInCategory > 0 && (
                    <button
                      type="button"
                      onClick={handleResetCategory}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-2 text-xs font-semibold text-salat-muted hover:text-salat-text"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>تصفير القسم</span>
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        ) : (
          <RealisticTasbih
            uiSoundsEnabled={uiSoundsEnabled}
            onToggleUiSounds={onToggleUiSounds}
          />
        )}
      </div>
    );
  }
);

AdhkarScreen.displayName = 'AdhkarScreen';
