import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Home,
  Lock,
  MapPin,
  Moon,
  Pause,
  RotateCcw,
  Settings,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
} from 'lucide-react';
import { CityLocation } from '../data/cities';
import {
  DailyPrayerSchedule,
  formatCountdown,
  getCurrentMosqueImage,
  MOSQUE_IMAGES,
  PrayerId,
} from '../utils/prayerService';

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
    titleAr: 'الأذكار اليومية والمسبحة الكهرمانية',
    subtitleAr:
      'أذكار الصباح والمساء وبعد الصلاة ووِرد يومي متجدد، مع مسبحة دائرية بخرزات مضيئة تدور مع كل تسبيحة.',
    highlightAr: 'تسبيح ٣٣/٣٣/٣٤ · تسبيح مفتوح · صوت نقر واهتزاز لطيف',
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

const MINARET_IMAGE = '/src/assets/images/minaret_clean_1796944876471.jpg';

function renderPrayerPeriodIcon(prayerId: PrayerId, isNext: boolean) {
  const cls = `w-3.5 h-3.5 shrink-0 ${isNext ? 'text-[#F4B858]' : 'text-[#A9ABB4]/70'}`;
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

const PhoneBottomNav: React.FC<{ active: 'home' | 'adhkar' | 'quran' | 'settings' }> = ({
  active,
}) => {
  const items = [
    { id: 'home', label: 'الرئيسية', Icon: Home },
    { id: 'adhkar', label: 'الأذكار', Icon: Sparkles },
    { id: 'quran', label: 'القرآن', Icon: BookOpen },
    { id: 'settings', label: 'الإعدادات', Icon: Settings },
  ] as const;

  return (
    <div className="absolute bottom-3.5 inset-x-0 z-30 flex justify-center px-3 pointer-events-none">
      <div className="inline-flex items-center gap-1 p-1.5 rounded-full bg-[#161A23]/98 border border-[#2E3440] shadow-[0_12px_28px_rgba(0,0,0,0.52)]">
        {items.map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <span
              key={id}
              className={`relative inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                isActive ? 'text-[#281800]' : 'text-[#A9ABB4]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="gallery-phone-nav-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-gradient-to-b from-[#F7C266] to-[#E8A73B] shadow-sm"
                />
              )}
              <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="relative z-10">{label}</span>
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
      setCountdown(
        formatCountdown(Math.max(0, Math.floor((schedule.nextPrayer.time.getTime() - Date.now()) / 1000)))
      );
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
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
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center brightness-[1.07] contrast-[1.06] animate-celestial-kenburns"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#0C1526]/60 via-[#1B2235]/30 to-[#10131A]/92" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(244,184,88,0.16),transparent_68%)] animate-soft-breathe" />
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
                className="animate-star-twinkle"
              />
            ))}
          </svg>
        </div>

        <div className="relative z-10 flex flex-col items-center px-5 pt-4 gap-3">
          {/* Top utility row */}
          <div className="w-full flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] px-3 py-1.5 text-xs font-medium">
              <MapPin className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden="true" />
              <span>{city.nameAr}</span>
            </span>
            <span className="inline-flex items-center justify-center rounded-full bg-[#10131A]/75 border border-white/15 w-9 h-9">
              <Sun className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
            </span>
          </div>

          <div className="flex flex-col items-center text-center gap-1 pt-1">
            <span className="font-title text-lg font-semibold text-[#F5F6FA] drop-shadow">
              {schedule.nextPrayer.nameAr}
            </span>
            <span className="font-display text-[42px] leading-[48px] font-bold text-[#F5F6FA] tabular-nums drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
              {countdown}
            </span>
            <span className="text-xs font-medium text-[#D6D8E0]">الوقت المتبقي للأذان</span>

            <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] text-[#D6D8E0]">
              <span>{schedule.hijriDateAr}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 bg-[#10131A]/60 border border-white/20 text-[#F5F6FA] tabular-nums">
                <Compass className="w-3 h-3 text-[#F4B858]" aria-hidden="true" />
                <span>القبلة {schedule.qiblaExactDegrees}°</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Schedule Section */}
      <div className="px-5 flex flex-col gap-3 flex-1 overflow-hidden">
        <div className="flex items-center justify-between px-1">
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
                      ? 'rounded-2xl bg-[#F2ECE4] text-[#141619] border border-[#F4B858]/70 shadow-[0_8px_24px_rgba(244,184,88,0.16)]'
                      : 'rounded-xl'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {prayer.isObligatory ? (
                      <span
                        className={`inline-flex items-center justify-center w-[22px] h-[22px] rounded-full border ${
                          isDone
                            ? 'bg-[#F4B858]/20 border-[#F4B858] text-[#F4B858]'
                            : isFutureLocked
                            ? isNext
                              ? 'border-[#141619]/25 bg-[#141619]/10 text-[#141619]/65'
                              : 'border-[#2E3440] bg-[#141720] text-[#6E768A]'
                            : 'border-[#141619]/35'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                        ) : isFutureLocked ? (
                          <Lock className="w-2.5 h-2.5" aria-hidden="true" />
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
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F4B858]/22 text-[#805600] border border-[#F4B858]/35">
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

        {/* Hadith of the Day Card matching HomeScreen */}
        <div className="rounded-2xl bg-[#191C23] border border-[#2A2E37] p-3.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-title text-sm font-semibold text-[#F5F6FA]">حديث اليوم</span>
            <Share2 className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden="true" />
          </div>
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
                    src={MINARET_IMAGE}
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
                  className="w-full h-full object-cover object-center brightness-[1.06] contrast-[1.05] animate-celestial-kenburns"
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
                <Lock className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden="true" />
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
            {/* Compact Glass Reader Header matching redesigned QuranScreen */}
            <div className="rounded-2xl bg-[#191C23]/95 border border-[#2A2E37] px-3 py-2 flex items-center justify-between gap-2 shadow-sm">
              <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-bold text-[#F5F6FA]">
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                <span>الفهرس</span>
              </span>
              <div className="flex flex-col items-center text-center min-w-0">
                <span className="font-quran text-base font-bold text-[#F5F6FA] leading-tight">
                  سُورَةُ ٱلْكَهْفِ
                </span>
                <span className="text-[11px] text-[#A9ABB4] tabular-nums">صفحة ٢٩٣ · الجزء ١٥</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F4B858] text-[#281800] text-[11px] font-bold">
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>إيقاف مؤقت</span>
                </span>
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#272A31] border border-[#2A2E37]">
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
            </div>

            {/* Serene Double-Framed Medina Mushaf Page */}
            <article className="flex-1 rounded-3xl border-2 border-[#2F3545] bg-[#141821] p-2 flex flex-col overflow-hidden shadow-[0_16px_42px_-18px_rgba(0,0,0,0.72)]">
              <div className="flex-1 rounded-2xl border border-[#F4B858]/22 px-4 py-4 flex flex-col gap-3.5 overflow-hidden">
                {/* Centered Margin Header */}
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#F4B858] pb-2.5 border-b border-[#2A2E37] tabular-nums">
                  <span>الجزء ١٥</span>
                  <span className="font-quran text-sm">سُورَةُ ٱلْكَهْفِ</span>
                  <span>صفحة ٢٩٣</span>
                </div>

                {/* Classic Ornamental Mushaf Surah Cartouche Banner */}
                <div className="rounded-2xl border-2 bg-gradient-to-b from-[#1D2330] to-[#151A24] border-[#6B5427] p-2">
                  <div className="rounded-xl border border-[#F4B858]/25 px-3 py-2 flex items-center justify-between gap-2">
                    <svg viewBox="0 0 36 44" className="w-6 h-8 shrink-0 text-[#F4B858]" fill="none" aria-hidden="true">
                      <path d="M32 4 C22 4 17 12 10 22 C17 32 22 40 32 40" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                      <path d="M28 11 C21 12 18 17 14 22 C18 27 21 32 28 33" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.65" />
                      <circle cx="24" cy="22" r="2.6" fill="currentColor" fillOpacity="0.85" />
                      <circle cx="7" cy="22" r="1.6" fill="currentColor" fillOpacity="0.65" />
                    </svg>

                    <div className="flex-1 flex flex-col items-center text-center">
                      <span className="font-quran text-2xl font-bold text-[#F8F6F0] leading-snug">
                        سُورَةُ ٱلْكَهْفِ
                      </span>
                      <span className="font-body text-[11px] font-medium text-[#F4B858] tabular-nums">
                        مكية · ١١٠ آيات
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

                <p className="font-quran text-xl text-[#FFD9A3] text-center">
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </p>

                {/* Continuous Justified Uthmani Text */}
                <div className="font-quran text-[19px] leading-[2.15] text-justify text-[#F5F6FA]">
                  <span>ٱلْحَمْدُ لِلَّهِ ٱلَّذِىٓ أَنزَلَ عَلَىٰ عَبْدِهِ ٱلْكِتَٰبَ وَلَمْ يَجْعَل لَّهُۥ عِوَجَا ۜ </span>
                  <span className="text-[#F4B858] text-[0.76em] mx-0.5">﴿١﴾</span>{' '}
                  <span className="bg-[#F4B858]/22 text-[#FFE5B8] ring-1 ring-[#F4B858]/45 rounded-md px-0.5">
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
            className="relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col px-4 pt-4 pb-24 gap-4 overflow-hidden select-none text-start"
          >
            {/* 1. Clean Header + Slim Daily Progress Meter matching redesigned AdhkarScreen */}
            <header className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <h4 className="font-headline text-lg font-bold text-[#F5F6FA]">الأذكار والمسبحة</h4>
                  <p className="text-[11px] text-[#A9ABB4]">حصنك اليومي من الأذكار والتسبيح بهدوء وسكينة</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-2xl border bg-[#F4B858]/16 border-[#F4B858]/45 px-3 py-1.5 text-[11px] font-semibold text-[#FFD9A3] shrink-0">
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>الصوت مفعّل</span>
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex-1 h-1.5 rounded-full bg-[#1D2027] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-[#F7C266] to-[#D99B2E]"
                    style={{ width: '58%' }}
                  />
                </div>
                <span className="text-[11px] font-semibold text-[#F4B858] tabular-nums shrink-0">
                  15 / 26 اليوم
                </span>
              </div>
            </header>

            {/* 2. Uncluttered 4-Section Switcher */}
            <div className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[#191C23] border border-[#2A2E37]">
              {['الصباح', 'المساء', 'بعد الصلاة', 'المسبحة'].map((tab) => {
                const isActive = tab === 'المسبحة';
                return (
                  <span
                    key={tab}
                    className={`py-2 px-1 rounded-xl text-[11px] font-title font-bold text-center ${
                      isActive ? 'bg-[#F4B858] text-[#281800] shadow-sm' : 'text-[#A9ABB4]'
                    }`}
                  >
                    {tab}
                  </span>
                );
              })}
            </div>

            {/* 3. Serene Tasbih Sanctuary Card matching AdhkarScreen */}
            <div className="flex-1 rounded-3xl bg-[#191C23] border border-[#2A2E37] p-4 flex flex-col items-center justify-between shadow-sm">
              <div className="w-full flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#10131A] border border-[#2A2E37]">
                  <span className="px-3 py-1.5 rounded-xl bg-[#F4B858] text-[#281800] text-[11px] font-semibold tabular-nums shadow-sm">
                    تسبيح ٣٣/٣٣/٣٤
                  </span>
                  <span className="px-3 py-1.5 rounded-xl text-[11px] font-semibold text-[#A9ABB4]">
                    تسبيح مفتوح
                  </span>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#10131A] border border-[#2A2E37] inline-flex items-center justify-center text-[#A9ABB4]">
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>

              <div className="w-full grid grid-cols-3 gap-2">
                <div className="rounded-2xl border bg-emerald-500/10 border-emerald-500/35 text-emerald-300 px-2 py-2.5 text-center flex flex-col gap-0.5">
                  <div className="font-title text-[11px] font-bold">سبحان الله</div>
                  <div className="text-[11px] tabular-nums">33/33 ✓</div>
                </div>
                <div className="rounded-2xl border bg-[#F4B858]/16 border-[#F4B858] text-[#FFD9A3] px-2 py-2.5 text-center flex flex-col gap-0.5">
                  <div className="font-title text-[11px] font-bold">الحمد لله</div>
                  <div className="text-[11px] tabular-nums">15/33</div>
                </div>
                <div className="rounded-2xl border bg-[#10131A]/75 border-[#2A2E37] text-[#A9ABB4] px-2 py-2.5 text-center flex flex-col gap-0.5">
                  <div className="font-title text-[11px] font-bold">الله أكبر</div>
                  <div className="text-[11px] tabular-nums">0/34</div>
                </div>
              </div>

              {/* Fixed 276px Rotating Amber Tasbih Stage */}
              <div className="relative w-full h-[276px] flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-52 h-52 rounded-full bg-[radial-gradient(circle,rgba(244,184,88,0.16)_0%,transparent_72%)] animate-soft-breathe"
                />
                <svg viewBox="0 0 268 268" className="absolute w-[260px] h-[260px] animate-seal-spin-slow" aria-hidden="true">
                  <circle cx="134" cy="134" r="112" fill="none" stroke="#C69749" strokeOpacity="0.35" strokeWidth="1.6" />
                  <polygon points="134,8 129,15 139,15" fill="#F4B858" />
                  {Array.from({ length: 33 }, (_, idx) => {
                    const angleRad = ((idx * (360 / 33) - 90) * Math.PI) / 180;
                    const bx = 134 + Math.cos(angleRad) * 112;
                    const by = 134 + Math.sin(angleRad) * 112;
                    const isImamah = idx === 0;
                    const isPassed = idx > 0 && idx <= 15;
                    const isCurrent = idx === 15;
                    return (
                      <g key={idx}>
                        <circle
                          cx={bx}
                          cy={by}
                          r={isImamah ? 7 : isCurrent ? 6.2 : 5}
                          fill={isImamah ? '#D98A1C' : isPassed || isCurrent ? '#F4B858' : '#8B6B43'}
                          fillOpacity={isImamah || isPassed || isCurrent ? 1 : 0.42}
                          stroke={isCurrent ? '#FFF5D1' : isImamah ? '#FFE0A3' : 'rgba(40,24,0,0.25)'}
                          strokeWidth={isCurrent ? 1.6 : 0.8}
                        />
                        {(isPassed || isCurrent || isImamah) && (
                          <circle cx={bx - 1.4} cy={by - 1.4} r={isImamah ? 1.8 : 1.3} fill="#FFF9E6" fillOpacity="0.7" />
                        )}
                      </g>
                    );
                  })}
                </svg>

                <div className="relative z-10 w-44 h-44 rounded-full bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] shadow-[0_10px_24px_rgba(244,184,88,0.28)] flex flex-col items-center justify-center gap-0.5">
                  <span className="font-title text-xs font-bold">الحمد لله</span>
                  <span className="font-display text-4xl font-bold tabular-nums">15</span>
                  <span className="text-[11px] font-medium tabular-nums">من ٣٣</span>
                </div>
              </div>

              <span className="text-[11px] text-[#A9ABB4]">اضغط في منتصف المسبحة للتسبيح</span>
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
      className="w-full max-w-6xl mx-auto px-5 sm:px-6 py-16 sm:py-20 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37]/80"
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
            className="w-10 h-10 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] inline-flex items-center justify-center hover:border-[#F4B858] transition-colors"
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
            className="w-10 h-10 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] inline-flex items-center justify-center hover:border-[#F4B858] transition-colors"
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
                    : 'bg-transparent border-[#D4C4B1]/60 dark:border-[#2A2E37]/80 hover:bg-[#F2F3FD]/60 dark:hover:bg-[#191C23]/50 hover:border-[#F4B858]/40'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="gallery-desktop-selector-accent"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    aria-hidden="true"
                    className="absolute top-3 bottom-3 right-0 w-1 rounded-l-full bg-[#F4B858]"
                  />
                )}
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
                    <AnimatePresence initial={false}>
                      {isSelected && (
                        <motion.p
                          key={`highlight-${item.id}`}
                          initial={{ opacity: 0, height: 0, marginTop: 0 }}
                          animate={{ opacity: 1, height: 'auto', marginTop: 10 }}
                          exit={{ opacity: 0, height: 0, marginTop: 0 }}
                          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden text-[11px] font-medium text-[#805600] dark:text-[#FFD9A3]"
                        >
                          {item.highlightAr}
                        </motion.p>
                      )}
                    </AnimatePresence>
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
            className="pointer-events-none absolute inset-8 rounded-full bg-[radial-gradient(circle,rgba(244,184,88,0.14)_0%,transparent_70%)] blur-2xl animate-soft-breathe"
          />
          <div className="relative mx-auto rounded-[44px] bg-[#0B0E15] p-2.5 border-[3px] border-[#2A2E37] shadow-[0_24px_60px_rgba(8,12,24,0.38)]">
            <div aria-hidden="true" className="mx-auto mb-2 w-20 h-1.5 rounded-full bg-[#242936]" />
            <div
              className="relative overflow-hidden rounded-[32px] border border-white/10 bg-[#10131A]"
              style={{ width: 285, height: 574 }}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeScreen.id}
                  initial={{ opacity: 0, y: 12, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.985 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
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
                </motion.div>
              </AnimatePresence>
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
                  className={`relative py-2 px-1.5 rounded-xl border text-[11px] font-title font-semibold transition-colors text-center truncate ${
                    active
                      ? 'text-[#EFF0FA] dark:text-[#281800] border-transparent'
                      : 'bg-[#F2F3FD] dark:bg-[#191C23] text-[#504537] dark:text-[#A9ABB4] border-[#D4C4B1]/70 dark:border-[#2A2E37] hover:border-[#F4B858]/50'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="gallery-bottom-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-[#2D3038] dark:bg-[#F4B858]"
                    />
                  )}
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
