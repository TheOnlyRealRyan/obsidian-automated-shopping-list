// The ingredients behind the garden and the album: which one a recipe or a typed meal means, which of them count as plants, and what
// that adds up to in a week. Pure sums: no page, no network. The drawings are in plantart.js, the pages in garden.js.
//
// Plants count as The Gut Health Doctor counts them (theguthealthdoctor.com/30-plant-points): fruit, vegetables, pulses, whole grains, nuts and
// seeds are 1 each week, however often they are eaten. Herbs, spices, garlic, tea, coffee and cocoa are a quarter. Refined grains, juice,
// sugar and oil are none. Another colour of the same plant does not count again here.
import { norm } from './vault.js';
import { itemsIn } from './have.js';
import { aisle } from './aisles.js';

// name | how it grows | its drawing | colour | second colour | words (its own name when left out)
const FULL = `Tomato|vine|round|#e0483a|#4a9a4f|tomato(?:es)?|(?:tomato )?passata|tomato pur[eé]e
Onion|root|bulb|#d9a05b|#6fae5a|onions?|shallots?
Spring onion|tuft|stalks|#f3f6ea|#5fae57|spring onions?|scallions?
Leek|tuft|stalks|#eef3dc|#4f9a55|leeks?
Carrot|root|taper|#f08a34|#4ea25a|carrots?
Celery|tuft|stalks|#bfe08f|#6fb552|celery
Potato|root|lump|#cfa268|#5fa556|potato(?:es)?|rostis?|hash browns?|fries|chips(?= and)|wedges
Sweet potato|root|taper|#d0673f|#7a5ab0|sweet potato(?:es)?
Pepper|vine|bell|#dc3f34|#4a9a4f|(?:red |green |yellow |bell |sweet |mini )peppers?|peppers|capsicums?
Chilli|vine|chilli|#d8322b|#4a9a4f|(?:fresh |red |green |bird'?s eye )*chill?i(?:es|s)?|jalape[nñ]os?
Mushroom|ground|mushroom|#c9a27c|#f3e7d6|mushrooms?|shiitakes?|portobellos?|porcini
Spinach|head|leaf|#3f8f4b|#8cc27a|spinach
Broccoli|head|broccoli|#4ea25a|#8cc27a|broccoli|tenderstem|broccolini
Cauliflower|head|broccoli|#f4efdc|#8cc27a|cauliflower
Cabbage|head|cabbage|#8fc36b|#cfe8a8|cabbages?|coleslaw|slaw|sauerkraut|kimchi
Brussels sprouts|vine|cabbage|#7db75a|#cfe8a8|brussels? sprouts?
Lettuce|head|cabbage|#86c95a|#d5efaa|(?:cos |iceberg )?lettuce(?: lea(?:f|ves))?|cos|salad leaves|green salad|side salad
Rocket|head|leaf|#4e9a45|#9dd07f|rocket|arugula
Watercress|head|leaf|#3f8f55|#9dd07f|watercress
Kale|head|leaf|#3a7a52|#84b98a|kale
Pak choi|head|leaf|#4fa45a|#eaf5dc|(?:pak|bok) choi|bok choy
Cucumber|vine|capsule|#5ba34e|#a9d98c|cucumbers?|gherkins?|pickles?|dill pickles?|tzatziki
Baby marrow|vine|capsule|#4b8f47|#9ccc7c|baby marrows?|marrows?|courgettes?|zucchinis?
Brinjal|vine|drop|#5b3a7d|#5aa055|brinjals?|aubergines?|eggplants?
Butternut|ground|squash|#eeb765|#6fa552|butternuts?
Pumpkin|ground|squash|#ec8a2f|#5a9a4a|pumpkins?|squash
Corn|stalk|cob|#f5c33b|#6fb552|corn(?! ?(?:flour|starch|chips?|syrup))|mealies|mealy|sweet ?corn|popcorn|corn tortillas?
Peas|climb|pod|#6dbb4f|#a8dc7d|peas?
Sugar snap peas|climb|pod|#58ad50|#a8dc7d|sugar snap peas?|sugar snaps?
Mangetout|climb|pod|#7cc55e|#b9e594|mangetout|snow peas?
Green beans|climb|pod|#4a9a4f|#8cc27a|green beans?|french beans?
Bean sprouts|tuft|stalks|#f7f3dc|#d8c98a|bean ?sprouts?
Asparagus|tuft|stalks|#7db75a|#8a6aa8|asparagus
Beetroot|root|round|#8e2450|#5aa055|beetroots?|beets?
Radish|root|round|#e0476f|#5aa055|radish(?:es)?
Parsnip|root|taper|#efe0b8|#5aa055|parsnips?
Turnip|root|round|#d9b4d6|#5aa055|turnips?
Fennel|head|bulb|#e6f0d0|#7dbd6a|fennel(?! seeds?)
Artichoke|vine|cabbage|#7f9f5a|#b7cf90|artichokes?
Olives|tree|olive|#6b6a35|#8fae58|olives?|tapenade
Capers|vine|seeds|#6f8f45|#9dbd6a|capers?
Avocado|tree|avocado|#3f6f3a|#dbe58a|avocados?|avos?|guacamole
Lemon|tree|citrus|#f6d23c|#5aa055|lemons?(?: zest)?
Lime|tree|citrus|#8fc93a|#4a9a4f|limes?(?: zest)?
Orange|tree|round|#f39a2b|#4a9a4f|oranges?|naartjies?|clementines?|mandarins?
Grapefruit|tree|round|#f0806a|#4a9a4f|grapefruits?
Apple|tree|round|#d8433b|#4a9a4f|apples?
Pear|tree|drop|#c6cf52|#4a9a4f|pears?
Banana|tree|banana|#f5d24a|#8a6b3a|bananas?
Mango|tree|drop|#f0a13a|#5aa055|mangos?|mangoes
Peach|tree|round|#f4a27a|#5aa055|peach(?:es)?|nectarines?
Apricot|tree|round|#f0a04b|#5aa055|(?:dried )?apricots?
Plum|tree|round|#7a3f7f|#5aa055|plums?|prunes?
Cherry|tree|round|#b8213a|#5aa055|cherr(?:y|ies)
Grapes|climb|berries|#7a4a9a|#6fae5a|grapes?|raisins?|sultanas?|currants?
Strawberry|vine|strawberry|#e23d4a|#4ea25a|strawberr(?:y|ies)
Blueberry|vine|berries|#4a5fae|#7a8fd0|blueberr(?:y|ies)
Raspberry|vine|berries|#d63a62|#f08aa4|raspberr(?:y|ies)
Blackberry|vine|berries|#3f2a55|#7a5a9a|blackberr(?:y|ies)
Cranberry|vine|berries|#b8213a|#e06a7a|cranberr(?:y|ies)
Mixed berries|vine|berries|#8e3a7a|#d06aa0|(?:mixed )?berries
Pineapple|ground|pineapple|#eab23a|#4ea25a|pineapples?
Pomegranate|tree|round|#c2304a|#5aa055|pomegranates?(?: seeds| arils)?
Dates|tree|drop|#7a4526|#8fae58|(?:pitted |medjool )?dates?
Fig|tree|drop|#6b3f6f|#8fae58|figs?
Melon|ground|squash|#a9cf7a|#5aa055|(?:water)?melons?|spanspek
Kiwi|climb|citrus|#8a7a45|#5aa055|kiwis?|kiwi ?fruit
Papaya|tree|drop|#f0913a|#5aa055|papayas?|pawpaws?
Guava|tree|round|#d9d86a|#f08a8a|guavas?
Coconut|tree|nut|#7a5a3f|#f7f3e8|coconuts?|desiccated coconut
Chickpeas|climb|seeds|#e3bd7a|#f0d7a3|chick ?peas?|hummus|houmous|falafels?
Lentils|climb|seeds|#b9713f|#d99a5a|(?:red |brown |green |black )?lentils?|dh?al
Black beans|climb|beans|#3a3440|#6a6275|black beans?
Kidney beans|climb|beans|#9a2f35|#c9626a|kidney beans?|red beans?
White beans|climb|beans|#f1ead6|#d8caa3|(?:cannellini|butter|haricot|white|borlotti|pinto) beans?
Baked beans|climb|beans|#d9753a|#eba06a|baked beans?
Broad beans|climb|beans|#9ac46a|#c6e39a|(?:broad|fava) beans?
Soya|climb|pod|#8fbf5f|#c6e39a|edamame(?: beans?)?|shelled edamame beans?|tofu|tempeh|soya? beans?
Oats|stalk|ear|#d9b36a|#b98f45|oats?|oatmeal|porridge|muesli|granola
Brown rice|stalk|ear|#b98a55|#8a6b3a|(?:brown|wild) rice
Whole wheat|stalk|ear|#c8954a|#9a6f2f|(?:whole ?wheat|wholemeal|whole ?grain|brown|rye|seeded) (?:bread|toast|rolls?|pasta|spaghetti|wraps?|pitas?|flour|buns?|crackers)|weet-?bix|bulgur(?: wheat)?
Quinoa|stalk|ear|#d8b48a|#b0683f|quinoa
Barley|stalk|ear|#cfa866|#9a7a3f|barley
Almonds|tree|nut|#c98a52|#e8c79a|almonds?|(?:flaked|slivered|ground) almonds?|almond butter
Walnuts|tree|nut|#a9764a|#d9b48a|walnuts?
Cashews|tree|nut|#e6cfa3|#c9a870|cashews?
Pecans|tree|nut|#9a5f36|#c98f60|pecans?
Pistachios|tree|nut|#b9c77a|#e6d6b0|pistachios?
Hazelnuts|tree|nut|#a86b3a|#d9a873|hazelnuts?
Macadamias|tree|nut|#e8d8b0|#a9764a|macadamias?
Peanuts|root|nut|#d0a164|#5aa055|(?:roasted )?peanuts?|(?:smooth |crunchy )?peanut butter
Mixed nuts|tree|nut|#b9804a|#e0bd8a|(?:mixed )?nuts
Pine nuts|tree|seeds|#f0dfb5|#c9a870|pine ?nuts?
Sesame|stalk|seeds|#f1e3bd|#cfb57a|(?:toasted |black |white )?sesame(?: seeds?)?|tahini
Sunflower seeds|stalk|seeds|#7a7468|#d8d2c2|sunflower seeds?
Pumpkin seeds|ground|seeds|#7f9a5a|#b5c98a|pumpkin seeds?|pepitas
Chia|stalk|seeds|#5a5560|#a09aa8|chia(?: seeds?)?
Flaxseed|stalk|seeds|#9a6236|#c99060|flax ?seeds?|linseeds?
Mixed seeds|stalk|seeds|#b99a5f|#6a6275|(?:mixed )?seeds`;
const QUARTER = `Garlic|bulb|#f6f0e4|#c9b6cf|garlic(?: cloves?| powder)?
Ginger|lump|#dcb67a|#b98a4a|ginger
Basil|herb|#3f9a4a|#7cc56a|basil
Parsley|herb|#4a9f45|#8fd07a|parsley
Coriander|herb|#5aa84a|#9bd67f|coriander|cilantro
Mint|herb|#3fa57a|#8fd8b5|mint
Dill|herb|#6aa85a|#a8d68f|dill
Thyme|herb|#6f9a6a|#a6c79f|thyme
Rosemary|herb|#4f7f6a|#8fb5a5|rosemary
Oregano|herb|#6a9a4f|#a3c98a|oregano|marjoram
Sage|herb|#8fa58a|#bccbb5|sage
Chives|herb|#4f9f4a|#8fd07a|chives?
Tarragon|herb|#5f9a4f|#a3cf8a|tarragon
Mixed herbs|herb|#6a8f4f|#a3bf85|(?:mixed|italian) herbs?|italian seasoning|herbes de provence|greek seasoning|za'?atar
Bay leaf|herb|#5a8a4a|#93b87f|bay lea(?:f|ves)
Curry leaves|herb|#3f8a4a|#7cb86a|curry lea(?:f|ves)
Makrut lime leaf|herb|#2f8a4f|#6fc07f|(?:makrut|kaffir) lime lea(?:f|ves)|lime lea(?:f|ves)
Lemongrass|stalks|#dfe8b5|#a9c46a|lemon ?grass
Black pepper|spice|#4a4348|#7a7078|(?:black |white |ground )*pepper|peppercorns?
Paprika|spice|#c8452a|#e57a4f|(?:smoked |sweet |hot )?paprika
Chilli flakes|spice|#d13a22|#f07a45|chill?i flakes|chill?i powder|cayenne(?: pepper)?|dried (?:red )?chill?i(?:es)?
Cumin|spice|#a9743a|#cfa066|cumin(?: seeds?)?
Coriander seed|spice|#c29a5a|#e0c28f|ground coriander|coriander (?:seeds?|powder)
Turmeric|spice|#e8a21f|#f6cc62|turmeric
Cinnamon|spice|#a5602f|#cf9060|cinnamon(?: sticks?)?
Nutmeg|spice|#8a5a3a|#b98a62|nutmeg|mace
Allspice|spice|#6f4530|#a0745a|(?:all|mixed )spice
Cloves|spice|#5a3526|#8f654f|(?:ground |whole )cloves?|cloves
Cardamom|spice|#9ab56a|#c9dba0|cardamom(?: pods?)?
Star anise|spice|#7a3f22|#b0744f|star anise
Fennel seed|spice|#a3ad62|#ccd498|fennel seeds?|ground fennel
Mustard seed|spice|#c9981f|#ecc95c|(?:black |yellow )?mustard seeds?
Saffron|spice|#e0601f|#f59a4a|saffron
Curry powder|spice|#d9921f|#efbf5f|curry powder|garam masala|masala|curry spices?
Vanilla|spice|#4a3426|#e8d6a8|vanilla (?:pods?|beans?)
Cocoa|spice|#5a3622|#8f6549|cocoa(?: powder)?|dark chocolate|cacao
Coffee|spice|#5a3a26|#8a6245|coffees?|cappuccinos?|espressos?|(?:cafe )?lattes?|flat whites?|americanos?|cortados?
Tea|herb|#5f8f45|#96bd78|(?:green |black |rooibos )?teas?|rooibos|chai`;
const NO_PLANT = /\b(?:juice|syrup|cordial|oil|spray|milk|cream|stock|stock cubes?|broth|vinegar|wine|cider|sauce|ketchup|jam|jelly|extract|essence|flavou?r|sugar|sweets?|crisps|crumbs?|soda|cola|liqueur|cake|yogh?urt)$|\bice cream\b|\bcoconut (?:amino|aminos|sugar|water)\b/;
const QUARTERED = /\bpowder$|\bpaste$(?<!tomato paste)/; // a little of a plant that is otherwise whole: onion powder

// What is not a plant, or no longer one, for the album: name | drawing | colour | second colour | words
const REST = `Chicken|drumstick|#d9924f|#f6eadb|chicken(?: (?:breasts?|thighs?|drumsticks?|wings?|fillets?|mince))*|whole chicken
Beef mince|mince|#b5493f|#d98074|(?:beef |lean )?mince
Steak|steak|#b8433c|#f3d9d0|(?:\\w+ )?steaks?
Beef|steak|#9f3a35|#f0d0c6|beef(?: brisket)?|(?:stewing|corned|roast) beef|brisket
Lamb|steak|#b0524a|#f5e0d6|lamb(?: (?:mince|shanks?|chops?|shoulder|leg))?
Pork|steak|#e29a8c|#f8e3da|pork(?: (?:mince|belly|chops?|fillets?|shoulder|neck))?
Bacon|bacon|#c4524a|#f6d5c6|(?:streaky |back )?bacon(?: lardons?)?|lardons?|pancetta|prosciutto
Sausage|sausage|#b5613f|#d98f68|(?:pork |smoked |beef )?sausages?|boerewors
Chorizo|sausage|#b23a26|#e07050|chorizo
Ham|steak|#ee9f98|#f9dcd6|ham|gammon
White fish|fish|#a9c4d6|#e6f0f5|(?:hake|cod|kingklip|white fish)(?: fillets?)?|fish(?: fillets?)?
Salmon|fish|#f0896a|#f9c2ae|(?:smoked )?salmon(?: fillets?)?|trout
Tuna|fish|#8f6f86|#c7afc0|tuna
Anchovies|fish|#7f98a8|#c3d2db|anchov(?:y|ies)(?: fillets?)?
Prawns|prawn|#f0806a|#f9b9a8|prawns?|shrimps?
Mussels|shell|#3f4a66|#f0a04b|mussels?
Seafood mix|shell|#e6a07a|#f4cdb6|seafood(?: mix)?|calamari|squid
Eggs|egg|#f5b731|#fffaf0|eggs?|egg (?:yolks?|whites?)
Milk|carton|#8fb8e0|#ffffff|milk|(?:full cream|skim|low fat) milk
Cream|carton|#e8c79a|#fffaf0|(?:fresh |double |whipping |heavy |cooking )?cream
Sour cream|tub|#9ac0de|#ffffff|sour cream|cr[eè]me fra[iî]che
Yoghurt|tub|#a9c98a|#ffffff|(?:greek |plain |natural )*yogh?urt
Butter|butter|#f4d35e|#fbe9a3|butter|ghee|margarine
Parmesan|cheese|#ecc873|#f8e4b0|parmesan|pecorino|grana padano|vegetarian hard cheese
Cheese|cheese|#f4b93b|#fbdc8c|cheese
Stock|cube|#c98f4a|#e8c08a|(?:(?:beef|chicken|vegetable|fish) )?(?:stock|broth)(?: cubes?)?
Flour|bag|#d8c7a5|#f7f1e3|(?:plain |cake |bread |self-raising )?flour
Cornflour|bag|#e6d089|#fbf5df|corn ?flour|corn ?starch|maizena
Sugar|bag|#e5a9b8|#fdf3f5|(?:brown |caster |castor |icing |white )?sugar
Salt|shaker|#a9b7c6|#ffffff|(?:sea |fine |coarse |kosher )?salt
Rice|bag|#a9c4a0|#fbfaf2|(?:white |basmati |jasmine |long grain |arborio )*rice
Pasta|pasta|#efc668|#d9a53f|pasta|spaghetti|fettuccine|tagliatelle|penne|linguine|fusilli|macaroni|(?:dried )?cannelloni(?: tubes?)?|lasagn[ae](?: sheets?)?
Noodles|bowl|#f0d48a|#c94f3f|(?:egg |udon |ramen |rice |dried |instant )*noodles?|rice vermicelli
Bread|bread|#cf9450|#f3dcb0|(?:white )?bread|baguettes?|ciabatta|toast
Rolls|bun|#d99a52|#f6dfb5|(?:burger |sub |hot dog )?(?:buns?|rolls?)
Flatbread|flat|#e6bf82|#c08f4f|(?:pita|naan|flat)(?: ?breads?)?|roti
Tortillas|flat|#efd9a5|#cfa866|(?:flour )?tortillas?|wraps?
Breadcrumbs|bag|#cf9f62|#f6e6c8|(?:panko |dried )?bread ?crumbs?
Vegetable oil|bottle|#f1cf4f|#8a7a35|(?:sunflower|vegetable|canola|cooking|avocado|coconut) oil|oil
Olive oil|bottle|#a3a83a|#5f6a2a|(?:extra virgin )?olive oil
Sesame oil|bottle|#a9672f|#6f3f1f|sesame oil
Soy sauce|bottle|#4a2f28|#c94f3f|(?:dark |light )?soy sauce|(?:gluten-free )?tamari
Coconut milk|can|#f3f0e6|#7a5a3f|coconut (?:milk|cream)
Curry paste|jar|#c9542f|#6fae5a|(?:thai )?(?:red |green |yellow )?curry paste
Red wine|bottle|#7a1f3a|#3a1420|red wine
White wine|bottle|#e3dc92|#7f8f4a|white wine
Pesto|jar|#5f9a3f|#dfe8b5|(?:basil )?pesto
Mustard|jar|#d9a52a|#f6e2a0|(?:dijon |wholegrain |yellow |english )?mustard
Vinegar|bottle|#e9dfb0|#9a8a4a|(?:white |rice |apple cider |red wine |white wine )?vinegar
Tomato pesto|jar|#c9452f|#f0c0a0|sun-?dried tomato pesto`;

const SECTION = { drumstick: 'Meat and fish', mince: 'Meat and fish', steak: 'Meat and fish', bacon: 'Meat and fish', sausage: 'Meat and fish', fish: 'Meat and fish', prawn: 'Meat and fish', shell: 'Meat and fish', egg: 'Dairy and eggs', carton: 'Dairy and eggs', tub: 'Dairy and eggs', butter: 'Dairy and eggs', cheese: 'Dairy and eggs', bread: 'Bakery', bun: 'Bakery', flat: 'Bakery', shaker: 'Spices' };
const PULSE = ['seeds', 'beans', 'ear', 'nut'];
const row = (l, grow, points) => { const c = l.split('|'); return { name: c[0], grow: points === 1 ? c[1] : grow, art: c[points === 1 ? 2 : 1], points, rest: c.slice(points === 1 ? 3 : 2) }; };
const card = ({ name, grow, art, points, rest: [color, second, ...words] }) => ({ key: norm(name), name, grow, art, points, color, second, re: new RegExp(`^(?:${words.join('|')})$`, 'i'), section: !points ? SECTION[art] ?? 'Pantry' : points < 1 ? 'Herbs and spices' : PULSE.includes(art) || name === 'Coconut' ? 'Beans, grains and nuts' : 'Fruit and vegetables' });
const PLANTS = [...QUARTER.split('\n').map((l) => card(row(l, 'pot', .25))), ...FULL.split('\n').map((l) => card(row(l, '', 1)))];
const OTHERS = REST.split('\n').map((l) => card(row(l, '', 0)));
export const SECTIONS = ['Fruit and vegetables', 'Beans, grains and nuts', 'Herbs and spices', 'Meat and fish', 'Dairy and eggs', 'Bakery', 'Pantry'];

// ---------- one ingredient ----------

const LEAD = /^(?:gluten-free|vegan|vegetarian|organic|fresh|freshly|tinned|canned|frozen|dried|cooked|raw|baby|cherry|grated|chopped|crushed|sliced|diced|mashed|roast(?:ed)?|toasted|baked|boiled|fried|grilled|steamed|pickled|sun-?dried|shelled|pitted|smooth|slivered|flaked|desiccated|ripe|large|small|medium|mild|hot|button|brown|white|red|green|yellow|iceberg|ground|streaky|mixed|whole|plain|sweetened|stalks?|sticks?|sprigs?|cloves?|heads?|bunch(?:es)?)\s+(?=\S)/i;
const TAIL = /\s+(?:lea(?:f|ves)|sticks?|florets?|fillets?|slices?|pieces?|chunks|wedges|cloves?|stalks?|sprigs?|bunch|heads?|paste|powder|salsa|salad|soup|spice mix|smoothie)$/i;
function forms(name) { // the name, then plainer and plainer: "tinned crushed tomatoes" is tomatoes
  const out = [], add = (s) => { if (s && !out.includes(s)) out.push(s); };
  let s = norm(name).replace(/\s*\(.*?\)/g, '').replace(/[.,;:]+$/, '').trim();
  add(s); let front = s; while (LEAD.test(front)) add(front = front.replace(LEAD, ''));
  for (const x of [...out]) { let t = x; while (TAIL.test(t)) { add(t = t.replace(TAIL, '')); let u = t; while (LEAD.test(u)) add(u = u.replace(LEAD, '')); } }
  return out;
}

const saved = new Map(); // name -> { card, points }
export function meant(name) { // the card of an ingredient, and what it counts for as a plant here. Null for water, or for nothing at all
  const k = norm(name);
  if (!saved.has(k)) { if (saved.size > 3000) saved.clear(); saved.set(k, find(k)); }
  return saved.get(k);
}
const CHEESES = [['#f0b64a', '#fbe0a0'], ['#f3dfae', '#fdf6e3'], ['#e9a23c', '#f8cf86'], ['#efe3c8', '#fffaf0']], TONES = [['#b8482f', '#f0c9a0'], ['#8a5a34', '#ecd2a8'], ['#d99a3a', '#f8e2ae'], ['#6f8f45', '#d6e4b4'], ['#a8683a', '#f0dcc0'], ['#7a3f36', '#e6b8a0']];
function find(name) {
  if (!/\p{L}/u.test(name) || /^(?:(?:hot |cold |boiling |warm )?water|ice(?: cubes?)?|cooking spray|toothpicks?|skewers?)$/.test(name)) return null;
  const tries = forms(name), hit = (list) => { for (const t of tries) { const c = list.find((x) => x.re.test(t)); if (c) return c; } return null; };
  const citrus = name.match(/^(lemon|lime|orange) (?:juice|zest)$/)?.[1]; // the fruit for the album, but juice is no plant
  if (citrus) return { card: PLANTS.find((p) => p.key === citrus), points: / zest$/.test(name) ? .25 : 0 };
  const exact = OTHERS.find((o) => o.re.test(tries[0]));
  if (exact) return { card: exact, points: 0 };
  const plant = NO_PLANT.test(name) ? null : hit(PLANTS);
  if (plant) return { card: plant, points: QUARTERED.test(name) ? Math.min(plant.points, .25) : plant.points };
  const other = NO_PLANT.test(name) ? OTHERS.find((o) => tries.some((t) => !/^(?:oil|cream|milk)$/.test(t) && o.re.test(t))) : hit(OTHERS);
  if (other) return { card: other, points: 0 };
  const label = tries.find((t, i) => i && t.length > 3 && !LEAD.test(t) && t.split(' ').length > 1) ?? tries[0], where = aisle(name), cap = label.charAt(0).toUpperCase() + label.slice(1);
  const section = { 'Meat and fish': 'Meat and fish', 'Dairy and eggs': 'Dairy and eggs', Bakery: 'Bakery', Spices: 'Herbs and spices', 'Fruit and vegetables': 'Fruit and vegetables' }[where] ?? 'Pantry';
  const art = where === 'Dairy and eggs' ? 'cheese' : where === 'Meat and fish' ? 'steak' : where === 'Bakery' ? 'bread' : where === 'Spices' ? 'spice' : /oil|sauce|vinegar|wine|rum|sake|mirin|syrup|extract|amino|brandy|vodka|gin/.test(label) ? 'bottle' : /milk|passata/.test(label) ? 'can' : /biscuit|chip|cracker|couscous|gnocchi|orzo|powder|soda/.test(label) ? 'bag' : 'jar';
  const tones = art === 'cheese' ? CHEESES : TONES, [color, second] = tones[[...label].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % tones.length];
  return { card: { key: norm(label), name: cap, art, points: 0, color, second, section }, points: 0 };
}

// ---------- recipes and meals ----------

const inRecipe = new WeakMap();
export function cardsOf(r) { // [{ card, points }] of a recipe, each once
  if (!inRecipe.has(r)) inRecipe.set(r, gather(r.ingredients.split('\n').filter((l) => l.trim() && !/^#/.test(l)).flatMap(itemsIn)));
  return inRecipe.get(r);
}
function gather(names) {
  const by = new Map();
  for (const n of names) { const m = meant(n); if (m && !(by.get(m.card.key)?.points >= m.points)) by.set(m.card.key, m); }
  return [...by.values()];
}
const inText = (text) => gather(String(text ?? '').split(/,|;|\+|&|\band\b|\bwith\b|\bon\b/i).map((s) => s.replace(/^[\s\d.,/¼½¾⅓⅔x]+/, '').replace(/^(?:g|kg|ml|l|tsp|tbsp|cups?|slices?|handfuls?|servings?|glass(?:es)?|mugs?|bowls?|cans?|tins?|pieces?|scoops?|small|large)\s+(?:of\s+)?/i, '').trim()).filter(Boolean)).filter((m) => m.points);

// ---------- the week ----------

const number = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
export const mondayOf = (day) => new Date((number(day) - ((number(day) + 3) % 7)) * 86400000).toISOString().slice(0, 10);
export const shift = (day, n) => new Date((number(day) + n) * 86400000).toISOString().slice(0, 10);
export const GOAL = 30;

// The gardens of all weeks: Map(monday -> { points, plants: [{ card, points, from: [{ date, name }] }] in the order they were first eaten })
// eaten: [{ date, name, r, e: { details } }], oldest first, as meal.eaten() gives it
export function gardens(eaten) {
  const weeks = new Map();
  for (const x of eaten) {
    const list = x.r ? cardsOf(x.r).filter((m) => m.points) : inText([x.name, x.e?.details && !/kcal|\bg\b.*\bat\b/.test(x.e.details) ? x.e.details : ''].filter(Boolean).join(', '));
    if (!list.length) continue;
    const week = mondayOf(x.date), by = weeks.get(week) ?? new Map();
    weeks.set(week, by);
    for (const { card: c, points } of list) {
      const p = by.get(c.key) ?? { card: c, points: 0, from: [] };
      by.set(c.key, p); p.points = Math.max(p.points, points);
      if (!p.from.some((f) => f.date === x.date && f.name === x.name)) p.from.push({ date: x.date, name: x.name });
    }
  }
  return new Map([...weeks].map(([week, by]) => { const plants = [...by.values()]; return [week, { plants, points: plants.reduce((n, p) => n + p.points, 0) }]; }));
}

// ---------- the album ----------

const EVERYDAY = /^(?:baby marrow|broccoli|cauliflower|cabbage|lettuce|spinach|corn|peas|green beans|potato|sweet potato|carrot|celery|cucumber|mushroom|pepper|orange|lemon|apple|banana|pear|grapes|strawberry|pineapple|baked beans|kidney beans|black beans|white beans|lentils|oats|peanuts|mint|parsley|basil|mixed herbs|curry powder|cinnamon|coffee|tea|cocoa|beef|beef mince|pork|lamb|ham|bacon|sausage|chicken|tuna|white fish|eggs|milk|cream|sour cream|yoghurt|butter|cheese|cheddar|gouda|mozzarella|feta|cream cheese|cottage cheese|herb cream cheese|bread|rolls|flatbread|tortillas|breadcrumbs|flour|cornflour|sugar|sugar syrup|honey|salt|rice|pasta|orzo|noodles|couscous|vegetable oil|olive oil|vinegar|mustard|ketchup|mayonnaise|stock|pesto|tomato pesto|jam|chocolate|corn chips?|marie biscuits?|bicarbonate of soda|baking powder|red wine|white wine)$/;

// Every ingredient of the book and of what was cooked: [{ card, uses: recipes in the book, n: times cooked, day: the first, dishes: [names], rare }].
// rare: one recipe in the whole book asks for it, and it is nothing that every kitchen has. rows: the cooking history, oldest first
export function album(rows, recipes) {
  const by = new Map(), known = new Map(recipes.map((r) => [norm(r.name), r]));
  for (const r of recipes) for (const { card: c } of cardsOf(r)) { const x = by.get(c.key) ?? { card: c, uses: 0, n: 0, day: '', dishes: [] }; by.set(c.key, x); x.uses++; x.dishes.push(r.name); }
  for (const row of rows) { const r = known.get(norm(row.name)); if (r) for (const { card: c } of cardsOf(r)) { const x = by.get(c.key); x.n++; x.day ||= row.day; } }
  return [...by.values()].map((x) => ({ ...x, rare: x.uses === 1 && !EVERYDAY.test(x.card.key) })).sort((a, b) => a.card.name.localeCompare(b.card.name));
}

// ---------- what the chef has earned ----------

// Hats come with dinners cooked, and what the chef works with comes with the best week in the garden
export const HATS = [['toque', 'Chef’s hat', 0], ['straw', 'Straw hat', 5], ['beret', 'Beret', 15], ['bandana', 'Bandana', 30], ['tall', 'Head chef’s hat', 60], ['crown', 'Crown', 100]];
export const TOOLS = [['pan', 'Frying pan', 0], ['spoon', 'Wooden spoon', 10], ['can', 'Watering can', 15], ['whisk', 'Whisk', 20], ['fork', 'Garden fork', 25], ['gold', 'Golden pan', 30]];
const reach = (list, n) => list.map(([id, name, at]) => ({ id, name, at, got: n >= at }));

// dinners: how many were cooked, best: the most points of a week, worn: { hat, tool } as chosen on this device
export function outfit({ dinners, best, worn = {} }) {
  const hats = reach(HATS, dinners), tools = reach(TOOLS, best), pick = (list, id) => (list.find((x) => x.id === id && x.got) ?? list.filter((x) => x.got).at(-1)).id;
  return { hats, tools, hat: pick(hats, worn.hat), tool: pick(tools, worn.tool), level: hats.concat(tools).filter((x) => x.got).length - 1, dinners, best };
}
