"""Dinners loopback recipe reader. Run with Python 3, no dependencies."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
from threading import BoundedSemaphore
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler
from read_recipe import download

ORIGIN = 'https://theonlyrealryan.github.io'
PORT = 47831
slots = BoundedSemaphore(3)


def canonical(url):
    parts = urlsplit(url)
    if (parts.scheme != 'https' or parts.netloc.lower() not in ('allrecipes.com', 'www.allrecipes.com')
            or not re.fullmatch(r'/(?:recipe/[0-9]+(?:/[a-z0-9-]+)?|[a-z0-9-]+-[0-9]+)/?', parts.path, re.I)):
        raise ValueError('Expected an Allrecipes recipe link')
    return 'https://www.allrecipes.com' + parts.path


class RecipeRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, canonical(newurl))


class Reader(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def log_message(self, *args):
        pass  # No browsing history on disk.

    def allowed(self):
        return (self.path == '/recipe' and self.headers.get('Origin') == ORIGIN
                and self.headers.get('Host') == f'127.0.0.1:{PORT}')

    def respond(self, status, payload=None):
        body = json.dumps(payload).encode() if payload else b''
        self.send_response(status)
        self.send_header('Access-Control-Allow-Origin', ORIGIN)
        self.send_header('Access-Control-Allow-Methods', 'POST')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_OPTIONS(self):
        if self.allowed():
            self.respond(204)
        else:
            self.send_error(403)

    def do_POST(self):
        if not self.allowed() or self.headers.get_content_type() != 'application/json':
            return self.send_error(403)
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 4096:
                return self.respond(400)
            url = canonical(json.loads(self.rfile.read(size))['url'])
        except (KeyError, TypeError, ValueError, AttributeError, RecursionError):
            return self.respond(400)
        if not slots.acquire(blocking=False):
            return self.respond(503)
        try:
            data = download(url, opener=build_opener(RecipeRedirect()).open, timeout=12)
            self.respond(200, data)
        except (OSError, ValueError, LookupError, RecursionError):
            self.respond(502)
        finally:
            slots.release()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', PORT), Reader) as server:
        server.serve_forever()
