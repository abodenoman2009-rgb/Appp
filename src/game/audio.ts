import type { EngineSoundProfile } from './types';

export class VehicleAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private muted = false;
  private volume = 0.45;
  private started = false;
  private hornActive = false;
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  unlock() {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.45;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic pair through warm lowpass filter
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const eGain = ctx.createGain();
      eGain.gain.value = 0.0;
      filter.connect(eGain);
      eGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;
      osc1.connect(filter);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 110;
      osc2.connect(filter);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineGain = eGain;
      this.engineFilter = filter;

      // Rain pink-ish noise loop
      const bufSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < bufSize; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.92 * b0 + w * 0.08;
        data[i] = b0 * 2.5;
      }
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buffer;
      rainSrc.loop = true;
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'bandpass';
      rFilter.frequency.value = 1100;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      rainSrc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(master);
      rainSrc.start();
      this.rainGain = rGain;

      // Authentic dual-tone horn
      const hGain = ctx.createGain();
      hGain.gain.value = 0;
      hGain.connect(master);
      const hA = ctx.createOscillator();
      const hB = ctx.createOscillator();
      hA.type = 'sawtooth';
      hB.type = 'sawtooth';
      hA.frequency.value = 392;
      hB.frequency.value = 494;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'lowpass';
      hFilter.frequency.value = 1400;
      hA.connect(hFilter);
      hB.connect(hFilter);
      hFilter.connect(hGain);
      hA.start();
      hB.start();
      this.hornOscA = hA;
      this.hornOscB = hB;
      this.hornGain = hGain;

      this.started = true;
    } catch {
      // Audio unavailable in restricted sandbox
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol)) * 0.7;
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  playSignalTick(high = true) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(high ? 880 : 660, now);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  isMuted(): boolean {
    return this.muted;
  }

  update(
    rpm: number,
    redlineRpm: number,
    throttle: number,
    profile: EngineSoundProfile,
    isRaining: boolean,
    hornPressed: boolean,
    paused: boolean,
  ) {
    if (!this.started || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineGain || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (paused) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.rainGain) this.rainGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.hornGain) this.hornGain.gain.setTargetAtTime(0, now, 0.03);
      return;
    }

    const ratio = Math.max(0.12, Math.min(1.1, rpm / redlineRpm));
    const baseHz =
      profile === 'heavy_diesel'
        ? 36
        : profile === 'diesel'
          ? 44
          : profile === 'v8'
            ? 52
            : profile === 'inline6'
              ? 60
              : 66;
    const freq = baseHz + ratio * (profile === 'inline4' ? 145 : profile === 'inline6' ? 128 : 108);
    this.engineOsc1.frequency.setTargetAtTime(freq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(
      freq * (profile === 'v8' ? 1.5 : profile === 'inline6' ? 1.333 : 2.0),
      now,
      0.04,
    );
    this.engineFilter.frequency.setTargetAtTime(220 + ratio * 650 + throttle * 420, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.08 + throttle * 0.14 + ratio * 0.08, now, 0.05);

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(isRaining ? 0.16 : 0, now, 0.25);
    }

    if (this.hornGain && hornPressed !== this.hornActive) {
      this.hornActive = hornPressed;
      this.hornGain.gain.setTargetAtTime(hornPressed ? 0.18 : 0, now, 0.015);
      if (this.hornOscA && this.hornOscB) {
        this.hornOscA.frequency.setValueAtTime(profile === 'heavy_diesel' ? 240 : 392, now);
        this.hornOscB.frequency.setValueAtTime(profile === 'heavy_diesel' ? 302 : 494, now);
      }
    }
  }

  playShift() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playImpact(severity: number) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    g.gain.setValueAtTime(Math.min(0.45, 0.15 + severity * 0.35), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playChime(success = true) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = success ? [523.25, 659.25, 783.99] : [330, 261.6];
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      g.gain.setValueAtTime(0.16, now + idx * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.32);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.35);
    });
  }

  dispose() {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
