# Dinners

Recipe book and dinner planner on top of an Obsidian vault in Google Drive.
Live at https://theonlyrealryan.github.io/obsidian-automated-shopping-list/

The notes in Drive are the only store, so there is no database. A change in Obsidian shows on the site within about half a minute of reaching Drive. A change on the site is written to the note straight away.

| Site | Note in the vault |
| --- | --- |
| Dinner plan | the table in `Personal/Food/Lists/Dinner Plan.md` |
| Dinners in later and past weeks | the table in `Personal/Food/Lists/Dinner Weeks.md`, by date. Its `start` property is the date of the first day in Dinner Plan, which itself names only days. Dinner Plan holds one week, Monday to Sunday. When it is over, the site puts the new week in Dinner Plan, takes its rows out of this note, and keeps the old week here. `Cooked` is yes, no, or empty while nobody has said |
| Breakfasts, lunches, snacks and separate dinners that are planned | the table in `Personal/Food/Lists/Meal Plan.md`, one row for each meal with its date and who has it, made when first needed. Dinners that Ryan and Micaela share stay in the two notes above, which the vault's scripts, the phone widget and the calendar read |
| Recipes | `Personal/Food/Recipes/*.md`. New ones follow `Media/Templates/Template-Recipe.md` |
| Servings (as a multiplier), last made | `scale` and `last made` in the recipe's properties |
| Favourites and your own tags | `tags` in the recipe's properties. Ryan's favourites have the tag `favourite`, the others' are in `Dinner People` |
| Every date a recipe was cooked | the table in `Personal/Food/Lists/Cooking History.md`, one row per time. The Dinner Plan in Obsidian adds to the same table. A planned dinner is added by the site once its day is over (`settle` in `docs/missed.js`), and removing it from that day takes it out again |
| Where leftovers, takeaways and meals out came from, what was ordered, their cost and macros, and what Ryan had for breakfast, lunch, dinner, snacks and drinks | the table in `Personal/Food/Lists/Meals.md`, one row for a dinner and one for each food of the other meals, made when first needed. Macros are for one person, the cost is for everyone, and `~` before the kcal marks an estimate |
| What Micaela ate, for the macros only | `Personal/Food/Lists/Meals Micaela.md`, the same table, made with the first entry |
| Who shows the macros | "Macros" in `Personal/Food/Lists/Dinner People.md`, such as `Micaela: on`. Without a line they are on for Ryan and off for the others |
| Ryan's daily targets and weight | the two tables in `Personal/Food/Lists/Macro Goals.md`, made with the first one. The script sends this note only to a browser on Ryan's profile, and never to a guest. Micaela and Abby have `Macro Goals Micaela.md` and `Macro Goals Abby.md`, sent only to their own profiles |
| Scores, minutes and what to change next time | the columns "Rating" (`Ryan 4, Sam 5`), "Minutes" and "Next time" in that same table, made with the first value |
| Photos | added on a recipe's page, saved in `Media/Images` and linked at the top of the note. A replaced photo stays in the folder |
| Recipes saved as PDF | `Recipe PDFs` in My Drive, outside the vault, made with the first one. Saving a recipe again gives its file a new version |
| Ideas to try | the list under "To try" in `Personal/Food/Lists/Dinner ideas.md`, made with the first idea if the vault has no such note |
| What is in the kitchen (In my fridge) | the bullets in `Personal/Food/Lists/In the kitchen.md`, made with the first ingredient |
| Swipes, matches and the favourites of Micaela and Abby | `Personal/Food/Lists/Dinner People.md`, made when first needed |
| Abby's plan, shopping list, fridge, cooking history and meals | Notes ending in `Abby` in `Personal/Food/Lists`, made when first needed |
| Foods Ryan saved from a label, for the macros only | the table in `Personal/Food/Lists/My Foods.md`, made with the first food. Figures are per 100 g, per 100 ml or for one piece, in kcal |
| The macros of each ingredient, read only | `Personal/Food/Lists/Ingredient Macros.md` |
| Ticks on the shopping list | the "Shopping state" callout in `Personal/Food/Lists/Master Shopping List.md` |
| The planned meals on the shopping list | the "On the list" callout in the same note, one line per meal with what was already bought for it. The list on the site is empty until a week or a recipe is added. The list in Obsidian does not use this: it shows the dinners in Dinner Plan |
| Extra shopping items, and items moved to another shop section | the "Extra shopping items" and "Shop sections" callouts in the same note. Items in the kitchen note count as ticked on the site; one unticked there goes under "Needed anyway" until the next reset |

## Parts

- `docs/` is the site: plain HTML, CSS and JavaScript with no build step. GitHub Pages serves it from `master`.
- `docs/cook.js` is the cooking view with its timers. `docs/aisles.js` decides where in the shop an item is; an item can be moved on the site, which is remembered in the vault. `docs/shop.js` reads and writes the shopping note: the meals on the list, the extra items, the moved ones and the kitchen. `docs/shopping.js` is the page.
- `backend/` is a Google Apps Script that runs in the vault owner's Google account. The site talks only to that, and it answers only after signing in. It can reach the Recipes folder and the notes above from the Lists folder, nothing else in Drive except adding photos to `Media/Images` and PDFs to `Recipe PDFs`. For a recipe from a link it also reads that web page.
- `docs/suggest.js` is Auto suggest, which picks dinners for the empty days. `docs/weights.js` holds the points it goes by: every option adds to a dinner's chances and none of them filters, and the week is judged as a whole, with an average protein goal. All options are on each time it opens. `docs/reasons.js` puts the points in words, behind one icon a dinner. `docs/fits.js` is What fits tonight on the Macros tab, and `docs/value.js` is Best value in Analytics, the protein a dinner gives per rand.
- `docs/roulette.js` is the wheel, with a high-protein, a light and a comfort-food version (a tag `comfort` puts a recipe on that one; its thump and fanfare are made in `docs/sounds.js`), and `docs/check.js` is the Recipe check in Analytics, which lists recipes with no season, time, servings or ingredients. Recipes tagged `drink`, `dessert`, `side` or `spice` are never offered as a dinner.
- `docs/servings.js` sets for how many people a recipe is shown, on its page, in the plan and in the Convert window. `scale` in the note stays a multiplier of the recipe as written. A dinner without one is shown for 2 people, and planning it writes that `scale` to the note, so the shopping list in Obsidian has the same amounts. Cakes, sides, drinks and recipes that count in pieces start as written. `docs/units.js` shows the amounts in metric or US units, remembered per recipe on the device; nothing else uses them.
- `docs/costs.js` estimates what a recipe costs, per dinner and per week, from the prices in `docs/prices.js`. Change a price there and every estimate follows. A `cost` in a recipe such as `R180` wins over the estimate; one starting with `~` is an estimate kept for Obsidian.
- `docs/macros.js` shows a recipe's macros per serving, worked out from its ingredients. The values per 100 g are in the vault note `Personal/Food/Lists/Ingredient Macros.md`; `docs/macro-list.js` is a copy of it for when the script does not send the note. The sums are in the vault's own `macros.js`. In a recipe, `kcal`, `protein`, `carbs` and `fat` hold the result for Obsidian; they win over the estimate when `macros` is anything but `estimated ...`.
- `docs/import.js` finds the recipe in a web page and fills in the form. `docs/photo.js` makes a photo smaller and saves it. `docs/remove.js` deletes a recipe from its edit page: the note goes to the trash of Google Drive.
- `docs/export.js` is the Export window of a recipe: a preview, and saving, sending or copying it. `docs/pdf.js` lays the pages out and writes the PDF, without a library; the preview is drawn from the same layout. A phone sends the file through its own share sheet. On a computer Gmail opens with the recipe as text and the PDF in the downloads, because a page cannot attach a file.
- `docs/pictures.js` keeps the recipes' photos in the browser and fetches the missing ones in the background after a sync.
- `docs/peek.js` is the floating card with a recipe's photo and main facts. Anything with `data-peek="recipe name"` gets it; the roulette, Auto suggest and the recipes beside the plan use it.
- `docs/analytics.js` is the Analytics tab. It reads the cooking history and the recipes' properties. `docs/charts.js` draws its charts, without a library.
- `docs/welcome.js` is the list of names on the sign-in screen, and the welcome, with the little chef of `docs/chef.js`, that shows while the notes and a small copy of every photo arrive.
- `docs/profile.js` is who uses the device: the names on the sign-in screen, the menu under the person icon, and what a guest may not do. Ryan, Micaela and Abby share one password, so their names are not proof of who someone is. Guest has another password and gets a key with which the script only answers requests that read.
- Abby has their own plan: notes such as `Dinner Plan Abby` stand in for the shared ones (`OWN` in `docs/store.js`). That goes for the plan, the shopping list, the fridge, the cooking history, the meals and the portions. Recipes and ideas are shared.
- `docs/match.js` is Swipe to match. Only Ryan and Micaela see it. A dinner that both say yes to is a match: a window celebrates it on each device and offers to plan it on a free day or later. A swipe counts for two weeks. `docs/people.js` reads and writes the note.
- `docs/journal.js` has the one window for a cook, which adds or changes its date, score, note and minutes. It opens after cooking, from a recipe's page and from Analytics; a date that is already in the history is changed, not added twice. It also runs the cooking clock, shows On this day, and adds the Monthly report and Badges sections to Analytics. `docs/cooks.js` does the counting for it and `docs/story.js` draws the report as pictures. Badges and stamps are worked out from the history each time, so nothing else is stored.
- `tools/vault-scripts/` holds exact copies of `Dev/Scripts/recipe-lib` in the vault. After changing one there, copy it here and run `python3 tools/vault_scripts.py`, which makes `docs/vault-scripts.js` and, from the note `Ingredient Macros.md` kept there, `docs/macro-list.js`.
- `docs/mealplan.js` is the week on the Meal plan page and Add to meal plan. A dinner is for Ryan and Micaela together unless it is made a separate one; other meals are for one person unless they are shared. Abby sees only their own meals, and can join a dinner of the other two: the row then says `Same as Ryan and Micaela` and follows whatever they have. `week()` gives the shopping list every meal of a week.
- `docs/dates.js` gives the plan its dates and reads the other weeks.
- `docs/meals.js` is the details form of a dinner without a recipe, and gives every meal eaten to the tracker; `docs/mealnote.js` reads and writes the note. `docs/eating.js` is the Macros tab: breakfast, lunch, dinner, snacks and drinks as separate foods, My foods, and weighing a share of a dish. `docs/intake.js` turns what is typed into foods with their grams and kcal, first from `My Foods` (`docs/foodnote.js`), then recipes, earlier entries with typed figures, the vault's ingredient list and `docs/everyday.js`. That last list holds everyday foods for the macros only: they are not recipes and never show where a dinner is picked. Rice and pasta at a meal count as cooked unless the text says raw. `docs/drinks.js` is its Drinks tab: a coffee and a tea made like the last one (milk and sugar are in the row's details), and a list of drinks from earlier rows, `My Foods`, recipes tagged `drink` and `docs/everyday.js`. `docs/energy.js` is the energy box, which takes kJ and keeps kcal. None of it counts as cooked. Its dinner starts from the dinner plan, and a change there is a `My dinner` row that counts only in that person's macros. Breakfast, lunch and snacks of the meal plan show there by themselves, for each person who has them, and count from the day itself. Nothing is written for them until one is changed; that row then says `Meal plan: Oats` under From, so that the plan's own no longer shows. The same food logged by hand also takes its place.
- `Enable macros` in the menu under the person icon shows or hides everything about macros for one person: the Macros tab, the figures on recipes and in the plan, the sorting, the protein options of Auto suggest and the roulette, and Macros and Best value in Analytics. Nothing that was logged is lost. Guests see no macros. That hides them on the site, it does not protect them, as the profiles share a password.
- `docs/pastlog.js` is the History section of Analytics: every dinner by date, with Remove, which also corrects `last made` in the recipe.
- `docs/tracker.js` is the Macros section of Analytics, with its sums in `docs/tally.js`. A day in Day by day opens its food in a window (`openDay` in `docs/eating.js`), where every meal can be changed. Recipes count with the macros they have now.
- `docs/goals.js` has Ryan's daily targets: the rings on the Macros tab, for the day that is chosen there, with the calories over the target in red, the protein streak, the weekly title, the weight, and the macros in the monthly report. `docs/goalnote.js` reads and writes the note, `docs/goalsums.js` does the sums. Averages count complete days only: breakfast, lunch and dinner all have macros, or were marked as skipped.
- `backend/Calendar.gs` puts the coming dinners in a Google Calendar called Dinners, with reminders to start cooking and to defrost. It runs every ten minutes. The settings are on the site under the status button, kept as properties of `Dinner Weeks`.
- `docs/config.js` holds the address of the script, so every device uses the same one and only asks for a name and the password.
- `docs/sw.js` keeps a copy of the site's files in the browser, so it opens without a signal. With a signal the newest version always comes first. It follows the stamps in `index.html`, so a release needs no change to it.
- `docs/testdb.js` stands in for Drive when `DRIVE_URL` is empty. It starts from `docs/copy.json`, an encrypted copy of the vault made with `tools/make_copy.py`, and keeps its changes in the browser. They never reach the vault.
- `Food/` and `Media/` are an old copy of the vault. The site does not use them.

This repository is public. Keep passwords, folder IDs and email addresses out of it; they belong in the installed copy of the script.

## Connect Google Drive

1. Open [Apps Script](https://script.google.com), make a project, paste in `backend/Code.gs` and, after turning on "Show appsscript.json" in Project Settings, `backend/appsscript.json`.
2. Fill in `CONFIG` in that copy: the three folder IDs (the last part of each folder's address in Drive) and `FIRST_PASSWORD`, made with
   `python3 -c "import hashlib,base64,getpass,secrets;s=secrets.token_hex(8);print(s+':'+base64.b64encode(hashlib.sha256((s+getpass.getpass()).encode()).digest()).decode())"`
3. Run `test` once and allow access. The log should list the number of recipes.
   For the calendar, add `backend/Calendar.gs` as a second file called Calendar, run `startCalendar` once and allow access.
4. Deploy, New deployment, Web app, run as you, access for anyone. "Anyone" is what lets the site reach it; the script itself asks for the password.
5. Put the address in `DRIVE_URL` in `docs/config.js`, delete `docs/copy.json`, and push. To try it in one browser first, paste it under the status at the top right of the site.

After changing the script, use Manage deployments and a new version, so the address stays the same. Until a version that knows the cooking history and the kitchen list is deployed, changes to those wait in the browser and everything else saves as usual.

## When both sides change

Each change is applied to the newest version of the note, so edits to different parts are both kept. If the same day was planned in both places, Obsidian's choice stays and the site says so. Changes made offline wait in the browser.

## Before every push

Run `python3 tools/stamp.py`, so that browsers load all files of a release together. A test checks it.

## Tests

`node --test tests/*.test.mjs` runs the site's sync code and the real `Code.gs` against a pretend Drive. Add `VAULT=/path/to/Recipes` to check that every recipe survives being opened and saved.

The font is Schibsted Grotesk, under the SIL Open Font License (`docs/font-licence.txt`).
