/* ==========================================================================
   STRATE ZÉRO v2 — Diegetic Hangar, Carved Geological Map & Drilling UI
   Firefox Android VisualViewport Sync + Illustrated Blueprint Modals
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.UI = (function () {
  const D = SZ.Data;
  const E = SZ.Engine;
  const R = SZ.Render;

  let screen = "base"; // "base" | "blueprint" | "map" | "drill"
  let previewChassisIdx = 0;
  let selectedBpId = "meta_hull";
  let selectedMapNodeId = null;
  let selectedDeckIdx = null;
  let selectedCrewUid = null;
  let launching = false;
  let lastFrame = 0;
  let cachedPreview = null;

  const $ = (id) => document.getElementById(id);

  function invalidatePreview() {
    cachedPreview = null;
  }

  function getTurnPreview() {
    const run = E.getRun();
    if (!run || run.status !== "drill" || !run.sector) return null;
    if (!cachedPreview) cachedPreview = E.simulateTurn(false);
    return cachedPreview;
  }

  function relicEmblemHtml(relic) {
    const st = (relic && D.RELIC_TAG_STYLE[relic.tag]) || { icon: "◈", cls: "" };
    return `<div class="bp-thumb emblem ${st.cls}">${st.icon}</div>`;
  }

  // ========================================================================
  // VIEWPORT HEIGHT LOCK (Fixes Firefox Android dynamic toolbar cutoff)
  // ========================================================================
  function syncViewportHeight() {
    const app = $("app");
    if (!app) return;
    const vv = window.visualViewport;
    const h = vv ? Math.min(window.innerHeight || vv.height, vv.height) : window.innerHeight;
    if (h && h > 200) {
      app.style.height = Math.round(h) + "px";
    }
  }

  // ========================================================================
  // TOASTS & RIVETED MODAL HELPERS
  // ========================================================================
  function showToast(text, cls = "") {
    const box = $("toast-box");
    const el = document.createElement("div");
    el.className = "toast-msg " + cls;
    el.textContent = text;
    box.prepend(el);
    while (box.children.length > 3) box.lastChild.remove();
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.3s ease";
      setTimeout(() => el.remove(), 320);
    }, 3200);
  }

  function openModal(title, html, opts = {}) {
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = html;
    $("modal-close").classList.toggle("hidden", !!opts.hideClose);
    $("modal-backdrop").classList.remove("hidden");
  }

  function closeModal() {
    $("modal-backdrop").classList.add("hidden");
    $("modal-body").innerHTML = "";
  }

  // ========================================================================
  // SCREEN ROUTER
  // ========================================================================
  function setScreen(next) {
    screen = next;
    selectedDeckIdx = null;
    selectedCrewUid = null;
    selectedMapNodeId = null;
    closeDeckSheet();

    $("hud-hangar-top").classList.toggle("hidden", next !== "base");
    $("hud-hangar-bottom").classList.toggle("hidden", next !== "base");
    $("hud-bp-top").classList.toggle("hidden", next !== "blueprint");
    $("hud-bp-bottom").classList.toggle("hidden", next !== "blueprint");
    $("hud-map-top").classList.toggle("hidden", next !== "map");
    $("hud-map-bottom").classList.toggle("hidden", next !== "map");
    $("hud-top").classList.toggle("hidden", next !== "drill");
    $("hud-bottom").classList.toggle("hidden", next !== "drill");

    if (next === "base") renderHangarHUD();
    else if (next === "blueprint") renderBlueprintHUD();
    else if (next === "map") renderMapHUD();
    else if (next === "drill") renderDrillHUD();
  }

  // ========================================================================
  // SCREEN 1: HANGAR POLAIRE HUD
  // ========================================================================
  function currentPreviewChassis() {
    return D.CHASSIS[previewChassisIdx] || D.CHASSIS[0];
  }

  function stepChassis(delta) {
    previewChassisIdx = (previewChassisIdx + delta + D.CHASSIS.length) % D.CHASSIS.length;
    const ch = currentPreviewChassis();
    const m = E.getMeta();
    R.triggerFX({ type: "hangarSwitch", dir: delta });
    if (m.unlockedChassis[ch.id]) {
      E.selectChassis(ch.id);
    } else {
      SZ.Audio.click(0.95);
    }
    renderHangarHUD();
  }

  function cyclePressure() {
    const m = E.getMeta();
    if (m.maxAscension <= 1) {
      showToast("Vainquez la Strate IV pour débloquer Pression P2–P5.", "");
      SZ.Audio.click(0.85);
      return;
    }
    const next = (m.selectedAscension % m.maxAscension) + 1;
    E.selectAscension(next);
    const aDef = D.ASCENSIONS[next - 1];
    showToast(`Pression ${aDef.name} : ${aDef.desc}`, "green");
    renderHangarHUD();
  }

  function renderHangarHUD() {
    const m = E.getMeta();
    const activeRun = E.getRun();
    const ch = currentPreviewChassis();
    const unlocked = !!m.unlockedChassis[ch.id];

    $("base-cores").textContent = `◆ ${m.cores} CAROTTES`;
    $("base-record").textContent = `RECORD ${m.bestDepth} m`;
    $("base-wins").textContent = `${m.wins} VICTOIRE${m.wins > 1 ? "S" : ""}`;
    $("btn-base-sound").classList.toggle("on", SZ.Audio.isEnabled());

    // Resume plate if an expedition is active
    const canResume = activeRun && activeRun.status !== "victory" && activeRun.status !== "defeat";
    $("base-resume-box").classList.toggle("hidden", !canResume);
    if (canResume) {
      const rCh = D.CHASSIS.find((c) => c.id === activeRun.chassisId) || D.CHASSIS[0];
      $("resume-title").textContent = `${rCh.name} · P${activeRun.ascension}`;
      $("resume-sub").textContent = `Strate ${activeRun.stratum} · ${Math.round(activeRun.totalDepth)} m · Coque ${activeRun.hull}/${activeRun.maxHull}`;
    }

    // Chassis technical brass plaque
    $("plaque-name").textContent = ch.name;
    $("plaque-tag").textContent = unlocked ? ch.tag : `VERROUILLÉ · ${ch.unlockCost} ◆`;
    $("plaque-desc").textContent = ch.desc;
    $("plaque-specs").innerHTML = `
      <span class="spec-stamp">COQUE ${ch.maxHull + E.getMetaLv("meta_hull") * 10}</span>
      <span class="spec-stamp amber">VAPEUR ${ch.baseSteam + E.getMetaLv("meta_steam")}</span>
      <span class="spec-stamp">SEUIL ${ch.overheatLimit}°C</span>
      <span class="spec-stamp">DRAFT ×${ch.draftChoices}</span>
    `;

    // Pressure & Workbench buttons
    $("val-hangar-p").textContent = `P${m.selectedAscension}/${m.maxAscension}`;
    const canBuyAny = D.META_UPGRADES.some((u) => {
      const lv = E.getMetaLv(u.id);
      return lv < u.maxLv && m.cores >= u.baseCost + lv * u.stepCost;
    });
    $("bench-dot").classList.toggle("hidden", !canBuyAny);

    // Main launch lever (switches to Unlock if viewing locked chassis!)
    const launchBtn = $("btn-start-run");
    if (!unlocked) {
      const canBuy = m.cores >= ch.unlockCost;
      launchBtn.disabled = !canBuy;
      $("launch-main").textContent = `DÉBLOQUER ${ch.name}`;
      $("launch-sub").textContent = canBuy ? `COÛT : ${ch.unlockCost} ◆ CAROTTES` : `IL FAUT ${ch.unlockCost} ◆ (${m.cores} DISPO)`;
    } else {
      launchBtn.disabled = launching;
      $("launch-main").textContent = "OUVRIR LE PUITS";
      $("launch-sub").textContent = `${ch.name} · PRESSION P${m.selectedAscension}`;
    }
  }

  function triggerLaunchOrUnlock() {
    if (launching) return;
    const m = E.getMeta();
    const ch = currentPreviewChassis();
    if (!m.unlockedChassis[ch.id]) {
      if (E.unlockChassis(ch.id)) {
        showToast(`${ch.name} débloqué dans le hangar !`, "green");
        renderHangarHUD();
      }
      return;
    }
    E.selectChassis(ch.id);
    launching = true;
    SZ.Audio.drill();
    R.triggerFX({ type: "hangarLaunch" });
    setTimeout(() => {
      launching = false;
      E.startNewRun();
    }, 440);
  }

  function openBlueprintScreen() {
    const m = E.getMeta();
    // Auto-focus the first affordable upgrade if any, else keep selection
    const affordable = D.META_UPGRADES.find((u) => {
      const lv = E.getMetaLv(u.id);
      return lv < u.maxLv && m.cores >= u.baseCost + lv * u.stepCost;
    });
    if (affordable) selectedBpId = affordable.id;
    setScreen("blueprint");
  }

  function renderBlueprintHUD() {
    const m = E.getMeta();
    $("bp-cores").textContent = `◆ ${m.cores} CAROTTES`;

    // Pressure ascension strip
    $("bp-asc-row").innerHTML = D.ASCENSIONS.map((a) => {
      const open = a.lv <= m.maxAscension;
      const act = m.selectedAscension === a.lv;
      return `<button class="bp-asc-btn ${act ? "active" : ""}" data-bp-asc="${a.lv}" ${open ? "" : "disabled"} title="${a.desc}">${a.name}${open ? "" : " 🔒"}</button>`;
    }).join("");
    $("bp-asc-row").querySelectorAll("[data-bp-asc]").forEach((btn) => {
      btn.onclick = () => {
        const lv = parseInt(btn.dataset.bpAsc, 10);
        E.selectAscension(lv);
        showToast(`Pression P${lv} : ${D.ASCENSIONS[lv - 1].desc}`, "green");
        renderBlueprintHUD();
      };
    });

    // Selected blueprint upgrade details plate
    const u = D.META_UPGRADES.find((x) => x.id === selectedBpId) || D.META_UPGRADES[0];
    const lv = E.getMetaLv(u.id);
    const maxed = lv >= u.maxLv;
    const cost = u.baseCost + lv * u.stepCost;
    const canBuy = !maxed && m.cores >= cost;

    $("bpi-name").textContent = u.name.toUpperCase();
    $("bpi-lv").textContent = maxed ? "NIVEAU MAX" : `NIV ${lv} / ${u.maxLv}`;
    $("bpi-desc").textContent = u.desc;

    let pips = "";
    for (let i = 0; i < u.maxLv; i++) {
      pips += `<span class="bpi-pip ${i < lv ? (maxed ? "maxed" : "lit") : ""}"></span>`;
    }
    $("bpi-pips").innerHTML = pips;

    const buyBtn = $("btn-bp-buy");
    buyBtn.disabled = !canBuy;
    buyBtn.className = "plate-btn " + (maxed ? "steel" : canBuy ? "green" : "");
    buyBtn.textContent = maxed ? "ACQUIS ✓" : `INSTALLER (${cost} ◆)`;
  }

  function buySelectedBlueprint() {
    if (!selectedBpId) return;
    if (E.buyMetaUpgrade(selectedBpId)) {
      R.triggerFX({ type: "bpUpgrade", upgradeId: selectedBpId });
      renderBlueprintHUD();
    }
  }

  // ========================================================================
  // SCREEN 2: COUPE GÉOLOGIQUE MAP HUD
  // ========================================================================
  const NODE_INFO = {
    drill:    { title: "GALERIE DE FORAGE", sub: "Strate standard · +26 Ferraille, +4 Carottes & Draft." },
    rich:     { title: "FILON MINÉRAL RICHE", sub: "Roche plus dense · +42 Ferraille, +7 Carottes & Draft." },
    hazard:   { title: "FAILLE SISMIQUE", sub: "Double menace · Relique garantie en fin de secteur !" },
    workshop: { title: "ATELIER SOUTERRAIN", sub: "Réorganisez vos étages gratuitement, réparez ou spécialisez Niv.2." },
    camp:     { title: "CAMP D'EXPÉDITION", sub: "Rencontre ou abri souterrain avec choix tactique." },
    boss:     { title: "VERROU DE STRATE", sub: "Boss géologique multi-phases · Relique + passage strate suivante." }
  };

  function renderMapHUD() {
    const run = E.getRun();
    if (!run) return setScreen("base");
    const st = E.getStratum();

    $("map-stratum").textContent = st.short;
    $("map-depth").textContent = `${Math.round(run.totalDepth)} m`;
    $("map-asc").textContent = `P${run.ascension}`;
    $("map-relic-count").textContent = run.relics.length;

    $("map-stats-bar").innerHTML = `
      <div class="stat-gauge"><span class="sg-lbl">COQUE</span><strong class="sg-val ${run.hull < run.maxHull * 0.4 ? "red" : "green"}">${run.hull}/${run.maxHull}</strong></div>
      <div class="stat-gauge"><span class="sg-lbl">FER</span><strong class="sg-val">${run.scrap}</strong></div>
      <div class="stat-gauge"><span class="sg-lbl">◆</span><strong class="sg-val amber">${run.coresEarned}</strong></div>
      <div class="stat-gauge"><span class="sg-lbl">MOR</span><strong class="sg-val">${run.morale}%</strong></div>
      <div class="stat-gauge"><span class="sg-lbl">ÉQ</span><strong class="sg-val">${run.crew.length}/6</strong></div>
    `;

    const selNode = selectedMapNodeId ? E.findMapNode(selectedMapNodeId) : null;
    const isAvail = selNode && run.map.availableIds.includes(selNode.id);
    const enterBtn = $("btn-map-enter");

    if (selNode) {
      const ni = NODE_INFO[selNode.type] || NODE_INFO.drill;
      $("mtp-title").textContent = selNode.type === "boss" ? `BOSS · ${st.boss.name}` : ni.title;
      $("mtp-sub").textContent = selNode.type === "boss" ? `${st.boss.desc} (${st.boss.depth} m)` : ni.sub;
      enterBtn.classList.toggle("hidden", !isAvail);
      enterBtn.textContent = selNode.type === "workshop" ? "ENTRER" : selNode.type === "camp" ? "EXPLORER" : "DESCENDRE";
    } else {
      $("mtp-title").textContent = st.name;
      $("mtp-sub").textContent = "Touchez une cavité éclairée en ambre pour inspecter ou descendre.";
      enterBtn.classList.add("hidden");
    }

    // Reopen pending draft / shop / event modals cleanly if resuming
    if (run.pendingDraft && $("modal-backdrop").classList.contains("hidden")) openDraftModal(run.pendingDraft);
    else if (run.pendingShop && $("modal-backdrop").classList.contains("hidden")) openWorkshopModal(run.pendingShop);
    else if (run.pendingEvent && $("modal-backdrop").classList.contains("hidden")) openEventModal(run.pendingEvent);
  }

  // ========================================================================
  // SCREEN 3: DRILLING HUD
  // ========================================================================
  function renderDrillHUD() {
    const run = E.getRun();
    if (!run || !run.sector) return;
    invalidatePreview();
    const prev = getTurnPreview();
    const st = E.getStratum();

    $("hud-stratum").textContent = st.short;
    $("hud-depth").textContent = `${run.sector.drilled} / ${run.sector.targetDepth} m`;
    $("hud-turn").textContent = `T${run.sector.turn}`;
    $("hud-relic-count").textContent = run.relics.length;
    $("hud-crew-count").textContent = run.crew.length;
    $("btn-sound").classList.toggle("on", SZ.Audio.isEnabled());

    // Live sector depth progress bar (current drilled + projected turn gain)
    const pctNow = Math.min(100, Math.round((run.sector.drilled / Math.max(1, run.sector.targetDepth)) * 100));
    const pctNext = Math.min(100, Math.round(((run.sector.drilled + prev.drillGain) / Math.max(1, run.sector.targetDepth)) * 100));
    $("depth-bar-fill").style.width = pctNow + "%";
    $("depth-bar-preview").style.width = pctNext + "%";

    const hEl = $("val-hull");
    hEl.textContent = `${run.hull}/${run.maxHull}`;
    hEl.className = "sg-val " + (run.hull < run.maxHull * 0.35 ? "red" : run.hull < run.maxHull * 0.65 ? "amber" : "green");
    const armEl = $("val-armor");
    armEl.classList.toggle("hidden", prev.armorGain <= 0);
    armEl.textContent = `+${prev.armorGain}B`;

    $("val-steam").textContent = `${run.steamLeft}/${run.steamMax}`;
    $("val-morale").textContent = `${run.morale}%`;
    $("val-morale").className = "sg-val " + (run.morale >= 75 ? "green" : run.morale <= 30 ? "red" : "");
    $("val-scrap").textContent = run.scrap;
    $("val-cores").textContent = run.coresEarned;

    $("threat-sector").textContent = run.sector.name;
    $("threat-preview").textContent = `FORAGE +${prev.drillGain} m${prev.nextTurnSteam > 0 ? ` · +${prev.nextTurnSteam} Vap.` : ""}`;

    $("threat-led").className = "led " + (prev.netHullDmg > 0 || prev.overheatDmg > 0 ? "red" : prev.mitigatedCount > 0 ? "green" : "amber");
    $("threat-chips").innerHTML = run.sector.threats.map((th, idx) => {
      const out = prev.threatOutcomes[idx];
      const mit = out && out.mitigatedPct >= 95;
      const cls = mit ? "mitigated" : th.kind === "ice" || th.kind === "water" ? "ice" : th.kind === "heat" ? "heat" : th.kind === "hard" ? "hard" : "";
      const mitTxt = out && out.mitigatedPct > 0 && !mit ? ` (-${out.mitigatedPct}%)` : "";
      const hardTxt = (th.hardRock && !mit) ? (out.hardCountered ? " [ROCHE CONTRÉE ✓]" : " [-35% FORAGE !]") : "";
      return `<span class="t-chip ${cls}">${th.name} : ${th.desc}${mitTxt}${hardTxt}</span>`;
    }).join("");

    const hullTxt = prev.netHullDmg > 0
      ? `-${prev.netHullDmg} COQUE !`
      : prev.hullHeal > 0 ? `+${prev.hullHeal} COQUE` : "COQUE INTACTE";
    $("drill-btn-sub").textContent = `+${prev.drillGain} m · ${hullTxt}${prev.overheatDmg > 0 ? " (SURCHAUFFE !)" : ""}`;
    $("drill-btn-sub").style.color = prev.netHullDmg > 0 ? "#f8b4aa" : "#c8eed0";

    const hotDeckIdx = run.decks.findIndex((d) => d.temp >= 45);
    $("btn-vent-all").disabled = run.ventedThisTurn || hotDeckIdx === -1;
    $("btn-vent-all").classList.toggle("red", !run.ventedThisTurn && run.decks.some((d) => d.temp >= E.getOverheatLimit() - 10));

    $("crew-dock").innerHTML = run.crew.map((c) => {
      const rDef = D.ROLES[c.role];
      const dkName = D.DECKS[run.decks[c.deckIdx].id].short;
      const sel = selectedCrewUid === c.uid;
      const fatCls = c.fatigue >= 80 ? "crit" : c.fatigue >= 50 ? "warn" : "";
      const restedTxt = c.restedBoost > 0 ? ` <span class='green'>+${Math.round(c.restedBoost * 100)}%</span>` : "";
      return `
        <button class="crew-chip ${sel ? "selected" : ""} ${c.fatigue >= 80 ? "tired" : ""}" data-crew="${c.uid}">
          <div class="crew-chip-top">${rDef.short}${c.rank >= 2 ? "★" : ""}${restedTxt}</div>
          <div class="crew-chip-deck">P${c.deckIdx + 1}·${dkName}</div>
          <div class="fat-track"><div class="fat-fill ${fatCls}" style="width:${Math.max(8, 100 - c.fatigue)}%"></div></div>
        </button>
      `;
    }).join("");

    $("crew-dock").querySelectorAll("[data-crew]").forEach((btn) => {
      btn.onclick = () => {
        selectedCrewUid = selectedCrewUid === btn.dataset.crew ? null : btn.dataset.crew;
        closeDeckSheet();
        SZ.Audio.click(1.1);
        renderDrillHUD();
      };
    });

    if (selectedDeckIdx !== null) renderDeckSheet(selectedDeckIdx);
  }

  function openDeckSheet(idx) {
    selectedDeckIdx = idx;
    renderDeckSheet(idx);
    $("deck-sheet").classList.remove("hidden");
  }

  function closeDeckSheet() {
    selectedDeckIdx = null;
    $("deck-sheet").classList.add("hidden");
  }

  function renderDeckSheet(idx) {
    const run = E.getRun();
    if (!run || !run.decks[idx]) return closeDeckSheet();
    const dk = run.decks[idx];
    const def = D.DECKS[dk.id];
    const brDef = dk.lv === 2 ? (dk.branch === "A" ? def.branchA : def.branchB) : null;
    const limit = E.getOverheatLimit();

    $("ds-dot").className = "led " + (dk.temp >= limit ? "red" : dk.water >= 2 ? "ice" : dk.steam > 0 ? "green" : "amber");
    $("ds-name").textContent = `PONT ${idx + 1} · ${def.name.toUpperCase()}`;
    $("ds-lv").textContent = dk.lv === 2 ? `NIV 2 (${dk.branch})` : "NIV 1";

    let pipsHtml = "";
    for (let p = 0; p < def.maxSteam; p++) pipsHtml += `<span class="s-pip ${p < dk.steam ? "lit" : ""}"></span>`;
    const canVent = !run.ventedThisTurn && dk.temp >= 45;

    const prev = getTurnPreview();
    const rep = prev && prev.deckReports ? prev.deckReports[idx] : null;
    const liveStr = rep && rep.chips.length ? rep.chips.join(" · ") : "Aucune action active (ajoutez de la Vapeur ou un spécialiste)";
    $("ds-body").innerHTML = `
      <div class="bp-desc" style="color:var(--cream);">${brDef ? `<strong>${brDef.name} :</strong> ${brDef.desc}` : def.desc}</div>
      ${def.synHint ? `<div class="syn-badge-inline">${def.synHint}</div>` : ""}
      <div class="bp-syn" style="margin-top:2px;">EFFET CE TOUR : ${liveStr}</div>
      <div class="plaque-specs">
        <span class="spec-stamp ${dk.temp >= limit ? "red" : dk.temp < 0 ? "ice" : "amber"}">TEMP ${dk.temp}°C / ${limit}°C</span>
        <span class="spec-stamp ${dk.water >= 2 ? "ice" : ""}">EAU ${dk.water}/3</span>
        <span class="spec-stamp">MÉTIER : ${D.ROLES[def.preferredRole].name.toUpperCase()}</span>
      </div>
      <div class="steam-ctrl-row">
        <span style="font-family:var(--mono);font-size:10px;font-weight:800;">VAPEUR (${dk.steam}/${def.maxSteam})</span>
        <div class="steam-pips">
          <button class="steel-btn icon" id="ds-st-m" ${dk.steam > 0 ? "" : "disabled"}>−</button>
          ${pipsHtml}
          <button class="steel-btn icon on" id="ds-st-p" ${dk.steam < def.maxSteam && run.steamLeft > 0 ? "" : "disabled"}>+</button>
        </div>
      </div>
      ${canVent ? `<button class="plate-btn ice sm" id="ds-vent">PURGER (-35°C${E.hasRelic("live_steam") ? " · +40 m !" : ""})</button>` : ""}
    `;

    $("ds-st-m").onclick = () => E.setDeckSteam(idx, -1);
    $("ds-st-p").onclick = () => E.setDeckSteam(idx, +1);
    const vBtn = $("ds-vent");
    if (vBtn) vBtn.onclick = () => E.ventDeck(idx);
  }

  // ========================================================================
  // UNIFIED FULLSCREEN CANVAS TAP ROUTER (Hangar + Map + Drill)
  // ========================================================================
  function handleCanvasTap(e) {
    const rect = $("world-canvas").getBoundingClientRect();
    const hit = R.hitTest(e.clientX - rect.left, e.clientY - rect.top);

    if (screen === "base") {
      if (!hit) return;
      if (hit.kind === "hangarPrevRig") stepChassis(-1);
      else if (hit.kind === "hangarNextRig") stepChassis(+1);
      else if (hit.kind === "hangarUnlockRig") triggerLaunchOrUnlock();
      else if (hit.kind === "hangarPressure") cyclePressure();
      else if (hit.kind === "hangarBench") { SZ.Audio.click(1.05); openBlueprintScreen(); }
      return;
    }

    if (screen === "blueprint") {
      if (!hit || hit.kind !== "bpNode") return;
      if (selectedBpId === hit.upgradeId) {
        buySelectedBlueprint();
      } else {
        selectedBpId = hit.upgradeId;
        SZ.Audio.click(1.1);
        renderBlueprintHUD();
      }
      return;
    }

    if (screen === "map") {
      if (!hit || hit.kind !== "mapNode") {
        selectedMapNodeId = null;
        renderMapHUD();
        return;
      }
      // Double-tap on an already selected reachable cavern immediately enters it!
      if (selectedMapNodeId === hit.nodeId && hit.avail) {
        E.enterMapNode(hit.nodeId);
        return;
      }
      selectedMapNodeId = hit.nodeId;
      SZ.Audio.click(hit.avail ? 1.15 : 0.85);
      renderMapHUD();
      return;
    }

    if (screen === "drill") {
      if (!hit) {
        selectedCrewUid = null;
        closeDeckSheet();
        renderDrillHUD();
        return;
      }
      if (hit.kind === "threatBadge") { SZ.Audio.click(1.05); openForecastModal(); return; }
      if (hit.kind === "steamMinus") { E.setDeckSteam(hit.deckIdx, -1); return; }
      if (hit.kind === "steamPlus") { E.setDeckSteam(hit.deckIdx, +1); return; }
      if (hit.kind === "crew") {
        if (selectedCrewUid && selectedCrewUid !== hit.uid) {
          E.moveCrew(selectedCrewUid, hit.deckIdx);
          selectedCrewUid = null;
        } else {
          selectedCrewUid = selectedCrewUid === hit.uid ? null : hit.uid;
          closeDeckSheet();
          SZ.Audio.click(1.1);
        }
        renderDrillHUD();
        return;
      }
      if (hit.kind === "deckBody") {
        if (selectedCrewUid) {
          E.moveCrew(selectedCrewUid, hit.deckIdx);
          selectedCrewUid = null;
          renderDrillHUD();
        } else {
          SZ.Audio.click(1.0);
          openDeckSheet(hit.deckIdx);
        }
      }
    }
  }

  // ========================================================================
  // ILLUSTRATED BLUEPRINT MODALS (Draft, Workshop, Events, Relics, Crew, Rig)
  // ========================================================================
  function sceneBannerHtml(imgKey, kicker, title, tall = false) {
    return `
      <div class="scene-banner ${tall ? "tall" : ""}">
        <img src="${D.assetUrl(imgKey)}" alt="${title}" />
        <div class="scene-banner-grad">
          <div class="scene-banner-kicker">${kicker}</div>
          <div class="scene-banner-title">${title}</div>
        </div>
      </div>
    `;
  }

  function openBossIntroModal() {
    const run = E.getRun();
    if (!run || !run.sector || !run.sector.isBoss) return;
    const st = E.getStratum();
    const b = st.boss;
    const patHtml = b.pattern.map((p, idx) => `
      <div class="forecast-row">
        <strong class="amber">CYCLE ${idx + 1} · ${p.name}</strong>
        <span style="font-size:10px;color:#c7d0d6;text-align:right;">${p.desc}</span>
      </div>
    `).join("");

    openModal(`ALERTE SISMIQUE · ${st.short}`, `
      ${sceneBannerHtml(b.img || ("boss_" + run.stratum), `VERROU GÉOLOGIQUE · ${run.sector.targetDepth} m`, b.name, true)}
      <div class="story-panel">${b.desc}</div>
      <div class="section-bar">SÉQUENCE D'ATTAQUES DU BOSS</div>
      ${patHtml}
      <button class="plate-btn red" id="btn-boss-engage">ENGAGER LE FORAGE</button>
    `, { hideClose: true });
    $("btn-boss-engage").onclick = () => { SZ.Audio.drill(); closeModal(); };
  }

  function draftThumbHtml(c, run) {
    if (c.kind === "deck") {
      const def = D.DECKS[c.deckId];
      return `<div class="bp-thumb"><img src="${D.assetUrl(def.img)}" alt="${def.short}" /></div>`;
    }
    if (c.kind === "upgrade") {
      const dk = run.decks[c.deckIdx];
      const def = D.DECKS[dk.id];
      return `<div class="bp-thumb"><img src="${D.assetUrl(def.img)}" alt="${def.short}" /></div>`;
    }
    if (c.kind === "recruit") {
      const rDef = D.ROLES[c.roleId];
      return `<div class="bp-thumb portrait"><img src="${D.assetUrl(rDef.img)}" alt="${rDef.name}" /></div>`;
    }
    if (c.kind === "promote") {
      const m = run.crew.find((x) => x.uid === c.crewUid);
      const rDef = m ? D.ROLES[m.role] : D.ROLES.driller;
      return `<div class="bp-thumb portrait"><img src="${D.assetUrl(rDef.img)}" alt="${rDef.name}" /></div>`;
    }
    const rel = D.RELICS.find((x) => x.id === c.relicId);
    return relicEmblemHtml(rel);
  }

  function openDraftModal(draft) {
    const run = E.getRun();
    const canReroll = run.rerolls > 0 || run.scrap >= 15;
    const rrLabel = run.rerolls > 0 ? `RELANCER (${run.rerolls} GRATUIT)` : "RELANCER (15 FER)";

    const cardsHtml = draft.choices.map((c, idx) => `
      <button class="bp-card ${c.kind === "relic" ? "" : c.kind === "deck" ? "deck" : c.kind === "upgrade" ? "upgrade" : "crew"}" data-draft="${idx}">
        ${draftThumbHtml(c, run)}
        <div class="bp-info">
          <div class="bp-top">
            <strong>${c.title}</strong>
            <span class="brass-tag">${c.tag}</span>
          </div>
          <div class="bp-desc">${c.desc}</div>
          ${c.syn ? `<div class="bp-syn">${c.syn}</div>` : ""}
        </div>
      </button>
    `).join("");

    const draftBanner = draft.isBoss
      ? sceneBannerHtml("boss_" + run.stratum, "BARRIÈRE PERCÉE", draft.title)
      : draft.nodeType === "rich"
        ? sceneBannerHtml("ev_vein", "FILON EXTRAIT", draft.title)
        : draft.nodeType === "hazard"
          ? sceneBannerHtml("ev_camp", "FAILLE FRANCHIE", draft.title)
          : "";
    openModal(draft.title, `
      ${draftBanner}
      <div class="bp-desc">Sélectionnez un plan ou une relique à intégrer à la foreuse :</div>
      ${cardsHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px;">
        <button class="plate-btn steel sm" id="btn-draft-reroll" ${canReroll ? "" : "disabled"}>${rrLabel}</button>
        <button class="plate-btn steel sm" id="btn-draft-skip">PASSER (+15 FER)</button>
      </div>
    `, { hideClose: true });

    $("modal-body").querySelectorAll("[data-draft]").forEach((btn) => {
      btn.onclick = () => { closeModal(); E.applyDraftChoice(parseInt(btn.dataset.draft, 10)); };
    });
    $("btn-draft-reroll").onclick = () => E.rerollDraft();
    $("btn-draft-skip").onclick = () => { closeModal(); E.skipDraft(); };
  }

  function openDeckSlotPickerModal(payload) {
    const run = E.getRun();
    const newDef = D.DECKS[payload.deckId];
    const rowsHtml = run.decks.map((dk, idx) => {
      const def = D.DECKS[dk.id];
      return `
        <button class="bp-card deck" data-slot="${idx}">
          <div class="bp-thumb"><img src="${D.assetUrl(def.img)}" alt="${def.short}" /></div>
          <div class="bp-info">
            <div class="bp-top"><strong>ÉTAGE ${idx + 1} · ${def.name}</strong><span class="brass-tag">NIV ${dk.lv}</span></div>
            <div class="bp-desc">Remplacer par <strong>${newDef.name}</strong>.</div>
          </div>
        </button>
      `;
    }).join("");

    openModal(`INSTALLER : ${newDef.name.toUpperCase()}`, `
      <div class="bp-desc">Étage 1 = Sommet · Étage 5 = Base près de la foreuse :</div>
      ${rowsHtml}
      <button class="plate-btn steel sm" id="btn-slot-cancel">◀ RETOUR</button>
    `, { hideClose: true });

    $("modal-body").querySelectorAll("[data-slot]").forEach((btn) => {
      btn.onclick = () => {
        const slotIdx = parseInt(btn.dataset.slot, 10);
        closeModal();
        if (payload.fromShop) { E.shopBuyDeck(slotIdx); openWorkshopModal(E.getRun().pendingShop); }
        else E.applyDraftChoice(payload.choiceIdx, slotIdx);
      };
    });
    $("btn-slot-cancel").onclick = () => {
      if (payload.fromShop) openWorkshopModal(E.getRun().pendingShop);
      else openDraftModal(E.getRun().pendingDraft);
    };
  }

  function workshopSynergyHint(decks, idx) {
    const dk = decks[idx];
    const notes = [];
    if (dk.id === "boiler" && idx > 0) notes.push(`▲ Booste ${D.DECKS[decks[idx - 1].id].short}`);
    if (dk.id === "overcharge" && idx < 4) notes.push(`▼ Amplifie ${D.DECKS[decks[idx + 1].id].short}`);
    if (dk.id === "relay") {
      const adj = [idx - 1, idx + 1].filter((k) => k >= 0 && k <= 4).map((k) => D.DECKS[decks[k].id].short);
      if (adj.length) notes.push(`⇅ Relais → ${adj.join(" & ")}`);
    }
    if (dk.id === "workshop") {
      const match = [idx - 1, idx + 1].some((k) => k >= 0 && k <= 4 && (decks[k].id === "drive" || decks[k].id === "airlock"));
      if (match) notes.push("⇅ +4B synergie active");
    }
    if (dk.id === "greenhouse" && idx < 4 && decks[idx + 1].id === "boiler") notes.push("▲ Chauffée par Chaudière");
    if (dk.id === "cryo") {
      const hotAdj = [idx - 1, idx + 1].some((k) => k >= 0 && k <= 4 && (decks[k].id === "boiler" || decks[k].id === "overcharge" || decks[k].id === "drive"));
      if (hotAdj) notes.push("⇅ Capte chaleur voisine → B");
    }
    return notes.join(" · ");
  }

  function openWorkshopModal(shop) {
    const run = E.getRun();
    if (!run || !shop) return;

    const orderHtml = run.decks.map((dk, idx) => {
      const def = D.DECKS[dk.id];
      const synTxt = workshopSynergyHint(run.decks, idx);
      return `
        <div class="rig-order-row">
          <img class="rig-order-thumb" src="${D.assetUrl(def.img)}" alt="${def.short}" />
          <div class="rig-order-info">
            <strong>${idx + 1}. ${def.name} ${dk.lv === 2 ? `(${dk.branch})` : ""}</strong>
            <span>${dk.lv === 1 ? "Spécialisable Niv.2 (30 Fer)" : "Niveau Max"}</span>
            ${synTxt ? `<div class="ws-syn-row">${synTxt}</div>` : ""}
          </div>
          <div class="rig-order-btns">
            <button class="steel-btn icon sm" data-up="${idx}" ${idx === 0 ? "disabled" : ""}>▲</button>
            <button class="steel-btn icon sm" data-dn="${idx}" ${idx === 4 ? "disabled" : ""}>▼</button>
            ${dk.lv === 1 ? `<button class="plate-btn sm" data-upg="${idx}" ${run.scrap >= 30 ? "" : "disabled"}>NIV.2</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    const relicsHtml = shop.relics.map((item, idx) => {
      const r = D.RELICS.find((x) => x.id === item.id);
      const st = (r && D.RELIC_TAG_STYLE[r.tag]) || { icon: "◈" };
      return `
        <div class="rig-order-row">
          <div class="rig-order-info">
            <strong class="amber">${st.icon} ${r.name} · ${r.tag}</strong>
            <span>${r.desc}</span>
          </div>
          <button class="plate-btn sm ${item.bought ? "green" : ""}" data-buy-r="${idx}" ${item.bought || run.scrap < item.price ? "disabled" : ""}>
            ${item.bought ? "OK" : `${item.price} F`}
          </button>
        </div>
      `;
    }).join("");

    let deckHtml = "";
    if (shop.deck) {
      const d = D.DECKS[shop.deck.id];
      deckHtml = `
        <div class="rig-order-row">
          <img class="rig-order-thumb" src="${D.assetUrl(d.img)}" alt="${d.short}" />
          <div class="rig-order-info">
            <strong class="ice">Plan : ${d.name}</strong>
            <span>${d.desc}</span>
          </div>
          <button class="plate-btn sm ice" id="btn-shop-deck" ${shop.deck.bought || run.scrap < shop.deck.price ? "disabled" : ""}>
            ${shop.deck.bought ? "OK" : `${shop.deck.price} F`}
          </button>
        </div>
      `;
    }

    openModal(`ATELIER SOUTERRAIN · ${run.scrap} FER`, `
      ${sceneBannerHtml("ev_workshop", "HALTE TECHNIQUE", "ATELIER DE RÉAGENCEMENT")}
      <div class="ws-actions-bar">
        <button class="plate-btn green sm" id="btn-shop-heal" ${run.scrap >= 18 && run.hull < run.maxHull ? "" : "disabled"}>SOUDER +30♥ (18 F)</button>
        <button class="plate-btn ice sm" id="btn-shop-rest" ${!shop.rested && run.scrap >= 14 ? "" : "disabled"}>${shop.rested ? "ÉQUIPAGE REPOSÉ ✓" : "PAUSE -40% FAT (14 F)"}</button>
      </div>
      <div style="display:flex;justify-content:space-between;font-family:var(--mono);font-size:10px;color:var(--muted);">
        <span class="green">COQUE ${run.hull}/${run.maxHull}</span>
        <span>MORAL ${run.morale}%</span>
      </div>
      <div class="section-bar">ORDRE VERTICAL DES PONTS (GRATUIT)</div>
      ${orderHtml}
      <div class="section-bar">RELIQUES &amp; PLANS DISPONIBLES</div>
      ${relicsHtml}
      ${deckHtml}
      <button class="plate-btn green" id="btn-shop-done" style="margin-top:4px;">QUITTER L'ATELIER</button>
    `, { hideClose: true });

    $("btn-shop-heal").onclick = () => { E.shopRepairHull(); openWorkshopModal(shop); };
    $("btn-shop-rest").onclick = () => { E.shopRestCrew(); openWorkshopModal(shop); };
    $("modal-body").querySelectorAll("[data-up]").forEach((b) => {
      b.onclick = () => { const i = parseInt(b.dataset.up, 10); E.swapDeckOrder(i, i - 1); openWorkshopModal(shop); };
    });
    $("modal-body").querySelectorAll("[data-dn]").forEach((b) => {
      b.onclick = () => { const i = parseInt(b.dataset.dn, 10); E.swapDeckOrder(i, i + 1); openWorkshopModal(shop); };
    });
    $("modal-body").querySelectorAll("[data-upg]").forEach((b) => {
      b.onclick = () => openBranchPickerModal(parseInt(b.dataset.upg, 10), shop);
    });
    $("modal-body").querySelectorAll("[data-buy-r]").forEach((b) => {
      b.onclick = () => { E.shopBuyRelic(parseInt(b.dataset.buyR, 10)); openWorkshopModal(shop); };
    });
    const sdBtn = $("btn-shop-deck");
    if (sdBtn) sdBtn.onclick = () => openDeckSlotPickerModal({ deckId: shop.deck.id, fromShop: true });
    $("btn-shop-done").onclick = () => { closeModal(); E.closeWorkshop(); };
  }

  function openBranchPickerModal(deckIdx, shop) {
    const dk = E.getRun().decks[deckIdx];
    const def = D.DECKS[dk.id];
    openModal(`SPÉCIALISATION : ${def.name.toUpperCase()}`, `
      <div class="bp-desc">Choisissez la branche Niv.2 définitive (30 Ferraille) :</div>
      <button class="bp-card upgrade" id="br-a">
        <div class="bp-thumb"><img src="${D.assetUrl(def.img)}" alt="${def.short}" /></div>
        <div class="bp-info">
          <div class="bp-top"><strong>BRANCHE A · ${def.branchA.name}</strong></div>
          <div class="bp-desc">${def.branchA.desc}</div>
        </div>
      </button>
      <button class="bp-card deck" id="br-b">
        <div class="bp-thumb"><img src="${D.assetUrl(def.img)}" alt="${def.short}" /></div>
        <div class="bp-info">
          <div class="bp-top"><strong>BRANCHE B · ${def.branchB.name}</strong></div>
          <div class="bp-desc">${def.branchB.desc}</div>
        </div>
      </button>
      <button class="plate-btn steel sm" id="br-back">◀ ANNULER</button>
    `, { hideClose: true });
    $("br-a").onclick = () => { E.shopUpgradeDeck(deckIdx, "A"); openWorkshopModal(shop); };
    $("br-b").onclick = () => { E.shopUpgradeDeck(deckIdx, "B"); openWorkshopModal(shop); };
    $("br-back").onclick = () => openWorkshopModal(shop);
  }

  function openEventModal(ev) {
    const run = E.getRun();
    openModal(ev.title, `
      ${sceneBannerHtml(ev.img || "ev_camp", "RENCONTRE SOUTERRAINE", ev.title)}
      <div class="story-panel">${ev.text}</div>
      ${ev.choices.map((c, idx) => {
        const ok = !c.costScrap || run.scrap >= c.costScrap;
        return `
          <button class="bp-card" data-ev="${idx}" ${ok ? "" : "disabled"}>
            <div class="bp-info">
              <div class="bp-top"><strong>${c.label}</strong></div>
              <div class="bp-desc">${c.sub}</div>
            </div>
          </button>
        `;
      }).join("")}
    `, { hideClose: true });
    $("modal-body").querySelectorAll("[data-ev]").forEach((btn) => {
      btn.onclick = () => { closeModal(); E.resolveCampEvent(parseInt(btn.dataset.ev, 10)); };
    });
  }

  function openRelicsModal() {
    const run = E.getRun();
    if (!run) return;
    openModal(`RELIQUES ACTIVES (${run.relics.length})`, run.relics.map((rid) => {
      const r = D.RELICS.find((x) => x.id === rid);
      if (!r) return "";
      return `<div class="bp-card" style="cursor:default;">${relicEmblemHtml(r)}<div class="bp-info"><div class="bp-top"><strong>${r.name}</strong><span class="brass-tag">${r.tag}</span></div><div class="bp-desc">${r.desc}</div></div></div>`;
    }).join(""));
  }

  function openCrewModal() {
    const run = E.getRun();
    if (!run) return;
    openModal(`ÉQUIPAGE (${run.crew.length}/6)`, run.crew.map((c) => {
      const rDef = D.ROLES[c.role];
      const tDef = D.TRAITS.find((t) => t.id === c.trait);
      return `
        <div class="bp-card crew" style="cursor:default;">
          <div class="bp-thumb portrait"><img src="${D.assetUrl(rDef.img)}" alt="${rDef.name}" /></div>
          <div class="bp-info">
            <div class="bp-top"><strong>${c.name} · ${rDef.name} ${c.rank >= 2 ? "★" : ""}</strong><span class="brass-tag">FAT ${c.fatigue}%</span></div>
            <div class="bp-desc">${rDef.bonus}</div>
            <div class="bp-syn">Trait ${tDef.name} : ${tDef.desc}</div>
          </div>
        </div>
      `;
    }).join(""));
  }

  function openRigQuickModal() {
    const run = E.getRun();
    if (!run) return;
    const rows = run.decks.map((dk, i) => {
      const def = D.DECKS[dk.id];
      const br = dk.lv === 2 ? (dk.branch === "A" ? def.branchA.name : def.branchB.name) : "Niv.1";
      const synTxt = workshopSynergyHint(run.decks, i);
      return `
        <div class="rig-order-row">
          <img class="rig-order-thumb" src="${D.assetUrl(def.img)}" alt="${def.short}" />
          <div class="rig-order-info">
            <strong>${i + 1}. ${def.name} (${br})</strong>
            <span>${def.desc}</span>
            ${synTxt ? `<div class="ws-syn-row">${synTxt}</div>` : ""}
          </div>
        </div>
      `;
    }).join("");
    openModal("CONFIGURATION DE LA FOREUSE", `
      <div class="bp-desc">Réorganisez vos étages gratuitement aux Ateliers souterrains.</div>
      ${rows}
      <button class="plate-btn steel sm" id="btn-rig-crew">VOIR L'ÉQUIPAGE (${run.crew.length})</button>
    `);
    $("btn-rig-crew").onclick = () => openCrewModal();
  }

  function openRunSummaryModal(victory) {
    const run = E.getRun();
    const title = victory ? "VICTOIRE · STRATE ZÉRO ATTEINTE !" : "COQUE PERCÉE · FIN DE DESCENTE";
    const text = victory
      ? `Votre foreuse a percé le Verrou de Strate Zéro à ${Math.round(run.totalDepth)} m de profondeur ! Les carottes remontent à la Base Polaire et déverrouillent le palier de Pression supérieur.`
      : `La pression des profondeurs a eu raison de la coque à ${Math.round(run.totalDepth)} m. Vos capsules de carottes sont néanmoins remontées au Hangar Polaire pour renforcer votre prochaine descente.`;

    openModal(title, `
      ${sceneBannerHtml(victory ? "end_victory" : "end_defeat", victory ? "PERCÉE TOTALE" : "CAPSULES REMONTÉES", victory ? "STRATE ZÉRO ATTEINTE" : "FIN D'EXPÉDITION", true)}
      <div class="story-panel">${text}</div>
      <div class="stats-2col">
        <div class="stat-tile"><small>PROFONDEUR</small><strong>${Math.round(run.totalDepth)} m</strong></div>
        <div class="stat-tile"><small>CAROTTES GAGNÉES</small><strong class="green">+${run.finalCoresBanked || 0} ◆</strong></div>
        <div class="stat-tile"><small>SECTEURS · TOURS</small><strong>${run.stats.sectors} · ${run.stats.turns}T</strong></div>
        <div class="stat-tile"><small>RELIQUES · CONTRES</small><strong>${run.relics.length} · ${run.stats.threatsBlocked}</strong></div>
      </div>
      <button class="plate-btn green" id="btn-sum-base">RETOUR AU HANGAR POLAIRE</button>
    `, { hideClose: true });
    $("btn-sum-base").onclick = () => {
      closeModal();
      E.abandonRun();
      setScreen("base");
    };
  }

  function openForecastModal() {
    const run = E.getRun();
    if (!run || !run.sector) return;
    const prev = getTurnPreview();
    const limit = E.getOverheatLimit();

    const threatsHtml = prev.threatOutcomes.map((o) => `
      <div class="forecast-row">
        <div>
          <strong class="${o.mitigatedPct >= 95 ? "green" : "amber"}">${o.name}</strong>
          <div class="bp-desc" style="font-size:10.5px;">${o.desc}</div>
        </div>
        <span class="brass-tag">${o.mitigatedPct >= 95 ? "ANNULÉ ✓" : o.mitigatedPct > 0 ? `-${o.mitigatedPct}%` : o.shortTag}</span>
      </div>
    `).join("");

    const linksHtml = prev.deckLinks.length
      ? prev.deckLinks.map((l) => {
          const fromN = `${l.from + 1}.${D.DECKS[run.decks[l.from].id].short}`;
          const toN = `${l.to + 1}.${D.DECKS[run.decks[l.to].id].short}`;
          return `<div class="forecast-row"><span>${fromN} → ${toN}</span><strong class="${l.kind === "water" ? "ice" : l.kind === "heat" || l.kind === "overcharge" ? "amber" : "green"}">${l.label}</strong></div>`;
        }).join("")
      : `<div class="bp-desc">Aucun transfert actif entre étages pour l'instant (ajoutez de la Vapeur ou chauffez un pont).</div>`;

    const overheated = run.decks.map((d, i) => ({ i, d, nt: prev.temps[i] })).filter((x) => x.nt >= limit);

    openModal("PRÉVISION EXACTE DU TOUR", `
      <div class="section-bar">1. MENACES ENTRANTES (${Math.min(100, Math.round(prev.sonarPower * 100))}% RÉDUCTION SONAR)</div>
      ${threatsHtml}
      ${prev.hardRockPenaltyActive ? `<div class="bp-desc red"><strong>ROCHE DURE ACTIVE (-35% forage) :</strong> utilisez le Sonar (≥50%), chauffez la Foreuse (≥45°C) ou installez Foreuse Diamant !</div>` : ""}
      <div class="section-bar">2. BILAN COQUE &amp; BLINDAGE (TEMPORAIRE)</div>
      <div class="stats-2col">
        <div class="stat-tile"><small>DÉGÂTS BRUTS</small><strong class="${prev.incomingHullDmg + prev.overheatDmg > 0 ? "red" : "green"}">${prev.incomingHullDmg + prev.overheatDmg}♥</strong></div>
        <div class="stat-tile"><small>BLINDAGE CE TOUR</small><strong class="ice">${prev.armorGain}B (bloque ${prev.blocked})</strong></div>
        <div class="stat-tile"><small>SOIN COQUE</small><strong class="green">+${prev.hullHeal}♥</strong></div>
        <div class="stat-tile"><small>COQUE APRÈS TOUR</small><strong class="${prev.netHullDmg > 0 ? "red" : "green"}">${prev.nextHull}/${run.maxHull}</strong></div>
      </div>
      ${overheated.length ? `<div class="bp-desc red"><strong>SURCHAUFFE PRÉVUE :</strong> ${overheated.map((x) => `Pont ${x.i + 1} (${x.nt}°C)`).join(", ")} → -10♥ et -8% Moral chacun ! Utilisez PURGE ou CRYO.</div>` : ""}
      <div class="section-bar">3. INFLUENCES VERTICALES ENTRE PONTS</div>
      ${linksHtml}
    `);
  }

  function openGuideModal(activeTab = "guide") {
    const deckList = Object.values(D.DECKS);
    const tabsHtml = `
      <div class="modal-tabs">
        <button class="modal-tab ${activeTab === "guide" ? "active" : ""}" data-gtab="guide">GUIDE</button>
        <button class="modal-tab ${activeTab === "decks" ? "active" : ""}" data-gtab="decks">PONTS (${deckList.length})</button>
        <button class="modal-tab ${activeTab === "relics" ? "active" : ""}" data-gtab="relics">RELIQUES (${D.RELICS.length})</button>
      </div>
    `;

    let bodyHtml = "";
    if (activeTab === "guide") {
      bodyHtml = `
        <div class="guide-rule">
          <strong>1. PHYSIQUE VERTICALE ENTRE LES 5 PONTS</strong>
          <span>• <strong>La chaleur monte (▲) :</strong> un pont chaud chauffe le pont au-dessus. Mettez Chaudière ou Foreuse en bas pour réchauffer le rig (et booster le pont juste au-dessus de la Chaudière de +20% !).<br>• <strong>L'eau coule vers le bas (▼) :</strong> 1💧 réduit de -35%, 2💧 inonde et coupe le pont. Placez <strong>Pompes</strong> ou <strong>Sas</strong> en dessous pour la capter.<br>• <strong>Les badges sur les poutres</strong> entre étages montrent en direct chaque transfert actif.</span>
        </div>
        <div class="guide-rule">
          <strong>2. CONTRER CHAQUE MENACE (PAS JUSTE LA FOREUSE !)</strong>
          <span>• <strong>Roche Dure (-35% forage) :</strong> contrée par le <strong>Sonar</strong>, la <strong>Foreuse chaude (≥45°C)</strong> ou <strong>Foreuse Diamant</strong>.<br>• <strong>Chocs Coque (-♥) :</strong> le <strong>Blindage (B)</strong> est <em>temporaire pour le tour</em> et absorbe les coups avant la Coque (Atelier, Cryo sur pont chaud, Pompes, Sas).<br>• <strong>Surchauffe (≥85°C) :</strong> -10♥ et -8% Moral → utilisez <strong>PURGE</strong> ou <strong>Échangeur Cryo</strong> (qui transforme la chaleur en Blindage !).</span>
        </div>
        <div class="guide-rule">
          <strong>3. ÉQUIPAGE, FATIGUE &amp; MORAL</strong>
          <span>• Un spécialiste sur un pont actif gagne <strong>+22% fatigue/tour</strong> (à ≥80%, efficacité -40%). Touchez un spécialiste pour voir ses ponts <strong>★ MÉTIER</strong>.<br>• Faites-le passer 1 tour au <strong>Dortoir</strong> : il perd -50% fatigue ET gagne <strong>REPOSÉ (+25% au tour suivant)</strong>.<br>• Moral ≥75% = <strong>+15% global</strong> ; Moral ≤30% = <strong>-20% global</strong>.</span>
        </div>
        <div class="guide-rule">
          <strong>4. LÉGENDE &amp; RACCOURCIS</strong>
          <span><strong>+m</strong> Forage · <strong>B</strong> Blindage · <strong>♥</strong> Coque · <strong>V</strong> Vapeur (touchez <strong>VAP</strong> pour réinitialiser) · <strong>F</strong> Ferraille · <strong>◆</strong> Carottes · <strong>💧</strong> Eau · <strong>Échap</strong> ferme un panneau.</span>
        </div>
      `;
    } else if (activeTab === "decks") {
      bodyHtml = deckList.map((d) => `
        <div class="bp-card deck" style="cursor:default;">
          <div class="bp-thumb"><img src="${D.assetUrl(d.img)}" alt="${d.short}" /></div>
          <div class="bp-info">
            <div class="bp-top"><strong>${d.name}</strong><span class="brass-tag">${d.archetype.toUpperCase()}</span></div>
            <div class="bp-desc">${d.desc}</div>
            <div class="bp-syn">A: ${d.branchA.name} · B: ${d.branchB.name}</div>
          </div>
        </div>
      `).join("");
    } else {
      bodyHtml = D.RELICS.map((r) => `
        <div class="bp-card" style="cursor:default;">
          ${relicEmblemHtml(r)}
          <div class="bp-info">
            <div class="bp-top"><strong>${r.name}</strong><span class="brass-tag">${r.tag}</span></div>
            <div class="bp-desc">${r.desc}</div>
          </div>
        </div>
      `).join("");
    }

    openModal("MANUEL & ARCHIVES · STRATE ZÉRO", tabsHtml + bodyHtml);
    $("modal-body").querySelectorAll("[data-gtab]").forEach((btn) => {
      btn.onclick = () => {
        SZ.Audio.click(1.05);
        openGuideModal(btn.dataset.gtab);
      };
    });
  }

  function openSystemModal() {
    const info = R.getLoadedAssetInfo();
    let armed = false;
    openModal("SYSTÈME & SAUVEGARDE", `
      <div class="stats-2col">
        <div class="stat-tile"><small>DÉCORS HD</small><strong class="green">${info.loaded}/${info.total}</strong></div>
        <div class="stat-tile"><small>AUDIO</small><strong>${SZ.Audio.isEnabled() ? "ACTIF" : "MUET"}</strong></div>
      </div>
      <textarea class="save-area" id="sv-txt" placeholder="Sauvegarde automatique active. Exportez ou importez un code ici..."></textarea>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <button class="plate-btn steel sm" id="sv-exp">EXPORTER</button>
        <button class="plate-btn sm" id="sv-imp">IMPORTER</button>
      </div>
      <div id="sv-msg" class="bp-syn"></div>
      ${screen !== "base" ? `<button class="plate-btn steel sm" id="sv-to-base">RETOUR AU HANGAR POLAIRE</button>` : ""}
      <button class="plate-btn red sm" id="sv-reset">EFFACER TOUTE PROGRESSION</button>
    `);

    $("sv-exp").onclick = () => {
      const code = E.exportSave();
      $("sv-txt").value = code; $("sv-txt").select();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).catch(() => {});
      $("sv-msg").textContent = "Code copié dans le presse-papiers.";
    };
    $("sv-imp").onclick = () => {
      const ok = E.importSave($("sv-txt").value);
      $("sv-msg").className = ok ? "bp-syn" : "bp-desc red";
      $("sv-msg").textContent = ok ? "Sauvegarde chargée !" : "Code invalide.";
      if (ok) { closeModal(); setScreen("base"); }
    };
    const tb = $("sv-to-base");
    if (tb) tb.onclick = () => { closeModal(); setScreen("base"); };
    $("sv-reset").onclick = () => {
      if (!armed) { armed = true; $("sv-reset").textContent = "CONFIRMER EFFACEMENT TOTAL ?"; return; }
      E.hardResetAll(); closeModal(); setScreen("base");
    };
  }

  // ========================================================================
  // ANIMATION LOOP & INIT
  // ========================================================================
  function frame(ts) {
    if (!lastFrame) lastFrame = ts;
    const dt = Math.min(0.1, (ts - lastFrame) / 1000);
    lastFrame = ts;

    const preview = screen === "drill" ? getTurnPreview() : null;
    R.drawFrame($("world-canvas"), screen, {
      previewChassisId: currentPreviewChassis().id,
      selectedBpId,
      selectedMapNodeId,
      selectedDeckIdx,
      selectedCrewUid,
      preview
    }, dt);

    requestAnimationFrame(frame);
  }

  function init() {
    syncViewportHeight();
    window.addEventListener("resize", syncViewportHeight);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", syncViewportHeight);

    E.init();
    const m = E.getMeta();
    const selIdx = D.CHASSIS.findIndex((c) => c.id === m.selectedChassis);
    previewChassisIdx = selIdx >= 0 ? selIdx : 0;

    // Hangar controls
    $("btn-start-run").onclick = () => triggerLaunchOrUnlock();
    $("btn-hangar-pressure").onclick = () => cyclePressure();
    $("btn-hangar-bench").onclick = () => { SZ.Audio.click(1.05); openBlueprintScreen(); };
    $("btn-base-sound").onclick = () => { SZ.Audio.toggle(); renderHangarHUD(); };
    $("btn-base-help").onclick = () => { SZ.Audio.click(1.05); openGuideModal("guide"); };
    $("btn-base-sys").onclick = () => openSystemModal();
    $("btn-resume-run").onclick = () => {
      const run = E.getRun();
      if (!run) return;
      setScreen(run.status === "drill" ? "drill" : "map");
    };
    $("btn-abandon-run").onclick = () => { E.abandonRun(); renderHangarHUD(); };

    // Blueprint controls
    $("btn-bp-back").onclick = () => { SZ.Audio.click(0.95); setScreen("base"); };
    $("btn-bp-buy").onclick = () => buySelectedBlueprint();

    // Map controls
    $("btn-map-rig").onclick = () => openRigQuickModal();
    $("btn-map-relics").onclick = () => openRelicsModal();
    $("btn-map-help").onclick = () => { SZ.Audio.click(1.05); openGuideModal("guide"); };
    $("btn-map-sys").onclick = () => openSystemModal();
    $("btn-map-enter").onclick = () => {
      if (selectedMapNodeId) E.enterMapNode(selectedMapNodeId);
    };

    // Drill HUD controls
    $("btn-relics").onclick = () => openRelicsModal();
    $("btn-crew-info").onclick = () => openCrewModal();
    $("btn-sound").onclick = () => { SZ.Audio.toggle(); renderDrillHUD(); };
    $("btn-help").onclick = () => { SZ.Audio.click(1.05); openGuideModal("guide"); };
    $("threat-strip").onclick = () => { SZ.Audio.click(1.05); openForecastModal(); };
    $("pill-steam").onclick = () => {
      if (E.clearAllSteam()) showToast("Répartition de Vapeur réinitialisée.", "");
    };
    $("btn-sys").onclick = () => openSystemModal();
    $("ds-close").onclick = () => closeDeckSheet();
    $("modal-close").onclick = () => closeModal();

    $("btn-vent-all").onclick = () => {
      const run = E.getRun();
      if (!run) return;
      let target = selectedDeckIdx;
      if (target === null || run.decks[target].temp < 45) {
        let best = -1, maxT = 44;
        run.decks.forEach((d, idx) => { if (d.temp > maxT) { maxT = d.temp; best = idx; } });
        target = best;
      }
      if (target >= 0) E.ventDeck(target);
    };

    $("btn-drill").onclick = () => {
      selectedCrewUid = null;
      closeDeckSheet();
      E.executeTurn();
    };

    $("btn-view-map").onclick = () => {
      const run = E.getRun();
      if (run) openRigQuickModal();
    };

    $("world-canvas").addEventListener("click", handleCanvasTap);

    // Keyboard ergonomics for desktop players
    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT")) return;
      if (e.key === "Escape") {
        if (!$("modal-backdrop").classList.contains("hidden") && !$("modal-close").classList.contains("hidden")) {
          closeModal();
        } else if (selectedDeckIdx !== null) {
          closeDeckSheet();
        } else if (selectedCrewUid) {
          selectedCrewUid = null;
          renderDrillHUD();
        } else if (screen === "blueprint") {
          setScreen("base");
        }
      } else if (screen === "base" && $("modal-backdrop").classList.contains("hidden")) {
        if (e.key === "ArrowLeft") stepChassis(-1);
        else if (e.key === "ArrowRight") stepChassis(+1);
      }
    });

    E.onEvent((ev, data) => {
      invalidatePreview();
      if (ev === "metaChanged") {
        if (screen === "base") renderHangarHUD();
        else if (screen === "blueprint") renderBlueprintHUD();
      } else if (ev === "runStarted" || ev === "showMap") {
        setScreen("map");
      } else if (ev === "enterDrill") {
        setScreen("drill");
        const rNow = E.getRun();
        if (rNow && rNow.sector && rNow.sector.isBoss && rNow.sector.turn === 1) {
          openBossIntroModal();
        }
      } else if (ev === "stateChanged") {
        if (screen === "drill") renderDrillHUD();
        else if (screen === "map") renderMapHUD();
      } else if (ev === "toast") {
        showToast(data.text, data.cls);
      } else if (ev === "fx") {
        R.triggerFX(data);
      } else if (ev === "openDraft") {
        setScreen("map");
        openDraftModal(data);
      } else if (ev === "pickDeckSlot") {
        openDeckSlotPickerModal(data);
      } else if (ev === "openWorkshop") {
        openWorkshopModal(data);
      } else if (ev === "openEvent") {
        openEventModal(data);
      } else if (ev === "runEnded") {
        openRunSummaryModal(data.victory);
      }
    });

    setScreen("base");
    requestAnimationFrame(frame);
  }

  document.addEventListener("DOMContentLoaded", init);
  return { setScreen };
})();
