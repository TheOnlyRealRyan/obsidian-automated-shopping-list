// A little egg with a chef's hat, who tosses something in a pan while the site gets ready. `scarf` is the colour of the person who signs in.
// The movements are in style.css: `wow` is the hop at each step, `served` the end, and `stuck` when Google Drive cannot be reached.
const TOSSED = [ // one for each step
  '<path d="M-3-7C4-8 6-3 4 2L-1 11C-5 6-7-3-3-7z" fill="#f08a34"/><path d="M-1-7l-4-6M0-7l1-7M1-7l5-5" stroke="#4ea25a" stroke-width="2.5"/>', // carrot
  '<circle r="8.5" fill="#dd4b3e"/><path d="M0-8v-4M0-8l-5-2M0-8l5-2" stroke="#4ea25a" stroke-width="2.5"/>', // tomato
  '<circle cx="-5" cy="-3" r="5.5" fill="#4ea25a"/><circle cx="5" cy="-3" r="5.5" fill="#4ea25a"/><circle cy="-8" r="6" fill="#5fb56c"/><path d="M0 0v9" stroke="#8cc27a" stroke-width="5"/>', // broccoli
  '<path d="M7-7C-4-12-12-2-7 5c2 3 6 4 9 3" stroke="#f0806a" stroke-width="7"/><path d="M2 8l6 4M2 8l7-1" stroke="#f0806a" stroke-width="2.5"/>', // prawn
  '<path d="M-10 0c-1-8 5-10 10-9s11 2 10 8-6 10-11 9S-9 6-10 0z" fill="#fffaf0" stroke="#e6dcc8" stroke-width="1.5"/><circle r="4.5" fill="#f5b731"/>', // fried egg
];

// What the chef has earned (outfit() in plants.js says how). Drawn on the head, and in the hand that is free; the golden pan takes the place of the pan
const TOQUE = '<path d="M34 44V31c-10-2-10-16 1-16 3-9 27-9 30 0 11 0 11 14 1 16v13c-9 4-23 4-32 0z"/><path class="fold" d="M34 37c9 4 23 4 32 0M44 24v6M56 24v6"/>';
const HAT = {
  toque: TOQUE,
  straw: '<path d="M35 41c0-17 4-23 15-23s15 6 15 23z" style="fill:#f0cf7a;stroke:#cfa648"/><path d="M35 40c0-3 0-5 1-8 9 3 19 3 28 0 1 3 1 5 1 8z" style="fill:#d9534a;stroke:none"/><path d="M22 43c6-6 50-6 56 0-6 6-50 6-56 0z" style="fill:#f4d98c;stroke:#cfa648"/>',
  beret: '<path d="M51 22l2-6" style="stroke:#8f2f3a;stroke-width:4"/><path d="M28 42c-6-12 8-21 23-21 17 0 28 9 22 17-5 6-14 4-21 5-9 1-17 3-24-1z" style="fill:#c8434f;stroke:#8f2f3a"/><path d="M34 43c9-4 22-5 32-2" class="fold" style="stroke:#8f2f3a"/>',
  bandana: '<path d="M71 44c7-3 11 0 13 5-5 1-9 0-13-3zM71 46c5 2 7 6 6 11-4-2-6-5-7-9z" style="fill:#2f6fb5;stroke:#1f4f86"/><path d="M27 52c1-13 11-18 23-18s22 5 23 18c-14-6-32-6-46 0z" style="fill:#3d86d1;stroke:#1f4f86"/><path d="M37 43h.01M46 39h.01M55 42h.01M64 45h.01M46 46h.01" style="stroke:#fff;stroke-width:3.6"/>',
  tall: '<path d="M34 44V18c-10-1-10-14 0-15 4-8 28-8 32 0 10 1 10 14 0 15v26c-9 4-23 4-32 0z"/><path class="fold" d="M42 16v18M50 14v20M58 16v18"/><path d="M34 37c9 4 23 4 32 0v7c-9 4-23 4-32 0z" style="fill:#f2c14a;stroke:#c9922a"/>',
  crown: '<path d="M31 45l-4-25 12 9 11-16 11 16 12-9-4 25c-11 4-27 4-38 0z" style="fill:#f7c948;stroke:#c9922a"/><path d="M50 38h.01" style="stroke:#d9434f;stroke-width:7"/><path d="M38 39h.01M62 39h.01" style="stroke:#3d86d1;stroke-width:5"/>',
};
const TOOL = {
  spoon: '<path d="M20 90L12 58" stroke="#b07a45" stroke-width="3.5"/><ellipse cx="10" cy="51" rx="6" ry="8.5" transform="rotate(-14 10 51)" fill="#c9935a" stroke="#9a6b38" stroke-width="1.5"/>',
  can: '<path d="M4 84L-8 74M-12 78l7-8" stroke="#3f8f7f" stroke-width="3.5"/><path d="M3 82h19v17H6z" fill="#57b3a0" stroke="#3f8f7f" stroke-width="2"/><path d="M8 82c0-10 16-10 17 4" stroke="#3f8f7f" stroke-width="3" fill="none"/>',
  whisk: '<path d="M20 90l-4-16" stroke="#8a5a36" stroke-width="4.5"/><path d="M16 74C4 66 2 50 10 47s14 13 6 27zM16 74C10 64 8 54 10 47M16 74c2-10-2-22-6-27" stroke="#a3a3b0" stroke-width="2" fill="none"/>',
  fork: '<path d="M20 92L10 62" stroke="#a9744a" stroke-width="3.5"/><path d="M3 48l3 11c1 4 8 2 7-2L10 46M6.5 47l4 15" stroke="#8b8b98" stroke-width="2.8" fill="none"/>',
};
export const hatIcon = (id) => `<svg class="chef piece" viewBox="16 -4 72 62" aria-hidden="true"><g class="toque">${HAT[id]}</g></svg>`;
export const toolIcon = (id) => (TOOL[id] ? `<svg class="chef piece" viewBox="-16 42 46 60" aria-hidden="true">${TOOL[id]}</svg>` : `<svg class="chef piece${id === 'gold' ? ' gold' : ''}" viewBox="78 62 40 36" aria-hidden="true"><path class="pan" d="M80 79h12"/><path class="pan bowl" d="M91 76h24c0 6-4 9-12 9s-12-3-12-9z"/></svg>`);

// still: in the garden, where nothing is tossed and only the chosen tool is held
export const chef = (scarf, { hat = 'toque', tool = 'pan' } = {}, still = false) => `<svg class="chef${tool === 'gold' ? ' gold' : ''}${still ? ' still' : ''}" viewBox="0 0 120 120" style="--scarf:var(--${scarf})" aria-hidden="true">
  <ellipse class="shade" cx="50" cy="109" rx="25" ry="4"/>
  <g class="body"><path class="feet" d="M41 103v5M59 103v5"/>
    <path class="arm rest" d="M26 74c-6 2-8 7-6 12"/>${TOOL[tool] ?? ''}
    <path class="egg" d="M50 40c17 0 27 21 27 38 0 17-12 27-27 27S23 95 23 78c0-17 10-38 27-38z"/>
    <path class="scarf" d="M25 85c14 8 36 8 50 0l1 6c-15 8-37 8-52 0zM49 93l-7 11 8-3 6 4-1-12z"/>
    <g class="eyes"><circle cx="41" cy="66" r="3.2"/><circle cx="59" cy="66" r="3.2"/></g><path class="glad" d="M37 67c2-4 6-4 8 0M55 67c2-4 6-4 8 0"/>
    <path class="smile" d="M44 74c3 4 9 4 12 0"/><path class="sad" d="M44 78c3-4 9-4 12 0"/><circle class="cheek" cx="34" cy="73" r="3.5"/><circle class="cheek" cx="66" cy="73" r="3.5"/>
    <g class="toque">${HAT[hat] ?? TOQUE}</g>
    <g class="toss"><path class="arm" d="M74 76c4 4 8 5 12 3"/>${still && TOOL[tool] ? '' : '<path class="pan" d="M84 79h8"/><path class="pan bowl" d="M91 76h24c0 6-4 9-12 9s-12-3-12-9z"/>'}</g>
  </g>
  ${still ? '' : `<g transform="translate(103 68)">${TOSSED.map((t, i) => `<g class="food${i ? '' : ' now'}">${t}</g>`).join('')}</g>`}</svg>`;
