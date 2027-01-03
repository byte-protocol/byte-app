"""Stand-in for the Rust shell (platforms/desktop) for tests and screenshots: serves ui/ and forwards /mesh/<x> to the
mesh node's /api/<x> with the token, like the real shell does (JSON in, JSON out). /core and /host answer «nothing».

python tools/shell_stub.py --port 8700 --node http://127.0.0.1:8480 --token TOKEN [--name Laptop]
"""
import argparse
import http.server
import json
import pathlib
import urllib.request

UI = pathlib.Path(__file__).resolve().parent.parent / "ui"
MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
        ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".json": "application/json"}


def handler(args):
    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, code, body, ctype="application/json"):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _serve(self):
            path = self.path.split("?")[0]
            n = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(n) if n else b""
            if path.startswith("/mesh/"):
                req = urllib.request.Request(args.node + "/api" + path[5:], data=body if self.command == "POST" else None,
                                             headers={"X-Byte-Token": args.token, "Content-Type": "application/json"})
                try:
                    with urllib.request.urlopen(req, timeout=90) as r:
                        return self._send(r.status, r.read())
                except urllib.error.HTTPError as e:
                    return self._send(e.code, e.read())
                except OSError:
                    return self._send(502, b'{"error":"mesh not reachable"}')
            if path.startswith("/core/") or path.startswith("/host/"):
                return self._send(502, b"{}")
            if path == "/shell.js":
                return self._send(200, ("window.BYTE_SHELL=" + json.dumps({"platform": "Linux", "name": args.name}) + ";").encode(), "text/javascript")
            f = UI / ("index.html" if path == "/" else path.lstrip("/"))
            if f.is_file() and UI in f.resolve().parents:
                return self._send(200, f.read_bytes(), MIME.get(f.suffix, "application/octet-stream"))
            self._send(404, b"not found", "text/plain")

        do_GET = do_POST = _serve

    return H


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8700)
    ap.add_argument("--node", default="http://127.0.0.1:8480")
    ap.add_argument("--token", required=True)
    ap.add_argument("--name", default="This device")
    a = ap.parse_args()
    http.server.ThreadingHTTPServer(("127.0.0.1", a.port), handler(a)).serve_forever()
