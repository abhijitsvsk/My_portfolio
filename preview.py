"""Minimal local preview server for crt-portfolio (port 8766, explicit allowlist)."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import mimetypes
import sys

ROOT = Path(__file__).resolve().parent
ALLOWED_TOP_FILES = {"index.html", "styles.css"}
ALLOWED_TOP_DIRS = {"src", "vendor", "assets"}
ALLOWED_EXTENSIONS = {".html", ".css", ".js", ".mjs", ".json", ".woff2", ".woff", ".ttf", ".svg", ".png", ".jpg", ".webp", ".txt"}

# Windows Python 3.13 returns (None, None) for .woff2; nosniff requires exact MIME.
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("font/woff", ".woff")
mimetypes.add_type("font/ttf", ".ttf")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/javascript", ".mjs")


class AllowlistHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _resolve_allowed(self):
        parsed = urlsplit(self.path)
        raw_path = parsed.path
        if raw_path == "/":
            raw_path = "/index.html"
        # Decode once to check canonical path, rejecting encoded traversal attempts.
        decoded = unquote(raw_path)
        if "%" in decoded:
            # Double-encoded path -> reject loudly rather than double-unquoting later.
            self.send_error(403, "Forbidden")
            return None
        rel = decoded.lstrip("/")
        parts = Path(rel).parts
        if (
            not parts
            or ".." in parts
            or "\\" in decoded
            or any(p.startswith(".") for p in parts)
        ):
            self.send_error(403, "Forbidden")
            return None
        top = parts[0]
        target = (ROOT / rel).resolve()
        if not target.is_relative_to(ROOT):
            self.send_error(403, "Forbidden")
            return None
        if len(parts) == 1:
            if top not in ALLOWED_TOP_FILES:
                self.send_error(403, "Forbidden")
                return None
        elif top not in ALLOWED_TOP_DIRS:
            self.send_error(403, "Forbidden")
            return None
        if target.suffix.lower() not in ALLOWED_EXTENSIONS and rel != "assets/Abhijit-S.pdf":
            self.send_error(403, "Forbidden")
            return None
        if not target.is_file():
            self.send_error(404, "Not found")
            return None
        return raw_path

    def do_GET(self):
        resolved = self._resolve_allowed()
        if resolved is None:
            return
        self.path = resolved
        super().do_GET()

    def do_HEAD(self):
        resolved = self._resolve_allowed()
        if resolved is None:
            return
        self.path = resolved
        super().do_HEAD()

    def guess_type(self, path):
        ext = Path(path).suffix.lower()
        overrides = {
            ".pdf": "application/pdf",
            ".woff2": "font/woff2",
            ".woff": "font/woff",
            ".ttf": "font/ttf",
            ".js": "text/javascript",
            ".mjs": "text/javascript",
            ".css": "text/css",
            ".html": "text/html",
            ".svg": "image/svg+xml",
            ".json": "application/json",
            ".txt": "text/plain",
        }
        return overrides.get(ext, super().guess_type(path))

    def log_message(self, format, *args):
        if "--quiet" not in sys.argv:
            super().log_message(format, *args)


class PreviewServer(ThreadingHTTPServer):
    # Chrome opens multiple connections at once for the local module graph.
    # A small listen backlog can refuse a module before its request is handled.
    request_queue_size = 64


def serve(port=8766):
    srv = PreviewServer(("127.0.0.1", port), AllowlistHandler)
    print(f"CRT Portfolio preview running at http://127.0.0.1:{port}/ (Ctrl+C to stop)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    p = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8766
    serve(p)
