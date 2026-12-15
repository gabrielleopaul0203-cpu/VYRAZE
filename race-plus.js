/* =====================================================================
   Vyraze — Course : visuels, guidage, physique (race-plus.js, v68)
   ---------------------------------------------------------------------
   S'ajoute à race.js SANS toucher à game.js ni au mode GTA :
   - on enveloppe des méthodes de RaceMode (renderSetup, setMarker,
     update, chooseMode) ;
   - la physique propre à la course est posée sur l'INSTANCE de la voiture
     de course (Game.player) au départ ; à la fin de la course, la voiture
     d'origine de la carrière est recréée par race.js : le mode GTA ne voit
     jamais ces réglages ;
   - les collisions du décor passent par Collide.extra et sont retirées à la
     fin de la course.
   Pour ajouter une voiture plus tard : RacePlus.registerCar({ type, color,
   tag, blurb, persona, profile }) — la silhouette, les stats et la carte se
   fabriquent toutes seules à partir de CAR_TYPES.
   Chargé après race.js et loading.js.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof RaceMode === 'undefined' || window.RacePlus) return;
  const R = RaceMode;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => R.esc(s);
  const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
  const mix = (c, t, k) => {   /* mélange d'une couleur 0xRRGGBB vers t (0..255) */
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    const f = (x) => Math.round(x + (t - x) * k);
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  };

  /* =====================================================================
     1. Fiches des voitures : classe, description, personnalité
     ===================================================================== */
  const CAR_INFO = {
    super:  { tag: 'Hypercar', cls: 'sport', persona: 'Polyvalente · très rapide', blurb: 'La Saetta : la référence du jeu. Rapide, stable et précise, elle pardonne peu quand on force trop.' },
    sport:  { tag: 'Sportive', cls: 'sport', persona: 'Exigeante · adhérence max', blurb: 'Accroche énorme et direction vive, mais l\'arrière décroche vite si tu brusques les gaz en sortie de virage.' },
    coupe:  { tag: 'Coupé', cls: 'sport', persona: 'Équilibrée · fun', blurb: 'Un coupé léger et rapide. Bon freinage, drift facile quand on freine en entrant dans un virage.' },
    muscle: { tag: 'Muscle car', cls: 'muscle', persona: 'Puissante · lourde', blurb: 'Un gros V8 : démarrage brutal, patine à l\'accélération, freinage long. Du caractère, il faut la dompter.' },
    sedan2: { tag: 'Berline', cls: 'daily', persona: 'Stable · facile', blurb: 'Confortable et prévisible. Rapide sur les longues lignes droites, jamais piégeuse.' },
    cross:  { tag: 'Crossover', cls: 'daily', persona: 'Stable · tolérante', blurb: 'Haute et sûre. Elle ne drifte presque pas : parfaite pour finir la course sans risque.' },
    hatch2: { tag: 'Compacte', cls: 'daily', persona: 'Agile · joueuse', blurb: 'Légère et vive : elle change de direction en un éclair. Peu puissante, mais elle gagne dans les virages.' },
    city:   { tag: 'Citadine', cls: 'daily', persona: 'Maniable · lente', blurb: 'La plus lente, mais la plus maniable. Idéale pour apprendre le circuit sans stress.' },
    suv:    { tag: 'SUV', cls: 'heavy', persona: 'Lourd · sûr', blurb: 'Lourd et haut : il freine tard et penche dans les virages, mais il reste très stable.' },
    pickup: { tag: 'Pick-up', cls: 'heavy', persona: 'Très lourd · costaud', blurb: 'Le plus lourd : accélération douce, gros freinage à prévoir. Il encaisse les chocs sans broncher.' },
  };
  const CLASSES = [['all', 'Toutes'], ['mine', 'Mon garage'], ['sport', 'Sportives'], ['muscle', 'Muscle'], ['daily', 'Quotidiennes'], ['heavy', 'Lourds']];

  /* =====================================================================
     2. Physique de course, voiture par voiture (appliquée à l'instance)
        thr    : montée de l'accélérateur (plus bas = plus progressif)
        brkRise: montée du frein (plus bas = freinage plus progressif)
        brake  : décélération visée au freinage (m/s²) -> brakeF = masse x brake
        gripMul: adhérence relative · tc : antipatinage (bas = patine)
        esc    : aide de stabilité (bas = plus de liberté) · steerMul : vivacité
        drift  : combien l'arrière se délie en freinant dans un virage
        stab   : raideur de l'essieu arrière (>1 = plus stable, moins de glisse)
        cg     : hauteur du centre de gravité (x) · bias : part du freinage à l'avant
     ===================================================================== */
  const PROFILE = {
    super:  { thr: 3.4, brkRise: 7.0, brake: 10.6, gripMul: 1.00, tc: 0.70, esc: 0.80, steerMul: 1.00, drift: 0.40, stab: 1.10, cg: 0.90, bias: 0.86 },
    sport:  { thr: 3.8, brkRise: 8.0, brake: 10.8, gripMul: 1.03, tc: 0.55, esc: 0.55, steerMul: 1.05, drift: 0.50, stab: 1.10, cg: 0.90, bias: 0.86 },
    coupe:  { thr: 3.2, brkRise: 7.0, brake: 10.0, gripMul: 1.02, tc: 0.65, esc: 0.70, steerMul: 1.00, drift: 0.50, stab: 1.10, cg: 0.90, bias: 0.86 },
    muscle: { thr: 2.1, brkRise: 5.5, brake: 8.8, gripMul: 0.93, tc: 0.42, esc: 0.60, steerMul: 0.92, drift: 0.50, stab: 1.10, cg: 0.90, bias: 0.86 },
    sedan2: { thr: 2.6, brkRise: 6.0, brake: 9.0, gripMul: 1.00, tc: 0.80, esc: 1.00, steerMul: 1.00, drift: 0.15, stab: 1.15, cg: 0.75, bias: 0.88 },
    cross:  { thr: 2.4, brkRise: 5.5, brake: 8.6, gripMul: 0.98, tc: 0.85, esc: 1.00, steerMul: 0.98, drift: 0.08, stab: 1.30, cg: 0.60, bias: 0.88 },
    hatch2: { thr: 2.9, brkRise: 6.5, brake: 9.4, gripMul: 1.04, tc: 0.80, esc: 1.00, steerMul: 1.10, drift: 0.25, stab: 1.25, cg: 0.70, bias: 0.86 },
    city:   { thr: 3.0, brkRise: 6.5, brake: 9.0, gripMul: 1.08, tc: 0.85, esc: 1.00, steerMul: 1.15, drift: 0.10, stab: 1.30, cg: 0.60, bias: 0.88 },
    suv:    { thr: 2.2, brkRise: 5.0, brake: 8.2, gripMul: 0.97, tc: 0.90, esc: 1.00, steerMul: 0.95, drift: 0.06, stab: 1.30, cg: 0.60, bias: 0.88 },
    pickup: { thr: 1.9, brkRise: 4.5, brake: 7.7, gripMul: 0.93, tc: 0.60, esc: 0.90, steerMul: 0.90, drift: 0.10, stab: 1.20, cg: 0.65, bias: 0.88 },
  };
  const DEF_PROFILE = { thr: 2.6, brkRise: 6.0, brake: 8.6, gripMul: 1.0, tc: 0.75, esc: 0.9, steerMul: 1.0, drift: 0.12, stab: 1.15, cg: 0.75, bias: 0.88 };

  /* Mesures de référence (simulateur, voiture de course) : sert à afficher
     des chiffres vrais sur les cartes. Une voiture ajoutée plus tard sans
     mesure reçoit une estimation à partir de sa masse et de son couple. */
  const KNOWN = {
    super:  { top: 315, t100: 2.9 }, sport: { top: 317, t100: 3.4 }, coupe: { top: 295, t100: 4.2 },
    muscle: { top: 296, t100: 4.8 }, sedan2: { top: 245, t100: 5.7 }, cross: { top: 193, t100: 7.7 },
    hatch2: { top: 191, t100: 7.9 }, city: { top: 159, t100: 10.5 }, suv: { top: 212, t100: 6.9 }, pickup: { top: 218, t100: 6.3 },
  };

  function driveOf(type) {
    try { const T = CAR_TYPES[type]; if (T && T.drive) return T.drive; } catch (e) { }
    return { mass: 1550, maxT: 720, grip: 1.0, steerRate: 2.6 };   /* Saetta : valeurs par défaut de Vehicle */
  }
  function profileOf(type) { return PROFILE[type] || DEF_PROFILE; }
  function statsOf(type) {
    const d = driveOf(type), P = profileOf(type), K = KNOWN[type];
    const t100 = K ? K.t100 : clamp(1.2 + (d.mass || 1500) / (d.maxT || 400) * 1.0, 2.5, 12);
    const top = K ? K.top : clamp(120 + (d.maxT || 400) * 0.3, 140, 330);
    const grip = (d.grip || 1) * P.gripMul * (0.82 + 0.18 * ((d.steerRate || 2.6) * P.steerMul) / 2.6);
    return {
      top, t100, grip,
      speed: clamp((top - 140) / (330 - 140), 0.05, 1),
      accel: clamp(1 - (t100 - 2.6) / (11 - 2.6), 0.05, 1),
      handling: clamp((grip - 0.8) / (1.2 - 0.8), 0.05, 1),
      weight: d.mass || 1550,
    };
  }
  function infoOf(type) {
    const i = CAR_INFO[type] || {};
    let nm = R.carName(type);
    return { name: nm, tag: i.tag || 'Voiture', cls: i.cls || 'daily', persona: i.persona || '', blurb: i.blurb || '' };
  }

  /* =====================================================================
     3. Silhouette d'une voiture, dessinée à partir de ses vraies cotes
        (CAR_TYPES : profil, toit, empattement, roues) -> marche pour toute
        voiture ajoutée, sans image à fournir.
     ===================================================================== */
  function silhouette(type, color, opts) {
    opts = opts || {};
    let T = null;
    try { T = CAR_TYPES[type] || CAR_TYPES.sport; } catch (e) { }
    if (!T || !T.top) return '';
    const L = T.L, wb = T.wb, wR = T.wR, fo = T.fo, clr = T.clr || 0.15, gh = T.gh;
    const top = T.top.slice().sort((a, b) => a[0] - b[0]);
    const roof = gh && gh.roof ? gh.roof : Math.max.apply(null, top.map((p) => p[1])) + 0.4;
    const W = L + 0.5, H = Math.max(roof, 1.2) + 0.35, S = 100;
    const X = (z) => Math.round((z + L / 2 + 0.25) * S), Y = (h) => Math.round((H - h) * S);
    const beltAt = (z) => {
      for (let i = 1; i < top.length; i++) if (z <= top[i][0]) { const a = top[i - 1], b = top[i], t = (z - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * t; }
      return top[top.length - 1][1];
    };
    const bot = Math.max(clr + 0.06, 0.2);
    let body = 'M' + X(top[0][0]) + ' ' + Y(bot);
    top.forEach((p) => { body += ' L' + X(p[0]) + ' ' + Y(p[1]); });
    body += ' L' + X(top[top.length - 1][0]) + ' ' + Y(bot) + ' Z';
    let glass = '';
    if (gh && gh.zA !== undefined) {
      const bA = beltAt(gh.zA), bD = beltAt(gh.zD);
      glass = 'M' + X(gh.zA) + ' ' + Y(bA) + ' L' + X(gh.zB) + ' ' + Y(gh.roof) + ' L' + X(gh.zC) + ' ' + Y(gh.roof) + ' L' + X(gh.zD) + ' ' + Y(bD) + ' Z';
    }
    const zf = L / 2 - fo, zr = zf - wb;
    const id = 'rpg' + Math.random().toString(36).slice(2, 7);
    const col = color === undefined || color === null ? 0x8b8f94 : color;
    const wheel = (z) => '<circle cx="' + X(z) + '" cy="' + Y(wR) + '" r="' + Math.round(wR * S) + '" fill="#0c0c10"/><circle cx="' + X(z) + '" cy="' + Y(wR) + '" r="' + Math.round(wR * S * 0.55) + '" fill="#9aa0ad"/><circle cx="' + X(z) + '" cy="' + Y(wR) + '" r="' + Math.round(wR * S * 0.2) + '" fill="#1a1c22"/>';
    return '<svg viewBox="0 0 ' + Math.round(W * S) + ' ' + Math.round((H + 0.15) * S) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(R.carName(type)) + '">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + mix(col, 255, 0.38) + '"/><stop offset=".55" stop-color="' + hex(col) + '"/><stop offset="1" stop-color="' + mix(col, 0, 0.45) + '"/></linearGradient>' +
      '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fb4d8"/><stop offset="1" stop-color="#1b2740"/></linearGradient></defs>' +
      (opts.shadow ? '<ellipse cx="' + Math.round(W * S / 2) + '" cy="' + Y(0) + '" rx="' + Math.round(L * S * 0.48) + '" ry="' + Math.round(S * 0.07) + '" fill="rgba(0,0,0,.45)"/>' : '') +
      '<path d="' + body + '" fill="url(#' + id + ')" stroke="rgba(255,255,255,.42)" stroke-width="3" stroke-linejoin="round"/>' +
      (glass ? '<path d="' + glass + '" fill="url(#' + id + 'g)" stroke="rgba(255,255,255,.3)" stroke-width="2" stroke-linejoin="round"/>' : '') +
      wheel(zf) + wheel(zr) + '</svg>';
  }

  /* =====================================================================
     4. Écran d'accueil + panneau de préparation : cartes et visuels
     ===================================================================== */
  const ICON_GTA = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M4 42V22h8v-8h10v14h6V10h10v32z" fill="currentColor" opacity=".9"/><path d="M14 20h2v4h-2zm0 8h2v4h-2zm14-14h2v4h-2zm0 8h2v4h-2zm8-10h2v4h-2z" fill="#0b0c14"/></svg>';
  const ICON_RACE = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 6v38" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><path d="M10 8h28l-6 8 6 8H10z" fill="currentColor"/><path d="M14 8h6v5h-6zm12 0h6v5h-6zm-6 5h6v5h-6zm12 0h6v5h-6z" fill="#0b0c14" opacity=".75"/></svg>';

  function upgradeHome() {
    const g = $('race-mode-gta'), r = $('race-mode-race');
    if (g && !g._rp) { g._rp = 1; g.innerHTML = '<i class="rp-ico">' + ICON_GTA + '</i><span><b>GTA</b><small>Monde ouvert · ta carrière</small></span>'; }
    if (r && !r._rp) { r._rp = 1; r.innerHTML = '<i class="rp-ico">' + ICON_RACE + '</i><span><b>Course</b><small>Chrono · Circuit de Port-Azur</small></span>'; }
  }

  function skeleton() {
    const setup = $('race-setup'); if (!setup) return;
    const panel = setup.querySelector('.race-panel'); if (!panel || panel._rp) return;
    panel._rp = 1; panel.classList.add('rp-panel');
    const keepNote = panel.querySelector('.race-note');
    panel.innerHTML =
      '<header class="rp-head"><div class="rp-sun" aria-hidden="true"></div>' +
      '<div class="rp-title"><small>Mode Course</small><h2>Circuit de <em>Port-Azur</em></h2>' +
      '<p>Choisis ta voiture, fais le meilleur temps. Le mode GTA reste intact : pour y jouer, ferme ce panneau.</p></div></header>' +
      '<div class="rp-body">' +
      '<section class="rp-left"><h3>Circuit</h3><div class="race-grid circuits" id="race-circuits"></div>' +
      '<h3>Ta voiture</h3><div class="rp-filters" id="rp-filters"></div><div class="race-grid cars" id="race-cars"></div></section>' +
      '<aside class="rp-detail" id="rp-detail"></aside></div>' +
      '<div class="race-best" id="race-best"></div>' +
      '<div class="race-acts"><button type="button" id="race-start">Démarrer la course</button>' +
      '<button type="button" class="ghost" id="race-close">Fermer</button>' +
      '<button type="button" class="ghost" id="race-back-gta" hidden>Retour à la ville (GTA)</button></div>' +
      '<p class="race-note">En course : Z Q S D (ou flèches) pour conduire, Espace = frein à main, C = caméra, R = remise sur la piste (+5 s), F1 = aide des touches.</p>';
    $('race-start').onclick = () => R.startFromMenu();
    $('race-close').onclick = () => R.closeSetup();
    $('race-back-gta').onclick = () => { R.closeSetup(); R.quitToCity(); };
    void keepNote;
  }

  function bar(label, v, val) {
    return '<div class="rp-bar"><span>' + label + '</span><i><u style="width:' + Math.round(v * 100) + '%"></u></i><em>' + val + '</em></div>';
  }
  function fmtT(s) { return s.toFixed(1).replace('.', ','); }

  function renderDetail() {
    const box = $('rp-detail'); if (!box) return;
    const type = R.carType, def = R.CARS.filter((c) => c.type === type)[0] || R.CARS[0];
    if (!def) { box.innerHTML = ''; return; }
    const I = infoOf(def.type), S = statsOf(def.type), own = R.owned(def.type);
    box.innerHTML =
      '<div class="rp-big">' + silhouette(def.type, def.color, { shadow: true }) + '</div>' +
      '<div class="rp-dname"><b>' + esc(I.name) + '</b>' + (own ? '<span class="rp-badge own">✔ Dans ton garage</span>' : '<span class="rp-badge">Voiture du jeu</span>') + '</div>' +
      '<div class="rp-dtag">' + esc(I.tag) + ' · ' + esc(I.persona) + '</div>' +
      '<p class="rp-blurb">' + esc(I.blurb) + '</p>' +
      '<div class="rp-bars big">' +
      bar('Vitesse', S.speed, Math.round(S.top) + ' km/h') +
      bar('Accélération', S.accel, '0-100 : ' + fmtT(S.t100) + ' s') +
      bar('Tenue de route', S.handling, S.handling > 0.7 ? 'précise' : S.handling > 0.4 ? 'correcte' : 'lourde') +
      '</div>';
  }

  function renderSetup() {
    skeleton(); upgradeHome();
    const ch = $('race-circuits'), cars = $('race-cars'), best = $('race-best'), fl = $('rp-filters');
    if (!ch || !cars) return;
    ch.innerHTML = R.CIRCUITS.map((c) => {
      const b = R.best(c.id), rt = R._routes && R._routes[c.id];
      return '<button type="button" class="race-card rp-circ' + (c.id === R.circuitId ? ' sel' : '') + '" data-circuit="' + c.id + '">' +
        '<b>🏁 ' + esc(c.name) + '</b><span>' + esc(c.desc) + '</span>' +
        '<span class="rp-chips"><em>' + esc(c.sub) + '</em><em>' + (rt ? (rt.len / 1000).toFixed(1).replace('.', ',') + ' km' : '≈ 3 km') + '</em><em>' + c.laps + ' tour</em>' +
        (b ? '<em class="gold">⏱ ' + R.fmt(b) + '</em>' : '<em>Pas encore de temps</em>') + '</span></button>';
    }).join('');
    ch.querySelectorAll('[data-circuit]').forEach((btn) => { btn.onclick = () => { R.circuitId = btn.dataset.circuit; try { localStorage.setItem('vyraze.race.circuit', R.circuitId); } catch (e) { } renderSetup(); }; });

    const flt = R._rpFilter || 'all';
    fl.innerHTML = CLASSES.map((c) => '<button type="button" data-f="' + c[0] + '" class="' + (flt === c[0] ? 'on' : '') + '">' + c[1] + '</button>').join('');
    fl.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { R._rpFilter = b.dataset.f; renderSetup(); }; });

    const list = R.CARS.filter((c) => { try { return typeof CAR_TYPES === 'undefined' || !!CAR_TYPES[c.type] || c.type === 'super'; } catch (e) { return true; } })
      .filter((c) => flt === 'all' ? true : flt === 'mine' ? R.owned(c.type) : infoOf(c.type).cls === flt);
    cars.innerHTML = list.length ? list.map((c) => {
      const I = infoOf(c.type), S = statsOf(c.type), own = R.owned(c.type);
      return '<button type="button" class="rp-card' + (c.type === R.carType ? ' sel' : '') + (own ? ' mine' : '') + '" data-car="' + c.type + '" style="--c:' + hex(c.color) + '">' +
        (own ? '<span class="rp-badge own">✔ À toi</span>' : '') +
        '<div class="rp-prev">' + silhouette(c.type, c.color, { shadow: true }) + '</div>' +
        '<div class="rp-name"><b>' + esc(I.name) + '</b><small>' + esc(I.tag) + '</small></div>' +
        '<div class="rp-bars">' + bar('Vit.', S.speed, '') + bar('Acc.', S.accel, '') + bar('Tenue', S.handling, '') + '</div></button>';
    }).join('') : '<p class="rp-empty">Aucune voiture dans cette catégorie' + (flt === 'mine' ? ' : achète-en une en mode GTA.' : '.') + '</p>';
    cars.querySelectorAll('[data-car]').forEach((btn) => { btn.onclick = () => { R.carType = btn.dataset.car; try { localStorage.setItem('vyraze.race.car', R.carType); } catch (e) { } renderSetup(); }; });
    renderDetail();

    const b = R.best();
    if (best) best.innerHTML = b ? '⏱ <b>Meilleur temps : ' + R.fmt(b) + '</b> sur ' + esc(R.circuit().name) + ' — essaie de faire mieux !'
      : '⏱ Pas encore de temps sur ' + esc(R.circuit().name) + ' — premier essai, le chrono est à toi.';
  }
  R.renderSetup = renderSetup;

  const chooseMode0 = R.chooseMode.bind(R);
  R.chooseMode = function (mode) {
    chooseMode0(mode);
    const st = $('start'); if (st) st.classList.toggle('rp-race', mode === 'race');
  };

  /* =====================================================================
     5. Marqueurs des points de passage : visibles de loin
        (même signature que race.js : setMarker(k, x, z, couleur, h, r, pulse);
        couleur 0xffffff = dernier point = ligne d'arrivée)
     ===================================================================== */
  let checkerTex = null;
  function checker() {
    if (checkerTex) return checkerTex;
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 8;
    const g = cv.getContext('2d');
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 4, y * 4, 4, 4); }
    checkerTex = new THREE.CanvasTexture(cv); checkerTex.wrapS = THREE.RepeatWrapping; checkerTex.repeat.set(3, 1);
    return checkerTex;
  }
  R.buildMarkers = function () {
    this.clearMarkers();
    if (typeof THREE === 'undefined' || !Game || !Game.scene) return;
    const grp = new THREE.Group();
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true); cyl.translate(0, 0.5, 0);
    const ringG = new THREE.RingGeometry(0.78, 1, 48); ringG.rotateX(-Math.PI / 2);
    const discG = new THREE.CircleGeometry(1, 40); discG.rotateX(-Math.PI / 2);
    const chkG = new THREE.RingGeometry(0.62, 0.8, 48); chkG.rotateX(-Math.PI / 2);
    const gemG = new THREE.OctahedronGeometry(1, 0);
    const mat = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }, o));
    this._markerMats = [];
    for (let k = 0; k < 2; k++) {
      const g = new THREE.Group();
      const beam = new THREE.Mesh(cyl, mat({ color: 0x19d3e6, opacity: 0.3 })), core = new THREE.Mesh(cyl, mat({ color: 0xffffff, opacity: 0.45 }));
      const ring = new THREE.Mesh(ringG, mat({ color: 0x19d3e6, opacity: 0.95 })), disc = new THREE.Mesh(discG, mat({ color: 0x19d3e6, opacity: 0.22 }));
      const chk = new THREE.Mesh(chkG, new THREE.MeshBasicMaterial({ map: checker(), transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      const gem = new THREE.Mesh(gemG, mat({ color: 0x19d3e6, opacity: 0.95 }));
      [beam, core, ring, disc, chk, gem].forEach((m) => { m.renderOrder = 4; });
      chk.visible = false;
      g.add(beam, core, disc, ring, chk, gem); g.visible = false;
      grp.add(g); this._markerMats.push({ g, beam, core, ring, disc, chk, gem });
    }
    Game.scene.add(grp); this.markers = grp;
  };
  R.setMarker = function (k, x, z, color, h, r, pulse) {
    if (!this._markerMats || !this._markerMats[k]) return;
    const m = this._markerMats[k], fin = color === 0xffffff, cur = k === 0, t = this._mt || 0;
    m.g.visible = true;
    let y = 0; try { y = World.heightAt(x, z) + 0.08; } catch (e) { }
    m.g.position.set(x, y, z);
    const col = fin ? 0xffd23a : color, R0 = cur ? (fin ? 5.2 : 4.0) : 2.6, H = cur ? (fin ? 220 : 150) : 46;
    const pul = pulse ? 1 + 0.07 * Math.sin(t * 5) : 1;
    m.beam.material.color.setHex(col); m.ring.material.color.setHex(col); m.disc.material.color.setHex(col); m.gem.material.color.setHex(col);
    m.beam.scale.set(R0 * 0.85, H, R0 * 0.85); m.core.scale.set(R0 * 0.28, H, R0 * 0.28);
    m.ring.scale.set(R0 * pul, 1, R0 * pul); m.disc.scale.set(R0, 1, R0);
    m.beam.material.opacity = (cur ? 0.26 : 0.14) + (pulse ? 0.07 * Math.sin(t * 4) : 0);
    m.core.material.opacity = cur ? 0.5 : 0.22;
    m.chk.visible = fin; if (fin) { m.chk.scale.set(R0 * 1.25, 1, R0 * 1.25); m.chk.rotation.y = t * 0.6; }
    const gs = cur ? (fin ? 2.4 : 1.7) : 1.0;
    m.gem.scale.set(gs * 0.7, gs, gs * 0.7); m.gem.rotation.y = t * 2.2;
    m.gem.position.y = (cur ? 11 : 6) + 0.7 * Math.sin(t * 2.5);
  };

  /* =====================================================================
     6. Guidage : ligne au sol, flèche, distance, mauvais sens, panneaux
     ===================================================================== */
  const NS = 96, STEP = 3.4;
  const G = { on: false, mesh: null, geo: null, tex: null, scroll: 0, frame: 0, wrongT: 0, wrong: false, stuckT: 0, signs: null, colliders: [], run: 0 };

  function chevTexture() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 64, 128);
    g.fillStyle = 'rgba(25,211,230,.20)'; g.fillRect(0, 0, 6, 128); g.fillRect(58, 0, 6, 128);
    g.lineWidth = 11; g.lineJoin = 'miter'; g.lineCap = 'butt';
    g.shadowColor = '#19d3e6'; g.shadowBlur = 10; g.strokeStyle = '#8ff3ff';
    g.beginPath(); g.moveTo(10, 100); g.lineTo(32, 56); g.lineTo(54, 100); g.stroke();
    const t = new THREE.CanvasTexture(cv); t.wrapT = THREE.RepeatWrapping; t.wrapS = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
    return t;
  }
  function buildRibbon() {
    disposeRibbon();
    if (typeof THREE === 'undefined' || !Game.scene) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 2 * 3), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(NS * 2 * 2), 2));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NS * 2 * 4), 4));
    const idx = new Uint16Array((NS - 1) * 6);
    for (let i = 0; i < NS - 1; i++) { const a = i * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6); }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    G.tex = chevTexture();
    const mat = new THREE.MeshBasicMaterial({ map: G.tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    G.mesh = new THREE.Mesh(geo, mat); G.mesh.frustumCulled = false; G.mesh.renderOrder = 3; G.mesh.visible = false;
    G.geo = geo; Game.scene.add(G.mesh);
  }
  function disposeRibbon() {
    if (G.mesh) { try { Game.scene.remove(G.mesh); G.geo.dispose(); G.mesh.material.dispose(); if (G.tex) G.tex.dispose(); } catch (e) { } }
    G.mesh = G.geo = G.tex = null;
  }
  const _S = [];
  function updateRibbon(dt) {
    if (!G.mesh) return;
    const P = (typeof Route !== 'undefined') ? Route.path : null;
    if (!P || P.length < 2 || Game.mode !== 'car') { G.mesh.visible = false; return; }
    /* longueurs cumulées */
    const cum = [0]; for (let i = 1; i < P.length; i++) cum[i] = cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
    const total = cum[cum.length - 1];
    if (total < 6) { G.mesh.visible = false; return; }
    const maxD = Math.min(total, NS * STEP), n = Math.max(2, Math.min(NS, Math.floor(maxD / STEP)));
    let seg = 1; _S.length = 0;
    for (let s = 0; s < n; s++) {
      const d = 3 + (maxD - 3) * s / (n - 1);
      while (seg < P.length - 1 && cum[seg] < d) seg++;
      const a = P[seg - 1], b = P[seg], L = (cum[seg] - cum[seg - 1]) || 1, t = clamp((d - cum[seg - 1]) / L, 0, 1);
      _S.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, d });
    }
    const pos = G.geo.attributes.position.array, uv = G.geo.attributes.uv.array, col = G.geo.attributes.color.array;
    G.scroll = (G.scroll + dt * 1.6) % 1;
    for (let i = 0; i < NS; i++) {
      const s = _S[Math.min(i, _S.length - 1)], p0 = _S[Math.max(0, Math.min(i, _S.length - 1) - 1)], p1 = _S[Math.min(_S.length - 1, Math.min(i, _S.length - 1) + 1)];
      let tx = p1.x - p0.x, tz = p1.z - p0.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = tz, nz = -tx, w = 1.7;
      let h = 0; try { h = World.heightAt(s.x, s.z); } catch (e) { }
      const y = h + 0.2, o = i * 6;
      pos[o] = s.x + nx * w; pos[o + 1] = y; pos[o + 2] = s.z + nz * w;
      pos[o + 3] = s.x - nx * w; pos[o + 4] = y; pos[o + 5] = s.z - nz * w;
      const v = s.d / 7 - G.scroll;
      uv[i * 4] = 0; uv[i * 4 + 1] = v; uv[i * 4 + 2] = 1; uv[i * 4 + 3] = v;
      const f = clamp(s.d / 8, 0, 1) * (1 - Math.pow(s.d / (NS * STEP), 2.2)) * (i < _S.length ? 1 : 0);
      const c = i * 8; col[c] = col[c + 4] = 1; col[c + 1] = col[c + 5] = 1; col[c + 2] = col[c + 6] = 1; col[c + 3] = col[c + 7] = f * 0.92;
    }
    G.geo.attributes.position.needsUpdate = G.geo.attributes.uv.needsUpdate = G.geo.attributes.color.needsUpdate = true;
    G.mesh.visible = true;
  }

  /* --- panneaux chevrons aux virages --- */
  function signTexture(left) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#101018'; g.lineWidth = 8; g.strokeRect(5, 5, 246, 118);
    g.strokeStyle = '#101018'; g.lineWidth = 16; g.lineJoin = 'miter';
    for (let k = 0; k < 3; k++) {
      const cx = 64 + k * 64, dx = left ? -1 : 1;
      g.beginPath(); g.moveTo(cx - 18 * dx, 28); g.lineTo(cx + 18 * dx, 64); g.lineTo(cx - 18 * dx, 100); g.stroke();
    }
    return new THREE.CanvasTexture(cv);
  }
  function buildSigns(route) {
    clearSigns();
    if (!route || typeof THREE === 'undefined' || !Game.scene) return;
    const grp = new THREE.Group(), texL = signTexture(true), texR = signTexture(false);
    const postM = new THREE.MeshLambertMaterial({ color: 0x2a2c33 });
    const pts = route.pts || [], eq = (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.z - b.z) < 0.5;
    route.cps.forEach((cp, k) => {
      if (k >= route.cps.length - 1) return;
      const i = pts.findIndex((p) => eq(p, cp)); if (i < 1 || i >= pts.length - 1) return;
      const a = pts[i - 1], b = pts[i + 1];
      let d1x = cp.x - a.x, d1z = cp.z - a.z; const l1 = Math.hypot(d1x, d1z) || 1; d1x /= l1; d1z /= l1;
      let tx = b.x - cp.x, tz = b.z - cp.z; const l2 = Math.hypot(tx, tz) || 1; tx /= l2; tz /= l2;
      const cr = d1x * tz - d1z * tx;
      if (Math.abs(cr) < 0.35) return;
      const lx = d1z, lz = -d1x, isLeft = (tx * lx + tz * lz) > 0, sgn = isLeft ? -1 : 1;   /* panneau côté extérieur du virage */
      const px = cp.x + d1x * 12 + lx * 9 * sgn, pz = cp.z + d1z * 12 + lz * 9 * sgn;
      let gy = 0; try { gy = World.heightAt(px, pz); } catch (e) { }
      const board = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5), new THREE.MeshBasicMaterial({ map: isLeft ? texL : texR, side: THREE.DoubleSide }));
      board.position.set(px, gy + 3.2, pz); board.rotation.y = Math.atan2(-d1x, -d1z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 6), postM); post.position.set(px, gy + 1.6, pz);
      grp.add(board, post);
    });
    Game.scene.add(grp); G.signs = grp;
  }
  function clearSigns() {
    if (!G.signs) return;
    try {
      Game.scene.remove(G.signs);
      G.signs.traverse((o) => { try { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } } catch (e) { } });
    } catch (e) { }
    G.signs = null;
  }

  /* --- collisions du décor de course (pneus, poteaux) --- */
  function addColliders() {
    removeColliders();
    if (!R.decor || typeof Collide === 'undefined') return;
    Collide.extra = Collide.extra || [];
    const seen = {};
    R.decor.children.forEach((m) => {
      const g = m.geometry; if (!g || !g.parameters) return;
      let r = 0, h = 0; const p = g.parameters;
      if (g.type === 'TorusGeometry') { r = 0.5; h = 0.95; }
      else if (g.type === 'CylinderGeometry' && p.radiusTop >= 0.12 && p.radiusTop <= 0.16) { r = 0.3; h = 4; }
      else if (g.type === 'CylinderGeometry' && p.radiusTop === 0.06) { r = 0.14; h = 3.4; }
      else if (g.type === 'BoxGeometry' && p.height > 5) { r = 0.4; h = 5.5; }
      if (!r) return;
      const x = m.position.x, z = m.position.z, key = Math.round(x * 2) + ',' + Math.round(z * 2) + ',' + h;
      if (seen[key]) return; seen[key] = 1;
      let gy = m.position.y; try { gy = World.heightAt(x, z); } catch (e) { }
      const c = { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, y0: gy, y1: gy + h, type: 'tyre' };
      Collide.extra.push(c); G.colliders.push(c);
    });
  }
  function removeColliders() {
    if (typeof Collide !== 'undefined' && Collide.extra && G.colliders.length) Collide.extra = Collide.extra.filter((c) => G.colliders.indexOf(c) < 0);
    G.colliders = [];
  }

  /* --- HUD de guidage --- */
  function buildGuideUI() {
    if ($('rp-guide')) return;
    const d = document.createElement('div'); d.id = 'rp-guide';
    d.innerHTML = '<div class="rp-arrow" id="rp-arrow"><svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0 -42 L30 28 L0 12 L-30 28 Z"/></svg></div>' +
      '<div class="rp-gtxt"><b id="rp-dist">—</b><span id="rp-turn">Suis la flèche</span></div>';
    document.body.appendChild(d);
    const w = document.createElement('div'); w.id = 'rp-wrong';
    w.innerHTML = '<b>⚠ Mauvaise direction</b><span>Fais demi-tour : le prochain point est derrière toi</span>';
    document.body.appendChild(w);
    const s = document.createElement('div'); s.id = 'rp-stuck';
    s.innerHTML = 'Bloqué ? Appuie sur <kbd>R</kbd> pour te remettre sur la piste <small>(+5 s)</small>';
    document.body.appendChild(s);
    const c = document.createElement('canvas'); c.id = 'rp-speed'; document.body.appendChild(c);
    const v = document.createElement('div'); v.id = 'rp-vig'; document.body.appendChild(v);
    const pips = document.createElement('div'); pips.className = 'rp-pips'; pips.id = 'rp-pips';
    const hud = $('race-hud'); if (hud) hud.insertBefore(pips, $('race-hud-obj'));
  }
  function showGuide(on) {
    ['rp-guide'].forEach((id) => { const e = $(id); if (e) e.classList.toggle('show', !!on); });
    if (!on) { ['rp-wrong', 'rp-stuck'].forEach((id) => { const e = $(id); if (e) e.classList.remove('show'); }); const sc = $('rp-speed'); if (sc) sc.classList.remove('show'); const vg = $('rp-vig'); if (vg) vg.style.opacity = 0; }
  }
  function renderPips() {
    const el = $('rp-pips'), r = R.route; if (!el || !r) return;
    const n = r.cps.length, ci = R.ci;
    if (el._n !== n) { el._n = n; el.innerHTML = r.cps.map((_, i) => '<i class="' + (i === n - 1 ? 'fin' : '') + '"></i>').join(''); }
    const kids = el.children;
    for (let i = 0; i < kids.length; i++) { const cls = (i === kids.length - 1 ? 'fin ' : '') + (i < ci ? 'done' : i === ci ? 'cur' : ''); if (kids[i]._c !== cls) { kids[i]._c = cls; kids[i].className = cls; } }
  }
  function fmtD(m) { try { return fmtDist(m); } catch (e) { return Math.round(m) + ' m'; } }
  const TURN = { left: '↰ À gauche', right: '↱ À droite', straight: '↑ Tout droit', uturn: '↶ Demi-tour', arrive: '🏁 Point de passage' };

  function updateGuide(dt) {
    const v = Game.player, cp = R.route.cps[Math.min(R.ci, R.route.cps.length - 1)];
    if (!v || !cp) return;
    const P = (typeof Route !== 'undefined') ? Route.path : null;
    const tgt = P && P.length > 1 ? P[1] : cp;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), dx = tgt.x - v.pos.x, dz = tgt.z - v.pos.z;
    const dl = Math.hypot(dx, dz) || 1, dotF = (dx * fx + dz * fz) / dl, dotL = (dx * fz - dz * fx) / dl;   /* gauche = (cos, -sin) */
    const deg = Math.atan2(-dotL, dotF) * 180 / Math.PI;
    const arrow = $('rp-arrow'); if (arrow) arrow.style.transform = 'rotate(' + deg.toFixed(0) + 'deg)';
    const last = R.ci >= R.route.cps.length - 1;
    const gd = $('rp-guide'); if (gd) { gd.classList.toggle('fin', last); gd.classList.toggle('bad', G.wrong); }
    let rem = Math.hypot(cp.x - v.pos.x, cp.z - v.pos.z);
    if (P && P.length > 1 && typeof Route.len === 'number' && Route.len > 0) rem = Math.max(rem, Route.len);
    const dEl = $('rp-dist'); if (dEl) { const t = (last ? 'Arrivée · ' : 'Point ' + (R.ci + 1) + ' · ') + fmtD(rem); if (dEl._t !== t) { dEl._t = t; dEl.textContent = t; } }
    let man = null; try { if (P && P.length > 1) man = Route.maneuver(v.pos); } catch (e) { }
    const tEl = $('rp-turn'); if (tEl) { const t = G.wrong ? 'Demi-tour !' : man && TURN[man.type] ? TURN[man.type] + (man.dist > 8 && man.type !== 'arrive' ? ' dans ' + fmtD(man.dist) : '') : 'Suis la flèche'; if (tEl._t !== t) { tEl._t = t; tEl.textContent = t; } }
    /* mauvais sens : on s'éloigne du prochain point depuis plus de 0,7 s */
    const away = Game.mode === 'car' && v.speed > 3 && P && P.length > 1 && (Route.headingTo ? Route.headingTo(P[1]) < -0.2 : dotF < -0.2);
    G.wrongT = away ? G.wrongT + dt : Math.max(0, G.wrongT - dt * 2);
    const w = G.wrongT > 0.7;
    if (w !== G.wrong) { G.wrong = w; const we = $('rp-wrong'); if (we) we.classList.toggle('show', w); if (w) { try { Sfx.chime(3); } catch (e) { } } }
    /* bloqué */
    const stuck = Game.mode === 'car' && v.speed < 1.2 && v.throttle > 0.5;
    G.stuckT = stuck ? G.stuckT + dt : 0;
    const se = $('rp-stuck'); if (se) se.classList.toggle('show', G.stuckT > 2.5);
  }

  /* --- remise sur la piste (R) : au plus près du tracé, dans le bon sens --- */
  R.recover = function () {
    if (!this.active || this.stage !== 'run' || Game.mode !== 'car' || !this.route) return;
    if (performance.now() - (G.lastRec || 0) < 1500) return;
    G.lastRec = performance.now();
    const v = Game.player, pts = this.route.pts, cps = this.route.cps, eq = (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.z - b.z) < 0.5;
    let i0 = 0, i1 = pts.length - 2;
    const ia = this.ci > 0 ? pts.findIndex((p) => eq(p, cps[this.ci - 1])) : 0, ib = pts.findIndex((p) => eq(p, cps[this.ci]));
    if (ia >= 0 && ib > ia) { i0 = ia; i1 = Math.min(pts.length - 2, ib); }
    let best = null, bd = 1e12;
    for (let i = i0; i <= i1; i++) {
      const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const t = clamp(((v.pos.x - a.x) * dx + (v.pos.z - a.z) * dz) / l2, 0, 1), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(px - v.pos.x, pz - v.pos.z);
      if (d < bd) { bd = d; best = { x: px, z: pz, yaw: Math.atan2(dx, dz) }; }
    }
    if (!best) return;
    try { Game.resetCar(best.x, best.z, best.yaw); } catch (e) { try { v.setPose(best.x, best.z, best.yaw); } catch (e2) { } }
    this.t += 5;
    this.toast('Remise sur la piste : +5 s');
    G.stuckT = 0; try { Route.recompute(true); } catch (e) { }
  };
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (R.active && R.stage === 'run' && !Game.paused && Game.mode === 'car') { R.recover(); }
  });

  /* =====================================================================
     7. Physique de course : posée sur l'instance de la voiture de course
     ===================================================================== */
  function applyProfile(v, type) {
    if (!v || v._rpApplied) return;
    const P = profileOf(type), proto = Object.getPrototypeOf(v);
    const base = { grip: v.grip, cornerR: v.cornerR * (P.stab || 1), esc: P.esc, steerRate: v.steerRate };   /* stab : raideur de l'essieu arrière (>1 = plus stable) */
    v.brakeBias = P.bias === undefined ? 0.88 : P.bias;
    v.cgH = Math.max(0.2, v.cgH * (P.cg === undefined ? 0.75 : P.cg));   /* moins de transfert de charge : l'arrière reste posé au freinage */   /* plus de frein à l'avant : l'arrière reste stable en freinant dans un virage */
    v._rpApplied = true; v._rpBase = base;
    v.cornerR = base.cornerR; v.thrRise = P.thr; v.grip = base.grip * P.gripMul; v.tc = P.tc; v.esc = P.esc;
    v.steerRate = base.steerRate * P.steerMul; v.brakeF = v.mass * P.brake;
    v._brkS = 0;
    v.control = function (thr, brk, steer, hb, dt, forceRev) {
      if (!R.active) { this._brkS = brk; return proto.control.call(this, thr, brk, steer, hb, dt, forceRev); }
      /* freinage progressif : la pédale monte à la vitesse de la voiture, relâchement rapide */
      this._brkS += clamp(brk - this._brkS, -14 * dt, P.brkRise * dt);
      proto.control.call(this, thr, this._brkS, steer, hb, dt, forceRev);
      /* petit drift : en freinant fort en virage, l'arrière se délie un peu (puis l'aide de stabilité le rattrape) */
      const k = clamp((this.speed - 14) / 22, 0, 1) * clamp((this.brake - 0.25) / 0.6, 0, 1) * clamp((Math.abs(steer) - 0.15) / 0.35, 0, 1);
      this.cornerR = base.cornerR * (1 - P.drift * k);
      this.esc = clamp(P.esc * (1 - 0.35 * k), 0.2, 1);
    };
  }

  /* --- sensation de vitesse : traits, vignette, léger tremblement, vent --- */
  let spCtx = null, spW = 0, spH = 0;
  function speedFx(dt) {
    const v = Game.player, sc = $('rp-speed'), vg = $('rp-vig');
    if (!v || !sc) return;
    const kmh = Game.mode === 'car' ? v.speed * 3.6 : 0, k = clamp((kmh - 90) / 150, 0, 1);
    if (vg) vg.style.opacity = (k * 0.9).toFixed(2);
    G.frame++;
    if (k < 0.04) { if (sc.classList.contains('show')) { sc.classList.remove('show'); if (spCtx) spCtx.clearRect(0, 0, spW, spH); } return; }
    sc.classList.add('show');
    if (G.frame % 2) return;
    const w = Math.max(160, Math.round(window.innerWidth / 3)), h = Math.max(90, Math.round(window.innerHeight / 3));
    if (sc.width !== w || sc.height !== h) { sc.width = w; sc.height = h; spCtx = sc.getContext('2d'); spW = w; spH = h; }
    if (!spCtx) spCtx = sc.getContext('2d');
    spCtx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.48, n = 26 + Math.round(26 * k);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, r0 = (0.32 + Math.random() * 0.2) * Math.min(w, h) * (1.25 - 0.3 * k), len = (0.08 + Math.random() * 0.22) * Math.min(w, h) * (0.5 + k);
      spCtx.strokeStyle = 'rgba(255,255,255,' + (0.05 + Math.random() * 0.17 * k).toFixed(3) + ')';
      spCtx.lineWidth = 1 + Math.random() * 1.2;
      spCtx.beginPath(); spCtx.moveTo(cx + Math.cos(a) * r0 * 1.5, cy + Math.sin(a) * r0);
      spCtx.lineTo(cx + Math.cos(a) * (r0 + len) * 1.5, cy + Math.sin(a) * (r0 + len)); spCtx.stroke();
    }
    try { if (typeof Cam !== 'undefined' && Cam.mode === 0 && k > 0.3) Cam.shakeA = Math.max(Cam.shakeA, 0.0035 + 0.007 * k); } catch (e) { }
    try { if (Sfx && Sfx.wind && Sfx.ctx) Sfx.wind.g.gain.setTargetAtTime(0.14 + 0.2 * k, Sfx.ctx.currentTime, 0.12); } catch (e) { }
  }

  /* =====================================================================
     8. Boucle de course : on enveloppe RaceMode.update
     ===================================================================== */
  const update0 = R.update.bind(R);
  R.update = function (dt) {
    if (this.active && !G.on && this.stage === 'count') beginRace();
    else if (!this.active && G.on) endRace();
    update0(dt);
    if (!G.on || !this.active || !this.route) return;
    if (Game.paused) return;
    try { updateRibbon(dt); } catch (e) { G.mesh && (G.mesh.visible = false); }
    try { if (window.CarModels) CarModels.tick(); } catch (e) { }
    try { updateGuide(dt); renderPips(); speedFx(dt); } catch (e) { }
  };

  function beginRace() {
    G.on = true; G.run++; G.wrong = false; G.wrongT = 0; G.stuckT = 0;
    buildGuideUI(); showGuide(true);
    try { applyProfile(Game.player, R.carType); } catch (e) { console.warn('course+ : physique', e); }
    try { if (window.CarModels) CarModels.apply(Game.car); } catch (e) { console.warn('course+ : modèle 3D', e); }
    try { buildRibbon(); } catch (e) { console.warn('course+ : ligne de guidage', e); }
    try { buildSigns(R.route); } catch (e) { console.warn('course+ : panneaux', e); }
    try { addColliders(); } catch (e) { console.warn('course+ : collisions', e); }
    try { Route.setQuiet(R.route.cps[0].x, R.route.cps[0].z); } catch (e) { }   /* guidage dès la grille de départ */
    const pips = $('rp-pips'); if (pips) pips._n = -1;
  }
  function endRace() {
    G.on = false;
    showGuide(false); disposeRibbon(); clearSigns(); removeColliders();
  }

  /* fin de course : on nettoie tout de suite (le jeu est mis en pause à l'arrivée, update() ne tourne plus) */
  ['finish', 'fail', 'abandon', 'quitToCity'].forEach((name) => {
    const f0 = R[name].bind(R);
    R[name] = function () { const out = f0.apply(null, arguments); try { if (G.on && !R.active) endRace(); } catch (e) { } return out; };
  });

  /* --- la barre du chrono : pastilles de progression --- */
  const hud0 = R.updateHud.bind(R);
  R.updateHud = function () { hud0(); try { renderPips(); } catch (e) { } };

  /* =====================================================================
     9. Ajouter une voiture plus tard
     ===================================================================== */
  function registerCar(o) {
    if (!o || !o.type) return;
    if (!R.CARS.some((c) => c.type === o.type)) R.CARS.push({ type: o.type, color: o.color === undefined ? 0x8b8f94 : o.color });
    CAR_INFO[o.type] = Object.assign({}, CAR_INFO[o.type], { tag: o.tag, cls: o.cls, persona: o.persona, blurb: o.blurb });
    if (o.profile) PROFILE[o.type] = Object.assign({}, DEF_PROFILE, o.profile);
    if (o.known) KNOWN[o.type] = o.known;
    try { renderSetup(); } catch (e) { }
  }

  window.RacePlus = { silhouette, statsOf, infoOf, PROFILE, CAR_INFO, KNOWN, applyProfile, registerCar, state: G };

  /* mise en place : l'interface de race.js est déjà construite quand ce fichier arrive */
  function init() {
    try { if (!$('race-setup')) R.buildUI(); } catch (e) { }
    try { upgradeHome(); renderSetup(); } catch (e) { console.warn('course+ : interface', e); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
