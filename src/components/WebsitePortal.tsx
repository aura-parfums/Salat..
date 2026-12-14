import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Megaphone,
  Smartphone,
  X,
} from 'lucide-react';
import {
  CrescentMoonIcon,
  HadithScrollIcon,
  KaabaQiblaIcon,
  MihrabPinIcon,
  MinaretBellIcon,
  MushafBookIcon,
  ShieldSanctuaryIcon,
  SunRadiantIcon,
  TasbihBeadsIcon,
  WidgetMosaicIcon,
} from './SalatIcons';
import { CityLocation } from '../data/cities';
import { HadithItem } from '../data/hadiths';
import { DailyPrayerSchedule, getCurrentMosqueImage } from '../utils/prayerService';
import { AppScreenshotsGallery } from './AppScreenshotsGallery';
import { usePWAInstall } from './PWAInstallBanner';
import {
  DEFAULT_RELEASES_GITHUB_REPO,
  fetchGithubReleaseDirect,
  getDirectGithubApkUrl,
  getSavedGithubRepo,
} from '../utils/appUpdater';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import appEmblemImg from '../assets/images/salat_app_icon_v2_1797088717521.jpg';

const SUPABASE_API_ENDPOINT = 'https://favwbudzhsblilrujtcw.supabase.co/functions/v1/salat-api';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vfGYCB7UIndhht__iKYMRg_vw7wbLyH';
const fetchSupabaseApi = (path: string): Promise<Response> =>
  fetch(`${SUPABASE_API_ENDPOINT}?path=${encodeURIComponent(path)}`, {
    headers: { Accept: 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY },
  });

const CLIENT_ENV_APK_URL =
  ((import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined) ?? '').trim();

interface ApkMeta {
  available: boolean;
  source?: 'github' | 'local' | 'env' | 'custom' | 'none';
  downloadUrl: string | null;
  directGithubUrl?: string | null;
  version: string;
  minAndroid: string;
  sizeLabel: string;
  githubRepo?: string;
}

interface WebsitePortalProps {
  city: CityLocation;
  now: Date;
  schedule: DailyPrayerSchedule;
  currentHadith: HadithItem;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
  onOpenHadith: () => void;
  onEnterMobileAppPreview: () => void;
  onOpenPromoStudio?: () => void;
  onOpenBugReport?: () => void;
  onSecretLabTrigger?: () => void;
}

const APP_FEATURES = [
  {
    Icon: MinaretBellIcon,
    title: 'أذان دقيق وقفل تركيز اختياري',
    body: 'يعمل الأذان في وقته حتى والشاشة مطفئة مع خيار التدرج الصوتي للفجر، وقفل التركيز أو التذكير المتكرر حتى تؤكد صلاتك.',
  },
  {
    Icon: MushafBookIcon,
    title: 'المصحف العثماني وتلاوة الخلفية',
    body: '604 صفحات كاملة بالرسم العثماني للقراءة بلا إنترنت، مع تلاوة لستة قرّاء تتوقف تلقائياً عند دخول وقت الصلاة.',
  },
  {
    Icon: TasbihBeadsIcon,
    title: 'أذكار يومية ومسبحة دائرية',
    body: 'أذكار الصباح والمساء وبعد الصلاة يختفي مكتملها تلقائياً لتصفو الصفحة، مع مسبحة ٣٣/٣٣/٣٤ وتسبيح مفتوح.',
  },
  {
    Icon: KaabaQiblaIcon,
    title: 'بوصلة القبلة وسلسلة الالتزام',
    body: 'تحديد دقيق لاتجاه القبلة لمدينتك، وسلسلة التزام يومية مع أوسمة تحفيزية ومشاركة الآيات والأحاديث كصور.',
  },
  {
    Icon: WidgetMosaicIcon,
    title: 'ويدجت الشاشة الرئيسية للأندرويد',
    body: 'ويدجت المسبحة التفاعلي للتسبيح بنقرة واحدة من خارج التطبيق، وويدجت دائري لمعرفة الصلاة القادمة مباشرة.',
  },
  {
    Icon: ShieldSanctuaryIcon,
    title: 'خفيف ومجاني بلا إعلانات',
    body: 'مصمم بأداء سريع وسلس على الهواتف المتوسطة والضعيفة مع دعم كامل للوضعين الليلي والنهاري دون أي اشتراكات.',
  },
];

export const WebsitePortal: React.FC<WebsitePortalProps> = ({
  city,
  now,
  schedule,
  currentHadith,
  theme,
  onToggleTheme,
  onOpenCityPicker,
  onOpenHadith,
  onEnterMobileAppPreview,
  onOpenPromoStudio,
  onOpenBugReport,
  onSecretLabTrigger,
}) => {
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const heroMosque = getCurrentMosqueImage(schedule, now);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [heroMosque.src]);

  const defaultGithubRepo = getSavedGithubRepo() || DEFAULT_RELEASES_GITHUB_REPO;
  const directGithubLatestUrl = getDirectGithubApkUrl(defaultGithubRepo);

  const [announcementText, setAnnouncementText] = useState('');
  const [apkMeta, setApkMeta] = useState<ApkMeta>({
    available: true,
    source: CLIENT_ENV_APK_URL ? 'env' : 'github',
    downloadUrl: CLIENT_ENV_APK_URL || directGithubLatestUrl,
    directGithubUrl: directGithubLatestUrl,
    version: '',
    minAndroid: 'Android 7.0+',
    sizeLabel: 'APK مباشر',
    githubRepo: defaultGithubRepo,
  });
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const brandTapCountRef = useRef(0);
  const brandTapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (brandTapTimerRef.current) {
        window.clearTimeout(brandTapTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadPublicConfig = async () => {
      try {
        const [metaRes, siteRes] = await Promise.all([
          fetchSupabaseApi('/api/v1/apk-meta').catch(() => null),
          fetchSupabaseApi('/api/v1/site-config').catch(() => null),
        ]);

        if (active && siteRes?.ok) {
          const siteRaw = (await siteRes.text()).replace(/^\uFEFF/, '').trim();
          if (siteRaw.startsWith('{')) {
            const siteData = JSON.parse(siteRaw) as { announcementText?: string };
            if (typeof siteData.announcementText === 'string') {
              setAnnouncementText(siteData.announcementText.trim());
            }
          }
        }

        if (active && metaRes?.ok) {
          const raw = (await metaRes.text()).replace(/^\uFEFF/, '').trim();
          if (raw.startsWith('{')) {
            const data = JSON.parse(raw) as ApkMeta;
            const repoToUse = data.githubRepo || defaultGithubRepo;
            if (data.available && (data.directGithubUrl || data.downloadUrl)) {
              setApkMeta({
                ...data,
                downloadUrl: data.downloadUrl || data.directGithubUrl || getDirectGithubApkUrl(repoToUse),
                directGithubUrl: data.directGithubUrl || data.downloadUrl || getDirectGithubApkUrl(repoToUse),
                githubRepo: repoToUse,
              });
              if (data.version) return;
            }
          }
        }

        // Direct fallback for static deployments (e.g. Vercel) without Express API routes
        const directMeta = await fetchGithubReleaseDirect(defaultGithubRepo);
        if (active && directMeta) {
          setApkMeta({
            available: true,
            source: CLIENT_ENV_APK_URL ? 'env' : 'github',
            downloadUrl: CLIENT_ENV_APK_URL || directMeta.downloadUrl,
            directGithubUrl: directMeta.downloadUrl,
            version: directMeta.version,
            minAndroid: 'Android 7.0+',
            sizeLabel: directMeta.sizeLabel,
            githubRepo: directMeta.githubRepo,
          });
        }
      } catch {
        // Keep guaranteed direct GitHub Releases download URL silently
      }
    };

    void loadPublicConfig();
    return () => {
      active = false;
    };
  }, [defaultGithubRepo]);

  const handleBrandTap = () => {
    if (onSecretLabTrigger) {
      brandTapCountRef.current += 1;
      if (brandTapTimerRef.current) {
        window.clearTimeout(brandTapTimerRef.current);
      }
      if (brandTapCountRef.current >= 5) {
        brandTapCountRef.current = 0;
        onSecretLabTrigger();
        return;
      }
      brandTapTimerRef.current = window.setTimeout(() => {
        brandTapCountRef.current = 0;
      }, 1500);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadClick = () => {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    const targetUrl = apkMeta.downloadUrl || apkMeta.directGithubUrl || directGithubLatestUrl;
    if (targetUrl) {
      const link = document.createElement('a');
      link.href = targetUrl;
      link.rel = 'noopener noreferrer';
      if (targetUrl.startsWith('/')) {
        link.download = `Salat-${apkMeta.version ? `v${apkMeta.version}` : 'latest'}.apk`;
      }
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
      {/* Optional Announcement Banner */}
      {announcementText && (
        <div className="bg-[#191C23] dark:bg-[#1B202C] text-[#F5F6FA] border-b border-[#F4B858]/30 px-4 py-2 text-center text-xs font-medium flex items-center justify-center gap-2">
          <Megaphone className="w-3.5 h-3.5 text-[#F4B858] shrink-0" aria-hidden="true" />
          <span>{announcementText}</span>
        </div>
      )}

      {/* Clean Sticky Landing Header */}
      <header className="sticky top-0 z-40 border-b border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD]/[0.98] dark:bg-[#10131A]/[0.98]">
        <div className="max-w-5xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={handleBrandTap}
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

          <nav aria-label="أقسام الصفحة" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {[
              { href: '#prayers', label: 'المواقيت' },
              { href: '#features', label: 'المميزات' },
              { href: '#screenshots', label: 'شاشات التطبيق' },
              { href: '#download', label: 'التحميل' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="py-2 text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] hover:underline underline-offset-8 decoration-[#F4B858] decoration-2 transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onEnterMobileAppPreview}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] px-3.5 py-2 min-h-[40px] text-xs font-semibold hover:border-[#F4B858] transition-colors whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
              <span>معاينة التطبيق</span>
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

      <main className="flex-1 w-full">
        {/* HERO SECTION */}
        <section className="border-b border-[#D4C4B1]/50 dark:border-[#2A2E37]/80">
          <div className="max-w-5xl mx-auto px-5 sm:px-6 py-10 sm:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-6 flex flex-col items-start text-start">
                <span className="text-xs sm:text-sm font-semibold text-[#805600] dark:text-[#F4B858] mb-2.5">
                  {apkMeta.version
                    ? `تطبيق صلاتك للأندرويد · الإصدار ${apkMeta.version}`
                    : 'تطبيق صلاتك للأندرويد · الإصدار الرسمي الأحدث'}
                </span>

                <h1 className="font-display text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.22] font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
                  صلاتك في وقتها، بهدوء وبساطة
                </h1>

                <p className="mt-4 max-w-xl font-body text-base leading-[1.85] text-[#504537] dark:text-[#A9ABB4]">
                  أذان دقيق يعمل حتى عند إطفاء الشاشة، مصحف كامل بالرسم العثماني، أذكار يختفي مكتملها تلقائياً مع مسبحة دائرية، وويدجت للشاشة الرئيسية — مجاني بلا إعلانات.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleDownloadClick}
                    className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#F4B858] text-[#281800] px-6 py-3.5 min-h-[50px] text-sm sm:text-base font-bold hover:opacity-90 active:scale-[0.98] transition-[transform,opacity] w-full sm:w-auto"
                  >
                    <Download className="w-5 h-5" aria-hidden="true" />
                    <span>
                      {apkMeta.version
                        ? `تحميل للأندرويد v${apkMeta.version}`
                        : 'تحميل تطبيق الأندرويد (APK)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onEnterMobileAppPreview}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] px-5 py-3.5 min-h-[50px] text-sm font-semibold hover:border-[#F4B858] w-full sm:w-auto"
                  >
                    <Smartphone className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                    <span>معاينة وتجربة التطبيق</span>
                  </button>
                </div>

                <p className="mt-4 text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                  {apkMeta.minAndroid} · ويدجت مسبحة ومواقيت · مجاني بلا إعلانات
                </p>
              </div>

              {/* Architectural Hero Visual with Live Next Prayer Overlay */}
              <div className="lg:col-span-6">
                <div className="relative rounded-3xl overflow-hidden border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#10131A] shadow-[0_24px_60px_rgba(10,14,26,0.28)] aspect-[16/10]">
                  {!heroImgFailed ? (
                    <img
                      src={heroMosque.src}
                      alt={heroMosque.alt}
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

        {/* LIVE DAILY PRAYER TIMES & HADITH STRIP */}
        <section
          id="prayers"
          aria-label="مواقيت الصلاة اليومية"
          className="bg-[#ECEDF8]/60 dark:bg-[#131722] border-b border-[#D4C4B1] dark:border-[#2A2E37]"
        >
          <div className="max-w-5xl mx-auto px-5 sm:px-6 py-7 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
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
                <span className="text-[#504537] dark:text-[#A9ABB4]" aria-hidden="true">·</span>
                <span className="text-[#504537] dark:text-[#A9ABB4]">{schedule.gregorianDateAr}</span>
              </div>

              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                <KaabaQiblaIcon className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
                <span>اتجاه القبلة {schedule.qiblaExactDegrees.toFixed(1)}°</span>
              </span>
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
                    <div className="flex items-center justify-between gap-1 text-xs font-title font-semibold opacity-85">
                      <span>{prayer.nameAr}</span>
                      {isNext && (
                        <span className="text-[10px] font-bold text-[#F4B858] dark:text-[#805600]">
                          التالية
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-display text-base font-bold tabular-nums">
                      {prayer.formatted12h}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onOpenHadith}
              className="w-full text-start rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] hover:border-[#F4B858]/65 px-4 py-3 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <HadithScrollIcon className="w-5 h-5 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden={true} />
                <div className="min-w-0">
                  <span className="text-xs font-title font-bold text-[#805600] dark:text-[#F4B858] block">
                    حديث اليوم
                  </span>
                  <p className="text-xs sm:text-sm text-[#191C23] dark:text-[#F5F6FA] truncate">
                    {currentHadith.preview}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] shrink-0">
                قراءة الحديث
              </span>
            </button>
          </div>
        </section>

        {/* COMPLETE FEATURES OVERVIEW */}
        <section
          id="features"
          aria-label="مميزات تطبيق صلاتك"
          className="max-w-5xl mx-auto px-5 sm:px-6 py-12 sm:py-16 flex flex-col gap-8"
        >
          <div className="max-w-2xl">
            <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] block mb-2">
              كل ما تحتاجه في رفيق صلاتك اليومي
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
              مصمم للسكينة والالتزام، لا للإلهاء
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {APP_FEATURES.map(({ Icon, title, body }) => (
              <div
                key={title}
                className="rounded-3xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-5 sm:p-6 flex flex-col gap-3"
              >
                <span className="w-10 h-10 rounded-2xl bg-[#F4B858]/16 border border-[#F4B858]/35 text-[#805600] dark:text-[#F4B858] inline-flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <h3 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  {title}
                </h3>
                <p className="text-sm leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
                  {body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* REAL APP SCREENSHOTS GALLERY */}
        <AppScreenshotsGallery
          city={city}
          now={now}
          schedule={schedule}
          hadithPreview={currentHadith.preview}
        />

        {onOpenPromoStudio && (
          <div className="max-w-6xl mx-auto px-5 sm:px-6 -mt-6 mb-10">
            <div className="rounded-3xl border border-[#F4B858]/40 bg-[#F2F3FD] dark:bg-[#191C23] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-bold text-[#805600] dark:text-[#F4B858]">
                  لصنّاع المحتوى والنشر الخيري
                </span>
                <p className="font-display text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  أنشئ وحمّل فيديوهات إعلانية لتطبيق صلاتك بتعليق صوتي احترافي وشاشات حقيقية (9:16)
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPromoStudio}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F4B858] text-[#281800] px-5 py-3 min-h-[46px] text-xs sm:text-sm font-bold shrink-0 hover:opacity-90 active:scale-[0.98] transition-[transform,opacity]"
              >
                <Film className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>فتح استوديو الفيديو الإعلاني</span>
              </button>
            </div>
          </div>
        )}

        {/* FOCUSED APK DOWNLOAD CALLOUT */}
        <section
          id="download"
          aria-label="تحميل تطبيق صلاتك للأندرويد"
          className="max-w-5xl mx-auto px-5 sm:px-6 pb-16"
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
                  {apkMeta.version
                    ? `النسخة الرسمية للأندرويد · الإصدار ${apkMeta.version}`
                    : 'النسخة الرسمية للأندرويد · الإصدار الأحدث'}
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
                  {apkMeta.version
                    ? `تحميل APK (v${apkMeta.version})`
                    : 'تحميل APK للأندرويد'}
                </span>
              </button>

              <button
                type="button"
                onClick={onEnterMobileAppPreview}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#2A2E37] bg-[#191C23] text-[#F5F6FA] px-5 py-3 min-h-[46px] text-xs font-semibold hover:border-[#F4B858]/60"
              >
                <Smartphone className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                <span>معاينة التطبيق من المتصفح</span>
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
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#D4C4B1] dark:border-[#2A2E37] bg-[#ECEDF8]/65 dark:bg-[#0B0E15]">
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
              <span>معاينة التطبيق</span>
            </button>

            {onOpenPromoStudio && (
              <button
                type="button"
                onClick={onOpenPromoStudio}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] px-3 py-2 min-h-[40px] text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]"
              >
                <Film className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
                <span>استوديو الإعلانات</span>
              </button>
            )}

            {onOpenBugReport && (
              <button
                type="button"
                onClick={onOpenBugReport}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] px-3 py-2 min-h-[40px] text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]"
              >
                <AlertCircle className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
                <span>الإبلاغ عن خطأ</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Fallback Sheet when APK file isn't published yet */}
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
                <a
                  href={directGithubLatestUrl}
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F4B858] text-[#281800] py-3 min-h-[48px] text-sm font-bold"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>تحميل تطبيق الأندرويد (APK)</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setDownloadModalOpen(false);
                    onEnterMobileAppPreview();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] py-2.5 min-h-[44px] text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA]"
                >
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                  <span>معاينة التطبيق الآن</span>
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
