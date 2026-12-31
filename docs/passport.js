// The map of the cuisine passport: the countries of each cuisine in the book, coloured in once it has a stamp.
// A cuisine of a whole region gives way to one of a single country. The outlines are in world.js.
import { norm } from './vault.js';
import { COUNTRIES, SIZE } from './world.js';

// Cuisines by the number of their country in world.js. Several share one: Sicilian colours in Italy
const ONE = `4 afghan|8 albanian|12 algerian|840 american,cajun,creole,hawaiian,southern us,southwestern us,tex-mex,native american,new orleans|24 angolan|32 argentinian,argentine|51 armenian|36 australian|40 austrian|31 azerbaijani
44 bahamian|50 bangladeshi,bengali|724 basque,catalan,spanish|112 belarusian|56 belgian|84 belizean|204 beninese|64 bhutanese|68 bolivian|70 bosnian|72 botswanan|76 brazilian|826 british,english,scottish,welsh|96 bruneian|100 bulgarian|104 burmese
108 burundian|116 cambodian|120 cameroonian|124 canadian|156 cantonese,chinese,sichuan,szechuan,tibetan,hong kong|710 cape malay,south african|152 chilean|170 colombian|180 congolese|188 costa rican|191 croatian|192 cuban|196 cypriot|203 czech
208 danish|214 dominican|528 dutch|218 ecuadorian|818 egyptian|784 emirati|232 eritrean|233 estonian|231 ethiopian|242 fijian|608 filipino|246 finnish|250 french,provencal|268 georgian|276 german|288 ghanaian|300 greek|320 guatemalan|332 haitian
340 honduran|348 hungarian|352 icelandic|356 indian,north indian,south indian,punjabi,goan|360 indonesian|364 iranian,persian|368 iraqi|372 irish|376 israeli|380 italian,sicilian,tuscan|384 ivorian|388 jamaican|392 japanese|400 jordanian|398 kazakh
404 kenyan|410 korean|418 laotian|428 latvian|422 lebanese|434 libyan|440 lithuanian|807 macedonian|450 malagasy|454 malawian|458 malaysian|466 malian|484 mexican|498 moldovan|496 mongolian|504 moroccan|508 mozambican|516 namibian|524 nepalese
554 new zealand|558 nicaraguan|566 nigerian|578 norwegian|586 pakistani|275 palestinian|591 panamanian|600 paraguayan|604 peruvian|616 polish|620 portuguese|630 puerto rican|642 romanian|643 russian|646 rwandan|222 salvadoran|682 saudi arabian
686 senegalese|688 serbian|703 slovak|705 slovenian|706 somali|144 sri lankan|729 sudanese|752 swedish|756 swiss|760 syrian|158 taiwanese|834 tanzanian|764 thai|780 trinidadian|788 tunisian|792 turkish|800 ugandan|804 ukrainian|858 uruguayan
860 uzbek|862 venezuelan|704 vietnamese|887 yemeni|894 zambian|716 zimbabwean`;
const EAST_AFRICA = [231, 232, 262, 404, 706, 'Somaliland', 800, 834, 646, 108], NORTH_AFRICA = [12, 434, 504, 732, 788, 818], WEST_AFRICA = [204, 270, 288, 324, 384, 430, 466, 478, 562, 566, 624, 686, 694, 768, 854];
const CENTRAL_AMERICA = [84, 188, 222, 320, 340, 558, 591], CARIBBEAN = [44, 192, 214, 332, 388, 630, 780], SOUTH_AMERICA = [32, 68, 76, 152, 170, 218, 328, 600, 604, 740, 858, 862], ANDES = [68, 152, 170, 218, 604];
const LEVANT = [275, 376, 400, 422, 760], MIDDLE_EAST = [...LEVANT, 364, 368, 414, 512, 634, 682, 784, 792, 818, 887], NORDIC = [208, 246, 352, 578, 752], EAST_EUROPE = [100, 112, 203, 348, 498, 616, 642, 643, 703, 804];
const EAST_ASIA = [156, 158, 392, 408, 410, 496], SOUTH_ASIA = [50, 64, 144, 356, 524, 586], SOUTHEAST_ASIA = [96, 104, 116, 360, 418, 458, 608, 626, 704, 764], CENTRAL_ASIA = [398, 417, 762, 795, 860];
const REGIONS = {
  african: [...EAST_AFRICA, ...NORTH_AFRICA, ...WEST_AFRICA, 24, 72, 120, 140, 148, 178, 180, 226, 266, 426, 450, 454, 508, 516, 710, 716, 728, 729, 748, 894], 'east african': EAST_AFRICA, 'north african': NORTH_AFRICA, 'west african': WEST_AFRICA,
  asian: [...EAST_ASIA, ...SOUTH_ASIA, ...SOUTHEAST_ASIA, ...CENTRAL_ASIA], 'east asian': EAST_ASIA, 'south asian': SOUTH_ASIA, 'southeast asian': SOUTHEAST_ASIA, 'central asian': CENTRAL_ASIA,
  'middle eastern': MIDDLE_EAST, levantine: LEVANT, kurdish: [364, 368, 760, 792], mediterranean: [...NORTH_AFRICA.filter((c) => c !== 732), ...LEVANT.filter((c) => c !== 400), 8, 191, 196, 250, 300, 380, 499, 705, 724, 792],
  european: [...NORDIC, ...EAST_EUROPE.filter((c) => c !== 643), 8, 40, 56, 70, 191, 233, 250, 276, 300, 372, 380, 428, 440, 442, 499, 528, 620, 688, 705, 724, 756, 807, 826, 'Kosovo'], 'eastern european': EAST_EUROPE, nordic: NORDIC, scandinavian: [208, 578, 752],
  'latin american': [484, ...CENTRAL_AMERICA, ...SOUTH_AMERICA, 192, 214, 630], 'south american': SOUTH_AMERICA, 'central american': CENTRAL_AMERICA, 'north american': [124, 484, 840], caribbean: CARIBBEAN, andean: ANDES, polynesian: [554],
};
const DOTS = { barbadian: ['Barbados', 337, 190], singaporean: ['Singapore', 788, 234], maltese: ['Malta', 536, 110], mauritian: ['Mauritius', 655, 315], 'cape verdean': ['Cape Verde', 436, 183], samoan: ['Samoa', 29, 291] }; // too small for an outline
const known = new Map(ONE.split(/[|\n]/).flatMap((x) => { const [, code, names] = x.match(/^(\S+) (.*)$/); return names.split(',').map((n) => [n, Number(code)]); }));

// { codes, dot, region } for a cuisine as it is typed ("Indian-inspired", "Italian, American"), or null when it has no place on a map ("Western", "Fusion")
export function placeOf(cuisine) {
  for (const part of [cuisine, ...String(cuisine).split(/[,/&]| and /)]) {
    const name = norm(part).replace(/[- ](?:inspired|style|ish)$/, '').replace(/ (?:cuisine|food)$/, '').trim();
    if (known.has(name)) return { codes: [known.get(name)], region: false };
    if (REGIONS[name]) return { codes: REGIONS[name], region: true };
    if (DOTS[name]) return { codes: [], dot: DOTS[name], region: false };
  }
  return null;
}

// Which cuisine each country is coloured for. One with a stamp comes before one without, and a country's own before that of a region
export function claims(stamps) {
  const by = new Map(), dots = [], none = [], rank = ({ x, region }) => (x.n ? 2 : 0) + (region ? 0 : 1);
  stamps.forEach((x, i) => {
    const place = placeOf(x.label), mine = { x, i, region: place?.region };
    if (!place) return none.push(x);
    if (place.dot) dots.push({ ...mine, dot: place.dot });
    for (const c of place.codes) if (COUNTRIES[c] && (!by.has(c) || rank(mine) > rank(by.get(c)))) by.set(c, mine);
  });
  return { by, dots, none };
}

// stamps: from passport() in cooks.js. ink(i): the colour of a stamp
export function mapHtml(stamps, { esc, href, ink }) {
  const { by, dots, none } = claims(stamps), lit = new Set([...by].filter(([, m]) => m.x.n).map(([c]) => c));
  const left = dots.some((m) => m.dot[1] < 60) ? 0 : 60; // the empty sea on the left, so that a phone has a larger map
  const tip = (name, x) => esc(`${name}\n${x.label}, ${x.n ? `cooked ${x.n} ${x.n === 1 ? 'time' : 'times'}` : 'not cooked yet'}`);
  const own = (m, name, shape) => `<a href="${esc(href(m.x))}" tabindex="-1" class="${m.x.n ? 'got' : 'open'}${m.region ? ' wide' : ''}" style="--ink:${ink(m.i)}" data-tip="${tip(name, m.x)}">${shape}</a>`;
  return `<div class="world"><svg viewBox="${left} 0 ${SIZE[0] - left} ${SIZE[1]}" role="img" aria-label="World map with ${lit.size} ${lit.size === 1 ? 'country' : 'countries'} coloured in">
    <path class="land" d="${Object.entries(COUNTRIES).filter(([c]) => !by.has(Number(c) || c)).map(([, [, d]]) => d).join('')}"/>
    ${[...by].sort((a, b) => !!a[1].x.n - !!b[1].x.n).map(([c, m]) => own(m, COUNTRIES[c][0], `<path d="${COUNTRIES[c][1]}"/>`)).join('')}${dots.map((m) => own(m, m.dot[0], `<circle cx="${m.dot[1]}" cy="${m.dot[2]}" r="6"/>`)).join('')}</svg>
    <p class="map-key"><span class="got">Cooked</span><span class="open">In the book, still to cook</span>${none.length ? `<span class="off-map">Not on the map: ${esc(none.map((x) => x.label).join(', '))}</span>` : ''}</p></div>`;
}
