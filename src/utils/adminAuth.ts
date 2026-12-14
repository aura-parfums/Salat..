const SUPABASE_API_ENDPOINT = 'https://favwbudzhsblilrujtcw.supabase.co/functions/v1/salat-api';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vfGYCB7UIndhht__iKYMRg_vw7wbLyH';

export async function authenticateAdminSession(rawPassword: string): Promise<{
  ok: boolean;
  token?: string;
  error?: string;
}> {
  const candidate = rawPassword.trim();
  if (!candidate) return { ok: false, error: 'يرجى إدخال كلمة المرور' };

  try {
    const endpoint = `${SUPABASE_API_ENDPOINT}?path=${encodeURIComponent('/api/v1/admin/login')}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({ password: candidate }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      error?: string;
    };
    if (!res.ok || !body.token) {
      return { ok: false, error: body.error || 'تعذر تسجيل الدخول' };
    }
    return { ok: true, token: body.token };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بخادم صلاتك الآمن. تحقق من اتصال الإنترنت.' };
  }
}
