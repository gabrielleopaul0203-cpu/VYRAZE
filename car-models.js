/* ============================================================================
   VYRAZE — vrais modèles 3D de voitures (GLB) pour les voitures de COURSE
   ----------------------------------------------------------------------------
   - Chargé après game.js. N'ajoute rien au mode GTA : seule la voiture de course
     reçoit le modèle (mm.glb = true). Trafic et voitures garées restent procéduraux.
   - Chaque GLB (dossier models/) est converti une fois en géométrie du jeu
     (positions, normales, couleurs, rugosité/métal, zones de peinture, roues) pour
     garder TOUT le reste : peinture de la carte, dégâts, pneus crevés, roues qui
     tournent, phares, vitres.
   - Si un fichier manque, ne se charge pas, ou si GLTFLoader est absent :
     la voiture procédurale d'origine est utilisée (aucun message d'erreur bloquant).
   - La « Saetta » (type 'super') est un modèle à part dans game.js (volant, écran,
     phares propres) : le GLB remplace sa carrosserie et ses roues en vue extérieure ;
     en vue cockpit / capot, le modèle d'origine (volant, écran) revient.
   Calibrage par voiture : CarModels.CFG (yaw en degrés, flip, paintHint…).
   ========================================================================== */
(function () {
  'use strict';
  var BASE = 'models/';
  var TABLE = {
    sport: 'sport.glb', coupe: 'coupe.glb', muscle: 'muscle.glb', sedan2: 'sedan2.glb',
    cross: 'cross.glb', hatch2: 'hatch2.glb', city: 'city.glb', suv: 'suv.glb', pickup: 'pickup.glb',
    super: 'super.glb',
  };
  /* types réellement branchés dans cette passe */
  var ENABLED = { sport: 1, coupe: 1, muscle: 1, sedan2: 1, cross: 1, hatch2: 1, city: 1, suv: 1, pickup: 1, super: 1 };
  /* dimensions des types qui n'ont pas d'entrée CAR_TYPES (la Saetta est un modèle à part dans game.js) */
  var DIM = { super: { L: 4.65, W: 2.02 } };
  /* réglages par modèle : yaw (degrés, appliqué en plus de l'orientation auto), flip (avant/arrière inversés),
     xfit (0..1 : part de la correction de largeur), paintHint ([r,g,b] sRGB 0..255 : couleur de carrosserie du modèle) */
  var CFG = {};
  var CREDITS = [
    { n: 'Kenney — Car Kit', l: 'CC0', u: 'https://kenney.nl/assets/car-kit' },
    { n: 'Classic Muscle car — Lexyc16', l: 'CC BY 4.0', u: 'https://sketchfab.com/3d-models/classic-muscle-car-641efc889e5f4543bae51d0922e6f4b3' },
    { n: 'Mini Car – Stylized Compact Vehicle — ARTEL_3D_STUDIO', l: 'CC BY 4.0', u: 'https://sketchfab.com/3d-models/mini-car-stylized-compact-vehicle-193415be3f8e4350b89256ca76e6fc10' },
  ];

  var CM = window.CarModels = {
    TABLE: TABLE, ENABLED: ENABLED, CFG: CFG, CREDITS: CREDITS, BASE: BASE,
    status: {},      /* type -> 'idle' | 'loading' | 'ready' | 'failed' */
    why: {},         /* type -> raison de l'échec / infos de conversion */
    info: {},        /* type -> { tris, wheels, paintTris, glassTris, ... } */
    geoByType: {}, _p: {},
  };

  function hasLoader() { return typeof THREE !== 'undefined' && !!THREE.GLTFLoader; }
  function enabled(type) { return !!(ENABLED[type] && TABLE[type]); }

  /* ------------------------------ chargement ------------------------------ */
  function fetchBuf(url, ms) {
    return new Promise(function (res, rej) {
      var done = false, ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var tm = setTimeout(function () { if (done) return; done = true; try { ctl && ctl.abort(); } catch (e) { } rej(new Error('délai dépassé')); }, ms || 25000);
      fetch(url, { cache: 'force-cache', signal: ctl ? ctl.signal : undefined }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      }).then(function (b) { if (done) return; done = true; clearTimeout(tm); res(b); })
        .catch(function (e) { if (done) return; done = true; clearTimeout(tm); rej(e); });
    });
  }
  function parse(buf, url) {
    return new Promise(function (res, rej) {
      try { new THREE.GLTFLoader().parse(buf, url.replace(/[^/]*$/, ''), res, rej); } catch (e) { rej(e); }
    });
  }
  CM.load = function (type) {
    if (!enabled(type)) return Promise.resolve(false);
    if (CM._p[type]) return CM._p[type];
    if (!hasLoader()) { CM.status[type] = 'failed'; CM.why[type] = 'GLTFLoader absent'; return (CM._p[type] = Promise.resolve(false)); }
    CM.status[type] = 'loading';
    var url = CM.BASE + TABLE[type];
    CM._p[type] = fetchBuf(url).then(function (b) { return parse(b, url); }).then(function (gltf) {
      var g = convert(gltf, type);
      if (!g) throw new Error('modèle inutilisable');
      CM.geoByType[type] = g; CM.status[type] = 'ready';
      return true;
    }).catch(function (e) {
      CM.status[type] = 'failed'; CM.why[type] = String(e && e.message || e);
      try { console.info('modèles 3D : ' + type + ' → voiture d\'origine (' + CM.why[type] + ')'); } catch (x) { }
      return false;
    });
    return CM._p[type];
  };
  /* attend le modèle (au plus ms millisecondes) ; ne rejette jamais */
  CM.ensure = function (type, ms) {
    if (!enabled(type)) return Promise.resolve(false);
    var p = CM.load(type);
    return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(false); }, ms || 12000); })]);
  };
  CM.preload = function () { Object.keys(ENABLED).forEach(function (t) { CM.load(t); }); };
  CM.ready = function (type) { return CM.status[type] === 'ready' && !!CM.geoByType[type]; };
  /* utilisé par CarLib / buildCarGeo (game.js) : null => géométrie procédurale */
  CM.geo = function (type /*, lod */) { return CM.ready(type) ? CM.geoByType[type] : null; };

  /* branche le modèle sur la voiture du joueur (G.car) ; sans effet si non prêt */
  CM.apply = function (car) {
    try {
      if (car && car.mats && !car.mm) return CM.applySuper(car);
      var mm = car && car.mm, type = car && car.type;
      if (!mm || !mm.mesh || !enabled(type) || !CM.ready(type) || typeof CarLib === 'undefined') return false;
      mm.glb = true;
      mm.mesh.geometry = CarLib.get(type, mm.lod || 0, true);
      if (mm.glass) mm.glass.geometry = mm.mesh.geometry;
      return true;
    } catch (e) { console.warn('modèles 3D : application', e); return false; }
  };

  /* ----- Saetta : modèle à part dans game.js (root + body + pivots de roues). On ajoute le GLB comme maillage
     à shader du jeu, on cache la carrosserie et les roues d'origine tant que la caméra est extérieure ;
     en vue cockpit / capot, on remet le modèle d'origine (volant, écran, tableau de bord). ----- */
  var SUP = null;
  CM.applySuper = function (car) {
    try {
      if (!CM.ready('super') || typeof makeCarMaterial !== 'function' || !car.root || !car.body) return false;
      var mat = makeCarMaterial(); if (car.mats.paint && car.mats.paint.color) mat.userData.u.uPaint.value.copy(car.mats.paint.color);
      var mesh = new THREE.Mesh(CM.geoByType.super, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'glb-saetta';
      /* recale sur la carrosserie d'origine (centre en z) */
      car.root.updateMatrixWorld(true);
      var bx = new THREE.Box3().setFromObject(car.body); if (bx.isEmpty() === false) { var rz = (bx.max.z + bx.min.z) / 2; if (isFinite(rz) && Math.abs(rz) < 1.5) mesh.position.z = rz; }
      car.root.add(mesh);
      SUP = { car: car, mesh: mesh, u: mat.userData.u, shown: null };
      CM.tick();
      return true;
    } catch (e) { console.warn('modèles 3D : Saetta', e); return false; }
  };
  CM.tick = function () {
    var S = SUP; if (!S) return;
    try {
      if (!S.car.root || !S.car.root.parent) { SUP = null; return; }
      var interior = (typeof Cam !== 'undefined') && Cam.mode > 2;
      if (S.shown !== !interior) {
        S.shown = !interior; S.mesh.visible = S.shown; S.car.body.visible = !S.shown;
        for (var i = 0; i < S.car.wheels.length; i++) S.car.wheels[i].pivot.visible = !S.shown;
      }
      var v = (typeof Game !== 'undefined') ? Game.player : null, u = S.u;
      if (v && u) {
        u.uSpin.value = (v.wheelRot || 0) % (Math.PI * 2); u.uSteer.value = v.delta || 0;
        if (u.uBrake) u.uBrake.value = v.brake > 0.1 ? 1.8 : 0;
        if (u.uHead && typeof CarPool !== 'undefined') u.uHead.value = CarPool.night * 2.4;
        if (u.uTail && typeof CarPool !== 'undefined') u.uTail.value = 0.15 + CarPool.night * 0.9;
        if (u.uDrl) u.uDrl.value = 0.6;
      }
    } catch (e) { SUP = null; }
  };

  /* ------------------------------ conversion ------------------------------ */
  var RX_WHEEL = /wheel|tire|tyre|roue|pneu|rim\b/i;
  var RX_WHEEL_NODE = /wheel|roue/i;
  var RX_FRONT = /front|avant|\bfr?[_\- ]?[lr]\b|_f[lr]\b|\bff|fl\b|fr\b/i;
  var RX_BACK = /back|rear|arri|_r[lr]\b|\brr|\brl\b/i;
  var RX_GLASS = /glass|window|vitre|windshield|windscreen|pare.?brise|verre/i;
  var RX_LIGHT = /head.?light|front.?light|phare|lamp|light|led|feu/i;
  var RX_TAIL = /tail|brake|rear.?light|stop|feu.?ar/i;

  function lin2(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function lum(c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function sat(c) { var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx > 1e-5 ? (mx - mn) / mx : 0; }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

  var _texCache = new WeakMap();
  function texData(tex) {
    if (!tex || !tex.image) return null;
    if (_texCache.has(tex)) return _texCache.get(tex);
    var im = tex.image, w = im.width || im.videoWidth, h = im.height || im.videoHeight, out = null;
    try {
      if (w && h) {
        var s = Math.min(1, 1024 / Math.max(w, h)), cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0, cw, ch);
        out = { d: cx.getImageData(0, 0, cw, ch).data, w: cw, h: ch, small: w * h <= 256 * 256 };
      }
    } catch (e) { out = null; }
    _texCache.set(tex, out); return out;
  }
  function sample(td, u, v, out) {      /* texture glTF : origine en haut à gauche, sRGB -> linéaire */
    u = u - Math.floor(u); v = v - Math.floor(v);
    var x = Math.min(td.w - 1, Math.floor(u * td.w)), y = Math.min(td.h - 1, Math.floor(v * td.h)), i = (y * td.w + x) * 4;
    out[0] = lin2(td.d[i] / 255); out[1] = lin2(td.d[i + 1] / 255); out[2] = lin2(td.d[i + 2] / 255); return out;
  }

  function convert(gltf, type) {
    var S = ((typeof CAR_TYPES !== 'undefined') ? CAR_TYPES[type] : null) || DIM[type];
    if (!S || !gltf || !gltf.scene) return null;
    var cfg = CFG[type] || {};
    var scene = gltf.scene; scene.updateMatrixWorld(true);

    /* --- 1. récupère les maillages (monde), détecte les roues --- */
    var meshes = [], wheelNodes = {};
    scene.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      var wn = null, a = o;
      while (a && a !== scene) { if (RX_WHEEL_NODE.test(a.name || '')) wn = a; a = a.parent; }   /* le nœud « wheel » le plus haut */
      var names = [], b = o; while (b && b !== scene) { names.push(b.name || ''); b = b.parent; }
      meshes.push({ o: o, wn: wn, name: names.join('/'), wheelish: !!wn || RX_WHEEL.test(o.name || '') });
      if (wn) wheelNodes[wn.uuid] = wn;
    });
    if (!meshes.length) return null;

    var tmpV = new THREE.Vector3(), tmpN = new THREE.Vector3(), nm = new THREE.Matrix3();
    var tris = [];   /* { v:[p0,p1,p2], n:[n0,n1,n2], c:[c0,c1,c2], mat, mesh } en repère monde (pas encore tourné) */
    var gl = { transparent: 0 };
    var totalTris = 0;
    meshes.forEach(function (mi) {
      var o = mi.o, g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, col = g.attributes.color;
      var idx = g.index ? g.index.array : null, n = idx ? idx.length : pos.count, M = o.matrixWorld, flip = M.determinant() < 0;
      nm.getNormalMatrix(M);
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      var groups = (Array.isArray(o.material) && g.groups && g.groups.length) ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
      if (!nor) { try { g.computeVertexNormals(); nor = g.attributes.normal; } catch (e) { return; } }
      for (var gi = 0; gi < groups.length; gi++) {
        var gr = groups[gi], mat = mats[gr.materialIndex] || mats[0] || {}, td = mat.map ? texData(mat.map) : null;
        var base = mat.color ? [mat.color.r, mat.color.g, mat.color.b] : [0.8, 0.8, 0.8];
        var mname = (mat.name || '') + ' ' + mi.name;
        var glassMat = RX_GLASS.test(mat.name || '') || (mat.transparent && mat.opacity < 0.95) || mat.opacity < 0.9;
        var emi = mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.25 && (mat.emissiveIntensity === undefined || mat.emissiveIntensity > 0.2);
        var end = Math.min(n, gr.start + gr.count);
        for (var t = gr.start; t + 2 < end + 0; t += 3) {
          var ia = idx ? idx[t] : t, ib = idx ? idx[t + 1] : t + 1, ic = idx ? idx[t + 2] : t + 2, ix = flip ? [ia, ic, ib] : [ia, ib, ic];
          var tri = { v: [], n: [], c: [], mat: mat, mname: mname, wheel: mi.wn ? mi.wn.uuid : (mi.wheelish ? 'w:' + mi.o.uuid : null), wheelName: mi.wn ? (mi.wn.name || '') : (mi.o.name || ''), glassMat: glassMat, emi: !!emi };
          for (var k = 0; k < 3; k++) {
            var i = ix[k];
            tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(M); tri.v.push([tmpV.x, tmpV.y, tmpV.z]);
            tmpN.set(nor.getX(i), nor.getY(i), nor.getZ(i)).applyMatrix3(nm).normalize(); if (flip) tmpN.negate(); tri.n.push([tmpN.x, tmpN.y, tmpN.z]);
            var c = base.slice();
            if (td && uv && !td.small) { var s = sample(td, uv.getX(i), uv.getY(i), [0, 0, 0]); c = [c[0] * s[0], c[1] * s[1], c[2] * s[2]]; }
            if (col) c = [c[0] * col.getX(i), c[1] * col.getY(i), c[2] * col.getZ(i)];
            tri.c.push(c);
          }
          if (td && uv && td.small) {   /* palette : une couleur franche par triangle (centre de gravité des UV) */
            var us = (uv.getX(ia) + uv.getX(ib) + uv.getX(ic)) / 3, vs = (uv.getY(ia) + uv.getY(ib) + uv.getY(ic)) / 3, s2 = sample(td, us, vs, [0, 0, 0]);
            var cc = [base[0] * s2[0], base[1] * s2[1], base[2] * s2[2]]; if (col) cc = [cc[0] * col.getX(ia), cc[1] * col.getY(ia), cc[2] * col.getZ(ia)];
            tri.c = [cc, cc, cc];
          }
          tris.push(tri);
        }
        totalTris += Math.max(0, Math.floor((end - gr.start) / 3));
      }
    });
    if (!tris.length) return null;
    if (tris.length > 250000) throw new Error('modèle trop lourd (' + tris.length + ' triangles)');

    /* --- 2. orientation : axe de longueur, avant = côté des roues « front » --- */
    var bb = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
    tris.forEach(function (T) { T.v.forEach(function (p) { if (p[0] < bb.x0) bb.x0 = p[0]; if (p[0] > bb.x1) bb.x1 = p[0]; if (p[2] < bb.z0) bb.z0 = p[2]; if (p[2] > bb.z1) bb.z1 = p[2]; }); });
    var lenAlongX = (bb.x1 - bb.x0) > (bb.z1 - bb.z0) * 1.02;
    /* centres de roues (monde) */
    var wmap = {};
    tris.forEach(function (T) {
      if (!T.wheel) return;
      var w = wmap[T.wheel] || (wmap[T.wheel] = { name: T.wheelName, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9, tris: [] });
      T.v.forEach(function (p) { w.x0 = Math.min(w.x0, p[0]); w.x1 = Math.max(w.x1, p[0]); w.y0 = Math.min(w.y0, p[1]); w.y1 = Math.max(w.y1, p[1]); w.z0 = Math.min(w.z0, p[2]); w.z1 = Math.max(w.z1, p[2]); });
      w.tris.push(T);
    });
    var W = Object.keys(wmap).map(function (k) { return wmap[k]; });
    /* un « wheel » qui englobe tout le véhicule n'est pas une roue : on ignore */
    var bigY = 0; tris.forEach(function (T) { T.v.forEach(function (p) { bigY = Math.max(bigY, p[1]); }); });
    W = W.filter(function (w) { return (w.y1 - w.y0) < 0.95 * Math.max(1e-6, bigY) + 1e-6; });
    var fx = 0, fz = 1;   /* direction d'avant actuelle (axe monde) */
    var frontC = [], backC = [];
    W.forEach(function (w) {
      var cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, isF = RX_FRONT.test(w.name), isB = RX_BACK.test(w.name);
      if (isF && !isB) frontC.push([cx, cz]); else if (isB && !isF) backC.push([cx, cz]);
    });
    var along = lenAlongX ? 0 : 1, sgn = 1, known = false;
    if (frontC.length && backC.length) {
      var avg = function (a, i) { var s = 0; a.forEach(function (p) { s += p[i]; }); return s / a.length; };
      var d = avg(frontC, along) - avg(backC, along); sgn = d >= 0 ? 1 : -1; known = true;
    } else {
      /* pas de nom exploitable : on suppose l'avant du glTF vers +Z (convention) */
      sgn = 1;
    }
    if (cfg.flip) sgn = -sgn;
    if (lenAlongX) { fx = sgn; fz = 0; } else { fx = 0; fz = sgn; }
    var th = Math.atan2(-fx, fz) + (cfg.yaw || 0) * Math.PI / 180, ct = Math.cos(th), st = Math.sin(th);
    function rot(p) { return [p[0] * ct + p[2] * st, p[1], -p[0] * st + p[2] * ct]; }
    function rotN(p) { return [p[0] * ct + p[2] * st, p[1], -p[0] * st + p[2] * ct]; }
    tris.forEach(function (T) { T.v = T.v.map(rot); T.n = T.n.map(rotN); });
    W.forEach(function (w) { w.tris.forEach(function () { }); });

    /* --- 3. échelle (longueur L), largeur douce vers W, centrage, sol y=0 --- */
    var b2 = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    tris.forEach(function (T) { T.v.forEach(function (p) { b2.x0 = Math.min(b2.x0, p[0]); b2.x1 = Math.max(b2.x1, p[0]); b2.y0 = Math.min(b2.y0, p[1]); b2.y1 = Math.max(b2.y1, p[1]); b2.z0 = Math.min(b2.z0, p[2]); b2.z1 = Math.max(b2.z1, p[2]); }); });
    var len = b2.z1 - b2.z0, wid = b2.x1 - b2.x0, hei = b2.y1 - b2.y0;
    if (!(len > 1e-4 && wid > 1e-4 && hei > 1e-4)) return null;
    var s = S.L / len, kx = 1 + (Math.max(0.9, Math.min(1.1, S.W / (wid * s))) - 1) * (cfg.xfit === undefined ? 1 : cfg.xfit);
    var cx0 = (b2.x0 + b2.x1) / 2, cz0 = (b2.z0 + b2.z1) / 2, y0 = b2.y0;
    var sy = s * (cfg.sy || 1);
    function fin(p) { return [(p[0] - cx0) * s * kx, (p[1] - y0) * sy, (p[2] - cz0) * s]; }
    tris.forEach(function (T) {
      T.v = T.v.map(fin);
      T.n = T.n.map(function (n) { var x = n[0] / kx, l = Math.hypot(x, n[1], n[2]) || 1; return [x / l, n[1] / l, n[2] / l]; });
    });
    var H = hei * sy, Lh = S.L;

    /* --- 4. classement des triangles (rôles) --- */
    tris.forEach(function (T) {
      T.ctr = [(T.v[0][0] + T.v[1][0] + T.v[2][0]) / 3, (T.v[0][1] + T.v[1][1] + T.v[2][1]) / 3, (T.v[0][2] + T.v[1][2] + T.v[2][2]) / 3];
      T.col = [(T.c[0][0] + T.c[1][0] + T.c[2][0]) / 3, (T.c[0][1] + T.c[1][1] + T.c[2][1]) / 3, (T.c[0][2] + T.c[1][2] + T.c[2][2]) / 3];
      var e1 = [T.v[1][0] - T.v[0][0], T.v[1][1] - T.v[0][1], T.v[1][2] - T.v[0][2]], e2 = [T.v[2][0] - T.v[0][0], T.v[2][1] - T.v[0][1], T.v[2][2] - T.v[0][2]];
      T.area = 0.5 * Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]);
    });
    /* couleur de carrosserie : amas dominant (surface) parmi les triangles hors roues / vitres / lumières */
    var buckets = {};
    tris.forEach(function (T) {
      if (T.wheel || T.glassMat || T.emi) return;
      var L = lum(T.col); if (L < 0.025) return;
      var key = Math.round(Math.pow(T.col[0], 0.45) * 8) + ',' + Math.round(Math.pow(T.col[1], 0.45) * 8) + ',' + Math.round(Math.pow(T.col[2], 0.45) * 8);
      var b = buckets[key] || (buckets[key] = { a: 0, c: [0, 0, 0], w: 0 });
      var wgt = T.area * (sat(T.col) > 0.35 ? 1 : 0.12);   /* la carrosserie est colorée : gris / noir = bas de caisse, pare-chocs… */
      b.w += wgt; b.a += T.area; b.c[0] += T.col[0] * T.area; b.c[1] += T.col[1] * T.area; b.c[2] += T.col[2] * T.area;
    });
    var ref = null, bestA = 0;
    Object.keys(buckets).forEach(function (k) { var b = buckets[k]; if (b.w > bestA) { bestA = b.w; ref = [b.c[0] / b.a, b.c[1] / b.a, b.c[2] / b.a]; } });
    if (cfg.paintHint) ref = [lin2(cfg.paintHint[0] / 255), lin2(cfg.paintHint[1] / 255), lin2(cfg.paintHint[2] / 255)];
    var tol = 0.1 + 0.25 * Math.max(0, lum(ref || [0, 0, 0]));   /* tolérance de teinte (variantes ombrées de la carrosserie) */

    var stats = { tris: tris.length, paint: 0, glass: 0, wheel: 0, light: 0, other: 0 };
    function role(T) {
      var c = T.col, L = lum(c), nm = T.mname, y = T.ctr[1], z = T.ctr[2];
      if (T.wheel) return L < 0.06 ? 'rubber' : (sat(c) < 0.25 ? 'rim' : 'rim');
      if (T.glassMat) return 'glass';
      if (T.emi || RX_TAIL.test(nm) && z < 0) return z > 0 ? 'head' : 'tail';
      if (RX_LIGHT.test(nm) && !RX_WHEEL.test(nm)) return z > 0 ? 'head' : 'tail';
      if (ref && dist(c, ref) < tol && L > 0.02) return 'paint';
      if (c[2] >= c[0] * 1.06 && L < 0.25 && y > H * 0.56 && T.n[0][1] > -0.3) return 'glass';   /* en dessous : passages de roue / bas de caisse gris-bleu = garniture */
      if (c[2] >= c[0] * 1.03 && L > 0.35 && sat(c) < 0.5 && y > H * 0.5 && T.n[0][1] > -0.3 && !(ref && dist(c, ref) < tol)) return 'glass';   /* vitres claires (palette Kenney) */
      if (z > Lh * 0.36 && y < H * 0.78 && L > 0.5 && sat(c) < 0.55) return 'head';
      if (z < -Lh * 0.36 && c[0] > 0.22 && c[0] > c[1] * 2 && c[0] > c[2] * 2) return 'tail';
      if (L < 0.04) return 'black';
      return 'trim';
    }
    var MT = {
      rubber: { r: 0.88, m: 0, p: 0, e: 0 }, rim: { r: 0.24, m: 0.9, p: 0, e: 0 }, glass: { r: 0.035, m: 0.55, p: 0, e: 0 },
      head: { r: 0.06, m: 0.7, p: 0, e: 1 }, tail: { r: 0.12, m: 0.25, p: 0, e: 2 }, black: { r: 0.6, m: 0, p: 0, e: 0 },
      trim: { r: 0.45, m: 0.15, p: 0, e: 0 }, paint: { r: 0.3, m: 0.4, p: 1, e: 0 },
    };
    var palGlass = [0.016, 0.024, 0.032];

    /* --- 5. roues : centre (repère final), kind 1 arrière / 2 avant --- */
    var wheels = [], wid2 = {};
    W.forEach(function (w) {
      var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      w.tris.forEach(function (T) { T.v.forEach(function (p) { for (var i = 0; i < 3; i++) { if (p[i] < mn[i]) mn[i] = p[i]; if (p[i] > mx[i]) mx[i] = p[i]; } }); });
      var ctr = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
      /* une vraie roue : plus haute que large, proche du sol, pas plus grande que ~60 % de la hauteur */
      var dy = mx[1] - mn[1], dz = mx[2] - mn[2];
      if (!(dy > 0.12 && dy < H * 0.95 && Math.abs(dy - dz) < Math.max(dy, dz) * 0.35 && ctr[1] < H * 0.6)) { w.bad = true; return; }
      w.ctr = ctr; w.kind = ctr[2] > 0 ? 2 : 1; wheels.push(w);
    });
    /* garde 4 roues au plus (les 4 plus proches du sol / des extrémités) */
    wheels.forEach(function (w) { w.tris.forEach(function (T) { T.wheelCtr = w.ctr; T.wheelKind = w.kind; }); });
    stats.wheels = wheels.length;

    /* --- 6. construit la géométrie du jeu --- */
    var acc = new CarAcc();
    function mt(c, role2) {
      var m = MT[role2];
      return { c: c, r: m.r, m: m.m, p: m.p, e: m.e };
    }
    tris.forEach(function (T) {
      var rl = role(T), cc;
      if (!T.wheelCtr && T.wheel) { rl = (rl === 'rubber' || rl === 'rim') ? 'trim' : rl; }
      if (rl === 'paint') { cc = [Math.min(1.25, T.col[0] / Math.max(ref[0], 0.02)), Math.min(1.25, T.col[1] / Math.max(ref[1], 0.02)), Math.min(1.25, T.col[2] / Math.max(ref[2], 0.02))]; stats.paint++; }
      else if (rl === 'glass') { cc = palGlass; stats.glass++; }
      else if (rl === 'head') { cc = [Math.max(T.col[0], 0.55), Math.max(T.col[1], 0.55), Math.max(T.col[2], 0.5)]; stats.light++; }
      else if (rl === 'tail') { cc = [Math.max(T.col[0], 0.35), T.col[1] * 0.4, T.col[2] * 0.4]; stats.light++; }
      else if (rl === 'rubber') { cc = [Math.min(T.col[0], 0.03), Math.min(T.col[1], 0.03), Math.min(T.col[2], 0.03)]; stats.wheel++; }
      else if (rl === 'rim') { cc = T.col; stats.wheel++; }
      else { cc = T.col; stats.other++; }
      var m = mt(cc, rl);
      if (T.wheelCtr) acc.wh = [T.wheelCtr[0], T.wheelCtr[1], T.wheelCtr[2], T.wheelKind]; else acc.wh = [0, 0, 0, 0];
      /* normales de la carrosserie : lissées par sommet (déjà fournies) ; sinon normale de face */
      acc.tri(T.v[0], T.v[1], T.v[2], T.n[0], T.n[1], T.n[2], m);
    });
    var g = acc.build();
    g.userData.glb = true;
    CM.info[type] = {
      tris: stats.tris, paint: stats.paint, glass: stats.glass, light: stats.light, wheelTris: stats.wheel, wheels: wheels.length,
      orientation: known ? 'auto (roues avant/arrière nommées)' : 'par défaut (avant = +Z)', scale: +s.toFixed(4),
      size: [+(wid * s * kx).toFixed(2), +(hei * s).toFixed(2), +S.L.toFixed(2)], paintRef: ref ? ref.map(function (v) { return +v.toFixed(3); }) : null,
    };
    return g;
  }
  CM._convert = convert;   /* pour les tests */

  /* ------------------------------ crédits ------------------------------ */
  CM.creditsHTML = function () {
    return CREDITS.map(function (c) { return '<a href="' + c.u + '" target="_blank" rel="noopener">' + c.n + '</a> (' + c.l + ')'; }).join(' · ');
  };
  function addFooter() {
    try {
      if (document.getElementById('cm-credits')) return;
      var el = document.createElement('div'); el.id = 'cm-credits';
      el.innerHTML = 'Modèles 3D : ' + CM.creditsHTML();
      el.style.cssText = 'position:fixed;left:8px;bottom:4px;z-index:3;font:10px/1.3 system-ui,sans-serif;color:rgba(255,255,255,.45);pointer-events:auto;max-width:70vw';
      el.querySelectorAll('a').forEach(function (a) { a.style.color = 'inherit'; });
      document.body.appendChild(el);
      var hide = function () { var g = (typeof Game !== 'undefined') ? Game : null; el.style.display = (g && g.started) ? 'none' : ''; };
      setInterval(hide, 1500); hide();
    } catch (e) { }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { addFooter(); setTimeout(CM.preload, 400); });
    else { addFooter(); setTimeout(CM.preload, 400); }
  }
})();
