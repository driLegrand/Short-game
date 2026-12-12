/* ==========================================================================
   RELAIS 09 v3 — Fullscreen 2D Cutaway Station, Orbital Space & 4x4 Bay
   Supports up to 30 painted HD assets (auto .png/.jpg/.jpeg/.webp detection)
   with live dynamic lighting, frost, particles, cables & procedural fallback.
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Render = (function () {
  const D = R09.Data;

  // ========================================================================
  // 30 ILLUSTRATED ASSETS LOADER (auto-detects .png / .jpg / .jpeg / .webp)
  // ========================================================================
  const ASSET_KEYS = [
    // 4 Backdrops & Hull Texture
    "bg_day", "bg_eclipse", "bg_orbit", "hull_tex",
    // 6 Cutaway Room Interiors
    "room_solar", "room_radar", "room_thermal", "room_core", "room_archive", "room_bay",
    // 12 Space Objects, Drone, Bot & Station Miniature
    "obj_drone", "obj_shuttle", "obj_ore", "obj_sat", "obj_pod", "obj_crystal",
    "obj_probe", "obj_capsule", "obj_node", "obj_anomaly", "obj_bot", "obj_station",
    // 8 Modular 4x4 Bay Machines
    "mod_panneau", "mod_batterie", "mod_fonderie", "mod_fablab",
    "mod_reacteur", "mod_radiateur", "mod_calculateur", "mod_bouclier"
  ];
  const ASSET_EXTS_BG = [".jpg", ".jpeg", ".png", ".webp"];
  const ASSET_EXTS_SPRITE = [".png", ".webp", ".jpg", ".jpeg"];
  const ASSETS = {};

  function loadAsset(key, extIdx) {
    const isSprite = key.startsWith("obj_") || key.startsWith("mod_");
    const exts = isSprite ? ASSET_EXTS_SPRITE : ASSET_EXTS_BG;
    if (extIdx >= exts.length) return;
    const img = new Image();
    img.decoding = "async";
    img.onload = function () {
      if (img.naturalWidth > 0) ASSETS[key] = img;
    };
    img.onerror = function () {
      loadAsset(key, extIdx + 1);
    };
    img.src = key + exts[extIdx];
  }
  ASSET_KEYS.forEach((k) => loadAsset(k, 0));

  function getLoadedAssetInfo() {
    const loaded = ASSET_KEYS.filter((k) => !!ASSETS[k]);
    return { loaded, total: ASSET_KEYS.length };
  }

  function hasImg(key) {
    return !!(ASSETS[key] && ASSETS[key].naturalWidth > 0);
  }

  function drawCoverImage(ctx, img, x, y, w, h, alignY, extraScale, offsetY) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return false;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const scale = Math.max(w / iw, h / ih) * (extraScale || 1);
    const dw = iw * scale, dh = ih * scale;
    const dx = x + (w - dw) * 0.5;
    const dy = y + (h - dh) * (alignY != null ? alignY : 0.5) + (offsetY || 0);
    ctx.drawImage(img, dx, dy, dw, dh);
    return true;
  }

  function drawSpriteCentered(ctx, img, cx, cy, maxW, maxH, rot, flipX) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return false;
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.save();
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return true;
  }

  const ROOM_TEX_CROPS = {
    solar:   { sx: 0.02, sy: 0.02, sw: 0.48, sh: 0.30 },
    radar:   { sx: 0.50, sy: 0.02, sw: 0.48, sh: 0.30 },
    thermal: { sx: 0.02, sy: 0.35, sw: 0.48, sh: 0.30 },
    core:    { sx: 0.50, sy: 0.35, sw: 0.48, sh: 0.30 },
    archive: { sx: 0.02, sy: 0.67, sw: 0.48, sh: 0.30 },
    bay:     { sx: 0.50, sy: 0.67, sw: 0.48, sh: 0.30 }
  };

  // Persistent animation state
  let animTime = 0;
  let flywheelAngle = 0;
  let shutterOpenAnim = 0;
  let airlockAnim = 0;
  let radarDishAngle = 0;
  let hitRegions = [];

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

  // Particle & FX systems
  const particles = [];
  const floatTexts = [];
  const lasers = [];
  const extDrones = [];

  const bot = {
    x: 0.5, y: 0.5,
    targetRoom: "core",
    timer: 2.5,
    facing: 1,
    weldTimer: 0
  };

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
          x: d.x - (d.returning ? -6 : 6), y: d.y + 1,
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
  // SHARED LIVING ORBITAL SPACE BACKGROUND (Painted Day/Eclipse Crossfade)
  // ========================================================================
  function drawSpaceBackdrop(ctx, w, h, state, orbit, showPlanet) {
    const sun = orbit.sunFactor;
    const altDrop = showPlanet ? Math.max(0, (420 - state.altitude) * 0.22) : 0;
    let usedIllustratedBg = false;

    if (showPlanet && (hasImg("bg_day") || hasImg("bg_eclipse"))) {
      usedIllustratedBg = true;
      ctx.fillStyle = "#05070b";
      ctx.fillRect(0, 0, w, h);

      const scale = 1.03;
      const shiftY = -altDrop * 0.55;

      if (hasImg("bg_eclipse") && hasImg("bg_day")) {
        drawCoverImage(ctx, ASSETS.bg_eclipse, 0, 0, w, h, 1.0, scale, shiftY);
        if (sun > 0.01) {
          ctx.save();
          ctx.globalAlpha = sun;
          drawCoverImage(ctx, ASSETS.bg_day, 0, 0, w, h, 1.0, scale, shiftY);
          ctx.restore();
        }
      } else if (hasImg("bg_day")) {
        drawCoverImage(ctx, ASSETS.bg_day, 0, 0, w, h, 1.0, scale, shiftY);
        if (sun < 0.99) {
          ctx.fillStyle = `rgba(4, 7, 14, ${(1 - sun) * 0.58})`;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        drawCoverImage(ctx, ASSETS.bg_eclipse, 0, 0, w, h, 1.0, scale, shiftY);
        if (sun > 0.02) {
          const sg = ctx.createRadialGradient(w * 0.08, h * 0.12, 10, w * 0.15, h * 0.18, w * 0.95);
          sg.addColorStop(0, `rgba(240, 182, 86, ${0.22 * sun})`);
          sg.addColorStop(0.5, `rgba(232, 163, 61, ${0.06 * sun})`);
          sg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
        }
      }

      // Animated subtle twinkling stars over the painted space
      STARS.forEach((st, idx) => {
        if (idx % 2 === 1 || st.y > 0.78) return;
        const alpha = (0.18 + 0.34 * (1 - sun * 0.5)) * (0.5 + 0.5 * Math.sin(animTime * st.tw + st.x * 30));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = st.hue;
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      const vig = ctx.createLinearGradient(0, 0, 0, h);
      vig.addColorStop(0, "rgba(4, 6, 10, 0.42)");
      vig.addColorStop(0.16, "rgba(4, 6, 10, 0.05)");
      vig.addColorStop(0.75, "rgba(4, 6, 10, 0.0)");
      vig.addColorStop(1, "rgba(4, 6, 10, 0.45)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    } else if (!showPlanet && hasImg("bg_orbit")) {
      usedIllustratedBg = true;
      ctx.fillStyle = "#04060a";
      ctx.fillRect(0, 0, w, h);
      const breathe = 1.025 + 0.015 * Math.sin(animTime * 0.18);
      drawCoverImage(ctx, ASSETS.bg_orbit, 0, 0, w, h, 0.5, breathe, 0);

      STARS.forEach((st, idx) => {
        if (idx % 3 !== 0) return;
        const alpha = 0.25 * (0.5 + 0.5 * Math.sin(animTime * st.tw + st.y * 25));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = st.hue;
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(4, 7, 12, 0.22)";
      ctx.fillRect(0, 0, w, h);
    }

    if (!usedIllustratedBg) {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, sun > 0.5 ? "#0b1118" : "#05070b");
      bgGrad.addColorStop(0.6, sun > 0.5 ? "#0d1620" : "#070a10");
      bgGrad.addColorStop(1, sun > 0.5 ? "#131c26" : "#080b12");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      if (sun > 0.02) {
        const sg = ctx.createRadialGradient(w * 0.08, h * 0.14, 10, w * 0.15, h * 0.18, w * 0.95);
        sg.addColorStop(0, `rgba(240, 182, 86, ${0.14 * sun})`);
        sg.addColorStop(0.45, `rgba(232, 163, 61, ${0.04 * sun})`);
        sg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, w, h);
      }

      STARS.forEach((st) => {
        const alpha = (0.35 + 0.55 * (1 - sun * 0.45)) * (0.65 + 0.35 * Math.sin(animTime * st.tw + st.x * 30));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = st.hue;
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      if (showPlanet) {
        const px = w * 0.5;
        const pAltDrop = Math.max(0, (420 - state.altitude) * 0.35);
        const py = h * 1.48 - pAltDrop;
        const pr = w * 1.15;

        const atm = ctx.createRadialGradient(px, py, pr - 16, px, py, pr + 46);
        atm.addColorStop(0, sun > 0.3 ? `rgba(110, 178, 224, ${0.28 * sun + 0.06})` : "rgba(58, 96, 138, 0.14)");
        atm.addColorStop(0.35, sun > 0.3 ? `rgba(232, 163, 61, ${0.14 * sun})` : "rgba(32, 52, 76, 0.06)");
        atm.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = atm;
        ctx.beginPath();
        ctx.arc(px, py, pr + 46, Math.PI * 1.05, Math.PI * 1.95);
        ctx.fill();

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
        ctx.strokeStyle = sun > 0.3
          ? `rgba(170, 218, 248, ${0.55 * sun + 0.15})`
          : "rgba(92, 140, 180, 0.25)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    if (state.crisis && state.crisis.id === "solar_flare" && state.crisis.phase === "active") {
      const pulse = 0.16 + 0.09 * Math.sin(animTime * 6);
      const fg = ctx.createLinearGradient(0, 0, w, h * 0.65);
      fg.addColorStop(0, `rgba(244, 152, 48, ${pulse})`);
      fg.addColorStop(0.5, `rgba(224, 82, 64, ${pulse * 0.5})`);
      fg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // ========================================================================
  // VIEW 1: LIVING 2D CUTAWAY STATION (Painted Rooms + Live Dynamic FX)
  // ========================================================================
  function drawStationView(ctx, w, h, state, orbit, rates, selectedId, dt) {
    drawSpaceBackdrop(ctx, w, h, state, orbit, true);

    const bobY = Math.sin(animTime * 0.85) * 2.5;
    const topSafe = state.crisis ? 168 : 122;
    const botSafe = 122;
    const availH = Math.max(250, h - topSafe - botSafe);

    const hullW = Math.min(w - 26, 400);
    const hullH = Math.min(availH - 68, 355);
    const hullX = (w - hullW) * 0.5;
    const hullY = topSafe + 40 + (availH - 68 - hullH) * 0.45 + bobY;
    lastHullRect = { x: hullX, y: hullY, w: hullW, h: hullH };

    const wantSolar = state.compartments.solar && state.breakers.solarShutters ? 1 : 0;
    shutterOpenAnim += (wantSolar - shutterOpenAnim) * Math.min(1, dt * 4.5);
    airlockAnim = Math.max(0, airlockAnim - dt * 0.7);
    if (state.compartments.radar) radarDishAngle = Math.sin(animTime * 0.75) * 0.65;
    flywheelAngle += R09.Engine.getFlywheelVel() * dt + (state.compartments.core ? dt * 1.4 : 0);

    // 1. EXTERIOR HARDWARE
    drawExteriorSolarWings(ctx, hullX, hullY, hullW, state, orbit);
    drawExteriorRadarDish(ctx, hullX + hullW * 0.78, hullY, state);
    if (state.act >= 4) {
      drawAct4Megastructure(ctx, hullX + hullW * 0.5, hullY + hullH, hullW, state, selectedId);
    }

    // EM Deflector Bubble
    if (state.breakers.deflector && rates.bayStats.agg.deflectorCount > 0 && state.res.energy > 1) {
      ctx.save();
      ctx.strokeStyle = `rgba(121, 191, 217, ${0.34 + 0.14 * Math.sin(animTime * 4)})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 6]);
      roundRect(ctx, hullX - 16, hullY - 16, hullW + 32, hullH + 32, 26);
      ctx.stroke();
      ctx.restore();
    }

    // 2. MAIN CUTAWAY ARMORED HULL SHELL
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.88)";
    ctx.shadowBlur = 26;
    roundRect(ctx, hullX - 7, hullY - 7, hullW + 14, hullH + 14, 15);
    const hullGrad = ctx.createLinearGradient(hullX, hullY - 7, hullX, hullY + hullH + 7);
    hullGrad.addColorStop(0, orbit.sunFactor > 0.35 ? "#525c62" : "#2b3238");
    hullGrad.addColorStop(0.18, "#293036");
    hullGrad.addColorStop(0.85, "#1a1f23");
    hullGrad.addColorStop(1, "#111518");
    ctx.fillStyle = hullGrad;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = orbit.sunFactor > 0.35
      ? `rgba(240, 194, 120, ${0.58 * orbit.sunFactor + 0.15})`
      : "rgba(116, 142, 160, 0.35)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner recessed bulkhead cavern
    roundRect(ctx, hullX, hullY, hullW, hullH, 9);
    if (hasImg("hull_tex")) {
      ctx.save();
      ctx.clip();
      drawCoverImage(ctx, ASSETS.hull_tex, hullX, hullY, hullW, hullH, 0.5, 1.0, 0);
      ctx.fillStyle = "rgba(10, 13, 16, 0.72)";
      ctx.fillRect(hullX, hullY, hullW, hullH);
      ctx.restore();
    } else {
      ctx.fillStyle = "#0e1215";
      ctx.fill();
    }

    // Outer rivets
    ctx.fillStyle = "rgba(255, 250, 235, 0.2)";
    for (let rx = hullX + 12; rx < hullX + hullW - 8; rx += 22) {
      ctx.fillRect(rx, hullY - 4.5, 2.2, 2.2);
      ctx.fillRect(rx, hullY + hullH + 2.5, 2.2, 2.2);
    }

    // Steel floor beams between decks
    [0.345, 0.655].forEach((fy) => {
      const y = hullY + hullH * fy;
      ctx.fillStyle = "#20262b";
      ctx.fillRect(hullX + 2, y - 4, hullW - 4, 8);
      ctx.fillStyle = "#3a444b";
      ctx.fillRect(hullX + 2, y - 4, hullW - 4, 1.5);
    });

    // Central Vertical Access Ladder Shaft
    const shaftX = hullX + hullW * 0.465;
    const shaftW = hullW * 0.07;
    ctx.fillStyle = "#101519";
    ctx.fillRect(shaftX, hullY + 8, shaftW, hullH - 16);
    ctx.strokeStyle = "#4c5961";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(shaftX + 5, hullY + 12); ctx.lineTo(shaftX + 5, hullY + hullH - 12);
    ctx.moveTo(shaftX + shaftW - 5, hullY + 12); ctx.lineTo(shaftX + shaftW - 5, hullY + hullH - 12);
    for (let ly = hullY + 20; ly < hullY + hullH - 14; ly += 13) {
      ctx.moveTo(shaftX + 5, ly); ctx.lineTo(shaftX + shaftW - 5, ly);
    }
    ctx.stroke();

    // 3. LIVE POWER & THERMAL CONDUITS
    drawSpineConduits(ctx, hullX, hullY, hullW, hullH, state, rates);

    // 4. ALL 6 CUTAWAY ROOMS
    D.COMPARTMENTS.forEach((comp) => {
      const rl = ROOM_LAYOUT[comp.id];
      const rx = hullX + rl.x * hullW;
      const ry = hullY + rl.y * hullH;
      const rw = rl.w * hullW;
      const rh = rl.h * hullH;
      drawCutawayRoom(ctx, comp, rx, ry, rw, rh, state, orbit, rates, selectedId === comp.id);
      hitRegions.push({ kind: "room", id: comp.id, x: rx, y: ry, w: rw, h: rh });
    });

    // 5. MAINTENANCE ROBOT "BIP-0"
    updateAndDrawBot(ctx, hullX, hullY, hullW, hullH, state, dt);

    // 6. EXTERIOR FLYING DRONES
    extDrones.forEach((d) => {
      if (hasImg("obj_drone")) {
        drawSpriteCentered(ctx, ASSETS.obj_drone, d.x, d.y, 26, 26, d.returning ? 0.25 : -0.25, !d.returning);
      } else {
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
      }
    });

    // 7. INCOMING MICROMETEORITES (Tappable Crisis)
    if (state.crisis && state.crisis.id === "micrometeors" && state.crisis.phase === "active") {
      const count = state.crisis.meteorsLeft;
      for (let i = 0; i < count; i++) {
        const progress = 1 - Math.max(0, state.crisis.timer / 50);
        const mx = (i % 2 === 0 ? 18 + progress * (hullX - 20) : w - 18 - progress * (hullX - 20));
        const my = topSafe + 24 + i * 74 + Math.sin(animTime * 2 + i) * 6;
        ctx.save();
        const dir = i % 2 === 0 ? -1 : 1;
        const trGrad = ctx.createLinearGradient(mx, my, mx + dir * 28, my - 12);
        trGrad.addColorStop(0, "rgba(232, 163, 61, 0.9)");
        trGrad.addColorStop(1, "rgba(224, 82, 64, 0)");
        ctx.strokeStyle = trGrad;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + dir * 28, my - 12); ctx.stroke();

        if (hasImg("obj_ore")) {
          drawSpriteCentered(ctx, ASSETS.obj_ore, mx, my, 20, 20, animTime * 2 + i, false);
        } else {
          ctx.fillStyle = "#b08968";
          ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = "#e05240";
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(mx, my, 14 + Math.sin(animTime * 7) * 2, 0, Math.PI * 2); ctx.stroke();
        ctx.font = "700 8.5px ui-monospace, monospace";
        ctx.fillStyle = "#f8c6bf";
        ctx.textAlign = "center";
        ctx.fillText("LASER", mx, my + 24);
        ctx.restore();

        hitRegions.push({ kind: "meteor", id: i, x: mx - 24, y: my - 24, w: 48, h: 48, cx: mx, cy: my });
      }
    }

    ctx.restore();
    drawParticlesAndFloats(ctx);
  }

  function drawExteriorSolarWings(ctx, hullX, hullY, hullW, state, orbit) {
    const mastX = hullX + hullW * 0.25;
    const mastTop = hullY - 34;

    ctx.strokeStyle = "#56636c";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mastX, hullY - 5);
    ctx.lineTo(mastX, mastTop + 8);
    ctx.stroke();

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

        ctx.strokeStyle = orbit.isDay ? "rgba(232,163,61,0.45)" : "rgba(121,191,217,0.22)";
        ctx.lineWidth = 0.8;
        for (let gx = px + 14; gx < px + span - 4; gx += 14) {
          ctx.beginPath(); ctx.moveTo(gx, py + 1); ctx.lineTo(gx, py + panelH - 1); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(px + 2, py + panelH * 0.5); ctx.lineTo(px + span - 2, py + panelH * 0.5); ctx.stroke();

        if (orbit.isDay) {
          const glintX = px + ((animTime * 28) % Math.max(10, span));
          ctx.fillStyle = "rgba(255, 240, 195, 0.24)";
          ctx.fillRect(glintX, py + 1, 8, panelH - 2);
        }
      } else {
        ctx.fillStyle = "#2b3238";
        ctx.fill();
        ctx.strokeStyle = state.compartments.solar ? "#8c6020" : "#3f4a52";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.restore();
    });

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
    ctx.fillStyle = "#3e4850";
    ctx.fillRect(-4, -12, 8, 12);

    ctx.translate(0, -14);
    ctx.rotate(radarDishAngle);
    ctx.strokeStyle = active ? "#e8a33d" : "#515c63";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -10, 16, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();
    ctx.strokeStyle = active ? "#6fcf7f" : "#515c63";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -11); ctx.stroke();
    ctx.fillStyle = active ? "#6fcf7f" : "#515c63";
    ctx.beginPath(); ctx.arc(0, -12, 2.4, 0, Math.PI * 2); ctx.fill();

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
    ctx.strokeStyle = selectedId === "protocol" ? "#e8a33d" : "#4b555d";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(cx - 56, bottomY + 5, 112, 26);

    if (eStage > 0 && eStage >= bStage && eStage >= rStage) {
      const rad = 10 + eStage * 4;
      ctx.strokeStyle = "#e8a33d";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, bottomY + 19, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(232, 163, 61, 0.35)";
      ctx.beginPath(); ctx.arc(cx, bottomY + 19, rad * 0.5, 0, Math.PI * 2); ctx.fill();
    } else if (rStage > 0 && rStage >= bStage) {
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

    ctx.save();
    ctx.strokeStyle = hasPower ? "rgba(232, 163, 61, 0.45)" : "rgba(68, 78, 86, 0.35)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 3, hy + 18);
    ctx.lineTo(cx - 3, hy + hh - 18);
    ctx.stroke();

    if (hasPower) {
      const pulseY = hy + 18 + ((animTime * 55) % (hh - 36));
      ctx.fillStyle = "#f5be5b";
      ctx.beginPath(); ctx.arc(cx - 3, pulseY, 2.6, 0, Math.PI * 2); ctx.fill();
    }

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
    const roomImgKey = "room_" + comp.id;
    const hasRoomArt = hasImg(roomImgKey);

    ctx.save();
    roundRect(ctx, x, y, w, h, 5);
    ctx.clip();

    // 1. BASE INTERIOR PAINTING (Dedicated painted room -> hull_tex -> procedural gradient)
    if (hasRoomArt) {
      drawCoverImage(ctx, ASSETS[roomImgKey], x, y, w, h, 0.5, 1.0, 0);
      // Darken offline rooms dramatically so turning them ON feels magical!
      ctx.fillStyle = active ? "rgba(8, 10, 12, 0.14)" : "rgba(6, 12, 20, 0.58)";
      ctx.fillRect(x, y, w, h);
    } else if (hasImg("hull_tex")) {
      const img = ASSETS.hull_tex;
      const crop = ROOM_TEX_CROPS[comp.id] || ROOM_TEX_CROPS.core;
      ctx.drawImage(
        img,
        crop.sx * img.naturalWidth, crop.sy * img.naturalHeight,
        crop.sw * img.naturalWidth, crop.sh * img.naturalHeight,
        x, y, w, h
      );
      ctx.fillStyle = active ? "rgba(12, 16, 19, 0.45)" : "rgba(6, 12, 20, 0.72)";
      ctx.fillRect(x, y, w, h);
    } else {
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
    }

    // 2. DYNAMIC OVERHEAD LIGHTING
    if (active) {
      const lg = ctx.createRadialGradient(x + w * 0.5, y + 4, 4, x + w * 0.5, y + h * 0.5, w * 0.76);
      lg.addColorStop(0, "rgba(244, 188, 92, 0.24)");
      lg.addColorStop(0.55, "rgba(232, 163, 61, 0.07)");
      lg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = lg;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#f4cb80";
      ctx.fillRect(x + w * 0.5 - 10, y + 1, 20, 2.5);
    } else {
      const blink = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(animTime * 2.6 + comp.order));
      ctx.fillStyle = `rgba(224, 82, 64, ${blink})`;
      ctx.fillRect(x + w * 0.5 - 5, y + 1, 10, 2.5);
    }

    // 3. LIVE ANIMATED OVERLAYS (Carefully aligned to painted room art OR full procedural fallback)
    if (hasRoomArt) {
      drawRoomArtLiveOverlays(ctx, comp, x, y, w, h, state, orbit, active);
    } else {
      drawRoomProceduralMachinery(ctx, comp, x, y, w, h, state, orbit, active);
    }

    // 4. FROST & ICE OVERLAY FOR FROZEN / OFFLINE ROOMS
    if (!active) {
      const coldness = Math.max(0.18, Math.min(1, (comp.minTemp - state.temp + 18) / 45));
      ctx.fillStyle = `rgba(98, 172, 206, ${0.26 * coldness})`;
      ctx.fillRect(x, y, w, h);

      ctx.fillStyle = `rgba(182, 228, 248, ${0.68 * coldness})`;
      for (let ix = x + 8; ix < x + w - 8; ix += 14) {
        const ih = (6 + ((ix * 7) % 11)) * coldness;
        ctx.beginPath();
        ctx.moveTo(ix, y); ctx.lineTo(ix + 7, y); ctx.lineTo(ix + 3.5, y + ih);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = `rgba(195, 235, 252, ${0.35 * coldness})`;
      ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + 26 * coldness, y + h); ctx.lineTo(x, y + h - 22 * coldness); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + w, y + h); ctx.lineTo(x + w - 26 * coldness, y + h); ctx.lineTo(x + w, y + h - 22 * coldness); ctx.closePath(); ctx.fill();
    }

    // 5. COMPACT DIEGETIC ROOM NAMEPLATE
    ctx.fillStyle = "rgba(8, 11, 14, 0.82)";
    ctx.fillRect(x + 4, y + h - 19, w - 8, 15);
    ctx.font = "800 8.8px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = active ? "#ece5d5" : "#8fb3c4";
    ctx.fillText(comp.name.toUpperCase(), x + 8, y + h - 8.5);

    ctx.textAlign = "right";
    if (active) {
      ctx.fillStyle = "#6fcf7f";
      ctx.fillText("●", x + w - 7, y + h - 8.5);
    } else if (canRestore) {
      const pulse = 0.65 + 0.35 * Math.sin(animTime * 6);
      ctx.fillStyle = `rgba(111, 207, 127, ${pulse})`;
      ctx.fillText("PRÊT!", x + w - 7, y + h - 8.5);
    } else if (!warmOk) {
      ctx.fillStyle = "#79bfd9";
      ctx.fillText(`${comp.minTemp}°`, x + w - 7, y + h - 8.5);
    } else {
      ctx.fillStyle = "#e8a33d";
      ctx.fillText(`${comp.cost.energy}Wh`, x + w - 7, y + h - 8.5);
    }

    ctx.restore();

    // Room frame border
    ctx.save();
    roundRect(ctx, x, y, w, h, 5);
    if (isSelected) {
      ctx.strokeStyle = "#e8a33d";
      ctx.lineWidth = 2.4;
    } else if (canRestore) {
      ctx.strokeStyle = `rgba(111, 207, 127, ${0.55 + 0.45 * Math.sin(animTime * 5)})`;
      ctx.lineWidth = 2;
    } else {
      ctx.strokeStyle = active ? "#46555e" : "#293944";
      ctx.lineWidth = 1.2;
    }
    ctx.stroke();
    ctx.restore();
  }

  // Subtle live animations composited cleanly ON TOP of the 6 painted room interiors!
  function drawRoomArtLiveOverlays(ctx, comp, x, y, w, h, state, orbit, active) {
    if (comp.id === "solar") {
      // Warm sunbeam pouring through the left armored porthole during daylight!
      if (orbit.isDay && active && state.breakers.solarShutters) {
        const sg = ctx.createRadialGradient(x + w * 0.27, y + h * 0.5, 4, x + w * 0.36, y + h * 0.65, w * 0.55);
        sg.addColorStop(0, "rgba(255, 214, 130, 0.34)");
        sg.addColorStop(0.55, "rgba(232, 163, 61, 0.12)");
        sg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = sg;
        ctx.fillRect(x, y, w, h);
      }
      // Subtle pulsing amber busbar LED on right switchgear
      if (active) {
        const p = 0.5 + 0.5 * Math.sin(animTime * 4);
        ctx.fillStyle = orbit.isDay && state.breakers.solarShutters ? `rgba(232, 163, 61, ${0.55 + 0.45 * p})` : "rgba(121, 191, 217, 0.45)";
        ctx.beginPath(); ctx.arc(x + w * 0.85, y + h * 0.35, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (comp.id === "radar") {
      // Live docked drones hanging inside the painted mechanical ceiling claws!
      const freeDrones = R09.Engine.getFreeDrones();
      for (let d = 0; d < Math.min(state.drones.count, 3); d++) {
        if (d < freeDrones && active) {
          const dx = x + w * (0.40 + d * 0.17);
          const dy = y + h * 0.54 + Math.sin(animTime * 2 + d) * 1.2;
          if (hasImg("obj_drone")) {
            drawSpriteCentered(ctx, ASSETS.obj_drone, dx, dy, 24, 24, 0, false);
          } else {
            ctx.fillStyle = "#e8a33d";
            roundRect(ctx, dx - 6, dy - 4, 12, 8, 2); ctx.fill();
          }
        }
      }
      // Green CRT glow pulse over left radar terminal
      if (active) {
        const g = ctx.createRadialGradient(x + w * 0.12, y + h * 0.52, 2, x + w * 0.12, y + h * 0.52, 22);
        g.addColorStop(0, `rgba(111, 207, 127, ${0.24 + 0.12 * Math.sin(animTime * 3)})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w * 0.35, h);
      }
      // Airlock warning flash when launching/docking
      if (airlockAnim > 0.05) {
        ctx.fillStyle = `rgba(232, 163, 61, ${airlockAnim * 0.45})`;
        ctx.fillRect(x + w * 0.76, y + h * 0.35, w * 0.2, h * 0.45);
      }
    } else if (comp.id === "thermal") {
      // Glowing warm orange-red radiance over the 3 left heat exchanger columns when heater is ON!
      if (state.breakers.heater) {
        const p = 0.55 + 0.35 * Math.sin(animTime * 5.5);
        const hg = ctx.createRadialGradient(x + w * 0.26, y + h * 0.52, 4, x + w * 0.26, y + h * 0.52, w * 0.38);
        hg.addColorStop(0, `rgba(255, 130, 48, ${0.42 * p})`);
        hg.addColorStop(0.6, `rgba(232, 92, 36, ${0.18 * p})`);
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hg;
        ctx.fillRect(x, y, w * 0.65, h);
      }
      // Spinning blue airflow motion over the right circular turbine when cooler is ON!
      const cooling = state.breakers.cooler && active;
      if (cooling) {
        const fx = x + w * 0.76, fy = y + h * 0.50;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(animTime * 9);
        ctx.strokeStyle = "rgba(145, 218, 248, 0.55)";
        ctx.lineWidth = 2.2;
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.beginPath(); ctx.arc(0, 0, 12, 0, 0.8); ctx.stroke();
        }
        ctx.restore();
      }
    } else if (comp.id === "core") {
      // Pulsing warm amber reactor glow over the left cylindrical containment core
      if (active) {
        const p = 0.6 + 0.4 * Math.sin(animTime * 3.2);
        const cg = ctx.createRadialGradient(x + w * 0.20, y + h * 0.52, 3, x + w * 0.20, y + h * 0.52, w * 0.34);
        cg.addColorStop(0, `rgba(255, 224, 140, ${0.42 * p})`);
        cg.addColorStop(0.55, `rgba(232, 163, 61, ${0.18 * p})`);
        cg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = cg;
        ctx.fillRect(x, y, w * 0.55, h);
      }
      // Live spinning brass flywheel over the right mechanical gearbox!
      const fx = x + w * 0.77, fy = y + h * 0.64;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(flywheelAngle);
      ctx.strokeStyle = "rgba(232, 163, 61, 0.9)";
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.6;
      for (let s = 0; s < 4; s++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, 0); ctx.stroke();
      }
      ctx.fillStyle = "#f4cb78";
      ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (comp.id === "archive") {
      // Live status LEDs reflecting actual tape progress across the racks
      D.LOGS.forEach((l, i) => {
        const st = state.logs[l.id];
        const col = Math.floor(i / 4);
        const row = i % 4;
        const lx = x + w * (0.14 + col * 0.33);
        const ly = y + h * (0.28 + row * 0.13);
        ctx.fillStyle = st && st.decrypted ? "#6fcf7f"
          : st && st.discovered ? (Math.sin(animTime * 4 + i) > 0 ? "#e8a33d" : "#6b4a16")
          : "rgba(45, 55, 62, 0.6)";
        ctx.beginPath(); ctx.arc(lx, ly, 2.2, 0, Math.PI * 2); ctx.fill();
      });
    } else if (comp.id === "bay") {
      // Live miniature 4x4 rack mounted right onto the painted central workshop bay wall!
      const gridSize = Math.min(w * 0.54, h * 0.58);
      const gx = x + (w - gridSize) * 0.5;
      const gy = y + h * 0.23;
      const cell = gridSize / 4;
      ctx.fillStyle = "rgba(8, 12, 15, 0.72)";
      roundRect(ctx, gx - 3, gy - 3, gridSize + 6, gridSize + 6, 3);
      ctx.fill();
      for (let i = 0; i < 16; i++) {
        const r = Math.floor(i / 4), c = i % 4;
        const cx = gx + c * cell, cy = gy + r * cell;
        const slot = state.bay[i];
        ctx.fillStyle = slot ? (slot.damaged ? "#6b231b" : "#1d2625") : "rgba(18, 24, 29, 0.75)";
        ctx.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);
        if (slot) {
          const mKey = "mod_" + slot.id;
          if (hasImg(mKey)) {
            ctx.drawImage(ASSETS[mKey], cx + 1.5, cy + 1.5, cell - 3, cell - 3);
          } else {
            const colMap = {
              panneau: "#e8a33d", batterie: "#6fcf7f", fonderie: "#e87838",
              fablab: "#dfd9c8", reacteur: "#e05240", radiateur: "#79bfd9",
              calculateur: "#6fcf7f", bouclier: "#79bfd9"
            };
            ctx.fillStyle = colMap[slot.id] || "#e8a33d";
            ctx.fillRect(cx + 3, cy + 3, cell - 6, cell - 6);
          }
        }
      }
    }
  }

  // Fallback procedural room machinery if room_*.jpg files are not yet uploaded
  function drawRoomProceduralMachinery(ctx, comp, x, y, w, h, state, orbit, active) {
    ctx.fillStyle = "#1d2328";
    ctx.fillRect(x, y + h - 9, w, 9);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    for (let gx = x + 4; gx < x + w - 4; gx += 9) ctx.fillRect(gx, y + h - 7, 5, 2);

    if (comp.id === "solar") {
      ctx.fillStyle = orbit.isDay ? "#274763" : "#070b10";
      roundRect(ctx, x + 10, y + 14, 34, 22, 4); ctx.fill();
      ctx.strokeStyle = "#48555e"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = "#262e34";
      ctx.fillRect(x + w - 46, y + 20, 36, h - 29);
      ctx.strokeStyle = active ? "#e8a33d" : "#3a454d"; ctx.lineWidth = 1.1;
      ctx.strokeRect(x + w - 46, y + 20, 36, h - 29);
      for (let b = 0; b < 4; b++) {
        const lit = active && orbit.isDay && state.breakers.solarShutters;
        ctx.fillStyle = lit ? "#e8a33d" : "#2e373d";
        ctx.fillRect(x + w - 41 + b * 7, y + 28, 4.5, 16);
      }
    } else if (comp.id === "radar") {
      ctx.fillStyle = "#08100c";
      ctx.fillRect(x + 10, y + 16, 36, 26);
      ctx.strokeStyle = active ? "#6fcf7f" : "#3b474f"; ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 10, y + 16, 36, 26);
      const freeDrones = R09.Engine.getFreeDrones();
      for (let d = 0; d < state.drones.count; d++) {
        const dx = x + 58 + d * 24, dy = y + h - 22;
        if (d < freeDrones && active) {
          if (hasImg("obj_drone")) drawSpriteCentered(ctx, ASSETS.obj_drone, dx, dy, 20, 20, 0, false);
          else { ctx.fillStyle = "#e8a33d"; roundRect(ctx, dx - 7, dy - 3, 14, 9, 3); ctx.fill(); }
        }
      }
    } else if (comp.id === "thermal") {
      const heating = state.breakers.heater;
      const cooling = state.breakers.cooler && active;
      for (let c = 0; c < 3; c++) {
        const cx = x + 16 + c * 17;
        ctx.fillStyle = heating ? "#e86a2c" : "#2c343a";
        roundRect(ctx, cx, y + 20, 9, h - 34, 4); ctx.fill();
      }
      const fx = x + w - 30, fy = y + h * 0.52;
      ctx.fillStyle = "#161c20";
      ctx.beginPath(); ctx.arc(fx, fy, 17, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = cooling ? "#79bfd9" : "#445058"; ctx.lineWidth = 1.6; ctx.stroke();
    } else if (comp.id === "core") {
      const cx = x + 32, cy = y + h * 0.5;
      ctx.fillStyle = "#151b1f";
      roundRect(ctx, cx - 18, y + 16, 36, h - 28, 6); ctx.fill();
      ctx.strokeStyle = active ? "#e8a33d" : "#404c54"; ctx.lineWidth = 1.6; ctx.stroke();
      const fx = x + w - 34, fy = y + h * 0.52;
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(flywheelAngle);
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (comp.id === "archive") {
      [x + 26, x + 64].forEach((rx, idx) => {
        ctx.save(); ctx.translate(rx, y + 32);
        ctx.rotate(active ? animTime * (1.8 + idx * 0.5) : 0);
        ctx.strokeStyle = active ? "#d6cfc0" : "#4b555c"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      });
    } else if (comp.id === "bay") {
      const gridSize = Math.min(w - 26, h - 26);
      const gx = x + (w - gridSize) * 0.5, gy = y + (h - gridSize) * 0.5 - 2;
      const cell = gridSize / 4;
      for (let i = 0; i < 16; i++) {
        const r = Math.floor(i / 4), c = i % 4;
        const cx = gx + c * cell, cy = gy + r * cell;
        const slot = state.bay[i];
        ctx.fillStyle = slot ? "#222c2a" : "#12171b";
        ctx.fillRect(cx + 1.5, cy + 1.5, cell - 3, cell - 3);
      }
    }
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

    if (Math.abs(bot.y - ty) > 0.02) {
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
    if (hasImg("obj_bot")) {
      drawSpriteCentered(ctx, ASSETS.obj_bot, bx, by - 11, 26, 26, 0, bot.facing < 0);
    } else {
      ctx.save();
      ctx.translate(bx, by);
      ctx.fillStyle = "#2b3238"; roundRect(ctx, -6, -4, 12, 5, 2); ctx.fill();
      ctx.fillStyle = "#d99b38"; roundRect(ctx, -5, -12, 10, 8, 2.5); ctx.fill();
      ctx.fillStyle = "#0b1114"; ctx.fillRect(bot.facing > 0 ? 0 : -4, -10, 4, 3);
      ctx.fillStyle = "#6fcf7f"; ctx.fillRect(bot.facing > 0 ? 2 : -3, -9.5, 1.8, 1.8);
      ctx.strokeStyle = "#cfc9b8"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -16); ctx.stroke();
      ctx.restore();
    }

    if (bot.weldTimer > 0 && Math.random() < 0.3) {
      spawnSparks(bx + bot.facing * 9, by - 9, "#ffdb8c", 2);
    }
  }

  // ========================================================================
  // VIEW 2: FULLSCREEN LIVING ORBITAL SPACE VIEW (Painted HD Sprites!)
  // ========================================================================
  function drawOrbitView(ctx, w, h, state, orbit, selectedTargetId) {
    drawSpaceBackdrop(ctx, w, h, state, orbit, false);

    const topSafe = state.crisis ? 165 : 122;
    const botSafe = 122;
    const cx = w * 0.5;
    const cy = topSafe + (h - topSafe - botSafe) * 0.46;
    const maxR = Math.min(w * 0.45, (h - topSafe - botSafe) * 0.45);
    const maxRing = R09.Engine.getUnlockedRing();

    // Optimal Transfer Window Sector
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, Math.PI * 1.5 - 0.78, Math.PI * 1.5 + 0.78);
    ctx.closePath();
    ctx.fillStyle = "rgba(111, 207, 127, 0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(111, 207, 127, 0.30)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.font = "800 9.5px ui-monospace, monospace";
    ctx.fillStyle = "rgba(111, 207, 127, 0.8)";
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
      ctx.strokeStyle = open ? "rgba(232, 163, 61, 0.28)" : "rgba(110, 125, 138, 0.14)";
      ctx.setLineDash(open ? [2, 4] : [5, 8]);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    });

    // Subtle radar sweep
    const sweep = (animTime * 0.55) % (Math.PI * 2);
    ctx.save();
    ctx.strokeStyle = "rgba(111, 207, 127, 0.26)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * maxR, cy + Math.sin(sweep) * maxR);
    ctx.stroke();
    ctx.restore();

    // Center Miniature Relais 09 Sprite!
    if (hasImg("obj_station")) {
      drawSpriteCentered(ctx, ASSETS.obj_station, cx, cy, 46, 46, Math.sin(animTime * 0.4) * 0.08, false);
    } else {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = "#2b465c"; ctx.fillRect(-16, -3, 32, 6);
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.2; ctx.strokeRect(-16, -3, 32, 6);
      ctx.fillStyle = "#cfc9b8"; ctx.fillRect(-5, -7, 10, 14);
      ctx.fillStyle = "#e8a33d"; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Illustrated Orbital Targets
    const targets = R09.Engine.getVisibleTargets();
    targets.forEach((t) => {
      const ts = state.targetsState[t.id];
      const rr = ringRadii[t.ring - 1];
      const tx = cx + Math.cos(ts.angle) * rr;
      const ty = cy + Math.sin(ts.angle) * rr;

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
        ctx.beginPath(); ctx.arc(tx, ty, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      drawIllustratedSpaceObject(ctx, t.type, tx, ty, ts.beacon, animTime);

      ctx.font = "800 9.5px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#06080a";
      ctx.fillText(t.short, tx + 1, ty + 25);
      ctx.fillStyle = isSel ? "#fff6df" : ts.beacon ? "#6fcf7f" : "#d5d0c4";
      ctx.fillText(t.short, tx, ty + 24);

      hitRegions.push({ kind: "target", id: t.id, x: tx - 26, y: ty - 26, w: 52, h: 52 });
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

      if (hasImg("obj_drone")) {
        drawSpriteCentered(ctx, ASSETS.obj_drone, dx, dy, 22, 22, 0, prog > 0.5);
      } else {
        ctx.fillStyle = "#6fcf7f";
        ctx.beginPath(); ctx.arc(dx, dy, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(dx, dy, 12, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2); ctx.stroke();
      ctx.font = "800 9px ui-monospace, monospace";
      ctx.fillStyle = "#6fcf7f";
      ctx.fillText(`D0${m.droneNum}`, dx + 15, dy - 6);
      ctx.restore();
    });

    drawParticlesAndFloats(ctx);
  }

  function drawIllustratedSpaceObject(ctx, type, x, y, hasBeacon, t) {
    const key = "obj_" + type;
    if (hasImg(key)) {
      const rot = (type === "ore" || type === "crystal") ? t * 0.14
        : (type === "anomaly") ? t * 0.22
        : (type === "node") ? Math.sin(t * 0.6) * 0.16
        : Math.sin(t * 0.5 + x) * 0.08;
      const sz = type === "anomaly" ? 42 : type === "shuttle" || type === "sat" ? 40 : 36;
      drawSpriteCentered(ctx, ASSETS[key], x, y, sz, sz, rot, false);
      if (hasBeacon) {
        const bx = x + Math.cos(t * 2.5) * 18;
        const by = y + Math.sin(t * 2.5) * 18;
        ctx.fillStyle = "#6fcf7f";
        ctx.beginPath(); ctx.arc(bx, by, 3, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }

    // Procedural fallback
    ctx.save();
    ctx.translate(x, y);
    if (type === "shuttle") {
      ctx.rotate(-0.4);
      ctx.fillStyle = "#c9c4b8";
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, -6); ctx.lineTo(-4, 0); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.2; ctx.stroke();
    } else if (type === "ore") {
      ctx.fillStyle = "#7a766d";
      ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(4, -8); ctx.lineTo(-6, -6); ctx.lineTo(-9, 2); ctx.lineTo(-2, 8); ctx.lineTo(7, 5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#b8b0a0"; ctx.lineWidth = 1.1; ctx.stroke();
    } else if (type === "sat") {
      ctx.rotate(0.35);
      ctx.fillStyle = "#26465e"; ctx.fillRect(-13, -3, 26, 6);
      ctx.strokeStyle = "#79bfd9"; ctx.lineWidth = 1; ctx.strokeRect(-13, -3, 26, 6);
      ctx.fillStyle = "#e8a33d"; ctx.fillRect(-4, -5, 8, 10);
    } else if (type === "pod") {
      ctx.fillStyle = "#87b9cf"; roundRect(ctx, -8, -5, 16, 10, 3); ctx.fill();
      ctx.fillStyle = "#e8a33d"; ctx.fillRect(-2, -5, 4, 10);
    } else if (type === "crystal") {
      ctx.fillStyle = "#a5d8ee";
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(8, 0); ctx.lineTo(0, 10); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
    } else if (type === "probe") {
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 2, 7, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = "#cfc9b8"; ctx.beginPath(); ctx.arc(0, 3, 3.5, 0, Math.PI * 2); ctx.fill();
    } else if (type === "capsule") {
      ctx.fillStyle = "#d4cec2";
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(8, 6); ctx.lineTo(-8, 6); ctx.closePath(); ctx.fill();
    } else if (type === "node") {
      ctx.rotate(t * 0.5);
      ctx.strokeStyle = "#6fcf7f"; ctx.lineWidth = 1.6; ctx.strokeRect(-7, -7, 14, 14);
      ctx.fillStyle = "#e8a33d"; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    } else if (type === "anomaly") {
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 10 + Math.sin(t * 3) * 2, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#fff1cc"; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    }
    if (hasBeacon) {
      const bx = Math.cos(t * 2.5) * 14, by = Math.sin(t * 2.5) * 14;
      ctx.fillStyle = "#6fcf7f"; ctx.beginPath(); ctx.arc(bx, by, 2.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ========================================================================
  // VIEW 3: FULLSCREEN CUTAWAY 4x4 ENGINEERING BAY (Painted Modules!)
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
    if (hasImg("hull_tex")) {
      ctx.save();
      ctx.clip();
      drawCoverImage(ctx, ASSETS.hull_tex, gx - 10, gy - 10, size + 20, size + 20, 0.5, 1.0, 0);
      ctx.fillStyle = "rgba(12, 16, 20, 0.65)";
      ctx.fillRect(gx - 10, gy - 10, size + 20, size + 20);
      ctx.restore();
    } else {
      ctx.fillStyle = "#1b2126";
      ctx.fill();
    }
    ctx.strokeStyle = "#48545d";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = "800 10px ui-monospace, monospace";
    ctx.fillStyle = "#b7c0c6";
    ctx.textAlign = "left";
    ctx.fillText(`BAIE 4×4 · ${bayStats.agg.occupiedCount}/16`, gx, gy - 16);
    ctx.textAlign = "right";
    ctx.fillStyle = bayStats.agg.heatNet > 0.6 ? "#e05240" : "#6fcf7f";
    ctx.fillText(`CHALEUR ${bayStats.agg.heatNet >= 0 ? "+" : ""}${bayStats.agg.heatNet.toFixed(1)}°C/s`, gx + size, gy - 16);

    const gap = 8;
    const cell = (size - gap * 3) / 4;
    lastBayRects = [];

    for (let i = 0; i < 16; i++) {
      const r = Math.floor(i / 4), c = i % 4;
      lastBayRects.push({ x: gx + c * (cell + gap), y: gy + r * (cell + gap), w: cell, h: cell });
    }

    // Glowing synergy conduit pipes between adjacent cells
    bayStats.links.forEach((lnk) => {
      const ra = lastBayRects[lnk.a], rb = lastBayRects[lnk.b];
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

    for (let i = 0; i < 16; i++) {
      const rect = lastBayRects[i];
      const slot = state.bay[i];
      const info = bayStats.cellsInfo[i];
      const isCore = info.zone === "core";

      ctx.save();
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 7);
      ctx.fillStyle = info.overheated ? "#2d1614" : isCore ? "rgba(23, 30, 33, 0.9)" : "rgba(16, 21, 25, 0.9)";
      ctx.fill();

      if (!isCore) {
        ctx.strokeStyle = "rgba(121, 191, 217, 0.14)";
        ctx.lineWidth = 1;
        ctx.strokeRect(rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6);
      }

      if (slot) {
        drawBayMachine(ctx, slot.id, rect.x, rect.y, rect.w, rect.h, info);
      } else {
        ctx.font = "700 9px ui-monospace, monospace";
        ctx.fillStyle = isCore ? "rgba(232,163,61,0.38)" : "rgba(130,145,155,0.3)";
        ctx.textAlign = "center";
        ctx.fillText(isCore ? "NOYAU" : "COQUE", rect.x + rect.w * 0.5, rect.y + rect.h * 0.53);
      }

      if (info.badge) {
        ctx.fillStyle = "rgba(8, 11, 14, 0.8)";
        roundRect(ctx, rect.x + rect.w - 30, rect.y + 3, 27, 12, 3);
        ctx.fill();
        ctx.font = "800 8.5px ui-monospace, monospace";
        ctx.textAlign = "right";
        ctx.fillStyle = info.overheated || info.damaged ? "#e05240" : "#6fcf7f";
        ctx.fillText(info.badge, rect.x + rect.w - 5, rect.y + 12);
      }

      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 7);
      ctx.strokeStyle = moveSourceCell === i ? "#6fcf7f"
        : selectedCell === i ? "#e8a33d"
        : info.overheated || info.damaged ? "#e05240"
        : isCore ? "#5a5038" : "#354149";
      ctx.lineWidth = (selectedCell === i || moveSourceCell === i) ? 2.4 : 1.3;
      ctx.stroke();
      ctx.restore();

      hitRegions.push({ kind: "bayCell", id: i, x: rect.x, y: rect.y, w: rect.w, h: rect.h });
    }

    // Move Mode toggle pill
    const btnY = gy + size + 16;
    const btnW = 180, btnH = 30, btnX = (w - btnW) * 0.5;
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

  function drawBayMachine(ctx, modId, x, y, w, h, info) {
    const key = "mod_" + modId;
    const def = R09.Engine.getModuleDef(modId);

    if (hasImg(key)) {
      ctx.save();
      roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 5);
      ctx.clip();
      drawSpriteCentered(ctx, ASSETS[key], x + w * 0.5, y + h * 0.46, w * 0.92, h * 0.86, 0, false);
      if (info.overheated || info.damaged) {
        ctx.fillStyle = `rgba(224, 82, 64, ${0.22 + 0.14 * Math.sin(animTime * 6)})`;
        ctx.fillRect(x, y, w, h);
      }
      ctx.fillStyle = "rgba(8, 11, 14, 0.78)";
      ctx.fillRect(x + 2, y + h - 14, w - 4, 12);
      ctx.font = "800 8px ui-monospace, monospace";
      ctx.fillStyle = "#ece5d5";
      ctx.textAlign = "center";
      ctx.fillText(def ? def.code : "", x + w * 0.5, y + h - 5);
      ctx.restore();
      return;
    }

    // Procedural fallback
    const cx = x + w * 0.5, cy = y + h * 0.46;
    const s = Math.min(w, h) * 0.32;
    ctx.save();
    if (modId === "panneau") {
      ctx.fillStyle = "#1c3c57"; ctx.fillRect(cx - s, cy - s * 0.7, s * 2, s * 1.4);
      ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 1.5; ctx.strokeRect(cx - s, cy - s * 0.7, s * 2, s * 1.4);
    } else if (modId === "batterie") {
      ctx.strokeStyle = "#6fcf7f"; ctx.lineWidth = 1.6;
      roundRect(ctx, cx - s * 0.75, cy - s * 0.8, s * 1.5, s * 1.6, 3); ctx.stroke();
      ctx.fillStyle = "rgba(111, 207, 127, 0.65)"; ctx.fillRect(cx - s * 0.5, cy - s * 0.2, s, s * 0.8);
    } else if (modId === "fonderie") {
      ctx.fillStyle = "#332218"; ctx.fillRect(cx - s * 0.7, cy - s * 0.5, s * 1.4, s * 1.2);
      ctx.strokeStyle = "#e87838"; ctx.lineWidth = 1.6; ctx.strokeRect(cx - s * 0.7, cy - s * 0.5, s * 1.4, s * 1.2);
    } else if (modId === "fablab") {
      ctx.strokeStyle = "#d6d0c0"; ctx.lineWidth = 1.5; ctx.strokeRect(cx - s * 0.75, cy - s * 0.75, s * 1.5, s * 1.5);
    } else if (modId === "reacteur") {
      ctx.strokeStyle = "#e05240"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.85, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#e8a33d"; ctx.beginPath(); ctx.arc(cx, cy, s * 0.45, 0, Math.PI * 2); ctx.fill();
    } else if (modId === "radiateur") {
      ctx.strokeStyle = "#79bfd9"; ctx.lineWidth = 2.2;
      for (let k = -1.5; k <= 1.5; k += 1) {
        ctx.beginPath(); ctx.moveTo(cx + k * 6, cy - s * 0.8); ctx.lineTo(cx + k * 6, cy + s * 0.8); ctx.stroke();
      }
    } else if (modId === "calculateur") {
      ctx.strokeStyle = info.overheated ? "#e05240" : "#6fcf7f"; ctx.lineWidth = 1.6;
      ctx.strokeRect(cx - s * 0.75, cy - s * 0.75, s * 1.5, s * 1.5);
    } else if (modId === "bouclier") {
      ctx.strokeStyle = "#79bfd9"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.8, 0, Math.PI * 2); ctx.stroke();
    }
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
    for (let i = hitRegions.length - 1; i >= 0; i--) {
      const r = hitRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  return {
    drawFrame,
    hitTest,
    triggerFX,
    getLoadedAssetInfo
  };
})();
