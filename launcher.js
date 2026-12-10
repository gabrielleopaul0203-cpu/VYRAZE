/* Vyraze : lanceur. Chargé APRÈS game.js (utilise SaveSys, fmtEur…) et après cloud.js (window.VyrazeCloud). */
const Launcher = {
  _lastUser: undefined, _lastOk: 0, busy: false, _toastT: 0,
  $(id) { return document.getElementById(id); },
  esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); },
  gIcon: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>',

  /* ---------- état du compte ---------- */
  cloudOn() { const V = window.VyrazeCloud; return !!(V && V.enabled); },
  user() { return this.cloudOn() ? window.VyrazeCloud.user : null; },
  errMsg(e) {
    const c = (e && e.code) || '';
    if (c === 'auth/unauthorized-domain') return 'Ce site n\'est pas autorisé dans Firebase : ajoute-le dans Authentication → Settings → Authorized domains.';
    if (c === 'auth/network-request-failed') return 'Pas de connexion internet.';
    if (c === 'auth/operation-not-allowed') return 'La connexion Google n\'est pas activée dans Firebase (Authentication → Sign-in method).';
    return 'Connexion Google impossible' + (c ? ' (' + c + ')' : '') + '.';
  },
  toast(msg, ms) {
    let t = this.$('lz-toast'); if (!t) { t = document.createElement('div'); t.id = 'lz-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(this._toastT); this._toastT = setTimeout(() => t.classList.remove('on'), ms || 3800);
  },
  signIn() {
    const V = window.VyrazeCloud; if (!this.cloudOn() || this.busy) return;
    this.busy = true; this.refresh();
    V.signIn().catch(e => { this.toast(this.errMsg(e), 6000); }).then(() => { this.busy = false; this.refresh(); });
  },
  signOut() {
    const V = window.VyrazeCloud; if (!this.cloudOn()) return;
    V.signOut().then(() => { this.toast('Déconnecté. Tes parties restent sur cet appareil.'); this.refresh(); if (typeof SaveSys !== 'undefined') SaveSys.ui(); });
  },

  /* ---------- carte compte (panneau « Carrières » et menu pause) ---------- */
  accountCardHTML() {
    const u = this.user(), st = typeof SaveSys !== 'undefined' ? SaveSys.status() : '';
    if (u) return `<div class="ms-box on lz-acc"><b>Compte Google : ${this.esc(u.name || u.email)}</b><span>${this.esc(u.email)}<br>${this.esc(st)}</span>
      <div class="acts"><button type="button" data-lz="push">Sauvegarder maintenant</button><button type="button" data-lz="out" class="ghost">Se déconnecter</button></div></div>`;
    return `<div class="ms-box lz-acc"><b>Sauvegarde en ligne</b><span>Connecte-toi avec Google : tes carrières sont gardées sur ton compte, et tu reprends ta partie sur n'importe quel appareil.</span>
      <button type="button" class="lz-gbtn" data-lz="in"${this.busy ? ' disabled' : ''}>${this.gIcon}<span>Se connecter avec Google</span></button></div>`;
  },
  bindAccountCard(host) {
    host.querySelectorAll('[data-lz]').forEach(b => b.onclick = () => {
      const a = b.dataset.lz;
      if (a === 'in') this.signIn();
      else if (a === 'out') this.signOut();
      else if (a === 'push') { try { Career.save(); } catch (e) { } SaveSys.queueCloud(true); SaveSys.cloudFlush(); this.toast('Sauvegarde envoyée'); SaveSys.ui(); }
    });
  },

  /* ---------- rafraîchissement de l'écran d'accueil ---------- */
  cloudBadge() {
    if (!this.cloudOn()) return null;
    const S = typeof SaveSys !== 'undefined' ? SaveSys : null, C = S && S.cloud, V = window.VyrazeCloud;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { cls: 'bad', txt: 'Hors ligne : sauvegarde sur cet appareil' };
    if (!V.ready) return { cls: 'wait', txt: 'Connexion au serveur…' };
    if (!V.user) return { cls: '', txt: 'Non connecté', act: 'Se connecter avec Google' };
    if (!C || C.state === 'connecting' || C.state === 'off') return { cls: 'wait', txt: 'Récupération de tes parties…' };
    if (C.state === 'error') return { cls: 'bad', txt: 'Serveur indisponible : sauvegarde sur cet appareil' };
    return { cls: 'ok', txt: C.lastOk ? 'Sauvegardé en ligne ' + S.fmtAgo(C.lastOk) : 'Compte synchronisé' };
  },
  refresh() {
    const S = typeof SaveSys !== 'undefined' ? SaveSys : null; if (!S) return;
    // pastille de compte
    const acc = this.$('lz-acct');
    if (acc) {
      if (!this.cloudOn()) acc.innerHTML = '';
      else {
        const u = this.user(), b = this.cloudBadge();
        const srv = `<span class="lz-srv ${b && b.cls === 'ok' ? 'ok' : b && b.cls === 'bad' ? 'bad' : ''}"><i></i>${b && b.cls === 'ok' ? 'Serveur en ligne' : b && b.cls === 'bad' ? 'Serveur hors ligne' : 'Serveur'}</span>`;
        if (u) acc.innerHTML = srv + `<span class="lz-chip">${u.photo ? `<img src="${this.esc(u.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="lz-ph">${this.esc((u.name || u.email || '?').charAt(0).toUpperCase())}</span>`}<span class="lz-nm">${this.esc(u.name || u.email)}</span><button type="button" data-lz="out">Déconnexion</button></span>`;
        else acc.innerHTML = srv + `<button type="button" class="lz-gbtn" data-lz="in"${this.busy ? ' disabled' : ''}>${this.gIcon}<span>${this.busy ? 'Connexion…' : 'Se connecter avec Google'}</span></button>`;
      }
    }
    // carte « reprendre »
    const card = this.$('lz-card');
    if (card) {
      const m = S.index.find(e => e.id === S.activeId), b = this.cloudBadge();
      let h;
      if (m && m.updated) h = `<div class="lz-av">${this.esc((m.name || '?').charAt(0).toUpperCase())}</div><b>${this.esc(m.name)}</b><span>Niv. ${m.level} · ${fmtEur(m.money)} · ${this.esc(m.place || '')} · ${S.fmtAgo(m.updated)}</span>`;
      else h = `<div class="lz-av">+</div><b>Nouvelle carrière</b><span>Ton studio t'attend au centre-ville, ta voiture est garée devant.</span>`;
      if (b) h += `<div class="lz-cloud ${b.cls}"><i></i><span>☁ ${this.esc(b.txt)}</span>${b.act ? `<button type="button" data-lz="in">${this.esc(b.act)}</button>` : ''}</div>`;
      else h += `<div class="lz-cloud"><i></i><span>Sauvegarde sur cet appareil</span></div>`;
      if (card._h !== h) { card.innerHTML = h; card._h = h; }
    }
    const go = this.$('go'); if (go && !go.disabled) go.textContent = S.goLabel();
    // message d'accueil après synchronisation
    const C = S.cloud, V = window.VyrazeCloud;
    if (this.cloudOn() && V.user && C && C.state === 'on' && C.lastOk && !this._lastOk) {
      this._lastOk = C.lastOk; const n = S.index.filter(e => e.updated).length;
      this.toast('Bienvenue ' + (V.user.name || '').split(' ')[0] + ' · ' + (n ? n + ' carrière' + (n > 1 ? 's' : '') + ' sur ton compte' : 'compte prêt'));
    }
    if (this.cloudOn() && !V.user) this._lastOk = 0;
    this.pushProgress();
  },
  pushProgress() {
    const go = this.$('go'), i = this.$('lz-prog-i'), t = this.$('lz-prog-t'); if (!go || !i) return;
    if (!go.disabled) { i.style.width = '100%'; t.textContent = 'Ville prête'; return; }
    const p = parseFloat(go.style.getPropertyValue('--p')) || 0; i.style.width = p + '%'; t.textContent = 'Génération de la ville… ' + Math.round(p) + ' %';
  },

  /* ---------- nouvelle carrière directement depuis l'accueil ---------- */
  newCareer() {
    const go = this.$('go'); if (!go || typeof SaveSys === 'undefined') return;
    SaveSys.create(''); SaveSys.ui(); this.refresh();
    const t = setInterval(() => { if (!go.disabled) { clearInterval(t); go.click(); } }, 200);
  },

  /* ---------- écran-titre ---------- */
  initSplash() {
    const sp = this.$('lz-splash'); if (!sp) return;
    let seen = false; try { seen = sessionStorage.getItem('lz.seen') === '1'; } catch (e) { }
    if (seen) { sp.remove(); return; }
    const touch = document.body.classList.contains('touch');
    this.$('lz-press-txt').textContent = touch ? 'Touche l\'écran' : 'Appuie sur une touche';
    const t0 = performance.now(); let done = false, raf = 0;
    const dismiss = () => {
      if (done || performance.now() - t0 < 900) return; done = true; cancelAnimationFrame(raf);
      try { sessionStorage.setItem('lz.seen', '1'); } catch (e) { }
      sp.classList.add('out'); setTimeout(() => sp.remove(), 900);
      window.removeEventListener('keydown', onKey, true); sp.removeEventListener('pointerdown', dismiss);
      const g = this.$('go'); if (g && !g.disabled) g.focus({ preventScroll: true });
    };
    const onKey = (e) => { if (e.key === 'F5' || e.key === 'F12' || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); dismiss(); };
    window.addEventListener('keydown', onKey, true); sp.addEventListener('pointerdown', dismiss);
    const pad = () => { if (done) return; try { const g = navigator.getGamepads && navigator.getGamepads(); for (const p of g || []) if (p && p.buttons.some(b => b.pressed)) { dismiss(); return; } } catch (e) { } raf = requestAnimationFrame(pad); };
    raf = requestAnimationFrame(pad);
  },

  /* ---------- navigation clavier / manette dans le menu ---------- */
  menuButtons() { return Array.from(document.querySelectorAll('#start .st-cta>button')).filter(b => !b.hidden && b.offsetParent !== null); },
  initNav() {
    window.addEventListener('keydown', (e) => {
      const st = this.$('start'); if (!st || st.classList.contains('hide') || this.$('lz-splash')) return;
      const open = st.querySelector('.st-panel.open');
      if (e.key === 'Escape') { e.stopImmediatePropagation(); if (open) { open.classList.remove('open'); e.preventDefault(); } return; }   // sur l'accueil, Échap ne doit rien envoyer au jeu (sinon le menu pause s'ouvre au démarrage)
      if (open || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const bs = this.menuButtons(); if (!bs.length) return;
      let i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); i = i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs[i].focus(); bs.forEach(b => b.classList.remove('kf')); }
      else if (e.key === 'Enter' && i < 0) { const g = this.$('go'); if (g && !g.disabled) { e.preventDefault(); g.click(); } }
    }, true);
    // manette : haut/bas + A
    let prev = {}, last = 0;
    const loop = () => {
      requestAnimationFrame(loop);
      const st = this.$('start'); if (!st || st.classList.contains('hide') || this.$('lz-splash')) return;
      let gp = null; try { gp = (navigator.getGamepads && navigator.getGamepads() || [])[0]; } catch (e) { }
      if (!gp) return;
      const ay = gp.axes[1] || 0, up = gp.buttons[12] && gp.buttons[12].pressed || ay < -0.6, dn = gp.buttons[13] && gp.buttons[13].pressed || ay > 0.6, a = gp.buttons[0] && gp.buttons[0].pressed;
      const now = performance.now(), bs = this.menuButtons(); if (!bs.length) return;
      let i = bs.indexOf(document.activeElement);
      if ((up || dn) && now - last > 220) { last = now; i = i < 0 ? 0 : (i + (dn ? 1 : -1) + bs.length) % bs.length; bs[i].focus(); }
      if (a && !prev.a) { const t = i >= 0 ? bs[i] : this.$('go'); if (t && !t.disabled) t.click(); }
      prev.a = a;
    };
    requestAnimationFrame(loop);
  },

  /* ---------- montage ---------- */
  init() {
    const st = this.$('start'); if (!st) return;
    // pastille de compte : à gauche du bouton « Nouveautés »
    const top = st.querySelector('.st-top'), nb = top && top.querySelector('.st-new');
    if (top && nb && !this.$('lz-acct')) {
      const r = document.createElement('div'); r.className = 'lz-right'; const a = document.createElement('div'); a.id = 'lz-acct'; a.className = 'lz-right';
      top.appendChild(r); r.appendChild(a); r.appendChild(nb);
      a.addEventListener('click', (e) => { const b = e.target.closest('[data-lz]'); if (!b) return; if (b.dataset.lz === 'in') this.signIn(); else if (b.dataset.lz === 'out') this.signOut(); });
    }
    // carte « reprendre » + bouton « Nouvelle carrière »
    const cta = st.querySelector('.st-cta'), go = this.$('go');
    if (cta && go && !this.$('lz-card')) {
      const card = document.createElement('div'); card.id = 'lz-card'; cta.parentNode.insertBefore(card, cta);
      card.addEventListener('click', (e) => { const b = e.target.closest('[data-lz]'); if (b && b.dataset.lz === 'in') this.signIn(); });
      const nw = document.createElement('button'); nw.type = 'button'; nw.id = 'lz-new'; nw.textContent = 'Nouvelle carrière'; nw.onclick = () => this.newCareer();
      go.after(nw);
    }
    // panneau « Carrières » : la carte Google passe en premier, l'ancien compte e-mail (pseudo, amis) reste dessous, replié
    if (typeof MailSave !== 'undefined' && !MailSave._lzWrapped) {
      MailSave._lzWrapped = true; const h0 = MailSave.html, b0 = MailSave.bind;
      MailSave.html = function () { const legacy = h0.apply(this, arguments); if (!Launcher.cloudOn()) return legacy; return Launcher.accountCardHTML() + '<details class="lz-legacy"' + (Launcher._legacyOpen ? ' open' : '') + '><summary>Compte e-mail : pseudo et amis</summary>' + legacy + '</details>'; };
      MailSave.bind = function (host) { if (Launcher.cloudOn()) { Launcher.bindAccountCard(host); const d = host.querySelector('.lz-legacy'); if (d) d.addEventListener('toggle', () => { Launcher._legacyOpen = d.open; }); } return b0.apply(this, arguments); };
    }
    // wrap SaveSys.ui : chaque mise à jour de la liste des carrières rafraîchit l'accueil
    if (typeof SaveSys !== 'undefined' && !SaveSys._lzWrapped) { SaveSys._lzWrapped = true; const ui = SaveSys.ui; SaveSys.ui = function () { ui.apply(this, arguments); Launcher.refresh(); }; }
    if (this.cloudOn()) window.VyrazeCloud.onChange((u) => { if (u !== this._lastUser) { this._lastUser = u; this.refresh(); } });
    window.addEventListener('online', () => this.refresh()); window.addEventListener('offline', () => this.refresh());
    this.initSplash(); this.initNav(); this.refresh();
    const iv = setInterval(() => { if (typeof Game !== 'undefined' && Game.started) { clearInterval(iv); return; } this.refresh(); }, 1000);
  },
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Launcher.init()); else Launcher.init();
