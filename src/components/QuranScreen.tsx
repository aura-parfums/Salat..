import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  Search,
  SlidersHorizontal,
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
import { QuranRewardModal } from './QuranRewardModal';
import { QuranAudioDownloadModal } from './QuranAudioDownloadModal';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { emitHonorHud } from './HonorEmblems';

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

type IndexTab = 'surahs' | 'juzs';
type RevelationFilter = 'all' | 'Meccan' | 'Medinan';

export const QuranScreen: React.FC = React.memo(() => {
  const [surahs, setSurahs] = useState<QuranSurahMeta[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<number | null>(null);
  const [pageData, setPageData] = useState<QuranPageData | null>(null);
  const [loadingPage, setLoadingPage] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const [indexTab, setIndexTab] = useState<IndexTab>('surahs');
  const [searchQuery, setSearchQuery] = useState('');
  const [revelationFilter, setRevelationFilter] = useState<RevelationFilter>('all');

  // Calm Reader Controls
  const [readerSettingsOpen, setReaderSettingsOpen] = useState(false);
  const [pageJumpOpen, setPageJumpOpen] = useState(false);
  const [jumpPageInput, setJumpPageInput] = useState('');

  // Offline Mushaf Sync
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
  const [playingGlobalAyah, setPlayingGlobalAyah] = useState<number | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const autoContinueNextPageRef = useRef(false);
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
    emitHonorHud({
      tone: 'honor',
      rank: 3,
      titleAr: `نور التلاوة · سورة ${surahName}`,
      subtitleAr: `${updated.completedSurahs.length} من 114 سورة مكتملة`,
    });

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
    loadDirectory();
    return () => {
      quranAudio.stop();
    };
  }, []);

  const stopAudio = useCallback(() => {
    playRequestSeqRef.current++;
    autoContinueNextPageRef.current = false;
    quranAudio.stop();
    setPlayingGlobalAyah(null);
    setAudioLoading(false);
  }, []);

  const playFromAyahOnPage = useCallback(
    (ayahsOnPage: QuranAyah[], startIndex: number, currentPageNum: number) => {
      if (startIndex < 0 || startIndex >= ayahsOnPage.length) {
        if (currentPageNum < 604) {
          autoContinueNextPageRef.current = true;
          setPageTurnDir('next');
          setActivePage(currentPageNum + 1);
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
      setAudioError(null);
      setAudioLoading(true);
      setPlayingGlobalAyah(firstAyah.number);
      setSelectedAyah(firstAyah);

      void quranAudio
        .playQueue(reciterRef.current, queueItems, startIndex, {
          onItemStart: (idx) => {
            if (requestSeq !== playRequestSeqRef.current) return;
            const activeAyah = ayahsOnPage[idx];
            if (!activeAyah) return;

            setAudioLoading(false);
            setPlayingGlobalAyah(activeAyah.number);
            setSelectedAyah(activeAyah);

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

            const el = ayahElementRefs.current.get(activeAyah.number);
            el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
                  nextPage.ayahs.slice(0, 2).forEach((nextAyah) => {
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
              autoContinueNextPageRef.current = true;
              setPageTurnDir('next');
              setActivePage(currentPageNum + 1);
            } else {
              stopAudio();
            }
          },
          onError: () => {
            if (requestSeq !== playRequestSeqRef.current) return;
            setAudioLoading(false);
            setPlayingGlobalAyah(null);
            setAudioError('تعذر تشغيل التلاوة الصوتية حالياً (تحقق من الاتصال)');
          },
        })
        .then((ok) => {
          if (requestSeq !== playRequestSeqRef.current) return;
          setAudioLoading(false);
          if (!ok) {
            setPlayingGlobalAyah(null);
          }
        });
    },
    [stopAudio, handleCompleteSurah]
  );

  const playFromAyahRef = useRef(playFromAyahOnPage);
  playFromAyahRef.current = playFromAyahOnPage;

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
    window.scrollTo({ top: 0, behavior: 'smooth' });

    void fetchMushafPage(activePage)
      .then((data) => {
        if (!active) return;
        setPageData(data);
        markPageRead(activePage);

        const firstAyah = data.ayahs[0];
        if (firstAyah && !autoContinueNextPageRef.current) {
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

        if (autoContinueNextPageRef.current && data.ayahs.length > 0) {
          autoContinueNextPageRef.current = false;
          playFromAyahRef.current(data.ayahs, 0, activePage);
        }

        prefetchMushafPage(activePage + 1);
        prefetchMushafPage(activePage - 1);
      })
      .catch((err: Error) => {
        if (!active) return;
        autoContinueNextPageRef.current = false;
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
      if (revelationFilter !== 'all' && surah.revelationType !== revelationFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      if (Number.isInteger(numQuery) && numQuery > 0 && surah.number === numQuery) {
        return true;
      }
      return (
        normalizeArabicSearch(surah.name).includes(normQuery) ||
        surah.englishName.toLowerCase().includes(searchQuery.trim().toLowerCase())
      );
    });
  }, [surahs, searchQuery, revelationFilter]);

  const khatmahPercent = Math.max(1, Math.round((progress.pageNumber / 604) * 100));

  // VIEW 2: SERENE MUSHAF PAGE READER
  if (activePage !== null) {
    const ayahs = pageData?.ayahs ?? [];
    const firstAyah = ayahs[0];
    const juzNumber = firstAyah?.juz ?? 1;
    const hizbNumber = firstAyah ? Math.ceil(firstAyah.hizbQuarter / 4) : 1;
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

      // Arabic RTL Mushaf: swiping rightward turns forward to next page; leftward returns to previous page
      if (dx > 65 && activePage < 604) {
        handleChangePage(activePage + 1);
      } else if (dx < -65 && activePage > 1) {
        handleChangePage(activePage - 1);
      }
    };

    return (
      <>
        <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-3 pb-28 flex flex-col gap-3">
          {/* Calm, Uncluttered Top Bar (3 zones: Back — Title — Play + Parchment + Settings) */}
          <div className="sticky top-2 z-30 rounded-2xl bg-[#F9F9FF]/92 dark:bg-[#191C23]/92 backdrop-blur-md border border-[#D4C4B1]/70 dark:border-[#2A2E37] px-3 py-2 flex flex-col gap-2 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  setReaderSettingsOpen(false);
                  setPageTurnDir('fade');
                  setActivePage(null);
                }}
                className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 min-h-[42px] text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA] hover:bg-[#ECEDF8] dark:hover:bg-[#272A31] transition-colors shrink-0"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                <span>الفهرس</span>
              </button>

              <div className="flex flex-col items-center text-center min-w-0">
                <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] truncate max-w-[165px] sm:max-w-xs">
                  {pageSurahs.length > 0
                    ? pageSurahs.map((s) => s.name).join(' · ')
                    : `صفحة ${activePage}`}
                </span>
                <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                  صفحة {activePage} / 604 · الجزء {juzNumber}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {playingGlobalAyah !== null ? (
                  <button
                    type="button"
                    onClick={stopAudio}
                    aria-label="إيقاف التلاوة"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F4B858] text-[#281800] hover:opacity-95 transition-opacity"
                  >
                    {audioLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Pause className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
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
                    aria-label="تشغيل التلاوة"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F4B858] text-[#281800] disabled:opacity-45 hover:opacity-95 transition-opacity"
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleSetPaperMode(isParchment ? 'classic' : 'parchment')}
                  aria-pressed={isParchment}
                  aria-label={isParchment ? 'الرجوع إلى الورق القياسي' : 'تفعيل وضع الرقّ للقراءة'}
                  title="وضع الرقّ"
                  className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border transition-colors ${
                    isParchment
                      ? 'bg-[#F4B858]/22 border-[#C9B389] dark:border-[#F4B858]/55 text-[#805600] dark:text-[#FFD9A3]'
                      : 'bg-[#ECEDF8] dark:bg-[#10131A] border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA]'
                  }`}
                >
                  <ScrollText className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setReaderSettingsOpen((prev) => !prev);
                  }}
                  aria-label="إعدادات القراءة والصوت"
                  aria-expanded={readerSettingsOpen}
                  className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border transition-colors ${
                    readerSettingsOpen
                      ? 'bg-[#F4B858]/20 border-[#F4B858]/50 text-[#805600] dark:text-[#FFD9A3]'
                      : 'bg-[#ECEDF8] dark:bg-[#10131A] border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA]'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Thin Reading Progress Bar */}
            <div className="w-full h-1 rounded-full overflow-hidden bg-[#D4C4B1]/40 dark:bg-[#2A2E37]">
              <svg
                viewBox="0 0 604 4"
                preserveAspectRatio="none"
                className="w-full h-full block"
                aria-hidden="true"
              >
                <rect x={604 - activePage} y={0} width={activePage} height={4} fill="#F4B858" />
              </svg>
            </div>

            {/* Collapsible Reciter, Paper Mode & Font Drawer (keeps main reader serene) */}
            {readerSettingsOpen && (
              <div className="pt-2 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                  <Volume2
                    className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0"
                    aria-hidden="true"
                  />
                  <select
                    aria-label="اختيار القارئ"
                    value={reciterId}
                    onChange={(e) => handleReciterChange(e.target.value)}
                    className="w-full rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-2.5 py-2 min-h-[40px] text-xs font-medium text-[#191C23] dark:text-[#F5F6FA] focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
                  >
                    {QURAN_RECITERS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nameAr}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <div
                    role="group"
                    aria-label="نمط ورق المصحف"
                    className="inline-flex items-center rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] p-0.5 border border-[#D4C4B1]/60 dark:border-[#2A2E37]"
                  >
                    <button
                      type="button"
                      onClick={() => handleSetPaperMode('classic')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        !isParchment
                          ? 'bg-[#F4B858] text-[#281800]'
                          : 'text-[#504537] dark:text-[#A9ABB4]'
                      }`}
                    >
                      قياسي
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetPaperMode('parchment')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        isParchment
                          ? 'bg-[#F4B858] text-[#281800]'
                          : 'text-[#504537] dark:text-[#A9ABB4]'
                      }`}
                    >
                      الرقّ
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">حجم الخط</span>
                    <div className="flex items-center rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] p-0.5 border border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                      <button
                        type="button"
                        onClick={() => handleChangeFontSize(-1)}
                        disabled={fontSize <= FONT_SIZE_STEPS[0]}
                        aria-label="تصغير الخط"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#191C23] dark:text-[#F5F6FA] disabled:opacity-35 hover:bg-[#E6E8F2] dark:hover:bg-[#272A31]"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeFontSize(1)}
                        disabled={fontSize >= FONT_SIZE_STEPS[FONT_SIZE_STEPS.length - 1]}
                        aria-label="تكبير الخط"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#191C23] dark:text-[#F5F6FA] disabled:opacity-35 hover:bg-[#E6E8F2] dark:hover:bg-[#272A31]"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Contextual Ayah Bar (appears only when an ayah is selected or reciting) */}
            {(selectedAyah || activeRecitingAyah || audioError) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#ECEDF8]/90 dark:bg-[#10131A] px-3 py-2 text-xs">
                {audioError ? (
                  <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">{audioError}</span>
                ) : activeRecitingAyah ? (
                  <span className="font-medium text-[#805600] dark:text-[#FFD9A3] tabular-nums">
                    يُتلى الآن: {activeRecitingAyah.surah?.name ?? ''} · الآية{' '}
                    {activeRecitingAyah.numberInSurah}
                  </span>
                ) : selectedAyah ? (
                  <span className="text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                    الآية {selectedAyah.numberInSurah} · {selectedAyah.surah?.name ?? ''}
                  </span>
                ) : null}

                {selectedAyah && (
                  <div className="flex items-center gap-1.5">
                    {playingGlobalAyah === null && (
                      <button
                        type="button"
                        onClick={() => {
                          const idx = ayahs.findIndex((a) => a.number === selectedAyah.number);
                          if (idx !== -1) playFromAyahOnPage(ayahs, idx, activePage);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#2D3038] dark:bg-[#272A31] text-[#F5F6FA] px-2.5 py-1.5 min-h-[32px] font-semibold hover:opacity-90"
                      >
                        <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>تشغيل من هنا</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSaveBookmark(selectedAyah)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 min-h-[32px] font-semibold transition-colors ${
                        progress.hasExplicitPin &&
                        progress.globalAyahNumber === selectedAyah.number
                          ? 'bg-[#F4B858]/22 text-[#805600] dark:text-[#FFD9A3]'
                          : 'bg-[#F4B858] text-[#281800] hover:opacity-90'
                      }`}
                    >
                      <Bookmark className="w-3 h-3 fill-current" aria-hidden="true" />
                      <span>
                        {progress.hasExplicitPin &&
                        progress.globalAyahNumber === selectedAyah.number
                          ? 'محفوظة'
                          : 'حفظ العلامة'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Loading / Error States */}
          {loadingPage && (
            <div className="py-24 flex flex-col items-center justify-center gap-3 text-sm text-[#504537] dark:text-[#A9ABB4]">
              <Loader2 className="w-6 h-6 animate-spin text-[#F4B858]" aria-hidden="true" />
              <span>جارٍ فتح الصفحة {activePage}...</span>
            </div>
          )}

          {!loadingPage && pageError && (
            <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-8 flex flex-col items-center text-center gap-4">
              <p className="text-sm text-[#191C23] dark:text-[#F5F6FA]">{pageError}</p>
              <button
                type="button"
                onClick={() => handleChangePage(activePage)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2.5 min-h-[44px] text-xs font-semibold"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          )}

          {/* Serene Mushaf Page Surface (with Parchment mode, Page-Turn animation & Touch Swipe) */}
          {!loadingPage && !pageError && pageData && (
            <article
              key={`mushaf-page-${activePage}`}
              onTouchStart={handleArticleTouchStart}
              onTouchEnd={handleArticleTouchEnd}
              className={`rounded-3xl border px-5 py-6 sm:px-10 sm:py-9 flex flex-col gap-6 transition-colors duration-200 ${pageMotionClass} ${
                isParchment
                  ? 'bg-[#F4EAD2] dark:bg-[#191612] border-[#C9B389] dark:border-[#3B3226] shadow-[0_14px_38px_-16px_rgba(128,86,0,0.22)] dark:shadow-[0_18px_44px_-18px_rgba(0,0,0,0.78)]'
                  : 'bg-[#FAF7F0] dark:bg-[#141821] border-[#D4C4B1]/85 dark:border-[#2A2E37] shadow-[0_12px_36px_-18px_rgba(128,86,0,0.14)] dark:shadow-[0_16px_42px_-18px_rgba(0,0,0,0.72)]'
              }`}
            >
              {/* Quiet Inner Metadata */}
              <div
                className={`flex items-center justify-between text-xs font-medium text-[#805600] dark:text-[#F4B858] pb-3 border-b tabular-nums ${
                  isParchment
                    ? 'border-[#C9B389]/60 dark:border-[#3B3226]'
                    : 'border-[#D4C4B1]/50 dark:border-[#2A2E37]'
                }`}
              >
                <span>الجزء {juzNumber}</span>
                <span>الحزب {hizbNumber}</span>
                <span>صفحة {activePage}</span>
              </div>

              {/* Continuous Uthmani Script */}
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
                        <div
                          className={`my-6 first:mt-0 rounded-2xl border px-4 py-4 text-center flex flex-col items-center gap-1.5 select-none ${
                            isParchment
                              ? 'bg-[#EAE0C4] dark:bg-[#221D16] border-[#C9B389]/80 dark:border-[#3D3326]'
                              : 'bg-[#F2ECE0] dark:bg-[#1B202B] border-[#D4C4B1]/75 dark:border-[#2E3440]'
                          }`}
                        >
                          {/* Traditional 8-pointed Khatam geometric arabesque ornament */}
                          <svg
                            viewBox="0 0 220 22"
                            className="w-48 h-5 text-[#805600] dark:text-[#F4B858] opacity-75"
                            aria-hidden="true"
                          >
                            <line x1="12" y1="11" x2="88" y2="11" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
                            <line x1="132" y1="11" x2="208" y2="11" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
                            <circle cx="88" cy="11" r="1.5" fill="currentColor" fillOpacity="0.65" />
                            <circle cx="132" cy="11" r="1.5" fill="currentColor" fillOpacity="0.65" />
                            <rect x="104" y="5" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.15" />
                            <rect
                              x="104"
                              y="5"
                              width="12"
                              height="12"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.15"
                              transform="rotate(45 110 11)"
                            />
                            <circle cx="110" cy="11" r="2.2" fill="currentColor" />
                          </svg>

                          <span className="text-xs font-body font-medium text-[#805600] dark:text-[#F4B858] tabular-nums">
                            {ayah.surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} ·{' '}
                            {formatQuranPluralAyahs(ayah.surah.numberOfAyahs)}
                          </span>
                          <h2
                            className={`text-2xl sm:text-[28px] leading-snug font-bold ${
                              isParchment
                                ? 'text-[#2A1F14] dark:text-[#EDE2CE]'
                                : 'text-[#191C23] dark:text-[#F5F6FA]'
                            }`}
                          >
                            {ayah.surah.name}
                          </h2>
                          {showBasmalah && (
                            <p className="text-xl sm:text-2xl leading-relaxed text-[#805600] dark:text-[#FFD9A3]">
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

              {/* Completion Actions (only when ending a Surah / Blessed passage) */}
              {(endingSurahsOnPage.length > 0 ||
                specialPassagesOnPage.length > 0 ||
                activePage === 604) && (
                <div className="pt-4 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex flex-wrap items-center gap-2">
                  {specialPassagesOnPage.map((passage) => (
                    <button
                      key={passage.id}
                      type="button"
                      onClick={() => handleCompleteBlessedPassage(passage)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858]/16 border border-[#F4B858]/45 px-3 py-2 min-h-[40px] text-xs font-semibold text-[#805600] dark:text-[#FFD9A3] hover:bg-[#F4B858]/25 transition-colors"
                    >
                      <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-semibold transition-colors ${
                          alreadyDone
                            ? 'bg-[#805600]/12 dark:bg-[#F4B858]/16 border-[#805600]/35 dark:border-[#F4B858]/45 text-[#805600] dark:text-[#FFD9A3]'
                            : 'bg-gradient-to-b from-[#F7C266] to-[#E8A73B] border-transparent text-[#281800] shadow-sm hover:opacity-95'
                        }`}
                      >
                        {alreadyDone ? (
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {alreadyDone
                            ? `مكتملة: ${endedSurah.name}`
                            : `أتممت ${endedSurah.name}`}
                        </span>
                      </button>
                    );
                  })}

                  {activePage === 604 && (
                    <button
                      type="button"
                      onClick={handleCompleteKhatmah}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-3.5 py-2 min-h-[40px] text-xs font-bold shadow-sm hover:opacity-95 transition-opacity"
                    >
                      <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>أتممت ختمة القرآن الكريم</span>
                    </button>
                  )}
                </div>
              )}
            </article>
          )}

          {/* Clean Bottom Page Turn Bar */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={activePage <= 1}
              onClick={() => handleChangePage(activePage - 1)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/80 dark:border-[#2A2E37] px-4 py-3 min-h-[48px] text-xs sm:text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA] disabled:opacity-40 hover:bg-[#ECEDF8] dark:hover:bg-[#272A31] transition-colors"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
              <span>السابقة</span>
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
                  aria-label="الانتقال إلى رقم صفحة"
                  className="w-20 rounded-xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#F4B858] px-2 py-2 min-h-[44px] text-center text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA] tabular-nums focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2 min-h-[44px] text-xs font-semibold"
                >
                  افتح
                </button>
                <button
                  type="button"
                  onClick={() => setPageJumpOpen(false)}
                  aria-label="إلغاء"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[#504537] dark:text-[#A9ABB4]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setPageJumpOpen(true)}
                className="rounded-xl px-3.5 py-2 min-h-[44px] text-xs font-semibold text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] tabular-nums"
              >
                صفحة {activePage} من 604
              </button>
            )}

            <button
              type="button"
              disabled={activePage >= 604}
              onClick={() => handleChangePage(activePage + 1)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F4B858] text-[#281800] px-4 py-3 min-h-[48px] text-xs sm:text-sm font-semibold disabled:opacity-40 hover:opacity-90 transition-opacity"
            >
              <span>التالية</span>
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

  // VIEW 1: CALM, ORGANIZED MUSHAF HOME
  const isFullQuranCached = offlinePagesCount >= 604;

  return (
    <>
      <div className="w-full max-w-6xl mx-auto px-5 lg:px-6 pt-6 pb-28 flex flex-col gap-6">
        {/* 1. Clean Header & Unboxed Summary Stats */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-2xl sm:text-[28px] font-bold text-[#191C23] dark:text-[#F5F6FA]">
              المصحف الشريف
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
              <span>{achievements.completedSurahs.length} / 114 سورة مكتملة</span>
              <span aria-hidden="true">·</span>
              <span>{achievements.readPages.length} / 604 صفحة مقروءة</span>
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
                    className="font-semibold text-[#805600] dark:text-[#F4B858] hover:underline"
                  >
                    {achievements.khatmahCount} ختمات
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Offline Mushaf & Audio Download Controls */}
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setAudioDownloadModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 min-h-[42px] text-xs font-semibold border bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/80 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]/60 transition-colors whitespace-nowrap"
            >
              <Headphones className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
              <span>تحميل التلاوة (صوت)</span>
            </button>

            <button
              type="button"
              onClick={handleToggleOfflineDownload}
              disabled={isFullQuranCached && !isDownloadingOffline}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 min-h-[42px] text-xs font-semibold border transition-colors whitespace-nowrap ${
                isFullQuranCached
                  ? 'bg-[#805600]/10 dark:bg-[#F4B858]/14 border-[#F4B858]/35 text-[#805600] dark:text-[#FFD9A3]'
                  : isDownloadingOffline
                  ? 'bg-[#F4B858] border-transparent text-[#281800]'
                  : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/80 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858]/60'
              }`}
            >
              {isFullQuranCached ? (
                <>
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>المصحف محفوظ بدون إنترنت</span>
                </>
              ) : isDownloadingOffline ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">جارٍ الحفظ {offlinePagesCount} / 604 (إيقاف)</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {offlinePagesCount > 0
                      ? `استكمال الحفظ بدون إنترنت (${offlinePagesCount}/604)`
                      : 'حفظ المصحف للقراءة بدون إنترنت'}
                  </span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* 2. Single Hero Focal Card ("أين وصلت في المصحف") */}
        <button
          type="button"
          onClick={() => setActivePage(progress.pageNumber)}
          className="relative overflow-hidden w-full rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#F4B858]/50 p-5 flex flex-col gap-3.5 text-start transition-colors hover:bg-[#ECEDF8] dark:hover:bg-[#1D2027] active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#F4B858]/18 text-[#805600] dark:text-[#F4B858] flex items-center justify-center shrink-0">
                <Bookmark className="w-5 h-5 fill-current" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium text-[#805600] dark:text-[#F4B858]">
                  أين وصلت في الختمة
                </span>
                <span className="font-title text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
                  {progress.surahName} · صفحة {progress.pageNumber} (الآية {progress.ayahNumber})
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2 min-h-[42px] text-xs font-semibold shrink-0">
              <span>متابعة</span>
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-[#D4C4B1]/50 dark:bg-[#2A2E37]">
              <svg
                viewBox="0 0 604 4"
                preserveAspectRatio="none"
                className="w-full h-full block"
                aria-hidden="true"
              >
                <rect
                  x={604 - progress.pageNumber}
                  y={0}
                  width={progress.pageNumber}
                  height={4}
                  fill="#F4B858"
                />
              </svg>
            </div>
            <span className="text-xs font-semibold text-[#504537] dark:text-[#A9ABB4] tabular-nums shrink-0">
              {khatmahPercent}%
            </span>
          </div>
        </button>

        {/* 3. Quiet Quick-Access Daily Passages */}
        <section aria-label="سور ومواضع مباركة" className="flex flex-col gap-2.5">
          <h2 className="font-title text-sm font-semibold text-[#504537] dark:text-[#A9ABB4]">
            وصول سريع
          </h2>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {BLESSED_PASSAGES.map((passage) => (
              <button
                key={passage.id}
                type="button"
                onClick={() => setActivePage(passage.pageNumber)}
                className="shrink-0 rounded-xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/65 dark:border-[#2A2E37] hover:border-[#F4B858]/60 px-3.5 py-2.5 min-h-[44px] flex items-center gap-2 text-start transition-[transform,border-color,background-color] duration-150 active:scale-[0.96]"
              >
                <span className="font-title text-xs sm:text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA] whitespace-nowrap">
                  {passage.titleAr}
                </span>
                <span className="text-[11px] text-[#805600] dark:text-[#F4B858] whitespace-nowrap">
                  · {passage.subtitleAr}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Unified Search, Tabs & Filter Toolbar */}
        <section aria-label="فهرس المصحف" className="flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search Box (supports Surah name, Surah number, OR direct page jump 1-604) */}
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
                  placeholder="ابحث باسم السورة أو اكتب رقم الصفحة (1-604)..."
                  className="w-full rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/80 dark:border-[#2A2E37] pr-10 pl-4 py-2.5 min-h-[46px] text-sm text-[#191C23] dark:text-[#F5F6FA] placeholder:text-[#504537]/65 dark:placeholder:text-[#A9ABB4]/65 focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
                />
              </div>

              {parsedSearchPage !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActivePage(parsedSearchPage);
                  }}
                  className="rounded-2xl bg-[#F4B858] text-[#281800] px-4 py-2.5 min-h-[46px] text-xs font-bold whitespace-nowrap shrink-0 hover:opacity-90"
                >
                  افتح صفحة {parsedSearchPage}
                </button>
              )}
            </div>

            {/* Clean Tabs: Surahs | Juzs */}
            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/80 dark:border-[#2A2E37]">
                <button
                  type="button"
                  onClick={() => setIndexTab('surahs')}
                  className={`px-4 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    indexTab === 'surahs'
                      ? 'bg-[#F4B858] text-[#281800]'
                      : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                  }`}
                >
                  السور
                </button>
                <button
                  type="button"
                  onClick={() => setIndexTab('juzs')}
                  className={`px-4 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    indexTab === 'juzs'
                      ? 'bg-[#F4B858] text-[#281800]'
                      : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                  }`}
                >
                  الأجزاء
                </button>
              </div>

              {indexTab === 'surahs' && (
                <div className="flex items-center gap-1 text-xs">
                  {(
                    [
                      { id: 'all', label: 'الكل' },
                      { id: 'Meccan', label: 'مكية' },
                      { id: 'Medinan', label: 'مدنية' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRevelationFilter(tab.id)}
                      className={`px-2.5 py-2 min-h-[38px] rounded-xl font-medium transition-colors whitespace-nowrap ${
                        revelationFilter === tab.id
                          ? 'bg-[#ECEDF8] dark:bg-[#272A31] text-[#805600] dark:text-[#FFD9A3] font-semibold'
                          : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 5. Directory Grid */}
          {indexTab === 'juzs' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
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
                    className={`rounded-2xl border px-4 py-3.5 min-h-[64px] flex flex-col items-start gap-1 text-start transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] ${
                      isCurrentJuz
                        ? 'bg-[#F4B858]/16 border-[#F4B858] text-[#191C23] dark:text-[#F5F6FA]'
                        : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/70 dark:border-[#2A2E37] hover:bg-[#ECEDF8] dark:hover:bg-[#1D2027]'
                    }`}
                  >
                    <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
                      الجزء {juzNum}
                    </span>
                    <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                      صفحة {startPage}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : loadingList ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm text-[#504537] dark:text-[#A9ABB4]">
              <Loader2 className="w-6 h-6 animate-spin text-[#F4B858]" aria-hidden="true" />
              <span>جارٍ تحميل فهرس السور...</span>
            </div>
          ) : listError ? (
            <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-8 flex flex-col items-center text-center gap-4">
              <BookOpen className="w-8 h-8 text-[#F4B858]" aria-hidden="true" />
              <p className="text-sm text-[#191C23] dark:text-[#F5F6FA]">{listError}</p>
              <button
                type="button"
                onClick={loadDirectory}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2.5 min-h-[44px] text-xs font-semibold"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          ) : filteredSurahs.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#504537] dark:text-[#A9ABB4]">
              لا توجد سورة مطابقة لبحثك
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredSurahs.map((surah) => {
                const isCurrentSurah = progress.surahNumber === surah.number;
                const isDoneSurah = achievements.completedSurahs.includes(surah.number);
                return (
                  <button
                    key={surah.number}
                    type="button"
                    onClick={() => handleOpenSurah(surah)}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3.5 min-h-[68px] text-start transition-[transform,background-color,border-color] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
                      isCurrentSurah
                        ? 'bg-[#F4B858]/12 border-[#F4B858]/60 hover:bg-[#F4B858]/18'
                        : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/70 dark:border-[#2A2E37] hover:bg-[#ECEDF8] dark:hover:bg-[#1D2027]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="w-9 h-9 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#805600] dark:text-[#FFD9A3] font-display text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                        {surah.number}
                      </span>

                      <div className="flex flex-col gap-0.5">
                        <span className="font-[var(--font-quran)] text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] leading-snug">
                          {surah.name}
                        </span>
                        <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                          {surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} ·{' '}
                          {formatQuranPluralAyahs(surah.numberOfAyahs)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isDoneSurah && (
                        <Check
                          className="w-4 h-4 text-[#805600] dark:text-[#F4B858] stroke-[2.5]"
                          aria-label="سورة مكتملة"
                        />
                      )}
                      {isCurrentSurah ? (
                        <Bookmark
                          className="w-4 h-4 text-[#805600] dark:text-[#F4B858] fill-current shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronLeft
                          className="w-4 h-4 text-[#504537]/60 dark:text-[#A9ABB4]/60 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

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
    </>
  );
});
