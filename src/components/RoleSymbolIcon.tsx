/**
 * Code-authored SVG Non-Color Role Indicators & Colourful Youthful Kopitiam Pop-Arcade Title Emblem.
 * Ensures WCAG AA non-color differentiation across all 5 role slots while popping with vibrant colors.
 */

import React from 'react';

export function RoleSymbolIcon({
  symbolName,
  className = 'w-5 h-5',
}: {
  symbolName: 'Crown' | 'Lotus' | 'Abacus' | 'StarShield' | 'Mask';
  className?: string;
}) {
  switch (symbolName) {
    case 'Crown':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z"
            fill="currentColor"
            stroke="#160f38"
            strokeWidth="1.2"
          />
        </svg>
      );
    case 'Lotus':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3c2.5 3.5 3.5 6.8 3.5 9.5 0 2.5-1.5 4.5-3.5 5.5-2-1-3.5-3-3.5-5.5C8.5 9.8 9.5 6.5 12 3z"
            fill="currentColor"
            stroke="#160f38"
            strokeWidth="1.2"
          />
          <path
            d="M12 18c3.5-.5 6.8-2.5 8.5-6.5-2.5-.5-4.8.5-6.5 2.5M12 18c-3.5-.5-6.8-2.5-8.5-6.5 2.5-.5 4.8.5 6.5 2.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'Abacus':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect
            x="3"
            y="4"
            width="18"
            height="16"
            rx="2"
            stroke="currentColor"
            strokeWidth="2"
          />
          <line x1="3" y1="9" x2="21" y2="9" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="8" cy="6.5" r="1.4" fill="currentColor" />
          <circle cx="12" cy="6.5" r="1.4" fill="currentColor" />
          <circle cx="16" cy="6.5" r="1.4" fill="currentColor" />
          <circle cx="8" cy="13" r="1.5" fill="currentColor" />
          <circle cx="12" cy="15.5" r="1.5" fill="currentColor" />
          <circle cx="16" cy="13" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'StarShield':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2L4 5.5v6c0 5.2 3.4 9.9 8 11.5 4.6-1.6 8-6.3 8-11.5v-6L12 2z"
            stroke="currentColor"
            strokeWidth="1.8"
            fill="currentColor"
            fillOpacity="0.24"
          />
          <path
            d="M12 6.5l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5L12 6.5z"
            fill="currentColor"
          />
        </svg>
      );
    case 'Mask':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M2 9c2-2.5 5-3.5 10-3.5S20 6.5 22 9c.5 3.5-1 7.5-4.5 8.5-2.2.6-3.8-.8-5.5-2.2-1.7 1.4-3.3 2.8-5.5 2.2C3 16.5 1.5 12.5 2 9z"
            fill="currentColor"
          />
          <ellipse cx="7.5" cy="11.5" rx="2.3" ry="1.5" fill="#160f38" />
          <ellipse cx="16.5" cy="11.5" rx="2.3" ry="1.5" fill="#160f38" />
        </svg>
      );
  }
}

export function KopitiamTitleEmblem({ className = 'w-full max-w-md' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 520 116"
      className={className}
      role="img"
      aria-label="Catch the Kaki Lah Kopitiam Party Game Emblem"
    >
      <defs>
        <linearGradient id="popBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#311068" />
          <stop offset="50%" stopColor="#1E276B" />
          <stop offset="100%" stopColor="#0F3A5D" />
        </linearGradient>
        <linearGradient id="popBorder" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="35%" stopColor="#FBBF24" />
          <stop offset="70%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#34D399" />
        </linearGradient>
        <linearGradient id="popText" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#FB7185" />
        </linearGradient>
      </defs>

      {/* Vibrant Multi-Color Pop-Arcade Plaque Frame */}
      <rect
        x="5"
        y="5"
        width="510"
        height="106"
        rx="20"
        fill="url(#popBg)"
        stroke="url(#popBorder)"
        strokeWidth="3.5"
      />
      <rect
        x="13"
        y="13"
        width="494"
        height="90"
        rx="14"
        fill="none"
        stroke="#22D3EE"
        strokeOpacity="0.45"
        strokeWidth="1.5"
        strokeDasharray="7 5"
      />

      {/* Playful Floating Confetti Dots */}
      <circle cx="78" cy="26" r="4" fill="#F43F5E" />
      <circle cx="442" cy="26" r="4.5" fill="#34D399" />
      <circle cx="92" cy="86" r="3.5" fill="#22D3EE" />
      <circle cx="428" cy="88" r="3.5" fill="#FBBF24" />

      {/* Left Neon Kopi Cup Badge */}
      <circle cx="44" cy="58" r="21" fill="#17123B" stroke="#22D3EE" strokeWidth="2.5" />
      <path
        d="M35 51h14v10a7 7 0 01-14 0V51zm14 2.5h3a2.8 2.8 0 010 5.6H49"
        stroke="#34D399"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
      />

      {/* Right Neon Detective Star Badge */}
      <circle cx="476" cy="58" r="21" fill="#17123B" stroke="#F43F5E" strokeWidth="2.5" />
      <path
        d="M476 44l3.5 7.2 7.8 1.1-5.6 5.4 1.3 7.8-7-3.7-7 3.7 1.3-7.8-5.6-5.4 7.8-1.1 3.5-7.2z"
        fill="#FBBF24"
      />

      {/* Youthful Pop Display Typography */}
      <text
        x="260"
        y="55"
        textAnchor="middle"
        fill="url(#popText)"
        fontFamily="Bricolage Grotesque, sans-serif"
        fontWeight="800"
        fontSize="30"
        letterSpacing="1.2"
      >
        CATCH THE KAKI LAH!
      </text>
      <text
        x="260"
        y="83"
        textAnchor="middle"
        fill="#A5F3FC"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="700"
        fontSize="10.2"
        letterSpacing="1.2"
      >
        5-PLAYER SINGAPORE POP-KOPITIAM BLUFF &amp; PARTY GAME
      </text>
    </svg>
  );
}
