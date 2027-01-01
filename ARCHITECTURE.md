# Dinners architecture

Dinners is a static web app with a Google Apps Script backend. The browser handles planning, shopping calculations and editing. The shared record is an Obsidian vault in Google Drive. Both the website and Obsidian can change the same Markdown files.

> Since 1 January 2027 the shared record is a Cloudflare D1 database behind the Worker in `backend/cloudflare`, and the site no longer syncs with Google Drive or Obsidian. The data is still one Markdown note per recipe or list, and the browser side described here is the same. Read Worker for Code.gs, database for Drive, and CloudCalendar.gs for the calendar job. The Worker saves both week files in one transaction, so there is no rollover journal any more. See the README.

## Runtime

```mermaid
flowchart TD
  Pages[GitHub Pages / docs] -->|HTML, CSS, JS| Browser[Browser]
  Browser <--> Cache[Service worker cache for app files]
  Browser <--> Store[Store with localStorage or IndexedDB]
  Store <-->|POST requests and versioned responses| API[Apps Script / Code.gs]
  API <-->|Read and write| Drive[Drive vault]
  Drive <--> Obsidian[Obsidian via file sync]
  Drive -->|Plan notes every 10 minutes| Job[Apps Script / Calendar.gs]
  Job --> Calendar[Google Calendar]
```

The diagram shows the live configuration. With an empty DRIVE_URL, [testdb.js](docs/testdb.js) uses a local encrypted snapshot and keeps changes in the browser. The repository's Food and Media directories are not the live site’s database.

## Follow a dinner edit

1. [app.js](docs/app.js) connects the interface to the store and refreshes the view when state changes. [vault.js](docs/vault.js) translates between Markdown and application data. [vault-scripts.js](docs/vault-scripts.js) shares calculations with Obsidian so quantities agree across clients.
2. [store.js](docs/store.js) uses [persistence.js](docs/persistence.js) for localStorage or opt-in IndexedDB with a synchronous recovery journal. The view applies those operations immediately. An offline edit can therefore appear before Drive has accepted it. Signing out keeps pending edits for the same profile and removes the session key. Local backups are independent of the cache setting.
3. [Code.gs](backend/Code.gs) runs under the vault owner's account. It checks access and limits which notes the client can address. For an existing note, it compares the submitted version with the Drive checksum before writing. If they differ, the store receives the current text and retries the operations against it. A conflicting recipe deletion requires a fresh user decision.
4. The visible browser polls every 30 seconds while active and backs off when idle or offline. A manifest fingerprint skips unchanged file lists. Changed polls send known versions to fetch only modified bodies. Changes made in Obsidian become visible after they reach Drive and a pull succeeds.
5. When configured, [Calendar.gs](backend/Calendar.gs) independently reads the shared plan and updates upcoming events it manages. A calendar entry can lag behind a successful save. Calendar edits do not feed back into the plan.

## Data boundaries

| Concern | Where it lives |
| --- | --- |
| Current shared dinners | Dinner Plan.md holds a Monday-to-Sunday table. Dinner Weeks.md supplies its start date and stores past and future weeks. The client computes rollover and Apps Script checks both versions, journals the update and pauses Calendar until the pair is consistent. |
| Individual meals | Meal Plan.md records dated meals by person, and the sides and desserts of a dinner, separate from the shared dinners consumed by Calendar. |
| Recipes and nutrition | Ryan and Micaela share the Recipes folder. Abby and Leandre have a folder each, with the kinds `recipe-abby` and `recipe-leandre`, and sharing copies a note between them. Recipe notes hold ingredients, scaling and overrides. Ingredient Macros.md supplies nutrition data. [macros.js](docs/macros.js) and [costs.js](docs/costs.js) calculate values in the browser. |
| Photos, exports and imports | Code.gs handles Drive images, PDF storage and fetching recipe pages. The browser handles recipe extraction and PDF layout. |
| App availability | [sw.js](docs/sw.js) caches complete releases separately from note data. [offline.js](docs/offline.js) offers updates to open pages. |

## Maintenance and verification

- **Changing a note format** affects the browser parser, Obsidian scripts and any direct readers such as Calendar. Check round trips in [vault.test.mjs](tests/vault.test.mjs). A successful single-note version check alone cannot guarantee consistency across both week files.
- **Changing sync** requires checking both sides of the request. [sync.test.mjs](tests/sync.test.mjs) exercises the store and backend against simulated Drive. Conflicting recipe editor fields wait for a decision. Other operations have their own merge rules.
- **Releasing** involves separate static and Apps Script deployments. Deploy the Apps Script changes first. Run `python tools/release.py` and `python tools/browser_check.py` from this directory. See the [README](README.md) for deployment, vault script generation and optional real-recipe checks.

This overview describes the working tree. It does not verify the deployed script, Drive permissions or active calendar trigger.
