/* ==========================================================================
   RELAIS 09 v2 — Core Simulation Engine + Visual FX Emitter
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Engine = (function () {
  const SAVE_KEY = "relais09_save_v1";
  const PRE_END_KEY = "relais09_pre_end_v1";
  const D = R09.Data;

  let state = null;
  let paused = false;
  let speed = 1;
  let dynamoCooldown = 0;
  let flywheelVel = 0; // Visual spin speed of the core hand-crank flywheel
  let saveTimer = 0;
  let listeners = [];

  function createFreshState() {
    const targetsState = {};
    D.TARGETS.forEach((t) => {
      targetsState[t.id] = { angle: t.angle0, explored: false, beacon: false };
    });

    const logs = {};
    D.LOGS.forEach((l) => {
      logs[l.id] = {
        discovered: l.autoUnlock === "start",
        decrypted: l.autoUnlock === "start" && !l.encrypted
      };
    });

    return {
      version: 1,
      simTime: 0,
      orbitAngle: 0.32,
      orbits: 1,
      altitude: 420.0,
      act: 1,
      temp: -62.0,
      overheatCooldown: 0,
      res: { energy: 4.0, ti: 0, si: 0, cells: 0, data: 0 },
      flags: {
        breakersUnlocked: false,
        coreCalibrated: false,
        scannedAnomaly: false,
        endingReached: null
      },
      breakers: {
        heater: false,
        solarShutters: true,
        cooler: false,
        sensors: false,
        deflector: false,
        stabilizer: false
      },
      compartments: {
        solar: false,
        thermal: false,
        core: false,
        radar: false,
        bay: false,
        archive: false
      },
      upgrades: {},
      drones: {
        count: 1,
        selectedPayload: "cutter",
        missions: []
      },
      targetsState,
      bay: new Array(16).fill(null),
      logs,
      protocols: { balise: 0, retour: 0, echo: 0 },
      crisis: null,
      nextCrisisAt: 999999,
      badges: { orbit: false, bay: false, logs: false },
      stats: { dynamoClicks: 0, droneFlights: 0, crisesHandled: 0, logsDecrypted: 1 }
    };
  }

  function emit(ev, payload) {
    listeners.forEach((fn) => {
      try { fn(ev, payload); } catch (e) { console.error(e); }
    });
  }

  function onEvent(fn) { listeners.push(fn); }
  function toast(text, cls = "") { emit("toast", { text, cls }); }
  function fx(type, data) { emit("fx", { type, ...data }); }

  function getOrbitInfo() {
    const frac = (((state.orbitAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
    const isDay = frac < D.SUNLIT_RATIO;
    const remFrac = isDay ? (D.SUNLIT_RATIO - frac) : (1 - frac);
    const remSec = Math.ceil(remFrac * D.ORBIT_PERIOD);
    // Smooth sunlight factor 0..1 for atmospheric lighting transitions
    let sunFactor = 0;
    if (frac < 0.04) sunFactor = frac / 0.04;
    else if (frac < D.SUNLIT_RATIO - 0.04) sunFactor = 1;
    else if (frac < D.SUNLIT_RATIO + 0.04) sunFactor = 1 - (frac - (D.SUNLIT_RATIO - 0.04)) / 0.08;
    else if (frac > 0.96) sunFactor = (frac - 0.96) / 0.04;
    return { frac, isDay, remSec, sunFactor: Math.max(0, Math.min(1, sunFactor)) };
  }

  function isTargetInWindow(targetId) {
    const ts = state.targetsState[targetId];
    if (!ts) return false;
    let a = ts.angle % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    const center = Math.PI * 1.5;
    let diff = Math.abs(a - center);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    return diff <= 0.78;
  }

  function getUnlockedRing() {
    if (state.upgrades.ring_3) return 3;
    if (state.upgrades.ring_2) return 2;
    return 1;
  }

  function getVisibleTargets() {
    const maxRing = getUnlockedRing();
    return D.TARGETS.filter((t) => {
      if (t.ring > maxRing) return false;
      if (t.hiddenUntilAct4 && state.act < 4) return false;
      return true;
    });
  }

  // ========================================================================
  // 4x4 MODULAR BAY SOLVER (Also exports visual pipe connections!)
  // ========================================================================
  function cellZone(idx) {
    const r = Math.floor(idx / 4);
    const c = idx % 4;
    return (r === 0 || r === 3 || c === 0 || c === 3) ? "hull" : "core";
  }

  function getNeighbors(idx) {
    const r = Math.floor(idx / 4);
    const c = idx % 4;
    const out = [];
    if (r > 0) out.push((r - 1) * 4 + c);
    if (r < 3) out.push((r + 1) * 4 + c);
    if (c > 0) out.push(r * 4 + (c - 1));
    if (c < 3) out.push(r * 4 + (c + 1));
    return out;
  }

  function getModuleDef(id) {
    return D.BAY_MODULES.find((m) => m.id === id) || null;
  }

  function computeBayStats(bayArray) {
    const bay = bayArray || state.bay;
    const cellsInfo = new Array(16);
    const links = []; // Visual glowing conduits between synergistic adjacent cells!
    const agg = {
      energyDay: 0, energyNight: 0, energyUse: 0, capBonus: 0,
      tiRate: 0, siRate: 0, dataRate: 0, cellUse: 0,
      heatNet: 0, droneSpeedMult: 1, deflectorCount: 0, occupiedCount: 0
    };

    const calcOverheated = new Array(16).fill(false);
    for (let i = 0; i < 16; i++) {
      const slot = bay[i];
      if (!slot || slot.damaged) continue;
      if (slot.id === "calculateur") {
        const nbs = getNeighbors(i);
        const adjReactors = nbs.filter((ni) => bay[ni] && !bay[ni].damaged && bay[ni].id === "reacteur");
        if (adjReactors.length > 0) {
          const hasRadSelf = nbs.some((ni) => bay[ni] && !bay[ni].damaged && bay[ni].id === "radiateur");
          const hasRadReactor = adjReactors.every((ri) =>
            getNeighbors(ri).some((rni) => bay[rni] && !bay[rni].damaged && bay[rni].id === "radiateur")
          );
          if (!hasRadSelf && !hasRadReactor) {
            calcOverheated[i] = true;
            adjReactors.forEach((ri) => links.push({ a: i, b: ri, color: "#e05240" }));
          }
        }
      }
    }

    for (let i = 0; i < 16; i++) {
      const zone = cellZone(i);
      const slot = bay[i];
      const info = {
        zone, active: false, overheated: calcOverheated[i],
        damaged: !!(slot && slot.damaged), synergies: [], badge: ""
      };
      cellsInfo[i] = info;
      if (!slot) continue;
      agg.occupiedCount++;
      const def = getModuleDef(slot.id);
      if (!def) continue;

      if (slot.damaged) {
        info.synergies.push({ cls: "hot", text: "Endommagé — Réparation requise" });
        info.badge = "HS";
        continue;
      }
      if (calcOverheated[i]) {
        info.synergies.push({ cls: "hot", text: "Surchauffe ! Éloignez du Réacteur ou ajoutez un Radiateur" });
        info.badge = "HOT";
        continue;
      }

      info.active = true;
      const nbs = getNeighbors(i);
      const coreMult = zone === "core" ? 1.15 : 1.0;

      if (def.id === "panneau") {
        const adj = nbs.filter((ni) => bay[ni] && !bay[ni].damaged && bay[ni].id === "panneau");
        agg.energyDay += def.energyDay + adj.length * 0.45;
        agg.heatNet += def.heat;
        adj.forEach((ni) => { if (ni > i) links.push({ a: i, b: ni, color: "#e8a33d" }); });
        if (adj.length > 0) {
          info.synergies.push({ cls: "green", text: `+${(adj.length * 0.45).toFixed(2)} Wh/s (réseau solaire)` });
          info.badge = `+${adj.length}`;
        }
      } else if (def.id === "batterie") {
        const adj = nbs.filter((ni) => bay[ni] && !bay[ni].damaged && bay[ni].id === "batterie");
        const cap = Math.round((def.capBonus + adj.length * 18) * coreMult);
        agg.capBonus += cap;
        adj.forEach((ni) => { if (ni > i) links.push({ a: i, b: ni, color: "#6fcf7f" }); });
        if (zone === "core") info.synergies.push({ cls: "green", text: "+15% capacité (NOYAU)" });
        if (adj.length > 0) info.synergies.push({ cls: "green", text: `+${adj.length * 18} Wh (accu voisin)` });
        if (adj.length > 0 || zone === "core") info.badge = `+${cap}`;
      } else if (def.id === "fonderie") {
        const adjR = nbs.filter((ni) => bay[ni] && !bay[ni].damaged && bay[ni].id === "reacteur");
        const mult = (adjR.length > 0 ? 1.5 : 1.0) * coreMult;
        agg.tiRate += def.tiRate * mult;
        agg.energyUse += def.energyUse;
        agg.heatNet += def.heat;
        adjR.forEach((ni) => links.push({ a: i, b: ni, color: "#e8a33d" }));
        if (adjR.length > 0) { info.synergies.push({ cls: "green", text: "+50% Ti (Réacteur voisin)" }); info.badge = "+50%"; }
      } else if (def.id === "fablab") {
        const adjC = nbs.filter((ni) => bay[ni] && !bay[ni].damaged && !calcOverheated[ni] && bay[ni].id === "calculateur");
        const mult = (adjC.length > 0 ? 1.5 : 1.0) * coreMult;
        agg.siRate += def.siRate * mult;
        agg.energyUse += def.energyUse;
        agg.heatNet += def.heat;
        adjC.forEach((ni) => links.push({ a: i, b: ni, color: "#6fcf7f" }));
        if (adjC.length > 0) { info.synergies.push({ cls: "green", text: "+50% Si (Calculateur voisin)" }); info.badge = "+50%"; }
      } else if (def.id === "reacteur") {
        const hasFuel = state.res.cells > 0.05;
        const prod = (hasFuel ? def.energyConst : def.energyIdle) * coreMult;
        agg.energyDay += prod;
        agg.energyNight += prod;
        if (hasFuel) agg.cellUse += def.cellUse;
        agg.heatNet += def.heat;
        if (zone === "core") { info.synergies.push({ cls: "green", text: "+15% énergie (NOYAU)" }); info.badge = "+15%"; }
        if (!hasFuel) info.synergies.push({ cls: "amber", text: "Veille (+2.2 Wh/s sans isotope)" });
      } else if (def.id === "radiateur") {
        const hot = nbs.filter((ni) => bay[ni] && !bay[ni].damaged && (bay[ni].id === "reacteur" || bay[ni].id === "fonderie" || bay[ni].id === "fablab"));
        const cool = def.coolBase + hot.length * def.coolPerHot;
        agg.heatNet -= cool;
        hot.forEach((ni) => links.push({ a: i, b: ni, color: "#79bfd9" }));
        info.badge = `-${cool.toFixed(1)}°`;
        if (hot.length > 0) info.synergies.push({ cls: "cold", text: `Refroidit ${hot.length} module(s) chaud(s)` });
      } else if (def.id === "calculateur") {
        agg.dataRate += def.dataRate * coreMult;
        agg.energyUse += def.energyUse;
        agg.heatNet += def.heat;
        agg.droneSpeedMult += def.droneSpeedBonus;
        if (zone === "core") { info.synergies.push({ cls: "green", text: "+15% calcul (NOYAU)" }); info.badge = "+15%"; }
      } else if (def.id === "bouclier") {
        agg.deflectorCount += 1;
        if (state.breakers.deflector) {
          agg.energyUse += def.energyUse;
          agg.heatNet += def.heat;
          info.badge = "ON";
        } else {
          info.synergies.push({ cls: "amber", text: "En veille — activez BOUCL. en bas" });
          info.badge = "OFF";
        }
      }
    }

    return { cellsInfo, agg, links };
  }

  function getEnergyCap() {
    let cap = 40;
    D.COMPARTMENTS.forEach((c) => { if (state.compartments[c.id]) cap += c.capBonus; });
    cap += computeBayStats().agg.capBonus;
    return cap;
  }

  function getThermalEfficiency() {
    if (state.overheatCooldown > 0) return 0.15;
    if (state.temp < -20) return 0.55;
    if (state.temp < 10) return 0.85;
    if (state.temp > 75) return 0.65;
    return 1.0;
  }

  function computeRates() {
    const orbit = getOrbitInfo();
    const bayStats = computeBayStats();
    const eff = getThermalEfficiency();

    let energyIn = 0, energyOut = 0, tempDelta = 0;
    let tiRate = 0, siRate = 0, cellsRate = 0, dataRate = 0;

    const shuttersOpen = state.breakers.solarShutters;
    const flareActive = state.crisis && state.crisis.id === "solar_flare" && state.crisis.phase === "active";

    if (orbit.isDay && shuttersOpen) {
      if (state.compartments.solar) energyIn += 3.2 + (state.upgrades.solar_coat ? 2.0 : 0);
      energyIn += (bayStats.agg.energyDay - bayStats.agg.energyNight);
    }
    energyIn += bayStats.agg.energyNight;
    if (state.compartments.core) energyIn += 1.6;

    if (state.breakers.heater) {
      energyOut += 1.7;
      tempDelta += state.compartments.thermal ? 3.6 : 2.25;
    }
    if (state.breakers.cooler && state.compartments.thermal) {
      energyOut += 1.1;
      tempDelta -= 3.2;
    }
    if (state.breakers.sensors && state.compartments.radar) {
      energyOut += 0.9;
      dataRate += 0.06 * eff;
    }
    if (state.breakers.deflector && state.compartments.bay) energyOut += 1.5;
    if (state.breakers.stabilizer && state.act >= 4) energyOut += 2.2;

    let spaceChill = state.compartments.thermal ? -0.45 : -0.88;
    if (!orbit.isDay) spaceChill *= 1.2;
    if (state.crisis && state.crisis.id === "valve_freeze" && state.crisis.phase === "active") {
      spaceChill *= (1 + 1.1 * (state.upgrades.thermal_shield ? 0.65 : 1.0));
    }
    if (state.temp > -68) tempDelta += spaceChill;

    if (flareActive && shuttersOpen) {
      tempDelta += 3.1 * (state.upgrades.thermal_shield ? 0.65 : 1.0);
      energyIn += 1.5;
    }

    if (state.compartments.bay) {
      const hasPower = state.res.energy > 0.5 || (energyIn >= energyOut + bayStats.agg.energyUse);
      if (hasPower && state.overheatCooldown <= 0) {
        energyOut += bayStats.agg.energyUse;
        tiRate += bayStats.agg.tiRate * eff;
        siRate += bayStats.agg.siRate * eff;
        dataRate += bayStats.agg.dataRate * eff;
        cellsRate -= bayStats.agg.cellUse;
        tempDelta += bayStats.agg.heatNet;
      } else if (bayStats.agg.heatNet < 0) {
        tempDelta += bayStats.agg.heatNet;
      }
    }

    D.TARGETS.forEach((t) => {
      if (state.targetsState[t.id] && state.targetsState[t.id].beacon) {
        tiRate += (t.beaconRate.ti || 0);
        siRate += (t.beaconRate.si || 0);
        cellsRate += (t.beaconRate.cells || 0);
        dataRate += (t.beaconRate.data || 0);
      }
    });

    let altRate = 0;
    if (state.act >= 4 && !state.flags.endingReached) {
      altRate = -0.055;
      if (state.breakers.stabilizer && state.res.energy > 1) altRate += 0.065;
      if (state.breakers.deflector && bayStats.agg.deflectorCount > 0 && state.res.energy > 1) {
        altRate += 0.025 * Math.min(2, bayStats.agg.deflectorCount);
      }
    }

    return { energyIn, energyOut, energyNet: energyIn - energyOut, tempDelta, tiRate, siRate, cellsRate, dataRate, altRate, bayStats, eff };
  }

  function canAfford(cost) {
    if (!cost) return true;
    for (const [k, v] of Object.entries(cost)) {
      if ((state.res[k] || 0) < v) return false;
    }
    return true;
  }

  function spend(cost) {
    if (!canAfford(cost)) return false;
    for (const [k, v] of Object.entries(cost)) {
      state.res[k] = Math.max(0, (state.res[k] || 0) - v);
    }
    return true;
  }

  function grantReward(reward) {
    if (!reward) return;
    const cap = getEnergyCap();
    for (const [k, v] of Object.entries(reward)) {
      if (k === "energy") state.res.energy = Math.min(cap, state.res.energy + v);
      else state.res[k] = (state.res[k] || 0) + v;
    }
  }

  // ========================================================================
  // PLAYER ACTIONS
  // ========================================================================
  function crankDynamo() {
    if (dynamoCooldown > 0) return false;
    const cap = getEnergyCap();
    const gain = state.upgrades.dynamo_gear ? 8.0 : 4.0;
    state.res.energy = Math.min(cap, state.res.energy + gain);
    state.temp = Math.min(90, state.temp + 0.55);
    state.stats.dynamoClicks++;
    dynamoCooldown = 0.25;
    flywheelVel = Math.min(18, flywheelVel + 9);
    R09.Audio.dynamo();
    fx("crank", { amount: gain });

    if (!state.flags.breakersUnlocked && state.res.energy >= 10) {
      state.flags.breakersUnlocked = true;
      toast("Bus auxiliaire activé ! Disjoncteur CHAUFF. en bas.", "green");
      R09.Audio.chime();
    }
    emit("stateChanged");
    return true;
  }

  function toggleBreaker(id) {
    if (!(id in state.breakers)) return;
    state.breakers[id] = !state.breakers[id];
    R09.Audio.breaker(state.breakers[id]);
    if (id === "solarShutters") fx("shutters", { open: state.breakers[id] });
    emit("stateChanged");
  }

  function restoreCompartment(id, skipScope = false) {
    const comp = D.COMPARTMENTS.find((c) => c.id === id);
    if (!comp || state.compartments[id]) return false;
    if (state.temp < comp.minTemp || !canAfford(comp.cost)) return false;

    if (comp.requiresScope && !skipScope) {
      emit("openOscilloscope", {
        title: "CALIBRAGE — CŒUR AUXILIAIRE",
        subtitle: "Superposez l'onde verte sur la porteuse ambre.",
        onSuccess: () => restoreCompartment(id, true)
      });
      return true;
    }

    spend(comp.cost);
    state.compartments[id] = true;
    R09.Audio.chime();
    fx("restore", { roomId: id });
    toast(`${comp.name} en ligne (+${comp.capBonus} Wh cap.)`, "green");

    if (id === "solar") {
      state.breakers.solarShutters = true;
    } else if (id === "core") {
      state.flags.coreCalibrated = true;
      unlockLog("log_02");
      state.badges.logs = true;
    } else if (id === "radar") {
      state.act = Math.max(state.act, 2);
      state.badges.orbit = true;
      toast("ACTE II — Vue ORBITE & Drone DRN-01 débloqués !", "amber");
    } else if (id === "bay") {
      state.act = Math.max(state.act, 3);
      state.badges.bay = true;
      unlockLog("log_07");
      state.badges.logs = true;
      state.nextCrisisAt = state.simTime + 130;
      toast("ACTE III — Baie Modulaire 4×4 ouverte !", "amber");
    } else if (id === "archive") {
      unlockLog("log_08");
      state.badges.logs = true;
      toast("Décodeur de bandes magnétiques actif !", "green");
      checkAct4Trigger();
    }

    save();
    emit("stateChanged");
    return true;
  }

  function buyUpgrade(id) {
    const up = D.UPGRADES.find((u) => u.id === id);
    if (!up || state.upgrades[id] || !canAfford(up.cost)) return false;
    spend(up.cost);
    state.upgrades[id] = true;
    R09.Audio.chime();
    fx("restore", { roomId: up.room || "core" });

    if (up.effect === "addDrone") {
      state.drones.count += 1;
      toast(`Drone DRN-0${state.drones.count} assemblé dans le hangar !`, "green");
    } else if (up.effect === "unlockRing2") {
      state.badges.orbit = true;
      toast("Anneau Moyen révélé sur la vue ORBITE !", "amber");
    } else if (up.effect === "unlockRing3") {
      state.badges.orbit = true;
      toast("Anneau Haut révélé sur la vue ORBITE !", "amber");
    } else {
      toast(`${up.name} installé !`, "green");
    }
    save();
    emit("stateChanged");
    return true;
  }

  function setPayload(pid) {
    state.drones.selectedPayload = pid;
    R09.Audio.click(1.1);
    emit("stateChanged");
  }

  function getFreeDrones() {
    return Math.max(0, state.drones.count - state.drones.missions.length);
  }

  function launchDrone(targetId) {
    const target = D.TARGETS.find((t) => t.id === targetId);
    if (!target || getFreeDrones() <= 0) return false;
    const inWindow = isTargetInWindow(targetId);
    const eCost = Math.round(target.energyCost * (inWindow ? 0.75 : 1.0));
    if (state.res.energy < eCost) return false;

    state.res.energy -= eCost;
    const bayStats = computeBayStats();
    let speedMult = bayStats.agg.droneSpeedMult;
    if (state.breakers.sensors) speedMult += 0.2;
    if (state.upgrades.drone_ion) speedMult += 0.25;
    if (inWindow) speedMult += 0.35;

    const totalTime = Math.max(12, Math.round(target.flightTime / speedMult));
    const usedNums = state.drones.missions.map((m) => m.droneNum);
    let droneNum = 1;
    while (usedNums.includes(droneNum)) droneNum++;

    state.drones.missions.push({
      id: "m_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      droneNum, targetId, payloadId: state.drones.selectedPayload,
      totalTime, elapsed: 0, inWindow, encounterTriggered: false, encounterPending: false
    });
    state.stats.droneFlights++;
    R09.Audio.ping();
    fx("droneLaunch", { droneNum });
    toast(`DRN-0${droneNum} → ${target.name} (${totalTime}s)`, inWindow ? "green" : "");
    emit("stateChanged");
    return true;
  }

  function resolveEncounter(missionId, choiceIdx) {
    const m = state.drones.missions.find((x) => x.id === missionId);
    if (!m) return;
    const target = D.TARGETS.find((t) => t.id === m.targetId);
    const choice = target.encounter.choices[choiceIdx] || target.encounter.choices[0];
    m.encounterPending = false;
    if (choice.extraDelay) m.totalTime += choice.extraDelay;
    state.targetsState[target.id].explored = true;

    grantReward(choice.reward);
    if (choice.log) { unlockLog(choice.log); state.badges.logs = true; }
    if (choice.flag) state.flags[choice.flag] = true;

    R09.Audio.chime();
    toast(`${target.short} : ${choice.result}`, "green");
    checkAct4Trigger();
    save();
    emit("stateChanged");
  }

  function deployBeacon(targetId) {
    if (!state.upgrades.beacons_tech) return false;
    const target = D.TARGETS.find((t) => t.id === targetId);
    const ts = state.targetsState[targetId];
    if (!target || !ts || !ts.explored || ts.beacon || !canAfford(target.beaconCost)) return false;
    spend(target.beaconCost);
    ts.beacon = true;
    R09.Audio.chime();
    toast(`Balise ancrée sur ${target.name} !`, "green");
    save();
    emit("stateChanged");
    return true;
  }

  function placeBayModule(cellIdx, modId) {
    if (cellIdx < 0 || cellIdx >= 16 || state.bay[cellIdx]) return false;
    const def = getModuleDef(modId);
    if (!def || (def.hullOnly && cellZone(cellIdx) !== "hull") || !canAfford(def.cost)) return false;
    spend(def.cost);
    state.bay[cellIdx] = { id: modId, damaged: false };
    R09.Audio.click(0.85);
    fx("bayBuild", { cellIdx });
    save();
    emit("stateChanged");
    return true;
  }

  function moveBayModule(fromIdx, toIdx) {
    if (fromIdx === toIdx) return false;
    const src = state.bay[fromIdx];
    const dst = state.bay[toIdx];
    if (!src) return false;
    if (getModuleDef(src.id).hullOnly && cellZone(toIdx) !== "hull") return false;
    if (dst && getModuleDef(dst.id).hullOnly && cellZone(fromIdx) !== "hull") return false;
    state.bay[toIdx] = src;
    state.bay[fromIdx] = dst || null;
    R09.Audio.click(1.05);
    emit("stateChanged");
    return true;
  }

  function dismantleBayModule(cellIdx) {
    const slot = state.bay[cellIdx];
    if (!slot) return false;
    const def = getModuleDef(slot.id);
    if (def && def.cost) {
      const refund = {};
      for (const [k, v] of Object.entries(def.cost)) refund[k] = Math.floor(v * 0.8);
      grantReward(refund);
    }
    state.bay[cellIdx] = null;
    R09.Audio.click(0.7);
    emit("stateChanged");
    return true;
  }

  function repairBayModule(cellIdx) {
    const slot = state.bay[cellIdx];
    if (!slot || !slot.damaged || !canAfford({ ti: 8, si: 5 })) return false;
    spend({ ti: 8, si: 5 });
    slot.damaged = false;
    R09.Audio.chime();
    fx("bayBuild", { cellIdx });
    toast("Module réparé !", "green");
    emit("stateChanged");
    return true;
  }

  function unlockLog(logId) {
    const def = D.LOGS.find((l) => l.id === logId);
    if (!def || !state.logs[logId] || state.logs[logId].discovered) return;
    state.logs[logId].discovered = true;
    if (!def.encrypted) {
      state.logs[logId].decrypted = true;
      state.stats.logsDecrypted++;
    }
    toast(`Bande #${def.num} récupérée (« ${def.title} »)`, "amber");
  }

  function completeLogDecryption(logId) {
    const def = D.LOGS.find((l) => l.id === logId);
    if (!def || !state.logs[logId] || state.logs[logId].decrypted) return false;
    if (def.dataCost && !spend({ data: def.dataCost })) return false;
    state.logs[logId].decrypted = true;
    state.stats.logsDecrypted++;
    R09.Audio.chime();
    toast(`Bande #${def.num} décryptée !`, "green");
    checkAct4Trigger();
    save();
    emit("stateChanged");
    return true;
  }

  function getDecryptedCount() {
    return Object.values(state.logs).filter((l) => l.decrypted).length;
  }

  function checkAct4Trigger() {
    if (state.act >= 4) return;
    if (state.compartments.archive && getDecryptedCount() >= 5) {
      state.act = 4;
      unlockLog("log_11");
      state.badges.logs = true;
      state.badges.orbit = true;
      R09.Audio.alertBeep();
      toast("ACTE IV — Dérive orbitale ! Touchez le Cœur pour les Protocoles Finaux.", "red");
      save();
    }
  }

  function fireMeteorLaser(targetX, targetY) {
    if (!state.crisis || state.crisis.id !== "micrometeors" || state.crisis.phase !== "active") return false;
    if (state.crisis.meteorsLeft <= 0 || state.res.energy < 14) return false;
    state.res.energy -= 14;
    state.crisis.meteorsLeft -= 1;
    R09.Audio.laser();
    fx("laser", { x: targetX, y: targetY });
    if (state.crisis.meteorsLeft <= 0) {
      state.stats.crisesHandled++;
      state.crisis = null;
      state.nextCrisisAt = state.simTime + 250 + Math.random() * 90;
      toast("Essaim neutralisé au laser !", "green");
    }
    emit("stateChanged");
    return true;
  }

  function clearMagStorm() {
    if (!state.crisis || state.crisis.id !== "mag_storm" || state.res.data < 12) return false;
    state.res.data -= 12;
    state.stats.crisesHandled++;
    R09.Audio.chime();
    state.crisis = null;
    state.nextCrisisAt = state.simTime + 250 + Math.random() * 90;
    toast("Orage magnétique filtré !", "green");
    emit("stateChanged");
    return true;
  }

  function advanceProtocol(protoId, completedInteractive = false) {
    const proto = D.PROTOCOLS.find((p) => p.id === protoId);
    if (!proto || (proto.requiresFlag && !state.flags[proto.requiresFlag])) return false;
    const step = state.protocols[protoId] || 0;
    const stage = proto.stages[step];
    if (!stage || !canAfford(stage.cost)) return false;

    if (stage.interactive && !completedInteractive) {
      try { localStorage.setItem(PRE_END_KEY, JSON.stringify(state)); } catch (e) {}
      if (proto.finaleType === "scope") {
        emit("openOscilloscope", {
          title: "ÉMISSION FINALE — BALISE",
          subtitle: "Verrouillez l'antenne sur la porteuse 121.5 MHz.",
          hard: true,
          onSuccess: () => advanceProtocol(protoId, true)
        });
      } else if (proto.finaleType === "burn") {
        emit("openBurnFinale", { protoId, onSuccess: () => advanceProtocol(protoId, true) });
      } else if (proto.finaleType === "harmony") {
        emit("openFramePuzzle", {
          title: "SYNCHRONISATION FINALE — ÉCHO",
          puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [1, 7, 2, 6], coupling: true },
          onSuccess: () => advanceProtocol(protoId, true)
        });
      }
      return true;
    }

    spend(stage.cost);
    state.protocols[protoId] = step + 1;
    R09.Audio.chime();
    fx("restore", { roomId: "core" });
    toast(`${proto.name} · ${stage.name} achevé !`, "green");

    if (state.protocols[protoId] >= proto.stages.length) {
      state.flags.endingReached = protoId;
      paused = true;
      save();
      emit("openEnding", proto);
    } else {
      save();
    }
    emit("stateChanged");
    return true;
  }

  function restorePreEnding() {
    try {
      const raw = localStorage.getItem(PRE_END_KEY);
      if (raw) { state = JSON.parse(raw); paused = false; save(); emit("stateChanged"); return true; }
    } catch (e) {}
    return false;
  }

  function tick(rawDt) {
    if (!state) return;
    if (dynamoCooldown > 0) dynamoCooldown = Math.max(0, dynamoCooldown - rawDt);
    flywheelVel = Math.max(0, flywheelVel - rawDt * 8.5);
    if (paused) return;

    const dt = Math.min(rawDt, 0.5) * speed;
    state.simTime += dt;

    const prevAngle = state.orbitAngle;
    state.orbitAngle += (Math.PI * 2 / D.ORBIT_PERIOD) * dt;
    if (Math.floor(state.orbitAngle / (Math.PI * 2)) > Math.floor(prevAngle / (Math.PI * 2))) state.orbits += 1;

    D.TARGETS.forEach((t) => {
      const ts = state.targetsState[t.id];
      if (ts) ts.angle = (ts.angle + t.speed * dt + Math.PI * 20) % (Math.PI * 2);
    });

    const rates = computeRates();
    const cap = getEnergyCap();

    state.res.energy = Math.max(0, Math.min(cap, state.res.energy + rates.energyNet * dt));
    state.res.ti = Math.max(0, state.res.ti + rates.tiRate * dt);
    state.res.si = Math.max(0, state.res.si + rates.siRate * dt);
    state.res.cells = Math.max(0, state.res.cells + rates.cellsRate * dt);
    state.res.data = Math.max(0, state.res.data + rates.dataRate * dt);

    if (state.res.energy <= 0.05 && rates.energyNet < -0.1) {
      let tripped = false;
      ["heater", "cooler", "sensors", "deflector", "stabilizer"].forEach((bk) => {
        if (state.breakers[bk]) { state.breakers[bk] = false; tripped = true; }
      });
      if (tripped) {
        R09.Audio.alertBeep();
        toast("Batterie vide : disjoncteurs coupés par sécurité.", "red");
      }
    }

    state.temp = Math.max(-70, Math.min(95, state.temp + rates.tempDelta * dt));
    if (state.overheatCooldown > 0) {
      state.overheatCooldown = Math.max(0, state.overheatCooldown - dt);
    } else if (state.temp >= 85) {
      state.overheatCooldown = 12;
      state.breakers.heater = false;
      R09.Audio.alertBeep();
      toast("Surchauffe (>85°C) ! Pause thermique 12s.", "red");
    }

    if (state.act >= 4 && !state.flags.endingReached) {
      state.altitude = Math.min(425.0, state.altitude + rates.altRate * dt);
      if (state.altitude < 290.0) {
        state.altitude = 318.0;
        state.res.energy = Math.max(0, state.res.energy - 20);
        R09.Audio.alertBeep();
        toast("Propulseurs de secours : altitude remontée à 318 km.", "red");
      }
    }

    const magSlow = (state.crisis && state.crisis.id === "mag_storm" && state.crisis.phase === "active") ? 0.6 : 1.0;
    for (let i = state.drones.missions.length - 1; i >= 0; i--) {
      const m = state.drones.missions[i];
      if (m.encounterPending) continue;
      m.elapsed += dt * magSlow;
      const target = D.TARGETS.find((t) => t.id === m.targetId);
      const ts = state.targetsState[m.targetId];

      if (!m.encounterTriggered && m.elapsed >= m.totalTime * 0.5) {
        m.encounterTriggered = true;
        if (target && target.encounter && !ts.explored) {
          m.encounterPending = true;
          R09.Audio.ping();
          emit("openEncounter", { mission: m, target });
          continue;
        }
      }

      if (m.elapsed >= m.totalTime) {
        const pl = D.PAYLOADS.find((p) => p.id === m.payloadId) || D.PAYLOADS[0];
        const cargoMult = state.upgrades.drone_ion ? 1.25 : 1.0;
        const gains = {};
        const parts = [];
        for (const [k, baseVal] of Object.entries(target.yields)) {
          if (!baseVal) continue;
          const val = Math.max(1, Math.round(baseVal * (pl.mult[k] || 1) * cargoMult));
          gains[k] = val;
          parts.push(`+${val} ${k === "ti" ? "Ti" : k === "si" ? "Si" : k === "cells" ? "Iso" : "Ko"}`);
        }
        grantReward(gains);
        R09.Audio.ping();
        fx("droneDock", { droneNum: m.droneNum, label: parts.join(" ") });
        toast(`DRN-0${m.droneNum} rentré : ${parts.join(", ")}`, "green");
        state.drones.missions.splice(i, 1);
      }
    }

    if (state.act >= 3 && !state.flags.endingReached) {
      if (!state.crisis && state.simTime >= state.nextCrisisAt) {
        const pick = D.CRISES[Math.floor(Math.random() * D.CRISES.length)];
        state.crisis = { id: pick.id, phase: "warning", timer: pick.warnSec, meteorsLeft: pick.id === "micrometeors" ? 3 : 0 };
        R09.Audio.alertBeep();
        toast(`Pré-alerte : ${pick.name} (${pick.warnSec}s)`, "amber");
      } else if (state.crisis) {
        state.crisis.timer -= dt;
        const cDef = D.CRISES.find((c) => c.id === state.crisis.id);
        if (state.crisis.phase === "warning" && state.crisis.timer <= 0) {
          state.crisis.phase = "active";
          state.crisis.timer = cDef.durSec;
          R09.Audio.alertBeep();
        } else if (state.crisis.phase === "active" && state.crisis.timer <= 0) {
          if (state.crisis.id === "micrometeors" && state.crisis.meteorsLeft > 0) {
            const deflectorUp = state.breakers.deflector && rates.bayStats.deflectorCount > 0;
            if (!deflectorUp) {
              const cand = [];
              state.bay.forEach((slot, idx) => { if (slot && !slot.damaged) cand.push(idx); });
              if (cand.length > 0) {
                const hit = cand[Math.floor(Math.random() * cand.length)];
                state.bay[hit].damaged = true;
                toast(`Impact météorite : alvéole #${hit + 1} endommagée.`, "red");
              }
            } else {
              toast("Déflecteur EM : essaim repoussé sans dégât !", "green");
            }
          }
          state.stats.crisesHandled++;
          state.crisis = null;
          state.nextCrisisAt = state.simTime + 240 + Math.random() * 100;
        }
      }
    }

    saveTimer += rawDt;
    if (saveTimer >= 5) { saveTimer = 0; save(); }
  }

  function getCurrentDirective() {
    if (state.flags.endingReached) return "Mission achevée — rechargez avant le final pour explorer une autre fin.";
    if (!state.flags.breakersUnlocked) return `Tournez la manivelle ou touchez le Cœur (${state.res.energy.toFixed(0)}/10 Wh)`;
    if (!state.compartments.solar) return "Activez CHAUFF. en bas (-40°C) puis touchez la salle SOLAIRE (22 Wh)";
    if (!state.compartments.thermal) return "Montez à -15°C puis touchez la salle THERMIQUE (36 Wh)";
    if (!state.compartments.core) return "Atteignez 0°C puis touchez le CŒUR pour le calibrage (48 Wh)";
    if (!state.compartments.radar) return "Montez à +10°C puis touchez le HANGAR RADAR (70 Wh)";
    if (!state.compartments.bay) return "Explorez l'ORBITE, débloquez l'Anneau Moyen et restaurez la BAIE 4×4";
    if (!state.compartments.archive) return "Aménagez la BAIE 4×4 et restaurez les BANQUES MÉMOIRE (bas-gauche)";
    if (state.act < 4) return `Décodez les bandes magnétiques dans BANDES (${getDecryptedCount()}/5 requis)`;
    return "Orbite décroissante : touchez le CŒUR (ou le chantier externe) pour votre Protocole Final";
  }

  function save() {
    if (!state) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1 && parsed.res && parsed.compartments) {
          state = parsed;
          if (!state.badges) state.badges = { orbit: false, bay: false, logs: false };
          if ("radar" in state.badges) { state.badges.orbit = state.badges.radar; delete state.badges.radar; }
          return true;
        }
      }
    } catch (e) {}
    state = createFreshState();
    return false;
  }

  function resetCampaign() {
    state = createFreshState();
    paused = false; speed = 1;
    save(); emit("stateChanged");
  }

  function exportSaveString() {
    try { return btoa(unescape(encodeURIComponent(JSON.stringify(state)))); } catch (e) { return ""; }
  }

  function importSaveString(str) {
    try {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
      if (!parsed || parsed.version !== 1 || !parsed.res) return false;
      state = parsed; paused = false; save(); emit("stateChanged"); return true;
    } catch (e) { return false; }
  }

  return {
    init() { load(); },
    getState: () => state,
    isPaused: () => paused,
    setPaused(v) { paused = !!v; emit("stateChanged"); },
    togglePause() { paused = !paused; R09.Audio.click(); emit("stateChanged"); return paused; },
    getSpeed: () => speed,
    toggleSpeed() { speed = speed === 1 ? 2 : 1; R09.Audio.click(speed === 2 ? 1.2 : 0.9); emit("stateChanged"); return speed; },
    getFlywheelVel: () => flywheelVel,
    getOrbitInfo, isTargetInWindow, getUnlockedRing, getVisibleTargets,
    cellZone, getModuleDef, computeBayStats, getEnergyCap, computeRates, canAfford,
    crankDynamo, toggleBreaker, restoreCompartment, buyUpgrade,
    setPayload, getFreeDrones, launchDrone, resolveEncounter, deployBeacon,
    placeBayModule, moveBayModule, dismantleBayModule, repairBayModule,
    completeLogDecryption, getDecryptedCount, fireMeteorLaser, clearMagStorm,
    advanceProtocol, restorePreEnding, getCurrentDirective,
    tick, save, resetCampaign, exportSaveString, importSaveString, onEvent
  };
})();
