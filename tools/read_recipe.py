"""Download a recipe as JSON-LD for Dinners. Requires only Python 3."""
import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


class RecipePage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.active = False
        self.recipes = []

    def handle_starttag(self, tag, attrs):
        if tag == 'script':
            self.active = 'application/ld+json' in (dict(attrs).get('type') or '').lower()

    def handle_endtag(self, tag):
        if tag == 'script':
            self.active = False

    def handle_data(self, data):
        if self.active:
            try:
                self.collect(json.loads(data.strip().rstrip(';')))
            except json.JSONDecodeError:
                pass

    def collect(self, obj):
        if isinstance(obj, list):
            for item in obj:
                self.collect(item)
        elif isinstance(obj, dict):
            types = obj.get('@type', [])
            if any(str(t).split('/')[-1] == 'Recipe' for t in (types if isinstance(types, list) else [types])):
                self.recipes.append(obj)
            else:
                for child in obj.values():
                    self.collect(child)


def download(url, *, opener=urlopen, timeout=25):
    if urlsplit(url).scheme not in ('http', 'https'):
        raise ValueError('Use an http or https recipe address.')
    request = Request(url, headers={'User-Agent': 'Dinners/1.0 (personal recipe importer)',
                                    'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en'})
    page = RecipePage()
    with opener(request, timeout=timeout) as response:
        data = response.read(10_000_001)
        if len(data) > 10_000_000:
            raise ValueError('Page exceeds 10 MB.')
        page.feed(data.decode(response.headers.get_content_charset() or 'utf-8', errors='replace'))
        page.close()
    keys = ('name', 'headline', 'totalTime', 'prepTime', 'cookTime', 'recipeYield', 'yield',
            'recipeIngredient', 'ingredients', 'recipeInstructions', 'recipeCuisine', 'recipeCategory')
    def count(r):
        return sum(len(v) if isinstance(v, list) else int(bool(v))
                   for v in (r.get('recipeIngredient') or r.get('ingredients'), r.get('recipeInstructions')))
    recipe = max(page.recipes, key=count, default={})
    if not count(recipe):
        raise ValueError('No structured recipe found on the page.')
    return {'@context': 'https://schema.org', '@type': 'Recipe', 'url': url,
            **{k: recipe[k] for k in keys if k in recipe}}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('output', type=Path, nargs='?', default=Path('recipe.json'))
    args = parser.parse_args()
    try:
        recipe = download(args.url)
        with args.output.open('x', encoding='utf-8') as f:
            json.dump(recipe, f, ensure_ascii=False, indent=2)
        print('Saved', args.output.resolve())
    except (OSError, ValueError, LookupError) as error:
        parser.error(str(error))
