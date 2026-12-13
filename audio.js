/* ==========================================================================
   STRATE ZÉRO — Procedural Mechanical, Steam & Drill Web Audio Synthesizer
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.Audio = (function () {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function click(pitch = 1.0) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(410 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(110 * pitch, t + 0.032);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.042);
  }

  function valve(up) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(up ? 220 : 190, t);
    o.frequency.exponentialRampToValueAtTime(up ? 390 : 105, t + 0.055);
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 950;
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    o.connect(f); f.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.07);
  }

  // Heavy rock-drilling rumble + metallic bite
  function drill() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const dur = 0.55;
    // Low sawtooth mechanical rumble
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(58, t);
    o.frequency.linearRampToValueAtTime(84, t + 0.2);
    o.frequency.linearRampToValueAtTime(48, t + dur);
    f.type = "lowpass"; f.frequency.value = 340;
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f); f.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);

    // Filtered white-noise steam/grit burst
    const bufSize = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    const noise = c.createBufferSource();
    noise.buffer = buf;
    const nf = c.createBiquadFilter(); nf.type = "bandpass"; nf.frequency.value = 720; nf.Q.value = 1.2;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.065, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(nf); nf.connect(ng); ng.connect(c.destination);
    noise.start(t);
  }

  function hiss() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const dur = 0.28;
    const bufSize = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 2100;
    const g = c.createGain();
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t);
  }

  function thud() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(34, t + 0.22);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.26);
  }

  function chime() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    [329.63, 440.0, 523.25].forEach((freq, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, t + i * 0.08);
      g.gain.setValueAtTime(0.001, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.06, t + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.08 + 0.36);
      o.connect(g); g.connect(c.destination);
      o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.4);
    });
  }

  return {
    isEnabled: () => enabled,
    toggle() { enabled = !enabled; if (enabled) click(); return enabled; },
    click, valve, drill, hiss, thud, chime
  };
})();
