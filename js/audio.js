/* ==========================================================================
   STRATE ZÉRO v6 — Procedural Mechanical, Steam, Combat & Event Web Audio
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

  // Metallic armor deflection clang
  function shield() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    [520, 785].forEach((freq, idx) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = idx === 0 ? "triangle" : "sine";
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.16);
      g.gain.setValueAtTime(idx === 0 ? 0.065 : 0.04, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + 0.2);
    });
  }

  // Short overheat industrial warning pulse
  function alarm() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    [0, 0.12].forEach((off) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(640, t + off);
      o.frequency.setValueAtTime(480, t + off + 0.05);
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1400;
      g.gain.setValueAtTime(0.045, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.095);
      o.connect(f); f.connect(g); g.connect(c.destination);
      o.start(t + off); o.stop(t + off + 0.1);
    });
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

  function victory() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    [261.63, 329.63, 392.0, 523.25, 659.25].forEach((freq, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, t + i * 0.09);
      g.gain.setValueAtTime(0.001, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.075, t + i * 0.09 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.09 + 0.55);
      o.connect(g); g.connect(c.destination);
      o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.6);
    });
  }

  function defeat() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    [220, 185, 146.8, 110].forEach((freq, i) => {
      const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(freq, t + i * 0.14);
      f.type = "lowpass"; f.frequency.value = 420;
      g.gain.setValueAtTime(0.065, t + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.14 + 0.42);
      o.connect(f); f.connect(g); g.connect(c.destination);
      o.start(t + i * 0.14); o.stop(t + i * 0.14 + 0.45);
    });
  }

  return {
    isEnabled: () => enabled,
    toggle() { enabled = !enabled; if (enabled) click(); return enabled; },
    click, valve, drill, hiss, thud, shield, alarm, chime, victory, defeat
  };
})();
