import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Lock,
  Megaphone,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CrescentMoonIcon,
  KaabaQiblaIcon,
  MihrabPinIcon,
  MosqueHomeIcon,
  MushafBookIcon,
  SunRadiantIcon,
  TasbihBeadsIcon,
  WidgetMosaicIcon,
} from './SalatIcons';
import { CityLocation } from '../data/cities';
import { HadithItem } from '../data/hadiths';
import { DailyPrayerSchedule, MOSQUE_IMAGES } from '../utils/prayerService';
import { AppScreenshotsGallery } from './AppScreenshotsGallery';
import { WebPrayersView } from './WebPrayersView';
import { QuranScreen } from './QuranScreen';
import { AdhkarScreen } from './AdhkarScreen';
import { QuranMiniPlayerBar } from './QuranMiniPlayerBar';
import { usePWAInstall } from './PWAInstallBanner';
import { uiSounds } from '../utils/uiSounds';
import { triggerHaptic } from '../utils/haptics';
import appEmblemImg from '../assets/images/salat_app_icon_v2_1797088717521.jpg';
import heroSanctuaryImg from '../assets/images/website_hero_sanctuary_v2_1797088716140.jpg';

const CLIENT_ENV_APK_URL =
  ((import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined) ?? '').trim();

export type WebsiteSection = 'landing' | 'prayers' | 'quran' | 'adhkar';

interface ApkMeta {
  available: boolean;
  source?: 'github' | 'local' | 'env' | 'custom' | 'none';
  downloadUrl: string | null;
  version: string;
  minAndroid: string;
  sizeLabel: string;
}

interface WebsitePortalProps {
  city: CityLocation;
  now: Date;
  schedule: DailyPrayerSchedule;
  currentHadith: HadithItem;
  theme: 'dark' | 'light';
  uiSoundsEnabled: boolean;
  onToggleUiSounds: () => void;
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
  onOpenHadith: () => void;
  onEnterMobileAppPreview: () => void;
  onOpenAdmin: () => void;
}

export const WebsitePortal: React.FC<WebsitePortalProps> = ({
  city,
  now,
  schedule,
  currentHadith,
  theme,
  uiSoundsEnabled,
  onToggleUiSounds,
  onToggleTheme,
  onOpenCityPicker,
  onOpenHadith,
  onEnterMobileAppPreview,
  onOpenAdmin,
}) => {
  const [section, setSection] = useState<WebsiteSection>('landing');
  const [visitedSections, setVisitedSections] = useState<Record<WebsiteSection, boolean>>({
    landing: true,
    prayers: false,
    quran: false,
    adhkar: false,
  });
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [announcementText, setAnnouncementText] = useState('');
  const [apkMeta, setApkMeta] = useState<ApkMeta>({
    available: Boolean(CLIENT_ENV_APK_URL),
    source: CLIENT_ENV_APK_URL ? 'env' : 'none',
    downloadUrl: CLIENT_ENV_APK_URL || null,
    version: '1.0.0',
    minAndroid: 'Android 7.0+',
    sizeLabel: '~18 MB',
  });
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    let active = true;

    const loadPublicConfig = async () => {
      try {
        const [metaRes, siteRes] = await Promise.all([
          fetch('/api/v1/apk-meta', { headers: { Accept: 'application/json' } }).catch(() => null),
          fetch('/api/v1/site-config', { headers: { Accept: 'application/json' } }).catch(() => null),
        ]);

        if (active && siteRes?.ok) {
          const siteData = (await siteRes.json()) as { announcementText?: string };
          if (typeof siteData.announcementText === 'string') {
            setAnnouncementText(siteData.announcementText.trim());
          }
        }

        if (active && metaRes?.ok) {
          const raw = (await metaRes.text()).replace(/^\uFEFF/, '').trim();
          if (raw.startsWith('{')) {
            const data = JSON.parse(raw) as ApkMeta;
            if (data.available && data.downloadUrl) {
              setApkMeta(data);
              return;
            }
            if (CLIENT_ENV_APK_URL) {
              setApkMeta({
                ...data,
                available: true,
                source: 'env',
                downloadUrl: CLIENT_ENV_APK_URL,
              });
              return;
            }
            setApkMeta(data);
          }
        }
      } catch {
        // Fallback to static build config silently
      }
    };

    void loadPublicConfig();
    return () => {
      active = false;
    };
  }, []);

  const navigateTo = (target: WebsiteSection) => {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    setVisitedSections((prev) => (prev[target] ? prev : { ...prev, [target]: true }));
    setSection(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToDownload = () => {
    if (section !== 'landing') {
      setSection('landing');
      window.setTimeout(() => {
        document.getElementById('download')?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    } else {
      document.getElementById('download')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleDownloadClick = () => {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    if (apkMeta.available && apkMeta.downloadUrl) {
      const link = document.createElement('a');
      link.href = apkMeta.downloadUrl;
      link.download = `Salat-v${apkMeta.version}.apk`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }
    setDownloadModalOpen(true);
  };

  useEffect(() => {
    if (!downloadModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDownloadModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [downloadModalOpen]);

  return (
    <div className="min-h-screen w-full bg-[#F9F9FF] dark:bg-[#10131A] text-[#191C23] dark:text-[#F5F6FA] flex flex-col">
      {/* Optional Admin Announcement Banner */}
      {announcementText && (
        <div className="bg-[#191C23] dark:bg-[#1B202C] text-[#F5F6FA] border-b border-[#F4B858]/30 px-4 py-2 text-center text-xs font-medium flex items-center justify-center gap-2">
          <Megaphone className="w-3.5 h-3.5 text-[#F4B858] shrink-0" aria-hidden="true" />
          <span>{announcementText}</span>
        </div>
      )}

      {/* Clean 3-Zone Top Header */}
      <header className="sticky top-0 z-40 border-b border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD]/[0.98] dark:bg-[#10131A]/[0.98]">
        <div className="max-w-5xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => navigateTo('landing')}
            className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] rounded-lg"
          >
            {!emblemFailed ? (
              <img
                src={appEmblemImg}
                alt="أيقونة تطبيق صلاتك"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="w-9 h-9 rounded-xl object-cover border border-[#D4C4B1]/50 dark:border-[#F4B858]/35 shrink-0"
              />
            ) : (
              <span className="w-9 h-9 rounded-xl bg-[#191C23] border border-[#F4B858]/40 inline-flex items-center justify-center text-[#F4B858] font-display font-bold text-sm">
                ص
              </span>
            )}
            <span className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] whitespace-nowrap shrink-0">
              صلاتك
            </span>
          </button>

          <nav aria-label="التنقل الرئيسي للموقع" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'landing', label: 'التطبيق' },
                { id: 'prayers', label: 'المواقيت' },
                { id: 'quran', label: 'المصحف' },
                { id: 'adhkar', label: 'الأذكار' },
              ] as Array<{ id: WebsiteSection; label: string }>
            ).map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#191C23] dark:text-[#F5F6FA] font-semibold'
                      : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#F4B858]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onEnterMobileAppPreview}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] px-3.5 py-2 min-h-[40px] text-xs font-semibold hover:border-[#F4B858] transition-colors whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
              <span>دخول للتطبيق</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadClick}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2 min-h-[40px] text-xs sm:text-sm font-bold hover:opacity-90 active:scale-[0.97] transition-[transform,opacity] whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>تحميل APK</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Views */}
      <main className="flex-1 w-full">
        {/* VIEW 1: Calm, Simplified Landing Showcase */}
        <div className={section === 'landing' ? 'block' : 'hidden'}>
          {/* HERO SECTION */}
          <section className="border-b border-[#D4C4B1]/50 dark:border-[#2A2E37]/80">
            <div className="max-w-5xl mx-auto px-5 sm:px-6 py-10 sm:py-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-6 flex flex-col items-start text-start">
                  <span className="text-xs sm:text-sm font-semibold text-[#805600] dark:text-[#F4B858] mb-2.5">
                    تطبيق صلاتك للأندرويد · الإصدار {apkMeta.version}
                  </span>

                  <h1 className="font-display text-[clamp(2rem,3.6vw,3rem)] leading-[1.22] font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
                    صلاتك في وقتها، بهدوء وبساطة
                  </h1>

                  <p className="mt-4 max-w-xl font-body text-base leading-[1.85] text-[#504537] dark:text-[#A9ABB4]">
                    أذان دقيق يعمل حتى عند إطفاء الشاشة، مصحف كامل بالرسم العثماني، أذكار يختفي مكتملها تلقائياً، وويدجت للشاشة الرئيسية — بلا إعلانات.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={onEnterMobileAppPreview}
                      className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#F4B858] text-[#281800] px-6 py-3.5 min-h-[50px] text-sm sm:text-base font-bold hover:opacity-90 active:scale-[0.98] transition-[transform,opacity] w-full sm:w-auto"
                    >
                      <Smartphone className="w-5 h-5" aria-hidden="true" />
                      <span>دخول للتطبيق</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadClick}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] px-5 py-3.5 min-h-[50px] text-sm font-semibold hover:border-[#F4B858] w-full sm:w-auto"
                    >
                      <Download className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                      <span>
                        {apkMeta.available
                          ? `تحميل الأندرويد v${apkMeta.version}`
                          : 'تحميل نسخة الأندرويد (APK)'}
                      </span>
                    </button>
                  </div>

                  <p className="mt-4 text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                    {apkMeta.minAndroid} · ويدجت مسبحة ومواقيت · مجاني بلا إعلانات
                  </p>
                </div>

                {/* New Architectural Hero Visual with Live Next Prayer Overlay */}
                <div className="lg:col-span-6">
                  <div className="relative rounded-3xl overflow-hidden border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#10131A] shadow-[0_24px_60px_rgba(10,14,26,0.28)] aspect-[16/10]">
                    {!heroImgFailed ? (
                      <img
                        src={heroSanctuaryImg}
                        alt="مسجد هادئ وقت الغروب"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#191C23] via-[#281800] to-[#10131A]" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0D1017] via-[#0D1017]/40 to-transparent" />

                    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex items-end justify-between gap-4 text-[#F5F6FA]">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#F4B858]">
                          الصلاة القادمة في {city.nameAr}
                        </span>
                        <div className="flex items-baseline gap-2.5">
                          <span className="font-display text-2xl sm:text-3xl font-bold">
                            {schedule.nextPrayer.nameAr}
                          </span>
                          <span className="font-display text-lg font-bold text-[#FFD9A3] tabular-nums">
                            {schedule.nextPrayer.formatted12h}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <img
                          src={appEmblemImg}
                          alt="شعار صلاتك"
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-2xl object-cover border border-[#F4B858]/45 shadow-lg"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* LIVE PRAYER TIMES BAR */}
          <section
            aria-label="مواقيت الصلاة اليومية المختصرة"
            className="bg-[#ECEDF8]/60 dark:bg-[#131722] border-b border-[#D4C4B1] dark:border-[#2A2E37]"
          >
            <div className="max-w-5xl mx-auto px-5 sm:px-6 py-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <button
                    type="button"
                    onClick={onOpenCityPicker}
                    className="inline-flex items-center gap-1.5 font-title font-bold text-[#805600] dark:text-[#F4B858] hover:underline"
                  >
                    <MihrabPinIcon className="w-[18px] h-[18px]" aria-hidden={true} />
                    <span>مواقيت {city.nameAr} اليوم</span>
                  </button>
                  <span className="text-[#504537] dark:text-[#A9ABB4]" aria-hidden="true">·</span>
                  <span className="text-[#504537] dark:text-[#A9ABB4]">{schedule.hijriDateAr}</span>
                </div>

                <button
                  type="button"
                  onClick={() => navigateTo('prayers')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#805600] dark:text-[#F4B858] hover:underline"
                >
                  <span>القبلة والمواقيت كاملة</span>
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {schedule.prayers.map((prayer) => {
                  const isNext = prayer.id === schedule.nextPrayer.id;
                  return (
                    <div
                      key={prayer.id}
                      className={`rounded-2xl px-4 py-3 border ${
                        isNext
                          ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] border-[#F4B858]'
                          : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1] dark:border-[#2A2E37]'
                      }`}
                    >
                      <div className="text-xs font-title font-semibold opacity-80">
                        {prayer.nameAr}
                      </div>
                      <div className="mt-1 font-display text-base font-bold tabular-nums">
                        {prayer.formatted12h}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3 SIMPLE PILLARS + ANDROID WIDGETS HIGHLIGHT */}
          <section className="max-w-5xl mx-auto px-5 sm:px-6 py-12 sm:py-14 flex flex-col gap-6">
            <h2 className="font-display text-2xl font-bold text-[#191C23] dark:text-[#F5F6FA]">
              بسيط في يومك، دقيق في صلاتك
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  num: '٠١',
                  title: 'أذان يعمل والشاشة مطفئة',
                  body: 'يصدح الأذان في وقته مع خيار قفل التركيز أو التذكير المتكرر حتى تؤكد أداء صلاتك.',
                },
                {
                  num: '٠٢',
                  title: 'مصحف وأذكار سهلة',
                  body: 'مصحف المدينة للاستماع والقراءة دون إنترنت، وأذكار يختفي ما أتممته تلقائياً لتصفو الصفحة.',
                },
                {
                  num: '٠٣',
                  title: 'تخصيص الألوان بالكامل',
                  body: 'اختر ألوانك الخاصة أو بدّل بين الوضعين الليلي والنهاري وتفعيل الوضع الخفيف.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="rounded-3xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-5 flex flex-col gap-2"
                >
                  <span className="font-display text-lg font-bold text-[#805600] dark:text-[#F4B858]">
                    {step.num}
                  </span>
                  <h3 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>

            {/* Android Home Screen Widgets Discovery Card */}
            <div className="rounded-3xl border border-[#F4B858]/40 bg-[#F2F3FD] dark:bg-[#161B26] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <span className="w-11 h-11 rounded-2xl bg-[#F4B858]/15 border border-[#F4B858]/35 text-[#805600] dark:text-[#F4B858] flex items-center justify-center shrink-0">
                  <WidgetMosaicIcon className="w-5 h-5" aria-hidden={true} />
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                    يتضمن التطبيق ويدجت (Widgets) للشاشة الرئيسية للأندرويد
                  </h3>
                  <p className="text-xs sm:text-sm text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                    أضف <strong>ويدجت المسبحة التفاعلي</strong> للتسبيح من خارج التطبيق، أو{' '}
                    <strong>ويدجت مواقيت الصلاة الدائري</strong> لمعرفة الصلاة القادمة مباشرة على شاشة هاتفك الرئيسية.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadClick}
                className="shrink-0 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2.5 min-h-[44px] text-xs font-bold hover:opacity-90"
              >
                جرّب في الأندرويد
              </button>
            </div>
          </section>

          {/* APP SCREENSHOTS GALLERY */}
          <AppScreenshotsGallery
            city={city}
            now={now}
            schedule={schedule}
            hadithPreview={currentHadith.preview}
          />

          {/* CLEAN APK DOWNLOAD CALLOUT */}
          <section
            id="download"
            aria-label="تحميل تطبيق صلاتك للأندرويد"
            className="max-w-5xl mx-auto px-5 sm:px-6 pb-14"
          >
            <div className="rounded-3xl bg-[#10131A] text-[#F5F6FA] border border-[#F4B858]/35 p-6 sm:p-9 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <img
                  src={appEmblemImg}
                  alt="شعار تطبيق صلاتك"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border border-[#F4B858]/40 shrink-0 hidden sm:block"
                />
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#FFD9A3]">
                    النسخة الرسمية للأندرويد · الإصدار {apkMeta.version}
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F6FA]">
                    حمّل تطبيق صلاتك على هاتفك
                  </h2>
                  <p className="text-sm text-[#A9ABB4] leading-relaxed max-w-xl">
                    يعمل بالأذان والتنبيهات في الخلفية مع ويدجت المسبحة والصلوات للشاشة الرئيسية، مع تحديث تلقائي داخل التطبيق فور صدور أي نسخة جديدة.
                  </p>
                  {apkMeta.available && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400 pt-0.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>متاح للتحميل المباشر ({apkMeta.sizeLabel})</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadClick}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F4B858] text-[#281800] px-6 py-3.5 min-h-[50px] text-sm font-bold hover:opacity-90 active:scale-[0.98] transition-[transform,opacity]"
                >
                  <Download className="w-5 h-5" aria-hidden="true" />
                  <span>
                    {apkMeta.available
                      ? `تحميل APK (v${apkMeta.version})`
                      : 'تحميل تطبيق الأندرويد'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onEnterMobileAppPreview}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#2A2E37] bg-[#191C23] text-[#F5F6FA] px-5 py-3 min-h-[46px] text-xs font-semibold hover:border-[#F4B858]/60"
                >
                  <Sparkles className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                  <span>دخول للتطبيق من المتصفح</span>
                </button>

                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#F4B858]/40 bg-[#F4B858]/10 text-[#FFD9A3] px-4 py-2.5 min-h-[42px] text-xs font-bold"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>تثبيت نسخة الويب</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* VIEW 2: Web Prayer Times */}
        {visitedSections.prayers && (
          <div className={section === 'prayers' ? 'block animate-tab-enter' : 'hidden'}>
            <WebPrayersView
              city={city}
              now={now}
              schedule={schedule}
              currentHadith={currentHadith}
              onOpenCityPicker={onOpenCityPicker}
              onOpenHadith={onOpenHadith}
              onRequestDownloadApp={scrollToDownload}
            />
          </div>
        )}

        {/* VIEW 3: Full Quran Mushaf */}
        {visitedSections.quran && (
          <div className={section === 'quran' ? 'block animate-tab-enter' : 'hidden'}>
            <QuranScreen
              celestialPeriod={schedule.celestialPeriod}
              cityNameAr={city.nameAr}
              theme={theme}
              onToggleTheme={onToggleTheme}
              onOpenCityPicker={onOpenCityPicker}
            />
          </div>
        )}

        {/* VIEW 4: Full Adhkar & Tasbih */}
        {visitedSections.adhkar && (
          <div className={section === 'adhkar' ? 'block animate-tab-enter' : 'hidden'}>
            <AdhkarScreen
              todayDateKey={schedule.localDateKey}
              celestialPeriod={schedule.celestialPeriod}
              heroImageSrc={MOSQUE_IMAGES[schedule.celestialPeriod]}
              cityNameAr={city.nameAr}
              theme={theme}
              uiSoundsEnabled={uiSoundsEnabled}
              onToggleUiSounds={onToggleUiSounds}
              onToggleTheme={onToggleTheme}
              onOpenCityPicker={onOpenCityPicker}
            />
          </div>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#D4C4B1] dark:border-[#2A2E37] bg-[#ECEDF8]/65 dark:bg-[#0B0E15] pb-24 md:pb-8">
        <div className="max-w-5xl mx-auto px-5 sm:px-6 py-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="font-display text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
              صلاتك
            </div>
            <p className="mt-0.5 text-xs text-[#504537] dark:text-[#A9ABB4]">
              للمواقيت والأذكار والقرآن الكريم — مجاني بلا إعلانات.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={onOpenCityPicker}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] px-3 py-2 min-h-[40px] text-[#191C23] dark:text-[#F5F6FA]"
            >
              <MihrabPinIcon className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
              <span>{city.nameAr}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] px-3 py-2 min-h-[40px] text-[#191C23] dark:text-[#F5F6FA]"
            >
              {theme === 'dark' ? (
                <>
                  <SunRadiantIcon className="w-4 h-4 text-[#F4B858]" aria-hidden={true} />
                  <span>الوضع النهاري</span>
                </>
              ) : (
                <>
                  <CrescentMoonIcon className="w-4 h-4 text-[#805600]" aria-hidden={true} />
                  <span>الوضع الليلي</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onEnterMobileAppPreview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] px-3 py-2 min-h-[40px] text-[#191C23] dark:text-[#F5F6FA]"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
              <span>دخول للتطبيق</span>
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1]/70 dark:border-[#2A2E37] bg-transparent px-3 py-2 min-h-[40px] text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden={true} />
              <span>الإدارة</span>
            </button>
          </div>
        </div>
      </footer>

      <QuranMiniPlayerBar
        visible={section !== 'quran'}
        onOpenQuran={() => navigateTo('quran')}
        bottomOffsetClass="bottom-20 md:bottom-5"
      />

      {/* Mobile Compact Bottom Bar */}
      <nav
        aria-label="تنقل الموقع للهواتف"
        className="md:hidden fixed bottom-safe-dock inset-x-4 z-40 rounded-2xl bg-[#F2F3FD]/[0.98] dark:bg-[#191C23]/[0.98] border border-[#D4C4B1] dark:border-[#2A2E37] px-2 py-1.5 grid grid-cols-4 gap-1 shadow-lg"
      >
        {(
          [
            { id: 'landing', label: 'التطبيق', icon: MosqueHomeIcon },
            { id: 'prayers', label: 'المواقيت', icon: KaabaQiblaIcon },
            { id: 'quran', label: 'المصحف', icon: MushafBookIcon },
            { id: 'adhkar', label: 'الأذكار', icon: TasbihBeadsIcon },
          ] as Array<{ id: WebsiteSection; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 min-h-[46px] rounded-xl text-[11px] font-title ${
                active
                  ? 'bg-[#F4B858] text-[#281800] font-bold'
                  : 'text-[#504537] dark:text-[#A9ABB4]'
              }`}
            >
              <Icon className="w-[18px] h-[18px] mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Clean Fallback Sheet when APK file isn't published yet */}
      {downloadModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تحميل تطبيق صلاتك للأندرويد"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/72 p-3 sm:p-5 animate-backdrop-enter"
            onClick={() => setDownloadModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 text-start shadow-2xl animate-sheet-enter"
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <img
                    src={appEmblemImg}
                    alt="صلاتك"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-2xl object-cover border border-[#F4B858]/40 shrink-0"
                  />
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      نسخة الأندرويد قيد النشر
                    </h3>
                    <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                      سيتم توفير رابط تحميل APK مباشرة هنا فور صدور البناء
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDownloadModalOpen(false)}
                  aria-label="إغلاق"
                  className="w-10 h-10 rounded-full bg-[#ECEDF8] dark:bg-[#1D2027] text-[#504537] dark:text-[#A9ABB4] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <p className="text-xs sm:text-sm text-[#504537] dark:text-[#CBD0DC] leading-relaxed mb-4">
                يمكنك الدخول للتطبيق الآن عبر المتصفح وتجربة جميع الميزات (المواقيت، المصحف، الأذكار والمسبحة)، أو تثبيته على شاشة هاتفك فوراً.
              </p>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDownloadModalOpen(false);
                    onEnterMobileAppPreview();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F4B858] text-[#281800] py-3 min-h-[48px] text-sm font-bold"
                >
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                  <span>دخول للتطبيق الآن</span>
                </button>

                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={() => {
                      setDownloadModalOpen(false);
                      void install();
                    }}
                    className="w-full rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] py-2.5 min-h-[44px] text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA]"
                  >
                    تثبيت كتطبيق ويب على الهاتف
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
