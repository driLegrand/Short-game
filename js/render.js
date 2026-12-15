/* ==========================================================================
   STRATE ZÉRO v5 — True Sprite-Sheet & Flipbook 2D Game Renderer
   • 4-Frame Rotating Wide Drill Head (collar-locked, zero image jitter)
   • 4-Frame Animated Specialists (work cycles for all 5 classes)
   • Real Rotating Deck Machinery (gears, copper turbines, valves, radar, embers)
   • Hybrid Water + 6-Frame Animated Waterline Wave + Small Varied Animated VFX
     (flames, steam puffs, spark bursts, electric arcs, frost props, debris & decals)
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.Render = (function () {
  const D = SZ.Data;

  const ASSET_ENTRIES = Object.entries(D.ASSET_PATHS);
  const ASSETS = {};

  ASSET_ENTRIES.forEach(([key, src]) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { if (img.naturalWidth > 0) ASSETS[key] = img; };
    img.src = src;
  });

  function hasImg(key) { return !!(ASSETS[key] && ASSETS[key].naturalWidth > 0); }
  function getLoadedAssetInfo() {
    return { loaded: ASSET_ENTRIES.filter(([k]) => hasImg(k)).length, total: ASSET_ENTRIES.length };
  }

  // Sprite-sheet metadata (horizontal uniform strips!)
  const SHEETS = {
    fx_flames:           { frames: 6, anchorY: 0.92 },
    fx_steam:            { frames: 6, anchorY: 0.90 },
    fx_sparks:           { frames: 6, anchorY: 0.50 },
    fx_electric:         { frames: 6, anchorY: 0.50 },
    fx_water_ice:        { frames: 6, anchorY: 0.50 },
    fx_debris_dmg:       { frames: 6, anchorY: 0.50 },
    fx_machinery:        { frames: 6, anchorY: 0.50 },
    fx_water_wave:       { frames: 1, anchorY: 0.00 },
    fx_deck_props:       { frames: 6, anchorY: 0.50 },
    fx_hazards:          { frames: 6, anchorY: 0.50 },
    fx_strata_props:     { frames: 6, anchorY: 0.50 },
    drill_auger:         { frames: 12, anchorX: 0.50, anchorY: 0.00 },
    crew_driller_anim:   { frames: 4, anchorX: 0.50, anchorY: 0.99 },
    crew_stoker_anim:    { frames: 4, anchorX: 0.38, anchorY: 0.99 },
    crew_mechanic_anim:  { frames: 4, anchorX: 0.50, anchorY: 0.99 },
    crew_geologist_anim: { frames: 4, anchorX: 0.50, anchorY: 0.99 },
    crew_medic_anim:     { frames: 4, anchorX: 0.50, anchorY: 0.99 }
  };

  let animTime = 0;
  let drillPhase = 0;
  let drillFpsCur = 8.0;
  let drillCutterRot = 0;
  let scrollY = 0;
  let scrollVel = 0;
  let shakeTime = 0;
  let shakeDur = 0.45;
  let shakeMag = 0;
  let drillPulse = 0;
  let rigPlungeY = 0;
  let rigPlungeVel = 0;
  let shieldFlash = 0;
  let impactFlash = 0;
  let hangarLaunchProg = 0;
  let hangarSlideX = 0;
  let hangarSlideVel = 0;
  let lastHangarChassisId = null;
  let visPressureNeedle = 0;
  let mapRigVisPos = null;
  let hitRegions = [];
  let lastDeckRects = [];
  let lastActiveThreats = [];
  let lastBpNodePos = {};
  let lastDrillTip = { x: 200, y: 500 };

  // Per-deck smooth visual interpolation states (inertia, lighting, fluid level & slosh physics)
  const deckSpinVel = [0.3, 0.3, 0.3, 0.3, 0.3];
  const deckSpinPhase = [0, 1.1, 2.2, 3.3, 4.4];
  const visWaterFrac = [0, 0, 0, 0, 0];
  const waterLastLevel = [0, 0, 0, 0, 0];
  const waterSloshTilt = [0, 0, 0, 0, 0];
  const waterSloshVel = [0, 0, 0, 0, 0];
  const waterSurge = [0, 0, 0, 0, 0];
  const visSteam = [0, 0, 0, 0, 0];
  const visTemp = [20, 20, 20, 20, 20];
  const deckValveFlash = [0, 0, 0, 0, 0];

  const crewVisPos = {};
  const crewAnimPhase = {};
  const crewLastFrame = {};

  function smoothstep(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  function damp(cur, target, lambda, dt) {
    return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
  }

  // Ambient snowflakes for Hangar skylight
  const SNOW = [];
  for (let i = 0; i < 42; i++) {
    SNOW.push({
      x: (i * 0.097 + 0.13) % 1,
      y: (i * 0.173 + 0.07) % 1,
      vx: 8 + (i % 4) * 5,
      vy: 16 + (i % 5) * 6,
      r: 0.9 + (i % 3) * 0.55,
      phase: i * 0.7
    });
  }

  // Sprite-based VFX pools (zero ugly raw circle blobs!)
  const fxAnims = [];         // One-shot crossfaded flipbook sprite animations
  const spriteParticles = []; // Small painted physical sprites (ice shards, basalt chunks, bubbles, splashes)
  const floats = [];

  // ========================================================================
  // SPRITE SHEET DRAWING PRIMITIVES (With Sub-Frame Crossfade & Squash/Stretch)
  // ========================================================================
  function drawSheetFrame(ctx, key, frameIdx, cx, cy, drawW, drawH, opts = {}) {
    if (!hasImg(key)) return;
    const img = ASSETS[key];
    const meta = SHEETS[key] || { frames: 1 };
    const n = meta.frames;
    const fi = ((Math.floor(frameIdx) % n) + n) % n;
    const fw = img.naturalWidth / n;
    const fh = img.naturalHeight;
    const ax = opts.anchorX !== undefined ? opts.anchorX : (meta.anchorX !== undefined ? meta.anchorX : 0.5);
    const ay = opts.anchorY !== undefined ? opts.anchorY : (meta.anchorY !== undefined ? meta.anchorY : 0.5);

    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    if (opts.blend) ctx.globalCompositeOperation = opts.blend;
    ctx.translate(cx, cy);
    if (opts.rot) ctx.rotate(opts.rot);
    const sx = (opts.flipX ? -1 : 1) * (opts.scaleX !== undefined ? opts.scaleX : 1);
    const sy = opts.scaleY !== undefined ? opts.scaleY : 1;
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(img, fi * fw, 0, fw, fh, -drawW * ax, -drawH * ay, drawW, drawH);
    ctx.restore();
  }

  // Sub-frame crossfade blending: eliminates choppy frame snaps on 4-6 frame sheets!
  function drawSheetFrameSmooth(ctx, key, floatFrame, cx, cy, drawW, drawH, opts = {}) {
    if (!hasImg(key)) return;
    const img = ASSETS[key];
    const meta = SHEETS[key] || { frames: 1 };
    const n = meta.frames;
    const wrap = opts.loop !== false;
    let f0 = Math.floor(floatFrame);
    const frac = floatFrame - f0;
    let f1 = f0 + 1;

    if (wrap) {
      f0 = ((f0 % n) + n) % n;
      f1 = ((f1 % n) + n) % n;
    } else {
      f0 = Math.max(0, Math.min(n - 1, f0));
      f1 = Math.max(0, Math.min(n - 1, f1));
    }

    const baseAlpha = opts.alpha !== undefined ? opts.alpha : 1;
    const blendStrength = opts.crossfade !== undefined ? opts.crossfade : 0.85;
    if (f0 === f1 || frac < 0.04 || blendStrength <= 0) {
      drawSheetFrame(ctx, key, f0, cx, cy, drawW, drawH, opts);
      return;
    }

    const fw = img.naturalWidth / n;
    const fh = img.naturalHeight;
    const ax = opts.anchorX !== undefined ? opts.anchorX : (meta.anchorX !== undefined ? meta.anchorX : 0.5);
    const ay = opts.anchorY !== undefined ? opts.anchorY : (meta.anchorY !== undefined ? meta.anchorY : 0.5);
    const t = smoothstep(frac) * blendStrength;

    ctx.save();
    if (opts.blend) ctx.globalCompositeOperation = opts.blend;
    ctx.translate(cx, cy);
    if (opts.rot) ctx.rotate(opts.rot);
    const sx = (opts.flipX ? -1 : 1) * (opts.scaleX !== undefined ? opts.scaleX : 1);
    const sy = opts.scaleY !== undefined ? opts.scaleY : 1;
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

    // Draw base frame at near-full opacity, then smoothly blend next frame over it
    ctx.globalAlpha = baseAlpha * (1 - t * 0.42);
    ctx.drawImage(img, f0 * fw, 0, fw, fh, -drawW * ax, -drawH * ay, drawW, drawH);
    ctx.globalAlpha = baseAlpha * t;
    ctx.drawImage(img, f1 * fw, 0, fw, fh, -drawW * ax, -drawH * ay, drawW, drawH);
    ctx.restore();
  }

  function spawnFlipbook(sheetKey, x, y, size, fps = 12, opts = {}) {
    if (fxAnims.length > 56) fxAnims.shift();
    const meta = SHEETS[sheetKey] || { frames: 6 };
    fxAnims.push({
      key: sheetKey,
      x, y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      drag: opts.drag !== undefined ? opts.drag : 1.6,
      size,
      grow: opts.grow !== undefined ? opts.grow : (sheetKey === "fx_steam" ? 22 : 8),
      fps,
      t: 0,
      dur: meta.frames / fps,
      rot: opts.rot || 0,
      vrot: opts.vrot || 0,
      alpha: opts.alpha !== undefined ? opts.alpha : 0.95,
      blend: opts.blend || null,
      flipX: !!opts.flipX,
      deckIdx: opts.deckIdx !== undefined ? opts.deckIdx : -1
    });
  }

  function spawnSpriteDebris(sheetKey, frameIdx, x, y, size, vx, vy, opts = {}) {
    if (spriteParticles.length > 64) spriteParticles.shift();
    spriteParticles.push({
      key: sheetKey,
      frameIdx,
      x, y, vx, vy,
      size,
      rot: opts.rot || (Math.random() * Math.PI * 2),
      vrot: opts.vrot !== undefined ? opts.vrot : (Math.random() - 0.5) * 9,
      g: opts.g !== undefined ? opts.g : 220,
      life: opts.life || (0.45 + Math.random() * 0.45),
      maxLife: opts.life || 0.85,
      alpha: opts.alpha !== undefined ? opts.alpha : 0.95,
      grow: opts.grow || 0
    });
  }

  function spawnFloat(x, y, text, color) {
    floats.push({ x, y, vy: -46, text, color, life: 1.5, maxLife: 1.5 });
  }

  // ========================================================================
  // GAMEPLAY FX TRIGGERS (All Sprite-Based & Spring-Driven!)
  // ========================================================================
  function triggerFX(ev) {
    const run = SZ.Engine.getRun();
    const stratumIdx = run ? run.stratum : 1;

    if (ev.type === "turnResolve") {
      scrollVel = Math.min(580, 175 + (ev.drillGain || 0) * 6.8);
      drillPulse = 1.05;
      rigPlungeVel = 52; // Smooth hydraulic downward bite & spring rebound!
      shakeDur = ev.netHullDmg > 0 ? 0.52 : 0.28;
      shakeTime = shakeDur;
      shakeMag = ev.netHullDmg > 0 ? 6.5 : 2.2;

      if (ev.blocked > 0) shieldFlash = 0.95;
      if (ev.netHullDmg > 0) impactFlash = 0.78;

      // Spark bursts & steam jets around the spinning drill head
      spawnFlipbook("fx_sparks", lastDrillTip.x, lastDrillTip.y - 6, 58, 14, { blend: "lighter", grow: 14 });
      spawnFlipbook("fx_sparks", lastDrillTip.x - 24, lastDrillTip.y - 18, 40, 16, { blend: "lighter", rot: -0.4 });
      spawnFlipbook("fx_sparks", lastDrillTip.x + 24, lastDrillTip.y - 18, 40, 16, { blend: "lighter", rot: 0.4 });
      spawnFlipbook("fx_steam", lastDrillTip.x - 42, lastDrillTip.y - 30, 46, 11, { vx: -34, vy: -22, rot: -0.6, alpha: 0.78, grow: 28 });
      spawnFlipbook("fx_steam", lastDrillTip.x + 42, lastDrillTip.y - 30, 46, 11, { vx: 34, vy: -22, rot: 0.6, alpha: 0.78, grow: 28 });

      // Stratum-matched rock/ice debris sprites flying outward with spin & gravity!
      const debrisFrame = stratumIdx <= 2 ? 0 : (stratumIdx === 3 ? 1 : 2);
      for (let k = 0; k < 9; k++) {
        const side = k % 2 === 0 ? -1 : 1;
        const fUse = k % 3 === 0 ? 2 : debrisFrame;
        spawnSpriteDebris(
          "fx_debris_dmg", fUse,
          lastDrillTip.x + side * (8 + Math.random() * 24),
          lastDrillTip.y - 6 - Math.random() * 14,
          12 + Math.random() * 11,
          side * (46 + Math.random() * 92),
          -(60 + Math.random() * 105),
          { g: 270, life: 0.65 + Math.random() * 0.35 }
        );
      }

      // Painted hazard impact bursts right at turn resolution (only when threats actually strike!)
      if (lastActiveThreats.length > 0 && hasImg("fx_hazards")) {
        const hFrameMap = { hard: 0, ice: 1, water: 2, heat: 3, hull: 4 };
        lastActiveThreats.forEach((t) => {
          const r = lastDeckRects[t.deckIdx];
          if (!r || t.mit) return;
          const hf = hFrameMap[t.kind] !== undefined ? hFrameMap[t.kind] : 4;
          spawnSpriteDebris(
            "fx_hazards", hf,
            r.x - 10, r.y + r.h * 0.5,
            34,
            18, (Math.random() - 0.5) * 14,
            { g: 0, life: 0.42, rot: 0, vrot: t.kind === "ice" ? 2.8 : 0.4, alpha: 0.92 }
          );
        });
      }

      // If hull took damage, burst sparks & electric crackle on bottom decks
      if (ev.netHullDmg > 0 && lastDeckRects[4]) {
        const r = lastDeckRects[4];
        spawnFlipbook("fx_sparks", r.x + 28, r.y + r.h * 0.5, 48, 15, { blend: "lighter" });
        spawnFlipbook("fx_electric", r.x + r.w * 0.55, r.y + r.h * 0.45, 54, 15, { blend: "lighter" });
      }

      if (ev.drillGain > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 26, `+${ev.drillGain} m`, "#f0b65a");
      if (ev.netHullDmg > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 52, `-${ev.netHullDmg} COQUE`, "#df5442");
      else if (ev.blocked > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 52, `BOUCLIER (${ev.blocked}B)`, "#74c2de");
    } else if (ev.type === "steamChange" && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      deckValveFlash[ev.deckIdx] = 1.0;
      spawnFlipbook("fx_steam", r.x + r.w - 34, r.y + r.h * 0.45, ev.up ? 34 : 26, 13, {
        vx: ev.up ? -14 : 18,
        vy: -18,
        alpha: ev.up ? 0.72 : 0.52,
        grow: 20
      });
    } else if (ev.type === "vent" && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      // Twin pressurized steam puffs shooting out left & right of purged deck!
      spawnFlipbook("fx_steam", r.x + 6, r.y + r.h * 0.55, 62, 11, { vx: -44, vy: -24, rot: -1.15, alpha: 0.92, grow: 34 });
      spawnFlipbook("fx_steam", r.x + r.w - 6, r.y + r.h * 0.55, 62, 11, { vx: 44, vy: -24, rot: 1.15, alpha: 0.92, grow: 34 });
      spawnFlipbook("fx_steam", r.x + r.w * 0.45, r.y + r.h * 0.4, 52, 12, { vy: -32, alpha: 0.85, grow: 28 });
      spawnFloat(r.x + r.w * 0.5, r.y + 8, "PURGE -35°C", "#74c2de");
    } else if (ev.type === "drillBurst") {
      scrollVel = 430;
      drillPulse = 0.88;
      rigPlungeVel = 42;
      spawnFlipbook("fx_sparks", lastDrillTip.x, lastDrillTip.y - 8, 62, 14, { blend: "lighter" });
      spawnFlipbook("fx_steam", lastDrillTip.x, lastDrillTip.y - 24, 54, 11, { vy: -28, alpha: 0.85, grow: 28 });
      spawnFloat(lastDrillTip.x, lastDrillTip.y - 22, `+${ev.amount} m`, "#69c97c");
    } else if (ev.type === "hangarSwitch") {
      hangarSlideX = (ev.dir || 1) * 58;
      hangarSlideVel = 0;
    } else if (ev.type === "hangarLaunch") {
      hangarLaunchProg = 0.01;
    } else if (ev.type === "bpUpgrade" && lastBpNodePos[ev.upgradeId]) {
      const p = lastBpNodePos[ev.upgradeId];
      spawnFlipbook("fx_sparks", p.x, p.y, 58, 15, { blend: "lighter" });
      spawnFloat(p.x, p.y - 18, "INSTALLÉ ✓", "#69c97c");
    }
  }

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

  function drawCover(ctx, img, x, y, w, h, alignY = 0.5) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, x + (w - dw) * 0.5, y + (h - dh) * alignY, dw, dh);
  }

  function measureSafeBounds(topId, botId, fallbackTop, fallbackBot) {
    const topEl = document.getElementById(topId);
    const botEl = document.getElementById(botId);
    const topH = (topEl && !topEl.classList.contains("hidden")) ? Math.ceil(topEl.getBoundingClientRect().height) : fallbackTop;
    const botH = (botEl && !botEl.classList.contains("hidden")) ? Math.ceil(botEl.getBoundingClientRect().height) : fallbackBot;
    return { top: topH, bot: botH };
  }

  function updateAndDrawVFX(ctx, dt) {
    // 1. Physical painted debris / bubble sprites
    for (let i = spriteParticles.length - 1; i >= 0; i--) {
      const p = spriteParticles[i];
      p.life -= dt;
      if (p.life <= 0) { spriteParticles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.rot += p.vrot * dt;
      p.size += p.grow * dt;

      const u = 1 - p.life / p.maxLife;
      const fadeIn = Math.min(1, u * 7);
      const fadeOut = Math.min(1, (p.life / p.maxLife) * 2.2);
      drawSheetFrame(ctx, p.key, p.frameIdx, p.x, p.y, p.size, p.size, {
        rot: p.rot,
        alpha: p.alpha * fadeIn * fadeOut
      });
    }

    // 2. Smooth crossfaded flipbook sprite animations (sparks, steam, flames, electric)
    for (let i = fxAnims.length - 1; i >= 0; i--) {
      const a = fxAnims[i];
      a.t += dt;
      if (a.t >= a.dur) { fxAnims.splice(i, 1); continue; }
      const dragFactor = Math.exp(-a.drag * dt);
      a.vx *= dragFactor;
      a.vy *= dragFactor;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.vrot * dt;

      const prog = a.t / a.dur;
      const env = Math.min(1, prog * 5) * (1 - smoothstep(Math.max(0, (prog - 0.62) / 0.38)));
      const curSize = a.size + a.grow * prog;
      drawSheetFrameSmooth(ctx, a.key, a.t * a.fps, a.x, a.y, curSize, curSize, {
        rot: a.rot,
        alpha: a.alpha * env,
        blend: a.blend,
        flipX: a.flipX,
        loop: false,
        crossfade: 0.9
      });
    }

    // 3. Crisp floating readout texts with pop-in scale & smooth deceleration
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt;
      if (f.life <= 0) { floats.splice(i, 1); continue; }
      f.y += f.vy * dt;
      f.vy *= Math.exp(-2.4 * dt);

      const prog = 1 - f.life / f.maxLife;
      const pop = prog < 0.16 ? (0.65 + 0.48 * Math.sin((prog / 0.16) * (Math.PI * 0.65))) : 1.0;
      const alpha = prog > 0.65 ? Math.max(0, 1 - (prog - 0.65) / 0.35) : Math.min(1, prog * 9);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.font = "900 13px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(5, 7, 10, 0.92)";
      ctx.fillText(f.text, 1, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }

  function drawGearIcon(ctx, cx, cy, r, col) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBlueprintIcon(ctx, id, cx, cy, r, col) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.6;
    if (id === "meta_hull") {
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.85, -r * 0.45); ctx.lineTo(r * 0.7, r * 0.5); ctx.lineTo(0, r); ctx.lineTo(-r * 0.7, r * 0.5); ctx.lineTo(-r * 0.85, -r * 0.45);
      ctx.closePath(); ctx.stroke();
    } else if (id === "meta_scrap") {
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.7); ctx.lineTo(r * 0.7, r * 0.7);
      ctx.moveTo(r * 0.7, -r * 0.7); ctx.lineTo(-r * 0.7, r * 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2); ctx.fill();
    } else if (id === "meta_steam") {
      ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); ctx.stroke();
      }
    } else if (id === "meta_reroll") {
      ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0.4, Math.PI * 1.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.75); ctx.lineTo(r * 0.85, -r * 0.35); ctx.lineTo(r * 0.35, -r * 0.35); ctx.closePath(); ctx.fill();
    } else if (id === "meta_morale") {
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.9, 0, 0, r * 0.9); ctx.quadraticCurveTo(-r * 0.9, 0, 0, -r); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * 0.18, r * 0.28, 0, Math.PI * 2); ctx.fill();
    } else if (id === "meta_relic") {
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
    } else if (id === "meta_cores") {
      ctx.beginPath(); ctx.moveTo(-r * 0.65, -r * 0.75); ctx.lineTo(r * 0.65, -r * 0.75); ctx.lineTo(0, r * 0.95); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.1); ctx.lineTo(r * 0.4, -r * 0.1); ctx.stroke();
    } else {
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.78); ctx.lineTo(0, r * 0.78);
      ctx.moveTo(-r * 0.78, 0); ctx.lineTo(r * 0.78, 0); ctx.stroke();
    }
    ctx.restore();
  }

  // ========================================================================
  // SCENE 1: INTERACTIVE HANGAR POLAIRE (Menu / Base de Surface)
  // ========================================================================
  function drawHangarScene(ctx, w, h, uiOpts, dt) {
    const meta = SZ.Engine.getMeta();
    const ch = D.CHASSIS.find((c) => c.id === uiOpts.previewChassisId) || D.CHASSIS[0];
    const unlocked = !!meta.unlockedChassis[ch.id];

    if (lastHangarChassisId && lastHangarChassisId !== ch.id && Math.abs(hangarSlideX) < 4) {
      hangarSlideX = 48;
      hangarSlideVel = 0;
    }
    lastHangarChassisId = ch.id;

    // Damped spring settling for smooth crane trolley slide!
    const kSpring = 150, cDamp = 18;
    const acc = -kSpring * hangarSlideX - cDamp * hangarSlideVel;
    hangarSlideVel += acc * dt;
    hangarSlideX += hangarSlideVel * dt;
    if (Math.abs(hangarSlideX) < 0.08 && Math.abs(hangarSlideVel) < 0.08) {
      hangarSlideX = 0; hangarSlideVel = 0;
    }

    if (hasImg("bg_hangar")) drawCover(ctx, ASSETS.bg_hangar, 0, 0, w, h, 0.55);
    else { ctx.fillStyle = "#0b1117"; ctx.fillRect(0, 0, w, h); }

    ctx.save();
    SNOW.forEach((s) => {
      const drift = Math.sin(animTime * 1.4 + s.phase) * 5;
      s.x = (s.x + ((s.vx + drift) * dt) / w + 1) % 1;
      s.y = (s.y + (s.vy * dt) / h) % 0.26;
      const alpha = 0.25 + 0.18 * Math.sin(animTime * 2.1 + s.phase);
      ctx.fillStyle = `rgba(210, 236, 250, ${alpha})`;
      ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    const safe = measureSafeBounds("hud-hangar-top", "hud-hangar-bottom", 86, 178);
    const bayTop = safe.top + 8;
    const bayBot = h - safe.bot - 6;
    const bayH = Math.max(210, bayBot - bayTop);
    const cx = w * 0.5;

    if (hangarLaunchProg > 0) {
      hangarLaunchProg = Math.min(1, hangarLaunchProg + dt * 1.9);
      if (Math.random() < 20 * dt) {
        spawnFlipbook("fx_steam", cx + (Math.random() - 0.5) * 48, bayBot - 12, 54, 12, { vy: -34, alpha: 0.78, grow: 28 });
      }
      if (hangarLaunchProg >= 1) hangarLaunchProg = 0;
    }

    const dropOffset = hangarLaunchProg > 0 ? smoothstep(hangarLaunchProg) * hangarLaunchProg * (bayH * 0.92) : 0;
    const idleSwayX = Math.sin(animTime * 0.9) * 2.2;
    const idleBobY = Math.sin(animTime * 1.6) * 1.4;
    const swayX = idleSwayX + hangarSlideX;
    const swayY = dropOffset + idleBobY;
    const rigTilt = Math.max(-0.09, Math.min(0.09, -hangarSlideVel * 0.00022 + Math.cos(animTime * 0.9) * 0.008));

    const rigMaxH = Math.min(bayH * 0.88, 340);
    const rigMaxW = Math.min(w * 0.52, 210);
    const rigCenterY = bayTop + bayH * 0.50 + swayY;

    ctx.save();
    ctx.strokeStyle = "rgba(130, 146, 158, 0.65)";
    ctx.lineWidth = 2;
    const topAttachY = rigCenterY - rigMaxH * 0.44;
    ctx.beginPath();
    ctx.moveTo(cx - 26 + hangarSlideX * 0.55, Math.max(0, bayTop - 30)); ctx.lineTo(cx - 26 + swayX, topAttachY);
    ctx.moveTo(cx + 26 + hangarSlideX * 0.55, Math.max(0, bayTop - 30)); ctx.lineTo(cx + 26 + swayX, topAttachY);
    ctx.stroke();

    // Subtle atmospheric steam vent rising from Salamander/Anvil in the hangar (dt-independent)
    if (unlocked && Math.random() < 1.5 * dt) {
      spawnFlipbook("fx_steam", cx + swayX + (Math.random() - 0.5) * 28, topAttachY + 8, 34, 9, { vy: -20, alpha: 0.48, grow: 22 });
    }

    if (unlocked && ch.id === "astrolabe") {
      const p = (animTime * 0.55) % 1;
      const eased = 1 - Math.pow(1 - p, 2);
      ctx.strokeStyle = `rgba(116, 194, 222, ${(1 - p) * 0.48})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx + swayX, rigCenterY - rigMaxH * 0.14, 18 + eased * 78, 0, Math.PI * 2); ctx.stroke();
    }

    if (hasImg(ch.rigImg)) {
      const img = ASSETS[ch.rigImg];
      const sc = Math.min(rigMaxW / img.naturalWidth, rigMaxH / img.naturalHeight);
      const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      ctx.save();
      if (!unlocked) ctx.globalAlpha = 0.42;
      ctx.translate(cx + swayX, topAttachY);
      ctx.rotate(rigTilt);
      ctx.drawImage(img, -dw * 0.5, rigCenterY - topAttachY - dh * 0.5, dw, dh);
      ctx.restore();
    }

    if (!unlocked) {
      const bx = cx, by = rigCenterY;
      ctx.fillStyle = "rgba(9, 13, 17, 0.90)";
      roundRect(ctx, bx - 78, by - 26, 156, 52, 4); ctx.fill();
      ctx.strokeStyle = meta.cores >= ch.unlockCost ? "#69c97c" : "#cf8834";
      ctx.lineWidth = 1.8; ctx.stroke();
      ctx.font = "900 10px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#e8e1d3"; ctx.fillText("CHÂSSIS VERROUILLÉ", bx, by - 6);
      ctx.fillStyle = meta.cores >= ch.unlockCost ? "#69c97c" : "#f0b65a";
      ctx.fillText(`DÉBLOQUER · ${ch.unlockCost} ◆`, bx, by + 12);
    }
    ctx.restore();

    hitRegions.push({
      kind: unlocked ? "hangarNextRig" : "hangarUnlockRig",
      x: cx - rigMaxW * 0.46, y: rigCenterY - rigMaxH * 0.46, w: rigMaxW * 0.92, h: rigMaxH * 0.92
    });

    const arrY = rigCenterY - 8, arrW = 36, arrH = 54;
    const leftX = Math.max(10, cx - rigMaxW * 0.5 - 38);
    const rightX = Math.min(w - arrW - 10, cx + rigMaxW * 0.5 + 2);
    [{ x: leftX, sym: "◀", kind: "hangarPrevRig" }, { x: rightX, sym: "▶", kind: "hangarNextRig" }].forEach((a) => {
      ctx.save();
      roundRect(ctx, a.x, arrY - arrH * 0.5, arrW, arrH, 4);
      ctx.fillStyle = "rgba(13, 18, 23, 0.84)"; ctx.fill();
      ctx.strokeStyle = "#5b6d7c"; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.font = "900 15px ui-monospace, monospace";
      ctx.fillStyle = "#f0b65a"; ctx.textAlign = "center";
      ctx.fillText(a.sym, a.x + arrW * 0.5, arrY + 5);
      ctx.restore();
      hitRegions.push({ kind: a.kind, x: a.x - 6, y: arrY - arrH * 0.5 - 6, w: arrW + 12, h: arrH + 12 });
    });

    const dotY = bayTop + 6;
    D.CHASSIS.forEach((cItem, idx) => {
      const dx = cx + (idx - 1) * 18;
      ctx.fillStyle = cItem.id === ch.id ? "#f0b65a" : (meta.unlockedChassis[cItem.id] ? "#586773" : "#28323a");
      ctx.beginPath(); ctx.arc(dx, dotY, cItem.id === ch.id ? 4 : 2.8, 0, Math.PI * 2); ctx.fill();
    });

    // Pressure Gauge Hotspot (Lower-Left) with smooth needle damping
    const pCx = Math.max(46, w * 0.14), pCy = bayBot - 36;
    ctx.save();
    ctx.fillStyle = "rgba(10, 15, 20, 0.88)";
    ctx.beginPath(); ctx.arc(pCx, pCy, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#cf8834"; ctx.lineWidth = 2.2; ctx.stroke();
    const asc = meta.selectedAscension || 1;
    visPressureNeedle = damp(visPressureNeedle, asc - 1, 10, dt);
    const needleJitter = Math.sin(animTime * 9) * 0.015;
    const needleA = Math.PI * 0.8 + (visPressureNeedle / 4) * (Math.PI * 1.4) + needleJitter;
    ctx.strokeStyle = "#df5442"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(pCx, pCy); ctx.lineTo(pCx + Math.cos(needleA) * 16, pCy + Math.sin(needleA) * 16); ctx.stroke();
    ctx.fillStyle = "#f0b65a";
    ctx.beginPath(); ctx.arc(pCx, pCy, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(9, 13, 17, 0.90)";
    roundRect(ctx, pCx - 28, pCy + 16, 56, 15, 2); ctx.fill();
    ctx.font = "900 9px ui-monospace, monospace";
    ctx.fillStyle = "#f0b65a"; ctx.textAlign = "center";
    ctx.fillText(`PRES. P${asc}`, pCx, pCy + 26.5);
    ctx.restore();
    hitRegions.push({ kind: "hangarPressure", x: pCx - 30, y: pCy - 28, w: 60, h: 62 });

    // Blueprint Table Hotspot (Lower-Right)
    const bCx = Math.min(w - 46, w * 0.86), bCy = bayBot - 36;
    const canBuyAny = D.META_UPGRADES.some((u) => {
      const lv = SZ.Engine.getMetaLv(u.id);
      return lv < u.maxLv && meta.cores >= u.baseCost + lv * u.stepCost;
    });
    ctx.save();
    ctx.fillStyle = "rgba(10, 18, 28, 0.90)";
    roundRect(ctx, bCx - 25, bCy - 22, 50, 42, 4); ctx.fill();
    ctx.strokeStyle = canBuyAny ? `rgba(105, 201, 124, ${0.6 + 0.4 * Math.sin(animTime * 5)})` : "#5b6d7c";
    ctx.lineWidth = canBuyAny ? 2.2 : 1.6; ctx.stroke();
    drawSheetFrame(ctx, "fx_machinery", 0, bCx, bCy - 2, 26, 26, { rot: animTime * 0.6 });
    ctx.fillStyle = "rgba(9, 13, 17, 0.90)";
    roundRect(ctx, bCx - 28, bCy + 16, 56, 15, 2); ctx.fill();
    ctx.font = "900 9px ui-monospace, monospace";
    ctx.fillStyle = canBuyAny ? "#69c97c" : "#e8e1d3"; ctx.textAlign = "center";
    ctx.fillText("PLANS", bCx, bCy + 26.5);
    ctx.restore();
    hitRegions.push({ kind: "hangarBench", x: bCx - 30, y: bCy - 28, w: 60, h: 62 });

    updateAndDrawVFX(ctx, dt);
  }

  // ========================================================================
  // SCENE 2: INTERACTIVE BLUEPRINT DRAFTING TABLE (Permanent Plans)
  // ========================================================================
  function drawBlueprintScene(ctx, w, h, uiOpts, dt) {
    const meta = SZ.Engine.getMeta();

    if (hasImg("bg_blueprint")) drawCover(ctx, ASSETS.bg_blueprint, 0, 0, w, h, 0.5);
    else { ctx.fillStyle = "#0e2236"; ctx.fillRect(0, 0, w, h); }

    const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.22, w * 0.5, h * 0.5, h * 0.65);
    vig.addColorStop(0, "rgba(6, 14, 24, 0.08)");
    vig.addColorStop(1, "rgba(4, 9, 16, 0.55)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    const safe = measureSafeBounds("hud-bp-top", "hud-bp-bottom", 76, 118);
    const bpTop = safe.top + 18;
    const bpBot = h - safe.bot - 18;
    const bpH = Math.max(260, bpBot - bpTop);

    lastBpNodePos = {};

    D.META_UPGRADES.forEach((u) => {
      const lv = SZ.Engine.getMetaLv(u.id);
      const maxed = lv >= u.maxLv;
      const cost = u.baseCost + lv * u.stepCost;
      const canBuy = !maxed && meta.cores >= cost;
      const isSel = uiOpts.selectedBpId === u.id;

      const nx = u.bpSide === "L" ? Math.max(44, w * 0.145) : Math.min(w - 44, w * 0.855);
      const ny = bpTop + (u.bpRow / 3) * (bpH - 28) + 12;
      const ax = w * u.ax;
      const ay = bpTop + (u.ay - 0.15) * (bpH / 0.75);
      const clampedAy = Math.max(bpTop + 8, Math.min(bpBot - 8, ay));
      const kneeX = u.bpSide === "L" ? nx + (ax - nx) * 0.58 : nx - (nx - ax) * 0.58;

      lastBpNodePos[u.id] = { x: nx, y: ny };

      ctx.save();
      const lit = lv > 0;
      const lineCol = maxed ? "#69c97c" : isSel ? "#f0b65a" : lit ? "#cf8834" : "rgba(180, 210, 232, 0.45)";
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = (isSel || lit) ? 2.0 : 1.2;
      if (!lit && !isSel) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(nx, ny); ctx.lineTo(kneeX, ny); ctx.lineTo(ax, clampedAy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = lineCol;
      ctx.beginPath(); ctx.arc(ax, clampedAy, isSel ? 4.2 : 3.0, 0, Math.PI * 2); ctx.fill();

      if (lit || isSel) {
        const t = (animTime * 0.65 + u.bpRow * 0.25) % 1;
        let px, py;
        if (t < 0.5) { const u1 = t * 2; px = nx + (kneeX - nx) * u1; py = ny; }
        else { const u2 = (t - 0.5) * 2; px = kneeX + (ax - kneeX) * u2; py = ny + (clampedAy - ny) * u2; }
        ctx.fillStyle = maxed ? "#b8f7c4" : "#ffe6ad";
        ctx.beginPath(); ctx.arc(px, py, 2.6, 0, Math.PI * 2); ctx.fill();
      }

      const rad = isSel ? 23 : 20;
      if (canBuy) {
        const pulse = 0.5 + 0.5 * Math.sin(animTime * 4.8 + u.bpRow);
        ctx.strokeStyle = `rgba(105, 201, 124, ${0.45 + 0.45 * pulse})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(nx, ny, rad + 5, 0, Math.PI * 2); ctx.stroke();
      } else if (isSel) {
        ctx.strokeStyle = "#f0b65a"; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(nx, ny, rad + 4, 0, Math.PI * 2); ctx.stroke();
      }

      const grad = ctx.createRadialGradient(nx, ny - 4, 2, nx, ny, rad);
      if (maxed) { grad.addColorStop(0, "#1d3d28"); grad.addColorStop(1, "#0d1f16"); }
      else if (isSel) { grad.addColorStop(0, "#382916"); grad.addColorStop(1, "#121d2a"); }
      else if (lit) { grad.addColorStop(0, "#1d3042"); grad.addColorStop(1, "#0c1926"); }
      else { grad.addColorStop(0, "#142638"); grad.addColorStop(1, "#0a1521"); }
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(nx, ny, rad, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = maxed ? "#69c97c" : isSel ? "#f0b65a" : lit ? "#cf8834" : "#56758f";
      ctx.lineWidth = (isSel || maxed) ? 2.2 : 1.5;
      ctx.stroke();

      if (lv > 0) {
        const frac = lv / u.maxLv;
        ctx.strokeStyle = maxed ? "#7ce090" : "#f0b65a";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(nx, ny, rad - 3, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
        ctx.stroke();
      }

      const icoCol = maxed ? "#7ce090" : (isSel || lit) ? "#f0b65a" : canBuy ? "#9de8ac" : "#9dbbd1";
      drawBlueprintIcon(ctx, u.id, nx, ny, 9, icoCol);

      const lbl = `${u.short} ${lv}/${u.maxLv}`;
      ctx.font = "900 8.2px ui-monospace, monospace";
      const tw = ctx.measureText(lbl).width + 8;
      ctx.fillStyle = "rgba(7, 15, 24, 0.90)";
      roundRect(ctx, nx - tw * 0.5, ny + rad + 2, tw, 13, 2); ctx.fill();
      ctx.strokeStyle = isSel ? "#cf8834" : "#2f475e"; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = maxed ? "#69c97c" : isSel ? "#f0b65a" : canBuy ? "#a6ebb4" : "#d0e1ed";
      ctx.fillText(lbl, nx, ny + rad + 11.2);
      ctx.restore();

      hitRegions.push({
        kind: "bpNode", upgradeId: u.id,
        x: nx - rad - 10, y: ny - rad - 8, w: (rad + 10) * 2, h: (rad + 10) * 2 + 14
      });
    });

    updateAndDrawVFX(ctx, dt);
  }

  // ========================================================================
  // SCENE 3: INTERACTIVE COUPE GÉOLOGIQUE (Carved Tunnels & Sonar Map)
  // ========================================================================
  function drawMapScene(ctx, w, h, uiOpts, dt) {
    const run = SZ.Engine.getRun();
    if (!run || !run.map) return;
    const st = SZ.Engine.getStratum();

    if (hasImg("bg_map")) drawCover(ctx, ASSETS.bg_map, 0, 0, w, h, 0.5);
    else { ctx.fillStyle = "#0a1016"; ctx.fillRect(0, 0, w, h); }

    const tints = [
      "rgba(10, 24, 38, 0.36)",
      "rgba(8, 30, 36, 0.42)",
      "rgba(48, 18, 8, 0.46)",
      "rgba(6, 12, 18, 0.58)"
    ];
    ctx.fillStyle = tints[(run.stratum - 1) % 4];
    ctx.fillRect(0, 0, w, h);

    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, h * 0.65);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(3,6,9,0.58)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    const safe = measureSafeBounds("hud-map-top", "hud-map-bottom", 76, 76);
    const mapTop = safe.top + 18;
    const mapBot = h - safe.bot - 22;
    const mapH = Math.max(260, mapBot - mapTop);

    const [dMin, dMax] = st.depthRange;
    ctx.save();
    ctx.strokeStyle = "rgba(207, 136, 52, 0.32)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(14, mapTop); ctx.lineTo(14, mapBot); ctx.stroke();
    ctx.font = "800 8.5px ui-monospace, monospace";
    ctx.fillStyle = "rgba(210, 218, 224, 0.52)";
    ctx.textAlign = "left";
    for (let k = 0; k <= 6; k++) {
      const y = mapTop + (k / 6) * mapH;
      const depthVal = Math.round(dMin + (k / 6) * (dMax - dMin));
      ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(18, y); ctx.stroke();
      if (k % 2 === 0) ctx.fillText(`${depthVal}m`, 20, y + 3);
    }
    ctx.restore();

    const rows = run.map.rows;
    const coords = {};
    const usableLeft = 56, usableRight = w - 26, usableW = usableRight - usableLeft;

    rows.forEach((row, rIdx) => {
      const baseY = mapTop + (rIdx / (rows.length - 1)) * mapH;
      row.forEach((n, cIdx) => {
        const hash = Math.sin((rIdx + 1) * 37.3 + (cIdx + 1) * 91.7 + run.stratum * 19.1);
        const fracX = row.length === 1 ? 0.5
          : row.length === 2 ? (cIdx === 0 ? 0.28 : 0.72)
          : (cIdx === 0 ? 0.17 : cIdx === 1 ? 0.50 : 0.83);
        const jx = row.length === 1 ? 0 : hash * 14;
        const jy = (rIdx === 0 || rIdx === rows.length - 1) ? 0 : Math.cos(hash * 4) * 7;
        coords[n.id] = { x: usableLeft + fracX * usableW + jx, y: baseY + jy, node: n };
      });
    });

    const entryX = usableLeft + usableW * 0.5, entryY = mapTop - 16;
    rows[0].forEach((n0) => {
      const p = coords[n0.id];
      drawCarvedTunnel(ctx, entryX, entryY, p.x, p.y, n0.visited, run.map.availableIds.includes(n0.id), 0.15);
    });

    rows.forEach((row) => {
      row.forEach((n) => {
        const p1 = coords[n.id];
        n.next.forEach((nid, eIdx) => {
          const p2 = coords[nid];
          if (!p2) return;
          const isVisitedPath = n.visited && p2.node.visited;
          const isActivePath = (run.map.currentNodeId === n.id && run.map.availableIds.includes(nid));
          const bend = ((n.row + n.col + eIdx) % 2 === 0 ? 1 : -1) * 18;
          drawCarvedTunnel(ctx, p1.x, p1.y, p2.x, p2.y, isVisitedPath, isActivePath, bend);
        });
      });
    });

    const rigPos = run.map.currentNodeId && coords[run.map.currentNodeId]
      ? coords[run.map.currentNodeId]
      : { x: entryX, y: entryY + 8 };
    const sonarP = (animTime * 0.42) % 1;
    ctx.save();
    ctx.strokeStyle = `rgba(240, 182, 90, ${(1 - sonarP) * 0.36})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(rigPos.x, rigPos.y, 14 + sonarP * 120, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    const nodeNames = { drill: "FORAGE", rich: "FILON", hazard: "FAILLE", workshop: "ATELIER", camp: "CAMP", boss: "BOSS" };

    rows.forEach((row) => {
      row.forEach((n) => {
        const p = coords[n.id];
        const isAvail = run.map.availableIds.includes(n.id);
        const isCur = run.map.currentNodeId === n.id;
        const isSel = uiOpts.selectedMapNodeId === n.id;
        const isBoss = n.type === "boss";
        const rad = isBoss ? 25 : 18;

        ctx.save();
        ctx.fillStyle = "rgba(4, 7, 10, 0.85)";
        ctx.beginPath(); ctx.arc(p.x, p.y, rad + 4, 0, Math.PI * 2); ctx.fill();

        if (isAvail) {
          const pulse = 0.55 + 0.45 * Math.sin(animTime * 4.5 + n.col);
          ctx.strokeStyle = isSel ? "#69c97c" : `rgba(240, 182, 90, ${0.45 + 0.45 * pulse})`;
          ctx.lineWidth = isSel ? 2.8 : 2;
          ctx.beginPath(); ctx.arc(p.x, p.y, rad + (isSel ? 6 : 4), 0, Math.PI * 2); ctx.stroke();
        }

        const grad = ctx.createRadialGradient(p.x, p.y - 4, 2, p.x, p.y, rad);
        if (isBoss) { grad.addColorStop(0, isAvail ? "#4a1915" : "#241111"); grad.addColorStop(1, "#120808"); }
        else if (isAvail) { grad.addColorStop(0, "#2d2417"); grad.addColorStop(1, "#14181d"); }
        else if (n.visited) { grad.addColorStop(0, "#19291e"); grad.addColorStop(1, "#0d1411"); }
        else { grad.addColorStop(0, "#171f27"); grad.addColorStop(1, "#0b1015"); }
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();

        ctx.strokeStyle = isSel ? "#69c97c" : isCur ? "#69c97c" : isBoss ? "#df5442" : isAvail ? "#f0b65a" : n.visited ? "#386442" : "#3a4956";
        ctx.lineWidth = (isAvail || isBoss || isCur) ? 2 : 1.2;
        ctx.stroke();

        const icoCol = isCur ? "#69c97c" : isBoss ? "#f26b59" : isAvail ? "#f0b65a" : n.visited ? "#548a60" : "#6c7c88";
        drawMapNodeEmblem(ctx, n.type, p.x, p.y, isBoss ? 12 : 9, icoCol);

        const lbl = isBoss ? st.boss.name.slice(0, 18) : nodeNames[n.type];
        ctx.font = `800 ${isBoss ? 9.5 : 8.5}px ui-monospace, monospace`;
        ctx.textAlign = "center";
        const tw = ctx.measureText(lbl).width + 8;
        ctx.fillStyle = "rgba(7, 10, 14, 0.85)";
        roundRect(ctx, p.x - tw * 0.5, p.y + rad + 2, tw, 13, 2); ctx.fill();
        ctx.fillStyle = isSel ? "#69c97c" : isAvail ? "#f4d399" : isBoss ? "#f4968a" : n.visited ? "#69c97c" : "#7e8d98";
        ctx.fillText(lbl, p.x, p.y + rad + 11.5);
        ctx.restore();

        hitRegions.push({
          kind: "mapNode", nodeId: n.id, avail: isAvail,
          x: p.x - rad - 10, y: p.y - rad - 10, w: (rad + 10) * 2, h: (rad + 10) * 2 + 12
        });
      });
    });

    const ch = SZ.Engine.getChassis();
    const targetRx = rigPos.x + (run.map.currentNodeId ? 24 : 0);
    const targetRy = rigPos.y;
    if (!mapRigVisPos || Math.hypot(targetRx - mapRigVisPos.x, targetRy - mapRigVisPos.y) > 260) {
      mapRigVisPos = { x: targetRx, y: targetRy };
    } else {
      mapRigVisPos.x = damp(mapRigVisPos.x, targetRx, 8.5, dt);
      mapRigVisPos.y = damp(mapRigVisPos.y, targetRy, 8.5, dt);
    }
    const rx = mapRigVisPos.x;
    const ry = mapRigVisPos.y + Math.sin(animTime * 2.6) * 1.8;
    if (hasImg(ch.rigImg)) {
      const img = ASSETS[ch.rigImg];
      const sc = 36 / img.naturalHeight;
      const dw = img.naturalWidth * sc;
      ctx.save();
      ctx.shadowColor = "rgba(240, 182, 90, 0.55)"; ctx.shadowBlur = 10;
      ctx.drawImage(img, rx - dw * 0.5, ry - 18, dw, 36);
      ctx.restore();
    }

    updateAndDrawVFX(ctx, dt);
  }

  function drawCarvedTunnel(ctx, x1, y1, x2, y2, visited, active, bend) {
    const mx = (x1 + x2) * 0.5 + bend, my = (y1 + y2) * 0.5;
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(4, 7, 10, 0.88)"; ctx.lineWidth = active ? 13 : 10;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();

    ctx.strokeStyle = active ? "rgba(207, 136, 52, 0.42)" : visited ? "rgba(105, 201, 124, 0.35)" : "rgba(86, 108, 122, 0.25)";
    ctx.lineWidth = active ? 7 : 5;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();

    ctx.strokeStyle = visited ? "#69c97c" : active ? "#f0b65a" : "#24303a";
    ctx.lineWidth = active ? 2.4 : 1.6;
    if (!visited && !active) ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();

    if (active) {
      const u = (animTime * 0.65) % 1, inv = 1 - u;
      const px = inv * inv * x1 + 2 * inv * u * mx + u * u * x2;
      const py = inv * inv * y1 + 2 * inv * u * my + u * u * y2;
      ctx.fillStyle = "#ffe3a8";
      ctx.beginPath(); ctx.arc(px, py, 2.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawMapNodeEmblem(ctx, type, cx, cy, r, col) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.7;
    if (type === "drill") {
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.6); ctx.lineTo(r * 0.7, -r * 0.6); ctx.lineTo(0, r * 0.9); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.1); ctx.lineTo(r * 0.45, -r * 0.1);
      ctx.moveTo(-r * 0.25, r * 0.35); ctx.lineTo(r * 0.25, r * 0.35); ctx.stroke();
    } else if (type === "rich") {
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.45); ctx.lineTo(r * 0.35, 0); ctx.lineTo(0, r * 0.45); ctx.lineTo(-r * 0.35, 0); ctx.closePath(); ctx.fill();
    } else if (type === "hazard") {
      ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.9, r * 0.75); ctx.lineTo(-r * 0.9, r * 0.75); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.3); ctx.lineTo(0, r * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * 0.48, 1.3, 0, Math.PI * 2); ctx.fill();
    } else if (type === "workshop") {
      drawGearIcon(ctx, 0, 0, r, col);
    } else if (type === "camp") {
      ctx.beginPath(); ctx.moveTo(-r * 0.85, r * 0.7); ctx.lineTo(0, -r * 0.85); ctx.lineTo(r * 0.85, r * 0.7); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * 0.18, r * 0.25, 0, Math.PI * 2); ctx.fill();
    } else if (type === "boss") {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ========================================================================
  // SCENE 4: DRILLING 2D CUTAWAY — TRUE SPRITE ANIMATIONS & HYBRID SMALL VFX
  // ========================================================================
  function drawStratumBackground(ctx, w, h, stratumIdx, isBoss, nodeType) {
    const key = "bg_s" + stratumIdx;
    if (hasImg(key)) {
      const img = ASSETS[key];
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const dx = (w - dw) * 0.5;
      const offset = ((scrollY % dh) + dh) % dh;
      ctx.drawImage(img, dx, -offset, dw, dh);
      ctx.drawImage(img, dx, dh - offset, dw, dh);
    } else {
      const cols = ["#0a1520", "#0b1a22", "#1e120d", "#090f12"];
      ctx.fillStyle = cols[(stratumIdx - 1) % 4];
      ctx.fillRect(0, 0, w, h);
    }

    // Foreground parallax geological formations scrolling smoothly past the left & right tunnel walls!
    if (hasImg("fx_strata_props")) {
      const stratumFrames = [
        [0, 1, 0], // Strate I: Glacial crystals & frozen copper veins
        [1, 0, 1], // Strate II: Copper veins & permafrost crystals
        [3, 2, 3], // Strate III: Volcanic basalt & amber quartz
        [4, 3, 4]  // Strate IV: Bioluminescent abyssal crystals & obsidian
      ];
      const pal = stratumFrames[(stratumIdx - 1) % 4];
      const spanH = Math.max(680, h + 160);
      const parY = scrollY * 1.38;

      ctx.save();
      for (let p = 0; p < 8; p++) {
        const side = p % 2 === 0 ? -1 : 1;
        const baseY = (p / 8) * spanH;
        const py = ((baseY - parY) % spanH + spanH) % spanH - 60;
        const fIdx = (nodeType === "rich" && p % 3 === 0) ? 2 : pal[p % pal.length];
        const sz = 36 + (p % 3) * 10;
        const px = side < 0 ? 16 + (p % 2) * 8 : w - 16 - (p % 2) * 8;
        const rot = side < 0 ? 0.28 + (p % 3) * 0.08 : -0.28 - (p % 3) * 0.08;
        drawSheetFrame(ctx, "fx_strata_props", fIdx, px, py, sz, sz, {
          rot,
          flipX: side > 0,
          alpha: 0.78
        });
      }
      ctx.restore();
    }

    const bossKey = "boss_" + stratumIdx;
    if (isBoss && hasImg(bossKey)) {
      const bH = h * 0.34, bY = h - bH;
      ctx.save();
      ctx.globalAlpha = 0.72;
      drawCover(ctx, ASSETS[bossKey], 0, bY, w, bH, 0.35);
      ctx.globalAlpha = 1;
      const fade = ctx.createLinearGradient(0, bY, 0, bY + bH * 0.48);
      fade.addColorStop(0, "rgba(6, 10, 14, 0.96)");
      fade.addColorStop(1, "rgba(6, 10, 14, 0)");
      ctx.fillStyle = fade;
      ctx.fillRect(0, bY, w, bH * 0.5);
      ctx.restore();
    }

    const vig = ctx.createLinearGradient(0, 0, w, 0);
    vig.addColorStop(0, "rgba(0,0,0,0.08)");
    vig.addColorStop(0.25, "rgba(4,7,10,0.45)");
    vig.addColorStop(0.5, "rgba(4,7,10,0.58)");
    vig.addColorStop(0.75, "rgba(4,7,10,0.45)");
    vig.addColorStop(1, "rgba(0,0,0,0.08)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  // Animated Painted Mechanical Props Inside All 14 Decks (rotational inertia + bespoke sprites!)
  function drawDeckAnimatedMachinery(ctx, dk, i, dx, dy, barW, deckH, isFlooded, dt) {
    if (isFlooded) {
      deckSpinVel[i] = damp(deckSpinVel[i], 0, 5, dt);
      return;
    }
    const targetVel = dk.steam > 0 ? (1.9 + dk.steam * 1.55) : (drillPulse > 0.05 ? 3.8 : 0.28);
    deckSpinVel[i] = damp(deckSpinVel[i], targetVel, 5.5, dt);
    deckSpinPhase[i] += deckSpinVel[i] * dt;
    const ph = deckSpinPhase[i];
    const id = dk.id;
    const midY = dy + deckH * 0.56;

    if (id === "drive") {
      const gx = dx + barW * 0.54;
      drawSheetFrame(ctx, "fx_machinery", 0, gx, midY, 34, 34, { rot: ph, alpha: 0.92 });
      drawSheetFrame(ctx, "fx_machinery", 0, gx + 24, midY - 10, 20, 20, { rot: -ph * 1.65, alpha: 0.86 });
      // Brass pressure gauge trembling with steam torque
      const gJit = visSteam[i] > 0.1 ? Math.sin(animTime * 22 + i) * 0.05 : 0;
      drawSheetFrame(ctx, "fx_deck_props", 5, dx + barW * 0.86, midY + 4, 22, 22, { rot: gJit, alpha: 0.88 });
      if (dk.steam >= 2 && Math.random() < 1.6 * dt) {
        spawnFlipbook("fx_steam", gx - 16, dy + deckH * 0.4, 28, 11, { vy: -16, alpha: 0.6, grow: 20 });
      }
    } else if (id === "boiler") {
      const fx = dx + barW * 0.28;
      const fy = dy + deckH * 0.84;
      const pulse = 0.78 + 0.22 * Math.sin(animTime * 6 + i);
      drawSheetFrame(ctx, "fx_machinery", 3, fx, fy - 4, 24, 24, { alpha: 0.82 * pulse, blend: "lighter" });
      const fSize = 24 + visSteam[i] * 7;
      const fPhase = animTime * (7 + visSteam[i] * 3.5) + i * 2;
      drawSheetFrameSmooth(ctx, "fx_flames", fPhase, fx, fy + 2, fSize, fSize, { alpha: 0.92, blend: "lighter" });
      drawSheetFrame(ctx, "fx_machinery", 2, dx + barW * 0.66, midY + 2, 20, 20, { rot: ph * 0.65, alpha: 0.88 });
      drawSheetFrame(ctx, "fx_deck_props", 5, dx + barW * 0.86, midY, 22, 22, { rot: Math.sin(animTime * 14) * 0.04, alpha: 0.9 });
    } else if (id === "overcharge") {
      const cx = dx + barW * 0.48;
      const glow = 0.72 + 0.22 * Math.sin(animTime * 7 + i);
      drawSheetFrame(ctx, "fx_machinery", 3, cx, midY + 6, 26, 26, { alpha: glow, blend: "lighter" });
      // Painted Copper Tesla Arc Coil pulsing & sparking when hot!
      const tx = dx + barW * 0.76;
      drawSheetFrame(ctx, "fx_deck_props", 3, tx, dy + deckH * 0.90, 26, 32, { anchorY: 0.95, alpha: 0.94 });
      if (visTemp[i] >= 44 || visSteam[i] > 0.1) {
        const fPhase = animTime * 11.5 + i;
        drawSheetFrameSmooth(ctx, "fx_flames", fPhase, cx, dy + deckH * 0.88, 34, 34, { alpha: 0.92, blend: "lighter" });
        if (Math.random() < 2.5 * dt) {
          spawnFlipbook("fx_electric", tx, dy + deckH * 0.34, 28, 16, { blend: "lighter" });
        }
      }
    } else if (id === "turbine") {
      drawSheetFrame(ctx, "fx_machinery", 1, dx + barW * 0.48, midY, 34, 34, { rot: ph * 1.4, alpha: 0.92 });
      drawSheetFrame(ctx, "fx_machinery", 0, dx + barW * 0.74, midY + 4, 22, 22, { rot: -ph, alpha: 0.85 });
    } else if (id === "cryo") {
      drawSheetFrame(ctx, "fx_machinery", 1, dx + barW * 0.30, midY, 32, 32, { rot: -ph * 1.2, alpha: 0.90 });
      const cryoScale = 22 + Math.sin(animTime * 3.5) * 2.8;
      drawSheetFrame(ctx, "fx_machinery", 5, dx + barW * 0.66, midY, cryoScale, cryoScale, { alpha: 0.62 + Math.min(0.35, visSteam[i] * 0.25) });
    } else if (id === "sonar") {
      const sx = dx + barW * 0.55;
      drawSheetFrame(ctx, "fx_machinery", 4, sx, midY - 2, 30, 30, { rot: ph * 0.85, alpha: 0.72 + Math.min(0.25, visSteam[i] * 0.2) });
      if (dk.steam > 0) {
        const rp = (animTime * 0.9 + i * 0.3) % 1;
        ctx.save();
        ctx.strokeStyle = `rgba(105, 201, 124, ${(1 - rp) * 0.55})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(sx, midY - 2, 10 + rp * 26, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    } else if (id === "relay") {
      const sx = dx + barW * 0.46;
      drawSheetFrame(ctx, "fx_machinery", 4, sx, midY - 2, 26, 26, { rot: ph * 0.85, alpha: 0.85 });
      const tx = dx + barW * 0.76;
      drawSheetFrame(ctx, "fx_deck_props", 3, tx, dy + deckH * 0.90, 24, 30, { anchorY: 0.95, alpha: 0.92 });
      if (Math.random() < (dk.steam > 0 ? 2.4 : 0.7) * dt) {
        spawnFlipbook("fx_electric", tx, dy + deckH * 0.35, 24, 16, { blend: "lighter" });
      }
    } else if (id === "pump" || id === "airlock") {
      drawSheetFrame(ctx, "fx_machinery", 2, dx + barW * 0.56, midY, 24, 24, { rot: ph * 0.85, alpha: 0.90 });
      drawSheetFrame(ctx, "fx_deck_props", 5, dx + barW * 0.82, midY, 22, 22, { rot: Math.sin(animTime * 10 + i) * (dk.steam > 0 ? 0.06 : 0.01), alpha: 0.88 });
      if (dk.steam > 0 && Math.random() < 2.2 * dt) {
        spawnSpriteDebris("fx_water_ice", 2, dx + barW * 0.45, dy + deckH * 0.7, 14, (Math.random() - 0.5) * 14, -26, { g: -12, life: 0.7, vrot: 0.5 });
      }
    } else if (id === "extractor" || id === "workshop") {
      drawSheetFrame(ctx, "fx_machinery", 0, dx + barW * 0.46, midY + 2, 26, 26, { rot: ph, alpha: 0.88 });
      // Reciprocating Hydraulic Ore-Crusher / Forging Ram!
      const stroke = Math.pow(0.5 + 0.5 * Math.sin(ph * 1.4), 2.5);
      const ramY = dy + 16 + stroke * (deckH * 0.24);
      drawSheetFrame(ctx, "fx_deck_props", 4, dx + barW * 0.74, ramY, 26, 30, { anchorY: 0.15, alpha: 0.94 });
      if (dk.steam > 0 && stroke > 0.88 && Math.random() < 6.0 * dt) {
        spawnFlipbook("fx_sparks", dx + barW * 0.74, dy + deckH - 8, 28, 16, { blend: "lighter" });
      }
    } else if (id === "quarters") {
      // Swinging Painted Brass Cabin Lantern + Warm Tungsten Halo!
      const swing = Math.sin(animTime * 1.7 + i) * 0.14;
      const lx = dx + barW * 0.68;
      const ly = dy + 13;
      const glowX = lx + Math.sin(swing) * 16;
      const glowY = ly + 17;
      const g = ctx.createRadialGradient(glowX, glowY, 2, glowX, glowY, 28);
      g.addColorStop(0, `rgba(255, 206, 128, ${0.32 + 0.08 * Math.sin(animTime * 3.1)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(dx, dy, barW, deckH);
      drawSheetFrame(ctx, "fx_deck_props", 0, lx, ly, 24, 28, { anchorY: 0.08, rot: -swing, alpha: 0.94 });
    } else if (id === "greenhouse") {
      // Painted Brass & Glass Polar Terrarium Dome + Floating Bio-Spores!
      const warmOk = dk.temp >= 20 && dk.temp <= 75;
      const tx = dx + barW * 0.66;
      const ty = dy + deckH * 0.90;
      const breath = 1 + Math.sin(animTime * 2.2) * 0.025;
      if (warmOk) {
        const gg = ctx.createRadialGradient(tx, ty - 14, 3, tx, ty - 14, 30);
        gg.addColorStop(0, "rgba(115, 232, 138, 0.28)");
        gg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gg; ctx.fillRect(dx, dy, barW, deckH);
      }
      drawSheetFrame(ctx, "fx_deck_props", 1, tx, ty, 32 * breath, 32 * breath, { anchorY: 0.96, alpha: warmOk ? 0.95 : 0.65 });
      if (warmOk) {
        ctx.save();
        for (let s = 0; s < 6; s++) {
          const px = dx + 18 + ((s * 43 + animTime * 7 + Math.sin(animTime * 1.8 + s) * 6) % Math.max(40, barW - 28));
          const py = dy + deckH - 8 - ((animTime * 10 + s * 17) % Math.max(18, deckH - 22));
          ctx.fillStyle = `rgba(155, 236, 165, ${0.42 + 0.3 * Math.sin(animTime * 4 + s)})`;
          ctx.beginPath(); ctx.arc(px, py, 1.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    } else if (id === "infirmary") {
      // Painted Copper Medical Vitals Monitor + Live ECG Pulse!
      const gx = dx + barW * 0.66;
      drawSheetFrame(ctx, "fx_deck_props", 2, gx, midY, 28, 28, { alpha: 0.92 });
      ctx.save();
      const mx = gx - 11, mw = 22, my = midY;
      ctx.strokeStyle = dk.steam > 0 ? "rgba(128, 245, 160, 0.95)" : "rgba(105, 201, 124, 0.65)";
      ctx.lineWidth = 1.3;
      const phase = (animTime * (dk.steam > 0 ? 1.8 : 0.9)) % 1;
      ctx.beginPath();
      for (let k = 0; k <= 14; k++) {
        const u = k / 14;
        const d = Math.abs(u - phase);
        const spike = d < 0.10 ? -Math.sin((1 - d / 0.10) * Math.PI) * 5.5 : d < 0.18 ? 2.0 : 0;
        const px = mx + u * mw;
        const py = my + spike;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // Smooth 60 FPS Dual-Layer Fluid Flood Water (Spring-Damper Sloshing + Seamless Caustics + Specular Meniscus)
  function drawFloodWater(ctx, i, dx, dy, rigW, barW, deckH, dk, dt) {
    // Detect water level changes to inject natural slosh & wave agitation impulses
    if (dk.water !== waterLastLevel[i]) {
      const dir = dk.water > waterLastLevel[i] ? 1 : -1;
      waterSloshVel[i] += dir * (i % 2 === 0 ? 19 : -19);
      waterSurge[i] = Math.min(1.7, waterSurge[i] + 0.95);
      waterLastLevel[i] = dk.water;
    }

    // Couple rig plunge & seismic shocks into liquid inertia
    if (Math.abs(rigPlungeVel) > 3 || shakeTime > 0) {
      const shock = Math.abs(rigPlungeVel) * 0.28 + (shakeTime > 0 ? shakeMag * 3.8 : 0);
      waterSloshVel[i] += Math.sin(animTime * 8.5 + i * 1.9) * shock * dt;
      waterSurge[i] = Math.min(1.6, waterSurge[i] + shock * 0.018 * dt);
    }

    // Spring-damper horizontal slosh tilt + smooth wave chop decay
    const sloshAccel = -14.5 * waterSloshTilt[i] - 2.4 * waterSloshVel[i];
    waterSloshVel[i] += sloshAccel * dt;
    waterSloshTilt[i] = Math.max(-6.5, Math.min(6.5, waterSloshTilt[i] + waterSloshVel[i] * dt));
    waterSurge[i] = damp(waterSurge[i], 0, 1.75, dt);

    if (visWaterFrac[i] <= 0.012) return;

    const fade = Math.min(1, visWaterFrac[i] * 4.5);
    const floorY = dy + deckH;
    const baseY = dy + deckH * (1 - visWaterFrac[i]);
    const maxAmp = Math.min(5.2, Math.max(1.4, (floorY - baseY) * 0.32));
    const amp = Math.min(maxAmp, 1.55 + visWaterFrac[i] * 1.35 + waterSurge[i] * 1.95);
    const tilt = waterSloshTilt[i] * Math.min(1, visWaterFrac[i] * 2.5);
    const segs = 36;
    const stepX = rigW / segs;

    // Continuous 60 FPS multi-harmonic travelling surface wave curves (zero frame-snapping!)
    const frontPts = new Array(segs + 1);
    const backPts = new Array(segs + 1);
    const t = animTime;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const x = dx + s * stepX;
      const fWave =
        0.56 * Math.sin(u * 10.2 - t * 2.85 + i * 1.3) +
        0.29 * Math.sin(u * 17.6 + t * 2.05 + i * 2.2) +
        0.15 * Math.sin(u * 28.0 - t * 4.25 + i * 0.7);
      const bWave =
        0.62 * Math.sin(u * 8.6 + t * 1.90 + i * 2.7) +
        0.38 * Math.sin(u * 15.0 - t * 2.55 + i * 0.9);
      frontPts[s] = {
        x,
        y: Math.min(floorY - 1, Math.max(dy + 2, baseY + tilt * (u - 0.5) + amp * fWave)),
        crest: -fWave
      };
      backPts[s] = {
        x,
        y: Math.min(floorY - 1, Math.max(dy + 2, baseY - 1.9 - tilt * 0.42 * (u - 0.5) + amp * 0.76 * bWave))
      };
    }

    // 1. BACK DEPTH WAVE (counter-travelling darker marine layer for 2.5D tank depth)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(dx, floorY);
    for (let s = 0; s <= segs; s++) ctx.lineTo(backPts[s].x, backPts[s].y);
    ctx.lineTo(dx + rigW, floorY);
    ctx.closePath();
    const bgGrad = ctx.createLinearGradient(0, baseY - amp - 4, 0, floorY);
    bgGrad.addColorStop(0, `rgba(14, 72, 94, ${0.44 * fade})`);
    bgGrad.addColorStop(1, `rgba(6, 26, 38, ${0.58 * fade})`);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Subtle back waterline sheen
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      if (s === 0) ctx.moveTo(backPts[s].x, backPts[s].y);
      else ctx.lineTo(backPts[s].x, backPts[s].y);
    }
    ctx.strokeStyle = `rgba(110, 200, 224, ${0.24 * fade})`;
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();

    // 2. FRONT LIQUID VOLUME (clipped smoothly to exact front wave — zero straight horizontal seam!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(dx, floorY);
    for (let s = 0; s <= segs; s++) ctx.lineTo(frontPts[s].x, frontPts[s].y);
    ctx.lineTo(dx + rigW, floorY);
    ctx.closePath();
    ctx.clip();

    const fgGrad = ctx.createLinearGradient(0, baseY - amp, 0, floorY);
    fgGrad.addColorStop(0, `rgba(42, 152, 182, ${0.44 * fade})`);
    fgGrad.addColorStop(0.32, `rgba(18, 86, 112, ${0.58 * fade})`);
    fgGrad.addColorStop(1, `rgba(7, 30, 44, ${0.76 * fade})`);
    ctx.fillStyle = fgGrad;
    ctx.fillRect(dx, dy, rigW, deckH);

    // Dual-layer seamless scrolling Voronoi underwater caustics (60 FPS smooth refraction!)
    if (hasImg("fx_water_wave")) {
      const cImg = ASSETS.fx_water_wave;
      const tileW = 240;
      const tileH = Math.max(28, Math.min(64, (floorY - baseY) * 1.15));
      const waterTop = baseY - amp - 2;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Primary caustic drift (left -> right)
      const shift1 = ((t * 22 + i * 53) % tileW + tileW) % tileW;
      ctx.globalAlpha = (0.28 + 0.05 * Math.sin(t * 2.2 + i)) * fade;
      for (let tx = dx - shift1; tx < dx + rigW; tx += tileW) {
        ctx.drawImage(cImg, tx, waterTop, tileW, tileH);
      }

      // Secondary interference caustic drift (right -> left, softer & deeper)
      const shift2 = ((-t * 14 + i * 97) % tileW + tileW) % tileW;
      ctx.globalAlpha = 0.14 * fade;
      for (let tx = dx - shift2; tx < dx + rigW; tx += tileW) {
        ctx.drawImage(cImg, tx, waterTop + 5, tileW, tileH * 0.92);
      }
      ctx.restore();
    }

    // Subtle suspended underwater light motes drifting gently with the current
    const waterSpan = Math.max(6, floorY - baseY - 4);
    ctx.fillStyle = `rgba(182, 240, 255, ${0.28 * fade})`;
    for (let m = 0; m < 7; m++) {
      const mx = dx + ((m * 47 + t * (10 + (m % 3) * 4) + i * 29) % rigW);
      const my = baseY + 4 + ((m * 19 + Math.sin(t * 1.6 + m * 1.4) * 4 + waterSpan) % waterSpan);
      ctx.beginPath();
      ctx.arc(mx, my, 0.9 + (m % 2) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. LUMINOUS SURFACE MENISCUS, SPECULAR WATERLINE & ORGANIC CREST FOAM
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Soft glowing sub-surface cyan halo
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      if (s === 0) ctx.moveTo(frontPts[s].x, frontPts[s].y + 1.2);
      else ctx.lineTo(frontPts[s].x, frontPts[s].y + 1.2);
    }
    ctx.strokeStyle = `rgba(104, 212, 238, ${0.26 * fade})`;
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // Crisp bright ice-cyan specular meniscus hugging the exact wave curve
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      if (s === 0) ctx.moveTo(frontPts[s].x, frontPts[s].y);
      else ctx.lineTo(frontPts[s].x, frontPts[s].y);
    }
    ctx.strokeStyle = `rgba(214, 248, 255, ${0.88 * fade})`;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    // Soft crest foam caps forming organically on wave peaks
    ctx.strokeStyle = `rgba(240, 253, 255, ${0.72 * fade})`;
    ctx.lineWidth = 2.1;
    for (let s = 1; s < segs; s++) {
      if (frontPts[s].crest > 0.34) {
        ctx.beginPath();
        ctx.moveTo(frontPts[s - 1].x, frontPts[s - 1].y - 0.3);
        ctx.lineTo(frontPts[s].x, frontPts[s].y - 0.5);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 4. WATERLINE-BOUNDED RISING PAINTED BUBBLES (pop cleanly at the surface!)
    const waterDepthPx = floorY - baseY;
    if (dk.water > 0 && waterDepthPx > 10 && Math.random() < (2.4 * dk.water + waterSurge[i] * 2.5) * dt) {
      const vy = -(18 + Math.random() * 14);
      const travelLife = Math.min(0.95, Math.max(0.22, (waterDepthPx - 5) / Math.abs(vy)));
      spawnSpriteDebris(
        "fx_water_ice", 2,
        dx + 14 + Math.random() * (barW - 18),
        floorY - 3,
        8 + Math.random() * 6,
        (Math.random() - 0.5) * 9 + waterSloshVel[i] * 0.4,
        vy,
        { g: -4, life: travelLife, vrot: 0.35, alpha: 0.78 }
      );
    }

    // 5. WET WATERLINE SHORT-CIRCUIT ELECTRIC ARCS ON FLOODED DECKS (>= 2 WATER)
    if (dk.water >= 2 && Math.random() < 2.2 * dt) {
      spawnFlipbook(
        "fx_electric",
        dx + 26 + Math.random() * (barW - 40),
        Math.max(dy + 12, Math.min(floorY - 8, baseY + (Math.random() - 0.5) * 10)),
        32 + Math.random() * 14,
        16,
        { blend: "lighter", rot: (Math.random() - 0.5) * 0.8 }
      );
    }
  }

  // Minimalist, static vector glyph for calm pre-turn threat clarity
  function drawThreatGlyph(ctx, kind, mit, cx, cy, col) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (mit) {
      // Crisp checkmark
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-4, 0.2);
      ctx.lineTo(-1.1, 3.1);
      ctx.lineTo(4.2, -3.0);
      ctx.stroke();
    } else if (kind === "ice") {
      // Crisp 6-ray arctic snowflake
      ctx.lineWidth = 1.3;
      for (let a = 0; a < 3; a++) {
        const ang = (a * Math.PI) / 3;
        const c = Math.cos(ang), s = Math.sin(ang);
        ctx.beginPath();
        ctx.moveTo(-c * 4.5, -s * 4.5);
        ctx.lineTo(c * 4.5, s * 4.5);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === "water") {
      // Crisp water droplet
      ctx.beginPath();
      ctx.moveTo(0, -4.6);
      ctx.bezierCurveTo(3.4, -0.4, 3.9, 2.2, 0, 4.4);
      ctx.bezierCurveTo(-3.9, 2.2, -3.4, -0.4, 0, -4.6);
      ctx.closePath();
      ctx.fill();
    } else if (kind === "heat") {
      // Crisp stylized flame
      ctx.beginPath();
      ctx.moveTo(0, -4.8);
      ctx.bezierCurveTo(3.6, -1.6, 4.2, 2.2, 0, 4.4);
      ctx.bezierCurveTo(-4.2, 2.2, -3.6, -1.2, -1.0, -2.8);
      ctx.quadraticCurveTo(-0.5, -0.8, 0, -4.8);
      ctx.closePath();
      ctx.fill();
    } else if (kind === "hard") {
      // Crisp faceted hard-rock wedge
      ctx.beginPath();
      ctx.moveTo(0, -4.4);
      ctx.lineTo(4.4, -1.2);
      ctx.lineTo(3.1, 3.9);
      ctx.lineTo(-3.1, 3.9);
      ctx.lineTo(-4.4, -1.2);
      ctx.closePath();
      ctx.fill();
    } else {
      // Crisp hull warning triangle with exclamation mark
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(0, -4.4);
      ctx.lineTo(4.6, 3.6);
      ctx.lineTo(-4.6, 3.6);
      ctx.closePath();
      ctx.stroke();
      ctx.fillRect(-0.7, -1.5, 1.4, 2.6);
      ctx.fillRect(-0.7, 1.8, 1.4, 1.1);
    }
    ctx.restore();
  }

  // Calm, Unified, Arrow-Linked Tactical Threat Telegraph (zero pre-turn jitter/spin!)
  function drawThreatTelegraph(ctx, dx, dy, deckH, threats, deckIdx) {
    const th = threats[0];
    const mit = th.mitigatedPct >= 95;
    const bw = Math.min(44, Math.max(36, dx - 12));
    const bh = 30;
    const tipX = dx - 6.5;
    const bx = Math.max(2, tipX - bw - 4.5);
    const cy = dy + deckH * 0.5;
    const by = cy - bh * 0.5;
    const r = 4;

    const palette = mit
      ? { bg: "rgba(15, 38, 23, 0.94)", bd: "#69c97c", glyph: "#9be8aa", txt: "#b7f4c2" }
      : th.kind === "ice"
        ? { bg: "rgba(12, 33, 47, 0.94)", bd: "#7dd4f0", glyph: "#a8e8ff", txt: "#eefaff" }
        : th.kind === "water"
          ? { bg: "rgba(10, 35, 48, 0.94)", bd: "#5ebad9", glyph: "#8ce0fa", txt: "#eefaff" }
          : th.kind === "heat" || th.kind === "hard"
            ? { bg: "rgba(48, 25, 12, 0.94)", bd: "#eea648", glyph: "#ffd187", txt: "#fff4e0" }
            : { bg: "rgba(54, 17, 15, 0.94)", bd: "#e65947", glyph: "#ff9b8e", txt: "#fff0ee" };

    ctx.save();
    // Clean drop shadow so badge stands out sharply over dark rock & parallax crystals
    ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 2;

    // Unified rounded plate + crisp right-pointing connector arrow touching the hull rail
    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    ctx.lineTo(bx + bw - r, by);
    ctx.arcTo(bx + bw, by, bx + bw, by + r, r);
    ctx.lineTo(bx + bw, cy - 4.5);
    ctx.lineTo(tipX, cy);
    ctx.lineTo(bx + bw, cy + 4.5);
    ctx.lineTo(bx + bw, by + bh - r);
    ctx.arcTo(bx + bw, by + bh, bx + bw - r, by + bh, r);
    ctx.lineTo(bx + r, by + bh);
    ctx.arcTo(bx, by + bh, bx, by + bh - r, r);
    ctx.lineTo(bx, by + r);
    ctx.arcTo(bx, by, bx + r, by, r);
    ctx.closePath();

    ctx.fillStyle = palette.bg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = palette.bd;
    ctx.lineWidth = mit ? 1.15 : 1.4;
    ctx.stroke();

    // Subtle top metallic bevel highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(bx + r, by + 1);
    ctx.lineTo(bx + bw - r, by + 1);
    ctx.stroke();

    // Crisp static vector glyph (top row)
    drawThreatGlyph(ctx, th.kind, mit, bx + bw * 0.5, by + 9.5, palette.glyph);

    // Bold high-contrast tactical readout (bottom row)
    ctx.font = "900 8.5px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = palette.txt;
    const label = mit ? "PARÉ" : th.shortTag;
    ctx.fillText(label, bx + bw * 0.5, by + 24.0, bw - 4);

    // Partial mitigation progress strip along bottom edge (0% < mit < 95%)
    if (!mit && th.mitigatedPct > 0) {
      const mFrac = Math.min(1, th.mitigatedPct / 100);
      const barPad = 3;
      const barW = (bw - barPad * 2) * mFrac;
      ctx.fillStyle = "rgba(105, 201, 124, 0.92)";
      ctx.fillRect(bx + barPad, by + bh - 2.6, barW, 1.8);
    }

    // Subtle multi-threat count pip when > 1 threat targets this deck
    if (threats.length > 1) {
      const pw = 13, ph = 9.5;
      const px = bx + bw - pw + 2;
      const py = by - 4;
      roundRect(ctx, px, py, pw, ph, 2.5);
      ctx.fillStyle = "#141a20";
      ctx.fill();
      ctx.strokeStyle = palette.bd;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.font = "900 6.8px ui-monospace, monospace";
      ctx.fillStyle = palette.txt;
      ctx.fillText(`+${threats.length - 1}`, px + pw * 0.5, py + 7.2);
    }
    ctx.restore();

    hitRegions.push({ kind: "threatBadge", deckIdx, x: bx - 3, y: by - 4, w: (tipX - bx) + 6, h: bh + 8 });
  }

  function drawDrillScene(ctx, w, h, uiOpts, dt) {
    const run = SZ.Engine.getRun();
    const stratumIdx = run ? run.stratum : 1;
    const isBoss = !!(run && run.sector && run.sector.isBoss);
    const nodeType = run && run.sector ? run.sector.nodeType : "drill";

    // Smooth harmonic mechanical rumble (far smoother than white-noise random jitter!)
    ctx.save();
    if (shakeTime > 0) {
      const decay = smoothstep(shakeTime / Math.max(0.05, shakeDur));
      const sx = (Math.sin(animTime * 54) * 0.7 + Math.cos(animTime * 87) * 0.3) * shakeMag * decay;
      const sy = (Math.cos(animTime * 61) * 0.7 + Math.sin(animTime * 95) * 0.3) * shakeMag * decay;
      ctx.translate(sx, sy);
    }

    drawStratumBackground(ctx, w, h, stratumIdx, isBoss, nodeType);
    if (!run || run.status !== "drill") { ctx.restore(); return; }

    // Smooth hydraulic downward plunge & damped spring rebound on drill impulse
    const plungeAcc = -180 * rigPlungeY - 22 * rigPlungeVel;
    rigPlungeVel += plungeAcc * dt;
    rigPlungeY += rigPlungeVel * dt;
    if (Math.abs(rigPlungeY) < 0.05 && Math.abs(rigPlungeVel) < 0.05) { rigPlungeY = 0; rigPlungeVel = 0; }

    const preview = uiOpts.preview;
    const limit = SZ.Engine.getOverheatLimit();
    const invertedHeat = SZ.Engine.hasRelic("inverted_rivets");

    const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const visH = Math.min(h, window.innerHeight || h, vvH || h);
    const safe = measureSafeBounds("hud-top", "hud-bottom", 108, 98);
    const topSafe = safe.top + 4;
    const botSafe = safe.bot + 4;
    const availH = Math.max(260, visH - topSafe - botSafe);

    const rigW = Math.min(w - 64, 294);
    const rigX = Math.max(46, (w - rigW) * 0.5 + 10);
    const rigY = topSafe + 2 + rigPlungeY;
    const drillH = Math.min(132, Math.max(84, availH * 0.225));
    const rigH = availH - drillH - 6;

    const gap = 8;
    const deckH = (rigH - gap * 4) / 5;
    const drillY = rigY + rigH - 4;

    // 1. MULTI-LAYER CRISP DRILL HEAD:
    //    • 12-Frame Seamless 1-Way Rotating Helical Tungsten Auger (zero oscillation, razor-sharp!)
    //    • Rock-Solid Stationary Armored Collar (zero blur or jitter!)
    //    • Twin Counter-Rotating Painted Tungsten Rotary Cutter Wheels (60 FPS smooth rotation!)
    const driveDeck = run.decks.find((d) => d.id === "drive");
    const driveSteam = driveDeck ? driveDeck.steam : 0;
    const isHotDrill = driveDeck && driveDeck.temp >= 45;

    const targetDrillFps = drillPulse > 0.05 ? 36 : (driveSteam > 0 ? 12 + driveSteam * 6.5 : 6.5);
    drillFpsCur = damp(drillFpsCur, targetDrillFps, 5.2, dt);
    drillPhase = (drillPhase + dt * drillFpsCur) % 12;
    drillCutterRot += dt * (drillFpsCur * 0.22);

    ctx.save();
    const targetW = Math.min(rigW + 18, drillH * 2.15);
    const scaleHead = targetW / 420;
    const targetH = 240 * scaleHead;
    const cxHead = rigX + rigW * 0.5;
    const dyHead = drillY - 2;
    lastDrillTip = { x: cxHead, y: dyHead + targetH - 4 };

    // Subtle molten friction glow around auger tip when hot or actively drilling
    if (isHotDrill || drillPulse > 0.05) {
      const glowI = drillPulse > 0.05 ? 0.56 * Math.min(1, drillPulse + 0.35) : 0.24 + 0.10 * Math.sin(animTime * 4);
      const dg = ctx.createRadialGradient(lastDrillTip.x, lastDrillTip.y - 16 * scaleHead, 4, lastDrillTip.x, lastDrillTip.y - 16 * scaleHead, targetW * 0.42);
      dg.addColorStop(0, `rgba(255, 166, 56, ${glowI})`);
      dg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = dg;
      ctx.fillRect(cxHead - targetW * 0.5, dyHead, targetW, targetH + 14);
    }

    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 14;

    // Layer A: 12-Frame Seamless Rotating Helical Tungsten Auger Cone
    const augerW = 220 * scaleHead;
    const augerH = 128 * scaleHead;
    const augerVibX = drillPulse > 0.05 ? Math.sin(animTime * 88) * 1.1 * Math.min(1, drillPulse) : 0;
    const augerY = dyHead + 114 * scaleHead;
    // With 12 crisp frames, light crossfade only at slow speed keeps teeth razor-sharp!
    const augerBlend = drillFpsCur < 14 ? 0.38 : 0.0;
    drawSheetFrameSmooth(ctx, "drill_auger", drillPhase, cxHead + augerVibX, augerY, augerW, augerH, {
      anchorX: 0.5, anchorY: 0.0, crossfade: augerBlend
    });

    // Layer B: Stationary Armored Collar + Hydraulic Side Pistons
    if (hasImg("drill_collar")) {
      const collarH = 146 * scaleHead;
      ctx.drawImage(ASSETS.drill_collar, cxHead - targetW * 0.5, dyHead, targetW, collarH);
    }
    ctx.shadowBlur = 0;

    // Layer C: Twin Counter-Rotating Painted Tungsten Cutter Wheels on Collar Lip!
    if (hasImg("fx_strata_props")) {
      const cutterSz = 48 * scaleHead;
      const cutterY = dyHead + 115 * scaleHead;
      const leftCutX = cxHead - 84 * scaleHead;
      const rightCutX = cxHead + 84 * scaleHead;
      drawSheetFrame(ctx, "fx_strata_props", 5, leftCutX, cutterY, cutterSz, cutterSz, { rot: drillCutterRot });
      drawSheetFrame(ctx, "fx_strata_props", 5, rightCutX, cutterY, cutterSz, cutterSz, { rot: -drillCutterRot, flipX: true });
    }

    // Collar side exhaust steam puffs when powered or hot!
    if ((driveSteam > 0 || drillPulse > 0.05) && Math.random() < (drillPulse > 0.05 ? 7 : 1.4 * driveSteam) * dt) {
      const side = Math.random() < 0.5 ? -1 : 1;
      spawnFlipbook("fx_steam", cxHead + side * (112 * scaleHead), dyHead + 68 * scaleHead, 30, 12, {
        vx: side * 26, vy: -12, alpha: 0.56, grow: 22
      });
    }

    // Live grinding sparks & stratum-matched rock chips flying cleanly off the rotating teeth!
    if (drillPulse > 0.05 && Math.random() < 20 * dt) {
      const debrisF = stratumIdx <= 2 ? 0 : (stratumIdx === 3 ? 1 : 2);
      const side = Math.random() < 0.5 ? -1 : 1;
      spawnSpriteDebris("fx_debris_dmg", debrisF, lastDrillTip.x + side * 12, lastDrillTip.y - 6, 11 + Math.random() * 8, side * (38 + Math.random() * 75), -(48 + Math.random() * 68), { g: 245, life: 0.52 });
      if (Math.random() < 0.65) spawnFlipbook("fx_sparks", lastDrillTip.x + (Math.random() - 0.5) * 28, lastDrillTip.y - 8, 34, 16, { blend: "lighter" });
    } else if (driveSteam > 0 && Math.random() < 2.8 * driveSteam * dt) {
      spawnFlipbook("fx_sparks", lastDrillTip.x + (Math.random() - 0.5) * 22, lastDrillTip.y - 10, 26, 16, { blend: "lighter" });
    }
    ctx.restore();

    // 2. OUTER ARMORED RIG CHASSIS FRAME + COPPER THERMAL PIPE
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.88)";
    ctx.shadowBlur = 22;
    roundRect(ctx, rigX - 7, rigY - 5, rigW + 14, rigH + 10, 6);
    const frameGrad = ctx.createLinearGradient(rigX - 7, rigY, rigX + rigW + 7, rigY);
    frameGrad.addColorStop(0, "#3f4c57");
    frameGrad.addColorStop(0.08, "#1e252c");
    frameGrad.addColorStop(0.92, "#181e24");
    frameGrad.addColorStop(1, "#3f4c57");
    ctx.fillStyle = frameGrad; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = impactFlash > 0 ? "#df5442" : "#5d6e7b";
    ctx.lineWidth = impactFlash > 0 ? 2.4 : 1.4;
    ctx.stroke();

    const pipeX = rigX - 3.5;
    ctx.strokeStyle = invertedHeat ? "#df5442" : "#cf8834";
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(pipeX, rigY + 10); ctx.lineTo(pipeX, rigY + rigH - 10); ctx.stroke();
    // Dual smooth thermal beads gliding along the vertical copper pipe
    for (let b = 0; b < 2; b++) {
      const tFrac = (animTime * 0.42 + b * 0.5) % 1;
      const beadY = invertedHeat ? rigY + 12 + tFrac * (rigH - 24) : rigY + rigH - 12 - tFrac * (rigH - 24);
      ctx.fillStyle = "#ffe099";
      ctx.beginPath(); ctx.arc(pipeX, beadY, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    const deckThreats = [[], [], [], [], []];
    lastActiveThreats = [];
    if (preview && preview.threatOutcomes) {
      preview.threatOutcomes.forEach((out) => {
        (out.targets || []).forEach((ti) => {
          if (ti >= 0 && ti <= 4) deckThreats[ti].push(out);
        });
      });
      for (let ti = 0; ti < 5; ti++) {
        if (deckThreats[ti].length > 0) {
          const th0 = deckThreats[ti][0];
          lastActiveThreats.push({ deckIdx: ti, kind: th0.kind, mit: th0.mitigatedPct >= 95 });
        }
      }
    }

    const hullRatio = run.hull / Math.max(1, run.maxHull);

    // 3. RENDER ALL 5 CUTAWAY DECKS WITH ANIMATED MACHINERY & SMALL VARIED SPRITE FX
    const selCrewObj = uiOpts.selectedCrewUid ? run.crew.find((c) => c.uid === uiOpts.selectedCrewUid) : null;
    lastDeckRects = [];
    for (let i = 0; i < 5; i++) {
      const dk = run.decks[i];
      const def = D.DECKS[dk.id];
      const rep = preview && preview.deckReports ? preview.deckReports[i] : null;
      const dx = rigX;
      const dy = rigY + i * (deckH + gap);
      lastDeckRects.push({ x: dx, y: dy, w: rigW, h: deckH });

      const isSelDeck = uiOpts.selectedDeckIdx === i;
      const isCrewTargetHint = !!selCrewObj && selCrewObj.deckIdx !== i;
      const isRoleMatchHint = isCrewTargetHint && def.preferredRole === selCrewObj.role;
      const nextTemp = rep ? rep.nextTemp : dk.temp;
      const isOverheat = dk.temp >= limit - 10 || nextTemp >= limit;
      const isFrozen = dk.temp < 0;
      const isFlooded = rep && rep.status === "flooded";

      // Smoothly interpolate visual steam, temperature & water height (zero abrupt pops!)
      visSteam[i] = damp(visSteam[i], dk.steam, 8.5, dt);
      visTemp[i] = damp(visTemp[i], dk.temp, 6.0, dt);
      const targetWaterFrac = dk.water === 0 ? 0 : dk.water === 1 ? 0.30 : dk.water === 2 ? 0.56 : 0.80;
      visWaterFrac[i] = damp(visWaterFrac[i], targetWaterFrac, 5.2, dt);
      if (deckValveFlash[i] > 0) deckValveFlash[i] = Math.max(0, deckValveFlash[i] - dt * 2.6);

      const ctrlW = 62;
      const barW = rigW - ctrlW - 9;

      ctx.save();
      roundRect(ctx, dx, dy, rigW, deckH, 4);
      ctx.clip();

      // Base painted interior with smooth tungsten dim/brighten
      if (hasImg(def.img)) {
        drawCover(ctx, ASSETS[def.img], dx, dy, rigW, deckH);
        const dimAlpha = 0.42 - Math.min(1, visSteam[i]) * 0.28;
        ctx.fillStyle = `rgba(7, 11, 15, ${dimAlpha})`;
        ctx.fillRect(dx, dy, rigW, deckH);
      } else {
        ctx.fillStyle = "#182026"; ctx.fillRect(dx, dy, rigW, deckH);
      }

      // Active tungsten room glow (smoothly warms up & breathes gently!)
      if (visSteam[i] > 0.03 && !isFlooded) {
        const flicker = 0.94 + 0.06 * Math.sin(animTime * 8.5 + i * 2.1);
        const lg = ctx.createRadialGradient(dx + barW * 0.45, dy + deckH * 0.35, 6, dx + barW * 0.45, dy + deckH * 0.5, barW * 0.65);
        lg.addColorStop(0, `rgba(240, 182, 90, ${(0.12 + visSteam[i] * 0.065) * flicker})`);
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg; ctx.fillRect(dx, dy, barW + 6, deckH);
      }

      // Brief warm golden flash when steam valve toggles
      if (deckValveFlash[i] > 0) {
        ctx.fillStyle = `rgba(240, 182, 90, ${deckValveFlash[i] * 0.16})`;
        ctx.fillRect(dx, dy, rigW, deckH);
      }

      // A. REAL ANIMATED DECK MACHINERY (rotational inertia + smooth crossfaded flames!)
      drawDeckAnimatedMachinery(ctx, dk, i, dx, dy, barW, deckH, isFlooded, dt);

      // B. LOCALIZED HULL DAMAGE DECALS + OCCASIONAL SPARKS (dt-independent!)
      const dmgCount = hullRatio < 0.35 ? 3 : hullRatio < 0.62 ? 2 : hullRatio < 0.80 ? 1 : 0;
      if (dmgCount > 0 && (i >= 2 || hullRatio < 0.45)) {
        const spots = [
          { fx: 0.16, fy: 0.36, frame: 3, sz: 24 },
          { fx: 0.82, fy: 0.68, frame: 4, sz: 26 },
          { fx: 0.46, fy: 0.28, frame: 5, sz: 22 }
        ];
        for (let s = 0; s < Math.min(dmgCount, spots.length); s++) {
          const sp = spots[(s + i) % spots.length];
          const sx = dx + barW * sp.fx;
          const sy = dy + deckH * sp.fy;
          drawSheetFrame(ctx, "fx_debris_dmg", sp.frame, sx, sy, sp.sz, sp.sz, { alpha: 0.86, rot: (i + s) * 0.9 });
          if (sp.frame === 4 && Math.random() < 1.1 * dt) {
            spawnFlipbook("fx_sparks", sx, sy, 26, 15, { blend: "lighter" });
          }
        }
      }

      // C. SMOOTH 60 FPS FLUID FLOOD WATER (Dual-layer waves, spring-damper sloshing & seamless caustics!)
      drawFloodWater(ctx, i, dx, dy, rigW, barW, deckH, dk, dt);

      // D. FROST: Smooth cold fade + small varied painted icicles, crystal clusters & rime patches!
      if (visTemp[i] < 2) {
        const cold = Math.min(1, Math.max(0, (2 - visTemp[i]) / 32));
        ctx.fillStyle = `rgba(116, 194, 222, ${0.15 * cold})`;
        ctx.fillRect(dx, dy, rigW, deckH);

        const icicleSpots = [0.20, 0.52, 0.84];
        const count = visTemp[i] <= -18 ? 3 : 2;
        for (let k = 0; k < count; k++) {
          const ix = dx + barW * icicleSpots[(k + i) % 3];
          drawSheetFrame(ctx, "fx_water_ice", 3, ix, dy + 2, 24, 22, { anchorY: 0.0, alpha: 0.88 * cold, flipX: k % 2 === 1 });
        }
        drawSheetFrame(ctx, "fx_water_ice", 4, dx + barW - 14, dy + deckH - 2, 20, 22, { anchorY: 1.0, alpha: 0.82 * cold });
        drawSheetFrame(ctx, "fx_water_ice", 5, dx + 14, dy + 18, 24, 24, { alpha: 0.65 * cold, rot: i * 0.8 });
        if (visTemp[i] <= -15) {
          drawSheetFrame(ctx, "fx_water_ice", 5, dx + barW - 18, dy + 22, 20, 20, { alpha: 0.58 * cold, rot: -i });
        }
      }

      // E. OVERHEAT: Smooth thermal tint + crossfaded 6-frame flames & pressurized steam puffs!
      if (visTemp[i] >= 48 || isOverheat) {
        const hotPulse = 0.85 + 0.15 * Math.sin(animTime * 6 + i);
        const hotIntensity = isOverheat ? 0.20 * hotPulse : Math.min(0.14, Math.max(0, (visTemp[i] - 46) / 180));
        ctx.fillStyle = `rgba(240, 118, 42, ${hotIntensity})`;
        ctx.fillRect(dx, dy, rigW, deckH);

        const flameCount = isOverheat ? 3 : (visTemp[i] >= 65 ? 2 : 1);
        const flameXs = [0.22, 0.72, 0.48];
        for (let f = 0; f < flameCount; f++) {
          const fx = dx + barW * flameXs[(f + i) % 3];
          const fPhase = animTime * (9.5 + f * 1.4) + i * 2 + f * 3;
          const fSz = isOverheat ? 28 + (f % 2) * 6 : 22;
          drawSheetFrameSmooth(ctx, "fx_flames", fPhase, fx, dy + deckH - 2, fSz, fSz, {
            alpha: isOverheat ? 0.90 : 0.72,
            blend: "lighter",
            flipX: f % 2 === 1
          });
        }
        if (Math.random() < (isOverheat ? 2.6 : 1.0) * dt) {
          const side = Math.random() < 0.5 ? 1 : -1;
          spawnFlipbook(
            "fx_steam",
            side < 0 ? dx + 12 : dx + barW - 8,
            dy + deckH * (0.35 + Math.random() * 0.35),
            34,
            11,
            { vx: -side * 18, vy: -16, rot: -side * 0.7, alpha: 0.72, grow: 24 }
          );
        }
      }

      // Top-left Nameplate + Current -> Next Temperature
      ctx.fillStyle = "rgba(7, 11, 15, 0.86)";
      roundRect(ctx, dx + 3, dy + 2.5, barW, 14, 2); ctx.fill();

      ctx.font = "800 8px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = dk.lv === 2 ? "#f0b65a" : "#e8e1d3";
      ctx.fillText(`${i + 1}. ${def.short}${dk.lv === 2 ? "·" + dk.branch : ""}`, dx + 6, dy + 12);

      const tCol = nextTemp >= limit ? "#df5442" : nextTemp >= 50 ? "#f0b65a" : nextTemp < 0 ? "#74c2de" : "#a7bcc7";
      ctx.textAlign = "right";
      ctx.fillStyle = tCol;
      const wTxt = dk.water > 0 ? ` 💧${dk.water}` : "";
      ctx.fillText(`${dk.temp}°→${nextTemp}°${wTxt}`, dx + barW, dy + 12);

      // Bottom live action output pill
      if (rep && rep.chips.length > 0) {
        const outStr = rep.chips.slice(0, 3).join(" · ");
        ctx.font = "900 8px ui-monospace, monospace";
        const tw = Math.min(barW - 50, ctx.measureText(outStr).width + 9);
        const px = dx + barW - tw + 2;
        const py = dy + deckH - 15.5;
        ctx.fillStyle = isFlooded ? "rgba(16, 42, 56, 0.92)"
          : rep.status === "overheat" ? "rgba(74, 22, 18, 0.92)"
          : "rgba(9, 15, 19, 0.88)";
        roundRect(ctx, px, py, tw, 13, 2.5); ctx.fill();
        ctx.strokeStyle = isFlooded ? "#74c2de" : rep.status === "overheat" ? "#df5442" : dk.steam > 0 ? "#cf8834" : "#3a4b56";
        ctx.lineWidth = 0.9; ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillStyle = isFlooded ? "#9ce1f7" : rep.status === "overheat" ? "#ff9f94" : dk.steam > 0 ? "#9de8ac" : "#c4d0d6";
        ctx.fillText(outStr, px + tw * 0.5, py + 9.2, tw - 4);
      }

      // RIGHT-SIDE STEAM VALVE CONTROLS
      const ctrlX = dx + rigW - ctrlW - 3;
      const ctrlY = dy + 2.5;
      const ctrlH = deckH - 5;
      ctx.fillStyle = "rgba(9, 13, 17, 0.88)";
      roundRect(ctx, ctrlX, ctrlY, ctrlW, ctrlH, 3); ctx.fill();
      ctx.strokeStyle = deckValveFlash[i] > 0.1 ? "#f4cf84" : dk.steam > 0 ? "#a8702a" : "#2f3a44";
      ctx.lineWidth = deckValveFlash[i] > 0.1 ? 1.5 : 1; ctx.stroke();

      const pipSize = 8, pipGap = 3.5;
      const totalPipW = def.maxSteam * pipSize + (def.maxSteam - 1) * pipGap;
      const pipStartX = ctrlX + (ctrlW - totalPipW) * 0.5;
      for (let p = 0; p < def.maxSteam; p++) {
        ctx.fillStyle = p < dk.steam ? "#f0b65a" : "#1c242b";
        roundRect(ctx, pipStartX + p * (pipSize + pipGap), ctrlY + 4, pipSize, pipSize, 2); ctx.fill();
      }

      const btnH = Math.min(22, Math.max(16, ctrlH - 17));
      const btnY = ctrlY + ctrlH - btnH - 2.5;
      const halfW = (ctrlW - 9) * 0.5;

      ctx.fillStyle = dk.steam > 0 ? "#28323b" : "#13191e";
      roundRect(ctx, ctrlX + 3, btnY, halfW, btnH, 3); ctx.fill();
      ctx.font = "900 12.5px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = dk.steam > 0 ? "#e8e1d3" : "#445059";
      ctx.fillText("−", ctrlX + 3 + halfW * 0.5, btnY + btnH * 0.72);

      const canPlus = dk.steam < def.maxSteam && run.steamLeft > 0;
      ctx.fillStyle = canPlus ? "#422d14" : "#13191e";
      roundRect(ctx, ctrlX + 6 + halfW, btnY, halfW, btnH, 3); ctx.fill();
      ctx.fillStyle = canPlus ? "#f0b65a" : "#445059";
      ctx.fillText("+", ctrlX + 6 + halfW + halfW * 0.5, btnY + btnH * 0.72);

      ctx.restore();

      // Deck Outer Border
      ctx.save();
      roundRect(ctx, dx, dy, rigW, deckH, 4);
      ctx.strokeStyle = isSelDeck ? "#f0b65a"
        : isRoleMatchHint ? `rgba(240, 182, 90, ${0.72 + 0.28 * Math.sin(animTime * 6)})`
        : isCrewTargetHint ? `rgba(105, 201, 124, ${0.48 + 0.30 * Math.sin(animTime * 5)})`
        : isOverheat ? "#df5442"
        : dk.steam > 0 ? "#a8702a" : "#3a4650";
      ctx.lineWidth = (isSelDeck || isRoleMatchHint) ? 2.4 : isCrewTargetHint ? 1.8 : 1.2;
      ctx.stroke();

      if (isRoleMatchHint) {
        const mbW = 54, mbH = 13;
        const mbX = dx + barW - mbW + 2;
        const mbY = dy + 18;
        roundRect(ctx, mbX, mbY, mbW, mbH, 2.5);
        ctx.fillStyle = "rgba(38, 28, 12, 0.94)"; ctx.fill();
        ctx.strokeStyle = "#f0b65a"; ctx.lineWidth = 1; ctx.stroke();
        ctx.font = "900 7.6px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "#f4cf84";
        ctx.fillText("★ MÉTIER", mbX + mbW * 0.5, mbY + 9.2);
      }
      ctx.restore();

      // Left-side Calm, Minimalist, Arrow-Linked Tactical Threat Telegraph
      if (deckThreats[i].length > 0) {
        drawThreatTelegraph(ctx, dx, dy, deckH, deckThreats[i], i);
      }

      hitRegions.push({ kind: "deckBody", deckIdx: i, x: dx, y: dy, w: rigW - ctrlW - 4, h: deckH });
      hitRegions.push({ kind: "steamMinus", deckIdx: i, x: ctrlX, y: dy, w: ctrlW * 0.5, h: deckH });
      hitRegions.push({ kind: "steamPlus", deckIdx: i, x: ctrlX + ctrlW * 0.5, y: dy, w: ctrlW * 0.5, h: deckH });
    }

    // 4. FLUID 4-FRAME ANIMATED SPECIALISTS (Crossfaded Work Cycle + Organic Breathing + Move Arc!)
    const slotCounters = [0, 0, 0, 0, 0];
    run.crew.forEach((c) => {
      const i = c.deckIdx;
      const cIdx = slotCounters[i]++;
      const rect = lastDeckRects[i];
      if (!rect) return;
      const targetX = rect.x + 26 + cIdx * 40;
      const targetY = rect.y + rect.h - 2;

      if (!crewVisPos[c.uid]) crewVisPos[c.uid] = { x: targetX, y: targetY, vx: 0, vy: 0 };
      const prevX = crewVisPos[c.uid].x;
      const prevY = crewVisPos[c.uid].y;
      const lerp = 1 - Math.exp(-11 * dt);
      crewVisPos[c.uid].x += (targetX - prevX) * lerp;
      crewVisPos[c.uid].y += (targetY - prevY) * lerp;
      const moveDx = targetX - crewVisPos[c.uid].x;
      const moveDy = targetY - crewVisPos[c.uid].y;
      const moveSpeed = Math.hypot(moveDx, moveDy);

      // Subtle curved ladder arc & lean while transitioning between decks
      const arcX = Math.sin(Math.min(1, moveSpeed / 90) * Math.PI) * 10;
      const moveLean = Math.max(-0.14, Math.min(0.14, moveDx * 0.0025 + moveDy * 0.0006));
      const cx = crewVisPos[c.uid].x + arcX;
      const cy = crewVisPos[c.uid].y;
      const ch = Math.min(rect.h - 12, 46);
      const rDef = D.ROLES[c.role];
      const animKey = rDef.img + "_anim";
      const isSelCrew = uiOpts.selectedCrewUid === c.uid;
      const dk = run.decks[i];

      const isWorking = dk.steam > 0 || drillPulse > 0.05 || dk.id === "boiler";
      if (crewAnimPhase[c.uid] === undefined) crewAnimPhase[c.uid] = (cIdx * 1.3 + i * 0.7) % 4;
      const fps = drillPulse > 0.05 ? 7.2 : (isWorking ? 4.4 : 0.95);
      crewAnimPhase[c.uid] = (crewAnimPhase[c.uid] + dt * fps) % 4;
      const phaseFloat = isWorking ? crewAnimPhase[c.uid] : (Math.sin(crewAnimPhase[c.uid] * Math.PI * 0.5) * 0.5 + 0.5);
      const fIdx = Math.floor(phaseFloat) % 4;

      // Subtle anchored breathing (idle) / work-rhythm squash-stretch (feet locked at anchorY: 0.99!)
      const breathWave = Math.sin(animTime * (isWorking ? 7.5 : 2.3) + i * 1.1 + cIdx * 2.0);
      const stretchAmp = isWorking ? 0.032 : 0.016;
      const scaleY = 1 + breathWave * stretchAmp;
      const scaleX = 1 - breathWave * (stretchAmp * 0.65);

      // Sync real spark flipbook to Mechanic's welding frame (frame 2)!
      if (c.role === "mechanic" && isWorking && fIdx === 2 && crewLastFrame[c.uid] !== 2) {
        spawnFlipbook("fx_sparks", cx + 18, cy - ch * 0.45, 24, 16, { blend: "lighter" });
      }
      crewLastFrame[c.uid] = fIdx;

      ctx.save();
      if (isSelCrew) {
        const ringPulse = 0.24 + 0.12 * Math.sin(animTime * 6);
        ctx.fillStyle = `rgba(240, 182, 90, ${ringPulse})`;
        ctx.beginPath(); ctx.arc(cx, cy - ch * 0.48, ch * 0.54, 0, Math.PI * 2); ctx.fill();
      } else if (c.restedBoost > 0) {
        ctx.fillStyle = `rgba(105, 201, 124, ${0.16 + 0.09 * Math.sin(animTime * 4)})`;
        ctx.beginPath(); ctx.arc(cx, cy - ch * 0.48, ch * 0.46, 0, Math.PI * 2); ctx.fill();
      }

      if (hasImg(animKey)) {
        const meta = SHEETS[animKey];
        const img = ASSETS[animKey];
        const fw = img.naturalWidth / meta.frames;
        const fh = img.naturalHeight;
        const drawW = ch * (fw / fh);
        drawSheetFrameSmooth(ctx, animKey, phaseFloat, cx, cy, drawW, ch, {
          anchorX: meta.anchorX,
          anchorY: meta.anchorY,
          rot: moveLean,
          scaleX,
          scaleY,
          crossfade: isWorking ? 0.62 : 0.78
        });
      } else if (hasImg(rDef.img)) {
        const img = ASSETS[rDef.img];
        const sc = ch / img.naturalHeight;
        const dw = img.naturalWidth * sc;
        ctx.drawImage(img, cx - dw * 0.5, cy - ch, dw, ch);
      }

      // Fatigue sweat droplet when exhausted (>= 80%)
      if (c.fatigue >= 80) {
        const dropY = cy - ch + ((animTime * 16) % 10);
        ctx.fillStyle = "#74c2de";
        ctx.beginPath(); ctx.arc(cx + 10, dropY, 2.2, 0, Math.PI * 2); ctx.fill();
      }

      ctx.fillStyle = isSelCrew ? "#f0b65a" : "rgba(8, 12, 16, 0.90)";
      roundRect(ctx, cx - 15, cy - 10.5, 30, 10, 2); ctx.fill();
      ctx.font = "800 7.2px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = isSelCrew ? "#0d1115" : (c.fatigue >= 80 ? "#df5442" : c.restedBoost > 0 ? "#69c97c" : "#e8e1d3");
      ctx.fillText(rDef.short + (c.rank >= 2 ? "★" : ""), cx, cy - 3);
      ctx.restore();

      hitRegions.push({ kind: "crew", uid: c.uid, deckIdx: i, x: targetX - 18, y: rect.y + 2, w: 36, h: rect.h - 4 });
    });

    // 5. INTER-DECK VERTICAL INFLUENCE PILLS + REAL WATER SPLASH SPRITES ON DRIP
    if (preview && preview.deckLinks && preview.deckLinks.length > 0) {
      const byBoundary = [[], [], [], []];
      preview.deckLinks.forEach((lnk) => {
        const k = Math.min(lnk.from, lnk.to);
        if (k >= 0 && k <= 3 && Math.abs(lnk.from - lnk.to) === 1) byBoundary[k].push(lnk);
      });

      byBoundary.forEach((list, k) => {
        if (!list.length) return;
        const beamY = rigY + (k + 1) * deckH + k * gap + gap * 0.5;
        const seen = new Set();
        const unique = list.filter((x) => {
          const key = x.kind + x.label;
          if (seen.has(key)) return false;
          seen.add(key); return true;
        }).slice(0, 3);

        let curX = rigX + 10;
        unique.forEach((lnk) => {
          ctx.save();
          ctx.font = "900 7.8px ui-monospace, monospace";
          const pw = ctx.measureText(lnk.label).width + 9;
          const ph = 12.5;
          roundRect(ctx, curX, beamY - ph * 0.5, pw, ph, 3);
          const bgCol = lnk.kind === "heat" ? "#3b230f"
            : lnk.kind === "water" ? "#112f3f"
            : lnk.kind === "overcharge" ? "#4c1b10"
            : lnk.kind === "cryo" ? "#12323d" : "#16301d";
          const bdCol = lnk.kind === "heat" ? "#f0b65a"
            : lnk.kind === "water" || lnk.kind === "cryo" ? "#74c2de"
            : lnk.kind === "overcharge" ? "#ff7a45" : "#69c97c";
          ctx.fillStyle = bgCol; ctx.fill();
          ctx.strokeStyle = bdCol; ctx.lineWidth = 1.0; ctx.stroke();
          ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
          ctx.fillText(lnk.label, curX + pw * 0.5, beamY + 2.8);
          ctx.restore();

          // Small painted splash / droplet falling through grate when water drips down (dt-independent)
          if (lnk.kind === "water" && Math.random() < 3.0 * dt) {
            const dropX = rigX + 44 + Math.random() * (rigW - 120);
            spawnSpriteDebris("fx_water_ice", 0, dropX, beamY + 4, 15, 0, 55, { g: 140, life: 0.45, rot: 0, vrot: 0, alpha: 0.82 });
          }
          curX += pw + 4;
        });
      });
    }

    // 6. TURN RESOLUTION SHIELD DOME RIPPLE & EASED IMPACT FLASH OVERLAYS
    if (shieldFlash > 0) {
      const p = 1 - Math.min(1, shieldFlash);
      const easeA = smoothstep(shieldFlash);
      ctx.save();
      ctx.strokeStyle = "#74c2de";
      ctx.shadowColor = "#74c2de"; ctx.shadowBlur = 18;
      // Primary armored energy arc
      ctx.globalAlpha = easeA * 0.95;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(rigX - 10, rigY - 4);
      ctx.quadraticCurveTo(rigX - 28 - p * 10, rigY + rigH * 0.5, rigX - 10, rigY + rigH + 4);
      ctx.stroke();
      // Secondary outward shockwave arc
      ctx.globalAlpha = easeA * 0.45;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(rigX - 12, rigY + 8);
      ctx.quadraticCurveTo(rigX - 34 - p * 22, rigY + rigH * 0.5, rigX - 12, rigY + rigH - 8);
      ctx.stroke();
      ctx.restore();

      // Painted glowing glacial-cyan hexagonal shield impact bursts
      if (hasImg("fx_hazards")) {
        const ringSz = 56 + p * 38;
        drawSheetFrame(ctx, "fx_hazards", 5, rigX - 10, rigY + rigH * 0.5, ringSz, ringSz, {
          rot: p * 0.4,
          alpha: easeA * 0.92,
          blend: "lighter"
        });
        const subSz = 36 + p * 24;
        drawSheetFrame(ctx, "fx_hazards", 5, rigX - 6, rigY + rigH * 0.22, subSz, subSz, {
          rot: -p * 0.55,
          alpha: easeA * 0.62,
          blend: "lighter"
        });
        drawSheetFrame(ctx, "fx_hazards", 5, rigX - 6, rigY + rigH * 0.78, subSz, subSz, {
          rot: p * 0.55,
          alpha: easeA * 0.62,
          blend: "lighter"
        });
      }
    }

    if (impactFlash > 0) {
      const easeI = smoothstep(impactFlash);
      ctx.save();
      ctx.fillStyle = `rgba(223, 84, 66, ${easeI * 0.24})`;
      ctx.fillRect(rigX - 8, rigY - 6, rigW + 16, rigH + 12);
      ctx.restore();
    }

    updateAndDrawVFX(ctx, dt);
    ctx.restore();
  }

  // ========================================================================
  // MAIN FRAME ROUTER & HIT-TEST
  // ========================================================================
  function drawFrame(canvas, screen, uiOpts, rawDt) {
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    animTime += dt;
    if (scrollVel > 0.5) {
      scrollY += scrollVel * dt;
      scrollVel *= Math.exp(-2.8 * dt);
    } else {
      scrollY += 5.2 * dt;
    }
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (drillPulse > 0) drillPulse = Math.max(0, drillPulse - dt);
    if (shieldFlash > 0) shieldFlash = Math.max(0, shieldFlash - dt * 1.15);
    if (impactFlash > 0) impactFlash = Math.max(0, impactFlash - dt * 1.3);

    hitRegions = [];

    if (screen === "base") {
      drawHangarScene(ctx, w, h, uiOpts, dt);
    } else if (screen === "blueprint") {
      drawBlueprintScene(ctx, w, h, uiOpts, dt);
    } else if (screen === "map") {
      drawMapScene(ctx, w, h, uiOpts, dt);
    } else {
      drawDrillScene(ctx, w, h, uiOpts, dt);
    }
  }

  function hitTest(x, y) {
    for (let i = hitRegions.length - 1; i >= 0; i--) {
      const r = hitRegions[i];
      if (r.kind !== "deckBody" && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    for (let i = hitRegions.length - 1; i >= 0; i--) {
      const r = hitRegions[i];
      if (r.kind === "deckBody" && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  return { drawFrame, hitTest, triggerFX, getLoadedAssetInfo };
})();
