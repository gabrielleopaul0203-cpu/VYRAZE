/* =====================================================================
   shops-plus.js — commerces : menu d'achat v2, articles utiles, braquage de caisse
   - Menu d'achat : onglets par catégorie, quantité, effets lisibles, sac (inventaire) avec bouton « Manger »
   - Nouveaux articles (supérette) : pansement, trousse de soins
   - Braquage : arme en main, on tire sur la caisse d'un café / restaurant / supérette ouvert ;
     la caisse se vide en quelques secondes (il faut rester près d'elle), l'alarme prévient la police (2 étoiles),
     et le commerce ne peut plus être braqué avant un long délai (10 min de jeu).
   game.js n'est pas modifié.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof Life === 'undefined' || typeof Shop === 'undefined' || typeof Economy === 'undefined' || typeof Weapons === 'undefined' || typeof FOOD_ITEMS === 'undefined') return;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

  /* ---------------------------------------------------------------- 1. articles utiles */
  const EXTRA = [
    { id: 'bandage', name: 'Pansement', description: 'Referme les petites plaies', price: 3.5, category: 'Santé', model: 'pastry', image: '🩹', consumable: true, effects: { hp: 15 } },
    { id: 'medkit', name: 'Trousse de soins', description: 'Soins complets, à garder pour les gros ennuis', price: 18, category: 'Santé', model: 'pastry', image: '🧰', consumable: true, effects: { hp: 50 } },
  ];
  for (const f of EXTRA) if (!FOOD_BY_ID[f.id]) { FOOD_ITEMS.push(f); FOOD_BY_ID[f.id] = f; if (SHOP_TYPES.shop && !SHOP_TYPES.shop.items.includes(f.id)) SHOP_TYPES.shop.items.push(f.id); }

  /* ---------------------------------------------------------------- 2. menu d'achat v2 */
  const SP = { cat: null, qty: 1, ctx: null };
  const chips = (f) => {
    const e = f.effects || {}, out = [];
    if (e.hp) out.push('<i class="hp">+' + e.hp + ' vie</i>');
    if (e.hunger) out.push('<i class="fd">+' + e.hunger + ' faim</i>');
    if (e.buff && FOOD_BUFFS[e.buff]) out.push('<i class="bf">' + FOOD_BUFFS[e.buff].name + '</i>');
    return out.join('');
  };
  SP.build = function (body, G, shop, T) {
    const s = Career.s, open = Economy.open(shop.shopType, G.tod);
    body.className = 'sp-body';
    // état du joueur
    const st = el('div', 'sp-state');
    const hunger = Math.round(s.hunger === undefined ? 100 : s.hunger), hp = Math.round(Weapons.hp === undefined ? 100 : Weapons.hp);
    st.innerHTML = '<div class="sp-open ' + (open ? 'ok' : 'ko') + '">' + (open ? 'Ouvert' : 'Fermé') + ' · ' + (T.hours[1] - T.hours[0] >= 24 ? '24 h/24' : T.hours[0] + ' h – ' + (T.hours[1] % 24) + ' h') + '</div>' +
      '<div class="sp-meter"><label>Faim</label><span><u style="width:' + hunger + '%"></u></span><b>' + hunger + ' %</b></div>' +
      '<div class="sp-meter hp"><label>Vie</label><span><u style="width:' + hp + '%"></u></span><b>' + hp + '</b></div>';
    body.appendChild(st);
    if (!open) { body.appendChild(el('p', 'help', 'Ce commerce est fermé. Reviens pendant les heures d\'ouverture.')); }
    else {
      const cats = []; for (const id of shop.inventory) { const f = FOOD_BY_ID[id]; if (f && !cats.includes(f.category)) cats.push(f.category); }
      if (SP.cat && !cats.includes(SP.cat)) SP.cat = null;
      const bar = el('div', 'sp-bar');
      const tabs = el('div', 'sp-tabs');
      for (const c of [null].concat(cats)) { const b = el('button', 'sp-tab' + (SP.cat === c ? ' on' : ''), c || 'Tout'); b.onclick = () => { SP.cat = c; Shop.refresh(); }; tabs.appendChild(b); }
      const q = el('div', 'sp-qty', '<label>Quantité</label>');
      for (const n of [1, 2, 5]) { const b = el('button', 'sp-q' + (SP.qty === n ? ' on' : ''), '×' + n); b.onclick = () => { SP.qty = n; Shop.refresh(); }; q.appendChild(b); }
      bar.appendChild(tabs); bar.appendChild(q); body.appendChild(bar);
      const grid = el('div', 'sp-grid');
      for (const id of shop.inventory) {
        const f = FOOD_BY_ID[id]; if (!f || (SP.cat && f.category !== SP.cat)) continue;
        const have = s.food[id] || 0, total = Math.round(f.price * SP.qty * 100) / 100, can = Career.money >= total;
        const c = el('div', 'sp-card' + (can ? '' : ' poor'));
        c.innerHTML = '<div class="sp-ico">' + f.image + '</div><div class="sp-main"><b>' + f.name + '</b><span>' + f.description + '</span><div class="sp-chips">' + chips(f) + (have ? '<i class="bag">sac : ' + have + '</i>' : '') + '</div></div>' +
          '<div class="sp-buy"><em>' + fmtEur(total) + '</em></div>';
        const buy = c.querySelector('.sp-buy');
        const b1 = el('button', 'sp-b', 'Acheter'), b2 = el('button', 'sp-b alt', 'Sur place');
        b1.disabled = b2.disabled = !can;
        b1.onclick = () => { const r = Economy.purchase(shop, id, SP.qty, G.tod); UIHooks.toast(r.ok ? SP.qty + ' × ' + f.name + ' acheté' + (SP.qty > 1 ? 's' : '') + ' (dans ton sac)' : r.why); Shop.refresh(); };
        b2.onclick = () => { const r = Economy.purchase(shop, id, 1, G.tod); if (!r.ok) { UIHooks.toast(r.why); return; } Shop.close(); Life.consume(id); };
        buy.appendChild(b1); buy.appendChild(b2); grid.appendChild(c);
      }
      body.appendChild(grid);
    }
    // sac
    const bag = el('div', 'sp-bag'), have = Object.keys(s.food || {}).filter(k => s.food[k] > 0 && FOOD_BY_ID[k]);
    bag.appendChild(el('h4', '', 'Ton sac'));
    if (!have.length) bag.appendChild(el('p', 'help', 'Vide pour l\'instant. Ce que tu achètes arrive ici (touche I), et H mange le plus utile.'));
    else {
      const row = el('div', 'sp-bagrow');
      for (const k of have) {
        const f = FOOD_BY_ID[k], b = el('button', 'sp-item', '<span>' + f.image + '</span><b>' + f.name + '</b><i>×' + s.food[k] + '</i><u>Utiliser</u>');
        b.onclick = () => { if (Life.consume(k)) Shop.refresh(); else UIHooks.toast('Attends un instant…'); };
        row.appendChild(b);
      }
      bag.appendChild(row);
    }
    body.appendChild(bag);
  };
  Life.openShop = function (G, it) {
    const shop = Economy.shopOf(it); if (!shop || HEADLESS) return;
    const T = SHOP_TYPES[shop.shopType]; SP.ctx = { G, it, shop };
    Shop.open(shop.name, (body) => SP.build(body, G, shop, T));
    const root = document.getElementById('shop'); if (root) root.classList.add('sp2');
  };
  const _close = Shop.close;
  Shop.close = function () { const root = document.getElementById('shop'); if (root) root.classList.remove('sp2'); return _close.apply(this, arguments); };

  /* ---------------------------------------------------------------- 3. braquage de caisse */
  CRIMES.holdup = { star: 2, heat: 95 };
  const Rob = window.ShopRob = {
    cur: null, COOLDOWN: 600, DUR: 5.5,
    key(shop) { return shop.id; },
    left(shop) { const r = Career.s.robs && Career.s.robs[this.key(shop)]; if (r === undefined) return 0; return Math.max(0, this.COOLDOWN - (Life.now() - r)); },
    /* le commerce de l'intérieur courant, s'il peut être braqué (ouvert, avec une caisse) */
    target(G) {
      const it = G.interior; if (G.mode !== 'interior' || !it || !it.foodAt || !SHOP_TYPES[it.kind]) return null;
      const shop = Economy.shopOf(it); if (!shop) return null;
      return { it, shop, open: Economy.open(shop.shopType, G.tod), p: it.foodAt };
    },
    amount(shop) { const base = shop.shopType === 'shop' ? [450, 1200] : shop.shopType === 'resto' ? [300, 850] : [180, 560]; return Math.round(rnd(base[0], base[1]) * (1 + Math.min(20, Career.level || 1) * 0.03) / 5) * 5; },
    /* un tir vient de partir à l'intérieur : touche-t-il la caisse ? */
    shot(G) {
      const T = this.target(G); if (!T || this.cur) return;
      const cam = G.camera; cam.updateMatrixWorld(); const o = cam.position, d = cam.getWorldDirection(new THREE.Vector3());
      const C = new THREE.Vector3(T.p.x, 1.0, T.p.z), t = C.clone().sub(o).dot(d); if (t < 0.2 || t > 14) return;
      if (C.distanceTo(o.clone().addScaledVector(d, t)) > 0.62) return;
      // le comptoir est bas (la caisse est posée dessus) et les clients ne comptent pas : seuls les murs et grands meubles arrêtent le tir
      const view = Object.assign({}, T.it, { colliders: (T.it.colliders || []).filter(k => k.y1 === undefined || k.y1 > 1.35), npcs: [] });
      const wall = Weapons.castInterior(view, o, d, 40); if (wall && t > wall.t + 0.6) return;
      if (!T.open) { UIHooks.toast('Fermé : il n\'y a personne à braquer'); return; }
      const left = this.left(T.shop);
      if (left > 0) { UIHooks.toast('La caisse a déjà été vidée : reviens dans ' + Math.ceil(left / 60) + ' min'); return; }
      this.cur = { it: T.it, shop: T.shop, t: 0, amount: this.amount(T.shop), alarm: false, p: T.p };
      UIHooks.toast('Braquage ! Reste près de la caisse');
      if (typeof Sfx !== 'undefined' && Sfx.tick) Sfx.tick(0);
    },
    finish(G, ratio, why) {
      const c = this.cur; this.cur = null; this.hud(false);
      const gain = Math.round(c.amount * ratio / 5) * 5;
      if (ratio > 0.05) {
        Career.earn(gain, ratio >= 1 ? 30 : 0, 'Braquage');
        const S = Career.s; (S.robs || (S.robs = {}))[this.key(c.shop)] = Life.now(); Career.touch();
        UIHooks.toast(ratio >= 1 ? 'Caisse vidée : +' + fmtEur(gain) : 'Tu pars avec ' + fmtEur(gain) + ' seulement');
      }
      if (typeof Missions !== 'undefined') { /* le braquage ne compte pas pour les missions */ }
    },
    update(dt, G) {
      const c = this.cur;
      if (!c) { this.hint(G); return; }
      if (G.mode !== 'interior' || G.interior !== c.it) { this.finish(G, Math.min(0.5, c.t / this.DUR) * 0.8, 'fuite'); return; }
      if (Math.hypot(Foot.pos.x - c.p.x, Foot.pos.z - c.p.z) > 7) { this.finish(G, Math.min(0.5, c.t / this.DUR) * 0.8, 'loin'); UIHooks.toast('Tu t\'es trop éloigné de la caisse'); return; }
      if (!Weapons.cur) { this.finish(G, Math.min(0.5, c.t / this.DUR) * 0.8, 'range'); UIHooks.toast('Tu as rangé ton arme : le caissier reprend la caisse'); return; }
      c.t += dt;
      if (c.it.npcs) for (const q of c.it.npcs) if (!q.dead) { q.scared = 8; q.path = null; }
      if (!c.alarm && c.t > 2.2) {
        c.alarm = true; const door = G.exitDoor || G.focusPos();
        Wanted.report('holdup', true, { x: door.x, y: 0, z: door.z });
        UIHooks.toast('Alarme silencieuse : la police est prévenue');
      }
      this.hud(true, c.t / this.DUR, c);
      if (c.t >= this.DUR) this.finish(G, 1, 'ok');
    },
    hint(G) {
      let show = false;
      if (Weapons.cur && !(WEAPONS[Weapons.cur] && (WEAPONS[Weapons.cur].melee || WEAPONS[Weapons.cur].proj))) {
        const T = this.target(G); if (T && T.open && Math.hypot(Foot.pos.x - T.p.x, Foot.pos.z - T.p.z) < 5) show = this.left(T.shop) <= 0 ? true : 'cool';
      }
      this.hintEl(show);
    },
    hintEl(v) {
      if (HEADLESS || typeof document === 'undefined') return;
      let e = document.getElementById('rob-hint'); if (!e) { e = el('div'); e.id = 'rob-hint'; document.body.appendChild(e); }
      const txt = v === true ? (IS_TOUCH ? 'Tire sur la caisse pour braquer' : 'Tire sur la caisse pour braquer le commerce') : v === 'cool' ? 'Caisse vidée récemment' : '';
      if (e._t !== txt) { e._t = txt; e.textContent = txt; } e.classList.toggle('on', !!txt);
    },
    hud(on, k, c) {
      if (HEADLESS || typeof document === 'undefined') return;
      let e = document.getElementById('rob-hud');
      if (!e) { e = el('div', '', '<b>BRAQUAGE</b><span id="rob-n"></span><div><u id="rob-b"></u></div><small>Reste près de la caisse, arme en main</small>'); e.id = 'rob-hud'; document.body.appendChild(e); }
      e.classList.toggle('on', !!on); if (!on) return;
      document.getElementById('rob-n').textContent = c.shop.name + ' — la caisse se vide…';
      document.getElementById('rob-b').style.width = Math.round(clamp(k, 0, 1) * 100) + '%';
    },
  };
  const _wui = Weapons.updateInterior;
  Weapons.updateInterior = function (dt, G, fire, W, g, k) { const c0 = this.clip; const r = _wui.call(this, dt, G, fire, W, g, k); if (this.clip < c0) Rob.shot(G); return r; };
  const _wu = Weapons.update;
  Weapons.update = function (dt, G, fire, swap, aim) { const r = _wu.call(this, dt, G, fire, swap, aim); try { Rob.update(dt, G); } catch (e) { console.error(e); Rob.cur = null; } return r; };
})();
