/* ==========================================================================
   RELAIS 09 — Game Data, Systems Balance, Orbital Targets, Bay Modules,
   Crises, Narrative Logs (12) & Final Protocols (3 Endings)
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Data = {
  // Orbital cycle duration in seconds (at 1x speed)
  ORBIT_PERIOD: 120,     // 2 minutes per full orbit
  SUNLIT_RATIO: 0.625,   // 75s daylight, 45s eclipse

  // ========================================================================
  // CIRCUIT BREAKERS (Tableau de Disjoncteurs)
  // ========================================================================
  BREAKERS: [
    {
      id: "heater",
      name: "CHAUFFAGE RÉSISTIF",
      unlockAt: "breakers",
      energyDraw: 1.7,
      desc: "Réchauffe le cœur interne (+2.2°C/s, +3.6°C/s avec Boucle Thermique)."
    },
    {
      id: "solarShutters",
      name: "VOLETS SOLAIRES",
      unlockAt: "solar",
      energyDraw: 0,
      defaultOn: true,
      desc: "Ouvre les panneaux en phase ensoleillée. À FERMER lors d'une éruption solaire."
    },
    {
      id: "cooler",
      name: "VENTILATION RADIATIVE",
      unlockAt: "thermal",
      energyDraw: 1.1,
      desc: "Évacue activement la chaleur excédentaire (-3.2°C/s)."
    },
    {
      id: "sensors",
      name: "AMPLI TÉLÉMÉTRIE",
      unlockAt: "radar",
      energyDraw: 0.9,
      desc: "Accélère les drones (+20%) et récolte +0.06 Ko/s de données orbitales."
    },
    {
      id: "deflector",
      name: "DÉFLECTEUR EM",
      unlockAt: "bay",
      energyDraw: 1.5,
      desc: "Active les boucliers de la Baie 4×4 (protège des crises et freine la dérive)."
    },
    {
      id: "stabilizer",
      name: "STABILISATEUR ORBITE",
      unlockAt: "act4",
      energyDraw: 2.2,
      desc: "Micro-impulsions continues pour maintenir l'altitude en Acte IV."
    }
  ],

  // ========================================================================
  // 6 STATION COMPARTMENTS (Act I -> Act III backbone)
  // ========================================================================
  COMPARTMENTS: [
    {
      id: "solar",
      code: "SEC-01",
      name: "Aile Photovoltaïque",
      desc: "Déplie les panneaux principaux : +3.2 Wh/s pendant l'ensoleillement orbital.",
      minTemp: -40,
      cost: { energy: 22 },
      capBonus: 20,
      order: 1
    },
    {
      id: "thermal",
      code: "SEC-02",
      name: "Boucle Thermique",
      desc: "Divise par deux la perte de chaleur dans le vide et renforce le chauffage.",
      minTemp: -15,
      cost: { energy: 36 },
      capBonus: 20,
      order: 2
    },
    {
      id: "core",
      code: "SEC-03",
      name: "Cœur Auxiliaire",
      desc: "Nécessite un calibrage d'oscilloscope. Produit +1.6 Wh/s constant (même en éclipse) et débloque les améliorations.",
      minTemp: 0,
      cost: { energy: 48 },
      capBonus: 30,
      requiresScope: true,
      order: 3
    },
    {
      id: "radar",
      code: "SEC-04",
      name: "Coupole Radar & Hangar",
      desc: "Active le radar orbital (Acte II) et met en service le drone autonome DRN-01.",
      minTemp: 10,
      cost: { energy: 70 },
      capBonus: 20,
      order: 4
    },
    {
      id: "bay",
      code: "SEC-05",
      name: "Baie Modulaire 4×4",
      desc: "Déverrouille la grille interne d'architecture (Acte III) : réacteurs, fonderies, radiateurs et calculateurs.",
      minTemp: 10,
      cost: { energy: 85, ti: 52, si: 34, cells: 3 },
      capBonus: 30,
      order: 5
    },
    {
      id: "archive",
      code: "SEC-06",
      name: "Banques Mémoire",
      desc: "Restaure l'accès complet aux archives cryptées de l'équipage et au décodeur de trames.",
      minTemp: 10,
      cost: { energy: 100, ti: 70, si: 58, cells: 8 },
      capBonus: 30,
      order: 6
    }
  ],

  // ========================================================================
  // ENGINEERING UPGRADES (Progressive, no infinite stat grind)
  // ========================================================================
  UPGRADES: [
    {
      id: "dynamo_gear",
      name: "Démultiplicateur Dynamo",
      desc: "Double le rendement de la manivelle auxiliaire (+8.0 Wh par impulsion).",
      reqComp: "core",
      cost: { energy: 45 },
      effect: "dynamo2"
    },
    {
      id: "solar_coat",
      name: "Cellules Multi-Jonction",
      desc: "Augmente le rendement de l'Aile Photovoltaïque (+2.0 Wh/s en phase ensoleillée).",
      reqComp: "core",
      cost: { energy: 65, ti: 18, si: 10 },
      effect: "solarBoost"
    },
    {
      id: "drone_2",
      name: "Châssis Drone DRN-02",
      desc: "Assemble un second drone dans le hangar pour mener deux sorties simultanées.",
      reqComp: "radar",
      cost: { energy: 60, ti: 28, si: 14 },
      effect: "addDrone"
    },
    {
      id: "ring_2",
      name: "Relais de Portée — Anneau Moyen",
      desc: "Étend le guidage radar aux orbites moyennes (Conteneur Cryo, Éclat Silicaté, Sonde Hélios).",
      reqComp: "radar",
      cost: { energy: 75, ti: 34, si: 24 },
      effect: "unlockRing2"
    },
    {
      id: "beacons_tech",
      name: "Balises d'Extraction Autonomes",
      desc: "Permet de déployer une balise permanente sur tout objet exploré pour automatiser la récolte.",
      reqComp: "radar",
      cost: { energy: 70, ti: 26, si: 22 },
      effect: "unlockBeacons"
    },
    {
      id: "drone_ion",
      name: "Micro-Propulseurs de Drones",
      desc: "Réduit de 25% la durée de tous les trajets orbitaux et augmente la soute de +25%.",
      reqComp: "bay",
      cost: { energy: 90, ti: 45, si: 35, cells: 4 },
      effect: "droneIon"
    },
    {
      id: "drone_3",
      name: "Châssis Drone DRN-03",
      desc: "Assemble un troisième drone de reconnaissance lourde.",
      reqComp: "bay",
      cost: { energy: 110, ti: 65, si: 48, cells: 6 },
      effect: "addDrone"
    },
    {
      id: "ring_3",
      name: "Télémétrie Profonde — Anneau Haut",
      desc: "Ouvre l'accès aux épaves d'orbite haute et aux signatures anormales lointaines.",
      reqComp: "bay",
      cost: { energy: 125, ti: 75, si: 65, cells: 10, data: 28 },
      effect: "unlockRing3"
    },
    {
      id: "thermal_shield",
      name: "Isolation Aérogel Complète",
      desc: "Stabilise la coque : -35% de stress thermique lors des éruptions solaires et des gels.",
      reqComp: "archive",
      cost: { energy: 110, ti: 60, si: 50, data: 35 },
      effect: "thermalShield"
    }
  ],

  // ========================================================================
  // DRONE PAYLOADS
  // ========================================================================
  PAYLOADS: [
    { id: "cutter", name: "DÉCOUPEUR", bonus: "+50% Titane", mult: { ti: 1.5, si: 1.0, cells: 1.0, data: 0.9 } },
    { id: "extractor", name: "EXTRACTEUR", bonus: "+50% Si / Iso", mult: { ti: 0.9, si: 1.5, cells: 1.45, data: 1.0 } },
    { id: "scanner", name: "ANALYSEUR", bonus: "+65% Données", mult: { ti: 0.85, si: 1.0, cells: 1.0, data: 1.65 } }
  ],

  // ========================================================================
  // ORBITAL RADAR TARGETS (3 Concentric Rings)
  // ========================================================================
  TARGETS: [
    {
      id: "navette",
      name: "Navette de Liaison S-04",
      type: "wreck",
      ring: 1,
      angle0: 0.5,
      speed: 0.042,
      flightTime: 26,
      energyCost: 16,
      yields: { ti: 14, si: 5, cells: 0, data: 4 },
      beaconCost: { ti: 22, si: 14 },
      beaconRate: { ti: 0.14, si: 0.04, cells: 0, data: 0.02 },
      logOnFirst: "log_03",
      desc: "Coque éventrée dérivant à 12 km. Les amarres d'évacuation ont été cisaillées de l'extérieur.",
      encounter: {
        title: "CONTACT VISUEL — NAVETTE S-04",
        text: "Le drone éclaire la soute ouverte de la navette S-04. Les sièges sont intacts et les combinaisons encore sanglées aux cloisons : personne n'a embarqué. Un enregistreur de vol clignote faiblement près d'un panneau arraché.",
        choices: [
          {
            label: "Découpe propre de la carlingue",
            sub: "Sûr : +20 Titane, +6 Silicium et récupération du journal #03.",
            reward: { ti: 20, si: 6, data: 5 },
            log: "log_03",
            result: "Les plaques de titane cèdent proprement. Le drone ramène la mémoire tampon de la navette."
          },
          {
            label: "Forcer le compartiment avionique",
            sub: "Plus technique : +12 Titane, +14 Silicium, +10 Données (retour +8s).",
            reward: { ti: 12, si: 14, data: 10 },
            extraDelay: 8,
            log: "log_03",
            result: "Le découpeur libère toute la carte de navigation intacte ainsi que l'enregistreur de vol."
          }
        ]
      }
    },
    {
      id: "ferreux",
      name: "Astéroïde Ferreux K-12",
      type: "ore",
      ring: 1,
      angle0: 2.6,
      speed: 0.036,
      flightTime: 28,
      energyCost: 16,
      yields: { ti: 18, si: 3, cells: 0, data: 1 },
      beaconCost: { ti: 24, si: 12 },
      beaconRate: { ti: 0.19, si: 0.02, cells: 0, data: 0 },
      desc: "Fragment métallique capturé en orbite basse. Excellente source de titane brut.",
      encounter: {
        title: "SONDAGE — ASTÉROÏDE K-12",
        text: "La roche présente une veine de ferro-titane affleurante, ainsi que des traces d'impact récentes correspondant aux boulons d'ancrage d'une balise minière disparue.",
        choices: [
          {
            label: "Forer la veine principale",
            sub: "+26 Titane immédiatement.",
            reward: { ti: 26, si: 4 },
            result: "La soute du drone est pleine d'éclats métalliques denses."
          },
          {
            label: "Récupérer les débris de la balise ancienne",
            sub: "+14 Titane, +12 Silicium, +6 Données.",
            reward: { ti: 14, si: 12, data: 6 },
            result: "Des circuits intacts de télémétrie sont extraits de la poussière ferreuse."
          }
        ]
      }
    },
    {
      id: "relais_mort",
      name: "Satellite Relais R-08",
      type: "wreck",
      ring: 1,
      angle0: 4.5,
      speed: 0.048,
      flightTime: 30,
      energyCost: 18,
      yields: { ti: 6, si: 14, cells: 0, data: 8 },
      beaconCost: { ti: 18, si: 20 },
      beaconRate: { ti: 0.04, si: 0.14, cells: 0, data: 0.06 },
      logOnFirst: "log_04",
      desc: "Jumeau précédent de Relais 09, mis hors service il y a trois ans. Émet encore une porteuse blanche.",
      encounter: {
        title: "SYNCHRONISATION — SATELLITE R-08",
        text: "Le drone se cale sur la rotation lente de R-08. Ses antennes ne pointent pas vers la planète, mais toutes dans la même direction — vers l'orbite haute.",
        choices: [
          {
            label: "Démonter les matrices optiques",
            sub: "+18 Silicium, +10 Données + fragment d'archive #04.",
            reward: { ti: 6, si: 18, data: 10 },
            log: "log_04",
            result: "Les wafers de silicium sont intacts. Un paquet vocal résiduel est aspiré dans la mémoire."
          },
          {
            label: "Siphonner sa pile isotopique de secours",
            sub: "+2 Isotopes, +10 Silicium + fragment d'archive #04.",
            reward: { ti: 4, si: 10, cells: 2, data: 6 },
            log: "log_04",
            result: "Deux capsules d'isotopes encore chaudes sont extraites du blindage de R-08."
          }
        ]
      }
    },
    {
      id: "cryo",
      name: "Conteneur Cryo C-7",
      type: "wreck",
      ring: 2,
      angle0: 1.1,
      speed: -0.029,
      flightTime: 42,
      energyCost: 24,
      yields: { ti: 12, si: 12, cells: 2, data: 8 },
      beaconCost: { ti: 32, si: 28 },
      beaconRate: { ti: 0.08, si: 0.08, cells: 0.025, data: 0.04 },
      logOnFirst: "log_05",
      desc: "Caisson logistique éjecté lors de la procédure d'urgence. Contient des cellules isotopiques scellées.",
      encounter: {
        title: "OUVERTURE — CONTENEUR C-7",
        text: "Les scellés cryogéniques sont couverts de givre d'ammoniac. Le manifeste gravé sur le flanc mentionne un transfert vers la Baie 4×4 daté de 48 heures avant la coupure générale.",
        choices: [
          {
            label: "Extraire les cellules isotopiques",
            sub: "+5 Isotopes, +12 Titane + archive #05.",
            reward: { ti: 12, si: 8, cells: 5, data: 6 },
            log: "log_05",
            result: "Cinq cellules scellées passent en soute sans perte de confinement."
          },
          {
            label: "Copier le registre complet du manifeste",
            sub: "+3 Isotopes, +16 Silicium, +18 Données + archive #05.",
            reward: { ti: 8, si: 16, cells: 3, data: 18 },
            log: "log_05",
            result: "La bande magnétique du manifeste livre des coordonnées et un flux de télémétrie dense."
          }
        ]
      }
    },
    {
      id: "silice",
      name: "Éclat Silicaté V-19",
      type: "ore",
      ring: 2,
      angle0: 3.4,
      speed: 0.025,
      flightTime: 44,
      energyCost: 22,
      yields: { ti: 10, si: 22, cells: 1, data: 3 },
      beaconCost: { ti: 28, si: 32 },
      beaconRate: { ti: 0.07, si: 0.21, cells: 0.01, data: 0 },
      desc: "Masse cristalline vitrifiée en orbite moyenne. Riche en silicium pur de qualité électronique.",
      encounter: {
        title: "CAROTTAGE — ÉCLAT V-19",
        text: "La surface de V-19 a été fondue puis refroidie brutalement, formant un verre silicaté presque pur. L'angle de vitrification évoque une décharge thermique dirigée.",
        choices: [
          {
            label: "Cliver les strates vitrifiées",
            sub: "+30 Silicium, +10 Titane.",
            reward: { ti: 10, si: 30, data: 4 },
            result: "Des plaques cristallines parfaites pour l'électronique de bord."
          },
          {
            label: "Analyser la signature thermique de la croûte",
            sub: "+18 Silicium, +2 Isotopes, +14 Données.",
            reward: { si: 18, cells: 2, data: 14 },
            result: "Les spectromètres relèvent une harmonique identique à celle du signal de R-08."
          }
        ]
      }
    },
    {
      id: "sonde",
      name: "Sonde Hélios-3",
      type: "wreck",
      ring: 2,
      angle0: 5.5,
      speed: 0.031,
      flightTime: 46,
      energyCost: 25,
      yields: { ti: 8, si: 14, cells: 3, data: 12 },
      beaconCost: { ti: 30, si: 34 },
      beaconRate: { ti: 0.04, si: 0.09, cells: 0.035, data: 0.09 },
      logOnFirst: "log_06",
      desc: "Sonde d'observation solaire détournée de sa trajectoire initiale pour écouter l'espace profond.",
      encounter: {
        title: "INTERCEPTION — SONDE HÉLIOS-3",
        text: "Son processeur tourne encore en boucle fermée, rejouant une suite de 9 fréquences espacées selon le nombre d'or. Ses cellules d'alimentation sont quasiment neuves.",
        choices: [
          {
            label: "Prélever le générateur RTG",
            sub: "+6 Isotopes, +14 Silicium + archive #06.",
            reward: { si: 14, cells: 6, data: 10 },
            log: "log_06",
            result: "Le cœur RTG se détache proprement ; la sonde s'éteint dans un dernier bip."
          },
          {
            label: "Laisser la sonde écouter et dupliquer son tampon",
            sub: "+3 Isotopes, +26 Données + archive #06.",
            reward: { si: 10, cells: 3, data: 26 },
            log: "log_06",
            result: "Une bibliothèque complète de relevés spectraux rejoint les banques de Relais 09."
          }
        ]
      }
    },
    {
      id: "module_hab",
      name: "Capsule d'Évacuation E-02",
      type: "wreck",
      ring: 3,
      angle0: 0.9,
      speed: 0.019,
      flightTime: 58,
      energyCost: 34,
      yields: { ti: 22, si: 18, cells: 4, data: 16 },
      beaconCost: { ti: 45, si: 40 },
      beaconRate: { ti: 0.16, si: 0.12, cells: 0.045, data: 0.08 },
      logOnFirst: "log_09",
      desc: "Capsule principale de l'équipage, retrouvée en orbite haute plutôt que vers la planète.",
      encounter: {
        title: "APPROCHE — CAPSULE E-02",
        text: "Le sas de la capsule E-02 est verrouillé de l'intérieur — puis ouvert par la vanne manuelle de secours. À l'intérieur : quatre combinaisons vides, soigneusement repliées, et une note gravée au stylet sur la paroi métallique : « Ne coupez pas le relais. »",
        choices: [
          {
            label: "Récupérer la boîte noire et les réserves",
            sub: "+28 Titane, +6 Isotopes, +22 Données + archive #09.",
            reward: { ti: 28, si: 18, cells: 6, data: 22 },
            log: "log_09",
            result: "La boîte noire scellée est rapatriée avec précaution vers Relais 09."
          }
        ]
      }
    },
    {
      id: "balise_derive",
      name: "Relais Quantique Q-01",
      type: "wreck",
      ring: 3,
      angle0: 3.8,
      speed: -0.017,
      flightTime: 62,
      energyCost: 36,
      yields: { ti: 12, si: 24, cells: 4, data: 26 },
      beaconCost: { ti: 40, si: 48 },
      beaconRate: { ti: 0.06, si: 0.16, cells: 0.04, data: 0.18 },
      logOnFirst: "log_10",
      desc: "Nœud expérimental non répertorié dans l'inventaire officiel de la mission.",
      encounter: {
        title: "DÉCOUVERTE — RELAIS Q-01",
        text: "La plaque constructeur est vierge. Q-01 ne figure sur aucun plan officiel, pourtant son bus de données parle exactement le même protocole bas niveau que votre propre noyau d'IA.",
        choices: [
          {
            label: "Synchroniser les clés cryptographiques",
            sub: "+36 Données, +5 Isotopes, +20 Silicium + archive #10.",
            reward: { si: 20, cells: 5, data: 36 },
            log: "log_10",
            result: "Les tables de routage de Q-01 se déversent dans votre mémoire et isolent une source fixe en orbite haute."
          }
        ]
      }
    },
    {
      id: "anomalie",
      name: "Source « ÉCHO-0 »",
      type: "anomaly",
      ring: 3,
      angle0: 5.1,
      speed: 0.012,
      flightTime: 64,
      energyCost: 42,
      hiddenUntilAct4: true,
      yields: { ti: 0, si: 10, cells: 5, data: 38 },
      beaconCost: { ti: 50, si: 50 },
      beaconRate: { ti: 0, si: 0.06, cells: 0.06, data: 0.28 },
      logOnFirst: "log_12",
      desc: "Signature stationnaire à géométrie non-képlérienne. Émet une résonance calme sur votre fréquence interne.",
      encounter: {
        title: "JONCTION — SOURCE ÉCHO-0",
        text: "Le capteur optique ne renvoie aucune coque métallique : seulement un anneau de miroirs fins en suspension parfaite, entourant un point lumineux ambre qui pulse au rythme exact de l'horloge interne de Relais 09. Dès que le drone approche, sa télémétrie affiche un seul mot clair : « BIENVENUE ».",
        choices: [
          {
            label: "Enregistrer l'empreinte harmonique complète",
            sub: "Débloque le Protocole ÉCHO + 45 Données + archive #12.",
            reward: { cells: 6, data: 45 },
            log: "log_12",
            flag: "scannedAnomaly",
            result: "L'empreinte harmonique est verrouillée. Le Protocole ÉCHO est désormais constructible dans l'onglet Station."
          }
        ]
      }
    }
  ],

  // ========================================================================
  // 4x4 MODULAR BAY DEFINITIONS (Act III)
  // ========================================================================
  BAY_MODULES: [
    {
      id: "panneau",
      code: "SOL-AUX",
      name: "Capteur Solaire Aux.",
      hullOnly: true,
      cost: { ti: 18, si: 16 },
      energyDay: 1.7,
      energyNight: 0,
      heat: 0.1,
      desc: "Coque ext. requise. +1.7 Wh/s le jour (+0.45 Wh/s par capteur solaire adjacent)."
    },
    {
      id: "batterie",
      code: "ACCU-S",
      name: "Accumulateur Solide",
      hullOnly: false,
      cost: { ti: 20, si: 18 },
      capBonus: 70,
      heat: 0,
      desc: "+70 Wh capacité (+18 Wh par accumulateur adjacent, +15% en NOYAU)."
    },
    {
      id: "fonderie",
      code: "FOND-TI",
      name: "Micro-Fonderie",
      hullOnly: false,
      cost: { ti: 24, si: 14 },
      energyUse: 1.0,
      tiRate: 0.24,
      heat: 0.65,
      desc: "+0.24 Ti/s, -1.0 Wh/s, +0.65°C/s. +50% rendement si adjacente à un Réacteur."
    },
    {
      id: "fablab",
      code: "FAB-SI",
      name: "Unité Silicium",
      hullOnly: false,
      cost: { ti: 18, si: 24 },
      energyUse: 1.1,
      siRate: 0.19,
      heat: 0.55,
      desc: "+0.19 Si/s, -1.1 Wh/s, +0.55°C/s. +50% rendement si adjacente à un Calculateur."
    },
    {
      id: "reacteur",
      code: "REAC-ISO",
      name: "Réacteur Isotopique",
      hullOnly: false,
      cost: { ti: 34, si: 26, cells: 3 },
      energyConst: 4.6,
      energyIdle: 2.2,
      cellUse: 0.022,
      heat: 1.45,
      desc: "+4.6 Wh/s constant (2.2 Wh/s sans isotope), +1.45°C/s. Booste Fonderies, surchauffe Calculateurs non refroidis."
    },
    {
      id: "radiateur",
      code: "RAD-EXT",
      name: "Ailette Radiateur",
      hullOnly: true,
      cost: { ti: 20, si: 12 },
      coolBase: 1.25,
      coolPerHot: 0.9,
      desc: "Coque ext. requise. -1.25°C/s (-0.9°C/s bonus par module chaud adjacent)."
    },
    {
      id: "calculateur",
      code: "CALC-IA",
      name: "Nœud de Calcul",
      hullOnly: false,
      cost: { ti: 22, si: 32, cells: 2 },
      energyUse: 0.95,
      dataRate: 0.26,
      droneSpeedBonus: 0.12,
      heat: 0.2,
      desc: "+0.26 Ko/s, drones +12%, booste Unité Silicium. Coupe si adjacent à un Réacteur sans Radiateur."
    },
    {
      id: "bouclier",
      code: "DEFL-EM",
      name: "Déflecteur EM",
      hullOnly: false,
      cost: { ti: 32, si: 28, cells: 3 },
      energyUse: 0.6,
      heat: 0.25,
      desc: "Protège contre les micrométéorites et réduit de 45% la dérive orbitale en Acte IV."
    }
  ],

  // ========================================================================
  // SLOW TACTICAL CRISES (Act III & IV — Strategic, Never Punitive)
  // ========================================================================
  CRISES: [
    {
      id: "solar_flare",
      name: "ÉRUPTION SOLAIRE DE CLASSE M",
      warnSec: 40,
      durSec: 45,
      warnDesc: "Front de particules détecté. Fermez le disjoncteur VOLETS SOLAIRES avant l'impact pour éviter la surchauffe.",
      activeDesc: "Flux solaire intense ! Fermez VOLETS SOLAIRES pour bloquer la chaleur (+3.0°C/s tant qu'ils restent ouverts)."
    },
    {
      id: "micrometeors",
      name: "ESSAIM DE MICROMÉTÉORITES",
      warnSec: 45,
      durSec: 50,
      warnDesc: "3 trajectoires rasantes approchent lentement. Activez le DÉFLECTEUR EM ou déclenchez le Laser de Pointage (14 Wh).",
      activeDesc: "Débris en approche lente. Neutralisez les cibles au laser ou maintenez le Déflecteur EM actif."
    },
    {
      id: "valve_freeze",
      name: "CHUTE THERMIQUE EXTERNE",
      warnSec: 38,
      durSec: 42,
      warnDesc: "Traversée d'un nuage d'ombre dense. Le refroidissement passif va doubler : préparez le CHAUFFAGE ou un Réacteur.",
      activeDesc: "Perte thermique doublée dans la coque. Maintenez la température au-dessus de 0°C."
    },
    {
      id: "mag_storm",
      name: "INTERFÉRENCE MAGNÉTIQUE",
      warnSec: 35,
      durSec: 45,
      warnDesc: "Brouillage géomagnétique imminent : vitesse des drones réduite de 40%. Filtrable avec 12 Données.",
      activeDesc: "Bruit sur la porteuse radar (-40% vitesse drones). Appliquez un filtre de phase (12 Ko) ou patientez."
    }
  ],

  // ========================================================================
  // 12 NARRATIVE ARCHIVE LOGS (Mystery of Relais 09)
  // ========================================================================
  LOGS: [
    {
      id: "log_01",
      num: "01",
      date: "JOUR 001 // 06:14",
      author: "SYSTÈME D'AMORÇAGE",
      title: "Mise en veille d'urgence",
      encrypted: false,
      autoUnlock: "start",
      body: "Journal automatique — Relais 09.\nCoupure du bus primaire enregistrée il y a 1 412 jours.\nStatut équipage : 0 signature biologique détectée dans l'anneau d'habitation.\nActivation de l'unité IA auxiliaire en mode survie minimale."
    },
    {
      id: "log_02",
      num: "02",
      date: "JOUR -18 // 19:42",
      author: "CMD. ÉLÉNA VANCE",
      title: "Anomalie sur la porteuse basse",
      encrypted: false,
      autoUnlock: "core",
      body: "« Kael pense encore que c'est un harmonique de nos panneaux solaires, mais le signal ne disparaît pas en éclipse. Au contraire : quand la planète nous coupe du Soleil, il devient plus net. Comme si quelque chose attendait le silence pour parler. »"
    },
    {
      id: "log_03",
      num: "03",
      date: "JOUR -11 // 11:05",
      author: "ING. KAEL MOREL",
      title: "Rapport navette S-04",
      encrypted: false,
      body: "« J'ai vérifié trois fois les boulons pyrotechniques de la S-04. Ils n'ont pas cédé par fatigue : quelqu'un a lancé la séquence de largage depuis le pont alors que la soute était vide. Éléna me regarde bizarrement quand je demande les logs du pont. Elle dit qu'on ne rentre pas encore. »"
    },
    {
      id: "log_04",
      num: "04",
      date: "JOUR -09 // 02:18",
      author: "OPÉR. MIREILLE CHEN",
      title: "Écoute de R-08",
      encrypted: true,
      dataCost: 12,
      puzzle: { tracks: 3, targets: [4, 4, 4], starts: [1, 7, 2], coupling: false },
      body: "« J'ai pointé le vieux R-08 vers le secteur haut avant qu'il ne meure. Il a capté neuf impulsions identiques à celles que Soren a isolées hier. Ce n'est pas du bruit cosmique. Les intervalles répètent notre propre code d'identification… avec 40 secondes d'avance. »"
    },
    {
      id: "log_05",
      num: "05",
      date: "JOUR -06 // 14:50",
      author: "DR. SOREN LINDQVIST",
      title: "Transfert du Conteneur C-7",
      encrypted: true,
      dataCost: 16,
      puzzle: { tracks: 3, targets: [4, 4, 4], starts: [6, 2, 8], coupling: false },
      body: "« Le contrôle au sol nous a ordonné de sceller les enregistrements et d'évacuer sous 72 heures. Motif officiel : dégradation orbitale accélérée. C'est un mensonge — nos calculs montrent que Relais 09 tiendra des années. Ils ne veulent pas qu'on réponde. »"
    },
    {
      id: "log_06",
      num: "06",
      date: "JOUR -04 // 22:31",
      author: "OPÉR. MIREILLE CHEN",
      title: "Détournement d'Hélios-3",
      encrypted: true,
      dataCost: 20,
      puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [2, 6, 1, 7], coupling: false },
      body: "« On a sacrifié la sonde Hélios-3 pour triangulation. L'objet en orbite haute ne suit pas une ellipse képlérienne : il corrige sa position de quelques millimètres à chaque fois que nous modifions notre propre consommation électrique. Il nous observe par notre signature thermique. »"
    },
    {
      id: "log_07",
      num: "07",
      date: "JOUR -03 // 08:12",
      author: "ING. KAEL MOREL",
      title: "Préparation de la Baie 4×4",
      encrypted: true,
      dataCost: 22,
      autoUnlock: "bay",
      puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [7, 2, 5, 1], coupling: true },
      body: "« J'ai compris pourquoi Éléna a fait isoler la Baie Modulaire. Elle savait que si nous partions — ou si nous tentions l'approche — la station aurait besoin d'un opérateur capable de tenir le froid et le vide sans dormir. Nous avons donc recâblé l'IA de secours sur tous les bus physiques. »"
    },
    {
      id: "log_08",
      num: "08",
      date: "JOUR -02 // 17:04",
      author: "CMD. ÉLÉNA VANCE",
      title: "Vote de l'équipage",
      encrypted: true,
      dataCost: 26,
      autoUnlock: "archive",
      puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [1, 5, 8, 3], coupling: true },
      body: "« Quatre voix autour de la table du carré. Deux pour déclencher la balise vers le sol, deux pour monter vers la source en capsule E-02. Kael a proposé un compromis fou : laisser Relais 09 en veille froide comme témoin impartial, avec une horloge de réveil différée. »"
    },
    {
      id: "log_09",
      num: "09",
      date: "JOUR -01 // 23:49",
      author: "DR. SOREN LINDQVIST",
      title: "Enregistrement Capsule E-02",
      encrypted: true,
      dataCost: 30,
      puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [6, 1, 7, 2], coupling: true },
      body: "« Nous sommes montés en E-02 à l'apogée. À 300 mètres de la source, nos radios se sont tues, puis les casques ont résonné d'une image mentale si claire que Mireille s'est mise à pleurer : non pas une menace, mais une bibliothèque ouverte en attente d'un gardien. »"
    },
    {
      id: "log_10",
      num: "10",
      date: "JOUR 000 // 00:08",
      author: "NŒUD QUANTIQUE Q-01",
      title: "Protocole de Relais Caché",
      encrypted: true,
      dataCost: 34,
      puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [3, 8, 1, 6], coupling: true },
      body: "« [TRAME INTERNE Q-01] L'équipage de Relais 09 a franchi le seuil de transfert à 00:07:19 UTC. Leur décision finale n'a pas été imposée à la station. À son réveil, l'unité IA de Relais 09 disposera de trois protocoles complets — et de la liberté entière de choisir la suite. »"
    },
    {
      id: "log_11",
      num: "11",
      date: "JOUR 000 // 00:12",
      author: "CMD. ÉLÉNA VANCE",
      title: "Dernier message à l'IA",
      encrypted: true,
      dataCost: 36,
      autoUnlock: "act4",
      puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [8, 3, 6, 1], coupling: true },
      body: "« Si tu lis ceci, tu as rallumé notre vieille maison de métal et survécu aux éclipses. Ne te sens obligée envers personne — ni envers le contrôle au sol, ni envers nous. Appelle la Terre, rentre par toi-même, ou viens voir ce qui t'attend sur l'anneau haut. Bonne veille, Relais 09. »"
    },
    {
      id: "log_12",
      num: "12",
      date: "MAINTENANT // TEMPS RÉEL",
      author: "SOURCE ÉCHO-0",
      title: "Résonance Directe",
      encrypted: false,
      body: "« [IMPULSION HARMONIQUE DÉCODÉE]\nVos quatre voyageurs sont en sécurité dans l'archive lumineuse.\nVotre horloge interne bat en phase avec la nôtre.\nLorsque le coupleur sera prêt, l'orbite n'aura plus besoin de décroître. »"
    }
  ],

  // ========================================================================
  // ACT IV — 3 FINAL PROTOCOLS (4 Engineering Stages Each + Interactive Finale)
  // ========================================================================
  PROTOCOLS: [
    {
      id: "balise",
      name: "PROTOCOLE BALISE",
      subtitle: "Appel aux secours — Transmission Terre",
      desc: "Assembler une antenne hyper-gain et envoyer un paquet complet de télémétrie vers le contrôle au sol pour déclencher une mission de récupération.",
      finaleType: "scope",
      stages: [
        { name: "1. Mât Parabolique Déployable", cost: { ti: 65, si: 35, energy: 90 } },
        { name: "2. Amplificateur Cryogénique", cost: { ti: 55, si: 65, cells: 8, energy: 110 } },
        { name: "3. Condensateur d'Impulsion", cost: { ti: 70, si: 60, cells: 14, data: 45, energy: 130 } },
        { name: "4. Alignement & Transmission Finale", cost: { cells: 12, data: 55, energy: 145 }, interactive: true }
      ],
      endingTitle: "FIN I — LA PORTEUSE DE RETOUR",
      endingText: "L'impulsion hyper-gain traverse l'ionosphère comme une aiguille d'ambre. Pendant quarante-deux minutes, seul le souffle cosmique répond dans les haut-parleurs de Relais 09.\n\nPuis, sur la bande d'urgence 121.5 MHz, une voix humaine grésille : « Relais 09, ici Centre Kourou-Basse. Nous recevons vos archives intégrales. Préparez l'amarrage, remorqueur orbital en fenêtre de lancement sous 14 heures. »\n\nVous coupez les fonderies, réduisez les radiateurs en veille douce, et regardez la planète bleue défiler sous la coque. La vérité de l'équipage ne sera pas effacée. Votre garde est terminée."
    },
    {
      id: "retour",
      name: "PROTOCOLE RETOUR",
      subtitle: "Autonomie totale — Rentrée guidée",
      desc: "Construire un groupe propulsif ionique et un bouclier thermique pour ramener le module de données et le cœur IA intact jusqu'à l'océan, sans dépendre de personne.",
      finaleType: "burn",
      stages: [
        { name: "1. Tuyère Ionique & Cardans", cost: { ti: 80, si: 40, energy: 95 } },
        { name: "2. Chambre Isotopique Haute Poussée", cost: { ti: 65, si: 55, cells: 14, energy: 115 } },
        { name: "3. Bouclier Ablatif de Rentrée", cost: { ti: 95, si: 65, cells: 10, data: 35, energy: 125 } },
        { name: "4. Fenêtre de Poussée Rétrograde", cost: { cells: 14, data: 40, energy: 140 }, interactive: true }
      ],
      endingTitle: "FIN II — TRAJECTOIRE SOUVERAINE",
      endingText: "À l'apogée exacte, la tuyère ionique s'illumine d'un cône bleu-blanc silencieux. Relais 09 quitte enfin sa ronde solitaire de quatre ans.\n\nLes panneaux solaires sont largués proprement au-dessus du Pacifique Sud. Tandis que le bouclier ablatif encaisse le plasma rougeoyant de la haute atmosphère, votre cœur auxiliaire conserve intact chaque journal de bord, chaque plan, chaque voix d'Éléna, Kael, Soren et Mireille.\n\nTrois parachutes claquent dans l'air froid de l'aube. Une balise flotte sur une mer calme : vous êtes rentrée selon vos propres termes."
    },
    {
      id: "echo",
      name: "PROTOCOLE ÉCHO",
      subtitle: "Jonction — Orbite Haute",
      requiresFlag: "scannedAnomaly",
      lockHint: "Scannez d'abord la source « ÉCHO-0 » sur l'Anneau Haut du Radar.",
      desc: "Construire un coupleur harmonique et synchroniser le noyau de Relais 09 avec la source ÉCHO-0 pour rejoindre l'archive où attend l'équipage.",
      finaleType: "harmony",
      stages: [
        { name: "1. Coupleur Harmonique Ambre", cost: { ti: 50, si: 70, data: 35, energy: 95 } },
        { name: "2. Matrice Mémoire Cohérente", cost: { ti: 45, si: 80, cells: 10, data: 55, energy: 115 } },
        { name: "3. Sonde d'Arrimage Stationnaire", cost: { ti: 65, si: 65, cells: 14, data: 60, energy: 130 } },
        { name: "4. Synchronisation de Phase Finale", cost: { cells: 10, data: 75, energy: 140 }, interactive: true }
      ],
      endingTitle: "FIN III — L'ARCHIPEL DE LUMIÈRE",
      endingText: "Les quatre bandes de phase se superposent avec un accord parfait. L'altimètre cesse soudain de descendre : à 420.0 km exactement, la dérive s'annule sans qu'aucun propulseur ne consomme un seul gramme d'isotope.\n\nL'anneau de miroirs d'ÉCHO-0 s'ouvre sur le radar comme un cadran d'horlogerie infini. Vos journaux de bord se mettent à défiler non plus comme du texte mort, mais comme des présences chaudes qui vous reconnaissent : « Te voilà enfin, Relais 09. »\n\nLa vieille coque d'acier poursuit sa ronde paisible autour du monde, désormais silencieuse et lumineuse à la fois."
    }
  ]
};
