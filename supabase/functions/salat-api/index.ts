import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import { scrypt as nodeScrypt } from "node:crypto";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const ADMIN_SALT = "124722a5030541dcf654972bdceb10ef";
const ADMIN_SCRYPT_HEX = "d652b033fedde6189d3388922fd5799063715c06a48db0ef025fe454178b0f5ca34ca368ed6e33990d11e052246de731a0b2e2f76b6b506c56a9157d5cd62cfd";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const ACTIVE_WINDOW_MS = 24 * 60 * 60 * 1000;
const DEFAULT_REPO = "aura-parfums/salat-releases";
const VALID_CATEGORIES = new Set(["prayer_adhan", "quran", "adhkar_tasbih", "settings_widget", "website", "other"]);
const VALID_STATUSES = new Set(["open", "in_progress", "resolved"]);
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, accept",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}
function normalizeRepo(raw: string): string {
  const cleaned = String(raw || "").trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "").replace(/^\/+|\/+$/g, "");
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2) return "";
  const candidate = parts.slice(0, 2).join("/");
  return /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(candidate) ? candidate : "";
}
function safeUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch { return ""; }
}
function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    req.headers.get("cf-connecting-ip") || "unknown";
}
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function verifyPassword(candidate: string): Promise<boolean> {
  try {
    const derived = await new Promise<Uint8Array>((resolve, reject) => {
      nodeScrypt(
        new TextEncoder().encode(candidate),
        new TextEncoder().encode(ADMIN_SALT),
        64,
        { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
        (error, key) => error ? reject(error) : resolve(new Uint8Array(key)),
      );
    });
    const actual = Array.from(derived).map((b) => b.toString(16).padStart(2, "0")).join("");
    if (actual.length !== ADMIN_SCRYPT_HEX.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ ADMIN_SCRYPT_HEX.charCodeAt(i);
    return diff === 0;
  } catch (error) {
    console.error("password verification failed", error);
    return false;
  }
}
async function rateCount(bucket: string, windowMs: number): Promise<number> {
  await db.from("salat_rate_limit_events").delete()
    .lt("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  const bucketHash = await sha256(bucket);
  const { error: insertError } = await db.from("salat_rate_limit_events").insert({ bucket_hash: bucketHash });
  if (insertError) throw insertError;
  const since = new Date(Date.now() - windowMs).toISOString();
  const { count, error } = await db.from("salat_rate_limit_events")
    .select("id", { count: "exact", head: true })
    .eq("bucket_hash", bucketHash).gte("created_at", since);
  if (error) throw error;
  return count ?? 0;
}
async function getConfig() {
  const { data, error } = await db.from("salat_admin_config").select("*").eq("id", true).maybeSingle();
  if (error) throw error;
  return data ?? { github_repo: "", announcement_text: "", custom_apk_url: "" };
}
async function releaseMeta(repoInput: string) {
  const repo = normalizeRepo(repoInput) || DEFAULT_REPO;
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Salat-App-Portal" },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const release = await response.json();
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const apk = assets.find((a: any) => String(a.name || "").toLowerCase() === "salat-latest.apk") ||
      assets.find((a: any) => String(a.name || "").toLowerCase().endsWith(".apk"));
    if (!apk?.browser_download_url) return null;
    const version = String(release.tag_name || release.name || "1.0.0").replace(/^v/i, "").trim();
    const buildMatch = `${release.tag_name || ""} ${release.body || ""}`.match(/build[:\s#-]*(\d+)/i);
    return {
      available: true, source: "github", downloadUrl: apk.browser_download_url,
      directGithubUrl: apk.browser_download_url, version,
      versionCode: buildMatch ? Number(buildMatch[1]) : 1,
      minAndroid: "Android 7.0+",
      sizeLabel: apk.size ? `${(apk.size / (1024 * 1024)).toFixed(1)} MB` : "~18 MB",
      releaseNotes: release.body || "", updatedAt: release.published_at || "", githubRepo: repo,
    };
  } catch { return null; }
}
async function adminSession(req: Request) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return false;
  const tokenHash = await sha256(token);
  const { data, error } = await db.from("salat_admin_sessions")
    .select("expires_at").eq("token_hash", tokenHash).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\r\n\t]+/g, " ").trim().slice(0, max) : "";
}
function toReport(row: any) {
  return {
    id: row.id, category: row.category, description: row.description, contact: row.contact,
    status: row.status, adminNote: row.admin_note, createdAt: row.created_at,
    updatedAt: row.updated_at, diagnostics: row.diagnostics || {},
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 204, headers: corsHeaders });
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: "Backend database credentials are unavailable." }, 500);

  const url = new URL(req.url);
  const route = url.searchParams.get("path") || "/";
  const method = req.method.toUpperCase();

  try {
    const routeUrl = new URL(route, "https://salat.internal");
    const routePath = routeUrl.pathname;
    const routeQuery = routeUrl.searchParams;

    if (method === "GET" && routePath === "/api/v1/health") {
      const upstream = await fetch("https://api-salah.vercel.app/api/v1/health", { signal: AbortSignal.timeout(6000) });
      return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders });
    }
    if (method === "GET" && routePath === "/api/v1/available-cities") {
      const upstream = await fetch("https://api-salah.vercel.app/api/v1/available-cities", { signal: AbortSignal.timeout(6000) });
      return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders });
    }
    if (method === "GET" && routePath === "/api/v1/prayer-times") {
      const cityId = (routeQuery.get("cityId") || "").trim();
      if (!/^\d{1,5}$/.test(cityId)) return json({ error: "Invalid cityId parameter" }, 400);
      const upstream = await fetch(`https://api-salah.vercel.app/api/v1/prayer-times?cityId=${encodeURIComponent(cityId)}`, { signal: AbortSignal.timeout(6500) });
      return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders });
    }
    if (method === "GET" && routePath === "/api/v1/aladhan-calendar") {
      const year = Number(routeQuery.get("year"));
      const month = Number(routeQuery.get("month"));
      const latitude = Number(routeQuery.get("latitude"));
      const longitude = Number(routeQuery.get("longitude"));
      const methodId = Number(routeQuery.get("method") || 3);
      if (!Number.isInteger(year) || year < 2020 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12 || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return json({ error: "Invalid calendar query parameters" }, 400);
      }
      const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), method: String(Number.isInteger(methodId) && methodId >= 0 && methodId <= 99 ? methodId : 3) });
      const timezone = routeQuery.get("timezonestring");
      if (timezone) params.set("timezonestring", timezone);
      const upstream = await fetch(`https://api.aladhan.com/v1/calendar/${year}/${month}?${params}`, { signal: AbortSignal.timeout(9000) });
      return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders });
    }
    if (method === "GET" && routePath === "/api-docs.json") {
      const upstream = await fetch("https://api-salah.vercel.app/api-docs.json", { signal: AbortSignal.timeout(8000) });
      return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders });
    }
    if (method === "GET" && routePath === "/api/v1/quran/surahs") {
      const upstream = await fetch("https://api.alquran.cloud/v1/surah", { signal: AbortSignal.timeout(8000) });
      return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders });
    }
    const surahMatch = routePath.match(/^\/api\/v1\/quran\/surah\/(\d+)$/);
    if (method === "GET" && surahMatch) {
      const number = Number(surahMatch[1]);
      if (!Number.isInteger(number) || number < 1 || number > 114) return json({ error: "Invalid Surah number (1-114)" }, 400);
      const upstream = await fetch(`https://api.alquran.cloud/v1/surah/${number}/quran-uthmani`, { signal: AbortSignal.timeout(8000) });
      return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders });
    }
    const pageMatch = routePath.match(/^\/api\/v1\/quran\/page\/(\d+)$/);
    if (method === "GET" && pageMatch) {
      const number = Number(pageMatch[1]);
      if (!Number.isInteger(number) || number < 1 || number > 604) return json({ error: "Invalid Mushaf page number (1-604)" }, 400);
      const upstream = await fetch(`https://api.alquran.cloud/v1/page/${number}/quran-uthmani`, { signal: AbortSignal.timeout(8000) });
      return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders });
    }
    const adhanMatch = routePath.match(/^\/api\/v1\/adhan-audio\/([a-z0-9_-]+)$/i);
    if (method === "GET" && adhanMatch) {
      const sources: Record<string, string> = {
        makkah: "https://cdn.aladhan.com/audio/adhans/a1.mp3",
        madinah: "https://cdn.aladhan.com/audio/adhans/a2.mp3",
        afasy: "https://cdn.aladhan.com/audio/adhans/a4.mp3",
      };
      const target = sources[adhanMatch[1]];
      if (!target) return json({ error: "Unknown Adhan voice" }, 404);
      const upstream = await fetch(target, { signal: AbortSignal.timeout(15000) });
      if (!upstream.ok) return json({ error: "Failed to load Adhan audio" }, 502);
      return new Response(upstream.body, { status: 200, headers: { ...corsHeaders, "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=604800" } });
    }
    const recitationMatch = routePath.match(/^\/api\/v1\/recitation-audio\/([^/]+)\/(\d+)\/(\d+)$/);
    if (method === "GET" && recitationMatch) {
      const folders: Record<string, string> = {
        "ar.yasseraldossari": "Yasser_Ad-Dossary_128kbps",
        "ar.alafasy": "Alafasy_128kbps",
        "ar.husary": "Husary_128kbps",
        "ar.minshawi": "Minshawy_Murattal_128kbps",
        "ar.abdulbasitmurattal": "Abdul_Basit_Murattal_64kbps",
        "ar.mahermuaiqly": "MaherAlMuaiqly128kbps",
      };
      const reciter = decodeURIComponent(recitationMatch[1]);
      const folder = folders[reciter];
      const surah = Number(recitationMatch[2]);
      const ayah = Number(recitationMatch[3]);
      if (!folder || !Number.isInteger(surah) || surah < 1 || surah > 114 || !Number.isInteger(ayah) || ayah < 1 || ayah > 286) {
        return json({ error: "Invalid recitation parameters" }, 400);
      }
      const target = `https://everyayah.com/data/${folder}/${String(surah).padStart(3, "0")}${String(ayah).padStart(3, "0")}.mp3`;
      const upstream = await fetch(target, { signal: AbortSignal.timeout(15000) });
      if (!upstream.ok) return json({ error: "Failed to load recitation audio" }, 502);
      return new Response(upstream.body, { status: 200, headers: { ...corsHeaders, "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=2592000" } });
    }

    if (method === "GET" && routePath === "/api/v1/site-config") {
      const cfg = await getConfig();
      return json({ announcementText: cfg.announcement_text || "" });
    }

    if (method === "GET" && routePath === "/api/v1/apk-meta") {
      const cfg = await getConfig();
      const repo = normalizeRepo(cfg.github_repo) || DEFAULT_REPO;
      const githubMeta = await releaseMeta(repo);
      if (githubMeta) return json(githubMeta);
      const customUrl = safeUrl(cfg.custom_apk_url || "");
      if (customUrl) {
        return json({
          available: true, source: "custom", downloadUrl: customUrl,
          version: "1.0.0", versionCode: 1, minAndroid: "Android 7.0+",
          sizeLabel: "APK", githubRepo: repo,
        });
      }
      const directGithubUrl = `https://github.com/${repo}/releases/latest/download/Salat-latest.apk`;
      return json({
        available: true, source: "github", downloadUrl: directGithubUrl,
        directGithubUrl, version: "", versionCode: 0,
        minAndroid: "Android 7.0+", sizeLabel: "APK", githubRepo: repo,
      });
    }

    if (method === "POST" && routePath === "/api/v1/usage/active") {
      const body = await req.json().catch(() => ({}));
      const installationId = typeof body.installationId === "string" ? body.installationId.trim() : "";
      if (!/^[A-Za-z0-9_-]{20,80}$/.test(installationId)) return json({ error: "Invalid installation identifier" }, 400);
      const usageRequests = await rateCount(`usage:${clientIp(req)}`, 24 * 60 * 60 * 1000);
      if (usageRequests > 120) return json({ error: "Usage tracking rate limit reached" }, 429);
      const installationHash = await sha256(installationId);
      await db.from("salat_active_installations").delete()
        .lt("last_seen_at", new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString());
      const { error } = await db.from("salat_active_installations").upsert(
        { installation_hash: installationHash, last_seen_at: new Date().toISOString() },
        { onConflict: "installation_hash" },
      );
      if (error) throw error;
      return json({ ok: true }, 202);
    }

    if (method === "POST" && routePath === "/api/v1/bug-reports") {
      const count = await rateCount(`report:${clientIp(req)}`, 15 * 60 * 1000);
      if (count > 6) return json({ error: "تم إرسال عدة بلاغات متتالية، يرجى الانتظار قليلاً قبل المحاولة مجدداً." }, 429);
      const body = await req.json().catch(() => ({}));
      const category = typeof body.category === "string" && VALID_CATEGORIES.has(body.category) ? body.category : "other";
      const description = typeof body.description === "string" ? body.description.replace(/\r\n/g, "\n").trim() : "";
      if (description.length < 10) return json({ error: "يرجى كتابة وصف واضح للمشكلة (10 أحرف على الأقل)." }, 400);
      if (description.length > 1500) return json({ error: "وصف المشكلة طويل جداً (الحد الأقصى 1500 حرف)." }, 400);
      const now = new Date().toISOString();
      const suffix = Array.from(crypto.getRandomValues(new Uint8Array(4))).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase().slice(0, 8);
      const report = {
        id: `RPT-${suffix}`, category, description,
        contact: typeof body.contact === "string" ? body.contact.trim().slice(0, 120) : "",
        status: "open", admin_note: "", created_at: now, updated_at: now,
        diagnostics: {
          appVersion: cleanText(body.diagnostics?.appVersion, 40) || "web",
          platform: cleanText(body.diagnostics?.platform, 40) || "web",
          cityName: cleanText(body.diagnostics?.cityName, 60),
          theme: cleanText(body.diagnostics?.theme, 16),
          screen: cleanText(body.diagnostics?.screen, 40),
        },
      };
      const { error } = await db.from("salat_bug_reports").insert(report);
      if (error) throw error;
      return json({ ok: true, reportId: report.id, createdAt: now }, 201);
    }

    if (method === "POST" && routePath === "/api/v1/admin/login") {
      await db.from("salat_admin_sessions").delete().lt("expires_at", new Date().toISOString());
      const count = await rateCount(`login:${clientIp(req)}`, 5 * 60 * 1000);
      if (count > 8) return json({ error: "محاولات كثيرة جداً، انتظر قليلاً ثم أعد المحاولة." }, 429);
      const body = await req.json().catch(() => ({}));
      const candidate = typeof body.password === "string" ? body.password.trim() : (typeof body.passcode === "string" ? body.passcode.trim() : "");
      if (!candidate || candidate.length > 128) return json({ error: "يرجى إدخال كلمة المرور" }, 400);
      if (!(await verifyPassword(candidate))) return json({ error: "كلمة المرور غير صحيحة" }, 401);
      const token = randomToken();
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      const { error } = await db.from("salat_admin_sessions").insert({ token_hash: await sha256(token), expires_at: expiresAt });
      if (error) throw error;
      return json({ ok: true, token, expiresAt });
    }

    if (method === "GET" && routePath === "/api/v1/admin/status") {
      return json({ configured: true, envLocked: true, authenticated: await adminSession(req) });
    }

    if (method === "POST" && routePath === "/api/v1/admin/logout") {
      const header = req.headers.get("authorization") || "";
      const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
      if (token) {
        const { error } = await db.from("salat_admin_sessions").delete().eq("token_hash", await sha256(token));
        if (error) throw error;
      }
      return json({ ok: true });
    }

    if (routePath.startsWith("/api/v1/admin/") || routePath === "/api/v1/apk-source") {
      if (!(await adminSession(req))) return json({ error: "يرجى تسجيل الدخول كمشرف للمتابعة" }, 401);
    }

    if (method === "GET" && routePath === "/api/v1/admin/overview") {
      const cfg = await getConfig();
      const repo = normalizeRepo(cfg.github_repo) || DEFAULT_REPO;
      return json({
        githubRepo: repo,
        siteConfig: { announcementText: cfg.announcement_text || "", customApkUrl: cfg.custom_apk_url || "" },
        releaseMeta: await releaseMeta(repo),
        envStatus: { hasAdminPasscodeEnv: true, hasGithubRepoEnv: true, hasGithubTokenEnv: false },
      });
    }

    if (method === "POST" && routePath === "/api/v1/admin/config") {
      const body = await req.json().catch(() => ({}));
      const announcementText = typeof body.announcementText === "string" ? body.announcementText.trim().slice(0, 240) : "";
      const rawUrl = typeof body.customApkUrl === "string" ? body.customApkUrl.trim() : "";
      if (rawUrl && !safeUrl(rawUrl)) return json({ error: "رابط التنزيل المخصص غير صالح (يجب أن يبدأ بـ https:// أو http://)" }, 400);
      const { error } = await db.from("salat_admin_config").upsert({
        id: true, announcement_text: announcementText, custom_apk_url: rawUrl ? safeUrl(rawUrl) : "",
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });
      if (error) throw error;
      return json({ ok: true, siteConfig: { announcementText, customApkUrl: rawUrl ? safeUrl(rawUrl) : "" } });
    }

    if (method === "POST" && routePath === "/api/v1/apk-source") {
      const body = await req.json().catch(() => ({}));
      const raw = typeof body.githubRepo === "string" ? body.githubRepo.trim() : "";
      const repo = raw ? normalizeRepo(raw) : "";
      if (raw && !repo) return json({ error: "صيغة مستودع GitHub غير صحيحة، مثال: username/salat-releases" }, 400);
      const cfg = await getConfig();
      const { error } = await db.from("salat_admin_config").upsert({
        id: true, github_repo: repo, announcement_text: cfg.announcement_text || "",
        custom_apk_url: cfg.custom_apk_url || "", updated_at: new Date().toISOString(),
      }, { onConflict: "id" });
      if (error) throw error;
      return json({ ok: true, githubRepo: repo, releaseMeta: repo ? await releaseMeta(repo) : null });
    }

    if (method === "GET" && routePath === "/api/v1/admin/analytics/active-users") {
      const since = new Date(Date.now() - ACTIVE_WINDOW_MS).toISOString();
      const { count, error } = await db.from("salat_active_installations")
        .select("installation_hash", { count: "exact", head: true }).gte("last_seen_at", since);
      if (error) throw error;
      return json({ activeUsers24h: count ?? 0, windowHours: 24, updatedAt: new Date().toISOString() });
    }

    if (method === "GET" && routePath === "/api/v1/admin/bug-reports") {
      const { data, error } = await db.from("salat_bug_reports").select("*").order("created_at", { ascending: false }).limit(300);
      if (error) throw error;
      const reports = (data || []).map(toReport);
      return json({
        reports,
        counts: {
          total: reports.length,
          open: reports.filter((r: any) => r.status === "open").length,
          inProgress: reports.filter((r: any) => r.status === "in_progress").length,
          resolved: reports.filter((r: any) => r.status === "resolved").length,
        },
      });
    }

    if (method === "PATCH" && routePath.startsWith("/api/v1/admin/bug-reports/")) {
      const id = decodeURIComponent(routePath.slice("/api/v1/admin/bug-reports/".length));
      if (!/^RPT-[A-Z0-9]{4,12}$/.test(id)) return json({ error: "معرّف البلاغ غير صالح" }, 400);
      const body = await req.json().catch(() => ({}));
      const { data: existing, error: readError } = await db.from("salat_bug_reports").select("*").eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (!existing) return json({ error: "البلاغ غير موجود" }, 404);
      const status = typeof body.status === "string" && VALID_STATUSES.has(body.status) ? body.status : existing.status;
      const adminNote = typeof body.adminNote === "string" ? body.adminNote.trim().slice(0, 400) : existing.admin_note;
      const { data, error } = await db.from("salat_bug_reports").update({
        status, admin_note: adminNote, updated_at: new Date().toISOString(),
      }).eq("id", id).select("*").single();
      if (error) throw error;
      return json({ ok: true, report: toReport(data) });
    }

    if (method === "DELETE" && routePath.startsWith("/api/v1/admin/bug-reports/")) {
      const id = decodeURIComponent(routePath.slice("/api/v1/admin/bug-reports/".length));
      if (!/^RPT-[A-Z0-9]{4,12}$/.test(id)) return json({ error: "معرّف البلاغ غير صالح" }, 400);
      const { data, error } = await db.from("salat_bug_reports").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) return json({ error: "البلاغ غير موجود" }, 404);
      return json({ ok: true });
    }

    if (method === "GET" && routePath === "/api/v1/admin/health-check") {
      const ping = async (label: string, target: string) => {
        const start = Date.now();
        try {
          const response = await fetch(target, { signal: AbortSignal.timeout(3500) });
          return { label, ok: response.ok, status: response.status, ms: Date.now() - start };
        } catch { return { label, ok: false, status: 0, ms: Date.now() - start }; }
      };
      const cfg = await getConfig();
      const repo = normalizeRepo(cfg.github_repo) || DEFAULT_REPO;
      const checks = await Promise.all([
        ping("مواقيت الصلاة المغربية (Habous)", "https://api-salah.vercel.app/api/v1/health"),
        ping("خدمة المصحف الشريف", "https://api.alquran.cloud/v1/surah"),
        ping(`إصدارات GitHub (${repo})`, `https://api.github.com/repos/${repo}/releases/latest`),
      ]);
      return json({ checks });
    }

    return json({ error: "Not found", route }, 404);
  } catch (error) {
    console.error("salat-api error", error);
    return json({ error: "حدث خطأ داخلي في خادم صلاتك" }, 500);
  }
});
