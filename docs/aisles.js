// Where an item is in the shop, worked out from its name. The first rule that fits wins, so the
// kinds that borrow another food's name (coconut milk, tomato paste, garlic powder) come first.

export const AISLES = ['Fruit and vegetables', 'Meat and fish', 'Dairy and eggs', 'Bakery', 'Pantry', 'Spices', 'Frozen', 'Household', 'Other'];

const word = (list) => new RegExp('\\b(?:' + list.trim().replace(/\s*\n\s*/g, '|') + ')\\b', 'i');
const RULES = [
  ['Household', word(`dishwash(?:ing|er).*|washing (?:powder|liquid|up liquid)|laundry.*|detergent|fabric softener|bleach|cleaner|disinfectant|soap|hand ?wash|shampoo|conditioner|toothpaste|toothbrush(?:es)?|deodorant
    toilet (?:paper|rolls?)|kitchen (?:roll|towel|foil)|paper towels?|tissues|serviettes|sponges?|scourers?|bin (?:bags|liners)|refuse bags|foil|tinfoil|cling ?(?:film|wrap)|baking paper|ziploc.*|batteries|light ?bulbs?`)],
  ['Frozen', word(`frozen|ice cream|rostis?|hash browns?|puff pastry|phyllo|filo`)],
  // Tins, jars and bottles named after something fresh
  ['Pantry', word(`tinned|canned|tins?|pickles?|pickled|gherkins?|capers?|olives|sun-?dried|butter beans|dried (?:brown |red |green )?(?:lentils|beans|peas|fruit|apricots)
    paste|passata|salsa|puree|pesto|sauce|jam|chutney|ketchup|mustard|mayonnaise|vinegar|oil|stock|stock cubes?|broth|bouillon
    coconut (?:milk|cream|aminos|water)|desiccated coconut|condensed milk|evaporated milk|peanut butter|nut butter|pasta|noodles|extract|vanilla
    corn chips|tortilla chips|breadcrumbs?|crumbs|biscuits?|crackers|baking powder|bicarbonate|cornflour|maizena|flour(?! tortillas?)|yeast|cocoa|chocolate`)],
  ['Spices', word(`dried|ground|powder|spices?|spice mix|seasoning|masala|salt|(?:black|white|cayenne) pepper|peppercorns?|paprika|turmeric|cumin|cinnamon
    nutmeg|allspice|cloves|cardamom|saffron|chill?i flakes|bay (?:leaf|leaves)|curry leaves|mixed herbs|star anise|fennel seeds|mustard seeds|coriander seeds`)],
  ['Meat and fish', word(`beef|steaks?|mince|chicken|lamb|pork|bacon|ham|gammon|chorizo|salami|pancetta|prosciutto|sausages?|boerewors|brisket|ribs|turkey|duck|ostrich
    fish|hake|salmon|tuna|cod|kingklip|snoek|trout|prawns?|shrimps?|mussels?|calamari|squid|crab|seafood|anchov(?:y|ies)`)],
  ['Bakery', word(`bread|breads|buns?|rolls?|baguettes?|ciabatta|pitas?|naan|roti|wraps?|tortillas?|flatbreads?|croissants?|bagels?|brioche|sourdough`)],
  ['Dairy and eggs', word(`milk|cream|creme fraiche|butter|buttermilk|ghee|margarine|yogh?urt|eggs?|cheese|cheddar|feta|fontina|gouda|gruyere|halloumi|mozzarella|parmesan
    provolone|ricotta|mascarpone|brie|camembert|paneer|pecorino|emmental|maas|amasi`)],
  ['Pantry', word(`rice|couscous|quinoa|bulgur|barley|oats|polenta|semolina|maize meal|mealie meal|lentils|chickpeas|(?:black|kidney|cannellini|butter|haricot|borlotti|pinto|baked) beans
    orzo|spaghetti|fettuccine|tagliatelle|penne|macaroni|linguine|fusilli|lasagna|lasagne|gnocchi|sugar(?! snap)|honey|syrup|molasses|tahini|hummus|miso|mirin|sake|dashi|gochujang|sriracha
    harissa|nuts?|walnuts?|almonds?|cashews?|pecans?|peanuts?|pistachios?|hazelnuts?|seeds|dates|raisins|sultanas|wine|beer|sherry|brandy|rum|gelatine|water`)],
  ['Fruit and vegetables', word(`apples?|apricots?|avocados?|avos?|bananas?|berries|blueberries|strawberries|raspberries|grapes|lemons?|limes?|lime leaves|mangos?|mangoes|oranges?|naartjies?
    peach(?:es)?|pears?|pineapples?|plums?|pomegranates?|artichokes?|asparagus|aubergines?|brinjals?|eggplants?|baby (?:marrow|corn)s?|marrows?|courgettes?|zucchinis?
    bean sprouts|sprouts|beans|beetroots?|broccoli|tenderstem|cabbage|carrots?|cauliflower|celery|corn|mealies|cucumbers?|fennel|garlic|ginger|kale|leeks?|lemongrass|lettuce|cos
    mangetout|mushrooms?|onions?|pak choi|bok choy|parsnips?|peas|peppers?|potato(?:es)?|pumpkins?|butternuts?|radish(?:es)?|rocket|salad|shallots?|spinach|squash|tofu|tomato(?:es)?|turnips?|watercress
    chill?i(?:es)?|chives|fresh|basil|coriander|dill|mint|oregano|parsley|rosemary|sage|thyme|tarragon|herbs`)],
];

// Recipe items come in the singular ("green bean"), while the rules name what is sold, so both forms are tried
const plural = (name) => name.replace(/([^aeiou])y$/i, '$1ie').replace(/s?$/, 's');
export const aisle = (name) => RULES.find(([, re]) => re.test(name) || re.test(plural(name)))?.[0] ?? 'Other';

export function byAisle(items) { // an item with `aisle` was given its section already
  // [[aisle, items]], in the order of a walk through the shop, without empty ones
  const groups = new Map(AISLES.map((a) => [a, []]));
  for (const i of items) groups.get(i.aisle ?? aisle(i.name)).push(i);
  return [...groups].filter(([, list]) => list.length);
}

// Plain text for a message
export function listText(groups) {
  const line = (i) => '- ' + i.name + (i.amounts.length ? ', ' + i.amounts.join(' + ') : '');
  return groups.map(([title, list]) => (title ? title + '\n' : '') + list.map(line).join('\n')).join('\n\n');
}
