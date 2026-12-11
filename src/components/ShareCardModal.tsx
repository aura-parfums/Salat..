import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { triggerHaptic } from '../utils/haptics';
import { uiSounds } from '../utils/uiSounds';

export interface ShareCardPayload {
  kind: 'hadith' | 'ayah';
  titleAr: string;
  mainText: string;
  attributionAr: string;
}

interface ShareCardModalProps {
  isOpen: boolean;
  data: ShareCardPayload | null;
  onClose: () => void;
}

function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let currentLine = words[0];

    for (let i = 1; i < words.length; i++) {
      const candidate = `${currentLine} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  }
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

async function renderShareCardToPngBlob(payload: ShareCardPayload): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // Proceed cleanly even if FontFaceSet check fails
  }

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1. Deep Midnight Sapphire Sanctuary Gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#122139');
  bg.addColorStop(0.5, '#0A1323');
  bg.addColorStop(1, '#060C16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Soft Warm Gold Radial Aura
  const aura = ctx.createRadialGradient(width / 2, height * 0.34, 40, width / 2, height * 0.34, 540);
  aura.addColorStop(0, 'rgba(244, 184, 88, 0.14)');
  aura.addColorStop(1, 'rgba(244, 184, 88, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, width, height);

  // 3. Double Gold Ornamental Frames
  drawRoundedRectPath(ctx, 44, 44, width - 88, height - 88, 42);
  ctx.strokeStyle = 'rgba(244, 184, 88, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  drawRoundedRectPath(ctx, 64, 64, width - 128, height - 128, 30);
  ctx.strokeStyle = 'rgba(255, 227, 179, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 4. Subtle Pointed Mihrab Arch Crest at Top Center
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 184, 88, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(492, 165);
  ctx.bezierCurveTo(492, 125, 514, 102, 540, 86);
  ctx.bezierCurveTo(566, 102, 588, 125, 588, 165);
  ctx.stroke();

  ctx.fillStyle = '#F4B858';
  ctx.beginPath();
  ctx.arc(544, 134, 12, Math.PI * 0.35, Math.PI * 1.65, false);
  ctx.arc(549, 134, 9.5, Math.PI * 1.6, Math.PI * 0.4, true);
  ctx.fill();
  ctx.restore();

  // 5. Card Header Title
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFD9A3';
  ctx.font = '700 38px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(payload.titleAr, width / 2, 232);

  // Thin Gold Divider Line
  const lineGrad = ctx.createLinearGradient(340, 0, 740, 0);
  lineGrad.addColorStop(0, 'rgba(244, 184, 88, 0)');
  lineGrad.addColorStop(0.5, 'rgba(244, 184, 88, 0.7)');
  lineGrad.addColorStop(1, 'rgba(244, 184, 88, 0)');
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(340, 278);
  ctx.lineTo(740, 278);
  ctx.stroke();

  // 6. Main Quoted Content with Adaptive Sizing
  const quoted = `«${payload.mainText.trim()}»`;
  const maxTextWidth = width - 210;
  const maxContentHeight = 690;
  const fontFamily =
    payload.kind === 'ayah'
      ? '"Amiri", "IBM Plex Sans Arabic", serif'
      : '"IBM Plex Sans Arabic", "Cairo", sans-serif';

  let fontSize = payload.kind === 'ayah' ? 54 : 44;
  let lineHeight = Math.round(fontSize * 1.72);
  let wrappedLines: string[] = [];

  while (fontSize >= 26) {
    ctx.font = `${payload.kind === 'ayah' ? '700' : '500'} ${fontSize}px ${fontFamily}`;
    lineHeight = Math.round(fontSize * (payload.kind === 'ayah' ? 1.82 : 1.68));
    wrappedLines = wrapArabicLines(ctx, quoted, maxTextWidth);
    if (wrappedLines.length * lineHeight <= maxContentHeight) {
      break;
    }
    fontSize -= 3;
  }

  const totalBlockHeight = wrappedLines.length * lineHeight;
  let cursorY = Math.max(350, (height - 180 - 290 - totalBlockHeight) / 2 + 315);

  ctx.fillStyle = '#F7F8FC';
  for (const line of wrappedLines) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += lineHeight;
  }

  // 7. Attribution & App Brand Seal
  ctx.fillStyle = '#F4B858';
  ctx.font = '600 30px "IBM Plex Sans Arabic", "Cairo", sans-serif';
  ctx.fillText(payload.attributionAr, width / 2, height - 186);

  ctx.fillStyle = 'rgba(216, 222, 236, 0.72)';
  ctx.font = '700 26px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('تطبيق صلاتك', width / 2, height - 122);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}

export const ShareCardModal: React.FC<ShareCardModalProps> = ({
  isOpen,
  data,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOpen || !data || typeof document === 'undefined') return null;

  const formattedCopyText = `«${data.mainText.trim()}»\n\n— ${data.titleAr}\n${data.attributionAr}\nعبر تطبيق صلاتك`;

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const triggerDownload = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = data.kind === 'ayah' ? 'salat-ayah-card.png' : 'salat-hadith-card.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  const handleSaveImage = async () => {
    if (busy) return;
    setBusy(true);
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    try {
      const blob = await renderShareCardToPngBlob(data);
      if (!blob) {
        showTempFeedback('تعذر إنشاء الصورة');
        return;
      }
      triggerDownload(blob);
      triggerHaptic('success');
      showTempFeedback('تم حفظ البطاقة كصورة ✓');
    } catch {
      showTempFeedback('تعذر حفظ الصورة حالياً');
    } finally {
      setBusy(false);
    }
  };

  const handleShareCard = async () => {
    if (busy) return;
    setBusy(true);
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    try {
      const blob = await renderShareCardToPngBlob(data);
      const nav = navigator as Navigator & {
        canShare?: (shareData: ShareData) => boolean;
      };

      if (blob && typeof File !== 'undefined' && typeof nav.share === 'function') {
        const file = new File(
          [blob],
          data.kind === 'ayah' ? 'salat-ayah.png' : 'salat-hadith.png',
          { type: 'image/png' }
        );
        if (!nav.canShare || nav.canShare({ files: [file] })) {
          await nav.share({
            title: data.titleAr,
            text: `${data.titleAr} — تطبيق صلاتك`,
            files: [file],
          });
          showTempFeedback('تمت المشاركة ✓');
          return;
        }
      }

      if (typeof nav.share === 'function') {
        await nav.share({
          title: data.titleAr,
          text: formattedCopyText,
        });
        showTempFeedback('تمت المشاركة ✓');
        return;
      }

      if (blob) {
        triggerDownload(blob);
        showTempFeedback('تم تنزيل الصورة للمشاركة ✓');
      }
    } catch {
      // User canceled share sheet or share unavailable; offer seamless image save
    } finally {
      setBusy(false);
    }
  };

  const handleCopyText = async () => {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(formattedCopyText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = formattedCopyText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      triggerHaptic('success');
      showTempFeedback('تم نسخ النص المنسّق ✓');
    } catch {
      showTempFeedback('تعذر النسخ تلقائياً');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="بطاقة المشاركة"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#F9F9FF] dark:bg-[#141821] border-t sm:border border-[#D4C4B1] dark:border-[#2A2E37] p-5 flex flex-col gap-4 max-h-[90dvh] animate-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <h2 className="font-title text-base font-bold text-[#191C23] dark:text-[#F5F6FA]">
              بطاقة مشاركة أنيقة
            </h2>
            <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
              احفظها كصورة أو شاركها مباشرة بإطار مذهّب
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#504537] dark:text-[#A9ABB4] hover:bg-[#ECEDF8] dark:hover:bg-[#272A31] transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Visual Live Card Preview */}
        <div className="overflow-y-auto rounded-2xl">
          <div className="relative rounded-2xl overflow-hidden bg-gradient-to-b from-[#132238] via-[#0A1323] to-[#060C16] p-3 border border-[#F4B858]/50 shadow-xl">
            <div className="relative rounded-xl border border-[#FFE3B3]/25 px-5 py-6 flex flex-col items-center text-center gap-3.5">
              {/* Subtle Mihrab Crest SVG */}
              <svg
                viewBox="0 0 64 42"
                className="w-11 h-7 text-[#F4B858] opacity-85"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 38 C12 21 21 10 32 3 C43 10 52 21 52 38"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M35 16 A8 8 0 1 0 41.5 28.5 A6.2 6.2 0 0 1 35 16 Z"
                  fill="currentColor"
                />
              </svg>

              <span className="font-title text-sm font-bold text-[#FFD9A3]">
                {data.titleAr}
              </span>

              <div className="w-24 h-px bg-gradient-to-r from-transparent via-[#F4B858]/65 to-transparent" />

              <p
                className={`text-[#F7F8FC] leading-[1.95] ${
                  data.kind === 'ayah'
                    ? 'font-quran text-lg sm:text-xl font-bold'
                    : 'font-body text-[15px] font-medium'
                }`}
              >
                «{data.mainText.trim()}»
              </p>

              <span className="text-xs font-semibold text-[#F4B858] pt-1">
                {data.attributionAr}
              </span>

              <span className="text-[11px] font-title text-[#A9B4C7] tracking-wide">
                صلاتك
              </span>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-[#F4B858]/16 border border-[#F4B858]/40 px-3 py-2 text-center text-xs font-semibold text-[#805600] dark:text-[#FFD9A3] flex items-center justify-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleShareCard()}
            className="flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl bg-[#F4B858] text-[#281800] px-3 py-2.5 min-h-[46px] text-xs font-bold hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
          >
            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>مشاركة</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveImage()}
            className="flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl bg-[#ECEDF8] dark:bg-[#1D2027] border border-[#D4C4B1]/70 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA] px-3 py-2.5 min-h-[46px] text-xs font-semibold hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
          >
            <Download className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
            <span>حفظ صورة</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl bg-[#ECEDF8] dark:bg-[#1D2027] border border-[#D4C4B1]/70 dark:border-[#2A2E37] text-[#191C23] dark:text-[#F5F6FA] px-3 py-2.5 min-h-[46px] text-xs font-semibold hover:opacity-90 active:scale-[0.98]"
          >
            <Copy className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
            <span>نسخ النص</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
