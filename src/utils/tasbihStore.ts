import { FATIMA_TASBIH_PHASES, FREE_TASBIH_PHRASES } from '../data/adhkar';
import { triggerHaptic } from './haptics';
import { uiSounds } from './uiSounds';

export type TasbihMode = 'fatima' | 'free';
export type BeadMaterialId = 'amber' | 'emerald' | 'oud' | 'pearl';
export type FreeTasbihTarget = 33 | 100 | 0;

export interface TasbihState {
  dateKey: string;
  mode: TasbihMode;
  fatimaIndex: number;
  fatimaPhaseCount: number;
  fatimaCyclesToday: number;
  freePhraseIndex: number;
  freeCount: number;
  freeTarget: FreeTasbihTarget;
  beadMaterial: BeadMaterialId;
  totalBeadsMoved: number;
  totalToday: number;
  updatedAt: number;
}

export interface BeadMaterialStyle {
  id: BeadMaterialId;
  nameAr: string;
  swatchHex: string;
  beadGradient: string;
  beadShadow: string;
  cordColor: string;
  tasselColor: string;
  imamGradient: string;
}

export const BEAD_MATERIALS: BeadMaterialStyle[] = [
  {
    id: 'amber',
    nameAr: 'كهرمان',
    swatchHex: '#D99126',
    beadGradient: 'radial-gradient(circle at 32% 28%, #FFE8AE 0%, #E7A238 38%, #9A550B 78%, #542802 100%)',
    beadShadow: 'inset 0 -3px 6px rgba(45,18,0,0.65), 0 4px 8px rgba(0,0,0,0.35)',
    cordColor: '#C59A4B',
    tasselColor: '#D49A3A',
    imamGradient: 'linear-gradient(180deg, #FFE4A0 0%, #C77C1A 52%, #6E3905 100%)',
  },
  {
    id: 'emerald',
    nameAr: 'عقيق زمردي',
    swatchHex: '#1F7A5A',
    beadGradient: 'radial-gradient(circle at 32% 28%, #8CE2BF 0%, #278B67 38%, #104E3A 78%, #06281E 100%)',
    beadShadow: 'inset 0 -3px 6px rgba(2,24,16,0.7), 0 4px 8px rgba(0,0,0,0.35)',
    cordColor: '#B59B61',
    tasselColor: '#258160',
    imamGradient: 'linear-gradient(180deg, #7CD6B2 0%, #1F7456 52%, #0B3A2A 100%)',
  },
  {
    id: 'oud',
    nameAr: 'خشب العود',
    swatchHex: '#6F4324',
    beadGradient: 'radial-gradient(circle at 32% 28%, #C48F62 0%, #7B4A27 40%, #442510 78%, #211005 100%)',
    beadShadow: 'inset 0 -3px 6px rgba(18,8,2,0.75), 0 4px 8px rgba(0,0,0,0.38)',
    cordColor: '#B68A4C',
    tasselColor: '#7C4B28',
    imamGradient: 'linear-gradient(180deg, #B98356 0%, #6B3E1F 52%, #2F1708 100%)',
  },
  {
    id: 'pearl',
    nameAr: 'لؤلؤ عاجي',
    swatchHex: '#E5DCCB',
    beadGradient: 'radial-gradient(circle at 32% 28%, #FFFFFF 0%, #F1E8D7 42%, #C4B49A 80%, #8C7B63 100%)',
    beadShadow: 'inset 0 -3px 6px rgba(90,74,50,0.45), 0 4px 8px rgba(0,0,0,0.28)',
    cordColor: '#B89A58',
    tasselColor: '#D6B87A',
    imamGradient: 'linear-gradient(180deg, #FFFDF8 0%, #DFD3BC 52%, #9B8A6E 100%)',
  },
];

export function getBeadMaterial(id: BeadMaterialId): BeadMaterialStyle {
  return BEAD_MATERIALS.find((m) => m.id === id) ?? BEAD_MATERIALS[0];
}

const STORAGE_TASBIH_KEY = 'prayer_app_tasbih_store_v2';

interface NativeTasbihBridge extends Window {
  SalatNative?: {
    syncTasbihState?: (json: string) => void;
    getTasbihWidgetState?: () => string;
    requestPinTasbihWidget?: () => boolean;
    requestPinPrayerWidget?: () => boolean;
    isPinWidgetSupported?: () => boolean;
  };
}

function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createDefaultState(dateKey = getTodayDateKey()): TasbihState {
  return {
    dateKey,
    mode: 'fatima',
    fatimaIndex: 0,
    fatimaPhaseCount: 0,
    fatimaCyclesToday: 0,
    freePhraseIndex: 0,
    freeCount: 0,
    freeTarget: 33,
    beadMaterial: 'amber',
    totalBeadsMoved: 0,
    totalToday: 0,
    updatedAt: Date.now(),
  };
}

function loadFromStorage(): TasbihState {
  const today = getTodayDateKey();
  try {
    const raw = localStorage.getItem(STORAGE_TASBIH_KEY);
    if (!raw) return createDefaultState(today);
    const parsed = JSON.parse(raw) as Partial<TasbihState>;
    const sameDay = parsed.dateKey === today;
    const validMaterial =
      parsed.beadMaterial && BEAD_MATERIALS.some((m) => m.id === parsed.beadMaterial)
        ? parsed.beadMaterial
        : 'amber';
    return {
      dateKey: today,
      mode: parsed.mode === 'free' ? 'free' : 'fatima',
      fatimaIndex:
        sameDay && typeof parsed.fatimaIndex === 'number' && parsed.fatimaIndex >= 0 && parsed.fatimaIndex <= 2
          ? parsed.fatimaIndex
          : 0,
      fatimaPhaseCount:
        sameDay && typeof parsed.fatimaPhaseCount === 'number' && parsed.fatimaPhaseCount >= 0
          ? parsed.fatimaPhaseCount
          : 0,
      fatimaCyclesToday:
        sameDay && typeof parsed.fatimaCyclesToday === 'number' && parsed.fatimaCyclesToday >= 0
          ? parsed.fatimaCyclesToday
          : 0,
      freePhraseIndex:
        typeof parsed.freePhraseIndex === 'number' &&
        parsed.freePhraseIndex >= 0 &&
        parsed.freePhraseIndex < FREE_TASBIH_PHRASES.length
          ? parsed.freePhraseIndex
          : 0,
      freeCount: sameDay && typeof parsed.freeCount === 'number' && parsed.freeCount >= 0 ? parsed.freeCount : 0,
      freeTarget:
        parsed.freeTarget === 33 || parsed.freeTarget === 100 || parsed.freeTarget === 0
          ? parsed.freeTarget
          : 33,
      beadMaterial: validMaterial,
      totalBeadsMoved:
        typeof parsed.totalBeadsMoved === 'number' && parsed.totalBeadsMoved >= 0 ? parsed.totalBeadsMoved : 0,
      totalToday: sameDay && typeof parsed.totalToday === 'number' && parsed.totalToday >= 0 ? parsed.totalToday : 0,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return createDefaultState(today);
  }
}

export function getActiveTasbihPhrase(state: TasbihState): string {
  if (state.mode === 'fatima') {
    return FATIMA_TASBIH_PHASES[state.fatimaIndex]?.phraseAr ?? FATIMA_TASBIH_PHASES[0].phraseAr;
  }
  return FREE_TASBIH_PHRASES[state.freePhraseIndex] ?? FREE_TASBIH_PHRASES[0];
}

export function getActiveTasbihCountAndTarget(state: TasbihState): { count: number; target: number } {
  if (state.mode === 'fatima') {
    const phase = FATIMA_TASBIH_PHASES[state.fatimaIndex] ?? FATIMA_TASBIH_PHASES[0];
    return { count: state.fatimaPhaseCount, target: phase.target };
  }
  return { count: state.freeCount, target: state.freeTarget };
}

type Listener = (state: TasbihState) => void;

class TasbihStore {
  private state: TasbihState = loadFromStorage();
  private listeners = new Set<Listener>();
  private persistTimer: number | null = null;
  private lastTapAt = 0;

  public getState(): TasbihState {
    const today = getTodayDateKey();
    if (this.state.dateKey !== today) {
      this.state = {
        ...this.state,
        dateKey: today,
        fatimaIndex: 0,
        fatimaPhaseCount: 0,
        fatimaCyclesToday: 0,
        freeCount: 0,
        totalToday: 0,
        updatedAt: Date.now(),
      };
      this.schedulePersist(true);
    }
    return this.state;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  private syncToNative(state: TasbihState): void {
    try {
      const native = (window as NativeTasbihBridge).SalatNative;
      if (!native?.syncTasbihState) return;
      const { count, target } = getActiveTasbihCountAndTarget(state);
      native.syncTasbihState(
        JSON.stringify({
          dateKey: state.dateKey,
          mode: state.mode,
          phrase: getActiveTasbihPhrase(state),
          fatimaIndex: state.fatimaIndex,
          fatimaPhaseCount: state.fatimaPhaseCount,
          fatimaCyclesToday: state.fatimaCyclesToday,
          freePhraseIndex: state.freePhraseIndex,
          freeCount: state.freeCount,
          freeTarget: state.freeTarget,
          count,
          target,
          beadMaterial: state.beadMaterial,
          totalToday: state.totalToday,
          updatedAt: state.updatedAt,
        })
      );
    } catch {
      // Ignore bridge error
    }
  }

  private schedulePersist(immediate = false): void {
    const flush = () => {
      this.persistTimer = null;
      try {
        localStorage.setItem(STORAGE_TASBIH_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore storage error
      }
      this.syncToNative(this.state);
    };

    if (immediate) {
      if (this.persistTimer !== null) {
        window.clearTimeout(this.persistTimer);
        this.persistTimer = null;
      }
      flush();
      return;
    }

    if (this.persistTimer !== null) return;
    this.persistTimer = window.setTimeout(flush, 260);
  }

  public syncFromNativeWidget(): void {
    try {
      const native = (window as NativeTasbihBridge).SalatNative;
      if (!native?.getTasbihWidgetState) return;
      const raw = native.getTasbihWidgetState();
      if (!raw) return;
      const remote = JSON.parse(raw) as Partial<TasbihState>;
      const base = this.getState();
      if (
        typeof remote.updatedAt === 'number' &&
        remote.updatedAt > base.updatedAt &&
        remote.dateKey === getTodayDateKey()
      ) {
        const nextTotalToday =
          typeof remote.totalToday === 'number' ? Math.max(0, remote.totalToday) : base.totalToday;
        const deltaBeads = Math.max(0, nextTotalToday - base.totalToday);
        const validMaterial =
          remote.beadMaterial && BEAD_MATERIALS.some((m) => m.id === remote.beadMaterial)
            ? remote.beadMaterial
            : base.beadMaterial;
        const nextFreeTarget: FreeTasbihTarget =
          remote.freeTarget === 33 || remote.freeTarget === 100 || remote.freeTarget === 0
            ? remote.freeTarget
            : base.freeTarget;

        this.state = {
          ...base,
          mode: remote.mode === 'free' ? 'free' : 'fatima',
          fatimaIndex:
            typeof remote.fatimaIndex === 'number' ? Math.max(0, Math.min(2, remote.fatimaIndex)) : base.fatimaIndex,
          fatimaPhaseCount:
            typeof remote.fatimaPhaseCount === 'number' ? Math.max(0, remote.fatimaPhaseCount) : base.fatimaPhaseCount,
          fatimaCyclesToday:
            typeof remote.fatimaCyclesToday === 'number' ? Math.max(0, remote.fatimaCyclesToday) : base.fatimaCyclesToday,
          freePhraseIndex:
            typeof remote.freePhraseIndex === 'number'
              ? Math.max(0, Math.min(FREE_TASBIH_PHRASES.length - 1, remote.freePhraseIndex))
              : base.freePhraseIndex,
          freeCount: typeof remote.freeCount === 'number' ? Math.max(0, remote.freeCount) : base.freeCount,
          freeTarget: nextFreeTarget,
          beadMaterial: validMaterial,
          totalToday: nextTotalToday,
          totalBeadsMoved: base.totalBeadsMoved + deltaBeads,
          updatedAt: remote.updatedAt,
        };
        try {
          localStorage.setItem(STORAGE_TASBIH_KEY, JSON.stringify(this.state));
        } catch {
          // Ignore storage error
        }
        this.emit();
      }
    } catch {
      // Ignore bridge error
    }
  }

  public tap(): { milestone: 'none' | 'phase' | 'cycle' } {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastTapAt < 28) return { milestone: 'none' };
    this.lastTapAt = now;

    const prev = this.getState();
    let milestone: 'none' | 'phase' | 'cycle' = 'none';

    if (prev.mode === 'fatima') {
      const currentPhase = FATIMA_TASBIH_PHASES[prev.fatimaIndex] ?? FATIMA_TASBIH_PHASES[0];
      const nextCount = prev.fatimaPhaseCount + 1;

      if (nextCount >= currentPhase.target) {
        if (prev.fatimaIndex < FATIMA_TASBIH_PHASES.length - 1) {
          milestone = 'phase';
          this.state = {
            ...prev,
            fatimaIndex: prev.fatimaIndex + 1,
            fatimaPhaseCount: 0,
            totalBeadsMoved: prev.totalBeadsMoved + 1,
            totalToday: prev.totalToday + 1,
            updatedAt: Date.now(),
          };
        } else {
          milestone = 'cycle';
          this.state = {
            ...prev,
            fatimaIndex: 0,
            fatimaPhaseCount: 0,
            fatimaCyclesToday: prev.fatimaCyclesToday + 1,
            totalBeadsMoved: prev.totalBeadsMoved + 1,
            totalToday: prev.totalToday + 1,
            updatedAt: Date.now(),
          };
        }
      } else {
        this.state = {
          ...prev,
          fatimaPhaseCount: nextCount,
          totalBeadsMoved: prev.totalBeadsMoved + 1,
          totalToday: prev.totalToday + 1,
          updatedAt: Date.now(),
        };
      }
    } else {
      const nextCount = prev.freeCount + 1;
      const reachedTarget = prev.freeTarget > 0 && nextCount % prev.freeTarget === 0;
      if (nextCount % 100 === 0) {
        milestone = 'cycle';
      } else if (reachedTarget || nextCount % 33 === 0) {
        milestone = 'phase';
      }

      this.state = {
        ...prev,
        freeCount: nextCount,
        totalBeadsMoved: prev.totalBeadsMoved + 1,
        totalToday: prev.totalToday + 1,
        updatedAt: Date.now(),
      };
    }

    this.emit();
    this.schedulePersist(false);

    try {
      if (milestone === 'cycle') {
        triggerHaptic('celebrate');
        uiSounds.playSuccessChime();
      } else if (milestone === 'phase') {
        triggerHaptic('success');
        uiSounds.playTasbihCycleChime();
      } else {
        triggerHaptic('tap');
        uiSounds.playTasbihTick();
      }
    } catch {
      // Never allow audio or haptic errors to interrupt counting
    }

    return { milestone };
  }

  public resetCurrent(): void {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    const prev = this.getState();
    this.state =
      prev.mode === 'fatima'
        ? { ...prev, fatimaIndex: 0, fatimaPhaseCount: 0, updatedAt: Date.now() }
        : { ...prev, freeCount: 0, updatedAt: Date.now() };
    this.emit();
    this.schedulePersist(true);
  }

  public setMode(mode: TasbihMode): void {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    this.state = { ...this.getState(), mode, updatedAt: Date.now() };
    this.emit();
    this.schedulePersist(true);
  }

  public setFatimaPhase(index: number): void {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    this.state = {
      ...this.getState(),
      mode: 'fatima',
      fatimaIndex: Math.max(0, Math.min(FATIMA_TASBIH_PHASES.length - 1, index)),
      fatimaPhaseCount: 0,
      updatedAt: Date.now(),
    };
    this.emit();
    this.schedulePersist(true);
  }

  public setFreePhrase(index: number): void {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    this.state = {
      ...this.getState(),
      mode: 'free',
      freePhraseIndex: Math.max(0, Math.min(FREE_TASBIH_PHRASES.length - 1, index)),
      updatedAt: Date.now(),
    };
    this.emit();
    this.schedulePersist(true);
  }

  public setFreeTarget(target: FreeTasbihTarget): void {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    this.state = { ...this.getState(), freeTarget: target, updatedAt: Date.now() };
    this.emit();
    this.schedulePersist(true);
  }

  public setBeadMaterial(material: BeadMaterialId): void {
    triggerHaptic('tap');
    uiSounds.playSoftTap();
    this.state = { ...this.getState(), beadMaterial: material, updatedAt: Date.now() };
    this.emit();
    this.schedulePersist(true);
  }
}

export const tasbihStore = new TasbihStore();

export function requestNativePinTasbihWidget(): boolean {
  try {
    const native = (window as NativeTasbihBridge).SalatNative;
    return Boolean(native?.requestPinTasbihWidget?.());
  } catch {
    return false;
  }
}

export function requestNativePinPrayerWidget(): boolean {
  try {
    const native = (window as NativeTasbihBridge).SalatNative;
    return Boolean(native?.requestPinPrayerWidget?.());
  } catch {
    return false;
  }
}

export function isNativeAndroidShell(): boolean {
  return typeof window !== 'undefined' && Boolean((window as NativeTasbihBridge).SalatNative);
}
