/* ==========================================================================
   STRATE ZÉRO v6 — Expanded Roguelite Content & Canonical Asset Registry
   3 Chassis · 14 Decks (28 A/B Branches) · 36 Relics · 5 Classes · 16 Traits
   4 Geological Strata (24 Threats + 4 Bosses) · 12 Expedition Camp Events
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.Data = {
  // ========================================================================
  // CANONICAL ASSET PATH MAP (Single Source of Truth for Canvas & DOM)
  // ========================================================================
  ASSET_PATHS: {
    // Backgrounds
    bg_hangar: "assets/bg/bg_hangar.jpg",
    bg_map: "assets/bg/bg_map.jpg",
    bg_blueprint: "assets/bg/bg_blueprint.jpg",
    bg_s1: "assets/bg/bg_s1.jpg",
    bg_s2: "assets/bg/bg_s2.jpg",
    bg_s3: "assets/bg/bg_s3.jpg",
    bg_s4: "assets/bg/bg_s4.jpg",

    // Rigs & Drill
    rig_anvil: "assets/rigs/rig_anvil.png",
    rig_salamander: "assets/rigs/rig_salamander.png",
    rig_astrolabe: "assets/rigs/rig_astrolabe.png",
    drill_collar: "assets/rigs/drill_collar.png",
    drill_auger: "assets/rigs/drill_auger.png",

    // Deck Interiors
    deck_boiler: "assets/decks/deck_boiler.jpg",
    deck_drive: "assets/decks/deck_drive.jpg",
    deck_pump: "assets/decks/deck_pump.jpg",
    deck_quarters: "assets/decks/deck_quarters.jpg",
    deck_workshop: "assets/decks/deck_workshop.jpg",
    deck_sonar: "assets/decks/deck_sonar.jpg",
    deck_cryo: "assets/decks/deck_cryo.jpg",
    deck_greenhouse: "assets/decks/deck_greenhouse.jpg",
    deck_overcharge: "assets/decks/deck_overcharge.jpg",
    deck_airlock: "assets/decks/deck_airlock.jpg",
    deck_turbine: "assets/decks/deck_turbine.jpg",
    deck_extractor: "assets/decks/deck_extractor.jpg",
    deck_infirmary: "assets/decks/deck_infirmary.jpg",

    // Crew Portraits & 4-Frame Work Animations
    crew_driller: "assets/crew/crew_driller.png",
    crew_stoker: "assets/crew/crew_stoker.png",
    crew_mechanic: "assets/crew/crew_mechanic.png",
    crew_geologist: "assets/crew/crew_geologist.png",
    crew_medic: "assets/crew/crew_medic.png",
    crew_driller_anim: "assets/crew/crew_driller_anim.png",
    crew_stoker_anim: "assets/crew/crew_stoker_anim.png",
    crew_mechanic_anim: "assets/crew/crew_mechanic_anim.png",
    crew_geologist_anim: "assets/crew/crew_geologist_anim.png",
    crew_medic_anim: "assets/crew/crew_medic_anim.png",

    // Sprite-Sheet VFX & Animated Props
    fx_flames: "assets/fx/fx_flames.png",
    fx_steam: "assets/fx/fx_steam.png",
    fx_sparks: "assets/fx/fx_sparks.png",
    fx_electric: "assets/fx/fx_electric.png",
    fx_water_ice: "assets/fx/fx_water_ice.png",
    fx_debris_dmg: "assets/fx/fx_debris_dmg.png",
    fx_machinery: "assets/fx/fx_machinery.png",
    fx_water_wave: "assets/fx/fx_water_wave.png",
    fx_deck_props: "assets/fx/fx_deck_props.png",
    fx_hazards: "assets/fx/fx_hazards.png",
    fx_strata_props: "assets/fx/fx_strata_props.png",

    // Illustrated Scene Banners
    boss_1: "assets/scenes/boss_1.jpg",
    boss_2: "assets/scenes/boss_2.jpg",
    boss_3: "assets/scenes/boss_3.jpg",
    boss_4: "assets/scenes/boss_4.jpg",
    ev_workshop: "assets/scenes/ev_workshop.jpg",
    ev_camp: "assets/scenes/ev_camp.jpg",
    ev_vein: "assets/scenes/ev_vein.jpg",
    ev_rest: "assets/scenes/ev_rest.jpg",
    end_victory: "assets/scenes/end_victory.jpg",
    end_defeat: "assets/scenes/end_defeat.jpg"
  },

  assetUrl(key) {
    return this.ASSET_PATHS[key] || "";
  },

  RELIC_TAG_STYLE: {
    BLINDAGE:  { icon: "⛨", cls: "tag-armor" },
    THERMIQUE: { icon: "♨", cls: "tag-heat" },
    HYDRO:     { icon: "💧", cls: "tag-hydro" },
    SONAR:     { icon: "◎", cls: "tag-sonar" },
    ÉQUIPAGE:  { icon: "★", cls: "tag-crew" },
    FORAGE:    { icon: "▼", cls: "tag-drill" }
  },

  // ========================================================================
  // 3 ASYMMETRIC DRILL CHASSIS
  // ========================================================================
  CHASSIS: [
    {
      id: "anvil",
      rigImg: "rig_anvil",
      name: "L'ENCLUME",
      tag: "BLINDAGE & RÉPARATION",
      unlockCost: 0,
      maxHull: 105,
      baseSteam: 4,
      overheatLimit: 85,
      draftChoices: 3,
      startDecks: ["quarters", "workshop", "boiler", "pump", "drive"],
      startRelic: "riveted_plates",
      startCrew: ["driller", "stoker", "mechanic", "medic"],
      desc: "Châssis blindé équilibré : +3 Blindage/tour, commence avec Atelier, Pompes et Plaques Rivetées."
    },
    {
      id: "salamander",
      rigImg: "rig_salamander",
      name: "LA SALAMANDRE",
      tag: "SURCHARGE THERMIQUE",
      unlockCost: 28,
      maxHull: 90,
      baseSteam: 4,
      overheatLimit: 105,
      draftChoices: 3,
      startDecks: ["quarters", "boiler", "overcharge", "cryo", "drive"],
      startRelic: "live_steam",
      startCrew: ["driller", "stoker", "stoker", "mechanic"],
      desc: "Seuil de surchauffe à 105°C. Commence avec Chambre Surcharge, Cryo et Vapeur Vive."
    },
    {
      id: "astrolabe",
      rigImg: "rig_astrolabe",
      name: "L'ASTROLABE",
      tag: "SONAR & ÉCONOMIE",
      unlockCost: 45,
      maxHull: 95,
      baseSteam: 4,
      overheatLimit: 85,
      draftChoices: 4,
      startDecks: ["sonar", "extractor", "boiler", "pump", "drive"],
      startRelic: "echo_engine",
      startCrew: ["driller", "geologist", "mechanic", "medic"],
      desc: "4 choix par draft. Commence avec Sonar, Extracteur de Veine et Moteur à Écho."
    }
  ],

  // ========================================================================
  // 5 PRESSURE / ASCENSION LEVELS
  // ========================================================================
  ASCENSIONS: [
    { lv: 1, name: "P1", desc: "Pression standard (idéal pour apprendre les synergies).", threatMult: 1.0, depthMult: 1.0, coreBonus: 1.0 },
    { lv: 2, name: "P2", desc: "Menaces +15%, +25% Carottes remontées.", threatMult: 1.15, depthMult: 1.06, coreBonus: 1.25 },
    { lv: 3, name: "P3", desc: "Menaces +30%, roche +12%, +50% Carottes.", threatMult: 1.30, depthMult: 1.12, coreBonus: 1.50 },
    { lv: 4, name: "P4", desc: "Menaces +45%, fatigue +20%, +80% Carottes.", threatMult: 1.45, depthMult: 1.18, coreBonus: 1.80 },
    { lv: 5, name: "P5", desc: "Abîme Extrême : menaces +65%, boss renforcés, ×2.2 Carottes.", threatMult: 1.65, depthMult: 1.25, coreBonus: 2.20 }
  ],

  // ========================================================================
  // 8 PERMANENT SURFACE BASE META-UPGRADES
  // ========================================================================
  META_UPGRADES: [
    { id: "meta_morale", short: "RATIONS",   bpSide: "L", bpRow: 0, ax: 0.36, ay: 0.20, name: "Rations Chaudes",    maxLv: 3, baseCost: 12, stepCost: 11, desc: "+8% Moral initial et fatigue -10%." },
    { id: "meta_reroll", short: "ARCHIVES",  bpSide: "R", bpRow: 0, ax: 0.64, ay: 0.22, name: "Archives de Plans",  maxLv: 3, baseCost: 14, stepCost: 12, desc: "+1 relance gratuite de draft par descente." },
    { id: "meta_hull",   short: "RIVETS",    bpSide: "L", bpRow: 1, ax: 0.35, ay: 0.40, name: "Rivets d'Acier",     maxLv: 4, baseCost: 12, stepCost: 10, desc: "+10 Coque max au départ par niveau." },
    { id: "meta_scrap",  short: "OUTILS",    bpSide: "R", bpRow: 1, ax: 0.65, ay: 0.42, name: "Caisse à Outils",    maxLv: 4, baseCost: 10, stepCost: 9,  desc: "+15 Ferraille de départ par niveau." },
    { id: "meta_steam",  short: "VANNE",     bpSide: "L", bpRow: 2, ax: 0.36, ay: 0.60, name: "Vanne Principale",   maxLv: 2, baseCost: 28, stepCost: 34, desc: "+1 Vapeur max au départ par niveau." },
    { id: "meta_heal",   short: "CHANTIER",  bpSide: "R", bpRow: 2, ax: 0.64, ay: 0.60, name: "Chantier de Strate", maxLv: 3, baseCost: 14, stepCost: 12, desc: "+12 Coque réparée entre chaque strate." },
    { id: "meta_relic",  short: "RELIQUE",   bpSide: "L", bpRow: 3, ax: 0.38, ay: 0.77, name: "Relique de Surface", maxLv: 1, baseCost: 30, stepCost: 0,  desc: "Démarre chaque descente avec +1 relique aléatoire bonus." },
    { id: "meta_cores",  short: "CAROTTIER", bpSide: "R", bpRow: 3, ax: 0.56, ay: 0.85, name: "Carottier Calibré",  maxLv: 3, baseCost: 16, stepCost: 14, desc: "+20% Carottes récoltées par niveau." }
  ],

  // ========================================================================
  // 14 DISTINCT DECKS WITH EXPLICIT VERTICAL SYNERGIES & A/B BRANCHES
  // ========================================================================
  DECKS: {
    drive: {
      id: "drive", name: "Transmission Foreuse", short: "FOREUSE", img: "deck_drive",
      archetype: "Forage", preferredRole: "driller", maxSteam: 3, baseHeat: 10,
      synHint: "▲ Sa chaleur monte vers le pont au-dessus · +20% forage si ≥ 45°C",
      desc: "+13 m forage/Vapeur (+14 m si Foreur). Chauffe de +10°C/Vapeur. À ≥ 45°C : +20% forage (ramollit la roche).",
      branchA: { name: "Foreuse Diamant", desc: "+17 m/Vapeur et ignore totalement les malus de Roche Dure (-50% dégâts Roche Dure)." },
      branchB: { name: "Foreuse Thermique", desc: "+15 m/Vapeur et +18 m bonus si ce pont est ≥ 50°C." }
    },
    boiler: {
      id: "boiler", name: "Chaudière Vapeur", short: "CHAUDIÈRE", img: "deck_boiler",
      archetype: "Thermique", preferredRole: "stoker", maxSteam: 2, baseHeat: 12,
      synHint: "▲ Booste le pont juste AU-DESSUS (+20% & +6°C)",
      desc: "Passif : +1 Vapeur/tour & +10°C, et booste +20% le pont juste AU-DESSUS. Avec Vapeur : +14°C et +1 Vapeur au tour suivant.",
      branchA: { name: "Foyer Double", desc: "Passif +2 Vapeur/tour, +16°C et booste +30% le pont au-dessus." },
      branchB: { name: "Collecteur Montant", desc: "Chauffe (+14°C) et booste (+25%) les 2 ponts au-dessus." }
    },
    pump: {
      id: "pump", name: "Pompes de Cale", short: "POMPES", img: "deck_pump",
      archetype: "Hydro", preferredRole: "mechanic", maxSteam: 2, baseHeat: 0,
      synHint: "▼ Placez SOUS les ponts humides : chaque eau drainée → +5 Blindage & +4 m",
      desc: "Draine 2 Eau/Vapeur (ce pont + voisins). Chaque Eau drainée donne +5 Blindage & +4 m forage (+1 Eau si Mécanicien).",
      branchA: { name: "Condenseur Hydro", desc: "Chaque Eau drainée donne EN PLUS +1 Vapeur au tour suivant !" },
      branchB: { name: "Pompe Haute Pression", desc: "Draine toute la foreuse et donne +10 Blindage par Eau drainée." }
    },
    quarters: {
      id: "quarters", name: "Dortoir d'Équipage", short: "DORTOIR", img: "deck_quarters",
      archetype: "Équipage", preferredRole: "medic", maxSteam: 2, baseHeat: 2,
      synHint: "Spécialiste ici : -50% fatigue & REPOSÉ (+25% effet au tour suivant)",
      desc: "Spécialiste ici : récupère -50% fatigue, +5 Moral et gagne REPOSÉ (+25% au tour suivant). Vapeur : -15% fatigue globale & +5 Moral.",
      branchA: { name: "Carré Chauffé", desc: "Si 15–65°C : -65% fatigue, +10 Moral et REPOSÉ passe à +40% !" },
      branchB: { name: "Quart de Relève", desc: "Avec 1+ Vapeur : +1 Vapeur au tour suivant si un spécialiste se repose ici." }
    },
    workshop: {
      id: "workshop", name: "Atelier de Coque", short: "ATELIER", img: "deck_workshop",
      archetype: "Blindage", preferredRole: "mechanic", maxSteam: 2, baseHeat: 4,
      synHint: "⇅ +4 Blindage bonus si adjacent à Foreuse ou Sas",
      desc: "+10 Blindage (ce tour) & +5 Coque par Vapeur (+40% si Mécanicien). +4 Blindage si adjacent à Foreuse ou Sas.",
      branchA: { name: "Blindage Réactif", desc: "+16 Blindage/Vapeur ; chaque attaque bloquée donne +12 m de forage !" },
      branchB: { name: "Recyclage Ferraille", desc: "+10 Coque & +10 Ferraille par Vapeur." }
    },
    sonar: {
      id: "sonar", name: "Pont Sonar", short: "SONAR", img: "deck_sonar",
      archetype: "Sonar", preferredRole: "geologist", maxSteam: 2, baseHeat: 2,
      synHint: "Contre Roche Dure & Menaces : 1 Vapeur = -55% sur TOUTES les menaces (+8 Fer)",
      desc: "1 Vapeur réduit TOUTES les menaces de 55% (100% avec 2 Vapeur ou Géologue), annule Roche Dure et donne +8 Ferraille.",
      branchA: { name: "Contre-Phase Totale", desc: "1 seule Vapeur annule 100% de toutes les menaces + +10 m de forage !" },
      branchB: { name: "Sonde de Filon", desc: "Réduit les menaces de 70%/Vap. ET rapporte +16 Ferraille & +3 Carottes." }
    },
    cryo: {
      id: "cryo", name: "Échangeur Cryo", short: "CRYO", img: "deck_cryo",
      archetype: "Thermique", preferredRole: "stoker", maxSteam: 2, baseHeat: -14,
      synHint: "⇅ Placez près d'un pont chaud : convertit la chaleur refroidie en Blindage !",
      desc: "Refroidit ce pont et ses 2 voisins (-16°C/Vapeur). Convertit la chaleur aspirée (>25°C) en Blindage (+4B / 10°C) !",
      branchA: { name: "Siphon Thermique", desc: "Aspire -22°C aux voisins → +6 Blindage & +4 m par 10°C refroidis !" },
      branchB: { name: "Bouclier Givre", desc: "-22°C global et réduit de 55% toutes les menaces thermiques." }
    },
    greenhouse: {
      id: "greenhouse", name: "Serre Thermique", short: "SERRE", img: "deck_greenhouse",
      archetype: "Équipage", preferredRole: "medic", maxSteam: 2, baseHeat: 0,
      synHint: "Placez au-dessus de la Chaudière : idéale entre 20°C et 70°C",
      desc: "Si 20–70°C : +7 Moral, -15% fatigue globale & +4 Coque (+6 Moral & +4 Coque par Vapeur).",
      branchA: { name: "Cultures Vivaces", desc: "Si 20–75°C : +12 Moral, -25% fatigue globale & +10 Coque." },
      branchB: { name: "Biocarburant", desc: "Si 30–75°C : +1 Vapeur au tour suivant (+2 avec Vapeur) & +8 Moral." }
    },
    overcharge: {
      id: "overcharge", name: "Chambre Surcharge", short: "SURCHARGE", img: "deck_overcharge",
      archetype: "Thermique", preferredRole: "stoker", maxSteam: 2, baseHeat: 14,
      synHint: "▼ À ≥ 50°C : amplifie ×1.75 le pont juste EN DESSOUS !",
      desc: "Passif +10°C. Si ≥ 50°C : amplifie ×1.75 le pont juste EN DESSOUS ! Avec Vapeur : +12°C & +10 m.",
      branchA: { name: "Couplage Descendant", desc: "Si ≥ 45°C : amplifie ×2.2 le pont juste en dessous !" },
      branchB: { name: "Arc Double", desc: "Si ≥ 45°C : amplifie ×1.75 les ponts AU-DESSUS et EN DESSOUS." }
    },
    airlock: {
      id: "airlock", name: "Sas de Pression", short: "SAS", img: "deck_airlock",
      archetype: "Hydro", preferredRole: "mechanic", maxSteam: 2, baseHeat: 0,
      synHint: "Bloque l'écoulement d'eau vers le bas et réduit -45% les dégâts d'eau",
      desc: "Passif : empêche l'eau de couler sous ce pont et -45% dégâts d'eau. Vapeur : +12 Blindage & +6 m.",
      branchA: { name: "Chambre Ballast", desc: "L'eau ici ne bloque jamais le pont et donne +12 Blindage par Eau !" },
      branchB: { name: "Éjection d'Urgence", desc: "Avec 1+ Vapeur : vide toute l'eau du rig en +24 m (+8 m/Eau) de poussée !" }
    },
    turbine: {
      id: "turbine", name: "Turbine Cinétique", short: "TURBINE", img: "deck_turbine",
      archetype: "Forage", preferredRole: "driller", maxSteam: 2, baseHeat: 6,
      synHint: "Récompense la vitesse (≥ 35 m) et les ponts chauds (≥ 50°C)",
      desc: "+11 m/Vapeur (+4 m par pont ≥ 50°C). Si forage total ≥ 35 m ce tour : +1 Vapeur au tour suivant !",
      branchA: { name: "Volant d'Inertie", desc: "Si forage ≥ 40 m ce tour : +2 Vapeur au tour suivant !" },
      branchB: { name: "Dynamo Thermique", desc: "+1 Vapeur au tour suivant par pont ≥ 55°C (max +3)." }
    },
    extractor: {
      id: "extractor", name: "Extracteur de Veine", short: "EXTRACTEUR", img: "deck_extractor",
      archetype: "Économie", preferredRole: "geologist", maxSteam: 2, baseHeat: 5,
      synHint: "Génère Ferraille & Carottes pour acheter Reliques et Niv.2 à l'Atelier",
      desc: "+12 Ferraille, +2 Carottes & +7 m forage par Vapeur (+45% si Géologue).",
      branchA: { name: "Concasseur Lourd", desc: "+18 Ferraille & +14 m forage par Vapeur." },
      branchB: { name: "Carottier Profond", desc: "+5 Carottes & +14 Ferraille par Vapeur." }
    },
    infirmary: {
      id: "infirmary", name: "Infirmerie", short: "INFIRMERIE", img: "deck_infirmary",
      archetype: "Équipage", preferredRole: "medic", maxSteam: 2, baseHeat: 2,
      synHint: "Soigne la fatigue de TOUT l'équipage sans quitter son poste",
      desc: "-30% fatigue sur TOUT l'équipage & +7 Moral par Vapeur (+6 Coque si Médecin).",
      branchA: { name: "Stimulants de Quart", desc: "-40% fatigue globale ET tous les spécialistes +30% effet ce tour !" },
      branchB: { name: "Caisson Hyperbare", desc: "+12 Coque, +12 Moral et -30% fatigue globale par Vapeur." }
    },
    relay: {
      id: "relay", name: "Relais de Commande", short: "RELAIS", img: "deck_sonar",
      archetype: "Équipage", preferredRole: "geologist", maxSteam: 2, baseHeat: 2,
      synHint: "⇅ Placez au centre : projette son spécialiste & +15% aux 2 ponts voisins",
      desc: "Projette le spécialiste ici sur les ponts AU-DESSUS et EN DESSOUS (+15% efficacité aux 2 voisins) !",
      branchA: { name: "Interphone Central", desc: "Projette le spécialiste + +30% d'efficacité aux 2 ponts voisins & +6 Moral." },
      branchB: { name: "Séquenceur Vapeur", desc: "Chaque Vapeur ici compte comme +1 Vapeur gratuite AU-DESSUS et EN DESSOUS !" }
    }
  },

  // ========================================================================
  // 36 RULE-BREAKING ENGINEERING RELICS
  // ========================================================================
  RELICS: [
    { id: "riveted_plates",  name: "Plaques Rivetées",      tag: "BLINDAGE",  desc: "+4 Blindage au début de chaque tour." },
    { id: "inverted_rivets", name: "Rivetage Inversé",      tag: "THERMIQUE", desc: "La chaleur DESCEND vers le pont inférieur au lieu de monter !" },
    { id: "diving_bell",     name: "Cloche à Plongeur",     tag: "HYDRO",     desc: "Les ponts inondés restent actifs à 100% et refroidissent de -14°C/tour." },
    { id: "live_steam",      name: "Vapeur Vive",           tag: "THERMIQUE", desc: "Purger un pont chaud (≥45°C) ajoute +40 m de forage immédiat !" },
    { id: "babbage_valve",   name: "Soupape de Babbage",    tag: "BLINDAGE",  desc: "Chaque Vapeur non dépensée en fin de tour devient +10 Blindage." },
    { id: "echo_engine",     name: "Moteur à Écho",         tag: "SONAR",     desc: "Chaque menace réduite/annulée au Sonar ajoute +20 m de forage." },
    { id: "shift_coffee",    name: "Café de Quart",         tag: "ÉQUIPAGE",  desc: "Déplacer un spécialiste lui donne +35% d'efficacité pour ce tour." },
    { id: "tempered_steel",  name: "Acier Trempé",          tag: "BLINDAGE",  desc: "Réduit tous les dégâts de Coque finaux de -4 (minimum 0)." },
    { id: "copper_coils",    name: "Bobines de Cuivre",     tag: "THERMIQUE", desc: "Les ponts ≥ 55°C gagnent +25% d'efficacité globale." },
    { id: "pressure_cap",    name: "Condensateur Pression", tag: "HYDRO",     desc: "Chaque niveau d'eau présent sur la foreuse ajoute +9 m de forage." },
    { id: "mag_compass",     name: "Boussole Magnétique",   tag: "SONAR",     desc: "+25% Ferraille et +2 Carottes sur chaque secteur complété." },
    { id: "bilge_siphon",    name: "Siphon de Cale",        tag: "HYDRO",     desc: "Le pont tout en bas draine automatiquement 1 Eau par tour (+5 Blindage)." },
    { id: "tungsten_bit",    name: "Mèche en Tungstène",    tag: "FORAGE",    desc: "+12 m de forage fixe à chaque tour où la Foreuse tourne." },
    { id: "thermal_guard",   name: "Garde-Fou Thermique",   tag: "THERMIQUE", desc: "Repousse le seuil de surchauffe de +15°C et -50% dégâts de gel." },
    { id: "bronze_flywheel", name: "Volant de Bronze",      tag: "FORAGE",    desc: "Au tour 1 de chaque secteur, commencez avec +2 Vapeur bonus." },
    { id: "motherlode",      name: "Filon Mère",            tag: "FORAGE",    desc: "Les secteurs de Filon Riche et Boss rapportent +35 Ferraille." },
    { id: "twin_nozzle",     name: "Double Tuyère",         tag: "THERMIQUE", desc: "La Chaudière génère +1 Vapeur supplémentaire si un Chauffeur y est." },
    { id: "watertight",      name: "Cloison Étanche",       tag: "HYDRO",     desc: "L'eau ne coule plus vers les ponts inférieurs en fin de tour." },
    { id: "shift_clock",     name: "Horloge de Quart",      tag: "ÉQUIPAGE",  desc: "Tous les spécialistes accumulent -35% de fatigue." },
    { id: "brine_injector",  name: "Injecteur de Saumure",  tag: "HYDRO",     desc: "Empêche le gel (< 0°C) sur tout pont contenant au moins 1 Eau." },
    { id: "miner_lantern",   name: "Lanterne de Mineur",    tag: "ÉQUIPAGE",  desc: "Tant que le Moral ≥ 75%, +1 Vapeur max à chaque tour !" },
    { id: "seismic_dampers", name: "Amortisseurs Sismiques",tag: "BLINDAGE",  desc: "Divise par 2 les dégâts de Coque des Séismes et Boss." },
    { id: "golden_blower",   name: "Soufflerie Dorée",      tag: "THERMIQUE", desc: "La convection verticale de chaleur passe de 40% à 65%." },
    { id: "aux_generator",   name: "Générateur Secours",    tag: "BLINDAGE",  desc: "Si votre Coque est sous 55%, +2 Vapeur bonus à chaque tour." },
    { id: "polar_serum",     name: "Sérum Polaire",         tag: "ÉQUIPAGE",  desc: "Au début de chaque secteur, -30% fatigue sur tout l'équipage." },
    { id: "jackhammer",      name: "Marteau-Piqueur",       tag: "FORAGE",    desc: "La 3e Vapeur mise dans la Foreuse ajoute +22 m bonus !" },
    { id: "deep_listen",     name: "Écoute Profonde",       tag: "SONAR",     desc: "Affaiblit automatiquement toutes les menaces de 20%." },
    { id: "aux_tank",        name: "Réservoir Auxiliaire",  tag: "FORAGE",    desc: "Conserve jusqu'à 2 Vapeurs non dépensées pour le tour suivant." },
    { id: "parallel_bus",    name: "Câblage Parallèle",     tag: "SONAR",     desc: "Les ponts de niveau 2 gagnent +20% d'efficacité supplémentaire." },
    { id: "obsidian_core",   name: "Cœur d'Obsidienne",     tag: "THERMIQUE", desc: "+20 m de forage par tour, mais la foreuse chauffe de +10°C en bas." },
    { id: "steam_manifold",  name: "Collecteur Rapide",     tag: "FORAGE",    desc: "+1 Vapeur au tour suivant si vous dépensez toute votre Vapeur ce tour." },
    { id: "cryo_core",       name: "Noyau Cryogénique",     tag: "BLINDAGE",  desc: "Chaque pont froid (≤ 10°C) génère +6 Blindage par tour." },
    { id: "copper_pipes",    name: "Tuyauterie Cuivre",     tag: "HYDRO",     desc: "Chaque Eau sur un pont refroidit de -8°C et rapporte +3 Ferraille/tour." },
    { id: "drill_overdrive", name: "Pignon de Force",       tag: "FORAGE",    desc: "Quand le secteur dépasse 60% de forage, +18 m de poussée finale par tour." },
    { id: "morale_drum",     name: "Tambour de Quart",      tag: "ÉQUIPAGE",  desc: "+6% Moral après chaque secteur percé et +10% efficacité dès 60% Moral." },
    { id: "echo_capacitor",  name: "Condensateur Écho",     tag: "SONAR",     desc: "Chaque menace réduite/annulée au Sonar répare +4 Coque et +5 Ferraille." }
  ],

  // ========================================================================
  // 5 SPECIALIST CLASSES & 16 COMBINABLE TRAITS
  // ========================================================================
  ROLES: {
    driller:   { id: "driller",   name: "Foreur",     short: "FOR", img: "crew_driller",   bonus: "+8 m forage (+14 m en Foreuse/Turbine)" },
    stoker:    { id: "stoker",    name: "Chauffeur",  short: "CHF", img: "crew_stoker",    bonus: "+12°C (ou -12°C en Cryo) & +25% en Chaudière/Surcharge" },
    mechanic:  { id: "mechanic",  name: "Mécanicien", short: "MÉC", img: "crew_mechanic",  bonus: "+5 Blindage (+5 Coque en Atelier, +1 Eau en Pompes)" },
    geologist: { id: "geologist", name: "Géologue",   short: "GÉO", img: "crew_geologist", bonus: "+45% Sonar (100% avec 1 Vap. !) & +8 Ferraille" },
    medic:     { id: "medic",     name: "Médecin",    short: "MÉD", img: "crew_medic",     bonus: "-15% fatigue sur le pont & +6 Moral (Dortoir/Infirm./Serre)" }
  },

  TRAITS: [
    { id: "pyro",      name: "Pyromane",     desc: "+40% efficacité si le pont est ≥ 50°C." },
    { id: "amphib",    name: "Amphibie",     desc: "Travaille à 100% sous l'eau et draine 1 Eau." },
    { id: "foreman",   name: "Contremaître", desc: "-12% fatigue sur les spécialistes des ponts voisins." },
    { id: "coolhead",  name: "Tête Froide",  desc: "Immunisé au gel (<0°C) et +4 Moral en poste actif." },
    { id: "tireless",  name: "Infatigable",  desc: "Accumule 45% de fatigue en moins." },
    { id: "scrapper",  name: "Ferrailleur",  desc: "+6 Ferraille à chaque tour actif." },
    { id: "breaker",   name: "Brise-Roche",  desc: "+8 m de forage sur n'importe quel pont actif." },
    { id: "thrifty",   name: "Économe",      desc: "Le pont occupé agit comme avec +0.5 Vapeur bonus." },
    { id: "shielded",  name: "Blindé",       desc: "+4 Blindage quand son pont reçoit de la Vapeur." },
    { id: "veteran",   name: "Vétéran",      desc: "+25% efficacité partout." },
    { id: "cryophile", name: "Cryophile",    desc: "+45% efficacité si le pont est ≤ 25°C." },
    { id: "catalyst",  name: "Catalyseur",   desc: "+10°C et +10 m si le pont reçoit ≥ 2 Vapeur." },
    { id: "alchemist", name: "Alchimiste",   desc: "Si le pont est ≥ 45°C : refroidit -15°C et gagne +8 Blindage." },
    { id: "hydrotech", name: "Hydrologue",   desc: "Draine 1 Eau du pont et ajoute +6 m de forage si de l'eau est captée." },
    { id: "mentor",    name: "Mentor",       desc: "+15% d'efficacité aux spécialistes des ponts directement voisins." },
    { id: "salvager",  name: "Récupérateur", desc: "+2 Carottes et +4 Ferraille si son pont reçoit ≥ 2 Vapeur." }
  ],

  CREW_NAMES: [
    "K. Moreau", "E. Lind", "S. Kovacs", "M. Vasseur", "T. Okafor",
    "A. Delacroix", "R. Solberg", "N. Chen", "H. Novak", "L. Mercier",
    "D. Sato", "V. Kowalski", "C. Dumont", "I. Petrov",
    "J. Halvorsen", "O. Benali", "F. Castellano", "B. Lindqvist",
    "Y. Takahashi", "P. Lefèvre", "G. Morales", "Z. Kolar",
    "W. Andersen", "R. Darzi"
  ],

  // ========================================================================
  // 4 GEOLOGICAL STRATA (24 Varied Threats + 4 Multi-Phase Bosses)
  // ========================================================================
  STRATA: [
    {
      id: 1, name: "STRATE I · BANQUISE BASSE", short: "STRATE I", bg: "bg_s1",
      ambientTemp: -18, depthRange: [0, 450], sectorDepth: 115,
      themeColor: "#74c2de",
      threats: [
        { id: "blue_ice",      name: "Glace Bleue",        kind: "hard",  desc: "18 dég. Coque · -35% forage (contre: Sonar/Chaleur)", val: 18, hardRock: true, targets: [4] },
        { id: "frost_snap",    name: "Vague de Gel",       kind: "ice",   desc: "-26°C sur Ponts 1–2 (gel = -50% effet)", val: 26, targets: [0, 1] },
        { id: "ice_seep",      name: "Poche d'Eau",        kind: "water", desc: "+2 Eau Pont 2 (coule ▼) · 14 dég. Coque", val: 14, water: 2, targets: [1] },
        { id: "crevasse",      name: "Crevasse",           kind: "hull",  desc: "22 dég. Coque · -8% Moral", val: 22, morale: -8, targets: [3, 4] },
        { id: "glacial_wind",  name: "Rafale Polaire",     kind: "ice",   desc: "-22°C sur Ponts 1–3 · -6% Moral", val: 22, morale: -6, targets: [0, 1, 2] },
        { id: "brittle_shelf", name: "Banquise Instable",  kind: "water", desc: "+1 Eau Pont 1 · 16 dég. Coque", val: 16, water: 1, targets: [0, 4] }
      ],
      boss: {
        img: "boss_1",
        name: "LE MUR DE GLACE BLEUE",
        depth: 185,
        desc: "Glace comprimée millénaire : alterne Roche Dure (-35% forage), vagues de gel et brèches d'eau.",
        pattern: [
          { id: "b1_1", name: "Compression Glaciaire", kind: "hard",  desc: "26 dég. Coque · -35% forage · -16°C bas", val: 26, hardRock: true, tempDelta: -16, targets: [3, 4] },
          { id: "b1_2", name: "Souffle Polaire",       kind: "ice",   desc: "-30°C sur Ponts 1–3 · +1 Eau Pont 1", val: 30, water: 1, targets: [0, 1, 2] },
          { id: "b1_3", name: "Écrasement",            kind: "hull",  desc: "30 dég. Coque (contre: Atelier / Sonar)", val: 30, targets: [4] }
        ]
      }
    },
    {
      id: 2, name: "STRATE II · PERGÉLISOL FRACTURÉ", short: "STRATE II", bg: "bg_s2",
      ambientTemp: -10, depthRange: [450, 950], sectorDepth: 140,
      themeColor: "#58b0c9",
      threats: [
        { id: "water_jet",       name: "Geyser Glacé",    kind: "water", desc: "+2 Eau Pont 1 (coule ▼) · 18 dég. Coque", val: 18, water: 2, targets: [0] },
        { id: "pressure",        name: "Surpression",     kind: "water", desc: "+2 Eau Pont 3 · 22 dég. Coque", val: 22, water: 2, targets: [2] },
        { id: "shale",           name: "Schiste Dur",     kind: "hard",  desc: "25 dég. Coque · -35% forage", val: 25, hardRock: true, targets: [4] },
        { id: "cold_seep",       name: "Infiltration",    kind: "water", desc: "+2 Eau Pont 2 · -20°C", val: 14, water: 2, tempDelta: -20, targets: [1, 2] },
        { id: "permafrost_lock", name: "Verrou de Gel",   kind: "ice",   desc: "-26°C Ponts 3–5 · +12% fatigue", val: 26, fatigue: 12, targets: [2, 3, 4] },
        { id: "mudslide",        name: "Coulée de Boue",  kind: "water", desc: "+2 Eau Pont 4 · 16 dég. Coque · -6% Moral", val: 16, water: 2, morale: -6, targets: [3] }
      ],
      boss: {
        img: "boss_2",
        name: "LA NAPPE ABYSSALE",
        depth: 225,
        desc: "Aquifère sous pression : inonde vos étages supérieurs et frappe la coque par coups de bélier.",
        pattern: [
          { id: "b2_1", name: "Geyser Supérieur", kind: "water", desc: "+3 Eau Pont 1 · 20 dég. Coque", val: 20, water: 3, targets: [0] },
          { id: "b2_2", name: "Coup de Bélier",   kind: "hull",  desc: "32 dég. Coque · +1 Eau Pont 4", val: 32, water: 1, targets: [3, 4] },
          { id: "b2_3", name: "Pression Totale",  kind: "water", desc: "+2 Eau Pont 2 · 26 dég. Coque", val: 26, water: 2, targets: [1, 2] }
        ]
      }
    },
    {
      id: 3, name: "STRATE III · VEINES HYDROTHERMALES", short: "STRATE III", bg: "bg_s3",
      ambientTemp: +24, depthRange: [950, 1550], sectorDepth: 165,
      themeColor: "#e88a3c",
      threats: [
        { id: "magma_vent",     name: "Fumerolle",       kind: "heat",  desc: "+28°C sur Ponts 4–5 (monte ▲)", val: 28, targets: [3, 4] },
        { id: "steam_blow",     name: "Geyser Brûlant",  kind: "heat",  desc: "+22°C bas · 22 dég. Coque", val: 22, tempDelta: 22, targets: [2, 3, 4] },
        { id: "basalt",         name: "Basalte Noir",    kind: "hard",  desc: "28 dég. Coque · -35% forage", val: 28, hardRock: true, targets: [4] },
        { id: "sulfur",         name: "Poche Soufre",    kind: "heat",  desc: "+20°C global · -10% Moral", val: 20, morale: -10, targets: [0, 1, 2, 3, 4] },
        { id: "boiling_geyser", name: "Geyser Bouillant",kind: "water", desc: "+2 Eau Pont 2 · +18°C · 18 dég. Coque", val: 18, water: 2, tempDelta: 18, targets: [1, 2] },
        { id: "ash_choke",      name: "Nuée Ardente",    kind: "heat",  desc: "+22°C Ponts 1–3 · +14% fatigue", val: 22, fatigue: 14, targets: [0, 1, 2] }
      ],
      boss: {
        img: "boss_3",
        name: "LA CHAMBRE MAGMATIQUE",
        depth: 265,
        desc: "Inversion thermique brutale : la chaleur monte depuis le fond du puits.",
        pattern: [
          { id: "b3_1", name: "Éruption Basse",   kind: "heat", desc: "+34°C Ponts 3–5 · 20 dég. Coque", val: 20, tempDelta: 34, targets: [2, 3, 4] },
          { id: "b3_2", name: "Dalle Basaltique", kind: "hard", desc: "36 dég. Coque · -35% forage", val: 36, hardRock: true, targets: [4] },
          { id: "b3_3", name: "Vague de Braise",  kind: "heat", desc: "+26°C global · 24 dég. Coque", val: 24, tempDelta: 26, targets: [0, 1, 2, 3, 4] }
        ]
      }
    },
    {
      id: 4, name: "STRATE IV · L'ABÎME", short: "STRATE IV", bg: "bg_s4",
      ambientTemp: +12, depthRange: [1550, 2200], sectorDepth: 190,
      themeColor: "#7dd4c8",
      threats: [
        { id: "quake",         name: "Séisme Profond",   kind: "hull",  desc: "32 dég. Coque · +15% fatigue", val: 32, fatigue: 15, targets: [2, 3, 4] },
        { id: "abyss_leak",    name: "Brèche Noire",     kind: "water", desc: "+2 Eau Pont 2 · 26 dég. Coque", val: 26, water: 2, targets: [1, 2] },
        { id: "thermal_inv",   name: "Inversion",        kind: "heat",  desc: "+28°C bas · 18 dég. Coque", val: 18, tempDelta: 28, targets: [3, 4] },
        { id: "obsidian",      name: "Obsidienne",       kind: "hard",  desc: "34 dég. Coque · -35% forage", val: 34, hardRock: true, targets: [4] },
        { id: "cryo_rift",     name: "Faille Abyssale",  kind: "ice",   desc: "-30°C Ponts 1–3 · 20 dég. Coque", val: 20, tempDelta: -30, targets: [0, 1, 2] },
        { id: "abyssal_crush", name: "Pression Extrême", kind: "hull",  desc: "38 dég. Coque · -10% Moral", val: 38, morale: -10, targets: [3, 4] }
      ],
      boss: {
        img: "boss_4",
        name: "LE VERROU DE STRATE ZÉRO",
        depth: 330,
        desc: "La couche ultime sous le continent : combine Roche Dure, voies d'eau, chaleur et séismes.",
        pattern: [
          { id: "b4_1", name: "Faille Abyssale",   kind: "water", desc: "+3 Eau Pont 1 · 28 dég. Coque", val: 28, water: 3, targets: [0, 1] },
          { id: "b4_2", name: "Poussée Tellurique",kind: "heat",  desc: "+32°C Ponts 3–5 · 30 dég. Coque", val: 30, tempDelta: 32, targets: [2, 3, 4] },
          { id: "b4_3", name: "Onde Sismique",     kind: "hard",  desc: "40 dég. Coque · -35% forage · -10% Moral", val: 40, hardRock: true, morale: -10, targets: [0, 1, 2, 3, 4] }
        ]
      }
    }
  ],

  // ========================================================================
  // 12 EXPEDITION CAMP EVENTS (No Repeats Per Run!)
  // ========================================================================
  EVENTS: [
    {
      id: "ev_cache",
      img: "ev_camp",
      title: "CACHE D'EXPÉDITION ENSEVELIE",
      text: "Le sonar révèle le châssis écrasé d'une ancienne foreuse abandonnée dans une alcôve latérale. Ses caissons de pièces détachées sont encore scellés.",
      choices: [
        { label: "Démonter le noyau d'ingénierie", sub: "Gagnez 1 Relique aléatoire (-12 Coque par effort).", effect: { relic: 1, hull: -12 } },
        { label: "Récupérer la ferraille proprement", sub: "+38 Ferraille & +5 Carottes.", effect: { scrap: 38, cores: 5 } },
        { label: "Réchauffer les vivres de secours", sub: "+18% Moral & -35% fatigue globale.", effect: { morale: 18, fatigue: -35 } }
      ]
    },
    {
      id: "ev_survivor",
      img: "ev_camp",
      title: "SIGNAL DE BALISE SOUTERRAINE",
      text: "Dans une poche d'air gelée, un spécialiste isolé d'une précédente équipe d'exploration fait signe derrière une vitre givrée.",
      choices: [
        { label: "Ouvrir le sas et le recruter", sub: "+1 Spécialiste (ou promotion Rang II si 6/6) & +8% Moral.", effect: { recruit: 1, morale: 8 } },
        { label: "Partager nos rations et récupérer ses relevés", sub: "+12 Carottes & +22 Ferraille.", effect: { cores: 12, scrap: 22 } }
      ]
    },
    {
      id: "ev_forge",
      img: "ev_vein",
      title: "VEINE DE CUIVRE NATIF",
      text: "Un filon de cuivre pur affleure le long de la paroi. Idéal pour recâbler un pont ou renforcer la coque.",
      choices: [
        { label: "Promouvoir un spécialiste", sub: "Un spécialiste passe Rang II (+25% permanent).", effect: { promote: 1 } },
        { label: "Souder des renforts de coque", sub: "+15 Coque max et +20 Coque immédiate.", effect: { maxHull: 15, hull: 20 } },
        { label: "Extraire le filon", sub: "+45 Ferraille.", effect: { scrap: 45 } }
      ]
    },
    {
      id: "ev_geyser",
      img: "ev_rest",
      title: "POCHE DE VAPEUR NATURELLE",
      text: "Une cheminée géothermique souffle une vapeur sèche et régulière dans le puits.",
      choices: [
        { label: "Capturer la pression dans les cuves", sub: "+2 Vapeur bonus au prochain secteur & +12% Moral.", effect: { bonusSteam: 2, morale: 12 } },
        { label: "Laisser l'équipage se réchauffer", sub: "-45% fatigue sur tout l'équipage & +14 Coque.", effect: { fatigue: -45, hull: 14 } }
      ]
    },
    {
      id: "ev_relic_altar",
      img: "ev_camp",
      title: "PROTOTYPE OUBLIÉ",
      text: "Un module expérimental non répertorié repose sur un traîneau de forage intact. Sa mécanique peut transformer toute votre foreuse.",
      choices: [
        { label: "Installer le prototype (Relique)", sub: "Choisissez parmi 3 Reliques (coûte 25 Ferraille).", costScrap: 25, effect: { relicDraft: 1 } },
        { label: "Démanteler le traîneau", sub: "+35 Ferraille & +6 Carottes.", effect: { scrap: 35, cores: 6 } }
      ]
    },
    {
      id: "ev_rest",
      img: "ev_rest",
      title: "CAVITÉ STABLE",
      text: "La roche forme une voûte calme et sèche, à l'abri des secousses. L'occasion de souffler ou de perfectionner un pont.",
      choices: [
        { label: "Grand repos & réparation", sub: "+28 Coque, +15% Moral, -45% fatigue globale.", effect: { hull: 28, morale: 15, fatigue: -45 } },
        { label: "Session de formation d'équipage", sub: "Promouvoir 1 spécialiste (+25% permanent) & +8 Carottes.", effect: { promote: 1, cores: 8 } }
      ]
    },
    {
      id: "ev_blackbox",
      img: "ev_camp",
      title: "BOÎTE NOIRE DE L'EXPÉDITION IV",
      text: "Une balise en laiton émet encore en morse depuis une faille murée. Ses bandes perforées contiennent les relevés complets de la strate.",
      choices: [
        { label: "Extraire le noyau de données", sub: "+16 Carottes & +20 Ferraille.", effect: { cores: 16, scrap: 20 } },
        { label: "Récupérer le module expérimental", sub: "+1 Relique aléatoire (-10% Moral face au journal de bord).", effect: { relic: 1, morale: -10 } },
        { label: "Archiver les schémas de forage", sub: "+1 relance gratuite de draft & +14% Moral.", effect: { reroll: 1, morale: 14 } }
      ]
    },
    {
      id: "ev_subglacial_lake",
      img: "ev_rest",
      title: "LAC SOUS-GLACIAIRE LUMINESCENT",
      text: "La foreuse débouche sur une voûte immense où une mer souterraine luit doucement d'une clarté turquoise.",
      choices: [
        { label: "Remplir les condenseurs d'eau pure", sub: "+2 Vapeur au prochain secteur & -12°C sur tous les ponts.", effect: { bonusSteam: 2, coolAll: 12 } },
        { label: "Accorder une veille silencieuse", sub: "+22% Moral & -40% fatigue globale.", effect: { morale: 22, fatigue: -40 } }
      ]
    },
    {
      id: "ev_abandoned_drill",
      img: "ev_workshop",
      title: "FOREUSE FANTÔME ENCASTRÉE",
      text: "Une tête de forage de l'ancienne génération est figée dans la paroi, ses engrenages encore lubrifiés.",
      choices: [
        { label: "Transférer ses pièces de précision", sub: "Spécialise un pont Niv.1 aléatoire en Niv.2 (coûte 20 Ferraille).", costScrap: 20, effect: { randomUpgrade: 1 } },
        { label: "Récupérer ses plaques de tungstène", sub: "+12 Coque max & +16 Coque immédiate.", effect: { maxHull: 12, hull: 16 } },
        { label: "Démonter la tête de carottage", sub: "+10 Carottes & +26 Ferraille.", effect: { cores: 10, scrap: 26 } }
      ]
    },
    {
      id: "ev_thermal_vein",
      img: "ev_vein",
      title: "CHEMINÉE DE QUARTZ DORÉ",
      text: "Une veine minérale incandescente traverse la galerie. L'extraction à chaud promet une récolte massive au prix de la coque.",
      choices: [
        { label: "Forage agressif du filon", sub: "+55 Ferraille & +8 Carottes (-14 Coque).", effect: { scrap: 55, cores: 8, hull: -14 } },
        { label: "Extraction prudente en surface", sub: "+30 Ferraille & +4 Carottes.", effect: { scrap: 30, cores: 4 } },
        { label: "Calibrer les capteurs sur la veine", sub: "+1 relance gratuite de draft & +10% Moral.", effect: { reroll: 1, morale: 10 } }
      ]
    },
    {
      id: "ev_field_clinic",
      img: "ev_rest",
      title: "MODULE MÉDICAL D'URGENCE",
      text: "Un caisson de secours largué par la base polaire attend dans une niche pressurisée, prêt à être raccordé à votre coque.",
      choices: [
        { label: "Raccordement complet (18 Ferraille)", sub: "+35 Coque, -50% fatigue globale & +10% Moral.", costScrap: 18, effect: { hull: 35, fatigue: -50, morale: 10 } },
        { label: "Prélever les trousses de terrain", sub: "+16 Coque & -25% fatigue globale (gratuit).", effect: { hull: 16, fatigue: -25 } }
      ]
    },
    {
      id: "ev_cryo_vault",
      img: "ev_vein",
      title: "CAVEAU GÉOLOGIQUE SCELLÉ",
      text: "Une porte blindée d'avant-poste polaire résiste sous la glace. Derrière, les capteurs détectent plusieurs prototypes intacts.",
      choices: [
        { label: "Forcer le verrou au chalumeau", sub: "Choisissez parmi 3 Reliques (-15 Coque & +12% fatigue).", effect: { relicDraft: 1, hull: -15, fatigue: 12 } },
        { label: "Scanner la chambre sans l'ouvrir", sub: "+14 Carottes & +18 Ferraille.", effect: { cores: 14, scrap: 18 } }
      ]
    }
  ]
};
