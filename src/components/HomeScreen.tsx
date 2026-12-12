import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, X } from 'lucide-react';
import {
  AsrAfternoonIcon,
  CrescentMoonIcon,
  FajrDawnIcon,
  HadithScrollIcon,
  KaabaQiblaIcon,
  LanternStreakIcon,
  MaghribSunsetIcon,
  MihrabPinIcon,
  MinaretBellIcon,
  PrayerLockIcon,
  RubElHizbAwardIcon,
  ShareCardIcon,
  SunRadiantIcon,
  SunriseGlowIcon,
} from './SalatIcons';
import { BadgeMedallion } from './BadgeEmblems';
import { CityLocation } from '../data/cities';
import { HadithItem } from '../data/hadiths';
import {
  CelestialPeriod,
  DailyPrayerSchedule,
  formatCountdown,
  getCurrentMosqueImage,
  PrayerId,
} from '../utils/prayerService';
import {
  getArabicCardinalDirection,
  useInlineQiblaCompass,
} from '../utils/qiblaCompass';
import { getSunnahFastingStatus } from '../utils/sunnahFasting';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import {
  AchievementsSummary,
  formatStreakDaysAr,
} from '../utils/achievementsEngine';
import { PWAAndAlertsCard } from './PWAInstallBanner';
import { ShareCardModal } from './ShareCardModal';

const CELESTIAL_STARS = [
  { cx: 36, cy: 34, r: 1.3 },
  { cx: 88, cy: 22, r: 1.0 },
  { cx: 142, cy: 40, r: 1.4 },
  { cx: 204, cy: 19, r: 1.1 },
  { cx: 266, cy: 36, r: 1.5 },
  { cx: 318, cy: 24, r: 1.0 },
  { cx: 62, cy: 76, r: 1.1 },
  { cx: 294, cy: 72, r: 1.2 },
  { cx: 340, cy: 58, r: 0.9 },
];

function getCelestialSkyClasses(period: CelestialPeriod): {
  tint: string;
  aura: string;
  showStars: boolean;
} {
  switch (period) {
    case 'dawn':
      return {
        tint: 'from-[#18203B]/60 via-[#4B2C44]/32 to-[#10131A]/90',
        aura: 'bg-[radial-gradient(circle_at_50%_42%,rgba(244,184,88,0.18),transparent_68%)]',
        showStars: true,
      };
    case 'noon':
      return {
        tint: 'from-[#0C2642]/45 via-[#183049]/22 to-[#10131A]/86',
        aura: 'bg-[radial-gradient(circle_at_50%_38%,rgba(255,217,163,0.15),transparent_68%)]',
        showStars: false,
      };
    case 'afternoon':
      return {
        tint: 'from-[#2A2012]/44 via-[#4C3216]/26 to-[#10131A]/88',
        aura: 'bg-[radial-gradient(circle_at_50%_44%,rgba(244,184,88,0.18),transparent_68%)]',
        showStars: false,
      };
    case 'sunset':
      return {
        tint: 'from-[#231428]/54 via-[#6A2E1E]/36 to-[#10131A]/90',
        aura: 'bg-[radial-gradient(circle_at_50%_48%,rgba(244,158,88,0.20),transparent_68%)]',
        showStars: false,
      };
    case 'night':
    default:
      return {
        tint: 'from-[#060B18]/66 via-[#0E172C]/38 to-[#10131A]/92',
        aura: 'bg-[radial-gradient(circle_at_50%_44%,rgba(244,184,88,0.13),transparent_68%)]',
        showStars: true,
      };
  }
}

function getPrayerPeriodIcon(prayerId: PrayerId, isNext: boolean): React.ReactNode {
  const cls = `w-[17px] h-[17px] shrink-0 ${
    isNext ? 'text-[#F4B858] dark:text-[#805600]' : 'text-[#805600]/80 dark:text-[#D5B77E]/85'
  }`;
  switch (prayerId) {
    case 'fajr':
      return <FajrDawnIcon className={cls} aria-hidden={true} />;
    case 'sunrise':
      return <SunriseGlowIcon className={cls} aria-hidden={true} />;
    case 'dhuhr':
      return <SunRadiantIcon className={cls} aria-hidden={true} />;
    case 'asr':
      return <AsrAfternoonIcon className={cls} aria-hidden={true} />;
    case 'maghrib':
      return <MaghribSunsetIcon className={cls} aria-hidden={true} />;
    case 'isha':
    default:
      return <CrescentMoonIcon className={cls} aria-hidden={true} />;
  }
}

export interface RepeatReminderBanner {
  key: string;
  dateKey: string;
  prayerId: PrayerId;
  prayerNameAr: string;
  time24h: string;
}

interface HomeScreenProps {
  city: CityLocation;
  now: Date;
  schedule: DailyPrayerSchedule;
  completedPrayers: Record<string, boolean>;
  completedByDate: Record<string, Record<string, boolean>>;
  streakDays: number;
  achievementsSummary: AchievementsSummary;
  currentHadith: HadithItem;
  theme: 'dark' | 'light';
  sunnahFastingEnabled: boolean;
  activeRepeatPrayer: RepeatReminderBanner | null;
  onConfirmRepeatPrayer: (prayerId: PrayerId, dateKey: string) => void;
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
  onOpenHadith: () => void;
  onOpenFullDayReward: () => void;
  onOpenAchievements: () => void;
  onTogglePrayerCompleted: (prayerId: PrayerId) => void;
  onSecretTrigger?: () => void;
}

const LiveCountdown: React.FC<{ targetTimeMs: number; fallback: string }> = React.memo(
  ({ targetTimeMs, fallback }) => {
    const [text, setText] = useState<string>(() =>
      formatCountdown(Math.max(0, Math.floor((targetTimeMs - Date.now()) / 1000)))
    );

    useEffect(() => {
      const update = () => {
        if (document.hidden) return;
        setText(formatCountdown(Math.max(0, Math.floor((targetTimeMs - Date.now()) / 1000))));
      };
      const onVisibility = () => {
        if (!document.hidden) update();
      };
      update();
      const id = window.setInterval(update, 1000);
      document.addEventListener('visibilitychange', onVisibility);
      return () => {
        window.clearInterval(id);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }, [targetTimeMs]);

    return (
      <h1 className="font-display text-[44px] leading-[52px] tracking-[-0.5px] font-bold text-[#F5F6FA] tabular-nums [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
        {text || fallback}
      </h1>
    );
  }
);

LiveCountdown.displayName = 'LiveCountdown';

export const HomeScreen: React.FC<HomeScreenProps> = React.memo(({
  city,
  now,
  schedule,
  completedPrayers,
  completedByDate,
  streakDays,
  achievementsSummary,
  currentHadith,
  theme,
  sunnahFastingEnabled,
  activeRepeatPrayer,
  onConfirmRepeatPrayer,
  onToggleTheme,
  onOpenCityPicker,
  onOpenHadith,
  onOpenFullDayReward,
  onOpenAchievements,
  onTogglePrayerCompleted,
  onSecretTrigger,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [ripplePrayerId, setRipplePrayerId] = useState<PrayerId | null>(null);
  const [lockedShakeId, setLockedShakeId] = useState<PrayerId | null>(null);
  const [rowFeedback, setRowFeedback] = useState<{ kind: 'locked' | 'done'; text: string } | null>(null);
  const rippleTimerRef = useRef<number | null>(null);
  const lockTimerRef = useRef<number | null>(null);
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current);
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    };
  }, []);

  const handleSecretTap = () => {
    if (!onSecretTrigger) return;
    tapCountRef.current += 1;
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onSecretTrigger();
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 1500);
  };

  const heroImage = getCurrentMosqueImage(schedule, now);
  const celestialSky = getCelestialSkyClasses(schedule.celestialPeriod);
  const qibla = useInlineQiblaCompass({
    cityLatitude: city.latitude,
    cityLongitude: city.longitude,
  });

  useEffect(() => {
    setHeroImgFailed(false);
  }, [heroImage.src]);

  const obligatoryPrayers = schedule.prayers.filter((p) => p.isObligatory);
  const completedCount = obligatoryPrayers.filter((p) => completedPrayers[p.id]).length;
  const isFullDayCompleted = completedCount === 5;

  const fastingStatus = sunnahFastingEnabled
    ? getSunnahFastingStatus(
        now,
        city.timeZone,
        schedule.todayHijriDay,
        schedule.tomorrowHijriDay
      )
    : null;

  const showRepeatPrompt =
    activeRepeatPrayer !== null &&
    !(
      activeRepeatPrayer.dateKey === schedule.localDateKey &&
      Boolean(completedPrayers[activeRepeatPrayer.prayerId])
    );

  const handlePrayerCheckClick = (
    prayerId: PrayerId,
    prayerNameAr: string,
    formatted12h: string,
    currentlyDone: boolean,
    isFutureLocked: boolean
  ) => {
    if (currentlyDone) {
      triggerHaptic('tap');
      uiSounds.playSoftTap();
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      setRowFeedback({
        kind: 'done',
        text: `تم تسجيل صلاة ${prayerNameAr} بحمد الله · لا يمكن إلغاء صلاة مكتملة`,
      });
      lockTimerRef.current = window.setTimeout(() => {
        setRowFeedback(null);
      }, 2400);
      return;
    }

    if (isFutureLocked) {
      triggerHaptic('tap');
      uiSounds.playLockedTap();
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      setLockedShakeId(prayerId);
      setRowFeedback({
        kind: 'locked',
        text: `لم يحن وقت صلاة ${prayerNameAr} بعد · موعدها ${formatted12h}`,
      });
      lockTimerRef.current = window.setTimeout(() => {
        setLockedShakeId(null);
        setRowFeedback(null);
      }, 2600);
      return;
    }

    if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current);
    setRipplePrayerId(prayerId);
    rippleTimerRef.current = window.setTimeout(() => {
      setRipplePrayerId(null);
    }, 450);
    onTogglePrayerCompleted(prayerId);
  };

  return (
    <div className="w-full max-w-6xl mx-auto lg:px-6 lg:py-8 pb-28">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-8 items-start">
        {/* Hero Column: Dynamic Mosque Photo + Celestial Sky + Arc Ring + Countdown */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <section
            aria-label="العد التنازلي للصلاة القادمة"
            className="relative w-full overflow-hidden bg-[#10131A] rounded-b-3xl lg:rounded-3xl lg:border lg:border-[#D4C4B1]/40 dark:lg:border-[#2A2E37] pb-7 mb-4 lg:mb-0 shadow-md dark:shadow-none"
          >
            <div className="absolute inset-0">
              {!heroImgFailed ? (
                <img
                  src={heroImage.src}
                  alt={heroImage.alt}
                  decoding="async"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
              )}
              <div
                className={`absolute inset-0 bg-gradient-to-b ${celestialSky.tint}`}
              />
              <div className={`absolute inset-0 pointer-events-none ${celestialSky.aura}`} />

              {celestialSky.showStars && (
                <svg
                  viewBox="0 0 360 150"
                  preserveAspectRatio="xMidYMin slice"
                  className="absolute inset-x-0 top-0 w-full h-36 pointer-events-none opacity-80"
                  aria-hidden="true"
                >
                  {CELESTIAL_STARS.map((star, idx) => (
                    <circle
                      key={idx}
                      cx={star.cx}
                      cy={star.cy}
                      r={star.r}
                      fill="#FFE5B8"
                    />
                  ))}
                </svg>
              )}
            </div>

            <div className="relative z-10 flex flex-col items-center px-5 pt-5 gap-4">
              {/* Top utility row: City location button + Theme toggle */}
              <div className="w-full flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onOpenCityPicker();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] px-3.5 py-2 min-h-[44px] text-xs font-medium transition-[transform,background-color,border-color] duration-150 active:scale-[0.95] hover:bg-[#10131A]/90 hover:border-[#F4B858]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
                >
                  <MihrabPinIcon className="w-[18px] h-[18px] text-[#F4B858] shrink-0" aria-hidden={true} />
                  <span className="whitespace-nowrap">{city.nameAr}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onToggleTheme();
                  }}
                  aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
                  className="inline-flex items-center justify-center rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] min-w-[44px] min-h-[44px] transition-[transform,background-color,border-color] duration-150 active:scale-[0.95] hover:bg-[#10131A]/90 hover:border-[#F4B858]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
                >
                  {theme === 'dark' ? (
                    <SunRadiantIcon className="w-[18px] h-[18px] text-[#FFD9A3]" aria-hidden={true} />
                  ) : (
                    <CrescentMoonIcon className="w-[18px] h-[18px] text-[#FFD9A3]" aria-hidden={true} />
                  )}
                </button>
              </div>

              {/* Next Prayer Countdown */}
              <div className="flex flex-col items-center text-center gap-1.5 pt-2 pb-2 w-full">
                <div
                  key={schedule.nextPrayer.id}
                  className="flex flex-col items-center gap-1.5 animate-tab-enter"
                >
                  <span className="font-title text-lg font-semibold text-[#F5F6FA] [text-shadow:0_2px_8px_rgba(0,0,0,0.8)]">
                    {schedule.nextPrayer.nameAr}
                  </span>
                  <LiveCountdown
                    targetTimeMs={schedule.nextPrayer.time.getTime()}
                    fallback={schedule.countdownFormatted}
                  />
                </div>
                <span
                  onClick={handleSecretTap}
                  className="text-xs font-medium text-[#D6D8E0] [text-shadow:0_1px_6px_rgba(0,0,0,0.8)] select-none"
                >
                  الوقت المتبقي للأذان
                </span>

                {/* Unboxed quiet metadata line + Interactive Inline Qibla Trigger */}
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs text-[#D6D8E0] [text-shadow:0_1px_6px_rgba(0,0,0,0.8)]">
                  <span>{schedule.hijriDateAr}</span>
                  <span aria-hidden="true">·</span>
                  <span>{schedule.gregorianDateAr}</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      if (qibla.active) {
                        qibla.stopCompass();
                      } else {
                        void qibla.startCompass();
                      }
                    }}
                    aria-pressed={qibla.active}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 min-h-[36px] border transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.95] tabular-nums ${
                      qibla.active
                        ? qibla.isAligned
                          ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-100'
                          : 'bg-[#F4B858]/25 border-[#F4B858]/70 text-[#FFD9A3]'
                        : 'bg-[#10131A]/75 border-white/20 text-[#F5F6FA] hover:border-[#F4B858]/70'
                    }`}
                  >
                    <KaabaQiblaIcon className="w-[17px] h-[17px] text-[#F4B858]" aria-hidden={true} />
                    <span>القبلة {qibla.qiblaDeg.toFixed(1)}°</span>
                  </button>
                </div>

                {/* Live Inline Ultra-Accurate Qibla Compass directly inside the Countdown card */}
                {(qibla.active || qibla.permissionError) && (
                  <div
                    role="region"
                    aria-label="بوصلة القبلة المباشرة"
                    className={`mt-3 w-full max-w-xs rounded-2xl bg-[#10131A]/[0.96] border px-3.5 py-2.5 flex items-center gap-3 text-start transition-colors animate-tab-enter ${
                      qibla.isAligned
                        ? 'border-emerald-400/70 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                        : 'border-[#F4B858]/40'
                    }`}
                  >
                      <svg viewBox="0 0 48 48" className="w-12 h-12 shrink-0" aria-hidden="true">
                        <circle
                          cx="24"
                          cy="24"
                          r="21"
                          fill="#141822"
                          stroke={qibla.isAligned ? '#34D399' : '#F4B858'}
                          strokeOpacity="0.45"
                          strokeWidth="1.5"
                        />
                        {/* Top alignment marker (top edge of phone) */}
                        <polygon points="24,2 21,7 27,7" fill={qibla.isAligned ? '#34D399' : '#A9ABB4'} />
                        {/* Rotating Qibla needle pointing to the Kaaba */}
                        <g
                          style={{
                            transform: `rotate(${Math.round(qibla.deltaDeg ?? 0)}deg)`,
                            transformOrigin: '24px 24px',
                            transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                        >
                          <line
                            x1="24"
                            y1="28"
                            x2="24"
                            y2="12"
                            stroke={qibla.isAligned ? '#34D399' : '#F4B858'}
                            strokeWidth="2.5"
                            strokeLinecap="round"
                          />
                          <polygon
                            points="24,7 19.5,15 28.5,15"
                            fill={qibla.isAligned ? '#34D399' : '#FFD9A3'}
                          />
                          <circle cx="24" cy="24" r="3" fill={qibla.isAligned ? '#34D399' : '#F4B858'} />
                        </g>
                      </svg>

                      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span
                          className={`text-xs font-bold leading-snug ${
                            qibla.isAligned ? 'text-emerald-300' : 'text-[#F5F6FA]'
                          }`}
                        >
                          {qibla.permissionError
                            ? qibla.permissionError
                            : qibla.noSensorDetected
                            ? `باتجاه ${getArabicCardinalDirection(qibla.qiblaDeg)} (${qibla.qiblaDeg.toFixed(1)}°)`
                            : qibla.deltaDeg === null
                            ? 'جارٍ معايرة مستشعر الاتجاه...'
                            : qibla.isAligned
                            ? 'أنت باتجاه القبلة تماماً ✓'
                            : qibla.deltaDeg > 0
                            ? `أدر الهاتف يميناً ${Math.abs(Math.round(qibla.deltaDeg))}°`
                            : `أدر الهاتف يساراً ${Math.abs(Math.round(qibla.deltaDeg))}°`}
                        </span>
                        <span className="text-[11px] text-[#A9ABB4] tabular-nums">
                          {qibla.noSensorDetected
                            ? 'البوصلة الحية تعمل على الهاتف مباشرة'
                            : qibla.sensorAccuracy === 'low'
                            ? 'حرّك الهاتف بشكل رقم 8 لمعايرة عالية الدقة'
                            : `زاوية الكعبة ${qibla.qiblaDeg.toFixed(1)}°${qibla.usingGps ? ' · GPS دقيق' : ''}`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={qibla.stopCompass}
                        aria-label="إغلاق البوصلة"
                        className="inline-flex items-center justify-center rounded-full w-10 h-10 text-[#A9ABB4] hover:text-[#F5F6FA] hover:bg-white/10 shrink-0"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
              </div>
            </div>
          </section>

          {/* Hadith of the Day (Desktop placement) */}
          <section aria-label="حديث اليوم" className="hidden lg:block">
            <HadithCard hadith={currentHadith} onOpenHadith={onOpenHadith} />
          </section>
        </div>

        {/* Schedule Column: Sunnah Fasting Notice + 6 Daily Prayers + Adhkar + Mobile Hadith */}
        <div className="lg:col-span-7 flex flex-col gap-5 px-5 lg:px-0">
          {fastingStatus && (fastingStatus.today.isFasting || fastingStatus.tomorrow.isFasting) && (
            <div
              role="status"
              aria-label="تذكير الصيام المستحب"
              className="rounded-2xl bg-[#F4B858]/12 dark:bg-[#F4B858]/10 border border-[#F4B858]/35 px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#F4B858]/20 text-[#805600] dark:text-[#FFD9A3] shrink-0">
                  <CrescentMoonIcon className="w-[18px] h-[18px]" aria-hidden={true} />
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA] truncate">
                    {fastingStatus.today.isFasting
                      ? `اليوم: ${fastingStatus.today.labelAr}`
                      : `غداً: ${fastingStatus.tomorrow.labelAr}`}
                  </span>
                  <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">
                    {fastingStatus.today.isFasting
                      ? 'سنّة نبوية مباركة · تقبّل الله صيامك'
                      : 'سنّة نبوية · يصلك تذكير السحور قبل الفجر'}
                  </span>
                </div>
              </div>
            </div>
          )}

          <section
            aria-label="مواقيت الصلاة اليومية"
            className="lg:rounded-3xl lg:bg-[#F2F3FD] dark:lg:bg-[#191C23] lg:border lg:border-[#D4C4B1] dark:lg:border-[#2A2E37] lg:p-6"
          >
            {showRepeatPrompt && activeRepeatPrayer && (
              <div
                key={activeRepeatPrayer.key}
                className="mb-3 rounded-2xl bg-[#F4B858]/16 border border-[#F4B858]/45 px-4 py-3 flex items-center justify-between gap-3 animate-tab-enter"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MinaretBellIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#FFD9A3] shrink-0" aria-hidden={true} />
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] truncate">
                      حان وقت صلاة {activeRepeatPrayer.prayerNameAr}
                    </span>
                    <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                      {activeRepeatPrayer.time24h} · يستمر التذكير حتى تأكيد الصلاة
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('success');
                    onConfirmRepeatPrayer(
                      activeRepeatPrayer.prayerId,
                      activeRepeatPrayer.dateKey
                    );
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3.5 py-2 min-h-[40px] text-xs font-bold transition-transform active:scale-95 hover:opacity-90"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                  <span>صلّيت</span>
                </button>
              </div>
            )}

            {/* Refined Daily Progress Header */}
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-[#D4C4B1]/70 dark:border-[#2A2E37]">
              <div className="flex items-center gap-2.5">
                <h2 className="font-title text-base lg:text-lg font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                  مواقيت الصلاة
                </h2>
                {streakDays > 0 && (
                  <span className="text-xs text-[#805600] dark:text-[#F4B858] tabular-nums">
                    ·{' '}
                    {streakDays === 1
                      ? 'يوم واحد مواظبة'
                      : streakDays === 2
                      ? 'يومان مواظبة'
                      : streakDays <= 10
                      ? `${streakDays} أيام مواظبة`
                      : `${streakDays} يوماً مواظبة`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {isFullDayCompleted ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('celebrate');
                      onOpenFullDayReward();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858]/18 border border-[#F4B858]/40 px-2.5 py-1.5 text-xs font-semibold text-[#805600] dark:text-[#FFD9A3] transition-opacity hover:opacity-85"
                  >
                    <RubElHizbAwardIcon className="w-4 h-4" aria-hidden={true} />
                    <span className="tabular-nums">مكتملة 5/5</span>
                  </button>
                ) : (
                  <>
                    <div
                      className="flex items-center gap-1"
                      aria-label={`تم أداء ${completedCount} من 5 صلوات اليوم`}
                    >
                      {obligatoryPrayers.map((p) => {
                        const done = Boolean(completedPrayers[p.id]);
                        return (
                          <span
                            key={p.id}
                            title={p.nameAr}
                            className={`h-1.5 w-4 rounded-full transition-colors duration-200 ${
                              done
                                ? 'bg-[#805600] dark:bg-[#F4B858]'
                                : 'bg-[#D4C4B1]/70 dark:bg-[#2A2E37]'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <span className="text-xs font-medium text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                      {completedCount}/5
                    </span>
                  </>
                )}
              </div>
            </div>

            {rowFeedback && (
              <div
                role="status"
                aria-live="polite"
                className="mb-2.5 rounded-xl bg-[#ECEDF8] dark:bg-[#1D2027] border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2 flex items-center gap-2 text-xs text-[#504537] dark:text-[#D6D8E0] animate-tab-enter"
              >
                {rowFeedback.kind === 'done' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                ) : (
                  <PrayerLockIcon className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden={true} />
                )}
                <span className="tabular-nums">{rowFeedback.text}</span>
              </div>
            )}

            <ul className="contain-card flex flex-col divide-y divide-[#D4C4B1]/60 dark:divide-[#2A2E37]/80">
              {schedule.prayers.map((prayer) => {
                const isNext = prayer.id === schedule.nextPrayer.id;
                const isDone = Boolean(completedPrayers[prayer.id]);
                const isFutureLocked =
                  prayer.isObligatory &&
                  !isDone &&
                  prayer.time.getTime() > now.getTime();
                const hasRipple = ripplePrayerId === prayer.id;
                const isShaking = lockedShakeId === prayer.id;

                return (
                  <li
                    key={prayer.id}
                    className={isNext ? 'my-1.5 border-none' : ''}
                  >
                    <div
                      className={`relative flex items-center justify-between px-4 py-3.5 transition-[background-color,border-color] duration-150 ${
                        isNext
                          ? 'rounded-2xl bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] border border-[#F4B858]/70 shadow-sm'
                          : hasRipple
                          ? 'rounded-xl bg-[#F4B858]/10'
                          : 'rounded-xl'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        {prayer.isObligatory ? (
                          <button
                            type="button"
                            onClick={() =>
                              handlePrayerCheckClick(
                                prayer.id,
                                prayer.nameAr,
                                prayer.formatted12h,
                                isDone,
                                isFutureLocked
                              )
                            }
                            aria-pressed={isDone}
                            aria-label={
                              isDone
                                ? `صلاة ${prayer.nameAr} مكتملة ومؤكدة`
                                : isFutureLocked
                                ? `صلاة ${prayer.nameAr} مغلقة حتى يحين وقتها`
                                : `تسجيل أداء صلاة ${prayer.nameAr}`
                            }
                            className={`relative -m-2 inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
                              isShaking ? 'animate-lock-shake' : ''
                            }`}
                          >
                            <span
                              className={`relative inline-flex items-center justify-center w-[26px] h-[26px] rounded-full border transition-[transform,background-color,border-color,color] duration-150 active:scale-90 ${
                                isDone
                                  ? isNext
                                    ? 'bg-[#F4B858] border-[#F4B858] text-[#281800]'
                                    : 'bg-[#805600]/15 dark:bg-[#F4B858]/20 border-[#805600] dark:border-[#F4B858] text-[#805600] dark:text-[#F4B858]'
                                  : isFutureLocked
                                  ? isNext
                                    ? 'border-[#EFF0FA]/25 dark:border-[#141619]/25 bg-white/10 dark:bg-[#141619]/10 text-[#EFF0FA]/70 dark:text-[#141619]/65'
                                    : 'border-[#D4C4B1] dark:border-[#2A2E37] bg-[#ECEDF8] dark:bg-[#1D2027] text-[#8A7D6B] dark:text-[#6E7280]'
                                  : isNext
                                  ? 'border-[#EFF0FA]/40 dark:border-[#141619]/35 hover:border-[#F4B858]'
                                  : 'border-[#D4C4B1] dark:border-[#343946] hover:border-[#F4B858]/80'
                              }`}
                            >
                              {hasRipple && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F4B858] animate-golden-ripple"
                                />
                              )}
                              {isDone ? (
                                <Check className="w-3.5 h-3.5 stroke-[2.5] animate-check-pop" aria-hidden="true" />
                              ) : isFutureLocked ? (
                                <PrayerLockIcon className="w-3.5 h-3.5" aria-hidden={true} />
                              ) : null}
                            </span>
                          </button>
                        ) : (
                          <span className="w-7 h-6 shrink-0" aria-hidden="true" />
                        )}

                        <span
                          className={`font-title text-base font-semibold transition-opacity ${
                            isNext
                              ? 'text-[#EFF0FA] dark:text-[#141619]'
                              : isDone
                              ? 'text-[#191C23]/70 dark:text-[#F5F6FA]/70'
                              : isFutureLocked
                              ? 'text-[#191C23]/80 dark:text-[#F5F6FA]/75'
                              : 'text-[#191C23] dark:text-[#F5F6FA]'
                          }`}
                        >
                          {prayer.nameAr}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isNext && (
                          <span className="rounded-full bg-[#F4B858]/20 dark:bg-[#805600]/12 px-2 py-0.5 text-[10px] font-bold text-[#FFD9A3] dark:text-[#805600]">
                            التالية
                          </span>
                        )}
                        {getPrayerPeriodIcon(prayer.id, isNext)}
                        <span
                          className={`text-[15px] tabular-nums ${
                            isNext
                              ? 'font-title font-semibold text-[#EFF0FA] dark:text-[#141619]'
                              : isDone
                              ? 'font-body font-normal text-[#504537]/65 dark:text-[#A9ABB4]/65'
                              : 'font-body font-normal text-[#504537] dark:text-[#A9ABB4]'
                          }`}
                        >
                          {prayer.formatted12h}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Prayer Commitment Streak & Achievements Summary Card */}
          <section aria-label="سلسلة الالتزام بالصلاة والإنجازات">
            <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#161A24] border border-[#E3D9C8] dark:border-[#2A303E] p-4 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[#805600]/12 dark:bg-[#F4B858]/16 border border-[#805600]/25 dark:border-[#F4B858]/35 flex items-center justify-center text-[#805600] dark:text-[#F4B858] shrink-0">
                    <LanternStreakIcon className="w-6 h-6" aria-hidden={true} />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-title text-sm font-bold text-[#1A1814] dark:text-[#F5F6FA] truncate">
                        سلسلة الالتزام: {formatStreakDaysAr(achievementsSummary.streak.currentStreakDays)}
                      </h3>
                    </div>
                    <span className="text-[11px] text-[#6B5D4D] dark:text-[#98A0B0] tabular-nums truncate">
                      {achievementsSummary.streak.rankTitleAr} · أطول سلسلة{' '}
                      {formatStreakDaysAr(achievementsSummary.streak.bestStreakDays)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onOpenAchievements();
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#F3EDE0] dark:bg-[#1E2433] border border-[#E3D9C8] dark:border-[#2F3647] px-3 py-2 min-h-[40px] text-xs font-semibold text-[#805600] dark:text-[#F4B858] hover:opacity-90 active:scale-[0.97] tabular-nums"
                >
                  <RubElHizbAwardIcon className="w-4 h-4" aria-hidden={true} />
                  <span>
                    الأوسمة {achievementsSummary.unlockedCount}/{achievementsSummary.totalCount}
                  </span>
                </button>
              </div>

              {/* Earned Mini Ornamental Medallions Strip */}
              {achievementsSummary.unlockedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onOpenAchievements();
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-xl bg-[#F3EDE0]/75 dark:bg-[#121620] border border-[#E3D9C8]/80 dark:border-[#252B38] px-3 py-2 text-start hover:opacity-95"
                >
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    {achievementsSummary.badges
                      .filter((b) => b.unlocked)
                      .slice(0, 5)
                      .map((badge) => (
                        <BadgeMedallion
                          key={badge.id}
                          emblem={badge.emblem}
                          unlocked={true}
                          sizeClass="w-8 h-8"
                        />
                      ))}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#805600] dark:text-[#F4B858] shrink-0">
                    <span>عرض الكل</span>
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
              )}

              {/* Compact 7-Day Visual Commitment Strip */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  onOpenAchievements();
                }}
                aria-label="عرض تفاصيل سلسلة الالتزام والأوسمة"
                className="w-full grid grid-cols-7 gap-1.5 text-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858]"
              >
                {achievementsSummary.streak.last7Days.map((day) => (
                  <div
                    key={day.dateKey}
                    className={`flex flex-col items-center gap-1 rounded-xl py-2 px-0.5 border ${
                      day.isToday
                        ? 'bg-[#F3EDE0] dark:bg-[#1D2332] border-[#805600]/45 dark:border-[#F4B858]/50'
                        : day.isComplete
                        ? 'bg-[#175B36]/10 dark:bg-[#3BC493]/12 border-[#175B36]/25 dark:border-[#3BC493]/30'
                        : 'bg-[#F3EDE0]/45 dark:bg-[#121620] border-[#E3D9C8]/70 dark:border-[#252B38]'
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
                      <span className="w-5 h-5 rounded-full bg-[#175B36] dark:bg-[#3BC493] text-white dark:text-[#082217] flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-[#FAF7F0] dark:bg-[#191E2A] border border-[#DCD1BE] dark:border-[#2D3445] flex items-center justify-center text-[10px] font-bold text-[#6B5D4D] dark:text-[#98A0B0] tabular-nums">
                        {day.completedCount}
                      </span>
                    )}
                  </div>
                ))}
              </button>
            </div>
          </section>

          {/* Hadith of the Day (Mobile placement matching Stitch Screen 1) */}
          <section aria-label="حديث اليوم" className="lg:hidden">
            <HadithCard hadith={currentHadith} onOpenHadith={onOpenHadith} />
          </section>

          {/* Adhan Notifications & Offline App Install */}
          <section aria-label="الإشعارات وتثبيت التطبيق">
            <PWAAndAlertsCard cityNameAr={city.nameAr} />
          </section>
        </div>
      </div>
    </div>
  );
});

HomeScreen.displayName = 'HomeScreen';

interface HadithCardProps {
  hadith: HadithItem;
  onOpenHadith: () => void;
}

const HadithCard: React.FC<HadithCardProps> = React.memo(({ hadith, onOpenHadith }) => {
  const [shareOpen, setShareOpen] = useState(false);

  return (
    <>
      <div className="relative rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] transition-[transform,background-color,border-color] duration-200 hover:-translate-y-0.5 hover:bg-[#ECEDF8] dark:hover:bg-[#1D2027]">
        <button
          type="button"
          onClick={onOpenHadith}
          className="w-full text-start p-4 sm:p-5 flex flex-col gap-2 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858]"
        >
          <div className="w-full flex items-center justify-between ps-10 sm:ps-0 pe-10">
            <h3 className="font-title text-base font-semibold text-[#191C23] dark:text-[#F5F6FA] inline-flex items-center gap-2">
              <HadithScrollIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
              <span>حديث اليوم</span>
            </h3>
            <ChevronLeft className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
          </div>
          <p className="font-body text-[13px] leading-[1.75] text-[#504537] dark:text-[#A9ABB4]">
            {hadith.preview}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            uiSounds.playSoftTap();
            setShareOpen(true);
          }}
          aria-label="مشاركة حديث اليوم كبطاقة"
          title="مشاركة بطاقة الحديث"
          className="absolute top-3 end-3 w-9 h-9 rounded-xl bg-[#ECEDF8] dark:bg-[#1D2027] border border-[#D4C4B1] dark:border-[#2A2E37] flex items-center justify-center text-[#805600] dark:text-[#F4B858] hover:border-[#F4B858] active:scale-95 transition-transform"
        >
          <ShareCardIcon className="w-4 h-4" aria-hidden={true} />
        </button>
      </div>

      <ShareCardModal
        isOpen={shareOpen}
        data={{
          kind: 'hadith',
          titleAr: 'حديث اليوم',
          mainText: hadith.fullText,
          attributionAr: `${hadith.narrator} · ${hadith.source}`,
        }}
        onClose={() => setShareOpen(false)}
      />
    </>
  );
});
