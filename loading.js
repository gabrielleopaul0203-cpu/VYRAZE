/* ===== Vyraze : écran de chargement (loading.js) =====
   Bel écran de chargement animé, affiché :
   - au démarrage, tant que la ville se prépare (une fois l'écran-titre passé) ;
   - quand on lance la partie avec « Prendre le volant » ;
   - quand on démarre une course (mode Course) ;
   - et surtout quand on change la qualité graphique : le changement
     (Game.setQuality) recompile les shaders et traverse toute la scène,
     ce qui fige l'image plusieurs centaines de millisecondes sans rien
     afficher. L'écran est montré AVANT, pendant que le navigateur peut
     encore le peindre, puis masqué une fois le changement appliqué.
   Ne modifie pas game.js : on enveloppe Game.setQuality / Game.setMode
   et RaceMode.startRace, comme race.js enveloppe Game.tick.
   Chargé après game.js et race.js, avant launcher.js. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || window.VyLoading) return;

  var TIPS = [
    'Astuce : touche M pour ouvrir la carte et choisir une destination.',
    'Astuce : la Saetta se gare devant ton studio, au centre-ville.',
    'Astuce : en course, suis la flèche cyan vers le prochain point.',
    'Astuce : touche Échap pour ouvrir le menu, même en pleine course.',
    'Astuce : les voitures garées restent où tu les as laissées.',
    'Astuce : en mode Fluidité, la vue est plus courte mais le jeu est plus fluide.',
  ];

  /* ---------- construction de l'écran ---------- */
  function ensureOverlay() {
    var el = document.getElementById('vy-loading');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'vy-loading';
    el.className = 'vy-loading';
    el.setAttribute('hidden', '');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML =
      '<div class="vy-load-bg" aria-hidden="true"></div>' +
      '<div class="vy-load-card">' +
      '<div class="vy-load-logo">VYRAZE</div>' +
      '<div class="vy-load-tag">La ville est à toi</div>' +
      '<div class="vy-load-spinner" aria-hidden="true"><i></i></div>' +
      '<div class="vy-load-bar"><i id="vy-load-fill"></i></div>' +
      '<div class="vy-load-step" id="vy-load-step">Chargement…</div>' +
      '<div class="vy-load-detail" id="vy-load-detail"></div>' +
      '<div class="vy-load-tip" id="vy-load-tip"></div>' +
      '<button type="button" class="vy-load-retry" id="vy-load-retry" hidden>Recharger le jeu</button>' +
      '</div>';
    document.body.appendChild(el);
    var retry = document.getElementById('vy-load-retry');
    if (retry) retry.addEventListener('click', function () { window.location.reload(); });
    return el;
  }

  var overlay = null, fillEl = null, stepEl = null, detailEl = null, tipEl = null;
  var visible = false, busy = false, tipTimer = null, hideTimer = null, tipIdx = 0;

  function els() {
    if (!overlay) {
      overlay = ensureOverlay();
      fillEl = document.getElementById('vy-load-fill');
      stepEl = document.getElementById('vy-load-step');
      detailEl = document.getElementById('vy-load-detail');
      tipEl = document.getElementById('vy-load-tip');
    }
    return overlay;
  }

  function nextTip() {
    if (!tipEl) return;
    tipEl.textContent = TIPS[tipIdx % TIPS.length];
    tipIdx += 1;
  }

  /* Laisse le navigateur peindre l'écran avant le travail qui fige
     l'image : sans ces deux images, l'écran ne s'afficherait jamais. */
  function paint() {
    return new Promise(function (resolve) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { setTimeout(resolve, 30); });
      });
    });
  }

  var VyLoading = {
    _busy: false,
    paint: paint,
    show: function (opts) {
      opts = opts || {};
      els();
      clearTimeout(hideTimer);
      overlay.classList.remove('vy-out', 'vy-err');
      overlay.removeAttribute('hidden');
      visible = true;
      if (stepEl) stepEl.textContent = opts.step || 'Chargement…';
      if (detailEl) detailEl.textContent = opts.detail || '';
      this.setProgress(typeof opts.progress === 'number' ? opts.progress : null);
      var retry = document.getElementById('vy-load-retry');
      if (retry) retry.hidden = true;
      clearInterval(tipTimer);
      nextTip();
      tipTimer = setInterval(nextTip, 4000);
      return this;
    },
    setProgress: function (p, step, detail) {
      els();
      if (step && stepEl) stepEl.textContent = step;
      if (detail !== undefined && detailEl) detailEl.textContent = detail;
      if (!fillEl) return this;
      if (p === null || p === undefined || isNaN(p)) {
        fillEl.classList.add('vy-indet');
        fillEl.style.width = '';
      } else {
        fillEl.classList.remove('vy-indet');
        fillEl.style.width = Math.max(0, Math.min(100, p)) + '%';
      }
      return this;
    },
    hide: function () {
      if (!overlay || !visible) return this;
      visible = false;
      clearInterval(tipTimer);
      overlay.classList.add('vy-out');
      var el = overlay;
      hideTimer = setTimeout(function () { el.setAttribute('hidden', ''); el.classList.remove('vy-out'); }, 380);
      return this;
    },
    showError: function (msg) {
      this.show({ step: 'Erreur au démarrage', detail: msg || 'Le jeu n\'a pas pu démarrer.', progress: null });
      els();
      overlay.classList.add('vy-err');
      var retry = document.getElementById('vy-load-retry');
      if (retry) retry.hidden = false;
      return this;
    },
    /* Étape lourde et synchrone, encadrée par l'écran : on montre
       l'écran, on laisse le navigateur le peindre, on travaille,
       puis on affiche 100 % et on masque. */
    runHeavy: function (step, detail, fn) {
      var self = this;
      if (this._busy) { try { return fn(); } catch (e) { throw e; } }
      this._busy = true;
      this.show({ step: step, detail: detail, progress: null });
      return paint().then(function () {
        var out;
        try { out = fn(); } finally {
          self.setProgress(100, 'C\'est prêt !', '');
        }
        return paint().then(function () { self.hide(); self._busy = false; return out; });
      }).catch(function (e) { self._busy = false; self.hide(); throw e; });
    },
  };
  window.VyLoading = VyLoading;

  function qualityName(k) {
    try {
      if (typeof QUALITY !== 'undefined' && QUALITY[k]) return QUALITY[k].name;
    } catch (e) { }
    return k || '';
  }

  /* ---------- changement de qualité : le cœur du problème ---------- */
  function wrapQuality() {
    if (typeof Game === 'undefined' || !Game.setQuality || Game._vyLoadWrapped) return;
    Game._vyLoadWrapped = true;
    var origQuality = Game.setQuality.bind(Game);
    Game.setQuality = function (k, initial, auto) {
      /* Changement automatique (régulation des images/s) ou initial :
         pas d'écran plein, sinon il clignoterait tout seul. */
      if (initial || auto || VyLoading._busy) return origQuality(k, initial, auto);
      var name = qualityName(k);
      VyLoading.runHeavy(
        'Application de la qualité…',
        'Qualité ' + name + ' — ombres, résolution et densité en cours de réglage. L\'image peut se figer un instant, c\'est normal.',
        function () { origQuality(k, initial, auto); }
      );
    };
    if (Game.setMode && !Game._vyLoadModeWrapped) {
      Game._vyLoadModeWrapped = true;
      var origMode = Game.setMode.bind(Game);
      Game.setMode = function (fluid) {
        if (VyLoading._busy) return origMode(fluid);
        VyLoading.runHeavy(
          'Changement de mode…',
          fluid ? 'Mode Fluidité : vue raccourcie, images par seconde en priorité.' : 'Mode Beauté : vue lointaine, image plus détaillée.',
          function () { origMode(fluid); }
        );
      };
    }
  }

  /* ---------- démarrage d'une course ---------- */
  function wrapRace() {
    if (typeof RaceMode === 'undefined' || !RaceMode.startRace || RaceMode._vyLoadWrapped) return;
    RaceMode._vyLoadWrapped = true;
    var orig = RaceMode.startRace.bind(RaceMode);
    RaceMode.startRace = function () {
      if (VyLoading._busy) return orig();
      var circuit = 'le circuit', car = '';
      try { var c = RaceMode.circuit && RaceMode.circuit(); if (c && c.name) circuit = c.name; } catch (e) { }
      try { if (typeof RaceMode.carName === 'function') car = RaceMode.carName(RaceMode.carType) || ''; } catch (e) { }
      VyLoading.runHeavy(
        'Chargement du circuit…',
        circuit + (car ? ' · ' + car : '') + ' — la ville se prépare autour de la ligne de départ.',
        function () { orig(); }
      );
    };
  }

  /* ---------- lancement de la partie (« Prendre le volant ») ---------- */
  function watchGoButton() {
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('#go') : null;
      if (!t || t.disabled || VyLoading._busy) return;
      VyLoading.show({
        step: 'Lancement de la partie…',
        detail: 'Derniers réglages avant de prendre le volant…',
        progress: null,
      });
      var n = 0;
      var iv = setInterval(function () {
        n += 1;
        var st = document.getElementById('start');
        if ((st && st.classList.contains('hide')) || n > 12) { clearInterval(iv); VyLoading.hide(); }
      }, 200);
    }, true);
  }

  /* ---------- démarrage du jeu : suivre la préparation existante ---------- */
  function watchBoot() {
    var started = performance.now();
    var iv = setInterval(function () {
      var loadEl = document.getElementById('loading');
      var go = document.getElementById('go');
      var start = document.getElementById('start');
      if (start && start.classList.contains('hide')) { clearInterval(iv); VyLoading.hide(); return; }
      if (loadEl && (loadEl.dataset.err || /^Erreur/.test(loadEl.textContent || ''))) {
        clearInterval(iv);
        VyLoading.showError(loadEl.textContent || 'Erreur au démarrage.');
        return;
      }
      /* L'écran-titre (splash) a déjà sa propre barre de progression :
         on n'affiche le nouvel écran qu'une fois qu'il est parti. */
      if (document.getElementById('lz-splash')) return;
      if (!go) return;
      var pct = null;
      try { pct = parseFloat(go.style.getPropertyValue('--p')) || null; } catch (e) { }
      if (pct === null) {
        var m = /(\d+)\s*%/.exec(go.textContent || '');
        if (m) pct = parseFloat(m[1]);
      }
      if (!go.disabled) {
        clearInterval(iv);
        VyLoading.setProgress(100, 'Ville prête — bon jeu !', '');
        setTimeout(function () { VyLoading.hide(); }, 450);
        return;
      }
      VyLoading.show({
        step: 'Génération de la ville…',
        detail: 'Chargement du monde, des voitures et des shaders…',
        progress: pct,
      });
      if (pct !== null) VyLoading.setProgress(pct, 'Préparation de la ville… ' + Math.round(pct) + ' %', 'Chargement du monde, des voitures et des shaders…');
      if (performance.now() - started > 120000) { clearInterval(iv); VyLoading.hide(); }
    }, 200);
  }

  function init() {
    wrapQuality();
    wrapRace();
    watchGoButton();
    watchBoot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
