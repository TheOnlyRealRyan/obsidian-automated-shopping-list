# Current Shopping List
---
# Full List

```dataviewjs
const recipePages = dv.pages('"Personal/Recipes"');
const shoppingPages = dv.pages('"Personal/Shopping List"');

for (let page of recipePages) { let tasks = page.file.tasks.where(t => t.section.subpath == "Shopping List"); if (tasks.length > 0) { dv.taskList(tasks); } } for (let page of shoppingPages) { let tasks = page.file.tasks; if (tasks.length > 0) { dv.taskList(tasks); } }
```
```dataviewjs
// 1. Point directly to your Dinner Plan note path
const dinnerPlanPath = "Personal/Food/Lists/Dinner Plan.md";
const tFile = app.vault.getAbstractFileByPath(dinnerPlanPath);

if (!tFile) {
    dv.paragraph(`Error: Could not find the file at "${dinnerPlanPath}". Please check your folder structure and spelling.`);
} else {
    // Read the raw markdown content of the Dinner Plan file
    const fileContent = await app.vault.read(tFile);
    
    // Regex to find all internal wikilinks [[Like This]] inside your table
    const linkRegex = /(?<!\!\[\[)\[\[([^\]\|]+)(?:\|[^\]]+)?\]\]/g;
    let match;
    const recipeTitles = [];

    while ((match = linkRegex.exec(fileContent)) !== null) {
        recipeTitles.push(match[1].trim());
    }

    // Remove duplicates in case a recipe is planned twice
    const uniqueRecipes = [...new Set(recipeTitles)];

    if (uniqueRecipes.length === 0) {
        dv.paragraph("No recipes found in your Dinner Plan table.");
    } else {
        let targetTasks = [];

        // 2. Loop over the found recipe pages
        for (const title of uniqueRecipes) {
            const page = dv.page(title);
            if (!page) continue;

            // Fetch all actual task items from that recipe note
            const pageTasks = page.file.tasks;
            if (!pageTasks || pageTasks.length === 0) continue;

            // Filter tasks to ONLY include unchecked ones under "#### Shopping List"
            const shoppingListTasks = pageTasks.filter(t => {
                const isUnchecked = !t.completed;
                const isInShoppingList = t.section.subpath === "Shopping List";
                return isUnchecked && isInShoppingList;
            });

            if (shoppingListTasks.length > 0) {
                targetTasks.push(...shoppingListTasks);
            }
        }

        // 3. Render the interactive task list
        if (targetTasks.length > 0) {
            dv.header(3, "Interactive Master Shopping List");
            
            // This renders real, clickable Obsidian checkboxes tied directly back to the original notes
            dv.taskList(targetTasks, false); 
        } else {
            dv.paragraph("No unchecked shopping list items found in the planned recipes.");
        }
    }
}
```