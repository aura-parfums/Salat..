import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, EyeOff, RotateCcw } from 'lucide-react';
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

const TOTAL_DAILY_DHIKR_ITEMS =
  ADHKAR_CATEGORIES.reduce((sum, cat) => sum + cat.items.length, 0) + 1;

export const AdhkarScreen: React.FC<AdhkarScreenProps> = React.memo(
  ({
    todayDateKey,
    celestialPeriod,
    theme,
    initialTab,
    uiSoundsEnabled = true,
    floatingTasbihWidget = true,
    onToggleUiSounds,
    onToggleFloatingTasbihWidget,
    onToggleTheme,
  }) => {
    const [activeTab, setActiveTab] = useState<AdhkarScreenTab>(
      () => initialTab ?? getSuggestedTabForPeriod(celestialPeriod)
    );
    const [hideCompleted, setHideCompleted] = useState(false);
    const [progress, setProgress] = useState<StoredAdhkarProgress>(() =>
      loadAdhkarProgress(todayDateKey)
    );

    const pendingPersistRef = useRef<StoredAdhkarProgress | null>(null);
    const persistTimerRef = useRef<number | null>(null);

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
        flushPendingPersist();
      };
    }, [flushPendingPersist]);

    useEffect(() => {
      setProgress(loadAdhkarProgress(todayDateKey));
    }, [todayDateKey]);

    const dailyWird = useMemo(() => getDailyWirdForDate(todayDateKey), [todayDateKey]);
    const dailyWirdCount = progress.counts[dailyWird.id] ?? 0;
    const isDailyWirdDone = dailyWirdCount >= dailyWird.targetCount;
    const dailyWirdPct = Math.min(100, Math.round((dailyWirdCount / dailyWird.targetCount) * 100));

    const completedDailyItems = useMemo(() => {
      return (
        ADHKAR_CATEGORIES.reduce(
          (sum, cat) =>
            sum + cat.items.filter((i) => (progress.counts[i.id] ?? 0) >= i.targetCount).length,
          0
        ) + (isDailyWirdDone ? 1 : 0)
      );
    }, [progress.counts, isDailyWirdDone]);

    const dailyPct = Math.min(
      100,
      Math.round((completedDailyItems / Math.max(1, TOTAL_DAILY_DHIKR_ITEMS)) * 100)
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

    const visibleItems = useMemo(() => {
      if (!activeCategory) return [];
      if (!hideCompleted) return activeCategory.items;
      return activeCategory.items.filter((i) => (progress.counts[i.id] ?? 0) < i.targetCount);
    }, [activeCategory, hideCompleted, progress.counts]);

    const handleIncrementDhikr = useCallback(
      (itemId: string, targetCount: number) => {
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
          dateKey: todayDateKey,
          counts: nextCounts,
        };
        schedulePersist(nextState);
        return nextState;
      });
    }, [activeCategory, todayDateKey, schedulePersist]);

    return (
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 flex flex-col gap-5">
        {/* Minimalist Typographic Header (Zero heavy banner image) */}
        <header className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5 min-w-0">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#191C23] dark:text-[#F5F6FA] leading-tight">
                الأذكار والمسبحة
              </h1>
              <p className="text-xs text-[#665946] dark:text-[#9CA3B2] tabular-nums">
                حصنك اليومي · أنجزت {completedDailyItems} من {TOTAL_DAILY_DHIKR_ITEMS} ({dailyPct}%)
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onToggleUiSounds && (
                <button
                  type="button"
                  onClick={onToggleUiSounds}
                  aria-label={uiSoundsEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
                  className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#F3EDE0] dark:bg-[#171B24] border border-[#E0D4BE] dark:border-[#262C38] text-[#504537] dark:text-[#D5D9E2]"
                >
                  {uiSoundsEnabled ? (
                    <SoundWaveOnIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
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
                className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#F3EDE0] dark:bg-[#171B24] border border-[#E0D4BE] dark:border-[#262C38] text-[#805600] dark:text-[#FFD9A3]"
              >
                {theme === 'dark' ? (
                  <SunRadiantIcon className="w-[18px] h-[18px]" aria-hidden={true} />
                ) : (
                  <CrescentMoonIcon className="w-[18px] h-[18px]" aria-hidden={true} />
                )}
              </button>
            </div>
          </div>

          {/* Slim 2px Daily Progress Rule */}
          <div className="w-full h-[3px] rounded-full bg-[#E6DCCA] dark:bg-[#1E232E] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#805600] dark:bg-[#F4B858]"
              style={{ width: `${Math.max(3, dailyPct)}%` }}
            />
          </div>
        </header>

        {/* Clean Segmented Tabs with Bespoke Islamic Icons */}
        <nav
          aria-label="أقسام الأذكار والمسبحة"
          className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#EFE9DC] dark:bg-[#161A23] border border-[#E0D4BE] dark:border-[#252B37]"
        >
          {ADHKAR_CATEGORIES.map((cat) => {
            const isTabActive = activeTab === cat.id;
            const catLabel =
              cat.id === 'morning' ? 'الصباح' : cat.id === 'evening' ? 'المساء' : 'بعد الصلاة';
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
                className={`min-h-[44px] py-2 px-1 rounded-xl inline-flex items-center justify-center gap-1 text-[11px] sm:text-sm font-title font-bold whitespace-nowrap transition-colors ${
                  isTabActive
                    ? 'bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800]'
                    : 'text-[#665946] dark:text-[#9CA3B2]'
                }`}
              >
                <CatIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden={true} />
                <span>{catLabel}</span>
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
            className={`min-h-[44px] py-2 px-1 rounded-xl inline-flex items-center justify-center gap-1 text-[11px] sm:text-sm font-title font-bold whitespace-nowrap transition-colors ${
              activeTab === 'tasbih'
                ? 'bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800]'
                : 'text-[#665946] dark:text-[#9CA3B2]'
            }`}
          >
            <TasbihBeadsIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden={true} />
            <span>المسبحة</span>
          </button>
        </nav>

        {/* Main Content: Either Adhkar Editorial List OR Realistic Physical Misbaha */}
        {activeCategory ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Compact Daily Wird Sidebar / Top Strip */}
            <div className="lg:col-span-4">
              <button
                type="button"
                onClick={() => handleIncrementDhikr(dailyWird.id, dailyWird.targetCount)}
                className={`relative overflow-hidden w-full text-start rounded-2xl border p-4 sm:p-5 flex flex-col gap-2 transition-opacity ${
                  isDailyWirdDone
                    ? 'bg-[#F3EDE0] dark:bg-[#141821] border-[#E0D4BE] dark:border-[#242A36] opacity-75'
                    : 'bg-[#FAF7F0] dark:bg-[#171C26] border-[#C9A45B] dark:border-[#F4B858]/50'
                }`}
              >
                <div className="w-full flex items-center justify-between gap-2 text-xs">
                  <span className="font-title font-bold text-[#805600] dark:text-[#F4B858]">
                    {dailyWird.titleAr}
                  </span>
                  <span className="font-bold tabular-nums text-[#665946] dark:text-[#FFD9A3]">
                    {isDailyWirdDone
                      ? 'مكتمل ✓'
                      : `${Math.max(0, dailyWird.targetCount - dailyWirdCount)} / ${dailyWird.targetCount}`}
                  </span>
                </div>

                <p className="font-[var(--font-quran)] text-[20px] leading-[1.85] text-[#191C23] dark:text-[#F5F6FA]">
                  {dailyWird.textAr}
                </p>

                <span className="text-[11px] text-[#665946] dark:text-[#9CA3B2] leading-relaxed">
                  {dailyWird.virtueAr}
                </span>

                {!isDailyWirdDone && dailyWirdPct > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 right-0 h-[3px] bg-[#805600] dark:bg-[#F4B858]"
                    style={{ width: `${dailyWirdPct}%` }}
                  />
                )}
              </button>
            </div>

            {/* Clean Hairline Adhkar Reading Sheet */}
            <section
              aria-label={activeCategory.labelAr}
              className="lg:col-span-8 rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border border-[#E0D4BE] dark:border-[#242A36] overflow-hidden"
            >
              <div className="px-4 sm:px-6 py-4 border-b border-[#E6DCCA] dark:border-[#222836] flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <h2 className="font-title text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                    {activeCategory.labelAr}
                  </h2>
                  <span className="text-xs text-[#665946] dark:text-[#9CA3B2] tabular-nums">
                    {completedInCategory} من {activeCategory.items.length} مكتمل
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setHideCompleted((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2BC] dark:border-[#2A303E] bg-[#F3EDE0] dark:bg-[#1A1F2B] px-2.5 min-h-[38px] text-xs font-semibold text-[#504537] dark:text-[#C4C9D4]"
                  >
                    {hideCompleted ? (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{hideCompleted ? 'عرض الكل' : 'إخفاء المكتمل'}</span>
                  </button>

                  {completedInCategory > 0 && (
                    <button
                      type="button"
                      onClick={handleResetCategory}
                      aria-label="إعادة ضبط القسم"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#DFD2BC] dark:border-[#2A303E] bg-[#F3EDE0] dark:bg-[#1A1F2B] text-[#504537] dark:text-[#C4C9D4]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {visibleItems.length === 0 ? (
                <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
                  <span className="w-11 h-11 rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                    <Check className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <p className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                    أتممت جميع أذكار هذا القسم اليوم، تقبّل الله منك
                  </p>
                  <button
                    type="button"
                    onClick={handleResetCategory}
                    className="rounded-xl bg-[#EFE9DC] dark:bg-[#1C212D] px-4 py-2 min-h-[40px] text-xs font-bold text-[#805600] dark:text-[#FFD9A3]"
                  >
                    إعادة القراءة من جديد
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[#E6DCCA] dark:divide-[#222836]">
                  {visibleItems.map((item) => {
                    const count = progress.counts[item.id] ?? 0;
                    const isDone = count >= item.targetCount;
                    const remaining = Math.max(0, item.targetCount - count);
                    const pct = Math.min(100, Math.round((count / item.targetCount) * 100));

                    return (
                      <li key={item.id} className="cv-dhikr-item">
                        <button
                          type="button"
                          onClick={() => handleIncrementDhikr(item.id, item.targetCount)}
                          className={`relative w-full text-start px-4 sm:px-6 py-5 flex flex-col gap-3 active:bg-[#EFE9DC] dark:active:bg-[#1B202C] ${
                            isDone ? 'opacity-55' : ''
                          }`}
                        >
                          <div className="w-full flex items-center justify-between gap-3">
                            <span className="font-title text-xs font-bold text-[#805600] dark:text-[#F4B858] truncate">
                              {item.titleAr ?? 'ذكر'}
                            </span>

                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-bold tabular-nums shrink-0 ${
                                isDone
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-[#191C23] dark:text-[#FFD9A3]'
                              }`}
                            >
                              {isDone ? (
                                <>
                                  <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                  <span>تم</span>
                                </>
                              ) : (
                                <span>
                                  المتبقي {remaining} من {item.targetCount}
                                </span>
                              )}
                            </span>
                          </div>

                          <p className="font-[var(--font-quran)] text-[21px] sm:text-[23px] leading-[1.95] text-[#191C23] dark:text-[#F5F6FA]">
                            {item.textAr}
                          </p>

                          <span className="text-xs leading-relaxed text-[#665946] dark:text-[#9CA3B2]">
                            {item.virtueAr}
                          </span>

                          {pct > 0 && !isDone && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0 right-0 h-[2.5px] bg-[#805600] dark:bg-[#F4B858]"
                              style={{ width: `${pct}%` }}
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : (
          <RealisticTasbih
            uiSoundsEnabled={uiSoundsEnabled}
            onToggleUiSounds={onToggleUiSounds}
            floatingWidgetEnabled={floatingTasbihWidget}
            onToggleFloatingWidget={onToggleFloatingTasbihWidget}
          />
        )}
      </div>
    );
  }
);

AdhkarScreen.displayName = 'AdhkarScreen';
