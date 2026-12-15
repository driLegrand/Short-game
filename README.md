# STRATE ZÉRO — Foreuse Abyssale

**STRATE ZÉRO** est un jeu web roguelite tactique au tour par tour en coupe 2D verticale, jouable sur mobile (PWA portrait) et ordinateur, sans dépendance externe ni étape de build.

Vous commandez une foreuse polaire à 5 ponts empilés qui plonge sous la banquise à travers **4 strates géologiques** jusqu'au *Verrou de Strate Zéro*. À chaque tour, vous répartissez votre **Vapeur**, déployez vos **Spécialistes** et exploitez la **physique verticale** (la chaleur monte ▲, l'eau coule vers le bas ▼, les ponts s'amplifient entre étages) pour contrer les menaces télégraphiées et percer chaque secteur.

---

## Contenu du jeu

- **3 Châssis asymétriques** : *L'Enclume* (blindage & réparation), *La Salamandre* (surcharge thermique), *L'Astrolabe* (sonar & économie).
- **14 Ponts uniques (28 spécialisations A/B)** : Foreuse, Chaudière, Pompes, Dortoir, Atelier, Sonar, Échangeur Cryo, Serre Thermique, Chambre Surcharge, Sas de Pression, Turbine Cinétique, Extracteur de Veine, Infirmerie, Relais de Commande.
- **36 Reliques d'ingénierie** modifiant les règles (inversion thermique, vapeur vive, siphon de cale, condensateur écho, noyau cryogénique, etc.).
- **5 Classes de spécialistes & 16 Traits combinables** avec gestion de la fatigue, du moral et du bonus *Reposé*.
- **4 Strates géologiques** (*Banquise Basse*, *Pergélisol Fracturé*, *Veines Hydrothermales*, *L'Abîme*), **24 menaces variées** et **4 Boss multi-phases**.
- **12 Événements de camp d'expédition** sans répétition au cours d'une descente, **Ateliers souterrains** (réagencement gratuit des ponts avec aperçu des synergies, réparations, repos d'équipage, reliques et spécialisations Niv.2) et **Table à dessin Blueprint** (8 améliorations permanentes + 5 paliers de Pression P1–P5).
- **Audio procédural Web Audio API** (forage, vapeur, purges, bouclier, alarmes, victoire/défaite) et **Manuel / Archives intégrés** (Guide, 14 Ponts, 36 Reliques).

---

## Lancer le jeu en local

Le projet est 100 % statique (HTML / CSS / JS Vanilla). Ouvrez simplement un serveur HTTP local à la racine du dépôt :

```bash
python3 -m http.server 8080
```

Puis ouvrez `http://localhost:8080` dans votre navigateur.

---

## Architecture du répertoire

```text
.
├── index.html          # Point d'entrée HTML & overlays HUD
├── manifest.json       # Manifeste PWA (installation mobile portrait)
├── css/
│   └── style.css       # Interface acier riveté, cuivre et glace
├── js/
│   ├── audio.js        # Synthétiseur Web Audio procédural
│   ├── data.js         # Registre d'assets, châssis, ponts, reliques, strates & événements
│   ├── engine.js       # Moteur tactique, physique verticale, simulation exacte & sauvegardes
│   ├── render.js       # Rendu Canvas 2D (Hangar, Plans, Carte géologique, Coupe 2D & VFX)
│   └── ui.js           # Contrôleur HUD, modales, Archives/Codex & raccourcis clavier
└── assets/
    ├── bg/             # Décors Hangar, Carte, Table Blueprint & 4 Strates
    ├── crew/           # Portraits & spritesheets animés (4 frames) des 5 spécialistes
    ├── decks/          # Intérieurs peints des ponts
    ├── fx/             # Flipbooks & spritesheets peints (flammes, vapeur, étincelles, eau, machinerie des ponts, menaces/bouclier, cristaux parallaxe)
    ├── rigs/           # 3 Châssis & tête de foreuse multicouche (collier blindé + tarière hélicoïdale 12 frames)
    └── scenes/         # Bannières Boss, Ateliers, Camps, Victoire & Défaite
```

---

## Commandes & raccourcis

- **Tactile / Souris** : touchez `+`/`−` sur un pont pour doser la Vapeur, touchez le badge **VAP** pour réinitialiser la répartition, touchez un spécialiste puis un pont pour le déplacer (les ponts `★ MÉTIER` s'illuminent), touchez le bandeau de menaces pour la prévision exacte du tour.
- **Clavier (ordinateur)** : `←` / `→` change de châssis dans le Hangar, `Échap` ferme les modales et panneaux.