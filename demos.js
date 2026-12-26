// Circuits de démonstration pré-construits (validés géométriquement)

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

// Démo 1 : Starter Classique (Départ -> Canon -> Montée -> Vortex -> Splash -> 3 branches + Aiguillage -> Arrivées)
function buildStarterDemo(world) {
  // Départ haut à (-4, 0), sortie dir 0 (+X)
  stack(world, -4, 0, 3);
  const start = world.addItem('start', -4, 0, 0, { ballCount: 1 });

  // Descente vers virage 60° à (-1, 0) : entre par 3, sort par 1 (60°)
  stack(world, -1, 0, 1);
  const c1 = world.addItem('curve_60', -1, 0, 0);
  world.addConnector('rail', start.id, c1.id);

  // Canon magnétique à (-1, 2) orienté vers dir 1 (rot=1 -> entrée 4, sortie 1)
  stack(world, -1, 2, 1);
  const cannon = world.addItem('cannon', -1, 2, 1);
  world.addConnector('rail', c1.id, cannon.id);

  // Rampe MONTANTE grâce à l'impulsion du canon ! Vers un Vortex posé sur un PLATEAU TRANSPARENT (7 hex) au-dessus du Splash !
  const splash = world.addItem('splash', -1, 4, 0); // Sorties vers 0, 2, 4
  world.addItem('platform_large', -1, 4, 0, { forcedBaseHalf: 3 }); // Plateau transparent 7 hex à Niv. 1.5 !
  const vortex = world.addItem('vortex', -1, 4, 0); // Repose sur le plateau transparent à Niv. 2 (baseHalf=4)
  world.addConnector('rail', cannon.id, vortex.id);

  // Branche 1 du Splash (dir 0 -> (+1, 4)) -> Aiguillage (rot=0 : entrée 3, sorties 1 et 5)
  const sw = world.addItem('switch', 1, 4, 0);
  world.addConnector('rail', splash.id, sw.id);

  // Sorties de l'aiguillage vers deux Arrivées
  const finA = world.addItem('finish', 1, 5, 0);
  const finB = world.addItem('finish', 2, 3, 0);
  world.addConnector('rail', sw.id, finA.id);
  world.addConnector('rail', sw.id, finB.id);

  // Branche 2 du Splash (dir 2 -> (-3, 6)) -> Arrivée directe
  const finC = world.addItem('finish', -3, 6, 0);
  world.addConnector('rail', splash.id, finC.id);

  // Branche 3 du Splash (passe SOUS le plateau transparent en (-1, 3) !) -> Virage vers Arrivée
  const curveBack = world.addItem('curve_60', -1, 3, 4, { forcedBaseHalf: 0 }); // rot 4 : local 3->1, local 1->5. Wait: entrée dir 1 -> local (1-4+6)%6 = 3, sortie local 1 -> world (1+4)%6 = 5!
  world.addConnector('rail', splash.id, curveBack.id);

  const finD = world.addItem('finish', 1, 1, 0);
  world.addConnector('rail', curveBack.id, finD.id);
}

// Démo 2 : Parcours Obstacle (Spirale -> Transferts en chaîne -> Pont -> Tyrolienne -> Trampoline -> Arrivée)
function buildObstacleDemo(world) {
  // Départ très haut à (-5, 0) (niveau 4.5 = 9 demi-blocs)
  stack(world, -5, 0, 4, 1);
  const start = world.addItem('start', -5, 0, 0, { ballCount: 1 });

  // Spirale à (-3, 0) posée sur 2 grands blocs (baseHalf=4, entrée haut à baseHalf+4=8, sortie bas à 4)
  stack(world, -3, 0, 2);
  const spiral = world.addItem('spiral', -3, 0, 0);
  world.addConnector('rail', start.id, spiral.id);

  // Chaîne de 2 Transferts à (-2, 0) et (-1, 0) à hauteur 2 grands blocs (baseHalf=4)
  stack(world, -2, 0, 2);
  const tr1 = world.addItem('transfer', -2, 0, 0);
  stack(world, -1, 0, 2);
  const tr2 = world.addItem('transfer', -1, 0, 0);

  // Pont articulé (Obstacle) de (-1, 0) à (1, 0) (distance 2 hex)
  stack(world, 1, 0, 2);
  const curveTop = world.addItem('curve_60', 1, 0, 0); // entrée 3, sortie 1 (60°)
  world.addConnector('bridge', tr2.id, curveTop.id);

  // Tyrolienne (Obstacle) de (1, 0) [haut] à (1, 3) [bas] (distance 3 hex en dir 1)
  stack(world, 1, 3, 0, 1);
  const curveLow = world.addItem('curve_60', 1, 3, 1); // rot 1: entrée local 3=world 4, sortie local 1=world 2 (120°)
  world.addConnector('zipline', curveTop.id, curveLow.id);

  // Trampoline à (0, 4) orienté vers dir 2 (rot=2 -> entrée 5, saut vers 2)
  const tramp = world.addItem('trampoline', 0, 4, 2);
  world.addConnector('rail', curveLow.id, tramp.id);

  // Réception du saut parabolique à (-2, 6) -> 2 hexagones plus loin en dir 2 !
  // Wait: vérifions (-2, 6) est dans le plateau (max(|-2|,|6|,|4|)=6 <= 6) !
  const fin = world.addItem('finish', -2, 6, 0);
  // Petit décor : un grand bloc sous le plateau ? Non, fin directement au sol pour attraper le saut !
  void fin;
}

// Démo 3 : Physique Hybride (Grande descente, Canon, Virage serré 120° à haute vitesse, et saut Trampoline!)
function buildPhysicsDemo(world) {
  // Départ 1 : Circuit rapide avec Canon -> Virage 120° -> Trampoline -> Arrivée
  stack(world, -4, -1, 3, 1);
  const s1 = world.addItem('start', -4, -1, 0, { ballCount: 2 });

  stack(world, -2, -1, 1);
  const cannon = world.addItem('cannon', -2, -1, 0);
  world.addConnector('rail', s1.id, cannon.id);

  // Virage serré 120° juste après le canon : la 1re bille (propulsée au canon) déraille par force centrifuge !
  // La 2e bille (canon déjà vidé) passe tranquillement le virage et saute le trampoline jusqu'à l'arrivée.
  stack(world, 1, -1, 0, 1);
  const tight = world.addItem('curve_120', 1, -1, 0); // entrée 3, sortie 2 (120°)
  world.addConnector('rail', cannon.id, tight.id);

  // Suite du parcours pour la 2e bille (descente légère vers le trampoline)
  const tr = world.addItem('trampoline', 0, 0, 2); // entrée 5, saut vers dir 2 (-2, 2)
  world.addConnector('rail', tight.id, tr.id);

  // Réception du trampoline sur une ligne droite -> Arrivée !
  const catchTile = world.addItem('straight', -2, 2, 2); // axe 2-5
  const fin1 = world.addItem('finish', -4, 4, 0);
  world.addConnector('rail', catchTile.id, fin1.id);

  // Départ 2 (en parallèle) : Chute libre verticale en cascade !
  stack(world, 3, -2, 4);
  const s2 = world.addItem('start', 3, -2, 2, { ballCount: 1 }); // vers dir 2 -> (2, -1)

  // Tour de chute libre à (1, 0) : Ligne droite au sol + 2 grands blocs piliers + Chute libre en haut
  const botCurve = world.addItem('curve_60', 1, 0, 0);
  world.addItem('block_full', 1, 0);
  world.addItem('block_full', 1, 0);
  world.addItem('block_full', 1, 0);
  const ff = world.addItem('freefall', 1, 0, 2); // entrée dir 5 (depuis (3,-2) en dir 2)
  world.addConnector('rail', s2.id, ff.id);

  // Arrivée en sortie de la courbe du bas (dir 1 -> (1, 2))
  const fin2 = world.addItem('finish', 1, 2, 0);
  world.addConnector('rail', botCurve.id, fin2.id);
}
