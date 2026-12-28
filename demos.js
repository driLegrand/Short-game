// 3 circuits de démonstration complets, esthétiques et validés physiquement à 100 %
// Chaque circuit démarre d'un bloc Départ unique libérant 3 billes simultanément (120°).

function stack(world, q, r, fullBlocks, halfBlocks = 0) {
  for (let i = 0; i < fullBlocks; i++) world.addItem('block_full', q, r);
  for (let i = 0; i < halfBlocks; i++) world.addItem('block_half', q, r);
}

export function loadDemo(world, name) {
  world.clear();
  if (name === 'empty') return;

  if (name === 'starter') {
    buildStarterDemo(world);
  } else if (name === 'obstacle') {
    buildObstacleDemo(world);
  } else if (name === 'physics') {
    buildPhysicsDemo(world);
  }
}

// Démo 1 : Starter — « La Cathédrale » (1 Départ central 3 billes -> 5 billes à l'arrivée)
function buildStarterDemo(world) {
  // Tour centrale du bloc Départ unique à hauteur 4 blocs (sorties 0, 2, 4)
  stack(world, 0, -1, 4);
  const start = world.addItem('start', 0, -1, 0, { ballCount: 'auto' });

  // --- Branche Est (port 0) : Canon magnétique -> Montée sur Plateau transparent 7 hex -> Vortex -> Splash -> 3 Arrivées ---
  stack(world, 2, -1, 2);
  const cA1 = world.addItem('curve_60', 2, -1, 0); // entrée 3, sortie 1
  world.addConnector('rail', start.id, cA1.id);

  stack(world, 2, 1, 1);
  const cannon = world.addItem('cannon', 2, 1, 1); // rot 1 : entrée 4, sortie 1
  world.addConnector('rail', cA1.id, cannon.id);

  const splash = world.addItem('splash', 2, 3, 1); // rot 1 : sorties 1, 3, 5
  world.addItem('platform_large', 2, 3, 0, { forcedBaseHalf: 3 }); // Plateau transparent 7 hex à Niv. 1.5
  const vortex = world.addItem('vortex', 2, 3, 0); // Repose sur le plateau transparent à Niv. 2
  world.addConnector('rail', cannon.id, vortex.id);

  // 3 sorties du Splash (dont 1 passe sous le plateau transparent !)
  const finA1 = world.addItem('finish', 2, 4, 0, { forcedBaseHalf: 0 });
  const finA2 = world.addItem('finish', 0, 3, 0);
  const finA3 = world.addItem('finish', 4, 1, 0);
  world.addConnector('rail', splash.id, finA1.id);
  world.addConnector('rail', splash.id, finA2.id);
  world.addConnector('rail', splash.id, finA3.id);

  // --- Branche Sud-Ouest (port 2) : Chute libre sur dalle transparente -> Courbe dessous -> Aiguillage -> Arrivées ---
  stack(world, -2, 1, 0, 1);
  const cB_low = world.addItem('curve_60', -2, 1, 0); // Niv. 0.5 -> pente douce vers l'aiguillage
  world.addItem('platform_small', -2, 1, 0, { forcedBaseHalf: 4 }); // Dalle transparente à Niv. 2
  const ffB = world.addItem('freefall', -2, 1, 2); // Chute libre à Niv. 2.5
  world.addConnector('rail', start.id, ffB.id);

  const swB = world.addItem('switch', -2, 3, 1); // Aiguillage alternant vers 2 arrivées
  world.addConnector('rail', cB_low.id, swB.id);
  const finB1 = world.addItem('finish', -4, 5, 0);
  world.addConnector('rail', swB.id, finB1.id);
  world.addConnector('rail', swB.id, finA2.id); // Convergence vers la même arrivée centrale

  // --- Branche Nord-Ouest (port 4) : Grande boucle panoramique descendante -> Arrivée ---
  stack(world, 0, -3, 2, 1);
  const cC1 = world.addItem('curve_60', 0, -3, 0); // entrée 1, sortie 3
  world.addConnector('rail', start.id, cC1.id);

  stack(world, -2, -3, 1, 1);
  const cC2 = world.addItem('curve_60', -2, -3, 5); // entrée 0, sortie 2
  world.addConnector('rail', cC1.id, cC2.id);

  stack(world, -4, -1, 0, 1);
  const cC3 = world.addItem('curve_60', -4, -1, 4); // entrée 5, sortie 1
  world.addConnector('rail', cC2.id, cC3.id);

  const finC = world.addItem('finish', -4, 2, 0);
  world.addConnector('rail', cC3.id, finC.id);
}

// Démo 2 : Obstacle — « L'Arène Obstacle » (1 Départ 3 billes -> Spirale, Transferts, Ponts, Tyrolienne, Trampoline & Plateau 7 hex)
function buildObstacleDemo(world) {
  // Bloc Départ unique surélevé à 4,5 blocs (sorties 0, 2, 4)
  stack(world, -1, 0, 4, 1);
  const start = world.addItem('start', -1, 0, 0, { ballCount: 'auto' });

  // --- Branche Est (port 0) : Spirale 2 tours -> Chaîne de 2 Transferts -> Pont articulé -> Arrivée ---
  stack(world, 1, 0, 2);
  const spiral = world.addItem('spiral', 1, 0, 0);
  world.addConnector('rail', start.id, spiral.id);

  stack(world, 2, 0, 2);
  world.addItem('transfer', 2, 0, 0);
  stack(world, 3, 0, 2);
  const tr2 = world.addItem('transfer', 3, 0, 0);

  stack(world, 5, 0, 1, 1);
  const cA2 = world.addItem('curve_60', 5, 0, 0);
  world.addConnector('bridge', tr2.id, cA2.id);

  const finA = world.addItem('finish', 5, 1, 0);
  world.addConnector('rail', cA2.id, finA.id);

  // --- Branche Sud-Ouest (port 2) : Grande Tyrolienne (3 hex) -> Virage -> Trampoline -> Saut parabolique -> Arrivée ---
  stack(world, -3, 2, 3);
  const cB2a = world.addItem('curve_60', -3, 2, 4); // entrée 5, sortie 1
  world.addConnector('rail', start.id, cB2a.id);

  stack(world, -3, 5, 0, 1);
  const cB2b = world.addItem('curve_60', -3, 5, 3); // entrée 4, sortie 0
  world.addConnector('zipline', cB2a.id, cB2b.id);

  const tramp = world.addItem('trampoline', -2, 5, 0); // saut vers +X par-dessus (-1, 5)
  world.addConnector('rail', cB2b.id, tramp.id);

  world.addItem('finish', 0, 5, 0); // Réception du saut parabolique à 2 hexagones

  // --- Branche Nord-Ouest (port 4) : Pont articulé -> Vortex sur Plateau transparent 7 hex -> Arrivée dessous ---
  stack(world, -1, -2, 3);
  const cC2a = world.addItem('curve_60', -1, -2, 4); // entrée 1, sortie 5
  world.addConnector('rail', start.id, cC2a.id);

  world.addItem('finish', 1, -4, 0, { forcedBaseHalf: 0 });
  world.addItem('platform_large', 1, -4, 0, { forcedBaseHalf: 4 }); // Plateau transparent 7 hex à Niv. 2
  const vorC = world.addItem('vortex', 1, -4, 0);
  world.addConnector('bridge', cC2a.id, vorC.id);
}

// Démo 3 : Défi Physique — « Laboratoire Gravité » (1 Départ central 3 billes -> 3 expériences physiques fluides)
function buildPhysicsDemo(world) {
  stack(world, 0, 0, 4);
  const start = world.addItem('start', 0, 0, 0, { ballCount: 'auto' });

  // --- Expérience Est (port 0) : Canon magnétique propulsant la bille +2 blocs plus haut dans un Vortex sur dalle transparente ---
  stack(world, 2, 0, 1);
  const cannon = world.addItem('cannon', 2, 0, 0);
  world.addConnector('rail', start.id, cannon.id);

  world.addItem('finish', 5, 0, 0, { forcedBaseHalf: 0 });
  world.addItem('platform_small', 5, 0, 0, { forcedBaseHalf: 5 }); // Dalle transparente à Niv. 2.5
  const vorA = world.addItem('vortex', 5, 0, 0); // Niv. 3 (+2 blocs au-dessus du canon !)
  world.addConnector('rail', cannon.id, vorA.id);

  // --- Expérience Sud-Ouest (port 2) : Saut parabolique calibré du Trampoline vers une piste surélevée ---
  stack(world, -2, 2, 3);
  const c3B = world.addItem('curve_60', -2, 2, 4);
  world.addConnector('rail', start.id, c3B.id);

  stack(world, -2, 3, 2, 1);
  const tr3 = world.addItem('trampoline', -2, 3, 1); // Saut dir 1 par-dessus (-2, 4)
  world.addConnector('rail', c3B.id, tr3.id);

  stack(world, -2, 5, 2);
  const catch3 = world.addItem('straight', -2, 5, 1); // Réception en plein vol à Niv. 2 !
  stack(world, -2, 6, 1);
  const fin3B = world.addItem('finish', -2, 6, 0);
  world.addConnector('rail', catch3.id, fin3B.id);

  // --- Expérience Nord-Ouest (port 4) : Chute libre verticale à travers un Plateau transparent 7 hex -> Courbe -> Arrivée ---
  stack(world, 0, -2, 0, 1);
  const c3C_low = world.addItem('curve_60', 0, -2, 1);
  world.addItem('platform_large', 0, -2, 0, { forcedBaseHalf: 5 }); // Plateau transparent 7 hex à Niv. 2.5
  const ff3 = world.addItem('freefall', 0, -2, 1); // Chute libre à Niv. 3
  world.addConnector('rail', start.id, ff3.id);

  const fin3C = world.addItem('finish', -2, 0, 0);
  const fin3C_alt = world.addItem('finish', 0, -4, 0);
  world.addConnector('rail', c3C_low.id, fin3C.id);
  world.addConnector('rail', c3C_low.id, fin3C_alt.id);
}
