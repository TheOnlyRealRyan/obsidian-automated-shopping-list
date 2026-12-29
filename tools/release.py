"""Prepare a static release, or check it without modifying the working tree."""
import argparse
import pathlib
import os
import shutil
import subprocess
import sys
import tempfile

root = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--check', action='store_true')
args = parser.parse_args()

node = shutil.which('node')
if not node and os.name == 'nt':
    runtime = subprocess.check_output(['powershell.exe', '-NoProfile', '-Command',
        "Get-AppxPackage -Name '*CodexPrimaryRuntime*' | Select-Object -First 1 -ExpandProperty InstallLocation"], text=True).strip()
    if runtime:
        node = pathlib.Path(runtime) / 'dependencies/node/bin/node.exe'
if not node:
    sys.exit('Install Node.js 24 for release checks.')

with tempfile.TemporaryDirectory() as temp:
    stage = pathlib.Path(temp)
    shutil.copytree(root / 'tools', stage / 'tools')
    shutil.copytree(root / 'docs', stage / 'docs')
    for tool in ('vault_scripts.py', 'stamp.py'):
        subprocess.run([sys.executable, stage / 'tools' / tool], check=True, cwd=stage)
    for name in ('vault-scripts.js', 'macro-list.js', 'index.html'):
        generated = stage / 'docs' / name
        target = root / 'docs' / name
        if generated.read_bytes() != target.read_bytes():
            if args.check or name != 'index.html':
                sys.exit(f'{name} is stale. Run tools/vault_scripts.py if needed, then tools/release.py')
            target.write_bytes(generated.read_bytes())

for source in sorted((root / 'docs').glob('*.js')):
    subprocess.run([node, '--check', source], check=True)
subprocess.run([node, '--test', 'tests/*.test.mjs'], check=True, cwd=root)
