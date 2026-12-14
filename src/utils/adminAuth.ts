const ADMIN_FALLBACK_SALT = '124722a5030541dcf654972bdceb10ef';
const ADMIN_FALLBACK_SHA256_HEX =
  '042c3ef5e99178c4d0d4c23006f0626cf26a9b5dcaab5fcb3231d35258c0f189';

async function verifyOfflineNativeAdminPassword(candidate: string): Promise<boolean> {
  if (!candidate || typeof crypto === 'undefined' || !crypto.subtle) {
    return false;
  }
  try {
    const data = new TextEncoder().encode(`${ADMIN_FALLBACK_SALT}:${candidate}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    if (hex.length !== ADMIN_FALLBACK_SHA256_HEX.length) return false;
    let diff = 0;
    for (let i = 0; i < hex.length; i++) {
      diff |= hex.charCodeAt(i) ^ ADMIN_FALLBACK_SHA256_HEX.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

function isOfflineAndroidAppOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return !proto.startsWith('http') || host === 'appassets.androidplatform.net';
}

export async function authenticateAdminSession(rawPassword: string): Promise<{
  ok: boolean;
  token?: string;
  error?: string;
}> {
  const candidate = rawPassword.trim();
  if (!candidate) {
    return { ok: false, error: 'يرجى إدخال كلمة المرور' };
  }

  const offlineOrigin = isOfflineAndroidAppOrigin();
  const loginUrl = offlineOrigin ? 'https://salaatk.vercel.app/api/v1/admin/login' : '/api/v1/admin/login';

  try {
    const res = await fetch(loginUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: candidate }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      error?: string;
    };
    if (!res.ok || !body.token) {
      return { ok: false, error: body.error || 'كلمة المرور غير صحيحة' };
    }
    return { ok: true, token: body.token };
  } catch {
    const isNative =
      typeof window !== 'undefined' && Boolean((window as { SalatNative?: unknown }).SalatNative);
    if (offlineOrigin) {
      return { ok: false, error: 'يتطلب فتح لوحة الإدارة اتصالاً آمناً بالخادم.' };
    }
    if (isNative) {
      const valid = await verifyOfflineNativeAdminPassword(candidate);
      return valid
        ? { ok: true, token: `native-offline-${Date.now()}` }
        : { ok: false, error: 'كلمة المرور غير صحيحة' };
    }
    return { ok: false, error: 'تعذر الاتصال بالخادم للتحقق من كلمة المرور' };
  }
}
