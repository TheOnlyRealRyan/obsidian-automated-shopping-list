// A search box without words in it: a magnifying glass, which drops into a flat blob once the box is chosen and bounces up as its blinking line. The version before the bounce is in commit 4f8cabe. The styles are under .seek
const GLASS = '<svg viewBox="0 0 24 24" aria-hidden="true"><g><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></g><rect/></svg>';
// input: the html of an <input> with a name for screen readers. Its placeholder is one space, by which the styles see that it is empty
export const seek = (input) => `<span class="seek">${input.replace(/ placeholder="[^"]*"/, '').replace('<input', '<input placeholder=" "')}${GLASS}</span>`;
