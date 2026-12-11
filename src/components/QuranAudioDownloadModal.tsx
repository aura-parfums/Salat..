import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Download,
  Headphones,
  Loader2,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  AudioDownloadProgress,
  downloadQuranAudioForReciter,
  fetchSurahList,
  formatQuranPluralAyahs,
  normalizeArabicSearch,
  QURAN_RECITERS,
  QuranSurahMeta,
} from '../utils/quranApi';
import {
  clearOfflineAudioForReciter,
  clearOfflineSurahAudioForReciter,
  getOfflineSurahCountsForReciter,
} from '../utils/quranAudioOfflineDb';
import { uiSounds } from '../utils/uiSounds';

interface QuranAudioDownloadModalProps {
  open: boolean;
  onClose: () => void;
  surahs: QuranSurahMeta[];
  activeReciterId: string;
  onSelectReciter: (reciterId: string) => void;
}

const TOTAL_QURAN_AYAHS = 6236;

export const QuranAudioDownloadModal: React.FC<QuranAudioDownloadModalProps> = ({
  open,
  onClose,
  surahs,
  activeReciterId,
  onSelectReciter,
}) => {
  const [localSurahs, setLocalSurahs] = useState<QuranSurahMeta[]>(surahs);
  const [loadingSurahs, setLoadingSurahs] = useState(false);
  const [surahsError, setSurahsError] = useState<string | null>(null);

  const [selectedReciterId, setSelectedReciterId] = useState(activeReciterId);
  const [cachedStats, setCachedStats] = useState<{
    totalAyahs: number;
    bySurah: Record<number, number>;
  }>({ totalAyahs: 0, bySurah: {} });
  const [loadingStats, setLoadingStats] = useState(false);

  const [downloadingScope, setDownloadingScope] = useState<'full' | number | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<AudioDownloadProgress | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [surahQuery, setSurahQuery] = useState('');

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (surahs.length > 0) {
      setLocalSurahs(surahs);
      setSurahsError(null);
    }
  }, [surahs]);

  const ensureSurahsLoaded = useCallback(async () => {
    if (localSurahs.length === 114) return;
    setLoadingSurahs(true);
    setSurahsError(null);
    try {
      const list = await fetchSurahList();
      setLocalSurahs(list);
    } catch (err) {
      setSurahsError(
        err instanceof Error ? err.message : 'تعذر تحميل فهرس السور، تأكد من اتصالك بالإنترنت'
      );
    } finally {
      setLoadingSurahs(false);
    }
  }, [localSurahs.length]);

  useEffect(() => {
    if (open) {
      setSelectedReciterId(activeReciterId);
      setConfirmClear(false);
      setDownloadError(null);
      if (localSurahs.length === 0) {
        void ensureSurahsLoaded();
      }
    } else {
      abortRef.current?.abort();
      setDownloadingScope(null);
      setDownloadProgress(null);
    }
  }, [open, activeReciterId, localSurahs.length, ensureSurahsLoaded]);

  const refreshStats = useCallback(async (reciterId: string) => {
    setLoadingStats(true);
    try {
      const stats = await getOfflineSurahCountsForReciter(reciterId);
      setCachedStats(stats);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setConfirmClear(false);
    setDownloadError(null);
    void refreshStats(selectedReciterId);
  }, [open, selectedReciterId, refreshStats]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const selectedReciter = useMemo(
    () => QURAN_RECITERS.find((r) => r.id === selectedReciterId) ?? QURAN_RECITERS[0],
    [selectedReciterId]
  );

  const totalQuranAyahs = useMemo(() => {
    if (localSurahs.length === 114) {
      return localSurahs.reduce((sum, s) => sum + s.numberOfAyahs, 0);
    }
    return TOTAL_QURAN_AYAHS;
  }, [localSurahs]);

  const completedSurahsCount = useMemo(() => {
    if (localSurahs.length === 0) return 0;
    let count = 0;
    for (const s of localSurahs) {
      if ((cachedStats.bySurah[s.number] ?? 0) >= s.numberOfAyahs) {
        count++;
      }
    }
    return count;
  }, [localSurahs, cachedStats]);

  const filteredSurahs = useMemo(() => {
    const q = normalizeArabicSearch(surahQuery);
    if (!q) return localSurahs;
    return localSurahs.filter(
      (s) =>
        normalizeArabicSearch(s.name).includes(q) ||
        normalizeArabicSearch(s.englishName).toLowerCase().includes(q.toLowerCase()) ||
        String(s.number) === surahQuery.trim()
    );
  }, [localSurahs, surahQuery]);

  if (!open || typeof document === 'undefined') return null;

  const stopActiveDownload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setDownloadingScope(null);
  };

  const handleStartDownload = async (surahNumbers?: number[]) => {
    if (localSurahs.length === 0) {
      await ensureSurahsLoaded();
      return;
    }
    if (downloadingScope !== null) {
      stopActiveDownload();
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const scope: 'full' | number =
      surahNumbers && surahNumbers.length === 1 ? surahNumbers[0] : 'full';
    setDownloadingScope(scope);
    setConfirmClear(false);
    setDownloadError(null);
    uiSounds.playSoftTap();

    try {
      const result = await downloadQuranAudioForReciter(selectedReciterId, localSurahs, {
        surahNumbers,
        signal: controller.signal,
        onProgress: (prog) => {
          setDownloadProgress(prog);
        },
      });
      if (!controller.signal.aborted) {
        if (result.failed > 0 && result.completed === 0) {
          setDownloadError('تعذر تنزيل التلاوة الآن. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى.');
        } else if (result.failed > 0) {
          setDownloadError(
            `تعذر تحميل ${formatQuranPluralAyahs(result.failed)} بسبب انقطاع الشبكة. اضغط استكمال لإتمام الباقي.`
          );
        } else if (result.completed >= result.total && result.total > 0) {
          uiSounds.playSuccessChime();
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        setDownloadError('حدث خطأ أثناء التنزيل. يرجى المحاولة مجدداً.');
      }
    } finally {
      setDownloadingScope(null);
      abortRef.current = null;
      await refreshStats(selectedReciterId);
    }
  };

  const handleSwitchReciter = (nextId: string) => {
    if (nextId === selectedReciterId) return;
    uiSounds.playSoftTap();
    stopActiveDownload();
    setDownloadProgress(null);
    setDownloadError(null);
    setSelectedReciterId(nextId);
  };

  const handleDeleteReciterAudio = async () => {
    uiSounds.playSoftTap();
    stopActiveDownload();
    setDownloadProgress(null);
    setDownloadError(null);
    await clearOfflineAudioForReciter(selectedReciterId);
    setConfirmClear(false);
    await refreshStats(selectedReciterId);
  };

  const handleDeleteSurahAudio = async (surahNumber: number) => {
    uiSounds.playSoftTap();
    await clearOfflineSurahAudioForReciter(selectedReciterId, surahNumber);
    await refreshStats(selectedReciterId);
  };

  const isFullDone = localSurahs.length === 114 && completedSurahsCount === 114;
  const fullPercent = Math.min(
    100,
    Math.round((cachedStats.totalAyahs / Math.max(1, totalQuranAyahs)) * 100)
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="تحميل القرآن الكريم صوتياً"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[88dvh] rounded-t-3xl sm:rounded-3xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1]/75 dark:border-[#2A2E37] shadow-2xl flex flex-col overflow-hidden animate-sheet-enter">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37] flex items-center justify-between gap-3 bg-[#F2F3FD] dark:bg-[#191C23]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#F4B858]/18 text-[#805600] dark:text-[#F4B858] flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col min-w-0">
              <h2 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA] truncate">
                تحميل التلاوة بدون إنترنت
              </h2>
              <p className="text-xs text-[#504537] dark:text-[#A9ABB4] truncate">
                اختر قارئاً واحداً فقط لحفظ تلاوته دون تحميل باقي القراء
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#504537] dark:text-[#A9ABB4] hover:bg-[#ECEDF8] dark:hover:bg-[#272A31] transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {/* 1. Reciter Picker (Single Reciter Selection) */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#504537] dark:text-[#A9ABB4]">
                القارئ المختار للتحميل
              </span>
              {selectedReciterId !== activeReciterId && (
                <button
                  type="button"
                  onClick={() => {
                    uiSounds.playSoftTap();
                    onSelectReciter(selectedReciterId);
                  }}
                  className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] hover:underline"
                >
                  اعتماد هذا القارئ للتلاوة
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {QURAN_RECITERS.map((reciter) => {
                const isSelected = reciter.id === selectedReciterId;
                const isCurrentActive = reciter.id === activeReciterId;
                return (
                  <button
                    key={reciter.id}
                    type="button"
                    onClick={() => handleSwitchReciter(reciter.id)}
                    className={`rounded-2xl border px-3 py-2.5 min-h-[52px] flex flex-col items-start justify-center gap-0.5 text-start transition-colors ${
                      isSelected
                        ? 'bg-[#F4B858]/16 border-[#F4B858] text-[#191C23] dark:text-[#F5F6FA]'
                        : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/70 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]/50'
                    }`}
                  >
                    <span className="text-xs font-bold leading-snug">{reciter.nameAr}</span>
                    <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">
                      {isCurrentActive ? 'القارئ الحالي · ' : ''}
                      {reciter.styleAr}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Summary & Full Reciter Download Card */}
          <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37] p-4 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  تلاوة {selectedReciter.nameAr}
                </span>
                <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                  {loadingStats
                    ? 'جارٍ فحص الملفات المحفوظة...'
                    : `${completedSurahsCount} / 114 سورة مكتملة · ${cachedStats.totalAyahs} / ${totalQuranAyahs} آية`}
                </span>
              </div>

              <span className="rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] px-2.5 py-1 text-xs font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                {fullPercent}%
              </span>
            </div>

            {/* Progress Bar */}
            <div className="h-2 rounded-full overflow-hidden bg-[#D4C4B1]/45 dark:bg-[#2A2E37]">
              <div
                className="h-full rounded-full bg-gradient-to-l from-[#F7C266] to-[#E8A73B] transition-all duration-300"
                style={{
                  width: `${
                    downloadingScope !== null && downloadProgress && downloadProgress.total > 0
                      ? Math.min(
                          100,
                          Math.round((downloadProgress.completed / downloadProgress.total) * 100)
                        )
                      : fullPercent
                  }%`,
                }}
              />
            </div>

            {downloadingScope !== null && downloadProgress && (
              <div className="flex items-center justify-between text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                <span>
                  جارٍ التحميل: {downloadProgress.completed} / {downloadProgress.total} آية
                </span>
                {downloadProgress.failed > 0 && (
                  <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">
                    تعذر {downloadProgress.failed}
                  </span>
                )}
              </div>
            )}

            {downloadError && (
              <div
                role="alert"
                className="rounded-xl bg-[#BA1A1A]/10 border border-[#BA1A1A]/30 px-3 py-2 flex items-center gap-2 text-xs text-[#BA1A1A] dark:text-[#FFB4AB]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{downloadError}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {downloadingScope === 'full' ? (
                <button
                  type="button"
                  onClick={stopActiveDownload}
                  className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#BA1A1A] text-white px-4 py-2.5 min-h-[44px] text-xs font-semibold hover:opacity-95 transition-opacity"
                >
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>إيقاف التحميل مؤقتاً</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isFullDone || loadingSurahs}
                  onClick={() => void handleStartDownload()}
                  className={`flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 min-h-[44px] text-xs font-semibold transition-colors ${
                    isFullDone
                      ? 'bg-[#805600]/12 dark:bg-[#F4B858]/16 border border-[#F4B858]/40 text-[#805600] dark:text-[#FFD9A3]'
                      : 'bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] hover:opacity-95 disabled:opacity-55'
                  }`}
                >
                  {loadingSurahs ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>جارٍ تجهيز قائمة السور...</span>
                    </>
                  ) : isFullDone ? (
                    <>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>المصحف الصوتي مكتمل لهذا القارئ</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {cachedStats.totalAyahs > 0
                          ? 'استكمال تحميل المصحف كاملاً'
                          : `تحميل المصحف كاملاً (${selectedReciter.nameAr})`}
                      </span>
                    </>
                  )}
                </button>
              )}

              {cachedStats.totalAyahs > 0 && downloadingScope === null && (
                confirmClear ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDeleteReciterAudio()}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#BA1A1A] text-white px-3 py-2.5 min-h-[44px] text-xs font-semibold"
                    >
                      <span>تأكيد الحذف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] px-3 py-2.5 min-h-[44px] text-xs font-semibold text-[#504537] dark:text-[#A9ABB4]"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    aria-label="حذف التلاوات المحفوظة لهذا القارئ"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1]/80 dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-[#BA1A1A] dark:text-[#FFB4AB] hover:bg-[#BA1A1A]/10 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>حذف المحفوظ</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* 3. Per-Surah Selective Offline Audio List */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#504537] dark:text-[#A9ABB4]">
                أو حمّل سوراً محددة
              </span>
              <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                114 سورة
              </span>
            </div>

            {loadingSurahs ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#504537] dark:text-[#A9ABB4]">
                <Loader2 className="w-4 h-4 animate-spin text-[#F4B858]" aria-hidden="true" />
                <span>جارٍ تحميل السور...</span>
              </div>
            ) : surahsError ? (
              <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37] p-5 flex flex-col items-center gap-3 text-center">
                <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">{surahsError}</p>
                <button
                  type="button"
                  onClick={() => void ensureSurahsLoaded()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2 min-h-[40px] text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>إعادة تحميل السور</span>
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={surahQuery}
                    onChange={(e) => setSurahQuery(e.target.value)}
                    placeholder="ابحث عن سورة لتحميل تلاوتها..."
                    className="w-full rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/80 dark:border-[#2A2E37] pr-10 pl-4 py-2.5 min-h-[44px] text-xs sm:text-sm text-[#191C23] dark:text-[#F5F6FA] placeholder:text-[#504537]/65 dark:placeholder:text-[#A9ABB4]/65 focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  {filteredSurahs.map((surah) => {
                    const savedCount = cachedStats.bySurah[surah.number] ?? 0;
                    const isSurahDone = savedCount >= surah.numberOfAyahs;
                    const isThisDownloading = downloadingScope === surah.number;

                    return (
                      <div
                        key={surah.number}
                        className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/65 dark:border-[#2A2E37] px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] text-xs font-bold text-[#805600] dark:text-[#FFD9A3] tabular-nums flex items-center justify-center shrink-0">
                            {surah.number}
                          </span>
                          <div className="flex flex-col min-w-0">
                            <span className="font-[var(--font-quran)] text-base font-bold text-[#191C23] dark:text-[#F5F6FA] truncate">
                              {surah.name}
                            </span>
                            <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                              {formatQuranPluralAyahs(surah.numberOfAyahs)}
                              {savedCount > 0 && !isSurahDone ? ` · محفوظ ${savedCount}` : ''}
                            </span>
                          </div>
                        </div>

                        {isThisDownloading ? (
                          <button
                            type="button"
                            onClick={stopActiveDownload}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2 min-h-[40px] text-xs font-semibold shrink-0 tabular-nums"
                          >
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>
                              {downloadProgress
                                ? `${downloadProgress.completed}/${downloadProgress.total}`
                                : 'إيقاف'}
                            </span>
                          </button>
                        ) : isSurahDone ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="inline-flex items-center gap-1 rounded-xl bg-[#805600]/12 dark:bg-[#F4B858]/16 px-3 py-2 min-h-[40px] text-xs font-semibold text-[#805600] dark:text-[#FFD9A3]">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>محفوظة</span>
                            </span>
                            <button
                              type="button"
                              disabled={downloadingScope !== null}
                              onClick={() => void handleDeleteSurahAudio(surah.number)}
                              aria-label={`حذف تلاوة ${surah.name}`}
                              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/65 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4] hover:text-[#BA1A1A] dark:hover:text-[#FFB4AB] disabled:opacity-40 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={downloadingScope !== null}
                            onClick={() => void handleStartDownload([surah.number])}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/70 dark:border-[#2A2E37] px-3 py-2 min-h-[40px] text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858] disabled:opacity-45 transition-colors shrink-0"
                          >
                            <Download
                              className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]"
                              aria-hidden="true"
                            />
                            <span>{savedCount > 0 ? 'استكمال' : 'تحميل'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
