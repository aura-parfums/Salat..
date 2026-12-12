import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  GitBranch,
  Link2,
  RefreshCw,
  Smartphone,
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
} from './SalatIcons';
import { CityLocation } from '../data/cities';
import { HadithItem } from '../data/hadiths';
import { DailyPrayerSchedule, MOSQUE_IMAGES } from '../utils/prayerService';
import { AppScreenshotsGallery, RealAppHomePreview } from './AppScreenshotsGallery';
import { WebPrayersView } from './WebPrayersView';
import { QuranScreen } from './QuranScreen';
import { AdhkarScreen } from './AdhkarScreen';
import { QuranMiniPlayerBar } from './QuranMiniPlayerBar';
import { usePWAInstall } from './PWAInstallBanner';
import { uiSounds } from '../utils/uiSounds';
import { triggerHaptic } from '../utils/haptics';
import {
  getSavedGithubRepo,
  normalizeGithubRepo,
  saveGithubRepoLocal,
} from '../utils/appUpdater';
import appEmblemImg from '../assets/images/salat_luxury_crest_icon_1797008961857.jpg';

const CLIENT_ENV_APK_URL =
  ((import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined) ?? '').trim();

export type WebsiteSection = 'landing' | 'prayers' | 'quran' | 'adhkar';

interface ApkMeta {
  available: boolean;
  source?: 'github' | 'local' | 'env' | 'none';
  downloadUrl: string | null;
  directGithubUrl?: string | null;
  version: string;
  versionCode?: number;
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
  uiSoundsEnabled: boolean;
  onToggleUiSounds: () => void;
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
  onOpenHadith: () => void;
  onEnterMobileAppPreview: () => void;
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
}) => {
  const [section, setSection] = useState<WebsiteSection>('landing');
  const [visitedSections, setVisitedSections] = useState<Record<WebsiteSection, boolean>>({
    landing: true,
    prayers: false,
    quran: false,
    adhkar: false,
  });
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [savedRepo, setSavedRepo] = useState<string>(() => getSavedGithubRepo());
  const [repoInput, setRepoInput] = useState<string>(() => getSavedGithubRepo());
  const [repoSyncStatus, setRepoSyncStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [repoFeedback, setRepoFeedback] = useState<string | null>(null);
  const [apkMeta, setApkMeta] = useState<ApkMeta>({
    available: Boolean(CLIENT_ENV_APK_URL),
    source: CLIENT_ENV_APK_URL ? 'env' : 'none',
    downloadUrl: CLIENT_ENV_APK_URL || null,
    version: '1.0.0',
    minAndroid: 'Android 7.0+',
    sizeLabel: '~18 MB',
    githubRepo: getSavedGithubRepo(),
  });
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const fetchLatestApkMeta = async (repoOverride?: string) => {
    const repo = normalizeGithubRepo(repoOverride ?? savedRepo);
    const query = repo ? `?repo=${encodeURIComponent(repo)}` : '';
    try {
      const res = await fetch(`/api/v1/apk-meta${query}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const raw = (await res.text()).replace(/^\uFEFF/, '').trim();
        if (raw.startsWith('{')) {
          const data = JSON.parse(raw) as ApkMeta;
          if (data.githubRepo && !savedRepo) {
            setSavedRepo(data.githubRepo);
            setRepoInput(data.githubRepo);
          }
          if (data.available && data.downloadUrl) {
            setApkMeta(data);
            return data;
          }
          if (CLIENT_ENV_APK_URL) {
            const patched = {
              ...data,
              available: true,
              downloadUrl: CLIENT_ENV_APK_URL,
            };
            setApkMeta(patched);
            return patched;
          }
          setApkMeta(data);
          return data;
        }
      }
    } catch {
      // Fallback below
    }

    // Direct GitHub Releases check if server endpoint isn't available (static hosting fallback)
    if (repo) {
      try {
        const ghRes = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (ghRes.ok) {
          const release = (await ghRes.json()) as {
            tag_name?: string;
            assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
          };
          const apkAsset =
            release.assets?.find((a) => a.name?.toLowerCase() === 'salat-latest.apk') ||
            release.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
          if (apkAsset?.browser_download_url) {
            const version = String(release.tag_name || '1.0.0').replace(/^v/i, '');
            const sizeLabel = apkAsset.size
              ? `${(apkAsset.size / (1024 * 1024)).toFixed(1)} MB`
              : '~18 MB';
            const nextMeta: ApkMeta = {
              available: true,
              source: 'github',
              downloadUrl: apkAsset.browser_download_url,
              directGithubUrl: apkAsset.browser_download_url,
              version,
              minAndroid: 'Android 7.0+',
              sizeLabel,
              githubRepo: repo,
            };
            setApkMeta(nextMeta);
            return nextMeta;
          }
        }
      } catch {
        // Ignore
      }
    }
    return null;
  };

  useEffect(() => {
    void fetchLatestApkMeta();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveGithubRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeGithubRepo(repoInput);
    if (!normalized) {
      setRepoSyncStatus('error');
      setRepoFeedback('أدخل اسم المستودع بهذا الشكل: username/salat أو رابط GitHub الكامل');
      return;
    }

    setRepoSyncStatus('loading');
    setRepoFeedback(null);
    saveGithubRepoLocal(normalized);
    setSavedRepo(normalized);

    try {
      await fetch('/api/v1/apk-source', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ githubRepo: normalized }),
      });
    } catch {
      // Saved locally even on static hosts
    }

    const meta = await fetchLatestApkMeta(normalized);
    if (meta?.available) {
      setRepoSyncStatus('ok');
      setRepoFeedback(
        `تم الربط بنجاح — جاهز لتحميل الإصدار ${meta.version} تلقائياً عند كل بناء على GitHub`
      );
      triggerHaptic('success');
    } else {
      setRepoSyncStatus('ok');
      setRepoFeedback(
        `تم حفظ المستودع (${normalized}). فور انتهاء أول Build على GitHub سيظهر رابط التحميل هنا تلقائياً.`
      );
    }
  };

  const navigateTo = (target: WebsiteSection) => {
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
                className="w-8 h-8 rounded-lg object-cover border border-[#D4C4B1]/50 dark:border-[#F4B858]/30 shrink-0"
              />
            ) : (
              <span className="w-8 h-8 rounded-lg bg-[#191C23] border border-[#F4B858]/40 inline-flex items-center justify-center text-[#F4B858] font-display font-bold text-sm">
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

          <div className="shrink-0">
            <button
              type="button"
              onClick={scrollToDownload}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2 min-h-[40px] text-xs sm:text-sm font-bold hover:opacity-90 active:scale-[0.97] transition-[transform,opacity] whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>تحميل التطبيق</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Views */}
      <main className="flex-1 w-full">
        {/* VIEW 1: Calm, Simplified Landing Showcase & GitHub-Synced APK Download */}
        <div className={section === 'landing' ? 'block' : 'hidden'}>
          {/* HERO SECTION */}
          <section className="border-b border-[#D4C4B1]/50 dark:border-[#2A2E37]/80">
            <div className="max-w-5xl mx-auto px-5 sm:px-6 py-12 sm:py-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-7 flex flex-col items-start text-start">
                  <span className="text-xs sm:text-sm font-semibold text-[#805600] dark:text-[#F4B858] mb-3">
                    تطبيق صلاتك للأندرويد · الإصدار {apkMeta.version}
                  </span>

                  <h1 className="font-display text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.22] font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
                    صلاتك في وقتها، بهدوء وبساطة
                  </h1>

                  <p className="mt-4 max-w-xl font-body text-base leading-[1.85] text-[#504537] dark:text-[#A9ABB4]">
                    أذان دقيق، تذكير متكرر أو قفل تركيز، مصحف كامل، وأذكار ومسبحة خفيفة — تعمل حتى عند إطفاء الشاشة وبدون إنترنت أو إعلانات.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleDownloadClick}
                      className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#F4B858] text-[#281800] px-6 py-3.5 min-h-[50px] text-sm sm:text-base font-bold hover:opacity-90 active:scale-[0.98] transition-[transform,opacity] w-full sm:w-auto"
                    >
                      <Download className="w-5 h-5" aria-hidden="true" />
                      <span>
                        {apkMeta.available
                          ? `تحميل التطبيق v${apkMeta.version} (${apkMeta.sizeLabel})`
                          : 'تحميل تطبيق الأندرويد (APK)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onEnterMobileAppPreview}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] px-5 py-3.5 min-h-[50px] text-sm font-semibold hover:border-[#F4B858] w-full sm:w-auto"
                    >
                      <Smartphone className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                      <span>فتح تجربة الموبايل</span>
                    </button>
                  </div>

                  <p className="mt-4 text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                    {apkMeta.minAndroid} · تحديث تلقائي مع GitHub · مجاني بلا إعلانات
                  </p>
                </div>

                {/* Live Mobile App Preview Frame */}
                <div className="lg:col-span-5 flex justify-center lg:justify-end">
                  <div className="relative rounded-[42px] bg-[#0B0E15] p-2.5 border-[3px] border-[#2A2E37] shadow-[0_24px_56px_rgba(10,14,26,0.3)]">
                    <div aria-hidden="true" className="mx-auto mb-2 w-16 h-1.5 rounded-full bg-[#242936]" />
                    <div
                      className="relative overflow-hidden rounded-[30px] border border-white/10 bg-[#10131A]"
                      style={{ width: 285, height: 574 }}
                    >
                      <div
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
                        <RealAppHomePreview
                          city={city}
                          now={now}
                          schedule={schedule}
                          hadithPreview={currentHadith.preview}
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

          {/* 3 SIMPLE PILLARS */}
          <section className="max-w-5xl mx-auto px-5 sm:px-6 py-14">
            <h2 className="font-display text-2xl font-bold text-[#191C23] dark:text-[#F5F6FA] mb-6">
              كل ما تحتاجه في تطبيق واحد بسيط
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  num: '٠١',
                  title: 'أذان يعمل والشاشة مطفئة',
                  body: 'يصدح الأذان في وقته مع خيار قفل الشاشة أو التذكير المتكرر حتى تؤكد صلاتك.',
                },
                {
                  num: '٠٢',
                  title: 'مصحف وأذكار ومسبحة وويدجت',
                  body: 'أذكار يختفي مكتملها تلقائياً، مسبحة دائرية مع ويدجت للشاشة الرئيسية، وتلاوة في الخلفية.',
                },
                {
                  num: '٠٣',
                  title: 'تحديث تلقائي مرتبط بـ GitHub',
                  body: 'فور بناء نسخة جديدة على GitHub تصل تلقائياً للموقع وتُحدَّث داخل التطبيق بلمسة واحدة.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="rounded-3xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-6 flex flex-col gap-2.5"
                >
                  <span className="font-display text-xl font-bold text-[#805600] dark:text-[#F4B858]">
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
          </section>

          {/* APP SCREENSHOTS GALLERY */}
          <AppScreenshotsGallery
            city={city}
            now={now}
            schedule={schedule}
            hadithPreview={currentHadith.preview}
          />

          {/* DIRECT WEB TOOLS */}
          <section className="max-w-5xl mx-auto px-5 sm:px-6 py-10">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => navigateTo('prayers')}
                className="group text-start rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-5 hover:border-[#F4B858] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <KaabaQiblaIcon className="w-6 h-6 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden={true} />
                  <div>
                    <div className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      المواقيت والقبلة
                    </div>
                    <div className="text-xs text-[#504537] dark:text-[#A9ABB4]">{city.nameAr}</div>
                  </div>
                </div>
                <ArrowLeft className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => navigateTo('quran')}
                className="group text-start rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-5 hover:border-[#F4B858] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <MushafBookIcon className="w-6 h-6 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden={true} />
                  <div>
                    <div className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      المصحف الشريف
                    </div>
                    <div className="text-xs text-[#504537] dark:text-[#A9ABB4]">قراءة واستماع</div>
                  </div>
                </div>
                <ArrowLeft className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => navigateTo('adhkar')}
                className="group text-start rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-5 hover:border-[#F4B858] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <TasbihBeadsIcon className="w-6 h-6 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden={true} />
                  <div>
                    <div className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      الأذكار والمسبحة
                    </div>
                    <div className="text-xs text-[#504537] dark:text-[#A9ABB4]">يختفي المكتمل تلقائياً</div>
                  </div>
                </div>
                <ArrowLeft className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4]" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* DEDICATED APK DOWNLOAD & GITHUB AUTO-SYNC SECTION */}
          <section
            id="download"
            aria-label="تحميل تطبيق صلاتك وربطه بـ GitHub"
            className="max-w-5xl mx-auto px-5 sm:px-6 py-12 sm:py-16"
          >
            <div className="rounded-3xl bg-[#10131A] text-[#F5F6FA] border border-[#F4B858]/35 p-6 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 flex flex-col items-start gap-4">
                <span className="text-xs font-semibold text-[#FFD9A3]">
                  النسخة الرسمية للأندرويد · تحديث تلقائي
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F6FA]">
                  حمّل تطبيق صلاتك على هاتفك
                </h2>
                <p className="text-sm text-[#A9ABB4] leading-relaxed">
                  عند كل بناء جديد على GitHub ينشر التطبيق نسخته هنا مباشرة ويُرسل تنبيه التحديث داخل التطبيق بلمسة واحدة دون الحاجة للكمبيوتر.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadClick}
                    className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#F4B858] text-[#281800] px-6 py-3.5 min-h-[50px] text-sm font-bold hover:opacity-90 active:scale-[0.98] transition-[transform,opacity]"
                  >
                    <Download className="w-5 h-5" aria-hidden="true" />
                    <span>
                      {apkMeta.available
                        ? `تحميل APK الآن (v${apkMeta.version} · ${apkMeta.sizeLabel})`
                        : `تحميل تطبيق صلاتك (${apkMeta.version})`}
                    </span>
                  </button>

                  {!isInstalled && isInstallable && (
                    <button
                      type="button"
                      onClick={() => void install()}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#F4B858]/45 bg-[#F4B858]/10 text-[#FFD9A3] px-4 py-3.5 min-h-[50px] text-xs font-bold"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>تثبيت نسخة الويب</span>
                    </button>
                  )}
                </div>

                {apkMeta.source === 'github' && apkMeta.githubRepo && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>مرتبط تلقائياً بمستودع {apkMeta.githubRepo}</span>
                  </p>
                )}
              </div>

              {/* GitHub Auto-Sync Connection Box */}
              <div className="lg:col-span-6 rounded-2xl bg-[#191C23] border border-[#2A2E37] p-5 flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-title text-sm font-bold text-[#FFD9A3] flex items-center gap-2">
                    <GitBranch className="w-4 h-4" aria-hidden="true" />
                    <span>الربط التلقائي مع GitHub</span>
                  </h3>
                  {savedRepo && (
                    <button
                      type="button"
                      onClick={() => void fetchLatestApkMeta()}
                      aria-label="تحديث حالة البناء من GitHub"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A9ABB4] hover:text-[#F5F6FA]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>فحص الآن</span>
                    </button>
                  )}
                </div>

                <p className="text-xs text-[#A9ABB4] leading-relaxed">
                  أدخل رابط أو اسم مستودع GitHub الخاص بك ليرتبط الموقع به مباشرة؛ وبمجرد إتمام البناء في GitHub يتم توفير ملف الـ APK هنا وتحديث التطبيقات تلقائياً.
                </p>

                <form onSubmit={(e) => void handleSaveGithubRepo(e)} className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Link2
                      className="w-4 h-4 text-[#A9ABB4] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={repoInput}
                      onChange={(e) => setRepoInput(e.target.value)}
                      placeholder="username/salat-app"
                      aria-label="اسم أو رابط مستودع GitHub"
                      className="w-full rounded-xl bg-[#10131A] border border-[#2A2E37] ps-9 pe-3 py-2.5 min-h-[44px] text-xs text-[#F5F6FA] placeholder:text-[#A9ABB4]/60 focus:outline-none focus:border-[#F4B858]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={repoSyncStatus === 'loading'}
                    className="rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2.5 min-h-[44px] text-xs font-bold shrink-0 disabled:opacity-60"
                  >
                    {repoSyncStatus === 'loading' ? 'جارٍ الربط...' : 'ربط تلقائي'}
                  </button>
                </form>

                {repoFeedback && (
                  <p
                    className={`text-xs leading-relaxed ${
                      repoSyncStatus === 'error' ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {repoFeedback}
                  </p>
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

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] px-3 py-2 min-h-[40px] text-[#504537] dark:text-[#A9ABB4]"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
              <span>نسخة الموبايل</span>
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

      {/* Modal when APK isn't attached yet: lets owner link GitHub repo directly in 1 step */}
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
                  <span className="w-10 h-10 rounded-xl bg-[#F4B858]/20 text-[#805600] dark:text-[#F4B858] inline-flex items-center justify-center shrink-0">
                    <GitBranch className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      ربط البناء التلقائي مع GitHub
                    </h3>
                    <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                      لتصلك ملفات APK فور بنائها تلقائياً
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDownloadModalOpen(false)}
                  aria-label="إغلاق"
                  className="w-11 h-11 rounded-full bg-[#ECEDF8] dark:bg-[#1D2027] text-[#504537] dark:text-[#A9ABB4] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSaveGithubRepo(e)} className="flex flex-col gap-3">
                <label className="text-xs text-[#504537] dark:text-[#CBD0DC] leading-relaxed">
                  أدخل اسم مستودع GitHub (مثال: <span dir="ltr" className="font-mono">user/salat</span>) وسيتصل الموقع بالبناء الجديد تلقائياً:
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="username/salat-app"
                  className="w-full rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[44px] text-xs text-[#191C23] dark:text-[#F5F6FA]"
                />
                {repoFeedback && (
                  <p className={`text-xs ${repoSyncStatus === 'error' ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {repoFeedback}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={repoSyncStatus === 'loading'}
                  className="w-full rounded-2xl bg-[#F4B858] text-[#281800] py-3 min-h-[46px] text-sm font-bold"
                >
                  {repoSyncStatus === 'loading' ? 'جارٍ الفحص والربط...' : 'حفظ والاتصال بـ GitHub'}
                </button>
              </form>

              <div className="mt-3 flex flex-col gap-2">
                {apkMeta.available && apkMeta.downloadUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setDownloadModalOpen(false);
                      handleDownloadClick();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-white py-3 min-h-[46px] text-sm font-bold"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>تحميل APK الآن (v{apkMeta.version})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setDownloadModalOpen(false);
                    onEnterMobileAppPreview();
                  }}
                  className="w-full rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] py-2.5 min-h-[44px] text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA]"
                >
                  معاينة تجربة الموبايل في المتصفح
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
