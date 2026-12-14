import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ttsAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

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

const ADMIN_FALLBACK_SALT = '124722a5030541dcf654972bdceb10ef';
const ADMIN_FALLBACK_SCRYPT_HEX =
  'd652b033fedde6189d3388922fd5799063715c06a48db0ef025fe454178b0f5ca34ca368ed6e33990d11e052246de731a0b2e2f76b6b506c56a9157d5cd62cfd';
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const loginFailures = new Map<string, { count: number; resetAt: number }>();

function getAdminSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.ADMIN_PASSCODE?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    ADMIN_FALLBACK_SCRYPT_HEX
  );
}

function createAdminSessionToken(expiresAt: number): string {
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp: expiresAt })).toString('base64url');
  const signature = crypto.createHmac('sha256', getAdminSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyAdminPassword(candidate: string): boolean {
  const configured =
    process.env.ADMIN_PASSCODE?.trim() || process.env.ADMIN_PASSWORD?.trim();
  if (configured) {
    const a = crypto.createHash('sha256').update(candidate, 'utf8').digest();
    const b = crypto.createHash('sha256').update(configured, 'utf8').digest();
    return crypto.timingSafeEqual(a, b);
  }
  try {
    const derived = crypto.scryptSync(candidate, ADMIN_FALLBACK_SALT, 64);
    const expected = Buffer.from(ADMIN_FALLBACK_SCRYPT_HEX, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

function isSessionValid(token: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, suppliedSignature] = parts;
  if (!payload || !suppliedSignature) return false;
  const expectedSignature = crypto
    .createHmac('sha256', getAdminSessionSecret())
    .update(payload)
    .digest('base64url');
  const supplied = Buffer.from(suppliedSignature);
  const expected = Buffer.from(expectedSignature);
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return false;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: unknown;
      exp?: unknown;
    };
    return claims.role === 'admin' && typeof claims.exp === 'number' && claims.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdminBearer(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isSessionValid(token)) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول كمشرف للمتابعة' });
    return;
  }
  next();
}

async function startServer(): Promise<express.Application> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));
  // Allow the native Android WebView to use the same authenticated admin API.
  app.use('/api/v1/admin', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Accept, Authorization, Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use('/api/v1/apk-source', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Accept, Authorization, Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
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

  // 10. Private Admin Auth, Site Config, Android APK metadata & GitHub auto-release sync
  const GITHUB_REPO_FILE = path.resolve(__dirname, '.salat-github-repo.json');
  const SITE_CONFIG_FILE = path.resolve(__dirname, '.salat-site-config.json');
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

  const DEFAULT_RELEASES_GITHUB_REPO = 'aura-parfums/salat-releases';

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
    return DEFAULT_RELEASES_GITHUB_REPO;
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
          downloadUrl: '/api/v1/apk-download',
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
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).size >= 100 * 1024) {
          return candidate;
        }
      } catch {
        // Ignore stat error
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
      configured: true,
      envLocked: true,
      authenticated: isSessionValid(token),
    });
  });

  app.post('/api/v1/admin/login', express.json({ limit: '4kb' }), (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const record = loginFailures.get(ip);
    if (record && record.resetAt > now && record.count >= 8) {
      res.status(429).json({ error: 'محاولات كثيرة جداً، انتظر قليلاً ثم أعد المحاولة.' });
      return;
    }

    const body = (req.body || {}) as { password?: unknown; passcode?: unknown };
    const rawCandidate = typeof body.password === 'string' ? body.password : body.passcode;
    const candidate = typeof rawCandidate === 'string' ? rawCandidate.trim() : '';
    if (!candidate || candidate.length > 128) {
      res.status(400).json({ error: 'يرجى إدخال كلمة المرور' });
      return;
    }

    if (!verifyAdminPassword(candidate)) {
      const currentCount = record && record.resetAt > now ? record.count + 1 : 1;
      loginFailures.set(ip, { count: currentCount, resetAt: now + 5 * 60 * 1000 });
      res.status(401).json({ error: 'كلمة المرور غير صحيحة' });
      return;
    }

    loginFailures.delete(ip);
    const expiresAt = now + ADMIN_SESSION_TTL_MS;
    const token = createAdminSessionToken(expiresAt);
    res.json({ ok: true, token, expiresAt });
  });

  app.post('/api/v1/admin/logout', (_req: Request, res: Response) => {
    // Admin tokens are short-lived signed tokens; the client discards the token on logout.
    res.json({ ok: true });
  });

  app.get('/api/v1/admin/overview', requireAdminBearer, async (_req: Request, res: Response) => {
    const githubRepo = getConfiguredGithubRepo();
    const ghMeta = githubRepo ? await fetchGithubReleaseMeta(githubRepo) : null;
    res.json({
      githubRepo,
      siteConfig: runtimeSiteConfig,
      releaseMeta: ghMeta,
      envStatus: {
        hasAdminPasscodeEnv: Boolean(
          process.env.ADMIN_PASSCODE?.trim() || process.env.ADMIN_PASSWORD?.trim()
        ),
        hasGithubRepoEnv: Boolean((process.env.GITHUB_REPO || process.env.VITE_GITHUB_REPO)?.trim()),
        hasGithubTokenEnv: Boolean(process.env.GITHUB_TOKEN?.trim()),
      },
    });
  });

  app.post('/api/v1/admin/config', requireAdminBearer, express.json({ limit: '8kb' }), (req: Request, res: Response) => {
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

  app.get('/api/v1/admin/health-check', requireAdminBearer, async (_req: Request, res: Response) => {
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

  app.post('/api/v1/apk-source', requireAdminBearer, express.json({ limit: '8kb' }), async (req: Request, res: Response) => {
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

  app.get('/api/v1/apk-meta', async (_req: Request, res: Response) => {
    const customUrl = sanitizeHttpUrl(runtimeSiteConfig.customApkUrl);
    const externalUrl = sanitizeHttpUrl(process.env.VITE_APK_DOWNLOAD_URL || '');
    const githubRepo = getConfiguredGithubRepo();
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

    if (githubRepo) {
      res.json({
        available: true,
        source: 'github',
        downloadUrl: '/api/v1/apk-download',
        directGithubUrl: `https://github.com/${githubRepo}/releases/latest/download/Salat-latest.apk`,
        version: '',
        versionCode: 0,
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
      sizeLabel: '~26.6 MB',
      githubRepo,
    });
  });

  app.get('/api/v1/apk-download', async (_req: Request, res: Response) => {
    const githubRepo = getConfiguredGithubRepo();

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
    if (apkPath) {
      res.download(apkPath, 'Salat-latest.apk');
      return;
    }

    if (githubRepo) {
      res.redirect(302, `https://github.com/${githubRepo}/releases/latest/download/Salat-latest.apk`);
      return;
    }

    res.status(404).json({ error: 'APK binary not packaged on this server' });
  });

  // 11. User Bug Reports (Public Rate-Limited Submission + Admin-Only Management)
  const BUG_REPORTS_FILE = path.resolve(__dirname, '.salat-bug-reports.json');
  const MAX_STORED_BUG_REPORTS = 300;
  const VALID_BUG_CATEGORIES = new Set([
    'prayer_adhan',
    'quran',
    'adhkar_tasbih',
    'settings_widget',
    'website',
    'other',
  ]);
  const VALID_BUG_STATUSES = new Set(['open', 'in_progress', 'resolved']);
  const bugReportSubmissions = new Map<string, { count: number; resetAt: number }>();

  interface StoredBugReport {
    id: string;
    category: string;
    description: string;
    contact: string;
    status: 'open' | 'in_progress' | 'resolved';
    adminNote: string;
    createdAt: string;
    updatedAt: string;
    diagnostics: {
      appVersion: string;
      platform: string;
      cityName: string;
      theme: string;
      screen: string;
    };
  }

  const readBugReports = (): StoredBugReport[] => {
    try {
      if (!fs.existsSync(BUG_REPORTS_FILE)) return [];
      const raw = fs.readFileSync(BUG_REPORTS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as StoredBugReport[]) : [];
    } catch {
      return [];
    }
  };

  let runtimeBugReports: StoredBugReport[] = readBugReports();

  const persistBugReports = (list: StoredBugReport[]): void => {
    runtimeBugReports = list.slice(0, MAX_STORED_BUG_REPORTS);
    try {
      fs.writeFileSync(BUG_REPORTS_FILE, JSON.stringify(runtimeBugReports, null, 2), 'utf8');
    } catch {
      // Keep in-memory state if filesystem is read-only
    }
  };

  const setPublicBugCorsHeaders = (res: Response): void => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  };

  // 11. Anonymous Daily Active App Installations (rolling 24-hour window)
  const getUsageRedisConfig = () => {
    const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
    const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
    return url && token ? { url, token } : null;
  };

  const runUsageRedisPipeline = async (commands: string[][]): Promise<unknown[]> => {
    const config = getUsageRedisConfig();
    if (!config) throw new Error('DAU_STORAGE_NOT_CONFIGURED');
    const response = await fetch(`${config.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
    });
    if (!response.ok) throw new Error('DAU_STORAGE_REQUEST_FAILED');
    const payload = (await response.json()) as Array<{ result?: unknown; error?: string }>;
    if (!Array.isArray(payload) || payload.some((item) => item.error)) {
      throw new Error('DAU_STORAGE_RESPONSE_INVALID');
    }
    return payload.map((item) => item.result);
  };

  const ACTIVE_USERS_KEY = 'salatk:analytics:active-installations:24h';
  const ACTIVE_USERS_WINDOW_MS = 24 * 60 * 60 * 1000;
  const usageCors = (res: Response): void => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  };

  app.options('/api/v1/usage/active', (_req: Request, res: Response) => {
    usageCors(res);
    res.status(204).end();
  });

  app.post('/api/v1/usage/active', async (req: Request, res: Response) => {
    usageCors(res);
    const installationId = typeof req.body?.installationId === 'string' ? req.body.installationId.trim() : '';
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(installationId)) {
      res.status(400).json({ error: 'Invalid installation identifier' });
      return;
    }
    if (!getUsageRedisConfig()) {
      res.status(503).json({ error: 'Daily active user analytics storage is not configured.' });
      return;
    }

    const now = Date.now();
    const cutoff = now - ACTIVE_USERS_WINDOW_MS;
    const privacySecret = process.env.DAU_HASH_SECRET?.trim() || process.env.ADMIN_PASSCODE?.trim() || process.env.ADMIN_PASSWORD?.trim() || 'salatk-anonymous-usage-v1';
    const anonymousMember = crypto.createHash('sha256').update(`${privacySecret}:${installationId}`).digest('hex');
    try {
      await runUsageRedisPipeline([
        ['ZADD', ACTIVE_USERS_KEY, String(now), anonymousMember],
        ['ZREMRANGEBYSCORE', ACTIVE_USERS_KEY, '-inf', String(cutoff)],
      ]);
      res.status(202).json({ ok: true });
    } catch {
      res.status(503).json({ error: 'Daily active user analytics storage is temporarily unavailable.' });
    }
  });

  app.get('/api/v1/admin/analytics/active-users', requireAdminBearer, async (_req: Request, res: Response) => {
    if (!getUsageRedisConfig()) {
      res.status(503).json({ error: 'إحصائية المستخدمين تحتاج إلى إعداد KV_REST_API_URL و KV_REST_API_TOKEN في Vercel.' });
      return;
    }
    const now = Date.now();
    try {
      const results = await runUsageRedisPipeline([
        ['ZREMRANGEBYSCORE', ACTIVE_USERS_KEY, '-inf', String(now - ACTIVE_USERS_WINDOW_MS)],
        ['ZCARD', ACTIVE_USERS_KEY],
      ]);
      const count = Number(results[1]);
      if (!Number.isFinite(count) || count < 0) throw new Error('Invalid active user count');
      res.json({ activeUsers24h: count, windowHours: 24, updatedAt: new Date(now).toISOString() });
    } catch {
      res.status(503).json({ error: 'تعذر قراءة إحصائية المستخدمين من مخزن البيانات.' });
    }
  });

  app.options('/api/v1/bug-reports', (_req: Request, res: Response) => {
    setPublicBugCorsHeaders(res);
    res.status(204).end();
  });

  app.post('/api/v1/bug-reports', express.json({ limit: '12kb' }), (req: Request, res: Response) => {
    setPublicBugCorsHeaders(res);

    const ip = getClientIp(req);
    const now = Date.now();
    const limiter = bugReportSubmissions.get(ip);
    if (limiter && limiter.resetAt > now && limiter.count >= 6) {
      res.status(429).json({
        error: 'تم إرسال عدة بلاغات متتالية، يرجى الانتظار قليلاً قبل المحاولة مجدداً.',
      });
      return;
    }

    const body = (req.body || {}) as {
      category?: unknown;
      description?: unknown;
      contact?: unknown;
      diagnostics?: unknown;
    };

    const category =
      typeof body.category === 'string' && VALID_BUG_CATEGORIES.has(body.category)
        ? body.category
        : 'other';

    const description =
      typeof body.description === 'string'
        ? body.description.replace(/\r\n/g, '\n').trim()
        : '';

    if (description.length < 10) {
      res.status(400).json({ error: 'يرجى كتابة وصف واضح للمشكلة (10 أحرف على الأقل).' });
      return;
    }
    if (description.length > 1500) {
      res.status(400).json({ error: 'وصف المشكلة طويل جداً (الحد الأقصى 1500 حرف).' });
      return;
    }

    const contact =
      typeof body.contact === 'string' ? body.contact.trim().slice(0, 120) : '';

    const rawDiag =
      body.diagnostics && typeof body.diagnostics === 'object'
        ? (body.diagnostics as Record<string, unknown>)
        : {};
    const cleanDiagText = (val: unknown, maxLen: number) =>
      typeof val === 'string' ? val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen) : '';

    const idSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const nowIso = new Date().toISOString();
    const report: StoredBugReport = {
      id: `RPT-${idSuffix}`,
      category,
      description,
      contact,
      status: 'open',
      adminNote: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      diagnostics: {
        appVersion: cleanDiagText(rawDiag.appVersion, 40) || 'web',
        platform: cleanDiagText(rawDiag.platform, 40) || 'web',
        cityName: cleanDiagText(rawDiag.cityName, 60),
        theme: cleanDiagText(rawDiag.theme, 16),
        screen: cleanDiagText(rawDiag.screen, 40),
      },
    };

    const nextCount = limiter && limiter.resetAt > now ? limiter.count + 1 : 1;
    bugReportSubmissions.set(ip, {
      count: nextCount,
      resetAt: limiter && limiter.resetAt > now ? limiter.resetAt : now + 15 * 60 * 1000,
    });

    persistBugReports([report, ...runtimeBugReports]);
    res.status(201).json({
      ok: true,
      reportId: report.id,
      createdAt: report.createdAt,
    });
  });

  app.get('/api/v1/admin/bug-reports', requireAdminBearer, (_req: Request, res: Response) => {
    const reports = runtimeBugReports;
    const open = reports.filter((r) => r.status === 'open').length;
    const inProgress = reports.filter((r) => r.status === 'in_progress').length;
    const resolved = reports.filter((r) => r.status === 'resolved').length;
    res.json({
      reports,
      counts: {
        total: reports.length,
        open,
        inProgress,
        resolved,
      },
    });
  });

  app.patch(
    '/api/v1/admin/bug-reports/:id',
    requireAdminBearer,
    express.json({ limit: '6kb' }),
    (req: Request, res: Response) => {
      const reportId = String(req.params.id || '').trim();
      if (!/^RPT-[A-Z0-9]{4,12}$/.test(reportId)) {
        res.status(400).json({ error: 'معرّف البلاغ غير صالح' });
        return;
      }

      const idx = runtimeBugReports.findIndex((r) => r.id === reportId);
      if (idx === -1) {
        res.status(404).json({ error: 'البلاغ غير موجود' });
        return;
      }

      const existing = runtimeBugReports[idx];
      const nextStatus =
        typeof req.body?.status === 'string' && VALID_BUG_STATUSES.has(req.body.status)
          ? (req.body.status as StoredBugReport['status'])
          : existing.status;
      const nextNote =
        typeof req.body?.adminNote === 'string'
          ? req.body.adminNote.trim().slice(0, 400)
          : existing.adminNote;

      const updated: StoredBugReport = {
        ...existing,
        status: nextStatus,
        adminNote: nextNote,
        updatedAt: new Date().toISOString(),
      };
      const nextList = [...runtimeBugReports];
      nextList[idx] = updated;
      persistBugReports(nextList);
      res.json({ ok: true, report: updated });
    }
  );

  app.delete('/api/v1/admin/bug-reports/:id', requireAdminBearer, (req: Request, res: Response) => {
    const reportId = String(req.params.id || '').trim();
    if (!/^RPT-[A-Z0-9]{4,12}$/.test(reportId)) {
      res.status(400).json({ error: 'معرّف البلاغ غير صالح' });
      return;
    }
    const nextList = runtimeBugReports.filter((r) => r.id !== reportId);
    if (nextList.length === runtimeBugReports.length) {
      res.status(404).json({ error: 'البلاغ غير موجود' });
      return;
    }
    persistBugReports(nextList);
    res.json({ ok: true });
  });

  // Gemini TTS Arabic Voiceover Endpoint for Promo Studio
  const VALID_TTS_VOICES = new Set(['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr', 'Aoede']);
  const ttsRateLimiter = new Map<string, { count: number; resetAt: number }>();

  app.options('/api/v1/tts-voiceover', (_req: Request, res: Response) => {
    setPublicBugCorsHeaders(res);
    res.status(204).end();
  });

  app.post(
    '/api/v1/tts-voiceover',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      setPublicBugCorsHeaders(res);

      if (!ttsAi) {
        res.status(503).json({
          error: 'خدمة التعليق الصوتي بالذكاء الاصطناعي غير مفعّلة على الخادم حالياً.',
        });
        return;
      }

      const ip = getClientIp(req);
      const nowMs = Date.now();
      const limiter = ttsRateLimiter.get(ip);
      if (limiter && limiter.resetAt > nowMs && limiter.count >= 80) {
        res.status(429).json({
          error: 'تم بلوغ الحد المؤقت لطلبات التعليق الصوتي، يرجى الانتظار قليلاً ثم المحاولة.',
        });
        return;
      }

      const body = (req.body || {}) as {
        text?: unknown;
        voiceName?: unknown;
        style?: unknown;
        hq?: unknown;
      };

      const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
      if (text.length < 2 || text.length > 2200) {
        res.status(400).json({
          error: 'نص التعليق الصوتي يجب أن يكون بين حرفين و2200 حرف.',
        });
        return;
      }

      const voiceName =
        typeof body.voiceName === 'string' && VALID_TTS_VOICES.has(body.voiceName)
          ? body.voiceName
          : 'Charon';

      const style =
        typeof body.style === 'string' && body.style.trim().length > 0
          ? body.style.replace(/[\r\n]+/g, ' ').trim().slice(0, 350)
          : 'Professional Arabic commercial voiceover narrator, warm, clear, engaging, confident Modern Standard Arabic articulation with natural pacing.';

      const preferHq = body.hq === true;
      const modelsToTry = preferHq
        ? (['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const)
        : (['gemini-3.8-flash-lite-tts'] as const);

      const nextCount = limiter && limiter.resetAt > nowMs ? limiter.count + 1 : 1;
      ttsRateLimiter.set(ip, {
        count: nextCount,
        resetAt: limiter && limiter.resetAt > nowMs ? limiter.resetAt : nowMs + 15 * 60 * 1000,
      });

      let lastErr: unknown = null;
      for (const model of modelsToTry) {
        try {
          const response = await ttsAi.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text,
                    speechMetadata: {
                      style,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          });

          const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          const mimeType =
            response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.mimeType || 'audio/wav';

          if (base64Audio && typeof base64Audio === 'string' && base64Audio.length > 64) {
            res.json({
              ok: true,
              audioBase64: base64Audio,
              mimeType,
              voiceName,
              model,
            });
            return;
          }
        } catch (err) {
          lastErr = err;
        }
      }

      const errMsg = lastErr instanceof Error ? lastErr.message : 'TTS generation failed';
      console.error('[TTS Voiceover error]:', errMsg);
      res.status(502).json({
        error: 'تعذر توليد مقطع التعليق الصوتي حالياً، يرجى المحاولة مرة أخرى.',
      });
    }
  );

  // Ensure unknown /api routes always return JSON rather than SPA index.html
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  // Vercel serves the static Vite output separately and forwards /api/* to api/[...path].ts.
  // Return the configured Express app instead of starting a long-lived listener.
  if (process.env.VERCEL) {
    return app;
  }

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
  return app;
}

export const serverAppPromise = startServer();
