// A search box without words in it: a magnifying glass, which turns into the blinking line of the box once it is chosen. The styles are under .seek
const GLASS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle r="6.5"/><path d="M0-4v8"/></svg>';
// input: the html of an <input> with a name for screen readers. Its placeholder is one space, by which the styles see that it is empty
export const seek = (input) => `<span class="seek">${input.replace(/ placeholder="[^"]*"/, '').replace('<input', '<input placeholder=" "')}${GLASS}</span>`;
