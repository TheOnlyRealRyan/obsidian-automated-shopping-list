// The drawings of the garden and the album. FOOD draws an ingredient around 0 0, about 20 wide, in its own two colours. A plant in the
// garden is one of the ways of growing in GROW, with that same drawing on it, so a new ingredient needs no drawing of its own.
const leaf = (x, y, turn, size = 1, fill = '#5aa84f') => `<path d="M0 0C4-1 7-5 6-10 1-9-3-5 0 0z" fill="${fill}" transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"/>`;
const top = '<path d="M0-8c-1-2 0-4 2-5M0-8c-2-2-5-2-6 0 2 2 4 2 6 0 2 2 5 1 6-1-2-2-5-1-6 1z" fill="#4a9a4f" stroke="#3f7f42" stroke-width=".8"/>';
const shine = '<path d="M-5-2c0-3 2-4 4-5" stroke="#fff" stroke-width="1.6" opacity=".55" fill="none"/>';
const dots = (list, r, fill) => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');
const dark = 'stroke="#00000030" stroke-width="1"';

export const FOOD = {
  round: (c, s) => `<circle r="8.5" fill="${c}" ${dark}/>${top.replace('#4a9a4f', s)}${shine}`,
  citrus: (c) => `<ellipse rx="9.5" ry="8" fill="${c}" ${dark}/><circle r="6" fill="#fff" opacity=".75"/><path d="M0-5.500V5.500M-4.8-2.700L4.8 2.700M-4.8 2.700L4.8-2.7" stroke="${c}" stroke-width="1.4"/>`,
  bulb: (c, s) => `<path d="M0-10c1 4 9 4 9 11 0 5-4 8-9 8s-9-3-9-8c0-7 8-7 9-11z" fill="${c}" ${dark}/><path d="M0-8c-4 5-4 11-1 16M0-8c4 5 4 11 1 16" stroke="${s}" fill="none" opacity=".8"/>`,
  taper: (c, s) => `<path d="M-5-6C-2-9 2-9 5-6 6 0 2 9 0 12-2 9-6 0-5-6z" fill="${c}" ${dark}/><path d="M-3-1h3M0 3h2.5" stroke="#00000033"/><path d="M0-7c-1-4-4-5-6-5M0-7v-6M0-7c1-4 4-5 6-5" stroke="${s}" stroke-width="2" fill="none"/>`,
  stalks: (c, s) => `<path d="M-3 11L-4-2M0 11V-4M3 11L4-2" stroke="${c}" stroke-width="3.6"/><path d="M-4-2l-4-9M0-4v-9M4-2l4-9" stroke="${s}" stroke-width="3"/><path d="M-5 7h10" stroke="#00000033" stroke-width="1.5"/>`,
  lump: (c) => `<path d="M-9 1c-1-6 4-8 8-7 5-2 10 2 9 7 1 5-4 7-8 6-5 1-9-1-9-6z" fill="${c}" ${dark}/>${dots([[-4, -1], [2, 2], [5, -2]], .9, '#00000044')}`,
  bell: (c, s) => `<path d="M-2-6c-6-2-8 3-7 8 1 6 4 8 6 7 2 1 4 1 6 0 3 1 6-2 6-7 1-6-2-10-7-8-2 1-3 1-4 0z" fill="${c}" ${dark}/><path d="M0-6c0-3 1-4 3-5" stroke="${s}" stroke-width="2.6" fill="none"/>${shine}`,
  chilli: (c, s) => `<path d="M-5-7c5-2 8 1 7 6-1 6-5 10-10 11 3-4 4-6 3-10-1-3-2-5 0-7z" fill="${c}" ${dark}/><path d="M-2-8c0-2 2-4 4-4" stroke="${s}" stroke-width="2.4" fill="none"/>`,
  mushroom: (c, s) => `<path d="M-3 1h6l1 8c-2 2-6 2-8 0z" fill="${s}" ${dark}/><path d="M-10 1c0-7 5-10 10-10S10-6 10 1c-4 2-16 2-20 0z" fill="${c}" ${dark}/>`,
  leaf: (c, s) => `<path d="M0 11C-9 6-9-5 0-12 9-5 9 6 0 11z" fill="${c}" ${dark}/><path d="M0 12V-7M0 4l-4-4M0 4l4-4M0-1l-3-3M0-1l3-3" stroke="${s}" stroke-width="1.3" fill="none"/>`,
  broccoli: (c, s) => `<path d="M-3 0h6l1 9h-8z" fill="${s}"/><g fill="${c}" ${dark}><circle cx="-6" cy="-1" r="5"/><circle cx="6" cy="-1" r="5"/><circle cy="-6" r="6"/></g>${dots([[-3, -7], [2, -5], [6, -2], [-6, -2]], 1, '#ffffff66')}`,
  cabbage: (c, s) => `<circle r="9.5" fill="${c}" ${dark}/><path d="M0 9C-6 4-6-4 0-8 6-4 6 4 0 9M-9 0c3 1 5 4 9 9M9 0c-3 1-5 4-9 9" stroke="${s}" stroke-width="1.6" fill="none"/>`,
  capsule: (c, s) => `<g transform="rotate(-38)"><rect x="-11" y="-5" width="22" height="10" rx="5" fill="${c}" ${dark}/><path d="M-6-1.500h9M-3 1.500h9" stroke="${s}" stroke-width="1.3"/></g>`,
  drop: (c, s) => `<path d="M0-9c3 2 3 5 5 8 4 6 0 12-5 12S-9 5-5-1c2-3 2-6 5-8z" fill="${c}" ${dark}/><path d="M-4-6c2-3 6-3 8 0M0-8v-4" stroke="${s}" stroke-width="2.4" fill="none"/>${shine}`,
  olive: (c, s) => `<path d="M-4-6c2-4 5-5 9-5M4-2c0-4 0-6 1-9" stroke="#5aa055" stroke-width="1.6" fill="none"/><ellipse cx="-5" cy="1" rx="5" ry="6.5" fill="${c}" ${dark}/><ellipse cx="5" cy="5" rx="5" ry="6.5" fill="${s}" ${dark}/>`,
  squash: (c, s) => `<ellipse cy="1" rx="11" ry="8.5" fill="${c}" ${dark}/><path d="M0-7c-5 4-5 12 0 16M0-7c5 4 5 12 0 16" stroke="#00000026" stroke-width="1.4" fill="none"/><path d="M0-7c0-3 1-4 3-5" stroke="${s}" stroke-width="3" fill="none"/>`,
  cob: (c, s) => `<path d="M0-12c5 2 6 8 5 14l-5 7-5-7c-1-6 0-12 5-14z" fill="${c}" ${dark}/>${dots([[-2, -6], [2, -6], [-2.5, -2], [2.5, -2], [0, -4], [0, 0]], .9, '#00000033')}<path d="M0 11C-8 7-8 0-6-4c2 5 4 8 6 15zM0 11c8-4 8-11 6-15-2 5-4 8-6 15z" fill="${s}"/>`,
  pod: (c, s) => `<g transform="rotate(-35)"><path d="M-12 0c5-7 19-7 24 0-5 6-19 6-24 0z" fill="${c}" ${dark}/>${dots([[-5, -.5], [0, -1], [5, -.5]], 2.3, s)}</g>`,
  avocado: (c, s) => `<path d="M0-11c4 0 4 5 6 9 3 6-1 12-6 12S-9 4-6-2c2-4 2-9 6-9z" fill="${c}"/><path d="M0-8c3 0 3 4 4 7 3 5-1 9-4 9s-7-4-4-9c1-3 1-7 4-7z" fill="${s}"/><circle cy="3" r="3" fill="#8a5a36"/>`,
  banana: (c, s) => `<path d="M-9-7C-8 3 0 8 10 5c-1 5-8 7-14 3-5-3-7-9-5-15z" fill="${c}" ${dark}/><path d="M-9-7l1-3" stroke="${s}" stroke-width="2.6"/>`,
  berries: (c, s) => `<path d="M0-6c0-3 1-5 3-6" stroke="#4a9a4f" stroke-width="1.8" fill="none"/>${[[-5, -3], [5, -3], [0, -4], [-3, 3], [3, 3], [0, 8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.2" fill="${c}" ${dark}/><circle cx="${x - 1.2}" cy="${y - 1.2}" r="1.1" fill="${s}"/>`).join('')}`,
  strawberry: (c, s) => `<path d="M0 11C-7 7-10 0-8-4c2-4 6-3 8-2 2-1 6-2 8 2 2 4-1 11-8 15z" fill="${c}" ${dark}/>${dots([[-4, 0], [0, 2], [4, 0], [-2, 5], [2, 6]], .8, '#ffe9a8')}<path d="M-6-6c2-2 4-2 6 0 2-2 4-2 6 0-2 3-4 3-6 1-2 2-4 2-6-1zM0-6v-4" fill="${s}" stroke="${s}"/>`,
  pineapple: (c, s) => `<ellipse cy="3" rx="7" ry="9" fill="${c}" ${dark}/><path d="M-6 0l9 10M-3-5l9 10M6 0l-9 10M3-5l-9 10" stroke="#00000033"/><path d="M0-5c-2-3-5-4-6-7 3 0 5 1 6 3 1-2 3-3 6-3-1 3-4 4-6 7zM0-5v-8" fill="${s}" stroke="${s}"/>`,
  nut: (c, s) => `<path d="M0-10c6 2 9 7 8 12-1 5-4 8-8 8s-7-3-8-8c-1-5 2-10 8-12z" fill="${c}" ${dark}/><path d="M0-7c3 3 4 10 0 15M0-7c-3 3-4 10 0 15" stroke="${s}" stroke-width="1.4" fill="none"/>`,
  seeds: (c, s) => [[-6, -4, 20], [1, -7, -30], [6, -1, 50], [-2, 0, -10], [-6, 5, 60], [3, 6, 10]].map(([x, y, r], i) => `<ellipse cx="${x}" cy="${y}" rx="3.6" ry="2.9" fill="${i % 3 === 2 ? s : c}" ${dark} transform="rotate(${r} ${x} ${y})"/>`).join(''),
  beans: (c, s) => [[-4, -5, -20], [5, 0, 60], [-3, 6, 15]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-6 0c0-5 9-6 11-1 1 3-2 5-4 3-1-1-2-1-3 0-2 2-4 1-4-2z" fill="${c}" ${dark}/><path d="M-3-2c1-1 3-1 4-1" stroke="${s}" fill="none"/></g>`).join(''),
  ear: (c, s) => `<path d="M0 12V-6" stroke="${s}" stroke-width="1.8"/>${[-8, -4, 0, 4].map((y) => `<ellipse cx="-3" cy="${y}" rx="2" ry="3.6" fill="${c}" transform="rotate(-32 -3 ${y})"/><ellipse cx="3" cy="${y}" rx="2" ry="3.6" fill="${c}" transform="rotate(32 3 ${y})"/>`).join('')}<ellipse cy="-10" rx="2" ry="3.4" fill="${c}"/>`,
  herb: (c, s) => `<path d="M0 12C0 4 1-2 0-9" stroke="${s}" stroke-width="1.8" fill="none"/>${leaf(0, 6, -70, .9, c)}${leaf(0, 6, 10, .9, c)}${leaf(0, 0, -75, .85, c)}${leaf(0, 0, 15, .85, c)}${leaf(0, -5, -32, .8, c)}`,
  spice: (c, s) => `<path d="M-10 3h20c0 5-4 8-10 8s-10-3-10-8z" fill="#efe7da" ${dark}/><path d="M-9 3C-6-5-2-8 0-8s6 3 9 11z" fill="${c}"/>${dots([[-2, -2], [2, 0], [-4, 1], [0, -5]], .9, s)}`,
  drumstick: (c, s) => `<path d="M3 3l6 7" stroke="${s}" stroke-width="4"/><path d="M5 5C2 9-6 7-8 1c-3-7 3-12 9-9 6 2 8 9 4 13z" fill="${c}" ${dark}/>${shine}`,
  mince: (c, s) => `<path d="M-10 6c-1-5 2-6 3-9 2-4 5-5 8-4 5 0 6 4 7 7 2 2 3 6 0 7H-9z" fill="${c}" ${dark}/><path d="M-6 3c1-3 3-3 4 0M0-2c1-3 4-2 4 0M1 4c1-3 4-3 5 0M-3-4c1-2 2-2 3-1" stroke="${s}" stroke-width="1.7" fill="none"/>`,
  steak: (c, s) => `<path d="M-10 1c-1-7 5-10 11-9 7 0 11 5 9 9-2 5-6 3-9 6-4 4-10 1-11-6z" fill="${s}" ${dark}/><path d="M-7 1c-1-5 4-7 8-6 5 0 8 3 6 5-2 3-5 2-7 4-3 3-6 1-7-3z" fill="${c}"/>`,
  bacon: (c, s) => `<path d="M-11-5c4-4 7 3 11 0s7 2 11-1v5c-4 3-7-2-11 1s-7-4-11 0z" fill="${c}"/><path d="M-11-3c4-4 7 3 11 0s7 2 11-1" stroke="${s}" stroke-width="1.6" fill="none"/><path d="M-11 4c4-4 7 3 11 0s7 2 11-1v5c-4 3-7-2-11 1s-7-4-11 0z" fill="${c}"/><path d="M-11 6c4-4 7 3 11 0s7 2 11-1" stroke="${s}" stroke-width="1.6" fill="none"/>`,
  sausage: (c, s) => `<path d="M-8-5C-5 2 1 6 8 5" stroke="${c}" stroke-width="8" fill="none"/><path d="M-6-4C-3 1 1 4 6 4" stroke="${s}" stroke-width="1.7" fill="none"/>`,
  fish: (c, s) => `<path d="M-11 0C-6-8 4-7 7 0 4 7-6 8-11 0zM6 0l6-6v12z" fill="${c}" ${dark}/><circle cx="-6" cy="-1.5" r="1.2" fill="#2d2a33"/><path d="M-2-4c2 3 2 5 0 8" stroke="${s}" stroke-width="1.7" fill="none"/>`,
  prawn: (c, s) => `<path d="M7-7C-4-12-11-2-6 5c2 3 6 4 9 3" stroke="${c}" stroke-width="6.5" fill="none"/><path d="M3 8l6 3M3 8l7-1M7-7l4-3" stroke="${c}" stroke-width="2"/><path d="M-6-4l3 2M-8 1l4 0M-5 6l3-2" stroke="${s}" stroke-width="1.3"/>`,
  shell: (c, s) => `<path d="M-10-2c3-8 17-8 20 0-1 6-6 9-10 11-4-2-9-5-10-11z" fill="${c}" ${dark}/><path d="M0 8V-7M0 8l-6-13M0 8l6-13" stroke="${s}" stroke-width="1.2" fill="none"/>`,
  egg: (c, s) => `<path d="M-10 0c-1-8 5-10 10-9s11 2 10 8-6 10-11 9S-9 6-10 0z" fill="${s}" ${dark}/><circle r="4.5" fill="${c}"/>`,
  carton: (c, s) => `<path d="M-7-5l3-5h8l3 5v15H-7z" fill="${s}" ${dark}/><path d="M-7-5h14v5H-7z" fill="${c}"/><circle cy="5" r="2.4" fill="${c}"/>`,
  tub: (c, s) => `<path d="M-9-4H9L7 9H-7z" fill="${s}" ${dark}/><path d="M-8 0H8l-.8 5H-7.200z" fill="${c}"/><rect x="-10" y="-8" width="20" height="4" rx="2" fill="${c}"/>`,
  butter: (c, s) => `<path d="M-10-2l5-5H10l-4 5zM-10-2H6v8h-16z" fill="${c}" ${dark}/><path d="M-10-2l5-5H10l-4 5z" fill="${s}"/><path d="M6-2l4-5v8L6 6z" fill="${c}" ${dark}/>`,
  cheese: (c, s) => `<path d="M-11 2L6-8c3 2 5 5 5 10z" fill="${s}" ${dark}/><path d="M-11 2h22v7h-22z" fill="${c}" ${dark}/>${dots([[-5, 5.5], [3, 6.5]], 1.7, s)}`,
  cube: (c, s) => `<path d="M0-9l9 4.500v9L0 9l-9-4.500v-9z" fill="${c}" ${dark}/><path d="M0-9l9 4.500L0 0l-9-4.500z" fill="${s}"/><path d="M0 0v9" stroke="#00000030"/>`,
  bag: (c, s) => `<path d="M-7-7h14l1 16c-4 1-12 1-16 0z" fill="${s}" ${dark}/><path d="M-7-10h14v4H-7z" fill="${c}"/><rect x="-5" y="-2" width="10" height="7" rx="2" fill="${c}"/>`,
  shaker: (c, s) => `<path d="M-5-4H5l3 14H-8z" fill="${s}" ${dark}/><path d="M-5-4c0-6 10-6 10 0z" fill="${c}"/>${dots([[-2, -6], [2, -6]], .8, '#fff')}`,
  pasta: (c, s) => `<path d="M-10 4C-9-8 9-8 10 4M-6 5C-5-4 5-4 6 5M-9-2C-2 8 6 6 9-3" stroke="${c}" stroke-width="3" fill="none"/><path d="M-10 6c5 3 15 3 20 0" stroke="${s}" stroke-width="3" fill="none"/>`,
  bowl: (c, s) => `<path d="M-7-1c0-5 5-5 5 0M-2-1c0-6 6-6 6 0M3-1c0-4 5-4 5 0" stroke="${c}" stroke-width="2.4" fill="none"/><path d="M-11-1h22c0 7-5 10-11 10S-11 6-11-1z" fill="${s}" ${dark}/>`,
  bread: (c, s) => `<path d="M-8-3c-4-3-1-7 3-7H5c4 0 7 4 3 7V9H-8z" fill="${c}" ${dark}/><path d="M-6-3c-2-2-1-5 2-5h8c3 0 4 3 2 5v10H-6z" fill="${s}"/>`,
  bun: (c, s) => `<path d="M-10 1C-10-11 10-11 10 1z" fill="${c}" ${dark}/><path d="M-10 3h20c0 4-2 6-4 6H-6c-2 0-4-2-4-6z" fill="${c}" ${dark}/><path d="M-10 2h20" stroke="${s}" stroke-width="2"/>${dots([[-4, -4], [0, -6], [4, -4]], .9, s)}`,
  flat: (c, s) => `<ellipse rx="11" ry="8.5" fill="${c}" ${dark}/>${dots([[-5, -2], [1, -4], [5, 1], [-2, 3]], 1.6, s)}`,
  bottle: (c, s) => `<path d="M-2-12h4v5c4 2 5 4 5 7v11H-7V0c0-3 1-5 5-7z" fill="${c}" ${dark}/><rect x="-3" y="-13" width="6" height="3.5" rx="1" fill="${s}"/><rect x="-7" y="1" width="14" height="6" fill="#ffffffb0"/>`,
  can: (c, s) => `<path d="M-7-8v16c0 3 14 3 14 0V-8z" fill="${c}" ${dark}/><ellipse cy="-8" rx="7" ry="2.5" fill="#dcdce2" ${dark}/><path d="M-7-3v7c0 3 14 3 14 0v-7c0 3-14 3-14 0z" fill="${s}"/>`,
  jar: (c, s) => `<rect x="-8" y="-6" width="16" height="16" rx="4" fill="${c}" ${dark}/><rect x="-7" y="-11" width="14" height="5" rx="1.5" fill="${s}" ${dark}/><rect x="-5" y="-1" width="10" height="6" rx="1.5" fill="#ffffffb0"/>`,
};

const food = (c, x, y, size, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${FOOD[c.art](c.color, c.second)}</g>`;
const G = '#5aa84f', D = '#3f8f45', WOOD = '#9a6b43';
// Every plant stands on 32 58 in a box of 64 by 64
const GROW = {
  root: (c) => `<path d="M32 40c-1-12-8-18-14-20M32 40c0-14 0-20 1-28M32 40c1-12 8-18 14-20" stroke="${G}" stroke-width="3" fill="none"/>${leaf(18, 22, -50, 1.3, G)}${leaf(24, 26, -10, 1.2, D)}${leaf(32, 16, -28, 1.5, G)}${leaf(40, 26, 5, 1.2, D)}${leaf(45, 21, 30, 1.3, G)}${food(c, 32, 46, 1.15)}`,
  vine: (c) => `<path d="M32 58V20" stroke="${D}" stroke-width="3"/><g fill="${G}"><circle cx="22" cy="34" r="11"/><circle cx="42" cy="34" r="11"/><circle cx="32" cy="22" r="12"/></g><g fill="${D}" opacity=".5"><circle cx="26" cy="26" r="4"/><circle cx="40" cy="40" r="4"/></g>${food(c, 21, 38, .72)}${food(c, 43, 34, .72)}${food(c, 32, 22, .72)}`,
  tree: (c) => `<path d="M32 58V34M32 44l-8-8M32 42l8-8" stroke="${WOOD}" stroke-width="5" fill="none"/><g fill="${D}"><circle cx="19" cy="27" r="12"/><circle cx="45" cy="27" r="12"/><circle cx="32" cy="17" r="14"/></g><g fill="${G}"><circle cx="24" cy="21" r="8"/><circle cx="41" cy="20" r="8"/></g>${food(c, 19, 30, .62)}${food(c, 45, 29, .62)}${food(c, 32, 16, .62)}`,
  climb: (c) => `<path d="M22 58L32 10l10 48M26 40h12" stroke="${WOOD}" stroke-width="2.6" fill="none"/><path d="M26 56c12-6-4-14 8-20s-6-12 0-20" stroke="${G}" stroke-width="2.6" fill="none"/>${leaf(28, 48, -80, 1.2, G)}${leaf(37, 38, 20, 1.2, D)}${leaf(29, 26, -70, 1.1, G)}${leaf(34, 18, 10, 1.1, D)}${food(c, 41, 48, .68)}${food(c, 22, 36, .68)}${food(c, 40, 24, .68)}`,
  head: (c) => `<path d="M32 56C20 58 10 52 9 42c10 0 16 4 23 14zM32 56c12 2 22-4 23-14-10 0-16 4-23 14z" fill="${D}"/>${food(c, 32, 38, 1.55)}`,
  ground: (c) => `<path d="M10 52c6-14 14-12 20-8 8-10 18-4 24 6" stroke="${G}" stroke-width="2.6" fill="none"/>${leaf(14, 46, -60, 1.5, G)}${leaf(50, 44, 20, 1.5, D)}${leaf(40, 40, -10, 1.2, G)}${food(c, 32, 44, 1.25)}`,
  tuft: (c) => `${food(c, 20, 42, 1, -10)}${food(c, 44, 42, 1, 10)}${food(c, 32, 38, 1.35)}`,
  stalk: (c) => `<path d="M20 58V30M32 58V24M44 58V30" stroke="${G}" stroke-width="2.6"/>${leaf(20, 52, -70, 1.3, G)}${leaf(32, 50, 20, 1.5, D)}${leaf(44, 54, 10, 1.3, G)}${food(c, 20, 28, .85)}${food(c, 44, 28, .85)}${food(c, 32, 20, 1)}`,
  pot: (c) => `${food(c, 32, 27, 1.5)}<path d="M18 40h28l-4 18H22z" fill="#c8704a"/><path d="M16 36h32v6H16z" fill="#db8259"/>`,
};

export const icon = (c) => `<svg viewBox="-15 -15 30 30" aria-hidden="true">${FOOD[c.art](c.color, c.second)}</svg>`;
export const plant = (c) => `<svg viewBox="0 0 64 64" aria-hidden="true">${GROW[c.grow](c)}</svg>`;
