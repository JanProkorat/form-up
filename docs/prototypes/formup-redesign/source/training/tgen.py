"""Shared building blocks for the Form Up training boards (web canvas).

Markup mirrors the existing Page* boards (plain HTML + inline styles) so the
repo snapshot exporters keep working.
"""
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # = source/
PROJ = os.path.join(ROOT, 'project')

C = dict(name='C', page='#FFFFFF', surf='#FFFFFF', head='#FFFFFF', field='#FFFFFF', line='#E7E4DE',
         seg='#E7E4DE', segOn='#FFFFFF', ink='#141414', ink2='#3A3835', mute='#6B6863',
         acc='#C2510C', accTint='#C2510C1a', btn='#141414', btnInk='#FFFFFF', mine='#141414', mineInk='#FFFFFF',
         sys='#FFFFFF', danger='#9F1F17', dangerBg='#FBE3DF', glow1='#FFF0E2', glow2='#EFF7E6',
         board='#E9E7E2', caption='#3A3835', soft='#F4F2EE', okBg='#E3F1D4', okInk='#2F5E1F', link='#141414', linkH='#3A3835')
D = dict(name='D', page='#0E0E0F', surf='#18181A', head='#0E0E0F', field='#18181A', line='#2A292C',
         seg='#2A292C', segOn='#18181A', ink='#F4F2EE', ink2='#CFCAC2', mute='#958F87',
         acc='#F28C38', accTint='rgba(242,140,56,0.14)', btn='#F4F2EE', btnInk='#141414', mine='#F4F2EE', mineInk='#18181A',
         sys='#0E0E0F', danger='#F2705F', dangerBg='#3A1A17', glow1='rgba(242,140,56,0.13)', glow2='rgba(140,193,82,0.09)',
         board='#1F1F22', caption='#D1D1D6', soft='#1F1F22', okBg='#243319', okInk='#A9D673', link='#F4F2EE', linkH='#CFCAC2')
PALS = (C, D)

def svg(paths, size=16, extra=''):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"{extra}>{paths}</svg>')

I = dict(
    plus='<path d="M12 5v14"></path><path d="M5 12h14"></path>',
    search='<circle cx="11" cy="11" r="6.5"></circle><path d="M20 20l-4.2-4.2"></path>',
    chevD='<path d="M6 9l6 6 6-6"></path>',
    chevL='<path d="M15 6l-6 6 6 6"></path>', chevR='<path d="M9 6l6 6-6 6"></path>',
    sortDown='<path d="M12 5v14"></path><path d="M6 13l6 6 6-6"></path>',
    sort='<path d="M8 4v16"></path><path d="M4.5 7.5L8 4l3.5 3.5"></path><path d="M16 20V4"></path><path d="M12.5 16.5L16 20l3.5-3.5"></path>',
    close='<path d="M6 6l12 12"></path><path d="M18 6L6 18"></path>',
    trash='<path d="M4.5 7h15"></path><path d="M9.5 7V4.5h5V7"></path><path d="M6.5 7l1 13h9l1-13"></path>',
    pencil='<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"></path>',
    info='<circle cx="12" cy="12" r="8.5"></circle><path d="M12 11v5"></path><path d="M12 8v.1"></path>',
    tag='<path d="M3.5 12.5V4h8.5l8.5 8.5-8 8z"></path><circle cx="8" cy="8.5" r="1.3"></circle>',
    picture='<rect x="3.5" y="4.5" width="17" height="15" rx="2"></rect><circle cx="9" cy="10" r="1.6"></circle><path d="M20.5 16l-5-5-9 8.5"></path>',
    video='<rect x="3" y="6" width="13" height="12" rx="2"></rect><path d="M16 10.5l5-3v9l-5-3z"></path>',
    play='<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"></path>',
    link='<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"></path><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"></path>',
    body='<circle cx="12" cy="4.5" r="2"></circle><path d="M12 7v7"></path><path d="M7 9.5l5 1 5-1"></path><path d="M9.5 21l2.5-7 2.5 7"></path>',
    dumbbell='<path d="M6.5 6.5v11"></path><path d="M17.5 6.5v11"></path><path d="M3.5 9v6"></path><path d="M20.5 9v6"></path><path d="M6.5 12h11"></path>',
    workout='<rect x="4" y="4" width="16" height="6" rx="1.5"></rect><rect x="4" y="14" width="16" height="6" rx="1.5"></rect><path d="M8 7h4"></path><path d="M8 17h4"></path>',
    session='<circle cx="12" cy="13.5" r="7.5"></circle><path d="M12 13.5V10"></path><path d="M10 3h4"></path><path d="M12 3v2.5"></path>',
    tplan='<rect x="3.5" y="5" width="17" height="15" rx="2"></rect><path d="M8 3v4"></path><path d="M16 3v4"></path><path d="M8.5 14h7"></path><path d="M8.5 12v4"></path><path d="M15.5 12v4"></path>',
    steps='<path d="M9 6h11"></path><path d="M9 12h11"></path><path d="M9 18h11"></path><path d="M4 6h1"></path><path d="M4 12h1"></path><path d="M4 18h1"></path>',
    clock='<circle cx="12" cy="12" r="8.5"></circle><path d="M12 7.5V12l3 2"></path>',
    lock='<rect x="5" y="10.5" width="14" height="10" rx="2"></rect><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"></path>',
    globe='<circle cx="12" cy="12" r="8.5"></circle><path d="M3.5 12h17"></path><path d="M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"></path>',
    grid='<rect x="4" y="4" width="7" height="7" rx="1.5"></rect><rect x="13" y="4" width="7" height="7" rx="1.5"></rect><rect x="4" y="13" width="7" height="7" rx="1.5"></rect><rect x="13" y="13" width="7" height="7" rx="1.5"></rect>',
    list='<path d="M9 6h11"></path><path d="M9 12h11"></path><path d="M9 18h11"></path><circle cx="4.5" cy="6" r="1"></circle><circle cx="4.5" cy="12" r="1"></circle><circle cx="4.5" cy="18" r="1"></circle>',
    drag='<circle cx="9" cy="6" r="1.2"></circle><circle cx="15" cy="6" r="1.2"></circle><circle cx="9" cy="12" r="1.2"></circle><circle cx="15" cy="12" r="1.2"></circle><circle cx="9" cy="18" r="1.2"></circle><circle cx="15" cy="18" r="1.2"></circle>',
    repeat='<path d="M17 3l3 3-3 3"></path><path d="M4 11V9a3 3 0 0 1 3-3h13"></path><path d="M7 21l-3-3 3-3"></path><path d="M20 13v2a3 3 0 0 1-3 3H4"></path>',
    upload='<path d="M12 15V4"></path><path d="M7.5 8.5L12 4l4.5 4.5"></path><path d="M4.5 15v4.5h15V15"></path>',
)

FONTS = ('<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@200;300;400;500;600;700&amp;'
         'family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&amp;display=swap" rel="stylesheet">')

def doc(p, title, body, w=1440, h=900):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title} {p['name']}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONTS}
<style>
body{{margin:0}}
a{{color:{p['link']}}}a:hover{{color:{p['linkH']}}}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
'''

# ---------- navigation (taken from the live Ingredients board, library extended) ----------
_NAV = {}
def _src(name):
    return open(os.path.join(PROJ, name)).read()

NAV_LIBRARY = [('Forms', None), ('Recipes', None), ('Ingredients', None), ('Plan templates', None),
               ('Exercises', 'dumbbell'), ('Workouts', 'workout'), ('Sessions', 'session'), ('Training templates', 'tplan')]

def nav(p, active):
    src = _src(f"PageIngredients{p['name']}.dc.html")
    n0 = src.index('<nav aria-label="Main"'); n1 = src.index('</nav>') + len('</nav>')
    navs = src[n0:n1]
    anchors = re.findall(r'<a href="#" style="[^"]*">.*?</a>', navs)
    by = {re.sub(r'<[^>]+>', '', a).replace('&amp;', '&'): a for a in anchors}
    act = by['Ingredients']
    inact_style = re.match(r'<a href="#" style="([^"]*)"', by['Forms']).group(1)
    act_style = re.match(r'<a href="#" style="([^"]*)"', act).group(1)
    dot = re.search(r'<span style="margin-left: auto[^"]*"></span>', act).group(0)
    def icon_of(label):
        a = by[label]
        return re.search(r'<svg.*?</svg>', a).group(0)
    items = []
    for label, ic in NAV_LIBRARY:
        icon = icon_of(label) if ic is None else svg(I[ic], 17)
        on = label == active
        items.append(f'<a href="#" style="{act_style if on else inact_style}">{icon}{label}{dot if on else ""}</a>')
    # also the non-library items when one of them is active (not needed now)
    start = navs.index(by['Forms']); end = navs.index(by['Plan templates']) + len(by['Plan templates'])
    return navs[:start] + ''.join(items) + navs[end:]

def shell(p, active, main_inner, overlay=''):
    return (f'<div style="position: relative; width: 1440px; height: 900px; display: flex; background: {p["page"]}; '
            f"font-family: 'DM Sans', sans-serif; color: {p['ink']}; overflow: hidden\">\n"
            + nav(p, active) + '\n'
            + f'<main style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; background: radial-gradient(640px 280px at 88% 0%, {p["glow1"]}, transparent 70%), radial-gradient(520px 260px at 100% 40%, {p["glow2"]}, transparent 70%), {p["page"]}; padding: 28px 32px; gap: 18px">\n'
            + main_inner + '\n</main>\n' + overlay + '</div>')

# ---------- small parts ----------
def btn_primary(p, label, icon='plus'):
    ic = svg(I[icon], 16) if icon else ''
    return (f"<button style=\"height: 40px; padding: 0 14px; border-radius: 10px; border: none; background: {p['btn']}; color: {p['btnInk']}; "
            f"font: 600 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap\">{ic}{label}</button>")

def btn_secondary(p, label, icon=None, h=40):
    ic = svg(I[icon], 16) if icon else ''
    return (f"<button style=\"height: {h}px; padding: 0 14px; border-radius: 10px; border: 1px solid {p['line']}; background: {p['surf']}; color: {p['ink']}; "
            f"font: 600 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap\">{ic}{label}</button>")

def btn_danger(p, label='Delete'):
    return (f"<button style=\"height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid {p['danger']}; background: {p['dangerBg']}; color: {p['danger']}; "
            f"font: 600 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap\">{svg(I['trash'],16)}{label}</button>")

def eyebrow_title(p, title, sub=None, right=''):
    s = f'<span style="font-size: 14px; color: {p["mute"]}">{sub}</span>' if sub else ''
    r = f'<span style="margin-left: auto">{right}</span>' if right else ''
    return (f'<div style="display: flex; align-items: flex-end"><div style="display: flex; flex-direction: column; gap: 6px">'
            f'<span style="display: flex; align-items: center; gap: 7px; font-size: 11px; font-weight: 600; letter-spacing: 0.14em; color: {p["acc"]}">'
            f'<span style="width: 7px; height: 7px; border-radius: 4px; background: {p["acc"]}"></span>TRAINING</span>'
            f"<h1 style=\"margin: 0; font-family: 'Outfit', sans-serif; font-size: 30px; font-weight: 600; letter-spacing: -0.01em\">{title}</h1>{s}</div>{r}</div>")

def search(p, ph, w=280):
    return (f'<label style="display: flex; align-items: center; gap: 8px; width: {w}px; height: 36px; padding: 0 12px; box-sizing: border-box; border-radius: 10px; background: {p["field"]}; border: 1px solid {p["line"]}; color: {p["mute"]}">'
            f"{svg(I['search'])}<input placeholder=\"{ph}\" aria-label=\"{ph}\" style=\"border: none; outline: none; background: transparent; font: 13px 'DM Sans', sans-serif; color: {p['ink']}; width: 100%\"></label>")

def filter_chip(p, label, count=None):
    if count:
        return (f"<button style=\"height: 34px; padding: 0 12px; border-radius: 999px; border: 1px solid {p['acc']}; background: {p['field']}; color: {p['ink2']}; font: 500 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 6px\">"
                f"{svg(I['plus'],14)}{label}<span style=\"min-width: 18px; height: 18px; border-radius: 9px; background: {p['acc']}; color: #FFFFFF; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center\">{count}</span></button>")
    return (f"<button style=\"height: 34px; padding: 0 12px; border-radius: 999px; border: 1px dashed {p['line']}; background: {p['field']}; color: {p['ink2']}; font: 500 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 6px\">"
            f"{svg(I['plus'],14)}{label}</button>")

def seg(p, items, active, label='Library'):
    out = []
    for i, it in enumerate(items):
        on = i == active
        out.append(f'<button aria-pressed="{"true" if on else "false"}" style="height: 30px; padding: 0 12px; border-radius: 8px; border: none; background: {p["segOn"] if on else "transparent"}; color: {p["ink"] if on else p["mute"]}; font-weight: {600 if on else 500}; font-family: inherit; font-size: 13px">{it}</button>')
    return f'<div role="group" aria-label="{label}" style="display: flex; padding: 3px; border-radius: 10px; background: {p["seg"]}">' + ''.join(out) + '</div>'

def layout_toggle(p, cards=True):
    def b(lbl, ic, on):
        return f'<button aria-pressed="{"true" if on else "false"}" aria-label="{lbl}" style="width: 32px; height: 30px; border-radius: 8px; border: none; background: {p["segOn"] if on else "transparent"}; color: {p["ink"] if on else p["mute"]}; display: flex; align-items: center; justify-content: center">{svg(I[ic],15)}</button>'
    return f'<div role="group" aria-label="Layout" style="display: flex; padding: 3px; border-radius: 10px; background: {p["seg"]}">{b("Cards","grid",cards)}{b("Table","list",not cards)}</div>'

def tag(label, color):
    return f'<span style="padding: 3px 8px; border-radius: 6px; background: {color}1a; color: {color}; font-size: 12px; font-weight: 600; white-space: nowrap">{label}</span>'

# Training tags are neutral: hues on training screens belong to workout formats (2026-12-01).
TAGC = {k: '#64748B' for k in ['Compound', 'Beginner', 'Rehab', 'Unilateral', 'Home', 'Finisher', 'Quick', 'Hypertrophy', 'Strength']}

# ---------- workout formats: own colour + icon, same across the app ----------
FMT_COLOR = {  # (light, dark)
    'Standard': ('#C2510C', '#F28C38'),
    'ForTime': ('#2563EB', '#60A5FA'),
    'AMRAP': ('#7C3AED', '#A78BFA'),
    'EMOM': ('#0F766E', '#2DD4BF'),
    'Tabata': ('#BE185D', '#F472B6'),
}
FMT_ICON = {
    'Standard': '<path d="M5 7h14"></path><path d="M5 12h14"></path><path d="M5 17h14"></path>',
    'ForTime': '<path d="M6 21V4"></path><path d="M6 4h11l-2 4 2 4H6"></path>',
    'AMRAP': '<path d="M17 3l3 3-3 3"></path><path d="M4 11V9a3 3 0 0 1 3-3h13"></path><path d="M7 21l-3-3 3-3"></path><path d="M20 13v2a3 3 0 0 1-3 3H4"></path>',
    'EMOM': '<circle cx="12" cy="13" r="8"></circle><path d="M12 13V9"></path><path d="M12 13l3 2"></path><path d="M10 2h4"></path>',
    'Tabata': '<path d="M4 18V8"></path><path d="M9 18v-4"></path><path d="M14 18V8"></path><path d="M19 18v-4"></path>',
}

def fmt_key(text):
    """Workout format from a label like 'AMRAP · 12 min', 'For time 20′' or 'Sets &amp; reps'; None if not a format."""
    t = text.lower()
    for k, pre in [('ForTime', 'for time'), ('AMRAP', 'amrap'), ('EMOM', 'emom'), ('Tabata', 'tabata'), ('Standard', 'sets')]:
        if t.startswith(pre):
            return k
    return None

def fmt_color(p, key):
    return FMT_COLOR[key][0 if p['name'] == 'C' else 1]

def fmt_tint(p, key, alpha='1a'):
    return fmt_color(p, key) + (alpha if p['name'] == 'C' else '29')

def fmt_icon_chip(p, text, size=18):
    """Icon-only format chip for tight spots (week tiles); the full label lives in the tooltip and the detail view."""
    k = fmt_key(text)
    return (f'<span role="img" aria-label="{text}" title="{text}" style="width: {size}px; height: {size}px; flex-shrink: 0; border-radius: {size // 2}px; '
            f'background: {fmt_tint(p, k)}; color: {fmt_color(p, k)}; display: inline-flex; align-items: center; justify-content: center">{svg(FMT_ICON[k], size - 6)}</span>')

def fmt_chip(p, text, h=22, size=11):
    """Format badge: format colour + icon. Non-format text falls back to the training tint."""
    k = fmt_key(text)
    c = fmt_color(p, k) if k else p['acc']
    bg = fmt_tint(p, k) if k else p['accTint']
    ic = FMT_ICON[k] if k else I['clock']
    return (f'<span style="height: {h}px; padding: 0 {7 if h < 24 else 9}px; border-radius: {h // 2}px; background: {bg}; color: {c}; font-size: {size}px; font-weight: 700; '
            f'display: inline-flex; align-items: center; gap: 4px; white-space: nowrap">{svg(ic, size + 1)}{text}</span>')

def bp(p, label, primary=True, small=False):
    """Body-part chip: primary = training tint, secondary = outline."""
    h = 22 if small else 24
    if primary:
        return f'<span style="height: {h}px; padding: 0 8px; border-radius: {h//2}px; background: {p["accTint"]}; color: {p["acc"]}; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; white-space: nowrap">{label}</span>'
    return f'<span style="height: {h}px; padding: 0 8px; box-sizing: border-box; border-radius: {h//2}px; border: 1px solid {p["line"]}; color: {p["ink2"]}; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; white-space: nowrap">{label}</span>'

def pill(p, label):
    return f'<span style="height: 22px; padding: 0 8px; border-radius: 11px; background: {p["surf"]}; color: {p["ink2"]}; border: 1px solid {p["line"]}; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; white-space: nowrap">{label}</span>'

def lib_badge(p, kind):
    if kind == 'Mine':
        return f'<span style="padding: 3px 8px; border-radius: 6px; background: {p["mine"]}; color: {p["mineInk"]}; font-size: 12px; font-weight: 600">Mine</span>'
    if kind == 'Shared':
        return f'<span style="padding: 3px 8px; border-radius: 6px; border: 1px solid {p["line"]}; color: {p["ink2"]}; font-size: 12px; font-weight: 600">Shared</span>'
    return f'<span style="padding: 3px 8px; border-radius: 6px; background: {p["sys"]}; color: {p["ink2"]}; font-size: 12px; font-weight: 600">System</span>'

def lib_text(p, kind):
    ic = I['lock'] if kind == 'My library' else I['globe']
    return f'<span style="display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: {p["ink2"]}">{svg(ic,14)}{kind}</span>'

def thumb(color, size=34, radius=8, play=True):
    pl = (f'<span style="position: absolute; right: 3px; bottom: 3px; width: 14px; height: 14px; border-radius: 7px; background: rgba(20,20,20,0.6); color: #FFFFFF; display: flex; align-items: center; justify-content: center">{svg(I["play"],8)}</span>'
          if play else '')
    return f'<span style="position: relative; width: {size}px; height: {size}px; border-radius: {radius}px; background: {color}; flex-shrink: 0">{pl}</span>'

# ---------- table ----------
def th(p, label, sort=None):
    base = f'padding: 0 16px; height: 42px; text-align: left; font-size: 12px; font-weight: 600; color: {p["mute"]}; background: {p["head"]}; border-bottom: 1px solid {p["line"]}'
    if sort is None:
        return f'<th style="{base}">{label}</th>'
    on = sort == 'down'
    return (f'<th style="{base}"><button style="border: none; background: transparent; padding: 0; font: 600 12px \'DM Sans\', sans-serif; color: {p["ink"] if on else p["mute"]}; display: flex; align-items: center; gap: 5px">{label}'
            f'<span style="display: flex; opacity: {1 if on else 0.5}">{svg(I["sortDown"] if on else I["sort"],13)}</span></button></th>')

def td(p, inner, extra=''):
    return f'<td style="padding: 11px 16px; border-bottom: 1px solid {p["line"]}; font-size: 13px; vertical-align: middle{extra}">{inner}</td>'

def table(p, head, rows, footer):
    return (f'<div style="border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.05); border: 1px solid {p["line"]}; background: {p["surf"]}; overflow: hidden">\n'
            f'<table style="width: 100%; border-collapse: collapse">\n<thead><tr>{"".join(head)}</tr></thead>\n<tbody>\n'
            + '\n'.join(f'<tr style="background: {p["surf"]}">{"".join(r)}</tr>' for r in rows)
            + '\n</tbody>\n</table>\n' + pager(p, footer) + '\n</div>')

def pager(p, text):
    return (f'<div style="display: flex; align-items: center; padding: 14px 20px; border-top: 1px solid {p["line"]}">'
            f'<span style="font-size: 12px; color: {p["mute"]}">{text}</span>'
            f'<div style="margin-left: auto; display: flex; align-items: center; gap: 6px">'
            f"<button style=\"height: 30px; padding: 0 14px; border-radius: 10px; border: none; background: transparent; color: {p['ink2']}; font: 600 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap\">{svg(I['chevL'],15)}Previous</button>"
            f'<span style="width: 28px; height: 28px; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.05); background: {p["btn"]}; color: {p["btnInk"]}; font-size: 12px; font-weight: 700; display: flex; align-items: center; justify-content: center">1</span>'
            f"<button style=\"height: 30px; padding: 0 14px; border-radius: 10px; border: none; background: transparent; color: {p['ink2']}; font: 600 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap\">Next{svg(I['chevR'],15)}</button></div></div>")

# ---------- drawer ----------
def overlay():
    return '<div style="position: absolute; top: 0; right: 0; bottom: 0; left: 0; background: rgba(10,10,12,0.45)"></div>\n'

def drawer(p, label, title, sub, body, footer, width=560, tabs=None, head_thumb=None):
    ht = f'<span style="width: 52px; height: 52px; flex-shrink: 0; border-radius: 12px; background: {head_thumb}"></span>\n' if head_thumb else ''
    pad = '22px 24px 16px' if tabs else '22px 24px'
    border = '' if tabs else f'; border-bottom: 1px solid {p["line"]}'
    tabrow = ''
    if tabs:
        names, active = tabs
        t = []
        for i, n in enumerate(names):
            on = i == active
            t.append(f'<a href="#" role="tab" aria-selected="{"true" if on else "false"}" style="padding: 0 2px 11px; margin-bottom: -1px; text-decoration: none; font-size: 14px; color: {p["ink"] if on else p["mute"]}; font-weight: {600 if on else 500}; border-bottom: 2px solid {p["ink"] if on else "transparent"}">{n}</a>')
        tabrow = f'<div role="tablist" aria-label="{label} sections" style="display: flex; gap: 24px; padding: 0 24px; border-bottom: 1px solid {p["line"]}">' + ''.join(t) + '</div>\n'
    return (overlay()
            + f'<aside aria-label="{label}" style="position: absolute; top: 0; right: 0; bottom: 0; width: {width}px; background: {p["surf"]}; box-shadow: -12px 0 40px rgba(0,0,0,0.18); display: flex; flex-direction: column">\n'
            + f'<div style="padding: {pad}; display: flex; align-items: flex-start; gap: 14px{border}">\n{ht}'
            + f"<div style=\"display: flex; flex-direction: column; gap: 4px\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 22px; font-weight: 600\">{title}</span><span style=\"font-size: 13px; color: {p['mute']}\">{sub}</span></div>\n"
            + f'<button aria-label="Close" style="margin-left: auto; width: 34px; height: 34px; border-radius: 10px; border: none; background: transparent; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(I["close"],18)}</button>\n</div>\n'
            + tabrow
            + f'<div style="flex-grow: 1; min-height: 0; overflow: hidden; padding: 20px 24px; display: flex; flex-direction: column; gap: 22px">\n{body}\n</div>\n'
            + f'<div style="padding: 16px 24px; border-top: 1px solid {p["line"]}; display: flex; align-items: center; gap: 8px">{footer}</div>\n</aside>\n')

def section(p, icon, title, inner, aside=''):
    a = f'<span style="margin-left: auto; font-size: 12px; font-weight: 500; color: {p["mute"]}">{aside}</span>' if aside else ''
    return (f'<div style="display: flex; flex-direction: column; gap: 14px"><div style="display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600">'
            f'<span style="display: flex; color: {p["acc"]}">{svg(I[icon],17)}</span>{title}{a}</div>{inner}</div>')

def field(p, label, value, req=False, select=False, muted=False):
    star = f'<span style="color: {p["danger"]}"> *</span>' if req else ''
    chev = f'<span style="margin-left: auto; display: flex; color: {p["mute"]}">{svg(I["chevD"])}</span>' if select else ''
    return (f'<label style="display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500; color: {p["ink2"]}"><span>{label}{star}</span>\n'
            f'<span style="height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["field"]}; display: flex; align-items: center; font-size: 14px; color: {p["mute"] if muted else p["ink"]}">{value}{chev}</span></label>')

def multi(p, label, chips, placeholder='', hint=''):
    inner = ''.join(chips) if chips else f'<span style="font-size: 14px; color: {p["mute"]}">{placeholder}</span>'
    h = f'<span style="font-size: 12px; font-weight: 400; color: {p["mute"]}">{hint}</span>' if hint else ''
    return (f'<div style="display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500; color: {p["ink2"]}"><span>{label}</span>'
            f'<div style="min-height: 40px; padding: 6px 10px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; display: flex; flex-wrap: wrap; align-items: center; gap: 6px">{inner}'
            f'<span style="margin-left: auto; display: flex; color: {p["mute"]}">{svg(I["chevD"])}</span></div>{h}</div>')

def grid2(*cells):
    return '<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px">' + ''.join(cells) + '</div>'

def gchip(p, label):
    return f'<span style="padding: 4px 10px; border-radius: 999px; background: {p["accTint"]}; color: {p["acc"]}; font-size: 12px; font-weight: 600">{label}</span>'

def nchip(p, label):
    return f'<span style="padding: 4px 10px; border-radius: 999px; border: 1px solid {p["line"]}; color: {p["ink2"]}; font-size: 12px; font-weight: 600">{label}</span>'

def frames(p, w_total, figs):
    """Several 1440x900 states side by side, like the recipe drawer board."""
    out = [f'<div style="width: {w_total}px; height: 928px; background: {p["board"]}; display: flex; align-items: flex-start; gap: 60px">']
    for cap, inner in figs:
        out.append(f"<figure style=\"margin: 0; flex-shrink: 0; display: flex; flex-direction: column; gap: 8px\"><figcaption style=\"height: 20px; font: 600 15px/20px 'DM Sans', sans-serif; color: {p['caption']}; white-space: nowrap\">{cap}</figcaption>\n{inner}\n</figure>")
    out.append('</div>')
    return '\n'.join(out)

def write(name, text):
    with open(os.path.join(PROJ, name), 'w') as f:
        f.write(text)
    return name
