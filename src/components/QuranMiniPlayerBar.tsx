import React, { useEffect, useState } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { SoundWaveOnIcon } from './SalatIcons';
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
    if (!isShown) return null;

    const isPaused = snapshot.status === 'paused';

    return (
      <div
        role="region"
        aria-label="مشغّل التلاوة في الخلفية"
        className={`fixed inset-x-3 sm:inset-x-auto sm:left-5 sm:right-auto sm:w-[390px] ${bottomOffsetClass} z-40 rounded-2xl bg-salat-surface border border-salat-accent/55 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-salat-text shadow-[0_12px_28px_rgba(0,0,0,0.32)] animate-sheet-enter`}
      >
        <button
          type="button"
          onClick={onOpenQuran}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-start min-h-[44px]"
        >
          <span className="w-10 h-10 rounded-xl bg-salat-accent/18 text-salat-accent flex items-center justify-center shrink-0">
            <SoundWaveOnIcon className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-bold text-salat-accent truncate">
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-salat-accent text-salat-on-accent px-3 py-2 min-h-[44px] text-xs font-bold hover:opacity-90 active:scale-95 transition-[transform,opacity]"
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
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-salat-surface-alt text-salat-text hover:opacity-85 active:scale-95 transition-[transform,opacity]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }
);
