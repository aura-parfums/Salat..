import React from 'react';
import {
  Award,
  Bell,
  BellRing,
  BookOpen,
  CheckCheck,
  Crown,
  Layers,
  RotateCcw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Volume2,
  X,
} from 'lucide-react';
import { PrayerEntry } from '../utils/prayerService';

interface DevPreviewModalProps {
  isOpen: boolean;
  prayers: PrayerEntry[];
  onTriggerAdhanFlow: (prayer: PrayerEntry) => void;
  onTriggerReminderDirect: (prayer: PrayerEntry) => void;
  onTriggerOverlapFlow: () => void;
  onTriggerRepeatReminderTest: () => void;
  onTriggerTestNotification: () => void;
  onTestHonorGain: () => void;
  onTestHonorShadow: () => void;
  onTestHonorRankUp: () => void;
  onTestHonorCrown: () => void;
  onCompleteAllTodayPrayers: () => void;
  onResetTodayCompleted: () => void;
  onPreviewSurahReward: () => void;
  onPreviewKhatmahReward: () => void;
  onReplaySplash: () => void;
  onClose: () => void;
}

export const DevPreviewModal: React.FC<DevPreviewModalProps> = ({
  isOpen,
  prayers,
  onTriggerAdhanFlow,
  onTriggerReminderDirect,
  onTriggerOverlapFlow,
  onTriggerRepeatReminderTest,
  onTriggerTestNotification,
  onTestHonorGain,
  onTestHonorShadow,
  onTestHonorRankUp,
  onTestHonorCrown,
  onCompleteAllTodayPrayers,
  onResetTodayCompleted,
  onPreviewSurahReward,
  onPreviewKhatmahReward,
  onReplaySplash,
  onClose,
}) => {
  if (!isOpen) return null;

  const obligatory = prayers.filter((p) => p.isObligatory);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="لوحة تجربة المزايا السرية"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#191C23] border-t sm:border border-[#2A2E37] p-5 text-[#F5F6FA] flex flex-col gap-4 max-h-[88dvh] animate-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <h2 className="font-title text-base font-bold text-[#F5F6FA]">
              مختبر التجربة السري
            </h2>
            <span className="text-xs text-[#A9ABB4]">
              جرّب كل المزايا والأوسمة والتنبيهات بضغطة واحدة
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex items-center justify-center rounded-full min-w-[44px] min-h-[44px] text-[#A9ABB4] hover:bg-[#272A31] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto flex flex-col gap-5 pe-0.5">
          {/* 1. Honor Meter & HUD Testers */}
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-bold text-[#F4B858]">
              1. تجربة عداد الشرف والأوسمة (HUD والميزان)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTestHonorGain();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2.5 min-h-[44px] text-xs font-bold hover:opacity-90"
              >
                <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>+1 صلاة ورفع العداد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTestHonorShadow();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#2A1B47] border border-[#8E56FF]/60 text-[#E5D3FF] px-3 py-2.5 min-h-[44px] text-xs font-bold hover:opacity-90"
              >
                <TrendingDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>تنبيه التراجع البنفسجي</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTestHonorRankUp();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#272A31] border border-[#F4B858]/40 text-[#FFD9A3] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:bg-[#2F333C]"
              >
                <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ترقية وسام جديد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTestHonorCrown();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#272A31] border border-[#FFD46B]/60 text-[#FFF0C2] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:bg-[#2F333C]"
              >
                <Crown className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                <span>معاينة التتويج (مرتبة 5)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCompleteAllTodayPrayers();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#10131A] border border-[#F4B858]/45 text-[#FFD9A3] px-3 py-2.5 min-h-[44px] text-xs font-semibold hover:bg-[#1E222C]"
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
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#10131A] border border-[#2A2E37] text-[#A9ABB4] px-3 py-2.5 min-h-[44px] text-xs font-medium hover:text-[#F5F6FA]"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>تصفير سجل اليوم (0/5)</span>
              </button>
            </div>
          </section>

          {/* 2. Repeat Reminder & Rewards & Splash */}
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-bold text-[#F4B858]">
              2. تجربة التذكير المتكرر والمكافآت والشاشات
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
              <span>معاينة شاشة البداية والأيقونة الجديدة (Splash)</span>
            </button>
          </section>

          {/* 3. Adhan Screen & Strict Lock Preview */}
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-bold text-[#F4B858]">
              3. تجربة شاشة الأذان وقفل التركيز
            </h3>
            <div className="flex flex-col divide-y divide-[#2A2E37] rounded-2xl bg-[#10131A] border border-[#2A2E37] overflow-hidden">
              {obligatory.map((prayer) => (
                <div
                  key={prayer.id}
                  className="flex items-center justify-between px-3.5 py-2.5 gap-2"
                >
                  <div className="flex flex-col">
                    <span className="font-title text-sm font-semibold text-[#F5F6FA]">
                      صلاة {prayer.nameAr}
                    </span>
                    <span className="text-xs text-[#A9ABB4] tabular-nums">
                      {prayer.formatted24h}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTriggerAdhanFlow(prayer);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2 min-h-[38px] text-xs font-bold hover:opacity-90"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>أذان + قفل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTriggerReminderDirect(prayer);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#272A31] text-[#F5F6FA] px-3 py-2 min-h-[38px] text-xs font-medium hover:bg-[#2A2E37]"
                    >
                      <Bell className="w-3.5 h-3.5 text-[#FFD9A3]" aria-hidden="true" />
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
        </div>
      </div>
    </div>
  );
};
