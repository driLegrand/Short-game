/* ==========================================================================
   STRATE ZÉRO v7 — Vertical Drill Deckbuilder UI & Tactile Card Hand
   1-Tap Card Play · Keepsake & Opening Briefing · Workshop Pruning
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.UI = (function () {
  const D = SZ.Data;
  const E = SZ.Engine;
  const R = SZ.Render;

  let screen = "base"; // "base" | "blueprint" | "map" | "drill"
  let previewChassisIdx = 0;
  let selectedBpId = "meta_purge";
  let selectedMapNodeId = null;
  let selectedDeckIdx = null;
  let selectedCrewUid = null;
  let launching = false;
  let lastFrame = 0;

  const $ = (id) => document.getElementById(id);

  function relicEmblemHtml(relic) {
    const st = (relic && D.RELIC_TAG_STYLE[relic.tag]) || { icon: "◈", cls: "" };
    return `<div class="bp-thumb emblem ${st.cls}">${st.icon}</div>`;
  }

  function relayBgPos(card) {
    const idx = (card && typeof card.iconIdx === "number") ? card.iconIdx : 0;
    const col = idx % 5;
    const row = Math.floor(idx / 5);
    return `${col * 25}% ${(row * 100 / 3).toFixed(4)}%`;
  }

  function cardThumbHtml(card) {
    if (!card) return "";
    return `<div class="bp-thumb relay-thumb type-${card.type}"><div class="relay-thumb-sprite" style="background-position:${relayBgPos(card)};"></div></div>`;
  }

  // ========================================================================
  // VIEWPORT HEIGHT LOCK
  // ========================================================================
  function syncViewportHeight() {
    const app = $("app");
    if (!app) return;
    const vv = window.visualViewport;
    const h = vv ? Math.min(window.innerHeight || vv.height, vv.height) : window.innerHeight;
    if (h && h > 200) app.style.height = Math.round(h) + "px";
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
    }, 3000);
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
  // SCREEN 1: HANGAR POLAIRE & KEEPSAKE
  // ========================================================================
  function currentPreviewChassis() {
    return D.CHASSIS[previewChassisIdx] || D.CHASSIS[0];
  }

  function stepChassis(delta) {
    previewChassisIdx = (previewChassisIdx + delta + D.CHASSIS.length) % D.CHASSIS.length;
    const ch = currentPreviewChassis();
    const m = E.getMeta();
    R.triggerFX({ type: "hangarSwitch", dir: delta });
    if (m.unlockedChassis[ch.id]) E.selectChassis(ch.id);
    else SZ.Audio.click(0.95);
    renderHangarHUD();
  }

  function cyclePressure() {
    const m = E.getMeta();
    if (m.maxAscension <= 1) {
      showToast("Vainquez la Strate IV pour débloquer les Pactes P2–P5.", "");
      SZ.Audio.click(0.85);
      return;
    }
    const next = (m.selectedAscension % m.maxAscension) + 1;
    E.selectAscension(next);
    const aDef = D.ASCENSIONS[next - 1];
    showToast(`Pacte ${aDef.name} : ${aDef.desc}`, "green");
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

    const canResume = activeRun && activeRun.status !== "victory" && activeRun.status !== "defeat";
    $("base-resume-box").classList.toggle("hidden", !canResume);
    if (canResume) {
      const rCh = D.CHASSIS.find((c) => c.id === activeRun.chassisId) || D.CHASSIS[0];
      $("resume-title").textContent = `${rCh.name} · P${activeRun.ascension}`;
      $("resume-sub").textContent = `Strate ${activeRun.stratum} · ${Math.round(activeRun.totalDepth)} m · Coque ${activeRun.hull}/${activeRun.maxHull}`;
    }

    const ksUnlocked = E.getMetaLv("meta_keepsake") > 0;
    const ksRow = $("hangar-keepsake-row");
    ksRow.classList.toggle("hidden", !ksUnlocked);
    if (ksUnlocked) {
      const rel = m.selectedKeepsake ? D.RELICS.find((x) => x.id === m.selectedKeepsake) : null;
      $("val-hangar-ks").textContent = rel ? `${rel.name} (${rel.tag})` : "AUCUN";
    }

    $("plaque-name").textContent = ch.name;
    $("plaque-tag").textContent = unlocked ? ch.tag : `VERROUILLÉ · ${ch.unlockCost} ◆`;
    $("plaque-desc").textContent = ch.desc;
    $("plaque-specs").innerHTML = `
      <span class="spec-stamp">COQUE ${ch.maxHull + E.getMetaLv("meta_hull") * 4}</span>
      <span class="spec-stamp amber">VAPEUR ${ch.baseSteam}</span>
      <span class="spec-stamp">PUPITRE ${ch.handSize}</span>
      <span class="spec-stamp">ARCHIVE ×${ch.draftChoices}</span>
    `;

    $("val-hangar-p").textContent = `P${m.selectedAscension}/${m.maxAscension}`;
    const canBuyAny = D.META_UPGRADES.some((u) => {
      const lv = E.getMetaLv(u.id);
      return lv < u.maxLv && m.cores >= u.baseCost + lv * u.stepCost;
    });
    $("bench-dot").classList.toggle("hidden", !canBuyAny);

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

  function openKeepsakeModal() {
    const m = E.getMeta();
    const disc = m.discoveredRelics.map((id) => D.RELICS.find((r) => r.id === id)).filter(Boolean);
    const cardsHtml = disc.map((r) => {
      const active = m.selectedKeepsake === r.id;
      return `
        <button class="bp-card ${active ? "upgrade" : ""}" data-ks="${r.id}">
          ${relicEmblemHtml(r)}
          <div class="bp-info">
            <div class="bp-top"><strong>${r.name}</strong><span class="brass-tag">${active ? "ÉQUIPÉ ✓" : r.tag}</span></div>
            <div class="bp-desc">${r.desc}</div>
          </div>
        </button>
      `;
    }).join("");
    openModal("COFFRE DE SURFACE · SOUVENIR", `
      <div class="bp-desc">Choisissez 1 Relique déjà découverte pour la prendre dès le départ de votre prochaine descente :</div>
      <button class="bp-card ${!m.selectedKeepsake ? "upgrade" : ""}" data-ks="__none">
        <div class="bp-thumb emblem">✕</div>
        <div class="bp-info">
          <div class="bp-top"><strong>Aucun Souvenir</strong></div>
          <div class="bp-desc">Démarrer uniquement avec la relique du Châssis.</div>
        </div>
      </button>
      ${cardsHtml}
    `);
    $("modal-body").querySelectorAll("[data-ks]").forEach((btn) => {
      btn.onclick = () => {
        const val = btn.dataset.ks === "__none" ? null : btn.dataset.ks;
        E.selectKeepsake(val);
        closeModal();
        renderHangarHUD();
      };
    });
  }

  function triggerLaunchOrUnlock() {
    if (launching) return;
    const m = E.getMeta();
    const ch = currentPreviewChassis();
    if (!m.unlockedChassis[ch.id]) {
      if (E.unlockChassis(ch.id)) {
        showToast(`${ch.name} débloqué !`, "green");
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
    }, 420);
  }

  // ========================================================================
  // SCREEN 1B: BLUEPRINT WORKBENCH (Hades Unlocks)
  // ========================================================================
  function openBlueprintScreen() {
    const m = E.getMeta();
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

    $("bp-asc-row").innerHTML = D.ASCENSIONS.map((a) => {
      const open = a.lv <= m.maxAscension;
      const act = m.selectedAscension === a.lv;
      return `<button class="bp-asc-btn ${act ? "active" : ""}" data-bp-asc="${a.lv}" ${open ? "" : "disabled"} title="${a.desc}">${a.name}${open ? "" : " 🔒"}</button>`;
    }).join("");
    $("bp-asc-row").querySelectorAll("[data-bp-asc]").forEach((btn) => {
      btn.onclick = () => {
        const lv = parseInt(btn.dataset.bpAsc, 10);
        E.selectAscension(lv);
        showToast(`Pacte ${lv} : ${D.ASCENSIONS[lv - 1].desc}`, "green");
        renderBlueprintHUD();
      };
    });

    const u = D.META_UPGRADES.find((x) => x.id === selectedBpId) || D.META_UPGRADES[0];
    const lv = E.getMetaLv(u.id);
    const maxed = lv >= u.maxLv;
    const cost = u.baseCost + lv * u.stepCost;
    const canBuy = !maxed && m.cores >= cost;

    $("bpi-name").textContent = u.name.toUpperCase();
    $("bpi-lv").textContent = maxed ? "DÉBLOQUÉ ✓" : `NIV ${lv} / ${u.maxLv}`;
    $("bpi-desc").textContent = u.desc;

    let pips = "";
    for (let i = 0; i < u.maxLv; i++) {
      pips += `<span class="bpi-pip ${i < lv ? (maxed ? "maxed" : "lit") : ""}"></span>`;
    }
    $("bpi-pips").innerHTML = pips;

    const buyBtn = $("btn-bp-buy");
    buyBtn.disabled = !canBuy;
    buyBtn.className = "plate-btn " + (maxed ? "steel" : canBuy ? "green" : "");
    buyBtn.textContent = maxed ? "ACQUIS ✓" : `DÉBLOQUER (${cost} ◆)`;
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
    drill:    { title: "GALERIE DE FORAGE", sub: "+22 Ferraille, +4 Carottes & Draft." },
    rich:     { title: "FILON MINÉRAL RICHE", sub: "Roche plus dense · +38 Ferraille, +7 Carottes & Draft." },
    hazard:   { title: "FAILLE SISMIQUE", sub: "Risque accru · Relique garantie en fin de secteur !" },
    workshop: { title: "ATELIER SOUTERRAIN", sub: "Réorganisez les 5 ponts, améliorez Niv.2, soignez ou épurez le chargeur." },
    camp:     { title: "CAMP D'EXPÉDITION", sub: "Rencontre souterraine avec choix tactique." },
    boss:     { title: "BARRIÈRE DE STRATE", sub: "Boss géologique multi-verrous · Relique + passage strate suivante." }
  };

  function renderMapHUD() {
    const run = E.getRun();
    if (!run) return setScreen("base");
    const st = E.getStratum();

    $("map-stratum").textContent = st.short;
    $("map-depth").textContent = `${Math.round(run.totalDepth)} m`;
    $("map-asc").textContent = `P${run.ascension}`;
    $("map-deck-count").textContent = run.deck.length;
    $("map-relic-count").textContent = run.relics.length;

    $("map-stats-bar").innerHTML = `
      <div class="stat-gauge"><span class="sg-lbl">COQUE</span><strong class="sg-val ${run.hull < run.maxHull * 0.4 ? "red" : "green"}">${run.hull}/${run.maxHull}</strong></div>
      <div class="stat-gauge"><span class="sg-lbl">FER</span><strong class="sg-val">${run.scrap}</strong></div>
      <div class="stat-gauge"><span class="sg-lbl">◆</span><strong class="sg-val amber">${run.coresEarned}</strong></div>
      <div class="stat-gauge"><span class="sg-lbl">ÉQ</span><strong class="sg-val">${run.crew.length}/5</strong></div>
    `;

    const selNode = selectedMapNodeId ? E.findMapNode(selectedMapNodeId) : null;
    const isAvail = selNode && run.map.availableIds.includes(selNode.id);
    const enterBtn = $("btn-map-enter");

    if (selNode) {
      const ni = NODE_INFO[selNode.type] || NODE_INFO.drill;
      $("mtp-title").textContent = selNode.type === "boss" ? `BOSS · ${st.boss.name}` : ni.title;
      if (selNode.type === "boss") {
        $("mtp-sub").textContent = `${st.boss.desc} (${selNode.estDepth || st.boss.depth} m)`;
      } else if (selNode.estDepth) {
        const sTxt = selNode.scoutThreatName ? ` · T1 : ${selNode.scoutThreatName}` : "";
        const pTxt = selNode.pocketName ? ` · 50% : ${selNode.pocketName}` : "";
        $("mtp-sub").textContent = `~${selNode.estDepth} m${sTxt}${pTxt}`;
      } else {
        $("mtp-sub").textContent = ni.sub;
      }
      enterBtn.classList.toggle("hidden", !isAvail);
      enterBtn.textContent = selNode.type === "workshop" ? "ENTRER" : selNode.type === "camp" ? "EXPLORER" : "DESCENDRE";
    } else {
      $("mtp-title").textContent = st.name;
      $("mtp-sub").textContent = st.ruleHint || "Touchez une cavité ambre pour inspecter ou descendre.";
      enterBtn.classList.add("hidden");
    }

    if (run.pendingOpening && $("modal-backdrop").classList.contains("hidden")) openOpeningModal(run.pendingOpening);
    else if (run.pendingDraft && $("modal-backdrop").classList.contains("hidden")) openDraftModal(run.pendingDraft);
    else if (run.pendingShop && $("modal-backdrop").classList.contains("hidden")) openWorkshopModal(run.pendingShop);
    else if (run.pendingEvent && $("modal-backdrop").classList.contains("hidden")) openEventModal(run.pendingEvent);
  }

  function openOpeningModal(opening) {
    const cardsHtml = opening.choices.map((c, idx) => `
      <button class="bp-card upgrade" data-open="${idx}">
        <div class="bp-thumb emblem tag-drill">★</div>
        <div class="bp-info">
          <div class="bp-top"><strong>${c.title}</strong><span class="brass-tag">${c.tag}</span></div>
          <div class="bp-desc">${c.desc}</div>
        </div>
      </button>
    `).join("");

    openModal(opening.title, `
      ${sceneBannerHtml("ev_camp", "PRÉPARATION D'EXPÉDITION", "CHOISISSEZ VOTRE AVANTAGE INITIAL")}
      <div class="bp-desc">Chaque descente propose 3 coups de pouce différents pour orienter votre stratégie :</div>
      ${cardsHtml}
    `, { hideClose: true });

    $("modal-body").querySelectorAll("[data-open]").forEach((btn) => {
      btn.onclick = () => {
        closeModal();
        E.applyOpeningBlessing(parseInt(btn.dataset.open, 10));
      };
    });
  }

  // ========================================================================
  // SCREEN 3: DRILLING DECKBUILDER HUD
  // ========================================================================
  function renderDrillHUD() {
    const run = E.getRun();
    if (!run || !run.sector) return;
    const sec = run.sector;
    const st = E.getStratum();
    const prev = E.getNextTurnPreview();

    $("hud-stratum").textContent = st.short;
    $("hud-depth").textContent = `${sec.drilled} / ${sec.targetDepth} m`;
    $("hud-turn").textContent = `T${sec.turn}`;
    $("hud-deck-count").textContent = run.deck.length;
    $("hud-relic-count").textContent = run.relics.length;
    $("hud-crew-count").textContent = run.crew.length;
    $("btn-sound").classList.toggle("on", SZ.Audio.isEnabled());

    const pctNow = Math.min(100, Math.round((sec.drilled / Math.max(1, sec.targetDepth)) * 100));
    $("depth-bar-fill").style.width = pctNow + "%";

    const milestones = sec.milestones || [];
    for (let i = 0; i < 2; i++) {
      const mEl = $("depth-ms-" + i);
      const ms = milestones[i];
      if (!mEl) continue;
      if (!ms) { mEl.classList.add("hidden"); continue; }
      mEl.classList.remove("hidden");
      const pctMs = Math.min(96, Math.max(4, Math.round((ms.depth / Math.max(1, sec.targetDepth)) * 100)));
      mEl.style.left = pctMs + "%";
      mEl.className = "depth-ms-mark" + (ms.kind === "boss_lock" ? " boss" : "") + (ms.triggered ? " done" : "");
      mEl.title = `${ms.name} (${ms.depth} m) : ${ms.desc}`;
    }

    const hEl = $("val-hull");
    hEl.textContent = `${run.hull}/${run.maxHull}`;
    hEl.className = "sg-val " + (run.hull < run.maxHull * 0.35 ? "red" : run.hull < run.maxHull * 0.65 ? "amber" : "green");
    const totalArm = prev ? prev.totalShield : sec.shield;
    const armEl = $("val-armor");
    armEl.classList.toggle("hidden", totalArm <= 0);
    armEl.textContent = `+${totalArm}🛡`;

    const mEl = $("val-mult");
    mEl.textContent = `×${sec.drillMult}`;
    mEl.className = "sg-val " + (sec.drillMult >= 3 ? "green" : sec.drillMult >= 2 ? "amber" : "");
    $("val-scrap").textContent = run.scrap;
    $("val-cores").textContent = run.coresEarned;

    $("threat-sector").textContent = sec.name;
    const nextMs = milestones.find((m) => !m.triggered);
    $("threat-preview").textContent = nextMs
      ? `${nextMs.name} : ${Math.max(0, nextMs.depth - sec.drilled)} m`
      : `Percée : ${Math.max(0, sec.targetDepth - sec.drilled)} m`;

    const th = sec.intent;
    $("threat-led").className = "led " + (prev && prev.netDmg > 0 ? "red" : "green");

    if (sec.isBoss) {
      const pat = st.boss.pattern;
      const stepsHtml = pat.map((p, idx) => {
        const isCur = idx === sec.cycleIdx;
        const dmgVal = isCur && prev ? prev.incomingDmg : p.dmg;
        const stIco = p.stateApply === "frozen" ? "❄️" : p.stateApply === "flooded" ? "💧" : p.stateApply === "hot" ? "🔥" : p.hardRock ? "🪨" : "";
        return `<span class="bc-step ${isCur ? "active" : ""}">${isCur ? "▶ " : ""}${p.name} (${dmgVal}♥${stIco ? " " + stIco : ""})</span>`;
      }).join("");
      const stagChip = sec.bossStagger ? `<span class="t-chip mitigated">BRÈCHE ÷2 ✓</span>` : "";
      $("threat-chips").innerHTML = `<div class="boss-cycle-row">${stagChip}${stepsHtml}</div>`;
    } else if (th) {
      const cls = th.kind === "ice" || th.kind === "water" ? "ice" : th.kind === "heat" ? "heat" : th.kind === "hard" ? "hard" : "";
      const pTxt = prev && prev.pressureExtra > 0 ? ` (+${prev.pressureExtra} pression !)` : "";
      const netTxt = prev ? (prev.netDmg > 0 ? ` · -${prev.netDmg}♥ si fini` : " · PARÉ ✓") : "";
      const hardChip = (th.hardRock && prev)
        ? `<span class="t-chip ${prev.hardRockActive ? "hard" : "mitigated"}">${prev.hardRockActive ? "🪨 ROCHE DURE ÷2" : "🪨 CONTRÉE ✓"}</span>`
        : "";
      $("threat-chips").innerHTML = `<span class="t-chip ${cls}">${th.name} : ${th.desc}${pTxt}${netTxt}</span>${hardChip}`;
    }

    // Toolbar & Card Hand
    $("orb-steam").textContent = `⚡ ${sec.steam}/${sec.maxSteam}`;
    $("val-draw").textContent = sec.drawPile.length;
    $("val-disc").textContent = sec.discardPile.length;

    const purgeUnlocked = E.getMetaLv("meta_purge") > 0;
    const hasHot = run.decks.some((d) => d.state === "hot");
    const pBtn = $("btn-purge");
    pBtn.classList.toggle("hidden", !purgeUnlocked);
    pBtn.disabled = sec.purgedThisTurn || !hasHot;

    const mvEl = $("pill-moves");
    mvEl.textContent = `♦ ${sec.crewMovesLeft} MVT`;
    mvEl.className = "move-pill " + (sec.crewMovesLeft <= 0 ? "empty" : "");

    const endBtn = $("btn-end-turn");
    if (prev && prev.netDmg > 0) {
      endBtn.textContent = `FIN (-${prev.netDmg}♥) ▶`;
      endBtn.className = "plate-btn red sm end-turn-btn";
    } else {
      endBtn.textContent = "FIN DU TOUR ▶";
      endBtn.className = "plate-btn green sm end-turn-btn";
    }

    const holdUnlocked = E.getMetaLv("meta_hold") > 0;
    const handEl = $("card-hand");
    handEl.classList.toggle("crowded", sec.hand.length >= 5);
    handEl.innerHTML = sec.hand.map((cUid, slotIdx) => {
      const cObj = run.deck.find((x) => x.uid === cUid);
      const def = cObj ? D.CARDS[cObj.cardId] : null;
      if (!def) return "";
      const canPlay = sec.steam >= def.cost;
      const retained = sec.retainedUid === cUid;
      const tgtTxt = (def.targetable && selectedDeckIdx !== null) ? ` [P${selectedDeckIdx + 1}]` : "";
      return `
        <button class="t-card type-${def.type} ${canPlay ? "" : "unplayable"} ${retained ? "retained" : ""}" style="--slot-i:${slotIdx};" data-play-card="${cUid}" ${canPlay ? "" : "disabled"} title="${def.desc}">
          <div class="tc-top">
            <span class="relay-led"></span>
            <span class="tc-cost">⚡${def.cost}</span>
            ${def.exhaust ? `<span class="tc-exh" title="Usage unique pour ce secteur">ÉP.</span>` : ""}
            ${holdUnlocked ? `<span class="tc-pin ${retained ? "on" : ""}" data-pin-card="${cUid}" title="Verrouiller pour le cycle suivant">🔒</span>` : ""}
          </div>
          <div class="relay-art">
            <div class="relay-sprite" style="background-position:${relayBgPos(def)};"></div>
          </div>
          <div class="tc-foot">
            <div class="tc-name">${def.name}${tgtTxt}</div>
            <div class="tc-eff">${def.short}</div>
          </div>
        </button>
      `;
    }).join("") || `<div class="bp-desc" style="align-self:center;padding:4px 8px;">Pupitre vide — cliquez sur FIN DU TOUR ▶</div>`;

    $("card-hand").querySelectorAll("[data-pin-card]").forEach((pinEl) => {
      pinEl.onclick = (ev) => {
        ev.stopPropagation();
        E.toggleRetainCard(pinEl.dataset.pinCard);
      };
    });
    $("card-hand").querySelectorAll("[data-play-card]").forEach((btn) => {
      btn.onclick = () => {
        const cUid = btn.dataset.playCard;
        const cObj = run.deck.find((x) => x.uid === cUid);
        const def = cObj ? D.CARDS[cObj.cardId] : null;
        const tIdx = selectedDeckIdx;
        if (def && def.targetable) selectedDeckIdx = null;
        E.playCard(cUid, tIdx);
      };
    });

    if (!$("deck-sheet").classList.contains("hidden") && selectedDeckIdx !== null) {
      renderDeckSheet(selectedDeckIdx);
    }
  }

  function openDeckSheet(idx) {
    selectedDeckIdx = idx;
    renderDeckSheet(idx);
    $("deck-sheet").classList.remove("hidden");
  }

  function closeDeckSheet() {
    $("deck-sheet").classList.add("hidden");
  }

  function renderDeckSheet(idx) {
    const run = E.getRun();
    if (!run || !run.decks[idx]) return closeDeckSheet();
    const dk = run.decks[idx];
    const def = D.DECKS[dk.id];
    const stateLabel = dk.state === "hot" ? "🔥 CHAUD (×2 · monte ▲)"
      : dk.state === "flooded" ? "💧 INONDÉ (bloqué · descend ▼)"
      : dk.state === "frozen" ? "❄️ GELÉ (bloqué)"
      : "OPÉRATIONNEL";

    $("ds-dot").className = "led " + (dk.state === "hot" ? "amber" : dk.state === "normal" ? "green" : "ice");
    $("ds-name").textContent = `PONT ${idx + 1} · ${def.name.toUpperCase()}`;
    $("ds-lv").textContent = dk.lv >= 2 ? "NIV 2" : "NIV 1";

    $("ds-body").innerHTML = `
      <div class="bp-desc" style="color:var(--cream);">${dk.lv >= 2 ? def.lv2Desc : def.desc}</div>
      <div class="plaque-specs">
        <span class="spec-stamp">ÉTAT : ${stateLabel}</span>
        <span class="spec-stamp">MÉTIER : ${D.ROLES[def.preferredRole].name.toUpperCase()}</span>
      </div>
      <div class="bp-syn">Astuce : laissez ce pont sélectionné (cadre doré) pour le cibler directement avec un relais 🔥/Soudure.</div>
    `;
  }

  // ========================================================================
  // CANVAS TAP ROUTER (Hangar · Blueprint · Map · Drill)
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
      else if (hit.kind === "hangarCrew") {
        SZ.Audio.click(1.12);
        R.triggerFX({ type: "hangarCrewTap", idx: hit.idx, cx: hit.cx, cy: hit.cy, role: hit.role });
        const rDef = D.ROLES[hit.role];
        if (rDef) showToast(`${rDef.name} : ${rDef.bonus}`, "");
      }
      return;
    }

    if (screen === "blueprint") {
      if (!hit || hit.kind !== "bpNode") return;
      if (selectedBpId === hit.upgradeId) buySelectedBlueprint();
      else {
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
        selectedDeckIdx = null;
        closeDeckSheet();
        renderDrillHUD();
        return;
      }
      if (hit.kind === "threatBadge") { SZ.Audio.click(1.05); openForecastModal(); return; }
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
        } else if (selectedDeckIdx === hit.deckIdx) {
          SZ.Audio.click(1.05);
          openDeckSheet(hit.deckIdx);
        } else {
          selectedDeckIdx = hit.deckIdx;
          closeDeckSheet();
          SZ.Audio.click(1.0);
          renderDrillHUD();
        }
      }
    }
  }

  // ========================================================================
  // MODALS: DRAFT, WORKSHOP, EVENTS, DECK VIEWER, FORECAST, GUIDE, ENDINGS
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
        <strong class="amber">TOUR ${idx + 1} · ${p.name}</strong>
        <span style="font-size:10px;color:#c7d0d6;text-align:right;">${p.desc}</span>
      </div>
    `).join("");

    openModal(`BARRIÈRE DE STRATE · ${st.short}`, `
      ${sceneBannerHtml(b.img || ("boss_" + run.stratum), `2 VERROUS À BRISER · ${run.sector.targetDepth} m`, b.name, true)}
      <div class="story-panel">${b.desc}</div>
      <div class="section-bar">CYCLE PRÉVISIBLE DE 3 TOURS</div>
      ${patHtml}
      <button class="plate-btn red" id="btn-boss-engage">ENGAGER LE FORAGE</button>
    `, { hideClose: true });
    $("btn-boss-engage").onclick = () => { SZ.Audio.drill(); closeModal(); };
  }

  function draftThumbHtml(c) {
    if (c.kind === "deck") {
      const def = D.DECKS[c.deckId];
      return `<div class="bp-thumb"><img src="${D.assetUrl(def.img)}" alt="${def.short}" /></div>`;
    }
    if (c.kind === "card") {
      const card = D.CARDS[c.cardId];
      return cardThumbHtml(card);
    }
    const rel = D.RELICS.find((x) => x.id === c.relicId);
    return relicEmblemHtml(rel);
  }

  function openDraftModal(draft) {
    const run = E.getRun();
    const canReroll = E.getMetaLv("meta_archive") > 0 && (run.rerollsLeft > 0 || run.scrap >= 12);
    const rrLabel = E.getMetaLv("meta_archive") <= 0
      ? "RELANCE 🔒 (ARCHIVES)"
      : run.rerollsLeft > 0 ? `RELANCER (${run.rerollsLeft} GRATUIT)` : "RELANCER (12 FER)";

    const cardsHtml = draft.choices.map((c, idx) => `
      <button class="bp-card ${c.kind === "deck" ? "deck" : c.kind === "card" ? "upgrade" : ""}" data-draft="${idx}">
        ${draftThumbHtml(c)}
        <div class="bp-info">
          <div class="bp-top"><strong>${c.title}</strong><span class="brass-tag">${c.tag}</span></div>
          <div class="bp-desc">${c.desc}</div>
        </div>
      </button>
    `).join("");

    const banner = draft.isBoss
      ? sceneBannerHtml("boss_" + run.stratum, "BARRIÈRE PERCÉE", draft.title)
      : draft.nodeType === "rich"
        ? sceneBannerHtml("ev_vein", "FILON EXTRAIT", draft.title)
        : draft.isOpening ? "" : sceneBannerHtml("ev_camp", "GALERIE PERCÉE", draft.title);

    openModal(draft.title, `
      ${banner}
      ${draft.rewardNote ? `<div class="story-panel" style="padding:6px 10px;font-family:var(--mono);font-size:11px;color:var(--green);">${draft.rewardNote}</div>` : ""}
      <div class="bp-desc">Choisissez 1 amélioration pour votre foreuse ou votre chargeur :</div>
      ${cardsHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px;">
        <button class="plate-btn steel sm" id="btn-draft-reroll" ${canReroll ? "" : "disabled"}>${rrLabel}</button>
        <button class="plate-btn steel sm" id="btn-draft-skip">PASSER (+10 FER)</button>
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
        <button class="rig-order-row" style="width:100%;cursor:pointer;text-align:left;" data-slot="${idx}">
          <img class="rig-order-thumb" src="${D.assetUrl(def.img)}" alt="${def.short}" />
          <div class="rig-order-info">
            <strong>Étage ${idx + 1} · ${def.name} ${dk.lv >= 2 ? "(Niv.2)" : ""}</strong>
            <span>Remplacer par ${newDef.name}</span>
          </div>
          <span class="brass-tag">POSER</span>
        </button>
      `;
    }).join("");

    openModal(`INSTALLER : ${newDef.name.toUpperCase()}`, `
      <div class="bp-desc">Étage 1 = Sommet · Étage 5 = Base près du foret :</div>
      ${rowsHtml}
      <button class="plate-btn steel sm" id="btn-slot-cancel">◀ RETOUR</button>
    `, { hideClose: true });

    $("modal-body").querySelectorAll("[data-slot]").forEach((btn) => {
      btn.onclick = () => {
        closeModal();
        E.applyDraftChoice(payload.choiceIdx, parseInt(btn.dataset.slot, 10));
      };
    });
    $("btn-slot-cancel").onclick = () => openDraftModal(E.getRun().pendingDraft);
  }

  function openDeckViewerModal() {
    const run = E.getRun();
    if (!run) return;
    const sec = run.sector;
    let body = "";
    if (sec) {
      const renderList = (uids, emptyTxt) => {
        if (!uids.length) return `<div class="bp-desc muted">${emptyTxt}</div>`;
        return uids.map((cUid) => {
          const obj = run.deck.find((x) => x.uid === cUid);
          const def = obj ? D.CARDS[obj.cardId] : null;
          if (!def) return "";
          return `<div class="forecast-row"><strong>⚡${def.cost} · ${def.name}</strong><span class="amber">${def.short}</span></div>`;
        }).join("");
      };
      body = `
        <div class="section-bar">CHARGEUR EN ATTENTE (${sec.drawPile.length})</div>
        ${renderList(sec.drawPile, "Chargeur vide")}
        <div class="section-bar">BAC DE RETOUR (${sec.discardPile.length})</div>
        ${renderList(sec.discardPile, "Bac de retour vide")}
        ${sec.exhaustPile.length ? `<div class="section-bar">GRILLÉS / ÉPUISÉS (${sec.exhaustPile.length})</div>${renderList(sec.exhaustPile, "")}` : ""}
      `;
    } else {
      body = `<div class="section-bar">VOTRE CHARGEUR (${run.deck.length} RELAIS)</div>` + run.deck.map((obj) => {
        const def = D.CARDS[obj.cardId];
        return `
          <div class="bp-card" style="cursor:default;">
            ${cardThumbHtml(def)}
            <div class="bp-info">
              <div class="bp-top"><strong>${def.name}</strong><span class="brass-tag">⚡${def.cost}</span></div>
              <div class="bp-desc">${def.desc}</div>
            </div>
          </div>
        `;
      }).join("");
    }
    openModal(`CHARGEUR DE RELAIS (${run.deck.length})`, body);
  }

  function openDeckRemoveModal(shop) {
    const run = E.getRun();
    if (!run) return;
    openModal("ÉPURER LE CHARGEUR (15 FER)", `
      <div class="bp-desc">Choisissez 1 relais à démonter définitivement (minimum 6 relais) :</div>
      ${run.deck.map((obj) => {
        const def = D.CARDS[obj.cardId];
        return `
          <button class="bp-card" data-rem-card="${obj.uid}">
            ${cardThumbHtml(def)}
            <div class="bp-info">
              <div class="bp-top"><strong>${def.name}</strong><span class="brass-tag">⚡${def.cost} · DÉMONTER</span></div>
              <div class="bp-desc">${def.short}</div>
            </div>
          </button>
        `;
      }).join("")}
      <button class="plate-btn steel sm" id="rem-back">◀ ANNULER</button>
    `, { hideClose: true });
    $("modal-body").querySelectorAll("[data-rem-card]").forEach((b) => {
      b.onclick = () => { E.shopRemoveCard(b.dataset.remCard); openWorkshopModal(shop); };
    });
    $("rem-back").onclick = () => openWorkshopModal(shop);
  }

  function openWorkshopModal(shop) {
    const run = E.getRun();
    if (!run || !shop) return;

    const archiveUnlocked = E.getMetaLv("meta_archive") > 0;
    const canRemove = archiveUnlocked && !shop.removed && run.scrap >= 15 && run.deck.length > 6;

    const orderHtml = run.decks.map((dk, idx) => {
      const def = D.DECKS[dk.id];
      return `
        <div class="rig-order-row">
          <img class="rig-order-thumb" src="${D.assetUrl(def.img)}" alt="${def.short}" />
          <div class="rig-order-info">
            <strong>${idx + 1}. ${def.name} ${dk.lv >= 2 ? "(NIV.2)" : ""}</strong>
            <span>${dk.lv >= 2 ? def.lv2Desc : def.desc}</span>
          </div>
          <div class="rig-order-btns">
            <button class="steel-btn icon sm" data-up="${idx}" ${idx === 0 ? "disabled" : ""}>▲</button>
            <button class="steel-btn icon sm" data-dn="${idx}" ${idx === 4 ? "disabled" : ""}>▼</button>
            ${dk.lv < 2 ? `<button class="plate-btn sm" data-upg="${idx}" ${run.scrap >= 28 ? "" : "disabled"}>NIV.2 (28F)</button>` : ""}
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

    const cardsHtml = (shop.cards || []).map((item, idx) => {
      const c = D.CARDS[item.id];
      return `
        <div class="rig-order-row">
          ${cardThumbHtml(c)}
          <div class="rig-order-info">
            <strong class="ice">${c.name} (⚡${c.cost})</strong>
            <span>${c.desc}</span>
          </div>
          <button class="plate-btn sm ice ${item.bought ? "green" : ""}" data-buy-c="${idx}" ${item.bought || run.scrap < item.price ? "disabled" : ""}>
            ${item.bought ? "OK" : `${item.price} F`}
          </button>
        </div>
      `;
    }).join("");

    openModal(`ATELIER SOUTERRAIN · ${run.scrap} FER`, `
      ${sceneBannerHtml("ev_workshop", "HALTE TECHNIQUE", "ATELIER DE RÉAGENCEMENT")}
      <div class="ws-actions-bar">
        <button class="plate-btn green sm" id="btn-shop-heal" ${run.scrap >= 16 && run.hull < run.maxHull ? "" : "disabled"}>SOUDER +8♥ (16 F)</button>
        <button class="plate-btn amber sm" id="btn-shop-rem" ${canRemove ? "" : "disabled"}>${!archiveUnlocked ? "ÉPURER 🔒 (ARCHIVES)" : shop.removed ? "CHARGEUR ÉPURÉ ✓" : "DÉMONTER 1 RELAIS (15 F)"}</button>
      </div>
      <div style="font-family:var(--mono);font-size:10px;color:var(--green);">COQUE ${run.hull}/${run.maxHull} · CHARGEUR ${run.deck.length} RELAIS</div>
      <div class="section-bar">ORDRE VERTICAL DES PONTS (🔥▲ · 💧▼)</div>
      ${orderHtml}
      <div class="section-bar">RELIQUES &amp; RELAIS EN VENTE</div>
      ${relicsHtml}
      ${cardsHtml}
      <button class="plate-btn green" id="btn-shop-done" style="margin-top:4px;">QUITTER L'ATELIER</button>
    `, { hideClose: true });

    $("btn-shop-heal").onclick = () => { E.shopRepairHull(); openWorkshopModal(shop); };
    $("btn-shop-rem").onclick = () => openDeckRemoveModal(shop);
    $("modal-body").querySelectorAll("[data-up]").forEach((b) => {
      b.onclick = () => { const i = parseInt(b.dataset.up, 10); E.swapDeckOrder(i, i - 1); openWorkshopModal(shop); };
    });
    $("modal-body").querySelectorAll("[data-dn]").forEach((b) => {
      b.onclick = () => { const i = parseInt(b.dataset.dn, 10); E.swapDeckOrder(i, i + 1); openWorkshopModal(shop); };
    });
    $("modal-body").querySelectorAll("[data-upg]").forEach((b) => {
      b.onclick = () => { E.shopUpgradeDeck(parseInt(b.dataset.upg, 10)); openWorkshopModal(shop); };
    });
    $("modal-body").querySelectorAll("[data-buy-r]").forEach((b) => {
      b.onclick = () => { E.shopBuyRelic(parseInt(b.dataset.buyR, 10)); openWorkshopModal(shop); };
    });
    $("modal-body").querySelectorAll("[data-buy-c]").forEach((b) => {
      b.onclick = () => { E.shopBuyCard(parseInt(b.dataset.buyC, 10)); openWorkshopModal(shop); };
    });
    $("btn-shop-done").onclick = () => { closeModal(); E.closeWorkshop(); };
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
    openModal(`ÉQUIPAGE (${run.crew.length}/5)`, run.crew.map((c) => {
      const rDef = D.ROLES[c.role];
      const dkName = D.DECKS[run.decks[c.deckIdx].id].short;
      return `
        <div class="bp-card crew" style="cursor:default;">
          <div class="bp-thumb portrait"><img src="${D.assetUrl(rDef.img)}" alt="${rDef.name}" /></div>
          <div class="bp-info">
            <div class="bp-top"><strong>${c.name} · ${rDef.name}</strong><span class="brass-tag">P${c.deckIdx + 1}·${dkName}</span></div>
            <div class="bp-desc">${rDef.bonus}</div>
          </div>
        </div>
      `;
    }).join(""));
  }

  function openRigQuickModal() {
    const run = E.getRun();
    if (!run) return;
    const canReorder = screen === "map";
    const rows = run.decks.map((dk, i) => {
      const def = D.DECKS[dk.id];
      return `
        <div class="rig-order-row">
          <img class="rig-order-thumb" src="${D.assetUrl(def.img)}" alt="${def.short}" />
          <div class="rig-order-info">
            <strong>${i + 1}. ${def.name} ${dk.lv >= 2 ? "(Niv.2)" : ""}</strong>
            <span>${dk.lv >= 2 ? def.lv2Desc : def.desc}</span>
          </div>
          ${canReorder ? `
          <div class="rig-order-btns">
            <button class="steel-btn icon sm" data-rig-up="${i}" ${i === 0 ? "disabled" : ""}>▲</button>
            <button class="steel-btn icon sm" data-rig-dn="${i}" ${i === 4 ? "disabled" : ""}>▼</button>
          </div>` : ""}
        </div>
      `;
    }).join("");
    openModal("ARCHITECTURE DE LA FOREUSE", `
      <div class="bp-desc">${canReorder ? "Réorganisez les 5 ponts gratuitement avant la descente (🔥 monte ▲, 💧 coule ▼)." : "Ordre verrouillé en plein forage (modifiable sur la Carte)."}</div>
      ${rows}
      <button class="plate-btn steel sm" id="btn-rig-crew">VOIR L'ÉQUIPAGE (${run.crew.length})</button>
    `);
    if (canReorder) {
      $("modal-body").querySelectorAll("[data-rig-up]").forEach((b) => {
        b.onclick = () => { const idx = parseInt(b.dataset.rigUp, 10); E.swapDeckOrder(idx, idx - 1); openRigQuickModal(); };
      });
      $("modal-body").querySelectorAll("[data-rig-dn]").forEach((b) => {
        b.onclick = () => { const idx = parseInt(b.dataset.rigDn, 10); E.swapDeckOrder(idx, idx + 1); openRigQuickModal(); };
      });
    }
    $("btn-rig-crew").onclick = () => openCrewModal();
  }

  function openRunSummaryModal(victory) {
    const run = E.getRun();
    const title = victory ? "VICTOIRE · STRATE ZÉRO ATTEINTE !" : "COQUE PERCÉE · FIN D'EXPÉDITION";
    const text = victory
      ? `Votre foreuse a percé le Verrou de Strate Zéro à ${Math.round(run.totalDepth)} m ! Les Carottes remontées débloquent le Pacte de Pression supérieur.`
      : `La pression des profondeurs a cédé votre coque à ${Math.round(run.totalDepth)} m. Vos Carottes remontent à la Base Polaire pour débloquer de nouvelles mécaniques !`;

    openModal(title, `
      ${sceneBannerHtml(victory ? "end_victory" : "end_defeat", victory ? "PERCÉE TOTALE" : "CAPSULES REMONTÉES", victory ? "STRATE ZÉRO ATTEINTE" : "FIN DE DESCENTE", true)}
      <div class="story-panel">${text}</div>
      <div class="stats-2col">
        <div class="stat-tile"><small>PROFONDEUR</small><strong>${Math.round(run.totalDepth)} m</strong></div>
        <div class="stat-tile"><small>CAROTTES GAGNÉES</small><strong class="green">+${run.finalCoresBanked || 0} ◆</strong></div>
        <div class="stat-tile"><small>SECTEURS · TOURS</small><strong>${run.stats.sectors} · ${run.stats.turns}T</strong></div>
        <div class="stat-tile"><small>RELAIS · VAPORISATIONS</small><strong>${run.stats.cardsPlayed} · ${run.stats.vaporizes}</strong></div>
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
    const sec = run.sector;
    const prev = E.getNextTurnPreview();
    const th = sec.intent;

    const msRows = (sec.milestones || []).map((m) => `
      <div class="forecast-row">
        <div>
          <strong>${m.name} (${m.depth} m)</strong>
          <div class="bp-desc" style="font-size:10.5px;">${m.desc}</div>
        </div>
        <strong class="${m.triggered ? "green" : "amber"}">${m.triggered ? "PERCÉ ✓" : `dans ${Math.max(0, m.depth - sec.drilled)} m`}</strong>
      </div>
    `).join("");

    const vRows = (prev && prev.verticalArrows.length)
      ? prev.verticalArrows.map((a) => `<div class="forecast-row"><span>Pont ${a.from + 1} → Pont ${a.to + 1}</span><strong class="${a.kind === "water" ? "ice" : a.kind === "overheat" ? "red" : a.kind === "vaporize" ? "green" : "amber"}">${a.label}</strong></div>`).join("")
      : `<div class="bp-desc">Aucun déplacement 🔥▲ / 💧▼ prévu en fin de tour.</div>`;

    openModal("DÉTAIL DE FIN DE TOUR", `
      <div class="section-bar">1. MENACE ENTRANT AU PROCHAIN TOUR</div>
      ${th ? `<div class="forecast-row"><div><strong class="amber">${th.name}</strong><div class="bp-desc" style="font-size:10.5px;">${th.desc}</div></div><strong class="red">${prev.incomingDmg}♥ bruts</strong></div>` : ""}
      ${sec.isBoss && sec.bossStagger ? `<div class="bp-desc green"><strong>BRÈCHE BOSS ACTIVE :</strong> dégâts du tour divisés par 2 !</div>` : ""}
      ${prev && prev.hardRockActive ? `<div class="bp-desc red"><strong>ROCHE DURE ACTIVE (Forage ÷2) :</strong> activez <em>Onde Sonar</em>, améliorez la <em>Foreuse Niv.2</em> ou postez un <em>Géologue</em>.</div>` : ""}
      <div class="section-bar">2. BILAN COQUE &amp; BOUCLIER ACTUEL</div>
      <div class="stats-2col">
        <div class="stat-tile"><small>ATTAQUE TOTALE</small><strong class="red">${prev.incomingDmg}♥${prev.pressureExtra > 0 ? ` (+${prev.pressureExtra} pres.)` : ""}</strong></div>
        <div class="stat-tile"><small>BOUCLIER (+PARADE)</small><strong class="ice">${prev.totalShield}🛡 (+${prev.paradeBonus} Méd/Méc)</strong></div>
        <div class="stat-tile"><small>DÉGÂTS NETS SI FIN</small><strong class="${prev.netDmg > 0 ? "red" : "green"}">${prev.netDmg}♥</strong></div>
        <div class="stat-tile"><small>MULT. ACTIF</small><strong class="amber">×${sec.drillMult}</strong></div>
      </div>
      <div class="section-bar">3. POCHE / VERROUS DU SECTEUR</div>
      ${msRows}
      <div class="section-bar">4. DÉPLACEMENT VERTICAL (FIN DE TOUR)</div>
      ${vRows}
    `);
  }

  function openGuideModal(activeTab = "guide") {
    const deckList = Object.values(D.DECKS);
    const cardList = Object.values(D.CARDS);
    const tabsHtml = `
      <div class="modal-tabs t4">
        <button class="modal-tab ${activeTab === "guide" ? "active" : ""}" data-gtab="guide">GUIDE</button>
        <button class="modal-tab ${activeTab === "decks" ? "active" : ""}" data-gtab="decks">PONTS (${deckList.length})</button>
        <button class="modal-tab ${activeTab === "cards" ? "active" : ""}" data-gtab="cards">RELAIS (${cardList.length})</button>
        <button class="modal-tab ${activeTab === "relics" ? "active" : ""}" data-gtab="relics">RELIQUES (${D.RELICS.length})</button>
      </div>
    `;

    let bodyHtml = "";
    if (activeTab === "guide") {
      bodyHtml = `
        <div class="guide-rule">
          <strong>1. PUPITRE DE RELAIS &amp; PROGRESSION DE PERÇAGE</strong>
          <span>• Votre <strong>Chargeur</strong> alimente les emplacements du <strong>Pupitre</strong> à chaque cycle : touchez un relais pour l'enclencher <strong>tout de suite</strong> (💧/🔥 ciblent automatiquement ou le pont sélectionné par cadre doré).<br>• En traversant la <strong>Poche (50%)</strong> ou les <strong>Verrous de Boss (33% &amp; 66%)</strong> pendant votre tour, vous gagnez immédiatement <strong>+1 Vapeur &amp; +1 Relais</strong> pour enchaîner !</span>
        </div>
        <div class="guide-rule">
          <strong>2. ÉTATS BINAIRES &amp; PHYSIQUE VERTICALE</strong>
          <span>• <strong>🔥 CHAUD (×2) :</strong> double le pont (et la Surcharge donne +1× Mult). Monte d'un étage (<strong>▲</strong>) en fin de tour. Réchauffer un pont déjà chaud = <strong>Surchauffe (-3♥)</strong> !<br>• <strong>💧 INONDÉ :</strong> bloque le pont et coule vers le bas (<strong>▼</strong>).<br>• <strong>🔥 + 💧 = VAPORISATION :</strong> annule les deux et donne <strong>+1 Vapeur</strong> !<br>• <strong>❄️ GELÉ :</strong> bloque le pont jusqu'à dégel par 🔥 ou un relais.</span>
        </div>
        <div class="guide-rule">
          <strong>3. ÉQUIPAGE &amp; DÉBLOCAGES À LA HADÈS</strong>
          <span>• Vous disposez d'<strong>1 déplacement gratuit/tour</strong> (touchez le spécialiste puis le pont). Tous les spécialistes appliquent leur pouvoir passif sans fatigue ni moral.<br>• Vos <strong>Carottes ◆</strong> débloquent de vraies mécaniques à l'<strong>Établi</strong> : Vanne de Purge, Archives, Loquet 🔒 de Réserve, Souvenir de départ et Châssis.</span>
        </div>
        <div class="guide-rule">
          <strong>4. DIFFICULTÉ CROISSANTE PAR STRATE</strong>
          <span>Strate I = 🔥 &amp; ❄️ · Strate II = +💧 &amp; 🪨 Roche Dure · Strate III = +Magma bas · Strate IV = Abîme. À partir du Tour 5, la pression ajoute +2♥/tour !</span>
        </div>
      `;
    } else if (activeTab === "decks") {
      bodyHtml = deckList.map((d) => `
        <div class="bp-card deck" style="cursor:default;">
          <div class="bp-thumb"><img src="${D.assetUrl(d.img)}" alt="${d.short}" /></div>
          <div class="bp-info">
            <div class="bp-top"><strong>${d.name}</strong><span class="brass-tag">${d.archetype.toUpperCase()}</span></div>
            <div class="bp-desc">${d.desc}</div>
            <div class="bp-syn">Niv.2 : ${d.lv2Desc}</div>
          </div>
        </div>
      `).join("");
    } else if (activeTab === "cards") {
      bodyHtml = cardList.map((c) => `
        <div class="bp-card" style="cursor:default;">
          ${cardThumbHtml(c)}
          <div class="bp-info">
            <div class="bp-top"><strong>${c.name}</strong><span class="brass-tag">⚡${c.cost} · ${c.rarity.toUpperCase()}</span></div>
            <div class="bp-desc">${c.desc}</div>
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

    openModal("MANUEL · STRATE ZÉRO", tabsHtml + bodyHtml);
    $("modal-body").querySelectorAll("[data-gtab]").forEach((btn) => {
      btn.onclick = () => { SZ.Audio.click(1.05); openGuideModal(btn.dataset.gtab); };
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
      $("sv-msg").textContent = "Code exporté ci-dessus.";
    };
    $("sv-imp").onclick = () => {
      if (E.importSave($("sv-txt").value)) { closeModal(); setScreen("base"); showToast("Sauvegarde importée !", "green"); }
      else $("sv-msg").textContent = "Code invalide.";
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

    const preview = screen === "drill" ? E.getNextTurnPreview() : null;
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
    $("hangar-keepsake-row").onclick = () => { SZ.Audio.click(1.05); openKeepsakeModal(); };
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
    $("btn-map-deck").onclick = () => openDeckViewerModal();
    $("btn-map-rig").onclick = () => openRigQuickModal();
    $("btn-map-relics").onclick = () => openRelicsModal();
    $("btn-map-help").onclick = () => { SZ.Audio.click(1.05); openGuideModal("guide"); };
    $("btn-map-sys").onclick = () => openSystemModal();
    $("btn-map-enter").onclick = () => {
      if (selectedMapNodeId) E.enterMapNode(selectedMapNodeId);
    };

    // Drill HUD controls
    $("btn-deck-view").onclick = () => openDeckViewerModal();
    $("btn-pile-draw").onclick = () => openDeckViewerModal();
    $("btn-relics").onclick = () => openRelicsModal();
    $("btn-crew-info").onclick = () => openRigQuickModal();
    $("btn-sound").onclick = () => { SZ.Audio.toggle(); renderDrillHUD(); };
    $("btn-help").onclick = () => { SZ.Audio.click(1.05); openGuideModal("guide"); };
    $("threat-strip").onclick = () => { SZ.Audio.click(1.05); openForecastModal(); };
    $("btn-sys").onclick = () => openSystemModal();
    $("ds-close").onclick = () => { closeDeckSheet(); renderDrillHUD(); };
    $("modal-close").onclick = () => closeModal();

    $("btn-purge").onclick = () => {
      const tIdx = selectedDeckIdx;
      selectedDeckIdx = null;
      closeDeckSheet();
      E.purgeHotDeck(tIdx);
    };
    $("btn-end-turn").onclick = () => {
      selectedCrewUid = null;
      selectedDeckIdx = null;
      closeDeckSheet();
      E.endPlayerTurn();
    };

    $("world-canvas").addEventListener("click", handleCanvasTap);

    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT")) return;
      if (e.key === "Escape") {
        if (!$("modal-backdrop").classList.contains("hidden") && !$("modal-close").classList.contains("hidden")) {
          closeModal();
        } else if (!$("deck-sheet").classList.contains("hidden")) {
          closeDeckSheet();
        } else if (selectedCrewUid || selectedDeckIdx !== null) {
          selectedCrewUid = null;
          selectedDeckIdx = null;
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
