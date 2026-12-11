import React, { useEffect, useRef, useState } from 'react';
import appIconSrc from '../assets/images/salat_app_icon_1796955927758.jpg';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = React.memo(({ onComplete }) => {
  const [fadingOut, setFadingOut] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fadeDelay = prefersReduced ? 450 : 1150;
    const endDelay = prefersReduced ? 650 : 1550;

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
      className={`fixed inset-0 z-[1000] bg-[#0D1522] text-[#F5F6FA] flex flex-col items-center justify-center px-6 select-none transition-opacity duration-400 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle Golden Ambient Halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(244,184,88,0.16)_0%,rgba(13,21,34,0.6)_44%,rgba(13,21,34,1)_82%)]"
      />

      <div className="relative z-10 flex flex-col items-center text-center gap-6">
        {/* App Emblem Container */}
        <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-[28px] overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.65),0_0_40px_rgba(244,184,88,0.18)] border border-[#F4B858]/25 bg-[#0D1522] flex items-center justify-center">
          {!imgFailed ? (
            <img
              src={appIconSrc}
              alt="شعار تطبيق صلاتك"
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <svg viewBox="0 0 64 64" className="w-20 h-20" fill="none" aria-hidden="true">
              <rect x="14" y="14" width="36" height="36" rx="4" stroke="#F4B858" strokeWidth="2.2" />
              <rect
                x="14"
                y="14"
                width="36"
                height="36"
                rx="4"
                transform="rotate(45 32 32)"
                stroke="#F4B858"
                strokeWidth="2.2"
              />
              <path
                d="M36 22a10 10 0 1 0 6 15 8 8 0 0 1-6-15Z"
                fill="#FFD9A3"
              />
            </svg>
          )}
        </div>

        {/* Title & Quiet Tagline */}
        <div className="flex flex-col items-center gap-1.5">
          <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#F5F6FA] tracking-tight text-balance">
            صلاتك
          </h1>
          <p className="font-body text-sm text-[#D7D9E0]">
            حافظ على صلاتك · فبها تطمئن القلوب
          </p>
        </div>

        {/* Steady Subtle Accent Line (no blink/pulse re-render illusion) */}
        <div className="w-24 h-0.5 rounded-full overflow-hidden bg-[#2A2E37] mt-1">
          <div className="h-full w-full bg-gradient-to-l from-[#FFD9A3] via-[#F4B858] to-transparent" />
        </div>
      </div>
    </div>
  );
});

SplashScreen.displayName = 'SplashScreen';
