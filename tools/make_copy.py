"""Makes docs/copy.json, the encrypted copy that the site opens before Google Drive is connected.

  python3 tools/make_copy.py FOOD_FOLDER [IMAGE ...]      asks for the password, or reads it from COPY_PASSWORD

FOOD_FOLDER holds Recipes/ and Lists/. Delete docs/copy.json once DRIVE_URL is set in docs/config.js.
"""
import base64, getpass, gzip, io, json, os, pathlib, sys
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from PIL import Image, ImageOps

food, pictures = pathlib.Path(sys.argv[1]), sys.argv[2:]
notes = [('recipe', p) for p in sorted((food / 'Recipes').glob('*.md')) if '(conflict ' not in p.name]
notes += [('plan', food / 'Lists/Dinner Plan.md'), ('shop', food / 'Lists/Master Shopping List.md')]
files = [dict(id=f'c{i}', name=p.stem, kind=kind, ver='', text=p.read_bytes().decode()) for i, (kind, p) in enumerate(notes)]

images = {}
for path in pictures:
    im = ImageOps.exif_transpose(Image.open(path)).convert('RGB'); im.thumbnail((800, 800)); out = io.BytesIO(); im.save(out, 'WEBP', quality=55)
    images[pathlib.Path(path).name] = 'data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode()

password = os.environ.get('COPY_PASSWORD') or getpass.getpass()
salt, iv, rounds = os.urandom(16), os.urandom(12), 1_000_000
key = PBKDF2HMAC(hashes.SHA256(), 32, salt, rounds).derive(password.encode())
data = AESGCM(key).encrypt(iv, gzip.compress(json.dumps(dict(files=files, images=images)).encode()), None)
b64 = lambda b: base64.b64encode(b).decode()
target = pathlib.Path(__file__).parent.parent / 'docs/copy.json'
target.write_text(json.dumps(dict(salt=b64(salt), iv=b64(iv), rounds=rounds, data=b64(data))))
print(len(files), 'notes,', len(images), 'pictures,', target.stat().st_size // 1024, 'KB')
