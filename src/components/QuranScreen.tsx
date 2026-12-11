import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Volume2,
} from 'lucide-react';
import {
  fetchMushafPage,
  fetchSurahList,
  formatAyahText,
  formatQuranPluralAyahs,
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

const STORAGE_PROGRESS_KEY = 'prayer_app_quran_progress_v2';
const STORAGE_RECITER_KEY = 'prayer_app_quran_reciter_v1';
const STORAGE_FONT_SIZE_KEY = 'prayer_app_quran_font_size_v1';
const STORAGE_ACHIEVEMENTS_KEY = 'prayer_app_quran_achievements_v1';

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

export const QuranScreen: React.FC = () => {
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
  const [jumpPageInput, setJumpPageInput] = useState('');

  const [progress, setProgress] = useState<ReadingProgress>(loadProgress);
  const [achievements, setAchievements] = useState<QuranAchievements>(loadAchievements);
  const [quranReward, setQuranReward] = useState<QuranRewardState | null>(null);
  const [reciterId, setReciterId] = useState<string>(loadReciter);
  const [fontSize, setFontSize] = useState<number>(loadFontSize);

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
            if (finishedAyah?.surah && finishedAyah.numberInSurah === finishedAyah.surah.numberOfAyahs) {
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
              setActivePage(currentPageNum + 1);
            } else {
              stopAudio();
            }
          },
          onError: () => {
            if (requestSeq !== playRequestSeqRef.current) return;
            setAudioLoading(false);
            setPlayingGlobalAyah(null);
            setAudioError('تعذر تشغيل التلاوة الصوتية حالياً');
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

  // Load Mushaf page cleanly whenever activePage changes
  useEffect(() => {
    if (activePage === null) {
      setPageData(null);
      setPageError(null);
      return;
    }

    let active = true;
    setLoadingPage(true);
    setPageError(null);
    setSelectedAyah(null);
    setAudioError(null);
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
            // Keep pinned ayah if returning to the same page; otherwise advance tracker to this page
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

        // Prefetch adjacent pages silently for instant page turning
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
  }, [activePage, markPageRead]);

  const handleOpenSurah = (surah: QuranSurahMeta) => {
    stopAudio();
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
  };

  const handleChangePage = (targetPage: number) => {
    const clamped = Math.min(604, Math.max(1, targetPage));
    stopAudio();
    setActivePage(clamped);
  };

  const handleReciterChange = (nextId: string) => {
    setReciterId(nextId);
    reciterRef.current = nextId;
    try {
      localStorage.setItem(STORAGE_RECITER_KEY, nextId);
    } catch {
      // Ignore
    }

    // If audio is actively playing, restart seamlessly with the new reciter on the current ayah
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
      stopAudio();
      setActivePage(num);
    }
  };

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

  // VIEW 2: REAL MUSHAF PAGE READER (604 Pages + Audio Recitation + Bookmark Tracking)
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

    return (
      <>
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-28 flex flex-col gap-3.5">
        {/* Top Mushaf Navigation & Progress Header */}
        <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37] shadow-[0_6px_24px_-12px_rgba(25,28,35,0.12)] dark:shadow-[0_10px_28px_-14px_rgba(0,0,0,0.65)] px-3.5 py-2.5 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                stopAudio();
                setActivePage(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 min-h-[42px] text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA] hover:bg-[#ECEDF8] dark:hover:bg-[#272A31] transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
              <span>الفهرس</span>
            </button>

            <div className="flex flex-col items-center text-center">
              <span className="font-title text-sm sm:text-base font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
                صفحة {activePage} من 604
              </span>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                {pageSurahs.length > 0
                  ? `${pageSurahs.map((s) => s.name).join(' · ')} · الجزء ${juzNumber}`
                  : 'جارٍ التحميل...'}
              </span>
            </div>

            {/* Font Size & Bookmark Action */}
            <div className="flex items-center gap-1.5">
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

          {/* Crisp SVG Mushaf Page Progress Bar (Zero inline style) */}
          <div className="w-full h-1.5 rounded-full overflow-hidden bg-[#D4C4B1]/45 dark:bg-[#2A2E37]">
            <svg
              viewBox="0 0 604 4"
              preserveAspectRatio="none"
              className="w-full h-full block"
              aria-hidden="true"
            >
              <rect
                x={604 - activePage}
                y={0}
                width={activePage}
                height={4}
                fill="#F4B858"
              />
            </svg>
          </div>

          {/* Audio Recitation Bar (Reciter + Play/Pause/Stop + Live Reciting Verse Status) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37]/80">
            <div className="flex items-center gap-2">
              {playingGlobalAyah !== null ? (
                <button
                  type="button"
                  onClick={stopAudio}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-3.5 py-2 min-h-[40px] text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity"
                >
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>إيقاف التلاوة</span>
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-3.5 py-2 min-h-[40px] text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-45 transition-opacity"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>
                    {selectedAyah
                      ? `تشغيل من الآية ${selectedAyah.numberInSurah}`
                      : 'تشغيل الصفحة'}
                  </span>
                </button>
              )}

              {audioLoading && (
                <Loader2 className="w-4 h-4 animate-spin text-[#F4B858]" aria-hidden="true" />
              )}
            </div>

            <div className="flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
              <select
                aria-label="اختيار القارئ"
                value={reciterId}
                onChange={(e) => handleReciterChange(e.target.value)}
                className="rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-2.5 py-1.5 min-h-[38px] text-xs font-medium text-[#191C23] dark:text-[#F5F6FA] focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
              >
                {QURAN_RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nameAr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Ayah Selection / Recitation Action Strip */}
          {(selectedAyah || activeRecitingAyah || audioError) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#ECEDF8]/85 dark:bg-[#10131A] px-3 py-2 text-xs">
              {audioError ? (
                <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">{audioError}</span>
              ) : activeRecitingAyah ? (
                <span className="font-medium text-[#805600] dark:text-[#FFD9A3] tabular-nums">
                  يُتلى الآن: {activeRecitingAyah.surah?.name ?? ''} · الآية{' '}
                  {activeRecitingAyah.numberInSurah}
                </span>
              ) : selectedAyah ? (
                <span className="text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                  الآية المحددة: {selectedAyah.surah?.name ?? ''} · الآية {selectedAyah.numberInSurah}
                </span>
              ) : null}

              {selectedAyah && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveBookmark(selectedAyah)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 min-h-[32px] font-semibold transition-colors ${
                      progress.hasExplicitPin &&
                      progress.globalAyahNumber === selectedAyah.number
                        ? 'bg-[#F4B858]/22 text-[#805600] dark:text-[#FFD9A3]'
                        : 'bg-[#F4B858] text-[#281800] hover:opacity-90'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>
                      {progress.hasExplicitPin &&
                      progress.globalAyahNumber === selectedAyah.number
                        ? 'تم حفظ علامتك هنا'
                        : 'حفظ علامة التوقف'}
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

        {/* Authentic Mushaf Framed Page (1 Page at a Time — No Endless Scroll) */}
        {!loadingPage && !pageError && pageData && (
          <article className="rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border-2 border-[#D4C4B1]/90 dark:border-[#2C313D] p-2.5 sm:p-3.5 shadow-[0_12px_36px_-18px_rgba(128,86,0,0.18)] dark:shadow-[0_16px_42px_-18px_rgba(0,0,0,0.72)]">
            <div className="relative rounded-2xl border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-4 py-5 sm:px-9 sm:py-8 flex flex-col gap-5">
              {/* Subtle Corner Ornamental Accents */}
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 absolute top-2 right-2 text-[#805600]/30 dark:text-[#F4B858]/25 pointer-events-none"
                fill="none"
                aria-hidden="true"
              >
                <path d="M22 2H10M22 2V14M18 6H12M18 6V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 absolute top-2 left-2 text-[#805600]/30 dark:text-[#F4B858]/25 pointer-events-none"
                fill="none"
                aria-hidden="true"
              >
                <path d="M2 2H14M2 2V14M6 6H12M6 6V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 absolute bottom-2 right-2 text-[#805600]/30 dark:text-[#F4B858]/25 pointer-events-none"
                fill="none"
                aria-hidden="true"
              >
                <path d="M22 22H10M22 22V10M18 18H12M18 18V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 absolute bottom-2 left-2 text-[#805600]/30 dark:text-[#F4B858]/25 pointer-events-none"
                fill="none"
                aria-hidden="true"
              >
                <path d="M2 22H14M2 22V10M6 18H12M6 18V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>

              {/* Top Inner Page Metadata Ribbon */}
              <div className="flex items-center justify-between text-xs font-medium text-[#805600] dark:text-[#F4B858] pb-3 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37] tabular-nums">
                <span>الجزء {juzNumber}</span>
                <span>الحزب {hizbNumber}</span>
                <span>صفحة {activePage}</span>
              </div>

              {/* Mushaf Continuous Text Flow with Inline Ornamental Surah Headers */}
              <div
                dir="rtl"
                className={`font-[var(--font-quran)] text-justify text-[#191C23] dark:text-[#F5F6FA] ${fontSizeClasses}`}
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
                        <div className="my-5 first:mt-0 rounded-2xl bg-gradient-to-b from-[#F4EFE4] to-[#EDE5D5] dark:from-[#1B202B] dark:to-[#171B24] border border-[#D4C4B1]/90 dark:border-[#323846] px-4 py-3.5 text-center flex flex-col items-center gap-1.5 select-none shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                          <span className="text-xs font-body font-medium text-[#805600] dark:text-[#F4B858] tabular-nums">
                            {ayah.surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} ·{' '}
                            {formatQuranPluralAyahs(ayah.surah.numberOfAyahs)}
                          </span>
                          <div className="flex items-center justify-center gap-3">
                            <svg
                              viewBox="0 0 24 24"
                              className="w-4 h-4 text-[#805600]/45 dark:text-[#F4B858]/45 shrink-0"
                              fill="none"
                              aria-hidden="true"
                            >
                              <rect x="5" y="5" width="14" height="14" stroke="currentColor" strokeWidth="1.4" />
                              <rect x="5" y="5" width="14" height="14" transform="rotate(45 12 12)" stroke="currentColor" strokeWidth="1.4" />
                            </svg>
                            <h2 className="text-2xl sm:text-[28px] leading-snug font-bold text-[#191C23] dark:text-[#F5F6FA]">
                              {ayah.surah.name}
                            </h2>
                            <svg
                              viewBox="0 0 24 24"
                              className="w-4 h-4 text-[#805600]/45 dark:text-[#F4B858]/45 shrink-0"
                              fill="none"
                              aria-hidden="true"
                            >
                              <rect x="5" y="5" width="14" height="14" stroke="currentColor" strokeWidth="1.4" />
                              <rect x="5" y="5" width="14" height="14" transform="rotate(45 12 12)" stroke="currentColor" strokeWidth="1.4" />
                            </svg>
                          </div>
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

              {/* Surah / Special Passage / Khatmah Completion Rewards Footer */}
              {(endingSurahsOnPage.length > 0 ||
                specialPassagesOnPage.length > 0 ||
                activePage === 604) && (
                <div className="pt-3 border-t border-[#D4C4B1]/55 dark:border-[#2A2E37] flex flex-wrap items-center gap-2">
                  {specialPassagesOnPage.map((passage) => (
                    <button
                      key={passage.id}
                      type="button"
                      onClick={() => handleCompleteBlessedPassage(passage)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858]/16 border border-[#F4B858]/45 px-3 py-2 min-h-[38px] text-xs font-semibold text-[#805600] dark:text-[#FFD9A3] hover:bg-[#F4B858]/25 transition-colors"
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
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[38px] text-xs font-semibold transition-colors ${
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
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-3.5 py-2 min-h-[38px] text-xs font-bold shadow-sm hover:opacity-95 transition-opacity"
                    >
                      <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>أتممت ختمة القرآن الكريم</span>
                    </button>
                  )}
                </div>
              )}

              {/* Bottom Inner Page Footer Hint */}
              <div className="pt-3 border-t border-[#D4C4B1]/55 dark:border-[#2A2E37] flex flex-wrap items-center justify-between gap-2 text-xs text-[#504537] dark:text-[#A9ABB4]">
                <span>اضغط على أي آية للتشغيل منها أو لحفظ علامة التوقف</span>
                <span className="tabular-nums font-medium text-[#805600] dark:text-[#F4B858]">
                  صفحة {activePage} / 604
                </span>
              </div>
            </div>
          </article>
        )}

        {/* Mushaf Page Turn Bar + Direct Page Jump */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={activePage <= 1}
            onClick={() => handleChangePage(activePage - 1)}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] px-4 py-3 min-h-[48px] text-xs sm:text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA] disabled:opacity-40 hover:bg-[#ECEDF8] dark:hover:bg-[#272A31] transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
            <span>السابقة</span>
          </button>

          <form onSubmit={handleJumpPageSubmit} className="flex items-center gap-1.5">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={604}
              value={jumpPageInput}
              onChange={(e) => setJumpPageInput(e.target.value)}
              placeholder={`${activePage} / 604`}
              aria-label="الانتقال إلى رقم صفحة"
              className="w-24 rounded-xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] px-2.5 py-2 min-h-[44px] text-center text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
            />
            {jumpPageInput.trim().length > 0 && (
              <button
                type="submit"
                className="rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2 min-h-[44px] text-xs font-semibold hover:opacity-90"
              >
                انتقال
              </button>
            )}
          </form>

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

  // VIEW 1: MUSHAF HOME — "WHERE I REACHED" CARD + ACHIEVEMENTS + BLESSED PASSAGES + 114 SURAHS + 30 JUZS
  return (
    <>
    <div className="w-full max-w-6xl mx-auto px-5 lg:px-6 pt-6 pb-28 flex flex-col gap-5">
      {/* Header + Khatmah Progress Card ("أين وصلت") */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl sm:text-[28px] font-bold text-[#191C23] dark:text-[#F5F6FA]">
            المصحف الشريف
          </h1>
          <p className="text-sm text-[#504537] dark:text-[#A9ABB4]">
            تلاوة صوتية متزامنة وقراءة صفحة بصفحة (604 صفحات)
          </p>
        </div>

        {/* Dedicated "Where I Reached" Progress Card */}
        <button
          type="button"
          onClick={() => setActivePage(progress.pageNumber)}
          className="relative overflow-hidden w-full rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#F4B858]/55 p-4 sm:p-5 flex flex-col gap-3 text-start shadow-[0_10px_30px_-14px_rgba(244,184,88,0.28)] transition-all hover:bg-[#ECEDF8] dark:hover:bg-[#1D2027] active:scale-[0.99]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(244,184,88,0.14),transparent_62%)]"
          />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#F4B858]/20 border border-[#F4B858]/30 text-[#805600] dark:text-[#F4B858] flex items-center justify-center shrink-0">
                <Bookmark className="w-5 h-5 fill-current" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858]">
                  أين وصلت في المصحف
                </span>
                <span className="font-title text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
                  صفحة {progress.pageNumber} من 604 · {progress.surahName} (الآية {progress.ayahNumber})
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-3.5 py-2 min-h-[40px] text-xs font-semibold shadow-sm shrink-0">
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

        {/* Achievements Summary Strip + Blessed Passages Quick-Access */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37] px-3 py-2.5 flex flex-col items-center text-center gap-0.5">
            <span className="font-display text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
              {achievements.completedSurahs.length} / 114
            </span>
            <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">سور مكتملة</span>
          </div>
          <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37] px-3 py-2.5 flex flex-col items-center text-center gap-0.5">
            <span className="font-display text-base sm:text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
              {achievements.readPages.length} / 604
            </span>
            <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">صفحة مقروءة</span>
          </div>
          {achievements.khatmahCount > 0 ? (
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
              className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#F4B858]/55 px-3 py-2.5 flex flex-col items-center text-center gap-0.5 hover:bg-[#F4B858]/10 transition-colors"
            >
              <span className="font-display text-base sm:text-lg font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                {achievements.khatmahCount}
              </span>
              <span className="text-[11px] text-[#805600] dark:text-[#FFD9A3]">ختمات القرآن</span>
            </button>
          ) : (
            <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37] px-3 py-2.5 flex flex-col items-center text-center gap-0.5">
              <span className="font-display text-base sm:text-lg font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                0
              </span>
              <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">ختمات القرآن</span>
            </div>
          )}
        </div>

        {/* Important Blessed Passages & Surahs */}
        <div className="flex flex-col gap-2">
          <h2 className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
            سور ومواضع مباركة للقراءة اليومية
          </h2>
          <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
            {BLESSED_PASSAGES.map((passage) => (
              <button
                key={passage.id}
                type="button"
                onClick={() => setActivePage(passage.pageNumber)}
                className="shrink-0 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/75 dark:border-[#2A2E37] hover:border-[#F4B858]/60 px-3.5 py-2.5 flex flex-col items-start gap-0.5 text-start transition-colors"
              >
                <span className="font-title text-xs sm:text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] whitespace-nowrap">
                  {passage.titleAr}
                </span>
                <span className="text-[11px] text-[#805600] dark:text-[#F4B858] tabular-nums whitespace-nowrap">
                  {passage.subtitleAr}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Directory Tabs (Surahs / Juzs) & Direct Page Jump */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37]">
          <button
            type="button"
            onClick={() => setIndexTab('surahs')}
            className={`px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              indexTab === 'surahs'
                ? 'bg-[#F4B858] text-[#281800]'
                : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
            }`}
          >
            السور (114)
          </button>
          <button
            type="button"
            onClick={() => setIndexTab('juzs')}
            className={`px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              indexTab === 'juzs'
                ? 'bg-[#F4B858] text-[#281800]'
                : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
            }`}
          >
            الأجزاء (30)
          </button>
        </div>

        <form onSubmit={handleJumpPageSubmit} className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={604}
            value={jumpPageInput}
            onChange={(e) => setJumpPageInput(e.target.value)}
            placeholder="رقم الصفحة (1-604)"
            aria-label="افتح صفحة محددة من المصحف"
            className="w-40 rounded-xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] px-3 py-2 min-h-[42px] text-xs text-[#191C23] dark:text-[#F5F6FA] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#F4B858] text-[#281800] px-3.5 py-2 min-h-[42px] text-xs font-semibold hover:opacity-90"
          >
            انتقال
          </button>
        </form>
      </div>

      {/* Tab Content */}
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
                className={`rounded-2xl border px-4 py-3.5 min-h-[64px] flex flex-col items-start gap-1 text-start transition-colors ${
                  isCurrentJuz
                    ? 'bg-[#F4B858]/16 border-[#F4B858] text-[#191C23] dark:text-[#F5F6FA]'
                    : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/75 dark:border-[#2A2E37] hover:bg-[#ECEDF8] dark:hover:bg-[#1D2027]'
                }`}
              >
                <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
                  الجزء {juzNum}
                </span>
                <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                  يبدأ صفحة {startPage}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <>
          {/* Search & Revelation Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم السورة أو رقمها..."
                className="w-full rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] pr-10 pl-4 py-2.5 min-h-[48px] text-sm text-[#191C23] dark:text-[#F5F6FA] placeholder:text-[#504537]/70 dark:placeholder:text-[#A9ABB4]/70 focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] shrink-0">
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
                  className={`px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    revelationFilter === tab.id
                      ? 'bg-[#F4B858] text-[#281800]'
                      : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Directory Grid */}
          {loadingList ? (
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
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3.5 min-h-[68px] text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
                      isCurrentSurah
                        ? 'bg-[#F4B858]/12 border-[#F4B858]/60 hover:bg-[#F4B858]/18'
                        : 'bg-[#F2F3FD] dark:bg-[#191C23] border-[#D4C4B1]/75 dark:border-[#2A2E37] hover:bg-[#ECEDF8] dark:hover:bg-[#1D2027]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
                        <svg
                          viewBox="0 0 44 44"
                          className="w-full h-full text-[#805600]/45 dark:text-[#F4B858]/50"
                          fill="none"
                          aria-hidden="true"
                        >
                          <rect
                            x="9"
                            y="9"
                            width="26"
                            height="26"
                            rx="3"
                            fill="#F4B858"
                            fillOpacity="0.12"
                            stroke="currentColor"
                            strokeWidth="1.4"
                          />
                          <rect
                            x="9"
                            y="9"
                            width="26"
                            height="26"
                            rx="3"
                            transform="rotate(45 22 22)"
                            fill="#F4B858"
                            fillOpacity="0.12"
                            stroke="currentColor"
                            strokeWidth="1.4"
                          />
                        </svg>
                        <span className="relative z-10 text-[#805600] dark:text-[#FFD9A3] font-display text-xs font-bold tabular-nums">
                          {surah.number}
                        </span>
                      </div>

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
                        <span
                          title="سورة مكتملة"
                          className="w-6 h-6 rounded-full bg-[#F4B858]/20 text-[#805600] dark:text-[#F4B858] flex items-center justify-center"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                        </span>
                      )}
                      {isCurrentSurah ? (
                        <Bookmark
                          className="w-4 h-4 text-[#805600] dark:text-[#F4B858] fill-current shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronLeft
                          className="w-4 h-4 text-[#504537]/70 dark:text-[#A9ABB4]/70 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>

    <QuranRewardModal
      reward={quranReward}
      onStartNewKhatmah={handleStartNewKhatmah}
      onClose={() => setQuranReward(null)}
    />
    </>
  );
};
