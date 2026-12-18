/* =====================================================================
   weapons-plus.js — armes : modèles détaillés par arme, rechargement manuel (R) animé et sonore,
   affichage des munitions clair (arme, chargeur, réserve, barre de rechargement, alerte munitions faibles).
   game.js n'est pas modifié ; tout passe par des enveloppes autour de Weapons / ViewGun / Sfx.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof Weapons === 'undefined' || typeof WEAPONS === 'undefined' || typeof mergeGeos !== 'function') return;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------------------------------------------------------------- 1. modèles d'armes
     repère : origine à la poignée, +z vers le canon, +y vers le haut. Les armes d'épaule sont étirées en z par
     app.gunLong : on compense en fabriquant la géométrie à la vraie longueur puis en la divisant par cette valeur. */
  const T = (geos, L) => { const g = mergeGeos(geos); if (L) g.scale(1, 1, 1 / L); return g; };
  const MODELS = {
    pistol: () => T([
      bx(0.03, 0.034, 0.2, 0, 0.034, 0.05), bx(0.022, 0.012, 0.19, 0, 0.056, 0.05),                // culasse + rail
      bx(0.026, 0.026, 0.17, 0, 0.006, 0.04), bx(0.028, 0.1, 0.036, 0, -0.05, -0.014, 0.14),    // carcasse + crosse
      bx(0.03, 0.012, 0.045, 0, -0.103, -0.026), bx(0.006, 0.03, 0.05, 0, -0.016, 0.034),       // plaque de chargeur + pontet
      cyl(0.0085, 0.0085, 0.03, 8, 0, 0.034, 0.16, Math.PI / 2), bx(0.006, 0.01, 0.01, 0, 0.066, 0.138), bx(0.012, 0.01, 0.01, 0, 0.066, -0.04),
    ]),
    revolver: () => T([
      cyl(0.011, 0.011, 0.2, 10, 0, 0.034, 0.17, Math.PI / 2), bx(0.022, 0.022, 0.19, 0, 0.015, 0.15),   // canon + masselotte
      cyl(0.027, 0.027, 0.055, 14, 0, 0.034, 0.045, Math.PI / 2), bx(0.026, 0.06, 0.09, 0, 0.02, -0.005),  // barillet + carcasse
      bx(0.03, 0.105, 0.04, 0, -0.055, -0.045, 0.3), bx(0.008, 0.018, 0.014, 0, 0.075, -0.045, 0.5),     // crosse + chien
      bx(0.006, 0.03, 0.055, 0, -0.012, 0.03), bx(0.006, 0.014, 0.01, 0, 0.056, 0.27),
    ]),
    smg: () => T([
      bx(0.042, 0.058, 0.3, 0, 0.026, 0.07), cyl(0.0105, 0.0105, 0.16, 8, 0, 0.034, 0.3, Math.PI / 2),      // boîtier + canon
      cyl(0.016, 0.016, 0.07, 10, 0, 0.034, 0.37, Math.PI / 2), bx(0.026, 0.15, 0.034, 0, -0.1, 0.1, 0.06),   // frein de bouche + chargeur
      bx(0.028, 0.085, 0.036, 0, -0.045, -0.01, 0.18), bx(0.024, 0.075, 0.03, 0, -0.04, 0.2),                 // poignée + garde-main
      bx(0.012, 0.012, 0.22, 0, 0.04, -0.2), bx(0.03, 0.07, 0.025, 0, 0.0, -0.31), bx(0.014, 0.022, 0.12, 0, 0.068, 0.07),
    ], 0.62),
    shotgun: () => T([
      cyl(0.0145, 0.0145, 0.6, 10, 0, 0.038, 0.4, Math.PI / 2), cyl(0.011, 0.011, 0.46, 10, 0, 0.003, 0.34, Math.PI / 2),  // canon + magasin tubulaire
      bx(0.05, 0.05, 0.2, 0, 0.012, 0.31), bx(0.046, 0.07, 0.24, 0, 0.03, 0.0), bx(0.03, 0.085, 0.036, 0, -0.045, -0.04, 0.3),   // pompe + boîtier + poignée
      bx(0.04, 0.095, 0.3, 0, -0.005, -0.25, -0.1), bx(0.042, 0.11, 0.03, 0, -0.012, -0.405, -0.1), bx(0.006, 0.01, 0.012, 0, 0.056, 0.68),
    ], 1),
    rifle: () => T([
      bx(0.042, 0.07, 0.3, 0, 0.03, 0.05), bx(0.052, 0.052, 0.26, 0, 0.03, 0.34), cyl(0.0095, 0.0095, 0.22, 8, 0, 0.036, 0.57, Math.PI / 2),  // boîtier + garde-main + canon
      cyl(0.0145, 0.0145, 0.055, 10, 0, 0.036, 0.69, Math.PI / 2), bx(0.03, 0.13, 0.05, 0, -0.075, 0.1, 0.22),                                // frein + chargeur courbe
      bx(0.028, 0.085, 0.036, 0, -0.045, -0.045, 0.2), bx(0.04, 0.09, 0.26, 0, -0.005, -0.2), bx(0.042, 0.11, 0.03, 0, -0.02, -0.34),           // poignée + crosse
      bx(0.014, 0.034, 0.12, 0, 0.082, 0.07), bx(0.008, 0.04, 0.008, 0, 0.065, 0.55),                                                          // hausse + guidon
    ], 0.95),
    sniper: () => T([
      bx(0.046, 0.07, 0.34, 0, 0.03, 0.05), cyl(0.0105, 0.0105, 0.62, 10, 0, 0.036, 0.5, Math.PI / 2), cyl(0.016, 0.016, 0.07, 10, 0, 0.036, 0.84, Math.PI / 2),   // boîtier + canon + frein
      cyl(0.022, 0.022, 0.24, 12, 0, 0.098, 0.08, Math.PI / 2), cyl(0.028, 0.028, 0.04, 12, 0, 0.098, 0.2, Math.PI / 2), cyl(0.026, 0.026, 0.03, 12, 0, 0.098, -0.05, Math.PI / 2),  // lunette
      bx(0.012, 0.04, 0.02, 0, 0.065, 0.0), bx(0.012, 0.04, 0.02, 0, 0.065, 0.16),                                                                              // colliers
      bx(0.03, 0.085, 0.036, 0, -0.045, -0.04, 0.2), bx(0.034, 0.1, 0.3, 0, -0.008, -0.22), bx(0.04, 0.12, 0.04, 0, -0.01, -0.38), bx(0.022, 0.08, 0.04, 0, -0.07, 0.12, 0.1),
    ], 1.2),
  };
  const GEO = {};
  const geoFor = (k) => GEO[k] || (MODELS[k] ? (GEO[k] = MODELS[k]()) : null);
  const CLASS_OF = (k) => (WEAPONS[k] && WEAPONS[k].long ? 'long' : 'gun');

  /* applique le modèle de l'arme courante sur la main du joueur */
  function applyModel(k) {
    try {
      const cr = Foot.crowd; if (!cr || !cr.accM || !k || !WEAPONS[k] || WEAPONS[k].melee || WEAPONS[k].proj) return;
      const g = geoFor(k), cls = CLASS_OF(k); if (!g || !cr.accM[cls]) return;
      if (cr.accM[cls].geometry !== g) cr.accM[cls].geometry = g;
    } catch (e) { console.error('weapons-plus', e); }
  }
  const _equip = Weapons.equip;
  Weapons.equip = function (k) { const r = _equip.apply(this, arguments); applyModel(this.cur); return r; };

  /* ---------------------------------------------------------------- 2. rechargement manuel (R) */
  function reserve(k) { return Math.max(0, (Weapons.owned()[k] || 0) - Weapons.clip); }
  function canReload() {
    const k = Weapons.cur, W = k && WEAPONS[k];
    return !!W && !W.melee && !W.proj && Weapons.reloadT <= 0 && !Weapons.downT && Weapons.clip < W.mag && reserve(k) > 0;
  }
  function startReload() {
    if (!canReload() || !(Game.mode === 'foot' || Game.mode === 'interior' || Game.mode === 'car')) return false;
    const W = WEAPONS[Weapons.cur]; Weapons.reloadT = W.reload; Weapons.cd = Math.max(Weapons.cd, 0.2); WP.relTotal = W.reload; WP.relSound = false;
    UIHooks.toast('Rechargement…'); return true;
  }
  if (typeof addEventListener === 'function') addEventListener('keydown', (e) => {
    if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    if (typeof Race !== 'undefined' && Race.active) return;   // en course, R remet sur la piste
    if (Game.mode !== 'foot' && Game.mode !== 'interior' && Game.mode !== 'car') return;
    startReload();
  });

  /* son : cliquetis du chargeur puis du levier */
  if (typeof Sfx !== 'undefined' && !Sfx.reloadClick) {
    Sfx.reloadClick = function (kind) {
      if (!this.on || !this.ctx) return;
      const C = this.ctx, t = C.currentTime, o = C.createOscillator(), g = C.createGain(), f = C.createBiquadFilter();
      o.type = 'square'; o.frequency.setValueAtTime(kind === 1 ? 1500 : 900, t); o.frequency.exponentialRampToValueAtTime(kind === 1 ? 700 : 300, t + 0.05);
      f.type = 'bandpass'; f.frequency.value = kind === 1 ? 2200 : 1200; g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.07);
      o.connect(f); f.connect(g); g.connect(this.master || C.destination); o.start(t); o.stop(t + 0.08);
    };
  }

  /* ---------------------------------------------------------------- 3. affichage des munitions */
  const ICON = {
    pistol: '<path d="M6 12h30l2 4h-8l-1 10h-8l1-10H6z"/>',
    revolver: '<path d="M4 10h34v5h-14l-2 5-2 8h-8l3-10-3-3H4z"/><circle cx="26" cy="13" r="4"/>',
    smg: '<path d="M4 12h36v6H22v13h-6V18h-5l-3 6H4z"/>',
    shotgun: '<path d="M2 14h42v4H16l-3 7H6l2-7H2z"/><rect x="16" y="19" width="22" height="3"/>',
    rifle: '<path d="M2 13h44v5H18v12h-6V18H8l-2 6H2z"/><rect x="30" y="9" width="8" height="4"/>',
    sniper: '<path d="M2 15h46v3H20l-3 6H6l1-6H2z"/><rect x="14" y="8" width="18" height="5" rx="2"/>',
  };
  const WP = window.WeaponsPlus = { relTotal: 1, relSound: false, el: null, _k: '' };
  function build() {
    if (WP.el || typeof document === 'undefined' || (typeof HEADLESS !== 'undefined' && HEADLESS)) return;
    const d = document.createElement('div'); d.id = 'wp-hud';
    d.innerHTML = '<svg class="wp-ico" viewBox="0 0 50 34" aria-hidden="true"></svg><div class="wp-main"><b class="wp-name"></b><div class="wp-ammo"><span class="wp-clip">0</span><span class="wp-res">/ 0</span></div><div class="wp-pips"></div><div class="wp-rel"><u></u></div></div><button class="wp-btn" type="button" aria-label="Recharger">R</button>';
    document.body.appendChild(d); WP.el = d;
    const b = d.querySelector('.wp-btn'); const go = (e) => { e.preventDefault(); e.stopPropagation(); startReload(); };
    b.addEventListener('touchstart', go, { passive: false }); b.addEventListener('click', go);
  }
  function hud() {
    build(); const d = WP.el; if (!d) return;
    const k = Weapons.cur, W = k && WEAPONS[k];
    if (!W || (Game.mode !== 'foot' && Game.mode !== 'interior' && Game.mode !== 'car')) { if (d.style.display !== 'none') d.style.display = 'none'; return; }
    if (d.style.display !== 'block') d.style.display = 'block';
    const q = (s) => d.querySelector(s);
    if (WP._k !== k) {
      WP._k = k; q('.wp-name').textContent = W.name; q('.wp-ico').innerHTML = ICON[k] || ICON.pistol;
      const pips = q('.wp-pips'); pips.innerHTML = ''; pips.style.display = W.melee || W.proj || W.mag > 12 ? 'none' : '';
      if (W.mag <= 12) for (let i = 0; i < W.mag; i++) pips.appendChild(document.createElement('i'));
      d.classList.toggle('melee', !!(W.melee || W.proj));
    }
    if (W.melee) { q('.wp-clip').textContent = '—'; q('.wp-res').textContent = ''; d.classList.remove('low', 'empty', 'rel'); return; }
    const clip = Weapons.clip, res = reserve(k), rel = Weapons.reloadT > 0;
    const cs = rel ? '…' : String(clip); const c = q('.wp-clip'); if (c.textContent !== cs) c.textContent = cs;
    const rs = '/ ' + res; const r = q('.wp-res'); if (r.textContent !== rs) r.textContent = rs;
    d.classList.toggle('rel', rel); d.classList.toggle('low', !rel && clip > 0 && clip <= Math.max(1, Math.ceil(W.mag * 0.25)));
    d.classList.toggle('empty', !rel && clip <= 0 && res <= 0);
    const pips = q('.wp-pips').children; for (let i = 0; i < pips.length; i++) { const on = !rel && i < clip; if (pips[i]._on !== on) { pips[i]._on = on; pips[i].className = on ? 'on' : ''; } }
    q('.wp-rel u').style.width = rel ? Math.round((1 - Weapons.reloadT / (WP.relTotal || W.reload)) * 100) + '%' : '0%';
    const hint = rel ? '' : (clip <= 0 && res > 0) ? 'R' : clip < W.mag && res > 0 ? 'R' : ''; const b = q('.wp-btn'); b.style.visibility = hint ? 'visible' : 'hidden';
  }
  const _ui = Weapons.ui;
  Weapons.ui = function (G) { const r = _ui.apply(this, arguments); try { hud(); } catch (e) { console.error(e); } return r; };

  /* ---------------------------------------------------------------- 4. animations de rechargement */
  // arme en main (vue interne) : elle plonge vers le bas et bascule, puis remonte
  const _vgu = ViewGun.update;
  ViewGun.update = function (G, k, dt) {
    _vgu.apply(this, arguments);
    if (!this.g || !this.g.visible || !(Weapons.reloadT > 0)) return;
    const p = 1 - Weapons.reloadT / (WP.relTotal || 1), dip = Math.sin(Math.PI * cl(p, 0, 1));
    const cam = G.camera; const off = new THREE.Vector3(-0.03 * dip, -0.16 * dip, 0.03 * dip).applyQuaternion(cam.quaternion);
    this.g.position.add(off); this.g.rotateX(-0.55 * dip); this.g.rotateZ(0.5 * dip); this.g.updateMatrixWorld(true);
  };
  // à pied : la main droite descend vers la ceinture pendant le rechargement (réutilise l'animation de dégainage)
  const _wu = Weapons.update;
  Weapons.update = function (dt, G, fire, swap, aim) {
    const wasRel = this.reloadT > 0;
    const r = _wu.apply(this, arguments);
    try {
      if (this.reloadT > 0) {
        const p = 1 - this.reloadT / (WP.relTotal || 1);
        if (!wasRel) { WP.relTotal = WEAPONS[this.cur] ? WEAPONS[this.cur].reload : 1; WP.relSound = false; WP.relSound2 = false; }
        if (G.mode === 'foot' && !this.anim) Foot.draw = Math.sin(Math.PI * cl(p, 0, 1)) * 0.62;
        if (!WP.relSound && p > 0.3) { WP.relSound = true; if (Sfx.reloadClick) Sfx.reloadClick(0); }
        if (!WP.relSound2 && p > 0.82) { WP.relSound2 = true; if (Sfx.reloadClick) Sfx.reloadClick(1); }
      } else if (wasRel && !this.anim && G.mode === 'foot') Foot.draw = 0;
    } catch (e) { console.error(e); }
    return r;
  };
})();
