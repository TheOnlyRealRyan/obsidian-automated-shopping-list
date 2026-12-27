// Made by tools/vault_scripts.py from the note Ingredient Macros. The copy in the vault wins over this one.
export const MACRO_LIST = "---\n\
tags:\n\
  - macros\n\
---\n\
# Ingredient macros\n\
\n\
Macros per 100 g of each ingredient, as it goes into the pan (raw meat, dry pasta). Every recipe's macros are worked out from this list and its own ingredients, so a change here reaches every recipe that uses it.\n\
\n\
- **Change a value:** type over it, for example with the figures on the pack you buy.\n\
- **Add an ingredient:** add a row to any table. A recipe that has an ingredient missing here says so under its macros. The longest matching name counts, so \"smoked streaky bacon\" uses the row \"bacon\" until it has a row of its own.\n\
- **Mince:** \"beef mince\" counts as 20% fat. Write the fat in the recipe, such as \"500 g beef mince, 5% fat\", to use a leaner row.\n\
- **Weights** say what one of something weighs in grams: `each 50`, `clove 5`, `slice 20`, `can 240`. `100 ml 92` is the weight of 100 ml, `unmeasured 15` is used when a recipe gives no amount, and `eaten 80%` leaves out bones, shells and peel.\n\
- **Source:** \"USDA\" is the food's name in the USDA FoodData Central SR Legacy database, \"UK CoFID\" is the UK government's food table, \"label\" is a shop label, and \"Estimate\" has no published source.\n\
\n\
## Meat and fish\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| beef mince | 254 | 17.2 | 0 | 20 | unmeasured 500 | USDA: Beef, ground, 80% lean meat / 20% fat, raw |\n\
| beef mince 20% fat | 254 | 17.2 | 0 | 20 |  | USDA: Beef, ground, 80% lean meat / 20% fat, raw |\n\
| beef mince 15% fat | 215 | 18.6 | 0 | 15 |  | USDA: Beef, ground, 85% lean meat / 15% fat, raw |\n\
| beef mince 10% fat | 176 | 20 | 0 | 10 |  | USDA: Beef, ground, 90% lean meat / 10% fat, raw |\n\
| beef mince 5% fat | 137 | 21.4 | 0 | 5 |  | USDA: Beef, ground, 95% lean meat / 5% fat, raw |\n\
| lamb mince | 282 | 16.6 | 0 | 23.4 |  | USDA: Lamb, ground, raw |\n\
| pork mince | 263 | 16.9 | 0 | 21.2 |  | USDA: Pork, fresh, ground, raw |\n\
| chicken mince | 143 | 17.4 | 0 | 8.1 |  | USDA: Chicken, ground, raw |\n\
| beef brisket | 253 | 18.4 | 0.6 | 19.1 |  | USDA: Beef, brisket, whole, raw |\n\
| stewing beef | 128 | 21.8 | 0.2 | 4.5 |  | USDA: Beef, chuck for stew, raw |\n\
| ribeye steak | 241 | 18.7 | 0.2 | 18.4 |  | USDA: Beef, rib eye steak, boneless, lip off, raw |\n\
| sirloin steak | 201 | 20.3 | 0 | 12.7 |  | USDA: Beef, top sirloin, steak, raw |\n\
| rump steak | 201 | 20.3 | 0 | 12.7 |  | USDA: Beef, top sirloin, steak, raw |\n\
| beef fillet | 158 | 22.2 | 0 | 7.1 |  | USDA: Beef, tenderloin, steak, raw |\n\
| lamb | 230 | 17.9 | 0 | 17.1 |  | USDA: Lamb, leg, whole (shank and sirloin), raw |\n\
| pork | 198 | 19.7 | 0 | 12.6 |  | USDA: Pork, fresh, loin, whole, raw |\n\
| pork sausage | 290 | 13.9 | 3 | 24.3 | each 70 | USDA: Sausage, Italian, pork, mild, raw |\n\
| smoked sausage | 309 | 12 | 0.9 | 28.2 |  | USDA: Sausage, smoked link sausage, pork |\n\
| sausage | 290 | 13.9 | 3 | 24.3 | each 80 | USDA: Sausage, Italian, pork, mild, raw |\n\
| bacon | 393 | 13.7 | 0 | 37.1 | slice 20 | USDA: Pork, cured, bacon, unprepared |\n\
| bacon lardon | 393 | 13.7 | 0 | 37.1 |  | USDA: Pork, cured, bacon, unprepared |\n\
| ham | 164 | 16.6 | 3.6 | 8.8 | slice 20 | USDA: Ham, sliced, regular (approximately 11% fat) |\n\
| chorizo | 296 | 13.6 | 3.8 | 25.1 |  | USDA: Sausage, pork, chorizo, link or ground, raw |\n\
| chicken breast fillets | 120 | 22.5 | 0 | 2.6 | each 200 | USDA: Chicken breast meat only raw |\n\
| chicken thigh fillet | 121 | 19.7 | 0 | 4.1 | each 110 | USDA: Chicken, dark meat, thigh, meat only, raw |\n\
| chicken thigh | 221 | 16.5 | 0.3 | 16.6 | each 150, eaten 80% | USDA: Chicken, thigh, meat and skin, raw |\n\
| chicken thigh without skin | 121 | 19.7 | 0 | 4.1 | each 130, eaten 78% | USDA: Chicken, dark meat, thigh, meat only, raw |\n\
| chicken drumstick | 161 | 18.1 | 0.1 | 9.2 | each 110, eaten 67% | USDA: Chicken, drumstick, meat and skin, raw |\n\
| chicken wing | 191 | 17.5 | 0 | 12.9 | each 90, eaten 54% | USDA: Chicken, wing, meat and skin, raw |\n\
| chicken | 120 | 22.5 | 0 | 2.6 | unmeasured 500 | USDA: Chicken breast meat only raw |\n\
| whole chicken | 215 | 18.6 | 0 | 15.1 | each 1500, eaten 68% | USDA: Chicken, meat and skin, raw |\n\
| hake fillet | 90 | 18.3 | 0 | 1.3 | each 150 | USDA: Fish, whiting, mixed species, raw |\n\
| fish | 90 | 18.3 | 0 | 1.3 | each 150 | USDA: Fish, whiting, mixed species, raw |\n\
| salmon | 208 | 20.4 | 0 | 13.4 | each 150 | USDA: Fish, salmon, Atlantic, farmed, raw |\n\
| tuna | 86 | 19.4 | 0 | 1 | can 120 | USDA: Fish, tuna, light, canned in water, drained solids |\n\
| prawn | 85 | 20.1 | 0 | 0.5 |  | USDA: Crustaceans, shrimp, raw |\n\
| frozen seafood mix | 92 | 15.6 | 3.1 | 1.4 |  | USDA: Mollusks, squid, mixed species, raw |\n\
| mussel | 86 | 11.9 | 3.7 | 2.2 | eaten 30% | USDA: Mollusks, mussel, blue, raw |\n\
| calamari | 92 | 15.6 | 3.1 | 1.4 |  | USDA: Mollusks, squid, mixed species, raw |\n\
| anchovy fillet | 210 | 28.9 | 0 | 9.7 | each 4 | USDA: Fish, anchovy, european, canned in oil, drained solids |\n\
\n\
## Dairy and eggs\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| butter | 717 | 0.9 | 0.1 | 81.1 | unmeasured 15 | USDA: Butter, salted |\n\
| milk | 61 | 3.2 | 4.8 | 3.3 | 100 ml 103 | USDA: Milk, whole, 3.25% milkfat, with added vitamin D |\n\
| fresh cream | 340 | 2.8 | 2.8 | 36.1 | 100 ml 100 | USDA: Cream, fluid, heavy whipping |\n\
| sour cream | 198 | 2.4 | 4.6 | 19.4 | 100 ml 100 | USDA: Cream, sour, cultured |\n\
| creme fraiche | 378 | 2.2 | 2.4 | 40 | 100 ml 100 | UK CoFID |\n\
| buttermilk | 40 | 3.3 | 4.8 | 1.1 | 100 ml 103 | USDA: Milk, buttermilk, fluid, cultured, lowfat |\n\
| plain yogurt | 61 | 3.5 | 4.7 | 3.3 |  | USDA: Yogurt, plain, whole milk |\n\
| greek yogurt | 97 | 9 | 4 | 5 |  | USDA: Yogurt, Greek, plain, whole milk |\n\
| evaporated milk | 134 | 6.8 | 10 | 7.6 | can 380 | USDA: Milk, canned, evaporated, with added vitamin A |\n\
| sweetened condensed milk | 321 | 7.9 | 54.4 | 8.7 | can 385 | USDA: Milk, canned, condensed, sweetened |\n\
| eggs | 143 | 12.6 | 0.7 | 9.5 | each 50 | USDA: Egg, whole, raw, fresh |\n\
| egg yolk | 322 | 15.9 | 3.6 | 26.5 | each 17 | USDA: Egg, yolk, raw, fresh |\n\
| egg white | 52 | 10.9 | 0.7 | 0.2 | each 33 | USDA: Egg, white, raw, fresh |\n\
| cheddar | 403 | 22.9 | 3.4 | 33.3 | unmeasured 50, 100 ml 45 | USDA: Cheese, cheddar |\n\
| gouda | 356 | 24.9 | 2.2 | 27.4 |  | USDA: Cheese, gouda |\n\
| cheese | 403 | 22.9 | 3.4 | 33.3 | slice 20, unmeasured 50, 100 ml 45 | USDA: Cheese, cheddar |\n\
| mozzarella | 299 | 22.2 | 2.4 | 22.1 | unmeasured 80 | USDA: Cheese, mozzarella, whole milk |\n\
| parmesan | 392 | 35.8 | 3.2 | 25 | unmeasured 20 | USDA: Cheese, parmesan, hard |\n\
| gruyere | 413 | 29.8 | 0.4 | 32.3 |  | USDA: Cheese, gruyere |\n\
| fontina | 389 | 25.6 | 1.6 | 31.1 |  | USDA: Cheese, fontina |\n\
| provolone | 351 | 25.6 | 2.1 | 26.6 |  | USDA: Cheese, provolone |\n\
| feta | 265 | 14.2 | 3.9 | 21.5 | unmeasured 50 | USDA: Cheese, feta |\n\
| halloumi | 313 | 24 | 1.7 | 24 |  | UK CoFID |\n\
| ricotta | 150 | 7.5 | 7.3 | 10.2 |  | USDA: Cheese, ricotta, whole milk |\n\
| mascarpone | 435 | 4.6 | 4.3 | 45 |  | UK CoFID |\n\
| cottage cheese | 98 | 11.1 | 3.4 | 4.3 |  | USDA: Cheese, cottage, creamed, large or small curd |\n\
| cream cheese | 350 | 6.2 | 5.5 | 34.4 |  | USDA: Cheese, cream |\n\
\n\
## Bread\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| bread | 266 | 8.9 | 49.4 | 3.3 | slice 40, unmeasured 80 | USDA: Bread, white |\n\
| bun | 279 | 9.8 | 50.1 | 3.9 | each 55 | USDA: Rolls, hamburger or hotdog, plain |\n\
| sub roll | 277 | 8.6 | 50.2 | 4.3 | each 80 | USDA: Rolls, french |\n\
| pita bread | 275 | 9.1 | 55.7 | 1.2 | each 50 | USDA: Bread, pita, white |\n\
| flour tortillas | 297 | 8 | 49.3 | 7.6 | each 40 | USDA: Tortillas, ready-to-bake or -fry, flour, shelf stable |\n\
| naan | 291 | 9.6 | 50.4 | 5.7 | each 90 | USDA: Bread, naan, plain, refrigerated |\n\
\n\
## Vegetables\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| onion | 40 | 1.1 | 9.3 | 0.1 | each 140 | USDA: Onions, raw |\n\
| red onion | 40 | 1.1 | 9.3 | 0.1 | each 140 | USDA: Onions, raw |\n\
| spring onions | 32 | 1.8 | 7.3 | 0.2 | each 15, bunch 100, unmeasured 20 | USDA: Onions, spring or scallions, raw |\n\
| shallots | 72 | 2.5 | 16.8 | 0.1 | each 35 | USDA: Shallots, raw |\n\
| garlic | 149 | 6.4 | 33.1 | 0.5 | clove 5, head 50, each 50, unmeasured 10 | USDA: Garlic, raw |\n\
| ginger | 80 | 1.8 | 17.8 | 0.8 |  | USDA: Ginger root, raw |\n\
| potatoes | 77 | 2.1 | 17.5 | 0.1 | each 180, unmeasured 400 | USDA: Potatoes, flesh and skin, raw |\n\
| baby potato | 77 | 2.1 | 17.5 | 0.1 |  | USDA: Potatoes, flesh and skin, raw |\n\
| sweet potato | 86 | 1.6 | 20.1 | 0.1 | each 270 | USDA: Sweet potato, raw, unprepared |\n\
| carrot | 41 | 0.9 | 9.6 | 0.2 | each 80, unmeasured 160 | USDA: Carrots, raw |\n\
| baby carrot | 35 | 0.6 | 8.2 | 0.1 | each 20 | USDA: Carrots, baby, raw |\n\
| celery | 14 | 0.7 | 3 | 0.2 | stick 40, each 400 | USDA: Celery, raw |\n\
| tomatoes | 18 | 0.9 | 3.9 | 0.2 | each 120 | USDA: Tomatoes, red, ripe, raw |\n\
| cherry tomatoes | 18 | 0.9 | 3.9 | 0.2 |  | USDA: Tomatoes, red, ripe, raw |\n\
| cucumber | 15 | 0.7 | 3.6 | 0.1 | each 350 | USDA: Cucumber, with peel, raw |\n\
| iceberg lettuce | 14 | 0.9 | 3 | 0.1 | each 450 | USDA: Lettuce, iceberg, raw |\n\
| cos lettuce | 17 | 1.2 | 3.3 | 0.3 | each 350 | USDA: Lettuce, cos or romaine, raw |\n\
| lettuce | 14 | 0.9 | 3 | 0.1 | each 450 | USDA: Lettuce, iceberg, raw |\n\
| lettuce leaf | 15 | 1.4 | 2.9 | 0.2 | each 20 | USDA: Lettuce, green leaf, raw |\n\
| rocket | 25 | 2.6 | 3.7 | 0.7 | handful 20 | USDA: Arugula, raw |\n\
| spinach | 23 | 2.9 | 3.6 | 0.4 | handful 30 | USDA: Spinach, raw |\n\
| cabbage | 25 | 1.3 | 5.8 | 0.1 | each 1200 | USDA: Cabbage, raw |\n\
| red cabbage | 31 | 1.4 | 7.4 | 0.2 | each 1000 | USDA: Cabbage, red, raw |\n\
| broccoli | 34 | 2.8 | 6.6 | 0.4 | head 350, each 350 | USDA: Broccoli, raw |\n\
| cauliflower | 25 | 1.9 | 5 | 0.3 | head 600, each 600 | USDA: Cauliflower, raw |\n\
| green pepper | 20 | 0.9 | 4.6 | 0.2 | each 150 | USDA: Peppers, sweet, green, raw |\n\
| red pepper | 26 | 1 | 6 | 0.3 | each 150 | USDA: Peppers, sweet, red, raw |\n\
| yellow pepper | 27 | 1 | 6.3 | 0.2 | each 150 | USDA: Peppers, sweet, yellow, raw |\n\
| peppers | 26 | 1 | 6 | 0.3 | each 150 | USDA: Peppers, sweet, red, raw |\n\
| chillies | 40 | 1.9 | 8.8 | 0.4 | each 10, unmeasured 10 | USDA: Peppers, hot chili, red, raw |\n\
| mushroom | 22 | 3.1 | 3.3 | 0.3 |  | USDA: Mushrooms, white, raw |\n\
| baby marrow | 17 | 1.2 | 3.1 | 0.3 | each 120 | USDA: Squash, summer, zucchini, raw |\n\
| brinjal | 25 | 1 | 5.9 | 0.2 | each 350 | USDA: Eggplant, raw |\n\
| butternut | 45 | 1 | 11.7 | 0.1 | each 1000, eaten 84% | USDA: Squash, winter, butternut, raw |\n\
| green bean | 31 | 1.8 | 7 | 0.2 |  | USDA: Beans, snap, green, raw |\n\
| mangetout | 42 | 2.8 | 7.6 | 0.2 |  | USDA: Peas, edible-podded, raw |\n\
| sugar snap peas | 42 | 2.8 | 7.6 | 0.2 |  | USDA: Peas, edible-podded, raw |\n\
| bean sprout | 30 | 3 | 5.9 | 0.2 |  | USDA: Mung beans, mature seeds, sprouted, raw |\n\
| mealy | 86 | 3.3 | 18.7 | 1.4 | each 250, eaten 40% | USDA: Corn, sweet, yellow, raw |\n\
| corn | 61 | 2 | 13.9 | 0.8 | can 400 | USDA: Corn, sweet, yellow, canned, brine pack |\n\
| frozen peas | 77 | 5.2 | 13.6 | 0.4 |  | USDA: Peas, green, frozen, unprepared |\n\
| peas | 77 | 5.2 | 13.6 | 0.4 | unmeasured 100 | USDA: Peas, green, frozen, unprepared |\n\
| avocado | 160 | 2 | 8.5 | 14.7 | each 170, eaten 74% | USDA: Avocados, raw |\n\
| rosti | 219 | 2.7 | 28.5 | 11.6 | unmeasured 400 | USDA: Potatoes, hash brown, frozen, plain, prepared |\n\
| tofu | 144 | 17.3 | 2.8 | 8.7 |  | USDA: Tofu, raw, firm, prepared with calcium sulfate |\n\
\n\
## Fruit\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| lemon | 22 | 0.4 | 6.9 | 0.2 | each 45 | USDA: Lemon juice, raw |\n\
| lemon juice | 22 | 0.4 | 6.9 | 0.2 |  | USDA: Lemon juice, raw |\n\
| lime juice | 25 | 0.4 | 8.4 | 0.1 |  | USDA: Lime juice, raw |\n\
| limes | 25 | 0.4 | 8.4 | 0.1 | each 30, slice 3, unmeasured 5 | USDA: Lime juice, raw |\n\
| orange | 47 | 0.9 | 11.8 | 0.1 | each 140 | USDA: Oranges, raw |\n\
| apple | 52 | 0.3 | 13.8 | 0.2 | each 160, eaten 90% | USDA: Apples, raw, with skin |\n\
| banana | 89 | 1.1 | 22.8 | 0.3 | each 118 | USDA: Bananas, raw |\n\
| strawberry | 32 | 0.7 | 7.7 | 0.3 | unmeasured 30 | USDA: Strawberries, raw |\n\
| frozen strawberry | 35 | 0.4 | 9.1 | 0.1 |  | USDA: Strawberries, frozen, unsweetened |\n\
| pitted date | 277 | 1.8 | 75 | 0.2 |  | USDA: Dates, medjool |\n\
\n\
## Fresh herbs\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| fresh basil | 23 | 3.2 | 2.7 | 0.6 | unmeasured 5, handful 10, sprig 2 | USDA: Basil, fresh |\n\
| fresh coriander | 23 | 2.1 | 3.7 | 0.5 | unmeasured 5, handful 10, bunch 30, sprig 2 | USDA: Coriander (cilantro) leaves, raw |\n\
| fresh parsley | 36 | 3 | 6.3 | 0.8 | unmeasured 5, handful 10, bunch 30, sprig 2 | USDA: Parsley, fresh |\n\
| fresh dill | 43 | 3.5 | 7 | 1.1 | unmeasured 5 | USDA: Dill weed, fresh |\n\
| fresh mint | 44 | 3.3 | 8.4 | 0.7 | unmeasured 5 | USDA: Spearmint, fresh |\n\
| fresh oregano | 23 | 3.2 | 2.7 | 0.6 | unmeasured 3 | USDA: Basil, fresh |\n\
| fresh rosemary | 131 | 3.3 | 20.7 | 5.9 | unmeasured 2, sprig 2 | USDA: Rosemary, fresh |\n\
| fresh thyme | 101 | 5.6 | 24.5 | 1.7 | unmeasured 2, sprig 1 | USDA: Thyme, fresh |\n\
| fresh sage | 23 | 3.2 | 2.7 | 0.6 | unmeasured 2 | USDA: Basil, fresh |\n\
| chive | 30 | 3.3 | 4.4 | 0.7 | unmeasured 5 | USDA: Chives, raw |\n\
| makrut lime leaf | 0 | 0 | 0 | 0 | each 0.5 | Taken out before eating |\n\
| bay leaves | 0 | 0 | 0 | 0 | each 0.3 | Taken out before eating |\n\
\n\
## Rice, pasta and flour\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| rice | 365 | 7.1 | 80 | 0.7 | unmeasured 300, 100 ml 80 | USDA: Rice, white, long-grain, raw |\n\
| white rice | 365 | 7.1 | 80 | 0.7 | 100 ml 80 | USDA: Rice, white, long-grain, raw |\n\
| brown rice | 367 | 7.5 | 76.3 | 3.2 | 100 ml 80 | USDA: Rice, brown, long-grain, raw |\n\
| arborio rice | 358 | 6.5 | 79.2 | 0.5 | 100 ml 80 | USDA: Rice, white, short-grain, raw |\n\
| couscous | 376 | 12.8 | 77.4 | 0.6 | 100 ml 70 | USDA: Couscous, dry |\n\
| quinoa | 368 | 14.1 | 64.2 | 6.1 | 100 ml 70 | USDA: Quinoa, uncooked |\n\
| pasta | 371 | 13 | 74.7 | 1.5 |  | USDA: Pasta, dry |\n\
| spaghetti | 371 | 13 | 74.7 | 1.5 |  | USDA: Pasta, dry |\n\
| macaroni | 371 | 13 | 74.7 | 1.5 |  | USDA: Pasta, dry |\n\
| penne | 371 | 13 | 74.7 | 1.5 |  | USDA: Pasta, dry |\n\
| fettuccine | 371 | 13 | 74.7 | 1.5 |  | USDA: Pasta, dry |\n\
| tagliatelle | 371 | 13 | 74.7 | 1.5 |  | USDA: Pasta, dry |\n\
| orzo | 371 | 13 | 74.7 | 1.5 | 100 ml 80 | USDA: Pasta, dry |\n\
| gnocchi | 130 | 3.3 | 27 | 0.6 |  | Sainsbury's label |\n\
| lasagna sheet | 288 | 11.3 | 54.7 | 2.3 |  | USDA: Pasta, fresh-refrigerated, plain |\n\
| noodle | 384 | 14.2 | 71.3 | 4.4 | packet 150 | USDA: Noodles, egg, dry |\n\
| egg noodle | 288 | 11.3 | 54.7 | 2.3 |  | USDA: Pasta, fresh-refrigerated, plain |\n\
| udon noodle | 131 | 5.2 | 24.9 | 1.1 | packet 200 | USDA: Pasta, fresh-refrigerated, plain, cooked |\n\
| flour | 364 | 10.3 | 76.3 | 1 | unmeasured 20 | USDA: Wheat flour, white, all-purpose |\n\
| cornflour | 381 | 0.3 | 91.3 | 0.1 |  | USDA: Cornstarch |\n\
| oats | 389 | 16.9 | 66.3 | 6.9 | 100 ml 38 | USDA: Oats |\n\
| panko breadcrumb | 395 | 13.4 | 72 | 5.3 | 100 ml 22 | USDA: Bread, crumbs, dry, grated, plain |\n\
| breadcrumb | 395 | 13.4 | 72 | 5.3 | 100 ml 45 | USDA: Bread, crumbs, dry, grated, plain |\n\
| corn chip | 497 | 6.6 | 67.4 | 22.3 |  | USDA: Tortilla chips, yellow, plain, salted |\n\
| sugar | 387 | 0 | 100 | 0 | unmeasured 5 | USDA: Sugars, granulated |\n\
| brown sugar | 380 | 0.1 | 98.1 | 0 | 100 ml 88 | USDA: Sugars, brown |\n\
| caster sugar | 387 | 0 | 100 | 0 |  | USDA: Sugars, granulated |\n\
| icing sugar | 389 | 0 | 99.8 | 0 | unmeasured 15 | USDA: Sugars, powdered |\n\
| baking powder | 53 | 0 | 27.7 | 0 |  | USDA: Leavening agents, baking powder, double-acting, sodium aluminum sulfate |\n\
| bicarbonate of soda | 0 | 0 | 0 | 0 |  | No energy |\n\
| yeast | 325 | 40.4 | 41.2 | 7.6 | packet 10, 100 ml 63 | USDA: Leavening agents, yeast, baker's, active dry |\n\
| cocoa powder | 228 | 19.6 | 57.9 | 13.7 | 100 ml 42 | USDA: Cocoa, dry powder, unsweetened |\n\
| chocolate | 546 | 4.9 | 61.2 | 31.3 |  | USDA: Chocolate, dark, 45- 59% cacao solids |\n\
| marie biscuit | 406 | 7.1 | 70.5 | 10.6 |  | USDA: Cookies, Marie biscuit |\n\
| desiccated coconut | 660 | 6.9 | 23.7 | 64.5 | 100 ml 35 | USDA: Nuts, coconut meat, dried (desiccated), not sweetened |\n\
| walnut | 654 | 15.2 | 13.7 | 65.2 |  | USDA: Nuts, walnuts, english |\n\
| almond | 579 | 21.2 | 21.6 | 49.9 |  | USDA: Nuts, almonds |\n\
| cashew | 553 | 18.2 | 30.2 | 43.9 |  | USDA: Nuts, cashew nuts, raw |\n\
| peanut | 567 | 25.8 | 16.1 | 49.2 |  | USDA: Peanuts, all types, raw |\n\
| pine nut | 673 | 13.7 | 13.1 | 68.4 |  | USDA: Nuts, pine nuts, dried |\n\
| sesame seed | 573 | 17.7 | 23.5 | 49.7 | unmeasured 5, 100 ml 60 | USDA: Seeds, sesame seeds, whole, dried |\n\
\n\
## Tins and jars\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| tinned crushed tomatoes | 32 | 1.6 | 7.3 | 0.3 | can 400 | USDA: Tomatoes, crushed, canned |\n\
| tinned chickpeas | 88 | 4.9 | 13.5 | 2 | can 400 | USDA: Chickpeas (garbanzo beans, bengal gram), mature seeds, canned, solids and liquids |\n\
| tinned black bean | 91 | 6 | 16.6 | 0.3 | can 240 | USDA: Beans, black turtle, mature seeds, canned |\n\
| bean | 114 | 7.3 | 21.2 | 0.3 | can 240 | USDA: Beans, white, mature seeds, canned |\n\
| cannellini bean | 114 | 7.3 | 21.2 | 0.3 | can 240 | USDA: Beans, white, mature seeds, canned |\n\
| kidney bean | 124 | 8 | 21.5 | 1.1 | can 240 | USDA: Beans, kidney, red, mature seeds, canned |\n\
| butter bean | 79 | 4.9 | 14.9 | 0.2 | can 240 | USDA: Lima beans, large, mature seeds, canned |\n\
| baked bean | 94 | 4.8 | 21.1 | 0.4 | can 410 | USDA: Beans, baked, canned, plain or vegetarian |\n\
| dried brown lentil | 352 | 24.6 | 63.4 | 1.1 | 100 ml 80 | USDA: Lentils, raw |\n\
| lentil | 352 | 24.6 | 63.4 | 1.1 | 100 ml 80 | USDA: Lentils, raw |\n\
| tinned lentil | 116 | 9 | 20.1 | 0.4 | can 240 | USDA: Lentils, mature seeds, cooked, boiled, without salt |\n\
| tinned crushed pineapple | 60 | 0.4 | 15.7 | 0.1 | can 440 | USDA: Pineapple, canned, juice pack, solids and liquids |\n\
| coconut milk | 197 | 2 | 2.8 | 21.3 | can 400 | USDA: Nuts, coconut milk, canned (liquid expressed from grated meat and water) |\n\
| coconut cream | 330 | 3.6 | 6.7 | 34.7 | can 400 | USDA: Nuts, coconut cream, raw (liquid expressed from grated meat) |\n\
| tomato passata | 38 | 1.7 | 9 | 0.2 | 100 ml 104 | USDA: Tomato products, canned, puree, without salt added |\n\
| tomato paste | 82 | 4.3 | 18.9 | 0.5 |  | USDA: Tomato products, canned, paste, without salt added |\n\
| sun-dried tomato | 213 | 5.1 | 23.3 | 14.1 |  | USDA: Tomatoes, sun-dried, packed in oil, drained |\n\
| sun-dried tomato paste | 213 | 5.1 | 23.3 | 14.1 |  | USDA: Tomatoes, sun-dried, packed in oil, drained |\n\
| sundried tomato pesto | 372 | 4.2 | 6.9 | 36.4 |  | USDA: Sauce, pesto, CLASSICO, basil pesto, ready-to-serve |\n\
| basil pesto | 372 | 4.2 | 6.9 | 36.4 |  | USDA: Sauce, pesto, CLASSICO, basil pesto, ready-to-serve |\n\
| tomato salsa | 29 | 1.5 | 6.6 | 0.2 |  | USDA: Sauce, salsa, ready-to-serve |\n\
| hummus | 237 | 7.8 | 15 | 17.8 | unmeasured 60 | USDA: Hummus, commercial |\n\
| tahini | 592 | 17.4 | 21.5 | 53 |  | USDA: Seeds, sesame butter, tahini, type of kernels unspecified |\n\
| peanut butter | 598 | 22.2 | 22.3 | 51.4 |  | USDA: Peanut butter, smooth style, with salt |\n\
| gherkin | 12 | 0.5 | 2.4 | 0.3 | each 25 | USDA: Pickles, cucumber, dill or kosher dill |\n\
| dill pickle | 12 | 0.5 | 2.4 | 0.3 | each 60 | USDA: Pickles, cucumber, dill or kosher dill |\n\
| pickled red onion | 40 | 1.1 | 9.3 | 0.1 | unmeasured 20 | USDA: Onions, raw |\n\
| caper | 23 | 2.4 | 4.9 | 0.9 |  | USDA: Capers, canned |\n\
| olive | 116 | 0.8 | 6 | 10.9 | each 4 | USDA: Olives, ripe, canned (small-extra large) |\n\
| honey | 304 | 0.3 | 82.4 | 0 |  | USDA: Honey |\n\
| hot honey | 304 | 0.3 | 82.4 | 0 |  | USDA: Honey |\n\
| apricot jam | 242 | 0.7 | 64.4 | 0.2 | unmeasured 20, 100 ml 133 | USDA: Jams and preserves, apricot |\n\
| sugar syrup | 194 | 0 | 50 | 0 | 100 ml 123 | Half sugar half water |\n\
\n\
## Sauces, oil and stock\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| olive oil | 884 | 0 | 0 | 100 | unmeasured 15, 100 ml 92 | USDA: Oil, olive, salad or cooking |\n\
| avocado oil | 884 | 0 | 0 | 100 | unmeasured 15, 100 ml 92 | USDA: Oil, avocado |\n\
| sunflower oil | 884 | 0 | 0 | 100 | unmeasured 40, 100 ml 92 | USDA: Oil, sunflower, linoleic (less than 60%) |\n\
| coconut oil | 892 | 0 | 0 | 99.1 | unmeasured 15, 100 ml 92 | USDA: Oil, coconut |\n\
| sesame oil | 884 | 0 | 0 | 100 | 100 ml 92 | USDA: Oil, sesame, salad or cooking |\n\
| chilli oil | 884 | 0 | 0 | 100 | unmeasured 5, 100 ml 92 | USDA: Oil, sesame, salad or cooking |\n\
| cooking spray | 884 | 0 | 0 | 100 | unmeasured 3 | USDA: Oil, sunflower, linoleic (less than 60%) |\n\
| mayonnaise | 680 | 1 | 0.6 | 74.9 | 100 ml 95 | USDA: Salad dressing, mayonnaise |\n\
| ketchup | 101 | 1 | 27.4 | 0.1 | 100 ml 110 | USDA: Catsup |\n\
| yellow mustard | 60 | 3.7 | 5.8 | 3.3 |  | USDA: Mustard, prepared, yellow |\n\
| dijon mustard | 60 | 3.7 | 5.8 | 3.3 |  | USDA: Mustard, prepared, yellow |\n\
| soy sauce | 53 | 8.1 | 4.9 | 0.6 | 100 ml 112 | USDA: Soy sauce made from soy and wheat (shoyu) |\n\
| dark soy sauce | 53 | 8.1 | 4.9 | 0.6 | 100 ml 112 | USDA: Soy sauce made from soy and wheat (shoyu) |\n\
| sweet chilli sauce | 154 | 0.3 | 36.9 | 0.3 | 100 ml 115 | Sainsbury's label |\n\
| worcestershire sauce | 77 | 0 | 19.2 | 0 | 100 ml 115 | USDA: Sauce, worcestershire |\n\
| oyster sauce | 51 | 1.4 | 10.9 | 0.3 | 100 ml 115 | USDA: Sauce, oyster, ready-to-serve |\n\
| fish sauce | 35 | 5.1 | 3.6 | 0 | 100 ml 120 | USDA: Sauce, fish, ready-to-serve |\n\
| hoisin sauce | 220 | 3.3 | 44.1 | 3.4 | 100 ml 108 | USDA: Sauce, hoisin, ready-to-serve |\n\
| sriracha | 93 | 1.9 | 19.2 | 0.9 | 100 ml 110 | USDA: Sauce, hot chile, sriracha |\n\
| gochujang | 233 | 5 | 42 | 2.2 | 100 ml 115 | Sempio label |\n\
| coconut amino | 100 | 0 | 20 | 0 | 100 ml 115 | Estimate |\n\
| mirin | 180 | 0.3 | 43 | 0 | 100 ml 117 | Estimate with most alcohol cooked off |\n\
| sake | 60 | 0.5 | 5 | 0 |  | Estimate with most alcohol cooked off |\n\
| dashi | 3 | 0.5 | 0.3 | 0 |  | Estimate |\n\
| miso | 198 | 12.8 | 25.4 | 6 | 100 ml 115 | USDA: Miso |\n\
| thai green curry paste | 119 | 4.5 | 17.3 | 1.1 |  | Mae Ploy label |\n\
| thai red curry paste | 163 | 6.1 | 24.2 | 1.6 |  | Mae Ploy label |\n\
| lemongrass paste | 99 | 1.8 | 25.3 | 0.5 |  | USDA: Lemon grass (citronella), raw |\n\
| balsamic vinegar | 88 | 0.5 | 17 | 0 |  | USDA: Vinegar, balsamic |\n\
| red wine vinegar | 19 | 0 | 0.3 | 0 |  | USDA: Vinegar, red wine |\n\
| apple cider vinegar | 21 | 0 | 0.9 | 0 |  | USDA: Vinegar, cider |\n\
| rice vinegar | 18 | 0 | 0 | 0 |  | USDA: Vinegar, distilled |\n\
| white vinegar | 18 | 0 | 0 | 0 |  | USDA: Vinegar, distilled |\n\
| red wine | 30 | 0.1 | 2.6 | 0 |  | USDA with most alcohol cooked off |\n\
| white wine | 30 | 0.1 | 2.6 | 0 |  | USDA with most alcohol cooked off |\n\
| white rum | 231 | 0 | 0 | 0 | 100 ml 94 | USDA: Alcoholic beverage, distilled, rum, 80 proof |\n\
| beer | 25 | 0.5 | 3.6 | 0 |  | USDA with most alcohol cooked off |\n\
| chicken stock | 6 | 0.6 | 0.4 | 0.2 |  | USDA: Soup, chicken broth, ready-to-serve |\n\
| beef stock | 6 | 0.6 | 0.4 | 0.2 |  | USDA: Soup, chicken broth, ready-to-serve |\n\
| vegetable stock | 5 | 0.2 | 0.9 | 0.1 |  | USDA: Soup, vegetable broth, ready to serve |\n\
| chicken stock cubes | 198 | 14.6 | 23.5 | 4.7 | each 10 | USDA: Soup, chicken broth cubes, dry |\n\
| beef stock cubes | 170 | 17.3 | 16.1 | 4 | each 10 | USDA: Soup, beef broth, cubed, dry |\n\
| vegetable stock cubes | 198 | 14.6 | 23.5 | 4.7 | each 10 | USDA: Soup, chicken broth cubes, dry |\n\
\n\
## Salt, spices and flavourings\n\
\n\
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n\
| --- | --- | --- | --- | --- | --- | --- |\n\
| salt | 0 | 0 | 0 | 0 | unmeasured 3 | No energy |\n\
| black pepper | 251 | 10.4 | 64 | 3.3 | unmeasured 1, 100 ml 46 | USDA: Spices, pepper, black |\n\
| spice | 325 | 14.3 | 55.8 | 14 | unmeasured 5, 100 ml 45 | USDA: Spices, curry powder |\n\
| spice mix | 325 | 14.3 | 55.8 | 14 | unmeasured 5, 100 ml 45 | USDA: Spices, curry powder |\n\
| fajita spice | 282 | 13.5 | 49.7 | 14.3 | unmeasured 15, 100 ml 50 | USDA: Spices, chili powder |\n\
| italian seasoning | 265 | 9 | 68.9 | 4.3 | unmeasured 2, 100 ml 20 | USDA: Spices, oregano, dried |\n\
| seasoning | 307 | 9.6 | 65.6 | 7.5 | unmeasured 5, 100 ml 40 | USDA: Spices, poultry seasoning |\n\
| masala | 325 | 14.3 | 55.8 | 14 | unmeasured 5, 100 ml 42 | USDA: Spices, curry powder |\n\
| garam masala | 325 | 14.3 | 55.8 | 14 | unmeasured 5, 100 ml 42 | USDA: Spices, curry powder |\n\
| curry powder | 325 | 14.3 | 55.8 | 14 | unmeasured 5, 100 ml 42 | USDA: Spices, curry powder |\n\
| paprika | 282 | 14.1 | 54 | 12.9 | unmeasured 2, 100 ml 46 | USDA: Spices, paprika |\n\
| smoked paprika | 282 | 14.1 | 54 | 12.9 | unmeasured 2, 100 ml 46 | USDA: Spices, paprika |\n\
| cayenne pepper | 318 | 12 | 56.6 | 17.3 | unmeasured 1, 100 ml 36 | USDA: Spices, pepper, red or cayenne |\n\
| chilli powder | 282 | 13.5 | 49.7 | 14.3 | unmeasured 2, 100 ml 54 | USDA: Spices, chili powder |\n\
| chilli flakes | 318 | 12 | 56.6 | 17.3 | unmeasured 1, 100 ml 36 | USDA: Spices, pepper, red or cayenne |\n\
| garlic powder | 331 | 16.6 | 72.7 | 0.7 | unmeasured 2, 100 ml 62 | USDA: Spices, garlic powder |\n\
| onion powder | 341 | 10.4 | 79.1 | 1 | unmeasured 2, 100 ml 48 | USDA: Spices, onion powder |\n\
| ground cumin | 375 | 17.8 | 44.2 | 22.3 | unmeasured 2, 100 ml 42 | USDA: Spices, cumin seed |\n\
| ground coriander | 298 | 12.4 | 55 | 17.8 | unmeasured 2, 100 ml 36 | USDA: Spices, coriander seed |\n\
| ground cinnamon | 247 | 4 | 80.6 | 1.2 | unmeasured 2, 100 ml 52 | USDA: Spices, cinnamon, ground |\n\
| ground turmeric | 312 | 9.7 | 67.1 | 3.3 | unmeasured 2, 100 ml 60 | USDA: Spices, turmeric, ground |\n\
| ground allspice | 263 | 6.1 | 72.1 | 8.7 | unmeasured 1, 100 ml 38 | USDA: Spices, allspice, ground |\n\
| ground nutmeg | 525 | 5.8 | 49.3 | 36.3 | unmeasured 0.5, 100 ml 44 | USDA: Spices, nutmeg, ground |\n\
| dried oregano | 265 | 9 | 68.9 | 4.3 | unmeasured 1, 100 ml 20 | USDA: Spices, oregano, dried |\n\
| dried thyme | 276 | 9.1 | 63.9 | 7.4 | unmeasured 1, 100 ml 20 | USDA: Spices, thyme, dried |\n\
| dried basil | 233 | 23 | 47.8 | 4.1 | unmeasured 1, 100 ml 14 | USDA: Spices, basil, dried |\n\
| dried parsley | 292 | 26.6 | 50.6 | 5.5 | unmeasured 1, 100 ml 10 | USDA: Spices, parsley, dried |\n\
| dried rosemary | 331 | 4.9 | 64.1 | 15.2 | unmeasured 1, 100 ml 24 | USDA: Spices, rosemary, dried |\n\
| dried sage | 315 | 10.6 | 60.7 | 12.8 | unmeasured 1, 100 ml 14 | USDA: Spices, sage, ground |\n\
| dried mixed herb | 265 | 9 | 68.9 | 4.3 | unmeasured 1, 100 ml 20 | USDA: Spices, oregano, dried |\n\
| vanilla extract | 288 | 0.1 | 12.7 | 0.1 | 100 ml 88 | USDA: Vanilla extract |\n\
| almond extract | 288 | 0.1 | 12.7 | 0.1 | 100 ml 88 | USDA: Vanilla extract |\n\
| vanilla pod | 0 | 0 | 0 | 0 | each 3 | Only the seeds are eaten |\n\
";
