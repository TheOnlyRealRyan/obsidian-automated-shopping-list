// The energy box of a form: kcal, or the kJ of a South African label. Only kcal are ever kept and shown, so kJ are turned into kcal while typing.
import { KJ, kcalOf } from './intake.js';

export function energy({ keep, acts }) {
  // `value` is in kcal. An empty box starts with the unit that was used the last time
  function field(value, guess = null, label = 'Energy') {
    const set = value ?? '', unit = set === '' ? keep.get('energy unit', 'kcal') : 'kcal';
    return `<div class="energy"><label><span>${label}</span><input class="field" name="kcal" inputmode="decimal" autocomplete="off" value="${set}" data-unit="${unit}" data-guess="${guess ?? ''}" placeholder="${shown(guess, unit)}"></label><div class="seg" role="group" aria-label="Unit of the energy">${['kcal', 'kJ'].map((u) => `<button type="button" data-act="energy-unit" data-u="${u}" aria-pressed="${u === unit}">${u}</button>`).join('')}</div><small class="muted" data-kcal role="status"></small></div>`;
  }
  const shown = (kcal, unit) => (kcal === null || kcal === undefined || kcal === '' ? '' : unit === 'kJ' ? Math.round(kcal * KJ) : kcal);
  const typed = (i) => { const s = i.value.trim().replace(/(\d)\s(?=\d{3}(?!\d))/g, '$1'); return s ? kcalOf(s, i.dataset.unit) ?? s : ''; };
  const read = (f) => String(typed(f.elements.kcal)); // for a form: the kcal, '' when empty, or what was typed when that is no number
  function tell(i) {
    const n = typed(i), kj = i.dataset.unit === 'kJ' || /kj/i.test(i.value);
    i.closest('.energy').querySelector('[data-kcal]').textContent = kj && typeof n === 'number' ? `= ${n} kcal` : '';
  }
  function guess(f, kcal) { const i = f.elements.kcal; i.dataset.guess = kcal ?? ''; i.placeholder = shown(kcal, i.dataset.unit); }

  acts['energy-unit'] = (b) => {
    const box = b.closest('.energy'), i = box.querySelector('input'), u = b.dataset.u;
    if (i.dataset.unit === u) return;
    if (i.value && i.value === i.defaultValue && kcalOf(i.value) !== null && i.dataset.unit === 'kcal') i.value = i.defaultValue = shown(kcalOf(i.value), 'kJ'); // a saved figure is converted; one just typed keeps its digits
    else if (i.value && i.value === i.defaultValue && typeof typed(i) === 'number') i.value = i.defaultValue = typed(i);
    i.dataset.unit = u; i.placeholder = shown(i.dataset.guess, u); keep.set('energy unit', u);
    for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b);
    tell(i);
  };
  document.addEventListener('input', (e) => { if (e.target.closest?.('.energy')) tell(e.target); });
  return { field, read, guess };
}
