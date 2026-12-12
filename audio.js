/* ==========================================================================
   RELAIS 09 v2 — Tactile Mechanical & Ambient Web Audio Synthesizer
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Audio = (function () {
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
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(440 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(105 * pitch, t + 0.032);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.042);
  }

  function breaker(on) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(on ? 190 : 155, t);
    o.frequency.exponentialRampToValueAtTime(on ? 310 : 75, t + 0.045);
    f.type = "lowpass"; f.frequency.value = 850;
    g.gain.setValueAtTime(0.065, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    o.connect(f); f.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.06);
  }

  function dynamo() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(86, t);
    o.frequency.exponentialRampToValueAtTime(162, t + 0.12);
    f.type = "lowpass"; f.frequency.value = 480;
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(f); f.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.15);
  }

  function laser() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(980, t);
    o.frequency.exponentialRampToValueAtTime(210, t + 0.18);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.21);
  }

  function ping() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(1140, t);
    o.frequency.exponentialRampToValueAtTime(820, t + 0.24);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.3);
  }

  function chime() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    [392.0, 493.88, 587.33].forEach((freq, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(freq, t + i * 0.08);
      g.gain.setValueAtTime(0.001, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.06, t + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.08 + 0.4);
      o.connect(g); g.connect(c.destination);
      o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.43);
    });
  }

  function alertBeep() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    [0, 0.18].forEach((off) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(510, t + off);
      g.gain.setValueAtTime(0.055, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.12);
      o.connect(g); g.connect(c.destination);
      o.start(t + off); o.stop(t + off + 0.13);
    });
  }

  return {
    isEnabled: () => enabled,
    toggle() { enabled = !enabled; if (enabled) click(); return enabled; },
    click, breaker, dynamo, laser, ping, chime, alertBeep
  };
})();
