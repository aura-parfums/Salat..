import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { HadithItem } from '../data/hadiths';
import { ShareCardModal } from './ShareCardModal';
import { HadithScrollIcon, ShareCardIcon } from './SalatIcons';

interface HadithModalProps {
  isOpen: boolean;
  hadith: HadithItem;
  currentIndex: number;
  totalCount: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export const HadithModal: React.FC<HadithModalProps> = ({
  isOpen,
  hadith,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onClose,
}) => {
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!isOpen || shareOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, shareOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/72 p-0 sm:p-4 animate-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="حديث اليوم"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#F9F9FF] dark:bg-[#191C23] border-t sm:border border-[#D4C4B1] dark:border-[#2A2E37] p-6 pb-safe flex flex-col gap-5 max-h-[85vh] animate-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[#D4C4B1] dark:bg-[#2A2E37] mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#ECEDF8] dark:bg-[#1D2027] border border-[#D4C4B1] dark:border-[#2A2E37] text-[#805600] dark:text-[#F4B858] flex items-center justify-center shrink-0">
              <HadithScrollIcon className="w-[18px] h-[18px]" aria-hidden={true} />
            </span>
            <div className="flex flex-col gap-0.5">
              <h2 className="font-title text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
                حديث اليوم
              </h2>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                {hadith.narrator} · {hadith.source}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              aria-label="مشاركة الحديث كبطاقة"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858]/16 border border-[#F4B858]/40 px-3 py-2 min-h-[40px] text-xs font-bold text-[#805600] dark:text-[#FFD9A3] hover:opacity-85 transition-opacity"
            >
              <ShareCardIcon className="w-4 h-4" aria-hidden={true} />
              <span>مشاركة</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="inline-flex items-center justify-center rounded-full min-w-[44px] min-h-[44px] text-[#504537] dark:text-[#A9ABB4] hover:bg-[#ECEDF8] dark:hover:bg-[#272A32] transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto py-1">
          <p
            key={hadith.id}
            className="font-body text-[15px] leading-[28px] text-[#191C23] dark:text-[#F5F6FA] animate-tab-enter"
          >
            {hadith.fullText}
          </p>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[#D4C4B1]/70 dark:border-[#2A2E37]">
          <button
            type="button"
            onClick={onPrev}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 min-h-[44px] text-xs font-medium text-[#191C23] dark:text-[#F5F6FA] hover:bg-[#ECEDF8] dark:hover:bg-[#272A32] transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
            <span>السابق</span>
          </button>

          <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
            {currentIndex + 1} / {totalCount}
          </span>

          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 min-h-[44px] text-xs font-medium text-[#191C23] dark:text-[#F5F6FA] hover:bg-[#ECEDF8] dark:hover:bg-[#272A32] transition-colors"
          >
            <span>التالي</span>
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ShareCardModal
        isOpen={shareOpen}
        data={{
          kind: 'hadith',
          titleAr: 'حديث اليوم',
          mainText: hadith.fullText,
          attributionAr: `${hadith.narrator} · ${hadith.source}`,
        }}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
};
