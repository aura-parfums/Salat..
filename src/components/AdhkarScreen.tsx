import React, { useEffect, useRef, useState } from 'react';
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
import { emitHonorHud } from './HonorEmblems';

export type AdhkarScreenTab = AdhkarCategoryId | 'tasbih';

interface AdhkarScreenProps {
  todayDateKey: string;
  celestialPeriod: CelestialPeriod;
  uiSoundsEnabled?: boolean;
  onToggleUiSounds?: () => void;
}

const STORAGE_ADHKAR_PROGRESS_KEY = 'prayer_app_adhkar_progress_v1';

interface StoredAdhkarProgress {
  dateKey: string;
  counts: Record<string, number>;
  tasbihFreeCount: number;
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
        };
      }
    }
  } catch {
    // Ignore parse errors
  }
  return { dateKey: todayDateKey, counts: {}, tasbihFreeCount: 0 };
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
    const suggestedDefault: AdhkarScreenTab =
      celestialPeriod === 'dawn'
        ? 'morning'
        : celestialPeriod === 'afternoon' || celestialPeriod === 'sunset'
        ? 'evening'
        : 'after_prayer';

    const [activeTab, setActiveTab] = useState<AdhkarScreenTab>(suggestedDefault);
    const [progress, setProgress] = useState<StoredAdhkarProgress>(() =>
      loadAdhkarProgress(todayDateKey)
    );

    const [tasbihMode, setTasbihMode] = useState<'fatima' | 'free'>('fatima');
    const [fatimaIndex, setFatimaIndex] = useState(0);
    const [fatimaPhaseCount, setFatimaPhaseCount] = useState(0);
    const [fatimaCompletedCycles, setFatimaCompletedCycles] = useState(0);
    const [freePhraseIndex, setFreePhraseIndex] = useState(0);
    const [rippleTick, setRippleTick] = useState(0);
    const lastTapRef = useRef<number>(0);

    useEffect(() => {
      setProgress(loadAdhkarProgress(todayDateKey));
    }, [todayDateKey]);

    const activeCategory =
      activeTab !== 'tasbih'
        ? ADHKAR_CATEGORIES.find((c) => c.id === activeTab) ?? ADHKAR_CATEGORIES[0]
        : null;

    const totalDailyDhikrItems = ADHKAR_CATEGORIES.reduce(
      (sum, cat) => sum + cat.items.length,
      0
    );
    const completedDailyDhikrItems = ADHKAR_CATEGORIES.reduce(
      (sum, cat) =>
        sum +
        cat.items.filter((i) => (progress.counts[i.id] ?? 0) >= i.targetCount).length,
      0
    );

    const handleIncrementDhikr = (itemId: string, targetCount: number) => {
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
        emitHonorHud({
          tone: 'honor',
          rank: 4,
          titleAr: 'ثبات بالذكر',
          subtitleAr: 'أتممت ورد الذكر بنجاح',
        });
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
      if (nowMs - lastTapRef.current < 45) return;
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
            emitHonorHud({
              tone: 'honor',
              rank: 4,
              titleAr: 'أتممت تسبيحة الزهراء',
              subtitleAr: '33 تسبيحاً · 33 تحميداً · 34 تكبيراً',
            });
            setFatimaCompletedCycles((c) => c + 1);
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
        if (nextVal % 100 === 0) {
          triggerHaptic('celebrate');
          uiSounds.playSuccessChime();
          emitHonorHud({
            tone: 'honor',
            rank: 4,
            titleAr: `${nextVal} تسبيحة`,
            subtitleAr: 'ذكر دائم يزكّي القلب',
          });
        } else if (nextVal % 33 === 0) {
          triggerHaptic('success');
          uiSounds.playTasbihCycleChime();
        } else {
          triggerHaptic('tap');
          uiSounds.playTasbihTick();
        }
        const nextState: StoredAdhkarProgress = {
          ...progress,
          dateKey: todayDateKey,
          tasbihFreeCount: nextVal,
        };
        setProgress(nextState);
        saveAdhkarProgress(nextState);
      }
    };

    const handleResetTasbih = () => {
      triggerHaptic('tap');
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

    return (
      <div className="w-full max-w-5xl mx-auto px-5 lg:px-6 pt-6 pb-28 flex flex-col gap-5">
        {/* Screen Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-2xl sm:text-[28px] font-bold text-[#191C23] dark:text-[#F5F6FA]">
              الأذكار والمسبحة
            </h1>
            <p className="text-xs sm:text-sm text-[#504537] dark:text-[#A9ABB4]">
              {activeCategory
                ? `${activeCategory.subtitleAr} · أتممت ${completedInCategory} من ${activeCategory.items.length}`
                : 'تسبيح لمسي هادئ بنظام ٣٣/٣٣/٣٤ والتسبيح المفتوح'}
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <span className="text-xs font-medium text-[#805600] dark:text-[#F4B858] tabular-nums">
              إجمالي اليوم: {completedDailyDhikrItems} / {totalDailyDhikrItems} ذكر
            </span>

            {onToggleUiSounds && (
              <button
                type="button"
                onClick={onToggleUiSounds}
                aria-pressed={uiSoundsEnabled}
                aria-label={uiSoundsEnabled ? 'كتم صوت المسبحة والأذكار' : 'تفعيل صوت المسبحة والأذكار'}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 min-h-[38px] text-xs font-semibold transition-colors ${
                  uiSoundsEnabled
                    ? 'bg-[#F4B858]/16 border-[#F4B858]/45 text-[#805600] dark:text-[#FFD9A3]'
                    : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/75 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4]'
                }`}
              >
                {uiSoundsEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{uiSoundsEnabled ? 'الصوت مفعّل' : 'صامت'}</span>
              </button>
            )}
          </div>
        </header>

        {/* 4-Section Switcher */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37]">
          {ADHKAR_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                uiSounds.playSoftTap();
                setActiveTab(cat.id);
              }}
              className={`min-h-[44px] py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors truncate ${
                activeTab === cat.id
                  ? 'bg-[#F4B858] text-[#281800]'
                  : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
              }`}
            >
              {cat.labelAr}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              uiSounds.playSoftTap();
              setActiveTab('tasbih');
            }}
            className={`min-h-[44px] py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors truncate ${
              activeTab === 'tasbih'
                ? 'bg-[#F4B858] text-[#281800]'
                : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
            }`}
          >
            المسبحة
          </button>
        </div>

        {/* Category Dhikr Grid or Tactile Tasbih Sanctuary */}
        {activeCategory ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {activeCategory.items.map((item) => {
                const count = progress.counts[item.id] ?? 0;
                const isDone = count >= item.targetCount;
                const remaining = Math.max(0, item.targetCount - count);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleIncrementDhikr(item.id, item.targetCount)}
                    className={`w-full text-start rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3 transition-[transform,background-color,border-color,opacity] duration-150 active:scale-[0.985] ${
                      isDone
                        ? 'bg-[#F4B858]/10 border-[#F4B858]/45 opacity-80'
                        : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/85 dark:border-[#2A2E37] hover:border-[#F4B858]/50'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858]">
                        {item.titleAr ?? 'ذكر'}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                          isDone
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[#805600] dark:text-[#FFD9A3]'
                        }`}
                      >
                        {isDone ? (
                          <>
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                            <span>مكتمل</span>
                          </>
                        ) : (
                          <span>
                            {remaining} / {item.targetCount}
                          </span>
                        )}
                      </span>
                    </div>

                    <p className="font-[var(--font-quran)] text-[20px] leading-[38px] text-[#191C23] dark:text-[#F5F6FA]">
                      {item.textAr}
                    </p>

                    <span className="text-[11px] leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
                      {item.virtueAr}
                    </span>
                  </button>
                );
              })}
            </div>

            {completedInCategory > 0 && (
              <button
                type="button"
                onClick={handleResetCategory}
                className="self-center inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إعادة عدّاد {activeCategory.labelAr}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="w-full max-w-xl mx-auto rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-5 sm:p-6 flex flex-col items-center gap-5">
            <div className="w-full flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setTasbihMode('fatima');
                  }}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                    tasbihMode === 'fatima'
                      ? 'bg-[#F4B858] text-[#281800]'
                      : 'text-[#504537] dark:text-[#A9ABB4]'
                  }`}
                >
                  تسبيح ٣٣/٣٣/٣٤
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setTasbihMode('free');
                  }}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                    tasbihMode === 'free'
                      ? 'bg-[#F4B858] text-[#281800]'
                      : 'text-[#504537] dark:text-[#A9ABB4]'
                  }`}
                >
                  تسبيح مفتوح
                </button>
              </div>

              <button
                type="button"
                onClick={handleResetTasbih}
                aria-label="تصفير العدّاد"
                className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]"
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
                        setFatimaIndex(idx);
                        setFatimaPhaseCount(0);
                      }}
                      className={`rounded-xl border px-2 py-2.5 flex flex-col items-center gap-0.5 text-center transition-colors ${
                        isActive
                          ? 'bg-[#F4B858]/18 border-[#F4B858] text-[#805600] dark:text-[#FFD9A3]'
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

            <div className="py-4 flex flex-col items-center gap-4">
              <button
                type="button"
                onClick={handleTasbihTap}
                className="relative w-52 h-52 rounded-full bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] shadow-[0_14px_34px_rgba(244,184,88,0.34)] flex flex-col items-center justify-center gap-1.5 transition-transform duration-100 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFD9A3]"
              >
                {rippleTick > 0 && (
                  <span
                    key={rippleTick}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F4B858] animate-golden-ripple"
                  />
                )}
                <span className="font-title text-base font-bold px-4 text-center">
                  {tasbihMode === 'fatima'
                    ? currentFatimaPhase.phraseAr
                    : FREE_TASBIH_PHRASES[freePhraseIndex]}
                </span>
                <span className="font-display text-5xl font-bold tabular-nums leading-none">
                  {tasbihMode === 'fatima' ? fatimaPhaseCount : progress.tasbihFreeCount}
                </span>
                <span className="text-xs font-semibold opacity-80 tabular-nums">
                  {tasbihMode === 'fatima'
                    ? `من ${currentFatimaPhase.target} · الإجمالي ${fatimaTotalProgress}/100`
                    : 'اضغط للتسبيح'}
                </span>
              </button>

              {tasbihMode === 'fatima' && fatimaCompletedCycles > 0 && (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#805600] dark:text-[#FFD9A3] tabular-nums">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    أتممت {fatimaCompletedCycles}{' '}
                    {fatimaCompletedCycles === 1 ? 'دورة تسبيح كاملة' : 'دورات تسبيح كاملة'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
);

AdhkarScreen.displayName = 'AdhkarScreen';
