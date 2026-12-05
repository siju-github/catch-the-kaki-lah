/**
 * Stylized 3D-Look Character Card with CSS 3D tilt, idle motion,
 * non-color role emblem, and Zero-Broken-Image fallback container.
 */

import React, { useState } from 'react';
import { RoleDefinition } from '../engine/types';
import { RoleSymbolIcon } from './RoleSymbolIcon';

interface RoleCard3DProps {
  role: RoleDefinition;
  playerName?: string;
  pointsAwarded?: number | null;
  compact?: boolean;
  isSelected?: boolean;
  onClick?: () => void;
}

export function RoleCard3D({
  role,
  playerName,
  pointsAwarded,
  compact = false,
  isSelected = false,
  onClick,
}: RoleCard3DProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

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

  return (
    <WrapperTag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={
        playerName
          ? `${playerName} — ${role.displayName} (${role.basePoints} base points)`
          : `${role.displayName} (${role.basePoints} base points)`
      }
      className={`group relative text-left w-full rounded-2xl border transition-transform duration-150 overflow-hidden bg-[#1D1510] ${
        isSelected
          ? 'border-amber-400 ring-2 ring-amber-400/50 shadow-xl'
          : 'border-amber-900/50 hover:border-amber-500/60 shadow-lg'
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
          className={`relative w-full overflow-hidden bg-gradient-to-b from-[#2A1E17] to-[#140E0A] ${
            compact ? 'aspect-[4/3]' : 'aspect-[3/4]'
          }`}
        >
          {!imgFailed ? (
            <img
              src={role.imageUrl}
              alt={`${role.displayName} character illustration`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#2C1E14] via-[#1B120C] to-[#120D0A]">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center mb-3 border border-amber-500/40"
                style={{ color: role.accentHex }}
              >
                <RoleSymbolIcon symbolName={role.symbolName} className="w-10 h-10" />
              </div>
              <span className="font-display font-bold text-lg text-amber-100">
                {role.displayName}
              </span>
            </div>
          )}

          {/* Measured Gradient Scrim for 4.5:1 text contrast */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#120D0A] via-[#120D0A]/45 to-transparent" />

          {/* Top Bar: Non-Color Symbol + Base Points */}
          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
            <div
              className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#120D0A]/90 border border-amber-500/30 text-[11px] font-semibold text-amber-100 whitespace-nowrap shrink-0"
              title={role.symbolLabel}
            >
              <span style={{ color: role.accentHex }} className="shrink-0">
                <RoleSymbolIcon symbolName={role.symbolName} className="w-3.5 h-3.5" />
              </span>
              <span>{role.shortTitle}</span>
            </div>

            <div className="px-2 py-0.5 rounded-lg bg-[#120D0A]/90 border border-amber-500/30 font-mono tabular-nums text-[11px] font-bold text-amber-300 whitespace-nowrap shrink-0">
              {pointsAwarded !== undefined && pointsAwarded !== null
                ? `+${pointsAwarded} PTS`
                : `${role.basePoints} PTS`}
            </div>
          </div>

          {/* Bottom Overlay: Player Name & Role Title */}
          <div className="absolute bottom-3 left-3 right-3">
            {playerName && (
              <div className="text-xs font-medium text-amber-300/90 truncate mb-0.5">
                {playerName}
              </div>
            )}
            <h3 className="font-display font-bold text-lg sm:text-xl text-[#FDF8F0] leading-tight">
              {role.displayName}
            </h3>
            <p className="text-xs text-[#D6C7B2] mt-0.5">{role.subtitle}</p>
          </div>
        </div>

        {/* Role Mechanics Description */}
        {!compact && (
          <div className="p-3.5 text-xs sm:text-sm text-[#E5D7C6] leading-relaxed border-t border-amber-900/30 bg-[#18110D]">
            {role.description}
          </div>
        )}
      </div>
    </WrapperTag>
  );
}
