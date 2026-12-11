import { useCallback, useEffect, useRef, useState } from 'react';
import { Coordinates, Qibla } from 'adhan';

export type CompassSensorSource =
  | 'native-fused'
  | 'absolute'
  | 'webkit'
  | 'relative'
  | 'none';

export type CompassAccuracy = 'high' | 'medium' | 'low';

interface NativeCompassWindow extends Window {
  SalatNative?: {
    startCompass?: (lat: number, lng: number) => void;
    stopCompass?: () => void;
  };
  __onSalatCompassHeading?: (headingDeg: number, accuracy: number) => void;
}

interface IOSDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

export function computeExactKaabaBearing(latitude: number, longitude: number): number {
  const deg = Qibla(new Coordinates(latitude, longitude));
  return Math.round(deg * 10) / 10;
}

export function getArabicCardinalDirection(deg: number): string {
  const normalized = normalizeAngle(deg);
  const dirs = [
    'الشمال',
    'الشمال الشرقي',
    'الشرق',
    'الجنوب الشرقي',
    'الجنوب',
    'الجنوب الغربي',
    'الغرب',
    'الشمال الغربي',
  ];
  const idx = Math.round(normalized / 45) % 8;
  return dirs[idx];
}

interface UseInlineQiblaOptions {
  cityLatitude: number;
  cityLongitude: number;
}

export interface InlineQiblaState {
  active: boolean;
  headingDeg: number | null;
  qiblaDeg: number;
  deltaDeg: number | null;
  isAligned: boolean;
  usingGps: boolean;
  sensorSource: CompassSensorSource;
  sensorAccuracy: CompassAccuracy;
  noSensorDetected: boolean;
  permissionError: string | null;
  startCompass: () => Promise<void>;
  stopCompass: () => void;
}

export function useInlineQiblaCompass({
  cityLatitude,
  cityLongitude,
}: UseInlineQiblaOptions): InlineQiblaState {
  const [active, setActive] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number; isGps: boolean }>({
    lat: cityLatitude,
    lng: cityLongitude,
    isGps: false,
  });
  const [headingDeg, setHeadingDeg] = useState<number | null>(null);
  const [sensorSource, setSensorSource] = useState<CompassSensorSource>('none');
  const [sensorAccuracy, setSensorAccuracy] = useState<CompassAccuracy>('high');
  const [noSensorDetected, setNoSensorDetected] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  // Circular smoothing vector on unit circle so 359° <-> 1° never jumps
  const smoothVecRef = useRef<{ x: number; y: number } | null>(null);
  const wasAlignedRef = useRef(false);

  // Sync city changes when GPS is not locked
  useEffect(() => {
    setCoords((prev) =>
      prev.isGps ? prev : { lat: cityLatitude, lng: cityLongitude, isGps: false }
    );
  }, [cityLatitude, cityLongitude]);

  const pushHeadingSample = useCallback(
    (rawHeading: number, source: CompassSensorSource, accuracy: CompassAccuracy) => {
      const normalized = normalizeAngle(rawHeading);
      const rad = (normalized * Math.PI) / 180;
      const alpha = source === 'native-fused' ? 0.25 : 0.2;

      if (!smoothVecRef.current) {
        smoothVecRef.current = { x: Math.cos(rad), y: Math.sin(rad) };
      } else {
        smoothVecRef.current = {
          x: smoothVecRef.current.x * (1 - alpha) + Math.cos(rad) * alpha,
          y: smoothVecRef.current.y * (1 - alpha) + Math.sin(rad) * alpha,
        };
      }

      const smoothedRad = Math.atan2(smoothVecRef.current.y, smoothVecRef.current.x);
      const smoothedDeg = normalizeAngle((smoothedRad * 180) / Math.PI);

      setHeadingDeg(smoothedDeg);
      setSensorSource(source);
      setSensorAccuracy(accuracy);
      setNoSensorDetected(false);
    },
    []
  );

  const stopCompass = useCallback(() => {
    setActive(false);
    setNoSensorDetected(false);
    setPermissionError(null);
    smoothVecRef.current = null;
    wasAlignedRef.current = false;
    const win = window as NativeCompassWindow;
    win.SalatNative?.stopCompass?.();
  }, []);

  const startCompass = useCallback(async () => {
    setPermissionError(null);
    setNoSensorDetected(false);
    smoothVecRef.current = null;
    wasAlignedRef.current = false;

    // iOS 13+ requires explicit permission inside user gesture
    const DOE = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & DeviceOrientationConstructorWithPermission)
      | undefined;
    if (DOE && typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          setPermissionError('يرجى السماح بالوصول إلى مستشعر الاتجاه لتشغيل البوصلة');
          return;
        }
      } catch {
        setPermissionError('تعذّر طلب صلاحية مستشعر الاتجاه');
        return;
      }
    }

    setActive(true);

    // Refine coordinates silently via GPS for pinpoint street-level Qibla azimuth
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            isGps: true,
          });
          const win = window as NativeCompassWindow;
          win.SalatNative?.startCompass?.(pos.coords.latitude, pos.coords.longitude);
        },
        () => {
          // Keep selected city coordinates silently if GPS unavailable
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
      );
    }
  }, []);

  useEffect(() => {
    if (!active) return;

    const win = window as NativeCompassWindow;
    let receivedSample = false;

    // 1. Prefer Android Native Tilt-Compensated True-North Sensor Fusion if available
    if (win.SalatNative?.startCompass) {
      win.__onSalatCompassHeading = (deg: number, accCode: number) => {
        receivedSample = true;
        const acc: CompassAccuracy =
          accCode >= 3 ? 'high' : accCode === 2 ? 'medium' : 'low';
        pushHeadingSample(deg, 'native-fused', acc);
      };
      win.SalatNative.startCompass(coords.lat, coords.lng);
    }

    // 2. Web Sensors (deviceorientationabsolute + Safari webkitCompassHeading)
    const getScreenOffset = () => {
      try {
        return window.screen?.orientation?.angle ?? 0;
      } catch {
        return 0;
      }
    };

    const handleAbsoluteOrientation = (event: DeviceOrientationEvent) => {
      if (win.SalatNative?.startCompass && receivedSample) return;
      if (typeof event.alpha !== 'number') return;
      receivedSample = true;
      const heading = 360 - event.alpha + getScreenOffset();
      pushHeadingSample(heading, 'absolute', 'high');
    };

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (win.SalatNative?.startCompass && receivedSample) return;
      const iosEvent = event as IOSDeviceOrientationEvent;

      if (typeof iosEvent.webkitCompassHeading === 'number' && !Number.isNaN(iosEvent.webkitCompassHeading)) {
        receivedSample = true;
        const rawAcc = iosEvent.webkitCompassAccuracy;
        const acc: CompassAccuracy =
          typeof rawAcc === 'number'
            ? rawAcc <= 15
              ? 'high'
              : rawAcc <= 35
              ? 'medium'
              : 'low'
            : 'high';
        pushHeadingSample(iosEvent.webkitCompassHeading + getScreenOffset(), 'webkit', acc);
        return;
      }

      if (event.absolute && typeof event.alpha === 'number') {
        receivedSample = true;
        pushHeadingSample(360 - event.alpha + getScreenOffset(), 'absolute', 'high');
      } else if (typeof event.alpha === 'number' && !receivedSample) {
        // Relative gyro fallback only if no absolute sample has arrived
        pushHeadingSample(360 - event.alpha + getScreenOffset(), 'relative', 'medium');
      }
    };

    window.addEventListener('deviceorientationabsolute' as keyof WindowEventMap, handleAbsoluteOrientation as EventListener, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    const noSensorTimer = window.setTimeout(() => {
      if (!receivedSample) {
        setNoSensorDetected(true);
      }
    }, 1600);

    return () => {
      window.clearTimeout(noSensorTimer);
      window.removeEventListener('deviceorientationabsolute' as keyof WindowEventMap, handleAbsoluteOrientation as EventListener, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
      win.SalatNative?.stopCompass?.();
      delete win.__onSalatCompassHeading;
    };
  }, [active, coords.lat, coords.lng, pushHeadingSample]);

  const qiblaDeg = computeExactKaabaBearing(coords.lat, coords.lng);
  const deltaDeg = headingDeg !== null ? shortestAngleDelta(headingDeg, qiblaDeg) : null;
  const isAligned = deltaDeg !== null && Math.abs(deltaDeg) <= 3;

  // Gentle haptic pulse when user aligns precisely with the Kaaba
  useEffect(() => {
    if (!active) {
      wasAlignedRef.current = false;
      return;
    }
    if (isAligned && !wasAlignedRef.current) {
      wasAlignedRef.current = true;
      if ('vibrate' in navigator) {
        try {
          navigator.vibrate(35);
        } catch {
          // Ignore
        }
      }
    } else if (!isAligned && deltaDeg !== null && Math.abs(deltaDeg) > 6) {
      wasAlignedRef.current = false;
    }
  }, [active, isAligned, deltaDeg]);

  return {
    active,
    headingDeg,
    qiblaDeg,
    deltaDeg,
    isAligned,
    usingGps: coords.isGps,
    sensorSource,
    sensorAccuracy,
    noSensorDetected,
    permissionError,
    startCompass,
    stopCompass,
  };
}
