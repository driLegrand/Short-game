/* ==========================================================================
   RELAIS 09 v2 — Fullscreen Animated 2D Cutaway Station, Orbital Space &
   4x4 Engineering Bay Renderer (Barotrauma / Fallout Shelter inspired)
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Render = (function () {
  const D = R09.Data;

  // Persistent animation state
  let animTime = 0;
  let flywheelAngle = 0;
  let shutterOpenAnim = 0;
  let airlockAnim = 0;
  let radarDishAngle = 0;
  let hitRegions = []; // Rebuilt every frame for pixel-accurate touch hit-testing

  // Procedural deterministic stars
  const STARS = [];
  for (let i = 0; i < 95; i++) {
    const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const s3 = Math.sin(i * 419.2 + 71.9) * 43758.5453;
    const f1 = s1 - Math.floor(s1);
    const f2 = s2 - Math.floor(s2);
    const f3 = s3 - Math.floor(s3);
    STARS.push({
      x: f1, y: f2,
      r: 0.6 + f3 * 1.4,
      tw: 0.8 + (i % 5) * 0.5,
      hue: i % 7 === 0 ? "#f7dfb5" : i % 5 === 0 ? "#bddcf0" : "#e9e6dc"
    });
  }

  // Particle system (sparks, floating numbers, frost, heat embers, laser beams, exterior drones)
  const particles = [];
  const floatTexts = [];
  const lasers = [];
  const extDrones = []; // Visual drones flying out of/into the cutaway airlock

  // Resident little maintenance bot ("BIP-0") patrolling the cutaway corridors
  const bot = {
    x: 0.5, y: 0.5, // Normalized inside station hull
    targetRoom: "core",
    timer: 2.5,
    facing: 1,
    weldTimer: 0
  };

  // Room layout in normalized station hull coordinates (0..1 x 0..1)
  // 3 decks x 2 columns with central ladder shaft (x: 0.46..0.54)
  const ROOM_LAYOUT = {
    solar:   { x: 0.03, y: 0.05, w: 0.43, h: 0.28 },
    radar:   { x: 0.54, y: 0.05, w: 0.43, h: 0.28 },
    thermal: { x: 0.03, y: 0.36, w: 0.43, h: 0.28 },
    core:    { x: 0.54, y: 0.36, w: 0.43, h: 0.28 },
    archive: { x: 0.03, y: 0.67, w: 0.43, h: 0.28 },
    bay:     { x: 0.54, y: 0.67, w: 0.43, h: 0.28 }
  };

  let lastHullRect = { x: 40, y: 140, w: 300, h: 320 };
  let lastBayRects = [];

  // ========================================================================
  // FX SPAWNERS
  // ========================================================================
  function spawnSparks(x, y, color = "#e8a33d", count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 85;
      particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 15,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8,
        r: 1.3 + Math.random() * 1.8,
        color,
        gravity: 60
      });
    }
  }

  function spawnFloat(x, y, text, color = "#e8a33d") {
    floatTexts.push({ x, y, text, color, life: 1.25, maxLife: 1.25 });
  }

  function roomCenter(roomId) {
    const rl = ROOM_LAYOUT[roomId] || ROOM_LAYOUT.core;
    return {
      x: lastHullRect.x + (rl.x + rl.w * 0.5) * lastHullRect.w,
      y: lastHullRect.y + (rl.y + rl.h * 0.5) * lastHullRect.h
    };
  }

  function triggerFX(ev) {
    if (ev.type === "crank") {
      const c = roomCenter("core");
      spawnSparks(c.x, c.y, "#f4bc58", 10);
      spawnFloat(c.x, c.y - 14, `+${ev.amount.toFixed(0)} Wh`, "#e8a33d");
    } else if (ev.type === "restore") {
      const c = roomCenter(ev.roomId);
      spawnSparks(c.x, c.y, "#6fcf7f", 22);
      spawnSparks(c.x, c.y, "#e8a33d", 10);
      bot.targetRoom = ev.roomId;
      bot.weldTimer = 2.0;
    } else if (ev.type === "droneLaunch") {
      airlockAnim = 1.0;
      const rx = lastHullRect.x + lastHullRect.w + 4;
      const ry = lastHullRect.y + 0.19 * lastHullRect.h;
      extDrones.push({ x: rx, y: ry, vx: 65, vy: -22, life: 2.2, returning: false });
      spawnSparks(rx, ry, "#79bfd9", 8);
    } else if (ev.type === "droneDock") {
      airlockAnim = 1.0;
      const rx = lastHullRect.x + lastHullRect.w + 4;
      const ry = lastHullRect.y + 0.19 * lastHullRect.h;
      extDrones.push({ x: rx + 110, y: ry - 38, vx: -62, vy: 21, life: 1.75, returning: true });
      spawnFloat(rx - 30, ry - 12, ev.label || "DRONE OK", "#6fcf7f");
    } else if (ev.type === "laser") {
      const sx = lastHullRect.x + lastHullRect.w * 0.72;
      const sy = lastHullRect.y - 10;
      const tx = ev.x != null ? ev.x : sx + 80;
      const ty = ev.y != null ? ev.y : sy - 50;
      lasers.push({ x1: sx, y1: sy, x2: tx, y2: ty, life: 0.32, maxLife: 0.32 });
      spawnSparks(tx, ty, "#e8a33d", 18);
      spawnSparks(tx, ty, "#e05240", 10);
    } else if (ev.type === "bayBuild" && lastBayRects[ev.cellIdx]) {
      const r = lastBayRects[ev.cellIdx];
      spawnSparks(r.x + r.w * 0.5, r.y + r.h * 0.5, "#6fcf7f", 14);
    }
  }

  // ========================================================================
  // CANVAS SETUP & UTILITIES
  // ========================================================================
  function setupCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const cw = Math.round(rect.width * dpr);
    const ch = Math.round(rect.height * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.life -= dt;
      ft.y -= 24 * dt;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }
    for (let i = lasers.length - 1; i >= 0; i--) {
      lasers[i].life -= dt;
      if (lasers[i].life <= 0) lasers.splice(i, 1);
    }
    for (let i = extDrones.length - 1; i >= 0; i--) {
      const d = extDrones[i];
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (Math.random() < 0.45) {
        particles.push({
          x: d.x - (d.returning ? -4 : 4), y: d.y + 1,
          vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10,
          life: 0.35, maxLife: 0.35, r: 1.5, color: "#79bfd9", gravity: 0
        });
      }
      if (d.life <= 0) extDrones.splice(i, 1);
    }
  }

  function drawParticlesAndFloats(ctx) {
    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    lasers.forEach((l) => {
      const a = Math.max(0, l.life / l.maxLife);
      ctx.save();
      ctx.strokeStyle = `rgba(232, 163, 61, ${a})`;
      ctx.lineWidth = 4 * a;
      ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      ctx.strokeStyle = `rgba(255, 250, 220, ${a})`;
      ctx.lineWidth = 1.6 * a;
      ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      ctx.restore();
    });

    floatTexts.forEach((ft) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = "800 12px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#07090b";
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });
  }

  // ========================================================================
  // SHARED LIVING ORBITAL SPACE BACKGROUND
  // ========================================================================
  function drawSpaceBackdrop(ctx, w, h, state, orbit, showPlanet) {
    // Deep space gradient tinted slightly by orbital daylight vs eclipse
    const sun = orbit.sunFactor;
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, sun > 0.5 ? "#0b1118" : "#05070b");
    bgGrad.addColorStop(0.6, sun > 0.5 ? "#0d1620" : "#070a10");
    bgGrad.addColorStop(1, sun > 0.5 ? "#131c26" : "#080b12");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle Sunlight glow from upper-left during daylight
    if (sun > 0.02) {
      const sg = ctx.createRadialGradient(w * 0.08, h * 0.14, 10, w * 0.15, h * 0.18, w * 0.95);
      sg.addColorStop(0, `rgba(240, 182, 86, ${0.14 * sun})`);
      sg.addColorStop(0.45, `rgba(232, 163, 61, ${0.04 * sun})`);
      sg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
    }

    // Twinkling starfield (brighter during eclipse)
    STARS.forEach((st) => {
      const alpha = (0.35 + 0.55 * (1 - sun * 0.45)) * (0.65 + 0.35 * Math.sin(animTime * st.tw + st.x * 30));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = st.hue;
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Giant curving planetary limb at bottom of viewport
    if (showPlanet) {
      const px = w * 0.5;
      const altDrop = Math.max(0, (420 - state.altitude) * 0.35);
      const py = h * 1.48 - altDrop;
      const pr = w * 1.15;

      // Outer atmosphere halo
      const atm = ctx.createRadialGradient(px, py, pr - 16, px, py, pr + 46);
      atm.addColorStop(0, sun > 0.3 ? `rgba(110, 178, 224, ${0.28 * sun + 0.06})` : "rgba(58, 96, 138, 0.14)");
      atm.addColorStop(0.35, sun > 0.3 ? `rgba(232, 163, 61, ${0.14 * sun})` : "rgba(32, 52, 76, 0.06)");
      atm.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = atm;
      ctx.beginPath();
      ctx.arc(px, py, pr + 46, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();

      // Planet disc with daylight terminator shift
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      const pGrad = ctx.createLinearGradient(px - w * 0.6, py - pr, px + w * 0.6, py - pr + 130);
      if (sun > 0.3) {
        pGrad.addColorStop(0, "#315b7c");
        pGrad.addColorStop(0.5, "#193147");
        pGrad.addColorStop(1, "#0b141e");
      } else {
        pGrad.addColorStop(0, "#152333");
        pGrad.addColorStop(0.6, "#0b131d");
        pGrad.addColorStop(1, "#06090e");
      }
      ctx.fillStyle = pGrad;
      ctx.fill();

      // Crisp sunlit horizon rim line
      ctx.strokeStyle = sun > 0.3
        ? `rgba(170, 218, 248, ${0.55 * sun + 0.15})`
        : "rgba(92, 140, 180, 0.25)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Active Solar Flare radiation wash
    if (state.crisis && state.crisis.id === "solar_flare" && state.crisis.phase === "active") {
      const pulse = 0.14 + 0.08 * Math.sin(animTime * 6);
      const fg = ctx.createLinearGradient(0, 0, w, h * 0.65);
      fg.addColorStop(0, `rgba(244, 152, 48, ${pulse})`);
      fg.addColorStop(0.5, `rgba(224, 82, 64, ${pulse * 0.5})`);
      fg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // ========================================================================
  // VIEW 1: LIVING 2D CUTAWAY STATION (Fallout Shelter / Barotrauma style)
  // ========================================================================
  function drawStationView(ctx, w, h, state, orbit, rates, selectedId, dt) {
    drawSpaceBackdrop(ctx, w, h, state, orbit, true);

    // Subtle zero-g micro-bobbing of the entire station
    const bobY = Math.sin(animTime * 0.85) * 2.5;
    const topSafe = state.crisis ? 168 : 122;
    const botSafe = 122;
    const availH = Math.max(250, h - topSafe - botSafe);

    const hullW = Math.min(w - 34, 385);
    const hullH = Math.min(availH - 72, 345);
    const hullX = (w - hullW) * 0.5;
    const hullY = topSafe + 42 + (availH - 72 - hullH) * 0.45 + bobY;
    lastHullRect = { x: hullX, y: hullY, w: hullW, h: hullH };

    // Smoothly animate solar wings & airlock
    const wantSolar = state.compartments.solar && state.breakers.solarShutters ? 1 : 0;
    shutterOpenAnim += (wantSolar - shutterOpenAnim) * Math.min(1, dt * 4.5);
    airlockAnim = Math.max(0, airlockAnim - dt * 0.7);
    if (state.compartments.radar) radarDishAngle = Math.sin(animTime * 0.75) * 0.65;
    flywheelAngle += R09.Engine.getFlywheelVel() * dt + (state.compartments.core ? dt * 1.4 : 0);

    // 1. EXTERIOR HARDWARE: Twin Solar Wings on Top Mast
    drawExteriorSolarWings(ctx, hullX, hullY, hullW, state, orbit);

    // 2. EXTERIOR HARDWARE: Rotating Radar Dish (Top-Right Roof)
    drawExteriorRadarDish(ctx, hullX + hullW * 0.78, hullY, state);

    // 3. EXTERIOR HARDWARE: Act IV Final Protocol Megastructure (Belly Gantry)
    if (state.act >= 4) {
      drawAct4Megastructure(ctx, hullX + hullW * 0.5, hullY + hullH, hullW, state, selectedId);
    }

    // 4. EXTERIOR EM DEFLECTOR SHIELD BUBBLE (when active)
    if (state.breakers.deflector && rates.bayStats.agg.deflectorCount > 0 && state.res.energy > 1) {
      ctx.save();
      ctx.strokeStyle = `rgba(121, 191, 217, ${0.32 + 0.12 * Math.sin(animTime * 4)})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 6]);
      roundRect(ctx, hullX - 16, hullY - 16, hullW + 32, hullH + 32, 26);
      ctx.stroke();
      ctx.restore();
    }

    // 5. MAIN CUTAWAY ARMORED HULL SHELL
    ctx.save();
    // Outer drop shadow against space
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 24;
    roundRect(ctx, hullX - 7, hullY - 7, hullW + 14, hullH + 14, 15);
    const hullGrad = ctx.createLinearGradient(hullX, hullY - 7, hullX, hullY + hullH + 7);
    hullGrad.addColorStop(0, orbit.sunFactor > 0.35 ? "#4a5359" : "#2b3238");
    hullGrad.addColorStop(0.18, "#293036");
    hullGrad.addColorStop(0.85, "#1b2024");
    hullGrad.addColorStop(1, "#121619");
    ctx.fillStyle = hullGrad;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Hull edge highlight (warm sunlit rim in daylight, cool steel in eclipse)
    ctx.strokeStyle = orbit.sunFactor > 0.35
      ? `rgba(240, 194, 120, ${0.55 * orbit.sunFactor + 0.15})`
      : "rgba(116, 142, 160, 0.35)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner recessed bulkhead cavern
    roundRect(ctx, hullX, hullY, hullW, hullH, 9);
    ctx.fillStyle = "#0e1215";
    ctx.fill();

    // Rivets along outer hull frame
    ctx.fillStyle = "rgba(255, 250, 235, 0.18)";
    for (let rx = hullX + 12; rx < hullX + hullW - 8; rx += 22) {
      ctx.fillRect(rx, hullY - 4.5, 2.2, 2.2);
      ctx.fillRect(rx, hullY + hullH + 2.5, 2.2, 2.2);
    }

    // Steel floor beams between decks
    [0.345, 0.655].forEach((fy) => {
      const y = hullY + hullH * fy;
      ctx.fillStyle = "#22282d";
      ctx.fillRect(hullX + 2, y - 4, hullW - 4, 8);
      ctx.fillStyle = "#363f46";
      ctx.fillRect(hullX + 2, y - 4, hullW - 4, 1.5);
    });

    // Central Vertical Access Ladder Shaft
    const shaftX = hullX + hullW * 0.465;
    const shaftW = hullW * 0.07;
    ctx.fillStyle = "#12171b";
    ctx.fillRect(shaftX, hullY + 8, shaftW, hullH - 16);
    ctx.strokeStyle = "#48545c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(shaftX + 5, hullY + 12); ctx.lineTo(shaftX + 5, hullY + hullH - 12);
    ctx.moveTo(shaftX + shaftW - 5, hullY + 12); ctx.lineTo(shaftX + shaftW - 5, hullY + hullH - 12);
    for (let ly = hullY + 20; ly < hullY + hullH - 14; ly += 13) {
      ctx.moveTo(shaftX + 5, ly); ctx.lineTo(shaftX + shaftW - 5, ly);
    }
    ctx.stroke();

    // 6. POWER & THERMAL CONDUIT CABLES RUNNING ALONG THE SPINE
    drawSpineConduits(ctx, hullX, hullY, hullW, hullH, state, rates);

    // 7. RENDER ALL 6 CUTAWAY ROOMS
    D.COMPARTMENTS.forEach((comp) => {
      const rl = ROOM_LAYOUT[comp.id];
      const rx = hullX + rl.x * hullW;
      const ry = hullY + rl.y * hullH;
      const rw = rl.w * hullW;
      const rh = rl.h * hullH;
      drawCutawayRoom(ctx, comp, rx, ry, rw, rh, state, orbit, rates, selectedId === comp.id);
      hitRegions.push({ kind: "room", id: comp.id, x: rx, y: ry, w: rw, h: rh });
    });

    // 8. RESIDENT MAINTENANCE ROBOT "BIP-0"
    updateAndDrawBot(ctx, hullX, hullY, hullW, hullH, state, dt);

    // 9. EXTERIOR FLYING DRONES (Launching / Docking at Airlock)
    extDrones.forEach((d) => {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.fillStyle = "#e8a33d";
      ctx.beginPath();
      ctx.moveTo(7, 0); ctx.lineTo(-5, -4); ctx.lineTo(-3, 0); ctx.lineTo(-5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#6fcf7f";
      ctx.fillRect(-1, -1.5, 3, 3);
      ctx.restore();
    });

    // 10. TAPPABLE INCOMING MICROMETEORITES (Crisis)
    if (state.crisis && state.crisis.id === "micrometeors" && state.crisis.phase === "active") {
      const count = state.crisis.meteorsLeft;
      for (let i = 0; i < count; i++) {
        const progress = 1 - Math.max(0, state.crisis.timer / 50);
        const mx = (i % 2 === 0 ? 18 + progress * (hullX - 20) : w - 18 - progress * (hullX - 20));
        const my = topSafe + 24 + i * 74 + Math.sin(animTime * 2 + i) * 6;
        // Fiery trail
        ctx.save();
        const dir = i % 2 === 0 ? -1 : 1;
        const trGrad = ctx.createLinearGradient(mx, my, mx + dir * 28, my - 12);
        trGrad.addColorStop(0, "rgba(232, 163, 61, 0.9)");
        trGrad.addColorStop(1, "rgba(224, 82, 64, 0)");
        ctx.strokeStyle = trGrad;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + dir * 28, my - 12); ctx.stroke();

        // Glowing rock + tap target reticle
        ctx.fillStyle = "#b08968";
        ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#e05240";
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(mx, my, 13 + Math.sin(animTime * 7) * 2, 0, Math.PI * 2); ctx.stroke();
        ctx.font = "700 8.5px ui-monospace, monospace";
        ctx.fillStyle = "#f8c6bf";
        ctx.textAlign = "center";
        ctx.fillText("LASER", mx, my + 22);
        ctx.restore();

        hitRegions.push({ kind: "meteor", id: i, x: mx - 22, y: my - 22, w: 44, h: 44, cx: mx, cy: my });
      }
    }

    ctx.restore();
    drawParticlesAndFloats(ctx);
  }

  function drawExteriorSolarWings(ctx, hullX, hullY, hullW, state, orbit) {
    const mastX = hullX + hullW * 0.25;
    const mastTop = hullY - 34;

    // Support mast
    ctx.strokeStyle = "#56636c";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mastX, hullY - 5);
    ctx.lineTo(mastX, mastTop + 8);
    ctx.stroke();

    // Unfolding left & right wing panels
    const maxSpan = hullW * 0.42;
    const span = 18 + shutterOpenAnim * (maxSpan - 18);
    const panelH = 20;
    const py = mastTop;

    [-1, 1].forEach((dir) => {
      const px = dir === -1 ? mastX - span - 4 : mastX + 4;
      ctx.save();
      roundRect(ctx, px, py, span, panelH, 3);
      if (state.compartments.solar && shutterOpenAnim > 0.2) {
        const g = ctx.createLinearGradient(px, py, px, py + panelH);
        g.addColorStop(0, orbit.isDay ? "#264e73" : "#152536");
        g.addColorStop(1, orbit.isDay ? "#18334d" : "#0e1722");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = orbit.isDay ? "#e8a33d" : "#4e6a82";
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Photovoltaic grid lines
        ctx.strokeStyle = orbit.isDay ? "rgba(232,163,61,0.45)" : "rgba(121,191,217,0.22)";
        ctx.lineWidth = 0.8;
        for (let gx = px + 14; gx < px + span - 4; gx += 14) {
          ctx.beginPath(); ctx.moveTo(gx, py + 1); ctx.lineTo(gx, py + panelH - 1); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(px + 2, py + panelH * 0.5); ctx.lineTo(px + span - 2, py + panelH * 0.5); ctx.stroke();

        // Moving sunlight glint
        if (orbit.isDay) {
          const glintX = px + ((animTime * 28) % Math.max(10, span));
          ctx.fillStyle = "rgba(255, 240, 195, 0.22)";
          ctx.fillRect(glintX, py + 1, 8, panelH - 2);
        }
      } else {
        // Folded / Armored shutters closed
        ctx.fillStyle = "#2b3238";
        ctx.fill();
        ctx.strokeStyle = state.compartments.solar ? "#8c6020" : "#3f4a52";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.restore();
    });

    // Hub joint
    ctx.fillStyle = state.compartments.solar ? "#e8a33d" : "#4b555c";
    ctx.beginPath(); ctx.arc(mastX, py + panelH * 0.5, 4.5, 0, Math.PI * 2); ctx.fill();

    hitRegions.push({
      kind: "solarWings", id: "solar",
      x: mastX - maxSpan - 6, y: py - 6, w: maxSpan * 2 + 12, h: panelH + 14
    });
  }

  function drawExteriorRadarDish(ctx, dx, hullY, state) {
    const active = !!state.compartments.radar;
    ctx.save();
    ctx.translate(dx, hullY - 7);
    // Pedestal
    ctx.fillStyle = "#3e4850";
    ctx.fillRect(-4, -12, 8, 12);

    ctx.translate(0, -14);
    ctx.rotate(radarDishAngle);
    // Parabolic dish arc
    ctx.strokeStyle = active ? "#e8a33d" : "#515c63";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -10, 16, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();
    // Feed horn
    ctx.strokeStyle = active ? "#6fcf7f" : "#515c63";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -11); ctx.stroke();
    ctx.fillStyle = active ? "#6fcf7f" : "#515c63";
    ctx.beginPath(); ctx.arc(0, -12, 2.4, 0, Math.PI * 2); ctx.fill();

    // Expanding subtle scan wave when online
    if (active) {
      const p = (animTime * 0.7) % 1;
      ctx.strokeStyle = `rgba(111, 207, 127, ${(1 - p) * 0.55})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, -12, 6 + p * 26, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    }
    ctx.restore();

    hitRegions.push({ kind: "radarDish", id: "radar", x: dx - 26, y: hullY - 44, w: 52, h: 38 });
  }

  function drawAct4Megastructure(ctx, cx, bottomY, hullW, state, selectedId) {
    const bStage = state.protocols.balise || 0;
    const rStage = state.protocols.retour || 0;
    const eStage = state.protocols.echo || 0;
    const maxStage = Math.max(bStage, rStage, eStage);

    ctx.save();
    // Scaffolding gantry under belly
    ctx.strokeStyle = selectedId === "protocol" ? "#e8a33d" : "#4b555d";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(cx - 56, bottomY + 5, 112, 26);

    if (eStage > 0 && eStage >= bStage && eStage >= rStage) {
      // Echo harmonic mirror ring assembling!
      const rad = 10 + eStage * 4;
      ctx.strokeStyle = "#e8a33d";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, bottomY + 19, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(232, 163, 61, 0.35)";
      ctx.beginPath(); ctx.arc(cx, bottomY + 19, rad * 0.5, 0, Math.PI * 2); ctx.fill();
    } else if (rStage > 0 && rStage >= bStage) {
      // Ion engine bell!
      ctx.fillStyle = "#3a454d";
      ctx.beginPath();
      ctx.moveTo(cx - 14, bottomY + 6);
      ctx.lineTo(cx + 14, bottomY + 6);
      ctx.lineTo(cx + 22, bottomY + 26);
      ctx.lineTo(cx - 22, bottomY + 26);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#79bfd9";
      ctx.stroke();
      if (rStage >= 2) {
        const fl = 10 + Math.sin(animTime * 14) * 4;
        ctx.fillStyle = "rgba(121, 191, 217, 0.55)";
        ctx.beginPath();
        ctx.moveTo(cx - 12, bottomY + 26); ctx.lineTo(cx + 12, bottomY + 26); ctx.lineTo(cx, bottomY + 26 + fl);
        ctx.closePath(); ctx.fill();
      }
    } else if (bStage > 0) {
      // Giant hyper-gain dish!
      ctx.strokeStyle = "#e8a33d";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(cx, bottomY + 2, 26, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, bottomY + 6); ctx.lineTo(cx, bottomY + 24); ctx.stroke();
    } else {
      ctx.font = "800 9.5px ui-monospace, monospace";
      ctx.fillStyle = "#e8a33d";
      ctx.textAlign = "center";
      ctx.fillText("CHANTIER FINAL · TOUCHER", cx, bottomY + 21);
    }

    if (maxStage > 0) {
      ctx.font = "800 9px ui-monospace, monospace";
      ctx.fillStyle = "#6fcf7f";
      ctx.textAlign = "center";
      ctx.fillText(`PROTOCOLE ${maxStage}/4`, cx, bottomY + 42);
    }
    ctx.restore();

    hitRegions.push({ kind: "protocolBay", id: "protocol", x: cx - 64, y: bottomY + 2, w: 128, h: 42 });
  }

  function drawSpineConduits(ctx, hx, hy, hw, hh, state, rates) {
    const cx = hx + hw * 0.5;
    const hasPower = state.res.energy > 1 || rates.energyIn > 0.5;

    // Power conduit bus line along spine
    ctx.save();
    ctx.strokeStyle = hasPower ? "rgba(232, 163, 61, 0.42)" : "rgba(68, 78, 86, 0.35)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 3, hy + 18);
    ctx.lineTo(cx - 3, hy + hh - 18);
    ctx.stroke();

    // Animated golden energy pulses travelling along the cable!
    if (hasPower) {
      const pulseY = hy + 18 + ((animTime * 55) % (hh - 36));
      ctx.fillStyle = "#f5be5b";
      ctx.beginPath(); ctx.arc(cx - 3, pulseY, 2.6, 0, Math.PI * 2); ctx.fill();
    }

    // Thermal pipe right alongside it
    const thermalCol = state.breakers.heater ? "#e05240" : state.breakers.cooler ? "#79bfd9" : "rgba(75,88,96,0.35)";
    ctx.strokeStyle = thermalCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 3, hy + 18);
    ctx.lineTo(cx + 3, hy + hh - 18);
    ctx.stroke();

    if (state.breakers.heater || state.breakers.cooler) {
      const py = hy + hh - 18 - ((animTime * 48) % (hh - 36));
      ctx.fillStyle = state.breakers.heater ? "#ff8855" : "#9be0ff";
      ctx.beginPath(); ctx.arc(cx + 3, py, 2.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawCutawayRoom(ctx, comp, x, y, w, h, state, orbit, rates, isSelected) {
    const active = !!state.compartments[comp.id];
    const warmOk = state.temp >= comp.minTemp;
    const canRestore = !active && warmOk && R09.Engine.canAfford(comp.cost);

    ctx.save();
    roundRect(ctx, x, y, w, h, 5);
    ctx.clip();

    // Room wall background with interior tungsten lighting if active, cold dark metal if frozen
    const wallGrad = ctx.createLinearGradient(x, y, x, y + h);
    if (active) {
      wallGrad.addColorStop(0, "#232a2c");
      wallGrad.addColorStop(0.65, "#191f22");
      wallGrad.addColorStop(1, "#121619");
    } else {
      wallGrad.addColorStop(0, "#121a21");
      wallGrad.addColorStop(1, "#0b1015");
    }
    ctx.fillStyle = wallGrad;
    ctx.fillRect(x, y, w, h);

    // Subtle interior wall panel ribbing
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    ctx.lineWidth = 1;
    for (let px = x + 16; px < x + w; px += 20) {
      ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + h); ctx.stroke();
    }

    // Warm overhead tungsten light cone when active!
    if (active) {
      const lg = ctx.createRadialGradient(x + w * 0.5, y + 4, 4, x + w * 0.5, y + h * 0.5, w * 0.72);
      lg.addColorStop(0, "rgba(238, 178, 86, 0.22)");
      lg.addColorStop(0.6, "rgba(232, 163, 61, 0.06)");
      lg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = lg;
      ctx.fillRect(x, y, w, h);
      // Ceiling lamp fixture
      ctx.fillStyle = "#f4cb80";
      ctx.fillRect(x + w * 0.5 - 10, y + 1, 20, 3);
    } else {
      // Dim blinking red emergency lamp
      const blink = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(animTime * 2.6 + comp.order));
      ctx.fillStyle = `rgba(224, 82, 64, ${blink})`;
      ctx.fillRect(x + w * 0.5 - 5, y + 1, 10, 2.5);
    }

    // Floor grating strip
    ctx.fillStyle = "#1d2328";
    ctx.fillRect(x, y + h - 9, w, 9);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    for (let gx = x + 4; gx < x + w - 4; gx += 9) {
      ctx.fillRect(gx, y + h - 7, 5, 2);
    }

    // ---- ROOM-SPECIFIC LIVING MACHINERY ----
    if (comp.id === "solar") {
      // Armored porthole window showing space / daylight shaft
      ctx.fillStyle = orbit.isDay ? "#274763" : "#070b10";
      roundRect(ctx, x + 10, y + 14, 34, 22, 4); ctx.fill();
      ctx.strokeStyle = "#48555e"; ctx.lineWidth = 1.6; ctx.stroke();
      if (orbit.isDay && active) {
        ctx.fillStyle = "rgba(248, 204, 114, 0.14)";
        ctx.beginPath();
        ctx.moveTo(x + 12, y + 36); ctx.lineTo(x + 42, y + 36);
        ctx.lineTo(x + 62, y + h - 9); ctx.lineTo(x + 18, y + h - 9);
        ctx.closePath(); ctx.fill();
      }
      // Power relay bus cabinet
      ctx.fillStyle = "#262e34";
      ctx.fillRect(x + w - 46, y + 20, 36, h - 29);
      ctx.strokeStyle = active ? "#e8a33d" : "#3a454d"; ctx.lineWidth = 1.1;
      ctx.strokeRect(x + w - 46, y + 20, 36, h - 29);
      // Animated charge bars
      for (let b = 0; b < 4; b++) {
        const lit = active && orbit.isDay && state.breakers.solarShutters;
        ctx.fillStyle = lit ? "#e8a33d" : "#2e373d";
        ctx.fillRect(x + w - 41 + b * 7, y + 28, 4.5, 16);
      }
    } else if (comp.id === "radar") {
      // Back wall CRT Radar Console
      ctx.fillStyle = "#08100c";
      ctx.fillRect(x + 10, y + 16, 36, 26);
      ctx.strokeStyle = active ? "#6fcf7f" : "#3b474f"; ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 10, y + 16, 36, 26);
      if (active) {
        ctx.strokeStyle = "rgba(111,207,127,0.45)";
        ctx.beginPath(); ctx.arc(x + 28, y + 29, 9, 0, Math.PI * 2); ctx.stroke();
        const a = animTime * 2.2;
        ctx.beginPath(); ctx.moveTo(x + 28, y + 29); ctx.lineTo(x + 28 + Math.cos(a) * 9, y + 29 + Math.sin(a) * 9); ctx.stroke();
      }
      // Physical docked drones resting on cradles!
      const freeDrones = R09.Engine.getFreeDrones();
      for (let d = 0; d < state.drones.count; d++) {
        const dx = x + 58 + d * 24;
        const dy = y + h - 22;
        // Cradle frame
        ctx.strokeStyle = "#48545c"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(dx - 8, dy + 11); ctx.lineTo(dx + 8, dy + 11); ctx.stroke();
        if (d < freeDrones && active) {
          ctx.fillStyle = "#e8a33d";
          roundRect(ctx, dx - 7, dy - 3, 14, 9, 3); ctx.fill();
          ctx.fillStyle = "#6fcf7f";
          ctx.fillRect(dx + 2, dy, 3, 3);
        }
      }
      // Right-wall Airlock Hatch with hazard chevrons
      const doorGap = airlockAnim * 12;
      ctx.fillStyle = "#323c42";
      ctx.fillRect(x + w - 10, y + 18, 10, (h - 28) * 0.5 - doorGap * 0.5);
      ctx.fillRect(x + w - 10, y + 18 + (h - 28) * 0.5 + doorGap * 0.5, 10, (h - 28) * 0.5 - doorGap * 0.5);
      ctx.fillStyle = "#e8a33d";
      ctx.fillRect(x + w - 12, y + 16, 2, h - 26);
    } else if (comp.id === "thermal") {
      // 3 Glowing Resistive Heating Coils!
      const heating = state.breakers.heater;
      const cooling = state.breakers.cooler && active;
      for (let c = 0; c < 3; c++) {
        const cx = x + 16 + c * 17;
        ctx.fillStyle = heating ? "#e86a2c" : "#2c343a";
        roundRect(ctx, cx, y + 20, 9, h - 34, 4); ctx.fill();
        if (heating) {
          ctx.fillStyle = `rgba(255, 200, 90, ${0.55 + 0.35 * Math.sin(animTime * 6 + c)})`;
          ctx.fillRect(cx + 2.5, y + 23, 4, h - 40);
        }
      }
      // Cryo Radiator Turbine Fan on the right
      const fx = x + w - 30, fy = y + h * 0.52;
      ctx.fillStyle = "#161c20";
      ctx.beginPath(); ctx.arc(fx, fy, 17, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = cooling ? "#79bfd9" : "#445058"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(cooling ? animTime * 8 : active ? animTime * 0.8 : 0);
      ctx.strokeStyle = cooling ? "#9ad8f0" : "#56636b";
      ctx.lineWidth = 2.6;
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(12, 0); ctx.stroke();
      }
      ctx.restore();
    } else if (comp.id === "core") {
      // Auxiliary Core Glowing Containment Cylinder
      const cx = x + 32, cy = y + h * 0.5;
      ctx.fillStyle = "#151b1f";
      roundRect(ctx, cx - 18, y + 16, 36, h - 28, 6); ctx.fill();
      ctx.strokeStyle = active ? "#e8a33d" : "#404c54"; ctx.lineWidth = 1.6; ctx.stroke();
      if (active) {
        const pulse = 0.65 + 0.35 * Math.sin(animTime * 3.2);
        const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18);
        cg.addColorStop(0, `rgba(255, 226, 150, ${pulse})`);
        cg.addColorStop(0.5, `rgba(232, 163, 61, ${0.55 * pulse})`);
        cg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = cg;
        ctx.fillRect(cx - 17, y + 18, 34, h - 32);
      }
      // Physical Spoked Brass Hand-Crank Flywheel!
      const fx = x + w - 34, fy = y + h * 0.52;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(flywheelAngle);
      ctx.strokeStyle = "#e8a33d";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2;
      for (let s = 0; s < 4; s++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(17, 0); ctx.stroke();
      }
      ctx.fillStyle = "#f4cb78";
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(13, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (comp.id === "archive") {
      // Cassette-Futurism Spinning Magnetic Tape Reels!
      [x + 26, x + 64].forEach((rx, idx) => {
        const ry = y + 32;
        ctx.fillStyle = "#171d21";
        ctx.fillRect(rx - 15, y + 15, 30, h - 26);
        ctx.strokeStyle = active ? "#6fcf7f" : "#3a454d"; ctx.lineWidth = 1.1;
        ctx.strokeRect(rx - 15, y + 15, 30, h - 26);

        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(active ? animTime * (1.8 + idx * 0.5) : 0);
        ctx.strokeStyle = active ? "#d6cfc0" : "#4b555c";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke();
        for (let k = 0; k < 3; k++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, 0); ctx.stroke();
        }
        ctx.restore();
      });
      // 12 live tape LEDs reflecting actual log progress
      const ledStartX = x + w - 42;
      D.LOGS.forEach((l, i) => {
        const st = state.logs[l.id];
        const col = Math.floor(i / 4);
        const row = i % 4;
        ctx.fillStyle = st && st.decrypted ? "#6fcf7f"
          : st && st.discovered ? (Math.sin(animTime * 4 + i) > 0 ? "#e8a33d" : "#6b4a16")
          : "#252c31";
        ctx.fillRect(ledStartX + col * 11, y + 20 + row * 12, 6, 6);
      });
    } else if (comp.id === "bay") {
      // Live miniature 4x4 Modular Rack built right into the cutaway room!
      const gridSize = Math.min(w - 26, h - 26);
      const gx = x + (w - gridSize) * 0.5;
      const gy = y + (h - gridSize) * 0.5 - 2;
      const cell = gridSize / 4;
      for (let i = 0; i < 16; i++) {
        const r = Math.floor(i / 4), c = i % 4;
        const cx = gx + c * cell, cy = gy + r * cell;
        const slot = state.bay[i];
        ctx.fillStyle = slot ? (slot.damaged ? "#6b231b" : "#222c2a") : "#12171b";
        ctx.fillRect(cx + 1.5, cy + 1.5, cell - 3, cell - 3);
        ctx.strokeStyle = active ? "#3f4c52" : "#263036";
        ctx.lineWidth = 0.8;
        ctx.strokeRect(cx + 1.5, cy + 1.5, cell - 3, cell - 3);
        if (slot) {
          const colMap = {
            panneau: "#e8a33d", batterie: "#6fcf7f", fonderie: "#e87838",
            fablab: "#dfd9c8", reacteur: "#e05240", radiateur: "#79bfd9",
            calculateur: "#6fcf7f", bouclier: "#79bfd9"
          };
          ctx.fillStyle = colMap[slot.id] || "#e8a33d";
          ctx.fillRect(cx + 4, cy + 4, cell - 8, cell - 8);
        }
      }
    }

    // ---- FROST & ICE OVERLAY FOR FROZEN / OFFLINE ROOMS ----
    if (!active) {
      // Frost intensity fades gently as room temperature approaches minTemp
      const coldness = Math.max(0.18, Math.min(1, (comp.minTemp - state.temp + 18) / 45));
      ctx.fillStyle = `rgba(98, 172, 206, ${0.26 * coldness})`;
      ctx.fillRect(x, y, w, h);

      // Jagged hanging icicles along room ceiling
      ctx.fillStyle = `rgba(182, 228, 248, ${0.65 * coldness})`;
      for (let ix = x + 8; ix < x + w - 8; ix += 14) {
        const ih = (6 + ((ix * 7) % 11)) * coldness;
        ctx.beginPath();
        ctx.moveTo(ix, y); ctx.lineTo(ix + 7, y); ctx.lineTo(ix + 3.5, y + ih);
        ctx.closePath(); ctx.fill();
      }
      // Frosted corner triangles
      ctx.fillStyle = `rgba(195, 235, 252, ${0.35 * coldness})`;
      ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + 26 * coldness, y + h); ctx.lineTo(x, y + h - 22 * coldness); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + w, y + h); ctx.lineTo(x + w - 26 * coldness, y + h); ctx.lineTo(x + w, y + h - 22 * coldness); ctx.closePath(); ctx.fill();
    }

    // ---- COMPACT DIEGETIC ROOM NAMEPLATE ----
    ctx.fillStyle = "rgba(10, 14, 17, 0.78)";
    ctx.fillRect(x + 4, y + h - 20, w - 8, 15);
    ctx.font = "800 9px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = active ? "#e5dfd1" : "#8fb3c4";
    ctx.fillText(comp.name.toUpperCase(), x + 8, y + h - 9.5);

    // Status pill right-aligned inside room
    ctx.textAlign = "right";
    if (active) {
      ctx.fillStyle = "#6fcf7f";
      ctx.fillText("●", x + w - 7, y + h - 9.5);
    } else if (canRestore) {
      const pulse = 0.65 + 0.35 * Math.sin(animTime * 6);
      ctx.fillStyle = `rgba(111, 207, 127, ${pulse})`;
      ctx.fillText("PRÊT!", x + w - 7, y + h - 9.5);
    } else if (!warmOk) {
      ctx.fillStyle = "#79bfd9";
      ctx.fillText(`${comp.minTemp}°`, x + w - 7, y + h - 9.5);
    } else {
      ctx.fillStyle = "#e8a33d";
      ctx.fillText(`${comp.cost.energy}Wh`, x + w - 7, y + h - 9.5);
    }

    ctx.restore();

    // Room frame border + pulsing highlight if ready or selected
    ctx.save();
    roundRect(ctx, x, y, w, h, 5);
    if (isSelected) {
      ctx.strokeStyle = "#e8a33d";
      ctx.lineWidth = 2.4;
    } else if (canRestore) {
      ctx.strokeStyle = `rgba(111, 207, 127, ${0.55 + 0.45 * Math.sin(animTime * 5)})`;
      ctx.lineWidth = 2;
    } else {
      ctx.strokeStyle = active ? "#3d4a52" : "#293944";
      ctx.lineWidth = 1.2;
    }
    ctx.stroke();
    ctx.restore();
  }

  function updateAndDrawBot(ctx, hx, hy, hw, hh, state, dt) {
    bot.timer -= dt;
    if (bot.weldTimer > 0) bot.weldTimer -= dt;
    if (bot.timer <= 0) {
      const activeRooms = Object.keys(ROOM_LAYOUT).filter((id) => state.compartments[id]);
      const pool = activeRooms.length > 0 ? activeRooms : ["core"];
      bot.targetRoom = pool[Math.floor(Math.random() * pool.length)];
      bot.timer = 4 + Math.random() * 4;
    }
    const rl = ROOM_LAYOUT[bot.targetRoom] || ROOM_LAYOUT.core;
    const tx = rl.x + rl.w * 0.5;
    const ty = rl.y + rl.h - 0.04;

    // Move smoothly along decks & central ladder shaft
    if (Math.abs(bot.y - ty) > 0.02) {
      // Go to center shaft first
      if (Math.abs(bot.x - 0.5) > 0.02) {
        const dx = 0.5 - bot.x;
        bot.facing = dx >= 0 ? 1 : -1;
        bot.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 0.22);
      } else {
        const dy = ty - bot.y;
        bot.y += Math.sign(dy) * Math.min(Math.abs(dy), dt * 0.2);
      }
    } else {
      const dx = tx - bot.x;
      if (Math.abs(dx) > 0.01) {
        bot.facing = dx >= 0 ? 1 : -1;
        bot.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 0.2);
      }
    }

    const bx = hx + bot.x * hw;
    const by = hy + bot.y * hh;
    ctx.save();
    ctx.translate(bx, by);
    // Tiny tracked utility robot BIP-0
    ctx.fillStyle = "#2b3238";
    roundRect(ctx, -6, -4, 12, 5, 2); ctx.fill();
    ctx.fillStyle = "#d99b38";
    roundRect(ctx, -5, -12, 10, 8, 2.5); ctx.fill();
    // Visor eye
    ctx.fillStyle = "#0b1114";
    ctx.fillRect(bot.facing > 0 ? 0 : -4, -10, 4, 3);
    ctx.fillStyle = "#6fcf7f";
    ctx.fillRect(bot.facing > 0 ? 2 : -3, -9.5, 1.8, 1.8);
    // Tiny antenna
    ctx.strokeStyle = "#cfc9b8"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -16); ctx.stroke();
    ctx.restore();

    if (bot.weldTimer > 0 && Math.random() < 0.3) {
      spawnSparks(bx + bot.facing * 7, by - 7, "#ffdb8c", 2);
    }
  }

  // ========================================================================
  // VIEW 2: FULLSCREEN LIVING ORBITAL SPACE VIEW (Illustrated Objects!)
  // ========================================================================
  function drawOrbitView(ctx, w, h, state, orbit, selectedTargetId) {
    drawSpaceBackdrop(ctx, w, h, state, orbit, false);

    const topSafe = state.crisis ? 165 : 122;
    const botSafe = 122;
    const cx = w * 0.5;
    const cy = topSafe + (h - topSafe - botSafe) * 0.46;
    const maxR = Math.min(w * 0.45, (h - topSafe - botSafe) * 0.45);
    const maxRing = R09.Engine.getUnlockedRing();

    // Green Optimal Transfer Window Sector (top)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, Math.PI * 1.5 - 0.78, Math.PI * 1.5 + 0.78);
    ctx.closePath();
    ctx.fillStyle = "rgba(111, 207, 127, 0.075)";
    ctx.fill();
    ctx.strokeStyle = "rgba(111, 207, 127, 0.28)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.font = "800 9.5px ui-monospace, monospace";
    ctx.fillStyle = "rgba(111, 207, 127, 0.75)";
    ctx.textAlign = "center";
    ctx.fillText("FENÊTRE OPTIMALE (-25% Wh)", cx, cy - maxR - 7);
    ctx.restore();

    // 3 Orbital Rings
    const ringRadii = [maxR * 0.36, maxR * 0.66, maxR * 0.96];
    ringRadii.forEach((rr, idx) => {
      const open = (idx + 1) <= maxRing;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = open ? "rgba(232, 163, 61, 0.26)" : "rgba(110, 125, 138, 0.14)";
      ctx.setLineDash(open ? [2, 4] : [5, 8]);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    });

    // Subtle radar sweep
    const sweep = (animTime * 0.55) % (Math.PI * 2);
    ctx.save();
    ctx.strokeStyle = "rgba(111, 207, 127, 0.28)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * maxR, cy + Math.sin(sweep) * maxR);
    ctx.stroke();
    ctx.restore();

    // Center Miniature Illustrated Relais 09!
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = "#2b465c";
    ctx.fillRect(-16, -3, 32, 6);
    ctx.strokeStyle = "#e8a33d";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-16, -3, 32, 6);
    ctx.fillStyle = "#cfc9b8";
    ctx.fillRect(-5, -7, 10, 14);
    ctx.fillStyle = "#e8a33d";
    ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Illustrated Orbital Targets
    const targets = R09.Engine.getVisibleTargets();
    targets.forEach((t) => {
      const ts = state.targetsState[t.id];
      const rr = ringRadii[t.ring - 1];
      const tx = cx + Math.cos(ts.angle) * rr;
      const ty = cy + Math.sin(ts.angle) * rr;

      // Beacon telemetry stream
      if (ts.beacon) {
        ctx.save();
        ctx.strokeStyle = "rgba(111, 207, 127, 0.35)";
        ctx.setLineDash([3, 5]);
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.restore();
      }

      const isSel = t.id === selectedTargetId;
      if (isSel) {
        ctx.save();
        ctx.strokeStyle = "#e8a33d";
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(tx, ty, 19, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      drawIllustratedSpaceObject(ctx, t.type, tx, ty, ts.beacon, animTime);

      // Clean compact label
      ctx.font = "800 9.5px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = isSel ? "#fff6df" : ts.beacon ? "#6fcf7f" : "#c7c3b8";
      ctx.fillText(t.short, tx, ty + 21);

      hitRegions.push({ kind: "target", id: t.id, x: tx - 24, y: ty - 24, w: 48, h: 48 });
    });

    // Active Drones Flying Along Curved Intercept Trajectories
    state.drones.missions.forEach((m) => {
      const target = D.TARGETS.find((t) => t.id === m.targetId);
      const ts = state.targetsState[m.targetId];
      if (!target || !ts) return;
      const rr = ringRadii[target.ring - 1];
      const tx = cx + Math.cos(ts.angle) * rr;
      const ty = cy + Math.sin(ts.angle) * rr;
      const midX = (cx + tx) * 0.5 - (ty - cy) * 0.24;
      const midY = (cy + ty) * 0.5 + (tx - cx) * 0.24;

      ctx.save();
      ctx.strokeStyle = "rgba(232, 163, 61, 0.45)";
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(midX, midY, tx, ty); ctx.stroke();

      const prog = Math.min(1, m.elapsed / (m.totalTime || 1));
      const u = prog <= 0.5 ? prog * 2 : (1 - prog) * 2;
      const inv = 1 - u;
      const dx = inv * inv * cx + 2 * inv * u * midX + u * u * tx;
      const dy = inv * inv * cy + 2 * inv * u * midY + u * u * ty;

      // Drone craft + glow
      ctx.fillStyle = "#6fcf7f";
      ctx.beginPath(); ctx.arc(dx, dy, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(dx, dy, 8, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2); ctx.stroke();
      ctx.font = "800 9px ui-monospace, monospace";
      ctx.fillStyle = "#6fcf7f";
      ctx.fillText(`D0${m.droneNum}`, dx + 13, dy - 4);
      ctx.restore();
    });

    drawParticlesAndFloats(ctx);
  }

  function drawIllustratedSpaceObject(ctx, type, x, y, hasBeacon, t) {
    ctx.save();
    ctx.translate(x, y);
    if (type === "shuttle") {
      ctx.rotate(-0.4);
      ctx.fillStyle = "#c9c4b8";
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, -6); ctx.lineTo(-4, 0); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.2; ctx.stroke();
    } else if (type === "ore") {
      ctx.fillStyle = "#7a766d";
      ctx.beginPath();
      ctx.moveTo(8, -2); ctx.lineTo(4, -8); ctx.lineTo(-6, -6); ctx.lineTo(-9, 2); ctx.lineTo(-2, 8); ctx.lineTo(7, 5);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#b8b0a0"; ctx.lineWidth = 1.1; ctx.stroke();
    } else if (type === "sat") {
      ctx.rotate(0.35);
      ctx.fillStyle = "#26465e"; ctx.fillRect(-13, -3, 26, 6);
      ctx.strokeStyle = "#79bfd9"; ctx.lineWidth = 1; ctx.strokeRect(-13, -3, 26, 6);
      ctx.fillStyle = "#e8a33d"; ctx.fillRect(-4, -5, 8, 10);
    } else if (type === "pod") {
      ctx.fillStyle = "#87b9cf";
      roundRect(ctx, -8, -5, 16, 10, 3); ctx.fill();
      ctx.fillStyle = "#e8a33d"; ctx.fillRect(-2, -5, 4, 10);
    } else if (type === "crystal") {
      ctx.fillStyle = "#a5d8ee";
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(8, 0); ctx.lineTo(0, 10); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.stroke();
    } else if (type === "probe") {
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 2, 7, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = "#cfc9b8"; ctx.beginPath(); ctx.arc(0, 3, 3.5, 0, Math.PI * 2); ctx.fill();
    } else if (type === "capsule") {
      ctx.fillStyle = "#d4cec2";
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(8, 6); ctx.lineTo(-8, 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.2; ctx.stroke();
    } else if (type === "node") {
      ctx.rotate(t * 0.5);
      ctx.strokeStyle = "#6fcf7f"; ctx.lineWidth = 1.6;
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.fillStyle = "#e8a33d"; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    } else if (type === "anomaly") {
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 10 + Math.sin(t * 3) * 2, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "#e05240"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#fff1cc"; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    }

    // Orbiting green beacon dot if deployed
    if (hasBeacon) {
      const bx = Math.cos(t * 2.5) * 14;
      const by = Math.sin(t * 2.5) * 14;
      ctx.fillStyle = "#6fcf7f";
      ctx.beginPath(); ctx.arc(bx, by, 2.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ========================================================================
  // VIEW 3: FULLSCREEN CUTAWAY 4x4 ENGINEERING BAY
  // ========================================================================
  function drawBayView(ctx, w, h, state, orbit, selectedCell, moveSourceCell, bayMode) {
    drawSpaceBackdrop(ctx, w, h, state, orbit, false);

    const bayStats = R09.Engine.computeBayStats();
    const topSafe = state.crisis ? 168 : 126;
    const botSafe = 128;
    const availH = h - topSafe - botSafe;
    const size = Math.min(w - 28, availH - 42, 372);
    const gx = (w - size) * 0.5;
    const gy = topSafe + (availH - size) * 0.42;

    // Industrial armored bay frame
    ctx.save();
    roundRect(ctx, gx - 10, gy - 10, size + 20, size + 20, 12);
    ctx.fillStyle = "#1b2126";
    ctx.fill();
    ctx.strokeStyle = "#48545d";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header label etched on frame
    ctx.font = "800 10px ui-monospace, monospace";
    ctx.fillStyle = "#9aa4aa";
    ctx.textAlign = "left";
    ctx.fillText(`BAIE 4×4 · ${bayStats.agg.occupiedCount}/16`, gx, gy - 16);
    ctx.textAlign = "right";
    ctx.fillStyle = bayStats.agg.heatNet > 0.6 ? "#e05240" : "#6fcf7f";
    ctx.fillText(`CHALEUR ${bayStats.agg.heatNet >= 0 ? "+" : ""}${bayStats.agg.heatNet.toFixed(1)}°C/s`, gx + size, gy - 16);

    const gap = 8;
    const cell = (size - gap * 3) / 4;
    lastBayRects = [];

    // Compute cell rects
    for (let i = 0; i < 16; i++) {
      const r = Math.floor(i / 4), c = i % 4;
      const cx = gx + c * (cell + gap);
      const cy = gy + r * (cell + gap);
      lastBayRects.push({ x: cx, y: cy, w: cell, h: cell });
    }

    // Draw live glowing synergy conduit pipes BETWEEN adjacent cells!
    bayStats.links.forEach((lnk) => {
      const ra = lastBayRects[lnk.a];
      const rb = lastBayRects[lnk.b];
      if (!ra || !rb) return;
      const ax = ra.x + ra.w * 0.5, ay = ra.y + ra.h * 0.5;
      const bx = rb.x + rb.w * 0.5, by = rb.y + rb.h * 0.5;
      ctx.save();
      ctx.strokeStyle = lnk.color;
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(animTime * 4);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.restore();
    });

    // Draw each of the 16 bulkhead bays
    for (let i = 0; i < 16; i++) {
      const rect = lastBayRects[i];
      const slot = state.bay[i];
      const info = bayStats.cellsInfo[i];
      const isCore = info.zone === "core";

      ctx.save();
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 7);
      ctx.fillStyle = info.overheated ? "#2d1614" : isCore ? "#171e21" : "#12171b";
      ctx.fill();

      // Perimeter hull vent stripes on outer hull cells
      if (!isCore) {
        ctx.strokeStyle = "rgba(121, 191, 217, 0.14)";
        ctx.lineWidth = 1;
        ctx.strokeRect(rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6);
      }

      // Draw living animated machine inside cell!
      if (slot) {
        drawBayMachine(ctx, slot.id, rect.x, rect.y, rect.w, rect.h, info);
      } else {
        ctx.font = "700 9px ui-monospace, monospace";
        ctx.fillStyle = isCore ? "rgba(232,163,61,0.35)" : "rgba(130,145,155,0.28)";
        ctx.textAlign = "center";
        ctx.fillText(isCore ? "NOYAU" : "COQUE", rect.x + rect.w * 0.5, rect.y + rect.h * 0.53);
      }

      // Badge top-right
      if (info.badge) {
        ctx.font = "800 9px ui-monospace, monospace";
        ctx.textAlign = "right";
        ctx.fillStyle = info.overheated || info.damaged ? "#e05240" : "#6fcf7f";
        ctx.fillText(info.badge, rect.x + rect.w - 5, rect.y + 12);
      }

      // Cell border
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 7);
      ctx.strokeStyle = moveSourceCell === i ? "#6fcf7f"
        : selectedCell === i ? "#e8a33d"
        : info.overheated || info.damaged ? "#e05240"
        : isCore ? "#4d4633" : "#2f3940";
      ctx.lineWidth = (selectedCell === i || moveSourceCell === i) ? 2.4 : 1.3;
      ctx.stroke();
      ctx.restore();

      hitRegions.push({ kind: "bayCell", id: i, x: rect.x, y: rect.y, w: rect.w, h: rect.h });
    }

    // Move Mode toggle pill etched right below the bay frame
    const btnY = gy + size + 16;
    const btnW = 180, btnH = 30, btnX = cxCenter(w, btnW);
    roundRect(ctx, btnX, btnY, btnW, btnH, 6);
    ctx.fillStyle = bayMode === "move" ? "rgba(111, 207, 127, 0.2)" : "rgba(20, 25, 29, 0.9)";
    ctx.fill();
    ctx.strokeStyle = bayMode === "move" ? "#6fcf7f" : "#434f57";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.font = "800 10px ui-monospace, monospace";
    ctx.fillStyle = bayMode === "move" ? "#6fcf7f" : "#cfc9b8";
    ctx.textAlign = "center";
    ctx.fillText(bayMode === "move" ? "MODE DÉPLACER : ACTIF" : "⇄ DÉPLACER UN MODULE", btnX + btnW * 0.5, btnY + 19);
    hitRegions.push({ kind: "bayMoveToggle", id: "toggle", x: btnX, y: btnY, w: btnW, h: btnH });

    ctx.restore();
    drawParticlesAndFloats(ctx);
  }

  function cxCenter(w, bw) { return (w - bw) * 0.5; }

  function drawBayMachine(ctx, modId, x, y, w, h, info) {
    const cx = x + w * 0.5, cy = y + h * 0.46;
    const s = Math.min(w, h) * 0.32;
    ctx.save();
    if (modId === "panneau") {
      ctx.fillStyle = "#1c3c57";
      ctx.fillRect(cx - s, cy - s * 0.7, s * 2, s * 1.4);
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - s, cy - s * 0.7, s * 2, s * 1.4);
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.7); ctx.lineTo(cx, cy + s * 0.7);
      ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy);
      ctx.stroke();
    } else if (modId === "batterie") {
      ctx.strokeStyle = "#6fcf7f"; ctx.lineWidth = 1.6;
      roundRect(ctx, cx - s * 0.75, cy - s * 0.8, s * 1.5, s * 1.6, 3); ctx.stroke();
      const lvl = 0.55 + 0.45 * Math.sin(animTime * 2);
      ctx.fillStyle = `rgba(111, 207, 127, ${0.4 + 0.4 * lvl})`;
      ctx.fillRect(cx - s * 0.5, cy - s * 0.2, s, s * 0.8);
    } else if (modId === "fonderie") {
      ctx.fillStyle = "#332218";
      ctx.beginPath(); ctx.moveTo(cx - s, cy - s * 0.5); ctx.lineTo(cx + s, cy - s * 0.5);
      ctx.lineTo(cx + s * 0.65, cy + s * 0.8); ctx.lineTo(cx - s * 0.65, cy + s * 0.8); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = "#e87838"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = `rgba(255, 174, 66, ${0.65 + 0.35 * Math.sin(animTime * 5)})`;
      ctx.beginPath(); ctx.arc(cx, cy + 2, s * 0.38, 0, Math.PI * 2); ctx.fill();
    } else if (modId === "fablab") {
      ctx.strokeStyle = "#d6d0c0"; ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - s * 0.75, cy - s * 0.75, s * 1.5, s * 1.5);
      const scanX = cx + Math.sin(animTime * 3) * s * 0.45;
      ctx.fillStyle = "#e8a33d";
      ctx.fillRect(scanX - 2, cy - s * 0.5, 4, s);
    } else if (modId === "reacteur") {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(animTime * 1.5);
      ctx.strokeStyle = "#e05240"; ctx.lineWidth = 1.8; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.arc(0, 0, s * 0.9, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      const p = 0.6 + 0.4 * Math.sin(animTime * 4);
      ctx.fillStyle = `rgba(232, 163, 61, ${p})`;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.48, 0, Math.PI * 2); ctx.fill();
    } else if (modId === "radiateur") {
      ctx.strokeStyle = "#79bfd9"; ctx.lineWidth = 2.2;
      for (let k = -1.5; k <= 1.5; k += 1) {
        ctx.beginPath(); ctx.moveTo(cx + k * 6, cy - s * 0.8); ctx.lineTo(cx + k * 6, cy + s * 0.8); ctx.stroke();
      }
    } else if (modId === "calculateur") {
      ctx.strokeStyle = info.overheated ? "#e05240" : "#6fcf7f"; ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = cx + Math.cos(a) * s * 0.85, py = cy + Math.sin(a) * s * 0.85;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = info.overheated ? "#e05240" : "#6fcf7f";
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (modId === "bouclier") {
      ctx.strokeStyle = "#79bfd9"; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.9); ctx.lineTo(cx + s * 0.8, cy - s * 0.3);
      ctx.lineTo(cx + s * 0.6, cy + s * 0.6); ctx.lineTo(cx, cy + s * 0.95);
      ctx.lineTo(cx - s * 0.6, cy + s * 0.6); ctx.lineTo(cx - s * 0.8, cy - s * 0.3);
      ctx.closePath(); ctx.stroke();
    }
    // Machine code label at bottom of cell
    const def = R09.Engine.getModuleDef(modId);
    ctx.font = "800 8.5px ui-monospace, monospace";
    ctx.fillStyle = "#e5dfd1";
    ctx.textAlign = "center";
    ctx.fillText(def ? def.code : "", cx, y + h - 6);
    ctx.restore();
  }

  // ========================================================================
  // MAIN FRAME ENTRY POINT & HIT-TEST
  // ========================================================================
  function drawFrame(canvas, viewMode, opts, rawDt) {
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    const dt = Math.min(rawDt, 0.1);
    if (!R09.Engine.isPaused()) animTime += dt * R09.Engine.getSpeed();

    updateParticles(dt);
    hitRegions = [];

    const state = R09.Engine.getState();
    const orbit = R09.Engine.getOrbitInfo();
    const rates = R09.Engine.computeRates();

    if (viewMode === "orbit") {
      drawOrbitView(ctx, w, h, state, orbit, opts.selectedTargetId);
    } else if (viewMode === "bay") {
      drawBayView(ctx, w, h, state, orbit, opts.selectedBayCell, opts.moveSourceCell, opts.bayMode);
    } else {
      drawStationView(ctx, w, h, state, orbit, rates, opts.selectedRoomId, dt);
    }
  }

  function hitTest(x, y) {
    // Check in reverse order so top-most elements (meteors, buttons) win
    for (let i = hitRegions.length - 1; i >= 0; i--) {
      const r = hitRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  return {
    drawFrame,
    hitTest,
    triggerFX
  };
})();
