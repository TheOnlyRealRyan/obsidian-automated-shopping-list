"""Exercise storage and the settings UI in a disposable Chrome profile, offline."""
import http.server
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
from urllib.parse import urlsplit

docs = Path(__file__).resolve().parents[1] / 'docs'
chrome = os.getenv('CHROME') or shutil.which('google-chrome') or shutil.which('chromium') or r'C:\Program Files\Google\Chrome\Application\chrome.exe'
finished = threading.Event()
result = []

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        if self.path == '/result':
            result.append(self.rfile.read(int(self.headers['Content-Length'])).decode())
            self.send_response(204)
            self.end_headers()
            finished.set()
        else:
            self.send_error(404)

    def do_GET(self):
        name = urlsplit(self.path).path.lstrip('/') or 'index.html'
        if name == 'index.html':
            html = (docs / name).read_text(encoding='utf8')
            data = re.sub(r'<script [^>]*src="first.js[^"]*".*?</script>', '<script type="module" src="browser-probe.js"></script>', html).encode()
        elif name == 'config.js':
            data = b"export const DRIVE_URL = 'test';"
        elif name == 'browser-probe.js':
            data = (Path(__file__).parent / 'browser_check.mjs').read_bytes()
        elif re.fullmatch(r'[\w.-]+\.(js|css|svg|woff2|webmanifest)', name) and (docs / name).is_file():
            data = (docs / name).read_bytes()
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', {'js':'text/javascript', 'html':'text/html', 'css':'text/css', 'svg':'image/svg+xml'}.get(name.split('.')[-1], 'application/octet-stream'))
        self.end_headers()
        self.wfile.write(data)

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile, http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser = subprocess.Popen([chrome, '--headless', '--disable-background-networking', '--no-first-run',
        '--user-data-dir=' + profile, '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        f'http://127.0.0.1:{server.server_port}/'], stderr=subprocess.DEVNULL)
    try:
        if not finished.wait(30):
            raise SystemExit('Browser test timed out')
        if result[0] != 'PASS':
            raise SystemExit(result[0])
        print('Chrome offline storage and settings PASS')
    finally:
        browser.terminate()
        browser.wait(timeout=10)
        server.shutdown()
