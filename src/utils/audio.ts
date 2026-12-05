/**
 * Procedural Web Audio API Sound Effects + Character Voice Acting (Web Speech API
 * with formant vocal-blip synthesis) for Catch the Kaki Lah.
 * Zero external audio file dependencies (no 404s).
 * Strictly waits for the first user gesture before initializing AudioContext
 * and respects the global mute toggle.
 */

export type VoiceCharacterProfile =
  | 'inspector'
  | 'kaki'
  | 'suspect_nervous'
  | 'suspect_confident'
  | 'suspect_deflecting'
  | 'announcer';

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private unlocked: boolean = false;
  private voiceEnabled: boolean = true;
  private lastSpokenLine: string = '';
  private listeners: Set<(line: string) => void> = new Set();

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speechSynthesis cancel errors
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public getLastSpokenLine(): string {
    return this.lastSpokenLine;
  }

  public subscribeVoiceLine(cb: (line: string) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emitVoiceLine(line: string): void {
    this.lastSpokenLine = line;
    this.listeners.forEach((cb) => cb(line));
  }

  public unlockOnUserGesture(): void {
    this.unlocked = true;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || !this.unlocked) return null;
    if (!this.ctx) {
      this.unlockOnUserGesture();
    }
    return this.ctx;
  }

  /** Crisp paper chit fold / flip sound */
  public playChitFlip(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.09);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Inspector public badge reveal whistle/chime */
  public playInspectorReveal(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.12, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.24);
    });
  }

  /** Final-10s countdown tension woodblock tick */
  public playTensionTick(isCritical: boolean = false): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isCritical ? 880 : 660, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Victory fanfare when Inspector catches the Kaki */
  public playCaseCrackedFanfare(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5]; // C5 major arpeggio
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.15, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.38);
    });
  }

  /** Dramatic minor heist stinger when Kaki steals 500 points */
  public playHeistStinger(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [440, 392, 311.13, 220]; // Descending minor slide
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.11, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.3);
    });
  }

  /**
   * Synthesizes a multi-syllable formant voice chatter blip so character speech
   * has tactile audio feedback even before or alongside Web Speech TTS.
   */
  public playVocalCadence(profile: VoiceCharacterProfile): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const baseFreqs: Record<VoiceCharacterProfile, number[]> = {
      inspector: [195, 230, 210, 260],
      kaki: [280, 350, 310, 390],
      suspect_nervous: [310, 360, 295, 370],
      suspect_confident: [185, 215, 200, 225],
      suspect_deflecting: [250, 290, 240, 310],
      announcer: [220, 261.63, 293.66, 329.63],
    };

    const syllables = baseFreqs[profile] || baseFreqs.announcer;
    syllables.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = profile === 'kaki' || profile === 'suspect_nervous' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, start + 0.04);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 2.4, start);
      filter.Q.setValueAtTime(3.0, start);

      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.048);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.05);
    });
  }

  /**
   * Speaks a line of dialogue using the browser's Web Speech API (`speechSynthesis`)
   * tuned to each Kopitiam character archetype, paired with a vocal cadence blip.
   */
  public speakLine(text: string, profile: VoiceCharacterProfile = 'announcer'): void {
    this.emitVoiceLine(text);
    if (this.muted || !this.voiceEnabled) return;

    this.playVocalCadence(profile);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      // Prefer Singapore English (en-SG), Southeast Asian/UK English, or any clear English voice
      const preferredVoice =
        voices.find((v) => v.lang.toLowerCase() === 'en-sg') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-au')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }
      utterance.lang = preferredVoice?.lang || 'en-SG';

      switch (profile) {
        case 'inspector':
          utterance.pitch = 0.9;
          utterance.rate = 1.05;
          break;
        case 'kaki':
          utterance.pitch = 1.18;
          utterance.rate = 1.12;
          break;
        case 'suspect_nervous':
          utterance.pitch = 1.22;
          utterance.rate = 1.15;
          break;
        case 'suspect_confident':
          utterance.pitch = 0.94;
          utterance.rate = 0.98;
          break;
        case 'suspect_deflecting':
          utterance.pitch = 1.08;
          utterance.rate = 1.08;
          break;
        default:
          utterance.pitch = 1.0;
          utterance.rate = 1.03;
          break;
      }

      utterance.volume = 0.95;
      synth.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }

  /**
   * Spoken announcement when the Inspector steps forward to start the 45s interrogation.
   */
  public speakInspectorInterrogationStart(inspectorName: string, singlish: boolean): void {
    const line = singlish
      ? `Inspector ${inspectorName} on duty! Who is hiding the Kaki chit? Forty-five seconds to interrogate, don't act blur!`
      : `Inspector ${inspectorName} on duty! Forty-five seconds on the clock to find the hidden Thief.`;
    this.speakLine(line, 'inspector');
  }

  /**
   * Spoken voice when guessing / targeting a suspect or tapping their alibi bubble.
   */
  public speakSuspectGuessAndAlibi(
    suspectName: string,
    alibiLine: string,
    tellStrength: 'nervous' | 'confident' | 'subtle' | 'deflecting' = 'subtle',
    includeInspectorCallout: boolean = true
  ): void {
    const profile: VoiceCharacterProfile =
      tellStrength === 'nervous'
        ? 'suspect_nervous'
        : tellStrength === 'confident'
        ? 'suspect_confident'
        : 'suspect_deflecting';

    const spokenText = includeInspectorCallout
      ? `Suspecting ${suspectName}! ${suspectName} says: ${alibiLine}`
      : `${suspectName} says: ${alibiLine}`;

    this.speakLine(spokenText, profile);
  }

  /**
   * Spoken voice when locking in the official accusation and revealing the catch / heist outcome!
   */
  public speakResolutionOutcome(params: {
    outcome: 'CAUGHT' | 'ESCAPED_WRONG' | 'ESCAPED_TIMEOUT' | null;
    headline: string;
    accusedName?: string;
    kakiName?: string;
    singlish: boolean;
  }): void {
    const { outcome, headline, accusedName, kakiName, singlish } = params;
    if (!outcome) return;
    if (outcome === 'CAUGHT') {
      const line = singlish
        ? `Gotcha, ${kakiName || 'Kaki'}! ${headline}`
        : `Case cracked! ${kakiName || 'The Thief'} has been caught red-handed! ${headline}`;
      this.speakLine(line, 'inspector');
    } else if (outcome === 'ESCAPED_WRONG') {
      const line = singlish
        ? `Alamak, wrong person! You accused ${accusedName || 'an innocent VIP'}, while ${
            kakiName || 'the Kaki'
          } cabut with 500 points! ${headline}`
        : `Wrong accusation! ${accusedName || 'That suspect'} was innocent, and ${
            kakiName || 'the Thief'
          } stole 500 points! ${headline}`;
      this.speakLine(line, 'kaki');
    } else {
      const line = singlish
        ? `Time's up lah! ${kakiName || 'The Kaki'} escaped into the night with 500 points! ${headline}`
        : `Deadline expired! ${kakiName || 'The Thief'} escaped with 500 points! ${headline}`;
      this.speakLine(line, 'kaki');
    }
  }
}

export const soundFX = new SoundManager();
