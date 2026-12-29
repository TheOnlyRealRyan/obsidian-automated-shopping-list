"""Check the staged release. Never include unstaged source or HTML changes."""
from pathlib import Path
import subprocess
import sys
import tempfile

page = Path('docs/index.html')
with tempfile.TemporaryDirectory() as name:
    stage = Path(name)
    subprocess.run(['git', 'checkout-index', '--all', '--prefix=' + stage.as_posix() + '/'], check=True)
    if not (stage / 'tools/release.py').is_file():
        sys.exit('Stage the release tooling with the first release that uses it.')
    before = (stage / page).read_bytes()
    subprocess.run([sys.executable, 'tools/release.py'], cwd=stage, check=True)
    after = (stage / page).read_bytes()
    if before != after:
        if page.read_bytes() != before:
            sys.exit('Stage your index.html edits before automatic stamping.')
        page.write_bytes(after)
        subprocess.run(['git', 'add', '--', str(page)], check=True)
