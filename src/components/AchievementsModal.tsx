import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import {
  AchievementBadge,
  AchievementsSummary,
  formatStreakDaysAr,
} from '../utils/achievementsEngine';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { BadgeMedallion } from './BadgeEmblems';
import { LanternStreakIcon, RubElHizbAwardIcon } from './SalatIcons';

interface AchievementsModalProps {
  isOpen: boolean;
  summary: AchievementsSummary;
  onOpenFullDayReward?: () => void;
  onClose: () => void;
}

type BadgeFilter = 'all' | 'prayer' | 'streak' | 'quran';

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  isOpen,
  summary,
  onOpenFullDayReward,
  onClose,
}) => {
  const [filter, setFilter] = useState<BadgeFilter>('all');

  const filteredBadges = useMemo<AchievementBadge[]>(() => {
    if (filter === 'all') return summary.badges;
    return summary.badges.filter((b) => b.category === filter);
  }, [summary.badges, filter]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const { streak, quran } = summary;
  const isTodayComplete = streak.todayCompletedCount === 5;

  const filterTabs: { id: BadgeFilter; label: string }[] = [
    { id: 'all', label: 'الكل' },
    { id: 'streak', label: 'الالتزام' },
    { id: 'prayer', label: 'الصلاة' },
    { id: 'quran', label: 'القرآن' },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 animate-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="سلسلة الالتزام والأوسمة"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border-t sm:border border-[#E3D9C8] dark:border-[#2A303E] animate-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Sheet Handle & Header */}
        <div className="shrink-0 px-5 pt-3 pb-4 border-b border-[#E3D9C8] dark:border-[#2A303E]">
          <div className="sm:hidden w-10 h-1 rounded-full bg-[#D5C9B6] dark:bg-[#2F3646] mx-auto mb-3" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-[#805600]/12 dark:bg-[#F4B858]/16 border border-[#805600]/25 dark:border-[#F4B858]/35 flex items-center justify-center text-[#805600] dark:text-[#F4B858] shrink-0">
                <RubElHizbAwardIcon className="w-5 h-5" aria-hidden={true} />
              </span>
              <div className="flex flex-col text-start min-w-0">
                <h2 className="font-headline text-lg font-bold text-[#1A1814] dark:text-[#F5F6FA] truncate">
                  سلسلة الالتزام والأوسمة
                </h2>
                <span className="text-xs text-[#6B5D4D] dark:text-[#98A0B0] tabular-nums">
                  {streak.rankTitleAr} · {summary.unlockedCount} من {summary.totalCount} وسام
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                uiSounds.playSoftTap();
                onClose();
              }}
              aria-label="إغلاق"
              className="w-11 h-11 rounded-full flex items-center justify-center text-[#6B5D4D] dark:text-[#98A0B0] hover:bg-[#EFE8D8] dark:hover:bg-[#1E2433] transition-colors shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-5">
          {/* Prayer Streak Hero Metrics */}
          <section
            aria-label="إحصائيات سلسلة الصلاة"
            className="rounded-2xl bg-[#F3EDE0] dark:bg-[#191E2A] border border-[#E3D9C8] dark:border-[#2A303E] p-4 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-[#805600]/12 dark:bg-[#F4B858]/16 border border-[#805600]/25 dark:border-[#F4B858]/35 flex items-center justify-center text-[#805600] dark:text-[#F4B858] shrink-0">
                  <LanternStreakIcon className="w-6 h-6" aria-hidden={true} />
                </span>
                <div className="flex flex-col text-start">
                  <span className="font-display text-2xl font-bold text-[#1A1814] dark:text-[#F5F6FA] tabular-nums leading-tight">
                    {formatStreakDaysAr(streak.currentStreakDays)}
                  </span>
                  <span className="text-xs text-[#6B5D4D] dark:text-[#98A0B0]">
                    سلسلة الالتزام الحالية بالصلوات الخمس
                  </span>
                </div>
              </div>

              {isTodayComplete && onOpenFullDayReward && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('celebrate');
                    uiSounds.playFullDayCelebrationSound();
                    onClose();
                    onOpenFullDayReward();
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#805600] dark:bg-[#F4B858] text-[#FAF7F0] dark:text-[#1E1300] px-3 py-2 min-h-[40px] text-xs font-bold hover:opacity-90 active:scale-95"
                >
                  <RubElHizbAwardIcon className="w-4 h-4" aria-hidden={true} />
                  <span>مكافأة اليوم</span>
                </button>
              )}
            </div>

            {/* 4 Compact Tabular Counters */}
            <div className="grid grid-cols-4 divide-x divide-x-reverse divide-[#E3D9C8] dark:divide-[#2A303E] border-t border-[#E3D9C8] dark:border-[#2A303E] pt-3">
              <div className="flex flex-col items-center gap-0.5 px-1">
                <span className="font-display text-base font-bold text-[#1A1814] dark:text-[#F5F6FA] tabular-nums">
                  {streak.bestStreakDays}
                </span>
                <span className="text-[10.5px] text-[#6B5D4D] dark:text-[#98A0B0]">أطول سلسلة</span>
              </div>
              <div className="flex flex-col items-center gap-0.5 px-1">
                <span className="font-display text-base font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                  {streak.totalFullDays}
                </span>
                <span className="text-[10.5px] text-[#6B5D4D] dark:text-[#98A0B0]">أيام كاملة</span>
              </div>
              <div className="flex flex-col items-center gap-0.5 px-1">
                <span className="font-display text-base font-bold text-[#175B36] dark:text-[#3BC493] tabular-nums">
                  {streak.totalPrayersCompleted}
                </span>
                <span className="text-[10.5px] text-[#6B5D4D] dark:text-[#98A0B0]">صلاة مسجّلة</span>
              </div>
              <div className="flex flex-col items-center gap-0.5 px-1">
                <span className="font-display text-base font-bold text-[#1A1814] dark:text-[#F5F6FA] tabular-nums">
                  {quran.completedSurahsCount}
                </span>
                <span className="text-[10.5px] text-[#6B5D4D] dark:text-[#98A0B0]">سورة مكتملة</span>
              </div>
            </div>

            {/* Next Milestone Progress */}
            {streak.nextMilestone.remainingDays > 0 && (
              <div className="border-t border-[#E3D9C8] dark:border-[#2A303E] pt-3 flex flex-col gap-1.5 text-start">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-semibold text-[#1A1814] dark:text-[#F5F6FA]">
                    الهدف القادم: {streak.nextMilestone.titleAr}
                  </span>
                  <span className="font-semibold text-[#805600] dark:text-[#F4B858]">
                    متبقٍّ {formatStreakDaysAr(streak.nextMilestone.remainingDays)}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E3D9C8] dark:bg-[#262C3A] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#805600] dark:bg-[#F4B858] transition-all duration-300"
                    style={{ width: `${Math.max(5, streak.nextMilestone.progressPct)}%` }}
                  />
                </div>
              </div>
            )}
          </section>

          {/* Last 7 Days Visual Prayer Matrix */}
          <section aria-label="سجل آخر 7 أيام" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="font-title text-sm font-bold text-[#1A1814] dark:text-[#F5F6FA]">
                سجل آخر ٧ أيام
              </h3>
              <span className="text-[11px] text-[#6B5D4D] dark:text-[#98A0B0] tabular-nums">
                اليوم: {streak.todayCompletedCount}/5 صلوات
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {streak.last7Days.map((day) => (
                <div
                  key={day.dateKey}
                  title={`${day.dayFullAr}: ${day.completedCount} من 5 صلوات`}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl py-2.5 px-1 border ${
                    day.isToday
                      ? 'bg-[#F3EDE0] dark:bg-[#1C2332] border-[#805600]/55 dark:border-[#F4B858]/60'
                      : day.isComplete
                      ? 'bg-[#175B36]/10 dark:bg-[#3BC493]/12 border-[#175B36]/30 dark:border-[#3BC493]/35'
                      : 'bg-[#F3EDE0]/55 dark:bg-[#171B25] border-[#E3D9C8]/80 dark:border-[#262C3A]'
                  }`}
                >
                  <span
                    className={`text-[10px] font-semibold ${
                      day.isToday
                        ? 'text-[#805600] dark:text-[#F4B858]'
                        : 'text-[#6B5D4D] dark:text-[#98A0B0]'
                    }`}
                  >
                    {day.dayShortAr}
                  </span>

                  {day.isComplete ? (
                    <span className="w-7 h-7 rounded-full bg-[#175B36] dark:bg-[#3BC493] text-white dark:text-[#082217] flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                    </span>
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-[#FAF7F0] dark:bg-[#11151E] border border-[#DCD1BE] dark:border-[#2D3445] flex items-center justify-center text-[11px] font-bold text-[#5C5040] dark:text-[#A9ABB4] tabular-nums">
                      {day.completedCount}
                    </span>
                  )}

                  <div className="flex items-center gap-[2px]" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((slot) => (
                      <span
                        key={slot}
                        className={`w-1 h-1 rounded-full ${
                          slot < day.completedCount
                            ? day.isComplete
                              ? 'bg-[#175B36] dark:bg-[#3BC493]'
                              : 'bg-[#805600] dark:bg-[#F4B858]'
                            : 'bg-[#D8CBB6] dark:bg-[#2B3242]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Bespoke Ornamental Islamic Honors Grid */}
          <section aria-label="أوسمة الإنجاز" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-title text-sm font-bold text-[#1A1814] dark:text-[#F5F6FA]">
                أوسمة الإنجاز
              </h3>
              <div className="flex items-center gap-1" role="tablist" aria-label="تصفية الأوسمة">
                {filterTabs.map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        triggerHaptic('tap');
                        uiSounds.playSoftTap();
                        setFilter(tab.id);
                      }}
                      className={`px-2.5 py-1.5 min-h-[34px] rounded-xl text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#805600] dark:bg-[#F4B858] text-[#FAF7F0] dark:text-[#1E1300]'
                          : 'bg-[#F3EDE0] dark:bg-[#191E2A] text-[#5C5040] dark:text-[#A9ABB4] hover:text-[#1A1814] dark:hover:text-[#F5F6FA]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredBadges.map((badge) => {
                const pct = Math.min(
                  100,
                  Math.round((badge.progressCurrent / Math.max(1, badge.progressTarget)) * 100)
                );
                return (
                  <div
                    key={badge.id}
                    className={`rounded-2xl p-3.5 border flex items-center gap-3.5 text-start transition-colors ${
                      badge.unlocked
                        ? 'bg-[#F3EDE0] dark:bg-[#191E2A] border-[#805600]/40 dark:border-[#F4B858]/45'
                        : 'bg-[#F3EDE0]/40 dark:bg-[#151923] border-[#E3D9C8]/75 dark:border-[#252B38]'
                    }`}
                  >
                    <BadgeMedallion
                      emblem={badge.emblem}
                      unlocked={badge.unlocked}
                      sizeClass="w-14 h-14"
                    />

                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-[13px] font-bold text-[#1A1814] dark:text-[#F5F6FA] truncate">
                          {badge.titleAr}
                        </span>
                        {badge.unlocked ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#175B36] dark:text-[#3BC493] shrink-0">
                            <Check className="w-3 h-3 stroke-[2.75]" aria-hidden="true" />
                            <span>مكتمل</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-[#6B5D4D] dark:text-[#8E96A8] tabular-nums shrink-0">
                            {badge.progressCurrent}/{badge.progressTarget}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] leading-snug text-[#5C5040] dark:text-[#A9ABB4]">
                        {badge.subtitleAr}
                      </p>

                      {!badge.unlocked && badge.progressTarget > 1 && (
                        <div className="w-full h-1.5 rounded-full bg-[#E3D9C8] dark:bg-[#252B38] overflow-hidden mt-1">
                          <div
                            className="h-full rounded-full bg-[#805600]/75 dark:bg-[#F4B858]/80"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
};
