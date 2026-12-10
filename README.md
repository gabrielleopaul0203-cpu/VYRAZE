# VYRAZE

Jeu en monde ouvert (navigateur). Hébergé avec GitHub Pages.

## Fichiers
- `index.html`, `style.css`, `game.js` : le jeu
- `launcher.js` / `launcher.css` : écran-titre, menu principal, compte Google
- `keys.js` / `keys.css` : touches lisibles (AZERTY/QWERTY), bandeau d'aide
- `cloud.js` + `firebase-config.js` : compte Google et sauvegarde en ligne (Firebase)
- `data-*.js` : textures et modèles intégrés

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
