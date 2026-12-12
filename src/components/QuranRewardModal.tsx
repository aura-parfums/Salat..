import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X } from 'lucide-react';
import { QuranRewardState } from '../data/quranRewards';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { ShareCardModal } from './ShareCardModal';
import { BadgeMedallion } from './BadgeEmblems';
import { MushafBookIcon, ShareCardIcon } from './SalatIcons';

interface QuranRewardModalProps {
  reward: QuranRewardState | null;
  onStartNewKhatmah?: () => void;
  onClose: () => void;
}

const FlatQuranSeal: React.FC<{ type: QuranRewardState['type'] }> = ({ type }) => {
  if (type === 'khatmah') {
    return (
      <div className="relative w-24 h-24 flex items-center justify-center">
        <svg
          viewBox="0 0 112 112"
          className="w-24 h-24 text-salat-accent"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="56"
            cy="56"
            r="50"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeDasharray="3 4"
            strokeOpacity="0.38"
          />
          <rect
            x="24"
            y="24"
            width="64"
            height="64"
            rx="7"
            stroke="currentColor"
            strokeWidth="1.75"
            fill="currentColor"
            fillOpacity="0.11"
          />
          <rect
            x="24"
            y="24"
            width="64"
            height="64"
            rx="7"
            transform="rotate(45 56 56)"
            stroke="currentColor"
            strokeWidth="1.75"
            fill="currentColor"
            fillOpacity="0.11"
          />
          <circle
            cx="56"
            cy="56"
            r="22"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="currentColor"
            fillOpacity="0.16"
          />
          {/* Flat open Mushaf vector */}
          <path
            d="M44 49 C48 48 53 49 56 52 C59 49 64 48 68 49 V63 C64 62 59 63 56 66 C53 63 48 62 44 63 Z M56 52 V66"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div className="relative w-16 h-16 flex items-center justify-center">
      <svg
        viewBox="0 0 72 72"
        className={`w-16 h-16 ${
          type === 'special'
            ? 'text-salat-accent'
            : 'text-[#175B36] dark:text-[#3BC493]'
        }`}
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="14"
          y="14"
          width="44"
          height="44"
          rx="10"
          transform="rotate(45 36 36)"
          fill="currentColor"
          fillOpacity="0.10"
          stroke="currentColor"
          strokeOpacity="0.48"
          strokeWidth="1.5"
        />
        <circle
          cx="36"
          cy="36"
          r="21"
          fill="currentColor"
          fillOpacity="0.10"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.2"
        />
      </svg>
      <MushafBookIcon
        className={`w-7 h-7 absolute ${
          type === 'special'
            ? 'text-salat-accent'
            : 'text-[#175B36] dark:text-[#3BC493]'
        }`}
        aria-hidden={true}
      />
    </div>
  );
};

export const QuranRewardModal: React.FC<QuranRewardModalProps> = ({
  reward,
  onStartNewKhatmah,
  onClose,
}) => {
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!reward || shareOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reward, shareOpen, onClose]);

  if (!reward || typeof document === 'undefined') return null;

  const isKhatmah = reward.type === 'khatmah';
  const isSpecial = reward.type === 'special';
  const khatmahPct = Math.min(
    100,
    Math.round(
      Math.max(
        (reward.readPagesCount / 604) * 100,
        (reward.completedSurahsCount / 114) * 100
      )
    )
  );
  const newBadges = reward.newlyUnlockedBadges ?? [];

  const sharePayload = {
    kind: 'achievement' as const,
    titleAr: reward.title,
    mainText: reward.quote.replace(/^«|»$/g, ''),
    attributionAr: `${reward.source} · ${reward.completedSurahsCount}/114 سورة · ${reward.readPagesCount}/604 صفحات`,
  };

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 animate-backdrop-enter"
        role="dialog"
        aria-modal="true"
        aria-label={reward.title}
        onClick={onClose}
      >
        <div
          className="relative w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-salat-surface border-t sm:border border-salat-border p-5 sm:p-6 flex flex-col items-center text-center gap-4 animate-reward-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {isKhatmah && (
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-salat-accent"
            />
          )}

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              uiSounds.playSoftTap();
              onClose();
            }}
            aria-label="إغلاق"
            className="absolute top-3 end-3 w-11 h-11 rounded-full flex items-center justify-center text-salat-muted hover:bg-salat-surface-alt transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* Flat Geometric Emblem */}
          <div className="pt-2">
            <FlatQuranSeal type={reward.type} />
          </div>

          {/* Title & Subtitle */}
          <div className="flex flex-col gap-1.5 w-full">
            <span
              className={`text-xs font-semibold ${
                isKhatmah || isSpecial
                  ? 'text-salat-accent'
                  : 'text-[#175B36] dark:text-[#3BC493]'
              }`}
            >
              {isKhatmah
                ? 'ختم القرآن الكريم'
                : isSpecial
                ? 'موضع مبارك من كتاب الله'
                : 'مكافأة التلاوة وإتمام السورة'}
            </span>
            <h2 className="font-headline text-xl sm:text-2xl font-bold text-salat-text text-balance">
              {reward.title}
            </h2>
            <p className="font-body text-sm leading-relaxed text-salat-muted">
              {reward.subtitle}
            </p>
          </div>

          {/* Newly Unlocked Quran Honor Callout with Bespoke Medallion */}
          {newBadges.length > 0 && (
            <div className="w-full rounded-2xl bg-salat-accent-strong/14 border border-salat-accent/35 px-3.5 py-2.5 flex items-center gap-3 text-start">
              <BadgeMedallion
                emblem={newBadges[0].emblem}
                unlocked={true}
                sizeClass="w-12 h-12"
              />
              <div className="flex-1 min-w-0">
                <span className="block text-[11px] font-bold text-salat-accent">
                  وسام قرآن جديد
                </span>
                <span className="block font-title text-sm font-bold text-salat-text truncate">
                  {newBadges.map((b) => b.titleAr).join(' · ')}
                </span>
              </div>
            </div>
          )}

          {/* Authentic Hadith Virtue Card */}
          <div className="w-full rounded-2xl bg-salat-surface-soft border border-salat-border px-4 py-3.5 flex flex-col gap-1.5">
            <p className="font-body text-[13.5px] leading-[1.85] font-medium text-salat-text">
              {reward.quote}
            </p>
            <span className="text-xs font-medium text-salat-accent">
              {reward.source}
            </span>
          </div>

          {/* Authentic Khatmah Dua Card */}
          {isKhatmah && reward.dua && (
            <div className="w-full rounded-2xl bg-salat-accent/10 border border-salat-accent/30 px-4 py-3.5 flex flex-col gap-1">
              <span className="text-xs font-bold text-salat-accent">
                دعاء ختم القرآن
              </span>
              <p className="font-quran text-base leading-[1.9] text-salat-text">
                {reward.dua}
              </p>
            </div>
          )}

          {/* Quran Progress Summary Strip + Khatmah Completion Bar */}
          <div className="w-full rounded-2xl bg-salat-surface-soft border border-salat-border p-3.5 flex flex-col gap-3">
            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-salat-divider">
              <div className="flex flex-col items-center gap-0.5 px-1">
                <span className="font-display text-lg font-bold text-salat-text tabular-nums">
                  {reward.completedSurahsCount}/114
                </span>
                <span className="text-[11px] text-salat-muted">سورة مكتملة</span>
              </div>
              <div className="flex flex-col items-center gap-0.5 px-1">
                <span className="font-display text-lg font-bold text-[#175B36] dark:text-[#3BC493] tabular-nums">
                  {reward.readPagesCount}/604
                </span>
                <span className="text-[11px] text-salat-muted">صفحة مقروءة</span>
              </div>
              <div className="flex flex-col items-center gap-0.5 px-1">
                <span className="font-display text-lg font-bold text-salat-accent tabular-nums">
                  {reward.khatmahCount}
                </span>
                <span className="text-[11px] text-salat-muted">الختمات</span>
              </div>
            </div>

            <div className="border-t border-salat-divider pt-2.5 flex flex-col gap-1.5 text-start">
              <div className="flex items-center justify-between text-[11px] tabular-nums">
                <span className="font-semibold text-salat-muted">
                  تقدّم الختمة الحالية
                </span>
                <span className="font-bold text-salat-accent">{khatmahPct}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-salat-border overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#175B36] dark:bg-[#3BC493] transition-all duration-300"
                  style={{ width: `${Math.max(4, khatmahPct)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="w-full flex flex-col gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                uiSounds.playSoftTap();
                onClose();
              }}
              className="w-full inline-flex items-center justify-center rounded-2xl bg-salat-accent text-salat-on-accent px-6 py-3.5 min-h-[48px] text-sm font-bold transition-opacity hover:opacity-92 active:scale-[0.98]"
            >
              <span>الحمد لله</span>
            </button>

            <div className={`grid gap-2 ${isKhatmah && onStartNewKhatmah ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  setShareOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-salat-surface-soft border border-salat-border text-salat-text px-4 py-2.5 min-h-[44px] text-xs font-semibold hover:opacity-90 active:scale-[0.98]"
              >
                <ShareCardIcon className="w-4 h-4 text-salat-accent" aria-hidden={true} />
                <span>مشاركة الإنجاز</span>
              </button>

              {isKhatmah && onStartNewKhatmah && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onStartNewKhatmah();
                    onClose();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-salat-surface-soft border border-salat-border text-salat-text px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:opacity-90 active:scale-[0.98]"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#175B36] dark:text-[#3BC493]" aria-hidden="true" />
                  <span>ختمة جديدة</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <ShareCardModal
        isOpen={shareOpen}
        data={sharePayload}
        onClose={() => setShareOpen(false)}
      />
    </>,
    document.body
  );
};
