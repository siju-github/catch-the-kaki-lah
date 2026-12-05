/**
 * Non-Production Dev Panel for Testing & Verification.
 * Supports:
 * - Force Inspector Right (CAUGHT -> +100 Authority bonus)
 * - Force Inspector Wrong (ESCAPED_WRONG -> 500 pts stolen)
 * - Force Timeout (ESCAPED_TIMEOUT -> 500 pts stolen)
 * - Skip 45s Timer
 * - Seeded RNG Controls
 * - Force 2D Fallback Mode (simulating WebGL disabled / reduced motion)
 */

import React, { useState } from 'react';
import { Wrench, ChevronDown, ChevronUp } from 'lucide-react';

interface DevPanelProps {
  onForceOutcome: (mode: 'RIGHT' | 'WRONG' | 'TIMEOUT') => void;
  onSkipTimer: () => void;
  currentSeed: number;
  onApplySeed: (newSeed: number) => void;
  force2DFallback: boolean;
  onToggle2DFallback: () => void;
  adapterStatus: string;
}

export function DevPanel({
  onForceOutcome,
  onSkipTimer,
  currentSeed,
  onApplySeed,
  force2DFallback,
  onToggle2DFallback,
  adapterStatus,
}: DevPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [seedInput, setSeedInput] = useState(String(currentSeed));

  return (
    <div className="fixed bottom-3 right-3 z-40 max-w-xs sm:max-w-sm">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Dev Verification Panel"
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1E1510]/95 border border-amber-500/40 text-amber-300 hover:bg-[#2A1D15] text-xs font-mono font-semibold flex items-center gap-2 shadow-xl"
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Dev Panel</span>
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
      ) : (
        <div
          role="region"
          aria-label="Developer Testing Controls"
          className="rounded-2xl bg-[#18110D] border border-amber-500/50 p-4 text-xs text-[#FDF8F0] shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between gap-4 pb-2 border-b border-amber-900/50">
            <div className="flex items-center gap-1.5 font-mono font-bold text-amber-300">
              <Wrench className="w-3.5 h-3.5" />
              <span>Dev Panel (Non-Prod)</span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close Dev Verification Panel"
              className="px-2 py-1 rounded-lg bg-[#271B14] text-amber-200 hover:bg-amber-900/40 flex items-center gap-1"
            >
              <span>Hide</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="font-mono text-[11px] text-[#C7B6A2]">
              Force Round Outcome (Right / Wrong / Timeout):
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onForceOutcome('RIGHT')}
                className="min-h-[38px] px-2 py-1.5 rounded-lg bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/50 text-emerald-200 font-semibold"
              >
                Force Right
              </button>
              <button
                type="button"
                onClick={() => onForceOutcome('WRONG')}
                className="min-h-[38px] px-2 py-1.5 rounded-lg bg-red-950/90 hover:bg-red-900 border border-red-500/50 text-red-200 font-semibold"
              >
                Force Wrong
              </button>
              <button
                type="button"
                onClick={() => onForceOutcome('TIMEOUT')}
                className="min-h-[38px] px-2 py-1.5 rounded-lg bg-amber-950/90 hover:bg-amber-900 border border-amber-500/50 text-amber-200 font-semibold"
              >
                Force Timeout
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onSkipTimer}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#291D15] hover:bg-amber-900/40 border border-amber-700/50 text-amber-200 font-semibold"
            >
              Skip 45s Timer
            </button>
            <button
              type="button"
              onClick={onToggle2DFallback}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#291D15] hover:bg-amber-900/40 border border-amber-700/50 text-amber-200 font-semibold"
            >
              {force2DFallback ? 'Use 3D WebGL' : 'Force 2D Mode'}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseInt(seedInput, 10);
              if (!Number.isNaN(parsed) && parsed > 0) {
                onApplySeed(parsed);
              }
            }}
            className="flex items-center gap-1.5 pt-1"
          >
            <label htmlFor="dev-seed-input" className="font-mono text-[11px] text-[#C7B6A2] shrink-0">
              RNG Seed:
            </label>
            <input
              id="dev-seed-input"
              type="number"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-[#120D0A] border border-amber-800/60 font-mono text-amber-200"
            />
            <button
              type="submit"
              className="min-h-[36px] px-3 py-1 rounded-lg bg-amber-500 text-[#120D0A] font-bold shrink-0"
            >
              Set Seed
            </button>
          </form>

          <div className="pt-1 border-t border-amber-900/40 font-mono text-[11px] text-[#B5A48F] truncate">
            DB Adapter: {adapterStatus}
          </div>
        </div>
      )}
    </div>
  );
}
