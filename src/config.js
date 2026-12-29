export const BOARD_RADIUS = 6;        // 127 hexagones (13 de diamètre)
export const HEX_R = 1.0;             // Rayon extérieur d'un hexagone
export const HEX_APOTHEM = HEX_R * Math.sqrt(3) / 2; // ~0.866025
export const HEX_STEP = HEX_APOTHEM * 2;             // ~1.73205 (distance entre centres voisins)

export const HALF_LEVEL_H = 0.24;     // 1 demi-bloc = 0.24 unités
export const FULL_LEVEL_H = HALF_LEVEL_H * 2; // 1 grand bloc = 0.48 unités
export const BOARD_TOP_Y = 0.0;       // Surface du plateau de base
export const TILE_DECK_Y = 0.12;      // Hauteur du fond de piste texturé au-dessus de la base d'une tuile
export const BALL_R = 0.135;          // Rayon d'une bille
export const TRACK_OFFSET_Y = TILE_DECK_Y + BALL_R; // Centre de la bille posé exactement sur le fond de piste (0.255)

export const GRAVITY = 14.5;          // Accélération gravitationnelle (échelle visuelle 3D)
export const ROLL_INERTIA = 5 / 7;    // Facteur d'inertie d'une sphère pleine roulant sans glisser (2/5 mR²)
// Valeurs physiques réelles (bille acier 12,7 mm sur piste ABS en V + étude Rod Cross, The Physics Teacher déc. 2025) :
export const C_RR = 0.016;            // Coefficient sans dimension de résistance au roulement acier/ABS en rainure
export const MU_CURVE = 0.050;        // Frottement de paroi latérale en virage et spirale (N_c = m·v²·κ)
export const AIR_DRAG = 0.004;        // Traînée aérodynamique réelle sphère acier (Cd ≈ 0,47)
export const JOINT_KEEP = 0.985;      // 1,5 % de perte sur micro-raccord tuile/rail (+ projection exacte cos Δθ)
export const START_LAUNCH_SPEED = 0.65; // Libération douce gravitaire des 3 billes du bloc Départ

export const MARBLE_COLORS = [
  0xd8dee9, // Argent chromé
  0xe11d48, // Rouge rubis
  0x2563eb, // Bleu cobalt
  0x16a34a, // Vert émeraude
  0xf59e0b, // Or ambré
  0x9333ea  // Violet
];

export const COLORS = {
  boardBase: 0xe6ebf0,
  boardHex: 0xf4f7fa,
  boardHexAlt: 0xeaf0f5,
  boardRim: 0xcbd5e1,
  tileWhite: 0xf8fafc,
  tileGroove: 0x94a3b8,
  accentGreen: 0x6dc21d,
  accentGreenDark: 0x4d8f11,
  blockFull: 0xdce4ee,
  blockFullSeam: 0x64748b,
  blockHalf: 0x334155,
  blockHalfSeam: 0x94a3b8,
  railMetal: 0x94a3b8,
  railSilver: 0xcbd5e1,
  magnetRed: 0xdc2626,
  bridgeAmber: 0xd97706,
  ziplineCyan: 0x0284c7,
  pillarClear: 0xcbd5e1
};

// Catalogue complet des pièces (Starter + Obstacle) avec icônes SVG dédiées
export const PIECE_CATALOG = [
  // --- Tuiles de base ---
  {
    id: 'start', name: 'Départ', cat: 'base', icon: 'assets/icons/icon_start.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 2, 4],
    hint: 'Bloc Départ unique : libère simultanément jusqu\'à 3 billes sur ses 3 sorties (120°).'
  },
  {
    id: 'finish', name: 'Arrivée', cat: 'base', icon: 'assets/icons/icon_finish.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 1, 2, 3, 4, 5],
    hint: 'Arène d\'arrivée unique : accueille toutes les billes de toutes les branches depuis les 6 côtés.'
  },
  {
    id: 'straight', name: 'Ligne droite', cat: 'base', icon: 'assets/icons/icon_straight.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 3],
    hint: 'Piste rectiligne reliant 2 côtés opposés.'
  },
  {
    id: 'curve_60', name: 'Virage 60°', cat: 'base', icon: 'assets/icons/icon_curve_60.svg', kind: 'tile',
    heightHalf: 1, ports: [1, 3],
    hint: 'Courbe douce de 60° permettant une bonne vitesse.'
  },
  {
    id: 'curve_120', name: 'Virage 120°', cat: 'base', icon: 'assets/icons/icon_curve_120.svg', kind: 'tile',
    heightHalf: 1, ports: [2, 3],
    hint: 'Virage serré : attention au déraillement si la bille arrive trop vite !'
  },
  {
    id: 'curve_double', name: 'Double virage', cat: 'base', icon: 'assets/icons/icon_curve_double.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 2, 3, 5],
    hint: 'Deux virages doux 60° indépendants côte à côte.'
  },
  {
    id: 'cross', name: 'Croisement', cat: 'base', icon: 'assets/icons/icon_cross.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 1, 2, 3, 4, 5],
    hint: 'Croisement 3 axes en étoile.'
  },
  {
    id: 'merge', name: '3-en-1', cat: 'base', icon: 'assets/icons/icon_merge.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 2, 3, 4],
    hint: 'Converge jusqu\'à 3 entrées vers une sortie unique.'
  },
  {
    id: 'switch', name: 'Aiguillage', cat: 'base', icon: 'assets/icons/icon_switch.svg', kind: 'tile',
    heightHalf: 1, ports: [1, 3, 5],
    hint: 'Alterne automatiquement entre sortie gauche et droite à chaque bille.'
  },
  {
    id: 'freefall', name: 'Chute libre', cat: 'base', icon: 'assets/icons/icon_freefall.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 3],
    hint: 'Fait tomber la bille verticalement sur une tuile située dessous.'
  },
  {
    id: 'vortex', name: 'Vortex', cat: 'base', icon: 'assets/icons/icon_vortex.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 3],
    hint: 'Entonnoir GraviTrax (2 entrées opposées inclinées) : fait tourbillonner la bille avant de la lâcher verticalement par le trou central (à poser sur une dalle transparente).'
  },
  {
    id: 'splash', name: 'Splash', cat: 'base', icon: 'assets/icons/icon_splash.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 2, 4],
    hint: 'Une bille arrivant du dessus libère 3 billes simultanément dans 3 directions.'
  },

  // --- Blocs & Rails ---
  {
    id: 'block_full', name: 'Grand bloc', cat: 'structure', icon: 'assets/icons/icon_block_full.svg', kind: 'block',
    heightHalf: 2, ports: [],
    hint: 'Ajoute +1 niveau. Posé sur une tuile, crée un pilier ajouré pour empiler.'
  },
  {
    id: 'block_half', name: 'Demi-bloc', cat: 'structure', icon: 'assets/icons/icon_block_half.svg', kind: 'block',
    heightHalf: 1, ports: [],
    hint: 'Ajoute +0,5 niveau pour affiner les pentes.'
  },
  {
    id: 'platform_small', name: 'Dalle transp.', cat: 'structure', icon: 'assets/icons/icon_platform_small.svg', kind: 'platform',
    heightHalf: 1, ports: [],
    hint: 'Dalle transparente en hauteur (1 hex) permettant de construire au-dessus d\'un circuit.'
  },
  {
    id: 'platform_large', name: 'Plateau 7 hex', cat: 'structure', icon: 'assets/icons/icon_platform_large.svg', kind: 'platform',
    heightHalf: 1, ports: [], isMultiHex: true,
    hint: 'Plateau transparent GraviTrax (7 hex) pour créer un étage complet au-dessus du circuit.'
  },
  {
    id: 'rail', name: 'Rail auto', cat: 'structure', icon: 'assets/icons/icon_rail.svg', kind: 'connector',
    maxDist: 4, minDist: 1,
    hint: 'Cliquez sur la tuile de départ puis sur une tuile alignée (1 à 4 hexagones).'
  },
  {
    id: 'zipline', name: 'Tyrolienne', cat: 'structure', icon: 'assets/icons/icon_zipline.svg', kind: 'connector',
    badge: 'Obstacle', maxDist: 5, minDist: 2,
    hint: 'Cliquez sur une tuile haute puis une tuile plus basse alignée (2 à 5 hexagones).'
  },

  // --- Pièces d'action ---
  {
    id: 'cannon', name: 'Canon magn.', cat: 'action', icon: 'assets/icons/icon_cannon.svg', kind: 'tile',
    heightHalf: 1, ports: [0, 3],
    hint: 'Propulse une bille à haute vitesse grâce à l\'impact magnétique.'
  },
  {
    id: 'bridge', name: 'Pont', cat: 'action', icon: 'assets/icons/icon_bridge.svg', kind: 'tile',
    badge: 'Obstacle', heightHalf: 1, ports: [3],
    hint: 'Bloc Pont GraviTrax (contrepoids 2 billes) : orientez-le vers une tuile alignée (2 ou 3 hex, même niveau ou plus basse). La bille déplie le pont vert en roulant !'
  },
  {
    id: 'trampoline', name: 'Trampoline', cat: 'action', icon: 'assets/icons/icon_trampoline.svg', kind: 'tile',
    badge: 'Obstacle', heightHalf: 1, ports: [3],
    hint: 'Fait rebondir la bille en parabole par-dessus 1 hexagone (arc vert aperçu).'
  },
  {
    id: 'spiral', name: 'Spirale', cat: 'action', icon: 'assets/icons/icon_spiral.svg', kind: 'tile',
    badge: 'Obstacle', heightHalf: 5, ports: [0, 3],
    portHeightHalf: { 3: 4, 0: 0 },
    hint: 'Descente hélicoïdale sur 2 niveaux : entrée en haut (arrière), sortie en bas (avant).'
  },
  {
    id: 'transfer', name: 'Transfert', cat: 'action', icon: 'assets/icons/icon_transfer.svg', kind: 'tile',
    badge: 'Obstacle', heightHalf: 1, ports: [0, 3],
    hint: 'Berceau basculant GraviTrax : capte la bille, bascule en arc et la transmet au suivant (empilable en série).'
  },

  // --- Outils ---
  {
    id: 'move_tool', name: 'Déplacer', cat: 'tools', icon: 'assets/icons/icon_move_tool.svg', kind: 'tool',
    hint: 'Cliquez sur une pièce pour la saisir, puis cliquez où la reposer (R pour pivoter, Échap pour annuler).'
  },
  {
    id: 'rotate_tool', name: 'Tourner tuile', cat: 'tools', icon: 'assets/icons/icon_rotate_tool.svg', kind: 'tool',
    hint: 'Cliquez sur une tuile posée pour la faire pivoter de 60° (ou utilisez E au survol).'
  },
  {
    id: 'delete_tool', name: 'Supprimer', cat: 'tools', icon: 'assets/icons/icon_delete_tool.svg', kind: 'tool', danger: true,
    hint: 'Cliquez sur un bloc, une tuile ou un rail pour le retirer (ou Suppr au survol).'
  },
  {
    id: 'clear_all', name: 'Tout vider', cat: 'tools', icon: 'assets/icons/icon_clear_all.svg', kind: 'action_btn', danger: true,
    hint: 'Efface l\'ensemble du plateau.'
  }
];

export const PIECE_BY_ID = Object.fromEntries(PIECE_CATALOG.map(p => [p.id, p]));
