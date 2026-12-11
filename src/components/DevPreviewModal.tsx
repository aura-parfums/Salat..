import React from 'react';
import { Bell, Layers, RotateCcw, Volume2, X } from 'lucide-react';
import { PrayerEntry } from '../utils/prayerService';

interface DevPreviewModalProps {
  isOpen: boolean;
  prayers: PrayerEntry[];
  onTriggerAdhanFlow: (prayer: PrayerEntry) => void;
  onTriggerReminderDirect: (prayer: PrayerEntry) => void;
  onTriggerOverlapFlow: () => void;
  onResetTodayCompleted: () => void;
  onClose: () => void;
}

export const DevPreviewModal: React.FC<DevPreviewModalProps> = ({
  isOpen,
  prayers,
  onTriggerAdhanFlow,
  onTriggerReminderDirect,
  onTriggerOverlapFlow,
  onResetTodayCompleted,
  onClose,
}) => {
  if (!isOpen) return null;

  const obligatory = prayers.filter((p) => p.isObligatory);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="أدوات تجربة النظام"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#191C23] border-t sm:border border-[#2A2E37] p-5 text-[#F5F6FA] flex flex-col gap-4 max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <h2 className="font-title text-base font-bold text-[#F5F6FA]">
              وضع التجربة السري (للمطور فقط)
            </h2>
            <span className="text-xs text-[#A9ABB4]">
              لا يظهر هذا القسم للمستخدم العادي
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

        <div className="overflow-y-auto flex flex-col gap-3">
          <p className="text-xs text-[#A9ABB4]">
            اختر صلاة لتجربة شاشة الأذان (مع الصوت والذبذبات) ثم الانتقال التلقائي لقفل التذكير:
          </p>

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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2 min-h-[38px] text-xs font-semibold hover:opacity-90"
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
                    <span>التذكير</span>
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
            <span>تجربة تداخل صلاتين (المغرب معلقة + دخول العشاء)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onResetTodayCompleted();
              onClose();
            }}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#10131A] text-[#A9ABB4] border border-[#2A2E37] px-4 py-3 min-h-[44px] text-xs font-medium hover:text-[#F5F6FA] transition-colors"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>تصفير سجل صلوات اليوم (0/5)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
