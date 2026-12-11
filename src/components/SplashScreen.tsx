import React, { useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = React.memo(({ onComplete }) => {
  const [fadingOut, setFadingOut] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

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
      className={`fixed inset-0 z-[1000] bg-[#0A0D14] text-[#F5F6FA] flex flex-col items-center justify-center px-6 select-none overflow-hidden transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Bare whisper of warm ambient gold behind the mark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(244,184,88,0.08)_0%,rgba(10,13,20,0)_56%)]"
      />

      <div className="relative z-10 flex flex-col items-center text-center gap-5 animate-sheet-enter">
        {/* Clean, minimal vector crescent & 8-pointed star mark */}
        <svg viewBox="0 0 72 72" className="w-16 h-16" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="splashGoldGrad" x1="14" y1="10" x2="58" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFE6BA" />
              <stop offset="55%" stopColor="#F4B858" />
              <stop offset="100%" stopColor="#B87E1E" />
            </linearGradient>
          </defs>
          {/* Slender Crescent */}
          <path
            d="M41.5 14C29.6 14 20 23.6 20 35.5C20 47.4 29.6 57 41.5 57C46.3 57 50.8 55.4 54.4 52.7C47.7 53.7 41.2 49.4 39.2 42.6C37.2 35.8 40.3 28.5 46.5 24.8C48.8 23.4 51.5 22.8 54 23C50.6 17.5 46.4 14 41.5 14Z"
            fill="url(#splashGoldGrad)"
          />
          {/* Minimal 8-point Khatam Star */}
          <rect
            x="41.5"
            y="29.5"
            width="9.5"
            height="9.5"
            rx="1.2"
            stroke="#FFD9A3"
            strokeWidth="1.6"
          />
          <rect
            x="41.5"
            y="29.5"
            width="9.5"
            height="9.5"
            rx="1.2"
            transform="rotate(45 46.25 34.25)"
            stroke="#FFD9A3"
            strokeWidth="1.6"
          />
        </svg>

        <div className="flex flex-col items-center gap-1.5">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F6FA]">
            صلاتك
          </h1>
          <p className="font-body text-[13px] text-[#A9ABB4]">
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>
        </div>

        {/* Ultra-slim minimalist progress hairline */}
        <div className="relative mt-2 w-24 h-[2px] rounded-full overflow-hidden bg-white/10">
          <div className="absolute inset-0 bg-gradient-to-l from-[#FFE3B3] to-[#F4B858] animate-splash-fill" />
        </div>
      </div>
    </div>
  );
});

SplashScreen.displayName = 'SplashScreen';
