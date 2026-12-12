import React from 'react';
import { BadgeEmblem } from '../utils/achievementsEngine';

interface BadgeMedallionProps {
  emblem: BadgeEmblem;
  unlocked: boolean;
  sizeClass?: string;
}

/**
 * 10 Bespoke Flat-2D Ornamental Islamic Achievement Medallions
 * Designed specifically for Salat with curated jewel & burnished-gold palettes,
 * crisp geometric silhouettes, and clean monochrome etched locked states.
 */
export const BadgeMedallion: React.FC<BadgeMedallionProps> = React.memo(
  ({ emblem, unlocked, sizeClass = 'w-14 h-14' }) => {
    const lockedFilter = unlocked ? '' : 'opacity-55 grayscale';

    return (
      <div
        className={`relative ${sizeClass} shrink-0 flex items-center justify-center ${lockedFilter}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          {emblem === 'first-prayer' && (
            /* 1. بداية مباركة — Sapphire & Gold Mihrab Arch with Crescent */
            <>
              <circle cx="32" cy="32" r="29" fill="#172844" stroke="#E8B24F" strokeWidth="2.2" />
              <circle cx="32" cy="32" r="24.5" stroke="#F6D58E" strokeOpacity="0.38" strokeWidth="1" strokeDasharray="2.5 3" />
              {/* Mihrab Arch */}
              <path
                d="M19 46V30c0-6.5 5.4-11.4 13-15.2 7.6 3.8 13 8.7 13 15.2v16H19Z"
                fill="#223B66"
                stroke="#F4B858"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              {/* Glowing Dawn Crescent */}
              <path
                d="M34 23.8a7.4 7.4 0 1 0 5.4 12.2 6 6 0 0 1-5.4-12.2Z"
                fill="#F9D57E"
              />
              {/* Morning Star */}
              <path
                d="M38.2 24.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9Z"
                fill="#FFF4D1"
              />
              {/* Prayer mat base line */}
              <rect x="23" y="42.5" width="18" height="2.4" rx="1.2" fill="#F4B858" />
            </>
          )}

          {emblem === 'full-day' && (
            /* 2. يوم عامر بالصلاة — Emerald & Gold 8-Pointed Rub el Hizb with 5 Orbital Prayer Stars */
            <>
              <rect
                x="11"
                y="11"
                width="42"
                height="42"
                rx="7"
                fill="#144A30"
                stroke="#F4B858"
                strokeWidth="2"
              />
              <rect
                x="11"
                y="11"
                width="42"
                height="42"
                rx="7"
                transform="rotate(45 32 32)"
                fill="#195E3C"
                stroke="#F4B858"
                strokeWidth="2"
              />
              <circle cx="32" cy="32" r="15.5" fill="#0F3B25" stroke="#F8D88E" strokeWidth="1.4" />
              {/* 5 illuminated gold dots symbolizing the 5 obligatory prayers */}
              <circle cx="32" cy="21.5" r="2.2" fill="#FFE6A3" />
              <circle cx="41.8" cy="28.6" r="2.2" fill="#F4B858" />
              <circle cx="38.1" cy="39.8" r="2.2" fill="#F4B858" />
              <circle cx="25.9" cy="39.8" r="2.2" fill="#F4B858" />
              <circle cx="22.2" cy="28.6" r="2.2" fill="#F4B858" />
              {/* Crisp Center Checkmark */}
              <path
                d="M27.2 32.3l3.2 3.3 6.8-7"
                stroke="#FFF7DF"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {emblem === 'streak-3' && (
            /* 3. ثبات ٣ أيام — Warm Amber Fanous Lantern with Triple Radiance */
            <>
              <circle cx="32" cy="32" r="29" fill="#3B230B" stroke="#F4B858" strokeWidth="2.2" />
              {/* Warm radiance rings */}
              <circle cx="32" cy="33" r="20" fill="#F4B858" fillOpacity="0.14" />
              <circle cx="32" cy="33" r="13.5" fill="#F4B858" fillOpacity="0.2" />
              {/* Lantern Dome & Handle */}
              <path d="M32 11v4" stroke="#F9D57E" strokeWidth="2" strokeLinecap="round" />
              <path d="M25 21.5c1.5-4 4.2-6 7-6.5 2.8.5 5.5 2.5 7 6.5H25Z" fill="#E8A93E" />
              {/* Lantern Body */}
              <path
                d="M23.5 22h17l2.2 10.5-4.4 13.5H25.7L21.3 32.5 23.5 22Z"
                fill="#59330D"
                stroke="#F9D57E"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              {/* Bright Inner Flame */}
              <path
                d="M32 26.8c2.6 3.1 4 5.7 4 7.8a4 4 0 1 1-8 0c0-2.1 1.4-4.7 4-7.8Z"
                fill="#FFE599"
              />
              <circle cx="32" cy="35.3" r="1.7" fill="#FFFDF5" />
              {/* Pedestal */}
              <rect x="23" y="46" width="18" height="3" rx="1.5" fill="#F4B858" />
            </>
          )}

          {emblem === 'streak-7' && (
            /* 4. أسبوع من الطمأنينة — 7-Star Emerald & Gold Andalusian Rosette */
            <>
              <circle cx="32" cy="32" r="29" fill="#13382D" stroke="#F4B858" strokeWidth="2.2" />
              {/* 7 Golden Petals for the 7 days of the week */}
              <circle cx="32" cy="11.5" r="3.2" fill="#F4B858" stroke="#FFF2C6" strokeWidth="0.9" />
              <circle cx="48" cy="19.2" r="3.2" fill="#F4B858" stroke="#FFF2C6" strokeWidth="0.9" />
              <circle cx="52" cy="36.6" r="3.2" fill="#F4B858" stroke="#FFF2C6" strokeWidth="0.9" />
              <circle cx="40.9" cy="50.5" r="3.2" fill="#F4B858" stroke="#FFF2C6" strokeWidth="0.9" />
              <circle cx="23.1" cy="50.5" r="3.2" fill="#F4B858" stroke="#FFF2C6" strokeWidth="0.9" />
              <circle cx="12" cy="36.6" r="3.2" fill="#F4B858" stroke="#FFF2C6" strokeWidth="0.9" />
              <circle cx="16" cy="19.2" r="3.2" fill="#F4B858" stroke="#FFF2C6" strokeWidth="0.9" />
              <circle cx="32" cy="32" r="14.5" fill="#1B4D3E" stroke="#F8D88E" strokeWidth="1.8" />
              {/* Golden 7-point inspired star & crescent */}
              <path
                d="M34.2 22.8a9 9 0 1 0 6.5 14.7 7.2 7.2 0 0 1-6.5-14.7Z"
                fill="#FCE19A"
              />
              <circle cx="37.4" cy="27.2" r="2.2" fill="#FFF8E1" />
            </>
          )}

          {emblem === 'streak-14' && (
            /* 5. قلب معلّق بالمساجد — Royal Teal Twin-Minaret Mosque Sanctuary */
            <>
              <circle cx="32" cy="32" r="29" fill="#102C3D" stroke="#F4B858" strokeWidth="2.2" />
              <circle cx="32" cy="32" r="25" stroke="#76C9C0" strokeOpacity="0.32" strokeWidth="1" />
              {/* Left & Right Minarets */}
              <rect x="15.5" y="24" width="4.4" height="21" rx="1.5" fill="#215B6B" stroke="#F4B858" strokeWidth="1.4" />
              <path d="M15.5 24l2.2-5 2.2 5h-4.4Z" fill="#F4B858" />
              <rect x="44.1" y="24" width="4.4" height="21" rx="1.5" fill="#215B6B" stroke="#F4B858" strokeWidth="1.4" />
              <path d="M44.1 24l2.2-5 2.2 5h-4.4Z" fill="#F4B858" />
              {/* Grand Central Dome */}
              <path
                d="M21.5 34c0-6.5 4.2-11.2 10.5-14.8 6.3 3.6 10.5 8.3 10.5 14.8H21.5Z"
                fill="#29737F"
                stroke="#FCE19A"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              {/* Crescent finial */}
              <path d="M32 14.5v4.5" stroke="#FCE19A" strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="32" cy="14" r="1.8" fill="#FCE19A" />
              {/* Lower Mosque Body & Golden Arch */}
              <rect x="20" y="34" width="24" height="11" rx="1.5" fill="#174454" stroke="#F4B858" strokeWidth="1.5" />
              <path d="M28.5 45v-5.2c0-2 1.5-3.6 3.5-4.4 2 .8 3.5 2.4 3.5 4.4V45h-7Z" fill="#F4B858" />
            </>
          )}

          {emblem === 'streak-30' && (
            /* 6. شهر من المواظبة — Imperial Gold & Sapphire Crescent Crown Medallion */
            <>
              <circle cx="32" cy="32" r="29" fill="#1C1936" stroke="#F5C056" strokeWidth="2.4" />
              {/* 12 subtle radial sunbeams */}
              {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                <line
                  key={deg}
                  x1="32"
                  y1="7"
                  x2="32"
                  y2="11.5"
                  stroke="#F5C056"
                  strokeOpacity="0.6"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  transform={`rotate(${deg} 32 32)`}
                />
              ))}
              <circle cx="32" cy="32" r="19" fill="#2A2450" stroke="#FCE19A" strokeWidth="1.6" />
              {/* Royal Crown with Islamic Finials */}
              <path
                d="M19.5 39.5L22.5 25l6.5 6.5L32 21l3 10.5L41.5 25l3 14.5h-25Z"
                fill="#F4B858"
                stroke="#FFF6D6"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <circle cx="32" cy="19.5" r="2" fill="#FFF7DF" />
              <circle cx="22.3" cy="23.5" r="1.6" fill="#FFE7A6" />
              <circle cx="41.7" cy="23.5" r="1.6" fill="#FFE7A6" />
              <rect x="20.5" y="42" width="23" height="3.2" rx="1.6" fill="#FCE19A" />
            </>
          )}

          {emblem === 'prayers-100' && (
            /* 7. حافظ الصلوات — Centennial Garnet & Burnished Gold Scalloped Seal */
            <>
              <circle cx="32" cy="32" r="29" fill="#4A1A26" stroke="#F4B858" strokeWidth="2.2" />
              <rect
                x="14"
                y="14"
                width="36"
                height="36"
                rx="9"
                transform="rotate(22.5 32 32)"
                fill="#642233"
                stroke="#F4B858"
                strokeOpacity="0.65"
                strokeWidth="1.4"
              />
              <circle cx="32" cy="32" r="17.5" fill="#3B131E" stroke="#FCE19A" strokeWidth="1.6" />
              {/* Laurel arcs */}
              <path
                d="M21 40c-3.2-4.5-3.2-11.5 0-16M43 40c3.2-4.5 3.2-11.5 0-16"
                stroke="#F4B858"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              {/* Clean Editorial 100 Numeral */}
              <text
                x="32"
                y="36.5"
                textAnchor="middle"
                fill="#FFF5D6"
                fontSize="14.5"
                fontWeight="800"
                fontFamily="system-ui, sans-serif"
              >
                100
              </text>
              <path d="M32 18.5l1.1 2.2 2.4.3-1.8 1.6.4 2.4L32 23.8l-2.1 1.2.4-2.4-1.8-1.6 2.4-.3 1.1-2.2Z" fill="#F4B858" />
            </>
          )}

          {emblem === 'quran-first' && (
            /* 8. أنيس القرآن — Deep Emerald & Ivory Open Mushaf on Gold Rehal */
            <>
              <circle cx="32" cy="32" r="29" fill="#133D29" stroke="#F4B858" strokeWidth="2.2" />
              <circle cx="32" cy="32" r="24" stroke="#8FE0B4" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="2 3" />
              {/* Open Ivory Mushaf Pages */}
              <path
                d="M15 22.5c5.4-1.6 11.4-.7 17 3 5.6-3.7 11.6-4.6 17-3v18.2c-5.4-1.6-11.4-.7-17 3-5.6-3.7-11.6-4.6-17-3V22.5Z"
                fill="#FAF4E6"
                stroke="#F4B858"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path d="M32 25.5v18.2" stroke="#C8932E" strokeWidth="1.6" />
              {/* Delicate gold calligraphy guide lines */}
              <path
                d="M20 27.5h7.5M20 31.5h6.5M20 35.5h7.5M36.5 27.5H44M37.5 31.5H44M36.5 35.5H44"
                stroke="#1D6641"
                strokeOpacity="0.7"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              {/* Rehal Stand */}
              <path
                d="M25 49l7-4.8 7 4.8"
                stroke="#F4B858"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {emblem === 'quran-50pages' && (
            /* 9. مداوم على التلاوة — Turquoise & Gold Illuminated Manuscript & Bookmark */
            <>
              <circle cx="32" cy="32" r="29" fill="#123842" stroke="#F4B858" strokeWidth="2.2" />
              {/* Closed Ornate Mushaf Cover */}
              <rect
                x="19"
                y="14.5"
                width="26"
                height="33"
                rx="4"
                fill="#1D5C6B"
                stroke="#FCE19A"
                strokeWidth="1.9"
              />
              {/* Inner Gold Ornamental Frame */}
              <rect
                x="23"
                y="18.5"
                width="18"
                height="25"
                rx="2"
                stroke="#F4B858"
                strokeOpacity="0.75"
                strokeWidth="1.2"
              />
              {/* Center Rub el Hizb diamond */}
              <rect x="28" y="27" width="8" height="8" rx="1" fill="#F4B858" />
              <rect x="28" y="27" width="8" height="8" rx="1" transform="rotate(45 32 31)" fill="#FCE19A" />
              <circle cx="32" cy="31" r="2" fill="#123842" />
              {/* Silk Bookmark Ribbon hanging below */}
              <path d="M29 47.5v6.5l3-2.2 3 2.2v-6.5h-6Z" fill="#E86E5A" />
            </>
          )}

          {emblem === 'quran-khatmah' && (
            /* 10. نور الختمة — Grand Imperial Gold Double-Octagon Khatmah Constellation */
            <>
              <rect
                x="10"
                y="10"
                width="44"
                height="44"
                rx="8"
                fill="#2C1D07"
                stroke="#F7C45F"
                strokeWidth="2.2"
              />
              <rect
                x="10"
                y="10"
                width="44"
                height="44"
                rx="8"
                transform="rotate(45 32 32)"
                fill="#3F2A0B"
                stroke="#F7C45F"
                strokeWidth="2.2"
              />
              <circle cx="32" cy="32" r="18" fill="#1F1404" stroke="#FFF0BE" strokeWidth="1.6" />
              {/* Radiant Open Mushaf */}
              <path
                d="M20.5 27.5c3.8-1.2 7.8-.4 11.5 2 3.7-2.4 7.7-3.2 11.5-2v12.2c-3.8-1.2-7.8-.4-11.5 2-3.7-2.4-7.7-3.2-11.5-2V27.5Z"
                fill="#FCE19A"
                stroke="#FFF7DF"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path d="M32 29.5v12.2" stroke="#7A4E0B" strokeWidth="1.5" />
              {/* Shining star above Mushaf */}
              <path
                d="M32 16.2l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2 1.2-2.8Z"
                fill="#FFF8DF"
              />
              {/* 4 corner jewel dots */}
              <circle cx="32" cy="9" r="1.8" fill="#FFF3C7" />
              <circle cx="55" cy="32" r="1.8" fill="#FFF3C7" />
              <circle cx="32" cy="55" r="1.8" fill="#FFF3C7" />
              <circle cx="9" cy="32" r="1.8" fill="#FFF3C7" />
            </>
          )}
        </svg>

        {/* Subtle lock crest overlay when locked */}
        {!unlocked && (
          <span className="absolute -bottom-0.5 -end-0.5 w-5 h-5 rounded-full bg-[#FAF7F0] dark:bg-[#141821] border border-[#D8CBB6] dark:border-[#2E3647] flex items-center justify-center">
            <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3 text-[#7D6E5B] dark:text-[#8E96A8]">
              <path d="M5.2 7V5.4a2.8 2.8 0 0 1 5.6 0V7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <rect x="3.5" y="7" width="9" height="6.8" rx="1.8" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.3" />
            </svg>
          </span>
        )}
      </div>
    );
  }
);

BadgeMedallion.displayName = 'BadgeMedallion';
