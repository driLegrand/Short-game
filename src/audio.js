// Synthétiseur audio procédural léger (Web Audio API, zéro fichier externe)
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  playTone(freq, freqEnd, duration, type = 'sine', gainVal = 0.12) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  place() { this.playTone(340, 520, 0.07, 'triangle', 0.1); }
  remove() { this.playTone(260, 140, 0.08, 'triangle', 0.09); }
  rotate() { this.playTone(460, 560, 0.045, 'sine', 0.06); }
  cannon() {
    this.playTone(220, 680, 0.09, 'sawtooth', 0.14);
    this.playTone(120, 55, 0.14, 'square', 0.12);
  }
  trampoline() { this.playTone(180, 460, 0.18, 'sine', 0.14); }
  switchClick() { this.playTone(620, 420, 0.05, 'triangle', 0.08); }
  splash() {
    this.playTone(320, 720, 0.1, 'triangle', 0.12);
    setTimeout(() => this.playTone(480, 880, 0.1, 'sine', 0.09), 35);
  }
  transfer() { this.playTone(280, 380, 0.07, 'sine', 0.07); }
  zipline() { this.playTone(540, 340, 0.25, 'sine', 0.06); }
  bridgeLatch() {
    this.playTone(440, 210, 0.055, 'triangle', 0.13);
    setTimeout(() => this.playTone(760, 520, 0.05, 'square', 0.08), 32);
    setTimeout(() => this.playTone(620, 380, 0.06, 'triangle', 0.09), 70);
  }
  bounce() { this.playTone(200, 120, 0.06, 'sine', 0.06); }
  collide() { this.playTone(900, 500, 0.04, 'triangle', 0.07); }
  finish() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 1.01, 0.18, 'sine', 0.1), i * 65);
    });
  }
}

export const sound = new SoundEngine();
