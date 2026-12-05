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
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-amber-500/40 bg-[#1A120D] text-[#FDF8F0] shadow-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-amber-900/50">
          <div>
            <h2 id="how-to-play-title" className="font-display font-bold text-xl sm:text-2xl text-amber-300">
              How to Play · Catch the Kaki Lah
            </h2>
            <p className="text-xs sm:text-sm text-[#D6C7B2] mt-0.5">
              Active Role Pack: {pack.name} — 5 Players · 5 or 10 Rounds
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How to Play drawer"
            className="min-w-[44px] min-h-[44px] rounded-xl border border-amber-700/50 bg-[#261A13] hover:bg-amber-900/40 flex items-center justify-center text-amber-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Step Core Loop */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-4">
          <div className="p-3.5 rounded-xl bg-[#231811] border border-amber-900/40">
            <div className="font-mono text-xs font-bold text-amber-400">01. SECRET DRAW</div>
            <div className="font-display font-bold text-sm text-amber-100 mt-1">
              Draw Your Folded Chit
            </div>
            <p className="text-xs text-[#D6C7B2] mt-1 leading-relaxed">
              5 chits are dealt secretly. Balanced 5-round rotation guarantees everyone plays Inspector and Kaki equally often.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#231811] border border-amber-900/40">
            <div className="font-mono text-xs font-bold text-amber-400">02. 45s INTERROGATION</div>
            <div className="font-display font-bold text-sm text-amber-100 mt-1">
              Inspector vs 4 Suspects
            </div>
            <p className="text-xs text-[#D6C7B2] mt-1 leading-relaxed">
              The Inspector reveals publicly. The 3 Authorities and 1 Kaki stay hidden, trading banter and bluffing tells.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#231811] border border-amber-900/40">
            <div className="font-mono text-xs font-bold text-amber-400">03. LOCK IN OR HEIST</div>
            <div className="font-display font-bold text-sm text-amber-100 mt-1">
              Case Cracked or 500 Stolen
            </div>
            <p className="text-xs text-[#D6C7B2] mt-1 leading-relaxed">
              Right guess: Inspector keeps 500 &amp; Authorities get +100 bonus. Wrong guess or timeout: Kaki steals 500 pts!
            </p>
          </div>
        </div>

        {/* Role Pack Breakdown */}
        <h3 className="font-display font-bold text-sm uppercase tracking-wider text-amber-300 mt-5 mb-2.5">
          The 5 Chits at the Table ({pack.name})
        </h3>
        <div className="space-y-2">
          {roles.map((role) => (
            <div
              key={role.slotId}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#211710] border border-amber-900/30"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl bg-[#140E0A] border border-amber-500/30 flex items-center justify-center shrink-0"
                  style={{ color: role.accentHex }}
                >
                  <RoleSymbolIcon symbolName={role.symbolName} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-amber-100 truncate">
                    {role.displayName}
                  </div>
                  <div className="text-xs text-[#C7B6A2] truncate">{role.subtitle}</div>
                </div>
              </div>
              <div className="text-right shrink-0 font-mono tabular-nums">
                <div className="text-xs font-bold text-amber-300">{role.basePoints} BASE PTS</div>
                <div className="text-[11px] text-[#C7B6A2]">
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
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#120D0A] font-display font-bold text-sm transition-colors"
          >
            Got It, Let’s Play!
          </button>
        </div>
      </div>
    </div>
  );
}
