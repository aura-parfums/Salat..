import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BellRing,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Headphones,
  HeartHandshake,
  MapPin,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { CityLocation } from '../data/cities';
import { HadithItem } from '../data/hadiths';
import { DailyPrayerSchedule } from '../utils/prayerService';
import { AppScreenshotsGallery, RealAppHomePreview } from './AppScreenshotsGallery';
import { WebPrayersView } from './WebPrayersView';
import { QuranScreen } from './QuranScreen';
import { AdhkarScreen } from './AdhkarScreen';
import { QuranMiniPlayerBar } from './QuranMiniPlayerBar';
import { usePWAInstall } from './PWAInstallBanner';
import { uiSounds } from '../utils/uiSounds';
import { triggerHaptic } from '../utils/haptics';
import appEmblemImg from '../assets/images/salat_luxury_crest_icon_1797008961857.jpg';

const CLIENT_ENV_APK_URL =
  ((import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined) ?? '').trim();

export type WebsiteSection = 'landing' | 'prayers' | 'quran' | 'adhkar';

interface ApkMeta {
  available: boolean;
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
  const [apkMeta, setApkMeta] = useState<ApkMeta>({
    available: Boolean(CLIENT_ENV_APK_URL),
    downloadUrl: CLIENT_ENV_APK_URL || null,
    version: '1.0.0',
    minAndroid: 'Android 7.0+',
    sizeLabel: '~18 MB',
  });
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    let active = true;
    fetch('/api/v1/apk-meta')
      .then(async (res) => {
        if (!res.ok) return null;
        const raw = (await res.text()).replace(/^\uFEFF/, '').trim();
        if (!raw.startsWith('{')) return null;
        return JSON.parse(raw) as ApkMeta;
      })
      .then((data: ApkMeta | null) => {
        if (!active || !data) return;
        if (data.available && data.downloadUrl) {
          setApkMeta(data);
        } else if (CLIENT_ENV_APK_URL) {
          setApkMeta({
            ...data,
            available: true,
            downloadUrl: CLIENT_ENV_APK_URL,
          });
        } else {
          setApkMeta(data);
        }
      })
      .catch(() => {
        // Fallback metadata already initialized cleanly
      });
    return () => {
      active = false;
    };
  }, []);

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

  return (
    <div className="min-h-screen w-full bg-[#F9F9FF] dark:bg-[#10131A] text-[#191C23] dark:text-[#F5F6FA] flex flex-col">
      {/* Strictly 3-Zone Top Header: Wordmark — Single-Line Nav — 1 Primary CTA */}
      <header className="sticky top-0 z-40 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37] bg-[#F9F9FF]/95 dark:bg-[#10131A]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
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

          {/* Zone 2: Desktop Single-Line Navigation */}
          <nav aria-label="التنقل الرئيسي للموقع" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'landing', label: 'عن التطبيق' },
                { id: 'prayers', label: 'مواقيت الصلاة' },
                { id: 'quran', label: 'المصحف الشريف' },
                { id: 'adhkar', label: 'الأذكار والمسبحة' },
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
                    <motion.span
                      layoutId="website-desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#F4B858]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={scrollToDownload}
              className="btn-gold-sheen inline-flex items-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2 min-h-[40px] text-xs sm:text-sm font-bold hover:opacity-90 active:scale-[0.97] transition-[transform,opacity] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>تحميل التطبيق</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Views */}
      <main className="flex-1 w-full">
        {/* VIEW 1: Landing Showcase & APK Download */}
        <div className={section === 'landing' ? 'block' : 'hidden'}>
          {/* HERO SECTION */}
          <section className="relative overflow-hidden border-b border-[#D4C4B1]/50 dark:border-[#2A2E37]/80">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-32 right-1/4 w-[460px] h-[460px] rounded-full bg-[radial-gradient(circle,rgba(244,184,88,0.11)_0%,transparent_70%)] blur-3xl animate-aurora-drift"
            />
            <div className="relative max-w-6xl mx-auto px-5 sm:px-6 py-12 sm:py-16 lg:py-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                {/* Editorial Value Proposition */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-7 flex flex-col items-start text-start"
                >
                  <span className="text-xs sm:text-sm font-semibold text-[#805600] dark:text-[#F4B858] mb-3">
                    تطبيق صلاتك للأندرويد · الإصدار {apkMeta.version}
                  </span>

                  <h1 className="font-display text-[clamp(2.05rem,3.8vw,3.35rem)] leading-[1.2] font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
                    صلاتك في وقتها، بهدوء وتركيز — مع المصحف والأذكار دون إعلانات
                  </h1>

                  <p className="mt-5 max-w-2xl font-body text-base sm:text-[17px] leading-[1.85] text-[#504537] dark:text-[#A9ABB4]">
                    صُمّم تطبيق <strong className="font-semibold text-[#191C23] dark:text-[#F5F6FA]">صلاتك</strong> ليجمع ما يحتاجه المسلم يومياً في تطبيق أندرويد خفيف وصادق: مواقيت دقيقة حسب مدينتك، تنبيه قبل الأذان ومعه، شاشة تركيز لطيفة تعينك على عدم تأجيل الصلاة، ومصحف شريف وأذكار ومسبحة تعمل دون إنترنت.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-3.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleDownloadClick}
                      className="btn-gold-sheen inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#F4B858] text-[#281800] px-6 py-3.5 min-h-[50px] text-sm sm:text-base font-bold hover:opacity-90 active:scale-[0.98] transition-[transform,opacity] w-full sm:w-auto shadow-[0_10px_28px_rgba(244,184,88,0.22)]"
                    >
                      <Download className="w-5 h-5" aria-hidden="true" />
                      <span>تحميل تطبيق الأندرويد (APK)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateTo('prayers')}
                      className="group inline-flex items-center justify-center gap-2 rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] text-[#191C23] dark:text-[#F5F6FA] px-5 py-3.5 min-h-[50px] text-sm font-semibold hover:border-[#F4B858] active:scale-[0.98] transition-[transform,border-color] w-full sm:w-auto"
                    >
                      <span>استكشف مواقيت اليوم</span>
                      <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Clean unboxed metadata strip (no pill badges) */}
                  <p className="mt-6 text-xs sm:text-[13px] text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                    يعمل على {apkMeta.minAndroid} · حجم خفيف ({apkMeta.sizeLabel}) · بدون إنترنت · مجاني بدون إعلانات أو تتبع
                  </p>
                </motion.div>

                {/* Exact Live Scaled Mobile App Preview Frame */}
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.56, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-5 flex justify-center lg:justify-end relative"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(244,184,88,0.2)_0%,transparent_70%)] blur-2xl animate-soft-breathe"
                  />
                  <div className="relative animate-sanctuary-float rounded-[44px] bg-[#0B0E15] p-2.5 border-[3px] border-[#2A2E37] shadow-[0_28px_64px_rgba(10,14,26,0.34)]">
                    <div aria-hidden="true" className="mx-auto mb-2 w-20 h-1.5 rounded-full bg-[#242936]" />
                    <div
                      className="relative overflow-hidden rounded-[32px] border border-white/10 bg-[#10131A]"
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
                </motion.div>
              </div>
            </div>
          </section>

          {/* LIVE PRAYER TIMES SUMMARY BAR */}
          <section
            aria-label="مواقيت الصلاة اليومية المختصرة"
            className="bg-[#F2F3FD]/70 dark:bg-[#141822]/75 border-b border-[#D4C4B1]/50 dark:border-[#2A2E37]/80"
          >
            <div className="max-w-6xl mx-auto px-5 sm:px-6 py-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <button
                    type="button"
                    onClick={onOpenCityPicker}
                    className="inline-flex items-center gap-1.5 font-title font-bold text-[#805600] dark:text-[#F4B858] hover:underline"
                  >
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                    <span>مواقيت {city.nameAr} اليوم</span>
                  </button>
                  <span className="text-[#504537] dark:text-[#A9ABB4]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#504537] dark:text-[#A9ABB4]">{schedule.hijriDateAr}</span>
                </div>

                <button
                  type="button"
                  onClick={() => navigateTo('prayers')}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 text-xs font-semibold text-[#805600] dark:text-[#F4B858] hover:underline"
                >
                  <span>بوصلة القبلة والتفاصيل الكاملة</span>
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {schedule.prayers.map((prayer, idx) => {
                  const isNext = prayer.id === schedule.nextPrayer.id;
                  return (
                    <motion.div
                      key={prayer.id}
                      initial={{ opacity: 0, y: 10 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{ duration: 0.3, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                      className={`rounded-2xl px-4 py-3 border transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 ${
                        isNext
                          ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] border-[#F4B858] shadow-[0_8px_20px_rgba(244,184,88,0.16)]'
                          : 'bg-[#F9F9FF] dark:bg-[#191C23] border-[#D4C4B1]/70 dark:border-[#2A2E37] hover:border-[#F4B858]/50'
                      }`}
                    >
                      <div className="text-xs font-title font-semibold opacity-80">
                        {prayer.nameAr}
                      </div>
                      <div className="mt-1 font-display text-base font-bold tabular-nums">
                        {prayer.formatted12h}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* HOW IT WORKS IN 3 SIMPLE STEPS */}
          <section
            aria-label="فكرة تطبيق صلاتك ببساطة"
            className="max-w-6xl mx-auto px-5 sm:px-6 py-16 sm:py-20"
          >
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl mb-10"
            >
              <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] block mb-2">
                فكرة التطبيق ببساطة
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
                كيف يساعدك تطبيق صلاتك على المحافظة على صلاتك؟
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                بدلاً من إشعار عابر قد تنساه وسط انشغال الهاتف، يرافقك التطبيق من لحظة الاستعداد وحتى إتمام الصلاة والأذكار.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  num: '01',
                  title: 'تنبيه هادئ قبل الوقت ومعه',
                  body: 'يُرسل لك إشعاراً لطيفاً قبل الأذان لتستعد وتتوضأ، وعند دخول الوقت يرفع الأذان بأصوات مكة أو المدينة أو العفاسي، مع تدرّج صوتي هادئ لصلاة الفجر.',
                },
                {
                  num: '02',
                  title: 'خيار التذكير أو قفل التركيز',
                  body: 'اختر أسلوبك: إما تذكير متكرر لطيف في الإشعارات، أو تفعيل «قفل التركيز» الذي يبقي شاشة الصلاة أمامك لحظة الأذان حتى تصلي وتضغط «صلّيت».',
                },
                {
                  num: '03',
                  title: 'مصحف وأذكار ومسبحة في مكان واحد',
                  body: 'بعد الصلاة تفتح الأذكار والقرآن الكريم مباشرة؛ استمع لتلاوة السور في الخلفية من شاشة القفل وسبّح بالمسبحة الكهرمانية دون إنترنت أو إعلانات.',
                },
              ].map((step, idx) => (
                <motion.div
                  key={step.num}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.4, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-3xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F2F3FD]/65 dark:bg-[#191C23] p-6 flex flex-col gap-3 transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-[#F4B858]/55"
                >
                  <span className="font-display text-2xl font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                    {step.num}
                  </span>
                  <h3 className="font-title text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                    {step.title}
                  </h3>
                  <p className="font-body text-sm leading-[1.8] text-[#504537] dark:text-[#A9ABB4]">
                    {step.body}
                  </p>
                </motion.div>
              ))}
            </div>
          </section>

          {/* INTERACTIVE APP SCREENSHOTS GALLERY */}
          <AppScreenshotsGallery
            city={city}
            now={now}
            schedule={schedule}
            hadithPreview={currentHadith.preview}
          />

          {/* AND MORE — ASYMMETRIC BENTO OF EXTRA FEATURES */}
          <section
            aria-label="مميزات إضافية في تطبيق صلاتك"
            className="max-w-6xl mx-auto px-5 sm:px-6 py-16 sm:py-20 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37]/80"
          >
            <div className="max-w-2xl mb-10">
              <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] block mb-2">
                وغيرها الكثير
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
                تفاصيل عملية مدروسة لراحتك اليومية
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Wide Card 1 */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="group lg:col-span-7 rounded-3xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-6 sm:p-7 flex flex-col justify-between gap-5 transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-[#F4B858]/55"
              >
                <div className="flex items-start gap-4">
                  <span className="w-11 h-11 rounded-2xl bg-[#F4B858]/18 text-[#805600] dark:text-[#F4B858] inline-flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                    <Headphones className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-title text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      تشغيل القرآن في الخلفية عبر الإشعارات
                    </h3>
                    <p className="mt-1.5 text-sm leading-[1.8] text-[#504537] dark:text-[#A9ABB4]">
                      أكمل تلاوتك وأنت خارج التطبيق أو مع إطفاء الشاشة من خلال بطاقة تحكم خاصة في شريط الإشعارات، مع التوقف تلقائياً فور حلول وقت الأذان.
                    </p>
                  </div>
                </div>
                <p className="text-xs font-medium text-[#805600] dark:text-[#FFD9A3] border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] pt-3.5">
                  القرّاء المتاحون: ياسر الدوسري · مشاري العفاسي · محمود خليل الحصري · المنشاوي · عبد الباسط · ماهر المعيقلي
                </p>
              </motion.div>

              {/* Card 2 */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.4, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="group lg:col-span-5 rounded-3xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-6 sm:p-7 flex flex-col justify-between gap-4 transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-[#F4B858]/55"
              >
                <div className="flex items-start gap-4">
                  <span className="w-11 h-11 rounded-2xl bg-[#F4B858]/18 text-[#805600] dark:text-[#F4B858] inline-flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                    <BellRing className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-title text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      تنبيهات السنن والثلث الأخير والجمعة
                    </h3>
                    <p className="mt-1.5 text-sm leading-[1.8] text-[#504537] dark:text-[#A9ABB4]">
                      تذكير بالثلث الأخير من الليل، وسورة الكهف وساعة الاستجابة يوم الجمعة، وتنبيه صيام الاثنين والخميس والأيام البيض قبل السحور.
                    </p>
                  </div>
                </div>
              </motion.div>

              {/* Card 3 */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.4, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="group lg:col-span-5 rounded-3xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-6 sm:p-7 flex flex-col justify-between gap-4 transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-[#F4B858]/55"
              >
                <div className="flex items-start gap-4">
                  <span className="w-11 h-11 rounded-2xl bg-[#F4B858]/18 text-[#805600] dark:text-[#F4B858] inline-flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                    <Smartphone className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-title text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      ويدجت الشاشة الرئيسية ومشاركة الآيات
                    </h3>
                    <p className="mt-1.5 text-sm leading-[1.8] text-[#504537] dark:text-[#A9ABB4]">
                      أضف ويدجت «صلاتك» لمتابعة الصلاة القادمة من واجهة هاتفك، وشارك أي آية أو حديث يومي في بطاقة تصميمية أنيقة عالية الدقة.
                    </p>
                  </div>
                </div>
              </motion.div>

              {/* Wide Card 4 */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.4, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="group lg:col-span-7 rounded-3xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#191C23] p-6 sm:p-7 flex flex-col justify-between gap-4 transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-[#F4B858]/55"
              >
                <div className="flex items-start gap-4">
                  <span className="w-11 h-11 rounded-2xl bg-[#F4B858]/18 text-[#805600] dark:text-[#F4B858] inline-flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-title text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      خصوصية كاملة، بدون إعلانات أو إنترنت
                    </h3>
                    <p className="mt-1.5 text-sm leading-[1.8] text-[#504537] dark:text-[#A9ABB4]">
                      حفظ تام للبيانات على جهازك فقط. لا يطلب التطبيق إنشاء حساب، لا يعرض إعلانات، ويستعمل حسابات فلكية دقيقة وتوقيت وزارة الأوقاف المغربية الرسمي، مع سلاسة تامة حتى على الأجهزة الضعيفة.
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>
          </section>

          {/* DIRECT WEB TOOLS TEASER */}
          <section
            aria-label="الخدمات المتاحة مباشرة عبر الموقع"
            className="max-w-6xl mx-auto px-5 sm:px-6 py-12"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-3xl border border-[#D4C4B1]/80 dark:border-[#2A2E37] bg-[#F2F3FD]/60 dark:bg-[#141822] p-6 sm:p-8"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#191C23] dark:text-[#F5F6FA]">
                    استخدم مواقيت الصلاة والمصحف والأذكار مباشرة هنا
                  </h2>
                  <p className="mt-1 text-sm text-[#504537] dark:text-[#A9ABB4]">
                    يمكنك التصفح الآن من المتصفح، وحفظ نسخة الأندرويد متى شئت للتنبيهات والويدجت.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => navigateTo('prayers')}
                  className="group text-start rounded-2xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#191C23] p-5 hover:border-[#F4B858] hover:-translate-y-0.5 active:scale-[0.985] transition-[transform,border-color] duration-200 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <Compass className="w-5 h-5 text-[#805600] dark:text-[#F4B858] transition-transform duration-200 group-hover:rotate-12" aria-hidden="true" />
                    <ArrowLeft className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4] transition-transform duration-200 group-hover:-translate-x-1" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      مواقيت الصلاة والقبلة
                    </h3>
                    <p className="mt-1 text-xs text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                      مواقيت {city.nameAr} اليوم، العد التنازلي، وبوصلة القبلة المباشرة.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('quran')}
                  className="group text-start rounded-2xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#191C23] p-5 hover:border-[#F4B858] hover:-translate-y-0.5 active:scale-[0.985] transition-[transform,border-color] duration-200 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <BookOpen className="w-5 h-5 text-[#805600] dark:text-[#F4B858] transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                    <ArrowLeft className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4] transition-transform duration-200 group-hover:-translate-x-1" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      المصحف الشريف والتلاوة
                    </h3>
                    <p className="mt-1 text-xs text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                      قراءة المصحف كاملاً بصفحات المدينة المنورة مع الاستماع ومشاركة الآيات.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('adhkar')}
                  className="group text-start rounded-2xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#191C23] p-5 hover:border-[#F4B858] hover:-translate-y-0.5 active:scale-[0.985] transition-[transform,border-color] duration-200 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <Sparkles className="w-5 h-5 text-[#805600] dark:text-[#F4B858] transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                    <ArrowLeft className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4] transition-transform duration-200 group-hover:-translate-x-1" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      الأذكار والمسبحة اليومية
                    </h3>
                    <p className="mt-1 text-xs text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                      أذكار الصباح والمساء وبعد الصلاة مع المسبحة الكهرمانية التفاعلية.
                    </p>
                  </div>
                </button>
              </div>
            </motion.div>
          </section>

          {/* DEDICATED APK DOWNLOAD SECTION */}
          <section
            id="download"
            aria-label="تحميل تطبيق صلاتك للأندرويد"
            className="max-w-6xl mx-auto px-5 sm:px-6 py-16 sm:py-20"
          >
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="relative overflow-hidden rounded-3xl bg-[#10131A] text-[#F5F6FA] border border-[#F4B858]/35 p-7 sm:p-10 lg:p-12 shadow-[0_24px_60px_rgba(8,12,24,0.28)]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(244,184,88,0.12)_0%,transparent_70%)] animate-soft-breathe"
              />
              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-7 flex flex-col items-start">
                  <span className="text-xs font-semibold text-[#FFD9A3] mb-2">
                    نسخة الأندرويد الرسمية
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F6FA] text-balance">
                    حمّل تطبيق صلاتك على هاتفك الأندرويد
                  </h2>
                  <p className="mt-3 text-sm sm:text-base text-[#A9ABB4] leading-[1.85] max-w-xl">
                    احصل على منبه الأذان الكامل، ويدجت الشاشة الرئيسية، وتلاوة القرآن في الخلفية، ووضع قفل التركيز — مجاناً بالكامل ودون إعلانات.
                  </p>

                  <div className="mt-6 flex flex-wrap items-center gap-3.5">
                    <button
                      type="button"
                      onClick={handleDownloadClick}
                      className="btn-gold-sheen inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#F4B858] text-[#281800] px-6 py-3.5 min-h-[50px] text-sm sm:text-base font-bold hover:opacity-90 active:scale-[0.98] transition-[transform,opacity]"
                    >
                      <Download className="w-5 h-5" aria-hidden="true" />
                      <span>
                        {apkMeta.available
                          ? `تحميل مباشر APK (${apkMeta.sizeLabel})`
                          : `تحميل تطبيق صلاتك (${apkMeta.version} APK)`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onEnterMobileAppPreview}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 text-[#F5F6FA] px-5 py-3.5 min-h-[50px] text-xs sm:text-sm font-semibold hover:border-[#F4B858]/60 active:scale-[0.98] transition-[transform,border-color]"
                    >
                      <Smartphone className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                      <span>معاينة واجهة الموبايل التفاعلية</span>
                    </button>

                    {!isInstalled && isInstallable && (
                      <button
                        type="button"
                        onClick={() => void install()}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#F4B858]/45 bg-[#F4B858]/10 text-[#FFD9A3] px-5 py-3.5 min-h-[50px] text-xs sm:text-sm font-semibold hover:bg-[#F4B858]/18 active:scale-[0.98] transition-[transform,background-color]"
                      >
                        <Download className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                        <span>تثبيت نسخة الويب مباشرة</span>
                      </button>
                    )}
                  </div>

                  <p className="mt-4 text-xs text-[#A9ABB4] tabular-nums">
                    المتطلبات: {apkMeta.minAndroid} · الإصدار {apkMeta.version} · ملف حزمة أندرويد (APK)
                  </p>
                </div>

                {/* Simple 3-Step Installation Instructions */}
                <div className="lg:col-span-5 rounded-2xl bg-[#191C23] border border-[#2A2E37] p-5 sm:p-6">
                  <h3 className="font-title text-base font-bold text-[#FFD9A3] mb-4 flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4" aria-hidden="true" />
                    <span>خطوات التثبيت على الأندرويد</span>
                  </h3>
                  <ol className="flex flex-col gap-3.5 text-xs sm:text-sm text-[#D6D8E0]">
                    <li
                      className="flex items-start gap-3 animate-stagger-rise"
                      style={{ '--stagger-index': 1 } as React.CSSProperties}
                    >
                      <span className="w-6 h-6 rounded-full bg-[#F4B858]/20 text-[#FFD9A3] font-display font-bold text-xs inline-flex items-center justify-center shrink-0">
                        ١
                      </span>
                      <span>اضغط على زر «تحميل تطبيق صلاتك» لحفظ ملف التثبيت على هاتفك.</span>
                    </li>
                    <li
                      className="flex items-start gap-3 animate-stagger-rise"
                      style={{ '--stagger-index': 2 } as React.CSSProperties}
                    >
                      <span className="w-6 h-6 rounded-full bg-[#F4B858]/20 text-[#FFD9A3] font-display font-bold text-xs inline-flex items-center justify-center shrink-0">
                        ٢
                      </span>
                      <span>افتح الملف ووافق على خيار «التثبيت من هذا المصدر» إذا طلبه النظام.</span>
                    </li>
                    <li
                      className="flex items-start gap-3 animate-stagger-rise"
                      style={{ '--stagger-index': 3 } as React.CSSProperties}
                    >
                      <span className="w-6 h-6 rounded-full bg-[#F4B858]/20 text-[#FFD9A3] font-display font-bold text-xs inline-flex items-center justify-center shrink-0">
                        ٣
                      </span>
                      <span>اختر مدينتك واسمح بإذن التنبيهات ليعمل الأذان بدقة في وقته.</span>
                    </li>
                  </ol>
                </div>
              </div>
            </motion.div>
          </section>
        </div>

        {/* VIEW 2: Clean Web Prayer Times */}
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
            <QuranScreen />
          </div>
        )}

        {/* VIEW 4: Full Adhkar & Tasbih */}
        {visitedSections.adhkar && (
          <div className={section === 'adhkar' ? 'block animate-tab-enter' : 'hidden'}>
            <AdhkarScreen
              todayDateKey={schedule.localDateKey}
              celestialPeriod={schedule.celestialPeriod}
              uiSoundsEnabled={uiSoundsEnabled}
              onToggleUiSounds={onToggleUiSounds}
            />
          </div>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#D4C4B1]/60 dark:border-[#2A2E37] bg-[#F2F3FD]/60 dark:bg-[#0B0E15] pb-24 md:pb-8">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
              صلاتك
            </div>
            <p className="mt-1 text-xs text-[#504537] dark:text-[#A9ABB4]">
              تطبيق وموقع إسلامي شامل للمواقيت والأذكار والقرآن الكريم — مجاني بلا إعلانات.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={onOpenCityPicker}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#191C23] px-3 py-2 text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]"
            >
              <MapPin className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
              <span>{city.nameAr}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#191C23] px-3 py-2 text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden="true" />
                  <span>الوضع النهاري</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#805600]" aria-hidden="true" />
                  <span>الوضع الليلي</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onEnterMobileAppPreview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#191C23] px-3 py-2 text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] hover:border-[#F4B858]"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
              <span>جرّب نسخة الموبايل الكاملة</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Persistent Background Quran Mini-Player on Website Views */}
      <QuranMiniPlayerBar
        visible={section !== 'quran'}
        onOpenQuran={() => navigateTo('quran')}
        bottomOffsetClass="bottom-20 md:bottom-5"
      />

      {/* Mobile Compact Bottom Bar for Quick Web Navigation */}
      <nav
        aria-label="تنقل الموقع للهواتف"
        className="md:hidden fixed bottom-3 inset-x-4 z-40 rounded-2xl bg-[#191C23]/95 dark:bg-[#141822]/95 border border-[#2A2E37] backdrop-blur-md px-2 py-1.5 grid grid-cols-4 gap-1 shadow-[0_12px_32px_rgba(0,0,0,0.3)]"
      >
        {(
          [
            { id: 'landing', label: 'التطبيق', icon: Smartphone },
            { id: 'prayers', label: 'المواقيت', icon: Clock },
            { id: 'quran', label: 'المصحف', icon: BookOpen },
            { id: 'adhkar', label: 'الأذكار', icon: Sparkles },
          ] as Array<{ id: WebsiteSection; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-title transition-colors ${
                active ? 'text-[#281800] font-bold' : 'text-[#A9ABB4]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="website-mobile-nav-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-[#F4B858]"
                />
              )}
              <Icon className="relative z-10 w-4 h-4 mb-0.5" aria-hidden="true" />
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Honest APK Download / Build Guide Modal when binary is not yet attached */}
      {downloadModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تحميل تطبيق صلاتك للأندرويد"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5 animate-backdrop-enter"
            onClick={() => setDownloadModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#F9F9FF] dark:bg-[#161922] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 text-start shadow-2xl animate-sheet-enter"
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#F4B858]/20 text-[#805600] dark:text-[#F4B858] inline-flex items-center justify-center shrink-0">
                    <Download className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      حزمة الأندرويد (APK)
                    </h3>
                    <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                      الإصدار {apkMeta.version} · {apkMeta.minAndroid}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDownloadModalOpen(false)}
                  aria-label="إغلاق"
                  className="w-9 h-9 rounded-full bg-[#ECEDF8] dark:bg-[#232734] text-[#504537] dark:text-[#A9ABB4] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#1D212D] border border-[#D4C4B1]/60 dark:border-[#2A2E37] p-4 text-xs sm:text-[13px] leading-[1.8] text-[#504537] dark:text-[#CBD0DC] space-y-2.5">
                <p>
                  لتفعيل التحميل المباشر لجميع زوّار الموقع، يمكن بناء ملف <strong className="text-[#191C23] dark:text-[#F5F6FA]">APK</strong> من مجلد الأندرويد (أو عبر <span className="font-semibold">GitHub Actions</span> باسم <span className="font-semibold">Salat-Android-APK</span>).
                </p>
                <p className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    بعدها ضَع الملف في <span dir="ltr" className="font-mono font-semibold text-[#191C23] dark:text-[#F5F6FA]">public/downloads/salat.apk</span> أو أضف رابط التحميل في <span dir="ltr" className="font-mono font-semibold text-[#191C23] dark:text-[#F5F6FA]">VITE_APK_DOWNLOAD_URL</span> ليعمل هذا الزر فوراً.
                  </span>
                </p>
              </div>

              <div className="mt-5 flex flex-col gap-2.5">
                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={() => {
                      setDownloadModalOpen(false);
                      void install();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#F4B858] bg-[#F4B858]/14 text-[#805600] dark:text-[#FFD9A3] py-3 min-h-[46px] text-sm font-bold hover:opacity-90 transition-opacity"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>تثبيت نسخة الويب كتطبيق الآن</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setDownloadModalOpen(false);
                    onEnterMobileAppPreview();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F4B858] text-[#281800] py-3 min-h-[46px] text-sm font-bold hover:opacity-90 transition-opacity"
                >
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                  <span>معاينة تجربة التطبيق الكاملة الآن</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDownloadModalOpen(false)}
                  className="w-full rounded-2xl border border-[#D4C4B1] dark:border-[#2A2E37] py-2.5 text-xs font-semibold text-[#504537] dark:text-[#A9ABB4]"
                >
                  حسناً
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
