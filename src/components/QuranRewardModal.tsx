import React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Award, BookOpen, Check, RotateCcw } from 'lucide-react';
import { QuranRewardState } from '../data/quranRewards';

interface QuranRewardModalProps {
  reward: QuranRewardState | null;
  onStartNewKhatmah?: () => void;
  onClose: () => void;
}

export const QuranRewardModal: React.FC<QuranRewardModalProps> = ({
  reward,
  onStartNewKhatmah,
  onClose,
}) => {
  if (!reward || typeof document === 'undefined') return null;

  const isKhatmah = reward.type === 'khatmah';
  const isSpecial = reward.type === 'special';

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-5"
      role="dialog"
      aria-modal="true"
      aria-label={reward.title}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-[#F9F9FF] dark:bg-[#141821] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 sm:p-7 flex flex-col items-center text-center gap-4 shadow-2xl animate-reward-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm sanctuary radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 inset-x-0 h-48 bg-[radial-gradient(circle_at_50%_40%,rgba(244,184,88,0.24),transparent_72%)] animate-soft-breathe"
        />

        {/* Geometric Seal Emblem */}
        <motion.div
          initial={{ opacity: 0, scale: 0.72, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 24, delay: 0.05 }}
          className="relative z-10 flex items-center justify-center pt-1"
        >
          {isKhatmah ? (
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg
                viewBox="0 0 120 120"
                className="w-24 h-24 text-[#805600] dark:text-[#F4B858] animate-seal-spin-slow"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                  strokeOpacity="0.45"
                />
                <rect
                  x="27"
                  y="27"
                  width="66"
                  height="66"
                  rx="6"
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="currentColor"
                  fillOpacity="0.12"
                />
                <rect
                  x="27"
                  y="27"
                  width="66"
                  height="66"
                  rx="6"
                  transform="rotate(45 60 60)"
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="currentColor"
                  fillOpacity="0.12"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="22"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  fill="currentColor"
                  fillOpacity="0.16"
                />
              </svg>
              <Award
                className="w-8 h-8 text-[#805600] dark:text-[#FFD9A3] absolute"
                aria-hidden="true"
              />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#F4B858]/16 border border-[#F4B858]/55 flex items-center justify-center text-[#805600] dark:text-[#F4B858]">
              {isSpecial ? (
                <BookOpen className="w-7 h-7" aria-hidden="true" />
              ) : (
                <Check className="w-8 h-8 stroke-[2.5] animate-check-pop" aria-hidden="true" />
              )}
            </div>
          )}
        </motion.div>

        {/* Title & Subtitle */}
        <div className="relative z-10 flex flex-col gap-1.5 w-full">
          <span className="text-xs font-semibold text-[#805600] dark:text-[#F4B858]">
            {isKhatmah
              ? 'ختم القرآن الكريم'
              : isSpecial
              ? 'موضع مبارك من القرآن الكريم'
              : 'أجر التلاوة والحفظ'}
          </span>
          <h2 className="font-headline text-xl sm:text-2xl font-bold text-[#191C23] dark:text-[#F5F6FA] text-balance">
            {reward.title}
          </h2>
          <p className="font-body text-sm leading-relaxed text-[#504537] dark:text-[#A9ABB4]">
            {reward.subtitle}
          </p>
        </div>

        {/* Authentic Hadith Virtue Card */}
        <div className="relative z-10 w-full rounded-2xl bg-[#ECEDF8]/80 dark:bg-[#191C23] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-4 py-3.5 flex flex-col gap-1.5">
          <p className="font-body text-[14px] leading-relaxed font-medium text-[#191C23] dark:text-[#F5F6FA]">
            {reward.quote}
          </p>
          <span className="text-xs text-[#805600] dark:text-[#F4B858]">{reward.source}</span>
        </div>

        {/* Authentic Khatmah Dua Card (shown on Full Quran completion) */}
        {isKhatmah && reward.dua && (
          <div className="relative z-10 w-full rounded-2xl bg-[#F4B858]/10 border border-[#F4B858]/40 px-4 py-3.5 flex flex-col gap-1">
            <span className="text-xs font-bold text-[#805600] dark:text-[#FFD9A3]">
              دعاء ختم القرآن
            </span>
            <p className="font-[var(--font-quran)] text-base leading-[30px] text-[#191C23] dark:text-[#F5F6FA]">
              {reward.dua}
            </p>
          </div>
        )}

        {/* Quran Progress Summary Strip */}
        <div className="relative z-10 w-full rounded-2xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3 py-3 grid grid-cols-3 divide-x divide-x-reverse divide-[#D4C4B1]/60 dark:divide-[#2A2E37]">
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
              {reward.completedSurahsCount} / 114
            </span>
            <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">سورة مكتملة</span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-display text-lg font-bold text-[#191C23] dark:text-[#F5F6FA] tabular-nums">
              {reward.readPagesCount} / 604
            </span>
            <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">صفحة مقروءة</span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-display text-lg font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
              {reward.khatmahCount}
            </span>
            <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">الختمات</span>
          </div>
        </div>

        {/* Actions */}
        <div className="relative z-10 w-full flex flex-col gap-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full inline-flex items-center justify-center rounded-2xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-6 py-3.5 min-h-[48px] text-sm font-semibold shadow-sm transition-opacity hover:opacity-95 active:scale-[0.99]"
          >
            <span>الحمد لله</span>
          </button>

          {isKhatmah && onStartNewKhatmah && (
            <button
              type="button"
              onClick={() => {
                onStartNewKhatmah();
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#ECEDF8] dark:bg-[#191C23] border border-[#D4C4B1]/80 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA] px-5 py-3 min-h-[44px] text-xs font-semibold hover:opacity-90"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>بدء ختمة جديدة من الصفحة 1</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
