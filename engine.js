/* ==========================================================================
   RELAIS 09 — Core Simulation Engine, Bay Adjacency Solver & Save System
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Engine = (function () {
  const SAVE_KEY = "relais09_save_v1";
  const PRE_END_KEY = "relais09_pre_end_v1";
  const D = R09.Data;

  let state = null;
  let paused = false;
  let speed = 1; // 1 or 2
  let dynamoCooldown = 0;
  let saveTimer = 0;
  let listeners = [];

  // Create fresh campaign state
  function createFreshState() {
    const targetsState = {};
    D.TARGETS.forEach((t) => {
      targetsState[t.id] = {
        angle: t.angle0,
        explored: false,
        beacon: false
      };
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
      orbitAngle: 0.35, // Start in daylight (~60s before first eclipse)
      orbits: 1,
      altitude: 420.0,
      act: 1,
      temp: -62.0,
      overheatCooldown: 0,
      res: {
        energy: 4.0,
        ti: 0,
        si: 0,
        cells: 0,
        data: 0
      },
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
      protocols: {
        balise: 0,
        retour: 0,
        echo: 0
      },
      crisis: null,
      nextCrisisAt: 999999,
      badges: {
        radar: false,
        bay: false,
        logs: false
      },
      stats: {
        dynamoClicks: 0,
        droneFlights: 0,
        crisesHandled: 0,
        logsDecrypted: 1
      },
      console: [
        { ts: "00:00", text: "RÉVEIL D'URGENCE — Bus primaire hors ligne. Température critique (-62°C).", cls: "amber" },
        { ts: "00:00", text: "Actionnez la dynamo auxiliaire pour amorcer le tableau de disjoncteurs.", cls: "" }
      ]
    };
  }

  function formatSimTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function addConsole(text, cls = "") {
    if (!state) return;
    state.console.unshift({
      ts: formatSimTime(state.simTime),
      text,
      cls
    });
    if (state.console.length > 42) state.console.pop();
  }

  function emit(eventName, payload) {
    listeners.forEach((fn) => {
      try { fn(eventName, payload); } catch (e) { console.error(e); }
    });
  }

  function onEvent(fn) {
    listeners.push(fn);
  }

  // ========================================================================
  // ORBITAL HELPERS
  // ========================================================================
  function getOrbitInfo() {
    const frac = ((state.orbitAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI * 2);
    const isDay = frac < D.SUNLIT_RATIO;
    const remFrac = isDay ? (D.SUNLIT_RATIO - frac) : (1 - frac);
    const remSec = Math.ceil(remFrac * D.ORBIT_PERIOD);
    return { frac, isDay, remSec };
  }

  // Transfer window on radar: angle between -0.75 rad and +0.75 rad (top-right arc)
  function isTargetInWindow(targetId) {
    const ts = state.targetsState[targetId];
    if (!ts) return false;
    let a = ts.angle % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    // Green transfer arc sits around top (-PI/2 => 3*PI/2 = 4.712 rad, +- 0.78 rad)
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
  // 4x4 MODULAR BAY ADJACENCY SOLVER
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
    const agg = {
      energyDay: 0,
      energyNight: 0,
      energyUse: 0,
      capBonus: 0,
      tiRate: 0,
      siRate: 0,
      dataRate: 0,
      cellUse: 0,
      heatNet: 0,
      droneSpeedMult: 1,
      deflectorCount: 0,
      occupiedCount: 0
    };

    // Pass 1: detect damaged & calculator overheating (adjacent to reactor with no radiator cooling either)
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
          }
        }
      }
    }

    // Pass 2: compute synergies & aggregate rates
    for (let i = 0; i < 16; i++) {
      const zone = cellZone(i);
      const slot = bay[i];
      const info = {
        zone,
        active: false,
        overheated: calcOverheated[i],
        damaged: !!(slot && slot.damaged),
        synergies: [],
        badge: ""
      };
      cellsInfo[i] = info;

      if (!slot) continue;
      agg.occupiedCount++;
      const def = getModuleDef(slot.id);
      if (!def) continue;

      if (slot.damaged) {
        info.synergies.push({ cls: "syn-neg", text: "ENDOMMAGÉ — Réparation requise." });
        info.badge = "HS";
        continue;
      }

      if (calcOverheated[i]) {
        info.synergies.push({ cls: "syn-neg", text: "SURCHAUFFE — Adjacent à un Réacteur sans Radiateur !" });
        info.badge = "CHAUD";
        continue;
      }

      info.active = true;
      const nbs = getNeighbors(i);
      const coreMult = zone === "core" ? 1.15 : 1.0;

      if (def.id === "panneau") {
        const adjSolar = nbs.filter((ni) => bay[ni] && !bay[ni].damaged && bay[ni].id === "panneau").length;
        const gen = def.energyDay + adjSolar * 0.45;
        agg.energyDay += gen;
        agg.heatNet += def.heat;
        if (adjSolar > 0) {
          info.synergies.push({ cls: "syn-pos", text: `+${(adjSolar * 0.45).toFixed(2)} Wh/s (réseau solaire ×${adjSolar})` });
          info.badge = `+${adjSolar}`;
        }
      } else if (def.id === "batterie") {
        const adjBat = nbs.filter((ni) => bay[ni] && !bay[ni].damaged && bay[ni].id === "batterie").length;
        const cap = Math.round((def.capBonus + adjBat * 18) * coreMult);
        agg.capBonus += cap;
        if (zone === "core") info.synergies.push({ cls: "syn-pos", text: "+15% capacité (NOYAU blindé)" });
        if (adjBat > 0) info.synergies.push({ cls: "syn-pos", text: `+${adjBat * 18} Wh (banque accu ×${adjBat})` });
        if (adjBat > 0 || zone === "core") info.badge = `+${cap}`;
      } else if (def.id === "fonderie") {
        const hasReactor = nbs.some((ni) => bay[ni] && !bay[ni].damaged && bay[ni].id === "reacteur");
        const mult = (hasReactor ? 1.5 : 1.0) * coreMult;
        agg.tiRate += def.tiRate * mult;
        agg.energyUse += def.energyUse;
        agg.heatNet += def.heat;
        if (hasReactor) {
          info.synergies.push({ cls: "syn-pos", text: "+50% rendement (couplage Réacteur)" });
          info.badge = "+50%";
        }
        if (zone === "core") info.synergies.push({ cls: "syn-pos", text: "+15% rendement (NOYAU)" });
      } else if (def.id === "fablab") {
        const hasCalc = nbs.some((ni) => bay[ni] && !bay[ni].damaged && !calcOverheated[ni] && bay[ni].id === "calculateur");
        const mult = (hasCalc ? 1.5 : 1.0) * coreMult;
        agg.siRate += def.siRate * mult;
        agg.energyUse += def.energyUse;
        agg.heatNet += def.heat;
        if (hasCalc) {
          info.synergies.push({ cls: "syn-pos", text: "+50% rendement (guidage Calculateur)" });
          info.badge = "+50%";
        }
        if (zone === "core") info.synergies.push({ cls: "syn-pos", text: "+15% rendement (NOYAU)" });
      } else if (def.id === "reacteur") {
        const hasFuel = state.res.cells > 0.05;
        const prod = (hasFuel ? def.energyConst : def.energyIdle) * coreMult;
        agg.energyDay += prod;
        agg.energyNight += prod;
        if (hasFuel) agg.cellUse += def.cellUse;
        agg.heatNet += def.heat;
        if (zone === "core") {
          info.synergies.push({ cls: "syn-pos", text: "+15% puissance (NOYAU blindé)" });
          info.badge = "+15%";
        }
        if (!hasFuel) {
          info.synergies.push({ cls: "syn-neu", text: "Mode veille isotopique (+2.2 Wh/s, sans cellule)." });
        }
      } else if (def.id === "radiateur") {
        const hotCount = nbs.filter((ni) =>
          bay[ni] && !bay[ni].damaged && (bay[ni].id === "reacteur" || bay[ni].id === "fonderie" || bay[ni].id === "fablab")
        ).length;
        const cool = def.coolBase + hotCount * def.coolPerHot;
        agg.heatNet -= cool;
        if (hotCount > 0) {
          info.synergies.push({ cls: "syn-pos", text: `-${(hotCount * def.coolPerHot).toFixed(1)}°C/s (échange direct ×${hotCount})` });
          info.badge = `-${cool.toFixed(1)}°`;
        } else {
          info.badge = `-${cool.toFixed(1)}°`;
        }
      } else if (def.id === "calculateur") {
        agg.dataRate += def.dataRate * coreMult;
        agg.energyUse += def.energyUse;
        agg.heatNet += def.heat;
        agg.droneSpeedMult += def.droneSpeedBonus;
        if (zone === "core") {
          info.synergies.push({ cls: "syn-pos", text: "+15% calcul (NOYAU blindé)" });
          info.badge = "+15%";
        }
      } else if (def.id === "bouclier") {
        agg.deflectorCount += 1;
        if (state.breakers.deflector) {
          agg.energyUse += def.energyUse;
          agg.heatNet += def.heat;
          info.badge = "ON";
        } else {
          info.synergies.push({ cls: "syn-neu", text: "En veille — activez le disjoncteur DÉFLECTEUR EM." });
          info.badge = "VEIL";
        }
      }
    }

    return { cellsInfo, agg };
  }

  // ========================================================================
  // STATION RATES & CAPACITIES
  // ========================================================================
  function getEnergyCap() {
    let cap = 40;
    D.COMPARTMENTS.forEach((c) => {
      if (state.compartments[c.id]) cap += c.capBonus;
    });
    const bayStats = computeBayStats();
    cap += bayStats.agg.capBonus;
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

    let energyIn = 0;
    let energyOut = 0;
    let tempDelta = 0;
    let tiRate = 0;
    let siRate = 0;
    let cellsRate = 0;
    let dataRate = 0;

    // 1. Primary Solar Wing + Bay Solar
    const shuttersOpen = state.breakers.solarShutters;
    const flareActive = state.crisis && state.crisis.id === "solar_flare" && state.crisis.phase === "active";

    if (orbit.isDay && shuttersOpen) {
      if (state.compartments.solar) {
        energyIn += 3.2 + (state.upgrades.solar_coat ? 2.0 : 0);
      }
      energyIn += bayStats.agg.energyDay;
    }
    // Night-only / constant bay energy (reactors)
    energyIn += bayStats.agg.energyNight;
    // Note: reactors were added to both energyDay & energyNight in bayStats; avoid double count on day
    if (orbit.isDay && shuttersOpen) {
      energyIn -= bayStats.agg.energyNight;
    }

    // 2. Auxiliary Core constant output
    if (state.compartments.core) {
      energyIn += 1.6;
    }

    // 3. Breakers draw & effects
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
    if (state.breakers.deflector && state.compartments.bay) {
      energyOut += 1.5;
    }
    if (state.breakers.stabilizer && state.act >= 4) {
      energyOut += 2.2;
    }

    // 4. Ambient deep-space thermal loss
    let spaceChill = state.compartments.thermal ? -0.45 : -0.88;
    if (!orbit.isDay) spaceChill *= 1.2; // slightly colder in eclipse
    if (state.crisis && state.crisis.id === "valve_freeze" && state.crisis.phase === "active") {
      const shieldMult = state.upgrades.thermal_shield ? 0.65 : 1.0;
      spaceChill *= (1 + 1.1 * shieldMult);
    }
    // Equilibrium pull toward -70C so it doesn't cool forever past -70
    if (state.temp > -68) {
      tempDelta += spaceChill;
    }

    // 5. Solar flare heat if shutters open
    if (flareActive && shuttersOpen) {
      const shieldMult = state.upgrades.thermal_shield ? 0.65 : 1.0;
      tempDelta += 3.1 * shieldMult;
      energyIn += 1.5; // overload surge
    }

    // 6. Bay industrial production & heat (only if bay restored and not thermally tripped)
    if (state.compartments.bay) {
      const hasPower = state.res.energy > 0.5 || (energyIn >= energyOut + bayStats.agg.energyUse);
      if (hasPower && state.overheatCooldown <= 0) {
        energyOut += bayStats.agg.energyUse;
        tiRate += bayStats.agg.tiRate * eff;
        siRate += bayStats.agg.siRate * eff;
        dataRate += bayStats.agg.dataRate * eff;
        cellsRate -= bayStats.agg.cellUse;
        tempDelta += bayStats.agg.heatNet;
      } else {
        // Radiators still cool passively!
        if (bayStats.agg.heatNet < 0) tempDelta += bayStats.agg.heatNet;
      }
    }

    // 7. Autonomous Beacons passive harvest
    D.TARGETS.forEach((t) => {
      if (state.targetsState[t.id] && state.targetsState[t.id].beacon) {
        tiRate += (t.beaconRate.ti || 0);
        siRate += (t.beaconRate.si || 0);
        cellsRate += (t.beaconRate.cells || 0);
        dataRate += (t.beaconRate.data || 0);
      }
    });

    // 8. Act IV orbital altitude drift
    let altRate = 0;
    if (state.act >= 4 && !state.flags.endingReached) {
      altRate = -0.055; // Gentle ~3.3 km/min base decay
      if (state.breakers.stabilizer && state.res.energy > 1) {
        altRate += 0.065; // Stabilizer gently climbs back up!
      }
      if (state.breakers.deflector && bayStats.agg.deflectorCount > 0 && state.res.energy > 1) {
        altRate += 0.025 * Math.min(2, bayStats.agg.deflectorCount);
      }
    }

    return {
      energyIn,
      energyOut,
      energyNet: energyIn - energyOut,
      tempDelta,
      tiRate,
      siRate,
      cellsRate,
      dataRate,
      altRate,
      bayStats,
      eff
    };
  }

  // ========================================================================
  // COST CHECKS & SPENDING
  // ========================================================================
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
    dynamoCooldown = 0.28;
    R09.Audio.dynamo();

    // Unlock breakers at 10 Wh
    if (!state.flags.breakersUnlocked && state.res.energy >= 10) {
      state.flags.breakersUnlocked = true;
      addConsole("BUS AUXILIAIRE ALIMENTÉ — Tableau de disjoncteurs et schéma structurel en ligne.", "green");
      R09.Audio.chime();
    }
    emit("stateChanged");
    return true;
  }

  function toggleBreaker(id) {
    if (!(id in state.breakers)) return;
    state.breakers[id] = !state.breakers[id];
    R09.Audio.breaker(state.breakers[id]);
    emit("stateChanged");
  }

  function restoreCompartment(id, skipScope = false) {
    const comp = D.COMPARTMENTS.find((c) => c.id === id);
    if (!comp || state.compartments[id]) return false;
    if (state.temp < comp.minTemp) return false;
    if (!canAfford(comp.cost)) return false;

    if (comp.requiresScope && !skipScope) {
      emit("openOscilloscope", {
        title: "CALIBRAGE — CŒUR AUXILIAIRE",
        subtitle: "Alignez l'onde verte sur la porteuse ambre pour verrouiller le générateur interne.",
        onSuccess: () => {
          restoreCompartment(id, true);
        }
      });
      return true;
    }

    spend(comp.cost);
    state.compartments[id] = true;
    R09.Audio.chime();
    addConsole(`COMPARTIMENT RESTAURÉ : ${comp.name} (+${comp.capBonus} Wh cap.).`, "green");

    if (id === "solar") {
      state.breakers.solarShutters = true;
      addConsole("Aile photovoltaïque déployée. Surveillez les phases d'éclipse sur la bande orbitale.", "amber");
    } else if (id === "core") {
      state.flags.coreCalibrated = true;
      unlockLog("log_02");
      state.badges.logs = true;
      addConsole("Cœur auxiliaire synchronisé (+1.6 Wh/s). Archive #02 détectée.", "green");
    } else if (id === "radar") {
      state.act = Math.max(state.act, 2);
      state.badges.radar = true;
      addConsole("ACTE II — Coupole Radar en ligne. Drone autonome DRN-01 prêt dans le hangar.", "amber");
    } else if (id === "bay") {
      state.act = Math.max(state.act, 3);
      state.badges.bay = true;
      unlockLog("log_07");
      state.badges.logs = true;
      state.nextCrisisAt = state.simTime + 130; // Gentle 2-min grace before first crisis
      addConsole("ACTE III — Baie Modulaire 4×4 pressurisée. Optimisez vos synergies thermiques.", "amber");
    } else if (id === "archive") {
      unlockLog("log_08");
      state.badges.logs = true;
      addConsole("Banques Mémoire restaurées. Le Décodeur de Trames est opérationnel dans ARCHIVES.", "green");
      checkAct4Trigger();
    }

    save();
    emit("stateChanged");
    return true;
  }

  function buyUpgrade(id) {
    const up = D.UPGRADES.find((u) => u.id === id);
    if (!up || state.upgrades[id]) return false;
    if (!canAfford(up.cost)) return false;

    spend(up.cost);
    state.upgrades[id] = true;
    R09.Audio.chime();

    if (up.effect === "addDrone") {
      state.drones.count += 1;
      addConsole(`Hangar : Drone DRN-0${state.drones.count} assemblé et opérationnel.`, "green");
    } else if (up.effect === "unlockRing2") {
      addConsole("Radar étendu à l'Anneau Moyen : 3 nouveaux échos détectés !", "amber");
      state.badges.radar = true;
    } else if (up.effect === "unlockRing3") {
      addConsole("Télémétrie profonde active : Anneau Haut accessible sur le Radar !", "amber");
      state.badges.radar = true;
    } else {
      addConsole(`Amélioration installée : ${up.name}.`, "green");
    }
    save();
    emit("stateChanged");
    return true;
  }

  // ========================================================================
  // DRONES & RADAR ACTIONS
  // ========================================================================
  function setPayload(payloadId) {
    state.drones.selectedPayload = payloadId;
    R09.Audio.click(1.1);
    emit("stateChanged");
  }

  function getFreeDrones() {
    return Math.max(0, state.drones.count - state.drones.missions.length);
  }

  function launchDrone(targetId) {
    const target = D.TARGETS.find((t) => t.id === targetId);
    if (!target) return false;
    if (getFreeDrones() <= 0) return false;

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
      droneNum,
      targetId,
      payloadId: state.drones.selectedPayload,
      totalTime,
      elapsed: 0,
      inWindow,
      encounterTriggered: false,
      encounterPending: false
    });
    state.stats.droneFlights++;
    R09.Audio.ping();
    addConsole(
      `DRN-0${droneNum} lancé vers ${target.name} (${totalTime}s${inWindow ? ", fenêtre optimale !" : ""}).`,
      inWindow ? "green" : ""
    );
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
    if (choice.log) {
      unlockLog(choice.log);
      state.badges.logs = true;
    }
    if (choice.flag) {
      state.flags[choice.flag] = true;
    }

    R09.Audio.chime();
    addConsole(`${target.name} — ${choice.result}`, "green");
    checkAct4Trigger();
    save();
    emit("stateChanged");
  }

  function deployBeacon(targetId) {
    if (!state.upgrades.beacons_tech) return false;
    const target = D.TARGETS.find((t) => t.id === targetId);
    const ts = state.targetsState[targetId];
    if (!target || !ts || !ts.explored || ts.beacon) return false;
    if (!canAfford(target.beaconCost)) return false;

    spend(target.beaconCost);
    ts.beacon = true;
    R09.Audio.chime();
    addConsole(`Balise autonome ancrée sur ${target.name} — flux de récolte continu activé.`, "green");
    save();
    emit("stateChanged");
    return true;
  }

  // ========================================================================
  // 4x4 MODULAR BAY ACTIONS
  // ========================================================================
  function placeBayModule(cellIdx, modId) {
    if (cellIdx < 0 || cellIdx >= 16) return false;
    if (state.bay[cellIdx]) return false;
    const def = getModuleDef(modId);
    if (!def) return false;
    if (def.hullOnly && cellZone(cellIdx) !== "hull") return false;
    if (!canAfford(def.cost)) return false;

    spend(def.cost);
    state.bay[cellIdx] = { id: modId, damaged: false };
    R09.Audio.click(0.85);
    addConsole(`Baie [${cellIdx + 1}] : ${def.name} installé.`, "green");
    save();
    emit("stateChanged");
    return true;
  }

  function moveBayModule(fromIdx, toIdx) {
    if (fromIdx === toIdx) return false;
    const src = state.bay[fromIdx];
    const dst = state.bay[toIdx];
    if (!src) return false;
    const srcDef = getModuleDef(src.id);
    if (srcDef.hullOnly && cellZone(toIdx) !== "hull") return false;
    if (dst) {
      const dstDef = getModuleDef(dst.id);
      if (dstDef.hullOnly && cellZone(fromIdx) !== "hull") return false;
    }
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
      for (const [k, v] of Object.entries(def.cost)) {
        refund[k] = Math.floor(v * 0.8);
      }
      grantReward(refund);
    }
    state.bay[cellIdx] = null;
    R09.Audio.click(0.7);
    addConsole(`Baie [${cellIdx + 1}] : ${def ? def.name : "Module"} démantelé (80% récupéré).`, "");
    emit("stateChanged");
    return true;
  }

  function repairBayModule(cellIdx) {
    const slot = state.bay[cellIdx];
    if (!slot || !slot.damaged) return false;
    const cost = { ti: 8, si: 5 };
    if (!canAfford(cost)) return false;
    spend(cost);
    slot.damaged = false;
    R09.Audio.chime();
    addConsole(`Baie [${cellIdx + 1}] : module réparé et remis sous tension.`, "green");
    emit("stateChanged");
    return true;
  }

  // ========================================================================
  // LOGS & ARCHIVES
  // ========================================================================
  function unlockLog(logId) {
    const def = D.LOGS.find((l) => l.id === logId);
    if (!def || !state.logs[logId]) return;
    if (!state.logs[logId].discovered) {
      state.logs[logId].discovered = true;
      if (!def.encrypted) {
        state.logs[logId].decrypted = true;
        state.stats.logsDecrypted++;
      }
      addConsole(`Archive #${def.num} (${def.title}) ajoutée aux Banques Mémoire.`, "amber");
    }
  }

  function completeLogDecryption(logId) {
    const def = D.LOGS.find((l) => l.id === logId);
    if (!def || !state.logs[logId] || state.logs[logId].decrypted) return false;
    if (def.dataCost && !spend({ data: def.dataCost })) return false;

    state.logs[logId].decrypted = true;
    state.stats.logsDecrypted++;
    R09.Audio.chime();
    addConsole(`Archive #${def.num} décryptée : « ${def.title} ».`, "green");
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
      state.badges.radar = true;
      R09.Audio.alertBeep();
      addConsole("ACTE IV — Dérive orbitale détectée ! Les 3 Protocoles Finaux sont déverrouillés dans STATION.", "red");
      addConsole("Nouvelle signature anormale détectée sur l'Anneau Haut du Radar (« ÉCHO-0 »).", "amber");
      save();
    }
  }

  // ========================================================================
  // CRISES RESOLUTION ACTIONS
  // ========================================================================
  function fireMeteorLaser() {
    if (!state.crisis || state.crisis.id !== "micrometeors" || state.crisis.phase !== "active") return false;
    if (state.crisis.meteorsLeft <= 0) return false;
    if (state.res.energy < 14) return false;
    state.res.energy -= 14;
    state.crisis.meteorsLeft -= 1;
    R09.Audio.ping();
    addConsole(`Laser de pointage : trajectoire déviée (${state.crisis.meteorsLeft} restante(s)).`, "green");
    if (state.crisis.meteorsLeft <= 0) {
      state.crisis.resolved = true;
      state.stats.crisesHandled++;
      addConsole("Essaim de micrométéorites entièrement neutralisé.", "green");
      state.crisis = null;
      state.nextCrisisAt = state.simTime + 250 + Math.random() * 90;
    }
    emit("stateChanged");
    return true;
  }

  function clearMagStorm() {
    if (!state.crisis || state.crisis.id !== "mag_storm") return false;
    if (state.res.data < 12) return false;
    state.res.data -= 12;
    state.stats.crisesHandled++;
    R09.Audio.chime();
    addConsole("Filtre de phase appliqué : interférence magnétique dissipée.", "green");
    state.crisis = null;
    state.nextCrisisAt = state.simTime + 250 + Math.random() * 90;
    emit("stateChanged");
    return true;
  }

  // ========================================================================
  // ACT IV: FINAL PROTOCOLS
  // ========================================================================
  function advanceProtocol(protoId, completedInteractive = false) {
    const proto = D.PROTOCOLS.find((p) => p.id === protoId);
    if (!proto) return false;
    if (proto.requiresFlag && !state.flags[proto.requiresFlag]) return false;

    const stageIdx = state.protocols[protoId] || 0;
    const stage = proto.stages[stageIdx];
    if (!stage) return false;
    if (!canAfford(stage.cost)) return false;

    if (stage.interactive && !completedInteractive) {
      // Save snapshot right before the finale so player can replay other endings!
      try {
        localStorage.setItem(PRE_END_KEY, JSON.stringify(state));
      } catch (e) {}

      if (proto.finaleType === "scope") {
        emit("openOscilloscope", {
          title: "TRANSMISSION FINALE — PROTOCOLE BALISE",
          subtitle: "Verrouillez l'antenne hyper-gain sur la porteuse terrestre 121.5 MHz.",
          hard: true,
          onSuccess: () => advanceProtocol(protoId, true)
        });
      } else if (proto.finaleType === "burn") {
        emit("openBurnFinale", {
          protoId,
          onSuccess: () => advanceProtocol(protoId, true)
        });
      } else if (proto.finaleType === "harmony") {
        emit("openFramePuzzle", {
          title: "SYNCHRONISATION FINALE — PROTOCOLE ÉCHO",
          puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [1, 7, 2, 6], coupling: true },
          onSuccess: () => advanceProtocol(protoId, true)
        });
      }
      return true;
    }

    spend(stage.cost);
    state.protocols[protoId] = stageIdx + 1;
    R09.Audio.chime();
    addConsole(`${proto.name} — ${stage.name} complété.`, "green");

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
      if (raw) {
        state = JSON.parse(raw);
        paused = false;
        save();
        emit("stateChanged");
        return true;
      }
    } catch (e) {}
    return false;
  }

  // ========================================================================
  // MAIN SIMULATION LOOP TICK
  // ========================================================================
  function tick(rawDt) {
    if (!state) return;
    if (dynamoCooldown > 0) dynamoCooldown = Math.max(0, dynamoCooldown - rawDt);
    if (paused) return;

    const dt = Math.min(rawDt, 0.5) * speed;
    state.simTime += dt;

    // 1. Orbital progression
    const prevAngle = state.orbitAngle;
    state.orbitAngle += (Math.PI * 2 / D.ORBIT_PERIOD) * dt;
    if (Math.floor(state.orbitAngle / (Math.PI * 2)) > Math.floor(prevAngle / (Math.PI * 2))) {
      state.orbits += 1;
    }

    // 2. Orbital target rotation
    D.TARGETS.forEach((t) => {
      const ts = state.targetsState[t.id];
      if (ts) ts.angle = (ts.angle + t.speed * dt + Math.PI * 20) % (Math.PI * 2);
    });

    // 3. Resources & temperature
    const rates = computeRates();
    const cap = getEnergyCap();

    state.res.energy = Math.max(0, Math.min(cap, state.res.energy + rates.energyNet * dt));
    state.res.ti = Math.max(0, state.res.ti + rates.tiRate * dt);
    state.res.si = Math.max(0, state.res.si + rates.siRate * dt);
    state.res.cells = Math.max(0, state.res.cells + rates.cellsRate * dt);
    state.res.data = Math.max(0, state.res.data + rates.dataRate * dt);

    // If battery hits 0, auto-trip draining breakers safely so player isn't stuck
    if (state.res.energy <= 0.05 && rates.energyNet < -0.1) {
      let tripped = false;
      ["heater", "cooler", "sensors", "deflector", "stabilizer"].forEach((bk) => {
        if (state.breakers[bk]) {
          state.breakers[bk] = false;
          tripped = true;
        }
      });
      if (tripped) {
        R09.Audio.alertBeep();
        addConsole("DÉLESTAGE AUTOMATIQUE — Batterie vide, disjoncteurs ouverts par sécurité.", "red");
      }
    }

    // Temperature
    state.temp = Math.max(-70, Math.min(95, state.temp + rates.tempDelta * dt));
    if (state.overheatCooldown > 0) {
      state.overheatCooldown = Math.max(0, state.overheatCooldown - dt);
    } else if (state.temp >= 85) {
      state.overheatCooldown = 12;
      state.breakers.heater = false;
      R09.Audio.alertBeep();
      addConsole("MISE EN SÉCURITÉ THERMIQUE (>85°C) — Modules industriels en pause 12s.", "red");
    }

    // 4. Act IV orbital altitude
    if (state.act >= 4 && !state.flags.endingReached) {
      state.altitude = Math.min(425.0, state.altitude + rates.altRate * dt);
      if (state.altitude < 290.0) {
        // Emergency reserve thrusters — non-punitive safeguard
        state.altitude = 318.0;
        state.res.energy = Math.max(0, state.res.energy - 20);
        R09.Audio.alertBeep();
        addConsole("PROPULSEURS DE SECOURS — Orbite remontée à 318 km (-20 Wh). Activez le Stabilisateur !", "red");
      }
    }

    // 5. Drone Missions
    const magSlow = (state.crisis && state.crisis.id === "mag_storm" && state.crisis.phase === "active") ? 0.6 : 1.0;
    for (let i = state.drones.missions.length - 1; i >= 0; i--) {
      const m = state.drones.missions[i];
      if (m.encounterPending) continue;

      m.elapsed += dt * magSlow;
      const target = D.TARGETS.find((t) => t.id === m.targetId);
      const ts = state.targetsState[m.targetId];

      // Halfway mark = arrival at target! Trigger first-contact encounter if unexplored
      if (!m.encounterTriggered && m.elapsed >= m.totalTime * 0.5) {
        m.encounterTriggered = true;
        if (target && target.encounter && !ts.explored) {
          m.encounterPending = true;
          R09.Audio.ping();
          emit("openEncounter", { mission: m, target });
          continue;
        }
      }

      // Mission complete = drone returned to Relais 09
      if (m.elapsed >= m.totalTime) {
        const pl = D.PAYLOADS.find((p) => p.id === m.payloadId) || D.PAYLOADS[0];
        const cargoMult = state.upgrades.drone_ion ? 1.25 : 1.0;
        const gains = {};
        const summaryParts = [];
        for (const [k, baseVal] of Object.entries(target.yields)) {
          if (!baseVal) continue;
          const val = Math.max(1, Math.round(baseVal * (pl.mult[k] || 1) * cargoMult));
          gains[k] = val;
          const lbl = k === "ti" ? "Ti" : k === "si" ? "Si" : k === "cells" ? "Iso" : "Ko";
          summaryParts.push(`+${val} ${lbl}`);
        }
        grantReward(gains);
        R09.Audio.ping();
        addConsole(`DRN-0${m.droneNum} revenu de ${target.name} : ${summaryParts.join(", ")}.`, "green");
        state.drones.missions.splice(i, 1);
      }
    }

    // 6. Slow Tactical Crises (Act III & IV)
    if (state.act >= 3 && !state.flags.endingReached) {
      if (!state.crisis && state.simTime >= state.nextCrisisAt) {
        const pool = D.CRISES;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        state.crisis = {
          id: pick.id,
          phase: "warning",
          timer: pick.warnSec,
          meteorsLeft: pick.id === "micrometeors" ? 3 : 0
        };
        R09.Audio.alertBeep();
        addConsole(`PRÉ-ALERTE : ${pick.name} dans ${pick.warnSec}s.`, "amber");
      } else if (state.crisis) {
        state.crisis.timer -= dt;
        const cDef = D.CRISES.find((c) => c.id === state.crisis.id);
        if (state.crisis.phase === "warning" && state.crisis.timer <= 0) {
          state.crisis.phase = "active";
          state.crisis.timer = cDef.durSec;
          R09.Audio.alertBeep();
          addConsole(`ALERTE ACTIVE : ${cDef.name} !`, "red");
        } else if (state.crisis.phase === "active" && state.crisis.timer <= 0) {
          // End of crisis
          if (state.crisis.id === "micrometeors" && state.crisis.meteorsLeft > 0) {
            const deflectorUp = state.breakers.deflector && rates.bayStats.deflectorCount > 0;
            if (!deflectorUp) {
              // Gently damage 1 random undamaged bay module if any
              const candidates = [];
              state.bay.forEach((slot, idx) => {
                if (slot && !slot.damaged) candidates.push(idx);
              });
              if (candidates.length > 0) {
                const hit = candidates[Math.floor(Math.random() * candidates.length)];
                state.bay[hit].damaged = true;
                addConsole(`Impact micrométéorite : alvéole [${hit + 1}] endommagée (réparable dans BAIE 4×4).`, "red");
              }
            } else {
              addConsole("Déflecteur EM : essaim de micrométéorites dévié sans dommage !", "green");
            }
          } else {
            addConsole(`Fin d'alerte : ${cDef.name} dissipée.`, "green");
          }
          state.stats.crisesHandled++;
          state.crisis = null;
          state.nextCrisisAt = state.simTime + 240 + Math.random() * 100;
        }
      }
    }

    // 7. Auto-save every 5 seconds
    saveTimer += rawDt;
    if (saveTimer >= 5) {
      saveTimer = 0;
      save();
    }
  }

  // ========================================================================
  // CURRENT DIRECTIVE GENERATOR (Always clear next step, zero spoilers)
  // ========================================================================
  function getCurrentDirective() {
    if (state.flags.endingReached) {
      return "Mission accomplie. Vous pouvez consulter le bilan ou recharger avant le protocole final.";
    }
    if (!state.flags.breakersUnlocked) {
      return `Actionnez la dynamo auxiliaire jusqu'à 10 Wh (${state.res.energy.toFixed(1)}/10 Wh) pour réveiller le tableau de disjoncteurs.`;
    }
    if (!state.compartments.solar) {
      return "Allumez le CHAUFFAGE pour atteindre -40°C et restaurez l'Aile Photovoltaïque (22 Wh).";
    }
    if (!state.compartments.thermal) {
      return "Profitez des phases ensoleillées pour monter à -15°C et restaurer la Boucle Thermique (36 Wh).";
    }
    if (!state.compartments.core) {
      return "Atteignez 0°C et lancez le calibrage oscilloscope du Cœur Auxiliaire (48 Wh).";
    }
    if (!state.compartments.radar) {
      return "Stabilisez la température à +10°C et restaurez la Coupole Radar & Hangar (70 Wh) pour lancer l'Acte II.";
    }
    if (!state.compartments.bay) {
      return "Explorez le champ de débris via l'onglet RADAR, débloquez l'Anneau Moyen et restaurez la Baie Modulaire 4×4.";
    }
    if (!state.compartments.archive) {
      return "Bâtissez vos modules dans la BAIE 4×4 (gérez chaleur & synergies) et restaurez les Banques Mémoire.";
    }
    if (state.act < 4) {
      const dec = getDecryptedCount();
      return `Décodez les archives corrompues dans l'onglet ARCHIVES (${dec}/5 requis pour déverrouiller la suite).`;
    }
    return "Orbite décroissante active : maintenez l'altitude et achevez l'un des Protocoles Finaux dans STATION.";
  }

  // ========================================================================
  // SAVE / LOAD / EXPORT / IMPORT
  // ========================================================================
  function save() {
    if (!state) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1 && parsed.res && parsed.compartments) {
          state = parsed;
          return true;
        }
      }
    } catch (e) {}
    state = createFreshState();
    return false;
  }

  function resetCampaign() {
    state = createFreshState();
    paused = false;
    speed = 1;
    save();
    emit("stateChanged");
  }

  function exportSaveString() {
    try {
      return btoa(unescape(encodeURIComponent(JSON.stringify(state))));
    } catch (e) {
      return "";
    }
  }

  function importSaveString(str) {
    try {
      const json = decodeURIComponent(escape(atob(str.trim())));
      const parsed = JSON.parse(json);
      if (!parsed || parsed.version !== 1 || !parsed.res) return false;
      state = parsed;
      paused = false;
      save();
      emit("stateChanged");
      return true;
    } catch (e) {
      return false;
    }
  }

  return {
    init() { load(); },
    getState() { return state; },
    isPaused() { return paused; },
    setPaused(v) { paused = !!v; emit("stateChanged"); },
    togglePause() { paused = !paused; R09.Audio.click(); emit("stateChanged"); return paused; },
    getSpeed() { return speed; },
    toggleSpeed() { speed = speed === 1 ? 2 : 1; R09.Audio.click(speed === 2 ? 1.2 : 0.9); emit("stateChanged"); return speed; },
    getDynamoCooldown() { return dynamoCooldown; },
    formatSimTime,
    getOrbitInfo,
    isTargetInWindow,
    getUnlockedRing,
    getVisibleTargets,
    cellZone,
    getModuleDef,
    computeBayStats,
    getEnergyCap,
    computeRates,
    canAfford,
    crankDynamo,
    toggleBreaker,
    restoreCompartment,
    buyUpgrade,
    setPayload,
    getFreeDrones,
    launchDrone,
    resolveEncounter,
    deployBeacon,
    placeBayModule,
    moveBayModule,
    dismantleBayModule,
    repairBayModule,
    completeLogDecryption,
    getDecryptedCount,
    fireMeteorLaser,
    clearMagStorm,
    advanceProtocol,
    restorePreEnding,
    getCurrentDirective,
    tick,
    save,
    resetCampaign,
    exportSaveString,
    importSaveString,
    onEvent
  };
})();
