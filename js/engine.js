/* ==========================================================================
   STRATE ZÉRO v3 — Rebalanced Tactical Engine, Per-Deck Live Telemetry,
   Inter-Deck Vertical Physics Links (Heat/Water/Boost/Relay) & Counter-Play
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
  function getOverheatLimit() { return getChassis().overheatLimit + (hasRelic("thermal_guard") ? 15 : 0); }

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
      fatigue: 0,
      rank: 1,
      movedThisTurn: false,
      restedBoost: 0 // 0, 0.25, or 0.40 for next turn after resting in Dortoir!
    };
  }

  function makeDeck(deckId) {
    return {
      id: deckId,
      lv: 1,
      branch: null,
      temp: 20,
      water: 0,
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
    const startMorale = Math.min(100, 68 + getMetaLv("meta_morale") * 8);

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
      seenEvents: [],
      status: "map",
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
          if (!Array.isArray(p.seenEvents)) p.seenEvents = [];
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
      if (run.ascension >= meta.maxAscension && meta.maxAscension < 5) meta.maxAscension += 1;
    }
    saveMeta();
  }

  // ========================================================================
  // VERTICAL BRANCHING GEOLOGICAL MAP GENERATOR
  // ========================================================================
  function generateStratumMap(stratumNum) {
    const rowSizes = [2, 3, 2, 3, 2, 2, 1];
    const rows = [];

    for (let r = 0; r < rowSizes.length; r++) {
      const cnt = rowSizes[r];
      const rowNodes = [];
      for (let c = 0; c < cnt; c++) {
        let type = "drill";
        if (r === 6) type = "boss";
        else if (r === 0) type = c === 0 ? "drill" : "rich";
        else if (r === 2) type = c === 0 ? "workshop" : "camp";
        else if (r === 4) type = c === 0 ? "hazard" : "workshop";
        else if (r === 5) type = c === 0 ? "camp" : "rich";
        else {
          const pool = ["drill", "rich", "hazard", "camp"];
          type = pool[(r + c + stratumNum + Math.floor(Math.random() * 2)) % pool.length];
        }
        rowNodes.push({
          id: `s${stratumNum}_r${r}_c${c}`,
          row: r, col: c, colsInRow: cnt,
          type, next: [], visited: false
        });
      }
      rows.push(rowNodes);
    }

    for (let r = 0; r < rows.length - 1; r++) {
      const cur = rows[r], nxt = rows[r + 1];
      cur.forEach((node, idx) => {
        if (nxt.length === 1) node.next.push(nxt[0].id);
        else {
          const mapped = Math.min(nxt.length - 1, Math.round((idx / Math.max(1, cur.length - 1)) * (nxt.length - 1)));
          node.next.push(nxt[mapped].id);
          const alt = mapped + 1 < nxt.length ? mapped + 1 : mapped - 1;
          if (alt >= 0 && alt !== mapped && (cur.length <= nxt.length || Math.random() < 0.6)) node.next.push(nxt[alt].id);
        }
      });
      nxt.forEach((tn, tidx) => {
        if (!cur.some((cn) => cn.next.includes(tn.id))) {
          cur[Math.min(cur.length - 1, tidx)].next.push(tn.id);
        }
      });
    }

    return { stratum: stratumNum, rows, currentNodeId: null, availableIds: rows[0].map((n) => n.id) };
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

    if (node.type === "workshop") { openWorkshopNode(); saveRun(); return true; }
    if (node.type === "camp") { openCampEventNode(); saveRun(); return true; }

    startSectorCombat(node);
    saveRun();
    return true;
  }

  // ========================================================================
  // SECTOR DRILLING SETUP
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
        : node.type === "rich" ? "FILON RICHE"
        : node.type === "hazard" ? "FAILLE SISMIQUE"
        : "GALERIE DE FORAGE",
      targetDepth,
      drilled: 0,
      turn: 1,
      threats: []
    };

    if (hasRelic("polar_serum")) run.crew.forEach((c) => { c.fatigue = Math.max(0, c.fatigue - 30); });
    if (hasRelic("bronze_flywheel")) run.bonusSteamNextTurn += 2;

    run.decks.forEach((dk) => {
      dk.steam = 0;
      dk.temp = Math.round(dk.temp * 0.55 + 18 * 0.45);
      dk.water = Math.max(0, dk.water - 1);
    });

    beginTurn();
    emit("enterDrill");
  }

  function scaleThreat(t, mult) {
    return { ...t, val: Math.round((t.val || 0) * mult), targets: t.targets ? t.targets.slice() : [4] };
  }

  function generateTurnThreats() {
    const st = getStratum();
    const asc = getAscension();
    const sec = run.sector;
    const out = [];

    if (sec.isBoss) {
      const pat = st.boss.pattern[(sec.turn - 1) % st.boss.pattern.length];
      out.push(scaleThreat(pat, asc.threatMult));
      if (sec.turn >= 3 || run.ascension >= 3) {
        out.push(scaleThreat(pickRand(st.threats), asc.threatMult * 0.75));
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

  function computeTurnSteamMax() {
    const ch = getChassis();
    let s = ch.baseSteam + getMetaLv("meta_steam");
    run.decks.forEach((dk, idx) => {
      const flooded = dk.water >= 2 && !hasRelic("diving_bell");
      if (dk.id === "boiler" && !flooded) {
        s += (dk.lv === 2 && dk.branch === "A") ? 2 : 1;
        if (hasRelic("twin_nozzle") && getEffectiveCrewOnDeck(idx).some((c) => c.role === "stoker")) s += 1;
      }
    });
    if (hasRelic("miner_lantern") && run.morale >= 75) s += 1;
    if (hasRelic("aux_generator") && run.hull < run.maxHull * 0.55) s += 2;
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
  // PLAYER ACTIONS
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
    emit("fx", { type: "steamChange", deckIdx, up: delta > 0 });
    emit("stateChanged");
    return true;
  }

  function clearAllSteam() {
    if (!run || run.status !== "drill") return false;
    let refunded = 0;
    run.decks.forEach((dk) => {
      if (dk.steam > 0) { refunded += dk.steam; dk.steam = 0; }
    });
    if (refunded <= 0) return false;
    run.steamLeft = Math.min(run.steamMax, run.steamLeft + refunded);
    SZ.Audio.valve(false);
    emit("stateChanged");
    return true;
  }

  function moveCrew(crewUid, targetDeckIdx) {
    if (!run || targetDeckIdx < 0 || targetDeckIdx > 4) return false;
    const member = run.crew.find((c) => c.uid === crewUid);
    if (!member || member.deckIdx === targetDeckIdx) return false;
    const inTarget = run.crew.filter((c) => c.deckIdx === targetDeckIdx);
    if (inTarget.length >= 2) inTarget[0].deckIdx = member.deckIdx;
    member.deckIdx = targetDeckIdx;
    member.movedThisTurn = true;
    SZ.Audio.click(1.15);
    emit("stateChanged");
    return true;
  }

  function ventDeck(deckIdx) {
    if (!run || run.status !== "drill") return false;
    if (run.ventedThisTurn) { toast("Purge déjà utilisée ce tour.", "red"); return false; }
    const dk = run.decks[deckIdx];
    if (!dk || dk.temp < 45) { toast("Il faut au moins 45°C pour purger ce pont.", ""); return false; }
    dk.temp = Math.max(20, dk.temp - 35);
    run.ventedThisTurn = true;
    SZ.Audio.hiss();
    emit("fx", { type: "vent", deckIdx });

    if (hasRelic("live_steam")) {
      run.sector.drilled += 40;
      run.totalDepth += 40;
      toast("Vapeur Vive : purge redirigée (+40 m de forage !)", "green");
      emit("fx", { type: "drillBurst", amount: 40 });
      checkSectorComplete();
    } else {
      toast(`Purge sur ${D.DECKS[dk.id].short} (-35°C).`, "green");
    }
    emit("stateChanged");
    return true;
  }

  // ========================================================================
  // EXACT TURN SOLVER + PER-DECK LIVE TELEMETRY + INTER-DECK VISUAL LINKS
  // ========================================================================
  function getEffectiveCrewOnDeck(deckIdx, crewList, decksList) {
    const crew = crewList || run.crew;
    const decks = decksList || run.decks;
    const direct = crew.filter((c) => c.deckIdx === deckIdx);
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

    const temps = run.decks.map((d) => d.temp);
    const waters = run.decks.map((d) => d.water);
    const virtualSteam = run.decks.map((d) => d.steam);
    const deckLinks = []; // Visual arrows/badges between floor i and i+1!
    const deckReports = run.decks.map((d) => ({
      chips: [],
      ampLabel: "",
      nextTemp: d.temp,
      nextWater: d.water,
      status: "idle"
    }));

    function addLink(from, to, kind, label) {
      if (from < 0 || from > 4 || to < 0 || to > 4) return;
      deckLinks.push({ from, to, kind, label });
    }

    // 0. PRE-PASS: INTER-DECK SYNERGIES (Boiler▲, Overcharge▼, Relay⇅)
    const deckAmp = [1, 1, 1, 1, 1];
    run.decks.forEach((dk, i) => {
      const flooded = waters[i] >= 2 && !hasRelic("diving_bell");
      if (flooded) return;

      // Boiler boosts deck directly ABOVE (and 2 above in Branch B)
      if (dk.id === "boiler") {
        const boost = (dk.lv === 2 && dk.branch === "A") ? 1.30 : (dk.lv === 2 && dk.branch === "B") ? 1.25 : 1.20;
        if (i > 0) {
          deckAmp[i - 1] *= boost;
          addLink(i, i - 1, "boost", `▲ +${Math.round((boost - 1) * 100)}%`);
        }
        if (dk.lv === 2 && dk.branch === "B" && i > 1) {
          deckAmp[i - 2] *= 1.25;
        }
      }

      // Overcharge amplifies deck directly BELOW when >= 50°C (or >= 45°C at Lv2)
      if (dk.id === "overcharge") {
        const thresh = dk.lv === 2 ? 45 : 50;
        if (temps[i] >= thresh) {
          if (dk.lv === 2 && dk.branch === "A") {
            if (i < 4) { deckAmp[i + 1] *= 2.2; addLink(i, i + 1, "overcharge", "▼ ×2.2"); }
          } else if (dk.lv === 2 && dk.branch === "B") {
            if (i > 0) { deckAmp[i - 1] *= 1.75; addLink(i, i - 1, "overcharge", "▲ ×1.75"); }
            if (i < 4) { deckAmp[i + 1] *= 1.75; addLink(i, i + 1, "overcharge", "▼ ×1.75"); }
          } else {
            if (i < 4) { deckAmp[i + 1] *= 1.75; addLink(i, i + 1, "overcharge", "▼ ×1.75"); }
          }
        }
      }

      // Relay projects specialist & boosts both adjacent decks (and free Steam in Branch B)
      if (dk.id === "relay") {
        const rBoost = (dk.lv === 2 && dk.branch === "A") ? 1.30 : 1.15;
        if (i > 0) {
          deckAmp[i - 1] *= rBoost;
          if (dk.lv === 2 && dk.branch === "B" && dk.steam > 0) virtualSteam[i - 1] += dk.steam;
          addLink(i, i - 1, "relay", dk.lv === 2 && dk.branch === "B" && dk.steam > 0 ? `▲ +${dk.steam}V` : "▲ RELAIS");
        }
        if (i < 4) {
          deckAmp[i + 1] *= rBoost;
          if (dk.lv === 2 && dk.branch === "B" && dk.steam > 0) virtualSteam[i + 1] += dk.steam;
          addLink(i, i + 1, "relay", dk.lv === 2 && dk.branch === "B" && dk.steam > 0 ? `▼ +${dk.steam}V` : "▼ RELAIS");
        }
      }
    });

    const stimActive = run.decks.some((dk, i) =>
      dk.id === "infirmary" && dk.lv === 2 && dk.branch === "A" && virtualSteam[i] > 0 && !(waters[i] >= 2 && !hasRelic("diving_bell"))
    );

    // Base turn accumulators (Notice: low, honest passive armor!)
    let drillGain = 0;
    let armorGain = getChassis().id === "anvil" ? 3 : 0;
    let hullHeal = 0;
    let scrapGain = 0;
    let coreGain = 0;
    let moraleDelta = 0;
    let nextTurnSteam = 0;
    let sonarPower = hasRelic("deep_listen") ? 0.20 : 0; // 0..1.0 reduces ALL threats %
    let cryoHeatResist = 1.0;
    let globalFatigueHeal = 0;

    if (hasRelic("riveted_plates")) armorGain += 4;
    if (hasRelic("babbage_valve") && run.steamLeft > 0) armorGain += run.steamLeft * 10;
    if (hasRelic("aux_tank") && run.steamLeft > 0) nextTurnSteam += Math.min(2, run.steamLeft);
    if (hasRelic("steam_manifold") && run.steamLeft === 0 && run.steamMax > 0) nextTurnSteam += 1;
    if (hasRelic("obsidian_core")) { drillGain += 20; temps[4] += 10; }
    if (hasRelic("drill_overdrive") && run.sector.drilled >= run.sector.targetDepth * 0.6) drillGain += 18;

    let moraleMult = run.morale >= 75 ? 1.15 : run.morale <= 30 ? 0.80 : 1.0;
    if (hasRelic("morale_drum") && run.morale >= 60) moraleMult *= 1.10;

    // 1. EVALUATE ALL 5 DECKS (Recording per-deck output chips for live UI clarity!)
    run.decks.forEach((dk, i) => {
      const def = D.DECKS[dk.id];
      const rep = deckReports[i];
      const effCrew = getEffectiveCrewOnDeck(i);
      const hasAmphib = effCrew.some((c) => c.trait === "amphib");
      const isBallastAirlock = dk.id === "airlock" && dk.lv === 2 && dk.branch === "A";
      const isFlooded = waters[i] >= 2 && !hasRelic("diving_bell") && !isBallastAirlock && !hasAmphib;

      if (waters[i] > 0 && hasRelic("diving_bell")) temps[i] -= 14;
      if (waters[i] > 0 && hasRelic("copper_pipes")) {
        temps[i] -= waters[i] * 8;
        scrapGain += waters[i] * 3;
        rep.chips.push(`+${waters[i] * 3}F CUIVRE`);
      }
      if (hasRelic("cryo_core") && temps[i] <= 10) {
        armorGain += 6;
        rep.chips.push("+6B CRYO");
      }
      if (hasRelic("bilge_siphon") && i === 4 && waters[i] > 0) {
        waters[i] = Math.max(0, waters[i] - 1);
        armorGain += 5;
        rep.chips.push("SIPHON -1💧");
      }

      let stPips = virtualSteam[i];
      if (effCrew.some((c) => c.trait === "thrifty") && stPips > 0) stPips += 0.5;

      let mult = deckAmp[i] * moraleMult;
      const isFrozen = temps[i] < 0 && !(waters[i] > 0 && hasRelic("brine_injector")) && !effCrew.some((c) => c.trait === "coolhead");
      const isDamp = waters[i] === 1 && !hasRelic("diving_bell") && !isBallastAirlock && !hasAmphib;

      if (isFrozen) {
        mult *= hasRelic("thermal_guard") ? 0.75 : 0.50;
        rep.status = "frozen";
      }
      if (isDamp) mult *= 0.65;
      if (hasRelic("copper_coils") && temps[i] >= 55) mult *= 1.25;
      if (hasRelic("parallel_bus") && dk.lv === 2) mult *= 1.20;
      if (stimActive && effCrew.length > 0) mult *= 1.30;

      // Adjacent Mentor trait boosts specialists on this deck
      const hasAdjMentor = effCrew.length > 0 && run.crew.some((o) => o.trait === "mentor" && Math.abs(o.deckIdx - i) === 1);
      if (hasAdjMentor) mult *= 1.15;

      // Specialist bonuses on this deck
      let crewRoleMatch = false;
      let dDrill = 0, dArmor = 0, dHeal = 0, dScrap = 0, dCore = 0, dMorale = 0, dNextSt = 0, dSonar = 0;

      effCrew.forEach((c) => {
        if (c.role === def.preferredRole) crewRoleMatch = true;
        if (c.rank >= 2) mult *= 1.25;
        if (c.restedBoost > 0) mult *= (1 + c.restedBoost);
        if (c.movedThisTurn && hasRelic("shift_coffee")) mult *= 1.35;
        if (c.trait === "veteran") mult *= 1.25;
        if (c.trait === "pyro" && temps[i] >= 50) mult *= 1.40;
        if (c.trait === "cryophile" && temps[i] <= 25) mult *= 1.45;
        if (c.fatigue >= 80) mult *= 0.60;

        // Focused role & trait contributions (only when active or in matching deck!)
        if (c.trait === "amphib" && waters[i] > 0) { waters[i] = Math.max(0, waters[i] - 1); rep.chips.push("-1💧"); }
        if (c.trait === "hydrotech" && !c._projected && waters[i] > 0) {
          waters[i] = Math.max(0, waters[i] - 1);
          dDrill += 6;
          rep.chips.push("HYDRO -1💧");
        }
        if (c.trait === "alchemist" && !c._projected && temps[i] >= 45) {
          temps[i] -= 15;
          dArmor += 8;
        }
        if (stPips > 0 || dk.id === "quarters" || dk.id === "boiler" || dk.id === "greenhouse") {
          if (c.trait === "breaker" && stPips > 0) dDrill += 8;
          if (c.trait === "shielded" && stPips > 0) dArmor += 4;
          if (c.trait === "scrapper" && !c._projected && stPips > 0) dScrap += 6;
          if (c.trait === "coolhead" && !c._projected && stPips > 0) dMorale += 4;
          if (c.trait === "catalyst" && stPips >= 2) { temps[i] += 10; dDrill += 10; }
          if (c.trait === "salvager" && !c._projected && stPips >= 2) { dCore += 2; dScrap += 4; }
        }

        if (c.role === "driller") dDrill += (dk.id === "drive" || dk.id === "turbine") ? 14 : 8;
        if (c.role === "stoker") {
          temps[i] += (dk.id === "cryo") ? -12 : 12;
          if (dk.id === "boiler" || dk.id === "overcharge") mult *= 1.25;
        }
        if (c.role === "mechanic") {
          if (dk.id === "workshop" || dk.id === "airlock" || dk.id === "pump") dArmor += 5;
          if (dk.id === "workshop" && stPips > 0) dHeal += 5;
        }
        if (c.role === "geologist") {
          if (dk.id === "sonar" && stPips > 0) dSonar += 0.45;
          if (stPips > 0) dScrap += 8;
        }
        if (c.role === "medic") {
          if (dk.id === "quarters" || dk.id === "infirmary" || dk.id === "greenhouse") dMorale += 6;
        }
      });

      if (isFlooded) {
        rep.status = "flooded";
        rep.chips.push("INONDÉ · HORS LIGNE");
        return;
      }

      // Machine execution per deck
      if (dk.id === "drive") {
        if (stPips > 0) {
          let perPip = dk.lv === 2 ? (dk.branch === "A" ? 17 : 15) : 13;
          let g = stPips * perPip;
          if (hasRelic("jackhammer") && dk.steam >= 3) g += 22;
          if (hasRelic("tungsten_bit")) g += 12;
          if (temps[i] >= 45) g = Math.round(g * 1.20); // Warm drill melts ice/rock faster!
          if (dk.lv === 2 && dk.branch === "B" && temps[i] >= 50) g += 18;
          dDrill += Math.round(g * mult);
          temps[i] += Math.round(stPips * def.baseHeat);
        }
      } else if (dk.id === "boiler") {
        temps[i] += (dk.lv === 2 && dk.branch === "A") ? 16 : 10;
        if (i > 0) temps[i - 1] += (dk.lv === 2 && dk.branch === "B") ? 14 : 6;
        if (dk.lv === 2 && dk.branch === "B" && i > 1) temps[i - 2] += 14;
        if (stPips > 0) {
          temps[i] += Math.round(stPips * 14);
          dNextSt += Math.floor(stPips);
        }
        rep.chips.push(`+${(dk.lv === 2 && dk.branch === "A") ? 2 : 1}V/t`);
      } else if (dk.id === "pump") {
        if (stPips > 0) {
          let cap = Math.round((stPips * 2 + (crewRoleMatch ? 1 : 0)) * mult);
          const targets = (dk.lv === 2 && dk.branch === "B")
            ? [0, 1, 2, 3, 4]
            : [i, i - 1, i + 1].filter((k) => k >= 0 && k <= 4);
          let drained = 0;
          targets.forEach((ti) => {
            while (cap > 0 && waters[ti] > 0) { waters[ti] -= 1; cap -= 1; drained += 1; }
          });
          if (drained > 0) {
            rep.chips.push(`-${drained}💧`);
            dArmor += drained * (dk.lv === 2 && dk.branch === "B" ? 10 : 5);
            dDrill += drained * 4;
            if (dk.lv === 2 && dk.branch === "A") dNextSt += drained;
          } else {
            rep.chips.push("SEC (0💧)");
          }
        }
      } else if (dk.id === "quarters") {
        const directCrew = run.crew.filter((c) => c.deckIdx === i);
        const warmOk = temps[i] >= 15 && temps[i] <= 65;
        if (directCrew.length > 0) {
          const rec = (dk.lv === 2 && dk.branch === "A" && warmOk) ? 65 : 50;
          rep.chips.push(`REPOS -${rec}%`);
          dMorale += (dk.lv === 2 && dk.branch === "A" && warmOk) ? 10 : 5;
          if (dk.lv === 2 && dk.branch === "B" && stPips > 0) dNextSt += 1;
        }
        if (stPips > 0) {
          globalFatigueHeal += Math.round(15 * stPips);
          dMorale += Math.round(5 * stPips);
        }
      } else if (dk.id === "workshop") {
        if (stPips > 0) {
          const m = mult * (crewRoleMatch ? 1.40 : 1.0);
          const adjSynergy = [i - 1, i + 1].some((k) => k >= 0 && k <= 4 && (run.decks[k].id === "drive" || run.decks[k].id === "airlock"));
          if (adjSynergy) {
            dArmor += 4;
            const kAdj = [i - 1, i + 1].find((k) => k >= 0 && k <= 4 && (run.decks[k].id === "drive" || run.decks[k].id === "airlock"));
            addLink(i, kAdj, "boost", "+4B");
          }
          if (dk.lv === 2 && dk.branch === "A") {
            dArmor += Math.round(stPips * 16 * m);
          } else if (dk.lv === 2 && dk.branch === "B") {
            dHeal += Math.round(stPips * 10 * m);
            dScrap += Math.round(stPips * 10 * m);
          } else {
            dArmor += Math.round(stPips * 10 * m);
            dHeal += Math.round(stPips * 5 * m);
          }
          temps[i] += Math.round(stPips * 4);
        }
      } else if (dk.id === "sonar") {
        if (stPips > 0) {
          if (dk.lv === 2 && dk.branch === "A") {
            dSonar += 1.0;
            dDrill += 10;
          } else if (dk.lv === 2 && dk.branch === "B") {
            dSonar += 0.70 * stPips;
            dScrap += Math.round(16 * stPips * mult);
            dCore += Math.round(3 * stPips);
          } else {
            dSonar += 0.55 * stPips;
            dScrap += Math.round(8 * stPips * mult);
          }
          temps[i] += 2;
        }
      } else if (dk.id === "cryo") {
        if (stPips > 0) {
          const coolAmt = (dk.lv === 2 && dk.branch === "A") ? Math.round(22 * stPips) : Math.round(16 * stPips);
          let heatHarvested = 0;
          const targets = (dk.lv === 2 && dk.branch === "B") ? [0, 1, 2, 3, 4] : [i, i - 1, i + 1].filter((k) => k >= 0 && k <= 4);
          targets.forEach((ti) => {
            const aboveBase = Math.max(0, temps[ti] - 25);
            const taken = Math.min(coolAmt, aboveBase);
            heatHarvested += taken;
            temps[ti] -= (dk.lv === 2 && dk.branch === "B") ? 22 : coolAmt;
            if (ti !== i && taken >= 8) addLink(i, ti, "cryo", `-${taken}°→B`);
          });
          if (dk.lv === 2 && dk.branch === "B") cryoHeatResist = 0.45;
          const per10 = (dk.lv === 2 && dk.branch === "A") ? 6 : 4;
          dArmor += Math.round((heatHarvested / 10) * per10 * mult) + Math.round(4 * stPips);
          if (dk.lv === 2 && dk.branch === "A") dDrill += Math.round((heatHarvested / 10) * 4 * mult);
          rep.chips.push(`-${coolAmt}°`);
        }
      } else if (dk.id === "greenhouse") {
        const minT = dk.lv === 2 && dk.branch === "B" ? 30 : 20;
        const maxT = dk.lv === 2 ? 75 : 70;
        if (temps[i] >= minT && temps[i] <= maxT) {
          if (dk.lv === 2 && dk.branch === "A") {
            dMorale += 12; globalFatigueHeal += 25; dHeal += 10;
          } else if (dk.lv === 2 && dk.branch === "B") {
            dNextSt += (stPips > 0 ? 2 : 1); dMorale += 8;
          } else {
            dMorale += 7 + Math.round(6 * stPips);
            globalFatigueHeal += 15;
            dHeal += 4 + Math.round(4 * stPips);
          }
        } else {
          rep.chips.push(temps[i] < minT ? `TROP FROID (<${minT}°)` : `TROP CHAUD`);
        }
      } else if (dk.id === "overcharge") {
        temps[i] += 10 + Math.round(stPips * 12);
        if (stPips > 0) dDrill += Math.round(stPips * 10 * mult);
        const thresh = dk.lv === 2 ? 45 : 50;
        if (temps[i] >= thresh) rep.chips.push("SURCHARGE ON");
        else rep.chips.push(`REQ ≥${thresh}°`);
      } else if (dk.id === "airlock") {
        if (isBallastAirlock && waters[i] > 0) dArmor += waters[i] * 12;
        if (stPips > 0) {
          if (dk.lv === 2 && dk.branch === "B") {
            let ej = 0;
            for (let k = 0; k < 5; k++) { ej += waters[k]; waters[k] = 0; }
            dDrill += Math.round((24 + ej * 8) * mult);
          } else {
            dArmor += Math.round(stPips * 12 * mult);
            dDrill += Math.round(stPips * 6 * mult);
          }
        }
      } else if (dk.id === "turbine") {
        if (stPips > 0) {
          const hotCnt = temps.filter((t) => t >= 50).length;
          dDrill += Math.round((stPips * 11 + hotCnt * 4) * mult);
          temps[i] += Math.round(stPips * 6);
        }
      } else if (dk.id === "extractor") {
        if (stPips > 0) {
          const m = mult * (crewRoleMatch ? 1.45 : 1.0);
          if (dk.lv === 2 && dk.branch === "A") {
            dScrap += Math.round(18 * stPips * m); dDrill += Math.round(14 * stPips * m);
          } else if (dk.lv === 2 && dk.branch === "B") {
            dCore += Math.round(5 * stPips); dScrap += Math.round(14 * stPips * m);
          } else {
            dScrap += Math.round(12 * stPips * m); dCore += Math.round(2 * stPips); dDrill += Math.round(7 * stPips * m);
          }
          temps[i] += Math.round(stPips * 5);
        }
      } else if (dk.id === "infirmary") {
        if (stPips > 0) {
          const rec = (dk.lv === 2 && dk.branch === "A" ? 40 : 30) * stPips;
          globalFatigueHeal += Math.round(rec);
          dMorale += Math.round((dk.lv === 2 && dk.branch === "B" ? 12 : 7) * stPips);
          if (crewRoleMatch) dHeal += 6;
          if (dk.lv === 2 && dk.branch === "B") dHeal += Math.round(12 * stPips);
          rep.chips.push(`-${Math.round(rec)}% FAT`);
        }
      } else if (dk.id === "relay") {
        if (dk.lv === 2 && dk.branch === "A") dMorale += 6;
        rep.chips.push("RELAIS ⇅");
      }

      // Accumulate into turn totals & build concise on-deck live badges!
      drillGain += dDrill;
      armorGain += dArmor;
      hullHeal += dHeal;
      scrapGain += dScrap;
      coreGain += dCore;
      moraleDelta += dMorale;
      nextTurnSteam += dNextSt;
      sonarPower += dSonar;

      if (dDrill > 0) rep.chips.push(`+${dDrill}m`);
      if (dArmor > 0) rep.chips.push(`+${dArmor}B`);
      if (dHeal > 0) rep.chips.push(`+${dHeal}♥`);
      if (dSonar > 0) rep.chips.push(`-${Math.min(100, Math.round(dSonar * 100))}%`);
      if (dNextSt > 0) rep.chips.push(`+${dNextSt}V T+1`);
      if (dScrap > 0) rep.chips.push(`+${dScrap}F`);
      if (dCore > 0) rep.chips.push(`+${dCore}◆`);
      if (dMorale > 0 && dk.id !== "quarters") rep.chips.push(`+${dMorale}%M`);
      if (isFrozen) rep.chips.unshift("GEL -50%");
      else if (isDamp) rep.chips.unshift("HUMIDE -35%");
    });

    const totalWater = waters.reduce((a, b) => a + b, 0);
    if (hasRelic("pressure_cap") && totalWater > 0) drillGain += totalWater * 9;

    // 2. RESOLVE THREATS (Sonar reduces ALL threats % + Hard Rock counter-play!)
    const hasAirlock = run.decks.some((d) => d.id === "airlock");
    const hasDiamondDrill = run.decks.some((d) => d.id === "drive" && d.lv === 2 && d.branch === "A");
    const hasWarmDrill = run.decks.some((d, idx) => d.id === "drive" && temps[idx] >= 45);
    const hasReactiveWorkshop = run.decks.some((d, idx) => d.id === "workshop" && d.lv === 2 && d.branch === "A" && virtualSteam[idx] > 0);

    const mitRatio = Math.min(1, sonarPower);
    let incomingHullDmg = 0;
    let mitigatedCount = 0;
    let hardRockPenaltyActive = false;
    const threatOutcomes = [];

    run.sector.threats.forEach((th) => {
      const rem = 1 - mitRatio;
      if (mitRatio >= 0.45) mitigatedCount++;

      // Hard Rock drill penalty unless countered by Sonar (>=50%), Diamond Drill, or Warm Drill (>=45°C)!
      let hardCountered = !th.hardRock || mitRatio >= 0.50 || hasDiamondDrill || hasWarmDrill;
      if (th.hardRock && !hardCountered) hardRockPenaltyActive = true;

      let dmg = 0;
      if (th.kind === "hull" || th.kind === "hard" || th.kind === "water" || ((th.kind === "heat" || th.kind === "ice") && th.tempDelta)) {
        dmg = Math.round((th.val || 0) * rem);
        if (th.kind === "hard" && hasDiamondDrill) dmg = Math.round(dmg * 0.5);
        if (th.kind === "water" && hasAirlock) dmg = Math.round(dmg * 0.55);
        if (hasRelic("seismic_dampers") && (run.sector.isBoss || th.id === "quake")) dmg = Math.round(dmg * 0.5);
      }
      incomingHullDmg += dmg;

      let effTemp = 0, effWater = 0;
      if (rem > 0.05) {
        if (th.kind === "ice") {
          const coldBase = th.tempDelta ? Math.abs(th.tempDelta) : (th.val || 22);
          effTemp = -Math.round(coldBase * rem * (hasRelic("thermal_guard") ? 0.5 : 1.0));
          th.targets.forEach((ti) => { temps[ti] += effTemp; });
        } else if (th.kind === "heat") {
          effTemp = Math.round((th.tempDelta || th.val || 24) * rem * cryoHeatResist);
          th.targets.forEach((ti) => { temps[ti] += effTemp; });
        } else if (th.tempDelta) {
          effTemp = Math.round(th.tempDelta * rem);
          th.targets.forEach((ti) => { temps[ti] += effTemp; });
        }
        if (th.water) {
          effWater = Math.max(1, Math.round(th.water * rem * (hasAirlock ? 0.6 : 1.0)));
          waters[th.targets[0]] = Math.min(3, waters[th.targets[0]] + effWater);
        }
        if (th.morale) moraleDelta += Math.round(th.morale * rem);
      }

      // Concise per-deck threat tag (readable directly on canvas left wall!)
      let shortTag = "";
      if (mitRatio >= 0.99) shortTag = "✓ 0";
      else if (th.kind === "ice" && !dmg) shortTag = `${effTemp}°`;
      else if (th.kind === "heat" && !dmg) shortTag = `+${effTemp}°`;
      else if (th.kind === "water") shortTag = `+${effWater}💧`;
      else if (th.kind === "hard") shortTag = `-${dmg}♥`;
      else shortTag = `-${dmg}♥`;

      threatOutcomes.push({
        id: th.id, name: th.name, kind: th.kind, desc: th.desc,
        mitigatedPct: Math.round(mitRatio * 100), dmg, effTemp, effWater,
        hardCountered, shortTag, targets: th.targets
      });
    });

    // Apply Hard Rock -35% drill penalty if uncountered!
    if (hardRockPenaltyActive) {
      drillGain = Math.round(drillGain * 0.65);
    }
    if (hasRelic("echo_engine") && mitigatedCount > 0) {
      drillGain += mitigatedCount * 20;
    }
    if (hasRelic("echo_capacitor") && mitigatedCount > 0) {
      hullHeal += mitigatedCount * 4;
      scrapGain += mitigatedCount * 5;
    }

    // Turbine speed check (after final drillGain)
    run.decks.forEach((dk, i) => {
      if (dk.id === "turbine" && !(waters[i] >= 2 && !hasRelic("diving_bell"))) {
        if (dk.lv === 2 && dk.branch === "B") {
          const hotCnt = temps.filter((t) => t >= 55).length;
          nextTurnSteam += Math.min(3, hotCnt);
        } else if (dk.lv === 2 && dk.branch === "A") {
          if (drillGain >= 40) nextTurnSteam += 2;
        } else if (drillGain >= 35) {
          nextTurnSteam += 1;
        }
      }
    });

    // 3. VERTICAL PHYSICS: AMBIENT + HEAT CONVECTION (▲) + GRAVITY WATER FLOW (▼)
    const amb = st.ambientTemp;
    for (let i = 0; i < 5; i++) {
      temps[i] += Math.round((amb - temps[i]) * 0.22);
    }

    const convRatio = hasRelic("golden_blower") ? 0.65 : 0.40;
    const convDelta = [0, 0, 0, 0, 0];
    const heatDir = hasRelic("inverted_rivets") ? 1 : -1;
    for (let i = 0; i < 5; i++) {
      const target = i + heatDir;
      if (target >= 0 && target <= 4 && temps[i] > temps[target] + 6) {
        const transfer = Math.round((temps[i] - temps[target]) * convRatio);
        if (transfer >= 4) {
          convDelta[i] -= Math.round(transfer * 0.40);
          convDelta[target] += transfer;
          addLink(i, target, "heat", `${heatDir < 0 ? "▲" : "▼"} +${transfer}°`);
        }
      }
    }
    for (let i = 0; i < 5; i++) {
      temps[i] = Math.max(-45, Math.min(130, temps[i] + convDelta[i]));
    }

    // Overheat damage & morale penalty
    let overheatDmg = 0;
    for (let i = 0; i < 5; i++) {
      if (temps[i] >= limit) {
        overheatDmg += 10;
        moraleDelta -= 8;
        deckReports[i].status = "overheat";
      }
    }

    // Gravity water flow (blocked by Watertight relic OR an Airlock deck!)
    if (!hasRelic("watertight")) {
      for (let i = 3; i >= 0; i--) {
        if (waters[i] > 0 && run.decks[i].id !== "airlock" && waters[i + 1] < 3) {
          waters[i] -= 1;
          waters[i + 1] += 1;
          temps[i + 1] -= 6;
          addLink(i, i + 1, "water", "▼ 1💧");
        }
      }
    }

    // Store final predicted temp & water in deckReports
    for (let i = 0; i < 5; i++) {
      deckReports[i].nextTemp = temps[i];
      deckReports[i].nextWater = waters[i];
    }

    // 4. HULL DAMAGE CALCULATION
    let rawDmg = incomingHullDmg + overheatDmg;
    if (hasRelic("tempered_steel") && rawDmg > 0) rawDmg = Math.max(0, rawDmg - 4);
    const blocked = Math.min(armorGain, rawDmg);
    const netHullDmg = Math.max(0, rawDmg - armorGain);
    if (hasReactiveWorkshop && blocked > 0) drillGain += 12;
    if (netHullDmg >= 8) moraleDelta -= 6;

    // Exhausted crew slightly weighs on morale
    const exhaustedCount = run.crew.filter((c) => c.fatigue >= 80 && run.decks[c.deckIdx].id !== "quarters").length;
    if (exhaustedCount > 0) moraleDelta -= exhaustedCount * 3;

    const nextHull = Math.max(0, Math.min(run.maxHull, run.hull + hullHeal - netHullDmg));

    // ====================================================================
    // COMMIT MODE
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

      const fatScale = (hasRelic("shift_clock") ? 0.65 : 1.0) * (1 - getMetaLv("meta_morale") * 0.1) * (run.ascension >= 4 ? 1.2 : 1.0);
      run.crew.forEach((c) => {
        const dk = run.decks[c.deckIdx];
        c.restedBoost = 0;
        if (dk.id === "quarters") {
          const warmOk = dk.temp >= 15 && dk.temp <= 65;
          const rec = (dk.lv === 2 && dk.branch === "A" && warmOk) ? 65 : 50;
          c.fatigue = Math.max(0, c.fatigue - rec);
          c.restedBoost = (dk.lv === 2 && dk.branch === "A" && warmOk) ? 0.40 : 0.25;
        } else {
          let gain = (dk.steam > 0 ? 22 : 8) * fatScale;
          if (c.trait === "tireless") gain *= 0.55;
          if (dk.temp < 0 && c.trait !== "coolhead") gain += 8;
          // Medic on same deck reduces fatigue
          const hasMedicHere = run.crew.some((o) => o.role === "medic" && o.deckIdx === c.deckIdx);
          if (hasMedicHere) gain = Math.max(0, gain - 15);
          // Foreman on adjacent deck reduces fatigue
          const adjForeman = run.crew.some((o) => o.uid !== c.uid && o.trait === "foreman" && Math.abs(o.deckIdx - c.deckIdx) <= 1);
          if (adjForeman) gain = Math.max(0, gain - 12);
          // Seismic threat fatigue
          run.sector.threats.forEach((th) => { if (th.fatigue && mitRatio < 0.9) gain += Math.round(th.fatigue * (1 - mitRatio)); });
          c.fatigue = Math.min(100, Math.max(0, Math.round(c.fatigue + gain - globalFatigueHeal)));
        }
      });

      SZ.Audio.drill();
      if (netHullDmg > 0) setTimeout(() => SZ.Audio.thud(), 260);
      else if (blocked > 0) setTimeout(() => SZ.Audio.shield(), 220);
      if (overheatDmg > 0) setTimeout(() => SZ.Audio.alarm(), 360);
      emit("fx", { type: "turnResolve", drillGain, netHullDmg, blocked, temps, waters });

      if (run.hull <= 0) {
        run.status = "defeat";
        bankRunCores(false);
        saveRun();
        setTimeout(() => SZ.Audio.defeat(), 300);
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
      nextHull, temps, waters, threatOutcomes, mitigatedCount,
      hardRockPenaltyActive, deckReports, deckLinks, sonarPower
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

    let scrapR = sec.isBoss ? 50 : sec.nodeType === "rich" ? 42 : sec.nodeType === "hazard" ? 36 : 26;
    let coreR = sec.isBoss ? 14 : sec.nodeType === "rich" ? 7 : sec.nodeType === "hazard" ? 6 : 4;
    if (hasRelic("mag_compass")) { scrapR = Math.round(scrapR * 1.25); coreR += 2; }
    if (hasRelic("motherlode") && (sec.isBoss || sec.nodeType === "rich")) scrapR += 35;

    run.scrap += scrapR;
    run.coresEarned += coreR;
    if (hasRelic("morale_drum")) run.morale = Math.min(100, run.morale + 6);

    if (sec.isBoss && run.stratum >= 4) {
      run.status = "victory";
      bankRunCores(true);
      saveRun();
      SZ.Audio.victory();
      emit("runEnded", { victory: true });
      return true;
    }

    SZ.Audio.chime();
    run.pendingDraft = {
      title: sec.isBoss ? `BOSS VAINCU · STRATE ${run.stratum}` : `SECTEUR PERCÉ (+${scrapR} Fer, +${coreR} ◆)`,
      isBoss: sec.isBoss,
      nodeType: sec.nodeType,
      choices: generateDraftChoices(sec.nodeType)
    };
    run.status = "map";
    run.sector = null;
    saveRun();
    emit("openDraft", run.pendingDraft);
    return true;
  }

  // ========================================================================
  // ROGUELIKE DRAFT, WORKSHOP & CAMP EVENTS
  // ========================================================================
  function generateDraftChoices(nodeType) {
    const count = getChassis().draftChoices || 3;
    const choices = [];
    const usedKeys = new Set();

    function makeRelicChoice() {
      const pool = D.RELICS.filter((r) => !run.relics.includes(r.id) && !usedKeys.has("r_" + r.id));
      if (!pool.length) return null;
      const r = pickRand(pool);
      usedKeys.add("r_" + r.id);
      return { kind: "relic", relicId: r.id, title: r.name, tag: `RELIQUE · ${r.tag}`, desc: r.desc };
    }
    function makeUpgradeChoice() {
      const lv1 = run.decks.map((d, i) => ({ d, i })).filter((x) => x.d.lv === 1 && !usedKeys.has("u_" + x.i));
      if (!lv1.length) return null;
      const pick = pickRand(lv1);
      usedKeys.add("u_" + pick.i);
      const def = D.DECKS[pick.d.id];
      const br = Math.random() < 0.5 ? "A" : "B";
      const bDef = br === "A" ? def.branchA : def.branchB;
      return { kind: "upgrade", deckIdx: pick.i, branch: br, title: `${def.short} → ${bDef.name}`, tag: `NIV.2 (${br})`, desc: bDef.desc };
    }
    function makeNewDeckChoice() {
      const ownedIds = run.decks.map((d) => d.id);
      const pool = Object.values(D.DECKS).filter((d) => !ownedIds.includes(d.id) && !usedKeys.has("d_" + d.id));
      if (!pool.length) return null;
      const d = pickRand(pool);
      usedKeys.add("d_" + d.id);
      return { kind: "deck", deckId: d.id, title: `Pont : ${d.name}`, tag: d.archetype.toUpperCase(), desc: d.desc, syn: d.synHint };
    }
    function makeCrewChoice() {
      if (run.crew.length < 6 && Math.random() < 0.65) {
        const roleId = pickRand(Object.keys(D.ROLES));
        const trait = pickRand(D.TRAITS);
        const rDef = D.ROLES[roleId];
        return { kind: "recruit", roleId, traitId: trait.id, title: `Recruter : ${rDef.name} (${trait.name})`, tag: "ÉQUIPAGE", desc: `${rDef.bonus}. Trait : ${trait.desc}` };
      }
      const unp = run.crew.filter((c) => c.rank < 2);
      if (unp.length) {
        const c = pickRand(unp);
        return { kind: "promote", crewUid: c.uid, title: `Promouvoir ${c.name}`, tag: "RANG II +25%", desc: `${D.ROLES[c.role].name} passe Rang II (+25% permanent) et récupère sa fatigue.` };
      }
      return null;
    }

    if (nodeType === "boss" || nodeType === "hazard") {
      const r1 = makeRelicChoice();
      if (r1) choices.push(r1);
    }

    const makers = [makeRelicChoice, makeUpgradeChoice, makeNewDeckChoice, makeCrewChoice];
    let guard = 0;
    while (choices.length < count && guard < 24) {
      guard++;
      const item = makers[(choices.length + Math.floor(Math.random() * makers.length)) % makers.length]();
      if (item) choices.push(item);
    }
    return choices;
  }

  function rerollDraft() {
    if (!run || !run.pendingDraft) return false;
    if (run.rerolls > 0) run.rerolls -= 1;
    else if (run.scrap >= 15) run.scrap -= 15;
    else return false;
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
      emit("pickDeckSlot", { choiceIdx, deckId: ch.deckId });
      return true;
    }

    if (ch.kind === "relic") {
      run.relics.push(ch.relicId);
      toast(`Relique : ${ch.title}`, "green");
    } else if (ch.kind === "upgrade") {
      const dk = run.decks[ch.deckIdx];
      dk.lv = 2; dk.branch = ch.branch;
      toast(`${ch.title} installé !`, "green");
    } else if (ch.kind === "deck") {
      const oldTemp = run.decks[replaceSlotIdx].temp;
      run.decks[replaceSlotIdx] = makeDeck(ch.deckId);
      run.decks[replaceSlotIdx].temp = oldTemp;
      toast(`Étage ${replaceSlotIdx + 1} → ${D.DECKS[ch.deckId].name}`, "green");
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
    if (wasBoss && run.stratum < 4) advanceToNextStratum();
    else { saveRun(); emit("showMap"); }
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

  function openWorkshopNode() {
    const relicPool = D.RELICS.filter((r) => !run.relics.includes(r.id));
    const shopRelics = shuffle(relicPool).slice(0, 2).map((r) => ({ id: r.id, price: 32, bought: false }));
    const deckPool = Object.values(D.DECKS).filter((d) => !run.decks.some((x) => x.id === d.id));
    const shopDeck = deckPool.length ? { id: pickRand(deckPool).id, price: 26, bought: false } : null;
    run.pendingShop = { relics: shopRelics, deck: shopDeck, rested: false };
    emit("openWorkshop", run.pendingShop);
  }

  function swapDeckOrder(idxA, idxB) {
    if (!run || idxA < 0 || idxA > 4 || idxB < 0 || idxB > 4 || idxA === idxB) return false;
    [run.decks[idxA], run.decks[idxB]] = [run.decks[idxB], run.decks[idxA]];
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

  function shopRestCrew() {
    if (!run || !run.pendingShop || run.pendingShop.rested || run.scrap < 14) return false;
    run.scrap -= 14;
    run.pendingShop.rested = true;
    run.morale = Math.min(100, run.morale + 12);
    run.crew.forEach((c) => { c.fatigue = Math.max(0, c.fatigue - 40); });
    SZ.Audio.chime();
    toast("Pause chaude : -40% fatigue globale & +12% Moral !", "green");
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
    const oldTemp = run.decks[slotIdx] ? run.decks[slotIdx].temp : 20;
    run.scrap -= item.price;
    item.bought = true;
    run.decks[slotIdx] = makeDeck(item.id);
    run.decks[slotIdx].temp = oldTemp;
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
    if (!Array.isArray(run.seenEvents)) run.seenEvents = [];
    let pool = D.EVENTS.filter((e) => !run.seenEvents.includes(e.id));
    if (!pool.length) {
      run.seenEvents = [];
      pool = D.EVENTS;
    }
    const ev = pickRand(pool);
    run.seenEvents.push(ev.id);
    run.pendingEvent = ev;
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
    if (ef.reroll) {
      run.rerolls += ef.reroll;
      toast(`+${ef.reroll} relance gratuite de draft !`, "green");
    }
    if (ef.coolAll) {
      run.decks.forEach((dk) => { dk.temp = Math.max(-20, dk.temp - ef.coolAll); });
    }
    if (ef.fatigue) run.crew.forEach((c) => { c.fatigue = Math.max(0, Math.min(100, c.fatigue + ef.fatigue)); });
    if (ef.relic) {
      const pool = D.RELICS.filter((r) => !run.relics.includes(r.id));
      if (pool.length) { const r = pickRand(pool); run.relics.push(r.id); toast(`Relique : ${r.name} !`, "green"); }
      else { run.scrap += 35; toast("Toutes les reliques déjà acquises (+35 Ferraille).", "green"); }
    }
    if (ef.recruit) {
      if (run.crew.length < 6) {
        const m = makeCrewMember(pickRand(Object.keys(D.ROLES)), 0, run.crew.map((c) => c.name));
        run.crew.push(m);
        toast(`${m.name} (${D.ROLES[m.role].name}) recruté !`, "green");
      } else {
        const unp = run.crew.filter((c) => c.rank < 2);
        if (unp.length) {
          const m = pickRand(unp); m.rank = 2; m.fatigue = 0;
          toast(`Équipage complet : ${m.name} promu Rang II !`, "green");
        } else {
          run.scrap += 30;
          toast("Équipage complet et vétéran (+30 Ferraille) !", "green");
        }
      }
    }
    if (ef.promote) {
      const unp = run.crew.filter((c) => c.rank < 2);
      if (unp.length) { const m = pickRand(unp); m.rank = 2; m.fatigue = 0; toast(`${m.name} promu Rang II !`, "green"); }
      else {
        run.scrap += 25;
        run.crew.forEach((c) => { c.fatigue = Math.max(0, c.fatigue - 30); });
        toast("Tous déjà Rang II (+25 Ferraille & -30% fatigue) !", "green");
      }
    }
    if (ef.randomUpgrade) {
      const lv1 = run.decks.map((d, i) => ({ d, i })).filter((x) => x.d.lv === 1);
      if (lv1.length) {
        const pick = pickRand(lv1);
        const br = Math.random() < 0.5 ? "A" : "B";
        pick.d.lv = 2; pick.d.branch = br;
        const def = D.DECKS[pick.d.id];
        toast(`${def.short} spécialisé → ${(br === "A" ? def.branchA : def.branchB).name} !`, "green");
      } else {
        run.scrap += 45;
        toast("Tous les ponts sont déjà Niv.2 (+45 Ferraille) !", "green");
      }
    }

    run.pendingEvent = null;
    SZ.Audio.chime();

    if (ef.relicDraft) {
      const pool = shuffle(D.RELICS.filter((r) => !run.relics.includes(r.id))).slice(0, 3);
      if (pool.length) {
        run.pendingDraft = {
          title: "PROTOTYPE EXPÉRIMENTAL",
          isBoss: false,
          nodeType: "camp",
          choices: pool.map((r) => ({ kind: "relic", relicId: r.id, title: r.name, tag: `RELIQUE · ${r.tag}`, desc: r.desc }))
        };
        saveRun();
        emit("openDraft", run.pendingDraft);
        return true;
      }
      run.scrap += 45;
      run.coresEarned += 10;
      toast("Toutes les reliques acquises (+45 Ferraille, +10 ◆) !", "green");
    }

    saveRun();
    emit("showMap");
    return true;
  }

  function exportSave() {
    try { return btoa(unescape(encodeURIComponent(JSON.stringify({ meta, run })))); } catch (e) { return ""; }
  }
  function importSave(str) {
    try {
      const obj = JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
      if (!obj || !obj.meta) return false;
      meta = obj.meta; run = obj.run || null;
      if (run && !Array.isArray(run.seenEvents)) run.seenEvents = [];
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
    setDeckSteam, clearAllSteam, moveCrew, ventDeck,
    simulateTurn, executeTurn,
    rerollDraft, applyDraftChoice, skipDraft,
    swapDeckOrder, shopRepairHull, shopRestCrew, shopUpgradeDeck, shopBuyRelic, shopBuyDeck, closeWorkshop,
    resolveCampEvent,
    exportSave, importSave, hardResetAll,
    onEvent
  };
})();
