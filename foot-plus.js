/* Vyraze : le personnage à pied — saut / chute / réception, course illimitée + sprint (endurance),
   création du personnage plus rapide, et lissage des autres joueurs en ligne. Chargé APRÈS game.js.
   - Course (Maj) : illimitée. Sprint (Maj Maj : double appui puis maintenir, ou bouton Sprint) : plus rapide, vide l'endurance.
   - Saut : Espace (à pied dehors) ou bouton Saut. Chute si on quitte un rebord haut. Réception : on plie les jambes.
   - En ligne : 20 envois par seconde (game.js) + extrapolation et lissage ici (NetPlus).
   - Création : tenues complètes en un clic, « Au hasard », pièces détaillées repliées. */
const FootPlus = {
  jumpReq: false,
  /* appelé à chaque image par Game.update (à pied, dehors) : renvoie true si c'est nous qui gérons la hauteur */
  outdoor(F, gh, dt) {
    if (F.rag) { F.air = false; this.jumpReq = false; return false; }
    if (!F.air) {
      if (this.jumpReq && F.pos.y <= gh + 0.2 && !F.aimSlow) { F.air = true; F.jv = 4.4; F.pos.y = Math.max(F.pos.y, gh); }
      else if (F.pos.y - gh > 0.8) { F.air = true; F.jv = 0; }   // on quitte un rebord haut : chute
    }
    this.jumpReq = false;
    if (!F.air) return false;
    F.jv -= GRAV * dt; F.pos.y += F.jv * dt;
    if (F.pos.y <= gh) {   // réception
      const hit = Math.max(0, -F.jv);
      F.pos.y = gh; F.air = false; F.jv = 0; F.landK = clamp(hit / 6.5, 0.3, 1);
      if (F.vel) { const k = 1 - 0.35 * F.landK; F.vel.x *= k; F.vel.z *= k; }
    }
    return true;
  },
  /* paramètres d'animation du personnage joueur (lus par poseHuman2) */
  pose(F, P, dt) {
    P.air = lerp(P.air || 0, F.air ? 1 : 0, damp(18, dt));
    P.vy = F.air ? (F.jv || 0) : 0;
    F.landK = Math.max(0, (F.landK || 0) - dt * 4.2);
    P.land = smooth(0, 1, F.landK);
  },
  /* ----- entrées : sprint (double appui sur Maj) et saut (Espace) ----- */
  _lastShift: -9, _latch: false,
  initInput() {
    const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
    document.addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) { const now = performance.now(); if (now - this._lastShift < 350) this._latch = true; this._lastShift = now; }
      if (e.code === 'Space' && !e.repeat && typeof Game !== 'undefined' && Game.mode === 'foot' && !Game.paused && !(typeof Cine !== 'undefined' && Cine.on) && !(typeof CharCreate !== 'undefined' && CharCreate.open)) this.jumpReq = true;
    });
    document.addEventListener('keyup', (e) => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this._latch = false; });
    window.addEventListener('blur', () => { this._latch = false; });
    const om = Foot.move;
    Foot.move = function () {
      const K = Input.keys, shift = !!(K.ShiftLeft || K.ShiftRight);
      this.sprintWant = (FootPlus._latch && shift) || !!Input.touch.sprint;
      return om.apply(this, arguments);
    };
    /* boutons tactiles : Sprint et Saut, à côté de « Courir » */
    const box = document.querySelector('.btns.foot'), run = document.getElementById('b-run');
    if (box && run && !document.getElementById('b-sprint')) {
      const mk = (id, txt) => { const b = document.createElement('button'); b.className = 'rb'; b.id = id; b.type = 'button'; b.textContent = txt; box.insertBefore(b, run.nextSibling); return b; };
      const jb = mk('b-jump', 'Saut'), sb = mk('b-sprint', 'Sprint');
      sb.addEventListener('pointerdown', (e) => { e.preventDefault(); sb.classList.add('down'); Input.touch.sprint = true; Input.touch.run = true; try { sb.setPointerCapture(e.pointerId); } catch (x) { } });
      const su = () => { sb.classList.remove('down'); Input.touch.sprint = false; Input.touch.run = false; };
      sb.addEventListener('pointerup', su); sb.addEventListener('pointercancel', su); sb.addEventListener('lostpointercapture', su);
      jb.addEventListener('pointerdown', (e) => { e.preventDefault(); jb.classList.add('down'); if (Game.mode === 'foot' && !Game.paused) this.jumpReq = true; });
      const ju = () => jb.classList.remove('down'); jb.addEventListener('pointerup', ju); jb.addEventListener('pointercancel', ju);
    }
  },

  /* ----- création du personnage : tenues en un clic, au hasard, pièces détaillées repliées ----- */
  PRESETS: [
    ['Urbain', { top: 0x2b3a55, bottom: 0x1b1c20, shoes: 0xf0f0ee, hat: '', glasses: false }],
    ['Sportif', { top: 0xc8231e, bottom: 0x1b1c20, shoes: 0xf0f0ee, hat: 'cap', glasses: false }],
    ['Chic', { top: 0xf0f0ee, bottom: 0x1b1c20, shoes: 0x1b1c20, hat: '', glasses: false }],
    ['Nuit', { top: 0x1b1c20, bottom: 0x1b1c20, shoes: 0x1b1c20, hat: '', glasses: true }],
    ['Été', { top: 0xf0f0ee, bottom: 0x2b3a55, shoes: 0x6b4a2e, hat: 'cap', glasses: true }],
    ['Hiver', { top: 0x8b8f94, bottom: 0x2b3a55, shoes: 0x6b4a2e, hat: 'beanie', glasses: false }],
  ],
  _moreOpen: false,
  enhanceCreator() {
    const el = document.getElementById('cc-body'), d = CharCreate.draft; if (!el || !d || el.querySelector('.cc-quick')) return;
    const h4 = (t) => [...el.querySelectorAll('h4')].find(h => h.textContent.trim().startsWith(t));
    const hPeau = h4('Peau'), hHaut = h4('Haut'), hPseudo = h4('Pseudo');
    if (!hPeau || !hHaut || !hPseudo) return;
    const redo = () => { CharCreate.sync(); CharCreate.render(); CharCreate.preview(); };
    // 1) pièces détaillées : repliées dans un bloc « Personnaliser »
    const det = document.createElement('details'); det.className = 'cc-more'; det.open = this._moreOpen;
    det.innerHTML = '<summary>Personnaliser les pièces : haut, pantalon, chaussures, accessoires</summary>';
    det.addEventListener('toggle', () => { this._moreOpen = det.open; });
    const mv = []; for (let n = hHaut; n && n !== hPseudo; n = n.nextSibling) mv.push(n);
    hPseudo.parentNode.insertBefore(det, hPseudo); mv.forEach(n => det.appendChild(n));
    // 2) tenues complètes + au hasard (juste sous le choix du sexe)
    const q = document.createElement('div'); q.className = 'cc-quick';
    q.innerHTML = '<h4>Tenue</h4><div class="cc-seg cc-presets">' + this.PRESETS.map(([n], i) => '<button type="button" data-i="' + i + '">' + n + '</button>').join('') + '<button type="button" class="cc-rand" data-rand="1">🎲 Au hasard</button></div>';
    hPeau.parentNode.insertBefore(q, hPeau);
    q.querySelectorAll('.cc-presets button').forEach(b => b.onclick = () => {
      if (b.dataset.rand) { this.randomize(d); redo(); return; }
      Object.assign(d.outfit, this.PRESETS[+b.dataset.i][1]); redo();
    });
  },
  randomize(d) {
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    d.appearance.skin = pick(SKIN); d.appearance.hair = pick(HAIR);
    const hs = PROFILE_HAIRSTYLES.map(x => x[0]).filter(v => d.gender === 'f' ? v !== 'none' : true); d.hairstyle = pick(hs);
    if (d.gender === 'm') d.appearance.beard = Math.random() < 0.3;
    const lo = d.gender === 'f' ? 155 : 165, hi = d.gender === 'f' ? 180 : 195; d.appearance.height = Math.round(lo + Math.random() * (hi - lo)) / 100;
    Object.assign(d.outfit, pick(this.PRESETS)[1]);
  },

  init() {
    if (typeof Foot === 'undefined' || typeof Input === 'undefined') return;
    this.initInput();
    if (typeof CharCreate !== 'undefined') { const r0 = CharCreate.render; CharCreate.render = function () { r0.apply(this, arguments); try { FootPlus.enhanceCreator(); } catch (e) { console.warn('création', e); } }; }
  },
};

/* En ligne : les autres joueurs sont extrapolés avec leur vitesse (dernier paquet → maintenant), puis lissés */
const NetPlus = {
  rate: 17,
  onState(r, s) {
    const now = performance.now(), p = r._np;
    if (p && now > p.t) {
      const dt = (now - p.t) / 1000;
      if (dt > 0.012 && dt < 0.6) {
        const k = 0.65, v = r._nv || (r._nv = [0, 0]);
        let vx = (s[1] - p.x) / dt, vz = (s[3] - p.z) / dt; const m = Math.hypot(vx, vz);
        if (m > 60) { vx = vz = 0; }   // téléportation : pas d'extrapolation
        v[0] = lerp(v[0], vx, k); v[1] = lerp(v[1], vz, k);
      }
    }
    r._np = { t: now, x: s[1], z: s[3] };
  },
  target(r, s) {
    const v = r._nv, p = r._np; if (!v || !p) return s;
    const age = (performance.now() - p.t) / 1000, lead = (Math.min(age, 0.11) + 0.025) * (1 - smooth(0.11, 0.3, age));   // l'avance disparaît si plus de paquets
    const t = r._nt || (r._nt = []); for (let i = 0; i < s.length; i++) t[i] = s[i];
    t[1] = s[1] + v[0] * lead; t[3] = s[3] + v[1] * lead; return t;
  },
};
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => FootPlus.init()); else FootPlus.init(); }
