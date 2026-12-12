import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Download,
  GitBranch,
  Lock,
  LogOut,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { normalizeGithubRepo, saveGithubRepoLocal } from '../utils/appUpdater';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';
import appEmblemImg from '../assets/images/salat_app_icon_v2_1797088717521.jpg';

interface AdminPortalProps {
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
  onBackToWebsite,
  onOpenLabModal,
  onPreviewSplash,
  onPreviewOnboarding,
  onEnterMobilePreview,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [envLocked, setEnvLocked] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);

  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Admin dashboard state
  const [githubRepo, setGithubRepo] = useState('');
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

  const fetchOverview = useCallback(async (token: string) => {
    const res = await fetch('/api/v1/admin/overview', {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.status === 401) {
      setAuthToken(null);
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
  }, []);

  useEffect(() => {
    let active = true;
    void fetch('/api/v1/admin/status', { headers: { Accept: 'application/json' } })
      .then(async (r) => {
        if (!r.ok) return null;
        return (await r.json()) as { configured: boolean; envLocked: boolean };
      })
      .then((status) => {
        if (!active || !status) return;
        setConfigured(status.configured);
        setEnvLocked(status.envLocked);
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!configured && passcode !== confirmPasscode) {
      setAuthError('كلمتا المرور غير متطابقتين');
      return;
    }
    if (passcode.trim().length < 4) {
      setAuthError('أدخل كلمة مرور من ٤ أحرف على الأقل');
      return;
    }
    setAuthBusy(true);
    try {
      const endpoint = configured ? '/api/v1/admin/login' : '/api/v1/admin/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const body = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !body.token) {
        setAuthError(body.error || 'تعذر تسجيل الدخول');
        return;
      }
      setAuthToken(body.token);
      setConfigured(true);
      setPasscode('');
      setConfirmPasscode('');
      triggerHaptic('success');
      uiSounds.playSoftTap();
      await fetchOverview(body.token);
    } catch {
      setAuthError('تعذر الاتصال بالخادم');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      try {
        await fetch('/api/v1/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore
      }
    }
    setAuthToken(null);
    setHealthChecks(null);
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
      const res = await fetch('/api/v1/apk-source', {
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
      const res = await fetch('/api/v1/admin/config', {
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
      const res = await fetch('/api/v1/admin/health-check', {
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
              بوابة الإدارة · صلاتك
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
              <span>العودة للموقع</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-6 py-8 sm:py-12">
        {loadingStatus ? (
          <div className="py-20 text-center text-sm text-[#504537] dark:text-[#A9ABB4]">
            جارٍ التحقق من حالة الإدارة...
          </div>
        ) : !authToken ? (
          <div className="max-w-md mx-auto rounded-3xl bg-[#F2F3FD] dark:bg-[#191C23] border border-[#D4C4B1] dark:border-[#2A2E37] p-6 sm:p-8 flex flex-col gap-5">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#F4B858]/15 border border-[#F4B858]/35 text-[#805600] dark:text-[#F4B858] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="font-display text-xl font-bold">
                  {configured ? 'دخول المشرف' : 'إعداد كلمة مرور المشرف'}
                </h1>
                <p className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                  {configured
                    ? 'أدخل كلمة مرور الإدارة للتحكم بالربط التلقائي وإعدادات الموقع'
                    : 'أول دخول: أنشئ كلمة مرور خاصة بك لحماية صفحة الإدارة'}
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
                  autoComplete={configured ? 'current-password' : 'new-password'}
                  className="w-full rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[46px] text-sm focus:outline-none focus:border-[#F4B858]"
                />
              </div>

              {!configured && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-[#504537] dark:text-[#CBD0DC]">
                    تأكيد كلمة المرور
                  </label>
                  <input
                    type="password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="w-full rounded-xl bg-[#F9F9FF] dark:bg-[#10131A] border border-[#D4C4B1] dark:border-[#2A2E37] px-3.5 py-2.5 min-h-[46px] text-sm focus:outline-none focus:border-[#F4B858]"
                  />
                </div>
              )}

              {authError && <p className="text-xs font-medium text-rose-500">{authError}</p>}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-2xl bg-[#F4B858] text-[#281800] py-3 min-h-[48px] text-sm font-bold disabled:opacity-60"
              >
                {authBusy
                  ? 'جارٍ التحقق...'
                  : configured
                  ? 'دخول لبوابة الإدارة'
                  : 'حفظ كلمة المرور والدخول'}
              </button>
            </form>
          </div>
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
                      كلمة مرور البيئة: {envStatus.hasAdminPasscodeEnv || envLocked ? 'مضبوطة ✓' : 'مضبوطة محلياً على الخادم ✓'}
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
      </main>
    </div>
  );
};
