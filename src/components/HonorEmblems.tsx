import React, { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Check, ChevronLeft, Crown, Lock, X } from 'lucide-react';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';

export type HonorRankLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface HonorRankMeta {
  rank: 1 | 2 | 3 | 4 | 5;
  titleAr: string;
  subtitleAr: string;
  requirementAr: string;
  minPrayers: number;
  minStreak: number;
}

export const HONOR_RANKS: HonorRankMeta[] = [
  {
    rank: 1,
    titleAr: 'بداية العهد',
    subtitleAr: 'خطوة صادقة نحو المحافظة على الصلوات في أوقاتها',
    requirementAr: 'عند بدء تسجيل صلواتك اليومية',
    minPrayers: 0,
    minStreak: 0,
  },
  {
    rank: 2,
    titleAr: 'المواظب',
    subtitleAr: 'تثبيت أوقات الصلاة وحضور القلب في اليوم والليلة',
    requirementAr: '10 صلوات مسجلة أو 3 أيام متواصلة',
    minPrayers: 10,
    minStreak: 3,
  },
  {
    rank: 3,
    titleAr: 'الحافظ على وقتها',
    subtitleAr: 'انضباط مستمر يظهر أثره في سكينة يومك',
    requirementAr: '35 صلاة مسجلة أو 7 أيام متواصلة',
    minPrayers: 35,
    minStreak: 7,
  },
  {
    rank: 4,
    titleAr: 'من أهل الفجر والذكر',
    subtitleAr: 'ثبات راسخ يجمع بين الصلوات والأذكار اليومية',
    requirementAr: '100 صلاة مسجلة أو 14 يوماً متواصلاً',
    minPrayers: 100,
    minStreak: 14,
  },
  {
    rank: 5,
    titleAr: 'إمام المحراب',
    subtitleAr: 'أعلى مراتب الثبات والشرف في إقامة الصلاة',
    requirementAr: '250 صلاة مسجلة أو 30 يوماً متواصلاً',
    minPrayers: 250,
    minStreak: 30,
  },
];

export interface HonorStatus {
  currentRank: HonorRankMeta;
  nextRank: HonorRankMeta | null;
  totalPrayers: number;
  todayCount: number;
  streakDays: number;
  honorMeterPercent: number;
  progressToNextPercent: number;
  remainingToNextPrayers: number;
}

export function computeHonorStatus(
  completedByDate: Record<string, Record<string, boolean>>,
  todayDateKey: string,
  streakDays: number
): HonorStatus {
  const obligatory = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  let totalPrayers = 0;
  for (const dayMap of Object.values(completedByDate)) {
    if (!dayMap) continue;
    for (const id of obligatory) {
      if (dayMap[id]) totalPrayers++;
    }
  }

  const todayMap = completedByDate[todayDateKey] ?? {};
  const todayCount = obligatory.filter((id) => Boolean(todayMap[id])).length;

  let currentRank = HONOR_RANKS[0];
  for (const rank of HONOR_RANKS) {
    if (totalPrayers >= rank.minPrayers || streakDays >= rank.minStreak) {
      currentRank = rank;
    }
  }

  const nextRank =
    currentRank.rank < 5
      ? HONOR_RANKS.find((r) => r.rank === currentRank.rank + 1) ?? null
      : null;

  let progressToNextPercent = 100;
  let remainingToNextPrayers = 0;

  if (nextRank) {
    const prayerSpan = Math.max(1, nextRank.minPrayers - currentRank.minPrayers);
    const prayerPct = Math.max(0, ((totalPrayers - currentRank.minPrayers) / prayerSpan) * 100);
    const streakSpan = Math.max(1, nextRank.minStreak - currentRank.minStreak);
    const streakPct = Math.max(0, ((streakDays - currentRank.minStreak) / streakSpan) * 100);
    progressToNextPercent = Math.min(99, Math.max(0, Math.round(Math.max(prayerPct, streakPct))));
    remainingToNextPrayers = Math.max(1, nextRank.minPrayers - totalPrayers);
  }

  // 0..19% = violet shadow drop zone; 20..100% = Rank 1..5 in equal 20% bands so every single prayer moves the thumb clearly
  const honorMeterPercent = nextRank
    ? Math.min(
        99,
        Math.max(20, Math.round(20 + (currentRank.rank - 1) * 20 + (progressToNextPercent / 100) * 20))
      )
    : 100;

  return {
    currentRank,
    nextRank,
    totalPrayers,
    todayCount,
    streakDays,
    honorMeterPercent,
    progressToNextPercent,
    remainingToNextPrayers,
  };
}

interface HonorEmblemIconProps {
  rank: HonorRankLevel;
  locked?: boolean;
  sizeClass?: string;
}

/**
 * Clean, sharp, high-contrast sculpted gradient vector medallions:
 * rank 0 = moody amethyst-violet shadow crest;
 * ranks 1..5 = pewter -> bronze -> satin gold -> dawn platinum-gold -> royal gold crest.
 */
export const HonorEmblemIcon: React.FC<HonorEmblemIconProps> = React.memo(
  ({ rank, locked = false, sizeClass = 'w-11 h-11' }) => {
    const uniqueSuffix = useId().replace(/:/g, '');
    const uid = `emblem-${rank}-${locked ? 'lk' : 'op'}-${uniqueSuffix}`;

    const palette = useMemo(() => {
      if (locked) {
        return {
          bgTop: '#242935',
          bgBot: '#141720',
          rim: '#4A5162',
          accentTop: '#7E869A',
          accentBot: '#565D6F',
          glow: 'rgba(0,0,0,0)',
        };
      }
      switch (rank) {
        case 0:
          return {
            bgTop: '#361B66',
            bgBot: '#180B2E',
            rim: '#A86BFF',
            accentTop: '#E4C2FF',
            accentBot: '#8B46FF',
            glow: 'rgba(139,70,255,0.34)',
          };
        case 1:
          return {
            bgTop: '#293244',
            bgBot: '#131823',
            rim: '#BCC6D8',
            accentTop: '#F4F7FC',
            accentBot: '#9AA7BD',
            glow: 'rgba(188,198,216,0.22)',
          };
        case 2:
          return {
            bgTop: '#35261A',
            bgBot: '#19120C',
            rim: '#DF9D57',
            accentTop: '#FFE0B5',
            accentBot: '#CC7E32',
            glow: 'rgba(223,157,87,0.26)',
          };
        case 3:
          return {
            bgTop: '#382B11',
            bgBot: '#1A1308',
            rim: '#F4B858',
            accentTop: '#FFF0C9',
            accentBot: '#DF9724',
            glow: 'rgba(244,184,88,0.32)',
          };
        case 4:
          return {
            bgTop: '#2E2A1E',
            bgBot: '#16140F',
            rim: '#FFE09E',
            accentTop: '#FFFFFF',
            accentBot: '#F2B249',
            glow: 'rgba(255,224,158,0.34)',
          };
        case 5:
        default:
          return {
            bgTop: '#473109',
            bgBot: '#1D1405',
            rim: '#FFD46B',
            accentTop: '#FFF7DB',
            accentBot: '#E6A128',
            glow: 'rgba(255,212,107,0.42)',
          };
      }
    }, [rank, locked]);

    return (
      <div
        className={`relative ${sizeClass} shrink-0 flex items-center justify-center`}
        style={
          !locked
            ? { filter: `drop-shadow(0 4px 10px ${palette.glow})` }
            : undefined
        }
      >
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-bg`} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={palette.bgTop} />
              <stop offset="100%" stopColor={palette.bgBot} />
            </linearGradient>
            <linearGradient id={`${uid}-ac`} x1="18" y1="14" x2="46" y2="50" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={palette.accentTop} />
              <stop offset="100%" stopColor={palette.accentBot} />
            </linearGradient>
          </defs>

          {/* Outer Medallion Disc */}
          <circle
            cx="32"
            cy="32"
            r="28"
            fill={`url(#${uid}-bg)`}
            stroke={palette.rim}
            strokeOpacity={locked ? '0.45' : '0.85'}
            strokeWidth="2.2"
          />

          {/* Subtle Inner Bevel Highlight */}
          <circle
            cx="32"
            cy="32"
            r="23.5"
            stroke={palette.accentTop}
            strokeOpacity={locked ? '0.12' : '0.24'}
            strokeWidth="1"
          />

          {/* Rank 0: Sleek Amethyst-Violet Eclipsed Warning Emblem */}
          {rank === 0 && (
            <g>
              <path
                d="M21 24 C23.5 19.5 26 18 29 19.5 C30.5 21 31.3 22 32 22 C32.7 22 33.5 21 35 19.5 C38 18 40.5 19.5 43 24 L45.5 34 C45.5 41.5 39.5 46.5 32 47.5 C24.5 46.5 18.5 41.5 18.5 34 Z"
                fill={`url(#${uid}-ac)`}
                fillOpacity="0.92"
              />
              <path d="M24 31 L29.5 33.5 L24.5 35 Z" fill="#180B2E" />
              <path d="M40 31 L34.5 33.5 L39.5 35 Z" fill="#180B2E" />
              <path
                d="M26.5 41 Q32 37.5 37.5 41"
                stroke="#180B2E"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Rank 1: Luminous Pewter Crescent & Star */}
          {rank === 1 && (
            <g>
              <path
                d="M36 17.5 C27.2 17.5 20 24.7 20 33.5 C20 42.3 27.2 49.5 36 49.5 C39.7 49.5 43.2 48.2 46 46 C40.8 46.8 35.8 43.4 34.3 38.2 C32.8 33 35.2 27.4 39.9 24.6 C41.6 23.6 43.7 23.1 45.6 23.3 C43 19.7 39.7 17.5 36 17.5 Z"
                fill={`url(#${uid}-ac)`}
              />
              <polygon
                points="42.5,25.5 43.8,28.8 47.2,29.1 44.6,31.3 45.4,34.7 42.5,32.9 39.6,34.7 40.4,31.3 37.8,29.1 41.2,28.8"
                fill={`url(#${uid}-ac)`}
              />
            </g>
          )}

          {/* Rank 2: Sculpted Moroccan Rub-el-Hizb 8-Point Star */}
          {rank === 2 && (
            <g>
              <rect
                x="21.5"
                y="21.5"
                width="21"
                height="21"
                rx="2.5"
                stroke={`url(#${uid}-ac)`}
                strokeWidth="3"
                fill={palette.accentTop}
                fillOpacity="0.14"
              />
              <rect
                x="21.5"
                y="21.5"
                width="21"
                height="21"
                rx="2.5"
                transform="rotate(45 32 32)"
                stroke={`url(#${uid}-ac)`}
                strokeWidth="3"
                fill={palette.accentTop}
                fillOpacity="0.14"
              />
              <circle cx="32" cy="32" r="4.2" fill={`url(#${uid}-ac)`} />
            </g>
          )}

          {/* Rank 3: Radiant Golden Mihrab Arch & Lantern Flame */}
          {rank === 3 && (
            <g>
              <path
                d="M21 45 V29 C21 21.8 26 17 32 14.5 C38 17 43 21.8 43 29 V45"
                stroke={`url(#${uid}-ac)`}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M32 23.5 C34.8 27 36.5 30 36.5 33 C36.5 36 34.5 38.5 32 38.5 C29.5 38.5 27.5 36 27.5 33 C27.5 30 29.2 27 32 23.5 Z"
                fill={`url(#${uid}-ac)`}
              />
              <line x1="20" y1="45" x2="44" y2="45" stroke={`url(#${uid}-ac)`} strokeWidth="2.4" strokeLinecap="round" />
            </g>
          )}

          {/* Rank 4: Dawn Wings & Minaret Spire Crest */}
          {rank === 4 && (
            <g>
              <path d="M16 33 L24 27 V38 L16 33 Z" fill={`url(#${uid}-ac)`} fillOpacity="0.55" />
              <path d="M48 33 L40 27 V38 L48 33 Z" fill={`url(#${uid}-ac)`} fillOpacity="0.55" />
              <path
                d="M32 15 L36.5 24 V44 H27.5 V24 L32 15 Z"
                fill={`url(#${uid}-ac)`}
              />
              <circle cx="32" cy="29" r="2.2" fill={palette.bgBot} />
            </g>
          )}

          {/* Rank 5: Imperial Crown Dome & Laurel Crest */}
          {rank === 5 && (
            <g>
              <path
                d="M17.5 24 L24.5 29.5 L32 17 L39.5 29.5 L46.5 24 L43 40.5 H21 L17.5 24 Z"
                fill={`url(#${uid}-ac)`}
                stroke={palette.accentTop}
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <rect x="21.5" y="43.5" width="21" height="3.2" rx="1.6" fill={`url(#${uid}-ac)`} />
              <circle cx="32" cy="30" r="2.4" fill={palette.bgBot} />
            </g>
          )}
        </svg>

        {locked && (
          <span className="absolute -bottom-0.5 -end-0.5 w-4 h-4 rounded-full bg-[#1C202B] border border-[#4A5162] flex items-center justify-center">
            <Lock className="w-2.5 h-2.5 text-[#C8CEDB]" aria-hidden="true" />
          </span>
        )}
      </div>
    );
  }
);

HonorEmblemIcon.displayName = 'HonorEmblemIcon';

// ---------------------------------------------------------------------------
// Live Floating HUD Emblem Pop-up + Live Meter Strip Reaction Bus
// ---------------------------------------------------------------------------

export interface HonorHudEvent {
  id: number;
  tone: 'honor' | 'rank-up' | 'shadow';
  rank: HonorRankLevel;
  titleAr: string;
  subtitleAr: string;
  meterPercent?: number;
}

type HonorHudListener = (event: HonorHudEvent) => void;
const hudListeners = new Set<HonorHudListener>();
let hudSeq = 1;

export function emitHonorHud(payload: Omit<HonorHudEvent, 'id'>): void {
  const evt: HonorHudEvent = { ...payload, id: hudSeq++ };
  hudListeners.forEach((listener) => listener(evt));
}

export const HonorHudOverlay: React.FC = () => {
  const [activeEvent, setActiveEvent] = useState<HonorHudEvent | null>(null);

  useEffect(() => {
    let hideTimer: number | null = null;
    const onEvent: HonorHudListener = (evt) => {
      if (hideTimer) window.clearTimeout(hideTimer);
      setActiveEvent(evt);
      hideTimer = window.setTimeout(() => {
        setActiveEvent((curr) => (curr?.id === evt.id ? null : curr));
      }, 2700);
    };
    hudListeners.add(onEvent);
    return () => {
      hudListeners.delete(onEvent);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, []);

  if (!activeEvent || typeof document === 'undefined') return null;

  const isShadow = activeEvent.tone === 'shadow';
  const isRankUp = activeEvent.tone === 'rank-up';

  return createPortal(
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-14 sm:top-20 inset-x-0 z-[130] flex justify-center px-4"
    >
      <div
        key={activeEvent.id}
        className={`animate-honor-hud flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.32)] backdrop-blur-md max-w-[340px] w-auto ${
          isShadow
            ? 'bg-[#1A1228]/95 border-[#9D6BFF]/60 text-[#F2EAFF]'
            : isRankUp
            ? 'bg-[#1D170B]/95 border-[#F4B858]/85 text-[#FFF5DD]'
            : 'bg-[#F9F9FF]/95 dark:bg-[#161923]/95 border-[#D4C4B1] dark:border-[#2E3440] text-[#191C23] dark:text-[#F5F6FA]'
        }`}
      >
        <div className="relative shrink-0">
          <HonorEmblemIcon
            rank={isShadow ? 0 : activeEvent.rank}
            sizeClass="w-11 h-11"
          />
          <span
            className={`absolute -bottom-0.5 -end-0.5 w-[18px] h-[18px] rounded-full flex items-center justify-center border border-black/25 shadow-sm ${
              isShadow
                ? 'bg-[#8E56FF] text-white'
                : 'bg-[#F4B858] text-[#281800]'
            }`}
          >
            {isShadow ? (
              <ArrowDown className="w-2.5 h-2.5 stroke-[2.75]" aria-hidden="true" />
            ) : (
              <ArrowUp className="w-2.5 h-2.5 stroke-[2.75]" aria-hidden="true" />
            )}
          </span>
        </div>

        <div className="flex flex-col gap-0.5 min-w-0 text-start">
          <span
            className={`font-title text-[13px] font-bold leading-tight truncate ${
              isShadow
                ? 'text-[#D4B8FF]'
                : isRankUp
                ? 'text-[#FFD9A3]'
                : 'text-[#805600] dark:text-[#FFD9A3]'
            }`}
          >
            {activeEvent.titleAr}
          </span>
          <span
            className={`text-[11px] leading-snug truncate ${
              isShadow || isRankUp
                ? 'text-[#D2D6E2]'
                : 'text-[#504537] dark:text-[#A9ABB4]'
            }`}
          >
            {activeEvent.subtitleAr}
          </span>

          {typeof activeEvent.meterPercent === 'number' && (
            <div dir="ltr" className="mt-1 h-1.5 w-32 rounded-full overflow-hidden bg-black/15 dark:bg-black/50">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  isShadow
                    ? 'bg-[#9D6BFF]'
                    : 'bg-gradient-to-r from-[#8E56FF] via-[#F4B858] to-[#FFE8B6]'
                }`}
                style={{ width: `${activeEvent.meterPercent}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

// ---------------------------------------------------------------------------
// Home Screen Seamless Dual-Theme Honor Meter Card + Showcase Sheet
// ---------------------------------------------------------------------------

interface HonorMeterStripProps {
  completedByDate: Record<string, Record<string, boolean>>;
  todayDateKey: string;
  streakDays: number;
}

const STORAGE_CROWN_FINISH_KEY = 'salat_honor_crown_finish_v1';

function loadCrownFinishPreference(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_CROWN_FINISH_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

export const HonorMeterStrip: React.FC<HonorMeterStripProps> = React.memo(
  ({ completedByDate, todayDateKey, streakDays }) => {
    const [modalOpen, setModalOpen] = useState(false);
    const [crownFinishEnabled, setCrownFinishEnabled] = useState<boolean>(loadCrownFinishPreference);
    const [transientPulse, setTransientPulse] = useState<{
      tone: 'honor' | 'rank-up' | 'shadow';
      overridePercent?: number;
      rank?: HonorRankLevel;
      label: string;
    } | null>(null);

    useEffect(() => {
      let clearTimer: number | null = null;
      const onHudEvent: HonorHudListener = (evt) => {
        if (clearTimer) window.clearTimeout(clearTimer);
        setTransientPulse({
          tone: evt.tone,
          overridePercent: evt.meterPercent,
          rank: evt.rank,
          label: evt.tone === 'shadow' ? 'تراجع' : evt.tone === 'rank-up' ? 'وسام جديد!' : '+ثبات',
        });
        clearTimer = window.setTimeout(() => {
          setTransientPulse(null);
        }, 2500);
      };
      hudListeners.add(onHudEvent);
      return () => {
        hudListeners.delete(onHudEvent);
        if (clearTimer) window.clearTimeout(clearTimer);
      };
    }, []);

    const honor = useMemo(
      () => computeHonorStatus(completedByDate, todayDateKey, streakDays),
      [completedByDate, todayDateKey, streakDays]
    );
    const activeRank = transientPulse?.rank ?? honor.currentRank.rank;
    const isMaxHonor = activeRank === 5;
    const showRoyalGold = isMaxHonor && crownFinishEnabled;
    const displayedMeterPercent =
      transientPulse?.overridePercent ?? honor.honorMeterPercent;

    const handleToggleCrownFinish = () => {
      const next = !crownFinishEnabled;
      setCrownFinishEnabled(next);
      try {
        localStorage.setItem(STORAGE_CROWN_FINISH_KEY, String(next));
      } catch {
        // Ignore storage error
      }
      triggerHaptic('tap');
      uiSounds.playSoftTap();
    };

    return (
      <>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            uiSounds.playSoftTap();
            setModalOpen(true);
          }}
          className={`w-full rounded-2xl border p-4 flex flex-col gap-3 text-start transition-[transform,border-color,background-color,box-shadow] duration-200 active:scale-[0.985] ${
            transientPulse?.tone === 'shadow'
              ? 'bg-[#1D1430]/90 dark:bg-[#1B122C] border-[#9D6BFF]/75 shadow-[0_8px_24px_rgba(142,86,255,0.2)]'
              : showRoyalGold || transientPulse?.tone === 'rank-up'
              ? 'bg-gradient-to-br from-[#FFF9EB] via-[#F2F3FD] to-[#FFF4D6] dark:from-[#231B0E] dark:via-[#191C23] dark:to-[#1F180D] border-[#F4B858]/85 shadow-[0_8px_24px_rgba(244,184,88,0.18)]'
              : transientPulse?.tone === 'honor'
              ? 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#F4B858]/70 shadow-[0_6px_18px_rgba(244,184,88,0.12)]'
              : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/85 dark:border-[#2A2E37] hover:border-[#F4B858]/60'
          }`}
        >
          {/* Header Row: Crisp Vector Crest + Title + Prayer Count */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`transition-transform duration-200 ${transientPulse ? 'scale-110' : ''}`}>
                <HonorEmblemIcon
                  rank={transientPulse?.tone === 'shadow' ? 0 : activeRank}
                  sizeClass="w-11 h-11"
                />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[11px] font-medium text-[#805600] dark:text-[#F4B858] tabular-nums">
                  ميزان الثبات · المرتبة {activeRank} من 5
                </span>
                <span className="font-title text-[15px] font-bold text-[#191C23] dark:text-[#F5F6FA] truncate">
                  {transientPulse?.tone === 'shadow'
                    ? 'تراجع مؤقت في الثبات'
                    : HONOR_RANKS.find((r) => r.rank === activeRank)?.titleAr ??
                      honor.currentRank.titleAr}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 text-xs tabular-nums">
              {transientPulse ? (
                <span
                  className={`font-bold px-2 py-0.5 rounded-lg ${
                    transientPulse.tone === 'shadow'
                      ? 'bg-[#8E56FF]/25 text-[#D8C0FF]'
                      : 'bg-[#F4B858]/22 text-[#805600] dark:text-[#FFD9A3]'
                  }`}
                >
                  {transientPulse.label}
                </span>
              ) : (
                <span className="text-[#504537] dark:text-[#A9ABB4]">
                  {honor.totalPrayers} صلاة
                </span>
              )}
              <ChevronLeft className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
            </div>
          </div>

          {/* Clean Graduated Honor Bar (Left 0..19% = Violet Warning Zone, 20..100% = Ranks 1..5 Gold) */}
          <div className="flex flex-col gap-1.5">
            <div dir="ltr" className="flex items-center gap-2.5">
              <HonorEmblemIcon rank={0} sizeClass="w-5 h-5" />

              <div className="relative flex-1 h-2.5 rounded-full bg-[#E3E5F0] dark:bg-[#10131A]">
                {/* Neutral boundary marker at 20% separating Shadow Zone from Rank 1 */}
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-[20%] w-[1.5px] bg-[#504537]/25 dark:bg-white/15 z-10"
                />
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                    transientPulse?.tone === 'shadow'
                      ? 'bg-gradient-to-r from-[#8E56FF] to-[#B794FF]'
                      : 'bg-gradient-to-r from-[#8E56FF] via-[#A9B0BE] to-[#F4B858]'
                  }`}
                  style={{ width: `${displayedMeterPercent}%` }}
                />
                {/* Crisp Illuminated Thumb Ring */}
                <span
                  aria-hidden="true"
                  className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#F9F9FF] dark:bg-[#191C23] border-[2.5px] shadow-sm transition-[left,transform,border-color] duration-300 ease-out z-20 ${
                    transientPulse?.tone === 'shadow'
                      ? 'border-[#9D6BFF] scale-125'
                      : transientPulse
                      ? 'border-[#F4B858] scale-125'
                      : 'border-[#F4B858]'
                  }`}
                  style={{ left: `${displayedMeterPercent}%` }}
                />
              </div>

              <HonorEmblemIcon rank={5} sizeClass="w-5 h-5" />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#504537] dark:text-[#A9ABB4] tabular-nums">
              <span>
                {honor.nextRank
                  ? `التالي: ${honor.nextRank.titleAr} (متبقي ${honor.remainingToNextPrayers} ${
                      honor.remainingToNextPrayers === 1
                        ? 'صلاة'
                        : honor.remainingToNextPrayers <= 10
                        ? 'صلوات'
                        : 'صلاة'
                    })`
                  : 'بلغت قمة الثبات'}
              </span>
              <span className="text-[#805600] dark:text-[#FFD9A3]">عرض الأوسمة</span>
            </div>
          </div>
        </button>

        {modalOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-enter"
              role="dialog"
              aria-modal="true"
              aria-label="أوسمة الثبات والشرف"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setModalOpen(false);
                }
              }}
            >
              <div className="w-full sm:max-w-lg max-h-[88dvh] rounded-t-3xl sm:rounded-3xl bg-[#F9F9FF] dark:bg-[#10131A] text-[#191C23] dark:text-[#F5F6FA] border border-[#D4C4B1]/80 dark:border-[#2A2E37] shadow-2xl flex flex-col overflow-hidden animate-sheet-enter">
                <div className="px-5 py-4 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <HonorEmblemIcon rank={honor.currentRank.rank} sizeClass="w-11 h-11" />
                    <div className="flex flex-col">
                      <h2 className="font-title text-base font-bold">
                        أوسمة الثبات على الصلاة
                      </h2>
                      <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                        {honor.totalPrayers} صلاة مسجلة · {honor.streakDays} أيام مواظبة
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    aria-label="إغلاق"
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-[#504537] dark:text-[#A9ABB4] hover:bg-[#ECEDF8] dark:hover:bg-[#272A31]"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
                  <p className="text-xs leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
                    يظهر وسامك أعلى الشاشة كلما أتممت صلاةً أو ذكراً ليرتقي ميزانك نحو المرتبة
                    التالية، بينما يظهر الوسام البنفسجي عند إلغاء صلاة مسجلة لتشجيعك على الاستدراك.
                  </p>

                  {/* What Happens When Completing Honor (Rank 5 Reward & Status) */}
                  <div
                    className={`rounded-2xl border p-4 flex flex-col gap-2.5 ${
                      isMaxHonor
                        ? 'bg-[#F4B858]/16 border-[#F4B858]'
                        : 'bg-[#F2F3FD] dark:bg-[#161922] border-[#D4C4B1]/80 dark:border-[#2A2E37]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Crown className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
                        <h3 className="font-title text-sm font-bold">
                          {isMaxHonor
                            ? 'أتممت الشرف وفتحت مرتبة إمام المحراب'
                            : 'ماذا يحدث عند إكمال الشرف؟'}
                        </h3>
                      </div>
                      <span className="text-[11px] font-semibold text-[#805600] dark:text-[#FFD9A3] tabular-nums">
                        {isMaxHonor ? 'مكتمل 100%' : 'عند المرتبة 5'}
                      </span>
                    </div>

                    <ul className="text-xs leading-relaxed text-[#504537] dark:text-[#A9ABB4] flex flex-col gap-1">
                      <li>• فتح وسام التاج الذهبي (إمام المحراب) وإطلاق نغمة التتويج الخاصة.</li>
                      <li>• تفعيل الإطار الذهبي المضيء لبطاقة الثبات في الشاشة الرئيسية.</li>
                      <li>• توثيق سلسلتك الذهبية بلا حد أقصى بعد القمة: {honor.streakDays} يوم.</li>
                    </ul>

                    {isMaxHonor && (
                      <div className="pt-1 flex items-center justify-between gap-3 border-t border-[#F4B858]/30">
                        <span className="text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                          الإطار الذهبي في الشاشة الرئيسية
                        </span>
                        <button
                          type="button"
                          onClick={handleToggleCrownFinish}
                          role="switch"
                          aria-checked={crownFinishEnabled}
                          className={`rounded-xl px-3.5 py-1.5 min-h-[36px] text-xs font-semibold transition-colors ${
                            crownFinishEnabled
                              ? 'bg-[#F4B858] text-[#281800]'
                              : 'bg-[#E6E8F2] dark:bg-[#272A31] text-[#504537] dark:text-[#A9ABB4]'
                          }`}
                        >
                          {crownFinishEnabled ? 'مفعّل' : 'متوقف'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Low-Honor Violet Shadow Emblem */}
                  <div className="rounded-2xl border border-[#8E56FF]/35 bg-[#8E56FF]/8 dark:bg-[#1B132B] p-3.5 flex items-center gap-3.5">
                    <HonorEmblemIcon rank={0} sizeClass="w-12 h-12" />
                    <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-sm font-bold text-[#5E28C8] dark:text-[#D9C2FF]">
                          وسام التراجع والغفلة
                        </span>
                        <span className="text-[11px] font-medium text-[#7C44EC] dark:text-[#B794FF]">
                          تنبيه فوري
                        </span>
                      </div>
                      <p className="text-xs text-[#504537] dark:text-[#C6BED8]">
                        يظهر أعلى الشاشة إذا ألغيت صلاةً مسجلة لتشجيعك على الاستدراك.
                      </p>
                    </div>
                  </div>

                  {HONOR_RANKS.map((rank) => {
                    const isUnlocked = rank.rank <= honor.currentRank.rank;
                    const isCurrent = rank.rank === honor.currentRank.rank;

                    return (
                      <div
                        key={rank.rank}
                        className={`rounded-2xl border p-3.5 flex items-center gap-3.5 ${
                          isCurrent
                            ? 'bg-[#F4B858]/14 border-[#F4B858]'
                            : isUnlocked
                            ? 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/75 dark:border-[#2A2E37]'
                            : 'bg-[#ECEDF8]/55 dark:bg-[#141720] border-[#D4C4B1]/45 dark:border-[#222632] opacity-75'
                        }`}
                      >
                        <HonorEmblemIcon
                          rank={rank.rank}
                          locked={!isUnlocked}
                          sizeClass="w-12 h-12"
                        />
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-title text-sm font-bold">
                              {rank.rank}. {rank.titleAr}
                            </span>
                            {isCurrent ? (
                              <span className="text-[11px] font-bold text-[#805600] dark:text-[#F4B858]">
                                مرتبتك الحالية
                              </span>
                            ) : isUnlocked ? (
                              <Check className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                            ) : null}
                          </div>
                          <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                            {rank.subtitleAr}
                          </p>
                          <span className="text-[11px] text-[#805600] dark:text-[#FFD9A3] tabular-nums">
                            {rank.requirementAr}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }
);

HonorMeterStrip.displayName = 'HonorMeterStrip';
