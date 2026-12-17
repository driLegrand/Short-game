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
  const CREW_MIPS = {};
  let currentDpr = 1;

  function buildHalfMip(img) {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (w < 8 || h < 8) return null;
    const mw = Math.max(1, Math.floor(w / 2));
    const mh = Math.max(1, Math.floor(h / 2));
    const dst = document.createElement("canvas");
    dst.width = mw;
    dst.height = mh;
    const dCtx = dst.getContext("2d");
    try {
      const src = document.createElement("canvas");
      src.width = w;
      src.height = h;
      const sCtx = src.getContext("2d");
      sCtx.drawImage(img, 0, 0);
      const sData = sCtx.getImageData(0, 0, w, h).data;
      const dImg = dCtx.createImageData(mw, mh);
      const dData = dImg.data;
      for (let y = 0; y < mh; y++) {
        const sy = y * 2;
        for (let x = 0; x < mw; x++) {
          const sx = x * 2;
          let r = 0, g = 0, b = 0, a = 0;
          for (let dy = 0; dy < 2; dy++) {
            const row = ((sy + dy) * w + sx) * 4;
            for (let dx = 0; dx < 2; dx++) {
              const idx = row + dx * 4;
              const pa = sData[idx + 3];
              if (pa > 0) {
                r += sData[idx] * pa;
                g += sData[idx + 1] * pa;
                b += sData[idx + 2] * pa;
                a += pa;
              }
            }
          }
          const out = (y * mw + x) * 4;
          if (a > 0) {
            dData[out]     = Math.round(r / a);
            dData[out + 1] = Math.round(g / a);
            dData[out + 2] = Math.round(b / a);
            dData[out + 3] = Math.round(a * 0.25);
          }
        }
      }
      dCtx.putImageData(dImg, 0, 0);
    } catch (e) {
      dCtx.imageSmoothingEnabled = true;
      if ("imageSmoothingQuality" in dCtx) dCtx.imageSmoothingQuality = "high";
      dCtx.drawImage(img, 0, 0, mw, mh);
    }
    return dst;
  }

  ASSET_ENTRIES.forEach(([key, src]) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (img.naturalWidth > 0) {
        ASSETS[key] = img;
        if (key.startsWith("crew_")) {
          const mip = buildHalfMip(img);
          if (mip) CREW_MIPS[key] = mip;
        }
      }
    };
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
    crew_driller_anim:   { frames: 8, anchorX: 0.48, anchorY: 0.983 },
    crew_stoker_anim:    { frames: 8, anchorX: 0.42, anchorY: 0.983 },
    crew_mechanic_anim:  { frames: 8, anchorX: 0.48, anchorY: 0.983 },
    crew_geologist_anim: { frames: 8, anchorX: 0.48, anchorY: 0.983 },
    crew_medic_anim:     { frames: 8, anchorX: 0.46, anchorY: 0.983 }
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
  const hangarCrewReact = [0, 0, 0, 0];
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
  const deckValveFlash = [0, 0, 0, 0, 0];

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

    if (ev.type === "cardDrill") {
      const amt = ev.amount || 0;
      scrollVel = Math.min(560, Math.max(scrollVel, 165 + amt * 7.5));
      drillPulse = Math.max(drillPulse, 0.88);
      rigPlungeVel = 46;
      shakeDur = 0.24;
      shakeTime = 0.24;
      shakeMag = Math.min(4.8, 1.6 + amt * 0.08);
      if (ev.deckIdx >= 0 && ev.deckIdx < 5) deckValveFlash[ev.deckIdx] = 1.0;

      spawnFlipbook("fx_sparks", lastDrillTip.x, lastDrillTip.y - 6, 54, 14, { blend: "lighter", grow: 14 });
      spawnFlipbook("fx_steam", lastDrillTip.x - 36, lastDrillTip.y - 26, 40, 11, { vx: -30, vy: -20, rot: -0.5, alpha: 0.72, grow: 22 });
      spawnFlipbook("fx_steam", lastDrillTip.x + 36, lastDrillTip.y - 26, 40, 11, { vx: 30, vy: -20, rot: 0.5, alpha: 0.72, grow: 22 });

      const debrisFrame = stratumIdx <= 2 ? 0 : (stratumIdx === 3 ? 1 : 2);
      for (let k = 0; k < 6; k++) {
        const side = k % 2 === 0 ? -1 : 1;
        spawnSpriteDebris("fx_debris_dmg", k % 3 === 0 ? 2 : debrisFrame,
          lastDrillTip.x + side * (8 + Math.random() * 20), lastDrillTip.y - 6, 11 + Math.random() * 9,
          side * (42 + Math.random() * 82), -(55 + Math.random() * 90), { g: 260, life: 0.58 });
      }
      const txt = (ev.mult || 1) > 1 ? `+${amt} m (×${ev.mult}!)` : `+${amt} m`;
      spawnFloat(lastDrillTip.x, lastDrillTip.y - 26, txt, (ev.mult || 1) > 1 ? "#ffd578" : "#f0b65a");
    } else if (ev.type === "cardShield") {
      shieldFlash = Math.max(shieldFlash, 0.72);
      if (ev.deckIdx >= 0 && ev.deckIdx < 5) deckValveFlash[ev.deckIdx] = 1.0;
      spawnFloat(lastDrillTip.x, lastDrillTip.y - 44, `+${ev.amount} 🛡`, "#74c2de");
    } else if (ev.type === "deckPing") {
      if (ev.deckIdx >= 0 && ev.deckIdx < 5) deckValveFlash[ev.deckIdx] = 1.0;
    } else if (ev.type === "enemyResolve") {
      if (ev.blocked > 0) {
        shieldFlash = 0.95;
        spawnFloat(lastDrillTip.x, lastDrillTip.y - 52, `PARÉ (${ev.blocked}🛡)`, "#74c2de");
      }
      if (ev.netDmg > 0) {
        impactFlash = 0.82;
        shakeDur = 0.48;
        shakeTime = 0.48;
        shakeMag = 6.2;
        if (lastDeckRects[4]) {
          const r = lastDeckRects[4];
          spawnFlipbook("fx_sparks", r.x + 32, r.y + r.h * 0.5, 48, 15, { blend: "lighter" });
          spawnFlipbook("fx_electric", r.x + r.w * 0.55, r.y + r.h * 0.45, 54, 15, { blend: "lighter" });
        }
        spawnFloat(lastDrillTip.x, lastDrillTip.y - 30, `-${ev.netDmg} ♥ COQUE`, "#df5442");
      }
    } else if ((ev.type === "vaporize" || ev.type === "thaw" || ev.type === "immune") && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      deckValveFlash[ev.deckIdx] = 1.0;
      spawnFlipbook("fx_steam", r.x + r.w * 0.5, r.y + r.h * 0.5, 54, 12, { vy: -26, alpha: 0.9, grow: 26 });
      if (ev.type === "vaporize") {
        spawnFlipbook("fx_sparks", r.x + r.w * 0.5, r.y + r.h * 0.5, 38, 16, { blend: "lighter" });
        spawnFloat(r.x + r.w * 0.5, r.y + 10, "VAPORISATION +1⚡", "#69c97c");
      } else if (ev.type === "thaw") {
        spawnFloat(r.x + r.w * 0.5, r.y + 10, "DÉGEL 🔥", "#f0b65a");
      } else {
        spawnFloat(r.x + r.w * 0.5, r.y + 10, ev.label || "IMMUNITÉ", "#74c2de");
      }
    } else if (ev.type === "overheat" && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      impactFlash = 0.72;
      shakeDur = 0.42;
      shakeTime = 0.42;
      shakeMag = 5.5;
      spawnFlipbook("fx_sparks", r.x + r.w * 0.5, r.y + r.h * 0.5, 54, 15, { blend: "lighter" });
      spawnFloat(r.x + r.w * 0.5, r.y + 10, "SURCHAUFFE -3♥", "#df5442");
    } else if (ev.type === "vent" && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      deckValveFlash[ev.deckIdx] = 1.0;
      spawnFlipbook("fx_steam", r.x + 6, r.y + r.h * 0.55, 62, 11, { vx: -44, vy: -24, rot: -1.15, alpha: 0.92, grow: 34 });
      spawnFlipbook("fx_steam", r.x + r.w - 6, r.y + r.h * 0.55, 62, 11, { vx: 44, vy: -24, rot: 1.15, alpha: 0.92, grow: 34 });
      spawnFloat(r.x + r.w * 0.5, r.y + 8, "PURGE +1⚡ +3🛡", "#74c2de");
    } else if (ev.type === "milestone") {
      const ms = ev.milestone || ev;
      const tx = lastDrillTip.x || 195;
      const ty = lastDrillTip.y || 480;
      spawnFlipbook("fx_sparks", tx - 14, ty - 10, 64, 14, { vx: -28, vy: -45, blend: "lighter", grow: 20 });
      spawnFlipbook("fx_sparks", tx + 14, ty - 10, 64, 14, { vx: 28, vy: -45, flipX: true, blend: "lighter", grow: 20 });
      for (let i = 0; i < 6; i++) {
        spawnSpriteDebris("fx_debris_dmg", i % 4, tx, ty - 6, 16, (Math.random() - 0.5) * 140, -60 - Math.random() * 90);
      }
      spawnFloat(tx, ty - 34, ms.name || "PERCÉE !", ms.kind === "boss_lock" ? "#cbeaf6" : "#f0b65a");
      shakeTime = Math.max(shakeTime, 0.35);
      shakeMag = Math.max(shakeMag, 4.5);
    } else if (ev.type === "hangarSwitch") {
      hangarSlideX = (ev.dir || 1) * 58;
      hangarSlideVel = 0;
    } else if (ev.type === "hangarLaunch") {
      hangarLaunchProg = 0.01;
    } else if (ev.type === "hangarCrewTap") {
      if (ev.idx >= 0 && ev.idx < hangarCrewReact.length) hangarCrewReact[ev.idx] = 0.85;
      const fxX = ev.cx || 195;
      const fxY = (ev.cy || 580) - 24;
      if (ev.role === "stoker") spawnFlipbook("fx_steam", fxX, fxY - 6, 36, 12, { vy: -24, alpha: 0.82, grow: 18 });
      else if (ev.role === "medic" || ev.role === "geologist") spawnFlipbook("fx_sparks", fxX, fxY, 22, 16, { blend: "lighter", alpha: 0.72 });
      else spawnFlipbook("fx_sparks", fxX, fxY, 28, 16, { blend: "lighter", alpha: 0.9 });
      const tag = (D.ROLES[ev.role] ? D.ROLES[ev.role].short : "ÉQ") + " PRÊT !";
      spawnFloat(fxX, fxY - 22, tag, "#f0b65a");
    } else if (ev.type === "bpUpgrade" && lastBpNodePos[ev.upgradeId]) {
      const p = lastBpNodePos[ev.upgradeId];
      spawnFlipbook("fx_sparks", p.x, p.y, 58, 15, { blend: "lighter" });
      spawnFloat(p.x, p.y - 18, "DÉBLOQUÉ ✓", "#69c97c");
    }
  }

  function setupCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    currentDpr = dpr;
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
    ctx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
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
    } else if (id === "meta_purge") {
      ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76); ctx.stroke();
      }
    } else if (id === "meta_archive") {
      ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0.4, Math.PI * 1.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.75); ctx.lineTo(r * 0.85, -r * 0.35); ctx.lineTo(r * 0.35, -r * 0.35); ctx.closePath(); ctx.fill();
    } else if (id === "meta_hold") {
      roundRect(ctx, -r * 0.65, -r * 0.8, r * 1.3, r * 1.6, 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -r * 0.25, r * 0.25, 0, Math.PI * 2); ctx.fill();
    } else if (id === "meta_keepsake") {
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
    } else if (id === "meta_crew_move") {
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.3); ctx.lineTo(r * 0.7, -r * 0.3);
      ctx.moveTo(r * 0.35, -r * 0.65); ctx.lineTo(r * 0.7, -r * 0.3); ctx.lineTo(r * 0.35, r * 0.05);
      ctx.moveTo(r * 0.7, r * 0.35); ctx.lineTo(-r * 0.7, r * 0.35);
      ctx.moveTo(-r * 0.35, r * 0.0); ctx.lineTo(-r * 0.7, r * 0.35); ctx.lineTo(-r * 0.35, r * 0.7);
      ctx.stroke();
    } else if (id === "meta_cores") {
      ctx.beginPath(); ctx.moveTo(-r * 0.65, -r * 0.75); ctx.lineTo(r * 0.65, -r * 0.75); ctx.lineTo(0, r * 0.95); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.1); ctx.lineTo(r * 0.4, -r * 0.1); ctx.stroke();
    } else {
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.75); ctx.lineTo(0, r * 0.75);
      ctx.moveTo(-r * 0.75, 0); ctx.lineTo(r * 0.75, 0); ctx.stroke();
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

    const safe = measureSafeBounds("hud-hangar-top", "hud-hangar-bottom", 86, 190);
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
      const ay0 = arrY - arrH * 0.5;
      ctx.save();
      const gArr = ctx.createLinearGradient(0, ay0, 0, ay0 + arrH);
      gArr.addColorStop(0, "rgba(44, 56, 66, 0.94)");
      gArr.addColorStop(0.5, "rgba(22, 29, 36, 0.94)");
      gArr.addColorStop(1, "rgba(12, 16, 21, 0.96)");
      roundRect(ctx, a.x, ay0, arrW, arrH, 3);
      ctx.fillStyle = gArr; ctx.fill();
      ctx.strokeStyle = "#6c7e8c"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = "rgba(215, 228, 240, 0.25)";
      ctx.beginPath(); ctx.moveTo(a.x + 2, ay0 + 1.5); ctx.lineTo(a.x + arrW - 2, ay0 + 1.5); ctx.stroke();
      ctx.fillStyle = "#cf8834";
      [[a.x + 4.5, ay0 + 4.5], [a.x + arrW - 4.5, ay0 + 4.5], [a.x + 4.5, ay0 + arrH - 4.5], [a.x + arrW - 4.5, ay0 + arrH - 4.5]].forEach(([rx, ry]) => {
        ctx.beginPath(); ctx.arc(rx, ry, 1.4, 0, Math.PI * 2); ctx.fill();
      });
      ctx.font = "900 15px ui-monospace, monospace";
      ctx.fillStyle = "#f0b65a"; ctx.textAlign = "center";
      ctx.fillText(a.sym, a.x + arrW * 0.5, arrY + 5);
      ctx.restore();
      hitRegions.push({ kind: a.kind, x: a.x - 6, y: ay0 - 6, w: arrW + 12, h: arrH + 12 });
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

    drawHangarCrew(ctx, w, bayBot, cx, pCx, bCx, unlocked, ch, dt);
    updateAndDrawVFX(ctx, dt);
  }

  function drawHangarCrew(ctx, w, bayBot, cx, pCx, bCx, unlocked, ch, dt) {
    const floorY = bayBot - 10;
    const leftLim = pCx + 42;
    const rightLim = bCx - 42;
    const span = Math.max(118, rightLim - leftLim);
    const catW = Math.min(w - 140, span + 34);
    const catX = cx - catW * 0.5;
    const catY = floorY - 3;

    // Riveted maintenance catwalk on central bay floor (clear of left gauge & right bench)
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
    roundRect(ctx, catX - 4, catY + 4, catW + 8, 7, 3); ctx.fill();
    roundRect(ctx, catX, catY, catW, 7, 2);
    const cGrad = ctx.createLinearGradient(0, catY, 0, catY + 7);
    cGrad.addColorStop(0, "#2f3a44");
    cGrad.addColorStop(1, "#13191f");
    ctx.fillStyle = cGrad; ctx.fill();
    ctx.strokeStyle = "#526270"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "rgba(240, 182, 90, 0.42)";
    for (let hx = catX + 10; hx < catX + catW - 10; hx += 16) {
      ctx.fillRect(hx, catY + 1.2, 6, 1.5);
    }
    ctx.restore();

    const roster = [
      { role: "mechanic", offFrac: -0.37, patrol: 0,   flipX: false, speed: 1.05, phase: 0.2 },
      { role: "driller",  offFrac: -0.13, patrol: 8.5, flipX: false, speed: 0.92, phase: 1.5 },
      { role: ch.id === "astrolabe" ? "medic" : "stoker", offFrac: 0.13, patrol: 0, flipX: true, speed: 0.96, phase: 2.7 },
      { role: "geologist", offFrac: 0.37, patrol: 0,   flipX: true,  speed: 0.90, phase: 3.9 }
    ];

    const launchFade = hangarLaunchProg > 0 ? Math.max(0, 1 - hangarLaunchProg * 1.9) : 1;
    const baseAlpha = (unlocked ? 1.0 : 0.78) * launchFade;
    if (baseAlpha <= 0.04) return;
    const crewH = 48;

    roster.forEach((sp, idx) => {
      hangarCrewReact[idx] = Math.max(0, (hangarCrewReact[idx] || 0) - dt);
      const reactT = hangarCrewReact[idx];
      const reactP = reactT > 0 ? (1 - reactT / 0.85) : 0;
      const hopY = reactT > 0 ? -Math.sin(reactP * Math.PI) * 5.5 : 0;

      const wave = sp.patrol ? Math.sin(animTime * 0.72 + sp.phase) * sp.patrol : 0;
      const vel = sp.patrol ? Math.cos(animTime * 0.72 + sp.phase) : 0;
      const flip = sp.patrol ? (vel < -0.18) : sp.flipX;
      const sx = cx + sp.offFrac * span + wave;
      const sy = floorY + hopY;
      const dir = flip ? -1 : 1;

      // 8-frame living cycle: active work loop f2..f7 with occasional idle glance f0..f1
      let fIdx;
      if (reactT > 0) {
        fIdx = 2 + (Math.floor(animTime * 11 + sp.phase) % 6);
      } else {
        const cyc = (animTime * sp.speed + sp.phase) % 4.6;
        if (cyc < 3.4) fIdx = 2 + Math.floor((cyc / 3.4) * 6);
        else fIdx = Math.floor(((cyc - 3.4) / 1.2) * 2) % 2;
      }

      const breath = Math.sin(animTime * 2.5 + sp.phase) * 0.008;
      const rDef = D.ROLES[sp.role];
      const animKey = rDef.img + "_anim";

      // Contact shadow + reaction halo
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.fillStyle = "rgba(0, 0, 0, 0.56)";
      ctx.beginPath(); ctx.ellipse(sx, floorY + 0.5, crewH * 0.22, 2.7, 0, 0, Math.PI * 2); ctx.fill();
      if (reactT > 0) {
        ctx.strokeStyle = `rgba(240, 182, 90, ${0.85 * Math.sin(reactP * Math.PI)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(sx, floorY + 0.5, crewH * 0.28, 3.8, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();

      drawCrewFrameCrisp(ctx, animKey, sp.role, fIdx, sx, sy, crewH, {
        flipX: flip,
        scaleX: 1 - breath * 0.5,
        scaleY: 1 + breath,
        alpha: baseAlpha
      });

      // Ambient Hangar diegetic tool lights
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = baseAlpha;
      if (sp.role === "mechanic" && fIdx >= 3 && fIdx <= 6) {
        const wx = sx + dir * crewH * 0.34, wy = sy - crewH * 0.46;
        const fl = 0.55 + 0.45 * Math.sin(animTime * 36 + fIdx);
        const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, 15);
        wg.addColorStop(0, `rgba(220, 246, 255, ${0.38 * fl})`);
        wg.addColorStop(0.5, `rgba(255, 174, 82, ${0.22 * fl})`);
        wg.addColorStop(1, "rgba(255, 140, 50, 0)");
        ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(wx, wy, 15, 0, Math.PI * 2); ctx.fill();
        if (unlocked && Math.random() < 1.1 * dt) {
          spawnFlipbook("fx_sparks", wx, wy, 15, 17, { blend: "lighter", alpha: 0.72 });
        }
      } else if (sp.role === "driller") {
        const hx = sx + dir * crewH * 0.08, hy = sy - crewH * 0.87;
        const cg = ctx.createLinearGradient(hx, hy, hx + dir * 24, hy - 8);
        cg.addColorStop(0, "rgba(255, 224, 150, 0.24)");
        cg.addColorStop(1, "rgba(255, 224, 150, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.moveTo(hx, hy - 1.5); ctx.lineTo(hx + dir * 24, hy - 10); ctx.lineTo(hx + dir * 24, hy + 4); ctx.lineTo(hx, hy + 2); ctx.closePath(); ctx.fill();
      } else if (sp.role === "medic") {
        const lx = sx + dir * crewH * 0.24, ly = sy - crewH * 0.45;
        const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 14);
        lg.addColorStop(0, "rgba(255, 206, 118, 0.34)"); lg.addColorStop(1, "rgba(240, 156, 62, 0)");
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 14, 0, Math.PI * 2); ctx.fill();
      } else if (sp.role === "stoker" && (fIdx === 4 || fIdx === 5)) {
        const fx = sx + dir * crewH * 0.32, fy = sy - crewH * 0.44;
        const fg = ctx.createRadialGradient(fx, fy, 1, fx, fy, 13);
        fg.addColorStop(0, "rgba(255, 162, 72, 0.34)"); fg.addColorStop(1, "rgba(255, 110, 30, 0)");
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy, 13, 0, Math.PI * 2); ctx.fill();
      } else if (sp.role === "geologist" && fIdx >= 2 && fIdx <= 6) {
        const gx = sx + dir * crewH * 0.20, gy = sy - crewH * 0.56;
        const gg = ctx.createRadialGradient(gx, gy, 1, gx, gy, 12);
        gg.addColorStop(0, "rgba(128, 236, 168, 0.28)"); gg.addColorStop(1, "rgba(128, 236, 168, 0)");
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, 12, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      if (launchFade > 0.45) {
        hitRegions.push({ kind: "hangarCrew", idx, role: sp.role, cx: sx, cy: floorY, x: sx - 18, y: floorY - crewH - 4, w: 36, h: crewH + 8 });
      }
    });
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

    const safe = measureSafeBounds("hud-map-top", "hud-map-bottom", 82, 86);
    const mapTop = safe.top + 32;
    const mapBot = h - safe.bot - 46;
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
        if (isAvail && (n.type === "camp" || n.type === "workshop")) {
          const gCol = n.type === "workshop" ? "240, 175, 76" : "105, 201, 124";
          const flk = 0.22 + 0.10 * Math.sin(animTime * 6.5 + n.col);
          const hg = ctx.createRadialGradient(p.x, p.y, rad * 0.35, p.x, p.y, rad + 18);
          hg.addColorStop(0, `rgba(${gCol}, ${flk})`);
          hg.addColorStop(1, `rgba(${gCol}, 0)`);
          ctx.fillStyle = hg;
          ctx.beginPath(); ctx.arc(p.x, p.y, rad + 18, 0, Math.PI * 2); ctx.fill();
        }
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

    drawMapCrew(ctx, run, rx, ry, coords, uiOpts);
    updateAndDrawVFX(ctx, dt);
  }

  function drawMapCrew(ctx, run, rx, ry, coords, uiOpts) {
    const crewList = run.crew || [];
    const lead = crewList.find((c) => c.role === "geologist") || crewList[0] || { role: "geologist" };
    const mate = crewList.find((c) => c !== lead && (c.role === "medic" || c.role === "driller")) || crewList[1] || { role: "medic" };

    const targetId = uiOpts.selectedMapNodeId || (run.map.availableIds && run.map.availableIds[0]);
    const tp = (targetId && coords[targetId]) ? coords[targetId] : { x: rx, y: ry + 75 };

    const s1x = rx - 21, s1y = ry + 14;
    const s2x = rx + 21, s2y = ry + 15;
    const ch = 25;

    // Volumetric scouting headlamp / scanner cone from lead scout toward active target cavern
    const hx = s1x + (tp.x >= s1x ? 2 : -2);
    const hy = s1y - ch * 0.78;
    const ang = Math.atan2(tp.y - hy, tp.x - hx);
    const dist = Math.min(82, Math.max(36, Math.hypot(tp.x - hx, tp.y - hy) * 0.65));
    const sweep = Math.sin(animTime * 2.1) * 0.08;
    const bAng = ang + sweep;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const bx = hx + Math.cos(bAng) * dist;
    const by = hy + Math.sin(bAng) * dist;
    const cg = ctx.createLinearGradient(hx, hy, bx, by);
    cg.addColorStop(0, "rgba(180, 240, 200, 0.28)");
    cg.addColorStop(0.55, "rgba(240, 205, 130, 0.14)");
    cg.addColorStop(1, "rgba(240, 205, 130, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(bAng - 0.22) * dist, hy + Math.sin(bAng - 0.22) * dist);
    ctx.lineTo(hx + Math.cos(bAng + 0.22) * dist, hy + Math.sin(bAng + 0.22) * dist);
    ctx.closePath();
    ctx.fill();

    // Flickering lantern / warm point glow around second scout
    const flk = 0.26 + 0.08 * Math.sin(animTime * 7.2);
    const lg = ctx.createRadialGradient(s2x, s2y - 10, 1, s2x, s2y - 10, 18);
    lg.addColorStop(0, `rgba(255, 204, 118, ${flk})`);
    lg.addColorStop(1, "rgba(240, 156, 62, 0)");
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(s2x, s2y - 10, 18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const scouts = [
      { role: lead.role, x: s1x, y: s1y, flipX: tp.x < s1x - 8, phase: 0.3 },
      { role: mate.role, x: s2x, y: s2y, flipX: tp.x < s2x - 8, phase: 1.9 }
    ];
    scouts.forEach((sc) => {
      const fIdx = 2 + (Math.floor(animTime * 3.4 + sc.phase) % 6);
      const rDef = D.ROLES[sc.role] || D.ROLES.geologist;
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
      ctx.beginPath(); ctx.ellipse(sc.x, sc.y + 0.5, 6.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      drawCrewFrameCrisp(ctx, rDef.img + "_anim", sc.role, fIdx, sc.x, sc.y, ch, { flipX: sc.flipX });
    });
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
    const isHot = dk.state === "hot";
    const isFrozen = dk.state === "frozen";
    const targetVel = isFrozen ? 0.08 : isHot ? 4.4 : (drillPulse > 0.05 ? 3.8 : 0.9);
    deckSpinVel[i] = damp(deckSpinVel[i], targetVel, 5.5, dt);
    deckSpinPhase[i] += deckSpinVel[i] * dt;
    const ph = deckSpinPhase[i];
    const id = dk.id;
    const midY = dy + deckH * 0.56;

    if (id === "drive") {
      const gx = dx + barW * 0.54;
      drawSheetFrame(ctx, "fx_machinery", 0, gx, midY, 34, 34, { rot: ph, alpha: 0.92 });
      drawSheetFrame(ctx, "fx_machinery", 0, gx + 24, midY - 10, 20, 20, { rot: -ph * 1.65, alpha: 0.86 });
      const gJit = (isHot || drillPulse > 0.05) ? Math.sin(animTime * 22 + i) * 0.05 : 0;
      drawSheetFrame(ctx, "fx_deck_props", 5, dx + barW * 0.86, midY + 4, 22, 22, { rot: gJit, alpha: 0.88 });
      if (isHot && Math.random() < 1.6 * dt) {
        spawnFlipbook("fx_steam", gx - 16, dy + deckH * 0.4, 28, 11, { vy: -16, alpha: 0.6, grow: 20 });
      }
    } else if (id === "boiler") {
      const fx = dx + barW * 0.28;
      const fy = dy + deckH * 0.84;
      const pulse = 0.78 + 0.22 * Math.sin(animTime * 6 + i);
      drawSheetFrame(ctx, "fx_machinery", 3, fx, fy - 4, 24, 24, { alpha: 0.82 * pulse, blend: "lighter" });
      const fSize = 24 + (isHot ? 9 : 2);
      const fPhase = animTime * (7 + (isHot ? 4.5 : 1.5)) + i * 2;
      drawSheetFrameSmooth(ctx, "fx_flames", fPhase, fx, fy + 2, fSize, fSize, { alpha: 0.92, blend: "lighter" });
      drawSheetFrame(ctx, "fx_machinery", 2, dx + barW * 0.66, midY + 2, 20, 20, { rot: ph * 0.65, alpha: 0.88 });
      drawSheetFrame(ctx, "fx_deck_props", 5, dx + barW * 0.86, midY, 22, 22, { rot: Math.sin(animTime * 14) * 0.04, alpha: 0.9 });
    } else if (id === "overcharge") {
      const cx = dx + barW * 0.48;
      const glow = 0.72 + 0.22 * Math.sin(animTime * 7 + i);
      drawSheetFrame(ctx, "fx_machinery", 3, cx, midY + 6, 26, 26, { alpha: glow, blend: "lighter" });
      const tx = dx + barW * 0.76;
      drawSheetFrame(ctx, "fx_deck_props", 3, tx, dy + deckH * 0.90, 26, 32, { anchorY: 0.95, alpha: 0.94 });
      if (isHot || deckValveFlash[i] > 0.15) {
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
      drawSheetFrame(ctx, "fx_machinery", 5, dx + barW * 0.66, midY, cryoScale, cryoScale, { alpha: 0.65 + (isHot ? 0.25 : 0.08) });
    } else if (id === "sonar") {
      const sx = dx + barW * 0.55;
      drawSheetFrame(ctx, "fx_machinery", 4, sx, midY - 2, 30, 30, { rot: ph * 0.85, alpha: 0.76 + (isHot ? 0.2 : 0) });
      if (!isFrozen) {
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
      if (Math.random() < (isHot ? 2.4 : 0.7) * dt) {
        spawnFlipbook("fx_electric", tx, dy + deckH * 0.35, 24, 16, { blend: "lighter" });
      }
    } else if (id === "pump" || id === "airlock") {
      drawSheetFrame(ctx, "fx_machinery", 2, dx + barW * 0.56, midY, 24, 24, { rot: ph * 0.85, alpha: 0.90 });
      drawSheetFrame(ctx, "fx_deck_props", 5, dx + barW * 0.82, midY, 22, 22, { rot: Math.sin(animTime * 10 + i) * (isHot ? 0.06 : 0.015), alpha: 0.88 });
      if ((isHot || deckValveFlash[i] > 0.15) && Math.random() < 2.2 * dt) {
        spawnSpriteDebris("fx_water_ice", 2, dx + barW * 0.45, dy + deckH * 0.7, 14, (Math.random() - 0.5) * 14, -26, { g: -12, life: 0.7, vrot: 0.5 });
      }
    } else if (id === "extractor" || id === "workshop") {
      drawSheetFrame(ctx, "fx_machinery", 0, dx + barW * 0.46, midY + 2, 26, 26, { rot: ph, alpha: 0.88 });
      const stroke = Math.pow(0.5 + 0.5 * Math.sin(ph * 1.4), 2.5);
      const ramY = dy + 16 + stroke * (deckH * 0.24);
      drawSheetFrame(ctx, "fx_deck_props", 4, dx + barW * 0.74, ramY, 26, 30, { anchorY: 0.15, alpha: 0.94 });
      if ((isHot || drillPulse > 0.05) && stroke > 0.88 && Math.random() < 6.0 * dt) {
        spawnFlipbook("fx_sparks", dx + barW * 0.74, dy + deckH - 8, 28, 16, { blend: "lighter" });
      }
    } else if (id === "quarters") {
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
      const warmOk = !isFrozen;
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
      const gx = dx + barW * 0.66;
      drawSheetFrame(ctx, "fx_deck_props", 2, gx, midY, 28, 28, { alpha: 0.92 });
      ctx.save();
      const mx = gx - 11, mw = 22, my = midY;
      ctx.strokeStyle = isHot ? "rgba(128, 245, 160, 0.95)" : "rgba(105, 201, 124, 0.65)";
      ctx.lineWidth = 1.3;
      const phase = (animTime * (isHot ? 1.8 : 0.9)) % 1;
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
    // Detect binary water state changes to inject natural slosh & wave agitation impulses
    const waterLvl = dk.state === "flooded" ? 1 : 0;
    if (waterLvl !== waterLastLevel[i]) {
      const dir = waterLvl > waterLastLevel[i] ? 1 : -1;
      waterSloshVel[i] += dir * (i % 2 === 0 ? 19 : -19);
      waterSurge[i] = Math.min(1.7, waterSurge[i] + 0.95);
      waterLastLevel[i] = waterLvl;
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
    const isFl = dk.state === "flooded";
    const waterDepthPx = floorY - baseY;
    if (isFl && waterDepthPx > 10 && Math.random() < (3.4 + waterSurge[i] * 2.5) * dt) {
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

    // 5. WET WATERLINE SHORT-CIRCUIT ELECTRIC ARCS ON FLOODED DECKS
    if (isFl && Math.random() < 2.2 * dt) {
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
  function drawThreatTelegraph(ctx, dx, dy, deckH, th, prev, deckIdx) {
    if (!th) return;
    const mit = !!(prev && prev.netDmg <= 0 && !th.stateApply && !prev.hardRockActive);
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
    const stSym = th.stateApply === "frozen" ? "❄️"
      : th.stateApply === "flooded" ? "💧"
      : th.stateApply === "hot" ? "🔥"
      : th.hardRock ? "🪨" : "";
    const dmgShow = prev ? prev.incomingDmg : (th.dmg || 0);
    const label = mit ? "PARÉ" : `${dmgShow}♥${stSym}`;
    ctx.fillText(label, bx + bw * 0.5, by + 24.0, bw - 4);

    ctx.restore();

    hitRegions.push({ kind: "threatBadge", deckIdx, x: bx - 3, y: by - 4, w: (tipX - bx) + 6, h: bh + 8 });
  }

  // ========================================================================
  // CRISP CREW CHOREOGRAPHY, PRECISE BOOT ANCHORS & DIEGETIC TOOL LIGHTING
  // ========================================================================
  const crewAnimState = {};

  const CREW_CHOREO = {
    driller: {
      anchors: [
        { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 },
        { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }
      ],
      restFrame: 0,
      idle: [{ f: 0, dur: 2.2 }, { f: 1, dur: 1.5 }],
      work: [
        { f: 0, dur: 0.30 },
        { f: 2, dur: 0.16, impY: -0.5, lean: -0.012 },
        { f: 3, dur: 0.16, impY: -0.9, lean: -0.020 },
        { f: 4, dur: 0.15, impY: 0.7, lean: 0.016 },
        { f: 5, dur: 0.28, impY: 1.8, impX: 1.4, lean: 0.032, fx: "torque" },
        { f: 6, dur: 0.18, impY: 1.0, lean: 0.018 },
        { f: 7, dur: 0.20, impY: -0.4 }
      ]
    },
    stoker: {
      anchors: [
        { ax: 0.42, ay: 0.983 }, { ax: 0.42, ay: 0.983 }, { ax: 0.42, ay: 0.983 }, { ax: 0.42, ay: 0.979 },
        { ax: 0.42, ay: 0.983 }, { ax: 0.42, ay: 0.983 }, { ax: 0.42, ay: 0.983 }, { ax: 0.42, ay: 0.983 }
      ],
      restFrame: 0,
      idle: [{ f: 0, dur: 2.4 }, { f: 1, dur: 1.4 }],
      work: [
        { f: 0, dur: 0.30 },
        { f: 2, dur: 0.16, impY: 0.6, lean: -0.014 },
        { f: 3, dur: 0.16, impY: 1.2, impX: -1.0, lean: -0.022 },
        { f: 4, dur: 0.15, impY: -0.8, lean: 0.010 },
        { f: 5, dur: 0.28, impY: 1.2, impX: 2.0, lean: 0.034, fx: "coal" },
        { f: 6, dur: 0.18, impY: 0.5, lean: 0.012 },
        { f: 7, dur: 0.22 }
      ]
    },
    mechanic: {
      anchors: [
        { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 },
        { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }
      ],
      restFrame: 0,
      idle: [{ f: 0, dur: 2.3 }, { f: 1, dur: 1.5 }],
      work: [
        { f: 0, dur: 0.30 },
        { f: 2, dur: 0.16, impY: 0.6, lean: 0.014 },
        { f: 3, dur: 0.16, fx: "weld" },
        { f: 4, dur: 0.15 },
        { f: 5, dur: 0.18, fx: "weld" },
        { f: 6, dur: 0.16, impY: 0.4 },
        { f: 7, dur: 0.22, impY: -0.5, lean: -0.008 }
      ]
    },
    geologist: {
      anchors: [
        { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 },
        { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }, { ax: 0.48, ay: 0.983 }
      ],
      restFrame: 0,
      idle: [{ f: 0, dur: 2.2 }, { f: 1, dur: 1.5 }],
      work: [
        { f: 0, dur: 0.32 },
        { f: 2, dur: 0.22, impY: -0.4 },
        { f: 3, dur: 0.24 },
        { f: 4, dur: 0.42, fx: "scan" },
        { f: 5, dur: 0.26 },
        { f: 6, dur: 0.22 },
        { f: 7, dur: 0.26 }
      ]
    },
    medic: {
      anchors: [
        { ax: 0.46, ay: 0.983 }, { ax: 0.46, ay: 0.983 }, { ax: 0.46, ay: 0.983 }, { ax: 0.46, ay: 0.983 },
        { ax: 0.46, ay: 0.983 }, { ax: 0.46, ay: 0.983 }, { ax: 0.46, ay: 0.983 }, { ax: 0.46, ay: 0.983 }
      ],
      restFrame: 0,
      idle: [{ f: 0, dur: 2.2 }, { f: 1, dur: 1.6 }],
      work: [
        { f: 0, dur: 0.36 },
        { f: 2, dur: 0.28, impY: 0.4, lean: 0.010 },
        { f: 3, dur: 0.30, impY: 0.8, lean: 0.018 },
        { f: 4, dur: 0.34, impY: -0.4 },
        { f: 5, dur: 0.32 },
        { f: 6, dur: 0.28, impY: -0.5, lean: -0.010 },
        { f: 7, dur: 0.34 }
      ]
    }
  };

  function drawCrewFrameCrisp(ctx, animKey, roleId, frameIdx, cx, cy, ch, opts = {}) {
    const useMip = ch * currentDpr < 118 && CREW_MIPS[animKey];
    const src = useMip ? CREW_MIPS[animKey] : ASSETS[animKey];
    if (!src) return false;
    const srcW = src.naturalWidth || src.width;
    const srcH = src.naturalHeight || src.height;
    if (!srcW || !srcH) return false;

    const nFrames = (SHEETS[animKey] && SHEETS[animKey].frames) || 8;
    const fw = srcW / nFrames;
    const fh = srcH;
    const drawW = ch * (fw / fh);
    const fi = ((Math.floor(frameIdx) % nFrames) + nFrames) % nFrames;
    const choreo = CREW_CHOREO[roleId];
    const anch = (choreo && choreo.anchors[fi]) || { ax: 0.48, ay: 0.983 };

    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    ctx.translate(cx, cy);
    if (opts.rot) ctx.rotate(opts.rot);
    const sx = (opts.flipX ? -1 : 1) * (opts.scaleX !== undefined ? opts.scaleX : 1);
    const sy = opts.scaleY !== undefined ? opts.scaleY : 1;
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

    ctx.shadowColor = "rgba(0, 0, 0, 0.86)";
    ctx.shadowBlur = 4.5;
    ctx.shadowOffsetY = 1;
    ctx.drawImage(src, fi * fw, 0, fw, fh, -drawW * anch.ax, -ch * anch.ay, drawW, ch);
    ctx.restore();
    return true;
  }

  function prepareCrewRenderList(run, uiOpts, rigX, rigY, rigW, deckH, gap, dt) {
    const countsPerDeck = [0, 0, 0, 0, 0];
    run.crew.forEach((c) => {
      const idx = Math.max(0, Math.min(4, c.deckIdx));
      countsPerDeck[idx]++;
    });

    if (Object.keys(crewAnimState).length > 24) {
      const liveUids = new Set(run.crew.map((c) => c.uid));
      Object.keys(crewAnimState).forEach((uid) => {
        if (!liveUids.has(uid)) delete crewAnimState[uid];
      });
    }

    const barW = rigW - 10;
    const ch = Math.max(34, Math.min(deckH - 20, 58));
    const baseX = rigX + 32;
    const slotCounters = [0, 0, 0, 0, 0];
    const items = [];

    run.crew.forEach((c) => {
      const i = Math.max(0, Math.min(4, c.deckIdx));
      const cIdx = slotCounters[i]++;
      const nOnDeck = countsPerDeck[i] || 1;
      const stepX = nOnDeck > 1 ? Math.min(48, Math.max(28, (barW - 54) / (nOnDeck - 1))) : 48;
      const targetX = Math.min(rigX + barW - 22, baseX + cIdx * stepX);
      const deckY = rigY + i * (deckH + gap);
      const targetY = deckY + deckH - 3.5;

      const choreo = CREW_CHOREO[c.role] || CREW_CHOREO.driller;
      if (!crewAnimState[c.uid]) {
        crewAnimState[c.uid] = {
          x: targetX, y: targetY,
          offX: 0, offY: 0,
          lean: 0, targetLean: 0,
          stepIdx: (cIdx + i) % choreo.idle.length,
          stepTimer: ((cIdx * 0.47 + i * 0.31) % 1) * 0.4,
          walkPhase: 0,
          wasMoving: false,
          wasWorking: null,
          lanternFrac: 0,
          scanPing: 0,
          flipX: false
        };
      }
      const st = crewAnimState[c.uid];

      const lerp = 1 - Math.exp(-10.5 * dt);
      st.x += (targetX - st.x) * lerp;
      st.y += (targetY - st.y) * lerp;
      const moveDx = targetX - st.x;
      const moveDy = targetY - st.y;
      const moveSpeed = Math.hypot(moveDx, moveDy);
      const isMoving = moveSpeed > 2.5;

      const dk = run.decks[i];
      const isBlocked = dk.state === "flooded" || dk.state === "frozen";
      const isWorking = !isBlocked;

      if (st.wasWorking !== isWorking) {
        st.stepIdx = 0;
        st.stepTimer = ((cIdx * 0.47 + i * 0.31) % 1) * 0.35;
        st.wasWorking = isWorking;
        st.targetLean = 0;
      }

      const seq = isWorking ? choreo.work : choreo.idle;
      if (st.stepIdx >= seq.length) st.stepIdx = 0;

      const speed = drillPulse > 0.05 ? 1.38
        : !isWorking ? 0.95
        : dk.state === "hot" ? 1.18 : 1.0;

      st.stepTimer += dt * speed;
      let step = seq[st.stepIdx];
      let guard = 0;
      while (st.stepTimer >= step.dur && guard < 8) {
        st.stepTimer -= step.dur;
        st.stepIdx = (st.stepIdx + 1) % seq.length;
        step = seq[st.stepIdx];
        if (step.impX) st.offX = Math.max(-5, Math.min(5, st.offX + step.impX));
        if (step.impY) st.offY = Math.max(-4, Math.min(4, st.offY + step.impY));
        st.targetLean = isWorking ? (step.lean || 0) : 0;

        if (!isMoving && isWorking && step.fx) {
          const fxX = st.x + st.offX;
          const fxY = st.y + st.offY;
          if (step.fx === "weld") {
            spawnFlipbook("fx_sparks", fxX + ch * 0.34, fxY - ch * 0.46, 19, 17, { blend: "lighter", alpha: 0.85 });
          } else if (step.fx === "coal") {
            spawnFlipbook("fx_sparks", fxX + ch * 0.42, fxY - ch * 0.52, 16, 16, { vx: 26, vy: -14, blend: "lighter", alpha: 0.82 });
            spawnFlipbook("fx_sparks", fxX + ch * 0.44, fxY - ch * 0.48, 12, 15, { vx: 32, vy: -20, blend: "lighter", alpha: 0.72 });
          } else if (step.fx === "torque" && (dk.state === "hot" || drillPulse > 0.05)) {
            spawnFlipbook("fx_sparks", fxX + ch * 0.28, fxY - ch * 0.38, 16, 18, { blend: "lighter", alpha: 0.75 });
          } else if (step.fx === "scan") {
            st.scanPing = 0.01;
          }
        }
        guard++;
      }

      if (st.scanPing > 0) {
        st.scanPing += dt / 0.55;
        if (st.scanPing >= 1) st.scanPing = 0;
      }

      let arcX = 0;
      let strideBob = 0;
      let fIdx = step.f;
      if (isMoving) {
        arcX = Math.sin(Math.min(1, moveSpeed / 90) * Math.PI) * 9;
        st.walkPhase += moveSpeed * dt * 0.26;
        strideBob = -Math.abs(Math.sin(st.walkPhase)) * Math.min(3.2, moveSpeed * 0.10);
        st.flipX = moveDx < -3.5;
        fIdx = choreo.restFrame !== undefined ? choreo.restFrame : 0;
        st.wasMoving = true;
      } else {
        if (st.wasMoving) {
          st.offY = Math.min(4, st.offY + 1.8);
          st.wasMoving = false;
        }
        st.flipX = false;
      }

      const cx = st.x + arcX + st.offX;
      const cy = st.y + strideBob + st.offY;
      const targetLean = isMoving ? Math.max(-0.12, Math.min(0.12, moveDx * 0.0022 + moveDy * 0.0005)) : st.targetLean;
      st.offX = damp(st.offX, 0, 13, dt);
      st.offY = damp(st.offY, 0, 13, dt);
      st.lean = damp(st.lean, targetLean, 11, dt);
      const targetLantern = (!isMoving && c.role === "medic")
        ? ((fIdx >= 3 && fIdx <= 5) ? 1 : (fIdx === 2 || fIdx === 6) ? 0.5 : 0)
        : 0;
      st.lanternFrac = damp(st.lanternFrac, targetLantern, 9, dt);

      const breath = Math.sin(animTime * (isWorking ? 3.2 : 2.0) + i * 1.3 + cIdx * 2.1) * (isWorking ? 0.007 : 0.009);
      const scaleY = 1 + breath - st.offY * 0.007;
      const scaleX = 1 - breath * 0.5 + st.offY * 0.004;

      items.push({
        c,
        deckIdx: i,
        deckY,
        targetX,
        cx,
        cy,
        ch,
        fIdx,
        lean: st.lean,
        scaleX,
        scaleY,
        flipX: st.flipX,
        isMoving,
        isWorking,
        isSelCrew: uiOpts.selectedCrewUid === c.uid,
        lanternFrac: st.lanternFrac,
        scanPing: st.scanPing
      });
    });

    return items;
  }

  function drawCrewBodyAndLight(ctx, item) {
    const { c, cx, cy, ch, fIdx, lean, scaleX, scaleY, flipX, isWorking, isSelCrew, lanternFrac, scanPing } = item;
    const rDef = D.ROLES[c.role];
    const animKey = rDef.img + "_anim";
    const dir = flipX ? -1 : 1;

    ctx.save();

    // 1. Ground contact shadow + grounded floor ring (replaces flat torso blobs)
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.beginPath();
    ctx.ellipse(cx, cy - 0.5, ch * 0.23, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isSelCrew) {
      const pulse = 0.72 + 0.24 * Math.sin(animTime * 6);
      const rg = ctx.createRadialGradient(cx, cy - 0.5, 2, cx, cy - 0.5, ch * 0.30);
      rg.addColorStop(0, `rgba(240, 182, 90, ${0.36 * pulse})`);
      rg.addColorStop(1, "rgba(240, 182, 90, 0)");
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.ellipse(cx, cy - 0.5, ch * 0.30, 4.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(240, 182, 90, ${0.88 * pulse})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(cx, cy - 0.5, ch * 0.28, 4.2, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // 2. Soft torso back-rim separation glow so dark coats read cleanly against dark machinery
    const rimAlpha = isSelCrew ? 0.20 : isWorking ? 0.12 : 0.07;
    const rim = ctx.createRadialGradient(cx, cy - ch * 0.52, 2, cx, cy - ch * 0.52, ch * 0.44);
    rim.addColorStop(0, `rgba(232, 192, 132, ${rimAlpha})`);
    rim.addColorStop(1, "rgba(232, 192, 132, 0)");
    ctx.fillStyle = rim;
    ctx.beginPath(); ctx.arc(cx, cy - ch * 0.52, ch * 0.44, 0, Math.PI * 2); ctx.fill();

    // 3. Crisp single-frame character draw (zero ghostly crossfades)
    const spriteAlpha = 1.0;
    const drawn = hasImg(animKey) && drawCrewFrameCrisp(ctx, animKey, c.role, fIdx, cx, cy, ch, {
      rot: lean,
      scaleX,
      scaleY,
      flipX,
      alpha: spriteAlpha
    });
    if (!drawn && hasImg(rDef.img)) {
      const img = ASSETS[rDef.img];
      const sc = ch / img.naturalHeight;
      const dw = img.naturalWidth * sc;
      ctx.save();
      ctx.globalAlpha = spriteAlpha;
      ctx.shadowColor = "rgba(0, 0, 0, 0.86)";
      ctx.shadowBlur = 4.5;
      ctx.shadowOffsetY = 1;
      ctx.drawImage(img, cx - dw * 0.5, cy - ch, dw, ch);
      ctx.restore();
    }

    // 4. Diegetic 60 FPS Role Tool Lighting
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    if (c.role === "driller") {
      const hx = cx + dir * ch * 0.07;
      const hy = cy - ch * ((fIdx === 4 || fIdx === 5) ? 0.81 : 0.89);
      const pulse = (isWorking ? 0.34 : 0.18) + 0.06 * Math.sin(animTime * 4.5 + cx);
      const hg = ctx.createRadialGradient(hx, hy, 1, hx, hy, ch * 0.24);
      hg.addColorStop(0, `rgba(255, 224, 150, ${pulse})`);
      hg.addColorStop(1, "rgba(255, 200, 110, 0)");
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(hx, hy, ch * 0.24, 0, Math.PI * 2); ctx.fill();

      // Short subtle headlamp cone forward
      const beamLen = ch * (isWorking ? 0.48 : 0.30);
      const cg = ctx.createLinearGradient(hx, hy, hx + dir * beamLen, hy + ch * 0.10);
      cg.addColorStop(0, `rgba(255, 228, 165, ${isWorking ? 0.22 : 0.12})`);
      cg.addColorStop(1, "rgba(255, 228, 165, 0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(hx, hy - 1.5);
      ctx.lineTo(hx + dir * beamLen, hy - ch * 0.08);
      ctx.lineTo(hx + dir * beamLen, hy + ch * 0.18);
      ctx.lineTo(hx, hy + 2);
      ctx.closePath();
      ctx.fill();
    } else if (c.role === "stoker" && isWorking && (fIdx === 4 || fIdx === 5)) {
      const fx = cx + dir * ch * 0.34;
      const fy = cy - ch * 0.44;
      const flick = 0.68 + 0.32 * Math.sin(animTime * 26 + fIdx);
      const fg = ctx.createRadialGradient(fx, fy, 1, fx, fy, ch * 0.32);
      fg.addColorStop(0, `rgba(255, 178, 86, ${0.42 * flick})`);
      fg.addColorStop(0.55, `rgba(240, 112, 42, ${0.22 * flick})`);
      fg.addColorStop(1, "rgba(240, 90, 30, 0)");
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(fx, fy, ch * 0.32, 0, Math.PI * 2); ctx.fill();
    } else if (c.role === "mechanic" && isWorking && fIdx >= 3 && fIdx <= 6) {
      const wx = cx + dir * ch * 0.34;
      const wy = cy - ch * 0.46;
      const flick = 0.65 + 0.35 * Math.sin(animTime * 38 + fIdx * 2.1);
      const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, ch * 0.34);
      wg.addColorStop(0, `rgba(220, 246, 255, ${0.42 * flick})`);
      wg.addColorStop(0.45, `rgba(255, 174, 82, ${0.26 * flick})`);
      wg.addColorStop(1, "rgba(255, 140, 50, 0)");
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.arc(wx, wy, ch * 0.34, 0, Math.PI * 2); ctx.fill();
    } else if (c.role === "medic") {
      const lx = cx + dir * ch * (0.20 + lanternFrac * 0.12);
      const ly = cy - ch * (0.36 + lanternFrac * 0.28);
      const lGlow = (0.26 + lanternFrac * 0.14) + 0.04 * Math.sin(animTime * 5.2);
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, ch * 0.34);
      lg.addColorStop(0, `rgba(255, 206, 118, ${lGlow})`);
      lg.addColorStop(0.55, `rgba(240, 156, 62, ${lGlow * 0.38})`);
      lg.addColorStop(1, "rgba(240, 156, 62, 0)");
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(lx, ly, ch * 0.34, 0, Math.PI * 2); ctx.fill();
    } else if (c.role === "geologist" && isWorking && fIdx >= 2 && fIdx <= 6) {
      const sx = cx + dir * ch * 0.19;
      const sy = cy - ch * 0.56;
      const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, ch * 0.24);
      sg.addColorStop(0, "rgba(128, 236, 168, 0.28)");
      sg.addColorStop(1, "rgba(128, 236, 168, 0)");
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(sx, sy, ch * 0.24, 0, Math.PI * 2); ctx.fill();
      if (scanPing > 0 && scanPing < 1) {
        ctx.strokeStyle = `rgba(120, 236, 165, ${(1 - scanPing) * 0.68})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(sx, sy, 3 + scanPing * (ch * 0.34), -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.restore();
  }

  function drawCrewBadgeOverlay(ctx, item) {
    const { c, cx, cy, ch, isSelCrew } = item;
    const rDef = D.ROLES[c.role];

    ctx.save();
    // Sleek compact footplate tag leaving boots and legs uncovered
    const bw = 25;
    const bh = 8.5;
    const bx = cx - bw * 0.5;
    const by = cy - 1.5 - bh * 0.5;
    roundRect(ctx, bx, by, bw, bh, 2);
    ctx.fillStyle = isSelCrew ? "#f0b65a" : "rgba(9, 13, 18, 0.92)";
    ctx.fill();
    ctx.strokeStyle = isSelCrew ? "#ffe3a8" : "#5a6d7c";
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.font = "800 6.9px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isSelCrew ? "#0d1115" : "#e8e1d3";
    ctx.fillText(rDef.short, cx, by + bh * 0.5 + 0.4);

    if (isSelCrew) {
      const chevY = cy - ch - 4 + Math.sin(animTime * 6) * 1.5;
      ctx.fillStyle = "#f0b65a";
      ctx.strokeStyle = "#0b1014";
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(cx - 3.6, chevY - 4);
      ctx.lineTo(cx + 3.6, chevY - 4);
      ctx.lineTo(cx, chevY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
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

    const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const visH = Math.min(h, window.innerHeight || h, vvH || h);
    const safe = measureSafeBounds("hud-top", "hud-bottom", 114, 160);
    const topSafe = safe.top + 4;
    const botSafe = safe.bot + 4;
    const availH = Math.max(250, visH - topSafe - botSafe);

    const rigW = Math.min(w - 72, 286);
    const rigX = Math.max(44, (w - rigW) * 0.5);
    const rigY = topSafe + 2 + rigPlungeY;
    const drillH = Math.min(126, Math.max(78, availH * 0.215));
    const rigH = availH - drillH - 6;

    const gap = 8;
    const deckH = (rigH - gap * 4) / 5;
    const drillY = rigY + rigH - 4;

    // 1. MULTI-LAYER CRISP DRILL HEAD:
    //    • 12-Frame Seamless 1-Way Rotating Helical Tungsten Auger (zero oscillation, razor-sharp!)
    //    • Rock-Solid Stationary Armored Collar (zero blur or jitter!)
    //    • Twin Counter-Rotating Painted Tungsten Rotary Cutter Wheels (60 FPS smooth rotation!)
    const driveDeck = run.decks.find((d) => d.id === "drive");
    const isHotDrill = !!(driveDeck && driveDeck.state === "hot");
    const driveSteam = isHotDrill ? 2 : 0;

    const targetDrillFps = drillPulse > 0.05 ? 36 : (isHotDrill ? 22 : 8.5);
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

    // Subtle forged brass bolts along right steel girder & left top/bottom corners
    const rightRivetX = rigX + rigW + 3.5;
    const leftRivetX = rigX - 3.5;
    const rivetYs = [rigY + 2];
    for (let rk = 1; rk < 5; rk++) rivetYs.push(rigY + rk * (deckH + gap) - gap * 0.5);
    rivetYs.push(rigY + rigH - 2);
    rivetYs.forEach((ry, idx) => {
      ctx.fillStyle = "#cf8834";
      ctx.beginPath(); ctx.arc(rightRivetX, ry, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f3c474";
      ctx.beginPath(); ctx.arc(rightRivetX - 0.3, ry - 0.4, 0.65, 0, Math.PI * 2); ctx.fill();
      if (idx === 0 || idx === rivetYs.length - 1) {
        ctx.fillStyle = "#cf8834";
        ctx.beginPath(); ctx.arc(leftRivetX, ry, 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f3c474";
        ctx.beginPath(); ctx.arc(leftRivetX - 0.3, ry - 0.4, 0.65, 0, Math.PI * 2); ctx.fill();
      }
    });

    const pipeX = rigX - 3.5;
    const anyHot = run.decks.some((d) => d.state === "hot");
    ctx.strokeStyle = anyHot ? "#e87838" : "#cf8834";
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(pipeX, rigY + 10); ctx.lineTo(pipeX, rigY + rigH - 10); ctx.stroke();
    // Dual smooth thermal beads rising along the vertical copper pipe
    for (let b = 0; b < 2; b++) {
      const tFrac = (animTime * 0.42 + b * 0.5) % 1;
      const beadY = rigY + rigH - 12 - tFrac * (rigH - 24);
      ctx.fillStyle = anyHot ? "#ffd28a" : "#ffe099";
      ctx.beginPath(); ctx.arc(pipeX, beadY, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    const intent = run.sector ? run.sector.intent : null;
    const targetSet = new Set(intent && intent.targets ? intent.targets : []);
    lastActiveThreats = [];
    if (intent) {
      const mitAll = !!(preview && preview.netDmg <= 0 && !intent.stateApply && !preview.hardRockActive);
      targetSet.forEach((ti) => {
        if (ti >= 0 && ti <= 4) {
          lastActiveThreats.push({ deckIdx: ti, kind: intent.kind, mit: mitAll });
        }
      });
    }

    const hullRatio = run.hull / Math.max(1, run.maxHull);

    // 3. RENDER ALL 5 FULL-WIDTH CUTAWAY DECKS WITH ANIMATED MACHINERY, STATIONED CREW & BINARY STATES
    const selCrewObj = uiOpts.selectedCrewUid ? run.crew.find((c) => c.uid === uiOpts.selectedCrewUid) : null;
    const crewItems = prepareCrewRenderList(run, uiOpts, rigX, rigY, rigW, deckH, gap, dt);
    lastDeckRects = [];
    for (let i = 0; i < 5; i++) {
      const dk = run.decks[i];
      const def = D.DECKS[dk.id];
      const dx = rigX;
      const dy = rigY + i * (deckH + gap);
      lastDeckRects.push({ x: dx, y: dy, w: rigW, h: deckH });

      const isSelDeck = uiOpts.selectedDeckIdx === i;
      const isCrewTargetHint = !!selCrewObj && selCrewObj.deckIdx !== i;
      const isRoleMatchHint = isCrewTargetHint && def.preferredRole === selCrewObj.role;
      const isHot = dk.state === "hot";
      const isFrozen = dk.state === "frozen";
      const isFlooded = dk.state === "flooded";
      const isBlocked = isFrozen || isFlooded;

      // Smoothly interpolate visual room glow & water height
      visSteam[i] = damp(visSteam[i], isHot ? 1.5 : 0.25, 8.5, dt);
      visWaterFrac[i] = damp(visWaterFrac[i], isFlooded ? 0.48 : 0, 5.2, dt);
      if (deckValveFlash[i] > 0) deckValveFlash[i] = Math.max(0, deckValveFlash[i] - dt * 2.6);

      const barW = rigW - 8;

      ctx.save();
      roundRect(ctx, dx, dy, rigW, deckH, 4);
      ctx.clip();

      // Base painted interior with smooth tungsten dim/brighten
      if (hasImg(def.img)) {
        drawCover(ctx, ASSETS[def.img], dx, dy, rigW, deckH);
        const dimAlpha = isFrozen ? 0.46 : isHot ? 0.14 : 0.24 - Math.min(0.14, deckValveFlash[i] * 0.14);
        ctx.fillStyle = `rgba(7, 11, 15, ${dimAlpha})`;
        ctx.fillRect(dx, dy, rigW, deckH);
      } else {
        ctx.fillStyle = "#182026"; ctx.fillRect(dx, dy, rigW, deckH);
      }

      // Active tungsten / thermal room glow
      if (!isBlocked && (isHot || deckValveFlash[i] > 0.05 || drillPulse > 0.05)) {
        const flicker = 0.94 + 0.06 * Math.sin(animTime * 8.5 + i * 2.1);
        const lg = ctx.createRadialGradient(dx + rigW * 0.48, dy + deckH * 0.35, 6, dx + rigW * 0.48, dy + deckH * 0.5, rigW * 0.65);
        lg.addColorStop(0, `rgba(240, 182, 90, ${(isHot ? 0.24 : 0.14) * flicker})`);
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg; ctx.fillRect(dx, dy, rigW, deckH);
      }

      // Brief warm golden flash when activated by card or purged
      if (deckValveFlash[i] > 0) {
        ctx.fillStyle = `rgba(240, 182, 90, ${deckValveFlash[i] * 0.18})`;
        ctx.fillRect(dx, dy, rigW, deckH);
      }

      // A. REAL ANIMATED DECK MACHINERY
      drawDeckAnimatedMachinery(ctx, dk, i, dx, dy, barW, deckH, isFlooded, dt);

      // B. LOCALIZED HULL DAMAGE DECALS + OCCASIONAL SPARKS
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

      // C. BINARY FROZEN STATE: Frost veil + painted icicles & crystals
      if (isFrozen) {
        ctx.fillStyle = "rgba(116, 194, 222, 0.22)";
        ctx.fillRect(dx, dy, rigW, deckH);

        const icicleSpots = [0.20, 0.52, 0.84];
        for (let k = 0; k < 3; k++) {
          const ix = dx + barW * icicleSpots[(k + i) % 3];
          drawSheetFrame(ctx, "fx_water_ice", 3, ix, dy + 2, 24, 22, { anchorY: 0.0, alpha: 0.90, flipX: k % 2 === 1 });
        }
        drawSheetFrame(ctx, "fx_water_ice", 4, dx + rigW - 14, dy + deckH - 2, 20, 22, { anchorY: 1.0, alpha: 0.84 });
        drawSheetFrame(ctx, "fx_water_ice", 5, dx + 14, dy + 18, 24, 24, { alpha: 0.68, rot: i * 0.8 });
        drawSheetFrame(ctx, "fx_water_ice", 5, dx + rigW - 18, dy + 22, 20, 20, { alpha: 0.60, rot: -i });
      }

      // D. BINARY HOT STATE: Ember tint + smooth flames & pressurized steam puffs
      if (isHot) {
        const hotPulse = 0.85 + 0.15 * Math.sin(animTime * 6 + i);
        ctx.fillStyle = `rgba(240, 118, 42, ${0.16 * hotPulse})`;
        ctx.fillRect(dx, dy, rigW, deckH);

        const flameXs = [0.24, 0.72];
        for (let f = 0; f < 2; f++) {
          const fx = dx + barW * flameXs[f];
          const fPhase = animTime * (9.5 + f * 1.4) + i * 2 + f * 3;
          drawSheetFrameSmooth(ctx, "fx_flames", fPhase, fx, dy + deckH - 2, 26, 26, {
            alpha: 0.84,
            blend: "lighter",
            flipX: f % 2 === 1
          });
        }
        if (Math.random() < 1.5 * dt) {
          const side = Math.random() < 0.5 ? 1 : -1;
          spawnFlipbook(
            "fx_steam",
            side < 0 ? dx + 12 : dx + rigW - 12,
            dy + deckH * (0.35 + Math.random() * 0.35),
            34,
            11,
            { vx: -side * 18, vy: -16, rot: -side * 0.7, alpha: 0.68, grow: 22 }
          );
        }
      }

      // E. STATIONED SPECIALISTS
      crewItems.forEach((item) => {
        if (!item.isMoving && item.deckIdx === i) drawCrewBodyAndLight(ctx, item);
      });

      // F. SMOOTH 60 FPS FLUID FLOOD WATER
      drawFloodWater(ctx, i, dx, dy, rigW, barW, deckH, dk, dt);

      // Top full-width Nameplate + Binary State Pill
      ctx.fillStyle = "rgba(7, 11, 15, 0.84)";
      roundRect(ctx, dx + 4, dy + 2.5, barW, 14, 2); ctx.fill();

      ctx.font = "800 8px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = dk.lv >= 2 ? "#f0b65a" : "#e8e1d3";
      ctx.fillText(`${i + 1}. ${def.short}${dk.lv >= 2 ? " ★" : ""}`, dx + 8, dy + 12);

      const stLabel = isHot ? "🔥 CHAUD ×2"
        : isFlooded ? "💧 INONDÉ"
        : isFrozen ? "❄️ GELÉ" : "";
      if (stLabel) {
        ctx.textAlign = "right";
        ctx.fillStyle = isHot ? "#ffb366" : isFlooded ? "#8ce0fa" : "#b6ecff";
        ctx.fillText(stLabel, dx + barW - 2, dy + 12);
      }

      // Bottom-right concise deck passive engine tag
      const tagTxt = dk.lv >= 2 ? def.shortTagLv2 : def.shortTag;
      if (tagTxt) {
        ctx.font = "900 7.6px ui-monospace, monospace";
        const crewRight = crewItems.reduce((mx, it) => (!it.isMoving && it.deckIdx === i ? Math.max(mx, it.targetX - dx + 15) : mx), 16);
        const maxPillW = Math.max(66, barW - crewRight);
        const tw = Math.min(maxPillW, ctx.measureText(tagTxt).width + 10);
        const px = dx + rigW - tw - 4;
        const py = dy + deckH - 15.5;
        ctx.fillStyle = isFlooded ? "rgba(16, 42, 56, 0.92)"
          : isFrozen ? "rgba(16, 36, 48, 0.92)"
          : isHot ? "rgba(62, 28, 12, 0.92)"
          : "rgba(9, 15, 19, 0.88)";
        roundRect(ctx, px, py, tw, 13, 2.5); ctx.fill();
        ctx.strokeStyle = isFlooded || isFrozen ? "#74c2de"
          : (isHot || deckValveFlash[i] > 0.1) ? "#f0b65a" : "#3a4b56";
        ctx.lineWidth = 0.9; ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillStyle = isFlooded || isFrozen ? "#9ce1f7"
          : isHot ? "#ffd28a"
          : deckValveFlash[i] > 0.1 ? "#9de8ac" : "#c4d0d6";
        ctx.fillText(tagTxt, px + tw * 0.5, py + 9.2, tw - 4);
      }

      ctx.restore();

      // Deck Outer Border
      ctx.save();
      roundRect(ctx, dx, dy, rigW, deckH, 4);
      ctx.strokeStyle = isSelDeck ? "#f0b65a"
        : isRoleMatchHint ? `rgba(240, 182, 90, ${0.72 + 0.28 * Math.sin(animTime * 6)})`
        : isCrewTargetHint ? `rgba(105, 201, 124, ${0.48 + 0.30 * Math.sin(animTime * 5)})`
        : isHot ? "#ee8838"
        : (isFlooded || isFrozen) ? "#63b7d4" : "#3a4650";
      ctx.lineWidth = (isSelDeck || isRoleMatchHint) ? 2.4 : isCrewTargetHint ? 1.8 : (isHot || isBlocked) ? 1.6 : 1.2;
      ctx.stroke();

      if (isRoleMatchHint) {
        const mbW = 54, mbH = 13;
        const mbX = dx + rigW - mbW - 6;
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

      // Left-side Arrow-Linked Tactical Threat Telegraph
      if (intent && targetSet.has(i)) {
        drawThreatTelegraph(ctx, dx, dy, deckH, intent, preview, i);
      }

      hitRegions.push({ kind: "deckBody", deckIdx: i, x: dx, y: dy, w: rigW, h: deckH });
    }

    // 4. MOVING CREW (Crossing Between Decks) + COMPACT FOOTPLATE BADGES + HIT REGIONS
    crewItems.forEach((item) => {
      if (item.isMoving) drawCrewBodyAndLight(ctx, item);
    });
    crewItems.forEach((item) => {
      drawCrewBadgeOverlay(ctx, item);
      hitRegions.push({
        kind: "crew",
        uid: item.c.uid,
        deckIdx: item.deckIdx,
        x: item.targetX - 19,
        y: item.deckY + 14,
        w: 38,
        h: deckH - 16
      });
    });

    // 5. INTER-DECK VERTICAL BINARY PREVIEW ARROWS (🔥 ▲ Heat / 💧 ▼ Water / Vaporize / Overheat)
    if (preview && preview.verticalArrows && preview.verticalArrows.length > 0) {
      const byBoundary = [[], [], [], []];
      preview.verticalArrows.forEach((lnk) => {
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
          const pw = ctx.measureText(lnk.label).width + 10;
          const ph = 12.5;
          roundRect(ctx, curX, beamY - ph * 0.5, pw, ph, 3);
          const bgCol = lnk.kind === "heat" ? "#3b230f"
            : lnk.kind === "water" ? "#112f3f"
            : lnk.kind === "overheat" ? "#4c1b10" : "#16301d";
          const bdCol = lnk.kind === "heat" ? "#f0b65a"
            : lnk.kind === "water" ? "#74c2de"
            : lnk.kind === "overheat" ? "#ff7a45" : "#69c97c";
          ctx.fillStyle = bgCol; ctx.fill();
          ctx.strokeStyle = bdCol; ctx.lineWidth = 1.0; ctx.stroke();
          ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
          ctx.fillText(lnk.label, curX + pw * 0.5, beamY + 2.8);
          ctx.restore();

          if (lnk.kind === "water" && Math.random() < 3.0 * dt) {
            const dropX = rigX + 44 + Math.random() * (rigW - 100);
            spawnSpriteDebris("fx_water_ice", 0, dropX, beamY + 4, 15, 0, 55, { g: 140, life: 0.45, rot: 0, vrot: 0, alpha: 0.82 });
          }
          curX += pw + 4;
        });
      });
    }

    // 5B. RIGHT-SIDE VERTICAL DEPTH & MILESTONE SHAFT GAUGE
    {
      const _run = run;
      if (_run && _run.sector) {
        const sec = _run.sector;
        const targetD = Math.max(1, sec.targetDepth || 100);
        const railX = rigX + rigW + 8;
        const railY = rigY + 10;
        const railW = 7;
        const railH = Math.max(80, rigH + drillH - 28);
        const pctNow = Math.max(0, Math.min(1, (sec.drilled || 0) / targetD));
        const showLbl = (w - (railX + railW)) >= 22;

        ctx.save();
        roundRect(ctx, railX, railY, railW, railH, 3);
        ctx.fillStyle = "rgba(8, 13, 18, 0.88)";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "#364654";
        ctx.stroke();

        // Current drilled depth (#69c97c)
        if (pctNow > 0) {
          ctx.fillStyle = "#69c97c";
          ctx.fillRect(railX + 1.5, railY + 1, railW - 3, pctNow * (railH - 2));
        }

        // Current depth horizon line
        const curY = railY + 1 + pctNow * (railH - 2);
        ctx.fillStyle = "#c9f6d2";
        ctx.fillRect(railX - 2, curY - 1, railW + 4, 2);

        // Mid-sector geological pocket / Boss Verrou pin
        const msList = sec.milestones || [];
        msList.forEach((ms, mIdx) => {
          const frac = Math.max(0.06, Math.min(0.95, (ms.depth || 0) / targetD));
          const my = railY + frac * railH;
          const col = ms.triggered ? "#69c97c" : ms.kind === "boss_lock" ? "#df5442" : "#f0b65a";
          ctx.fillStyle = col;
          ctx.fillRect(railX - 3, my - 1.5, railW + 6, 3);
          if (showLbl) {
            const tag = ms.kind === "boss_lock" ? `V${mIdx + 1}` : "POCHE";
            ctx.font = "900 7.6px ui-monospace, SFMono-Regular, Menlo, monospace";
            const tw = ctx.measureText(tag).width + 6;
            const lx = railX + railW + 4;
            roundRect(ctx, lx, my - 6.5, tw, 13, 2);
            ctx.fillStyle = ms.triggered ? "rgba(18, 36, 24, 0.85)" : "rgba(10, 15, 20, 0.90)";
            ctx.fill();
            ctx.strokeStyle = col;
            ctx.lineWidth = 0.8;
            ctx.stroke();
            ctx.fillStyle = col;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(tag, lx + tw * 0.5, my + 0.5);
          }
        });
        ctx.restore();
      }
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
