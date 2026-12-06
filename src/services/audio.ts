import type { AudioSettings } from '../data/types';

const MELODY = [
  523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
  440.0, 0, 523.25, 659.25, 587.33, 0, 493.88, 0,
  349.23, 440.0, 523.25, 0, 659.25, 587.33, 523.25, 0,
  392.0, 493.88, 587.33, 0, 659.25, 0, 587.33, 0,
];
const BASS = [
  130.81, 0, 130.81, 196.0, 130.81, 0, 196.0, 0,
  110.0, 0, 110.0, 164.81, 110.0, 0, 164.81, 0,
  87.31, 0, 87.31, 130.81, 87.31, 0, 130.81, 0,
  98.0, 0, 98.0, 146.83, 98.0, 0, 123.47, 0,
];
const ARP = [
  261.63, 329.63, 392.0, 493.88, 261.63, 329.63, 392.0, 493.88,
  220.0, 261.63, 329.63, 392.0, 220.0, 261.63, 329.63, 392.0,
  174.61, 220.0, 261.63, 329.63, 174.61, 220.0, 261.63, 329.63,
  196.0, 246.94, 293.66, 349.23, 196.0, 246.94, 293.66, 349.23,
];

class ChiptuneAudioService {
  private ctx: AudioContext | null = null;
  private musicIn: AudioNode | null = null;
  private musicGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private fastTempo = false;
  private settings: AudioSettings = { musicEnabled: true, sfxEnabled: true };

  syncSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (!this.settings.musicEnabled) {
      this.stopMusic();
    } else if (this.ctx) {
      this.startMusic();
    }
  }

  setFastTempo(fast: boolean): void {
    this.fastTempo = fast;
  }

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        const gain = this.ctx.createGain();
        gain.gain.value = this.settings.musicEnabled ? 0.48 : 0;
        lp.connect(gain);
        gain.connect(this.ctx.destination);
        this.musicIn = lp;
        this.musicGain = gain;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  unlockAndStart(): void {
    this.ensureContext();
    if (this.settings.musicEnabled && this.timer === null) {
      this.startMusic();
    }
  }

  startMusic(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.settings.musicEnabled) return;
    if (this.musicGain) this.musicGain.gain.value = 0.48;
    if (this.timer !== null) return;
    this.scheduleTick();
  }

  stopMusic(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.musicGain) this.musicGain.gain.value = 0;
  }

  private scheduleTick(): void {
    if (!this.settings.musicEnabled || !this.ctx || !this.musicIn) {
      this.timer = null;
      return;
    }
    const idx = this.step % MELODY.length;
    const ms = this.fastTempo ? 190 : 255;
    this.playMusicTone(MELODY[idx] ?? 0, (ms / 1000) * 0.9, 'triangle', 0.06);
    this.playMusicTone(BASS[idx] ?? 0, (ms / 1000) * 1.1, 'sine', 0.08);
    this.playMusicTone(ARP[idx] ?? 0, (ms / 1000) * 0.45, 'square', 0.016);
    this.step += 1;
    this.timer = window.setTimeout(() => this.scheduleTick(), ms);
  }

  private playMusicTone(freq: number, dur: number, type: OscillatorType, vol: number): void {
    if (!freq || !this.ctx || !this.musicIn) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.musicIn);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private tone(freq: number, dur = 0.08, type: OscillatorType = 'square', vol = 0.06, delay = 0): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  snap(): void {
    this.tone(170, 0.06, 'triangle', 0.11);
    this.tone(340, 0.05, 'square', 0.05, 0.04);
  }
  guide(): void {
    this.tone(440, 0.05, 'square', 0.06);
    this.tone(660, 0.06, 'square', 0.06, 0.05);
    this.tone(880, 0.08, 'triangle', 0.07, 0.1);
  }
  plug(): void {
    this.tone(560, 0.04, 'square', 0.06);
    this.tone(860, 0.05, 'square', 0.05, 0.035);
  }
  unplug(): void {
    this.tone(420, 0.05, 'sawtooth', 0.05);
    this.tone(210, 0.06, 'sawtooth', 0.04, 0.03);
  }
  unscrew(): void {
    this.tone(270, 0.04, 'sawtooth', 0.04);
    this.tone(190, 0.05, 'triangle', 0.05, 0.05);
  }
  locked(): void {
    this.tone(140, 0.09, 'square', 0.07);
    this.tone(110, 0.1, 'square', 0.07, 0.08);
  }
  tab(): void {
    this.tone(320, 0.04, 'triangle', 0.05);
  }
  reboot(): void {
    this.tone(220, 0.08, 'sawtooth', 0.06);
    this.tone(330, 0.07, 'square', 0.05, 0.12);
    this.tone(580, 0.09, 'square', 0.06, 0.24);
  }
  error(): void {
    this.tone(165, 0.14, 'sawtooth', 0.08);
    this.tone(125, 0.18, 'sawtooth', 0.08, 0.12);
  }
  boot(idx: number): void {
    this.tone(320 + idx * 80, 0.07, 'square', 0.05);
  }
  boltPing(idx: number): void {
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    this.tone(notes[idx] ?? 880, 0.13, 'square', 0.07);
  }
  boltMiss(): void {
    this.tone(185, 0.1, 'triangle', 0.05);
  }
  fanfare(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.14, 'square', 0.06, i * 0.09));
  }
}

export const audioService = new ChiptuneAudioService();
