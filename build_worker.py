"""Embed the public site assets in the Sites Worker, which also serves gift links."""
import base64
import gzip
import json
import mimetypes
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"


def build():
    assets = {}
    for path in sorted(DIST.iterdir()):
        if path.suffix not in {".html", ".css", ".js", ".png", ".jpg", ".webp", ".woff2"} and path.name != "Italianno-OFL.txt":
            continue
        mime = {".js": "application/javascript", ".css": "text/css", ".woff2": "font/woff2"}.get(path.suffix)
        mime = mime or mimetypes.guess_type(path.name)[0]
        contents = path.read_bytes()
        compressed = path.suffix in {".html", ".css", ".js"}
        if compressed:
            contents = gzip.compress(contents, mtime=0)
            mime += "; charset=utf-8"
        assets["/" + path.name] = [mime, compressed, base64.b64encode(contents).decode()]
    server = DIST / "server"
    server.mkdir(exist_ok=True)
    (server / "index.js").write_text(
        "const assets = " + json.dumps(assets, separators=(",", ":")) + ";\n"
        + (ROOT / "worker.js").read_text(encoding="utf-8"), encoding="utf-8")


if __name__ == "__main__":
    build()
