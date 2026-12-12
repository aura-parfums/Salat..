import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AsrAfternoonIcon,
  CrescentMoonIcon,
  FajrDawnIcon,
  HadithScrollIcon,
  KaabaQiblaIcon,
  MaghribSunsetIcon,
  MihrabPinIcon,
  MosqueHomeIcon,
  MushafBookIcon,
  OrnamentalGearIcon,
  PrayerLockIcon,
  ShareCardIcon,
  SoundWaveOnIcon,
  SunRadiantIcon,
  SunriseGlowIcon,
  TasbihBeadsIcon,
  WidgetMosaicIcon,
} from './SalatIcons';
import { CityLocation } from '../data/cities';
import {
  DailyPrayerSchedule,
  formatCountdown,
  getCurrentMosqueImage,
  MOSQUE_IMAGES,
  PrayerId,
} from '../utils/prayerService';
import minaretImg from '../assets/images/adhan_minaret_night_v2_1797088717267.jpg';

export type ShowcaseScreenId = 'home' | 'adhan' | 'lock' | 'quran' | 'adhkar';

interface ShowcaseScreenMeta {
  id: ShowcaseScreenId;
  num: string;
  shortLabelAr: string;
  titleAr: string;
  subtitleAr: string;
  highlightAr: string;
}

const SHOWCASE_SCREENS: ShowcaseScreenMeta[] = [
  {
    id: 'home',
    num: '01',
    shortLabelAr: 'الرئيسية',
    titleAr: 'الشاشة الرئيسية والمواقيت والقبلة',
    subtitleAr:
      'الواجهة الرئيسية كما تظهر على هاتفك: صورة مسجد تتبدل مع أوقات الشمس، العدّ التنازلي المباشر، بوصلة القبلة، وجدول الصلوات مع قفل الصلوات القادمة.',
    highlightAr: 'توقيت دقيق · بوصلة قبلة حيّة · تتبّع الصلوات اليومي',
  },
  {
    id: 'adhan',
    num: '02',
    shortLabelAr: 'الأذان',
    titleAr: 'شاشة الأذان بالمئذنة والموجات الصوتية',
    subtitleAr:
      'عند دخول الوقت تظهر شاشة الأذان الليلية الهادئة مع المئذنة والموجات الذهبية المتفاعلة مع صوت المؤذن.',
    highlightAr: 'أصوات مكة والمدينة والعفاسي · تدرّج صوتي هادئ للفجر',
  },
  {
    id: 'lock',
    num: '03',
    shortLabelAr: 'التركيز',
    titleAr: 'شاشة التذكير وقفل التركيز الاختياري',
    subtitleAr:
      'عند تفعيل وضع التركيز الصارم، تذكّرك هذه الشاشة بوجوب المبادرة للصلاة وتبقى أمامك حتى تصلي وتؤكد أداءها.',
    highlightAr: 'مؤقت صلوات متتالية · بدون تشتيت · خيار التذكير المتكرر متاح',
  },
  {
    id: 'quran',
    num: '04',
    shortLabelAr: 'المصحف',
    titleAr: 'المصحف الشريف وتلاوة الخلفية',
    subtitleAr:
      'صفحات المصحف بالرسم العثماني مع إطارات السور المزخرفة وتكبير الخط والبحث السريع، مع استمرار التلاوة في الخلفية عبر الإشعارات.',
    highlightAr: '٦ قرّاء مشاهير · قراءة بلا إنترنت · يتوقف تلقائياً عند الأذان',
  },
  {
    id: 'adhkar',
    num: '05',
    shortLabelAr: 'المسبحة',
    titleAr: 'الأذكار اليومية والمسبحة الدائرية',
    subtitleAr:
      'أذكار الصباح والمساء وبعد الصلاة يختفي مكتملها تلقائياً لتصفو أمامك، مع مسبحة دائرية مسطحة وويدجت للأندرويد.',
    highlightAr: 'تسبيح ٣٣/٣٣/٣٤ · تسبيح مفتوح · ويدجت للشاشة الرئيسية',
  },
];

const CELESTIAL_STARS = [
  { cx: 36, cy: 34, r: 1.3 },
  { cx: 88, cy: 22, r: 1.0 },
  { cx: 142, cy: 40, r: 1.4 },
  { cx: 204, cy: 19, r: 1.1 },
  { cx: 266, cy: 36, r: 1.5 },
  { cx: 318, cy: 24, r: 1.0 },
  { cx: 62, cy: 76, r: 1.1 },
  { cx: 294, cy: 72, r: 1.2 },
];

// Flat 2D Tasbih ring coordinates matching RealisticTasbih.tsx
const TASBIH_CX = 140;
const TASBIH_CY = 140;
const TASBIH_RADIUS = 114;
const TASBIH_RING_BEADS = Array.from({ length: 33 }, (_, i) => {
  const angleRad = -Math.PI / 2 + (i / 33) * Math.PI * 2;
  const x = TASBIH_CX + Math.cos(angleRad) * TASBIH_RADIUS;
  const y = TASBIH_CY + Math.sin(angleRad) * TASBIH_RADIUS;
  const beadNum = i + 1;
  return {
    beadNum,
    x,
    y,
    isFilled: beadNum <= 15,
    isCurrent: beadNum === 15,
    isDivider: beadNum === 11 || beadNum === 22 || beadNum === 33,
  };
});

function renderPrayerPeriodIcon(prayerId: PrayerId, isNext: boolean) {
  const cls = `w-4 h-4 shrink-0 ${isNext ? 'text-[#805600]' : 'text-[#D5B77E]/80'}`;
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

/** Exact match of BottomNav.tsx */
const PhoneBottomNav: React.FC<{ active: 'home' | 'adhkar' | 'quran' | 'settings' }> = ({
  active,
}) => {
  const items = [
    { id: 'home', label: 'الرئيسية', Icon: MosqueHomeIcon },
    { id: 'adhkar', label: 'الأذكار', Icon: TasbihBeadsIcon },
    { id: 'quran', label: 'القرآن', Icon: MushafBookIcon },
    { id: 'settings', label: 'الإعدادات', Icon: OrnamentalGearIcon },
  ] as const;

  return (
    <div className="absolute bottom-3.5 inset-x-0 z-30 flex justify-center px-3 pointer-events-none">
      <div className="inline-flex items-center gap-1 p-1.5 rounded-full bg-[#10131A]/[0.97] border border-[#2A2E37] shadow-[0_10px_24px_rgba(0,0,0,0.48)]">
        {items.map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <span
              key={id}
              className={`relative inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                isActive ? 'bg-[#F4B858] text-[#281800]' : 'text-[#A9ABB4]'
              }`}
            >
              <Icon className="w-[17px] h-[17px] shrink-0" aria-hidden={true} />
              <span>{label}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
};

export const RealAppHomePreview: React.FC<{
  city: CityLocation;
  now: Date;
  schedule: DailyPrayerSchedule;
  hadithPreview: string;
}> = ({ city, now, schedule, hadithPreview }) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [countdown, setCountdown] = useState(() =>
    formatCountdown(Math.max(0, Math.floor((schedule.nextPrayer.time.getTime() - Date.now()) / 1000)))
  );
  const heroImage = getCurrentMosqueImage(schedule, now);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [heroImage.src]);

  useEffect(() => {
    const update = () => {
      if (document.hidden) return;
      setCountdown(
        formatCountdown(Math.max(0, Math.floor((schedule.nextPrayer.time.getTime() - Date.now()) / 1000)))
      );
    };
    update();
    const id = window.setInterval(update, 1000);
    const onVisibilityChange = () => {
      if (!document.hidden) update();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [schedule.nextPrayer.time]);

  const nowMs = now.getTime();
  const obligatoryPrayers = schedule.prayers.filter((p) => p.isObligatory);

  return (
    <div
      dir="rtl"
      className="relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col overflow-hidden select-none text-start"
    >
      {/* Hero Mosque Card (exact HomeScreen mobile proportions) */}
      <section className="relative w-full overflow-hidden bg-[#10131A] rounded-b-3xl pb-6 mb-3 shrink-0">
        <div className="absolute inset-0">
          {!heroImgFailed ? (
            <img
              src={heroImage.src}
              alt={heroImage.alt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#0C1526]/60 via-[#1B2235]/30 to-[#10131A]/92" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(244,184,88,0.14),transparent_68%)]" />
          <svg
            viewBox="0 0 360 140"
            preserveAspectRatio="xMidYMin slice"
            className="absolute inset-x-0 top-0 w-full h-32 pointer-events-none"
            aria-hidden="true"
          >
            {CELESTIAL_STARS.map((star, idx) => (
              <circle
                key={idx}
                cx={star.cx}
                cy={star.cy}
                r={star.r}
                fill="#FFE5B8"
                opacity="0.78"
              />
            ))}
          </svg>
        </div>

        <div className="relative z-10 flex flex-col items-center px-5 pt-4 gap-3">
          {/* Top utility row */}
          <div className="w-full flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] px-3 py-1.5 text-xs font-medium">
              <MihrabPinIcon className="w-4 h-4 text-[#F4B858]" aria-hidden={true} />
              <span>{city.nameAr}</span>
            </span>
            <span className="inline-flex items-center justify-center rounded-full bg-[#10131A]/75 border border-white/15 w-9 h-9">
              <SunRadiantIcon className="w-4 h-4 text-[#FFD9A3]" aria-hidden={true} />
            </span>
          </div>

          <div className="flex flex-col items-center text-center gap-1 pt-1">
            <span className="font-title text-lg font-semibold text-[#F5F6FA] [text-shadow:0_2px_8px_rgba(0,0,0,0.8)]">
              {schedule.nextPrayer.nameAr}
            </span>
            <span className="font-display text-[42px] leading-[48px] font-bold text-[#F5F6FA] tabular-nums [text-shadow:0_2px_12px_rgba(0,0,0,0.85)]">
              {countdown}
            </span>
            <span className="text-xs font-medium text-[#D6D8E0]">الوقت المتبقي للأذان</span>

            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-[#D6D8E0]">
              <span>{schedule.hijriDateAr}</span>
              <span aria-hidden="true">·</span>
              <span>{schedule.gregorianDateAr}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 bg-[#10131A]/75 border border-white/20 text-[#F5F6FA] tabular-nums">
                <KaabaQiblaIcon className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden={true} />
                <span>القبلة {schedule.qiblaExactDegrees.toFixed(1)}°</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Schedule Section */}
      <div className="px-5 flex flex-col gap-3 flex-1 overflow-hidden">
        <div className="flex items-center justify-between px-1 pb-2 border-b border-[#2A2E37]">
          <div className="flex items-center gap-2">
            <h4 className="font-title text-base font-semibold text-[#F5F6FA]">مواقيت الصلاة</h4>
            <span className="text-xs text-[#F4B858] tabular-nums">· ٥ أيام مواظبة</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              {obligatoryPrayers.map((p) => {
                const isPast = p.time.getTime() < nowMs && p.id !== schedule.nextPrayer.id;
                return (
                  <span
                    key={p.id}
                    className={`h-1.5 w-3.5 rounded-full ${
                      isPast ? 'bg-[#F4B858]' : 'bg-[#2A2E37]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <ul className="flex flex-col divide-y divide-[#2A2E37]/60">
          {schedule.prayers.map((prayer) => {
            const isNext = prayer.id === schedule.nextPrayer.id;
            const isDone = prayer.isObligatory && !isNext && prayer.time.getTime() < nowMs;
            const isFutureLocked = prayer.isObligatory && !isDone && prayer.time.getTime() > nowMs;

            return (
              <li key={prayer.id} className={isNext ? 'my-1 border-none' : ''}>
                <div
                  className={`flex items-center justify-between px-3.5 py-2.5 ${
                    isNext
                      ? 'rounded-2xl bg-[#F2ECE4] text-[#141619] border border-[#F4B858]/70 shadow-sm'
                      : 'rounded-xl'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {prayer.isObligatory ? (
                      <span
                        className={`inline-flex items-center justify-center w-[22px] h-[22px] rounded-full border ${
                          isDone
                            ? 'bg-[#F4B858]/16 border-[#F4B858] text-[#F4B858]'
                            : isFutureLocked
                            ? isNext
                              ? 'border-[#141619]/25 bg-[#141619]/10 text-[#141619]/70'
                              : 'border-[#2A2E37] bg-[#181B22] text-[#A9ABB4]'
                            : 'border-[#141619]/35'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                        ) : isFutureLocked ? (
                          <PrayerLockIcon className="w-3 h-3" aria-hidden={true} />
                        ) : null}
                      </span>
                    ) : (
                      <span className="w-[22px]" />
                    )}

                    <span
                      className={`font-title text-[15px] font-semibold ${
                        isNext
                          ? 'text-[#141619]'
                          : isDone
                          ? 'text-[#F5F6FA]/70'
                          : 'text-[#F5F6FA]'
                      }`}
                    >
                      {prayer.nameAr}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {isNext && (
                      <span className="rounded-full bg-[#805600]/16 px-2 py-0.5 text-[10px] font-bold text-[#805600]">
                        التالية
                      </span>
                    )}
                    {renderPrayerPeriodIcon(prayer.id, isNext)}
                    <span
                      className={`text-sm tabular-nums ${
                        isNext
                          ? 'font-title font-semibold text-[#141619]'
                          : 'text-[#A9ABB4]'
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

        {/* Hadith of the Day Card matching HomeScreen.tsx */}
        <div className="relative rounded-2xl bg-[#191C23] border border-[#2A2E37] p-3.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between pe-9">
            <span className="font-title text-sm font-semibold text-[#F5F6FA] inline-flex items-center gap-1.5">
              <HadithScrollIcon className="w-4 h-4 text-[#F4B858]" aria-hidden={true} />
              <span>حديث اليوم</span>
            </span>
            <ChevronLeft className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden={true} />
          </div>
          <span className="absolute top-2.5 end-2.5 w-7 h-7 rounded-lg bg-[#181B22] border border-[#2A2E37] inline-flex items-center justify-center text-[#F4B858]">
            <ShareCardIcon className="w-3.5 h-3.5" aria-hidden={true} />
          </span>
          <p className="font-body text-[12px] leading-[1.6] text-[#A9ABB4] line-clamp-2">
            {hadithPreview}
          </p>
        </div>
      </div>

      <PhoneBottomNav active="home" />
    </div>
  );
};

interface AppScreenshotsGalleryProps {
  city: CityLocation;
  now: Date;
  schedule: DailyPrayerSchedule;
  hadithPreview: string;
}

export const AppScreenshotsGallery: React.FC<AppScreenshotsGalleryProps> = ({
  city,
  now,
  schedule,
  hadithPreview,
}) => {
  const [activeId, setActiveId] = useState<ShowcaseScreenId>('home');
  const [minaretFailed, setMinaretFailed] = useState(false);
  const [lockMosqueFailed, setLockMosqueFailed] = useState(false);

  const activeIndex = SHOWCASE_SCREENS.findIndex((s) => s.id === activeId);
  const activeScreen = SHOWCASE_SCREENS[activeIndex] ?? SHOWCASE_SCREENS[0];

  const handleCycle = (dir: 'prev' | 'next') => {
    const nextIdx =
      dir === 'next'
        ? (activeIndex + 1) % SHOWCASE_SCREENS.length
        : (activeIndex - 1 + SHOWCASE_SCREENS.length) % SHOWCASE_SCREENS.length;
    setActiveId(SHOWCASE_SCREENS[nextIdx].id);
  };

  const renderExactMobileScreen = (screenId: ShowcaseScreenId) => {
    switch (screenId) {
      case 'home':
        return (
          <RealAppHomePreview
            city={city}
            now={now}
            schedule={schedule}
            hadithPreview={hadithPreview}
          />
        );

      case 'adhan':
        return (
          <div
            dir="rtl"
            className="relative w-[390px] h-[786px] bg-[#090E15] text-[#F5F6FA] flex flex-col justify-between overflow-hidden select-none"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(244,184,88,0.08)_0%,rgba(16,23,36,0.55)_42%,rgba(9,14,21,1)_82%)]" />

            {/* Borderless Minaret Artwork matching AdhanScreen */}
            <div className="absolute inset-0 flex items-center justify-center pt-24 pb-6 overflow-hidden">
              <div className="relative h-[560px] aspect-[3/4] flex items-center justify-center">
                {!minaretFailed ? (
                  <img
                    src={minaretImg}
                    alt="مئذنة شاشة الأذان"
                    referrerPolicy="no-referrer"
                    onError={() => setMinaretFailed(true)}
                    className="w-full h-full object-contain object-center minaret-seamless-mask"
                  />
                ) : (
                  <div className="w-full h-full bg-radial from-[#F4B858]/15 via-[#090E15] to-[#090E15]" />
                )}
              </div>
            </div>

            {/* Live Golden Acoustic Ripple Rings radiating from minaret crescent */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <span
                style={{ top: '32%', left: '50%' }}
                className="absolute w-80 h-80 rounded-full border border-[#F4B858]/55 animate-minaret-ripple"
              />
              <span
                style={{ top: '32%', left: '50%' }}
                className="absolute w-80 h-80 rounded-full border border-[#F4B858]/45 animate-minaret-ripple animate-minaret-ripple-delay-1"
              />
              <span
                style={{ top: '32%', left: '50%' }}
                className="absolute w-80 h-80 rounded-full border border-[#F4B858]/35 animate-minaret-ripple animate-minaret-ripple-delay-2"
              />
              <span
                style={{ top: '32%', left: '50%' }}
                className="absolute w-80 h-80 rounded-full border border-[#F4B858]/25 animate-minaret-ripple animate-minaret-ripple-delay-3"
              />
            </div>

            <header className="relative z-10 flex flex-col items-center px-5 pt-12 gap-2 text-center">
              <span className="text-sm font-semibold text-[#FFD9A3]/90">الأذان</span>
              <h4 className="font-headline text-[30px] leading-[38px] font-bold text-[#F5F6FA] pt-1">
                صلاة {schedule.nextPrayer.nameAr === 'الشروق' ? 'المغرب' : schedule.nextPrayer.nameAr}
              </h4>
              <span className="font-body text-[15px] text-[#A9ABB4]">{city.nameAr}</span>
            </header>

            <footer className="relative z-10 w-full px-6 pb-9">
              <div className="w-full inline-flex items-center justify-center rounded-2xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-6 py-4 text-[15px] font-semibold shadow-[0_10px_28px_rgba(244,184,88,0.22)]">
                إغلاق
              </div>
            </footer>
          </div>
        );

      case 'lock':
        return (
          <div
            dir="rtl"
            className="relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col justify-between overflow-hidden select-none"
          >
            {/* Top Mosque Photo Header matching ReminderScreen */}
            <header className="relative w-full h-64 overflow-hidden shrink-0">
              {!lockMosqueFailed ? (
                <img
                  src={MOSQUE_IMAGES.sunset}
                  alt="صورة مسجد وقت المغرب"
                  referrerPolicy="no-referrer"
                  onError={() => setLockMosqueFailed(true)}
                  className="w-full h-full object-cover object-center brightness-[1.06] contrast-[1.05]"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
              )}
              <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#10131A] to-transparent" />
            </header>

            <main className="flex-1 flex flex-col items-center justify-start text-center px-6 pt-5 gap-4">
              <h4 className="font-headline text-[28px] leading-[36px] font-bold text-[#F5F6FA]">
                حان وقت الصلاة
              </h4>
              <p className="font-body text-[15px] leading-[24px] text-[#A9ABB4] max-w-64">
                الصلاة صلة بينك وبين الله، فلا تجعل الدنيا تشغلك عنها
              </p>

              <div className="inline-flex items-center gap-2 rounded-full bg-[#191C23] border border-[#F4B858]/30 px-4 py-1.5 text-[#F5F6FA]">
                <span className="text-xs font-medium">صلاة المغرب</span>
                <span className="text-[#A9ABB4]">|</span>
                <span className="text-xs font-medium tabular-nums text-[#FFD9A3]">19:34</span>
              </div>

              <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#A9ABB4]">
                <PrayerLockIcon className="w-4 h-4 text-[#F4B858]" aria-hidden={true} />
                <span>الشاشة مقفلة حتى تؤكد أداء الصلاة</span>
              </div>
            </main>

            <footer className="w-full px-5 pb-9">
              <div className="w-full inline-flex items-center justify-center rounded-2xl bg-[#F2ECE4] text-[#141619] px-5 py-4 text-[15px] font-semibold">
                أقسم بالله العلي العظيم أني صليت
              </div>
            </footer>
          </div>
        );

      case 'quran':
        return (
          <div
            dir="rtl"
            className="relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col px-3.5 pt-3 pb-24 gap-3 overflow-hidden select-none text-start"
          >
            {/* Compact Reader Header matching QuranScreen.tsx */}
            <div className="rounded-2xl bg-[#191C23] border border-[#2A2E37] px-3 py-2 flex items-center justify-between gap-2 shadow-sm">
              <span className="inline-flex items-center gap-1 px-1.5 py-1 text-xs font-bold text-[#F5F6FA]">
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                <span>الفهرس</span>
              </span>
              <div className="flex flex-col items-center text-center min-w-0">
                <span className="font-quran text-base font-bold text-[#F5F6FA] leading-tight">
                  سُورَةُ ٱلْكَهْفِ
                </span>
                <span className="text-[11px] font-medium text-[#F4B858] tabular-nums">
                  صفحة 293 · الجزء 15
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#D99B2E] text-[#281800] text-[11px] font-bold">
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>إيقاف</span>
                </span>
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#191C23] border border-[#2A2E37]">
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
            </div>

            {/* Serene Double-Framed Medina Mushaf Page */}
            <article className="flex-1 rounded-3xl border-2 border-[#2A2E37] bg-[#191C23] p-2 flex flex-col overflow-hidden shadow-sm">
              <div className="flex-1 rounded-2xl border border-[#F4B858]/30 px-4 py-4 flex flex-col gap-3.5 overflow-hidden">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#F4B858] pb-2.5 border-b border-[#2A2E37] tabular-nums">
                  <span>الجزء 15</span>
                  <span className="font-quran text-sm">سُورَةُ ٱلْكَهْفِ</span>
                  <span>صفحة 293</span>
                </div>

                {/* Classic Ornamental Mushaf Surah Cartouche Banner */}
                <div className="rounded-2xl border-2 bg-[#181B22] border-[#F4B858]/45 p-2">
                  <div className="rounded-xl border border-[#F4B858]/30 px-3 py-2 flex items-center justify-between gap-2">
                    <svg viewBox="0 0 36 44" className="w-6 h-8 shrink-0 text-[#F4B858]" fill="none" aria-hidden="true">
                      <path d="M32 4 C22 4 17 12 10 22 C17 32 22 40 32 40" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                      <path d="M28 11 C21 12 18 17 14 22 C18 27 21 32 28 33" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.65" />
                      <circle cx="24" cy="22" r="2.6" fill="currentColor" fillOpacity="0.85" />
                      <circle cx="7" cy="22" r="1.6" fill="currentColor" fillOpacity="0.65" />
                    </svg>

                    <div className="flex-1 flex flex-col items-center text-center">
                      <span className="font-quran text-2xl font-bold text-[#F5F6FA] leading-snug">
                        سُورَةُ ٱلْكَهْفِ
                      </span>
                      <span className="font-body text-[11px] font-medium text-[#F4B858] tabular-nums">
                        مكية · 110 آيات
                      </span>
                    </div>

                    <svg viewBox="0 0 36 44" className="w-6 h-8 shrink-0 scale-x-[-1] text-[#F4B858]" fill="none" aria-hidden="true">
                      <path d="M32 4 C22 4 17 12 10 22 C17 32 22 40 32 40" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                      <path d="M28 11 C21 12 18 17 14 22 C18 27 21 32 28 33" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.65" />
                      <circle cx="24" cy="22" r="2.6" fill="currentColor" fillOpacity="0.85" />
                      <circle cx="7" cy="22" r="1.6" fill="currentColor" fillOpacity="0.65" />
                    </svg>
                  </div>
                </div>

                <p className="font-quran text-xl text-[#F4B858] text-center">
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </p>

                {/* Continuous Justified Uthmani Text */}
                <div className="font-quran text-[19px] leading-[2.15] text-justify text-[#F5F6FA]">
                  <span>ٱلْحَمْدُ لِلَّهِ ٱلَّذِىٓ أَنزَلَ عَلَىٰ عَبْدِهِ ٱلْكِتَٰبَ وَلَمْ يَجْعَل لَّهُۥ عِوَجَا ۜ </span>
                  <span className="text-[#F4B858] text-[0.76em] mx-0.5">﴿١﴾</span>{' '}
                  <span className="bg-[#D99B2E]/28 text-[#F5F6FA] ring-1 ring-[#F4B858]/55 rounded-md px-0.5">
                    قَيِّمًا لِّيُنذِرَ بَأْسًا شَدِيدًا مِّن لَّدُنْهُ وَيُبَشِّرَ ٱلْمُؤْمِنِينَ ٱلَّذِينَ يَعْمَلُونَ ٱلصَّٰلِحَٰتِ
                  </span>{' '}
                  <span className="text-[#F4B858] text-[0.76em] mx-0.5 inline-flex items-center gap-0.5">
                    <Bookmark className="w-2.5 h-2.5 inline fill-current" aria-hidden="true" />
                    ﴿٢﴾
                  </span>{' '}
                  <span>مَّٰكِثِينَ فِيهِ أَبَدًا </span>
                  <span className="text-[#F4B858] text-[0.76em] mx-0.5">﴿٣﴾</span>
                </div>
              </div>
            </article>

            <PhoneBottomNav active="quran" />
          </div>
        );

      case 'adhkar':
        return (
          <div
            dir="rtl"
            className="relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col px-4 pt-4 pb-24 gap-3.5 overflow-hidden select-none text-start"
          >
            {/* 1. Minimal Calm Header with CounterRing SVG matching redesigned AdhkarScreen */}
            <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#2A2E37]">
              <div className="flex items-center gap-2.5 min-w-0">
                {/* CounterRing (remaining = 11 out of 26) */}
                <span className="relative inline-flex items-center justify-center w-10 h-10 shrink-0 tabular-nums">
                  <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90" aria-hidden="true">
                    <circle cx="20" cy="20" r="18.5" fill="none" stroke="#2A2E37" strokeWidth="3" />
                    <circle
                      cx="20"
                      cy="20"
                      r="18.5"
                      fill="none"
                      stroke="#F4B858"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 18.5}
                      strokeDashoffset={2 * Math.PI * 18.5 * (1 - 15 / 26)}
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center font-display font-bold text-xs text-[#F5F6FA]">
                    11
                  </span>
                </span>

                <div className="flex flex-col gap-0.5 min-w-0">
                  <h4 className="font-display text-lg font-bold text-[#F5F6FA] leading-tight">
                    الأذكار والمسبحة
                  </h4>
                  <p className="text-[11px] text-[#A9ABB4] tabular-nums">
                    تبقّى 11 ذِكراً لليوم
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#181B22] border border-[#2A2E37] text-[#F4B858]">
                  <SoundWaveOnIcon className="w-4 h-4" aria-hidden={true} />
                </span>
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#181B22] border border-[#2A2E37] text-[#FFD9A3]">
                  <SunRadiantIcon className="w-4 h-4" aria-hidden={true} />
                </span>
              </div>
            </header>

            {/* 2. 4-Tab 2-Line Switcher matching AdhkarScreen.tsx */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#141720] border border-[#2A2E37]">
              {[
                { label: 'الصباح', sub: 'تبقّى 3', Icon: FajrDawnIcon, done: false, active: false },
                { label: 'المساء', sub: 'مكتمل ✓', Icon: MaghribSunsetIcon, done: true, active: false },
                { label: 'بعد الصلاة', sub: 'تبقّى 4', Icon: MosqueHomeIcon, done: false, active: false },
                { label: 'المسبحة', sub: 'تسبيح حر', Icon: TasbihBeadsIcon, done: false, active: true },
              ].map(({ label, sub, Icon, done, active }) => (
                <div
                  key={label}
                  className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 ${
                    active ? 'bg-[#F4B858] text-[#281800]' : 'text-[#A9ABB4]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-title font-bold whitespace-nowrap">
                    <Icon className="w-3 h-3 shrink-0" aria-hidden={true} />
                    <span>{label}</span>
                  </span>
                  <span
                    className={`text-[9.5px] tabular-nums ${
                      active
                        ? 'opacity-90'
                        : done
                        ? 'text-[#3BC493] font-bold'
                        : 'opacity-70'
                    }`}
                  >
                    {sub}
                  </span>
                </div>
              ))}
            </div>

            {/* 3. Flat 2D Circular Tasbih Card matching RealisticTasbih.tsx */}
            <div className="flex-1 rounded-2xl bg-[#191C23] border border-[#2A2E37] flex flex-col justify-between overflow-hidden">
              {/* Top Control Row */}
              <div className="px-3.5 py-2.5 border-b border-[#2A2E37] flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#141720] border border-[#2A2E37]">
                  <span className="px-2.5 py-1 rounded-lg bg-[#F4B858] text-[#281800] text-[10.5px] font-bold tabular-nums">
                    تسبيح ٣٣/٣٣/٣٤
                  </span>
                  <span className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold text-[#A9ABB4]">
                    تسبيح مفتوح
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-8 h-8 rounded-xl bg-[#181B22] border border-[#2A2E37] inline-flex items-center justify-center text-[#F4B858]">
                    <SoundWaveOnIcon className="w-3.5 h-3.5" aria-hidden={true} />
                  </span>
                  <span className="w-8 h-8 rounded-xl bg-[#181B22] border border-[#2A2E37] inline-flex items-center justify-center text-[#A9ABB4]">
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>

              {/* 3 Phase Cards */}
              <div className="px-3.5 pt-2.5 grid grid-cols-3 gap-1.5">
                <div className="rounded-xl border bg-[#13221A] border-[#24523A] text-[#7CE0A6] px-1.5 py-1.5 text-center flex flex-col gap-0.5">
                  <span className="font-title text-[10.5px] font-bold">سبحان الله</span>
                  <span className="text-[10px] tabular-nums">33/33 ✓</span>
                </div>
                <div className="rounded-xl border bg-[#F2ECE4] border-[#F4B858] text-[#141619] px-1.5 py-1.5 text-center flex flex-col gap-0.5">
                  <span className="font-title text-[10.5px] font-bold">الحمد لله</span>
                  <span className="text-[10px] font-semibold tabular-nums">15/33</span>
                </div>
                <div className="rounded-xl border bg-[#181B22] border-[#2A2E37] text-[#A9ABB4] px-1.5 py-1.5 text-center flex flex-col gap-0.5">
                  <span className="font-title text-[10.5px] font-bold">الله أكبر</span>
                  <span className="text-[10px] tabular-nums">0/34</span>
                </div>
              </div>

              {/* True Flat 2D Circular SVG Dial (Zero 3D Gradients/Shadows) */}
              <div className="py-2 flex flex-col items-center justify-center gap-1.5">
                <div className="relative w-[248px] h-[248px] flex items-center justify-center">
                  <svg viewBox="0 0 280 280" className="absolute inset-0 w-full h-full" aria-hidden="true">
                    <circle cx={TASBIH_CX} cy={TASBIH_CY} r={TASBIH_RADIUS - 18} fill="#181B22" stroke="#2A2E37" strokeWidth="1.2" />
                    <circle cx={TASBIH_CX} cy={TASBIH_CY} r={TASBIH_RADIUS} fill="none" stroke="#2A2E37" strokeWidth="1.6" />
                    {TASBIH_RING_BEADS.map((b) => {
                      const r = b.isCurrent ? 7.2 : b.isDivider ? 6.2 : 5.1;
                      return (
                        <g key={b.beadNum}>
                          {b.isCurrent && (
                            <circle
                              cx={b.x}
                              cy={b.y}
                              r={10.8}
                              fill="none"
                              stroke="#D49A34"
                              strokeWidth="1.6"
                              strokeOpacity="0.55"
                            />
                          )}
                          <circle
                            cx={b.x}
                            cy={b.y}
                            r={r}
                            fill={b.isFilled ? '#D49A34' : b.isDivider ? '#585E6E' : '#2A2E37'}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-6">
                    <span className="font-quran text-lg font-bold text-[#F5F6FA] leading-snug">
                      الحمد لله
                    </span>
                    <span className="mt-1 font-display text-[46px] leading-none font-bold text-[#F5F6FA] tabular-nums">
                      15
                    </span>
                    <span className="mt-1 text-[11px] font-bold text-[#F4B858] tabular-nums">
                      من 33
                    </span>
                    <span className="mt-1.5 text-[10px] text-[#A9ABB4]">اضغط للتسبيح</span>
                  </div>
                </div>

                <span className="text-[10.5px] text-[#A9ABB4] tabular-nums">
                  مجموع اليوم: 48 تسبيحة
                </span>
              </div>

              {/* Bottom Android Home Widget Row matching RealisticTasbih.tsx */}
              <div className="px-3.5 py-2.5 border-t border-[#2A2E37]">
                <div className="rounded-xl bg-[#181B22] border border-[#2A2E37] px-3 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <WidgetMosaicIcon className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden={true} />
                    <span className="font-title text-[10.5px] font-bold text-[#F5F6FA] truncate">
                      إضافة ويدجت المسبحة للشاشة الرئيسية
                    </span>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[#F4B858] text-[#281800] px-2.5 py-1 text-[10px] font-bold">
                    إضافة
                  </span>
                </div>
              </div>
            </div>

            <PhoneBottomNav active="adhkar" />
          </div>
        );
    }
  };

  return (
    <section
      id="screenshots"
      aria-label="صور من داخل التطبيق"
      className="w-full max-w-6xl mx-auto px-5 sm:px-6 py-14 sm:py-18 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37]/80"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div>
          <span className="text-xs font-semibold tracking-wide text-[#805600] dark:text-[#F4B858] block mb-2">
            شاشات التطبيق كما تبدو على هاتفك
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
            صور حقيقية من داخل تطبيق صلاتك
          </h2>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => handleCycle('prev')}
            aria-label="الشاشة السابقة"
            className="w-11 h-11 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] inline-flex items-center justify-center hover:border-[#F4B858] transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="text-xs font-medium text-[#504537] dark:text-[#A9ABB4] tabular-nums px-2">
            {activeIndex + 1} / {SHOWCASE_SCREENS.length}
          </span>
          <button
            type="button"
            onClick={() => handleCycle('next')}
            aria-label="الشاشة التالية"
            className="w-11 h-11 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] inline-flex items-center justify-center hover:border-[#F4B858] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Selector List (Right column in RTL) */}
        <div className="lg:col-span-6 flex flex-col gap-3">
          {SHOWCASE_SCREENS.map((item) => {
            const isSelected = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                className={`relative overflow-hidden text-start rounded-2xl p-4 sm:p-5 border transition-[transform,background-color,border-color] duration-200 active:scale-[0.99] ${
                  isSelected
                    ? 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#F4B858] shadow-[0_8px_24px_rgba(244,184,88,0.12)]'
                    : 'bg-transparent border-[#D4C4B1]/80 dark:border-[#2A2E37]/80 hover:bg-[#F2F3FD]/70 dark:hover:bg-[#191C23]/60 hover:border-[#F4B858]/40'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className={`font-display text-sm font-bold tabular-nums pt-0.5 transition-colors ${
                      isSelected
                        ? 'text-[#805600] dark:text-[#F4B858]'
                        : 'text-[#504537]/70 dark:text-[#A9ABB4]/60'
                    }`}
                  >
                    {item.num}
                  </span>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA] mb-1">
                      {item.titleAr}
                    </h3>
                    <p className="font-body text-xs sm:text-[13px] leading-[1.7] text-[#504537] dark:text-[#A9ABB4]">
                      {item.subtitleAr}
                    </p>
                    {isSelected && (
                      <p className="mt-2.5 text-[11px] font-medium text-[#805600] dark:text-[#FFD9A3] animate-tab-enter">
                        {item.highlightAr}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Exact Scaled 1:1 Android Device Frame (390x786 viewport scaled cleanly to 285x574) */}
        <div className="lg:col-span-6 flex flex-col items-center gap-5 relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-8 rounded-full bg-[radial-gradient(circle,rgba(244,184,88,0.12)_0%,transparent_70%)]"
          />
          <div className="relative mx-auto rounded-[44px] bg-[#0B0E15] p-2.5 border-[3px] border-[#2A2E37] shadow-[0_24px_60px_rgba(8,12,24,0.38)]">
            <div aria-hidden="true" className="mx-auto mb-2 w-20 h-1.5 rounded-full bg-[#242936]" />
            <div
              className="relative overflow-hidden rounded-[32px] border border-white/10 bg-[#10131A]"
              style={{ width: 285, height: 574 }}
            >
              <div
                key={activeScreen.id}
                className="animate-tab-enter"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: 390,
                  height: 786,
                  transform: 'scale(0.730769)',
                  transformOrigin: 'top left',
                }}
              >
                {renderExactMobileScreen(activeScreen.id)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5 w-full max-w-md relative z-10">
            {SHOWCASE_SCREENS.map((item) => {
              const active = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveId(item.id)}
                  className={`relative py-2.5 px-1.5 min-h-[40px] rounded-xl border text-[11px] font-title font-semibold transition-[background-color,color,border-color] duration-150 text-center truncate ${
                    active
                      ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F4B858] dark:text-[#281800] border-transparent shadow-sm'
                      : 'bg-[#F2F3FD] dark:bg-[#191C23] text-[#504537] dark:text-[#A9ABB4] border-[#D4C4B1] dark:border-[#2A2E37] hover:border-[#F4B858]/50'
                  }`}
                >
                  <span className="relative z-10">{item.shortLabelAr}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
