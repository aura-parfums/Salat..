import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  BookOpen,
  CalendarPlus,
  CheckCheck,
  Clock,
  Layers,
  Lock,
  LogOut,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import { PrayerEntry } from '../utils/prayerService';
import { authenticateAdminSession } from '../utils/adminAuth';

interface DevPreviewModalProps {
  isOpen: boolean;
  authToken: string | null;
  onAuthTokenChange: (token: string | null) => void;
  prayers: PrayerEntry[];
  simulatedNow: Date;
  simOffsetMs: number;
  hijriDateAr: string;
  gregorianDateAr: string;
  timeZone: string;
  onJumpDays: (days: number) => void;
  onJumpBeforeMidnight: () => void;
  onResetSimTime: () => void;
  onJumpBeforePrayer: (prayer: PrayerEntry) => void;
  onTriggerAdhanFlow: (prayer: PrayerEntry) => void;
  onTriggerReminderDirect: (prayer: PrayerEntry) => void;
  onTriggerOverlapFlow: () => void;
  onTriggerRepeatReminderTest: () => void;
  onTriggerTestNotification: () => void;
  onCompleteAllTodayPrayers: () => void;
  onResetTodayCompleted: () => void;
  onPreviewSurahReward: () => void;
  onPreviewKhatmahReward: () => void;
  onReplaySplash: () => void;
  onReplayOnboarding?: () => void;
  onClose: () => void;
}

export const DevPreviewModal: React.FC<DevPreviewModalProps> = ({
  isOpen,
  authToken,
  onAuthTokenChange,
  prayers,
  simulatedNow,
  simOffsetMs,
  hijriDateAr,
  gregorianDateAr,
  timeZone,
  onJumpDays,
  onJumpBeforeMidnight,
  onResetSimTime,
  onJumpBeforePrayer,
  onTriggerAdhanFlow,
  onTriggerReminderDirect,
  onTriggerOverlapFlow,
  onTriggerRepeatReminderTest,
  onTriggerTestNotification,
  onCompleteAllTodayPrayers,
  onResetTodayCompleted,
  onPreviewSurahReward,
  onPreviewKhatmahReward,
  onReplaySplash,
  onReplayOnboarding,
  onClose,
}) => {
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  if (!isOpen) return null;

  const obligatory = prayers.filter((p) => p.isObligatory);
  const formattedClock = (() => {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone,
      }).format(simulatedNow);
    } catch {
      return simulatedNow.toLocaleTimeString('en-GB', { hour12: false });
    }
  })();

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passwordInput.trim()) {
      setAuthError('يرجى إدخال كلمة المرور');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await authenticateAdminSession(passwordInput);
      if (!res.ok || !res.token) {
        setAuthError(res.error || 'كلمة المرور غير صحيحة');
        return;
      }
      onAuthTokenChange(res.token);
      setPasswordInput('');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 animate-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="مختبر الاختبار الخاص بالمالك"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#191C23] border-t sm:border border-[#2A2E37] p-5 text-[#F5F6FA] flex flex-col gap-4 max-h-[90dvh] animate-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <h2 className="font-title text-base font-bold text-[#F5F6FA] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
              <span>مختبر الاختبار المحمي</span>
            </h2>
            <span className="text-xs text-[#A9ABB4] truncate">
              {authToken
                ? 'تجربة جميع الصلوات وتجدد الأيام لحظياً داخل AI Studio'
                : 'خاص بمالك التطبيق فقط — أدخل كلمة المرور للمتابعة'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {authToken && (
              <button
                type="button"
                onClick={() => onAuthTokenChange(null)}
                title="قفل المختبر"
                aria-label="قفل المختبر"
                className="inline-flex items-center justify-center rounded-full min-w-[40px] min-h-[40px] text-[#A9ABB4] hover:bg-[#272A31] transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="inline-flex items-center justify-center rounded-full min-w-[44px] min-h-[44px] text-[#A9ABB4] hover:bg-[#272A31] transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {!authToken ? (
          <form onSubmit={(e) => void handleUnlockSubmit(e)} className="flex flex-col gap-3.5 py-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[#CBD0DC]">كلمة مرور المالك</label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                autoFocus
                autoComplete="current-password"
                className="w-full rounded-xl bg-[#10131A] border border-[#2A2E37] px-3.5 py-2.5 min-h-[46px] text-sm text-[#F5F6FA] focus:outline-none focus:border-[#F4B858]"
              />
            </div>

            {authError && <p className="text-xs font-medium text-rose-400">{authError}</p>}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full rounded-2xl bg-[#F4B858] text-[#281800] py-3 min-h-[48px] text-sm font-bold disabled:opacity-60"
            >
              {authBusy ? 'جارٍ التحقق...' : 'فتح المختبر ومحاكاة الوقت'}
            </button>
          </form>
        ) : (
          <div className="overflow-y-auto flex flex-col gap-5 pe-0.5">
            {/* 1. Virtual Time & Day Renewal Simulator */}
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#F4B858] flex items-center gap-1.5">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                  <span>1. محاكي الأيام والتجدد التلقائي</span>
                </h3>
                {simOffsetMs !== 0 && (
                  <span className="rounded-md bg-[#F4B858]/18 text-[#FFD9A3] px-2 py-0.5 text-[10px] font-bold">
                    محاكاة نشطة
                  </span>
                )}
              </div>

              <div className="rounded-2xl bg-[#10131A] border border-[#2A2E37] p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-[#A9ABB4]">
                      {gregorianDateAr} · {hijriDateAr}
                    </span>
                    <span
                      dir="ltr"
                      className="font-display text-xl font-bold text-[#F5F6FA] tabular-nums"
                    >
                      {formattedClock}
                    </span>
                  </div>

                  {simOffsetMs !== 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onResetSimTime();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#272A31] border border-[#F4B858]/40 text-[#FFD9A3] px-3 py-2 min-h-[38px] text-xs font-bold hover:bg-[#2F333C]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>الوقت الحقيقي</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onJumpDays(-1);
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1 rounded-xl bg-[#272A31] border border-[#2A2E37] text-[#F5F6FA] px-2 py-2.5 min-h-[42px] text-xs font-semibold hover:border-[#F4B858]/50"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[#A9ABB4]" aria-hidden="true" />
                    <span>-1 يوم</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onJumpDays(1);
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1 rounded-xl bg-[#272A31] border border-[#2A2E37] text-[#F5F6FA] px-2 py-2.5 min-h-[42px] text-xs font-semibold hover:border-[#F4B858]/50"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[#F4B858]" aria-hidden="true" />
                    <span>+1 يوم</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onJumpBeforeMidnight();
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1 rounded-xl bg-[#F4B858] text-[#281800] px-2 py-2.5 min-h-[42px] text-xs font-bold hover:opacity-90"
                  >
                    <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>قبل التجدد 5ث</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#2A2E37]">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCompleteAllTodayPrayers();
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#191C23] border border-[#F4B858]/40 text-[#FFD9A3] px-3 py-2 min-h-[40px] text-xs font-semibold hover:bg-[#1E222C]"
                  >
                    <CheckCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>إتمام اليوم (5/5)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onResetTodayCompleted();
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#191C23] border border-[#2A2E37] text-[#A9ABB4] px-3 py-2 min-h-[40px] text-xs font-medium hover:text-[#F5F6FA]"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>تصفير اليوم (0/5)</span>
                  </button>
                </div>
              </div>
            </section>

            {/* 2. Per-Prayer Time Simulator + Instant Adhan & Lock */}
            <section className="flex flex-col gap-2">
              <h3 className="text-xs font-bold text-[#F4B858]">
                2. تجربة كل صلاة (قبل الأذان بـ ٤ ثوانٍ أو فوراً)
              </h3>
              <div className="flex flex-col divide-y divide-[#2A2E37] rounded-2xl bg-[#10131A] border border-[#2A2E37] overflow-hidden">
                {obligatory.map((prayer) => (
                  <div
                    key={prayer.id}
                    className="flex flex-wrap items-center justify-between px-3.5 py-2.5 gap-2"
                  >
                    <div className="flex flex-col">
                      <span className="font-title text-sm font-semibold text-[#F5F6FA]">
                        صلاة {prayer.nameAr}
                      </span>
                      <span className="text-xs text-[#A9ABB4] tabular-nums">
                        {prayer.formatted24h}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onJumpBeforePrayer(prayer);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#272A31] border border-[#F4B858]/40 text-[#FFD9A3] px-2.5 py-2 min-h-[38px] text-[11px] font-bold hover:bg-[#2F333C]"
                      >
                        <Timer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>قبلها بـ 4ث</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onTriggerAdhanFlow(prayer);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#F4B858] text-[#281800] px-2.5 py-2 min-h-[38px] text-[11px] font-bold hover:opacity-90"
                      >
                        <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>أذان + قفل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onTriggerReminderDirect(prayer);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#272A31] text-[#F5F6FA] px-2.5 py-2 min-h-[38px] text-[11px] font-medium hover:bg-[#2A2E37]"
                      >
                        <Bell className="w-3.5 h-3.5 text-[#FFD9A3] shrink-0" aria-hidden="true" />
                        <span>القفل</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTriggerOverlapFlow();
                }}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#272A31] text-[#FFD9A3] border border-[#2A2E37] px-4 py-3 min-h-[44px] text-xs font-semibold hover:bg-[#2A2E37] transition-colors"
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
                <span>تجربة تداخل صلاتين (المغرب + دخول العشاء)</span>
              </button>
            </section>

            {/* 3. Repeat Reminder, Notifications, Rewards & Screens */}
            <section className="flex flex-col gap-2">
              <h3 className="text-xs font-bold text-[#F4B858]">
                3. التذكير المتكرر والمكافآت والشاشات
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onTriggerRepeatReminderTest();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#272A31] border border-[#F4B858]/35 text-[#FFD9A3] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:bg-[#2F333C]"
                >
                  <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>التذكير المتكرر</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onTriggerTestNotification();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#272A31] border border-[#2A2E37] text-[#F5F6FA] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:bg-[#2F333C]"
                >
                  <Bell className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                  <span>إشعار أذان تجريبي</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPreviewSurahReward();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#272A31] border border-[#2A2E37] text-[#F5F6FA] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:bg-[#2F333C]"
                >
                  <BookOpen className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                  <span>مكافأة سورة الكهف</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPreviewKhatmahReward();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#272A31] border border-[#F4B858]/45 text-[#FFD9A3] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:bg-[#2F333C]"
                >
                  <Sparkles className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                  <span>مكافأة ختم القرآن</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReplaySplash();
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#10131A] border border-[#2A2E37] text-[#F5F6FA] px-4 py-2.5 min-h-[44px] text-xs font-semibold hover:border-[#F4B858]/50 transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                <span>معاينة شاشة البداية (Splash)</span>
              </button>

              {onReplayOnboarding && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReplayOnboarding();
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#10131A] border border-[#2A2E37] text-[#F5F6FA] px-4 py-2.5 min-h-[44px] text-xs font-semibold hover:border-[#F4B858]/50 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                  <span>معاينة شاشات الترحيب وتفعيل الأذونات</span>
                </button>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
