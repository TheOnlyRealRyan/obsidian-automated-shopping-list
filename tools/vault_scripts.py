"""Wraps the exact copies of Dev/Scripts/recipe-lib in tools/vault-scripts/ into one module for the site: docs/vault-scripts.js.
Run it after copying a newer version of lib.js, filters.js, cooked.js, history.js or macros.js from the vault.
The note "Ingredient Macros.md" next to them becomes docs/macro-list.js: what the site uses until it has read the vault's own copy."""
import json, pathlib
here = pathlib.Path(__file__).parent
out = '// Made by tools/vault_scripts.py from the vault\'s own scripts. Edit those, not this file.\n'
for name in ('lib', 'filters', 'cooked', 'history', 'macros'):
    out += f"\nexport const {name} = (() => {{\n{(here / 'vault-scripts' / (name + '.js')).read_text(encoding='utf8')}\n}})();\n"
(here.parent / 'docs/vault-scripts.js').write_text(out, encoding='utf8', newline='\n')

note = (here / 'vault-scripts/Ingredient Macros.md').read_text(encoding='utf8')
(here.parent / 'docs/macro-list.js').write_text('// Made by tools/vault_scripts.py from the note Ingredient Macros. The copy in the vault wins over this one.\nexport const MACRO_LIST = ' + json.dumps(note, ensure_ascii=False).replace('\\n', '\\n\\\n') + ';\n', encoding='utf8', newline='\n')
