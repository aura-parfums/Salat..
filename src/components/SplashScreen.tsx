import React, { useEffect, useRef, useState } from 'react';
import appEmblemImg from '../assets/images/salat_app_icon_v2_1797088717521.jpg';

interface SplashScreenProps {
  onComplete: () => void;
  subtitle?: string;
}

export const SplashScreen: React.FC<SplashScreenProps> = React.memo(
  ({ onComplete, subtitle = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ' }) => {
    const [fadingOut, setFadingOut] = useState(false);
    const [imgFailed, setImgFailed] = useState(false);
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;

    useEffect(() => {
      const isLite =
        typeof document !== 'undefined' &&
        (document.documentElement.classList.contains('lite-mode') ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches);

      const fadeDelay = isLite ? 420 : 880;
      const endDelay = isLite ? 560 : 1100;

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
          window.setTimeout(() => onCompleteRef.current(), 120);
        }}
        className={`fixed inset-0 z-[1000] bg-[#0B0F18] text-[#F5F6FA] flex flex-col items-center justify-center px-6 select-none overflow-hidden transition-opacity duration-200 ${
          fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="relative z-10 flex flex-col items-center text-center gap-4">
          {!imgFailed ? (
            <img
              src={appEmblemImg}
              alt="شعار تطبيق صلاتك"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-24 h-24 rounded-3xl object-cover border border-[#F4B858]/35 shadow-[0_14px_36px_rgba(244,184,88,0.18)]"
            />
          ) : (
            <svg viewBox="0 0 128 128" className="w-24 h-24" fill="none" aria-hidden="true">
              <path
                d="M34 103 V58 L38.5 53 L34 48 C35.5 33 47 22.5 64 16 C81 22.5 92.5 33 94 48 L89.5 53 L94 58 V103 Z"
                stroke="#F4B858"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path
                d="M67 48.5 A17.5 17.5 0 1 0 81.5 74.5 A14.2 14.2 0 0 1 67 48.5 Z"
                fill="#F4B858"
              />
            </svg>
          )}

          <div className="flex flex-col items-center gap-1">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F6FA]">
              صلاتك
            </h1>
            <p className="font-body text-[13px] text-[#C8D0DF]">{subtitle}</p>
          </div>

          <div
            dir="ltr"
            className="relative mt-2 w-28 h-[3px] rounded-full overflow-hidden bg-white/15"
          >
            <div className="absolute inset-0 bg-[#F4B858] animate-splash-fill" />
          </div>
        </div>
      </div>
    );
  }
);

SplashScreen.displayName = 'SplashScreen';
