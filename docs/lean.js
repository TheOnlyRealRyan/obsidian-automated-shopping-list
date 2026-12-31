// What the four lists share (dinner plan, recipes, shopping, in my fridge): one box to type in, a button that opens
// the filters, and beside the number of items the filters that are on, each with a cross that takes it off.
export const svg = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
export const SLIDERS = '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>';

// `n`: how many are on. `more`: further attributes, such as disabled
export const toolButton = (where, key, label, icon, on, n = 0, more = '') => `<button type="button" class="btn${on ? ' on' : ''}" data-act="tool" data-where="${where}" data-v="${key}" aria-expanded="${on}"${more}>${svg(icon)}${label}${n ? `<b aria-label="${n} on">${n}</b>` : ''}</button>`;
export const filtersButton = (where, on, n, more) => toolButton(where, 'filters', 'Filters', SLIDERS, on, n, more);
// The order of a list, apart from the filters as it hides nothing: a button with the select over it. `list`: [value, label]
export const orderButton = (list, now, set, data, label = 'Order by') => `<label class="btn order-by${set ? ' set' : ''}" title="Order by">${svg('<path d="M7 5v14M3.500 15.500L7 19l3.500-3.500M17 19V5M13.500 8.500L17 5l3.500 3.500"/>')}<span aria-hidden="true">${list.find(([v]) => v === now)?.[1] ?? ''}</span><select ${data} aria-label="${label}">${list.map(([v, l]) => `<option value="${v}"${v === now ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
export const offChip = (label, data) => `<button type="button" class="chip" ${data} aria-label="Take off ${label}">${label}<span aria-hidden="true">×</span></button>`;

export const CHECK = svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>');
export const BIN = svg('<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10.300 10.500v5.500M13.700 10.500v5.500"/>');
export const PENCIL = svg('<path d="M4.500 19.500l1-4.200L16.300 4.500l3.200 3.200L8.700 18.500zM14 6.800l3.200 3.200"/>');
