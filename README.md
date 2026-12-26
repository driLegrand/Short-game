# GraviTrack 3D — Bac à sable Web (PC & Mobile)

Jeu de construction de circuits à billes 3D dans le navigateur, inspiré du jeu physique **GraviTrax** (coffrets *Starter* et *Obstacle*). Entièrement statique, conçu pour un déploiement direct sur **GitHub Pages** sans aucune étape de compilation.

## Déploiement sur GitHub Pages

1. Décompressez cette archive à la racine de votre dépôt GitHub (ou dans un dossier `/docs`).
2. Vérifiez que `index.html` se trouve bien à la racine choisie.
3. Dans votre dépôt GitHub : **Settings → Pages → Build and deployment** → sélectionnez votre branche (`main`) et le dossier (`/` ou `/docs`), puis enregistrez.
4. Ouvrez l'URL générée sur PC ou smartphone.

> Pour tester en local, servez simplement le dossier via un petit serveur HTTP (les modules ES nécessitent HTTP/HTTPS) :
> ```bash
> python3 -m http.server 8000
> ```
> Puis ouvrez `http://localhost:8000`.

## Pièces disponibles

- **Structure & Connexions :** Grand bloc (+1 niveau), Demi-bloc (+0,5 niveau), Rail automatique (court, moyen, long), Pont (*Obstacle*), Tyrolienne (*Obstacle*).
- **Tuiles de base :** Départ (1 à 3 billes), Arrivée, Ligne droite, Virage 60°, Virage serré 120°, Double virage, Croisement 3 voies, Collecteur 3-en-1, Aiguillage alternant, Chute libre, Vortex, Splash.
- **Pièces d'action :** Canon magnétique, Trampoline (avec aperçu parabolique), Spirale (2 niveaux), Transfert à bras basculants (*Obstacle*).

## Physique hybride 3D

- **Dans les pistes et rails :** guidage analytique continu sans accrochage sur les raccords, régi par la gravité réelle, l'inertie de rotation d'une sphère pleine ($5/7\,g\sin\theta$), les frottements et la force centrifuge.
- **Hors piste & en l'air :** bascule automatique en trajectoire balistique 3D libre (chute libre, vortex, trampoline, fin de rail ouverte, ou déraillement par vitesse excessive dans un virage serré 120°).
- **Interactions :** collisions élastiques bille-bille, propulsion magnétique du canon, bascule mécanique du transfert, déploiement du pont et glisse de la nacelle de tyrolienne.

## Commandes

- **Caméra :** glisser à 1 doigt / clic gauche maintenu (rotation), pincer à 2 doigts / molette (zoom), glisser à 2 doigts / clic droit (déplacement).
- **Construction :** clic court ou tap sur un hexagone pour poser/empiler. Pour **Rail**, **Pont** ou **Tyrolienne**, cliquez sur la tuile de départ puis sur la tuile d'arrivée alignée.
- **Empilage vertical :** poser un Grand bloc ou Demi-bloc au-dessus d'une tuile crée automatiquement un pilier ajouré permettant de placer une *Chute libre* ou un *Vortex* directement au-dessus d'une autre tuile (par ex. un *Splash*).
- **Raccourcis clavier (PC) :** `R` (tourner de 60°), `Espace` (Lancer/Pause), `Suppr` (outil Suppression), `F` (caméra de suivi), `Échap` (annuler la sélection).

## Assets visuels inclus

- `assets/textures/` : 20 textures PNG haute résolution (512×512) pour chaque type de tuile (canaux métalliques, flèches directionnelles, avertissements virage serré), les alvéoles du plateau, les flancs nervurés avec joints séparateurs des blocs de hauteur, et l'aluminium brossé des rails.
- `assets/icons/` : 24 icônes vectorielles SVG dédiées pour la barre d'outils.
