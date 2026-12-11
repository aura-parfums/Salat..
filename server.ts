import express from 'express';
import type { Request, Response } from 'express';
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
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function getCached(key: string): unknown | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

const QURAN_API_BASE = 'https://api.alquran.cloud/v1';

async function fetchExternalJson(url: string, retries = 1): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if ((response.status === 429 || response.status >= 500) && retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, 350));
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
      await new Promise((resolve) => setTimeout(resolve, 350));
      return fetchExternalJson(url, retries - 1);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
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

  // 2. Available Moroccan Cities (cached for 6 hours)
  app.get('/api/v1/available-cities', async (_req: Request, res: Response) => {
    const cacheKey = 'available-cities';
    const cached = getCached(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const { status, body } = await fetchUpstreamJson('/api/v1/available-cities');
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 6 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      res.status(502).json({ error: 'Failed to load available cities from upstream API' });
    }
  });

  // 3. Prayer Times for a City (cached for 30 minutes per cityId)
  app.get('/api/v1/prayer-times', async (req: Request, res: Response) => {
    const rawCityId = req.query.cityId;
    const cityIdStr = typeof rawCityId === 'string' ? rawCityId.trim() : '';

    if (!/^\d{1,5}$/.test(cityIdStr)) {
      res.status(400).json({ error: 'Invalid cityId parameter' });
      return;
    }

    const cacheKey = `prayer-times:${cityIdStr}`;
    const cached = getCached(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const { status, body } = await fetchUpstreamJson(`/api/v1/prayer-times?cityId=${cityIdStr}`);
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 30 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
      res.status(502).json({ error: 'Failed to load prayer times from upstream API' });
    }
  });

  // 4. OpenAPI Specification
  app.get('/api-docs.json', async (_req: Request, res: Response) => {
    const cacheKey = 'api-docs';
    const cached = getCached(cacheKey);
    if (cached) {
      res.json(cached);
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
    const cached = getCached(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const { status, body } = await fetchExternalJson(`${QURAN_API_BASE}/surah`);
      if (status >= 200 && status < 300) {
        setCached(cacheKey, body, 24 * 60 * 60 * 1000);
      }
      res.status(status).json(body);
    } catch {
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
    const cached = getCached(cacheKey);
    if (cached) {
      res.json(cached);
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
    const cached = getCached(cacheKey);
    if (cached) {
      res.json(cached);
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

  // 10. Android APK metadata & direct download when binary exists on disk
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

  app.get('/api/v1/apk-meta', (_req: Request, res: Response) => {
    const externalUrl = process.env.VITE_APK_DOWNLOAD_URL?.trim() || '';
    const apkPath = findApkPath();
    if (apkPath) {
      const stats = fs.statSync(apkPath);
      const sizeMb = (stats.size / (1024 * 1024)).toFixed(1);
      res.json({
        available: true,
        downloadUrl: '/api/v1/apk-download',
        version: '1.0.0',
        minAndroid: 'Android 7.0+',
        sizeLabel: `${sizeMb} MB`,
      });
      return;
    }

    if (externalUrl) {
      res.json({
        available: true,
        downloadUrl: externalUrl,
        version: '1.0.0',
        minAndroid: 'Android 7.0+',
        sizeLabel: 'APK',
      });
      return;
    }

    res.json({
      available: false,
      downloadUrl: null,
      version: '1.0.0',
      minAndroid: 'Android 7.0+',
      sizeLabel: '~18 MB',
    });
  });

  app.get('/api/v1/apk-download', (_req: Request, res: Response) => {
    const apkPath = findApkPath();
    if (!apkPath) {
      res.status(404).json({ error: 'APK binary not packaged on this server' });
      return;
    }
    res.download(apkPath, 'Salat-v1.0.0.apk');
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
