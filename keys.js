/* Vyraze : touches lisibles. Chargé APRÈS game.js.
   - détecte la disposition du clavier (AZERTY, QWERTY…) et affiche les touches comme elles sont imprimées
   - corrige la touche M (carte) sur AZERTY, où la lettre M n'est pas à la même place physique
   - bandeau d'aide selon la situation (à pied / en voiture), réglable dans Menu → Commandes */
const Keys = {
  map: {}, _re: false, pin: false, _mode: null, _until: 0, _shown: false,
  /* disposition probable avant détection précise (la plupart des claviers français/belges sont en AZERTY) */
  guess() {
    const l = (navigator.language || '').toLowerCase();
    if (/^fr(-(fr|be|lu|mc))?$/.test(l) || l === 'fr') return { KeyQ: 'a', KeyA: 'q', KeyW: 'z', KeyZ: 'w', Semicolon: 'm', KeyM: ',' };
    return {};
  },
  printed(code) {   // caractère imprimé sur la touche physique `code`
    if (this.map[code]) return this.map[code];
    const g = this.guessMap || (this.guessMap = this.guess()); if (g[code]) return g[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
    return '';
  },
  label(code) {
    const special = { Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj', Tab: 'Tab', Escape: 'Échap', Enter: 'Entrée', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', F1: 'F1', F3: 'F3' };
    if (special[code]) return special[code];
    const p = this.printed(code); return p ? p.toUpperCase() : code.replace(/^Key/, '');
  },
  isAzerty() { return this.printed('KeyQ') === 'a'; },
  move() { return ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(c => this.label(c)); },   // Z Q S D en AZERTY, W A S D en QWERTY
  cap(t) { return `<kbd>${t}</kbd>`; },
  caps(arr) { return arr.map(t => this.cap(t)).join(''); },

  /* ---------- listes de commandes ---------- */
  groups() {
    const L = (c) => this.label(c), mv = this.move();
    return [
      ['À pied', [
        [this.caps(mv) + '<em>ou</em>' + this.caps(['↑', '←', '↓', '→']), 'Marcher'],
        [this.cap('Maj'), 'Courir (illimité)'],
        [this.cap('Maj') + this.cap('Maj'), 'Sprint : double appui puis maintenir (vide l\'endurance)'],
        [this.cap('Espace'), 'Sauter'],
        [this.cap(L('KeyE')), 'Action : monter dans ta voiture, entrer, acheter, mission'],
        [this.cap(L('KeyF')), 'Monter / descendre d\'un véhicule'],
        [this.cap('X') + this.cap('Tab'), 'Changer d\'arme · roue des armes'],
        [this.cap('Clic G') + this.cap('Clic D'), 'Tirer · viser'],
        [this.cap(L('KeyV')), 'Parler à quelqu\'un'],
        [this.cap(L('KeyH')), 'Manger'],
        [this.cap(L('KeyI')), 'Inventaire d\'armes'],
      ]],
      ['En voiture', [
        [this.caps(mv) + '<em>ou</em>' + this.caps(['↑', '←', '↓', '→']), 'Accélérer · tourner · freiner'],
        [this.cap(L('KeyS')), 'Marche arrière (à l\'arrêt)'],
        [this.cap('Espace'), 'Frein à main'],
        [this.cap(L('KeyC')), 'Changer de caméra'],
        [this.cap(L('KeyF')), 'Descendre'],
        [this.cap(L('KeyH')), 'Klaxon'],
        [this.cap(L('KeyN')), 'Nitro (si installé)'],
        [this.cap(L('KeyG')) + this.cap('Clic D'), 'Tirer par la fenêtre'],
      ]],
      ['Partout', [
        [this.cap('M'), 'Carte et destination GPS'],
        [this.cap('Échap') + this.cap(L('KeyP')), 'Menu / pause'],
        [this.cap(L('KeyT')) + this.cap(L('KeyO')), 'Heure +1 h · météo'],
        [this.cap(L('KeyB')) + this.cap(L('KeyJ')), 'Mode photo · clip vidéo'],
        [this.cap('F1'), 'Afficher / masquer ce bandeau d\'aide'],
        [this.cap('Entrée'), 'Discussion (en ligne)'],
      ]],
    ];
  },
  helpHTML() {
    return this.groups().map(([t, rows]) => `<div class="kh-g"><h3>${t}</h3>${rows.map(([k, d]) => `<div class="kh-r"><span class="kh-k">${k}</span><span class="kh-d">${d}</span></div>`).join('')}</div>`).join('');
  },
  renderPanels() {
    const k = document.querySelector('#st-keys .keys'); if (k) { k.className = 'keys kh-list'; k.innerHTML = this.helpHTML(); }
    const set = document.getElementById('set-ctrl'); if (set) {
      let h = set.querySelector('.kh-list'); if (!h) { h = document.createElement('div'); h.className = 'kh-list kh-menu'; set.appendChild(h); }
      h.innerHTML = '<h3 class="kh-title">Toutes les touches' + (this.isAzerty() ? ' <small>clavier AZERTY détecté</small>' : '') + '</h3>' + this.helpHTML();
    }
  },

  /* ---------- bandeau d'aide contextuel ---------- */
  barItems(mode) {
    const L = (c) => this.label(c), mv = this.move();
    if (mode === 'car') return [[this.caps(mv), 'Conduire'], [this.cap('Espace'), 'Frein à main'], [this.cap(L('KeyC')), 'Caméra'], [this.cap(L('KeyF')), 'Descendre'], [this.cap(L('KeyH')), 'Klaxon'], [this.cap('M'), 'Carte'], [this.cap('Échap'), 'Menu']];
    if (mode === 'foot' || mode === 'interior') return [[this.caps(mv), 'Marcher'], [this.cap('Maj'), 'Courir'], [this.cap('Maj') + this.cap('Maj'), 'Sprint'], [this.cap('Espace'), 'Sauter'], [this.cap(L('KeyE')), 'Action · monter en voiture'], [this.cap(L('KeyF')), 'Véhicule'], [this.cap('Tab'), 'Armes'], [this.cap('M'), 'Carte'], [this.cap('Échap'), 'Menu']];
    return null;
  },
  bar() {
    let b = document.getElementById('kh'); if (!b) { b = document.createElement('div'); b.id = 'kh'; b.setAttribute('aria-hidden', 'true'); document.body.appendChild(b); }
    return b;
  },
  tick() {
    const G = typeof Game !== 'undefined' ? Game : null, b = this.bar();
    const on = G && G.started && !document.body.classList.contains('touch') && (typeof Settings === 'undefined' || !Settings.c || Settings.c.keyhints !== false);
    const menu = document.getElementById('menu'), cine = typeof Cine !== 'undefined' && Cine.on;
    const busy = !G || G.paused || (menu && menu.classList.contains('show')) || cine || (typeof BigMap !== 'undefined' && BigMap.open) || (typeof Photo !== 'undefined' && Photo.on);
    if (!on) { if (this._shown) { b.classList.remove('on'); this._shown = false; } return; }
    const now = performance.now();
    if (busy) this._until = Math.max(this._until, now + 12000);   // le décompte ne démarre qu'une fois la main rendue au joueur
    if (G.mode !== this._mode) { this._mode = G.mode; this._until = now + 12000; const it = this.barItems(G.mode); b.innerHTML = it ? it.map(([k, d]) => `<span class="kh-i">${k}<b>${d}</b></span>`).join('') : ''; b._empty = !it; }
    const show = !busy && !b._empty && (this.pin || now < this._until);
    if (show !== this._shown) { this._shown = show; b.classList.toggle('on', show); }
  },

  /* ---------- touche M sur AZERTY ---------- */
  fixM() {
    const typing = (e) => { const t = e.target && e.target.tagName; return t === 'INPUT' || t === 'TEXTAREA' || (e.target && e.target.isContentEditable); };
    const re = (type, repeat) => { this._re = true; try { window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyM', key: 'm', bubbles: true, cancelable: true, repeat: !!repeat })); } finally { this._re = false; } };
    const h = (e) => {
      if (this._re || typing(e) || e.ctrlKey || e.metaKey || e.altKey || !e.code) return;
      const k = (e.key || '').toLowerCase();
      if (e.code !== 'KeyM' && k === 'm') { e.stopImmediatePropagation(); e.preventDefault(); re(e.type, e.repeat); }          // la touche imprimée « M » (AZERTY : code Semicolon)
      else if (e.code === 'KeyM' && k && k !== 'm' && k.length === 1) { e.stopImmediatePropagation(); }                          // la touche « , » qui partage ce code en AZERTY : ne rien faire
    };
    window.addEventListener('keydown', h, true); window.addEventListener('keyup', h, true);
  },

  init() {
    // détection précise de la disposition (Chrome, Edge) ; sinon on apprend en regardant les touches pressées
    try { if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { m.forEach((v, k) => { this.map[k] = v; }); this.renderPanels(); }).catch(() => { }); } catch (e) { }
    window.addEventListener('keydown', (e) => {
      if (e.key && e.key.length === 1 && e.code && /^(Key[A-Z]|Semicolon|Comma|Period|Slash)$/.test(e.code)) { const p = e.key.toLowerCase(); if (this.map[e.code] !== p) { this.map[e.code] = p; this.renderPanels(); } }
      if (e.code === 'F1' && typeof Game !== 'undefined' && Game.started) { e.preventDefault(); this.pin = !this.pin; if (typeof UIHooks !== 'undefined') UIHooks.toast(this.pin ? 'Aide des touches affichée (F1 pour la masquer)' : 'Aide des touches masquée'); }
    }, true);
    this.fixM();
    // réglages : bandeau des touches (Menu → Commandes)
    if (typeof Settings !== 'undefined') {
      if (Settings.c && Settings.c.keyhints === undefined) Settings.c.keyhints = true;
      if (Settings.c && Settings.c.drive === undefined) Settings.c.drive = 'assist';
      const b0 = Settings.build;
      Settings.build = function () {
        b0.apply(this, arguments);
        const el = document.getElementById('set-ctrl'); if (!el || el.querySelector('[data-kh]')) return;
        const on = Settings.c.keyhints !== false, dv = Settings.c.drive === 'raw' ? 'raw' : 'assist';
        el.insertAdjacentHTML('afterbegin', `<div class="st-row" data-dv><span>Aide à la conduite<small>Équilibrée : la direction au clavier et à la manette s'adoucit quand tu roules vite (moins de survirage sur autoroute). Sport : direction brute, comme avant.</small></span><div class="st-seg"><button type="button" data-v="assist" class="${dv === 'assist' ? 'sel' : ''}">Équilibrée</button><button type="button" data-v="raw" class="${dv === 'raw' ? 'sel' : ''}">Sport</button></div></div>`);
        el.querySelectorAll('[data-dv] .st-seg button').forEach(b => b.onclick = () => { Settings.set('drive', b.dataset.v); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b)); });
        el.insertAdjacentHTML('afterbegin', `<div class="st-row" data-kh><span>Bandeau des touches<small>Rappel des touches utiles, selon que tu es à pied ou en voiture (F1 pour l'afficher à tout moment)</small></span><button type="button" class="st-tog ${on ? 'on' : ''}" aria-pressed="${on}"><i></i></button></div>`);
        const t = el.querySelector('[data-kh] .st-tog'); t.onclick = () => { const v = !(Settings.c.keyhints !== false); Settings.set('keyhints', v); t.classList.toggle('on', v); t.setAttribute('aria-pressed', v); };
        Keys.renderPanels();
      };
      try { Settings.build(); } catch (e) { }
    }
    this.renderPanels();
    setInterval(() => this.tick(), 250);
  },
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Keys.init()); else Keys.init();
