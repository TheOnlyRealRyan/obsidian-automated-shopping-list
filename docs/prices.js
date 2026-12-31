// What ingredients cost at Checkers and Woolworths in South Africa, for the estimates in costs.js.
// One per line: name | rand per kg or litre | grams or ml of one: each, a clove, a slice ... | some = grams when the recipe gives no amount
// Names are as the shopping list writes them. A line that ends in * comes from a published price: Checkers and Woolworths
// specials of December 2026 or the NAMC average shop price of October 2026. The others are estimates between the two shops.
// Newer published averages in price-book.js, and prices typed on the site, go before these. See pricebook.js.
export const CHECKED = 'December 2026';

export const PRICES = `
# Meat and fish
beef mince | 130 | some=500 *
lamb mince | 190
pork mince | 110
beef brisket | 145
stewing beef | 125 *
ribeye steak | 290
sirloin steak | 220
rump steak | 200 *
beef fillet | 270 *
lamb | 200 *
pork | 110 *
pork sausage | 125 | each=70
smoked sausage | 140
sausage | 125 | each=80
bacon | 220 | slice=20
bacon lardon | 220
diced bacon | 150
ham | 180 | slice=20
chorizo | 330
chicken breast fillets | 130 | each=200
chicken thigh fillet | 130 | each=110
chicken thigh | 100 | each=150 *
chicken drumstick | 90 | each=110 *
chicken wing | 100 | each=90 *
chicken | 100 | some=500
whole chicken | 60 | each=1500 *
frozen chicken portion | 50 | each=150 *
soya mince | 110
hake fillet | 175 | each=150
frozen hake fillet | 110 | each=120
fish | 180
salmon | 400
tuna | 150 | can=170 *
prawn | 300 *
frozen seafood mix | 170
mussel | 170
calamari | 220
anchovy fillet | 900 | each=4

# Dairy and eggs
butter | 170 | some=30 *
margarine | 65 | some=30 *
milk | 21 *
fresh cream | 120 *
sour cream | 110
creme fraiche | 170
buttermilk | 40
plain yogurt | 55 *
greek yogurt | 75
evaporated milk | 85 | can=380
sweetened condensed milk | 110 | can=385
eggs | 65 | each=55 *
cheddar | 180 | some=50 *
gouda | 180
cheese | 230 | slice=20 some=50 *
mozzarella | 200 | some=80 *
parmesan | 370 | some=20 *
gruyere | 400
fontina | 400
provolone | 350
feta | 160 | some=50 *
halloumi | 200 *
ricotta | 130
mascarpone | 200
cottage cheese | 100
cream cheese | 180

# Bread
bread | 28 | slice=40 some=80 *
bun | 60 | each=55 *
sub roll | 60 | each=80
pita bread | 100 | each=50
flour tortillas | 120 | each=40
naan | 130 | each=90

# Vegetables
onion | 34 | each=150 *
red onion | 40 | each=150
spring onions | 160 | each=15 bunch=100 some=20
shallots | 90 | each=40
garlic | 130 | clove=5 head=50 each=50 some=10
ginger | 120
potatoes | 20 | each=180 some=400 *
baby potato | 35
sweet potato | 30 | each=300
carrot | 20 | each=90 some=180
baby carrot | 60 | each=20
celery | 60 | stick=40 each=400
tomatoes | 31 | each=120 *
cherry tomatoes | 90
cucumber | 50 | each=350
iceberg lettuce | 55 | each=450
cos lettuce | 70 | each=350
lettuce | 55 | each=450
lettuce leaf | 55 | each=20
rocket | 230 | handful=20
spinach | 130 | handful=30
cabbage | 20 | each=1200 *
red cabbage | 25 | each=1000
broccoli | 90 | head=350 each=350
cauliflower | 50 | head=600 each=600
green pepper | 60 | each=180
red pepper | 90 | each=180
yellow pepper | 90 | each=180
peppers | 80 | each=180
chillies | 150 | each=10 some=10
mushroom | 120
baby marrow | 60 | each=120
brinjal | 45 | each=350
butternut | 22 | each=1000
green bean | 80
mangetout | 230
sugar snap peas | 230
bean sprout | 100
mealy | 32 | each=250
corn | 50 | can=400
frozen peas | 60
peas | 60 | some=100
avocado | 90 | each=170 *
rosti | 90 | some=400
tofu | 180

# Fruit
lemon | 45 | each=120
lemon juice | 120
limes | 110 | each=60
lime juice | 220
lime | 110 | slice=8 some=15
orange | 19 | each=200 *
apple | 28 | each=160 *
banana | 23 | each=120 *
strawberry | 180 | some=30
frozen strawberry | 120 *
pitted date | 110

# Fresh herbs
fresh basil | 900 | some=5 handful=10 sprig=2
fresh coriander | 700 | some=5 handful=10 bunch=30 sprig=2
fresh parsley | 700 | some=5 handful=10 bunch=30 sprig=2
fresh dill | 900 | some=5
fresh mint | 800 | some=5
fresh oregano | 900 | some=3
fresh rosemary | 900 | some=2 sprig=2
fresh thyme | 900 | some=2 sprig=1
fresh sage | 900 | some=2
chive | 900 | some=5
makrut lime leaf | 1500 | each=0.5
bay leaves | 500 | each=0.3

# Rice, pasta and flour
rice | 45 | some=300 *
white rice | 35 *
brown rice | 40
arborio rice | 90
couscous | 60
quinoa | 140
pasta | 40 *
spaghetti | 40 *
macaroni | 40 *
penne | 40 *
fettuccine | 60
tagliatelle | 60
orzo | 66 *
gnocchi | 90
lasagna sheet | 90
noodle | 90 | packet=150
egg noodle | 90
udon noodle | 150 | packet=200
flour | 15 | some=20 *
cornflour | 60
oats | 45
panko breadcrumb | 150
breadcrumb | 80
corn chip | 160
sugar | 28 *
brown sugar | 27 *
caster sugar | 40
icing sugar | 45 | some=15
baking powder | 150
bicarbonate of soda | 100
yeast | 1500 | packet=10
cocoa powder | 300
chocolate | 280
marie biscuit | 110
desiccated coconut | 130
walnut | 320
almond | 300
cashew | 320
peanut | 120
pine nut | 1100
sunflower seed | 100
sesame seed | 130 | some=5

# Tins and jars
tinned crushed tomatoes | 50 *
tinned chickpeas | 45 | can=400
tinned black bean | 60 | can=400
bean | 45 | can=400
cannellini bean | 50 | can=400
kidney bean | 45 | can=400
butter bean | 45 | can=400 *
dried bean | 63 *
baked bean | 38 | can=410 *
dried brown lentil | 60
lentil | 60 | can=400
tinned crushed pineapple | 75
coconut milk | 80 | can=400
coconut cream | 90 | can=400
tomato passata | 60
tomato paste | 130
sun-dried tomato | 350
sun-dried tomato paste | 330
sundried tomato pesto | 330
basil pesto | 330
tomato salsa | 210 *
hummus | 150 | some=60
tahini | 250
peanut butter | 95 *
gherkin | 140 | each=25
dill pickle | 140
pickled red onion | 120 | some=20
caper | 400
olive | 110
honey | 170
hot honey | 350
apricot jam | 75 | some=20
sugar syrup | 25

# Sauces, oil and stock. Stock is priced as made from cubes
olive oil | 200 | some=15
avocado oil | 260
sunflower oil | 42 | some=100 *
coconut oil | 200
sesame oil | 350
chilli oil | 350 | some=5
cooking spray | 200 | some=5
mayonnaise | 90
ketchup | 45 *
yellow mustard | 130
dijon mustard | 250
soy sauce | 180 *
dark soy sauce | 180
sweet chilli sauce | 65 *
worcestershire sauce | 160
oyster sauce | 180
fish sauce | 180
hoisin sauce | 220
sriracha | 200
gochujang | 300
coconut amino | 350
mirin | 250
sake | 250
dashi | 20
miso | 350
thai green curry paste | 350
thai red curry paste | 350
lemongrass paste | 500
balsamic vinegar | 150
red wine vinegar | 90
apple cider vinegar | 60
rice vinegar | 150
white vinegar | 20
red wine | 90
white wine | 80
white rum | 240
beer | 50
chicken stock | 6
beef stock | 6
vegetable stock | 6
chicken stock cubes | 280 | each=10
beef stock cubes | 280 | each=10
vegetable stock cubes | 280 | each=10

# Spices, by volume: a spoon of a R25 bottle
salt | 20 | some=3
black pepper | 300 | some=1
spice | 300 | some=10
spice mix | 300 | some=10
fajita spice | 300 | some=30
italian seasoning | 250
seasoning | 300 | some=5
masala | 300
garam masala | 300
curry powder | 250
paprika | 250
smoked paprika | 350
cayenne pepper | 300
chilli powder | 300
chilli flakes | 300 | some=2
garlic powder | 250
onion powder | 250
ground cumin | 250
ground coriander | 250
ground cinnamon | 300
ground turmeric | 250
ground allspice | 350
ground nutmeg | 450 | some=0.5
dried oregano | 200
dried thyme | 200
dried basil | 200
dried parsley | 200
dried rosemary | 200
dried sage | 250
dried mixed herb | 200
vanilla extract | 600
almond extract | 900
vanilla pod | 20000 | each=3
`;
