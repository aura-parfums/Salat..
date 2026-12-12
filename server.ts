import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPSTREAM_BASE = 'https://api-salah.vercel.app';
const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;

interface CacheEntry {
  data: unknown;
  freshUntil: number;
  staleUntil: number;
}

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<{ status: number; body: unknown }>>();

function getCachedEntry(key: string): { data: unknown; isFresh: boolean } | null {
  const entry = cache.get(key);
  if (!entry) return null;
  const now = Date.now();
  if (now > entry.staleUntil) {
    cache.delete(key);
    return null;
  }
  return { data: entry.data, isFresh: now <= entry.freshUntil };
}

function setCached(key: string, data: unknown, freshMs: number, staleMs = freshMs * 6): void {
  const now = Date.now();
  cache.set(key, {
    data,
    freshUntil: now + freshMs,
    staleUntil: now + Math.max(freshMs, staleMs),
  });
}

const QURAN_API_BASE = 'https://api.alquran.cloud/v1';
const ALADHAN_API_BASE = 'https://api.aladhan.com/v1';

async function fetchExternalJson(url: string, retries = 1): Promise<{ status: number; body: unknown }> {
  const existing = inFlight.get(url);
  if (existing) {
    return existing;
  }

  const run = (async (): Promise<{ status: number; body: unknown }> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);

    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if ((response.status === 429 || response.status >= 500) && retries > 0) {
        inFlight.delete(url);
        await new Promise((resolve) => setTimeout(resolve, 200));
        return fetchExternalJson(url, retries - 1);
      }

      const text = await response.text();
      try {
        const parsed = JSON.parse(text) as unknown;
        return { status: response.status, body: parsed };
      } catch {
        return { status: 502, body: { error: 'Invalid JSON response from upstream API' } };
      }
    } catch (err) {
      if (retries > 0) {
        inFlight.delete(url);
        await new Promise((resolve) => setTimeout(resolve, 200));
        return fetchExternalJson(url, retries - 1);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
      inFlight.delete(url);
    }
  })();

  inFlight.set(url, run);
  return run;
}

async function fetchUpstreamJson(upstreamPath: string): Promise<{ status: number; body: unknown }> {
  return fetchExternalJson(`${UPSTREAM_BASE}${upstreamPath}`);
}

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);

  // 1. Service Health
  app.get('/api/v1/health', async (_req: Request, res: Response) => {
    try {
      const { status, body } = await fetchUpstreamJson('/api/v1/health');
      res.status(status).json(body);
    } catch {
      res.status(502).json({ status: 'error', message: 'Upstream health check failed' });
    }
  });

  // 2. Available Moroccan Cities (cached 6h fresh, 48h stale fallback)
  app.get('/api/v1/available-cities', async (_req: Request, res: Response) => {
    const cacheKey = 'available-cities';
    const cached = getCachedEntry(cacheKey);
    if (cached?.isFresh) {
      res.json(cached.data);
      return;
    }

    if (cached && !cached.isFresh) {
      void fetchUpstreamJson('/api/v1/available-cities')
        .then(({ status, body }) => {
          if (status >= 200 && status < 300) {
            setCached(cacheKey, body, 6 * 60 * 60 * 1000, 48 * 60 * 60 * 1000);
          }
        })
        .catch(() => {});
      res.json(cached.data);
      return;
    }

    try {
      const { status, body } = await fetchUpstreamJson('/api/v1/available-cities');
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 6 * 60 * 60 * 1000, 48 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      res.status(502).json({ error: 'Failed to load available cities from upstream API' });
    }
  });

  // 3. Prayer Times for a Moroccan City (30m fresh, 24h stale-while-revalidate)
  app.get('/api/v1/prayer-times', async (req: Request, res: Response) => {
    const rawCityId = req.query.cityId;
    const cityIdStr = typeof rawCityId === 'string' ? rawCityId.trim() : '';

    if (!/^\d{1,5}$/.test(cityIdStr)) {
      res.status(400).json({ error: 'Invalid cityId parameter' });
      return;
    }

    const cacheKey = `prayer-times:${cityIdStr}`;
    const cached = getCachedEntry(cacheKey);
    if (cached?.isFresh) {
      res.json(cached.data);
      return;
    }

    if (cached && !cached.isFresh) {
      void fetchUpstreamJson(`/api/v1/prayer-times?cityId=${cityIdStr}`)
        .then(({ status, body }) => {
          if (status >= 200 && status < 300) {
            setCached(cacheKey, body, 30 * 60 * 1000, 24 * 60 * 60 * 1000);
          }
        })
        .catch(() => {});
      res.json(cached.data);
      return;
    }

    try {
      const { status, body } = await fetchUpstreamJson(`/api/v1/prayer-times?cityId=${cityIdStr}`);
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 30 * 60 * 1000, 24 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      res.status(502).json({ error: 'Failed to load prayer times from upstream API' });
    }
  });

  // 3b. International / GPS Monthly Prayer Calendar via AlAdhan API (cached 6h fresh, 48h stale)
  app.get('/api/v1/aladhan-calendar', async (req: Request, res: Response) => {
    const year = Number(req.query.year);
    const month = Number(req.query.month);
    const lat = Number(req.query.latitude);
    const lng = Number(req.query.longitude);
    const method = Number(req.query.method || 3);
    const tz = typeof req.query.timezonestring === 'string' ? req.query.timezonestring.trim() : '';

    if (
      !Number.isInteger(year) ||
      year < 2020 ||
      year > 2100 ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      res.status(400).json({ error: 'Invalid calendar query parameters' });
      return;
    }

    const safeMethod = Number.isInteger(method) && method >= 0 && method <= 99 ? method : 3;
    const cacheKey = `aladhan:${year}:${month}:${lat.toFixed(3)}:${lng.toFixed(3)}:${safeMethod}:${tz}`;
    const cached = getCachedEntry(cacheKey);
    if (cached?.isFresh) {
      res.json(cached.data);
      return;
    }

    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lng),
      method: String(safeMethod),
    });
    if (tz) params.set('timezonestring', tz);
    const upstreamUrl = `${ALADHAN_API_BASE}/calendar/${year}/${month}?${params.toString()}`;

    if (cached && !cached.isFresh) {
      void fetchExternalJson(upstreamUrl)
        .then(({ status, body }) => {
          if (status >= 200 && status < 300) {
            setCached(cacheKey, body, 6 * 60 * 60 * 1000, 48 * 60 * 60 * 1000);
          }
        })
        .catch(() => {});
      res.json(cached.data);
      return;
    }

    try {
      const { status, body } = await fetchExternalJson(upstreamUrl);
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 6 * 60 * 60 * 1000, 48 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      res.status(502).json({ error: 'Failed to load AlAdhan calendar from upstream API' });
    }
  });

  // 4. OpenAPI Specification
  app.get('/api-docs.json', async (_req: Request, res: Response) => {
    const cacheKey = 'api-docs';
    const cached = getCachedEntry(cacheKey);
    if (cached?.isFresh) {
      res.json(cached.data);
      return;
    }

    try {
      const { status, body } = await fetchUpstreamJson('/api-docs.json');
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 6 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      res.status(502).json({ error: 'Failed to fetch OpenAPI specification' });
    }
  });

  // 5. Quran: List of all 114 Surahs (cached for 24 hours)
  app.get('/api/v1/quran/surahs', async (_req: Request, res: Response) => {
    const cacheKey = 'quran:surahs';
    const cached = getCachedEntry(cacheKey);
    if (cached?.isFresh) {
      res.json(cached.data);
      return;
    }

    try {
      const { status, body } = await fetchExternalJson(`${QURAN_API_BASE}/surah`);
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 24 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      if (cached) {
        res.json(cached.data);
        return;
      }
      res.status(502).json({ error: 'Failed to load Surah directory' });
    }
  });

  // 6. Quran: Single Surah Uthmani script (cached for 24 hours)
  app.get('/api/v1/quran/surah/:number', async (req: Request, res: Response) => {
    const rawNum = req.params.number;
    const surahNum = Number(rawNum);

    if (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114) {
      res.status(400).json({ error: 'Invalid Surah number (1-114)' });
      return;
    }

    const cacheKey = `quran:surah:${surahNum}`;
    const cached = getCachedEntry(cacheKey);
    if (cached?.isFresh) {
      res.json(cached.data);
      return;
    }

    try {
      const { status, body } = await fetchExternalJson(
        `${QURAN_API_BASE}/surah/${surahNum}/quran-uthmani`
      );
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 24 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      if (cached) {
        res.json(cached.data);
        return;
      }
      res.status(502).json({ error: 'Failed to load Surah verses' });
    }
  });

  // 7. Quran: Exact Mushaf Page (1..604) in Uthmani script (cached for 24 hours)
  app.get('/api/v1/quran/page/:pageNumber', async (req: Request, res: Response) => {
    const rawPage = req.params.pageNumber;
    const pageNum = Number(rawPage);

    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > 604) {
      res.status(400).json({ error: 'Invalid Mushaf page number (1-604)' });
      return;
    }

    const cacheKey = `quran:page:${pageNum}`;
    const cached = getCachedEntry(cacheKey);
    if (cached?.isFresh) {
      res.json(cached.data);
      return;
    }

    try {
      const { status, body } = await fetchExternalJson(
        `${QURAN_API_BASE}/page/${pageNum}/quran-uthmani`
      );
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 24 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      res.status(502).json({ error: 'Failed to load Mushaf page' });
    }
  });

  // 8. Adhan Muezzin Voices Proxy (same-origin for WebAudio visualizer & offline caching)
  const ADHAN_AUDIO_SOURCES: Record<string, string> = {
    makkah: 'https://cdn.aladhan.com/audio/adhans/a1.mp3',
    madinah: 'https://cdn.aladhan.com/audio/adhans/a2.mp3',
    afasy: 'https://cdn.aladhan.com/audio/adhans/a4.mp3',
  };

  app.get('/api/v1/adhan-audio/:voiceId', async (req: Request, res: Response) => {
    const voiceId = String(req.params.voiceId || '').trim();
    const targetUrl = ADHAN_AUDIO_SOURCES[voiceId];
    if (!targetUrl) {
      res.status(404).json({ error: 'Unknown Adhan voice' });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const upstream = await fetch(targetUrl, { signal: controller.signal });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Failed to load Adhan audio' });
        return;
      }
      const arrayBuf = await upstream.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.status(200).send(buffer);
    } catch {
      res.status(502).json({ error: 'Adhan audio upstream unreachable' });
    } finally {
      clearTimeout(timeout);
    }
  });

  // 9. Quran Recitation Ayah Proxy (same-origin fallback for offline audio downloaders)
  const RECITER_EVERYAYAH_FOLDERS: Record<string, string> = {
    'ar.yasseraldossari': 'Yasser_Ad-Dussary_128kbps',
    'ar.alafasy': 'Alafasy_128kbps',
    'ar.husary': 'Husary_128kbps',
    'ar.minshawi': 'Minshawy_Murattal_128kbps',
    'ar.abdulbasitmurattal': 'Abdul_Basit_Murattal_64kbps',
    'ar.mahermuaiqly': 'MaherAlMuaiqly128kbps',
  };

  app.get('/api/v1/recitation-audio/:reciterId/:surah/:ayah', async (req: Request, res: Response) => {
    const reciterId = String(req.params.reciterId || '').trim();
    const folder = RECITER_EVERYAYAH_FOLDERS[reciterId];
    const surahNum = Number(req.params.surah);
    const ayahNum = Number(req.params.ayah);

    if (
      !folder ||
      !Number.isInteger(surahNum) ||
      surahNum < 1 ||
      surahNum > 114 ||
      !Number.isInteger(ayahNum) ||
      ayahNum < 1 ||
      ayahNum > 286
    ) {
      res.status(400).json({ error: 'Invalid recitation parameters' });
      return;
    }

    const sss = String(surahNum).padStart(3, '0');
    const aaa = String(ayahNum).padStart(3, '0');
    const upstreamUrl = `https://everyayah.com/data/${folder}/${sss}${aaa}.mp3`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const upstream = await fetch(upstreamUrl, { signal: controller.signal });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Failed to load recitation audio' });
        return;
      }
      const arrayBuf = await upstream.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'public, max-age=2592000');
      res.status(200).send(buffer);
    } catch {
      res.status(502).json({ error: 'Recitation upstream unreachable' });
    } finally {
      clearTimeout(timeout);
    }
  });

  // 10. Admin Auth, Site Config, Android APK metadata & GitHub auto-release sync
  const GITHUB_REPO_FILE = path.resolve(__dirname, '.salat-github-repo.json');
  const ADMIN_AUTH_FILE = path.resolve(__dirname, '.salat-admin-auth.json');
  const SITE_CONFIG_FILE = path.resolve(__dirname, '.salat-site-config.json');
  const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
  const adminSessions = new Map<string, number>();
  let runtimeGithubRepo = '';
  let runtimeSiteConfig: { announcementText: string; customApkUrl: string } = {
    announcementText: '',
    customApkUrl: '',
  };

  try {
    if (fs.existsSync(SITE_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SITE_CONFIG_FILE, 'utf8')) as {
        announcementText?: string;
        customApkUrl?: string;
      };
      runtimeSiteConfig = {
        announcementText: typeof parsed.announcementText === 'string' ? parsed.announcementText : '',
        customApkUrl: typeof parsed.customApkUrl === 'string' ? parsed.customApkUrl : '',
      };
    }
  } catch {
    // Ignore site config read error
  }

  const readSavedAdminHash = (): { salt: string; hash: string } | null => {
    try {
      if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
      const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf8')) as {
        salt?: string;
        hash?: string;
      };
      if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string' && parsed.salt && parsed.hash) {
        return { salt: parsed.salt, hash: parsed.hash };
      }
    } catch {
      // Ignore auth file read error
    }
    return null;
  };

  const isAdminConfigured = (): boolean => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) return true;
    return readSavedAdminHash() !== null;
  };

  const verifyAdminPasscode = (candidate: string): boolean => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      const d1 = crypto.createHash('sha256').update(candidate).digest();
      const d2 = crypto.createHash('sha256').update(envPass).digest();
      return crypto.timingSafeEqual(d1, d2);
    }
    const saved = readSavedAdminHash();
    if (!saved) return false;
    try {
      const derived = crypto.scryptSync(candidate, saved.salt, 64);
      const storedBuf = Buffer.from(saved.hash, 'hex');
      if (derived.length !== storedBuf.length) return false;
      return crypto.timingSafeEqual(derived, storedBuf);
    } catch {
      return false;
    }
  };

  const createAdminSession = (): string => {
    const now = Date.now();
    for (const [tok, exp] of adminSessions.entries()) {
      if (exp <= now) adminSessions.delete(tok);
    }
    const token = crypto.randomBytes(32).toString('hex');
    adminSessions.set(token, now + ADMIN_SESSION_TTL_MS);
    return token;
  };

  const extractBearerToken = (req: Request): string => {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      return auth.slice(7).trim();
    }
    return '';
  };

  const isSessionValid = (token: string): boolean => {
    if (!token) return false;
    const exp = adminSessions.get(token);
    if (!exp) return false;
    if (Date.now() > exp) {
      adminSessions.delete(token);
      return false;
    }
    return true;
  };

  const requireAdminAuth = (req: Request, res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req);
    if (!isSessionValid(token)) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول كمشرف للمتابعة' });
      return;
    }
    next();
  };

  const sanitizeHttpUrl = (rawUrl: string): string => {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // Invalid URL
    }
    return '';
  };

  const normalizeGithubRepo = (raw: string): string => {
    const cleaned = String(raw || '')
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const candidate = `${parts[0]}/${parts[1]}`;
      if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(candidate)) {
        return candidate;
      }
    }
    return '';
  };

  const getConfiguredGithubRepo = (queryRepo?: string): string => {
    if (queryRepo) {
      const q = normalizeGithubRepo(queryRepo);
      if (q) return q;
    }
    if (runtimeGithubRepo) return runtimeGithubRepo;
    try {
      if (fs.existsSync(GITHUB_REPO_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(GITHUB_REPO_FILE, 'utf8')) as {
          githubRepo?: string;
        };
        const saved = normalizeGithubRepo(parsed?.githubRepo || '');
        if (saved) {
          runtimeGithubRepo = saved;
          return saved;
        }
      }
    } catch {
      // Ignore file read error
    }
    const envRepo = normalizeGithubRepo(
      process.env.GITHUB_REPO || process.env.VITE_GITHUB_REPO || ''
    );
    if (envRepo) return envRepo;
    return '';
  };

  const fetchGithubReleaseMeta = async (repo: string) => {
    const cacheKey = `gh-release:${repo}`;
    const cached = getCachedEntry(cacheKey);
    if (cached?.isFresh) {
      return cached.data as {
        available: boolean;
        source: 'github';
        downloadUrl: string;
        directGithubUrl: string;
        version: string;
        versionCode: number;
        minAndroid: string;
        sizeLabel: string;
        releaseNotes: string;
        updatedAt: string;
        githubRepo: string;
      } | null;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const ghHeaders: Record<string, string> = {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Salat-App-Portal',
        };
        const ghToken = process.env.GITHUB_TOKEN?.trim();
        if (ghToken) {
          ghHeaders.Authorization = `Bearer ${ghToken}`;
        }
        const ghRes = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
          headers: ghHeaders,
          signal: controller.signal,
        });
        if (!ghRes.ok) {
          return cached?.data ?? null;
        }
        const release = (await ghRes.json()) as {
          tag_name?: string;
          name?: string;
          body?: string;
          published_at?: string;
          assets?: Array<{
            name?: string;
            browser_download_url?: string;
            size?: number;
          }>;
        };
        const assets = Array.isArray(release.assets) ? release.assets : [];
        const apkAsset =
          assets.find((a) => a.name?.toLowerCase() === 'salat-latest.apk') ||
          assets.find((a) => a.name?.toLowerCase().endsWith('.apk'));

        if (!apkAsset?.browser_download_url) {
          return cached?.data ?? null;
        }

        const version = String(release.tag_name || release.name || '1.0.0')
          .replace(/^v/i, '')
          .trim();
        const buildMatch = `${release.tag_name || ''} ${release.body || ''}`.match(
          /build[:\s#-]*(\d+)/i
        );
        const versionCode = buildMatch ? Number(buildMatch[1]) : 1;
        const sizeLabel = apkAsset.size
          ? `${(apkAsset.size / (1024 * 1024)).toFixed(1)} MB`
          : '~18 MB';

        const meta = {
          available: true,
          source: 'github' as const,
          downloadUrl: `/api/v1/apk-download?repo=${encodeURIComponent(repo)}`,
          directGithubUrl: apkAsset.browser_download_url,
          version,
          versionCode,
          minAndroid: 'Android 7.0+',
          sizeLabel,
          releaseNotes: release.body || '',
          updatedAt: release.published_at || '',
          githubRepo: repo,
        };
        setCached(cacheKey, meta, 2 * 60 * 1000, 24 * 60 * 60 * 1000);
        return meta;
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      return cached?.data ?? null;
    }
  };

  const findApkPath = (): string | null => {
    const candidates = [
      path.resolve(__dirname, 'public/downloads/salat.apk'),
      path.resolve(__dirname, 'android/app/build/outputs/apk/release/app-release.apk'),
      path.resolve(__dirname, 'android/app/build/outputs/apk/debug/app-debug.apk'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  };

  app.get('/api/v1/site-config', (_req: Request, res: Response) => {
    res.json({
      announcementText: runtimeSiteConfig.announcementText,
    });
  });

  app.get('/api/v1/admin/status', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    res.json({
      configured: isAdminConfigured(),
      envLocked: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      authenticated: isSessionValid(token),
    });
  });

  app.post('/api/v1/admin/setup', express.json({ limit: '4kb' }), (req: Request, res: Response) => {
    if (isAdminConfigured()) {
      res.status(409).json({ error: 'تم إعداد كلمة مرور الإدارة مسبقاً' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 128) {
      res.status(400).json({ error: 'كلمة المرور يجب أن تكون ٤ أحرف على الأقل' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
    try {
      fs.writeFileSync(
        ADMIN_AUTH_FILE,
        JSON.stringify({ salt, hash, createdAt: new Date().toISOString() }),
        'utf8'
      );
    } catch {
      res.status(500).json({ error: 'تعذر حفظ بيانات الإدارة على الخادم' });
      return;
    }
    const token = createAdminSession();
    res.json({ ok: true, token });
  });

  app.post('/api/v1/admin/login', express.json({ limit: '4kb' }), (req: Request, res: Response) => {
    if (!isAdminConfigured()) {
      res.status(409).json({ error: 'لم يتم إنشاء كلمة مرور الإدارة بعد' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || !verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'كلمة المرور غير صحيحة' });
      return;
    }
    const token = createAdminSession();
    res.json({ ok: true, token });
  });

  app.post('/api/v1/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ ok: true });
  });

  app.get('/api/v1/admin/overview', requireAdminAuth, async (_req: Request, res: Response) => {
    const githubRepo = getConfiguredGithubRepo();
    const ghMeta = githubRepo ? await fetchGithubReleaseMeta(githubRepo) : null;
    res.json({
      githubRepo,
      siteConfig: runtimeSiteConfig,
      releaseMeta: ghMeta,
      envStatus: {
        hasAdminPasscodeEnv: Boolean(process.env.ADMIN_PASSCODE?.trim()),
        hasGithubRepoEnv: Boolean((process.env.GITHUB_REPO || process.env.VITE_GITHUB_REPO)?.trim()),
        hasGithubTokenEnv: Boolean(process.env.GITHUB_TOKEN?.trim()),
      },
    });
  });

  app.post('/api/v1/admin/config', requireAdminAuth, express.json({ limit: '8kb' }), (req: Request, res: Response) => {
    const rawAnnouncement =
      typeof req.body?.announcementText === 'string' ? req.body.announcementText.trim().slice(0, 240) : '';
    const rawCustomUrl =
      typeof req.body?.customApkUrl === 'string' ? req.body.customApkUrl.trim() : '';

    if (rawCustomUrl && !sanitizeHttpUrl(rawCustomUrl)) {
      res.status(400).json({ error: 'رابط التنزيل المخصص غير صالح (يجب أن يبدأ بـ https:// أو http://)' });
      return;
    }

    runtimeSiteConfig = {
      announcementText: rawAnnouncement,
      customApkUrl: rawCustomUrl ? sanitizeHttpUrl(rawCustomUrl) : '',
    };
    try {
      fs.writeFileSync(
        SITE_CONFIG_FILE,
        JSON.stringify({ ...runtimeSiteConfig, updatedAt: new Date().toISOString() }),
        'utf8'
      );
    } catch {
      // Keep in-memory state if read-only fs
    }
    res.json({ ok: true, siteConfig: runtimeSiteConfig });
  });

  app.get('/api/v1/admin/health-check', requireAdminAuth, async (_req: Request, res: Response) => {
    const ping = async (label: string, url: string, extraHeaders?: Record<string, string>) => {
      const start = Date.now();
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3500);
      try {
        const resp = await fetch(url, { headers: extraHeaders, signal: controller.signal });
        return { label, ok: resp.ok, status: resp.status, ms: Date.now() - start };
      } catch {
        return { label, ok: false, status: 0, ms: Date.now() - start };
      } finally {
        clearTimeout(t);
      }
    };

    const repo = getConfiguredGithubRepo();
    const ghHeaders: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Salat-App-Portal',
    };
    if (process.env.GITHUB_TOKEN?.trim()) {
      ghHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
    }

    const checks = await Promise.all([
      ping('مواقيت الصلاة المغربية (Habous)', `${UPSTREAM_BASE}/api/v1/health`),
      ping('خدمة المصحف الشريف', `${QURAN_API_BASE}/surah`),
      ...(repo
        ? [ping(`إصدارات GitHub (${repo})`, `https://api.github.com/repos/${repo}/releases/latest`, ghHeaders)]
        : []),
    ]);

    res.json({ checks });
  });

  app.post('/api/v1/apk-source', requireAdminAuth, express.json({ limit: '8kb' }), async (req: Request, res: Response) => {
    const rawRepo = typeof req.body?.githubRepo === 'string' ? req.body.githubRepo : '';
    const trimmed = rawRepo.trim();
    if (!trimmed) {
      runtimeGithubRepo = '';
      try {
        if (fs.existsSync(GITHUB_REPO_FILE)) fs.unlinkSync(GITHUB_REPO_FILE);
      } catch {
        // Ignore
      }
      res.json({ ok: true, githubRepo: '', releaseMeta: null });
      return;
    }

    const normalized = normalizeGithubRepo(trimmed);
    if (!normalized) {
      res.status(400).json({ error: 'صيغة مستودع GitHub غير صحيحة، مثال: username/salat-releases' });
      return;
    }
    runtimeGithubRepo = normalized;
    try {
      fs.writeFileSync(
        GITHUB_REPO_FILE,
        JSON.stringify({ githubRepo: normalized, updatedAt: new Date().toISOString() }),
        'utf8'
      );
    } catch {
      // Keep in-memory setting even if filesystem is read-only
    }
    cache.delete(`gh-release:${normalized}`);
    const releaseMeta = await fetchGithubReleaseMeta(normalized);
    res.json({ ok: true, githubRepo: normalized, releaseMeta });
  });

  app.get('/api/v1/apk-meta', async (req: Request, res: Response) => {
    const customUrl = sanitizeHttpUrl(runtimeSiteConfig.customApkUrl);
    const externalUrl = sanitizeHttpUrl(process.env.VITE_APK_DOWNLOAD_URL || '');
    const queryRepo = typeof req.query.repo === 'string' ? req.query.repo : '';
    const githubRepo = getConfiguredGithubRepo(queryRepo);
    const apkPath = findApkPath();

    if (githubRepo) {
      const ghMeta = await fetchGithubReleaseMeta(githubRepo);
      if (ghMeta) {
        res.json(ghMeta);
        return;
      }
    }

    if (customUrl) {
      res.json({
        available: true,
        source: 'env',
        downloadUrl: customUrl,
        version: '1.0.0',
        versionCode: 1,
        minAndroid: 'Android 7.0+',
        sizeLabel: 'APK',
        githubRepo,
      });
      return;
    }

    if (apkPath) {
      const stats = fs.statSync(apkPath);
      const sizeMb = (stats.size / (1024 * 1024)).toFixed(1);
      res.json({
        available: true,
        source: 'local',
        downloadUrl: '/api/v1/apk-download',
        version: '1.0.0',
        versionCode: 1,
        minAndroid: 'Android 7.0+',
        sizeLabel: `${sizeMb} MB`,
        githubRepo,
      });
      return;
    }

    if (externalUrl) {
      res.json({
        available: true,
        source: 'env',
        downloadUrl: externalUrl,
        version: '1.0.0',
        versionCode: 1,
        minAndroid: 'Android 7.0+',
        sizeLabel: 'APK',
        githubRepo,
      });
      return;
    }

    res.json({
      available: false,
      source: 'none',
      downloadUrl: null,
      version: '1.0.0',
      versionCode: 1,
      minAndroid: 'Android 7.0+',
      sizeLabel: '~18 MB',
      githubRepo,
    });
  });

  app.get('/api/v1/apk-download', async (req: Request, res: Response) => {
    const queryRepo = typeof req.query.repo === 'string' ? req.query.repo : '';
    const githubRepo = getConfiguredGithubRepo(queryRepo);

    if (githubRepo) {
      const ghMeta = (await fetchGithubReleaseMeta(githubRepo)) as {
        directGithubUrl?: string;
      } | null;
      if (ghMeta?.directGithubUrl) {
        res.redirect(302, ghMeta.directGithubUrl);
        return;
      }
    }

    const customUrl = sanitizeHttpUrl(runtimeSiteConfig.customApkUrl);
    if (customUrl) {
      res.redirect(302, customUrl);
      return;
    }

    const apkPath = findApkPath();
    if (!apkPath) {
      res.status(404).json({ error: 'APK binary not packaged on this server' });
      return;
    }
    res.download(apkPath, 'Salat-latest.apk');
  });

  // Ensure unknown /api routes always return JSON rather than SPA index.html
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  // Mount Vite in dev, or serve static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
