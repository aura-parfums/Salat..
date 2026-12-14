const ADMIN_LOGIN_ENDPOINT = '/api/v1/admin/login';

export async function authenticateAdminSession(rawPassword: string): Promise<{
  ok: boolean;
  token?: string;
  error?: string;
}> {
  const candidate = rawPassword.trim();
  if (!candidate) return { ok: false, error: 'يرجى إدخال كلمة المرور' };

  try {
    const res = await fetch(ADMIN_LOGIN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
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
