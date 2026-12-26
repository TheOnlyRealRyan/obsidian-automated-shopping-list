"""Wraps the exact copies of Dev/Scripts/recipe-lib in tools/vault-scripts/ into one module for the site: docs/vault-scripts.js.
Run it after copying a newer version of lib.js, filters.js, cooked.js or history.js from the vault."""
import pathlib
here = pathlib.Path(__file__).parent
out = '// Made by tools/vault_scripts.py from the vault\'s own scripts. Edit those, not this file.\n'
for name in ('lib', 'filters', 'cooked', 'history'):
    out += f"\nexport const {name} = (() => {{\n{(here / 'vault-scripts' / (name + '.js')).read_text(encoding='utf8')}\n}})();\n"
(here.parent / 'docs/vault-scripts.js').write_text(out, encoding='utf8')
