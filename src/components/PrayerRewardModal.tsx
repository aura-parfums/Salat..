import React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Check, Sparkles } from 'lucide-react';
import { PrayerId } from '../utils/prayerService';

const PrayerRewardCrest: React.FC<{ isFullDay: boolean; streakDays: number }> = ({
  isFullDay,
  streakDays,
}) => {
  const sizeClass = isFullDay ? 'w-24 h-24' : 'w-16 h-16';
  const showCrown = isFullDay && streakDays >= 7;

  return (
    <div className={`relative ${sizeClass} flex items-center justify-center`}>
      <svg viewBox="0 0 64 64" className="w-full h-full" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="rw-rim" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF7CC" />
            <stop offset="52%" stopColor="#F4B858" />
            <stop offset="100%" stopColor="#B87412" />
          </linearGradient>
          <linearGradient id="rw-face" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B2609" />
            <stop offset="100%" stopColor="#171004" />
          </linearGradient>
          <linearGradient id="rw-gold" x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#F4B858" />
          </linearGradient>
        </defs>

        <circle cx="32" cy="32" r="27" fill="url(#rw-face)" stroke="url(#rw-rim)" strokeWidth="3" />
        <circle cx="32" cy="32" r="22" stroke="#FFF4C2" strokeOpacity="0.32" strokeWidth="1.2" />

        {showCrown ? (
          <g>
            <path
              d="M18 27 L24.5 32 L32 19.5 L39.5 32 L46 27 L42.5 41 H21.5 Z"
              fill="url(#rw-gold)"
              stroke="#FFF7CC"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <rect x="22" y="43.5" width="20" height="3.2" rx="1.6" fill="url(#rw-gold)" />
          </g>
        ) : (
          <g>
            <path
              d="M35.5 17.5 A14.5 14.5 0 1 0 47.5 39 A11.5 11.5 0 0 1 35.5 17.5 Z"
              fill="url(#rw-gold)"
            />
            <polygon
              points="42.5,22 43.8,25.2 47.2,25.5 44.6,27.7 45.4,31 42.5,29.2 39.6,31 40.4,27.7 37.8,25.5 41.2,25.2"
              fill="url(#rw-gold)"
            />
          </g>
        )}
      </svg>
      {isFullDay && (
        <Sparkles
          className="absolute -top-1 -end-1 w-5 h-5 text-[#F4B858]"
          aria-hidden="true"
        />
      )}
    </div>
  );
};

export interface RewardState {
  type: 'single' | 'full-day';
  prayerId?: PrayerId;
  prayerNameAr?: string;
  completedCount: number;
  streakDays: number;
  totalFullDays: number;
}

interface PrayerRewardModalProps {
  reward: RewardState | null;
  completedPrayers: Record<string, boolean>;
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
  return 'أتممت صلوات يومك كاملةً';
}

function getRemainingText(completedCount: number): string {
  const remaining = Math.max(0, 5 - completedCount);
  if (remaining === 0) return 'أتممت الصلوات الخمس اليوم';
  if (remaining === 1) return 'تبقّت لك صلاة واحدة لإتمام يومك';
  if (remaining === 2) return 'تبقّت لك صلاتان لإتمام يومك';
  return `تبقّت لك ${remaining} صلوات لإتمام يومك`;
}

export const PrayerRewardModal: React.FC<PrayerRewardModalProps> = ({
  reward,
  completedPrayers,
  onClose,
}) => {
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

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isFullDay ? 'مكافأة إتمام الصلوات الخمس' : blessing.title}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl bg-[#F9F9FF] dark:bg-[#141821] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 sm:p-7 flex flex-col items-center text-center gap-5 shadow-2xl animate-reward-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Soft warm sanctuary glow at top of the reward card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 inset-x-0 h-48 bg-[radial-gradient(circle_at_50%_40%,rgba(244,184,88,0.24),transparent_72%)] animate-soft-breathe"
        />

        {/* Classic Reward Crest */}
        <motion.div
          initial={{ opacity: 0, scale: 0.72, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 24, delay: 0.05 }}
          className="relative z-10 flex items-center justify-center pt-1"
        >
          <PrayerRewardCrest isFullDay={isFullDay} streakDays={reward.streakDays} />
        </motion.div>

        {/* Titles & Spiritual Blessing */}
        {isFullDay ? (
          <div className="relative z-10 flex flex-col gap-2 w-full">
            <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] tabular-nums">
              أجر اليوم الكامل · 5 من 5 صلوات
            </span>
            <h2 className="font-headline text-2xl font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
              {honorTitle}
            </h2>
            <p className="font-body text-[14px] leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
              هنيئاً لك بهذا الثبات؛ فقد أتممت صلوات يومك الخمس.
            </p>
          </div>
        ) : (
          <div className="relative z-10 flex flex-col gap-1.5 w-full">
            <h2 className="font-headline text-xl font-bold text-[#191C23] dark:text-[#F5F6FA]">
              {blessing.title}
            </h2>
            <p className="font-body text-sm leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
              {blessing.dua}
            </p>
          </div>
        )}

        {/* Authentic Verse / Hadith Reflection Card */}
        <div className="relative z-10 w-full rounded-2xl bg-[#ECEDF8]/80 dark:bg-[#191C23] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-4 py-3.5 flex flex-col gap-1.5">
          <p className="font-body text-[14px] leading-relaxed font-medium text-[#191C23] dark:text-[#F5F6FA]">
            {isFullDay
              ? '«أَرَأَيْتُمْ لَوْ أَنَّ نَهْرًا بِبَابِ أَحَدِكُمْ يَغْتَسِلُ مِنْهُ كُلَّ يَوْمٍ خَمْسَ مَرَّاتٍ، هَلْ يَبْقَىٰ مِنْ دَرَنِهِ شَيْءٌ؟ قَالُوا: لَا يَبْقَىٰ مِنْ دَرَنِهِ شَيْءٌ. قَالَ: فَذَٰلِكَ مَثَلُ الصَّلَوَاتِ الْخَمْسِ، يَمْحُو اللَّهُ بِهِنَّ الْخَطَايَا»'
              : blessing.quote}
          </p>
          <span className="text-xs text-[#805600] dark:text-[#F4B858]">
            {isFullDay ? 'متفق عليه (البخاري ومسلم)' : blessing.source}
          </span>
        </div>

        {/* 5-Prayer Daily Journey Strip */}
        <div className="relative z-10 w-full flex flex-col gap-2">
          <div className="grid grid-cols-5 gap-1.5">
            {DAILY_PRAYER_LABELS.map((item, idx) => {
              const done = isFullDay || Boolean(completedPrayers[item.id]);
              return (
                <div
                  key={item.id}
                  style={{ '--stagger-index': idx } as React.CSSProperties}
                  className={`animate-stagger-rise flex flex-col items-center gap-1 rounded-xl py-2 px-1 border transition-colors ${
                    done
                      ? 'bg-[#F4B858]/16 border-[#F4B858]/45 text-[#805600] dark:text-[#FFD9A3]'
                      : 'bg-[#ECEDF8]/50 dark:bg-[#10131A]/70 border-[#D4C4B1]/45 dark:border-[#2A2E37] text-[#504537]/70 dark:text-[#A9ABB4]/60'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      done
                        ? 'bg-[#805600] dark:bg-[#F4B858] text-white dark:text-[#281800] animate-check-pop'
                        : 'border border-current opacity-40'
                    }`}
                  >
                    {done && <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />}
                  </span>
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    {item.nameAr}
                  </span>
                </div>
              );
            })}
          </div>

          {!isFullDay && (
            <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
              {getRemainingText(reward.completedCount)}
            </span>
          )}
        </div>

        {/* Streak & Total Full Days Stats on Full-Day Celebration */}
        {isFullDay && (
          <div className="relative z-10 w-full rounded-2xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-4 py-3 grid grid-cols-2 divide-x divide-x-reverse divide-[#D4C4B1]/60 dark:divide-[#2A2E37]">
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-display text-xl font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
                {reward.streakDays}
              </span>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                سلسلة الأيام المتواصلة
              </span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-display text-xl font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                {reward.totalFullDays}
              </span>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                إجمالي الأيام المكتملة
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="relative z-10 w-full inline-flex items-center justify-center rounded-2xl bg-[#F4B858] text-[#281800] px-6 py-3.5 min-h-[48px] text-sm font-semibold transition-opacity hover:opacity-90 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
        >
          <span>الحمد لله</span>
        </button>
      </div>
    </div>,
    document.body
  );
};
