
| Day | Dinner                                       |
| --- | -------------------------------------------- |
| Sat |                                              |
| Sun | [[Meatballs Sub]]                            |
| Mon | [[Garlic Butter Chicken Orzo]]               |
| Tue | Casey                                        |
| Wed | Birthday                                     |
| Thu | [[Honey Garlic Chicken]]  with roast veggies |
| Fri | [[Tomato Feta Pasta]]                        |
| Sat |                                              |
| Sun |                                              |

```dataviewjs

```
---
# Master list
```dataviewjs
//Optimised Version
// 1. Get the current page path
const currentFilePath = dv.current().file.path;

// Grab the pre-indexed outlinks from the current page cache (Instant RAM look-up)
const currentFileCache = dv.page(currentFilePath);
const outlinks = currentFileCache?.file?.outlinks;

if (!outlinks || outlinks.length === 0) {
    dv.paragraph("No recipes found in the table above.");
} else {
    // Extract titles, ignore duplicates, and filter out image links/non-existent pages
    const uniqueRecipes = [...new Set(outlinks.map(link => link.path))];

    // Render the main section header once
    dv.header(3, "Interactive Master Shopping List");
    let totalTasksFound = 0;

    // 2. Loop over the found recipe pages
    for (const recipePath of uniqueRecipes) {
        const page = dv.page(recipePath);
        if (!page) continue;

        // Fetch tasks using Dataview's internal metadata cache instead of scanning text files
        const pageTasks = page.file.tasks;
        if (!pageTasks || pageTasks.length === 0) continue;

        // Filter tasks to ONLY look at the "Shopping List" header section
        const shoppingListTasks = pageTasks.filter(t => t.section.subpath === "Shopping List");

        // 3. Segment by page: If this page has tasks, render the heading and its checklist
        if (shoppingListTasks.length > 0) {
            totalTasksFound += shoppingListTasks.length;
            
            // Render the recipe note's heading link
            dv.header(4, page.file.link);
            
            // Render the interactive tasks specifically for this page
            dv.taskList(shoppingListTasks, false); 
        }
    }

    // Fallback if the recipes were found, but none contained shopping list items
    if (totalTasksFound === 0) {
        dv.paragraph("No shopping list items found in the planned recipes.");
    }
}
```