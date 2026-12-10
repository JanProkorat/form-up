"""Read the Mix canvas (client app, source/mix/project/) for the exporters.

Mix is kept apart from the merged project/ because its board names have no prefix and
`Main.dc.html` already names a concepts board there. Every Mix board draws one phone per theme
from a template (`<sc-for list="{{themes}}">`, dark left, light right); render() keeps one theme.
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.join(HERE, "mix", "project")
SKIP_PAGES = {"todayDirs"}  # "Today · directions": exploration only, not a design to build
THEMES = {"light": ("Light", "lt"), "dark": ("Dark", "dk")}
PHONE_W = 454  # one column of the board: 32 px padding + 390 px phone + 32 px padding


def available():
    return os.path.exists(os.path.join(PROJECT, "canvas.json"))


def load():
    """Return (canvas, boards): boards as (key, board, row title) in page order, then row, then column."""
    canvas = json.load(open(os.path.join(PROJECT, "canvas.json")))
    out = []
    for page in canvas["pages"]:
        pid = page["id"]
        if pid in SKIP_PAGES:
            continue
        titles = sorted((n["y"], n["text"]) for n in canvas["notes"].values() if n.get("page") == pid and n.get("kind") == "title1")
        boards = sorted(((k, b) for k, b in canvas["boards"].items() if b.get("page") == pid), key=lambda kb: (kb[1]["y"], kb[1]["x"]))
        for k, b in boards:
            above = [t for y, t in titles if y < b["y"]]
            out.append((k, b, above[-1] if above else page["name"]))
    return canvas, out


def name(key):
    return re.sub(r"\.dc\.html$", "", key)


def render(key, theme, phone_only=False):
    """Return (head, body) of one board in one theme: the board's one-column frame, or the phone alone."""
    src = open(os.path.join(PROJECT, key)).read()
    label, cls = THEMES[theme]
    helmet = re.search(r"<helmet>(.*?)</helmet>", src, re.S).group(1).strip()
    body = re.search(r"</helmet>(.*?)</x-dc>", src, re.S).group(1).strip()
    inner = re.search(r"<sc-for[^>]*>(.*?)</sc-for>", body, re.S).group(1).strip()
    inner = inner.replace("{{t.name}}", label).replace("{{t.cls}}", cls)
    if phone_only:
        # Drop the column and its theme label: <div class="col"><div class="tag">…</div> PHONE </div>
        inner = re.sub(r'^<div class="col"><div class="tag">[^<]*</div>\s*', "", inner)
        inner = re.sub(r"\s*</div>$", "", inner)
        return helmet, inner
    body = re.sub(r"<sc-for[^>]*>.*?</sc-for>", lambda _: inner, body, flags=re.S)
    return helmet + f"\n<style>.wrap{{width:{PHONE_W}px}}</style>", body


def link_boards(body, target):
    """Point the boards' own links (`Board.dc.html`) at exported files; target(name) returns the new href."""
    return re.sub(r'href="([A-Za-z0-9]+)\.dc\.html"', lambda m: f'href="{target(m.group(1))}"', body)
