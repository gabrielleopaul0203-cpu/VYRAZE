/* =====================================================================
   Vyraze — mode Course / Voiture (nouveau, v65)
   ---------------------------------------------------------------------
   - Ne modifie PAS game.js : tout le mode Course vit dans ce fichier.
   - Le mode GTA est intact : le bouton « Prendre le volant » fait
     exactement ce qu'il faisait avant. La Course est un choix en plus
     sur l'écran d'accueil (GTA / Course), puis un panneau pour choisir
     le circuit et la voiture.
   - Réutilise les voitures du jeu (CAR_TYPES), le monde, la physique,
     le GPS (Route) et le tracé d'itinéraire (Missions / Route.search),
     comme le contre-la-montre « Circuit Vyraze ».
   - La voiture de course est temporaire : à la fin de la course, la
     voiture d'origine de la carrière est remise en place, pour ne pas
     corrompre la sauvegarde GTA.
   - Pour ajouter un circuit : ajouter une entrée dans RACE_CIRCUITS
     (voir « Circuit de Port-Azur » ci-dessous), avec son point de
     départ et sa graine. Rien d'autre à changer.
   ===================================================================== */
'use strict';

const RaceMode = {
  /* ---------- circuits : un seul pour l'instant, liste extensible ---------- */
  CIRCUITS: [
    {
      id: 'port-azur',
      name: 'Circuit de Port-Azur',
      sub: 'Boucle côtière · Port-Azur',
      desc: 'Une boucle sur le front de mer de Port-Azur : ligne droite face à la mer, virages en ville, retour par les collines. Le même tracé pour tout le monde.',
      seed: 90210,
      /* point de départ : boulevard du front de mer, à Port-Azur (C2.x, COAST_Z - 60) */
      startX: 4320, startZ: 9060,
      laps: 1,
    },
  ],
  /* ---------- voitures du jeu proposées pour la course ---------- */
  CARS: [
    { type: 'super', color: 0xffb020 },
    { type: 'sport', color: 0x1d5fd6 },
    { type: 'coupe', color: 0xe5484d },
    { type: 'muscle', color: 0x111214 },
    { type: 'sedan2', color: 0x8b8f94 },
    { type: 'cross', color: 0x16a05a },
    { type: 'hatch2', color: 0xffc21a },
    { type: 'city', color: 0x2fd27a },
    { type: 'suv', color: 0x6b6f75 },
    { type: 'pickup', color: 0x6b4a2f },
  ],

  mode: 'gta',            /* 'gta' ou 'race' : choix sur l'écran d'accueil */
  circuitId: 'port-azur',
  carType: 'super',
  active: false,          /* une course est en cours */
  stage: '',              /* '' | 'count' | 'run' | 'done' */
  t: 0, count: 0, ci: 0, offT: 0,
  route: null,            /* { site, pts, cps, len, fallback } */
  orig: null,             /* voiture / position d'origine, à restaurer */
  decor: null,            /* groupe THREE du décor du circuit */
  markers: null,          /* groupe THREE des points de passage */
  _routes: {},            /* itinéraires déjà calculés (même tracé par session) */
  _lastHud: '', _lastCount: '',

  /* ---------- petits outils ---------- */
  $(id) { return document.getElementById(id); },
  esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); },
  fmt(t) {
    try { if (typeof fmtLap === 'function') return fmtLap(t); } catch (e) { }
    t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1).replace('.', ',');
  },
  toast(msg) {
    try { if (typeof UIHooks !== 'undefined' && UIHooks.toast) { UIHooks.toast(msg); return; } } catch (e) { }
    try { if (typeof Launcher !== 'undefined' && Launcher.toast) { Launcher.toast(msg); return; } } catch (e) { }
  },
  circuit() { return this.CIRCUITS.find(c => c.id === this.circuitId) || this.CIRCUITS[0]; },
  carName(type) {
    try { if (typeof CAR_TYPES !== 'undefined' && CAR_TYPES[type]) return CAR_TYPES[type].name || type; } catch (e) { }
    return type === 'super' ? 'Fulmine Saetta' : type;
  },
  carStats(type) {
    try {
      const d = (typeof CAR_TYPES !== 'undefined' && CAR_TYPES[type] && CAR_TYPES[type].drive) || null;
      if (!d) return null;
      return { speed: Math.max(1, Math.min(5, Math.round((d.maxT || 200) / 130))), grip: Math.max(1, Math.min(5, Math.round((d.grip || 1) * 4))) };
    } catch (e) { return null; }
  },
  owned(type) {
    try { return !!(typeof Career !== 'undefined' && Career.s && Career.s.cars && Career.s.cars.some(c => c.type === type)); } catch (e) { return false; }
  },

  /* ---------- meilleur temps (local + carrière si dispo) ---------- */
  bestKey(id) { return 'vyraze.race.best.' + id; },
  best(id) {
    id = id || this.circuitId;
    try { const v = parseFloat(localStorage.getItem(this.bestKey(id))); if (isFinite(v) && v > 0) return v; } catch (e) { }
    try {
      const g = (typeof Growth !== 'undefined') ? Growth.st() : null;
      if (g && g.rec && typeof g.rec['race-' + id] === 'number' && g.rec['race-' + id] > 0) return g.rec['race-' + id];
    } catch (e) { }
    return 0;
  },
  saveBest(id, t) {
    try { localStorage.setItem(this.bestKey(id), String(Math.round(t * 10) / 10)); } catch (e) { }
    try {
      const g = (typeof Growth !== 'undefined') ? Growth.st() : null;
      if (g) { if (!g.rec) g.rec = {}; g.rec['race-' + id] = Math.round(t * 10) / 10; }
    } catch (e) { }
  },

  /* =====================================================================
     Écran d'accueil : choix GTA / Course + panneau de préparation
     ===================================================================== */
  buildUI() {
    if (document.getElementById('race-modes')) return;
    const st = this.$('start'); if (!st) return;
    const hero = st.querySelector('.st-hero'), cta = st.querySelector('.st-cta');
    if (!hero || !cta) return;

    /* --- deux gros boutons de choix --- */
    const modes = document.createElement('div');
    modes.id = 'race-modes';
    modes.innerHTML =
      '<button type="button" id="race-mode-gta" class="sel">🌆 GTA<small>Monde ouvert — le jeu actuel, inchangé</small></button>' +
      '<button type="button" id="race-mode-race">🏁 Voiture · Course<small>Contre-la-montre sur circuit, avec chrono</small></button>';
    hero.insertBefore(modes, cta);
    this.$('race-mode-gta').onclick = () => this.chooseMode('gta');
    this.$('race-mode-race').onclick = () => this.chooseMode('race');

    /* --- panneau de préparation (circuit + voiture) --- */
    const setup = document.createElement('div');
    setup.id = 'race-setup';
    setup.innerHTML =
      '<div class="race-panel" role="dialog" aria-label="Préparer une course">' +
      '<h2>🏁 Course <em>Voiture</em></h2>' +
      '<p class="race-sub">Choisis un circuit et une voiture du jeu, puis fais le meilleur temps possible. Le mode GTA reste intact : pour y jouer, ferme ce panneau et clique sur « Prendre le volant ».</p>' +
      '<h3>Circuit</h3><div class="race-grid circuits" id="race-circuits"></div>' +
      '<h3>Voiture</h3><div class="race-grid cars" id="race-cars"></div>' +
      '<div class="race-best" id="race-best"></div>' +
      '<div class="race-acts">' +
      '<button type="button" id="race-start">Démarrer la course</button>' +
      '<button type="button" class="ghost" id="race-close">Fermer</button>' +
      '<button type="button" class="ghost" id="race-back-gta" hidden>Retour à la ville (GTA)</button>' +
      '</div>' +
      '<p class="race-note">Un seul circuit pour l\'instant : d\'autres arriveront, dis-moi lesquels tu veux. En course : Z Q S D pour conduire, Espace pour le frein à main, C pour la caméra. Le chrono s\'arrête à la ligne d\'arrivée.</p>' +
      '</div>';
    document.body.appendChild(setup);
    this.$('race-start').onclick = () => this.startFromMenu();
    this.$('race-close').onclick = () => this.closeSetup();
    this.$('race-back-gta').onclick = () => { this.closeSetup(); this.quitToCity(); };
    this.renderSetup();

    /* --- chrono en course --- */
    const hud = document.createElement('div');
    hud.id = 'race-hud';
    hud.innerHTML = '<div class="race-title" id="race-hud-title">Course</div>' +
      '<div class="race-time" id="race-hud-time">0:00,0</div>' +
      '<div class="race-obj" id="race-hud-obj"></div>' +
      '<button type="button" class="race-quit" id="race-quit">Abandonner la course</button>';
    document.body.appendChild(hud);
    this.$('race-quit').onclick = () => this.abandon();

    /* --- résultat --- */
    const res = document.createElement('div');
    res.id = 'race-result';
    res.innerHTML = '<div class="race-panel" role="dialog" aria-label="Résultat de la course">' +
      '<div class="race-medal" id="race-res-medal"></div>' +
      '<h2 id="race-res-title">Course terminée</h2>' +
      '<div class="race-bigtime" id="race-res-time"></div>' +
      '<p class="race-lines" id="race-res-lines"></p>' +
      '<div class="race-acts">' +
      '<button type="button" class="primary" id="race-again">Rejouer</button>' +
      '<button type="button" class="ghost" id="race-change">Changer de voiture / circuit</button>' +
      '<button type="button" class="ghost" id="race-city">Retour à la ville (GTA)</button>' +
      '</div></div>';
    document.body.appendChild(res);
    this.$('race-again').onclick = () => { this.hideResult(); this.startRace(); };
    this.$('race-change').onclick = () => { this.hideResult(); this.openSetup(true); };
    this.$('race-city').onclick = () => { this.hideResult(); this.quitToCity(); };

    /* mémoriser le dernier choix */
    try {
      const c = localStorage.getItem('vyraze.race.circuit'); if (c && this.CIRCUITS.some(x => x.id === c)) this.circuitId = c;
      const v = localStorage.getItem('vyraze.race.car'); if (v) this.carType = v;
    } catch (e) { }
    this.renderSetup();
  },

  chooseMode(mode) {
    this.mode = mode;
    const g = this.$('race-mode-gta'), r = this.$('race-mode-race');
    if (g) g.classList.toggle('sel', mode === 'gta');
    if (r) r.classList.toggle('sel', mode === 'race');
    if (mode === 'race') this.openSetup(false); else this.closeSetup();
  },
  openSetup(inGame) {
    this.renderSetup();
    const s = this.$('race-setup'); if (s) s.classList.add('open');
    const b = this.$('race-back-gta'); if (b) b.hidden = !inGame;
    /* en pleine partie, on met le jeu en pause le temps de choisir */
    try { if (inGame && typeof Game !== 'undefined' && Game.started) Game.paused = true; } catch (e) { }
    this.refreshStartButton();
  },
  closeSetup() {
    const s = this.$('race-setup'); if (s) s.classList.remove('open');
    /* si on était en pleine partie, on reprend le jeu */
    try { if (typeof Game !== 'undefined' && Game.started && !this.active) Game.paused = false; } catch (e) { }
  },

  renderSetup() {
    const ch = this.$('race-circuits'), ch2 = this.$('race-cars'), best = this.$('race-best');
    if (!ch || !ch2) return;
    ch.innerHTML = this.CIRCUITS.map(c => {
      const b = this.best(c.id);
      return '<button type="button" class="race-card' + (c.id === this.circuitId ? ' sel' : '') + '" data-circuit="' + c.id + '">' +
        '<b>🏁 ' + this.esc(c.name) + '</b><span>' + this.esc(c.desc) + '</span>' +
        '<span class="race-chip">' + this.esc(c.sub) + '</span>' +
        (b ? '<span class="race-chip">⏱ Meilleur temps : ' + this.fmt(b) + '</span>' : '<span class="race-chip">Pas encore de temps — à toi de jouer</span>') +
        '</button>';
    }).join('');
    ch.querySelectorAll('[data-circuit]').forEach(btn => { btn.onclick = () => { this.circuitId = btn.dataset.circuit; try { localStorage.setItem('vyraze.race.circuit', this.circuitId); } catch (e) { } this.renderSetup(); }; });

    ch2.innerHTML = this.CARS.filter(c => {
      try { return typeof CAR_TYPES === 'undefined' || !!CAR_TYPES[c.type]; } catch (e) { return true; }
    }).map(c => {
      const st = this.carStats(c.type), owned = this.owned(c.type);
      const bars = st ?
        '<span class="race-bars"><span>Vitesse</span><i><u style="width:' + (st.speed * 20) + '%"></u></i>' +
        '<span>Tenue de route</span><i><u style="width:' + (st.grip * 20) + '%"></u></i></span>' : '';
      return '<button type="button" class="race-card' + (c.type === this.carType ? ' sel' : '') + '" data-car="' + c.type + '">' +
        '<b><i style="display:inline-block;width:12px;height:12px;border-radius:3px;background:#' + c.color.toString(16).padStart(6, '0') + ';margin-right:6px"></i>' + this.esc(this.carName(c.type)) + '</b>' +
        bars +
        (owned ? '<span class="race-chip owned">À toi</span>' : '<span class="race-chip">Voiture du jeu</span>') +
        '</button>';
    }).join('');
    ch2.querySelectorAll('[data-car]').forEach(btn => { btn.onclick = () => { this.carType = btn.dataset.car; try { localStorage.setItem('vyraze.race.car', this.carType); } catch (e) { } this.renderSetup(); }; });

    const b = this.best();
    if (best) best.innerHTML = b
      ? '⏱ <b>Meilleur temps sur ' + this.esc(this.circuit().name) + ' : ' + this.fmt(b) + '</b> — essaie de faire mieux !'
      : '⏱ Pas encore de temps sur ' + this.esc(this.circuit().name) + ' — premier essai, le chrono est à toi.';
  },

  refreshStartButton() {
    const b = this.$('race-start'); if (!b) return;
    let ready = false;
    try { ready = (typeof Preload !== 'undefined' && Preload.done) || (this.$('go') && !this.$('go').disabled); } catch (e) { ready = false; }
    b.disabled = !ready;
    b.textContent = ready ? 'Démarrer la course' : 'La ville se prépare…';
    if (!ready) setTimeout(() => this.refreshStartButton(), 500);
  },

  startFromMenu() {
    try { if (typeof Preload !== 'undefined' && !Preload.done) { this.toast('La ville n\'est pas encore prête, attends quelques secondes.'); return; } } catch (e) { }
    this.closeSetup();
    this.startRace();
  },

  /* =====================================================================
     Itinéraire : boucle sur les routes de Port-Azur (même méthode que
     le contre-la-montre « Circuit Vyraze » : Missions.pickDest +
     Route.search, graine fixe pour que le tracé soit le même pour tous).
     Si Port-Azur ne donne rien, on retombe sur le circuit Vyraze.
     ===================================================================== */
  buildRoute(circuit) {
    if (this._routes[circuit.id]) return this._routes[circuit.id];
    let route = null;
    try {
      const R = (typeof rng === 'function') ? rng(circuit.seed) : Math.random;
      const Bv = (typeof B !== 'undefined') ? B : 120;
      const offs = [[0, 0], [300, -300], [-300, 300], [600, 0], [0, 600], [-600, -300], [900, 300], [-900, 0]];
      for (let attempt = 0; attempt < offs.length && !route; attempt++) {
        const ox = offs[attempt][0], oz = offs[attempt][1];
        const site = (typeof Missions !== 'undefined' && Missions.curbAt)
          ? Missions.curbAt(circuit.startX + ox, circuit.startZ + oz, R) : null;
        if (!site) continue;
        /* Missions.curbAt ne renvoie pas le nœud « derrière » : on le déduit (l'autre bout du tronçon).
           Sans lui, tous les essais plantaient et on retombait toujours sur le circuit de secours. */
        if (!site.back) {
          const mz = site.z / Bv, mx = site.x / Bv, onX = Math.abs(Math.abs(mz - Math.floor(mz)) - 0.5) < 0.02;
          site.back = onX ? [site.node[0], Math.round(2 * mz - site.node[1])] : [Math.round(2 * mx - site.node[0]), site.node[1]];
        }
        let nodes = [site.node], cur = site.node, x = cur[0] * Bv, z = cur[1] * Bv, yaw = site.yaw, ok = true;
        for (let leg = 0; leg < 3 && ok; leg++) {
          const d = Missions.pickDest(x, z, 480, 760, R, yaw);
          if (!d) { ok = false; break; }
          const ns = Route.search(cur, Route.nearestNode(d.c.x, d.c.z));
          if (!ns || ns.length < 3) { ok = false; break; }
          const back = nodes.length > 1 ? nodes[nodes.length - 2] : site.back;
          if (ns[1][0] === back[0] && ns[1][1] === back[1]) { ok = false; break; }
          const seen = new Set(nodes.map(n => n[0] + ',' + n[1]));
          if (ns.slice(1).some(n => seen.has(n[0] + ',' + n[1]))) { ok = false; break; }
          nodes = nodes.concat(ns.slice(1));
          cur = nodes[nodes.length - 1]; x = cur[0] * Bv; z = cur[1] * Bv;
          const a = nodes[nodes.length - 2]; yaw = Math.atan2(cur[0] - a[0], cur[1] - a[1]);
        }
        if (!ok) continue;
        /* retour au départ : on ferme la boucle */
        /* Le chemin le plus court pour rentrer repasse toujours par l'aller : on pénalise les rues déjà prises
           (et celle de la ligne de départ) pour que la boucle revienne par d'autres rues. */
        const penSave = Route.pen, penBack = new Map(); let backNs = null;
        try {
          const all = [site.back].concat(nodes);
          for (let q = 1; q < all.length; q++) { const a = all[q - 1], b = all[q]; penBack.set(Route.segKey(a[0], a[1], b[0], b[1]), 6000); }
          Route.pen = penBack; backNs = Route.search(cur, site.node);
        } catch (e) { backNs = null; } finally { Route.pen = penSave; }
        if (!backNs || backNs.length < 3) continue;
        const seen2 = new Set(nodes.map(n => n[0] + ',' + n[1]));
        if (backNs.slice(1, -1).some(n => seen2.has(n[0] + ',' + n[1]))) continue;
        nodes = nodes.concat(backNs.slice(1));
        const pts = [{ x: site.x, z: site.z }].concat(nodes.map(n => ({ x: n[0] * Bv, z: n[1] * Bv })));
        pts.push({ x: site.x, z: site.z });   /* ligne d'arrivée = ligne de départ */
        const len = Missions.pathLen(pts);
        if (len < 1500 || len > 5200) continue;
        const cps = []; let acc = 0;
        for (let k = 1; k < pts.length - 1; k++) {
          const p0 = pts[k - 1], p1 = pts[k], p2 = pts[k + 1];
          acc += Math.hypot(p1.x - p0.x, p1.z - p0.z);
          const turn = Math.abs((p1.x - p0.x) * (p2.z - p1.z) - (p1.z - p0.z) * (p2.x - p1.x)) > 1;
          if ((turn || acc > 250) && Math.hypot(p1.x - site.x, p1.z - site.z) > 50) { cps.push({ x: p1.x, z: p1.z }); acc = 0; }
        }
        cps.push({ x: site.x, z: site.z });
        if (cps.length < 4) continue;
        route = { site, pts, cps, len, fallback: false };
      }
    } catch (e) { console.warn('course : itinéraire Port-Azur impossible', e); route = null; }
    if (!route) {
      /* filet de sécurité : le tracé du contre-la-montre existant */
      try {
        const T = (typeof Missions !== 'undefined' && Missions.trialRoute) ? Missions.trialRoute() : null;
        if (T) {
          route = { site: { x: T.pts[0].x, z: T.pts[0].z, yaw: 0 }, pts: T.pts, cps: T.cps, len: T.len, fallback: true };
          this.toast('Circuit de Port-Azur indisponible : on utilise le circuit Vyraze.');
        }
      } catch (e) { console.warn('course : itinéraire de secours impossible', e); }
    }
    if (route) this._routes[circuit.id] = route;
    return route;
  },

  /* =====================================================================
     Décor du circuit (que des formes simples THREE, aucun nouvel asset) :
     ligne en damier, portique « PORT-AZUR », drapeaux, barrières de
     pneus et palmiers le long de la ligne de départ.
     ===================================================================== */
  checkerTexture() {
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 4;
    const g = cv.getContext('2d');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); }
    const t = new THREE.CanvasTexture(cv); return t;
  },
  textTexture(txt, fg, bg) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
    const g = cv.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 96);
    g.fillStyle = fg; g.font = '900 56px Archivo, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, 256, 52);
    return new THREE.CanvasTexture(cv);
  },
  buildDecor(route) {
    this.clearDecor();
    if (typeof THREE === 'undefined' || !Game || !Game.scene) return;
    const grp = new THREE.Group();
    const site = route.site, yaw = site.yaw || 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const yAt = (x, z) => { try { return World.heightAt(x, z); } catch (e) { return 0; } };
    const add = (mesh, x, z, y) => { mesh.position.set(x, (y === undefined ? yAt(x, z) : y), z); grp.add(mesh); return mesh; };
    try {
      /* ligne de départ en damier */
      const line = new THREE.Mesh(new THREE.PlaneGeometry(11, 5),
        new THREE.MeshBasicMaterial({ map: this.checkerTexture() }));
      line.rotation.order = 'YXZ'; line.rotation.y = yaw; line.rotation.x = -Math.PI / 2;
      add(line, site.x, site.z, yAt(site.x, site.z) + 0.06);
      /* portique */
      const postMat = new THREE.MeshLambertMaterial({ color: 0x19d3e6 });
      const beamMat = new THREE.MeshLambertMaterial({ color: 0x11131a });
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.5, 0.5), postMat);
        add(post, site.x + lx * 6 * s, site.z + lz * 6 * s, yAt(site.x + lx * 6 * s, site.z + lz * 6 * s) + 2.75);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.9, 0.5), beamMat);
      add(beam, site.x, site.z, yAt(site.x, site.z) + 5.4);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 0.85),
        new THREE.MeshBasicMaterial({ map: this.textTexture('PORT-AZUR', '#ffffff', '#ff3d7f') }));
      banner.rotation.y = yaw; add(banner, site.x - fx * 0.3, site.z - fz * 0.3, yAt(site.x, site.z) + 5.4);
      /* drapeaux le long de la ligne droite */
      const flagCols = [0x19d3e6, 0xff3d7f, 0xffb020, 0x37d67a];
      for (let k = 0; k < 4; k++) {
        const d = 14 + k * 16;
        for (const s of [-1, 1]) {
          const px = site.x + fx * d + lx * 8.5 * s, pz = site.z + fz * d + lz * 8.5 * s, py = yAt(px, pz);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6),
            new THREE.MeshLambertMaterial({ color: 0xdddddd }));
          add(pole, px, pz, py + 1.7);
          const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9),
            new THREE.MeshBasicMaterial({ color: flagCols[k % flagCols.length], side: THREE.DoubleSide }));
          flag.rotation.y = yaw + Math.PI / 2; add(flag, px + fx * 0.7, pz + fz * 0.7, py + 3.0);
        }
      }
      /* barrières de pneus aux deux premiers virages */
      const tyreMat = new THREE.MeshLambertMaterial({ color: 0x141518 });
      const tyreGeo = new THREE.TorusGeometry(0.38, 0.14, 8, 18);
      route.cps.slice(0, 2).forEach(cp => {
        for (let k = 0; k < 3; k++) {
          const px = cp.x + lx * (7 + k * 1.1), pz = cp.z + lz * (7 + k * 1.1);
          for (let s = 0; s < 3; s++) {
            const tyre = new THREE.Mesh(tyreGeo, tyreMat);
            tyre.rotation.x = Math.PI / 2;
            add(tyre, px, pz, yAt(px, pz) + 0.16 + s * 0.3);
          }
        }
      });
      /* palmiers près de la mer, le long de la ligne droite */
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
      const leafMat = new THREE.MeshBasicMaterial({ color: 0x2fae5f, side: THREE.DoubleSide });
      for (let k = 0; k < 5; k++) {
        const d = 8 + k * 22, s = k % 2 ? 1 : -1;
        const px = site.x + fx * d + lx * 12 * s, pz = site.z + fz * d + lz * 12 * s, py = yAt(px, pz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.2, 6), trunkMat);
        add(trunk, px, pz, py + 2.1);
        for (let f = 0; f < 5; f++) {
          const leaf = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), leafMat);
          leaf.position.set(px + Math.cos(f * 1.26) * 0.9, py + 4.3, pz + Math.sin(f * 1.26) * 0.9);
          leaf.rotation.set(0.5, f * 1.26, 0.5);
          grp.add(leaf);
        }
      }
    } catch (e) { console.warn('course : décor incomplet', e); }
    Game.scene.add(grp);
    this.decor = grp;
  },
  clearDecor() {
    if (!this.decor) return;
    try {
      if (Game && Game.scene) Game.scene.remove(this.decor);
      this.decor.traverse(o => {
        try { if (o.geometry) o.geometry.dispose(); } catch (e) { }
        try { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); } } catch (e) { }
      });
    } catch (e) { }
    this.decor = null;
  },

  /* marqueurs de points de passage (même style que les missions) */
  buildMarkers() {
    this.clearMarkers();
    if (typeof THREE === 'undefined' || !Game || !Game.scene) return;
    const grp = new THREE.Group();
    const colG = new THREE.CylinderGeometry(2.6, 2.6, 1, 28, 1, true);
    colG.translate(0, 0.5, 0);
    const ringG = new THREE.RingGeometry(2.3, 3.0, 40); ringG.rotateX(-Math.PI / 2);
    this._markerMats = [];
    for (let k = 0; k < 2; k++) {
      const mc = new THREE.MeshBasicMaterial({ color: 0x19d3e6, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const mr = new THREE.MeshBasicMaterial({ color: 0x19d3e6, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const g = new THREE.Group();
      const col = new THREE.Mesh(colG, mc), ring = new THREE.Mesh(ringG, mr);
      col.renderOrder = 3; ring.renderOrder = 3; g.add(col, ring); g.visible = false;
      grp.add(g); this._markerMats.push({ g, col, ring, mc, mr });
    }
    Game.scene.add(grp);
    this.markers = grp;
  },
  clearMarkers() {
    if (!this.markers) return;
    try {
      if (Game && Game.scene) Game.scene.remove(this.markers);
      this.markers.traverse(o => {
        try { if (o.geometry) o.geometry.dispose(); } catch (e) { }
        try { if (o.material) o.material.dispose(); } catch (e) { }
      });
    } catch (e) { }
    this.markers = null; this._markerMats = null;
  },
  setMarker(k, x, z, color, h, r, pulse) {
    if (!this._markerMats || !this._markerMats[k]) return;
    const m = this._markerMats[k];
    m.g.visible = true;
    let y = 0; try { y = World.heightAt(x, z) + 0.06; } catch (e) { }
    m.g.position.set(x, y, z);
    m.mc.color.setHex(color); m.mr.color.setHex(color);
    const s = r * (1 + (pulse ? 0.06 * Math.sin((this._mt || 0) * 5) : 0));
    m.ring.scale.set(s, 1, s); m.col.scale.set(r, h, r);
  },

  /* =====================================================================
     Lancement / déroulement / fin de course
     ===================================================================== */
  captureOriginal() {
    const G = Game;
    let color = 0x8b8f94;
    try {
      if (G.car && G.car.mm && G.car.mm.u && G.car.mm.u.uPaint) color = G.car.mm.u.uPaint.value.getHex();
      else if (G.car && G.car.mats && G.car.mats.paint) color = G.car.mats.paint.color.getHex();
      else if (typeof PAINTS !== 'undefined' && PAINTS[G.paint]) color = PAINTS[G.paint].hex;
    } catch (e) { }
    return {
      type: (G.car && G.car.type) || 'super',
      paint: (typeof G.paint === 'number' ? G.paint : 0),
      color, ownId: G.player ? G.player.ownId : null,
      x: G.player ? G.player.pos.x : 0, z: G.player ? G.player.pos.z : 0,
      yaw: G.player ? G.player.yaw : 0, mode: G.mode,
    };
  },
  restoreOriginal() {
    if (!this.orig) return;
    const G = Game, o = this.orig;
    try {
      if (typeof SaveSys !== 'undefined' && SaveSys.makeCar) {
        SaveSys.makeCar(G, { type: o.type, paint: o.paint, color: o.color, ownId: o.ownId, x: o.x, z: o.z, yaw: o.yaw });
      }
      if (G.mode === 'car' || o.mode === 'car') { try { G.resetCar(o.x, o.z, o.yaw); } catch (e) { try { G.player.setPose(o.x, o.z, o.yaw); } catch (e2) { } } }
      else {
        try { G.mode = 'foot'; G.scene.add(Foot.model); } catch (e) { }
        try { Foot.pos.set(o.x + 2, World.heightAt(o.x + 2, o.z), o.z); Foot.yaw = o.yaw; } catch (e) { }
      }
      try { if (typeof Career !== 'undefined') Career.save(); } catch (e) { }
    } catch (e) { console.warn('course : restauration voiture d\'origine', e); }
    this.orig = null;
  },

  startRace() {
    const G = typeof Game !== 'undefined' ? Game : null;
    if (!G || this.active) return;
    const circuit = this.circuit();
    const route = this.buildRoute(circuit);
    if (!route) { this.toast('Impossible de tracer le circuit pour l\'instant, réessaie.'); return; }
    if (typeof Missions !== 'undefined' && Missions.active) { try { Missions.abort(G, 'Course'); } catch (e) { } }
    if (typeof Heists !== 'undefined' && Heists.active) { this.toast('Termine d\'abord ta mission en cours.'); return; }

    /* voiture et position d'origine, à remettre à la fin.
       On ne l'écrase pas si on rejoue : l'origine reste la voiture GTA. */
    if (!this.orig) this.orig = this.captureOriginal();
    const carDef = this.CARS.find(c => c.type === this.carType) || { type: 'super', color: 0xffb020 };

    /* démarrage du jeu si on vient de l'écran d'accueil */
    try { if (typeof Game !== 'undefined') Game.paused = false; } catch (e) { }
    if (!G.started) {
      try { if (typeof Sfx !== 'undefined') Sfx.init(); } catch (e) { }
      try { G.startOnFoot(); } catch (e) { }
      G.started = true;
      try { if (typeof Perf !== 'undefined') { Perf.resetCounters(); Perf.lastChange = performance.now(); } } catch (e) { }
      try { document.body.classList.add('started'); } catch (e) { }
      try { if (typeof MyCars !== 'undefined') MyCars.sync(G); } catch (e) { }
      try { if (typeof Career !== 'undefined') Career.save(); } catch (e) { }   /* la carrière garde sa voiture d'origine */
      const st = this.$('start'); if (st) st.classList.add('hide');
    }
    try { if (typeof Wanted !== 'undefined' && Wanted.stars > 0) Wanted.clear('Course'); } catch (e) { }

    /* téléportation sur la ligne de départ de Port-Azur */
    const site = route.site;
    const fx = Math.sin(site.yaw || 0), fz = Math.cos(site.yaw || 0);
    const sx = site.x - fx * 4, sz = site.z - fz * 4;
    try { Streamer.update(sx, sz, 0, true); } catch (e) { }
    try { if (typeof FarTerrain !== 'undefined') FarTerrain.update(sx, sz, true); } catch (e) { }
    try { if (typeof Horizon !== 'undefined') Horizon.update(sx, sz, true); } catch (e) { }
    try {
      if (typeof SaveSys !== 'undefined' && SaveSys.makeCar) {
        SaveSys.makeCar(G, { type: carDef.type, paint: 0, color: carDef.color, ownId: 'race-' + carDef.type, x: sx, z: sz, yaw: site.yaw || 0 });
      }
    } catch (e) { console.warn('course : voiture de course', e); }
    try { G.resetCar(sx, sz, site.yaw || 0); } catch (e) { try { G.player.setPose(sx, sz, site.yaw || 0); } catch (e2) { } }
    try { if (G.player) G.player.health = 100; } catch (e) { }

    this.route = route; this.ci = 0; this.t = 0; this.offT = 0;
    this.buildDecor(route);
    this.buildMarkers();
    this.active = true; this.stage = 'count'; this.count = 3.6;
    try { if (typeof Missions !== 'undefined') Missions.hold = true; } catch (e) { }
    this.showHud();
    this.countShow('3');
    try { if (typeof Sfx !== 'undefined') Sfx.chime(4); } catch (e) { }
    if (route.fallback) this.toast('Circuit de Port-Azur indisponible : on utilise le circuit Vyraze.');
  },

  countShow(txt) {
    const c = this.$('mcount'); if (!c) return;
    c.textContent = txt; c.classList.remove('show');
    if (txt) { void c.offsetWidth; c.classList.add('show'); }
    this._lastCount = txt;
  },
  showHud() {
    const h = this.$('race-hud'); if (h) h.classList.add('show');
    const t = this.$('race-hud-title'); if (t) t.textContent = '🏁 ' + this.circuit().name;
  },
  hideHud() {
    const h = this.$('race-hud'); if (h) h.classList.remove('show');
    this.countShow('');
  },
  hideResult() { const r = this.$('race-result'); if (r) r.classList.remove('open'); },

  update(dt) {
    if (!this.active || !this.route) return;
    const G = Game;
    this._mt = (this._mt || 0) + dt;
    if (G.paused) return;
    const v = G.player;
    if (this.stage === 'count') {
      this.setMarker(0, this.route.cps[0].x, this.route.cps[0].z, 0x19d3e6, 34, 1.9, true);
      const c0 = Math.ceil(this.count); this.count -= dt; const c1 = Math.ceil(this.count);
      if (c1 !== c0 && c1 > 0) { this.countShow(String(c1)); try { Sfx.chime(4); } catch (e) { } }
      if (this.count <= 0) {
        this.stage = 'run'; this.t = 0;
        try { if (typeof Missions !== 'undefined') Missions.hold = false; } catch (e) { }
        this.countShow('Partez !');
        try { Sfx.chime(5); } catch (e) { }
        setTimeout(() => { if (this.stage === 'run') this.countShow(''); }, 1000);
      }
      this.updateHud();
      return;
    }
    if (this.stage !== 'run') return;
    this.t += dt;
    const cp = this.route.cps[this.ci];
    if (G.mode === 'car' && v && Math.hypot(v.pos.x - cp.x, v.pos.z - cp.z) < 15) {
      this.ci++;
      try { Sfx.chime(0); } catch (e) { }
      if (this.ci >= this.route.cps.length) { this.finish(); return; }
      try { Route.setQuiet(this.route.cps[this.ci].x, this.route.cps[this.ci].z); } catch (e) { }
    }
    if (G.mode !== 'car') {
      this.offT += dt;
      if (this.offT > 20) { this.fail('Tu as abandonné le véhicule'); return; }
    } else this.offT = 0;
    if (v && v.health <= 0) { this.fail('Véhicule hors d\'usage'); return; }
    if (this.t > 600) { this.fail('Temps dépassé (10 min)'); return; }
    /* marqueurs : point actuel + suivant */
    const cur = this.route.cps[this.ci];
    this.setMarker(0, cur.x, cur.z, this.ci === this.route.cps.length - 1 ? 0xffffff : 0x19d3e6, 34, 1.9, true);
    if (this.route.cps[this.ci + 1]) this.setMarker(1, this.route.cps[this.ci + 1].x, this.route.cps[this.ci + 1].z, 0x19d3e6, 8, 1.2, false);
    else if (this._markerMats && this._markerMats[1]) this._markerMats[1].g.visible = false;
    this.updateHud();
  },
  updateHud() {
    const timeEl = this.$('race-hud-time'), objEl = this.$('race-hud-obj');
    if (!timeEl || !objEl) return;
    const txt = this.stage === 'count' ? 'Prépare-toi…' : this.fmt(this.t);
    if (this._lastHud !== txt) { this._lastHud = txt; timeEl.textContent = txt; }
    const best = this.best();
    const obj = this.stage === 'count'
      ? 'Départ dans quelques secondes — ne bouge pas'
      : 'Point ' + Math.min(this.ci + 1, this.route.cps.length) + '/' + this.route.cps.length +
        (best ? '  ·  record <b>' + this.fmt(best) + '</b>' : '') +
        (this.offT > 0 ? '  ·  <b>Remonte en voiture : ' + Math.ceil(20 - this.offT) + ' s</b>' : '');
    if (objEl._v !== obj) { objEl._v = obj; objEl.innerHTML = obj; }
  },

  finish() {
    const t = this.t, circuit = this.circuit();
    const prev = this.best();
    const isRecord = !prev || t < prev;
    if (isRecord) this.saveBest(circuit.id, t);
    const par = this.route.len / 24;   /* ≈ 86 km/h de moyenne, comme le contre-la-montre */
    const medal = t < par * 0.86 ? '🥇 Or' : t < par ? '🥈 Argent' : '🥉 Bronze';
    try { if (typeof Missions !== 'undefined') Missions.hold = false; } catch (e) { }
    try { Route.clear(); } catch (e) { }
    try { if (typeof Sfx !== 'undefined') Sfx.chime(1); } catch (e) { }
    this.stage = 'done'; this.active = false;
    this.hideHud(); this.clearMarkers(); this.clearDecor();
    try { if (typeof Game !== 'undefined' && Game.started) Game.paused = true; } catch (e) { }   /* on fige le jeu le temps de lire le résultat */
    const medalEl = this.$('race-res-medal'), titleEl = this.$('race-res-title'),
      timeEl = this.$('race-res-time'), linesEl = this.$('race-res-lines');
    if (medalEl) medalEl.textContent = medal;
    if (titleEl) titleEl.textContent = circuit.name;
    if (timeEl) timeEl.textContent = this.fmt(t);
    if (linesEl) linesEl.innerHTML =
      'Temps : <b>' + this.fmt(t) + '</b> — ' + this.esc(this.carName(this.carType)) + '<br>' +
      (isRecord
        ? (prev ? '🎉 <b>Nouveau record !</b> (avant ' + this.fmt(prev) + ')' : '🎉 <b>Premier record sur ce circuit !</b>')
        : 'Record : <b>' + this.fmt(prev) + '</b>') +
      '<br>Longueur : ' + Math.round(this.route.len) + ' m · objectif or : moins de ' + this.fmt(par * 0.86);
    const r = this.$('race-result'); if (r) r.classList.add('open');
  },
  fail(why) {
    try { if (typeof Missions !== 'undefined') Missions.hold = false; } catch (e) { }
    try { Route.clear(); } catch (e) { }
    try { if (typeof Sfx !== 'undefined') Sfx.chime(3); } catch (e) { }
    this.stage = 'done'; this.active = false;
    this.hideHud(); this.clearMarkers(); this.clearDecor();
    try { if (typeof Game !== 'undefined' && Game.started) Game.paused = true; } catch (e) { }   /* on fige le jeu le temps de lire le résultat */
    const medalEl = this.$('race-res-medal'), titleEl = this.$('race-res-title'),
      timeEl = this.$('race-res-time'), linesEl = this.$('race-res-lines');
    if (medalEl) medalEl.textContent = 'Échec';
    if (titleEl) titleEl.textContent = this.circuit().name;
    if (timeEl) timeEl.textContent = this.fmt(this.t);
    if (linesEl) linesEl.innerHTML = this.esc(why) + '<br>Tu peux recommencer quand tu veux.';
    const r = this.$('race-result'); if (r) r.classList.add('open');
  },
  abandon() {
    if (!this.active) return;
    try { if (typeof Missions !== 'undefined') Missions.hold = false; } catch (e) { }
    try { Route.clear(); } catch (e) { }
    this.stage = 'done'; this.active = false;
    this.hideHud(); this.clearMarkers(); this.clearDecor();
    this.quitToCity();
    this.toast('Course abandonnée.');
  },
  quitToCity() {
    /* on remet la voiture d'origine, et on continue en mode GTA dans le monde */
    this.restoreOriginal();
    this.hideHud(); this.clearMarkers(); this.clearDecor();
    try { if (typeof Game !== 'undefined') Game.paused = false; } catch (e) { }
    this.toast('Retour à la ville — le mode GTA continue.');
  },

  /* =====================================================================
     Démarrage : on branche la mise à jour de la course sur la boucle
     du jeu (Game.tick), sans toucher à game.js.
     ===================================================================== */
  init() {
    if (this._inited) return; this._inited = true;
    try { this.buildUI(); } catch (e) { console.warn('course : interface', e); }
    try {
      if (typeof Game !== 'undefined' && Game.tick && !Game._raceWrapped) {
        Game._raceWrapped = true;
        const tick0 = Game.tick.bind(Game);
        Game.tick = function (dt) { tick0(dt); try { RaceMode.update(dt); } catch (e) { console.warn('course : mise à jour', e); } };
      }
    } catch (e) { console.warn('course : boucle du jeu', e); }
  },
};
window.RaceMode = RaceMode;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => RaceMode.init());
else RaceMode.init();
