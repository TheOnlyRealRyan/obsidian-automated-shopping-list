"""Stamps docs/index.html so that browsers load every file of a release together. Run before each push.

GitHub Pages lets browsers keep files for ten minutes. Without this, a page could mix new files with old ones and stop working.
Each script and the stylesheet gets a version from its content, through an import map, whose hash goes in the page's security policy."""
import base64, hashlib, json, pathlib, re
docs = pathlib.Path(__file__).parent.parent / 'docs'
page = docs / 'index.html'
version = lambda f: hashlib.sha256((docs / f).read_bytes()).hexdigest()[:10]
mods = sorted(p.name for p in docs.glob('*.js') if p.name != 'sw.js')  # the service worker is not part of the page
names = json.dumps({'imports': {f'./{m}': f'./{m}?v={version(m)}' for m in mods}}, separators=(',', ':'))
digest = base64.b64encode(hashlib.sha256(names.encode()).digest()).decode()

t = page.read_text(encoding='utf8')
t = re.sub(r'<script type="importmap">.*?</script>\n', '', t, flags=re.S)
t = re.sub(r'<link rel="modulepreload"[^>]*>\n?', '', t)
t = re.sub(r"script-src 'self'(?: 'sha256-[^']+')*", f"script-src 'self' 'sha256-{digest}'", t)
t = re.sub(r'href="style\.css[^"]*"', f'href="style.css?v={version("style.css")}"', t)
t = re.sub(r'src="app\.js[^"]*"', f'src="app.js?v={version("app.js")}"', t)
first, todo = set(), ['app.js']  # what the page needs at the start. A module that is only reached through import() waits until it is asked for
while todo:
    for m in re.findall(r"""from '\./([\w-]+\.js)'""", (docs / todo.pop()).read_text(encoding='utf8')):
        if m in mods and m != 'app.js' and m not in first: first.add(m); todo.append(m)
links = f'<script type="importmap">{names}</script>\n' + ''.join(f'<link rel="modulepreload" href="{m}?v={version(m)}">\n' for m in ['app.js', *sorted(first)])
t = t.replace('</head>', links + '</head>', 1)
page.write_text(t, encoding='utf8', newline='\n')
print('stamped', len(mods), 'scripts,', len(first) + 1, 'of them at the start')
