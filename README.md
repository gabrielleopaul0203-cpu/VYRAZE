# VYRAZE

Jeu en monde ouvert (navigateur). Hébergé avec GitHub Pages.

## Fichiers
- `index.html`, `style.css`, `game.js` : le jeu
- `launcher.js` / `launcher.css` : écran-titre, menu principal, compte Google
- `keys.js` / `keys.css` : touches lisibles (AZERTY/QWERTY), bandeau d'aide
- `cloud.js` + `firebase-config.js` : compte Google et sauvegarde en ligne (Firebase)
- `data-*.js` : textures et modèles intégrés
- `race.js` / `race.css` : mode Course / Voiture, ajouté à part (game.js n'est pas touché).
  Sur l'écran d'accueil, on choisit GTA (le jeu actuel, inchangé) ou Course.
  En Course : on choisit un circuit et une voiture du jeu, puis c'est un
  contre-la-montre avec chrono et meilleur temps. Pour ajouter un circuit,
  ajouter une entrée dans `RACE_CIRCUITS` dans `race.js` (nom, point de
  départ, graine) — rien d'autre à changer. Premier circuit : Circuit de
  Port-Azur, boucle côtière à Port-Azur.
- `loading.js` / `loading.css` : bel écran de chargement animé (logo VYRAZE,
  spinner, barre de progression, étape et astuce), ajouté à part (game.js
  n'est pas touché). Il s'affiche au démarrage une fois l'écran-titre passé,
  au lancement de la partie, au départ d'une course, et surtout quand on
  change la qualité graphique ou le mode Fluidité/Beauté : `Game.setQuality`
  et `Game.setMode` sont enveloppés, l'écran est peint avant le travail qui
  fige l'image (recompilation des shaders), puis masqué une fois appliqué.
  Les changements automatiques de qualité (régulation des images/s) ne
  montrent pas l'écran, pour ne pas clignoter tout seuls.
- Sauvegarde de la version GTA d'avant le mode Course : branche git
  `backup-avant-course-2026-12-11` et dossier `backup-avant-course-2026-12-11`.

## Activer la connexion Google
Renseigne `firebase-config.js` avec le bloc `firebaseConfig` de ton projet Firebase
(Authentication → Google activé, Firestore avec ces règles) :

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/careers/{id} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

## Modèles 3D et crédits

Les voitures de course peuvent utiliser de vrais modèles 3D (dossier `models/`, voir `models/LISEZ-MOI.md`). Sans fichier, le jeu utilise ses voitures d'origine.

- Voitures [Kenney Car Kit](https://kenney.nl/assets/car-kit) : CC0 (Kenney, merci).
- « Classic Muscle car » par **Lexyc16** (CC BY 4.0) : https://sketchfab.com/3d-models/classic-muscle-car-641efc889e5f4543bae51d0922e6f4b3
- « Mini Car – Stylized Compact Vehicle » par **ARTEL_3D_STUDIO** (CC BY 4.0) : https://sketchfab.com/3d-models/mini-car-stylized-compact-vehicle-193415be3f8e4350b89256ca76e6fc10
- `GLTFLoader.js` : three.js r128 (licence MIT).
