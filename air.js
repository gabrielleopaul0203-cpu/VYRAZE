/* =====================================================================
   air.js — Avion de chasse volable, 5 étoiles, police aérienne, hélicoptère amélioré
   Fichier à part : game.js n'a que trois petites retouches (paramètres de vol par appareil).
   - FighterLib : modèle 3D de l'avion de chasse (et sa version police), généré par le code
   - Air.update  : vol du joueur (canon, dégâts, radar, aide aux commandes), vol d'appareil → étoiles
   - Air.jets    : chasseurs de la police qui poursuivent en l'air (et tirent)
   - Police.heliUpdate : hélicoptère de police v2 (poursuite, recherche, projecteur, anti-collision)
   ===================================================================== */
(function () {
  'use strict';
  if (typeof Pilot === 'undefined' || typeof PlaneLib === 'undefined' || typeof Police === 'undefined' || typeof Wanted === 'undefined') return;

  const V3 = THREE.Vector3;
  const tmpA = new V3(), tmpB = new V3(), tmpC = new V3(), tmpD = new V3(), UP = new V3(0, 1, 0), ZAX = new V3(0, 0, 1);
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------------------------------------------------------------- 1. modèle 3D */
  const FT = {   // paramètres de vol (lus par Pilot.planeStep)
    L: 16.4, D: 1.7, span: 9.8, wingArea: 36, mass: 11500, thrust: 100000, vr: 58, gearH: 0.95, nose: 5.2, tail: 4,
    seats: 1, fixedGear: false, eng: [{ r: 0.55 }], cd0: 0.03, pmax: 1.15, rmax: 2.7, hp: 100,
  };
  const FL = {
    _g: null, _m: {},
    mat(kind) {
      if (this._m[kind]) return this._m[kind];
      const s = (o) => new THREE.MeshStandardMaterial(Object.assign({ side: THREE.DoubleSide }, o));
      const M = this._m;
      M.grey = s({ color: 0x7b828b, roughness: 0.42, metalness: 0.45 });
      M.greyL = s({ color: 0x9aa1aa, roughness: 0.45, metalness: 0.4 });
      M.dark = s({ color: 0x15171a, roughness: 0.6, metalness: 0.3 });
      M.metal = s({ color: 0x555a60, roughness: 0.3, metalness: 0.9 });
      M.glass = new THREE.MeshStandardMaterial({ color: 0x1a2a38, roughness: 0.05, metalness: 0.7, transparent: true, opacity: 0.82, envMapIntensity: 1.6 });
      M.police = s({ color: 0xe9edf3, roughness: 0.4, metalness: 0.3 });
      M.policeB = s({ color: 0x1b3f8f, roughness: 0.45, metalness: 0.3 });
      M.flame = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      M.flame2 = new THREE.MeshBasicMaterial({ color: 0x80c0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      M.red = new THREE.MeshBasicMaterial({ color: 0xff2a1a }); M.green = new THREE.MeshBasicMaterial({ color: 0x1aff5a }); M.blue = new THREE.MeshBasicMaterial({ color: 0x2a5cff });
      M.tire = s({ color: 0x1b1b1d, roughness: 0.9 });
      M.decal = new THREE.MeshBasicMaterial({ map: canvasTex(512, 96, (g, w, h) => {
        g.clearRect(0, 0, w, h); g.fillStyle = '#10256b'; g.font = 'bold 66px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('POLICE', w / 2, h / 2 + 3);
      }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
      return M[kind];
    },
    geo() {
      if (this._g) return this._g;
      const R = 0.85, G = {};
      const st = [
        { z: -8.0, cy: 0.05, rx: 0.5, rt: 0.5, rb: 0.5 }, { z: -6.6, cy: 0.04, rx: 0.64, rt: 0.66, rb: 0.62 }, { z: -4.0, cy: 0, rx: 0.8, rt: 0.84, rb: 0.82 },
        { z: -0.5, cy: 0, rx: 0.82, rt: 0.86, rb: 0.88 }, { z: 2.4, cy: 0, rx: 0.7, rt: 0.78, rb: 0.7 }, { z: 4.8, cy: -0.02, rx: 0.42, rt: 0.42, rb: 0.38 },
        { z: 6.7, cy: -0.04, rx: 0.2, rt: 0.2, rb: 0.17 }, { z: 8.15, cy: -0.05, rx: 0.015, rt: 0.015, rb: 0.015 },
      ];
      G.body = PlaneLib.tube(st, 22);
      const wing = (s, y, z0, ch0, ch1, tip, z1, th) => [
        PlaneLib.wing([{ p: [0.55 * s, y, z0], c: ch0, t: th }, { p: [tip * s, y + 0.05, z1], c: ch1, t: th * 0.7 }], [0, 1, 0], 8, true, false)];
      G.wingR = wing(1, -0.18, 1.8, 6.4, 1.5, 4.9, -2.6, 0.045)[0]; G.wingL = wing(-1, -0.18, 1.8, 6.4, 1.5, 4.9, -2.6, 0.045)[0];
      const stab = (s) => PlaneLib.wing([{ p: [0.7 * s, 0, -5.0], c: 2.8, t: 0.05 }, { p: [3.0 * s, 0.02, -6.9], c: 1.0, t: 0.04 }], [0, 1, 0], 6, true, false);
      G.stabR = stab(1); G.stabL = stab(-1);
      const fin = (s) => PlaneLib.wing([{ p: [0.95 * s, 0.75, -3.3], c: 3.4, t: 0.05 }, { p: [1.55 * s, 2.85, -6.2], c: 1.3, t: 0.04 }], [1, 0, 0], 6, true, false);
      G.finR = fin(1); G.finL = fin(-1);
      this._g = G; return G;
    },
    /* opts : police (livrée police), centered (origine au centre du fuselage, train rentré) */
    make(opts = {}) {
      const G = this.geo(), police = !!opts.police, grp = new THREE.Group(), body = new THREE.Group();
      if (!opts.centered) body.position.y = 0.85 + FT.gearH;
      grp.add(body);
      const add = (geo, mat, x = 0, y = 0, z = 0, sh = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sh; m.receiveShadow = true; body.add(m); return m; };
      const mBody = police ? this.mat('police') : this.mat('grey'), mWing = police ? this.mat('police') : this.mat('greyL'), mTail = police ? this.mat('policeB') : this.mat('grey');
      add(G.body, mBody);
      for (const k of ['wingR', 'wingL', 'stabR', 'stabL']) add(G[k], mWing);
      for (const k of ['finR', 'finL']) add(G[k], mTail);
      // verrière + siège
      const can = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), this.mat('glass')); can.scale.set(0.46, 0.4, 1.75); can.position.set(0, 0.78, 2.7); body.add(can);
      add(new THREE.BoxGeometry(0.5, 0.06, 1.0), this.mat('dark'), 0, 0.84, 2.35);
      // entrées d'air sous le fuselage
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(0.62, 0.7, 2.3), mBody, 0.64 * s, -0.38, 1.9);
        add(new THREE.PlaneGeometry(0.5, 0.58), this.mat('dark'), 0.64 * s, -0.38, 3.07).rotation.y = 0;
      }
      // tuyère + post-combustion
      add(new THREE.CylinderGeometry(0.5, 0.42, 0.9, 18, 1, true), this.mat('metal'), 0, 0.05, -8.2).rotation.x = Math.PI / 2;
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1, 14, 1, true), this.mat('flame')); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.05, -8.6); body.add(fl);
      const fl2 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1, 12, 1, true), this.mat('flame2')); fl2.rotation.x = -Math.PI / 2; fl2.position.set(0, 0.05, -8.4); body.add(fl2);
      // sonde de nez, missiles en bout d'aile
      add(new THREE.CylinderGeometry(0.02, 0.05, 1.1, 6), this.mat('metal'), 0, -0.05, 8.65).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.09, 0.09, 2.4, 8), this.mat('greyL'), 4.95 * s, -0.12, -1.0).rotation.x = Math.PI / 2;
      // feux
      const nav = [[-4.95, -0.1, -2.7, 'red'], [4.95, -0.1, -2.7, 'green']].map(([x, y, z, c]) => add(new THREE.SphereGeometry(0.1, 8, 6), this.mat(c), x, y, z, false));
      const strobe = add(new THREE.SphereGeometry(0.14, 8, 6), police ? this.mat('blue') : this.mat('red'), 0, 2.9, -6.4, false);
      // police : bande et textes
      if (police) {
        for (const s of [-1, 1]) { const d = add(new THREE.PlaneGeometry(3.6, 0.68), this.mat('decal'), 0.9 * s, 0.1, -3.1, false); d.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; d.scale.y = 1; }
      }
      // train d'atterrissage
      const gear = new THREE.Group(); body.add(gear);
      const strut = (x, z, len) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, len, 8), this.mat('metal')); m.position.set(x, -0.85 - len / 2 + 0.1, z); gear.add(m); const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14), this.mat('tire')); w.rotation.z = Math.PI / 2; w.position.set(x, -0.85 - len + 0.0, z); gear.add(w); };
      strut(0, 4.2, FT.gearH - 0.25); strut(1.4, -0.8, FT.gearH - 0.25); strut(-1.4, -0.8, FT.gearH - 0.25);
      if (opts.centered) gear.visible = false;
      const P = {
        group: grp, body, type: 'fighter', T: FT, engines: 0, gear: 1, strobeOn: false, t: Math.random() * 5, police,
        tick(dt, night) {
          this.t += dt;
          const e = this.engines, on = e > 0.05, flick = 0.9 + Math.sin(this.t * 53) * 0.1;
          fl.visible = fl2.visible = on;
          if (on) { const l = (0.8 + e * 5.2) * flick; fl.scale.set(0.6 + e * 0.5, l, 0.6 + e * 0.5); fl2.scale.set(0.8, l * 0.55, 0.8); fl.position.z = -8.1 - l / 2; fl2.position.z = -8.1 - l * 0.275; fl.material.opacity = 0.35 + e * 0.5; }
          gear.visible = !opts.centered && (this.gear === undefined ? 1 : this.gear) > 0.5;
          const flash = police ? (this.t % 0.5) < 0.12 : (this.t % 1.1) < 0.1;
          strobe.visible = flash || (police && (this.t % 0.5) > 0.25 && (this.t % 0.5) < 0.37);
          if (police) strobe.material = ((this.t % 0.5) < 0.25) ? FL.mat('red') : FL.mat('blue');
          for (const n of nav) n.visible = night > 0.2 || on;
        },
      };
      return P;
    },
  };
  window.FighterLib = FL;
  const _bulRef = () => Bul;

  /* ---------------------------------------------------------------- 2. projectiles traçants */
  const Bul = {
    N: 120, list: [], mesh: null, inst: null,
    init(scene) {
      if (this.mesh) return;
      const g = new THREE.BoxGeometry(0.16, 0.16, 8); g.translate(0, 0, 4);
      this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffe38a, fog: false }), this.N);
      this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh);
      this.red = new THREE.MeshBasicMaterial({ color: 0xff7a5a, fog: false });
      this.mesh2 = new THREE.InstancedMesh(g, this.red, this.N); this.mesh2.frustumCulled = false; this.mesh2.count = 0; scene.add(this.mesh2);
    },
    spawn(pos, dir, speed, inherit, owner) {
      if (this.list.length >= this.N * 2) this.list.shift();
      const v = dir.clone().multiplyScalar(speed); if (inherit) v.add(inherit);
      this.list.push({ p: pos.clone(), v, life: 1.5, owner });
    },
    update(dt, G) {
      if (!this.mesh) return;
      const q = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new V3(1, 1, 1);
      let a = 0, b = 0;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const s = this.list[i], p0 = tmpA.copy(s.p);
        s.p.addScaledVector(s.v, dt); s.life -= dt;
        let dead = s.life <= 0;
        if (!dead && s.p.y < Math.max(World.heightAt(s.p.x, s.p.z), WATER)) { Parts.emit(s.p, 0, 2, 0, 0.9, 0.8, 0.5, 0.5, 0.4, 3, 1, 0.7); dead = true; }
        if (!dead) dead = Air.bulletHit(s, p0, G);
        if (dead) { this.list.splice(i, 1); continue; }
        const ownP = s.owner === 'player';
        q.setFromUnitVectors(ZAX, tmpB.copy(s.v).normalize());
        m.compose(s.p, q, one);
        if (ownP) { if (a < this.N) this.mesh.setMatrixAt(a++, m); } else if (b < this.N) this.mesh2.setMatrixAt(b++, m);
      }
      this.mesh.count = a; this.mesh2.count = b; this.mesh.instanceMatrix.needsUpdate = true; this.mesh2.instanceMatrix.needsUpdate = true;
    },
  };

  /* ---------------------------------------------------------------- 3. module principal */
  const Air = window.Air = {
    get Bul() { return Bul; },
    jets: [], hot: false, stolen: null, jetT: 6, ammo: 500, fireT: 0, warnT: 0, hitFlash: 0, ready: false, helpT: 0, touchFire: false, _toastT: 0,
    flying() { return Game.mode === 'plane' && !!Pilot.cur; },
    craft() { return Pilot.cur && Pilot.cur.kind === 'plane' ? Pilot.cur : null; },
    centre(c, out) { const up = tmpC.set(0, 1, 0).applyQuaternion(c.q); return out.copy(c.pos).addScaledVector(up, c.T.gearH + c.T.D * 0.5); },
    init(scene) {
      if (this.ready) return; this.ready = true; this.scene = scene;
      Bul.init(scene);
      CRIMES.stealJet = { star: 5, heat: 420 };
      CRIMES.stealPlane = { star: 3, heat: 160 };
    },
    /* l'avion de chasse est garé sur l'aire de maintenance, à côté de l'avion d'affaires */
    addFighter(x, z, yaw, name) {
      const P = FL.make({ police: false }), T = FT;
      const c = { kind: 'plane', type: 'fighter', al: 0, name, P, T, home: { x, z, yaw }, pos: new V3(x, HUB_Y, z), vel: new V3(), q: new THREE.Quaternion().setFromAxisAngle(UP, yaw), rates: new V3(), thr: 0, gear: 1, speed: 0, onGround: true, alt: 0, stall: 0, hp: FT.hp };
      P.group.position.copy(c.pos); P.group.quaternion.copy(c.q); Pilot.scene.add(P.group);
      c.col = { minX: x - T.L / 2, maxX: x + T.L / 2, minZ: z - T.L / 2, maxZ: z + T.L / 2, y0: HUB_Y, y1: HUB_Y + T.D + T.gearH, type: 'bld', craft: c };
      (Collide.extra || (Collide.extra = [])).push(c.col); Pilot.crafts.push(c); Pilot.updCol(c);
      return c;
    },
    /* ---- police aérienne : chasseurs ---- */
    wantJets() { const s = Wanted.stars; return !this.hot || !this.flying() ? 0 : s >= 5 ? 3 : s >= 4 ? 2 : s >= 3 ? 1 : 0; },
    spawnJet(ctx) {
      const c = this.craft(), P = ctx.ppos, V = ctx.pvel;
      const a = Math.atan2(V.x, V.z) + Math.PI + rnd(-1.1, 1.1), dist = rnd(1700, 2300);
      const x = P.x + Math.sin(a) * dist, z = P.z + Math.cos(a) * dist, y = Math.max(P.y + rnd(-30, 120), Math.max(World.heightAt(x, z), WATER) + 260);
      const m = FL.make({ police: true, centered: true });
      const j = { mesh: m.group, P: m, pos: new V3(x, y, z), fwd: new V3(P.x - x, 0, P.z - z).normalize(), speed: 190, roll: 0, hp: 60, mode: 'chase', fireT: rnd(2, 4), burst: 0, side: this.jets.length % 2 ? 1 : -1, sees: false, t: 0 };
      m.engines = 0.8; this.scene.add(j.mesh); this.jets.push(j);
      UIHooks.toast('Chasseurs de la police en approche');
    },
    killJet(j, G) {
      Arsenal.explode(G, j.pos.x, j.pos.y, j.pos.z, 14, 0);
      for (let k = 0; k < 50; k++) Parts.emit(j.pos, rnd(-14, 14), rnd(-4, 14), rnd(-14, 14), 0.2, 0.2, 0.2, rnd(1.5, 3.5), rnd(2, 4), -2, 0.8, 0.9);
      this.scene.remove(j.mesh); const i = this.jets.indexOf(j); if (i >= 0) this.jets.splice(i, 1);
      this.jetT = 14;
      UIHooks.toast('Chasseur de la police abattu');
    },
    jetUpdate(dt, ctx, G) {
      const want = this.wantJets(), active = this.jets.filter(j => j.mode !== 'leave').length;
      this.jetT -= dt;
      if (active < want && this.jetT <= 0 && this.jets.length < 3) { this.spawnJet(ctx); this.jetT = 9; }
      const c = this.craft(), P = ctx.ppos, V = ctx.pvel, pf = c ? tmpD.set(0, 0, 1).applyQuaternion(c.q) : tmpD.set(0, 0, 1);
      let firing = 0;
      for (let i = this.jets.length - 1; i >= 0; i--) {
        const j = this.jets[i]; j.t += dt;
        if (j.mode === 'chase' && (active > want && i >= want || !want)) j.mode = 'leave';
        // objectif : un point derrière le joueur (décalé de chaque côté), 130 m ; en fuite : cap au large
        const tgt = tmpA;
        if (j.mode === 'chase') {
          tgt.copy(P).addScaledVector(V, 0.5).addScaledVector(pf, -140);
          tgt.x += pf.z * 45 * j.side; tgt.z -= pf.x * 45 * j.side;
        } else tgt.copy(j.pos).addScaledVector(j.fwd, 800).y += 120;
        const d = tmpB.copy(tgt).sub(j.pos), dist = d.length(); d.multiplyScalar(1 / (dist || 1));
        // relief et immeubles : on prend de l'altitude avant d'y arriver
        const la = tmpC.copy(j.pos).addScaledVector(j.fwd, j.speed * 2.6);
        const need = Math.max(Math.max(World.heightAt(la.x, la.z), WATER) + 90, Police.maxBldgNear(la.x, la.z, 40) + 60, Math.max(World.heightAt(j.pos.x, j.pos.z), WATER) + 70);
        if (j.pos.y + j.fwd.y * j.speed * 2.6 < need || j.pos.y < need - 25) { d.y = Math.max(d.y, 0.55); d.normalize(); }
        // virage borné
        const ang = Math.acos(clamp(j.fwd.dot(d), -1, 1)), maxA = (0.95 * Math.min(1.2, j.speed / 150) + (j.mode === 'leave' ? 0.2 : 0)) * dt;
        if (ang > 1e-4) { const ax = tmpC.copy(j.fwd).cross(d); if (ax.lengthSq() > 1e-8) { ax.normalize(); j.fwd.applyAxisAngle(ax, Math.min(ang, maxA)).normalize(); const sgn = Math.sign(ax.y); j.roll = lerp(j.roll, clamp(-sgn * Math.min(ang, 0.5) * 2.2, -1.2, 1.2), damp(3, dt)); } }
        else j.roll = lerp(j.roll, 0, damp(3, dt));
        // vitesse : on cale celle du joueur (avec une marge), 110–330 m/s
        const ps = c ? c.speed : 120, ws = j.mode === 'leave' ? 220 : clamp(ps * 1.04 + (dist - 160) * 0.35, 110, 330);
        j.speed = lerp(j.speed, ws, damp(0.6, dt));
        j.pos.addScaledVector(j.fwd, j.speed * dt);
        const gnd = Math.max(World.heightAt(j.pos.x, j.pos.z), WATER) + 35; if (j.pos.y < gnd) { j.pos.y = gnd; j.fwd.y = Math.max(0.15, j.fwd.y); j.fwd.normalize(); }
        j.mesh.position.copy(j.pos); j.mesh.up.set(0, 1, 0); j.mesh.lookAt(tmpC.copy(j.pos).add(j.fwd)); j.mesh.rotateZ(j.roll);
        j.P.engines = 0.9; j.P.tick(dt, Env.night);
        // vue du joueur : le ciel est dégagé
        const dp = j.pos.distanceTo(P); j.sees = j.mode === 'chase' && dp < 2600; if (j.sees) Wanted.seenNow = true;
        // tir : seulement dans l'axe du joueur et à portée, un chasseur à la fois
        j.fireT -= dt;
        if (j.mode === 'chase' && c && dp < 520 && dp > 60 && firing < 1) {
          const to = tmpC.copy(P).sub(j.pos).normalize(), al = j.fwd.dot(to);
          if (al > 0.965) {
            firing++;
            if (j.burst > 0 || j.fireT <= 0) {
              if (j.burst <= 0) { j.burst = 12; j.fireT = rnd(3.5, 5.5); if (this.warnT <= 0) { UIHooks.toast('Tirs ennemis !'); this.warnT = 5; } }
              j.burst--; j.shotT = (j.shotT || 0) - dt;
              if (j.shotT <= 0) { j.shotT = 0.055; const jv = tmpB.copy(j.fwd).multiplyScalar(j.speed), dir = tmpA; let tt = dp / 800; for (let k = 0; k < 2; k++) { dir.copy(P).sub(j.pos).multiplyScalar(1 / tt).add(V).sub(jv); tt = dp / Math.max(300, dir.length() + j.speed * 0.2); } dir.normalize(); dir.x += rnd(-0.01, 0.01); dir.y += rnd(-0.01, 0.01); dir.z += rnd(-0.01, 0.01); dir.normalize(); Bul.spawn(tmpC.copy(j.pos).addScaledVector(j.fwd, 8), dir, 720, jv, 'cop'); if (Sfx.gun) Sfx.gun(Math.max(0, dp - 80)); }
            }
          }
        }
        if (j.mode === 'leave' && dp > 3200) { this.scene.remove(j.mesh); this.jets.splice(i, 1); }
      }
    },
    /* touche d'un projectile : renvoie true si le projectile est consommé */
    bulletHit(s, p0, G) {
      const seg = tmpB.copy(s.p).sub(p0), L2 = seg.lengthSq() || 1e-6;
      const near = (c, r) => { const t = clamp(tmpC.copy(c).sub(p0).dot(seg) / L2, 0, 1); return tmpC.copy(p0).addScaledVector(seg, t).distanceTo(c) < r; };
      if (s.owner === 'player') {
        for (const j of this.jets) if (near(j.pos, 7)) { j.hp -= 12; Parts.emit(j.pos, 0, 3, 0, 1, 0.7, 0.3, 1, 0.5, 2, 1, 0.9); if (j.hp <= 0) this.killJet(j, G); return true; }
        for (const h of Police.helis) if (near(h.pos, 8)) { h.hp = (h.hp === undefined ? 90 : h.hp) - 12; Parts.emit(h.pos, 0, 3, 0, 1, 0.7, 0.3, 1, 0.5, 2, 1, 0.9); if (h.hp <= 0) this.killHeli(h, G); return true; }
      } else {
        const c = this.craft(); if (c && near(this.centre(c, tmpD), Math.max(4, c.T.span * 0.45))) { this.damage(c, c.type === 'fighter' ? 2 : 5, G); return true; }
      }
      return false;
    },
    damage(c, n, G) {
      c.hp = (c.hp === undefined ? 100 : c.hp) - n; this.hitFlash = 0.5; Cam.shake && Cam.shake(1.6);
      if (c.hp <= 0) { c.hp = 0; UIHooks.toast('Appareil abattu !'); Pilot.crash(c, G, 'Abattu par la police !'); }
    },
    killHeli(h, G) {
      Arsenal.explode(G, h.pos.x, h.pos.y, h.pos.z, 12, 0);
      for (let k = 0; k < 40; k++) Parts.emit(h.pos, rnd(-10, 10), rnd(-3, 10), rnd(-10, 10), 0.2, 0.2, 0.2, rnd(1.5, 3), rnd(2, 4), -2, 0.8, 0.9);
      if (h.spot) h.spot.intensity = 0; this.scene.remove(h.mesh); const i = Police.helis.indexOf(h); if (i >= 0) Police.helis.splice(i, 1);
      UIHooks.toast('Hélicoptère de police abattu'); Police.heliT = 20;
    },
    /* ---- voler un appareil → recherche ---- */
    onBoard(c) {
      this.helpT = 16; this.touchFire = false;
      if (c.hp === undefined) c.hp = c.type === 'fighter' ? FT.hp : 60;
      if (c.type === 'fighter') {
        this.hot = true; this.stolen = c; c.reported = true;
        UIHooks.toast('Avion de chasse volé : 5 étoiles !');
        Wanted.report('stealJet', true, { x: c.pos.x, z: c.pos.z });
        Wanted.raise(5);
      } else c.reported = false;
    },
    update(dt, G) {
      if (!this.ready) return;
      Bul.update(dt, G);
      this.warnT -= dt; this.hitFlash = Math.max(0, this.hitFlash - dt);
      if (Wanted.stars === 0 && this.hot) { this.hot = false; this.stolen = null; }
      const c = this.craft();
      if (c) {
        // décollage d'un appareil civil : vol d'aéronef
        if (c.type !== 'fighter' && !c.reported && !c.onGround && c.alt > 6) { c.reported = true; this.hot = true; this.stolen = c; UIHooks.toast('Appareil volé : la police te recherche'); Wanted.report('stealPlane', true, { x: c.pos.x, z: c.pos.z }); }
        // canon (chasseur) : Espace en vol, ou bouton tactile
        const K = Input.keys, wantFire = (!!K.Space || this.touchFire || Input.padFire) && c.type === 'fighter' && !c.onGround;
        this.fireT -= dt;
        if (wantFire && this.fireT <= 0 && this.ammo > 0) {
          this.fireT = 0.06; this.ammo--;
          const f = tmpA.set(0, 0, 1).applyQuaternion(c.q), r = tmpB.set(1, 0, 0).applyQuaternion(c.q), o = this.centre(c, tmpD);
          for (const s of [-1, 1]) { const dir = tmpC.copy(f); dir.x += rnd(-0.004, 0.004); dir.y += rnd(-0.004, 0.004); dir.normalize(); Bul.spawn(o.clone().addScaledVector(f, 5).addScaledVector(r, 0.7 * s), dir, 800, c.vel, 'player'); }
          if (Sfx.gun && (this.ammo % 3 === 0)) Sfx.gun(0);
        }
        if (c.onGround && c.speed < 3) { if (c.type === 'fighter' && this.ammo < 500) this.ammo = Math.min(500, this.ammo + dt * 120); const mx = c.type === 'fighter' ? FT.hp : 60; if (c.hp < mx) c.hp = Math.min(mx, c.hp + dt * 8); }   // réarmement et réparation au sol
        this.dom(c, G);
      } else this.domHide();
      this.radar();
    },
    /* ---- interface : tableau de bord, aide, radar ---- */
    dom(c, G) {
      if (!this.el) {
        const d = document.createElement('div'); d.id = 'air-hud';
        d.innerHTML = '<div class="ah-row"><div class="ah-big"><b id="ah-spd">0</b><i>km/h</i></div><div class="ah-big"><b id="ah-alt">0</b><i>m</i></div><div class="ah-big"><b id="ah-vz">0</b><i>m/s</i></div></div>' +
          '<div class="ah-bars"><label>GAZ<span><u id="ah-thr"></u></span></label><label>COQUE<span><u id="ah-hp" class="hp"></u></span></label><label id="ah-ammol">MUNITIONS<span><u id="ah-ammo" class="am"></u></span></label></div>' +
          '<div class="ah-line" id="ah-gear"></div><div class="ah-alert" id="ah-alert"></div>';
        document.body.appendChild(d); this.el = d;
        const h = document.createElement('div'); h.id = 'air-help'; document.body.appendChild(h); this.help = h;
        const r = document.createElement('canvas'); r.id = 'air-radar'; r.width = r.height = 240; document.body.appendChild(r); this.rc = r;
        const fb = document.createElement('button'); fb.id = 'air-fire'; fb.textContent = 'TIR'; document.body.appendChild(fb); this.fb = fb;
        const on = (v) => (e) => { e.preventDefault(); e.stopPropagation(); this.touchFire = v; };
        fb.addEventListener('touchstart', on(true), { passive: false }); fb.addEventListener('touchend', on(false), { passive: false }); fb.addEventListener('touchcancel', on(false), { passive: false });
        fb.addEventListener('mousedown', on(true)); fb.addEventListener('mouseup', on(false)); fb.addEventListener('mouseleave', on(false));
        addEventListener('keydown', (e) => { if (e.code === 'F1' && Air.craft()) { Air.helpT = Air.helpT > 0 ? 0 : 20; e.preventDefault(); } });
      }
      const q = (id) => document.getElementById(id), set = (id, t) => { const e = q(id); if (e && e.textContent !== t) e.textContent = t; };
      this.el.style.display = 'block'; this.rc.style.display = 'block';
      set('ah-spd', String(Math.round(c.speed * 3.6))); set('ah-alt', String(Math.max(0, Math.round(c.pos.y - Math.max(World.heightAt(c.pos.x, c.pos.z), WATER))))); set('ah-vz', (c.vs >= 0 ? '+' : '') + (c.vs || 0).toFixed(0));
      q('ah-thr').style.width = Math.round(c.thr * 100) + '%'; q('ah-hp').style.width = Math.max(0, Math.round((c.hp === undefined ? 100 : c.hp) / (c.type === 'fighter' ? FT.hp : 60) * 100)) + '%';
      const fighter = c.type === 'fighter'; q('ah-ammol').style.display = fighter ? '' : 'none'; q('ah-ammo').style.width = Math.round(this.ammo / 5) + '%';
      this.fb.style.display = fighter && IS_TOUCH ? 'block' : 'none';
      const gl = c.onGround ? 'AU SOL — ' + (c.speed < 3 ? 'à l\'arrêt' : 'roulage') : 'TRAIN ' + (c.gear > 0.5 ? 'SORTI' : 'RENTRÉ');
      set('ah-gear', gl + (c.stall ? '   ·   DÉCROCHAGE' : '') + (c.onGround && c.speed > c.T.vr * 0.8 ? '   ·   TIRE LE MANCHE (S)' : ''));
      const al = q('ah-alert'), jets = this.jets.filter(j => j.mode === 'chase').length;
      const txt = c.stall ? 'DÉCROCHAGE — rends les gaz et pique' : this.hitFlash > 0 ? 'TOUCHÉ !' : (!c.onGround && c.alt < 40 && c.vel.y < -6) ? 'TROP BAS — ARRONDIS' : jets ? 'CHASSEURS POLICE : ' + jets : '';
      set('ah-alert', txt); this.el.classList.toggle('hit', this.hitFlash > 0); al.classList.toggle('on', !!txt);
      this.help.style.display = this.helpT > 0 ? 'block' : 'none';
      if (this.helpT > 0) {
        this.helpT -= 1 / 60;
        const t = IS_TOUCH ? ['Gaz : pédale (maintenir)', 'Manette : tangage et roulis', 'Frein au sol : pédale de frein', fighter ? 'Bouton TIR : canon' : ''] : ['<b>Maj</b> gaz + · <b>Ctrl</b> gaz −', '<b>Z</b>/<b>S</b> tangage (S = cabrer, Z = piquer)', '<b>Q</b>/<b>D</b> roulis', '<b>Espace</b> ' + (fighter ? 'canon (en vol) · freins (au sol)' : 'freins (au sol)'), '<b>C</b> caméra · <b>E</b> descendre (à l\'arrêt) · <b>F1</b> cette aide'];
        const k = '<h4>' + (fighter ? 'AVION DE CHASSE' : 'PILOTAGE') + '</h4><ol><li>Pleins gaz, reste dans l\'axe de la piste</li><li>À ' + Math.round(c.T.vr * 3.6 * 0.95) + ' km/h : tire doucement (S)</li><li>Une fois en l\'air, le train rentre tout seul</li><li>Atterrissage : gaz à 20 %, train sorti, descente douce (moins de 7 m/s)</li></ol><p>' + t.filter(Boolean).join('<br>') + '</p>';
        if (this.help._k !== k) { this.help.innerHTML = k; this.help._k = k; }
      }
    },
    domHide() { if (this.el && this.el.style.display !== 'none') { this.el.style.display = 'none'; this.help.style.display = 'none'; this.rc.style.display = 'none'; this.fb.style.display = 'none'; this.touchFire = false; } },
    radar() {
      const c = this.craft(); if (!c || !this.rc) return;
      const g = this.rc.getContext('2d'), S = 240, R = 3000, cx = S / 2, cy = S / 2, yaw = Math.atan2(tmpA.set(0, 0, 1).applyQuaternion(c.q).x, tmpA.z);
      g.clearRect(0, 0, S, S); g.fillStyle = 'rgba(8,16,24,.62)'; g.beginPath(); g.arc(cx, cy, 116, 0, 7); g.fill();
      g.strokeStyle = 'rgba(120,200,255,.35)'; g.lineWidth = 2; for (const r of [38, 77, 116]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(cx, cy - 116); g.lineTo(cx, cy + 116); g.moveTo(cx - 116, cy); g.lineTo(cx + 116, cy); g.stroke();
      const dot = (p, col, sz) => { const dx = p.x - c.pos.x, dz = p.z - c.pos.z, a = Math.atan2(dx, dz) - yaw, d = Math.min(Math.hypot(dx, dz) / R, 1) * 112; g.fillStyle = col; g.beginPath(); g.arc(cx + Math.sin(a) * d, cy - Math.cos(a) * d, sz, 0, 7); g.fill(); };
      for (const j of this.jets) dot(j.pos, '#ff4a3a', 7); for (const h of Police.helis) dot(h.pos, '#5aa0ff', 6);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx, cy - 11); g.lineTo(cx + 8, cy + 9); g.lineTo(cx - 8, cy + 9); g.closePath(); g.fill();
    },
  };

  /* ---------------------------------------------------------------- 4. hélicoptère de police v2 */
  Police.heliUpdate = function (dt, ctx) {
    const air = Air.hot && Air.flying(), s = Wanted.stars;
    const want = s >= 5 ? 2 : s >= 4 ? 1 : (air && s >= 3 ? 1 : 0);
    const active = this.helis.filter(h => h.mode !== 'leave').length;
    this.heliT -= dt;
    if (active < want && this.heliT <= 0 && this.helis.length < 2) {
      const a = Math.atan2(ctx.pvel.x, ctx.pvel.z) + Math.PI + (Math.random() - 0.5) * 1.5;
      const x = ctx.ppos.x + Math.sin(a) * 650, z = ctx.ppos.z + Math.cos(a) * 650;
      const h = { mesh: makeHelicopter(), pos: new V3(x, Math.max(World.heightAt(x, z), WATER) + 140, z), vel: new V3(), yaw: a + Math.PI, pitch: 0, roll: 0, hp: 90,
        mode: 'chase', orbit: Math.random() * 6.28, rotA: 0, tailA: 0, sees: false, losT: 0, lostFor: 0, stuckT: 0, side: this.helis.length ? -1 : 1, aim: new V3(x, 0, z), spot: this.heliSpots.find(sp => !this.helis.some(o => o.spot === sp)) };
      this.scene.add(h.mesh); this.helis.push(h); this.heliT = 12;
      UIHooks.toast('Un hélicoptère de police arrive');
    }
    const P = ctx.ppos, V = ctx.pvel, psp = Math.hypot(V.x, V.z), ls = Wanted.lastSeen;
    for (let i = this.helis.length - 1; i >= 0; i--) {
      const h = this.helis[i];
      if (h.mode !== 'leave' && (want === 0 || (active > want && i >= want) || (air && Math.hypot(P.x - h.pos.x, P.z - h.pos.z) > 2200))) { h.mode = 'leave'; h.leaveA = Math.random() * 6.28; }
      // où est la cible ? vue : sa position ; perdue : dernier point connu, avec ronde de recherche
      const known = h.sees || Wanted.seenNow, hd0 = Math.hypot(P.x - h.pos.x, P.z - h.pos.z);
      h.lostFor = known ? 0 : h.lostFor + dt;
      let tx, tz, ty;
      if (h.mode === 'chase') {
        let cx, cz, cvx = 0, cvz = 0;
        if (known || !ls) { cx = P.x; cz = P.z; cvx = V.x; cvz = V.z; } else { cx = ls.x; cz = ls.z; cvx = ls.vx || 0; cvz = ls.vz || 0; }
        const px = cx + cvx * 1.4, pz = cz + cvz * 1.4, sp = Math.hypot(cvx, cvz);
        if (known && sp > 14) { const n = sp; tx = px - cvx / n * 38 + cvz / n * 26 * h.side; tz = pz - cvz / n * 38 - cvx / n * 26 * h.side; }
        else { h.orbit += dt * (known ? 0.16 : 0.26) * h.side; const R = known ? 44 : 70 + Math.min(60, h.lostFor * 3); tx = px + Math.cos(h.orbit) * R; tz = pz + Math.sin(h.orbit) * R; }
        // altitude : au-dessus des immeubles devant, sur 3 échéances ; à hauteur du joueur s'il vole
        let need = this.maxBldgNear(tx, tz, 28);
        for (const t of [1.2, 2.6, 4.2]) { const ax = h.pos.x + h.vel.x * t, az = h.pos.z + h.vel.z * t; need = Math.max(need, this.maxBldgNear(ax, az, 32)); }
        need = Math.max(need, this.maxBldgNear(h.pos.x, h.pos.z, 26));
        ty = Math.max(World.heightAt(tx, tz), WATER) + Math.max(48, need + 24);
        if (air && known) ty = Math.max(ty, P.y + 25);
        if (h.stuckT > 3.5) ty += 50 + (h.stuckT - 3.5) * 10;   // coincé (vitesse nulle) : on monte franchement
      } else { tx = h.pos.x + Math.sin(h.leaveA) * 400; tz = h.pos.z + Math.cos(h.leaveA) * 400; ty = h.pos.y + 40; }
      const dx = tx - h.pos.x, dz = tz - h.pos.z, dy = ty - h.pos.y;
      const vmax = dy > 12 ? lerp(52, 8, clamp((dy - 12) / 34, 0, 1)) : 52;   // on prend d'abord de l'altitude avant d'avancer vers une tour
      let dvx = dx * 0.55, dvz = dz * 0.55; const dl = Math.hypot(dvx, dvz); if (dl > vmax) { dvx *= vmax / dl; dvz *= vmax / dl; }
      const dvy = clamp(dy * 0.6, -6, 15);
      let ax = dvx - h.vel.x, az = dvz - h.vel.z; const al = Math.hypot(ax, az), amax = 7.5 * dt; if (al > amax) { ax *= amax / al; az *= amax / al; }
      h.vel.x += ax; h.vel.z += az; h.vel.y += clamp(dvy - h.vel.y, -4 * dt, 7.5 * dt);
      // jamais dans un immeuble : si un obstacle est trop haut devant, on annule l'avance horizontale et on monte
      const nx = h.pos.x + h.vel.x * dt * 3, nz = h.pos.z + h.vel.z * dt * 3;
      if (h.mode === 'chase' && this.maxBldgNear(nx, nz, 18) + 8 > h.pos.y) { h.vel.x *= 0.9; h.vel.z *= 0.9; h.vel.y = Math.max(h.vel.y, 8); }
      h.pos.addScaledVector(h.vel, dt);
      const hsp = Math.hypot(h.vel.x, h.vel.z);
      h.stuckT = h.mode === 'chase' && hsp < 2 && hd0 > 70 ? h.stuckT + dt : Math.max(0, h.stuckT - dt);
      const gnd = Math.max(World.heightAt(h.pos.x, h.pos.z), WATER) + 20; if (h.pos.y < gnd) { h.pos.y = gnd; h.vel.y = Math.max(0, h.vel.y); }
      // attitude
      const wantYaw = hsp > 9 ? Math.atan2(h.vel.x, h.vel.z) : Math.atan2(P.x - h.pos.x, P.z - h.pos.z);
      h.yaw += clamp(wrapAngle(wantYaw - h.yaw), -0.9 * dt, 0.9 * dt);
      const f = fwdOf(h.yaw), fx = f.x, fz = f.z, rx = Math.cos(h.yaw), rz = -Math.sin(h.yaw);
      const aF = (ax * fx + az * fz) / dt, aL = (ax * rx + az * rz) / dt, vF = h.vel.x * fx + h.vel.z * fz;
      h.pitch = lerp(h.pitch, clamp(aF * 0.035 + vF * 0.005, -0.3, 0.32), damp(2.5, dt));
      h.roll = lerp(h.roll, clamp(-aL * 0.05, -0.4, 0.4), damp(2.5, dt));
      const g = h.mesh, u = g.userData;
      g.position.copy(h.pos); g.rotation.set(h.pitch, h.yaw, h.roll, 'YXZ');
      h.rotA += dt * 40; h.tailA += dt * 140; u.rotor.rotation.y = h.rotA; u.tail.rotation.x = h.tailA;
      g.updateMatrixWorld(true);
      // détection : en vol, le ciel est dégagé ; au sol, ni caché ni sous couvert, et pas d'immeuble sur la ligne de mire
      const hd = Math.hypot(P.x - h.pos.x, P.z - h.pos.z);
      h.losT -= dt;
      if (h.losT <= 0) { h.losT = 0.3; h.sees = h.mode === 'chase' && (air ? hd < 900 : hd < 280 && !ctx.hidden && !ctx.cover && !Collide.blocked(h.pos.x, h.pos.z, P.x, P.z, (h.pos.y - P.y) * 0.65 + P.y)); }
      if (h.sees) Wanted.seenNow = true;
      // projecteur : suit la cible avec un léger retard ; balaye la zone quand la cible est perdue
      const sp = h.spot, lp = tmpA; u.spot.getWorldPosition(lp);
      let ax2, az2, ay2; if (known || !ls) { ax2 = P.x; az2 = P.z; ay2 = P.y; } else { const sw = h.orbit * 2.3; ax2 = ls.x + Math.cos(sw) * 40; az2 = ls.z + Math.sin(sw) * 40; ay2 = Math.max(World.heightAt(ax2, az2), WATER); }
      if (!h._aimInit) { h.aim.set(ax2, ay2, az2); h._aimInit = true; }
      h.aim.x = lerp(h.aim.x, ax2, damp(known ? 6 : 2.2, dt)); h.aim.y = lerp(h.aim.y, ay2, damp(6, dt)); h.aim.z = lerp(h.aim.z, az2, damp(known ? 6 : 2.2, dt));
      const lit = h.mode === 'chase' && (air || (hd < 320 && !ctx.hidden && !ctx.cover) || (!known && hd < 360));
      if (sp) { sp.position.copy(lp); sp.target.position.copy(h.aim); sp.target.updateMatrixWorld(); sp.intensity = lit ? 2 + Env.night * 9 : 0; }
      const L = lp.distanceTo(h.aim);
      u.cone.position.copy(lp); u.cone.lookAt(h.aim.x, h.aim.y, h.aim.z); u.cone.scale.set(L * 0.12, L * 0.12, L);
      u.cone.material.opacity = lit ? 0.05 + Env.night * 0.1 + Game.weather.rain * 0.05 : 0;
      u.cone.visible = lit;
      if (h.mode === 'leave' && (hd > 750 || h.pos.distanceTo(P) > 800)) { if (sp) sp.intensity = 0; this.scene.remove(g); this.helis.splice(i, 1); }
    }
    if (PMat.strobe) PMat.strobe.emissiveIntensity = mod(Env.time, 1.2) < 0.06 ? 6 : 0;
    if (PMat.navRed) PMat.navRed.emissiveIntensity = mod(Env.time, 1.0) < 0.5 ? 2.5 : 0.6;
    Air.jetUpdate(dt, ctx, Game);   // chasseurs de la police
  };

  /* ---------------------------------------------------------------- 5. branchements */
  const _init = Pilot.init;
  Pilot.init = function (scene) {
    const was = this.ready; _init.call(this, scene);
    if (!was) { Air.init(scene); const M = AIRP.mro; Air.addFighter(M.x0 + 190, M.z0 + 55, Math.PI * 0.5, 'Avion de chasse Fulmine F-9'); }
  };
  const _enter = Pilot.enter;
  Pilot.enter = function (G, c) { _enter.call(this, G, c); if (c.kind === 'plane') Air.onBoard(c); };
  const _upd = Pilot.update;
  Pilot.update = function (dt, G) { _upd.call(this, dt, G); Air.update(dt, G); };
  const _reset = Pilot.reset;
  Pilot.reset = function (c) { _reset.call(this, c); if (c.hp !== undefined) c.hp = c.type === 'fighter' ? FT.hp : 60; if (c.type === 'fighter') Air.ammo = 500; };
  const _label = Pilot.label;
  Pilot.label = function (c) { return c.type === 'fighter' ? 'Voler : ' + c.name : _label.call(this, c); };
  // à pied (ou après avoir quitté l'appareil) les chasseurs de la police s'éloignent
  const _exit = Pilot.exit;
  Pilot.exit = function (G) { _exit.call(this, G); if (!this.cur) { Air.helpT = 0; for (const j of Air.jets) j.mode = 'leave'; } };
  const _hud = Pilot.hud;
  Pilot.hud = function (G, el) { if (this.cur && this.cur.kind === 'plane' && Air.el) { if (el && el.style.display !== 'none') el.style.display = 'none'; return; } if (el && el.style.display === 'none') el.style.display = ''; _hud.call(this, G, el); };
})();
