# servidor local do jogo; no-cache: o navegador sempre confere se o arquivo mudou
import functools, http.server, os
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache"); super().end_headers()
    def log_message(self, *a): pass
web = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web")
http.server.ThreadingHTTPServer(("127.0.0.1", 8781), functools.partial(H, directory=web)).serve_forever()
