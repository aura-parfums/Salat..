import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  Film,
  GitBranch,
  Lock,
  LogOut,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Instagram,
  Trash2,
  Wrench,
} from 'lucide-react';

const PromoVideoStudio = lazy(() =>
  import('./PromoVideoStudio').then((m) => ({ default: m.PromoVideoStudio }))
);
import { getSavedGithubRepo, normalizeGithubRepo, saveGithubRepoLocal } from '../utils/appUpdater';
import { authenticateAdminSession } from '../utils/adminAuth';
import {
  BugReportRecord,
  BugReportStatus,
  getBugCategoryLabelAr,
} from '../utils/bugReports';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import appEmblemImg from '../assets/images/salat_app_icon_v2_1797088717521.jpg';

const SUPABASE_API_ENDPOINT = 'https://favwbudzhsblilrujtcw.supabase.co/functions/v1/salat-api';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vfGYCB7UIndhht__iKYMRg_vw7wbLyH';
const adminApiUrl = (path: string): string =>
  `${SUPABASE_API_ENDPOINT}?path=${encodeURIComponent(path)}`;
const adminApiFetch = (path: string, init: RequestInit = {}): Promise<Response> =>
  fetch(adminApiUrl(path), {
    ...init,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      ...((init.headers || {}) as Record<string, string>),
    },
  });

interface AdminPortalProps {
  authToken: string | null;
  onAuthTokenChange: (token: string | null) => void;
  onBackToWebsite: () => void;
  onOpenLabModal: () => void;
  onPreviewSplash: () => void;
  onPreviewOnboarding: () => void;
  onEnterMobilePreview: () => void;
}

interface ReleaseMeta {
  available: boolean;
  version: string;
  versionCode?: number;
  sizeLabel?: string;
  downloadUrl?: string | null;
  directGithubUrl?: string | null;
  updatedAt?: string;
  githubRepo?: string;
}

interface HealthCheckItem {
  label: string;
  ok: boolean;
  status: number;
  ms: number;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  authToken,
  onAuthTokenChange,
  onBackToWebsite,
  onOpenLabModal,
  onPreviewSplash,
  onPreviewOnboarding,
  onEnterMobilePreview,
}) => {
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Admin dashboard state
  const [githubRepo, setGithubRepo] = useState<string>(() => getSavedGithubRepo());
  const [releaseMeta, setReleaseMeta] = useState<ReleaseMeta | null>(null);
  const [repoSaving, setRepoSaving] = useState(false);
  const [repoMsg, setRepoMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [announcementText, setAnnouncementText] = useState('');
  const [customApkUrl, setCustomApkUrl] = useState('');
  const [configSaving, setConfigSaving] = useState(false);
  const [configMsg, setConfigMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [healthChecks, setHealthChecks] = useState<HealthCheckItem[] | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [envStatus, setEnvStatus] = useState<{
    hasAdminPasscodeEnv: boolean;
    hasGithubRepoEnv: boolean;
    hasGithubTokenEnv: boolean;
  } | null>(null);

  const [adminTab, setAdminTab] = useState<'analytics' | 'config' | 'reports' | 'promo'>('analytics');
  const [activeUsers24h, setActiveUsers24h] = useState<number | null>(null);
  const [activeUsersLoading, setActiveUsersLoading] = useState(false);
  const [activeUsersError, setActiveUsersError] = useState<string | null>(null);
  const [bugReports, setBugReports] = useState<BugReportRecord[]>([]);
  const [bugCounts, setBugCounts] = useState<{
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
  }>({ total: 0, open: 0, inProgress: 0, resolved: 0 });
  const [bugFilter, setBugFilter] = useState<'all' | BugReportStatus>('all');
  const [bugReportsLoading, setBugReportsLoading] = useState(false);
  const [bugActionId, setBugActionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const fetchBugReports = useCallback(
    async (token: string) => {
      setBugReportsLoading(true);
      try {
        const res = await adminApiFetch('/api/v1/admin/bug-reports', {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.status === 401) {
          onAuthTokenChange(null);
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          reports?: BugReportRecord[];
          counts?: {
            total: number;
            open: number;
            inProgress: number;
            resolved: number;
          };
        };
        const list = Array.isArray(data.reports) ? data.reports : [];
        setBugReports(list);
        if (data.counts) {
          setBugCounts(data.counts);
        } else {
          setBugCounts({
            total: list.length,
            open: list.filter((r) => r.status === 'open').length,
            inProgress: list.filter((r) => r.status === 'in_progress').length,
            resolved: list.filter((r) => r.status === 'resolved').length,
          });
        }
        setNoteDrafts((prev) => {
          const next = { ...prev };
          for (const r of list) {
            if (next[r.id] === undefined) {
              next[r.id] = r.adminNote || '';
            }
          }
          return next;
        });
      } catch {
        // Ignore transient network error
      } finally {
        setBugReportsLoading(false);
      }
    },
    [onAuthTokenChange]
  );

  const fetchActiveUsers = useCallback(
    async (token: string) => {
      setActiveUsersLoading(true);
      setActiveUsersError(null);
      try {
        const res = await adminApiFetch('/api/v1/admin/analytics/active-users', {
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        });
        const data = (await res.json().catch(() => ({}))) as {
          activeUsers24h?: number;
          error?: string;
        };
        if (res.status === 401) {
          onAuthTokenChange(null);
          setActiveUsers24h(null);
          return;
        }
        if (!res.ok) {
          setActiveUsers24h(null);
          setActiveUsersError(data.error || 'تعذر تحميل إحصائية المستخدمين');
          return;
        }
        setActiveUsers24h(typeof data.activeUsers24h === 'number' ? data.activeUsers24h : null);
      } catch {
        setActiveUsers24h(null);
        setActiveUsersError('تعذر الاتصال بخدمة الإحصائيات');
      } finally {
        setActiveUsersLoading(false);
      }
    },
    [onAuthTokenChange]
  );

  const fetchOverview = useCallback(
    async (token: string) => {
      try {
        const res = await adminApiFetch('/api/v1/admin/overview', {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.status === 401) {
          onAuthTokenChange(null);
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          githubRepo?: string;
          siteConfig?: { announcementText?: string; customApkUrl?: string };
          releaseMeta?: ReleaseMeta | null;
          envStatus?: {
            hasAdminPasscodeEnv: boolean;
            hasGithubRepoEnv: boolean;
            hasGithubTokenEnv: boolean;
          };
        };
        setGithubRepo(data.githubRepo || '');
        setAnnouncementText(data.siteConfig?.announcementText || '');
        setCustomApkUrl(data.siteConfig?.customApkUrl || '');
        setReleaseMeta(data.releaseMeta ?? null);
        setEnvStatus(data.envStatus ?? null);
      } catch {
        // Ignore network error when inspecting locally
      }
    },
    [onAuthTokenChange]
  );

  useEffect(() => {
    if (authToken) {
      void fetchOverview(authToken);
      void fetchBugReports(authToken);
      void fetchActiveUsers(authToken);
    }
  }, [authToken, fetchOverview, fetchBugReports, fetchActiveUsers]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passcode.trim()) {
      setAuthError('يرجى إدخال كلمة المرور');
      return;
    }
    setAuthBusy(true);
    try {
      const result = await authenticateAdminSession(passcode);
      if (!result.ok || !result.token) {
        setAuthError(result.error || 'كلمة المرور غير صحيحة');
        return;
      }
      onAuthTokenChange(result.token);
      setPasscode('');
      triggerHaptic('success');
      uiSounds.playSoftTap();
      await Promise.all([fetchOverview(result.token), fetchBugReports(result.token), fetchActiveUsers(result.token)]);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      try {
        await adminApiFetch('/api/v1/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore
      }
    }
    onAuthTokenChange(null);
    setHealthChecks(null);
    setBugReports([]);
    setActiveUsers24h(null);
    setActiveUsersError(null);
  };

  const handleSaveGithubRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    const trimmed = githubRepo.trim();
    const normalized = trimmed ? normalizeGithubRepo(trimmed) : '';
    if (trimmed && !normalized) {
      setRepoMsg({ kind: 'err', text: 'صيغة المستودع غير صحيحة، مثال: aura-parfums/salat-releases' });
      return;
    }

    setRepoSaving(true);
    setRepoMsg(null);
    try {
      const res = await adminApiFetch('/api/v1/apk-source', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ githubRepo: normalized }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        githubRepo?: string;
        releaseMeta?: ReleaseMeta | null;
        error?: string;
      };
      if (!res.ok) {
        setRepoMsg({ kind: 'err', text: data.error || 'تعذر حفظ المستودع' });
        return;
      }
      saveGithubRepoLocal(data.githubRepo || '');
      setGithubRepo(data.githubRepo || '');
      setReleaseMeta(data.releaseMeta ?? null);
      setRepoMsg({
        kind: 'ok',
        text: data.releaseMeta?.available
          ? `تم الربط بنجاح — أحدث إصدار منشور: ${data.releaseMeta.version} (${data.releaseMeta.sizeLabel || 'APK'})`
          : data.githubRepo
          ? `تم ربط المستودع (${data.githubRepo})، وبمجرد نشر أول إصدار APK سيظهر في الموقع تلقائياً.`
          : 'تم إلغاء الربط اليدوي بنجاح',
      });
      triggerHaptic('success');
    } catch {
      setRepoMsg({ kind: 'err', text: 'حدث خطأ أثناء الاتصال بالخادم' });
    } finally {
      setRepoSaving(false);
    }
  };

  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setConfigSaving(true);
    setConfigMsg(null);
    try {
      const res = await adminApiFetch('/api/v1/admin/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          announcementText: announcementText.trim(),
          customApkUrl: customApkUrl.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        siteConfig?: { announcementText: string; customApkUrl: string };
        error?: string;
      };
      if (!res.ok) {
        setConfigMsg({ kind: 'err', text: data.error || 'تعذر حفظ الإعدادات' });
        return;
      }
      if (data.siteConfig) {
        setAnnouncementText(data.siteConfig.announcementText);
        setCustomApkUrl(data.siteConfig.customApkUrl);
      }
      setConfigMsg({ kind: 'ok', text: 'تم حفظ إعدادات الموقع والروابط بنجاح ✓' });
      triggerHaptic('success');
    } catch {
      setConfigMsg({ kind: 'err', text: 'حدث خطأ أثناء الحفظ' });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleRunHealthCheck = async () => {
    if (!authToken) return;
    setHealthLoading(true);
    try {
      const res = await adminApiFetch('/api/v1/admin/health-check', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { checks?: HealthCheckItem[] };
        setHealthChecks(data.checks ?? []);
      }
    } finally {
      setHealthLoading(false);
    }
  };

  const handleUpdateBugReport = async (
    reportId: string,
    payload: { status?: BugReportStatus; adminNote?: string }
  ) => {
    if (!authToken) return;
    setBugActionId(reportId);
    try {
      const res = await adminApiFetch(`/api/v1/admin/bug-reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onAuthTokenChange(null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { report?: BugReportRecord };
      if (data.report) {
        setBugReports((prev) => {
          const next = prev.map((r) => (r.id === reportId ? data.report! : r));
          setBugCounts({
            total: next.length,
            open: next.filter((r) => r.status === 'open').length,
            inProgress: next.filter((r) => r.status === 'in_progress').length,
            resolved: next.filter((r) => r.status === 'resolved').length,
          });
          return next;
        });
        triggerHaptic('success');
        uiSounds.playSoftTap();
      }
    } finally {
      setBugActionId(null);
    }
  };

  const handleDeleteBugReport = async (reportId: string) => {
    if (!authToken) return;
    setBugActionId(reportId);
    try {
      const res = await adminApiFetch(`/api/v1/admin/bug-reports/${encodeURIComponent(reportId)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (res.status === 401) {
        onAuthTokenChange(null);
        return;
      }
      if (!res.ok) return;
      setConfirmDeleteId(null);
      setBugReports((prev) => {
        const next = prev.filter((r) => r.id !== reportId);
        setBugCounts({
          total: next.length,
          open: next.filter((r) => r.status === 'open').length,
          inProgress: next.filter((r) => r.status === 'in_progress').length,
          resolved: next.filter((r) => r.status === 'resolved').length,
        });
        return next;
      });
      triggerHaptic('tap');
    } finally {
      setBugActionId(null);
    }
  };

  const filteredBugReports =
    bugFilter === 'all'
      ? bugReports
      : bugReports.filter((r) => r.status === bugFilter);

  const getStatusLabelAr = (status: BugReportStatus): string => {
    if (status === 'in_progress') return 'قيد المراجعة';
    if (status === 'resolved') return 'تم الحل';
    return 'جديد';
  };

  const formatReportDate = (iso: string): string => {
    try {
      return new Intl.DateTimeFormat('ar-MA', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 16);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F9F9FF] dark:bg-[#10131A] text-[#191C23] dark:text-[#F5F6FA] flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F2F3FD] dark:bg-[#141821]">
        <div className="max-w-5xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={appEmblemImg}
              alt="صلاتك"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-[#F4B858]/35 shrink-0"
            />
            <span className="font-display text-base sm:text-lg font-bold whitespace-nowrap truncate">
              بوابة الإدارة الخاصة · صلاتك
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {authToken && (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] px-3 py-2 min-h-[40px] text-xs font-semibold text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>خروج</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3.5 py-2 min-h-[40px] text-xs font-bold shrink-0"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
              <span>العودة</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-6 py-8 sm:py-12">
        {!authToken ? (
          <div className="max-w-md mx-auto rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 sm:p-8 flex flex-col gap-5">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#F4B858]/15 border border-[#F4B858]/35 text-[#805600] dark:text-[#F4B858] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="font-display text-xl font-bold">دخول المالك فقط</h1>
                <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                  هذه اللوحة خاصة بصاحب التطبيق ومحمية بكلمة المرور
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleAuthSubmit(e)} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[#504537] dark:text-[#CBD0DC]">
                  كلمة المرور
                </label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="••••••••"
                  autoFocus
                  autoComplete="current-password"
                  className="w-full rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[46px] text-sm focus:outline-none focus:border-[#F4B858]"
                />
              </div>

              {authError && <p className="text-xs font-medium text-rose-500">{authError}</p>}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-2xl bg-[#F4B858] text-[#281800] py-3 min-h-[48px] text-sm font-bold disabled:opacity-60"
              >
                {authBusy ? 'جارٍ التحقق...' : 'دخول لبوابة الإدارة'}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Admin Workspace Tab Switcher */}
            <div
              role="tablist"
              aria-label="أقسام بوابة الإدارة"
              className="inline-flex flex-wrap items-center gap-1.5 self-start rounded-2xl bg-[#ECEDF8] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'analytics'}
                onClick={() => {
                  setAdminTab('analytics');
                  if (authToken) void fetchActiveUsers(authToken);
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 min-h-[40px] text-xs font-bold transition-colors ${
                  adminTab === 'analytics'
                    ? 'bg-[#F4B858] text-[#281800]'
                    : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                }`}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إحصائيات الاستخدام</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'config'}
                onClick={() => setAdminTab('config')}
                className={`rounded-xl px-4 py-2 min-h-[40px] text-xs font-bold transition-colors ${
                  adminTab === 'config'
                    ? 'bg-[#F4B858] text-[#281800]'
                    : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                }`}
              >
                الإعدادات والإصدارات
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'reports'}
                onClick={() => {
                  setAdminTab('reports');
                  if (authToken) void fetchBugReports(authToken);
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 min-h-[40px] text-xs font-bold transition-colors tabular-nums ${
                  adminTab === 'reports'
                    ? 'bg-[#F4B858] text-[#281800]'
                    : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  بلاغات الأخطاء{bugCounts.open > 0 ? ` (${bugCounts.open})` : ''}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'promo'}
                onClick={() => setAdminTab('promo')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 min-h-[40px] text-xs font-bold transition-colors ${
                  adminTab === 'promo'
                    ? 'bg-[#F4B858] text-[#281800]'
                    : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                }`}
              >
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                <span>فيديوهات الإعلان</span>
              </button>
            </div>

            {adminTab === 'analytics' ? (
              <section className="flex flex-col gap-5">
                <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 sm:p-7 flex flex-col gap-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold flex items-center gap-2">
                        <Activity className="w-5 h-5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                        <span>المستخدمون النشطون يومياً</span>
                      </h2>
                      <p className="mt-1 text-xs text-[#504537] dark:text-[#A9ABB4]">عدد تثبيتات التطبيق الفريدة التي استخدمت صلاتك خلال آخر 24 ساعة.</p>
                    </div>
                    <button
                      type="button"
                      disabled={activeUsersLoading || !authToken}
                      onClick={() => authToken && void fetchActiveUsers(authToken)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] px-3 py-2 min-h-[40px] text-xs font-semibold disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${activeUsersLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                      <span>تحديث</span>
                    </button>
                  </div>
                  <div className="rounded-2xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 sm:p-8 text-center">
                    {activeUsersLoading && activeUsers24h === null ? (
                      <p className="text-sm text-[#504537] dark:text-[#A9ABB4]">جارٍ تحميل الإحصائية…</p>
                    ) : activeUsers24h !== null ? (
                      <>
                        <p className="font-display text-5xl sm:text-6xl font-bold tabular-nums text-[#805600] dark:text-[#F4B858]">{activeUsers24h.toLocaleString('en-US')}</p>
                        <p className="mt-2 text-xs font-semibold text-[#504537] dark:text-[#A9ABB4]">مستخدم نشط خلال آخر 24 ساعة</p>
                      </>
                    ) : (
                      <p className="text-sm font-semibold text-rose-500">{activeUsersError || 'لا تتوفر بيانات الإحصائيات حالياً'}</p>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#504537] dark:text-[#A9ABB4]">يُحتسب كل تثبيت مرة واحدة باستخدام معرّف عشوائي مجهول، دون جمع الاسم أو رقم الهاتف أو الموقع.</p>
                </div>
                <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-bold">تواصل صلاتك</h2>
                    <p className="mt-1 text-xs text-[#504537] dark:text-[#A9ABB4]">راسل حسابنا الرسمي على Instagram.</p>
                    <p className="mt-1 text-xs font-bold text-[#805600] dark:text-[#F4B858]" dir="ltr">@saalaatk</p>
                  </div>
                  <a
                    href="https://ig.me/m/saalaatk"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4B858] text-[#281800] px-4 py-3 min-h-[44px] text-xs font-bold"
                  >
                    <Instagram className="w-4 h-4" aria-hidden="true" />
                    <span>فتح محادثة Instagram</span>
                  </a>
                </div>
              </section>
            ) : adminTab === 'promo' ? (
              <Suspense
                fallback={
                  <div className="py-16 text-center text-xs font-semibold text-[#504537] dark:text-[#A9ABB4]">
                    جارٍ تجهيز استوديو الفيديو…
                  </div>
                }
              >
                <PromoVideoStudio embedded />
              </Suspense>
            ) : adminTab === 'reports' ? (
              <section className="flex flex-col gap-5">
                <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 sm:p-6 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold">بلاغات المستخدمين</h2>
                      <p className="mt-0.5 text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                        الإجمالي {bugCounts.total} · جديد {bugCounts.open} · قيد المراجعة {bugCounts.inProgress} · تم الحل {bugCounts.resolved}
                      </p>
                    </div>
                    {authToken && (
                      <button
                        type="button"
                        disabled={bugReportsLoading}
                        onClick={() => void fetchBugReports(authToken)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2 min-h-[40px] text-xs font-semibold text-[#191C23] dark:text-[#F5F6FA] hover:border-[#F4B858] disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${bugReportsLoading ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>تحديث البلاغات</span>
                      </button>
                    )}
                  </div>

                  {/* Segmented Status Filters */}
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] p-1 self-start">
                    {(
                      [
                        { id: 'all', label: `الكل (${bugCounts.total})` },
                        { id: 'open', label: `جديد (${bugCounts.open})` },
                        { id: 'in_progress', label: `قيد المراجعة (${bugCounts.inProgress})` },
                        { id: 'resolved', label: `تم الحل (${bugCounts.resolved})` },
                      ] as Array<{ id: 'all' | BugReportStatus; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBugFilter(opt.id)}
                        className={`rounded-lg px-3 py-1.5 min-h-[36px] text-xs font-bold transition-colors tabular-nums ${
                          bugFilter === opt.id
                            ? 'bg-[#F4B858] text-[#281800]'
                            : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {bugReportsLoading && bugReports.length === 0 ? (
                  <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-10 text-center text-xs text-[#504537] dark:text-[#A9ABB4]">
                    جارٍ تحميل البلاغات...
                  </div>
                ) : filteredBugReports.length === 0 ? (
                  <div className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-10 flex flex-col items-center justify-center gap-2 text-center">
                    <AlertCircle className="w-7 h-7 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                    <h3 className="font-display text-sm font-bold">لا توجد بلاغات في هذا القسم حالياً</h3>
                    <p className="text-xs text-[#504537] dark:text-[#A9ABB4] max-w-sm">
                      عندما يرسل أحد المستخدمين بلاغاً من التطبيق أو الموقع سيظهر هنا مع كافة التفاصيل التقنية.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {filteredBugReports.map((report) => {
                      const isBusy = bugActionId === report.id;
                      const noteValue = noteDrafts[report.id] ?? report.adminNote ?? '';
                      const noteDirty = noteValue.trim() !== (report.adminNote || '').trim();
                      const statusColor =
                        report.status === 'resolved'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : report.status === 'in_progress'
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-[#805600] dark:text-[#F4B858]';

                      return (
                        <article
                          key={report.id}
                          className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-5 flex flex-col gap-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                              <span dir="ltr" className="font-mono font-bold text-[#191C23] dark:text-[#F5F6FA]">
                                #{report.id}
                              </span>
                              <span className="text-[#A9ABB4]">·</span>
                              <span className={`font-bold ${statusColor}`}>
                                {getStatusLabelAr(report.status)}
                              </span>
                              <span className="text-[#A9ABB4]">·</span>
                              <span className="font-semibold text-[#504537] dark:text-[#CBD0DC]">
                                {getBugCategoryLabelAr(report.category)}
                              </span>
                              <span className="text-[#A9ABB4]">·</span>
                              <span className="text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                                {formatReportDate(report.createdAt)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  { id: 'open', label: 'جديد' },
                                  { id: 'in_progress', label: 'قيد المراجعة' },
                                  { id: 'resolved', label: 'تم الحل' },
                                ] as Array<{ id: BugReportStatus; label: string }>
                              ).map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  disabled={isBusy || report.status === st.id}
                                  onClick={() =>
                                    void handleUpdateBugReport(report.id, { status: st.id })
                                  }
                                  className={`rounded-lg px-2.5 py-1.5 min-h-[36px] text-[11px] font-bold border transition-colors ${
                                    report.status === st.id
                                      ? 'bg-[#F4B858] text-[#281800] border-[#F4B858]'
                                      : 'bg-[#F9F9FF] dark:bg-[#10131A] border-[#D4C4B1] dark:border-[#2A2E37] text-[#504537] dark:text-[#CBD0DC] hover:border-[#F4B858]'
                                  } disabled:opacity-80`}
                                >
                                  {st.label}
                                </button>
                              ))}

                              {confirmDeleteId === report.id ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteBugReport(report.id)}
                                  className="rounded-lg bg-rose-600 text-white px-2.5 py-1.5 min-h-[36px] text-[11px] font-bold"
                                >
                                  تأكيد الحذف
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={`حذف البلاغ ${report.id}`}
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(report.id)}
                                  className="inline-flex items-center justify-center rounded-lg border border-[#D4C4B1] dark:border-[#2A2E37] bg-[#F9F9FF] dark:bg-[#10131A] w-9 h-9 text-[#504537] dark:text-[#A9ABB4] hover:text-rose-500 hover:border-rose-400"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-sm text-[#191C23] dark:text-[#F5F6FA] leading-relaxed whitespace-pre-wrap break-words">
                            {report.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                            {report.contact && (
                              <>
                                <span className="font-semibold text-[#191C23] dark:text-[#CBD0DC]">
                                  التواصل: {report.contact}
                                </span>
                                <span>·</span>
                              </>
                            )}
                            <span>
                              البيئة: {report.diagnostics?.appVersion || 'web'} · {report.diagnostics?.platform || 'web'}
                            </span>
                            {report.diagnostics?.cityName && (
                              <>
                                <span>·</span>
                                <span>المدينة: {report.diagnostics.cityName}</span>
                              </>
                            )}
                            {report.diagnostics?.screen && (
                              <>
                                <span>·</span>
                                <span>الشاشة: {report.diagnostics.screen}</span>
                              </>
                            )}
                          </div>

                          <div className="pt-2 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="text"
                              maxLength={400}
                              value={noteValue}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({
                                  ...prev,
                                  [report.id]: e.target.value,
                                }))
                              }
                              placeholder="أضف ملاحظة داخلية للمتابعة (اختياري)..."
                              aria-label={`ملاحظة المشرف للبلاغ ${report.id}`}
                              className="flex-1 rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-3 py-2 min-h-[40px] text-xs focus:outline-none focus:border-[#F4B858]"
                            />
                            <button
                              type="button"
                              disabled={isBusy || !noteDirty}
                              onClick={() =>
                                void handleUpdateBugReport(report.id, {
                                  adminNote: noteValue.trim(),
                                })
                              }
                              className="rounded-xl bg-[#F4B858] text-[#281800] px-4 py-2 min-h-[40px] text-xs font-bold shrink-0 disabled:opacity-45"
                            >
                              حفظ الملاحظة
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Column 1: GitHub Auto-Sync & Direct Link Config */}
                <div className="lg:col-span-7 flex flex-col gap-6">
                  {/* 1. GitHub Auto-Release Linking */}
                  <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-bold flex items-center gap-2">
                        <GitBranch className="w-5 h-5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                        <span>الربط التلقائي مع GitHub</span>
                      </h2>
                      {authToken && (
                        <button
                          type="button"
                          onClick={() => void fetchOverview(authToken)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#504537] dark:text-[#A9ABB4] hover:text-[#F4B858]"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تحديث</span>
                        </button>
                      )}
                    </div>

                    <p className="text-xs text-[#504537] dark:text-[#A9ABB4] leading-relaxed">
                      أدخل اسم المستودع العام المخصص للإصدارات (مثال:{' '}
                      <span dir="ltr" className="font-mono">
                        aura-parfums/salat-releases
                      </span>
                      ). بمجرد اكتمال البناء على GitHub يظهر زر التحميل في الموقع والتحديث داخل التطبيق تلقائياً.
                    </p>

                    <form onSubmit={(e) => void handleSaveGithubRepo(e)} className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        dir="ltr"
                        value={githubRepo}
                        onChange={(e) => setGithubRepo(e.target.value)}
                        placeholder="aura-parfums/salat-releases"
                        aria-label="اسم أو رابط مستودع الإصدارات على GitHub"
                        className="flex-1 rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[46px] text-xs focus:outline-none focus:border-[#F4B858]"
                      />
                      <button
                        type="submit"
                        disabled={repoSaving}
                        className="rounded-xl bg-[#F4B858] text-[#281800] px-5 py-2.5 min-h-[46px] text-xs font-bold shrink-0 disabled:opacity-60"
                      >
                        {repoSaving ? 'جارٍ الربط...' : 'حفظ والربط'}
                      </button>
                    </form>

                    {repoMsg && (
                      <p
                        className={`text-xs font-medium ${
                          repoMsg.kind === 'err' ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {repoMsg.text}
                      </p>
                    )}

                    {releaseMeta?.available && (
                      <div className="rounded-2xl bg-[#ECEDF8] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-col gap-0.5 text-xs">
                          <span className="font-bold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>الإصدار المتاح: v{releaseMeta.version}</span>
                          </span>
                          <span className="text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                            {releaseMeta.sizeLabel || 'APK'} · رقم البناء {releaseMeta.versionCode || 1}
                          </span>
                        </div>
                        {releaseMeta.downloadUrl && (
                          <a
                            href={releaseMeta.downloadUrl}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3.5 py-2 min-h-[40px] text-xs font-bold"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تجربة التنزيل</span>
                          </a>
                        )}
                      </div>
                    )}
                  </section>

                  {/* 2. Website Announcement & Custom APK Fallback */}
                  <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 flex flex-col gap-4">
                    <h2 className="font-display text-lg font-bold flex items-center gap-2">
                      <Megaphone className="w-5 h-5 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                      <span>إعدادات الموقع والتحميل</span>
                    </h2>

                    <form onSubmit={(e) => void handleSaveSiteConfig(e)} className="flex flex-col gap-3.5">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-[#504537] dark:text-[#CBD0DC]">
                          شريط تنبيه أعلى الموقع (اتركه فارغاً لإخفائه)
                        </label>
                        <input
                          type="text"
                          maxLength={240}
                          value={announcementText}
                          onChange={(e) => setAnnouncementText(e.target.value)}
                          placeholder="مثال: يتوفر الآن تحديث جديد يدعم ويدجت المسبحة للشاشة الرئيسية"
                          className="w-full rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[44px] text-xs focus:outline-none focus:border-[#F4B858]"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-[#504537] dark:text-[#CBD0DC]">
                          رابط APK مخصص بديل (اختياري)
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          value={customApkUrl}
                          onChange={(e) => setCustomApkUrl(e.target.value)}
                          placeholder="https://github.com/.../Salat-latest.apk"
                          className="w-full rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[44px] text-xs focus:outline-none focus:border-[#F4B858]"
                        />
                      </div>

                      {configMsg && (
                        <p
                          className={`text-xs font-medium ${
                            configMsg.kind === 'err' ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {configMsg.text}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={configSaving}
                        className="self-start rounded-xl bg-[#F4B858] text-[#281800] px-5 py-2.5 min-h-[44px] text-xs font-bold disabled:opacity-60"
                      >
                        {configSaving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}
                      </button>
                    </form>
                  </section>
                </div>

                {/* Column 2: Health Checks, Environment Security & Preview Lab */}
                <div className="lg:col-span-5 flex flex-col gap-6">
                  {/* 3. Live API Health */}
                  <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-base font-bold flex items-center gap-2">
                        <Activity className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                        <span>حالة الخدمات المباشرة</span>
                      </h2>
                      <button
                        type="button"
                        disabled={healthLoading}
                        onClick={() => void handleRunHealthCheck()}
                        className="rounded-xl border border-[#D4C4B1] dark:border-[#2A2E37] px-3 py-1.5 min-h-[38px] text-xs font-bold hover:border-[#F4B858]"
                      >
                        {healthLoading ? 'جارٍ الفحص...' : 'فحص الآن'}
                      </button>
                    </div>

                    {healthChecks ? (
                      <div className="divide-y divide-[#D4C4B1]/50 dark:divide-[#2A2E37]">
                        {healthChecks.map((chk) => (
                          <div key={chk.label} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium">{chk.label}</span>
                            <span
                              className={`font-bold tabular-nums ${
                                chk.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                              }`}
                            >
                              {chk.ok ? `متصل (${chk.ms}ms)` : 'غير متاح'}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                        اضغط «فحص الآن» للتأكد من سرعة اتصال المواقيت والمصحف و GitHub.
                      </p>
                    )}

                    {envStatus && (
                      <div className="pt-3 border-t border-[#D4C4B1]/50 dark:border-[#2A2E37] text-[11px] text-[#504537] dark:text-[#A9ABB4] flex flex-col gap-1">
                        <span className="flex items-center gap-1.5 font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                          <span>حماية الجلسة والبيئة</span>
                        </span>
                        <span>
                          حماية كلمة المرور: {envStatus.hasAdminPasscodeEnv ? 'مضبوطة عبر متغير البيئة ✓' : 'مضبوطة ومشفّرة على الخادم ✓'}
                        </span>
                        <span>رمز GitHub الخاص بالخادم: {envStatus.hasGithubTokenEnv ? 'مفعّل ✓' : 'اختياري (غير مطلوب للمستودع العام)'}</span>
                      </div>
                    )}
                  </section>

                  {/* 4. App Preview & Developer Testing Tools */}
                  <section className="rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 flex flex-col gap-3">
                    <h2 className="font-display text-base font-bold flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                      <span>معاينة وتجربة شاشات التطبيق</span>
                    </h2>
                    <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                      أدوات سريعة للمشرف لتجربة شاشات التطبيق والأذان والأذونات دون إرباك المستخدمين.
                    </p>

                    <div className="grid grid-cols-1 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onEnterMobilePreview}
                        className="w-full flex items-center justify-between rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-4 py-3 min-h-[46px] text-xs font-bold hover:border-[#F4B858]"
                      >
                        <span className="flex items-center gap-2">
                          <Smartphone className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                          <span>فتح واجهة تطبيق الموبايل</span>
                        </span>
                        <ArrowRight className="w-4 h-4 rotate-180 text-[#A9ABB4]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={onPreviewOnboarding}
                        className="w-full flex items-center justify-between rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-4 py-3 min-h-[46px] text-xs font-bold hover:border-[#F4B858]"
                      >
                        <span className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                          <span>معاينة شاشات الترحيب والأذونات</span>
                        </span>
                        <ArrowRight className="w-4 h-4 rotate-180 text-[#A9ABB4]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={onPreviewSplash}
                        className="w-full flex items-center justify-between rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-4 py-3 min-h-[46px] text-xs font-bold hover:border-[#F4B858]"
                      >
                        <span className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#F4B858]" aria-hidden="true" />
                          <span>معاينة شاشة البداية (Splash)</span>
                        </span>
                        <ArrowRight className="w-4 h-4 rotate-180 text-[#A9ABB4]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={onOpenLabModal}
                        className="w-full flex items-center justify-between rounded-xl bg-[#F4B858] text-[#281800] px-4 py-3 min-h-[46px] text-xs font-bold"
                      >
                        <span className="flex items-center gap-2">
                          <Wrench className="w-4 h-4" aria-hidden="true" />
                          <span>مختبر تجربة الأذان والقفل والمكافآت</span>
                        </span>
                        <ArrowRight className="w-4 h-4 rotate-180" aria-hidden="true" />
                      </button>
                    </div>
                  </section>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
