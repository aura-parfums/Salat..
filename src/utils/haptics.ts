export type HapticKind = 'tap' | 'success' | 'celebrate' | 'milestone';

interface HapticNativeWindow extends Window {
  SalatNative?: {
    performHaptic?: (kind: string) => void;
  };
}

export function triggerHaptic(kind: HapticKind = 'tap'): void {
  if (typeof window === 'undefined') return;

  try {
    const win = window as HapticNativeWindow;
    if (win.SalatNative?.performHaptic) {
      win.SalatNative.performHaptic(kind);
      return;
    }
  } catch {
    // Fallback to navigator.vibrate
  }

  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      if (kind === 'milestone') {
        navigator.vibrate([20, 45, 28, 55, 42]);
      } else if (kind === 'celebrate') {
        navigator.vibrate([22, 48, 34]);
      } else if (kind === 'success') {
        navigator.vibrate([16, 36, 22]);
      } else {
        navigator.vibrate(12);
      }
    } catch {
      // Ignore unsupported vibration call
    }
  }
}
