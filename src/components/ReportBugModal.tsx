import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, ExternalLink, RotateCcw, Send, X } from 'lucide-react';
import {
  BUG_CATEGORY_OPTIONS,
  BugReportCategory,
  collectBugDiagnostics,
  submitBugReport,
  SubmitBugReportResult,
} from '../utils/bugReports';
import { ShieldSanctuaryIcon } from './SalatIcons';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';

interface ReportBugModalProps {
  isOpen: boolean;
  defaultCategory?: BugReportCategory;
  cityNameAr: string;
  theme: 'dark' | 'light';
  screen: string;
  onClose: () => void;
}

export const ReportBugModal: React.FC<ReportBugModalProps> = ({
  isOpen,
  defaultCategory = 'prayer_adhan',
  cityNameAr,
  theme,
  screen,
  onClose,
}) => {
  const [category, setCategory] = useState<BugReportCategory>(defaultCategory);
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitBugReportResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCategory(defaultCategory);
    setResult(null);
    setCopied(false);
  }, [isOpen, defaultCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const diag = collectBugDiagnostics(cityNameAr, theme, screen);
  const trimmedLen = description.trim().length;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submitting) return;
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    setSubmitting(true);
    try {
      const res = await submitBugReport({
        category,
        description,
        contact,
        includeDiagnostics,
        cityNameAr,
        theme,
        screen,
      });
      setResult(res);
      if (res.ok) {
        triggerHaptic('success');
        setDescription('');
        setContact('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyFallback = async () => {
    if (!result?.clipboardText) return;
    triggerHaptic('tap');
    try {
      await navigator.clipboard.writeText(result.clipboardText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      // Ignore clipboard failure on restricted contexts
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="الإبلاغ عن خطأ أو مشكلة في التطبيق"
      className="fixed inset-0 z-[92] flex items-end sm:items-center justify-center bg-black/72 p-0 sm:p-4 animate-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-salat-surface border-t sm:border border-salat-border text-salat-text shadow-2xl animate-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-3 pb-4 border-b border-salat-divider">
          <div className="sm:hidden w-10 h-1 rounded-full bg-salat-border mx-auto mb-3" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-salat-accent/14 border border-salat-accent/30 flex items-center justify-center text-salat-accent shrink-0">
                <ShieldSanctuaryIcon className="w-5 h-5" aria-hidden={true} />
              </span>
              <div className="flex flex-col text-start min-w-0">
                <h2 className="font-display text-lg font-bold text-salat-text truncate">
                  الإبلاغ عن خطأ أو مشكلة
                </h2>
                <p className="text-xs text-salat-muted truncate">
                  صف المشكلة لنراجعها ونصلحها في التحديث القادم
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                uiSounds.playSoftTap();
                onClose();
              }}
              aria-label="إغلاق"
              className="w-11 h-11 rounded-full flex items-center justify-center text-salat-muted hover:bg-salat-surface-alt transition-colors shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {result?.ok ? (
            <div className="py-6 flex flex-col items-center text-center gap-4">
              <span className="w-14 h-14 rounded-2xl bg-[#175B36]/15 dark:bg-[#3BC493]/18 border border-[#175B36]/35 dark:border-[#3BC493]/40 text-[#175B36] dark:text-[#3BC493] flex items-center justify-center">
                <Check className="w-7 h-7 stroke-[2.5]" aria-hidden="true" />
              </span>

              <div className="flex flex-col gap-1.5">
                <h3 className="font-display text-xl font-bold text-salat-text">
                  تم إرسال بلاغك بنجاح
                </h3>
                <p className="text-xs text-salat-muted leading-relaxed max-w-sm">
                  شكراً لمساهمتك في تحسين تطبيق صلاتك. سيصل البلاغ مباشرة لمطوّر التطبيق لمراجعته.
                </p>
                {result.reportId && (
                  <p className="text-xs font-bold text-salat-accent tabular-nums pt-1">
                    رقم البلاغ: {result.reportId}
                  </p>
                )}
              </div>

              <div className="w-full flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="flex-1 rounded-2xl bg-salat-surface-soft border border-salat-border px-4 py-3 min-h-[46px] text-xs font-bold text-salat-text"
                >
                  إرسال بلاغ آخر
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-2xl bg-salat-accent text-salat-on-accent px-4 py-3 min-h-[46px] text-xs font-bold"
                >
                  تم
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4 text-start">
              {/* Category Selector */}
              <div className="flex flex-col gap-2">
                <label className="font-title text-xs font-bold text-salat-text">
                  أين حدثت المشكلة؟
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {BUG_CATEGORY_OPTIONS.map((opt) => {
                    const active = category === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          triggerHaptic('tap');
                          setCategory(opt.id);
                        }}
                        className={`px-3 py-2.5 min-h-[44px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                          active
                            ? 'bg-salat-accent text-salat-on-accent border-transparent font-bold'
                            : 'bg-salat-surface-soft border-salat-border text-salat-muted hover:text-salat-text'
                        }`}
                      >
                        {opt.labelAr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="salat-bug-description"
                    className="font-title text-xs font-bold text-salat-text"
                  >
                    وصف المشكلة
                  </label>
                  <span className="text-[11px] text-salat-muted tabular-nums">
                    {trimmedLen} / 1500
                  </span>
                </div>
                <textarea
                  id="salat-bug-description"
                  rows={4}
                  maxLength={1500}
                  required
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (result && !result.ok && !result.offlineFallback) {
                      setResult(null);
                    }
                  }}
                  placeholder="مثال: عند الضغط على سورة معينة أو عند وقت الأذان لاحظت..."
                  className="w-full rounded-2xl bg-salat-surface-soft border border-salat-border px-3.5 py-3 text-sm text-salat-text placeholder:text-salat-muted/70 focus:outline-none focus:border-salat-accent resize-y min-h-[112px]"
                />
              </div>

              {/* Optional Contact */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="salat-bug-contact"
                  className="font-title text-xs font-bold text-salat-text"
                >
                  بريد إلكتروني أو حساب للتواصل (اختياري)
                </label>
                <input
                  id="salat-bug-contact"
                  type="text"
                  maxLength={120}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="اختياري — للتواصل معك عند إصلاح المشكلة"
                  className="w-full rounded-2xl bg-salat-surface-soft border border-salat-border px-3.5 py-2.5 min-h-[44px] text-xs text-salat-text placeholder:text-salat-muted/70 focus:outline-none focus:border-salat-accent"
                />
              </div>

              {/* Diagnostics Opt-In */}
              <label className="rounded-2xl bg-salat-surface-soft border border-salat-border p-3.5 flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDiagnostics}
                  onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#F4B858] rounded shrink-0"
                />
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-title text-xs font-bold text-salat-text">
                    إرفاق معلومات الإصدار والمدينة تلقائياً
                  </span>
                  <span className="text-[11px] text-salat-muted tabular-nums">
                    {diag.appVersion} · {diag.cityName} · الوضع {diag.theme}
                  </span>
                </div>
              </label>

              {/* Validation Error / Offline Fallback Actions */}
              {result && !result.ok && (
                <div className="rounded-2xl bg-salat-surface-soft border border-salat-accent/45 p-3.5 flex flex-col gap-2.5">
                  <p className="text-xs font-semibold text-rose-500 dark:text-rose-400">
                    {result.error}
                  </p>

                  {result.offlineFallback && (
                    <div className="flex flex-wrap items-center gap-2">
                      {result.githubIssueUrl && (
                        <a
                          href={result.githubIssueUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-salat-accent text-salat-on-accent px-3.5 py-2 min-h-[40px] text-xs font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>إرسال عبر GitHub</span>
                        </a>
                      )}
                      {result.clipboardText && (
                        <button
                          type="button"
                          onClick={() => void handleCopyFallback()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-salat-surface border border-salat-border px-3.5 py-2 min-h-[40px] text-xs font-semibold text-salat-text"
                        >
                          {copied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                              <span>تم النسخ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-salat-accent shrink-0" aria-hidden="true" />
                              <span>نسخ النص</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-salat-surface border border-salat-border px-3.5 py-2 min-h-[40px] text-xs font-semibold text-salat-text"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-salat-accent shrink-0" aria-hidden="true" />
                        <span>إعادة المحاولة</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Submit Action */}
              <button
                type="submit"
                disabled={submitting || trimmedLen < 10}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-salat-accent text-salat-on-accent px-5 py-3.5 min-h-[50px] text-sm font-bold hover:opacity-92 active:scale-[0.99] transition-[opacity,transform] disabled:opacity-55"
              >
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? 'جارٍ إرسال البلاغ...' : 'إرسال البلاغ'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
