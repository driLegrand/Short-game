/* ==========================================================================
   STRATE ZÉRO v4 — Fullscreen 2D Canvas Renderer for ALL 4 Game Screens:
   1. Hangar Polaire (Interactive Base de Surface)
   2. Table à Dessin Blueprint (Interactive Permanent Engineering Plans)
   3. Coupe Géologique (Organic Carved Tunnels & Sonar Map)
   4. Forage 2D (Proportional Wide Drill, 4 Painted State Overlays, Boss Pit,
      Smooth Crew Slide & Animated Turn Resolution FX)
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
    "drill_head.png",
    "crew_driller.png", "crew_stoker.png", "crew_mechanic.png", "crew_geologist.png", "crew_medic.png",
    "fx_frost.png", "fx_overheat.png", "fx_water.png", "fx_damage.png",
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

  let animTime = 0;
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

  // Smooth crew sprite positions for animated deck transitions
  const crewVisPos = {};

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

  const particles = [];
  const floats = [];

  function spawnParticles(x, y, color, count, speed = 90, gravity = 130) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 18 + Math.random() * speed;
      particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 26,
        r: 1.4 + Math.random() * 2.3,
        life: 0.38 + Math.random() * 0.55, maxLife: 0.93,
        color, g: gravity
      });
    }
  }

  function spawnFloat(x, y, text, color) {
    floats.push({ x, y, text, color, life: 1.45, maxLife: 1.45 });
  }

  function triggerFX(ev) {
    const run = SZ.Engine.getRun();
    const stCol = run ? SZ.Engine.getStratum().themeColor : "#74c2de";

    if (ev.type === "turnResolve") {
      scrollVel = Math.min(520, 140 + (ev.drillGain || 0) * 6.5);
      drillPulse = 0.85;
      shakeTime = ev.netHullDmg > 0 ? 0.52 : 0.30;
      shakeMag = ev.netHullDmg > 0 ? 8.5 : 3.6;

      if (ev.blocked > 0) shieldFlash = 0.85;
      if (ev.netHullDmg > 0) impactFlash = 0.75;

      // Rich rock-chip & spark spray around the wide drill head
      spawnParticles(lastDrillTip.x, lastDrillTip.y, stCol, 24, 150, 180);
      spawnParticles(lastDrillTip.x, lastDrillTip.y, "#f0b65a", 16, 130, 140);
      spawnParticles(lastDrillTip.x - 42, lastDrillTip.y - 22, stCol, 8, 95, 160);
      spawnParticles(lastDrillTip.x + 42, lastDrillTip.y - 22, stCol, 8, 95, 160);

      if (ev.drillGain > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 22, `+${ev.drillGain} m`, "#f0b65a");
      if (ev.netHullDmg > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 48, `-${ev.netHullDmg} COQUE`, "#df5442");
      else if (ev.blocked > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 48, `BOUCLIER (${ev.blocked}B)`, "#74c2de");
    } else if (ev.type === "vent" && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      spawnParticles(r.x + 8, r.y + r.h * 0.5, "#e6f2f7", 14, 110, -40);
      spawnParticles(r.x + r.w - 8, r.y + r.h * 0.5, "#e6f2f7", 14, 110, -40);
      spawnFloat(r.x + r.w * 0.5, r.y + 8, "PURGE -35°C", "#74c2de");
    } else if (ev.type === "drillBurst") {
      scrollVel = 380;
      drillPulse = 0.7;
      spawnParticles(lastDrillTip.x, lastDrillTip.y, "#f0b65a", 24, 145, 140);
      spawnFloat(lastDrillTip.x, lastDrillTip.y - 20, `+${ev.amount} m`, "#69c97c");
    } else if (ev.type === "hangarLaunch") {
      hangarLaunchProg = 0.01;
    } else if (ev.type === "bpUpgrade" && lastBpNodePos[ev.upgradeId]) {
      const p = lastBpNodePos[ev.upgradeId];
      spawnParticles(p.x, p.y, "#f0b65a", 18, 95, 40);
      spawnParticles(p.x, p.y, "#69c97c", 12, 75, -20);
      spawnFloat(p.x, p.y - 16, "INSTALLÉ ✓", "#69c97c");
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

  function updateAndDrawParticles(ctx, dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt; f.y -= 26 * dt;
      if (f.life <= 0) floats.splice(i, 1);
    }

    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    floats.forEach((f) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.font = "900 13px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#05070a";
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    });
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
      // Armored shield plate
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.85, -r * 0.45); ctx.lineTo(r * 0.7, r * 0.5); ctx.lineTo(0, r); ctx.lineTo(-r * 0.7, r * 0.5); ctx.lineTo(-r * 0.85, -r * 0.45);
      ctx.closePath(); ctx.stroke();
    } else if (id === "meta_scrap") {
      // Wrench cross
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.7); ctx.lineTo(r * 0.7, r * 0.7);
      ctx.moveTo(r * 0.7, -r * 0.7); ctx.lineTo(-r * 0.7, r * 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2); ctx.fill();
    } else if (id === "meta_steam") {
      // Valve wheel
      ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); ctx.stroke();
      }
    } else if (id === "meta_reroll") {
      // Circular refresh arc
      ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0.4, Math.PI * 1.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.75); ctx.lineTo(r * 0.85, -r * 0.35); ctx.lineTo(r * 0.35, -r * 0.35); ctx.closePath(); ctx.fill();
    } else if (id === "meta_morale") {
      // Warm flame / rations spark
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.9, 0, 0, r * 0.9); ctx.quadraticCurveTo(-r * 0.9, 0, 0, -r); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * 0.18, r * 0.28, 0, Math.PI * 2); ctx.fill();
    } else if (id === "meta_relic") {
      // Diamond artifact
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
    } else if (id === "meta_cores") {
      // Core sample cylinder / auger
      ctx.beginPath(); ctx.moveTo(-r * 0.65, -r * 0.75); ctx.lineTo(r * 0.65, -r * 0.75); ctx.lineTo(0, r * 0.95); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.1); ctx.lineTo(r * 0.4, -r * 0.1); ctx.stroke();
    } else {
      // Repair cross (meta_heal)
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
      if (Math.random() < 0.85) spawnParticles(cx + (Math.random() - 0.5) * 44, bayBot - 16, "#d9e7ee", 2, 75, 40);
      if (hangarLaunchProg >= 1) hangarLaunchProg = 0;
    }

    const dropOffset = hangarLaunchProg > 0 ? hangarLaunchProg * hangarLaunchProg * (bayH * 0.9) : 0;
    const swayX = hangarLaunchProg > 0 ? Math.sin(animTime * 42) * 2.5 : Math.sin(animTime * 0.9) * 3.2;
    const swayY = Math.sin(animTime * 1.45) * 2.4 + dropOffset;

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

    if (unlocked) {
      if (ch.id === "salamander") {
        const g = ctx.createRadialGradient(cx + swayX, rigCenterY + 12, 8, cx + swayX, rigCenterY + 12, rigMaxW * 0.72);
        g.addColorStop(0, `rgba(240, 134, 46, ${0.24 + 0.08 * Math.sin(animTime * 4)})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(cx - rigMaxW, rigCenterY - rigMaxH * 0.55, rigMaxW * 2, rigMaxH * 1.1);
      } else if (ch.id === "astrolabe") {
        const p = (animTime * 0.55) % 1;
        ctx.strokeStyle = `rgba(116, 194, 222, ${(1 - p) * 0.45})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx + swayX, rigCenterY - rigMaxH * 0.14, 18 + p * 74, 0, Math.PI * 2); ctx.stroke();
      } else {
        const g = ctx.createRadialGradient(cx + swayX, rigCenterY, 10, cx + swayX, rigCenterY, rigMaxW * 0.65);
        g.addColorStop(0, "rgba(217, 147, 59, 0.14)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(cx - rigMaxW, rigCenterY - rigMaxH * 0.55, rigMaxW * 2, rigMaxH * 1.1);
      }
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
    drawGearIcon(ctx, bCx, bCy - 2, 11, canBuyAny ? "#69c97c" : "#f0b65a");
    ctx.fillStyle = "rgba(9, 13, 17, 0.90)";
    roundRect(ctx, bCx - 28, bCy + 16, 56, 15, 2); ctx.fill();
    ctx.font = "900 9px ui-monospace, monospace";
    ctx.fillStyle = canBuyAny ? "#69c97c" : "#e8e1d3"; ctx.textAlign = "center";
    ctx.fillText("PLANS", bCx, bCy + 26.5);
    ctx.restore();
    hitRegions.push({ kind: "hangarBench", x: bCx - 30, y: bCy - 28, w: 60, h: 62 });

    updateAndDrawParticles(ctx, dt);
  }

  // ========================================================================
  // SCENE 2: INTERACTIVE BLUEPRINT DRAFTING TABLE (Permanent Plans)
  // ========================================================================
  function drawBlueprintScene(ctx, w, h, uiOpts, dt) {
    const meta = SZ.Engine.getMeta();

    // 1. Fullscreen Prussian-Blue Blueprint Schematic
    if (hasImg("bg_blueprint")) {
      drawCover(ctx, ASSETS.bg_blueprint, 0, 0, w, h, 0.5);
    } else {
      ctx.fillStyle = "#0e2236";
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle dark blue vignette to maximize node contrast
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

    // 2. Render all 8 Engineering Nodes + Stepped Circuit Leader Lines into the Rig Schematic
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

      // Technical stepped leader circuit line
      ctx.save();
      const lit = lv > 0;
      const lineCol = maxed ? "#69c97c" : isSel ? "#f0b65a" : lit ? "#cf8834" : "rgba(180, 210, 232, 0.45)";
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = (isSel || lit) ? 2.0 : 1.2;
      if (!lit && !isSel) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(kneeX, ny);
      ctx.lineTo(ax, clampedAy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target anchor solder dot on the rig blueprint
      ctx.fillStyle = lineCol;
      ctx.beginPath(); ctx.arc(ax, clampedAy, isSel ? 4.2 : 3.0, 0, Math.PI * 2); ctx.fill();

      // Animated energy pulse gliding along active upgraded circuits!
      if (lit || isSel) {
        const t = (animTime * 0.65 + u.bpRow * 0.25) % 1;
        let px, py;
        if (t < 0.5) {
          const u1 = t * 2;
          px = nx + (kneeX - nx) * u1; py = ny;
        } else {
          const u2 = (t - 0.5) * 2;
          px = kneeX + (ax - kneeX) * u2; py = ny + (clampedAy - ny) * u2;
        }
        ctx.fillStyle = maxed ? "#b8f7c4" : "#ffe6ad";
        ctx.beginPath(); ctx.arc(px, py, 2.6, 0, Math.PI * 2); ctx.fill();
      }

      // Node Halo (pulsing emerald if affordable, crisp gold if selected)
      const rad = isSel ? 23 : 20;
      if (canBuy) {
        const pulse = 0.5 + 0.5 * Math.sin(animTime * 4.8 + u.bpRow);
        ctx.strokeStyle = `rgba(105, 201, 124, ${0.45 + 0.45 * pulse})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(nx, ny, rad + 5, 0, Math.PI * 2); ctx.stroke();
      } else if (isSel) {
        ctx.strokeStyle = "#f0b65a";
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(nx, ny, rad + 4, 0, Math.PI * 2); ctx.stroke();
      }

      // Node Body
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

      // Segmented level arc around top rim
      if (lv > 0) {
        const frac = lv / u.maxLv;
        ctx.strokeStyle = maxed ? "#7ce090" : "#f0b65a";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(nx, ny, rad - 3, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
        ctx.stroke();
      }

      // Engraved vector icon inside node
      const icoCol = maxed ? "#7ce090" : (isSel || lit) ? "#f0b65a" : canBuy ? "#9de8ac" : "#9dbbd1";
      drawBlueprintIcon(ctx, u.id, nx, ny, 9, icoCol);

      // Compact Nameplate + Level Stamp beneath node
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

    updateAndDrawParticles(ctx, dt);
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
    const bob = Math.sin(animTime * 3) * 1.8;
    const rx = rigPos.x + (run.map.currentNodeId ? 24 : 0);
    const ry = rigPos.y + bob;
    if (hasImg(ch.rigImg)) {
      const img = ASSETS[ch.rigImg];
      const sc = 36 / img.naturalHeight;
      const dw = img.naturalWidth * sc;
      ctx.save();
      ctx.shadowColor = "rgba(240, 182, 90, 0.55)"; ctx.shadowBlur = 10;
      ctx.drawImage(img, rx - dw * 0.5, ry - 18, dw, 36);
      ctx.restore();
    }

    updateAndDrawParticles(ctx, dt);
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
  // SCENE 4: DRILLING 2D CUTAWAY (Wide Drill + 4 Painted FX + Boss Pit + Animations)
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

    // During a Boss fight, blend the painted Boss formation looming at the bottom of the pit!
    const bossKey = "boss_" + stratumIdx;
    if (isBoss && hasImg(bossKey)) {
      const bH = h * 0.34;
      const bY = h - bH;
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

    // Dynamic safe bounds measured from real HUD + visualViewport
    const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const visH = Math.min(h, window.innerHeight || h, vvH || h);
    const safe = measureSafeBounds("hud-top", "hud-bottom", 108, 98);
    const topSafe = safe.top + 4;
    const botSafe = safe.bot + 4;
    const availH = Math.max(260, visH - topSafe - botSafe);

    // Proportional rig width + full-width panoramic drill head!
    const rigW = Math.min(w - 64, 294);
    const rigX = Math.max(46, (w - rigW) * 0.5 + 10);
    const rigY = topSafe + 2;
    const drillH = Math.min(132, Math.max(84, availH * 0.225));
    const rigH = availH - drillH - 6;

    const gap = 8;
    const deckH = (rigH - gap * 4) / 5;
    const drillY = rigY + rigH - 4;

    // 1. FULL-WIDTH PROPORTIONAL DRILL HEAD BOLTED FLUSH UNDER DECK 5
    const driveDeck = run.decks.find((d) => d.id === "drive");
    const isHotDrill = driveDeck && driveDeck.temp >= 45;
    const vibX = drillPulse > 0 ? Math.sin(animTime * 80) * 3.2 : Math.sin(animTime * 18) * 0.45;
    const vibY = drillPulse > 0 ? Math.abs(Math.sin(animTime * 36)) * 4.5 : 0;

    ctx.save();
    if (hasImg("drill_head")) {
      const img = ASSETS.drill_head;
      const targetW = Math.min(rigW + 18, drillH * 2.18);
      const targetH = Math.min(drillH + 10, targetW * (img.naturalHeight / img.naturalWidth));
      const dxHead = rigX + rigW * 0.5 - targetW * 0.5 + vibX;
      const dyHead = drillY - 2 + vibY;

      lastDrillTip = { x: rigX + rigW * 0.5, y: dyHead + targetH - 6 };

      // Molten amber heat aura under the auger when heated (>=45C) or actively biting rock!
      if (isHotDrill || drillPulse > 0.05) {
        const glowI = drillPulse > 0.05 ? 0.55 : 0.25 + 0.12 * Math.sin(animTime * 4);
        const dg = ctx.createRadialGradient(lastDrillTip.x, lastDrillTip.y - 12, 4, lastDrillTip.x, lastDrillTip.y - 12, targetW * 0.42);
        dg.addColorStop(0, `rgba(255, 166, 56, ${glowI})`);
        dg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = dg;
        ctx.fillRect(dxHead, dyHead, targetW, targetH + 16);
      }

      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 16;
      ctx.drawImage(img, dxHead, dyHead, targetW, targetH);
      ctx.shadowBlur = 0;
    } else {
      lastDrillTip = { x: rigX + rigW * 0.5, y: drillY + drillH - 6 };
      ctx.fillStyle = "#515f68";
      ctx.beginPath();
      ctx.moveTo(rigX + vibX, drillY); ctx.lineTo(rigX + rigW + vibX, drillY); ctx.lineTo(lastDrillTip.x + vibX, lastDrillTip.y);
      ctx.closePath(); ctx.fill();
    }

    if (drillPulse > 0.05 && Math.random() < 0.85) {
      const stCol = SZ.Engine.getStratum().themeColor;
      spawnParticles(lastDrillTip.x + (Math.random() - 0.5) * 34, lastDrillTip.y, "#f0b65a", 2, 90, 150);
      spawnParticles(lastDrillTip.x + (Math.random() - 0.5) * 44, lastDrillTip.y - 6, stCol, 2, 80, 170);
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
    const beadY = invertedHeat
      ? rigY + 12 + tFrac * (rigH - 24)
      : rigY + rigH - 12 - tFrac * (rigH - 24);
    ctx.fillStyle = "#ffe099";
    ctx.beginPath(); ctx.arc(pipeX, beadY, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Map per-deck threats
    const deckThreats = [[], [], [], [], []];
    if (preview && preview.threatOutcomes) {
      preview.threatOutcomes.forEach((out) => {
        (out.targets || []).forEach((ti) => {
          if (ti >= 0 && ti <= 4) deckThreats[ti].push(out);
        });
      });
    }

    const hullRatio = run.hull / Math.max(1, run.maxHull);

    // 3. RENDER ALL 5 STACKED CUTAWAY DECKS + PAINTED STATE OVERLAYS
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

      // Active steam tungsten glow
      if (dk.steam > 0 && !isFlooded) {
        const lg = ctx.createRadialGradient(dx + rigW * 0.42, dy + deckH * 0.35, 6, dx + rigW * 0.42, dy + deckH * 0.5, rigW * 0.52);
        lg.addColorStop(0, `rgba(240, 182, 90, ${0.15 + dk.steam * 0.06})`);
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg; ctx.fillRect(dx, dy, rigW, deckH);
      }

      // PAINTED OVERLAY 1: Floodwater (fx_water.png) with live wave sway & bubbles!
      if (dk.water > 0) {
        const waterLvl = dk.water === 1 ? 0.42 : dk.water === 2 ? 0.72 : 0.96;
        if (hasImg("fx_water")) {
          const sway = Math.sin(animTime * 2.4 + i * 1.3) * 8;
          const img = ASSETS.fx_water;
          const drawH = deckH * 1.42;
          // Shift image up according to water level (waterline sits at ~52% of fx_water.png)
          const wy = dy + deckH - waterLvl * deckH - drawH * 0.46;
          ctx.save();
          ctx.globalAlpha = dk.water === 1 ? 0.74 : 0.90;
          ctx.drawImage(img, dx - 10 + sway, wy, rigW + 20, drawH);
          ctx.restore();
        } else {
          const wh = deckH * waterLvl;
          ctx.fillStyle = "rgba(42, 134, 166, 0.45)";
          ctx.fillRect(dx, dy + deckH - wh, rigW, wh);
        }
        // Subtle animated bubbles in flooded deck
        if (Math.random() < 0.09 * dk.water) {
          spawnParticles(dx + 18 + Math.random() * (rigW - 88), dy + deckH - 4, "#a8e6f7", 1, 22, -55);
        }
      }

      // PAINTED OVERLAY 2: Crystalline Frost (fx_frost.png) when < 0°C!
      if (isFrozen) {
        const cold = Math.min(1, Math.max(0.42, (-dk.temp + 6) / 34));
        if (hasImg("fx_frost")) {
          ctx.save();
          ctx.globalAlpha = cold;
          ctx.drawImage(ASSETS.fx_frost, dx, dy, rigW, deckH);
          ctx.restore();
        }
        ctx.fillStyle = `rgba(116, 194, 222, ${0.14 * cold})`;
        ctx.fillRect(dx, dy, rigW, deckH);
      }

      // PAINTED OVERLAY 3: Overheat Embers & Steam Jets (fx_overheat.png) when hot/overheating!
      if (dk.temp >= 52 || isOverheat) {
        const pulse = 0.65 + 0.35 * Math.sin(animTime * (isOverheat ? 6.5 : 2.8));
        const heatAlpha = isOverheat ? Math.min(0.95, 0.62 * pulse + 0.25) : Math.min(0.55, (dk.temp - 48) / 55);
        if (hasImg("fx_overheat")) {
          ctx.save();
          ctx.globalAlpha = heatAlpha;
          ctx.drawImage(ASSETS.fx_overheat, dx, dy, rigW, deckH);
          ctx.restore();
        }
        if (isOverheat && Math.random() < 0.16) {
          spawnParticles(dx + 12 + Math.random() * (rigW - 80), dy + deckH - 6, "#ff9944", 1, 35, -75);
        }
      }

      // PAINTED OVERLAY 4: Structural Hull Damage (fx_damage.png) on low hull or impact flash!
      const showDamage = (hullRatio < 0.65 && i >= 3) || (hullRatio < 0.38 && i >= 1) || (impactFlash > 0.05 && deckThreats[i].length > 0);
      if (showDamage && hasImg("fx_damage")) {
        const dmgAlpha = impactFlash > 0.05
          ? Math.min(1, 0.55 + impactFlash)
          : Math.min(0.88, (0.72 - hullRatio) * 1.4);
        ctx.save();
        ctx.globalAlpha = dmgAlpha;
        ctx.drawImage(ASSETS.fx_damage, dx, dy, rigW, deckH);
        ctx.restore();
        if (hullRatio < 0.45 && Math.random() < 0.05) {
          spawnParticles(dx + 10, dy + deckH * 0.5, "#f0b65a", 2, 50, 120);
        }
      }

      // Top-left Nameplate + Current -> Next Temperature
      const ctrlW = 62;
      const barW = rigW - ctrlW - 9;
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

    // 4. SMOOTH SLIDING CREW SPRITES PASS (with Rested Aura, Fatigue Sweat & Work Sparks!)
    const slotCounters = [0, 0, 0, 0, 0];
    run.crew.forEach((c) => {
      const i = c.deckIdx;
      const cIdx = slotCounters[i]++;
      const rect = lastDeckRects[i];
      if (!rect) return;
      const targetX = rect.x + 24 + cIdx * 36;
      const targetY = rect.y + rect.h - 3;

      if (!crewVisPos[c.uid]) crewVisPos[c.uid] = { x: targetX, y: targetY };
      const lerp = 1 - Math.exp(-13 * dt);
      crewVisPos[c.uid].x += (targetX - crewVisPos[c.uid].x) * lerp;
      crewVisPos[c.uid].y += (targetY - crewVisPos[c.uid].y) * lerp;

      const cx = crewVisPos[c.uid].x;
      const cy = crewVisPos[c.uid].y;
      const ch = Math.min(rect.h - 14, 42);
      const rDef = D.ROLES[c.role];
      const isSelCrew = uiOpts.selectedCrewUid === c.uid;
      const dk = run.decks[i];

      ctx.save();
      if (isSelCrew) {
        ctx.fillStyle = "rgba(240, 182, 90, 0.30)";
        ctx.beginPath(); ctx.arc(cx, cy - ch * 0.5, ch * 0.55, 0, Math.PI * 2); ctx.fill();
      } else if (c.restedBoost > 0) {
        ctx.fillStyle = `rgba(105, 201, 124, ${0.18 + 0.10 * Math.sin(animTime * 4)})`;
        ctx.beginPath(); ctx.arc(cx, cy - ch * 0.5, ch * 0.48, 0, Math.PI * 2); ctx.fill();
      }

      const workSpeed = dk.steam > 0 ? 5.2 : 2.5;
      const bob = Math.sin(animTime * workSpeed + cIdx * 1.9 + i) * (dk.steam > 0 ? 1.5 : 0.9);
      if (hasImg(rDef.img)) {
        const img = ASSETS[rDef.img];
        const sc = ch / img.naturalHeight;
        const dw = img.naturalWidth * sc;
        ctx.drawImage(img, cx - dw * 0.5, cy - ch + bob, dw, ch);
      }

      // Fatigue sweat droplet indicator when tired (>= 80%)
      if (c.fatigue >= 80) {
        const dropY = cy - ch + ((animTime * 16) % 10);
        ctx.fillStyle = "#74c2de";
        ctx.beginPath(); ctx.arc(cx + 10, dropY, 2.2, 0, Math.PI * 2); ctx.fill();
      }

      // Tiny work spark when specialist operates a powered deck
      if (dk.steam > 0 && dk.id !== "quarters" && Math.random() < 0.04) {
        spawnParticles(cx + 6, cy - ch * 0.5, "#f0b65a", 1, 35, 90);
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

    // 5. INTER-DECK VERTICAL INFLUENCE PILLS + ANIMATED WATER DRIPS ON FLOOR BEAMS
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

          // Animated falling water droplets crossing the grate when water drips down!
          if (lnk.kind === "water" && Math.random() < 0.12) {
            spawnParticles(rigX + 40 + Math.random() * (rigW - 110), beamY, "#74c2de", 1, 12, 160);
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
      ctx.fillStyle = `rgba(223, 84, 66, ${impactFlash * 0.28})`;
      ctx.fillRect(rigX - 8, rigY - 6, rigW + 16, rigH + 12);
      ctx.restore();
    }

    updateAndDrawParticles(ctx, dt);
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
