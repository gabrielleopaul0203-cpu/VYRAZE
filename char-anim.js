/* Vyraze : personnage joueur animé (Kenney Mini Characters, CC0) — chargé APRÈS game.js, GLTFLoader.js et weapons-plus.js.
   - Modèles : models/perso-homme.glb et models/perso-femme.glb (32 animations intégrées, squelette de 7 os).
   - Principe : le joueur à pied est dessiné avec ce modèle. Le personnage « classique » (foule procédurale) reste le secours :
       · si un GLB manque, ne se charge pas ou si GLTFLoader est absent ; · pendant la chute au sol (ragdoll) ; · si on choisit « Classique » dans Menu > Commandes.
   - Animation : mélange de poses calculé à chaque image (idle / marche / course-sprint / saut / chute / réception), la cadence des pas
     est réglée sur la vitesse réelle au sol (la longueur de foulée est déduite de l'amplitude des jambes de chaque clip) : les pieds ne glissent pas.
   - Par-dessus : couche « bras » (arme en main, visée, tir, mains en l'air, coup / lancer) qui se mélange sans toucher aux jambes.
   - Armes : le même modèle que celui de weapons-plus.js est tenu à la main (ou rangé dans l'étui à la hanche pour un pistolet).
   Voitures : le jeu retire le personnage de la scène en voiture, rien à changer ici. En ligne : les autres joueurs gardent leur apparence d'origine. */
const CharAnim = (() => {
  const URLS = { male: 'models/perso-homme.glb', female: 'models/perso-femme.glb' };
  const KEY = 'vz_char3d';
  const S = { gl: {}, inst: {}, cur: null, hidden: new Set(), failed: false, loading: false, tried: {}, why: '' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const ST = { fSwing: 0.97 };

  const pref = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } };
  const setPref = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { } };
  let enabled = pref();

  /* ---------- chargement ---------- */
  function loadAll() {
    if (S.loading || typeof THREE === 'undefined' || !THREE.GLTFLoader) { if (typeof THREE !== 'undefined' && !THREE.GLTFLoader) S.why = 'GLTFLoader absent'; return; }
    S.loading = true;
    const ld = new THREE.GLTFLoader();
    for (const k of Object.keys(URLS)) {
      ld.load(URLS[k], (g) => { try { S.gl[k] = g; } catch (e) { S.tried[k] = String(e); } }, undefined, (e) => { S.tried[k] = 'échec du chargement'; console.warn('[CharAnim] ' + URLS[k] + ' : ' + ((e && e.message) || e)); });
    }
  }

  /* ---------- fabrication d'une instance (un squelette, un mixer, des actions) ---------- */
  const ARM_TORSO = /^(arm-left|arm-right|torso|head)\./, ARMS = /^(arm-left|arm-right)\./;
  function sub(clip, re, name) { return new THREE.AnimationClip(name, clip.duration, clip.tracks.filter(t => re.test(t.name)).map(t => t.clone())); }

  function build(gltf, key) {
    const model = gltf.scene, pivot = new THREE.Group(); pivot.add(model); pivot.name = 'charanim-' + key;
    model.rotation.set(0, 0, 0); model.position.set(0, 0, 0); model.scale.set(1, 1, 1); model.updateMatrixWorld(true);
    const skinned = []; model.traverse(n => {
      if (n.isSkinnedMesh) { skinned.push(n); n.frustumCulled = false; n.castShadow = true; n.receiveShadow = false; }
      if (n.material) { const m = n.material; if ('metalness' in m) { m.metalness = 0; m.roughness = 0.85; } m.side = THREE.FrontSide; m.needsUpdate = true; }
    });
    const bone = (n) => model.getObjectByName(n);
    const B = { root: bone('root'), legL: bone('leg-left'), legR: bone('leg-right'), torso: bone('torso'), armL: bone('arm-left'), armR: bone('arm-right'), head: bone('head') };
    if (!B.armR || !B.legL || !B.torso) throw new Error('squelette inattendu');
    // taille du corps (pose de référence) : on ignore les bras écartés, on prend la hauteur
    const bb = new THREE.Box3(); skinned.forEach(m => { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox); });
    const H = Math.max(0.3, bb.max.y - Math.min(0, bb.min.y));
    const hipY = B.legL.getWorldPosition(new THREE.Vector3()).y;   // longueur de jambe ≈ hauteur de la hanche (unités du modèle)
    const mixer = new THREE.AnimationMixer(model);
    const byName = {}; gltf.animations.forEach(c => byName[c.name] = c);
    const need = ['idle', 'walk', 'sprint', 'jump', 'fall', 'crouch', 'holding-right', 'holding-both', 'holding-right-shoot', 'holding-both-shoot', 'attack-melee-right'];
    for (const n of need) if (!byName[n]) throw new Error('animation manquante : ' + n);
    const A = {}, mk = (name, clip) => { const a = mixer.clipAction(clip); a.setLoop(THREE.LoopRepeat, Infinity); a.timeScale = 0; a.enabled = true; a.setEffectiveWeight(0); a.play(); A[name] = a; return a; };
    for (const n of ['idle', 'walk', 'sprint', 'jump', 'fall', 'crouch']) mk(n, byName[n]);
    mk('holdR', byName['holding-right']); mk('holdB', byName['holding-both']);
    mk('shootR', sub(byName['holding-right-shoot'], /./, 'shootR')); mk('shootB', sub(byName['holding-both-shoot'], /./, 'shootB'));
    mk('swing', sub(byName['attack-melee-right'], ARM_TORSO, 'swingArms'));
    mk('up', sub(byName['fall'], ARMS, 'handsUp'));
    // longueur de foulée par cycle (unités du modèle) : 4 · longueur de jambe · sin(amplitude maximale de la jambe)
    const amp = (clip) => { const t = clip.tracks.find(x => x.name === 'leg-left.quaternion'); let m = 0; if (t) { const q = new THREE.Quaternion(), e = new THREE.Euler(); for (let i = 0; i < t.values.length; i += 4) { q.set(t.values[i], t.values[i + 1], t.values[i + 2], t.values[i + 3]); e.setFromQuaternion(q); m = Math.max(m, Math.abs(e.x)); } } return clamp(m, 0.3, 1.45); };
    const cyc = { walk: 4 * hipY * Math.sin(amp(byName.walk)), sprint: 4 * hipY * Math.sin(amp(byName.sprint)) };
    // bout de la main droite (os arm-right) : sommet le plus éloigné de l'os, dans le repère de l'os
    const sk = skinned.find(m => m.skeleton.bones.indexOf(B.armR) >= 0); const bi = sk.skeleton.bones.indexOf(B.armR);
    const g = sk.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, inv = sk.skeleton.boneInverses[bi];
    const tip = new THREE.Vector3(), v = new THREE.Vector3(); let best = -1;
    for (let i = 0; i < pos.count; i++) {
      let w = 0; for (let j = 0; j < 4; j++) if (si.array[i * 4 + j] === bi) w += sw.array[i * 4 + j];
      if (w < 0.6) continue; v.fromBufferAttribute(pos, i).applyMatrix4(sk.bindMatrix).applyMatrix4(inv);
      const d = v.length(); if (d > best) { best = d; tip.copy(v); }
    }
    const inst = { key, pivot, model, mixer, A, B, H, hipY, cyc, tip, skinned, w: {}, u: 0, airT: 0, jumped: false, scale: 1, shootT: 9, lastFire: 0, lastAnimN: 0, gun: null, gunKey: '', hold: {}, holster: null };
    for (const n of Object.keys(A)) inst.w[n] = 0;
    inst.w.idle = 1;
    calibrateGun(inst);
    return inst;
  }

  /* orientation de l'arme à la main : dans la pose « arme en main », le canon doit aller vers l'avant du personnage */
  function calibrateGun(inst) {
    const { A, B, model, mixer } = inst;
    const q = new THREE.Quaternion(), qi = new THREE.Quaternion();
    for (const [k, name] of [['R', 'holdR'], ['B', 'holdB']]) {
      for (const n of Object.keys(A)) A[n].setEffectiveWeight(0);
      A[name].setEffectiveWeight(1); A[name].time = 0.05; mixer.update(0); model.updateMatrixWorld(true);
      B.armR.getWorldQuaternion(q); qi.copy(q).invert();
      const tipW = inst.tip.clone().applyMatrix4(B.armR.matrixWorld);
      inst.hold[k] = { q: qi.clone(), tip: tipW };
    }
    for (const n of Object.keys(A)) A[n].setEffectiveWeight(0);
    A.idle.setEffectiveWeight(1); mixer.update(0);
  }

  /* ---------- l'arme (modèle partagé avec weapons-plus.js) ---------- */
  const gunMat = () => S.gunMat || (S.gunMat = new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.42, metalness: 0.75 }));
  function wantGeo(app) {
    const cr = Foot.crowd; if (!cr || !cr.accM) return null;
    const m = app.gunLong ? cr.accM.long : cr.accM.gun; return m && m.geometry ? m.geometry : null;
  }
  function placeGuns(inst, app, P, shown) {
    const geo = wantGeo(app); if (!geo) { if (inst.gun) inst.gun.visible = false; if (inst.holster) inst.holster.visible = false; return; }
    const uid = geo.uuid + '|' + (app.gunLong || 0);
    if (!inst.gun) { inst.gun = new THREE.Mesh(geo, gunMat()); inst.gun.castShadow = true; inst.gun.frustumCulled = false; inst.holster = new THREE.Mesh(geo, gunMat()); inst.holster.castShadow = true; inst.holster.frustumCulled = false; inst.B.armR.add(inst.gun); inst.B.torso.add(inst.holster); inst.gunKey = ''; }
    if (inst.gunKey !== uid) {
      inst.gunKey = uid; inst.gun.geometry = geo; inst.holster.geometry = geo;
      const s = inst.scale, L = app.gunLong || 1, k = (app.gunLong ? 1.35 : 1.8) / s;   // le corps est très trapu : l'arme est agrandie pour rester lisible
      inst.gun.scale.set(k, k, k * L);
      inst.holster.scale.set(1.3 / s, 1.3 / s, 1.3 / s * L);
    }
    const both = !!app.gunLong, H = inst.hold[both ? 'B' : 'R'], s = inst.scale;
    inst.gun.visible = shown;
    if (shown) {
      // dans le repère de l'os : au bout de la main, orienté pour que le canon aille vers l'avant du personnage
      inst.gun.quaternion.copy(H.q);
      inst.gun.position.copy(inst.tip);
      if (both) inst.gun.position.add(new THREE.Vector3(0, 0, 0.012 / s).applyQuaternion(inst.gun.quaternion));
    }
    const hol = !shown && !!(app.holster && app.armed && !app.gunLong && !P.cop);
    inst.holster.visible = hol;
    if (hol) { inst.holster.position.set(-0.115, -0.045, 0.01); inst.holster.rotation.set(Math.PI / 2, 0, 0); }
  }

  /* ---------- état de jeu → poids des poses ---------- */
  const tg = { idle: 0, walk: 0, sprint: 0, jump: 0, fall: 0, crouch: 0 };
  function step(inst, F, dt) {
    const app = F.app, P = F.P || {};
    const s = (app.height || 1.8) / inst.H; if (Math.abs(s - inst.scale) > 1e-4) { inst.scale = s; inst.model.scale.setScalar(s); inst.gunKey = ''; }
    const spd = Math.max(0, F.speed || 0), air = !!F.air, jv = F.jv || 0;
    const sp = smooth(2.4, 3.6, spd), mv = smooth(0.05, 0.9, spd);
    // air / sol
    if (air) { if (inst.airT === 0) inst.jumped = jv > 0.8; inst.airT += dt; } else { inst.airT = 0; }
    const cW = air ? 0 : clamp((F.landK || 0) * 0.85, 0, 0.85);
    const j = air && inst.jumped && inst.airT < 0.5 && jv > -0.6;
    tg.jump = j ? 1 : 0; tg.fall = air && !j ? 1 : 0;
    const g = air ? 0 : 1 - cW;
    tg.idle = g * (1 - mv); tg.walk = g * mv * (1 - sp); tg.sprint = g * mv * sp; tg.crouch = cW;
    // lissage (les fondus restent doux, la somme vaut toujours 1)
    const k = dt > 0 ? 1 - Math.exp(-dt * (air ? 22 : 13)) : 1; let sum = 0;
    for (const n in tg) { inst.w[n] += (tg[n] - inst.w[n]) * k; sum += inst.w[n]; }
    for (const n in tg) inst.w[n] = sum > 1e-4 ? inst.w[n] / sum : (n === 'idle' ? 1 : 0);
    // horloges
    const A = inst.A;
    A.idle.time = (A.idle.time + dt) % A.idle.getClip().duration;
    const cyc = (inst.cyc.walk + (inst.cyc.sprint - inst.cyc.walk) * sp) * inst.scale;   // mètres par cycle de pas
    const vel = F.vel || { x: 0, z: 0 }, fx = Math.sin(F.yaw || 0), fz = Math.cos(F.yaw || 0);
    const back = (vel.x * fx + vel.z * fz) < -0.25 * Math.max(spd, 0.01) ? -1 : 1;     // à reculons : la foulée tourne à l'envers
    inst.u = (inst.u + (dt > 0 && cyc > 0 ? back * spd / cyc * dt : 0)) % 1; if (inst.u < 0) inst.u += 1;
    A.walk.time = inst.u * A.walk.getClip().duration; A.sprint.time = inst.u * A.sprint.getClip().duration;
    A.jump.time = Math.min(inst.airT, A.jump.getClip().duration - 0.001);
    A.fall.time = (inst.airT * 1.1) % A.fall.getClip().duration;
    A.crouch.time = 0.08;
    // couche « bras »
    const W = typeof Weapons !== 'undefined' ? Weapons : null, wp = W && W.cur && typeof WEAPONS !== 'undefined' ? WEAPONS[W.cur] : null;
    const melee = !!(wp && (wp.melee || wp.thrown));
    const gunShown = !!(app.armed && !app.melee && !melee && ((F.aim || 0) > 0.3 || app.gunOut));
    const both = !!app.gunLong;
    let up = clamp(F.hands || 0, 0, 1), sw = clamp(P.swing || 0, 0, 1) > 0 ? Math.sin(Math.PI * clamp(P.swing, 0, 1)) : 0;
    const fire = W ? (W.fireT || 0) : 0; if (fire > inst.lastFire + 0.15 && gunShown) inst.shootT = 0; inst.lastFire = fire;
    inst.shootT += dt;
    const shDur = 0.2, sh = inst.shootT < shDur ? Math.sin(Math.PI * inst.shootT / shDur) * 0.85 : 0;
    let hold = gunShown ? clamp(1 - (F.draw || 0) * 1.3, 0, 1) : 0;
    let room = ST.fSwing; const take = (v) => { const r = Math.min(v, room); room -= r; return r; };
    const fUp = take(up), fSw = take(sw * 0.9), fSh = take(sh * hold), fHold = take(hold);
    const lw = (f) => f / Math.max(0.03, 1 - (fUp + fSw + fSh + fHold));
    A.up.time = 0.1; A.up.setEffectiveWeight(lw(fUp));
    A.swing.time = clamp(P.swing || 0, 0, 0.999) * A.swing.getClip().duration; A.swing.setEffectiveWeight(lw(fSw));
    A.shootR.time = Math.min(inst.shootT, 0.199); A.shootB.time = Math.min(inst.shootT, 0.199);
    A.shootR.setEffectiveWeight(both ? 0 : lw(fSh)); A.shootB.setEffectiveWeight(both ? lw(fSh) : 0);
    A.holdR.time = 0.05; A.holdB.time = 0.05;
    A.holdR.setEffectiveWeight(both ? 0 : lw(fHold)); A.holdB.setEffectiveWeight(both ? lw(fHold) : 0);
    for (const n of ['idle', 'walk', 'sprint', 'jump', 'fall', 'crouch']) A[n].setEffectiveWeight(inst.w[n]);
    inst.mixer.update(0);
    // inclinaison du corps (accélération, virages) — petite, déjà calculée par le jeu
    inst.pivot.rotation.x = clamp(P.lean || 0, -0.2, 0.2) * 0.8; inst.pivot.rotation.z = clamp(P.bank || 0, -0.2, 0.2) * 0.7;
    inst.model.updateMatrixWorld(true);
    placeGuns(inst, app, P, gunShown);
  }

  /* ---------- branchement sur Foot ---------- */
  function showClassic(on) {
    const cr = Foot.crowd && Foot.crowd.group; if (!cr) return;
    if (on) { if (S.hidden.size) { for (const c of S.hidden) c.visible = true; S.hidden.clear(); } }
    else for (const c of cr.children) if (!c.userData.charAnim) { if (c.visible) c.visible = false; S.hidden.add(c); }   // le jeu les remet visibles à chaque image : on les recache après son dessin
  }
  function detach() { if (S.cur && S.cur.pivot.parent) S.cur.pivot.parent.remove(S.cur.pivot); S.cur = null; }
  function active(F) {
    if (!enabled || S.failed || F.rag) return false;
    if (typeof CharCreate !== 'undefined' && CharCreate.open && !S.creator) { /* l'éditeur montre aussi ce personnage : genre et taille suivent */ }
    return true;
  }
  function update(F, dt) {
    if (typeof Foot === 'undefined' || !Foot.crowd || !Foot.model) return;
    if (!active(F)) { if (S.cur) { S.cur.pivot.visible = false; } showClassic(true); return; }
    if (!S.loading) loadAll();
    const key = F.app && F.app.female ? 'female' : 'male';
    if (!S.gl[key]) { showClassic(true); return; }   // pas encore chargé : on garde le personnage classique
    let inst = S.inst[key];
    if (!inst) { try { inst = S.inst[key] = build(S.gl[key], key); inst.pivot.userData.charAnim = true; inst.pivot.traverse(n => n.userData.charAnim = true); } catch (e) { fail(e); return; } }
    if (S.cur !== inst) { detach(); S.cur = inst; }
    if (inst.pivot.parent !== Foot.crowd.group) Foot.crowd.group.add(inst.pivot);
    inst.pivot.visible = true;
    step(inst, F, dt);
    showClassic(false);
  }
  function fail(e) { S.failed = true; S.why = String((e && e.message) || e); console.warn('[CharAnim] secours : personnage classique — ' + S.why); try { showClassic(true); detach(); } catch (x) { } }

  /* ---------- menu : « Personnage » ---------- */
  function setEnabled(on) { enabled = !!on; setPref(enabled); if (!enabled) { if (S.cur) S.cur.pivot.visible = false; try { showClassic(true); } catch (e) { } } }
  function hookMenu() {
    if (typeof Settings === 'undefined' || Settings.__charAnim) return; Settings.__charAnim = true;
    const b0 = Settings.build;
    Settings.build = function () {
      b0.apply(this, arguments);
      const el = document.getElementById('set-ctrl'); if (!el || el.querySelector('[data-char3d]')) return;
      const on = enabled;
      el.insertAdjacentHTML('afterbegin', `<div class="st-row" data-char3d><span>Personnage<small>« Animé » : le nouveau personnage (marche, course, saut, armes). « Classique » : l'ancien modèle réaliste.</small></span><div class="st-seg"><button type="button" data-v="1" class="${on ? 'sel' : ''}">Animé</button><button type="button" data-v="0" class="${on ? '' : 'sel'}">Classique</button></div></div>`);
      el.querySelectorAll('[data-char3d] .st-seg button').forEach(b => b.onclick = () => { setEnabled(b.dataset.v === '1'); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b)); });
    };
    try { Settings.build(); } catch (e) { }
  }
  function init() {
    if (typeof Foot === 'undefined' || !Foot.pose || Foot.__charAnim) return;
    Foot.__charAnim = true;
    const op = Foot.pose;
    Foot.pose = function (dt) { op.apply(this, arguments); try { update(this, dt || 0); } catch (e) { fail(e); } };
    if (enabled) loadAll();
    hookMenu();
  }
  if (typeof document !== 'undefined' && typeof Foot !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init(); }
  return { S, build, step, loadAll, setEnabled, init, get enabled() { return enabled; }, ST };
})();
