import React, { useEffect, useState } from 'react';
import { Clock, Lock } from 'lucide-react';
import { getMosqueImageForPrayer, PrayerId } from '../utils/prayerService';

export interface PendingPrayerLock {
  key: string; // e.g. "2026-12-10-maghrib"
  dateKey: string;
  prayerId: PrayerId;
  prayerNameAr: string;
  time24h: string;
  triggeredAt: number;
}

interface ReminderScreenProps {
  pendingQueue: PendingPrayerLock[];
  todayDateKey: string;
  onConfirmCurrentPrayer: (lockItem: PendingPrayerLock) => void;
}

export const ReminderScreen: React.FC<ReminderScreenProps> = ({
  pendingQueue,
  todayDateKey,
  onConfirmCurrentPrayer,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const currentLock = pendingQueue[0];
  const mosqueImage = currentLock
    ? getMosqueImageForPrayer(currentLock.prayerId)
    : getMosqueImageForPrayer('maghrib');

  useEffect(() => {
    setImgFailed(false);
  }, [mosqueImage.src]);

  if (!currentLock) return null;

  const hasOverlap = pendingQueue.length > 1;
  const remainingAfterCurrent = pendingQueue.slice(1);
  const isFromPreviousDay = currentLock.dateKey !== todayDateKey;

  return (
    <div
      className="fixed inset-0 z-50 w-full bg-[#10131A] text-[#F5F6FA] flex flex-col justify-between overflow-y-auto select-none"
      role="alertdialog"
      aria-modal="true"
      aria-label={`تذكير قفل الصلاة — صلاة ${currentLock.prayerNameAr}`}
    >
      {/* Top Mosque Photo Header matching the active prayer's time of day */}
      <header className="relative w-full h-64 sm:h-72 overflow-hidden shrink-0">
        {!imgFailed ? (
          <img
            src={mosqueImage.src}
            alt={mosqueImage.alt}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center transition-opacity duration-300"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#10131A]/20 via-transparent to-[#10131A]" />
      </header>

      {/* Reminder Message & Overlap Queue */}
      <main className="flex-1 flex flex-col items-center justify-start text-center px-5 pt-4 gap-3.5 relative z-10 max-w-md mx-auto w-full">
        <h1 className="font-headline text-[28px] leading-[36px] font-bold text-[#F5F6FA] text-balance">
          حان وقت الصلاة
        </h1>

        <p className="font-body text-[15px] leading-[24px] text-[#A9ABB4] max-w-64">
          الصلاة صلة بينك وبين الله، فلا تجعل الدنيا تشغلك عنها
        </p>

        {/* Active Prayer Status Badge */}
        <div
          role="status"
          className="inline-flex items-center gap-2 rounded-full bg-[#191C23] border border-[#F4B858]/30 px-4 py-1.5 text-[#F5F6FA] mt-1"
        >
          <span className="text-xs font-medium">
            صلاة {currentLock.prayerNameAr}
            {isFromPreviousDay ? ' (الأمس)' : ''}
          </span>
          <span className="text-[#A9ABB4]" aria-hidden="true">
            |
          </span>
          <span className="text-xs font-medium tabular-nums text-[#FFD9A3]">
            {currentLock.time24h}
          </span>
        </div>

        {/* Clear Pending Prayers List when more than one prayer awaits confirmation */}
        {hasOverlap ? (
          <div className="w-full mt-2 rounded-2xl bg-[#191C23] border border-[#2A2E37] p-3.5 flex flex-col gap-2.5 text-start">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#FFD9A3]">
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>صلوات بانتظار أدائها</span>
              </span>
              <span className="text-[#A9ABB4] tabular-nums">
                1 من {pendingQueue.length}
              </span>
            </div>

            <div className="flex flex-col divide-y divide-[#2A2E37]/70">
              {/* Active prayer being confirmed right now */}
              <div className="flex items-center justify-between py-2 text-xs">
                <span className="font-semibold text-[#F4B858]">
                  أدِّ أولاً: صلاة {currentLock.prayerNameAr}
                  {isFromPreviousDay ? ' (الأمس)' : ''}
                </span>
                <span className="text-[#F5F6FA] tabular-nums">
                  {currentLock.time24h}
                </span>
              </div>

              {/* Subsequent waiting prayers */}
              {remainingAfterCurrent.map((queued) => (
                <div
                  key={queued.key}
                  className="flex items-center justify-between py-2 text-xs text-[#A9ABB4]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#A9ABB4]/70" aria-hidden="true" />
                    <span>
                      تليها: صلاة {queued.prayerNameAr}
                      {queued.dateKey !== todayDateKey ? ' (الأمس)' : ''}
                    </span>
                  </span>
                  <span className="tabular-nums">{queued.time24h}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#A9ABB4]">
            <Lock className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden="true" />
            <span>الشاشة مقفلة حتى تؤكد أداء الصلاة</span>
          </div>
        )}
      </main>

      {/* Bottom Accountability Confirmation CTA (No exit or skip allowed) */}
      <footer className="w-full max-w-md mx-auto px-5 pb-8 pt-5 flex flex-col items-center gap-2 relative z-10 shrink-0">
        {hasOverlap && (
          <span className="text-xs text-[#A9ABB4] text-center">
            أكّد صلاة {currentLock.prayerNameAr} أولاً، ثم تنتقل مباشرة لصلاة{' '}
            {remainingAfterCurrent[0].prayerNameAr}
          </span>
        )}
        <button
          type="button"
          onClick={() => onConfirmCurrentPrayer(currentLock)}
          className="w-full inline-flex items-center justify-center rounded-2xl bg-[#F2ECE4] text-[#141619] px-6 py-4 min-h-[52px] text-[15px] font-semibold transition-all duration-150 hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
        >
          <span>أقسم بالله العلي العظيم أني صليت</span>
        </button>
      </footer>
    </div>
  );
};
