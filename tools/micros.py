"""Makes docs/micro-list.js, the vitamins and minerals per 100 g of every row of the ingredient lists.

  python tools/micros.py USDA.sql3      a SQLite copy of USDA's Standard Reference 28, such as github.com/alyssaq/usda-sqlite

tools/micro-foods.json says which USDA food each row stands for: a number, or a mix as [[food, share], ...] for a dish without
one of its own. "raw" has the rows of Ingredient Macros and EVERYDAY, "eaten" those of AS_EATEN in docs/everyday.js."""
import json, pathlib, sqlite3, sys

root = pathlib.Path(__file__).resolve().parents[1]
# in the order of MICROS in docs/micros.js
IDS = [404, 405, 406, 410, 415, 418, 421, 435, 320, 401, 328, 323, 430, 301, 312, 303, 304, 315, 305, 306, 317, 307, 309]

db = sqlite3.connect(sys.argv[1])
known = {}
for food, nutrient, amount in db.execute('select food_id, nutrient_id, amount from nutrition'):
    known.setdefault(food, {})[nutrient] = amount
maps = json.loads((root / 'tools/micro-foods.json').read_text(encoding='utf8'))

def values(food):
    """The figures of one food or mix. None where USDA has no figure for more than a third of it."""
    if isinstance(food, str):
        return values(maps['raw'][food])
    if isinstance(food, int):
        return [known[food].get(n) for n in IDS]
    parts, whole = [(values(f), share) for f, share in food], sum(share for _, share in food)
    return [None if sum(s for v, s in parts if v[i] is None) > whole / 3 else sum((v[i] or 0) * s for v, s in parts) for i in range(len(IDS))]

def short(n):
    return '' if n is None else f'{float(f"{n:.3g}"):.10f}'.rstrip('0').rstrip('.') or '0'

lines, seen, names = [], {}, {}
for group, foods in maps.items():
    names[group] = {}
    for name, food in foods.items():
        line = ','.join(short(n) for n in values(food))
        if line not in seen:
            seen[line] = len(lines)
            lines.append(line)
        names[group].setdefault(seen[line], []).append(name)
block = lambda g: '`' + '\n'.join('|'.join([str(i), *n]) for i, n in names[g].items()) + '`'
(root / 'docs/micro-list.js').write_text(
    '// Made by tools/micros.py from USDA Standard Reference 28. Vitamins and minerals per 100 g, in the order of MICROS in micros.js.\n'
    '// An empty figure is one that USDA does not have. RAW and EATEN: the line of a food, then the names in the lists that use it.\n'
    f'export const FIGURES = `{chr(10).join(lines)}`;\nexport const RAW = {block("raw")};\nexport const EATEN = {block("eaten")};\n', encoding='utf8', newline='\n')
print(sum(map(len, maps.values())), 'names,', len(lines), 'foods')
