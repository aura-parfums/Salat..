import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  ChevronLeft,
  Compass,
  MapPin,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { CityLocation } from '../data/cities';
import { HadithItem } from '../data/hadiths';
import {
  DailyPrayerSchedule,
  getCurrentMosqueImage,
  PrayerId,
} from '../utils/prayerService';
import {
  getArabicCardinalDirection,
  useInlineQiblaCompass,
} from '../utils/qiblaCompass';
import { PWAAndAlertsCard } from './PWAInstallBanner';

interface HomeScreenProps {
  city: CityLocation;
  now: Date;
  schedule: DailyPrayerSchedule;
  completedPrayers: Record<string, boolean>;
  streakDays: number;
  currentHadith: HadithItem;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
  onOpenHadith: () => void;
  onOpenFullDayReward: () => void;
  onTogglePrayerCompleted: (prayerId: PrayerId) => void;
  onSecretTrigger?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  city,
  now,
  schedule,
  completedPrayers,
  streakDays,
  currentHadith,
  theme,
  onToggleTheme,
  onOpenCityPicker,
  onOpenHadith,
  onOpenFullDayReward,
  onTogglePrayerCompleted,
  onSecretTrigger,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const tapCountRef = React.useRef(0);
  const tapTimerRef = React.useRef<number | null>(null);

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

  return (
    <div className="w-full max-w-6xl mx-auto lg:px-6 lg:py-8 pb-28">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-8 items-start">
        {/* Hero Column: Dynamic Mosque Photo + Location + Live Countdown + Hadith (on lg) */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <section
            aria-label="العد التنازلي للصلاة القادمة"
            className="relative w-full overflow-hidden bg-[#10131A] rounded-b-3xl lg:rounded-3xl lg:border lg:border-[#D4C4B1]/40 dark:lg:border-[#2A2E37] pb-7 mb-4 lg:mb-0 shadow-[0_14px_34px_rgba(10,14,22,0.12)] dark:shadow-none"
          >
            <div className="absolute inset-0">
              {!heroImgFailed ? (
                <img
                  src={heroImage.src}
                  alt={heroImage.alt}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover object-center brightness-[1.07] contrast-[1.06] transition-opacity duration-500"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-[#10131A]/30 via-[#10131A]/20 to-[#10131A]/88" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(244,184,88,0.10),transparent_68%)] pointer-events-none" />
            </div>

            <div className="relative z-10 flex flex-col items-center px-5 pt-5 gap-5">
              {/* Top utility row: City location button + Theme toggle */}
              <div className="w-full flex items-center justify-between">
                <button
                  type="button"
                  onClick={onOpenCityPicker}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/55 backdrop-blur-md border border-white/10 text-[#F5F6FA] px-3.5 py-2 min-h-[44px] text-xs font-medium transition-colors duration-150 hover:bg-[#10131A]/80 hover:border-[#F4B858]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
                >
                  <MapPin className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{city.nameAr}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
                  className="inline-flex items-center justify-center rounded-full bg-[#10131A]/55 backdrop-blur-md border border-white/10 text-[#F5F6FA] min-w-[44px] min-h-[44px] transition-colors duration-150 hover:bg-[#10131A]/80 hover:border-[#F4B858]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Next Prayer Countdown */}
              <div className="flex flex-col items-center text-center gap-1.5 pt-2 pb-2">
                <span className="font-title text-lg font-semibold text-[#F5F6FA] drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
                  {schedule.nextPrayer.nameAr}
                </span>
                <h1 className="font-display text-[44px] leading-[52px] tracking-[-0.5px] font-bold text-[#F5F6FA] tabular-nums drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                  {schedule.countdownFormatted}
                </h1>
                <span
                  onClick={handleSecretTap}
                  className="text-xs font-medium text-[#D6D8E0] drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)] select-none"
                >
                  الوقت المتبقي للأذان
                </span>

                {/* Unboxed quiet metadata line + Interactive Inline Qibla Trigger */}
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-[#D6D8E0] drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)]">
                  <span>{schedule.hijriDateAr}</span>
                  <span aria-hidden="true">·</span>
                  <span>{schedule.gregorianDateAr}</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => (qibla.active ? qibla.stopCompass() : void qibla.startCompass())}
                    aria-pressed={qibla.active}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 border transition-colors tabular-nums ${
                      qibla.active
                        ? qibla.isAligned
                          ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-100'
                          : 'bg-[#F4B858]/25 border-[#F4B858]/70 text-[#FFD9A3]'
                        : 'bg-[#10131A]/55 border-white/20 text-[#F5F6FA] hover:border-[#F4B858]/70'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden="true" />
                    <span>القبلة {qibla.qiblaDeg.toFixed(1)}°</span>
                  </button>
                </div>

                {/* Live Inline Ultra-Accurate Qibla Compass directly inside the Countdown card */}
                {(qibla.active || qibla.permissionError) && (
                  <div
                    role="region"
                    aria-label="بوصلة القبلة المباشرة"
                    className={`mt-3 w-full max-w-xs rounded-2xl bg-[#10131A]/85 backdrop-blur-md border px-3.5 py-2.5 flex items-center gap-3 text-start transition-colors ${
                      qibla.isAligned
                        ? 'border-emerald-400/70 shadow-[0_0_20px_rgba(16,185,129,0.22)]'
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
                      <g transform={`rotate(${Math.round(qibla.deltaDeg ?? 0)} 24 24)`}>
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
                      className="inline-flex items-center justify-center rounded-full w-8 h-8 text-[#A9ABB4] hover:text-[#F5F6FA] hover:bg-white/10 shrink-0"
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

        {/* Schedule Column: 6 Daily Prayers + Mobile Hadith */}
        <div className="lg:col-span-7 flex flex-col gap-5 px-5 lg:px-0">
          <section
            aria-label="مواقيت الصلاة اليومية"
            className="lg:rounded-3xl lg:bg-[#F2F3FD] dark:lg:bg-[#191C23] lg:border lg:border-[#D4C4B1] dark:lg:border-[#2A2E37] lg:p-6"
          >
            {/* Refined Daily Progress Header */}
            <div className="flex items-center justify-between mb-2 lg:mb-4 px-1 lg:px-0 lg:pb-3 lg:border-b lg:border-[#D4C4B1]/60 dark:lg:border-[#2A2E37]">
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
                    onClick={onOpenFullDayReward}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858]/18 border border-[#F4B858]/40 px-2.5 py-1.5 text-xs font-semibold text-[#805600] dark:text-[#FFD9A3] transition-opacity hover:opacity-85"
                  >
                    <Award className="w-3.5 h-3.5" aria-hidden="true" />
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

            <ul className="flex flex-col divide-y divide-[#D4C4B1]/60 dark:divide-[#2A2E37]/60">
              {schedule.prayers.map((prayer) => {
                const isNext = prayer.id === schedule.nextPrayer.id;
                const isDone = Boolean(completedPrayers[prayer.id]);

                return (
                  <li key={prayer.id} className={isNext ? 'my-1 border-none' : ''}>
                    <div
                      className={`flex items-center justify-between px-4 py-3.5 transition-all duration-150 ${
                        isNext
                          ? 'rounded-2xl bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] shadow-[0_10px_26px_rgba(16,19,26,0.14)] dark:shadow-[0_10px_26px_rgba(0,0,0,0.28)]'
                          : 'rounded-xl'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {prayer.isObligatory ? (
                          <button
                            type="button"
                            onClick={() => onTogglePrayerCompleted(prayer.id)}
                            aria-pressed={isDone}
                            aria-label={
                              isDone
                                ? `صلاة ${prayer.nameAr} مؤداة`
                                : `تسجيل أداء صلاة ${prayer.nameAr}`
                            }
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-full border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
                              isDone
                                ? isNext
                                  ? 'bg-[#F4B858] border-[#F4B858] text-[#281800]'
                                  : 'bg-[#805600]/15 dark:bg-[#F4B858]/20 border-[#805600] dark:border-[#F4B858] text-[#805600] dark:text-[#F4B858]'
                                : isNext
                                ? 'border-[#EFF0FA]/35 dark:border-[#141619]/30 hover:border-[#F4B858]'
                                : 'border-[#D4C4B1] dark:border-[#2A2E37] hover:border-[#F4B858]/70'
                            }`}
                          >
                            {isDone && <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />}
                          </button>
                        ) : (
                          <span className="w-6 h-6 shrink-0" aria-hidden="true" />
                        )}

                        <span
                          className={`font-title text-base font-semibold transition-opacity ${
                            isNext
                              ? 'text-[#EFF0FA] dark:text-[#141619]'
                              : isDone
                              ? 'text-[#191C23]/70 dark:text-[#F5F6FA]/70'
                              : 'text-[#191C23] dark:text-[#F5F6FA]'
                          }`}
                        >
                          {prayer.nameAr}
                        </span>
                      </div>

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
                  </li>
                );
              })}
            </ul>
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
};

interface HadithCardProps {
  hadith: HadithItem;
  onOpenHadith: () => void;
}

const HadithCard: React.FC<HadithCardProps> = ({ hadith, onOpenHadith }) => (
  <button
    type="button"
    onClick={onOpenHadith}
    className="w-full text-start rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-4 sm:p-5 flex flex-col gap-2 transition-colors duration-150 hover:bg-[#ECEDF8] dark:hover:bg-[#1D2027] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858]"
  >
    <div className="w-full flex items-center justify-between">
      <h3 className="font-title text-base font-semibold text-[#191C23] dark:text-[#F5F6FA]">
        حديث اليوم
      </h3>
      <ChevronLeft className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
    </div>
    <p className="font-body text-[13px] leading-[1.75] text-[#504537] dark:text-[#A9ABB4]">
      {hadith.preview}
    </p>
  </button>
);
