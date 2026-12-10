/* Vyraze : compte Google + sauvegarde en ligne (Firebase Auth + Firestore).
   Expose window.VyrazeCloud. Sans configuration (firebase-config.js vide), tout reste inactif : le jeu garde sa sauvegarde locale. */
(function () {
  'use strict';
  var cfg = window.VYRAZE_FIREBASE;
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var listeners = [], readyRes, fb = null, auth = null, fs = null;
  var C = window.VyrazeCloud = {
    enabled: !!(cfg && cfg.apiKey && cfg.projectId),
    user: null,            // { uid, name, email, photo } ou null
    ready: false,
    error: '',
    db: null,              // façade compatible avec SaveSys (collection().get(), collection().doc().set()/delete())
    whenReady: function () { return C._p; },
    onChange: function (fn) { listeners.push(fn); if (C.ready) try { fn(C.user); } catch (e) { } },
    signIn: function () { return signIn(); },
    signOut: function () { return auth ? auth.signOut() : Promise.resolve(); },
    firebase: function () { return fb; },
    label: function () { return C.user ? (C.user.name || C.user.email || 'Joueur') : ''; },
  };
  C._p = new Promise(function (r) { readyRes = r; });
  function emit() { listeners.slice().forEach(function (fn) { try { fn(C.user); } catch (e) { console.warn('cloud listener', e); } }); }
  function finish() { if (!C.ready) { C.ready = true; readyRes(C.user); } emit(); }

  if (!C.enabled) { C.ready = true; readyRes(null); return; }

  function load(src) {
    return new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok;
      s.onerror = function () { ko(new Error('Impossible de charger ' + src)); };
      document.head.appendChild(s);
    });
  }
  function toUser(u) { return u ? { uid: u.uid, name: u.displayName || '', email: u.email || '', photo: u.photoURL || '' } : null; }

  function makeDb() {
    // les carrières vivent dans users/{uid}/careers/{id} ; SaveSys écrit { meta, json } dans chaque document
    function col() { return fs.collection('users').doc(auth.currentUser.uid).collection('careers'); }
    return {
      collection: function () {
        return {
          get: function () { return col().get(); },
          doc: function (id) {
            return {
              set: function (d) { return col().doc(id).set(d); },
              delete: function () { return col().doc(id).delete(); },
            };
          },
        };
      },
    };
  }

  function signIn() {
    if (!auth) return Promise.reject(new Error('Connexion indisponible'));
    var p = new fb.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    return auth.signInWithPopup(p).catch(function (e) {
      var c = e && e.code;
      if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') return auth.signInWithRedirect(p);
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return null;
      throw e;
    });
  }

  Promise.resolve()
    .then(function () { return load(SDK + 'firebase-app-compat.js'); })
    .then(function () { return load(SDK + 'firebase-auth-compat.js'); })
    .then(function () { return load(SDK + 'firebase-firestore-compat.js'); })
    .then(function () {
      fb = window.firebase; fb.initializeApp(cfg);
      auth = fb.auth(); fs = fb.firestore(); C.db = makeDb();
      try { auth.useDeviceLanguage(); } catch (e) { }
      auth.getRedirectResult().catch(function (e) { C.error = (e && e.code) || 'erreur'; });
      auth.onAuthStateChanged(function (u) { C.user = toUser(u); finish(); });
    })
    .catch(function (e) { C.error = String(e && e.message || e); C.enabled = false; finish(); });
})();
