"""Reads the newest published South African food prices and writes docs/price-book.js. Needs pdftotext (poppler-utils).

  python3 tools/prices.py            the newest reports from the web
  python3 tools/prices.py --check    shows what would change, and writes nothing

Only public reports that may be read by a program: robots.txt is asked first, and a site that refuses is left alone. The web shops of
Checkers, Woolworths, Pick n Pay and Food Lover's Market are not here on purpose: they refuse automated reading, forbid it in their
terms, or show no prices without a browser. A source that fails keeps the prices it had.
"""
import json, pathlib, re, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request, urllib.robotparser

BOOK = pathlib.Path(__file__).resolve().parents[1] / 'docs/price-book.js'
AGENT = 'dinners-price-check/1.0'
MONTHS = 'january february march april may june july august september october november december'.split()

# the words in the report -> the name in docs/prices.js, and the grams or ml it is for
NAMC = {
    'Baked beans - tinned 410g': ('baked bean', 410), 'Beans - dried 500 g': ('dried bean', 500), 'Peanut butter 400g': ('peanut butter', 400), 'Cheddar cheese per kg': ('cheddar', 1000),
    'Eggs 1.5 dozen': ('eggs', 990), 'Full-cream milk -long life 1ℓ': ('milk', 1000), 'Brick margarine 500g': ('margarine', 500), 'Sunflower oil 750mℓ': ('sunflower oil', 750),
    'Apples per kg': ('apple', 1000), 'Bananas per kg': ('banana', 1000), 'Oranges per kg': ('orange', 1000), 'Beef mince per kg': ('beef mince', 1000), 'IQF chicken portions 2kg': ('frozen chicken portion', 2000),
    'White bread 700g': ('bread', 700), 'Rice 2kg': ('white rice', 2000), 'Cabbage each': ('cabbage', 1200), 'Onions per kg': ('onion', 1000), 'Potatoes per kg': ('potatoes', 1000), 'Tomatoes per kg': ('tomatoes', 1000), 'White sugar 2.5kg': ('sugar', 2500),
}
PMBEJD = {
    ('Rice', '10kg'): ('white rice', 10000), ('Cake Flour', '10kg'): ('flour', 10000), ('White sugar', '10kg'): ('sugar', 10000), ('Sugar beans', '5kg'): ('dried bean', 5000), ('Cooking oil', '5L'): ('sunflower oil', 5000), ('Salt', '1kg'): ('salt', 1000),
    ('Potatoes', '10kg'): ('potatoes', 10000), ('Onions', '10kg'): ('onion', 10000), ('Frozen chicken portions', '10kg'): ('frozen chicken portion', 10000), ('Curry powder', '200g'): ('curry powder', 200), ('Full cream milk', '6L'): ('milk', 6000),
    ('Eggs', '60 eggs'): ('eggs', 3300), ('Beef', '2kg'): ('stewing beef', 2000), ('Tomatoes', '6kg'): ('tomatoes', 6000), ('Carrots', '5kg'): ('carrot', 5000), ('Butternut', '10kg'): ('butternut', 10000), ('Cabbage', '2 heads'): ('cabbage', 2400),
    ('Green pepper', '2kg'): ('green pepper', 2000), ('Bananas', '4kg'): ('banana', 4000), ('Apples', '3kg'): ('apple', 3000), ('Margarine', '1kg'): ('margarine', 1000), ('Peanut butter', '400g x2'): ('peanut butter', 800),
    ('Apricot jam', '900g'): ('apricot jam', 900), ('White bread', '25 loaves'): ('bread', 17500),
}


def ask(url, again=True):
    try:
        return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': AGENT}), timeout=40).read()
    except OSError as e:
        if not again or isinstance(e, urllib.error.HTTPError):  # an answer of the site is final, a lost connection gets one more try
            raise
        time.sleep(10)
        return ask(url, False)


def get(url):
    host = '{0.scheme}://{0.netloc}'.format(urllib.parse.urlsplit(url))
    rules = urllib.robotparser.RobotFileParser()
    rules.parse(ask(host + '/robots.txt').decode('utf8', 'replace').splitlines())
    if not rules.can_fetch(AGENT, url):
        raise RuntimeError('robots.txt does not allow ' + url)
    return ask(url)


def text_of(url, how):
    with tempfile.NamedTemporaryFile(suffix='.pdf') as f:
        f.write(get(url)); f.flush()
        return subprocess.run(['pdftotext', how, f.name, '-'], check=True, capture_output=True).stdout.decode('utf8')


squash = lambda s: re.sub(r'\s+', ' ', s).strip().lower()


def read_namc(text):  # `pdftotext -raw`: a row is "Onions per kg 21.33 31.43 33.54 57.24 6.71", the third figure is the latest month
    head = text[text.index('\nTable 2: Retail'):]
    month = re.findall(r'(%s)\s+(\d{4})\s+\(R/unit\)' % '|'.join(MONTHS), head, re.I)[2]
    names = {squash(k): v for k, v in NAMC.items()}
    rows = {}
    for line in text.splitlines():
        m = re.match(r'(.+?)\s+(\d+\.\d\d)\s+(\d+\.\d\d)\s+(\d+\.\d\d)\s+-?\d+\.\d+\s+-?\d+\.\d+$', line.strip())
        if m and squash(m[1]) in names:
            rows[names[squash(m[1])]] = float(m[4])
    return month, rows, len(NAMC)


def read_pmbejd(text):  # `pdftotext -layout`: the table under "Household Food Index: Cape Town", where the third price is the latest month
    part = re.split(r'Household Food Index: Cape Town\s*\n', text)[-1].split('Total household food basket')[0]
    month = re.search(r'(%s)\s+(\d{4}) Household Food Index: Cape Town' % '|'.join(MONTHS), text, re.I).groups()
    names = {(squash(a), squash(b)): v for (a, b), v in PMBEJD.items()}
    rows = {}
    for line in part.splitlines():
        m = re.match(r'\s*(\S.*?)\s{2,}(\S.*?)\s{2,}((?:R\s?[\d ]+,\d\d\s+){3})', line)
        if m and (squash(m[1]), squash(m[2])) in names:
            rows[names[squash(m[1]), squash(m[2])]] = float(re.findall(r'R\s?([\d ]+,\d\d)', m[3])[2].replace(' ', '').replace(',', '.'))
    return month, rows, len(PMBEJD)


def newest_namc():
    found = json.loads(get('https://www.namc.co.za/wp-json/wp/v2/media?search=Food-Basket-Price-Monthly&per_page=20&_fields=date,source_url'))
    return max((f['date'], f['source_url']) for f in found if f['source_url'].endswith('.pdf'))[1]


def newest_pmbejd():
    page = get('https://pmbejd.org.za/index.php/household-affordability-index/').decode('utf8', 'replace')
    found = re.findall(r'https://pmbejd\.org\.za/wp-content/uploads/\d{4}/\d\d/(%s)-(\d{4})-Household-Affordability-Index[^"\s<]*?\.pdf' % '|'.join(MONTHS), page, re.I)
    month, year = max(found, key=lambda x: (int(x[1]), MONTHS.index(x[0].lower())))
    return re.search(r'https://[^"\s<]*/%s-%s-Household-Affordability-Index[^"\s<]*?\.pdf' % (month, year), page)[0]


SOURCES = [
    ('namc', 'NAMC food basket', 'average of South African shops', newest_namc, '-raw', read_namc),
    ('pmbejd', 'Household Affordability Index', 'Cape Town', newest_pmbejd, '-layout', read_pmbejd),
]


def believable(rows, wanted, old):  # a report with another layout must not put nonsense in the list
    if len(rows) < wanted * .8:
        return f'only {len(rows)} of {wanted} items found'
    odd = [item for (item, grams), rand in rows.items() if item in old and not .4 < rand / grams / old[item] < 2.5]
    return 'a price that cannot be right: ' + ', '.join(odd) if odd else ''


def main():
    was = BOOK.read_text(encoding='utf8')
    heads, items, failed = [], [], []
    for key, who, where, newest, how, read in SOURCES:
        old = [l for l in was.splitlines() if l.endswith('| ' + key)]
        rates = {c[0]: float(c[1]) / float(c[2]) for c in ([x.strip() for x in l.split('|')] for l in old)}
        try:
            url = newest()
            (month, year), rows, wanted = read(text_of(url, how))
            if why := believable(rows, wanted, rates):
                raise RuntimeError(why)
            when = f'{year}-{MONTHS.index(month.lower()) + 1:02}'
            if any(l.startswith(f'# {key} |') and l.split('|')[3].strip() > when for l in was.splitlines()):
                raise RuntimeError(f'the newest report is of {when}, older than the prices in use')
            heads.append(f'# {key} | {who} | {where} | {when} | {url}')
            items += [f'{item} | {rand:.2f} | {grams} | {key}' for (item, grams), rand in rows.items()]
            print(f'{who}: {month} {year}, {len(rows)} of {wanted} items')
        except Exception as e:  # this one keeps what it had, and the others go on
            failed.append(f'{who}: {type(e).__name__} {e}')
            heads += [l for l in was.splitlines() if l.startswith(f'# {key} |')]
            items += old
    top = was[:was.index('`') + 1]
    now = top + '\n' + '\n'.join(heads + items) + '\n`;\n'
    print('No change' if now == was else 'New prices')
    if '--check' not in sys.argv:
        BOOK.write_text(now, encoding='utf8')
    for f in failed:
        print('FAILED', f, file=sys.stderr)
    return 1 if failed else 0  # what did work is written all the same


if __name__ == '__main__':
    sys.exit(main())
