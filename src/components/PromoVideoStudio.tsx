import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Eye,
  Film,
  Hash,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  PROMO_TARGET_URL,
  PROMO_VIDEOS,
  PromoVideoSpec,
} from '../utils/promoVideos';
import {
  drawPromoFrame,
  exportPromoVideoToFile,
  ExportPromoResult,
  loadPromoAssets,
  PROMO_EXPORT_HEIGHT,
  PROMO_EXPORT_WIDTH,
  PromoAudioMode,
  startHalalPreviewAudio,
} from '../utils/promoVideoRenderer';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import appEmblemImg from '../assets/images/salat_app_icon_v2_1797088717521.jpg';

interface PromoVideoStudioProps {
  embedded?: boolean;
  onBackToWebsite?: () => void;
}

function formatClockSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export const PromoVideoStudio: React.FC<PromoVideoStudioProps> = ({
  embedded = false,
  onBackToWebsite,
}) => {
  const [selectedId, setSelectedId] = useState<string>(PROMO_VIDEOS[0].id);
  const selectedVideo: PromoVideoSpec = useMemo(
    () => PROMO_VIDEOS.find((v) => v.id === selectedId) ?? PROMO_VIDEOS[0],
    [selectedId]
  );

  const [audioMode, setAudioMode] = useState<PromoAudioMode>(selectedVideo.recommendedAudio);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [assetsReady, setAssetsReady] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<{
    result: ExportPromoResult;
    objectUrl: string;
    videoId: string;
  } | null>(null);
  const [batchState, setBatchState] = useState<{
    active: boolean;
    currentIdx: number;
    total: number;
    currentTitleAr: string;
    currentPct: number;
  } | null>(null);
  const [batchResults, setBatchResults] = useState<
    Array<{
      video: PromoVideoSpec;
      result: ExportPromoResult;
      objectUrl: string;
    }>
  >([]);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [kitTab, setKitTab] = useState<'script' | 'caption'>('script');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playbackAnchorRef = useRef<{ startedAtMs: number; offsetSec: number }>({
    startedAtMs: 0,
    offsetSec: 0,
  });
  const previewAudioCleanupRef = useRef<(() => void) | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const lastObjectUrlRef = useRef<string | null>(null);
  const batchObjectUrlsRef = useRef<string[]>([]);

  // Clean up object URLs & preview audio on unmount
  useEffect(() => {
    return () => {
      if (exportAbortRef.current) {
        exportAbortRef.current.abort();
      }
      if (lastObjectUrlRef.current) {
        URL.revokeObjectURL(lastObjectUrlRef.current);
      }
      batchObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      batchObjectUrlsRef.current = [];
      if (previewAudioCleanupRef.current) {
        previewAudioCleanupRef.current();
        previewAudioCleanupRef.current = null;
      }
    };
  }, []);

  // Preload high-res canvas images + Arabic fonts
  useEffect(() => {
    let active = true;
    void loadPromoAssets().then(() => {
      if (active) setAssetsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Draw current preview frame whenever time, video, safe zones, or assets change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    void loadPromoAssets().then((assets) => {
      if (cancelled) return;
      drawPromoFrame(ctx, selectedVideo, currentTimeSec, assets, {
        showSafeZones,
        audioMode,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [selectedVideo, currentTimeSec, showSafeZones, audioMode, assetsReady]);

  // Playback animation loop + halal procedural preview sound
  useEffect(() => {
    if (!isPlaying) {
      if (previewAudioCleanupRef.current) {
        previewAudioCleanupRef.current();
        previewAudioCleanupRef.current = null;
      }
      return;
    }

    const offset = currentTimeSec >= selectedVideo.durationSec ? 0 : currentTimeSec;
    playbackAnchorRef.current = {
      startedAtMs: performance.now(),
      offsetSec: offset,
    };

    if (previewAudioCleanupRef.current) {
      previewAudioCleanupRef.current();
    }
    previewAudioCleanupRef.current = startHalalPreviewAudio(
      audioMode,
      selectedVideo,
      offset
    );

    let rafId = 0;
    const step = () => {
      const elapsed = (performance.now() - playbackAnchorRef.current.startedAtMs) / 1000;
      const nextTime = playbackAnchorRef.current.offsetSec + elapsed;
      if (nextTime >= selectedVideo.durationSec) {
        setCurrentTimeSec(selectedVideo.durationSec);
        setIsPlaying(false);
        return;
      }
      setCurrentTimeSec(nextTime);
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      if (previewAudioCleanupRef.current) {
        previewAudioCleanupRef.current();
        previewAudioCleanupRef.current = null;
      }
    };
    // Intentionally exclude currentTimeSec so RAF manages continuous updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, selectedVideo, audioMode]);

  const handleSelectVideo = (video: PromoVideoSpec) => {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    setIsPlaying(false);
    setSelectedId(video.id);
    setCurrentTimeSec(0);
    setAudioMode(video.recommendedAudio);
    setExportError(null);
  };

  const handleTogglePlay = () => {
    triggerHaptic('tap');
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (currentTimeSec >= selectedVideo.durationSec - 0.15) {
      setCurrentTimeSec(0);
    }
    setIsPlaying(true);
  };

  const handleRestartPreview = () => {
    triggerHaptic('tap');
    setCurrentTimeSec(0);
    setIsPlaying(true);
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      triggerHaptic('success');
      uiSounds.playSoftTap();
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      // Fallback ignored
    }
  };

  const triggerBrowserFileSave = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const isBusy = exporting || Boolean(batchState?.active);

  const handleStartExport = async () => {
    if (isBusy) return;
    setIsPlaying(false);
    setExportError(null);
    setExportProgress(0);
    setExporting(true);
    triggerHaptic('tap');

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportPromoVideoToFile(
        selectedVideo,
        audioMode,
        (pct) => setExportProgress(pct),
        controller.signal
      );

      if (lastObjectUrlRef.current) {
        URL.revokeObjectURL(lastObjectUrlRef.current);
      }
      const objectUrl = URL.createObjectURL(result.blob);
      lastObjectUrlRef.current = objectUrl;
      setLastExport({ result, objectUrl, videoId: selectedVideo.id });
      triggerHaptic('success');
      uiSounds.playSoftTap();
      triggerBrowserFileSave(objectUrl, result.filename);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setExportError(
          err instanceof Error
            ? err.message
            : 'تعذر تصدير الفيديو في هذا المتصفح، جرّب Chrome أو Edge.'
        );
      }
    } finally {
      setExporting(false);
      exportAbortRef.current = null;
    }
  };

  const handleStartBatchExport = async () => {
    if (isBusy) return;
    setIsPlaying(false);
    setExportError(null);
    batchObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    batchObjectUrlsRef.current = [];
    setBatchResults([]);
    triggerHaptic('tap');

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      for (let i = 0; i < PROMO_VIDEOS.length; i++) {
        if (controller.signal.aborted) break;
        const vid = PROMO_VIDEOS[i];
        setBatchState({
          active: true,
          currentIdx: i + 1,
          total: PROMO_VIDEOS.length,
          currentTitleAr: vid.shortTitleAr,
          currentPct: 0,
        });

        const modeForVideo: PromoAudioMode =
          audioMode === 'silent' || audioMode === 'nature'
            ? audioMode
            : vid.recommendedAudio;

        const res = await exportPromoVideoToFile(
          vid,
          modeForVideo,
          (pct) =>
            setBatchState((prev) =>
              prev ? { ...prev, currentPct: pct } : prev
            ),
          controller.signal
        );

        const objectUrl = URL.createObjectURL(res.blob);
        batchObjectUrlsRef.current.push(objectUrl);
        setBatchResults((prev) => [...prev, { video: vid, result: res, objectUrl }]);
        triggerBrowserFileSave(objectUrl, res.filename);

        if (i < PROMO_VIDEOS.length - 1 && !controller.signal.aborted) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
      if (!controller.signal.aborted) {
        triggerHaptic('success');
        uiSounds.playSoftTap();
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setExportError(
          err instanceof Error
            ? err.message
            : 'تعذر تصدير بعض الفيديوهات في هذا المتصفح، جرّب Chrome أو Edge.'
        );
      }
    } finally {
      setBatchState(null);
      exportAbortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    if (exportAbortRef.current) {
      exportAbortRef.current.abort();
      exportAbortRef.current = null;
    }
    setExporting(false);
    setExportProgress(0);
    setBatchState(null);
  };

  const fullVoiceoverText = useMemo(
    () =>
      selectedVideo.voiceoverScript
        .map((cue) => `[${cue.timeRange}]\n${cue.textAr}`)
        .join('\n\n'),
    [selectedVideo]
  );

  const fullCaptionAndTags = useMemo(
    () => `${selectedVideo.socialCaptionAr}\n\n${selectedVideo.hashtagsAr}`,
    [selectedVideo]
  );

  const activeSceneIndex = useMemo(() => {
    const idx = selectedVideo.scenes.findIndex(
      (s) => currentTimeSec >= s.startSec && currentTimeSec < s.endSec
    );
    return idx === -1 ? selectedVideo.scenes.length - 1 : idx;
  }, [selectedVideo, currentTimeSec]);

  return (
    <div
      className={
        embedded
          ? 'w-full text-[#191C23] dark:text-[#F5F6FA] flex flex-col gap-6'
          : 'min-h-screen w-full bg-[#F9F9FF] dark:bg-[#10131A] text-[#191C23] dark:text-[#F5F6FA] flex flex-col'
      }
    >
      {/* Top Bar when opened as dedicated studio page */}
      {!embedded && (
        <header className="sticky top-0 z-30 border-b border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F9F9FF]/95 dark:bg-[#10131A]/95 backdrop-blur">
          <div className="max-w-6xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={appEmblemImg}
                alt="صلاتك"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover border border-[#F4B858]/40 shrink-0"
              />
              <span className="font-display text-base sm:text-lg font-bold whitespace-nowrap truncate">
                استوديو فيديوهات ترويج تطبيق صلاتك
              </span>
            </div>

            {onBackToWebsite && (
              <button
                type="button"
                onClick={onBackToWebsite}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2 min-h-[40px] text-xs font-bold whitespace-nowrap shrink-0"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                <span>العودة للموقع</span>
              </button>
            )}
          </div>
        </header>
      )}

      <div className={embedded ? 'flex flex-col gap-6' : 'max-w-6xl mx-auto w-full px-5 sm:px-6 py-7 flex flex-col gap-7'}>
        {/* Hero Intro & Quick Domain Copy */}
        <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#805600] dark:text-[#F4B858]">
              <Film className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>5 فيديوهات عمودية (9:16 Reels & TikTok) بدقة HD 1080×1920</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold leading-snug">
              صدّر فيديوهات إعلانية جاهزة للنشر تعرّف الناس بكل مميزات تطبيق «صلاتك»
            </h1>
            <p className="text-xs sm:text-sm text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
              كل فيديو ينتهي بدعوة واضحة للتحميل من موقعك الرسمي، ومعه نص التعليق الصوتي بالثواني والوصف والهاشتاغات الجاهزة لإنستغرام وتيك توك.
            </p>
          </div>

          <div className="flex flex-col gap-2 shrink-0 rounded-2xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] p-3.5 min-w-[230px]">
            <span className="text-[11px] font-semibold text-[#504537] dark:text-[#A9ABB4]">
              رابط التحميل داخل الفيديوهات والوصف:
            </span>
            <div className="flex items-center justify-between gap-2">
              <span dir="ltr" className="text-xs font-bold text-[#805600] dark:text-[#F4B858] truncate">
                {PROMO_TARGET_URL}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyText('site-url', PROMO_TARGET_URL)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F4B858] text-[#281800] px-2.5 py-1.5 min-h-[34px] text-[11px] font-bold whitespace-nowrap"
              >
                {copiedKey === 'site-url' ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>تم</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>نسخ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* 5 Campaign Selector Strip */}
        <section aria-label="اختر الفيديو الإعلاني" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {PROMO_VIDEOS.map((vid) => {
            const active = vid.id === selectedVideo.id;
            return (
              <button
                key={vid.id}
                type="button"
                onClick={() => handleSelectVideo(vid)}
                className={`text-start rounded-2xl border p-3.5 transition-colors flex flex-col gap-1.5 min-h-[86px] ${
                  active
                    ? 'bg-[#F4B858]/15 border-[#F4B858] text-[#191C23] dark:text-[#F5F6FA]'
                    : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1] dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4] hover:border-[#F4B858]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                  <span className={active ? 'text-[#805600] dark:text-[#F4B858]' : ''}>
                    فيديو {vid.orderNum}
                  </span>
                  <span>{vid.durationSec} ثانية</span>
                </div>
                <span className="font-display text-xs sm:text-sm font-bold leading-snug text-[#191C23] dark:text-[#F5F6FA]">
                  {vid.shortTitleAr}
                </span>
              </button>
            );
          })}
        </section>

        {/* Main Studio Workspace: Live 9:16 Stage + Export & Script */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live 9:16 Vertical Preview Player */}
          <div className="lg:col-span-5 flex flex-col items-center gap-4 rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5">
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#191C23] dark:text-[#F5F6FA]">
                معاينة حية (9:16)
              </span>
              <button
                type="button"
                onClick={() => setShowSafeZones((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 min-h-[36px] text-[11px] font-semibold transition-colors ${
                  showSafeZones
                    ? 'border-sky-400 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : 'border-[#D4C4B1] dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showSafeZones ? 'إخفاء حدود المنصات' : 'إظهار حدود تيك توك/ريلز'}</span>
              </button>
            </div>

            {/* 9:16 Canvas Viewport */}
            <div className="relative w-full max-w-[310px] sm:max-w-[330px] aspect-[9/16] rounded-[26px] overflow-hidden border-2 border-[#D4C4B1] dark:border-[#2A2E37] bg-[#090D18] shadow-2xl">
              <canvas
                ref={canvasRef}
                width={PROMO_EXPORT_WIDTH}
                height={PROMO_EXPORT_HEIGHT}
                onClick={handleTogglePlay}
                className="w-full h-full block cursor-pointer"
              />
              {!isPlaying && (
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label="تشغيل المعاينة"
                  className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors"
                >
                  <span className="w-14 h-14 rounded-full bg-[#F4B858] text-[#281800] flex items-center justify-center shadow-lg">
                    <Play className="w-6 h-6 fill-current ms-0.5" aria-hidden="true" />
                  </span>
                </button>
              )}
            </div>

            {/* Timeline Scrubber & Transport Controls */}
            <div className="w-full flex flex-col gap-2.5">
              <input
                type="range"
                min={0}
                max={selectedVideo.durationSec}
                step={0.05}
                value={currentTimeSec}
                aria-label="شريط وقت المعاينة"
                onChange={(e) => {
                  setIsPlaying(false);
                  setCurrentTimeSec(Number(e.target.value));
                }}
                className="w-full accent-[#F4B858] cursor-pointer"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2 min-h-[40px] text-xs font-bold"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>إيقاف</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>تشغيل</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartPreview}
                    aria-label="إعادة من البداية"
                    className="inline-flex items-center justify-center rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] px-3 py-2 min-h-[40px] text-xs font-semibold hover:border-[#F4B858]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <span className="text-xs font-bold tabular-nums text-[#504537] dark:text-[#A9ABB4]">
                  {formatClockSec(currentTimeSec)} / {formatClockSec(selectedVideo.durationSec)}
                </span>
              </div>

              {/* Scene Jump Strip */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {selectedVideo.scenes.map((sc, idx) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentTimeSec(sc.startSec + 0.35);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 min-h-[32px] text-[11px] font-semibold transition-colors tabular-nums ${
                      idx === activeSceneIndex
                        ? 'bg-[#F4B858]/20 text-[#805600] dark:text-[#F4B858] border border-[#F4B858]/60'
                        : 'bg-[#F9F9FF] dark:bg-[#10131A] text-[#504537] dark:text-[#A9ABB4] border border-[#D4C4B1] dark:border-[#2A2E37]'
                    }`}
                  >
                    مشهد {idx + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Export Controls + Script + Social Caption */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Selected Video Brief & Features Covered */}
            <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 sm:p-6 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#805600] dark:text-[#F4B858] font-bold">
                <span>
                  فيديو {selectedVideo.orderNum} · {selectedVideo.targetAudienceAr}
                </span>
                <span className="tabular-nums">{selectedVideo.durationSec} ثانية</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold">
                {selectedVideo.titleAr}
              </h2>
              <p className="text-xs sm:text-sm text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                {selectedVideo.subtitleAr}
              </p>

              <div className="pt-1 flex flex-col gap-1.5">
                <span className="text-xs font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  المميزات التي يشرحها هذا الفيديو:
                </span>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#504537] dark:text-[#CBD0DC]">
                  {selectedVideo.featuresCovered.map((feat) => (
                    <li key={feat} className="flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* HD Export & Audio Selection Card */}
            <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#191C23] dark:text-[#F5F6FA]">
                    الصوت داخل الفيديو (تلاوة مشهورة للشيخ ياسر الدوسري)
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    بدون موسيقى ولا أذان ✓
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'yasser_zumar',
                        label: 'ياسر الدوسري — سورة الزمر (المقطع الأشهر)',
                        Icon: Volume2,
                      },
                      {
                        id: 'yasser_muminun',
                        label: 'ياسر الدوسري — قد أفلح المؤمنون (الصلاة)',
                        Icon: Volume2,
                      },
                      {
                        id: 'nature',
                        label: 'نسيم وماء هادئ (حلال)',
                        Icon: Wind,
                      },
                      {
                        id: 'silent',
                        label: 'صامت (للتعليق بصوتك)',
                        Icon: VolumeX,
                      },
                    ] as Array<{ id: PromoAudioMode; label: string; Icon: React.ElementType }>
                  ).map(({ id, label, Icon }) => {
                    const active = audioMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={isBusy}
                        onClick={() => setAudioMode(id)}
                        className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 min-h-[44px] text-xs font-bold transition-colors ${
                          active
                            ? 'bg-[#F4B858] text-[#281800] border-[#F4B858]'
                            : 'bg-[#F9F9FF] dark:bg-[#10131A] border-[#D4C4B1] dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {batchState?.active ? (
                <div className="rounded-2xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#F4B858]/60 p-4 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <span>
                      جارٍ تجهيز جميع الفيديوهات: فيديو {batchState.currentIdx} من {batchState.total} ({batchState.currentTitleAr})
                    </span>
                    <span className="tabular-nums text-[#805600] dark:text-[#F4B858]">
                      {batchState.currentPct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#ECEDF8] dark:bg-[#2A2E37] overflow-hidden">
                    <div
                      className="h-full bg-[#F4B858] transition-all duration-150"
                      style={{
                        width: `${Math.round(
                          (((batchState.currentIdx - 1) + batchState.currentPct / 100) /
                            batchState.total) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#504537] dark:text-[#A9ABB4]">
                    <span>
                      يُرجى إبقاء الصفحة مفتوحة (تستغرق الفيديوهات الخمسة نحو دقيقتين —{' '}
                      {audioMode === 'silent' || audioMode === 'nature'
                        ? audioMode === 'silent'
                          ? 'صامت'
                          : 'نسيم وماء'
                        : 'تلاوة الشيخ ياسر الدوسري'}
                      ).
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelExport}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4C4B1] dark:border-[#2A2E37] px-2.5 py-1 font-bold text-rose-500"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      <span>إلغاء الكل</span>
                    </button>
                  </div>
                </div>
              ) : exporting ? (
                <div className="rounded-2xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#F4B858]/50 p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span>جارٍ تسجيل وتصدير الفيديو بدقة 1080×1920…</span>
                    <span className="tabular-nums text-[#805600] dark:text-[#F4B858]">
                      {exportProgress}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#ECEDF8] dark:bg-[#2A2E37] overflow-hidden">
                    <div
                      className="h-full bg-[#F4B858] transition-all duration-150"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#504537] dark:text-[#A9ABB4]">
                    <span>يُرجى إبقاء هذه الصفحة مفتوحة بضع ثوانٍ حتى يكتمل التصدير.</span>
                    <button
                      type="button"
                      onClick={handleCancelExport}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4C4B1] dark:border-[#2A2E37] px-2.5 py-1 font-bold text-rose-500"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      <span>إلغاء</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleStartExport()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F4B858] text-[#281800] px-5 py-3.5 min-h-[52px] text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>تصدير وتحميل فيديو {selectedVideo.orderNum} بدقة HD (9:16)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStartBatchExport()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#10131A] dark:bg-[#F9F9FF] text-[#F5F6FA] dark:text-[#10131A] border border-[#F4B858] px-5 py-3.5 min-h-[52px] text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity"
                  >
                    <Film className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                    <span>تحميل جميع الفيديوهات ({PROMO_VIDEOS.length})</span>
                  </button>
                </div>
              )}

              {exportError && (
                <p className="text-xs font-semibold text-rose-500">{exportError}</p>
              )}

              {lastExport && (
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      تم تجهيز الفيديو بنجاح ({lastExport.result.ext.toUpperCase()})
                    </span>
                    <span className="text-[11px] text-[#504537] dark:text-[#CBD0DC]">
                      جاهز للرفع مباشرة إلى TikTok أو Instagram Reels أو CapCut لإضافة صوتك.
                    </span>
                  </div>
                  <a
                    href={lastExport.objectUrl}
                    download={lastExport.result.filename}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3.5 py-2 min-h-[38px] text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>حفظ مرة أخرى</span>
                  </a>
                </div>
              )}

              {batchResults.length > 0 && (
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      الفيديوهات الجاهزة للحفظ ({batchResults.length} / {PROMO_VIDEOS.length})
                    </span>
                    <span className="text-[11px] text-[#504537] dark:text-[#CBD0DC]">
                      اضغط «حفظ» لأي فيديو إذا أوقف المتصفح التحميل التلقائي
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {batchResults.map(({ video, result, objectUrl }) => (
                      <div
                        key={video.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-emerald-500/25 px-3 py-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-bold text-[#805600] dark:text-[#F4B858] tabular-nums shrink-0">
                            {video.orderNum}
                          </span>
                          <span className="text-xs font-bold truncate">
                            {video.shortTitleAr}
                          </span>
                          <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4] shrink-0">
                            ({result.ext.toUpperCase()})
                          </span>
                        </div>
                        <a
                          href={objectUrl}
                          download={result.filename}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 min-h-[34px] text-xs font-bold shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>حفظ</span>
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Voiceover Script & Ready-to-Post Social Caption Tabs */}
            <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={kitTab === 'script'}
                    onClick={() => setKitTab('script')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 min-h-[38px] text-xs font-bold transition-colors ${
                      kitTab === 'script'
                        ? 'bg-[#F4B858] text-[#281800]'
                        : 'text-[#504537] dark:text-[#A9ABB4]'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>التعليق الصوتي (بالثواني)</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={kitTab === 'caption'}
                    onClick={() => setKitTab('caption')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 min-h-[38px] text-xs font-bold transition-colors ${
                      kitTab === 'caption'
                        ? 'bg-[#F4B858] text-[#281800]'
                        : 'text-[#504537] dark:text-[#A9ABB4]'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>وصف تيك توك وإنستغرام والهاشتاغات</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      kitTab === 'script' ? 'voiceover' : 'caption',
                      kitTab === 'script' ? fullVoiceoverText : fullCaptionAndTags
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2 min-h-[38px] text-xs font-bold hover:border-[#F4B858]"
                >
                  {copiedKey === (kitTab === 'script' ? 'voiceover' : 'caption') ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                      <span>
                        {kitTab === 'script' ? 'نسخ النص الصوتي' : 'نسخ الوصف والهاشتاغات'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {kitTab === 'script' ? (
                <div className="flex flex-col gap-2.5">
                  <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                    يمكنك تسجيل صوتك بهذه الجمل فوق الفيديو في تيك توك أو إنستغرام لتحصل على أعلى تفاعل وانتشار:
                  </p>
                  <div className="divide-y divide-[#D4C4B1]/50 dark:divide-[#2A2E37] rounded-2xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-4">
                    {selectedVideo.voiceoverScript.map((cue) => (
                      <div key={cue.timeRange} className="py-3 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-4">
                        <span
                          dir="ltr"
                          className="text-[11px] font-bold tabular-nums text-[#805600] dark:text-[#F4B858] shrink-0"
                        >
                          {cue.timeRange}
                        </span>
                        <p className="text-xs sm:text-sm leading-relaxed text-[#191C23] dark:text-[#F5F6FA]">
                          {cue.textAr}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="rounded-2xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] p-4">
                    <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-[#191C23] dark:text-[#F5F6FA]">
                      {selectedVideo.socialCaptionAr}
                    </pre>
                  </div>
                  <div className="rounded-2xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-4 py-3 flex items-start gap-2 text-xs text-[#805600] dark:text-[#F4B858] font-semibold leading-relaxed">
                    <Hash className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{selectedVideo.hashtagsAr}</span>
                  </div>
                </div>
              )}

              {/* Quick 5-day launch guide */}
              <div className="pt-2 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] text-[11px] text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                <strong className="text-[#191C23] dark:text-[#F5F6FA]">نصيحة للانتشار:</strong>{' '}
                انشر فيديو الشامل (01) وثبّته في أعلى الحساب (Pin)، ثم انشر فيديو كل يوم من الفيديوهات (02 إلى 05)، وضع رابط{' '}
                <span dir="ltr" className="font-bold text-[#805600] dark:text-[#F4B858]">
                  {PROMO_TARGET_URL}
                </span>{' '}
                في البايو وأول تعليق مثبّت.
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
