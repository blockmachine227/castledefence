export type SoundEvent =
  | 'arrow'
  | 'magic'
  | 'explosion'
  | 'lightning'
  | 'slash'
  | 'crit'
  | 'coin'
  | 'build'
  | 'evolve'
  | 'reward'
  | 'boss'
  | 'freeze'
  | 'heal'
  | 'horn'
  | 'skill'
  | 'teleport'
  | 'life_lost';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.45;
  private readonly lastPlayedAt = new Map<SoundEvent, number>();

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
  }

  play(event: SoundEvent): void {
    if (this.muted || this.volume <= 0.001) return;
    if (!this.ctx) {
      this.unlock();
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    // Throttle rapid fire sounds so 3x speed stays punchy and clean
    const nowMs = performance.now();
    const minGap =
      event === 'arrow' || event === 'slash' || event === 'coin'
        ? 55
        : event === 'magic' || event === 'explosion' || event === 'lightning'
          ? 70
          : 40;
    const prev = this.lastPlayedAt.get(event) ?? 0;
    if (nowMs - prev < minGap) return;
    this.lastPlayedAt.set(event, nowMs);

    const t = ctx.currentTime;
    const v = this.volume;

    switch (event) {
      case 'arrow':
        this.playNoise(t, 0.055, 'highpass', 2400, 0.16 * v);
        this.playTone(t, 'triangle', 680, 290, 0.06, 0.14 * v);
        break;
      case 'magic':
        this.playTone(t, 'sine', 520, 960, 0.12, 0.16 * v);
        this.playTone(t + 0.02, 'triangle', 780, 1180, 0.1, 0.09 * v);
        break;
      case 'explosion':
        this.playNoise(t, 0.28, 'lowpass', 620, 0.36 * v);
        this.playTone(t, 'sine', 120, 32, 0.26, 0.38 * v);
        break;
      case 'lightning':
        this.playNoise(t, 0.12, 'bandpass', 2100, 0.22 * v);
        this.playTone(t, 'sawtooth', 1280, 320, 0.11, 0.14 * v);
        break;
      case 'slash':
        this.playNoise(t, 0.075, 'bandpass', 1750, 0.2 * v);
        this.playTone(t, 'sawtooth', 420, 140, 0.07, 0.11 * v);
        break;
      case 'crit':
        this.playTone(t, 'triangle', 880, 1480, 0.1, 0.2 * v);
        this.playTone(t + 0.03, 'sine', 1320, 1760, 0.09, 0.15 * v);
        break;
      case 'coin':
        this.playTone(t, 'sine', 987.77, 987.77, 0.06, 0.15 * v);
        this.playTone(t + 0.055, 'sine', 1318.51, 1318.51, 0.11, 0.16 * v);
        break;
      case 'build':
        this.playTone(t, 'triangle', 220, 330, 0.08, 0.22 * v);
        this.playTone(t + 0.06, 'triangle', 330, 440, 0.1, 0.2 * v);
        break;
      case 'evolve':
        this.playArpeggio(t, [440, 554.37, 659.25, 880], 0.075, 'triangle', 0.22 * v);
        break;
      case 'reward':
        this.playArpeggio(t, [523.25, 659.25, 783.99, 1046.5], 0.09, 'sine', 0.25 * v);
        break;
      case 'boss':
        // Deep ominous war horn double blast
        this.playHornBlast(t, 110, 0.34, 0.32 * v);
        this.playHornBlast(t + 0.38, 98, 0.48, 0.36 * v);
        break;
      case 'freeze':
        this.playNoise(t, 0.18, 'highpass', 3200, 0.2 * v);
        this.playArpeggio(t, [1567.98, 2093, 2637], 0.045, 'sine', 0.15 * v);
        break;
      case 'heal':
        this.playArpeggio(t, [440, 554.37, 659.25, 880], 0.065, 'sine', 0.18 * v);
        break;
      case 'horn':
        this.playArpeggio(t, [392, 523.25, 659.25, 783.99], 0.095, 'sawtooth', 0.16 * v);
        break;
      case 'skill':
        this.playTone(t, 'sawtooth', 360, 740, 0.14, 0.16 * v);
        this.playTone(t + 0.04, 'triangle', 740, 520, 0.14, 0.15 * v);
        break;
      case 'teleport':
        this.playTone(t, 'sine', 960, 260, 0.18, 0.18 * v);
        this.playTone(t + 0.05, 'triangle', 320, 1120, 0.16, 0.12 * v);
        break;
      case 'life_lost':
        this.playTone(t, 'sawtooth', 220, 95, 0.24, 0.26 * v);
        break;
    }
  }

  private playTone(
    startTime: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoise(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    peakGain: number,
  ): void {
    const ctx = this.ctx!;
    if (!this.noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  private playArpeggio(
    startTime: number,
    notes: number[],
    step: number,
    type: OscillatorType,
    peakGain: number,
  ): void {
    notes.forEach((freq, idx) => {
      this.playTone(startTime + idx * step, type, freq, freq, step * 1.8, peakGain);
    });
  }

  private playHornBlast(startTime: number, freq: number, duration: number, peakGain: number): void {
    const ctx = this.ctx!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    filter.connect(gain);
    gain.connect(ctx.destination);

    for (const detune of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime(detune, startTime);
      osc.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.03);
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}
