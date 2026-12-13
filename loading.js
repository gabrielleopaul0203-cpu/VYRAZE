/* ===== Vyraze : écran de chargement UNIQUE (loading.js) =====
   Un seul écran, pour tout ce qui fige ou fait attendre :
   - le lancement du jeu (génération de la ville) ;
   - « Prendre le volant » (mode GTA) ;
   - le départ d'une course (circuit, voiture, grille) et le retour à la ville ;
   - le changement de qualité graphique / de mode Fluidité-Beauté.
   Il affiche toujours : ce qui charge (liste d'étapes), le nom de ce qui est
   choisi (qualité, circuit + voiture), une barre et un spinner.
   Les animations (spinner, lueur, barre) ne bougent que par transform /
   opacity : le navigateur les anime sans le thread principal, donc elles
   continuent de tourner même pendant que le jeu recompile ses shaders.
   Ne modifie pas game.js : on enveloppe Game.setQuality / Game.setMode et
   RaceMode.startRace / quitToCity, comme race.js enveloppe Game.tick.
   Chargé après game.js et race.js. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || window.VyLoading) return;

  var TIPS = [
    'Astuce : touche M pour ouvrir la carte et choisir une destination.',
    'Astuce : en course, la flèche en haut de l\'écran montre toujours où aller.',
    'Astuce : en course, la ligne cyan au sol suit la route jusqu\'au prochain point.',
    'Astuce : touche R pour te remettre sur la piste si tu es bloqué (+5 s).',
    'Astuce : touche F1 pour revoir les touches utiles.',
    'Astuce : touche Échap pour ouvrir le menu, même en pleine course.',
    'Astuce : freine avant le virage, puis relâche : un petit drift est possible.',
    'Astuce : en mode Fluidité, la vue est plus courte mais le jeu est plus fluide.',
  ];

  var QDESC = {
    low: 'Fluide partout · ombres coupées · vue courte',
    med: 'Équilibrée · ombres moyennes · circulation normale',
    high: 'Détaillée · ombres nettes · vue lointaine',
    ultra: 'Maximum · ombres 4K · vue très lointaine · foule dense',
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  /* ---------- construction de l'écran ---------- */
  var SKYLINE = '<svg class="vy-load-sky" viewBox="0 0 1200 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
    '<path d="M0 160V108h40V88h28v20h26V70h34v38h22V92h30v16h28V62h30v46h24V80h36v28h26V96h32v12h30V74h28v34h34V54h32v54h22V86h30v22h28V68h36v40h24V92h30v16h34V78h26v30h30V58h32v50h24V90h34v18h28V72h30v36h26V96h36v12h30V82h28v26h34V64h30v44h24V88h32v20h30V76h28v32h36V94h26v14h32V70h30v38h28V90h34v18h26V80h30v28h34V100h24v8h30v52z" fill="rgba(8,6,16,.92)"/>' +
    '</svg>';

  function markup() {
    return '<div class="vy-load-bg" aria-hidden="true"></div>' +
      '<div class="vy-load-sun" aria-hidden="true"></div>' + SKYLINE +
      '<div class="vy-load-card">' +
      '<div class="vy-load-logo">VYRAZE</div>' +
      '<div class="vy-load-tag" id="vy-load-tag">La ville est à toi</div>' +
      '<div class="vy-load-ctx" id="vy-load-ctx" hidden>' +
      '<div class="vy-ctx-car" id="vy-ctx-car"></div>' +
      '<div class="vy-ctx-txt"><small id="vy-ctx-k"></small><b id="vy-ctx-v"></b><span id="vy-ctx-s"></span></div>' +
      '</div>' +
      '<div class="vy-load-spin" aria-hidden="true"><i></i></div>' +
      '<div class="vy-load-bar" aria-hidden="true"><i id="vy-load-fill"></i><u></u></div>' +
      '<div class="vy-load-step" id="vy-load-step">Chargement…</div>' +
      '<ol class="vy-load-steps" id="vy-load-steps" hidden></ol>' +
      '<div class="vy-load-detail" id="vy-load-detail"></div>' +
      '<div class="vy-load-tip" id="vy-load-tip"></div>' +
      '<button type="button" class="vy-load-retry" id="vy-load-retry" hidden>Recharger le jeu</button>' +
      '</div>';
  }

  function ensureOverlay() {
    var el = document.getElementById('vy-loading');
    if (!el) {
      el = document.createElement('div');
      el.id = 'vy-loading';
      el.setAttribute('hidden', '');
      document.body.appendChild(el);
    }
    el.className = 'vy-loading';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    if (!el.querySelector('#vy-load-steps')) el.innerHTML = markup();   /* remplace l'ancien contenu statique */
    var retry = document.getElementById('vy-load-retry');
    if (retry && !retry._b) { retry._b = 1; retry.addEventListener('click', function () { window.location.reload(); }); }
    return el;
  }

  var overlay = null, E = {};
  var visible = false, tipTimer = null, hideTimer = null, tipIdx = 0, creepTimer = null, creepP = 0;

  function els() {
    if (!overlay) {
      overlay = ensureOverlay();
      ['fill', 'step', 'steps', 'detail', 'tip', 'tag', 'ctx'].forEach(function (k) { E[k] = document.getElementById('vy-load-' + k); });
      E.car = document.getElementById('vy-ctx-car'); E.ck = document.getElementById('vy-ctx-k');
      E.cv = document.getElementById('vy-ctx-v'); E.cs = document.getElementById('vy-ctx-s');
    }
    return overlay;
  }

  function nextTip() {
    if (!E.tip) return;
    E.tip.textContent = TIPS[tipIdx % TIPS.length];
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

  /* Attend que le jeu ait fini de recompiler : on ne cache l'écran qu'après
     quelques images fluides d'affilée (les shaders se compilent à la première
     image rendue après le changement, pas pendant). */
  function settle(opts) {
    opts = opts || {};
    var minMs = opts.min == null ? 600 : opts.min, maxMs = opts.max || 9000, need = opts.frames || 4;
    return new Promise(function (resolve) {
      var t0 = performance.now(), last = t0, ok = 0;
      function tick(now) {
        var dt = now - last; last = now;
        ok = dt < 70 ? ok + 1 : 0;
        var el = now - t0;
        if ((ok >= need && el >= minMs) || el >= maxMs) { resolve(); return; }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  function setBar(p) {
    if (!E.fill) return;
    var bar = E.fill.parentNode;
    if (p === null || p === undefined || isNaN(p)) {
      bar.classList.add('vy-indet');
      E.fill.style.transform = '';
    } else {
      bar.classList.remove('vy-indet');
      E.fill.style.transform = 'scaleX(' + (Math.max(0, Math.min(100, p)) / 100) + ')';
    }
  }

  function renderSteps(steps, idx) {
    if (!E.steps) return;
    if (!steps || !steps.length) { E.steps.hidden = true; E.steps.innerHTML = ''; return; }
    E.steps.hidden = false;
    E.steps.innerHTML = steps.map(function (s, i) {
      return '<li class="' + (i < idx ? 'done' : i === idx ? 'cur' : '') + '"><i></i>' + esc(s) + '</li>';
    }).join('');
  }

  function renderCtx(ctx) {
    if (!E.ctx) return;
    if (!ctx) { E.ctx.hidden = true; return; }
    E.ctx.hidden = false;
    E.ck.textContent = ctx.k || '';
    E.cv.textContent = ctx.v || '';
    E.cs.textContent = ctx.s || '';
    var svg = '';
    if (ctx.car) {
      try { if (window.RacePlus && RacePlus.silhouette) svg = RacePlus.silhouette(ctx.car.type, ctx.car.color, { shadow: true }); } catch (e) { }
    }
    E.car.innerHTML = svg;
    E.car.style.display = svg ? '' : 'none';
    E.ctx.classList.toggle('vy-has-car', !!svg);
  }

  /* progression qui avance toute seule vers ~90 % pendant les étapes lourdes
     (on ne peut pas mesurer un travail synchrone : la barre reste honnête
     en ne dépassant jamais 92 % avant la fin réelle) */
  function startCreep(from, cap, rate) {
    clearInterval(creepTimer); creepP = from;
    creepTimer = setInterval(function () { creepP += (cap - creepP) * (rate || 0.08); setBar(creepP); }, 120);
  }
  function stopCreep() { clearInterval(creepTimer); creepTimer = null; }

  var VyLoading = {
    _busy: false,
    paint: paint,
    settle: settle,
    show: function (opts) {
      opts = opts || {};
      els();
      clearTimeout(hideTimer);
      overlay.classList.remove('vy-out', 'vy-err');
      overlay.removeAttribute('hidden');
      visible = true;
      if (E.step) E.step.textContent = opts.step || 'Chargement…';
      if (E.detail) E.detail.textContent = opts.detail || '';
      if (E.tag) E.tag.textContent = opts.tag || 'La ville est à toi';
      renderCtx(opts.ctx || null);
      this._steps = opts.steps || null; this._stepIdx = opts.stepIndex || 0;
      renderSteps(this._steps, this._stepIdx);
      stopCreep();
      if (typeof opts.progress === 'number') { setBar(opts.progress); if (opts.creep) startCreep(opts.progress, opts.creep); }
      else setBar(null);
      var retry = document.getElementById('vy-load-retry');
      if (retry) retry.hidden = true;
      clearInterval(tipTimer);
      nextTip();
      tipTimer = setInterval(nextTip, 4000);
      return this;
    },
    setProgress: function (p, step, detail) {
      els();
      if (step && E.step) E.step.textContent = step;
      if (detail !== undefined && E.detail) E.detail.textContent = detail;
      stopCreep();
      setBar(p);
      return this;
    },
    /* passe à l'étape n de la liste (✓ pour les précédentes) */
    setStep: function (idx, p, detail) {
      els();
      this._stepIdx = idx;
      if (this._steps) {
        if (E.step && this._steps[idx]) E.step.textContent = this._steps[idx];
        renderSteps(this._steps, idx);
      }
      if (detail !== undefined && E.detail) E.detail.textContent = detail;
      if (typeof p === 'number') { stopCreep(); setBar(p); startCreep(p, Math.min(96, p + 22), 0.06); }
      return this;
    },
    hide: function () {
      if (!overlay || !visible) return this;
      visible = false;
      stopCreep();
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
    /* Étape lourde et synchrone, encadrée par l'écran : on montre l'écran,
       on laisse le navigateur le peindre, on travaille, on attend que le jeu
       ait fini de recompiler, puis on affiche « prêt » et on masque. */
    runHeavy: function (step, detail, fn, opts) {
      var self = this;
      opts = opts || {};
      if (this._busy) { return fn(); }
      this._busy = true;
      this.show({ step: step, detail: detail, progress: 10, creep: 90, ctx: opts.ctx, steps: opts.steps, stepIndex: 0, tag: opts.tag });
      return paint().then(function () {
        try { fn(); } catch (e) { console.warn('chargement : étape en échec', e); }
        self.setProgress(96, opts.doneStep || 'Finalisation…', detail);
        return settle({ min: opts.min == null ? 700 : opts.min });
      }).then(function () {
        self.setProgress(100, 'C\'est prêt !', '');
        if (self._steps) renderSteps(self._steps, self._steps.length);
        return new Promise(function (r) { setTimeout(r, 220); });
      }).then(function () { self.hide(); self._busy = false; })
        .catch(function () { self._busy = false; self.hide(); });
    },
  };
  window.VyLoading = VyLoading;

  function qualityName(k) {
    try { if (typeof QUALITY !== 'undefined' && QUALITY[k]) return QUALITY[k].name; } catch (e) { }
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
      var name = qualityName(k), same = (k === Game.qKey);
      VyLoading.runHeavy(
        same ? 'Application des réglages…' : 'Application de la qualité…',
        'Ombres, résolution et densité en cours de réglage. L\'image peut se figer un instant, c\'est normal.',
        function () { origQuality(k, initial, auto); },
        {
          ctx: { k: same ? 'Réglages' : 'Qualité graphique', v: name, s: QDESC[k] || '' },
          steps: ['Application de la qualité…', 'Recompilation des ombres et des matières…', 'Chargement du monde…'],
          tag: 'Qualité graphique',
        }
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
          function () { origMode(fluid); },
          {
            ctx: { k: 'Mode d\'affichage', v: fluid ? 'Fluidité' : 'Beauté', s: fluid ? 'Vue courte · plus d\'images par seconde' : 'Vue lointaine · image plus détaillée' },
            steps: ['Changement de mode…', 'Chargement du monde…'], tag: 'Affichage',
          }
        );
      };
    }
  }

  /* ---------- course : circuit -> voiture -> grille, puis retour ---------- */
  function raceCtx() {
    var circuit = 'Circuit de Port-Azur', car = '', type = null, color = 0x888888;
    try { var c = RaceMode.circuit && RaceMode.circuit(); if (c && c.name) circuit = c.name; } catch (e) { }
    try { type = RaceMode.carType; car = RaceMode.carName(type) || ''; } catch (e) { }
    try { var d = RaceMode.CARS.filter(function (x) { return x.type === type; })[0]; if (d) color = d.color; } catch (e) { }
    return { k: 'Course', v: circuit, s: car, car: type ? { type: type, color: color } : null };
  }

  function wrapRace() {
    if (typeof RaceMode === 'undefined' || RaceMode._vyLoadWrapped) return;
    RaceMode._vyLoadWrapped = true;
    var orig = RaceMode.startRace.bind(RaceMode);
    var steps = ['Chargement du circuit…', 'Chargement de la voiture…', 'Préparation de la grille…'];
    RaceMode.startRace = function () {
      if (RaceMode.active || VyLoading._busy) return;
      VyLoading._busy = true;
      var ctx = raceCtx();
      VyLoading.show({ step: steps[0], detail: ctx.v + (ctx.s ? ' · ' + ctx.s : '') + ' — la ville se prépare autour de la ligne de départ.', steps: steps, stepIndex: 0, progress: 8, creep: 40, ctx: ctx, tag: 'Mode Course' });
      paint().then(function () {
        try { RaceMode.buildRoute(RaceMode.circuit()); } catch (e) { console.warn('chargement : tracé', e); }   /* mis en cache : startRace le réutilise */
        VyLoading.setStep(1, 45);
        /* vrai modèle 3D de la voiture (car-models.js) : on attend le fichier, au plus 12 s ; sinon voiture d'origine */
        return (window.CarModels ? CarModels.ensure(ctx.car && ctx.car.type, 12000) : Promise.resolve(false)).then(paint, paint);
      }).then(function () {
        try { VyLoading._busy = false; orig(); } catch (e) { console.warn('chargement : départ de course', e); } finally { VyLoading._busy = true; }
        VyLoading.setStep(2, 80);
        return paint();
      }).then(function () {
        return settle({ min: 900 });
      }).then(function () {
        VyLoading.setProgress(100, 'À vos marques !', '');
        renderSteps(steps, steps.length);
        /* le compte à rebours ne doit pas s'être écoulé sous l'écran de chargement */
        try { if (RaceMode.active && RaceMode.stage === 'count') { RaceMode.count = 3.6; RaceMode.countShow('3'); } } catch (e) { }
        return new Promise(function (r) { setTimeout(r, 260); });
      }).then(function () { VyLoading.hide(); VyLoading._busy = false; })
        .catch(function () { VyLoading.hide(); VyLoading._busy = false; });
    };
    if (RaceMode.quitToCity && !RaceMode._vyLoadQuit) {
      RaceMode._vyLoadQuit = true;
      var origQuit = RaceMode.quitToCity.bind(RaceMode);
      RaceMode.quitToCity = function () {
        if (VyLoading._busy) return origQuit();
        VyLoading.runHeavy('Retour à la ville…', 'Ta voiture d\'origine reprend sa place.', function () { origQuit(); }, {
          ctx: { k: 'Mode', v: 'GTA · Monde ouvert', s: 'Retour à ta carrière' },
          steps: ['Retour à la ville…', 'Chargement du monde…'], tag: 'Mode GTA', min: 500,
        });
      };
    }
  }

  /* ---------- lancement de la partie (« Prendre le volant », mode GTA) ---------- */
  function watchGoButton() {
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('#go') : null;
      if (!t || t.disabled || VyLoading._busy) return;
      VyLoading.show({
        step: 'Lancement de la partie…',
        detail: 'Derniers réglages avant de prendre le volant…',
        progress: 15, creep: 90,
        ctx: { k: 'Mode', v: 'GTA · Monde ouvert', s: 'Ta carrière continue' },
        steps: ['Lancement de la partie…', 'Chargement du monde…'], tag: 'Mode GTA',
      });
      var n = 0;
      var iv = setInterval(function () {
        n += 1;
        var st = document.getElementById('start');
        if ((st && st.classList.contains('hide')) || n > 12) {
          clearInterval(iv);
          VyLoading.setProgress(100, 'C\'est parti !', '');
          setTimeout(function () { VyLoading.hide(); }, 300);
        }
      }, 200);
    }, true);
  }

  /* ---------- démarrage du jeu : suivre la préparation existante ---------- */
  var BOOT_STEPS = ['Génération de la ville…', 'Chargement des voitures…', 'Compilation des shaders…'];
  function watchBoot() {
    var started = performance.now();
    var iv = setInterval(function () {
      var loadEl = document.getElementById('loading');
      var go = document.getElementById('go');
      var start = document.getElementById('start');
      if (start && start.classList.contains('hide')) { clearInterval(iv); return; }
      if (loadEl && (loadEl.dataset.err || /^Erreur/.test(loadEl.textContent || ''))) {
        clearInterval(iv);
        VyLoading.showError(loadEl.textContent || 'Erreur au démarrage.');
        return;
      }
      /* L'écran-titre (splash) a déjà sa propre barre de progression :
         on n'affiche l'écran de chargement qu'une fois qu'il est parti. */
      if (document.getElementById('lz-splash')) return;
      if (!go || VyLoading._busy) return;
      var pct = null;
      try { pct = parseFloat(go.style.getPropertyValue('--p')); if (isNaN(pct)) pct = null; } catch (e) { }
      if (pct === null) {
        var m = /(\d+)\s*%/.exec(go.textContent || '');
        if (m) pct = parseFloat(m[1]);
      }
      if (!go.disabled) {
        clearInterval(iv);
        if (visible) {
          VyLoading.setProgress(100, 'Ville prête — bon jeu !', '');
          renderSteps(BOOT_STEPS, BOOT_STEPS.length);
          setTimeout(function () { VyLoading.hide(); }, 450);
        }
        return;
      }
      var si = pct === null ? 0 : pct < 45 ? 0 : pct < 85 ? 1 : 2;
      if (!visible) VyLoading.show({ step: BOOT_STEPS[si], steps: BOOT_STEPS, stepIndex: si, progress: pct, detail: 'Chargement du monde, des voitures et des shaders…', tag: 'La ville est à toi' });
      VyLoading.setStep(si);
      VyLoading.setProgress(pct, BOOT_STEPS[si] + (pct !== null ? ' ' + Math.round(pct) + ' %' : ''), 'Chargement du monde, des voitures et des shaders…');
      if (performance.now() - started > 120000) { clearInterval(iv); VyLoading.hide(); }
    }, 200);
  }

  function init() {
    els();
    wrapQuality();
    wrapRace();
    watchGoButton();
    watchBoot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
