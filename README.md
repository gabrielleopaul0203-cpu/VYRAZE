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

## Ville, physique des pneus et réglages (v65, branche `feature/ville-physique-reglages`)
- Centre-ville élargi (inspiré de Pillbox Hill / Legion Square, le centre de
  Los Santos dans GTA V) : rayon du centre 640 → 880 m, plus de tours, deux
  nouveaux monuments — Place Légion et Tour Maze (la plus haute tour).
- Plus de textures partout (PBR) : asphalte avec bandes d'usure, relief
  (`bumpMap`) et rugosité (`roughnessMap`) sur les routes, les trottoirs et
  les marquages au sol.
- Physique des pneus (modèle bicyclette + Pacejka, déjà présent, complété) :
  chauffe des pneus en glisse (jusqu'à −22 % d'adhérence), retour du volant
  quand on lâche la direction, freinage progressif (pédale qui monte, pas
  instantanée), angles de glisse mesurés. Réglage par voiture (`TYRE_TUNE` :
  sportive et coupé = pneus qui chauffent peu et volant qui revient fort,
  SUV/bus/camionnette = l'inverse).
- Qualité graphique : 5 niveaux — Très faible, Faible, Moyen, Haut, Ultra
  (avant : 4 niveaux, pas de Très faible). Très faible = très fluide, pas
  d'ombres, vue courte.
- Réglage des reflets en % (menu → Graphismes → Reflets, 0 à 100 %) : règle
  l'intensité des reflets sur la peinture et les vitres de la voiture, l'eau
  et les routes mouillées. 0 % = reflets coupés.
- Sauvegarde de la version d'avant ces changements : dossier
  `backup-avant-ville-physique-2026-12-12` (à la racine du dossier vyraze).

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
