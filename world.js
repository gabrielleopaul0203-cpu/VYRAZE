/* Vyraze : réglages de partie — cycle jour/nuit et direction tactile. Chargé APRÈS game.js.
   - Cycle : Auto (le temps s'écoule), Jour permanent (12 h 30), Nuit permanente (0 h 30). Menu → Partie.
   - En ligne, c'est le réglage de l'HÔTE qui s'applique à tous les invités (mode + heure de la partie).
     Les invités voient le réglage verrouillé ; en quittant la partie, ils retrouvent le leur.
   - Direction tactile : volant OU boutons flèches ← → (iPad / téléphone). Menu → Commandes.
     Au clavier, les flèches du clavier ou Q/D conduisent déjà. */
const WorldCfg = {
  TOD: { day: 12.5, night: 0.5 },
  hostCfg: null,
  own() { const v = typeof Settings !== 'undefined' && Settings.c ? Settings.c.todMode : 'auto'; return v === 'day' || v === 'night' ? v : 'auto'; },
  guest() { return !!(typeof Online !== 'undefined' && Online.on && !Online.host && this.hostCfg); },
  effective() { return this.guest() ? this.hostCfg.tod : this.own(); },
  /* ce que l'hôte envoie aux invités (dans sa présence) */
  share() { return { tod: this.own(), h: typeof Game !== 'undefined' ? +Game.tod.toFixed(2) : 12, ts: typeof Game !== 'undefined' ? Game.timeScale : 60 }; },
  /* ce que l'invité reçoit de l'hôte (null = plus d'hôte) */
  fromHost(w) {
    const before = this.effective();
    if (!w || typeof w !== 'object') { this.hostCfg = null; }
    else {
      const tod = w.tod === 'day' || w.tod === 'night' ? w.tod : 'auto';
      this.hostCfg = { tod: tod, h: isFinite(w.h) ? +w.h : null, ts: isFinite(w.ts) ? Math.max(0, Math.min(600, +w.ts)) : 60 };
      if (this.guest() && tod === 'auto') {   /* même heure et même vitesse que l'hôte */
        if (typeof Game !== 'undefined') {
          Game.timeScale = this.hostCfg.ts;
          if (this.hostCfg.h !== null) { const d = Math.abs(((Game.tod - this.hostCfg.h + 36) % 24) - 12); if (12 - d > 0.08) Game.tod = this.hostCfg.h; }
        }
      }
    }
    if (before !== this.effective() || w) this.refreshUI();
  },
  setOwn(v) {
    if (this.guest()) { try { UIHooks.toast('Le jour / la nuit est réglé par l\'hôte'); } catch (e) { } return; }
    Settings.set('todMode', v); this.refreshUI();
    try { if (typeof Online !== 'undefined' && Online.on && Online.host) Online.sendState(true); } catch (e) { }
  },
  refreshUI() {
    const e = this.effective(), g = this.guest();
    document.querySelectorAll('#w-tod button').forEach(b => { b.classList.toggle('sel', b.dataset.v === e); b.disabled = g; });
    const n = document.getElementById('w-tod-note'); if (n) n.textContent = g ? 'Réglé par l\'hôte de la partie : ' + (e === 'day' ? 'jour permanent' : e === 'night' ? 'nuit permanente' : 'cycle normal') + '.' : 'En ligne, ton réglage s\'applique à tous les joueurs de ta partie.';
  },
  /* hauteur du soleil imposée par le réglage (null = cycle normal) */
  lock() { const e = this.effective(); return e === 'day' ? this.TOD.day : e === 'night' ? this.TOD.night : null; },

  steer() { return typeof Settings !== 'undefined' && Settings.c && Settings.c.steerTouch === 'arrows' ? 'arrows' : 'wheel'; },
  applySteer() { document.body.classList.toggle('steer-arrows', this.steer() === 'arrows'); },
  buildArrows() {
    if (document.getElementById('steer-arrows')) return;
    const box = document.createElement('div'); box.id = 'steer-arrows'; box.className = 'tc'; box.setAttribute('aria-label', 'Direction : flèches');
    box.innerHTML = '<button type="button" data-k="ArrowLeft" aria-label="Tourner à gauche"><svg viewBox="0 0 24 24"><path d="M15 5l-8 7 8 7"/></svg></button><button type="button" data-k="ArrowRight" aria-label="Tourner à droite"><svg viewBox="0 0 24 24"><path d="M9 5l8 7-8 7"/></svg></button>';
    document.body.appendChild(box);
    box.querySelectorAll('button').forEach(b => {
      const k = b.dataset.k;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down'); Input.keys[k] = true; try { b.setPointerCapture(e.pointerId); } catch (x) { } try { Sfx.init(); } catch (x) { } });
      const rel = (e) => { b.classList.remove('down'); Input.keys[k] = false; };
      b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel); b.addEventListener('lostpointercapture', rel);
    });
  },

  init() {
    if (typeof Settings === 'undefined' || typeof Game === 'undefined') return;
    if (Settings.c && Settings.c.todMode === undefined) Settings.c.todMode = 'auto';
    if (Settings.c && Settings.c.steerTouch === undefined) Settings.c.steerTouch = 'wheel';
    /* le temps : on impose l'heure avant ET après la mise à jour de l'environnement (le ciel utilise l'heure imposée) */
    const ue = Game.updateEnv;
    Game.updateEnv = function (dt) {
      const L = WorldCfg.lock(); if (L !== null) this.tod = L;
      const r = ue.apply(this, arguments);
      if (L !== null) this.tod = L;
      return r;
    };
    /* les invités reprennent leur réglage en quittant la partie */
    if (typeof Online !== 'undefined' && Online.leave) { const lv = Online.leave; Online.leave = function () { const r = lv.apply(this, arguments); WorldCfg.fromHost(null); return r; }; }
    /* interface : onglet Partie */
    const t = document.getElementById('m-time');
    if (t && t.parentNode && !document.getElementById('w-tod')) {
      t.parentNode.insertAdjacentHTML('afterend', '<div class="row wrow"><div>Cycle jour / nuit<small id="w-tod-note"></small></div><div class="seg" id="w-tod"><button type="button" data-v="auto">Auto</button><button type="button" data-v="day">Jour</button><button type="button" data-v="night">Nuit</button></div></div>');
      document.querySelectorAll('#w-tod button').forEach(b => b.onclick = () => this.setOwn(b.dataset.v));
    }
    /* le bouton « Jour / nuit » du menu bascule le mode choisi au lieu d'être écrasé par le réglage */
    const mn = document.getElementById('m-night');
    if (mn) mn.addEventListener('click', (e) => {
      if (this.guest()) { e.stopImmediatePropagation(); try { UIHooks.toast('Le jour / la nuit est réglé par l\'hôte'); } catch (x) { } return; }
      if (this.own() !== 'auto') { e.stopImmediatePropagation(); this.setOwn(this.own() === 'day' ? 'night' : 'day'); }
    }, true);
    /* interface : onglet Commandes */
    const b0 = Settings.build;
    Settings.build = function () {
      b0.apply(this, arguments);
      const el = document.getElementById('set-ctrl'); if (!el || el.querySelector('[data-steer]')) return;
      const sv = WorldCfg.steer();
      el.insertAdjacentHTML('afterbegin', `<div class="st-row" data-steer><span>Direction tactile<small>Volant à l'écran, ou deux boutons flèches ← → (iPad, téléphone). Au clavier, les flèches ou Q / D conduisent déjà.</small></span><div class="st-seg"><button type="button" data-v="wheel" class="${sv === 'wheel' ? 'sel' : ''}">Volant</button><button type="button" data-v="arrows" class="${sv === 'arrows' ? 'sel' : ''}">Flèches</button></div></div>`);
      el.querySelectorAll('[data-steer] .st-seg button').forEach(b => b.onclick = () => { Settings.set('steerTouch', b.dataset.v); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b)); WorldCfg.applySteer(); });
    };
    try { Settings.build(); } catch (e) { }
    this.buildArrows(); this.applySteer(); this.refreshUI();
  },
};
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => WorldCfg.init()); else WorldCfg.init(); }
