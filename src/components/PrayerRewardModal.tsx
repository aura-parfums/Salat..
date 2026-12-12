import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { PrayerId } from '../utils/prayerService';
import {
  AchievementBadge,
  DayCommitmentItem,
  formatStreakDaysAr,
  StreakMilestone,
} from '../utils/achievementsEngine';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { ShareCardModal } from './ShareCardModal';
import { BadgeMedallion } from './BadgeEmblems';
import { LanternStreakIcon, RubElHizbAwardIcon, ShareCardIcon } from './SalatIcons';

export interface RewardState {
  type: 'single' | 'full-day';
  prayerId?: PrayerId;
  prayerNameAr?: string;
  completedCount: number;
  streakDays: number;
  bestStreakDays?: number;
  totalFullDays: number;
  totalPrayersCompleted?: number;
  last7Days?: DayCommitmentItem[];
  nextMilestone?: StreakMilestone;
  newlyUnlockedBadges?: AchievementBadge[];
}

interface PrayerRewardModalProps {
  reward: RewardState | null;
  completedPrayers: Record<string, boolean>;
  onOpenAchievements?: () => void;
  onClose: () => void;
}

const DAILY_PRAYER_LABELS: { id: PrayerId; nameAr: string }[] = [
  { id: 'fajr', nameAr: 'الفجر' },
  { id: 'dhuhr', nameAr: 'الظهر' },
  { id: 'asr', nameAr: 'العصر' },
  { id: 'maghrib', nameAr: 'المغرب' },
  { id: 'isha', nameAr: 'العشاء' },
];

const PRAYER_BLESSINGS: Record<
  PrayerId,
  { title: string; dua: string; quote: string; source: string }
> = {
  fajr: {
    title: 'تقبّل الله صلاة الفجر',
    dua: 'هنيئاً لك بذمة الله وحفظه منذ مطلع الفجر.',
    quote: '«مَنْ صَلَّى الصُّبْحَ فَهُوَ فِي ذِمَّةِ اللَّهِ»',
    source: 'رواه مسلم',
  },
  sunrise: {
    title: 'صباح مبارك',
    dua: 'جعل الله صباحك عامراً بالذكر والسكينة.',
    quote: '«أَقِمِ الصَّلَاةَ لِدُلُوكِ الشَّمْسِ إِلَىٰ غَسَقِ اللَّيْلِ وَقُرْآنَ الْفَجْرِ ۖ إِنَّ قُرْآنَ الْفَجْرِ كَانَ مَشْهُودًا»',
    source: 'سورة الإسراء: 78',
  },
  dhuhr: {
    title: 'تقبّل الله صلاة الظهر',
    dua: 'استراحة للقلب في منتصف النهار، بارك الله لك في رزقك وعملك.',
    quote: '«إِنَّنِي أَنَا اللَّهُ لَا إِلَٰهَ إِلَّا أَنَا فَاعْبُدْنِي وَأَقِمِ الصَّلَاةَ لِذِكْرِي»',
    source: 'سورة طه: 14',
  },
  asr: {
    title: 'تقبّل الله صلاة العصر',
    dua: 'حافظت على الصلاة الوسطى؛ ثبّتك الله وزادك توفيقاً.',
    quote: '«حَافِظُوا عَلَى الصَّلَوَاتِ وَالصَّلَاةِ الْوُسْطَىٰ وَقُومُوا لِلَّهِ قَانِتِينَ»',
    source: 'سورة البقرة: 238',
  },
  maghrib: {
    title: 'تقبّل الله صلاة المغرب',
    dua: 'ختمت نهارك بطاعة الله؛ أضاء الله ليلتك بالطمأنينة.',
    quote: '«فَسُبْحَانَ اللَّهِ حِينَ تُمْسُونَ وَحِينَ تُصْبِحُونَ»',
    source: 'سورة الروم: 17',
  },
  isha: {
    title: 'تقبّل الله صلاة العشاء',
    dua: 'خير ختام ليومك، كتب الله لك الأجر والثواب.',
    quote: '«وَأَقِمِ الصَّلَاةَ طَرَفَيِ النَّهَارِ وَزُلَفًا مِّنَ اللَّيْلِ ۚ إِنَّ الْحَسَنَاتِ يُذْهِبْنَ السَّيِّئَاتِ ۚ ذَٰلِكَ ذِكْرَىٰ لِلذَّاكِرِينَ»',
    source: 'سورة هود: 114',
  },
};

function getStreakHonorTitle(streakDays: number): string {
  if (streakDays >= 30) return 'شهر كامل من الثبات والمواظبة';
  if (streakDays >= 14) return 'قلب معلّق بالصلاة';
  if (streakDays >= 7) return 'أسبوع كامل عامر بالصلاة';
  if (streakDays >= 3) return 'ثبات ومواظبة طيبة على الصلاة';
  return 'أتممت الصلوات الخمس كاملةً';
}

function getRemainingText(completedCount: number): string {
  const remaining = Math.max(0, 5 - completedCount);
  if (remaining === 0) return 'أتممت الصلوات الخمس اليوم بحمد الله';
  if (remaining === 1) return 'تبقّت لك صلاة واحدة لإتمام يومك كاملاً';
  if (remaining === 2) return 'تبقّت لك صلاتان لإتمام يومك كاملاً';
  return `تبقّت لك ${remaining} صلوات لإتمام يومك كاملاً`;
}

/** Crisp flat 2D geometric Islamic seal (zero 3D bloat, lightweight on weak devices) */
const FlatPrayerSeal: React.FC<{ isFullDay: boolean; streakDays: number }> = ({
  isFullDay,
  streakDays,
}) => {
  if (isFullDay) {
    // Special 5-of-5 Full-Day Octagonal Rub el Hizb Seal with 5 perimeter stars
    const fiveStarAngles = [-90, -18, 54, 126, 198];
    return (
      <div className="relative w-24 h-24 flex items-center justify-center">
        <svg
          viewBox="0 0 112 112"
          className="w-24 h-24 text-[#805600] dark:text-[#F4B858]"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="56"
            cy="56"
            r="50"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.25"
            strokeDasharray="3 4"
          />
          {/* Octagonal flat Rub el Hizb */}
          <rect
            x="24"
            y="24"
            width="64"
            height="64"
            rx="8"
            fill="currentColor"
            fillOpacity="0.11"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <rect
            x="24"
            y="24"
            width="64"
            height="64"
            rx="8"
            transform="rotate(45 56 56)"
            fill="currentColor"
            fillOpacity="0.11"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <circle
            cx="56"
            cy="56"
            r="24"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {/* 5 illuminated dots representing the 5 daily obligatory prayers */}
          {fiveStarAngles.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const cx = 56 + 48 * Math.cos(rad);
            const cy = 56 + 48 * Math.sin(rad);
            return (
              <circle
                key={deg}
                cx={cx}
                cy={cy}
                r="3.2"
                fill="currentColor"
              />
            );
          })}
          {streakDays >= 7 ? (
            <path
              d="M44 62 L47 48 L52 54 L56 44 L60 54 L65 48 L68 62 Z M45 65 H67"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="currentColor"
              fillOpacity="0.22"
            />
          ) : (
            <path
              d="M46 56.5 L53 63.5 L67 49.5"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </div>
    );
  }

  // Clean flat 2D single-prayer seal
  return (
    <div className="relative w-16 h-16 flex items-center justify-center">
      <svg
        viewBox="0 0 72 72"
        className="w-16 h-16 text-[#175B36] dark:text-[#3BC493]"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="36"
          cy="36"
          r="32"
          fill="currentColor"
          fillOpacity="0.10"
          stroke="currentColor"
          strokeOpacity="0.42"
          strokeWidth="1.5"
        />
        <circle
          cx="36"
          cy="36"
          r="25"
          stroke="currentColor"
          strokeOpacity="0.24"
          strokeWidth="1"
          strokeDasharray="2.5 3.5"
        />
        <path
          d="M26 36.5 L33 43.5 L47 29.5"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

export const PrayerRewardModal: React.FC<PrayerRewardModalProps> = ({
  reward,
  completedPrayers,
  onOpenAchievements,
  onClose,
}) => {
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!reward || shareOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reward, shareOpen, onClose]);

  if (!reward || typeof document === 'undefined') return null;

  const isFullDay = reward.type === 'full-day';
  const blessing = reward.prayerId
    ? PRAYER_BLESSINGS[reward.prayerId]
    : {
        title: 'تقبّل الله صلاتك',
        dua: 'الصلاة نور للقلب وطمأنينة للروح.',
        quote: '«يَا أَيُّهَا الَّذِينَ آمَنُوا اسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ ۚ إِنَّ اللَّهَ مَعَ الصَّابِرِينَ»',
        source: 'سورة البقرة: 153',
      };

  const honorTitle = getStreakHonorTitle(reward.streakDays);
  const bestStreak = Math.max(reward.bestStreakDays ?? 0, reward.streakDays);
  const newBadges = reward.newlyUnlockedBadges ?? [];

  const sharePayload = isFullDay
    ? {
        kind: 'achievement' as const,
        titleAr: 'إتمام الصلوات الخمس كاملةً',
        mainText:
          'أَرَأَيْتُمْ لَوْ أَنَّ نَهْرًا بِبَابِ أَحَدِكُمْ يَغْتَسِلُ مِنْهُ كُلَّ يَوْمٍ خَمْسَ مَرَّاتٍ، هَلْ يَبْقَىٰ مِنْ دَرَنِهِ شَيْءٌ؟ فَذَٰلِكَ مَثَلُ الصَّلَوَاتِ الْخَمْسِ، يَمْحُو اللَّهُ بِهِنَّ الْخَطَايَا',
        attributionAr:
          reward.streakDays > 0
            ? `سلسلة الالتزام: ${formatStreakDaysAr(reward.streakDays)} · إجمالي الأيام المكتملة: ${reward.totalFullDays}`
            : 'متفق عليه (البخاري ومسلم)',
      }
    : {
        kind: 'achievement' as const,
        titleAr: blessing.title,
        mainText: blessing.quote.replace(/^«|»$/g, ''),
        attributionAr: blessing.source,
      };

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 animate-backdrop-enter"
        role="dialog"
        aria-modal="true"
        aria-label={isFullDay ? 'مكافأة إتمام الصلوات الخمس' : blessing.title}
        onClick={onClose}
      >
        <div
          className="relative w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border-t sm:border border-[#E3D9C8] dark:border-[#2A303E] p-5 sm:p-6 flex flex-col items-center text-center gap-4 animate-reward-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Crisp top accent rule for Special 5-of-5 Celebration */}
          {isFullDay && (
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-[#805600] dark:bg-[#F4B858]"
            />
          )}

          {/* Top close button (min 44px touch target) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              uiSounds.playSoftTap();
              onClose();
            }}
            aria-label="إغلاق"
            className="absolute top-3 end-3 w-11 h-11 rounded-full flex items-center justify-center text-[#6B5D4D] dark:text-[#98A0B0] hover:bg-[#EFE8D8] dark:hover:bg-[#1E2433] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* Flat Geometric Emblem */}
          <div className="pt-2">
            <FlatPrayerSeal isFullDay={isFullDay} streakDays={reward.streakDays} />
          </div>

          {/* Editorial Title & Blessing */}
          <div className="flex flex-col gap-1.5 w-full">
            <span
              className={`text-xs font-semibold tabular-nums ${
                isFullDay
                  ? 'text-[#805600] dark:text-[#F4B858]'
                  : 'text-[#175B36] dark:text-[#3BC493]'
              }`}
            >
              {isFullDay
                ? 'مكافأة اليوم الكامل · 5 من 5 صلوات'
                : `تم تسجيل الصلاة · ${reward.completedCount} من 5 اليوم`}
            </span>
            <h2 className="font-headline text-xl sm:text-2xl font-bold text-[#1A1814] dark:text-[#F5F6FA] text-balance">
              {isFullDay ? honorTitle : blessing.title}
            </h2>
            <p className="font-body text-sm leading-relaxed text-[#5C5040] dark:text-[#A9ABB4]">
              {isFullDay
                ? 'هنيئاً لك بهذا الثبات والمحافظة؛ فقد أتممت الصلوات الخمس اليوم كاملةً.'
                : blessing.dua}
            </p>
          </div>

          {/* Newly Unlocked Honor Callout with Bespoke Medallion */}
          {newBadges.length > 0 && (
            <div className="w-full rounded-2xl bg-[#F4B858]/14 dark:bg-[#F4B858]/12 border border-[#805600]/30 dark:border-[#F4B858]/40 px-3.5 py-2.5 flex items-center gap-3 text-start">
              <BadgeMedallion
                emblem={newBadges[0].emblem}
                unlocked={true}
                sizeClass="w-12 h-12"
              />
              <div className="flex-1 min-w-0">
                <span className="block text-[11px] font-bold text-[#805600] dark:text-[#FFD9A3]">
                  {newBadges.length === 1 ? 'وسام إنجاز جديد' : `${newBadges.length} أوسمة إنجاز جديدة`}
                </span>
                <span className="block font-title text-sm font-bold text-[#1A1814] dark:text-[#F5F6FA] truncate">
                  {newBadges.map((b) => b.titleAr).join(' · ')}
                </span>
              </div>
            </div>
          )}

          {/* Authentic Verse / Hadith Reflection */}
          <div className="w-full rounded-2xl bg-[#F3EDE0] dark:bg-[#191E2A] border border-[#E3D9C8] dark:border-[#2A303E] px-4 py-3.5 flex flex-col gap-1.5">
            <p className="font-body text-[13.5px] leading-[1.85] font-medium text-[#1A1814] dark:text-[#F5F6FA]">
              {isFullDay
                ? '«أَرَأَيْتُمْ لَوْ أَنَّ نَهْرًا بِبَابِ أَحَدِكُمْ يَغْتَسِلُ مِنْهُ كُلَّ يَوْمٍ خَمْسَ مَرَّاتٍ، هَلْ يَبْقَىٰ مِنْ دَرَنِهِ شَيْءٌ؟ قَالُوا: لَا يَبْقَىٰ مِنْ دَرَنِهِ شَيْءٌ. قَالَ: فَذَٰلِكَ مَثَلُ الصَّلَوَاتِ الْخَمْسِ، يَمْحُو اللَّهُ بِهِنَّ الْخَطَايَا»'
                : blessing.quote}
            </p>
            <span className="text-xs font-medium text-[#805600] dark:text-[#F4B858]">
              {isFullDay ? 'متفق عليه (البخاري ومسلم)' : blessing.source}
            </span>
          </div>

          {/* 5-Prayer Daily Journey Strip */}
          <div className="w-full flex flex-col gap-2">
            <div className="grid grid-cols-5 gap-1.5">
              {DAILY_PRAYER_LABELS.map((item) => {
                const done = isFullDay || Boolean(completedPrayers[item.id]);
                const isJustCompleted = !isFullDay && reward.prayerId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col items-center gap-1 rounded-xl py-2 px-1 border transition-colors ${
                      done
                        ? isFullDay
                          ? 'bg-[#805600]/12 dark:bg-[#F4B858]/16 border-[#805600]/35 dark:border-[#F4B858]/45 text-[#805600] dark:text-[#FFD9A3]'
                          : isJustCompleted
                          ? 'bg-[#175B36]/14 dark:bg-[#3BC493]/18 border-[#175B36]/55 dark:border-[#3BC493]/55 text-[#175B36] dark:text-[#3BC493]'
                          : 'bg-[#F3EDE0] dark:bg-[#1B222E] border-[#D8CBB6] dark:border-[#323B4B] text-[#1A1814] dark:text-[#F5F6FA]'
                        : 'bg-transparent border-[#E3D9C8]/80 dark:border-[#252B37] text-[#847665] dark:text-[#70788A]'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center ${
                        done
                          ? isFullDay
                            ? 'bg-[#805600] dark:bg-[#F4B858] text-white dark:text-[#1A1200]'
                            : 'bg-[#175B36] dark:bg-[#3BC493] text-white dark:text-[#082217]'
                          : 'border border-current opacity-40'
                      }`}
                    >
                      {done && <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />}
                    </span>
                    <span className="text-[11px] font-semibold whitespace-nowrap">
                      {item.nameAr}
                    </span>
                  </div>
                );
              })}
            </div>

            {!isFullDay && (
              <div className="flex items-center justify-between text-xs text-[#6B5D4D] dark:text-[#98A0B0] px-0.5 tabular-nums">
                <span>{getRemainingText(reward.completedCount)}</span>
                {reward.streakDays > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#805600] dark:text-[#F4B858]">
                    <LanternStreakIcon className="w-4 h-4" aria-hidden={true} />
                    <span>{formatStreakDaysAr(reward.streakDays)}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Special Full-Day Streak & Milestone Progress Panel */}
          {isFullDay && (
            <div className="w-full rounded-2xl bg-[#F3EDE0] dark:bg-[#191E2A] border border-[#E3D9C8] dark:border-[#2A303E] p-3.5 flex flex-col gap-3">
              {/* 3-Column Unboxed Metrics */}
              <div className="grid grid-cols-3 divide-x divide-x-reverse divide-[#E3D9C8] dark:divide-[#2A303E]">
                <div className="flex flex-col items-center gap-0.5 px-1">
                  <span className="font-display text-xl font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                    {reward.streakDays}
                  </span>
                  <span className="text-[11px] text-[#6B5D4D] dark:text-[#98A0B0]">
                    السلسلة الحالية
                  </span>
                </div>
                <div className="flex flex-col items-center gap-0.5 px-1">
                  <span className="font-display text-xl font-bold text-[#1A1814] dark:text-[#F5F6FA] tabular-nums">
                    {bestStreak}
                  </span>
                  <span className="text-[11px] text-[#6B5D4D] dark:text-[#98A0B0]">
                    أطول سلسلة
                  </span>
                </div>
                <div className="flex flex-col items-center gap-0.5 px-1">
                  <span className="font-display text-xl font-bold text-[#175B36] dark:text-[#3BC493] tabular-nums">
                    {reward.totalFullDays}
                  </span>
                  <span className="text-[11px] text-[#6B5D4D] dark:text-[#98A0B0]">
                    أيام مكتملة
                  </span>
                </div>
              </div>

              {/* Next Streak Milestone Progress Bar */}
              {reward.nextMilestone && reward.nextMilestone.remainingDays > 0 && (
                <div className="border-t border-[#E3D9C8] dark:border-[#2A303E] pt-2.5 flex flex-col gap-1.5 text-start">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="font-semibold text-[#1A1814] dark:text-[#F5F6FA]">
                      الوسام القادم: {reward.nextMilestone.titleAr}
                    </span>
                    <span className="text-[#805600] dark:text-[#F4B858] font-semibold">
                      {reward.streakDays} / {reward.nextMilestone.targetDays}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#E3D9C8] dark:bg-[#262C3A] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#805600] dark:bg-[#F4B858] transition-all duration-300"
                      style={{ width: `${Math.max(8, reward.nextMilestone.progressPct)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="w-full flex flex-col gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                uiSounds.playSoftTap();
                onClose();
              }}
              className="w-full inline-flex items-center justify-center rounded-2xl bg-[#805600] dark:bg-[#F4B858] text-[#FAF7F0] dark:text-[#1E1300] px-6 py-3.5 min-h-[48px] text-sm font-bold transition-opacity hover:opacity-92 active:scale-[0.98]"
            >
              <span>الحمد لله</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  setShareOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F3EDE0] dark:bg-[#191E2A] border border-[#E3D9C8] dark:border-[#2A303E] text-[#1A1814] dark:text-[#F5F6FA] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:opacity-90 active:scale-[0.98]"
              >
                <ShareCardIcon className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
                <span>مشاركة الإنجاز</span>
              </button>

              {onOpenAchievements ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onClose();
                    onOpenAchievements();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F3EDE0] dark:bg-[#191E2A] border border-[#E3D9C8] dark:border-[#2A303E] text-[#1A1814] dark:text-[#F5F6FA] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:opacity-90 active:scale-[0.98]"
                >
                  <RubElHizbAwardIcon className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
                  <span>الأوسمة والسلسلة</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center rounded-xl bg-[#F3EDE0] dark:bg-[#191E2A] border border-[#E3D9C8] dark:border-[#2A303E] text-[#5C5040] dark:text-[#A9ABB4] px-3 py-2.5 min-h-[44px] text-xs font-semibold"
                >
                  <span>إغلاق</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <ShareCardModal
        isOpen={shareOpen}
        data={sharePayload}
        onClose={() => setShareOpen(false)}
      />
    </>,
    document.body
  );
};
