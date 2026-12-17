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
    end_defeat: "assets/scenes/end_defeat.jpg",

    // UI Relay Emblems & Console Steel Hardware
    relay_icons: "assets/ui/relay_icons.png",
    console_rail: "assets/ui/console_rail.png",
    relay_plate: "assets/ui/relay_plate.png",
    steel_beam: "assets/ui/steel_beam.png",
    steel_plate_9slice: "assets/ui/steel_plate_9slice.png",
    steel_brushed_tile: "assets/ui/steel_brushed_tile.png"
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
  // 3 ASYMMETRIC DRILL CHASSIS (Deck, Decks & Passive Identity)
  // ========================================================================
  CHASSIS: [
    {
      id: "anvil",
      rigImg: "rig_anvil",
      name: "L'ENCLUME",
      tag: "BLINDAGE & RÉPARATION",
      unlockCost: 0,
      maxHull: 26,
      baseSteam: 3,
      handSize: 4,
      draftChoices: 3,
      startDecks: ["infirmary", "workshop", "boiler", "pump", "drive"],
      startRelic: "riveted_plates",
      startCrew: ["driller", "stoker", "mechanic", "medic"],
      startDeck: [
        "strike_drill", "strike_drill", "strike_drill", "strike_drill",
        "rivet_shield", "rivet_shield", "rivet_shield",
        "stoke_heat", "vent_burst", "steam_rush"
      ],
      desc: "Châssis blindé robuste : +2 🛡 Bouclier passif par tour, commence avec Atelier, Pompes et Plaques Rivetées."
    },
    {
      id: "salamander",
      rigImg: "rig_salamander",
      name: "LA SALAMANDRE",
      tag: "COMBOS THERMIQUES 🔥",
      unlockCost: 22,
      maxHull: 24,
      baseSteam: 3,
      handSize: 4,
      draftChoices: 3,
      startDecks: ["infirmary", "boiler", "overcharge", "cryo", "drive"],
      startRelic: "live_steam",
      startCrew: ["driller", "stoker", "stoker", "mechanic"],
      startDeck: [
        "strike_drill", "strike_drill", "strike_drill",
        "rivet_shield", "rivet_shield",
        "stoke_heat", "stoke_heat", "vent_burst", "vent_burst", "thermal_spike"
      ],
      desc: "Le 1er relais activé quand un pont est 🔥 CHAUD charge +1 relais. Commence avec Surcharge, Cryo et Vapeur Vive."
    },
    {
      id: "astrolabe",
      rigImg: "rig_astrolabe",
      name: "L'ASTROLABE",
      tag: "SONAR & CADENCE",
      unlockCost: 36,
      maxHull: 24,
      baseSteam: 3,
      handSize: 4,
      draftChoices: 4,
      startDecks: ["sonar", "extractor", "boiler", "pump", "drive"],
      startRelic: "echo_engine",
      startCrew: ["driller", "geologist", "mechanic", "medic"],
      startDeck: [
        "strike_drill", "strike_drill", "strike_drill",
        "rivet_shield", "rivet_shield",
        "stoke_heat", "sonar_ping", "steam_rush", "shift_crew", "core_extract"
      ],
      desc: "4 choix par Archive et +1 relais chargé au Tour 1. Commence avec Sonar, Extracteur et Moteur à Écho."
    }
  ],

  // ========================================================================
  // 5 HADES-STYLE PRESSURE PACTS (Unlocked after first victory)
  // ========================================================================
  ASCENSIONS: [
    { lv: 1, name: "P1", desc: "Pression standard : descente idéale pour maîtriser les réactions.", depthMult: 1.0, dmgAdd: 0, pressureTurn: 5, startFreeze: 0, bossDmgAdd: 0, coreBonus: 1.0 },
    { lv: 2, name: "P2", desc: "Froid Polaire : 1 pont démarre ❄️ GELÉ au Tour 1 · +25% Carottes.", depthMult: 1.0, dmgAdd: 0, pressureTurn: 5, startFreeze: 1, bossDmgAdd: 0, coreBonus: 1.25 },
    { lv: 3, name: "P3", desc: "Pression Précoce : le puits serre dès le Tour 4 · +50% Carottes.", depthMult: 1.05, dmgAdd: 0, pressureTurn: 4, startFreeze: 1, bossDmgAdd: 0, coreBonus: 1.50 },
    { lv: 4, name: "P4", desc: "Strates Compactes : couches +20% plus profondes & menaces +1♥ · +80% Carottes.", depthMult: 1.20, dmgAdd: 1, pressureTurn: 4, startFreeze: 1, bossDmgAdd: 0, coreBonus: 1.80 },
    { lv: 5, name: "P5", desc: "Abîme Extrême : tous les pactes + Boss +2♥ · ×2.2 Carottes.", depthMult: 1.25, dmgAdd: 1, pressureTurn: 4, startFreeze: 1, bossDmgAdd: 2, coreBonus: 2.20 }
  ],

  // ========================================================================
  // 8 PERMANENT HADES-STYLE HANGAR MECHANIC UNLOCKS
  // ========================================================================
  META_UPGRADES: [
    { id: "meta_purge",     short: "PURGE",    bpSide: "L", bpRow: 0, ax: 0.36, ay: 0.20, name: "Vanne de Purge",       maxLv: 1, baseCost: 8,  stepCost: 0,  desc: "Débloque le bouton PURGE en combat (1×/tour gratuit sur un pont 🔥 CHAUD → +1 Vapeur & +3 🛡)." },
    { id: "meta_archive",   short: "ARCHIVES", bpSide: "R", bpRow: 0, ax: 0.64, ay: 0.22, name: "Atelier d'Épuration",  maxLv: 1, baseCost: 12, stepCost: 0,  desc: "Débloque 1 Relance gratuite par Archive et permet de démonter 1 relais à l'Atelier." },
    { id: "meta_hold",      short: "RÉSERVE",  bpSide: "L", bpRow: 1, ax: 0.35, ay: 0.40, name: "Loquet de Réserve",    maxLv: 1, baseCost: 16, stepCost: 0,  desc: "Permet de verrouiller 🔒 1 relais sur le pupitre pour le conserver au cycle suivant." },
    { id: "meta_keepsake",  short: "SOUVENIR", bpSide: "R", bpRow: 1, ax: 0.65, ay: 0.42, name: "Coffre de Surface",    maxLv: 1, baseCost: 20, stepCost: 0,  desc: "Permet d'équiper 1 Relique découverte comme Souvenir de départ dans le Hangar." },
    { id: "meta_crew_move", short: "ORDRES",   bpSide: "L", bpRow: 2, ax: 0.36, ay: 0.60, name: "Coordination Double",  maxLv: 1, baseCost: 22, stepCost: 0,  desc: "Passe de 1 à 2 déplacements gratuits de spécialistes par tour." },
    { id: "meta_hull",      short: "RIVETS",   bpSide: "R", bpRow: 2, ax: 0.64, ay: 0.60, name: "Coque Renforcée",      maxLv: 3, baseCost: 12, stepCost: 12, desc: "+4 Coque maximale au départ de chaque descente par niveau." },
    { id: "meta_draw",      short: "AMORCE",   bpSide: "L", bpRow: 3, ax: 0.38, ay: 0.77, name: "Poussée Initiale",     maxLv: 1, baseCost: 24, stepCost: 0,  desc: "Charge +1 relais supplémentaire au Tour 1 de chaque secteur." },
    { id: "meta_cores",     short: "CAROTTES", bpSide: "R", bpRow: 3, ax: 0.56, ay: 0.85, name: "Carottier Calibré",    maxLv: 3, baseCost: 14, stepCost: 14, desc: "+25% Carottes ◆ récoltées à la fin de chaque expédition par niveau." }
  ],

  // ========================================================================
  // 10 PASSIVE-ENGINE DECKS (1 Line Each · Single Lv2 Upgrade · Binary States)
  // ========================================================================
  DECKS: {
    drive: {
      id: "drive", name: "Transmission Foreuse", short: "FOREUSE", img: "deck_drive",
      archetype: "Forage", preferredRole: "driller",
      shortTag: "FORAGE +2m", shortTagLv2: "FORAGE +4m · BRISE 🪨",
      desc: "Ajoute +2 m à chaque coup de forage (×2 si 🔥 CHAUDE).",
      lv2Desc: "+4 m par forage et perce automatiquement la Roche Dure."
    },
    boiler: {
      id: "boiler", name: "Chaudière Vapeur", short: "CHAUDIÈRE", img: "deck_boiler",
      archetype: "Thermique", preferredRole: "stoker",
      shortTag: "▲ CHAUFFE T2", shortTagLv2: "▲ CHAUFFE · 1V T1",
      desc: "En fin de tour, rend 🔥 CHAUD le pont juste au-dessus si possible.",
      lv2Desc: "+1 Vapeur bonus au Tour 1 de chaque secteur et chauffe le pont au-dessus en fin de tour."
    },
    workshop: {
      id: "workshop", name: "Atelier de Coque", short: "ATELIER", img: "deck_workshop",
      archetype: "Blindage", preferredRole: "mechanic",
      shortTag: "+2🛡 / RELAIS", shortTagLv2: "+4🛡 / RELAIS",
      desc: "Chaque relais Bouclier activé gagne +2 🛡 bonus (×2 si 🔥 CHAUD).",
      lv2Desc: "Chaque relais Bouclier activé gagne +4 🛡 bonus."
    },
    pump: {
      id: "pump", name: "Pompes de Cale", short: "POMPES", img: "deck_pump",
      archetype: "Hydro", preferredRole: "mechanic",
      shortTag: "💧→ +4🛡 +5m", shortTagLv2: "💧→ +1V +6🛡 +6m",
      desc: "Assèche en fin de tour ce pont ou un voisin : chaque 💧 drainée donne +4 🛡 et +5 m.",
      lv2Desc: "Draine toute eau voisine et donne en plus +1 Vapeur au tour suivant."
    },
    infirmary: {
      id: "infirmary", name: "Carré & Infirmerie", short: "INFIRMERIE", img: "deck_infirmary",
      archetype: "Équipage", preferredRole: "medic",
      shortTag: "0 DÉG. → +2♥", shortTagLv2: "0 DÉG. → +4♥ +2🛡",
      desc: "Si vous subissez 0 dégât de Coque ce tour, soigne +2 ♥ en fin de tour.",
      lv2Desc: "Si 0 dégât subi : soigne +4 ♥ et confère +2 🛡 au tour suivant."
    },
    sonar: {
      id: "sonar", name: "Pont Sonar", short: "SONAR", img: "deck_sonar",
      archetype: "Sonar", preferredRole: "geologist",
      shortTag: "1er RELAIS: +1▤ -🪨", shortTagLv2: "1er: +1▤ -🪨 -2♥",
      desc: "Votre 1er relais activé chaque tour charge +1 relais et casse la Roche Dure.",
      lv2Desc: "Réduit aussi de -2 ♥ toute attaque entrante tant que le Sonar est actif."
    },
    overcharge: {
      id: "overcharge", name: "Chambre Surcharge", short: "SURCHARGE", img: "deck_overcharge",
      archetype: "Thermique", preferredRole: "stoker",
      shortTag: "SI 🔥 → +1× MULT", shortTagLv2: "SI 🔥 → +2× MULT",
      desc: "Tant que ce pont est 🔥 CHAUD, ajoute +1× au Multiplicateur de forage !",
      lv2Desc: "Tant qu'il est 🔥 CHAUD, ajoute +2× au Multiplicateur de forage !"
    },
    cryo: {
      id: "cryo", name: "Échangeur Cryo", short: "CRYO", img: "deck_cryo",
      archetype: "Thermique", preferredRole: "stoker",
      shortTag: "PURGE → +4🛡 +1×", shortTagLv2: "ANTI-SURCHAUFFE",
      desc: "Chaque Purge ou relais qui éteint un feu ajoute +4 🛡 et +1× Multiplicateur.",
      lv2Desc: "Même effet, ET empêche toute Surchauffe sur le rig (convertie en +6 🛡)."
    },
    turbine: {
      id: "turbine", name: "Turbine Cinétique", short: "TURBINE", img: "deck_turbine",
      archetype: "Forage", preferredRole: "driller",
      shortTag: "≥18m → +1⚡ +1▤", shortTagLv2: "≥12m → +1⚡ +1▤ +1×",
      desc: "Dès que vous forez ≥ 18 m dans le tour (1×/tour) : +1 Vapeur & +1 Relais !",
      lv2Desc: "Seuil abaissé à 12 m et ajoute en plus +1× Multiplicateur."
    },
    extractor: {
      id: "extractor", name: "Extracteur de Veine", short: "EXTRACTEUR", img: "deck_extractor",
      archetype: "Économie", preferredRole: "geologist",
      shortTag: "FORAGE → +2 FER", shortTagLv2: "FORAGE → +4F · +1◆",
      desc: "Chaque relais Forage rapporte +2 Ferraille (×2 si 🔥 CHAUD).",
      lv2Desc: "+4 Ferraille par relais Forage et +1 Carotte ◆ en fin de secteur."
    }
  },

  // ========================================================================
  // 5 SPECIALIST CLASSES (1 Signature Power Each · No Traits or Fatigue)
  // ========================================================================
  ROLES: {
    driller:   { id: "driller",   name: "Foreur",     short: "FOR", img: "crew_driller",   bonus: "Re-déclenche le 1er relais Forage du tour (ou +3 m ailleurs)" },
    stoker:    { id: "stoker",    name: "Chauffeur",  short: "CHF", img: "crew_stoker",    bonus: "Arrivée : chauffe 🔥 (ou vaporise 💧 / dégèle ❄️)" },
    mechanic:  { id: "mechanic",  name: "Mécanicien", short: "MÉC", img: "crew_mechanic",  bonus: "+3 🛡 Parade en fin de tour si son pont est ciblé (+1 🛡 sinon)" },
    geologist: { id: "geologist", name: "Géologue",   short: "GÉO", img: "crew_geologist", bonus: "Casse Roche Dure · +6 Ferraille par secteur" },
    medic:     { id: "medic",     name: "Médecin",    short: "MÉD", img: "crew_medic",     bonus: "Immunise son pont contre 💧 et ❄️ · +2 ♥ en fin de secteur" }
  },

  CREW_NAMES: [
    "K. Moreau", "E. Lind", "S. Kovacs", "M. Vasseur", "T. Okafor",
    "A. Delacroix", "R. Solberg", "N. Chen", "H. Novak", "L. Mercier",
    "D. Sato", "V. Kowalski", "C. Dumont", "I. Petrov",
    "J. Halvorsen", "O. Benali", "F. Castellano", "B. Lindqvist"
  ],

  // ========================================================================
  // 20 PUNCHY COMMAND RELAYS (Immediate Resolution · 1-Tap Plug-In Console)
  // ========================================================================
  CARDS: {
    strike_drill: {
      id: "strike_drill", iconIdx: 0, name: "Coup de Foret", cost: 1, type: "drill", rarity: "starter", minStratum: 1, draftable: false,
      short: "+6 m", desc: "Enfonce le foret de +6 m immédiatement."
    },
    rivet_shield: {
      id: "rivet_shield", iconIdx: 4, name: "Plaques d'Acier", cost: 1, type: "shield", rarity: "starter", minStratum: 1, draftable: false,
      short: "+5 🛡", desc: "Ajoute +5 Bouclier temporaire pour ce tour."
    },
    stoke_heat: {
      id: "stoke_heat", iconIdx: 8, name: "Surchauffe", cost: 1, type: "heat", rarity: "starter", minStratum: 1, draftable: true, targetable: true,
      short: "🔥 · +1 ▤", desc: "Rend le pont ciblé 🔥 CHAUD (×2) — ou déclenche une Vaporisation sur 💧 — et charge 1 relais."
    },
    vent_burst: {
      id: "vent_burst", iconIdx: 9, name: "Purge Explosive", cost: 0, type: "drill", rarity: "starter", minStratum: 1, draftable: true, targetable: true,
      short: "🔥→ +9m +3🛡", desc: "Éteint un pont 🔥 CHAUD (ciblé ou le plus bas) pour gagner +9 m forage et +3 Bouclier."
    },
    steam_rush: {
      id: "steam_rush", iconIdx: 14, name: "Poussée Vapeur", cost: 0, type: "util", rarity: "starter", minStratum: 1, draftable: true, exhaust: true,
      short: "+1⚡ · +1 ▤", desc: "Gagne +1 Vapeur et charge 1 relais. S'épuise pour ce secteur."
    },
    shift_crew: {
      id: "shift_crew", iconIdx: 16, name: "Relève d'Équipage", cost: 0, type: "util", rarity: "starter", minStratum: 1, draftable: true,
      short: "+1 MVT · +1 ▤", desc: "Donne +1 déplacement d'équipage gratuit ce tour et charge 1 relais."
    },
    sonar_ping: {
      id: "sonar_ping", iconIdx: 17, name: "Onde Sonar", cost: 1, type: "util", rarity: "starter", minStratum: 1, draftable: true,
      short: "-🪨 -3♥ +4F", desc: "Casse Roche Dure, réduit l'attaque entrante de -3 ♥ et rapporte +4 Ferraille."
    },
    core_extract: {
      id: "core_extract", iconIdx: 15, name: "Carottage Éclair", cost: 1, type: "drill", rarity: "starter", minStratum: 1, draftable: true,
      short: "+4m · +6 FER", desc: "Fore +4 m et récolte +6 Ferraille immédiatement."
    },
    heavy_bore: {
      id: "heavy_bore", iconIdx: 1, name: "Vrille Lourde", cost: 2, type: "drill", rarity: "common", minStratum: 1, draftable: true,
      short: "+14m (×2🔥)", desc: "Puissante percée de +14 m (+28 m si la Foreuse est 🔥 CHAUDE)."
    },
    double_bore: {
      id: "double_bore", iconIdx: 2, name: "Double Foret", cost: 1, type: "drill", rarity: "common", minStratum: 1, draftable: true,
      short: "2× +4 m", desc: "Déclenche 2 frappes successives de +4 m chacune (synergie Foreuse & Mult)."
    },
    thermal_spike: {
      id: "thermal_spike", iconIdx: 10, name: "Pointe Magma", cost: 1, type: "heat", rarity: "rare", minStratum: 1, draftable: true, targetable: true,
      short: "🔥 +7m/🔥", desc: "Enflamme la Foreuse (ou le pont ciblé) puis fore +7 m par pont 🔥 CHAUD."
    },
    overclock_mult: {
      id: "overclock_mult", iconIdx: 18, name: "Emballement", cost: 1, type: "util", rarity: "rare", minStratum: 1, draftable: true,
      short: "+1× · +1 ▤", desc: "Ajoute +1× au Multiplicateur de forage pour ce tour et charge 1 relais."
    },
    cryo_flash: {
      id: "cryo_flash", iconIdx: 11, name: "Flash Cryo", cost: 1, type: "shield", rarity: "common", minStratum: 1, draftable: true,
      short: "🔥→ +6🛡 +1×", desc: "Éteint tous les ponts 🔥 CHAUDS : chacun donne +6 Bouclier et +1× Mult."
    },
    shield_ram: {
      id: "shield_ram", iconIdx: 6, name: "Bélier Blindé", cost: 1, type: "drill", rarity: "common", minStratum: 1, draftable: true,
      short: "FOR = 🛡", desc: "Fore autant de mètres que votre Bouclier actuel (+4 m minimum)."
    },
    bastion_wall: {
      id: "bastion_wall", iconIdx: 5, name: "Rempart d'Acier", cost: 2, type: "shield", rarity: "common", minStratum: 1, draftable: true,
      short: "+11🛡 · -❄️", desc: "Ajoute +11 Bouclier et dégèle tous les ponts ❄️ GELÉS."
    },
    hydro_flush: {
      id: "hydro_flush", iconIdx: 12, name: "Chasse d'Eau", cost: 1, type: "hydro", rarity: "common", minStratum: 2, draftable: true,
      short: "💧→ +5🛡 +6m", desc: "Retire toute l'eau 💧 du rig : chaque 💧 donne +5 Bouclier et +6 m."
    },
    steam_condense: {
      id: "steam_condense", iconIdx: 13, name: "Vaporisation", cost: 0, type: "hydro", rarity: "rare", minStratum: 2, draftable: true, targetable: true,
      short: "💧🔥→ +2⚡ +1×", desc: "Sur un pont 💧 INONDÉ : Vaporisation massive (+2 Vapeur & +1× Mult). Sinon chauffe 🔥 le pont ciblé."
    },
    chain_valve: {
      id: "chain_valve", iconIdx: 19, name: "Double Détente", cost: 1, type: "util", rarity: "rare", minStratum: 1, draftable: true,
      short: "PROCH. ×2", desc: "Le prochain relais activé ce tour se déclenche deux fois !"
    },
    quick_weld: {
      id: "quick_weld", iconIdx: 7, name: "Soudure Éclair", cost: 1, type: "shield", rarity: "common", minStratum: 1, draftable: true, targetable: true,
      short: "+4🛡 +2♥ · ✕", desc: "Donne +4 Bouclier, répare +2 ♥ Coque et retire ❄️/💧 du pont ciblé."
    },
    abyss_break: {
      id: "abyss_break", iconIdx: 3, name: "Percée Finale", cost: 2, type: "drill", rarity: "rare", minStratum: 2, draftable: true, exhaust: true,
      short: "+20m · -🪨", desc: "Fore +20 m, brise la Roche Dure pour le tour et s'épuise."
    }
  },

  // ========================================================================
  // 14 HIGH-IMPACT BALATRO-STYLE RELICS
  // ========================================================================
  RELICS: [
    { id: "riveted_plates",    name: "Plaques Rivetées",      tag: "BLINDAGE",  minStratum: 1, desc: "+3 Bouclier automatique au début de chaque tour." },
    { id: "double_piston",     name: "Double Piston",         tag: "FORAGE",    minStratum: 1, desc: "Le 1er relais Forage activé chaque tour se déclenche 2 fois !" },
    { id: "live_steam",        name: "Vapeur Vive",           tag: "THERMIQUE", minStratum: 1, desc: "Purger ou éteindre un pont 🔥 CHAUD fore immédiatement +12 m." },
    { id: "reactive_armor",    name: "Blindage Réactif",      tag: "BLINDAGE",  minStratum: 1, desc: "Si votre Bouclier bloque une attaque ennemie, vous forez +8 m gratuits !" },
    { id: "condenser",         name: "Condenseur",            tag: "HYDRO",     minStratum: 2, desc: "Chaque Vaporisation (🔥+💧) donne en plus +1× Multiplicateur pour le tour." },
    { id: "echo_engine",       name: "Moteur à Écho",         tag: "SONAR",     minStratum: 1, desc: "Tous les 3 relais activés dans un même tour : gagnez +1 Vapeur !" },
    { id: "thermal_core",      name: "Cœur Thermique",        tag: "THERMIQUE", minStratum: 1, desc: "Au Tour 1 de chaque secteur, le pont Foreuse démarre 🔥 CHAUD (×2) !" },
    { id: "jackhammer",        name: "Marteau-Piqueur",       tag: "FORAGE",    minStratum: 1, desc: "Le 2e relais Forage activé dans le même tour ajoute +1× Multiplicateur !" },
    { id: "cryo_capacitor",    name: "Parafoudre Cryo",       tag: "THERMIQUE", minStratum: 1, desc: "Une fois par secteur, annule une Surchauffe et la convertit en +8 Bouclier." },
    { id: "copper_siphon",     name: "Siphon Cuivré",         tag: "HYDRO",     minStratum: 2, desc: "Au début de chaque tour, draine 1 pont 💧 en +6 🛡 et +5 Ferraille." },
    { id: "commander_whistle", name: "Sifflet de Quart",      tag: "ÉQUIPAGE",  minStratum: 1, desc: "+1 déplacement gratuit d'équipage par tour." },
    { id: "obsidian_bit",      name: "Trépan d'Obsidienne",   tag: "FORAGE",    minStratum: 1, desc: "+3 m plats sur chaque coup de forage (s'ajoute avant le Multiplicateur !)." },
    { id: "field_kit",         name: "Trousse Polaire",       tag: "ÉQUIPAGE",  minStratum: 1, desc: "Répare +4 ♥ Coque à la fin de chaque secteur complété." },
    { id: "seismic_prism",     name: "Prisme Sismique",       tag: "SONAR",     minStratum: 1, desc: "Percer une Poche ou un Verrou de Boss donne en plus +1× Multiplicateur ce tour !" }
  ],

  // ========================================================================
  // 5 OPENING RUN BLESSINGS (Run Start Variety)
  // ========================================================================
  OPENING_BLESSINGS: [
    { id: "rare_card",     title: "Archive Tactique",   tag: "RELAIS RARE", desc: "Choisissez immédiatement 1 Relais Rare à intégrer dans votre chargeur." },
    { id: "start_relic",   title: "Module Expérimental",tag: "RELIQUE",    desc: "Recevez immédiatement 1 Relique aléatoire supplémentaire." },
    { id: "upgrade_drive", title: "Trépan Renforcé",    tag: "PONT NIV.2", desc: "La Transmission Foreuse démarre Niveau 2 (+4 m & perce Roche Dure) !" },
    { id: "scrap_hull",    title: "Caisse & Renforts",  tag: "MATÉRIEL",   desc: "+35 Ferraille et +4 Coque maximale (+4 ♥ immédiat)." },
    { id: "extra_crew",    title: "Spécialiste Détaché",tag: "ÉQUIPAGE",   desc: "Recrutez dès maintenant +1 Spécialiste supplémentaire dans la foreuse." }
  ],

  // ========================================================================
  // 4 MID-SECTOR POCKETS (50% Depth Mid-Turn Burst!)
  // ========================================================================
  POCKETS: [
    { id: "steam", kind: "steam", name: "Poche de Vapeur",   desc: "+1 Vapeur & +1 Relais sur le pupitre tout de suite !" },
    { id: "scrap", kind: "scrap", name: "Veine d'Or Natif",  desc: "+16 Ferraille immédiate." },
    { id: "heat",  kind: "heat",  name: "Poche Thermique",   desc: "Chauffe 🔥 la Foreuse & +1× Multiplicateur !" },
    { id: "geode", kind: "geode", name: "Géode Cristalline", desc: "+4 ♥ Coque & +6 🛡 Bouclier immédiat." }
  ],

  // ========================================================================
  // 4 STRATA WITH STEP-BY-STEP MECHANIC ROLLOUT & 2-LOCK CYCLE BOSSES
  // ========================================================================
  STRATA: [
    {
      id: 1, name: "STRATE I · BANQUISE BASSE", short: "STRATE I", bg: "bg_s1",
      depthRange: [0, 450], sectorDepth: 42,
      ruleHint: "Initiation : 🔥 CHAUD (×2, monte ▲) et ❄️ GELÉ.",
      threats: [
        { id: "crevasse",      name: "Crevasse",          kind: "hull", dmg: 5, stateApply: null,     hardRock: false, targets: [4],    desc: "5 dég. Coque sur la Foreuse" },
        { id: "frost_snap",    name: "Vague de Gel",      kind: "ice",  dmg: 3, stateApply: "frozen", hardRock: false, targets: [0, 1], desc: "3 dég. · ❄️ Gèle le pont le plus haut" },
        { id: "ice_crush",     name: "Éboulis Glaciaire", kind: "hull", dmg: 6, stateApply: null,     hardRock: false, targets: [3, 4], desc: "6 dég. Coque" },
        { id: "glacial_wind",  name: "Rafale Polaire",    kind: "ice",  dmg: 4, stateApply: "frozen", hardRock: false, targets: [1, 2], desc: "4 dég. · ❄️ Gèle un pont" }
      ],
      boss: {
        img: "boss_1",
        name: "LE MUR DE GLACE BLEUE",
        depth: 92,
        desc: "Barrière glaciaire millénaire : gèle vos ponts et frappe la coque par à-coups.",
        pattern: [
          { id: "b1_1", name: "Souffle Polaire", kind: "ice",  dmg: 5, stateApply: "frozen", hardRock: false, targets: [0, 1], desc: "5 dég. · ❄️ Gèle Pont 1" },
          { id: "b1_2", name: "Écrasement",      kind: "hull", dmg: 8, stateApply: null,     hardRock: false, targets: [4],    desc: "8 dég. Coque" },
          { id: "b1_3", name: "Mur de Givre",    kind: "ice",  dmg: 6, stateApply: "frozen", hardRock: false, targets: [2, 3], desc: "6 dég. · ❄️ Gèle un pont" }
        ]
      }
    },
    {
      id: 2, name: "STRATE II · PERGÉLISOL FRACTURÉ", short: "STRATE II", bg: "bg_s2",
      depthRange: [450, 950], sectorDepth: 72,
      ruleHint: "Nouveautés : poches d'💧 EAU (descend ▼ · 🔥+💧 = +1⚡) & 🪨 ROCHE DURE.",
      threats: [
        { id: "shale",      name: "Schiste Dur",    kind: "hard",  dmg: 6, stateApply: null,      hardRock: true,  targets: [4],    desc: "6 dég. · 🪨 Roche Dure (forage ÷2)" },
        { id: "water_jet",  name: "Geyser Glacé",   kind: "water", dmg: 5, stateApply: "flooded", hardRock: false, targets: [0, 1], desc: "5 dég. · 💧 Inonde en haut" },
        { id: "pressure",   name: "Surpression",    kind: "hull",  dmg: 8, stateApply: null,      hardRock: false, targets: [3, 4], desc: "8 dég. Coque" },
        { id: "cold_seep",  name: "Brèche Humide",  kind: "water", dmg: 4, stateApply: "flooded", hardRock: false, targets: [1, 2], desc: "4 dég. · 💧 Inonde un pont" }
      ],
      boss: {
        img: "boss_2",
        name: "LA NAPPE ABYSSALE",
        depth: 148,
        desc: "Aquifère sous pression : inonde vos ponts supérieurs et durcit la roche.",
        pattern: [
          { id: "b2_1", name: "Geyser Supérieur", kind: "water", dmg: 7,  stateApply: "flooded", hardRock: false, targets: [0, 1], desc: "7 dég. · 💧 Inonde Pont 1" },
          { id: "b2_2", name: "Dalle de Schiste", kind: "hard",  dmg: 8,  stateApply: null,      hardRock: true,  targets: [4],    desc: "8 dég. · 🪨 Roche Dure" },
          { id: "b2_3", name: "Coup de Bélier",   kind: "hull",  dmg: 10, stateApply: null,      hardRock: false, targets: [3, 4], desc: "10 dég. Coque" }
        ]
      }
    },
    {
      id: 3, name: "STRATE III · VEINES HYDROTHERMALES", short: "STRATE III", bg: "bg_s3",
      depthRange: [950, 1550], sectorDepth: 112,
      ruleHint: "Nouveauté : poussées 🔥 MAGMA depuis le bas (attention aux Surchauffes !).",
      threats: [
        { id: "magma_vent",     name: "Fumerolle",        kind: "heat",  dmg: 7,  stateApply: "hot",     hardRock: false, targets: [3, 4], desc: "7 dég. · 🔥 Chauffe la Foreuse" },
        { id: "basalt",         name: "Basalte Noir",     kind: "hard",  dmg: 9,  stateApply: null,      hardRock: true,  targets: [4],    desc: "9 dég. · 🪨 Roche Dure" },
        { id: "boiling_geyser", name: "Geyser Bouillant", kind: "water", dmg: 7,  stateApply: "flooded", hardRock: false, targets: [1, 2], desc: "7 dég. · 💧 Inonde en haut" },
        { id: "quake_s3",       name: "Faille Profonde",  kind: "hull",  dmg: 10, stateApply: null,      hardRock: false, targets: [2, 3], desc: "10 dég. Coque" }
      ],
      boss: {
        img: "boss_3",
        name: "LA CHAMBRE MAGMATIQUE",
        depth: 215,
        desc: "Dôme volcanique : surchauffe votre foreuse par dessous et durcit le basalte.",
        pattern: [
          { id: "b3_1", name: "Éruption Basse",   kind: "heat", dmg: 9,  stateApply: "hot",  hardRock: false, targets: [3, 4], desc: "9 dég. · 🔥 Chauffe bas" },
          { id: "b3_2", name: "Dalle Basaltique", kind: "hard", dmg: 10, stateApply: null,   hardRock: true,  targets: [4],    desc: "10 dég. · 🪨 Roche Dure" },
          { id: "b3_3", name: "Vague de Braise",  kind: "heat", dmg: 11, stateApply: "hot",  hardRock: false, targets: [2, 3], desc: "11 dég. · 🔥 Chauffe un pont" }
        ]
      }
    },
    {
      id: 4, name: "STRATE IV · L'ABÎME", short: "STRATE IV", bg: "bg_s4",
      depthRange: [1550, 2200], sectorDepth: 160,
      ruleHint: "Examen final : toutes les mécaniques au maximum.",
      threats: [
        { id: "obsidian",      name: "Obsidienne",       kind: "hard",  dmg: 11, stateApply: null,      hardRock: true,  targets: [4],    desc: "11 dég. · 🪨 Roche Dure" },
        { id: "abyss_leak",    name: "Brèche Noire",     kind: "water", dmg: 9,  stateApply: "flooded", hardRock: false, targets: [0, 1], desc: "9 dég. · 💧 Inonde en haut" },
        { id: "thermal_inv",   name: "Inversion",        kind: "heat",  dmg: 10, stateApply: "hot",     hardRock: false, targets: [3, 4], desc: "10 dég. · 🔥 Chauffe le bas" },
        { id: "abyssal_crush", name: "Pression Extrême", kind: "hull",  dmg: 13, stateApply: null,      hardRock: false, targets: [2, 3], desc: "13 dég. Coque" }
      ],
      boss: {
        img: "boss_4",
        name: "LE VERROU DE STRATE ZÉRO",
        depth: 300,
        desc: "Cœur cristallin ultime : combine brèches d'eau, poussées magma et ondes sismiques.",
        pattern: [
          { id: "b4_1", name: "Faille Abyssale",    kind: "water", dmg: 11, stateApply: "flooded", hardRock: false, targets: [0, 1], desc: "11 dég. · 💧 Inonde Pont 1" },
          { id: "b4_2", name: "Poussée Tellurique", kind: "heat",  dmg: 12, stateApply: "hot",     hardRock: false, targets: [3, 4], desc: "12 dég. · 🔥 Chauffe bas" },
          { id: "b4_3", name: "Onde Sismique",      kind: "hard",  dmg: 14, stateApply: null,      hardRock: true,  targets: [4],    desc: "14 dég. · 🪨 Roche Dure" }
        ]
      }
    }
  ],

  // ========================================================================
  // 8 EXPEDITION CAMP EVENTS (Risk / Reward Deckbuilder Choices)
  // ========================================================================
  EVENTS: [
    {
      id: "ev_cache",
      img: "ev_camp",
      title: "CACHE D'EXPÉDITION ENSEVELIE",
      text: "Le sonar repère le châssis broyé d'une ancienne foreuse dans une alcôve glacée. Ses caissons de pièces sont intacts.",
      choices: [
        { label: "Démonter le noyau d'ingénierie", sub: "+1 Relique aléatoire (-4 ♥ Coque par effort).", effect: { relic: 1, hull: -4 } },
        { label: "Récupérer les pièces de pont", sub: "+28 Ferraille & +4 Carottes.", effect: { scrap: 28, cores: 4 } },
        { label: "Réparer le blindage au chalumeau", sub: "+6 ♥ Coque immédiate.", effect: { hull: 6 } }
      ]
    },
    {
      id: "ev_survivor",
      img: "ev_camp",
      title: "SIGNAL DE BALISE SOUTERRAINE",
      text: "Dans une poche d'air pressurisée, un spécialiste égaré fait signe derrière le hublot givré.",
      choices: [
        { label: "Recruter le spécialiste", sub: "+1 Spécialiste à bord (max 5) ou +22 Ferraille.", effect: { recruit: 1 } },
        { label: "Récupérer ses schémas de commande", sub: "+1 Relais Rare au choix.", effect: { rareCard: 1 } }
      ]
    },
    {
      id: "ev_forge",
      img: "ev_vein",
      title: "VEINE DE CUIVRE NATIF",
      text: "Un filon de cuivre affleure le long du puits : de quoi renforcer la coque ou perfectionner vos machines.",
      choices: [
        { label: "Renforcer la coque", sub: "+4 Coque maximale & +6 ♥ Coque immédiate.", effect: { maxHull: 4, hull: 6 } },
        { label: "Rebobiner un pont au Niveau 2", sub: "Améliore un pont aléatoire au Niv.2 (-16 Ferraille).", costScrap: 16, effect: { randomUpgrade: 1 } },
        { label: "Extraire le filon brut", sub: "+32 Ferraille.", effect: { scrap: 32 } }
      ]
    },
    {
      id: "ev_blackbox",
      img: "ev_camp",
      title: "BOÎTE NOIRE DE L'EXPÉDITION IV",
      text: "Une balise en laiton émet encore ses relevés mécaniques depuis un cul-de-sac scellé.",
      choices: [
        { label: "Analyser les archives tactiques", sub: "Choisissez 1 Relais Rare pour votre chargeur.", effect: { rareCard: 1 } },
        { label: "Épurer le chargeur de commandes", sub: "Démontez 1 relais du chargeur (+8 Ferraille).", effect: { removeCard: 1, scrap: 8 } },
        { label: "Extraire le boîtier d'or", sub: "+10 Carottes ◆.", effect: { cores: 10 } }
      ]
    },
    {
      id: "ev_subglacial_lake",
      img: "ev_rest",
      title: "LAC SOUS-GLACIAIRE LUMINESCENT",
      text: "Une nappe calme reflète vos projecteurs dans une cavité silencieuse. L'air y est tiède et respirable.",
      choices: [
        { label: "Purger et recharger les cuves", sub: "+8 ♥ Coque & retire tous les états ❄️/💧 du rig.", effect: { hull: 8 } },
        { label: "Collecter les cristaux du rivage", sub: "+24 Ferraille & +6 Carottes ◆.", effect: { scrap: 24, cores: 6 } }
      ]
    },
    {
      id: "ev_abandoned_drill",
      img: "ev_workshop",
      title: "FOREUSE FANTÔME ENCASTRÉE",
      text: "Une vieille tête de forage est figée dans la roche, ses vérins encore sous pression.",
      choices: [
        { label: "Récupérer un prototype intact", sub: "Choisissez parmi 3 Reliques (coûte 20 Ferraille).", costScrap: 20, effect: { relicDraft: 1 } },
        { label: "Récupérer les plaques en tungstène", sub: "+5 Coque max & +5 ♥ Coque.", effect: { maxHull: 5, hull: 5 } },
        { label: "Démonter le carottier", sub: "+8 Carottes & +20 Ferraille.", effect: { cores: 8, scrap: 20 } }
      ]
    },
    {
      id: "ev_thermal_vein",
      img: "ev_vein",
      title: "CHEMINÉE DE QUARTZ DORÉ",
      text: "Une veine brûlante traverse la paroi : la récolte promet d'être exceptionnelle au prix de quelques avaries.",
      choices: [
        { label: "Forage agressif du filon", sub: "+45 Ferraille & +6 Carottes (-5 ♥ Coque).", effect: { scrap: 45, cores: 6, hull: -5 } },
        { label: "Prélèvement prudent", sub: "+24 Ferraille.", effect: { scrap: 24 } }
      ]
    },
    {
      id: "ev_cryo_vault",
      img: "ev_vein",
      title: "CAVEAU GÉOLOGIQUE SCELLÉ",
      text: "Une porte blindée d'avant-poste résiste sous la glace. Les capteurs détectent des prototypes derrière.",
      choices: [
        { label: "Forcer le verrou au chalumeau", sub: "Choisissez parmi 3 Reliques (-5 ♥ Coque).", effect: { relicDraft: 1, hull: -5 } },
        { label: "Rechercher un relais rare intact", sub: "Choisissez parmi 3 Relais Rares.", effect: { rareCard: 1 } }
      ]
    }
  ]
};

