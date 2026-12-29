# GraviTrack 3D — Bac à sable Web (PC & Mobile)

Jeu de construction de circuits à billes 3D dans le navigateur, inspiré du jeu physique **GraviTrax** (coffrets *Starter* et *Obstacle*). Entièrement statique, conçu pour un déploiement direct sur **GitHub Pages** sans aucune étape de compilation.

## Déploiement sur GitHub Pages

1. Déployez la racine du dépôt sur GitHub Pages.
2. Vérifiez que `index.html` se trouve bien à la racine choisie.
3. Dans votre dépôt GitHub : **Settings → Pages → Build and deployment** → sélectionnez votre branche (`main`) et le dossier (`/`), puis enregistrez.
4. Ouvrez l'URL générée sur PC ou smartphone.

> Pour tester en local, servez simplement le dossier via un petit serveur HTTP (les modules ES nécessitent HTTP/HTTPS) :
> ```bash
> python3 -m http.server 8000
> ```
> Puis ouvrez `http://localhost:8000`.

## Pièces disponibles

- **Structure & Connexions :** Grand bloc (+1 niveau), Demi-bloc (+0,5 niveau), Dalle transparente (1 hex), Plateau transparent (7 hex), Rail automatique (court, moyen, long), Tyrolienne (*Obstacle*).
- **Tuiles de base :** Départ (1 à 3 billes), Arrivée, Ligne droite, Virage 60°, Virage serré 120°, Double virage, Croisement 3 voies, Collecteur 3-en-1, Aiguillage alternant, Chute libre, Vortex (2 entrées opposées inclinées, entonnoir vert à trou central ouvert), Splash.
- **Pièces d'action :** Canon magnétique, Pont (*Obstacle* — bloc lesté par 2 billes de contrepoids dont le pont vert replié en accordéon se déplie au passage de la bille), Trampoline (avec aperçu parabolique), Spirale (2 niveaux), Transfert à bras basculants (*Obstacle*).

## Physique 3D unifiée (Rapier3D WASM)

- **Solveur unique :** toutes les billes, pistes, dalles, rails et pièces d'action sont simulés dans un même monde de corps rigides **Rapier3D** (`@dimforge/rapier3d-compat@0.14.0`, chargé via `importmap` CDN sans étape de build) à pas fixe de `240 Hz` avec détection continue des collisions (`CCD`).
- **Mécanismes 100 % gravité / contacts / joints :**
  - **Rails, courbes, spirale, chute libre, plateaux transparents & blocs :** maillage triangulaire statique soudé (`src/colliders.js`) avec congés verticaux $C^1$ aux raccords et vrais trous ouverts (`Chute libre`, `Vortex`, dalles transparentes).
  - **Vortex :** bol concave fidèle au maillage visuel avec 2 entrées tangentielles et retenue courbe ; la bille tourbillonne sous la gravité puis tombe verticalement par le col central (un bloc plein placé dessous bloque réellement la sortie).
  - **Aiguillage :** palette dynamique sur `RevoluteJoint` vertical à ressort bistable basculée par le choc de la bille.
  - **Transfert :** berceau continu sur `RevoluteJoint` horizontal avec centre de masse décentré qui bascule sous le poids de la bille et revient au repos grâce au contrepoids gravitaire.
  - **Pont articulé :** chaîne de maillons dynamiques sur `RevoluteJoint` repliés derrière la charnière ; une bille trop lente rebondit sans ouvrir le pont, une bille rapide le fait basculer puis les maillons se déplient et se verrouillent rigidement (griffes *Greifer*).
  - **Tyrolienne :** nacelle suspendue sur `PrismaticJoint` le long du câble avec porte arrière qui se referme à l'entrée et porte avant qui s'ouvre en bas de course.
- **Forces d'action non gravitaires :** attraction magnétique et percussion type berceau de Newton du **Canon**, impulsion élastique de la membrane du **Trampoline**, et libération radiale des 3 billes du **Splash**.

## Commandes

- **Carte infinie :** le plateau hexagonal s'étend sans limite en taille et en hauteur ; la caméra, le brouillard et les ombres s'adaptent automatiquement au zoom et au déplacement.
- **Caméra :** glisser à 1 doigt / clic gauche maintenu (rotation), pincer à 2 doigts / molette (zoom), glisser à 2 doigts / clic droit maintenu (déplacement), `C` ou `Origine` (`Home`) pour recentrer sur le circuit.
- **Construction :** clic court ou tap sur un hexagone pour poser/empiler. Pour **Rail** ou **Tyrolienne**, cliquez sur la tuile de départ puis sur la tuile d'arrivée alignée. Pour le **Pont**, posez le bloc sur une tuile, orientez-le (`R`/`Maj+R`) vers la tuile cible (2 ou 3 hex) et choisissez la portée (`Auto`, `2 hex`, `3 hex`).
- **Sous dalle transparente :** bouton **⬓ Sous dalle**, touche `Tab`, ou maintenir `Alt` pour traverser les dalles et construire/éditer dessous.
- **Raccourcis clavier (PC) :** `R`/`Maj+R` (tourner l'aperçu), `E`/`Maj+E` (tourner la tuile survolée), `M` (déplacer), `I` / clic molette (pipette), `Suppr`/`X` (supprimer), `Ctrl+Z`/`Ctrl+Y` (annuler/rétablir), `Espace` (Lancer/Pause), `F` (caméra de suivi), `C`/`Home` (recentrer), `Échap` (annuler la sélection).

## Structure du dépôt

```text
.
├── index.html          # Point d'entrée HTML + importmap CDN (Three.js & Rapier3D 0.14.0)
├── README.md           # Documentation
├── css/
│   └── style.css       # Styles et interface responsive PC / mobile
├── src/
│   ├── main.js         # Boucle 3D, éditeur, raycasting et HUD
│   ├── config.js       # Constantes physiques et catalogue des pièces
│   ├── hex.js          # Géométrie et coordonnées hexagonales
│   ├── world.js        # État du circuit, étages, connecteurs et Undo/Redo
│   ├── meshes.js       # Modèles 3D Three.js des tuiles, rails et mécanismes
│   ├── colliders.js    # Générateur de maillage trimesh unifié et spécifications mécanismes
│   ├── physics.js      # Moteur de corps rigides Rapier3D (joints, forces, capteurs)
│   ├── demos.js        # Circuits de démonstration intégrés
│   └── audio.js        # Effets sonores Web Audio API
└── assets/
    ├── icons/          # Icônes SVG de la palette
    └── textures/       # Textures PNG du plateau, des blocs, rails et tuiles
```
