import type { PrayerId } from './prayerService';

export type NotificationPermissionState = NotificationPermission | 'unsupported';

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export interface AdhanNotificationPayload {
  prayerId: PrayerId;
  prayerNameAr: string;
  cityNameAr: string;
  time24h: string;
  dateKey?: string;
}

export async function showAdhanNotification(payload: AdhanNotificationPayload): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const title = `حان الآن موعد صلاة ${payload.prayerNameAr}`;
  const body = `حيّ على الصلاة، حيّ على الفلاح · ${payload.cityNameAr} (${payload.time24h})`;

  const options: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    timestamp?: number;
    actions?: Array<{ action: string; title: string }>;
  } = {
    body,
    icon: '/pwa-512x512.png',
    badge: '/notif-badge.svg',
    tag: `adhan-${payload.prayerId}`,
    renotify: true,
    requireInteraction: true,
    silent: false,
    timestamp: Date.now(),
    vibrate: [400, 150, 400, 150, 600],
    dir: 'rtl',
    lang: 'ar',
    data: payload,
    actions: [
      { action: 'confirm', title: 'صلّيت بحمد الله ✓' },
      { action: 'open', title: 'فتح صلاتك' },
    ],
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fallback to Window Notification API below
  }

  try {
    const notification = new Notification(title, {
      body,
      icon: '/pwa-512x512.png',
      badge: '/notif-badge.svg',
      tag: `adhan-${payload.prayerId}`,
      requireInteraction: true,
      dir: 'rtl',
      lang: 'ar',
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function showReminderNotification(params: {
  tag: string;
  title: string;
  body: string;
  renotify?: boolean;
  data?: unknown;
  actions?: Array<{ action: string; title: string }>;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    timestamp?: number;
    actions?: Array<{ action: string; title: string }>;
  } = {
    body: params.body,
    icon: '/pwa-512x512.png',
    badge: '/notif-badge.svg',
    tag: params.tag,
    renotify: params.renotify ?? false,
    timestamp: Date.now(),
    vibrate: [220, 120, 220],
    dir: 'rtl',
    lang: 'ar',
    data: params.data,
    actions: params.actions,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
  } catch {
    // Fallback below
  }

  try {
    const n = new Notification(params.title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function setAdhanMediaSession(
  prayerNameAr: string,
  cityNameAr: string,
  onStop?: () => void
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `أذان صلاة ${prayerNameAr}`,
      artist: 'صلاتك',
      album: cityNameAr,
      artwork: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
    navigator.mediaSession.playbackState = 'playing';
    if (onStop) {
      navigator.mediaSession.setActionHandler('stop', onStop);
      navigator.mediaSession.setActionHandler('pause', onStop);
    }
  } catch {
    // Ignore unsupported MediaSession actions
  }
}

export function clearAdhanMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
    navigator.mediaSession.setActionHandler('stop', null);
    navigator.mediaSession.setActionHandler('pause', null);
  } catch {
    // Ignore
  }
}

export interface QuranMediaMetadataInput {
  surahName: string;
  ayahNumber: number;
  pageNumber: number;
  reciterName: string;
  isPlaying: boolean;
}

export interface QuranMediaHandlers {
  onPlay?: () => void;
  onPause?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onStop?: () => void;
}

interface NativeQuranBridge {
  syncQuranPlayback?: (
    surahName: string,
    reciterName: string,
    subtitle: string,
    isPlaying: boolean
  ) => void;
  stopQuranPlayback?: () => void;
}

export function setQuranMediaSession(
  meta: QuranMediaMetadataInput,
  handlers: QuranMediaHandlers
): void {
  const titleText = `${meta.surahName} · الآية ${meta.ayahNumber}`;
  const subtitleText = `صفحة ${meta.pageNumber} · الآية ${meta.ayahNumber}`;

  if (typeof window !== 'undefined') {
    const nativeBridge = (window as unknown as { SalatNative?: NativeQuranBridge }).SalatNative;
    try {
      nativeBridge?.syncQuranPlayback?.(
        meta.surahName,
        meta.reciterName,
        subtitleText,
        meta.isPlaying
      );
    } catch {
      // Ignore native bridge error
    }
  }

  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: titleText,
      artist: meta.reciterName,
      album: `صفحة ${meta.pageNumber} · المصحف الشريف`,
      artwork: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
    navigator.mediaSession.playbackState = meta.isPlaying ? 'playing' : 'paused';

    navigator.mediaSession.setActionHandler('play', handlers.onPlay ?? null);
    navigator.mediaSession.setActionHandler('pause', handlers.onPause ?? null);
    navigator.mediaSession.setActionHandler('previoustrack', handlers.onPrevious ?? null);
    navigator.mediaSession.setActionHandler('nexttrack', handlers.onNext ?? null);
    navigator.mediaSession.setActionHandler('stop', handlers.onStop ?? null);
  } catch {
    // Ignore unsupported MediaSession actions
  }
}

export function clearQuranMediaSession(): void {
  if (typeof window !== 'undefined') {
    const nativeBridge = (window as unknown as { SalatNative?: NativeQuranBridge }).SalatNative;
    try {
      nativeBridge?.stopQuranPlayback?.();
    } catch {
      // Ignore native bridge error
    }
  }

  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
    navigator.mediaSession.setActionHandler('play', null);
    navigator.mediaSession.setActionHandler('pause', null);
    navigator.mediaSession.setActionHandler('previoustrack', null);
    navigator.mediaSession.setActionHandler('nexttrack', null);
    navigator.mediaSession.setActionHandler('stop', null);
  } catch {
    // Ignore
  }
}

let activeWakeLock: WakeLockSentinel | null = null;

export async function acquireScreenWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
  try {
    if (activeWakeLock && !activeWakeLock.released) return;
    activeWakeLock = await navigator.wakeLock.request('screen');
  } catch {
    // Wake lock may be denied on low battery or background tabs
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  if (!activeWakeLock) return;
  try {
    if (!activeWakeLock.released) {
      await activeWakeLock.release();
    }
  } catch {
    // Ignore
  } finally {
    activeWakeLock = null;
  }
}
