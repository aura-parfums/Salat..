import React, { useEffect, useRef, useState } from 'react';
import { SoundWaveOnIcon } from './SalatIcons';
import { CityLocation } from '../data/cities';
import { adhanAudio } from '../utils/adhanAudio';
import {
  acquireScreenWakeLock,
  clearAdhanMediaSession,
  releaseScreenWakeLock,
  setAdhanMediaSession,
} from '../utils/notificationService';
import { AdhanVoiceId, resolveAdhanVoiceUrl } from '../utils/salatSettings';
import { MinaretWavesCanvas } from './MinaretWavesCanvas';
import minaretArtworkImg from '../assets/images/adhan_minaret_night_v2_1797088717267.jpg';

export const MINARET_ARTWORK_IMAGE = minaretArtworkImg;

interface AdhanScreenProps {
  prayerKey: string;
  city: CityLocation;
  prayerNameAr: string;
  voiceId?: AdhanVoiceId;
  fadeInSeconds?: number;
  onFinishOrDismiss: () => void;
}

export const AdhanScreen: React.FC<AdhanScreenProps> = ({
  prayerKey,
  city,
  prayerNameAr,
  voiceId = 'default',
  fadeInSeconds = 0,
  onFinishOrDismiss,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const minaretStageRef = useRef<HTMLDivElement | null>(null);
  const onFinishRef = useRef(onFinishOrDismiss);
  onFinishRef.current = onFinishOrDismiss;

  // Trigger audio playback, screen wake lock & MediaSession metadata ONCE per Adhan event
  useEffect(() => {
    let mounted = true;

    void acquireScreenWakeLock();
    setAdhanMediaSession(prayerNameAr, city.nameAr, () => {
      adhanAudio.stop();
      onFinishRef.current();
    });

    void resolveAdhanVoiceUrl(voiceId).then((resolvedUrl) => {
      if (!mounted) return;
      return adhanAudio
        .playAzan({
          src: resolvedUrl,
          fadeInSeconds,
          onEnded: () => {
            if (!mounted) return;
            onFinishRef.current();
          },
          onAutoplayBlocked: () => {
            if (!mounted) return;
            setAutoplayBlocked(true);
          },
        })
        .then((started) => {
          if (mounted && started) {
            setAutoplayBlocked(false);
          }
        });
    });

    return () => {
      mounted = false;
      adhanAudio.stop();
      clearAdhanMediaSession();
      void releaseScreenWakeLock();
    };
  }, [prayerKey, prayerNameAr, city.nameAr, voiceId, fadeInSeconds]);

  const handleScreenTapToResumeIfBlocked = async () => {
    if (!autoplayBlocked) return;
    const resolvedUrl = await resolveAdhanVoiceUrl(voiceId);
    const started = await adhanAudio.playAzan({
      src: resolvedUrl,
      fadeInSeconds,
      onEnded: () => onFinishRef.current(),
      onAutoplayBlocked: () => setAutoplayBlocked(true),
    });
    if (started) {
      setAutoplayBlocked(false);
    }
  };

  const handleClose = () => {
    adhanAudio.stop();
    onFinishRef.current();
  };

  return (
    <div
      className="fixed inset-0 z-[9999] w-full bg-[#090E15] text-[#F5F6FA] flex flex-col justify-between overflow-hidden select-none overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={`أذان صلاة ${prayerNameAr}`}
      onClick={handleScreenTapToResumeIfBlocked}
    >
      {/* Subtle atmospheric radial depth matching the minaret twilight sky */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_42%,rgba(244,184,88,0.08)_0%,rgba(16,23,36,0.55)_42%,rgba(9,14,21,1)_82%)]"
      />

      {/* Seamless Borderless Minaret enlarged harmoniously into the dark canvas */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center pt-20 pb-4 overflow-hidden">
        <div
          ref={minaretStageRef}
          className="relative h-[min(86vh,780px)] aspect-[3/4] shrink-0 flex items-center justify-center"
        >
          {!imgFailed ? (
            <img
              src={MINARET_ARTWORK_IMAGE}
              alt="مئذنة مسجد"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-contain object-center minaret-seamless-mask"
            />
          ) : (
            <div className="w-full h-full bg-radial from-[#F4B858]/15 via-[#090E15] to-[#090E15]" />
          )}
        </div>
      </div>

      {/* Full-viewport live audio-reactive acoustic waves radiating from the minaret crescent */}
      <MinaretWavesCanvas anchorRef={minaretStageRef} />

      {/* Top Header */}
      <header className="relative z-10 flex flex-col items-center px-5 pt-10 gap-3">
        <div className="flex flex-col items-center text-center gap-1">
          <span className="text-[14px] font-semibold text-[#FFD9A3]/90 tracking-wide">
            الأذان
          </span>
          <div className="pt-2.5 flex flex-col items-center gap-1">
            <h1 className="font-headline text-[30px] leading-[38px] font-bold text-[#F5F6FA] text-balance drop-shadow-sm">
              صلاة {prayerNameAr}
            </h1>
            <span className="font-body text-[15px] text-[#A9ABB4]">
              {city.nameAr}
            </span>
          </div>
        </div>
      </header>

      {/* Open centerpiece space (only shows tap cue if browser blocked background autoplay) */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-end pb-6 px-5">
        {autoplayBlocked && (
          <button
            type="button"
            onClick={handleScreenTapToResumeIfBlocked}
            className="inline-flex items-center gap-2 rounded-full bg-[#191C23] border border-[#2A2E37] px-4 py-2.5 min-h-[44px] text-xs font-medium text-[#FFD9A3] transition-colors hover:bg-[#272A31]"
          >
            <SoundWaveOnIcon className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>اضغط لتشغيل صوت الأذان</span>
          </button>
        )}
      </main>

      {/* Bottom Primary Action CTA */}
      <footer
        className="relative z-10 w-full max-w-md mx-auto px-5 pb-8 flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          className="w-full inline-flex items-center justify-center rounded-2xl bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] px-6 py-4 min-h-[52px] text-[15px] font-semibold shadow-[0_10px_28px_rgba(244,184,88,0.22)] transition-all duration-150 hover:opacity-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD9A3]"
        >
          <span>إغلاق</span>
        </button>
      </footer>
    </div>
  );
};
