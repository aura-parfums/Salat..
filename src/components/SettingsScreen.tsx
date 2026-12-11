import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import { adhanAudio } from '../utils/adhanAudio';
import {
  deleteCustomAdhanRecord,
  fileToBase64Payload,
  loadCustomAdhanRecord,
  saveCustomAdhanBlob,
} from '../utils/customAdhanDb';

interface SettingsScreenProps {
  settings: SalatSettings;
  cityNameAr: string;
  theme: 'dark' | 'light';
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

export const SettingsScreen: React.FC<SettingsScreenProps> = React.memo(({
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
        if (native.hasDndAccess) {
          setHasNativeDndAccess(Boolean(native.hasDndAccess()));
        }
        if (native.hasOverlayAccess) {
          setHasNativeOverlayAccess(Boolean(native.hasOverlayAccess()));
        }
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

  return (
    <div className="w-full max-w-3xl mx-auto px-5 pt-6 pb-28 flex flex-col gap-6">
      {/* Screen Header */}
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-2xl font-bold text-[#191C23] dark:text-[#F5F6FA]">
          الإعدادات
        </h1>
        <p className="text-xs sm:text-sm text-[#504537] dark:text-[#A9ABB4]">
          اختر بين التركيز المطلق أو التذكير المتكرر، وخصّص صوت المؤذن والسنن
        </p>
      </header>

      {/* 0. Prayer Reminder Mode: Strict Lock (Default) vs Repeat Reminder */}
      <section
        className="flex flex-col gap-2.5 animate-stagger-rise"
        style={{ '--stagger-index': 0 } as React.CSSProperties}
      >
        <div className="flex items-center gap-2">
          <BellRing className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
          <h2 className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
            أسلوب التذكير بالصلاة
          </h2>
        </div>

        <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-4 flex flex-col gap-3">
          <div className="flex flex-col gap-2">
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
                  className={`w-full text-start rounded-xl border p-3.5 flex items-start gap-3 transition-colors ${
                    isActive
                      ? 'bg-[#F4B858]/14 border-[#F4B858] text-[#191C23] dark:text-[#F5F6FA]'
                      : 'bg-[#ECEDF8]/70 dark:bg-[#10131A]/75 border-[#D4C4B1]/60 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4]'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-[#F4B858] border-[#F4B858] text-[#281800]'
                        : 'border-[#D4C4B1] dark:border-[#2A2E37]'
                    }`}
                  >
                    {isActive && <Check className="w-3 h-3 stroke-[3] animate-check-pop" aria-hidden="true" />}
                  </span>

                  <div className="flex-1 flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive
                            ? 'text-[#805600] dark:text-[#F4B858]'
                            : 'text-[#504537] dark:text-[#A9ABB4]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
                        {option.title}
                      </span>
                    </div>
                    <p className="text-xs text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                      {option.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <AnimatePresence initial={false}>
            {settings.reminderMode === 'repeat_reminder' && (
              <motion.div
                key="repeat-reminder-interval"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="pt-3 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                      تكرار التذكير كل:
                    </span>
                    <span className="text-xs text-[#805600] dark:text-[#F4B858] tabular-nums">
                      {settings.repeatReminderMinutes} {settings.repeatReminderMinutes <= 10 ? 'دقائق' : 'دقيقة'}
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
                          className={`relative py-2 px-1 rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                            active
                              ? 'text-[#281800]'
                              : 'text-[#504537] dark:text-[#A9ABB4]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="settings-repeat-mins-pill"
                              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-lg bg-[#F4B858]"
                            />
                          )}
                          <span className="relative z-10">{mins} د</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* 1. Muezzin Voice Selector + Custom Device Upload */}
      <section
        className="flex flex-col gap-2.5 animate-stagger-rise"
        style={{ '--stagger-index': 1 } as React.CSSProperties}
      >
        <div className="flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
          <h2 className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
            صوت المؤذن
          </h2>
        </div>

        <div className="flex flex-col divide-y divide-[#D4C4B1]/60 dark:divide-[#2A2E37] rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] overflow-hidden">
          {ADHAN_VOICES.map((voice) => {
            const isSelected = settings.adhanVoiceId === voice.id;
            const isPreviewing = previewingId === voice.id;
            return (
              <div
                key={voice.id}
                className={`flex items-center justify-between gap-2 px-4 py-3.5 transition-colors ${
                  isSelected ? 'bg-[#F4B858]/10' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, adhanVoiceId: voice.id })
                  }
                  className="flex-1 flex items-center gap-3 text-start min-h-[42px]"
                >
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-[#F4B858] border-[#F4B858] text-[#281800]'
                        : 'border-[#D4C4B1] dark:border-[#2A2E37]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3] animate-check-pop" aria-hidden="true" />}
                  </span>
                  <div className="flex flex-col">
                    <span className="font-title text-sm font-semibold">{voice.nameAr}</span>
                    <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4]">
                      {voice.subtitleAr}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void handlePreviewVoice(voice.id)}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 min-h-[36px] text-xs font-semibold transition-colors shrink-0 ${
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

          {/* Custom Muezzin Audio from User's Device */}
          <div
            className={`px-4 py-4 flex flex-col gap-3 transition-colors ${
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
                className="flex-1 flex items-center gap-3 text-start min-h-[42px]"
              >
                <span
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                    settings.adhanVoiceId === 'custom' && hasCustomFile
                      ? 'bg-[#F4B858] border-[#F4B858] text-[#281800]'
                      : 'border-[#D4C4B1] dark:border-[#2A2E37]'
                  }`}
                >
                  {settings.adhanVoiceId === 'custom' && hasCustomFile && (
                    <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                  )}
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-sm font-semibold">
                    صوت أذان من جهازي
                  </span>
                  <span className="text-[11px] text-[#504537] dark:text-[#A9ABB4] truncate max-w-[210px] sm:max-w-xs">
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
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 min-h-[36px] text-xs font-semibold transition-colors ${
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
                      className="inline-flex items-center justify-center rounded-xl w-9 h-9 bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/70 dark:border-[#2A2E37] text-[#504537] dark:text-[#A9ABB4] hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={isSavingCustom}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 min-h-[36px] bg-[#2D3038] dark:bg-[#F2ECE4] text-[#EFF0FA] dark:text-[#141619] text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSavingCustom ? 'جارٍ الحفظ...' : hasCustomFile ? 'تبديل' : 'اختر صوتاً'}</span>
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
              <p className="text-xs text-[#805600] dark:text-[#FFD9A3]">
                {customStatusMsg}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 2. Progressive Volume Fade-In ("تدرّج الصوت") */}
      <section
        className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-4 flex flex-col gap-3 animate-stagger-rise"
        style={{ '--stagger-index': 2 } as React.CSSProperties}
      >
        <div className="flex flex-col gap-1">
          <h2 className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
            تدرّج صوت الأذان (صوت تصاعدي هادئ)
          </h2>
          <p className="text-xs text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
            يبدأ الأذان بصوت خافت ولطيف ويرتفع تدريجياً خلال 10 ثوانٍ حتى يصل للمستوى الكامل،
            فلا يفزعك فجأة أثناء النوم.
          </p>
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
                className={`relative py-2 px-2 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'text-[#281800]'
                    : 'text-[#504537] dark:text-[#A9ABB4]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-fadein-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-[#F4B858]"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Pre-Adhan, Last Third of Night & Friday Reminders */}
      <section
        className="flex flex-col gap-2.5 animate-stagger-rise"
        style={{ '--stagger-index': 3 } as React.CSSProperties}
      >
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
          <h2 className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
            التنبيهات الاستباقية والسنن
          </h2>
        </div>

        <div className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-4 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">تنبيه قبل دخول وقت الصلاة</span>
              <span className="text-xs text-[#805600] dark:text-[#F4B858]">للاستعداد والوضوء</span>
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
                    className={`relative py-2 px-2 rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                      active
                        ? 'text-[#281800]'
                        : 'text-[#504537] dark:text-[#A9ABB4]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-preadhan-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-[#F4B858]"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Moon className="w-4 h-4 text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0" aria-hidden="true" />
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold">تنبيه الثلث الأخير من الليل</span>
                <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                  {lastThirdNightTimeFormatted
                    ? `قيام الليل والسحر · يبدأ الساعة ${lastThirdNightTimeFormatted}`
                    : 'تذكير يومي بوقت السحر والوتر'}
                </span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.lastThirdNightEnabled}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  lastThirdNightEnabled: !settings.lastThirdNightEnabled,
                })
              }
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                settings.lastThirdNightEnabled
                  ? 'bg-[#F4B858]'
                  : 'bg-[#D4C4B1] dark:bg-[#2A2E37]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out will-change-transform ${
                  settings.lastThirdNightEnabled ? '-translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="pt-3 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">تذكيرات يوم الجمعة</span>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                سورة الكهف صباحاً وساعة الاستجابة قبل المغرب
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.fridayRemindersEnabled}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  fridayRemindersEnabled: !settings.fridayRemindersEnabled,
                })
              }
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                settings.fridayRemindersEnabled
                  ? 'bg-[#F4B858]'
                  : 'bg-[#D4C4B1] dark:bg-[#2A2E37]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out will-change-transform ${
                  settings.fridayRemindersEnabled ? '-translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="pt-3 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">صيام الاثنين والخميس والأيام البيض</span>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                تذكير عشية الصيام وقبل الفجر لصيام السنة (١٣–١٥ هـ والاثنين والخميس)
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.sunnahFastingEnabled}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  sunnahFastingEnabled: !settings.sunnahFastingEnabled,
                })
              }
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                settings.sunnahFastingEnabled
                  ? 'bg-[#F4B858]'
                  : 'bg-[#D4C4B1] dark:bg-[#2A2E37]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out will-change-transform ${
                  settings.sunnahFastingEnabled ? '-translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* 4. Auto DND During Prayer */}
      <section
        className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] p-4 flex flex-col gap-3 animate-stagger-rise"
        style={{ '--stagger-index': 4 } as React.CSSProperties}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <VolumeX className="w-4 h-4 text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-sm font-bold">وضع الصمت التلقائي أثناء الصلاة</span>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                يكتم إشعارات ورنين الهاتف في أندرويد عند دخول الصلاة ثم يعيده تلقائياً
              </span>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.autoDndEnabled}
            onClick={handleToggleAutoDnd}
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              settings.autoDndEnabled
                ? 'bg-[#F4B858]'
                : 'bg-[#D4C4B1] dark:bg-[#2A2E37]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out will-change-transform ${
                settings.autoDndEnabled ? '-translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <AnimatePresence initial={false}>
          {settings.autoDndEnabled && (
            <motion.div
              key="auto-dnd-duration"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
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
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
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
                      className="px-3 py-1.5 rounded-lg bg-[#2D3038] dark:bg-[#F2ECE4] text-[#EFF0FA] dark:text-[#141619] text-xs font-semibold"
                    >
                      منح صلاحية الصمت
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* 5. Android Background Overlay & Lock Screen Permissions (Collapsible when granted) */}
      {isAndroidNative && (
        <section
          className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] overflow-hidden animate-stagger-rise"
          style={{ '--stagger-index': 5 } as React.CSSProperties}
        >
          <button
            type="button"
            onClick={() => setPermissionsManualOpen(!isPermissionsOpen)}
            aria-expanded={isPermissionsOpen}
            className="w-full p-4 flex items-center justify-between gap-3 text-start hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027] transition-colors"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0" aria-hidden="true" />
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 className="font-title text-sm font-bold text-[#191C23] dark:text-[#F5F6FA]">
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
              {allNativePermissionsGranted ? (
                <span className="rounded-xl bg-emerald-500/12 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  مكتمل
                </span>
              ) : (
                <span className="rounded-xl bg-[#F4B858]/18 border border-[#F4B858]/40 px-2.5 py-1 text-[11px] font-semibold text-[#805600] dark:text-[#FFD9A3]">
                  مطلوب تفعيل
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 text-[#504537] dark:text-[#A9ABB4] transition-transform duration-200 ${
                  isPermissionsOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </div>
          </button>

          <AnimatePresence initial={false}>
            {isPermissionsOpen && (
              <motion.div
                key="native-permissions-panel"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4 pt-1 flex flex-col gap-2 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37]">
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3 py-2.5">
                    <span className="text-xs font-semibold">إذن الظهور فوق التطبيقات</span>
                    {hasNativeOverlayAccess ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        مفعّل ✓
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          (window as AndroidBridgeWindow).SalatNative?.openOverlaySettings?.();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#F4B858] text-[#281800] text-xs font-semibold"
                      >
                        تفعيل الآن
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3 py-2.5">
                    <span className="text-xs font-semibold">المنبهات الدقيقة للأذان</span>
                    {hasExactAlarmAccess ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        مفعّل ✓
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          (window as AndroidBridgeWindow).SalatNative?.openExactAlarmSettings?.();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#F4B858] text-[#281800] text-xs font-semibold"
                      >
                        تفعيل الآن
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3 py-2.5">
                    <span className="text-xs font-semibold">استثناء تحسين البطارية</span>
                    {hasBatteryExemption ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        مفعّل ✓
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          (window as AndroidBridgeWindow).SalatNative?.openBatteryOptimizationSettings?.();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#F4B858] text-[#281800] text-xs font-semibold"
                      >
                        تفعيل الآن
                      </button>
                    )}
                  </div>

                  {!hasNativeFullScreenAccess && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1]/60 dark:border-[#2A2E37] px-3 py-2.5">
                      <span className="text-xs font-semibold">إذن الظهور على شاشة القفل</span>
                      <button
                        type="button"
                        onClick={() => {
                          (window as AndroidBridgeWindow).SalatNative?.openFullScreenIntentSettings?.();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#F4B858] text-[#281800] text-xs font-semibold"
                      >
                        تفعيل الآن
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* 6. City & Appearance Shortcut */}
      <section
        className="rounded-2xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1]/85 dark:border-[#2A2E37] divide-y divide-[#D4C4B1]/55 dark:divide-[#2A2E37] overflow-hidden animate-stagger-rise"
        style={{ '--stagger-index': 6 } as React.CSSProperties}
      >
        <button
          type="button"
          onClick={onOpenCityPicker}
          className="w-full px-4 py-3.5 flex items-center justify-between text-start hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
            <span className="text-sm font-semibold">المدينة المختارة</span>
          </div>
          <span className="text-xs font-medium text-[#805600] dark:text-[#FFD9A3]">
            {cityNameAr}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full px-4 py-3.5 flex items-center justify-between text-start hover:bg-[#ECEDF8]/70 dark:hover:bg-[#1D2027] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
            )}
            <span className="text-sm font-semibold">مظهر التطبيق</span>
          </div>
          <span className="text-xs font-medium text-[#504537] dark:text-[#A9ABB4]">
            {theme === 'dark' ? 'الوضع الليلي' : 'الوضع النهاري'}
          </span>
        </button>

        <div className="w-full px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Volume2 className="w-4 h-4 text-[#805600] dark:text-[#F4B858] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">المؤثرات الصوتية الأنيقة</span>
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                صوت نقر المسبحة الهادئ ونغمة لطيفة عند إتمام الأذكار والصلوات
              </span>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.uiSoundsEnabled}
            onClick={() => {
              const nextVal = !settings.uiSoundsEnabled;
              triggerHaptic('tap');
              onUpdateSettings({ ...settings, uiSoundsEnabled: nextVal });
              if (nextVal) {
                uiSounds.setEnabled(true);
                uiSounds.playTasbihCycleChime();
              }
            }}
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              settings.uiSoundsEnabled
                ? 'bg-[#F4B858]'
                : 'bg-[#D4C4B1] dark:bg-[#2A2E37]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out will-change-transform ${
                settings.uiSoundsEnabled ? '-translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>
    </div>
  );
});
