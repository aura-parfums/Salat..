import React, { useEffect, useState } from 'react';
import { Maximize2, RotateCcw } from 'lucide-react';
import {
  BeadMaterialId,
  getActiveTasbihCountAndTarget,
  getActiveTasbihPhrase,
  TasbihState,
  tasbihStore,
} from '../utils/tasbihStore';

interface TasbihMiniWidgetProps {
  visible: boolean;
  onOpenFullTasbih: () => void;
  bottomOffsetClass?: string;
}

const FLAT_SWATCH: Record<BeadMaterialId, string> = {
  amber: '#D49A34',
  emerald: '#1F805C',
  oud: '#8B542B',
  pearl: '#4576A8',
};

export const TasbihMiniWidget: React.FC<TasbihMiniWidgetProps> = React.memo(
  ({ visible, onOpenFullTasbih, bottomOffsetClass = 'bottom-20 md:bottom-5' }) => {
    const [state, setState] = useState<TasbihState>(() => tasbihStore.getState());

    useEffect(() => {
      if (!visible) return;
      setState(tasbihStore.getState());
      return tasbihStore.subscribe(setState);
    }, [visible]);

    if (!visible) return null;

    const accentHex = FLAT_SWATCH[state.beadMaterial] ?? FLAT_SWATCH.amber;
    const phrase = getActiveTasbihPhrase(state);
    const { count, target } = getActiveTasbihCountAndTarget(state);
    const ringTotal = target === 34 ? 34 : 33;
    const ringFilled =
      count === 0 ? 0 : target > 0 && target <= 34 ? Math.min(ringTotal, count) : ((count - 1) % ringTotal) + 1;
    const circumference = 2 * Math.PI * 16;
    const dashOffset = circumference * (1 - ringFilled / ringTotal);

    return (
      <div
        role="region"
        aria-label="ويدجت المسبحة السريع"
        className={`fixed right-3 sm:right-5 ${bottomOffsetClass} z-30 flex items-center gap-2 rounded-2xl bg-[#FAF7F0] dark:bg-[#161B26] border border-[#DFD5C2] dark:border-[#2A3142] shadow-[0_8px_24px_rgba(24,20,12,0.14)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] px-2.5 py-2 text-[#1A1814] dark:text-[#F5F6FA] max-w-[calc(100vw-24px)]`}
      >
        {/* Flat 2D Circular Mini Ring Button */}
        <button
          type="button"
          onClick={() => tasbihStore.tap()}
          aria-label={`تسبيح: ${phrase} (${count})`}
          className="relative flex items-center gap-2.5 min-h-[44px] pl-1 text-start active:scale-[0.97] transition-transform"
        >
          <span className="relative w-10 h-10 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 40 40" className="w-10 h-10 -rotate-90 block" aria-hidden="true">
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                className="stroke-[#E0D4BE] dark:stroke-[#2A3142]"
                strokeWidth="3"
              />
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke={accentHex}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-display text-xs font-bold tabular-nums text-[#1A1814] dark:text-[#F5F6FA]">
              {count}
            </span>
          </span>

          <div className="flex flex-col min-w-0 max-w-[140px]">
            <span className="font-title text-xs font-bold truncate leading-tight">
              {phrase}
            </span>
            <span className="text-[11px] text-[#805600] dark:text-[#FFD9A3] font-semibold tabular-nums">
              {target > 0 ? `${count} / ${target}` : `اليوم ${state.totalToday}`}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1 border-r border-[#E3D9C8] dark:border-[#2A3142] pr-1.5">
          <button
            type="button"
            onClick={() => tasbihStore.resetCurrent()}
            aria-label="تصفير العداد"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#6B5D4D] dark:text-[#9AA0B0] hover:bg-[#EFE8DA] dark:hover:bg-[#222938] active:scale-95 transition-transform"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenFullTasbih}
            aria-label="فتح المسبحة الكاملة"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#805600] dark:text-[#F4B858] hover:bg-[#EFE8DA] dark:hover:bg-[#222938] active:scale-95 transition-transform"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }
);

TasbihMiniWidget.displayName = 'TasbihMiniWidget';
