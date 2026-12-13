import {
  AI_VOICEOVER_TONES,
  AiVoiceoverToneId,
  AiVoiceoverVoiceId,
  PROMO_SHORT_DOMAIN,
  PROMO_TARGET_URL,
  PromoAudioPreset,
  PromoScene,
  PromoVideoSpec,
} from './promoVideos';
import type { ShowcaseScreenId } from '../components/AppScreenshotsGallery';
import { BadgeEmblem } from './achievementsEngine';
import appEmblemUrl from '../assets/images/salat_app_icon_v2_1797088717521.jpg';
import mosqueFajrUrl from '../assets/images/mosque_fajr_dawn_1796943976518.jpg';
import adhanMinaretUrl from '../assets/images/adhan_minaret_night_v2_1797088717267.jpg';
import mosqueDuskUrl from '../assets/images/mosque_horizon_dusk_v2_1797088718285.jpg';
import heroSanctuaryUrl from '../assets/images/website_hero_sanctuary_v2_1797088716140.jpg';
import mosqueAsrUrl from '../assets/images/mosque_asr_afternoon_1796943976038.jpg';

export type PromoAudioMode = PromoAudioPreset;

export type CapturedScreensMap = Partial<Record<ShowcaseScreenId, HTMLImageElement>>;

export interface PromoVoiceoverSubtitleCue {
  sceneIndex: number;
  startSec: number;
  endSec: number;
  textAr: string;
}

export interface PromoVoiceoverTrack {
  videoId: string;
  voiceName: AiVoiceoverVoiceId;
  toneId: AiVoiceoverToneId;
  fullAudioBuffer: AudioBuffer;
  fullWavBlob: Blob;
  syncedScenes: PromoScene[];
  subtitleCues: PromoVoiceoverSubtitleCue[];
  totalDurationSec: number;
}

export interface ExportPromoResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  ext: 'mp4' | 'webm';
}

export const PROMO_EXPORT_WIDTH = 1080;
export const PROMO_EXPORT_HEIGHT = 1920;

const PHONE_LOGICAL_W = 390;
const PHONE_LOGICAL_H = 786;

const YASSER_AUDIO_URLS: Record<'yasser_zumar' | 'yasser_muminun', string> = {
  yasser_zumar: '/assets/audio/yasser_zumar_53.mp3',
  yasser_muminun: '/assets/audio/yasser_muminun_1.mp3',
};

interface PromoAssets {
  appEmblem: HTMLImageElement | null;
  mosqueFajr: HTMLImageElement | null;
  adhanMinaret: HTMLImageElement | null;
  mosqueDusk: HTMLImageElement | null;
  heroSanctuary: HTMLImageElement | null;
  mosqueAsr: HTMLImageElement | null;
}

let cachedAssetsPromise: Promise<PromoAssets> | null = null;
const cachedAudioArrayBuffers = new Map<string, Promise<ArrayBuffer | null>>();

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function fetchAudioBufferCached(url: string): Promise<ArrayBuffer | null> {
  const existing = cachedAudioArrayBuffers.get(url);
  if (existing) return existing;
  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .catch(() => {
      cachedAudioArrayBuffers.delete(url);
      return null;
    });
  cachedAudioArrayBuffers.set(url, promise);
  return promise;
}

export function loadPromoAssets(): Promise<PromoAssets> {
  if (typeof window !== 'undefined') {
    void fetchAudioBufferCached(YASSER_AUDIO_URLS.yasser_zumar);
    void fetchAudioBufferCached(YASSER_AUDIO_URLS.yasser_muminun);
  }

  if (!cachedAssetsPromise) {
    cachedAssetsPromise = Promise.all([
      loadImageSafe(appEmblemUrl),
      loadImageSafe(mosqueFajrUrl),
      loadImageSafe(adhanMinaretUrl),
      loadImageSafe(mosqueDuskUrl),
      loadImageSafe(heroSanctuaryUrl),
      loadImageSafe(mosqueAsrUrl),
      typeof document !== 'undefined' && 'fonts' in document
        ? document.fonts.ready.catch(() => undefined)
        : Promise.resolve(),
    ]).then(([appEmblem, mosqueFajr, adhanMinaret, mosqueDusk, heroSanctuary, mosqueAsr]) => ({
      appEmblem,
      mosqueFajr,
      adhanMinaret,
      mosqueDusk,
      heroSanctuary,
      mosqueAsr,
    }));
  }
  return cachedAssetsPromise;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const p = clamp01(t);
  const pa = hexA.replace('#', '');
  const pb = hexB.replace('#', '');
  const r1 = parseInt(pa.slice(0, 2), 16);
  const g1 = parseInt(pa.slice(2, 4), 16);
  const b1 = parseInt(pa.slice(4, 6), 16);
  const r2 = parseInt(pb.slice(0, 2), 16);
  const g2 = parseInt(pb.slice(2, 4), 16);
  const b2 = parseInt(pb.slice(4, 6), 16);
  const r = Math.round(lerp(r1, r2, p));
  const g = Math.round(lerp(g1, g2, p));
  const b = Math.round(lerp(b1, b2, p));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient
) {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  lineWidth = 1
) {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(dw / iw, dh / ih) * zoom;
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawCenteredWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const lines = wrapArabicLines(ctx, text, maxWidth);
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], centerX, startY + i * lineHeight);
  }
  return startY + lines.length * lineHeight;
}

/**
 * Exact Path2D vector icons copied 1:1 from src/components/SalatIcons.tsx (24x24 viewBox)
 */
type SalatIconName =
  | 'mosque'
  | 'tasbih'
  | 'mushaf'
  | 'gear'
  | 'kaaba'
  | 'lantern'
  | 'rubElHizb'
  | 'mihrabPin'
  | 'minaretBell'
  | 'prayerLock'
  | 'fajrDawn'
  | 'sunriseGlow'
  | 'sunRadiant'
  | 'asrAfternoon'
  | 'maghribSunset'
  | 'crescentMoon'
  | 'shareCard'
  | 'soundOn'
  | 'soundOff'
  | 'bookmark'
  | 'speedFeather'
  | 'widgetMosaic'
  | 'hadithScroll';

function strokeP2D(ctx: CanvasRenderingContext2D, d: string) {
  ctx.stroke(new Path2D(d));
}

function fillP2D(ctx: CanvasRenderingContext2D, d: string) {
  ctx.fill(new Path2D(d));
}

function drawSalatIcon(
  ctx: CanvasRenderingContext2D,
  name: SalatIconName,
  x: number,
  y: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const fillTinted = (d: string, opacity: number) => {
    ctx.save();
    ctx.globalAlpha *= opacity;
    fillP2D(ctx, d);
    ctx.restore();
    strokeP2D(ctx, d);
  };

  switch (name) {
    case 'mosque': {
      strokeP2D(ctx, 'M10.8 1.9a1.35 1.35 0 0 0 2.4 0');
      strokeP2D(ctx, 'M12 3v1.7');
      fillTinted('M5.5 12.5c0-3.4 2.4-6 6.5-7.8 4.1 1.8 6.5 4.4 6.5 7.8Z', 0.14);
      strokeP2D(ctx, 'M3.5 12.5h17');
      strokeP2D(ctx, 'M5 12.5v8h4.6v-3.6a2.4 2.4 0 0 1 4.8 0v3.6H19v-8');
      strokeP2D(ctx, 'M3.5 20.5h17');
      break;
    }
    case 'tasbih': {
      ctx.save();
      ctx.globalAlpha *= 0.4;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(12, 9.8, 6.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      const beads: Array<[number, number]> = [
        [12, 3.6],
        [16.85, 5.93],
        [18.04, 11.18],
        [14.69, 15.39],
        [9.31, 15.39],
        [5.96, 11.18],
        [7.15, 5.93],
      ];
      for (const [bx, by] of beads) {
        ctx.beginPath();
        ctx.arc(bx, by, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      fillTinted('M12 15.8c1.1 0 1.8.8 1.8 1.8 0 .9-.7 1.6-1.8 1.6s-1.8-.7-1.8-1.6c0-1 .7-1.8 1.8-1.8Z', 0.2);
      strokeP2D(ctx, 'M11.3 19.3L10.3 21.6');
      strokeP2D(ctx, 'M12.7 19.3l1 2.3');
      break;
    }
    case 'mushaf': {
      fillTinted('M3.2 5.8c2.9-.8 6.1-.3 8.8 2 2.7-2.3 5.9-2.8 8.8-2v12c-2.9-.8-6.1-.3-8.8 2-2.7-2.3-5.9-2.8-8.8-2v-12Z', 0.12);
      strokeP2D(ctx, 'M12 7.8v12');
      ctx.lineWidth = 1.5;
      strokeP2D(ctx, 'M6.3 10.2h2.9M6.3 13.4h2.5M14.8 10.2h2.9M15.2 13.4h2.5');
      break;
    }
    case 'gear': {
      fillTinted(
        'M10.4 3.2h3.2l.5 2.1a6.9 6.9 0 0 1 1.7.7l1.9-1.1 2.2 2.2-1.1 1.9c.3.5.5 1.1.7 1.7l2.1.5v3.2l-2.1.5a6.9 6.9 0 0 1-.7 1.7l1.1 1.9-2.2 2.2-1.9-1.1a6.9 6.9 0 0 1-1.7.7l-.5 2.1h-3.2l-.5-2.1a6.9 6.9 0 0 1-1.7-.7l-1.9 1.1-2.2-2.2 1.1-1.9a6.9 6.9 0 0 1-.7-1.7l-2.1-.5v-3.2l2.1-.5a6.9 6.9 0 0 1 .7-1.7L4.1 7.1l2.2-2.2 1.9 1.1c.5-.3 1.1-.5 1.7-.7l.5-2.1Z',
        0.12
      );
      ctx.beginPath();
      ctx.arc(12, 12, 3, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'kaaba': {
      ctx.save();
      ctx.globalAlpha *= 0.7;
      ctx.beginPath();
      ctx.arc(12, 12, 9.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.lineWidth = 1.6;
      strokeP2D(ctx, 'M12 2.8v1.7M12 19.5v1.7M2.8 12h1.7M19.5 12h1.7');
      ctx.lineWidth = 1.75;
      ctx.save();
      ctx.globalAlpha *= 0.18;
      fillRoundedRect(ctx, 8.2, 8.2, 7.6, 7.6, 1.2, color);
      ctx.restore();
      strokeRoundedRect(ctx, 8.2, 8.2, 7.6, 7.6, 1.2, color, 1.75);
      ctx.lineWidth = 1.6;
      strokeP2D(ctx, 'M8.4 11h7.2');
      break;
    }
    case 'lantern': {
      ctx.beginPath();
      ctx.arc(12, 3.5, 1.2, 0, Math.PI * 2);
      ctx.stroke();
      strokeP2D(ctx, 'M8.2 8.2c.8-2.2 2.2-3.4 3.8-3.4s3 1.2 3.8 3.4');
      fillTinted('M7.2 8.2h9.6l1.1 4.4-2.1 5.6H8.2L6.1 12.6l1.1-4.4Z', 0.14);
      fillP2D(ctx, 'M12 10.6c1.2 1.3 1.8 2.4 1.8 3.3a1.8 1.8 0 1 1-3.6 0c0-.9.6-2 1.8-3.3Z');
      strokeP2D(ctx, 'M9.5 18.2l-1 2.3h7l-1-2.3');
      break;
    }
    case 'rubElHizb': {
      fillTinted(
        'M12 2.6l2.5 3.1 4-.5-.5 4 3.1 2.8-3.1 2.8.5 4-4-.5L12 21.4l-2.5-3.1-4 .5.5-4L2.9 12 6 9.2l-.5-4 4 .5L12 2.6Z',
        0.15
      );
      ctx.beginPath();
      ctx.arc(12, 12, 2.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'mihrabPin': {
      fillTinted(
        'M12 2.6C7.8 2.6 4.5 5.9 4.5 10.1c0 5.1 6.3 10.3 7.1 11 .25.2.55.2.8 0 .8-.7 7.1-5.9 7.1-11 0-4.2-3.3-7.5-7.5-7.5Z',
        0.14
      );
      strokeP2D(ctx, 'M9.6 13.2v-2.4c0-1.4 1-2.5 2.4-3.2 1.4.7 2.4 1.8 2.4 3.2v2.4h-4.8Z');
      break;
    }
    case 'minaretBell': {
      strokeP2D(ctx, 'M12 2.6v1.6');
      fillTinted('M6.4 15.2v-4.6a5.6 5.6 0 0 1 11.2 0v4.6l1.4 1.8a.6.6 0 0 1-.48 1H5.48a.6.6 0 0 1-.48-1l1.4-1.8Z', 0.14);
      strokeP2D(ctx, 'M9.8 18a2.2 2.2 0 0 0 4.4 0');
      break;
    }
    case 'prayerLock': {
      ctx.lineWidth = 1.8;
      strokeP2D(ctx, 'M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7');
      ctx.save();
      ctx.globalAlpha *= 0.15;
      fillRoundedRect(ctx, 5.5, 10.5, 13, 9.5, 2.4, color);
      ctx.restore();
      strokeRoundedRect(ctx, 5.5, 10.5, 13, 9.5, 2.4, color, 1.8);
      ctx.beginPath();
      ctx.arc(12, 14.5, 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      strokeP2D(ctx, 'M12 15.8v1.7');
      break;
    }
    case 'fajrDawn': {
      fillTinted('M13.8 11.8A5.2 5.2 0 0 1 7.2 5.2a5.4 5.4 0 1 0 6.6 6.6Z', 0.18);
      ctx.lineWidth = 1.6;
      strokeP2D(ctx, 'M17.5 5.2v2.4M16.3 6.4h2.4');
      ctx.lineWidth = 1.75;
      strokeP2D(ctx, 'M3.5 18.2h17');
      ctx.save();
      ctx.globalAlpha *= 0.6;
      strokeP2D(ctx, 'M7.5 21h9');
      ctx.restore();
      break;
    }
    case 'sunriseGlow': {
      fillTinted('M7.2 17.2a4.8 4.8 0 0 1 9.6 0Z', 0.18);
      strokeP2D(ctx, 'M12 5.4v2.6');
      strokeP2D(ctx, 'M5.6 9.8l1.8 1.6');
      strokeP2D(ctx, 'M18.4 9.8l-1.8 1.6');
      strokeP2D(ctx, 'M3.5 17.2h17');
      ctx.save();
      ctx.globalAlpha *= 0.6;
      strokeP2D(ctx, 'M7.5 20.5h9');
      ctx.restore();
      break;
    }
    case 'sunRadiant': {
      ctx.save();
      ctx.globalAlpha *= 0.18;
      ctx.beginPath();
      ctx.arc(12, 12, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(12, 12, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      strokeP2D(ctx, 'M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21');
      strokeP2D(ctx, 'M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6');
      break;
    }
    case 'asrAfternoon': {
      ctx.lineWidth = 1.6;
      strokeP2D(ctx, 'M15.2 4.2v1.6M19.8 8.8h-1.6M18.5 5.5l-1.1 1.1');
      ctx.lineWidth = 1.75;
      fillTinted('M12.3 9.2a3.2 3.2 0 1 1 5.6 2.6', 0.14);
      fillTinted('M7.2 19h9.2a3.1 3.1 0 0 0 .3-6.18 4.4 4.4 0 0 0-8.46-1.08A3.3 3.3 0 0 0 7.2 19Z', 0.16);
      break;
    }
    case 'maghribSunset': {
      fillTinted('M7.4 17.4a4.6 4.6 0 0 1 9.2 0Z', 0.2);
      strokeP2D(ctx, 'M3.5 17.4h17');
      ctx.save();
      ctx.globalAlpha *= 0.6;
      strokeP2D(ctx, 'M8 20.5h8');
      ctx.restore();
      ctx.lineWidth = 1.6;
      strokeP2D(ctx, 'M12 6.2v3.6M10.2 8.2L12 10l1.8-1.8');
      ctx.beginPath();
      ctx.arc(17.8, 7.2, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'crescentMoon': {
      fillTinted('M19.2 14.4A7.6 7.6 0 0 1 9.6 4.8a7.8 7.8 0 1 0 9.6 9.6Z', 0.18);
      ctx.lineWidth = 1.6;
      strokeP2D(ctx, 'M17.4 5.2v2.6M16.1 6.5h2.6');
      break;
    }
    case 'shareCard': {
      for (const [cx, cy] of [
        [17.5, 5.5],
        [6.5, 12],
        [17.5, 18.5],
      ]) {
        ctx.save();
        ctx.globalAlpha *= 0.16;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      strokeP2D(ctx, 'M8.6 10.8l6.8-4.1');
      strokeP2D(ctx, 'M8.6 13.2l6.8 4.1');
      break;
    }
    case 'soundOn': {
      fillTinted('M4.5 9.5h3.1l4.8-4v13l-4.8-4H4.5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z', 0.15);
      strokeP2D(ctx, 'M15.8 9.2a4 4 0 0 1 0 5.6');
      strokeP2D(ctx, 'M18.4 6.8a7.4 7.4 0 0 1 0 10.4');
      break;
    }
    case 'soundOff': {
      fillTinted('M4.5 9.5h3.1l4.8-4v13l-4.8-4H4.5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z', 0.12);
      strokeP2D(ctx, 'M16 9.5l4.4 4.4M20.4 9.5L16 13.9');
      break;
    }
    case 'bookmark': {
      fillTinted('M6.8 3.6h10.4a1.3 1.3 0 0 1 1.3 1.3v15.5L12 16.3l-6.5 4.1V4.9a1.3 1.3 0 0 1 1.3-1.3Z', 0.16);
      ctx.lineWidth = 1.5;
      strokeP2D(ctx, 'M9.5 8.5h5');
      break;
    }
    case 'speedFeather': {
      fillTinted('M13.2 2.8L5.2 13.4h6.1l-1 7.8 8.5-10.6h-6.1l.5-7.8Z', 0.16);
      break;
    }
    case 'widgetMosaic': {
      ctx.save();
      ctx.globalAlpha *= 0.16;
      fillRoundedRect(ctx, 3.5, 3.5, 7.2, 7.2, 1.8, color);
      fillRoundedRect(ctx, 13.3, 13.3, 7.2, 7.2, 1.8, color);
      ctx.restore();
      strokeRoundedRect(ctx, 3.5, 3.5, 7.2, 7.2, 1.8, color, 1.75);
      strokeRoundedRect(ctx, 13.3, 3.5, 7.2, 7.2, 1.8, color, 1.75);
      strokeRoundedRect(ctx, 3.5, 13.3, 7.2, 7.2, 1.8, color, 1.75);
      strokeRoundedRect(ctx, 13.3, 13.3, 7.2, 7.2, 1.8, color, 1.75);
      break;
    }
    case 'hadithScroll': {
      fillTinted('M6.5 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z', 0.12);
      ctx.lineWidth = 1.65;
      strokeP2D(ctx, 'M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5');
      break;
    }
  }
  ctx.restore();
}

/**
 * Crisp 1:1 Canvas vector port of ornamental medallions from src/components/BadgeEmblems.tsx (64x64 viewBox)
 */
function drawBadgeMedallion(
  ctx: CanvasRenderingContext2D,
  emblem: BadgeEmblem,
  x: number,
  y: number,
  size: number,
  unlocked = true
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 64, size / 64);
  if (!unlocked) ctx.globalAlpha *= 0.55;

  const circleBg = (bg: string, strokeCol: string, sw = 2.2) => {
    ctx.beginPath();
    ctx.arc(32, 32, 29, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = sw;
    ctx.stroke();
  };

  switch (emblem) {
    case 'first-prayer': {
      circleBg(unlocked ? '#172844' : '#242934', unlocked ? '#E8B24F' : '#6A7181');
      ctx.fillStyle = unlocked ? '#223B66' : '#2F3542';
      ctx.strokeStyle = unlocked ? '#F4B858' : '#7C8394';
      ctx.lineWidth = 1.8;
      const arch = new Path2D('M19 46V30c0-6.5 5.4-11.4 13-15.2 7.6 3.8 13 8.7 13 15.2v16H19Z');
      ctx.fill(arch);
      ctx.stroke(arch);
      ctx.fillStyle = unlocked ? '#F9D57E' : '#9AA1B1';
      ctx.fill(new Path2D('M34 23.8a7.4 7.4 0 1 0 5.4 12.2 6 6 0 0 1-5.4-12.2Z'));
      fillRoundedRect(ctx, 23, 42.5, 18, 2.4, 1.2, unlocked ? '#F4B858' : '#7C8394');
      break;
    }
    case 'full-day': {
      fillRoundedRect(ctx, 11, 11, 42, 42, 7, '#144A30');
      strokeRoundedRect(ctx, 11, 11, 42, 42, 7, '#F4B858', 2);
      ctx.save();
      ctx.translate(32, 32);
      ctx.rotate(Math.PI / 4);
      fillRoundedRect(ctx, -21, -21, 42, 42, 7, '#195E3C');
      strokeRoundedRect(ctx, -21, -21, 42, 42, 7, '#F4B858', 2);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(32, 32, 15.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0F3B25';
      ctx.fill();
      ctx.strokeStyle = '#F8D88E';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = '#FFF7DF';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      strokeP2D(ctx, 'M27.2 32.3l3.2 3.3 6.8-7');
      break;
    }
    case 'streak-3': {
      circleBg('#3B230B', '#F4B858');
      ctx.fillStyle = '#59330D';
      ctx.strokeStyle = '#F9D57E';
      ctx.lineWidth = 1.8;
      const body = new Path2D('M23.5 22h17l2.2 10.5-4.4 13.5H25.7L21.3 32.5 23.5 22Z');
      ctx.fill(body);
      ctx.stroke(body);
      ctx.fillStyle = '#FFE599';
      ctx.fill(new Path2D('M32 26.8c2.6 3.1 4 5.7 4 7.8a4 4 0 1 1-8 0c0-2.1 1.4-4.7 4-7.8Z'));
      fillRoundedRect(ctx, 23, 46, 18, 3, 1.5, '#F4B858');
      break;
    }
    case 'streak-7': {
      circleBg('#13382D', '#F4B858');
      ctx.beginPath();
      ctx.arc(32, 32, 14.5, 0, Math.PI * 2);
      ctx.fillStyle = '#1B4D3E';
      ctx.fill();
      ctx.strokeStyle = '#F8D88E';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#FCE19A';
      ctx.fill(new Path2D('M34.2 22.8a9 9 0 1 0 6.5 14.7 7.2 7.2 0 0 1-6.5-14.7Z'));
      break;
    }
    case 'streak-14': {
      circleBg('#102C3D', '#F4B858');
      ctx.fillStyle = '#29737F';
      ctx.strokeStyle = '#FCE19A';
      ctx.lineWidth = 1.8;
      const dome = new Path2D('M21.5 34c0-6.5 4.2-11.2 10.5-14.8 6.3 3.6 10.5 8.3 10.5 14.8H21.5Z');
      ctx.fill(dome);
      ctx.stroke(dome);
      fillRoundedRect(ctx, 20, 34, 24, 11, 1.5, '#174454');
      strokeRoundedRect(ctx, 20, 34, 24, 11, 1.5, '#F4B858', 1.5);
      ctx.fillStyle = '#F4B858';
      ctx.fill(new Path2D('M28.5 45v-5.2c0-2 1.5-3.6 3.5-4.4 2 .8 3.5 2.4 3.5 4.4V45h-7Z'));
      break;
    }
    case 'streak-30': {
      circleBg(unlocked ? '#1C1936' : '#232732', unlocked ? '#F5C056' : '#6A7181', 2.4);
      ctx.beginPath();
      ctx.arc(32, 32, 19, 0, Math.PI * 2);
      ctx.fillStyle = unlocked ? '#2A2450' : '#2C313E';
      ctx.fill();
      ctx.fillStyle = unlocked ? '#F4B858' : '#7C8394';
      ctx.fill(new Path2D('M19.5 39.5L22.5 25l6.5 6.5L32 21l3 10.5L41.5 25l3 14.5h-25Z'));
      fillRoundedRect(ctx, 20.5, 42, 23, 3.2, 1.6, unlocked ? '#FCE19A' : '#7C8394');
      break;
    }
    case 'prayers-100': {
      circleBg('#4A1A26', '#F4B858');
      ctx.beginPath();
      ctx.arc(32, 32, 17.5, 0, Math.PI * 2);
      ctx.fillStyle = '#3B131E';
      ctx.fill();
      ctx.strokeStyle = '#FCE19A';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFF5D6';
      ctx.font = '800 14px sans-serif';
      ctx.fillText('100', 32, 34);
      break;
    }
    case 'quran-first': {
      circleBg('#133D29', '#F4B858');
      ctx.fillStyle = '#FAF4E6';
      ctx.strokeStyle = '#F4B858';
      ctx.lineWidth = 1.8;
      const book = new Path2D('M15 22.5c5.4-1.6 11.4-.7 17 3 5.6-3.7 11.6-4.6 17-3v18.2c-5.4-1.6-11.4-.7-17 3-5.6-3.7-11.6-4.6-17-3V22.5Z');
      ctx.fill(book);
      ctx.stroke(book);
      ctx.strokeStyle = '#F4B858';
      ctx.lineWidth = 2.2;
      strokeP2D(ctx, 'M25 49l7-4.8 7 4.8');
      break;
    }
    case 'quran-50pages': {
      circleBg(unlocked ? '#123842' : '#252A34', unlocked ? '#F4B858' : '#6A7181');
      fillRoundedRect(ctx, 19, 14.5, 26, 33, 4, unlocked ? '#1D5C6B' : '#303644');
      strokeRoundedRect(ctx, 19, 14.5, 26, 33, 4, unlocked ? '#FCE19A' : '#7C8394', 1.9);
      ctx.fillStyle = unlocked ? '#E86E5A' : '#7C8394';
      ctx.fill(new Path2D('M29 47.5v6.5l3-2.2 3 2.2v-6.5h-6Z'));
      break;
    }
    case 'quran-khatmah': {
      fillRoundedRect(ctx, 10, 10, 44, 44, 8, unlocked ? '#2C1D07' : '#242934');
      strokeRoundedRect(ctx, 10, 10, 44, 44, 8, unlocked ? '#F7C45F' : '#6A7181', 2.2);
      ctx.beginPath();
      ctx.arc(32, 32, 18, 0, Math.PI * 2);
      ctx.fillStyle = unlocked ? '#1F1404' : '#2E3440';
      ctx.fill();
      ctx.fillStyle = unlocked ? '#FCE19A' : '#8A91A1';
      ctx.fill(new Path2D('M20.5 27.5c3.8-1.2 7.8-.4 11.5 2 3.7-2.4 7.7-3.2 11.5-2v12.2c-3.8-1.2-7.8-.4-11.5 2-3.7-2.4-7.7-3.2-11.5-2V27.5Z'));
      break;
    }
  }
  ctx.restore();
}

function drawStarPattern(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  alpha: number,
  rotation: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.strokeStyle = `rgba(244, 184, 88, ${alpha})`;
  ctx.lineWidth = 2;

  for (let sq = 0; sq < 2; sq++) {
    ctx.save();
    ctx.rotate((sq * Math.PI) / 4);
    ctx.strokeRect(-radius * 0.65, -radius * 0.65, radius * 1.3, radius * 1.3);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawAmbientGoldDust(ctx: CanvasRenderingContext2D, timeSec: number, W: number, H: number) {
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const seedX = ((i * 197 + 43) % 100) / 100;
    const seedY = ((i * 313 + 71) % 100) / 100;
    const x = seedX * W + Math.sin(timeSec * (0.35 + (i % 4) * 0.1) + i) * 28;
    const y = ((seedY * H - timeSec * (16 + (i % 5) * 4)) % H + H) % H;
    const r = 1.6 + (i % 3) * 0.9;
    const alpha = 0.12 + 0.16 * (0.5 + 0.5 * Math.sin(timeSec * 1.6 + i * 1.3));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(244, 198, 114, ${alpha})`;
    ctx.fill();
  }
  ctx.restore();
}

function drawLogicalTapRipple(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pulsePhase: number
) {
  const p = clamp01(pulsePhase);
  if (p <= 0 || p >= 1) return;
  const alpha = Math.sin(p * Math.PI);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 8 + p * 22, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(244, 184, 88, ${alpha * 0.85})`;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, 6.5 - p * 1.5, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255, 232, 184, ${alpha * 0.92})`;
  ctx.fill();
  ctx.restore();
}

function getSceneBackgroundImage(scene: PromoScene, assets: PromoAssets): HTMLImageElement | null {
  switch (scene.visualType) {
    case 'hook':
      return assets.heroSanctuary;
    case 'prayers':
      return assets.mosqueFajr;
    case 'adhan_lock':
      return assets.adhanMinaret;
    case 'mushaf':
      return assets.mosqueAsr;
    case 'tasbih_widget':
      return assets.mosqueDusk;
    case 'qibla_sunnah':
      return assets.mosqueFajr;
    case 'cta':
      return assets.heroSanctuary;
    default:
      return assets.heroSanctuary;
  }
}

function withRealPhoneViewport(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  draw390x786: () => void,
  options?: { sheenProgress?: number; rotationRad?: number; scale?: number }
) {
  const rot = options?.rotationRad ?? 0;
  const sc = options?.scale ?? 1;
  const cx = px + pw / 2;
  const cy = py + ph / 2;

  ctx.save();
  ctx.translate(cx, cy);
  if (rot !== 0) ctx.rotate(rot);
  if (sc !== 1) ctx.scale(sc, sc);
  ctx.translate(-cx, -cy);

  const rimGrad = ctx.createRadialGradient(cx, cy, pw * 0.25, cx, cy, pw * 0.85);
  rimGrad.addColorStop(0, 'rgba(244, 184, 88, 0.15)');
  rimGrad.addColorStop(1, 'rgba(244, 184, 88, 0)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(px - 80, py - 80, pw + 160, ph + 160);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 58;
  ctx.shadowOffsetY = 26;
  fillRoundedRect(ctx, px, py, pw, ph, 52, '#0B0E15');
  ctx.restore();

  strokeRoundedRect(ctx, px, py, pw, ph, 52, '#353C4B', 4);
  strokeRoundedRect(ctx, px + 3, py + 3, pw - 6, ph - 6, 49, 'rgba(244,184,88,0.16)', 1);

  fillRoundedRect(ctx, px - 3, py + 150, 3, 62, 1.5, '#3E4658');
  fillRoundedRect(ctx, px + pw, py + 190, 3, 46, 1.5, '#3E4658');

  fillRoundedRect(ctx, px + pw / 2 - 42, py + 12, 84, 6, 3, '#222834');
  ctx.beginPath();
  ctx.arc(px + pw / 2 + 54, py + 15, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = '#182235';
  ctx.fill();

  const padX = 12;
  const padTop = 26;
  const padBottom = 12;
  const ix = px + padX;
  const iy = py + padTop;
  const iw = pw - padX * 2;
  const ih = ph - padTop - padBottom;

  ctx.save();
  drawRoundedRectPath(ctx, ix, iy, iw, ih, 38);
  ctx.clip();

  ctx.save();
  ctx.translate(ix, iy);
  ctx.scale(iw / PHONE_LOGICAL_W, ih / PHONE_LOGICAL_H);

  ctx.fillStyle = '#10131A';
  ctx.fillRect(0, 0, PHONE_LOGICAL_W, PHONE_LOGICAL_H);

  draw390x786();
  ctx.restore();

  if (options?.sheenProgress !== undefined) {
    const sp = options.sheenProgress;
    if (sp >= 0 && sp <= 1) {
      const sweepX = lerp(-iw * 0.6, iw * 1.4, sp);
      const sheen = ctx.createLinearGradient(ix + sweepX - 120, iy, ix + sweepX + 120, iy + ih);
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,0.065)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(ix, iy, iw, ih);
    }
  }

  ctx.restore();
  strokeRoundedRect(ctx, ix, iy, iw, ih, 38, 'rgba(255,255,255,0.14)', 1.5);
  ctx.restore();
}

/**
 * Exact 1:1 replica of src/components/BottomNav.tsx inside 390x786 logical phone viewport
 */
function drawExactBottomNav(
  ctx: CanvasRenderingContext2D,
  active: 'home' | 'adhkar' | 'quran' | 'settings'
) {
  const dockW = 358;
  const dockH = 52;
  const dockX = (PHONE_LOGICAL_W - dockW) / 2;
  const dockY = PHONE_LOGICAL_H - dockH - 12;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.52)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  fillRoundedRect(ctx, dockX, dockY, dockW, dockH, 26, 'rgba(16,19,26,0.97)');
  ctx.restore();
  strokeRoundedRect(ctx, dockX, dockY, dockW, dockH, 26, '#2A2E37', 1);

  const items: Array<{ id: typeof active; label: string; icon: SalatIconName }> = [
    { id: 'home', label: 'الرئيسية', icon: 'mosque' },
    { id: 'adhkar', label: 'الأذكار', icon: 'tasbih' },
    { id: 'quran', label: 'القرآن', icon: 'mushaf' },
    { id: 'settings', label: 'الإعدادات', icon: 'gear' },
  ];

  const slotW = (dockW - 12) / 4;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const sx = dockX + 6 + (3 - i) * slotW;
    const sy = dockY + 5;
    const sw = slotW - 2;
    const sh = dockH - 10;
    const isActive = it.id === active;

    if (isActive) {
      fillRoundedRect(ctx, sx, sy, sw, sh, 21, '#F4B858');
    }

    const col = isActive ? '#281800' : '#A9ABB4';
    // RTL row: icon on the right of the label inside each pill
    drawSalatIcon(ctx, it.icon, sx + sw - 22, sy + sh / 2 - 7.5, 15, col);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.font = '700 11px "Cairo", "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(it.label, sx + sw - 26, sy + sh / 2 + 0.5);
  }
}

/**
 * Exact 1:1 replica of src/components/HomeScreen.tsx
 * Zero fake overlay banners or invented cards.
 */
function drawExactHomeScreen(
  ctx: CanvasRenderingContext2D,
  assets: PromoAssets,
  localTime: number,
  sceneProgress: number,
  options?: {
    showQiblaCompassCard?: boolean;
    showFastingAndStreak?: boolean;
  }
) {
  const W = PHONE_LOGICAL_W;

  // 1. Hero Mosque Banner (rounded-b-3xl)
  const heroH = options?.showQiblaCompassCard ? 332 : 254;
  ctx.save();
  drawRoundedRectPath(ctx, 0, -24, W, heroH + 24, 24);
  ctx.clip();

  if (assets.mosqueFajr) {
    drawCoverImage(ctx, assets.mosqueFajr, 0, 0, W, heroH, 1.03);
  }
  const skyGrad = ctx.createLinearGradient(0, 0, 0, heroH);
  skyGrad.addColorStop(0, 'rgba(12, 21, 38, 0.58)');
  skyGrad.addColorStop(0.55, 'rgba(27, 34, 53, 0.34)');
  skyGrad.addColorStop(1, 'rgba(16, 19, 26, 0.94)');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, heroH);

  const stars = [
    [36, 30, 1.3],
    [88, 20, 1.0],
    [142, 36, 1.4],
    [204, 18, 1.1],
    [266, 32, 1.5],
    [318, 22, 1.0],
    [62, 68, 1.1],
    [294, 64, 1.2],
  ];
  ctx.fillStyle = 'rgba(255, 229, 184, 0.8)';
  for (const [sx, sy, sr] of stars) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Top utility row: right = MihrabPinIcon + city pill, left = SunRadiantIcon theme circle
  fillRoundedRect(ctx, W - 128, 14, 110, 34, 17, 'rgba(16,19,26,0.75)');
  strokeRoundedRect(ctx, W - 128, 14, 110, 34, 17, 'rgba(255,255,255,0.16)', 1);
  drawSalatIcon(ctx, 'mihrabPin', W - 40, 23, 16, '#F4B858');
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '600 11.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('الدار البيضاء', W - 44, 31.5);

  ctx.beginPath();
  ctx.arc(34, 31, 17, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16,19,26,0.75)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
  drawSalatIcon(ctx, 'sunRadiant', 25.5, 22.5, 17, '#FFD9A3');

  // Next Prayer Countdown
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 17.5px "Cairo", sans-serif';
  ctx.fillText('العصر', W / 2, 54);

  const tickSecs = 59 - (Math.floor(localTime) % 60);
  const timerStr = `00:14:${String(tickSecs).padStart(2, '0')}`;
  ctx.font = '700 41px "Cairo", sans-serif';
  ctx.fillText(timerStr, W / 2, 79);

  ctx.fillStyle = '#D6D8E0';
  ctx.font = '500 11.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('الوقت المتبقي للأذان', W / 2, 132);

  // Quiet metadata row + KaabaQiblaIcon button
  ctx.fillStyle = '#D6D8E0';
  ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('20 ذو الحجة  ·  الجمعة 12 ديسمبر', W / 2, 156);

  const qPillX = W / 2 - 58;
  const qPillY = 180;
  fillRoundedRect(
    ctx,
    qPillX,
    qPillY,
    116,
    30,
    15,
    options?.showQiblaCompassCard ? 'rgba(16, 185, 129, 0.25)' : 'rgba(16,19,26,0.75)'
  );
  strokeRoundedRect(
    ctx,
    qPillX,
    qPillY,
    116,
    30,
    15,
    options?.showQiblaCompassCard ? 'rgba(52,211,153,0.75)' : 'rgba(255,255,255,0.2)',
    1
  );
  drawSalatIcon(ctx, 'kaaba', qPillX + 86, qPillY + 7, 16, '#F4B858');
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = options?.showQiblaCompassCard ? '#D1FAE5' : '#F5F6FA';
  ctx.font = '700 11px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('القبلة 94.4°', qPillX + 81, qPillY + 15.5);

  // Real Expanded Inline Qibla Compass Card directly inside Hero (HomeScreen lines 452-535)
  if (options?.showQiblaCompassCard) {
    const qX = 34;
    const qY = 220;
    const qW = W - 68;
    const qH = 92;
    fillRoundedRect(ctx, qX, qY, qW, qH, 16, 'rgba(16, 19, 26, 0.96)');
    strokeRoundedRect(ctx, qX, qY, qW, qH, 16, 'rgba(52, 211, 153, 0.72)', 1.5);

    // SVG dial on left (LTR) or right (RTL — in HomeScreen flex gap-3, first child in RTL is on right!)
    const dialCx = qX + qW - 38;
    const dialCy = qY + 46;
    ctx.beginPath();
    ctx.arc(dialCx, dialCy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#141822';
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Top green triangle
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.moveTo(dialCx, dialCy - 24);
    ctx.lineTo(dialCx - 3.5, dialCy - 18);
    ctx.lineTo(dialCx + 3.5, dialCy - 18);
    ctx.closePath();
    ctx.fill();

    // Smoothly settling needle
    const settleFactor = easeOutCubic(Math.min(1, sceneProgress * 2.4));
    const deltaAngle = (1 - settleFactor) * 0.55 + Math.sin(localTime * 1.8) * 0.02;
    ctx.save();
    ctx.translate(dialCx, dialCy);
    ctx.rotate(deltaAngle);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -14);
    ctx.stroke();
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.moveTo(0, -19);
    ctx.lineTo(-5, -10);
    ctx.lineTo(5, -10);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#6EE7B7';
    ctx.font = '700 12.5px "Cairo", sans-serif';
    ctx.fillText('أنت باتجاه القبلة تماماً ✓', dialCx - 34, qY + 23);

    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('زاوية الكعبة 94.4° · GPS دقيق', dialCx - 34, qY + 46);

    // Close X on left side of card
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '600 14px sans-serif';
    ctx.fillText('✕', qX + 20, qY + 46);
  }

  let curY = heroH + 14;

  // Real Sunnah Fasting Card (HomeScreen lines 548-572) when active
  if (options?.showFastingAndStreak) {
    fillRoundedRect(ctx, 18, curY, W - 36, 54, 16, 'rgba(244,184,88,0.12)');
    strokeRoundedRect(ctx, 18, curY, W - 36, 54, 16, 'rgba(244,184,88,0.35)', 1);
    fillRoundedRect(ctx, W - 64, curY + 9, 36, 36, 12, 'rgba(244,184,88,0.2)');
    drawSalatIcon(ctx, 'crescentMoon', W - 55, curY + 18, 18, '#FFD9A3');

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 12.5px "Cairo", sans-serif';
    ctx.fillText('اليوم: صيام الإثنين', W - 74, curY + 10);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('سنّة نبوية مباركة · تقبّل الله صيامك', W - 74, curY + 30);

    curY += 66;
  }

  // Real مواقيت الصلاة header (HomeScreen lines 612-671)
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 15px "Cairo", sans-serif';
  ctx.fillText('مواقيت الصلاة', W - 20, curY);
  ctx.fillStyle = '#F4B858';
  ctx.font = '600 11px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('· 14 يوماً مواظبة', W - 116, curY + 3);

  // 5 progress dashes + 2/5
  ctx.textAlign = 'left';
  ctx.fillStyle = '#A9ABB4';
  ctx.font = '600 11px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('2/5', 20, curY + 4);
  for (let i = 0; i < 5; i++) {
    fillRoundedRect(ctx, 44 + i * 19, curY + 9, 15, 5, 2.5, i >= 3 ? '#F4B858' : '#2A2E37');
  }

  ctx.strokeStyle = '#2A2E37';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(20, curY + 26);
  ctx.lineTo(W - 20, curY + 26);
  ctx.stroke();

  const prayers: Array<{
    name: string;
    time: string;
    icon: SalatIconName;
    ob: boolean;
    done: boolean;
    next: boolean;
  }> = [
    { name: 'الفجر', time: '05:14 ص', icon: 'fajrDawn', ob: true, done: true, next: false },
    { name: 'الشروق', time: '06:44 ص', icon: 'sunriseGlow', ob: false, done: false, next: false },
    { name: 'الظهر', time: '01:28 م', icon: 'sunRadiant', ob: true, done: true, next: false },
    { name: 'العصر', time: '04:08 م', icon: 'asrAfternoon', ob: true, done: false, next: true },
    { name: 'المغرب', time: '06:34 م', icon: 'maghribSunset', ob: true, done: false, next: false },
    { name: 'العشاء', time: '07:56 م', icon: 'crescentMoon', ob: true, done: false, next: false },
  ];

  // If fasting+qibla mode is shown, fit top 4 prayers + real Streak Card, matching natural scroll state; otherwise show all 6 prayers + HadithCard!
  let rowY = curY + 34;
  const maxRows = options?.showFastingAndStreak ? 4 : prayers.length;
  for (let i = 0; i < maxRows; i++) {
    const p = prayers[i];
    const rowH = p.next ? 44 : 37;

    if (p.next) {
      fillRoundedRect(ctx, 18, rowY, W - 36, rowH, 16, '#F2ECE4');
      strokeRoundedRect(ctx, 18, rowY, W - 36, rowH, 16, 'rgba(244,184,88,0.85)', 1.5);
    }

    if (p.ob) {
      const cx = W - 40;
      const cy = rowY + rowH / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
      if (p.done) {
        ctx.fillStyle = 'rgba(244,184,88,0.16)';
        ctx.fill();
        ctx.strokeStyle = '#F4B858';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#F4B858';
        ctx.font = '700 11px sans-serif';
        ctx.fillText('✓', cx, cy + 0.5);
      } else if (p.next) {
        ctx.strokeStyle = 'rgba(20,22,25,0.38)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#181B22';
        ctx.fill();
        ctx.strokeStyle = '#2A2E37';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        drawSalatIcon(ctx, 'prayerLock', cx - 7, cy - 7, 14, '#A9ABB4');
      }
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.next ? '#141619' : p.done ? 'rgba(245,246,250,0.7)' : '#F5F6FA';
    ctx.font = '700 14.5px "Cairo", sans-serif';
    ctx.fillText(p.name, W - 62, rowY + rowH / 2);

    // Left cluster: Time + PrayerPeriodIcon + optional التالية pill
    ctx.textAlign = 'left';
    ctx.fillStyle = p.next ? '#141619' : p.done ? 'rgba(169,171,180,0.65)' : '#A9ABB4';
    ctx.font = p.next ? '700 13.5px "Cairo", sans-serif' : '500 13px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(p.time, 32, rowY + rowH / 2);

    const periodCol = p.next ? '#805600' : p.done ? 'rgba(169,171,180,0.65)' : '#F4B858';
    drawSalatIcon(ctx, p.icon, 90, rowY + rowH / 2 - 8, 16, periodCol);

    if (p.next) {
      fillRoundedRect(ctx, 114, rowY + 12, 42, 20, 10, 'rgba(128,86,0,0.16)');
      ctx.textAlign = 'center';
      ctx.fillStyle = '#805600';
      ctx.font = '700 10px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText('التالية', 135, rowY + rowH / 2);
    }

    rowY += rowH + 3;
  }

  // Show real Commitment Streak Card or real Hadith Card below the prayer list
  if (options?.showFastingAndStreak && rowY + 110 < PHONE_LOGICAL_H - 64) {
    const sy = rowY + 8;
    const sh = Math.min(138, PHONE_LOGICAL_H - 72 - sy);
    fillRoundedRect(ctx, 18, sy, W - 36, sh, 16, '#191C23');
    strokeRoundedRect(ctx, 18, sy, W - 36, sh, 16, '#2A2E37', 1);

    // Lantern icon + Title + الأوسمة 7/10 pill
    fillRoundedRect(ctx, W - 66, sy + 12, 36, 36, 12, 'rgba(244,184,88,0.14)');
    strokeRoundedRect(ctx, W - 66, sy + 12, 36, 36, 12, 'rgba(244,184,88,0.3)', 1);
    drawSalatIcon(ctx, 'lantern', W - 57, sy + 21, 18, '#F4B858');

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 12.5px "Cairo", sans-serif';
    ctx.fillText('سلسلة الالتزام: 14 يوماً', W - 74, sy + 12);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('قلب معلّق بالمساجد · أطول سلسلة 14 يوماً', W - 74, sy + 31);

    fillRoundedRect(ctx, 28, sy + 14, 86, 30, 10, '#181B22');
    strokeRoundedRect(ctx, 28, sy + 14, 86, 30, 10, '#2A2E37', 1);
    drawSalatIcon(ctx, 'rubElHizb', 94, sy + 22, 14, '#F4B858');
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 10.5px "Cairo", sans-serif';
    ctx.fillText('الأوسمة 7/10', 91, sy + 22);

    // 7-day strip (matching HomeScreen lines 888-920)
    const days = ['س', 'أ', 'إ', 'ث', 'أر', 'خ', 'ج'];
    const boxW = (W - 60 - 6 * 5) / 7;
    for (let d = 0; d < 7; d++) {
      const bx = W - 30 - (d + 1) * boxW - d * 5;
      const by = sy + 60;
      const isToday = d === 6;
      fillRoundedRect(
        ctx,
        bx,
        by,
        boxW,
        52,
        12,
        isToday ? '#181B22' : 'rgba(59,196,147,0.12)'
      );
      strokeRoundedRect(
        ctx,
        bx,
        by,
        boxW,
        52,
        12,
        isToday ? 'rgba(244,184,88,0.55)' : 'rgba(59,196,147,0.3)',
        1
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = isToday ? '#F4B858' : '#A9ABB4';
      ctx.font = '600 9.5px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(days[d], bx + boxW / 2, by + 8);

      ctx.beginPath();
      ctx.arc(bx + boxW / 2, by + 35, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = isToday ? '#191C23' : '#3BC493';
      ctx.fill();
      if (!isToday) {
        ctx.fillStyle = '#082217';
        ctx.font = '700 10px sans-serif';
        ctx.fillText('✓', bx + boxW / 2, by + 29);
      } else {
        ctx.strokeStyle = '#2A2E37';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#A9ABB4';
        ctx.font = '700 10px "Cairo", sans-serif';
        ctx.fillText('2', bx + boxW / 2, by + 29);
      }
    }
  } else if (rowY + 72 < PHONE_LOGICAL_H - 64) {
    // Exact HadithCard from HomeScreen lines 947-983
    const hy = rowY + 8;
    fillRoundedRect(ctx, 18, hy, W - 36, 76, 16, '#191C23');
    strokeRoundedRect(ctx, 18, hy, W - 36, 76, 16, '#2A2E37', 1);

    drawSalatIcon(ctx, 'hadithScroll', W - 48, hy + 16, 16, '#F4B858');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 13.5px "Cairo", sans-serif';
    ctx.fillText('حديث اليوم', W - 54, hy + 16);

    // Top-left ShareCardIcon button
    fillRoundedRect(ctx, 28, hy + 12, 30, 30, 10, '#181B22');
    strokeRoundedRect(ctx, 28, hy + 12, 30, 30, 10, '#2A2E37', 1);
    drawSalatIcon(ctx, 'shareCard', 36, hy + 20, 14, '#F4B858');

    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 11px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('«أحب الأعمال إلى الله الصلاة على وقتها...»', W - 32, hy + 43);
  }

  drawExactBottomNav(ctx, 'home');
}

/**
 * Exact 1:1 replica of src/components/SettingsScreen.tsx
 * Supports 'adhan_lock' (Reminder modes + Muezzin voices) and 'sunnah_device' (Pre-Adhan, Last Third Night, Friday, Fasting, Auto-DND, Lite Mode, Widgets)
 */
function drawExactSettingsScreen(
  ctx: CanvasRenderingContext2D,
  focus: 'adhan_lock' | 'sunnah_device',
  sceneProgress: number
) {
  const W = PHONE_LOGICAL_W;
  const H = PHONE_LOGICAL_H;

  ctx.fillStyle = '#10131A';
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 22px "Cairo", sans-serif';
  ctx.fillText('الإعدادات', W - 18, 16);

  ctx.fillStyle = '#A9ABB4';
  ctx.font = '500 11px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('الدار البيضاء · أذان الحرم المكي · الوضع القياسي', W - 18, 46);

  // Theme circle left
  fillRoundedRect(ctx, 18, 20, 38, 38, 14, '#181B22');
  strokeRoundedRect(ctx, 18, 20, 38, 38, 14, '#2A2E37', 1);
  drawSalatIcon(ctx, 'sunRadiant', 29, 31, 16, '#FFD9A3');

  ctx.strokeStyle = '#2A2E37';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, 68);
  ctx.lineTo(W - 18, 68);
  ctx.stroke();

  // Category Filter Bar (الكل | الأذان والتنبيهات | المظهر والجهاز)
  const cats = ['الكل', 'الأذان والتنبيهات', 'المظهر والجهاز'];
  let cx = W - 18;
  for (let i = 0; i < cats.length; i++) {
    const label = cats[i];
    const active = i === 1;
    ctx.font = '700 11px "Cairo", sans-serif';
    const bw = ctx.measureText(label).width + 24;
    cx -= bw;
    fillRoundedRect(ctx, cx, 78, bw, 34, 14, active ? '#F4B858' : '#181B22');
    if (!active) strokeRoundedRect(ctx, cx, 78, bw, 34, 14, '#2A2E37', 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#281800' : '#A9ABB4';
    ctx.fillText(label, cx + bw / 2, 95);
    cx -= 8;
  }

  let y = 126;

  if (focus === 'adhan_lock') {
    // 1A. Prayer Reminder Mode
    drawSalatIcon(ctx, 'minaretBell', W - 34, y, 14, '#F4B858');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 11.5px "Cairo", sans-serif';
    ctx.fillText('أسلوب التذكير عند دخول الوقت', W - 40, y);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('قفل الشاشة', 20, y + 1);

    y += 22;
    fillRoundedRect(ctx, 16, y, W - 32, 166, 22, '#191C23');
    strokeRoundedRect(ctx, 16, y, W - 32, 166, 22, '#2A2E37', 1);

    // Option 1: Strict Lock (Selected)
    fillRoundedRect(ctx, 16, y, W - 32, 86, 22, 'rgba(244,184,88,0.10)');
    ctx.beginPath();
    ctx.arc(W - 38, y + 24, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#F4B858';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#281800';
    ctx.font = '700 10px sans-serif';
    ctx.fillText('✓', W - 38, y + 24.5);

    drawSalatIcon(ctx, 'prayerLock', W - 66, y + 16, 14, '#F4B858');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 12.5px "Cairo", sans-serif';
    ctx.fillText('التركيز المطلق (قفل الشاشة)', W - 70, y + 15);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('تظهر شاشة التذكير ولا تختفي إلا بعد التأكيد بأداء الصلاة.', W - 54, y + 40);
    ctx.fillText('إذا دخل وقت صلاة تالية يصدح الأذان مع بقاء الشاشة.', W - 54, y + 57);

    ctx.strokeStyle = '#2A2E37';
    ctx.beginPath();
    ctx.moveTo(16, y + 86);
    ctx.lineTo(W - 16, y + 86);
    ctx.stroke();

    // Option 2: Repeat Reminder
    ctx.beginPath();
    ctx.arc(W - 38, y + 112, 9, 0, Math.PI * 2);
    ctx.strokeStyle = '#2A2E37';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawSalatIcon(ctx, 'minaretBell', W - 66, y + 104, 14, '#F4B858');
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 12.5px "Cairo", sans-serif';
    ctx.fillText('التذكير المتكرر (بدون قفل الهاتف)', W - 70, y + 103);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('يرسل تنبيهاً صوتياً متكرراً كل 5–30 د حتى تؤكد الصلاة.', W - 54, y + 128);

    y += 182;

    // 1B. Muezzin Voices & Fade-in
    drawSalatIcon(ctx, 'soundOn', W - 34, y, 14, '#F4B858');
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 11.5px "Cairo", sans-serif';
    ctx.fillText('صوت المؤذن وتدرّج الصوت', W - 40, y);

    y += 22;
    fillRoundedRect(ctx, 16, y, W - 32, 344, 22, '#191C23');
    strokeRoundedRect(ctx, 16, y, W - 32, 344, 22, '#2A2E37', 1);

    const voices = [
      { name: 'الأذان الكلاسيكي', sub: 'محفوظ دائماً بدون إنترنت', sel: false },
      { name: 'أذان الحرم المكي', sub: 'مكة المكرمة', sel: true },
      { name: 'أذان المسجد النبوي', sub: 'المدينة المنورة', sel: false },
      { name: 'أذان مشاري العفاسي', sub: 'تلاوة خاشعة', sel: false },
    ];
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      const vy = y + i * 54;
      if (v.sel) {
        fillRoundedRect(ctx, 16, vy, W - 32, 54, i === 0 ? 22 : 0, 'rgba(244,184,88,0.10)');
      }
      ctx.beginPath();
      ctx.arc(W - 38, vy + 27, 9, 0, Math.PI * 2);
      if (v.sel) {
        ctx.fillStyle = '#F4B858';
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#281800';
        ctx.font = '700 10px sans-serif';
        ctx.fillText('✓', W - 38, vy + 27.5);
      } else {
        ctx.strokeStyle = '#2A2E37';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#F5F6FA';
      ctx.font = '600 12.5px "Cairo", sans-serif';
      ctx.fillText(v.name, W - 56, vy + 10);
      ctx.fillStyle = '#A9ABB4';
      ctx.font = '500 10px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(v.sub, W - 56, vy + 30);

      // Listen button on left
      fillRoundedRect(ctx, 28, vy + 12, 64, 30, 10, '#141720');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F5F6FA';
      ctx.font = '700 10.5px "Cairo", sans-serif';
      ctx.fillText('▶ استماع', 60, vy + 27);

      ctx.strokeStyle = '#2A2E37';
      ctx.beginPath();
      ctx.moveTo(16, vy + 54);
      ctx.lineTo(W - 16, vy + 54);
      ctx.stroke();
    }

    // Fade-in Voice row at bottom of card
    const fy = y + 4 * 54 + 10;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '600 12.5px "Cairo", sans-serif';
    ctx.fillText('تدرّج صوت الأذان', W - 30, fy);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('يرتفع الصوت تدريجياً خلال 10 ثوانٍ حتى لا يفزعك أثناء النوم', W - 30, fy + 20);

    fillRoundedRect(ctx, 28, fy + 44, W - 56, 38, 12, '#141720');
    const fadeOpts = ['مباشر', 'للفجر فقط', 'لكل الصلوات'];
    const fw = (W - 64) / 3;
    for (let f = 0; f < 3; f++) {
      const fx = W - 32 - (f + 1) * fw;
      const isFajr = f === 1;
      if (isFajr) fillRoundedRect(ctx, fx + 2, fy + 47, fw - 4, 32, 9, '#F4B858');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isFajr ? '#281800' : '#A9ABB4';
      ctx.font = '700 10.5px "Cairo", sans-serif';
      ctx.fillText(fadeOpts[f], fx + fw / 2, fy + 63);
    }
  } else {
    // sunnah_device: Pre-Adhan (0 | 10 | 15), Last Third Night, Friday Reminders, Sunnah Fasting, Auto DND, Lite Mode
    drawSalatIcon(ctx, 'minaretBell', W - 34, y, 14, '#F4B858');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 11.5px "Cairo", sans-serif';
    ctx.fillText('الاستعداد والسنن والصمت', W - 40, y);

    y += 22;
    fillRoundedRect(ctx, 16, y, W - 32, 368, 22, '#191C23');
    strokeRoundedRect(ctx, 16, y, W - 32, 368, 22, '#2A2E37', 1);

    // 1. Pre-Adhan (0 | 10 | 15)
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '600 12.5px "Cairo", sans-serif';
    ctx.fillText('تنبيه قبل دخول وقت الصلاة', W - 30, y + 14);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4B858';
    ctx.font = '600 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('للاستعداد والوضوء', 30, y + 16);

    fillRoundedRect(ctx, 28, y + 40, W - 56, 38, 12, '#141720');
    const preOpts = ['إيقاف', 'قبل 10 د', 'قبل 15 د'];
    const pw = (W - 64) / 3;
    const preSelectIdx = sceneProgress > 0.35 ? 2 : 1;
    for (let p = 0; p < 3; p++) {
      const px = W - 32 - (p + 1) * pw;
      const isSel = p === preSelectIdx;
      if (isSel) fillRoundedRect(ctx, px + 2, y + 43, pw - 4, 32, 9, '#F4B858');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isSel ? '#281800' : '#A9ABB4';
      ctx.font = '700 11px "Cairo", sans-serif';
      ctx.fillText(preOpts[p], px + pw / 2, y + 59);
    }

    const drawToggleRow = (ry: number, title: string, sub: string, icon?: SalatIconName) => {
      ctx.strokeStyle = '#2A2E37';
      ctx.beginPath();
      ctx.moveTo(16, ry);
      ctx.lineTo(W - 16, ry);
      ctx.stroke();

      let titleRight = W - 30;
      if (icon) {
        drawSalatIcon(ctx, icon, W - 44, ry + 14, 15, '#F4B858');
        titleRight = W - 50;
      }
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#F5F6FA';
      ctx.font = '600 12.5px "Cairo", sans-serif';
      ctx.fillText(title, titleRight, ry + 12);
      ctx.fillStyle = '#A9ABB4';
      ctx.font = '500 10px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(sub, titleRight, ry + 32);

      // ON Toggle pill on left
      fillRoundedRect(ctx, 28, ry + 16, 44, 24, 12, '#F4B858');
      ctx.beginPath();
      ctx.arc(38, ry + 28, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#281800';
      ctx.fill();
    };

    drawToggleRow(y + 92, 'تنبيه الثلث الأخير من الليل', 'قيام الليل والسحر · يبدأ 03:18 ص');
    drawToggleRow(y + 150, 'تذكيرات يوم الجمعة', 'سورة الكهف صباحاً وساعة الاستجابة قبل المغرب');
    drawToggleRow(y + 208, 'صيام الاثنين والخميس والأيام البيض', 'تذكير عشية الصيام وقبل الفجر لصيام السنة');
    drawToggleRow(y + 266, 'الصمت التلقائي أثناء الصلاة', 'يكتم رنين الهاتف عند دخول الصلاة ثم يعيده تلقائياً', 'soundOff');

    // Auto DND 15/20 mins pills
    fillRoundedRect(ctx, 118, y + 324, 70, 28, 10, '#F4B858');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#281800';
    ctx.font = '700 10.5px "Cairo", sans-serif';
    ctx.fillText('15 دقيقة', 153, y + 338);

    fillRoundedRect(ctx, 36, y + 324, 70, 28, 10, '#141720');
    ctx.fillStyle = '#A9ABB4';
    ctx.fillText('20 دقيقة', 71, y + 338);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('مدة الصمت:', W - 30, y + 338);

    // Compact bottom card: المدينة وأداء الجهاز (الوضع الخفيف)
    y += 384;
    fillRoundedRect(ctx, 16, y, W - 32, 64, 20, '#191C23');
    strokeRoundedRect(ctx, 16, y, W - 32, 64, 20, '#2A2E37', 1);
    drawSalatIcon(ctx, 'speedFeather', W - 44, y + 14, 16, '#F4B858');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 12.5px "Cairo", sans-serif';
    ctx.fillText('الوضع الخفيف للهواتف الضعيفة', W - 52, y + 14);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('يسرّع التطبيق ويخفف البطارية · تحديث تلقائي مدمج', W - 52, y + 34);

    fillRoundedRect(ctx, 28, y + 18, 44, 24, 12, '#F4B858');
    ctx.beginPath();
    ctx.arc(38, y + 30, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#281800';
    ctx.fill();
  }

  drawExactBottomNav(ctx, 'settings');
}

/**
 * Exact 1:1 replica of AdhanScreen.tsx -> ReminderScreen.tsx -> SettingsScreen.tsx (Reminder modes)
 * ZERO invented chips or text inside the screens!
 */
function drawExactAdhanAndLockScreen(
  ctx: CanvasRenderingContext2D,
  assets: PromoAssets,
  localTime: number,
  sceneProgress: number
) {
  const W = PHONE_LOGICAL_W;
  const H = PHONE_LOGICAL_H;

  // Phase 1 (0 -> 0.36): 1:1 AdhanScreen.tsx
  if (sceneProgress < 0.36) {
    ctx.fillStyle = '#090E15';
    ctx.fillRect(0, 0, W, H);

    const rad = ctx.createRadialGradient(W / 2, H * 0.44, 10, W / 2, H * 0.44, 280);
    rad.addColorStop(0, 'rgba(244,184,88,0.12)');
    rad.addColorStop(0.5, 'rgba(16,23,36,0.55)');
    rad.addColorStop(1, '#090E15');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);

    if (assets.adhanMinaret) {
      ctx.save();
      ctx.globalAlpha = 0.82;
      drawCoverImage(ctx, assets.adhanMinaret, 25, 130, W - 50, 520, 1.02);
      const fadeEdges = ctx.createRadialGradient(W / 2, 390, 75, W / 2, 390, 230);
      fadeEdges.addColorStop(0, 'rgba(9,14,21,0)');
      fadeEdges.addColorStop(0.7, 'rgba(9,14,21,0.55)');
      fadeEdges.addColorStop(1, '#090E15');
      ctx.fillStyle = fadeEdges;
      ctx.fillRect(0, 110, W, 560);
      ctx.restore();
    }

    const pulse = (localTime * 0.75) % 1;
    for (let r = 0; r < 4; r++) {
      const rp = (pulse + r * 0.25) % 1;
      ctx.beginPath();
      ctx.arc(W / 2, 265, 22 + rp * 155, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(244,184,88,${(1 - rp) * 0.55})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,217,163,0.9)';
    ctx.font = '600 15px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('الأذان', W / 2, 54);

    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 32px "Cairo", sans-serif';
    ctx.fillText('صلاة المغرب', W / 2, 86);

    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 15px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('الدار البيضاء', W / 2, 132);

    const btnGrad = ctx.createLinearGradient(0, H - 92, 0, H - 38);
    btnGrad.addColorStop(0, '#F7C266');
    btnGrad.addColorStop(1, '#E8A73B');
    fillRoundedRect(ctx, 24, H - 92, W - 48, 54, 16, btnGrad);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#281800';
    ctx.font = '700 16px "Cairo", sans-serif';
    ctx.fillText('إغلاق', W / 2, H - 65);
    return;
  }

  // Phase 2 (0.36 -> 0.72): 1:1 ReminderScreen.tsx
  if (sceneProgress < 0.72) {
    ctx.fillStyle = '#10131A';
    ctx.fillRect(0, 0, W, H);

    if (assets.mosqueDusk) {
      drawCoverImage(ctx, assets.mosqueDusk, 0, 0, W, 290, 1.03);
    }
    const fadeBottom = ctx.createLinearGradient(0, 170, 0, 292);
    fadeBottom.addColorStop(0, 'rgba(16,19,26,0)');
    fadeBottom.addColorStop(1, '#10131A');
    ctx.fillStyle = fadeBottom;
    ctx.fillRect(0, 170, W, 122);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 28px "Cairo", sans-serif';
    ctx.fillText('حان وقت الصلاة', W / 2, 318);

    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 14.5px "IBM Plex Sans Arabic", sans-serif';
    drawCenteredWrappedText(
      ctx,
      'الصلاة صلة بينك وبين الله، فلا تجعل الدنيا تشغلك عنها',
      W / 2,
      364,
      275,
      24
    );

    fillRoundedRect(ctx, W / 2 - 90, 442, 180, 36, 18, '#191C23');
    strokeRoundedRect(ctx, W / 2 - 90, 442, 180, 36, 18, 'rgba(244,184,88,0.38)', 1);
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '600 12.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('صلاة المغرب  |  19:34', W / 2, 452);

    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 12.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('🔒 الشاشة مقفلة حتى تؤكد أداء الصلاة', W / 2, 504);

    // Tap simulation & confirmation
    const localP = (sceneProgress - 0.36) / 0.36;
    const tapPhase = (localP - 0.56) / 0.24;
    const confirmed = localP >= 0.78;

    const btnScale = tapPhase > 0.1 && tapPhase < 0.7 ? 0.96 : 1;
    ctx.save();
    ctx.translate(W / 2, H - 64);
    ctx.scale(btnScale, btnScale);
    fillRoundedRect(
      ctx,
      -(W - 44) / 2,
      -27,
      W - 44,
      54,
      16,
      confirmed ? '#3BC493' : '#F2ECE4'
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = confirmed ? '#082217' : '#141619';
    ctx.font = '700 14.5px "Cairo", sans-serif';
    ctx.fillText(
      confirmed ? '✓ تقبّل الله! تم تسجيل الصلاة' : 'أقسم بالله العلي العظيم أني صليت',
      0,
      0
    );
    ctx.restore();

    if (tapPhase > 0 && tapPhase < 1) {
      drawLogicalTapRipple(ctx, W / 2, H - 64, tapPhase);
    }
    return;
  }

  // Phase 3 (0.72 -> 1.0): 1:1 SettingsScreen.tsx showing Reminder Modes + Muezzin Voices
  drawExactSettingsScreen(ctx, 'adhan_lock', sceneProgress);
}

/**
 * Exact 1:1 replica of QuranScreen.tsx:
 * Phase A (0 -> 0.30): Mushaf Index view (توقفك الأخير + الختمة الحالية + السور 114)
 * Phase B (0.30 -> 0.68): Mushaf Reader view with open الخط والقارئ Drawer morphing Classic -> ورق مصحف (#F4EAD2)
 * Phase C (0.68 -> 1.0): Mushaf Reader view with Ayah selected + Thumb-Zone Ayah Action Bar + QuranMiniPlayerBar
 */
function drawExactMushafScreen(
  ctx: CanvasRenderingContext2D,
  localTime: number,
  sceneProgress: number,
  isAudioScene = false
) {
  const W = PHONE_LOGICAL_W;
  const H = PHONE_LOGICAL_H;

  ctx.fillStyle = '#10131A';
  ctx.fillRect(0, 0, W, H);

  // Phase A: 1:1 Mushaf Index View (QuranScreen lines 1820-2260)
  if (!isAudioScene && sceneProgress < 0.30) {
    // Editorial Header
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 21px "Cairo", sans-serif';
    ctx.fillText('المصحف الشريف', W - 18, 16);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('مصحف المدينة · 604 صفحات · أتممت 12 من 114 سورة', W - 18, 45);

    // Offline "محفوظ ✓" emerald badge + Sun toggle
    fillRoundedRect(ctx, 64, 20, 74, 36, 13, '#13221A');
    strokeRoundedRect(ctx, 64, 20, 74, 36, 13, '#24523A', 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7CE0A6';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('✓ محفوظ', 101, 38);

    fillRoundedRect(ctx, 18, 20, 38, 36, 13, '#181B22');
    strokeRoundedRect(ctx, 18, 20, 38, 36, 13, '#2A2E37', 1);
    drawSalatIcon(ctx, 'sunRadiant', 29, 30, 16, '#F4B858');

    ctx.strokeStyle = '#2A2E37';
    ctx.beginPath();
    ctx.moveTo(18, 66);
    ctx.lineTo(W - 18, 66);
    ctx.stroke();

    // Resume Reading Folio Card (توقفك الأخير)
    const fy = 78;
    fillRoundedRect(ctx, 16, fy, W - 32, 198, 22, '#181B22');
    strokeRoundedRect(ctx, 16, fy, W - 32, 198, 22, '#2A2E37', 1);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('توقفك الأخير', W - 32, fy + 16);

    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 24px "Amiri", serif';
    ctx.fillText('سُورَةُ ٱلْكَهْفِ', W - 32, fy + 34);

    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 11px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('صفحة 293  ·  الآية 2  ·  الجزء 15', W - 32, fy + 74);

    fillRoundedRect(ctx, 32, fy + 18, 42, 42, 14, '#191C23');
    strokeRoundedRect(ctx, 32, fy + 18, 42, 42, 14, '#2A2E37', 1);
    drawSalatIcon(ctx, 'bookmark', 44, fy + 30, 18, '#F4B858');

    // Khatmah Bar
    ctx.textAlign = 'right';
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('الختمة الحالية (293 / 604 صفحات)', W - 32, fy + 104);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('49%', 32, fy + 104);

    fillRoundedRect(ctx, 32, fy + 123, W - 64, 6, 3, '#2A2E37');
    fillRoundedRect(ctx, W - 32 - (W - 64) * 0.49, fy + 123, (W - 64) * 0.49, 6, 3, '#F4B858');

    // Primary CTA button (متابعة القراءة)
    fillRoundedRect(ctx, 32, fy + 140, W - 64, 44, 14, '#F4B858');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#281800';
    ctx.font = '700 13px "Cairo", sans-serif';
    ctx.fillText('متابعة القراءة  ‹', W / 2, fy + 162);

    // Search Bar + 3-Tab Directory (السور 114 | الأجزاء 30 | سور مأثورة)
    fillRoundedRect(ctx, 16, 290, W - 32, 42, 14, '#191C23');
    strokeRoundedRect(ctx, 16, 290, W - 32, 42, 14, '#2A2E37', 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 11px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('🔍  ابحث باسم السورة أو رقم الصفحة (1 - 604)...', W - 30, 311);

    fillRoundedRect(ctx, 16, 342, W - 32, 42, 14, '#141720');
    strokeRoundedRect(ctx, 16, 342, W - 32, 42, 14, '#2A2E37', 1);
    const tabs = ['السور (114)', 'الأجزاء (30)', 'سور مأثورة'];
    const tw = (W - 40) / 3;
    for (let i = 0; i < 3; i++) {
      const tx = W - 20 - (i + 1) * tw;
      if (i === 0) fillRoundedRect(ctx, tx + 2, 346, tw - 4, 34, 10, '#F4B858');
      ctx.textAlign = 'center';
      ctx.fillStyle = i === 0 ? '#281800' : '#A9ABB4';
      ctx.font = '700 11px "Cairo", sans-serif';
      ctx.fillText(tabs[i], tx + tw / 2, 363);
    }

    // Surah List Rows
    const listY = 396;
    fillRoundedRect(ctx, 16, listY, W - 32, 310, 20, '#191C23');
    strokeRoundedRect(ctx, 16, listY, W - 32, 310, 20, '#2A2E37', 1);

    const surahs = [
      { n: '1', name: 'سُورَةُ ٱلْفَاتِحَةِ', meta: 'مكية · 7 آيات · صفحة 1', cur: false, done: true },
      { n: '2', name: 'سُورَةُ ٱلْبَقَرَةِ', meta: 'مدنية · 286 آية · صفحة 2', cur: false, done: true },
      { n: '18', name: 'سُورَةُ ٱلْكَهْفِ', meta: 'مكية · 110 آيات · صفحة 293', cur: true, done: false },
      { n: '36', name: 'سُورَةُ يَسٓ', meta: 'مكية · 83 آية · صفحة 440', cur: false, done: true },
      { n: '67', name: 'سُورَةُ ٱلْمُلْكِ', meta: 'مكية · 30 آية · صفحة 562', cur: false, done: false },
    ];
    for (let i = 0; i < surahs.length; i++) {
      const s = surahs[i];
      const sy = listY + i * 60;
      if (s.cur) fillRoundedRect(ctx, 16, sy, W - 32, 60, 0, '#181B22');

      fillRoundedRect(ctx, W - 66, sy + 11, 38, 38, 12, s.cur ? '#F4B858' : '#181B22');
      if (!s.cur) strokeRoundedRect(ctx, W - 66, sy + 11, 38, 38, 12, '#2A2E37', 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = s.cur ? '#281800' : '#F4B858';
      ctx.font = '700 12px "Cairo", sans-serif';
      ctx.fillText(s.n, W - 47, sy + 30);

      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#F5F6FA';
      ctx.font = '700 16px "Amiri", serif';
      ctx.fillText(s.name, W - 76, sy + 10);
      ctx.fillStyle = '#A9ABB4';
      ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(s.meta, W - 76, sy + 36);

      if (s.cur) {
        drawSalatIcon(ctx, 'bookmark', 30, sy + 22, 16, '#F4B858');
      } else if (s.done) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#7CE0A6';
        ctx.font = '700 13px sans-serif';
        ctx.fillText('✓', 30, sy + 24);
      }

      if (i < surahs.length - 1) {
        ctx.strokeStyle = '#2A2E37';
        ctx.beginPath();
        ctx.moveTo(16, sy + 60);
        ctx.lineTo(W - 16, sy + 60);
        ctx.stroke();
      }
    }

    drawExactBottomNav(ctx, 'quran');
    return;
  }

  // Reader View (Phase B & C): Exact 3-Zone Header + Optional Drawer + Mushaf Page + Ayah Bar + MiniPlayer
  const drawerOpen = !isAudioScene && sceneProgress >= 0.30 && sceneProgress < 0.62;
  const isParchment = isAudioScene || sceneProgress >= 0.46;
  const morphT = isAudioScene ? 1 : clamp01((sceneProgress - 0.45) / 0.14);
  const showAyahBar = isAudioScene || sceneProgress >= 0.68;
  const showMiniPlayer = isAudioScene || sceneProgress >= 0.68;
  const autoPausedForAdhan = isAudioScene && sceneProgress >= 0.68;

  // 1. Exact 3-Zone Reader Header (QuranScreen lines 1172-1358)
  const headerH = drawerOpen ? 196 : 62;
  fillRoundedRect(ctx, 14, 12, W - 28, headerH, 20, '#181B22');
  strokeRoundedRect(ctx, 14, 12, W - 28, headerH, 20, '#2A2E37', 1);

  // Right: ‹ الفهرس button
  fillRoundedRect(ctx, W - 86, 22, 62, 40, 14, '#191C23');
  strokeRoundedRect(ctx, W - 86, 22, 62, 40, 14, '#2A2E37', 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 11.5px "Cairo", sans-serif';
  ctx.fillText('→ الفهرس', W - 55, 42);

  // Center: Surah Name + Page · Juz
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 15.5px "Amiri", serif';
  ctx.fillText('سُورَةُ ٱلْكَهْفِ', W / 2 + 12, 32);
  ctx.fillStyle = '#F4B858';
  ctx.font = '600 10px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('صفحة 293 · الجزء 15', W / 2 + 12, 51);

  // Left cluster: Play/Pause CTA + Sliders button
  fillRoundedRect(ctx, 68, 22, 68, 40, 12, '#D99B2E');
  ctx.fillStyle = '#191C23';
  ctx.font = '700 11px "Cairo", sans-serif';
  ctx.fillText(showMiniPlayer && !autoPausedForAdhan ? '⏸ إيقاف' : '▶ استماع', 102, 42);

  fillRoundedRect(
    ctx,
    24,
    22,
    40,
    40,
    12,
    drawerOpen ? 'rgba(244,184,88,0.2)' : '#191C23'
  );
  strokeRoundedRect(
    ctx,
    24,
    22,
    40,
    40,
    12,
    drawerOpen ? 'rgba(244,184,88,0.6)' : '#2A2E37',
    1
  );
  // Sliders lines icon
  ctx.strokeStyle = drawerOpen ? '#FFD9A3' : '#F5F6FA';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(35, 36);
  ctx.lineTo(53, 36);
  ctx.moveTo(35, 42);
  ctx.lineTo(53, 42);
  ctx.moveTo(35, 48);
  ctx.lineTo(53, 48);
  ctx.stroke();

  // Exact Expandable Reader Options Drawer (الخط والقارئ)
  if (drawerOpen) {
    ctx.strokeStyle = '#2A2E37';
    ctx.beginPath();
    ctx.moveTo(26, 72);
    ctx.lineTo(W - 26, 72);
    ctx.stroke();

    // Row 1: القارئ
    drawSalatIcon(ctx, 'soundOn', W - 42, 82, 15, '#F4B858');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('القارئ:', W - 47, 83);

    fillRoundedRect(ctx, 26, 78, 224, 34, 10, '#191C23');
    strokeRoundedRect(ctx, 26, 78, 224, 34, 10, '#2A2E37', 1);
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '600 11.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('ياسر الدوسري', 238, 86);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#A9ABB4';
    ctx.fillText('▾', 38, 86);

    // Row 2: حجم الخط + خلفية المصحف (الافتراضي | ورق مصحف)
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('حجم الخط (كبير):', W - 26, 126);

    fillRoundedRect(ctx, 26, 121, 56, 28, 9, '#191C23');
    strokeRoundedRect(ctx, 26, 121, 56, 28, 9, '#2A2E37', 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 10px "Cairo", sans-serif';
    ctx.fillText('+ تكبير', 54, 135);

    fillRoundedRect(ctx, 88, 121, 56, 28, 9, '#191C23');
    strokeRoundedRect(ctx, 88, 121, 56, 28, 9, '#2A2E37', 1);
    ctx.fillText('- تصغير', 116, 135);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('خلفية المصحف:', W - 26, 174);

    fillRoundedRect(ctx, 26, 156, 174, 36, 10, '#191C23');
    strokeRoundedRect(ctx, 26, 156, 174, 36, 10, '#2A2E37', 1);
    // الافتراضي (right) vs ورق مصحف (left)
    if (!isParchment) {
      fillRoundedRect(ctx, 114, 159, 83, 30, 8, '#D99B2E');
    } else {
      fillRoundedRect(ctx, 29, 159, 83, 30, 8, '#D99B2E');
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = !isParchment ? '#191C23' : '#A9ABB4';
    ctx.font = '700 10.5px "Cairo", sans-serif';
    ctx.fillText('الافتراضي', 155, 174);

    ctx.fillStyle = isParchment ? '#191C23' : '#A9ABB4';
    ctx.fillText('ورق مصحف', 70, 174);

    if (sceneProgress >= 0.41 && sceneProgress < 0.56) {
      drawLogicalTapRipple(ctx, 70, 174, (sceneProgress - 0.41) / 0.15);
    }
  }

  // 2. Serene Double-Framed Medina Mushaf Page
  const pageBg = lerpHex('#191C23', '#F4EAD2', morphT);
  const outerBorder = lerpHex('#2A2E37', '#C9B389', morphT);
  const textMain = lerpHex('#F5F6FA', '#2A1F14', morphT);
  const accentCol = lerpHex('#F4B858', '#805600', morphT);
  const cartBg = lerpHex('#181B22', '#E9D9B4', morphT);

  const artY = headerH + 22;
  const artBottomReserved = showAyahBar ? 212 : 84;
  const artH = H - artY - artBottomReserved;

  fillRoundedRect(ctx, 14, artY, W - 28, artH, 24, pageBg);
  strokeRoundedRect(ctx, 14, artY, W - 28, artH, 24, outerBorder, 2);
  strokeRoundedRect(
    ctx,
    22,
    artY + 8,
    W - 44,
    artH - 16,
    18,
    morphT > 0.5 ? 'rgba(184,146,66,0.55)' : 'rgba(244,184,88,0.32)',
    1.2
  );

  // Inner Margin Header
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accentCol;
  ctx.font = '600 10.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('الجزء 15', W - 36, artY + 24);
  ctx.textAlign = 'center';
  ctx.font = '700 13px "Amiri", serif';
  ctx.fillText('سُورَةُ ٱلْكَهْفِ', W / 2, artY + 24);
  ctx.textAlign = 'left';
  ctx.font = '600 10.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('صفحة 293', 36, artY + 24);

  ctx.strokeStyle = morphT > 0.5 ? 'rgba(201,179,137,0.65)' : '#2A2E37';
  ctx.beginPath();
  ctx.moveTo(34, artY + 40);
  ctx.lineTo(W - 34, artY + 40);
  ctx.stroke();

  // Surah Cartouche Banner
  const cartY = artY + 50;
  fillRoundedRect(ctx, 34, cartY, W - 68, 62, 16, cartBg);
  strokeRoundedRect(ctx, 34, cartY, W - 68, 62, 16, morphT > 0.5 ? '#B89242' : 'rgba(244,184,88,0.45)', 1.5);
  strokeRoundedRect(ctx, 40, cartY + 5, W - 80, 52, 12, morphT > 0.5 ? 'rgba(166,125,46,0.45)' : 'rgba(244,184,88,0.28)', 1);

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side === 1 ? W - 62 : 62, cartY + 31);
    ctx.scale(side, 1);
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, -16);
    ctx.quadraticCurveTo(2, -9, -8, 0);
    ctx.quadraticCurveTo(2, 9, 14, 16);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6, 0, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = accentCol;
    ctx.fill();
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = textMain;
  ctx.font = '700 20px "Amiri", serif';
  ctx.fillText('سُورَةُ ٱلْكَهْفِ', W / 2, cartY + 9);
  ctx.fillStyle = accentCol;
  ctx.font = '600 10px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('مكية · 110 آيات', W / 2, cartY + 37);

  ctx.fillStyle = accentCol;
  ctx.font = '700 17.5px "Amiri", serif';
  ctx.fillText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', W / 2, cartY + 74);

  const lines = [
    'ٱلْحَمْدُ لِلَّهِ ٱلَّذِىٓ أَنزَلَ عَلَىٰ عَبْدِهِ ٱلْكِتَٰبَ ﴿١﴾',
    'قَيِّمًا لِّيُنذِرَ بَأْسًا شَدِيدًا مِّن لَّدُنْهُ وَيُبَشِّرَ',
    'ٱلْمُؤْمِنِينَ ٱلَّذِينَ يَعْمَلُونَ ٱلصَّٰلِحَٰتِ ﴿٢﴾',
    'مَّٰكِثِينَ فِيهِ أَبَدًا ﴿٣﴾ وَيُنذِرَ ٱلَّذِينَ قَالُوا۟',
    'ٱتَّخَذَ ٱللَّهُ وَلَدًا ﴿٤﴾',
  ];

  // Active Ayah highlight
  if (artH > 310) {
    fillRoundedRect(ctx, 36, cartY + 148, W - 72, 66, 10, 'rgba(217,155,46,0.22)');
    strokeRoundedRect(ctx, 36, cartY + 148, W - 72, 66, 10, 'rgba(244,184,88,0.52)', 1);
  }

  const maxLines = Math.max(2, Math.floor((artH - 180) / 38));
  for (let i = 0; i < Math.min(lines.length, maxLines); i++) {
    ctx.fillStyle = textMain;
    ctx.font = '400 17.5px "Amiri", serif';
    ctx.fillText(lines[i], W / 2, cartY + 114 + i * 38);
  }

  // 3. Exact Thumb-Zone Ayah Action Bar (QuranScreen lines 1627-1718)
  if (showAyahBar) {
    const abY = artY + artH + 8;
    fillRoundedRect(ctx, 14, abY, W - 28, 76, 16, '#181B22');
    strokeRoundedRect(ctx, 14, abY, W - 28, 76, 16, 'rgba(244,184,88,0.45)', 1);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText(
      autoPausedForAdhan ? 'متوقف مؤقتاً: سُورَةُ ٱلْكَهْفِ · الآية ٢' : 'يُتلى الآن: سُورَةُ ٱلْكَهْفِ · الآية ٢',
      W - 28,
      abY + 9
    );

    // 2 exact action buttons: [احفظ مكاني هنا] [مشاركة]
    fillRoundedRect(ctx, W - 156, abY + 32, 128, 34, 10, '#D99B2E');
    drawSalatIcon(ctx, 'bookmark', W - 50, abY + 42, 14, '#191C23');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#191C23';
    ctx.font = '700 10.5px "Cairo", sans-serif';
    ctx.fillText('احفظ مكاني هنا', W - 54, abY + 49);

    fillRoundedRect(ctx, W - 252, abY + 32, 86, 34, 10, '#191C23');
    strokeRoundedRect(ctx, W - 252, abY + 32, 86, 34, 10, '#2A2E37', 1);
    drawSalatIcon(ctx, 'shareCard', W - 188, abY + 42, 14, '#F4B858');
    ctx.fillStyle = '#F4B858';
    ctx.fillText('مشاركة', W - 193, abY + 49);
  }

  // 4. Exact QuranMiniPlayerBar (QuranMiniPlayerBar.tsx) above BottomNav
  if (showMiniPlayer) {
    const mpY = H - 120;
    fillRoundedRect(ctx, 14, mpY, W - 28, 48, 16, '#191C23');
    strokeRoundedRect(ctx, 14, mpY, W - 28, 48, 16, 'rgba(244,184,88,0.55)', 1.2);

    // SoundWaveOnIcon badge on right (RTL)
    fillRoundedRect(ctx, W - 60, mpY + 7, 34, 34, 10, 'rgba(244,184,88,0.18)');
    drawSalatIcon(ctx, 'soundOn', W - 51, mpY + 16, 16, '#F4B858');

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 10px "Cairo", sans-serif';
    ctx.fillText(
      autoPausedForAdhan ? 'التلاوة متوقفة مؤقتاً' : 'يُتلى الآن في الخلفية',
      W - 68,
      mpY + 8
    );
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 11.5px "Cairo", sans-serif';
    ctx.fillText('سورة الكهف · الآية 2', W - 68, mpY + 24);

    // Pause/Resume + Close X on left
    fillRoundedRect(ctx, 64, mpY + 9, 76, 30, 10, '#F4B858');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#281800';
    ctx.font = '700 10px "Cairo", sans-serif';
    ctx.fillText(autoPausedForAdhan ? '▶ متابعة' : '⏸ إيقاف مؤقت', 102, mpY + 24);

    fillRoundedRect(ctx, 24, mpY + 9, 32, 30, 10, '#141720');
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '600 12px sans-serif';
    ctx.fillText('✕', 40, mpY + 24);
  }

  drawExactBottomNav(ctx, 'quran');
}

/**
 * Exact 1:1 replica of src/components/AchievementsModal.tsx (with 10 badges!)
 */
function drawExactAchievementsModal(
  ctx: CanvasRenderingContext2D,
  sceneProgress: number
) {
  const W = PHONE_LOGICAL_W;
  const H = PHONE_LOGICAL_H;

  ctx.fillStyle = '#191C23';
  ctx.fillRect(0, 0, W, H);

  // Header
  fillRoundedRect(ctx, W - 56, 16, 38, 38, 13, 'rgba(244,184,88,0.14)');
  strokeRoundedRect(ctx, W - 56, 16, 38, 38, 13, 'rgba(244,184,88,0.3)', 1);
  drawSalatIcon(ctx, 'rubElHizb', W - 46, 26, 18, '#F4B858');

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 16px "Cairo", sans-serif';
  ctx.fillText('سلسلة الالتزام والأوسمة', W - 64, 16);
  ctx.fillStyle = '#A9ABB4';
  ctx.font = '500 11px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('قلب معلّق بالمساجد · 7 من 10 أوسمة', W - 64, 38);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#A9ABB4';
  ctx.font = '600 15px sans-serif';
  ctx.fillText('✕', 34, 35);

  ctx.strokeStyle = '#2A2E37';
  ctx.beginPath();
  ctx.moveTo(0, 66);
  ctx.lineTo(W, 66);
  ctx.stroke();

  // Prayer Streak Hero Metrics Card
  const cy = 78;
  fillRoundedRect(ctx, 16, cy, W - 32, 164, 18, '#181B22');
  strokeRoundedRect(ctx, 16, cy, W - 32, 164, 18, '#2A2E37', 1);

  fillRoundedRect(ctx, W - 74, cy + 14, 44, 44, 14, 'rgba(244,184,88,0.14)');
  strokeRoundedRect(ctx, W - 74, cy + 14, 44, 44, 14, 'rgba(244,184,88,0.3)', 1);
  drawSalatIcon(ctx, 'lantern', W - 64, cy + 24, 24, '#F4B858');

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 20px "Cairo", sans-serif';
  ctx.fillText('14 يوماً', W - 84, cy + 14);
  ctx.fillStyle = '#A9ABB4';
  ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('سلسلة الالتزام الحالية بالصلوات الخمس', W - 84, cy + 40);

  // 4 Compact Tabular Counters
  const counters = [
    { val: '14', label: 'أطول سلسلة', col: '#F5F6FA' },
    { val: '28', label: 'أيام كاملة', col: '#F4B858' },
    { val: '140', label: 'صلاة مسجّلة', col: '#3BC493' },
    { val: '12', label: 'سورة مكتملة', col: '#F5F6FA' },
  ];
  const cw = (W - 48) / 4;
  for (let i = 0; i < 4; i++) {
    const cxPos = W - 24 - (i + 1) * cw;
    ctx.textAlign = 'center';
    ctx.fillStyle = counters[i].col;
    ctx.font = '700 15px "Cairo", sans-serif';
    ctx.fillText(counters[i].val, cxPos + cw / 2, cy + 76);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 9.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(counters[i].label, cxPos + cw / 2, cy + 98);
  }

  // Next Milestone Progress
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '600 11px "Cairo", sans-serif';
  ctx.fillText('الهدف القادم: شهر كامل من المواظبة', W - 30, cy + 122);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4B858';
  ctx.font = '600 11px "Cairo", sans-serif';
  ctx.fillText('متبقٍّ 16 يوماً', 30, cy + 122);
  fillRoundedRect(ctx, 30, cy + 144, W - 60, 6, 3, '#2A2E37');
  fillRoundedRect(ctx, W - 30 - (W - 60) * 0.47, cy + 144, (W - 60) * 0.47, 6, 3, '#F4B858');

  // 7-Day Matrix
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 13px "Cairo", sans-serif';
  ctx.fillText('سجل آخر ٧ أيام', W - 18, 256);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#A9ABB4';
  ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('اليوم: 3/5 صلوات', 18, 258);

  const days = ['سبت', 'أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع'];
  const dw = (W - 36 - 6 * 5) / 7;
  for (let d = 0; d < 7; d++) {
    const dx = W - 18 - (d + 1) * dw - d * 5;
    const dy = 280;
    const isToday = d === 6;
    fillRoundedRect(ctx, dx, dy, dw, 66, 14, isToday ? '#181B22' : 'rgba(59,196,147,0.12)');
    strokeRoundedRect(
      ctx,
      dx,
      dy,
      dw,
      66,
      14,
      isToday ? 'rgba(244,184,88,0.6)' : 'rgba(59,196,147,0.32)',
      1
    );
    ctx.textAlign = 'center';
    ctx.fillStyle = isToday ? '#F4B858' : '#A9ABB4';
    ctx.font = '600 10px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(days[d], dx + dw / 2, dy + 8);

    ctx.beginPath();
    ctx.arc(dx + dw / 2, dy + 35, 11, 0, Math.PI * 2);
    ctx.fillStyle = isToday ? '#191C23' : '#3BC493';
    ctx.fill();
    if (!isToday) {
      ctx.fillStyle = '#082217';
      ctx.font = '700 11px sans-serif';
      ctx.fillText('✓', dx + dw / 2, dy + 29);
    } else {
      ctx.strokeStyle = '#2A2E37';
      ctx.stroke();
      ctx.fillStyle = '#A9ABB4';
      ctx.font = '700 10.5px "Cairo", sans-serif';
      ctx.fillText('3', dx + dw / 2, dy + 29);
    }

    // 5 mini prayer dots
    for (let dot = 0; dot < 5; dot++) {
      ctx.beginPath();
      ctx.arc(dx + dw / 2 - 8 + dot * 4, dy + 55, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = !isToday ? '#3BC493' : dot < 3 ? '#F4B858' : '#2A2E37';
      ctx.fill();
    }
  }

  // Filter Tabs + Ornamental Badges Grid (10 Badges!)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 13px "Cairo", sans-serif';
  ctx.fillText('الأوسمة والإنجازات (10)', W - 18, 362);

  const badgeCards: Array<{ emblem: BadgeEmblem; title: string; sub: string; unlocked: boolean }> = [
    { emblem: 'first-prayer', title: 'بداية مباركة', sub: 'أول صلاة مكتوبة', unlocked: true },
    { emblem: 'full-day', title: 'يوم عامر بالصلاة', sub: 'إتمام الصلوات الخمس', unlocked: true },
    { emblem: 'streak-7', title: 'أسبوع من الطمأنينة', sub: '٧ أيام متواصلة', unlocked: true },
    { emblem: 'streak-14', title: 'قلب معلّق بالمساجد', sub: '١٤ يوماً متواصلاً', unlocked: true },
    { emblem: 'quran-first', title: 'أنيس القرآن', sub: 'إتمام أول سورة', unlocked: true },
    { emblem: 'quran-khatmah', title: 'نور الختمة', sub: 'إتمام ختمة كاملة', unlocked: sceneProgress > 0.65 },
  ];

  const cardW = (W - 44) / 2;
  for (let i = 0; i < badgeCards.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = col === 0 ? W - 18 - cardW : 18;
    const by = 392 + row * 124;
    const b = badgeCards[i];
    fillRoundedRect(
      ctx,
      bx,
      by,
      cardW,
      114,
      16,
      b.unlocked ? 'rgba(244,184,88,0.08)' : '#181B22'
    );
    strokeRoundedRect(
      ctx,
      bx,
      by,
      cardW,
      114,
      16,
      b.unlocked ? 'rgba(244,184,88,0.45)' : '#2A2E37',
      1
    );
    drawBadgeMedallion(ctx, b.emblem, bx + cardW / 2 - 24, by + 10, 48, b.unlocked);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = b.unlocked ? '#F5F6FA' : '#A9ABB4';
    ctx.font = '700 11.5px "Cairo", sans-serif';
    ctx.fillText(b.title, bx + cardW / 2, by + 64);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 9.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(b.sub, bx + cardW / 2, by + 84);
  }
}

/**
 * Exact 1:1 replica of AdhkarScreen + RealisticTasbih + Native Android Widgets (or AchievementsModal)
 */
function drawExactTasbihAndWidgetScreen(
  ctx: CanvasRenderingContext2D,
  localTime: number,
  sceneProgress: number,
  sceneId: string
) {
  const W = PHONE_LOGICAL_W;
  const H = PHONE_LOGICAL_H;

  // Dedicated Achievements view when scene is tasbih-streak
  if (sceneId === 'tasbih-streak') {
    drawExactAchievementsModal(ctx, sceneProgress);
    return;
  }

  // Phase 1 (0 -> 0.34): Exact AdhkarScreen.tsx List View!
  if (sceneProgress < 0.34) {
    ctx.fillStyle = '#10131A';
    ctx.fillRect(0, 0, W, H);

    // Header: CounterRing (11) + الأذكار والمسبحة + Sound + Theme
    const ringX = W - 36;
    const ringY = 34;
    ctx.beginPath();
    ctx.arc(ringX, ringY, 17, 0, Math.PI * 2);
    ctx.strokeStyle = '#2A2E37';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ringX, ringY, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.65);
    ctx.strokeStyle = '#F4B858';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('11', ringX, ringY + 0.5);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 17.5px "Cairo", sans-serif';
    ctx.fillText('الأذكار والمسبحة', W - 62, 16);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('تبقّى 11 ذِكراً لليوم', W - 62, 41);

    fillRoundedRect(ctx, 62, 16, 36, 36, 12, '#181B22');
    strokeRoundedRect(ctx, 62, 16, 36, 36, 12, '#2A2E37', 1);
    drawSalatIcon(ctx, 'soundOn', 72, 26, 16, '#F4B858');

    fillRoundedRect(ctx, 18, 16, 36, 36, 12, '#181B22');
    strokeRoundedRect(ctx, 18, 16, 36, 36, 12, '#2A2E37', 1);
    drawSalatIcon(ctx, 'sunRadiant', 28, 26, 16, '#FFD9A3');

    ctx.strokeStyle = '#2A2E37';
    ctx.beginPath();
    ctx.moveTo(16, 62);
    ctx.lineTo(W - 16, 62);
    ctx.stroke();

    // Exact 4-Tab Bar (الصباح active!)
    fillRoundedRect(ctx, 14, 72, W - 28, 48, 16, '#141720');
    strokeRoundedRect(ctx, 14, 72, W - 28, 48, 16, '#2A2E37', 1);
    const tabs: Array<{ label: string; sub: string; icon: SalatIconName; done: boolean; active: boolean }> = [
      { label: 'الصباح', sub: 'تبقّى 3', icon: 'fajrDawn', done: false, active: true },
      { label: 'المساء', sub: 'مكتمل ✓', icon: 'maghribSunset', done: true, active: false },
      { label: 'بعد الصلاة', sub: 'تبقّى 4', icon: 'mosque', done: false, active: false },
      { label: 'المسبحة', sub: 'تسبيح حر', icon: 'tasbih', done: false, active: false },
    ];
    const tw = (W - 36) / 4;
    for (let i = 0; i < tabs.length; i++) {
      const tb = tabs[i];
      const tx = W - 18 - (i + 1) * tw;
      if (tb.active) fillRoundedRect(ctx, tx + 2, 76, tw - 4, 40, 12, '#F4B858');
      drawSalatIcon(ctx, tb.icon, tx + tw - 22, 81, 11, tb.active ? '#281800' : '#A9ABB4');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = tb.active ? '#281800' : '#F5F6FA';
      ctx.font = '700 10px "Cairo", sans-serif';
      ctx.fillText(tb.label, tx + tw / 2 - 4, 80);

      ctx.fillStyle = tb.active ? '#281800' : tb.done ? '#3BC493' : '#A9ABB4';
      ctx.font = '600 9px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(tb.sub, tx + tw / 2, 99);
    }

    // Compact Daily Wird Row
    const wy = 132;
    fillRoundedRect(ctx, 14, wy, W - 28, 72, 20, '#191C23');
    strokeRoundedRect(ctx, 14, wy, W - 28, 72, 20, 'rgba(244,184,88,0.45)', 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 10.5px "Cairo", sans-serif';
    ctx.fillText('الورد اليومي · الاستغفار', W - 28, wy + 12);
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '400 16px "Amiri", serif';
    ctx.fillText('أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ', W - 28, wy + 34);

    // Ring on left of Daily Wird
    ctx.beginPath();
    ctx.arc(42, wy + 36, 18, 0, Math.PI * 2);
    ctx.strokeStyle = '#2A2E37';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, wy + 36, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 1.4);
    ctx.strokeStyle = '#F4B858';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('24', 42, wy + 36.5);

    // Simple Category Reading Sheet (أذكار الصباح)
    const sy = 216;
    fillRoundedRect(ctx, 14, sy, W - 28, 490, 22, '#191C23');
    strokeRoundedRect(ctx, 14, sy, W - 28, 490, 22, '#2A2E37', 1);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 14.5px "Cairo", sans-serif';
    ctx.fillText('أذكار الصباح (7/10)', W - 28, sy + 14);

    // [القائمة | ذِكر بذكر] switcher
    fillRoundedRect(ctx, 26, sy + 11, 134, 30, 10, '#141720');
    strokeRoundedRect(ctx, 26, sy + 11, 134, 30, 10, '#2A2E37', 1);
    fillRoundedRect(ctx, 94, sy + 14, 63, 24, 7, '#F4B858');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#281800';
    ctx.font = '700 10px "Cairo", sans-serif';
    ctx.fillText('القائمة', 125, sy + 26);
    ctx.fillStyle = '#A9ABB4';
    ctx.fillText('ذِكر بذكر', 58, sy + 26);

    fillRoundedRect(ctx, 26, sy + 49, W - 52, 3, 1.5, '#2A2E37');
    fillRoundedRect(ctx, W - 26 - (W - 52) * 0.7, sy + 49, (W - 52) * 0.7, 3, 1.5, '#F4B858');

    const dhikrs = [
      {
        title: 'آية الكرسي',
        text: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ...',
        virtue: 'من قالها حين يصبح أُجير من الجن حتى يمسي',
        rem: '1',
      },
      {
        title: 'سيد الاستغفار',
        text: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ خَلَقْتَنِي وَأَنَا عَبْدُكَ...',
        virtue: 'من قالها موقناً بها فمات من يومه دخل الجنة',
        rem: '1',
      },
      {
        title: 'أصبحنا وأصبح الملك لله',
        text: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ...',
        virtue: 'تُقال مرة واحدة صباحاً',
        rem: '1',
      },
    ];
    for (let i = 0; i < dhikrs.length; i++) {
      const d = dhikrs[i];
      const dy = sy + 64 + i * 124;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#F4B858';
      ctx.font = '700 10.5px "Cairo", sans-serif';
      ctx.fillText(d.title, W - 28, dy + 8);
      ctx.fillStyle = '#F5F6FA';
      ctx.font = '400 15.5px "Amiri", serif';
      const lines = wrapArabicLines(ctx, d.text, W - 110);
      for (let l = 0; l < Math.min(2, lines.length); l++) {
        ctx.fillText(lines[l], W - 28, dy + 28 + l * 26);
      }
      ctx.fillStyle = '#A9ABB4';
      ctx.font = '500 9.5px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(d.virtue, W - 28, dy + 86);

      // CounterRing on left
      ctx.beginPath();
      ctx.arc(46, dy + 54, 18, 0, Math.PI * 2);
      ctx.strokeStyle = '#2A2E37';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F5F6FA';
      ctx.font = '700 12px "Cairo", sans-serif';
      ctx.fillText(d.rem, 46, dy + 54.5);

      if (i < dhikrs.length - 1) {
        ctx.strokeStyle = '#2A2E37';
        ctx.beginPath();
        ctx.moveTo(14, dy + 118);
        ctx.lineTo(W - 14, dy + 118);
        ctx.stroke();
      }
    }

    // Exact Footer Controls bar (عرض المكتمل (7) + تصفير القسم)
    fillRoundedRect(ctx, 15, sy + 444, W - 30, 44, 18, 'rgba(24,27,34,0.6)');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '600 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('👁 عرض المكتمل (7)', W - 28, sy + 466);
    ctx.textAlign = 'left';
    ctx.fillText('↺ تصفير القسم', 28, sy + 466);

    drawExactBottomNav(ctx, 'adhkar');
    return;
  }

  // Phase 2 (0.34 -> 0.72): Exact AdhkarScreen + RealisticTasbih.tsx
  if (sceneProgress < 0.72) {
    ctx.fillStyle = '#10131A';
    ctx.fillRect(0, 0, W, H);

    // Top Header
    const ringX = W - 36;
    const ringY = 34;
    ctx.beginPath();
    ctx.arc(ringX, ringY, 17, 0, Math.PI * 2);
    ctx.strokeStyle = '#2A2E37';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ringX, ringY, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.65);
    ctx.strokeStyle = '#F4B858';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 11px "Cairo", sans-serif';
    ctx.fillText('11', ringX, ringY + 0.5);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 17.5px "Cairo", sans-serif';
    ctx.fillText('الأذكار والمسبحة', W - 62, 16);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10.5px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('تبقّى 11 ذِكراً لليوم', W - 62, 41);

    // 4-Tab Bar (المسبحة active!)
    fillRoundedRect(ctx, 14, 68, W - 28, 48, 16, '#141720');
    strokeRoundedRect(ctx, 14, 68, W - 28, 48, 16, '#2A2E37', 1);
    const tabs: Array<{ label: string; sub: string; icon: SalatIconName; done: boolean; active: boolean }> = [
      { label: 'الصباح', sub: 'تبقّى 3', icon: 'fajrDawn', done: false, active: false },
      { label: 'المساء', sub: 'مكتمل ✓', icon: 'maghribSunset', done: true, active: false },
      { label: 'بعد الصلاة', sub: 'تبقّى 4', icon: 'mosque', done: false, active: false },
      { label: 'المسبحة', sub: 'تسبيح حر', icon: 'tasbih', done: false, active: true },
    ];
    const tw = (W - 36) / 4;
    for (let i = 0; i < tabs.length; i++) {
      const tb = tabs[i];
      const tx = W - 18 - (i + 1) * tw;
      if (tb.active) fillRoundedRect(ctx, tx + 2, 72, tw - 4, 40, 12, '#F4B858');
      drawSalatIcon(ctx, tb.icon, tx + tw - 22, 77, 11, tb.active ? '#281800' : '#A9ABB4');
      ctx.textAlign = 'center';
      ctx.fillStyle = tb.active ? '#281800' : '#F5F6FA';
      ctx.font = '700 10px "Cairo", sans-serif';
      ctx.fillText(tb.label, tx + tw / 2 - 4, 76);

      ctx.fillStyle = tb.active ? '#281800' : tb.done ? '#3BC493' : '#A9ABB4';
      ctx.font = '600 9px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(tb.sub, tx + tw / 2, 95);
    }

    // Exact RealisticTasbih.tsx Card
    const cardY = 126;
    const cardH = H - 196;
    fillRoundedRect(ctx, 14, cardY, W - 28, cardH, 22, '#191C23');
    strokeRoundedRect(ctx, 14, cardY, W - 28, cardH, 22, '#2A2E37', 1);

    // Top bar: [تسبيح ٣٣/٣٣/٣٤ | تسبيح مفتوح] on right + Sound & Reset buttons on left! (NO color dots at top!)
    fillRoundedRect(ctx, W - 210, cardY + 10, 182, 34, 10, '#181B22');
    strokeRoundedRect(ctx, W - 210, cardY + 10, 182, 34, 10, '#2A2E37', 1);
    fillRoundedRect(ctx, W - 122, cardY + 13, 91, 28, 8, '#F4B858');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#281800';
    ctx.font = '700 10.5px "Cairo", sans-serif';
    ctx.fillText('تسبيح ٣٣/٣٣/٣٤', W - 76, cardY + 27);
    ctx.fillStyle = '#A9ABB4';
    ctx.fillText('تسبيح مفتوح', W - 166, cardY + 27);

    fillRoundedRect(ctx, 64, cardY + 11, 32, 32, 10, '#181B22');
    strokeRoundedRect(ctx, 64, cardY + 11, 32, 32, 10, '#2A2E37', 1);
    drawSalatIcon(ctx, 'soundOn', 72, cardY + 19, 16, '#F4B858');

    fillRoundedRect(ctx, 26, cardY + 11, 32, 32, 10, '#181B22');
    strokeRoundedRect(ctx, 26, cardY + 11, 32, 32, 10, '#2A2E37', 1);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '700 13px sans-serif';
    ctx.fillText('↺', 42, cardY + 27);

    ctx.strokeStyle = '#2A2E37';
    ctx.beginPath();
    ctx.moveTo(14, cardY + 52);
    ctx.lineTo(W - 14, cardY + 52);
    ctx.stroke();

    const tapRate = localTime * 2.2;
    const count = 15 + (Math.floor(tapRate) % 12);

    // 3 Phase Boxes (سبحان الله | الحمد لله | الله أكبر)
    const phases = [
      { t: 'سبحان الله', c: '33/33 ✓', state: 'done' },
      { t: 'الحمد لله', c: `${count}/33`, state: 'active' },
      { t: 'الله أكبر', c: '0/34', state: 'todo' },
    ];
    const pw = (W - 60 - 12) / 3;
    for (let i = 0; i < phases.length; i++) {
      const ph = phases[i];
      const px = W - 28 - (i + 1) * pw - i * 6;
      const py = cardY + 62;
      fillRoundedRect(
        ctx,
        px,
        py,
        pw,
        42,
        12,
        ph.state === 'done' ? '#13221A' : ph.state === 'active' ? '#F2ECE4' : '#181B22'
      );
      strokeRoundedRect(
        ctx,
        px,
        py,
        pw,
        42,
        12,
        ph.state === 'done' ? '#24523A' : ph.state === 'active' ? '#F4B858' : '#2A2E37',
        1.2
      );
      ctx.fillStyle = ph.state === 'done' ? '#7CE0A6' : ph.state === 'active' ? '#141619' : '#A9ABB4';
      ctx.font = '700 11px "Cairo", sans-serif';
      ctx.fillText(ph.t, px + pw / 2, py + 14);
      ctx.font = '600 10px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(ph.c, px + pw / 2, py + 30);
    }

    // 33-Bead Flat Circular Misbaha Dial
    const ringCx = W / 2;
    const ringCy = cardY + 234;
    const ringR = 104;

    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR - 17, 0, Math.PI * 2);
    ctx.fillStyle = '#181B22';
    ctx.fill();
    ctx.strokeStyle = '#2A2E37';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = '#2A2E37';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    for (let i = 0; i < 33; i++) {
      const ang = -Math.PI / 2 + (i / 33) * Math.PI * 2;
      const bx = ringCx + Math.cos(ang) * ringR;
      const by = ringCy + Math.sin(ang) * ringR;
      const num = i + 1;
      const isFilled = num <= count;
      const isCurrent = num === count;
      const isDivider = num === 11 || num === 22 || num === 33;
      const br = isCurrent ? 7.0 : isDivider ? 5.8 : 4.8;

      if (isCurrent) {
        ctx.beginPath();
        ctx.arc(bx, by, 10.2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(212,154,52,0.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = isFilled ? '#D49A34' : isDivider ? '#585E6E' : '#2A2E37';
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 19px "Amiri", serif';
    ctx.fillText('الحمد لله', ringCx, ringCy - 56);
    ctx.font = '700 48px "Cairo", sans-serif';
    ctx.fillText(`${count}`, ringCx, ringCy - 22);
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 11.5px "Cairo", sans-serif';
    ctx.fillText('من 33', ringCx, ringCy + 34);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 10px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('اضغط للتسبيح', ringCx, ringCy + 54);

    ctx.fillText('مجموع اليوم: 48 تسبيحة', ringCx, ringCy + 122);
    drawLogicalTapRipple(ctx, ringCx, ringCy + 10, tapRate % 1);

    // Exact Bottom Color Switcher (RealisticTasbih lines 387-422)
    // 4 real colors: ذهبي #D49A34, زمردي #1F805C, عودي #8B542B, سماوي #4576A8
    const footY = cardY + cardH - 102;
    ctx.strokeStyle = '#2A2E37';
    ctx.beginPath();
    ctx.moveTo(14, footY);
    ctx.lineTo(W - 14, footY);
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '600 11px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('لون المسبحة: ذهبي', W - 26, footY + 21);

    const realColors = ['#D49A34', '#1F805C', '#8B542B', '#4576A8'];
    for (let c = 0; c < realColors.length; c++) {
      const rx = 38 + c * 28;
      const ry = footY + 21;
      if (c === 0) {
        fillRoundedRect(ctx, rx - 11, ry - 11, 22, 22, 8, 'rgba(244,184,88,0.14)');
        strokeRoundedRect(ctx, rx - 11, ry - 11, 22, 22, 8, '#F4B858', 1.2);
      }
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      ctx.fillStyle = realColors[c];
      ctx.fill();
    }

    // Exact Android Widget Action row (RealisticTasbih lines 425-444)
    fillRoundedRect(ctx, 26, footY + 42, W - 52, 48, 14, '#181B22');
    strokeRoundedRect(ctx, 26, footY + 42, W - 52, 48, 14, '#2A2E37', 1);
    drawSalatIcon(ctx, 'widgetMosaic', W - 54, footY + 57, 16, '#F4B858');

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 10.5px "Cairo", sans-serif';
    ctx.fillText('إضافة ويدجت المسبحة للشاشة الرئيسية (أندرويد)', W - 60, footY + 49);
    ctx.fillStyle = '#A9ABB4';
    ctx.font = '500 9px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('سبّح مباشرة من الشاشة الرئيسية بنقرة واحدة', W - 60, footY + 67);

    fillRoundedRect(ctx, 34, footY + 53, 46, 26, 8, '#F4B858');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#281800';
    ctx.font = '700 10.5px "Cairo", sans-serif';
    ctx.fillText('إضافة', 57, footY + 66);

    drawExactBottomNav(ctx, 'adhkar');
    return;
  }

  // Phase 3 (0.72 -> 1.0): Exact Native Android Home Screen Widgets (widget_salat_circular.xml & widget_salat_tasbih.xml)
  const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
  wallGrad.addColorStop(0, '#101829');
  wallGrad.addColorStop(0.5, '#192338');
  wallGrad.addColorStop(1, '#0C121D');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F5F6FA';
  ctx.font = '700 32px "Cairo", sans-serif';
  ctx.fillText('04:08', W / 2, 34);
  ctx.fillStyle = '#CBD0DC';
  ctx.font = '500 12px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('الشاشة الرئيسية للأندرويد · بدون فتح التطبيق', W / 2, 74);

  // 1. Exact Circular Prayer Widget matching widget_salat_circular.xml!
  const circCx = W / 2;
  const circCy = 212;
  const circR = 96;
  ctx.beginPath();
  ctx.arc(circCx, circCy, circR, 0, Math.PI * 2);
  ctx.fillStyle = '#111826';
  ctx.fill();
  ctx.strokeStyle = '#26324A';
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(circCx, circCy, circR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 1.48);
  ctx.strokeStyle = '#F4B858';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F4B858';
  ctx.font = '700 10.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('الصلاة القادمة', circCx, circCy - 56);
  ctx.fillStyle = '#F7F8FC';
  ctx.font = '700 26px "Cairo", sans-serif';
  ctx.fillText('المغرب', circCx, circCy - 38);
  ctx.fillStyle = '#FFE3AE';
  ctx.font = '700 19px "Cairo", sans-serif';
  ctx.fillText('18:45', circCx, circCy - 4);
  fillRoundedRect(ctx, circCx - 48, circCy + 24, 96, 20, 10, '#1C2538');
  ctx.fillStyle = '#F7F8FC';
  ctx.font = '700 9.5px "Cairo", sans-serif';
  ctx.fillText('متبقٍّ 1 س 20 د', circCx, circCy + 29);
  ctx.fillStyle = '#9AA5B8';
  ctx.font = '500 9.5px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('الدار البيضاء', circCx, circCy + 51);

  // 2. Exact Android Tasbih Widget matching widget_salat_tasbih.xml!
  const wx = 34;
  const wy = 336;
  const ww = W - 68;
  const wh = 346;
  fillRoundedRect(ctx, wx, wy, ww, wh, 28, 'rgba(15, 23, 42, 0.96)');
  strokeRoundedRect(ctx, wx, wy, ww, wh, 28, 'rgba(244,184,88,0.45)', 1.5);

  const wCx = W / 2;
  const wCy = wy + 144;
  const wR = 96;
  const wTap = localTime * 2.2;
  const wCount = 19 + (Math.floor(wTap) % 10);

  for (let i = 0; i < 33; i++) {
    const ang = -Math.PI / 2 + (i / 33) * Math.PI * 2;
    const bx = wCx + Math.cos(ang) * wR;
    const by = wCy + Math.sin(ang) * wR;
    const filled = i + 1 <= wCount;
    ctx.beginPath();
    ctx.arc(bx, by, filled ? 5.2 : 4.2, 0, Math.PI * 2);
    ctx.fillStyle = filled ? '#F4B858' : '#2A3347';
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFE3AE';
  ctx.font = '600 15px "Amiri", serif';
  ctx.fillText('سُبْحَانَ اللَّهِ', wCx, wCy - 46);
  ctx.fillStyle = '#F7F8FC';
  ctx.font = '700 44px "Cairo", sans-serif';
  ctx.fillText(`${wCount}`, wCx, wCy - 18);
  ctx.fillStyle = '#A9ABB4';
  ctx.font = '600 11px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(`من 33 · اليوم ${wCount + 33}`, wCx, wCy + 34);

  drawLogicalTapRipple(ctx, wCx, wCy + 6, wTap % 1);

  const btns = [
    { label: 'تبديل', col: '#FFE3AE' },
    { label: 'تصفير', col: '#D6D8E0' },
    { label: 'صلاتك', col: '#F4B858' },
  ];
  const bw = (ww - 40) / 3;
  for (let b = 0; b < btns.length; b++) {
    const bx = wx + ww - 14 - (b + 1) * bw - b * 6;
    const by = wy + wh - 50;
    fillRoundedRect(ctx, bx, by, bw, 34, 10, '#1B2436');
    strokeRoundedRect(ctx, bx, by, bw, 34, 10, '#2F3A52', 1);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = btns[b].col;
    ctx.font = '700 12px "Cairo", sans-serif';
    ctx.fillText(btns[b].label, bx + bw / 2, by + 17);
  }
}

function drawLeftGutterBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  alpha: number
) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 20px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  const metrics = ctx.measureText(text);
  const w = Math.min(246, Math.max(150, metrics.width + 36));
  const x = 36;
  const h = 48;
  fillRoundedRect(ctx, x, y, w, h, 16, 'rgba(18, 24, 38, 0.9)');
  strokeRoundedRect(ctx, x, y, w, h, 16, 'rgba(244, 184, 88, 0.48)', 1.5);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFE3AE';
  ctx.fillText(text, x + w / 2, y + h / 2);
  ctx.restore();
}

function drawCapturedStepOverlay(
  ctx: CanvasRenderingContext2D,
  step: { screenId: ShowcaseScreenId; tapX?: number; tapY?: number; tapLabelAr?: string },
  localTime: number
) {
  if (typeof step.tapX === 'number' && typeof step.tapY === 'number') {
    const pulse = (localTime * 0.85) % 1;
    drawLogicalTapRipple(ctx, step.tapX, step.tapY, pulse);

    if (step.tapLabelAr) {
      ctx.save();
      ctx.font = '700 11.5px "Cairo", "IBM Plex Sans Arabic", sans-serif';
      const tw = Math.min(220, Math.max(92, ctx.measureText(step.tapLabelAr).width + 24));
      const lx = Math.max(14, Math.min(PHONE_LOGICAL_W - tw - 14, step.tapX - tw / 2));
      const placeAbove = step.tapY > 120;
      const ly = placeAbove ? step.tapY - 46 : step.tapY + 22;
      fillRoundedRect(ctx, lx, ly, tw, 26, 13, 'rgba(16, 19, 26, 0.92)');
      strokeRoundedRect(ctx, lx, ly, tw, 26, 13, '#F4B858', 1.4);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFE3AE';
      ctx.fillText(step.tapLabelAr, lx + tw / 2, ly + 13);
      ctx.restore();
    }
  }
}

function drawCapturedPhoneSequence(
  ctx: CanvasRenderingContext2D,
  scene: PromoScene,
  localTime: number,
  sceneProgress: number,
  capturedScreens?: CapturedScreensMap
): boolean {
  const seq = scene.screenSequence;
  if (!seq || seq.length === 0 || !capturedScreens) return false;

  const usable = seq.filter((s) => Boolean(capturedScreens[s.screenId]));
  if (usable.length === 0) return false;

  const totalSteps = usable.length;
  const exactPos = clamp01(sceneProgress) * totalSteps;
  const idx = Math.min(totalSteps - 1, Math.floor(exactPos));
  const stepFrac = exactPos - idx;
  const currentStep = usable[idx];
  const nextStep = usable[Math.min(totalSteps - 1, idx + 1)];
  const currentImg = capturedScreens[currentStep.screenId];
  if (!currentImg) return false;

  const zoom = 1 + Math.sin(clamp01(stepFrac) * Math.PI * 0.5) * 0.018;
  ctx.save();
  const dw = PHONE_LOGICAL_W * zoom;
  const dh = PHONE_LOGICAL_H * zoom;
  const dx = (PHONE_LOGICAL_W - dw) / 2;
  const dy = (PHONE_LOGICAL_H - dh) / 2;
  ctx.drawImage(currentImg, dx, dy, dw, dh);

  if (idx < totalSteps - 1 && stepFrac > 0.78 && nextStep !== currentStep) {
    const nextImg = capturedScreens[nextStep.screenId];
    if (nextImg) {
      const blend = clamp01((stepFrac - 0.78) / 0.22);
      ctx.globalAlpha = easeInOutSine(blend);
      ctx.drawImage(nextImg, 0, 0, PHONE_LOGICAL_W, PHONE_LOGICAL_H);
    }
  }
  ctx.restore();

  drawCapturedStepOverlay(ctx, currentStep, localTime);
  return true;
}

function drawScenePhoneContent(
  ctx: CanvasRenderingContext2D,
  scene: PromoScene,
  localTime: number,
  sceneProgress: number,
  assets: PromoAssets,
  W: number,
  capturedScreens?: CapturedScreensMap
) {
  const pw = 482;
  const ph = 964;
  const enterT = easeOutCubic(Math.min(1, sceneProgress * 2.8));
  const enterY = (1 - enterT) * 40;
  const px = (W - pw) / 2;
  const py = 408 + enterY;
  const sheenProgress = ((sceneProgress * 1.4) % 1.4) - 0.1;

  if (scene.visualType === 'cta') {
    withRealPhoneViewport(
      ctx,
      W / 2 - 200,
      400 + enterY * 0.45,
      400,
      560,
      () => {
        if (!drawCapturedPhoneSequence(ctx, scene, localTime, sceneProgress, capturedScreens)) {
          drawExactHomeScreen(ctx, assets, localTime, sceneProgress);
        }
      },
      { sheenProgress, scale: 0.96 + enterT * 0.04 }
    );

    const cardX = 96;
    const cardY = 924;
    const cardW = W - 192;
    const cardH = 476;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.74)';
    ctx.shadowBlur = 48;
    fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 38, '#141925');
    ctx.restore();
    strokeRoundedRect(ctx, cardX, cardY, cardW, cardH, 38, 'rgba(244,184,88,0.76)', 2.5);

    if (assets.appEmblem) {
      const iSize = 112;
      ctx.save();
      drawRoundedRectPath(ctx, W / 2 - iSize / 2, cardY + 34, iSize, iSize, 26);
      ctx.clip();
      ctx.drawImage(assets.appEmblem, W / 2 - iSize / 2, cardY + 34, iSize, iSize);
      ctx.restore();
      strokeRoundedRect(
        ctx,
        W / 2 - iSize / 2,
        cardY + 34,
        iSize,
        iSize,
        26,
        '#F4B858',
        2.5
      );
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '700 40px "Cairo", sans-serif';
    ctx.fillText('تطبيق صلاتك للأندرويد', W / 2, cardY + 164);

    ctx.fillStyle = '#CBD0DC';
    ctx.font = '600 23px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('مجاني 100% · بدون إعلانات · بدون إنترنت', W / 2, cardY + 218);

    const pulseScale = 1 + Math.sin(localTime * 4) * 0.015;
    ctx.save();
    ctx.translate(W / 2, cardY + 318);
    ctx.scale(pulseScale, pulseScale);
    const btnGrad = ctx.createLinearGradient(-320, -48, 320, 48);
    btnGrad.addColorStop(0, '#F7C973');
    btnGrad.addColorStop(1, '#E8A538');
    fillRoundedRect(ctx, -320, -48, 640, 96, 26, btnGrad);

    ctx.fillStyle = '#281800';
    ctx.font = '700 34px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(PROMO_TARGET_URL, 0, -2);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F4B858';
    ctx.font = '700 25px "Cairo", sans-serif';
    ctx.fillText('الرابط في البايو وأول تعليق · حمّله مجاناً', W / 2, cardY + 394);
    return;
  }

  const hookRot = scene.visualType === 'hook' ? (1 - enterT) * -0.045 : 0;
  const subtleZoom = scene.visualType === 'hook' ? 0.94 + enterT * 0.06 : 1 + sceneProgress * 0.014;

  withRealPhoneViewport(
    ctx,
    px,
    py,
    pw,
    ph,
    () => {
      if (drawCapturedPhoneSequence(ctx, scene, localTime, sceneProgress, capturedScreens)) {
        return;
      }
      switch (scene.visualType) {
        case 'hook':
          drawExactHomeScreen(ctx, assets, localTime, sceneProgress);
          break;
        case 'prayers':
          if (sceneProgress < 0.52) {
            drawExactHomeScreen(ctx, assets, localTime, sceneProgress, {
              showFastingAndStreak: scene.id === 'full-prayers',
            });
          } else {
            drawExactSettingsScreen(ctx, 'sunnah_device', (sceneProgress - 0.52) / 0.48);
          }
          break;
        case 'adhan_lock':
          drawExactAdhanAndLockScreen(ctx, assets, localTime, sceneProgress);
          break;
        case 'mushaf':
          drawExactMushafScreen(ctx, localTime, sceneProgress, scene.id.includes('audio'));
          break;
        case 'tasbih_widget':
          drawExactTasbihAndWidgetScreen(ctx, localTime, sceneProgress, scene.id);
          break;
        case 'qibla_sunnah':
          if (sceneProgress < 0.40) {
            drawExactHomeScreen(ctx, assets, localTime, sceneProgress, {
              showQiblaCompassCard: true,
              showFastingAndStreak: true,
            });
          } else if (sceneProgress < 0.72) {
            drawExactSettingsScreen(ctx, 'sunnah_device', (sceneProgress - 0.40) / 0.32);
          } else {
            drawExactAchievementsModal(ctx, (sceneProgress - 0.72) / 0.28);
          }
          break;
      }
    },
    { sheenProgress, rotationRad: hookRot, scale: subtleZoom }
  );

  // Studio callout tags strictly in the left gutter OUTSIDE the phone frame
  const tagAlpha = clamp01((sceneProgress - 0.1) * 4) * clamp01((1 - sceneProgress) * 5);
  if (scene.visualType === 'hook') {
    drawLeftGutterBadge(ctx, '✦ بلا إعلانات', 620, tagAlpha);
    drawLeftGutterBadge(ctx, '✦ يعمل بلا نت', 700, tagAlpha);
    drawLeftGutterBadge(ctx, '✦ مجاني 100%', 780, tagAlpha);
  } else if (scene.visualType === 'prayers') {
    drawLeftGutterBadge(ctx, '🔔 تنبيه للوضوء', 540, tagAlpha);
    drawLeftGutterBadge(ctx, '📖 حديث متجدد', 1120, tagAlpha);
  } else if (scene.visualType === 'adhan_lock') {
    drawLeftGutterBadge(ctx, '🛡 حجب التطبيقات', 580, tagAlpha);
    drawLeftGutterBadge(ctx, '🔒 قفل وتداخل', 1180, tagAlpha);
  } else if (scene.visualType === 'mushaf') {
    drawLeftGutterBadge(ctx, '📜 604 صفحات', 540, tagAlpha);
    drawLeftGutterBadge(ctx, '🎙 6 قرّاء', 1180, tagAlpha);
  } else if (scene.visualType === 'tasbih_widget') {
    drawLeftGutterBadge(ctx, '📿 4 ألوان مسبحة', 620, tagAlpha);
    drawLeftGutterBadge(ctx, '📱 ويدجت الشاشة', 1120, tagAlpha);
  } else if (scene.visualType === 'qibla_sunnah') {
    drawLeftGutterBadge(ctx, '🕋 القبلة بالدرجات', 560, tagAlpha);
    drawLeftGutterBadge(ctx, '🏆 10 أوسمة', 1160, tagAlpha);
  }
}

export function drawPromoFrame(
  ctx: CanvasRenderingContext2D,
  video: PromoVideoSpec,
  timeSec: number,
  assets: PromoAssets,
  options?: {
    showSafeZones?: boolean;
    audioMode?: PromoAudioMode;
    capturedScreens?: CapturedScreensMap;
    scenesOverride?: PromoScene[];
    durationOverrideSec?: number;
    activeSubtitleAr?: string;
  }
) {
  const W = PROMO_EXPORT_WIDTH;
  const H = PROMO_EXPORT_HEIGHT;
  const scenes = options?.scenesOverride?.length ? options.scenesOverride : video.scenes;
  const effectiveDuration = Math.max(1, options?.durationOverrideSec ?? video.durationSec);
  const clampedTime = Math.max(0, Math.min(effectiveDuration, timeSec));

  const activeIdx = scenes.findIndex(
    (s) => clampedTime >= s.startSec && clampedTime < s.endSec
  );
  const resolvedIdx = activeIdx === -1 ? scenes.length - 1 : activeIdx;
  const activeScene = scenes[resolvedIdx];

  const sceneDur = Math.max(0.1, activeScene.endSec - activeScene.startSec);
  const localTime = clampedTime - activeScene.startSec;
  const sceneProgress = clamp01(localTime / sceneDur);
  const fadeAlpha =
    Math.min(1, localTime / 0.24) *
    Math.min(1, Math.max(0.05, (activeScene.endSec - clampedTime) / 0.2));

  // 1. Sanctuary Dark Twilight Canvas
  ctx.clearRect(0, 0, W, H);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#090D18');
  sky.addColorStop(0.5, '#111829');
  sky.addColorStop(1, '#070A12');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 2. Ambient background photo
  const bgImg = getSceneBackgroundImage(activeScene, assets);
  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    drawCoverImage(ctx, bgImg, 0, 0, W, H, 1.03 + sceneProgress * 0.05);
    ctx.restore();
  }

  const aura = ctx.createRadialGradient(W / 2, 340, 30, W / 2, 340, 580);
  aura.addColorStop(0, 'rgba(244, 184, 88, 0.2)');
  aura.addColorStop(1, 'rgba(244, 184, 88, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, W, H);

  drawStarPattern(ctx, W / 2, 270, 224, 0.065, clampedTime * 0.04);
  drawAmbientGoldDust(ctx, clampedTime, W, H);

  // 3. Top Header (Safe zone: y = 104..394)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  if (assets.appEmblem) {
    ctx.save();
    drawRoundedRectPath(ctx, W / 2 - 28, 104, 56, 56, 15);
    ctx.clip();
    ctx.drawImage(assets.appEmblem, W / 2 - 28, 104, 56, 56);
    ctx.restore();
    strokeRoundedRect(ctx, W / 2 - 28, 104, 56, 56, 15, 'rgba(244,184,88,0.68)', 2);
  }

  ctx.fillStyle = '#F4B858';
  ctx.font = '700 24px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(activeScene.kickerAr, W / 2, 170);

  ctx.globalAlpha = easeInOutSine(fadeAlpha);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 48px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  const afterHeadlineY = drawCenteredWrappedText(
    ctx,
    activeScene.headlineAr,
    W / 2,
    210,
    W - 150,
    60
  );

  ctx.fillStyle = '#CBD0DC';
  ctx.font = '500 27px "IBM Plex Sans Arabic", sans-serif';
  drawCenteredWrappedText(
    ctx,
    activeScene.sublineAr,
    W / 2,
    afterHeadlineY + 8,
    W - 180,
    38
  );
  ctx.restore();

  // 4. 1:1 App Screen inside Smartphone Mockup (y = 408..1372)
  ctx.save();
  ctx.globalAlpha = clamp01(fadeAlpha + 0.25);
  drawScenePhoneContent(
    ctx,
    activeScene,
    localTime,
    sceneProgress,
    assets,
    W,
    options?.capturedScreens
  );
  ctx.restore();

  // 5. Synced Voiceover Subtitle Bar OR Features Bullets Bar (y = 1404..1492)
  const fallbackVoiceCue = video.voiceoverScript[resolvedIdx]?.textAr;
  const resolvedSubtitle =
    options?.activeSubtitleAr ||
    (options?.audioMode === 'ai_voiceover' || options?.audioMode === 'ai_voiceover_yasser'
      ? fallbackVoiceCue
      : undefined);

  if (resolvedSubtitle && activeScene.visualType !== 'cta') {
    ctx.save();
    ctx.globalAlpha = clamp01(fadeAlpha + 0.15);
    const barBoxX = 68;
    const barBoxW = W - 174;
    const barY = 1400;
    const barH = 92;
    fillRoundedRect(ctx, barBoxX, barY, barBoxW, barH, 24, 'rgba(13, 17, 27, 0.94)');
    strokeRoundedRect(ctx, barBoxX, barY, barBoxW, barH, 24, 'rgba(244, 184, 88, 0.58)', 1.8);

    const centerTextX = barBoxX + barBoxW / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFECC7';
    ctx.font = '700 23px "Cairo", "IBM Plex Sans Arabic", sans-serif';
    const subLines = wrapArabicLines(ctx, resolvedSubtitle, barBoxW - 44);
    if (subLines.length === 1) {
      ctx.fillText(subLines[0], centerTextX, barY + barH / 2);
    } else if (subLines.length === 2) {
      ctx.fillText(subLines[0], centerTextX, barY + 29);
      ctx.fillText(subLines[1], centerTextX, barY + 63);
    } else {
      ctx.font = '700 20px "Cairo", "IBM Plex Sans Arabic", sans-serif';
      const compactLines = wrapArabicLines(ctx, resolvedSubtitle, barBoxW - 36).slice(0, 3);
      for (let li = 0; li < compactLines.length; li++) {
        ctx.fillText(compactLines[li], centerTextX, barY + 20 + li * 25);
      }
    }
    ctx.restore();
  } else if (activeScene.bulletPoints && activeScene.bulletPoints.length > 0) {
    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    const bulletsY = 1404;
    const barBoxX = 74;
    const barBoxW = W - 186;
    fillRoundedRect(ctx, barBoxX, bulletsY, barBoxW, 86, 22, 'rgba(20, 25, 37, 0.92)');
    strokeRoundedRect(
      ctx,
      barBoxX,
      bulletsY,
      barBoxW,
      86,
      22,
      'rgba(244, 184, 88, 0.38)',
      1.5
    );

    const centerTextX = barBoxX + barBoxW / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F5F6FA';
    ctx.font = '600 22px "IBM Plex Sans Arabic", sans-serif';
    const joined = activeScene.bulletPoints.map((b) => `✓ ${b}`).join('   ·   ');
    const lines = wrapArabicLines(ctx, joined, barBoxW - 40);
    if (lines.length === 1) {
      ctx.fillText(lines[0], centerTextX, bulletsY + 43);
    } else {
      ctx.fillText(lines[0], centerTextX, bulletsY + 27);
      ctx.fillText(lines[1], centerTextX, bulletsY + 59);
    }
    ctx.restore();
  } else if (activeScene.highlightAr && activeScene.visualType !== 'cta') {
    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#6EE7B7';
    ctx.font = '700 26px "Cairo", sans-serif';
    ctx.fillText(`✦ ${activeScene.highlightAr} ✦`, W / 2 - 18, 1446);
    ctx.restore();
  }

  // 6. Persistent Bottom Domain Reminder & Segmented Story Progress Line
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(244, 184, 88, 0.94)';
  ctx.font = '700 25px "Cairo", sans-serif';
  const footerText =
    options?.audioMode === 'ai_voiceover_yasser'
      ? `للتحميل: ${PROMO_SHORT_DOMAIN}   ·   بالتعليق وتلاوة الدوسري`
      : options?.audioMode === 'yasser_zumar' || options?.audioMode === 'yasser_muminun'
        ? `للتحميل: ${PROMO_SHORT_DOMAIN}   ·   تلاوة الشيخ ياسر الدوسري`
        : `للتحميل المباشر مجاناً: ${PROMO_SHORT_DOMAIN}`;
  ctx.fillText(footerText, W / 2 - 18, 1508);

  const segTotalW = W - 280;
  const segStartX = 122;
  const segY = 1558;
  const segGap = 6;
  const segCount = scenes.length;
  const segW = (segTotalW - segGap * (segCount - 1)) / segCount;

  for (let sIdx = 0; sIdx < segCount; sIdx++) {
    const sx = segStartX + sIdx * (segW + segGap);
    fillRoundedRect(ctx, sx, segY, segW, 6, 3, 'rgba(255,255,255,0.16)');
    const sc = scenes[sIdx];
    const ratio =
      clampedTime >= sc.endSec
        ? 1
        : clampedTime <= sc.startSec
          ? 0
          : clamp01((clampedTime - sc.startSec) / Math.max(0.1, sc.endSec - sc.startSec));
    if (ratio > 0) {
      fillRoundedRect(ctx, sx, segY, Math.max(6, segW * ratio), 6, 3, '#F4B858');
    }
  }
  ctx.restore();

  // 7. Optional Preview-Only TikTok/Reels Safe-Zone Overlay
  if (options?.showSafeZones) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.strokeRect(54, 100, W - 180, H - 460);
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fillRect(0, H - 360, W, 360);
    ctx.fillRect(W - 126, 100, 126, H - 460);

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '700 22px "IBM Plex Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('منطقة أزرار تيك توك وإنستغرام (تجنب وضع النص هنا)', W / 2, H - 220);
    ctx.restore();
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes.buffer;
}

export function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const sampleRate = buffer.sampleRate;
  const channel = buffer.getChannelData(0);
  const length = channel.length;
  const bytesPerSample = 2;
  const dataSize = length * bytesPerSample;
  const arrayBuf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuf);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    const clamped = Math.max(-1, Math.min(1, channel[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([arrayBuf], { type: 'audio/wav' });
}

export async function synthesizePromoVoiceoverTrack(
  video: PromoVideoSpec,
  voiceName: AiVoiceoverVoiceId,
  toneId: AiVoiceoverToneId,
  options?: {
    preferHq?: boolean;
    onCueProgress?: (done: number, total: number) => void;
    abortSignal?: AbortSignal;
  }
): Promise<PromoVoiceoverTrack> {
  const tone =
    AI_VOICEOVER_TONES.find((t) => t.id === toneId) ?? AI_VOICEOVER_TONES[0];
  const cues = video.voiceoverScript;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('المتصفح الحالي لا يدعم معالجة الصوت.');
  }

  const decodeCtx = new AudioCtx({ sampleRate: 24000 });
  const decodedClips: AudioBuffer[] = [];

  try {
    for (let i = 0; i < cues.length; i++) {
      if (options?.abortSignal?.aborted) {
        throw new DOMException('TTS cancelled', 'AbortError');
      }
      options?.onCueProgress?.(i, cues.length);

      const cue = cues[i];
      const spokenText = (cue.ttsTextAr || cue.textAr).trim();
      const res = await fetch('/api/v1/tts-voiceover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: options?.abortSignal,
        body: JSON.stringify({
          text: spokenText,
          voiceName,
          style: tone.stylePrompt,
          hq: Boolean(options?.preferHq),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      if (!contentType.includes('application/json') || rawText.trim().startsWith('<')) {
        throw new Error(
          'خدمة التعليق الصوتي بالذكاء الاصطناعي تتطلب تشغيل التطبيق عبر الخادم (مفتاح Gemini على الخادم غير متاح هنا).'
        );
      }

      const payload = JSON.parse(rawText) as {
        ok?: boolean;
        audioBase64?: string;
        error?: string;
      };
      if (!res.ok || !payload.audioBase64) {
        throw new Error(
          payload.error || 'تعذر توليد مقطع التعليق الصوتي، يرجى المحاولة مرة أخرى.'
        );
      }

      const wavArrayBuf = base64ToArrayBuffer(payload.audioBase64);
      const audioBuf = await decodeCtx.decodeAudioData(wavArrayBuf.slice(0));
      decodedClips.push(audioBuf);
      options?.onCueProgress?.(i + 1, cues.length);
    }

    const targetRate = decodeCtx.sampleRate || 24000;
    const leadInSec = 0.25;
    const gapSec = 0.24;
    const tailSec = 0.7;

    let cursorSec = leadInSec;
    const subtitleCues: PromoVoiceoverSubtitleCue[] = [];
    for (let i = 0; i < decodedClips.length; i++) {
      const clipDur = Math.max(0.4, decodedClips[i].duration);
      const startSec = i === 0 ? 0 : Math.max(0, cursorSec - gapSec * 0.4);
      const endSec = cursorSec + clipDur + (i === decodedClips.length - 1 ? tailSec : gapSec * 0.6);
      subtitleCues.push({
        sceneIndex: i,
        startSec,
        endSec,
        textAr: cues[i].textAr,
      });
      cursorSec += clipDur + gapSec;
    }

    const totalDurationSec = Math.max(
      video.durationSec * 0.6,
      cursorSec - gapSec + tailSec
    );
    const totalSamples = Math.ceil(totalDurationSec * targetRate);
    const fullAudioBuffer = decodeCtx.createBuffer(1, totalSamples, targetRate);
    const outData = fullAudioBuffer.getChannelData(0);

    let writeSampleCursor = Math.floor(leadInSec * targetRate);
    for (let i = 0; i < decodedClips.length; i++) {
      const clip = decodedClips[i];
      const clipChan = clip.getChannelData(0);
      const maxWrite = Math.min(clipChan.length, totalSamples - writeSampleCursor);
      for (let s = 0; s < maxWrite; s++) {
        outData[writeSampleCursor + s] = clipChan[s];
      }
      writeSampleCursor += clipChan.length + Math.floor(gapSec * targetRate);
    }

    const syncedScenes: PromoScene[] = video.scenes.map((sc, idx) => {
      const sub = subtitleCues[Math.min(idx, subtitleCues.length - 1)];
      if (!sub) return sc;
      return {
        ...sc,
        startSec: idx === 0 ? 0 : sub.startSec,
        endSec: idx === video.scenes.length - 1 ? totalDurationSec : sub.endSec,
      };
    });

    const fullWavBlob = encodeAudioBufferToWavBlob(fullAudioBuffer);
    return {
      videoId: video.id,
      voiceName,
      toneId,
      fullAudioBuffer,
      fullWavBlob,
      syncedScenes,
      subtitleCues,
      totalDurationSec,
    };
  } finally {
    void decodeCtx.close().catch(() => undefined);
  }
}

/**
 * Pure Halal Audio Engine:
 * - Supports Professional Arabic AI Voiceover (+ optional soft Yasser recitation ducked underneath)
 * - Sheikh Yasser Al-Dosari's famous Quranic recitations (0% music)
 * - Optional calm breeze/water textures or tactile wood tasbih clicks or silent
 */
function createNoiseBuffer(audioCtx: AudioContext, durationSec = 4): AudioBuffer {
  const sampleRate = audioCtx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = audioCtx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
  }
  return buffer;
}

function scheduleWoodenTasbihClick(
  audioCtx: AudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  whenSec: number,
  gainAmount = 0.28
) {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;

  const band = audioCtx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.setValueAtTime(760, whenSec);
  band.Q.setValueAtTime(4.2, whenSec);

  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, whenSec);
  g.gain.linearRampToValueAtTime(gainAmount, whenSec + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.038);

  src.connect(band);
  band.connect(g);
  g.connect(dest);
  src.start(whenSec, Math.random() * 1.5, 0.06);
}

async function buildHalalAudioGraphAsync(
  audioCtx: AudioContext,
  dest: AudioNode,
  mode: PromoAudioMode,
  video: PromoVideoSpec,
  offsetSec = 0,
  isCancelled?: () => boolean,
  voiceoverTrack?: PromoVoiceoverTrack | null
): Promise<() => void> {
  const stopCallbacks: Array<() => void> = [];
  const master = audioCtx.createGain();
  master.connect(dest);

  const effectiveDuration = voiceoverTrack?.totalDurationSec ?? video.durationSec;
  const remaining = Math.max(0.5, effectiveDuration - offsetSec);

  if (mode === 'silent') {
    master.gain.value = 0;
    const noiseBuf = createNoiseBuffer(audioCtx, 2);
    const dummySrc = audioCtx.createBufferSource();
    dummySrc.buffer = noiseBuf;
    dummySrc.loop = true;
    dummySrc.connect(master);
    dummySrc.start(0);
    stopCallbacks.push(() => {
      try {
        dummySrc.stop();
      } catch {
        // Ignore
      }
    });
    return () => {
      for (const fn of stopCallbacks) fn();
    };
  }

  // AI Voiceover (pure or paired with soft ducked Yasser recitation)
  if ((mode === 'ai_voiceover' || mode === 'ai_voiceover_yasser') && voiceoverTrack) {
    const now = audioCtx.currentTime;
    const voiceBuf = voiceoverTrack.fullAudioBuffer;
    const voCopy = audioCtx.createBuffer(
      1,
      voiceBuf.length,
      voiceBuf.sampleRate
    );
    voCopy.getChannelData(0).set(voiceBuf.getChannelData(0));

    const voSrc = audioCtx.createBufferSource();
    voSrc.buffer = voCopy;
    const voGain = audioCtx.createGain();
    voGain.gain.setValueAtTime(1.0, now);
    voSrc.connect(voGain);
    voGain.connect(master);

    if (offsetSec < voiceBuf.duration) {
      voSrc.start(now, Math.max(0, offsetSec));
      stopCallbacks.push(() => {
        try {
          voSrc.stop();
        } catch {
          // Ignore
        }
      });
    }

    if (mode === 'ai_voiceover_yasser') {
      const yasserKey =
        video.id === 'adhan-focus-lock' || video.id === 'tasbih-widgets-badges'
          ? 'yasser_muminun'
          : 'yasser_zumar';
      const rawBuf = await fetchAudioBufferCached(YASSER_AUDIO_URLS[yasserKey]);
      if (!isCancelled?.() && rawBuf) {
        try {
          const decoded = await audioCtx.decodeAudioData(rawBuf.slice(0));
          if (!isCancelled?.()) {
            const duckGain = audioCtx.createGain();
            duckGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
            duckGain.gain.linearRampToValueAtTime(0.11, audioCtx.currentTime + 0.5);
            if (remaining > 1.5) {
              duckGain.gain.setValueAtTime(0.11, audioCtx.currentTime + remaining - 1.1);
              duckGain.gain.linearRampToValueAtTime(0.001, audioCtx.currentTime + remaining);
            }
            const recSrc = audioCtx.createBufferSource();
            recSrc.buffer = decoded;
            recSrc.loop = true;
            recSrc.connect(duckGain);
            duckGain.connect(master);
            const startOffset = decoded.duration > 0 ? offsetSec % decoded.duration : 0;
            recSrc.start(audioCtx.currentTime, startOffset);
            stopCallbacks.push(() => {
              try {
                recSrc.stop();
              } catch {
                // Ignore
              }
            });
          }
        } catch {
          // Proceed cleanly with AI voiceover alone
        }
      }
    }

    return () => {
      for (const fn of stopCallbacks) fn();
    };
  }

  if (mode === 'yasser_zumar' || mode === 'yasser_muminun') {
    const rawBuf = await fetchAudioBufferCached(YASSER_AUDIO_URLS[mode]);
    if (isCancelled?.()) {
      return () => undefined;
    }
    if (rawBuf) {
      try {
        const decoded = await audioCtx.decodeAudioData(rawBuf.slice(0));
        if (isCancelled?.()) {
          return () => undefined;
        }
        const now = audioCtx.currentTime;
        master.gain.setValueAtTime(0.001, now);
        master.gain.linearRampToValueAtTime(0.95, now + 0.35);
        if (remaining > 1.5) {
          master.gain.setValueAtTime(0.95, now + remaining - 1.1);
          master.gain.linearRampToValueAtTime(0.001, now + remaining);
        }

        const src = audioCtx.createBufferSource();
        src.buffer = decoded;
        src.loop = true;
        src.connect(master);
        const startOffset = decoded.duration > 0 ? offsetSec % decoded.duration : 0;
        src.start(now, startOffset);
        stopCallbacks.push(() => {
          try {
            src.stop();
          } catch {
            // Ignore
          }
        });
        return () => {
          for (const fn of stopCallbacks) fn();
        };
      } catch {
        // Fall through to soft breeze if decode unexpectedly fails
      }
    }
  }

  const noiseBuf = createNoiseBuffer(audioCtx, 4);
  const nowCtx = audioCtx.currentTime;
  master.gain.setValueAtTime(0.01, nowCtx);
  master.gain.linearRampToValueAtTime(0.82, nowCtx + 0.7);
  if (remaining > 1.6) {
    master.gain.setValueAtTime(0.82, nowCtx + remaining - 0.9);
    master.gain.linearRampToValueAtTime(0.01, nowCtx + remaining);
  }

  if (mode === 'nature') {
    const breezeSrc = audioCtx.createBufferSource();
    breezeSrc.buffer = noiseBuf;
    breezeSrc.loop = true;

    const breezeFilter = audioCtx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.value = 340;
    breezeFilter.Q.value = 0.7;

    const breezeGain = audioCtx.createGain();
    breezeGain.gain.value = 0.34;

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(master);
    breezeSrc.start(0);

    const waterSrc = audioCtx.createBufferSource();
    waterSrc.buffer = noiseBuf;
    waterSrc.loop = true;

    const waterFilter = audioCtx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 1350;
    waterFilter.Q.value = 0.9;

    const waterGain = audioCtx.createGain();
    waterGain.gain.value = 0.14;

    waterSrc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(master);
    waterSrc.start(0, 1.4);

    stopCallbacks.push(() => {
      try {
        breezeSrc.stop();
        waterSrc.stop();
      } catch {
        // Ignore
      }
    });
  }

  for (const sc of video.scenes) {
    const dt = sc.startSec - offsetSec;
    if (dt > 0.05 && dt < remaining - 0.2) {
      scheduleWoodenTasbihClick(audioCtx, master, noiseBuf, nowCtx + dt, 0.22);
    }
    if (sc.visualType === 'tasbih_widget') {
      for (let t = sc.startSec + 0.4; t < sc.endSec - 0.3; t += 0.48) {
        const ct = t - offsetSec;
        if (ct > 0 && ct < remaining - 0.15) {
          scheduleWoodenTasbihClick(audioCtx, master, noiseBuf, nowCtx + ct, 0.28);
        }
      }
    }
  }

  return () => {
    for (const fn of stopCallbacks) fn();
  };
}

export function startHalalPreviewAudio(
  mode: PromoAudioMode,
  video: PromoVideoSpec,
  offsetSec: number,
  voiceoverTrack?: PromoVoiceoverTrack | null
): () => void {
  if (mode === 'silent' || typeof window === 'undefined') {
    return () => undefined;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => undefined;

  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }

  let disposed = false;
  let stopGraph: (() => void) | null = null;

  void buildHalalAudioGraphAsync(
    audioCtx,
    audioCtx.destination,
    mode,
    video,
    offsetSec,
    () => disposed,
    voiceoverTrack
  ).then((cleanup) => {
    if (disposed) {
      cleanup();
    } else {
      stopGraph = cleanup;
    }
  });

  return () => {
    disposed = true;
    if (stopGraph) {
      stopGraph();
      stopGraph = null;
    }
    void audioCtx.close().catch(() => undefined);
  };
}

function pickSupportedRecorderMime(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export async function exportPromoVideoToFile(
  video: PromoVideoSpec,
  audioMode: PromoAudioMode,
  onProgress: (percent: number) => void,
  abortSignal?: AbortSignal,
  options?: {
    voiceoverTrack?: PromoVoiceoverTrack | null;
    capturedScreens?: CapturedScreensMap;
  }
): Promise<ExportPromoResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'المتصفح الحالي لا يدعم تصدير الفيديو المباشر؛ جرّب Chrome أو Edge أو Safari الحديث.'
    );
  }

  const assets = await loadPromoAssets();
  const canvas = document.createElement('canvas');
  canvas.width = PROMO_EXPORT_WIDTH;
  canvas.height = PROMO_EXPORT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تهيئة لوحة الرسم لتصدير الفيديو.');
  }

  const voiceoverTrack = options?.voiceoverTrack ?? null;
  const capturedScreens = options?.capturedScreens;
  const effectiveDuration = voiceoverTrack?.totalDurationSec ?? video.durationSec;
  const scenesOverride = voiceoverTrack?.syncedScenes;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => undefined);
  }
  const dest = audioCtx.createMediaStreamDestination();

  let aborted = Boolean(abortSignal?.aborted);
  const stopAudioGraph = await buildHalalAudioGraphAsync(
    audioCtx,
    dest,
    audioMode,
    video,
    0,
    () => aborted || Boolean(abortSignal?.aborted),
    voiceoverTrack
  );
  const cleanupAudio = () => {
    stopAudioGraph();
    void audioCtx.close().catch(() => undefined);
  };

  if (aborted || abortSignal?.aborted) {
    cleanupAudio();
    throw new DOMException('Export cancelled', 'AbortError');
  }

  const canvasStream = canvas.captureStream(30);
  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = pickSupportedRecorderMime();
  const recorder = new MediaRecorder(combined, {
    mimeType,
    videoBitsPerSecond: 8_000_000,
    audioBitsPerSecond: 160_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const resolveActiveSubtitle = (t: number): string | undefined => {
    if (!voiceoverTrack) return undefined;
    const sub = voiceoverTrack.subtitleCues.find((c) => t >= c.startSec && t < c.endSec);
    return sub?.textAr;
  };

  return new Promise<ExportPromoResult>((resolve, reject) => {
    let cancelled = false;
    let rafId = 0;

    const handleAbort = () => {
      cancelled = true;
      aborted = true;
      cancelAnimationFrame(rafId);
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
      cleanupAudio();
      reject(new DOMException('Export cancelled', 'AbortError'));
    };

    if (abortSignal) {
      if (abortSignal.aborted) {
        handleAbort();
        return;
      }
      abortSignal.addEventListener('abort', handleAbort, { once: true });
    }

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      cleanupAudio();
      reject(new Error('حدث خطأ أثناء تسجيل الفيديو.'));
    };

    recorder.onstop = () => {
      cancelAnimationFrame(rafId);
      cleanupAudio();
      if (abortSignal) {
        abortSignal.removeEventListener('abort', handleAbort);
      }
      if (cancelled) return;
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      onProgress(100);
      resolve({
        blob,
        filename: `salatk-${video.id}-reels-1080x1920.${ext}`,
        mimeType: mimeType || 'video/webm',
        ext,
      });
    };

    drawPromoFrame(ctx, video, 0, assets, {
      audioMode,
      capturedScreens,
      scenesOverride,
      durationOverrideSec: effectiveDuration,
      activeSubtitleAr: resolveActiveSubtitle(0),
    });
    recorder.start(250);
    const startMs = performance.now();

    const tick = () => {
      if (cancelled) return;
      const elapsedSec = (performance.now() - startMs) / 1000;
      const clamped = Math.min(effectiveDuration, elapsedSec);
      drawPromoFrame(ctx, video, clamped, assets, {
        audioMode,
        capturedScreens,
        scenesOverride,
        durationOverrideSec: effectiveDuration,
        activeSubtitleAr: resolveActiveSubtitle(clamped),
      });
      onProgress(Math.min(99, Math.round((clamped / effectiveDuration) * 100)));

      if (elapsedSec >= effectiveDuration) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
