// A little egg with a chef's hat, who tosses something in a pan while the site gets ready. `scarf` is the colour of the person who signs in.
// The movements are in style.css: `wow` is the hop at each step, `served` the end, and `stuck` when Google Drive cannot be reached.
const TOSSED = [ // one for each step
  '<path d="M-3-7C4-8 6-3 4 2L-1 11C-5 6-7-3-3-7z" fill="#f08a34"/><path d="M-1-7l-4-6M0-7l1-7M1-7l5-5" stroke="#4ea25a" stroke-width="2.500"/>', // carrot
  '<circle r="8.500" fill="#dd4b3e"/><path d="M0-8v-4M0-8l-5-2M0-8l5-2" stroke="#4ea25a" stroke-width="2.500"/>', // tomato
  '<circle cx="-5" cy="-3" r="5.500" fill="#4ea25a"/><circle cx="5" cy="-3" r="5.500" fill="#4ea25a"/><circle cy="-8" r="6" fill="#5fb56c"/><path d="M0 0v9" stroke="#8cc27a" stroke-width="5"/>', // broccoli
  '<path d="M7-7C-4-12-12-2-7 5c2 3 6 4 9 3" stroke="#f0806a" stroke-width="7"/><path d="M2 8l6 4M2 8l7-1" stroke="#f0806a" stroke-width="2.500"/>', // prawn
  '<path d="M-10 0c-1-8 5-10 10-9s11 2 10 8-6 10-11 9S-9 6-10 0z" fill="#fffaf0" stroke="#e6dcc8" stroke-width="1.500"/><circle r="4.500" fill="#f5b731"/>', // fried egg
];

export const chef = (scarf) => `<svg class="chef" viewBox="0 0 120 120" style="--scarf:var(--${scarf})" aria-hidden="true">
  <ellipse class="shade" cx="50" cy="109" rx="25" ry="4"/>
  <g class="body"><path class="feet" d="M41 103v5M59 103v5"/>
    <path class="arm rest" d="M26 74c-6 2-8 7-6 12"/>
    <path class="egg" d="M50 40c17 0 27 21 27 38 0 17-12 27-27 27S23 95 23 78c0-17 10-38 27-38z"/>
    <path class="scarf" d="M25 85c14 8 36 8 50 0l1 6c-15 8-37 8-52 0zM49 93l-7 11 8-3 6 4-1-12z"/>
    <g class="eyes"><circle cx="41" cy="66" r="3.200"/><circle cx="59" cy="66" r="3.200"/></g><path class="glad" d="M37 67c2-4 6-4 8 0M55 67c2-4 6-4 8 0"/>
    <path class="smile" d="M44 74c3 4 9 4 12 0"/><path class="sad" d="M44 78c3-4 9-4 12 0"/><circle class="cheek" cx="34" cy="73" r="3.500"/><circle class="cheek" cx="66" cy="73" r="3.500"/>
    <g class="toque"><path d="M34 44V31c-10-2-10-16 1-16 3-9 27-9 30 0 11 0 11 14 1 16v13c-9 4-23 4-32 0z"/><path class="fold" d="M34 37c9 4 23 4 32 0M44 24v6M56 24v6"/></g>
    <g class="toss"><path class="arm" d="M74 76c4 4 8 5 12 3"/><path class="pan" d="M84 79h8"/><path class="pan bowl" d="M91 76h24c0 6-4 9-12 9s-12-3-12-9z"/></g>
  </g>
  <g transform="translate(103 68)">${TOSSED.map((t, i) => `<g class="food${i ? '' : ' now'}">${t}</g>`).join('')}</g></svg>`;
