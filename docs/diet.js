// Diets, allergies and dislikes: what a line of ingredients has in it, and whether that suits the people who eat it.
// Pure text in, answers out: no page, no notes. It goes by names, so it can say that something is in a dish, never that a dish is safe.
//
// RULES are tried from the top, and each takes the words it matched out of the line. So "coconut milk" is settled before "milk" is
// looked for, and "peanut butter" before "butter". New foods go above the plainer word they contain.
import { norm } from './vault.js';
import { covers, itemsIn } from './have.js';

// Gluten first: it is asked first, named first, and also looked for in the directions
export const ALLERGENS = [
  ['gluten', 'Gluten', 'wheat, barley, rye'], ['milk', 'Milk', 'dairy, lactose'], ['egg', 'Egg'], ['peanut', 'Peanuts'], ['nuts', 'Tree nuts', 'almonds, cashews, walnuts'], ['soy', 'Soya'], ['fish', 'Fish'],
  ['shellfish', 'Shellfish', 'prawns, mussels'], ['sesame', 'Sesame'], ['mustard', 'Mustard'], ['celery', 'Celery'], ['sulphites', 'Sulphites', 'wine, dried fruit'], ['lupin', 'Lupin'],
];
export const DIETS = [ // what each leaves out
  ['vegetarian', 'Vegetarian', 'red pork poultry fish shellfish gelatine rennet'], ['vegan', 'Vegan', 'red pork poultry fish shellfish gelatine rennet milk egg honey'], ['pescatarian', 'Pescatarian', 'red pork poultry gelatine'],
  ['no-red-meat', 'No red meat', 'red pork'], ['no-pork', 'No pork', 'pork'], ['halal', 'Halal', 'pork alcohol gelatine'], ['no-alcohol', 'No alcohol', 'alcohol'],
];
const SAID = { gluten: 'gluten', milk: 'milk', egg: 'egg', peanut: 'peanuts', nuts: 'tree nuts', soy: 'soya', fish: 'fish', shellfish: 'shellfish', sesame: 'sesame', mustard: 'mustard', celery: 'celery', sulphites: 'sulphites', lupin: 'lupin', red: 'red meat', pork: 'pork', poultry: 'poultry', gelatine: 'gelatine', rennet: 'animal rennet', honey: 'honey', alcohol: 'alcohol' };
const banned = new Map(DIETS.map(([k, , t]) => [k, t.split(' ')])), labelOf = new Map([...ALLERGENS, ...DIETS].map(([k, l]) => [k, l]));
const ALIAS = { wheat: 'gluten', coeliac: 'gluten', celiac: 'gluten', dairy: 'milk', lactose: 'milk', soya: 'soy', seafood: 'fish shellfish', prawns: 'shellfish', nut: 'nuts', 'tree nut': 'nuts', eggs: 'egg', peanuts: 'peanut', sulfites: 'sulphites', 'red meat': 'red', pork: 'pork', alcohol: 'alcohol', meat: 'red pork poultry' };
for (const [k, l] of ALLERGENS) { ALIAS[k] = k; ALIAS[norm(l)] = k; }

// [words, what is in it ("?": perhaps, it depends on the brand), what to use instead, why when the name does not say it]
const FLOUR = ['gluten-free flour blend', 'rice flour', 'cornflour, half as much, to thicken'], PASTA = ['gluten-free pasta', 'rice noodles', 'baby marrow ribbons'], BREAD = ['gluten-free bread', 'corn tortillas', 'lettuce cups'];
const CREAM = ['coconut cream', 'dairy-free cooking cream', 'cashew cream'], CHEESE = ['dairy-free cheese', 'nutritional yeast'], MEAT = ['tofu', 'mushrooms', 'cooked lentils', 'chickpeas'], RED = ['chicken', 'turkey mince', 'mushrooms', 'cooked lentils', 'tofu'];
const STOCK = 'Many stock cubes and powders contain wheat, celery or milk. Check the label.', SAUSAGE = 'Most sausages are filled with wheat rusk. Check the label.', WINE = 'Wine contains sulphites.';
const RULES = [
  // names that sound like something else
  ['cream of tartar|coconut (?:milk|cream|yoghurt|yogurt|flour|oil|water|sugar)|(?:desiccated )?coconut|cocoa butter|butter ?(?:nut|beans?|lettuce)(?: squash)?|water chestnuts?|nutmeg|nutritional yeast|egg ?(?:plant|fruit)|oyster mushrooms?|(?:root|ginger) beer|ginger ale|cream soda|monkey ?nut squash|milk ?thistle|beef ?steak tomato(?:es)?', '', []],
  ['(?:corn|maize|rice|potato|tapioca|chickpea|gram|besan|buckwheat|sorghum|teff|cassava|millet|quinoa|lentil|pea|chana|urad|cauliflower) ?(?:flours?|pasta|noodles?|spaghetti|vermicelli|crackers?|tortillas?|wraps?|cakes?|couscous|crumbs?|starch|papers?|chips)|corn ?starch|(?:glass|cellophane|konjac|shirataki|kelp|baby marrow|courgette|zucchini|sweet potato) noodles?|tortilla chips|flourless|buckwheat|sushi rice', '', []],
  ['almond (?:flour|meal|milk|butter|extract|essence)|cashew (?:cream|milk|butter)|hazelnut (?:milk|spread)', 'nuts', ['oat milk', 'rice flour']],
  ['oat (?:milk|cream|flour)', 'gluten?', ['gluten-free oat milk', 'rice milk'], 'Oats are often processed beside wheat. Choose one labelled gluten-free.'], ['rice milk', '', []],
  ['soy(?:a)? (?:milk|cream|yoghurt|yogurt|mince|chunks|flour)', 'soy', ['oat milk', 'coconut milk']],
  // sauces and flavourings that hide something
  ['tamari', 'soy gluten?', ['coconut aminos'], 'Some tamari is brewed with a little wheat. Check the label.'], ['coconut aminos', '', []],
  ['(?:dark |light |sweet )?soy(?:a)? sauce|shoyu|ponzu', 'gluten soy', ['gluten-free tamari', 'coconut aminos'], 'Soy sauce is brewed from soya beans and wheat.'],
  ['teriyaki(?: sauce)?', 'gluten soy', ['gluten-free tamari with a little honey', 'coconut aminos'], 'Teriyaki is made with soy sauce, which is brewed with wheat.'],
  ['hoisin(?: sauce)?', 'gluten soy sesame?', ['gluten-free hoisin sauce', 'coconut aminos with a little honey'], 'Hoisin is made from soya beans and usually wheat.'],
  ['black bean sauce', 'gluten soy', ['gluten-free tamari'], 'It is made with soya beans and usually wheat.'],
  ['oyster sauce', 'shellfish gluten soy?', ['gluten-free tamari with a pinch of sugar', 'coconut aminos'], 'Oyster sauce is made from oysters, and usually thickened with wheat.'],
  ['fish sauce|nam pla', 'fish', ['gluten-free tamari', 'coconut aminos', 'salt and lime juice']],
  ['worcester(?:shire)?(?: sauce)?', 'fish gluten?', ['balsamic vinegar', 'gluten-free tamari'], 'It contains anchovies, and some brands use malt vinegar from barley.'], ["henderson'?s relish", '', []],
  ['gochujang', 'soy gluten?', ['gluten-free gochujang', 'chilli paste'], 'Gochujang is fermented soya, often with wheat or barley.'],
  ['miso(?: paste)?', 'soy gluten?', ['gluten-free rice miso', 'salt'], 'Some miso is made with barley.'],
  ['dashi', 'fish gluten?', ['mushroom broth', 'kombu broth'], 'Dashi is made from dried fish, and instant dashi can contain wheat.'],
  ['malt(?:ed)? ?(?:vinegar|extract|barley)?|marmite|bovril|milo|horlicks|ovaltine', 'gluten', ['apple cider vinegar', 'cocoa powder'], 'Malt is made from barley.'],
  ['(?:chicken|turkey) (?:stock|broth|bouillon)(?: cubes?| powder)?', 'poultry gluten? celery? milk?', ['gluten-free vegetable stock', 'homemade vegetable broth without celery', 'salted water with herbs'], STOCK],
  ['(?:beef|lamb|veal|bone) (?:stock|broth|bouillon)(?: cubes?| powder)?', 'red gluten? celery? milk?', ['gluten-free vegetable stock', 'homemade vegetable broth without celery', 'salted water with herbs'], STOCK],
  ['fish (?:stock|broth)(?: cubes?)?', 'fish gluten? celery?', ['gluten-free vegetable stock', 'salted water with herbs'], STOCK],
  ['(?:vegetable |veggie |mushroom |kombu )?(?:stock|bouillon)(?: cubes?| powder)?|stock ?pots?', 'gluten? celery?', ['gluten-free stock cube', 'homemade broth without celery', 'salted water with herbs'], STOCK],
  ['gravy(?: powder| granules)?|bisto|cup[- ]a[- ]soup|soup powder|packet soup|white sauce|b[eé]chamel|cheese sauce', 'gluten milk?', ['gluten-free gravy powder', 'cornflour to thicken'], 'It is usually thickened with wheat flour.'],
  ['curry powder|spice mix|mixed spices?|seasoning mix|fajita spice|taco seasoning|spice bag', 'gluten? mustard? celery?', ['single ground spices'], 'Spice mixes can have wheat flour or mustard as a filler. Check the label.'],
  ['old bay(?: seasoning)?', 'celery mustard', ['paprika with a little salt'], 'Old Bay contains celery salt and mustard.'],
  ['(?:thai )?(?:red |green |yellow )?curry paste', 'shellfish? fish?', ['homemade curry paste without shrimp paste'], 'Most Thai curry pastes contain shrimp paste. Check the label.'], ['shrimp paste|belacan', 'shellfish', ['salt']],
  ['pesto', 'milk nuts? rennet?', ['dairy-free pesto', 'basil, garlic and olive oil'], 'Pesto is made with hard cheese, and often cashews or pine nuts.'],
  ['mayonnaise|mayo|aioli|tartare? sauce|caesar dressing', 'egg mustard?', ['egg-free vegan mayonnaise', 'mashed avocado'], 'Mayonnaise is made with egg yolk, and often mustard.'],
  ['hummus|houmous', 'sesame', ['mashed chickpeas with olive oil', 'mashed avocado'], 'Hummus is made with tahini, which is sesame.'], ['tahini|sesame (?:seeds?|oil)|sesame|za.?atar|halva', 'sesame', ['sunflower seeds', 'sunflower oil', 'olive oil']],
  ['ketchup|tomato sauce|sweet chilli sauce|sriracha|bbq sauce|barbecue sauce|salad dressing', 'gluten?', ['tomato paste with a little vinegar'], 'Some brands thicken it or use malt vinegar. Check the label.'],
  // gluten
  ['egg (?:noodles?|pasta)', 'gluten egg', ['rice noodles', 'glass noodles']],
  ['udon|ramen|soba|(?:instant |2.?minute )?noodles?|vermicelli', 'gluten', ['rice noodles', 'glass noodles'], 'These noodles are made with wheat.'],
  ['fresh (?:lasagn[ae]|pasta)(?: sheets?)?', 'gluten egg', ['gluten-free lasagne sheets', 'thinly sliced brinjal'], 'It is made with wheat and egg.'],
  ['lasagn[ae](?: sheets?)?', 'gluten egg?', ['gluten-free lasagne sheets', 'thinly sliced brinjal'], 'It is made with wheat, and some brands add egg.'],
  ['orzo|couscous|bulg[ua]r(?: wheat)?|pearl barley|barley|farro|freekeh|pearled spelt', 'gluten', ['rice', 'quinoa'], 'It is a wheat or barley product, although it looks like rice or a grain of its own.'],
  ['tagliatelle|fettuccin[ei]|pappardelle|ravioli|tortellini|cannelloni', 'gluten egg?', PASTA, 'It is made with wheat, and some brands add egg.'],
  ['pastas?|spaghetti|macaroni|mac(?= and cheese)|penne|fusilli|linguin[ei]|rigatoni|farfalle|cavatappi|conchiglie|ditalini', 'gluten', PASTA, 'Pasta is made from wheat.'],
  ['gnocchi', 'gluten egg?', ['gluten-free gnocchi', 'baby potatoes'], 'Gnocchi is potato bound with wheat flour, and sometimes egg.'],
  ['(?:panko )?bread ?crumbs?|panko|croutons?|stuffing', 'gluten milk?', ['gluten-free breadcrumbs', 'crushed corn chips', 'ground almonds'], 'They are made from wheat bread.'],
  ['marie biscuits?|tennis biscuits?|digestives?|biscuits?|cookies?|crackers?|provita|rusks?|pretzels?|wafers?', 'gluten milk? egg?', ['gluten-free biscuits'], 'They are made with wheat flour.'],
  ['naan|brioche|croissants?|muffins?|scones?|pancakes?|flapjacks?|waffles?|french toast|vetkoek|koe[ks]{1,2}isters?|malva(?: pudding)?|(?:cheese|cup|carrot |chocolate )?cakes?|brownies?|doughnuts?|donuts?|milk tart', 'gluten milk? egg?', ['a gluten-free one', 'fresh fruit'], 'It is made with wheat flour, and usually milk or egg.'],
  ['flour tortillas?|tortillas?|pita(?: ?breads?)?|flat ?breads?|roti|chapati|wraps?|sub rolls?|bread rolls?|hot ?dog(?: rolls?| buns?)?|buns?|rolls?(?! ?out)|bagels?|baguettes?|ciabatta|sourdough|toast|(?:garlic |white |brown |crusty |rye )?breads?', 'gluten', BREAD, 'It is made with wheat flour.'],
  ['pizza|sandwich(?:es)?|toasted cheese|cheeseburgers?', 'gluten milk?', ['a gluten-free one'], 'The base or bread is wheat.'], ['(?:ham)?burgers?|gatsby|bunny chow|burritos?|samosas?|spring rolls?|wontons?|dumplings?|gyoza|sausage rolls?', 'gluten', ['a gluten-free one', 'rice paper rolls'], 'The bread or pastry is wheat.'],
  ['(?:puff |phyllo |filo |shortcrust )?pastry|pies?(?! ?dish)|quiche|tarts?', 'gluten milk? egg?', ['gluten-free pastry', 'mashed potato topping'], 'Pastry is made with wheat flour.'],
  ['nuggets?|fish fingers?|schnitzel|(?:beer )?batter(?:ed)?|crumbed|onion rings?|fried (?:fish|chicken)|chicken strips?', 'gluten egg? milk?', ['a gluten-free crumb', 'grilled without a coating'], 'The coating is wheat.'],
  ['weet-?bix|wheat ?bix|corn ?flakes|rice krispies|bran flakes|all.?bran|muesli|granola(?: bars?)?|cereals?', 'gluten milk? nuts?', ['gluten-free oats', 'gluten-free cornflakes'], 'It is made with wheat, oats or barley malt.'],
  ['(?:rolled |steel.cut )?oats?|oat ?meal|porridge', 'gluten?', ['gluten-free oats', 'maize porridge'], 'Oats are often processed beside wheat. Choose one labelled gluten-free.'],
  ['(?:whole ?)?wheat|semolina|spelt|rye|durum|kamut|triticale|seitan|bran|(?:all.?purpose|plain|cake|self.?raising|white|brown|whole ?wheat|bread|spelt|rye)? ?flours?', 'gluten', FLOUR, 'It is made from wheat or a grain with gluten.'],
  ['lupin(?: flour| beans?)?', 'lupin', ['rice flour']], ['baking powder', 'gluten?', ['gluten-free baking powder'], 'Some brands use wheat starch. Check the label.'],
  ['(?:light )?beers?|lagers?|stout|castle(?: lite)?|black label|heineken|windhoek|corona', 'gluten alcohol', ['gluten-free alcohol-free beer', 'gluten-free stock'], 'Beer is brewed from barley.'],
  // meat and fish
  ['(?:vegetarian|vegan|veggie|plant.based|meat.free) (?:sausages?|mince|burgers?|patt(?:y|ies)|bacon|chicken|nuggets?)', 'gluten? soy?', ['mushrooms', 'cooked lentils'], 'Meat substitutes are often made from wheat or soya. Check the label.'],
  ['boerewors|beef sausages?|lamb sausages?', 'red gluten?', ['gluten-free chicken sausages', 'gluten-free vegetarian sausages', 'mushrooms'], SAUSAGE], ['chicken sausages?|chicken viennas?', 'poultry gluten?', ['gluten-free vegetarian sausages', 'mushrooms'], SAUSAGE],
  ['(?:pork |smoked )?(?:sausages?|bangers|frankfurters?|viennas?|chorizo|polony|russians?)', 'pork gluten? sulphites?', ['gluten-free chicken sausages', 'gluten-free vegetarian sausages', 'mushrooms'], SAUSAGE],
  ['bacon(?: lardons| bits)?|lardons|ham|gammon|pancetta|prosciutto|parma ham|salami|pepperoni|lard|pork(?: (?:mince|chops?|belly|loin|fillet|ribs?))?', 'pork', ['smoked chicken', 'smoked paprika mushrooms', 'smoked tofu']],
  ['(?:beef |lamb )?(?:mince|meatballs?)|beef(?: (?:brisket|chuck|strips?|fillet|shin|short ribs?))?|brisket|(?:ribeye|sirloin|rump|fillet|flank|minute)?(?: |^)?steaks?|lamb(?: (?:chops?|shanks?|leg|shoulder))?|mutton|veal|venison|ostrich|biltong|droewors|oxtail|meat', 'red', RED],
  ['(?:rotisserie |grilled |cooked |whole )?chicken(?: (?:breasts?|thighs?|fillets?|wings?|drumsticks?|livers?|mince))*|turkey(?: mince)?|duck', 'poultry', MEAT],
  ['anchov(?:y|ies)(?: fillets?)?', 'fish', ['capers', 'olives']], ['hake|salmon|tuna|cod|haddock|kingklip|snoek|sardines?|mackerel|trout|sole|tilapia|yellowtail|fish|sushi', 'fish', ['chicken', 'tofu', 'chickpeas']],
  ['(?:frozen )?seafood(?: mix)?', 'fish shellfish', ['chicken', 'tofu', 'mushrooms']], ['prawns?|shrimps?|crab(?: sticks?)?|crayfish|lobster|mussels?|clams?|oysters?|scallops?|calamari|squid|octopus|langoustines?|marinara mix', 'shellfish', ['hake', 'chicken', 'tofu', 'mushrooms']],
  ['gelatine?|jelly|marshmallows?|gummy (?:bears|sweets)', 'gelatine', ['agar agar'], 'Gelatine is made from animal bones and skin.'],
  // nuts, dairy and egg
  ['peanut butter|peanuts?|satay(?: sauce)?', 'peanut', ['sunflower seed butter', 'toasted sunflower seeds']],
  ['pine ?nuts?', 'nuts?', ['toasted sunflower seeds'], 'Pine nuts are seeds, but many people with a nut allergy avoid them.'],
  ['nutella|marzipan|pralines?|frangipane|ground almonds?|almonds?|cashews?|walnuts?|pecans?|hazelnuts?|pistachios?|macadamias?|brazil nuts?|mixed nuts?|nuts?|trail mix', 'nuts', ['toasted sunflower seeds', 'toasted pumpkin seeds']],
  ['white chocolate|milk chocolate|hot chocolate|chocolate bars?', 'milk soy? nuts?', ['dairy-free dark chocolate', 'cocoa powder']], ['(?:dark )?chocolate(?: chips)?', 'milk? soy? nuts?', ['cocoa powder'], 'Most chocolate contains soya lecithin, and traces of milk and nuts.'],
  ['parmesan(?: cheese)?|parmigiano|pecorino|grana padano|gruy[eè]re(?: cheese)?', 'milk rennet', ['dairy-free cheese', 'nutritional yeast', 'vegetarian hard cheese'], 'It is made with milk and animal rennet.'], ['vegetarian hard cheese', 'milk', CHEESE],
  ['(?:cottage|cream|herb cream|grated|blue|goat.?s?|hard)? ?cheeses?|cheddar|mozzarella|feta|halloumi|gouda|provolone|fontina|colby|monterey jack|brie|camembert|ricotta|mascarpone|paneer', 'milk rennet?', [...CHEESE, 'tofu'], 'Cheese is made from milk, some of it with animal rennet.'],
  ['ice cream|milkshakes?|custard|cr[eè]me br[uû]l[eé]e', 'milk egg?', ['dairy-free ice cream', 'fruit sorbet']], ['(?:cappuccinos?|flat whites?|lattes?|cortado|mocha)', 'milk', ['a black coffee', 'one with oat milk']],
  ['(?:greek |plain |double cream |fruit |drinking )?yogh?urt|(?:sour |fresh |double |whipping |single |cooking )?cream|cr[eè]me fra[iî]che|amasi|butter ?milk|maas', 'milk', ['coconut yoghurt', ...CREAM]],
  ['ghee|(?:un)?salted butter|butter|margarine', 'milk', ['dairy-free margarine', 'olive oil', 'coconut oil']], ['whey(?: protein)?|protein (?:powder|shake|bars?)|casein', 'milk soy?', ['pea protein powder']],
  ['(?:evaporated|condensed|sweetened condensed) milk|dulce de leche', 'milk', ['condensed coconut milk']], ['(?:full.?cream |low.?fat |skim |whole |chocolate |lactose.free )?milk(?: powder)?', 'milk', ['oat milk', 'rice milk', 'coconut milk']],
  ['meringues?|omelettes?|frittata|(?:free.?range |large |fried |scrambled |boiled )?eggs?(?: (?:yolks?|whites?|wash))?', 'egg', ['silken tofu, 60 g for each egg', '1 tbsp ground flaxseed in 3 tbsp water for each egg', 'mashed banana, when baking']],
  // the rest
  ['tofu|tempeh|edamame|soy(?:a)?(?: beans?)?|bean curd', 'soy', ['chickpeas', 'mushrooms', 'chicken']],
  ['mustard greens|(?:dijon |yellow |wholegrain |english )?mustard(?: powder| seeds?)?', 'mustard sulphites?', ['horseradish', 'a little vinegar with turmeric']], ['celery(?: sticks?| salt)?|celeriac', 'celery', ['fennel', 'green pepper', 'extra carrot']],
  ['(?:red |white |balsamic |rice |sherry )?wine vinegar|balsamic vinegar|balsamic glaze', 'sulphites', ['lemon juice', 'rice vinegar']],
  ['(?:dry )?(?:red |white )?wine|sherry|port|marsala|prosecco|champagne|cider(?! vinegar)|savanna', 'alcohol sulphites', ['grape juice with a little lemon juice', 'gluten-free vegetable stock'], WINE],
  ['mirin|sake|(?:white |dark |spiced )?rum|vodka|gin|tequila|brandy|cognac|whiske?y|bourbon|liqueur', 'alcohol', ['apple juice with a little lemon juice', 'grape juice']],
  ['dried (?:fruit|apricots?|mango|cranberries)|raisins?|sultanas?|dates?', 'sulphites?', ['fresh fruit'], 'Dried fruit is often kept with sulphites. Check the label.'], ['(?:hot )?honey', 'honey', ['maple syrup', 'golden syrup']],
  // nothing in these that the lists above ask about, only what to use when someone does not like them
  ['(?:button |brown |portobello )?mushrooms?', '', ['baby marrow', 'brinjal']], ['olives?', '', ['capers', 'gherkins']], ['capers', '', ['olives', 'gherkins']], ['gherkins?|(?:dill )?pickles?', '', ['cucumber with a little vinegar']], ['brinjals?|aubergines?', '', ['baby marrow', 'mushrooms']], ['baby marrows?|courgettes?|zucchinis?', '', ['brinjal', 'green beans']],
  ['(?:cherry |grape |crushed |sun.?dried )?tomato(?:es)?(?: paste| passata| salsa)?', '', ['roasted red pepper']], ['(?:red |green |yellow )?peppers(?:corns)?|(?:red|green|yellow) pepper|bell peppers?', '', ['baby marrow', 'carrots']], ['chill?i(?:es)?(?: flakes| powder| oil)?|cayenne(?: pepper)?', '', ['sweet paprika', 'black pepper']],
  ['(?:spring |red |brown |white )?onions?|shallots?|leeks?|chives', '', ['fennel', 'celery', 'a pinch of asafoetida']], ['garlic(?: cloves?| powder)?', '', ['chives', 'a pinch of asafoetida']], ['(?:fresh |ground )?coriander|cilantro|dhania', '', ['parsley', 'basil']], ['spinach', '', ['kale', 'baby marrow']],
  ['(?:frozen )?peas|mangetout|sugar snap peas', '', ['green beans']], ['green beans', '', ['mangetout', 'broccoli']], ['broccoli|cauliflower|cabbage', '', ['green beans', 'carrots']], ['avocados?(?! oil)', '', ['hummus', 'cucumber']], ['pineapple', '', ['mango', 'peach']], ['basil', '', ['parsley', 'oregano']],
].map(([re, has, swaps, why = '']) => ({ re: new RegExp(`(?<![\\p{L}])(?:${re})(?![\\p{L}])`, 'giu'), has: has.split(' ').filter(Boolean).map((t) => ({ trait: t.replace('?', ''), sure: !t.endsWith('?') })), swaps, why }));

// "gluten-free", "vegan" and the like settle a whole line. Milk without lactose is still milk
const ANIMAL = ['red', 'pork', 'poultry', 'fish', 'shellfish', 'gelatine', 'rennet', 'milk', 'egg', 'honey'];
const FREE = [[/gluten[- ]?free|free (?:from|of) gluten|wheat[- ]free|\bgf\b/i, ['gluten']], [/dairy[- ]?free|milk[- ]free|non[- ]dairy/i, ['milk', 'rennet']], [/egg[- ]?free/i, ['egg']], [/nut[- ]?free/i, ['nuts', 'peanut']], [/so[iy]a?[- ]free/i, ['soy']], [/alcohol[- ]free|non[- ]alcoholic/i, ['alcohol']],
  [/without celery/i, ['celery']], [/without shrimp paste/i, ['shellfish', 'fish']], [/\bvegan\b|plant[- ]based/i, ANIMAL], [/\bvegetarian\b|\bveggie\b|meat[- ]free/i, ANIMAL.slice(0, 7)]];
export const isFree = (line, trait) => FREE.some(([re, of]) => of.includes(trait) && re.test(line));

// The words about what it is for say nothing of what is in it: "butter, for toasting the buns", "honey (tofu glaze)", "avocado oil (beef)"
const PART = /\([^()]*\b(?:glaze|marinade|dressing|topping|slaw|rub|coating|garnish|filling)\)|(?<=\b(?:oil|salt|pepper|sugar|honey|garlic|ginger|vinegar|cornflour|cornstarch|paprika|cumin|lime|lemon)(?: \w+)? )\((?:beef|chicken|pork|lamb|tofu|fish|salmon|prawns?|shrimp|noodles|pasta)\)/gi;
const bare = (line) => String(line).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, to, label) => ` ${label ?? to} `).replace(PART, ' ').replace(/\bfor (?!each)[^,()]*/gi, ' ').replace(/(?:without|instead of|not) [^,()]*/gi, ' ').replace(/\s+/g, ' ');
const known = new Map();
export function inside(line) { // [{ trait, sure, food: the words that say so, why, swaps }], and those with an empty trait only for their swaps
  if (known.has(line)) return known.get(line);
  if (known.size > 4000) known.clear();
  let text = bare(line);
  const out = [];
  for (const { re, has, swaps, why } of RULES) text = text.replace(re, (food) => {
    food = food.trim(); if (!food) return food;
    const left = has.filter((h) => !isFree(line, h.trait));
    if (left.length) for (const h of left) out.push({ ...h, food, why, swaps }); else out.push({ trait: '', sure: false, food, why: '', swaps });
    return ' | ';
  });
  known.set(line, out);
  return out;
}

// ---------- who eats it ----------

export const EMPTY = { diet: [], allergies: [], other: [], dislikes: [] };
const stem = (w) => w.replace(/ies$/, 'y').replace(/(?<=o|ch|sh|x)es$/, '').replace(/(?<![su])s$/, ''), stems = (s) => norm(s).split(/[^\p{L}]+/u).filter(Boolean).map(stem);
const named = (line, word) => { const has = stems(bare(line)), want = stems(word); return want.length > 0 && want.every((w) => has.includes(w)); }; // any mention: an allergy is better flagged once too often
const liked = (line, word) => { const all = itemsIn(line); return (all.length ? all : [line]).some((i) => covers(word, i)); }; // the thing itself: who does not like chicken may be fine with chicken stock

// Why a line does not suit someone: [{ who, kind: 'allergy' | 'diet' | 'dislike', label, sure, food, why, swaps }]
function against(line, p) {
  const all = inside(line), out = [], put = (kind, label, h) => { if (!out.some((x) => x.kind === kind && x.label === label && (x.sure || !h.sure))) out.push({ who: p.who, kind, label, sure: h.sure, food: h.food, why: h.why, swaps: h.swaps }); };
  const any = all.flatMap((h) => h.swaps);
  for (const [k] of ALLERGENS) if (p.allergies.includes(k)) for (const h of all) if (h.trait === k) put('allergy', SAID[k], h);
  for (const o of p.other) { const t = ALIAS[norm(o)]?.split(' '); for (const h of all) if (t?.includes(h.trait)) put('allergy', norm(o), h); if (!t && named(line, o)) put('allergy', norm(o), { sure: true, food: o, why: '', swaps: any }); }
  for (const d of p.diet) for (const h of all) if (banned.get(d)?.includes(h.trait)) put('diet', `${norm(labelOf.get(d))}|${SAID[h.trait]}`, h);
  for (const o of p.dislikes) { const t = ALIAS[norm(o)]?.split(' '), h = t && all.find((x) => x.sure && t.includes(x.trait)); if (h || liked(line, o)) put('dislike', norm(o), h ?? { sure: true, food: o, why: '', swaps: any }); }
  return out;
}
const RANK = { no: 3, maybe: 2, dislike: 1 };
const levelOf = (list) => (list.some((x) => x.kind !== 'dislike' && x.sure) ? 'no' : list.some((x) => x.kind !== 'dislike') ? 'maybe' : 'dislike');

// eaters: [{ who, diet, allergies, other, dislikes }]. null when the line suits everyone, as far as its name tells
export function checkLine(line, eaters) {
  const reasons = eaters.flatMap((p) => against(line, p));
  return reasons.length ? { line, reasons, level: levelOf(reasons) } : null;
}
// What to use in its place: only what suits the same people, also when it depends on the brand
export function swapsFor(hit, eaters) {
  return [...new Set(hit.reasons.flatMap((x) => x.swaps))].filter((s) => !checkLine(s, eaters)).slice(0, 4);
}

const DIRECTED = /(?<![\p{L}-])(?:(?:plain |cake )?flour|bread ?crumbs?|(?:crusty |garlic )?bread|naan|pitas?|rotis?|couscous|soy sauce|beer|pasta|spaghetti|noodles)(?![\p{L}])/giu;
export const linesOf = (r) => r.ingredients.split('\n');
// A whole recipe: { hits: [{ i: which line, ... }], level: '', 'dislike', 'maybe' or 'no', unknown: it has no ingredients to go by }
// linked(name): the recipe that a line such as "[[Buns]]" stands for, or undefined
export function checkRecipe(r, eaters, linked = () => undefined) {
  const hits = [], lines = linesOf(r);
  if (!eaters.length) return { hits, level: '', unknown: false };
  lines.forEach((line, i) => {
    if (!line.trim() || /^#/.test(line)) return;
    const own = checkLine(line, eaters), more = [];
    for (const m of line.matchAll(/\[\[([^\]|#]+)/g)) {
      const of = linked(m[1].split('/').pop().trim());
      if (of && of !== r) for (const h of linesOf(of).filter((l) => l.trim() && !/^#/.test(l)).map((l) => checkLine(l, eaters)).filter(Boolean)) for (const x of h.reasons) if (!more.concat(own?.reasons ?? []).some((y) => y.who === x.who && y.label === x.label && (y.sure || !x.sure))) more.push({ ...x, why: `${of.name} is made with ${norm(x.food)}.${x.why ? ' ' + x.why : ''}` });
    }
    const reasons = [...own?.reasons ?? [], ...more];
    if (reasons.length) hits.push({ i, line, reasons, level: levelOf(reasons) });
  });
  // Gluten that only the directions mention, such as flour to dust with
  const coeliacs = eaters.filter((p) => p.allergies.includes('gluten') || p.other.some((o) => ALIAS[norm(o)] === 'gluten')), text = norm(r.ingredients);
  if (coeliacs.length && !isFree(text, 'gluten') && !hits.some((h) => h.reasons.some((x) => x.label === 'gluten' && x.sure))) {
    const found = [...new Set([...r.directions.matchAll(DIRECTED)].map((m) => norm(m[0])))].filter((w) => !text.includes(w.split(' ').at(-1)));
    if (found.length) { const line = found.join(', '), reasons = coeliacs.map((p) => ({ who: p.who, kind: 'allergy', label: 'gluten', sure: false, food: line, why: `Only the directions mention ${line}.`, swaps: found.flatMap((w) => inside(w).flatMap((h) => h.swaps)) })); hits.push({ i: -1, line, reasons, level: 'maybe' }); }
  }
  const level = hits.reduce((a, h) => (RANK[h.level] > (RANK[a] ?? 0) ? h.level : a), '');
  return { hits, level, unknown: !r.ingredients.trim() && eaters.some((p) => p.allergies.length || p.other.length || p.diet.length) };
}

// "gluten" and "not vegan", each once and gluten first: what a dish has against it. sure: true for what is in it, false for what may be
export function labels(hits, sure) {
  const all = hits.flatMap((h) => h.reasons).filter((x) => x.kind !== 'dislike'), certain = new Set(all.filter((x) => x.sure).map((x) => x.label.split('|')[0]));
  const put = all.filter((x) => (sure ? x.sure : !x.sure && !certain.has(x.label.split('|')[0])));
  const list = [...new Set(put.filter((x) => x.kind === 'allergy').map((x) => x.label))].sort((a, b) => (b === 'gluten') - (a === 'gluten'));
  const diets = [...new Set(put.filter((x) => x.kind === 'diet').map((x) => x.label.split('|')[0]))], no = diets.filter((d) => d.startsWith('no ')).map((d) => d.slice(3)); // "no pork" reads as has pork
  return { has: [...new Set([...list, ...no])], not: diets.filter((d) => !d.startsWith('no ')) };
}
// The line with something else in it: "250 g spaghetti" becomes "250 g gluten-free pasta". What is counted has no amount then, as 2 chicken breasts are not 2 tofu
export function swapped(line, to) {
  const amount = /,|\d/.test(to) ? '' : line.match(/^\s*(?:about\s+)?[\d¼½¾⅓⅔⅛][\d\s./¼½¾⅓⅔⅛-]*\s*(?:kg|g|ml|l|tsp|tbsp|teaspoons?|tablespoons?|cups?)\b(?:\s*\([^)]*\d[^)]*\))?/i)?.[0].trim();
  return amount ? `${amount} ${to}` : to.charAt(0).toUpperCase() + to.slice(1);
}
// As checkRecipe, where everyone may have swapped ingredients for themselves. linesFor(who): the lines as that person has them
export function checkEach(r, eaters, linesFor, linked) {
  const all = eaters.map((p) => checkRecipe({ ...r, ingredients: linesFor(p.who).join('\n') }, [p], linked)), by = new Map();
  for (const h of all.flatMap((c) => c.hits)) { const was = by.get(h.i); if (was) { was.reasons.push(...h.reasons); was.level = levelOf(was.reasons); } else by.set(h.i, { ...h, reasons: [...h.reasons] }); }
  const hits = [...by.values()].sort((a, b) => (a.i < 0) - (b.i < 0) || a.i - b.i);
  return { hits, level: hits.reduce((a, h) => (RANK[h.level] > (RANK[a] ?? 0) ? h.level : a), ''), unknown: all.some((c) => c.unknown) };
}
export const dislikesIn = (hits) => [...new Set(hits.flatMap((h) => h.reasons).filter((x) => x.kind === 'dislike').map((x) => x.label))];
