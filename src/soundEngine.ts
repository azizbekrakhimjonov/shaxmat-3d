// Procedural Cathedral Web Audio Sound Engine for MK CHESS
// Synthesizes tactile carved-stone, metallic sword clash, shatter, and cathedral chimes with zero external audio assets.

const SOUND_MUTE_STORAGE_KEY = 'mkChess_muted';

class WizardChessSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = window.localStorage?.getItem(SOUND_MUTE_STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): boolean {
    this.muted = Boolean(mute);
    try {
      window.localStorage?.setItem(SOUND_MUTE_STORAGE_KEY, this.muted ? '1' : '0');
    } catch {}
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.02);
    }
    return this.muted;
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.muted);
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureReady(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted) return null;
    this.unlock();
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.masterGain };
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public playSelect(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.065);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public playDeselect(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.055);

    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playMoveSlide(durationSec = 0.7): void {
    const audio = this.ensureReady();
    if (!audio || !this.noiseBuffer) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const dur = Math.max(0.3, Math.min(1.4, durationSec * 0.75));

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(260, t);
    filter.frequency.exponentialRampToValueAtTime(420, t + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(210, t + dur);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.075, t + dur * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  public playMoveSettle(isCastle = false): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;

    const triggerThud = (offset: number, pitchScale = 1.0, vol = 0.28) => {
      const t = ctx.currentTime + offset;
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(128 * pitchScale, t);
      bodyOsc.frequency.exponentialRampToValueAtTime(46 * pitchScale, t + 0.14);

      bodyGain.gain.setValueAtTime(0.001, t);
      bodyGain.gain.linearRampToValueAtTime(vol, t + 0.006);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(out);
      bodyOsc.start(t);
      bodyOsc.stop(t + 0.19);

      // Subtle marble click transient
      const tapOsc = ctx.createOscillator();
      const tapGain = ctx.createGain();
      tapOsc.type = 'triangle';
      tapOsc.frequency.setValueAtTime(640 * pitchScale, t);
      tapOsc.frequency.exponentialRampToValueAtTime(220 * pitchScale, t + 0.035);
      tapGain.gain.setValueAtTime(vol * 0.35, t);
      tapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      tapOsc.connect(tapGain);
      tapGain.connect(out);
      tapOsc.start(t);
      tapOsc.stop(t + 0.045);
    };

    triggerThud(0, 1.0, 0.28);
    if (isCastle) {
      triggerThud(0.11, 0.86, 0.24);
    }
  }

  public playCaptureWindup(): void {
    const audio = this.ensureReady();
    if (!audio || !this.noiseBuffer) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(1750, t + 0.24);
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(t);
    src.stop(t + 0.3);
  }

  public playCaptureImpact(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    // 1. Deep heavy impact thump
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(110, t);
    subOsc.frequency.exponentialRampToValueAtTime(30, t + 0.34);
    subGain.gain.setValueAtTime(0.45, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    subOsc.connect(subGain);
    subGain.connect(out);
    subOsc.start(t);
    subOsc.stop(t + 0.4);

    // 2. Forged blade metallic ring
    for (const freq of [640, 995, 1520]) {
      const mOsc = ctx.createOscillator();
      const mGain = ctx.createGain();
      mOsc.type = 'triangle';
      mOsc.frequency.setValueAtTime(freq, t);
      mOsc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + 0.28);
      mGain.gain.setValueAtTime(0.06, t);
      mGain.gain.exponentialRampToValueAtTime(0.001, t + 0.29);
      mOsc.connect(mGain);
      mGain.connect(out);
      mOsc.start(t);
      mOsc.stop(t + 0.31);
    }

    // 3. Stone shatter crumble noise burst
    if (this.noiseBuffer) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, t);
      filter.frequency.exponentialRampToValueAtTime(340, t + 0.42);
      filter.Q.value = 0.85;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.32, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.46);

      nSrc.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);
      nSrc.start(t);
      nSrc.stop(t + 0.48);
    }
  }

  public playCheckWarning(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    for (const [idx, freq] of [293.66, 440.0, 554.37].entries()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.045);

      gain.gain.setValueAtTime(0.001, t + idx * 0.045);
      gain.gain.linearRampToValueAtTime(0.11, t + idx * 0.045 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.045 + 0.55);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t + idx * 0.045);
      osc.stop(t + idx * 0.045 + 0.58);
    }
  }

  public playPromotion(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const notes = [293.66, 369.99, 440.0, 587.33];
    notes.forEach((freq, i) => {
      const start = ctx.currentTime + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);

      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }

  public playGameOver(reason: 'checkmate' | 'resign' | 'draw' = 'checkmate'): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const chord = reason === 'draw' ? [293.66, 440.0] : [146.83, 220.0, 293.66, 369.99];
    chord.forEach((freq, i) => {
      const start = t + i * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 1.35);

      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 1.4);
    });
  }

  public playOnlineNotify(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    for (const [i, freq] of [523.25, 659.25].entries()) {
      const start = t + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.26);
    }
  }
}

export const soundEngine = new WizardChessSoundEngine();
