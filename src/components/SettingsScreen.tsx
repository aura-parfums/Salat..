import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  Pause,
  Play,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CrescentMoonIcon,
  MihrabPinIcon,
  MinaretBellIcon,
  PrayerLockIcon,
  ShieldSanctuaryIcon,
  SoundWaveOffIcon,
  SoundWaveOnIcon,
  SpeedFeatherIcon,
  SunRadiantIcon,
  WidgetMosaicIcon,
} from './SalatIcons';
import {
  ADHAN_VOICES,
  AdhanVoiceId,
  AutoDndMinutes,
  FadeInMode,
  PrayerReminderMode,
  PreAdhanMinutes,
  RepeatReminderMinutes,
  resolveAdhanVoiceUrl,
  SalatSettings,
} from '../utils/salatSettings';
import { CelestialPeriod } from '../utils/prayerService';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { adhanAudio } from '../utils/adhanAudio';
import {
  deleteCustomAdhanRecord,
  fileToBase64Payload,
  loadCustomAdhanRecord,
  saveCustomAdhanBlob,
} from '../utils/customAdhanDb';
import {
  requestNativePinPrayerWidget,
  requestNativePinTasbihWidget,
} from '../utils/tasbihStore';

interface SettingsScreenProps {
  settings: SalatSettings;
  cityNameAr: string;
  theme: 'dark' | 'light';
  celestialPeriod?: CelestialPeriod;
  heroImageSrc?: string;
  lastThirdNightTimeFormatted?: string;
  onUpdateSettings: (next: SalatSettings) => void;
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
}

interface AndroidBridgeWindow extends Window {
  SalatNative?: {
    hasDndAccess?: () => boolean;
    openDndSettings?: () => void;
    hasOverlayAccess?: () => boolean;
    openOverlaySettings?: () => void;
    hasFullScreenIntentAccess?: () => boolean;
    openFullScreenIntentSettings?: () => void;
    hasExactAlarmAccess?: () => boolean;
    openExactAlarmSettings?: () => void;
    hasBatteryOptimizationExemption?: () => boolean;
    openBatteryOptimizationSettings?: () => void;
    saveCustomVoiceBase64?: (base64Data: string, fileName: string) => boolean;
    clearCustomVoice?: () => void;
  };
}

const MAX_CUSTOM_AUDIO_BYTES = 15 * 1024 * 1024;

const ToggleSwitch: React.FC<{
  checked: boolean;
  label: string;
  onToggle: () => void;
}> = ({ checked, label, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onToggle}
    className={`relative inline-flex items-center w-12 h-7 rounded-full p-1 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
      checked ? 'bg-[#805600] dark:bg-[#F4B858]' : 'bg-[#D6C9B4] dark:bg-[#2A303E]'
    }`}
  >
    <span
      className={`block w-5 h-5 rounded-full bg-white transition-transform duration-150 ${
        checked ? '-translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

export const SettingsScreen: React.FC<SettingsScreenProps> = React.memo(
  ({
    settings,
    cityNameAr,
    theme,
    lastThirdNightTimeFormatted,
    onUpdateSettings,
    onToggleTheme,
    onOpenCityPicker,
  }) => {
    const [previewingId, setPreviewingId] = useState<AdhanVoiceId | null>(null);
    const [hasNativeDndAccess, setHasNativeDndAccess] = useState<boolean>(false);
    const [hasNativeOverlayAccess, setHasNativeOverlayAccess] = useState<boolean>(true);
    const [hasNativeFullScreenAccess, setHasNativeFullScreenAccess] = useState<boolean>(true);
    const [hasExactAlarmAccess, setHasExactAlarmAccess] = useState<boolean>(true);
    const [hasBatteryExemption, setHasBatteryExemption] = useState<boolean>(true);
    const [hasCustomFile, setHasCustomFile] = useState<boolean>(Boolean(settings.customVoiceName));
    const [customStatusMsg, setCustomStatusMsg] = useState<string | null>(null);
    const [widgetHint, setWidgetHint] = useState<string | null>(null);
    const [isSavingCustom, setIsSavingCustom] = useState(false);
    const [permissionsManualOpen, setPermissionsManualOpen] = useState<boolean | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const allNativePermissionsGranted =
      hasNativeOverlayAccess &&
      hasExactAlarmAccess &&
      hasBatteryExemption &&
      hasNativeFullScreenAccess;
    const isPermissionsOpen = permissionsManualOpen ?? !allNativePermissionsGranted;

    const isAndroidNative =
      typeof window !== 'undefined' && Boolean((window as AndroidBridgeWindow).SalatNative);

    useEffect(() => {
      const refreshNativePermissions = () => {
        const native = (window as AndroidBridgeWindow).SalatNative;
        if (!native) return;
        try {
          if (native.hasDndAccess) setHasNativeDndAccess(Boolean(native.hasDndAccess()));
          if (native.hasOverlayAccess) setHasNativeOverlayAccess(Boolean(native.hasOverlayAccess()));
          if (native.hasFullScreenIntentAccess) {
            setHasNativeFullScreenAccess(Boolean(native.hasFullScreenIntentAccess()));
          }
          if (native.hasExactAlarmAccess) {
            setHasExactAlarmAccess(Boolean(native.hasExactAlarmAccess()));
          }
          if (native.hasBatteryOptimizationExemption) {
            setHasBatteryExemption(Boolean(native.hasBatteryOptimizationExemption()));
          }
        } catch {
          // Ignore bridge error
        }
      };

      refreshNativePermissions();
      window.addEventListener('focus', refreshNativePermissions);
      document.addEventListener('visibilitychange', refreshNativePermissions);

      void loadCustomAdhanRecord().then((rec) => {
        setHasCustomFile(Boolean(rec?.blob));
      });

      return () => {
        window.removeEventListener('focus', refreshNativePermissions);
        document.removeEventListener('visibilitychange', refreshNativePermissions);
        adhanAudio.stop();
      };
    }, []);

    const handlePreviewVoice = async (voiceId: AdhanVoiceId) => {
      if (previewingId === voiceId) {
        adhanAudio.stop();
        setPreviewingId(null);
        return;
      }

      setPreviewingId(voiceId);
      const resolvedUrl = await resolveAdhanVoiceUrl(voiceId);
      const fadeSec = settings.fadeInMode === 'off' ? 0 : 6;
      const started = await adhanAudio.playAzan({
        src: resolvedUrl,
        fadeInSeconds: fadeSec,
        onEnded: () => setPreviewingId(null),
        onAutoplayBlocked: () => setPreviewingId(null),
      });
      if (!started) setPreviewingId(null);
    };

    const handleCustomFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      setCustomStatusMsg(null);
      if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
        setCustomStatusMsg('حجم الملف كبير جداً (الحد الأقصى 15 ميجابايت)');
        return;
      }

      setIsSavingCustom(true);
      try {
        await saveCustomAdhanBlob(file);
        const native = (window as AndroidBridgeWindow).SalatNative;
        if (native?.saveCustomVoiceBase64) {
          try {
            const base64 = await fileToBase64Payload(file);
            native.saveCustomVoiceBase64(base64, file.name);
          } catch {
            // Keep web/PWA copy
          }
        }
        setHasCustomFile(true);
        setCustomStatusMsg('تم حفظ صوت المؤذن من جهازك بنجاح');
        onUpdateSettings({
          ...settings,
          adhanVoiceId: 'custom',
          customVoiceName: file.name,
        });
      } catch {
        setCustomStatusMsg('تعذّر قراءة الملف الصوتي، جرّب ملف MP3 أو M4A');
      } finally {
        setIsSavingCustom(false);
      }
    };

    const handleRemoveCustomVoice = async () => {
      if (previewingId === 'custom') {
        adhanAudio.stop();
        setPreviewingId(null);
      }
      await deleteCustomAdhanRecord();
      (window as AndroidBridgeWindow).SalatNative?.clearCustomVoice?.();
      setHasCustomFile(false);
      setCustomStatusMsg(null);
      onUpdateSettings({
        ...settings,
        adhanVoiceId: settings.adhanVoiceId === 'custom' ? 'default' : settings.adhanVoiceId,
        customVoiceName: undefined,
      });
    };

    const handleToggleAutoDnd = () => {
      const nextVal = !settings.autoDndEnabled;
      onUpdateSettings({ ...settings, autoDndEnabled: nextVal });
      if (nextVal) {
        const native = (window as AndroidBridgeWindow).SalatNative;
        if (native?.hasDndAccess && !native.hasDndAccess() && native.openDndSettings) {
          native.openDndSettings();
        }
      }
    };

    const handlePinWidget = (kind: 'tasbih' | 'prayer') => {
      triggerHaptic('tap');
      if (isAndroidNative) {
        const ok =
          kind === 'tasbih' ? requestNativePinTasbihWidget() : requestNativePinPrayerWidget();
        setWidgetHint(
          ok
            ? 'اختر «إضافة» من النافذة لتثبيت الويدجت على الشاشة الرئيسية'
            : 'اضغط مطولاً على شاشة هاتفك الرئيسية > الأدوات المصغرة (Widgets) > صلاتك'
        );
      } else if (kind === 'tasbih') {
        onUpdateSettings({ ...settings, floatingTasbihWidget: true });
        setWidgetHint('تم تفعيل ويدجت المسبحة السريع في التطبيق (ويدجت الشاشة الرئيسية متاح في نسخة الأندرويد)');
      } else {
        setWidgetHint('ويدجت مواقيت الصلاة الدائري متاح للإضافة من شاشة الأندرويد الرئيسية');
      }
      window.setTimeout(() => setWidgetHint(null), 4500);
    };

    const activeVoiceLabel =
      settings.adhanVoiceId === 'custom'
        ? settings.customVoiceName || 'صوت مخصص'
        : ADHAN_VOICES.find((v) => v.id === settings.adhanVoiceId)?.nameAr ?? 'الأذان الكلاسيكي';

    return (
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 flex flex-col gap-5">
        {/* Clean Minimalist Header (Zero heavy photo banner) */}
        <header className="flex items-center justify-between gap-3 pb-3 border-b border-[#E6DCCA] dark:border-[#222836]">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#191C23] dark:text-[#F5F6FA] leading-tight">
              الإعدادات
            </h1>
            <p className="text-xs text-[#665946] dark:text-[#9CA3B2] truncate">
              {cityNameAr} · {activeVoiceLabel} · {settings.liteMode ? 'الوضع الخفيف مفعّل' : 'الوضع القياسي'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              uiSounds.playSoftTap();
              onToggleTheme();
            }}
            aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
            className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#F3EDE0] dark:bg-[#171B24] border border-[#E0D4BE] dark:border-[#262C38] text-[#805600] dark:text-[#FFD9A3] shrink-0"
          >
            {theme === 'dark' ? (
              <SunRadiantIcon className="w-[18px] h-[18px]" aria-hidden={true} />
            ) : (
              <CrescentMoonIcon className="w-[18px] h-[18px]" aria-hidden={true} />
            )}
          </button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Column 1: Performance + Widgets + General */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* 1. Performance & Low-End Device Mode */}
            <section aria-label="الأداء والهواتف الضعيفة" className="flex flex-col gap-2">
              <h2 className="px-1 font-title text-xs font-bold text-[#805600] dark:text-[#F4B858] flex items-center gap-1.5">
                <SpeedFeatherIcon className="w-4 h-4" aria-hidden={true} />
                <span>الأداء والهواتف الضعيفة</span>
              </h2>

              <div className="rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border border-[#E0D4BE] dark:border-[#242A36] divide-y divide-[#E6DCCA] dark:divide-[#222836] overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      الوضع الخفيف للهواتف الضعيفة جداً
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2] leading-relaxed">
                      يلغي الظلال والحركات الثقيلة لتسريع التطبيق وتقليل استهلاك الذاكرة
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.liteMode}
                    label="الوضع الخفيف للهواتف الضعيفة"
                    onToggle={() => {
                      triggerHaptic('tap');
                      onUpdateSettings({ ...settings, liteMode: !settings.liteMode });
                    }}
                  />
                </div>

                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      ويدجت المسبحة السريع داخل التطبيق
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                      زر تسبيح عائم يظهر في الشاشات الأخرى للذكر السريع بلمسة واحدة
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.floatingTasbihWidget}
                    label="ويدجت المسبحة السريع داخل التطبيق"
                    onToggle={() => {
                      triggerHaptic('tap');
                      onUpdateSettings({
                        ...settings,
                        floatingTasbihWidget: !settings.floatingTasbihWidget,
                      });
                    }}
                  />
                </div>
              </div>
            </section>

            {/* 2. Home Screen Widgets */}
            <section aria-label="ويدجت الشاشة الرئيسية" className="flex flex-col gap-2">
              <h2 className="px-1 font-title text-xs font-bold text-[#805600] dark:text-[#F4B858] flex items-center gap-1.5">
                <WidgetMosaicIcon className="w-4 h-4" aria-hidden={true} />
                <span>ويدجت الشاشة الرئيسية</span>
              </h2>

              <div className="rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border border-[#E0D4BE] dark:border-[#242A36] divide-y divide-[#E6DCCA] dark:divide-[#222836] overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      ويدجت المسبحة التفاعلي
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                      سبّح مباشرة من شاشة هاتفك الرئيسية بخرز حقيقي مع التصفير وتبديل الذكر
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePinWidget('tasbih')}
                    className="shrink-0 rounded-xl bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800] px-3 py-2 min-h-[40px] text-xs font-bold whitespace-nowrap"
                  >
                    إضافة
                  </button>
                </div>

                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      ويدجت مواقيت الصلاة الدائري
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                      يعرض الصلاة القادمة والوقت المتبقي على الشاشة الرئيسية
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePinWidget('prayer')}
                    className="shrink-0 rounded-xl bg-[#EFE9DC] dark:bg-[#1C212E] border border-[#DDD1BE] dark:border-[#2B3140] text-[#191C23] dark:text-[#F5F6FA] px-3 py-2 min-h-[40px] text-xs font-bold whitespace-nowrap"
                  >
                    إضافة
                  </button>
                </div>

                {widgetHint && (
                  <div className="px-4 py-2.5 bg-[#F4B858]/12 text-xs font-medium text-[#7A5100] dark:text-[#FFE0A8]">
                    {widgetHint}
                  </div>
                )}
              </div>
            </section>

            {/* 3. General Preferences */}
            <section aria-label="الإعدادات العامة" className="flex flex-col gap-2">
              <h2 className="px-1 font-title text-xs font-bold text-[#805600] dark:text-[#F4B858]">
                عام
              </h2>

              <div className="rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border border-[#E0D4BE] dark:border-[#242A36] divide-y divide-[#E6DCCA] dark:divide-[#222836] overflow-hidden">
                <button
                  type="button"
                  onClick={onOpenCityPicker}
                  className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between text-start hover:bg-[#F3EDE0] dark:hover:bg-[#1A1F2B]"
                >
                  <span className="flex items-center gap-2.5 font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                    <MihrabPinIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
                    <span>المدينة المختارة</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#805600] dark:text-[#FFD9A3]">
                    <span>{cityNameAr}</span>
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between text-start hover:bg-[#F3EDE0] dark:hover:bg-[#1A1F2B]"
                >
                  <span className="flex items-center gap-2.5 font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                    {theme === 'dark' ? (
                      <CrescentMoonIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
                    ) : (
                      <SunRadiantIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858]" aria-hidden={true} />
                    )}
                    <span>مظهر التطبيق</span>
                  </span>
                  <span className="text-xs font-medium text-[#665946] dark:text-[#9CA3B2]">
                    {theme === 'dark' ? 'الوضع الليلي' : 'الوضع النهاري'}
                  </span>
                </button>

                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      المؤثرات الصوتية
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                      صوت نقر خرز المسبحة ونغمة الإتمام
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.uiSoundsEnabled}
                    label="المؤثرات الصوتية"
                    onToggle={() => {
                      const nextVal = !settings.uiSoundsEnabled;
                      triggerHaptic('tap');
                      onUpdateSettings({ ...settings, uiSoundsEnabled: nextVal });
                      if (nextVal) {
                        uiSounds.setEnabled(true);
                        uiSounds.playTasbihCycleChime();
                      }
                    }}
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Column 2: Reminder Mode + Muezzin + Sunnah & DND + Android Permissions */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* 4. Prayer Reminder Mode */}
            <section aria-label="أسلوب التذكير بالصلاة" className="flex flex-col gap-2">
              <h2 className="px-1 font-title text-xs font-bold text-[#805600] dark:text-[#F4B858] flex items-center gap-1.5">
                <MinaretBellIcon className="w-4 h-4" aria-hidden={true} />
                <span>أسلوب التذكير بالصلاة</span>
              </h2>

              <div className="rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border border-[#E0D4BE] dark:border-[#242A36] divide-y divide-[#E6DCCA] dark:divide-[#222836] overflow-hidden">
                {(
                  [
                    {
                      id: 'strict_lock' as PrayerReminderMode,
                      title: 'التركيز المطلق (قفل الشاشة)',
                      desc: 'يقفل الشاشة تلقائياً عند الأذان ولا يُفتح إلا بعد التأكيد بأداء الصلاة.',
                      icon: PrayerLockIcon,
                    },
                    {
                      id: 'repeat_reminder' as PrayerReminderMode,
                      title: 'التذكير المتكرر (بدون قفل الهاتف)',
                      desc: 'يترك الهاتف مفتوحاً ويرسل إشعاراً متكرراً حتى تؤكد أداء الصلاة.',
                      icon: MinaretBellIcon,
                    },
                  ] as const
                ).map((option) => {
                  const Icon = option.icon;
                  const isActive = settings.reminderMode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        onUpdateSettings({ ...settings, reminderMode: option.id });
                      }}
                      aria-pressed={isActive}
                      className={`w-full text-start px-4 sm:px-5 py-4 flex items-start gap-3 ${
                        isActive ? 'bg-[#F4B858]/10' : 'hover:bg-[#F3EDE0] dark:hover:bg-[#1A1F2B]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[#805600] dark:bg-[#F4B858] border-transparent text-white dark:text-[#281800]'
                            : 'border-[#C9BBA4] dark:border-[#373E4E]'
                        }`}
                      >
                        {isActive && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
                      </span>
                      <div className="flex-1 flex flex-col gap-0.5">
                        <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA] flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                          <span>{option.title}</span>
                        </span>
                        <span className="text-xs text-[#665946] dark:text-[#9CA3B2] leading-relaxed">
                          {option.desc}
                        </span>
                      </div>
                    </button>
                  );
                })}

                {settings.reminderMode === 'repeat_reminder' && (
                  <div className="px-4 sm:px-5 py-3.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                        تكرار التذكير كل:
                      </span>
                      <span className="font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                        {settings.repeatReminderMinutes} دقيقة
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#EFE9DC] dark:bg-[#0D1017]">
                      {([5, 10, 15, 20, 30] as RepeatReminderMinutes[]).map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap');
                            onUpdateSettings({ ...settings, repeatReminderMinutes: mins });
                          }}
                          className={`py-2 min-h-[38px] rounded-lg text-xs font-bold tabular-nums ${
                            settings.repeatReminderMinutes === mins
                              ? 'bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800]'
                              : 'text-[#665946] dark:text-[#9CA3B2]'
                          }`}
                        >
                          {mins} د
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 5. Muezzin Voices & Fade-in */}
            <section aria-label="صوت المؤذن وتدرّج الصوت" className="flex flex-col gap-2">
              <h2 className="px-1 font-title text-xs font-bold text-[#805600] dark:text-[#F4B858] flex items-center gap-1.5">
                <SoundWaveOnIcon className="w-4 h-4" aria-hidden={true} />
                <span>صوت المؤذن وتدرّج الصوت</span>
              </h2>

              <div className="rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border border-[#E0D4BE] dark:border-[#242A36] divide-y divide-[#E6DCCA] dark:divide-[#222836] overflow-hidden">
                {ADHAN_VOICES.map((voice) => {
                  const isSelected = settings.adhanVoiceId === voice.id;
                  const isPreviewing = previewingId === voice.id;
                  return (
                    <div
                      key={voice.id}
                      className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-2 ${
                        isSelected ? 'bg-[#F4B858]/10' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, adhanVoiceId: voice.id })}
                        className="flex-1 flex items-center gap-3 text-start min-h-[44px]"
                      >
                        <span
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[#805600] dark:bg-[#F4B858] border-transparent text-white dark:text-[#281800]'
                              : 'border-[#C9BBA4] dark:border-[#373E4E]'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
                        </span>
                        <div className="flex flex-col">
                          <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                            {voice.nameAr}
                          </span>
                          <span className="text-[11px] text-[#665946] dark:text-[#9CA3B2]">
                            {voice.subtitleAr}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handlePreviewVoice(voice.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 min-h-[40px] text-xs font-bold shrink-0 ${
                          isPreviewing
                            ? 'bg-[#805600] text-white dark:bg-[#F4B858] dark:text-[#281800]'
                            : 'bg-[#EFE9DC] dark:bg-[#1B202C] text-[#191C23] dark:text-[#F5F6FA]'
                        }`}
                      >
                        {isPreviewing ? (
                          <>
                            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>إيقاف</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            <span>استماع</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}

                {/* Custom Device Audio */}
                <div
                  className={`px-4 sm:px-5 py-3.5 flex flex-col gap-2.5 ${
                    settings.adhanVoiceId === 'custom' ? 'bg-[#F4B858]/10' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (hasCustomFile) {
                          onUpdateSettings({ ...settings, adhanVoiceId: 'custom' });
                        } else {
                          fileInputRef.current?.click();
                        }
                      }}
                      className="flex-1 flex items-center gap-3 text-start min-h-[44px] min-w-0"
                    >
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          settings.adhanVoiceId === 'custom' && hasCustomFile
                            ? 'bg-[#805600] dark:bg-[#F4B858] border-transparent text-white dark:text-[#281800]'
                            : 'border-[#C9BBA4] dark:border-[#373E4E]'
                        }`}
                      >
                        {settings.adhanVoiceId === 'custom' && hasCustomFile && (
                          <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                        )}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                          صوت أذان من جهازي
                        </span>
                        <span className="text-[11px] text-[#665946] dark:text-[#9CA3B2] truncate">
                          {hasCustomFile && settings.customVoiceName
                            ? settings.customVoiceName
                            : 'اختر مقطعاً صوتياً من ملفات جهازك'}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {hasCustomFile && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handlePreviewVoice('custom')}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#EFE9DC] dark:bg-[#1B202C] text-[#191C23] dark:text-[#F5F6FA]"
                            aria-label="استماع للصوت المخصص"
                          >
                            {previewingId === 'custom' ? (
                              <Pause className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveCustomVoice()}
                            aria-label="حذف الصوت المخصص"
                            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#EFE9DC] dark:bg-[#1B202C] text-[#665946] dark:text-[#9CA3B2]"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={isSavingCustom}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 min-h-[40px] bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800] text-xs font-bold disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isSavingCustom ? 'حفظ...' : hasCustomFile ? 'تبديل' : 'اختيار'}</span>
                      </button>
                    </div>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={(e) => void handleCustomFilePicked(e)}
                    className="hidden"
                  />

                  {customStatusMsg && (
                    <p className="text-xs text-[#805600] dark:text-[#FFD9A3]">{customStatusMsg}</p>
                  )}
                </div>

                {/* Fade-In Selector */}
                <div className="px-4 sm:px-5 py-3.5 flex flex-col gap-2.5">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      تدرّج صوت الأذان
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                      يرتفع الصوت تدريجياً خلال 10 ثوانٍ فلا يفزعك أثناء النوم
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#EFE9DC] dark:bg-[#0D1017]">
                    {(
                      [
                        { id: 'off', label: 'مباشر' },
                        { id: 'fajr', label: 'للفجر فقط' },
                        { id: 'all', label: 'لكل الصلوات' },
                      ] as Array<{ id: FadeInMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, fadeInMode: opt.id })}
                        className={`py-2 min-h-[38px] rounded-lg text-xs font-bold ${
                          settings.fadeInMode === opt.id
                            ? 'bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800]'
                            : 'text-[#665946] dark:text-[#9CA3B2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 6. Pre-Adhan, Sunnah & Auto DND */}
            <section aria-label="التنبيهات الاستباقية والسنن" className="flex flex-col gap-2">
              <h2 className="px-1 font-title text-xs font-bold text-[#805600] dark:text-[#F4B858] flex items-center gap-1.5">
                <MinaretBellIcon className="w-4 h-4" aria-hidden={true} />
                <span>التنبيهات الاستباقية والسنن</span>
              </h2>

              <div className="rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border border-[#E0D4BE] dark:border-[#242A36] divide-y divide-[#E6DCCA] dark:divide-[#222836] overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      تنبيه قبل دخول وقت الصلاة
                    </span>
                    <span className="text-[#805600] dark:text-[#F4B858]">للاستعداد والوضوء</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#EFE9DC] dark:bg-[#0D1017]">
                    {(
                      [
                        { val: 0, label: 'إيقاف' },
                        { val: 10, label: 'قبل 10 د' },
                        { val: 15, label: 'قبل 15 د' },
                      ] as Array<{ val: PreAdhanMinutes; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, preAdhanMinutes: opt.val })}
                        className={`py-2 min-h-[38px] rounded-lg text-xs font-bold tabular-nums ${
                          settings.preAdhanMinutes === opt.val
                            ? 'bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800]'
                            : 'text-[#665946] dark:text-[#9CA3B2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      تنبيه الثلث الأخير من الليل
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2] tabular-nums">
                      {lastThirdNightTimeFormatted
                        ? `قيام الليل والسحر · يبدأ ${lastThirdNightTimeFormatted}`
                        : 'تذكير يومي بوقت السحر والوتر'}
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.lastThirdNightEnabled}
                    label="تنبيه الثلث الأخير من الليل"
                    onToggle={() =>
                      onUpdateSettings({
                        ...settings,
                        lastThirdNightEnabled: !settings.lastThirdNightEnabled,
                      })
                    }
                  />
                </div>

                <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      تذكيرات يوم الجمعة
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                      سورة الكهف صباحاً وساعة الاستجابة قبل المغرب
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.fridayRemindersEnabled}
                    label="تذكيرات يوم الجمعة"
                    onToggle={() =>
                      onUpdateSettings({
                        ...settings,
                        fridayRemindersEnabled: !settings.fridayRemindersEnabled,
                      })
                    }
                  />
                </div>

                <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      صيام الاثنين والخميس والأيام البيض
                    </span>
                    <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                      تذكير عشية الصيام وقبل الفجر لصيام السنة
                    </span>
                  </div>
                  <ToggleSwitch
                    checked={settings.sunnahFastingEnabled}
                    label="صيام الاثنين والخميس والأيام البيض"
                    onToggle={() =>
                      onUpdateSettings({
                        ...settings,
                        sunnahFastingEnabled: !settings.sunnahFastingEnabled,
                      })
                    }
                  />
                </div>

                <div className="px-4 sm:px-5 py-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <SoundWaveOffIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0" aria-hidden={true} />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                          الصمت التلقائي أثناء الصلاة
                        </span>
                        <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                          يكتم رنين الهاتف عند دخول الصلاة ثم يعيده تلقائياً
                        </span>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.autoDndEnabled}
                      label="الصمت التلقائي أثناء الصلاة"
                      onToggle={handleToggleAutoDnd}
                    />
                  </div>

                  {settings.autoDndEnabled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6DCCA] dark:border-[#222836]">
                      <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">مدة الصمت:</span>
                      <div className="flex items-center gap-1.5">
                        {([15, 20] as AutoDndMinutes[]).map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => onUpdateSettings({ ...settings, autoDndMinutes: mins })}
                            className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold tabular-nums ${
                              settings.autoDndMinutes === mins
                                ? 'bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800]'
                                : 'bg-[#EFE9DC] dark:bg-[#1B202C] text-[#665946] dark:text-[#9CA3B2]'
                            }`}
                          >
                            {mins} دقيقة
                          </button>
                        ))}
                        {isAndroidNative && !hasNativeDndAccess && (
                          <button
                            type="button"
                            onClick={() => {
                              (window as AndroidBridgeWindow).SalatNative?.openDndSettings?.();
                            }}
                            className="px-3 py-1.5 min-h-[36px] rounded-xl bg-[#805600] text-white text-xs font-bold"
                          >
                            منح الصلاحية
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 7. Android Native Background Permissions */}
            {isAndroidNative && (
              <section className="rounded-3xl bg-[#FAF7F0] dark:bg-[#141821] border border-[#E0D4BE] dark:border-[#242A36] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPermissionsManualOpen(!isPermissionsOpen)}
                  aria-expanded={isPermissionsOpen}
                  className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-start"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShieldSanctuaryIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden={true} />
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                        صلاحيات الأذان في الخلفية
                      </span>
                      <span className="text-xs text-[#665946] dark:text-[#9CA3B2]">
                        {allNativePermissionsGranted ? 'جميع الصلاحيات مفعّلة ✓' : 'مطلوب تفعيلها لعمل الأذان عند إغلاق الشاشة'}
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#665946] dark:text-[#9CA3B2] shrink-0 ${
                      isPermissionsOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isPermissionsOpen && (
                  <div className="divide-y divide-[#E6DCCA] dark:divide-[#222836] border-t border-[#E6DCCA] dark:border-[#222836]">
                    {[
                      {
                        label: 'إذن الظهور فوق التطبيقات',
                        granted: hasNativeOverlayAccess,
                        onOpen: () => (window as AndroidBridgeWindow).SalatNative?.openOverlaySettings?.(),
                      },
                      {
                        label: 'المنبهات الدقيقة للأذان',
                        granted: hasExactAlarmAccess,
                        onOpen: () => (window as AndroidBridgeWindow).SalatNative?.openExactAlarmSettings?.(),
                      },
                      {
                        label: 'استثناء تحسين البطارية',
                        granted: hasBatteryExemption,
                        onOpen: () =>
                          (window as AndroidBridgeWindow).SalatNative?.openBatteryOptimizationSettings?.(),
                      },
                      ...(!hasNativeFullScreenAccess
                        ? [
                            {
                              label: 'إذن الظهور على شاشة القفل',
                              granted: false,
                              onOpen: () =>
                                (window as AndroidBridgeWindow).SalatNative?.openFullScreenIntentSettings?.(),
                            },
                          ]
                        : []),
                    ].map((perm) => (
                      <div
                        key={perm.label}
                        className="px-4 sm:px-5 py-3 min-h-[50px] flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                          {perm.label}
                        </span>
                        {perm.granted ? (
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            مفعّل ✓
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={perm.onOpen}
                            className="px-3 py-1.5 min-h-[36px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-bold"
                          >
                            تفعيل
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    );
  }
);

SettingsScreen.displayName = 'SettingsScreen';
