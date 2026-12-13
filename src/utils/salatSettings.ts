import { AZAN_AUDIO_URL } from './adhanAudio';
import { getCustomAdhanObjectUrl } from './customAdhanDb';
import { uiSounds } from './uiSounds';

export type AdhanVoiceId = 'default' | 'makkah' | 'madinah' | 'afasy' | 'custom';
export type FadeInMode = 'off' | 'fajr' | 'all';
export type PreAdhanMinutes = 0 | 10 | 15;
export type AutoDndMinutes = 15 | 20;
export type PrayerReminderMode = 'app_blocker' | 'strict_lock' | 'repeat_reminder';
export type RepeatReminderMinutes = 5 | 10 | 15 | 20 | 30;

export interface SalatSettings {
  adhanVoiceId: AdhanVoiceId;
  customVoiceName?: string;
  fadeInMode: FadeInMode;
  preAdhanMinutes: PreAdhanMinutes;
  lastThirdNightEnabled: boolean;
  fridayRemindersEnabled: boolean;
  sunnahFastingEnabled: boolean;
  reminderMode: PrayerReminderMode;
  repeatReminderMinutes: RepeatReminderMinutes;
  autoDndEnabled: boolean;
  autoDndMinutes: AutoDndMinutes;
  uiSoundsEnabled: boolean;
  liteMode: boolean;
  floatingTasbihWidget: boolean;
}

export interface AdhanVoiceOption {
  id: Exclude<AdhanVoiceId, 'custom'>;
  nameAr: string;
  subtitleAr: string;
  audioUrl: string;
}

export const ADHAN_VOICES: AdhanVoiceOption[] = [
  {
    id: 'default',
    nameAr: 'الأذان الكلاسيكي',
    subtitleAr: 'محفوظ دائماً بدون إنترنت',
    audioUrl: AZAN_AUDIO_URL,
  },
  {
    id: 'makkah',
    nameAr: 'أذان الحرم المكي',
    subtitleAr: 'مكة المكرمة',
    audioUrl: '/api/v1/adhan-audio/makkah',
  },
  {
    id: 'madinah',
    nameAr: 'أذان المسجد النبوي',
    subtitleAr: 'المدينة المنورة',
    audioUrl: '/api/v1/adhan-audio/madinah',
  },
  {
    id: 'afasy',
    nameAr: 'أذان مشاري العفاسي',
    subtitleAr: 'تلاوة خاشعة',
    audioUrl: '/api/v1/adhan-audio/afasy',
  },
];

export function detectLowEndDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const native = (window as { SalatNative?: { isLowRamDevice?: () => boolean } }).SalatNative;
    if (native?.isLowRamDevice && native.isLowRamDevice()) {
      return true;
    }
    const nav = navigator as Navigator & { deviceMemory?: number };
    const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
    const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null;
    if (mem !== null && mem <= 3) return true;
    if (cores !== null && cores <= 4) return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  } catch {
    // Ignore capability probe error
  }
  return false;
}

export const DEFAULT_SALAT_SETTINGS: SalatSettings = {
  adhanVoiceId: 'default',
  customVoiceName: undefined,
  fadeInMode: 'fajr',
  preAdhanMinutes: 10,
  lastThirdNightEnabled: false,
  fridayRemindersEnabled: true,
  sunnahFastingEnabled: true,
  reminderMode: 'app_blocker',
  repeatReminderMinutes: 10,
  autoDndEnabled: false,
  autoDndMinutes: 15,
  uiSoundsEnabled: true,
  liteMode: false,
  floatingTasbihWidget: false,
};

export const STORAGE_SETTINGS_KEY = 'prayer_app_settings_v1';

export function loadSalatSettings(): SalatSettings {
  const autoLite = detectLowEndDevice();
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) {
      return { ...DEFAULT_SALAT_SETTINGS, liteMode: autoLite };
    }
    const parsed = JSON.parse(raw) as Partial<SalatSettings>;
    const validVoice =
      parsed.adhanVoiceId === 'custom' ||
      (parsed.adhanVoiceId && ADHAN_VOICES.some((v) => v.id === parsed.adhanVoiceId));

    const loaded: SalatSettings = {
      adhanVoiceId: validVoice ? parsed.adhanVoiceId! : DEFAULT_SALAT_SETTINGS.adhanVoiceId,
      customVoiceName:
        typeof parsed.customVoiceName === 'string' && parsed.customVoiceName.trim()
          ? parsed.customVoiceName
          : undefined,
      fadeInMode:
        parsed.fadeInMode === 'off' || parsed.fadeInMode === 'fajr' || parsed.fadeInMode === 'all'
          ? parsed.fadeInMode
          : DEFAULT_SALAT_SETTINGS.fadeInMode,
      preAdhanMinutes:
        parsed.preAdhanMinutes === 0 ||
        parsed.preAdhanMinutes === 10 ||
        parsed.preAdhanMinutes === 15
          ? parsed.preAdhanMinutes
          : DEFAULT_SALAT_SETTINGS.preAdhanMinutes,
      lastThirdNightEnabled:
        typeof parsed.lastThirdNightEnabled === 'boolean'
          ? parsed.lastThirdNightEnabled
          : DEFAULT_SALAT_SETTINGS.lastThirdNightEnabled,
      fridayRemindersEnabled:
        typeof parsed.fridayRemindersEnabled === 'boolean'
          ? parsed.fridayRemindersEnabled
          : DEFAULT_SALAT_SETTINGS.fridayRemindersEnabled,
      sunnahFastingEnabled:
        typeof parsed.sunnahFastingEnabled === 'boolean'
          ? parsed.sunnahFastingEnabled
          : DEFAULT_SALAT_SETTINGS.sunnahFastingEnabled,
      reminderMode:
        parsed.reminderMode === 'app_blocker' ||
        parsed.reminderMode === 'strict_lock' ||
        parsed.reminderMode === 'repeat_reminder'
          ? parsed.reminderMode
          : DEFAULT_SALAT_SETTINGS.reminderMode,
      repeatReminderMinutes:
        parsed.repeatReminderMinutes === 5 ||
        parsed.repeatReminderMinutes === 10 ||
        parsed.repeatReminderMinutes === 15 ||
        parsed.repeatReminderMinutes === 20 ||
        parsed.repeatReminderMinutes === 30
          ? parsed.repeatReminderMinutes
          : DEFAULT_SALAT_SETTINGS.repeatReminderMinutes,
      autoDndEnabled:
        typeof parsed.autoDndEnabled === 'boolean'
          ? parsed.autoDndEnabled
          : DEFAULT_SALAT_SETTINGS.autoDndEnabled,
      autoDndMinutes:
        parsed.autoDndMinutes === 15 || parsed.autoDndMinutes === 20
          ? parsed.autoDndMinutes
          : DEFAULT_SALAT_SETTINGS.autoDndMinutes,
      uiSoundsEnabled:
        typeof parsed.uiSoundsEnabled === 'boolean'
          ? parsed.uiSoundsEnabled
          : DEFAULT_SALAT_SETTINGS.uiSoundsEnabled,
      liteMode: typeof parsed.liteMode === 'boolean' ? parsed.liteMode : autoLite,
      floatingTasbihWidget:
        typeof parsed.floatingTasbihWidget === 'boolean'
          ? parsed.floatingTasbihWidget
          : DEFAULT_SALAT_SETTINGS.floatingTasbihWidget,
    };
    uiSounds.setEnabled(loaded.uiSoundsEnabled);
    return loaded;
  } catch {
    return { ...DEFAULT_SALAT_SETTINGS, liteMode: autoLite };
  }
}

export function saveSalatSettings(settings: SalatSettings): void {
  uiSounds.setEnabled(settings.uiSoundsEnabled);
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage error
  }
}

export function getAdhanVoiceOption(id: AdhanVoiceId): AdhanVoiceOption {
  if (id === 'custom') return ADHAN_VOICES[0];
  return ADHAN_VOICES.find((v) => v.id === id) ?? ADHAN_VOICES[0];
}

export async function resolveAdhanVoiceUrl(voiceId: AdhanVoiceId): Promise<string> {
  if (voiceId === 'custom') {
    const customUrl = await getCustomAdhanObjectUrl();
    if (customUrl) return customUrl;
    return AZAN_AUDIO_URL;
  }
  return getAdhanVoiceOption(voiceId).audioUrl;
}
