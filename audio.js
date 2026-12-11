/* ==========================================================================
   RELAIS 09 — Procedural Analog Hardware Audio (Web Audio API)
   Discreet mechanical relay clicks, dynamo thumps, radar pings & warm chimes.
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Audio = (function () {
  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function isEnabled() {
    return enabled;
  }

  function setEnabled(val) {
    enabled = !!val;
  }

  function toggle() {
    enabled = !enabled;
    if (enabled) click();
    return enabled;
  }

  // Mechanical rocker switch / button click
  function click(pitch = 1.0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(95 * pitch, now + 0.035);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  // Heavy breaker toggle clack
  function breaker(on) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(on ? 210 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 320 : 80, now + 0.05);

    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;

    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  // Hand-crank dynamo pulse
  function dynamo() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(148, now + 0.11);

    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 460;

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Soft CRT sonar/radar ping
  function ping() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.28);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.32);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  // Warm analog triad chime for restorations, unlocks, puzzle locks
  function chime() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const notes = [392.0, 493.88, 587.33]; // G4 - B4 - D5 warm fifth
    notes.forEach((freq, idx) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);

      gain.gain.setValueAtTime(0.001, now + idx * 0.085);
      gain.gain.linearRampToValueAtTime(0.065, now + idx * 0.085 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.085 + 0.42);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.45);
    });
  }

  // Gentle low-pass amber warning beep
  function alertBeep() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    [0, 0.18].forEach((offset) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now + offset);
      gain.gain.setValueAtTime(0.06, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });
  }

  return {
    isEnabled,
    setEnabled,
    toggle,
    click,
    breaker,
    dynamo,
    ping,
    chime,
    alertBeep
  };
})();
