import { getCurrentNativeVersionInfo, getSavedGithubRepo } from './appUpdater';

export type BugReportCategory =
  | 'prayer_adhan'
  | 'quran'
  | 'adhkar_tasbih'
  | 'settings_widget'
  | 'website'
  | 'other';

export type BugReportStatus = 'open' | 'in_progress' | 'resolved';

export interface BugReportDiagnostics {
  appVersion: string;
  platform: string;
  cityName: string;
  theme: string;
  screen: string;
}

export interface BugReportRecord {
  id: string;
  category: BugReportCategory;
  description: string;
  contact: string;
  status: BugReportStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
  diagnostics: BugReportDiagnostics;
}

export const BUG_CATEGORY_OPTIONS: Array<{ id: BugReportCategory; labelAr: string }> = [
  { id: 'prayer_adhan', labelAr: 'المواقيت والأذان' },
  { id: 'quran', labelAr: 'المصحف والتلاوة' },
  { id: 'adhkar_tasbih', labelAr: 'الأذكار والمسبحة' },
  { id: 'settings_widget', labelAr: 'الإعدادات والويدجت' },
  { id: 'website', labelAr: 'الموقع الإلكتروني' },
  { id: 'other', labelAr: 'مشكلة أخرى' },
];

export function getBugCategoryLabelAr(category: string): string {
  return BUG_CATEGORY_OPTIONS.find((c) => c.id === category)?.labelAr ?? 'مشكلة أخرى';
}

export interface SubmitBugReportInput {
  category: BugReportCategory;
  description: string;
  contact?: string;
  includeDiagnostics: boolean;
  cityNameAr: string;
  theme: 'dark' | 'light';
  screen: string;
}

export interface SubmitBugReportResult {
  ok: boolean;
  reportId?: string;
  offlineFallback?: boolean;
  githubIssueUrl?: string;
  clipboardText?: string;
  error?: string;
}

const STORAGE_MY_REPORTS_KEY = 'prayer_app_my_bug_reports_v1';

interface LocalSavedReportSummary {
  id: string;
  category: BugReportCategory;
  description: string;
  createdAt: string;
  synced: boolean;
}

function saveLocalReportSummary(item: LocalSavedReportSummary): void {
  try {
    const raw = localStorage.getItem(STORAGE_MY_REPORTS_KEY);
    const prev = raw ? (JSON.parse(raw) as LocalSavedReportSummary[]) : [];
    const list = Array.isArray(prev) ? [item, ...prev].slice(0, 15) : [item];
    localStorage.setItem(STORAGE_MY_REPORTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota error
  }
}

export function collectBugDiagnostics(
  cityNameAr: string,
  theme: 'dark' | 'light',
  screen: string
): BugReportDiagnostics {
  const nativeInfo = getCurrentNativeVersionInfo();
  const isAndroidNative =
    typeof window !== 'undefined' && Boolean((window as { SalatNative?: unknown }).SalatNative);

  return {
    appVersion: nativeInfo
      ? `Android v${nativeInfo.versionName} (${nativeInfo.versionCode})`
      : 'Web/PWA',
    platform: isAndroidNative ? 'Android App' : typeof navigator !== 'undefined' ? navigator.platform || 'Web' : 'Web',
    cityName: cityNameAr,
    theme: theme === 'dark' ? 'داكن' : 'نهاري',
    screen,
  };
}

function resolveBugReportEndpoint(): string | null {
  const configuredBase = (
    (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
  )
    .trim()
    .replace(/\/+$/, '');

  if (configuredBase && /^https?:\/\//i.test(configuredBase)) {
    return `${configuredBase}/api/v1/bug-reports`;
  }

  if (typeof window === 'undefined') return '/api/v1/bug-reports';

  const host = window.location.hostname;
  const proto = window.location.protocol;
  // Local Android WebView asset origin has no Express backend unless VITE_API_BASE_URL is configured
  if (proto === 'file:' || host === 'appassets.androidplatform.net') {
    return null;
  }

  return '/api/v1/bug-reports';
}

export function formatBugReportClipboardText(
  category: BugReportCategory,
  description: string,
  contact: string,
  diagnostics: BugReportDiagnostics | null
): string {
  const lines = [
    `بلاغ خطأ — تطبيق صلاتك`,
    `القسم: ${getBugCategoryLabelAr(category)}`,
    ``,
    `الوصف:`,
    description.trim(),
  ];
  if (contact.trim()) {
    lines.push(``, `التواصل: ${contact.trim()}`);
  }
  if (diagnostics) {
    lines.push(
      ``,
      `البيانات الفنية: ${diagnostics.appVersion} | ${diagnostics.platform} | ${diagnostics.cityName} | ${diagnostics.screen}`
    );
  }
  return lines.join('\n');
}

export function buildGithubBugReportUrl(
  category: BugReportCategory,
  description: string,
  diagnostics: BugReportDiagnostics | null
): string {
  const repo = getSavedGithubRepo() || 'aura-parfums/salat-releases';
  const catLabel = getBugCategoryLabelAr(category);
  const title = `[بلاغ مستخدم] ${catLabel}`;
  const diagBlock = diagnostics
    ? `\n\n---\n- الإصدار: ${diagnostics.appVersion}\n- المنصة: ${diagnostics.platform}\n- المدينة: ${diagnostics.cityName}\n- الشاشة: ${diagnostics.screen}`
    : '';
  const body = `### وصف المشكلة\n${description.trim()}${diagBlock}`;
  return `https://github.com/${repo}/issues/new?title=${encodeURIComponent(
    title
  )}&body=${encodeURIComponent(body)}`;
}

export async function submitBugReport(
  input: SubmitBugReportInput
): Promise<SubmitBugReportResult> {
  const description = input.description.trim();
  const contact = (input.contact ?? '').trim();
  const diagnostics = input.includeDiagnostics
    ? collectBugDiagnostics(input.cityNameAr, input.theme, input.screen)
    : null;

  const clipboardText = formatBugReportClipboardText(
    input.category,
    description,
    contact,
    diagnostics
  );
  const githubIssueUrl = buildGithubBugReportUrl(input.category, description, diagnostics);

  if (description.length < 10) {
    return {
      ok: false,
      offlineFallback: false,
      error: 'يرجى كتابة وصف واضح للمشكلة (10 أحرف على الأقل).',
    };
  }

  const endpoint = resolveBugReportEndpoint();
  if (!endpoint) {
    saveLocalReportSummary({
      id: `LOCAL-${Date.now().toString(36).toUpperCase()}`,
      category: input.category,
      description,
      createdAt: new Date().toISOString(),
      synced: false,
    });
    return {
      ok: false,
      offlineFallback: true,
      githubIssueUrl,
      clipboardText,
      error: 'يمكنك إرسال البلاغ مباشرة عبر GitHub أو نسخ تفاصيله أدناه.',
    };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), 7000) : null;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        category: input.category,
        description,
        contact,
        diagnostics: diagnostics ?? {
          appVersion: 'masked',
          platform: 'masked',
          cityName: '',
          theme: '',
          screen: input.screen,
        },
      }),
      signal: controller?.signal,
    });

    const raw = (await res.text()).replace(/^\uFEFF/, '').trim();
    const parsed = raw.startsWith('{')
      ? (JSON.parse(raw) as { ok?: boolean; reportId?: string; error?: string })
      : null;

    if (res.ok && parsed?.ok && parsed.reportId) {
      saveLocalReportSummary({
        id: parsed.reportId,
        category: input.category,
        description,
        createdAt: new Date().toISOString(),
        synced: true,
      });
      return {
        ok: true,
        reportId: parsed.reportId,
        githubIssueUrl,
        clipboardText,
      };
    }

    if (res.status === 400 || res.status === 429) {
      return {
        ok: false,
        offlineFallback: false,
        error: parsed?.error || 'تعذّر إرسال البلاغ، تحقق من البيانات المدخلة.',
      };
    }

    throw new Error('Server unavailable');
  } catch {
    saveLocalReportSummary({
      id: `LOCAL-${Date.now().toString(36).toUpperCase()}`,
      category: input.category,
      description,
      createdAt: new Date().toISOString(),
      synced: false,
    });
    return {
      ok: false,
      offlineFallback: true,
      githubIssueUrl,
      clipboardText,
      error: 'تعذّر الاتصال بالخادم حالياً. تم حفظ نص البلاغ محلياً ويمكنك إرساله عبر GitHub أو نسخه.',
    };
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}
