// Rule checks and balance report. Run: node test/sim.js
const assert = require('assert');
const { Engine: E } = require('../engine.js');
const run = (a, b, seed) => { const B = E.battle(a, b, seed); let n = 0; while (!B.done) { B.step(); assert(++n < 5000, 'battle never ends'); } return B; };

// --- rules ---
{
  const b0 = E.starter();
  let r = E.place(b0, { id: 9, k: 'stone', r: 0 }, 0, 0, 0);
  assert(!r.ok, 'items need a bag');
  r = E.place(b0, { id: 9, k: 'stone', r: 0 }, 2, 2, 0);
  assert(r.ok && r.out[0].k === 'knife', 'a drop on an item pushes it out');
  r = E.place(b0, b0[0], 3, 3, 0);
  assert(r.ok && !r.out.length && r.board.find(p => p.id === 2).x === 4 && r.board.find(p => p.id === 2).y === 3, 'a bag carries its items');
  r = E.place(b0, b0[0], 4, 3, 0);
  assert(!r.ok, 'a bag cannot leave the board');
  r = E.place(b0, b0[0], 1, 1, 1);
  assert(r.ok && !r.out.length && r.board.find(p => p.id === 2).r === 1 && r.board.find(p => p.id === 2).x === 2 && r.board.find(p => p.id === 2).y === 2, 'items turn with their bag');
  let spun = b0; for (let i = 1; i <= 4; i++) spun = E.place(spun, spun.find(p => p.id === 1), 1, 1, i % 4).board;
  assert.deepStrictEqual(spun.filter(p => p.id > 1).map(p => [p.k, p.x, p.y, p.r]), [['knife', 2, 1, 0], ['berry', 3, 1, 0]], 'four turns change nothing');
  r = E.remove(b0, 1);
  assert(r.board.length === 0 && r.out.length === 2, 'removing a bag returns its items');
  const m = E.merge(b0.concat({ id: 8, k: 'cap', r: 0, x: 1, y: 2 }));
  assert.deepStrictEqual(m.made, ['venom']); assert(m.board.length === 3);
  assert.deepStrictEqual(E.shape('hatchet', 1).cells.map(String).sort(), ['0,0', '1,0', '2,0', '2,1'], 'clockwise rotation');
  const A = { board: b0, hp: 30 }, o = E.opponent(5, 6);
  assert.deepStrictEqual(E.opponent(5, 6), o, 'opponents are deterministic');
  const x = run(A, o, 7), y = run(A, o, 7);
  assert(x.t === y.t && x.winner === y.winner && x.sides[1].hp === y.sides[1].hp, 'battles are deterministic');
  const peace = [b0[0]]; const p = run({ board: peace, hp: 300 }, { board: peace, hp: 300 }, 1);
  assert(p.t < 60, 'fatigue ends a battle without weapons');
  for (let s = 0; s < 200; s++) { const { board } = E.opponent(s, 1 + s % 14); for (const p of board) { const c = E.check(board, p); assert(c.ok && !c.hits.length, 'opponent board is legal'); } }
  const t0 = Date.now(); for (let s = 0; s < 20; s++) E.opponent(s, 14);
  console.log('slowest opponent, average build time:', (Date.now() - t0) / 20, 'ms');
  // Newer effects, each in a bag of its own against a harmless foe.
  const kit = (...ks) => ({ hp: 60, board: [{ id: 1, k: 'pack', r: 0, x: 0, y: 0 }, { id: 2, k: 'pack', r: 0, x: 0, y: 3 }].concat(ks.map((q, i) => ({ id: 10 + i, k: q[0], x: q[1], y: q[2], r: 0 }))) });
  const until = (a, b, sec) => { const B = E.battle(a, b, 3); while (!B.done && B.t < sec) B.step(); return B; };
  const bare = kit();
  assert(until(kit(['mint', 0, 0]), bare, 10).sides[1].st.chill === 2, 'chill lands');
  { // the moth gives 1 Mana on every 2nd weapon trigger
    const B = E.battle(kit(['knife', 0, 0], ['moth', 1, 0]), bare, 3); let hits = 0;
    while (B.t < 10) for (const e of B.step()) if (e.e === 'act' && e.s === 0 && e.weapon) hits++;
    assert(hits >= 4 && B.sides[0].st.mana === Math.floor(hits / 2), 'moth mana on every 2nd weapon trigger');
  }
  { // boots make stamina return 25% faster
    const S = until(kit(['boots', 0, 0]), bare, .1).sides[0];
    assert(Math.abs(S.reg - .6 * 1.25) < 1e-9 && S.maxSta === 6, 'boots: +1 max stamina, 25% faster');
  }
  const slow = until(kit(['mint', 0, 0], ['mint', 1, 0], ['mint', 2, 0], ['mint', 3, 0]), kit(['berry', 0, 0]), 19).sides;
  assert(slow[1].st.chill === E.MAX_CHILL, 'chill has a cap');
  assert(until(kit(['puff', 0, 0]), bare, 19).sides[1].hp === 51, 'a single-use item acts one time');
  assert(until(kit(['pan', 0, 0], ['berry', 2, 0], ['garlic', 2, 1]), bare, .1).sides[0].its[0].add === 2, 'the pan counts touching food');
  assert(until(kit(['lantern', 0, 0], ['knife', 1, 0]), bare, .1).sides[0].its[1].crit === .15, 'the lantern lights a weapon');
  const th = until(kit(['magpie', 0, 0]), kit(['sprig', 0, 0]), 4).sides;
  assert(th[0].st.thorns === 1 && th[1].st.thorns === 1, 'the magpie steals');
  const dry = until(kit(['hatchet', 0, 0], ['hatchet', 2, 0], ['hatchet', 0, 3], ['hatchet', 2, 3], ['water', 3, 2]), { ...bare, hp: 900 }, 15).sides[0];
  assert(dry.its.find(i => i.k === 'water').used, 'spring water answers low stamina');
  const belt = kit(); belt.board.push({ id: 9, k: 'belt', r: 1, x: 5, y: 0 });
  assert(until(belt, bare, .1).sides[0].maxSta === 6, 'the belt adds stamina');
  for (const k in E.ITEMS) { const d = E.ITEMS[k]; assert(d.n && d.tags.length && d.c >= 0 && (d.bag || d.r === 3 || d.c), k); for (const [a, b, to] of E.RECIPES) assert(E.ITEMS[a] && E.ITEMS[b] && E.ITEMS[to].r === 3 && [a, b].some(q => E.ITEMS[q].s.join() === E.ITEMS[to].s.join()), 'recipe ' + to); }
  // Merges depend on where items sit, never on the order of the list. Each item combines one time.
  const pile = (...ks) => ks.map(([k, x, y, r = 0], i) => ({ id: 10 + i, k, x, y, r })).concat({ id: 1, k: 'pack', r: 0, x: 0, y: 0 }, { id: 2, k: 'pack', r: 0, x: 0, y: 3 });
  const R = E.rng(4), mix = a => a.map(v => [R(), v]).sort((p, q) => p[0] - q[0]).map(v => v[1]);
  const look = b => { const m = E.merge(b); return JSON.stringify([m.made, m.board.map(p => [p.id, p.k, p.x, p.y]).sort((p, q) => p[0] - q[0]), E.links(b).map(l => [l.x, l.y, l.on])]); };
  const cases = [
    [pile(['berry', 0, 0], ['honey', 1, 0], ['tonic', 2, 0]), ['jam'], 1],      // honey goes left first
    [pile(['tonic', 0, 0], ['honey', 1, 0], ['berry', 2, 0]), ['elixir'], 1],
    [pile(['cap', 0, 1], ['knife', 1, 0], ['cap', 1, 2]), ['venom'], 1],        // one knife, two caps
    [pile(['knife', 0, 0], ['cap', 1, 0], ['puff', 2, 0], ['cap', 2, 1]), ['venom', 'spore'], 1],      // the waiting puff takes the next cap
  ];
  for (const [b, made, waits] of cases) {
    assert.deepStrictEqual(E.merge(b).made, made);
    assert.equal(E.links(b).filter(l => l.on === false).length, waits, made.join());
    for (let i = 0; i < 40; i++) assert.equal(look(mix(b)), look(b), 'list order changes nothing');
  }
  for (let s = 0; s < 300; s++) { const { board } = E.opponent(s, 2 + s % 12), on = E.links(board).filter(l => l.on); assert.equal(look(mix(board)), look(board)); assert.deepStrictEqual(E.merge(board).made, on.map(l => l.to), 'the red marks are the merges'); }
  assert(!E.RECIPES.some(r => E.ITEMS[r[0]].r === 3 || E.ITEMS[r[1]].r === 3), 'a combined item is never a part, so one pass is enough');
  // Reserved shop items stay. Bought ones do not.
  const s1 = E.rollShop(R, 3); s1[1].held = true; s1[3].held = true; s1[3].gone = true; s1[1].r = 2;
  const s2 = E.rollShop(R, 4, s1);
  assert(s2.length === 5 && s2[1] === s1[1] && s2[3] !== s1[3] && !s2[3].gone && !s2[3].held && s2[0] !== s1[0], 'reserve');
  for (const k in E.ITEMS) if (k !== 'pack') assert(E.sellPrice(k) >= 1 && E.sellPrice(k) <= Math.ceil(E.ITEMS[k].c / 2), k + ': sells for at least 1, never at a profit');
  // The shop leans toward the resources in the bag. Weapons, armor and pets do not pull it.
  const of = (...ks) => ks.map(k => ({ k })), pull = (ks, k) => E.lean(of(...ks), k);
  for (const k in E.ITEMS) { assert.equal(pull([], k), 1); assert.equal(pull(['hatchet', 'bow', 'knife', 'buckler', 'vest', 'bird', 'shell', 'cabbage'], k), 1, k + ': a group of items is not a resource'); }
  const up = [0, 1, 2, 3, 4, 5].map(n => pull(Array(n).fill('cap'), 'vial')), gain = up.slice(1).map((v, i) => v - up[i]);
  assert(gain.every((g, i) => g > 0 && (!i || g < gain[i - 1])) && up[5] < 1 + E.LEAN.max, 'each item adds less than the one before');
  assert(pull(['crystal'], 'wand') > 1 && pull(['wand'], 'crystal') > 1 && pull(['dew'], 'sack') > 1, 'makers, spenders and helpers pull each other');
  assert(pull(['cap'], 'mortar') > 1 && pull(['vial'], 'mortar') === 1 && pull(['mortar'], 'cap') === 1, 'the mortar follows the plants it speeds up');
  assert(pull(['venom'], 'cap') > 1, 'combined items count');
  for (const k in E.ITEMS) {      // a resource on the card puts the item in the list, unless the item only protects from it
    const d = E.ITEMS[k], said = [...JSON.stringify(d.t).matchAll(/(?:gain|inflict|spend|and|,) \d+ (mana|poison|chill|thorns|luck|might|regen)/gi)].map(m => m[1].toLowerCase());
    if (k !== 'tonic') for (const q of said) assert(d.res.includes(q), `${k}: ${q}`);
    if (d.pay) assert(d.res.includes(d.pay[0]), k);
  }
  const tally = b => { const R = E.rng(8), n = { bag: 0, r0: 0, r1: 0, r2: 0, hit: 0 }; for (let i = 0; i < 20000; i++) for (const e of E.rollShop(R, 7, [], b)) { const d = E.ITEMS[e.k]; d.bag ? n.bag++ : n['r' + d.r]++; if (d.res.includes('poison')) n.hit++; } return n; };
  const flat = tally([]), tilt = tally(of('cap', 'cap', 'vial'));
  for (const q of ['bag', 'r0', 'r1', 'r2']) assert.equal(tilt[q], flat[q], 'the lean never changes rarity or the number of bags');
  assert(tilt.hit > flat.hit * 1.2 && tilt.hit < flat.hit * 1.6, 'a slight lean');
  // Every effect has a line on the card, and every line has an effect.
  for (const k in E.ITEMS) { const d = E.ITEMS[k]; for (const [hook, line] of [['start', 'start'], ['act', 'act'], ['hit', 'hit'], ['guard', 'guard'], ['low', 'low'], ['thirst', 'thirst'], ['ward', 'ward'], ['dry', 'dry'], ['star', 'star'], ['dia', 'dia'], ['inside', 'inside']]) assert(!d[hook] === !d.t[line], `${k}: ${hook} and its text`); }
  // Patterns: they draw the real shape, hold a slot for each effect, and never cover the item itself.
  const key = c => c[0] + ',' + c[1];
  for (const k in E.ITEMS) {
    const d = E.ITEMS[k];
    assert(!d.p === !(d.star || d.dia), k + ': a pattern needs an effect');
    if (!d.p) continue;
    assert(new Set(d.p.map(r => r.length)).size === 1, k + ': rows have one length');
    const own = d.p.flatMap((r, y) => [...r].map((c, x) => [x, y, c])).filter(c => c[2] === 'X'), x0 = Math.min(...own.map(c => c[0])), y0 = Math.min(...own.map(c => c[1]));
    assert.deepStrictEqual(own.map(c => key([c[0] - x0, c[1] - y0])).sort(), E.shape(k, 0).cells.map(key).sort(), k + ': pattern shows the shape');
    for (let r = 0; r < 4; r++) {
      const me = new Set(E.shape(k, r).cells.map(key)), sl = E.slots(k, r);
      assert(sl.every(c => !me.has(key(c))) && new Set(sl.map(key)).size === sl.length, k + ': slots stay outside the item');
      for (const t of ['star', 'dia']) assert(sl.some(c => c[2] === t) === !!d[t], k + ': ' + t);
    }
  }
  assert.deepStrictEqual(E.slots('stone', 1).map(key).sort(), ['-1,0', '0,-1', '0,1'], 'slots turn with the item');
  assert(until(kit(['stone', 1, 0], ['hatchet', 2, 0]), bare, .1).sides[0].its.find(i => i.k === 'hatchet').add === 1, 'a star works on its slot');
  assert(until(kit(['stone', 1, 1], ['sling', 1, 2]), bare, .1).sides[0].its[1].add === 1 && until(kit(['stone', 1, 2], ['sling', 1, 0]), bare, .1).sides[0].its[0].add === 0, 'touching is not enough without a slot');
  const two = E.aims(kit(['lantern', 0, 0], ['knife', 1, 0]).board).filter(a => a.on);
  assert(two.length === 2 && two.filter(a => a.first).length === 1, 'one item in two slots counts one time');
  assert(until(kit(['cabbage', 0, 0], ['berry', 0, 2]), bare, 3.3).sides[0].sum.cabbage.block === 1, 'a diamond hears the item in it');
  // Mana and other resources that items use up.
  const st = (a, sec, b = bare) => until(a, b, sec).sides[0];
  assert(st(kit(['dew', 0, 0], ['rune', 1, 0]), 2.9).st.mana === 2 && st(kit(['dew', 0, 0], ['rune', 1, 0]), 2.9).blk === 8, 'a spender uses up mana');
  assert(st(kit(['dew', 0, 0], ['rune', 1, 0]), 12).blk === 16 && st(kit(['rune', 1, 0]), 12).blk === 0, 'a spender waits without mana');
  const sip = st(kit(['rune', 0, 0], ['flask', 1, 0]), 2.9); assert(sip.st.mana === 5 && sip.blk === 8, 'the flask refills');
  assert(st(kit(['wand', 0, 0]), 2).sum.wand.dmg < 5 && st(kit(['wand', 0, 0], ['dew', 1, 0]), 2).sum.wand.dmg >= 7, 'a weapon strikes without mana, and harder with it');
  const need = kit(['rune', 3, 0], ['rune', 0, 1], ['dew', 0, 0]);      // 4 mana feed both runes
  const solo = kit(['rune', 2, 0], ['orb', 0, 3], ['dew', 0, 0]);      // the rune triggers first, so the orb never gets 3
  assert(st(need, 2.9).blk === 16 && !st(solo, 6).sum.orb, 'mana goes to the item that asks first');
  const rich2 = kit(['dew', 3, 0], ['rune', 0, 0], ['rune', 1, 0], ['rune', 2, 0]), got = b => JSON.stringify(st(b, 2.9).its.map(i => [i.id, i.p > 0]));
  for (let i = 0; i < 30; i++) assert.equal(got({ ...rich2, board: mix(rich2.board) }), got(rich2), 'if mana is short, the top left item gets it');
  for (const k in E.ITEMS) { const d = E.ITEMS[k]; if (!d.pay) continue; const name = d.pay[0][0].toUpperCase() + d.pay[0].slice(1); assert((d.w ? d.t.hit : d.t.act).startsWith(`Spend ${d.pay[1]} ${name}: `), k + ': the card states the cost'); }
  // A battle does not depend on the order of the list.
  for (let s = 0; s < 120; s++) { const a = E.opponent(s, 4 + s % 9), b = E.opponent(s + 500, 4 + s % 9), x = run(a, b, s), y = run({ ...a, board: mix(a.board) }, b, s); assert(x.t === y.t && x.sides[0].hp === y.sides[0].hp, 'battle order'); }
  assert(new Set(E.RECIPES.map(r => r.slice(0, 2).sort().join())).size === E.RECIPES.length, 'each pair makes one item');
  // The Run: the save object and its rules. Each check makes its own run and rng, so the report below does not move.
  {
    const { Run } = E, js = JSON.stringify, copy = o => JSON.parse(js(o)), m = i => ({ from: 'm', i });
    const S = Run.create(5), R5 = E.rng(5);
    assert.deepStrictEqual(Object.keys(S), ['v', 'seed', 'rng', 'round', 'wins', 'lives', 'gold', 'board', 'stash', 'shop', 'rolls', 'nid', 'phase'], 'a new run has the old save shape');
    assert.deepStrictEqual(S.shop, E.rollShop(R5, 1, [], E.starter()), 'the first shop');
    assert(S.gold === 10 && S.rng === R5.s && js(Run.create(5)) === js(S) && js(copy(S)) === js(S), 'a new run is the same every time');
    // Buy into the board and the stash. Pieces pushed off the board go to the stash.
    S.gold = 20; S.shop[0] = { k: 'stone', r: 0, price: 3, sale: false }; S.shop[1] = { k: 'cap', r: 1, price: 4, sale: false };
    let res = Run.place(S, m(0), 2, 2, 0);
    assert(res.ok && res.out[0].k === 'knife' && S.gold === 17 && S.nid === 11 && S.shop[0].gone, 'buy onto the board');
    assert.deepStrictEqual(Object.keys(S.board.find(p => p.id === 10)), ['id', 'k', 'x', 'y', 'r'], 'a bought piece');
    assert.deepStrictEqual(S.stash, [{ id: 2, k: 'knife', r: 0 }], 'a pushed piece goes to the stash');
    res = Run.stash(S, m(1));
    assert(res.ok && S.gold === 13 && S.nid === 12 && js(S.stash.at(-1)) === js({ id: 11, k: 'cap', r: 1 }), 'buy into the stash');
    assert(!Run.find(S, m(1)) && Run.find(S, m(2)).id === -1, 'a bought card is gone');
    // Short of gold: nothing changes.
    S.gold = 1; let before = js(S);
    assert.deepStrictEqual(Run.place(S, m(2), 4, 3, 0), { ok: false, need: S.shop[2].price - 1 });
    assert.deepStrictEqual(Run.stash(S, m(2)), { ok: false, need: S.shop[2].price - 1 });
    assert(js(S) === before, 'buying needs gold');
    // Sell and stash. The main pack stays.
    for (const f of [Run.sell, Run.stash]) assert.deepStrictEqual(f(S, { from: 'b', id: 1 }), { ok: false, why: 'pack' });
    assert(js(S) === before, 'the pack cannot be sold or stashed');
    Run.sell(S, { from: 's', id: 2 });
    assert(S.gold === 1 + E.sellPrice('knife') && !S.stash.some(p => p.id === 2), 'sell from the stash');
    Run.stash(S, { from: 'b', id: 10 });
    assert(!S.board.some(p => p.id === 10) && js(S.stash.at(-1)) === js({ id: 10, k: 'stone', r: 0 }), 'stash a board piece');
    Run.place(S, { from: 's', id: 10 }, 2, 2, 1);
    assert(!S.stash.some(p => p.id === 10) && S.board.find(p => p.id === 10).r === 1, 'drop a stash piece on the board');
    const o = E.opponent(0, 8), belt = o.board.find(p => p.k === 'belt'), T = { ...Run.create(1), board: o.board, gold: 0 };
    Run.sell(T, { from: 'b', id: belt.id });
    assert(T.gold === E.sellPrice('belt') && T.stash.length === 2 && T.stash.every(p => 'x' in p), 'a sold bag leaves its items in the stash, as they were');
    // Turn shop and stash items. A board piece is turned by game.js.
    Run.turn(S, m(2)); Run.turn(S, { from: 's', id: 11 });
    assert(S.shop[2].r === 1 && S.stash.find(p => p.id === 11).r === 2 && !Run.turn(S, { from: 'b', id: 10 }), 'turn');
    // Reserve and reroll.
    S.gold = 9; const kept = S.shop[3];
    assert(Run.hold(S, 3).held && Run.reroll(S) && S.shop[3] === kept && S.gold === 8 && S.rolls === 1, 'a reserved item stays');
    assert(!Run.hold(S, 3).held && js(S).includes('"held":false'), 'release');
    S.rolls = 4; Run.reroll(S);
    assert(S.gold === 6 && S.rolls === 5, 'the fifth reroll costs 2');
    S.gold = 1; before = js(S);
    assert(!Run.canReroll(S) && !Run.reroll(S) && js(S) === before, 'a reroll needs gold');
    S.gold = 9; S.shop.forEach(e => { e.held = true; }); before = js(S);
    assert(!Run.canReroll(S) && !Run.reroll(S) && js(S) === before, 'no reroll when every item is reserved');
    // Settle: score, merge, next round, income with the Coin purse, then a shop that leans toward the merged bag.
    const settled = (won, board) => {
      const U = { ...Run.create(7), round: 3, gold: 2, rolls: 3, phase: 'battle', board }, was = copy(U), mm = E.merge(was.board), Rs = E.rng(was.rng);
      const shop = E.rollShop(Rs, 4, was.shop, mm.board), end = Run.settle(U, won);
      assert.deepStrictEqual(U.board, mm.board, 'merge first');
      assert(end.pay === E.income(4) + board.filter(p => p.k === 'purse').length && U.gold === 2 + end.pay, 'income');
      assert(js(U.shop) === js(shop) && U.rng === Rs.s && U.round === 4 && U.rolls === 0 && U.phase === 'shop', 'the next shop');
      assert.deepStrictEqual([U.wins, U.lives], won ? [1, E.LIVES] : [0, E.LIVES - 1]);
      return end;
    };
    const pair = E.starter().concat({ id: 8, k: 'cap', x: 1, y: 2, r: 0 }, { id: 9, k: 'purse', x: 1, y: 3, r: 0 });
    assert.deepStrictEqual(settled(true, pair).made, ['venom'], 'settle after a win');
    assert(settled(false, E.starter()).pay === E.income(4), 'settle after a loss');
    // Run over: no income, no shop, no rng.
    for (const [won, wins, lives] of [[false, 3, 1], [true, E.MAX_WINS - 1, 2]]) {
      const U = { ...Run.create(3), wins, lives }, was = js(U.shop), seed = U.rng, end = Run.settle(U, won);
      assert(end.over && !end.pay && U.rng === seed && js(U.shop) === was && Run.over(U), 'run over');
    }
    assert(!Run.over({ wins: E.MAX_WINS - 1, lives: 1 }) && Run.over({ wins: E.MAX_WINS, lives: 1 }) && Run.over({ wins: 0, lives: 0 }), 'the run-over rule');
    // Fight: one warning without a weapon. The battle uses the old seeds.
    const F = { ...Run.create(2), board: [E.starter()[0]] };
    assert(!Run.fight(F) && F.warned && Run.fight(F) && F.phase === 'battle' && !F.warned && Object.keys(F).at(-1) === 'warned', 'the warning');
    const seed = Math.imul(F.seed ^ 0x9e3779b9, F.round * 2 + 1) | 0, { foe, B } = Run.match(F), B2 = run({ board: F.board, hp: E.maxHp(F.round) }, foe, seed ^ 77);
    assert.deepStrictEqual(foe, E.opponent(seed, F.round));
    while (!B.done) B.step();
    assert(B.t === B2.t && B.winner === B2.winner && B.sides[1].hp === B2.sides[1].hp, 'match uses the old seeds');
    assert(Run.earn(3, [{ k: 'purse' }], .7) === E.income(3) * .7 + 1 && [...Array(20)].every((_, i) => Run.earn(i + 1, []) === E.income(i + 1)), 'opponents earn the same way');
  }
  console.log('rules: ok');
}

// --- balance: equal budgets, so a win rate far from 50% marks a strong or weak item ---
const items = {}, styles = {}, time = {};
for (let round = 1; round <= 13; round += 2) {
  let T = 0, N = 250, tired = 0;
  for (let i = 0; i < N; i++) {
    const a = E.opponent(i * 31 + round * 7919, round, 1), b = E.opponent(i * 57 + round * 104729 + 1, round, 1), B = run(a, b, i);
    T += B.t; if (B.t > E.FATIGUE) tired++;
    [a, b].forEach((o, s) => {
      const w = B.winner === s ? 1 : 0, st = styles[o.style] || (styles[o.style] = [0, 0]); st[0] += w; st[1]++;
      for (const k of new Set(o.board.map(p => p.k))) { const e = items[k] || (items[k] = [0, 0]); e[0] += w; e[1]++; }
    });
  }
  time[round] = `${(T / N).toFixed(1)}s, fatigue ${(100 * tired / N).toFixed(0)}%`;
}
const pct = o => Object.entries(o).map(([k, [w, n]]) => [k, Math.round(100 * w / n), n]).sort((a, b) => b[1] - a[1]).map(e => `${e[0]} ${e[1]}% (${e[2]})`).join('\n  ');
console.log('battle length by round', time);
console.log('styles\n  ' + pct(styles));
console.log('items\n  ' + pct(items));

// --- difficulty: the share of full runs won by shoppers of a given budget ---
for (const skill of [.85, 1, 1.15, 1.3]) {
  let won = 0, wins = 0; const N = 60;
  for (let i = 0; i < N; i++) {
    let w = 0, l = 0, r = 1;
    while (!E.Run.over({ wins: w, lives: E.LIVES - l })) { run(E.opponent(i * 13 + 5, r, skill), E.opponent(i * 1009 + r * 31 + 3, r), i * 99 + r).winner === 0 ? w++ : l++; r++; }
    wins += w; if (w === E.MAX_WINS) won++;
  }
  console.log(`budget x${skill}: ${Math.round(100 * won / N)}% of runs won, ${(wins / N).toFixed(1)} wins on average`);
}
