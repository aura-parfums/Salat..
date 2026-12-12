import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  Download,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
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
import {
  COLOR_PRESETS,
  DEFAULT_COLOR_CONFIG,
  deriveSurfaceForBackground,
  ensureReadableText,
  getBestContrastText,
  SalatColorConfig,
  ThemePaletteValues,
} from '../utils/themeColors';

import {
  ApkInstallProgress,
  AvailableAppUpdate,
  checkLatestGithubRelease,
  getCurrentNativeVersionInfo,
  getSavedGithubRepo,
  saveGithubRepoLocal,
  triggerNativeApkUpdate,
} from '../utils/appUpdater';
import {
  getNotificationPermission,
  requestNotificationPermission,
} from '../utils/notificationService';

interface SettingsScreenProps {
  settings: SalatSettings;
  colorConfig: SalatColorConfig;
  cityNameAr: string;
  theme: 'dark' | 'light';
  celestialPeriod?: CelestialPeriod;
  heroImageSrc?: string;
  lastThirdNightTimeFormatted?: string;
  onUpdateSettings: (next: SalatSettings) => void;
  onUpdateColorConfig: (next: SalatColorConfig) => void;
  onToggleTheme: () => void;
  onOpenCityPicker: () => void;
  onReplayOnboarding?: () => void;
  onExitSettings?: () => void;
}

interface AndroidBridgeWindow extends Window {
  SalatNative?: {
    hasDndAccess?: () => boolean;
    openDndSettings?: () => void;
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
    saveCustomVoiceBase64?: (base64Data: string, fileName: string) => boolean;
    clearCustomVoice?: () => void;
  };
}

type SettingsCategory = 'all' | 'adhan' | 'appearance' | 'sunnah' | 'device';

const SETTINGS_CATEGORIES: Array<{ id: SettingsCategory; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'adhan', label: 'الأذان والقفل' },
  { id: 'appearance', label: 'الألوان والمظهر' },
  { id: 'sunnah', label: 'السنن والصمت' },
  { id: 'device', label: 'الجهاز والويدجت' },
];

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
    className={`relative inline-flex items-center w-12 h-7 rounded-full p-1 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-salat-accent ${
      checked ? 'bg-salat-accent' : 'bg-salat-border'
    }`}
  >
    <span
      className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
        checked ? '-translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

export const SettingsScreen: React.FC<SettingsScreenProps> = React.memo(
  ({
    settings,
    colorConfig,
    cityNameAr,
    theme,
    lastThirdNightTimeFormatted,
    onUpdateSettings,
    onUpdateColorConfig,
    onToggleTheme,
    onOpenCityPicker,
    onReplayOnboarding,
    onExitSettings,
  }) => {
    const [activeCategory, setActiveCategory] = useState<SettingsCategory>('all');
    const [previewingId, setPreviewingId] = useState<AdhanVoiceId | null>(null);
    const [hasNativeDndAccess, setHasNativeDndAccess] = useState<boolean>(false);
    const [hasNotifAccess, setHasNotifAccess] = useState<boolean>(true);
    const [hasNativeOverlayAccess, setHasNativeOverlayAccess] = useState<boolean>(true);
    const [hasNativeFullScreenAccess, setHasNativeFullScreenAccess] = useState<boolean>(true);
    const [hasExactAlarmAccess, setHasExactAlarmAccess] = useState<boolean>(true);
    const [hasBatteryExemption, setHasBatteryExemption] = useState<boolean>(true);
    const [hasCustomFile, setHasCustomFile] = useState<boolean>(Boolean(settings.customVoiceName));
    const [customStatusMsg, setCustomStatusMsg] = useState<string | null>(null);
    const [widgetHint, setWidgetHint] = useState<string | null>(null);
    const [isSavingCustom, setIsSavingCustom] = useState(false);
    const [permissionsManualOpen, setPermissionsManualOpen] = useState<boolean | null>(null);
    const [githubRepoInput, setGithubRepoInput] = useState<string>(() => getSavedGithubRepo());
    const [checkingUpdate, setCheckingUpdate] = useState(false);
    const [updateCheckResult, setUpdateCheckResult] = useState<AvailableAppUpdate | null>(null);
    const [updateStatusMessage, setUpdateStatusMessage] = useState<string | null>(null);
    const [apkInstallProgress, setApkInstallProgress] = useState<ApkInstallProgress | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const nativeVerInfo = getCurrentNativeVersionInfo();

    const allNativePermissionsGranted =
      hasNotifAccess &&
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
        if (!native) {
          setHasNotifAccess(getNotificationPermission() === 'granted');
          return;
        }
        try {
          if (native.hasDndAccess) setHasNativeDndAccess(Boolean(native.hasDndAccess()));
          if (native.hasNotificationAccess) {
            setHasNotifAccess(Boolean(native.hasNotificationAccess()));
          } else {
            setHasNotifAccess(getNotificationPermission() === 'granted');
          }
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
        setWidgetHint(
          'تم تفعيل ويدجت المسبحة السريع في التطبيق (ويدجت الشاشة الرئيسية متاح في نسخة الأندرويد)'
        );
      } else {
        setWidgetHint('ويدجت مواقيت الصلاة الدائري متاح للإضافة من شاشة الأندرويد الرئيسية');
      }
      window.setTimeout(() => setWidgetHint(null), 4500);
    };

    const activeVoiceLabel =
      settings.adhanVoiceId === 'custom'
        ? settings.customVoiceName || 'صوت مخصص'
        : ADHAN_VOICES.find((v) => v.id === settings.adhanVoiceId)?.nameAr ?? 'الأذان الكلاسيكي';

    const activePalette = theme === 'dark' ? colorConfig.dark : colorConfig.light;

    const handleSelectColorPreset = (presetId: string) => {
      const preset = COLOR_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      triggerHaptic('tap');
      uiSounds.playSoftTap();
      onUpdateColorConfig({
        presetId: preset.id,
        light: { ...preset.light },
        dark: { ...preset.dark },
      });
    };

    const handlePatchColorField = (field: keyof ThemePaletteValues, hex: string) => {
      const modeKey = theme === 'dark' ? 'dark' : 'light';
      const currentModePalette = colorConfig[modeKey];
      let nextModePalette: ThemePaletteValues = {
        ...currentModePalette,
        [field]: hex.toUpperCase(),
      };

      if (field === 'background') {
        const derivedSurface = deriveSurfaceForBackground(hex);
        nextModePalette = {
          ...nextModePalette,
          surface: derivedSurface,
          text: ensureReadableText(currentModePalette.text, derivedSurface),
        };
      } else if (field === 'surface') {
        nextModePalette = {
          ...nextModePalette,
          text: ensureReadableText(currentModePalette.text, hex),
        };
      }

      onUpdateColorConfig({
        ...colorConfig,
        presetId: 'custom',
        [modeKey]: nextModePalette,
      });
    };

    const handleResetColors = () => {
      triggerHaptic('tap');
      uiSounds.playSoftTap();
      onUpdateColorConfig(DEFAULT_COLOR_CONFIG);
    };

    const showAdhan = activeCategory === 'all' || activeCategory === 'adhan';
    const showAppearance = activeCategory === 'all' || activeCategory === 'appearance';
    const showSunnah = activeCategory === 'all' || activeCategory === 'sunnah';
    const showDevice = activeCategory === 'all' || activeCategory === 'device';
    const isFiltered = activeCategory !== 'all';

    // Section cards extracted cleanly so "All" uses balanced 2 columns and filtered tabs stay focused & centered
    const adhanSection = showAdhan ? (
      <div className="flex flex-col gap-5">
        {/* 1A. Prayer Reminder Mode */}
        <section aria-label="أسلوب التذكير بالصلاة" className="flex flex-col gap-2">
          <header className="px-1 flex items-center justify-between gap-2">
            <h2 className="font-title text-xs font-bold text-salat-accent flex items-center gap-1.5">
              <MinaretBellIcon className="w-4 h-4" aria-hidden={true} />
              <span>أسلوب التذكير عند دخول الوقت</span>
            </h2>
            <span className="text-[11px] text-salat-muted">
              {settings.reminderMode === 'strict_lock' ? 'قفل الشاشة' : 'إشعار متكرر'}
            </span>
          </header>

          <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
            {(
              [
                {
                  id: 'strict_lock' as PrayerReminderMode,
                  title: 'التركيز المطلق (قفل الشاشة)',
                  desc: 'تظهر شاشة التذكير ولا تختفي إلا بعد التأكيد بأداء الصلاة. إذا دخل وقت صلاة تالية يصدح الأذان مع بقاء الشاشة.',
                  icon: PrayerLockIcon,
                },
                {
                  id: 'repeat_reminder' as PrayerReminderMode,
                  title: 'التذكير المتكرر (بدون قفل الهاتف)',
                  desc: 'يترك الهاتف مفتوحاً ويرسل تنبيهاً صوتياً متكرراً كل فترة تحددها حتى تؤكد الصلاة.',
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
                    uiSounds.playSoftTap();
                    onUpdateSettings({ ...settings, reminderMode: option.id });
                  }}
                  aria-pressed={isActive}
                  className={`w-full text-start px-4 sm:px-5 py-4 min-h-[54px] flex items-start gap-3 transition-colors ${
                    isActive ? 'bg-salat-accent/10' : 'hover:bg-salat-surface-soft'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-salat-accent border-transparent text-salat-on-accent'
                        : 'border-salat-border'
                    }`}
                  >
                    {isActive && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
                  </span>
                  <div className="flex-1 flex flex-col gap-0.5">
                    <span className="font-title text-sm font-bold text-salat-text flex items-center gap-1.5">
                      <Icon className="w-4 h-4 text-salat-accent shrink-0" aria-hidden={true} />
                      <span>{option.title}</span>
                    </span>
                    <span className="text-xs text-salat-muted leading-relaxed">{option.desc}</span>
                  </div>
                </button>
              );
            })}

            {settings.reminderMode === 'repeat_reminder' && (
              <div className="px-4 sm:px-5 py-3.5 flex flex-col gap-2.5 bg-salat-surface-soft/50">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-salat-text">تكرار التذكير كل:</span>
                  <span className="font-bold text-salat-accent tabular-nums">
                    {settings.repeatReminderMinutes} دقيقة
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-salat-surface-alt">
                  {([5, 10, 15, 20, 30] as RepeatReminderMinutes[]).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        onUpdateSettings({ ...settings, repeatReminderMinutes: mins });
                      }}
                      className={`py-2 min-h-[40px] rounded-lg text-xs font-bold tabular-nums transition-colors ${
                        settings.repeatReminderMinutes === mins
                          ? 'bg-salat-accent text-salat-on-accent'
                          : 'text-salat-muted hover:text-salat-text'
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

        {/* 1B. Muezzin Voices & Fade-In */}
        <section aria-label="صوت المؤذن وتدرّج الصوت" className="flex flex-col gap-2">
          <header className="px-1 flex items-center justify-between gap-2">
            <h2 className="font-title text-xs font-bold text-salat-accent flex items-center gap-1.5">
              <SoundWaveOnIcon className="w-4 h-4" aria-hidden={true} />
              <span>صوت المؤذن وتدرّج الصوت</span>
            </h2>
            <span className="text-[11px] text-salat-muted truncate max-w-[160px]">
              {activeVoiceLabel}
            </span>
          </header>

          <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
            {ADHAN_VOICES.map((voice) => {
              const isSelected = settings.adhanVoiceId === voice.id;
              const isPreviewing = previewingId === voice.id;
              return (
                <div
                  key={voice.id}
                  className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-2 ${
                    isSelected ? 'bg-salat-accent/10' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      onUpdateSettings({ ...settings, adhanVoiceId: voice.id });
                    }}
                    className="flex-1 flex items-center gap-3 text-start min-h-[46px]"
                  >
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-salat-accent border-transparent text-salat-on-accent'
                          : 'border-salat-border'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />}
                    </span>
                    <div className="flex flex-col">
                      <span className="font-title text-sm font-semibold text-salat-text">
                        {voice.nameAr}
                      </span>
                      <span className="text-[11px] text-salat-muted">{voice.subtitleAr}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePreviewVoice(voice.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 min-h-[42px] text-xs font-bold shrink-0 whitespace-nowrap transition-colors ${
                      isPreviewing
                        ? 'bg-salat-accent text-salat-on-accent'
                        : 'bg-salat-surface-alt text-salat-text hover:bg-salat-surface-soft'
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

            {/* Custom Audio from Device */}
            <div
              className={`px-4 sm:px-5 py-3.5 flex flex-col gap-2.5 ${
                settings.adhanVoiceId === 'custom' ? 'bg-salat-accent/10' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (hasCustomFile) {
                      triggerHaptic('tap');
                      onUpdateSettings({ ...settings, adhanVoiceId: 'custom' });
                    } else {
                      fileInputRef.current?.click();
                    }
                  }}
                  className="flex-1 flex items-center gap-3 text-start min-h-[46px] min-w-0"
                >
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      settings.adhanVoiceId === 'custom' && hasCustomFile
                        ? 'bg-salat-accent border-transparent text-salat-on-accent'
                        : 'border-salat-border'
                    }`}
                  >
                    {settings.adhanVoiceId === 'custom' && hasCustomFile && (
                      <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                    )}
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-sm font-semibold text-salat-text">
                      صوت أذان من جهازي
                    </span>
                    <span className="text-[11px] text-salat-muted truncate">
                      {hasCustomFile && settings.customVoiceName
                        ? settings.customVoiceName
                        : 'اختر مقطعاً صوتياً MP3 أو M4A'}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {hasCustomFile && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handlePreviewVoice('custom')}
                        className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-salat-surface-alt text-salat-text"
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
                        className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-salat-surface-alt text-salat-muted hover:text-salat-text"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={isSavingCustom}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 min-h-[42px] bg-salat-accent text-salat-on-accent text-xs font-bold whitespace-nowrap disabled:opacity-50"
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
                <p className="text-xs text-salat-accent-glow">{customStatusMsg}</p>
              )}
            </div>

            {/* Fade-in Voice */}
            <div className="px-4 sm:px-5 py-3.5 flex flex-col gap-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-sm font-semibold text-salat-text">
                  تدرّج صوت الأذان
                </span>
                <span className="text-xs text-salat-muted">
                  يرتفع الصوت تدريجياً خلال 10 ثوانٍ حتى لا يفزعك أثناء النوم
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-salat-surface-alt">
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
                    onClick={() => {
                      triggerHaptic('tap');
                      onUpdateSettings({ ...settings, fadeInMode: opt.id });
                    }}
                    className={`py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      settings.fadeInMode === opt.id
                        ? 'bg-salat-accent text-salat-on-accent'
                        : 'text-salat-muted hover:text-salat-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    ) : null;

    const appearanceSection = showAppearance ? (
      <section aria-label="تخصيص ألوان التطبيق والمظهر" className="flex flex-col gap-2">
        <header className="px-1 flex items-center justify-between gap-2">
          <h2 className="font-title text-xs font-bold text-salat-accent flex items-center gap-1.5">
            <Palette className="w-4 h-4" aria-hidden="true" />
            <span>الألوان والمظهر العام</span>
          </h2>
          {colorConfig.presetId !== 'gold-classic' && (
            <button
              type="button"
              onClick={handleResetColors}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-salat-accent hover:opacity-80 min-h-[32px] px-1.5"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>استعادة الافتراضي</span>
            </button>
          )}
        </header>

        <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
          {/* Quick Dark / Light Mode + Live Theme Preview Strip */}
          <div className="px-4 py-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {theme === 'dark' ? (
                  <CrescentMoonIcon className="w-5 h-5 text-salat-accent shrink-0" aria-hidden={true} />
                ) : (
                  <SunRadiantIcon className="w-5 h-5 text-salat-accent shrink-0" aria-hidden={true} />
                )}
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-sm font-bold text-salat-text">
                    {theme === 'dark' ? 'الوضع الليلي مفعّل' : 'الوضع النهاري مفعّل'}
                  </span>
                  <span className="text-[11px] text-salat-muted">
                    الألوان أدناه تُطبّق على هذا الوضع
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  onToggleTheme();
                }}
                className="rounded-xl bg-salat-surface-alt border border-salat-border px-3 py-2 min-h-[40px] text-xs font-bold text-salat-text whitespace-nowrap active:scale-95 transition-transform"
              >
                {theme === 'dark' ? 'التبديل للنهاري' : 'التبديل لليلي'}
              </button>
            </div>

            {/* Live Mini Preview of Chosen Colors */}
            <div
              className="rounded-2xl border p-3 flex items-center justify-between gap-3"
              style={{
                backgroundColor: activePalette.background,
                borderColor: activePalette.surface,
              }}
            >
              <div
                className="flex-1 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                style={{ backgroundColor: activePalette.surface }}
              >
                <div className="flex flex-col min-w-0">
                  <span
                    className="font-title text-xs font-bold truncate"
                    style={{ color: activePalette.text }}
                  >
                    معاينة فورية للألوان
                  </span>
                  <span
                    className="text-[10px] opacity-75 truncate"
                    style={{ color: activePalette.text }}
                  >
                    الخلفية والبطاقات والنصوص
                  </span>
                </div>
                <span
                  className="rounded-lg px-2.5 py-1 text-[11px] font-bold shrink-0"
                  style={{
                    backgroundColor: activePalette.accent,
                    color: getBestContrastText(activePalette.accent),
                  }}
                >
                  الأذان
                </span>
              </div>
            </div>
          </div>

          {/* Curated Presets */}
          <div className="px-4 py-3.5 flex flex-col gap-2.5">
            <span className="font-title text-sm font-bold text-salat-text">سمات ألوان جاهزة</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {COLOR_PRESETS.map((preset) => {
                const isSelected = colorConfig.presetId === preset.id;
                const previewBg = theme === 'dark' ? preset.dark.background : preset.light.background;
                const previewAccent = theme === 'dark' ? preset.dark.accent : preset.light.accent;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectColorPreset(preset.id)}
                    aria-pressed={isSelected}
                    className={`rounded-2xl border px-3 py-2.5 min-h-[48px] flex items-center gap-2 text-start transition-colors active:scale-[0.98] ${
                      isSelected
                        ? 'border-salat-accent bg-salat-accent/12 text-salat-text'
                        : 'border-salat-border bg-salat-surface-soft text-salat-muted hover:text-salat-text'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-5 h-5 rounded-full shrink-0 border border-black/15 flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, ${previewAccent} 55%, ${previewBg} 55%)`,
                      }}
                    >
                      {isSelected && <Check className="w-3 h-3 text-white drop-shadow" aria-hidden="true" />}
                    </span>
                    <span className="text-xs font-bold truncate">{preset.nameAr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Free Custom Color Pickers */}
          <div className="px-4 py-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-title text-sm font-bold text-salat-text">
                تعديل حر لكل لون
              </span>
              <span className="text-[11px] text-salat-muted">اضغط على المربع اللوني للتعديل</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    key: 'accent' as const,
                    label: 'اللون الرئيسي',
                    hint: 'الأزرار والإبراز',
                    val: activePalette.accent,
                  },
                  {
                    key: 'background' as const,
                    label: 'لون الخلفية',
                    hint: 'خلفية الشاشة',
                    val: activePalette.background,
                  },
                  {
                    key: 'surface' as const,
                    label: 'لون البطاقات',
                    hint: 'القوائم والصناديق',
                    val: activePalette.surface,
                  },
                  {
                    key: 'text' as const,
                    label: 'لون النصوص',
                    hint: 'العناوين والكتابة',
                    val: activePalette.text,
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="relative cursor-pointer rounded-2xl bg-salat-surface-soft border border-salat-border px-3 py-2.5 min-h-[58px] flex items-center justify-between gap-2 hover:border-salat-accent/60 transition-colors"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-xs font-bold text-salat-text truncate">
                      {item.label}
                    </span>
                    <span className="text-[10px] text-salat-muted truncate">{item.hint}</span>
                    <span dir="ltr" className="text-[10px] font-mono text-salat-muted tabular-nums">
                      {item.val}
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-xl border border-salat-border shadow-inner shrink-0"
                    style={{ backgroundColor: item.val }}
                  />
                  <input
                    type="color"
                    value={item.val}
                    aria-label={item.label}
                    onChange={(e) => handlePatchColorField(item.key, e.target.value)}
                    className="sr-only"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </section>
    ) : null;

    const sunnahSection = showSunnah ? (
      <section aria-label="التنبيهات الاستباقية والسنن والصمت" className="flex flex-col gap-2">
        <header className="px-1 flex items-center justify-between gap-2">
          <h2 className="font-title text-xs font-bold text-salat-accent flex items-center gap-1.5">
            <MinaretBellIcon className="w-4 h-4" aria-hidden={true} />
            <span>الاستعداد والسنن والصمت</span>
          </h2>
          <span className="text-[11px] text-salat-muted">تنبيهات مساعدة</span>
        </header>

        <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-title text-sm font-semibold text-salat-text">
                تنبيه قبل دخول وقت الصلاة
              </span>
              <span className="text-salat-accent">للاستعداد والوضوء</span>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-salat-surface-alt">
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
                  onClick={() => {
                    triggerHaptic('tap');
                    onUpdateSettings({ ...settings, preAdhanMinutes: opt.val });
                  }}
                  className={`py-2 min-h-[40px] rounded-lg text-xs font-bold tabular-nums transition-colors ${
                    settings.preAdhanMinutes === opt.val
                      ? 'bg-salat-accent text-salat-on-accent'
                      : 'text-salat-muted hover:text-salat-text'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-sm font-semibold text-salat-text">
                تنبيه الثلث الأخير من الليل
              </span>
              <span className="text-xs text-salat-muted tabular-nums">
                {lastThirdNightTimeFormatted
                  ? `قيام الليل والسحر · يبدأ ${lastThirdNightTimeFormatted}`
                  : 'تذكير يومي بوقت السحر والوتر'}
              </span>
            </div>
            <ToggleSwitch
              checked={settings.lastThirdNightEnabled}
              label="تنبيه الثلث الأخير من الليل"
              onToggle={() => {
                triggerHaptic('tap');
                onUpdateSettings({
                  ...settings,
                  lastThirdNightEnabled: !settings.lastThirdNightEnabled,
                });
              }}
            />
          </div>

          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-sm font-semibold text-salat-text">
                تذكيرات يوم الجمعة
              </span>
              <span className="text-xs text-salat-muted">
                سورة الكهف صباحاً وساعة الاستجابة قبل المغرب
              </span>
            </div>
            <ToggleSwitch
              checked={settings.fridayRemindersEnabled}
              label="تذكيرات يوم الجمعة"
              onToggle={() => {
                triggerHaptic('tap');
                onUpdateSettings({
                  ...settings,
                  fridayRemindersEnabled: !settings.fridayRemindersEnabled,
                });
              }}
            />
          </div>

          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-sm font-semibold text-salat-text">
                صيام الاثنين والخميس والأيام البيض
              </span>
              <span className="text-xs text-salat-muted">
                تذكير عشية الصيام وقبل الفجر لصيام السنة
              </span>
            </div>
            <ToggleSwitch
              checked={settings.sunnahFastingEnabled}
              label="صيام الاثنين والخميس والأيام البيض"
              onToggle={() => {
                triggerHaptic('tap');
                onUpdateSettings({
                  ...settings,
                  sunnahFastingEnabled: !settings.sunnahFastingEnabled,
                });
              }}
            />
          </div>

          {/* Auto DND during Prayer */}
          <div className="px-4 sm:px-5 py-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <SoundWaveOffIcon
                  className="w-[18px] h-[18px] text-salat-accent mt-0.5 shrink-0"
                  aria-hidden={true}
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-sm font-semibold text-salat-text">
                    الصمت التلقائي أثناء الصلاة
                  </span>
                  <span className="text-xs text-salat-muted">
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
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-salat-divider">
                <span className="text-xs text-salat-muted">مدة الصمت:</span>
                <div className="flex items-center gap-1.5">
                  {([15, 20] as AutoDndMinutes[]).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        onUpdateSettings({ ...settings, autoDndMinutes: mins });
                      }}
                      className={`px-3 py-1.5 min-h-[40px] rounded-xl text-xs font-bold tabular-nums transition-colors ${
                        settings.autoDndMinutes === mins
                          ? 'bg-salat-accent text-salat-on-accent'
                          : 'bg-salat-surface-alt text-salat-muted'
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
                      className="px-3 py-1.5 min-h-[40px] rounded-xl bg-salat-accent text-salat-on-accent text-xs font-bold"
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
    ) : null;

    const deviceSection = showDevice ? (
      <div className="flex flex-col gap-5">
        {/* City, Sound Effects & Performance */}
        <section aria-label="المدينة وأداء الجهاز" className="flex flex-col gap-2">
          <h2 className="px-1 font-title text-xs font-bold text-salat-accent flex items-center gap-1.5">
            <SpeedFeatherIcon className="w-4 h-4" aria-hidden={true} />
            <span>المدينة وأداء الجهاز</span>
          </h2>

          <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
            <button
              type="button"
              onClick={onOpenCityPicker}
              className="w-full px-4 py-3.5 min-h-[56px] flex items-center justify-between text-start hover:bg-salat-surface-soft transition-colors"
            >
              <span className="flex items-center gap-2.5 font-title text-sm font-semibold text-salat-text">
                <MihrabPinIcon className="w-[18px] h-[18px] text-salat-accent" aria-hidden={true} />
                <span>المدينة المختارة لحساب المواقيت</span>
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-salat-accent-glow">
                <span>{cityNameAr}</span>
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-sm font-semibold text-salat-text">
                  المؤثرات الصوتية داخل التطبيق
                </span>
                <span className="text-xs text-salat-muted">
                  صوت نقر خرز المسبحة ونغمة إتمام الذكر
                </span>
              </div>
              <ToggleSwitch
                checked={settings.uiSoundsEnabled}
                label="المؤثرات الصوتية داخل التطبيق"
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

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-sm font-semibold text-salat-text">
                  الوضع الخفيف للهواتف الضعيفة
                </span>
                <span className="text-xs text-salat-muted leading-relaxed">
                  يلغي الظلال والحركات الثقيلة لتسريع التطبيق وتخفيف استهلاك البطارية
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
                <span className="font-title text-sm font-semibold text-salat-text">
                  زر المسبحة العائم داخل التطبيق
                </span>
                <span className="text-xs text-salat-muted">
                  زر تسبيح سريع يظهر في الشاشات الأخرى للذكر بلمسة واحدة
                </span>
              </div>
              <ToggleSwitch
                checked={settings.floatingTasbihWidget}
                label="زر المسبحة العائم داخل التطبيق"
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

        {/* Home Screen Widgets */}
        <section aria-label="ويدجت الشاشة الرئيسية" className="flex flex-col gap-2">
          <h2 className="px-1 font-title text-xs font-bold text-salat-accent flex items-center gap-1.5">
            <WidgetMosaicIcon className="w-4 h-4" aria-hidden={true} />
            <span>ويدجت الشاشة الرئيسية</span>
          </h2>

          <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-title text-sm font-bold text-salat-text">
                  ويدجت المسبحة التفاعلي
                </span>
                <span className="text-xs text-salat-muted">
                  سبّح مباشرة من شاشة هاتفك الرئيسية بخرز دائري مع التصفير وتبديل الذكر
                </span>
              </div>
              <button
                type="button"
                onClick={() => handlePinWidget('tasbih')}
                className="shrink-0 rounded-xl bg-salat-accent text-salat-on-accent px-3.5 py-2 min-h-[44px] text-xs font-bold whitespace-nowrap active:scale-95 transition-transform"
              >
                إضافة
              </button>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-title text-sm font-semibold text-salat-text">
                  ويدجت مواقيت الصلاة الدائري
                </span>
                <span className="text-xs text-salat-muted">
                  يعرض الصلاة القادمة والوقت المتبقي على الشاشة الرئيسية
                </span>
              </div>
              <button
                type="button"
                onClick={() => handlePinWidget('prayer')}
                className="shrink-0 rounded-xl bg-salat-surface-alt border border-salat-border text-salat-text px-3.5 py-2 min-h-[44px] text-xs font-bold whitespace-nowrap active:scale-95 transition-transform"
              >
                إضافة
              </button>
            </div>

            {widgetHint && (
              <div className="px-4 py-2.5 bg-salat-accent/12 text-xs font-medium text-salat-accent-glow">
                {widgetHint}
              </div>
            )}
          </div>
        </section>

        {/* Android Native Background Permissions */}
        {isAndroidNative && (
          <section className="rounded-3xl bg-salat-surface border border-salat-border overflow-hidden">
            <button
              type="button"
              onClick={() => setPermissionsManualOpen(!isPermissionsOpen)}
              aria-expanded={isPermissionsOpen}
              className="w-full px-4 sm:px-5 py-4 min-h-[56px] flex items-center justify-between gap-3 text-start"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldSanctuaryIcon
                  className="w-[18px] h-[18px] text-salat-accent shrink-0"
                  aria-hidden={true}
                />
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-sm font-bold text-salat-text">
                    صلاحيات الأذان في الخلفية
                  </span>
                  <span className="text-xs text-salat-muted">
                    {allNativePermissionsGranted
                      ? 'جميع الصلاحيات مفعّلة ✓'
                      : 'مطلوب تفعيلها لعمل الأذان عند إغلاق الشاشة'}
                  </span>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-salat-muted shrink-0 transition-transform ${
                  isPermissionsOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {isPermissionsOpen && (
              <div className="divide-y divide-salat-divider border-t border-salat-divider">
                {[
                  {
                    label: 'إذن الإشعارات والأذان',
                    granted: hasNotifAccess,
                    onOpen: () => {
                      const native = (window as AndroidBridgeWindow).SalatNative;
                      if (native?.requestNotificationPermission) {
                        native.requestNotificationPermission();
                      } else {
                        void requestNotificationPermission().then((res) =>
                          setHasNotifAccess(res === 'granted')
                        );
                      }
                    },
                  },
                  {
                    label: 'إذن الظهور فوق التطبيقات',
                    granted: hasNativeOverlayAccess,
                    onOpen: () => (window as AndroidBridgeWindow).SalatNative?.openOverlaySettings?.(),
                  },
                  {
                    label: 'المنبهات الدقيقة للأذان',
                    granted: hasExactAlarmAccess,
                    onOpen: () =>
                      (window as AndroidBridgeWindow).SalatNative?.openExactAlarmSettings?.(),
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
                    className="px-4 sm:px-5 py-3 min-h-[52px] flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-semibold text-salat-text">{perm.label}</span>
                    {perm.granted ? (
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        مفعّل ✓
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={perm.onOpen}
                        className="px-3.5 py-2 min-h-[40px] rounded-xl bg-salat-accent text-salat-on-accent text-xs font-bold"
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

        {/* Auto-Update & Onboarding Replay */}
        <section aria-label="التحديث التلقائي وجولة الترحيب" className="flex flex-col gap-2">
          <div className="rounded-3xl bg-salat-surface border border-salat-border divide-y divide-salat-divider overflow-hidden">
            <div className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-sm font-bold text-salat-text">
                    تحديث التطبيق التلقائي
                  </span>
                  <span className="text-xs text-salat-muted tabular-nums">
                    الإصدار المثبّت: {nativeVerInfo?.versionName ?? 'نسخة الويب'}
                    {nativeVerInfo?.versionCode ? ` (بناء ${nativeVerInfo.versionCode})` : ''}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    const saved = saveGithubRepoLocal(githubRepoInput);
                    if (saved) setGithubRepoInput(saved);
                    setCheckingUpdate(true);
                    setUpdateStatusMessage(null);
                    void checkLatestGithubRelease(saved || undefined)
                      .then((res) => {
                        setUpdateCheckResult(res);
                        if (!res) {
                          setUpdateStatusMessage(
                            saved
                              ? 'تعذر العثور على إصدار منشور في المستودع بعد'
                              : 'أدخل اسم مستودع GitHub أدناه لتفعيل التحديث التلقائي'
                          );
                        } else if (!res.hasUpdate) {
                          setUpdateStatusMessage(`أنت تستخدم أحدث إصدار (${res.latestVersion}) ✓`);
                        } else {
                          setUpdateStatusMessage(`يتوفر إصدار جديد: ${res.latestVersion}`);
                        }
                      })
                      .finally(() => setCheckingUpdate(false));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-salat-surface-alt border border-salat-border px-3.5 py-2 min-h-[42px] text-xs font-bold text-salat-text hover:border-salat-accent transition-colors shrink-0 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-salat-accent ${checkingUpdate ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{checkingUpdate ? 'جارٍ الفحص...' : 'فحص التحديثات'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={githubRepoInput}
                  onChange={(e) => setGithubRepoInput(e.target.value)}
                  onBlur={() => {
                    const saved = saveGithubRepoLocal(githubRepoInput);
                    if (saved) setGithubRepoInput(saved);
                  }}
                  placeholder="username/salat-app"
                  aria-label="رابط أو اسم مستودع GitHub"
                  className="flex-1 min-w-0 rounded-xl bg-salat-surface-soft border border-salat-border px-3 py-2 min-h-[42px] text-xs text-salat-text placeholder:text-salat-muted/70 focus:outline-none focus:border-salat-accent"
                />
              </div>

              {updateStatusMessage && (
                <p className="text-xs font-medium text-salat-accent-glow">{updateStatusMessage}</p>
              )}

              {updateCheckResult?.hasUpdate && (
                <div className="rounded-2xl bg-salat-accent/10 border border-salat-accent/30 p-3 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-xs font-bold text-salat-text">
                      الإصدار {updateCheckResult.latestVersion} جاهز للتحميل
                    </span>
                    {updateCheckResult.sizeLabel && (
                      <span className="text-[11px] text-salat-muted tabular-nums">
                        الحجم: {updateCheckResult.sizeLabel}
                      </span>
                    )}
                    {apkInstallProgress?.status === 'downloading' && (
                      <span className="text-[11px] font-bold text-salat-accent tabular-nums">
                        جارٍ التحميل: {apkInstallProgress.progress}%
                      </span>
                    )}
                    {apkInstallProgress?.message && apkInstallProgress.status !== 'downloading' && (
                      <span className="text-[11px] text-salat-muted">
                        {apkInstallProgress.message}
                      </span>
                    )}
                  </div>

                  {isAndroidNative ? (
                    <button
                      type="button"
                      disabled={apkInstallProgress?.status === 'downloading'}
                      onClick={() => {
                        triggerHaptic('tap');
                        triggerNativeApkUpdate(
                          updateCheckResult.downloadUrl,
                          setApkInstallProgress
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-salat-accent text-salat-on-accent px-3.5 py-2 min-h-[42px] text-xs font-bold shrink-0 disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>تحديث الآن</span>
                    </button>
                  ) : (
                    <a
                      href={updateCheckResult.downloadUrl}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-salat-accent text-salat-on-accent px-3.5 py-2 min-h-[42px] text-xs font-bold shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>تنزيل APK</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            {onReplayOnboarding && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  onReplayOnboarding();
                }}
                className="w-full px-4 py-3.5 min-h-[54px] flex items-center justify-between text-start hover:bg-salat-surface-soft transition-colors"
              >
                <span className="font-title text-sm font-semibold text-salat-text">
                  إعادة فتح شاشات البداية وتفعيل الأذونات
                </span>
                <ChevronLeft className="w-4 h-4 text-salat-muted shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>
      </div>
    ) : null;

    return (
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 flex flex-col gap-5">
        {/* Header with Back button + Summary + Theme Toggle */}
        <header className="flex items-center justify-between gap-3 pb-3 border-b border-salat-divider">
          <div className="flex items-center gap-3 min-w-0">
            {onExitSettings && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  onExitSettings();
                }}
                aria-label="الرجوع والخروج من الإعدادات"
                className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-salat-surface-soft border border-salat-border text-salat-text hover:bg-salat-surface-alt active:scale-95 transition-transform shrink-0"
              >
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <div className="flex flex-col gap-0.5 min-w-0">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold text-salat-text leading-tight">
                الإعدادات
              </h1>
              <p className="text-xs text-salat-muted truncate">
                {cityNameAr} · {activeVoiceLabel} ·{' '}
                {settings.liteMode ? 'الوضع الخفيف' : 'الوضع القياسي'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              uiSounds.playSoftTap();
              onToggleTheme();
            }}
            aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
            className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-salat-surface-soft border border-salat-border text-salat-accent-glow shrink-0 active:scale-95 transition-transform"
          >
            {theme === 'dark' ? (
              <SunRadiantIcon className="w-[18px] h-[18px]" aria-hidden={true} />
            ) : (
              <CrescentMoonIcon className="w-[18px] h-[18px]" aria-hidden={true} />
            )}
          </button>
        </header>

        {/* Fast Category Filter Bar */}
        <nav
          aria-label="أقسام الإعدادات"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {SETTINGS_CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  triggerHaptic('tap');
                  uiSounds.playSoftTap();
                  setActiveCategory(cat.id);
                }}
                className={`px-3.5 py-2.5 min-h-[44px] rounded-2xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                  isActive
                    ? 'bg-salat-accent text-salat-on-accent'
                    : 'bg-salat-surface-soft border border-salat-border text-salat-muted hover:text-salat-text'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </nav>

        {/* Filtered Focused View vs. Full Overview */}
        {isFiltered ? (
          <div className="w-full max-w-3xl mx-auto flex flex-col gap-5">
            {adhanSection}
            {appearanceSection}
            {sunnahSection}
            {deviceSection}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 flex flex-col gap-5">
              {adhanSection}
              {sunnahSection}
            </div>
            <div className="lg:col-span-5 flex flex-col gap-5">
              {appearanceSection}
              {deviceSection}
            </div>
          </div>
        )}
      </div>
    );
  }
);

SettingsScreen.displayName = 'SettingsScreen';
