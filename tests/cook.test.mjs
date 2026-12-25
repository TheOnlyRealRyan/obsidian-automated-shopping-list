import test from 'node:test';
import assert from 'node:assert/strict';
import { times, spoken, clock } from '../docs/cook.js';

test('times in a step become timers, the shorter end of a range first', () => {
  const t = (s) => times(s).map(spoken);
  assert.deepEqual(t('Cover and simmer for 20 minutes.'), ['20 min']);
  assert.deepEqual(t('Boil for 15-20 minutes until tender, then rest 5 to 10 mins.'), ['15 min', '5 min']);
  assert.deepEqual(t('Bake for 2 hours, checking from 1 hour 45 minutes.'), ['2 h', '1 h 45 min']);
  assert.deepEqual(t('Fry about 1 1/2 minutes, or half an hour in the oven.'), ['1 min 30 sec', '30 min']);
  assert.deepEqual(t('Bubble for 1.5-2 hours, then cook 5 more minutes.'), ['1 h 30 min', '5 min']);
  assert.deepEqual(t('Toast for a minute.'), ['1 min']);
});

test('other numbers do not become timers', () => {
  for (const s of ['Heat the oven to 180C.', 'Stir every 5 minutes.', 'Add 20 g of butter and 2 tbsp honey.', 'Fry for a few minutes.', 'Boil for 1 minute less than the packet says.', 'Use a 33 x 22 x 7 cm dish.'])
    assert.deepEqual(times(s), [], s);
});

test('a clock counts in minutes, and in hours when it needs to', () => {
  assert.deepEqual([clock(5), clock(600), clock(5405)], ['0:05', '10:00', '1:30:05']);
});
