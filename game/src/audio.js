// Procedural WebAudio: engine hum, pickups, boosts and spins. No audio files.
export class HarborAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
    this.engineOsc.start();
  }

  setEngine(speedRatio, boosting) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165 + (boosting ? 35 : 0), t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.015 + speedRatio * 0.035, t, 0.1);
  }

  blip(freq, dur = 0.12, type = 'square', vol = 0.06, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  pickup() { this.blip(880, 0.1); setTimeout(() => this.blip(1320, 0.14), 70); }
  boost() { this.blip(240, 0.35, 'sawtooth', 0.07, 920); }
  spin() { this.blip(700, 0.4, 'triangle', 0.08, 140); }
  shield() { this.blip(520, 0.2, 'sine', 0.07, 780); }
  gull() { this.blip(1500, 0.16, 'square', 0.04, 1900); }
  count(final) { this.blip(final ? 1046 : 523, final ? 0.4 : 0.16, 'square', 0.08); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.blip(f, 0.28, 'triangle', 0.08), i * 140)); }
  toggleMute() { this.muted = !this.muted; if (this.engineGain) this.engineGain.gain.value = 0; return this.muted; }
}
