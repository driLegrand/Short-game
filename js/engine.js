/* ==========================================================================
   STRATE ZÉRO v7 — Vertical Drill Deckbuilder Engine
   Immediate Card Play · Binary Vertical States (🔥▲ / 💧▼ / ❄️) · Hades Meta
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.Engine = (function () {
  const D = SZ.Data;
  const META_KEY = "sz_meta_v7";
  const RUN_KEY = "sz_run_v7";
  const LEGACY_META_KEY = "sz_meta_v6";

  const STARTER_DISCOVERED = ["riveted_plates", "live_steam", "echo_engine"];

  let meta = null;
  let run = null;
  let listeners = [];
  let uidSeq = 1;

  function uid() {
    uidSeq += 1;
    return "id_" + Date.now().toString(36) + "_" + uidSeq.toString(36);
  }

  function emit(ev, payload) {
    listeners.forEach((fn) => { try { fn(ev, payload); } catch (e) { console.error(e); } });
  }
  function onEvent(fn) { listeners.push(fn); }
  function toast(text, cls = "") { emit("toast", { text, cls }); }

  function pickRand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  // ========================================================================
  // PERSISTENCE & HADES META-PROGRESSION
  // ========================================================================
  function freshMeta() {
    return {
      cores: 0,
      bestDepth: 0,
      wins: 0,
      maxAscension: 1,
      selectedAscension: 1,
      selectedChassis: "anvil",
      unlockedChassis: { anvil: true, salamander: false, astrolabe: false },
      upgrades: {},
      discoveredRelics: STARTER_DISCOVERED.slice(),
      selectedKeepsake: null
    };
  }

  function normalizeMeta(raw) {
    const base = freshMeta();
    if (!raw || typeof raw !== "object") return base;
    base.cores = Math.max(0, Math.floor(Number(raw.cores) || 0));
    base.bestDepth = Math.max(0, Math.floor(Number(raw.bestDepth) || 0));
    base.wins = Math.max(0, Math.floor(Number(raw.wins) || 0));
    base.maxAscension = Math.max(1, Math.min(5, Math.floor(Number(raw.maxAscension) || 1)));
    base.selectedAscension = Math.max(1, Math.min(base.maxAscension, Math.floor(Number(raw.selectedAscension) || 1)));
    base.unlockedChassis = { ...base.unlockedChassis, ...(raw.unlockedChassis || {}), anvil: true };
    base.selectedChassis = base.unlockedChassis[raw.selectedChassis] ? raw.selectedChassis : "anvil";
    const upg = {};
    D.META_UPGRADES.forEach((u) => {
      if (raw.upgrades && raw.upgrades[u.id]) {
        upg[u.id] = Math.max(0, Math.min(u.maxLv, Math.floor(raw.upgrades[u.id])));
      }
    });
    base.upgrades = upg;
    const disc = new Set(STARTER_DISCOVERED);
    (raw.discoveredRelics || []).forEach((id) => {
      if (D.RELICS.some((r) => r.id === id)) disc.add(id);
    });
    base.discoveredRelics = Array.from(disc);
    base.selectedKeepsake = (raw.selectedKeepsake && disc.has(raw.selectedKeepsake)) ? raw.selectedKeepsake : null;
    return base;
  }

  function loadMeta() {
    try {
      const s = localStorage.getItem(META_KEY);
      if (s) {
        meta = normalizeMeta(JSON.parse(s));
        return;
      }
      const leg = localStorage.getItem(LEGACY_META_KEY);
      if (leg) {
        meta = normalizeMeta(JSON.parse(leg));
        saveMeta();
        return;
      }
    } catch (e) {}
    meta = freshMeta();
  }

  function saveMeta() {
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {}
  }

  function loadRun() {
    try {
      const s = localStorage.getItem(RUN_KEY);
      run = s ? normalizeRun(JSON.parse(s)) : null;
    } catch (e) { run = null; }
  }

  function saveRun() {
    try {
      if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run));
      else localStorage.removeItem(RUN_KEY);
    } catch (e) {}
  }

  function normalizeRun(r) {
    if (!r || typeof r !== "object" || !Array.isArray(r.decks) || !Array.isArray(r.deck)) return null;
    r.decks = r.decks.slice(0, 5).map((d) => ({
      id: D.DECKS[d.id] ? d.id : "drive",
      lv: d.lv >= 2 ? 2 : 1,
      state: ["normal", "hot", "flooded", "frozen"].includes(d.state) ? d.state : "normal"
    }));
    while (r.decks.length < 5) r.decks.push({ id: "drive", lv: 1, state: "normal" });
    r.crew = (r.crew || []).filter((c) => D.ROLES[c.role]).map((c) => ({
      uid: c.uid || uid(),
      name: c.name || pickRand(D.CREW_NAMES),
      role: c.role,
      deckIdx: Math.max(0, Math.min(4, Number(c.deckIdx) || 0))
    }));
    r.deck = (r.deck || []).filter((c) => D.CARDS[c.cardId]).map((c) => ({
      uid: c.uid || uid(),
      cardId: c.cardId
    }));
    r.relics = (r.relics || []).filter((rid) => D.RELICS.some((x) => x.id === rid));
    r.bonusSteamNextTurn = r.bonusSteamNextTurn || 0;
    r.bonusShieldNextTurn = r.bonusShieldNextTurn || 0;
    r.bonusMultNextTurn = r.bonusMultNextTurn || 0;
    r.stats = r.stats || { sectors: 0, turns: 0, cardsPlayed: 0, vaporizes: 0 };
    if (r.sector) {
      r.sector.shield = r.sector.shield || 0;
      r.sector.bonusMult = r.sector.bonusMult || 0;
      r.sector.drillMult = Math.max(1, r.sector.drillMult || 1);
      r.sector.hand = r.sector.hand || [];
      r.sector.drawPile = r.sector.drawPile || [];
      r.sector.discardPile = r.sector.discardPile || [];
      r.sector.exhaustPile = r.sector.exhaustPile || [];
      r.sector.milestones = r.sector.milestones || [];
    }
    return r;
  }

  function getMeta() { return meta; }
  function getRun() { return run; }
  function getMetaLv(id) { return (meta && meta.upgrades && meta.upgrades[id]) || 0; }

  function discoverRelic(rid) {
    if (!meta || !D.RELICS.some((r) => r.id === rid)) return;
    if (!meta.discoveredRelics.includes(rid)) {
      meta.discoveredRelics.push(rid);
      saveMeta();
    }
  }

  function addRelic(rid) {
    if (!run || !D.RELICS.some((r) => r.id === rid)) return false;
    if (!run.relics.includes(rid)) {
      run.relics.push(rid);
      discoverRelic(rid);
      return true;
    }
    return false;
  }

  function hasRelic(id) { return !!(run && run.relics.includes(id)); }
  function getChassis() {
    const id = run ? run.chassisId : meta.selectedChassis;
    return D.CHASSIS.find((c) => c.id === id) || D.CHASSIS[0];
  }
  function getAscension() {
    const lv = run ? run.ascension : meta.selectedAscension;
    return D.ASCENSIONS.find((a) => a.lv === lv) || D.ASCENSIONS[0];
  }
  function getStratum(idx) {
    const s = idx !== undefined ? idx : (run ? run.stratum : 1);
    return D.STRATA[Math.max(0, Math.min(3, s - 1))];
  }

  function buyMetaUpgrade(id) {
    const def = D.META_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const lv = getMetaLv(id);
    if (lv >= def.maxLv) return false;
    const cost = def.baseCost + lv * def.stepCost;
    if (meta.cores < cost) return false;
    meta.cores -= cost;
    meta.upgrades[id] = lv + 1;
    saveMeta();
    SZ.Audio.upgrade();
    toast(`${def.name} débloqué !`, "green");
    emit("metaChanged");
    return true;
  }

  function unlockChassis(id) {
    const ch = D.CHASSIS.find((c) => c.id === id);
    if (!ch || meta.unlockedChassis[id]) return false;
    if (meta.cores < ch.unlockCost) return false;
    meta.cores -= ch.unlockCost;
    meta.unlockedChassis[id] = true;
    meta.selectedChassis = id;
    saveMeta();
    SZ.Audio.chime();
    emit("metaChanged");
    return true;
  }

  function selectChassis(id) {
    if (!meta.unlockedChassis[id]) return false;
    meta.selectedChassis = id;
    saveMeta();
    SZ.Audio.click(1.05);
    emit("metaChanged");
    return true;
  }

  function selectAscension(lv) {
    if (lv < 1 || lv > meta.maxAscension) return false;
    meta.selectedAscension = lv;
    saveMeta();
    SZ.Audio.click(1.1);
    emit("metaChanged");
    return true;
  }

  function selectKeepsake(relicId) {
    if (getMetaLv("meta_keepsake") <= 0) return false;
    if (relicId === null) {
      meta.selectedKeepsake = null;
      saveMeta();
      SZ.Audio.click(0.95);
      emit("metaChanged");
      return true;
    }
    if (!meta.discoveredRelics.includes(relicId)) return false;
    meta.selectedKeepsake = relicId;
    saveMeta();
    SZ.Audio.click(1.15);
    emit("metaChanged");
    return true;
  }

  // ========================================================================
  // GEOLOGICAL CROSS-SECTION MAP GENERATION (With Scouted Threats & Pockets)
  // ========================================================================
  function generateStratumMap(stratumIdx) {
    const st = getStratum(stratumIdx);
    const asc = getAscension();
    const typesMid = ["drill", "drill", "rich", "hazard", "camp", "workshop"];
    const rowCounts = [2, 3, 2, 3, 2, 2, 1];
    const rows = [];

    for (let r = 0; r < rowCounts.length; r++) {
      const count = rowCounts[r];
      const row = [];
      for (let c = 0; c < count; c++) {
        let type = "drill";
        if (r === 0) type = c === 0 ? "drill" : pickRand(["drill", "rich"]);
        else if (r === 2) type = c === 0 ? "workshop" : pickRand(["drill", "rich", "camp"]);
        else if (r === 4) type = c === 0 ? pickRand(["hazard", "rich"]) : pickRand(["workshop", "camp"]);
        else if (r === 5) type = c === 0 ? "camp" : pickRand(["drill", "rich"]);
        else if (r === 6) type = "boss";
        else type = pickRand(typesMid);

        let estDepth = 0;
        let scoutThreatId = null;
        let scoutThreatName = "";
        let pocketId = null;
        let pocketName = "";

        if (["drill", "rich", "hazard", "boss"].includes(type)) {
          const mult = (type === "rich" || type === "hazard") ? 1.15 : 1.0;
          estDepth = Math.round((type === "boss" ? st.boss.depth : st.sectorDepth * mult) * asc.depthMult);
          const sc = type === "boss" ? st.boss.pattern[0] : pickRand(st.threats);
          scoutThreatId = sc.id;
          scoutThreatName = sc.name;
          if (type !== "boss") {
            const pk = pickRand(D.POCKETS);
            pocketId = pk.id;
            pocketName = pk.name;
          }
        }

        row.push({
          id: `s${stratumIdx}_r${r}_c${c}`,
          row: r,
          col: c,
          type,
          next: [],
          visited: false,
          estDepth,
          scoutThreatId,
          scoutThreatName,
          pocketId,
          pocketName
        });
      }
      rows.push(row);
    }

    for (let r = 0; r < rows.length - 1; r++) {
      const cur = rows[r], nxt = rows[r + 1];
      cur.forEach((n, idx) => {
        if (nxt.length === 1) { n.next.push(nxt[0].id); return; }
        const mapped = Math.round((idx / Math.max(1, cur.length - 1)) * (nxt.length - 1));
        const targets = new Set([nxt[mapped].id]);
        if (Math.random() < 0.6 && nxt[mapped + 1]) targets.add(nxt[mapped + 1].id);
        if (Math.random() < 0.45 && nxt[mapped - 1]) targets.add(nxt[mapped - 1].id);
        n.next = Array.from(targets);
      });
      nxt.forEach((dn, dIdx) => {
        const hasParent = cur.some((p) => p.next.includes(dn.id));
        if (!hasParent) {
          const pIdx = Math.min(cur.length - 1, Math.round((dIdx / Math.max(1, nxt.length - 1)) * (cur.length - 1)));
          cur[pIdx].next.push(dn.id);
        }
      });
    }

    return {
      rows,
      availableIds: rows[0].map((n) => n.id),
      currentNodeId: null
    };
  }

  function findMapNode(nodeId) {
    if (!run || !run.map) return null;
    for (const row of run.map.rows) {
      for (const n of row) { if (n.id === nodeId) return n; }
    }
    return null;
  }

  // ========================================================================
  // EXPEDITION LIFECYCLE & OPENING BLESSING
  // ========================================================================
  function placeStartingCrew(decks, roles) {
    const taken = new Set();
    const usedNames = new Set();
    return roles.map((role) => {
      let idx = decks.findIndex((d, i) => D.DECKS[d.id].preferredRole === role && !taken.has(i));
      if (idx === -1) {
        idx = decks.findIndex((_, i) => !taken.has(i));
      }
      if (idx === -1) idx = 0;
      taken.add(idx);
      const pool = D.CREW_NAMES.filter((n) => !usedNames.has(n));
      const name = pickRand(pool.length ? pool : D.CREW_NAMES);
      usedNames.add(name);
      return { uid: uid(), name, role, deckIdx: idx };
    });
  }

  function startNewRun() {
    const ch = D.CHASSIS.find((c) => c.id === meta.selectedChassis) || D.CHASSIS[0];
    const maxHull = ch.maxHull + getMetaLv("meta_hull") * 4;
    const decks = ch.startDecks.map((id) => ({ id, lv: 1, state: "normal" }));
    const crew = placeStartingCrew(decks, ch.startCrew);
    const deck = ch.startDeck.map((cardId) => ({ uid: uid(), cardId }));

    const relics = [ch.startRelic];
    discoverRelic(ch.startRelic);
    if (getMetaLv("meta_keepsake") > 0 && meta.selectedKeepsake && !relics.includes(meta.selectedKeepsake)) {
      relics.push(meta.selectedKeepsake);
    }

    run = {
      chassisId: ch.id,
      ascension: meta.selectedAscension,
      stratum: 1,
      status: "map",
      hull: maxHull,
      maxHull,
      scrap: 20,
      coresEarned: 0,
      rerollsLeft: getMetaLv("meta_archive") > 0 ? 1 : 0,
      bonusSteamNextTurn: 0,
      bonusShieldNextTurn: 0,
      bonusMultNextTurn: 0,
      totalDepth: 0,
      decks,
      crew,
      deck,
      relics,
      usedEvents: [],
      map: generateStratumMap(1),
      sector: null,
      pendingOpening: {
        title: "ORDRE DE MISSION · STRATE I",
        choices: shuffle(D.OPENING_BLESSINGS).slice(0, 3)
      },
      pendingDraft: null,
      pendingShop: null,
      pendingEvent: null,
      stats: { sectors: 0, turns: 0, cardsPlayed: 0, vaporizes: 0 }
    };

    saveRun();
    emit("runStarted");
  }

  function applyOpeningBlessing(choiceIdx) {
    if (!run || !run.pendingOpening) return false;
    const pick = run.pendingOpening.choices[choiceIdx];
    if (!pick) return false;
    run.pendingOpening = null;

    if (pick.id === "rare_card") {
      const rares = shuffle(Object.values(D.CARDS).filter((c) => c.rarity === "rare" && c.draftable));
      const choices = rares.slice(0, getChassis().draftChoices || 3).map((c) => ({
        kind: "card",
        cardId: c.id,
        title: c.name,
        tag: `RELAIS RARE · ⚡${c.cost}`,
        desc: c.desc
      }));
      run.pendingDraft = {
        title: "ARCHIVE TACTIQUE",
        isOpening: true,
        nodeType: "drill",
        isBoss: false,
        choices
      };
      saveRun();
      SZ.Audio.chime();
      emit("openDraft", run.pendingDraft);
      return true;
    }

    if (pick.id === "start_relic") {
      const pool = D.RELICS.filter((r) => !run.relics.includes(r.id) && r.minStratum <= 1);
      const r = pool.length ? pickRand(pool) : null;
      if (r && addRelic(r.id)) {
        toast(`Relique de départ : ${r.name} !`, "green");
      } else {
        run.scrap += 25;
        toast("Relique déjà acquise → +25 Ferraille !", "green");
      }
    } else if (pick.id === "upgrade_drive") {
      const d = run.decks.find((x) => x.id === "drive") || run.decks[4];
      d.lv = 2;
      toast(`${D.DECKS[d.id].name} amélioré Niveau 2 !`, "green");
    } else if (pick.id === "scrap_hull") {
      run.scrap += 35;
      run.maxHull += 4;
      run.hull = Math.min(run.maxHull, run.hull + 4);
      toast("+35 Ferraille & +4 Coque max !", "green");
    } else if (pick.id === "extra_crew") {
      const missingRoles = Object.keys(D.ROLES).filter((id) => !run.crew.some((c) => c.role === id));
      const role = pickRand(missingRoles.length ? missingRoles : Object.keys(D.ROLES));
      const name = pickRand(D.CREW_NAMES);
      const prefIdx = run.decks.findIndex((d) => D.DECKS[d.id].preferredRole === role);
      run.crew.push({ uid: uid(), name, role, deckIdx: prefIdx >= 0 ? prefIdx : 2 });
      toast(`${name} (${D.ROLES[role].name}) rejoint l'équipe !`, "green");
    }

    SZ.Audio.chime();
    saveRun();
    emit("stateChanged");
    return true;
  }

  function abandonRun() {
    run = null;
    saveRun();
    emit("metaChanged");
  }

  // ========================================================================
  // MAP NAVIGATION
  // ========================================================================
  function enterMapNode(nodeId) {
    if (!run || run.status !== "map") return false;
    if (!run.map.availableIds.includes(nodeId)) return false;
    const node = findMapNode(nodeId);
    if (!node || node.visited) return false;

    node.visited = true;
    run.map.currentNodeId = node.id;
    run.map.availableIds = node.next.slice();

    if (node.type === "workshop") {
      openWorkshop(node);
    } else if (node.type === "camp") {
      openCampEvent(node);
    } else {
      startSectorCombat(node);
    }
    saveRun();
    return true;
  }

  // ========================================================================
  // DECKBUILDER COMBAT & BINARY PHYSICS
  // ========================================================================
  function hasMedicOn(deckIdx) {
    return !!(run && run.crew.some((c) => c.deckIdx === deckIdx && c.role === "medic"));
  }

  function isDeckBlocked(deckIdx) {
    const dk = run && run.decks[deckIdx];
    return !dk || dk.state === "frozen" || dk.state === "flooded";
  }

  function recomputeMult() {
    if (!run || !run.sector) return 1;
    let m = 1 + (run.sector.bonusMult || 0);
    run.decks.forEach((dk) => {
      if (dk.id === "overcharge" && dk.state === "hot") {
        m += dk.lv >= 2 ? 2 : 1;
      }
    });
    run.sector.drillMult = Math.max(1, m);
    return run.sector.drillMult;
  }

  function applyRawDamage(amount, sourceName) {
    if (!run || amount <= 0) return;
    run.hull = Math.max(0, run.hull - amount);
    toast(`${sourceName} : -${amount} ♥ Coque !`, "red");
    if (run.hull <= 0) {
      finishRun(false);
    }
  }

  function healHull(amount) {
    if (!run || amount <= 0) return 0;
    const before = run.hull;
    run.hull = Math.min(run.maxHull, run.hull + amount);
    return run.hull - before;
  }

  function applyDeckState(deckIdx, nextState, opts = {}) {
    if (!run || !run.decks[deckIdx]) return "none";
    const dk = run.decks[deckIdx];
    const sec = run.sector;

    if (nextState === "flooded" || nextState === "frozen") {
      if (hasMedicOn(deckIdx)) {
        emit("fx", { type: "immune", deckIdx, label: "IMMUNITÉ MÉD" });
        return "immune";
      }
      if (dk.state === "hot") {
        if (nextState === "flooded") {
          dk.state = "normal";
          if (opts.duringShift) run.bonusSteamNextTurn = (run.bonusSteamNextTurn || 0) + 1;
          else if (sec) sec.steam += 1;
          if (hasRelic("condenser")) {
            if (opts.duringShift) run.bonusMultNextTurn = (run.bonusMultNextTurn || 0) + 1;
            else if (sec) sec.bonusMult += 1;
          }
          run.stats.vaporizes = (run.stats.vaporizes || 0) + 1;
          recomputeMult();
          SZ.Audio.hiss();
          emit("fx", { type: "vaporize", deckIdx });
          toast(`Vaporisation 🔥+💧 (Pont ${deckIdx + 1}) → +1 Vapeur${hasRelic("condenser") ? " & +1× Mult" : ""} !`, "green");
          return "vaporize";
        }
        dk.state = "normal";
        recomputeMult();
        SZ.Audio.hiss();
        emit("fx", { type: "thaw", deckIdx });
        return "thaw";
      }
      dk.state = nextState;
      recomputeMult();
      return nextState;
    }

    if (nextState === "hot") {
      if (dk.state === "flooded") {
        dk.state = "normal";
        if (opts.duringShift) run.bonusSteamNextTurn = (run.bonusSteamNextTurn || 0) + 1;
        else if (sec) sec.steam += 1;
        if (hasRelic("condenser")) {
          if (opts.duringShift) run.bonusMultNextTurn = (run.bonusMultNextTurn || 0) + 1;
          else if (sec) sec.bonusMult += 1;
        }
        run.stats.vaporizes = (run.stats.vaporizes || 0) + 1;
        recomputeMult();
        SZ.Audio.hiss();
        emit("fx", { type: "vaporize", deckIdx });
        toast(`Vaporisation 🔥+💧 (Pont ${deckIdx + 1}) → +1 Vapeur${hasRelic("condenser") ? " & +1× Mult" : ""} !`, "green");
        return "vaporize";
      }
      if (dk.state === "frozen") {
        dk.state = "normal";
        recomputeMult();
        SZ.Audio.hiss();
        emit("fx", { type: "thaw", deckIdx });
        toast(`Pont ${deckIdx + 1} dégelé par la chaleur !`, "");
        return "thaw";
      }
      if (dk.state === "hot") {
        const hasCryoLv2 = run.decks.some((d) => d.id === "cryo" && d.lv >= 2);
        if (hasCryoLv2) {
          dk.state = "normal";
          if (sec) sec.shield += 6;
          else run.bonusShieldNextTurn = (run.bonusShieldNextTurn || 0) + 6;
          recomputeMult();
          SZ.Audio.shield();
          toast(`Cryo Niv.2 : Surchauffe (P${deckIdx + 1}) convertie en +6 🛡 !`, "green");
          return "shielded";
        }
        if (hasRelic("cryo_capacitor") && sec && !sec.cryoCapUsed) {
          sec.cryoCapUsed = true;
          dk.state = "normal";
          sec.shield += 8;
          recomputeMult();
          SZ.Audio.shield();
          toast("Parafoudre Cryo : Surchauffe annulée (+8 🛡) !", "green");
          return "shielded";
        }
        dk.state = "normal";
        recomputeMult();
        SZ.Audio.alarm();
        emit("fx", { type: "overheat", deckIdx });
        applyRawDamage(3, `Surchauffe Pont ${deckIdx + 1}`);
        return "overheat";
      }
      dk.state = "hot";
      recomputeMult();
      if (!opts.silent) SZ.Audio.valve(true);
      return "hot";
    }

    dk.state = nextState;
    recomputeMult();
    return nextState;
  }

  function extinguishHotDeck(deckIdx) {
    if (!run || !run.sector || !run.decks[deckIdx] || run.decks[deckIdx].state !== "hot") return false;
    const sec = run.sector;
    run.decks[deckIdx].state = "normal";

    // Cryo deck passive triggers on every extinguish/purge
    let cryoCount = 0;
    run.decks.forEach((d, idx) => {
      if (d.id === "cryo" && !isDeckBlocked(idx)) {
        sec.shield += 4;
        sec.bonusMult += 1;
        cryoCount += 1;
        emit("fx", { type: "deckPing", deckIdx: idx });
      }
    });
    recomputeMult();

    if (cryoCount > 0) {
      toast(`Cryo actif : +${4 * cryoCount} 🛡 & +${cryoCount}× Mult !`, "green");
    }
    if (hasRelic("live_steam")) {
      toast("Vapeur Vive : +12 m de forage !", "green");
      drillHit(12, deckIdx);
    }
    return true;
  }

  function startSectorCombat(node) {
    const st = getStratum();
    const asc = getAscension();
    const ch = getChassis();
    const isBoss = node.type === "boss";

    let targetDepth = Math.round((isBoss ? st.boss.depth : st.sectorDepth) * asc.depthMult);
    if (node.type === "rich" || node.type === "hazard") targetDepth = Math.round(targetDepth * 1.15);

    let milestones;
    if (isBoss) {
      milestones = [
        { id: "v1", depth: Math.round(targetDepth * 0.33), kind: "boss_lock", name: "Verrou I", desc: "Boss Ébranlé (attaque ÷2) · +1⚡ & +1▤", triggered: false },
        { id: "v2", depth: Math.round(targetDepth * 0.66), kind: "boss_lock", name: "Verrou II", desc: "Boss Ébranlé (attaque ÷2) · +1⚡ & +1▤", triggered: false }
      ];
    } else {
      const pk = (node.pocketId && D.POCKETS.find((p) => p.id === node.pocketId)) || pickRand(D.POCKETS);
      milestones = [
        { id: "p1", depth: Math.round(targetDepth * 0.50), kind: pk.kind, name: pk.name, desc: pk.desc, triggered: false }
      ];
    }

    run.decks.forEach((dk) => { dk.state = "normal"; });

    // T1 Relic & Ascension starting states
    if (hasRelic("thermal_core")) {
      const dIdx = run.decks.findIndex((d) => d.id === "drive");
      if (dIdx >= 0) run.decks[dIdx].state = "hot";
    }
    if (asc.startFreeze > 0) {
      const candidates = [0, 1, 2, 3, 4].filter((i) => run.decks[i].state === "normal" && !hasMedicOn(i));
      if (candidates.length > 0) run.decks[candidates[0]].state = "frozen";
    }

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
      drilledThisTurn: 0,
      turn: 1,
      steam: 0,
      maxSteam: ch.baseSteam,
      shield: 0,
      drillMult: 1,
      bonusMult: 0,
      crewMovesLeft: 0,
      cardsPlayedThisTurn: 0,
      drillCardsThisTurn: 0,
      doublePistonUsed: false,
      drillerRetriggerUsed: false,
      turbineTriggeredThisTurn: false,
      cryoCapUsed: false,
      nextCardDouble: false,
      hardRockBroken: false,
      purgedThisTurn: false,
      bossStagger: false,
      retainedUid: null,
      drawPile: shuffle(run.deck.map((c) => c.uid)),
      hand: [],
      discardPile: [],
      exhaustPile: [],
      milestones,
      intent: null,
      cycleIdx: 0,
      scoutThreatId: node.scoutThreatId || null
    };

    beginPlayerTurn();
    saveRun();
    emit("enterDrill");
  }

  function buildTurnThreat() {
    const st = getStratum();
    const asc = getAscension();
    const sec = run.sector;
    let base;
    if (sec.isBoss) {
      sec.cycleIdx = (sec.turn - 1) % st.boss.pattern.length;
      base = st.boss.pattern[sec.cycleIdx];
    } else if (sec.turn === 1 && sec.scoutThreatId) {
      base = st.threats.find((t) => t.id === sec.scoutThreatId) || pickRand(st.threats);
    } else {
      base = pickRand(st.threats);
    }
    const extraDmg = asc.dmgAdd + (sec.isBoss ? asc.bossDmgAdd : (sec.nodeType === "hazard" ? 1 : 0));
    return {
      ...base,
      dmg: Math.max(0, (base.dmg || 0) + extraDmg),
      dmgReduced: 0,
      targets: base.targets ? base.targets.slice() : [4]
    };
  }

  function drawCards(count) {
    if (!run || !run.sector) return 0;
    const sec = run.sector;
    let drawn = 0;
    for (let i = 0; i < count; i++) {
      if (sec.hand.length >= 6) break;
      if (sec.drawPile.length === 0) {
        if (sec.discardPile.length === 0) break;
        sec.drawPile = shuffle(sec.discardPile);
        sec.discardPile = [];
      }
      const nextUid = sec.drawPile.pop();
      if (nextUid) {
        sec.hand.push(nextUid);
        drawn += 1;
      }
    }
    return drawn;
  }

  function beginPlayerTurn() {
    if (!run || !run.sector) return;
    const sec = run.sector;
    const ch = getChassis();

    sec.drilledThisTurn = 0;
    sec.shield = 0;
    sec.bonusMult = run.bonusMultNextTurn || 0;
    run.bonusMultNextTurn = 0;
    sec.cardsPlayedThisTurn = 0;
    sec.drillCardsThisTurn = 0;
    sec.doublePistonUsed = false;
    sec.drillerRetriggerUsed = false;
    sec.turbineTriggeredThisTurn = false;
    sec.nextCardDouble = false;
    sec.hardRockBroken = false;
    sec.purgedThisTurn = false;
    sec.bossStagger = false;

    let turnSteam = ch.baseSteam + (run.bonusSteamNextTurn || 0);
    if (sec.turn === 1) {
      run.decks.forEach((d, idx) => {
        if (d.id === "boiler" && d.lv >= 2 && !isDeckBlocked(idx)) turnSteam += 1;
      });
    }
    run.bonusSteamNextTurn = 0;
    sec.steam = turnSteam;
    sec.maxSteam = Math.max(ch.baseSteam, turnSteam);

    sec.shield += (ch.id === "anvil" ? 2 : 0) + (hasRelic("riveted_plates") ? 3 : 0) + (run.bonusShieldNextTurn || 0);
    run.bonusShieldNextTurn = 0;

    if (hasRelic("copper_siphon")) {
      const fIdx = run.decks.findIndex((d) => d.state === "flooded");
      if (fIdx >= 0) {
        run.decks[fIdx].state = "normal";
        sec.shield += 6;
        run.scrap += 5;
        toast(`Siphon Cuivré (P${fIdx + 1}) : 💧→ +6 🛡 & +5 Fer !`, "green");
      }
    }

    sec.crewMovesLeft = 1 + (getMetaLv("meta_crew_move") > 0 ? 1 : 0) + (hasRelic("commander_whistle") ? 1 : 0);
    sec.intent = buildTurnThreat();

    const targetHand = (ch.handSize || 4)
      + (sec.turn === 1 && getMetaLv("meta_draw") > 0 ? 1 : 0)
      + (sec.turn === 1 && ch.id === "astrolabe" ? 1 : 0);
    const needDraw = Math.max(0, targetHand - sec.hand.length);
    drawCards(needDraw);

    recomputeMult();
    emit("stateChanged");
  }

  function applyMilestoneBurst(m) {
    if (!m || m.triggered || !run || !run.sector) return;
    const sec = run.sector;
    m.triggered = true;

    if (m.kind === "steam") {
      sec.steam += 1;
      drawCards(1);
    } else if (m.kind === "scrap") {
      run.scrap += 16;
    } else if (m.kind === "heat") {
      const dIdx = run.decks.findIndex((d) => d.id === "drive");
      if (dIdx >= 0 && run.decks[dIdx].state !== "hot") applyDeckState(dIdx, "hot", { silent: true });
      sec.bonusMult += 1;
    } else if (m.kind === "geode") {
      healHull(4);
      sec.shield += 6;
    } else if (m.kind === "boss_lock") {
      sec.bossStagger = true;
      sec.steam += 1;
      drawCards(1);
    }

    if (hasRelic("seismic_prism")) {
      sec.bonusMult += 1;
    }
    recomputeMult();
    SZ.Audio.chime();
    emit("fx", { type: "milestone", milestone: m });
    toast(`${m.name} percé : ${m.desc} !`, "green");
  }

  function hasHardRockActive() {
    if (!run || !run.sector || !run.sector.intent || !run.sector.intent.hardRock) return false;
    if (run.sector.hardRockBroken) return false;
    if (run.decks.some((d, i) => d.id === "drive" && d.lv >= 2 && !isDeckBlocked(i))) return false;
    if (run.crew.some((c) => c.role === "geologist" && !isDeckBlocked(c.deckIdx))) return false;
    return true;
  }

  function drillHit(rawBase, sourceDeckIdx = -1) {
    if (!run || run.status !== "drill" || !run.sector) return 0;
    const sec = run.sector;
    let base = rawBase;

    const driveIdx = run.decks.findIndex((d) => d.id === "drive");
    if (driveIdx >= 0 && !isDeckBlocked(driveIdx)) {
      const drv = run.decks[driveIdx];
      let dBonus = drv.lv >= 2 ? 4 : 2;
      if (drv.state === "hot") dBonus *= 2;
      base += dBonus;
      emit("fx", { type: "deckPing", deckIdx: driveIdx });
    }

    if (hasRelic("obsidian_bit")) base += 3;

    // Driller parked outside Drive/Turbine grants +3 flat m per drill hit
    run.crew.forEach((c) => {
      if (c.role === "driller" && !isDeckBlocked(c.deckIdx)) {
        const dk = run.decks[c.deckIdx];
        if (dk.id !== "drive" && dk.id !== "turbine") base += 3;
      }
    });

    recomputeMult();
    let amount = Math.max(1, base * sec.drillMult);
    if (hasHardRockActive()) amount = Math.max(1, Math.floor(amount * 0.5));

    sec.drilled += amount;
    sec.drilledThisTurn += amount;
    run.totalDepth += amount;

    SZ.Audio.drill();
    emit("fx", { type: "cardDrill", amount, mult: sec.drillMult, deckIdx: sourceDeckIdx });

    // Check Turbine kinetic trigger
    if (!sec.turbineTriggeredThisTurn) {
      const tIdx = run.decks.findIndex((d, i) => d.id === "turbine" && !isDeckBlocked(i));
      if (tIdx >= 0 && !isDeckBlocked(tIdx)) {
        const tDk = run.decks[tIdx];
        const thresh = tDk.lv >= 2 ? 12 : 18;
        if (sec.drilledThisTurn >= thresh) {
          sec.turbineTriggeredThisTurn = true;
          sec.steam += 1;
          drawCards(1);
          if (tDk.lv >= 2) sec.bonusMult += 1;
          recomputeMult();
          emit("fx", { type: "deckPing", deckIdx: tIdx });
          toast(`Turbine (${thresh}m+) : +1 Vapeur & +1 Relais${tDk.lv >= 2 ? " & +1× Mult" : ""} !`, "green");
        }
      }
    }

    // Check Mid-Sector Pockets & Boss Verrous mid-turn!
    (sec.milestones || []).forEach((m) => {
      if (!m.triggered && sec.drilled >= m.depth) {
        applyMilestoneBurst(m);
      }
    });

    // Check 100% Percée!
    if (sec.drilled >= sec.targetDepth) {
      completeSector();
    }
    return amount;
  }

  function gainShield(baseAmt, isShieldCard = false, sourceDeckIdx = -1) {
    if (!run || !run.sector) return 0;
    let total = baseAmt;
    if (isShieldCard) {
      run.decks.forEach((d, idx) => {
        if (d.id === "workshop" && !isDeckBlocked(idx)) {
          let bonus = d.lv >= 2 ? 4 : 2;
          if (d.state === "hot") bonus *= 2;
          total += bonus;
          emit("fx", { type: "deckPing", deckIdx: idx });
        }
      });
    }
    run.sector.shield += total;
    SZ.Audio.shield();
    emit("fx", { type: "cardShield", amount: total, deckIdx: sourceDeckIdx });
    return total;
  }

  function pickHeatTarget(selectedDeckIdx) {
    if (selectedDeckIdx !== null && selectedDeckIdx >= 0 && selectedDeckIdx <= 4) return selectedDeckIdx;
    const fl = run.decks.findIndex((d) => d.state === "flooded");
    if (fl >= 0) return fl;
    const fr = run.decks.findIndex((d) => d.state === "frozen");
    if (fr >= 0) return fr;
    const drv = run.decks.findIndex((d) => d.id === "drive" && d.state === "normal");
    if (drv >= 0) return drv;
    const ov = run.decks.findIndex((d) => d.id === "overcharge" && d.state === "normal");
    if (ov >= 0) return ov;
    for (let i = 4; i >= 0; i--) {
      if (run.decks[i].state === "normal") return i;
    }
    return 4;
  }

  function pickHotTarget(selectedDeckIdx) {
    if (selectedDeckIdx !== null && selectedDeckIdx >= 0 && selectedDeckIdx <= 4 && run.decks[selectedDeckIdx].state === "hot") {
      return selectedDeckIdx;
    }
    for (let i = 4; i >= 0; i--) {
      if (run.decks[i].state === "hot") return i;
    }
    return -1;
  }

  function pickCleanTarget(selectedDeckIdx) {
    if (selectedDeckIdx !== null && selectedDeckIdx >= 0 && selectedDeckIdx <= 4) return selectedDeckIdx;
    const bad = run.decks.findIndex((d) => d.state === "frozen" || d.state === "flooded");
    return bad >= 0 ? bad : 0;
  }

  function playCard(cardUid, selectedDeckIdx = null) {
    if (!run || run.status !== "drill" || !run.sector) return false;
    const sec = run.sector;
    const handPos = sec.hand.indexOf(cardUid);
    if (handPos === -1) return false;
    const cardObj = run.deck.find((c) => c.uid === cardUid);
    if (!cardObj) return false;
    const def = D.CARDS[cardObj.cardId];
    if (!def || sec.steam < def.cost) {
      toast("Vapeur insuffisante !", "red");
      return false;
    }

    sec.steam -= def.cost;
    sec.hand.splice(handPos, 1);
    if (sec.retainedUid === cardUid) sec.retainedUid = null;
    if (def.exhaust) sec.exhaustPile.push(cardUid);
    else sec.discardPile.push(cardUid);

    sec.cardsPlayedThisTurn += 1;
    run.stats.cardsPlayed += 1;

    // 1st Card Triggers (Sonar Deck + Salamander Chassis)
    if (sec.cardsPlayedThisTurn === 1) {
      const sIdx = run.decks.findIndex((d, i) => d.id === "sonar" && !isDeckBlocked(i));
      if (sIdx >= 0 && !isDeckBlocked(sIdx)) {
        sec.hardRockBroken = true;
        drawCards(1);
        emit("fx", { type: "deckPing", deckIdx: sIdx });
        toast("Sonar : +1 Relais & Roche Dure brisée !", "green");
      }
      if (getChassis().id === "salamander" && run.decks.some((d) => d.state === "hot")) {
        drawCards(1);
      }
    }

    if (hasRelic("echo_engine") && sec.cardsPlayedThisTurn % 3 === 0) {
      sec.steam += 1;
      toast("Moteur à Écho : +1 Vapeur !", "green");
    }

    let repeats = 1;
    if (sec.nextCardDouble && def.id !== "chain_valve") {
      repeats += 1;
      sec.nextCardDouble = false;
    }

    if (def.type === "drill") {
      sec.drillCardsThisTurn += 1;
      if (hasRelic("double_piston") && !sec.doublePistonUsed) {
        sec.doublePistonUsed = true;
        repeats += 1;
        toast("Double Piston : Forage ×2 !", "green");
      }
      const drIdx = run.crew.findIndex((c) => {
        if (c.role !== "driller" || isDeckBlocked(c.deckIdx)) return false;
        const id = run.decks[c.deckIdx].id;
        return id === "drive" || id === "turbine";
      });
      if (drIdx >= 0 && !sec.drillerRetriggerUsed) {
        sec.drillerRetriggerUsed = true;
        repeats += 1;
        emit("fx", { type: "deckPing", deckIdx: run.crew[drIdx].deckIdx });
      }
      if (hasRelic("jackhammer") && sec.drillCardsThisTurn === 2) {
        sec.bonusMult += 1;
        recomputeMult();
        toast("Marteau-Piqueur : +1× Mult !", "green");
      }
      run.decks.forEach((d, idx) => {
        if (d.id === "extractor" && !isDeckBlocked(idx)) {
          const f = (d.lv >= 2 ? 4 : 2) * (d.state === "hot" ? 2 : 1);
          run.scrap += f;
          emit("fx", { type: "deckPing", deckIdx: idx });
        }
      });
    }

    for (let rep = 0; rep < repeats; rep++) {
      if (!run || run.status !== "drill" || !run.sector) break;
      switch (def.id) {
        case "strike_drill":
          drillHit(6);
          break;
        case "rivet_shield":
          gainShield(5, true);
          break;
        case "stoke_heat": {
          const ti = pickHeatTarget(selectedDeckIdx);
          applyDeckState(ti, "hot");
          drawCards(1);
          break;
        }
        case "vent_burst": {
          const ti = pickHotTarget(selectedDeckIdx);
          if (ti >= 0) {
            extinguishHotDeck(ti);
            if (run.status === "drill") {
              gainShield(3, false, ti);
              drillHit(9, ti);
            }
          } else {
            drillHit(4);
          }
          break;
        }
        case "steam_rush":
          sec.steam += 1;
          drawCards(1);
          SZ.Audio.valve(true);
          break;
        case "shift_crew":
          sec.crewMovesLeft += 1;
          drawCards(1);
          SZ.Audio.click(1.1);
          break;
        case "sonar_ping":
          sec.hardRockBroken = true;
          if (sec.intent) sec.intent.dmgReduced = (sec.intent.dmgReduced || 0) + 3;
          run.scrap += 4;
          SZ.Audio.chime();
          toast("Onde Sonar : Roche brisée · -3♥ menace · +4F !", "green");
          break;
        case "core_extract":
          run.scrap += 6;
          drillHit(4);
          break;
        case "heavy_bore": {
          const drv = run.decks.find((d) => d.id === "drive");
          drillHit((drv && drv.state === "hot") ? 28 : 14);
          break;
        }
        case "double_bore":
          drillHit(4);
          if (run.status === "drill") drillHit(4);
          break;
        case "thermal_spike": {
          const drvIdx = run.decks.findIndex((d) => d.id === "drive");
          const ti = (selectedDeckIdx !== null && selectedDeckIdx >= 0) ? selectedDeckIdx : (drvIdx >= 0 ? drvIdx : 4);
          applyDeckState(ti, "hot");
          if (run.status === "drill") {
            const hotCnt = Math.max(1, run.decks.filter((d) => d.state === "hot").length);
            drillHit(7 * hotCnt, ti);
          }
          break;
        }
        case "overclock_mult":
          sec.bonusMult += 1;
          recomputeMult();
          drawCards(1);
          SZ.Audio.valve(true);
          break;
        case "cryo_flash": {
          const hotIndices = run.decks.map((d, i) => d.state === "hot" ? i : -1).filter((i) => i >= 0);
          if (hotIndices.length === 0) {
            gainShield(4, true);
          } else {
            let extinguished = 0;
            hotIndices.forEach((hi) => {
              if (run.status === "drill" && extinguishHotDeck(hi)) extinguished += 1;
            });
            if (run.status === "drill" && extinguished > 0) {
              sec.bonusMult += extinguished;
              recomputeMult();
              gainShield(6 * extinguished, true);
            }
          }
          break;
        }
        case "shield_ram":
          drillHit(Math.max(4, sec.shield));
          break;
        case "bastion_wall":
          gainShield(11, true);
          run.decks.forEach((d) => { if (d.state === "frozen") d.state = "normal"; });
          break;
        case "hydro_flush": {
          let drained = 0;
          run.decks.forEach((d) => {
            if (d.state === "flooded") { d.state = "normal"; drained += 1; }
          });
          if (drained > 0) {
            gainShield(5 * drained, false);
            drillHit(6 * drained);
          } else {
            gainShield(4, true);
          }
          break;
        }
        case "steam_condense": {
          const fTarget = (selectedDeckIdx !== null && selectedDeckIdx >= 0 && run.decks[selectedDeckIdx].state === "flooded")
            ? selectedDeckIdx : run.decks.findIndex((d) => d.state === "flooded");
          if (fTarget >= 0) {
            run.decks[fTarget].state = "normal";
            sec.steam += 2;
            sec.bonusMult += 1 + (hasRelic("condenser") ? 1 : 0);
            run.stats.vaporizes = (run.stats.vaporizes || 0) + 1;
            recomputeMult();
            SZ.Audio.hiss();
            emit("fx", { type: "vaporize", deckIdx: fTarget });
            toast("Vaporisation forcée : +2 Vapeur & +1× Mult !", "green");
          } else {
            applyDeckState(pickHeatTarget(selectedDeckIdx), "hot");
          }
          break;
        }
        case "chain_valve":
          sec.nextCardDouble = true;
          SZ.Audio.chime();
          toast("Double Détente : prochain relais ×2 !", "green");
          break;
        case "quick_weld": {
          gainShield(4, true);
          const healed = healHull(2);
          const ci = pickCleanTarget(selectedDeckIdx);
          if (ci >= 0 && (run.decks[ci].state === "frozen" || run.decks[ci].state === "flooded")) {
            run.decks[ci].state = "normal";
            emit("fx", { type: "thaw", deckIdx: ci });
          }
          if (healed > 0) toast(`Soudure : +${healed} ♥ Coque`, "green");
          break;
        }
        case "abyss_break":
          sec.hardRockBroken = true;
          drillHit(20);
          break;
      }
    }

    saveRun();
    emit("stateChanged");
    return true;
  }

  function purgeHotDeck(selectedDeckIdx = null) {
    if (!run || run.status !== "drill" || !run.sector) return false;
    if (getMetaLv("meta_purge") <= 0) { toast("Débloquez la Vanne de Purge à l'Établi.", ""); return false; }
    const sec = run.sector;
    if (sec.purgedThisTurn) { toast("Purge déjà utilisée ce tour.", "red"); return false; }
    const ti = pickHotTarget(selectedDeckIdx);
    if (ti < 0) { toast("Aucun pont 🔥 CHAUD à purger.", ""); return false; }

    sec.purgedThisTurn = true;
    sec.steam += 1;
    sec.shield += 3;
    SZ.Audio.hiss();
    emit("fx", { type: "vent", deckIdx: ti });
    extinguishHotDeck(ti);
    if (run && run.status === "drill") {
      toast(`Purge Pont ${ti + 1} → +1 Vapeur & +3 🛡 !`, "green");
      saveRun();
      emit("stateChanged");
    }
    return true;
  }

  function moveCrew(crewUid, targetDeckIdx) {
    if (!run || !run.sector || run.status !== "drill") return false;
    if (targetDeckIdx < 0 || targetDeckIdx > 4) return false;
    const sec = run.sector;
    if (sec.crewMovesLeft <= 0) {
      toast("Plus de déplacement d'équipage ce tour.", "red");
      return false;
    }
    const member = run.crew.find((c) => c.uid === crewUid);
    if (!member || member.deckIdx === targetDeckIdx) return false;

    const existing = run.crew.filter((c) => c.deckIdx === targetDeckIdx);
    if (existing.length >= 2) existing[0].deckIdx = member.deckIdx;
    member.deckIdx = targetDeckIdx;
    sec.crewMovesLeft -= 1;
    SZ.Audio.click(1.15);

    // Arrival signature reactions!
    if (member.role === "stoker") {
      applyDeckState(targetDeckIdx, "hot");
    } else if (member.role === "medic") {
      if (run.decks[targetDeckIdx].state === "frozen" || run.decks[targetDeckIdx].state === "flooded") {
        run.decks[targetDeckIdx].state = "normal";
        emit("fx", { type: "thaw", deckIdx: targetDeckIdx });
        toast(`${member.name} sécurise et nettoie Pont ${targetDeckIdx + 1} !`, "green");
      }
    } else if (member.role === "geologist") {
      if (!isDeckBlocked(targetDeckIdx)) sec.hardRockBroken = true;
    }

    recomputeMult();
    saveRun();
    emit("stateChanged");
    return true;
  }

  function toggleRetainCard(cardUid) {
    if (!run || !run.sector || run.status !== "drill") return false;
    if (getMetaLv("meta_hold") <= 0) return false;
    const sec = run.sector;
    if (!sec.hand.includes(cardUid)) return false;
    sec.retainedUid = sec.retainedUid === cardUid ? null : cardUid;
    SZ.Audio.click(1.18);
    saveRun();
    emit("stateChanged");
    return true;
  }

  function computeVerticalPlan() {
    if (!run || !run.sector) return { arrows: [], incoming: [[], [], [], [], []], crossVaporizes: [] };
    const hotFrom = new Set();
    const floodFrom = new Set();
    const arrows = [];
    const crossVaporizes = [];

    run.decks.forEach((d, i) => {
      if (d.state === "hot") hotFrom.add(i);
      if (d.state === "flooded") floodFrom.add(i);
    });

    // Active Boiler heats i-1 at end of turn
    run.decks.forEach((d, i) => {
      if (d.id === "boiler" && !isDeckBlocked(i) && i > 0) {
        hotFrom.add(i); // Represents boiler emitting hot upward to i-1
      }
    });

    // Head-on crossing: flooded k (falling ▼) collides with rising hot k+1 (rising ▲)
    for (let k = 0; k < 4; k++) {
      if (floodFrom.has(k) && hotFrom.has(k + 1)) {
        floodFrom.delete(k);
        hotFrom.delete(k + 1);
        crossVaporizes.push({ from: k + 1, to: k, deckIdx: k });
        arrows.push({ from: k + 1, to: k, kind: "vaporize", label: "⚡ VAPORISE +1⚡" });
      }
    }

    const incoming = [[], [], [], [], []];
    for (let i = 0; i < 5; i++) {
      if (hotFrom.has(i) && i > 0) incoming[i - 1].push({ from: i, state: "hot" });
      if (floodFrom.has(i) && i < 4) incoming[i + 1].push({ from: i, state: "flooded" });
      if (run.decks[i].state === "frozen") incoming[i].push({ from: i, state: "frozen" });
    }

    // Check which states stay: hot rises out of its old slot, flooded falls out of its old slot, frozen stays
    for (let k = 0; k < 5; k++) {
      const inc = incoming[k];
      const hasHot = inc.some((x) => x.state === "hot");
      const hasFlood = inc.some((x) => x.state === "flooded");
      const hasFreeze = inc.some((x) => x.state === "frozen");
      const hotSources = inc.filter((x) => x.state === "hot");
      if (hasHot && hasFlood) {
        arrows.push({ from: k + 1, to: k, kind: "vaporize", label: "▲ VAPORISE +1⚡" });
      } else if (hotSources.length >= 2) {
        arrows.push({ from: hotSources[0].from, to: k, kind: "overheat", label: "▲ SURCHAUFFE!" });
      } else {
        if (hasHot && hasFreeze) {
          arrows.push({ from: hotSources[0].from, to: k, kind: "vaporize", label: "▲ DÉGÈLE ❄️" });
        } else if (hasHot) {
          const src = hotSources[0].from;
          arrows.push({ from: src, to: k, kind: "heat", label: "▲ 🔥 CHAUD" });
        }
        if (hasFlood) {
          const fSrc = inc.find((x) => x.state === "flooded").from;
          arrows.push({ from: fSrc, to: k, kind: "water", label: "▼ 💧 EAU" });
        }
      }
    }
    return { arrows, incoming, crossVaporizes };
  }

  function getNextTurnPreview() {
    if (!run || !run.sector || !run.sector.intent) return null;
    const sec = run.sector;
    const th = sec.intent;
    const asc = getAscension();
    const pressureExtra = sec.turn >= asc.pressureTurn ? (sec.turn - asc.pressureTurn + 1) * 2 : 0;

    let paradeBonus = 0;
    run.crew.forEach((c) => {
      if (c.role === "mechanic" && !isDeckBlocked(c.deckIdx)) {
        paradeBonus += (th.targets || []).includes(c.deckIdx) ? 3 : 1;
      }
    });

    const sonarLv2 = run.decks.some((d, idx) => d.id === "sonar" && d.lv >= 2 && !isDeckBlocked(idx)) ? 2 : 0;
    let rawDmg = Math.max(0, (th.dmg || 0) + pressureExtra - (th.dmgReduced || 0) - sonarLv2);
    if (sec.isBoss && sec.bossStagger) rawDmg = Math.floor(rawDmg * 0.5);

    const totalShield = sec.shield + paradeBonus;
    const blocked = Math.min(totalShield, rawDmg);
    const netDmg = Math.max(0, rawDmg - blocked);
    const vert = computeVerticalPlan();

    return {
      incomingDmg: rawDmg,
      pressureExtra,
      paradeBonus,
      totalShield,
      blocked,
      netDmg,
      hardRockActive: hasHardRockActive(),
      targetDecks: th.targets || [],
      verticalArrows: vert.arrows
    };
  }

  function endPlayerTurn() {
    if (!run || run.status !== "drill" || !run.sector) return false;
    const sec = run.sector;
    const th = sec.intent;
    const asc = getAscension();

    // 1. Discard hand (except retained card)
    const kept = [];
    sec.hand.forEach((cUid) => {
      if (sec.retainedUid && cUid === sec.retainedUid && kept.length === 0) kept.push(cUid);
      else sec.discardPile.push(cUid);
    });
    sec.hand = kept;
    sec.retainedUid = null;

    // 2. Mechanic parade + Sonar Lv2 + Pressure + Threat resolution
    let parade = 0;
    run.crew.forEach((c) => {
      if (c.role === "mechanic" && !isDeckBlocked(c.deckIdx)) {
        parade += (th.targets || []).includes(c.deckIdx) ? 3 : 1;
      }
    });
    sec.shield += parade;

    const pressureExtra = sec.turn >= asc.pressureTurn ? (sec.turn - asc.pressureTurn + 1) * 2 : 0;
    const sonarLv2 = run.decks.some((d, idx) => d.id === "sonar" && d.lv >= 2 && !isDeckBlocked(idx)) ? 2 : 0;
    let rawDmg = Math.max(0, (th.dmg || 0) + pressureExtra - (th.dmgReduced || 0) - sonarLv2);
    if (sec.isBoss && sec.bossStagger) rawDmg = Math.floor(rawDmg * 0.5);

    const blocked = Math.min(sec.shield, rawDmg);
    const netDmg = Math.max(0, rawDmg - blocked);

    emit("fx", { type: "enemyResolve", blocked, netDmg, dmg: rawDmg });

    if (blocked > 0) SZ.Audio.shield();
    if (netDmg > 0) {
      SZ.Audio.thud();
      applyRawDamage(netDmg, th.name);
      if (!run || run.status === "defeat") { saveRun(); return true; }
    } else {
      // Infirmary triggers if 0 Hull damage taken!
      run.decks.forEach((d, idx) => {
        if (d.id === "infirmary" && !isDeckBlocked(idx)) {
          const healed = healHull(d.lv >= 2 ? 4 : 2);
          if (d.lv >= 2) run.bonusShieldNextTurn = (run.bonusShieldNextTurn || 0) + 2;
          if (healed > 0) toast(`Infirmerie : +${healed} ♥ Coque !`, "green");
        }
      });
    }

    if (blocked > 0 && hasRelic("reactive_armor")) {
      toast("Blindage Réactif : +8 m gratuits !", "green");
      drillHit(8);
      if (!run || run.status !== "drill" || !run.sector) { saveRun(); return true; }
    }

    // 3. Vertical Binary Physics (🔥 rises ▲, 💧 falls ▼, Boiler heats ▲, Crossing Vaporizes!)
    const { incoming, crossVaporizes } = computeVerticalPlan();
    // Clear existing rising/falling states cleanly, then resolve crossing & arrivals slot by slot
    run.decks.forEach((d) => {
      if (d.state === "hot" || d.state === "flooded") d.state = "normal";
    });
    crossVaporizes.forEach((cv) => {
      if (!run || run.status !== "drill") return;
      run.bonusSteamNextTurn = (run.bonusSteamNextTurn || 0) + 1;
      if (hasRelic("condenser")) run.bonusMultNextTurn = (run.bonusMultNextTurn || 0) + 1;
      run.stats.vaporizes = (run.stats.vaporizes || 0) + 1;
      SZ.Audio.hiss();
      emit("fx", { type: "vaporize", deckIdx: cv.deckIdx });
      toast(`Vaporisation 🔥+💧 (Pont ${cv.deckIdx + 1}) → +1 Vapeur${hasRelic("condenser") ? " & +1× Mult" : ""} !`, "green");
    });
    for (let k = 0; k < 5; k++) {
      if (!run || run.status !== "drill") break;
      incoming[k].forEach((ev) => {
        if (ev.state !== "frozen" && run.status === "drill") {
          applyDeckState(k, ev.state, { duringShift: true, silent: true });
        }
      });
    }
    if (!run || run.status !== "drill" || !run.sector) { saveRun(); return true; }

    // 4. Apply incoming threat deck state (hot / flooded / frozen) to first non-immune target
    if (th.stateApply && th.targets && th.targets.length > 0) {
      const targetIdx = th.targets.find((ti) => !hasMedicOn(ti)) ?? th.targets[0];
      applyDeckState(targetIdx, th.stateApply, { duringShift: true });
      if (!run || run.status !== "drill" || !run.sector) { saveRun(); return true; }
    }

    // 5. Pump auto-drain
    run.decks.forEach((d, idx) => {
      if (d.id === "pump" && d.state !== "frozen") {
        const candidates = [idx, idx - 1, idx + 1].filter((k) => k >= 0 && k <= 4);
        let drained = 0;
        candidates.forEach((ci) => {
          if (run.decks[ci].state === "flooded" && (d.lv >= 2 || drained === 0)) {
            run.decks[ci].state = "normal";
            drained += 1;
          }
        });
        if (drained > 0) {
          run.bonusShieldNextTurn = (run.bonusShieldNextTurn || 0) + drained * (d.lv >= 2 ? 6 : 4);
          if (d.lv >= 2) run.bonusSteamNextTurn = (run.bonusSteamNextTurn || 0) + 1;
          drillHit(drained * (d.lv >= 2 ? 6 : 5), idx);
          toast(`Pompes : ${drained}💧 drainée(s) → Bouclier & Forage !`, "green");
        }
      }
    });
    if (!run || run.status !== "drill" || !run.sector) { saveRun(); return true; }

    run.stats.turns += 1;
    sec.turn += 1;
    beginPlayerTurn();
    saveRun();
    return true;
  }

  // ========================================================================
  // SECTOR COMPLETION & ROGUELITE DRAFT / REWARDS
  // ========================================================================
  function completeSector() {
    if (!run || !run.sector) return;
    const sec = run.sector;
    const asc = getAscension();
    run.stats.sectors += 1;

    const baseScrap = sec.isBoss ? 45 : sec.nodeType === "rich" ? 38 : sec.nodeType === "hazard" ? 30 : 22;
    const geoBonus = run.crew.filter((c) => c.role === "geologist").length * 6;
    const totalScrap = baseScrap + geoBonus;
    run.scrap += totalScrap;

    const baseCores = sec.isBoss ? 12 : sec.nodeType === "rich" ? 7 : sec.nodeType === "hazard" ? 6 : 4;
    const extCores = run.decks.filter((d) => d.id === "extractor" && d.lv >= 2).length;
    const coreMult = asc.coreBonus * (1 + getMetaLv("meta_cores") * 0.25);
    const totalCores = Math.max(1, Math.round((baseCores + extCores) * coreMult));
    run.coresEarned += totalCores;

    // Medic & Field Kit end-of-sector healing
    const medHeal = run.crew.filter((c) => c.role === "medic").length * 2 + (hasRelic("field_kit") ? 4 : 0);
    if (medHeal > 0) healHull(medHeal);

    run.decks.forEach((d) => { d.state = "normal"; });
    SZ.Audio.chime();

    // Advance Stratum or Win after Strate 4 Boss
    if (sec.isBoss) {
      if (run.stratum >= 4) {
        run.sector = null;
        finishRun(true);
        return;
      }
      run.stratum += 1;
      healHull(4);
      run.map = generateStratumMap(run.stratum);
      toast(`STRATE ${run.stratum} ATTEINTE ! (+4 ♥ Coque)`, "green");
    }

    const ch = getChassis();
    const numChoices = ch.draftChoices || 3;
    const cardPool = shuffle(Object.values(D.CARDS).filter((c) => c.draftable && c.minStratum <= run.stratum));
    const choices = [];

    // Hazard or Boss guarantees a Relic choice in draft
    if (sec.isBoss || sec.nodeType === "hazard") {
      const rPool = shuffle(D.RELICS.filter((r) => !run.relics.includes(r.id) && r.minStratum <= run.stratum));
      if (rPool.length > 0) {
        const r = rPool[0];
        choices.push({ kind: "relic", relicId: r.id, title: r.name, tag: `RELIQUE · ${r.tag}`, desc: r.desc });
      }
    } else if (Math.random() < 0.35) {
      const availDecks = shuffle(Object.values(D.DECKS).filter((dk) => !run.decks.some((cur) => cur.id === dk.id)));
      if (availDecks.length > 0) {
        const dk = availDecks[0];
        choices.push({ kind: "deck", deckId: dk.id, title: dk.name, tag: `PONT · ${dk.archetype.toUpperCase()}`, desc: dk.desc });
      }
    }

    while (choices.length < numChoices && cardPool.length > 0) {
      const c = cardPool.shift();
      choices.push({
        kind: "card",
        cardId: c.id,
        title: c.name,
        tag: `RELAIS ${c.rarity === "rare" ? "RARE" : ""} · ⚡${c.cost}`.trim(),
        desc: c.desc
      });
    }

    run.status = "map";
    run.pendingDraft = {
      title: sec.isBoss ? `PERCÉE STRATE ${run.stratum - 1}` : "PERCÉE COMPLÉTÉE",
      isBoss: sec.isBoss,
      nodeType: sec.nodeType,
      rewardNote: `+${totalScrap} Fer · +${totalCores} ◆${medHeal > 0 ? ` · +${medHeal} ♥` : ""}`,
      choices
    };
    run.sector = null;

    saveRun();
    emit("openDraft", run.pendingDraft);
  }

  function applyDraftChoice(choiceIdx, deckSlotIdx = null) {
    if (!run || !run.pendingDraft) return false;
    const c = run.pendingDraft.choices[choiceIdx];
    if (!c) return false;

    if (c.kind === "deck" && (deckSlotIdx === null || deckSlotIdx === undefined)) {
      emit("pickDeckSlot", { choiceIdx, deckId: c.deckId });
      return true;
    }

    if (c.kind === "card") {
      run.deck.push({ uid: uid(), cardId: c.cardId });
      toast(`${D.CARDS[c.cardId].name} ajouté au chargeur !`, "green");
    } else if (c.kind === "relic") {
      addRelic(c.relicId);
      toast(`Relique : ${D.RELICS.find((x) => x.id === c.relicId).name} !`, "green");
    } else if (c.kind === "deck" && deckSlotIdx >= 0 && deckSlotIdx <= 4) {
      run.decks[deckSlotIdx] = { id: c.deckId, lv: 1, state: "normal" };
      toast(`${D.DECKS[c.deckId].name} installé au Pont ${deckSlotIdx + 1} !`, "green");
    }

    run.pendingDraft = null;
    SZ.Audio.upgrade();
    saveRun();
    emit("showMap");
    return true;
  }

  function rerollDraft() {
    if (!run || !run.pendingDraft) return false;
    if (run.rerollsLeft > 0) run.rerollsLeft -= 1;
    else if (run.scrap >= 12) run.scrap -= 12;
    else return false;

    const ch = getChassis();
    const num = ch.draftChoices || 3;
    const isRare = !!run.pendingDraft.isOpening;
    const pool = shuffle(Object.values(D.CARDS).filter((c) => c.draftable && c.minStratum <= run.stratum && (!isRare || c.rarity === "rare")));
    run.pendingDraft.choices = pool.slice(0, num).map((c) => ({
      kind: "card", cardId: c.id, title: c.name,
      tag: `RELAIS ${c.rarity === "rare" ? "RARE" : ""} · ⚡${c.cost}`.trim(), desc: c.desc
    }));

    SZ.Audio.click(1.15);
    saveRun();
    emit("openDraft", run.pendingDraft);
    return true;
  }

  function skipDraft() {
    if (!run || !run.pendingDraft) return false;
    run.scrap += 10;
    run.pendingDraft = null;
    toast("Draft passé : +10 Ferraille !", "");
    saveRun();
    emit("showMap");
    return true;
  }

  // ========================================================================
  // UNDERGROUND WORKSHOP & CAMP EVENTS
  // ========================================================================
  function openWorkshop(node) {
    const rPool = shuffle(D.RELICS.filter((r) => !run.relics.includes(r.id) && r.minStratum <= run.stratum)).slice(0, 2);
    const cPool = shuffle(Object.values(D.CARDS).filter((c) => c.draftable && c.minStratum <= run.stratum)).slice(0, 2);

    run.pendingShop = {
      nodeId: node.id,
      repaired: false,
      removed: false,
      relics: rPool.map((r) => ({ id: r.id, price: r.minStratum > 1 ? 36 : 30, bought: false })),
      cards: cPool.map((c) => ({ id: c.id, price: c.rarity === "rare" ? 22 : 14, bought: false }))
    };
    saveRun();
    emit("openWorkshop", run.pendingShop);
  }

  function swapDeckOrder(a, b) {
    if (!run || a < 0 || a > 4 || b < 0 || b > 4 || a === b) return false;
    const tmp = run.decks[a];
    run.decks[a] = run.decks[b];
    run.decks[b] = tmp;
    run.crew.forEach((c) => {
      if (c.deckIdx === a) c.deckIdx = b;
      else if (c.deckIdx === b) c.deckIdx = a;
    });
    SZ.Audio.click(1.05);
    saveRun();
    return true;
  }

  function shopRepairHull() {
    if (!run || !run.pendingShop || run.scrap < 16 || run.hull >= run.maxHull) return false;
    run.scrap -= 16;
    const g = healHull(8);
    SZ.Audio.upgrade();
    toast(`Coque réparée : +${g} ♥ !`, "green");
    saveRun();
    return true;
  }

  function shopUpgradeDeck(deckIdx) {
    if (!run || !run.pendingShop || run.scrap < 28) return false;
    const dk = run.decks[deckIdx];
    if (!dk || dk.lv >= 2) return false;
    run.scrap -= 28;
    dk.lv = 2;
    SZ.Audio.upgrade();
    toast(`${D.DECKS[dk.id].name} amélioré Niveau 2 !`, "green");
    saveRun();
    return true;
  }

  function shopBuyRelic(idx) {
    if (!run || !run.pendingShop) return false;
    const item = run.pendingShop.relics[idx];
    if (!item || item.bought || run.scrap < item.price) return false;
    run.scrap -= item.price;
    item.bought = true;
    addRelic(item.id);
    SZ.Audio.chime();
    toast(`${D.RELICS.find((x) => x.id === item.id).name} installée !`, "green");
    saveRun();
    return true;
  }

  function shopBuyCard(idx) {
    if (!run || !run.pendingShop) return false;
    const item = run.pendingShop.cards[idx];
    if (!item || item.bought || run.scrap < item.price) return false;
    run.scrap -= item.price;
    item.bought = true;
    run.deck.push({ uid: uid(), cardId: item.id });
    SZ.Audio.upgrade();
    toast(`${D.CARDS[item.id].name} ajoutée !`, "green");
    saveRun();
    return true;
  }

  function shopRemoveCard(cardUid) {
    if (!run || !run.pendingShop || getMetaLv("meta_archive") <= 0) return false;
    if (run.pendingShop.removed || run.scrap < 15 || run.deck.length <= 6) return false;
    const pos = run.deck.findIndex((c) => c.uid === cardUid);
    if (pos === -1) return false;
    const removed = run.deck.splice(pos, 1)[0];
    run.scrap -= 15;
    run.pendingShop.removed = true;
    SZ.Audio.click(0.95);
    toast(`${D.CARDS[removed.cardId].name} démonté du chargeur !`, "green");
    saveRun();
    return true;
  }

  function closeWorkshop() {
    if (!run) return;
    run.pendingShop = null;
    saveRun();
    emit("showMap");
  }

  function openCampEvent() {
    let pool = D.EVENTS.filter((e) => !run.usedEvents.includes(e.id));
    if (pool.length === 0) { run.usedEvents = []; pool = D.EVENTS.slice(); }
    const ev = pickRand(pool);
    run.usedEvents.push(ev.id);
    run.pendingEvent = ev;
    saveRun();
    emit("openEvent", ev);
  }

  function resolveCampEvent(choiceIdx) {
    if (!run || !run.pendingEvent) return false;
    const c = run.pendingEvent.choices[choiceIdx];
    if (!c) return false;
    if (c.costScrap && run.scrap < c.costScrap) return false;
    if (c.costScrap) run.scrap -= c.costScrap;

    const ef = c.effect || {};
    if (ef.scrap) run.scrap += ef.scrap;
    if (ef.cores) run.coresEarned += ef.cores;
    if (ef.maxHull) { run.maxHull += ef.maxHull; run.hull += ef.maxHull; }
    if (ef.hull > 0) healHull(ef.hull);
    if (ef.hull < 0) {
      applyRawDamage(Math.abs(ef.hull), run.pendingEvent.title);
      if (!run || run.status === "defeat") { run.pendingEvent = null; saveRun(); return true; }
    }
    if (ef.relic) {
      const rPool = shuffle(D.RELICS.filter((r) => !run.relics.includes(r.id)));
      if (rPool.length) {
        addRelic(rPool[0].id);
        toast(`Relique obtenue : ${rPool[0].name} !`, "green");
      } else {
        run.scrap += 30;
      }
    }
    if (ef.recruit) {
      if (run.crew.length < 5) {
        const missing = Object.keys(D.ROLES).filter((r) => !run.crew.some((x) => x.role === r));
        const role = pickRand(missing.length ? missing : Object.keys(D.ROLES));
        const m = { uid: uid(), name: pickRand(D.CREW_NAMES), role, deckIdx: 0 };
        run.crew.push(m);
        toast(`${m.name} (${D.ROLES[role].name}) recruté !`, "green");
      } else {
        run.scrap += 22;
        toast("Équipage complet : +22 Ferraille !", "green");
      }
    }
    if (ef.randomUpgrade) {
      const lv1 = run.decks.filter((d) => d.lv < 2);
      if (lv1.length) {
        const pick = pickRand(lv1);
        pick.lv = 2;
        toast(`${D.DECKS[pick.id].name} amélioré Niveau 2 !`, "green");
      } else {
        run.scrap += 30;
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
    }

    if (ef.rareCard) {
      const pool = shuffle(Object.values(D.CARDS).filter((card) => card.draftable && card.rarity === "rare")).slice(0, 3);
      if (pool.length) {
        run.pendingDraft = {
          title: "RELAIS RARE TROUVÉ",
          isBoss: false,
          nodeType: "camp",
          choices: pool.map((card) => ({ kind: "card", cardId: card.id, title: card.name, tag: `RELAIS RARE · ⚡${card.cost}`, desc: card.desc }))
        };
        saveRun();
        emit("openDraft", run.pendingDraft);
        return true;
      }
    }

    if (ef.removeCard && run.deck.length > 6) {
      run.deck.pop();
      toast("1 relais excédentaire démonté de votre chargeur !", "green");
    }

    saveRun();
    emit("showMap");
    return true;
  }

  function finishRun(victory) {
    if (!run) return;
    run.status = victory ? "victory" : "defeat";
    run.sector = null;
    const depthBonus = Math.floor(run.totalDepth / 35);
    const victoryBonus = victory ? 18 : 0;
    const coreMult = 1 + getMetaLv("meta_cores") * 0.25;
    const totalCores = Math.max(4, Math.round((run.coresEarned + depthBonus + victoryBonus) * coreMult));
    run.finalCoresBanked = totalCores;

    meta.cores += totalCores;
    meta.bestDepth = Math.max(meta.bestDepth, Math.round(run.totalDepth));
    if (victory) {
      meta.wins += 1;
      if (meta.maxAscension < 5 && run.ascension >= meta.maxAscension) {
        meta.maxAscension = Math.min(5, meta.maxAscension + 1);
      }
      SZ.Audio.victory();
    } else {
      SZ.Audio.defeat();
    }
    saveMeta();
    saveRun();
    emit("runEnded", { victory, totalCores });
  }

  function exportSave() {
    try { return btoa(unescape(encodeURIComponent(JSON.stringify({ meta, run })))); } catch (e) { return ""; }
  }
  function importSave(str) {
    try {
      const obj = JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
      if (!obj || !obj.meta) return false;
      meta = normalizeMeta(obj.meta);
      run = obj.run ? normalizeRun(obj.run) : null;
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
    getMetaLv, buyMetaUpgrade, unlockChassis, selectChassis, selectAscension, selectKeepsake,
    hasRelic, getChassis, getAscension, getStratum,
    startNewRun, abandonRun, applyOpeningBlessing,
    enterMapNode, findMapNode,
    playCard, purgeHotDeck, moveCrew, toggleRetainCard, endPlayerTurn, getNextTurnPreview,
    rerollDraft, applyDraftChoice, skipDraft,
    swapDeckOrder, shopRepairHull, shopUpgradeDeck, shopBuyRelic, shopBuyCard, shopRemoveCard, closeWorkshop,
    resolveCampEvent,
    exportSave, importSave, hardResetAll,
    onEvent
  };
})();
