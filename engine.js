// Thornpack engine: items, board rules, battle simulation, opponents.
// No DOM access here, so test/sim.js can run the same code in Node.
(function (root) {
'use strict';

const W = 7, H = 6;               // board size in cells
const MAX_WINS = 10, LIVES = 5;

/* ---------- seeded random ---------- */
// The state is a plain number on an object, so a run can be saved and resumed.
function rng(seed) {
  const r = () => {
    r.s = (r.s + 0x6D2B79F5) | 0;
    let t = Math.imul(r.s ^ (r.s >>> 15), 1 | r.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.s = seed | 0;
  return r;
}
const pick = (R, a) => a[Math.floor(R() * a.length)];

/* ---------- items ----------
 n name, c cost, r rarity (0 common, 1 rare, 2 epic, 3 combined only), s shape,
 tags, cd cooldown in seconds, w weapon {d:[min,max], sta, ranged},
 t rules text: one entry per trigger, named after its hook (plus always). [label, text] replaces the usual label.
 The card adds the weapon, ranged and critical lines itself, from the numbers.
 Hooks: start, act (on cooldown, or a single time with `once`), hit (weapon landed), guard (reduce a hit),
 low (once, below half health), thirst (once, when a weapon lacks stamina), ward (chance to resist Poison),
 A pattern `p` draws the slots around an item: X the item itself, * a star slot, o a diamond slot.
 pay [resource, n]: the item uses up n of mana, luck or thorns. An item on a cooldown waits until it can pay.
 A weapon always strikes, and its hit hook runs only if it can pay. dry (once): an item of yours lacks mana.
 star {on: filter, go(target, me)}: a change applied before the battle for each item in a star slot.
 dia {on: filter, go(B, S, me, target)}: runs each time an item in a diamond slot triggers.
 An item that covers several slots of one kind counts one time. A bag can have start and inside. */
const weapon = o => o.d.tags.includes('weapon');
const plant = o => o.d.tags.includes('plant');
const food = o => o.d.tags.includes('food');
const pet = o => o.d.tags.includes('pet');
const magic = o => o.d.tags.includes('magic');
const timed = f => o => !!o.d.cd && f(o);         // only items that trigger on a cooldown

const ITEMS = {
  // weapons
  knife:   { n: 'Pruning knife', c: 3, r: 0, s: ['X', 'X'], tags: ['weapon', 'blade'], cd: 1.5, w: { d: [2, 4], sta: .6 }, t: {} },
  sling:   { n: 'Slingshot', c: 4, r: 0, s: ['X', 'X'], tags: ['weapon', 'ranged'], cd: 2, w: { d: [3, 5], sta: .7, ranged: 1 }, t: {} },
  whip:    { n: 'Bramble whip', c: 5, r: 1, s: ['XX', 'X.'], tags: ['weapon', 'plant'], cd: 2, w: { d: [3, 5], sta: .9 }, t: { hit: 'Inflict 1 Poison' }, hit: (B, S, it) => B.poison(S, 1, it) },
  hatchet: { n: 'Hatchet', c: 6, r: 1, s: ['XX', 'X.', 'X.'], tags: ['weapon', 'blade'], cd: 2.5, w: { d: [8, 11], sta: 1.4 }, t: {} },
  bow:     { n: 'Yew bow', c: 7, r: 1, s: ['X', 'X', 'X'], tags: ['weapon', 'ranged'], cd: 2.2, w: { d: [6, 8], sta: 1.2, ranged: 1 }, t: {}, crit: .1 },
  hive:    { n: 'Angry beehive', c: 8, r: 2, s: ['XX', 'XX'], tags: ['weapon', 'ranged', 'pet'], cd: 2.4, w: { d: [3, 5], sta: 0, ranged: 1 }, p: ['*..*', '.XX.', '.XX.', '*..*'], t: { hit: 'Inflict 1 Poison', star: ['Each plant', 'This hive triggers 10% faster'] }, star: { on: plant, go: (o, me) => { me.spd += .1; } }, hit: (B, S, it) => B.poison(S, 1, it) },
  sickle:  { n: 'Sickle', c: 4, r: 0, s: ['XX', '.X'], tags: ['weapon', 'blade'], cd: 1.8, w: { d: [3, 5], sta: .7 }, p: ['.**.', '*XX.', '..X*'], t: { hit: 'Heal 1', star: ['Each plant', 'This sickle deals +1 damage'] }, star: { on: plant, go: (o, me) => { me.add += 1; } }, hit: (B, S, it) => B.heal(S, 1, it) },
  pan:     { n: 'Frying pan', c: 5, r: 0, s: ['XX', 'XX', 'X.'], tags: ['weapon'], cd: 2.4, w: { d: [5, 7], sta: 1.1 }, p: ['.**.', '*XX*', '*XX*', '.X..'], t: { star: ['Each food', 'This pan deals +1 damage'] }, star: { on: food, go: (o, me) => { me.add += 1; } } },
  fork:    { n: 'Garden fork', c: 6, r: 1, s: ['X', 'X', 'X', 'X'], tags: ['weapon', 'blade'], cd: 2.1, w: { d: [6, 9], sta: 1 }, t: { hit: 'Destroy 3 Block' }, hit: (B, S) => B.pierce(S, 3) },
  frost:   { n: 'Frost wand', c: 6, r: 1, s: ['X', 'X'], tags: ['weapon', 'ranged', 'frost'], cd: 2.2, w: { d: [3, 5], sta: .8, ranged: 1 }, t: { hit: 'Inflict 1 Chill' }, hit: (B, S) => B.chill(S, 1) },
  xbow:    { n: 'Crossbow', c: 9, r: 2, s: ['XXX', '.X.'], tags: ['weapon', 'ranged'], cd: 3.6, w: { d: [13, 17], sta: 1.8, ranged: 1 }, t: {}, crit: .15 },
  fox:     { n: 'Fox', c: 8, r: 2, s: ['XX', 'X.'], tags: ['weapon', 'pet'], cd: 1.9, w: { d: [4, 6], sta: 0 }, p: ['.**.', '.XX*', '.X..'], t: { star: ['Each food', 'This fox triggers 10% faster'] }, star: { on: food, go: (o, me) => { me.spd += .1; } }, crit: .15 },
  burr:    { n: 'Burr mace', c: 7, r: 1, s: ['XX', 'XX'], tags: ['weapon', 'plant'], cd: 2.4, w: { d: [6, 9], sta: 1.2 }, pay: ['thorns', 1], t: { hit: 'Spend 1 Thorns: deal 5 more damage' }, hit: (B, S, it) => B.harm(S, 5, it) },
  wand:    { n: 'Spark wand', c: 4, r: 0, s: ['X', 'X'], tags: ['weapon', 'ranged', 'magic'], cd: 1.9, w: { d: [2, 4], sta: .5, ranged: 1 }, pay: ['mana', 2], t: { hit: 'Spend 2 Mana: deal 5 more damage' }, hit: (B, S, it) => B.harm(S, 5, it) },
  staff:   { n: 'Moon staff', c: 9, r: 2, s: ['X', 'X', 'X'], tags: ['weapon', 'ranged', 'magic'], cd: 2.6, w: { d: [5, 8], sta: .9, ranged: 1 }, pay: ['mana', 4], p: ['*.*', '.X.', '.X.', '*X*'], t: { hit: 'Spend 4 Mana: deal 11 more damage', star: ['Each magic item', 'This staff triggers 10% faster'] }, hit: (B, S, it) => B.harm(S, 11, it), star: { on: magic, go: (o, me) => { me.spd += .1; } } },
  // plants and food
  dew:     { n: 'Moondew', c: 2, r: 0, s: ['X'], tags: ['plant', 'magic'], t: { start: 'Gain 4 Mana' }, start: (B, S, it) => B.buff(S, 'mana', 4, it) },
  lily:    { n: 'Moon lily', c: 5, r: 1, s: ['X', 'X'], tags: ['plant', 'magic'], cd: 4, p: ['.o.', 'oXo', '.X.'], t: { act: 'Gain 1 Mana', dia: ['Plant triggers', 'Gain 1 Mana'] }, act: (B, S, it) => B.buff(S, 'mana', 1, it), dia: { on: timed(plant), go: (B, S, it) => B.buff(S, 'mana', 1, it) } },
  dandy:   { n: 'Dandelion', c: 4, r: 0, s: ['X', 'X'], tags: ['plant'], cd: 3.5, pay: ['luck', 2], t: { start: 'Gain 2 Luck', act: 'Spend 2 Luck: heal 10' }, start: (B, S, it) => B.buff(S, 'luck', 2, it), act: (B, S, it) => B.heal(S, 10, it) },
  acorn:   { n: 'Acorn', c: 1, r: 0, s: ['X'], tags: ['plant'], t: { start: 'Gain 4 Block' }, start: (B, S, it) => B.block(S, 4, it) },
  mint:    { n: 'Frostmint', c: 3, r: 0, s: ['X'], tags: ['plant', 'frost'], cd: 4.5, t: { act: 'Inflict 1 Chill' }, act: (B, S) => B.chill(S, 1) },
  puff:    { n: 'Puffball', c: 3, r: 0, s: ['X'], tags: ['plant'], cd: 5, once: true, t: { act: 'Deal 9 damage' }, act: (B, S, it) => B.harm(S, 9, it) },
  corn:    { n: 'Popping corn', c: 4, r: 0, s: ['X', 'X'], tags: ['plant', 'food'], cd: 3.6, t: { act: 'Deal 4 damage' }, act: (B, S, it) => B.harm(S, 4, it) },
  cabbage: { n: 'Cabbage', c: 4, r: 0, s: ['XX', 'XX'], tags: ['plant', 'food'], cd: 3.4, p: ['.oo.', '.XX.', '.XX.', '.oo.'], t: { act: 'Gain 5 Block', dia: ['Food triggers', 'Gain 1 Block'] }, act: (B, S, it) => B.block(S, 5, it), dia: { on: timed(food), go: (B, S, it) => B.block(S, 1, it) } },
  cactus:  { n: 'Cactus', c: 5, r: 1, s: ['X', 'X'], tags: ['plant'], cd: 5, t: { start: 'Gain 2 Thorns', act: 'Gain 1 Thorns' }, start: (B, S, it) => B.buff(S, 'thorns', 2, it), act: (B, S, it) => B.buff(S, 'thorns', 1, it) },
  sun:     { n: 'Sunflower', c: 5, r: 1, s: ['X', 'X', 'X'], tags: ['plant'], cd: 3.6, p: ['***', '*X*', '.X.', '.X.'], t: { act: 'Heal 3', star: ['Plants', 'Trigger 15% faster'] }, act: (B, S, it) => B.heal(S, 3, it), star: { on: timed(plant), go: o => { o.spd += .15; } } },
  truffle: { n: 'Golden truffle', c: 6, r: 2, s: ['X'], tags: ['plant', 'food'], t: { start: 'Gain 1 Might, 2 Luck and 1 Regen' }, start: (B, S, it) => { B.buff(S, 'might', 1, it); B.buff(S, 'luck', 2, it); B.buff(S, 'regen', 1, it); } },
  berry:   { n: 'Blueberries', c: 2, r: 0, s: ['X'], tags: ['plant', 'food'], cd: 3.2, t: { act: 'Heal 3' }, act: (B, S, it) => B.heal(S, 3, it) },
  garlic:  { n: 'Garlic', c: 3, r: 0, s: ['X'], tags: ['plant', 'food'], cd: 3.5, t: { act: 'Gain 3 Block and remove 1 Poison from you' }, act: (B, S, it) => { B.block(S, 3, it); S.st.poison = Math.max(0, S.st.poison - 1); } },
  carrot:  { n: 'Carrot', c: 3, r: 0, s: ['X', 'X'], tags: ['plant', 'food'], cd: 3.6, t: { act: 'Gain 1 Luck and heal 1' }, act: (B, S, it) => { B.buff(S, 'luck', 1, it); B.heal(S, 1, it); } },
  banana:  { n: 'Banana', c: 3, r: 0, s: ['X.', 'XX'], tags: ['plant', 'food'], cd: 3.5, t: { act: 'Heal 3 and restore 1 stamina' }, act: (B, S, it) => { B.heal(S, 3, it); B.stam(S, 1); } },
  sprig:   { n: 'Thorn sprig', c: 2, r: 0, s: ['X'], tags: ['plant'], t: { start: 'Gain 2 Thorns' }, start: (B, S, it) => B.buff(S, 'thorns', 2, it) },
  clover:  { n: 'Lucky clover', c: 2, r: 0, s: ['X'], tags: ['plant'], t: { start: 'Gain 2 Luck' }, start: (B, S, it) => B.buff(S, 'luck', 2, it) },
  cap:     { n: 'Death cap', c: 4, r: 1, s: ['X'], tags: ['plant'], cd: 3.4, t: { act: 'Inflict 1 Poison' }, act: (B, S, it) => B.poison(S, 1, it) },
  pepper:  { n: 'Hot pepper', c: 4, r: 1, s: ['X', 'X'], tags: ['plant', 'food'], cd: 4.2, t: { act: 'Gain 1 Might' }, act: (B, S, it) => B.buff(S, 'might', 1, it) },
  honey:   { n: 'Honey jar', c: 4, r: 1, s: ['X', 'X'], tags: ['food'], cd: 4.5, p: ['*.*', '.X.', '.X.', '*.*'], t: { act: 'Gain 1 Regen', star: ['Food', 'Triggers 10% faster'] }, act: (B, S, it) => B.buff(S, 'regen', 1, it), star: { on: timed(food), go: o => { o.spd += .1; } } },
  pumpkin: { n: 'Prize pumpkin', c: 5, r: 1, s: ['XX', 'XX'], tags: ['plant', 'food'], p: ['*XX*', '*XX*'], t: { start: '+18 health for this combat', star: ['Each food', '+4 more health'] }, start: (B, S, it) => { const n = 18 + 4 * it.stars; S.max += n; S.hp += n; }, star: { on: food, go: () => {} } },
  // protection
  buckler: { n: 'Wooden buckler', c: 5, r: 0, s: ['XX', 'XX'], tags: ['armor'], t: { start: 'Gain 6 Block', guard: '30% chance to take 5 less damage' }, start: (B, S, it) => B.block(S, 6, it), guard: (B, S, it) => B.R() < .3 ? 5 : 0 },
  boots:   { n: 'Trail boots', c: 4, r: 0, s: ['X.', 'XX'], tags: ['armor'], t: { start: 'Gain 5 Block', always: '+1 max stamina. Stamina returns 25% faster.' }, start: (B, S, it) => { B.block(S, 5, it); S.maxSta++; S.sta++; S.reg *= 1.25; } },
  vest:    { n: 'Bark vest', c: 7, r: 1, s: ['XX', 'XX', 'XX'], tags: ['armor'], t: { start: 'Gain 36 Block' }, start: (B, S, it) => B.block(S, 36, it) },
  pot:     { n: 'Pot helmet', c: 4, r: 0, s: ['XX'], tags: ['armor'], t: { start: 'Gain 8 Block', guard: ['Critical hit on you', 'Take 6 less damage'] }, start: (B, S, it) => B.block(S, 8, it), guard: (B, S, it, crit) => crit ? 6 : 0 },
  cloak:   { n: 'Wool cloak', c: 6, r: 1, s: ['XX', 'XX'], tags: ['armor'], t: { start: 'Gain 14 Block', ward: '40% chance to resist Poison and Chill' }, start: (B, S, it) => B.block(S, 14, it), ward: .4 },
  shell:   { n: 'Turtle shell', c: 9, r: 2, s: ['XXX', 'XXX'], tags: ['armor', 'pet'], cd: 3, t: { start: 'Gain 22 Block', act: 'Gain 5 Block' }, start: (B, S, it) => B.block(S, 22, it), act: (B, S, it) => B.block(S, 5, it) },
  rune:    { n: 'Rune stone', c: 4, r: 1, s: ['X'], tags: ['armor', 'magic'], cd: 2.8, pay: ['mana', 2], t: { act: 'Spend 2 Mana: gain 8 Block' }, act: (B, S, it) => B.block(S, 8, it) },
  hat:     { n: 'Wizard hat', c: 6, r: 1, s: ['.X.', 'XXX'], tags: ['armor', 'magic'], p: ['.*X*.', '*XXX*'], t: { start: 'Gain 8 Block and 2 Mana', star: ['Magic items', 'Trigger 20% faster'] }, start: (B, S, it) => { B.block(S, 8, it); B.buff(S, 'mana', 2, it); }, star: { on: timed(magic), go: o => { o.spd += .2; } } },
  // helpers
  crystal: { n: 'Blue crystal', c: 4, r: 0, s: ['X', 'X'], tags: ['magic'], cd: 3, t: { act: 'Gain 2 Mana' }, act: (B, S, it) => B.buff(S, 'mana', 2, it) },
  flask:   { n: 'Mana flask', c: 3, r: 0, s: ['X'], tags: ['potion', 'magic'], t: { dry: 'Gain 7 Mana' }, dry: (B, S, it) => B.buff(S, 'mana', 7, it) },
  moth:    { n: 'Glow moth', c: 5, r: 1, s: ['XX'], tags: ['pet', 'magic'], cd: 3.5, p: ['oXXo'], t: { act: 'Gain 1 Luck', dia: ['Every 2nd weapon trigger', 'Gain 1 Mana'] }, act: (B, S, it) => B.buff(S, 'luck', 1, it), dia: { on: weapon, go: (B, S, it) => { if (++it.n % 2 === 0) B.buff(S, 'mana', 1, it); } } },
  owl:     { n: 'Wise owl', c: 7, r: 2, s: ['X', 'X'], tags: ['pet', 'magic'], cd: 3.4, pay: ['mana', 3], p: ['oXo', '.X.'], t: { act: 'Spend 3 Mana: gain 1 Might and 1 Regen', dia: ['Magic item triggers', 'Heal 1'] }, act: (B, S, it) => { B.buff(S, 'might', 1, it); B.buff(S, 'regen', 1, it); }, dia: { on: timed(magic), go: (B, S, it) => B.heal(S, 1, it) } },
  orb:     { n: 'Storm orb', c: 8, r: 2, s: ['XX', 'XX'], tags: ['tool', 'magic'], cd: 3.2, pay: ['mana', 3], p: ['.**.', '*XX*', '*XX*'], t: { act: 'Spend 3 Mana: deal 14 damage', star: ['Each magic item', 'This orb deals +2 damage'] }, act: (B, S, it) => B.harm(S, 14 + it.add, it), star: { on: magic, go: (o, me) => { me.add += 2; } } },
  lantern: { n: 'Lantern', c: 4, r: 1, s: ['X', 'X'], tags: ['tool'], p: ['.*.', '*X*', '*X*'], t: { star: ['Weapons', '+15% critical chance'] }, star: { on: weapon, go: o => { o.crit += .15; } } },
  drum:    { n: 'War drum', c: 6, r: 1, s: ['XX', 'XX'], tags: ['tool'], cd: 3.5, p: ['.oo.', 'oXXo', 'oXXo'], t: { act: 'All your weapons jump ahead by 1 second. Restore 1 stamina.', dia: ['Weapon triggers', 'Restore 0.4 stamina'] }, act: (B, S) => { B.rush(S, 1); B.stam(S, 1); }, dia: { on: weapon, go: (B, S) => B.stam(S, .4) } },
  snail:   { n: 'Snail', c: 4, r: 1, s: ['X'], tags: ['pet', 'frost'], cd: 4.5, t: { act: 'Gain 3 Block and inflict 1 Chill' }, act: (B, S, it) => { B.block(S, 3, it); B.chill(S, 1); } },
  magpie:  { n: 'Magpie', c: 7, r: 2, s: ['XX'], tags: ['pet'], cd: 3.5, t: { act: 'Steal 1 Might, Luck, Thorns or Regen. If there is nothing to steal, gain 1 Luck.' }, act: (B, S, it) => B.steal(S, it) },
  vial:    { n: 'Spore vial', c: 4, r: 1, s: ['X'], tags: ['potion'], t: { start: 'Inflict 2 Poison' }, start: (B, S, it) => B.poison(S, 2, it) },
  water:   { n: 'Spring water', c: 3, r: 0, s: ['X'], tags: ['potion'], t: { thirst: 'Restore 4 stamina and heal 6' }, thirst: (B, S, it) => { B.stam(S, 4); B.heal(S, 6, it); } },
  stone:   { n: 'Whetstone', c: 3, r: 0, s: ['X'], tags: ['tool'], p: ['*X*', '.*.'], t: { star: ['Weapons', 'Deal +1 damage'] }, star: { on: weapon, go: o => { o.add += 1; } } },
  mortar:  { n: 'Mortar', c: 4, r: 1, s: ['X'], tags: ['tool'], p: ['*.*', '.X.', '*.*'], t: { star: ['Plants', 'Trigger 25% faster'] }, star: { on: timed(plant), go: o => { o.spd += .25; } } },
  purse:   { n: 'Coin purse', c: 4, r: 1, s: ['X'], tags: ['tool'], t: { always: ['Start of every shop', '+1 gold'] } },
  bird:    { n: 'Hummingbird', c: 7, r: 2, s: ['XX'], tags: ['pet'], p: ['*..*', '.XX.', '*..*'], t: { star: ['Any item', 'Triggers 20% faster'] }, star: { on: timed(() => true), go: o => { o.spd += .2; } } },
  hog:     { n: 'Hedgehog', c: 7, r: 2, s: ['XX'], tags: ['pet'], cd: 3, p: ['.oo.', '.XX.'], t: { act: 'Gain 1 Thorns and 2 Block', dia: ['Weapon triggers', 'Gain 1 Block'] }, dia: { on: weapon, go: (B, S, it) => B.block(S, 1, it) }, act: (B, S, it) => { B.buff(S, 'thorns', 1, it); B.block(S, 2, it); } },
  tonic:   { n: 'Red tonic', c: 4, r: 0, s: ['X'], tags: ['potion'], t: { low: 'Heal 12 and remove 3 Poison' }, low: (B, S, it) => { B.heal(S, 12, it); S.st.poison = Math.max(0, S.st.poison - 3); } },
  // combined items
  venom:   { n: 'Venom knife', c: 8, r: 3, s: ['X', 'X'], tags: ['weapon', 'blade'], cd: 1.4, w: { d: [3, 6], sta: .6 }, t: { hit: 'Inflict 1 Poison' }, hit: (B, S, it) => B.poison(S, 1, it) },
  moon:    { n: 'Moonsteel axe', c: 11, r: 3, s: ['XX', 'X.', 'X.'], tags: ['weapon', 'blade'], cd: 2.3, w: { d: [11, 15], sta: 1.5 }, t: {}, crit: .1 },
  ember:   { n: 'Ember bow', c: 13, r: 3, s: ['X', 'X', 'X'], tags: ['weapon', 'ranged'], cd: 2, w: { d: [7, 10], sta: 1.2, ranged: 1 }, t: { hit: ['Every 2nd hit', 'Gain 1 Might'] }, hit: (B, S, it) => { if (++it.n % 2 === 0) B.buff(S, 'might', 1, it); } },
  bramble: { n: 'Bramble shield', c: 9, r: 3, s: ['XX', 'XX'], tags: ['armor', 'plant'], t: { start: 'Gain 12 Block and 2 Thorns', guard: '35% chance to take 7 less damage' }, start: (B, S, it) => { B.block(S, 12, it); B.buff(S, 'thorns', 2, it); }, guard: (B, S, it) => B.R() < .35 ? 7 : 0 },
  jam:     { n: 'Blueberry jam', c: 7, r: 3, s: ['X', 'X'], tags: ['food'], cd: 3, t: { act: 'Heal 4 and gain 1 Regen' }, act: (B, S, it) => { B.heal(S, 4, it); B.buff(S, 'regen', 1, it); } },
  winter:  { n: 'Winter sickle', c: 8, r: 3, s: ['XX', '.X'], tags: ['weapon', 'blade', 'frost'], cd: 1.7, w: { d: [4, 7], sta: .7 }, t: { hit: 'Heal 1 and inflict 1 Chill' }, hit: (B, S, it) => { B.heal(S, 1, it); B.chill(S, 1); } },
  popper:  { n: 'Popcorn pan', c: 10, r: 3, s: ['XX', 'XX', 'X.'], tags: ['weapon', 'food'], cd: 2.2, w: { d: [5, 8], sta: 1.1 }, p: ['.**.', '*XX*', '*XX*', '.X..'], t: { hit: 'Deal 2 more damage', star: ['Each food', 'This pan deals +1 damage'] }, star: { on: food, go: (o, me) => { me.add += 1; } }, hit: (B, S, it) => B.harm(S, 2, it) },
  icebolt: { n: 'Icebolt crossbow', c: 15, r: 3, s: ['XXX', '.X.'], tags: ['weapon', 'ranged', 'frost'], cd: 3.3, w: { d: [16, 20], sta: 1.7, ranged: 1 }, t: { hit: 'Inflict 2 Chill' }, crit: .2, hit: (B, S) => B.chill(S, 2) },
  spore:   { n: 'Toxic puffball', c: 7, r: 3, s: ['X'], tags: ['plant'], cd: 4, once: true, t: { act: 'Deal 9 damage and inflict 3 Poison' }, act: (B, S, it) => { B.harm(S, 9, it); B.poison(S, 3, it); } },
  elixir:  { n: 'Golden elixir', c: 8, r: 3, s: ['X', 'X'], tags: ['potion'], cd: 4.5, t: { act: 'Gain 1 Regen', low: 'Heal 16 and remove all Poison' }, act: (B, S, it) => B.buff(S, 'regen', 1, it), low: (B, S, it) => { B.heal(S, 16, it); S.st.poison = 0; } },
  spiked:  { n: 'Spiked shell', c: 14, r: 3, s: ['XXX', 'XXX'], tags: ['armor', 'pet'], cd: 3, t: { start: 'Gain 26 Block and 3 Thorns', act: 'Gain 5 Block and 1 Thorns' }, start: (B, S, it) => { B.block(S, 26, it); B.buff(S, 'thorns', 3, it); }, act: (B, S, it) => { B.block(S, 5, it); B.buff(S, 'thorns', 1, it); } },
  spell:   { n: 'Spellblade', c: 9, r: 3, s: ['X', 'X'], tags: ['weapon', 'blade', 'magic'], cd: 1.5, w: { d: [3, 5], sta: .6 }, pay: ['mana', 2], t: { start: 'Gain 4 Mana', hit: 'Spend 2 Mana: deal 6 more damage' }, start: (B, S, it) => B.buff(S, 'mana', 4, it), hit: (B, S, it) => B.harm(S, 6, it) },
  aegis:   { n: 'Rune shield', c: 11, r: 3, s: ['XX', 'XX'], tags: ['armor', 'magic'], cd: 2.8, pay: ['mana', 2], t: { start: 'Gain 10 Block and 4 Mana', act: 'Spend 2 Mana: gain 10 Block', guard: '30% chance to take 6 less damage' }, start: (B, S, it) => { B.block(S, 10, it); B.buff(S, 'mana', 4, it); }, act: (B, S, it) => B.block(S, 10, it), guard: (B, S, it) => B.R() < .3 ? 6 : 0 },
  starry:  { n: 'Starfall wand', c: 8, r: 3, s: ['X', 'X'], tags: ['weapon', 'ranged', 'magic'], cd: 1.9, w: { d: [3, 5], sta: .6, ranged: 1 }, pay: ['mana', 2], t: { start: 'Gain 5 Mana', hit: 'Spend 2 Mana: deal 6 more damage' }, start: (B, S, it) => B.buff(S, 'mana', 5, it), hit: (B, S, it) => B.harm(S, 6, it) },
  // bags
  sack:    { n: 'Starry sack', c: 6, r: 1, s: ['XX', 'XX'], bag: '#4b59a8', tags: ['bag'], t: { always: ['Bag size', '4 spaces'], inside: ['Magic items inside', 'Trigger 15% faster'] }, inside: { on: timed(magic), go: o => { o.spd += .15; } } },
  pocket:  { n: 'Pocket', c: 2, r: 0, s: ['X'], bag: '#c9879b', tags: ['bag'], t: { always: ['Bag size', '1 space'] } },
  belt:    { n: 'Trail belt', c: 6, r: 1, s: ['XXXX'], bag: '#8a6bb0', tags: ['bag'], t: { always: ['Bag size', '4 spaces'], start: '+1 max stamina' }, start: (B, S) => { S.maxSta++; S.sta++; } },
  den:     { n: 'Pet basket', c: 6, r: 1, s: ['XX', 'XX'], bag: '#3f9aa0', tags: ['bag'], t: { always: ['Bag size', '4 spaces'], inside: ['Pets inside', 'Trigger 20% faster'] }, inside: { on: o => pet(o) && o.d.cd, go: o => { o.spd += .2; } } },
  pack:    { n: 'Forager’s pack', c: 0, r: 0, s: ['XXXX', 'XXXX', 'XXXX'], bag: '#c8743a', tags: ['bag'], t: { always: ['Your main pack', 'Items only work inside a bag'] } },
  pouch:   { n: 'Side pouch', c: 3, r: 0, s: ['XX'], bag: '#d9a441', tags: ['bag'], t: { always: ['Bag size', '2 spaces'] } },
  satchel: { n: 'Satchel', c: 5, r: 0, s: ['XX', 'XX'], bag: '#b65a4a', tags: ['bag'], t: { always: ['Bag size', '4 spaces'] } },
  roll:    { n: 'Tool roll', c: 5, r: 1, s: ['XXX'], bag: '#5d7fa3', tags: ['bag'], t: { always: ['Bag size', '3 spaces'], inside: ['Weapons inside', 'Trigger 10% faster'] }, inside: { on: weapon, go: o => { o.spd += .1; } } },
  basket:  { n: 'Herb basket', c: 6, r: 1, s: ['XXX', '.X.'], bag: '#7d9a4a', tags: ['bag'], t: { always: ['Bag size', '4 spaces'], inside: ['Plants inside', 'Trigger 15% faster'] }, inside: { on: o => plant(o) && o.d.cd, go: o => { o.spd += .15; } } },
};
for (const k in ITEMS) ITEMS[k].k = k;
// The resource an item makes, so opponents can match makers and spenders.
for (const [st, ks] of Object.entries({ mana: ['dew', 'crystal', 'lily', 'moth', 'flask', 'hat', 'spell', 'aegis', 'starry'], luck: ['clover', 'carrot', 'truffle', 'moth', 'dandy'], thorns: ['sprig', 'cactus', 'hog', 'bramble', 'spiked'] })) for (const k of ks) ITEMS[k].gives = ITEMS[k].gives || st;
// Every item that makes, spends or works with a resource. The shop leans toward the resources of your build.
// Block, healing and stamina are left out, because they would stand for armor, food and weapons.
const RES = {
  mana: ['dew', 'crystal', 'lily', 'moth', 'flask', 'hat', 'wand', 'staff', 'rune', 'owl', 'orb', 'sack', 'spell', 'aegis', 'starry'],
  poison: ['cap', 'whip', 'hive', 'vial', 'venom', 'spore'],
  chill: ['mint', 'frost', 'snail', 'winter', 'icebolt'],
  thorns: ['sprig', 'cactus', 'hog', 'burr', 'bramble', 'spiked'],
  luck: ['clover', 'carrot', 'dandy', 'truffle', 'moth', 'magpie'],
  might: ['pepper', 'truffle', 'owl', 'ember'],
  regen: ['honey', 'truffle', 'owl', 'jam', 'elixir'],
};
for (const k in ITEMS) ITEMS[k].res = Object.keys(RES).filter(q => RES[q].includes(k));
// Items that speed up plants or food. They work with a resource if the bag holds a plant or food that makes it.
// Items that speed up weapons, pets or anything at all are left out, so those groups never pull the shop.
const AIDS = ['mortar', 'sun', 'basket', 'honey'];

const RECIPES = [['knife', 'cap', 'venom'], ['hatchet', 'stone', 'moon'], ['bow', 'pepper', 'ember'], ['buckler', 'sprig', 'bramble'], ['berry', 'honey', 'jam'],
  ['sickle', 'mint', 'winter'], ['pan', 'corn', 'popper'], ['xbow', 'frost', 'icebolt'], ['puff', 'cap', 'spore'], ['tonic', 'honey', 'elixir'], ['shell', 'cactus', 'spiked'],
  ['knife', 'crystal', 'spell'], ['buckler', 'rune', 'aegis'], ['wand', 'dew', 'starry']];
const recipe = (a, b) => { const r = RECIPES.find(r => (r[0] === a && r[1] === b) || (r[0] === b && r[1] === a)); return r ? r[2] : null; };

/* ---------- shapes and board ----------
 A board is a list of pieces {id, k, r, x, y}. Bags and items share the list. */
const shapeCache = {};
function shape(k, r) {
  const key = k + r;
  if (shapeCache[key]) return shapeCache[key];
  const s = ITEMS[k].s;
  let w = s[0].length, h = s.length, cells = [];
  s.forEach((row, y) => [...row].forEach((c, x) => c === 'X' && cells.push([x, y])));
  for (let i = 0; i < r; i++) { const hh = h; cells = cells.map(([x, y]) => [hh - 1 - y, x]); [w, h] = [h, w]; }
  return shapeCache[key] = { w, h, cells };
}
// The slots of an item in rotation r: [x, y, 'star' or 'dia'], measured from the corner of its shape. They can be negative.
const slotCache = {};
function slots(k, r) {
  if (slotCache[k + r]) return slotCache[k + r];
  const p = ITEMS[k].p || [], out = [];
  const own = p.flatMap((row, y) => [...row].map((c, x) => [x, y, c])).filter(c => c[2] === 'X');
  const x0 = Math.min(...own.map(c => c[0])), y0 = Math.min(...own.map(c => c[1]));
  p.forEach((row, y) => [...row].forEach((c, x) => { if (c === '*' || c === 'o') out.push([x - x0, y - y0, c === '*' ? 'star' : 'dia']); }));
  for (let i = 0; i < r; i++) { const h = shape(k, i).h; out.forEach(c => { [c[0], c[1]] = [h - 1 - c[1], c[0]]; }); }
  return slotCache[k + r] = out;
}
const isBag = p => !!ITEMS[p.k].bag;
const cellsOf = p => shape(p.k, p.r).cells.map(([x, y]) => [x + p.x, y + p.y]);
function layer(board, bags) {
  const m = new Map();
  for (const p of board) if (isBag(p) === bags) for (const [x, y] of cellsOf(p)) m.set(y * W + x, p);
  return m;
}
// Can piece p sit at its own x, y, r? `hits` lists the items it would push out.
function check(board, p) {
  const rest = board.filter(q => q.id !== p.id), cs = cellsOf(p);
  if (cs.some(([x, y]) => x < 0 || y < 0 || x >= W || y >= H)) return { ok: false, hits: [] };
  const bags = layer(rest, true);
  if (isBag(p)) return { ok: !cs.some(([x, y]) => bags.has(y * W + x)), hits: [] };
  const items = layer(rest, false), hits = new Set();
  for (const [x, y] of cs) { const q = items.get(y * W + x); if (q) hits.add(q); }
  return { ok: cs.every(([x, y]) => bags.has(y * W + x)), hits: [...hits] };
}
// Items that sit on a bag, even partly. They travel with it.
function riders(board, bag) {
  const on = new Set(cellsOf(bag).map(([x, y]) => y * W + x));
  return board.filter(p => !isBag(p) && cellsOf(p).some(([x, y]) => on.has(y * W + x)));
}
// Where rider q ends up when its bag moves from `old` to x, y, r. It turns with the bag.
function carry(q, old, x, y, r) {
  let rx = q.x - old.x, ry = q.y - old.y, qr = q.r;
  for (let br = old.r; br !== r; br = (br + 1) % 4) {
    [rx, ry] = [shape(old.k, br).h - ry - shape(q.k, qr).h, rx];
    qr = (qr + 1) % 4;
  }
  return { ...q, x: x + rx, y: y + ry, r: qr };
}
// Put p on the board. Returns {ok, out}: `out` lists the pieces that no longer fit.
function place(board, p, x, y, r) {
  const old = board.find(q => q.id === p.id), next = { ...p, x, y, r };
  const res = check(board, next);
  if (!res.ok) return { ok: false, board, out: [] };
  if (!isBag(p)) {
    const drop = new Set(res.hits.map(q => q.id).concat(p.id));
    return { ok: true, board: board.filter(q => !drop.has(q.id)).concat(next), out: res.hits };
  }
  const carried = old ? riders(board, old) : [], ids = new Set(carried.map(q => q.id).concat(p.id));
  let b = board.filter(q => !ids.has(q.id)).concat(next);
  const out = [];
  for (const q of carried) {
    const moved = carry(q, old, x, y, r), c = check(b, moved);
    if (c.ok && !c.hits.length) b.push(moved); else out.push(q);
  }
  return { ok: true, board: b, out };
}
function remove(board, id) {
  const p = board.find(q => q.id === id), gone = isBag(p) ? riders(board, p) : [];
  const ids = new Set(gone.map(q => q.id).concat(id));
  return { board: board.filter(q => !ids.has(q.id)), out: gone };
}
// Pairs that share an edge: [piece, piece, midpoint x, midpoint y]. Sorted from the top, then from the left,
// so the order depends on where pieces sit and never on which one moved last.
function touching(board) {
  const m = layer(board, false), seen = new Set(), out = [];
  for (let y = 0; y < H; y++) for (const d of [1, W]) for (let x = 0; x < (d === 1 ? W - 1 : W); x++) {
    const c = y * W + x, p = m.get(c), q = m.get(c + d);
    if (!p || !q || q === p) continue;
    const key = p.id < q.id ? p.id + '_' + q.id : q.id + '_' + p.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([p, q, x + (d === 1 ? 1 : .5), y + (d === 1 ? .5 : 1)]);
  }
  return out;
}
// Every slot of every packed item: {p owner, q item in the slot or undefined, t 'star' or 'dia', x, y, on, first}.
// `on`: the item in the slot is of the right kind. `first`: it is not yet counted for another slot of the same kind.
function aims(board) {
  const m = layer(board, false), out = [];
  for (const p of board) {
    const seen = new Set();
    for (const [dx, dy, t] of slots(p.k, p.r)) {
      const x = p.x + dx, y = p.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const q = m.get(y * W + x), on = !!q && q !== p && fits(p.k, t, q.k), first = on && !seen.has(t + q.id);
      if (first) seen.add(t + q.id);
      out.push({ p, q, t, x, y, on, first });
    }
  }
  return out;
}
const fits = (k, t, other) => !!ITEMS[k][t] && !!ITEMS[k][t].on({ d: ITEMS[other] });
// Touching pairs that combine: {x, y, a, b, to, on}. `to` is the result. An item combines one time per battle,
// so the first pair takes it, and `on` is false for a later pair that needs the same item.
function links(board) {
  const out = [], used = new Set();
  for (const [a, b, x, y] of touching(board)) {
    const to = recipe(a.k, b.k);
    if (!to) continue;
    const on = !used.has(a.id) && !used.has(b.id);
    if (on) used.add(a.id).add(b.id);
    out.push({ x, y, a, b, to, on });
  }
  return out;
}
// Combine the pairs that links() marks as `on`. Runs after each battle.
// The result takes the place of the part with the same shape.
function merge(board) {
  const made = [];
  for (const { a, b, to, on } of links(board)) {
    if (!on) continue;
    const first = RECIPES.find(r => r[2] === to)[0] === a.k ? a : b, second = first === a ? b : a;
    const main = ITEMS[first.k].s.join() === ITEMS[to].s.join() ? first : second, other = main === a ? b : a;
    board = board.filter(p => p.id !== other.id).map(p => p.id === main.id ? { ...p, k: to } : p);
    made.push(to);
  }
  return { board, made };
}

/* ---------- economy ---------- */
const maxHp = round => 30 + (round - 1) * 11;
const income = round => round === 1 ? 10 : 8 + Math.min(4, Math.floor(round / 3));
// Gold at the start of a round: income, scaled for opponents, plus 1 for each Coin purse. One expression, so float sums stay the same.
const earn = (round, board, power = 1) => income(round) * power + board.filter(p => p.k === 'purse').length;
const sellPrice = k => Math.max(1, Math.floor(ITEMS[k].c / 2));
const rerollCost = n => n < 4 ? 1 : 2;
const pool = (bag, r) => Object.keys(ITEMS).filter(k => k !== 'pack' && !!ITEMS[k].bag === bag && ITEMS[k].r === r);
const POOL = { i: [pool(false, 0), pool(false, 1), pool(false, 2)], b: [pool(true, 0), pool(true, 1)] };
// A reserved entry of the `old` shop keeps its slot, price and rotation.
const held = e => !!e && !!e.held && !e.gone;
// How much likelier item k is in the shop, compared with others of its rarity. 1 means no change.
// It counts the packed items that share a resource with k, and takes the best resource. Each one adds less than the one before.
// One of the AIDS counts the items it would speed up.
const LEAN = { max: .67, keep: .7 };      // +20%, +34%, +44%, +51%, ... never above +67%
function lean(board, k) {
  const help = AIDS.includes(k) && (ITEMS[k].star || ITEMS[k].inside), n = {};
  for (const p of board) {
    const d = ITEMS[p.k], aid = !!help && help.on({ d });
    for (const q of d.res) if (aid || ITEMS[k].res.includes(q)) n[q] = (n[q] || 0) + 1;
  }
  return 1 + LEAN.max * (1 - LEAN.keep ** Math.max(0, ...Object.values(n)));
}
function draw(R, ks, board) {
  const w = ks.map(k => lean(board, k));
  let u = R() * w.reduce((a, b) => a + b, 0);
  return ks.find((k, i) => (u -= w[i]) < 0) || ks[ks.length - 1];
}
// `board` is the bag of the shopper. The stash does not count.
function rollShop(R, round, old = [], board = []) {
  const epic = Math.min(.16, Math.max(0, (round - 2) * .025)), rare = Math.min(.45, .14 + round * .04);
  return Array.from({ length: 5 }, (_, i) => {
    if (held(old[i])) return old[i];
    const u = R(), bag = R() < .17;
    const k = draw(R, bag ? POOL.b[u < rare ? 1 : 0] : POOL.i[u < epic ? 2 : u < epic + rare ? 1 : 0], board);
    const sale = R() < .1;
    return { k, r: 0, price: sale ? Math.ceil(ITEMS[k].c / 2) : ITEMS[k].c, sale };
  });
}
const starter = () => [{ id: 1, k: 'pack', r: 0, x: 1, y: 2 }, { id: 2, k: 'knife', r: 0, x: 2, y: 2 }, { id: 3, k: 'berry', r: 0, x: 3, y: 2 }];

/* ---------- battle ----------
 Call step() until done. Each step advances DT seconds and returns the events to show. */
const DT = .05, FATIGUE = 20;
const CHILL = .03, MAX_CHILL = 12;   // each Chill slows every item by 3%, up to 36%
function battle(a, b, seed) {
  const R = rng(seed);
  let ev = [];
  const side = (o, i) => {
    const board0 = o.board;
    const S = { i, hp: o.hp, max: o.hp, blk: 0, sta: 5, maxSta: 5, reg: .6, st: { might: 0, luck: 0, thorns: 0, regen: 0, poison: 0, chill: 0, mana: 0 }, magic: board0.some(p => ITEMS[p.k].tags.includes('magic')), its: [], bags: [], sum: {} };
    const by = {};
    // Items act from the top of the bag, then from the left, so the order never depends on which one moved last.
    const board = o.board.map(p => [Math.min(...cellsOf(p).map(([x, y]) => y * W + x)), p]).sort((p, q) => p[0] - q[0] || isBag(q[1]) - isBag(p[1])).map(e => e[1]);
    S.bags = board.filter(isBag);
    S.its = board.filter(p => !isBag(p)).map(p => by[p.id] = { id: p.id, k: p.k, d: ITEMS[p.k], p: 0, add: 0, spd: 1, crit: ITEMS[p.k].crit || 0, n: 0, used: false, stars: 0, heard: [] });
    for (const { p, q, t, first } of aims(board)) if (first) {
      const me = by[p.id], o2 = by[q.id];
      if (t === 'star') { me.stars++; me.d.star.go(o2, me); } else o2.heard.push(me);
    }
    for (const g of board) if (isBag(g) && ITEMS[g.k].inside) for (const p of riders(board, g)) if (ITEMS[g.k].inside.on(by[p.id])) ITEMS[g.k].inside.go(by[p.id]);
    return S;
  };
  const B = { R, t: 0, done: false, winner: null, sides: [side(a, 0), side(b, 1)] };
  const foe = S => B.sides[1 - S.i];
  const tally = (S, key, kind, n) => { const e = S.sum[key] || (S.sum[key] = { dmg: 0, heal: 0, block: 0 }); e[kind] += n; };
  const lose = (S, n) => {
    S.hp -= n;
    if (S.hp > 0 && S.hp < S.max / 2) for (const it of S.its) if (it.d.low && !it.used) { it.used = true; ev.push({ e: 'act', s: S.i, id: it.id }); it.d.low(B, S, it); }
  };
  B.heal = (S, n, it) => { const h = Math.min(n, S.max - S.hp); if (h > 0) { S.hp += h; ev.push({ e: 'heal', s: S.i, n: h }); tally(S, it ? it.k : 'regen', 'heal', h); } };
  B.block = (S, n, it) => { S.blk += n; ev.push({ e: 'block', s: S.i, n }); tally(S, it.k, 'block', n); };
  B.buff = (S, st, n) => { S.st[st] += n; ev.push({ e: 'buff', s: S.i, st, n }); };
  const resist = F => F.its.some(g => g.d.ward && R() < g.d.ward);
  B.chill = (S, n) => { const F = foe(S); if (resist(F)) return; F.st.chill = Math.min(MAX_CHILL, F.st.chill + n); ev.push({ e: 'buff', s: F.i, st: 'chill', n }); };
  // Use up a resource. If Mana is short, one item with a dry hook can refill it.
  const can = (S, it) => {
    const [st, n] = it.d.pay;
    if (st === 'mana' && S.st.mana < n) { const g = S.its.find(g => g.d.dry && !g.used); if (g) { g.used = true; ev.push({ e: 'act', s: S.i, id: g.id }); g.d.dry(B, S, g); } }
    return S.st[st] >= n;
  };
  const spend = (S, it) => { if (!it.d.pay) return true; if (!can(S, it)) return false; S.st[it.d.pay[0]] -= it.d.pay[1]; return true; };
  B.pierce = (S, n) => { const F = foe(S); F.blk = Math.max(0, F.blk - n); };
  B.rush = (S, sec) => { for (const it of S.its) if (it.d.w) it.p = Math.min(it.d.cd, it.p + sec); };
  B.steal = (S, it) => {
    const F = foe(S), have = ['might', 'luck', 'thorns', 'regen'].filter(k => F.st[k] > 0);
    if (!have.length) return B.buff(S, 'luck', 1, it);
    const k = pick(R, have);
    F.st[k]--; B.buff(S, k, 1, it);
  };
  // Direct damage: Block stops it, but Might, critical hits and Thorns do not apply.
  B.harm = (S, n, it) => {
    const F = foe(S), soak = Math.min(F.blk, n);
    if (F.hp <= 0) return;
    F.blk -= soak;
    ev.push({ e: 'hit', s: F.i, n: n - soak, soak, crit: false, ranged: true });
    tally(S, it.k, 'dmg', n);
    if (n > soak) lose(F, n - soak);
  };
  B.poison = (S, n) => { if (resist(foe(S))) return; foe(S).st.poison += n; ev.push({ e: 'buff', s: 1 - S.i, st: 'poison', n }); };
  B.stam = (S, n) => { S.sta = Math.min(S.maxSta, S.sta + n); };
  function strike(S, it) {
    const F = foe(S), w = it.d.w;
    let n = w.d[0] + Math.floor(R() * (w.d[1] - w.d[0] + 1)) + it.add + S.st.might;
    const crit = R() < S.st.luck * .04 + it.crit;
    if (crit) n *= 2;
    for (const g of F.its) if (g.d.guard) { const cut = g.d.guard(B, F, g, crit); if (cut) { n = Math.max(1, n - cut); ev.push({ e: 'act', s: F.i, id: g.id }); } }
    const soak = Math.min(F.blk, n);
    F.blk -= soak;
    ev.push({ e: 'hit', s: F.i, n: n - soak, soak, crit, ranged: !!w.ranged });
    tally(S, it.k, 'dmg', n);
    if (n > soak) lose(F, n - soak);
    if (it.d.hit && spend(S, it)) it.d.hit(B, S, it);
    if (!w.ranged && F.st.thorns && F.hp > 0) {
      const th = Math.min(F.st.thorns, n), s2 = Math.min(S.blk, th);
      S.blk -= s2;
      ev.push({ e: 'thorn', s: S.i, n: th });
      tally(F, 'thorns', 'dmg', th);
      if (th > s2) lose(S, th - s2);
    }
  }
  let tick = 0, tired = 0;
  for (const S of B.sides) {
    for (const g of S.bags) if (ITEMS[g.k].start) ITEMS[g.k].start(B, S, g);
    for (const it of S.its) if (it.d.start) it.d.start(B, S, it);
  }
  B.step = () => {
    if (B.done) return [];
    tick++; B.t = tick * DT;
    for (const S of tick % 2 ? B.sides : [B.sides[1], B.sides[0]]) {
      S.sta = Math.min(S.maxSta, S.sta + S.reg * DT);
      for (const it of S.its) {
        if (!it.d.cd || (it.d.once && it.used)) continue;
        it.p = Math.min(it.d.cd, it.p + DT * it.spd * (1 - S.st.chill * CHILL));
        if (it.p < it.d.cd - 1e-9) continue;
        if (it.d.w) {
          if (S.sta < it.d.w.sta) { const g = S.its.find(g => g.d.thirst && !g.used); if (g) { g.used = true; ev.push({ e: 'act', s: S.i, id: g.id }); g.d.thirst(B, S, g); } }
          if (S.sta < it.d.w.sta) continue;
          S.sta -= it.d.w.sta;
        }
        if (!it.d.w && !spend(S, it)) continue;
        if (it.d.once) it.used = true;
        it.p = 0;
        ev.push({ e: 'act', s: S.i, id: it.id, weapon: !!it.d.w });
        if (it.d.w) strike(S, it); else it.d.act(B, S, it);
        for (const me of it.heard) me.d.dia.go(B, S, me, it);
        if (B.sides.some(s => s.hp <= 0)) break;
      }
      if (B.sides.some(s => s.hp <= 0)) break;
    }
    if (tick % 40 === 0) for (const S of B.sides) {          // every 2 seconds
      if (S.st.poison) { ev.push({ e: 'poison', s: S.i, n: S.st.poison }); tally(foe(S), 'poison', 'dmg', S.st.poison); lose(S, S.st.poison); }
      if (S.st.regen && S.hp > 0) B.heal(S, S.st.regen, null);
    }
    if (B.t >= FATIGUE && tick % 20 === 0) {                 // every second, so no battle can stall
      tired++;
      for (const S of B.sides) { ev.push({ e: 'tired', s: S.i, n: tired }); lose(S, tired); }
    }
    const [p, q] = B.sides;
    if (p.hp <= 0 || q.hp <= 0) { B.done = true; B.winner = p.hp >= q.hp ? 0 : 1; p.hp = Math.max(0, p.hp); q.hp = Math.max(0, q.hp); }
    const out = ev; ev = [];
    return out;
  };
  return B;
}

/* ---------- opponents ----------
 Opponents shop with the same rules as the player, so they scale without hand-made enemies. */
const STYLES = [
  { n: 'Blade', like: { blade: 2, armor: 1.2, tool: 1.3 }, love: ['stone', 'boots', 'banana', 'pepper', 'lantern', 'drum', 'fork', 'water'] },
  { n: 'Poison', like: { plant: 1.3 }, love: ['cap', 'whip', 'hive', 'mortar', 'knife', 'garlic', 'vial', 'puff'] },
  { n: 'Thorn', like: { armor: 2 }, love: ['sprig', 'buckler', 'hog', 'vest', 'garlic', 'honey', 'cactus', 'cabbage', 'shell'] },
  { n: 'Archer', like: { ranged: 2.2 }, love: ['carrot', 'clover', 'bow', 'pepper', 'stone', 'lantern', 'xbow'] },
  { n: 'Feast', like: { food: 1.7 }, love: ['honey', 'berry', 'pepper', 'bird', 'mortar', 'pan', 'corn', 'sun', 'tonic'] },
  { n: 'Frost', like: { frost: 2.5 }, love: ['sickle', 'mint', 'mortar', 'snail', 'frost', 'cloak'] },
  { n: 'Mage', like: { magic: 2.6 }, love: ['crystal', 'dew', 'wand', 'lily', 'sack', 'hat', 'orb', 'staff'] },
  { n: 'Beast', like: { pet: 2.5 }, love: ['den', 'bird', 'snail', 'garlic', 'tonic'] },
];
function bestSpot(board, p) {
  let best = null;
  const rots = !ITEMS[p.k].p && ITEMS[p.k].s.length === ITEMS[p.k].s[0].length && !ITEMS[p.k].s.join('').includes('.') ? 1 : 4;
  const worth = b => links(b).length + aims(b).filter(a => a.first).length;
  const bagMap = layer(board, true), itemMap = layer(board, false), base = isBag(p) ? 0 : worth(board);
  for (let r = 0; r < rots; r++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = { ...p, x, y, r }, c = check(board, q);
    if (!c.ok || c.hits.length) continue;
    let v = 0;
    const near = isBag(p) ? bagMap : itemMap;
    for (const [cx, cy] of cellsOf(q)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy, at = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) { if (!isBag(p)) v += .2; continue; }
      if (near.has(at)) v += isBag(p) ? 1 : .2; else if (!isBag(p) && !bagMap.has(at)) v += .2;
    }
    if (isBag(p) && !v) continue;
    if (!isBag(p)) v += (worth(board.concat(q)) - base) * 4;
    if (!best || v > best.v) best = { v, p: q };
  }
  return best;
}
function opponent(seed, round, budget) {
  const R = rng(seed), style = pick(R, STYLES);
  const power = budget || Math.min(1.04, .62 + round * .04);
  let board = starter(), gold = 0, id = 10;
  for (let rd = 1; rd <= round; rd++) {
    if (rd > 1) board = merge(board).board;
    gold += earn(rd, board, power);
    let shop = rollShop(R, rd, [], board), rolls = 0, sold = 0;
    for (let guard = 0; guard < 40; guard++) {
      const free = layer(board, true).size - layer(board, false).size;
      const tired = board.reduce((s, p) => { const d = ITEMS[p.k]; return s + (d.w ? d.w.sta / d.cd : 0); }, 0);
      const arms = board.filter(p => ITEMS[p.k].w).length;
      let best = null, cramped = false;
      const want = [];
      for (const e of shop) {
        if (e.gone || e.price > gold) continue;
        const d = ITEMS[e.k];
        let v = d.c / 4 + .5;
        if (d.bag) v = free < 3 ? 4 : free < 6 ? 1.8 : .3;
        else {
          for (const t of d.tags) v *= style.like[t] || 1;
          if (style.love.includes(e.k)) v *= 1.8;
          if (d.w) v *= arms < 2 ? 2.2 : tired > 1.15 ? .25 : 1;
          if (board.some(p => recipe(p.k, e.k))) v *= 1.8;
          if (d.pay) v *= board.some(p => ITEMS[p.k].gives === d.pay[0]) ? 1.3 : .4;      // no use without its resource
          else if (d.gives && board.some(p => (ITEMS[p.k].pay || [])[0] === d.gives)) v *= 1.5;
        }
        if (e.sale) v *= 1.4;
        v *= .7 + R() * .6;
        if (v < 1) continue;
        want.push({ v, e });
      }
      for (const { e } of want.sort((p, q) => q.v - p.v)) {   // the search for a spot is slow, so try favourites first
        const spot = bestSpot(board, { id, k: e.k, r: 0 });
        if (spot) { best = { e, p: spot.p }; break; }
        if (!ITEMS[e.k].bag) cramped = true;
      }
      if (best) { board = board.concat(best.p); gold -= best.e.price; best.e.gone = true; id++; continue; }
      if (cramped && sold < 2 && gold >= 6) {
        const weak = board.filter(p => !isBag(p) && ITEMS[p.k].r < 2).sort((p, q) => ITEMS[p.k].c - ITEMS[q.k].c)[0];
        if (weak) { board = board.filter(p => p !== weak); gold += sellPrice(weak.k); sold++; continue; }
      }
      if (gold >= 4 && rolls < 6) { gold -= rerollCost(rolls++); shop = rollShop(R, rd, [], board); continue; }
      break;
    }
  }
  return { board, style: style.n, hp: maxHp(round), look: Math.floor(R() * 3), hue: Math.floor(R() * 4), name: pick(R, ['Bristle', 'Old Moss', 'Nettle', 'Pip', 'Sorrel', 'Burdock', 'Tansy', 'Quill', 'Fennel', 'Madder']) };
}

/* ---------- run ----------
   The Run is the plain save object S: { v, seed, rng, round, wins, lives, gold, board, stash, shop, rolls, nid, phase, warned? }.
   Every rule changes S in place, so the key order and the save stay exactly as before. game.js only reads S to draw it.
   A source is where a piece comes from: {from: 'b' board, 's' stash, 'm' shop, id or i}. */
const shopRoll = (S, fn) => { const R = rng(S.rng), v = fn(R); S.rng = R.s; return v; };      // the only reader of the rng state
const nextShop = S => shopRoll(S, R => rollShop(R, S.round, S.shop, S.board));      // reserved items stay, the rest leans toward the bag
const foeSeed = S => Math.imul(S.seed ^ 0x9e3779b9, S.round * 2 + 1) | 0;
function buy(S, i) {      // pay for a shop entry, or say how much gold is missing
  const e = S.shop[i];
  if (e.price > S.gold) return { ok: false, need: e.price - S.gold };
  S.gold -= e.price; e.gone = true;
  return { ok: true };
}
const Run = {
  create(seed) {
    const S = { v: 1, seed, rng: seed, round: 1, wins: 0, lives: LIVES, gold: income(1), board: starter(), stash: [], shop: [], rolls: 0, nid: 10, phase: 'shop' };
    S.shop = shopRoll(S, R => rollShop(R, 1, [], S.board));
    return S;
  },
  find(S, src) {
    if (src.from === 'm') { const e = S.shop[src.i]; return e && !e.gone ? { id: -1, k: e.k, r: e.r, price: e.price, held: e.held } : null; }
    return (src.from === 'b' ? S.board : S.stash).find(p => p.id === src.id) || null;
  },
  // Drop a dragged piece on the board at a spot the caller has checked. Pieces pushed out go to the stash.
  place(S, src, x, y, r) {
    const p = Run.find(S, src);
    if (src.from === 'm') { const b = buy(S, src.i); if (!b.ok) return b; }
    const own = src.from === 'm' ? { id: S.nid++, k: p.k } : { id: p.id, k: p.k };
    if (src.from === 's') S.stash = S.stash.filter(q => q.id !== p.id);
    const res = place(S.board, src.from === 'b' ? p : own, x, y, r);
    S.board = res.board; S.stash.push(...res.out.map(q => ({ id: q.id, k: q.k, r: q.r })));
    return { ok: true, out: res.out };
  },
  stash(S, src) {
    const p = Run.find(S, src);
    if (p.k === 'pack') return { ok: false, why: 'pack' };
    if (src.from === 'm') { const b = buy(S, src.i); if (!b.ok) return b; S.stash.push({ id: S.nid++, k: p.k, r: p.r }); }
    else if (src.from === 'b') { const res = remove(S.board, p.id); S.board = res.board; S.stash.push({ id: p.id, k: p.k, r: p.r }, ...res.out); }
    return { ok: true };
  },
  sell(S, src) {
    const p = Run.find(S, src);
    if (p.k === 'pack') return { ok: false, why: 'pack' };
    if (src.from === 'b') { const res = remove(S.board, p.id); S.board = res.board; S.stash.push(...res.out); }
    else S.stash = S.stash.filter(q => q.id !== p.id);
    S.gold += sellPrice(p.k);
    return { ok: true };
  },
  hold(S, i) { const e = S.shop[i]; e.held = !e.held; return { held: e.held, k: e.k }; },
  // Turn a shop or stash item. A board piece may need to shift, so game.js turns it for now.
  turn(S, src) {
    const p = Run.find(S, src), r = (p.r + 1) % 4;
    if (src.from === 'm') S.shop[src.i].r = r;
    else if (src.from === 's') p.r = r;
    else return false;
    return true;
  },
  canReroll: S => S.gold >= rerollCost(S.rolls) && !S.shop.every(held),
  reroll(S) {
    if (!Run.canReroll(S)) return false;
    S.gold -= rerollCost(S.rolls); S.rolls++; S.shop = nextShop(S);
    return true;
  },
  // The first Fight without a weapon only warns. warned stays in the save once set.
  fight(S) {
    if (!S.board.some(p => ITEMS[p.k].w) && !S.warned) { S.warned = true; return false; }
    S.phase = 'battle'; S.warned = false;
    return true;
  },
  // This round's opponent and battle. The opponent is slow to build, so build it once.
  match(S) {
    const foe = opponent(foeSeed(S), S.round), seed = foeSeed(S) ^ 77;
    return { foe, B: battle({ board: S.board, hp: maxHp(S.round) }, foe, seed) };
  },
  // After a battle: score it, merge, next round, then pay and roll the shop unless the run is over.
  settle(S, won) {
    won ? S.wins++ : S.lives--;
    const m = merge(S.board);
    S.board = m.board;
    S.round++;
    const over = Run.over(S);
    let pay = 0;
    if (!over) {
      pay = earn(S.round, S.board);
      S.gold += pay; S.rolls = 0; S.phase = 'shop';
      S.shop = nextShop(S);
    }
    return { won, over, pay, made: m.made, wins: S.wins, lives: S.lives };
  },
  over: S => S.wins >= MAX_WINS || S.lives <= 0,
  earn,
};

root.Engine = { W, H, CHILL, MAX_CHILL, MAX_WINS, LIVES, DT, FATIGUE, ITEMS, RECIPES, rng, shape, slots, aims, fits, isBag, cellsOf, layer, check, place, remove, riders, carry, links, merge, recipe, maxHp, income, sellPrice, rerollCost, rollShop, lean, LEAN, RES, held, starter, battle, opponent, bestSpot, Run };
})(typeof module !== 'undefined' ? module.exports : window);
