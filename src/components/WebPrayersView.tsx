import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BellRing,
  ChevronLeft,
  Compass,
  Download,
  MapPin,
  Moon,
  Share2,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import { CityLocation } from '../data/cities';
import { HadithItem } from '../data/hadiths';
import {
  DailyPrayerSchedule,
  formatCountdown,
  getCurrentMosqueImage,
  PrayerId,
} from '../utils/prayerService';
import { getArabicCardinalDirection, useInlineQiblaCompass } from '../utils/qiblaCompass';
import { getSunnahFastingStatus } from '../utils/sunnahFasting';
import { ShareCardModal } from './ShareCardModal';

function getPrayerPeriodIcon(prayerId: PrayerId, isNext: boolean): React.ReactNode {
  const cls = `w-4 h-4 shrink-0 ${
    isNext ? 'text-[#F4B858] dark:text-[#805600]' : 'text-[#805600]/70 dark:text-[#A9ABB4]/70'
  }`;
  switch (prayerId) {
    case 'fajr':
      return <Moon className={cls} aria-hidden="true" />;
    case 'sunrise':
      return <Sunrise className={cls} aria-hidden="true" />;
    case 'dhuhr':
    case 'asr':
      return <Sun className={cls} aria-hidden="true" />;
    case 'maghrib':
      return <Sunset className={cls} aria-hidden="true" />;
    case 'isha':
    default:
      return <Moon className={cls} aria-hidden="true" />;
  }
}

const LiveWebCountdown: React.FC<{ targetTimeMs: number; fallback: string }> = React.memo(
  ({ targetTimeMs, fallback }) => {
    const [text, setText] = useState<string>(() =>
      formatCountdown(Math.max(0, Math.floor((targetTimeMs - Date.now()) / 1000)))
    );

    useEffect(() => {
      const update = () => {
        setText(formatCountdown(Math.max(0, Math.floor((targetTimeMs - Date.now()) / 1000))));
      };
      update();
      const id = window.setInterval(update, 1000);
      return () => window.clearInterval(id);
    }, [targetTimeMs]);

    return (
      <span className="font-display text-[42px] sm:text-[48px] leading-none font-bold text-[#F5F6FA] tabular-nums drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
        {text || fallback}
      </span>
    );
  }
);

LiveWebCountdown.displayName = 'LiveWebCountdown';

interface WebPrayersViewProps {
  city: CityLocation;
  now: Date;
  schedule: DailyPrayerSchedule;
  currentHadith: HadithItem;
  onOpenCityPicker: () => void;
  onOpenHadith: () => void;
  onRequestDownloadApp: () => void;
}

export const WebPrayersView: React.FC<WebPrayersViewProps> = ({
  city,
  now,
  schedule,
  currentHadith,
  onOpenCityPicker,
  onOpenHadith,
  onRequestDownloadApp,
}) => {
  const [heroFailed, setHeroFailed] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const heroImage = getCurrentMosqueImage(schedule, now);
  const qibla = useInlineQiblaCompass({
    cityLatitude: city.latitude,
    cityLongitude: city.longitude,
  });

  useEffect(() => {
    setHeroFailed(false);
  }, [heroImage.src]);

  const fastingStatus = getSunnahFastingStatus(
    now,
    city.timeZone,
    schedule.todayHijriDay,
    schedule.tomorrowHijriDay
  );

  return (
    <div className="w-full max-w-6xl mx-auto px-5 sm:px-6 py-8 sm:py-12 pb-24 lg:pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] block mb-1.5">
            الحساب الفلكي والتوقيت اليومي
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#191C23] dark:text-[#F5F6FA]">
            مواقيت الصلاة في {city.nameAr}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#504537] dark:text-[#A9ABB4]">
            {schedule.hijriDateAr} · {schedule.gregorianDateAr}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCityPicker}
          className="self-start sm:self-auto inline-flex items-center gap-2 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858] transition-colors"
        >
          <MapPin className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
          <span>تغيير المدينة ({city.nameAr})</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Hero Countdown & Live Qibla Column */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <section
            aria-label="العد التنازلي للصلاة القادمة"
            className="relative w-full overflow-hidden rounded-3xl bg-[#10131A] border border-[#D4C4B1]/50 dark:border-[#2A2E37] p-6 shadow-[0_14px_34px_rgba(10,14,22,0.12)]"
          >
            {!heroFailed ? (
              <img
                src={heroImage.src}
                alt={heroImage.alt}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setHeroFailed(true)}
                className="absolute inset-0 w-full h-full object-cover brightness-[0.95] contrast-[1.06] animate-celestial-kenburns"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-[#091626]/60 via-[#10131A]/55 to-[#10131A]/92" />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(244,184,88,0.14),transparent_65%)] animate-soft-breathe" />

            <div className="relative z-10 flex flex-col items-center text-center gap-3 py-4">
              <span className="text-xs font-medium text-[#FFD9A3]">الصلاة القادمة</span>
              <h2 className="font-title text-xl font-bold text-[#F5F6FA]">
                {schedule.nextPrayer.nameAr} ·{' '}
                <span className="tabular-nums">{schedule.nextPrayer.formatted12h}</span>
              </h2>
              <LiveWebCountdown
                targetTimeMs={schedule.nextPrayer.time.getTime()}
                fallback={schedule.countdownFormatted}
              />
              <span className="text-xs text-[#D6D8E0]">الوقت المتبقي للأذان</span>

              <div className="mt-2 pt-3 border-t border-white/15 w-full flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (qibla.active) {
                      qibla.stopCompass();
                    } else {
                      void qibla.startCompass();
                    }
                  }}
                  aria-pressed={qibla.active}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 min-h-[40px] border text-xs font-semibold transition-colors tabular-nums ${
                    qibla.active
                      ? qibla.isAligned
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-100'
                        : 'bg-[#F4B858]/25 border-[#F4B858]/70 text-[#FFD9A3]'
                      : 'bg-[#10131A]/75 border-white/20 text-[#F5F6FA] hover:border-[#F4B858]'
                  }`}
                >
                  <Compass className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                  <span>اتجاه القبلة: {qibla.qiblaDeg.toFixed(1)}°</span>
                </button>
              </div>

              <AnimatePresence>
                {(qibla.active || qibla.permissionError) && (
                  <motion.div
                    key="web-qibla-panel"
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-2 w-full rounded-2xl bg-[#10131A]/90 border border-[#F4B858]/40 px-3.5 py-3 flex items-center gap-3 text-start"
                  >
                    <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0" aria-hidden="true">
                      <circle
                        cx="24"
                        cy="24"
                        r="21"
                        fill="#141822"
                        stroke={qibla.isAligned ? '#34D399' : '#F4B858'}
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                      />
                      <polygon points="24,2 21,7 27,7" fill={qibla.isAligned ? '#34D399' : '#A9ABB4'} />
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
                      </g>
                    </svg>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-[#F5F6FA]">
                        {qibla.permissionError
                          ? qibla.permissionError
                          : qibla.noSensorDetected
                          ? `باتجاه ${getArabicCardinalDirection(qibla.qiblaDeg)} (${qibla.qiblaDeg.toFixed(1)}°)`
                          : qibla.deltaDeg === null
                          ? 'جارٍ قراءة البوصلة...'
                          : qibla.isAligned
                          ? 'أنت باتجاه القبلة تماماً'
                          : qibla.deltaDeg > 0
                          ? `أدر الهاتف يميناً ${Math.abs(Math.round(qibla.deltaDeg))}°`
                          : `أدر الهاتف يساراً ${Math.abs(Math.round(qibla.deltaDeg))}°`}
                      </p>
                      <p className="text-[11px] text-[#A9ABB4] tabular-nums">
                        زاوية الكعبة {qibla.qiblaDeg.toFixed(1)}°
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={qibla.stopCompass}
                      aria-label="إغلاق البوصلة"
                      className="w-8 h-8 rounded-full text-[#A9ABB4] hover:text-[#F5F6FA] inline-flex items-center justify-center"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* Hadith Card */}
          <div className="relative rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37]">
            <button
              type="button"
              onClick={onOpenHadith}
              className="w-full text-start p-5 flex flex-col gap-2 rounded-2xl hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027]/70 transition-colors"
            >
              <div className="w-full flex items-center justify-between pe-10">
                <h3 className="font-title text-base font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                  حديث اليوم
                </h3>
                <ChevronLeft className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
              </div>
              <p className="font-body text-[13px] leading-[1.75] text-[#504537] dark:text-[#A9ABB4]">
                {currentHadith.preview}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              aria-label="مشاركة حديث اليوم"
              className="absolute top-3.5 end-3.5 w-9 h-9 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/70 dark:border-[#2A2E37] flex items-center justify-center text-[#805600] dark:text-[#F4B858] hover:border-[#F4B858]"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Full Prayer Timetable Column */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {(fastingStatus.today.isFasting || fastingStatus.tomorrow.isFasting) && (
            <div className="rounded-2xl bg-[#F4B858]/12 border border-[#F4B858]/35 px-4 py-3.5 flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#F4B858]/20 text-[#805600] dark:text-[#FFD9A3] inline-flex items-center justify-center shrink-0">
                <Moon className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                  {fastingStatus.today.isFasting
                    ? `اليوم: ${fastingStatus.today.labelAr}`
                    : `غداً: ${fastingStatus.tomorrow.labelAr}`}
                </p>
                <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                  سنّة نبوية مباركة · يتضمن تطبيق الأندرويد تذكيراً تلقائياً لوقت السحور
                </p>
              </div>
            </div>
          )}

          <section
            aria-label="جدول مواقيت الصلاة"
            className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 sm:p-6"
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37]">
              <h2 className="font-title text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                أوقات الصلوات الست
              </h2>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                {schedule.source === 'habous-api'
                  ? 'التوقيت الرسمي لوزارة الأوقاف'
                  : 'الحساب الفلكي المحلي'}
              </span>
            </div>

            <ul className="flex flex-col divide-y divide-[#D4C4B1]/55 dark:divide-[#2A2E37]/60">
              {schedule.prayers.map((prayer, idx) => {
                const isNext = prayer.id === schedule.nextPrayer.id;
                return (
                  <li
                    key={prayer.id}
                    style={{ '--stagger-index': idx } as React.CSSProperties}
                    className={`animate-stagger-rise ${isNext ? 'my-1.5 border-none' : ''}`}
                  >
                    <div
                      className={`flex items-center justify-between px-4 py-3.5 transition-[transform,background-color] duration-200 ${
                        isNext
                          ? 'rounded-2xl bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] border border-[#F4B858]/70 shadow-[0_8px_24px_rgba(244,184,88,0.14)]'
                          : 'rounded-xl'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {getPrayerPeriodIcon(prayer.id, isNext)}
                        <span className="font-title text-base font-semibold">
                          {prayer.nameAr}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 tabular-nums">
                        {isNext && (
                          <span className="text-[11px] font-bold text-[#FFD9A3] dark:text-[#805600]">
                            الصلاة التالية
                          </span>
                        )}
                        <span className="text-[15px] font-medium">{prayer.formatted12h}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 pt-4 border-t border-[#D4C4B1]/60 dark:border-[#2A2E37] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#504537] dark:text-[#A9ABB4]">
              <span className="tabular-nums">
                الثلث الأخير من الليل يبدأ عند الساعة {schedule.lastThirdNightFormatted}
              </span>
              <span className="tabular-nums">زاوية القبلة: {schedule.qiblaExactDegrees}°</span>
            </div>
          </section>

          {/* Clean Android Alarm Download Strip */}
          <div className="rounded-2xl border border-[#D4C4B1]/85 dark:border-[#2A2E37] bg-[#F2F3FD]/60 dark:bg-[#191C23]/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#F4B858]/18 text-[#805600] dark:text-[#F4B858] inline-flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  هل تريد تنبيهات الأذان وقفل التركيز على هاتفك؟
                </h3>
                <p className="text-xs text-[#504537] dark:text-[#A9ABB4] mt-0.5 leading-relaxed">
                  يعمل الأذان والتذكير الذكي والويدجت تلقائياً على تطبيق الأندرويد حتى دون اتصال بالإنترنت.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRequestDownloadApp}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2.5 min-h-[44px] text-xs font-bold hover:opacity-90 transition-opacity"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>تحميل التطبيق</span>
            </button>
          </div>
        </div>
      </div>

      <ShareCardModal
        isOpen={shareOpen}
        data={{
          kind: 'hadith',
          titleAr: 'حديث اليوم',
          mainText: currentHadith.fullText,
          attributionAr: `${currentHadith.narrator} · ${currentHadith.source}`,
        }}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
};
