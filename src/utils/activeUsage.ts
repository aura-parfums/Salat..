const INSTALLATION_ID_KEY = 'salatk_anonymous_installation_id_v1';
const PRODUCTION_API_ORIGIN = 'https://salaatk.vercel.app';

function getInstallationId(): string {
  const existing = localStorage.getItem(INSTALLATION_ID_KEY);
  if (existing && /^[A-Za-z0-9_-]{20,80}$/.test(existing)) return existing;

  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const id = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(INSTALLATION_ID_KEY, id);
  return id;
}

export async function trackDailyActiveUser(): Promise<void> {
  try {
    const isNativeAssetOrigin =
      window.location.hostname === 'appassets.androidplatform.net' || window.location.protocol === 'file:';
    const apiOrigin = isNativeAssetOrigin ? PRODUCTION_API_ORIGIN : '';
    const installationId = getInstallationId();
    await fetch(`${apiOrigin}/api/v1/usage/active`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ installationId }),
      keepalive: true,
    });
  } catch {
    // Usage tracking is best-effort and must never affect prayer features or app startup.
  }
}
