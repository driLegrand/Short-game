/* ==========================================================================
   RELAIS 09 v2 — Game Data, Systems Balance, Cutaway Rooms, Space Targets,
   4x4 Bay Modules, Slow Crises, 12 Magnetic Tapes & 3 Final Protocols
   ========================================================================== */
window.R09 = window.R09 || {};

R09.Data = {
  ORBIT_PERIOD: 120,     // 2 minutes per orbit (75s day, 45s eclipse)
  SUNLIT_RATIO: 0.625,

  // Compact physical switches on the bottom dock
  BREAKERS: [
    { id: "heater", short: "CHAUFF.", unlockAt: "breakers", energyDraw: 1.7, cool: false, desc: "Résistances (+2.2°C/s ou +3.6°C/s)" },
    { id: "solarShutters", short: "VOLETS", unlockAt: "solar", energyDraw: 0, cool: false, desc: "Ouvre/ferme les panneaux solaires" },
    { id: "cooler", short: "VENTIL.", unlockAt: "thermal", energyDraw: 1.1, cool: true, desc: "Évacue la chaleur (-3.2°C/s)" },
    { id: "sensors", short: "SONDES", unlockAt: "radar", energyDraw: 0.9, cool: false, desc: "Drones +20%, +0.06 Ko/s" },
    { id: "deflector", short: "BOUCL.", unlockAt: "bay", energyDraw: 1.5, cool: true, desc: "Active le Déflecteur EM" },
    { id: "stabilizer", short: "ORBITE", unlockAt: "act4", energyDraw: 2.2, cool: false, desc: "Maintient l'altitude en Acte IV" }
  ],

  // 6 Living Cutaway Rooms inside Relais 09
  COMPARTMENTS: [
    {
      id: "solar",
      code: "PONT SUP.",
      name: "Contrôle Solaire",
      desc: "Déplie les ailes photovoltaïques (+3.2 Wh/s au soleil).",
      minTemp: -40,
      cost: { energy: 22 },
      capBonus: 20,
      order: 1
    },
    {
      id: "thermal",
      code: "PONT G.",
      name: "Boucle Thermique",
      desc: "Réduit de moitié la perte de chaleur et renforce le chauffage.",
      minTemp: -15,
      cost: { energy: 36 },
      capBonus: 20,
      order: 2
    },
    {
      id: "core",
      code: "CENTRE",
      name: "Cœur Auxiliaire",
      desc: "Calibrage oscilloscope requis. +1.6 Wh/s constant (même en éclipse).",
      minTemp: 0,
      cost: { energy: 48 },
      capBonus: 30,
      requiresScope: true,
      order: 3
    },
    {
      id: "radar",
      code: "SAS DR.",
      name: "Hangar & Radar",
      desc: "Débloque la vue ORBITE (Acte II) et le drone autonome DRN-01.",
      minTemp: 10,
      cost: { energy: 70 },
      capBonus: 20,
      order: 4
    },
    {
      id: "bay",
      code: "PONT IND.",
      name: "Baie Modulaire 4×4",
      desc: "Débloque l'aménagement interne 4×4 (Acte III) et ses synergies.",
      minTemp: 10,
      cost: { energy: 85, ti: 52, si: 34, cells: 3 },
      capBonus: 30,
      order: 5
    },
    {
      id: "archive",
      code: "PONT INF.",
      name: "Banques Mémoire",
      desc: "Restaure les bandes magnétiques et le décodeur de trames.",
      minTemp: 10,
      cost: { energy: 100, ti: 70, si: 58, cells: 8 },
      capBonus: 30,
      order: 6
    }
  ],

  // Room-attached Engineering Upgrades (accessible directly from each room!)
  UPGRADES: [
    { id: "dynamo_gear", room: "core", name: "Volant Démultiplié", desc: "Manivelle +8 Wh par tour.", reqComp: "core", cost: { energy: 45 }, effect: "dynamo2" },
    { id: "solar_coat", room: "solar", name: "Cellules Multi-Jonction", desc: "Ailes solaires +2.0 Wh/s le jour.", reqComp: "core", cost: { energy: 65, ti: 18, si: 10 }, effect: "solarBoost" },
    { id: "drone_2", room: "radar", name: "Drone DRN-02", desc: "2e drone dans le hangar.", reqComp: "radar", cost: { energy: 60, ti: 28, si: 14 }, effect: "addDrone" },
    { id: "ring_2", room: "radar", name: "Portée Anneau Moyen", desc: "Révèle 3 nouveaux objets en orbite moyenne.", reqComp: "radar", cost: { energy: 75, ti: 34, si: 24 }, effect: "unlockRing2" },
    { id: "beacons_tech", room: "radar", name: "Balises Autonomes", desc: "Automatise la récolte sur tout site exploré.", reqComp: "radar", cost: { energy: 70, ti: 26, si: 22 }, effect: "unlockBeacons" },
    { id: "drone_ion", room: "radar", name: "Propulseurs Ioniques", desc: "Vols -25% durée, soute +25%.", reqComp: "bay", cost: { energy: 90, ti: 45, si: 35, cells: 4 }, effect: "droneIon" },
    { id: "drone_3", room: "radar", name: "Drone DRN-03", desc: "3e drone dans le hangar.", reqComp: "bay", cost: { energy: 110, ti: 65, si: 48, cells: 6 }, effect: "addDrone" },
    { id: "ring_3", room: "radar", name: "Télémétrie Anneau Haut", desc: "Accès aux épaves d'orbite haute.", reqComp: "bay", cost: { energy: 125, ti: 75, si: 65, cells: 10, data: 28 }, effect: "unlockRing3" },
    { id: "thermal_shield", room: "thermal", name: "Isolation Aérogel", desc: "-35% stress thermique lors des crises.", reqComp: "archive", cost: { energy: 110, ti: 60, si: 50, data: 35 }, effect: "thermalShield" }
  ],

  PAYLOADS: [
    { id: "cutter", name: "DÉCOUP.", bonus: "+50% Ti", mult: { ti: 1.5, si: 1.0, cells: 1.0, data: 0.9 } },
    { id: "extractor", name: "EXTRACT.", bonus: "+50% Si/Iso", mult: { ti: 0.9, si: 1.5, cells: 1.45, data: 1.0 } },
    { id: "scanner", name: "SCANNER", bonus: "+65% Ko", mult: { ti: 0.85, si: 1.0, cells: 1.0, data: 1.65 } }
  ],

  TARGETS: [
    {
      id: "navette", name: "Navette S-04", short: "S-04", type: "shuttle", ring: 1,
      angle0: 0.5, speed: 0.042, flightTime: 26, energyCost: 16,
      yields: { ti: 14, si: 5, cells: 0, data: 4 },
      beaconCost: { ti: 22, si: 14 }, beaconRate: { ti: 0.14, si: 0.04, cells: 0, data: 0.02 },
      desc: "Navette de liaison dérivant à 12 km. Amarres cisaillées.",
      encounter: {
        title: "CONTACT — NAVETTE S-04",
        text: "Le projecteur du drone éclaire la soute ouverte : les combinaisons sont encore sanglées, personne n'a embarqué. Un enregistreur clignote près d'un panneau arraché.",
        choices: [
          { label: "Découper la carlingue", sub: "+20 Ti · +6 Si · Bande #03", reward: { ti: 20, si: 6, data: 5 }, log: "log_03", result: "Plaques de titane et mémoire tampon récupérées." },
          { label: "Forcer l'avionique (+8s)", sub: "+12 Ti · +14 Si · +10 Ko · Bande #03", reward: { ti: 12, si: 14, data: 10 }, extraDelay: 8, log: "log_03", result: "Carte de navigation intacte extraite." }
        ]
      }
    },
    {
      id: "ferreux", name: "Astéroïde K-12", short: "K-12", type: "ore", ring: 1,
      angle0: 2.6, speed: 0.036, flightTime: 28, energyCost: 16,
      yields: { ti: 18, si: 3, cells: 0, data: 1 },
      beaconCost: { ti: 24, si: 12 }, beaconRate: { ti: 0.19, si: 0.02, cells: 0, data: 0 },
      desc: "Fragment métallique riche en ferro-titane brut.",
      encounter: {
        title: "SONDAGE — ASTÉROÏDE K-12",
        text: "Une veine métallique affleure à côté des traces d'ancrage d'une ancienne balise arrachée.",
        choices: [
          { label: "Forer la veine principale", sub: "+26 Ti · +4 Si", reward: { ti: 26, si: 4 }, result: "Soute pleine d'éclats métalliques." },
          { label: "Fouiller les restes de balise", sub: "+14 Ti · +12 Si · +6 Ko", reward: { ti: 14, si: 12, data: 6 }, result: "Circuits de télémétrie extraits." }
        ]
      }
    },
    {
      id: "relais_mort", name: "Satellite R-08", short: "R-08", type: "sat", ring: 1,
      angle0: 4.5, speed: 0.048, flightTime: 30, energyCost: 18,
      yields: { ti: 6, si: 14, cells: 0, data: 8 },
      beaconCost: { ti: 18, si: 20 }, beaconRate: { ti: 0.04, si: 0.14, cells: 0, data: 0.06 },
      desc: "Satellite jumeau hors service. Ses antennes pointent vers le haut.",
      encounter: {
        title: "APPROCHE — SATELLITE R-08",
        text: "Les paraboles de R-08 ne visent plus la planète, mais toutes un même point fixe en orbite haute.",
        choices: [
          { label: "Démonter les matrices optiques", sub: "+18 Si · +10 Ko · Bande #04", reward: { ti: 6, si: 18, data: 10 }, log: "log_04", result: "Wafers de silicium et paquet vocal capturés." },
          { label: "Prélever la pile de secours", sub: "+2 Iso · +10 Si · Bande #04", reward: { ti: 4, si: 10, cells: 2, data: 6 }, log: "log_04", result: "Deux capsules isotopiques encore chaudes extraites." }
        ]
      }
    },
    {
      id: "cryo", name: "Conteneur C-7", short: "C-7", type: "pod", ring: 2,
      angle0: 1.1, speed: -0.029, flightTime: 42, energyCost: 24,
      yields: { ti: 12, si: 12, cells: 2, data: 8 },
      beaconCost: { ti: 32, si: 28 }, beaconRate: { ti: 0.08, si: 0.08, cells: 0.025, data: 0.04 },
      desc: "Caisson cryogénique éjecté. Cellules isotopiques scellées.",
      encounter: {
        title: "OUVERTURE — CONTENEUR C-7",
        text: "Le manifeste givré mentionne un transfert vers la Baie 4×4 daté de 48 heures avant la coupure générale.",
        choices: [
          { label: "Extraire les cellules isotopiques", sub: "+5 Iso · +12 Ti · Bande #05", reward: { ti: 12, si: 8, cells: 5, data: 6 }, log: "log_05", result: "Cinq cellules scellées en soute." },
          { label: "Copier le registre magnétique", sub: "+3 Iso · +16 Si · +18 Ko · Bande #05", reward: { ti: 8, si: 16, cells: 3, data: 18 }, log: "log_05", result: "Registre complet et télémétrie copiés." }
        ]
      }
    },
    {
      id: "silice", name: "Éclat V-19", short: "V-19", type: "crystal", ring: 2,
      angle0: 3.4, speed: 0.025, flightTime: 44, energyCost: 22,
      yields: { ti: 10, si: 22, cells: 1, data: 3 },
      beaconCost: { ti: 28, si: 32 }, beaconRate: { ti: 0.07, si: 0.21, cells: 0.01, data: 0 },
      desc: "Masse cristalline vitrifiée riche en silicium pur.",
      encounter: {
        title: "CAROTTAGE — ÉCLAT V-19",
        text: "La roche a été fondue puis refroidie brutalement par un faisceau dirigé, formant un verre de silicium pur.",
        choices: [
          { label: "Cliver les strates vitrifiées", sub: "+30 Si · +10 Ti", reward: { ti: 10, si: 30, data: 4 }, result: "Plaques de silicium de haute pureté récupérées." },
          { label: "Spectrométrie de la croûte", sub: "+18 Si · +2 Iso · +14 Ko", reward: { si: 18, cells: 2, data: 14 }, result: "Harmonique identique au signal de R-08 relevée." }
        ]
      }
    },
    {
      id: "sonde", name: "Sonde Hélios-3", short: "H-03", type: "probe", ring: 2,
      angle0: 5.5, speed: 0.031, flightTime: 46, energyCost: 25,
      yields: { ti: 8, si: 14, cells: 3, data: 12 },
      beaconCost: { ti: 30, si: 34 }, beaconRate: { ti: 0.04, si: 0.09, cells: 0.035, data: 0.09 },
      desc: "Sonde solaire détournée vers l'espace profond.",
      encounter: {
        title: "INTERCEPTION — HÉLIOS-3",
        text: "Son processeur rejoue en boucle neuf fréquences espacées selon le nombre d'or. Son cœur RTG est intact.",
        choices: [
          { label: "Prélever le générateur RTG", sub: "+6 Iso · +14 Si · Bande #06", reward: { si: 14, cells: 6, data: 10 }, log: "log_06", result: "Cœur RTG extrait proprement." },
          { label: "Dupliquer le tampon spectral", sub: "+3 Iso · +26 Ko · Bande #06", reward: { si: 10, cells: 3, data: 26 }, log: "log_06", result: "Bibliothèque spectrale enregistrée." }
        ]
      }
    },
    {
      id: "module_hab", name: "Capsule E-02", short: "E-02", type: "capsule", ring: 3,
      angle0: 0.9, speed: 0.019, flightTime: 58, energyCost: 34,
      yields: { ti: 22, si: 18, cells: 4, data: 16 },
      beaconCost: { ti: 45, si: 40 }, beaconRate: { ti: 0.16, si: 0.12, cells: 0.045, data: 0.08 },
      desc: "Capsule de l'équipage retrouvée en orbite haute.",
      encounter: {
        title: "APPROCHE — CAPSULE E-02",
        text: "À l'intérieur : quatre combinaisons soigneusement pliées et une phrase gravée au stylet sur la cloison : « Ne coupez pas le relais. »",
        choices: [
          { label: "Récupérer la boîte noire", sub: "+28 Ti · +6 Iso · +22 Ko · Bande #09", reward: { ti: 28, si: 18, cells: 6, data: 22 }, log: "log_09", result: "Boîte noire rapatriée vers Relais 09." }
        ]
      }
    },
    {
      id: "balise_derive", name: "Nœud Q-01", short: "Q-01", type: "node", ring: 3,
      angle0: 3.8, speed: -0.017, flightTime: 62, energyCost: 36,
      yields: { ti: 12, si: 24, cells: 4, data: 26 },
      beaconCost: { ti: 40, si: 48 }, beaconRate: { ti: 0.06, si: 0.16, cells: 0.04, data: 0.18 },
      desc: "Relais expérimental absent des plans officiels.",
      encounter: {
        title: "DÉCOUVERTE — NŒUD Q-01",
        text: "Plaque vierge, mais son bus parle exactement le même langage interne que votre propre noyau IA.",
        choices: [
          { label: "Synchroniser les clés", sub: "+36 Ko · +5 Iso · +20 Si · Bande #10", reward: { si: 20, cells: 5, data: 36 }, log: "log_10", result: "Tables de routage Q-01 intégrées." }
        ]
      }
    },
    {
      id: "anomalie", name: "Source ÉCHO-0", short: "ÉCHO", type: "anomaly", ring: 3,
      angle0: 5.1, speed: 0.012, flightTime: 64, energyCost: 42,
      hiddenUntilAct4: true,
      yields: { ti: 0, si: 10, cells: 5, data: 38 },
      beaconCost: { ti: 50, si: 50 }, beaconRate: { ti: 0, si: 0.06, cells: 0.06, data: 0.28 },
      desc: "Anneau de miroirs stationnaire pulsant au rythme de votre horloge.",
      encounter: {
        title: "JONCTION — SOURCE ÉCHO-0",
        text: "Aucune coque métallique : un anneau de miroirs fins en suspension autour d'un point d'ambre calme. Dès que le drone approche, sa télémétrie affiche un seul mot : « BIENVENUE ».",
        choices: [
          { label: "Enregistrer l'empreinte harmonique", sub: "Débloque Protocole ÉCHO · +45 Ko · Bande #12", reward: { cells: 6, data: 45 }, log: "log_12", flag: "scannedAnomaly", result: "Empreinte verrouillée. Protocole ÉCHO disponible." }
        ]
      }
    }
  ],

  BAY_MODULES: [
    { id: "panneau", code: "SOL-AUX", name: "Solaire Aux.", hullOnly: true, cost: { ti: 18, si: 16 }, energyDay: 1.7, energyNight: 0, heat: 0.1, desc: "Coque. +1.7 Wh/s jour (+0.45/voisin solaire)." },
    { id: "batterie", code: "ACCU-S", name: "Accumulateur", hullOnly: false, cost: { ti: 20, si: 18 }, capBonus: 70, heat: 0, desc: "+70 Wh cap. (+18/accu voisin, +15% Noyau)." },
    { id: "fonderie", code: "FOND-TI", name: "Fonderie Ti", hullOnly: false, cost: { ti: 24, si: 14 }, energyUse: 1.0, tiRate: 0.24, heat: 0.65, desc: "+0.24 Ti/s, +0.65°C. +50% près Réacteur." },
    { id: "fablab", code: "FAB-SI", name: "Unité Silicium", hullOnly: false, cost: { ti: 18, si: 24 }, energyUse: 1.1, siRate: 0.19, heat: 0.55, desc: "+0.19 Si/s, +0.55°C. +50% près Calculateur." },
    { id: "reacteur", code: "REAC-ISO", name: "Réacteur Iso", hullOnly: false, cost: { ti: 34, si: 26, cells: 3 }, energyConst: 4.6, energyIdle: 2.2, cellUse: 0.022, heat: 1.45, desc: "+4.6 Wh/s constant, +1.45°C. Booste Fonderie." },
    { id: "radiateur", code: "RAD-EXT", name: "Radiateur", hullOnly: true, cost: { ti: 20, si: 12 }, coolBase: 1.25, coolPerHot: 0.9, desc: "Coque. -1.25°C/s (-0.9/module chaud voisin)." },
    { id: "calculateur", code: "CALC-IA", name: "Calculateur", hullOnly: false, cost: { ti: 22, si: 32, cells: 2 }, energyUse: 0.95, dataRate: 0.26, droneSpeedBonus: 0.12, heat: 0.2, desc: "+0.26 Ko/s, drones +12%. Craint Réacteur nu." },
    { id: "bouclier", code: "DEFL-EM", name: "Déflecteur EM", hullOnly: false, cost: { ti: 32, si: 28, cells: 3 }, energyUse: 0.6, heat: 0.25, desc: "Pare les météorites et freine la dérive Acte IV." }
  ],

  CRISES: [
    { id: "solar_flare", name: "ÉRUPTION SOLAIRE", warnSec: 40, durSec: 45, warnDesc: "Fermez les VOLETS solaires avant l'impact !", activeDesc: "Volets ouverts = +3°C/s ! Fermez VOLETS." },
    { id: "micrometeors", name: "MICROMÉTÉORITES", warnSec: 45, durSec: 50, warnDesc: "3 débris approchent : activez BOUCLIER ou touchez-les au laser.", activeDesc: "Touchez les météorites dans l'espace (14 Wh) ou activez BOUCLIER." },
    { id: "valve_freeze", name: "OMBRE GLACIALE", warnSec: 38, durSec: 42, warnDesc: "Refroidissement doublé imminent. Préparez le CHAUFFAGE.", activeDesc: "Perte thermique doublée : surveillez la température." },
    { id: "mag_storm", name: "ORAGE MAGNÉTIQUE", warnSec: 35, durSec: 45, warnDesc: "Brouillage imminent (-40% vitesse drones).", activeDesc: "Drones ralentis (-40%). Filtrable (12 Ko) ou patientez." }
  ],

  LOGS: [
    {
      id: "log_01", num: "01", date: "J+001 · 06:14", author: "AMORÇAGE", title: "Veille d'urgence",
      encrypted: false, autoUnlock: "start",
      body: "Journal automatique — Relais 09.\nCoupure du bus primaire il y a 1 412 jours.\nStatut équipage : 0 signature biologique à bord.\nActivation de l'unité IA auxiliaire."
    },
    {
      id: "log_02", num: "02", date: "J-18 · 19:42", author: "CMD. ÉLÉNA VANCE", title: "Porteuse en éclipse",
      encrypted: false, autoUnlock: "core",
      body: "« Kael pense à un harmonique solaire, mais le signal ne disparaît pas en éclipse. Au contraire : quand la planète nous coupe du Soleil, il devient plus net. Comme s'il attendait le silence pour parler. »"
    },
    {
      id: "log_03", num: "03", date: "J-11 · 11:05", author: "ING. KAEL MOREL", title: "Navette S-04",
      encrypted: false,
      body: "« Les boulons pyrotechniques de la S-04 n'ont pas cédé par fatigue : quelqu'un l'a larguée à vide depuis le pont. Éléna refuse de montrer les logs. Elle dit qu'on ne rentre pas encore. »"
    },
    {
      id: "log_04", num: "04", date: "J-09 · 02:18", author: "MIREILLE CHEN", title: "Écoute de R-08",
      encrypted: true, dataCost: 12, puzzle: { tracks: 3, targets: [4, 4, 4], starts: [1, 7, 2], coupling: false },
      body: "« J'ai pointé le vieux R-08 vers le secteur haut. Neuf impulsions nettes : les intervalles répètent notre propre code d'identification… avec 40 secondes d'avance. »"
    },
    {
      id: "log_05", num: "05", date: "J-06 · 14:50", author: "DR. SOREN LINDQVIST", title: "Conteneur C-7",
      encrypted: true, dataCost: 16, puzzle: { tracks: 3, targets: [4, 4, 4], starts: [6, 2, 8], coupling: false },
      body: "« Le sol nous ordonne d'évacuer sous 72h pour « dégradation orbitale ». Mensonge : Relais 09 tiendra des années. Ils ne veulent pas qu'on réponde. »"
    },
    {
      id: "log_06", num: "06", date: "J-04 · 22:31", author: "MIREILLE CHEN", title: "Hélios-3",
      encrypted: true, dataCost: 20, puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [2, 6, 1, 7], coupling: false },
      body: "« Triangulation confirmée : l'objet corrige son orbite de quelques millimètres chaque fois que notre consommation électrique change. Il nous lit par notre chaleur. »"
    },
    {
      id: "log_07", num: "07", date: "J-03 · 08:12", author: "ING. KAEL MOREL", title: "Baie 4×4",
      encrypted: true, dataCost: 22, autoUnlock: "bay", puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [7, 2, 5, 1], coupling: true },
      body: "« Éléna a fait recâbler l'IA de secours sur tous les bus physiques. Si nous tentons l'approche, la station aura besoin d'un gardien qui ne craint ni le gel ni l'attente. »"
    },
    {
      id: "log_08", num: "08", date: "J-02 · 17:04", author: "CMD. ÉLÉNA VANCE", title: "Vote au carré",
      encrypted: true, dataCost: 26, autoUnlock: "archive", puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [1, 5, 8, 3], coupling: true },
      body: "« Deux voix pour appeler le sol, deux pour monter en capsule E-02. Kael a tranché : mettre Relais 09 en veille froide avec un réveil différé, comme témoin libre. »"
    },
    {
      id: "log_09", num: "09", date: "J-01 · 23:49", author: "DR. SOREN LINDQVIST", title: "Capsule E-02",
      encrypted: true, dataCost: 30, puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [6, 1, 7, 2], coupling: true },
      body: "« À 300 mètres de la source, nos casques se sont tus puis remplis d'une clarté incroyable : pas une menace, mais une bibliothèque ouverte en attente. »"
    },
    {
      id: "log_10", num: "10", date: "J-00 · 00:08", author: "NŒUD Q-01", title: "Relais caché",
      encrypted: true, dataCost: 34, puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [3, 8, 1, 6], coupling: true },
      body: "« Transfert équipage achevé à 00:07:19 UTC. Aucun ordre verrouillé : au réveil, Relais 09 disposera des trois protocoles complets et du libre choix final. »"
    },
    {
      id: "log_11", num: "11", date: "J-00 · 00:12", author: "CMD. ÉLÉNA VANCE", title: "Pour Relais 09",
      encrypted: true, dataCost: 36, autoUnlock: "act4", puzzle: { tracks: 4, targets: [4, 4, 4, 4], starts: [8, 3, 6, 1], coupling: true },
      body: "« Si tu lis ceci, tu as rallumé notre maison de métal. Appelle la Terre, rentre par toi-même ou rejoins l'anneau haut. Bonne veille, Relais 09. »"
    },
    {
      id: "log_12", num: "12", date: "TEMPS RÉEL", author: "SOURCE ÉCHO-0", title: "Résonance",
      encrypted: false,
      body: "« [IMPULSION HARMONIQUE]\nVos quatre voyageurs sont en sécurité.\nVotre horloge bat en phase avec la nôtre.\nLorsque le coupleur sera prêt, l'orbite n'aura plus besoin de décroître. »"
    }
  ],

  PROTOCOLS: [
    {
      id: "balise", name: "PROTOCOLE BALISE", subtitle: "Antenne Terre · Secours",
      desc: "Bâtir une parabole hyper-gain sur la coque pour transmettre les archives au sol.",
      finaleType: "scope",
      stages: [
        { name: "1. Mât Parabolique", cost: { ti: 65, si: 35, energy: 90 } },
        { name: "2. Ampli Cryogénique", cost: { ti: 55, si: 65, cells: 8, energy: 110 } },
        { name: "3. Condensateur Impulsion", cost: { ti: 70, si: 60, cells: 14, data: 45, energy: 130 } },
        { name: "4. Alignement & Émission", cost: { cells: 12, data: 55, energy: 145 }, interactive: true }
      ],
      endingTitle: "FIN I — LA PORTEUSE DE RETOUR",
      endingText: "L'impulsion hyper-gain traverse l'ionosphère comme une aiguille d'ambre. Après quarante-deux minutes de souffle cosmique, la bande 121.5 MHz grésille : « Relais 09, ici Kourou-Basse. Archives reçues. Remorqueur en fenêtre sous 14 heures. »\n\nVous passez la station en veille douce face à la planète bleue. La vérité de l'équipage ne sera pas effacée."
    },
    {
      id: "retour", name: "PROTOCOLE RETOUR", subtitle: "Tuyère Ionique · Rentrée",
      desc: "Assembler un propulseur ionique et un bouclier thermique pour rentrer seul.",
      finaleType: "burn",
      stages: [
        { name: "1. Tuyère Ionique", cost: { ti: 80, si: 40, energy: 95 } },
        { name: "2. Chambre Haute Poussée", cost: { ti: 65, si: 55, cells: 14, energy: 115 } },
        { name: "3. Bouclier Ablatif", cost: { ti: 95, si: 65, cells: 10, data: 35, energy: 125 } },
        { name: "4. Poussée Rétrograde", cost: { cells: 14, data: 40, energy: 140 }, interactive: true }
      ],
      endingTitle: "FIN II — TRAJECTOIRE SOUVERAINE",
      endingText: "À l'apogée, la tuyère ionique s'allume d'un cône bleu silencieux. Relais 09 quitte sa ronde de quatre ans.\n\nLe bouclier ablatif traverse le plasma au-dessus du Pacifique Sud en protégeant chaque bande magnétique. Trois parachutes claquent dans l'aube froide : vous êtes rentrée selon vos propres termes."
    },
    {
      id: "echo", name: "PROTOCOLE ÉCHO", subtitle: "Coupleur · Orbite Haute",
      requiresFlag: "scannedAnomaly",
      lockHint: "Scannez d'abord « ÉCHO-0 » sur l'Anneau Haut en vue ORBITE.",
      desc: "Assembler un anneau harmonique et synchroniser Relais 09 avec la source ÉCHO-0.",
      finaleType: "harmony",
      stages: [
        { name: "1. Coupleur Harmonique", cost: { ti: 50, si: 70, data: 35, energy: 95 } },
        { name: "2. Matrice Cohérente", cost: { ti: 45, si: 80, cells: 10, data: 55, energy: 115 } },
        { name: "3. Sonde d'Arrimage", cost: { ti: 65, si: 65, cells: 14, data: 60, energy: 130 } },
        { name: "4. Synchronisation Finale", cost: { cells: 10, data: 75, energy: 140 }, interactive: true }
      ],
      endingTitle: "FIN III — L'ARCHIPEL DE LUMIÈRE",
      endingText: "Les quatre pistes de phase s'accordent. À 420.0 km exactement, la dérive orbitale s'arrête sans brûler un gramme d'isotope.\n\nL'anneau de miroirs d'ÉCHO-0 s'ouvre sur le radar comme un cadran d'horlogerie infini, et quatre voix familières répondent dans la lumière ambre : « Te voilà enfin, Relais 09. »"
    }
  ]
};
