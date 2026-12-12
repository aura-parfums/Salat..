import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { PrayerLockIcon } from './SalatIcons';
import { getMosqueImageForPrayer, PrayerId } from '../utils/prayerService';
import { acquireScreenWakeLock, releaseScreenWakeLock } from '../utils/notificationService';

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
  const [backBlockedAlert, setBackBlockedAlert] = useState(false);
  const alertTimerRef = useRef<number | null>(null);

  const currentLock = pendingQueue[0];
  const mosqueImage = currentLock
    ? getMosqueImageForPrayer(currentLock.prayerId)
    : getMosqueImageForPrayer('maghrib');

  useEffect(() => {
    setImgFailed(false);
  }, [mosqueImage.src]);

  // Trap Back Button (popstate), Escape key, and tab close while locked
  useEffect(() => {
    if (!currentLock) return;

    void acquireScreenWakeLock();

    // Push a guard entry into browser history so Back button stays on the lock screen
    try {
      window.history.pushState({ prayerLock: true }, '', window.location.href);
    } catch {
      // Ignore history restriction
    }

    const handlePopState = () => {
      try {
        window.history.pushState({ prayerLock: true }, '', window.location.href);
      } catch {
        // Ignore
      }
      if ('vibrate' in navigator) {
        try {
          navigator.vibrate([120, 60, 120]);
        } catch {
          // Ignore
        }
      }
      setBackBlockedAlert(true);
      if (alertTimerRef.current) {
        window.clearTimeout(alertTimerRef.current);
      }
      alertTimerRef.current = window.setTimeout(() => {
        setBackBlockedAlert(false);
      }, 2800);
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('keydown', handleKeyDown, true);
      if (alertTimerRef.current) {
        window.clearTimeout(alertTimerRef.current);
      }
      void releaseScreenWakeLock();
    };
  }, [currentLock?.key]);

  if (!currentLock) return null;

  const hasOverlap = pendingQueue.length > 1;
  const remainingAfterCurrent = pendingQueue.slice(1);
  const isFromPreviousDay = currentLock.dateKey !== todayDateKey;

  return (
    <div
      className="fixed inset-0 z-[9999] w-full bg-[#10131A] text-[#F5F6FA] flex flex-col justify-between overflow-y-auto select-none overscroll-none"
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
            className="w-full h-full object-cover object-center brightness-[1.06] contrast-[1.05] transition-opacity duration-300"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#10131A] to-transparent" />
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
                <PrayerLockIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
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
            <PrayerLockIcon className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
            <span>الشاشة مقفلة حتى تؤكد أداء الصلاة</span>
          </div>
        )}
      </main>

      {/* Bottom Accountability Confirmation CTA (No exit or skip allowed) */}
      <footer className="w-full max-w-md mx-auto px-5 pb-8 pt-5 flex flex-col items-center gap-2.5 relative z-10 shrink-0">
        {backBlockedAlert && (
          <div
            role="status"
            className="w-full rounded-xl bg-[#F4B858]/16 border border-[#F4B858]/45 px-3.5 py-2 text-xs font-semibold text-[#FFD9A3] text-center"
          >
            لا يمكن الخروج أو الرجوع قبل تأكيد أداء الصلاة
          </div>
        )}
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
