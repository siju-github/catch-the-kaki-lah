/**
 * Online Room Invite & QR Code Modal.
 * Generates a scannable QR code and one-tap copy link for the 5-char room code.
 */

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, X } from 'lucide-react';

interface InviteRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
}

export function InviteRoomModal({ isOpen, onClose, roomCode }: InviteRoomModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode)}`
      : `?room=${roomCode}`;

  useEffect(() => {
    if (!isOpen || !roomCode) return;
    QRCode.toDataURL(inviteUrl, {
      width: 220,
      margin: 2,
      color: {
        dark: '#120D0A',
        light: '#FEF3C7',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [isOpen, roomCode, inviteUrl]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#1A120D] text-[#FDF8F0] shadow-2xl p-5 sm:p-6 text-center">
        <div className="flex items-center justify-between pb-3 border-b border-amber-900/40">
          <h2 id="invite-modal-title" className="font-display font-bold text-lg text-amber-300">
            Invite Kakis to Table
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite modal"
            className="min-w-[44px] min-h-[44px] rounded-xl border border-amber-800/50 bg-[#261A13] flex items-center justify-center text-amber-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="my-4">
          <div className="text-xs uppercase tracking-widest text-[#C7B6A2]">
            5-Character Room Code (No 0/O/1/I)
          </div>
          <div className="mt-1 font-mono font-bold text-4xl tracking-[0.25em] text-amber-300 bg-[#120D0A] py-3 px-4 rounded-xl border border-amber-500/40">
            {roomCode}
          </div>
        </div>

        {qrDataUrl && (
          <div className="flex justify-center my-4">
            <img
              src={qrDataUrl}
              alt={`QR code to join room ${roomCode}`}
              className="w-44 h-44 rounded-xl border-2 border-amber-400 shadow-lg"
            />
          </div>
        )}

        <p className="text-xs text-[#D6C7B2] mb-4">
          Friends can scan this QR code or enter code <strong className="text-amber-200">{roomCode}</strong> in Online Room mode. Any empty seats are automatically filled by bots!
        </p>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#120D0A] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Invite Link Copied!' : 'Copy Invite Link'}</span>
        </button>
      </div>
    </div>
  );
}
