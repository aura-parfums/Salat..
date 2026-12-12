import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  ChevronDown,
  Lock,
  MapPin,
  Moon,
  Pause,
  Play,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
import { CelestialPeriod, MOSQUE_IMAGES } from '../utils/prayerService';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { adhanAudio } from '../utils/adhanAudio';
import {
  deleteCustomAdhanRecord,
  fileToBase64Payload,
  loadCustomAdhanRecord,
  saveCustomAdhanBlob,
} from '../utils/customAdhanDb';
import { SanctuaryHeroBanner } from './SanctuaryHeroBanner';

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

const MAX_CUSTOM_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB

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
      checked ? 'bg-[#F4B858]' : 'bg-[#D4C4B1] dark:bg-[#2A2E37]'
    }`}
  >
    <span
      className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150 ease-out ${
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
    celestialPeriod = 'night',
    heroImageSrc = MOSQUE_IMAGES.night,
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
          // Ignore bridge read failure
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
      if (!started) {
        setPreviewingId(null);
      }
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
            // Keep web/PWA copy even if native sync throws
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

    const activeVoiceLabel =
      settings.adhanVoiceId === 'custom'
        ? settings.customVoiceName || 'صوت مخصص'
        : ADHAN_VOICES.find((v) => v.id === settings.adhanVoiceId)?.nameAr ?? 'المؤذن الافتراضي';

    const GeneralPreferencesCard = (
      <section
        aria-label="المدينة والمظهر والمؤثرات الصوتية"
        className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] divide-y divide-[#D4C4B1]/55 dark:divide-[#2A2E37] overflow-hidden"
      >
        <button
          type="button"
          onClick={onOpenCityPicker}
          className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between text-start hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
            <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
              المدينة المختارة
            </span>
          </div>
          <span className="text-xs font-semibold text-[#805600] dark:text-[#FFD9A3]">
            {cityNameAr}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between text-start hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
            )}
            <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
              مظهر التطبيق
            </span>
          </div>
          <span className="text-xs font-medium text-[#504537] dark:text-[#A9ABB4]">
            {theme === 'dark' ? 'الوضع الليلي' : 'الوضع النهاري'}
          </span>
        </button>

        <div className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Volume2
              className="w-4 h-4 text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                المؤثرات الصوتية الأنيقة
              </span>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                صوت نقر المسبحة الهادئ ونغمة لطيفة عند الإتمام
              </span>
            </div>
          </div>

          <ToggleSwitch
            checked={settings.uiSoundsEnabled}
            label="المؤثرات الصوتية الأنيقة"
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
      </section>
    );

    return (
      <div className="w-full max-w-6xl mx-auto lg:px-6 lg:py-8 pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-8 items-start">
          {/* Column 1: Atmospheric Sanctuary Hero Summary (Matching HomeScreen) */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <SanctuaryHeroBanner
              celestialPeriod={celestialPeriod}
              heroImageSrc={heroImageSrc}
              ariaLabel="إعدادات الصلاة والأذان"
              topStart={
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onOpenCityPicker();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] px-3.5 py-2 min-h-[44px] text-xs font-medium transition-transform duration-100 active:scale-[0.95] hover:border-[#F4B858]/40"
                >
                  <MapPin className="w-4 h-4 text-[#F4B858] shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{cityNameAr}</span>
                </button>
              }
              topEnd={
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    uiSounds.playSoftTap();
                    onToggleTheme();
                  }}
                  aria-label={
                    theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'
                  }
                  className="inline-flex items-center justify-center rounded-full bg-[#10131A]/75 border border-white/15 text-[#F5F6FA] min-w-[44px] min-h-[44px] transition-transform duration-100 active:scale-[0.95] hover:border-[#F4B858]/40"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#FFD9A3]" aria-hidden="true" />
                  )}
                </button>
              }
            >
              <div className="flex flex-col items-center text-center gap-1.5 pt-1 pb-1 w-full">
                <span className="font-title text-sm font-semibold text-[#FFD9A3] [text-shadow:0_1px_6px_rgba(0,0,0,0.75)]">
                  تخصيص التذكير والأذان والسنن
                </span>
                <h1 className="font-display text-[30px] sm:text-[34px] leading-tight font-bold text-[#F5F6FA] [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
                  الإعدادات
                </h1>
                <p className="text-xs text-[#D6D8E0] [text-shadow:0_1px_6px_rgba(0,0,0,0.8)] tabular-nums">
                  {settings.reminderMode === 'strict_lock'
                    ? 'التركيز المطلق (قفل الشاشة)'
                    : `التذكير المتكرر (كل ${settings.repeatReminderMinutes} د)`}{' '}
                  · {activeVoiceLabel}
                </p>
              </div>
            </SanctuaryHeroBanner>

            <div className="hidden lg:block">{GeneralPreferencesCard}</div>
          </div>

          {/* Column 2: Clean Sanctuary Preference Groups with Hairline Dividers */}
          <div className="lg:col-span-7 flex flex-col gap-5 px-5 lg:px-0">
            {/* 1. Reminder Mode Sanctuary Group */}
            <section
              aria-label="أسلوب التذكير بالصلاة"
              className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-4 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37] flex items-center gap-2">
                <BellRing className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  أسلوب التذكير بالصلاة
                </h2>
              </div>

              <div className="p-3 sm:p-4 flex flex-col gap-2.5">
                {(
                  [
                    {
                      id: 'strict_lock' as PrayerReminderMode,
                      title: 'التركيز المطلق (قفل الشاشة)',
                      desc: 'يقفل الشاشة تلقائياً عند الأذان ولا يُفتح إلا بعد التأكيد والقَسَم بأداء الصلاة.',
                      icon: Lock,
                    },
                    {
                      id: 'repeat_reminder' as PrayerReminderMode,
                      title: 'التذكير المتكرر (بدون قفل الهاتف)',
                      desc: 'يترك الهاتف مفتوحاً تماماً ويرسل إشعاراً متكرراً لتذكيرك حتى تؤكد أداء الصلاة.',
                      icon: BellRing,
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
                      className={`w-full text-start rounded-2xl border p-4 flex items-start gap-3 transition-colors duration-100 ${
                        isActive
                          ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F2ECE4] dark:text-[#141619] border-[#F4B858]/70 shadow-sm'
                          : 'bg-[#ECEDF8]/70 dark:bg-[#10131A]/75 border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[#F4B858] border-[#F4B858] text-[#281800]'
                            : 'border-[#D4C4B1] dark:border-[#343946]'
                        }`}
                      >
                        {isActive && <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />}
                      </span>

                      <div className="flex-1 flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <Icon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive
                                ? 'text-[#F4B858] dark:text-[#805600]'
                                : 'text-[#805600] dark:text-[#A9ABB4]'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={`font-title text-sm font-bold ${
                              isActive
                                ? 'text-[#EFF0FA] dark:text-[#141619]'
                                : 'text-[#191C23] dark:text-[#F5F6FA]'
                            }`}
                          >
                            {option.title}
                          </span>
                        </div>
                        <p
                          className={`text-xs leading-relaxed ${
                            isActive
                              ? 'text-[#EFF0FA]/80 dark:text-[#141619]/80'
                              : 'text-[#504537] dark:text-[#A9ABB4]'
                          }`}
                        >
                          {option.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}

                {settings.reminderMode === 'repeat_reminder' && (
                  <div className="pt-3 mt-1 border-t border-[#D4C4B1]/55 dark:border-[#2A2E37] flex flex-col gap-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                        تكرار التذكير كل:
                      </span>
                      <span className="text-xs font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                        {settings.repeatReminderMinutes}{' '}
                        {settings.repeatReminderMinutes <= 10 ? 'دقائق' : 'دقيقة'}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                      {([5, 10, 15, 20, 30] as RepeatReminderMinutes[]).map((mins) => {
                        const active = settings.repeatReminderMinutes === mins;
                        return (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => {
                              triggerHaptic('tap');
                              onUpdateSettings({ ...settings, repeatReminderMinutes: mins });
                            }}
                            className={`py-2 min-h-[38px] px-1 rounded-lg text-xs font-bold transition-colors tabular-nums ${
                              active
                                ? 'bg-[#F4B858] text-[#281800]'
                                : 'text-[#504537] dark:text-[#A9ABB4]'
                            }`}
                          >
                            {mins} د
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 2. Muezzin Voices + Progressive Volume Fade-In */}
            <section
              aria-label="صوت المؤذن وتدرّج الصوت"
              className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-4 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37] flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  صوت المؤذن وتدرّج الصوت
                </h2>
              </div>

              <div className="flex flex-col divide-y divide-[#D4C4B1]/55 dark:divide-[#2A2E37]">
                {ADHAN_VOICES.map((voice) => {
                  const isSelected = settings.adhanVoiceId === voice.id;
                  const isPreviewing = previewingId === voice.id;
                  return (
                    <div
                      key={voice.id}
                      className={`flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 transition-colors ${
                        isSelected ? 'bg-[#F4B858]/10' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, adhanVoiceId: voice.id })}
                        className="flex-1 flex items-center gap-3 text-start min-h-[44px]"
                      >
                        <span
                          className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[#F4B858] border-[#F4B858] text-[#281800]'
                              : 'border-[#D4C4B1] dark:border-[#343946]'
                          }`}
                        >
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                          )}
                        </span>
                        <div className="flex flex-col">
                          <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                            {voice.nameAr}
                          </span>
                          <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">
                            {voice.subtitleAr}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handlePreviewVoice(voice.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 min-h-[40px] text-xs font-bold transition-colors shrink-0 ${
                          isPreviewing
                            ? 'bg-[#F4B858] text-[#281800]'
                            : 'bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/70 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA]'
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

                {/* Custom Muezzin Upload */}
                <div
                  className={`px-4 sm:px-5 py-4 flex flex-col gap-3 transition-colors ${
                    settings.adhanVoiceId === 'custom' ? 'bg-[#F4B858]/10' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!hasCustomFile}
                      onClick={() => {
                        if (hasCustomFile) {
                          onUpdateSettings({ ...settings, adhanVoiceId: 'custom' });
                        } else {
                          fileInputRef.current?.click();
                        }
                      }}
                      className="flex-1 flex items-center gap-3 text-start min-h-[44px]"
                    >
                      <span
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                          settings.adhanVoiceId === 'custom' && hasCustomFile
                            ? 'bg-[#F4B858] border-[#F4B858] text-[#281800]'
                            : 'border-[#D4C4B1] dark:border-[#343946]'
                        }`}
                      >
                        {settings.adhanVoiceId === 'custom' && hasCustomFile && (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                        )}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                          صوت أذان من جهازي
                        </span>
                        <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4] truncate max-w-[200px] sm:max-w-xs">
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
                            className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 min-h-[40px] text-xs font-bold transition-colors ${
                              previewingId === 'custom'
                                ? 'bg-[#F4B858] text-[#281800]'
                                : 'bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/70 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA]'
                            }`}
                          >
                            {previewingId === 'custom' ? (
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

                          <button
                            type="button"
                            onClick={() => void handleRemoveCustomVoice()}
                            aria-label="حذف صوت الأذان المخصص"
                            className="inline-flex items-center justify-center rounded-xl w-10 h-10 bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/70 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4] hover:text-red-500"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={isSavingCustom}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 min-h-[40px] bg-[#2D3038] dark:bg-[#F2ECE4] text-[#EFF0FA] dark:text-[#141619] text-xs font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isSavingCustom ? 'جارٍ الحفظ...' : hasCustomFile ? 'تبديل' : 'اختر صوتاً'}
                        </span>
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

                {/* Fade-In Setting */}
                <div className="px-4 sm:px-5 py-4 flex flex-col gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                      تدرّج صوت الأذان (صوت تصاعدي هادئ)
                    </span>
                    <span className="text-xs text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                      يرتفع الصوت تدريجياً خلال 10 ثوانٍ حتى يصل للمستوى الكامل فلا يفزعك أثناء النوم.
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                    {(
                      [
                        { id: 'off', label: 'مباشر' },
                        { id: 'fajr', label: 'للفجر فقط' },
                        { id: 'all', label: 'لكل الصلوات' },
                      ] as Array<{ id: FadeInMode; label: string }>
                    ).map((opt) => {
                      const active = settings.fadeInMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, fadeInMode: opt.id })}
                          className={`py-2 min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors ${
                            active
                              ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F4B858] dark:text-[#281800]'
                              : 'text-[#504537] dark:text-[#A9ABB4]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* 3. Pre-Adhan, Sunnah & Auto DND */}
            <section
              aria-label="التنبيهات الاستباقية والسنن والصمت التلقائي"
              className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-4 border-b border-[#D4C4B1]/60 dark:border-[#2A2E37] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                  التنبيهات الاستباقية والسنن
                </h2>
              </div>

              <div className="flex flex-col divide-y divide-[#D4C4B1]/55 dark:divide-[#2A2E37]">
                <div className="px-4 sm:px-5 py-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      تنبيه قبل دخول وقت الصلاة
                    </span>
                    <span className="text-xs text-[#805600] dark:text-[#F4B858]">
                      للاستعداد والوضوء
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37]">
                    {(
                      [
                        { val: 0, label: 'إيقاف' },
                        { val: 10, label: 'قبل 10 د' },
                        { val: 15, label: 'قبل 15 د' },
                      ] as Array<{ val: PreAdhanMinutes; label: string }>
                    ).map((opt) => {
                      const active = settings.preAdhanMinutes === opt.val;
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ ...settings, preAdhanMinutes: opt.val })
                          }
                          className={`py-2 min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors tabular-nums ${
                            active
                              ? 'bg-[#2D3038] text-[#EFF0FA] dark:bg-[#F4B858] dark:text-[#281800]'
                              : 'text-[#504537] dark:text-[#A9ABB4]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Moon
                      className="w-4 h-4 text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                        تنبيه الثلث الأخير من الليل
                      </span>
                      <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                        {lastThirdNightTimeFormatted
                          ? `قيام الليل والسحر · يبدأ الساعة ${lastThirdNightTimeFormatted}`
                          : 'تذكير يومي بوقت السحر والوتر'}
                      </span>
                    </div>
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

                <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      تذكيرات يوم الجمعة
                    </span>
                    <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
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

                <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      صيام الاثنين والخميس والأيام البيض
                    </span>
                    <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                      تذكير عشية الصيام وقبل الفجر لصيام السنة (١٣–١٥ هـ)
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

                {/* Auto DND Row */}
                <div className="px-4 sm:px-5 py-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <VolumeX
                        className="w-4 h-4 text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                          وضع الصمت التلقائي أثناء الصلاة
                        </span>
                        <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                          يكتم إشعارات ورنين الهاتف عند دخول الصلاة ثم يعيده تلقائياً
                        </span>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.autoDndEnabled}
                      label="وضع الصمت التلقائي أثناء الصلاة"
                      onToggle={handleToggleAutoDnd}
                    />
                  </div>

                  {settings.autoDndEnabled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37]">
                      <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">مدة الصمت:</span>
                      <div className="flex items-center gap-1.5">
                        {([15, 20] as AutoDndMinutes[]).map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() =>
                              onUpdateSettings({ ...settings, autoDndMinutes: mins })
                            }
                            className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold tabular-nums transition-colors ${
                              settings.autoDndMinutes === mins
                                ? 'bg-[#F4B858] text-[#281800]'
                                : 'bg-[#ECEDF8] dark:bg-[#10131A] text-[#504537] dark:text-[#A9ABB4]'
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
                            className="px-3.5 py-2 min-h-[38px] rounded-xl bg-[#2D3038] dark:bg-[#F2ECE4] text-[#EFF0FA] dark:text-[#141619] text-xs font-bold"
                          >
                            منح صلاحية الصمت
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 4. Android Background Overlay & Lock Screen Permissions */}
            {isAndroidNative && (
              <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPermissionsManualOpen(!isPermissionsOpen)}
                  aria-expanded={isPermissionsOpen}
                  className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-start hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027] transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ShieldCheck
                      className="w-4 h-4 text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <h2 className="font-title text-sm sm:text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
                        ظهور شاشة الأذان والتذكير خارج التطبيق
                      </h2>
                      <p className="text-xs text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                        {allNativePermissionsGranted
                          ? 'جميع صلاحيات الأندرويد المطلوبة مفعّلة ✓'
                          : 'صلاحيات مهمة ليصل الأذان أثناء إغلاق الشاشة'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-bold ${
                        allNativePermissionsGranted
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#805600] dark:text-[#FFD9A3]'
                      }`}
                    >
                      {allNativePermissionsGranted ? 'مكتمل ✓' : 'مطلوب تفعيل'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#504537] dark:text-[#A9ABB4] transition-transform duration-150 ${
                        isPermissionsOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                </button>

                {isPermissionsOpen && (
                  <div className="px-4 sm:px-5 pb-4 pt-2 flex flex-col gap-2 border-t border-[#D4C4B1]/55 dark:border-[#2A2E37]">
                    <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[48px]">
                      <span className="text-xs font-semibold">إذن الظهور فوق التطبيقات</span>
                      {hasNativeOverlayAccess ? (
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          مفعّل ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            (window as AndroidBridgeWindow).SalatNative?.openOverlaySettings?.();
                          }}
                          className="px-3.5 py-2 min-h-[36px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-bold"
                        >
                          تفعيل الآن
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[48px]">
                      <span className="text-xs font-semibold">المنبهات الدقيقة للأذان</span>
                      {hasExactAlarmAccess ? (
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          مفعّل ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            (window as AndroidBridgeWindow).SalatNative?.openExactAlarmSettings?.();
                          }}
                          className="px-3.5 py-2 min-h-[36px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-bold"
                        >
                          تفعيل الآن
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[48px]">
                      <span className="text-xs font-semibold">استثناء تحسين البطارية</span>
                      {hasBatteryExemption ? (
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          مفعّل ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            (
                              window as AndroidBridgeWindow
                            ).SalatNative?.openBatteryOptimizationSettings?.();
                          }}
                          className="px-3.5 py-2 min-h-[36px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-bold"
                        >
                          تفعيل الآن
                        </button>
                      )}
                    </div>

                    {!hasNativeFullScreenAccess && (
                      <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[48px]">
                        <span className="text-xs font-semibold">إذن الظهور على شاشة القفل</span>
                        <button
                          type="button"
                          onClick={() => {
                            (
                              window as AndroidBridgeWindow
                            ).SalatNative?.openFullScreenIntentSettings?.();
                          }}
                          className="px-3.5 py-2 min-h-[36px] rounded-xl bg-[#F4B858] text-[#281800] text-xs font-bold"
                        >
                          تفعيل الآن
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Mobile City / Theme / Sound Preferences */}
            <div className="lg:hidden">{GeneralPreferencesCard}</div>
          </div>
        </div>
      </div>
    );
  }
);

SettingsScreen.displayName = 'SettingsScreen';
