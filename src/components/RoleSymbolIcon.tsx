/**
 * Code-authored SVG Non-Color Role Indicators & Kopitiam Title Emblem.
 * Ensures WCAG AA non-color differentiation across all 5 role slots.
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
            stroke="#120d0a"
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
            stroke="#120d0a"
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
            fillOpacity="0.22"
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
          <ellipse cx="7.5" cy="11.5" rx="2.3" ry="1.5" fill="#120d0a" />
          <ellipse cx="16.5" cy="11.5" rx="2.3" ry="1.5" fill="#120d0a" />
        </svg>
      );
  }
}

export function KopitiamTitleEmblem({ className = 'w-full max-w-md' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 520 110"
      className={className}
      role="img"
      aria-label="Catch the Kaki Lah Kopitiam Party Game Emblem"
    >
      <defs>
        <linearGradient id="kopiGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      {/* Traditional Kopitiam Plaque Frame */}
      <rect
        x="6"
        y="6"
        width="508"
        height="98"
        rx="16"
        fill="#1C140F"
        stroke="url(#kopiGold)"
        strokeWidth="3"
      />
      <rect
        x="14"
        y="14"
        width="492"
        height="82"
        rx="11"
        fill="none"
        stroke="#F59E0B"
        strokeOpacity="0.35"
        strokeWidth="1.5"
        strokeDasharray="6 4"
      />
      {/* Left Kopi Cup Motif & Right Detective Star Motif */}
      <circle cx="40" cy="55" r="18" fill="#291D15" stroke="#F59E0B" strokeWidth="1.8" />
      <path
        d="M32 49h13v9a6.5 6.5 0 01-13 0V49zm13 2.5h2.5a2.5 2.5 0 010 5H45"
        stroke="#FDE68A"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="480" cy="55" r="18" fill="#291D15" stroke="#F59E0B" strokeWidth="1.8" />
      <path
        d="M480 43l3.2 6.6 7.2 1-5.2 5 1.2 7.2-6.4-3.4-6.4 3.4 1.2-7.2-5.2-5 7.2-1 3.2-6.6z"
        fill="#FDE68A"
      />
      {/* Main Title Display Typography */}
      <text
        x="260"
        y="52"
        textAnchor="middle"
        fill="url(#kopiGold)"
        fontFamily="Bricolage Grotesque, sans-serif"
        fontWeight="800"
        fontSize="29"
        letterSpacing="1"
      >
        CATCH THE KAKI LAH
      </text>
      <text
        x="260"
        y="79"
        textAnchor="middle"
        fill="#E7D8C5"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="600"
        fontSize="11"
        letterSpacing="1.6"
      >
        5-PLAYER SINGAPORE KOPITIAM BLUFF &amp; DEDUCTION
      </text>
    </svg>
  );
}
