import React, { useEffect, useState } from 'react';
import { CelestialPeriod } from '../utils/prayerService';

const CELESTIAL_STARS = [
  { cx: 36, cy: 34, r: 1.3 },
  { cx: 88, cy: 22, r: 1.0 },
  { cx: 142, cy: 40, r: 1.4 },
  { cx: 204, cy: 19, r: 1.1 },
  { cx: 266, cy: 36, r: 1.5 },
  { cx: 318, cy: 24, r: 1.0 },
  { cx: 62, cy: 76, r: 1.1 },
  { cx: 294, cy: 72, r: 1.2 },
];

export function getSanctuarySkyClasses(period: CelestialPeriod): {
  tint: string;
  aura: string;
  showStars: boolean;
} {
  switch (period) {
    case 'dawn':
      return {
        tint: 'from-[#18203B]/72 via-[#3B263B]/48 to-[#10131A]/94',
        aura: 'bg-[radial-gradient(circle_at_50%_42%,rgba(244,184,88,0.18),transparent_68%)]',
        showStars: true,
      };
    case 'noon':
      return {
        tint: 'from-[#0C2642]/65 via-[#183049]/45 to-[#10131A]/92',
        aura: 'bg-[radial-gradient(circle_at_50%_38%,rgba(255,217,163,0.15),transparent_68%)]',
        showStars: false,
      };
    case 'afternoon':
      return {
        tint: 'from-[#2A2012]/62 via-[#422B14]/45 to-[#10131A]/92',
        aura: 'bg-[radial-gradient(circle_at_50%_44%,rgba(244,184,88,0.18),transparent_68%)]',
        showStars: false,
      };
    case 'sunset':
      return {
        tint: 'from-[#231428]/68 via-[#5A271B]/48 to-[#10131A]/94',
        aura: 'bg-[radial-gradient(circle_at_50%_48%,rgba(244,158,88,0.20),transparent_68%)]',
        showStars: false,
      };
    case 'night':
    default:
      return {
        tint: 'from-[#060B18]/74 via-[#0E172C]/50 to-[#10131A]/95',
        aura: 'bg-[radial-gradient(circle_at_50%_44%,rgba(244,184,88,0.14),transparent_68%)]',
        showStars: true,
      };
  }
}

interface SanctuaryHeroBannerProps {
  celestialPeriod: CelestialPeriod;
  heroImageSrc: string;
  ariaLabel: string;
  topStart?: React.ReactNode;
  topEnd?: React.ReactNode;
  children: React.ReactNode;
}

export const SanctuaryHeroBanner: React.FC<SanctuaryHeroBannerProps> = React.memo(
  ({ celestialPeriod, heroImageSrc, ariaLabel, topStart, topEnd, children }) => {
    const [imgFailed, setImgFailed] = useState(false);
    const sky = getSanctuarySkyClasses(celestialPeriod);

    useEffect(() => {
      setImgFailed(false);
    }, [heroImageSrc]);

    return (
      <section
        aria-label={ariaLabel}
        className="relative w-full overflow-hidden bg-[#10131A] rounded-b-3xl lg:rounded-3xl lg:border lg:border-[#D4C4B1]/40 dark:lg:border-[#2A2E37] pb-6 mb-4 lg:mb-0 shadow-md dark:shadow-none"
      >
        <div className="absolute inset-0">
          {!imgFailed ? (
            <img
              src={heroImageSrc}
              alt=""
              aria-hidden="true"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1D2027] via-[#281800] to-[#10131A]" />
          )}
          <div className={`absolute inset-0 bg-gradient-to-b ${sky.tint}`} />
          <div className={`absolute inset-0 pointer-events-none ${sky.aura}`} />

          {sky.showStars && (
            <svg
              viewBox="0 0 360 140"
              preserveAspectRatio="xMidYMin slice"
              className="absolute inset-x-0 top-0 w-full h-32 pointer-events-none opacity-75"
              aria-hidden="true"
            >
              {CELESTIAL_STARS.map((star, idx) => (
                <circle key={idx} cx={star.cx} cy={star.cy} r={star.r} fill="#FFE5B8" />
              ))}
            </svg>
          )}
        </div>

        <div className="relative z-10 flex flex-col items-center px-5 pt-5 gap-4">
          {(topStart || topEnd) && (
            <div className="w-full flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">{topStart}</div>
              <div className="flex items-center gap-2 shrink-0">{topEnd}</div>
            </div>
          )}
          {children}
        </div>
      </section>
    );
  }
);

SanctuaryHeroBanner.displayName = 'SanctuaryHeroBanner';
