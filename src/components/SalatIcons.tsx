import React from 'react';

export interface SalatIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
}

/**
 * 1. MosqueHomeIcon — Balanced classical mosque dome with crescent finial and arched doorway
 */
export const MosqueHomeIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    {/* Finial stem & crescent */}
    <path d="M10.8 1.9a1.35 1.35 0 0 0 2.4 0" />
    <path d="M12 3v1.7" />
    {/* Graceful pointed dome */}
    <path
      d="M5.5 12.5c0-3.4 2.4-6 6.5-7.8 4.1 1.8 6.5 4.4 6.5 7.8Z"
      fill="currentColor"
      fillOpacity="0.14"
    />
    {/* Roof ledge & walls */}
    <path d="M3.5 12.5h17" />
    <path d="M5 12.5v8h4.6v-3.6a2.4 2.4 0 0 1 4.8 0v3.6H19v-8" />
    <path d="M3.5 20.5h17" />
  </svg>
);

/**
 * 2. TasbihBeadsIcon — Symmetrical circular prayer beads ring with imamah clasp and 2-strand tassel
 */
export const TasbihBeadsIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    {/* Connecting cord */}
    <circle cx="12" cy="9.8" r="6.2" strokeOpacity="0.4" strokeWidth="1.25" />
    {/* 7 evenly spaced beads around the ring */}
    <circle cx="12" cy="3.6" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="16.85" cy="5.93" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="18.04" cy="11.18" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="14.69" cy="15.39" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="9.31" cy="15.39" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="5.96" cy="11.18" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="7.15" cy="5.93" r="1.4" fill="currentColor" stroke="none" />
    {/* Imamah clasp bead + graceful twin tassel */}
    <path
      d="M12 15.8c1.1 0 1.8.8 1.8 1.8 0 .9-.7 1.6-1.8 1.6s-1.8-.7-1.8-1.6c0-1 .7-1.8 1.8-1.8Z"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <path d="M11.3 19.3L10.3 21.6" />
    <path d="M12.7 19.3l1 2.3" />
  </svg>
);

/**
 * 3. MushafBookIcon — Crisp open Quran with balanced calligraphy lines and spine
 */
export const MushafBookIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M3.2 5.8c2.9-.8 6.1-.3 8.8 2 2.7-2.3 5.9-2.8 8.8-2v12c-2.9-.8-6.1-.3-8.8 2-2.7-2.3-5.9-2.8-8.8-2v-12Z"
      fill="currentColor"
      fillOpacity="0.12"
    />
    <path d="M12 7.8v12" />
    <path d="M6.3 10.2h2.9M6.3 13.4h2.5M14.8 10.2h2.9M15.2 13.4h2.5" strokeWidth="1.5" />
  </svg>
);

/**
 * 4. OrnamentalGearIcon — Clean, razor-sharp 8-tooth precision settings gear (single unified contour)
 */
export const OrnamentalGearIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M10.4 3.2h3.2l.5 2.1a6.9 6.9 0 0 1 1.7.7l1.9-1.1 2.2 2.2-1.1 1.9c.3.5.5 1.1.7 1.7l2.1.5v3.2l-2.1.5a6.9 6.9 0 0 1-.7 1.7l1.1 1.9-2.2 2.2-1.9-1.1a6.9 6.9 0 0 1-1.7.7l-.5 2.1h-3.2l-.5-2.1a6.9 6.9 0 0 1-1.7-.7l-1.9 1.1-2.2-2.2 1.1-1.9a6.9 6.9 0 0 1-.7-1.7l-2.1-.5v-3.2l2.1-.5a6.9 6.9 0 0 1 .7-1.7L4.1 7.1l2.2-2.2 1.9 1.1c.5-.3 1.1-.5 1.7-.7l.5-2.1Z"
      fill="currentColor"
      fillOpacity="0.12"
    />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/**
 * 5. KaabaQiblaIcon — Clean compass ring with cardinal ticks and centered Kaaba cube + Kiswah band
 */
export const KaabaQiblaIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <circle cx="12" cy="12" r="9.2" strokeOpacity="0.7" />
    {/* Cardinal compass ticks */}
    <path d="M12 2.8v1.7M12 19.5v1.7M2.8 12h1.7M19.5 12h1.7" strokeWidth="1.6" />
    {/* Centered Kaaba */}
    <rect
      x="8.2"
      y="8.2"
      width="7.6"
      height="7.6"
      rx="1.2"
      fill="currentColor"
      fillOpacity="0.18"
    />
    {/* Kiswah golden band */}
    <path d="M8.4 11h7.2" strokeWidth="1.6" />
  </svg>
);

/**
 * 6. LanternStreakIcon — Harmonious Moroccan Fanous lantern with connected crown, flame, and pedestal
 */
export const LanternStreakIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    {/* Hanging ring */}
    <circle cx="12" cy="3.5" r="1.2" />
    {/* Crown dome */}
    <path d="M8.2 8.2c.8-2.2 2.2-3.4 3.8-3.4s3 1.2 3.8 3.4" />
    {/* Tapered glass lantern frame */}
    <path
      d="M7.2 8.2h9.6l1.1 4.4-2.1 5.6H8.2L6.1 12.6l1.1-4.4Z"
      fill="currentColor"
      fillOpacity="0.14"
    />
    {/* Warm centered flame */}
    <path
      d="M12 10.6c1.2 1.3 1.8 2.4 1.8 3.3a1.8 1.8 0 1 1-3.6 0c0-.9.6-2 1.8-3.3Z"
      fill="currentColor"
      stroke="none"
    />
    {/* Connected base pedestal */}
    <path d="M9.5 18.2l-1 2.3h7l-1-2.3" />
  </svg>
);

/**
 * 7. RubElHizbAwardIcon — Razor-sharp single-contour 8-pointed Islamic star (Rub el Hizb)
 */
export const RubElHizbAwardIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    {/* Single continuous 8-point Rub el Hizb outline (no colliding internal lines) */}
    <path
      d="M12 2.6l2.5 3.1 4-.5-.5 4 3.1 2.8-3.1 2.8.5 4-4-.5L12 21.4l-2.5-3.1-4 .5.5-4L2.9 12 6 9.2l-.5-4 4 .5L12 2.6Z"
      fill="currentColor"
      fillOpacity="0.15"
    />
    <circle cx="12" cy="12" r="2.8" />
    <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

/**
 * 8. MihrabPinIcon — Location marker with clean pointed Mihrab arch window
 */
export const MihrabPinIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M12 2.6C7.8 2.6 4.5 5.9 4.5 10.1c0 5.1 6.3 10.3 7.1 11 .25.2.55.2.8 0 .8-.7 7.1-5.9 7.1-11 0-4.2-3.3-7.5-7.5-7.5Z"
      fill="currentColor"
      fillOpacity="0.14"
    />
    <path d="M9.6 13.2v-2.4c0-1.4 1-2.5 2.4-3.2 1.4.7 2.4 1.8 2.4 3.2v2.4h-4.8Z" />
  </svg>
);

/**
 * 9. MinaretBellIcon — Clean resonant notification bell
 */
export const MinaretBellIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path d="M12 2.6v1.6" />
    <path
      d="M6.4 15.2v-4.6a5.6 5.6 0 0 1 11.2 0v4.6l1.4 1.8a.6.6 0 0 1-.48 1H5.48a.6.6 0 0 1-.48-1l1.4-1.8Z"
      fill="currentColor"
      fillOpacity="0.14"
    />
    <path d="M9.8 18a2.2 2.2 0 0 0 4.4 0" />
  </svg>
);

/**
 * 10. PrayerLockIcon — Crisp padlock with clean arch shackle and centered keyhole
 */
export const PrayerLockIcon: React.FC<SalatIconProps> = ({
  className = 'w-4 h-4',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" />
    <rect
      x="5.5"
      y="10.5"
      width="13"
      height="9.5"
      rx="2.4"
      fill="currentColor"
      fillOpacity="0.15"
    />
    <circle cx="12" cy="14.5" r="1.15" fill="currentColor" stroke="none" />
    <path d="M12 15.8v1.7" strokeWidth="1.6" />
  </svg>
);

/**
 * 11. FajrDawnIcon — Pre-dawn crescent moon and morning star rising above a quiet horizon
 */
export const FajrDawnIcon: React.FC<SalatIconProps> = ({
  className = 'w-[18px] h-[18px]',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M13.8 11.8A5.2 5.2 0 0 1 7.2 5.2a5.4 5.4 0 1 0 6.6 6.6Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    {/* Morning star */}
    <path d="M17.5 5.2v2.4M16.3 6.4h2.4" strokeWidth="1.6" />
    {/* Calm dawn horizon */}
    <path d="M3.5 18.2h17" />
    <path d="M7.5 21h9" strokeOpacity="0.6" />
  </svg>
);

/**
 * 12. SunriseGlowIcon — Crisp rising sun above a calm horizon with 5 symmetrical rays
 */
export const SunriseGlowIcon: React.FC<SalatIconProps> = ({
  className = 'w-[18px] h-[18px]',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M7.2 17.2a4.8 4.8 0 0 1 9.6 0Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M12 5.4v2.6" />
    <path d="M5.6 9.8l1.8 1.6" />
    <path d="M18.4 9.8l-1.8 1.6" />
    <path d="M3.5 17.2h17" />
    <path d="M7.5 20.5h9" strokeOpacity="0.6" />
  </svg>
);

/**
 * 13. SunRadiantIcon — Balanced midday sun with 8 symmetrical radial rays
 */
export const SunRadiantIcon: React.FC<SalatIconProps> = ({
  className = 'w-[18px] h-[18px]',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <circle cx="12" cy="12" r="4.2" fill="currentColor" fillOpacity="0.18" />
    <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21" />
    <path d="M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
  </svg>
);

/**
 * 14. AsrAfternoonIcon — Clean afternoon sun with soft foreground cloud (zero broken/colliding strokes)
 */
export const AsrAfternoonIcon: React.FC<SalatIconProps> = ({
  className = 'w-[18px] h-[18px]',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    {/* Afternoon sun tucked cleanly behind upper-right of cloud */}
    <path d="M15.2 4.2v1.6M19.8 8.8h-1.6M18.5 5.5l-1.1 1.1" strokeWidth="1.6" />
    <path
      d="M12.3 9.2a3.2 3.2 0 1 1 5.6 2.6"
      fill="currentColor"
      fillOpacity="0.14"
    />
    {/* Crisp closed cloud in foreground */}
    <path
      d="M7.2 19h9.2a3.1 3.1 0 0 0 .3-6.18 4.4 4.4 0 0 0-8.46-1.08A3.3 3.3 0 0 0 7.2 19Z"
      fill="currentColor"
      fillOpacity="0.16"
    />
  </svg>
);

/**
 * 15. MaghribSunsetIcon — Sun dipping into twilight horizon with evening star above
 */
export const MaghribSunsetIcon: React.FC<SalatIconProps> = ({
  className = 'w-[18px] h-[18px]',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    {/* Setting sun semicircle */}
    <path
      d="M7.4 17.4a4.6 4.6 0 0 1 9.2 0Z"
      fill="currentColor"
      fillOpacity="0.2"
    />
    {/* Horizon + water shimmer */}
    <path d="M3.5 17.4h17" />
    <path d="M8 20.5h8" strokeOpacity="0.6" />
    {/* Subtle twilight arrow down & evening star */}
    <path d="M12 6.2v3.6M10.2 8.2L12 10l1.8-1.8" strokeWidth="1.6" />
    <circle cx="17.8" cy="7.2" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);

/**
 * 16. CrescentMoonIcon — Geometrically true classical crescent moon with single guiding star
 */
export const CrescentMoonIcon: React.FC<SalatIconProps> = ({
  className = 'w-[18px] h-[18px]',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M19.2 14.4A7.6 7.6 0 0 1 9.6 4.8a7.8 7.8 0 1 0 9.6 9.6Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M17.4 5.2v2.6M16.1 6.5h2.6" strokeWidth="1.6" />
  </svg>
);

/**
 * 17. ShieldSanctuaryIcon — Protective shield with crisp centered checkmark
 */
export const ShieldSanctuaryIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M12 2.8L4.8 5.8v5.8c0 5 3.1 8.4 7.2 9.8 4.1-1.4 7.2-4.8 7.2-9.8V5.8L12 2.8Z"
      fill="currentColor"
      fillOpacity="0.14"
    />
    <path d="M9 12.1l2.1 2.1 4.1-4.3" />
  </svg>
);

/**
 * 18. ShareCardIcon — Crisp connected share nodes with non-overlapping connectors
 */
export const ShareCardIcon: React.FC<SalatIconProps> = ({
  className = 'w-4 h-4',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <circle cx="17.5" cy="5.5" r="2.4" fill="currentColor" fillOpacity="0.16" />
    <circle cx="6.5" cy="12" r="2.4" fill="currentColor" fillOpacity="0.16" />
    <circle cx="17.5" cy="18.5" r="2.4" fill="currentColor" fillOpacity="0.16" />
    <path d="M8.6 10.8l6.8-4.1" />
    <path d="M8.6 13.2l6.8 4.1" />
  </svg>
);

/**
 * 19. SoundWaveOnIcon — Crisp speaker cone with two clean sound wave arcs
 */
export const SoundWaveOnIcon: React.FC<SalatIconProps> = ({
  className = 'w-4 h-4',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M4.5 9.5h3.1l4.8-4v13l-4.8-4H4.5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"
      fill="currentColor"
      fillOpacity="0.15"
    />
    <path d="M15.8 9.2a4 4 0 0 1 0 5.6" />
    <path d="M18.4 6.8a7.4 7.4 0 0 1 0 10.4" />
  </svg>
);

/**
 * 20. SoundWaveOffIcon — Crisp muted speaker with clean X indicator
 */
export const SoundWaveOffIcon: React.FC<SalatIconProps> = ({
  className = 'w-4 h-4',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M4.5 9.5h3.1l4.8-4v13l-4.8-4H4.5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"
      fill="currentColor"
      fillOpacity="0.12"
    />
    <path d="M16 9.5l4.4 4.4M20.4 9.5L16 13.9" />
  </svg>
);

/**
 * 21. RibbonBookmarkIcon — Classic silk ribbon bookmark
 */
export const RibbonBookmarkIcon: React.FC<SalatIconProps> = ({
  className = 'w-4 h-4',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M6.8 3.6h10.4a1.3 1.3 0 0 1 1.3 1.3v15.5L12 16.3l-6.5 4.1V4.9a1.3 1.3 0 0 1 1.3-1.3Z"
      fill="currentColor"
      fillOpacity="0.16"
    />
    <path d="M9.5 8.5h5" strokeWidth="1.5" />
  </svg>
);

/**
 * 22. SpeedFeatherIcon — Crisp lightning bolt signifying fast, lightweight performance
 */
export const SpeedFeatherIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <path
      d="M13.2 2.8L5.2 13.4h6.1l-1 7.8 8.5-10.6h-6.1l.5-7.8Z"
      fill="currentColor"
      fillOpacity="0.16"
    />
  </svg>
);

/**
 * 23. WidgetMosaicIcon — Crisp 4-tile widget layout grid
 */
export const WidgetMosaicIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    <rect x="3.5" y="3.5" width="7.2" height="7.2" rx="1.8" fill="currentColor" fillOpacity="0.16" />
    <rect x="13.3" y="3.5" width="7.2" height="7.2" rx="1.8" />
    <rect x="3.5" y="13.3" width="7.2" height="7.2" rx="1.8" />
    <rect x="13.3" y="13.3" width="7.2" height="7.2" rx="1.8" fill="currentColor" fillOpacity="0.16" />
  </svg>
);

/**
 * 24. HadithScrollIcon — Clean classical rolled manuscript scroll with balanced text lines
 */
export const HadithScrollIcon: React.FC<SalatIconProps> = ({
  className = 'w-5 h-5',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...rest}
  >
    {/* Main parchment sheet */}
    <path
      d="M6.5 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"
      fill="currentColor"
      fillOpacity="0.12"
    />
    {/* Crisp balanced calligraphy lines */}
    <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5" strokeWidth="1.65" />
  </svg>
);
