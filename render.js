/* ==========================================================================
   STRATE ZÉRO — Fullscreen 2D Portrait Cutaway Rig & Scrolling Strata Renderer
   Uses all 23 HD painted assets + dynamic water, frost, heat, particles & shake
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.Render = (function () {
  const D = SZ.Data;

  const ASSET_FILES = [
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
  let hitRegions = [];
  let lastDeckRects = [];
  let lastDrillTip = { x: 200, y: 500 };

  const particles = [];
  const floats = [];

  function spawnParticles(x, y, color, count, speed = 90) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 20 + Math.random() * speed;
      particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 30,
        r: 1.5 + Math.random() * 2.4,
        life: 0.4 + Math.random() * 0.55,
        maxLife: 0.95,
        color,
        g: 140
      });
    }
  }

  function spawnFloat(x, y, text, color) {
    floats.push({ x, y, text, color, life: 1.35, maxLife: 1.35 });
  }

  function triggerFX(ev) {
    const run = SZ.Engine.getRun();
    const stCol = run ? SZ.Engine.getStratum().themeColor : "#72bedb";

    if (ev.type === "turnResolve") {
      scrollVel = Math.min(480, 120 + (ev.drillGain || 0) * 6);
      drillPulse = 0.72;
      shakeTime = ev.netHullDmg > 0 ? 0.45 : 0.25;
      shakeMag = ev.netHullDmg > 0 ? 7.5 : 3.2;

      spawnParticles(lastDrillTip.x, lastDrillTip.y, stCol, 22, 130);
      spawnParticles(lastDrillTip.x, lastDrillTip.y, "#f0b354", 12, 110);
      if (ev.drillGain > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 18, `+${ev.drillGain} m`, "#f0b354");
      if (ev.netHullDmg > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 44, `-${ev.netHullDmg} COQUE`, "#e05442");
      else if (ev.blocked > 0) spawnFloat(lastDrillTip.x, lastDrillTip.y - 44, `BLOQUÉ (${ev.blocked})`, "#69c97c");
    } else if (ev.type === "vent" && lastDeckRects[ev.deckIdx]) {
      const r = lastDeckRects[ev.deckIdx];
      spawnParticles(r.x + r.w * 0.5, r.y + r.h * 0.5, "#dbe9f0", 18, 95);
      spawnFloat(r.x + r.w * 0.5, r.y + 10, "PURGE -35°C", "#72bedb");
    } else if (ev.type === "drillBurst") {
      scrollVel = 360;
      drillPulse = 0.6;
      spawnParticles(lastDrillTip.x, lastDrillTip.y, "#f0b354", 20, 130);
      spawnFloat(lastDrillTip.x, lastDrillTip.y - 20, `+${ev.amount} m`, "#69c97c");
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

  function drawCover(ctx, img, x, y, w, h) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, x + (w - dw) * 0.5, y + (h - dh) * 0.5, dw, dh);
  }

  // Seamless vertical scrolling stratum borehole backdrop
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
    // Subtle center shaft depth darkening so the rig stands out crisply
    const vig = ctx.createLinearGradient(0, 0, w, 0);
    vig.addColorStop(0, "rgba(0,0,0,0.08)");
    vig.addColorStop(0.25, "rgba(4,7,10,0.45)");
    vig.addColorStop(0.5, "rgba(4,7,10,0.58)");
    vig.addColorStop(0.75, "rgba(4,7,10,0.45)");
    vig.addColorStop(1, "rgba(0,0,0,0.08)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  // ========================================================================
  // MAIN FRAME DRAW
  // ========================================================================
  function drawFrame(canvas, uiOpts, rawDt) {
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    const dt = Math.min(0.1, rawDt);

    animTime += dt;
    if (scrollVel > 0.5) {
      scrollY += scrollVel * dt;
      scrollVel *= Math.pow(0.06, dt);
    } else {
      scrollY += 4.5 * dt; // Subtle living atmosphere drift
    }
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (drillPulse > 0) drillPulse = Math.max(0, drillPulse - dt);

    // Update particles & floats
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

    hitRegions = [];
    const run = SZ.Engine.getRun();
    const stratumIdx = run ? run.stratum : 1;

    ctx.save();
    if (shakeTime > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * (shakeTime / 0.4);
      const sy = (Math.random() - 0.5) * shakeMag * (shakeTime / 0.4);
      ctx.translate(sx, sy);
    }

    drawStratumBackground(ctx, w, h, stratumIdx);

    if (!run || run.status !== "drill") {
      ctx.restore();
      return;
    }

    const preview = uiOpts.preview;
    const limit = SZ.Engine.getOverheatLimit();
    const invertedHeat = SZ.Engine.hasRelic("inverted_rivets");

    // Layout the 5 stacked cutaway decks + drill head cleanly between Top HUD and Bottom Dock!
    const topSafe = 152;
    const botSafe = 116;
    const availH = Math.max(290, h - topSafe - botSafe);
    const drillH = Math.min(72, Math.max(50, availH * 0.15));
    const rigH = availH - drillH - 12;
    const rigW = Math.min(w - 46, 336);
    const rigX = (w - rigW) * 0.5;
    const rigY = topSafe + 4;

    const gap = 5;
    const deckH = (rigH - gap * 4) / 5;
    const drillY = rigY + rigH - 4;
    lastDrillTip = { x: rigX + rigW * 0.5, y: drillY + drillH - 6 };

    // 1. CONICAL DRILL HEAD AT BOTTOM
    ctx.save();
    const vibX = drillPulse > 0 ? Math.sin(animTime * 75) * 2.8 : Math.sin(animTime * 16) * 0.4;
    const drillW = rigW * 0.52;
    if (hasImg("drill_head")) {
      const img = ASSETS.drill_head;
      const sc = Math.min(drillW / img.naturalWidth, (drillH + 10) / img.naturalHeight);
      const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      ctx.drawImage(img, rigX + rigW * 0.5 - dw * 0.5 + vibX, drillY - 4, dw, dh);
    } else {
      ctx.fillStyle = "#515f68";
      ctx.beginPath();
      ctx.moveTo(rigX + rigW * 0.28 + vibX, drillY);
      ctx.lineTo(rigX + rigW * 0.72 + vibX, drillY);
      ctx.lineTo(rigX + rigW * 0.5 + vibX, drillY + drillH);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#d9933b"; ctx.lineWidth = 2; ctx.stroke();
    }
    // Drilling sparks while active
    if (drillPulse > 0.05 && Math.random() < 0.7) {
      spawnParticles(lastDrillTip.x + (Math.random() - 0.5) * 22, lastDrillTip.y, "#f0b354", 2, 70);
    }
    ctx.restore();

    // 2. OUTER ARMORED RIG CHASSIS FRAME + SIDE COPPER MANIFOLDS
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.88)";
    ctx.shadowBlur = 24;
    roundRect(ctx, rigX - 8, rigY - 6, rigW + 16, rigH + 12, 12);
    const frameGrad = ctx.createLinearGradient(rigX - 8, rigY, rigX + rigW + 8, rigY);
    frameGrad.addColorStop(0, "#3b464f");
    frameGrad.addColorStop(0.08, "#222930");
    frameGrad.addColorStop(0.92, "#1c2228");
    frameGrad.addColorStop(1, "#3b464f");
    ctx.fillStyle = frameGrad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#5c6c78";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Left copper thermal pipe (shows vertical convection direction ▲ or ▼!)
    const pipeX = rigX - 4;
    ctx.strokeStyle = invertedHeat ? "#e05442" : "#d9933b";
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(pipeX, rigY + 12); ctx.lineTo(pipeX, rigY + rigH - 12); ctx.stroke();
    // Moving heat bead along copper manifold
    const tFrac = (animTime * 0.45) % 1;
    const beadY = invertedHeat
      ? rigY + 14 + tFrac * (rigH - 28)
      : rigY + rigH - 14 - tFrac * (rigH - 28);
    ctx.fillStyle = "#ffe099";
    ctx.beginPath(); ctx.arc(pipeX, beadY, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Build set of deck indices targeted by current telegraphed threats
    const deckThreats = [[], [], [], [], []];
    if (run.sector && run.sector.threats) {
      run.sector.threats.forEach((th, tIdx) => {
        const out = preview && preview.threatOutcomes[tIdx];
        const mit = out ? out.mitigatedPct >= 95 : false;
        (th.targets || []).forEach((ti) => {
          if (ti >= 0 && ti <= 4) deckThreats[ti].push({ kind: th.kind, mit });
        });
      });
    }

    // 3. RENDER ALL 5 STACKED CUTAWAY DECKS
    lastDeckRects = [];
    for (let i = 0; i < 5; i++) {
      const dk = run.decks[i];
      const def = D.DECKS[dk.id];
      const dx = rigX;
      const dy = rigY + i * (deckH + gap);
      lastDeckRects.push({ x: dx, y: dy, w: rigW, h: deckH });

      const isSelDeck = uiOpts.selectedDeckIdx === i;
      const isCrewTargetHint = !!uiOpts.selectedCrewUid;
      const nextTemp = preview ? preview.temps[i] : dk.temp;
      const isOverheat = dk.temp >= limit || nextTemp >= limit;
      const isFrozen = dk.temp < 0;
      const isFlooded = dk.water >= 2 && !SZ.Engine.hasRelic("diving_bell") && !(dk.id === "airlock" && dk.lv === 2 && dk.branch === "A");

      ctx.save();
      roundRect(ctx, dx, dy, rigW, deckH, 6);
      ctx.clip();

      // Painted cutaway interior!
      if (hasImg(def.img)) {
        drawCover(ctx, ASSETS[def.img], dx, dy, rigW, deckH);
        ctx.fillStyle = dk.steam > 0 ? "rgba(8, 12, 15, 0.14)" : "rgba(6, 10, 14, 0.42)";
        ctx.fillRect(dx, dy, rigW, deckH);
      } else {
        ctx.fillStyle = "#182026";
        ctx.fillRect(dx, dy, rigW, deckH);
      }

      // Active steam tungsten warm highlight
      if (dk.steam > 0 && !isFlooded) {
        const lg = ctx.createRadialGradient(dx + rigW * 0.45, dy + deckH * 0.35, 6, dx + rigW * 0.45, dy + deckH * 0.5, rigW * 0.55);
        lg.addColorStop(0, `rgba(240, 179, 84, ${0.14 + dk.steam * 0.06})`);
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg;
        ctx.fillRect(dx, dy, rigW, deckH);
      }

      // Heat glow overlay (>= 55°C)
      if (dk.temp >= 55) {
        const intensity = Math.min(1, (dk.temp - 50) / 50);
        const pulse = 0.55 + 0.45 * Math.sin(animTime * (isOverheat ? 7 : 3));
        ctx.fillStyle = isOverheat
          ? `rgba(224, 84, 66, ${0.32 * pulse})`
          : `rgba(240, 148, 52, ${0.22 * intensity})`;
        ctx.fillRect(dx, dy, rigW, deckH);
      }

      // Frost & icicles overlay (< 0°C)
      if (isFrozen) {
        const cold = Math.min(1, (-dk.temp + 5) / 35);
        ctx.fillStyle = `rgba(114, 190, 219, ${0.24 * cold})`;
        ctx.fillRect(dx, dy, rigW, deckH);
        ctx.fillStyle = `rgba(205, 238, 252, ${0.72 * cold})`;
        for (let ix = dx + 10; ix < dx + rigW - 64; ix += 18) {
          const ih = (5 + ((ix * 13) % 9)) * cold;
          ctx.beginPath(); ctx.moveTo(ix, dy); ctx.lineTo(ix + 7, dy); ctx.lineTo(ix + 3.5, dy + ih); ctx.closePath(); ctx.fill();
        }
      }

      // Animated rising teal water overlay (water = 1, 2, 3)
      if (dk.water > 0) {
        const wh = deckH * (dk.water === 1 ? 0.30 : dk.water === 2 ? 0.58 : 0.84);
        const wy = dy + deckH - wh;
        ctx.fillStyle = "rgba(42, 134, 166, 0.42)";
        ctx.beginPath();
        ctx.moveTo(dx, dy + deckH);
        for (let wx = dx; wx <= dx + rigW; wx += 14) {
          const wave = Math.sin(animTime * 4 + wx * 0.08 + i) * 2.2;
          ctx.lineTo(wx, wy + wave);
        }
        ctx.lineTo(dx + rigW, dy + deckH);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(150, 224, 248, 0.72)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Crew sprites standing inside this deck!
      const crewHere = run.crew.filter((c) => c.deckIdx === i);
      crewHere.forEach((c, cIdx) => {
        const rDef = D.ROLES[c.role];
        const cx = dx + 42 + cIdx * 52;
        const cy = dy + deckH - 4;
        const ch = Math.min(deckH - 8, 54);
        const isSelCrew = uiOpts.selectedCrewUid === c.uid;

        if (isSelCrew) {
          ctx.fillStyle = "rgba(240, 179, 84, 0.25)";
          ctx.beginPath(); ctx.arc(cx, cy - ch * 0.5, ch * 0.48, 0, Math.PI * 2); ctx.fill();
        }

        const bob = Math.sin(animTime * 2.6 + cIdx * 1.7 + i) * 1.2;
        if (hasImg(rDef.img)) {
          const img = ASSETS[rDef.img];
          const sc = ch / img.naturalHeight;
          const dw = img.naturalWidth * sc;
          ctx.drawImage(img, cx - dw * 0.5, cy - ch + bob, dw, ch);
        } else {
          ctx.fillStyle = "#d9933b";
          roundRect(ctx, cx - 9, cy - ch * 0.8, 18, ch * 0.78, 4); ctx.fill();
        }

        // Tiny role + rank badge over specialist feet
        ctx.fillStyle = isSelCrew ? "#f0b354" : "rgba(9, 13, 17, 0.86)";
        roundRect(ctx, cx - 18, cy - 13, 36, 12, 3); ctx.fill();
        ctx.font = "800 8px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = isSelCrew ? "#0d1115" : (c.fatigue >= 80 ? "#e05442" : "#e8e2d5");
        ctx.fillText(rDef.short + (c.rank >= 2 ? "★" : ""), cx, cy - 4.5);

        hitRegions.push({ kind: "crew", uid: c.uid, deckIdx: i, x: cx - 22, y: dy + 4, w: 44, h: deckH - 8 });
      });

      // Top-left Diegetic Deck Nameplate + Level + Temp/Water Readout
      ctx.fillStyle = "rgba(8, 12, 16, 0.82)";
      roundRect(ctx, dx + 4, dy + 3, 152, 16, 3);
      ctx.fill();
      ctx.font = "800 9px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = dk.lv === 2 ? "#f0b354" : "#e8e2d5";
      ctx.fillText(`${i + 1}. ${def.short}${dk.lv === 2 ? "·" + dk.branch : ""}`, dx + 8, dy + 14);

      // Temperature badge (with live predicted delta arrow!)
      const tDiff = nextTemp - dk.temp;
      const tCol = dk.temp >= limit ? "#e05442" : dk.temp >= 55 ? "#f0b354" : dk.temp < 0 ? "#72bedb" : "#9db8c4";
      ctx.textAlign = "right";
      ctx.fillStyle = tCol;
      ctx.fillText(`${dk.temp}°${tDiff >= 6 ? "▲" : tDiff <= -6 ? "▼" : ""}`, dx + 152, dy + 14);

      // Flooded stamp if disabled
      if (isFlooded) {
        ctx.fillStyle = "rgba(10, 24, 34, 0.82)";
        roundRect(ctx, dx + rigW * 0.5 - 38, dy + deckH * 0.5 - 9, 76, 18, 4);
        ctx.fill();
        ctx.font = "900 9.5px ui-monospace, monospace";
        ctx.fillStyle = "#72bedb";
        ctx.textAlign = "center";
        ctx.fillText("INONDÉ", dx + rigW * 0.5, dy + deckH * 0.5 + 3.5);
      }

      // RIGHT-SIDE DIRECT TACTILE STEAM VALVE CONTROLS (− / PIPS / +)
      const ctrlW = 68;
      const ctrlX = dx + rigW - ctrlW - 4;
      const ctrlY = dy + 4;
      const ctrlH = deckH - 8;
      ctx.fillStyle = "rgba(9, 13, 17, 0.82)";
      roundRect(ctx, ctrlX, ctrlY, ctrlW, ctrlH, 5);
      ctx.fill();
      ctx.strokeStyle = dk.steam > 0 ? "#9c6824" : "#2f3a44";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Steam Pips row at top of control strip
      const pipSize = 10, pipGap = 4;
      const totalPipW = def.maxSteam * pipSize + (def.maxSteam - 1) * pipGap;
      const pipStartX = ctrlX + (ctrlW - totalPipW) * 0.5;
      for (let p = 0; p < def.maxSteam; p++) {
        ctx.fillStyle = p < dk.steam ? "#f0b354" : "#1c242b";
        roundRect(ctx, pipStartX + p * (pipSize + pipGap), ctrlY + 6, pipSize, pipSize, 2.5);
        ctx.fill();
      }

      // − and + buttons at bottom half of control strip
      const btnH = Math.min(26, ctrlH - 22);
      const btnY = ctrlY + ctrlH - btnH - 4;
      const halfW = (ctrlW - 10) * 0.5;

      // Minus button
      ctx.fillStyle = dk.steam > 0 ? "#28323b" : "#13191e";
      roundRect(ctx, ctrlX + 3, btnY, halfW, btnH, 4); ctx.fill();
      ctx.font = "900 14px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = dk.steam > 0 ? "#e8e2d5" : "#445059";
      ctx.fillText("−", ctrlX + 3 + halfW * 0.5, btnY + btnH * 0.72);

      // Plus button
      const canPlus = dk.steam < def.maxSteam && run.steamLeft > 0;
      ctx.fillStyle = canPlus ? "#3d2c15" : "#13191e";
      roundRect(ctx, ctrlX + 7 + halfW, btnY, halfW, btnH, 4); ctx.fill();
      ctx.fillStyle = canPlus ? "#f0b354" : "#445059";
      ctx.fillText("+", ctrlX + 7 + halfW + halfW * 0.5, btnY + btnH * 0.72);

      ctx.restore();

      // Deck Outer Frame Border
      ctx.save();
      roundRect(ctx, dx, dy, rigW, deckH, 6);
      ctx.strokeStyle = isSelDeck ? "#f0b354"
        : isCrewTargetHint ? `rgba(105, 201, 124, ${0.55 + 0.35 * Math.sin(animTime * 5)})`
        : isOverheat ? "#e05442"
        : dk.steam > 0 ? "#a8702a" : "#3a4650";
      ctx.lineWidth = (isSelDeck || isCrewTargetHint) ? 2.2 : 1.3;
      ctx.stroke();
      ctx.restore();

      // Telegraphed Threat Icon on the Left Wall of Targeted Decks!
      if (deckThreats[i].length > 0) {
        const th = deckThreats[i][0];
        const tx = dx - 18, ty = dy + deckH * 0.5;
        ctx.save();
        ctx.fillStyle = th.mit ? "#1c3823" : th.kind === "water" ? "#163544" : th.kind === "ice" ? "#173342" : th.kind === "heat" ? "#452312" : "#451713";
        ctx.beginPath(); ctx.arc(tx, ty, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = th.mit ? "#69c97c" : th.kind === "water" || th.kind === "ice" ? "#72bedb" : th.kind === "heat" ? "#f0b354" : "#e05442";
        ctx.lineWidth = 1.6; ctx.stroke();
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        const sym = th.mit ? "✓" : th.kind === "water" ? "💧" : th.kind === "ice" ? "❄" : th.kind === "heat" ? "🔥" : "!";
        ctx.fillText(sym, tx, ty + 4);
        ctx.restore();
      }

      // Register Touch Hit Regions (Steam − / + on top of deck body so taps never conflict!)
      hitRegions.push({ kind: "deckBody", deckIdx: i, x: dx, y: dy, w: rigW - ctrlW - 4, h: deckH });
      hitRegions.push({ kind: "steamMinus", deckIdx: i, x: ctrlX, y: dy, w: ctrlW * 0.5, h: deckH });
      hitRegions.push({ kind: "steamPlus", deckIdx: i, x: ctrlX + ctrlW * 0.5, y: dy, w: ctrlW * 0.5, h: deckH });
    }

    // 4. PARTICLES & FLOATING TEXTS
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
      ctx.fillStyle = "#06080b";
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    });

    ctx.restore();
  }

  function hitTest(x, y) {
    // Check crew portraits & steam buttons FIRST before deckBody!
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
