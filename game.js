// Thornpack interface: screens, drag and drop, battle playback, saving.
{
'use strict';
const E = Engine, { ITEMS, W, H } = E, { piece, ICON, person, scene } = Art;
const $ = s => document.querySelector(s), app = $('#app'), floater = $('#float');
const SAVE = 'thornpack-run', PREF = 'thornpack-prefs';
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { /* private mode: play without saving */ } },
};
const pref = Object.assign({ sound: true, speed: 1, best: 0, trophies: 0, runs: 0 }, store.get(PREF));
let S = store.get(SAVE);           // the current run, or null
let cell = 48, cardH = 104, sel = null, bagMode = false, drag = null, fight = null;
const save = () => store.set(SAVE, S), savePref = () => store.set(PREF, pref);

/* ---------- sound ---------- */
let ac;
function tone(f, len = .08, type = 'triangle', vol = .12, to = f) {
  if (!pref.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  } catch { /* no audio on this device */ }
}
const sfx = {
  pick: () => tone(420, .05), drop: () => tone(240, .09, 'triangle', .18, 160), no: () => tone(150, .14, 'square', .05, 110),
  coin: () => { tone(880, .07); setTimeout(() => tone(1320, .12), 60); }, turn: () => tone(520, .06, 'triangle', .1, 700),
  hit: () => tone(190, .08, 'square', .06, 80), crit: () => tone(320, .16, 'sawtooth', .07, 70),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, .2), i * 110)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, .25), i * 150)),
};

/* ---------- small helpers ---------- */
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); }
function fitArt(k, r, w, h, max = 40) {      // a piece centred in a w by h box
  const s = E.shape(k, r), c = Math.min(w / s.w, h / s.h, max);
  return `<div class="art" style="left:${(w - s.w * c) / 2}px;top:${(h - s.h * c) / 2}px;width:${s.w * c}px;height:${s.h * c}px">${piece(k, r, c)}</div>`;
}
const pcBox = (p, c, ox = 0, oy = 0) => { const s = E.shape(p.k, p.r); return `left:${(p.x - ox) * c}px;top:${(p.y - oy) * c}px;width:${s.w * c}px;height:${s.h * c}px`; };
const RARITY = ['Common', 'Rare', 'Epic', 'Combined'];
const shopRng = fn => { const R = E.rng(S.rng), v = fn(R); S.rng = R.s; return v; };

/* ---------- run ---------- */
function newRun() {
  const seed = (Math.random() * 2 ** 31) | 0;
  S = { v: 1, seed, rng: seed, round: 1, wins: 0, lives: E.LIVES, gold: E.income(1), board: E.starter(), stash: [], shop: [], rolls: 0, nid: 10, phase: 'shop' };
  S.shop = shopRng(R => E.rollShop(R, 1, [], S.board));
  save();
}
const nextShop = () => shopRng(R => E.rollShop(R, S.round, S.shop, S.board));      // reserved items stay, the rest leans toward the bag
const foeSeed = () => Math.imul(S.seed ^ 0x9e3779b9, S.round * 2 + 1) | 0;
function settle(won) {
  won ? S.wins++ : S.lives--;
  const m = E.merge(S.board);
  S.board = m.board;
  S.round++;
  const over = S.wins >= E.MAX_WINS || S.lives <= 0;
  let pay = 0;
  if (over) {
    pref.runs++; pref.best = Math.max(pref.best, S.wins); if (S.wins >= E.MAX_WINS) pref.trophies++;
    savePref();
  } else {
    pay = E.income(S.round) + S.board.filter(p => p.k === 'purse').length;
    S.gold += pay; S.rolls = 0; S.phase = 'shop';
    S.shop = nextShop();
  }
  const end = { won, over, pay, made: m.made, wins: S.wins, lives: S.lives };
  if (over) S = null;
  save();
  return end;
}

/* ---------- title ---------- */
function showTitle() {
  fight = null; sel = null;
  const deco = [['bow', 0, 76, 34], ['pepper', 1, 72, 12], ['hog', 0, 4, 40], ['cap', 0, 10, 6], ['hatchet', 0, 80, 66], ['berry', 0, 16, 74]];
  app.innerHTML = `<section class="title">${scene()}<div class="inner"><h1>Thornpack</h1><p class="tag">Pack your bag. Let it fight.</p>
    <div class="hero">${deco.map(([k, r, x, y], i) => `<div class="art" style="left:${x}%;top:${y}%;width:80px;height:80px;animation-delay:${-i * .7}s">${fitArt(k, r, 80, 80, 36)}</div>`).join('')}${person(0, 0)}</div>
    <div class="acts">${S ? `<button class="go" data-do="resume">Continue, round ${S.round}</button><button data-do="new">New run</button>` : '<button class="go" data-do="new">Play</button>'}<button class="flat" data-do="help">How to play</button></div>
    <p class="best">${pref.runs ? `Best run: ${pref.best} of ${E.MAX_WINS} wins${pref.trophies ? `, ${pref.trophies} full ${pref.trophies > 1 ? 'victories' : 'victory'}` : ''}` : ''}</p></div></section>`;
}
function veil(html) { $('.veil')?.remove(); app.insertAdjacentHTML('beforeend', `<div class="veil"><div class="box">${html}</div></div>`); }
const help = () => veil(`<h2>How to play</h2><ol>
  <li><b>Buy:</b> drag an item from the shop into your bag. Items only work inside a bag.</li>
  <li><b>Inspect:</b> tap an item to read it. Tap it again to rotate it.</li>
  <li><b>Slots:</b> tap or drag an item to see the slots around it. They turn with the item.<br><span class="lg star">${ICON.star}</span> Star: a steady bonus while the right item is in the slot.<br><span class="lg dia">${ICON.dia}</span> Diamond: acts each time the item in the slot triggers.</li>
  <li><b>Mana:</b> ${ICON.mana} some items make Mana, others spend it. If there is not enough, a weapon strikes without its bonus and other items wait.</li>
  <li><b>Combine:</b> a red plus marks two touching items that combine after the battle. Tap ${ICON.mix} on an item to see what it can become. Each item combines once per battle. If pairs compete, the highest pair goes first, then the leftmost. A gray plus has to wait.</li>
  <li><b>Shop:</b> the more you pack of Mana, Poison, Chill, Thorns, Luck, Might or Regen, the more often the shop offers items that go with it. Only the bag counts, not the stash.</li>
  <li><b>Reserve:</b> tap a shop item, then Reserve. It stays until you buy it or release it.</li>
  <li><b>Sell:</b> drag an item down onto the shop for half its price, at least 1 gold.</li>
  <li><b>Fight:</b> items act on their own. Weapons use stamina, so too many will slow you down.</li>
  <li><b>Chill:</b> each stack slows all items of that fighter by ${Math.round(E.CHILL * 100)}%.</li>
  <li><b>Win:</b> reach ${E.MAX_WINS} wins before you lose ${E.LIVES} hearts.</li></ol><p>While dragging, tap with a second finger to rotate. On a keyboard, press R.</p><div class="acts"><button class="go" data-do="close">Got it</button></div>`);
const menu = () => veil(`<h2>Paused</h2><div class="acts"><button class="go" data-do="close">Back to the game</button><button data-do="help">How to play</button><button data-do="sound">Sound: ${pref.sound ? 'on' : 'off'}</button><button data-do="title">Title screen</button></div><p>Your run is saved on this device.</p>`);

/* ---------- shop screen ---------- */
function layout() {
  const w = app.clientWidth - 36, h = app.clientHeight;
  cell = Math.max(22, Math.floor(Math.min(w / W, (h - 48 - 72 - 130 - 52 - 40) / H, 72)));
  cardH = 104 + Math.max(0, Math.min(44, (h - 342 - cell * H) / 2));      // tall phones get taller shop cards
}
function boardHtml(board) {
  const order = [...board].sort((a, b) => E.isBag(b) - E.isBag(a));
  let s = '';
  for (let i = 0; i < W * H; i++) s += `<div class="slot" style="left:${(i % W) * cell + 3}px;top:${Math.floor(i / W) * cell + 3}px;width:${cell - 6}px;height:${cell - 6}px"></div>`;
  s += order.map(p => `<div class="pc ${E.isBag(p) ? 'bag' : 'item'}${sel && sel.id === p.id ? ' sel' : ''}" data-id="${p.id}" style="${pcBox(p, cell)}">${piece(p.k, p.r, cell)}</div>`).join('');
  return s + `<div id="marks">${marks(board, sel && find(sel))}</div><div id="hints"></div>`;
}
// Marks on the board: a plus for pairs that combine, and a small star or diamond for each slot that works.
// `focus` is the selected or dragged piece. It shows all its slots, and the free slots of other items that want it.
function marks(board, focus) {
  const pairs = E.links(board), bags = E.layer(board, true), at = (x, y) => `left:${(x * cell).toFixed(1)}px;top:${(y * cell).toFixed(1)}px`;
  const big = (a, cls) => `<div class="aim ${a.t}${cls}" style="${at(a.x + .5, a.y + .5)};font-size:${(cell * .58).toFixed(1)}px">${ICON[a.t]}</div>`;
  let s = '', top = '';
  for (const a of E.aims(board)) {
    if (focus && a.p.id === focus.id) top += big(a, a.on ? ' on' : '');
    else if (a.first) {      // on the border between the slot and its owner, beside a plus if there is one
      const side = v => Math.max(-1, Math.min(1, v)), far = ([x, y]) => Math.hypot(x - a.x, y - a.y), [ox, oy] = E.cellsOf(a.p).reduce((m, c) => far(c) < far(m) ? c : m);
      const dx = side(ox - a.x), dy = side(oy - a.y), off = pairs.some(l => [l.a.id, l.b.id].includes(a.p.id) && [l.a.id, l.b.id].includes(a.q.id)) ? .36 : 0;
      s += `<div class="mark ${a.t}" style="${at(a.x + .5 + dx * .42 - (dx ? 0 : off), a.y + .5 + dy * .42 - (dy ? 0 : off))}">${a.t === 'star' ? '★' : '◆'}</div>`;
    } else if (focus && !a.q && bags.has(a.y * W + a.x) && E.fits(a.p.k, a.t, focus.k)) top += big(a, ' want');
  }
  return s + pairs.map(l => `<div class="mark merge${l.on ? '' : ' wait'}" style="${at(l.x, l.y)}">+</div>`).join('') + top;
}

function showShop() {
  fight = null;
  layout();
  const cost = E.rerollCost(S.rolls), cw = (Math.min(app.clientWidth, 540) - 20 - 12 - 20) / 5;
  app.innerHTML = `<div class="bar"><span class="lives" aria-label="${S.lives} hearts left">${Array.from({ length: E.LIVES }, (_, i) => i < S.lives ? ICON.heart : ICON.gone).join('')}</span>
    <span aria-label="${S.wins} of ${E.MAX_WINS} wins">${ICON.cup} ${S.wins}/${E.MAX_WINS}</span><span>Round ${S.round}</span><span class="gold">${ICON.coin} ${S.gold}</span><button data-do="menu" aria-label="Menu"><svg class="ic" viewBox="0 0 20 20"><path d="M2 4h16M2 10h16M2 16h16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button></div>
  <div class="grow"><div id="board" class="${bagMode ? 'bagmode' : ''}" style="width:${W * cell}px;height:${H * cell}px">${boardHtml(S.board)}</div></div>
  <div id="low"><div id="stash">${S.stash.length ? S.stash.map(p => `<div class="tile" data-g="s:${p.id}">${fitArt(p.k, p.r, Math.min(48, (app.clientWidth - 36) / S.stash.length - 6), 48, 26)}</div>`).join('') : '<p>Stash: drop spare items here. They do not fight.</p>'}</div>
    <div id="shop" style="--card:${cardH}px">${S.shop.map((e, i) => e.gone ? '<div class="card sold"></div>' : `<div class="card r${ITEMS[e.k].r}${e.price > S.gold ? ' poor' : ''}${e.held ? ' held' : ''}" data-g="m:${i}">${e.held ? `<em aria-label="Reserved">${ICON.lock}</em>` : ''}${e.sale ? '<i>Sale</i>' : ''}<div class="art" style="left:4px;top:4px">${fitArt(e.k, e.r, cw - 8, cardH - 34, 40)}</div><b>${ICON.coin} ${e.price}</b></div>`).join('')}</div>
    <div class="foot"><button class="flat" data-do="roll" ${S.gold < cost || S.shop.every(E.held) ? 'disabled' : ''} aria-label="New shop items for ${cost} gold">${ICON.turn} ${cost} ${ICON.coin}</button><button class="${bagMode ? 'on' : 'flat'}" data-do="bags" aria-pressed="${bagMode}">Move bags</button><button class="go" data-do="fight">Fight</button></div>
    <div id="sellzone"></div>${sel ? sheetHtml() : ''}</div>`;
}

/* ---------- item sheet ---------- */
// A source is where a piece comes from: {from: 'b' board, 's' stash, 'm' shop, id or i}.
function find(src) {
  if (src.from === 'm') { const e = S.shop[src.i]; return e && !e.gone ? { id: -1, k: e.k, r: e.r, price: e.price, held: e.held } : null; }
  return (src.from === 'b' ? S.board : S.stash).find(p => p.id === src.id) || null;
}
// One row per trigger: [css class, label, text]. Labels match the hooks in engine.js.
const WHEN = { start: 'Start of combat', hit: 'On hit', guard: 'A weapon hits you', ward: 'Always', low: 'Below half health, once', thirst: 'Out of stamina, once', dry: 'Out of Mana, once', always: 'Always' };
function effects(k) {
  const d = ITEMS[k], out = [], clock = d.cd && (d.once ? `After ${d.cd}s, once` : `Every ${d.cd}s`);
  const row = (key, cls, label) => { const v = d.t[key]; if (v) out.push(Array.isArray(v) ? [cls, ...v] : [cls, label || WHEN[key], v]); };
  row('start', 'start');
  if (d.w) out.push(['every', clock, `Deal ${d.w.d[0]} to ${d.w.d[1]} damage<br>${d.w.sta ? `Costs ${d.w.sta} stamina` : 'Costs no stamina'}`]);
  row('act', 'every', clock);
  row('hit', 'hit');
  for (const t of ['star', 'dia']) if (d[t]) out.push([t, `${ICON[t]}<span>${d.t[t][0]}</span>`, d.t[t][1]]);
  row('inside', 'star'); row('guard', 'hit'); row('low', 'once'); row('thirst', 'once'); row('dry', 'once'); row('ward', '');
  if (d.w && d.w.ranged) out.push(['', 'Ranged', 'Ignores Thorns']);
  if (d.crit) out.push(['', 'Always', `+${Math.round(d.crit * 100)}% critical chance`]);
  row('always', '');
  return out;
}
const WORD = { Block: 'block', Might: 'might', Luck: 'luck', Thorns: 'thorns', Regen: 'regen', Poison: 'poison', Chill: 'chill', Mana: 'mana', stamina: 'bolt', gold: 'coin' };
// Bold numbers, and an icon with each status word. The number stays on the same line as its word.
const rich = s => s.replace(/([+]?\d[\d.]*(?:%| to \d+)?)?( ?)\b(Block|Might|Luck|Thorns|Regen|Poison|Chill|Mana|stamina|gold)?\b/g, (all, n, gap, w) => !n && !w ? all : w ? `${n ? '' : gap}<span class="kw">${ICON[WORD[w]]}${n ? `<b>${n}</b> ` : ''}${w}</span>` : `<b>${n}</b>${gap}`);
const fxRows = k => `<dl class="fx">${effects(k).map(([cls, label, text]) => `<div class="${cls}"><dt>${label}</dt><dd>${rich(text)}</dd></div>`).join('')}</dl>`;
// Every combination this item takes part in, with the item itself first. A combined item shows how it is made.
const mixes = k => E.RECIPES.filter(q => q.includes(k)).map(q => q[1] === k ? [q[1], q[0], q[2]] : q);
// All pages share one grid cell, so the arrows stay in place while you browse.
function mixPages(k) {
  const all = mixes(k), pic = q => `<figure><div class="pic r${ITEMS[q].r}">${fitArt(q, 0, 72, 60, 26)}</div><figcaption>${ITEMS[q].n}</figcaption></figure>`;
  return `<div class="pager">${all.length > 1 ? `<button data-do="mixPrev" aria-label="Previous combination">${ICON.left}</button>` : ''}<b aria-live="polite">${mixTitle(k, 0)}</b>${all.length > 1 ? `<button data-do="mixNext" aria-label="Next combination">${ICON.right}</button>` : ''}</div>
    <div class="pages">${all.map(([a, b, to], i) => `<div class="page${i ? '' : ' on'}"><div class="sum">${pic(a)}<i>+</i>${pic(b)}<i>=</i>${pic(to)}</div>${to === k ? '' : fxRows(to)}</div>`).join('')}</div>
    <p class="kind">Place them side by side to combine.</p>`;
}
const mixTitle = (k, i) => { const all = mixes(k); return all[0][2] === k ? 'Made from' : all.length > 1 ? `Combination ${i + 1} of ${all.length}` : 'Combination'; };
// An item with its slots around it, centred in a w by h box.
function slotArt(k, r, w, h, max) {
  const sl = E.slots(k, r), s = E.shape(k, r);
  if (!sl.length) return fitArt(k, r, w, h, max);
  const xs = sl.map(c => c[0]), ys = sl.map(c => c[1]), x0 = Math.min(0, ...xs), y0 = Math.min(0, ...ys), bw = Math.max(s.w - 1, ...xs) - x0 + 1, bh = Math.max(s.h - 1, ...ys) - y0 + 1;
  const c = Math.min(w / bw, h / bh, max), ox = (w - bw * c) / 2 - x0 * c, oy = (h - bh * c) / 2 - y0 * c;
  return `<div class="art" style="left:${ox}px;top:${oy}px;width:${s.w * c}px;height:${s.h * c}px">${piece(k, r, c)}</div>`
    + sl.map(([x, y, t]) => `<span class="aim on ${t}" style="left:${ox + (x + .5) * c}px;top:${oy + (y + .5) * c}px;font-size:${c * .72}px">${ICON[t]}</span>`).join('');
}
// The item card, shared by the shop sheet and the battle view.
function itemCard(k, r, acts, grab = '', note = '') {
  const d = ITEMS[k], n = mixes(k).length;
  return `<header><div class="pic r${d.r}${d.p ? ' wide' : ''}" ${grab}>${d.p ? slotArt(k, r, 82, 82, 24) : fitArt(k, r, 72, 72, 28)}</div><div class="name"><h2>${d.n}</h2><p class="kind">${RARITY[d.r]} ${d.tags.filter(t => t !== 'ranged').join(', ')}</p></div>
    ${n ? `<button class="mixer" data-do="mix" aria-pressed="false" aria-label="Combinations: ${n}">${ICON.mix}${n > 1 ? `<em>${n}</em>` : ''}</button>` : ''}</header>
    <div class="info">${fxRows(k)}${note}</div>${n ? `<div class="mixes" data-k="${k}" hidden>${mixPages(k)}</div>` : ''}<div class="acts">${acts}</div>`;
}
// What happens to a packed item after the next battle: it combines, or it waits because its partner is taken.
function nextMix(p) {
  const all = E.links(S.board), of = (q, on) => all.find(l => l.on === on && (l.a.id === q.id || l.b.id === q.id));
  const other = (l, q) => l.a.id === q.id ? l.b : l.a, name = q => `<b>${ITEMS[q.k || q].n}</b>`, go = of(p, true), wait = of(p, false);
  if (go) return `<p class="next">${ICON.mix}<span>Becomes ${name(go.to)}, with ${name(other(go, p))}</span></p>`;
  if (!wait) return '';
  const q = other(wait, p);
  return `<p class="next wait">${ICON.mix}<span>Must wait: ${name(q)} combines with ${other(of(q, true), q).k === p.k ? 'another ' : ''}${name(other(of(q, true), q))} first</span></p>`;
}
function toggleMix(btn) {
  const box = $('.mixes'), open = box.hidden;
  box.hidden = !open; $('.info').hidden = open;
  btn.setAttribute('aria-pressed', open); sfx.pick();
}
function turnPage(step) {
  const box = $('.mixes'), pages = [...box.querySelectorAll('.page')], at = pages.findIndex(p => p.classList.contains('on')), to = (at + step + pages.length) % pages.length;
  pages[at].classList.remove('on'); pages[to].classList.add('on');
  box.querySelector('.pager b').textContent = mixTitle(box.dataset.k, to); sfx.pick();
}
function sheetHtml() {
  const p = find(sel);
  if (!p) { sel = null; return ''; }
  const g = sel.from === 'm' ? `m:${sel.i}` : `${sel.from}:${p.id}`, main = p.k === 'pack';
  const acts = [`<button data-do="turn">${ICON.turn} Rotate</button>`];
  if (sel.from === 'm') acts.push(`<button class="${p.held ? 'on' : ''}" data-do="hold" aria-pressed="${!!p.held}">${ICON.lock} ${p.held ? 'Release' : 'Reserve'}</button>`, `<button class="go" data-do="buy">Buy ${ICON.coin} ${p.price}</button>`);
  else if (!main) { if (sel.from === 'b') acts.push('<button data-do="stow">Stash</button>'); acts.push(`<button data-do="sell">Sell ${ICON.coin} ${E.sellPrice(p.k)}</button>`); }
  return `<section class="sheet"><button class="x" data-do="unsel" aria-label="Close">×</button>${itemCard(p.k, p.r, acts.join(''), `data-g="${g}"`, sel.from === 'b' ? nextMix(p) : '')}</section>`;
}
const select = src => { sel = src; showShop(); };

function turnSelected() {
  const p = find(sel);
  if (!p) return;
  const r = (p.r + 1) % 4;
  if (sel.from === 'm') S.shop[sel.i].r = r;
  else if (sel.from === 's') p.r = r;
  else {
    const at = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [1, 1], [-2, 0], [0, -2], [1, -1], [-1, 1]];
    let done = false;
    for (let k = 1; k < 4 && !done; k++) for (const [dx, dy] of at) {      // skip a direction that does not fit
      const q = { ...p, x: p.x + dx, y: p.y + dy, r: (p.r + k) % 4 }, c = E.check(S.board, q);
      if (!c.ok || c.hits.length) continue;
      const res = E.place(S.board, p, q.x, q.y, q.r);
      S.board = res.board; S.stash.push(...res.out); done = true;
      if (res.out.length) toast('Items that no longer fit moved to your stash.');
      break;
    }
    if (!done) { sfx.no(); toast('No room to rotate it here.'); return; }
  }
  sfx.turn(); save(); showShop();
}
function sell(src) {
  const p = find(src);
  if (p.k === 'pack') return toast('You cannot sell your main pack.');
  if (src.from === 'b') { const res = E.remove(S.board, p.id); S.board = res.board; S.stash.push(...res.out); }
  else S.stash = S.stash.filter(q => q.id !== p.id);
  S.gold += E.sellPrice(p.k);
  sel = null; sfx.coin(); save(); showShop();
}
function stow(src) {
  const p = find(src);
  if (p.k === 'pack') return toast('Your main pack stays on the board.');
  if (src.from === 'm') { if (!pay(src)) return; S.stash.push({ id: S.nid++, k: p.k, r: p.r }); }
  else if (src.from === 'b') { const res = E.remove(S.board, p.id); S.board = res.board; S.stash.push({ id: p.id, k: p.k, r: p.r }, ...res.out); }
  sel = null; sfx.drop(); save(); showShop();
}
function hold(src) {
  const e = S.shop[src.i];
  e.held = !e.held; sel = null; sfx.pick(); save(); showShop();
  toast(e.held ? `${ITEMS[e.k].n} reserved. It stays when the shop changes.` : `${ITEMS[e.k].n} released.`);
}
function pay(src) {
  const e = S.shop[src.i];
  if (e.price > S.gold) { sfx.no(); toast(`You need ${e.price - S.gold} more gold.`); return false; }
  S.gold -= e.price; e.gone = true; sfx.coin();
  return true;
}

/* ---------- drag and drop (pointer events, so mouse and touch share one path) ---------- */
function grabAt(ev) {
  const g = ev.target.closest('[data-g]');
  if (g) { const [from, n] = g.dataset.g.split(':'); return from === 'm' ? { from, i: +n } : { from, id: +n }; }
  const b = ev.target.closest('#board');
  if (!b) return null;
  const q = b.getBoundingClientRect(), x = Math.floor((ev.clientX - q.left) / cell), y = Math.floor((ev.clientY - q.top) / cell);
  if (x < 0 || y < 0 || x >= W || y >= H) return null;
  const at = y * W + x, item = !bagMode && E.layer(S.board, false).get(at), p = item || E.layer(S.board, true).get(at);
  return p ? { from: 'b', id: p.id } : null;
}
app.addEventListener('pointerdown', ev => {
  if (drag) { if (ev.pointerId !== drag.pid && drag.live) spin(); return; }
  if (!S || S.phase !== 'shop' || !$('#board') || ev.target.closest('button,.veil') || ev.button) return;
  const src = grabAt(ev);
  if (!src) { if (sel && !ev.target.closest('.sheet')) select(null); return; }
  const p = find(src);
  if (!p) return;
  drag = { src, p, r: p.r, pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, lift: ev.pointerType === 'touch' ? 1 : 0, live: false };
  try { app.setPointerCapture(ev.pointerId); } catch { /* the pointer already ended */ }
});
app.addEventListener('pointermove', ev => {
  if (!drag || ev.pointerId !== drag.pid) return;
  drag.x = ev.clientX; drag.y = ev.clientY;
  if (!drag.live) { if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 7) return; startDrag(); }
  moveDrag();
});
app.addEventListener('pointerup', ev => {
  if (!drag || ev.pointerId !== drag.pid) return;
  const d = drag;
  if (d.live) { dropDrag(); return; }
  drag = null;
  const same = sel && sel.from === d.src.from && sel.id === d.src.id && sel.i === d.src.i;
  if (same) turnSelected(); else { sfx.pick(); select(d.src); }
});
app.addEventListener('pointercancel', ev => { if (drag && ev.pointerId === drag.pid) endDrag(); });
addEventListener('keydown', ev => { if (ev.key === 'r' || ev.key === 'R') { if (drag && drag.live) spin(); else if (sel) turnSelected(); } if (ev.key === 'Escape' && sel) select(null); if (/^Arrow(Left|Right)$/.test(ev.key) && $('.mixes:not([hidden])')) turnPage(ev.key === 'ArrowLeft' ? -1 : 1); });
addEventListener('contextmenu', ev => ev.preventDefault());
addEventListener('wheel', () => { if (drag && drag.live && performance.now() - (drag.spun || 0) > 180) { drag.spun = performance.now(); spin(); } }, { passive: true });

function startDrag() {
  drag.live = true;
  if (sel) { sel = null; showShop(); }
  sfx.pick();
  const { src, p } = drag;
  drag.riders = src.from === 'b' && E.isBag(p) ? E.riders(S.board, p) : [];
  for (const q of [p, ...drag.riders]) $(`.pc[data-id="${q.id}"]`)?.classList.add('ghost');
  if (src.from !== 'b') { const el = $(`[data-g="${src.from}:${src.from === 'm' ? src.i : src.id}"]`); if (el) el.style.opacity = .3; }
  if (src.from !== 'm' && p.k !== 'pack') { $('#sellzone').innerHTML = `<span>Sell for ${E.sellPrice(p.k)} ${ICON.coin}</span>`; app.classList.add('selling'); }
  drawFloat();
}
function drawFloat() {
  const { p, r } = drag, s = E.shape(p.k, r);
  drag.w = s.w * cell; drag.h = s.h * cell;
  floater.style.width = drag.w + 'px'; floater.style.height = drag.h + 'px';
  floater.innerHTML = piece(p.k, r, cell) + drag.riders.map(q => E.carry(q, p, 0, 0, r)).map(q => `<div class="pc" style="${pcBox(q, cell)}">${piece(q.k, q.r, cell)}</div>`).join('');
}
function spin() { drag.r = (drag.r + 1) % 4; sfx.turn(); drawFloat(); moveDrag(); }
function moveDrag() {
  // On touch the piece floats above the finger, so the finger never hides it.
  const cx = drag.x, cy = drag.y - drag.lift * (drag.h / 2 + 26), left = cx - drag.w / 2, top = cy - drag.h / 2;
  floater.style.transform = `translate(${left}px,${top}px)`;
  const b = $('#board').getBoundingClientRect(), st = $('#stash').getBoundingClientRect();
  drag.zone = null; drag.fit = null;
  const gone = new Set([drag.p, ...drag.riders].map(q => q.id));
  let hint = '', after = S.board.filter(q => !gone.has(q.id));
  if (cy < b.bottom + 4 && cx > b.left - cell / 2 && cx < b.right + cell / 2 && cy > b.top - cell) {
    drag.zone = 'board';
    const fx = (left - b.left) / cell, fy = (top - b.top) / cell, near = [];
    for (const x of [Math.floor(fx), Math.ceil(fx)]) for (const y of [Math.floor(fy), Math.ceil(fy)]) near.push({ x, y, d: Math.hypot(x - fx, y - fy) });
    near.sort((m, n) => m.d - n.d);
    const test = t => E.place(S.board, drag.p, t.x, t.y, drag.r);
    let t = near[0], res = test(t);
    for (const n of near) if (n.d < .85) { const alt = test(n); if (alt.ok) { t = n; res = alt; break; } }
    if (res.ok) { drag.fit = t; after = res.board; }
    const cls = !res.ok ? ' bad' : res.out.length ? ' swap' : '';
    hint = E.shape(drag.p.k, drag.r).cells.map(([x, y]) => [x + t.x, y + t.y]).filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H)
      .map(([x, y]) => `<div class="hint${cls}" style="left:${x * cell + 2}px;top:${y * cell + 2}px;width:${cell - 4}px;height:${cell - 4}px"></div>`).join('');
  } else if (cy >= b.bottom + 4) drag.zone = cy < st.bottom + 4 ? 'stash' : 'shop';
  app.classList.toggle('over', drag.zone === 'shop');
  const key = hint + drag.zone;
  if (key !== drag.key) { drag.key = key; $('#hints').innerHTML = hint; $('#marks').innerHTML = marks(after, drag.p); $('#stash').style.boxShadow = drag.zone === 'stash' ? '0 0 0 3px var(--gold)' : ''; }
}
function endDrag() { drag = null; floater.innerHTML = ''; app.classList.remove('selling', 'over'); if (S && $('#board')) showShop(); }
function dropDrag() {
  const { src, p, r, zone, fit } = drag;
  if (zone === 'board' && fit) {
    if (src.from !== 'm' || pay(src)) {
      const own = src.from === 'm' ? { id: S.nid++, k: p.k } : { id: p.id, k: p.k };
      if (src.from === 's') S.stash = S.stash.filter(q => q.id !== p.id);
      const res = E.place(S.board, src.from === 'b' ? p : own, fit.x, fit.y, r);
      S.board = res.board; S.stash.push(...res.out.map(q => ({ id: q.id, k: q.k, r: q.r })));
      if (res.out.length) toast(res.out.length > 1 ? `${res.out.length} items moved to your stash.` : `${ITEMS[res.out[0].k].n} moved to your stash.`);
      sfx.drop(); save();
    }
  } else if (zone === 'board') {
    sfx.no(); toast(E.isBag(p) ? 'Bags need empty ground and cannot overlap.' : 'Items must sit fully inside a bag.');
  } else if (zone === 'stash' && src.from !== 's') stow(src);
  else if (zone === 'shop' && src.from !== 'm') sell(src);
  endDrag();
}

/* ---------- battle screen ---------- */
function startFight() {
  if (!S.board.some(p => ITEMS[p.k].w) && !S.warned) { S.warned = true; toast('You have no weapon in your bag. Tap Fight again to go anyway.'); return; }
  S.phase = 'battle'; S.warned = false; sel = null; bagMode = false; save();
  showFight();
}
function miniPack(board, i, box) {
  const bags = board.filter(E.isBag).flatMap(E.cellsOf), xs = bags.map(c => c[0]), ys = bags.map(c => c[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1, c = Math.floor(Math.min(box.w / w, box.h / h, 40));
  const sorted = [...board].sort((a, b) => E.isBag(b) - E.isBag(a));
  return `<div class="mini" style="width:${w * c}px;height:${h * c}px">${sorted.map(p => {
    const art = piece(p.k, p.r, c), live = ITEMS[p.k].cd;
    return `<div class="pc ${E.isBag(p) ? 'bag' : 'item'}" id="p${i}_${p.id}" data-peek="${p.k}" style="${pcBox(p, c, x0, y0)};pointer-events:${E.isBag(p) ? 'none' : 'auto'}">${live ? `<div class="dimmed">${art}</div><div class="fill"><div style="position:absolute;inset:6px">${art}</div></div>` : art}</div>`;
  }).join('')}</div>`;
}
function showFight() {
  const foe = E.opponent(foeSeed(), S.round), me = { board: S.board, hp: E.maxHp(S.round) };
  const boxW = (app.clientWidth - 30) / 2, boxH = Math.max(110, Math.min(app.clientHeight * .33, 240));
  const side = (cls, name, i) => `<div class="${cls}"><b>${name}</b><div class="hp"><i id="hp${i}"></i><span id="hn${i}"></span></div><div class="res"><div class="sta"><i id="st${i}"></i></div><span class="mana" id="mn${i}" hidden></span></div><div class="chips" id="ch${i}"></div></div>`;
  app.innerHTML = `<div class="bar"><span>Round ${S.round}</span><span>${ICON.cup} ${S.wins}/${E.MAX_WINS}</span><span class="lives">${ICON.heart.repeat(S.lives)}</span></div>
    <div class="who">${side('you', 'You', 0)}${side('them', `${foe.name}, ${foe.style.toLowerCase()} build`, 1)}</div>
    <div id="arena">${scene()}<div class="fighter" id="f0">${person(0, 0)}</div><div class="fighter" id="f1">${person(foe.look, foe.look ? foe.hue : 1 + foe.hue % 3)}</div><div id="clock"></div></div>
    <div class="packs"><div>${miniPack(S.board, 0, { w: boxW, h: boxH })}</div><div>${miniPack(foe.board, 1, { w: boxW, h: boxH })}</div></div>
    <div class="foot" style="margin-top:auto"><button class="flat" data-do="speed" id="speed">Speed ${pref.speed}x</button><button class="flat" data-do="pause" id="pause">Pause</button><button style="flex:1" data-do="skip">Skip to result</button></div>`;
  fight = { B: E.battle(me, foe, foeSeed() ^ 77), acc: -.9, last: performance.now(), paused: false, foe };
  for (const s of fight.B.sides) $('#mn' + s.i).hidden = !s.magic;
  fight.fills = [0, 1].map(i => fight.B.sides[i].its.filter(it => it.d.cd).map(it => [it, document.querySelector(`#p${i}_${it.id} .fill`)]));
  paint();
  requestAnimationFrame(frame);
}
function frame(now) {
  const f = fight;
  if (!f) return;
  const dt = Math.min(.1, (now - f.last) / 1000);
  f.last = now;
  if (!f.paused) {
    f.acc += dt * (f.acc < 0 ? 1 : pref.speed);
    while (f.acc >= E.DT && !f.B.done) { f.acc -= E.DT; f.B.step().forEach(show); }
    paint();
    if (f.B.done) return finish();
  }
  requestAnimationFrame(frame);
}
const kick = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
function number(s, text, color, crit) {
  const a = $('#arena');
  if (!a || a.querySelectorAll('.num').length > 14) return;
  const n = document.createElement('div');
  n.className = 'num' + (crit ? ' crit' : '');
  n.innerHTML = text; n.style.color = color;
  n.style[s ? 'right' : 'left'] = 10 + Math.random() * 20 + '%'; n.style.top = 28 + Math.random() * 26 + '%';
  n.addEventListener('animationend', () => n.remove());
  a.append(n);
}
function show(e) {
  const me = $('#f' + e.s);
  if (e.e === 'act') { kick($(`#p${e.s}_${e.id}`), 'fire'); if (e.weapon) kick(me, 'swing'); }
  else if (e.e === 'hit') { kick(me, 'hurt'); e.crit ? sfx.crit() : sfx.hit(); if (e.soak && !e.n) number(e.s, `${ICON.block}${e.soak}`, '#d7e8f5'); else number(e.s, `${e.n}${e.crit ? '!' : ''}`, e.crit ? '#ffc93d' : '#fff', e.crit); }
  else if (e.e === 'poison') number(e.s, `${ICON.poison}${e.n}`, '#e2b5fb');
  else if (e.e === 'thorn') number(e.s, `${ICON.thorns}${e.n}`, '#f3d58a');
  else if (e.e === 'tired') number(e.s, e.n, '#ff9d87');
  else if (e.e === 'heal') number(e.s, `+${e.n}`, '#a8f3a0');
}
function paint() {
  const { B, fills, acc, foe } = fight;
  for (const S2 of B.sides) {
    const i = S2.i, f = Math.max(0, S2.hp / S2.max);
    $('#hp' + i).style.transform = `scaleX(${f})`;
    $('#hn' + i).textContent = `${Math.max(0, Math.ceil(S2.hp))} / ${S2.max}`;
    $('#st' + i).style.transform = `scaleX(${S2.sta / S2.maxSta})`;
    const chips = (S2.blk ? `<span>${ICON.block}${S2.blk}</span>` : '') + Object.entries(S2.st).filter(([k, n]) => n && k !== 'mana').map(([k, n]) => `<span>${ICON[k]}${n}</span>`).join('');
    const c = $('#ch' + i); if (c.dataset.v !== chips) { c.dataset.v = chips; c.innerHTML = chips; }
    const mn = $('#mn' + i); if (S2.magic && mn.dataset.v !== '' + S2.st.mana) { mn.dataset.v = S2.st.mana; mn.innerHTML = ICON.mana + S2.st.mana; }
    for (const [it, el] of fills[i]) el.style.clipPath = `inset(${(100 * (1 - it.p / it.d.cd)).toFixed(0)}% 0 0 0)`;
  }
  $('#clock').textContent = acc < 0 && !B.t ? `${foe.name} wants a fight` : B.t >= E.FATIGUE ? `${B.t.toFixed(0)}s, both are tiring` : `${B.t.toFixed(0)}s`;
}
function finish() {
  const { B } = fight, won = B.winner === 0, mine = B.sides[0].sum, end = settle(won);
  fight = null;
  kick($('#f' + (won ? 1 : 0)), 'ko');
  won ? sfx.win() : sfx.lose();
  const rows = Object.entries(mine).map(([k, v]) => ({ k, v: v.dmg || v.heal || v.block, kind: v.dmg ? 'damage' : v.heal ? 'healing' : 'block' })).sort((a, b) => b.v - a.v).slice(0, 5), top = rows.length ? rows[0].v : 1;
  const thumb = k => ITEMS[k] ? fitArt(k, 0, 34, 34, 24) : `<span style="font-size:26px">${ICON[k]}</span>`, name = k => ITEMS[k] ? ITEMS[k].n : k[0].toUpperCase() + k.slice(1);
  const head = end.over ? (end.wins >= E.MAX_WINS ? 'You won the run!' : 'Run over') : won ? 'Victory' : 'Defeat';
  setTimeout(() => {
    veil(`<h2>${head}</h2><p class="tot"><span>${ICON.cup} ${end.wins} of ${E.MAX_WINS} wins</span><span>${ICON.heart} ${end.lives} left</span>${end.pay ? `<span>${ICON.coin} +${end.pay}</span>` : ''}</p>
      ${end.over ? '' : end.made.map(k => `<div class="row" style="grid-template-columns:34px 1fr"><span class="th">${thumb(k)}</span><span>Combined: ${ITEMS[k].n}</span></div>`).join('')}
      <p>Your best items</p>${rows.map(r => `<div class="row"><span class="th">${thumb(r.k)}</span><div class="bg"><i style="transform:scaleX(${r.v / top})"></i><span>${name(r.k)}, ${r.kind}</span></div><em>${r.v}</em></div>`).join('')}
      <div class="acts">${end.over ? '<button class="go" data-do="new">New run</button><button data-do="title">Title screen</button>' : '<button class="go" data-do="shop">To the shop</button>'}</div>`);
  }, 700);
}

/* ---------- buttons ---------- */
const DO = {
  new: () => { if (S && !S.sure) { veil('<h2>Start over?</h2><p>This ends your current run. You cannot get it back.</p><div class="acts"><button class="go" data-do="wipe">Start a new run</button><button data-do="close">Keep my run</button></div>'); return; } DO.wipe(); },
  wipe: () => { sel = null; bagMode = false; newRun(); showShop(); if (!pref.runs && !pref.seen) { pref.seen = true; savePref(); help(); } },
  resume: () => S.phase === 'battle' ? showFight() : showShop(),
  shop: () => showShop(), title: showTitle, help, menu,
  close: () => $('.veil')?.remove(),
  sound: () => { pref.sound = !pref.sound; savePref(); menu(); sfx.pick(); },
  roll: () => { const c = E.rerollCost(S.rolls); if (S.gold < c || S.shop.every(E.held)) return; S.gold -= c; S.rolls++; S.shop = nextShop(); sel = null; sfx.turn(); save(); showShop(); },
  bags: () => { bagMode = !bagMode; sel = null; showShop(); if (bagMode) toast('Drag a bag. Its items travel with it.'); },
  mix: toggleMix, mixPrev: () => turnPage(-1), mixNext: () => turnPage(1),
  fight: startFight, turn: turnSelected, unsel: () => select(null),
  hold: () => hold(sel), buy: () => stow(sel), stow: () => stow(sel), sell: () => sell(sel),
  speed: () => { pref.speed = pref.speed === 1 ? 2 : pref.speed === 2 ? 4 : 1; savePref(); $('#speed').textContent = `Speed ${pref.speed}x`; },
  pause: () => { if (!fight) return; fight.paused = !fight.paused; $('#pause').textContent = fight.paused ? 'Resume' : 'Pause'; },
  skip: () => { if (!fight) return; fight.paused = true; while (!fight.B.done) fight.B.step(); paint(); finish(); },
};
// A tap on a shop card opens the item sheet under the finger. Only accept a click on the
// button that was pressed, so that same tap cannot also buy or sell. Keyboard clicks have detail 0.
let pressed = null;
addEventListener('pointerdown', ev => { pressed = ev.target.closest('[data-do]'); }, true);
app.addEventListener('click', ev => {
  const b = ev.target.closest('[data-do]');
  if (b && ev.detail && b !== pressed) return;
  if (b && !drag) return DO[b.dataset.do](b);
  const peek = ev.target.closest('[data-peek]');
  if (peek && fight) {
    if (!fight.paused) DO.pause();
    const k = peek.dataset.peek;
    veil(itemCard(k, 0, '<button class="go" data-do="unpeek">Back to the battle</button>'));
  }
});
DO.unpeek = () => { DO.close(); if (fight && fight.paused) DO.pause(); };
let sizeTimer;
addEventListener('resize', () => { clearTimeout(sizeTimer); sizeTimer = setTimeout(() => { if (drag) endDrag(); else if ($('#board') && !$('.veil')) showShop(); }, 120); });

showTitle();
if ('serviceWorker' in navigator && window === window.top && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { /* still playable online */ });
}
