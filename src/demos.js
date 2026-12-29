// 3 circuits de démonstration fidèles au vrai GraviTrax :
// Chaque circuit possède 1 seul bloc Départ (3 billes simultanées) ET 1 seule Arène d'arrivée unique !

function stack(world, q, r, fullBlocks, halfBlocks = 0) {
  for (let i = 0; i < fullBlocks; i++) world.addItem('block_full', q, r);
  for (let i = 0; i < halfBlocks; i++) world.addItem('block_half', q, r);
}

export function loadDemo(world, name) {
  world.batch(() => {
    world.clear();
    if (name === 'empty') return;

    if (name === 'starter') {
      buildStarterDemo(world);
    } else if (name === 'obstacle') {
      buildObstacleDemo(world);
    } else if (name === 'physics') {
      buildPhysicsDemo(world);
    }
  });
}

// Démo 1 : La Cathédrale (Starter — 1 Départ au Nord -> 5 billes convergent toutes dans l'Arrivée unique au Sud !)
function buildStarterDemo(world) {
  // Bloc Départ unique au Nord (hauteur 4,5 blocs, sorties 1 SE, 3 Ouest, 5 NE)
  stack(world, 0, -3, 4, 1);
  const start = world.addItem('start', 0, -3, 1, { ballCount: 'auto' });

  // Arène d'arrivée unique au Sud : les 5 billes (2 branches externes + 3 billes du Splash) y convergent !
  const finish = world.addItem('finish', 0, 3, 0);

  // --- Branche Centrale : Canon -> Rail au-dessus du Plateau transparent 7 hex -> Vortex -> Splash -> 3 voies vers l'Arrivée unique ---
  stack(world, 0, -1, 2, 1);
  const cannon = world.addItem('cannon', 0, -1, 1);
  world.addConnector('rail', start.id, cannon.id);

  stack(world, 0, 1, 0, 1);
  const splash = world.addItem('splash', 0, 1, 1); // Sorties 1, 3, 5
  world.addItem('platform_large', 0, 1, 0, { forcedBaseHalf: 4 }); // Grand plateau transparent 7 hex central
  const vortex = world.addItem('vortex', 0, 1, 1); // 2 entrées alignées sur l'axe Nord-Sud (ports 1 et 4)
  world.addConnector('rail', cannon.id, vortex.id);

  // Sortie 1 du Splash : tout droit dans l'Arrivée unique
  world.addConnector('rail', splash.id, finish.id);

  // Collecteur 3-en-1 Ouest (-3, 3) -> Arrivée unique
  stack(world, -3, 3, 0, 1);
  const mergeW = world.addItem('merge', -3, 3, 0);
  world.addConnector('rail', mergeW.id, finish.id);

  // Sortie 3 du Splash (Ouest) -> boucle -> Collecteur Ouest
  stack(world, -2, 1, 0, 1);
  const cSW1 = world.addItem('curve_60', -2, 1, 5);
  world.addConnector('rail', splash.id, cSW1.id);
  stack(world, -3, 2, 0, 1);
  const cSW2 = world.addItem('curve_60', -3, 2, 4);
  world.addConnector('rail', cSW1.id, cSW2.id);
  world.addConnector('rail', cSW2.id, mergeW.id);

  // Collecteur 3-en-1 Est (3, 0) -> Arrivée unique
  stack(world, 3, 0, 0, 1);
  const mergeE = world.addItem('merge', 3, 0, 2);
  world.addConnector('rail', mergeE.id, finish.id);

  // Sortie 5 du Splash (Nord-Est) -> boucle -> Collecteur Est
  stack(world, 2, -1, 0, 1);
  const cSE1 = world.addItem('curve_60', 2, -1, 5);
  world.addConnector('rail', splash.id, cSE1.id);
  stack(world, 3, -1, 0, 1);
  const cSE2 = world.addItem('curve_60', 3, -1, 0);
  world.addConnector('rail', cSE1.id, cSE2.id);
  world.addConnector('rail', cSE2.id, mergeE.id);

  // --- Branche Ouest du Départ : Grande descente + Chute libre sur dalle transparente -> Collecteur Ouest -> Arrivée unique ---
  stack(world, -2, -3, 3, 1);
  const cW1 = world.addItem('curve_60', -2, -3, 5);
  world.addConnector('rail', start.id, cW1.id);
  stack(world, -4, -1, 2, 1);
  const cW2 = world.addItem('curve_60', -4, -1, 4);
  world.addConnector('rail', cW1.id, cW2.id);

  stack(world, -4, 1, 1);
  const cWLow = world.addItem('straight', -4, 1, 1);
  world.addItem('platform_small', -4, 1, 0, { forcedBaseHalf: 4 });
  const ffW = world.addItem('freefall', -4, 1, 1);
  world.addConnector('rail', cW2.id, ffW.id);

  stack(world, -4, 3, 0, 1);
  const cW3 = world.addItem('curve_60', -4, 3, 3);
  world.addConnector('rail', cWLow.id, cW3.id);
  world.addConnector('rail', cW3.id, mergeW.id);

  // --- Branche Est du Départ : Grande boucle panoramique -> Collecteur Est -> Arrivée unique ---
  stack(world, 2, -5, 3, 1);
  const cE1 = world.addItem('curve_60', 2, -5, 5);
  world.addConnector('rail', start.id, cE1.id);
  stack(world, 4, -5, 2, 1);
  const cE2 = world.addItem('curve_60', 4, -5, 0);
  world.addConnector('rail', cE1.id, cE2.id);
  stack(world, 4, -1, 1);
  const cE3 = world.addItem('curve_60', 4, -1, 1);
  world.addConnector('rail', cE2.id, cE3.id);
  world.addConnector('rail', cE3.id, mergeE.id);
}

// Démo 2 : L'Arène Obstacle (1 Départ -> 3 billes convergent toutes dans l'Arrivée unique à (2, 2) !)
// Met en scène la vraie chaîne de 3 Transferts, 2 vrais blocs Pont GraviTrax (contrepoids + accordéon vert !), Spirale, Tyrolienne et Trampoline.
function buildObstacleDemo(world) {
  stack(world, -2, -2, 4, 1);
  const start = world.addItem('start', -2, -2, 0, { ballCount: 'auto' });

  // Arène d'arrivée unique au Sud-Est
  const finish = world.addItem('finish', 2, 2, 0);

  // --- Branche Est : Spirale 2 tours -> Chaîne de 3 Transferts -> Bloc Pont GraviTrax -> Arrivée unique ---
  stack(world, 0, -2, 1, 1);
  const spiral = world.addItem('spiral', 0, -2, 0);
  world.addConnector('rail', start.id, spiral.id);

  stack(world, 1, -2, 1, 1);
  world.addItem('transfer', 1, -2, 0);
  stack(world, 2, -2, 1, 1);
  world.addItem('transfer', 2, -2, 0);
  stack(world, 3, -2, 1, 1);
  world.addItem('transfer', 3, -2, 0);

  stack(world, 4, -2, 1, 1);
  const cA1 = world.addItem('curve_60', 4, -2, 0);
  stack(world, 4, -1, 1);
  const bridge1 = world.addItem('bridge', 4, -1, 1); // Déplie en accordéon sur 2 hex vers (4, 1)
  world.addConnector('rail', cA1.id, bridge1.id);

  const cA2 = world.addItem('curve_60', 4, 1, 1);
  const cA3 = world.addItem('curve_60', 3, 2, 2);
  world.addConnector('rail', cA2.id, cA3.id);
  world.addConnector('rail', cA3.id, finish.id);

  // --- Branche Sud-Ouest : Tyrolienne -> Long rail -> Trampoline -> Saut parabolique droit dans l'Arrivée unique ! ---
  stack(world, -4, 0, 2, 1);
  const cB1 = world.addItem('curve_60', -4, 0, 4);
  world.addConnector('rail', start.id, cB1.id);

  stack(world, -4, 2, 0, 1);
  const cB2 = world.addItem('curve_60', -4, 2, 3);
  world.addConnector('zipline', cB1.id, cB2.id);

  stack(world, 0, 2, 0, 1);
  const tramp = world.addItem('trampoline', 0, 2, 0); // Saut calibré de 2 hexagones directement dans l'Arrivée unique (2, 2) !
  world.addConnector('rail', cB2.id, tramp.id);

  // --- Branche Nord-Ouest : Survol en Bloc Pont GraviTrax AU-DESSUS des Transferts -> Vortex 2 entrées -> Arrivée unique ---
  stack(world, -2, -3, 4);
  const cC1 = world.addItem('curve_60', -2, -3, 4);
  world.addConnector('rail', start.id, cC1.id);
  stack(world, -1, -4, 3, 1);
  const cC2 = world.addItem('curve_60', -1, -4, 5);
  world.addConnector('rail', cC1.id, cC2.id);
  stack(world, 2, -4, 3, 1);
  const cC3 = world.addItem('curve_60', 2, -4, 0);
  world.addConnector('rail', cC2.id, cC3.id);

  stack(world, 2, -3, 3);
  const bridge2 = world.addItem('bridge', 2, -3, 1); // Survole la chaîne de Transferts à (2, -2) et s'accroche au Vortex !
  world.addConnector('rail', cC3.id, bridge2.id);

  stack(world, 2, -1, 0, 1);
  const stC = world.addItem('straight', 2, -1, 1);
  world.addItem('platform_small', 2, -1, 0, { forcedBaseHalf: 4 });
  world.addItem('vortex', 2, -1, 1); // 2 entrées alignées sur l'axe Nord-Sud (ports 1 et 4)
  world.addConnector('rail', stC.id, finish.id);
}

// Démo 3 : Labo Gravité (1 Départ au Nord -> 3 expériences physiques convergent toutes dans l'Arrivée unique au Sud !)
function buildPhysicsDemo(world) {
  stack(world, 0, -3, 4, 1);
  const start = world.addItem('start', 0, -3, 1, { ballCount: 'auto' });

  // Arène d'arrivée unique au Sud
  const finish = world.addItem('finish', 0, 3, 0);

  // --- Expérience Centre : Canon magnétique propulsant la bille +2 blocs plus haut dans un Vortex au-dessus de l'Arrivée unique ---
  stack(world, 0, 0, 1);
  const cannon = world.addItem('cannon', 0, 0, 1);
  world.addConnector('rail', start.id, cannon.id);

  world.addItem('platform_small', 0, 3, 0, { forcedBaseHalf: 5 }); // Dalle transparente au-dessus de l'Arrivée unique
  const vor = world.addItem('vortex', 0, 3, 1); // 2 entrées alignées (ports 1 et 4)
  world.addConnector('rail', cannon.id, vor.id);

  // --- Expérience Ouest : Saut parabolique calibré du Trampoline vers une piste surélevée -> Arrivée unique ---
  stack(world, -2, -3, 4);
  const cB1 = world.addItem('curve_60', -2, -3, 5);
  world.addConnector('rail', start.id, cB1.id);
  stack(world, -4, -1, 3, 1);
  const cB2 = world.addItem('curve_60', -4, -1, 4);
  world.addConnector('rail', cB1.id, cB2.id);
  stack(world, -4, 3, 3);
  const cB3 = world.addItem('curve_60', -4, 3, 3);
  world.addConnector('rail', cB2.id, cB3.id);

  stack(world, -3, 3, 2, 1);
  const tramp = world.addItem('trampoline', -3, 3, 0);
  world.addConnector('rail', cB3.id, tramp.id);

  stack(world, -1, 3, 2);
  const catchTile = world.addItem('straight', -1, 3, 0); // Réception en plein vol à Niv. 2
  world.addConnector('rail', catchTile.id, finish.id);

  // --- Expérience Est : Chute libre verticale à travers un Plateau transparent 7 hex -> Courbe -> Arrivée unique ---
  stack(world, 2, -5, 4);
  const cC1 = world.addItem('curve_60', 2, -5, 5);
  world.addConnector('rail', start.id, cC1.id);
  stack(world, 3, -5, 3, 1);
  const cC2 = world.addItem('curve_60', 3, -5, 0);
  world.addConnector('rail', cC1.id, cC2.id);
  stack(world, 3, -2, 3);
  const stC = world.addItem('straight', 3, -2, 1);
  world.addConnector('rail', cC2.id, stC.id);

  stack(world, 3, 0, 0, 1);
  const cCLow = world.addItem('curve_60', 3, 0, 1);
  world.addItem('platform_large', 3, 0, 0, { forcedBaseHalf: 4 }); // Grand plateau transparent 7 hex
  const ff = world.addItem('freefall', 3, 0, 1);
  world.addConnector('rail', stC.id, ff.id);
  world.addConnector('rail', cCLow.id, finish.id);
}
