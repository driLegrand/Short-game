/* ==========================================================================
   STRATE ZÉRO — Roguelite Content Database
   3 Chassis · 14 Decks (28 A/B Branches) · 30 Relics · 5 Classes · 12 Traits
   4 Geological Strata · 4 Stratum Bosses · 10 Expedition Events · 8 Meta Upgrades
   ========================================================================== */
window.SZ = window.SZ || {};

SZ.Data = {
  // ========================================================================
  // 3 ASYMMETRIC DRILL CHASSIS
  // ========================================================================
  CHASSIS: [
    {
      id: "anvil",
      name: "L'ENCLUME",
      tag: "BLINDAGE & RÉPARATION",
      unlockCost: 0,
      maxHull: 115,
      baseSteam: 4,
      overheatLimit: 90,
      draftChoices: 3,
      startDecks: ["quarters", "workshop", "boiler", "pump", "drive"],
      startRelic: "riveted_plates",
      startCrew: ["driller", "stoker", "mechanic", "medic"],
      desc: "Châssis lourd conçu pour encaisser la roche. +6 Blindage passif au début de chaque tour."
    },
    {
      id: "salamander",
      name: "LA SALAMANDRE",
      tag: "SURCHARGE THERMIQUE",
      unlockCost: 30,
      maxHull: 95,
      baseSteam: 5,
      overheatLimit: 105,
      draftChoices: 3,
      startDecks: ["quarters", "boiler", "overcharge", "cryo", "drive"],
      startRelic: "live_steam",
      startCrew: ["driller", "stoker", "stoker", "mechanic"],
      desc: "Seuil de surchauffe repoussé à 105°C, +1 Vapeur/tour, commence avec la Chambre de Surcharge."
    },
    {
      id: "astrolabe",
      name: "L'ASTROLABE",
      tag: "SONAR & PRÉCISION",
      unlockCost: 50,
      maxHull: 100,
      baseSteam: 4,
      overheatLimit: 90,
      draftChoices: 4,
      startDecks: ["sonar", "quarters", "boiler", "pump", "drive"],
      startRelic: "echo_engine",
      startCrew: ["driller", "geologist", "mechanic", "medic"],
      desc: "4 choix dans chaque draft au lieu de 3. Commence avec le Pont Sonar et Moteur à Écho."
    }
  ],

  // ========================================================================
  // 5 PRESSURE / ASCENSION LEVELS
  // ========================================================================
  ASCENSIONS: [
    { lv: 1, name: "P1", desc: "Pression standard (Recommandé pour la 1re descente).", threatMult: 1.0, depthMult: 1.0, coreBonus: 1.0 },
    { lv: 2, name: "P2", desc: "Menaces +15%, +25% Carottes remontées.", threatMult: 1.15, depthMult: 1.05, coreBonus: 1.25 },
    { lv: 3, name: "P3", desc: "Menaces +30%, roche plus épaisse (+12% prof.), +50% Carottes.", threatMult: 1.30, depthMult: 1.12, coreBonus: 1.50 },
    { lv: 4, name: "P4", desc: "Menaces +45%, fatigue +20%, +80% Carottes.", threatMult: 1.45, depthMult: 1.18, coreBonus: 1.80 },
    { lv: 5, name: "P5", desc: "Abîme Extrême : menaces +65%, boss renforcés, ×2.2 Carottes.", threatMult: 1.65, depthMult: 1.25, coreBonus: 2.20 }
  ],

  // ========================================================================
  // 8 PERMANENT SURFACE BASE META-UPGRADES
  // ========================================================================
  META_UPGRADES: [
    { id: "meta_hull", name: "Rivets d'Acier", maxLv: 4, baseCost: 12, stepCost: 10, desc: "+10 Coque max au départ par niveau." },
    { id: "meta_scrap", name: "Caisse à Outils", maxLv: 4, baseCost: 10, stepCost: 9, desc: "+15 Ferraille de départ par niveau." },
    { id: "meta_steam", name: "Vanne Principale", maxLv: 2, baseCost: 28, stepCost: 34, desc: "+1 Vapeur max au départ par niveau." },
    { id: "meta_reroll", name: "Archives de Plans", maxLv: 3, baseCost: 14, stepCost: 12, desc: "+1 relance gratuite de draft par descente." },
    { id: "meta_morale", name: "Rations Chaudes", maxLv: 3, baseCost: 12, stepCost: 11, desc: "+8% Moral initial et fatigue -10%." },
    { id: "meta_relic", name: "Relique de Surface", maxLv: 1, baseCost: 32, stepCost: 0, desc: "Démarre chaque descente avec +1 relique aléatoire bonus." },
    { id: "meta_cores", name: "Carottier Calibré", maxLv: 3, baseCost: 16, stepCost: 14, desc: "+20% Carottes récoltées par niveau." },
    { id: "meta_heal", name: "Chantier de Strate", maxLv: 3, baseCost: 14, stepCost: 12, desc: "+12 Coque réparée entre chaque strate." }
  ],

  // ========================================================================
  // 14 DISTINCT DECKS WITH 2 EXCLUSIVE UPGRADE BRANCHES EACH (A & B)
  // ========================================================================
  DECKS: {
    drive: {
      id: "drive", name: "Transmission Foreuse", short: "FOREUSE", img: "deck_drive",
      archetype: "Forage", preferredRole: "driller", maxSteam: 3, baseHeat: 8,
      desc: "+14 m forage par Vapeur (+6 m si Foreur). Chauffe de +8°C par Vapeur.",
      branchA: { name: "Foreuse Diamant", desc: "+18 m/Vapeur et ignore les pénalités de roche dure." },
      branchB: { name: "Foreuse Thermique", desc: "+16 m/Vapeur et +14 m bonus si ce pont est ≥ 50°C." }
    },
    boiler: {
      id: "boiler", name: "Chaudière Vapeur", short: "CHAUDIÈRE", img: "deck_boiler",
      archetype: "Thermique", preferredRole: "stoker", maxSteam: 2, baseHeat: 14,
      desc: "Passif : +1 Vapeur/tour & +10°C. Avec Vapeur : +16°C/pip + +1 Vapeur au tour suivant.",
      branchA: { name: "Foyer Double", desc: "Passif +2 Vapeur/tour et +16°C (puissant moteur thermique)." },
      branchB: { name: "Collecteur Montant", desc: "Chauffe directement les 2 ponts au-dessus (+14°C) et +1 Vapeur." }
    },
    pump: {
      id: "pump", name: "Pompes de Cale", short: "POMPES", img: "deck_pump",
      archetype: "Hydro", preferredRole: "mechanic", maxSteam: 2, baseHeat: 0,
      desc: "Draine 2 niveaux d'eau par Vapeur sur ce pont et les ponts voisins (+1 si Mécanicien).",
      branchA: { name: "Condenseur Hydro", desc: "Chaque niveau d'eau drainé donne +1 Vapeur au tour suivant !" },
      branchB: { name: "Pompe Haute Pression", desc: "Draine toute la foreuse et donne +8 Blindage par eau drainée." }
    },
    quarters: {
      id: "quarters", name: "Dortoir d'Équipage", short: "DORTOIR", img: "deck_quarters",
      archetype: "Équipage", preferredRole: "medic", maxSteam: 2, baseHeat: 2,
      desc: "Spécialiste ici : récupère -35% fatigue et +5 Moral (+15% & +4 Moral par Vapeur).",
      branchA: { name: "Carré Chauffé", desc: "Récupération -50% fatigue & +9 Moral si pont entre 15°C et 65°C." },
      branchB: { name: "Quart de Relève", desc: "Un spécialiste reposé ici gagne +45% efficacité au tour suivant." }
    },
    workshop: {
      id: "workshop", name: "Atelier de Coque", short: "ATELIER", img: "deck_workshop",
      archetype: "Blindage", preferredRole: "mechanic", maxSteam: 2, baseHeat: 4,
      desc: "+9 Blindage & +4 Coque par Vapeur (+50% si Mécanicien).",
      branchA: { name: "Blindage Réactif", desc: "+15 Blindage/Vapeur ; chaque choc bloqué ajoute +10 m de forage !" },
      branchB: { name: "Recyclage Ferraille", desc: "+9 Coque & +8 Ferraille par Vapeur." }
    },
    sonar: {
      id: "sonar", name: "Pont Sonar", short: "SONAR", img: "deck_sonar",
      archetype: "Sonar", preferredRole: "geologist", maxSteam: 2, baseHeat: 2,
      desc: "Avec 1+ Vapeur : réduit la 1re menace active de 50% (100% avec 2 Vapeur ou Géologue).",
      branchA: { name: "Contre-Phase Totale", desc: "1 Vapeur suffit à annuler 100% d'une menace (2 Vapeur = 2 menaces)." },
      branchB: { name: "Sonde de Filon", desc: "Réduit 1 menace de 60% ET rapporte +12 Ferraille & +2 Carottes." }
    },
    cryo: {
      id: "cryo", name: "Échangeur Cryo", short: "CRYO", img: "deck_cryo",
      archetype: "Thermique", preferredRole: "stoker", maxSteam: 2, baseHeat: -16,
      desc: "Refroidit ce pont et ses voisins de -14°C par Vapeur et ajoute +6 Blindage.",
      branchA: { name: "Siphon Thermique", desc: "Aspire -20°C aux ponts adjacents → +14 Blindage & +8 m forage." },
      branchB: { name: "Bouclier Givre", desc: "-22°C global et divise par deux toutes les menaces thermiques." }
    },
    greenhouse: {
      id: "greenhouse", name: "Serre Thermique", short: "SERRE", img: "deck_greenhouse",
      archetype: "Équipage", preferredRole: "medic", maxSteam: 2, baseHeat: 0,
      desc: "Si 20–70°C : +6 Moral/tour & -10% fatigue globale (+5 Moral par Vapeur).",
      branchA: { name: "Cultures Vivaces", desc: "+10 Moral, -18% fatigue globale & +6 Coque si entre 20–75°C." },
      branchB: { name: "Biocarburant", desc: "Si 30–75°C : +1 Vapeur au tour suivant et +8 Moral." }
    },
    overcharge: {
      id: "overcharge", name: "Chambre Surcharge", short: "SURCHARGE", img: "deck_overcharge",
      archetype: "Thermique", preferredRole: "stoker", maxSteam: 2, baseHeat: 16,
      desc: "Si ≥ 55°C : amplifie +65% le pont juste en dessous (+10 m forage/Vapeur).",
      branchA: { name: "Couplage Descendant", desc: "Si ≥ 50°C : DOUBLE (×2) le pont juste en dessous !" },
      branchB: { name: "Arc Ascendant", desc: "Si ≥ 50°C : amplifie +75% les ponts au-dessus ET en dessous." }
    },
    airlock: {
      id: "airlock", name: "Sas de Pression", short: "SAS", img: "deck_airlock",
      archetype: "Hydro", preferredRole: "mechanic", maxSteam: 2, baseHeat: 0,
      desc: "Passif : absorbe -40% des dégâts de pression/eau. Vapeur : +11 Blindage.",
      branchA: { name: "Chambre Ballast", desc: "L'eau dans ce pont ne bloque plus et donne +12 Blindage par niveau !" },
      branchB: { name: "Éjection d'Urgence", desc: "Avec 1+ Vapeur : vide l'eau de la foreuse en +22 m de poussée !" }
    },
    turbine: {
      id: "turbine", name: "Turbine Cinétique", short: "TURBINE", img: "deck_turbine",
      archetype: "Forage", preferredRole: "driller", maxSteam: 2, baseHeat: 6,
      desc: "Si forage ≥ 35 m ce tour : +1 Vapeur au tour suivant (+10 m/Vapeur).",
      branchA: { name: "Volant d'Inertie", desc: "Si forage ≥ 40 m ce tour : +2 Vapeur au tour suivant !" },
      branchB: { name: "Dynamo Thermique", desc: "+1 Vapeur au tour suivant par pont ≥ 60°C (max +3)." }
    },
    extractor: {
      id: "extractor", name: "Extracteur de Veine", short: "EXTRACTEUR", img: "deck_extractor",
      archetype: "Blindage", preferredRole: "geologist", maxSteam: 2, baseHeat: 5,
      desc: "+10 Ferraille & +6 m forage par Vapeur (+50% si Géologue).",
      branchA: { name: "Concasseur Lourd", desc: "+16 Ferraille & +12 m forage par Vapeur." },
      branchB: { name: "Carottier Profond", desc: "+4 Carottes & +10 Ferraille par Vapeur." }
    },
    infirmary: {
      id: "infirmary", name: "Infirmerie", short: "INFIRMERIE", img: "deck_infirmary",
      archetype: "Équipage", preferredRole: "medic", maxSteam: 2, baseHeat: 2,
      desc: "Réduit -25% fatigue de TOUS les spécialistes par Vapeur (+8 Moral si Médecin).",
      branchA: { name: "Stimulants de Quart", desc: "-35% fatigue globale et TOUS les spécialistes +25% effet ce tour !" },
      branchB: { name: "Caisson Hyperbare", desc: "+10 Coque, +10 Moral et protège l'équipage des blessures." }
    },
    relay: {
      id: "relay", name: "Relais de Commande", short: "RELAIS", img: "deck_sonar",
      archetype: "Équipage", preferredRole: "geologist", maxSteam: 2, baseHeat: 2,
      desc: "Le spécialiste ici projette son bonus au pont au-dessus ET au pont en dessous !",
      branchA: { name: "Interphone Central", desc: "Projette le bonus spécialiste à +100% sur les 2 ponts adjacents + +6 Moral." },
      branchB: { name: "Séquenceur Vapeur", desc: "Chaque Vapeur ici compte comme +1 Vapeur gratuite au-dessus et en dessous !" }
    }
  },

  // ========================================================================
  // 30 RULE-BREAKING ENGINEERING RELICS
  // ========================================================================
  RELICS: [
    { id: "riveted_plates", name: "Plaques Rivetées", tag: "BLINDAGE", desc: "+6 Blindage au début de chaque tour." },
    { id: "inverted_rivets", name: "Rivetage Inversé", tag: "THERMIQUE", desc: "La chaleur DESCEND vers le pont inférieur au lieu de monter !" },
    { id: "diving_bell", name: "Cloche à Plongeur", tag: "HYDRO", desc: "Les ponts inondés restent actifs à 100% et refroidissent de -14°C/tour." },
    { id: "live_steam", name: "Vapeur Vive", tag: "THERMIQUE", desc: "Purger un pont chaud redirige la vapeur : +42 m de forage immédiat !" },
    { id: "babbage_valve", name: "Soupape de Babbage", tag: "BLINDAGE", desc: "Chaque Vapeur non dépensée en fin de tour devient +10 Blindage." },
    { id: "echo_engine", name: "Moteur à Écho", tag: "SONAR", desc: "Chaque menace réduite/annulée au Sonar ajoute +22 m de forage." },
    { id: "shift_coffee", name: "Café de Quart", tag: "ÉQUIPAGE", desc: "Déplacer un spécialiste lui donne +35% d'efficacité pour ce tour." },
    { id: "tempered_steel", name: "Acier Trempé", tag: "BLINDAGE", desc: "Réduit tous les dégâts de Coque de -4 (minimum 0)." },
    { id: "copper_coils", name: "Bobines de Cuivre", tag: "THERMIQUE", desc: "Les ponts ≥ 55°C gagnent +25% d'efficacité globale." },
    { id: "pressure_cap", name: "Condensateur Pression", tag: "HYDRO", desc: "Chaque niveau d'eau présent sur la foreuse ajoute +8 m de forage." },
    { id: "mag_compass", name: "Boussole Magnétique", tag: "SONAR", desc: "+25% Ferraille et +2 Carottes sur chaque secteur complété." },
    { id: "bilge_siphon", name: "Siphon de Cale", tag: "HYDRO", desc: "Le pont tout en bas draine automatiquement 1 niveau d'eau par tour." },
    { id: "tungsten_bit", name: "Mèche en Tungstène", tag: "FORAGE", desc: "+12 m de forage fixe à chaque tour où la Foreuse tourne." },
    { id: "thermal_guard", name: "Garde-Fou Thermique", tag: "THERMIQUE", desc: "Repousse le seuil de surchauffe de +15°C et -50% dégâts de gel." },
    { id: "bronze_flywheel", name: "Volant de Bronze", tag: "FORAGE", desc: "Au tour 1 de chaque secteur, commencez avec +2 Vapeur bonus." },
    { id: "motherlode", name: "Filon Mère", tag: "FORAGE", desc: "Les secteurs de Veine Riche et Boss rapportent +35 Ferraille." },
    { id: "twin_nozzle", name: "Double Tuyère", tag: "THERMIQUE", desc: "La Chaudière génère +1 Vapeur supplémentaire si un Chauffeur y est." },
    { id: "watertight", name: "Cloison Étanche", tag: "HYDRO", desc: "L'eau ne coule plus vers les ponts inférieurs en fin de tour." },
    { id: "shift_clock", name: "Horloge de Quart", tag: "ÉQUIPAGE", desc: "Tous les spécialistes accumulent -30% de fatigue." },
    { id: "brine_injector", name: "Injecteur de Saumure", tag: "HYDRO", desc: "Empêche le gel (< 0°C) sur tout pont contenant au moins 1 niveau d'eau." },
    { id: "miner_lantern", name: "Lanterne de Mineur", tag: "ÉQUIPAGE", desc: "Tant que le Moral ≥ 75%, +1 Vapeur max à chaque tour !" },
    { id: "seismic_dampers", name: "Amortisseurs Sismiques", tag: "BLINDAGE", desc: "Divise par 2 les dégâts de Coque des secousses et Boss." },
    { id: "golden_blower", name: "Soufflerie Dorée", tag: "THERMIQUE", desc: "La propagation verticale de chaleur passe de 35% à 60%." },
    { id: "aux_generator", name: "Générateur Secours", tag: "BLINDAGE", desc: "Si votre Coque est sous 50%, +2 Vapeur bonus à chaque tour." },
    { id: "polar_serum", name: "Sérum Polaire", tag: "ÉQUIPAGE", desc: "Au début de chaque secteur, -25% fatigue sur tout l'équipage." },
    { id: "jackhammer", name: "Marteau-Piqueur", tag: "FORAGE", desc: "La 3e Vapeur mise dans la Foreuse compte double (+28 m) !" },
    { id: "deep_listen", name: "Écoute Profonde", tag: "SONAR", desc: "Affaiblit automatiquement la 1re menace de chaque tour de 25%." },
    { id: "aux_tank", name: "Réservoir Auxiliaire", tag: "FORAGE", desc: "Conserve jusqu'à 2 Vapeurs non dépensées pour le tour suivant." },
    { id: "parallel_bus", name: "Câblage Parallèle", tag: "SONAR", desc: "Les ponts de niveau 2 gagnent +15% d'efficacité supplémentaire." },
    { id: "obsidian_core", name: "Cœur d'Obsidienne", tag: "THERMIQUE", desc: "+20 m de forage par tour, mais la foreuse chauffe de +8°C en bas." }
  ],

  // ========================================================================
  // 5 SPECIALIST CLASSES & 12 COMBINABLE TRAITS
  // ========================================================================
  ROLES: {
    driller:   { id: "driller",   name: "Foreur",     short: "FOR", img: "crew_driller",   bonus: "+6 m forage (×2 en Foreuse/Turbine)" },
    stoker:    { id: "stoker",    name: "Chauffeur",  short: "CHF", img: "crew_stoker",    bonus: "+10°C ou -10°C contrôlé, +1 Vapeur en Chaudière" },
    mechanic:  { id: "mechanic",  name: "Mécanicien", short: "MÉC", img: "crew_mechanic",  bonus: "+6 Blindage, +4 Coque ou +1 Drainage" },
    geologist: { id: "geologist", name: "Géologue",   short: "GÉO", img: "crew_geologist", bonus: "+35% Sonar, +6 Ferraille / Carottes" },
    medic:     { id: "medic",     name: "Médecin",    short: "MÉD", img: "crew_medic",     bonus: "+6 Moral, -20% fatigue sur le pont" }
  },

  TRAITS: [
    { id: "pyro",      name: "Pyromane",    desc: "+40% efficacité si le pont est ≥ 55°C." },
    { id: "amphib",    name: "Amphibie",    desc: "Travaille à 100% même dans un pont inondé et draine 1 eau." },
    { id: "foreman",   name: "Contremaître",desc: "Réduit de -10% la fatigue des spécialistes adjacents." },
    { id: "coolhead",  name: "Tête Froide", desc: "Immunisé au froid (<0°C) et +4 Moral par tour." },
    { id: "tireless",  name: "Infatigable", desc: "Accumule 45% de fatigue en moins." },
    { id: "scrapper",  name: "Ferrailleur", desc: "+5 Ferraille à chaque tour actif." },
    { id: "breaker",   name: "Brise-Roche", desc: "+9 m de forage quel que soit le pont occupé." },
    { id: "thrifty",   name: "Économe",     desc: "Le pont où il travaille fonctionne comme avec +0.5 Vapeur bonus." },
    { id: "shielded",  name: "Blindé",      desc: "+6 Blindage passif quel que soit le pont occupé." },
    { id: "veteran",   name: "Vétéran",     desc: "+25% efficacité partout." },
    { id: "cryophile", name: "Cryophile",   desc: "+45% efficacité si le pont est ≤ 25°C." },
    { id: "catalyst",  name: "Catalyseur",  desc: "Ajoute +8°C et +8 m de forage si le pont reçoit ≥ 2 Vapeur." }
  ],

  CREW_NAMES: [
    "K. Moreau", "E. Lind", "S. Kovacs", "M. Vasseur", "T. Okafor",
    "A. Delacroix", "R. Solberg", "N. Chen", "H. Novak", "L. Mercier",
    "D. Sato", "V. Kowalski", "C. Dumont", "I. Petrov"
  ],

  // ========================================================================
  // 4 GEOLOGICAL STRATA & UNIQUE MULTI-PHASE BOSSES
  // ========================================================================
  STRATA: [
    {
      id: 1, name: "STRATE I · BANQUISE BASSE", short: "STRATE I", bg: "bg_s1",
      ambientTemp: -16, depthRange: [0, 450], sectorDepth: 110,
      themeColor: "#72bedb",
      threats: [
        { id: "frost_snap", name: "Vague de Gel", kind: "ice", desc: "-22°C sur les 2 ponts du haut", val: 22, targets: [0, 1] },
        { id: "blue_ice",   name: "Glace Bleue",  kind: "hull", desc: "16 dégâts Coque (forage réduit)", val: 16, targets: [4] },
        { id: "crevasse",   name: "Crevasse",     kind: "hull", desc: "14 dégâts Coque + -6 Moral", val: 14, morale: -6, targets: [3, 4] },
        { id: "ice_mist",   name: "Brume Givrée", kind: "ice", desc: "-16°C global sur la foreuse", val: 16, targets: [0, 1, 2, 3, 4] }
      ],
      boss: {
        name: "LE MUR DE GLACE BLEUE",
        depth: 175,
        desc: "Strate de glace comprimée millénaire : alterne gels brutaux et chocs sur la tête de forage.",
        pattern: [
          { id: "b1_1", name: "Compression Glaciaire", kind: "hull", desc: "22 dégâts Coque + -14°C bas", val: 22, tempDelta: -14, targets: [3, 4] },
          { id: "b1_2", name: "Souffle Polaire",       kind: "ice",  desc: "-28°C sur les 3 ponts hauts", val: 28, targets: [0, 1, 2] },
          { id: "b1_3", name: "Écrasement",            kind: "hull", desc: "26 dégâts Coque (contre au Blindage/Sonar !)", val: 26, targets: [4] }
        ]
      }
    },
    {
      id: 2, name: "STRATE II · PERGÉLISOL FRACTURÉ", short: "STRATE II", bg: "bg_s2",
      ambientTemp: -8, depthRange: [450, 950], sectorDepth: 135,
      themeColor: "#58b0c9",
      threats: [
        { id: "water_jet",  name: "Poche d'Eau",   kind: "water", desc: "+2 Eau sur Pont 2 & 14 dégâts", val: 14, water: 2, targets: [1] },
        { id: "pressure",   name: "Surpression",   kind: "water", desc: "+2 Eau sur Pont 4 & 18 dégâts", val: 18, water: 2, targets: [3] },
        { id: "shale",      name: "Schiste Dur",   kind: "hull",  desc: "22 dégâts Coque", val: 22, targets: [4] },
        { id: "cold_seep",  name: "Infiltration",  kind: "water", desc: "+1 Eau sur Pont 1 & -18°C", val: 10, water: 1, tempDelta: -18, targets: [0, 1] }
      ],
      boss: {
        name: "LA NAPPE ABYSSALE",
        depth: 215,
        desc: "Aquifère sous haute pression : inonde vos ponts supérieurs pour noyer vos machines.",
        pattern: [
          { id: "b2_1", name: "Geyser Supérieur", kind: "water", desc: "+3 Eau sur Pont 1 & 16 dégâts", val: 16, water: 3, targets: [0] },
          { id: "b2_2", name: "Coup de Bélier",   kind: "hull",  desc: "28 dégâts Coque + +1 Eau bas", val: 28, water: 1, targets: [3, 4] },
          { id: "b2_3", name: "Pression Totale",  kind: "water", desc: "+2 Eau Pont 2 & 22 dégâts", val: 22, water: 2, targets: [1, 2] }
        ]
      }
    },
    {
      id: 3, name: "STRATE III · VEINES HYDROTHERMALES", short: "STRATE III", bg: "bg_s3",
      ambientTemp: +18, depthRange: [950, 1550], sectorDepth: 160,
      themeColor: "#e88a3c",
      threats: [
        { id: "magma_vent", name: "Fumerolle",     kind: "heat", desc: "+26°C sur les 2 ponts du bas", val: 26, targets: [3, 4] },
        { id: "steam_blow", name: "Geyser Brûlant",kind: "heat", desc: "+20°C bas + 18 dégâts Coque", val: 18, tempDelta: 20, targets: [2, 3, 4] },
        { id: "basalt",     name: "Basalte Noir",  kind: "hull", desc: "26 dégâts Coque", val: 26, targets: [4] },
        { id: "sulfur",     name: "Poche Soufre",  kind: "heat", desc: "+18°C global & -8 Moral", val: 18, morale: -8, targets: [0, 1, 2, 3, 4] }
      ],
      boss: {
        name: "LA CHAMBRE MAGMATIQUE",
        depth: 255,
        desc: "Inversion thermique violente : la chaleur monte en flèche depuis le fond du puits.",
        pattern: [
          { id: "b3_1", name: "Éruption Basse",   kind: "heat", desc: "+32°C sur les 3 ponts bas + 16 dégâts", val: 16, tempDelta: 32, targets: [2, 3, 4] },
          { id: "b3_2", name: "Choc Basaltique",  kind: "hull", desc: "34 dégâts Coque", val: 34, targets: [4] },
          { id: "b3_3", name: "Vague de Braise",  kind: "heat", desc: "+24°C global + 20 dégâts", val: 20, tempDelta: 24, targets: [0, 1, 2, 3, 4] }
        ]
      }
    },
    {
      id: 4, name: "STRATE IV · L'ABÎME", short: "STRATE IV", bg: "bg_s4",
      ambientTemp: +8, depthRange: [1550, 2200], sectorDepth: 185,
      themeColor: "#7dd4c8",
      threats: [
        { id: "quake",      name: "Séisme Profond", kind: "hull",  desc: "30 dégâts Coque + +10% fatigue", val: 30, fatigue: 10, targets: [2, 3, 4] },
        { id: "abyss_leak", name: "Brèche Noire",   kind: "water", desc: "+2 Eau Pont 2 & 24 dégâts Coque", val: 24, water: 2, targets: [1, 2] },
        { id: "thermal_inv",name: "Inversion",      kind: "heat",  desc: "+26°C bas & -18°C haut", val: 26, targets: [3, 4] },
        { id: "obsidian",   name: "Dalle Obsidienne",kind: "hull", desc: "32 dégâts Coque", val: 32, targets: [4] }
      ],
      boss: {
        name: "LE VERROU DE STRATE ZÉRO",
        depth: 320,
        desc: "La couche ultime sous le continent. Combine séismes, voies d'eau et surpressions thermiques.",
        pattern: [
          { id: "b4_1", name: "Faille Abyssale",   kind: "water", desc: "+3 Eau Pont 1 & 26 dégâts Coque", val: 26, water: 3, targets: [0, 1] },
          { id: "b4_2", name: "Poussée Tellurique",kind: "heat",  desc: "+30°C sur 3 ponts bas & 28 dégâts", val: 28, tempDelta: 30, targets: [2, 3, 4] },
          { id: "b4_3", name: "Onde Sismique",     kind: "hull",  desc: "38 dégâts Coque & -8 Moral", val: 38, morale: -8, targets: [0, 1, 2, 3, 4] }
        ]
      }
    }
  ],

  // ========================================================================
  // 10 EXPEDITION CAMP / ANOMALY EVENTS (Meaningful Build Choices)
  // ========================================================================
  EVENTS: [
    {
      id: "ev_cache",
      title: "CACHE D'EXPÉDITION ENSEVELIE",
      text: "Le sonar révèle le châssis écrasé d'une ancienne foreuse abandonnée dans une alcôve latérale. Ses caissons de pièces détachées sont encore scellés.",
      choices: [
        { label: "Démonter le noyau d'ingénierie", sub: "Gagnez 1 Relique aléatoire (-12 Coque par effort).", effect: { relic: 1, hull: -12 } },
        { label: "Récupérer la ferraille proprement", sub: "+38 Ferraille & +5 Carottes.", effect: { scrap: 38, cores: 5 } },
        { label: "Réchauffer les vivres de secours", sub: "+18% Moral & -30% fatigue globale.", effect: { morale: 18, fatigue: -30 } }
      ]
    },
    {
      id: "ev_survivor",
      title: "SIGNAL DE BALISE SOUTERRAINE",
      text: "Dans une poche d'air gelée, un spécialiste isolé d'une précédente équipe d'exploration fait signe derrière une vitre givrée.",
      choices: [
        { label: "Ouvrir le sas et le recruter", sub: "+1 Spécialiste (si < 6) + +8% Moral.", effect: { recruit: 1, morale: 8 } },
        { label: "Partager nos rations et récupérer ses relevés", sub: "+12 Carottes & +22 Ferraille.", effect: { cores: 12, scrap: 22 } }
      ]
    },
    {
      id: "ev_forge",
      title: "VEINE DE CUIVRE NATIF",
      text: "Un filon de cuivre pur affleure le long de la paroi. Idéal pour recâbler un pont ou renforcer la coque.",
      choices: [
        { label: "Promouvoir un spécialiste", sub: "Un spécialiste aléatoire gagne +25% d'efficacité permanente.", effect: { promote: 1 } },
        { label: "Souder des renforts de coque", sub: "+15 Coque max et +20 Coque immédiate.", effect: { maxHull: 15, hull: 20 } },
        { label: "Extraire le filon", sub: "+45 Ferraille.", effect: { scrap: 45 } }
      ]
    },
    {
      id: "ev_geyser",
      title: "POCHE DE VAPEUR NATURELLE",
      text: "Une cheminée géothermique souffle une vapeur sèche et régulière dans le puits.",
      choices: [
        { label: "Capturer la pression dans les cuves", sub: "+2 Vapeur bonus au prochain secteur & +12% Moral.", effect: { bonusSteam: 2, morale: 12 } },
        { label: "Laisser l'équipage se réchauffer", sub: "-45% fatigue sur tout l'équipage & +14 Coque.", effect: { fatigue: -45, hull: 14 } }
      ]
    },
    {
      id: "ev_relic_altar",
      title: "PROTOTYPE OUBLIÉ",
      text: "Un module expérimental non répertorié repose sur un traîneau de forage intact. Sa mécanique peut transformer toute votre foreuse.",
      choices: [
        { label: "Installer le prototype (Relique)", sub: "Choisissez parmi 3 Reliques (coûte 25 Ferraille).", costScrap: 25, effect: { relicDraft: 1 } },
        { label: "Démanteler le traîneau", sub: "+35 Ferraille & +6 Carottes.", effect: { scrap: 35, cores: 6 } }
      ]
    },
    {
      id: "ev_rest",
      title: "CAVITÉ STABLE",
      text: "La roche forme une voûte calme et sèche, à l'abri des secousses. L'occasion de souffler ou de perfectionner un pont.",
      choices: [
        { label: "Grand repos & réparation", sub: "+28 Coque, +15% Moral, -40% fatigue globale.", effect: { hull: 28, morale: 15, fatigue: -40 } },
        { label: "Session de formation d'équipage", sub: "Promouvoir 1 spécialiste (+25% permanent) & +8 Carottes.", effect: { promote: 1, cores: 8 } }
      ]
    }
  ]
};
