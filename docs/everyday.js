// Everyday foods and drinks that no recipe needs, for Ryan's macros only. They are not recipes, so they never show where a
// dinner is picked. The columns are those of the note Ingredient Macros, where a row with the same name wins, and so does one in My Foods.
// Sources: USDA SR Legacy unless the last column says otherwise. "Estimate" has no published source for the exact food.
import { macros as M } from './vault-scripts.js';

const HEAD = '| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |\n| --- | --- | --- | --- | --- | --- | --- |\n';
const table = (rows) => M.parseList(HEAD + rows);

export const EVERYDAY = table(`| toast | 290 | 9 | 54.5 | 4 | each 30, slice 30 |  |
| bread roll | 279 | 9.8 | 50.1 | 3.9 | each 60 |  |
| garlic bread | 350 | 8.4 | 41.7 | 16.6 | slice 40, each 40 |  |
| naan | 291 | 9.6 | 50.4 | 5.7 | each 90 |  |
| bagel | 257 | 10 | 50 | 1.6 | each 100 |  |
| croissant | 406 | 8.2 | 45.8 | 21 | each 57 |  |
| muffin | 375 | 4.5 | 53 | 16.1 | each 110 |  |
| scone | 353 | 7 | 48 | 15 | each 70 | Estimate |
| doughnut | 421 | 6.1 | 47.9 | 22.7 | each 60 |  |
| pancake | 227 | 6.4 | 28.3 | 9.7 | each 40 |  |
| waffle | 291 | 7.9 | 32.9 | 14.1 | each 75 |  |
| french toast | 229 | 7.7 | 25 | 10.8 | slice 65, each 65 |  |
| rusk | 437 | 9.1 | 68 | 14.3 | each 35 | Label: Ouma buttermilk |
| vetkoek | 350 | 8.9 | 53.4 | 11.8 | each 80 | FatSecret |
| wrap | 306 | 8.2 | 49.4 | 8 | each 60 |  |
| yogurt | 61 | 3.5 | 4.7 | 3.3 | each 150 |  |
| fruit yogurt | 99 | 4 | 18.6 | 1.2 | each 150 |  |
| drinking yogurt | 80 | 2.9 | 13 | 1.8 | each 250 | Estimate |
| weetbix | 342 | 10.6 | 62 | 2 | each 19 | Label |
| weet-bix | 342 | 10.6 | 62 | 2 | each 19 | Label |
| wheatbix | 342 | 10.6 | 62 | 2 | each 19 | Label |
| cereal | 370 | 8 | 80 | 2 | each 40, bowl 40, 100 ml 15 | Estimate |
| corn flakes | 357 | 7.5 | 84 | 0.4 | each 40, bowl 40, 100 ml 12 |  |
| muesli | 370 | 10 | 65 | 8 | each 50, bowl 50, 100 ml 40 | Estimate |
| granola | 470 | 11 | 60 | 20 | each 50, bowl 50, 100 ml 50 | Estimate |
| oat porridge | 71 | 2.5 | 12 | 1.5 | each 250, bowl 250, 100 ml 100 |  |
| oats porridge | 71 | 2.5 | 12 | 1.5 | each 250, bowl 250, 100 ml 100 |  |
| porridge | 71 | 2.5 | 12 | 1.5 | each 250, bowl 250, 100 ml 100 |  |
| pap | 110 | 2.5 | 23.5 | 0.5 | each 250, 100 ml 100 | Estimate, stiff pap |
| stiff pap | 110 | 2.5 | 23.5 | 0.5 | each 250, 100 ml 100 | Estimate |
| stywe pap | 110 | 2.5 | 23.5 | 0.5 | each 250, 100 ml 100 | Estimate |
| krummelpap | 165 | 3.6 | 35 | 0.8 | each 200, 100 ml 70 | Estimate |
| putu pap | 165 | 3.6 | 35 | 0.8 | each 200, 100 ml 70 | Estimate |
| soft pap | 71 | 1.7 | 14.8 | 0.5 | each 250, bowl 250, 100 ml 100 | USDA grits |
| samp | 72 | 1.5 | 14.3 | 0.9 | each 200, 100 ml 70 | USDA hominy |
| chakalaka | 65 | 2 | 10 | 2 | each 100, 100 ml 100 | Estimate |
| jam | 278 | 0.4 | 69 | 0.1 | each 15, 100 ml 130 |  |
| marmite | 185 | 24 | 20 | 1 | each 5, 100 ml 120 | Estimate |
| bovril | 185 | 24 | 20 | 1 | each 5, 100 ml 120 | Estimate |
| ham | 145 | 21 | 1.5 | 6 | each 25, slice 25 | Label |
| salami | 407 | 22.6 | 1.6 | 33.7 | each 8, slice 8 |  |
| polony | 247 | 11 | 6 | 20 | each 25, slice 25 | Estimate |
| vienna | 290 | 10.3 | 4.2 | 25.8 | each 40 |  |
| boerewors | 237 | 16.4 | 3 | 18.9 | each 100 | Label: Pick n Pay |
| biltong | 250 | 50 | 2 | 5 | each 30, packet 80 | Label |
| droewors | 420 | 45 | 3 | 25 | each 15, packet 80 | Estimate |
| tuna | 116 | 26 | 0 | 1 | each 120, can 120 |  |
| tuna mayo | 187 | 16 | 9.4 | 9.3 | each 100 |  |
| chicken mayo | 230 | 18 | 2 | 16.5 | each 100 | Estimate |
| egg mayo | 241 | 9.5 | 1.5 | 22 | each 100 |  |
| fried egg | 196 | 13.6 | 0.8 | 14.8 | each 46 |  |
| scrambled egg | 149 | 10 | 1.6 | 11 | each 61 |  |
| omelette | 154 | 10.6 | 0.6 | 11.7 | each 120 |  |
| grilled chicken | 165 | 31 | 0 | 3.6 | each 150 |  |
| cooked chicken | 165 | 31 | 0 | 3.6 | each 150 |  |
| rotisserie chicken | 237 | 24 | 0 | 15 | each 150 |  |
| fried chicken | 307 | 15.9 | 14.9 | 20.4 | each 120 |  |
| chicken nugget | 302 | 15.8 | 15.1 | 19.8 | each 16 |  |
| chicken strip | 297 | 19.6 | 18 | 16.2 | each 45 |  |
| fish finger | 249 | 11 | 21 | 13 | each 28 |  |
| fried fish | 232 | 14.7 | 17 | 12.3 | each 150 |  |
| fish and chips | 275 | 9 | 30 | 13.5 | each 400 | Estimate |
| avocado | 160 | 2 | 8.5 | 14.7 | each 140 |  |
| avo | 160 | 2 | 8.5 | 14.7 | each 140 |  |
| guacamole | 155 | 2 | 8.5 | 14 | each 30 |  |
| apple | 52 | 0.3 | 13.8 | 0.2 | each 180 |  |
| banana | 89 | 1.1 | 22.8 | 0.3 | each 118 |  |
| orange | 47 | 0.9 | 11.8 | 0.1 | each 140 |  |
| naartjie | 53 | 0.8 | 13.3 | 0.3 | each 80 |  |
| pear | 57 | 0.4 | 15.2 | 0.1 | each 175 |  |
| peach | 39 | 0.9 | 9.5 | 0.3 | each 150 |  |
| grape | 69 | 0.7 | 18.1 | 0.2 | each 5, bowl 150, 100 ml 60 |  |
| strawberry | 32 | 0.7 | 7.7 | 0.3 | each 15, 100 ml 60 |  |
| blueberry | 57 | 0.7 | 14.5 | 0.3 | each 1.5, 100 ml 60 |  |
| mango | 60 | 0.8 | 15 | 0.4 | each 200 |  |
| watermelon | 30 | 0.6 | 7.6 | 0.2 | each 280, slice 280, 100 ml 62 |  |
| pineapple | 50 | 0.5 | 13.1 | 0.1 | slice 84, 100 ml 68 |  |
| date | 277 | 1.8 | 75 | 0.2 | each 24 |  |
| raisin | 299 | 3.3 | 79.3 | 0.3 | each 40, 100 ml 60 |  |
| dried mango | 319 | 2.5 | 78.6 | 1.2 | each 40, packet 80 |  |
| almond | 579 | 21.2 | 21.6 | 49.9 | each 1.2, handful 30, 100 ml 58 |  |
| cashew | 574 | 15.3 | 32.7 | 46.4 | each 1.6, handful 30, 100 ml 55 |  |
| macadamia | 718 | 7.9 | 13.8 | 75.8 | each 2.5, handful 30, 100 ml 54 |  |
| peanut | 587 | 24.4 | 21.3 | 49.7 | handful 30, packet 50, 100 ml 60 |  |
| mixed nut | 607 | 16.5 | 20.8 | 52.5 | handful 30, packet 50, 100 ml 57 |  |
| nut | 607 | 16.5 | 20.8 | 52.5 | handful 30, packet 50, 100 ml 57 |  |
| trail mix | 462 | 13.8 | 44.9 | 29.4 | handful 30, packet 50, 100 ml 60 |  |
| sandwich | 250 | 11 | 28 | 10.5 | each 150 | Estimate |
| cheese sandwich | 310 | 13 | 32 | 14.5 | each 120 | Estimate |
| toasted cheese | 330 | 13 | 31 | 17 | each 130 | Estimate |
| ham and cheese sandwich | 270 | 14 | 28 | 11.5 | each 150 | Estimate |
| chicken mayo sandwich | 250 | 14 | 25 | 10.5 | each 180 | Estimate |
| chicken sandwich | 249 | 16.3 | 20.9 | 11.2 | each 180 |  |
| tuna mayo sandwich | 218 | 12.3 | 16 | 12 | each 200 |  |
| chicken wrap | 220 | 12 | 21 | 9.5 | each 220 | Estimate |
| beef wrap | 230 | 12 | 21 | 11 | each 220 | Estimate |
| boerewors roll | 332 | 10.3 | 22.2 | 22.2 | each 117 | Eat This Much |
| hot dog | 285 | 10 | 27 | 14.8 | each 100 | Estimate |
| gatsby | 240 | 9 | 28 | 10 | each 600 | Estimate |
| bunny chow | 170 | 8 | 20 | 6.5 | each 600 | Estimate |
| burger | 263 | 13.3 | 29.6 | 10.2 | each 200 |  |
| hamburger | 263 | 13.3 | 29.6 | 10.2 | each 200 |  |
| cheeseburger | 269 | 15.2 | 19.7 | 14.4 | each 200 |  |
| chicken burger | 286 | 12.1 | 26.2 | 14.7 | each 200 |  |
| pizza | 266 | 11.4 | 33.3 | 9.7 | slice 107, each 850 |  |
| burrito | 239 | 7.3 | 30.8 | 9.6 | each 220 |  |
| meat pie | 246 | 10.2 | 24.8 | 11.4 | each 180 |  |
| pie | 246 | 10.2 | 24.8 | 11.4 | each 180 |  |
| sausage roll | 330 | 9 | 24 | 22 | each 120 | Estimate |
| samosa | 262 | 7 | 28 | 13.5 | each 40 | Estimate |
| spring roll | 230 | 6 | 28 | 10.5 | each 60 | Estimate |
| sushi | 145 | 5 | 26 | 2.2 | each 30, piece 30 | Estimate |
| chips | 312 | 3.4 | 41.4 | 14.7 | each 150, handful 40 | USDA fried potato chips |
| hot chips | 312 | 3.4 | 41.4 | 14.7 | each 150 |  |
| slap chips | 312 | 3.4 | 41.4 | 14.7 | each 150 |  |
| fries | 312 | 3.4 | 41.4 | 14.7 | each 150 |  |
| onion ring | 356 | 4.9 | 40.7 | 19.3 | each 20 |  |
| hash brown | 271 | 2.5 | 28.6 | 16.3 | each 55 |  |
| crisps | 536 | 7 | 53 | 34.6 | each 36, packet 36, handful 20 |  |
| simba chips | 536 | 7 | 53 | 34.6 | each 36, packet 36 |  |
| doritos | 497 | 6.6 | 67.4 | 22.3 | each 45, packet 45, handful 25 |  |
| nik nak | 540 | 6 | 57 | 32 | each 55, packet 55 | Estimate |
| popcorn | 500 | 9 | 58.1 | 28.1 | each 30, packet 90, bowl 30, 100 ml 3.4 |  |
| pretzel | 384 | 10 | 80.4 | 2.9 | handful 30, packet 50 |  |
| mashed potato | 106 | 2 | 13.3 | 5 | each 200, 100 ml 84 |  |
| baked potato | 93 | 2.5 | 21.2 | 0.1 | each 175 |  |
| potato salad | 143 | 2.7 | 11.2 | 8.2 | each 125, 100 ml 100 |  |
| coleslaw | 153 | 1 | 14.9 | 9.9 | each 100, 100 ml 90 |  |
| side salad | 25 | 1.2 | 4.5 | 0.3 | each 100 | Estimate |
| green salad | 25 | 1.2 | 4.5 | 0.3 | each 100 | Estimate |
| greek salad | 95 | 3 | 5 | 7 | each 200 | Estimate |
| baked bean | 94 | 4.8 | 20.5 | 0.4 | can 400, each 130, 100 ml 100 |  |
| mac and cheese | 164 | 6.4 | 17.7 | 7.4 | each 250, bowl 250 | Estimate |
| macaroni and cheese | 164 | 6.4 | 17.7 | 7.4 | each 250, bowl 250 | Estimate |
| fried rice | 174 | 4.1 | 32.8 | 3 | each 200, 100 ml 55 |  |
| instant noodles | 439 | 10.2 | 60.2 | 17.5 | each 73, packet 73 | USDA, dry weight |
| tomato soup | 48 | 1.5 | 9 | 1 | each 250, bowl 300 |  |
| soup | 55 | 2.5 | 7.5 | 1.7 | each 300, bowl 300 | Estimate |
| hummus | 237 | 7.8 | 15 | 17.8 | each 30, 100 ml 100 |  |
| peanut butter | 598 | 22.2 | 22.3 | 51.4 | each 16, 100 ml 107 |  |
| nutella | 539 | 6.3 | 57.5 | 30.9 | each 15, 100 ml 120 | Label |
| syrup | 265 | 0 | 69.6 | 0.1 | each 20, 100 ml 135 |  |
| milk chocolate | 535 | 7.7 | 59.4 | 29.7 | each 40, slab 80, block 5, square 5 |  |
| dark chocolate | 550 | 5.1 | 60 | 32.2 | each 40, slab 80, block 5, square 5 |  |
| white chocolate | 539 | 5.9 | 59.2 | 32.1 | each 40, slab 80, block 5, square 5 |  |
| chocolate bar | 491 | 7.5 | 61.5 | 23.9 | each 50 |  |
| sweets | 396 | 0 | 98.9 | 0 | each 5, handful 30, packet 75 |  |
| marshmallow | 318 | 1.8 | 81.3 | 0.2 | each 7 |  |
| ice cream | 207 | 3.5 | 23.6 | 11 | each 70, scoop 70, 100 ml 55 |  |
| biscuit | 480 | 6 | 65 | 21 | each 12 | Estimate |
| cookie | 481 | 5.4 | 66.8 | 22.6 | each 16 |  |
| cake | 371 | 5 | 53 | 15.5 | slice 95, each 95 |  |
| cheesecake | 321 | 5.5 | 25.5 | 22.5 | slice 125, each 125 |  |
| milk tart | 190 | 5 | 26 | 7.5 | slice 100, each 100 | Estimate |
| malva pudding | 330 | 4 | 50 | 13 | each 120 | Estimate |
| koeksister | 350 | 3.5 | 55 | 13 | each 70 | Estimate |
| granola bar | 471 | 10.1 | 64.4 | 19.8 | each 25 |  |
| protein bar | 370 | 33 | 35 | 11 | each 60 | Estimate |
| rice cake | 387 | 8.2 | 81.5 | 2.8 | each 9 |  |
| cracker | 418 | 9.5 | 74.1 | 8.6 | each 5 |  |
| provita | 400 | 11 | 68 | 8 | each 6 | Estimate |
| coffee | 1 | 0.1 | 0 | 0 | each 240 |  |
| black coffee | 1 | 0.1 | 0 | 0 | each 240 |  |
| espresso | 9 | 0.1 | 1.7 | 0.2 | each 30 |  |
| americano | 1 | 0.1 | 0 | 0 | each 240 |  |
| coffee with milk | 8 | 0.5 | 0.6 | 0.4 | each 250 | Estimate: 30 ml milk |
| cappuccino | 40 | 2.2 | 3.3 | 2 | each 240 | Estimate |
| flat white | 48 | 2.6 | 3.9 | 2.5 | each 200 | Estimate |
| latte | 54 | 3 | 4.3 | 2.8 | each 300 | Estimate |
| cortado | 35 | 1.8 | 2.7 | 1.8 | each 120 | Estimate |
| mocha | 80 | 3 | 11 | 2.5 | each 300 |  |
| iced coffee | 60 | 1.5 | 11.4 | 1 | each 300 |  |
| hot chocolate | 77 | 3.5 | 10.7 | 2.3 | each 250 |  |
| milo | 77 | 3.5 | 10.7 | 2.3 | each 250 | USDA hot cocoa |
| tea | 1 | 0 | 0.3 | 0 | each 240 |  |
| rooibos | 1 | 0 | 0.2 | 0 | each 240 |  |
| tea with milk | 8 | 0.4 | 0.9 | 0.4 | each 250 | Estimate: 30 ml milk |
| iced tea | 30 | 0 | 7.5 | 0 | each 330 | Estimate |
| full cream milk | 61 | 3.2 | 4.8 | 3.3 | each 250, 100 ml 103 |  |
| low fat milk | 50 | 3.3 | 4.8 | 2 | each 250, 100 ml 103 |  |
| skim milk | 34 | 3.4 | 5 | 0.1 | each 250, 100 ml 103 |  |
| chocolate milk | 83 | 3.2 | 10.3 | 3.4 | each 250, 100 ml 103 |  |
| milkshake | 112 | 3.9 | 17.9 | 3 | each 350 |  |
| smoothie | 65 | 0.9 | 15.1 | 0.1 | each 350 |  |
| orange juice | 45 | 0.7 | 10.4 | 0.2 | each 250, 100 ml 104 |  |
| apple juice | 46 | 0.1 | 11.3 | 0.1 | each 250, 100 ml 104 |  |
| juice | 46 | 0.4 | 11 | 0.1 | each 250, 100 ml 104 |  |
| coke | 42 | 0 | 10.6 | 0 | each 330, 100 ml 104 |  |
| coca cola | 42 | 0 | 10.6 | 0 | each 330, 100 ml 104 |  |
| cola | 42 | 0 | 10.6 | 0 | each 330, 100 ml 104 |  |
| cooldrink | 42 | 0 | 10.6 | 0 | each 330, 100 ml 104 |  |
| cool drink | 42 | 0 | 10.6 | 0 | each 330, 100 ml 104 |  |
| soft drink | 42 | 0 | 10.6 | 0 | each 330, 100 ml 104 |  |
| coke zero | 0 | 0 | 0 | 0 | each 330 |  |
| zero sugar coke | 0 | 0 | 0 | 0 | each 330 |  |
| coke light | 0 | 0 | 0 | 0 | each 330 |  |
| diet coke | 0 | 0 | 0 | 0 | each 330 |  |
| sprite | 40 | 0.1 | 10.1 | 0 | each 330, 100 ml 104 |  |
| sprite zero | 0 | 0 | 0 | 0 | each 330 |  |
| fanta | 48 | 0 | 12.3 | 0 | each 330, 100 ml 104 |  |
| cream soda | 51 | 0 | 13.3 | 0 | each 330, 100 ml 104 |  |
| ginger ale | 34 | 0 | 8.8 | 0 | each 200, 100 ml 104 |  |
| tonic water | 34 | 0 | 8.8 | 0 | each 200, 100 ml 104 |  |
| tonic | 34 | 0 | 8.8 | 0 | each 200, 100 ml 104 |  |
| energy drink | 43 | 0.5 | 10.2 | 0 | each 250, can 250, 100 ml 104 |  |
| red bull | 43 | 0.5 | 10.2 | 0 | each 250, can 250, 100 ml 104 |  |
| monster | 43 | 0.5 | 10.2 | 0 | each 500, can 500, 100 ml 104 | USDA energy drink |
| sports drink | 26 | 0 | 6.4 | 0 | each 500 |  |
| energade | 26 | 0 | 6.4 | 0 | each 500 | USDA sports drink |
| powerade | 26 | 0 | 6.4 | 0 | each 500 | USDA sports drink |
| cider | 56 | 0 | 5.9 | 0 | each 330, can 330, bottle 330 |  |
| savanna | 56 | 0 | 5.9 | 0 | each 330, bottle 330 | USDA hard cider |
| gin | 263 | 0 | 0 | 0 | each 25, 100 ml 95 |  |
| rum | 231 | 0 | 0 | 0 | each 25, 100 ml 95 |  |
| vodka | 231 | 0 | 0 | 0 | each 25, 100 ml 95 |  |
| brandy | 231 | 0 | 0 | 0 | each 25, 100 ml 95 |  |
| whisky | 250 | 0 | 0.1 | 0 | each 25, 100 ml 95 |  |
| whiskey | 250 | 0 | 0.1 | 0 | each 25, 100 ml 95 |  |
| gin and tonic | 52 | 0 | 7.8 | 0 | each 225 | Estimate: 25 ml gin, 200 ml tonic |
| whey protein | 390 | 78 | 8 | 6 | each 30, scoop 30 | Label |
| protein powder | 390 | 78 | 8 | 6 | each 30, scoop 30 | Label |
| protein shake | 50 | 8 | 3 | 1 | each 300 | Estimate |`);

// What a recipe weighs dry, or cooks off, is weighed cooked or drunk as it is at a meal, unless the text says raw or dry
export const AS_EATEN = table(`| rice | 130 | 2.7 | 28.2 | 0.3 | each 160, 100 ml 65 |  |
| white rice | 130 | 2.7 | 28.2 | 0.3 | each 160, 100 ml 65 |  |
| basmati rice | 130 | 2.7 | 28.2 | 0.3 | each 160, 100 ml 65 |  |
| brown rice | 123 | 2.7 | 25.6 | 1 | each 160, 100 ml 78 |  |
| arborio rice | 130 | 2.4 | 28.6 | 0.2 | each 160, 100 ml 75 |  |
| pasta | 158 | 5.8 | 30.9 | 0.9 | each 180, 100 ml 56 |  |
| spaghetti | 158 | 5.8 | 30.9 | 0.9 | each 180, 100 ml 56 |  |
| macaroni | 158 | 5.8 | 30.9 | 0.9 | each 180, 100 ml 56 |  |
| penne | 158 | 5.8 | 30.9 | 0.9 | each 180, 100 ml 45 |  |
| orzo | 158 | 5.8 | 30.9 | 0.9 | each 180, 100 ml 65 |  |
| noodle | 138 | 4.5 | 25.2 | 2.1 | each 180, packet 300, 100 ml 64 |  |
| egg noodle | 138 | 4.5 | 25.2 | 2.1 | each 180, 100 ml 64 |  |
| rice noodle | 108 | 1.8 | 24 | 0.2 | each 180, 100 ml 70 |  |
| couscous | 112 | 3.8 | 23.2 | 0.2 | each 160, 100 ml 63 |  |
| quinoa | 120 | 4.4 | 21.3 | 1.9 | each 180, 100 ml 74 |  |
| lentil | 116 | 9 | 20.1 | 0.4 | each 150, can 240, 100 ml 80 |  |
| beer | 43 | 0.5 | 3.6 | 0 | each 340, can 340, bottle 340, pint 500, 100 ml 101 |  |
| lager | 43 | 0.5 | 3.6 | 0 | each 340, can 340, bottle 340, pint 500, 100 ml 101 |  |
| castle | 43 | 0.5 | 3.6 | 0 | each 340, can 340, bottle 340, pint 500, 100 ml 101 |  |
| black label | 43 | 0.5 | 3.6 | 0 | each 340, can 340, bottle 340, pint 500, 100 ml 101 |  |
| heineken | 43 | 0.5 | 3.6 | 0 | each 340, can 340, bottle 340, pint 500, 100 ml 101 |  |
| windhoek | 43 | 0.5 | 3.6 | 0 | each 340, can 340, bottle 340, pint 500, 100 ml 101 |  |
| corona | 43 | 0.5 | 3.6 | 0 | each 340, can 340, bottle 340, pint 500, 100 ml 101 |  |
| light beer | 29 | 0.2 | 1.6 | 0 | each 340, can 340, bottle 340, 100 ml 101 |  |
| castle lite | 29 | 0.2 | 1.6 | 0 | each 340, can 340, bottle 340, 100 ml 101 | USDA light beer |
| red wine | 85 | 0.1 | 2.6 | 0 | each 150, glass 150, bottle 750 |  |
| white wine | 82 | 0.1 | 2.6 | 0 | each 150, glass 150, bottle 750 |  |
| wine | 84 | 0.1 | 2.6 | 0 | each 150, glass 150, bottle 750 |  |`);
