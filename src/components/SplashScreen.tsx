import React, { useEffect, useId, useRef, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = React.memo(({ onComplete }) => {
  const [fadingOut, setFadingOut] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const uid = useId().replace(/:/g, '');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fadeDelay = prefersReduced ? 550 : 1250;
    const endDelay = prefersReduced ? 750 : 1550;

    const fadeTimer = window.setTimeout(() => setFadingOut(true), fadeDelay);
    const doneTimer = window.setTimeout(() => onCompleteRef.current(), endDelay);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      role="presentation"
      onClick={() => {
        setFadingOut(true);
        window.setTimeout(() => onCompleteRef.current(), 180);
      }}
      className={`fixed inset-0 z-[1000] bg-[#091626] text-[#F5F6FA] flex flex-col items-center justify-center px-6 select-none overflow-hidden transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Soft warm sanctuary glow behind the Mihrab */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(244,184,88,0.16)_0%,rgba(9,22,38,0)_56%)] animate-soft-breathe"
      />

      <div className="relative z-10 flex flex-col items-center text-center gap-5 animate-sheet-enter">
        {/* Crisp Architectural Mihrab, Crescent & Lantern Emblem */}
        <svg viewBox="0 0 128 128" className="w-24 h-24 drop-shadow-[0_10px_28px_rgba(244,184,88,0.22)]" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-gold`} x1="28" y1="14" x2="98" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF0CE" />
              <stop offset="50%" stopColor="#F4B858" />
              <stop offset="100%" stopColor="#C88823" />
            </linearGradient>
            <radialGradient id={`${uid}-glow`} cx="65" cy="67" r="18" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFD992" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#FFD992" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle Celestial Halo Ring */}
          <circle
            cx="64"
            cy="62"
            r="56"
            stroke="#F4B858"
            strokeOpacity="0.18"
            strokeWidth="1"
            strokeDasharray="3 5"
            className="animate-seal-spin-slow"
            style={{ transformOrigin: '64px 62px' }}
          />

          {/* Outer Mihrab Pointed Archway */}
          <path
            d="M34 103 V58 L38.5 53 L34 48 C35.5 33 47 22.5 64 16 C81 22.5 92.5 33 94 48 L89.5 53 L94 58 V103 Z"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Inner Mihrab Archway */}
          <path
            d="M41.5 95.5 V58.5 L45.8 53 L41.5 47.5 C43 36 51.5 28 64 23 C76.5 28 85 36 86.5 47.5 L82.2 53 L86.5 58.5 V95.5 Z"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          {/* Miter Lines & Apex Detail */}
          <path
            d="M64 16 V23 M34 103 L41.5 95.5 M94 103 L86.5 95.5"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2.1"
            strokeLinecap="round"
          />

          {/* Warm Lantern Bloom */}
          <circle cx="65" cy="67" r="18" fill={`url(#${uid}-glow)`} />

          {/* Crescent Moon */}
          <path
            d="M67 48.5 A17.5 17.5 0 1 0 81.5 74.5 A14.2 14.2 0 0 1 67 48.5 Z"
            fill={`url(#${uid}-gold)`}
          />

          {/* Suspended Sanctuary Lantern */}
          <line x1="65.5" y1="49.5" x2="65.5" y2="58.5" stroke="#FFE9BA" strokeWidth="1.4" strokeLinecap="round" />
          <path
            d="M62 61 C62 59.2 63.5 58 65.5 58 C67.5 58 69 59.2 69 61 V70 L65.5 73.5 L62 70 Z"
            fill={`url(#${uid}-gold)`}
          />
          <ellipse cx="65.5" cy="65.5" rx="1.2" ry="2.2" fill="#FFF9E8" />
        </svg>

        <div className="flex flex-col items-center gap-1.5">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F6FA]">
            صلاتك
          </h1>
          <p className="font-body text-[13px] text-[#C8D0DF]">
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>
        </div>

        {/* Ultra-slim minimalist progress hairline */}
        <div dir="ltr" className="relative mt-2 w-24 h-[2px] rounded-full overflow-hidden bg-white/12">
          <div className="absolute inset-0 bg-gradient-to-r from-[#F4B858] to-[#FFE3B3] animate-splash-fill" />
        </div>
      </div>
    </div>
  );
});

SplashScreen.displayName = 'SplashScreen';
