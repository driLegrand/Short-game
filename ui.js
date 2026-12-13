/* ==========================================================================
   STRATE ZÉRO — UI Controller, Surface Base, Vertical Branching Map,
   Direct Cutaway Touch Controls & Roguelite Draft / Workshop / Event Modals
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.UI = (function () {
  const D = SZ.Data;
  const E = SZ.Engine;
  const R = SZ.Render;

  let screen = "base"; // "base" | "map" | "drill"
  let selectedDeckIdx = null;
  let selectedCrewUid = null;
  let lastFrame = 0;

  const $ = (id) => document.getElementById(id);

  // ========================================================================
  // TOASTS & MODAL HELPERS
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
    closeDeckSheet();

    $("screen-base").classList.toggle("hidden", next !== "base");
    $("screen-map").classList.toggle("hidden", next !== "map");
    $("hud-top").classList.toggle("hidden", next !== "drill");
    $("hud-bottom").classList.toggle("hidden", next !== "drill");

    if (next === "base") renderBaseScreen();
    else if (next === "map") renderMapScreen();
    else if (next === "drill") renderDrillHUD();
  }

  // ========================================================================
  // SCREEN 1: BASE DE SURFACE
  // ========================================================================
  function renderBaseScreen() {
    const m = E.getMeta();
    const activeRun = E.getRun();

    $("base-cores").textContent = `◆ ${m.cores} CAROTTES`;
    $("base-record").textContent = `RECORD : ${m.bestDepth} m`;
    $("base-wins").textContent = `${m.wins} VICTOIRE${m.wins > 1 ? "S" : ""}`;

    // Resume banner if an active run exists
    const canResume = activeRun && activeRun.status !== "victory" && activeRun.status !== "defeat";
    $("base-resume-box").classList.toggle("hidden", !canResume);
    if (canResume) {
      const ch = D.CHASSIS.find((c) => c.id === activeRun.chassisId) || D.CHASSIS[0];
      $("resume-title").textContent = `${ch.name} · P${activeRun.ascension}`;
      $("resume-sub").textContent = `Strate ${activeRun.stratum} · ${Math.round(activeRun.totalDepth)} m · Coque ${activeRun.hull}/${activeRun.maxHull}`;
    }

    // Chassis selector
    $("base-chassis-list").innerHTML = D.CHASSIS.map((ch) => {
      const unlocked = !!m.unlockedChassis[ch.id];
      const sel = m.selectedChassis === ch.id;
      const canBuy = !unlocked && m.cores >= ch.unlockCost;
      return `
        <div class="chassis-card ${sel ? "selected" : ""} ${unlocked ? "" : "locked"}" data-ch="${ch.id}">
          <div class="chassis-top">
            <span class="chassis-name">${ch.name}</span>
            ${unlocked
              ? `<span class="mini-tag ${sel ? "amber" : ""}">${sel ? "SÉLECTIONNÉ" : ch.tag}</span>`
              : `<button class="sz-btn sm" data-unlock-ch="${ch.id}" ${canBuy ? "" : "disabled"}>DÉBLOQUER (${ch.unlockCost} ◆)</button>`}
          </div>
          <div class="chassis-desc">${ch.desc}</div>
          <div class="chassis-tags">
            <span class="mini-tag">Coque ${ch.maxHull + E.getMetaLv("meta_hull") * 10}</span>
            <span class="mini-tag">Vapeur ${ch.baseSteam + E.getMetaLv("meta_steam")}</span>
            <span class="mini-tag">Seuil ${ch.overheatLimit}°C</span>
          </div>
        </div>
      `;
    }).join("");

    $("base-chassis-list").querySelectorAll("[data-ch]").forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest("[data-unlock-ch]")) return;
        E.selectChassis(el.dataset.ch);
      };
    });
    $("base-chassis-list").querySelectorAll("[data-unlock-ch]").forEach((btn) => {
      btn.onclick = (e) => { e.stopPropagation(); E.unlockChassis(btn.dataset.unlockCh); };
    });

    // Ascension bar
    $("base-ascension-bar").innerHTML = D.ASCENSIONS.map((a) => {
      const open = a.lv <= m.maxAscension;
      const active = m.selectedAscension === a.lv;
      return `<button class="asc-btn ${active ? "active" : ""}" data-asc="${a.lv}" ${open ? "" : "disabled"} title="${a.desc}">${a.name}${open ? "" : " 🔒"}</button>`;
    }).join("");
    $("base-ascension-bar").querySelectorAll("[data-asc]").forEach((btn) => {
      btn.onclick = () => E.selectAscension(parseInt(btn.dataset.asc, 10));
    });

    // Meta upgrades grid
    $("base-upgrades-grid").innerHTML = D.META_UPGRADES.map((u) => {
      const lv = E.getMetaLv(u.id);
      const maxed = lv >= u.maxLv;
      const cost = u.baseCost + lv * u.stepCost;
      const canBuy = !maxed && m.cores >= cost;
      return `
        <div class="meta-card ${maxed ? "maxed" : ""}">
          <strong>${u.name} (${lv}/${u.maxLv})</strong>
          <span>${u.desc}</span>
          <button class="sz-btn sm ${maxed ? "green" : ""}" data-meta="${u.id}" ${canBuy ? "" : "disabled"}>
            ${maxed ? "MAX" : `ACHETER (${cost} ◆)`}
          </button>
        </div>
      `;
    }).join("");
    $("base-upgrades-grid").querySelectorAll("[data-meta]").forEach((btn) => {
      btn.onclick = () => E.buyMetaUpgrade(btn.dataset.meta);
    });
  }

  // ========================================================================
  // SCREEN 2: VERTICAL BRANCHING MAP
  // ========================================================================
  function renderMapScreen() {
    const run = E.getRun();
    if (!run) return setScreen("base");
    const st = E.getStratum();

    $("map-kicker").textContent = `${st.name} · PRESSION P${run.ascension}`;
    $("map-title").textContent = `CARTE DE DESCENTE (${Math.round(run.totalDepth)} m)`;
    $("map-relic-count").textContent = run.relics.length;

    $("map-stats-bar").innerHTML = `
      <span class="green">COQUE ${run.hull}/${run.maxHull}</span>
      <span class="amber">FER ${run.scrap}</span>
      <span class="amber">◆ ${run.coresEarned}</span>
      <span>MORAL ${run.morale}%</span>
      <span>ÉQUIP. ${run.crew.length}/6</span>
    `;

    const layer = $("map-nodes-layer");
    const svg = $("map-svg");
    const rows = run.map.rows;
    const rowH = 88;
    const totalH = rows.length * rowH + 50;
    layer.style.height = totalH + "px";
    svg.setAttribute("viewBox", `0 0 360 ${totalH}`);
    svg.style.height = totalH + "px";

    const typeMeta = {
      drill:    { ico: "⛏", lbl: "FORAGE", sub: "Standard" },
      rich:     { ico: "◆", lbl: "VEINE RICHE", sub: "+Fer & Carottes" },
      hazard:   { ico: "⚠", lbl: "FAILLE", sub: "Relique garantie" },
      workshop: { ico: "⚙", lbl: "ATELIER", sub: "Plans & Ordre" },
      camp:     { ico: "⛺", lbl: "CAMP", sub: "Événement" },
      boss:     { ico: "☠", lbl: st.boss.name, sub: `BOSS · ${st.boss.depth} m` }
    };

    const coords = {};
    let nodesHtml = "";

    rows.forEach((row, rIdx) => {
      const y = 42 + rIdx * rowH;
      row.forEach((n, cIdx) => {
        const xPct = row.length === 1 ? 50 : row.length === 2 ? (cIdx === 0 ? 28 : 72) : (cIdx === 0 ? 18 : cIdx === 1 ? 50 : 82);
        coords[n.id] = { x: (xPct / 100) * 360, y };

        const avail = run.map.availableIds.includes(n.id);
        const isCur = run.map.currentNodeId === n.id;
        const tm = typeMeta[n.type] || typeMeta.drill;
        const cls = [
          "map-node-btn",
          n.type === "boss" ? "boss" : "",
          avail ? "avail" : "",
          n.visited ? "visited" : "",
          isCur ? "current" : ""
        ].join(" ");

        nodesHtml += `
          <button class="${cls}" style="left:${xPct}%;top:${y}px;" data-node="${n.id}" ${avail ? "" : "disabled"}>
            <span class="node-ico">${tm.ico}</span>
            <span>${tm.lbl}</span>
            <span class="node-sub">${tm.sub}</span>
          </button>
        `;
      });
    });

    // Draw SVG connecting tunnels
    let linesHtml = "";
    rows.forEach((row) => {
      row.forEach((n) => {
        const p1 = coords[n.id];
        n.next.forEach((nid) => {
          const p2 = coords[nid];
          if (!p1 || !p2) return;
          const isActiveEdge = (run.map.currentNodeId === n.id && run.map.availableIds.includes(nid));
          const stroke = isActiveEdge ? "#f0b354" : n.visited ? "#3b5944" : "#2c3842";
          const sw = isActiveEdge ? 2.8 : 1.6;
          linesHtml += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray="${isActiveEdge ? "" : "5 4"}" />`;
        });
      });
    });

    svg.innerHTML = linesHtml;
    layer.innerHTML = nodesHtml;

    layer.querySelectorAll("[data-node]").forEach((btn) => {
      btn.onclick = () => E.enterMapNode(btn.dataset.node);
    });

    // Resume any pending modal (draft/workshop/event) cleanly
    if (run.pendingDraft) openDraftModal(run.pendingDraft);
    else if (run.pendingShop) openWorkshopModal(run.pendingShop);
    else if (run.pendingEvent) openEventModal(run.pendingEvent);
  }

  // ========================================================================
  // SCREEN 3: DRILLING HUD & CREW DOCK
  // ========================================================================
  function renderDrillHUD() {
    const run = E.getRun();
    if (!run || !run.sector) return;
    const prev = E.simulateTurn(false);
    const st = E.getStratum();

    $("hud-stratum").textContent = st.short;
    $("hud-depth").textContent = `${run.sector.drilled} / ${run.sector.targetDepth} m`;
    $("hud-turn").textContent = `T${run.sector.turn}`;
    $("hud-relic-count").textContent = run.relics.length;
    $("hud-crew-count").textContent = run.crew.length;
    $("btn-sound").classList.toggle("on", SZ.Audio.isEnabled());

    // Hull & Armor preview
    const hEl = $("val-hull");
    hEl.textContent = `${run.hull}/${run.maxHull}`;
    hEl.className = "st-val " + (run.hull < run.maxHull * 0.35 ? "red" : run.hull < run.maxHull * 0.65 ? "amber" : "green");
    const armEl = $("val-armor");
    armEl.classList.toggle("hidden", prev.armorGain <= 0);
    armEl.textContent = `+${prev.armorGain}🛡`;

    $("val-steam").textContent = `${run.steamLeft}/${run.steamMax}`;
    $("val-morale").textContent = `${run.morale}%`;
    $("val-morale").className = "st-val " + (run.morale >= 75 ? "green" : run.morale <= 30 ? "red" : "");
    $("val-scrap").textContent = run.scrap;
    $("val-cores").textContent = run.coresEarned;

    // Telegraphed Threat Strip
    $("threat-sector").textContent = run.sector.name;
    $("threat-preview").textContent = `FORAGE +${prev.drillGain} m${prev.nextTurnSteam > 0 ? ` · +${prev.nextTurnSteam} Vap.` : ""}`;

    $("threat-chips").innerHTML = run.sector.threats.map((th, idx) => {
      const out = prev.threatOutcomes[idx];
      const mit = out && out.mitigatedPct >= 95;
      const cls = mit ? "mitigated" : th.kind === "ice" || th.kind === "water" ? "ice" : th.kind === "heat" ? "heat" : "";
      const mitTxt = out && out.mitigatedPct > 0 && !mit ? ` (-${out.mitigatedPct}%)` : "";
      return `<span class="t-chip ${cls}">${th.name} : ${th.desc}${mitTxt}</span>`;
    }).join("");

    // Bottom FORER button exact outcome preview!
    const hullTxt = prev.netHullDmg > 0
      ? `-${prev.netHullDmg} COQUE !`
      : prev.hullHeal > 0 ? `+${prev.hullHeal} COQUE` : "COQUE INTACTE";
    $("drill-btn-sub").textContent = `+${prev.drillGain} m · ${hullTxt}${prev.overheatDmg > 0 ? " (SURCHAUFFE !)" : ""}`;
    $("drill-btn-sub").style.color = prev.netHullDmg > 0 ? "#f8b4aa" : "#c8eed0";

    // Purge button highlights if any deck is hot
    const hotDeckIdx = run.decks.findIndex((d) => d.temp >= 55);
    $("btn-vent-all").disabled = run.ventedThisTurn || hotDeckIdx === -1;
    $("btn-vent-all").classList.toggle("red", !run.ventedThisTurn && run.decks.some((d) => d.temp >= E.getOverheatLimit() - 10));

    // Bottom Crew Dock (Tap specialist -> Tap any deck to move!)
    $("crew-dock").innerHTML = run.crew.map((c) => {
      const rDef = D.ROLES[c.role];
      const dkName = D.DECKS[run.decks[c.deckIdx].id].short;
      const sel = selectedCrewUid === c.uid;
      const fatCls = c.fatigue >= 80 ? "crit" : c.fatigue >= 50 ? "warn" : "";
      return `
        <button class="crew-chip ${sel ? "selected" : ""} ${c.fatigue >= 80 ? "tired" : ""}" data-crew="${c.uid}">
          <div class="crew-chip-top">
            <span>${rDef.short}${c.rank >= 2 ? "★" : ""}</span>
          </div>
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

  // ========================================================================
  // CONTEXTUAL DECK INSPECTOR SHEET
  // ========================================================================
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

    $("ds-dot").className = "dot " + (dk.temp >= limit ? "red" : dk.water >= 2 ? "ice" : dk.steam > 0 ? "green" : "amber");
    $("ds-name").textContent = `PONT ${idx + 1} · ${def.name.toUpperCase()}`;
    $("ds-lv").textContent = dk.lv === 2 ? `NIV 2 (${dk.branch})` : "NIV 1";

    let pipsHtml = "";
    for (let p = 0; p < def.maxSteam; p++) {
      pipsHtml += `<span class="s-pip ${p < dk.steam ? "lit" : ""}"></span>`;
    }

    const canVent = !run.ventedThisTurn && dk.temp >= 45;
    $("ds-body").innerHTML = `
      <div class="sub-txt" style="color:var(--cream);margin:0;">${brDef ? `<strong>${brDef.name} :</strong> ${brDef.desc}` : def.desc}</div>
      <div class="chassis-tags">
        <span class="mini-tag ${dk.temp >= limit ? "red" : dk.temp < 0 ? "ice" : "amber"}">Temp: ${dk.temp}°C (seuil ${limit}°C)</span>
        <span class="mini-tag ${dk.water >= 2 ? "ice" : ""}">Eau: ${dk.water}/3</span>
        <span class="mini-tag">Métier idéal: ${D.ROLES[def.preferredRole].name}</span>
      </div>
      <div class="steam-ctrl-row">
        <span style="font-family:var(--mono);font-size:10.5px;">VAPEUR (${dk.steam}/${def.maxSteam})</span>
        <div class="steam-pips">
          <button class="icon-btn" id="ds-st-m" ${dk.steam > 0 ? "" : "disabled"}>−</button>
          ${pipsHtml}
          <button class="icon-btn on" id="ds-st-p" ${dk.steam < def.maxSteam && run.steamLeft > 0 ? "" : "disabled"}>+</button>
        </div>
      </div>
      ${canVent ? `<button class="sz-btn ice sm" id="ds-vent">PURGER LA CHALEUR (-35°C${E.hasRelic("live_steam") ? " + +42 m !" : ""})</button>` : ""}
    `;

    $("ds-st-m").onclick = () => E.setDeckSteam(idx, -1);
    $("ds-st-p").onclick = () => E.setDeckSteam(idx, +1);
    const vBtn = $("ds-vent");
    if (vBtn) vBtn.onclick = () => E.ventDeck(idx);
  }

  // ========================================================================
  // DIRECT CANVAS TAP HANDLER
  // ========================================================================
  function handleCanvasTap(e) {
    if (screen !== "drill") return;
    const rect = $("world-canvas").getBoundingClientRect();
    const hit = R.hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (!hit) {
      selectedCrewUid = null;
      closeDeckSheet();
      renderDrillHUD();
      return;
    }

    if (hit.kind === "steamMinus") {
      E.setDeckSteam(hit.deckIdx, -1);
      return;
    }
    if (hit.kind === "steamPlus") {
      E.setDeckSteam(hit.deckIdx, +1);
      return;
    }
    if (hit.kind === "crew") {
      if (selectedCrewUid && selectedCrewUid !== hit.uid) {
        // Move selected crew to this deck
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

  // ========================================================================
  // ROGUELITE MODALS: DRAFT, SLOT PICKER, WORKSHOP/REORDER, CAMP, RELICS, CREW, SUMMARY
  // ========================================================================
  function openDraftModal(draft) {
    const run = E.getRun();
    const canReroll = run.rerolls > 0 || run.scrap >= 15;
    const rrLabel = run.rerolls > 0 ? `RELANCER (${run.rerolls} GRATUIT)` : "RELANCER (15 FER)";

    const cardsHtml = draft.choices.map((c, idx) => `
      <button class="draft-card ${c.kind === "relic" ? "relic" : c.kind === "deck" ? "deck" : c.kind === "upgrade" ? "upgrade" : "crew"}" data-draft="${idx}">
        <div class="draft-top">
          <strong>${c.title}</strong>
          <span class="mini-badge">${c.tag}</span>
        </div>
        <div class="draft-desc">${c.desc}</div>
      </button>
    `).join("");

    openModal(draft.title, `
      <div class="sub-txt" style="margin:0;">Choisissez une amélioration pour façonner votre build :</div>
      ${cardsHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px;">
        <button class="sz-btn steel sm" id="btn-draft-reroll" ${canReroll ? "" : "disabled"}>${rrLabel}</button>
        <button class="sz-btn steel sm" id="btn-draft-skip">PASSER (+15 FER)</button>
      </div>
    `, { hideClose: true });

    $("modal-body").querySelectorAll("[data-draft]").forEach((btn) => {
      btn.onclick = () => {
        closeModal();
        E.applyDraftChoice(parseInt(btn.dataset.draft, 10));
      };
    });
    $("btn-draft-reroll").onclick = () => E.rerollDraft();
    $("btn-draft-skip").onclick = () => { closeModal(); E.skipDraft(); };
  }

  function openDeckSlotPickerModal(payload) {
    const run = E.getRun();
    const newDef = D.DECKS[payload.deckId];
    const rowsHtml = run.decks.map((dk, idx) => `
      <button class="draft-card deck" data-slot="${idx}">
        <div class="draft-top">
          <strong>ÉTAGE ${idx + 1} · ${D.DECKS[dk.id].name}</strong>
          <span class="mini-badge">NIV ${dk.lv}</span>
        </div>
        <div class="draft-desc">Remplacer cet étage par <strong>${newDef.name}</strong>.</div>
      </button>
    `).join("");

    openModal(`INSTALLER : ${newDef.name.toUpperCase()}`, `
      <div class="sub-txt" style="margin:0;">Choisissez quel étage remplacer (1 = Haut, 5 = Bas près de la foreuse) :</div>
      ${rowsHtml}
      <button class="sz-btn steel sm" id="btn-slot-cancel">◀ RETOUR AU DRAFT</button>
    `, { hideClose: true });

    $("modal-body").querySelectorAll("[data-slot]").forEach((btn) => {
      btn.onclick = () => {
        const slotIdx = parseInt(btn.dataset.slot, 10);
        closeModal();
        if (payload.fromShop) {
          E.shopBuyDeck(slotIdx);
          openWorkshopModal(E.getRun().pendingShop);
        } else {
          E.applyDraftChoice(payload.choiceIdx, slotIdx);
        }
      };
    });
    $("btn-slot-cancel").onclick = () => {
      if (payload.fromShop) openWorkshopModal(E.getRun().pendingShop);
      else openDraftModal(E.getRun().pendingDraft);
    };
  }

  function openWorkshopModal(shop) {
    const run = E.getRun();
    if (!run || !shop) return;

    const orderHtml = run.decks.map((dk, idx) => {
      const def = D.DECKS[dk.id];
      return `
        <div class="rig-order-row">
          <div class="rig-order-info">
            <strong>${idx + 1}. ${def.name} ${dk.lv === 2 ? `(${dk.branch})` : ""}</strong>
            <span>${dk.lv === 1 ? "Améliorable Niv.2 (30 Fer)" : "Niveau Max"}</span>
          </div>
          <div class="rig-order-btns">
            <button class="icon-btn sm" data-up="${idx}" ${idx === 0 ? "disabled" : ""}>▲</button>
            <button class="icon-btn sm" data-dn="${idx}" ${idx === 4 ? "disabled" : ""}>▼</button>
            ${dk.lv === 1 ? `<button class="sz-btn sm" data-upg="${idx}" ${run.scrap >= 30 ? "" : "disabled"}>NIV.2</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    const relicsHtml = shop.relics.map((item, idx) => {
      const r = D.RELICS.find((x) => x.id === item.id);
      return `
        <div class="rig-order-row">
          <div class="rig-order-info">
            <strong class="amber">${r.name} (${r.tag})</strong>
            <span>${r.desc}</span>
          </div>
          <button class="sz-btn sm ${item.bought ? "green" : ""}" data-buy-r="${idx}" ${item.bought || run.scrap < item.price ? "disabled" : ""}>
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
          <div class="rig-order-info">
            <strong class="ice">Plan : ${d.name}</strong>
            <span>${d.desc}</span>
          </div>
          <button class="sz-btn sm ice" id="btn-shop-deck" ${shop.deck.bought || run.scrap < shop.deck.price ? "disabled" : ""}>
            ${shop.deck.bought ? "OK" : `${shop.deck.price} F`}
          </button>
        </div>
      `;
    }

    openModal(`ATELIER SOUTERRAIN · ${run.scrap} FER`, `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <span class="green" style="font-family:var(--mono);font-size:11px;">COQUE ${run.hull}/${run.maxHull}</span>
        <button class="sz-btn green sm" id="btn-shop-heal" ${run.scrap >= 18 && run.hull < run.maxHull ? "" : "disabled"}>RÉPARER +30 COQUE (18 FER)</button>
      </div>
      <div class="section-lbl">ORDRE DES PONTS (GRATUIT) & AMÉLIORATIONS</div>
      ${orderHtml}
      <div class="section-lbl">RELIQUES & PLANS DISPONIBLES</div>
      ${relicsHtml}
      ${deckHtml}
      <button class="sz-btn green" id="btn-shop-done" style="margin-top:4px;">QUITTER L'ATELIER</button>
    `, { hideClose: true });

    $("btn-shop-heal").onclick = () => { E.shopRepairHull(); openWorkshopModal(shop); };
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
      <div class="sub-txt" style="margin:0;">Choisissez la branche Niv.2 définitive (30 Ferraille) :</div>
      <button class="draft-card upgrade" id="br-a">
        <div class="draft-top"><strong>BRANCHE A · ${def.branchA.name}</strong></div>
        <div class="draft-desc">${def.branchA.desc}</div>
      </button>
      <button class="draft-card deck" id="br-b">
        <div class="draft-top"><strong>BRANCHE B · ${def.branchB.name}</strong></div>
        <div class="draft-desc">${def.branchB.desc}</div>
      </button>
      <button class="sz-btn steel sm" id="br-back">◀ ANNULER</button>
    `, { hideClose: true });
    $("br-a").onclick = () => { E.shopUpgradeDeck(deckIdx, "A"); openWorkshopModal(shop); };
    $("br-b").onclick = () => { E.shopUpgradeDeck(deckIdx, "B"); openWorkshopModal(shop); };
    $("br-back").onclick = () => openWorkshopModal(shop);
  }

  function openEventModal(ev) {
    const run = E.getRun();
    openModal(ev.title, `
      <div class="story-panel">${ev.text}</div>
      ${ev.choices.map((c, idx) => {
        const ok = !c.costScrap || run.scrap >= c.costScrap;
        return `
          <button class="draft-card relic" data-ev="${idx}" ${ok ? "" : "disabled"}>
            <div class="draft-top"><strong>${c.label}</strong></div>
            <div class="draft-desc">${c.sub}</div>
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
      return `<div class="draft-card relic" style="cursor:default;"><div class="draft-top"><strong>${r.name}</strong><span class="mini-badge">${r.tag}</span></div><div class="draft-desc">${r.desc}</div></div>`;
    }).join(""));
  }

  function openCrewModal() {
    const run = E.getRun();
    if (!run) return;
    openModal(`ÉQUIPAGE (${run.crew.length}/6)`, run.crew.map((c) => {
      const rDef = D.ROLES[c.role];
      const tDef = D.TRAITS.find((t) => t.id === c.trait);
      return `
        <div class="draft-card crew" style="cursor:default;">
          <div class="draft-top"><strong>${c.name} · ${rDef.name} ${c.rank >= 2 ? "★" : ""}</strong><span class="mini-badge">FATIGUE ${c.fatigue}%</span></div>
          <div class="draft-desc">${rDef.bonus}</div>
          <div class="draft-syn">Trait ${tDef.name} : ${tDef.desc}</div>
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
      return `<div class="rig-order-row"><div class="rig-order-info"><strong>${i + 1}. ${def.name} (${br})</strong><span>${def.desc}</span></div></div>`;
    }).join("");
    openModal("CONFIGURATION DE LA FOREUSE", `
      <div class="sub-txt" style="margin:0;">Réorganisez vos étages gratuitement aux Ateliers souterrains.</div>
      ${rows}
      <button class="sz-btn steel sm" id="btn-rig-crew">VOIR L'ÉQUIPAGE (${run.crew.length})</button>
    `);
    $("btn-rig-crew").onclick = () => openCrewModal();
  }

  function openRunSummaryModal(victory) {
    const run = E.getRun();
    const title = victory ? "VICTOIRE · STRATE ZÉRO ATTEINTE !" : "COQUE PERCÉE · EXPÉDITION INTERROMPUE";
    const text = victory
      ? `Votre foreuse a percé le Verrou de Strate Zéro à ${Math.round(run.totalDepth)} m de profondeur ! Les carottes géologiques remontent à la Base de Surface et déverrouillent le palier de Pression supérieur.`
      : `La pression des profondeurs a eu raison de la coque à ${Math.round(run.totalDepth)} m. Vos capsules de carottes sont néanmoins remontées automatiquement à la Base de Surface pour renforcer votre prochaine descente.`;

    openModal(title, `
      <div class="story-panel">${text}</div>
      <div class="stats-2col">
        <div class="stat-tile"><small>PROFONDEUR</small><strong>${Math.round(run.totalDepth)} m</strong></div>
        <div class="stat-tile"><small>CAROTTES GAGNÉES</small><strong class="green">+${run.finalCoresBanked || 0} ◆</strong></div>
        <div class="stat-tile"><small>SECTEURS PERCÉS</small><strong>${run.stats.sectors}</strong></div>
        <div class="stat-tile"><small>RELIQUES</small><strong>${run.relics.length}</strong></div>
      </div>
      <button class="sz-btn green" id="btn-sum-base">RETOUR À LA BASE DE SURFACE</button>
    `, { hideClose: true });
    $("btn-sum-base").onclick = () => {
      closeModal();
      E.abandonRun();
      setScreen("base");
    };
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
        <button class="sz-btn steel sm" id="sv-exp">EXPORTER</button>
        <button class="sz-btn sm" id="sv-imp">IMPORTER</button>
      </div>
      <div id="sv-msg" class="sub-txt green"></div>
      ${screen !== "base" ? `<button class="sz-btn steel sm" id="sv-to-base">RETOUR BASE DE SURFACE</button>` : ""}
      <button class="sz-btn red sm" id="sv-reset">EFFACER TOUTE PROGRESSION</button>
    `);

    $("sv-exp").onclick = () => {
      const code = E.exportSave();
      $("sv-txt").value = code; $("sv-txt").select();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).catch(() => {});
      $("sv-msg").textContent = "Code copié dans le presse-papiers.";
    };
    $("sv-imp").onclick = () => {
      const ok = E.importSave($("sv-txt").value);
      $("sv-msg").className = "sub-txt " + (ok ? "green" : "red");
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
  // MAIN ANIMATION LOOP & INIT
  // ========================================================================
  function frame(ts) {
    if (!lastFrame) lastFrame = ts;
    const dt = Math.min(0.1, (ts - lastFrame) / 1000);
    lastFrame = ts;

    const run = E.getRun();
    const preview = (screen === "drill" && run && run.status === "drill") ? E.simulateTurn(false) : null;
    R.drawFrame($("world-canvas"), { selectedDeckIdx, selectedCrewUid, preview }, dt);
    requestAnimationFrame(frame);
  }

  function init() {
    E.init();

    // Base controls
    $("btn-start-run").onclick = () => E.startNewRun();
    $("btn-resume-run").onclick = () => {
      const run = E.getRun();
      if (!run) return;
      setScreen(run.status === "drill" ? "drill" : "map");
    };
    $("btn-abandon-run").onclick = () => E.abandonRun();
    $("btn-base-sys").onclick = () => openSystemModal();

    // Map controls
    $("btn-map-rig").onclick = () => openRigQuickModal();
    $("btn-map-relics").onclick = () => openRelicsModal();
    $("btn-map-sys").onclick = () => openSystemModal();

    // Drill HUD controls
    $("btn-relics").onclick = () => openRelicsModal();
    $("btn-crew-info").onclick = () => openCrewModal();
    $("btn-sound").onclick = () => { SZ.Audio.toggle(); renderDrillHUD(); };
    $("btn-sys").onclick = () => openSystemModal();
    $("ds-close").onclick = () => closeDeckSheet();
    $("modal-close").onclick = () => closeModal();

    $("btn-vent-all").onclick = () => {
      const run = E.getRun();
      if (!run) return;
      // Vent the hottest deck automatically (or selected deck if >= 45C)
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

    // Engine event hooks
    E.onEvent((ev, data) => {
      if (ev === "metaChanged") {
        if (screen === "base") renderBaseScreen();
      } else if (ev === "runStarted" || ev === "showMap") {
        setScreen("map");
      } else if (ev === "enterDrill") {
        setScreen("drill");
      } else if (ev === "stateChanged") {
        if (screen === "drill") renderDrillHUD();
        else if (screen === "map") renderMapScreen();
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
