export type ColorThemeMode = 'dark' | 'light';

export interface ThemePaletteValues {
  accent: string;
  background: string;
  surface: string;
  text: string;
}

export interface SalatColorConfig {
  presetId: string;
  light: ThemePaletteValues;
  dark: ThemePaletteValues;
}

export interface ColorPreset {
  id: string;
  nameAr: string;
  previewSwatch: string;
  light: ThemePaletteValues;
  dark: ThemePaletteValues;
}

export const STORAGE_COLORS_KEY = 'prayer_app_colors_v1';

export const COLOR_PRESETS: ColorPreset[] = [
  {
    id: 'gold-classic',
    nameAr: 'الذهبي الأصيل',
    previewSwatch: '#F4B858',
    light: {
      accent: '#805600',
      background: '#F9F9FF',
      surface: '#FAF7F0',
      text: '#191C23',
    },
    dark: {
      accent: '#F4B858',
      background: '#10131A',
      surface: '#141821',
      text: '#F5F6FA',
    },
  },
  {
    id: 'haram-emerald',
    nameAr: 'الأخضر الحرمي',
    previewSwatch: '#2BB673',
    light: {
      accent: '#146C43',
      background: '#F4FAF6',
      surface: '#FFFFFF',
      text: '#13241B',
    },
    dark: {
      accent: '#3BC493',
      background: '#091511',
      surface: '#0F1E18',
      text: '#F2FAF6',
    },
  },
  {
    id: 'andalus-blue',
    nameAr: 'الأزرق الأندلسي',
    previewSwatch: '#3B82F6',
    light: {
      accent: '#1D4ED8',
      background: '#F4F7FC',
      surface: '#FFFFFF',
      text: '#141B2D',
    },
    dark: {
      accent: '#60A5FA',
      background: '#0B111E',
      surface: '#111A2B',
      text: '#F1F5FC',
    },
  },
  {
    id: 'ruby-rose',
    nameAr: 'العنّابي الدافئ',
    previewSwatch: '#D9536F',
    light: {
      accent: '#9F2B48',
      background: '#FCF5F7',
      surface: '#FFFFFF',
      text: '#24141A',
    },
    dark: {
      accent: '#F4728D',
      background: '#170D12',
      surface: '#211319',
      text: '#FAF2F5',
    },
  },
  {
    id: 'royal-violet',
    nameAr: 'البنفسجي الفلكي',
    previewSwatch: '#9B72F2',
    light: {
      accent: '#6D28D9',
      background: '#F7F5FC',
      surface: '#FFFFFF',
      text: '#1B1528',
    },
    dark: {
      accent: '#B794F6',
      background: '#0F0D1A',
      surface: '#171426',
      text: '#F4F2FA',
    },
  },
  {
    id: 'slate-calm',
    nameAr: 'الرمادي الهادئ',
    previewSwatch: '#64748B',
    light: {
      accent: '#334155',
      background: '#F8FAFC',
      surface: '#FFFFFF',
      text: '#0F172A',
    },
    dark: {
      accent: '#94A3B8',
      background: '#0E1116',
      surface: '#161B22',
      text: '#F1F5F9',
    },
  },
];

export const DEFAULT_COLOR_CONFIG: SalatColorConfig = {
  presetId: COLOR_PRESETS[0].id,
  light: { ...COLOR_PRESETS[0].light },
  dark: { ...COLOR_PRESETS[0].dark },
};

function sanitizeHex(hex: unknown, fallback: string): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = sanitizeHex(hex, '#000000').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const brighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (brighter + 0.05) / (darker + 0.05);
}

export function isColorDark(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.34;
}

export function getBestContrastText(bgHex: string): string {
  return getContrastRatio('#141619', bgHex) >= getContrastRatio('#FFFFFF', bgHex)
    ? '#141619'
    : '#FFFFFF';
}

export function ensureReadableText(textHex: string, bgHex: string): string {
  if (getContrastRatio(textHex, bgHex) >= 4.5) return textHex;
  return isColorDark(bgHex) ? '#F5F6FA' : '#191C23';
}

export function deriveSurfaceForBackground(bgHex: string): string {
  return isColorDark(bgHex)
    ? mixHex(bgHex, '#FFFFFF', 0.045)
    : mixHex(bgHex, '#FFFFFF', 0.65);
}

export function loadColorConfig(): SalatColorConfig {
  try {
    const raw = localStorage.getItem(STORAGE_COLORS_KEY);
    if (!raw) return DEFAULT_COLOR_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SalatColorConfig>;
    return {
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : 'custom',
      light: {
        accent: sanitizeHex(parsed.light?.accent, DEFAULT_COLOR_CONFIG.light.accent),
        background: sanitizeHex(parsed.light?.background, DEFAULT_COLOR_CONFIG.light.background),
        surface: sanitizeHex(parsed.light?.surface, DEFAULT_COLOR_CONFIG.light.surface),
        text: sanitizeHex(parsed.light?.text, DEFAULT_COLOR_CONFIG.light.text),
      },
      dark: {
        accent: sanitizeHex(parsed.dark?.accent, DEFAULT_COLOR_CONFIG.dark.accent),
        background: sanitizeHex(parsed.dark?.background, DEFAULT_COLOR_CONFIG.dark.background),
        surface: sanitizeHex(parsed.dark?.surface, DEFAULT_COLOR_CONFIG.dark.surface),
        text: sanitizeHex(parsed.dark?.text, DEFAULT_COLOR_CONFIG.dark.text),
      },
    };
  } catch {
    return DEFAULT_COLOR_CONFIG;
  }
}

export function saveColorConfig(config: SalatColorConfig): void {
  try {
    localStorage.setItem(STORAGE_COLORS_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage error
  }
}

export interface ResolvedThemeTokens {
  bg: string;
  surface: string;
  surfaceSoft: string;
  surfaceAlt: string;
  border: string;
  divider: string;
  text: string;
  muted: string;
  accent: string;
  accentStrong: string;
  accentGlow: string;
  onAccent: string;
  onAccentStrong: string;
  nextBg: string;
  nextText: string;
  nextAccent: string;
  isDarkBackground: boolean;
}

export function resolveThemeTokens(
  config: SalatColorConfig,
  mode: ColorThemeMode
): ResolvedThemeTokens {
  if (config.presetId === 'gold-classic') {
    if (mode === 'dark') {
      return {
        bg: '#10131A',
        surface: '#141821',
        surfaceSoft: '#191C23',
        surfaceAlt: '#1D2027',
        border: '#2A2E37',
        divider: '#222836',
        text: '#F5F6FA',
        muted: '#A9ABB4',
        accent: '#F4B858',
        accentStrong: '#F4B858',
        accentGlow: '#FFD9A3',
        onAccent: '#281800',
        onAccentStrong: '#281800',
        nextBg: '#F2ECE4',
        nextText: '#141619',
        nextAccent: '#805600',
        isDarkBackground: true,
      };
    }
    return {
      bg: '#F9F9FF',
      surface: '#FAF7F0',
      surfaceSoft: '#F3EDE0',
      surfaceAlt: '#EFE9DC',
      border: '#E0D4BE',
      divider: '#E6DCCA',
      text: '#191C23',
      muted: '#5E5242',
      accent: '#805600',
      accentStrong: '#F4B858',
      accentGlow: '#805600',
      onAccent: '#FFFFFF',
      onAccentStrong: '#281800',
      nextBg: '#2D3038',
      nextText: '#EFF0FA',
      nextAccent: '#F4B858',
      isDarkBackground: false,
    };
  }

  const rawPalette = mode === 'dark' ? config.dark : config.light;
  const bg = sanitizeHex(rawPalette.background, DEFAULT_COLOR_CONFIG[mode].background);
  const surface = sanitizeHex(rawPalette.surface, DEFAULT_COLOR_CONFIG[mode].surface);
  const isBgDark = isColorDark(bg);
  const isSurfaceDark = isColorDark(surface);
  const text = ensureReadableText(
    sanitizeHex(rawPalette.text, isBgDark ? '#F5F6FA' : '#191C23'),
    surface
  );
  const accent = sanitizeHex(rawPalette.accent, DEFAULT_COLOR_CONFIG[mode].accent);

  const surfaceSoft = isSurfaceDark
    ? mixHex(surface, '#FFFFFF', 0.055)
    : mixHex(surface, '#000000', 0.045);
  const surfaceAlt = isSurfaceDark
    ? mixHex(surface, '#FFFFFF', 0.1)
    : mixHex(surface, '#000000', 0.08);
  const border = mixHex(surface, text, isSurfaceDark ? 0.18 : 0.16);
  const divider = mixHex(surface, text, isSurfaceDark ? 0.12 : 0.12);
  const muted = mixHex(text, bg, 0.42);
  const accentGlow = isBgDark ? mixHex(accent, '#FFFFFF', 0.34) : accent;
  const onAccent = getBestContrastText(accent);

  const nextBg = isSurfaceDark
    ? mixHex('#F2ECE4', accent, 0.14)
    : mixHex('#1E2430', accent, 0.16);
  const nextText = getBestContrastText(nextBg);
  const nextAccent =
    getContrastRatio(accent, nextBg) >= 3.2
      ? accent
      : mixHex(accent, nextText, 0.48);

  return {
    bg,
    surface,
    surfaceSoft,
    surfaceAlt,
    border,
    divider,
    text,
    muted,
    accent,
    accentStrong: accent,
    accentGlow,
    onAccent,
    onAccentStrong: onAccent,
    nextBg,
    nextText,
    nextAccent,
    isDarkBackground: isBgDark,
  };
}

export function applyColorConfigToDocument(
  config: SalatColorConfig,
  mode: ColorThemeMode
): ResolvedThemeTokens {
  const tokens = resolveThemeTokens(config, mode);
  if (typeof document === 'undefined') return tokens;

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--salat-bg', tokens.bg);
  rootStyle.setProperty('--salat-surface', tokens.surface);
  rootStyle.setProperty('--salat-surface-soft', tokens.surfaceSoft);
  rootStyle.setProperty('--salat-surface-alt', tokens.surfaceAlt);
  rootStyle.setProperty('--salat-border', tokens.border);
  rootStyle.setProperty('--salat-divider', tokens.divider);
  rootStyle.setProperty('--salat-text', tokens.text);
  rootStyle.setProperty('--salat-muted', tokens.muted);
  rootStyle.setProperty('--salat-accent', tokens.accent);
  rootStyle.setProperty('--salat-accent-strong', tokens.accentStrong);
  rootStyle.setProperty('--salat-accent-glow', tokens.accentGlow);
  rootStyle.setProperty('--salat-on-accent', tokens.onAccent);
  rootStyle.setProperty('--salat-on-accent-strong', tokens.onAccentStrong);
  rootStyle.setProperty('--salat-next-bg', tokens.nextBg);
  rootStyle.setProperty('--salat-next-text', tokens.nextText);
  rootStyle.setProperty('--salat-next-accent', tokens.nextAccent);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', tokens.bg);
  }

  const nativeBridge = (
    window as {
      SalatNative?: {
        syncThemeColors?: (bgHex: string, isDark: boolean) => void;
      };
    }
  ).SalatNative;
  try {
    nativeBridge?.syncThemeColors?.(tokens.bg, tokens.isDarkBackground);
  } catch {
    // Ignore bridge error
  }

  return tokens;
}
