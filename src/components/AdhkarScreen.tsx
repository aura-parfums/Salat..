import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  ADHKAR_CATEGORIES,
  AdhkarCategoryId,
  FATIMA_TASBIH_PHASES,
  FREE_TASBIH_PHRASES,
} from '../data/adhkar';
import { CelestialPeriod } from '../utils/prayerService';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';

export type AdhkarScreenTab = AdhkarCategoryId | 'tasbih';

interface AdhkarScreenProps {
  todayDateKey: string;
  celestialPeriod: CelestialPeriod;
  uiSoundsEnabled?: boolean;
  onToggleUiSounds?: () => void;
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

function saveAdhkarProgress(state: StoredAdhkarProgress): void {
  try {
    localStorage.setItem(STORAGE_ADHKAR_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage error
  }
}

export const AdhkarScreen: React.FC<AdhkarScreenProps> = React.memo(
  ({ todayDateKey, celestialPeriod, uiSoundsEnabled = true, onToggleUiSounds }) => {
    const suggestedDefault = getSuggestedTabForPeriod(celestialPeriod);
    const [activeTab, setActiveTab] = useState<AdhkarScreenTab>(suggestedDefault);
    const manualTabDateRef = useRef<string | null>(null);

    const [progress, setProgress] = useState<StoredAdhkarProgress>(() =>
      loadAdhkarProgress(todayDateKey)
    );

    const [tasbihMode, setTasbihMode] = useState<'fatima' | 'free'>('fatima');
    const [fatimaIndex, setFatimaIndex] = useState(0);
    const [fatimaPhaseCount, setFatimaPhaseCount] = useState(0);
    const [freePhraseIndex, setFreePhraseIndex] = useState(0);
    const [rippleTick, setRippleTick] = useState(0);
    const lastTapRef = useRef<number>(0);

    // Daily automatic renewal at midnight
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

    const activeCategory =
      activeTab !== 'tasbih'
        ? ADHKAR_CATEGORIES.find((c) => c.id === activeTab) ?? ADHKAR_CATEGORIES[0]
        : null;

    const totalDailyDhikrItems =
      ADHKAR_CATEGORIES.reduce((sum, cat) => sum + cat.items.length, 0) + 1;
    const completedDailyDhikrItems =
      ADHKAR_CATEGORIES.reduce(
        (sum, cat) =>
          sum +
          cat.items.filter((i) => (progress.counts[i.id] ?? 0) >= i.targetCount).length,
        0
      ) + (isDailyWirdDone ? 1 : 0);

    const handleIncrementDhikr = (itemId: string, targetCount: number, labelAr?: string) => {
      const current = progress.counts[itemId] ?? 0;
      if (current >= targetCount) return;
      const nextVal = current + 1;
      const nextState: StoredAdhkarProgress = {
        ...progress,
        dateKey: todayDateKey,
        counts: { ...progress.counts, [itemId]: nextVal },
      };
      setProgress(nextState);
      saveAdhkarProgress(nextState);

      if (nextVal >= targetCount) {
        triggerHaptic('success');
        uiSounds.playTasbihCycleChime();
      } else {
        triggerHaptic('tap');
        uiSounds.playTasbihTick();
      }
    };

    const handleResetCategory = () => {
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
        saveAdhkarProgress(nextState);
        return nextState;
      });
    };

    const handleTasbihTap = () => {
      const nowMs = Date.now();
      if (nowMs - lastTapRef.current < 40) return;
      lastTapRef.current = nowMs;
      setRippleTick((t) => t + 1);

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
            const nextState: StoredAdhkarProgress = {
              ...progress,
              dateKey: todayDateKey,
              fatimaCyclesToday: progress.fatimaCyclesToday + 1,
            };
            setProgress(nextState);
            saveAdhkarProgress(nextState);
            setFatimaIndex(0);
            setFatimaPhaseCount(0);
          }
        } else {
          triggerHaptic('tap');
          uiSounds.playTasbihTick();
          setFatimaPhaseCount(nextCount);
        }
      } else {
        const nextVal = progress.tasbihFreeCount + 1;
        const nextState: StoredAdhkarProgress = {
          ...progress,
          dateKey: todayDateKey,
          tasbihFreeCount: nextVal,
        };
        setProgress(nextState);
        saveAdhkarProgress(nextState);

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
      }
    };

    const handleResetTasbih = () => {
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
          saveAdhkarProgress(nextState);
          return nextState;
        });
      }
    };

    const completedInCategory = activeCategory
      ? activeCategory.items.filter(
          (i) => (progress.counts[i.id] ?? 0) >= i.targetCount
        ).length
      : 0;

    const currentFatimaPhase = FATIMA_TASBIH_PHASES[fatimaIndex];
    const fatimaTotalProgress =
      fatimaIndex === 0
        ? fatimaPhaseCount
        : fatimaIndex === 1
        ? 33 + fatimaPhaseCount
        : 66 + fatimaPhaseCount;

    const dailyProgressPct = Math.min(
      100,
      Math.round((completedDailyDhikrItems / Math.max(1, totalDailyDhikrItems)) * 100)
    );
    const categoryProgressPct = activeCategory
      ? Math.min(
          100,
          Math.round((completedInCategory / Math.max(1, activeCategory.items.length)) * 100)
        )
      : 0;
    const dailyWirdPct = Math.min(100, Math.round((dailyWirdCount / dailyWird.targetCount) * 100));

    return (
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-28 flex flex-col gap-6">
        {/* 1. Clean Top Header + Subtle Daily Progress Strip */}
        <header className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <h1 className="font-headline text-2xl sm:text-[28px] font-bold text-[#191C23] dark:text-[#F5F6FA]">
                الأذكار والمسبحة
              </h1>
              <p className="text-xs sm:text-sm text-[#504537] dark:text-[#A9ABB4]">
                حصنك اليومي من الأذكار والتسبيح بهدوء وسكينة
              </p>
            </div>

            {onToggleUiSounds && (
              <button
                type="button"
                onClick={onToggleUiSounds}
                aria-pressed={uiSoundsEnabled}
                aria-label={
                  uiSoundsEnabled ? 'كتم صوت المسبحة والأذكار' : 'تفعيل صوت المسبحة والأذكار'
                }
                className={`inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-2 min-h-[42px] text-xs font-semibold transition-colors shrink-0 ${
                  uiSoundsEnabled
                    ? 'bg-[#F4B858]/16 border-[#F4B858]/45 text-[#805600] dark:text-[#FFD9A3]'
                    : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/75 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4]'
                }`}
              >
                {uiSoundsEnabled ? (
                  <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{uiSoundsEnabled ? 'الصوت مفعّل' : 'صامت'}</span>
              </button>
            )}
          </div>

          {/* Slim Daily Progress Meter */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full bg-[#ECEDF8] dark:bg-[#1D2027] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-[#F7C266] to-[#D99B2E] transition-[width] duration-300"
                style={{ width: `${dailyProgressPct}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] tabular-nums shrink-0">
              {completedDailyDhikrItems} / {totalDailyDhikrItems} اليوم
            </span>
          </div>
        </header>

        {/* 2. Clean 4-Section Switcher with Sliding Gold Pill */}
        <nav
          aria-label="أقسام الأذكار والمسبحة"
          className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37]"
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
                className={`relative min-h-[44px] py-2 px-2 rounded-xl text-xs sm:text-sm font-title font-bold transition-colors ${
                  isTabActive
                    ? 'text-[#281800]'
                    : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                }`}
              >
                {isTabActive && (
                  <motion.span
                    layoutId="adhkar-section-pill"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#F4B858] shadow-sm"
                  />
                )}
                <span className="relative z-10">{catLabel}</span>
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
            className={`relative min-h-[44px] py-2 px-2 rounded-xl text-xs sm:text-sm font-title font-bold transition-colors ${
              activeTab === 'tasbih'
                ? 'text-[#281800]'
                : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
            }`}
          >
            {activeTab === 'tasbih' && (
              <motion.span
                layoutId="adhkar-section-pill"
                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                aria-hidden="true"
                className="absolute inset-0 rounded-xl bg-[#F4B858] shadow-sm"
              />
            )}
            <span className="relative z-10">المسبحة</span>
          </button>
        </nav>

        {/* 3. Main View: Category Dhikr Feed OR Serene Tasbih Sanctuary */}
        <AnimatePresence mode="wait">
          {activeCategory ? (
            <motion.div
              key={activeCategory.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col gap-5"
            >
            {/* Category Bar with Summary & Inline Reset */}
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="flex flex-col gap-0.5">
                <h2 className="font-title text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  {activeCategory.labelAr}
                </h2>
                <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                  {activeCategory.subtitleAr} · أتممت {completedInCategory} من{' '}
                  {activeCategory.items.length} ({categoryProgressPct}%)
                </span>
              </div>

              {completedInCategory > 0 && (
                <button
                  type="button"
                  onClick={handleResetCategory}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-xs font-semibold text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] hover:border-[#F4B858]/50 transition-colors shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>إعادة</span>
                </button>
              )}
            </div>

            {/* Featured Daily Renewing Wird (Tucked neatly inside Adhkar Feed) */}
            <button
              type="button"
              onClick={() =>
                handleIncrementDhikr(dailyWird.id, dailyWird.targetCount, dailyWird.titleAr)
              }
              className={`contain-card relative overflow-hidden w-full text-start rounded-3xl border p-5 sm:p-6 flex flex-col gap-3 transition-[transform,opacity,border-color] duration-150 active:scale-[0.99] ${
                isDailyWirdDone
                  ? 'bg-[#F2F3FD]/70 dark:bg-[#191C23]/70 border-emerald-500/40 opacity-80'
                  : 'bg-gradient-to-l from-[#10131A] via-[#171C28] to-[#1F1A10] text-[#F5F6FA] border-[#F4B858]/50 shadow-[0_12px_30px_rgba(16,19,26,0.14)]'
              }`}
            >
              <div className="w-full flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                    isDailyWirdDone
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[#FFD9A3]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{dailyWird.titleAr}</span>
                </span>

                <span
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-bold tabular-nums ${
                    isDailyWirdDone
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[#F4B858] text-[#281800]'
                  }`}
                >
                  {isDailyWirdDone ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                      <span>مكتمل</span>
                    </>
                  ) : (
                    <span>
                      {Math.max(0, dailyWird.targetCount - dailyWirdCount)} /{' '}
                      {dailyWird.targetCount}
                    </span>
                  )}
                </span>
              </div>

              <p
                className={`font-[var(--font-quran)] text-[21px] leading-[1.95] ${
                  isDailyWirdDone ? 'text-[#191C23] dark:text-[#F5F6FA]' : 'text-[#F5F6FA]'
                }`}
              >
                {dailyWird.textAr}
              </p>

              <span
                className={`text-xs ${
                  isDailyWirdDone
                    ? 'text-[#504537] dark:text-[#A9ABB4]'
                    : 'text-[#D6D8E0]/80'
                }`}
              >
                {dailyWird.virtueAr} · يتجدد تلقائياً كل يوم
              </span>

              {!isDailyWirdDone && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 right-0 h-1 bg-[#F4B858] transition-[width] duration-200"
                  style={{ width: `${dailyWirdPct}%` }}
                />
              )}
            </button>

            {/* Serene 2-Column Dhikr Grid with Smooth Bottom Progress Bars */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {activeCategory.items.map((item, idx) => {
                const count = progress.counts[item.id] ?? 0;
                const isDone = count >= item.targetCount;
                const remaining = Math.max(0, item.targetCount - count);
                const pct = Math.min(100, Math.round((count / item.targetCount) * 100));

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleIncrementDhikr(item.id, item.targetCount, item.titleAr)}
                    style={{ '--stagger-index': Math.min(idx, 8) } as React.CSSProperties}
                    className={`animate-stagger-rise contain-card relative overflow-hidden w-full text-start rounded-3xl border p-5 sm:p-6 flex flex-col justify-between gap-4 transition-[transform,background-color,border-color,opacity] duration-200 active:scale-[0.985] hover:-translate-y-0.5 ${
                      isDone
                        ? 'bg-[#F2F3FD]/60 dark:bg-[#161920] border-emerald-500/35 opacity-75'
                        : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/85 dark:border-[#2A2E37] hover:border-[#F4B858]/60'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#805600] dark:text-[#F4B858]">
                        {item.titleAr ?? 'ذكر'}
                      </span>

                      <span
                        className={`inline-flex items-center justify-center min-w-[54px] rounded-xl px-2.5 py-1 text-xs font-bold tabular-nums ${
                          isDone
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#805600] dark:text-[#FFD9A3]'
                        }`}
                      >
                        {isDone ? (
                          <span className="inline-flex items-center gap-1 animate-check-pop">
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                            <span>تم</span>
                          </span>
                        ) : (
                          <span>
                            {remaining} / {item.targetCount}
                          </span>
                        )}
                      </span>
                    </div>

                    <p className="font-[var(--font-quran)] text-[21px] sm:text-[22px] leading-[2.0] text-[#191C23] dark:text-[#F5F6FA]">
                      {item.textAr}
                    </p>

                    <div className="pt-3 border-t border-[#D4C4B1]/45 dark:border-[#2A2E37]/70 w-full flex items-center justify-between gap-2">
                      <span className="text-[11px] sm:text-xs leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
                        {item.virtueAr}
                      </span>
                    </div>

                    {/* Delicate Bottom Progress Fill */}
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-0 right-0 h-1 transition-[width] duration-200 ${
                        isDone ? 'bg-emerald-500/70' : 'bg-[#F4B858]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </button>
                );
              })}
            </div>
            </motion.div>
          ) : (
            /* Streamlined Tasbih Sanctuary */
            <motion.div
              key="tasbih-sanctuary"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="contain-card overflow-hidden w-full max-w-xl mx-auto rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-5 sm:p-7 flex flex-col items-center gap-5"
            >
              <div className="w-full flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      uiSounds.playSoftTap();
                      setTasbihMode('fatima');
                    }}
                    className={`relative px-3.5 py-1.5 min-h-[38px] rounded-lg text-xs font-bold transition-colors tabular-nums ${
                      tasbihMode === 'fatima'
                        ? 'text-[#281800]'
                        : 'text-[#504537] dark:text-[#A9ABB4]'
                    }`}
                  >
                    {tasbihMode === 'fatima' && (
                      <motion.span
                        layoutId="tasbih-mode-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-[#F4B858] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">تسبيح ٣٣/٣٣/٣٤</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      uiSounds.playSoftTap();
                      setTasbihMode('free');
                    }}
                    className={`relative px-3.5 py-1.5 min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                      tasbihMode === 'free'
                        ? 'text-[#281800]'
                        : 'text-[#504537] dark:text-[#A9ABB4]'
                    }`}
                  >
                    {tasbihMode === 'free' && (
                      <motion.span
                        layoutId="tasbih-mode-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-[#F4B858] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">تسبيح مفتوح</span>
                  </button>
                </div>

              <button
                type="button"
                onClick={handleResetTasbih}
                aria-label="تصفير العدّاد"
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {tasbihMode === 'fatima' ? (
              <div className="w-full grid grid-cols-3 gap-2">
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
                      className={`rounded-2xl border px-2.5 py-2.5 flex flex-col items-center gap-0.5 text-center transition-colors ${
                        isActive
                          ? 'bg-[#F4B858]/16 border-[#F4B858] text-[#805600] dark:text-[#FFD9A3]'
                          : isCompleted
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                          : 'bg-[#ECEDF8]/70 dark:bg-[#10131A]/75 border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4]'
                      }`}
                    >
                      <span className="font-title text-xs font-bold truncate max-w-full">
                        {phase.phraseAr}
                      </span>
                      <span className="text-[11px] tabular-nums">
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
              <div className="w-full flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {FREE_TASBIH_PHRASES.map((phrase, idx) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      uiSounds.playSoftTap();
                      setFreePhraseIndex(idx);
                    }}
                    className={`shrink-0 rounded-xl border px-3 py-2 min-h-[38px] text-xs font-semibold transition-colors whitespace-nowrap ${
                      freePhraseIndex === idx
                        ? 'bg-[#F4B858]/18 border-[#F4B858] text-[#805600] dark:text-[#FFD9A3]'
                        : 'bg-[#ECEDF8]/70 dark:bg-[#10131A]/75 border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4]'
                    }`}
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            )}

            {/* Locked fixed-height stage with rotating real amber tasbih beads around the counter */}
            {(() => {
              const totalSlots =
                tasbihMode === 'fatima' ? currentFatimaPhase.target : 33;
              const currentCount =
                tasbihMode === 'fatima' ? fatimaPhaseCount : progress.tasbihFreeCount;
              const activeBeadMod = currentCount % totalSlots;
              const rotationDeg = -(currentCount * (360 / totalSlots));

              return (
                <div className="relative w-full h-[276px] overflow-hidden flex flex-col items-center justify-center shrink-0 select-none">
                  <svg
                    viewBox="0 0 268 268"
                    className="pointer-events-none absolute w-[264px] h-[264px]"
                    aria-hidden="true"
                  >
                    <circle
                      cx="134"
                      cy="134"
                      r="112"
                      fill="none"
                      stroke="#C69749"
                      strokeOpacity="0.35"
                      strokeWidth="1.6"
                    />
                    <polygon points="134,8 129,15 139,15" fill="#F4B858" />
                    <g
                      style={{
                        transform: `rotate(${rotationDeg}deg)`,
                        transformOrigin: '134px 134px',
                        transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    >
                      {Array.from({ length: totalSlots }, (_, idx) => {
                        const angleRad = ((idx * (360 / totalSlots) - 90) * Math.PI) / 180;
                        const bx = 134 + Math.cos(angleRad) * 112;
                        const by = 134 + Math.sin(angleRad) * 112;
                        const isImamah = idx === 0;
                        const isPassed = idx > 0 && idx <= activeBeadMod;
                        const isCurrent = idx === activeBeadMod;

                        return (
                          <g key={idx}>
                            <circle
                              cx={bx}
                              cy={by}
                              r={isImamah ? 7 : isCurrent ? 6.2 : 5}
                              fill={
                                isImamah
                                  ? '#D98A1C'
                                  : isPassed || isCurrent
                                  ? '#F4B858'
                                  : '#8B6B43'
                              }
                              fillOpacity={isImamah || isPassed || isCurrent ? 1 : 0.42}
                              stroke={
                                isCurrent
                                  ? '#FFF5D1'
                                  : isImamah
                                  ? '#FFE0A3'
                                  : 'rgba(40, 24, 0, 0.25)'
                              }
                              strokeWidth={isCurrent ? 1.6 : 0.8}
                            />
                            {(isPassed || isCurrent || isImamah) && (
                              <circle
                                cx={bx - 1.4}
                                cy={by - 1.4}
                                r={isImamah ? 1.8 : 1.3}
                                fill="#FFF9E6"
                                fillOpacity="0.7"
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  </svg>

                  <button
                    type="button"
                    onClick={handleTasbihTap}
                    className="relative z-10 w-44 h-44 rounded-full bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] shadow-[0_10px_24px_rgba(244,184,88,0.28)] flex flex-col items-center justify-center gap-1 transition-transform duration-100 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFD9A3] transform-gpu"
                  >
                    {rippleTick > 0 && (
                      <span
                        key={rippleTick}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F4B858] animate-golden-ripple"
                      />
                    )}
                    <span className="font-title text-sm font-bold px-3 text-center line-clamp-1 max-w-full">
                      {tasbihMode === 'fatima'
                        ? currentFatimaPhase.phraseAr
                        : FREE_TASBIH_PHRASES[freePhraseIndex]}
                    </span>
                    <motion.span
                      key={`${tasbihMode}-${currentCount}`}
                      initial={{ scale: 1.15, opacity: 0.85 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                      className="inline-block min-w-[3.5ch] text-center font-display text-[44px] font-bold tabular-nums leading-none"
                    >
                      {currentCount}
                    </motion.span>
                    <span className="text-[11px] font-semibold opacity-80 tabular-nums whitespace-nowrap">
                      {tasbihMode === 'fatima'
                        ? `من ${currentFatimaPhase.target} · الإجمالي ${fatimaTotalProgress}/100`
                        : 'اضغط للتسبيح'}
                    </span>
                  </button>
                </div>
              );
            })()}

            {tasbihMode === 'fatima' && progress.fatimaCyclesToday > 0 && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#805600] dark:text-[#FFD9A3] tabular-nums">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  أتممت اليوم {progress.fatimaCyclesToday}{' '}
                  {progress.fatimaCyclesToday === 1 ? 'دورة تسبيح كاملة' : 'دورات تسبيح كاملة'}
                </span>
              </div>
            )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }
);

AdhkarScreen.displayName = 'AdhkarScreen';
