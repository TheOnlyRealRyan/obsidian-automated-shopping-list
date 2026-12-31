// Surprise dinners: what the notes hold, and what each person sees. And the photo that goes with a cook.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../docs/vault.js';
import * as P from '../docs/people.js';
import { SURPRISE, coverOps, isOpen } from '../docs/surprise.js';
import { readCooks, setCook } from '../docs/cooks.js';
import { albums, latestWithout } from '../docs/scrapbook.js';
import { history } from '../docs/vault-scripts.js';

const date = '2027-01-02', rec = { date, who: 'Ryan', name: 'Lasagna' };
const dates = { Fri: '2027-01-01', Sat: date, Sun: '2027-01-03' };
const kit = (me, more = {}) => ({ recs: new Map([[date, rec]]), dateOf: (day) => dates[day] ?? day, me, open: () => false, ...more });
const plan = (day, from, to) => ({ doc: 'plan', do: 'plan', row: 1, day, from, to, link: true });
const people = (d, who = '', name = '') => ({ doc: 'people', do: 'surprise', date: d, who, name });

test('the note: one surprise for each date, and the same change twice does nothing', () => {
  const t = P.setSurprise(P.PEOPLE, rec);
  assert.match(t, /## Surprises\n\n- 2027-01-02: Ryan, \[\[Lasagna\]\]\n/);
  assert.deepEqual(P.readSurprises(t), [rec]);
  assert.equal(P.setSurprise(t, rec), t);
  assert.deepEqual(P.readSurprises(P.setSurprise(t, { ...rec, name: 'Curry' })), [{ ...rec, name: 'Curry' }]);
  const none = P.setSurprise(t, { date, who: '', name: '' });
  assert.deepEqual(P.readSurprises(none), []);
  assert.equal(P.setSurprise(none, { date, who: '', name: '' }), none);
});

test('it opens at dinner time', () => {
  const at = (today, time) => isOpen(rec, { today, time, dinner: '18:30' });
  assert.deepEqual([at('2027-01-01', '23:00'), at(date, '18:29'), at(date, '18:30'), at('2027-01-03', '08:00')], [false, false, true, true]);
});

test('whoever planned it: another dish stays a surprise, clearing it can be undone', () => {
  const back = new Map(), k = kit('Ryan', { back, now: 0 });
  assert.deepEqual(coverOps([plan('Sat', 'Lasagna', 'Curry')], k), [people(date, 'Ryan', 'Curry')]);
  assert.deepEqual(coverOps([plan('Sat', 'Lasagna', '')], k), [{ ...plan('Sat', SURPRISE, '') }, people(date)]);
  assert.deepEqual(coverOps([plan('Sat', '', 'Lasagna')], kit('Ryan', { recs: new Map(), back, now: 5000 })), [{ ...plan('Sat', '', SURPRISE), link: false }, people(date, 'Ryan', 'Lasagna')]);
  const late = plan('Sat', '', 'Lasagna');
  assert.deepEqual(coverOps([late], kit('Ryan', { recs: new Map(), back: new Map([[date, { rec, at: 0 }]]), now: 60000 })), [late]);
  assert.deepEqual(coverOps([plan('Fri', '', 'Curry')], k), [plan('Fri', '', 'Curry')]);
});

test('the other one can replace it, and moving dinners takes it along', () => {
  assert.deepEqual(coverOps([plan('Sat', SURPRISE, 'Curry')], kit('Micaela')), [plan('Sat', SURPRISE, 'Curry'), people(date)]);
  const swap = (day, day2, from, to) => ({ doc: 'plan', do: 'swap', row: 0, row2: 1, day, day2, from, to, fromLink: true, toLink: true });
  const out = coverOps([swap('Fri', 'Sat', 'Curry', 'Lasagna'), swap('Fri', 'Sun', 'Lasagna', 'Soup')], kit('Ryan'));
  assert.deepEqual(out.filter((o) => o.do === 'swap').map((o) => [o.from, o.to]), [['Curry', SURPRISE], [SURPRISE, 'Soup']]);
  const note = out.filter((o) => o.do === 'surprise').reduce((t, o) => P.setSurprise(t, o), P.setSurprise(P.PEOPLE, rec));
  assert.deepEqual(P.readSurprises(note), [{ ...rec, date: dates.Sun }]);
});

test('once it is over, a cooked dinner goes by its own name', () => {
  const op = { doc: 'weeks', do: 'plan', day: date, to: 'Lasagna', link: true, said: 'yes' };
  assert.deepEqual(coverOps([op], kit('Micaela', { open: () => true })), [op, people(date)]);
});

test('a photo with a cook: an extra column that the rest of the note survives', () => {
  let t = history.add('', { name: 'Lasagna', at: '2026-12-01T18:00:00' });
  t = history.add(t, { name: 'Lasagna', at: '2026-12-20T18:00:00' });
  t = setCook(t, { name: 'Lasagna', at: '2026-12-01 18:00', photo: 'Lasagna 2026-12-01.jpg', minutes: 50 });
  assert.match(t, /\| \[\[Lasagna 2026-12-01\.jpg\]\] \|/);
  assert.deepEqual(readCooks(t).map((x) => [x.name, x.day, x.minutes, x.photo]), [['Lasagna', '2026-12-01', 50, 'Lasagna 2026-12-01.jpg'], ['Lasagna', '2026-12-20', null, '']]);
  assert.equal(history.read(t).length, 2);
  assert.equal(readCooks(setCook(t, { name: 'Lasagna', at: '2026-12-01 18:00', photo: '' }))[0].photo, '');
  assert.deepEqual(albums(readCooks(t)).map((a) => [a.name, a.shots.length]), [['Lasagna', 1]]);
  assert.equal(latestWithout(readCooks(t), '2026-12-21').day, '2026-12-20');
  assert.equal(latestWithout(readCooks(t), '2026-12-30'), null);
});
