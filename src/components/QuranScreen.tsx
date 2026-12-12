import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Loader2,
  MapPin,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import {
  downloadFullQuranOffline,
  fetchMushafPage,
  fetchSurahList,
  formatAyahText,
  formatQuranPluralAyahs,
  getOfflineQuranPageCount,
  getSurahStartPage,
  JUZ_START_PAGES,
  normalizeArabicSearch,
  prefetchMushafPage,
  QURAN_RECITERS,
  QuranAyah,
  QuranPageData,
  QuranSurahMeta,
} from '../utils/quranApi';
import { quranAudio, QuranQueueItem } from '../utils/quranAudio';
import {
  BLESSED_PASSAGES,
  BlessedPassageShortcut,
  getKhatmahRewardState,
  getSpecialPassageRewardState,
  getSurahRewardState,
  QuranRewardState,
} from '../data/quranRewards';
import { CelestialPeriod, MOSQUE_IMAGES } from '../utils/prayerService';
import { SanctuaryHeroBanner } from './SanctuaryHeroBanner';
import { QuranRewardModal } from './QuranRewardModal';
import { QuranAudioDownloadModal } from './QuranAudioDownloadModal';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { clearQuranMediaSession, setQuranMediaSession } from '../utils/notificationService';
import { ShareCardModal, ShareCardPayload } from './ShareCardModal';

const STORAGE_PROGRESS_KEY = 'prayer_app_quran_progress_v2';
const STORAGE_RECITER_KEY = 'prayer_app_quran_reciter_v1';
const STORAGE_FONT_SIZE_KEY = 'prayer_app_quran_font_size_v1';
const STORAGE_ACHIEVEMENTS_KEY = 'prayer_app_quran_achievements_v1';
const STORAGE_PAPER_KEY = 'prayer_app_quran_paper_v1';

type MushafPaperMode = 'classic' | 'parchment';

function loadPaperMode(): MushafPaperMode {
  try {
    const raw = localStorage.getItem(STORAGE_PAPER_KEY);
    if (raw === 'parchment' || raw === 'classic') return raw;
  } catch {
    // Ignore storage error
  }
  return 'classic';
}

interface QuranAchievements {
  completedSurahs: number[];
  readPages: number[];
  khatmahCount: number;
}

function loadAchievements(): QuranAchievements {
  try {
    const raw = localStorage.getItem(STORAGE_ACHIEVEMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<QuranAchievements>;
      return {
        completedSurahs: Array.isArray(parsed.completedSurahs) ? parsed.completedSurahs : [],
        readPages: Array.isArray(parsed.readPages) ? parsed.readPages : [],
        khatmahCount: typeof parsed.khatmahCount === 'number' ? parsed.khatmahCount : 0,
      };
    }
  } catch {
    // Ignore parse error
  }
  return { completedSurahs: [], readPages: [], khatmahCount: 0 };
}

function saveAchievements(data: QuranAchievements): void {
  try {
    localStorage.setItem(STORAGE_ACHIEVEMENTS_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage error
  }
}

interface ReadingProgress {
  pageNumber: number;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  globalAyahNumber: number;
  hasExplicitPin: boolean;
}

function loadProgress(): ReadingProgress {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ReadingProgress;
      if (parsed && parsed.pageNumber >= 1 && parsed.pageNumber <= 604) {
        return parsed;
      }
    }
  } catch {
    // Ignore parse errors
  }
  return {
    pageNumber: 1,
    surahNumber: 1,
    surahName: 'سُورَةُ ٱلْفَاتِحَةِ',
    ayahNumber: 1,
    globalAyahNumber: 1,
    hasExplicitPin: false,
  };
}

function saveProgress(progress: ReadingProgress): void {
  try {
    localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage error
  }
}

function loadReciter(): string {
  try {
    const raw = localStorage.getItem(STORAGE_RECITER_KEY);
    if (raw && QURAN_RECITERS.some((r) => r.id === raw)) return raw;
  } catch {
    // Ignore
  }
  return QURAN_RECITERS[0].id;
}

function loadFontSize(): number {
  try {
    const raw = Number(localStorage.getItem(STORAGE_FONT_SIZE_KEY));
    if (raw >= 20 && raw <= 34) return raw;
  } catch {
    // Ignore
  }
  return 24;
}

const FONT_SIZE_STEPS = [20, 22, 24, 28, 32];

function getFontSizeLabel(size: number): string {
  switch (size) {
    case 20:
      return 'صغير';
    case 22:
      return 'متوسط';
    case 28:
      return 'كبير';
    case 32:
      return 'كبير جداً';
    case 24:
    default:
      return 'مريح';
  }
}

function getFontSizeClass(size: number): string {
  switch (size) {
    case 20:
      return 'text-[20px] leading-[46px]';
    case 22:
      return 'text-[22px] leading-[50px]';
    case 28:
      return 'text-[28px] leading-[60px]';
    case 32:
      return 'text-[32px] leading-[68px]';
    case 24:
    default:
      return 'text-[24px] leading-[54px]';
  }
}

function formatKhatmahCountAr(count: number): string {
  if (count === 1) return 'ختمة واحدة';
  if (count === 2) return 'ختمتان';
  if (count >= 3 && count <= 10) return `${count} ختمات`;
  return `${count} ختمة`;
}

type IndexTab = 'surahs' | 'juzs';

interface QuranScreenProps {
  celestialPeriod?: CelestialPeriod;
  heroImageSrc?: string;
  cityNameAr?: string;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onOpenCityPicker?: () => void;
}

export const QuranScreen: React.FC<QuranScreenProps> = React.memo(
  ({
    celestialPeriod = 'night',
    heroImageSrc = MOSQUE_IMAGES.night,
    cityNameAr = 'مكة المكرمة',
    theme = 'dark',
    onToggleTheme,
    onOpenCityPicker,
  }) => {
    const [surahs, setSurahs] = useState<QuranSurahMeta[]>([]);
    const [surahRenderLimit, setSurahRenderLimit] = useState<number>(28);
    const [loadingList, setLoadingList] = useState(true);
    const [listError, setListError] = useState<string | null>(null);

    const [activePage, setActivePage] = useState<number | null>(null);
    const [pageData, setPageData] = useState<QuranPageData | null>(null);
    const [loadingPage, setLoadingPage] = useState(false);
    const [pageError, setPageError] = useState<string | null>(null);

    const [indexTab, setIndexTab] = useState<IndexTab>('surahs');
    const [searchQuery, setSearchQuery] = useState('');

    // Simple Reader Controls
    const [readerSettingsOpen, setReaderSettingsOpen] = useState(false);
    const [pageJumpOpen, setPageJumpOpen] = useState(false);
    const [jumpPageInput, setJumpPageInput] = useState('');

  // Unified Offline Tools Sheet (keeps index screen calm & uncluttered)
  const [offlineSheetOpen, setOfflineSheetOpen] = useState(false);
  const [offlinePagesCount, setOfflinePagesCount] = useState<number>(0);
  const [isDownloadingOffline, setIsDownloadingOffline] = useState(false);
  const [audioDownloadModalOpen, setAudioDownloadModalOpen] = useState(false);
  const downloadAbortRef = useRef<AbortController | null>(null);

  const [progress, setProgress] = useState<ReadingProgress>(loadProgress);
  const [achievements, setAchievements] = useState<QuranAchievements>(loadAchievements);
  const [quranReward, setQuranReward] = useState<QuranRewardState | null>(null);
  const [reciterId, setReciterId] = useState<string>(loadReciter);
  const [fontSize, setFontSize] = useState<number>(loadFontSize);
  const [mushafPaper, setMushafPaper] = useState<MushafPaperMode>(loadPaperMode);
  const [pageTurnDir, setPageTurnDir] = useState<'next' | 'prev' | 'fade'>('fade');

  const [selectedAyah, setSelectedAyah] = useState<QuranAyah | null>(null);
  const [shareAyahPayload, setShareAyahPayload] = useState<ShareCardPayload | null>(null);
  const [playingGlobalAyah, setPlayingGlobalAyah] = useState<number | null>(null);
  const [audioPaused, setAudioPaused] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const autoContinueNextPageRef = useRef(false);
  const autoContinuePrevPageLastRef = useRef(false);
  const prefetchedPageRef = useRef<{ pageNum: number; data: QuranPageData } | null>(null);
  const autoContinuedPageRef = useRef<number | null>(null);
  const playingPageRef = useRef<number | null>(null);
  const playingPageAyahsRef = useRef<QuranAyah[] | null>(null);
  const playingGlobalAyahRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const reciterRef = useRef(reciterId);
  reciterRef.current = reciterId;
  const ayahElementRefs = useRef<Map<number, HTMLSpanElement>>(new Map());
  const achievementsRef = useRef(achievements);
  achievementsRef.current = achievements;
  const playRequestSeqRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const refreshOfflineCount = useCallback(() => {
    void getOfflineQuranPageCount().then((cnt) => setOfflinePagesCount(cnt));
  }, []);

  useEffect(() => {
    refreshOfflineCount();
    return () => {
      downloadAbortRef.current?.abort();
    };
  }, [refreshOfflineCount]);

  const handleToggleOfflineDownload = async () => {
    if (isDownloadingOffline) {
      downloadAbortRef.current?.abort();
      setIsDownloadingOffline(false);
      return;
    }

    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setIsDownloadingOffline(true);

    try {
      const totalSaved = await downloadFullQuranOffline(
        (done) => setOfflinePagesCount(done),
        controller.signal
      );
      setOfflinePagesCount(totalSaved);
    } finally {
      setIsDownloadingOffline(false);
      downloadAbortRef.current = null;
    }
  };

  const markPageRead = useCallback((pageNum: number) => {
    setAchievements((prev) => {
      if (prev.readPages.includes(pageNum)) return prev;
      const nextPages = [...prev.readPages, pageNum].sort((a, b) => a - b);
      const reachedFullPages = nextPages.length >= 604 && prev.readPages.length < 604;
      const nextKhatmah = reachedFullPages ? prev.khatmahCount + 1 : prev.khatmahCount;
      const updated: QuranAchievements = {
        ...prev,
        readPages: nextPages,
        khatmahCount: nextKhatmah,
      };
      saveAchievements(updated);
      if (reachedFullPages) {
        setQuranReward(
          getKhatmahRewardState({
            completedSurahsCount: updated.completedSurahs.length,
            readPagesCount: updated.readPages.length,
            khatmahCount: updated.khatmahCount,
          })
        );
      }
      return updated;
    });
  }, []);

  const handleCompleteSurah = useCallback((surahNumber: number, surahName: string) => {
    const prev = achievementsRef.current;
    const nextSurahs = prev.completedSurahs.includes(surahNumber)
      ? prev.completedSurahs
      : [...prev.completedSurahs, surahNumber].sort((a, b) => a - b);
    const completedAll114 = nextSurahs.length >= 114 && prev.completedSurahs.length < 114;
    const nextKhatmah = completedAll114 ? prev.khatmahCount + 1 : prev.khatmahCount;

    const updated: QuranAchievements = {
      ...prev,
      completedSurahs: nextSurahs,
      khatmahCount: nextKhatmah,
    };
    setAchievements(updated);
    saveAchievements(updated);
    triggerHaptic('celebrate');
    uiSounds.playSuccessChime();

    if (completedAll114) {
      setQuranReward(
        getKhatmahRewardState({
          completedSurahsCount: updated.completedSurahs.length,
          readPagesCount: updated.readPages.length,
          khatmahCount: updated.khatmahCount,
        })
      );
      return;
    }

    setQuranReward(
      getSurahRewardState({
        surahNumber,
        surahName,
        completedSurahsCount: updated.completedSurahs.length,
        readPagesCount: updated.readPages.length,
        khatmahCount: updated.khatmahCount,
      })
    );
  }, []);

  const handleCompleteBlessedPassage = useCallback((passage: BlessedPassageShortcut) => {
    const prev = achievementsRef.current;
    const nextSurahs =
      passage.surahNumber && passage.id !== 'kursi' && passage.id !== 'baqarah-end'
        ? prev.completedSurahs.includes(passage.surahNumber)
          ? prev.completedSurahs
          : [...prev.completedSurahs, passage.surahNumber].sort((a, b) => a - b)
        : prev.completedSurahs;
    const nextPages = prev.readPages.includes(passage.pageNumber)
      ? prev.readPages
      : [...prev.readPages, passage.pageNumber].sort((a, b) => a - b);

    const updated: QuranAchievements = {
      ...prev,
      completedSurahs: nextSurahs,
      readPages: nextPages,
    };
    setAchievements(updated);
    saveAchievements(updated);
    triggerHaptic('celebrate');

    setQuranReward(
      getSpecialPassageRewardState({
        passage,
        completedSurahsCount: updated.completedSurahs.length,
        readPagesCount: updated.readPages.length,
        khatmahCount: updated.khatmahCount,
      })
    );
  }, []);

  const handleCompleteKhatmah = useCallback(() => {
    const prev = achievementsRef.current;
    const nextSurahs = prev.completedSurahs.includes(114)
      ? prev.completedSurahs
      : [...prev.completedSurahs, 114].sort((a, b) => a - b);
    const updated: QuranAchievements = {
      ...prev,
      completedSurahs: nextSurahs,
      khatmahCount: prev.khatmahCount + 1,
    };
    setAchievements(updated);
    saveAchievements(updated);
    triggerHaptic('celebrate');
    uiSounds.playSuccessChime();

    setQuranReward(
      getKhatmahRewardState({
        completedSurahsCount: updated.completedSurahs.length,
        readPagesCount: updated.readPages.length,
        khatmahCount: updated.khatmahCount,
      })
    );
  }, []);

  const handleStartNewKhatmah = useCallback(() => {
    const prev = achievementsRef.current;
    const resetAch: QuranAchievements = {
      completedSurahs: [],
      readPages: [1],
      khatmahCount: prev.khatmahCount,
    };
    setAchievements(resetAch);
    saveAchievements(resetAch);

    const resetProg: ReadingProgress = {
      pageNumber: 1,
      surahNumber: 1,
      surahName: 'سُورَةُ ٱلْفَاتِحَةِ',
      ayahNumber: 1,
      globalAyahNumber: 1,
      hasExplicitPin: false,
    };
    setProgress(resetProg);
    saveProgress(resetProg);
    setPageTurnDir('fade');
    setActivePage(1);
  }, []);

  const loadDirectory = () => {
    setLoadingList(true);
    setListError(null);
    void fetchSurahList()
      .then((list) => setSurahs(list))
      .catch((err: Error) => setListError(err.message || 'تعذر تحميل فهرس السور'))
      .finally(() => setLoadingList(false));
  };

  useEffect(() => {
    if (surahs.length <= 28 || surahRenderLimit >= surahs.length) return;
    let rafId = 0;
    rafId = window.requestAnimationFrame(() => {
      setSurahRenderLimit((prev) => (prev < 72 ? 72 : surahs.length));
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [surahs.length, surahRenderLimit]);

  useEffect(() => {
    loadDirectory();
    const unsubExternalStop = quranAudio.onExternalStop(() => {
      playRequestSeqRef.current++;
      autoContinueNextPageRef.current = false;
      autoContinuePrevPageLastRef.current = false;
      autoContinuedPageRef.current = null;
      playingPageRef.current = null;
      playingPageAyahsRef.current = null;
      playingGlobalAyahRef.current = null;
      setPlayingGlobalAyah(null);
      setAudioPaused(false);
      setAudioLoading(false);
      clearQuranMediaSession();
    });
    return () => {
      unsubExternalStop();
      quranAudio.stop(false);
      clearQuranMediaSession();
    };
  }, []);

  const stopAudio = useCallback(() => {
    playRequestSeqRef.current++;
    autoContinueNextPageRef.current = false;
    autoContinuePrevPageLastRef.current = false;
    autoContinuedPageRef.current = null;
    playingPageRef.current = null;
    playingPageAyahsRef.current = null;
    playingGlobalAyahRef.current = null;
    quranAudio.stop(false);
    setPlayingGlobalAyah(null);
    setAudioPaused(false);
    setAudioLoading(false);
    clearQuranMediaSession();
  }, []);

  const syncAyahMediaSession = useCallback(
    (ayah: QuranAyah, pageNum: number, isPlayingState: boolean) => {
      const reciterName =
        QURAN_RECITERS.find((r) => r.id === reciterRef.current)?.nameAr ?? 'القارئ';
      const surahName = ayah.surah?.name ?? 'المصحف الشريف';
      quranAudio.setMetadata({
        surahName,
        ayahNumber: ayah.numberInSurah,
        pageNumber: pageNum,
        reciterName,
      });
      setQuranMediaSession(
        {
          surahName,
          ayahNumber: ayah.numberInSurah,
          pageNumber: pageNum,
          reciterName,
          isPlaying: isPlayingState,
        },
        {
          onPlay: () => {
            mediaControlHandlerRef.current('play');
          },
          onPause: () => {
            mediaControlHandlerRef.current('pause');
          },
          onPrevious: () => {
            mediaControlHandlerRef.current('prev');
          },
          onNext: () => {
            mediaControlHandlerRef.current('next');
          },
          onStop: () => {
            mediaControlHandlerRef.current('stop');
          },
        }
      );
    },
    []
  );

  const playFromAyahRef = useRef<
    (ayahsOnPage: QuranAyah[], startIndex: number, currentPageNum: number) => void
  >(() => {});

  const continueToPageInBackground = useCallback(
    (targetPage: number, startAtEnd: boolean, requestSeq: number) => {
      const cachedPage =
        prefetchedPageRef.current?.pageNum === targetPage ? prefetchedPageRef.current.data : null;

      const startTargetPage = (targetData: QuranPageData) => {
        if (requestSeq !== playRequestSeqRef.current) return;
        if (targetData.ayahs.length === 0) {
          stopAudio();
          return;
        }
        const targetIndex = startAtEnd ? targetData.ayahs.length - 1 : 0;
        autoContinuedPageRef.current = targetPage;
        autoContinueNextPageRef.current = false;
        autoContinuePrevPageLastRef.current = false;
        setPageTurnDir(startAtEnd ? 'prev' : 'next');
        setActivePage(targetPage);
        playFromAyahRef.current(targetData.ayahs, targetIndex, targetPage);
      };

      if (cachedPage) {
        startTargetPage(cachedPage);
        return;
      }

      void fetchMushafPage(targetPage)
        .then(startTargetPage)
        .catch(() => {
          if (requestSeq === playRequestSeqRef.current) {
            autoContinueNextPageRef.current = !startAtEnd;
            autoContinuePrevPageLastRef.current = startAtEnd;
            setPageTurnDir(startAtEnd ? 'prev' : 'next');
            setActivePage(targetPage);
          }
        });
    },
    [stopAudio]
  );

  const playFromAyahOnPage = useCallback(
    (ayahsOnPage: QuranAyah[], startIndex: number, currentPageNum: number) => {
      if (startIndex < 0 || startIndex >= ayahsOnPage.length) {
        if (currentPageNum < 604) {
          continueToPageInBackground(currentPageNum + 1, false, playRequestSeqRef.current);
        } else {
          stopAudio();
        }
        return;
      }

      const queueItems: QuranQueueItem[] = ayahsOnPage.map((a) => {
        const isSurahEnd = Boolean(a.surah && a.numberInSurah === a.surah.numberOfAyahs);
        const hasSajda = Boolean(a.sajda);
        const hasEndingWaqf = /[\u06D6\u06D7\u06D8\u06DA\u06DB]/.test(a.text.slice(-14));

        return {
          target: {
            globalAyahNumber: a.number,
            surahNumber: a.surah?.number ?? 1,
            numberInSurah: a.numberInSurah,
          },
          tailPauseSec: isSurahEnd
            ? 0.32
            : hasSajda
            ? 0.22
            : hasEndingWaqf
            ? 0.14
            : 0.03,
        };
      });

      const requestSeq = ++playRequestSeqRef.current;
      const firstAyah = ayahsOnPage[startIndex];
      playingPageRef.current = currentPageNum;
      playingPageAyahsRef.current = ayahsOnPage;
      playingGlobalAyahRef.current = firstAyah.number;
      setAudioError(null);
      setAudioLoading(true);
      setAudioPaused(false);
      setPlayingGlobalAyah(firstAyah.number);
      setSelectedAyah(firstAyah);
      syncAyahMediaSession(firstAyah, currentPageNum, true);

      void quranAudio
        .playQueue(reciterRef.current, queueItems, startIndex, {
          onItemStart: (idx) => {
            if (requestSeq !== playRequestSeqRef.current) return;
            const activeAyah = ayahsOnPage[idx];
            if (!activeAyah) return;

            playingGlobalAyahRef.current = activeAyah.number;
            setAudioLoading(false);
            setAudioPaused(false);
            setPlayingGlobalAyah(activeAyah.number);
            setSelectedAyah(activeAyah);
            syncAyahMediaSession(activeAyah, currentPageNum, true);

            setProgress((prev) => {
              const nextProg: ReadingProgress = {
                pageNumber: currentPageNum,
                surahNumber: activeAyah.surah?.number ?? prev.surahNumber,
                surahName: activeAyah.surah?.name ?? prev.surahName,
                ayahNumber: activeAyah.numberInSurah,
                globalAyahNumber: activeAyah.number,
                hasExplicitPin: true,
              };
              saveProgress(nextProg);
              return nextProg;
            });

            if (
              typeof document !== 'undefined' &&
              !document.hidden &&
              containerRef.current &&
              containerRef.current.offsetParent !== null
            ) {
              const el = ayahElementRefs.current.get(activeAyah.number);
              el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          },
          onItemEnd: (idx) => {
            if (requestSeq !== playRequestSeqRef.current) return;
            const finishedAyah = ayahsOnPage[idx];
            if (
              finishedAyah?.surah &&
              finishedAyah.numberInSurah === finishedAyah.surah.numberOfAyahs
            ) {
              handleCompleteSurah(finishedAyah.surah.number, finishedAyah.surah.name);
            }
          },
          onNearQueueEnd: () => {
            if (requestSeq !== playRequestSeqRef.current) return;
            if (currentPageNum < 604) {
              void fetchMushafPage(currentPageNum + 1)
                .then((nextPage) => {
                  if (requestSeq !== playRequestSeqRef.current) return;
                  prefetchedPageRef.current = { pageNum: currentPageNum + 1, data: nextPage };
                  nextPage.ayahs.slice(0, 3).forEach((nextAyah) => {
                    quranAudio.preload(reciterRef.current, {
                      globalAyahNumber: nextAyah.number,
                      surahNumber: nextAyah.surah?.number ?? 1,
                      numberInSurah: nextAyah.numberInSurah,
                    });
                  });
                })
                .catch(() => {
                  // Ignore silent prefetch failure
                });
            }
          },
          onQueueComplete: () => {
            if (requestSeq !== playRequestSeqRef.current) return;
            if (currentPageNum < 604) {
              continueToPageInBackground(currentPageNum + 1, false, requestSeq);
            } else {
              stopAudio();
            }
          },
          onStatusChange: (nextStatus) => {
            if (requestSeq !== playRequestSeqRef.current) return;
            const currentAyah =
              ayahsOnPage.find((a) => a.number === playingGlobalAyahRef.current) ?? firstAyah;
            if (nextStatus === 'paused') {
              setAudioPaused(true);
              syncAyahMediaSession(currentAyah, currentPageNum, false);
            } else if (nextStatus === 'playing') {
              setAudioPaused(false);
              syncAyahMediaSession(currentAyah, currentPageNum, true);
            }
          },
          onError: () => {
            if (requestSeq !== playRequestSeqRef.current) return;
            playingGlobalAyahRef.current = null;
            setAudioLoading(false);
            setAudioPaused(false);
            setPlayingGlobalAyah(null);
            clearQuranMediaSession();
            setAudioError('تعذر تشغيل التلاوة حالياً، تأكد من الاتصال بالإنترنت');
          },
        })
        .then((ok) => {
          if (requestSeq !== playRequestSeqRef.current) return;
          setAudioLoading(false);
          if (!ok) {
            playingGlobalAyahRef.current = null;
            setPlayingGlobalAyah(null);
            setAudioPaused(false);
            clearQuranMediaSession();
          }
        });
    },
    [stopAudio, handleCompleteSurah, syncAyahMediaSession, continueToPageInBackground]
  );

  playFromAyahRef.current = playFromAyahOnPage;

  const pauseAudio = useCallback(() => {
    if (playingGlobalAyah === null) return;
    if (quranAudio.pause()) {
      setAudioPaused(true);
      const currentAyah =
        playingPageAyahsRef.current?.find((a) => a.number === playingGlobalAyah) ??
        pageData?.ayahs.find((a) => a.number === playingGlobalAyah) ??
        selectedAyah;
      const pageNum = playingPageRef.current ?? activePage ?? progress.pageNumber;
      if (currentAyah) {
        syncAyahMediaSession(currentAyah, pageNum, false);
      }
    }
  }, [playingGlobalAyah, pageData, selectedAyah, activePage, progress.pageNumber, syncAyahMediaSession]);

  const resumeAudio = useCallback(() => {
    if (playingGlobalAyah === null) return;
    setAudioPaused(false);
    const currentAyah =
      playingPageAyahsRef.current?.find((a) => a.number === playingGlobalAyah) ??
      pageData?.ayahs.find((a) => a.number === playingGlobalAyah) ??
      selectedAyah;
    const pageNum = playingPageRef.current ?? activePage ?? progress.pageNumber;
    if (currentAyah) {
      syncAyahMediaSession(currentAyah, pageNum, true);
    }
    void quranAudio.resume();
  }, [playingGlobalAyah, pageData, selectedAyah, activePage, progress.pageNumber, syncAyahMediaSession]);

  const handleMediaAction = useCallback(
    (cmd: string) => {
      if (cmd === 'pause') {
        pauseAudio();
        return;
      }
      if (cmd === 'play') {
        if (audioPaused && playingGlobalAyah !== null) {
          resumeAudio();
        } else if (pageData && activePage !== null && pageData.ayahs.length > 0) {
          const idx = selectedAyah
            ? Math.max(0, pageData.ayahs.findIndex((a) => a.number === selectedAyah.number))
            : 0;
          playFromAyahRef.current(pageData.ayahs, idx, activePage);
        }
        return;
      }
      if (cmd === 'stop') {
        stopAudio();
        return;
      }
      if (cmd === 'next' || cmd === 'prev') {
        const activeAyahs = playingPageAyahsRef.current ?? pageData?.ayahs ?? null;
        const pageNum = playingPageRef.current ?? activePage;
        if (!activeAyahs || pageNum === null || activeAyahs.length === 0) return;

        const currentIdx =
          playingGlobalAyah !== null
            ? activeAyahs.findIndex((a) => a.number === playingGlobalAyah)
            : -1;
        const safeIdx = currentIdx === -1 ? 0 : currentIdx;

        if (cmd === 'next') {
          if (safeIdx + 1 < activeAyahs.length) {
            playFromAyahRef.current(activeAyahs, safeIdx + 1, pageNum);
          } else if (pageNum < 604) {
            continueToPageInBackground(pageNum + 1, false, playRequestSeqRef.current);
          }
        } else {
          if (safeIdx > 0) {
            playFromAyahRef.current(activeAyahs, safeIdx - 1, pageNum);
          } else if (pageNum > 1) {
            continueToPageInBackground(pageNum - 1, true, playRequestSeqRef.current);
          }
        }
      }
    },
    [
      pauseAudio,
      resumeAudio,
      stopAudio,
      continueToPageInBackground,
      audioPaused,
      playingGlobalAyah,
      pageData,
      activePage,
      selectedAyah,
    ]
  );

  const mediaControlHandlerRef = useRef(handleMediaAction);
  mediaControlHandlerRef.current = handleMediaAction;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      __onSalatQuranMediaAction?: (cmd: string) => void;
    };
    win.__onSalatQuranMediaAction = (cmd: string) => {
      mediaControlHandlerRef.current(cmd);
    };
    return () => {
      delete win.__onSalatQuranMediaAction;
    };
  }, []);

  useEffect(() => {
    if (activePage === null) {
      setPageData(null);
      setPageError(null);
      refreshOfflineCount();
      return;
    }

    let active = true;
    setLoadingPage(true);
    setPageError(null);
    setSelectedAyah(null);
    setAudioError(null);
    setPageJumpOpen(false);
    ayahElementRefs.current.clear();
    if (
      typeof document !== 'undefined' &&
      !document.hidden &&
      containerRef.current &&
      containerRef.current.offsetParent !== null
    ) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    void fetchMushafPage(activePage)
      .then((data) => {
        if (!active) return;
        setPageData(data);
        markPageRead(activePage);

        const alreadyAutoPlaying = autoContinuedPageRef.current === activePage;
        if (alreadyAutoPlaying) {
          autoContinuedPageRef.current = null;
        }

        const firstAyah = data.ayahs[0];
        if (
          firstAyah &&
          !alreadyAutoPlaying &&
          !autoContinueNextPageRef.current &&
          !autoContinuePrevPageLastRef.current
        ) {
          setProgress((prev) => {
            if (prev.hasExplicitPin && prev.pageNumber === activePage) {
              return prev;
            }
            const updated: ReadingProgress = {
              pageNumber: activePage,
              surahNumber: firstAyah.surah?.number ?? prev.surahNumber,
              surahName: firstAyah.surah?.name ?? prev.surahName,
              ayahNumber: firstAyah.numberInSurah,
              globalAyahNumber: firstAyah.number,
              hasExplicitPin: false,
            };
            saveProgress(updated);
            return updated;
          });
        }

        if (!alreadyAutoPlaying) {
          if (autoContinueNextPageRef.current && data.ayahs.length > 0) {
            autoContinueNextPageRef.current = false;
            playFromAyahRef.current(data.ayahs, 0, activePage);
          } else if (autoContinuePrevPageLastRef.current && data.ayahs.length > 0) {
            autoContinuePrevPageLastRef.current = false;
            playFromAyahRef.current(data.ayahs, data.ayahs.length - 1, activePage);
          }
        }

        prefetchMushafPage(activePage + 1);
        prefetchMushafPage(activePage - 1);
      })
      .catch((err: Error) => {
        if (!active) return;
        autoContinueNextPageRef.current = false;
        autoContinuePrevPageLastRef.current = false;
        setPageError(err.message || 'تعذر تحميل صفحة المصحف');
      })
      .finally(() => {
        if (active) setLoadingPage(false);
      });

    return () => {
      active = false;
    };
  }, [activePage, markPageRead, refreshOfflineCount]);

  const handleOpenSurah = (surah: QuranSurahMeta) => {
    stopAudio();
    setPageTurnDir('fade');
    setActivePage(getSurahStartPage(surah.number));
  };

  const handleSaveBookmark = (ayah: QuranAyah) => {
    if (activePage === null) return;
    const nextProg: ReadingProgress = {
      pageNumber: activePage,
      surahNumber: ayah.surah?.number ?? progress.surahNumber,
      surahName: ayah.surah?.name ?? progress.surahName,
      ayahNumber: ayah.numberInSurah,
      globalAyahNumber: ayah.number,
      hasExplicitPin: true,
    };
    setProgress(nextProg);
    saveProgress(nextProg);
    triggerHaptic('success');
    uiSounds.playPrayerCheckSound();
  };

  const handleChangePage = (targetPage: number) => {
    const clamped = Math.min(604, Math.max(1, targetPage));
    if (activePage !== null && clamped === activePage) return;
    stopAudio();
    if (activePage !== null) {
      setPageTurnDir(clamped > activePage ? 'next' : 'prev');
    } else {
      setPageTurnDir('fade');
    }
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    setActivePage(clamped);
  };

  const handleSetPaperMode = (nextMode: MushafPaperMode) => {
    setMushafPaper(nextMode);
    triggerHaptic('tap');
    try {
      localStorage.setItem(STORAGE_PAPER_KEY, nextMode);
    } catch {
      // Ignore storage error
    }
  };

  const handleReciterChange = (nextId: string) => {
    setReciterId(nextId);
    reciterRef.current = nextId;
    try {
      localStorage.setItem(STORAGE_RECITER_KEY, nextId);
    } catch {
      // Ignore
    }

    if (playingGlobalAyah !== null && pageData && activePage !== null) {
      const idx = pageData.ayahs.findIndex((a) => a.number === playingGlobalAyah);
      if (idx !== -1) {
        playFromAyahOnPage(pageData.ayahs, idx, activePage);
      }
    }
  };

  const handleChangeFontSize = (delta: -1 | 1) => {
    const idx = FONT_SIZE_STEPS.indexOf(fontSize);
    const safeIdx = idx === -1 ? 2 : idx;
    const nextIdx = Math.min(FONT_SIZE_STEPS.length - 1, Math.max(0, safeIdx + delta));
    const next = FONT_SIZE_STEPS[nextIdx];
    setFontSize(next);
    triggerHaptic('tap');
    try {
      localStorage.setItem(STORAGE_FONT_SIZE_KEY, String(next));
    } catch {
      // Ignore
    }
  };

  const handleJumpPageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpPageInput.trim());
    if (Number.isInteger(num) && num >= 1 && num <= 604) {
      setJumpPageInput('');
      setPageJumpOpen(false);
      stopAudio();
      if (activePage !== null && num !== activePage) {
        setPageTurnDir(num > activePage ? 'next' : 'prev');
      } else {
        setPageTurnDir('fade');
      }
      triggerHaptic('tap');
      setActivePage(num);
    }
  };

  const parsedSearchPage = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!/^\d{1,3}$/.test(trimmed)) return null;
    const num = Number(trimmed);
    return num >= 1 && num <= 604 ? num : null;
  }, [searchQuery]);

  const filteredSurahs = useMemo(() => {
    const normQuery = normalizeArabicSearch(searchQuery);
    const numQuery = Number(searchQuery.trim());

    return surahs.filter((surah) => {
      if (!searchQuery.trim()) return true;
      if (Number.isInteger(numQuery) && numQuery > 0 && surah.number === numQuery) {
        return true;
      }
      return (
        normalizeArabicSearch(surah.name).includes(normQuery) ||
        surah.englishName.toLowerCase().includes(searchQuery.trim().toLowerCase())
      );
    });
  }, [surahs, searchQuery]);

  // VIEW 2: SERENE, ELDER-FRIENDLY MUSHAF READER
  if (activePage !== null) {
    const ayahs = pageData?.ayahs ?? [];
    const firstAyah = ayahs[0];
    const juzNumber = firstAyah?.juz ?? 1;
    const pageSurahs = Array.from(
      new Map(ayahs.filter((a) => a.surah).map((a) => [a.surah!.number, a.surah!])).values()
    );
    const endingSurahsOnPage = ayahs
      .filter((a) => a.surah && a.numberInSurah === a.surah.numberOfAyahs)
      .map((a) => a.surah!);
    const specialPassagesOnPage = BLESSED_PASSAGES.filter(
      (p) => p.pageNumber === activePage && (p.id === 'kursi' || p.id === 'baqarah-end')
    );
    const fontSizeClasses = getFontSizeClass(fontSize);
    const activeRecitingAyah = ayahs.find((a) => a.number === playingGlobalAyah) ?? null;
    const isParchment = mushafPaper === 'parchment';
    const pageMotionClass =
      pageTurnDir === 'next'
        ? 'animate-page-next'
        : pageTurnDir === 'prev'
        ? 'animate-page-prev'
        : 'animate-tab-enter';

    const handleArticleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
      if (e.touches.length !== 1) return;
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    };

    const handleArticleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || e.changedTouches.length !== 1) return;
      if (window.getSelection()?.toString()) return;

      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.4) return;

      if (dx > 65 && activePage < 604) {
        handleChangePage(activePage + 1);
      } else if (dx < -65 && activePage > 1) {
        handleChangePage(activePage - 1);
      }
    };

    return (
      <>
        <div
          ref={containerRef}
          className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-28 flex flex-col gap-4"
        >
          {/* Clean Non-Sticky Mushaf Reader Header (scrolls naturally without covering Quran text) */}
          <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-3 sm:p-4 flex flex-col gap-3 shadow-sm">
            <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setReaderSettingsOpen(false);
                  setPageTurnDir('fade');
                  setActivePage(null);
                }}
                className="inline-flex items-center gap-1 rounded-xl px-3 py-2 min-h-[44px] bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] text-xs sm:text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]/60 transition-colors shrink-0"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                <span>الفهرس</span>
              </button>

              <div className="flex flex-col items-center text-center min-w-0 px-1">
                <span className="font-[var(--font-quran)] text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] truncate max-w-full leading-snug">
                  {pageSurahs[0]?.name ?? `صفحة ${activePage}`}
                </span>
                <span className="text-[11px] sm:text-xs font-medium text-[#805600] dark:text-[#F4B858] tabular-nums">
                  صفحة {activePage} · الجزء {juzNumber}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {playingGlobalAyah !== null ? (
                  <div className="flex items-center gap-1.5">
                    {audioPaused ? (
                      <button
                        type="button"
                        onClick={resumeAudio}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-bold hover:opacity-95 transition-opacity"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>متابعة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={pauseAudio}
                        aria-label="إيقاف مؤقت"
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-bold hover:opacity-95 transition-opacity"
                      >
                        {audioLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Pause className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span className="sm:hidden">إيقاف</span>
                        <span className="hidden sm:inline">إيقاف مؤقت</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={stopAudio}
                      aria-label="إيقاف التلاوة نهائياً"
                      className="inline-flex items-center justify-center w-11 min-h-[44px] rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA] hover:opacity-85 transition-opacity"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={ayahs.length === 0}
                    onClick={() => {
                      const idx = selectedAyah
                        ? Math.max(
                            0,
                            ayahs.findIndex((a) => a.number === selectedAyah.number)
                          )
                        : 0;
                      playFromAyahOnPage(ayahs, idx, activePage);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-bold disabled:opacity-45 hover:opacity-95 transition-opacity"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>استماع</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setReaderSettingsOpen((prev) => !prev);
                  }}
                  aria-expanded={readerSettingsOpen}
                  aria-label="خيارات الخط والقارئ"
                  className={`inline-flex items-center justify-center sm:justify-start gap-1.5 w-11 sm:w-auto sm:px-3 py-2 min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                    readerSettingsOpen
                      ? 'bg-[#F4B858]/20 border-[#F4B858]/60 text-[#805600] dark:text-[#FFD9A3]'
                      : 'bg-[#ECEDF8] dark:bg-[#10131A] border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA]'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">الخط والقارئ</span>
                </button>
              </div>
            </div>

            {/* Reader Options Drawer */}
            {readerSettingsOpen && (
              <div className="overflow-hidden animate-tab-enter">
                <div className="pt-3 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#191C23] dark:text-[#F5F6FA] flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                      <span>القارئ:</span>
                    </span>
                    <select
                      aria-label="اختيار القارئ"
                      value={reciterId}
                      onChange={(e) => handleReciterChange(e.target.value)}
                      className="sm:w-72 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/70 dark:border-[#2A2E37] px-3 py-2.5 min-h-[44px] text-sm font-medium text-[#191C23] dark:text-[#F5F6FA] focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
                    >
                      {QURAN_RECITERS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nameAr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="flex items-center justify-between sm:justify-start gap-2.5">
                      <span className="text-xs font-bold text-[#191C23] dark:text-[#F5F6FA]">
                        حجم الخط ({getFontSizeLabel(fontSize)}):
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleChangeFontSize(-1)}
                          disabled={fontSize <= FONT_SIZE_STEPS[0]}
                          className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] text-xs font-bold text-[#191C23] dark:text-[#F5F6FA] disabled:opacity-35"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تصغير</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeFontSize(1)}
                          disabled={fontSize >= FONT_SIZE_STEPS[FONT_SIZE_STEPS.length - 1]}
                          className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] text-xs font-bold text-[#191C23] dark:text-[#F5F6FA] disabled:opacity-35"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تكبير</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5">
                      <span className="text-xs font-bold text-[#191C23] dark:text-[#F5F6FA]">
                        لون الورق:
                      </span>
                      <div className="inline-flex items-center rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] p-1 border border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                        <button
                          type="button"
                          onClick={() => handleSetPaperMode('classic')}
                          className={`relative px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold transition-[background-color,color] duration-150 ${
                            !isParchment
                              ? 'bg-[#F4B858] text-[#281800]'
                              : 'text-[#504537] dark:text-[#A9ABB4]'
                          }`}
                        >
                          <span className="relative z-10">مريح</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetPaperMode('parchment')}
                          className={`relative px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold transition-[background-color,color] duration-150 ${
                            isParchment
                              ? 'bg-[#F4B858] text-[#281800]'
                              : 'text-[#504537] dark:text-[#A9ABB4]'
                          }`}
                        >
                          <span className="relative z-10">ورق مصحف</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Selected / Reciting Ayah Action Strip */}
            {(selectedAyah || activeRecitingAyah || audioError) && (
              <div className="overflow-hidden animate-tab-enter">
                <div className="rounded-xl bg-[#ECEDF8]/90 dark:bg-[#10131A] border border-[#D4C4B1]/50 dark:border-[#2A2E37] p-3 flex flex-col gap-2.5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-2">
                    {audioError ? (
                      <span className="text-[#BA1A1A] dark:text-[#FFB4AB] font-medium">{audioError}</span>
                    ) : activeRecitingAyah ? (
                      <span className="font-bold text-[#805600] dark:text-[#FFD9A3] tabular-nums">
                        {audioPaused ? 'متوقف مؤقتاً: ' : 'يُتلى الآن: '}
                        {activeRecitingAyah.surah?.name ?? ''} · الآية{' '}
                        {activeRecitingAyah.numberInSurah}
                      </span>
                    ) : selectedAyah ? (
                      <span className="font-semibold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
                        الآية {selectedAyah.numberInSurah} من {selectedAyah.surah?.name ?? ''}
                      </span>
                    ) : null}
                  </div>

                  {selectedAyah && (
                    <div className="flex flex-wrap items-center gap-2">
                      {playingGlobalAyah === null && (
                        <button
                          type="button"
                          onClick={() => {
                            const idx = ayahs.findIndex((a) => a.number === selectedAyah.number);
                            if (idx !== -1) playFromAyahOnPage(ayahs, idx, activePage);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D3038] dark:bg-[#272A31] text-[#F5F6FA] px-3.5 py-2 min-h-[40px] text-xs font-bold hover:opacity-90 active:scale-[0.97] transition-[transform,opacity]"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          <span>استمع من هنا</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSaveBookmark(selectedAyah)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 min-h-[40px] text-xs font-bold active:scale-[0.97] transition-[transform,background-color,color] ${
                          progress.hasExplicitPin &&
                          progress.globalAyahNumber === selectedAyah.number
                            ? 'bg-[#F4B858]/24 text-[#805600] dark:text-[#FFD9A3]'
                            : 'bg-[#F4B858] text-[#281800] hover:opacity-90'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>
                          {progress.hasExplicitPin &&
                          progress.globalAyahNumber === selectedAyah.number
                            ? 'مكانك محفوظ ✓'
                            : 'احفظ مكاني هنا'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          uiSounds.playSoftTap();
                          const cleanText = formatAyahText(
                            selectedAyah.text,
                            selectedAyah.surah?.number ?? 1,
                            selectedAyah.numberInSurah
                          );
                          const surahName = selectedAyah.surah?.name ?? 'القرآن الكريم';
                          setShareAyahPayload({
                            kind: 'ayah',
                            titleAr: `${surahName} · الآية ${selectedAyah.numberInSurah}`,
                            mainText: cleanText,
                            attributionAr: `المصحف الشريف · صفحة ${activePage ?? progress.pageNumber}`,
                          });
                        }}
                        aria-label="مشاركة الآية كبطاقة"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37] text-[#805600] dark:text-[#FFD9A3] px-3.5 py-2 min-h-[40px] text-xs font-bold hover:border-[#F4B858] active:scale-[0.97] transition-[transform,border-color]"
                      >
                        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>مشاركة</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Loading / Error States */}
          {loadingPage && (
            <div className="py-24 flex flex-col items-center justify-center gap-3 text-base text-[#504537] dark:text-[#A9ABB4]">
              <Loader2 className="w-7 h-7 animate-spin text-[#F4B858]" aria-hidden="true" />
              <span>جارٍ فتح الصفحة {activePage}...</span>
            </div>
          )}

          {!loadingPage && pageError && (
            <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-8 flex flex-col items-center text-center gap-4">
              <p className="text-base text-[#191C23] dark:text-[#F5F6FA]">{pageError}</p>
              <button
                type="button"
                onClick={() => handleChangePage(activePage)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-5 py-3 min-h-[48px] text-sm font-bold"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          )}

          {/* Serene Double-Framed Medina Mushaf Page */}
          {!loadingPage && !pageError && pageData && (
            <article
              key={`mushaf-page-${activePage}`}
              onTouchStart={handleArticleTouchStart}
              onTouchEnd={handleArticleTouchEnd}
              className={`rounded-3xl border-2 p-2 sm:p-3 transition-colors duration-150 ${pageMotionClass} ${
                isParchment
                  ? 'bg-[#F4EAD2] dark:bg-[#191612] border-[#C9B389] dark:border-[#4A3D29] shadow-sm'
                  : 'bg-[#FAF7F0] dark:bg-[#141821] border-[#D4C4B1]/90 dark:border-[#2F3545] shadow-sm'
              }`}
            >
              <div
                className={`rounded-2xl border px-4 py-5 sm:px-8 sm:py-8 flex flex-col gap-6 ${
                  isParchment
                    ? 'border-[#B89242]/45 dark:border-[#6B5427]/60'
                    : 'border-[#C9A45B]/35 dark:border-[#F4B858]/20'
                }`}
              >
                {/* Clean Inner Margin Header */}
                <div
                  className={`flex items-center justify-between text-xs sm:text-sm font-semibold text-[#805600] dark:text-[#F4B858] pb-3 border-b tabular-nums ${
                    isParchment
                      ? 'border-[#C9B389]/65 dark:border-[#3B3226]'
                      : 'border-[#D4C4B1]/55 dark:border-[#2A2E37]'
                  }`}
                >
                  <span>الجزء {juzNumber}</span>
                  <span className="font-[var(--font-quran)] text-sm sm:text-base">
                    {pageSurahs[0]?.name ?? ''}
                  </span>
                  <span>صفحة {activePage}</span>
                </div>

              {/* Continuous Clear Uthmani Text */}
              <div
                dir="rtl"
                className={`font-[var(--font-quran)] text-justify ${
                  isParchment
                    ? 'text-[#2A1F14] dark:text-[#EDE2CE]'
                    : 'text-[#191C23] dark:text-[#F5F6FA]'
                } ${fontSizeClasses}`}
              >
                {ayahs.map((ayah) => {
                  const surahNum = ayah.surah?.number ?? 1;
                  const startsSurahHere = ayah.numberInSurah === 1;
                  const showBasmalah = startsSurahHere && surahNum !== 1 && surahNum !== 9;
                  const cleanText = formatAyahText(ayah.text, surahNum, ayah.numberInSurah);
                  const isPlaying = playingGlobalAyah === ayah.number;
                  const isSelected = selectedAyah?.number === ayah.number;
                  const isSavedPin =
                    progress.hasExplicitPin && progress.globalAyahNumber === ayah.number;

                  return (
                    <React.Fragment key={ayah.number}>
                      {startsSurahHere && ayah.surah && (
                        <div className="my-6 first:mt-0 flex flex-col items-center gap-3 select-none animate-card-reveal">
                          {/* Classic Ornamental Mushaf Surah Cartouche Banner */}
                          <div
                            className={`relative w-full rounded-2xl border-2 px-3 py-3 sm:px-5 sm:py-3.5 overflow-hidden ${
                              isParchment
                                ? 'bg-gradient-to-b from-[#EDE0BE] to-[#E2CFA3] dark:from-[#262017] dark:to-[#1C1710] border-[#B89242]/80 dark:border-[#8C6A2B]'
                                : 'bg-gradient-to-b from-[#F5EFE3] to-[#EBE1CE] dark:from-[#1D2330] dark:to-[#151A24] border-[#C9A45B]/75 dark:border-[#6B5427]'
                            }`}
                          >
                            {/* Inner Ornamental Hairline Frame */}
                            <div
                              className={`relative rounded-xl border px-3 py-2.5 sm:px-5 flex items-center justify-between gap-2 ${
                                isParchment
                                  ? 'border-[#A67D2E]/45 dark:border-[#F4B858]/25'
                                  : 'border-[#B88B36]/40 dark:border-[#F4B858]/25'
                              }`}
                            >
                              {/* Right Ornamental Scalloped Finial */}
                              <svg
                                viewBox="0 0 36 44"
                                className="w-7 h-9 sm:w-8 sm:h-10 shrink-0 text-[#9A6E18] dark:text-[#F4B858]"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M32 4 C22 4 17 12 10 22 C17 32 22 40 32 40"
                                  stroke="currentColor"
                                  strokeWidth="1.7"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M28 11 C21 12 18 17 14 22 C18 27 21 32 28 33"
                                  stroke="currentColor"
                                  strokeWidth="1.2"
                                  strokeOpacity="0.65"
                                />
                                <circle cx="24" cy="22" r="2.6" fill="currentColor" fillOpacity="0.85" />
                                <circle cx="7" cy="22" r="1.6" fill="currentColor" fillOpacity="0.65" />
                              </svg>

                              {/* Centered Surah Name + Metadata */}
                              <div className="flex-1 min-w-0 flex flex-col items-center text-center gap-0.5">
                                <h2
                                  className={`text-2xl sm:text-[28px] leading-snug font-bold truncate max-w-full ${
                                    isParchment
                                      ? 'text-[#24190E] dark:text-[#F2E7D1]'
                                      : 'text-[#181B22] dark:text-[#F8F6F0]'
                                  }`}
                                >
                                  {ayah.surah.name}
                                </h2>
                                <span className="font-body text-[11px] font-medium text-[#805600] dark:text-[#F4B858] tabular-nums">
                                  {ayah.surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} ·{' '}
                                  {formatQuranPluralAyahs(ayah.surah.numberOfAyahs)}
                                </span>
                              </div>

                              {/* Left Ornamental Scalloped Finial (Mirrored) */}
                              <svg
                                viewBox="0 0 36 44"
                                className="w-7 h-9 sm:w-8 sm:h-10 shrink-0 scale-x-[-1] text-[#9A6E18] dark:text-[#F4B858]"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M32 4 C22 4 17 12 10 22 C17 32 22 40 32 40"
                                  stroke="currentColor"
                                  strokeWidth="1.7"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M28 11 C21 12 18 17 14 22 C18 27 21 32 28 33"
                                  stroke="currentColor"
                                  strokeWidth="1.2"
                                  strokeOpacity="0.65"
                                />
                                <circle cx="24" cy="22" r="2.6" fill="currentColor" fillOpacity="0.85" />
                                <circle cx="7" cy="22" r="1.6" fill="currentColor" fillOpacity="0.65" />
                              </svg>
                            </div>
                          </div>

                          {showBasmalah && (
                            <p className="text-xl sm:text-2xl leading-relaxed text-[#805600] dark:text-[#FFD9A3] text-center">
                              بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                            </p>
                          )}
                        </div>
                      )}

                      <span
                        ref={(node) => {
                          if (node) {
                            ayahElementRefs.current.set(ayah.number, node);
                          } else {
                            ayahElementRefs.current.delete(ayah.number);
                          }
                        }}
                        onClick={() => {
                          setSelectedAyah(ayah);
                          if (playingGlobalAyah !== null) {
                            const idx = ayahs.findIndex((a) => a.number === ayah.number);
                            if (idx !== -1) {
                              playFromAyahOnPage(ayahs, idx, activePage);
                            }
                          }
                        }}
                        className={`cursor-pointer rounded-md px-0.5 transition-colors ${
                          isPlaying
                            ? 'bg-[#F4B858]/28 dark:bg-[#F4B858]/22 text-[#191C23] dark:text-[#FFE5B8] ring-1 ring-[#F4B858]/45'
                            : isSavedPin
                            ? 'bg-[#F4B858]/14 underline decoration-[#805600]/75 dark:decoration-[#F4B858]/75 decoration-2 underline-offset-8'
                            : isSelected
                            ? 'bg-[#D4C4B1]/35 dark:bg-[#272A31]'
                            : 'hover:bg-[#F4B858]/10'
                        }`}
                      >
                        {cleanText}
                      </span>{' '}
                      <span
                        className="inline-flex items-center gap-0.5 text-[#805600] dark:text-[#F4B858] text-[0.76em] mx-0.5 select-none"
                        aria-label={`الآية ${ayah.numberInSurah}`}
                      >
                        {isSavedPin && (
                          <Bookmark className="w-3 h-3 inline fill-current" aria-hidden="true" />
                        )}
                        <span>﴿{ayah.numberInSurah.toLocaleString('ar-EG')}﴾</span>
                      </span>{' '}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Clear Completion Button when ending a Surah or Khatmah */}
              {(endingSurahsOnPage.length > 0 ||
                specialPassagesOnPage.length > 0 ||
                activePage === 604) && (
                <div className="pt-4 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex flex-wrap items-center gap-2.5">
                  {specialPassagesOnPage.map((passage) => (
                    <button
                      key={passage.id}
                      type="button"
                      onClick={() => handleCompleteBlessedPassage(passage)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#F4B858]/18 border border-[#F4B858]/45 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold text-[#805600] dark:text-[#FFD9A3] hover:bg-[#F4B858]/28 transition-colors"
                    >
                      <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>أتممت قراءة {passage.titleAr}</span>
                    </button>
                  ))}

                  {endingSurahsOnPage.map((endedSurah) => {
                    const alreadyDone = achievements.completedSurahs.includes(endedSurah.number);
                    return (
                      <button
                        key={endedSurah.number}
                        type="button"
                        onClick={() => handleCompleteSurah(endedSurah.number, endedSurah.name)}
                        className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold transition-colors ${
                          alreadyDone
                            ? 'bg-[#805600]/12 dark:bg-[#F4B858]/16 border-[#805600]/35 dark:border-[#F4B858]/45 text-[#805600] dark:text-[#FFD9A3]'
                            : 'bg-gradient-to-b from-[#F7C266] to-[#E8A73B] border-transparent text-[#281800] shadow-sm hover:opacity-95'
                        }`}
                      >
                        {alreadyDone ? (
                          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {alreadyDone
                            ? `تمّت قراءة ${endedSurah.name}`
                            : `أتممت ${endedSurah.name}`}
                        </span>
                      </button>
                    );
                  })}

                  {activePage === 604 && (
                    <button
                      type="button"
                      onClick={handleCompleteKhatmah}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-4 py-2.5 min-h-[44px] text-sm font-bold shadow-sm hover:opacity-95 transition-opacity"
                    >
                      <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>أتممت ختم القرآن الكريم</span>
                    </button>
                  )}
                </div>
              )}
              </div>
            </article>
          )}

          {/* Large Unmistakable Page Navigation */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={activePage <= 1}
              onClick={() => handleChangePage(activePage - 1)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/80 dark:border-[#2A2E37] px-4 py-3.5 min-h-[52px] text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] disabled:opacity-40 hover:bg-[#ECEDF8] dark:hover:bg-[#272A31] transition-colors"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
              <span>الصفحة السابقة</span>
            </button>

            {pageJumpOpen ? (
              <form onSubmit={handleJumpPageSubmit} className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={604}
                  autoFocus
                  value={jumpPageInput}
                  onChange={(e) => setJumpPageInput(e.target.value)}
                  placeholder="1-604"
                  aria-label="رقم الصفحة"
                  className="w-20 rounded-xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#F4B858] px-2 py-2.5 min-h-[46px] text-center text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#F4B858] text-[#281800] px-3.5 py-2.5 min-h-[46px] text-xs font-bold"
                >
                  افتح
                </button>
                <button
                  type="button"
                  onClick={() => setPageJumpOpen(false)}
                  aria-label="إغلاق"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[#504537] dark:text-[#A9ABB4]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setPageJumpOpen(true)}
                className="rounded-xl px-3 py-2.5 min-h-[48px] text-xs sm:text-sm font-bold text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] tabular-nums"
              >
                {activePage} / 604
              </button>
            )}

            <button
              type="button"
              disabled={activePage >= 604}
              onClick={() => handleChangePage(activePage + 1)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F4B858] text-[#281800] px-4 py-3.5 min-h-[52px] text-sm font-bold disabled:opacity-40 hover:opacity-90 transition-opacity"
            >
              <span>الصفحة التالية</span>
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <QuranRewardModal
          reward={quranReward}
          onStartNewKhatmah={handleStartNewKhatmah}
          onClose={() => setQuranReward(null)}
        />
      </>
    );
  }

  // VIEW 1: ATMOSPHERIC MUSHAF SANCTUARY (Aligned with HomeScreen Aesthetic)
  const isFullQuranCached = offlinePagesCount >= 604;
  const readingCompletionPct = Math.min(
    100,
    Math.round((achievements.readPages.length / 604) * 100)
  );
  const displayedSurahs = searchQuery.trim()
    ? filteredSurahs
    : filteredSurahs.slice(0, surahRenderLimit);

  return (
    <>
      <div className="w-full max-w-6xl mx-auto lg:px-6 lg:py-8 pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-8 items-start">
          {/* Column 1: Nocturnal Sanctuary Hero (Matching HomeScreen) */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <SanctuaryHeroBanner
              celestialPeriod={celestialPeriod}
              heroImageSrc={heroImageSrc}
              ariaLabel="المصحف الشريف ومتابعة القراءة"
              topStart={
                onOpenCityPicker ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      uiSounds.playSoftTap();
                      onOpenCityPicker();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] px-3.5 py-2 min-h-[44px] text-xs font-medium transition-transform duration-100 active:scale-[0.95] hover:border-[#F4B858]/40"
                  >
                    <MapPin className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">{cityNameAr}</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] px-3.5 py-2 min-h-[44px] text-xs font-medium">
                    <BookOpen className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                    <span>المصحف الشريف</span>
                  </span>
                )
              }
              topEnd={
                <>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      uiSounds.playSoftTap();
                      setOfflineSheetOpen(true);
                    }}
                    aria-label="القراءة والاستماع بدون إنترنت"
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 min-h-[44px] text-xs font-bold transition-transform duration-100 active:scale-[0.95] ${
                      isDownloadingOffline
                        ? 'bg-[#F4B858] border-transparent text-[#281800]'
                        : isFullQuranCached
                        ? 'bg-[#10131A]/75 border-emerald-400/50 text-emerald-300'
                        : 'bg-[#10131A]/75 border-white/15 text-[#F5F6FA] hover:border-[#F4B858]/40'
                    }`}
                  >
                    {isDownloadingOffline ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : isFullQuranCached ? (
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Download className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                    )}
                    <span>دون إنترنت</span>
                  </button>

                  {onToggleTheme && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        uiSounds.playSoftTap();
                        onToggleTheme();
                      }}
                      aria-label={
                        theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'
                      }
                      className="inline-flex items-center justify-center rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] min-w-[44px] min-h-[44px] transition-transform duration-100 active:scale-[0.95] hover:border-[#F4B858]/40"
                    >
                      {theme === 'dark' ? (
                        <Sun className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
                      ) : (
                        <Moon className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </>
              }
            >
              {/* Integrated Current Reading & Khatmah Hero Spotlight */}
              <div className="flex flex-col items-center text-center gap-1.5 pt-1 w-full">
                <span className="font-title text-xs sm:text-sm font-semibold text-[#FFD9A3] [text-shadow:0_1px_6px_rgba(0,0,0,0.75)]">
                  المصحف الشريف · واصل من حيث توقفت
                </span>

                <h1 className="font-[var(--font-quran)] text-[32px] sm:text-[36px] leading-snug font-bold text-[#F5F6FA] [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] truncate max-w-full">
                  {progress.surahName}
                </h1>

                <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#D6D8E0] [text-shadow:0_1px_6px_rgba(0,0,0,0.8)] tabular-nums">
                  <span>صفحة {progress.pageNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span>الآية {progress.ayahNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span>أنجزت {achievements.readPages.length}/604</span>
                  {achievements.khatmahCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuranReward(
                            getKhatmahRewardState({
                              completedSurahsCount: achievements.completedSurahs.length,
                              readPagesCount: achievements.readPages.length,
                              khatmahCount: achievements.khatmahCount,
                            })
                          )
                        }
                        className="font-bold text-[#FFD9A3] underline"
                      >
                        {formatKhatmahCountAr(achievements.khatmahCount)}
                      </button>
                    </>
                  )}
                </div>

                {/* Slim Gold Khatmah Progress */}
                <div className="mt-2 w-full max-w-xs h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#F4B858] transition-[width] duration-200"
                    style={{ width: `${Math.max(3, readingCompletionPct)}%` }}
                  />
                </div>

                {/* Primary Hero Action Button */}
                <button
                  type="button"
                  onClick={() => setActivePage(progress.pageNumber)}
                  className="mt-3 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-6 py-3 min-h-[48px] text-sm font-bold shadow-sm transition-transform duration-100 active:scale-[0.96] hover:opacity-95"
                >
                  <Bookmark className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                  <span>متابعة القراءة</span>
                  <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </SanctuaryHeroBanner>

            {/* Desktop Secondary Card: Audio Download & Completion Stats (mirrors HadithCard slot) */}
            <div className="hidden lg:flex rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] divide-y divide-[#D4C4B1]/55 dark:divide-[#2A2E37] flex-col overflow-hidden">
              <div className="px-5 py-4 flex items-center justify-between">
                <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  إنجاز السور
                </span>
                <span className="text-xs font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                  {achievements.completedSurahs.length} / ١١٤ سورة
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAudioDownloadModalOpen(true)}
                className="px-5 py-4 flex items-center justify-between text-start hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027] transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Headphones className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                  <div className="flex flex-col">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      تحميل التلاوة الصوتية
                    </span>
                    <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                      حفظ التلاوات للاستماع بدون إنترنت
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Column 2: Active Recitation + Search & Segmented Index + Hairline Surah Directory */}
          <div className="lg:col-span-7 flex flex-col gap-4 px-5 lg:px-0">
            {/* Active Background Recitation Mini-Bar (only shown while playing/paused) */}
            {playingGlobalAyah !== null && (
              <div className="rounded-2xl bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] border border-[#F4B858]/70 px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
                <button
                  type="button"
                  onClick={() => setActivePage(playingPageRef.current ?? progress.pageNumber)}
                  className="flex items-center gap-3 min-w-0 text-start flex-1"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#F4B858]/22 text-[#F4B858] dark:text-[#805600] flex items-center justify-center shrink-0">
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[11px] font-bold text-[#FFD9A3] dark:text-[#805600]">
                      {audioPaused ? 'التلاوة متوقفة مؤقتاً' : 'يُتلى الآن في الخلفية'}
                    </span>
                    <span className="font-title text-sm font-bold truncate tabular-nums">
                      {progress.surahName} · الآية {progress.ayahNumber}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={audioPaused ? resumeAudio : pauseAudio}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2 min-h-[40px] text-xs font-bold"
                  >
                    {audioPaused ? (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>متابعة</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>إيقاف مؤقت</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={stopAudio}
                    aria-label="إيقاف التلاوة"
                    className="inline-flex items-center justify-center w-10 min-h-[40px] rounded-xl bg-black/20 dark:bg-black/10 hover:opacity-85"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Search Input + Clean Segmented Toggle (السور | الأجزاء) */}
            <section aria-label="فهرس المصحف" className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search
                      className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث باسم السورة أو رقم الصفحة..."
                      className="w-full rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] pr-10 pl-4 py-3 min-h-[48px] text-sm text-[#191C23] dark:text-[#F5F6FA] placeholder:text-[#504537]/65 dark:placeholder:text-[#A9ABB4]/65 focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
                    />
                  </div>

                  {parsedSearchPage !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActivePage(parsedSearchPage);
                      }}
                      className="rounded-2xl bg-[#F4B858] text-[#281800] px-4 py-3 min-h-[48px] text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 hover:opacity-90"
                    >
                      صفحة {parsedSearchPage}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] shrink-0">
                  <button
                    type="button"
                    onClick={() => setIndexTab('surahs')}
                    className={`px-5 py-2 min-h-[42px] rounded-xl text-xs sm:text-sm font-title font-bold transition-colors duration-100 whitespace-nowrap ${
                      indexTab === 'surahs'
                        ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F4B858] dark:text-[#281800]'
                        : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                    }`}
                  >
                    السور
                  </button>
                  <button
                    type="button"
                    onClick={() => setIndexTab('juzs')}
                    className={`px-5 py-2 min-h-[42px] rounded-xl text-xs sm:text-sm font-title font-bold transition-colors duration-100 whitespace-nowrap ${
                      indexTab === 'juzs'
                        ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F4B858] dark:text-[#281800]'
                        : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                    }`}
                  >
                    الأجزاء
                  </button>
                </div>
              </div>

              {/* Single-Surface Hairline Directory Matching HomeScreen Timetable */}
              {indexTab === 'juzs' ? (
                <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-3 sm:p-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {JUZ_START_PAGES.map((startPage, idx) => {
                      const juzNum = idx + 1;
                      const nextJuzStart = JUZ_START_PAGES[idx + 1] ?? 605;
                      const isCurrentJuz =
                        progress.pageNumber >= startPage && progress.pageNumber < nextJuzStart;

                      return (
                        <button
                          key={juzNum}
                          type="button"
                          onClick={() => setActivePage(startPage)}
                          className={`cv-list-item rounded-2xl border px-3.5 py-3.5 min-h-[64px] flex items-center justify-between text-start transition-colors duration-100 active:scale-[0.98] ${
                            isCurrentJuz
                              ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] border-[#F4B858]/70 shadow-sm'
                              : 'bg-[#ECEDF8]/70 dark:bg-[#10131A]/75 border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]/50'
                          }`}
                        >
                          <div className="flex flex-col gap-0.5">
                            <span className="font-title text-sm font-bold tabular-nums">
                              الجزء {juzNum}
                            </span>
                            <span
                              className={`text-[11px] tabular-nums ${
                                isCurrentJuz
                                  ? 'text-[#FFD9A3] dark:text-[#805600]'
                                  : 'text-[#504537] dark:text-[#A9ABB4]'
                              }`}
                            >
                              صفحة {startPage}
                            </span>
                          </div>
                          <ChevronLeft
                            className={`w-4 h-4 shrink-0 ${
                              isCurrentJuz
                                ? 'text-[#F4B858] dark:text-[#805600]'
                                : 'text-[#504537]/60 dark:text-[#A9ABB4]/60'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : loadingList ? (
                <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] py-16 flex flex-col items-center justify-center gap-3 text-sm text-[#504537] dark:text-[#A9ABB4]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#F4B858]" aria-hidden="true" />
                  <span>جارٍ تحميل السور...</span>
                </div>
              ) : listError ? (
                <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-8 flex flex-col items-center text-center gap-4">
                  <BookOpen className="w-8 h-8 text-[#F4B858]" aria-hidden="true" />
                  <p className="text-sm text-[#191C23] dark:text-[#F5F6FA]">{listError}</p>
                  <button
                    type="button"
                    onClick={loadDirectory}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-5 py-3 min-h-[46px] text-sm font-bold"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>إعادة المحاولة</span>
                  </button>
                </div>
              ) : filteredSurahs.length === 0 ? (
                <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] py-14 text-center text-sm text-[#504537] dark:text-[#A9ABB4]">
                  لا توجد سورة بهذا الاسم
                </div>
              ) : (
                <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] overflow-hidden">
                  <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                    <h2 className="font-title text-sm sm:text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      فهرس السور
                    </h2>
                    <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858] tabular-nums">
                      {filteredSurahs.length} سورة
                    </span>
                  </div>

                  <ul className="flex flex-col divide-y divide-[#D4C4B1]/55 dark:divide-[#2A2E37]/60">
                    {displayedSurahs.map((surah) => {
                      const isCurrentSurah = progress.surahNumber === surah.number;
                      const isDoneSurah = achievements.completedSurahs.includes(surah.number);
                      return (
                        <li key={surah.number} className="cv-list-item">
                          <button
                            type="button"
                            onClick={() => handleOpenSurah(surah)}
                            className={`w-full flex items-center justify-between px-4 sm:px-6 py-3.5 min-h-[68px] text-start transition-colors duration-100 active:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
                              isCurrentSurah
                                ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619]'
                                : 'hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027]'
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              {/* Pure-CSS 8-point Emblem (Zero SVG parsing across 114 rows) */}
                              <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                                <span
                                  aria-hidden="true"
                                  className={`absolute inset-1.5 rounded-[3px] border ${
                                    isCurrentSurah
                                      ? 'border-[#F4B858]/80 dark:border-[#805600]/80'
                                      : 'border-[#805600]/40 dark:border-[#F4B858]/35'
                                  }`}
                                />
                                <span
                                  aria-hidden="true"
                                  className={`absolute inset-1.5 rounded-[3px] border rotate-45 ${
                                    isCurrentSurah
                                      ? 'border-[#F4B858]/80 dark:border-[#805600]/80'
                                      : 'border-[#805600]/40 dark:border-[#F4B858]/35'
                                  }`}
                                />
                                <span
                                  className={`relative font-display text-[11px] font-bold tabular-nums ${
                                    isCurrentSurah
                                      ? 'text-[#FFD9A3] dark:text-[#805600]'
                                      : 'text-[#805600] dark:text-[#FFD9A3]'
                                  }`}
                                >
                                  {surah.number}
                                </span>
                              </div>

                              <div className="flex flex-col gap-0.5 min-w-0">
                                <span
                                  className={`font-[var(--font-quran)] text-[20px] font-bold leading-snug truncate ${
                                    isCurrentSurah
                                      ? 'text-[#EFF0FA] dark:text-[#141619]'
                                      : 'text-[#191C23] dark:text-[#F5F6FA]'
                                  }`}
                                >
                                  {surah.name}
                                </span>
                                <span
                                  className={`text-xs tabular-nums ${
                                    isCurrentSurah
                                      ? 'text-[#EFF0FA]/75 dark:text-[#141619]/75'
                                      : 'text-[#504537] dark:text-[#A9ABB4]'
                                  }`}
                                >
                                  {surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} ·{' '}
                                  {formatQuranPluralAyahs(surah.numberOfAyahs)}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isDoneSurah && (
                                <Check
                                  className={`w-4 h-4 stroke-[2.5] ${
                                    isCurrentSurah
                                      ? 'text-[#F4B858] dark:text-[#805600]'
                                      : 'text-[#805600] dark:text-[#F4B858]'
                                  }`}
                                  aria-label="سورة مكتملة"
                                />
                              )}
                              {isCurrentSurah ? (
                                <Bookmark
                                  className="w-4 h-4 text-[#F4B858] dark:text-[#805600] fill-current shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ChevronLeft
                                  className="w-4 h-4 text-[#504537]/55 dark:text-[#A9ABB4]/55 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Unified Offline Downloads Bottom Sheet */}
      {offlineSheetOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="حفظ المصحف والتلاوة دون إنترنت"
            className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/72 p-0 sm:p-4 animate-backdrop-enter"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOfflineSheetOpen(false);
            }}
          >
            <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#F9F9FF] dark:bg-[#191C23] border border-[#D4C4B1]/80 dark:border-[#2A2E37] p-5 flex flex-col gap-4 shadow-2xl animate-sheet-enter text-[#191C23] dark:text-[#F5F6FA]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-base font-bold">القراءة والاستماع بدون إنترنت</h2>
                <button
                  type="button"
                  onClick={() => setOfflineSheetOpen(false)}
                  aria-label="إغلاق"
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-[#504537] dark:text-[#A9ABB4] hover:bg-[#ECEDF8] dark:hover:bg-[#272A31]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleToggleOfflineDownload}
                disabled={isFullQuranCached && !isDownloadingOffline}
                className={`w-full rounded-2xl border p-4 flex items-center justify-between gap-3 text-start transition-colors min-h-[68px] ${
                  isFullQuranCached
                    ? 'bg-[#F4B858]/14 border-[#F4B858]/45 text-[#805600] dark:text-[#FFD9A3]'
                    : isDownloadingOffline
                    ? 'bg-[#F4B858] border-transparent text-[#281800]'
                    : 'bg-[#F2F3FD] dark:bg-[#10131A] border-[#D4C4B1]/75 dark:border-[#2A2E37] hover:border-[#F4B858]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {isFullQuranCached ? (
                    <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                  ) : isDownloadingOffline ? (
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Download className="w-5 h-5 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
                  )}
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-title text-sm font-bold">
                      {isFullQuranCached
                        ? 'صفحات المصحف محفوظة بالكامل'
                        : isDownloadingOffline
                        ? `جارٍ حفظ الصفحات (${offlinePagesCount}/604)`
                        : 'حفظ صفحات المصحف للقراءة'}
                    </span>
                    <span className="text-xs opacity-80 tabular-nums">
                      {isFullQuranCached
                        ? 'يعمل المصحف كاملاً بدون اتصال (604 صفحة)'
                        : offlinePagesCount > 0
                        ? `تم حفظ ${offlinePagesCount} من 604 صفحة · اضغط للاستكمال`
                        : 'احفظ 604 صفحة لقراءتها في أي وقت بدون إنترنت'}
                    </span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOfflineSheetOpen(false);
                  setAudioDownloadModalOpen(true);
                }}
                className="w-full rounded-2xl border border-[#D4C4B1]/75 dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#10131A] hover:border-[#F4B858] p-4 flex items-center justify-between gap-3 text-start min-h-[68px] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Headphones className="w-5 h-5 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-title text-sm font-bold">تحميل التلاوة الصوتية</span>
                    <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                      اختر القارئ وحمّل سوراً محددة أو المصحف كاملاً
                    </span>
                  </div>
                </div>
                <ChevronLeft className="w-5 h-5 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>,
          document.body
        )}

      <QuranRewardModal
        reward={quranReward}
        onStartNewKhatmah={handleStartNewKhatmah}
        onClose={() => setQuranReward(null)}
      />

      <QuranAudioDownloadModal
        open={audioDownloadModalOpen}
        onClose={() => setAudioDownloadModalOpen(false)}
        surahs={surahs}
        activeReciterId={reciterId}
        onSelectReciter={handleReciterChange}
      />

      <ShareCardModal
        isOpen={Boolean(shareAyahPayload)}
        data={shareAyahPayload}
        onClose={() => setShareAyahPayload(null)}
      />
    </>
  );
});
