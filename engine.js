/* ==========================================================================
   STRATE ZÉRO — Turn-Based Tactical Engine, Exact Live Preview Solver,
   Vertical Physics (Heat/Water/Adjacency), Branching Map & Meta-Progression
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.Engine = (function () {
  const D = SZ.Data;
  const META_KEY = "strate_zero_meta_v1";
  const RUN_KEY  = "strate_zero_run_v1";

  let meta = null;
  let run = null;
  let listeners = [];

  function onEvent(fn) { listeners.push(fn); }
  function emit(ev, data) {
    listeners.forEach((fn) => { try { fn(ev, data); } catch (e) { console.error(e); } });
  }
  function toast(text, cls = "") { emit("toast", { text, cls }); }

  function pickRand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ========================================================================
  // META-PROGRESSION (BASE DE SURFACE)
  // ========================================================================
  function freshMeta() {
    return {
      version: 1,
      cores: 0,
      bestDepth: 0,
      wins: 0,
      runsPlayed: 0,
      maxAscension: 1,
      selectedChassis: "anvil",
      selectedAscension: 1,
      unlockedChassis: { anvil: true },
      upgrades: {}
    };
  }

  function loadMeta() {
    try {
      const raw = localStorage.getItem(META_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.version === 1) { meta = p; return; }
      }
    } catch (e) {}
    meta = freshMeta();
  }

  function saveMeta() {
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {}
  }

  function getMetaLv(id) { return (meta && meta.upgrades && meta.upgrades[id]) || 0; }

  function buyMetaUpgrade(id) {
    const def = D.META_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const lv = getMetaLv(id);
    if (lv >= def.maxLv) return false;
    const cost = def.baseCost + lv * def.stepCost;
    if (meta.cores < cost) return false;
    meta.cores -= cost;
    meta.upgrades[id] = lv + 1;
    SZ.Audio.chime();
    saveMeta();
    emit("metaChanged");
    return true;
  }

  function unlockChassis(id) {
    const ch = D.CHASSIS.find((c) => c.id === id);
    if (!ch || meta.unlockedChassis[id] || meta.cores < ch.unlockCost) return false;
    meta.cores -= ch.unlockCost;
    meta.unlockedChassis[id] = true;
    meta.selectedChassis = id;
    SZ.Audio.chime();
    saveMeta();
    emit("metaChanged");
    return true;
  }

  function selectChassis(id) {
    if (!meta.unlockedChassis[id]) return false;
    meta.selectedChassis = id;
    SZ.Audio.click(1.05);
    saveMeta();
    emit("metaChanged");
    return true;
  }

  function selectAscension(lv) {
    if (lv < 1 || lv > meta.maxAscension) return false;
    meta.selectedAscension = lv;
    SZ.Audio.click(1.1);
    saveMeta();
    emit("metaChanged");
    return true;
  }

  // ========================================================================
  // RUN HELPERS
  // ========================================================================
  function hasRelic(id) { return !!(run && run.relics.includes(id)); }
  function getChassis() { return D.CHASSIS.find((c) => c.id === run.chassisId) || D.CHASSIS[0]; }
  function getAscension() { return D.ASCENSIONS[(run.ascension || 1) - 1] || D.ASCENSIONS[0]; }
  function getStratum() { return D.STRATA[(run.stratum || 1) - 1] || D.STRATA[0]; }

  function getOverheatLimit() {
    return getChassis().overheatLimit + (hasRelic("thermal_guard") ? 15 : 0);
  }

  function makeCrewMember(roleId, deckIdx, existingNames) {
    const pool = D.CREW_NAMES.filter((n) => !existingNames.includes(n));
    const name = pool.length ? pickRand(pool) : "Spéc. #" + (existingNames.length + 1);
    const trait = pickRand(D.TRAITS).id;
    return {
      uid: "c_" + Date.now() + "_" + Math.floor(Math.random() * 9999),
      name,
      role: roleId,
      trait,
      deckIdx,
      fatigue: 0, // 0..100
      rank: 1,    // 1 or 2 (promoted +25%)
      movedThisTurn: false,
      restedBoost: false
    };
  }

  function makeDeck(deckId) {
    return {
      id: deckId,
      lv: 1,
      branch: null, // "A" or "B" when lv === 2
      temp: 22,
      water: 0,     // 0..3
      steam: 0
    };
  }

  // ========================================================================
  // START / SAVE / LOAD RUN
  // ========================================================================
  function startNewRun() {
    const ch = D.CHASSIS.find((c) => c.id === meta.selectedChassis) || D.CHASSIS[0];
    const asc = meta.selectedAscension || 1;
    const maxHull = ch.maxHull + getMetaLv("meta_hull") * 10;
    const startScrap = 20 + getMetaLv("meta_scrap") * 15;
    const startMorale = Math.min(100, 72 + getMetaLv("meta_morale") * 8);

    const decks = ch.startDecks.map((id) => makeDeck(id));
    const names = [];
    const crew = ch.startCrew.map((roleId, i) => {
      const targetIdx = i === 0 ? 4 : i === 1 ? 2 : i === 2 ? 1 : 0;
      const m = makeCrewMember(roleId, Math.min(4, targetIdx), names);
      names.push(m.name);
      return m;
    });

    const relics = [ch.startRelic];
    if (getMetaLv("meta_relic") > 0) {
      const pool = D.RELICS.filter((r) => !relics.includes(r.id));
      if (pool.length) relics.push(pickRand(pool).id);
    }

    run = {
      version: 1,
      chassisId: ch.id,
      ascension: asc,
      stratum: 1,
      totalDepth: 0,
      hull: maxHull,
      maxHull,
      scrap: startScrap,
      coresEarned: 0,
      morale: startMorale,
      rerolls: 1 + getMetaLv("meta_reroll"),
      relics,
      decks,
      crew,
      bonusSteamNextTurn: 0,
      steamMax: ch.baseSteam + getMetaLv("meta_steam"),
      steamLeft: ch.baseSteam + getMetaLv("meta_steam"),
      ventedThisTurn: false,
      map: generateStratumMap(1),
      sector: null,
      pendingDraft: null,
      pendingEvent: null,
      pendingShop: null,
      status: "map", // "map" | "drill" | "victory" | "defeat"
      stats: { turns: 0, sectors: 0, bosses: 0, threatsBlocked: 0 }
    };

    meta.runsPlayed += 1;
    saveMeta();
    saveRun();
    SZ.Audio.chime();
    emit("runStarted");
    return run;
  }

  function saveRun() {
    try {
      if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run));
      else localStorage.removeItem(RUN_KEY);
    } catch (e) {}
  }

  function loadRun() {
    try {
      const raw = localStorage.getItem(RUN_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.version === 1 && p.decks && p.decks.length === 5) {
          run = p;
          return true;
        }
      }
    } catch (e) {}
    run = null;
    return false;
  }

  function abandonRun() {
    if (run && run.coresEarned > 0 && run.status !== "victory" && run.status !== "defeat") {
      bankRunCores(false);
    }
    run = null;
    saveRun();
    emit("metaChanged");
  }

  function bankRunCores(isVictory) {
    if (!run || run._banked) return;
    run._banked = true;
    const ascMult = getAscension().coreBonus;
    const metaMult = 1 + getMetaLv("meta_cores") * 0.2;
    const victoryBonus = isVictory ? 25 : 0;
    const total = Math.max(4, Math.round((run.coresEarned + Math.floor(run.totalDepth / 65) + victoryBonus) * ascMult * metaMult));
    run.finalCoresBanked = total;
    meta.cores += total;
    if (run.totalDepth > meta.bestDepth) meta.bestDepth = Math.round(run.totalDepth);
    if (isVictory) {
      meta.wins += 1;
      if (run.ascension >= meta.maxAscension && meta.maxAscension < 5) {
        meta.maxAscension += 1;
      }
    }
    saveMeta();
  }

  // ========================================================================
  // BRANCHING VERTICAL GEOLOGICAL MAP GENERATOR (6 Rows + Boss Row)
  // ========================================================================
  function generateStratumMap(stratumNum) {
    // 6 rows of 2-3 nodes + 1 boss node at row 6 (total 7 steps per stratum -> 28 nodes per full run!)
    const rowSizes = [2, 3, 2, 3, 2, 2, 1];
    const rows = [];

    for (let r = 0; r < rowSizes.length; r++) {
      const cnt = rowSizes[r];
      const rowNodes = [];
      for (let c = 0; c < cnt; c++) {
        let type = "drill";
        if (r === 6) {
          type = "boss";
        } else if (r === 0) {
          type = c === 0 ? "drill" : "rich";
        } else if (r === 2) {
          type = c === 0 ? "workshop" : "camp";
        } else if (r === 4) {
          type = c === 0 ? "hazard" : "workshop";
        } else if (r === 5) {
          type = c === 0 ? "camp" : "rich";
        } else {
          const pool = ["drill", "rich", "hazard", "camp"];
          type = pool[(r + c + stratumNum + Math.floor(Math.random() * 2)) % pool.length];
        }
        rowNodes.push({
          id: `s${stratumNum}_r${r}_c${c}`,
          row: r, col: c, colsInRow: cnt,
          type,
          next: [],
          visited: false
        });
      }
      rows.push(rowNodes);
    }

    // Connect each row cleanly to next row so every node has >=1 outgoing and >=1 incoming link
    for (let r = 0; r < rows.length - 1; r++) {
      const cur = rows[r];
      const nxt = rows[r + 1];
      cur.forEach((node, idx) => {
        if (nxt.length === 1) {
          node.next.push(nxt[0].id);
        } else {
          // Proportional index mapping + 1 neighbor branch
          const mapped = Math.min(nxt.length - 1, Math.round((idx / Math.max(1, cur.length - 1)) * (nxt.length - 1)));
          node.next.push(nxt[mapped].id);
          const alt = mapped + 1 < nxt.length ? mapped + 1 : mapped - 1;
          if (alt >= 0 && alt !== mapped && (cur.length <= nxt.length || Math.random() < 0.6)) {
            node.next.push(nxt[alt].id);
          }
        }
      });
      // Ensure every node in nxt has at least one parent
      nxt.forEach((tn, tidx) => {
        const hasParent = cur.some((cn) => cn.next.includes(tn.id));
        if (!hasParent) {
          const parentIdx = Math.min(cur.length - 1, tidx);
          cur[parentIdx].next.push(tn.id);
        }
      });
    }

    return {
      stratum: stratumNum,
      rows,
      currentNodeId: null,
      availableIds: rows[0].map((n) => n.id)
    };
  }

  function findMapNode(id) {
    if (!run || !run.map) return null;
    for (const row of run.map.rows) {
      for (const n of row) if (n.id === id) return n;
    }
    return null;
  }

  function enterMapNode(nodeId) {
    if (!run || run.status !== "map") return false;
    if (!run.map.availableIds.includes(nodeId)) return false;
    const node = findMapNode(nodeId);
    if (!node) return false;

    node.visited = true;
    run.map.currentNodeId = nodeId;
    run.map.availableIds = node.next.slice();
    SZ.Audio.click(1.1);

    if (node.type === "workshop") {
      openWorkshopNode();
      saveRun();
      return true;
    }
    if (node.type === "camp") {
      openCampEventNode();
      saveRun();
      return true;
    }

    // Drilling encounter: drill, rich, hazard, or boss
    startSectorCombat(node);
    saveRun();
    return true;
  }

  // ========================================================================
  // SECTOR DRILLING COMBAT SETUP
  // ========================================================================
  function startSectorCombat(node) {
    const st = getStratum();
    const asc = getAscension();
    const isBoss = node.type === "boss";

    let targetDepth = Math.round((isBoss ? st.boss.depth : st.sectorDepth) * asc.depthMult);
    if (node.type === "rich") targetDepth = Math.round(targetDepth * 1.15);
    if (node.type === "hazard") targetDepth = Math.round(targetDepth * 1.2);

    run.status = "drill";
    run.sector = {
      nodeId: node.id,
      nodeType: node.type,
      isBoss,
      name: isBoss ? st.boss.name
        : node.type === "rich" ? "VEINE RICHE"
        : node.type === "hazard" ? "FAILLE INSTABLE"
        : "FORAGE STANDARD",
      targetDepth,
      drilled: 0,
      turn: 1,
      threats: []
    };

    // Start-of-sector relics
    if (hasRelic("polar_serum")) {
      run.crew.forEach((c) => { c.fatigue = Math.max(0, c.fatigue - 25); });
    }
    if (hasRelic("bronze_flywheel")) {
      run.bonusSteamNextTurn += 2;
    }

    // Stabilize extreme temperatures slightly between sectors
    run.decks.forEach((dk) => {
      dk.steam = 0;
      dk.temp = Math.round(dk.temp * 0.6 + 22 * 0.4);
      dk.water = Math.max(0, dk.water - 1);
    });

    beginTurn();
    emit("enterDrill");
  }

  function generateTurnThreats() {
    const st = getStratum();
    const asc = getAscension();
    const sec = run.sector;
    const out = [];

    if (sec.isBoss) {
      const pat = st.boss.pattern[(sec.turn - 1) % st.boss.pattern.length];
      out.push(scaleThreat(pat, asc.threatMult));
      // On Boss turns >= 3 or Ascension >= 3, add a secondary stratum hazard!
      if (sec.turn >= 3 || run.ascension >= 3) {
        const extra = pickRand(st.threats);
        out.push(scaleThreat(extra, asc.threatMult * 0.75));
      }
    } else {
      const count = (sec.nodeType === "hazard" || (run.stratum >= 3 && sec.turn % 2 === 0)) ? 2 : 1;
      const pool = shuffle(st.threats);
      for (let i = 0; i < count; i++) {
        out.push(scaleThreat(pool[i % pool.length], asc.threatMult * (sec.nodeType === "hazard" ? 1.15 : 1.0)));
      }
    }
    return out;
  }

  function scaleThreat(t, mult) {
    return {
      ...t,
      val: Math.round((t.val || 0) * mult),
      targets: t.targets ? t.targets.slice() : [4]
    };
  }

  function computeTurnSteamMax() {
    const ch = getChassis();
    let s = ch.baseSteam + getMetaLv("meta_steam");
    // Passive boiler steam
    run.decks.forEach((dk, idx) => {
      const flooded = dk.water >= 2 && !hasRelic("diving_bell");
      if (dk.id === "boiler" && !flooded) {
        s += (dk.lv === 2 && dk.branch === "A") ? 2 : 1;
        if (hasRelic("twin_nozzle") && getEffectiveCrewOnDeck(idx).some((c) => c.role === "stoker")) {
          s += 1;
        }
      }
    });
    if (hasRelic("miner_lantern") && run.morale >= 75) s += 1;
    if (hasRelic("aux_generator") && run.hull < run.maxHull * 0.5) s += 2;
    s += (run.bonusSteamNextTurn || 0);
    return Math.min(12, Math.max(2, s));
  }

  function beginTurn() {
    run.decks.forEach((dk) => { dk.steam = 0; });
    run.crew.forEach((c) => { c.movedThisTurn = false; });
    run.ventedThisTurn = false;

    const maxS = computeTurnSteamMax();
    run.bonusSteamNextTurn = 0;
    run.steamMax = maxS;
    run.steamLeft = maxS;
    run.sector.threats = generateTurnThreats();
    emit("stateChanged");
  }

  // ========================================================================
  // PLAYER TACTICAL ACTIONS DURING A TURN
  // ========================================================================
  function setDeckSteam(deckIdx, delta) {
    if (!run || run.status !== "drill") return false;
    const dk = run.decks[deckIdx];
    if (!dk) return false;
    const def = D.DECKS[dk.id];
    const next = dk.steam + delta;
    if (next < 0 || next > def.maxSteam) return false;
    if (delta > 0 && run.steamLeft < delta) return false;

    dk.steam = next;
    run.steamLeft -= delta;
    SZ.Audio.valve(delta > 0);
    emit("stateChanged");
    return true;
  }

  function moveCrew(crewUid, targetDeckIdx) {
    if (!run || targetDeckIdx < 0 || targetDeckIdx > 4) return false;
    const member = run.crew.find((c) => c.uid === crewUid);
    if (!member || member.deckIdx === targetDeckIdx) return false;
    // Limit 2 crew per deck for readability
    const inTarget = run.crew.filter((c) => c.deckIdx === targetDeckIdx);
    if (inTarget.length >= 2) {
      // Swap with the first crew member there!
      inTarget[0].deckIdx = member.deckIdx;
    }
    member.deckIdx = targetDeckIdx;
    member.movedThisTurn = true;
    SZ.Audio.click(1.15);
    emit("stateChanged");
    return true;
  }

  function ventDeck(deckIdx) {
    if (!run || run.status !== "drill") return false;
    if (run.ventedThisTurn) {
      toast("Purge déjà utilisée ce tour.", "red");
      return false;
    }
    const dk = run.decks[deckIdx];
    if (!dk || dk.temp < 45) {
      toast("Ce pont n'a pas besoin de purge (< 45°C).", "");
      return false;
    }
    dk.temp = Math.max(20, dk.temp - 35);
    run.ventedThisTurn = true;
    SZ.Audio.hiss();
    emit("fx", { type: "vent", deckIdx });

    if (hasRelic("live_steam")) {
      run.sector.drilled += 42;
      toast("Vapeur Vive : purge redirigée (+42 m de forage !)", "green");
      emit("fx", { type: "drillBurst", amount: 42 });
      checkSectorComplete();
    } else {
      toast(`Purge thermique sur ${D.DECKS[dk.id].short} (-35°C).`, "green");
    }
    emit("stateChanged");
    return true;
  }

  // ========================================================================
  // EXACT TURN SOLVER (Shared by LIVE PREVIEW and COMMIT!)
  // ========================================================================
  function getEffectiveCrewOnDeck(deckIdx, crewList, decksList) {
    const crew = crewList || run.crew;
    const decks = decksList || run.decks;
    const direct = crew.filter((c) => c.deckIdx === deckIdx);
    // Relay deck projects its specialist(s) to adjacent decks (idx-1, idx+1)!
    const projected = [];
    [deckIdx - 1, deckIdx + 1].forEach((adj) => {
      if (adj >= 0 && adj <= 4 && decks[adj].id === "relay") {
        const relayFlooded = decks[adj].water >= 2 && !hasRelic("diving_bell");
        if (!relayFlooded) {
          crew.filter((c) => c.deckIdx === adj).forEach((c) => projected.push({ ...c, _projected: true }));
        }
      }
    });
    return direct.concat(projected);
  }

  function simulateTurn(commit = false) {
    if (!run || !run.sector) return null;
    const st = getStratum();
    const limit = getOverheatLimit();

    // Clone deck thermal/water snapshot for clean prediction
    const temps = run.decks.map((d) => d.temp);
    const waters = run.decks.map((d) => d.water);
    const virtualSteam = run.decks.map((d) => d.steam);

    // Relay Branch B: Séquenceur Vapeur (+1 free steam to adjacent decks per steam in Relay)
    run.decks.forEach((dk, i) => {
      if (dk.id === "relay" && dk.lv === 2 && dk.branch === "B" && dk.steam > 0) {
        const flooded = waters[i] >= 2 && !hasRelic("diving_bell");
        if (!flooded) {
          if (i > 0) virtualSteam[i - 1] += dk.steam;
          if (i < 4) virtualSteam[i + 1] += dk.steam;
        }
      }
    });

    // Determine if Infirmary Branch A global crew stim is active
    const stimActive = run.decks.some((dk, i) =>
      dk.id === "infirmary" && dk.lv === 2 && dk.branch === "A" && virtualSteam[i] > 0 && !(waters[i] >= 2 && !hasRelic("diving_bell"))
    );

    // Pre-compute Overcharge multipliers on adjacent decks
    const deckAmp = [1, 1, 1, 1, 1];
    run.decks.forEach((dk, i) => {
      if (dk.id === "overcharge") {
        const flooded = waters[i] >= 2 && !hasRelic("diving_bell");
        const thresh = dk.lv === 2 ? 50 : 55;
        if (!flooded && temps[i] >= thresh) {
          if (dk.lv === 2 && dk.branch === "A") {
            if (i < 4) deckAmp[i + 1] *= 2.0;
          } else if (dk.lv === 2 && dk.branch === "B") {
            if (i > 0) deckAmp[i - 1] *= 1.75;
            if (i < 4) deckAmp[i + 1] *= 1.75;
          } else {
            if (i < 4) deckAmp[i + 1] *= 1.65;
          }
        }
      }
    });

    // Accumulators for the turn
    let drillGain = 0;
    let armorGain = getChassis().id === "anvil" ? 6 : 0;
    let hullHeal = 0;
    let scrapGain = 0;
    let coreGain = 0;
    let moraleDelta = 0;
    let nextTurnSteam = 0;
    let sonarPower = hasRelic("deep_listen") ? 0.25 : 0; // 0..2.0 (1.0 cancels 1st threat, 2.0 cancels 2nd too!)
    let cryoHeatResist = 1.0;
    let drainTotal = 0;
    let globalFatigueHeal = 0;

    if (hasRelic("riveted_plates")) armorGain += 6;
    if (hasRelic("babbage_valve") && run.steamLeft > 0) armorGain += run.steamLeft * 10;
    if (hasRelic("aux_tank") && run.steamLeft > 0) nextTurnSteam += Math.min(2, run.steamLeft);
    if (hasRelic("obsidian_core")) { drillGain += 20; temps[4] += 8; }

    // Morale global multiplier
    const moraleMult = run.morale >= 80 ? 1.15 : run.morale <= 25 ? 0.80 : 1.0;

    // 1. EVALUATE EACH OF THE 5 DECKS
    run.decks.forEach((dk, i) => {
      const def = D.DECKS[dk.id];
      const effCrew = getEffectiveCrewOnDeck(i);
      const hasAmphib = effCrew.some((c) => c.trait === "amphib");
      const isBallastAirlock = dk.id === "airlock" && dk.lv === 2 && dk.branch === "A";
      const isFlooded = waters[i] >= 2 && !hasRelic("diving_bell") && !isBallastAirlock && !hasAmphib;

      // Ambient heat & diving bell cooling
      if (waters[i] > 0 && hasRelic("diving_bell")) temps[i] -= 14;
      if (hasRelic("bilge_siphon") && i === 4 && waters[i] > 0) waters[i] = Math.max(0, waters[i] - 1);

      // Base steam on this deck (+ thrifty trait)
      let stPips = virtualSteam[i];
      if (effCrew.some((c) => c.trait === "thrifty") && stPips > 0) stPips += 0.5;

      // Compute efficiency multiplier (Frozen, Crew fatigue, Traits, Relics, Overcharge)
      let mult = deckAmp[i] * moraleMult;
      const isFrozen = temps[i] < 0 && !(waters[i] > 0 && hasRelic("brine_injector")) && !effCrew.some((c) => c.trait === "coolhead");
      if (isFrozen) mult *= hasRelic("thermal_guard") ? 0.82 : 0.65;
      if (hasRelic("copper_coils") && temps[i] >= 55) mult *= 1.25;
      if (hasRelic("parallel_bus") && dk.lv === 2) mult *= 1.15;
      if (stimActive && effCrew.length > 0) mult *= 1.25;

      // Crew trait & rank bonuses on this deck
      let crewRoleMatch = false;
      effCrew.forEach((c) => {
        const fatiguePen = c.fatigue >= 80 ? 0.65 : 1.0;
        if (c.role === def.preferredRole) crewRoleMatch = true;
        if (c.rank >= 2) mult *= 1.25;
        if (c.restedBoost) mult *= 1.45;
        if (c.movedThisTurn && hasRelic("shift_coffee")) mult *= 1.35;
        if (c.trait === "veteran") mult *= 1.25;
        if (c.trait === "pyro" && temps[i] >= 55) mult *= 1.4;
        if (c.trait === "cryophile" && temps[i] <= 25) mult *= 1.45;
        if (fatiguePen < 1) mult *= fatiguePen;

        // Universal passive traits & role effects
        if (c.trait === "breaker") drillGain += 9;
        if (c.trait === "shielded") armorGain += 6;
        if (c.trait === "scrapper" && !c._projected) scrapGain += 5;
        if (c.trait === "coolhead" && !c._projected) moraleDelta += 4;
        if (c.trait === "amphib" && waters[i] > 0) { waters[i] = Math.max(0, waters[i] - 1); drainTotal++; }
        if (c.trait === "catalyst" && stPips >= 2) { temps[i] += 8; drillGain += 8; }

        if (c.role === "driller") drillGain += (dk.id === "drive" || dk.id === "turbine") ? 12 : 6;
        if (c.role === "stoker") temps[i] += (dk.id === "cryo") ? -10 : 10;
        if (c.role === "mechanic") { armorGain += 6; if (dk.id === "workshop") hullHeal += 4; }
        if (c.role === "geologist") { scrapGain += 6; if (dk.id === "sonar") sonarPower += 0.4; }
        if (c.role === "medic") moraleDelta += 6;
      });

      if (isFlooded) return; // Flooded machinery offline

      // Deck-specific machine execution
      if (dk.id === "drive") {
        if (stPips > 0) {
          let perPip = dk.lv === 2 ? (dk.branch === "A" ? 18 : 16) : 14;
          let g = stPips * perPip;
          if (hasRelic("jackhammer") && dk.steam >= 3) g += 14;
          if (hasRelic("tungsten_bit")) g += 12;
          if (dk.lv === 2 && dk.branch === "B" && temps[i] >= 50) g += 14;
          drillGain += Math.round(g * mult);
          temps[i] += Math.round(stPips * def.baseHeat);
        }
      } else if (dk.id === "boiler") {
        temps[i] += (dk.lv === 2 && dk.branch === "A") ? 16 : 10;
        if (dk.lv === 2 && dk.branch === "B") {
          if (i > 0) temps[i - 1] += 14;
          if (i > 1) temps[i - 2] += 14;
        }
        if (stPips > 0) {
          temps[i] += Math.round(stPips * 14);
          nextTurnSteam += Math.floor(stPips);
        }
      } else if (dk.id === "pump") {
        if (stPips > 0) {
          let cap = Math.round((stPips * 2 + (crewRoleMatch ? 1 : 0)) * mult);
          const targets = (dk.lv === 2 && dk.branch === "B")
            ? [0, 1, 2, 3, 4]
            : [i, i - 1, i + 1].filter((k) => k >= 0 && k <= 4);
          let drainedHere = 0;
          targets.forEach((ti) => {
            while (cap > 0 && waters[ti] > 0) {
              waters[ti] -= 1; cap -= 1; drainedHere += 1; drainTotal += 1;
            }
          });
          if (dk.lv === 2 && dk.branch === "A") nextTurnSteam += drainedHere;
          if (dk.lv === 2 && dk.branch === "B") armorGain += drainedHere * 8;
        }
      } else if (dk.id === "quarters") {
        const warmBonus = (dk.lv === 2 && dk.branch === "A" && temps[i] >= 15 && temps[i] <= 65);
        if (effCrew.length > 0 || stPips > 0) {
          moraleDelta += Math.round(((warmBonus ? 9 : 5) + stPips * 4) * mult);
        }
      } else if (dk.id === "workshop") {
        if (stPips > 0) {
          const m = mult * (crewRoleMatch ? 1.4 : 1.0);
          if (dk.lv === 2 && dk.branch === "A") {
            armorGain += Math.round(stPips * 15 * m);
          } else if (dk.lv === 2 && dk.branch === "B") {
            hullHeal += Math.round(stPips * 9 * m);
            scrapGain += Math.round(stPips * 8 * m);
          } else {
            armorGain += Math.round(stPips * 9 * m);
            hullHeal += Math.round(stPips * 4 * m);
          }
          temps[i] += Math.round(stPips * 4);
        }
      } else if (dk.id === "sonar") {
        if (stPips > 0) {
          if (dk.lv === 2 && dk.branch === "A") {
            sonarPower += stPips * 1.0;
          } else if (dk.lv === 2 && dk.branch === "B") {
            sonarPower += 0.65 * stPips;
            scrapGain += Math.round(12 * stPips * mult);
            coreGain += Math.round(2 * stPips);
          } else {
            sonarPower += 0.5 * stPips;
          }
          temps[i] += 2;
        }
      } else if (dk.id === "cryo") {
        if (stPips > 0) {
          if (dk.lv === 2 && dk.branch === "A") {
            if (i > 0) temps[i - 1] -= 20;
            if (i < 4) temps[i + 1] -= 20;
            temps[i] -= 10;
            armorGain += Math.round(14 * stPips * mult);
            drillGain += Math.round(8 * stPips * mult);
          } else if (dk.lv === 2 && dk.branch === "B") {
            for (let k = 0; k < 5; k++) temps[k] -= 22;
            cryoHeatResist = 0.4;
          } else {
            temps[i] -= Math.round(14 * stPips);
            if (i > 0) temps[i - 1] -= Math.round(12 * stPips);
            if (i < 4) temps[i + 1] -= Math.round(12 * stPips);
            armorGain += Math.round(6 * stPips * mult);
          }
        }
      } else if (dk.id === "greenhouse") {
        const minT = dk.lv === 2 && dk.branch === "B" ? 30 : 20;
        const maxT = dk.lv === 2 ? 75 : 70;
        if (temps[i] >= minT && temps[i] <= maxT) {
          if (dk.lv === 2 && dk.branch === "A") {
            moraleDelta += 10 + stPips * 4;
            globalFatigueHeal += 18;
            hullHeal += 6;
          } else if (dk.lv === 2 && dk.branch === "B") {
            nextTurnSteam += 1;
            moraleDelta += 8 + stPips * 4;
          } else {
            moraleDelta += 6 + stPips * 5;
            globalFatigueHeal += 10;
          }
        }
      } else if (dk.id === "overcharge") {
        temps[i] += 10 + Math.round(stPips * 10);
        if (stPips > 0) drillGain += Math.round(stPips * 10 * mult);
      } else if (dk.id === "airlock") {
        if (isBallastAirlock && waters[i] > 0) {
          armorGain += waters[i] * 12;
        }
        if (stPips > 0) {
          if (dk.lv === 2 && dk.branch === "B") {
            let ejected = 0;
            for (let k = 0; k < 5; k++) { ejected += waters[k]; waters[k] = 0; }
            drillGain += Math.round((22 + ejected * 8) * mult);
          } else {
            armorGain += Math.round(stPips * 11 * mult);
          }
        }
      } else if (dk.id === "turbine") {
        if (stPips > 0) {
          drillGain += Math.round(stPips * 10 * mult);
          temps[i] += Math.round(stPips * 6);
        }
      } else if (dk.id === "extractor") {
        if (stPips > 0) {
          const m = mult * (crewRoleMatch ? 1.45 : 1.0);
          if (dk.lv === 2 && dk.branch === "A") {
            scrapGain += Math.round(16 * stPips * m);
            drillGain += Math.round(12 * stPips * m);
          } else if (dk.lv === 2 && dk.branch === "B") {
            coreGain += Math.round(4 * stPips);
            scrapGain += Math.round(10 * stPips * m);
          } else {
            scrapGain += Math.round(10 * stPips * m);
            drillGain += Math.round(6 * stPips * m);
          }
          temps[i] += Math.round(stPips * 5);
        }
      } else if (dk.id === "infirmary") {
        if (stPips > 0) {
          globalFatigueHeal += Math.round((dk.lv === 2 && dk.branch === "A" ? 35 : 25) * stPips);
          if (crewRoleMatch) moraleDelta += 8;
          if (dk.lv === 2 && dk.branch === "B") { hullHeal += 10; moraleDelta += 10; }
        }
      } else if (dk.id === "relay") {
        if (dk.lv === 2 && dk.branch === "A") moraleDelta += 6;
      }
    });

    // Relics based on water / turbine speed / heat
    const totalWater = waters.reduce((a, b) => a + b, 0);
    if (hasRelic("pressure_cap") && totalWater > 0) drillGain += totalWater * 8;

    // Turbine post-drill check
    run.decks.forEach((dk, i) => {
      if (dk.id === "turbine" && !(waters[i] >= 2 && !hasRelic("diving_bell"))) {
        if (dk.lv === 2 && dk.branch === "B") {
          const hotCnt = temps.filter((t) => t >= 60).length;
          nextTurnSteam += Math.min(3, hotCnt);
        } else if (dk.lv === 2 && dk.branch === "A") {
          if (drillGain >= 40) nextTurnSteam += 2;
        } else {
          if (drillGain >= 35) nextTurnSteam += 1;
        }
      }
    });

    // 2. RESOLVE TELEGRAPHED GEOLOGICAL THREATS (with Sonar Mitigation & Airlock Resistance)
    const hasAirlock = run.decks.some((d) => d.id === "airlock");
    const hasDiamondDrill = run.decks.some((d) => d.id === "drive" && d.lv === 2 && d.branch === "A");
    const hasReactiveWorkshop = run.decks.some((d, idx) => d.id === "workshop" && d.lv === 2 && d.branch === "A" && virtualSteam[idx] > 0);

    let incomingHullDmg = 0;
    let mitigatedCount = 0;
    let sonarPool = sonarPower;
    const threatOutcomes = [];

    run.sector.threats.forEach((th) => {
      const mit = Math.min(1, sonarPool);
      sonarPool = Math.max(0, sonarPool - mit);
      if (mit >= 0.45) mitigatedCount++;
      const rem = 1 - mit;

      let dmg = 0;
      if (th.kind === "hull" || th.kind === "water" || (th.kind === "heat" && th.tempDelta)) {
        dmg = Math.round((th.val || 0) * rem);
        if (th.kind === "hull" && hasDiamondDrill) dmg = Math.round(dmg * 0.5);
        if (th.kind === "water" && hasAirlock) dmg = Math.round(dmg * 0.6);
        if (hasRelic("seismic_dampers") && (run.sector.isBoss || th.id === "quake")) dmg = Math.round(dmg * 0.5);
      }
      incomingHullDmg += dmg;

      // Apply thermal & water threat effects
      if (rem > 0.05) {
        if (th.kind === "ice") {
          const cool = Math.round((th.val || 18) * rem * (hasRelic("thermal_guard") ? 0.5 : 1.0));
          th.targets.forEach((ti) => { temps[ti] -= cool; });
        } else if (th.kind === "heat") {
          const heat = Math.round((th.tempDelta || th.val || 22) * rem * cryoHeatResist);
          th.targets.forEach((ti) => { temps[ti] += heat; });
        }
        if (th.tempDelta && th.kind !== "heat") {
          th.targets.forEach((ti) => { temps[ti] += Math.round(th.tempDelta * rem); });
        }
        if (th.water) {
          const wAdd = Math.max(1, Math.round(th.water * rem * (hasAirlock ? 0.65 : 1.0)));
          waters[th.targets[0]] = Math.min(3, waters[th.targets[0]] + wAdd);
        }
        if (th.morale) moraleDelta += Math.round(th.morale * rem);
      }

      threatOutcomes.push({ id: th.id, name: th.name, kind: th.kind, mitigatedPct: Math.round(mit * 100), dmg });
    });

    if (hasRelic("echo_engine") && mitigatedCount > 0) {
      drillGain += mitigatedCount * 22;
    }

    // 3. VERTICAL PHYSICS: AMBIENT + HEAT CONVECTION + GRAVITY WATER FLOW
    const amb = st.ambientTemp;
    for (let i = 0; i < 5; i++) {
      // Gentle pull toward stratum ambient temperature
      temps[i] += Math.round((amb - temps[i]) * 0.14);
    }

    // Heat rises (i -> i-1), OR descends (i -> i+1) if Rivetage Inversé!
    const convRatio = hasRelic("golden_blower") ? 0.55 : 0.35;
    const convDelta = [0, 0, 0, 0, 0];
    const heatDir = hasRelic("inverted_rivets") ? 1 : -1;
    for (let i = 0; i < 5; i++) {
      const target = i + heatDir;
      if (target >= 0 && target <= 4 && temps[i] > temps[target] + 4) {
        const transfer = Math.round((temps[i] - temps[target]) * convRatio);
        convDelta[i] -= Math.round(transfer * 0.45);
        convDelta[target] += transfer;
      }
    }
    for (let i = 0; i < 5; i++) {
      temps[i] = Math.max(-45, Math.min(130, temps[i] + convDelta[i]));
    }

    // Overheat damage check
    let overheatDmg = 0;
    for (let i = 0; i < 5; i++) {
      if (temps[i] >= limit) overheatDmg += 6;
    }

    // Gravity water drip (bottom-up iteration so water steps 1 deck per turn)
    if (!hasRelic("watertight")) {
      for (let i = 3; i >= 0; i--) {
        if (waters[i] > 0 && waters[i + 1] < 3) {
          waters[i] -= 1;
          waters[i + 1] += 1;
        }
      }
    }

    // 4. HULL DAMAGE CALCULATION (Armor absorbs first, Tempered Steel -4)
    let rawDmg = incomingHullDmg + overheatDmg;
    if (hasRelic("tempered_steel") && rawDmg > 0) rawDmg = Math.max(0, rawDmg - 4);
    const blocked = Math.min(armorGain, rawDmg);
    const netHullDmg = Math.max(0, rawDmg - armorGain);
    if (hasReactiveWorkshop && blocked > 0) drillGain += 10;

    const netHullChange = Math.min(run.maxHull, run.hull + hullHeal) - netHullDmg - run.hull;
    const nextHull = Math.max(0, Math.min(run.maxHull, run.hull + hullHeal - netHullDmg));

    // ====================================================================
    // COMMIT MODE: Apply all calculated changes permanently to run!
    // ====================================================================
    if (commit) {
      run.decks.forEach((dk, i) => {
        dk.temp = temps[i];
        dk.water = waters[i];
      });

      run.hull = nextHull;
      run.scrap += scrapGain;
      run.coresEarned += coreGain;
      run.morale = Math.max(0, Math.min(100, run.morale + moraleDelta));
      run.bonusSteamNextTurn = nextTurnSteam;
      run.sector.drilled += drillGain;
      run.totalDepth += drillGain;
      run.stats.turns += 1;
      run.stats.threatsBlocked += mitigatedCount;

      // Update crew fatigue & restedBoost
      const fatScale = (hasRelic("shift_clock") ? 0.7 : 1.0) * (1 - getMetaLv("meta_morale") * 0.1) * (run.ascension >= 4 ? 1.2 : 1.0);
      run.crew.forEach((c) => {
        const dk = run.decks[c.deckIdx];
        c.restedBoost = false;
        if (dk.id === "quarters") {
          const rec = (dk.lv === 2 && dk.branch === "A" && dk.temp >= 15 && dk.temp <= 65) ? 50 : (35 + dk.steam * 15);
          c.fatigue = Math.max(0, c.fatigue - rec);
          if (dk.lv === 2 && dk.branch === "B") c.restedBoost = true;
        } else {
          let gain = (dk.steam > 0 ? 14 : 6) * fatScale;
          if (c.trait === "tireless") gain *= 0.55;
          if (dk.temp < 0 && c.trait !== "coolhead") gain += 6;
          // Foreman adjacent fatigue reduction
          const adjForeman = run.crew.some((o) => o.uid !== c.uid && o.trait === "foreman" && Math.abs(o.deckIdx - c.deckIdx) <= 1);
          if (adjForeman) gain = Math.max(0, gain - 10);
          c.fatigue = Math.min(100, Math.max(0, Math.round(c.fatigue + gain - globalFatigueHeal)));
        }
      });

      // Audio & Visual FX
      SZ.Audio.drill();
      if (netHullDmg > 0) setTimeout(() => SZ.Audio.thud(), 260);
      emit("fx", { type: "turnResolve", drillGain, netHullDmg, blocked, temps, waters });

      // Check defeat / sector victory / next turn
      if (run.hull <= 0) {
        run.status = "defeat";
        bankRunCores(false);
        saveRun();
        emit("runEnded", { victory: false });
      } else if (!checkSectorComplete()) {
        run.sector.turn += 1;
        beginTurn();
        saveRun();
      }
    }

    return {
      drillGain, armorGain, hullHeal, scrapGain, coreGain, moraleDelta,
      nextTurnSteam, incomingHullDmg, overheatDmg, netHullDmg, blocked,
      netHullChange, nextHull, temps, waters, threatOutcomes, mitigatedCount
    };
  }

  function executeTurn() {
    if (!run || run.status !== "drill") return null;
    return simulateTurn(true);
  }

  function checkSectorComplete() {
    if (!run || !run.sector) return false;
    if (run.sector.drilled < run.sector.targetDepth) return false;

    const sec = run.sector;
    run.stats.sectors += 1;
    if (sec.isBoss) run.stats.bosses += 1;

    // Base sector loot
    let scrapR = sec.isBoss ? 50 : sec.nodeType === "rich" ? 42 : sec.nodeType === "hazard" ? 36 : 26;
    let coreR = sec.isBoss ? 14 : sec.nodeType === "rich" ? 7 : sec.nodeType === "hazard" ? 6 : 4;
    if (hasRelic("mag_compass")) { scrapR = Math.round(scrapR * 1.25); coreR += 2; }
    if (hasRelic("motherlode") && (sec.isBoss || sec.nodeType === "rich")) scrapR += 35;

    run.scrap += scrapR;
    run.coresEarned += coreR;
    SZ.Audio.chime();

    // Check full run victory after Stratum IV Boss!
    if (sec.isBoss && run.stratum >= 4) {
      run.status = "victory";
      bankRunCores(true);
      saveRun();
      emit("runEnded", { victory: true });
      return true;
    }

    // Generate Roguelike Draft Rewards!
    run.pendingDraft = {
      title: sec.isBoss ? `BOSS VAINCU · STRATE ${run.stratum}` : `SECTEUR PERCÉ (+${scrapR} Fer, +${coreR} ◆)`,
      isBoss: sec.isBoss,
      choices: generateDraftChoices(sec.nodeType)
    };
    run.status = "map";
    run.sector = null;
    saveRun();
    emit("openDraft", run.pendingDraft);
    return true;
  }

  // ========================================================================
  // ROGUELIKE DRAFT GENERATOR (Relics, New Decks, A/B Upgrades, Promotions)
  // ========================================================================
  function generateDraftChoices(nodeType) {
    const count = getChassis().draftChoices || 3;
    const choices = [];
    const usedKeys = new Set();

    // Helper: pick an unowned relic
    function makeRelicChoice() {
      const pool = D.RELICS.filter((r) => !run.relics.includes(r.id) && !usedKeys.has("r_" + r.id));
      if (!pool.length) return null;
      const r = pickRand(pool);
      usedKeys.add("r_" + r.id);
      return { kind: "relic", relicId: r.id, title: r.name, tag: `RELIQUE · ${r.tag}`, desc: r.desc };
    }

    // Helper: pick an A or B Level-2 upgrade for an installed lv-1 deck
    function makeUpgradeChoice() {
      const lv1 = run.decks.map((d, i) => ({ d, i })).filter((x) => x.d.lv === 1 && !usedKeys.has("u_" + x.i));
      if (!lv1.length) return null;
      const pick = pickRand(lv1);
      usedKeys.add("u_" + pick.i);
      const def = D.DECKS[pick.d.id];
      const br = Math.random() < 0.5 ? "A" : "B";
      const bDef = br === "A" ? def.branchA : def.branchB;
      return {
        kind: "upgrade", deckIdx: pick.i, branch: br,
        title: `${def.short} → ${bDef.name}`,
        tag: `AMÉLIORATION NIV.2 (${br})`,
        desc: bDef.desc
      };
    }

    // Helper: pick a new Deck blueprint to install on any slot
    function makeNewDeckChoice() {
      const ownedIds = run.decks.map((d) => d.id);
      const pool = Object.values(D.DECKS).filter((d) => !ownedIds.includes(d.id) && !usedKeys.has("d_" + d.id));
      if (!pool.length) return null;
      const d = pickRand(pool);
      usedKeys.add("d_" + d.id);
      return {
        kind: "deck", deckId: d.id,
        title: `Nouveau Pont : ${d.name}`,
        tag: `PONT · ${d.archetype.toUpperCase()}`,
        desc: d.desc
      };
    }

    // Helper: recruit or promote crew
    function makeCrewChoice() {
      if (run.crew.length < 6 && Math.random() < 0.65) {
        const roles = Object.keys(D.ROLES);
        const roleId = pickRand(roles);
        const trait = pickRand(D.TRAITS);
        const rDef = D.ROLES[roleId];
        return {
          kind: "recruit", roleId, traitId: trait.id,
          title: `Recruter : ${rDef.name} (${trait.name})`,
          tag: "ÉQUIPAGE",
          desc: `${rDef.bonus}. Trait ${trait.name} : ${trait.desc}`
        };
      }
      const unp = run.crew.filter((c) => c.rank < 2);
      if (unp.length) {
        const c = pickRand(unp);
        return {
          kind: "promote", crewUid: c.uid,
          title: `Promouvoir ${c.name}`,
          tag: "PROMOTION +25%",
          desc: `${D.ROLES[c.role].name} passe Rang II (+25% efficacité permanente) et récupère toute sa fatigue.`
        };
      }
      return null;
    }

    // Guarantee variety: hazard & boss always guarantee a Relic!
    if (nodeType === "boss" || nodeType === "hazard") {
      const r1 = makeRelicChoice();
      if (r1) choices.push(r1);
    }

    const makers = [makeRelicChoice, makeUpgradeChoice, makeNewDeckChoice, makeCrewChoice];
    let guard = 0;
    while (choices.length < count && guard < 24) {
      guard++;
      const fn = makers[(choices.length + Math.floor(Math.random() * makers.length)) % makers.length];
      const item = fn();
      if (item) choices.push(item);
    }
    return choices;
  }

  function rerollDraft() {
    if (!run || !run.pendingDraft) return false;
    if (run.rerolls > 0) {
      run.rerolls -= 1;
    } else if (run.scrap >= 15) {
      run.scrap -= 15;
    } else {
      return false;
    }
    run.pendingDraft.choices = generateDraftChoices(run.pendingDraft.isBoss ? "boss" : "drill");
    SZ.Audio.click(1.2);
    saveRun();
    emit("openDraft", run.pendingDraft);
    return true;
  }

  function applyDraftChoice(choiceIdx, replaceSlotIdx = null) {
    if (!run || !run.pendingDraft) return false;
    const ch = run.pendingDraft.choices[choiceIdx];
    if (!ch) return false;

    if (ch.kind === "deck" && replaceSlotIdx === null) {
      // Ask UI which slot (0..4) to replace!
      emit("pickDeckSlot", { choiceIdx, deckId: ch.deckId });
      return true;
    }

    if (ch.kind === "relic") {
      run.relics.push(ch.relicId);
      toast(`Relique acquise : ${ch.title}`, "green");
    } else if (ch.kind === "upgrade") {
      const dk = run.decks[ch.deckIdx];
      dk.lv = 2; dk.branch = ch.branch;
      toast(`${ch.title} installé !`, "green");
    } else if (ch.kind === "deck") {
      const oldTemp = run.decks[replaceSlotIdx].temp;
      run.decks[replaceSlotIdx] = makeDeck(ch.deckId);
      run.decks[replaceSlotIdx].temp = oldTemp;
      toast(`Pont ${replaceSlotIdx + 1} remplacé par ${D.DECKS[ch.deckId].name} !`, "green");
    } else if (ch.kind === "recruit") {
      const m = makeCrewMember(ch.roleId, 0, run.crew.map((c) => c.name));
      m.trait = ch.traitId;
      run.crew.push(m);
      toast(`${m.name} rejoint l'équipage !`, "green");
    } else if (ch.kind === "promote") {
      const m = run.crew.find((c) => c.uid === ch.crewUid);
      if (m) { m.rank = 2; m.fatigue = 0; toast(`${m.name} promu Rang II !`, "green"); }
    }

    const wasBoss = run.pendingDraft.isBoss;
    run.pendingDraft = null;
    SZ.Audio.chime();

    if (wasBoss && run.stratum < 4) {
      advanceToNextStratum();
    } else {
      saveRun();
      emit("showMap");
    }
    return true;
  }

  function skipDraft() {
    if (!run || !run.pendingDraft) return;
    const wasBoss = run.pendingDraft.isBoss;
    run.scrap += 15;
    run.pendingDraft = null;
    toast("Draft ignoré (+15 Ferraille).", "");
    if (wasBoss && run.stratum < 4) advanceToNextStratum();
    else { saveRun(); emit("showMap"); }
  }

  function advanceToNextStratum() {
    run.stratum += 1;
    const heal = 18 + getMetaLv("meta_heal") * 12;
    run.hull = Math.min(run.maxHull, run.hull + heal);
    run.crew.forEach((c) => { c.fatigue = Math.max(0, c.fatigue - 30); });
    run.map = generateStratumMap(run.stratum);
    toast(`Entrée en ${getStratum().name} (+${heal} Coque).`, "green");
    saveRun();
    emit("showMap");
  }

  // ========================================================================
  // WORKSHOP (REORDER DECKS, UPGRADE A/B, BUY RELIC, REPAIR) & CAMP EVENTS
  // ========================================================================
  function openWorkshopNode() {
    const relicPool = D.RELICS.filter((r) => !run.relics.includes(r.id));
    const shopRelics = shuffle(relicPool).slice(0, 2).map((r) => ({ id: r.id, price: 32, bought: false }));
    const deckPool = Object.values(D.DECKS).filter((d) => !run.decks.some((x) => x.id === d.id));
    const shopDeck = deckPool.length ? { id: pickRand(deckPool).id, price: 28, bought: false } : null;
    run.pendingShop = { relics: shopRelics, deck: shopDeck, repaired: false };
    emit("openWorkshop", run.pendingShop);
  }

  function swapDeckOrder(idxA, idxB) {
    if (!run || idxA < 0 || idxA > 4 || idxB < 0 || idxB > 4 || idxA === idxB) return false;
    [run.decks[idxA], run.decks[idxB]] = [run.decks[idxB], run.decks[idxA]];
    // Keep crew members riding in their assigned deck!
    run.crew.forEach((c) => {
      if (c.deckIdx === idxA) c.deckIdx = idxB;
      else if (c.deckIdx === idxB) c.deckIdx = idxA;
    });
    SZ.Audio.click(1.05);
    saveRun();
    emit("stateChanged");
    return true;
  }

  function shopRepairHull() {
    if (!run || run.scrap < 18 || run.hull >= run.maxHull) return false;
    run.scrap -= 18;
    run.hull = Math.min(run.maxHull, run.hull + 30);
    SZ.Audio.chime();
    saveRun();
    emit("stateChanged");
    return true;
  }

  function shopUpgradeDeck(deckIdx, branch) {
    if (!run || run.scrap < 30) return false;
    const dk = run.decks[deckIdx];
    if (!dk || dk.lv >= 2) return false;
    run.scrap -= 30;
    dk.lv = 2; dk.branch = branch;
    SZ.Audio.chime();
    toast(`${D.DECKS[dk.id].short} amélioré (${branch}) !`, "green");
    saveRun();
    emit("stateChanged");
    return true;
  }

  function shopBuyRelic(idx) {
    if (!run || !run.pendingShop) return false;
    const item = run.pendingShop.relics[idx];
    if (!item || item.bought || run.scrap < item.price) return false;
    run.scrap -= item.price;
    item.bought = true;
    run.relics.push(item.id);
    SZ.Audio.chime();
    saveRun();
    emit("stateChanged");
    return true;
  }

  function shopBuyDeck(slotIdx) {
    if (!run || !run.pendingShop || !run.pendingShop.deck) return false;
    const item = run.pendingShop.deck;
    if (item.bought || run.scrap < item.price) return false;
    run.scrap -= item.price;
    item.bought = true;
    run.decks[slotIdx] = makeDeck(item.id);
    SZ.Audio.chime();
    toast(`Nouveau pont installé à l'étage ${slotIdx + 1} !`, "green");
    saveRun();
    emit("stateChanged");
    return true;
  }

  function closeWorkshop() {
    if (run) run.pendingShop = null;
    saveRun();
    emit("showMap");
  }

  function openCampEventNode() {
    run.pendingEvent = pickRand(D.EVENTS);
    emit("openEvent", run.pendingEvent);
  }

  function resolveCampEvent(choiceIdx) {
    if (!run || !run.pendingEvent) return false;
    const ch = run.pendingEvent.choices[choiceIdx];
    if (!ch) return false;
    if (ch.costScrap && run.scrap < ch.costScrap) return false;
    if (ch.costScrap) run.scrap -= ch.costScrap;

    const ef = ch.effect || {};
    if (ef.maxHull) run.maxHull += ef.maxHull;
    if (ef.hull) run.hull = Math.max(1, Math.min(run.maxHull, run.hull + ef.hull));
    if (ef.scrap) run.scrap += ef.scrap;
    if (ef.cores) run.coresEarned += ef.cores;
    if (ef.morale) run.morale = Math.max(0, Math.min(100, run.morale + ef.morale));
    if (ef.bonusSteam) run.bonusSteamNextTurn += ef.bonusSteam;
    if (ef.fatigue) {
      run.crew.forEach((c) => { c.fatigue = Math.max(0, Math.min(100, c.fatigue + ef.fatigue)); });
    }
    if (ef.relic) {
      const pool = D.RELICS.filter((r) => !run.relics.includes(r.id));
      if (pool.length) {
        const r = pickRand(pool);
        run.relics.push(r.id);
        toast(`Relique trouvée : ${r.name} !`, "green");
      }
    }
    if (ef.recruit && run.crew.length < 6) {
      const m = makeCrewMember(pickRand(Object.keys(D.ROLES)), 0, run.crew.map((c) => c.name));
      run.crew.push(m);
      toast(`${m.name} (${D.ROLES[m.role].name}) recruté !`, "green");
    }
    if (ef.promote) {
      const unp = run.crew.filter((c) => c.rank < 2);
      if (unp.length) {
        const m = pickRand(unp);
        m.rank = 2; m.fatigue = 0;
        toast(`${m.name} promu Rang II !`, "green");
      }
    }

    run.pendingEvent = null;
    SZ.Audio.chime();

    if (ef.relicDraft) {
      const pool = shuffle(D.RELICS.filter((r) => !run.relics.includes(r.id))).slice(0, 3);
      run.pendingDraft = {
        title: "PROTOTYPE EXPÉRIMENTAL",
        isBoss: false,
        choices: pool.map((r) => ({ kind: "relic", relicId: r.id, title: r.name, tag: `RELIQUE · ${r.tag}`, desc: r.desc }))
      };
      saveRun();
      emit("openDraft", run.pendingDraft);
      return true;
    }

    saveRun();
    emit("showMap");
    return true;
  }

  // Export / Import complete save (meta + run)
  function exportSave() {
    try { return btoa(unescape(encodeURIComponent(JSON.stringify({ meta, run })))); } catch (e) { return ""; }
  }
  function importSave(str) {
    try {
      const obj = JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
      if (!obj || !obj.meta) return false;
      meta = obj.meta; run = obj.run || null;
      saveMeta(); saveRun();
      emit("metaChanged");
      return true;
    } catch (e) { return false; }
  }
  function hardResetAll() {
    meta = freshMeta(); run = null;
    saveMeta(); saveRun();
    emit("metaChanged");
  }

  return {
    init() { loadMeta(); loadRun(); },
    getMeta: () => meta,
    getRun: () => run,
    getMetaLv, buyMetaUpgrade, unlockChassis, selectChassis, selectAscension,
    hasRelic, getChassis, getAscension, getStratum, getOverheatLimit,
    startNewRun, abandonRun, enterMapNode, findMapNode,
    setDeckSteam, moveCrew, ventDeck,
    simulateTurn, executeTurn,
    rerollDraft, applyDraftChoice, skipDraft,
    swapDeckOrder, shopRepairHull, shopUpgradeDeck, shopBuyRelic, shopBuyDeck, closeWorkshop,
    resolveCampEvent,
    exportSave, importSave, hardResetAll,
    onEvent
  };
})();
