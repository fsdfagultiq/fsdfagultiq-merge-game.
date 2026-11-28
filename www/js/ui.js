/* DOM UI: HUD, evolution strip, thumb bar, modals (shop/stall/themes, daily, album, settings, pause, game over), ads & IAP glue. */
(function (N) {
  'use strict';
  const $ = id => document.getElementById(id);
  const D = () => N.Save.data;
  const P = () => window.Platform;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const reward = r => [r.coins && `<span class="rw"><i class="coin"></i>${fmt(r.coins)}</span>`, r.gems && `<span class="rw"><i class="gem"></i>${fmt(r.gems)}</span>`,
    r.wild && `<span class="rw"><img src="${UI.urls.wild}" alt="">×${r.wild}</span>`].filter(Boolean).join('');

  const UI = N.UI = {
    urls: {}, scene: null, modal: null, closedAt: 0, toastT: 0, toastT2: 0, feverT: 0, discT: 0, overOpen: false,

    sceneReady(scene) {
      this.scene = scene;
      this.buildStrip();
      $('spiceImg').src = this.urls.wild;
      $('btnToss').onclick = () => this.onToss();
      $('btnSwap').onclick = () => this.onBoost('swap');
      $('btnEat').onclick = () => this.onBoost('eat');
      const guard = fn => () => { if (!this.modal && !this.overOpen) fn(); };
      $('btnShop').onclick = guard(() => this.shop('shop'));
      $('btnGear').onclick = guard(() => this.settings());
      $('btnDaily').onclick = guard(() => this.daily());
      $('strip').onclick = guard(() => this.album());
      $('modeBtn').onclick = guard(() => this.modes());
      $('rankChip').onclick = guard(() => this.profile());
      document.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); this.onBack(); } });
      $('spiceBtn').onclick = () => { if (scene.useSpice()) { N.Sfx.click(); this.toast('Golden Spice loaded. It upgrades any dish it touches.'); } };
      $('ui').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { b.blur(); } });
      N.Meta.onChange(() => this.refresh());
      if (!D().onboarded) $('hint').hidden = false;
      this.refresh();
      setTimeout(() => this.launchPrompts(), 600);
    },

    /* ---------- HUD */
    buildStrip() {
      const s = $('strip'); s.innerHTML = '';
      for (let t = 1; t <= 11; t++) { const i = document.createElement('i'); i.dataset.t = t; i.innerHTML = `<img src="${this.urls['food' + t]}" alt="">`; s.appendChild(i); }
    },
    refresh() {
      const s = this.scene; if (!s || s.score == null) return;
      const d = D();
      $('score').textContent = fmt(s.score);
      const ref = s.bestRef ? s.bestRef() : d.best;
      $('bestLbl').textContent = s.mode === 'daily' ? 'TODAY' : s.mode === 'rush' ? 'RUSH BEST' : 'BEST';
      $('best').textContent = fmt(Math.max(ref, s.score));
      const bar = $('bestBar'), beat = ref > 0 && s.score > ref;
      bar.firstElementChild.style.width = (ref > 0 ? Math.min(100, (s.score / ref) * 100) : 0) + '%';
      bar.classList.toggle('beat', beat); $('bestRow').classList.toggle('beat', beat);
      $('rankName').textContent = N.Meta.rank().name;
      $('strip').hidden = s.mode !== 'classic'; $('orders').hidden = s.mode !== 'rush'; $('medalRow').hidden = s.mode !== 'daily';
      if (s.mode === 'daily') this.renderMedals(s);
      if (s.mode !== 'rush') { $('modeName').textContent = N.MODES[s.mode].short; $('modeBtn').classList.remove('hurry'); }
      $('coins').textContent = fmt(d.coins);
      $('gems').textContent = fmt(d.gems);
      if (s.next) { const src = this.urls[s.keyOf(s.next)]; if ($('nextImg').getAttribute('src') !== src) $('nextImg').src = src; $('nextIce').hidden = !s.next.frozen; }
      $('spiceCount').textContent = '×' + d.wildBank;
      $('spiceBtn').disabled = d.wildBank <= 0 || s.state !== 'play' || !!(s.current && s.current.wild);
      $('tagToss').textContent = s.tossFree > 0 ? `${s.tossFree} FREE` : 'AD'; $('tagToss').className = 'tag' + (s.tossFree > 0 ? ' free' : '');
      $('tagSwap').textContent = s.swapFree > 0 ? `${s.swapFree} FREE` : 'AD · 30'; $('tagSwap').className = 'tag ' + (s.swapFree > 0 ? 'free' : 'gemtag');
      $('tagEat').textContent = 'AD · 50';
      const canUp = N.UPGRADES.some(u => { const c = N.Meta.upgradeCost(u.id); return c != null && d.coins >= c; });
      $('tagShop').textContent = canUp ? 'UPGRADE' : (d.adsRemoved ? 'AD-FREE' : '');
      const n = N.Meta.claimableCount(); $('dailyBadge').textContent = n; $('dailyBadge').hidden = n === 0;
      for (const i of $('strip').children) { const t = +i.dataset.t; i.classList.toggle('found', !!d.discovered[t]); i.classList.toggle('top', t === s.runMaxTier); }
    },
    fever(mult) {
      const el = $('fever'); el.textContent = `WOK FEVER ×${mult}`; el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
      clearTimeout(this.feverT); this.feverT = setTimeout(() => { el.hidden = true; }, this.scene ? this.scene.fx.comboWindow : 1500);
    },
    toast(msg) {
      const el = $('toast'); el.textContent = msg; el.hidden = false; el.style.opacity = 1; clearTimeout(this.toastT); clearTimeout(this.toastT2);
      this.toastT = setTimeout(() => { el.style.opacity = 0; this.toastT2 = setTimeout(() => { el.hidden = true; }, 260); }, 2400);
    },
    firstDrop() {
      if (D().onboarded) return;
      D().onboarded = true; N.Save.save();
      const h = $('hint'); h.classList.add('out'); setTimeout(() => { h.hidden = true; }, 500);
    },

    /* ---------- per-mode HUD pieces (called ~5×/s while playing) */
    tick(s) {
      if (s.mode !== 'rush') return;
      const sec = Math.max(0, Math.ceil(s.rushLeft / 1000)), btn = $('modeBtn');
      $('modeName').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      btn.classList.toggle('hurry', sec <= 10);
      const box = $('orders'), ids = s.orders.map(o => o.id).join(',');
      if (box.dataset.ids !== ids) {
        box.dataset.ids = ids;
        box.innerHTML = s.orders.length ? s.orders.map(o => `<div class="order" data-id="${o.id}"><i class="ring"><img src="${this.urls['food' + o.tier]}" alt=""></i><span><b>${esc(N.TIERS[o.tier].name)}</b><em>+${o.coins}<i class="coin"></i></em></span></div>`).join('')
          : '<p class="wait">Orders coming…</p>';
      }
      for (const o of s.orders) {
        const el = box.querySelector(`[data-id="${o.id}"]`); if (!el) continue;
        const p = Math.max(0, o.left / o.ttl); el.style.setProperty('--p', p.toFixed(3)); el.classList.toggle('late', p < 0.3);
      }
    },
    renderMedals(s) {
      const box = $('medalRow'), sp = N.Meta.special();
      const html = N.MEDALS.slice(1).map((m, i) => `<span class="mchip m${i + 1}${Math.max(s.score, sp.best) >= m.score ? ' got' : ''}"><i class="medal"></i>${fmt(m.score / 1000)}k</span>`).join('')
        + `<span class="mstreak" title="Medal streak">${sp.streak}d</span>`;
      if (box.innerHTML !== html) box.innerHTML = html;
    },
    flash() { const w = $('wrap'); w.classList.remove('flash'); void w.offsetWidth; w.classList.add('flash'); },

    /* ---------- sharing */
    async shareMoment(kind, data) {
      this.showOver('<div class="spin"></div><p>Plating your Flex Card…</p>');
      await new Promise(r => setTimeout(r, 30));
      let res = 'failed';
      try { res = await N.Share.share(kind, data); } catch (e) {}
      this.hideOver();
      this.toast({ shared: 'Shared! Thanks for spreading the feast.', downloaded: 'Card saved to your downloads.', cancelled: 'Share cancelled.', failed: "Couldn't share right now. Try again in a moment." }[res] || 'Done.');
      return res;
    },

    /* ---------- modes */
    modes() {
      const d = D(), sp = N.Meta.special(), s = this.scene;
      const medalName = sp.medal ? N.MEDALS[sp.medal].name : 'No medal yet';
      const card = (k, art, stat) => `<div class="item mode${s.mode === k ? ' on' : ''}"><div class="mart">${art}</div><div><h3>${esc(N.MODES[k].name)}</h3><span>${esc(N.MODES[k].blurb)}</span><em>${stat}</em></div>
        <button type="button" class="btn primary play" data-mode="${k}">Play</button></div>`;
      const html = `<div class="list">
        ${card('classic', `<img src="${this.urls.food7}" alt="">`, `Best ${fmt(d.best)}`)}
        ${card('rush', `<img src="${this.urls.food5}" alt=""><b class="badge">90s</b>`, `Best ${fmt(d.bestRush)}`)}
        ${card('daily', `<i class="medal big m${sp.medal || 0}"></i>`, `Today: ${fmt(sp.best)} · ${medalName} · streak ${sp.streak} day${sp.streak === 1 ? '' : 's'}`)}
      </div>${s.state === 'play' && s.score > 0 ? '<p class="fine">Starting a mode ends the current run. Coins you earned are kept.</p>' : ''}`;
      const el = this.open({ title: 'Choose a mode', html, cls: 'wide' });
      el.querySelectorAll('.play').forEach(b => { b.onclick = () => {
        N.Sfx.click(); this.close();
        const sc = this.scene; if (sc.state === 'play' && sc.score > 0) sc.recordResult();   // keep the abandoned run's best / Daily medal
        sc.newRun(b.dataset.mode); this.toast(`${N.MODES[b.dataset.mode].name}: go!`); }; });
    },

    /* ---------- Chef Rank / profile */
    profile() {
      const d = D(), r = N.Meta.rank(), sp = N.Meta.special(), st = d.stats;
      const stat = (k, v) => `<div><small>${k}</small><strong>${v}</strong></div>`;
      this.open({ title: 'Chef Profile', cls: 'wide', html: `
        <div class="rankcard"><i class="star big"></i><div><h3>${esc(r.name)}</h3>
          <div class="bar"><i style="width:${(r.pct * 100).toFixed(1)}%"></i></div>
          <span>${r.next ? `${fmt(r.total)} / ${fmt(r.next.at)} lifetime points to <b>${esc(r.next.name)}</b>` : `${fmt(r.total)} lifetime points. Top rank reached!`}</span></div></div>
        <div class="stats six">${stat('GAMES', fmt(st.games))}${stat('CLASSIC BEST', fmt(d.best))}${stat('RUSH BEST', fmt(d.bestRush))}
          ${stat('BEST CHAIN', 'x' + st.bestChain)}${stat('ORDERS FILLED', fmt(st.ordersFilled))}${stat('DISHES', d.discovered.filter(Boolean).length + '/11')}</div>
        <h4>Daily Special medals</h4>
        <div class="medals"><span><i class="medal m3"></i>${d.medalTotals.gold}</span><span><i class="medal m2"></i>${d.medalTotals.silver}</span><span><i class="medal m1"></i>${d.medalTotals.bronze}</span>
          <span>Streak <b>${sp.streak}</b> (best ${d.medalStreak.best})</span></div>
        <div class="ranks">${N.RANKS.map((x, i) => `<span class="${i <= r.index ? 'on' : ''}">${esc(x.name)}</span>`).join('')}</div>` });
    },

    /* ---------- non-blocking discovery card */
    discovery(tier, gems) {
      const t = N.TIERS[tier], el = $('disc');
      el.innerHTML = `<img src="${this.urls['food' + tier]}" alt=""><div><b>NEW DISH DISCOVERED!</b><span>${esc(t.name)} · <i class="gem"></i> +${gems}</span></div>
        <div class="discbtns"><button type="button" class="mini" id="discAd">Watch Ad ×2</button><button type="button" class="mini share" id="discShare" aria-label="Share this dish">Share</button></div>`;
      this.grantDisc = gems; N.Meta.grant({ gems });
      el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
      N.Sfx.chime(); N.Haptics.fire('success');
      $('discAd').onclick = async () => {
        const btn = $('discAd'); btn.disabled = true; clearTimeout(this.discT);
        if (await this.rewarded('discovery_2x')) { N.Meta.grant({ gems }); btn.textContent = `+${gems} more!`; this.toast(`Doubled: +${gems} more gems.`); }
        else btn.disabled = false;
        this.discT = setTimeout(() => this.hideDisc(), 2200);
      };
      $('discShare').onclick = async () => { clearTimeout(this.discT); await this.shareMoment('dish', { tier }); this.discT = setTimeout(() => this.hideDisc(), 1500); };
      clearTimeout(this.discT); this.discT = setTimeout(() => this.hideDisc(), 6000);
      this.refresh();
    },
    hideDisc() { const el = $('disc'); el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, 300); },

    /* ---------- modal system */
    open({ title, text = '', html = '', actions = [], closable = true, onBack = null, cls = '' }) {
      this.modal = { closable, onBack };
      if (this.scene) this.scene.setPause('modal', true);
      const root = $('sheet'); root.innerHTML = '';
      const card = document.createElement('div'); card.className = 'card ' + cls; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', title);
      card.innerHTML = `${closable ? '<button type="button" class="x" aria-label="Close">×</button>' : ''}<h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${html}`;
      if (actions.length) {
        const acts = document.createElement('div'); acts.className = 'acts';
        actions.forEach((a, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + (a.kind || 'ghost'); b.id = a.id || ('act' + i);
          b.innerHTML = a.label; b.disabled = !!a.disabled; b.onclick = () => { if (!b.disabled) { N.Sfx.click(); a.onClick(); } }; acts.appendChild(b); });
        card.appendChild(acts);
      }
      if (closable) card.querySelector('.x').onclick = () => this.close();
      root.appendChild(card); root.hidden = false;
      this.setInert();
      const first = card.querySelector('.acts button:not(:disabled), button:not(.x):not(:disabled)'); if (first) first.focus({ preventScroll: true });
      return card;
    },
    setInert() {                                   // keep HUD/bar out of reach (taps, keyboard, TalkBack) while a modal or overlay is up
      const on = !!(this.modal || this.overOpen);
      for (const id of ['hud', 'stripRow', 'bar']) { const el = $(id); el.inert = on; if (on) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); }
      $('sheet').inert = this.overOpen;
    },
    close() {
      this.closedAt = performance.now();
      $('sheet').hidden = true; $('sheet').innerHTML = ''; this.modal = null;
      if (this.scene) this.scene.setPause('modal', false);
      this.setInert();
      this.refresh();
      if (this.scene && this.scene.state === 'over' && !this.overOpen && !this.inEndFlow) this.gameOver({ isBest: false });   // safety net: a finished run always shows its game-over card
    },
    showOver(html) { const o = $('over'); o.innerHTML = `<div class="card small" role="dialog" aria-modal="true" aria-live="polite">${html}</div>`; o.hidden = false; this.overOpen = true; if (this.scene) this.scene.setPause('over', true); this.setInert(); const b = o.querySelector('button'); if (b) b.focus({ preventScroll: true }); },
    hideOver() { const o = $('over'); o.hidden = true; o.innerHTML = ''; this.overOpen = false; this.closedAt = performance.now(); if (this.scene) this.scene.setPause('over', false); this.setInert(); },

    /* ---------- ads (real AdMob via Platform on native, mock overlay on web) */
    async rewarded(placement) {
      this.showOver('<div class="spin"></div><p>Loading ad…</p>');
      let ok = false;
      try { ok = await P().showRewarded(placement); } catch (e) { ok = false; }
      this.hideOver();
      if (!ok) this.toast('No reward this time. The ad was closed early or none was available.');
      return ok;
    },
    async interstitial(placement) {
      this.showOver('<div class="spin"></div><p>One moment…</p>');
      try { await P().showInterstitial(placement); } catch (e) {}
      this.hideOver();
    },
    mockAd(kind) {
      return new Promise(res => {
        const rewardedAd = kind === 'rewarded';
        this.showOver(`<h2>${rewardedAd ? 'Rewarded ad' : 'Ad break'}</h2><div class="adbox">${rewardedAd ? 'Your reward is cooking…' : 'Thanks for playing! Back in a moment.'}<br><small>Simulated ad · 1 second</small></div><div class="adbar"><i></i></div>`);
        setTimeout(() => res(true), 1000);
      });
    },
    mockPurchase(id) {
      return new Promise(res => {
        const pr = N.PRODUCTS[id]; if (!pr) return res(false);
        this.showOver(`<h2>Confirm purchase</h2><p>${esc(pr.name)} for ${esc(this.price(id))}. Test mode: nothing is charged.</p>
          <div class="acts"><button type="button" class="btn primary" id="mpBuy">Buy for ${esc(this.price(id))}</button><button type="button" class="btn ghost" id="mpCancel">Cancel</button></div>`);
        $('mpCancel').onclick = () => res(false);
        $('mpBuy').onclick = () => {
          this.showOver('<h2>Processing…</h2><div class="adbar"><i></i></div>');
          setTimeout(() => { N.Receipts.add(id); res(true); }, 700);
        };
      });
    },
    price(id) { try { return P().getPrice(id) || N.PRODUCTS[id].fallbackPrice; } catch (e) { return N.PRODUCTS[id].fallbackPrice; } },
    async buy(id) {
      this.showOver('<div class="spin"></div><p>Connecting to the store…</p>');
      let ok = false;
      try { ok = await P().purchase(id); } catch (e) { ok = false; }
      this.hideOver();
      if (ok === true) { this.grantProduct(id); N.Sfx.chime(); return true; }
      if (ok === 'delivered') { N.Sfx.chime(); return true; }
      if (ok === 'pending') { this.toast('Payment pending. Your items will arrive automatically once it completes.'); return false; }
      this.toast('Purchase not completed. You were not charged.');
      return false;
    },
    grantProduct(id) {
      const d = D();
      if (id === 'remove_ads_pack') { d.adsRemoved = true; this.toast('Ads removed. Coins now count double.'); }
      if (id === 'starter_gems') { N.Meta.grant({ gems: 500, wild: 3 }); this.toast('Added 500 gems and 3 Golden Spice wildcards.'); }
      if (id === 'starter_bundle' && d.starterBundleBought) { this.toast('Starter Bundle is already yours.'); }
      else if (id === 'starter_bundle') { d.starterBundleBought = true; d.adFreeUntil = Math.max(d.adFreeUntil, Date.now() + 3 * 864e5); N.Meta.grant({ gems: 500, wild: 3 }); this.toast('Starter Bundle added: 500 gems, 3 wildcards, 3 ad-free days.'); }
      N.Save.save(); this.refresh();
    },
    deliver(id) {                                  // purchase completed outside the buy flow (pending payment cleared, or app restarted)
      const d = D();
      if (id === 'remove_ads_pack' && d.adsRemoved) return;
      if (id === 'starter_bundle' && d.starterBundleBought) return;
      this.grantProduct(id); N.Sfx.chime();
    },
    async restore() {
      this.showOver('<div class="spin"></div><p>Restoring purchases…</p>');
      let ids = [];
      try { ids = await P().restore(); } catch (e) { ids = null; }
      this.hideOver();
      if (ids === null) { this.toast('Could not reach the store. Check your connection and try again.'); return; }
      const d = D(); const got = [];
      if (ids.includes('remove_ads_pack')) { if (!d.adsRemoved) got.push('Remove Ads + 2x Coins'); d.adsRemoved = true; }
      if (ids.includes('starter_bundle')) { d.starterBundleBought = true; }
      N.Save.save(); this.refresh();
      this.toast(got.length ? `Restored: ${got.join(', ')}.` : (ids.includes('remove_ads_pack') ? 'Remove Ads + 2x Coins is already active.' : 'No previous purchases found to restore.'));
    },

    /* ---------- thumb bar */
    busy() { const s = this.scene; return !s || s.state !== 'play' || this.modal || this.overOpen; },
    async onToss() {
      const s = this.scene; if (this.busy()) return;
      if (s.tossFree > 0) { s.tossFree--; s.toss(); this.refresh(); return; }
      if (await this.rewarded('booster_toss')) s.toss();
    },
    onBoost(which) {
      const s = this.scene; if (this.busy()) return;
      if (which === 'swap' && s.current && s.current.wild) { this.toast('You are holding a Golden Spice. Drop it first.'); return; }
      if (which === 'swap' && s.swapFree > 0) { s.swapFree--; s.swap(); return; }
      const cost = which === 'swap' ? 30 : 50, act = which === 'swap' ? () => s.swap() : () => s.eatSmall();
      this.open({
        title: which === 'swap' ? 'Swap piece' : 'Eat small',
        text: which === 'swap' ? 'Reroll the dish in your hand for a different one.' : 'Gobble every Boba Pearl and Edamame in the steamer.',
        actions: [
          { label: 'Watch ad', kind: 'primary', onClick: async () => { this.close(); if (await this.rewarded('booster_' + which)) act(); } },
          { label: `Use ${cost} gems <small>(you have ${fmt(D().gems)})</small>`, kind: 'jade', disabled: D().gems < cost,
            onClick: () => { D().gems -= cost; N.Save.save(); this.close(); act(); } },
        ] });
    },

    /* ---------- shop / stall / themes */
    shop(tab = 'shop') {
      const d = D();
      const tabs = `<div class="tabs" role="tablist">${[['shop', 'Shop'], ['stall', 'Stall'], ['themes', 'Themes']].map(([k, l]) =>
        `<button type="button" role="tab" class="tab${k === tab ? ' on' : ''}" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div>`;
      const wallet = `<div class="walletline"><span><i class="coin"></i>${fmt(d.coins)}</span><span><i class="gem"></i>${fmt(d.gems)}</span><span><img src="${this.urls.wild}" alt="">×${d.wildBank}</span></div>`;
      let body = '';
      if (tab === 'shop') {
        const item = (id, owned) => `<div class="item"><div><h3>${esc(N.PRODUCTS[id].name)}</h3><span>${esc(N.PRODUCTS[id].desc)}</span></div>
          <button type="button" class="btn ${owned ? 'ghost' : 'primary'} buy" data-id="${id}" ${owned ? 'disabled' : ''}>${owned ? 'Owned' : esc(this.price(id))}</button></div>`;
        body = (d.starterBundleBought ? '' : item('starter_bundle', false)) + item('remove_ads_pack', d.adsRemoved) + item('starter_gems', false) +
          `<button type="button" class="btn jade" id="restoreBtn">Restore Purchases</button>` +
          `<p class="fine">${(window.STORE_CONFIG && window.STORE_CONFIG.USE_MOCK_IAP !== false) ? 'Test mode: purchases are simulated. Nothing is charged.' : 'Payments are handled by Google Play.'}</p>`;
      } else if (tab === 'stall') {
        body = '<div class="list">' + N.UPGRADES.map(u => {
          const lv = N.Meta.upgradeLevel(u.id), cost = N.Meta.upgradeCost(u.id);
          const pips = Array.from({ length: 5 }, (_, i) => `<b class="${i < lv ? 'on' : ''}"></b>`).join('');
          return `<div class="item up"><div><h3>${esc(u.name)} <small>Lv ${lv}/5</small></h3><span class="pips">${pips}</span>
            <span>${esc(u.effect(lv))}${cost != null ? `<br><em>Next: ${esc(u.next(lv))}</em>` : ''}</span></div>
            ${cost == null ? '<button type="button" class="btn ghost" disabled>MAX</button>' :
              `<button type="button" class="btn primary upg" data-id="${u.id}" ${d.coins < cost ? 'disabled' : ''}><i class="coin"></i>${fmt(cost)}</button>`}</div>`;
        }).join('') + '</div>';
      } else {
        body = '<div class="list">' + N.THEME_ORDER.map(k => {
          const th = N.THEMES[k], owned = d.themes.owned.includes(k), active = d.themes.active === k;
          return `<div class="item theme"><i class="swatch sw-${k}"></i><div><h3>${esc(th.name)}</h3><span>${esc(th.blurb)}</span></div>
            <div class="col">${owned ? `<button type="button" class="btn ${active ? 'ghost' : 'jade'} use" data-k="${k}" ${active ? 'disabled' : ''}>${active ? 'In use' : 'Use'}</button>` :
              `<button type="button" class="btn primary bt" data-k="${k}" data-c="coins" ${d.coins < th.coins ? 'disabled' : ''}><i class="coin"></i>${fmt(th.coins)}</button>
               <button type="button" class="btn jade bt" data-k="${k}" data-c="gems" ${d.gems < th.gems ? 'disabled' : ''}><i class="gem"></i>${fmt(th.gems)}</button>`}</div></div>`;
        }).join('') + '</div>';
      }
      const card = this.open({ title: 'Night Market', html: tabs + wallet + body, cls: 'wide' });
      card.querySelectorAll('.tab').forEach(b => { b.onclick = () => { N.Sfx.click(); this.shop(b.dataset.tab); }; });
      card.querySelectorAll('.buy').forEach(b => { b.onclick = async () => { await this.buy(b.dataset.id); this.shop('shop'); }; });
      const rb = card.querySelector('#restoreBtn'); if (rb) rb.onclick = async () => { await this.restore(); this.shop('shop'); };
      card.querySelectorAll('.upg').forEach(b => { b.onclick = () => {
        if (N.Meta.buyUpgrade(b.dataset.id)) { N.Sfx.chime(); N.Haptics.fire('success'); this.toast(`${N.UPGRADES.find(u => u.id === b.dataset.id).name} upgraded! Applies from your next run.`); }
        this.shop('stall'); }; });
      card.querySelectorAll('.bt').forEach(b => { b.onclick = () => { if (N.Meta.buyTheme(b.dataset.k, b.dataset.c)) { this.scene.applyTheme(b.dataset.k); this.applyThemeCss(); N.Sfx.chime(); } this.shop('themes'); }; });
      card.querySelectorAll('.use').forEach(b => { b.onclick = () => { if (N.Meta.setTheme(b.dataset.k)) { this.scene.applyTheme(b.dataset.k); this.applyThemeCss(); } this.shop('themes'); }; });
    },
    applyThemeCss() { $('wrap').dataset.theme = D().themes.active; },

    /* ---------- daily: 7-day streak + 3 missions */
    daily() {
      const st = N.Meta.streak();
      const cells = N.STREAK.map((r, i) => {
        const claimed = i < st.done, today = st.claimable && i === st.done;
        return `<div class="day${claimed ? ' got' : ''}${today ? ' today' : ''}"><small>DAY ${i + 1}</small><div class="rws">${reward(r)}</div>${claimed ? '<em>✓</em>' : ''}</div>`;
      }).join('');
      const ms = N.Meta.missions().map(m => {
        const done = m.progress >= m.def.goal, pct = Math.min(100, (m.progress / m.def.goal) * 100);
        const prog = m.def.type === 'tier' ? (done ? 'Done' : 'Not yet') : `${fmt(m.progress)} / ${fmt(m.def.goal)}`;
        return `<div class="item mission"><div><h3>${esc(m.def.text)}</h3><div class="bar"><i style="width:${pct}%"></i></div><span>${prog} · ${reward({ gems: m.def.gems, coins: m.def.coins })}</span></div>
          <button type="button" class="btn ${m.claimed ? 'ghost' : 'primary'} claim" data-id="${m.id}" ${m.claimed || !done ? 'disabled' : ''}>${m.claimed ? 'Claimed' : 'Claim'}</button></div>`;
      }).join('');
      const card = this.open({ title: 'Daily Rewards',
        html: `<div class="streak">${cells}</div>
          <button type="button" class="btn primary" id="claimStreak" ${st.claimable ? '' : 'disabled'}>${st.claimable ? `Claim Day ${st.done + 1}` : 'Come back tomorrow'}</button>
          <h4>Today's missions</h4><div class="list">${ms}</div><p class="fine">New missions every day at midnight.</p>`, cls: 'wide' });
      card.querySelector('#claimStreak').onclick = () => { const r = N.Meta.claimStreak(); if (r) { N.Sfx.chime(); N.Haptics.fire('success'); this.toast(`Day ${r.idx + 1} reward collected!`); } this.daily(); };
      card.querySelectorAll('.claim').forEach(b => { b.onclick = () => { const def = N.Meta.claimMission(b.dataset.id); if (def) { N.Sfx.chime(); this.toast(`+${def.gems} gems, +${def.coins} coins`); } this.daily(); }; });
    },
    launchPrompts() {
      if (this.modal || this.overOpen) return;
      if (N.Meta.shouldPromptStreak()) { N.Meta.markStreakPrompted(); this.daily(); }
    },

    /* ---------- discovery album */
    album() {
      const d = D(), found = d.discovered.filter(Boolean).length;
      const grid = N.TIERS.slice(1).map((t, i) => {
        const tier = i + 1, ok = d.discovered[tier];
        return `<div class="dish${ok ? '' : ' unk'}"><div class="pic"><img src="${this.urls['food' + tier]}" alt="">${ok ? '' : '<b>?</b>'}</div>
          <small>T${tier}</small><span>${ok ? esc(t.name) : '???'}</span>${!ok && N.DISCOVERY_GEMS[tier] ? `<em><i class="gem"></i>${N.DISCOVERY_GEMS[tier]}</em>` : ''}</div>`;
      }).join('');
      this.open({ title: 'Dish Album', text: `${found} of 11 dishes discovered. Merge two identical dishes to cook the next one.`, html: `<div class="album">${grid}</div>`, cls: 'wide' });
    },

    /* ---------- settings / pause / exit */
    settings() {
      const st = D().settings, row = (k, label) => `<div class="setrow"><span>${label}</span><button type="button" class="switch" role="switch" aria-checked="${st[k]}" data-k="${k}" aria-label="${label}"><i></i></button></div>`;
      let privacy = false; try { privacy = !!(P().privacyOptionsRequired && P().privacyOptionsRequired()); } catch (e) {}
      const card = this.open({ title: 'Settings',
        html: row('sfx', 'Sound effects') + row('music', 'Music') + row('haptics', 'Vibration') +
          `<div class="acts">${privacy ? '<button type="button" class="btn ghost" id="privBtn">Privacy choices</button>' : ''}
          <button type="button" class="btn ghost" id="howBtn">How to play</button>
          <button type="button" class="btn ghost" id="restoreBtn2">Restore Purchases</button></div>
          <p class="fine">Dim Sum Drop v${N.VERSION} · Fonts: Fredoka & Nunito (SIL OFL)</p>` });
      card.querySelectorAll('.switch').forEach(b => { b.onclick = () => {
        const k = b.dataset.k; st[k] = !st[k]; N.Save.save(); b.setAttribute('aria-checked', st[k]);
        N.Sfx.unlock(); N.Sfx.applySettings(); if (k === 'haptics' && st.haptics) N.Haptics.fire('light'); }; });
      const pb = card.querySelector('#privBtn'); if (pb) pb.onclick = async () => { try { await P().showPrivacyOptions(); } catch (e) {} };
      card.querySelector('#howBtn').onclick = () => this.howTo();
      card.querySelector('#restoreBtn2').onclick = () => this.restore();
    },
    howTo() {
      this.open({ title: 'How to play', html: `<ul class="how">
        <li>Drag to aim, release to drop a dish into the steamer.</li>
        <li>Two identical dishes merge into the next one, up to the Giant Hotpot.</li>
        <li>Merge again within 1.5s to build <b>Wok Fever</b> (up to ×5 score and coins).</li>
        <li><b>Golden Spice</b> upgrades any dish it touches.</li>
        <li><b>Frozen Dumplings</b> can't merge until a merge happens right next to them.</li>
        <li>If a dish stays above the red line, a 3-second kitchen timer starts. Clear it in time!</li></ul>`,
        actions: [{ label: 'Got it', kind: 'primary', onClick: () => this.close() }] });
    },
    pause() {
      if (this.modal || this.overOpen || !this.scene || this.scene.state !== 'play') return;
      const acts = [{ label: 'Resume', kind: 'primary', onClick: () => this.close() }, { label: 'Settings', kind: 'ghost', onClick: () => this.settings() }];
      if (P() && P().isNative) acts.push({ label: 'Exit game', kind: 'ghost', onClick: () => this.confirmExit() });
      this.open({ title: 'Paused', text: 'Your steamer is waiting.', actions: acts });
    },
    confirmExit() {
      this.open({ title: 'Leave the market?', text: 'Your current run will end. Coins and progress are saved.',
        actions: [{ label: 'Keep playing', kind: 'primary', onClick: () => this.close() },
          { label: 'Exit game', kind: 'ghost', onClick: () => { N.Save.save(); try { P().exitApp(); } catch (e) {} } }] });
    },
    onBack() {                                       // Android hardware back
      if (this.overOpen) return;
      if (this.modal) { if (this.modal.onBack) this.modal.onBack(); else if (this.modal.closable) this.close(); return; }
      if (this.scene && this.scene.state === 'play') this.pause();
    },

    /* ---------- game over flow */
    gameOver({ isBest, daily = null, reason }) {
      reason = reason || (this.scene && this.scene.endReason) || 'overflow';
      if (daily) this.lastDaily = daily; daily = daily || this.lastDaily;
      if (isBest) this.lastBest = true;
      const s = this.scene, d = D(), canRevive = !s.revived && reason === 'overflow', best = s.bestRef();
      const showMedal = s.mode === 'daily' && daily && daily.medal > 0, showBest = !!this.lastBest && s.score > 0;
      const acts = [];
      if (canRevive) acts.push({ id: 'reviveBtn', label: 'REVIVE (Watch Ad)', kind: 'primary', onClick: async () => {
        this.inEndFlow = true; this.close(); this.inEndFlow = false; if (await this.rewarded('revive')) { s.revive(); } else this.gameOver({ isBest: false }); } });
      if (!s.doubled && s.runCoins > 0) acts.push({ id: 'doubleBtn', label: `2x Coins (Watch Ad) <small>+${fmt(s.runCoins)}</small>`, kind: 'jade', onClick: async () => {
        this.inEndFlow = true; this.close(); this.inEndFlow = false; if (await this.rewarded('double_coins')) { s.doubled = true; this.justRewarded = true; N.Meta.grant({ coins: s.runCoins }); s.runCoins *= 2; this.toast('Coins doubled!'); }
        this.gameOver({ isBest: false }); } });
      if (showMedal) acts.push({ id: 'shareBtn', label: 'Share my medal', kind: 'jade', onClick: () => this.shareMoment('medal', { medal: daily.medal, score: Math.max(s.score, N.Meta.special().best), streak: daily.streak }) });
      else if (showBest) acts.push({ id: 'shareBtn', label: 'Share my score', kind: 'jade', onClick: () => this.shareMoment('best', { score: s.score, mode: s.mode }) });
      acts.push({ id: 'againBtn', label: 'Play again', kind: canRevive ? 'ghost' : 'primary', onClick: () => this.endRun() });
      acts.push({ id: 'modeBtn2', label: 'Change mode', kind: 'ghost', onClick: () => { this.endRun(true); } });
      const title = reason === 'time' ? "Time's up!" : (isBest || this.lastBest) ? 'New best feast!' : 'The steamer overflowed!';
      const sub = reason === 'time' ? `You filled ${s.runOrders} order${s.runOrders === 1 ? '' : 's'}.`
        : canRevive ? 'Watch an ad to clear the top 30% of dishes and keep cooking. You can revive once per run.' : 'Your stall is closing for the night.';
      const medalHtml = showMedal ? `<div class="medalwin"><i class="medal big m${daily.medal}"></i><div><b>${esc(N.MEDALS[daily.medal].name)}</b>
          <span>${daily.improved ? `New today! +${fmt(daily.reward.coins)} coins${daily.reward.gems ? `, +${daily.reward.gems} gems` : ''}` : 'Your best medal today'} · streak ${daily.streak}</span></div></div>`
        : (daily && daily.stale) ? '<p class="fine">This Daily Special started yesterday, so it can\'t earn today\'s medal. Start a new Daily run for today\'s drops.</p>'
        : (s.mode === 'daily' ? `<p class="fine">Reach ${fmt(N.MEDALS[1].score)} for Bronze, ${fmt(N.MEDALS[2].score)} for Silver, ${fmt(N.MEDALS[3].score)} for Gold.</p>` : '');
      if (showMedal && daily.improved) { N.Sfx.medal(); daily.improved = false; }
      this.open({ title, closable: false, onBack: () => {}, text: sub,
        html: `<div class="stats"><div><small>SCORE</small><strong>${fmt(s.score)}</strong></div><div><small>${s.mode === 'daily' ? 'TODAY' : 'BEST'}</small><strong>${fmt(Math.max(best, s.score))}</strong></div><div><small>COINS</small><strong>+${fmt(s.runCoins)}</strong></div></div>
          ${medalHtml}${s.fx.runBonusCoins ? `<p class="fine">Includes +${s.fx.runBonusCoins} Golden Ladle bonus.</p>` : ''}`,
        actions: acts });
    },
    async endRun(chooseMode = false) {
      const d = D(), s = this.scene;
      this.lastDaily = null; this.lastBest = false;
      d.runs++; d.declines++; N.Save.save();
      this.inEndFlow = true; this.close(); this.inEndFlow = false;
      const offer = d.runs === 3 && !d.starterBundleBought && !d.starterOfferShown;
      const adDue = d.runs >= 2 && d.declines % 2 === 0 && !d.adsRemoved && Date.now() > d.adFreeUntil && !this.justRewarded;   // never on run #1
      this.justRewarded = false;
      if (offer) { d.starterOfferShown = true; N.Save.save(); s.newRun(); this.starterOffer(); return; }
      if (adDue) await this.interstitial('game_over');
      s.newRun();
      if (chooseMode) this.modes();
    },
    starterOffer() {
      this.open({ title: 'Starter Bundle', cls: 'offer',
        html: `<div class="ribbon">ONE-TIME OFFER</div><ul class="perks"><li><i class="gem"></i><b>500 Gems</b></li><li><img src="${this.urls.wild}" alt=""><b>3 Golden Spice wildcards</b></li><li><span class="noad">AD</span><b>3 days with no ad breaks</b></li></ul>`,
        actions: [{ label: `Get it for ${esc(this.price('starter_bundle'))}`, kind: 'primary', onClick: async () => { this.close(); await this.buy('starter_bundle'); } },
          { label: 'No thanks', kind: 'ghost', onClick: () => this.close() }] });
    },
  };
})(window.NMM);
