/* ==========================================================================
   RELAIS 09 v2 — Fullscreen Canvas Interaction Controller, Contextual Sheet
   & Tactile Instrument Modals (Zero Scroll / Direct World Touch)
   ========================================================================== */
window.R09 = window.R09 || {};

R09.UI = (function () {
  const E = R09.Engine;
  const D = R09.Data;
  const R = R09.Render;

  let viewMode = "station"; // "station" | "orbit" | "bay"
  let sheetContext = null;  // { kind: "room"|"protocol"|"target"|"bayCell", id }
  let selectedTargetId = "navette";
  let selectedBayCell = null;
  let bayMode = "build";    // "build" | "move"
  let moveSourceCell = null;

  let crankVisualAngle = 0;
  let lastFrame = 0;
  let hudAccum = 0;
  let lastSheetSig = "";
  let modalCleanups = [];

  const $ = (id) => document.getElementById(id);

  function resLbl(k) {
    return k === "energy" ? "Wh" : k === "ti" ? "Ti" : k === "si" ? "Si" : k === "cells" ? "Iso" : k === "data" ? "Ko" : k;
  }

  function costChips(cost, s) {
    if (!cost) return "";
    return Object.entries(cost).map(([k, v]) => {
      const ok = (s.res[k] || 0) >= v;
      return `<span class="cost-chip ${ok ? "ok" : "no"}">${v} ${resLbl(k)}</span>`;
    }).join("");
  }

  function formatDuration(sec) {
    const m = Math.floor(sec / 60), h = Math.floor(m / 60);
    if (h > 0) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
    return `${m}m ${String(Math.floor(sec % 60)).padStart(2, "0")}s`;
  }

  // ========================================================================
  // TOAST FEEDBACK
  // ========================================================================
  function showToast(text, cls = "") {
    const stack = $("toast-stack");
    const el = document.createElement("div");
    el.className = "toast-item " + cls;
    el.textContent = text;
    stack.prepend(el);
    while (stack.children.length > 3) stack.lastChild.remove();
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.35s ease";
      setTimeout(() => el.remove(), 380);
    }, 3600);
  }

  // ========================================================================
  // CONTEXTUAL BOTTOM SHEET
  // ========================================================================
  function openSheet(ctx) {
    sheetContext = ctx;
    renderSheet();
    $("context-sheet").classList.remove("hidden");
  }

  function closeSheet() {
    sheetContext = null;
    $("context-sheet").classList.add("hidden");
  }

  function renderSheet() {
    if (!sheetContext) return;
    const s = E.getState();

    if (sheetContext.kind === "room") {
      renderRoomSheet(sheetContext.id, s);
    } else if (sheetContext.kind === "protocol") {
      renderProtocolSheet(s);
    } else if (sheetContext.kind === "target") {
      renderTargetSheet(sheetContext.id, s);
    } else if (sheetContext.kind === "bayCell") {
      renderBayCellSheet(sheetContext.id, s);
    }
  }

  function renderRoomSheet(roomId, s) {
    const comp = D.COMPARTMENTS.find((c) => c.id === roomId);
    if (!comp) return closeSheet();
    const active = !!s.compartments[roomId];
    const warmOk = s.temp >= comp.minTemp;
    const canRestore = !active && warmOk && E.canAfford(comp.cost);

    $("sheet-dot").className = "status-dot " + (active ? "green" : warmOk ? "" : "cold");
    $("sheet-title").textContent = comp.name.toUpperCase();
    $("sheet-badge").textContent = active ? "EN LIGNE" : warmOk ? "PRÊT" : `REQ. ${comp.minTemp}°C`;

    let html = `<p class="sheet-desc">${comp.desc}</p>`;

    if (!active) {
      html += `
        <div class="cost-row">
          <span class="cost-chip ${warmOk ? "ok" : "no"}">≥ ${comp.minTemp}°C</span>
          ${costChips(comp.cost, s)}
        </div>
        <button class="game-btn ${canRestore ? "green" : ""}" id="sh-restore" ${canRestore ? "" : "disabled"}>
          ${comp.requiresScope ? "CALIBRER & ACTIVER" : "RESTAURER LA SALLE"}
        </button>
      `;
    } else {
      // Quick contextual action for active rooms
      if (roomId === "radar") {
        const free = E.getFreeDrones();
        html += `<button class="game-btn green" id="sh-go-orbit">OUVRIR VUE ORBITE (${free}/${s.drones.count} DRONE LIBRE)</button>`;
      } else if (roomId === "bay") {
        html += `<button class="game-btn green" id="sh-go-bay">ZOOMER DANS LA BAIE 4×4</button>`;
      } else if (roomId === "archive") {
        html += `<button class="game-btn green" id="sh-go-logs">OUVRIR LECTEUR DE BANDES (${E.getDecryptedCount()}/${D.LOGS.length})</button>`;
      } else if (roomId === "core" && s.act >= 4) {
        html += `<button class="game-btn green" id="sh-go-proto">OUVRIR LES PROTOCOLES FINAUX (ACTE IV)</button>`;
      } else if (roomId === "solar") {
        html += `<button class="game-btn steel" id="sh-shutters">${s.breakers.solarShutters ? "FERMER VOLETS SOLAIRES" : "OUVRIR VOLETS SOLAIRES"}</button>`;
      }

      // Room-attached Upgrades
      const ups = D.UPGRADES.filter((u) => u.room === roomId && !s.upgrades[u.id] && s.compartments[u.reqComp]);
      if (ups.length > 0) {
        html += ups.map((u) => {
          const ok = E.canAfford(u.cost);
          return `
            <div class="mini-row">
              <div class="mini-row-info">
                <div class="mini-row-title">${u.name}</div>
                <div class="mini-row-sub">${u.desc}</div>
                <div class="cost-row" style="margin-top:3px;">${costChips(u.cost, s)}</div>
              </div>
              <button class="game-btn" data-up="${u.id}" ${ok ? "" : "disabled"}>POSER</button>
            </div>
          `;
        }).join("");
      }
    }

    $("sheet-body").innerHTML = html;

    const rBtn = $("sh-restore");
    if (rBtn) rBtn.onclick = () => E.restoreCompartment(roomId);
    const oBtn = $("sh-go-orbit");
    if (oBtn) oBtn.onclick = () => { closeSheet(); switchView("orbit"); };
    const bBtn = $("sh-go-bay");
    if (bBtn) bBtn.onclick = () => { closeSheet(); switchView("bay"); };
    const lBtn = $("sh-go-logs");
    if (lBtn) lBtn.onclick = () => { closeSheet(); openTapeDeckModal(); };
    const pBtn = $("sh-go-proto");
    if (pBtn) pBtn.onclick = () => openSheet({ kind: "protocol", id: "protocol" });
    const sBtn = $("sh-shutters");
    if (sBtn) sBtn.onclick = () => E.toggleBreaker("solarShutters");

    $("sheet-body").querySelectorAll("[data-up]").forEach((btn) => {
      btn.onclick = () => E.buyUpgrade(btn.dataset.up);
    });
  }

  function renderProtocolSheet(s) {
    $("sheet-dot").className = "status-dot";
    $("sheet-title").textContent = "PROTOCOLES FINAUX";
    $("sheet-badge").textContent = "ACTE IV";

    $("sheet-body").innerHTML = D.PROTOCOLS.map((p) => {
      const locked = p.requiresFlag && !s.flags[p.requiresFlag];
      const step = s.protocols[p.id] || 0;
      const stage = p.stages[step];
      const done = step >= p.stages.length;
      const ok = !locked && !done && E.canAfford(stage.cost);
      return `
        <div class="mini-row" style="flex-direction:column;align-items:stretch;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="mini-row-title" style="color:var(--amber)">${p.name}</span>
            <span class="sheet-badge">${locked ? "VERROUILLÉ" : `${step}/${p.stages.length}`}</span>
          </div>
          <div class="mini-row-sub">${locked ? p.lockHint : done ? "Complété !" : `${stage.name} — ${p.subtitle}`}</div>
          ${(!locked && !done) ? `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:4px;flex-wrap:wrap;">
              <div class="cost-row">${costChips(stage.cost, s)}</div>
              <button class="game-btn ${stage.interactive ? "green" : ""}" data-proto="${p.id}" ${ok ? "" : "disabled"}>
                ${stage.interactive ? "LANCER FINAL" : "BÂTIR"}
              </button>
            </div>
          ` : ""}
          ${done ? `<button class="game-btn green" style="margin-top:4px;" data-rev="${p.id}">VOIR LE BILAN</button>` : ""}
        </div>
      `;
    }).join("");

    $("sheet-body").querySelectorAll("[data-proto]").forEach((btn) => {
      btn.onclick = () => E.advanceProtocol(btn.dataset.proto);
    });
    $("sheet-body").querySelectorAll("[data-rev]").forEach((btn) => {
      btn.onclick = () => {
        const pr = D.PROTOCOLS.find((x) => x.id === btn.dataset.rev);
        if (pr) openEndingModal(pr);
      };
    });
  }

  function renderTargetSheet(targetId, s) {
    const t = D.TARGETS.find((x) => x.id === targetId);
    if (!t) return closeSheet();
    const ts = s.targetsState[t.id];
    const inWin = E.isTargetInWindow(t.id);
    const free = E.getFreeDrones();
    const eCost = Math.round(t.energyCost * (inWin ? 0.75 : 1.0));
    const canLaunch = free > 0 && s.res.energy >= eCost;

    $("sheet-dot").className = "status-dot " + (ts.beacon ? "green" : inWin ? "green" : "");
    $("sheet-title").textContent = t.name.toUpperCase();
    $("sheet-badge").textContent = `A${t.ring} · ${ts.beacon ? "BALISE" : inWin ? "OPTIMAL" : ts.explored ? "EXPLORÉ" : "NOUVEAU"}`;

    const yieldStr = Object.entries(t.yields).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${resLbl(k)}`).join(" · ");
    const payloadsHtml = D.PAYLOADS.map((pl) => `
      <button class="payload-opt ${s.drones.selectedPayload === pl.id ? "active" : ""}" data-pl="${pl.id}">
        <strong>${pl.name}</strong>${pl.bonus}
      </button>
    `).join("");

    // Pending encounter button if a drone is waiting there
    const pendingM = s.drones.missions.find((m) => m.targetId === t.id && m.encounterPending);

    let beaconHtml = "";
    if (s.upgrades.beacons_tech && ts.explored && !ts.beacon) {
      const okB = E.canAfford(t.beaconCost);
      beaconHtml = `
        <div class="mini-row">
          <div class="mini-row-info">
            <div class="mini-row-title">Balise Autonome</div>
            <div class="cost-row" style="margin-top:2px;">${costChips(t.beaconCost, s)}</div>
          </div>
          <button class="game-btn green" id="sh-beacon" ${okB ? "" : "disabled"}>ANCRER</button>
        </div>
      `;
    } else if (ts.beacon) {
      const br = Object.entries(t.beaconRate).filter(([, v]) => v > 0).map(([k, v]) => `+${v.toFixed(2)} ${resLbl(k)}/s`).join(" · ");
      beaconHtml = `<div class="mini-row"><span class="mini-row-sub green">BALISE ACTIVE : ${br}</span></div>`;
    }

    $("sheet-body").innerHTML = `
      <p class="sheet-desc">${t.desc} <strong style="color:var(--cream)">(${yieldStr})</strong></p>
      ${pendingM ? `<button class="game-btn green" id="sh-enc">OUVRIR RAPPORT DE CONTACT !</button>` : ""}
      <div class="payload-grid">${payloadsHtml}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <div class="cost-row">
          <span class="cost-chip ${s.res.energy >= eCost ? "ok" : "no"}">${eCost} Wh${inWin ? " (-25%)" : ""}</span>
          <span class="cost-chip">~${Math.round(t.flightTime * (inWin ? 0.72 : 1))}s</span>
        </div>
        <button class="game-btn" id="sh-launch" ${canLaunch ? "" : "disabled"}>
          ${free > 0 ? `LANCER (${free}/${s.drones.count})` : "DRONES EN VOL"}
        </button>
      </div>
      ${beaconHtml}
    `;

    $("sheet-body").querySelectorAll("[data-pl]").forEach((b) => { b.onclick = () => E.setPayload(b.dataset.pl); });
    const lBtn = $("sh-launch");
    if (lBtn) lBtn.onclick = () => E.launchDrone(t.id);
    const bBtn = $("sh-beacon");
    if (bBtn) bBtn.onclick = () => E.deployBeacon(t.id);
    const eBtn = $("sh-enc");
    if (eBtn && pendingM) eBtn.onclick = () => openEncounterModal(pendingM, t);
  }

  function renderBayCellSheet(cellIdx, s) {
    const bayStats = E.computeBayStats();
    const slot = s.bay[cellIdx];
    const info = bayStats.cellsInfo[cellIdx];

    $("sheet-dot").className = "status-dot " + (info.damaged || info.overheated ? "red" : slot ? "green" : "off");
    $("sheet-title").textContent = `ALVÉOLE #${cellIdx + 1}`;
    $("sheet-badge").textContent = info.zone === "hull" ? "COQUE EXT." : "NOYAU (+15%)";

    if (slot) {
      const def = E.getModuleDef(slot.id);
      const synHtml = info.synergies.length > 0
        ? info.synergies.map((sy) => `<div class="mini-row-sub ${sy.cls}">• ${sy.text}</div>`).join("")
        : `<div class="mini-row-sub">Aucune synergie adjacente active.</div>`;
      $("sheet-body").innerHTML = `
        <div class="mini-row-title" style="color:var(--amber)">${def.name} (${def.code})</div>
        <p class="sheet-desc">${def.desc}</p>
        <div class="mini-row" style="flex-direction:column;align-items:flex-start;gap:2px;">${synHtml}</div>
        <div style="display:flex;gap:6px;">
          ${info.damaged ? `<button class="game-btn green" style="flex:1" id="sh-bay-rep" ${E.canAfford({ ti: 8, si: 5 }) ? "" : "disabled"}>RÉPARER (8 Ti, 5 Si)</button>` : ""}
          <button class="game-btn red" style="flex:1" id="sh-bay-del">DÉMANTELER (80%)</button>
        </div>
      `;
      const rep = $("sh-bay-rep");
      if (rep) rep.onclick = () => E.repairBayModule(cellIdx);
      $("sh-bay-del").onclick = () => E.dismantleBayModule(cellIdx);
    } else {
      $("sheet-body").innerHTML = `<div class="bay-build-grid">${D.BAY_MODULES.map((m) => {
        const zOk = !m.hullOnly || info.zone === "hull";
        const ok = zOk && E.canAfford(m.cost);
        const costStr = Object.entries(m.cost).map(([k, v]) => `${v}${resLbl(k)}`).join(" ");
        return `
          <button class="bay-mod-btn" data-bmod="${m.id}" ${ok ? "" : "disabled"}>
            <strong>${m.name}</strong>
            <span>${m.desc}</span>
            <span style="color:${ok ? "var(--green)" : "var(--red)"};font-family:var(--font-mono);font-size:9.5px;">${zOk ? costStr : "COQUE REQ."}</span>
          </button>
        `;
      }).join("")}</div>`;
      $("sheet-body").querySelectorAll("[data-bmod]").forEach((btn) => {
        btn.onclick = () => E.placeBayModule(cellIdx, btn.dataset.bmod);
      });
    }
  }

  // ========================================================================
  // VIEW SWITCHING & BOTTOM SWITCH STRIP
  // ========================================================================
  function switchView(next) {
    const s = E.getState();
    if (next === "orbit" && !s.compartments.radar) return;
    if (next === "bay" && !s.compartments.bay) return;
    if (next === "logs") {
      if (!s.flags.coreCalibrated && !s.compartments.archive) return;
      s.badges.logs = false;
      R09.Audio.click(1.05);
      closeSheet();
      openTapeDeckModal();
      return;
    }

    viewMode = next;
    moveSourceCell = null;
    if (next === "orbit") s.badges.orbit = false;
    if (next === "bay") s.badges.bay = false;
    closeSheet();
    R09.Audio.click(1.05);

    document.querySelectorAll(".cam-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewMode);
    });
    updateHUD();
  }

  function renderSwitches(s) {
    const strip = $("switch-strip");
    if (!s.flags.breakersUnlocked) {
      strip.classList.add("hidden");
      return;
    }
    const vis = D.BREAKERS.filter((b) => {
      if (b.unlockAt === "breakers") return true;
      if (b.unlockAt === "act4") return s.act >= 4;
      return !!s.compartments[b.unlockAt];
    });
    strip.classList.remove("hidden");
    strip.innerHTML = vis.map((b) => {
      const on = !!s.breakers[b.id];
      const alert = (b.id === "solarShutters" && on && s.crisis && s.crisis.id === "solar_flare");
      return `
        <button class="rocker-pill ${on ? "is-on" : ""} ${b.cool ? "is-cool" : ""} ${alert ? "is-alert" : ""}" data-bk="${b.id}">
          <span class="rk-led"></span>
          <span>${b.short}</span>
        </button>
      `;
    }).join("");
    strip.querySelectorAll("[data-bk]").forEach((btn) => {
      btn.onclick = () => E.toggleBreaker(btn.dataset.bk);
    });
  }

  // ========================================================================
  // HUD UPDATE (~5Hz)
  // ========================================================================
  function updateHUD() {
    const s = E.getState();
    const orbit = E.getOrbitInfo();
    const rates = E.computeRates();
    const cap = E.getEnergyCap();

    $("hud-act").textContent = ["I", "II", "III", "IV"][s.act - 1] || "IV";
    $("hud-orbit").textContent = (orbit.isDay ? "☀ " : "☾ ") + orbit.remSec + "s";
    $("hud-orbit").style.color = orbit.isDay ? "#e8a33d" : "#79bfd9";
    $("hud-alt").classList.toggle("hidden", s.act < 4);
    $("hud-alt").textContent = `${s.altitude.toFixed(0)} km`;
    $("hud-alt").style.color = s.altitude < 350 ? "#e05240" : "#e5dfd1";

    $("sys-dot").className = "status-dot " + (
      E.isPaused() ? "off"
        : (s.crisis && s.crisis.phase === "active") || s.overheatCooldown > 0 ? "red blink"
        : s.temp >= 10 && s.temp <= 65 ? "green" : ""
    );

    $("btn-speed").textContent = E.getSpeed() + "×";
    $("btn-speed").classList.toggle("on-amber", E.getSpeed() === 2);
    $("btn-pause").textContent = E.isPaused() ? "▶" : "II";
    $("btn-pause").classList.toggle("on-red", E.isPaused());
    $("btn-sound").classList.toggle("on-green", R09.Audio.isEnabled());

    $("val-energy").textContent = `${s.res.energy.toFixed(0)}/${cap}`;
    $("rate-energy").textContent = `${rates.energyNet >= 0 ? "+" : ""}${rates.energyNet.toFixed(1)}`;
    $("rate-energy").style.color = rates.energyNet < -0.05 ? "#e05240" : rates.energyNet > 0.05 ? "#6fcf7f" : "#8c9396";

    const tEl = $("val-temp");
    tEl.textContent = `${s.temp >= 0 ? "+" : ""}${s.temp.toFixed(0)}°`;
    tEl.className = "res-num " + (s.temp < -20 ? "cold" : s.temp > 70 ? "hot" : s.temp >= 10 ? "green" : "amber");
    $("rate-temp").textContent = s.overheatCooldown > 0 ? `SÉCU ${Math.ceil(s.overheatCooldown)}s`
      : `${rates.tempDelta >= 0 ? "+" : ""}${rates.tempDelta.toFixed(1)}°`;

    const showA2 = s.compartments.radar || s.res.ti > 0 || s.res.si > 0;
    $("chip-ti").classList.toggle("hidden", !showA2);
    $("chip-si").classList.toggle("hidden", !showA2);
    $("chip-cells").classList.toggle("hidden", !(s.upgrades.ring_2 || s.res.cells > 0 || s.compartments.bay));
    $("chip-data").classList.toggle("hidden", !(s.compartments.radar || s.res.data > 0));
    $("val-ti").textContent = Math.floor(s.res.ti);
    $("val-si").textContent = Math.floor(s.res.si);
    $("val-cells").textContent = s.res.cells.toFixed(1);
    $("val-data").textContent = Math.floor(s.res.data);

    $("objective-text").textContent = E.getCurrentDirective();

    // Floating Crank FAB (visible on Station view, tucked gently once Bay is active)
    const fab = $("btn-crank-fab");
    fab.classList.toggle("hidden", viewMode !== "station" || !!sheetContext);
    fab.style.opacity = s.compartments.bay ? "0.45" : "1";
    $("crank-lbl").textContent = s.upgrades.dynamo_gear ? "+8 Wh" : "+4 Wh";

    // Crisis Pill
    const cp = $("crisis-pill");
    if (!s.crisis) {
      cp.classList.add("hidden");
    } else {
      const def = D.CRISES.find((c) => c.id === s.crisis.id);
      cp.classList.remove("hidden");
      cp.classList.toggle("warn", s.crisis.phase === "warning");
      $("crisis-title").textContent = (s.crisis.phase === "warning" ? "PRÉ-ALERTE · " : "") + def.name;
      $("crisis-timer").textContent = Math.max(0, Math.ceil(s.crisis.timer)) + "s";
      $("crisis-desc").textContent = s.crisis.phase === "warning" ? def.warnDesc : def.activeDesc;

      const acts = $("crisis-actions");
      if (s.crisis.id === "micrometeors" && s.crisis.phase === "active" && s.crisis.meteorsLeft > 0) {
        acts.innerHTML = `<button class="game-btn red" style="padding:5px 9px;min-height:28px;font-size:10px;" id="cr-laser" ${s.res.energy >= 14 ? "" : "disabled"}>LASER (-14 Wh) · ${s.crisis.meteorsLeft} REST.</button>`;
        const b = $("cr-laser"); if (b) b.onclick = () => E.fireMeteorLaser();
      } else if (s.crisis.id === "mag_storm" && s.crisis.phase === "active") {
        acts.innerHTML = `<button class="game-btn" style="padding:5px 9px;min-height:28px;font-size:10px;" id="cr-mag" ${s.res.data >= 12 ? "" : "disabled"}>FILTRE (-12 Ko)</button>`;
        const b = $("cr-mag"); if (b) b.onclick = () => E.clearMagStorm();
      } else if (s.crisis.id === "solar_flare" && s.breakers.solarShutters) {
        acts.innerHTML = `<button class="game-btn" style="padding:5px 9px;min-height:28px;font-size:10px;" id="cr-shut">FERMER VOLETS</button>`;
        const b = $("cr-shut"); if (b) b.onclick = () => E.toggleBreaker("solarShutters");
      } else {
        acts.innerHTML = "";
      }
    }

    // Bottom camera dock unlock states & badges
    $("cam-orbit").classList.toggle("locked", !s.compartments.radar);
    $("badge-orbit").classList.toggle("hidden", !s.badges.orbit);
    $("cam-bay").classList.toggle("locked", !s.compartments.bay);
    $("badge-bay").classList.toggle("hidden", !s.badges.bay);
    $("cam-logs").classList.toggle("locked", !(s.flags.coreCalibrated || s.compartments.archive));
    $("badge-logs").classList.toggle("hidden", !s.badges.logs);

    renderSwitches(s);

    // Refresh open contextual sheet only when relevant affordability/status actually changed
    if (sheetContext) {
      const sig = [
        sheetContext.kind, sheetContext.id, s.act,
        Math.floor(s.res.energy / 6), Math.floor(s.res.ti / 4), Math.floor(s.res.si / 4),
        Math.floor(s.res.cells), Math.floor(s.res.data / 4), Math.floor(s.temp / 4),
        s.drones.missions.map((m) => m.id + (m.encounterPending ? "!" : "")).join(","),
        sheetContext.kind === "target" ? (E.isTargetInWindow(sheetContext.id) ? "W" : "N") : ""
      ].join("|");
      if (sig !== lastSheetSig) {
        lastSheetSig = sig;
        renderSheet();
      }
    }
  }

  // ========================================================================
  // MODALS (Tape Deck, Oscilloscope, Cascading Signal Aligner, Burn, Ending, System)
  // ========================================================================
  function openModal(title, html, opts = {}) {
    closeModal();
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = html;
    $("modal-close").classList.toggle("hidden", !!opts.hideClose);
    $("modal-backdrop").classList.remove("hidden");
  }

  function closeModal() {
    modalCleanups.forEach((fn) => { try { fn(); } catch (e) {} });
    modalCleanups = [];
    $("modal-backdrop").classList.add("hidden");
    $("modal-body").innerHTML = "";
  }

  function openTapeDeckModal() {
    const s = E.getState();
    const hasDec = !!s.compartments.archive;
    const gridHtml = D.LOGS.map((l) => {
      const st = s.logs[l.id];
      if (!st || !st.discovered) {
        return `<div class="tape-slot unk"><small>BANDE #${l.num}</small><strong>NON LOCALISÉE</strong></div>`;
      }
      if (st.decrypted) {
        return `<button class="tape-slot dec" data-read="${l.id}"><small>#${l.num} · ${l.date}</small><strong>${l.title}</strong></button>`;
      }
      return `<button class="tape-slot enc" data-dec="${l.id}"><small>#${l.num} · CORROMPUE (${l.dataCost} Ko)</small><strong>${l.title}</strong></button>`;
    }).join("");

    openModal(`LECTEUR DE BANDES (${E.getDecryptedCount()}/${D.LOGS.length})`, `
      <p class="sheet-desc">${hasDec ? "Touchez une bande verte pour l'écouter, ou une bande ambre pour reconstruire sa trame." : "Restaurez les Banques Mémoire (bas-gauche) pour décrypter les bandes ambre."}</p>
      <div class="tape-grid">${gridHtml}</div>
    `);

    $("modal-body").querySelectorAll("[data-read]").forEach((btn) => {
      btn.onclick = () => {
        const l = D.LOGS.find((x) => x.id === btn.dataset.read);
        if (!l) return;
        R09.Audio.click(1.1);
        openModal(`BANDE #${l.num} — ${l.title.toUpperCase()}`, `
          <div style="font-family:var(--font-mono);font-size:10px;color:var(--muted);">${l.date} · ${l.author}</div>
          <div class="story-card">${l.body}</div>
          <button class="game-btn steel" id="btn-back-tapes">◀ RETOUR AUX BANDES</button>
        `);
        $("btn-back-tapes").onclick = () => openTapeDeckModal();
      };
    });

    $("modal-body").querySelectorAll("[data-dec]").forEach((btn) => {
      btn.onclick = () => {
        const l = D.LOGS.find((x) => x.id === btn.dataset.dec);
        if (!l) return;
        if (!hasDec) { showToast("Restaurez les Banques Mémoire d'abord.", "amber"); return; }
        if (!E.canAfford({ data: l.dataCost })) { showToast(`Il faut ${l.dataCost} Ko de données.`, "red"); return; }
        openFramePuzzleModal({
          title: `DÉCODAGE — BANDE #${l.num}`,
          puzzle: l.puzzle,
          onSuccess: () => {
            E.completeLogDecryption(l.id);
            openTapeDeckModal();
          }
        });
      };
    });
  }

  function openOscilloscopeModal(opts) {
    const targetF = opts.hard ? 2.6 : 2.1;
    const targetA = opts.hard ? 0.78 : 0.72;
    const targetP = opts.hard ? 2.3 : 1.7;
    let userF = 1.2, userA = 0.45, userP = 0.4, locked = false, raf = null;

    openModal(opts.title || "OSCILLOSCOPE", `
      <p class="sheet-desc">${opts.subtitle || "Alignez l'onde verte sur l'onde ambre."}</p>
      <div class="crt-frame"><canvas id="canvas-scope" width="400" height="150"></canvas></div>
      <div class="slider-lbl"><span>SYNCHRONISATION</span><strong id="sc-sync" class="amber">0%</strong></div>
      <div class="slider-group"><div class="slider-lbl"><span>FRÉQUENCE</span><span id="sc-f">1.20 Hz</span></div><input type="range" class="hw-slider" id="in-f" min="0.8" max="3.5" step="0.05" value="1.2"></div>
      <div class="slider-group"><div class="slider-lbl"><span>AMPLITUDE</span><span id="sc-a">45%</span></div><input type="range" class="hw-slider" id="in-a" min="0.2" max="1.0" step="0.02" value="0.45"></div>
      <div class="slider-group"><div class="slider-lbl"><span>PHASE</span><span id="sc-p">0.40 rad</span></div><input type="range" class="hw-slider" id="in-p" min="0" max="6.2" step="0.1" value="0.4"></div>
      <button class="game-btn green" id="btn-sc-ok" disabled>VERROUILLER (≥ 90%)</button>
    `);

    const cv = $("canvas-scope"), ctx = cv.getContext("2d");
    let anim = 0;
    function syncVal() {
      const df = Math.abs(userF - targetF) / 1.5;
      const da = Math.abs(userA - targetA) / 0.7;
      let dp = Math.abs(userP - targetP) % (Math.PI * 2);
      if (dp > Math.PI) dp = Math.PI * 2 - dp;
      return Math.max(0, Math.min(100, Math.round((1 - (df * 0.42 + da * 0.28 + (dp / Math.PI) * 0.30)) * 100)));
    }
    function loop() {
      anim += 0.04;
      const w = cv.width, h = cv.height;
      ctx.fillStyle = "#070a08"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(111,207,127,0.1)"; ctx.lineWidth = 1;
      for (let x = 0; x <= w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

      ctx.save(); ctx.strokeStyle = "#e8a33d"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.beginPath();
      for (let x = 0; x < w; x += 3) {
        const y = h * 0.5 + Math.sin((x / w) * Math.PI * 2 * targetF + targetP + anim) * (h * 0.38 * targetA);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.restore();

      const sv = syncVal();
      ctx.strokeStyle = sv >= 90 ? "#6fcf7f" : "#89c9a2"; ctx.lineWidth = 2.4; ctx.beginPath();
      for (let x = 0; x < w; x += 3) {
        const y = h * 0.5 + Math.sin((x / w) * Math.PI * 2 * userF + userP + anim) * (h * 0.38 * userA);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      $("sc-sync").textContent = sv + "%";
      $("sc-sync").style.color = sv >= 90 ? "#6fcf7f" : "#e8a33d";
      $("btn-sc-ok").disabled = sv < 90;
      if (!locked) raf = requestAnimationFrame(loop);
    }
    $("in-f").oninput = (e) => { userF = parseFloat(e.target.value); $("sc-f").textContent = userF.toFixed(2) + " Hz"; };
    $("in-a").oninput = (e) => { userA = parseFloat(e.target.value); $("sc-a").textContent = Math.round(userA * 100) + "%"; };
    $("in-p").oninput = (e) => { userP = parseFloat(e.target.value); $("sc-p").textContent = userP.toFixed(2) + " rad"; };
    $("btn-sc-ok").onclick = () => { locked = true; cancelAnimationFrame(raf); closeModal(); if (opts.onSuccess) opts.onSuccess(); };
    raf = requestAnimationFrame(loop);
    modalCleanups.push(() => cancelAnimationFrame(raf));
  }

  function openFramePuzzleModal(opts) {
    const p = opts.puzzle;
    const pos = p.starts.slice();
    const len = 9, targetCol = 4;

    openModal(opts.title || "ALIGNEMENT TRAME", `
      <p class="sheet-desc">Alignez chaque pic sur la colonne <strong>5</strong>. ${p.coupling ? "<span class='amber'>Couplage en cascade : bouger une piste décale aussi la suivante (la dernière est libre).</span>" : ""}</p>
      <div id="fp-box" style="display:flex;flex-direction:column;gap:6px;"></div>
      <div class="slider-lbl"><span>PARITÉ</span><strong id="fp-pct" class="amber">0%</strong></div>
      <button class="game-btn green" id="fp-ok" disabled>VALIDER</button>
    `);

    function drawTracks() {
      let okCount = 0;
      $("fp-box").innerHTML = pos.map((v, idx) => {
        const ok = v === targetCol;
        if (ok) okCount++;
        let cells = "";
        for (let c = 0; c < len; c++) {
          cells += `<div class="frame-cell ${c === targetCol ? "target-col" : ""} ${c === v ? "lit" : ""} ${c === v && ok ? "locked" : ""}">${c === v ? "▲" : c + 1}</div>`;
        }
        return `
          <div class="frame-track">
            <div class="frame-cells">${cells}</div>
            <div class="frame-ctrls">
              <span>PISTE 0${idx + 1} ${ok ? "<strong class='green'>OK</strong>" : ""}</span>
              <div style="display:flex;gap:5px;">
                <button class="pill-btn" data-sh="${idx}:-1">◀ -1</button>
                <button class="pill-btn" data-sh="${idx}:1">+1 ▶</button>
              </div>
            </div>
          </div>
        `;
      }).join("");
      const pct = Math.round((okCount / pos.length) * 100);
      $("fp-pct").textContent = pct + "%";
      $("fp-pct").style.color = pct === 100 ? "#6fcf7f" : "#e8a33d";
      $("fp-ok").disabled = pct < 100;

      $("fp-box").querySelectorAll("[data-sh]").forEach((btn) => {
        btn.onclick = () => {
          const [iS, dS] = btn.dataset.sh.split(":");
          const idx = parseInt(iS, 10), delta = parseInt(dS, 10);
          pos[idx] = (pos[idx] + delta + len) % len;
          if (p.coupling && idx + 1 < pos.length) pos[idx + 1] = (pos[idx + 1] + delta + len) % len;
          R09.Audio.click(1 + idx * 0.08);
          drawTracks();
        };
      });
    }
    $("fp-ok").onclick = () => { closeModal(); if (opts.onSuccess) opts.onSuccess(); };
    drawTracks();
  }

  function openBurnFinaleModal(opts) {
    let thrust = 50, angle = 82;
    openModal("POUSSÉE RÉTROGRADE — RETOUR", `
      <p class="sheet-desc">Calibrez dans le couloir vert : <strong>Poussée 74–82%</strong> et <strong>Angle -6.5° à -5.5°</strong>.</p>
      <div class="story-card" id="br-info" style="font-family:var(--font-mono);font-size:11px;"></div>
      <div class="slider-group"><div class="slider-lbl"><span>POUSSÉE</span><span id="br-t">50%</span></div><input type="range" class="hw-slider" id="in-bt" min="20" max="100" value="50"></div>
      <div class="slider-group"><div class="slider-lbl"><span>ANGLE</span><span id="br-a">-8.2°</span></div><input type="range" class="hw-slider" id="in-ba" min="30" max="90" value="82"></div>
      <button class="game-btn green" id="btn-br-go" disabled>ALLUMER LA TUYÈRE</button>
    `);
    function upd() {
      const ang = -(angle / 10);
      const tOk = thrust >= 74 && thrust <= 82;
      const aOk = ang <= -5.5 && ang >= -6.5;
      $("br-t").textContent = thrust + "%";
      $("br-a").textContent = ang.toFixed(1) + "°";
      $("br-info").innerHTML = `• Poussée : ${tOk ? "<span class='green'>NOMINALE</span>" : "<span class='amber'>HORS FENÊTRE</span>"}\n• Angle : ${aOk ? "<span class='green'>SÉCURISÉ</span>" : "<span class='amber'>HORS COULOIR</span>"}`;
      $("btn-br-go").disabled = !(tOk && aOk);
    }
    $("in-bt").oninput = (e) => { thrust = parseInt(e.target.value, 10); upd(); };
    $("in-ba").oninput = (e) => { angle = parseInt(e.target.value, 10); upd(); };
    $("btn-br-go").onclick = () => { closeModal(); if (opts.onSuccess) opts.onSuccess(); };
    upd();
  }

  function openEncounterModal(mission, target) {
    const enc = target.encounter;
    openModal(enc.title, `
      <div class="story-card">${enc.text}</div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        ${enc.choices.map((c, idx) => `<button class="choice-card" data-ch="${idx}"><strong>${c.label}</strong><span>${c.sub}</span></button>`).join("")}
      </div>
    `, { hideClose: true });
    $("modal-body").querySelectorAll("[data-ch]").forEach((b) => {
      b.onclick = () => { closeModal(); E.resolveEncounter(mission.id, parseInt(b.dataset.ch, 10)); };
    });
  }

  function openEndingModal(proto) {
    const s = E.getState();
    openModal(proto.endingTitle, `
      <div class="story-card">${proto.endingText}</div>
      <div class="stats-grid">
        <div class="stat-box"><small>DURÉE</small><strong>${formatDuration(s.simTime)}</strong></div>
        <div class="stat-box"><small>ORBITES</small><strong>#${s.orbits}</strong></div>
        <div class="stat-box"><small>BANDES</small><strong>${E.getDecryptedCount()}/${D.LOGS.length}</strong></div>
        <div class="stat-box"><small>DRONES</small><strong>${s.stats.droneFlights}</strong></div>
      </div>
      <button class="game-btn green" id="end-rew">REVENIR AVANT LE FINAL (AUTRE FIN)</button>
      <button class="game-btn steel" id="end-free">CONTINUER EN MODE LIBRE</button>
    `);
    $("end-rew").onclick = () => { closeModal(); E.restorePreEnding(); };
    $("end-free").onclick = () => { closeModal(); E.setPaused(false); };
  }

  function openSystemModal() {
    const s = E.getState();
    let armed = false;
    openModal("SYSTÈME & SAUVEGARDE", `
      <div class="stats-grid">
        <div class="stat-box"><small>TEMPS DE VOL</small><strong>${formatDuration(s.simTime)}</strong></div>
        <div class="stat-box"><small>ORBITES</small><strong>#${s.orbits}</strong></div>
        <div class="stat-box"><small>BANDES</small><strong>${E.getDecryptedCount()}/${D.LOGS.length}</strong></div>
        <div class="stat-box"><small>DÉCORS HD</small><strong>${R.getLoadedAssetInfo ? R.getLoadedAssetInfo().loaded.length + "/" + R.getLoadedAssetInfo().total : "0/30"}</strong></div>
      </div>
      <textarea class="save-box" id="sv-area" placeholder="Sauvegarde auto toutes les 5s. Exportez ou collez un code ici..."></textarea>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <button class="game-btn steel" id="sv-exp">EXPORTER</button>
        <button class="game-btn" id="sv-imp">IMPORTER</button>
      </div>
      <div id="sv-msg" class="mini-row-sub green"></div>
      <button class="game-btn red" id="sv-rst">RÉINITIALISER LA PARTIE</button>
    `);
    $("sv-exp").onclick = () => {
      const code = E.exportSaveString();
      $("sv-area").value = code;
      $("sv-area").select();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).catch(() => {});
      $("sv-msg").textContent = "Code copié dans le presse-papiers.";
    };
    $("sv-imp").onclick = () => {
      const ok = E.importSaveString($("sv-area").value);
      $("sv-msg").className = "mini-row-sub " + (ok ? "green" : "hot");
      $("sv-msg").textContent = ok ? "Sauvegarde restaurée !" : "Code invalide.";
      if (ok) updateHUD();
    };
    $("sv-rst").onclick = () => {
      if (!armed) { armed = true; $("sv-rst").textContent = "CONFIRMER EFFACEMENT ?"; return; }
      E.resetCampaign(); closeModal(); switchView("station");
    };
  }

  // ========================================================================
  // DIRECT WORLD CANVAS TAP HANDLER
  // ========================================================================
  function handleCanvasTap(e) {
    const rect = $("game-canvas").getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = R.hitTest(x, y);
    const s = E.getState();

    if (!hit) {
      closeSheet();
      return;
    }

    if (hit.kind === "meteor") {
      if (!E.fireMeteorLaser(hit.cx, hit.cy)) {
        showToast("14 Wh requis pour le laser !", "red");
      }
      return;
    }

    if (hit.kind === "solarWings") {
      if (s.compartments.solar) {
        E.toggleBreaker("solarShutters");
        showToast(s.breakers.solarShutters ? "Volets solaires OUVERTS" : "Volets solaires FERMÉS", "amber");
      } else {
        R09.Audio.click();
        openSheet({ kind: "room", id: "solar" });
      }
      return;
    }

    if (hit.kind === "radarDish") {
      if (s.compartments.radar) switchView("orbit");
      else { R09.Audio.click(); openSheet({ kind: "room", id: "radar" }); }
      return;
    }

    if (hit.kind === "protocolBay") {
      R09.Audio.click();
      openSheet({ kind: "protocol", id: "protocol" });
      return;
    }

    if (hit.kind === "room") {
      // Early Act I: tapping Core directly cranks the dynamo for instant tactile joy!
      if (hit.id === "core" && !s.flags.breakersUnlocked) {
        triggerCrankAction();
        return;
      }
      R09.Audio.click(1.05);
      openSheet({ kind: "room", id: hit.id });
      return;
    }

    if (hit.kind === "target") {
      selectedTargetId = hit.id;
      R09.Audio.ping();
      openSheet({ kind: "target", id: hit.id });
      return;
    }

    if (hit.kind === "bayMoveToggle") {
      bayMode = bayMode === "build" ? "move" : "build";
      moveSourceCell = null;
      R09.Audio.click();
      closeSheet();
      showToast(bayMode === "move" ? "Touchez un module puis sa destination." : "Mode Construction / Inspection", "amber");
      return;
    }

    if (hit.kind === "bayCell") {
      const idx = hit.id;
      if (bayMode === "move") {
        if (moveSourceCell === null) {
          if (s.bay[idx]) { moveSourceCell = idx; selectedBayCell = idx; R09.Audio.click(1.1); }
        } else {
          if (moveSourceCell !== idx) {
            if (!E.moveBayModule(moveSourceCell, idx)) {
              R09.Audio.alertBeep();
              showToast("Placement impossible (Solaires/Radiateurs = COQUE).", "red");
            }
          }
          moveSourceCell = null;
          selectedBayCell = idx;
        }
      } else {
        selectedBayCell = idx;
        R09.Audio.click(1.05);
        openSheet({ kind: "bayCell", id: idx });
      }
    }
  }

  function triggerCrankAction() {
    if (E.crankDynamo()) {
      crankVisualAngle += 75;
      const arm = $("crank-arm");
      if (arm) arm.setAttribute("transform", `rotate(${crankVisualAngle} 28 28)`);
    }
  }

  // ========================================================================
  // MAIN ANIMATION LOOP
  // ========================================================================
  function frame(ts) {
    if (!lastFrame) lastFrame = ts;
    const rawDt = Math.min(0.25, (ts - lastFrame) / 1000);
    lastFrame = ts;

    E.tick(rawDt);

    R.drawFrame($("game-canvas"), viewMode, {
      selectedRoomId: sheetContext && sheetContext.kind === "room" ? sheetContext.id : (sheetContext && sheetContext.kind === "protocol" ? "protocol" : null),
      selectedTargetId,
      selectedBayCell,
      moveSourceCell,
      bayMode
    }, rawDt);

    hudAccum += rawDt;
    if (hudAccum >= 0.16) {
      hudAccum = 0;
      updateHUD();
    }

    requestAnimationFrame(frame);
  }

  function init() {
    E.init();

    $("btn-speed").onclick = () => { E.toggleSpeed(); updateHUD(); };
    $("btn-pause").onclick = () => { E.togglePause(); updateHUD(); };
    $("btn-sound").onclick = () => { R09.Audio.toggle(); updateHUD(); };
    $("btn-menu").onclick = () => openSystemModal();
    $("sheet-close").onclick = () => closeSheet();
    $("modal-close").onclick = () => closeModal();
    $("btn-crank-fab").onclick = () => triggerCrankAction();

    document.querySelectorAll(".cam-btn").forEach((btn) => {
      btn.onclick = () => switchView(btn.dataset.view);
    });

    $("game-canvas").addEventListener("click", handleCanvasTap);

    E.onEvent((ev, payload) => {
      if (ev === "stateChanged") {
        updateHUD();
        if (sheetContext) renderSheet();
      } else if (ev === "toast") {
        showToast(payload.text, payload.cls);
      } else if (ev === "fx") {
        R.triggerFX(payload);
      } else if (ev === "openOscilloscope") {
        openOscilloscopeModal(payload);
      } else if (ev === "openFramePuzzle") {
        openFramePuzzleModal(payload);
      } else if (ev === "openEncounter") {
        openEncounterModal(payload.mission, payload.target);
      } else if (ev === "openBurnFinale") {
        openBurnFinaleModal(payload);
      } else if (ev === "openEnding") {
        openEndingModal(payload);
      }
    });

    updateHUD();
    requestAnimationFrame(frame);
  }

  document.addEventListener("DOMContentLoaded", init);
  return { switchView };
})();
