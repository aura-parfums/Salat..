import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { SoundWaveOffIcon, SoundWaveOnIcon, WidgetMosaicIcon } from './SalatIcons';
import { FATIMA_TASBIH_PHASES, FREE_TASBIH_PHRASES } from '../data/adhkar';
import {
  BEAD_MATERIALS,
  BeadMaterialId,
  FreeTasbihTarget,
  getActiveTasbihCountAndTarget,
  getActiveTasbihPhrase,
  isNativeAndroidShell,
  requestNativePinTasbihWidget,
  TasbihState,
  tasbihStore,
} from '../utils/tasbihStore';

interface RealisticTasbihProps {
  uiSoundsEnabled?: boolean;
  onToggleUiSounds?: () => void;
  floatingWidgetEnabled?: boolean;
  onToggleFloatingWidget?: () => void;
}

interface FlatRingColor {
  id: BeadMaterialId;
  nameAr: string;
  activeFillLight: string;
  activeFillDark: string;
  swatch: string;
}

const FLAT_RING_COLORS: FlatRingColor[] = [
  {
    id: 'amber',
    nameAr: 'ذهبي',
    activeFillLight: '#A87000',
    activeFillDark: '#F4B858',
    swatch: '#D49A34',
  },
  {
    id: 'emerald',
    nameAr: 'زمردي',
    activeFillLight: '#176E4E',
    activeFillDark: '#3BC493',
    swatch: '#1F805C',
  },
  {
    id: 'oud',
    nameAr: 'عودي',
    activeFillLight: '#7A4824',
    activeFillDark: '#D28E58',
    swatch: '#8B542B',
  },
  {
    id: 'pearl',
    nameAr: 'سماوي',
    activeFillLight: '#2E5580',
    activeFillDark: '#7EB3E8',
    swatch: '#4576A8',
  },
];

// True 2D circular Tasbih ring geometry (flat, crisp, zero 3D shading)
const CX = 140;
const CY = 140;
const RING_RADIUS = 114;

export const RealisticTasbih: React.FC<RealisticTasbihProps> = React.memo(
  ({ uiSoundsEnabled = true, onToggleUiSounds, floatingWidgetEnabled, onToggleFloatingWidget }) => {
    const [state, setState] = useState<TasbihState>(() => tasbihStore.getState());
    const [widgetNotice, setWidgetNotice] = useState<string | null>(null);
    const [pressed, setPressed] = useState(false);
    const pressTimerRef = useRef<number | null>(null);

    useEffect(() => {
      tasbihStore.syncFromNativeWidget();
      const unsub = tasbihStore.subscribe(setState);
      const onVis = () => {
        if (document.visibilityState === 'visible') {
          tasbihStore.syncFromNativeWidget();
        }
      };
      document.addEventListener('visibilitychange', onVis);
      return () => {
        unsub();
        document.removeEventListener('visibilitychange', onVis);
        if (pressTimerRef.current !== null) window.clearTimeout(pressTimerRef.current);
      };
    }, []);

    const handleTapBead = useCallback(() => {
      tasbihStore.tap();
      setPressed(true);
      if (pressTimerRef.current !== null) window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = window.setTimeout(() => setPressed(false), 95);
    }, []);

    const activeColor =
      FLAT_RING_COLORS.find((c) => c.id === state.beadMaterial) ?? FLAT_RING_COLORS[0];
    const activePhrase = getActiveTasbihPhrase(state);
    const { count, target } = getActiveTasbihCountAndTarget(state);
    const isAndroid = isNativeAndroidShell();

    // Total beads on the circular ring: 34 on the 34-count phase, otherwise classic 33
    const ringBeadCount = target === 34 ? 34 : 33;
    // Filled count on the current ring revolution
    const filledOnRing =
      count === 0
        ? 0
        : target > 0 && target <= 34
        ? Math.min(ringBeadCount, count)
        : ((count - 1) % ringBeadCount) + 1;

    const handlePinAndroidWidget = () => {
      if (isAndroid) {
        const pinned = requestNativePinTasbihWidget();
        setWidgetNotice(
          pinned
            ? 'اختر «إضافة» لتثبيت ويدجت المسبحة على الشاشة الرئيسية'
            : 'أضفه يدوياً: اضغط مطولاً على الشاشة الرئيسية ← الأدوات المصغّرة ← مسبحة صلاتك'
        );
      } else if (onToggleFloatingWidget) {
        onToggleFloatingWidget();
        setWidgetNotice(
          floatingWidgetEnabled
            ? 'تم إخفاء ويدجت المسبحة السريع داخل التطبيق (وويدجت أندرويد جاهز في ملف التطبيق APK)'
            : 'تم تفعيل ويدجت المسبحة السريع داخل التطبيق (وويدجت أندرويد جاهز للشاشة الرئيسية في APK)'
        );
      }
      window.setTimeout(() => setWidgetNotice(null), 5000);
    };

    // Precompute flat circular coordinates for each bead starting at 12 o'clock clockwise
    const beads = Array.from({ length: ringBeadCount }, (_, i) => {
      const angleRad = -Math.PI / 2 + (i / ringBeadCount) * Math.PI * 2;
      const x = CX + Math.cos(angleRad) * RING_RADIUS;
      const y = CY + Math.sin(angleRad) * RING_RADIUS;
      const beadNum = i + 1;
      const isFilled = beadNum <= filledOnRing;
      const isCurrent = beadNum === filledOnRing && filledOnRing > 0;
      const isDivider = beadNum === 11 || beadNum === 22 || beadNum === ringBeadCount;
      return { beadNum, x, y, isFilled, isCurrent, isDivider };
    });

    return (
      <section
        aria-label="المسبحة الدائرية"
        className="w-full rounded-2xl bg-[#FAF7F0] dark:bg-[#131720] border border-[#DFD5C3] dark:border-[#242936] overflow-hidden"
      >
        {/* Top Control Row: Mode + Sound + Reset */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#E6DCCA] dark:border-[#212633] flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFE9DC] dark:bg-[#0D1017] border border-[#E0D4BE] dark:border-[#232836]">
            <button
              type="button"
              onClick={() => tasbihStore.setMode('fatima')}
              className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                state.mode === 'fatima'
                  ? 'bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800]'
                  : 'text-[#665946] dark:text-[#9CA3B2]'
              }`}
            >
              تسبيح ٣٣/٣٣/٣٤
            </button>
            <button
              type="button"
              onClick={() => tasbihStore.setMode('free')}
              className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                state.mode === 'free'
                  ? 'bg-[#2B261E] text-[#FAF5EB] dark:bg-[#F4B858] dark:text-[#281800]'
                  : 'text-[#665946] dark:text-[#9CA3B2]'
              }`}
            >
              تسبيح مفتوح
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {onToggleUiSounds && (
              <button
                type="button"
                onClick={onToggleUiSounds}
                aria-label={uiSoundsEnabled ? 'كتم صوت التسبيح' : 'تفعيل صوت التسبيح'}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F3EDE0] dark:bg-[#191E29] border border-[#DDD1BE] dark:border-[#282E3B] text-[#504537] dark:text-[#C4C9D4]"
              >
                {uiSoundsEnabled ? (
                  <SoundWaveOnIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858]" aria-hidden="true" />
                ) : (
                  <SoundWaveOffIcon className="w-[18px] h-[18px]" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => tasbihStore.resetCurrent()}
              aria-label="تصفير العداد"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F3EDE0] dark:bg-[#191E29] border border-[#DDD1BE] dark:border-[#282E3B] text-[#504537] dark:text-[#C4C9D4]"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Phase / Phrase Selector */}
        <div className="px-4 sm:px-5 pt-3.5">
          {state.mode === 'fatima' ? (
            <div className="grid grid-cols-3 gap-2">
              {FATIMA_TASBIH_PHASES.map((phase, idx) => {
                const isActive = idx === state.fatimaIndex;
                const isDone = idx < state.fatimaIndex;
                return (
                  <button
                    key={phase.id}
                    type="button"
                    onClick={() => tasbihStore.setFatimaPhase(idx)}
                    className={`rounded-xl border px-2 py-2 min-h-[50px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                      isActive
                        ? 'bg-[#2B261E] text-[#FAF5EB] border-[#805600] dark:bg-[#1E2432] dark:text-[#F5F6FA] dark:border-[#F4B858]'
                        : isDone
                        ? 'bg-[#EEF5F0] dark:bg-[#13221A] border-[#96C7A8] dark:border-[#24523A] text-[#175B36] dark:text-[#7CE0A6]'
                        : 'bg-[#F3EDE0] dark:bg-[#0F131B] border-[#E0D4BE] dark:border-[#232836] text-[#665946] dark:text-[#9CA3B2]'
                    }`}
                  >
                    <span className="font-title text-xs font-bold truncate max-w-full">
                      {phase.phraseAr}
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums opacity-85">
                      {isDone
                        ? `${phase.target}/${phase.target} ✓`
                        : isActive
                        ? `${state.fatimaPhaseCount}/${phase.target}`
                        : `0/${phase.target}`}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {FREE_TASBIH_PHRASES.map((phrase, idx) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => tasbihStore.setFreePhrase(idx)}
                    className={`shrink-0 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap transition-colors ${
                      state.freePhraseIndex === idx
                        ? 'bg-[#2B261E] text-[#FAF5EB] border-transparent dark:bg-[#F4B858] dark:text-[#281800]'
                        : 'bg-[#F3EDE0] dark:bg-[#0F131B] border-[#E0D4BE] dark:border-[#232836] text-[#665946] dark:text-[#A9ABB4]'
                    }`}
                  >
                    {phrase}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-[#665946] dark:text-[#9CA3B2]">
                <span>الهدف:</span>
                <div className="inline-flex items-center gap-1">
                  {([33, 100, 0] as FreeTasbihTarget[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => tasbihStore.setFreeTarget(t)}
                      className={`px-2.5 py-1 min-h-[32px] rounded-lg text-xs font-bold tabular-nums transition-colors ${
                        state.freeTarget === t
                          ? 'bg-[#805600]/18 dark:bg-[#F4B858]/22 text-[#805600] dark:text-[#FFD9A3]'
                          : 'text-[#665946] dark:text-[#9CA3B2]'
                      }`}
                    >
                      {t === 0 ? 'مفتوح' : t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FLAT 2D CIRCULAR MISBAHA DIAL */}
        <div className="px-4 py-6 flex flex-col items-center justify-center gap-4">
          <button
            type="button"
            onClick={handleTapBead}
            aria-label={`${activePhrase} — العدد ${count}. اضغط للتسبيح`}
            className={`relative w-[276px] h-[276px] sm:w-[296px] sm:h-[296px] rounded-full flex items-center justify-center select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] transition-transform duration-75 ${
              pressed ? 'scale-[0.97]' : 'scale-100'
            }`}
          >
            {/* Flat Circular 33/34-Bead Ring (Pure 2D SVG — Zero 3D Gradients, Zero Shadows) */}
            <svg
              viewBox="0 0 280 280"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              {/* Soft flat inner circle disc */}
              <circle
                cx={CX}
                cy={CY}
                r={RING_RADIUS - 18}
                className="fill-[#F3EDE0] dark:fill-[#181D29] stroke-[#E0D4BE] dark:stroke-[#262D3D]"
                strokeWidth="1.2"
              />

              {/* Circular flat thread connecting all beads */}
              <circle
                cx={CX}
                cy={CY}
                r={RING_RADIUS}
                fill="none"
                className="stroke-[#D8CBB3] dark:stroke-[#2A3142]"
                strokeWidth="1.6"
              />

              {/* 33 (or 34) Crisp Flat Circular Beads */}
              {beads.map((b) => {
                const r = b.isCurrent ? 7.2 : b.isDivider ? 6.2 : 5.1;
                return (
                  <g key={b.beadNum}>
                    {b.isCurrent && (
                      <circle
                        cx={b.x}
                        cy={b.y}
                        r={10.8}
                        fill="none"
                        stroke={activeColor.swatch}
                        strokeWidth="1.6"
                        strokeOpacity="0.55"
                      />
                    )}
                    <circle
                      cx={b.x}
                      cy={b.y}
                      r={r}
                      fill={b.isFilled ? activeColor.swatch : undefined}
                      className={
                        b.isFilled
                          ? ''
                          : b.isDivider
                          ? 'fill-[#C8B99F] dark:fill-[#3C4559]'
                          : 'fill-[#DDD2BE] dark:fill-[#2B3242]'
                      }
                    />
                  </g>
                );
              })}
            </svg>

            {/* Centered Text & Counter Inside the Flat Ring */}
            <div className="relative z-10 flex flex-col items-center justify-center text-center px-8 pointer-events-none">
              <span className="font-[var(--font-quran)] text-xl sm:text-2xl font-bold text-[#1D1B18] dark:text-[#F5F6FA] leading-snug">
                {activePhrase}
              </span>

              <span className="mt-1.5 font-display text-[56px] sm:text-[62px] leading-none font-bold text-[#1D1B18] dark:text-[#F5F6FA] tabular-nums">
                {count}
              </span>

              <span className="mt-1 text-xs font-bold text-[#805600] dark:text-[#F4B858] tabular-nums">
                {target > 0 ? `من ${target}` : 'مفتوح'}
              </span>

              <span className="mt-2 text-[11px] text-[#665946] dark:text-[#9CA3B2]">
                اضغط للتسبيح
              </span>
            </div>
          </button>

          {/* Daily Stats Line */}
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[#665946] dark:text-[#9CA3B2] tabular-nums">
            <span>مجموع اليوم: {state.totalToday} تسبيحة</span>
            {state.fatimaCyclesToday > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-[#805600] dark:text-[#FFD9A3]">
                  {state.fatimaCyclesToday}{' '}
                  {state.fatimaCyclesToday === 1 ? 'دورة كاملة' : 'دورات كاملة'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Flat Color Switcher + Android Home Screen Widget Action */}
        <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-[#E6DCCA] dark:border-[#212633] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#665946] dark:text-[#9CA3B2]">
              لون المسبحة: <strong className="text-[#1D1B18] dark:text-[#F5F6FA]">{activeColor.nameAr}</strong>
            </span>

            <div className="flex items-center gap-1.5" role="radiogroup" aria-label="لون المسبحة">
              {FLAT_RING_COLORS.map((col) => {
                const selected = col.id === state.beadMaterial;
                // Keep BeadMaterialId synced cleanly with tasbihStore & Android widget
                const validMat = BEAD_MATERIALS.find((m) => m.id === col.id)?.id ?? 'amber';
                return (
                  <button
                    key={col.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={col.nameAr}
                    onClick={() => tasbihStore.setBeadMaterial(validMat)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 min-h-[38px] text-xs font-semibold border transition-colors ${
                      selected
                        ? 'border-[#805600] dark:border-[#F4B858] bg-[#805600]/10 dark:bg-[#F4B858]/15 text-[#1D1B18] dark:text-[#F5F6FA]'
                        : 'border-transparent text-[#665946] dark:text-[#9CA3B2]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: col.swatch }}
                    />
                    <span className="hidden sm:inline">{col.nameAr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dedicated Android Home Screen Widget Button */}
          <button
            type="button"
            onClick={handlePinAndroidWidget}
            className="w-full rounded-xl bg-[#F3EDE0] dark:bg-[#191E2A] border border-[#DDD1BE] dark:border-[#293042] hover:border-[#C99B3B] px-4 py-3 min-h-[48px] flex items-center justify-between gap-3 text-start transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <WidgetMosaicIcon className="w-[18px] h-[18px] text-[#805600] dark:text-[#F4B858] shrink-0" aria-hidden="true" />
              <div className="flex flex-col min-w-0">
                <span className="font-title text-xs sm:text-sm font-bold text-[#1D1B18] dark:text-[#F5F6FA] truncate">
                  إضافة ويدجت المسبحة للشاشة الرئيسية (أندرويد)
                </span>
                <span className="text-[11px] text-[#665946] dark:text-[#9CA3B2] truncate">
                  سبّح مباشرة من الشاشة الرئيسية بنقرة واحدة بدون فتح التطبيق
                </span>
              </div>
            </div>
            <span className="shrink-0 rounded-lg bg-[#805600] dark:bg-[#F4B858] text-[#FAF7F0] dark:text-[#281800] px-3 py-1.5 text-xs font-bold">
              {isAndroid ? 'إضافة' : floatingWidgetEnabled ? 'مفعّل' : 'تفعيل'}
            </span>
          </button>

          {widgetNotice && (
            <p className="text-center text-xs font-semibold text-[#805600] dark:text-[#FFD9A3]">
              {widgetNotice}
            </p>
          )}
        </div>
      </section>
    );
  }
);

RealisticTasbih.displayName = 'RealisticTasbih';
