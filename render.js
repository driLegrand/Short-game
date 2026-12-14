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

  const ASSET_FILES = [
    "bg_hangar.jpg", "bg_map.jpg", "bg_blueprint.jpg",
    "rig_anvil.png", "rig_salamander.png", "rig_astrolabe.png",
    "bg_s1.jpg", "bg_s2.jpg", "bg_s3.jpg", "bg_s4.jpg",
    "deck_boiler.jpg", "deck_drive.jpg", "deck_pump.jpg", "deck_quarters.jpg",
    "deck_workshop.jpg", "deck_sonar.jpg", "deck_cryo.jpg", "deck_greenhouse.jpg",
    "deck_overcharge.jpg", "deck_airlock.jpg", "deck_turbine.jpg", "deck_extractor.jpg",
    "deck_infirmary.jpg",
    "drill_spin.png",
    "crew_driller.png", "crew_stoker.png", "crew_mechanic.png", "crew_geologist.png", "crew_medic.png",
    "crew_driller_anim.png", "crew_stoker_anim.png", "crew_mechanic_anim.png", "crew_geologist_anim.png", "crew_medic_anim.png",
    "fx_flames.png", "fx_steam.png", "fx_sparks.png", "fx_electric.png",
    "fx_water_ice.png", "fx_debris_dmg.png", "fx_machinery.png", "fx_water_wave.png",
    "boss_1.jpg", "boss_2.jpg", "boss_3.jpg", "boss_4.jpg",
    "ev_workshop.jpg", "ev_camp.jpg", "ev_vein.jpg", "ev_rest.jpg",
    "end_victory.jpg", "end_defeat.jpg"
  ];
  const ASSETS = {};

  ASSET_FILES.forEach((fn) => {
    const key = fn.split(".")[0];
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { if (img.naturalWidth > 0) ASSETS[key] = img; };
    img.src = fn;
  });

  function hasImg(key) { return !!(ASSETS[key] && ASSETS[key].naturalWidth > 0); }
  function getLoadedAssetInfo() {
    const keys = ASSET_FILES.map((f) => f.split(".")[0]);
    return { loaded: keys.filter((k) => hasImg(k)).length, total: keys.length };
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
    fx_water_wave:       { frames: 6, anchorY: 1.00 },
    drill_spin:          { frames: 4, anchorY: 0.00 },
    crew_driller_anim:   { frames: 4, anchorX: 0.50, anchorY: 0.99 },
    crew_stoker_anim:    { frames: 4, anchorX: 0.38, anchorY: 0.99 },
    crew_mechanic_anim:  { frames: 4, anchorX: 0.50, anchorY: 0.99 },
    crew_geologist_anim: { frames: 4, anchorX: 0.50, anchorY: 0.99 },
    crew_medic_anim:     { frames: 4, anchorX: 0.50, anchorY: 0.99 }
  };

  let animTime = 0;
  let drillPhase = 0;
  let scrollY = 0;
  let scrollVel = 0;
  let shakeTime = 0;
  let shakeMag = 0;
  let drillPulse = 0;
  let shieldFlash = 0;
  let impactFlash = 0;
  let hangarLaunchProg = 0;
  let hitRegions = [];
  let lastDeckRects = [];
  let lastBpNodePos = {};
  let lastDrillTip = { x: 200, y: 500 };

  const crewVisPos = {};
  const crewAnimPhase = {};
  const crewLastFrame = {};

  // Ambient snowflakes for Hangar skylight
  const SNOW = [];
  for (let i = 0; i < 42; i++) {
    SNOW.push({
      x: (i * 0.097 + 0.13) % 1,
      y: (i * 0.173 + 0.07) % 1,
      vx: 8 + (i % 4) * 5,
      vy: 16 + (i % 5) * 6,
      r: 0.9 + (i % 3) * 0.55
    });
  }

  // Sprite-based VFX pools (zero ugly raw circle blobs!)
  const fxAnims = [];   // One-shot flipbook sprite animations (sparks, steam, electric, flames)
  const spriteParticles = []; // Small painted physical sprites (ice shards, basalt chunks, gravel, bubbles, splashes)
  const floats = [];

  // ========================================================================
  // SPRITE SHEET DRAWING PRIMITIVES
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
    if (opts.flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, fi * fw, 0, fw, fh, -drawW * ax, -drawH * ay, drawW, drawH);
    ctx.restore();
  }

  function spawnFlipbook(sheetKey, x, y, size, fps = 12, opts = {}) {
    if (fxAnims.length > 48) fxAnims.shift();
    const meta = SHEETS[sheetKey] || { frames: 6 };
    fxAnims.push({
      key: sheetKey,
      x, y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      size,
      fps,
      t: 0,
      dur: meta.frames / fps,
      rot: opts.rot || 0,
      alpha: opts.alpha !== undefined ? opts.alpha : 0.95,
      blend: opts.blend || null,
      flipX: !!opts.flipX,
      deckIdx: opts.deckIdx !== undefined ? opts.deckIdx : -1
    });
  }

  function spawnSpriteDebris(sheetKey, frameIdx, x, y, size, vx, vy, opts = {}) {
    if (spriteParticles.length > 56) spriteParticles.shift();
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
    floats.push({ x, y, text, color, life: 1.45, maxLife: 1.45 });
  }

  // ========================================================================
  // GAMEPLAY FX TRIGGERS (All Sprite-Based!)
  // ========================================================================
  function triggerFX(ev) {
    const run = SZ.Engine.getRun();
    const stratumIdx = run ? run.stratum : 1;

    if (ev.type === "turnResolve") {
      scrollVel = Math.min(540, 150 + (ev.drillGain || 0) * 6.5);
      drillPulse = 0.92;
      shakeTime = ev.netHullDmg > 0 ? 0.48 : 0.24;
      shakeMag = ev.netHullDmg > 0 ? 7.0 : 2.6;

      if (ev.blocked > 0) shieldFlash = 0.85;
      if (ev.netHullDmg > 0) impactFlash = 0.72;

      // Spark bursts & steam jets around the spinning drill head
      spawnFlipbook("fx_sparks", lastDrillTip.x, lastDrillTip.y - 6, 56, 13, { blend: "lighter" });
      spawnFlipbook("fx_sparks", lastDrillTip.x - 24, lastDrillTip.y - 18, 38, 15, { blend: "lighter", rot: -0.4 });
      spawnFlipbook("fx_sparks", lastDrillTip.x + 24, lastDrillTip.y - 18, 38, 15, { blend: "lighter", rot: 0.4 });
      spawnFlipbook("fx_steam", lastDrillTip.x - 42, lastDrillTip.y - 30, 46, 10, { vx: -28, vy: -18, rot: -0.6, alpha: 0.78 });
      spawnFlipbook("fx_steam", lastDrillTip.x + 42, lastDrillTip.y - 30, 46, 10, { vx: 28, vy: -18, rot: 0.6, alpha: 0.78 });

      // Stratum-matched rock/ice debris sprites flying outward with spin & gravity!
      const debrisFrame = stratumIdx <= 2 ? 0 : (stratumIdx === 3 ? 1 : 2);
      for (let k = 0; k < 7; k++) {
        const side = k % 2 === 0 ? -1 : 1;
        const fUse = k % 3 === 0 ? 2 : debrisFrame;
        spawnSpriteDebris(
          "fx_debris_dmg", fUse,
          lastDrillTip.x + side * (8 + Math.random() * 24),
          lastDrillTip.y - 6 - Math.random() * 14,
          13 + Math.random() * 11,
          side * (42 + Math.random() * 88),
          -(55 + Math.random() * 95),
          { g: 260, life: 0.65 + Math.random() * 0.35 }
        );
      }

      // If hull took damage, burst sparks & electric crackle on bottom decks
      if (ev.netHullDmg > 0 && lastDeckRects[4]) {
        const r = lastDeckRects[4];
        spawnFlipbook("fx_sparks", r.x + 28, r.y + r.h * 0.5, 48, 14, { blend: "lighter" });
        spawnFlipbook("fx_electric", r.x + r.w * 0.55, r.y + r.h * 0.45, 52, 14, { blend: "lighter" });
      }

      if (ev.drillGain > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 26, `+${ev.drillGain} m`, "#f0b65a");
      if (ev.netHullDmg > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 52, `-${ev.netHullDmg} COQUE`, "#df5442");
      else if (ev.blocked > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 52, `BOUCLIER (${ev.blocked}B)`, "#74c2de");
    } else if (ev.type === "vent" && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      // Twin pressurized steam puffs shooting out left & right of purged deck!
      spawnFlipbook("fx_steam", r.x + 6, r.y + r.h * 0.55, 62, 10, { vx: -36, vy: -22, rot: -1.15, alpha: 0.92 });
      spawnFlipbook("fx_steam", r.x + r.w - 6, r.y + r.h * 0.55, 62, 10, { vx: 36, vy: -22, rot: 1.15, alpha: 0.92 });
      spawnFlipbook("fx_steam", r.x + r.w * 0.45, r.y + r.h * 0.4, 52, 11, { vy: -28, alpha: 0.85 });
      spawnFloat(r.x + r.w * 0.5, r.y + 8, "PURGE -35°C", "#74c2de");
    } else if (ev.type === "drillBurst") {
      scrollVel = 400;
      drillPulse = 0.78;
      spawnFlipbook("fx_sparks", lastDrillTip.x, lastDrillTip.y - 8, 62, 13, { blend: "lighter" });
      spawnFlipbook("fx_steam", lastDrillTip.x, lastDrillTip.y - 24, 54, 10, { vy: -26, alpha: 0.85 });
      spawnFloat(lastDrillTip.x, lastDrillTip.y - 22, `+${ev.amount} m`, "#69c97c");
    } else if (ev.type === "hangarLaunch") {
      hangarLaunchProg = 0.01;
    } else if (ev.type === "bpUpgrade" && lastBpNodePos[ev.upgradeId]) {
      const p = lastBpNodePos[ev.upgradeId];
      spawnFlipbook("fx_sparks", p.x, p.y, 58, 14, { blend: "lighter" });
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

      const fade = Math.min(1, (p.life / p.maxLife) * 1.4);
      drawSheetFrame(ctx, p.key, p.frameIdx, p.x, p.y, p.size, p.size, {
        rot: p.rot,
        alpha: p.alpha * fade
      });
    }

    // 2. Flipbook sprite animations (sparks, steam, flames, electric)
    for (let i = fxAnims.length - 1; i >= 0; i--) {
      const a = fxAnims[i];
      a.t += dt;
      if (a.t >= a.dur) { fxAnims.splice(i, 1); continue; }
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      const frame = Math.floor(a.t * a.fps);
      drawSheetFrame(ctx, a.key, frame, a.x, a.y, a.size, a.size, {
        rot: a.rot,
        alpha: a.alpha,
        blend: a.blend,
        flipX: a.flipX
      });
    }

    // 3. Crisp floating readout texts
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt; f.y -= 26 * dt;
      if (f.life <= 0) { floats.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.font = "900 13px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#05070a";
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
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

    if (hasImg("bg_hangar")) drawCover(ctx, ASSETS.bg_hangar, 0, 0, w, h, 0.55);
    else { ctx.fillStyle = "#0b1117"; ctx.fillRect(0, 0, w, h); }

    ctx.save();
    SNOW.forEach((s) => {
      s.x = (s.x + (s.vx * dt) / w) % 1;
      s.y = (s.y + (s.vy * dt) / h) % 0.24;
      ctx.fillStyle = "rgba(210, 236, 250, 0.38)";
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
      if (Math.random() < 0.35) {
        spawnFlipbook("fx_steam", cx + (Math.random() - 0.5) * 48, bayBot - 12, 54, 11, { vy: -30, alpha: 0.78 });
      }
      if (hangarLaunchProg >= 1) hangarLaunchProg = 0;
    }

    const dropOffset = hangarLaunchProg > 0 ? hangarLaunchProg * hangarLaunchProg * (bayH * 0.9) : 0;
    const swayX = Math.sin(animTime * 0.75) * 1.8;
    const swayY = dropOffset;

    const rigMaxH = Math.min(bayH * 0.88, 340);
    const rigMaxW = Math.min(w * 0.52, 210);
    const rigCenterY = bayTop + bayH * 0.50 + swayY;

    ctx.save();
    ctx.strokeStyle = "rgba(130, 146, 158, 0.65)";
    ctx.lineWidth = 2;
    const topAttachY = rigCenterY - rigMaxH * 0.44;
    ctx.beginPath();
    ctx.moveTo(cx - 26, Math.max(0, bayTop - 30)); ctx.lineTo(cx - 26 + swayX, topAttachY);
    ctx.moveTo(cx + 26, Math.max(0, bayTop - 30)); ctx.lineTo(cx + 26 + swayX, topAttachY);
    ctx.stroke();

    // Subtle atmospheric steam vent rising from Salamander/Anvil in the hangar
    if (unlocked && Math.random() < 0.025) {
      spawnFlipbook("fx_steam", cx + swayX + (Math.random() - 0.5) * 28, topAttachY + 8, 34, 8, { vy: -18, alpha: 0.48 });
    }

    if (unlocked && ch.id === "astrolabe") {
      const p = (animTime * 0.55) % 1;
      ctx.strokeStyle = `rgba(116, 194, 222, ${(1 - p) * 0.45})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx + swayX, rigCenterY - rigMaxH * 0.14, 18 + p * 74, 0, Math.PI * 2); ctx.stroke();
    }

    if (hasImg(ch.rigImg)) {
      const img = ASSETS[ch.rigImg];
      const sc = Math.min(rigMaxW / img.naturalWidth, rigMaxH / img.naturalHeight);
      const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      ctx.save();
      if (!unlocked) ctx.globalAlpha = 0.42;
      ctx.drawImage(img, cx + swayX - dw * 0.5, rigCenterY - dh * 0.5, dw, dh);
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

    // Pressure Gauge Hotspot (Lower-Left)
    const pCx = Math.max(46, w * 0.14), pCy = bayBot - 36;
    ctx.save();
    ctx.fillStyle = "rgba(10, 15, 20, 0.88)";
    ctx.beginPath(); ctx.arc(pCx, pCy, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#cf8834"; ctx.lineWidth = 2.2; ctx.stroke();
    const asc = meta.selectedAscension || 1;
    const needleA = Math.PI * 0.8 + ((asc - 1) / 4) * (Math.PI * 1.4);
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
    const rx = rigPos.x + (run.map.currentNodeId ? 24 : 0);
    const ry = rigPos.y;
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
  function drawStratumBackground(ctx, w, h, stratumIdx, isBoss) {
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

  // Animated Mechanical Elements Inside Each Deck (gears, turbines, valves, radar, embers!)
  function drawDeckAnimatedMachinery(ctx, dk, i, dx, dy, barW, deckH, isFlooded) {
    if (isFlooded) return;
    const active = dk.steam > 0 || drillPulse > 0.05;
    const spinRate = dk.steam > 0 ? (1.8 + dk.steam * 1.45) : (drillPulse > 0.05 ? 3.5 : 0.25);
    const id = dk.id;
    const midY = dy + deckH * 0.56;

    if (id === "drive") {
      // Interlocking spinning iron gears in center transmission shaft
      const gx = dx + barW * 0.56;
      drawSheetFrame(ctx, "fx_machinery", 0, gx, midY, 34, 34, { rot: animTime * spinRate, alpha: 0.9 });
      drawSheetFrame(ctx, "fx_machinery", 0, gx + 24, midY - 10, 20, 20, { rot: -animTime * spinRate * 1.65, alpha: 0.85 });
      if (dk.steam >= 2 && Math.random() < 0.025) {
        spawnFlipbook("fx_steam", gx - 16, dy + deckH * 0.4, 28, 10, { vy: -14, alpha: 0.6 });
      }
    } else if (id === "boiler") {
      // Glowing firebox embers + real 6-frame looping flame inside furnace grate!
      const fx = dx + barW * 0.28;
      const fy = dy + deckH * 0.84;
      const pulse = 0.78 + 0.22 * Math.sin(animTime * 6 + i);
      drawSheetFrame(ctx, "fx_machinery", 3, fx, fy - 4, 24, 24, { alpha: 0.82 * pulse, blend: "lighter" });
      const fSize = dk.steam > 0 ? 34 : 24;
      const fFrame = Math.floor(animTime * (dk.steam > 0 ? 11 : 7) + i * 2) % 6;
      drawSheetFrame(ctx, "fx_flames", fFrame, fx, fy + 2, fSize, fSize, { alpha: 0.92, blend: "lighter" });
      // Rotating valve wheel on right manifold when steam > 0
      drawSheetFrame(ctx, "fx_machinery", 2, dx + barW * 0.78, midY, 20, 20, { rot: animTime * (dk.steam > 0 ? 1.8 : 0.15), alpha: 0.88 });
    } else if (id === "overcharge") {
      // Intense looping flames & spinning copper turbine core
      const cx = dx + barW * 0.54;
      drawSheetFrame(ctx, "fx_machinery", 3, cx, midY, 30, 30, { alpha: 0.85, blend: "lighter" });
      if (dk.temp >= 45 || dk.steam > 0) {
        const fFrame = Math.floor(animTime * 12 + i) % 6;
        drawSheetFrame(ctx, "fx_flames", fFrame, cx, dy + deckH * 0.86, 36, 36, { alpha: 0.92, blend: "lighter" });
      }
    } else if (id === "turbine") {
      // Fast spinning copper turbine + iron flywheel gear
      drawSheetFrame(ctx, "fx_machinery", 1, dx + barW * 0.48, midY, 34, 34, { rot: animTime * (spinRate * 1.4), alpha: 0.92 });
      drawSheetFrame(ctx, "fx_machinery", 0, dx + barW * 0.74, midY + 4, 22, 22, { rot: -animTime * spinRate, alpha: 0.85 });
    } else if (id === "cryo") {
      // Spinning copper fan + pulsing cryo ice core
      drawSheetFrame(ctx, "fx_machinery", 1, dx + barW * 0.30, midY, 32, 32, { rot: -animTime * (spinRate * 1.2), alpha: 0.90 });
      const cryoScale = 22 + Math.sin(animTime * 3.5) * 2.5;
      drawSheetFrame(ctx, "fx_machinery", 5, dx + barW * 0.66, midY, cryoScale, cryoScale, { alpha: dk.steam > 0 ? 0.95 : 0.62 });
    } else if (id === "sonar" || id === "relay") {
      // Rotating radar sweep dial in the console center!
      const sx = dx + barW * 0.55;
      const spd = dk.steam > 0 ? 2.4 : 0.7;
      drawSheetFrame(ctx, "fx_machinery", 4, sx, midY - 2, 30, 30, { rot: animTime * spd, alpha: dk.steam > 0 ? 0.95 : 0.70 });
    } else if (id === "pump" || id === "airlock") {
      // Turning red valve wheel + gentle bubbles when active
      drawSheetFrame(ctx, "fx_machinery", 2, dx + barW * 0.66, midY, 24, 24, { rot: animTime * (active ? 2.2 : 0.2), alpha: 0.90 });
      if (dk.steam > 0 && Math.random() < 0.04) {
        spawnSpriteDebris("fx_water_ice", 2, dx + barW * 0.45, dy + deckH * 0.7, 14, (Math.random() - 0.5) * 14, -26, { g: -12, life: 0.7, vrot: 0.5 });
      }
    } else if (id === "extractor" || id === "workshop") {
      // Heavy crusher / workshop gear turning
      drawSheetFrame(ctx, "fx_machinery", 0, dx + barW * 0.48, midY + 2, 28, 28, { rot: animTime * spinRate, alpha: 0.88 });
      drawSheetFrame(ctx, "fx_machinery", 0, dx + barW * 0.66, midY + 6, 18, 18, { rot: -animTime * spinRate * 1.5, alpha: 0.84 });
      if (dk.steam > 0 && Math.random() < 0.03) {
        spawnFlipbook("fx_sparks", dx + barW * 0.56, midY, 28, 14, { blend: "lighter" });
      }
    }
  }

  function drawDrillScene(ctx, w, h, uiOpts, dt) {
    const run = SZ.Engine.getRun();
    const stratumIdx = run ? run.stratum : 1;
    const isBoss = !!(run && run.sector && run.sector.isBoss);

    ctx.save();
    if (shakeTime > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * (shakeTime / 0.45);
      const sy = (Math.random() - 0.5) * shakeMag * (shakeTime / 0.45);
      ctx.translate(sx, sy);
    }

    drawStratumBackground(ctx, w, h, stratumIdx, isBoss);
    if (!run || run.status !== "drill") { ctx.restore(); return; }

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
    const rigY = topSafe + 2;
    const drillH = Math.min(132, Math.max(84, availH * 0.225));
    const rigH = availH - drillH - 6;

    const gap = 8;
    const deckH = (rigH - gap * 4) / 5;
    const drillY = rigY + rigH - 4;

    // 1. TRUE 4-FRAME ROTATING FULL-WIDTH DRILL HEAD (Collar locked, blades spin!)
    const driveDeck = run.decks.find((d) => d.id === "drive");
    const driveSteam = driveDeck ? driveDeck.steam : 0;
    const isHotDrill = driveDeck && driveDeck.temp >= 45;

    const drillFps = drillPulse > 0.05 ? 16 : (driveSteam > 0 ? 5.5 + driveSteam * 2.5 : 2.2);
    drillPhase = (drillPhase + dt * drillFps) % 4;
    const drillFrame = Math.floor(drillPhase);

    ctx.save();
    const targetW = Math.min(rigW + 18, drillH * 2.15);
    const targetH = Math.min(drillH + 10, targetW * (240 / 420));
    const cxHead = rigX + rigW * 0.5;
    const dyHead = drillY - 2;
    lastDrillTip = { x: cxHead, y: dyHead + targetH - 6 };

    if (isHotDrill || drillPulse > 0.05) {
      const glowI = drillPulse > 0.05 ? 0.50 : 0.22 + 0.10 * Math.sin(animTime * 4);
      const dg = ctx.createRadialGradient(lastDrillTip.x, lastDrillTip.y - 12, 4, lastDrillTip.x, lastDrillTip.y - 12, targetW * 0.42);
      dg.addColorStop(0, `rgba(255, 166, 56, ${glowI})`);
      dg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = dg;
      ctx.fillRect(cxHead - targetW * 0.5, dyHead, targetW, targetH + 14);
    }

    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 14;
    drawSheetFrame(ctx, "drill_spin", drillFrame, cxHead, dyHead, targetW, targetH, { anchorX: 0.5, anchorY: 0.0 });
    ctx.shadowBlur = 0;

    // Live grinding sparks & tiny rock chips while drill is spinning fast!
    if (drillPulse > 0.05 && Math.random() < 0.35) {
      const debrisF = stratumIdx <= 2 ? 0 : (stratumIdx === 3 ? 1 : 2);
      const side = Math.random() < 0.5 ? -1 : 1;
      spawnSpriteDebris("fx_debris_dmg", debrisF, lastDrillTip.x + side * 12, lastDrillTip.y - 4, 11 + Math.random() * 8, side * (35 + Math.random() * 70), -(45 + Math.random() * 65), { g: 240, life: 0.5 });
      if (Math.random() < 0.5) spawnFlipbook("fx_sparks", lastDrillTip.x + (Math.random() - 0.5) * 26, lastDrillTip.y - 4, 34, 15, { blend: "lighter" });
    } else if (driveSteam > 0 && Math.random() < 0.04 * driveSteam) {
      spawnFlipbook("fx_sparks", lastDrillTip.x + (Math.random() - 0.5) * 18, lastDrillTip.y - 6, 26, 14, { blend: "lighter" });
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
    const tFrac = (animTime * 0.45) % 1;
    const beadY = invertedHeat ? rigY + 12 + tFrac * (rigH - 24) : rigY + rigH - 12 - tFrac * (rigH - 24);
    ctx.fillStyle = "#ffe099";
    ctx.beginPath(); ctx.arc(pipeX, beadY, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const deckThreats = [[], [], [], [], []];
    if (preview && preview.threatOutcomes) {
      preview.threatOutcomes.forEach((out) => {
        (out.targets || []).forEach((ti) => {
          if (ti >= 0 && ti <= 4) deckThreats[ti].push(out);
        });
      });
    }

    const hullRatio = run.hull / Math.max(1, run.maxHull);

    // 3. RENDER ALL 5 CUTAWAY DECKS WITH ANIMATED MACHINERY & SMALL VARIED SPRITE FX
    lastDeckRects = [];
    for (let i = 0; i < 5; i++) {
      const dk = run.decks[i];
      const def = D.DECKS[dk.id];
      const rep = preview && preview.deckReports ? preview.deckReports[i] : null;
      const dx = rigX;
      const dy = rigY + i * (deckH + gap);
      lastDeckRects.push({ x: dx, y: dy, w: rigW, h: deckH });

      const isSelDeck = uiOpts.selectedDeckIdx === i;
      const isCrewTargetHint = !!uiOpts.selectedCrewUid;
      const nextTemp = rep ? rep.nextTemp : dk.temp;
      const isOverheat = dk.temp >= limit - 10 || nextTemp >= limit;
      const isFrozen = dk.temp < 0;
      const isFlooded = rep && rep.status === "flooded";

      const ctrlW = 62;
      const barW = rigW - ctrlW - 9;

      ctx.save();
      roundRect(ctx, dx, dy, rigW, deckH, 4);
      ctx.clip();

      // Base painted interior
      if (hasImg(def.img)) {
        drawCover(ctx, ASSETS[def.img], dx, dy, rigW, deckH);
        ctx.fillStyle = dk.steam > 0 ? "rgba(8, 12, 15, 0.14)" : "rgba(6, 10, 14, 0.42)";
        ctx.fillRect(dx, dy, rigW, deckH);
      } else {
        ctx.fillStyle = "#182026"; ctx.fillRect(dx, dy, rigW, deckH);
      }

      // Active tungsten room glow
      if (dk.steam > 0 && !isFlooded) {
        const lg = ctx.createRadialGradient(dx + barW * 0.45, dy + deckH * 0.35, 6, dx + barW * 0.45, dy + deckH * 0.5, barW * 0.65);
        lg.addColorStop(0, `rgba(240, 182, 90, ${0.14 + dk.steam * 0.05})`);
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg; ctx.fillRect(dx, dy, barW + 6, deckH);
      }

      // A. REAL ANIMATED DECK MACHINERY (gears, turbines, valves, radar, furnace flames!)
      drawDeckAnimatedMachinery(ctx, dk, i, dx, dy, barW, deckH, isFlooded);

      // B. LOCALIZED HULL DAMAGE DECALS + OCCASIONAL SPARKS (No giant static frame!)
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
          if (sp.frame === 4 && Math.random() < 0.018) {
            spawnFlipbook("fx_sparks", sx, sy, 26, 14, { blend: "lighter" });
          }
        }
      }

      // C. HYBRID WATER: Subtle translucent depth tint + TRUE 6-FRAME ANIMATED WAVE STRIP + BUBBLES + SHORT-CIRCUIT ARCS!
      if (dk.water > 0) {
        const waterFrac = dk.water === 1 ? 0.30 : dk.water === 2 ? 0.56 : 0.80;
        const surfY = dy + deckH * (1 - waterFrac);

        // Subtle dark turquoise underwater tint
        const wg = ctx.createLinearGradient(0, surfY, 0, dy + deckH);
        wg.addColorStop(0, "rgba(26, 110, 134, 0.38)");
        wg.addColorStop(1, "rgba(10, 44, 58, 0.62)");
        ctx.fillStyle = wg;
        ctx.fillRect(dx, surfY, rigW, dy + deckH - surfY);

        // True 6-frame animated waterline wave crest strip!
        const waveFrame = Math.floor(animTime * 7.5 + i * 2) % 6;
        const waveH = Math.min(26, deckH * 0.34);
        drawSheetFrame(ctx, "fx_water_wave", waveFrame, dx + rigW * 0.5, surfY + 7, rigW + 8, waveH, {
          anchorX: 0.5, anchorY: 1.0, alpha: 0.90
        });

        // Rising painted bubble clusters inside water
        if (Math.random() < 0.045 * dk.water) {
          spawnSpriteDebris(
            "fx_water_ice", 2,
            dx + 16 + Math.random() * (barW - 20),
            dy + deckH - 4,
            10 + Math.random() * 8,
            (Math.random() - 0.5) * 10,
            -(22 + Math.random() * 18),
            { g: -8, life: 0.55, vrot: 0.3, alpha: 0.82 }
          );
        }

        // Crackling 6-frame cyan short-circuit electric arcs on flooded decks (>= 2 water)!
        if (dk.water >= 2 && Math.random() < 0.04) {
          spawnFlipbook(
            "fx_electric",
            dx + 26 + Math.random() * (barW - 40),
            dy + deckH * (0.28 + Math.random() * 0.35),
            34 + Math.random() * 14,
            15,
            { blend: "lighter", rot: (Math.random() - 0.5) * 0.8 }
          );
        }
      }

      // D. FROST: Subtle cold tint + small varied painted icicles, crystal clusters & rime patches!
      if (isFrozen) {
        const cold = Math.min(1, Math.max(0.35, (-dk.temp + 4) / 34));
        ctx.fillStyle = `rgba(116, 194, 222, ${0.14 * cold})`;
        ctx.fillRect(dx, dy, rigW, deckH);

        // Varied small frost props positioned cleanly around the edges (center machinery stays clear!)
        const icicleSpots = [0.20, 0.52, 0.84];
        const count = dk.temp <= -18 ? 3 : 2;
        for (let k = 0; k < count; k++) {
          const ix = dx + barW * icicleSpots[(k + i) % 3];
          drawSheetFrame(ctx, "fx_water_ice", 3, ix, dy + 2, 24, 22, { anchorY: 0.0, alpha: 0.88 * cold, flipX: k % 2 === 1 });
        }
        // Floor corner glacial crystal shard & delicate frost rime star
        drawSheetFrame(ctx, "fx_water_ice", 4, dx + barW - 14, dy + deckH - 2, 20, 22, { anchorY: 1.0, alpha: 0.82 * cold });
        drawSheetFrame(ctx, "fx_water_ice", 5, dx + 14, dy + 18, 24, 24, { alpha: 0.65 * cold, rot: i * 0.8 });
        if (dk.temp <= -15) {
          drawSheetFrame(ctx, "fx_water_ice", 5, dx + barW - 18, dy + 22, 20, 20, { alpha: 0.58 * cold, rot: -i });
        }
      }

      // E. OVERHEAT: Small animated 6-frame flames & periodic pressurized steam puffs!
      if (dk.temp >= 52 || isOverheat) {
        const hotIntensity = isOverheat ? 0.20 : Math.min(0.14, (dk.temp - 48) / 180);
        ctx.fillStyle = `rgba(240, 118, 42, ${hotIntensity})`;
        ctx.fillRect(dx, dy, rigW, deckH);

        const flameCount = isOverheat ? 3 : (dk.temp >= 65 ? 2 : 1);
        const flameXs = [0.22, 0.72, 0.48];
        for (let f = 0; f < flameCount; f++) {
          const fx = dx + barW * flameXs[(f + i) % 3];
          const fIdx = Math.floor(animTime * (10 + f * 1.5) + i * 2 + f * 3) % 6;
          const fSz = isOverheat ? 28 + (f % 2) * 6 : 22;
          drawSheetFrame(ctx, "fx_flames", fIdx, fx, dy + deckH - 2, fSz, fSz, {
            alpha: isOverheat ? 0.90 : 0.72,
            blend: "lighter",
            flipX: f % 2 === 1
          });
        }
        // Periodic pressurized steam hiss from pipes when hot!
        if (Math.random() < (isOverheat ? 0.045 : 0.018)) {
          const side = Math.random() < 0.5 ? 1 : -1;
          spawnFlipbook(
            "fx_steam",
            side < 0 ? dx + 12 : dx + barW - 8,
            dy + deckH * (0.35 + Math.random() * 0.35),
            34,
            10,
            { vx: -side * 16, vy: -14, rot: -side * 0.7, alpha: 0.72 }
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
      ctx.strokeStyle = dk.steam > 0 ? "#a8702a" : "#2f3a44";
      ctx.lineWidth = 1; ctx.stroke();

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
        : isCrewTargetHint ? `rgba(105, 201, 124, ${0.55 + 0.35 * Math.sin(animTime * 5)})`
        : isOverheat ? "#df5442"
        : dk.steam > 0 ? "#a8702a" : "#3a4650";
      ctx.lineWidth = (isSelDeck || isCrewTargetHint) ? 2.2 : 1.2;
      ctx.stroke();
      ctx.restore();

      // Left-side readable Threat Tag
      if (deckThreats[i].length > 0) {
        const th = deckThreats[i][0];
        const mit = th.mitigatedPct >= 95;
        const bw = 38, bh = 18;
        const bx = Math.max(3, dx - bw - 6);
        const by = dy + deckH * 0.5 - bh * 0.5;
        ctx.save();
        roundRect(ctx, bx, by, bw, bh, 3);
        ctx.fillStyle = mit ? "#17331e"
          : th.kind === "water" || th.kind === "ice" ? "#122f3e"
          : th.kind === "heat" || th.kind === "hard" ? "#422211" : "#451612";
        ctx.fill();
        ctx.strokeStyle = mit ? "#69c97c"
          : th.kind === "water" || th.kind === "ice" ? "#74c2de"
          : th.kind === "heat" || th.kind === "hard" ? "#f0b65a" : "#df5442";
        ctx.lineWidth = 1.4; ctx.stroke();
        ctx.font = "900 8.5px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = mit ? "#9be8aa" : "#ffffff";
        ctx.fillText(th.shortTag, bx + bw * 0.5, by + 12);
        ctx.restore();

        hitRegions.push({ kind: "threatBadge", deckIdx: i, x: bx - 3, y: by - 4, w: bw + 6, h: bh + 8 });
      }

      hitRegions.push({ kind: "deckBody", deckIdx: i, x: dx, y: dy, w: rigW - ctrlW - 4, h: deckH });
      hitRegions.push({ kind: "steamMinus", deckIdx: i, x: ctrlX, y: dy, w: ctrlW * 0.5, h: deckH });
      hitRegions.push({ kind: "steamPlus", deckIdx: i, x: ctrlX + ctrlW * 0.5, y: dy, w: ctrlW * 0.5, h: deckH });
    }

    // 4. TRUE 4-FRAME ANIMATED SPECIALISTS (Real Work Gestures — Zero Cheap Bouncing!)
    const slotCounters = [0, 0, 0, 0, 0];
    run.crew.forEach((c) => {
      const i = c.deckIdx;
      const cIdx = slotCounters[i]++;
      const rect = lastDeckRects[i];
      if (!rect) return;
      const targetX = rect.x + 26 + cIdx * 40;
      const targetY = rect.y + rect.h - 2;

      if (!crewVisPos[c.uid]) crewVisPos[c.uid] = { x: targetX, y: targetY };
      const lerp = 1 - Math.exp(-13 * dt);
      crewVisPos[c.uid].x += (targetX - crewVisPos[c.uid].x) * lerp;
      crewVisPos[c.uid].y += (targetY - crewVisPos[c.uid].y) * lerp;

      const cx = crewVisPos[c.uid].x;
      const cy = crewVisPos[c.uid].y;
      const ch = Math.min(rect.h - 12, 46);
      const rDef = D.ROLES[c.role];
      const animKey = rDef.img + "_anim";
      const isSelCrew = uiOpts.selectedCrewUid === c.uid;
      const dk = run.decks[i];

      // Determine frame rate: lively work cycle when powered or drilling, calm idle glance otherwise
      const isWorking = dk.steam > 0 || drillPulse > 0.05 || dk.id === "boiler";
      if (crewAnimPhase[c.uid] === undefined) crewAnimPhase[c.uid] = (cIdx * 1.3 + i * 0.7) % 4;
      const fps = drillPulse > 0.05 ? 6.5 : (isWorking ? 3.8 : 0.75);
      crewAnimPhase[c.uid] = (crewAnimPhase[c.uid] + dt * fps) % 4;
      const fIdx = isWorking ? Math.floor(crewAnimPhase[c.uid]) : (Math.floor(crewAnimPhase[c.uid]) === 1 ? 1 : 0);

      // Sync real spark flipbook to Mechanic's welding frame (frame 2)!
      if (c.role === "mechanic" && isWorking && fIdx === 2 && crewLastFrame[c.uid] !== 2) {
        spawnFlipbook("fx_sparks", cx + 18, cy - ch * 0.45, 24, 15, { blend: "lighter" });
      }
      crewLastFrame[c.uid] = fIdx;

      ctx.save();
      if (isSelCrew) {
        ctx.fillStyle = "rgba(240, 182, 90, 0.30)";
        ctx.beginPath(); ctx.arc(cx, cy - ch * 0.48, ch * 0.52, 0, Math.PI * 2); ctx.fill();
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
        drawSheetFrame(ctx, animKey, fIdx, cx, cy, drawW, ch, {
          anchorX: meta.anchorX, anchorY: meta.anchorY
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

          // Small painted splash / droplet falling through grate when water drips down!
          if (lnk.kind === "water" && Math.random() < 0.055) {
            const dropX = rigX + 44 + Math.random() * (rigW - 120);
            spawnSpriteDebris("fx_water_ice", 0, dropX, beamY + 4, 15, 0, 55, { g: 140, life: 0.45, rot: 0, vrot: 0, alpha: 0.82 });
          }
          curX += pw + 4;
        });
      });
    }

    // 6. TURN RESOLUTION SHIELD DOME & IMPACT FLASH OVERLAYS
    if (shieldFlash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, shieldFlash * 1.2);
      ctx.strokeStyle = "#74c2de";
      ctx.shadowColor = "#74c2de"; ctx.shadowBlur = 18;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(rigX - 10, rigY - 4);
      ctx.quadraticCurveTo(rigX - 28, rigY + rigH * 0.5, rigX - 10, rigY + rigH + 4);
      ctx.stroke();
      ctx.restore();
    }

    if (impactFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(223, 84, 66, ${impactFlash * 0.24})`;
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
    const dt = Math.min(0.1, rawDt);

    animTime += dt;
    if (scrollVel > 0.5) {
      scrollY += scrollVel * dt;
      scrollVel *= Math.pow(0.06, dt);
    } else {
      scrollY += 4.5 * dt;
    }
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (drillPulse > 0) drillPulse = Math.max(0, drillPulse - dt);
    if (shieldFlash > 0) shieldFlash = Math.max(0, shieldFlash - dt);
    if (impactFlash > 0) impactFlash = Math.max(0, impactFlash - dt);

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
