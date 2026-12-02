"""Build the single-file guest edition from the same static site."""
import base64
import argparse
import re
from pathlib import Path

DIST = Path(__file__).resolve().parent / "dist"


def data_url(name, mime):
    encoded = base64.b64encode((DIST / name).read_bytes()).decode("ascii")
    return f"data:{mime};base64,{encoded}"


def build():
    bg = data_url("valley.webp", "image/webp")
    page = (DIST / "index.html").read_text(encoding="utf-8")
    calendar = page.replace('<html lang="zh-CN">', '<html lang="zh-CN" data-edition="calendar">')
    calendar = calendar.replace("七夜灯塔 · 平安夜倒数", "七夜灯塔 · 正式日历")
    calendar = calendar.replace('.chatgpt.site/"', '.chatgpt.site/calendar.html"')
    (DIST / "calendar.html").write_text(calendar, encoding="utf-8")
    for name in ("aurora-arc.webp", "aurora-curtain.webp"):
        page = page.replace(f'src="{name}"', f'src="{data_url(name, "image/webp")}"')
    page = page.replace('src="alpine-fir.webp"', 'src="' + data_url("alpine-fir.webp", "image/webp") + '"')
    style = (DIST / "style.css").read_text(encoding="utf-8").replace("valley.webp", bg)
    style = style.replace("italianno.woff2", data_url("italianno.woff2", "font/woff2"))
    style += "\n/* " + (DIST / "Italianno-OFL.txt").read_text(encoding="utf-8") + " */\n"
    page = re.sub(r'<link rel="stylesheet" href="style.css"\s*/?>', lambda _: f"<style>{style}</style>", page)
    scripts = re.findall(r'<script defer src="([^"]+)"></script>', page)
    page = re.sub(r'^[ \t]*<script defer src="[^"]+"></script>\n', "", page, flags=re.MULTILINE)
    page = page.replace("</head>", "<!--gift-payload-->\n</head>", 1)
    for name in scripts:
        script = (DIST / name).read_text(encoding="utf-8")
        script = script.replace('"valley.webp"', f'"{bg}"')
        script = re.sub(r"</script", lambda _: r"<\/script", script, flags=re.IGNORECASE)
        page = page.replace("</body>", f"<script>{script}</script>\n</body>", 1)
    (DIST / "seven-nights.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--music", type=Path, help="Build private, self-contained editions with this MP3.")
    args = parser.parse_args()
    build()
    if args.music:
        # Keep the recording and standalone listening copies outside public build output.
        folder = DIST.parent / ".local" / "内置音乐版"
        folder.mkdir(parents=True, exist_ok=True)
        template = (DIST / "seven-nights.html").read_text(encoding="utf-8")
        track = base64.b64encode(args.music.read_bytes()).decode("ascii")
        for name, edition in [("正式日历", ' data-edition="calendar"'), ("体验版", "")]:
            page = template.replace('<html lang="zh-CN">',
                f'<html lang="zh-CN"{edition} data-soundtrack="data:audio/mpeg;base64,{track}">', 1)
            (folder / f"七夜灯塔-{name}.html").write_text(page, encoding="utf-8")

