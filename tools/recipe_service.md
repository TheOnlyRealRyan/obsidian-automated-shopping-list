# Dinners recipe reader for Windows

The Add recipe form tries this optional helper for Allrecipes links. Other links use Google Apps Script. If the helper is missing or the browser blocks local connections, the form tries Apps Script and still offers saved files.

Run tools/install_reader.ps1 with Python 3.10+ on PATH, or run python tools/recipe_service.py manually for the current session. The installer copies the two Python files to %LOCALAPPDATA%\Dinners\RecipeReader and creates a Dinners Recipe Reader shortcut in the current user's Startup folder. No administrator rights or third-party libraries are needed.

In Dinners, paste a public Allrecipes recipe link and click Fill in. The browser may ask for local network access on first use. Only allow access on the intended Dinners site. The reader listens on 127.0.0.1 port 47831. It accepts JSON requests from https://theonlyrealryan.github.io, including other projects on that same origin. It sends only validated HTTPS recipe paths to Allrecipes, checks redirects and stores no recipe files. It cannot serve phones or other computers.

To stop automatic startup, remove the Dinners Recipe Reader shortcut from shell:startup. To stop the running copy, sign out or end the pythonw.exe process whose command line points to Dinners\RecipeReader\recipe_service.py. Stop it before reinstalling. The files under that RecipeReader directory can then be removed.
