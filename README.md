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
