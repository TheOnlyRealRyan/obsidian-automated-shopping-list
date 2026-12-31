// From someone's body, activity and goal to their calories, macros, vitamins and minerals for a day. Pure sums, for adults of 18 and older.
// preferences.js asks the questions, goalnote.js keeps the answers and goals.js holds the days against the result.
import { norm } from './vault.js';

export const GENDERS = [['female', 'Female'], ['male', 'Male'], ['unsaid', 'Prefer not to say']];
export const ACTIVITIES = [ // the usual factors on the energy the body uses at rest
  ['sitting', 'Mostly sitting', 'Desk work, little exercise', 1.2],
  ['light', 'Lightly active', 'Walks, or exercise 1 to 3 days a week', 1.375],
  ['moderate', 'Active', 'Exercise 3 to 5 days a week', 1.55],
  ['very', 'Very active', 'Hard exercise 6 or 7 days a week', 1.725],
  ['extreme', 'Extremely active', 'Physical work and hard training', 1.9],
];
// by: kcal a day above or below maintenance, never more than `most` of it. protein: g for each kg. fat: its part of the energy.
// Protein within ISSN's 1.4 to 2.0 g/kg for who trains (1.6 is where muscle gain levels off), the deficit from the AHA/ACC/TOS
// guideline, and the surplus from Slater et al. 2019 (1500 to 2000 kJ)
export const AIMS = [
  ['lose', 'Lose weight', 'Up to 500 kcal a day below what you use', { by: -500, most: .2, protein: 1.6, fat: .3 }],
  ['recomp', 'Lose fat, build muscle', 'A small deficit with the most protein', { by: -250, most: .1, protein: 2, fat: .3 }],
  ['maintain', 'Stay at my weight', 'Eat what you use', { by: 0, most: 0, protein: 1.2, fat: .3 }],
  ['muscle', 'Build muscle', 'A little extra, with more protein', { by: 350, most: .15, protein: 1.6, fat: .25 }],
  ['gain', 'Gain weight', 'Up to 500 kcal a day above what you use', { by: 500, most: .2, protein: 1.4, fat: .3 }],
];
export const OWN_AIM = 'own targets'; // who follows the numbers without a plan
export const LIMITS = { age: [18, 100], height: [120, 230], weight: [30, 300], maintenance: [1000, 6000] };
const LEAST = { female: 1200, male: 1500, unsaid: 1500 }; // no plan to lose weight goes under these
const pick = (list, key) => list.find(([k]) => k === norm(key)) ?? null;
const to = (n, step) => Math.round(n / step) * step;

export function ageOn(about, today) { // the age given, and the years since then
  if (!about?.age) return null;
  const [y, m, d] = String(about.asked ?? today).split('-').map(Number), [y2, m2, d2] = today.split('-').map(Number);
  return about.age + Math.max(0, y2 - y - (m2 < m || (m2 === m && d2 < d) ? 1 : 0) || 0);
}
export const bmi = ({ weight, height }) => weight / (height / 100) ** 2;

export function resting({ age, gender, height, weight }) { // kcal a day at rest: Mifflin-St Jeor. Without a gender, the middle of the two
  const base = 10 * weight + 6.25 * height - 5 * age, by = { female: -161, male: 5 }[gender] ?? -78;
  return base + by;
}

const within = (k, n) => n >= LIMITS[k][0] && n <= LIMITS[k][1];
// me: { age, gender, height, weight, activity, aim, maintenance: what they know themselves, or null }. Null while an answer is missing
// { maintenance, known, kcal, protein, carbs, fat, change: kcal a day from maintenance, week: kg a week at first, note: 'light' | 'least' | '' }
export function planFor(me) {
  const activity = pick(ACTIVITIES, me.activity), aim = pick(AIMS, me.aim), gender = pick(GENDERS, me.gender)?.[0];
  if (!activity || !aim || !gender || !['age', 'height', 'weight'].every((k) => within(k, me[k])) || (me.maintenance && !within('maintenance', me.maintenance))) return null;
  const known = !!me.maintenance, maintenance = to(known ? me.maintenance : resting({ ...me, gender }) * activity[3], 10);
  const light = aim[3].by < 0 && bmi(me) < 18.5, { by, most, fat: share } = aim[3]; // someone who is underweight gets no deficit
  let kcal = light ? maintenance : maintenance + Math.sign(by) * Math.min(Math.abs(by), maintenance * most), note = light ? 'light' : '';
  const least = Math.min(LEAST[gender], maintenance);
  if (by < 0 && kcal < least) { kcal = least; note = 'least'; }
  kcal = to(kcal, 10);
  const heavy = Math.min(me.weight, 30 * (me.height / 100) ** 2); // protein goes by a weight of at most BMI 30, as fat needs none
  const per = Math.max(aim[3].protein, activity[3] >= 1.55 ? 1.4 : 0), protein = to(Math.min(heavy * per, (kcal * .35) / 4), 5), fat = to((kcal * share) / 9, 5);
  const change = kcal - maintenance;
  return { maintenance, known, kcal, protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)), change, week: Math.round((change * 7) / 770) / 10, note };
}

// ---------- vitamins and minerals ----------

// Reference intakes of the US and Canadian National Academies for adults, only where age or gender matter: [men, women], from an age on.
// Units as in micros.js. Potassium and sodium keep WHO's figures, which are the same for all adults
const NEEDS = {
  b1: [[18, 1.2, 1.1]], b2: [[18, 1.3, 1.1]], b3: [[18, 16, 14]], b5: [[18, 5, 5]], b6: [[18, 1.3, 1.3], [51, 1.7, 1.5]], b12: [[18, 2.4, 2.4]], choline: [[18, 550, 425]], folate: [[18, 400, 400]],
  a: [[18, 900, 700]], c: [[18, 90, 75]], d: [[18, 15, 15], [71, 20, 20]], e: [[18, 15, 15]], k: [[18, 120, 90]],
  calcium: [[18, 1000, 1000], [51, 1000, 1200], [71, 1200, 1200]], copper: [[18, .9, .9]], iron: [[18, 8, 18], [51, 8, 8]], magnesium: [[18, 400, 310], [31, 420, 320]], manganese: [[18, 2.3, 1.8]],
  phosphorus: [[18, 700, 700]], selenium: [[18, 55, 55]], zinc: [[18, 11, 8]],
};
const TEEN = { calcium: 1300, phosphorus: 1250, magnesium: [410, 360], iron: [11, 15], zinc: [11, 9] }; // still 18
const PER_KCAL = { b1: .4 / 1000, b3: 6.6 / 1000 }; // these two are used up with the energy (EFSA), so a goal with more kcal needs more of them

// { key of micros.js: goal } for an age, a gender and the kcal of the day, or null when age or gender are not known
export function needsFor({ age, gender, kcal = null }) {
  const g = pick(GENDERS, gender)?.[0];
  if (!(age >= LIMITS.age[0]) || !g) return null;
  const of = (two) => (Array.isArray(two) ? (g === 'male' ? two[0] : g === 'female' ? two[1] : Math.max(...two)) : two); // unsaid: the higher one, which is enough for both
  return Object.fromEntries(Object.entries(NEEDS).map(([k, rows]) => {
    const need = age < 19 && TEEN[k] ? of(TEEN[k]) : of(rows.filter(([from]) => age >= from).at(-1).slice(1)), byKcal = kcal && PER_KCAL[k] ? Math.round(kcal * PER_KCAL[k] * 10) / 10 : 0;
    return [k, Math.max(need, byKcal)];
  }));
}
