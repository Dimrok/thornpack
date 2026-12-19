// Thornpack art: every picture is inline SVG, so the game needs no image files.
// Item sprites use 40 units per cell, in the item's unrotated shape. Light comes from the top left.
(function () {
'use strict';
const INK = '#2b1b22';
const leaf = (x, y, a, s = 1, c = '#7cb342') => `<path transform="translate(${x} ${y}) rotate(${a}) scale(${s})" d="M0 0Q3-8 13-8Q11 2 0 0Z" fill="${c}"/>`;
const shine = d => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="3"/>`;
const shade = d => `<path d="${d}" fill="#2b1b22" fill-opacity=".2" stroke="none"/>`;
const handle = (x, y, w, h, c = '#9c5230') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2}" fill="${c}"/>` + shade(`M${x + w * .6} ${y + 2}h${w * .3}v${h - 5}h-${w * .3}z`);
const thorn = (x, y, a) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M-3 0L0-7L3 0Z" fill="#f3e2b8"/>`;

const blade = (c, d) => `<path d="M12 47V20Q13 5 23 3Q30 17 28 47Z" fill="${c}"/>${shade('M22 5Q29 18 27 46H21Z')}${shine('M16 41V22')}<rect x="8" y="46" width="24" height="7" rx="3" fill="#ffc93d"/>${handle(14, 53, 12, 24, d)}`;
const axe = (c, edge) => `${handle(13, 5, 12, 110)}<path d="M9 12H29Q44 10 59 3Q76 22 64 45Q46 35 29 36H9Z" fill="${c}"/><path d="M59 3Q76 22 64 45Q57 41 52 39Q60 24 50 7Z" fill="${edge}"/>${shine('M14 18H30')}`;
const bow = (c, tip) => `<path d="M12 6L11 114" stroke="#fff3dc" stroke-width="2"/><path d="M10 4Q16 4 20 16Q40 60 20 104Q16 116 10 116Q14 104 18 96Q30 60 18 24Q14 16 10 4Z" fill="${c}"/><rect x="23" y="48" width="10" height="24" rx="4" fill="#7b3f2a"/><path d="M11 60H33" stroke="#e7c18b" stroke-width="3"/><path d="M31 54L39 60L31 66Z" fill="${tip}"/>`;
const shield = (c, ring) => `<circle cx="40" cy="40" r="35" fill="${c}"/>${shade('M40 5A35 35 0 0 1 40 75A44 44 0 0 0 40 5Z')}<path d="M24 10V70M40 6V74M56 10V70" stroke-opacity=".35"/><circle cx="40" cy="40" r="35" fill="none" stroke="${ring}" stroke-width="7"/><circle cx="40" cy="40" r="35" fill="none" stroke-width="1.5"/><circle cx="40" cy="40" r="10" fill="#dbe5ea"/>${shine('M35 37Q37 33 41 33')}`;
const jar = (fill, lid, label) => `<path d="M7 24Q5 22 5 32V66Q5 76 14 76H26Q35 76 35 66V32Q35 22 33 24Z" fill="${fill}"/>${shade('M27 24Q35 24 35 34V66Q35 76 26 76H22Q29 72 28 62Z')}<rect x="6" y="10" width="28" height="13" rx="4" fill="${lid}"/><rect x="9" y="41" width="22" height="18" rx="3" fill="#fff3dc"/>${label}${shine('M11 30V36')}`;

const ITEM = {
  knife: blade('#dce7ec', '#9c5230'),
  venom: blade('#b9e07a', '#6b3f8f') + '<path d="M20 22q-4 6 0 8q4-2 0-8z" fill="#6b3f8f"/>',
  sling: `<path d="M9 12L20 30L31 12" fill="none" stroke="#e5484d" stroke-width="5"/><path d="M5 8Q10 3 14 9Q14 26 20 31Q26 26 26 9Q30 3 35 8Q36 32 26 41V70Q26 77 20 77Q14 77 14 70V41Q4 32 5 8Z" fill="#b06a38"/>${shade('M22 42Q35 30 33 8Q37 34 26 41V70Q26 77 20 77Q23 60 22 42Z')}<circle cx="20" cy="31" r="7" fill="#b9c4ca"/>${shine('M10 16Q11 26 15 33')}`,
  whip: `${handle(13, 34, 13, 43, '#7b3f2a')}<path d="M19 36Q18 10 40 10Q66 8 66 22Q66 33 52 31Q44 28 49 21" fill="none" stroke="#2b1b22" stroke-width="11"/><path d="M19 36Q18 10 40 10Q66 8 66 22Q66 33 52 31Q44 28 49 21" fill="none" stroke="#5c9a3c" stroke-width="6.5"/>${thorn(21, 18, -50)}${thorn(38, 6, 0)}${thorn(58, 8, 25)}${thorn(69, 24, 95)}${leaf(30, 15, 60)}`,
  hatchet: axe('#93a3ad', '#e4edf1'),
  moon: axe('#7f86d9', '#e9ecff') + '<path d="M34 16a8 8 0 1 0 8 12a7 7 0 0 1-8-12z" fill="#ffe27a"/>',
  bow: bow('#c98a45', '#dbe5ea'),
  ember: bow('#e0482e', '#ffc93d') + '<path d="M28 18q8 6 4 14q-8 0-8-7q3 1 4-7z" fill="#ffc93d"/><path d="M28 84q8 6 4 14q-8 0-8-7q3 1 4-7z" fill="#ffc93d"/>',
  hive: `<path d="M40 4Q52 4 56 14Q68 18 66 31Q76 38 72 51Q72 62 60 65Q54 76 40 76Q26 76 20 65Q8 62 8 51Q4 38 14 31Q12 18 24 14Q28 4 40 4Z" fill="#f0b135"/>${shade('M46 4Q56 8 56 14Q68 18 66 31Q76 38 72 51Q72 62 60 65Q54 76 40 76Q62 50 46 4Z')}<path d="M24 14Q40 21 56 14M14 31Q40 40 66 31M8 51Q40 62 72 51" fill="none"/><ellipse cx="38" cy="46" rx="10" ry="9" fill="${INK}"/><g><ellipse cx="62" cy="16" rx="8" ry="6" fill="#ffd84a"/><path d="M60 11v10M64 11v10"/><ellipse cx="60" cy="9" rx="5" ry="3.5" fill="#eaf7ff"/></g>${shine('M18 40Q18 36 22 34')}`,
  berry: `<circle cx="14" cy="24" r="10" fill="#4a62c9"/><circle cx="27" cy="27" r="10" fill="#3c50ad"/><circle cx="21" cy="14" r="9.5" fill="#5d78e0"/><path d="M18 12l3 3l3-3M11 23l3 3l3-3M24 27l3 3l3-3" fill="none"/>${leaf(26, 9, 10)}`,
  garlic: `<path d="M20 3Q18 12 13 15Q4 20 5 28Q7 37 20 37Q33 37 35 28Q36 20 27 15Q22 12 22 3Z" fill="#fbeff2"/><path d="M19 14Q11 24 16 36M22 14Q30 24 25 36" fill="none" stroke="#b98aa4"/>${shade('M24 14Q36 20 35 28Q33 37 22 37Q32 28 24 14Z')}`,
  carrot: `<path d="M20 26Q9 10 12 4Q18 8 20 18Q20 6 25 3Q30 10 21 26Z" fill="#7cb342"/><path d="M7 30Q20 20 33 30Q34 52 20 77Q6 52 7 30Z" fill="#ff8a2b"/>${shade('M25 25Q33 28 33 32Q33 54 20 77Q28 50 25 25Z')}<path d="M9 40h9M31 47h-8M14 57h7" fill="none"/>${shine('M12 33Q11 40 13 46')}`,
  banana: `<path d="M8 8Q12 3 17 7Q15 44 72 54Q78 58 73 65Q52 79 29 70Q4 58 8 8Z" fill="#ffd63d"/>${shade('M8 30Q10 60 34 68Q56 74 75 60Q70 72 48 74Q8 72 8 30Z')}<path d="M8 8Q12 3 17 7L16 14H8Z" fill="#7b5a2a"/><path d="M12 22Q18 56 66 60" fill="none" stroke-opacity=".45"/>`,
  sprig: `<path d="M8 35Q18 24 32 6" fill="none" stroke="#2b1b22" stroke-width="8"/><path d="M8 35Q18 24 32 6" fill="none" stroke="#5c9a3c" stroke-width="4.5"/>${thorn(13, 27, -60)}${thorn(22, 24, 120)}${thorn(22, 15, -55)}${thorn(30, 13, 115)}${leaf(16, 29, 60, 1.1)}${leaf(26, 14, -110, 1)}`,
  clover: `<path d="M20 20Q22 32 29 37" fill="none" stroke="#3f7d34" stroke-width="4"/><g fill="#5cb85c">${[0, 90, 180, 270].map(a => `<path transform="rotate(${a} 20 18)" d="M20 18Q9 12 12 5Q16 0 20 6Q24 0 28 5Q31 12 20 18Z"/>`).join('')}</g><circle cx="20" cy="18" r="2.5" fill="#d8f0a8"/>`,
  cap: `<path d="M14 20Q16 30 12 36H28Q24 30 26 20Z" fill="#f5ead2"/><path d="M3 22Q4 4 20 4Q36 4 37 22Q20 28 3 22Z" fill="#8e4fb8"/>${shade('M24 4Q36 6 37 22Q32 25 26 25Q32 14 24 4Z')}<circle cx="13" cy="14" r="3" fill="#e9d3f7"/><circle cx="23" cy="10" r="2.4" fill="#e9d3f7"/><circle cx="28" cy="18" r="2.8" fill="#e9d3f7"/>`,
  pepper: `<path d="M21 17Q20 8 26 4" fill="none" stroke="#3f7d34" stroke-width="5"/><path d="M8 24Q10 13 21 15Q34 14 33 30Q33 60 10 76Q18 56 11 42Q6 32 8 24Z" fill="#e5352b"/>${shade('M25 15Q34 18 33 30Q33 60 10 76Q30 50 25 15Z')}<path d="M9 22Q20 8 32 21Q20 26 9 22Z" fill="#5c9a3c"/>${shine('M14 29Q13 36 17 43')}`,
  honey: jar('#ffb52e', '#e5484d', '<path d="M20 45l5 3v5l-5 3l-5-3v-5z" fill="#ffb52e" stroke-width="1.5"/>'),
  jam: jar('#5d3fa8', '#5d78e0', '<circle cx="20" cy="50" r="5" fill="#5d78e0" stroke-width="1.5"/>'),
  pumpkin: `<path d="M38 16Q36 8 44 4" fill="none" stroke="#3f7d34" stroke-width="7"/><ellipse cx="22" cy="44" rx="18" ry="28" fill="#f07f26"/><ellipse cx="58" cy="44" rx="18" ry="28" fill="#d9651a"/><ellipse cx="40" cy="45" rx="17" ry="30" fill="#ff9a3a"/>${shine('M32 28Q28 40 30 52')}${leaf(44, 14, 20, 1.5)}`,
  buckler: shield('#b5713f', '#93a3ad'),
  bramble: shield('#8a5a34', '#5c9a3c') + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path transform="rotate(${a} 40 40)" d="M35 7L40-1L45 7Z" fill="#f3e2b8"/>`).join('') + leaf(50, 30, 10, 1.3),
  boots: `<path d="M9 5H33V38Q36 46 52 48Q74 50 75 68H7Q5 40 9 5Z" fill="#a85d32"/>${shade('M25 6H33V38Q36 46 52 48Q74 50 75 68H50Q50 54 30 50Q22 40 25 6Z')}<path d="M5 66H76V72Q76 76 72 76H9Q5 76 5 72Z" fill="#5b3324"/><rect x="6" y="3" width="30" height="10" rx="4" fill="#f3d9a4"/><path d="M30 26h8M32 34h9M38 42l6-7" stroke="#ffc93d" stroke-width="3"/>`,
  vest: `<path d="M14 6L28 4Q40 18 52 4L66 6Q64 26 75 36V112Q40 121 5 112V36Q16 26 14 6Z" fill="#8d6542"/>${shade('M52 4L66 6Q64 26 75 36V112Q62 116 50 117Q60 60 52 4Z')}<path d="M40 14V117M16 48Q22 62 16 78M28 40Q32 64 27 100M60 46Q54 66 60 88M50 60Q54 80 50 104" fill="none" stroke-opacity=".5"/><path d="M34 40h12M34 62h12M34 84h12" stroke="#ffc93d" stroke-width="4"/>${leaf(12, 100, -20, 1.4)}${leaf(64, 24, 30, 1.2)}`,
  stone: `<path d="M4 26L13 10L36 14L34 28L24 35Z" fill="#8fa5b5"/><path d="M4 26L13 10L36 14L27 27Z" fill="#c3d2dc"/><path d="M14 15l10 2M12 20l8 2" stroke-opacity=".4"/><path d="M31 2v7M27.500 5.500h7" stroke="#ffe27a" stroke-width="2.500"/>`,
  mortar: `<path d="M24 18L34 3" stroke="#2b1b22" stroke-width="8"/><path d="M24 18L34 3" stroke="#e7c18b" stroke-width="4"/><ellipse cx="19" cy="18" rx="15" ry="4.500" fill="#7cb342"/><path d="M4 18Q5 32 14 33L12 37H26L24 33Q33 32 34 18Q19 25 4 18Z" fill="#c5cbd3"/>${shade('M25 22Q34 20 34 18Q33 32 24 33L26 37H19Q26 32 25 22Z')}`,
  purse: `<path d="M13 13Q2 22 5 31Q8 37 20 37Q32 37 35 31Q38 22 27 13Z" fill="#d1497a"/>${shade('M25 13Q38 22 35 31Q32 37 20 37Q30 28 25 13Z')}<path d="M11 5Q20 11 29 5L27 13H13Z" fill="#e97ba3"/><rect x="10" y="11" width="20" height="5" rx="2.500" fill="#ffc93d"/><circle cx="20" cy="26" r="6" fill="#ffc93d"/><path d="M20 23v6"/>`,
  bird: `<path d="M46 20L78 12" stroke="#2b1b22" stroke-width="3"/><path d="M16 26L2 34L6 22Z" fill="#1f8f8a"/><path d="M10 26Q22 12 40 12Q53 8 57 17Q56 27 44 28Q32 36 10 26Z" fill="#2fb7a9"/><path d="M42 26Q47 30 54 24Q57 20 55 15Q47 17 42 26Z" fill="#e5484d"/><path d="M36 16Q30 0 12 2Q16 16 33 21Z" fill="#a5ecdf"/><circle cx="50" cy="15" r="2" fill="${INK}"/>`,
  hog: `<path d="M8 30L3 22L11 20L8 11L17 13L18 4L26 9L32 2L37 9L46 5L47 14Q60 18 62 32Q40 40 8 30Z" fill="#7a5238"/><path d="M44 16Q56 12 64 22L76 28Q76 33 66 35H44Q36 26 44 16Z" fill="#f1cf9e"/><circle cx="75" cy="28" r="3" fill="${INK}"/><circle cx="60" cy="23" r="2" fill="${INK}"/><path d="M18 34v3M30 35v3M52 35v3" stroke-width="5"/><path d="M18 14l4 6M30 11l3 7M14 22l6 4M28 22l5 4M40 14l1 6" fill="none" stroke="#d9b28a"/>`,
  tonic: `<path d="M15 12V17Q5 21 5 28Q6 37 20 37Q34 37 35 28Q35 21 25 17V12Z" fill="#e9f5fa"/><path d="M6 25Q14 21 20 25Q28 28 34 24Q37 36 20 37Q4 36 6 25Z" fill="#e5352b"/><rect x="14" y="3" width="12" height="9" rx="2" fill="#c98a45"/><path d="M20 27v6M17 30h6" stroke="#fff" stroke-width="2.500"/>${shine('M10 23Q11 21 14 20')}`,
};

function bagArt(k) {
  const d = Engine.ITEMS[k], { w, h, cells } = Engine.shape(k, 0), c = d.bag;
  const each = f => cells.map(([x, y]) => f(x * 40, y * 40)).join('');
  return `<g stroke="${INK}" stroke-width="5">${each((x, y) => `<rect x="${x + 1}" y="${y + 1}" width="38" height="38" rx="7"/>`)}</g>`
    + `<g fill="${c}" stroke="none">${each((x, y) => `<rect x="${x + 1}" y="${y + 1}" width="38" height="38" rx="6"/>`)}`
    + cells.map(([x, y]) => (cells.some(q => q[0] === x + 1 && q[1] === y) ? `<rect x="${x * 40 + 30}" y="${y * 40 + 1}" width="20" height="38"/>` : '') + (cells.some(q => q[0] === x && q[1] === y + 1) ? `<rect x="${x * 40 + 1}" y="${y * 40 + 30}" width="38" height="20"/>` : '') + ([[1, 0], [0, 1], [1, 1]].every(([i, j]) => cells.some(q => q[0] === x + i && q[1] === y + j)) ? `<rect x="${x * 40 + 30}" y="${y * 40 + 30}" width="20" height="20"/>` : '')).join('') + '</g>'
    + each((x, y) => `<rect x="${x + 4}" y="${y + 4}" width="32" height="32" rx="5" fill="#2b1b22" fill-opacity=".42" stroke="none"/><rect x="${x + 4}" y="${y + 4}" width="32" height="32" rx="5" fill="none" stroke="#fff3dc" stroke-opacity=".5" stroke-width="1.300" stroke-dasharray="4 4"/>`);
}

// A piece drawn in a box of its rotated size. `cell` is the cell size in px.
function piece(k, r, cell) {
  const a = Engine.shape(k, 0), b = Engine.shape(k, r), bag = Engine.ITEMS[k].bag;
  return `<svg class="spr" style="left:${(b.w - a.w) / 2 * cell}px;top:${(b.h - a.h) / 2 * cell}px;width:${a.w * cell}px;height:${a.h * cell}px;transform:rotate(${r * 90}deg)" viewBox="0 0 ${a.w * 40} ${a.h * 40}" aria-hidden="true"><g fill="none" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round">${bag ? bagArt(k) : ITEM[k]}</g></svg>`;
}

const ic = (body, box = 20) => `<svg class="ic" viewBox="0 0 ${box} ${box}" aria-hidden="true">${body}</svg>`;
const ICON = {
  heart: ic('<path d="M10 18Q0 11 2 5.500Q5 0 10 5Q15 0 18 5.500Q20 11 10 18Z" fill="#ff5a3c"/>'),
  gone: ic('<path d="M10 18Q0 11 2 5.500Q5 0 10 5Q15 0 18 5.500Q20 11 10 18Z" fill="#fff" fill-opacity=".18"/>'),
  coin: ic('<circle cx="10" cy="10" r="8.500" fill="#ffc93d" stroke="#8a5a10" stroke-width="1.500"/><path d="M10 6v8" stroke="#8a5a10" stroke-width="2.500" stroke-linecap="round"/>'),
  cup: ic('<path d="M5 2h10v6q0 5-5 5t-5-5zM8 13h4v3h3v2H5v-2h3zM5 4H1q0 6 5 6M15 4h4q0 6-5 6" fill="#ffc93d"/>'),
  bolt: ic('<path d="M12 1L3 12h6l-2 7l10-11h-6z" fill="#7fe0c8"/>'),
  block: ic('<path d="M10 1l8 3q0 11-8 15q-8-4-8-15z" fill="#b9d3e6"/>'),
  might: ic('<path d="M11 1q7 7 5 13q-2 5-6 5t-6-5q-1-4 3-7q0 3 2 3q3-3 2-9z" fill="#ff8a2b"/>'),
  luck: ic('<g fill="#6fd06f"><circle cx="6.500" cy="6.500" r="4.500"/><circle cx="13.500" cy="6.500" r="4.500"/><circle cx="6.500" cy="13.500" r="4.500"/><circle cx="13.500" cy="13.500" r="4.500"/></g>'),
  thorns: ic('<path d="M10 0l2.500 6l6-2l-3 5.500l4.500 4l-6.500.5L13 20l-3-4.500L7 20l-.5-6L0 13.500l4.500-4L1.500 4l6 2z" fill="#f3d58a"/>'),
  regen: ic('<path d="M7 2h6v5h5v6h-5v5H7v-5H2V7h5z" fill="#8fe388"/>'),
  poison: ic('<path d="M10 1q7 8 7 12a7 6 0 0 1-14 0q0-4 7-12z" fill="#c07be8"/>'),
  turn: ic('<path d="M15.500 5.500A7 7 0 1 0 17 11" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/><path d="M17.500 1.500v6h-6z" fill="currentColor"/>'),
};

/* ---------- people and places ---------- */
const HATS = [
  '<path d="M18 40Q50 26 92 40Q80 47 55 47Q30 47 18 40Z" fill="H"/><path d="M34 37Q38 10 60 8Q64 22 76 37Q55 43 34 37Z" fill="H"/><path d="M34 35Q55 42 75 35L76 39Q55 46 33 39Z" fill="#ff5a3c"/><path d="M68 34Q70 14 88 12Q88 28 68 34Z" fill="#9ccc4f"/>',
  '<path d="M20 42Q20 8 55 8Q92 8 90 42Q55 52 20 42Z" fill="H"/><circle cx="40" cy="24" r="6" fill="#fff3dc"/><circle cx="62" cy="18" r="5" fill="#fff3dc"/><circle cx="74" cy="33" r="6" fill="#fff3dc"/>',
  '<path d="M55 10Q55 2 62 0" fill="none" stroke-width="5"/><path d="M24 40Q26 9 55 9Q86 9 87 40Q55 50 24 40Z" fill="H"/><path d="M28 28Q55 38 84 28M34 18Q55 26 78 18M42 11L36 42M58 10L60 45M72 14L80 41" fill="none" stroke-opacity=".45"/>',
];
const COATS = [['#e2574c', '#ffd063'], ['#4f7fc4', '#f0a53a'], ['#8e5bb5', '#e8c26a'], ['#3f9c78', '#d97757']];
function person(hat, coat) {
  const [c, h] = COATS[coat];
  return `<svg class="person" viewBox="0 0 116 132" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><ellipse cx="56" cy="126" rx="40" ry="6" fill="#0d2e2b" fill-opacity=".35"/><g stroke="${INK}" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round">
  <path d="M6 62Q4 52 16 52H40V106H14Q4 106 4 94Z" fill="#c8743a"/><path d="M5 72H38" /><rect x="14" y="66" width="12" height="13" rx="3" fill="#ffc93d"/><rect x="8" y="42" width="32" height="13" rx="6.500" fill="#7fb7c9"/>
  <path d="M42 108V122H56V110M62 110V122H77V108" fill="#5b3324"/>
  <path d="M38 62Q56 52 74 62L84 108Q58 118 32 108Z" fill="${c}"/><path d="M66 58L74 62L84 108Q76 112 66 113Z" fill="${INK}" fill-opacity=".18" stroke="none"/><path d="M36 92Q58 101 81 92" fill="none" stroke="#ffc93d" stroke-width="4"/>
  <path d="M34 48Q34 66 55 67Q77 66 77 46Q76 32 55 32Q35 32 34 48Z" fill="#f2bd92"/><g stroke="none" fill="${INK}"><ellipse cx="59" cy="53" rx="2.800" ry="3.600"/><ellipse cx="70" cy="53" rx="2.800" ry="3.600"/></g><path d="M61 60Q65 62 69 60" fill="none" stroke-width="2"/><circle cx="52" cy="59" r="4" fill="#ff5a3c" fill-opacity=".35" stroke="none"/>
  ${HATS[hat].replace(/"H"/g, `"${h}"`)}
  <g class="arm"><path d="M100 22L90 112" stroke-width="8"/><path d="M100 22L90 112" stroke="#b06a38" stroke-width="4"/><path d="M100 22Q110 14 106 6Q94 6 96 18" fill="#9ccc4f"/><path d="M64 70Q82 70 95 74Q99 80 93 84Q76 86 62 82Z" fill="${c}"/><circle cx="95" cy="79" r="6" fill="#f2bd92"/></g></g></svg>`;
}
const tree = (x, y, s, a, b) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-5 0L-3-40H4L6 0Z" fill="#4d3328"/><circle cx="0" cy="-58" r="28" fill="${a}"/><circle cx="-20" cy="-42" r="19" fill="${a}"/><circle cx="20" cy="-42" r="20" fill="${a}"/><circle cx="-8" cy="-66" r="15" fill="${b}"/><circle cx="-24" cy="-47" r="9" fill="${b}"/></g>`;
const scene = () => `<svg class="scene" viewBox="0 0 400 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fa7b5"/><stop offset="1" stop-color="#ffe0a3"/></linearGradient></defs><rect width="400" height="240" fill="url(#sky)"/><circle cx="292" cy="92" r="30" fill="#fff6d8"/><path d="M40 52q10-14 26-6q14-12 28 2q14 0 14 10H30q0-8 10-6zM230 34q8-10 20-4q12-8 22 2q10 0 10 8h-60q0-6 8-6z" fill="#fff" fill-opacity=".7"/><path d="M0 150Q60 96 130 138Q200 84 270 134Q340 100 400 140V240H0Z" fill="#7cbfae"/><path d="M0 172Q90 132 190 166Q290 136 400 168V240H0Z" fill="#4d9b83"/>${tree(40, 186, .9, '#2f7a5f', '#4b9a70')}${tree(108, 176, .6, '#37866a', '#57a67a')}${tree(296, 178, .65, '#37866a', '#57a67a')}${tree(364, 188, 1, '#2f7a5f', '#4b9a70')}<path d="M0 190Q200 168 400 190V240H0Z" fill="#8cc152"/><path d="M0 206Q200 184 400 206V240H0Z" fill="#6ea83f"/><g stroke="#4c8230" stroke-width="3" stroke-linecap="round"><path d="M20 214l-4-9M24 214l3-10M150 206l-3-8M154 206l4-9M262 208l-3-8M266 208l4-9M380 216l-4-9M384 216l3-10"/></g><g fill="#fff3dc"><circle cx="60" cy="212" r="3"/><circle cx="196" cy="206" r="3"/><circle cx="330" cy="213" r="3"/></g><g fill="#ff5a3c"><circle cx="82" cy="218" r="3"/><circle cx="228" cy="212" r="3"/><circle cx="352" cy="220" r="3"/></g></svg>`;

window.Art = { piece, ICON, person, scene };
})();
