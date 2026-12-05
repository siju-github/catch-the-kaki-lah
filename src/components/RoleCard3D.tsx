/**
 * Stylized 3D-Look Character Card with vibrant youthful pop-color frames,
 * CSS 3D tilt, non-color role emblem, dynamic per-game rotated portrait support,
 * custom player photo/3D-character badge, and Zero-Broken-Image fallback.
 */

import React, { useEffect, useState } from 'react';
import { RoleDefinition } from '../engine/types';
import { RoleSymbolIcon } from './RoleSymbolIcon';

interface RoleCard3DProps {
  role: RoleDefinition;
  playerName?: string;
  pointsAwarded?: number | null;
  compact?: boolean;
  isSelected?: boolean;
  overrideImageUrl?: string | null;
  playerAvatarUrl?: string | null;
  personaBadge?: string | null;
  onClick?: () => void;
}

const SLOT_POP_THEME: Record<
  RoleDefinition['slotId'],
  {
    borderClass: string;
    badgeBg: string;
    pointsPill: string;
    scrimClass: string;
  }
> = {
  authority_high_a: {
    borderClass: 'border-amber-400/70 hover:border-amber-300 shadow-amber-500/15',
    badgeBg: 'bg-amber-950/90 border-amber-400/60 text-amber-200',
    pointsPill: 'bg-gradient-to-r from-amber-400 to-orange-400 text-[#160F38]',
    scrimClass: 'from-[#1D1145] via-[#1D1145]/50 to-transparent',
  },
  authority_high_b: {
    borderClass: 'border-emerald-400/70 hover:border-emerald-300 shadow-emerald-500/15',
    badgeBg: 'bg-emerald-950/90 border-emerald-400/60 text-emerald-200',
    pointsPill: 'bg-gradient-to-r from-emerald-400 to-teal-400 text-[#160F38]',
    scrimClass: 'from-[#0D2B3E] via-[#0D2B3E]/50 to-transparent',
  },
  authority_mid: {
    borderClass: 'border-cyan-400/70 hover:border-cyan-300 shadow-cyan-500/15',
    badgeBg: 'bg-cyan-950/90 border-cyan-400/60 text-cyan-200',
    pointsPill: 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#160F38]',
    scrimClass: 'from-[#12224E] via-[#12224E]/50 to-transparent',
  },
  inspector: {
    borderClass: 'border-indigo-400/75 hover:border-sky-300 shadow-indigo-500/20',
    badgeBg: 'bg-indigo-950/90 border-sky-400/60 text-sky-200',
    pointsPill: 'bg-gradient-to-r from-sky-400 to-indigo-400 text-[#160F38]',
    scrimClass: 'from-[#171B54] via-[#171B54]/50 to-transparent',
  },
  thief: {
    borderClass: 'border-rose-400/75 hover:border-pink-300 shadow-rose-500/20',
    badgeBg: 'bg-rose-950/90 border-pink-400/60 text-pink-200',
    pointsPill: 'bg-gradient-to-r from-pink-500 to-rose-400 text-white',
    scrimClass: 'from-[#33103C] via-[#33103C]/50 to-transparent',
  },
};

export function RoleCard3D({
  role,
  playerName,
  pointsAwarded,
  compact = false,
  isSelected = false,
  overrideImageUrl = null,
  playerAvatarUrl = null,
  personaBadge = null,
  onClick,
}: RoleCard3DProps) {
  const activeSrc = overrideImageUrl || role.imageUrl;
  const [imgFailed, setImgFailed] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    setImgFailed(false);
  }, [activeSrc]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-y * 10).toFixed(2)),
      ry: Number((x * 12).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  const WrapperTag = onClick ? 'button' : 'div';
  const pop = SLOT_POP_THEME[role.slotId] || SLOT_POP_THEME.authority_high_a;

  return (
    <WrapperTag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={
        playerName
          ? `${playerName} — ${role.displayName} (${role.basePoints} base points)`
          : `${role.displayName} (${role.basePoints} base points)`
      }
      className={`group relative text-left w-full rounded-2xl border-2 transition-transform duration-150 overflow-hidden bg-[#1E164B] ${
        isSelected
          ? 'border-yellow-300 ring-4 ring-pink-500/45 shadow-2xl'
          : `${pop.borderClass} shadow-lg`
      }`}
    >
      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        style={{
          transform: `perspective(800px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
        className="transition-transform duration-150 ease-out"
      >
        {/* Character Art Frame with Zero-Broken-Image Policy Fallback */}
        <div
          className={`relative w-full overflow-hidden bg-gradient-to-b from-[#2E1C68] to-[#17113A] ${
            compact ? 'h-48 sm:h-52' : 'aspect-[3/4]'
          }`}
        >
          {!imgFailed ? (
            <img
              src={activeSrc}
              alt={`${role.displayName} character illustration`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#341A6E] via-[#1E225B] to-[#13183F]">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center mb-3 border-2 border-cyan-400/50 bg-[#17123B]"
                style={{ color: role.accentHex }}
              >
                <RoleSymbolIcon symbolName={role.symbolName} className="w-10 h-10" />
              </div>
              <span className="font-display font-bold text-lg text-white">
                {role.displayName}
              </span>
            </div>
          )}

          {/* Colourful Measured Gradient Scrim for >=4.5:1 text contrast */}
          <div className={`absolute inset-0 bg-gradient-to-t ${pop.scrimClass}`} />

          {/* Top Bar: Non-Color Symbol + Pop-Colored Base Points */}
          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
            <div
              className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 ${pop.badgeBg}`}
              title={role.symbolLabel}
            >
              <span style={{ color: role.accentHex }} className="shrink-0">
                <RoleSymbolIcon symbolName={role.symbolName} className="w-3.5 h-3.5" />
              </span>
              <span>{role.shortTitle}</span>
            </div>

            <div
              className={`px-2 py-0.5 rounded-lg font-mono tabular-nums text-[11px] font-extrabold shadow whitespace-nowrap shrink-0 ${pop.pointsPill}`}
            >
              {pointsAwarded !== undefined && pointsAwarded !== null
                ? `+${pointsAwarded} PTS`
                : `${role.basePoints} PTS`}
            </div>
          </div>

          {/* Bottom Overlay: Player Avatar Badge, Player Name & Role Title */}
          <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              {playerName && (
                <div className="flex items-center gap-1.5 mb-0.5">
                  {playerAvatarUrl && (
                    <img
                      src={playerAvatarUrl}
                      alt={`${playerName} avatar`}
                      className="w-5 h-5 rounded-full object-cover border-2 border-cyan-300 shrink-0"
                    />
                  )}
                  <span className="text-xs font-bold text-cyan-200 truncate">
                    {playerName}
                  </span>
                </div>
              )}
              {!playerName && personaBadge && (
                <div className="text-[11px] font-mono font-semibold text-amber-200 truncate">
                  {personaBadge}
                </div>
              )}
              <h3 className="font-display font-extrabold text-base sm:text-lg text-white leading-tight drop-shadow truncate">
                {role.displayName}
              </h3>
              <p className="text-[11px] text-cyan-100/95 truncate">{role.subtitle}</p>
            </div>
          </div>
        </div>

        {/* Role Mechanics Description */}
        {!compact && (
          <div className="p-3.5 text-xs sm:text-sm text-indigo-100 leading-relaxed border-t border-indigo-400/30 bg-[#18133D]">
            {role.description}
          </div>
        )}
      </div>
    </WrapperTag>
  );
}
