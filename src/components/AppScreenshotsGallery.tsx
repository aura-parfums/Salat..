import React, { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  Image as ImageIcon,
  Layers,
  List,
  Loader2,
  MessageCircle,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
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
  MosqueHomeIcon,
  MushafBookIcon,
  OrnamentalGearIcon,
  PrayerLockIcon,
  RibbonBookmarkIcon,
  RubElHizbAwardIcon,
  ShareCardIcon,
  ShieldSanctuaryIcon,
  SoundWaveOnIcon,
  SunRadiantIcon,
  SunriseGlowIcon,
  TasbihBeadsIcon,
  WidgetMosaicIcon,
} from './SalatIcons';
import { BadgeMedallion } from './BadgeEmblems';
import { CityLocation } from '../data/cities';
import {
  DailyPrayerSchedule,
  formatCountdown,
  getCurrentMosqueImage,
  MOSQUE_IMAGES,
  PrayerId,
} from '../utils/prayerService';
import minaretImg from '../assets/images/adhan_minaret_night_v2_1797088717267.jpg';
import appEmblemImg from '../assets/images/salat_app_icon_v2_1797088717521.jpg';

export type ShowcaseScreenId =
  | 'splash'
  | 'onboarding'
  | 'home'
  | 'qibla_city'
  | 'adhan'
  | 'lock'
  | 'overlap'
  | 'reward_streak'
  | 'hadith_share'
  | 'quran_index'
  | 'quran'
  | 'adhkar_list'
  | 'adhkar'
  | 'settings_widgets';

export interface ShowcaseScreenMeta {
  id: ShowcaseScreenId;
  num: string;
  fileSlug: string;
  shortLabelAr: string;
  titleAr: string;
  subtitleAr: string;
  highlightAr: string;
}

export const SHOWCASE_SCREENS: ShowcaseScreenMeta[] = [
  {
    id: 'splash',
    num: '01',
    fileSlug: '01-splash',
    shortLabelAr: 'البداية',
    titleAr: 'شاشة البداية وشعار التطبيق',
    subtitleAr:
      'الواجهة الافتتاحية الهادئة للتطبيق مع شعار صلاتك والبسملة وشريط التجهيز الفوري دون اتصال.',
    highlightAr: 'بداية سريعة · هوية إسلامية هادئة · بدون إعلانات',
  },
  {
    id: 'onboarding',
    num: '02',
    fileSlug: '02-onboarding',
    shortLabelAr: 'الإعداد الأول',
    titleAr: 'جولة الإعداد الأولى واختيار نمط التذكير والويدجت',
    subtitleAr:
      'تختار فيها وضع الحجب الموصى به (حجب التطبيقات عند الفتح) أو القفل الكامل أو الإشعار المتكرر، مع تثبيت ويدجت المسبحة والمواقيت.',
    highlightAr: 'حجب التطبيقات عند الفتح · قفل الهاتف · تثبيت الويدجت',
  },
  {
    id: 'home',
    num: '03',
    fileSlug: '03-home',
    shortLabelAr: 'الرئيسية',
    titleAr: 'الشاشة الرئيسية ومواقيت الصلاة',
    subtitleAr:
      'هيرو مسجد يتبدّل حسب أوقات الشمس مع العدّ التنازلي بالثواني وجدول الصلوات وبطاقة سلسلة الالتزام والأوسمة وحديث اليوم.',
    highlightAr: 'توقيت وزارة الأوقاف · مؤشر الصلوات 5/5 · سلسلة الالتزام',
  },
  {
    id: 'qibla_city',
    num: '04',
    fileSlug: '04-qibla-city',
    shortLabelAr: 'القبلة والمدن',
    titleAr: 'بوصلة القبلة الحيّة واختيار المدينة',
    subtitleAr:
      'بوصلة قبلة مباشرة على الواجهة الرئيسية + نافذة اختيار أكثر من 190 مدينة مغربية وعالمية مع تحديد الموقع التلقائي.',
    highlightAr: 'تحديد الانحراف بالدرجات · 190+ مدينة · تحديد تلقائي GPS',
  },
  {
    id: 'adhan',
    num: '05',
    fileSlug: '05-adhan',
    shortLabelAr: 'الأذان',
    titleAr: 'شاشة الأذان بالمئذنة والموجات الذهبية',
    subtitleAr:
      'تُوقظ الشاشة المطفأة عند دخول الوقت وتعرض المئذنة الليلية والموجات التفاعلية مع صوت المؤذن (مكة، المدينة، العفاسي، أو صوت مخصص).',
    highlightAr: 'تدرّج صوتي هادئ للفجر · يعمل بلا إنترنت · يتوقف عند الطلب',
  },
  {
    id: 'lock',
    num: '06',
    fileSlug: '06-lock',
    shortLabelAr: 'شاشة التذكير',
    titleAr: 'شاشة التذكير وقفل التطبيقات أو الهاتف',
    subtitleAr:
      'تظهر فوق أي تطبيق تحاول فتحه (أو تقفل الشاشة بالكامل حسب اختيارك) حتى تؤكد أداء الصلاة وتنفتح لك التطبيقات فوراً.',
    highlightAr: 'حجب التطبيقات المشتّتة · تأكيد بقَسَم الصلاة · صامدة في الخلفية',
  },
  {
    id: 'overlap',
    num: '07',
    fileSlug: '07-overlap',
    shortLabelAr: 'تداخل الصلوات',
    titleAr: 'شاشة تداخل الصلوات الفائتة والحالية',
    subtitleAr:
      'إذا دخل وقت صلاة جديدة ولم تؤكّد الصلاة السابقة، تعرض الشاشة الصلاتين معاً وتُلزمك بتأكيد الفائتة أولاً ثم الحالية.',
    highlightAr: 'ترتيب زمني دقيق · حفظ التزامك دون ضياع · وضوح كامل',
  },
  {
    id: 'reward_streak',
    num: '08',
    fileSlug: '08-rewards-badges',
    shortLabelAr: 'الأوسمة والسلسلة',
    titleAr: 'سلسلة الالتزام والأوسمة وسجل 7 أيام',
    subtitleAr:
      'إحصائيات التزامك بالصلوات الخمس وسجل آخر ٧ أيام (٥ نقاط لكل يوم) مع هدف السلسلة القادم و١٠ أوسمة تحفيزية للصلاة والقرآن.',
    highlightAr: 'أطول سلسلة والأيام الكاملة · مصفوفة ٧ أيام · ١٠ أوسمة مصمّمة',
  },
  {
    id: 'hadith_share',
    num: '09',
    fileSlug: '09-hadith-share',
    shortLabelAr: 'الحديث والمشاركة',
    titleAr: 'حديث اليوم وبطاقة المشاركة الأنيقة PNG',
    subtitleAr:
      'معاينة بطاقة المشاركة المصممة بإطار المحراب الذهبي لحديث اليوم أو الآيات، مع مشاركة فورية كصورة أو عبر واتساب أو حفظها بجهازك.',
    highlightAr: 'مشاركة الصورة · إرسال مباشر لواتساب · نسخ وحفظ PNG',
  },
  {
    id: 'quran_index',
    num: '10',
    fileSlug: '10-quran-index',
    shortLabelAr: 'فهرس القرآن',
    titleAr: 'فهرس المصحف الشريف وختمة القراءة',
    subtitleAr:
      'يضم الـ ١١٤ سورة و٣٠ جزءاً وسور الفضل مع بطاقة «توقفك الأخير» ونسبة الختمة الحالية، وزر الحفظ والصوت للقراءة بلا إنترنت.',
    highlightAr: 'مصحف المدينة 604 صفحات · حفظ وتلاوة أوفلاين · 3 تبويبات',
  },
  {
    id: 'quran',
    num: '11',
    fileSlug: '11-quran-mushaf',
    shortLabelAr: 'المصحف والقارئ',
    titleAr: 'المصحف العثماني والتلاوة والمشغّل المصغّر',
    subtitleAr:
      'صفحات بالرسم العثماني مع شريط التفاعل السريع مع الآية («احفظ مكاني هنا» ومشاركة)، ومشغّل التلاوة المستمر في الخلفية لـ ٦ قرّاء.',
    highlightAr: '6 قرّاء · حفظ موضع الآية بدبوس · يتوقف تلقائياً عند الأذان',
  },
  {
    id: 'adhkar_list',
    num: '12',
    fileSlug: '12-adhkar-list',
    shortLabelAr: 'الأذكار اليومية',
    titleAr: 'أذكار الصباح والمساء وبعد الصلاة والورد اليومي',
    subtitleAr:
      'أذكار موثّقة بحلقة عدّ وفضيلة كل ذِكر، يختفي المكتمل منها تلقائياً لتصفو الصفحة، مع وضع القائمة أو وضع التركيز ذِكراً بذِكر.',
    highlightAr: 'يختفي الذكر المكتمل تلقائياً · ورد يومي متجدد · ذِكر بذكر',
  },
  {
    id: 'adhkar',
    num: '13',
    fileSlug: '13-tasbih-2d',
    shortLabelAr: 'المسبحة الدائرية',
    titleAr: 'المسبحة الدائرية 2D وألوان الخرز والويدجت',
    subtitleAr:
      'حلقة خرز دائرية ٣٣/٣٣/٣٤ وتسبيح مفتوح مع ٤ ألوان للخرز (ذهبي، زمردي، عودي، سماوي) ومجموع اليوم وزر إضافة ويدجت المسبحة.',
    highlightAr: '٣٣ خرزة تفاعلية · ٤ ألوان مسبحة · إضافة ويدجت الشاشة',
  },
  {
    id: 'settings_widgets',
    num: '14',
    fileSlug: '14-settings-widgets',
    shortLabelAr: 'الإعدادات والويدجت',
    titleAr: 'الإعدادات الشاملة وأنماط التذكير وويدجت الأندرويد',
    subtitleAr:
      'التحكم في أسلوب التذكير (حجب التطبيقات عند الفتح / التركيز المطلق / التذكير المتكرر)، أصوات المؤذن، وإضافة ويدجت المسبحة والمواقيت.',
    highlightAr: 'حجب جميع التطبيقات عند الفتح · 4 أصوات أذان · ويدجت الأندرويد',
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
    <div className="absolute bottom-3 inset-x-0 z-30 flex justify-center px-3 pointer-events-none">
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
  compact?: boolean;
}> = ({ city, now, schedule, hadithPreview, compact = false }) => {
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
  const doneCount = obligatoryPrayers.filter(
    (p) => p.id !== schedule.nextPrayer.id && p.time.getTime() < nowMs
  ).length;

  return (
    <div
      dir="rtl"
      className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col overflow-hidden select-none text-start"
    >
      {/* Hero matching HomeScreen.tsx */}
      <section className="relative w-full overflow-hidden bg-[#10131A] rounded-b-3xl pb-4 mb-2 shrink-0">
        <div className="absolute inset-0">
          {!heroImgFailed ? (
            <img
              src={heroImage.src}
              alt={heroImage.alt}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#0C1526]/62 via-[#1B2235]/30 to-[#10131A]/94" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(244,184,88,0.14),transparent_68%)]" />
          <svg
            viewBox="0 0 360 140"
            preserveAspectRatio="xMidYMin slice"
            className="absolute inset-x-0 top-0 w-full h-28 pointer-events-none"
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

        <div className="relative z-10 flex flex-col items-center px-5 pt-3.5 gap-2">
          <div className="w-full flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] px-3 py-1 text-xs font-medium">
              <MihrabPinIcon className="w-4 h-4 text-[#F4B858]" aria-hidden={true} />
              <span>{city.nameAr}</span>
            </span>
            <span className="inline-flex items-center justify-center rounded-full bg-[#10131A]/75 border border-white/15 w-9 h-9">
              <SunRadiantIcon className="w-4 h-4 text-[#FFD9A3]" aria-hidden={true} />
            </span>
          </div>

          <div className="flex flex-col items-center text-center gap-0.5 pt-0.5">
            <span className="font-title text-[18px] font-semibold text-[#F5F6FA] [text-shadow:0_2px_8px_rgba(0,0,0,0.8)]">
              {schedule.nextPrayer.nameAr}
            </span>
            <span className="font-display text-[40px] leading-[46px] font-bold text-[#F5F6FA] tabular-nums [text-shadow:0_2px_12px_rgba(0,0,0,0.85)]">
              {countdown}
            </span>
            <span className="text-[11px] font-medium text-[#D6D8E0]">الوقت المتبقي للأذان</span>

            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-[10.5px] text-[#D6D8E0]">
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

      <div className="px-5 flex flex-col gap-2.5 flex-1 overflow-hidden">
        {/* Daily Progress Header matching HomeScreen.tsx */}
        <div className="flex items-center justify-between px-1 pb-1.5 border-b border-[#2A2E37]">
          <h4 className="font-title text-[15px] font-semibold text-[#F5F6FA]">مواقيت الصلاة</h4>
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
            <span className="text-xs font-medium text-[#A9ABB4] tabular-nums">
              {doneCount}/5
            </span>
          </div>
        </div>

        {/* Prayer List Rows */}
        <ul className="flex flex-col divide-y divide-[#2A2E37]/60">
          {schedule.prayers.map((prayer) => {
            const isNext = prayer.id === schedule.nextPrayer.id;
            const isDone = prayer.isObligatory && !isNext && prayer.time.getTime() < nowMs;
            const isFutureLocked = prayer.isObligatory && !isDone && prayer.time.getTime() > nowMs;

            return (
              <li key={prayer.id} className={isNext ? 'my-0.5 border-none' : ''}>
                <div
                  className={`flex items-center justify-between px-3.5 ${
                    compact ? 'py-2' : 'py-2'
                  } ${
                    isNext
                      ? 'rounded-2xl bg-[#F2ECE4] text-[#141619] border border-[#F4B858]/70 shadow-sm'
                      : 'rounded-xl'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {prayer.isObligatory ? (
                      <span
                        className={`inline-flex items-center justify-center w-[24px] h-[24px] rounded-full border ${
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
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                        ) : isFutureLocked ? (
                          <PrayerLockIcon className="w-3 h-3" aria-hidden={true} />
                        ) : null}
                      </span>
                    ) : (
                      <span className="w-[24px]" />
                    )}

                    <span
                      className={`font-title text-[14.5px] font-semibold ${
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
                        isNext ? 'font-title font-semibold text-[#141619]' : 'text-[#A9ABB4]'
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

        {/* Real Commitment Streak & Badges Strip from HomeScreen.tsx */}
        <div className="rounded-2xl bg-[#191C23] border border-[#2A2E37] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#F4B858]/14 border border-[#F4B858]/30 flex items-center justify-center text-[#F4B858] shrink-0">
              <LanternStreakIcon className="w-4 h-4" aria-hidden={true} />
            </span>
            <div className="flex flex-col min-w-0">
              <span className="font-title text-xs font-bold text-[#F5F6FA] truncate">
                سلسلة الالتزام: ١٤ يوماً متتالياً
              </span>
              <span className="text-[10.5px] text-[#A9ABB4] tabular-nums">
                الأوسمة 7/10 · اليوم {doneCount}/5
              </span>
            </div>
          </div>

          <div className="flex items-center -space-x-1 space-x-reverse shrink-0">
            <BadgeMedallion emblem="full-day" unlocked={true} sizeClass="w-6 h-6" />
            <BadgeMedallion emblem="streak-7" unlocked={true} sizeClass="w-6 h-6" />
            <BadgeMedallion emblem="streak-14" unlocked={true} sizeClass="w-6 h-6" />
          </div>
        </div>

        {/* Hadith Card matching HomeScreen.tsx */}
        <div className="relative rounded-2xl bg-[#191C23] border border-[#2A2E37] px-3.5 py-2.5 flex flex-col gap-1">
          <div className="flex items-center justify-between pe-8">
            <span className="font-title text-[13px] font-semibold text-[#F5F6FA] inline-flex items-center gap-1.5">
              <HadithScrollIcon className="w-4 h-4 text-[#F4B858]" aria-hidden={true} />
              <span>حديث اليوم</span>
            </span>
            <ChevronLeft className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden={true} />
          </div>
          <span className="absolute top-2 end-2.5 w-6 h-6 rounded-lg bg-[#181B22] border border-[#2A2E37] inline-flex items-center justify-center text-[#F4B858]">
            <ShareCardIcon className="w-3 h-3" aria-hidden={true} />
          </span>
          <p className="font-body text-[11px] leading-[1.5] text-[#A9ABB4] line-clamp-1">
            {hadithPreview}
          </p>
        </div>
      </div>

      <PhoneBottomNav active="home" />
    </div>
  );
};

export interface ExactMobileScreenProps {
  screenId: ShowcaseScreenId;
  city: CityLocation;
  now: Date;
  schedule: DailyPrayerSchedule;
  hadithPreview: string;
}

export const ExactMobileScreen: React.FC<ExactMobileScreenProps> = ({
  screenId,
  city,
  now,
  schedule,
  hadithPreview,
}) => {
  switch (screenId) {
    /* 01. SPLASH SCREEN — exact 1:1 mirror of SplashScreen.tsx */
    case 'splash':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#0B0F18] text-[#F5F6FA] flex flex-col items-center justify-center px-6 select-none overflow-hidden"
        >
          <div className="relative z-10 flex flex-col items-center text-center gap-4">
            <img
              src={appEmblemImg}
              alt="شعار تطبيق صلاتك"
              loading="eager"
              decoding="sync"
              className="w-24 h-24 rounded-3xl object-cover border border-[#F4B858]/35 shadow-[0_14px_36px_rgba(244,184,88,0.18)]"
            />
            <div className="flex flex-col items-center gap-1">
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F6FA]">
                صلاتك
              </h1>
              <p className="font-body text-[13px] text-[#C8D0DF]">
                بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
              </p>
            </div>
            <div
              dir="ltr"
              className="relative mt-2 w-28 h-[3px] rounded-full overflow-hidden bg-white/15"
            >
              <div className="w-[74%] h-full bg-[#F4B858] rounded-full" />
            </div>
          </div>
        </div>
      );

    /* 02. ONBOARDING STEP 2 — exact 1:1 mirror of OnboardingScreen.tsx (3 modes + Widgets) */
    case 'onboarding':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col justify-between px-4 pt-5 pb-5 select-none overflow-hidden text-start"
        >
          <header className="flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-[#A9ABB4] tabular-nums">2 من 3</span>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-2.5 rounded-full bg-[#F4B858]/50" />
              <span className="h-1.5 w-7 rounded-full bg-[#F4B858]" />
              <span className="h-1.5 w-2.5 rounded-full bg-[#2A2E37]" />
            </div>
            <span className="text-xs font-semibold text-[#A9ABB4]">تخطي</span>
          </header>

          <div className="flex flex-col gap-3 my-auto">
            <div className="flex flex-col items-center text-center gap-1.5">
              <div className="w-12 h-12 rounded-2xl bg-[#F4B858]/15 border border-[#F4B858]/35 flex items-center justify-center text-[#F4B858]">
                <MinaretBellIcon className="w-6 h-6" aria-hidden={true} />
              </div>
              <h4 className="font-display text-xl font-bold text-[#F5F6FA]">
                التذكير بالصلاة والويدجت
              </h4>
              <p className="text-xs text-[#A9ABB4]">
                اختر كيف ينبهك التطبيق عند دخول وقت الصلاة:
              </p>
            </div>

            <div className="rounded-3xl bg-[#191C23] border border-[#2A2E37] divide-y divide-[#2A2E37] overflow-hidden">
              {[
                {
                  active: true,
                  Icon: ShieldSanctuaryIcon,
                  title: 'حجب التطبيقات عند الفتح (موصى به)',
                  desc: 'تبقى شاشة الهاتف والمكالمات وصلاتك متاحة، وأي تطبيق آخر تفتحه ينحجب بشاشة التذكير حتى تؤكد الصلاة.',
                },
                {
                  active: false,
                  Icon: PrayerLockIcon,
                  title: 'قفل الهاتف بالكامل أثناء الصلاة',
                  desc: 'تظهر شاشة التذكير فوق الهاتف بأكمله ولا تختفي حتى تصلي وتؤكد أداءها.',
                },
                {
                  active: false,
                  Icon: MinaretBellIcon,
                  title: 'التذكير المتكرر بالإشعارات',
                  desc: 'يبقى الهاتف والتطبيقات مفتوحة ويذكّرك تلقائياً كل بضع دقائق حتى تؤكد أنك صليت.',
                },
              ].map((opt) => (
                <div
                  key={opt.title}
                  className={`p-3 flex items-start gap-2.5 ${opt.active ? 'bg-[#F4B858]/10' : ''}`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      opt.active
                        ? 'bg-[#F4B858] border-transparent text-[#281800]'
                        : 'border-[#2A2E37]'
                    }`}
                  >
                    {opt.active && <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />}
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-xs font-bold text-[#F5F6FA] flex items-center gap-1.5">
                      <opt.Icon className="w-3.5 h-3.5 text-[#F4B858] shrink-0" aria-hidden={true} />
                      <span>{opt.title}</span>
                    </span>
                    <span className="text-[10.5px] text-[#A9ABB4] leading-relaxed">{opt.desc}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Exact Android Home Screen Widgets Discovery Card */}
            <div className="rounded-3xl bg-[#181B22] border border-[#F4B858]/35 p-3.5 flex flex-col gap-2">
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#F4B858]/15 text-[#F4B858] flex items-center justify-center shrink-0">
                  <WidgetMosaicIcon className="w-4 h-4" aria-hidden={true} />
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-title text-xs font-bold text-[#F5F6FA]">
                    ويدجت الشاشة الرئيسية للأندرويد (Widgets)
                  </span>
                  <span className="text-[10px] text-[#A9ABB4] leading-relaxed">
                    يتوفر ويدجت <strong>المسبحة التفاعلي</strong> وويدجت{' '}
                    <strong>مواقيت الصلاة الدائري</strong> لإضافتهما مباشرة على شاشة هاتفك.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="flex-1 rounded-xl bg-[#191C23] border border-[#2A2E37] px-2.5 py-2 text-center text-[10.5px] font-bold text-[#F5F6FA]">
                  تثبيت ويدجت المسبحة
                </span>
                <span className="flex-1 rounded-xl bg-[#191C23] border border-[#2A2E37] px-2.5 py-2 text-center text-[10.5px] font-bold text-[#F5F6FA]">
                  تثبيت ويدجت المواقيت
                </span>
              </div>
            </div>
          </div>

          <footer className="flex items-center gap-2.5 pt-2">
            <span className="inline-flex items-center justify-center gap-1 rounded-2xl bg-[#191C23] border border-[#2A2E37] px-4 py-3 text-xs font-bold text-[#F5F6FA]">
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
              <span>السابق</span>
            </span>
            <span className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#F4B858] text-[#281800] px-5 py-3 text-xs font-bold shadow-[0_8px_24px_rgba(244,184,88,0.2)]">
              <span>التالي</span>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </span>
          </footer>
        </div>
      );

    /* 03. HOME SCREEN */
    case 'home':
      return (
        <RealAppHomePreview
          city={city}
          now={now}
          schedule={schedule}
          hadithPreview={hadithPreview}
        />
      );

    /* 04. QIBLA COMPASS (LIVE HOME) + CITY SELECTOR SHEET — exact 1:1 mirror of CitySelectorModal.tsx */
    case 'qibla_city':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] overflow-hidden select-none text-start"
        >
          {/* Dimmed HomeScreen top section with inline Qibla Compass active */}
          <div className="relative h-56 px-4 pt-4 bg-gradient-to-b from-[#17243A] via-[#121926] to-[#0A0D14]">
            <div className="flex items-center justify-between mb-3 opacity-75">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/85 border border-white/15 px-3 py-1 text-xs font-medium">
                <MihrabPinIcon className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden={true} />
                <span>{city.nameAr}</span>
              </span>
              <span className="w-8 h-8 rounded-full bg-[#10131A]/85 border border-white/15 inline-flex items-center justify-center">
                <SunRadiantIcon className="w-4 h-4 text-[#FFD9A3]" aria-hidden={true} />
              </span>
            </div>

            {/* Inline Qibla Card visible behind darkened backdrop */}
            <div className="rounded-2xl bg-[#10131A]/[0.96] border border-emerald-400/75 px-3.5 py-2.5 flex items-center gap-3 shadow-[0_0_20px_rgba(16,185,129,0.2)]">
              <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0" aria-hidden="true">
                <circle cx="24" cy="24" r="21" fill="#141822" stroke="#34D399" strokeOpacity="0.65" strokeWidth="1.5" />
                <polygon points="24,2 21,7 27,7" fill="#34D399" />
                <line x1="24" y1="28" x2="24" y2="12" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" />
                <polygon points="24,7 19.5,15 28.5,15" fill="#34D399" />
                <circle cx="24" cy="24" r="3" fill="#34D399" />
              </svg>
              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className="text-xs font-bold text-emerald-300">
                  أنت باتجاه القبلة تماماً ✓
                </span>
                <span className="text-[11px] text-[#A9ABB4] tabular-nums">
                  القبلة {schedule.qiblaExactDegrees.toFixed(1)}° · الاستشعار المدمج حي
                </span>
              </div>
            </div>
          </div>

          {/* Exact CitySelectorModal Bottom Sheet */}
          <div className="absolute inset-0 bg-black/55 flex items-end">
            <div className="w-full h-[618px] rounded-t-3xl bg-[#191C23] border-t border-[#2A2E37] p-5 flex flex-col gap-3.5 shadow-2xl">
              <div className="w-10 h-1 rounded-full bg-[#2A2E37] mx-auto" />

              <div className="flex items-center justify-between">
                <div className="flex flex-col">
                  <h4 className="font-title text-lg font-bold text-[#F5F6FA]">اختيار المدينة</h4>
                  <span className="text-xs text-[#A9ABB4] tabular-nums">190 مدينة مغربية متاحة</span>
                </div>
                <span className="inline-flex items-center justify-center rounded-full w-10 h-10 text-[#A9ABB4] bg-[#181B22]">
                  <X className="w-5 h-5" aria-hidden="true" />
                </span>
              </div>

              <div className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#D99B2E] text-[#281800] px-4 py-3 text-sm font-semibold">
                <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>تحديد موقعي الحالي تلقائياً</span>
              </div>

              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#A9ABB4] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <div className="w-full rounded-2xl bg-[#181B22] border border-[#2A2E37] pr-10 pl-4 py-2.5 text-sm text-[#A9ABB4]/80">
                  ابحث عن مدينة...
                </div>
              </div>

              <ul className="flex-1 divide-y divide-[#2A2E37] overflow-hidden">
                {[
                  { name: city.nameAr, region: city.regionAr || 'وزارة الأوقاف المغربية', active: true },
                  { name: 'الدار البيضاء', region: 'جهة الدار البيضاء - سطات', active: city.nameAr === 'الدار البيضاء' },
                  { name: 'الرباط', region: 'جهة الرباط - سلا - القنيطرة', active: false },
                  { name: 'فاس', region: 'جهة فاس - مكناس', active: false },
                  { name: 'طنجة', region: 'جهة طنجة - تطوان - الحسيمة', active: false },
                  { name: 'مكة المكرمة', region: 'المملكة العربية السعودية', active: false },
                ].map((c, idx) => {
                  const active = idx === 0 || c.active;
                  return (
                    <li
                      key={c.name}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                        active ? 'bg-[#F4B858]/10 rounded-xl' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MihrabPinIcon
                          className={`w-4 h-4 shrink-0 ${active ? 'text-[#F4B858]' : 'text-[#A9ABB4]'}`}
                          aria-hidden={true}
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-sm font-semibold text-[#F5F6FA] truncate">
                            {c.name}
                          </span>
                          <span className="text-[11px] text-[#A9ABB4] truncate">{c.region}</span>
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-[#F4B858] stroke-[2.5] shrink-0" aria-hidden="true" />}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      );

    /* 05. ADHAN FULL SCREEN — exact 1:1 mirror of AdhanScreen.tsx */
    case 'adhan':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#090E15] text-[#F5F6FA] flex flex-col justify-between overflow-hidden select-none"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(244,184,88,0.08)_0%,rgba(16,23,36,0.55)_42%,rgba(9,14,21,1)_82%)]" />
          <div className="absolute inset-0 flex items-center justify-center pt-20 pb-4 overflow-hidden">
            <div className="relative h-[560px] aspect-[3/4] flex items-center justify-center">
              <img
                src={minaretImg}
                alt="مئذنة شاشة الأذان"
                loading="eager"
                decoding="sync"
                className="w-full h-full object-contain object-center minaret-seamless-mask"
              />
            </div>
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <span
              style={{ top: '31%', left: '50%', transform: 'translate(-50%, -50%) scale(0.55)' }}
              className="absolute w-72 h-72 rounded-full border border-[#F4B858]/55"
            />
            <span
              style={{ top: '31%', left: '50%', transform: 'translate(-50%, -50%) scale(0.85)' }}
              className="absolute w-72 h-72 rounded-full border border-[#F4B858]/35"
            />
            <span
              style={{ top: '31%', left: '50%', transform: 'translate(-50%, -50%) scale(1.15)' }}
              className="absolute w-72 h-72 rounded-full border border-[#F4B858]/20"
            />
          </div>

          <header className="relative z-10 flex flex-col items-center px-5 pt-10 gap-3 text-center">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[14px] font-semibold text-[#FFD9A3]/90 tracking-wide">الأذان</span>
              <div className="pt-2.5 flex flex-col items-center gap-1">
                <h4 className="font-headline text-[30px] leading-[38px] font-bold text-[#F5F6FA]">
                  صلاة {schedule.nextPrayer.nameAr === 'الشروق' ? 'المغرب' : schedule.nextPrayer.nameAr}
                </h4>
                <span className="font-body text-[15px] text-[#A9ABB4]">{city.nameAr}</span>
              </div>
            </div>
          </header>

          <footer className="relative z-10 w-full px-5 pb-8">
            <div className="w-full inline-flex items-center justify-center rounded-2xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-6 py-4 text-[15px] font-semibold shadow-[0_10px_28px_rgba(244,184,88,0.22)]">
              إغلاق
            </div>
          </footer>
        </div>
      );

    /* 06. REMINDER LOCK SCREEN — exact 1:1 mirror of ReminderScreen.tsx */
    case 'lock':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col justify-between overflow-hidden select-none"
        >
          <header className="relative w-full h-60 overflow-hidden shrink-0">
            <img
              src={MOSQUE_IMAGES.sunset}
              alt="صورة مسجد وقت المغرب"
              loading="eager"
              decoding="sync"
              className="w-full h-full object-cover object-center brightness-[1.06] contrast-[1.05]"
            />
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

          <footer className="w-full px-5 pb-8">
            <div className="w-full inline-flex items-center justify-center rounded-2xl bg-[#F2ECE4] text-[#141619] px-5 py-4 text-[15px] font-semibold">
              أقسم بالله العلي العظيم أني صليت
            </div>
          </footer>
        </div>
      );

    /* 07. OVERLAPPING PRAYERS SCREEN — exact 1:1 mirror of ReminderScreen.tsx */
    case 'overlap':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col justify-between overflow-hidden select-none text-start"
        >
          <header className="relative w-full h-52 overflow-hidden shrink-0">
            <img
              src={MOSQUE_IMAGES.afternoon}
              alt="صورة مسجد وقت العصر"
              loading="eager"
              decoding="sync"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#10131A] to-transparent" />
          </header>

          <main className="flex-1 flex flex-col items-center text-center px-5 pt-2 gap-3">
            <h4 className="font-headline text-[26px] leading-[34px] font-bold text-[#F5F6FA]">
              حان وقت الصلاة
            </h4>
            <p className="font-body text-[13.5px] leading-[22px] text-[#A9ABB4] max-w-64">
              الصلاة صلة بينك وبين الله، فلا تجعل الدنيا تشغلك عنها
            </p>

            <div className="inline-flex items-center gap-2 rounded-full bg-[#191C23] border border-[#F4B858]/30 px-4 py-1.5 text-[#F5F6FA]">
              <span className="text-xs font-medium">الصلاة الفائتة: صلاة العصر</span>
              <span className="text-[#A9ABB4]">|</span>
              <span className="text-xs font-medium tabular-nums text-[#FFD9A3]">16:48</span>
            </div>

            <div className="w-full mt-1 rounded-2xl bg-[#191C23] border border-[#2A2E37] p-3.5 flex flex-col gap-2 text-start">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#FFD9A3]">
                  <PrayerLockIcon className="w-4 h-4 shrink-0" aria-hidden={true} />
                  <span>تداخل الصلوات · بانتظار التأكيد</span>
                </span>
                <span className="text-[#A9ABB4] tabular-nums">1 من 2</span>
              </div>

              <div className="flex flex-col divide-y divide-[#2A2E37]/70">
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[#F4B858]/20 text-[#FFD9A3] px-1.5 py-0.5 text-[10px] font-bold">
                      الصلاة الفائتة
                    </span>
                    <span className="font-bold text-[#F4B858]">صلاة العصر</span>
                  </div>
                  <span className="text-[#F5F6FA] tabular-nums">16:48</span>
                </div>

                <div className="flex items-center justify-between py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 text-[10px] font-bold">
                      الصلاة الحالية
                    </span>
                    <span className="font-semibold text-[#F5F6FA] inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-emerald-300/80" aria-hidden="true" />
                      <span>صلاة المغرب</span>
                    </span>
                  </div>
                  <span className="text-[#FFD9A3] tabular-nums">19:34</span>
                </div>
              </div>
            </div>
          </main>

          <footer className="w-full px-5 pb-8 flex flex-col items-center gap-2">
            <span className="text-[11px] text-[#A9ABB4] text-center">
              أكّد الصلاة الفائتة (صلاة العصر) أولاً، وتبقى الشاشة لصلاة المغرب
            </span>
            <div className="w-full inline-flex items-center justify-center rounded-2xl bg-[#F2ECE4] text-[#141619] px-5 py-4 text-[14px] font-semibold">
              أقسم بالله أني صليت العصر
            </div>
          </footer>
        </div>
      );

    /* 08. REWARDS, STREAK & BADGES — exact 1:1 mirror of AchievementsModal.tsx */
    case 'reward_streak':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#0B0D12] text-[#F5F6FA] overflow-hidden select-none text-start flex flex-col justify-end"
        >
          {/* Dimmed background top bar */}
          <div className="px-4 pt-3 pb-2 flex items-center justify-between opacity-35">
            <span className="text-xs font-medium">{city.nameAr}</span>
            <span className="text-xs">{schedule.nextPrayer.nameAr}</span>
          </div>

          <div className="flex-1 rounded-t-3xl bg-[#191C23] border-t border-[#2A2E37] flex flex-col overflow-hidden">
            {/* Exact Modal Header */}
            <div className="px-4 pt-2.5 pb-3 border-b border-[#2A2E37]">
              <div className="w-10 h-1 rounded-full bg-[#2A2E37] mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-2xl bg-[#F4B858]/14 border border-[#F4B858]/30 flex items-center justify-center text-[#F4B858] shrink-0">
                    <RubElHizbAwardIcon className="w-4.5 h-4.5" aria-hidden={true} />
                  </span>
                  <div className="flex flex-col">
                    <h4 className="font-headline text-base font-bold text-[#F5F6FA]">
                      سلسلة الالتزام والأوسمة
                    </h4>
                    <span className="text-[11px] text-[#A9ABB4] tabular-nums">
                      مواظب على الصلاة · 7 من 10 أوسمة
                    </span>
                  </div>
                </div>
                <span className="w-9 h-9 rounded-full flex items-center justify-center text-[#A9ABB4]">
                  <X className="w-4.5 h-4.5" aria-hidden="true" />
                </span>
              </div>
            </div>

            <div className="flex-1 px-4 py-3.5 flex flex-col gap-3.5 overflow-hidden">
              {/* Prayer Streak Hero Metrics */}
              <div className="rounded-2xl bg-[#181B22] border border-[#2A2E37] p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-2xl bg-[#F4B858]/14 border border-[#F4B858]/30 flex items-center justify-center text-[#F4B858] shrink-0">
                      <LanternStreakIcon className="w-5 h-5" aria-hidden={true} />
                    </span>
                    <div className="flex flex-col">
                      <span className="font-display text-lg font-bold text-[#F5F6FA] tabular-nums leading-tight">
                        ١٤ يوماً متتالياً
                      </span>
                      <span className="text-[10.5px] text-[#A9ABB4]">
                        سلسلة الالتزام الحالية بالصلوات الخمس
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-xl bg-[#F4B858] text-[#281800] px-2.5 py-1.5 text-[10.5px] font-bold shrink-0">
                    <RubElHizbAwardIcon className="w-3.5 h-3.5" aria-hidden={true} />
                    <span>مكافأة اليوم</span>
                  </span>
                </div>

                <div className="grid grid-cols-4 divide-x divide-x-reverse divide-[#2A2E37] border-t border-[#2A2E37] pt-2.5 text-center">
                  <div>
                    <div className="font-display text-sm font-bold text-[#F5F6FA] tabular-nums">21</div>
                    <div className="text-[10px] text-[#A9ABB4]">أطول سلسلة</div>
                  </div>
                  <div>
                    <div className="font-display text-sm font-bold text-[#F4B858] tabular-nums">42</div>
                    <div className="text-[10px] text-[#A9ABB4]">أيام كاملة</div>
                  </div>
                  <div>
                    <div className="font-display text-sm font-bold text-[#3BC493] tabular-nums">268</div>
                    <div className="text-[10px] text-[#A9ABB4]">صلاة مسجّلة</div>
                  </div>
                  <div>
                    <div className="font-display text-sm font-bold text-[#F5F6FA] tabular-nums">18</div>
                    <div className="text-[10px] text-[#A9ABB4]">سورة مكتملة</div>
                  </div>
                </div>

                <div className="border-t border-[#2A2E37] pt-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="font-semibold text-[#F5F6FA]">الهدف القادم: صامد ٢١ يوماً</span>
                    <span className="font-semibold text-[#F4B858]">متبقٍّ ٧ أيام</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#2A2E37] overflow-hidden">
                    <div className="h-full rounded-full bg-[#F4B858] w-[67%]" />
                  </div>
                </div>
              </div>

              {/* Last 7 Days Visual Prayer Matrix WITH 5 Dots */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-title font-bold text-[#F5F6FA]">سجل آخر ٧ أيام</span>
                  <span className="text-[11px] text-[#A9ABB4] tabular-nums">اليوم: 5/5 صلوات</span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'].map((day, idx) => (
                    <div
                      key={day}
                      className={`flex flex-col items-center gap-1 rounded-2xl py-2 px-1 border ${
                        idx === 6
                          ? 'bg-[#181B22] border-[#F4B858]/60'
                          : 'bg-[#3BC493]/12 border-[#3BC493]/35'
                      }`}
                    >
                      <span className={`text-[9.5px] font-semibold ${idx === 6 ? 'text-[#F4B858]' : 'text-[#A9ABB4]'}`}>
                        {day}
                      </span>
                      <span className="w-6 h-6 rounded-full bg-[#3BC493] text-[#082217] flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                      </span>
                      <div className="flex items-center gap-[2px]">
                        {[0, 1, 2, 3, 4].map((slot) => (
                          <span key={slot} className="w-1 h-1 rounded-full bg-[#3BC493]" />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Exact Ornamental Medallions Grid + Filter Pills */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-title text-xs font-bold text-[#F5F6FA]">أوسمة الإنجاز</span>
                  <div className="flex items-center gap-1 text-[10px]">
                    <span className="px-2 py-0.5 rounded-lg bg-[#F4B858] text-[#281800] font-bold">الكل</span>
                    <span className="px-2 py-0.5 rounded-lg bg-[#181B22] text-[#A9ABB4]">الالتزام</span>
                    <span className="px-2 py-0.5 rounded-lg bg-[#181B22] text-[#A9ABB4]">الصلاة</span>
                    <span className="px-2 py-0.5 rounded-lg bg-[#181B22] text-[#A9ABB4]">القرآن</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { emblem: 'full-day' as const, title: 'يوم عامر', desc: 'أتممت 5 صلوات', unlocked: true },
                    { emblem: 'streak-14' as const, title: 'ثابت الأسبوعين', desc: '١٤ يوماً متتالياً', unlocked: true },
                    { emblem: 'quran-first' as const, title: 'بداية التلاوة', desc: 'أول سورة مكتملة', unlocked: true },
                    { emblem: 'prayers-100' as const, title: 'مئوية الصلاة', desc: '١٠٠ صلاة مسجّلة', unlocked: true },
                    { emblem: 'quran-50pages' as const, title: 'قارئ مجتهد', desc: '٥٠ صفحة قرآنية', unlocked: true },
                    { emblem: 'streak-30' as const, title: 'شهر الالتزام', desc: '٣٠ يوماً متتالياً', unlocked: false },
                  ].map((b) => (
                    <div
                      key={b.title}
                      className={`rounded-2xl border p-2 flex flex-col items-center text-center gap-1 ${
                        b.unlocked
                          ? 'bg-[#F4B858]/[0.08] border-[#F4B858]/40'
                          : 'bg-[#181B22] border-[#2A2E37]'
                      }`}
                    >
                      <BadgeMedallion emblem={b.emblem} unlocked={b.unlocked} sizeClass="w-11 h-11" />
                      <span className="font-title text-[10.5px] font-bold text-[#F5F6FA] leading-tight">
                        {b.title}
                      </span>
                      <span className="text-[9px] text-[#A9ABB4] leading-tight">{b.desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      );

    /* 09. HADITH & PNG SHARE CARD — exact 1:1 mirror of ShareCardModal.tsx */
    case 'hadith_share':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#0B0D12] text-[#F5F6FA] flex flex-col justify-end overflow-hidden select-none text-start"
        >
          <div className="rounded-t-3xl bg-[#191C23] border-t border-[#2A2E37] p-4 flex flex-col gap-3.5 h-[748px]">
            {/* Exact Modal Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <h4 className="font-title text-base font-bold text-[#F5F6FA]">
                  بطاقة مشاركة أنيقة
                </h4>
                <span className="text-[11px] text-[#A9ABB4]">
                  شارك البطاقة كصورة مباشرة في واتساب أو أي تطبيق
                </span>
              </div>
              <span className="w-9 h-9 rounded-full flex items-center justify-center text-[#A9ABB4] shrink-0">
                <X className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>

            {/* Exact Midnight-Gold Card with Mihrab Crest SVG */}
            <div className="flex-1 rounded-2xl overflow-hidden bg-gradient-to-b from-[#132238] via-[#0A1323] to-[#060C16] p-3 border border-[#F4B858]/50 shadow-xl flex">
              <div className="flex-1 rounded-xl border border-[#FFE3B3]/25 px-5 py-6 flex flex-col items-center justify-between text-center gap-3">
                {/* Exact Mihrab Crest SVG from ShareCardModal.tsx */}
                <div className="flex flex-col items-center gap-2.5">
                  <svg
                    viewBox="0 0 64 42"
                    className="w-11 h-7 text-[#F4B858] opacity-85"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 38 C12 21 21 10 32 3 C43 10 52 21 52 38"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M35 16 A8 8 0 1 0 41.5 28.5 A6.2 6.2 0 0 1 35 16 Z"
                      fill="currentColor"
                    />
                  </svg>
                  <span className="font-title text-sm font-bold text-[#FFD9A3]">حديث اليوم</span>
                  <div className="w-24 h-px bg-gradient-to-r from-transparent via-[#F4B858]/65 to-transparent" />
                </div>

                <p className="font-body text-[15px] leading-[1.95] font-medium text-[#F7F8FC]">
                  «{hadithPreview}»
                </p>

                <div className="flex flex-col items-center gap-1">
                  <span className="text-xs font-semibold text-[#F4B858]">
                    أبو هريرة رضي الله عنه · صحيح مسلم
                  </span>
                  <span className="text-[11px] font-title text-[#A9B4C7] tracking-wide">صلاتك</span>
                </div>
              </div>
            </div>

            {/* Primary 2 Action Buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <span className="flex items-center justify-center gap-2 rounded-xl bg-[#D99B2E] text-[#281800] px-3 py-3 text-xs font-bold shadow-sm">
                <ShareCardIcon className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>مشاركة الصورة</span>
              </span>
              <span className="flex items-center justify-center gap-2 rounded-xl bg-[#1F9D55] text-white px-3 py-3 text-xs font-bold shadow-sm">
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>واتساب</span>
              </span>
            </div>

            {/* Secondary 3 Utility Actions */}
            <div className="grid grid-cols-3 gap-2">
              <span className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1D2027] border border-[#2A2E37] text-[#F5F6FA] px-2 py-2.5 text-[11px] font-semibold">
                <ImageIcon className="w-3.5 h-3.5 text-[#F4B858] shrink-0" aria-hidden="true" />
                <span>نسخ الصورة</span>
              </span>
              <span className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1D2027] border border-[#2A2E37] text-[#F5F6FA] px-2 py-2.5 text-[11px] font-semibold">
                <Download className="w-3.5 h-3.5 text-[#F4B858] shrink-0" aria-hidden="true" />
                <span>حفظ صورة</span>
              </span>
              <span className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1D2027] border border-[#2A2E37] text-[#F5F6FA] px-2 py-2.5 text-[11px] font-semibold">
                <Copy className="w-3.5 h-3.5 text-[#F4B858] shrink-0" aria-hidden="true" />
                <span>نسخ النص</span>
              </span>
            </div>
          </div>
        </div>
      );

    /* 10. QURAN INDEX & KHATMAH — exact 1:1 mirror of QuranScreen.tsx index */
    case 'quran_index':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col px-4 pt-4 pb-20 gap-3.5 overflow-hidden select-none text-start"
        >
          <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#2A2E37]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-[#181B22] border border-[#2A2E37] text-[#F5F6FA] shrink-0">
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="flex flex-col min-w-0">
                <h4 className="font-display text-lg font-bold text-[#F5F6FA] leading-tight truncate">
                  المصحف الشريف
                </h4>
                <span className="text-[10.5px] text-[#A9ABB4] tabular-nums truncate">
                  مصحف المدينة · 604 صفحات · أتممت 12 من 114 سورة
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="inline-flex items-center gap-1 rounded-2xl bg-[#181B22] border border-[#2A2E37] px-2.5 py-2 text-[10.5px] font-bold text-[#F5F6FA]">
                <Download className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden="true" />
                <span>الحفظ والصوت</span>
              </span>
              <span className="inline-flex items-center justify-center rounded-2xl bg-[#181B22] border border-[#2A2E37] text-[#F4B858] w-9 h-9">
                <SunRadiantIcon className="w-4 h-4" aria-hidden={true} />
              </span>
            </div>
          </header>

          {/* Exact Hero Resume Reading Card from QuranScreen.tsx */}
          <div className="rounded-3xl bg-[#181B22] border border-[#2A2E37] p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[11px] font-bold text-[#F4B858]">توقفك الأخير</span>
                <div className="font-quran text-[26px] leading-snug font-bold text-[#F5F6FA]">
                  سُورَةُ ٱلْكَهْفِ
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#A9ABB4] tabular-nums">
                  <span>صفحة 293</span>
                  <span>·</span>
                  <span>الآية 2</span>
                  <span>·</span>
                  <span>الجزء 15</span>
                </div>
              </div>

              <span className="w-10 h-10 rounded-2xl bg-[#191C23] border border-[#2A2E37] flex items-center justify-center shrink-0 text-[#F4B858]">
                <RibbonBookmarkIcon className="w-5 h-5" aria-hidden={true} />
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] tabular-nums">
                <span className="text-[#A9ABB4]">الختمة الحالية (293 / 604 صفحات)</span>
                <span className="font-bold text-[#F4B858]">49%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#2A2E37] overflow-hidden">
                <div className="h-full rounded-full bg-[#F4B858] w-[49%]" />
              </div>
            </div>

            <div className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F4B858] text-[#281800] px-4 py-2.5 text-xs font-bold">
              <MushafBookIcon className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>متابعة القراءة</span>
              <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden={true} />
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#A9ABB4] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <div className="w-full rounded-2xl bg-[#191C23] border border-[#2A2E37] pr-10 pl-4 py-2.5 text-xs text-[#A9ABB4]/80">
              ابحث باسم السورة أو رقم الصفحة (1 - 604)...
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#1D2027] border border-[#2A2E37] text-[11px] font-title font-bold">
            <span className="py-2 rounded-xl bg-[#F4B858] text-[#281800] text-center">السور (114)</span>
            <span className="py-2 rounded-xl text-[#A9ABB4] text-center">الأجزاء (30)</span>
            <span className="py-2 rounded-xl text-[#A9ABB4] text-center">سور مأثورة</span>
          </div>

          <div className="rounded-3xl bg-[#191C23] border border-[#2A2E37] divide-y divide-[#2A2E37] overflow-hidden">
            {[
              { n: '1', name: 'سُورَةُ ٱلْفَاتِحَةِ', meta: 'مكية · 7 آيات · صفحة 1', done: true, current: false },
              { n: '2', name: 'سُورَةُ ٱلْبَقَرَةِ', meta: 'مدنية · 286 آية · صفحة 2', done: true, current: false },
              { n: '18', name: 'سُورَةُ ٱلْكَهْفِ', meta: 'مكية · 110 آيات · صفحة 293', done: false, current: true },
              { n: '36', name: 'سُورَةُ يَسٓ', meta: 'مكية · 83 آية · صفحة 440', done: false, current: false },
            ].map((s) => (
              <div
                key={s.n}
                className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
                  s.current ? 'bg-[#181B22]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-display text-xs font-bold tabular-nums border ${
                      s.current
                        ? 'bg-[#F4B858] text-[#281800] border-transparent'
                        : 'bg-[#181B22] text-[#F4B858] border-[#2A2E37]'
                    }`}
                  >
                    {s.n}
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-quran text-base font-bold text-[#F5F6FA] truncate">
                      {s.name}
                    </span>
                    <span className="text-[10.5px] text-[#A9ABB4] tabular-nums">{s.meta}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {s.done && <Check className="w-4 h-4 text-[#7CE0A6] stroke-[2.5]" aria-hidden="true" />}
                  {s.current ? (
                    <RibbonBookmarkIcon className="w-4 h-4 text-[#F4B858]" aria-hidden={true} />
                  ) : (
                    <ChevronLeft className="w-4 h-4 text-[#A9ABB4]/55" aria-hidden="true" />
                  )}
                </div>
              </div>
            ))}
          </div>

          <PhoneBottomNav active="quran" />
        </div>
      );

    /* 11. QURAN MUSHAF READER & MINI PLAYER — exact 1:1 mirror of QuranScreen.tsx + QuranMiniPlayerBar.tsx */
    case 'quran':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col px-3.5 pt-3 pb-20 gap-2.5 overflow-hidden select-none text-start"
        >
          {/* 3-Zone Top Bar */}
          <div className="rounded-2xl bg-[#191C23] border border-[#2A2E37] px-3 py-2 flex items-center justify-between gap-2 shadow-sm">
            <span className="inline-flex items-center gap-1 px-1.5 py-1 text-xs font-bold text-[#F5F6FA]">
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
              <span>الفهرس</span>
            </span>
            <div className="flex flex-col items-center text-center min-w-0">
              <span className="font-quran text-base font-bold text-[#F5F6FA] leading-tight">
                سُورَةُ ٱلْكَهْفِ
              </span>
              <span className="text-[10.5px] font-medium text-[#F4B858] tabular-nums">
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

          {/* Double-Framed Medina Mushaf Page */}
          <article className="flex-1 rounded-3xl border-2 border-[#2A2E37] bg-[#191C23] p-2 flex flex-col overflow-hidden shadow-sm">
            <div className="flex-1 rounded-2xl border border-[#F4B858]/30 px-3.5 py-3 flex flex-col gap-2.5 overflow-hidden">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#F4B858] pb-2 border-b border-[#2A2E37] tabular-nums">
                <span>الجزء 15</span>
                <span className="font-quran text-sm">سُورَةُ ٱلْكَهْفِ</span>
                <span>صفحة 293</span>
              </div>

              <div className="rounded-2xl border-2 bg-[#181B22] border-[#F4B858]/45 p-1.5">
                <div className="rounded-xl border border-[#F4B858]/30 px-3 py-1.5 flex items-center justify-between gap-2">
                  <svg viewBox="0 0 36 44" className="w-5 h-7 shrink-0 text-[#F4B858]" fill="none" aria-hidden="true">
                    <path d="M32 4 C22 4 17 12 10 22 C17 32 22 40 32 40" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                    <circle cx="24" cy="22" r="2.6" fill="currentColor" fillOpacity="0.85" />
                  </svg>
                  <div className="flex-1 flex flex-col items-center text-center">
                    <span className="font-quran text-xl font-bold text-[#F5F6FA] leading-snug">
                      سُورَةُ ٱلْكَهْفِ
                    </span>
                    <span className="font-body text-[10px] font-medium text-[#F4B858] tabular-nums">
                      مكية · 110 آيات
                    </span>
                  </div>
                  <svg viewBox="0 0 36 44" className="w-5 h-7 shrink-0 scale-x-[-1] text-[#F4B858]" fill="none" aria-hidden="true">
                    <path d="M32 4 C22 4 17 12 10 22 C17 32 22 40 32 40" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                    <circle cx="24" cy="22" r="2.6" fill="currentColor" fillOpacity="0.85" />
                  </svg>
                </div>
              </div>

              <p className="font-quran text-base text-[#F4B858] text-center">
                بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
              </p>

              <div className="font-quran text-[17px] leading-[1.95] text-justify text-[#F5F6FA]">
                <span>ٱلْحَمْدُ لِلَّهِ ٱلَّذِىٓ أَنزَلَ عَلَىٰ عَبْدِهِ ٱلْكِتَٰبَ وَلَمْ يَجْعَل لَّهُۥ عِوَجَا ۜ </span>
                <span className="text-[#F4B858] text-[0.76em] mx-0.5">﴿١﴾</span>{' '}
                <span className="bg-[#D99B2E]/28 text-[#F5F6FA] ring-1 ring-[#F4B858]/55 rounded-md px-0.5">
                  قَيِّمًا لِّيُنذِرَ بَأْسًا شَدِيدًا مِّن لَّدُنْهُ وَيُبَشِّرَ ٱلْمُؤْمِنِينَ ٱلَّذِينَ يَعْمَلُونَ ٱلصَّٰلِحَٰتِ
                </span>{' '}
                <span className="text-[#F4B858] text-[0.76em] mx-0.5 inline-flex items-center gap-0.5">
                  <RibbonBookmarkIcon className="w-3 h-3 inline" aria-hidden="true" />
                  ﴿٢﴾
                </span>{' '}
                <span>مَّٰكِثِينَ فِيهِ أَبَدًا </span>
                <span className="text-[#F4B858] text-[0.76em] mx-0.5">﴿٣﴾</span>
              </div>
            </div>
          </article>

          {/* Exact Thumb-Zone Ayah Action Bar from QuranScreen.tsx */}
          <div className="rounded-2xl bg-[#181B22] border border-[#F4B858]/45 px-3 py-2 flex flex-col gap-2 text-xs">
            <span className="font-bold text-[#F4B858] tabular-nums">
              يُتلى الآن: سُورَةُ ٱلْكَهْفِ · الآية 2
            </span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-xl bg-[#D99B2E] text-[#281800] px-2.5 py-1.5 text-[11px] font-bold">
                <RibbonBookmarkIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>احفظ مكاني هنا</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-xl bg-[#191C23] border border-[#2A2E37] text-[#F4B858] px-2.5 py-1.5 text-[11px] font-bold">
                <ShareCardIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>مشاركة</span>
              </span>
            </div>
          </div>

          {/* Exact QuranMiniPlayerBar.tsx */}
          <div className="rounded-2xl bg-[#191C23] border border-[#F4B858]/55 px-3 py-2 flex items-center justify-between gap-2 shadow-[0_10px_24px_rgba(0,0,0,0.32)]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-[#F4B858]/18 text-[#F4B858] flex items-center justify-center shrink-0">
                <SoundWaveOnIcon className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-[10.5px] font-bold text-[#F4B858] truncate">
                  يُتلى الآن في الخلفية
                </span>
                <span className="font-title text-xs font-bold text-[#F5F6FA] truncate tabular-nums">
                  سُورَةُ ٱلْكَهْفِ · الآية 2
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="inline-flex items-center gap-1 rounded-xl bg-[#F4B858] text-[#281800] px-2.5 py-1.5 text-[11px] font-bold">
                <Pause className="w-3 h-3" aria-hidden="true" />
                <span>إيقاف مؤقت</span>
              </span>
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#1D2027] text-[#F5F6FA]">
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
          </div>

          <PhoneBottomNav active="quran" />
        </div>
      );

    /* 12. DAILY ADHKAR LIST SCREEN — exact 1:1 mirror of AdhkarScreen.tsx */
    case 'adhkar_list':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col px-4 pt-4 pb-20 gap-3 overflow-hidden select-none text-start"
        >
          <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#2A2E37]">
            <div className="flex items-center gap-2.5">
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
                <span className="absolute inset-0 flex items-center justify-center font-display font-bold text-xs">
                  11
                </span>
              </span>
              <div className="flex flex-col">
                <h4 className="font-display text-lg font-bold text-[#F5F6FA] leading-tight">
                  الأذكار والمسبحة
                </h4>
                <span className="text-[11px] text-[#A9ABB4] tabular-nums">تبقّى 11 ذِكراً لليوم</span>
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

          {/* 4-Tab Bar */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#1D2027] border border-[#2A2E37]">
            {[
              { label: 'الصباح', sub: 'تبقّى 3', Icon: FajrDawnIcon, done: false, active: true },
              { label: 'المساء', sub: 'مكتمل ✓', Icon: MaghribSunsetIcon, done: true, active: false },
              { label: 'بعد الصلاة', sub: 'تبقّى 4', Icon: MosqueHomeIcon, done: false, active: false },
              { label: 'المسبحة', sub: 'تسبيح حر', Icon: TasbihBeadsIcon, done: false, active: false },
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
                    active ? 'opacity-90' : done ? 'text-[#3BC493] font-bold' : 'opacity-70'
                  }`}
                >
                  {sub}
                </span>
              </div>
            ))}
          </div>

          {/* Exact Compact Daily Wird Row from AdhkarScreen.tsx */}
          <div className="rounded-2xl bg-[#191C23] border border-[#F4B858]/45 px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5 min-w-0 flex-1">
              <span className="text-[10.5px] font-title font-bold text-[#F4B858]">
                الورد اليومي · الاستغفار
              </span>
              <p className="font-quran text-[16px] leading-snug text-[#F5F6FA] truncate">
                أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ
              </p>
            </div>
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
                  strokeDashoffset={2 * Math.PI * 18.5 * 0.3}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-display font-bold text-xs">
                24
              </span>
            </span>
          </div>

          {/* Exact Category Reading Sheet from AdhkarScreen.tsx */}
          <section className="flex-1 rounded-3xl bg-[#191C23] border border-[#2A2E37] flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#2A2E37] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h4 className="font-title text-sm font-bold text-[#F5F6FA]">أذكار الصباح</h4>
                  <span className="text-xs text-[#A9ABB4] tabular-nums">(7/10)</span>
                </div>
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#1D2027] border border-[#2A2E37] text-[10.5px] font-bold">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F4B858] text-[#281800]">
                    <List className="w-3 h-3" aria-hidden="true" />
                    <span>القائمة</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[#A9ABB4]">
                    <Layers className="w-3 h-3" aria-hidden="true" />
                    <span>ذِكر بذكر</span>
                  </span>
                </div>
              </div>
              <div className="w-full h-[3px] rounded-full bg-[#2A2E37] overflow-hidden">
                <div className="h-full rounded-full bg-[#F4B858] w-[70%]" />
              </div>
            </div>

            <ul className="flex-1 divide-y divide-[#2A2E37] overflow-hidden">
              {[
                {
                  title: 'آية الكرسي',
                  body: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ...',
                  virtue: 'من قالها حين يصبح أُجير من الجن حتى يمسي',
                  rem: '1',
                },
                {
                  title: 'سيد الاستغفار',
                  body: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ خَلَقْتَنِي وَأَنَا عَبْدُكَ...',
                  virtue: 'من قالها موقناً بها فمات من يومه دخل الجنة',
                  rem: '1',
                },
                {
                  title: 'أصبحنا وأصبح الملك لله',
                  body: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ وَالْحَمْدُ لِلَّهِ لَا إِلَٰهَ إِلَّا اللَّهُ...',
                  virtue: 'تُقال مرة واحدة في الصباح',
                  rem: '1',
                },
              ].map((d) => (
                <li key={d.title} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <span className="font-title text-[11px] font-bold text-[#F4B858]">{d.title}</span>
                    <p className="font-quran text-[15.5px] leading-[1.65] text-[#F5F6FA] line-clamp-2">
                      {d.body}
                    </p>
                    <span className="text-[10px] text-[#A9ABB4] truncate">{d.virtue}</span>
                  </div>
                  <span className="w-10 h-10 rounded-full border-[3px] border-[#2A2E37] flex items-center justify-center font-display text-xs font-bold text-[#F5F6FA] shrink-0">
                    {d.rem}
                  </span>
                </li>
              ))}
            </ul>

            <div className="px-4 py-2 border-t border-[#2A2E37] bg-[#181B22]/50 flex items-center justify-between text-[11px] font-semibold text-[#A9ABB4]">
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>عرض المكتمل (7)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>تصفير القسم</span>
              </span>
            </div>
          </section>

          <PhoneBottomNav active="adhkar" />
        </div>
      );

    /* 13. TASBIH 2D DIAL SCREEN — exact 1:1 mirror of AdhkarScreen.tsx + RealisticTasbih.tsx */
    case 'adhkar':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col px-4 pt-4 pb-20 gap-3 overflow-hidden select-none text-start"
        >
          <header className="flex items-center justify-between gap-2 pb-2 border-b border-[#2A2E37]">
            <div className="flex items-center gap-2.5 min-w-0">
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
                <p className="text-[11px] text-[#A9ABB4] tabular-nums">تبقّى 11 ذِكراً لليوم</p>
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

          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#1D2027] border border-[#2A2E37]">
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
                    active ? 'opacity-90' : done ? 'text-[#3BC493] font-bold' : 'opacity-70'
                  }`}
                >
                  {sub}
                </span>
              </div>
            ))}
          </div>

          <div className="flex-1 rounded-3xl bg-[#191C23] border border-[#2A2E37] flex flex-col justify-between overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#2A2E37] flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1D2027] border border-[#2A2E37]">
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

            <div className="px-3.5 pt-2 grid grid-cols-3 gap-1.5">
              <div className="rounded-xl border bg-[#13221A] border-[#24523A] text-[#7CE0A6] px-1.5 py-1 text-center flex flex-col">
                <span className="font-title text-[10.5px] font-bold">سبحان الله</span>
                <span className="text-[10px] tabular-nums">33/33 ✓</span>
              </div>
              <div className="rounded-xl border bg-[#F2ECE4] border-[#F4B858] text-[#141619] px-1.5 py-1 text-center flex flex-col">
                <span className="font-title text-[10.5px] font-bold">الحمد لله</span>
                <span className="text-[10px] font-semibold tabular-nums">15/33</span>
              </div>
              <div className="rounded-xl border bg-[#181B22] border-[#2A2E37] text-[#A9ABB4] px-1.5 py-1 text-center flex flex-col">
                <span className="font-title text-[10.5px] font-bold">الله أكبر</span>
                <span className="text-[10px] tabular-nums">0/34</span>
              </div>
            </div>

            <div className="py-1 flex flex-col items-center justify-center gap-1">
              <div className="relative w-[224px] h-[224px] flex items-center justify-center">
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
                  <span className="font-quran text-base font-bold text-[#F5F6FA] leading-snug">
                    الحمد لله
                  </span>
                  <span className="mt-0.5 font-display text-[42px] leading-none font-bold text-[#F5F6FA] tabular-nums">
                    15
                  </span>
                  <span className="mt-1 text-[11px] font-bold text-[#F4B858] tabular-nums">من 33</span>
                  <span className="mt-1 text-[10px] text-[#A9ABB4]">اضغط للتسبيح</span>
                </div>
              </div>
              <span className="text-[10.5px] text-[#A9ABB4] tabular-nums">مجموع اليوم: 48 تسبيحة</span>
            </div>

            {/* Bottom 4 Color Switcher + Native Widget Row matching RealisticTasbih.tsx */}
            <div className="px-3.5 py-2 border-t border-[#2A2E37] bg-[#181B22]/60 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#A9ABB4]">
                  لون المسبحة: <span className="text-[#F5F6FA]">ذهبي</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {[
                    { hex: '#D49A34', active: true },
                    { hex: '#1F805C', active: false },
                    { hex: '#8B542B', active: false },
                    { hex: '#4576A8', active: false },
                  ].map((sw) => (
                    <span
                      key={sw.hex}
                      className={`w-6 h-6 rounded-lg inline-flex items-center justify-center border ${
                        sw.active ? 'border-[#F4B858] bg-[#F4B858]/14' : 'border-transparent'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: sw.hex }} />
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#191C23] border border-[#2A2E37] px-2.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <WidgetMosaicIcon className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden={true} />
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-[10.5px] font-bold text-[#F5F6FA] truncate">
                      إضافة ويدجت المسبحة للشاشة الرئيسية (أندرويد)
                    </span>
                    <span className="text-[9px] text-[#A9ABB4] truncate">
                      سبّح مباشرة من الشاشة الرئيسية بنقرة واحدة بدون فتح التطبيق
                    </span>
                  </div>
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

    /* 14. SETTINGS & NATIVE ANDROID WIDGETS — exact 1:1 mirror of SettingsScreen.tsx */
    case 'settings_widgets':
      return (
        <div
          dir="rtl"
          className="dark relative w-[390px] h-[786px] bg-[#10131A] text-[#F5F6FA] flex flex-col px-4 pt-4 pb-20 gap-3 overflow-hidden select-none text-start"
        >
          {/* Header matching SettingsScreen.tsx */}
          <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#2A2E37]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-[#181B22] border border-[#2A2E37] text-[#F5F6FA] shrink-0">
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="flex flex-col min-w-0">
                <h4 className="font-display text-lg font-bold text-[#F5F6FA] leading-tight">الإعدادات</h4>
                <span className="text-[10.5px] text-[#A9ABB4] truncate">
                  {city.nameAr} · الأذان الكلاسيكي · الوضع القياسي
                </span>
              </div>
            </div>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-[#181B22] border border-[#2A2E37] text-[#FFD9A3] shrink-0">
              <SunRadiantIcon className="w-4 h-4" aria-hidden={true} />
            </span>
          </header>

          {/* Fast Category Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-hidden text-[10.5px] font-bold">
            <span className="px-3 py-1.5 rounded-2xl bg-[#F4B858] text-[#281800] shrink-0">الكل</span>
            <span className="px-3 py-1.5 rounded-2xl bg-[#181B22] border border-[#2A2E37] text-[#A9ABB4] shrink-0">
              الأذان والصلاة
            </span>
            <span className="px-3 py-1.5 rounded-2xl bg-[#181B22] border border-[#2A2E37] text-[#A9ABB4] shrink-0">
              المظهر والجهاز
            </span>
          </div>

          {/* Section 1A: Prayer Reminder Modes (3 options with app_blocker first) */}
          <section className="flex flex-col gap-1.5">
            <div className="px-1 flex items-center justify-between">
              <span className="font-title text-[11px] font-bold text-[#F4B858] flex items-center gap-1.5">
                <MinaretBellIcon className="w-3.5 h-3.5" aria-hidden={true} />
                <span>أسلوب التذكير عند دخول الوقت</span>
              </span>
              <span className="text-[10px] text-[#A9ABB4]">حجب التطبيقات</span>
            </div>

            <div className="rounded-3xl bg-[#191C23] border border-[#2A2E37] divide-y divide-[#2A2E37] overflow-hidden">
              {[
                {
                  active: true,
                  Icon: ShieldSanctuaryIcon,
                  title: 'حجب جميع التطبيقات عند الفتح (موصى به)',
                  desc: 'تبقى شاشة الهاتف والمكالمات وصلاتك متاحة، وأي تطبيق آخر تفتحه ينغلق وتظهر شاشة التذكير فوقه.',
                },
                {
                  active: false,
                  Icon: PrayerLockIcon,
                  title: 'التركيز المطلق (قفل الهاتف بالكامل)',
                  desc: 'تظهر شاشة التذكير فوق الهاتف بأكمله ولا تختفي إلا بعد التأكيد بأداء الصلاة.',
                },
                {
                  active: false,
                  Icon: MinaretBellIcon,
                  title: 'التذكير المتكرر (بدون حجب أو قفل)',
                  desc: 'يترك الهاتف والتطبيقات مفتوحة ويرسل تنبيهاً صوتياً متكرراً حتى تؤكد الصلاة.',
                },
              ].map((opt) => (
                <div
                  key={opt.title}
                  className={`px-3.5 py-2.5 flex items-start gap-2.5 ${opt.active ? 'bg-[#F4B858]/10' : ''}`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      opt.active
                        ? 'bg-[#F4B858] border-transparent text-[#281800]'
                        : 'border-[#2A2E37]'
                    }`}
                  >
                    {opt.active && <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />}
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-xs font-bold text-[#F5F6FA] flex items-center gap-1.5">
                      <opt.Icon className="w-3.5 h-3.5 text-[#F4B858] shrink-0" aria-hidden={true} />
                      <span>{opt.title}</span>
                    </span>
                    <span className="text-[10px] text-[#A9ABB4] leading-snug">{opt.desc}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section 1B: Muezzin Voice Compact Strip */}
          <section className="flex flex-col gap-1.5">
            <div className="px-1 flex items-center justify-between">
              <span className="font-title text-[11px] font-bold text-[#F4B858] flex items-center gap-1.5">
                <SoundWaveOnIcon className="w-3.5 h-3.5" aria-hidden={true} />
                <span>صوت المؤذن وتدرّج الصوت</span>
              </span>
              <span className="text-[10px] text-[#A9ABB4]">مكة · الحرم المكي</span>
            </div>
            <div className="rounded-2xl bg-[#191C23] border border-[#2A2E37] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="font-title text-xs font-semibold text-[#F5F6FA]">
                أذان الحرم المكي · المدينة · العفاسي · صوت مخصص
              </span>
              <span className="inline-flex items-center gap-1 rounded-xl bg-[#1D2027] px-2.5 py-1.5 text-[10.5px] font-bold text-[#F5F6FA] shrink-0">
                <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>استماع</span>
              </span>
            </div>
          </section>

          {/* Section 4: Home Screen Widgets matching SettingsScreen.tsx */}
          <section className="flex flex-col gap-1.5">
            <span className="px-1 font-title text-[11px] font-bold text-[#F4B858] flex items-center gap-1.5">
              <WidgetMosaicIcon className="w-3.5 h-3.5" aria-hidden={true} />
              <span>ويدجت الشاشة الرئيسية</span>
            </span>

            <div className="rounded-3xl bg-[#191C23] border border-[#2A2E37] divide-y divide-[#2A2E37] overflow-hidden">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-xs font-bold text-[#F5F6FA]">
                    ويدجت المسبحة التفاعلي
                  </span>
                  <span className="text-[10px] text-[#A9ABB4] truncate">
                    سبّح من شاشة هاتفك بخرز دائري مع التصفير وتبديل الذكر
                  </span>
                </div>
                <span className="shrink-0 rounded-xl bg-[#F4B858] text-[#281800] px-3 py-1.5 text-[11px] font-bold">
                  إضافة
                </span>
              </div>

              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-xs font-semibold text-[#F5F6FA]">
                    ويدجت مواقيت الصلاة الدائري
                  </span>
                  <span className="text-[10px] text-[#A9ABB4] truncate">
                    يعرض الصلاة القادمة والوقت المتبقي على الشاشة الرئيسية
                  </span>
                </div>
                <span className="shrink-0 rounded-xl bg-[#1D2027] border border-[#2A2E37] text-[#F5F6FA] px-3 py-1.5 text-[11px] font-bold">
                  إضافة
                </span>
              </div>
            </div>
          </section>

          <PhoneBottomNav active="settings" />
        </div>
      );
  }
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
  const [activeId, setActiveId] = useState<ShowcaseScreenId>('splash');
  const [captureScreenId, setCaptureScreenId] = useState<ShowcaseScreenId | null>(null);
  const [downloadingSingle, setDownloadingSingle] = useState(false);
  const [batchState, setBatchState] = useState<{ current: number; total: number } | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const captureHostRef = useRef<HTMLDivElement | null>(null);

  const activeIndex = SHOWCASE_SCREENS.findIndex((s) => s.id === activeId);
  const activeScreen = SHOWCASE_SCREENS[activeIndex] ?? SHOWCASE_SCREENS[0];

  const handleCycle = (dir: 'prev' | 'next') => {
    const nextIdx =
      dir === 'next'
        ? (activeIndex + 1) % SHOWCASE_SCREENS.length
        : (activeIndex - 1 + SHOWCASE_SCREENS.length) % SHOWCASE_SCREENS.length;
    setActiveId(SHOWCASE_SCREENS[nextIdx].id);
  };

  const waitFrames = () =>
    new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

  const triggerPngDownload = (dataUrl: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const captureScreenPng = async (screen: ShowcaseScreenMeta): Promise<string> => {
    setCaptureScreenId(screen.id);
    await waitFrames();
    await new Promise((r) => setTimeout(r, 90));
    const el = captureHostRef.current;
    if (!el) throw new Error('Capture stage unavailable');
    return toPng(el, {
      width: 390,
      height: 786,
      pixelRatio: 2,
      cacheBust: false,
      skipFonts: true,
      backgroundColor: '#10131A',
    });
  };

  const handleDownloadSingle = async () => {
    if (downloadingSingle || batchState) return;
    setDownloadingSingle(true);
    setDownloadNote(null);
    try {
      const dataUrl = await captureScreenPng(activeScreen);
      triggerPngDownload(dataUrl, `salat-${activeScreen.fileSlug}.png`);
      setDownloadNote(`تم تنزيل لقطة «${activeScreen.shortLabelAr}» بجودة 780×1572 ✓`);
    } catch {
      setDownloadNote('تعذّر تصدير هذه اللقطة، أعد المحاولة.');
    } finally {
      setCaptureScreenId(null);
      setDownloadingSingle(false);
    }
  };

  const handleDownloadAll = async () => {
    if (downloadingSingle || batchState) return;
    setDownloadNote(null);
    setBatchState({ current: 0, total: SHOWCASE_SCREENS.length });
    try {
      for (let i = 0; i < SHOWCASE_SCREENS.length; i++) {
        const screen = SHOWCASE_SCREENS[i];
        setBatchState({ current: i + 1, total: SHOWCASE_SCREENS.length });
        const dataUrl = await captureScreenPng(screen);
        triggerPngDownload(dataUrl, `salat-${screen.fileSlug}.png`);
        await new Promise((r) => setTimeout(r, 220));
      }
      setDownloadNote(
        `تم تنزيل جميع اللقطات الـ ${SHOWCASE_SCREENS.length} بدقة HD للمونتاج بنجاح ✓`
      );
    } catch {
      setDownloadNote('حدث خطأ أثناء تنزيل اللقطات المتعددة، يمكنك تنزيل كل لقطة منفردة.');
    } finally {
      setCaptureScreenId(null);
      setBatchState(null);
    }
  };

  return (
    <section
      id="screenshots"
      aria-label="جميع شاشات تطبيق صلاتك من البداية للنهاية"
      className="w-full max-w-6xl mx-auto px-5 sm:px-6 py-14 sm:py-18 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37]/80"
    >
      {/* Hidden full-resolution 390x786 stage for crystal-sharp 780x1572 PNG export */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-9999px',
          top: 0,
          width: 390,
          height: 786,
          pointerEvents: 'none',
          overflow: 'hidden',
          zIndex: -1,
        }}
      >
        <div ref={captureHostRef} className="dark" style={{ width: 390, height: 786 }}>
          {captureScreenId ? (
            <ExactMobileScreen
              screenId={captureScreenId}
              city={city}
              now={now}
              schedule={schedule}
              hadithPreview={hadithPreview}
            />
          ) : null}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <span className="text-xs font-semibold tracking-wide text-[#805600] dark:text-[#F4B858] block mb-2">
            من شاشة البداية إلى الإعدادات والويدجت — {SHOWCASE_SCREENS.length} شاشة حقيقية مطابقة للتطبيق
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
            جميع لقطات وشاشات تطبيق صلاتك (نسخة طبق الأصل)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={downloadingSingle || Boolean(batchState)}
            onClick={() => void handleDownloadAll()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D3038] dark:bg-[#F4B858] text-[#EFF0FA] dark:text-[#281800] px-4 py-2.5 min-h-[44px] text-xs font-bold shadow-sm hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            {batchState ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {batchState
                ? `جارٍ التحميل (${batchState.current}/${batchState.total})...`
                : `تحميل كل اللقطات (${SHOWCASE_SCREENS.length} PNG)`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleCycle('prev')}
            aria-label="الشاشة السابقة"
            className="w-11 h-11 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] inline-flex items-center justify-center hover:border-[#F4B858] transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="text-xs font-medium text-[#504537] dark:text-[#A9ABB4] tabular-nums px-1.5">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Scrollable Full Selector List (All 14 Screens in order) */}
        <div className="lg:col-span-6 flex flex-col gap-2.5 max-h-[660px] overflow-y-auto pe-1">
          {SHOWCASE_SCREENS.map((item) => {
            const isSelected = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                className={`relative text-start rounded-2xl p-4 border transition-[transform,background-color,border-color] duration-200 active:scale-[0.99] shrink-0 ${
                  isSelected
                    ? 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#F4B858] shadow-[0_8px_24px_rgba(244,184,88,0.12)]'
                    : 'bg-transparent border-[#D4C4B1]/80 dark:border-[#2A2E37]/80 hover:bg-[#F2F3FD]/70 dark:hover:bg-[#191C23]/60 hover:border-[#F4B858]/40'
                }`}
              >
                <div className="flex items-start gap-3">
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
                    <h3 className="font-title text-sm sm:text-base font-bold text-[#191C23] dark:text-[#F5F6FA] mb-1">
                      {item.titleAr}
                    </h3>
                    <p className="font-body text-xs leading-[1.65] text-[#504537] dark:text-[#A9ABB4]">
                      {item.subtitleAr}
                    </p>
                    {isSelected && (
                      <p className="mt-2 text-[11px] font-medium text-[#805600] dark:text-[#FFD9A3] animate-tab-enter">
                        {item.highlightAr}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Exact Scaled 1:1 Android Device Frame + Single & Quick Switcher */}
        <div className="lg:col-span-6 flex flex-col items-center gap-4 relative lg:sticky lg:top-6">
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
                className="dark animate-tab-enter"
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
                <ExactMobileScreen
                  screenId={activeScreen.id}
                  city={city}
                  now={now}
                  schedule={schedule}
                  hadithPreview={hadithPreview}
                />
              </div>
            </div>
          </div>

          {/* Direct HD Download Button for Current Screen */}
          <div className="w-full max-w-md flex flex-col items-center gap-2 relative z-10">
            <button
              type="button"
              disabled={downloadingSingle || Boolean(batchState)}
              onClick={() => void handleDownloadSingle()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#F4B858]/45 text-[#191C23] dark:text-[#FFD9A3] px-4 py-3 min-h-[46px] text-xs font-bold hover:border-[#F4B858] disabled:opacity-60 transition-colors"
            >
              {downloadingSingle ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
              )}
              <span>
                تحميل هذه الشاشة ({activeScreen.num} · {activeScreen.shortLabelAr}) بدقة عالية PNG
              </span>
            </button>
            {downloadNote && (
              <p className="text-[11px] font-semibold text-[#805600] dark:text-[#FFD9A3] text-center">
                {downloadNote}
              </p>
            )}
          </div>

          {/* Quick Pills Grid for All 14 Screens */}
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 w-full max-w-md relative z-10">
            {SHOWCASE_SCREENS.map((item) => {
              const active = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.titleAr}
                  onClick={() => setActiveId(item.id)}
                  className={`relative py-2 px-1 min-h-[38px] rounded-xl border text-[10px] font-title font-semibold transition-[background-color,color,border-color] duration-150 text-center truncate ${
                    active
                      ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F4B858] dark:text-[#281800] border-transparent shadow-sm'
                      : 'bg-[#F2F3FD] dark:bg-[#191C23] text-[#504537] dark:text-[#A9ABB4] border-[#D4C4B1] dark:border-[#2A2E37] hover:border-[#F4B858]/50'
                  }`}
                >
                  <span className="relative z-10">{item.num}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
