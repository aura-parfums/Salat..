import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  KaabaQiblaIcon,
  MihrabPinIcon,
  MinaretBellIcon,
  MushafBookIcon,
  PrayerLockIcon,
  ShieldSanctuaryIcon,
  TasbihBeadsIcon,
} from './SalatIcons';
import { PrayerReminderMode } from '../utils/salatSettings';
import {
  getNotificationPermission,
  requestNotificationPermission,
} from '../utils/notificationService';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';

interface AndroidOnboardingBridge extends Window {
  SalatNative?: {
    hasNotificationAccess?: () => boolean;
    requestNotificationPermission?: () => void;
    hasOverlayAccess?: () => boolean;
    openOverlaySettings?: () => void;
    hasFullScreenIntentAccess?: () => boolean;
    openFullScreenIntentSettings?: () => void;
    hasExactAlarmAccess?: () => boolean;
    openExactAlarmSettings?: () => void;
    hasBatteryOptimizationExemption?: () => boolean;
    openBatteryOptimizationSettings?: () => void;
    setOnboardingCompleted?: (done: boolean) => void;
  };
}

interface OnboardingScreenProps {
  cityNameAr: string;
  reminderMode: PrayerReminderMode;
  onSelectReminderMode: (mode: PrayerReminderMode) => void;
  onOpenCityPicker: () => void;
  onComplete: () => void;
}

const TOTAL_STEPS = 4;

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  cityNameAr,
  reminderMode,
  onSelectReminderMode,
  onOpenCityPicker,
  onComplete,
}) => {
  const [step, setStep] = useState(0);
  const [notifGranted, setNotifGranted] = useState<boolean>(false);
  const [exactAlarmGranted, setExactAlarmGranted] = useState<boolean>(true);
  const [overlayGranted, setOverlayGranted] = useState<boolean>(true);
  const [fullScreenGranted, setFullScreenGranted] = useState<boolean>(true);
  const [batteryGranted, setBatteryGranted] = useState<boolean>(true);

  const isAndroidNative =
    typeof window !== 'undefined' && Boolean((window as AndroidOnboardingBridge).SalatNative);

  const refreshPermissionStates = () => {
    const native = (window as AndroidOnboardingBridge).SalatNative;
    if (native) {
      try {
        if (native.hasNotificationAccess) {
          setNotifGranted(Boolean(native.hasNotificationAccess()));
        } else {
          setNotifGranted(getNotificationPermission() === 'granted');
        }
        if (native.hasExactAlarmAccess) setExactAlarmGranted(Boolean(native.hasExactAlarmAccess()));
        if (native.hasOverlayAccess) setOverlayGranted(Boolean(native.hasOverlayAccess()));
        if (native.hasFullScreenIntentAccess) {
          setFullScreenGranted(Boolean(native.hasFullScreenIntentAccess()));
        }
        if (native.hasBatteryOptimizationExemption) {
          setBatteryGranted(Boolean(native.hasBatteryOptimizationExemption()));
        }
      } catch {
        // Ignore bridge errors
      }
      return;
    }

    setNotifGranted(getNotificationPermission() === 'granted');
  };

  useEffect(() => {
    refreshPermissionStates();
    const onRefresh = () => refreshPermissionStates();
    window.addEventListener('focus', onRefresh);
    document.addEventListener('visibilitychange', onRefresh);
    return () => {
      window.removeEventListener('focus', onRefresh);
      document.removeEventListener('visibilitychange', onRefresh);
    };
  }, []);

  const handleRequestNotifications = async () => {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    const native = (window as AndroidOnboardingBridge).SalatNative;
    if (native?.requestNotificationPermission) {
      native.requestNotificationPermission();
      window.setTimeout(refreshPermissionStates, 450);
      return;
    }
    const status = await requestNotificationPermission();
    setNotifGranted(status === 'granted');
  };

  const handleFinish = () => {
    triggerHaptic('success');
    uiSounds.playPrayerCheckSound();
    try {
      (window as AndroidOnboardingBridge).SalatNative?.setOnboardingCompleted?.(true);
    } catch {
      // Ignore bridge error
    }
    onComplete();
  };

  const handleNext = () => {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
    } else {
      handleFinish();
    }
  };

  const handlePrev = () => {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    setStep((s) => Math.max(0, s - 1));
  };

  const nativePermRows = isAndroidNative
    ? [
        {
          id: 'notif',
          title: 'إذن الإشعارات والأذان',
          desc: 'لتنبيهك بدخول وقت كل صلاة وتلاوات القرآن',
          granted: notifGranted,
          onActivate: () => void handleRequestNotifications(),
        },
        {
          id: 'alarm',
          title: 'المنبهات الدقيقة',
          desc: 'يضمن عمل الأذان في ثانيته حتى مع إطفاء الشاشة',
          granted: exactAlarmGranted,
          onActivate: () => (window as AndroidOnboardingBridge).SalatNative?.openExactAlarmSettings?.(),
        },
        {
          id: 'overlay',
          title: 'الظهور فوق التطبيقات',
          desc: 'لعرض شاشة الأذان والتذكير تلقائياً وقت الصلاة',
          granted: overlayGranted,
          onActivate: () => (window as AndroidOnboardingBridge).SalatNative?.openOverlaySettings?.(),
        },
        {
          id: 'fullscreen',
          title: 'الظهور على شاشة القفل',
          desc: 'يُوقظ شاشة الهاتف المطفأة عند دخول وقت الصلاة',
          granted: fullScreenGranted,
          onActivate: () =>
            (window as AndroidOnboardingBridge).SalatNative?.openFullScreenIntentSettings?.(),
        },
        {
          id: 'battery',
          title: 'استثناء توفير البطارية',
          desc: 'يمنع النظام من إيقاف المنبهات في الخلفية ليلاً',
          granted: batteryGranted,
          onActivate: () =>
            (window as AndroidOnboardingBridge).SalatNative?.openBatteryOptimizationSettings?.(),
        },
      ]
    : [
        {
          id: 'notif-web',
          title: 'إشعارات مواقيت الصلاة',
          desc: 'لتنبيهك عند دخول وقت الصلاة والتكرار حتى تأكيدها',
          granted: notifGranted,
          onActivate: () => void handleRequestNotifications(),
        },
      ];

  const allGranted = nativePermRows.every((p) => p.granted);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="جولة التعريف بتطبيق صلاتك"
      className="fixed inset-0 z-[90] bg-salat-bg text-salat-text flex flex-col justify-between overflow-y-auto"
    >
      {/* Top Bar: Step Counter & Skip */}
      <header className="w-full max-w-lg mx-auto px-5 pt-6 pb-2 flex items-center justify-between gap-3">
        <span className="text-xs font-bold text-salat-muted tabular-nums">
          {step + 1} من {TOTAL_STEPS}
        </span>

        <div className="flex items-center gap-1.5" aria-hidden="true">
          {Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all duration-200 ${
                idx === step
                  ? 'w-7 bg-salat-accent'
                  : idx < step
                  ? 'w-2.5 bg-salat-accent/50'
                  : 'w-2.5 bg-salat-border'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={handleFinish}
          className="min-h-[40px] px-2 text-xs font-semibold text-salat-muted hover:text-salat-text"
        >
          تخطي
        </button>
      </header>

      {/* Main Slide Content */}
      <main className="w-full max-w-lg mx-auto flex-1 px-5 py-4 flex flex-col justify-center">
        {step === 0 && (
          <section className="flex flex-col items-center text-center gap-5 animate-tab-enter">
            <div className="w-20 h-20 rounded-3xl bg-salat-accent/15 border border-salat-accent/35 flex items-center justify-center text-salat-accent">
              <KaabaQiblaIcon className="w-10 h-10" aria-hidden={true} />
            </div>

            <div className="flex flex-col gap-2">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold text-salat-text">
                أهلاً بك في تطبيق صلاتك
              </h1>
              <p className="text-sm text-salat-muted leading-relaxed max-w-sm mx-auto">
                رفيقك اليومي الهادئ للمحافظة على الصلوات الخمس في وقتها، مع المصحف والأذكار والمسبحة — بدون إعلانات.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onOpenCityPicker();
              }}
              className="w-full rounded-2xl bg-salat-surface border border-salat-border px-4 py-3.5 min-h-[54px] flex items-center justify-between gap-3 hover:border-salat-accent transition-colors"
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold text-salat-text">
                <MihrabPinIcon className="w-5 h-5 text-salat-accent shrink-0" aria-hidden={true} />
                <span>مدينتك لحساب المواقيت</span>
              </span>
              <span className="text-xs font-bold text-salat-accent">{cityNameAr} · تغيير</span>
            </button>
          </section>
        )}

        {step === 1 && (
          <section className="flex flex-col gap-5 animate-tab-enter">
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-16 h-16 rounded-3xl bg-salat-accent/15 border border-salat-accent/35 flex items-center justify-center text-salat-accent">
                <MinaretBellIcon className="w-8 h-8" aria-hidden={true} />
              </div>
              <h2 className="font-display text-2xl font-bold text-salat-text">
                لا تفوّت صلاتك أبداً
              </h2>
              <p className="text-sm text-salat-muted leading-relaxed">
                اختر الطريقة التي تناسبك للتذكير عند دخول وقت الصلاة:
              </p>
            </div>

            <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
              {(
                [
                  {
                    id: 'strict_lock' as PrayerReminderMode,
                    title: 'قفل التركيز أثناء الصلاة',
                    desc: 'تظهر شاشة التذكير فوق الهاتف حتى تصلي وتضغط تأكيد، ولو دخل وقت الصلاة التالية تظل الفائتة والحالية أمامك.',
                    icon: PrayerLockIcon,
                  },
                  {
                    id: 'repeat_reminder' as PrayerReminderMode,
                    title: 'التذكير المتكرر بالإشعارات',
                    desc: 'يبقى الهاتف مفتوحاً ويذكّرك تلقائياً كل بضع دقائق حتى تؤكد أنك صليت.',
                    icon: Bell,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = reminderMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      uiSounds.playSoftTap();
                      onSelectReminderMode(opt.id);
                    }}
                    className={`w-full text-start p-4 min-h-[64px] flex items-start gap-3 transition-colors ${
                      active ? 'bg-salat-accent/10' : 'hover:bg-salat-surface-soft'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-salat-accent border-transparent text-salat-on-accent'
                          : 'border-salat-border'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-title text-sm font-bold text-salat-text flex items-center gap-1.5">
                        <Icon className="w-4 h-4 text-salat-accent shrink-0" aria-hidden={true} />
                        <span>{opt.title}</span>
                      </span>
                      <span className="text-xs text-salat-muted leading-relaxed">{opt.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="flex flex-col gap-5 animate-tab-enter">
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-16 h-16 rounded-3xl bg-salat-accent/15 border border-salat-accent/35 flex items-center justify-center text-salat-accent">
                <Sparkles className="w-8 h-8" aria-hidden={true} />
              </div>
              <h2 className="font-display text-2xl font-bold text-salat-text">
                كل عبادتك في مكان واحد
              </h2>
              <p className="text-sm text-salat-muted leading-relaxed">
                أدوات يومية بسيطة وسريعة تعمل حتى بدون إنترنت:
              </p>
            </div>

            <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
              <div className="p-4 flex items-center gap-3.5">
                <MushafBookIcon className="w-6 h-6 text-salat-accent shrink-0" aria-hidden={true} />
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-sm font-bold text-salat-text">
                    المصحف الشريف وتلاوة في الخلفية
                  </span>
                  <span className="text-xs text-salat-muted">
                    استمع لقراءتك حتى عند إطفاء الشاشة مع حفظ موضعك ومكافآت الختم.
                  </span>
                </div>
              </div>

              <div className="p-4 flex items-center gap-3.5">
                <TasbihBeadsIcon className="w-6 h-6 text-salat-accent shrink-0" aria-hidden={true} />
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-sm font-bold text-salat-text">
                    أذكار مختصرة ومسبحة دائرية
                  </span>
                  <span className="text-xs text-salat-muted">
                    يختفي كل ذِكر فور إتمامه لتركّز على المتبقي فقط، مع ويدجت للشاشة الرئيسية.
                  </span>
                </div>
              </div>

              <div className="p-4 flex items-center gap-3.5">
                <Smartphone className="w-6 h-6 text-salat-accent shrink-0" aria-hidden={true} />
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-sm font-bold text-salat-text">
                    تخصيص الألوان وتحديث تلقائي
                  </span>
                  <span className="text-xs text-salat-muted">
                    غيّر ألوان التطبيق كيفما تشاء، وستصلك التحديثات الجديدة تلقائياً بلمسة واحدة.
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="flex flex-col gap-4 animate-tab-enter">
            <div className="flex flex-col items-center text-center gap-2.5">
              <div className="w-16 h-16 rounded-3xl bg-salat-accent/15 border border-salat-accent/35 flex items-center justify-center text-salat-accent">
                {allGranted ? (
                  <ShieldCheck className="w-8 h-8" aria-hidden={true} />
                ) : (
                  <ShieldSanctuaryIcon className="w-8 h-8" aria-hidden={true} />
                )}
              </div>
              <h2 className="font-display text-2xl font-bold text-salat-text">
                تفعيل الأذونات
              </h2>
              <p className="text-xs sm:text-sm text-salat-muted leading-relaxed">
                فعّل هذه الأذونات ليعمل الأذان والتذكير بدقة حتى لو كانت شاشة الهاتف مطفئة
              </p>
            </div>

            <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
              {nativePermRows.map((perm) => (
                <div
                  key={perm.id}
                  className="px-4 py-3.5 min-h-[58px] flex items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-title text-sm font-bold text-salat-text">
                      {perm.title}
                    </span>
                    <span className="text-[11px] text-salat-muted leading-relaxed">
                      {perm.desc}
                    </span>
                  </div>

                  {perm.granted ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#175B36] dark:text-[#3BC493] shrink-0">
                      <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                      <span>مفعّل</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={perm.onActivate}
                      className="rounded-xl bg-salat-accent text-salat-on-accent px-3.5 py-2 min-h-[40px] text-xs font-bold shrink-0 active:scale-95 transition-transform"
                    >
                      تفعيل
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Bottom Step Navigation */}
      <footer className="w-full max-w-lg mx-auto px-5 pb-7 pt-3 flex items-center gap-3">
        {step > 0 && (
          <button
            type="button"
            onClick={handlePrev}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-salat-surface border border-salat-border px-4 py-3.5 min-h-[50px] text-sm font-bold text-salat-text shrink-0"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
            <span>السابق</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-salat-accent text-salat-on-accent px-6 py-3.5 min-h-[50px] text-sm font-bold shadow-[0_8px_24px_rgba(244,184,88,0.2)] active:scale-[0.98] transition-transform"
        >
          <span>{step < TOTAL_STEPS - 1 ? 'التالي' : 'ابدأ استخدام التطبيق'}</span>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
};
