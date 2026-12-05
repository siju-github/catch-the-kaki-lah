/**
 * Compact "How to Play" Drawer for Catch the Kaki Lah.
 * Explains the 5 roles in the active Role Pack, the 45s accusation phase,
 * and the +100 "Case Cracked" authority bonus vs 500-point Kaki heist.
 */

import React from 'react';
import { X } from 'lucide-react';
import { getAllRoleDefinitions, ROLE_PACKS } from '../engine/packs';
import { RolePackId } from '../engine/types';
import { RoleSymbolIcon } from './RoleSymbolIcon';

interface HowToPlayDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  rolePack: RolePackId;
}

export function HowToPlayDrawer({ isOpen, onClose, rolePack }: HowToPlayDrawerProps) {
  if (!isOpen) return null;

  const pack = ROLE_PACKS[rolePack];
  const roles = getAllRoleDefinitions(rolePack);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-3 sm:p-6"
    >
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#231555] to-[#16123B] text-white shadow-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-indigo-400/35">
          <div>
            <h2 id="how-to-play-title" className="font-display font-bold text-xl sm:text-2xl text-amber-300">
              How to Play · Catch the Kaki Lah
            </h2>
            <p className="text-xs sm:text-sm text-cyan-100 mt-0.5">
              Active Role Pack: {pack.name} — 5 Players · 5 or 10 Rounds
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How to Play drawer"
            className="min-w-[44px] min-h-[44px] rounded-xl border border-cyan-400/40 bg-[#2D1E6B] hover:bg-indigo-700/60 flex items-center justify-center text-cyan-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Step Core Loop */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-4">
          <div className="p-3.5 rounded-xl bg-[#2B1B64] border border-cyan-400/35">
            <div className="font-mono text-xs font-bold text-cyan-300">01. SECRET DRAW</div>
            <div className="font-display font-bold text-sm text-white mt-1">
              Draw Your Folded Chit
            </div>
            <p className="text-xs text-indigo-100 mt-1 leading-relaxed">
              5 chits are dealt secretly. Balanced 5-round rotation guarantees everyone plays Inspector and Kaki equally often.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#2B1B64] border border-pink-400/35">
            <div className="font-mono text-xs font-bold text-pink-300">02. 45s INTERROGATION</div>
            <div className="font-display font-bold text-sm text-white mt-1">
              Inspector vs 4 Suspects
            </div>
            <p className="text-xs text-indigo-100 mt-1 leading-relaxed">
              The Inspector reveals publicly. The 3 Authorities and 1 Kaki stay hidden, trading banter and bluffing tells.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#2B1B64] border border-amber-400/35">
            <div className="font-mono text-xs font-bold text-amber-300">03. LOCK IN OR HEIST</div>
            <div className="font-display font-bold text-sm text-white mt-1">
              Case Cracked or 500 Stolen
            </div>
            <p className="text-xs text-indigo-100 mt-1 leading-relaxed">
              Right guess: Inspector keeps 500 &amp; Authorities get +100 bonus. Wrong guess or timeout: Kaki steals 500 pts!
            </p>
          </div>
        </div>

        {/* Role Pack Breakdown */}
        <h3 className="font-display font-bold text-sm uppercase tracking-wider text-cyan-300 mt-5 mb-2.5">
          The 5 Chits at the Table ({pack.name})
        </h3>
        <div className="space-y-2">
          {roles.map((role) => (
            <div
              key={role.slotId}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#1D154B] border border-indigo-400/35"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl bg-[#120D31] border border-cyan-400/40 flex items-center justify-center shrink-0"
                  style={{ color: role.accentHex }}
                >
                  <RoleSymbolIcon symbolName={role.symbolName} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-white truncate">
                    {role.displayName}
                  </div>
                  <div className="text-xs text-indigo-200 truncate">{role.subtitle}</div>
                </div>
              </div>
              <div className="text-right shrink-0 font-mono tabular-nums">
                <div className="text-xs font-bold text-amber-300">{role.basePoints} BASE PTS</div>
                <div className="text-[11px] text-cyan-200">
                  {role.roleKey === 'thief'
                    ? 'Steals 500 on escape'
                    : role.roleKey === 'inspector'
                    ? '0 if wrong/timeout'
                    : '+100 if Case Cracked'}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-sm transition-colors shadow-lg"
          >
            Got It, Let’s Play!
          </button>
        </div>
      </div>
    </div>
  );
}
