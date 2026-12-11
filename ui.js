/* ==========================================================================
   RELAIS 09 — UI Controller, Throttled DOM Sync & Interactive Modals
   ========================================================================== */
window.R09 = window.R09 || {};

R09.UI = (function () {
  const E = R09.Engine;
  const D = R09.Data;
  const R = R09.Render;

  let activeTab = "station";
  let selectedTargetId = "navette";
  let selectedBayCell = 0;
  let bayMode = "build"; // "build" | "move"
  let moveSourceCell = null;

  let lastFrameTime = 0;
  let uiAccum = 0;
  let lastAffordSig = "";
  let modalCleanups = [];

  const $ = (id) => document.getElementById(id);

  // ========================================================================
  // HELPERS
  // ========================================================================
  function resLabel(k) {
    return k === "energy" ? "Wh"
      : k === "ti" ? "Ti"
      : k === "si" ? "Si"
      : k === "cells" ? "Iso"
      : k === "data" ? "Ko" : k;
  }

  function renderCostPills(cost, state) {
    if (!cost) return "";
    return Object.entries(cost).map(([k, v]) => {
      const have = state.res[k] || 0;
      const cls = have >= v ? "ok" : "missing";
      return `<span class="cost-pill ${cls}">${v} ${resLabel(k)}</span>`;
    }).join("");
  }

  function formatDuration(sec) {
    const m = Math.floor(sec / 60);
    const h = Math.floor(m / 60);
    const remM = m % 60;
    const remS = Math.floor(sec % 60);
    if (h > 0) return `${h}h ${String(remM).padStart(2, "0")}m`;
    return `${remM}m ${String(remS).padStart(2, "0")}s`;
  }

  // ========================================================================
  // MODAL FRAMEWORK
  // ========================================================================
  function openModal(title, htmlContent, opts = {}) {
    closeModal();
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = htmlContent;
    $("modal-close").classList.toggle("hidden", !!opts.hideClose);
    $("modal-backdrop").classList.remove("hidden");
  }

  function closeModal() {
    modalCleanups.forEach((fn) => { try { fn(); } catch (e) {} });
    modalCleanups = [];
    $("modal-backdrop").classList.add("hidden");
    $("modal-body").innerHTML = "";
  }

  // ========================================================================
  // TAB SWITCHING
  // ========================================================================
  function switchTab(tab) {
    const s = E.getState();
    if (tab === "radar" && !s.compartments.radar) return;
    if (tab === "bay" && !s.compartments.bay) return;
    if (tab === "logs" && !s.flags.coreCalibrated && !s.compartments.archive) return;

    activeTab = tab;
    if (s.badges[tab]) s.badges[tab] = false;
    R09.Audio.click(1.05);

    document.querySelectorAll(".tab-panel").forEach((el) => {
      el.classList.toggle("active", el.id === "panel-" + tab);
    });
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    });

    $("viewport").scrollTop = 0;
    fullRender();
  }

  // ========================================================================
  // FAST TELEMETRY UPDATE (~5Hz, ZERO BUTTON REBUILDS)
  // ========================================================================
  function updateTelemetryOnly() {
    const s = E.getState();
    const orbit = E.getOrbitInfo();
    const rates = E.computeRates();
    const cap = E.getEnergyCap();

    // Top Header
    $("act-badge").textContent = "ACTE " + (["I", "II", "III", "IV"][s.act - 1] || "IV");
    $("orbit-phase-label").textContent = orbit.isDay ? "ENSOLEILLÉ" : "ÉCLIPSE";
    $("orbit-phase-label").style.color = orbit.isDay ? "#E8A33D" : "#75B4CF";
    $("orbit-timer").textContent = (orbit.isDay ? "NUIT DANS " : "JOUR DANS ") + orbit.remSec + "s";
    $("orbit-alt-label").textContent = `ALT ${s.altitude.toFixed(1)} km`;
    $("orbit-alt-label").style.color = s.altitude < 350 ? "#D94A38" : "#CFC9B8";
    $("orbit-num-label").textContent = `ORB #${String(s.orbits).padStart(3, "0")}`;

    // System LED
    const sysLed = $("sys-led");
    sysLed.className = "led " + (
      E.isPaused() ? "led-off"
        : (s.crisis && s.crisis.phase === "active") || s.overheatCooldown > 0 ? "led-red blink"
        : s.temp >= 10 && s.temp <= 65 ? "led-green" : "led-amber"
    );

    // Controls active states
    $("btn-speed").textContent = E.getSpeed() + "X";
    $("btn-speed").classList.toggle("active-amber", E.getSpeed() === 2);
    $("btn-pause").textContent = E.isPaused() ? "▶" : "II";
    $("btn-pause").classList.toggle("active-red", E.isPaused());
    $("btn-sound").classList.toggle("active-green", R09.Audio.isEnabled());

    // Resources bar
    $("val-energy").innerHTML = `${s.res.energy.toFixed(1)}<small>/${cap}</small>`;
    const eSign = rates.energyNet >= 0 ? "+" : "";
    $("rate-energy").textContent = `${eSign}${rates.energyNet.toFixed(1)}/s`;
    $("rate-energy").style.color = rates.energyNet < -0.05 ? "#D94A38" : rates.energyNet > 0.05 ? "#6FCF7F" : "#848073";

    const tEl = $("val-temp");
    tEl.textContent = `${s.temp >= 0 ? "+" : ""}${s.temp.toFixed(1)}°C`;
    tEl.className = "tele-val " + (s.temp < -20 ? "cold" : s.temp > 70 ? "hot" : s.temp >= 10 ? "green" : "amber");
    const tLabel = s.overheatCooldown > 0
      ? `SÉCU ${Math.ceil(s.overheatCooldown)}s`
      : s.temp < -20 ? "GEL"
      : s.temp < 10 ? "FROID"
      : s.temp <= 55 ? "NOMINAL"
      : s.temp <= 75 ? "CHAUD" : "CRITIQUE";
    $("rate-temp").textContent = `${tLabel} (${rates.tempDelta >= 0 ? "+" : ""}${rates.tempDelta.toFixed(1)}°)`;

    const showAct2Res = s.compartments.radar || s.res.ti > 0 || s.res.si > 0;
    $("tele-ti").classList.toggle("hidden", !showAct2Res);
    $("tele-si").classList.toggle("hidden", !showAct2Res);
    $("tele-cells").classList.toggle("hidden", !(s.upgrades.ring_2 || s.res.cells > 0 || s.compartments.bay));
    $("tele-data").classList.toggle("hidden", !(s.compartments.radar || s.res.data > 0));

    if (showAct2Res) {
      $("val-ti").textContent = Math.floor(s.res.ti);
      $("rate-ti").textContent = `+${rates.tiRate.toFixed(2)}/s`;
      $("val-si").textContent = Math.floor(s.res.si);
      $("rate-si").textContent = `+${rates.siRate.toFixed(2)}/s`;
    }
    $("val-cells").textContent = s.res.cells.toFixed(1);
    const cMin = rates.cellsRate * 60;
    $("rate-cells").textContent = `${cMin >= 0 ? "+" : ""}${cMin.toFixed(1)}/m`;
    $("val-data").textContent = Math.floor(s.res.data);
    $("rate-data").textContent = `+${rates.dataRate.toFixed(2)}/s`;

    // Dynamo cooldown fill
    const cd = E.getDynamoCooldown();
    $("dynamo-cd-bar").style.transform = `scaleX(${1 - Math.min(1, cd / 0.28)})`;
    $("dynamo-sub").textContent = s.upgrades.dynamo_gear ? "+8.0 Wh // +0.5°C" : "+4.0 Wh // +0.5°C";

    // Analog Gauges (SVG light update)
    if (activeTab === "station") {
      R.renderGauges($("svg-gauge-energy"), $("svg-gauge-temp"), s, cap);
      $("station-status-tag").textContent = s.overheatCooldown > 0
        ? "COUPURE THERM."
        : s.temp < -20 ? "VEILLE FROIDE"
        : s.temp < 10 ? "DÉGIVRAGE"
        : "OPÉRATIONNEL";
      $("breaker-load-tag").textContent = `CONSO ${rates.energyOut.toFixed(1)} Wh/s`;
      $("directive-text").textContent = E.getCurrentDirective();
    }

    // Crisis Banner timer & visibility
    renderCrisisBanner(s);

    // Update Radar transfer window tag & drone progress bars smoothly
    if (activeTab === "radar") {
      const inWin = selectedTargetId && E.isTargetInWindow(selectedTargetId);
      $("radar-window-tag").textContent = inWin ? "FENÊTRE: OPTIMALE" : "FENÊTRE: STANDARD";
      $("radar-window-tag").style.color = inWin ? "#6FCF7F" : "#848073";
      updateDroneBars(s);
    }

    // Bottom Nav unlock states & LEDs
    $("nav-radar").classList.toggle("locked", !s.compartments.radar);
    $("nav-radar").classList.toggle("has-badge", !!s.badges.radar);
    $("nav-bay").classList.toggle("locked", !s.compartments.bay);
    $("nav-bay").classList.toggle("has-badge", !!s.badges.bay);
    const logsOpen = s.flags.coreCalibrated || s.compartments.archive;
    $("nav-logs").classList.toggle("locked", !logsOpen);
    $("nav-logs").classList.toggle("has-badge", !!s.badges.logs);

    // Check if affordability or temperature thresholds changed so buttons refresh cleanly
    const compSig = D.COMPARTMENTS.map((c) =>
      (s.compartments[c.id] ? "2" : (s.temp >= c.minTemp && E.canAfford(c.cost) ? "1" : "0"))
    ).join("");
    const upSig = D.UPGRADES.map((u) =>
      (s.upgrades[u.id] ? "2" : (E.canAfford(u.cost) ? "1" : "0"))
    ).join("");
    const protoSig = D.PROTOCOLS.map((p) => {
      const st = s.protocols[p.id] || 0;
      const stage = p.stages[st];
      return st + (stage && E.canAfford(stage.cost) ? "y" : "n");
    }).join("");
    const radarWinSig = activeTab === "radar" && selectedTargetId ? (E.isTargetInWindow(selectedTargetId) ? "W" : "N") : "";
    const sig = [
      s.act,
      compSig,
      upSig,
      protoSig,
      radarWinSig,
      Math.floor(s.res.energy / 14),
      Math.floor(s.res.ti / 8),
      Math.floor(s.res.si / 8),
      Math.floor(s.res.cells),
      Math.floor(s.res.data / 6),
      s.drones.missions.map((m) => m.id + (m.encounterPending ? "!" : "")).join(","),
      s.crisis ? s.crisis.phase + s.crisis.meteorsLeft : "none",
      s.console.length
    ].join("|");
    if (sig !== lastAffordSig) {
      lastAffordSig = sig;
      fullRender();
    }
  }

  function renderCrisisBanner(s) {
    const banner = $("crisis-banner");
    if (!s.crisis) {
      banner.classList.add("hidden");
      return;
    }
    const def = D.CRISES.find((c) => c.id === s.crisis.id);
    banner.classList.remove("hidden");
    banner.classList.toggle("warning-only", s.crisis.phase === "warning");

    $("crisis-title").textContent = (s.crisis.phase === "warning" ? "PRÉ-ALERTE — " : "ALERTE — ") + def.name;
    $("crisis-timer").textContent = Math.max(0, Math.ceil(s.crisis.timer)) + "s";
    $("crisis-desc").textContent = s.crisis.phase === "warning" ? def.warnDesc : def.activeDesc;

    const actEl = $("crisis-actions");
    if (s.crisis.id === "micrometeors" && s.crisis.phase === "active" && s.crisis.meteorsLeft > 0) {
      const canFire = s.res.energy >= 14;
      actEl.innerHTML = `<button class="action-btn red" id="btn-crisis-laser" ${canFire ? "" : "disabled"}>LASER DE POINTAGE (-14 Wh) — ${s.crisis.meteorsLeft} REST.</button>`;
      const b = $("btn-crisis-laser");
      if (b) b.onclick = () => E.fireMeteorLaser();
    } else if (s.crisis.id === "mag_storm" && s.crisis.phase === "active") {
      const canFilter = s.res.data >= 12;
      actEl.innerHTML = `<button class="action-btn" id="btn-crisis-filter" ${canFilter ? "" : "disabled"}>APPLIQUER FILTRE DE PHASE (-12 Ko)</button>`;
      const b = $("btn-crisis-filter");
      if (b) b.onclick = () => E.clearMagStorm();
    } else if (s.crisis.id === "solar_flare" && s.breakers.solarShutters) {
      actEl.innerHTML = `<button class="action-btn" id="btn-crisis-shutter">FERMER VOLETS SOLAIRES</button>`;
      const b = $("btn-crisis-shutter");
      if (b) b.onclick = () => E.toggleBreaker("solarShutters");
    } else {
      actEl.innerHTML = "";
    }
  }

  function updateDroneBars(s) {
    s.drones.missions.forEach((m) => {
      const bar = document.getElementById("dbar-" + m.id);
      const lbl = document.getElementById("dlbl-" + m.id);
      if (bar) {
        const pct = Math.min(100, (m.elapsed / (m.totalTime || 1)) * 100);
        bar.style.width = pct.toFixed(1) + "%";
      }
      if (lbl) {
        const rem = Math.max(0, Math.ceil(m.totalTime - m.elapsed));
        lbl.textContent = m.encounterPending ? "CONTACT EN ATTENTE !" : (rem + "s");
      }
    });
  }

  // ========================================================================
  // STRUCTURAL RENDERERS PER TAB
  // ========================================================================
  function fullRender() {
    const s = E.getState();
    if (activeTab === "station") renderStationTab(s);
    else if (activeTab === "radar") renderRadarTab(s);
    else if (activeTab === "bay") renderBayTab(s);
    else if (activeTab === "logs") renderLogsTab(s);
  }

  function renderStationTab(s) {
    // 1. Breakers
    const showBreakers = s.flags.breakersUnlocked;
    $("box-breakers").classList.toggle("hidden", !showBreakers);
    if (showBreakers) {
      const grid = $("breakers-grid");
      const visibleBreakers = D.BREAKERS.filter((b) => {
        if (b.unlockAt === "breakers") return true;
        if (b.unlockAt === "act4") return s.act >= 4;
        return !!s.compartments[b.unlockAt];
      });
      grid.innerHTML = visibleBreakers.map((b) => {
        const isOn = !!s.breakers[b.id];
        const alertClass = (b.id === "solarShutters" && isOn && s.crisis && s.crisis.id === "solar_flare") ? "is-alert" : "";
        return `
          <div class="breaker-card ${isOn ? "is-on" : ""} ${alertClass}" data-breaker="${b.id}">
            <div class="breaker-top">
              <span class="breaker-name">${b.name}</span>
              <span class="rocker"><span class="rocker-knob"></span></span>
            </div>
            <div class="breaker-meta">${b.energyDraw > 0 ? `-${b.energyDraw.toFixed(1)} Wh/s // ` : ""}${b.desc}</div>
          </div>
        `;
      }).join("");
      grid.querySelectorAll(".breaker-card").forEach((el) => {
        el.onclick = () => E.toggleBreaker(el.dataset.breaker);
      });
    }

    // 2. Schematic & Compartments
    $("box-schematic").classList.toggle("hidden", !showBreakers);
    if (showBreakers) {
      R.renderStationSVG($("svg-station"), s);
      const doneCount = Object.values(s.compartments).filter(Boolean).length;
      $("comp-progress-tag").textContent = `${doneCount}/${D.COMPARTMENTS.length} ACTIFS`;

      const list = $("compartments-list");
      // Show active + next available compartments progressively so screen stays clean
      const visibleComps = D.COMPARTMENTS.filter((c, idx) => {
        if (s.compartments[c.id]) return true;
        if (idx === 0) return true;
        const prev = D.COMPARTMENTS[idx - 1];
        return !!s.compartments[prev.id];
      });

      list.innerHTML = visibleComps.map((c) => {
        const done = !!s.compartments[c.id];
        const warmOk = s.temp >= c.minTemp;
        const canBuy = !done && warmOk && E.canAfford(c.cost);
        return `
          <div class="item-card ${done ? "done" : ""}">
            <div class="item-head">
              <span class="item-title">
                <span class="led ${done ? "led-green" : warmOk ? "led-amber" : "led-off"}"></span>
                ${c.code} · ${c.name}
              </span>
              <span class="item-status ${done ? "ok" : warmOk ? "" : "cold"}">
                ${done ? "EN LIGNE" : warmOk ? "PRÊT" : `REQ. ${c.minTemp}°C`}
              </span>
            </div>
            <p class="item-desc">${c.desc}</p>
            ${done ? "" : `
              <div class="item-foot">
                <div class="cost-pills">
                  <span class="cost-pill ${warmOk ? "ok" : "missing"}">≥ ${c.minTemp}°C</span>
                  ${renderCostPills(c.cost, s)}
                </div>
                <button class="action-btn" data-comp="${c.id}" ${canBuy ? "" : "disabled"}>
                  ${c.requiresScope ? "CALIBRER & ACTIVER" : "RESTAURER"}
                </button>
              </div>
            `}
          </div>
        `;
      }).join("");
      list.querySelectorAll("[data-comp]").forEach((btn) => {
        btn.onclick = () => E.restoreCompartment(btn.dataset.comp);
      });
    }

    // 3. Engineering Upgrades
    const availUpgrades = D.UPGRADES.filter((u) => !s.upgrades[u.id] && s.compartments[u.reqComp]);
    $("box-upgrades").classList.toggle("hidden", availUpgrades.length === 0);
    if (availUpgrades.length > 0) {
      const uList = $("upgrades-list");
      uList.innerHTML = availUpgrades.map((u) => {
        const canBuy = E.canAfford(u.cost);
        return `
          <div class="item-card">
            <div class="item-head">
              <span class="item-title">${u.name}</span>
            </div>
            <p class="item-desc">${u.desc}</p>
            <div class="item-foot">
              <div class="cost-pills">${renderCostPills(u.cost, s)}</div>
              <button class="action-btn" data-up="${u.id}" ${canBuy ? "" : "disabled"}>INSTALLER</button>
            </div>
          </div>
        `;
      }).join("");
      uList.querySelectorAll("[data-up]").forEach((btn) => {
        btn.onclick = () => E.buyUpgrade(btn.dataset.up);
      });
    }

    // 4. Act IV Final Protocols
    $("box-protocol").classList.toggle("hidden", s.act < 4);
    if (s.act >= 4) {
      const pList = $("protocol-list");
      pList.innerHTML = D.PROTOCOLS.map((p) => {
        const locked = p.requiresFlag && !s.flags[p.requiresFlag];
        const step = s.protocols[p.id] || 0;
        const stage = p.stages[step];
        const done = step >= p.stages.length;
        const canAdv = !locked && !done && E.canAfford(stage.cost);
        return `
          <div class="item-card ${done ? "done" : ""}">
            <div class="item-head">
              <span class="item-title">${p.name}</span>
              <span class="item-status ${done ? "ok" : ""}">${locked ? "VERROUILLÉ" : `${step}/${p.stages.length}`}</span>
            </div>
            <div class="dim-text" style="color:var(--amber);font-family:var(--font-mono);font-size:10.5px;">${p.subtitle}</div>
            <p class="item-desc">${locked ? p.lockHint : p.desc}</p>
            ${(!locked && !done) ? `
              <div class="dim-text" style="color:var(--cream);font-family:var(--font-mono);font-size:11px;margin-top:4px;">Étape : ${stage.name}</div>
              <div class="item-foot">
                <div class="cost-pills">${renderCostPills(stage.cost, s)}</div>
                <button class="action-btn ${stage.interactive ? "green" : ""}" data-proto="${p.id}" ${canAdv ? "" : "disabled"}>
                  ${stage.interactive ? "LANCER SÉQUENCE FINALE" : "CONSTRUIRE"}
                </button>
              </div>
            ` : ""}
            ${done ? `<button class="action-btn green" data-review="${p.id}">RELIRE LE BILAN DE FIN</button>` : ""}
          </div>
        `;
      }).join("");
      pList.querySelectorAll("[data-proto]").forEach((btn) => {
        btn.onclick = () => E.advanceProtocol(btn.dataset.proto);
      });
      pList.querySelectorAll("[data-review]").forEach((btn) => {
        btn.onclick = () => {
          const pr = D.PROTOCOLS.find((x) => x.id === btn.dataset.review);
          if (pr) openEndingModal(pr);
        };
      });
    }

    // 5. Console Ticker
    $("console-feed").innerHTML = s.console.slice(0, 18).map((line) =>
      `<div class="console-line ${line.cls}"><span class="ts">[${line.ts}]</span>${line.text}</div>`
    ).join("");
  }

  // ========================================================================
  // TAB 2: RADAR & DRONES
  // ========================================================================
  function renderRadarTab(s) {
    const visible = E.getVisibleTargets();
    if (!visible.some((t) => t.id === selectedTargetId) && visible.length > 0) {
      selectedTargetId = visible[0].id;
    }

    const free = E.getFreeDrones();
    $("drone-count-tag").textContent = `${free}/${s.drones.count} LIBRE(S)`;

    // Selected Target Inspector
    const target = visible.find((t) => t.id === selectedTargetId);
    if (target) {
      const ts = s.targetsState[target.id];
      const inWin = E.isTargetInWindow(target.id);
      const eCost = Math.round(target.energyCost * (inWin ? 0.75 : 1.0));
      const canLaunch = free > 0 && s.res.energy >= eCost;

      $("target-name").textContent = target.name.toUpperCase();
      $("target-ring").textContent = `ANNEAU ${target.ring} · ${ts.beacon ? "BALISÉ" : ts.explored ? "EXPLORÉ" : "INCONNU"}`;

      const yieldText = Object.entries(target.yields)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `${v} ${resLabel(k)}`)
        .join(" · ");

      const payloadHtml = D.PAYLOADS.map((pl) => `
        <button class="payload-btn ${s.drones.selectedPayload === pl.id ? "selected" : ""}" data-payload="${pl.id}">
          <strong>${pl.name}</strong>${pl.bonus}
        </button>
      `).join("");

      let beaconHtml = "";
      if (s.upgrades.beacons_tech && ts.explored && !ts.beacon) {
        const canB = E.canAfford(target.beaconCost);
        const bRates = Object.entries(target.beaconRate)
          .filter(([, v]) => v > 0)
          .map(([k, v]) => `+${v.toFixed(2)} ${resLabel(k)}/s`).join(" ");
        beaconHtml = `
          <div class="item-card" style="margin-top:8px;">
            <div class="item-head">
              <span class="item-title">DÉPLOYER BALISE AUTONOME</span>
              <span class="item-status ok">AUTO</span>
            </div>
            <p class="item-desc">Flux continu : ${bRates}</p>
            <div class="item-foot">
              <div class="cost-pills">${renderCostPills(target.beaconCost, s)}</div>
              <button class="action-btn green" id="btn-deploy-beacon" ${canB ? "" : "disabled"}>ANCRER BALISE</button>
            </div>
          </div>
        `;
      } else if (ts.beacon) {
        const bRates = Object.entries(target.beaconRate)
          .filter(([, v]) => v > 0)
          .map(([k, v]) => `+${v.toFixed(2)} ${resLabel(k)}/s`).join(" · ");
        beaconHtml = `<div class="synergy-list"><span class="syn-pos">BALISE ACTIVE : ${bRates}</span></div>`;
      }

      $("target-details").innerHTML = `
        <p class="item-desc">${target.desc}</p>
        <div class="dim-text" style="font-family:var(--font-mono);font-size:10.5px;">Récolte de base : <strong style="color:var(--cream)">${yieldText}</strong></div>
        <div class="payload-row">${payloadHtml}</div>
        <div class="item-foot">
          <div class="cost-pills">
            <span class="cost-pill ${s.res.energy >= eCost ? "ok" : "missing"}">${eCost} Wh ${inWin ? "(-25%)" : ""}</span>
            <span class="cost-pill">~${Math.round(target.flightTime * (inWin ? 0.72 : 1))}s</span>
          </div>
          <button class="action-btn" id="btn-launch-drone" ${canLaunch ? "" : "disabled"}>
            ${free > 0 ? "LANCER DRONE" : "HANGAR VIDE"}
          </button>
        </div>
        ${beaconHtml}
      `;

      $("target-details").querySelectorAll("[data-payload]").forEach((btn) => {
        btn.onclick = () => E.setPayload(btn.dataset.payload);
      });
      const lBtn = $("btn-launch-drone");
      if (lBtn) lBtn.onclick = () => E.launchDrone(target.id);
      const bBtn = $("btn-deploy-beacon");
      if (bBtn) bBtn.onclick = () => E.deployBeacon(target.id);
    }

    // Active Drone Missions
    const mList = $("drone-missions-list");
    if (s.drones.missions.length === 0) {
      mList.innerHTML = `<div class="dim-text">Aucun drone en vol. Tous les appareils sont arrimés au hangar.</div>`;
    } else {
      mList.innerHTML = s.drones.missions.map((m) => {
        const t = D.TARGETS.find((x) => x.id === m.targetId);
        const pct = Math.min(100, (m.elapsed / (m.totalTime || 1)) * 100);
        return `
          <div class="drone-row">
            <div class="drone-row-top">
              <span style="color:var(--amber)">DRN-0${m.droneNum} → ${t ? t.name : m.targetId}</span>
              <span id="dlbl-${m.id}">${m.encounterPending ? "CONTACT !" : Math.ceil(m.totalTime - m.elapsed) + "s"}</span>
            </div>
            <div class="progress-track"><div class="progress-fill ${m.encounterPending ? "green" : ""}" id="dbar-${m.id}" style="width:${pct.toFixed(1)}%"></div></div>
            ${m.encounterPending ? `<button class="action-btn green" style="margin-top:6px;width:100%" data-enc="${m.id}">OUVRIR RAPPORT DE CONTACT</button>` : ""}
          </div>
        `;
      }).join("");
      mList.querySelectorAll("[data-enc]").forEach((btn) => {
        btn.onclick = () => {
          const m = s.drones.missions.find((x) => x.id === btn.dataset.enc);
          const t = m && D.TARGETS.find((x) => x.id === m.targetId);
          if (m && t) openEncounterModal(m, t);
        };
      });
    }

    // Quick Targets List
    const qList = $("radar-targets-quick");
    qList.innerHTML = visible.map((t) => {
      const ts = s.targetsState[t.id];
      const inWin = E.isTargetInWindow(t.id);
      return `
        <button class="quick-target-btn ${t.id === selectedTargetId ? "selected" : ""} ${inWin ? "in-window" : ""}" data-qt="${t.id}">
          <span class="qt-name">${t.name}</span>
          <span class="qt-sub">A${t.ring} · ${ts.beacon ? "BALISE OK" : ts.explored ? "Exploré" : "Nouveau"}${inWin ? " · OPTIMAL" : ""}</span>
        </button>
      `;
    }).join("");
    qList.querySelectorAll("[data-qt]").forEach((btn) => {
      btn.onclick = () => {
        selectedTargetId = btn.dataset.qt;
        R09.Audio.click(1.1);
        renderRadarTab(E.getState());
      };
    });
  }

  // ========================================================================
  // TAB 3: 4x4 MODULAR BAY
  // ========================================================================
  function renderBayTab(s) {
    const bayStats = E.computeBayStats();
    const agg = bayStats.agg;

    $("bay-summary-tag").textContent = `${agg.occupiedCount}/16 OCCUPÉS`;
    $("bay-mode-build").classList.toggle("active", bayMode === "build");
    $("bay-mode-move").classList.toggle("active", bayMode === "move");

    $("bay-metrics-strip").innerHTML = `
      <div class="bay-metric"><span>BILAN ÉNERGIE</span><strong style="color:var(--amber)">+${agg.energyDay.toFixed(1)} / -${agg.energyUse.toFixed(1)}</strong></div>
      <div class="bay-metric"><span>FLUX THERMIQUE</span><strong style="color:${agg.heatNet > 0.6 ? "var(--red)" : "var(--green)"}">${agg.heatNet >= 0 ? "+" : ""}${agg.heatNet.toFixed(1)}°C/s</strong></div>
      <div class="bay-metric"><span>PRODUCTION</span><strong style="color:var(--cream)">${agg.tiRate.toFixed(2)}Ti · ${agg.siRate.toFixed(2)}Si</strong></div>
    `;

    // 4x4 Grid
    const grid = $("bay-grid");
    grid.innerHTML = s.bay.map((slot, idx) => {
      const info = bayStats.cellsInfo[idx];
      const def = slot ? E.getModuleDef(slot.id) : null;
      const cls = [
        "bay-cell",
        info.zone === "hull" ? "zone-hull" : "zone-core",
        idx === selectedBayCell ? "selected" : "",
        moveSourceCell === idx ? "move-source" : "",
        info.overheated ? "overheated" : "",
        info.damaged ? "damaged" : ""
      ].join(" ");
      return `
        <div class="${cls}" data-cell="${idx}">
          <span class="bay-cell-zone-tag">${info.zone === "hull" ? "COQ" : "NOY"}</span>
          ${info.badge ? `<span class="bay-cell-badge ${info.overheated || info.damaged ? "warn" : ""}">${info.badge}</span>` : ""}
          ${def ? R.getBayModuleSVG(def.id) + `<span class="bay-mod-code">${def.code}</span>` : `<span class="dim" style="font-family:var(--font-mono);font-size:9px;">VIDE</span>`}
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".bay-cell").forEach((el) => {
      el.onclick = () => {
        const idx = parseInt(el.dataset.cell, 10);
        if (bayMode === "move") {
          if (moveSourceCell === null) {
            if (s.bay[idx]) {
              moveSourceCell = idx;
              selectedBayCell = idx;
              R09.Audio.click(1.1);
            }
          } else {
            if (moveSourceCell !== idx) {
              const ok = E.moveBayModule(moveSourceCell, idx);
              if (!ok) R09.Audio.alertBeep();
            }
            moveSourceCell = null;
            selectedBayCell = idx;
          }
        } else {
          selectedBayCell = idx;
          R09.Audio.click(1.05);
        }
        renderBayTab(E.getState());
      };
    });

    // Inspector / Build Palette for selected cell
    const slot = s.bay[selectedBayCell];
    const info = bayStats.cellsInfo[selectedBayCell];
    $("bay-cell-title").textContent = `ALVÉOLE #${selectedBayCell + 1}`;
    $("bay-cell-zone").textContent = info.zone === "hull" ? "COQUE EXTÉRIEURE" : "NOYAU (+15% BONUS)";

    const content = $("bay-cell-content");
    if (bayMode === "move") {
      content.innerHTML = `<p class="dim-text">${moveSourceCell === null
        ? "Touchez un module installé pour le sélectionner, puis touchez sa nouvelle case (gratuit). Attention : Solaires et Radiateurs exigent une case COQUE."
        : `Déplacement depuis l'alvéole #${moveSourceCell + 1} : touchez la case de destination.`}</p>`;
      return;
    }

    if (slot) {
      const def = E.getModuleDef(slot.id);
      const synHtml = info.synergies.length > 0
        ? `<div class="synergy-list">${info.synergies.map((sy) => `<div class="${sy.cls}">• ${sy.text}</div>`).join("")}</div>`
        : `<div class="synergy-list"><span class="syn-neu">Aucune synergie d'adjacence active sur cette case.</span></div>`;
      content.innerHTML = `
        <div class="item-head" style="margin-bottom:4px;">
          <span class="item-title">${def.name} (${def.code})</span>
          <span class="item-status ${info.active ? "ok" : ""}">${info.damaged ? "ENDOMMAGÉ" : info.overheated ? "SURCHAUFFE" : "ACTIF"}</span>
        </div>
        <p class="item-desc">${def.desc}</p>
        ${synHtml}
        <div class="item-foot" style="margin-top:8px;">
          ${info.damaged ? `<button class="action-btn green" id="btn-bay-repair" ${E.canAfford({ ti: 8, si: 5 }) ? "" : "disabled"}>RÉPARER (8 Ti, 5 Si)</button>` : ""}
          <button class="action-btn red" id="btn-bay-dismantle">DÉMANTELER (80% REMB.)</button>
        </div>
      `;
      const repBtn = $("btn-bay-repair");
      if (repBtn) repBtn.onclick = () => E.repairBayModule(selectedBayCell);
      $("btn-bay-dismantle").onclick = () => E.dismantleBayModule(selectedBayCell);
    } else {
      // Build Palette
      content.innerHTML = `<div class="mod-palette">${D.BAY_MODULES.map((m) => {
        const zoneOk = !m.hullOnly || info.zone === "hull";
        const canBuy = zoneOk && E.canAfford(m.cost);
        return `
          <div class="item-card" style="${zoneOk ? "" : "opacity:0.45"}">
            <div class="item-head">
              <span class="item-title">${m.name}</span>
              <span class="item-status">${m.hullOnly ? "COQUE REQ." : "LIBRE"}</span>
            </div>
            <p class="item-desc">${m.desc}</p>
            <div class="item-foot">
              <div class="cost-pills">${renderCostPills(m.cost, s)}</div>
              <button class="action-btn" data-build="${m.id}" ${canBuy ? "" : "disabled"}>POSER</button>
            </div>
          </div>
        `;
      }).join("")}</div>`;
      content.querySelectorAll("[data-build]").forEach((btn) => {
        btn.onclick = () => E.placeBayModule(selectedBayCell, btn.dataset.build);
      });
    }
  }

  // ========================================================================
  // TAB 4: ARCHIVES & FRAME DECODER
  // ========================================================================
  function renderLogsTab(s) {
    const decCount = E.getDecryptedCount();
    $("logs-count-tag").textContent = `${decCount}/${D.LOGS.length} DÉCRYPTÉS`;
    const hasDecoder = !!s.compartments.archive;
    $("logs-intro").textContent = hasDecoder
      ? "Décodeur de trames opérationnel. Sélectionnez une archive corrompue pour reconstruire son signal."
      : "Les fragments clairs sont lisibles immédiatement. Restaurez les Banques Mémoire (SEC-06) pour décrypter les entrées corrompues.";

    const list = $("logs-list");
    list.innerHTML = D.LOGS.map((l) => {
      const st = s.logs[l.id];
      if (!st || !st.discovered) {
        return `
          <div class="log-card undiscovered">
            <div class="log-meta">ARCHIVE #${l.num} // SEGMENT NON LOCALISÉ</div>
            <div class="log-corrupt">[ EN ATTENTE DE RÉCUPÉRATION SUR LE RADAR OU LA STATION ]</div>
          </div>
        `;
      }
      if (st.decrypted) {
        return `
          <div class="log-card decrypted">
            <div class="log-meta">ARCHIVE #${l.num} · ${l.date} · ${l.author}</div>
            <div class="item-title" style="margin-bottom:4px;">${l.title}</div>
            <p class="log-excerpt">${l.body}</p>
          </div>
        `;
      }
      // Discovered but encrypted
      const canDecode = hasDecoder && E.canAfford({ data: l.dataCost });
      return `
        <div class="log-card encrypted">
          <div class="log-meta">ARCHIVE #${l.num} · ${l.date} · TRAME CORROMPUE</div>
          <div class="item-title">${l.title}</div>
          <div class="log-corrupt" style="margin:4px 0;">[ SIGNAL FRAGMENTÉ — PARITÉ INVALIDE ]</div>
          <div class="item-foot">
            <div class="cost-pills">
              <span class="cost-pill ${s.res.data >= l.dataCost ? "ok" : "missing"}">${l.dataCost} Ko</span>
              ${hasDecoder ? "" : `<span class="cost-pill missing">REQ. BANQUES MÉMOIRE</span>`}
            </div>
            <button class="action-btn" data-decode="${l.id}" ${canDecode ? "" : "disabled"}>RECONSTRUIRE TRAME</button>
          </div>
        </div>
      `;
    }).join("");

    list.querySelectorAll("[data-decode]").forEach((btn) => {
      btn.onclick = () => {
        const log = D.LOGS.find((x) => x.id === btn.dataset.decode);
        if (!log) return;
        openFramePuzzleModal({
          title: `DÉCODAGE — ARCHIVE #${log.num}`,
          puzzle: log.puzzle,
          onSuccess: () => {
            E.completeLogDecryption(log.id);
          }
        });
      };
    });
  }

  // ========================================================================
  // INTERACTIVE MODAL 1: ANALOG OSCILLOSCOPE CALIBRATION
  // ========================================================================
  function openOscilloscopeModal(opts) {
    const targetF = opts.hard ? 2.6 : 2.1;
    const targetA = opts.hard ? 0.78 : 0.72;
    const targetP = opts.hard ? 2.3 : 1.7;

    let userF = 1.2, userA = 0.45, userP = 0.4;
    let locked = false;
    let rafId = null;

    openModal(opts.title || "CALIBRAGE OSCILLOSCOPE", `
      <p class="dim-text">${opts.subtitle || "Superposez l'onde verte sur l'onde ambre de référence."}</p>
      <div class="crt-well scope-well">
        <canvas id="canvas-scope" width="400" height="150"></canvas>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-family:var(--font-mono);font-size:11px;">
        <span>SYNCHRONISATION</span>
        <strong id="scope-sync-val" style="color:var(--amber)">0%</strong>
      </div>
      <div class="slider-group">
        <div class="slider-label"><span>FRÉQUENCE</span><span id="lbl-f">1.20 Hz</span></div>
        <input type="range" class="hw-slider" id="sl-f" min="0.8" max="3.5" step="0.05" value="${userF}" />
      </div>
      <div class="slider-group">
        <div class="slider-label"><span>AMPLITUDE</span><span id="lbl-a">45%</span></div>
        <input type="range" class="hw-slider" id="sl-a" min="0.2" max="1.0" step="0.02" value="${userA}" />
      </div>
      <div class="slider-group">
        <div class="slider-label"><span>PHASE</span><span id="lbl-p">0.40 rad</span></div>
        <input type="range" class="hw-slider" id="sl-p" min="0" max="6.2" step="0.1" value="${userP}" />
      </div>
      <button class="action-btn green" id="btn-scope-lock" disabled style="width:100%;">VERROUILLER LE SIGNAL (≥ 90%)</button>
    `);

    const canvas = $("canvas-scope");
    const ctx = canvas.getContext("2d");

    function calcSync() {
      const df = Math.abs(userF - targetF) / 1.5;
      const da = Math.abs(userA - targetA) / 0.7;
      let dp = Math.abs(userP - targetP) % (Math.PI * 2);
      if (dp > Math.PI) dp = Math.PI * 2 - dp;
      const dpNorm = dp / Math.PI;
      const err = df * 0.42 + da * 0.28 + dpNorm * 0.30;
      return Math.max(0, Math.min(100, Math.round((1 - err) * 100)));
    }

    let phaseAnim = 0;
    function loop() {
      phaseAnim += 0.04;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = "#080b08";
      ctx.fillRect(0, 0, w, h);

      // CRT Grid
      ctx.strokeStyle = "rgba(111,207,127,0.1)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

      // Target Wave (Amber Dashed)
      ctx.save();
      ctx.strokeStyle = "#E8A33D";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      for (let x = 0; x < w; x += 3) {
        const t = (x / w) * Math.PI * 2;
        const y = h * 0.5 + Math.sin(t * targetF + targetP + phaseAnim) * (h * 0.38 * targetA);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // User Wave (Phosphor Green)
      const sync = calcSync();
      ctx.save();
      ctx.strokeStyle = sync >= 90 ? "#6FCF7F" : "#89c9a2";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = 0; x < w; x += 3) {
        const t = (x / w) * Math.PI * 2;
        const jitter = sync >= 90 ? 0 : (Math.random() - 0.5) * 1.4;
        const y = h * 0.5 + Math.sin(t * userF + userP + phaseAnim) * (h * 0.38 * userA) + jitter;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      $("scope-sync-val").textContent = sync + "%";
      $("scope-sync-val").style.color = sync >= 90 ? "#6FCF7F" : "#E8A33D";
      $("btn-scope-lock").disabled = sync < 90;

      if (!locked) rafId = requestAnimationFrame(loop);
    }

    $("sl-f").oninput = (e) => { userF = parseFloat(e.target.value); $("lbl-f").textContent = userF.toFixed(2) + " Hz"; };
    $("sl-a").oninput = (e) => { userA = parseFloat(e.target.value); $("lbl-a").textContent = Math.round(userA * 100) + "%"; };
    $("sl-p").oninput = (e) => { userP = parseFloat(e.target.value); $("lbl-p").textContent = userP.toFixed(2) + " rad"; };

    $("btn-scope-lock").onclick = () => {
      locked = true;
      cancelAnimationFrame(rafId);
      closeModal();
      if (opts.onSuccess) opts.onSuccess();
    };

    rafId = requestAnimationFrame(loop);
    modalCleanups.push(() => cancelAnimationFrame(rafId));
  }

  // ========================================================================
  // INTERACTIVE MODAL 2: SIGNAL FRAME RECONSTRUCTION PUZZLE
  // ========================================================================
  function openFramePuzzleModal(opts) {
    const p = opts.puzzle;
    const positions = p.starts.slice();
    const len = 9;
    const targetCol = 4;

    openModal(opts.title || "RECONSTRUCTION DE TRAME", `
      <p class="dim-text">Alignez tous les pics de signal sur la colonne centrale (<strong>5</strong>). ${p.coupling ? "<span style='color:var(--amber)'>Couplage en cascade : décaler une piste décale aussi la suivante (la dernière piste reste libre).</span>" : ""}</p>
      <div id="frame-tracks-box" style="display:flex;flex-direction:column;gap:7px;"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-family:var(--font-mono);font-size:11px;margin-top:4px;">
        <span>PARITÉ DE TRAME</span>
        <strong id="frame-parity-val" style="color:var(--amber)">0%</strong>
      </div>
      <button class="action-btn green" id="btn-frame-confirm" disabled style="width:100%;">VALIDER ET DÉCRYPTER</button>
    `);

    function renderTracks() {
      let aligned = 0;
      const html = positions.map((pos, idx) => {
        const isOk = pos === targetCol;
        if (isOk) aligned++;
        let cells = "";
        for (let c = 0; c < len; c++) {
          const isPeak = c === pos;
          const isNear = Math.abs(c - pos) === 1;
          cells += `<div class="frame-cell ${c === targetCol ? "target-col" : ""} ${isPeak ? "lit" : ""} ${isPeak && isOk ? "locked" : ""}">${isPeak ? "▲" : isNear ? "·" : c + 1}</div>`;
        }
        return `
          <div class="frame-track">
            <div class="frame-cells">${cells}</div>
            <div class="frame-controls">
              <span class="mono-micro">PISTE 0${idx + 1} ${isOk ? "<span style='color:var(--green)'>[OK]</span>" : ""}</span>
              <div style="display:flex;gap:6px;">
                <button class="hw-btn" data-shift="${idx}:-1">◀ -1</button>
                <button class="hw-btn" data-shift="${idx}:1">+1 ▶</button>
              </div>
            </div>
          </div>
        `;
      }).join("");

      $("frame-tracks-box").innerHTML = html;
      const pct = Math.round((aligned / positions.length) * 100);
      $("frame-parity-val").textContent = pct + "%";
      $("frame-parity-val").style.color = pct === 100 ? "#6FCF7F" : "#E8A33D";
      $("btn-frame-confirm").disabled = pct < 100;

      $("frame-tracks-box").querySelectorAll("[data-shift]").forEach((btn) => {
        btn.onclick = () => {
          const [iStr, dStr] = btn.dataset.shift.split(":");
          const idx = parseInt(iStr, 10);
          const delta = parseInt(dStr, 10);
          positions[idx] = (positions[idx] + delta + len) % len;
          if (p.coupling && idx + 1 < positions.length) {
            positions[idx + 1] = (positions[idx + 1] + delta + len) % len;
          }
          R09.Audio.click(1.0 + idx * 0.08);
          renderTracks();
        };
      });
    }

    $("btn-frame-confirm").onclick = () => {
      closeModal();
      if (opts.onSuccess) opts.onSuccess();
    };
    renderTracks();
  }

  // ========================================================================
  // INTERACTIVE MODAL 3: RETROGRADE BURN FINALE (Protocole RETOUR)
  // ========================================================================
  function openBurnFinaleModal(opts) {
    let thrust = 50;
    let angle = 82;
    openModal("SÉQUENCE DE POUSSÉE — PROTOCOLE RETOUR", `
      <p class="dim-text">Réglez la poussée ionique et l'angle d'entrée atmosphérique dans la fenêtre verte (<strong>Poussée 74–82%</strong>, <strong>Angle -6.5° à -5.5°</strong>) avant d'allumer la tuyère.</p>
      <div class="narrative-box" id="burn-readout" style="font-family:var(--font-mono);font-size:11.5px;"></div>
      <div class="slider-group">
        <div class="slider-label"><span>POUSSÉE IONIQUE</span><span id="burn-t-val">50%</span></div>
        <input type="range" class="hw-slider" id="burn-t" min="20" max="100" step="1" value="50" />
      </div>
      <div class="slider-group">
        <div class="slider-label"><span>ANGLE D'ENTRÉE</span><span id="burn-a-val">-8.2°</span></div>
        <input type="range" class="hw-slider" id="burn-a" min="30" max="90" step="1" value="82" />
      </div>
      <button class="action-btn green" id="btn-burn-go" disabled style="width:100%;">ALLUMER LA TUYÈRE RÉTROGRADE</button>
    `);

    function updateBurn() {
      const realAngle = -(angle / 10);
      const tOk = thrust >= 74 && thrust <= 82;
      const aOk = realAngle <= -5.5 && realAngle >= -6.5;
      $("burn-t-val").textContent = thrust + "%";
      $("burn-a-val").textContent = realAngle.toFixed(1) + "°";
      $("burn-readout").innerHTML =
        `CORRIDOR DE RENTRÉE :\n` +
        `• Poussée : ${tOk ? "<span style='color:var(--green)'>NOMINALE</span>" : "<span style='color:var(--amber)'>HORS FENÊTRE (visez 74–82%)</span>"}\n` +
        `• Couloir thermique : ${aOk ? "<span style='color:var(--green)'>SÉCURISÉ</span>" : "<span style='color:var(--amber)'>RISQUE REBOND / SURCHAUFFE (visez -6.5° à -5.5°)</span>"}`;
      $("btn-burn-go").disabled = !(tOk && aOk);
    }

    $("burn-t").oninput = (e) => { thrust = parseInt(e.target.value, 10); updateBurn(); };
    $("burn-a").oninput = (e) => { angle = parseInt(e.target.value, 10); updateBurn(); };
    $("btn-burn-go").onclick = () => {
      closeModal();
      if (opts.onSuccess) opts.onSuccess();
    };
    updateBurn();
  }

  // ========================================================================
  // INTERACTIVE MODAL 4: DRONE FIRST-CONTACT ENCOUNTER
  // ========================================================================
  function openEncounterModal(mission, target) {
    const enc = target.encounter;
    const choicesHtml = enc.choices.map((c, idx) => `
      <button class="choice-btn" data-choice="${idx}">
        <strong>${c.label}</strong>
        <span>${c.sub}</span>
      </button>
    `).join("");

    openModal(enc.title, `
      <div class="narrative-box">${enc.text}</div>
      <div style="display:flex;flex-direction:column;gap:7px;">${choicesHtml}</div>
    `, { hideClose: true });

    $("modal-body").querySelectorAll("[data-choice]").forEach((btn) => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.choice, 10);
        closeModal();
        E.resolveEncounter(mission.id, idx);
      };
    });
  }

  // ========================================================================
  // INTERACTIVE MODAL 5: MISSION ENDING EPILOGUE
  // ========================================================================
  function openEndingModal(proto) {
    const s = E.getState();
    openModal(proto.endingTitle, `
      <div class="narrative-box">${proto.endingText}</div>
      <div class="stats-grid">
        <div class="stat-tile"><small>DURÉE DE MISSION</small><strong>${formatDuration(s.simTime)}</strong></div>
        <div class="stat-tile"><small>ORBITES COMPLÉTÉES</small><strong>#${s.orbits}</strong></div>
        <div class="stat-tile"><small>ARCHIVES DÉCRYPTÉES</small><strong>${E.getDecryptedCount()}/${D.LOGS.length}</strong></div>
        <div class="stat-tile"><small>SORTIES DE DRONES</small><strong>${s.stats.droneFlights}</strong></div>
      </div>
      <button class="action-btn green" id="btn-end-rewind" style="width:100%;">REVENIR AVANT LE PROTOCOLE FINAL (AUTRE FIN)</button>
      <button class="action-btn secondary" id="btn-end-close" style="width:100%;">CONTINUER EN MODE LIBRE</button>
    `);
    $("btn-end-rewind").onclick = () => {
      closeModal();
      E.restorePreEnding();
    };
    $("btn-end-close").onclick = () => {
      closeModal();
      E.setPaused(false);
    };
  }

  // ========================================================================
  // INTERACTIVE MODAL 6: SYSTEM & SAVE MENU
  // ========================================================================
  function openSystemModal() {
    const s = E.getState();
    let confirmReset = false;
    openModal("SYSTÈME & SAUVEGARDE", `
      <div class="stats-grid">
        <div class="stat-tile"><small>TEMPS DE VOL</small><strong>${formatDuration(s.simTime)}</strong></div>
        <div class="stat-tile"><small>ORBITES</small><strong>#${s.orbits}</strong></div>
        <div class="stat-tile"><small>ARCHIVES</small><strong>${E.getDecryptedCount()}/${D.LOGS.length}</strong></div>
        <div class="stat-tile"><small>CRISES GÉRÉES</small><strong>${s.stats.crisesHandled}</strong></div>
      </div>
      <p class="dim-text">Sauvegarde automatique active toutes les 5 secondes. Vous pouvez aussi copier/coller votre code de sauvegarde ci-dessous :</p>
      <textarea class="save-textarea" id="save-code-area" placeholder="Collez un code de sauvegarde ici ou cliquez sur Exporter..."></textarea>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <button class="action-btn secondary" id="btn-save-export">EXPORTER CODE</button>
        <button class="action-btn" id="btn-save-import">IMPORTER CODE</button>
      </div>
      <div id="save-msg" class="dim-text" style="color:var(--green);min-height:16px;"></div>
      <button class="action-btn red" id="btn-reset-save" style="width:100%;margin-top:4px;">RÉINITIALISER LA CAMPAGNE</button>
    `);

    $("btn-save-export").onclick = () => {
      const code = E.exportSaveString();
      $("save-code-area").value = code;
      $("save-code-area").select();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      $("save-msg").textContent = "Code généré et copié dans le presse-papiers.";
    };
    $("btn-save-import").onclick = () => {
      const ok = E.importSaveString($("save-code-area").value);
      $("save-msg").style.color = ok ? "var(--green)" : "var(--red)";
      $("save-msg").textContent = ok ? "Sauvegarde restaurée avec succès !" : "Code invalide.";
      if (ok) fullRender();
    };
    $("btn-reset-save").onclick = () => {
      if (!confirmReset) {
        confirmReset = true;
        $("btn-reset-save").textContent = "CONFIRMER : EFFACER TOUTE LA PROGRESSION ?";
        return;
      }
      E.resetCampaign();
      closeModal();
      switchTab("station");
    };
  }

  // ========================================================================
  // MAIN ANIMATION & TICK LOOP
  // ========================================================================
  function frame(ts) {
    if (!lastFrameTime) lastFrameTime = ts;
    const rawDt = Math.min(0.25, (ts - lastFrameTime) / 1000);
    lastFrameTime = ts;

    E.tick(rawDt);

    const s = E.getState();
    R.drawOrbitStrip($("canvas-orbit"), s, E.getOrbitInfo());
    if (activeTab === "radar") {
      R.drawRadar($("canvas-radar"), s, selectedTargetId, E.isPaused() ? 0 : rawDt * E.getSpeed());
    }

    uiAccum += rawDt;
    if (uiAccum >= 0.18) {
      uiAccum = 0;
      updateTelemetryOnly();
    }

    requestAnimationFrame(frame);
  }

  // ========================================================================
  // INITIALIZATION
  // ========================================================================
  function init() {
    E.init();

    // Top hardware controls
    $("btn-speed").onclick = () => { E.toggleSpeed(); updateTelemetryOnly(); };
    $("btn-pause").onclick = () => { E.togglePause(); updateTelemetryOnly(); };
    $("btn-sound").onclick = () => { R09.Audio.toggle(); updateTelemetryOnly(); };
    $("btn-menu").onclick = () => openSystemModal();
    $("modal-close").onclick = () => closeModal();

    // Primary Dynamo
    $("btn-dynamo").onclick = () => E.crankDynamo();

    // Bottom Navigation
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });

    // Bay mode buttons
    $("bay-mode-build").onclick = () => {
      bayMode = "build";
      moveSourceCell = null;
      R09.Audio.click();
      renderBayTab(E.getState());
    };
    $("bay-mode-move").onclick = () => {
      bayMode = "move";
      moveSourceCell = null;
      R09.Audio.click();
      renderBayTab(E.getState());
    };

    // Radar canvas tap selection
    $("canvas-radar").addEventListener("click", (e) => {
      const rect = e.target.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const hit = R.hitTestRadar(x, y);
      if (hit) {
        selectedTargetId = hit;
        R09.Audio.ping();
        renderRadarTab(E.getState());
      }
    });

    // Engine event hooks
    E.onEvent((ev, payload) => {
      if (ev === "stateChanged") {
        fullRender();
        updateTelemetryOnly();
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

    fullRender();
    updateTelemetryOnly();
    requestAnimationFrame(frame);
  }

  document.addEventListener("DOMContentLoaded", init);
  return { switchTab };
})();
