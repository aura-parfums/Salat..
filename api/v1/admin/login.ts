import type { VercelRequest, VercelResponse } from '@vercel/node';

const SUPABASE_FUNCTION_URL =
  'https://favwbudzhsblilrujtcw.supabase.co/functions/v1/salat-api';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vfGYCB7UIndhht__iKYMRg_vw7wbLyH';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Accept, Authorization, Content-Type, apikey');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({
      error: 'Method not allowed. Use POST to authenticate the admin session.',
      expectedMethod: 'POST',
    });
  }

  try {
    const upstream = await fetch(
      `${SUPABASE_FUNCTION_URL}?path=${encodeURIComponent('/api/v1/admin/login')}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify(req.body ?? {}),
      }
    );

    const payload = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
    return res.send(payload);
  } catch {
    return res.status(502).json({ error: 'تعذر الاتصال بخادم تسجيل الدخول.' });
  }
}
