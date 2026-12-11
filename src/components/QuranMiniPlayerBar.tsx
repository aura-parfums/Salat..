import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Pause, Play, Volume2, X } from 'lucide-react';
import { quranAudio, QuranPlaybackSnapshot } from '../utils/quranAudio';

interface QuranMiniPlayerBarProps {
  visible: boolean;
  onOpenQuran: () => void;
  bottomOffsetClass?: string;
}

export const QuranMiniPlayerBar: React.FC<QuranMiniPlayerBarProps> = React.memo(
  ({ visible, onOpenQuran, bottomOffsetClass = 'bottom-24 md:bottom-5' }) => {
    const [snapshot, setSnapshot] = useState<QuranPlaybackSnapshot>(() => quranAudio.getSnapshot());

    useEffect(() => {
      return quranAudio.subscribe(setSnapshot);
    }, []);

    const isShown = visible && snapshot.status !== 'idle';
    const isPaused = snapshot.status === 'paused';

    return (
      <AnimatePresence>
        {isShown && (
          <motion.div
            key="quran-mini-player"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            role="region"
            aria-label="مشغّل التلاوة في الخلفية"
            className={`fixed inset-x-3 sm:inset-x-auto sm:left-5 sm:right-auto sm:w-[390px] ${bottomOffsetClass} z-40 rounded-2xl bg-[#141821]/95 dark:bg-[#191C23]/95 backdrop-blur-md border border-[#F4B858]/55 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-[#F5F6FA] shadow-[0_14px_34px_rgba(0,0,0,0.38)]`}
          >
            <button
              type="button"
              onClick={onOpenQuran}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-start min-h-[44px]"
            >
              <span className="w-10 h-10 rounded-xl bg-[#F4B858]/20 text-[#F4B858] flex items-center justify-center shrink-0">
                <Volume2
                  className={`w-4 h-4 transition-transform duration-300 ${!isPaused ? 'scale-105' : ''}`}
                  aria-hidden="true"
                />
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-bold text-[#F4B858] truncate">
                  {isPaused ? 'التلاوة متوقفة مؤقتاً' : 'يُتلى الآن في الخلفية'}
                </span>
                <span className="font-title text-xs sm:text-sm font-bold truncate tabular-nums">
                  {snapshot.surahName}
                  {snapshot.ayahNumber ? ` · الآية ${snapshot.ayahNumber}` : ''}
                </span>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => quranAudio.togglePlayPause()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2 min-h-[44px] text-xs font-bold hover:opacity-90 active:scale-95 transition-[transform,opacity]"
              >
                {isPaused ? (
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
                onClick={() => quranAudio.stop(true)}
                aria-label="إيقاف التلاوة"
                className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#272A31] text-[#F5F6FA] hover:opacity-85 active:scale-95 transition-[transform,opacity]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }
);
