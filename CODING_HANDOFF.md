# Dinners | Coding assistant handoff

Snapshot taken 30 December 2026. This brief consolidates all eight earlier Codex threads in the Meal Plan Website project, including overlapping releases. It is portable and contains no login credentials or vault exports.

## Start here

**Since 1 January 2027 the site runs on `backend/cloudflare` and no longer syncs with Google Drive or Obsidian. See "The server" in the README. Where this file speaks of Drive, Obsidian or Code.gs, it describes the time before.**

Dinners is a household meal planner, recipe book, shopping list and nutrition tracker. Both Obsidian and the offline-capable website edit the same Markdown notes in Google Drive. Preserve that two-way workflow. The architecture review recommended incremental reliability improvements at household scale. A database migration or framework rewrite would add complexity and require a new way to reconcile Obsidian edits.

- [Repository](https://github.com/TheOnlyRealRyan/obsidian-automated-shopping-list) · [Live site](https://theonlyrealryan.github.io/obsidian-automated-shopping-list/) · [Verified source snapshot](https://github.com/TheOnlyRealRyan/obsidian-automated-shopping-list/tree/58ddb25619e6c0fe2eb7dcae14579242f97cb027)
- At the original review, remote `master` was `58ddb25`. The last release thread verified the merged scanner live. I independently checked GitHub HEAD and ran `python tools/release.py --check` on an isolated archive of that commit. **488 passed, 0 failed, 2 skipped.** Live checks below are historical thread results.
- **Local workspace trap.** The outer Meal Plan Website folder is an uncommitted Git repository containing experiments, fixtures, logs and worktrees. The actual repo is under `site/`. Its local `master` was at `8cf2705`, 17 commits behind the publication base, with extensive tracked and untracked changes. Some duplicate shipped features. Its barcode code lacks the integrated South African fallback. Do not reset, clean, blindly pull, stage everything or publish that tree. Preserve it for comparison.

For a new task, start from current upstream in a fresh clone. In this existing workspace, an alternative is to run the following from the outer folder, choosing a unique branch and directory.

```sh
git -C site status --short --branch
git -C site fetch origin
git -C site worktree add -b next-task ../dinners-next origin/master
cd dinners-next
git log -1 --oneline
python tools/release.py --check
```

Read `ARCHITECTURE.md` and `README.md` in the fresh checkout. Compare any relevant local edits individually, including untracked files. The other release and rollback directories are historical snapshots. The outer `PERFORMANCE.md` is useful benchmark history and does not travel with a GitHub clone.

## Changes since the original review

The publication base is [1df8b8a](https://github.com/TheOnlyRealRyan/obsidian-automated-shopping-list/compare/58ddb25...1df8b8a). These seven subsequent commits were checked in Git history. The test counts above apply to the earlier snapshot.

- Barcode lookup can derive one missing macro from energy and the other values, labels that calculation in the source and avoids waiting for retailer requests when this completes the profile.
- A new independent profile and multi-select dietary preferences were added. See `docs/diet.js` and `docs/preferences.js`. Confirmed rule matches can exclude suggestions, dislikes lower scores and uncertain allergens are flagged. Ingredient-name matching cannot establish that a dish is safe.
- Personal swaps support Undo and leave the shared recipe, cost and macros unchanged. Shopping replaces an ingredient only when everyone sharing the list chose the same substitute. Otherwise it annotates the item.
- Recipe lists on the Recipes page and beside the plan now offer three photo sizes.

## Where to work

| Area | Files and behavior |
| --- | --- |
| Frontend | GitHub Pages serves plain HTML, CSS and JavaScript modules from `master/docs`. Start with `docs/index.html`, `app.js`, `style.css`, `config.js` and `sw.js`. No bundler. An empty `DRIVE_URL` selects the local test path in `testdb.js`. |
| Data | `docs/vault.js` translates Markdown. `store.js` applies edits immediately, queues operations and synchronizes. `persistence.js` manages browser storage. `backend/Code.gs` checks access, note permissions and Drive versions. Repository copies under `Food/` and `Media/` are not live data. |
| Planning | `dates.js`, `week.js`, `mealplan.js`, `missed.js`. Under `Personal/Food/Lists/`, Dinner Plan.md holds the shared Monday–Sunday table. Dinner Weeks.md supplies its start date and other weeks. Meal Plan.md holds dated personal meals. Preserve the two shared notes for Obsidian, the widget and Calendar. |
| Recipes and shopping | `Personal/Food/Recipes/*.md` holds recipes. Preserve frontmatter, links, handwritten content and the `scale` multiplier. `shop.js`, `shopping.js` and `aisles.js` manage shopping state and categories. The website uses explicitly added meals, while Obsidian uses planned dinners. |
| Nutrition | `eating.js`, `drinks.js`, `intake.js`, `mealnote.js`, `macros.js`. Keep planned and actually logged meals from double counting. Respect manual macro overrides, serving basis, per-person logs and shared costs. Keep separate-profile notes separate. |
| Import and scanning | `import.js`, `photo.js`, `scan.js`, `ocr/`, `barcode.js`, `sa-food.js`. See also `tools/recipe_service.md`. |

### Access and recovery rules

- Members share a password and choose a profile. A separate guest password yields read-only access. Apps Script returns a persistent role key stored by the browser. Google authorization stays on the owner-run backend. Profile selection and hidden UI are weak privacy boundaries. Individual credentials and narrower guest responses were recommendations only. Use a private user sign-in for live checks. Keep keys, passwords, backups and personal notes out of logs and commits.
- A visible client polls every 30 seconds, then 90 seconds after two idle minutes and five minutes after ten. Hidden tabs pause. Reconnection or returning triggers a check. Manifest fingerprints and known versions reduce reads. A stale write gets current text for replay. Same-field recipe conflicts need a choice. Drive wins competing dinner assignments. External Obsidian edits can still race final writes.
- Week rollover journals the pair in Apps Script's `ROLL` property. The next member sync can finish interrupted work. The one-way Calendar job skips incomplete rollovers. If recovery conflicts, copy both notes and the journal, compare Drive history and reconcile the pair before clearing anything.
- **localStorage remains the default.** IndexedDB is optional per browser through Sync and settings. Verify pending edits before and after migration or rollback. Failed rollback leaves IndexedDB enabled. Sign-out preserves unsent operations for the same profile. Clearing site storage destroys local recovery data. Up to 60 pre-change note versions per profile live in IndexedDB independently of cache choice. These unencrypted local backups cover this browser's writes only.

## Work shipped across the threads

**Performance and Chrome access** · `79070ae` → `52d279b` → `22c88de` → `8cf2705`. The Chrome coordination thread enabled signed-in baseline measurements. Changes overlapped cached photo reads, bounded full-size photo retention, avoided unnecessary vault rewrites and renders, reduced unchanged sync writes and deferred weekly statistics until expanded.

| Final local comparison | Before | After |
| --- | ---: | ---: |
| Warm startup | 209 ms | 191 ms |
| Unchanged sync | 8.41 ms | 2.44 ms |
| Cached thumbnails | 150 ms | 100 ms |
| Offline startup | 105 ms | 97 ms |
| Retained photo data in stress test | 20 MiB | 3 MiB |

Cold startup worsened by 9 ms. Startup varied across runs. The earlier signed-in live medians were 409 ms to see the plan, 495 ms for all 24 plan images, 341 ms for 52 recipe images after navigation and 2.07 s to finish sync. No comparable signed-in post-release measurements were completed. Offline upgrade and rollback passed. Historical rollback `97bf52c` restores `d6e9d5b` from the performance era. Applying that snapshot today would lose later work.

**Architecture overview and independent review** · `89e1755`. Shipped recoverable rollover, conflict choices, optional IndexedDB and rollback, pending edits across sign-out, backup restoration, sync history, adaptive polling, incremental sync, controlled test dates and automated release checks. The sync thread confirmed Apps Script v19. Later commits changed Code.gs, so verify the deployed version before assuming parity. Pages and two live Drive syncs passed. Failure injection used simulated Drive. Storage migration and rollback used isolated Chrome.

**Recipe import** · `34b4a77`, `f03b7da`, `d31bb64`, `e9ef1dc`. Allrecipes blocked the upstream fetch before parsing. Retrying Apps Script alone still produced HTTP 402. The form now tries an optional Python reader for Allrecipes on this Windows PC, then falls back to Apps Script and saved HTML/JSON. The loopback reader at `127.0.0.1:47831` starts at Windows sign-in. Browser local-network permission covers the GitHub Pages origin. Other devices cannot use this reader.

The form has one source field, a separate saved-copy button, searchable cuisine with custom entries, editable inferred type, dish photo preview/removal/replacement and free on-device OCR. Live OCR and saved-copy photos passed. The update to the installed reader awaited restart at last report. **Automatic URL-to-photo import remains unverified.** Use [Creamy Garlic Pasta](https://www.allrecipes.com/recipe/269500/creamy-garlic-pasta/) as the fixture. Expect 10 ingredients, 4 steps, 30 minutes and 4 servings. Check the preview without saving to the household vault.

**Macros and drinks** · `aaae128`, `c932964`. New drink includes barcode scanning. Keep names prominent, serving sizes visible and calories right-aligned. Coffee and tea pencil controls edit quantity, volume, milk and sugar. Group matching cups only and total their calories. Preserve meal totals without repeating every macro on every row. Mobile and desktop layouts were checked.

**Barcode completeness across two threads** · `80e9d41`, `76bdeec`, merged in `58ddb25`. A product name alone is insufficient. Continue looking for kcal, protein, carbohydrate and fat individually. Distinguish known zero from missing, retain reliable values, normalize compatible serving units and ask before using another pack or a name-only match. Leave unresolved values visible for label entry.

Sources include Open Food Facts variants, USDA FoodData Central labels, saved foods, ingredient data and supported South African retailer/manufacturer pages. Examples include Woolworths, Clover, Bokomo, Jungle Oats, Faithful to Nature and Knysna Health. Checkers and Pick n Pay were unreliable. Live manual-entry tests covered milk and oats. Jungle Oats `6001275100864` previously exercised alternate-pack confirmation. External results can change. Physical camera capture remains untested.

## Verification and next work

1. Prioritize the user's next request. If continuing verification, check the running reader version and test Allrecipes URL plus photo after sign-in. Then test a real phone camera, exact and alternative packs, incomplete labels and cancellation. Avoid saving test records to production.
2. Repeat signed-in warm, offline and photo measurements under equivalent conditions. Record medians, sample counts and regressions in the performance log. Avoid clearing a live profile to simulate cold startup.
3. Run Python 3.10+ and Node 24. Use `python tools/release.py --check` for generated files, stamps, syntax and tests. Run `python tools/browser_check.py` for the separate isolated Chrome smoke check. Optional `VAULT` points at the Recipes directory. Prior real-vault checks reported aisle coverage below 97% and an Arayes round-trip issue. Reproduce on a safe copy before editing any data. The old date-sensitive suggestion failure was addressed with controlled dates.
4. For release preparation, update shared sources in `tools/vault-scripts/` consistently with Obsidian, run `python tools/vault_scripts.py` if needed, then `python tools/release.py` to refresh stamps and test. Review the diff. GitHub Actions runs checks on pushes and PRs. Pages and Apps Script deploy separately. The optional Windows reader also has its own update lifecycle. Verify the actual served version and affected flow after any authorized deployment.

The user consistently requested thorough investigation, compact mobile UI, free or local options where practical, measurable improvements, offline safety, reversible changes and explicit confirmation of what was pushed and verified. Distinguish local checks, GitHub commits, live deployment and real-device testing in progress reports. Previous deployment requests applied to those tasks.
