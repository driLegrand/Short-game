/* ==========================================================================
   STRATE ZÉRO v2 — Fullscreen 2D Canvas Renderer for ALL 3 Game Screens:
   1. Hangar Polaire (Interactive Base de Surface)
   2. Coupe Géologique (Organic Carved Tunnels & Sonar Map)
   3. Forage 2D (5 Stacked Cutaway Decks + Drill Head, Firefox-Safe Layout)
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.Render = (function () {
  const D = SZ.Data;

  const ASSET_FILES = [
    "bg_hangar.jpg", "bg_map.jpg",
    "rig_anvil.png", "rig_salamander.png", "rig_astrolabe.png",
    "bg_s1.jpg", "bg_s2.jpg", "bg_s3.jpg", "bg_s4.jpg",
    "deck_boiler.jpg", "deck_drive.jpg", "deck_pump.jpg", "deck_quarters.jpg",
    "deck_workshop.jpg", "deck_sonar.jpg", "deck_cryo.jpg", "deck_greenhouse.jpg",
    "deck_overcharge.jpg", "deck_airlock.jpg", "deck_turbine.jpg", "deck_extractor.jpg",
    "deck_infirmary.jpg",
    "drill_head.png",
    "crew_driller.png", "crew_stoker.png", "crew_mechanic.png", "crew_geologist.png", "crew_medic.png"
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
  let hangarLaunchProg = 0; // 0 = idle, >0 = dropping into shaft
  let hitRegions = [];
  let lastDeckRects = [];
  let lastDrillTip = { x: 200, y: 500 };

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

  function spawnParticles(x, y, color, count, speed = 90) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 20 + Math.random() * speed;
      particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 28,
        r: 1.4 + Math.random() * 2.2,
        life: 0.4 + Math.random() * 0.55, maxLife: 0.95,
        color, g: 130
      });
    }
  }

  function spawnFloat(x, y, text, color) {
    floats.push({ x, y, text, color, life: 1.35, maxLife: 1.35 });
  }

  function triggerFX(ev) {
    const run = SZ.Engine.getRun();
    const stCol = run ? SZ.Engine.getStratum().themeColor : "#74c2de";

    if (ev.type === "turnResolve") {
      scrollVel = Math.min(480, 120 + (ev.drillGain || 0) * 6);
      drillPulse = 0.72;
      shakeTime = ev.netHullDmg > 0 ? 0.45 : 0.25;
      shakeMag = ev.netHullDmg > 0 ? 7.5 : 3.2;

      spawnParticles(lastDrillTip.x, lastDrillTip.y, stCol, 22, 130);
      spawnParticles(lastDrillTip.x, lastDrillTip.y, "#f0b65a", 12, 110);
      if (ev.drillGain > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 18, `+${ev.drillGain} m`, "#f0b65a");
      if (ev.netHullDmg > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 44, `-${ev.netHullDmg} COQUE`, "#df5442");
      else if (ev.blocked > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 44, `BLOQUÉ (${ev.blocked})`, "#69c97c");
    } else if (ev.type === "vent" && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      spawnParticles(r.x + r.w * 0.5, r.y + r.h * 0.5, "#dbe9f0", 18, 95);
      spawnFloat(r.x + r.w * 0.5, r.y + 10, "PURGE -35°C", "#74c2de");
    } else if (ev.type === "drillBurst") {
      scrollVel = 360;
      drillPulse = 0.6;
      spawnParticles(lastDrillTip.x, lastDrillTip.y, "#f0b65a", 20, 130);
      spawnFloat(lastDrillTip.x, lastDrillTip.y - 20, `+${ev.amount} m`, "#69c97c");
    } else if (ev.type === "hangarLaunch") {
      hangarLaunchProg = 0.01;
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

  // ========================================================================
  // SCENE 1: INTERACTIVE HANGAR POLAIRE (Menu / Base de Surface)
  // ========================================================================
  function drawHangarScene(ctx, w, h, uiOpts, dt) {
    const meta = SZ.Engine.getMeta();
    const ch = D.CHASSIS.find((c) => c.id === uiOpts.previewChassisId) || D.CHASSIS[0];
    const unlocked = !!meta.unlockedChassis[ch.id];

    // 1. Painted Hangar Polaire Background
    if (hasImg("bg_hangar")) {
      drawCover(ctx, ASSETS.bg_hangar, 0, 0, w, h, 0.55);
    } else {
      ctx.fillStyle = "#0b1117";
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Animated Arctic Snowflakes drifting behind top skylight
    ctx.save();
    SNOW.forEach((s) => {
      s.x = (s.x + (s.vx * dt) / w) % 1;
      s.y = (s.y + (s.vy * dt) / h) % 0.24;
      ctx.fillStyle = "rgba(210, 236, 250, 0.38)";
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    const safe = measureSafeBounds("hud-hangar-top", "hud-hangar-bottom", 86, 178);
    const bayTop = safe.top + 8;
    const bayBot = h - safe.bot - 6;
    const bayH = Math.max(210, bayBot - bayTop);
    const cx = w * 0.5;

    // Launch drop animation progress
    if (hangarLaunchProg > 0) {
      hangarLaunchProg = Math.min(1, hangarLaunchProg + dt * 1.9);
      if (Math.random() < 0.85) {
        spawnParticles(cx + (Math.random() - 0.5) * 44, bayBot - 16, "#d9e7ee", 2, 75);
      }
      if (hangarLaunchProg >= 1) hangarLaunchProg = 0;
    }

    // 3. Suspended Drilling Rig Silhouette in the Center Shaft
    const dropOffset = hangarLaunchProg > 0 ? hangarLaunchProg * hangarLaunchProg * (bayH * 0.9) : 0;
    const swayX = hangarLaunchProg > 0 ? Math.sin(animTime * 42) * 2.5 : Math.sin(animTime * 0.9) * 3.2;
    const swayY = Math.sin(animTime * 1.45) * 2.4 + dropOffset;

    const rigMaxH = Math.min(bayH * 0.88, 340);
    const rigMaxW = Math.min(w * 0.52, 210);
    const rigCenterY = bayTop + bayH * 0.50 + swayY;

    // Overhead crane suspension cables attached to rig top
    ctx.save();
    ctx.strokeStyle = "rgba(130, 146, 158, 0.65)";
    ctx.lineWidth = 2;
    const topAttachY = rigCenterY - rigMaxH * 0.44;
    ctx.beginPath();
    ctx.moveTo(cx - 26, Math.max(0, bayTop - 30)); ctx.lineTo(cx - 26 + swayX, topAttachY);
    ctx.moveTo(cx + 26, Math.max(0, bayTop - 30)); ctx.lineTo(cx + 26 + swayX, topAttachY);
    ctx.stroke();

    // Subtle chassis-specific atmospheric aura behind the rig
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
        ctx.beginPath();
        ctx.arc(cx + swayX, rigCenterY - rigMaxH * 0.14, 18 + p * 74, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const g = ctx.createRadialGradient(cx + swayX, rigCenterY, 10, cx + swayX, rigCenterY, rigMaxW * 0.65);
        g.addColorStop(0, "rgba(217, 147, 59, 0.14)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(cx - rigMaxW, rigCenterY - rigMaxH * 0.55, rigMaxW * 2, rigMaxH * 1.1);
      }
    }

    // Draw full-body Chassis Sprite!
    if (hasImg(ch.rigImg)) {
      const img = ASSETS[ch.rigImg];
      const sc = Math.min(rigMaxW / img.naturalWidth, rigMaxH / img.naturalHeight);
      const dw = img.naturalWidth * sc;
      const dh = img.naturalHeight * sc;
      ctx.save();
      if (!unlocked) ctx.globalAlpha = 0.42;
      ctx.drawImage(img, cx + swayX - dw * 0.5, rigCenterY - dh * 0.5, dw, dh);
      ctx.restore();
    }

    // Locked brass seal overlay if chassis not yet unlocked
    if (!unlocked) {
      const bx = cx, by = rigCenterY;
      ctx.fillStyle = "rgba(9, 13, 17, 0.90)";
      roundRect(ctx, bx - 78, by - 26, 156, 52, 4); ctx.fill();
      ctx.strokeStyle = meta.cores >= ch.unlockCost ? "#69c97c" : "#cf8834";
      ctx.lineWidth = 1.8; ctx.stroke();
      ctx.font = "900 10px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#e8e1d3";
      ctx.fillText("CHÂSSIS VERROUILLÉ", bx, by - 6);
      ctx.fillStyle = meta.cores >= ch.unlockCost ? "#69c97c" : "#f0b65a";
      ctx.fillText(`DÉBLOQUER · ${ch.unlockCost} ◆`, bx, by + 12);
    }
    ctx.restore();

    hitRegions.push({
      kind: unlocked ? "hangarNextRig" : "hangarUnlockRig",
      x: cx - rigMaxW * 0.46, y: rigCenterY - rigMaxH * 0.46, w: rigMaxW * 0.92, h: rigMaxH * 0.92
    });

    // 4. Left & Right Riveted Steel Chassis Switch Chevrons on the Scaffolding Catwalks
    const arrY = rigCenterY - 8;
    const arrW = 36, arrH = 54;
    const leftX = Math.max(10, cx - rigMaxW * 0.5 - 38);
    const rightX = Math.min(w - arrW - 10, cx + rigMaxW * 0.5 + 2);

    [
      { x: leftX, sym: "◀", kind: "hangarPrevRig" },
      { x: rightX, sym: "▶", kind: "hangarNextRig" }
    ].forEach((a) => {
      ctx.save();
      roundRect(ctx, a.x, arrY - arrH * 0.5, arrW, arrH, 4);
      ctx.fillStyle = "rgba(13, 18, 23, 0.84)";
      ctx.fill();
      ctx.strokeStyle = "#5b6d7c";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = "900 15px ui-monospace, monospace";
      ctx.fillStyle = "#f0b65a";
      ctx.textAlign = "center";
      ctx.fillText(a.sym, a.x + arrW * 0.5, arrY + 5);
      ctx.restore();
      hitRegions.push({ kind: a.kind, x: a.x - 6, y: arrY - arrH * 0.5 - 6, w: arrW + 12, h: arrH + 12 });
    });

    // Chassis index indicator dots right above rig
    const dotY = bayTop + 6;
    D.CHASSIS.forEach((cItem, idx) => {
      const dx = cx + (idx - 1) * 18;
      ctx.fillStyle = cItem.id === ch.id ? "#f0b65a" : (meta.unlockedChassis[cItem.id] ? "#586773" : "#28323a");
      ctx.beginPath(); ctx.arc(dx, dotY, cItem.id === ch.id ? 4 : 2.8, 0, Math.PI * 2); ctx.fill();
    });

    // 5. Interactive Diegetic Brass Pressure Gauge Hotspot (Lower-Left Catwalk)
    const pCx = Math.max(46, w * 0.14);
    const pCy = bayBot - 36;
    ctx.save();
    ctx.fillStyle = "rgba(10, 15, 20, 0.88)";
    ctx.beginPath(); ctx.arc(pCx, pCy, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#cf8834"; ctx.lineWidth = 2.2; ctx.stroke();
    // Tick marks & live dial needle for Ascension P1..P5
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

    // 6. Interactive Diegetic Workbench Hotspot (Lower-Right Catwalk)
    const bCx = Math.min(w - 46, w * 0.86);
    const bCy = bayBot - 36;
    const canBuyAny = D.META_UPGRADES.some((u) => {
      const lv = SZ.Engine.getMetaLv(u.id);
      return lv < u.maxLv && meta.cores >= u.baseCost + lv * u.stepCost;
    });
    ctx.save();
    ctx.fillStyle = "rgba(10, 15, 20, 0.88)";
    roundRect(ctx, bCx - 25, bCy - 22, 50, 42, 4); ctx.fill();
    ctx.strokeStyle = canBuyAny ? `rgba(105, 201, 124, ${0.6 + 0.4 * Math.sin(animTime * 5)})` : "#5b6d7c";
    ctx.lineWidth = canBuyAny ? 2.2 : 1.6; ctx.stroke();
    // Engraved caliper / gear emblem
    drawGearIcon(ctx, bCx, bCy - 2, 11, canBuyAny ? "#69c97c" : "#f0b65a");
    ctx.fillStyle = "rgba(9, 13, 17, 0.90)";
    roundRect(ctx, bCx - 28, bCy + 16, 56, 15, 2); ctx.fill();
    ctx.font = "900 9px ui-monospace, monospace";
    ctx.fillStyle = canBuyAny ? "#69c97c" : "#e8e1d3"; ctx.textAlign = "center";
    ctx.fillText("ÉTABLI", bCx, bCy + 26.5);
    ctx.restore();
    hitRegions.push({ kind: "hangarBench", x: bCx - 30, y: bCy - 28, w: 60, h: 62 });

    updateAndDrawParticles(ctx, dt);
  }

  // ========================================================================
  // SCENE 2: INTERACTIVE COUPE GÉOLOGIQUE (Carved Tunnels & Sonar Map)
  // ========================================================================
  function drawMapScene(ctx, w, h, uiOpts, dt) {
    const run = SZ.Engine.getRun();
    if (!run || !run.map) return;
    const st = SZ.Engine.getStratum();

    // 1. Painted Geological Cross-Section Background tinted by Stratum
    if (hasImg("bg_map")) {
      drawCover(ctx, ASSETS.bg_map, 0, 0, w, h, 0.5);
    } else {
      ctx.fillStyle = "#0a1016";
      ctx.fillRect(0, 0, w, h);
    }

    // Stratum geological tint wash so each stratum feels distinctly deep & moody
    const tints = [
      "rgba(10, 24, 38, 0.36)",
      "rgba(8, 30, 36, 0.42)",
      "rgba(48, 18, 8, 0.46)",
      "rgba(6, 12, 18, 0.58)"
    ];
    ctx.fillStyle = tints[(run.stratum - 1) % 4];
    ctx.fillRect(0, 0, w, h);

    // Subtle dark vignette at borders
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, h * 0.65);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(3,6,9,0.58)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    const safe = measureSafeBounds("hud-map-top", "hud-map-bottom", 76, 76);
    const mapTop = safe.top + 18;
    const mapBot = h - safe.bot - 22;
    const mapH = Math.max(260, mapBot - mapTop);

    // 2. Etched Depth Ruler along the far-left geological wall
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

    // 3. Compute Deterministic Organic Node Coordinates across 7 Rows (Row 0..6)
    const rows = run.map.rows;
    const coords = {};
    const usableLeft = 56;
    const usableRight = w - 26;
    const usableW = usableRight - usableLeft;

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

    // Entry shaft from top into Row 0
    const entryX = usableLeft + usableW * 0.5;
    const entryY = mapTop - 16;
    rows[0].forEach((n0) => {
      const p = coords[n0.id];
      const avail = run.map.availableIds.includes(n0.id);
      drawCarvedTunnel(ctx, entryX, entryY, p.x, p.y, n0.visited, avail, 0.15);
    });

    // 4. Organic Carved Subterranean Tunnels between connected nodes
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

    // 5. Animated Sonar Pulse Ring emanating from current rig position
    const rigPos = run.map.currentNodeId && coords[run.map.currentNodeId]
      ? coords[run.map.currentNodeId]
      : { x: entryX, y: entryY + 8 };
    const sonarP = (animTime * 0.42) % 1;
    ctx.save();
    ctx.strokeStyle = `rgba(240, 182, 90, ${(1 - sonarP) * 0.36})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rigPos.x, rigPos.y, 14 + sonarP * 120, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 6. Render Excavated Cavern Nodes with Custom Engraved Emblems (Zero Unicode Emojis!)
    const nodeNames = {
      drill: "FORAGE", rich: "FILON", hazard: "FAILLE",
      workshop: "ATELIER", camp: "CAMP", boss: "BOSS"
    };

    rows.forEach((row) => {
      row.forEach((n) => {
        const p = coords[n.id];
        const isAvail = run.map.availableIds.includes(n.id);
        const isCur = run.map.currentNodeId === n.id;
        const isSel = uiOpts.selectedMapNodeId === n.id;
        const isBoss = n.type === "boss";
        const rad = isBoss ? 25 : 18;

        // Outer carved rock depression shadow
        ctx.save();
        ctx.fillStyle = "rgba(4, 7, 10, 0.85)";
        ctx.beginPath(); ctx.arc(p.x, p.y, rad + 4, 0, Math.PI * 2); ctx.fill();

        // Pulsing sonar lock halo on reachable caverns
        if (isAvail) {
          const pulse = 0.55 + 0.45 * Math.sin(animTime * 4.5 + n.col);
          ctx.strokeStyle = isSel ? "#69c97c" : `rgba(240, 182, 90, ${0.45 + 0.45 * pulse})`;
          ctx.lineWidth = isSel ? 2.8 : 2;
          ctx.beginPath(); ctx.arc(p.x, p.y, rad + (isSel ? 6 : 4), 0, Math.PI * 2); ctx.stroke();
        }

        // Cavern interior plate
        const grad = ctx.createRadialGradient(p.x, p.y - 4, 2, p.x, p.y, rad);
        if (isBoss) {
          grad.addColorStop(0, isAvail ? "#4a1915" : "#241111");
          grad.addColorStop(1, "#120808");
        } else if (isAvail) {
          grad.addColorStop(0, "#2d2417");
          grad.addColorStop(1, "#14181d");
        } else if (n.visited) {
          grad.addColorStop(0, "#19291e");
          grad.addColorStop(1, "#0d1411");
        } else {
          grad.addColorStop(0, "#171f27");
          grad.addColorStop(1, "#0b1015");
        }
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();

        ctx.strokeStyle = isSel ? "#69c97c"
          : isCur ? "#69c97c"
          : isBoss ? "#df5442"
          : isAvail ? "#f0b65a"
          : n.visited ? "#386442" : "#3a4956";
        ctx.lineWidth = (isAvail || isBoss || isCur) ? 2 : 1.2;
        ctx.stroke();

        // Custom vector-engraved cavern emblem
        const icoCol = isCur ? "#69c97c"
          : isBoss ? "#f26b59"
          : isAvail ? "#f0b65a"
          : n.visited ? "#548a60" : "#6c7c88";
        drawMapNodeEmblem(ctx, n.type, p.x, p.y, isBoss ? 12 : 9, icoCol);

        // Compact engraved nameplate underneath node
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

    // 7. Miniature Rig Sprite physically positioned at current cavern!
    const ch = SZ.Engine.getChassis();
    const bob = Math.sin(animTime * 3) * 1.8;
    const rx = rigPos.x + (run.map.currentNodeId ? 24 : 0);
    const ry = rigPos.y + bob;
    if (hasImg(ch.rigImg)) {
      const img = ASSETS[ch.rigImg];
      const sc = 36 / img.naturalHeight;
      const dw = img.naturalWidth * sc;
      ctx.save();
      ctx.shadowColor = "rgba(240, 182, 90, 0.55)";
      ctx.shadowBlur = 10;
      ctx.drawImage(img, rx - dw * 0.5, ry - 18, dw, 36);
      ctx.restore();
    }

    updateAndDrawParticles(ctx, dt);
  }

  function drawCarvedTunnel(ctx, x1, y1, x2, y2, visited, active, bend) {
    const mx = (x1 + x2) * 0.5 + bend;
    const my = (y1 + y2) * 0.5;
    ctx.save();
    ctx.lineCap = "round";
    // Wide excavated dark rock bore shadow
    ctx.strokeStyle = "rgba(4, 7, 10, 0.88)";
    ctx.lineWidth = active ? 13 : 10;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();

    // Subtle rocky rim edge
    ctx.strokeStyle = active ? "rgba(207, 136, 52, 0.42)" : visited ? "rgba(105, 201, 124, 0.35)" : "rgba(86, 108, 122, 0.25)";
    ctx.lineWidth = active ? 7 : 5;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();

    // Inner route trace
    ctx.strokeStyle = visited ? "#69c97c" : active ? "#f0b65a" : "#24303a";
    ctx.lineWidth = active ? 2.4 : 1.6;
    if (!visited && !active) ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();

    // Animated sonar traveling spark along active reachable tunnels!
    if (active) {
      const u = (animTime * 0.65) % 1;
      const inv = 1 - u;
      const px = inv * inv * x1 + 2 * inv * u * mx + u * u * x2;
      const py = inv * inv * y1 + 2 * inv * u * my + u * u * y2;
      ctx.fillStyle = "#ffe3a8";
      ctx.beginPath(); ctx.arc(px, py, 2.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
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

  function drawMapNodeEmblem(ctx, type, cx, cy, r, col) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.7;
    if (type === "drill") {
      // Conical downward auger bit
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.6); ctx.lineTo(r * 0.7, -r * 0.6); ctx.lineTo(0, r * 0.9); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.1); ctx.lineTo(r * 0.45, -r * 0.1);
      ctx.moveTo(-r * 0.25, r * 0.35); ctx.lineTo(r * 0.25, r * 0.35); ctx.stroke();
    } else if (type === "rich") {
      // Faceted mineral vein diamond
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.45); ctx.lineTo(r * 0.35, 0); ctx.lineTo(0, r * 0.45); ctx.lineTo(-r * 0.35, 0); ctx.closePath(); ctx.fill();
    } else if (type === "hazard") {
      // Jagged seismic crack / warning triangle
      ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.9, r * 0.75); ctx.lineTo(-r * 0.9, r * 0.75); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.3); ctx.lineTo(0, r * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * 0.48, 1.3, 0, Math.PI * 2); ctx.fill();
    } else if (type === "workshop") {
      drawGearIcon(ctx, 0, 0, r, col);
    } else if (type === "camp") {
      // Expedition lantern / shelter arch
      ctx.beginPath(); ctx.moveTo(-r * 0.85, r * 0.7); ctx.lineTo(0, -r * 0.85); ctx.lineTo(r * 0.85, r * 0.7); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * 0.18, r * 0.25, 0, Math.PI * 2); ctx.fill();
    } else if (type === "boss") {
      // Armored tectonic monolith core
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
  // SCENE 3: DRILLING 2D CUTAWAY (Dynamic Firefox-Safe Layout!)
  // ========================================================================
  function drawStratumBackground(ctx, w, h, stratumIdx) {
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
    const vig = ctx.createLinearGradient(0, 0, w, 0);
    vig.addColorStop(0, "rgba(0,0,0,0.08)");
    vig.addColorStop(0.25, "rgba(4,7,10,0.45)");
    vig.addColorStop(0.5, "rgba(4,7,10,0.58)");
    vig.addColorStop(0.75, "rgba(4,7,10,0.45)");
    vig.addColorStop(1, "rgba(0,0,0,0.08)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  function drawThreatVectorIcon(ctx, kind, mit, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = "#ffffff"; ctx.fillStyle = "#ffffff"; ctx.lineWidth = 1.6;
    if (mit) {
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-1, 3.5); ctx.lineTo(5, -3.5); ctx.stroke();
    } else if (kind === "water") {
      ctx.beginPath(); ctx.moveTo(0, -5); ctx.quadraticCurveTo(5, 1, 0, 5); ctx.quadraticCurveTo(-5, 1, 0, -5); ctx.fill();
    } else if (kind === "ice") {
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * -5, Math.sin(a) * -5); ctx.lineTo(Math.cos(a) * 5, Math.sin(a) * 5); ctx.stroke();
      }
    } else if (kind === "heat") {
      ctx.beginPath(); ctx.moveTo(0, -5.5); ctx.lineTo(4.5, 4); ctx.lineTo(-4.5, 4); ctx.closePath(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(0, -4.5); ctx.lineTo(0, 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 4.2, 1.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawDrillScene(ctx, w, h, uiOpts, dt) {
    const run = SZ.Engine.getRun();
    const stratumIdx = run ? run.stratum : 1;

    ctx.save();
    if (shakeTime > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * (shakeTime / 0.4);
      const sy = (Math.random() - 0.5) * shakeMag * (shakeTime / 0.4);
      ctx.translate(sx, sy);
    }

    drawStratumBackground(ctx, w, h, stratumIdx);
    if (!run || run.status !== "drill") { ctx.restore(); return; }

    const preview = uiOpts.preview;
    const limit = SZ.Engine.getOverheatLimit();
    const invertedHeat = SZ.Engine.hasRelic("inverted_rivets");

    // Dynamic safe bounds from real DOM + visualViewport (Firefox Android safe)
    const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const visH = Math.min(h, window.innerHeight || h, vvH || h);
    const safe = measureSafeBounds("hud-top", "hud-bottom", 108, 98);
    const topSafe = safe.top + 4;
    const botSafe = safe.bot + 4;
    const availH = Math.max(250, visH - topSafe - botSafe);

    const drillH = Math.min(58, Math.max(40, availH * 0.13));
    const rigH = availH - drillH - 8;
    // Slight right shift (+10px) leaves crisp room for readable left-side threat callouts!
    const rigW = Math.min(w - 58, 338);
    const rigX = Math.max(46, (w - rigW) * 0.5 + 10);
    const rigY = topSafe + 2;

    const gap = 8; // 8px steel floor beams hold glowing inter-deck synergy/physics arrows!
    const deckH = (rigH - gap * 4) / 5;
    const drillY = rigY + rigH - 3;
    lastDrillTip = { x: rigX + rigW * 0.5, y: drillY + drillH - 5 };

    // 1. CONICAL DRILL HEAD AT BOTTOM
    ctx.save();
    const vibX = drillPulse > 0 ? Math.sin(animTime * 75) * 2.8 : Math.sin(animTime * 16) * 0.4;
    const drillW = rigW * 0.46;
    if (hasImg("drill_head")) {
      const img = ASSETS.drill_head;
      const sc = Math.min(drillW / img.naturalWidth, (drillH + 8) / img.naturalHeight);
      const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      ctx.drawImage(img, rigX + rigW * 0.5 - dw * 0.5 + vibX, drillY - 3, dw, dh);
    } else {
      ctx.fillStyle = "#515f68";
      ctx.beginPath();
      ctx.moveTo(rigX + rigW * 0.28 + vibX, drillY);
      ctx.lineTo(rigX + rigW * 0.72 + vibX, drillY);
      ctx.lineTo(rigX + rigW * 0.5 + vibX, drillY + drillH);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#cf8834"; ctx.lineWidth = 2; ctx.stroke();
    }
    if (drillPulse > 0.05 && Math.random() < 0.7) {
      spawnParticles(lastDrillTip.x + (Math.random() - 0.5) * 20, lastDrillTip.y, "#f0b65a", 2, 70);
    }
    ctx.restore();

    // 2. OUTER ARMORED RIG FRAME + COPPER THERMAL CONVECTION PIPE
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.88)";
    ctx.shadowBlur = 22;
    roundRect(ctx, rigX - 7, rigY - 5, rigW + 14, rigH + 10, 7);
    const frameGrad = ctx.createLinearGradient(rigX - 7, rigY, rigX + rigW + 7, rigY);
    frameGrad.addColorStop(0, "#3d4953");
    frameGrad.addColorStop(0.08, "#1e252c");
    frameGrad.addColorStop(0.92, "#181e24");
    frameGrad.addColorStop(1, "#3d4953");
    ctx.fillStyle = frameGrad; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#5d6e7b"; ctx.lineWidth = 1.4; ctx.stroke();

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

    // Map per-deck threats from preview.threatOutcomes
    const deckThreats = [[], [], [], [], []];
    if (preview && preview.threatOutcomes) {
      preview.threatOutcomes.forEach((out) => {
        (out.targets || []).forEach((ti) => {
          if (ti >= 0 && ti <= 4) deckThreats[ti].push(out);
        });
      });
    }

    // 3. RENDER ALL 5 STACKED CUTAWAY DECKS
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
      const isOverheat = dk.temp >= limit || nextTemp >= limit;
      const isFrozen = dk.temp < 0;
      const isFlooded = rep && rep.status === "flooded";

      ctx.save();
      roundRect(ctx, dx, dy, rigW, deckH, 4);
      ctx.clip();

      if (hasImg(def.img)) {
        drawCover(ctx, ASSETS[def.img], dx, dy, rigW, deckH);
        ctx.fillStyle = dk.steam > 0 ? "rgba(8, 12, 15, 0.16)" : "rgba(6, 10, 14, 0.44)";
        ctx.fillRect(dx, dy, rigW, deckH);
      } else {
        ctx.fillStyle = "#182026";
        ctx.fillRect(dx, dy, rigW, deckH);
      }

      if (dk.steam > 0 && !isFlooded) {
        const lg = ctx.createRadialGradient(dx + rigW * 0.45, dy + deckH * 0.35, 6, dx + rigW * 0.45, dy + deckH * 0.5, rigW * 0.55);
        lg.addColorStop(0, `rgba(240, 182, 90, ${0.14 + dk.steam * 0.06})`);
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg; ctx.fillRect(dx, dy, rigW, deckH);
      }

      if (dk.temp >= 50 || nextTemp >= limit) {
        const intensity = Math.min(1, Math.max(0.25, (Math.max(dk.temp, nextTemp) - 45) / 50));
        const pulse = 0.55 + 0.45 * Math.sin(animTime * (isOverheat ? 7 : 3));
        ctx.fillStyle = isOverheat ? `rgba(223, 84, 66, ${0.32 * pulse})` : `rgba(240, 148, 52, ${0.20 * intensity})`;
        ctx.fillRect(dx, dy, rigW, deckH);
      }

      if (isFrozen) {
        const cold = Math.min(1, (-dk.temp + 5) / 35);
        ctx.fillStyle = `rgba(116, 194, 222, ${0.24 * cold})`;
        ctx.fillRect(dx, dy, rigW, deckH);
        ctx.fillStyle = `rgba(205, 238, 252, ${0.72 * cold})`;
        for (let ix = dx + 10; ix < dx + rigW - 64; ix += 18) {
          const ih = (5 + ((ix * 13) % 8)) * cold;
          ctx.beginPath(); ctx.moveTo(ix, dy); ctx.lineTo(ix + 7, dy); ctx.lineTo(ix + 3.5, dy + ih); ctx.closePath(); ctx.fill();
        }
      }

      if (dk.water > 0) {
        const wh = deckH * (dk.water === 1 ? 0.30 : dk.water === 2 ? 0.58 : 0.84);
        const wy = dy + deckH - wh;
        ctx.fillStyle = "rgba(42, 134, 166, 0.42)";
        ctx.beginPath();
        ctx.moveTo(dx, dy + deckH);
        for (let wx = dx; wx <= dx + rigW; wx += 14) {
          ctx.lineTo(wx, wy + Math.sin(animTime * 4 + wx * 0.08 + i) * 2);
        }
        ctx.lineTo(dx + rigW, dy + deckH);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(150, 224, 248, 0.72)"; ctx.lineWidth = 1.4; ctx.stroke();
      }

      // Crew sprites standing inside deck
      const crewHere = run.crew.filter((c) => c.deckIdx === i);
      crewHere.forEach((c, cIdx) => {
        const rDef = D.ROLES[c.role];
        const cx = dx + 26 + cIdx * 38;
        const cy = dy + deckH - 3;
        const ch = Math.min(deckH - 15, 44);
        const isSelCrew = uiOpts.selectedCrewUid === c.uid;

        if (isSelCrew) {
          ctx.fillStyle = "rgba(240, 182, 90, 0.28)";
          ctx.beginPath(); ctx.arc(cx, cy - ch * 0.5, ch * 0.52, 0, Math.PI * 2); ctx.fill();
        }

        const bob = Math.sin(animTime * 2.6 + cIdx * 1.7 + i) * 1.0;
        if (hasImg(rDef.img)) {
          const img = ASSETS[rDef.img];
          const sc = ch / img.naturalHeight;
          const dw = img.naturalWidth * sc;
          ctx.drawImage(img, cx - dw * 0.5, cy - ch + bob, dw, ch);
        }

        ctx.fillStyle = isSelCrew ? "#f0b65a" : "rgba(8, 12, 16, 0.90)";
        roundRect(ctx, cx - 16, cy - 11, 32, 10.5, 2); ctx.fill();
        ctx.font = "800 7.5px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = isSelCrew ? "#0d1115" : (c.fatigue >= 80 ? "#df5442" : c.restedBoost > 0 ? "#69c97c" : "#e8e1d3");
        ctx.fillText(rDef.short + (c.rank >= 2 ? "★" : ""), cx, cy - 3.5);

        hitRegions.push({ kind: "crew", uid: c.uid, deckIdx: i, x: cx - 19, y: dy + 2, w: 38, h: deckH - 4 });
      });

      // Top-left Nameplate + Explicit CURRENT -> NEXT Temperature!
      const ctrlW = 64;
      const barW = rigW - ctrlW - 10;
      ctx.fillStyle = "rgba(7, 11, 15, 0.86)";
      roundRect(ctx, dx + 3, dy + 2.5, barW, 14.5, 2); ctx.fill();

      ctx.font = "800 8.3px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = dk.lv === 2 ? "#f0b65a" : "#e8e1d3";
      ctx.fillText(`${i + 1}. ${def.short}${dk.lv === 2 ? "·" + dk.branch : ""}`, dx + 6, dy + 12.5);

      const tCol = nextTemp >= limit ? "#df5442" : nextTemp >= 50 ? "#f0b65a" : nextTemp < 0 ? "#74c2de" : "#a7bcc7";
      ctx.textAlign = "right";
      ctx.fillStyle = tCol;
      const wTxt = dk.water > 0 ? ` 💧${dk.water}` : "";
      ctx.fillText(`${dk.temp}°→${nextTemp}°${wTxt}`, dx + barW, dy + 12.5);

      // Bottom-center LIVE PER-DECK ACTION OUTPUT PILL (instant feedback on every tap!)
      if (rep && rep.chips.length > 0) {
        const outStr = rep.chips.slice(0, 3).join(" · ");
        ctx.font = "900 8.5px ui-monospace, monospace";
        const tw = Math.min(barW - 58, ctx.measureText(outStr).width + 10);
        const px = dx + barW - tw + 2;
        const py = dy + deckH - 16;
        ctx.fillStyle = isFlooded ? "rgba(18, 44, 58, 0.92)"
          : rep.status === "overheat" ? "rgba(74, 22, 18, 0.92)"
          : "rgba(9, 15, 19, 0.88)";
        roundRect(ctx, px, py, tw, 13.5, 2.5); ctx.fill();
        ctx.strokeStyle = isFlooded ? "#74c2de" : rep.status === "overheat" ? "#df5442" : dk.steam > 0 ? "#cf8834" : "#3a4b56";
        ctx.lineWidth = 0.9; ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillStyle = isFlooded ? "#9ce1f7" : rep.status === "overheat" ? "#ff9f94" : dk.steam > 0 ? "#9de8ac" : "#c4d0d6";
        ctx.fillText(outStr, px + tw * 0.5, py + 9.5, tw - 4);
      }

      // RIGHT-SIDE DIRECT STEAM CONTROLS
      const ctrlX = dx + rigW - ctrlW - 3;
      const ctrlY = dy + 2.5;
      const ctrlH = deckH - 5;
      ctx.fillStyle = "rgba(9, 13, 17, 0.88)";
      roundRect(ctx, ctrlX, ctrlY, ctrlW, ctrlH, 3); ctx.fill();
      ctx.strokeStyle = dk.steam > 0 ? "#a8702a" : "#2f3a44";
      ctx.lineWidth = 1; ctx.stroke();

      const pipSize = 8.5, pipGap = 4;
      const totalPipW = def.maxSteam * pipSize + (def.maxSteam - 1) * pipGap;
      const pipStartX = ctrlX + (ctrlW - totalPipW) * 0.5;
      for (let p = 0; p < def.maxSteam; p++) {
        ctx.fillStyle = p < dk.steam ? "#f0b65a" : "#1c242b";
        roundRect(ctx, pipStartX + p * (pipSize + pipGap), ctrlY + 4.5, pipSize, pipSize, 2); ctx.fill();
      }

      const btnH = Math.min(23, Math.max(17, ctrlH - 18));
      const btnY = ctrlY + ctrlH - btnH - 3;
      const halfW = (ctrlW - 9) * 0.5;

      ctx.fillStyle = dk.steam > 0 ? "#28323b" : "#13191e";
      roundRect(ctx, ctrlX + 3, btnY, halfW, btnH, 3); ctx.fill();
      ctx.font = "900 13px ui-monospace, monospace";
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

      // LEFT-SIDE READABLE THREAT TAG (explicit value, tappable for breakdown!)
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

    // 4. INTER-DECK VERTICAL INFLUENCE PILLS (Drawn right on the floor beams between decks!)
    if (preview && preview.deckLinks && preview.deckLinks.length > 0) {
      // Group links by boundary index k (between floor k and floor k+1, k in 0..3)
      const byBoundary = [[], [], [], []];
      preview.deckLinks.forEach((lnk) => {
        const k = Math.min(lnk.from, lnk.to);
        if (k >= 0 && k <= 3 && Math.abs(lnk.from - lnk.to) === 1) {
          byBoundary[k].push(lnk);
        }
      });

      byBoundary.forEach((list, k) => {
        if (!list.length) return;
        const beamY = rigY + (k + 1) * deckH + k * gap + gap * 0.5;
        // Deduplicate & show up to 3 compact flow pills side-by-side on the separator beam
        const seen = new Set();
        const unique = list.filter((x) => {
          const key = x.kind + x.label;
          if (seen.has(key)) return false;
          seen.add(key); return true;
        }).slice(0, 3);

        let curX = rigX + 12;
        unique.forEach((lnk) => {
          ctx.save();
          ctx.font = "900 8px ui-monospace, monospace";
          const pw = ctx.measureText(lnk.label).width + 10;
          const ph = 13;
          roundRect(ctx, curX, beamY - ph * 0.5, pw, ph, 3);
          const bgCol = lnk.kind === "heat" ? "#3b230f"
            : lnk.kind === "water" ? "#112f3f"
            : lnk.kind === "overcharge" ? "#4c1b10"
            : lnk.kind === "cryo" ? "#12323d"
            : "#16301d";
          const bdCol = lnk.kind === "heat" ? "#f0b65a"
            : lnk.kind === "water" || lnk.kind === "cryo" ? "#74c2de"
            : lnk.kind === "overcharge" ? "#ff7a45"
            : "#69c97c";
          ctx.fillStyle = bgCol; ctx.fill();
          ctx.strokeStyle = bdCol; ctx.lineWidth = 1.1; ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.fillText(lnk.label, curX + pw * 0.5, beamY + 3);
          ctx.restore();
          curX += pw + 5;
        });
      });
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

    hitRegions = [];

    if (screen === "base") {
      drawHangarScene(ctx, w, h, uiOpts, dt);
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
