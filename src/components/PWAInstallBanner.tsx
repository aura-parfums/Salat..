import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { MinaretBellIcon } from './SalatIcons';
import {
  getNotificationPermission,
  NotificationPermissionState,
  requestNotificationPermission,
  showAdhanNotification,
} from '../utils/notificationService';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = React.memo(() => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 rounded-full bg-[#191C23]/[0.98] border border-[#F4B858]/40 px-3.5 py-1.5 text-xs font-medium text-[#FFD9A3] shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F4B858] shrink-0" aria-hidden="true" />
      <span>وضع بدون إنترنت · البيانات المحفوظة مفعّلة</span>
    </div>
  );
});

interface PWAAndAlertsCardProps {
  cityNameAr: string;
}

export const PWAAndAlertsCard: React.FC<PWAAndAlertsCardProps> = React.memo(({ cityNameAr }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [perm, setPerm] = useState<NotificationPermissionState>(getNotificationPermission);
  const [testSent, setTestSent] = useState(false);

  const handleEnableNotifications = async () => {
    const next = await requestNotificationPermission();
    setPerm(next);
    if (next === 'granted') {
      await showAdhanNotification({
        prayerId: 'maghrib',
        prayerNameAr: 'المغرب',
        cityNameAr,
        time24h: 'مثال تنبيه',
      });
      setTestSent(true);
      window.setTimeout(() => setTestSent(false), 3000);
    }
  };

  const handleTestNotification = async () => {
    await showAdhanNotification({
      prayerId: 'dhuhr',
      prayerNameAr: 'الظهر',
      cityNameAr,
      time24h: 'تنبيه تجريبي',
    });
    setTestSent(true);
    window.setTimeout(() => setTestSent(false), 3000);
  };

  const isAndroidNative =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { SalatNative?: unknown }).SalatNative);

  if (isAndroidNative) {
    return null;
  }

  const showInstallControl = !isInstalled && (isInstallable || isIOS);
  const needsNotificationAction = perm === 'default' || perm === 'denied';

  if (!showInstallControl && !needsNotificationAction) {
    return null;
  }

  return (
    <>
      <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
              إشعارات الأذان والتطبيق بدون إنترنت
            </span>
            <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
              {perm === 'granted'
                ? 'إشعارات الأذان مفعّلة عند وجود التطبيق في الخلفية'
                : perm === 'denied'
                ? 'تم حظر الإشعارات من إعدادات المتصفح'
                : 'فعّل الإشعارات ليصلك تنبيه الأذان تلقائياً'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {perm === 'granted' ? (
              <button
                type="button"
                onClick={handleTestNotification}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ECEDF8] dark:bg-[#1D2027] border border-[#D4C4B1] dark:border-[#2A2E37] px-3 py-2 min-h-[40px] text-xs font-semibold text-[#805600] dark:text-[#FFD9A3] hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <MinaretBellIcon className="w-4 h-4" aria-hidden="true" />
                <span>{testSent ? 'تم إرسال الإشعار' : 'تجربة الإشعار'}</span>
              </button>
            ) : perm === 'default' ? (
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3.5 py-2 min-h-[40px] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <MinaretBellIcon className="w-4 h-4" aria-hidden="true" />
                <span>تفعيل الإشعارات</span>
              </button>
            ) : null}

            {showInstallControl && (
              <button
                type="button"
                onClick={() => {
                  if (isInstallable) {
                    void install();
                  } else if (isIOS) {
                    setShowIOSGuide(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D3038] dark:bg-[#F2ECE4] text-[#EFF0FA] dark:text-[#141619] px-3.5 py-2 min-h-[40px] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>تثبيت التطبيق</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {showIOSGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تثبيت التطبيق على آيفون"
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/72 p-4 animate-backdrop-enter"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-[#F9F9FF] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 flex flex-col gap-4 text-start shadow-2xl animate-sheet-enter"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  تثبيت التطبيق على آيفون وآيباد
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#504537] dark:text-[#A9ABB4] hover:bg-[#ECEDF8] dark:hover:bg-[#272A32]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="text-sm text-[#504537] dark:text-[#A9ABB4] flex flex-col gap-2.5 leading-relaxed">
                <li className="flex items-center gap-2">
                  <span className="font-bold text-[#805600] dark:text-[#F4B858]">1.</span>
                  <span>اضغط على زر المشاركة</span>
                  <Share className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                  <span>في شريط متصفح Safari.</span>
                </li>
                <li>
                  <span className="font-bold text-[#805600] dark:text-[#F4B858]">2.</span> مرّر للأسفل واختر{' '}
                  <strong className="text-[#191C23] dark:text-[#F5F6FA]">إضافة إلى الشاشة الرئيسية</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-[#F4B858] text-[#281800] py-2.5 min-h-[44px] text-sm font-semibold"
              >
                فهمت
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
});
