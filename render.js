/* ==========================================================================
   RELAIS 09 — Custom Procedural Visuals (Cassette-Futurism CRT & Blueprints)
   Zero generic assets: crisp Retina Canvas & Technical Vector SVG.
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Render = (function () {
  const D = R09.Data;
  let radarSweep = 0;
  let lastRadarPositions = []; // For touch hit-testing

  function setupHiDPI(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height };
  }

  // ========================================================================
  // 1. PERMANENT ORBITAL HORIZON STRIP (Top CRT)
  // ========================================================================
  function drawOrbitStrip(canvas, state, orbitInfo) {
    const view = setupHiDPI(canvas);
    if (!view) return;
    const { ctx, w, h } = view;

    // Background CRT dark phosphor
    ctx.fillStyle = "#090c08";
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical graduation grid
    ctx.strokeStyle = "rgba(111, 207, 127, 0.08)";
    ctx.lineWidth = 1;
    const cols = 16;
    for (let i = 1; i < cols; i++) {
      const x = (w / cols) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Eclipse shadow zone on the right side (62.5% to 100%)
    const dayW = w * D.SUNLIT_RATIO;
    const nightGrad = ctx.createLinearGradient(dayW - 14, 0, dayW + 18, 0);
    nightGrad.addColorStop(0, "rgba(232, 163, 61, 0.08)");
    nightGrad.addColorStop(0.5, "rgba(15, 22, 26, 0.55)");
    nightGrad.addColorStop(1, "rgba(8, 12, 16, 0.82)");
    ctx.fillStyle = nightGrad;
    ctx.fillRect(dayW - 14, 0, w - dayW + 14, h);

    // Terminator dashed line
    ctx.save();
    ctx.strokeStyle = "rgba(232, 163, 61, 0.45)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(dayW, 0);
    ctx.lineTo(dayW, h);
    ctx.stroke();
    ctx.restore();

    // Small label on terminator
    ctx.font = "9px ui-monospace, monospace";
    ctx.fillStyle = "rgba(232, 163, 61, 0.55)";
    ctx.fillText("ÉCLIPSE", dayW + 5, h - 6);

    // Curved planetary horizon at bottom
    const horizonY = h + 130;
    const planetR = 148;
    ctx.save();
    ctx.beginPath();
    ctx.arc(w * 0.5, horizonY, planetR, Math.PI * 1.15, Math.PI * 1.85);
    ctx.strokeStyle = orbitInfo.isDay ? "rgba(232, 163, 61, 0.42)" : "rgba(117, 180, 207, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Orbital sine trajectory curve
    const altNorm = Math.max(0, Math.min(1, (state.altitude - 280) / 145));
    const baseY = 38 - altNorm * 14;
    ctx.save();
    ctx.strokeStyle = state.act >= 4 ? "rgba(217, 74, 56, 0.45)" : "rgba(111, 207, 127, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const t = x / w;
      const y = baseY + Math.sin(t * Math.PI * 2) * 7;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // Relais 09 position marker along the strip
    const sx = orbitInfo.frac * w;
    const sy = baseY + Math.sin(orbitInfo.frac * Math.PI * 2) * 7;

    // Glow halo
    const col = orbitInfo.isDay ? "#E8A33D" : "#75B4CF";
    ctx.save();
    ctx.fillStyle = orbitInfo.isDay ? "rgba(232, 163, 61, 0.2)" : "rgba(117, 180, 207, 0.2)";
    ctx.beginPath();
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.fill();

    // Mini station silhouette (solar wings + core)
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy);
    ctx.lineTo(sx + 9, sy);
    ctx.moveTo(sx, sy - 4);
    ctx.lineTo(sx, sy + 4);
    ctx.stroke();

    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ========================================================================
  // 2. ANALOG NEEDLE GAUGES (SVG)
  // ========================================================================
  function polarPoint(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arcPath(cx, cy, r, startDeg, endDeg) {
    const p1 = polarPoint(cx, cy, r, startDeg);
    const p2 = polarPoint(cx, cy, r, endDeg);
    const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  function buildAnalogGauge(svgEl, opts) {
    const { min, max, value, zones, readout, accent } = opts;
    const cx = 70, cy = 74, r = 52;
    const startDeg = 195;
    const endDeg = 345;
    const clamped = Math.max(min, Math.min(max, value));
    const ratio = (clamped - min) / (max - min || 1);
    const needleDeg = startDeg + ratio * (endDeg - startDeg);

    let html = "";
    // Outer dial face arc
    html += `<path d="${arcPath(cx, cy, r, startDeg, endDeg)}" fill="none" stroke="#282c24" stroke-width="7" stroke-linecap="butt"/>`;

    // Colored arc zones
    zones.forEach((z) => {
      const z1 = startDeg + ((z.from - min) / (max - min)) * (endDeg - startDeg);
      const z2 = startDeg + ((z.to - min) / (max - min)) * (endDeg - startDeg);
      html += `<path d="${arcPath(cx, cy, r, z1, z2)}" fill="none" stroke="${z.color}" stroke-width="5" opacity="0.82"/>`;
    });

    // Graduation ticks
    const tickCount = 10;
    for (let i = 0; i <= tickCount; i++) {
      const deg = startDeg + (i / tickCount) * (endDeg - startDeg);
      const major = i % 2 === 0;
      const pOut = polarPoint(cx, cy, r - 4, deg);
      const pIn = polarPoint(cx, cy, r - (major ? 12 : 8), deg);
      html += `<line x1="${pOut.x.toFixed(1)}" y1="${pOut.y.toFixed(1)}" x2="${pIn.x.toFixed(1)}" y2="${pIn.y.toFixed(1)}" stroke="${major ? '#8d887a' : '#4a4d44'}" stroke-width="${major ? 1.4 : 1}"/>`;
    }

    // Needle
    const tip = polarPoint(cx, cy, r - 11, needleDeg);
    html += `<line x1="${cx}" y1="${cy}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>`;
    // Pivot cap
    html += `<circle cx="${cx}" cy="${cy}" r="5.5" fill="#2b2e28" stroke="#6c695e" stroke-width="1.2"/>`;
    html += `<circle cx="${cx}" cy="${cy}" r="2" fill="${accent}"/>`;

    // Digital readout box
    html += `<rect x="34" y="47" width="72" height="17" rx="3" fill="#090c08" stroke="#262a23" stroke-width="1"/>`;
    html += `<text x="70" y="59" text-anchor="middle" fill="${accent}" font-family="ui-monospace, monospace" font-size="11" font-weight="700">${readout}</text>`;

    svgEl.innerHTML = html;
  }

  function renderGauges(svgEnergy, svgTemp, state, cap) {
    const ePct = state.res.energy / (cap || 1);
    const eAccent = ePct < 0.15 ? "#D94A38" : ePct > 0.8 ? "#6FCF7F" : "#E8A33D";
    buildAnalogGauge(svgEnergy, {
      min: 0,
      max: cap,
      value: state.res.energy,
      readout: `${state.res.energy.toFixed(0)}/${cap}`,
      accent: eAccent,
      zones: [
        { from: 0, to: cap * 0.18, color: "#D94A38" },
        { from: cap * 0.18, to: cap * 0.72, color: "#E8A33D" },
        { from: cap * 0.72, to: cap, color: "#6FCF7F" }
      ]
    });

    const t = state.temp;
    const tAccent = t < -20 ? "#75B4CF" : t > 70 ? "#D94A38" : (t >= 10 && t <= 55) ? "#6FCF7F" : "#E8A33D";
    buildAnalogGauge(svgTemp, {
      min: -70,
      max: 95,
      value: t,
      readout: `${t >= 0 ? "+" : ""}${t.toFixed(0)}°C`,
      accent: tAccent,
      zones: [
        { from: -70, to: -20, color: "#75B4CF" },
        { from: -20, to: 10, color: "#8c6020" },
        { from: 10, to: 55, color: "#6FCF7F" },
        { from: 55, to: 75, color: "#E8A33D" },
        { from: 75, to: 95, color: "#D94A38" }
      ]
    });
  }

  // ========================================================================
  // 3. INTERACTIVE STATION SCHEMATIC BLUEPRINT (SVG)
  // ========================================================================
  function renderStationSVG(svgEl, state) {
    const c = state.compartments;
    const colOn = "#6FCF7F";
    const colAmber = "#E8A33D";
    const colCold = "#3c5059";
    const fillOn = "rgba(111, 207, 127, 0.14)";
    const fillAmber = "rgba(232, 163, 61, 0.14)";
    const fillOff = "rgba(42, 54, 60, 0.16)";

    const st = (id, activeCol = colOn, activeFill = fillOn) =>
      c[id]
        ? `stroke="${activeCol}" fill="${activeFill}" stroke-dasharray="none"`
        : `stroke="${colCold}" fill="${fillOff}" stroke-dasharray="3 2"`;

    const busCol = c.core ? colAmber : "#3f463c";

    svgEl.innerHTML = `
      <!-- Subtle Blueprint Grid -->
      <defs>
        <pattern id="bpGrid" width="18" height="18" patternUnits="userSpaceOnUse">
          <path d="M 18 0 L 0 0 0 18" fill="none" stroke="rgba(111,207,127,0.06)" stroke-width="0.7"/>
        </pattern>
      </defs>
      <rect width="380" height="175" fill="url(#bpGrid)"/>

      <!-- Central Spine Truss -->
      <line x1="28" y1="88" x2="352" y2="88" stroke="${busCol}" stroke-width="2.2"/>
      <line x1="65" y1="82" x2="315" y2="82" stroke="${busCol}" stroke-width="0.8" opacity="0.5"/>
      <line x1="65" y1="94" x2="315" y2="94" stroke="${busCol}" stroke-width="0.8" opacity="0.5"/>

      <!-- SEC-01: SOLAR ARRAYS (Top & Bottom Left Wings) -->
      <g>
        <rect x="44" y="16" width="54" height="50" rx="2" ${st("solar", colAmber, fillAmber)} stroke-width="1.4"/>
        <line x1="62" y1="16" x2="62" y2="66" stroke="${c.solar ? colAmber : colCold}" stroke-width="0.8" opacity="0.6"/>
        <line x1="80" y1="16" x2="80" y2="66" stroke="${c.solar ? colAmber : colCold}" stroke-width="0.8" opacity="0.6"/>
        <line x1="44" y1="41" x2="98" y2="41" stroke="${c.solar ? colAmber : colCold}" stroke-width="0.8" opacity="0.6"/>
        <rect x="44" y="110" width="54" height="48" rx="2" ${st("solar", colAmber, fillAmber)} stroke-width="1.4"/>
        <line x1="62" y1="110" x2="62" y2="158" stroke="${c.solar ? colAmber : colCold}" stroke-width="0.8" opacity="0.6"/>
        <line x1="80" y1="110" x2="80" y2="158" stroke="${c.solar ? colAmber : colCold}" stroke-width="0.8" opacity="0.6"/>
        <line x1="71" y1="66" x2="71" y2="110" stroke="${c.solar ? colAmber : colCold}" stroke-width="2"/>
        <text x="71" y="12" text-anchor="middle" fill="${c.solar ? colAmber : '#6e756c'}" font-family="ui-monospace, monospace" font-size="8.5">SOLAIRE</text>
      </g>

      <!-- SEC-02: THERMAL LOOP -->
      <g>
        <rect x="112" y="64" width="38" height="48" rx="4" ${st("thermal")} stroke-width="1.5"/>
        <path d="M 119 76 H 143 M 119 88 H 143 M 119 100 H 143" stroke="${c.thermal ? colOn : colCold}" stroke-width="1.3"/>
        <text x="131" y="125" text-anchor="middle" fill="${c.thermal ? colOn : '#6e756c'}" font-family="ui-monospace, monospace" font-size="8">THERM</text>
      </g>

      <!-- SEC-03: AUXILIARY CORE (Center Octagon/Cylinder) -->
      <g>
        <polygon points="165,58 205,58 216,71 216,105 205,118 165,118 154,105 154,71" ${st("core", colAmber, fillAmber)} stroke-width="1.8"/>
        <circle cx="185" cy="88" r="14" fill="none" stroke="${c.core ? colAmber : colCold}" stroke-width="1.4"/>
        <circle cx="185" cy="88" r="5" fill="${c.core ? colAmber : colCold}"/>
        <text x="185" y="49" text-anchor="middle" fill="${c.core ? colAmber : '#6e756c'}" font-family="ui-monospace, monospace" font-size="8.5">CŒUR-09</text>
      </g>

      <!-- SEC-05: 4x4 MODULAR BAY -->
      <g>
        <rect x="226" y="54" width="58" height="68" rx="3" ${st("bay")} stroke-width="1.5"/>
        <line x1="245" y1="54" x2="245" y2="122" stroke="${c.bay ? colOn : colCold}" stroke-width="0.7" opacity="0.5"/>
        <line x1="264" y1="54" x2="264" y2="122" stroke="${c.bay ? colOn : colCold}" stroke-width="0.7" opacity="0.5"/>
        <line x1="226" y1="76" x2="284" y2="76" stroke="${c.bay ? colOn : colCold}" stroke-width="0.7" opacity="0.5"/>
        <line x1="226" y1="99" x2="284" y2="99" stroke="${c.bay ? colOn : colCold}" stroke-width="0.7" opacity="0.5"/>
        <text x="255" y="136" text-anchor="middle" fill="${c.bay ? colOn : '#6e756c'}" font-family="ui-monospace, monospace" font-size="8.5">BAIE 4×4</text>
      </g>

      <!-- SEC-04: RADAR DOME & DRONE HANGAR (Top Right) -->
      <g>
        <path d="M 294 64 Q 320 26 346 64 Z" ${st("radar", colAmber, fillAmber)} stroke-width="1.5"/>
        <line x1="320" y1="45" x2="320" y2="24" stroke="${c.radar ? colAmber : colCold}" stroke-width="1.5"/>
        <circle cx="320" cy="22" r="2.6" fill="${c.radar ? colAmber : colCold}"/>
        <rect x="296" y="68" width="48" height="40" rx="3" ${st("radar", colAmber, fillAmber)} stroke-width="1.4"/>
        <text x="320" y="91" text-anchor="middle" fill="${c.radar ? colAmber : '#6e756c'}" font-family="ui-monospace, monospace" font-size="8">RADAR</text>
      </g>

      <!-- SEC-06: ARCHIVE MEMORY MAST (Bottom Right) -->
      <g>
        <rect x="296" y="116" width="48" height="30" rx="3" ${st("archive")} stroke-width="1.4"/>
        <line x1="304" y1="126" x2="336" y2="126" stroke="${c.archive ? colOn : colCold}" stroke-width="1.3"/>
        <line x1="304" y1="135" x2="328" y2="135" stroke="${c.archive ? colOn : colCold}" stroke-width="1.3"/>
        <text x="320" y="159" text-anchor="middle" fill="${c.archive ? colOn : '#6e756c'}" font-family="ui-monospace, monospace" font-size="8">ARCHIVES</text>
      </g>

      <!-- Station Code Stamp -->
      <text x="10" y="166" fill="#52574e" font-family="ui-monospace, monospace" font-size="8">PLAN TECHNIQUE // R-09-REV4</text>
    `;
  }

  // ========================================================================
  // 4. HD POLAR CRT RADAR (Act II - IV)
  // ========================================================================
  function drawRadar(canvas, state, selectedTargetId, dt) {
    const view = setupHiDPI(canvas);
    if (!view) return;
    const { ctx, w, h } = view;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.min(w, h) * 0.44;
    const maxRing = R09.Engine.getUnlockedRing();

    radarSweep = (radarSweep + dt * 0.65) % (Math.PI * 2);

    // CRT Background
    ctx.fillStyle = "#080b08";
    ctx.fillRect(0, 0, w, h);

    // Subtle green transfer window wedge (top: -PI/2 +- 0.78 rad)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, Math.PI * 1.5 - 0.78, Math.PI * 1.5 + 0.78);
    ctx.closePath();
    ctx.fillStyle = "rgba(111, 207, 127, 0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(111, 207, 127, 0.28)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Label for Transfer Window
    ctx.font = "9px ui-monospace, monospace";
    ctx.fillStyle = "rgba(111, 207, 127, 0.65)";
    ctx.textAlign = "center";
    ctx.fillText("FENÊTRE -30% VOL", cx, cy - maxR + 12);

    // Crosshairs
    ctx.strokeStyle = "rgba(111, 207, 127, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - maxR, cy); ctx.lineTo(cx + maxR, cy);
    ctx.moveTo(cx, cy - maxR); ctx.lineTo(cx, cy + maxR);
    ctx.stroke();

    // 3 Concentric Orbital Rings
    const ringRadii = [maxR * 0.38, maxR * 0.68, maxR * 0.96];
    ringRadii.forEach((rr, idx) => {
      const unlocked = (idx + 1) <= maxRing;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = unlocked ? "rgba(232, 163, 61, 0.30)" : "rgba(95, 100, 90, 0.16)";
      ctx.setLineDash(unlocked ? [] : [4, 5]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    });

    // Rotating Phosphor Sweep Wedge
    ctx.save();
    const sweepSpan = 0.55;
    for (let s = 0; s < 6; s++) {
      const a1 = radarSweep - (s + 1) * (sweepSpan / 6);
      const a2 = radarSweep - s * (sweepSpan / 6);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR, a1, a2);
      ctx.closePath();
      ctx.fillStyle = `rgba(111, 207, 127, ${0.12 * (1 - s / 6)})`;
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(111, 207, 127, 0.55)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(radarSweep) * maxR, cy + Math.sin(radarSweep) * maxR);
    ctx.stroke();
    ctx.restore();

    // Magnetic storm static noise overlay if active
    if (state.crisis && state.crisis.id === "mag_storm" && state.crisis.phase === "active") {
      ctx.fillStyle = "rgba(232, 163, 61, 0.12)";
      for (let n = 0; n < 35; n++) {
        ctx.fillRect(Math.random() * w, Math.random() * h, 8 + Math.random() * 18, 1);
      }
    }

    // Center station Relais 09 icon
    ctx.fillStyle = "#E8A33D";
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#E8A33D";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.stroke();

    // Visible Orbital Targets
    const targets = R09.Engine.getVisibleTargets();
    lastRadarPositions = [];

    targets.forEach((t) => {
      const ts = state.targetsState[t.id];
      const rr = ringRadii[t.ring - 1];
      const tx = cx + Math.cos(ts.angle) * rr;
      const ty = cy + Math.sin(ts.angle) * rr;
      lastRadarPositions.push({ id: t.id, x: tx, y: ty });

      // Beacon telemetry stream line
      if (ts.beacon) {
        ctx.save();
        ctx.strokeStyle = "rgba(111, 207, 127, 0.32)";
        ctx.setLineDash([2, 5]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
      }

      const isSel = t.id === selectedTargetId;
      const col = t.type === "anomaly"
        ? "#D94A38"
        : ts.beacon
          ? "#6FCF7F"
          : t.type === "ore"
            ? "#CFC9B8"
            : "#E8A33D";

      // Selection reticle
      if (isSel) {
        ctx.strokeStyle = "#E8A33D";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, 13, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Target vector symbol
      ctx.save();
      ctx.fillStyle = col;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      if (t.type === "ore") {
        // Hexagon
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const px = tx + Math.cos(a) * 5.5;
          const py = ty + Math.sin(a) * 5.5;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else if (t.type === "anomaly") {
        const pulse = 6 + Math.sin(state.simTime * 4) * 2.5;
        ctx.beginPath();
        ctx.arc(tx, ty, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(tx, ty, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Diamond wreck
        ctx.beginPath();
        ctx.moveTo(tx, ty - 6);
        ctx.lineTo(tx + 6, ty);
        ctx.lineTo(tx, ty + 6);
        ctx.lineTo(tx - 6, ty);
        ctx.closePath();
        ctx.fill();
      }

      // Short code label
      ctx.font = "9px ui-monospace, monospace";
      ctx.fillStyle = isSel ? "#fff6e0" : "rgba(207, 201, 184, 0.85)";
      ctx.textAlign = "center";
      ctx.fillText(t.name.split(" ").slice(-1)[0], tx, ty + 16);
      ctx.restore();
    });

    // Active Drones on curved intercept paths
    state.drones.missions.forEach((m) => {
      const target = D.TARGETS.find((t) => t.id === m.targetId);
      const ts = state.targetsState[m.targetId];
      if (!target || !ts) return;
      const rr = ringRadii[target.ring - 1];
      const tx = cx + Math.cos(ts.angle) * rr;
      const ty = cy + Math.sin(ts.angle) * rr;

      // Control point for gentle transfer curve
      const midX = (cx + tx) * 0.5 - (ty - cy) * 0.22;
      const midY = (cy + ty) * 0.5 + (tx - cx) * 0.22;

      ctx.save();
      ctx.strokeStyle = "rgba(232, 163, 61, 0.45)";
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(midX, midY, tx, ty);
      ctx.stroke();

      // Drone position along curve (0->0.5 outbound, 0.5->1 inbound)
      const prog = Math.min(1, m.elapsed / (m.totalTime || 1));
      const u = prog <= 0.5 ? prog * 2 : (1 - prog) * 2;
      const inv = 1 - u;
      const dx = inv * inv * cx + 2 * inv * u * midX + u * u * tx;
      const dy = inv * inv * cy + 2 * inv * u * midY + u * u * ty;

      ctx.fillStyle = "#6FCF7F";
      ctx.beginPath();
      ctx.arc(dx, dy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "8.5px ui-monospace, monospace";
      ctx.fillStyle = "#6FCF7F";
      ctx.fillText(`D0${m.droneNum}`, dx + 10, dy - 4);
      ctx.restore();
    });

    // Incoming Micrometeorites during active crisis
    if (state.crisis && state.crisis.id === "micrometeors" && state.crisis.phase === "active") {
      const count = state.crisis.meteorsLeft;
      for (let i = 0; i < count; i++) {
        const ang = (i * 2.1) + 0.4;
        const dist = maxR * (0.25 + 0.7 * (state.crisis.timer / 50));
        const mx = cx + Math.cos(ang) * dist;
        const my = cy + Math.sin(ang) * dist;
        ctx.save();
        ctx.strokeStyle = "#D94A38";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(ang) * 16, my + Math.sin(ang) * 16);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function hitTestRadar(x, y) {
    let best = null;
    let bestD = 30;
    lastRadarPositions.forEach((p) => {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p.id;
      }
    });
    return best;
  }

  // ========================================================================
  // 5. TECHNICAL VECTOR ICONS FOR 4x4 BAY MODULES (Zero Emojis)
  // ========================================================================
  function getBayModuleSVG(modId) {
    const icons = {
      panneau: `<svg viewBox="0 0 28 28" class="bay-mod-icon"><rect x="3" y="6" width="22" height="16" rx="1.5" fill="none" stroke="#E8A33D" stroke-width="1.6"/><line x1="10" y1="6" x2="10" y2="22" stroke="#E8A33D" stroke-width="1.2"/><line x1="18" y1="6" x2="18" y2="22" stroke="#E8A33D" stroke-width="1.2"/><line x1="3" y1="14" x2="25" y2="14" stroke="#E8A33D" stroke-width="1.2"/></svg>`,
      batterie: `<svg viewBox="0 0 28 28" class="bay-mod-icon"><rect x="6" y="7" width="16" height="16" rx="2" fill="none" stroke="#6FCF7F" stroke-width="1.6"/><rect x="11" y="4" width="6" height="3" fill="#6FCF7F"/><rect x="9" y="16" width="10" height="4" fill="#6FCF7F" opacity="0.8"/><rect x="9" y="10" width="10" height="4" fill="#6FCF7F" opacity="0.45"/></svg>`,
      fonderie: `<svg viewBox="0 0 28 28" class="bay-mod-icon"><path d="M5 9h18l-3 13H8L5 9z" fill="none" stroke="#E8A33D" stroke-width="1.6"/><line x1="9" y1="5" x2="19" y2="5" stroke="#D94A38" stroke-width="1.6"/><circle cx="14" cy="15" r="2.5" fill="#E8A33D"/></svg>`,
      fablab: `<svg viewBox="0 0 28 28" class="bay-mod-icon"><rect x="7" y="7" width="14" height="14" rx="1.5" fill="none" stroke="#CFC9B8" stroke-width="1.6"/><rect x="11" y="11" width="6" height="6" fill="#E8A33D"/><path d="M11 3v4M17 3v4M11 21v4M17 21v4M3 11h4M3 17h4M21 11h4M21 17h4" stroke="#CFC9B8" stroke-width="1.3"/></svg>`,
      reacteur: `<svg viewBox="0 0 28 28" class="bay-mod-icon"><circle cx="14" cy="14" r="9.5" fill="none" stroke="#D94A38" stroke-width="1.6" stroke-dasharray="5 2.5"/><circle cx="14" cy="14" r="4.5" fill="#E8A33D"/><circle cx="14" cy="14" r="2" fill="#141513"/></svg>`,
      radiateur: `<svg viewBox="0 0 28 28" class="bay-mod-icon"><path d="M6 5v18M11 5v18M17 5v18M22 5v18" stroke="#75B4CF" stroke-width="1.8" stroke-linecap="round"/><line x1="4" y1="14" x2="24" y2="14" stroke="#75B4CF" stroke-width="1.2" opacity="0.65"/></svg>`,
      calculateur: `<svg viewBox="0 0 28 28" class="bay-mod-icon"><polygon points="14,4 23,9 23,19 14,24 5,19 5,9" fill="none" stroke="#6FCF7F" stroke-width="1.6"/><circle cx="14" cy="14" r="3" fill="#6FCF7F"/><line x1="14" y1="4" x2="14" y2="11" stroke="#6FCF7F" stroke-width="1.2"/><line x1="14" y1="17" x2="14" y2="24" stroke="#6FCF7F" stroke-width="1.2"/></svg>`,
      bouclier: `<svg viewBox="0 0 28 28" class="bay-mod-icon"><path d="M14 4l9 4v6c0 5.5-3.8 8.8-9 10-5.2-1.2-9-4.5-9-10V8l9-4z" fill="none" stroke="#75B4CF" stroke-width="1.7"/><path d="M14 9v10M10 14h8" stroke="#E8A33D" stroke-width="1.4"/></svg>`
    };
    return icons[modId] || "";
  }

  return {
    drawOrbitStrip,
    renderGauges,
    renderStationSVG,
    drawRadar,
    hitTestRadar,
    getBayModuleSVG
  };
})();
