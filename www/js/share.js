/* "Flex Card": a 1080×1350 summary image drawn with the game's own art, shared via Platform.shareImage. */
(function (N) {
  'use strict';
  const W = 1080, H = 1350;
  const MEDAL_COLORS = [null, ['#F2C29B', '#B36A2E'], ['#F4F6F8', '#8E99A4'], ['#FFE58A', '#C9952F']];
  const fmt = n => Math.round(n).toLocaleString('en-US');

  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
  function medal(c, x, y, r, level) {
    const [hi, lo] = MEDAL_COLORS[level];
    c.save();
    c.fillStyle = '#C1121F'; c.beginPath(); c.moveTo(x - r * 0.55, y - r * 1.9); c.lineTo(x - r * 0.15, y - r * 0.6); c.lineTo(x + r * 0.15, y - r * 0.6); c.lineTo(x + r * 0.55, y - r * 1.9); c.closePath(); c.fill();
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); g.addColorStop(0, hi); g.addColorStop(1, lo);
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = g; c.fill(); c.lineWidth = r * 0.1; c.strokeStyle = '#3B1F14'; c.stroke();
    c.beginPath(); c.arc(x, y, r * 0.7, 0, Math.PI * 2); c.lineWidth = r * 0.05; c.strokeStyle = 'rgba(59,31,20,.35)'; c.stroke();
    c.fillStyle = '#3B1F14'; c.font = `700 ${Math.round(r * 0.8)}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', x, y + r * 0.04);
    c.restore();
  }

  /** opts: { kind: 'best'|'dish'|'medal', headline, big, sub, tier?, medal?, mode? } → canvas */
  function render(opts) {
    const cv = N.Art.mkCanvas(W, H), c = cv.getContext('2d'), th = N.THEMES[N.Save.data.themes.active] || N.THEMES.wood;
    c.drawImage(N.Art.bgCanvas(th), 0, 0, W, H);
    const shade = c.createLinearGradient(0, 0, 0, H); shade.addColorStop(0, 'rgba(0,0,0,.15)'); shade.addColorStop(1, 'rgba(0,0,0,.55)'); c.fillStyle = shade; c.fillRect(0, 0, W, H);
    // gold steamer frame
    c.lineWidth = 28; c.strokeStyle = th.rim; roundRect(c, 34, 34, W - 68, H - 68, 56); c.stroke();
    c.lineWidth = 6; c.strokeStyle = th.rimEdge; roundRect(c, 20, 20, W - 40, H - 40, 66); c.stroke(); roundRect(c, 48, 48, W - 96, H - 96, 44); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    const txt = (s, y, size, fill, stroke = '#1A0C0E', sw = size * 0.16) => { c.font = `700 ${size}px Fredoka, Nunito, sans-serif`; c.lineWidth = sw; c.strokeStyle = stroke; c.strokeText(s, W / 2, y); c.fillStyle = fill; c.fillText(s, W / 2, y); };
    txt('DIM SUM DROP', 150, 58, '#FFF8E7');
    c.font = '700 30px Fredoka, sans-serif'; c.fillStyle = th.cap; c.fillText('NIGHT MARKET', W / 2, 196);
    txt(opts.headline, 300, 84, '#FFD166');

    // hero art
    const cy = 600;
    const glow = c.createRadialGradient(W / 2, cy, 10, W / 2, cy, 330); glow.addColorStop(0, 'rgba(255,200,110,.45)'); glow.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = glow; c.fillRect(0, cy - 340, W, 680);
    if (opts.kind === 'medal' && opts.medal) medal(c, W / 2, cy + 40, 170, opts.medal);
    else if (opts.tier) { const f = N.Art.foodCanvas(opts.tier, 'normal'); const d = 460; c.drawImage(f, W / 2 - d / 2, cy - d / 2, d, d); }
    else {                                                            // best score: a little feast fan
      const tiers = [3, 5, 7, 9, 6, 4]; const pos = [[-300, 60, 150], [-180, -60, 200], [0, 0, 330], [190, -70, 230], [310, 70, 160], [110, 150, 120]];
      [0, 1, 3, 4, 5, 2].forEach(i => { const [dx, dy, d] = pos[i]; const f = N.Art.foodCanvas(tiers[i], i === 2 ? 'normal' : 'blink'); c.drawImage(f, W / 2 + dx - d / 2, cy + dy - d / 2, d, d); });
    }
    txt(opts.big, 1000, opts.big.length > 9 ? 112 : 140, '#FFF8E7', '#1A0C0E', 22);
    c.font = '700 40px Nunito, sans-serif'; c.fillStyle = 'rgba(255,248,231,.9)'; c.fillText(opts.sub, W / 2, 1070);

    // footer chips
    const rank = N.Meta.rank().name, mode = opts.mode ? N.MODES[opts.mode].name : '';
    const chips = [rank, mode].filter(Boolean);
    c.font = '700 30px Fredoka, sans-serif';
    const widths = chips.map(s => c.measureText(s).width + 60), total = widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 20;
    let x = W / 2 - total / 2;
    chips.forEach((s, i) => { roundRect(c, x, 1120, widths[i], 60, 30); c.fillStyle = 'rgba(0,0,0,.45)'; c.fill(); c.lineWidth = 3; c.strokeStyle = th.rim; c.stroke();
      c.fillStyle = '#FFF8E7'; c.fillText(s, x + widths[i] / 2, 1161); x += widths[i] + 20; });
    c.font = '700 34px Fredoka, sans-serif'; c.fillStyle = th.cap; c.fillText('Can you beat it?', W / 2, 1260);
    return cv;
  }

  const KIND = {
    best: (o) => ({ kind: 'best', headline: 'NEW BEST!', big: fmt(o.score), sub: `${N.MODES[o.mode].name} high score`, mode: o.mode, file: 'dim-sum-drop-best',
      text: `I just scored ${fmt(o.score)} in Dim Sum Drop (${N.MODES[o.mode].name})! Can you beat it?` }),
    dish: (o) => ({ kind: 'dish', headline: 'NEW DISH DISCOVERED!', big: N.TIERS[o.tier].name, sub: `Dish ${o.tier} of 11 in my Night Market album`, tier: o.tier, file: 'dim-sum-drop-dish',
      text: `I just cooked a ${N.TIERS[o.tier].name} in Dim Sum Drop! ${o.tier}/11 dishes discovered.` }),
    medal: (o) => ({ kind: 'medal', headline: `${N.MEDALS[o.medal].name.toUpperCase()}!`, big: fmt(o.score), medal: o.medal, mode: 'daily', file: 'dim-sum-drop-daily',
      sub: o.streak > 1 ? `Daily Special · ${o.streak}-day medal streak` : 'Daily Special medal',
      text: `${N.MEDALS[o.medal].name} in today's Dim Sum Drop Daily Special with ${fmt(o.score)} points!` }),
  };

  N.Share = {
    render,
    card(kind, data) { const o = KIND[kind](data); return { canvas: render(o), text: o.text, file: o.file }; },
    async share(kind, data) {
      try {
        const { canvas, text, file } = this.card(kind, data);
        return await window.Platform.shareImage(canvas.toDataURL('image/png'), { title: 'Dim Sum Drop: Night Market', text, fileName: file });
      } catch (e) { return 'failed'; }
    },
  };
})(window.NMM);
