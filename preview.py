"""Loopback preview with range requests for an optional private soundtrack."""
import argparse
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "dist"


class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ASSETS), **kwargs)

    def serve(self, head=False):
        host = self.headers.get("Host", "").split(":")[0].lower()
        if host not in ("127.0.0.1", "localhost"):
            self.send_error(403)
            return
        route = urlsplit(self.path).path
        if route not in ("/", "/index.html", "/local-recording.mp3"):
            return super().do_HEAD() if head else super().do_GET()
        music = self.server.music
        if route != "/local-recording.mp3":
            page = (ASSETS / "index.html").read_bytes()
            if music:
                page = page.replace(b'<html ', b'<html data-soundtrack="/local-recording.mp3" ', 1)
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if not head:
                self.wfile.write(page)
            return
        if not music or not music.is_file():
            self.send_error(404)
            return
        size = music.stat().st_size
        start, end = 0, size - 1
        requested = self.headers.get("Range")
        if requested:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", requested)
            if match and any(match.groups()):
                first, last = match.groups()
                start = int(first) if first else max(0, size - int(last))
                end = min(size - 1, int(last)) if first and last else size - 1
            else:
                start = size
            if start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
        self.send_response(206 if requested else 200)
        if requested:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        if head:
            return
        with music.open("rb") as stream:
            stream.seek(start)
            remaining = end - start + 1
            try:
                while remaining:
                    chunk = stream.read(min(remaining, 65536))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
            except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
                pass

    def do_GET(self):
        self.serve()

    def do_HEAD(self):
        self.serve(head=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--music", type=Path)
    parser.add_argument("--port", type=int, default=18742)
    args = parser.parse_args()
    music = args.music
    saved = ROOT / ".local" / "soundtrack.txt"
    if not music and saved.is_file():
        music = Path(saved.read_text(encoding="utf-8-sig").strip())
    if music and not music.is_file():
        parser.error("The configured soundtrack file is missing.")
    with ThreadingHTTPServer(("127.0.0.1", args.port), Preview) as server:
        server.music = music
        server.serve_forever()
