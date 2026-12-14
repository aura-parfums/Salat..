export interface AppVersionInfo {
  versionName: string;
  versionCode: number;
  githubRepo?: string;
}

export interface AvailableAppUpdate {
  hasUpdate: boolean;
  latestVersion: string;
  latestVersionCode: number;
  downloadUrl: string;
  releaseNotes?: string;
  sizeLabel?: string;
  githubRepo?: string;
}

export interface ApkInstallProgress {
  status: 'idle' | 'downloading' | 'installing' | 'needs_permission' | 'error';
  progress: number;
  message?: string;
}

interface AndroidUpdaterWindow extends Window {
  SalatNative?: {
    getAppVersionInfo?: () => string;
    hasInstallPackagesAccess?: () => boolean;
    openInstallPackagesSettings?: () => void;
    downloadAndInstallApk?: (apkUrl: string) => boolean;
  };
  __onSalatUpdateProgress?: (payload: ApkInstallProgress) => void;
}

const SUPABASE_API_ENDPOINT = 'https://favwbudzhsblilrujtcw.supabase.co/functions/v1/salat-api';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vfGYCB7UIndhht__iKYMRg_vw7wbLyH';

const STORAGE_GITHUB_REPO_KEY = 'prayer_app_github_repo_v1';
const STORAGE_LAST_UPDATE_CHECK_KEY = 'prayer_app_last_update_check_v1';
const STORAGE_DISMISSED_VERSION_KEY = 'prayer_app_dismissed_update_v1';

const ENV_GITHUB_REPO = ((import.meta.env.VITE_GITHUB_REPO as string | undefined) ?? '').trim();
export const DEFAULT_RELEASES_GITHUB_REPO = 'aura-parfums/salat-releases';

export function getDirectGithubApkUrl(repoInput?: string): string {
  const clean = normalizeGithubRepo(repoInput || '') || DEFAULT_RELEASES_GITHUB_REPO;
  return `https://github.com/${clean}/releases/latest/download/Salat-latest.apk`;
}

export function getGithubReleasesPageUrl(repoInput?: string): string {
  const clean = normalizeGithubRepo(repoInput || '') || DEFAULT_RELEASES_GITHUB_REPO;
  return `https://github.com/${clean}/releases/latest`;
}

export function normalizeGithubRepo(input: string): string {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return '';
}

export function getSavedGithubRepo(): string {
  try {
    const local = localStorage.getItem(STORAGE_GITHUB_REPO_KEY);
    if (local) {
      const normalized = normalizeGithubRepo(local);
      if (normalized) return normalized;
    }
  } catch {
    // Ignore storage error
  }
  const nativeInfo = getCurrentNativeVersionInfo();
  if (nativeInfo?.githubRepo) {
    const normalized = normalizeGithubRepo(nativeInfo.githubRepo);
    if (normalized) return normalized;
  }
  return normalizeGithubRepo(ENV_GITHUB_REPO) || DEFAULT_RELEASES_GITHUB_REPO;
}

export function saveGithubRepoLocal(repoInput: string): string {
  const normalized = normalizeGithubRepo(repoInput);
  try {
    if (normalized) {
      localStorage.setItem(STORAGE_GITHUB_REPO_KEY, normalized);
    } else {
      localStorage.removeItem(STORAGE_GITHUB_REPO_KEY);
    }
  } catch {
    // Ignore storage error
  }
  return normalized;
}

export function getCurrentNativeVersionInfo(): AppVersionInfo | null {
  if (typeof window === 'undefined') return null;
  const native = (window as AndroidUpdaterWindow).SalatNative;
  if (!native?.getAppVersionInfo) return null;
  try {
    const raw = native.getAppVersionInfo();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppVersionInfo>;
    return {
      versionName: parsed.versionName || '1.0.0',
      versionCode: Number(parsed.versionCode) || 1,
      githubRepo: parsed.githubRepo || '',
    };
  } catch {
    return null;
  }
}

export function compareVersions(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, '')
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number);
  const pb = b
    .replace(/^v/i, '')
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function getDismissedUpdateVersion(): string | null {
  try {
    return localStorage.getItem(STORAGE_DISMISSED_VERSION_KEY);
  } catch {
    return null;
  }
}

export function dismissUpdateVersion(version: string): void {
  try {
    localStorage.setItem(STORAGE_DISMISSED_VERSION_KEY, version);
  } catch {
    // Ignore
  }
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  assets?: GitHubReleaseAsset[];
}

export interface DirectGithubReleaseMeta {
  available: true;
  source: 'github';
  downloadUrl: string;
  version: string;
  versionCode: number;
  sizeLabel: string;
  releaseNotes?: string;
  githubRepo: string;
}

export async function fetchGithubReleaseDirect(
  repoInput?: string
): Promise<DirectGithubReleaseMeta | null> {
  const repo = normalizeGithubRepo(repoInput || getSavedGithubRepo()) || DEFAULT_RELEASES_GITHUB_REPO;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 5500) : null;
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller?.signal,
      });
      if (!res.ok) return null;
      const release = (await res.json()) as GitHubReleaseResponse;
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const apkAsset =
        assets.find((a) => a.name?.toLowerCase() === 'salat-latest.apk') ||
        assets.find((a) => a.name?.toLowerCase().endsWith('.apk'));

      if (!apkAsset?.browser_download_url) return null;

      const rawTag = (release.tag_name || release.name || '1.0.0').replace(/^v/i, '').trim();
      const buildMatch = `${release.tag_name || ''} ${release.body || ''}`.match(
        /build[:\s#-]*(\d+)/i
      );
      const latestCode = buildMatch ? Number(buildMatch[1]) : 0;
      const sizeLabel = apkAsset.size
        ? `${(apkAsset.size / (1024 * 1024)).toFixed(1)} MB`
        : 'APK';

      return {
        available: true,
        source: 'github',
        downloadUrl: apkAsset.browser_download_url,
        version: rawTag,
        versionCode: latestCode,
        sizeLabel,
        releaseNotes: release.body,
        githubRepo: repo,
      };
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function checkLatestGithubRelease(
  repoInput?: string
): Promise<AvailableAppUpdate | null> {
  const current = getCurrentNativeVersionInfo() ?? {
    versionName: '1.0.0',
    versionCode: 1,
  };
  const repo = normalizeGithubRepo(repoInput || getSavedGithubRepo()) || DEFAULT_RELEASES_GITHUB_REPO;

  // 1. Try server /api/v1/apk-meta first when online against Express host
  try {
    const res = await fetch(
      `${SUPABASE_API_ENDPOINT}?path=${encodeURIComponent('/api/v1/apk-meta')}`,
      {
        headers: {
          Accept: 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY,
        },
      }
    );
    if (res.ok) {
      const text = (await res.text()).replace(/^\uFEFF/, '').trim();
      if (text.startsWith('{')) {
        const meta = JSON.parse(text) as {
          available?: boolean;
          downloadUrl?: string | null;
          directGithubUrl?: string | null;
          version?: string;
          versionCode?: number;
          sizeLabel?: string;
          releaseNotes?: string;
          githubRepo?: string;
        };
        const resolvedUrl =
          meta.directGithubUrl ||
          (meta.downloadUrl && !meta.downloadUrl.startsWith('/') ? meta.downloadUrl : '');
        if (meta.available && (resolvedUrl || meta.downloadUrl)) {
          const latestVersion = (meta.version || '').replace(/^v/i, '').trim();
          const latestCode = Number(meta.versionCode) || 0;
          const isNewer =
            (latestCode > 0 && latestCode > current.versionCode) ||
            (Boolean(latestVersion) && compareVersions(latestVersion, current.versionName) > 0);
          return {
            hasUpdate: isNewer,
            latestVersion: latestVersion || current.versionName,
            latestVersionCode: latestCode,
            downloadUrl:
              resolvedUrl ||
              (typeof window !== 'undefined' && window.location.protocol.startsWith('http')
                ? (meta.downloadUrl as string)
                : getDirectGithubApkUrl(meta.githubRepo || repo)),
            sizeLabel: meta.sizeLabel,
            releaseNotes: meta.releaseNotes,
            githubRepo: meta.githubRepo || repo,
          };
        }
      }
    }
  } catch {
    // Fall back to direct GitHub Releases API (Vercel static SPA or offline-origin Android WebView)
  }

  // 2. Direct GitHub Releases public API
  const direct = await fetchGithubReleaseDirect(repo);
  if (!direct) return null;

  const isNewer =
    (direct.versionCode > 0 && direct.versionCode > current.versionCode) ||
    compareVersions(direct.version, current.versionName) > 0;

  return {
    hasUpdate: isNewer,
    latestVersion: direct.version,
    latestVersionCode: direct.versionCode,
    downloadUrl: direct.downloadUrl,
    sizeLabel: direct.sizeLabel,
    releaseNotes: direct.releaseNotes,
    githubRepo: direct.githubRepo,
  };
}

export function shouldAutoCheckUpdateNow(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_LAST_UPDATE_CHECK_KEY);
    if (!raw) return true;
    const lastTs = Number(raw);
    if (!Number.isFinite(lastTs)) return true;
    return Date.now() - lastTs >= 6 * 60 * 60 * 1000;
  } catch {
    return true;
  }
}

export function markAutoUpdateCheckedNow(): void {
  try {
    localStorage.setItem(STORAGE_LAST_UPDATE_CHECK_KEY, String(Date.now()));
  } catch {
    // Ignore
  }
}

export function triggerNativeApkUpdate(
  apkUrl: string,
  onProgress: (p: ApkInstallProgress) => void
): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as AndroidUpdaterWindow;
  const native = win.SalatNative;
  if (!native?.downloadAndInstallApk) return false;

  win.__onSalatUpdateProgress = onProgress;
  try {
    return Boolean(native.downloadAndInstallApk(apkUrl));
  } catch {
    return false;
  }
}
