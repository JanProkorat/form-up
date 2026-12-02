"""Phase 3: Training templates — mirrors the Plan templates boards (PageTemplate*) for training.
Days hold 0..n session tiles instead of fixed meal rows; the Meals/Nutrition switch becomes
Sessions/Body parts; the library has Sessions, Workouts, Exercises and Templates."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tgen import *
from editor2 import Q, rail, panel, pfield, caps, chip, hint, summary_card, badge, big_chip
from sessions import block, line, level, letter, kind_tag

STRIP = {'C': '#F7F5F1', 'D': '#1B1B1E'}
DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
NOTE_IC = '<rect x="5" y="4" width="14" height="16" rx="2"></rect><path d="M9 9h6"></path><path d="M9 13h6"></path><path d="M9 17h3"></path>'
CHECK = '<path d="M5 12.5l4.5 4.5L19 7.5"></path>'

# session library (name, minutes, blocks, primary, secondary, level)
S = {
    'Full body C': (50, ['A Strength', 'B AMRAP 12′', 'C Tabata 4′'], ['Full body', 'Quads'], ['Chest'], 'Intermediate'),
    'Upper push day': (55, ['A Press', 'B Superset'], ['Chest', 'Shoulders'], ['Triceps'], 'Intermediate'),
    'Mobility reset': (20, ['A Hips & spine'], ['Hips'], ['Lower back'], 'Beginner'),
    'Lower strength': (60, ['A Squat', 'B Hinge'], ['Quads', 'Glutes'], ['Hamstrings'], 'Advanced'),
    'Engine day': (35, ['A For time 20′', 'B EMOM 10′'], ['Full body'], ['Back'], 'Intermediate'),
    'Pull day': (50, ['A Pull', 'B Arms'], ['Back'], ['Biceps'], 'Intermediate'),
    'Core finisher': (15, ['A Core'], ['Core'], [], 'Beginner'),
}
# exercises per block, shown in the tiles (name, dose)
EXL = {  # (letter, block name, format badge or None for sets & reps, [(exercise, dose)])
    'Full body C': [('A', 'Strength', None, [('Back squat', '4×6'), ('Bench press', '4×8')]),
                    ('B', 'Conditioning', 'AMRAP 12′', [('Kettlebell swing', '10'), ('Box jump', '8'), ('Push-up', '6')]),
                    ('C', 'Finisher', 'Tabata 4′', [('Air bike', 'R1·5'), ('Burpee', 'R2·6'), ('Climber', 'R3·7'), ('Jump squat', 'R4·8')])],
    'Upper push day': [('A', 'Press', None, [('Bench press', '4×6'), ('Incline DB press', '3×10'), ('Shoulder press', '3×10')]),
                       ('B', 'Superset', None, [('Lateral raise', '3×15'), ('Rope pushdown', '3×12')])],
    'Mobility reset': [('A', 'Hips &amp; spine', None, [('90/90 switch', '2×8'), ('Cat-cow', '2×10'), ('Hip flexor', '2×45s')])],
    'Lower strength': [('A', 'Squat', None, [('Back squat', '5×5'), ('Split squat', '3×8')]),
                       ('B', 'Hinge', None, [('Romanian DL', '4×8'), ('Hip thrust', '3×10')])],
    'Engine day': [('A', 'Chipper', 'For time 20′', [('Row', '1000 m'), ('Thruster', '50'), ('Pull-up', '30')]),
                   ('B', 'Swings', 'EMOM 10′', [('KB swing', '12'), ('Burpee', '8')])],
    'Core finisher': [('A', 'Core', None, [('Dead bug', '3×10'), ('Side plank', '3×30s')])],
    'Pull day': [('A', 'Pull', None, [('Pull-up', '4×6'), ('Barbell row', '4×8'), ('Face pull', '3×15')]),
                 ('B', 'Arms', None, [('Curl', '3×12'), ('Hammer curl', '3×12')])],
}

WEEK = {'Mon': ['Full body C'], 'Tue': ['Upper push day', 'Mobility reset'], 'Wed': [], 'Thu': ['Core finisher', 'Lower strength'],
        'Fri': ['Engine day'], 'Sat': ['Pull day'], 'Sun': []}
REST = {'Wed', 'Sun'}

# ---------------- shared editor chrome ----------------
def segm(p, items, on, label):
    b = ''.join(f'<button aria-pressed="{"true" if i == on else "false"}" style="height: 24px; padding: 0 10px; border-radius: 6px; border: none; '
                + (f'background: {p["segOn"]}; color: {p["ink"]}; box-shadow: 0 1px 3px rgba(0,0,0,0.12); font-weight: 600' if i == on else f'background: transparent; color: {p["mute"]}; font-weight: 500')
                + f"; font-family: 'DM Sans', sans-serif; font-size: 12px; white-space: nowrap\">{t}</button>" for i, t in enumerate(items))
    return f'<div role="group" aria-label="{label}" style="display: flex; padding: 3px; border-radius: 10px; background: {p["seg"]}">{b}</div>'

def topbar(p, range_on=0, view_on=0, name='Strength base — 8 weeks'):
    q = Q[p['name']]
    ib = lambda lbl, path: f'<button aria-label="{lbl}" title="{lbl}" style="width: 30px; height: 30px; border-radius: 8px; border: 1px solid {p["line"]}; background: {q["bar"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(path, 16)}</button>'
    return (f'<div style="flex-shrink: 0; margin: -22px -24px 2px; padding: 10px 24px; background: {q["bar"]}; border-bottom: 1px solid {p["line"]}; display: flex; align-items: center; gap: 12px">'
            f'<a href="#" aria-label="Back to training templates" title="Back to training templates" style="width: 30px; height: 30px; border-radius: 8px; border: 1px solid {p["line"]}; background: {q["bar"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; text-decoration: none">{svg(I["chevL"], 16)}</a>'
            f'<span style="font-size: 13px; color: {p["mute"]}; white-space: nowrap">Training templates /</span>'
            f"<h1 style=\"margin: 0; font-family: 'Outfit', sans-serif; font-size: 24px; font-weight: 600; white-space: nowrap\">{name}</h1>"
            f'<span style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: {p["mute"]}">{svg(CHECK, 13)}Saved</span>'
            f'<div style="margin-left: auto; display: flex; align-items: center; gap: 8px">{segm(p, ["Week", "Day"], range_on, "Range")}{segm(p, ["Sessions", "Body parts"], view_on, "View")}'
            + ib('Undo', '<path d="M9 14L4 9l5-5"></path><path d="M4 9h11a5 5 0 0 1 0 10h-3"></path>')
            + ib('Redo', '<path d="M15 14l5-5-5-5"></path><path d="M20 9H9a5 5 0 0 0 0 10h3"></path>')
            + f"<button style=\"height: 30px; padding: 0 12px; border-radius: 8px; border: none; background: {p['btn']}; color: {p['btnInk']}; font: 600 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap\">{svg(CHECK, 16)}Save</button></div></div>")

def weeks(p, active=3, total=8):
    def w(n):
        if n == active:
            st = f'background: {p["btn"]}; color: {p["btnInk"]}'
        else:
            st = f'background: {p["surf"]}; color: {p["ink2"]}; border: 1px solid {p["line"]}'
        return f'<a href="#" style="flex-shrink: 0; height: 28px; padding: 0 10px; border-radius: 14px; {st}; text-decoration: none; font-size: 12px; font-weight: 600; display: flex; align-items: center; box-sizing: border-box">Week {n}</a>'
    rb = lambda lbl, ic: f'<button aria-label="{lbl}" style="width: 28px; height: 28px; flex-shrink: 0; border-radius: 14px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; display: flex; align-items: center; justify-content: center">{svg(I[ic], 15)}</button>'
    return (f'<div style="display: flex; align-items: center; gap: 8px">{rb("Earlier weeks", "chevL")}<div style="flex: 1; min-width: 0; display: flex; gap: 8px; overflow: hidden">'
            + ''.join(w(n) for n in range(1, total + 1)) + f'</div>{rb("Later weeks", "chevR")}'
            f'<button aria-label="Add week" style="width: 28px; height: 28px; flex-shrink: 0; border-radius: 14px; border: 1px dashed {p["line"]}; background: transparent; color: {p["mute"]}; display: flex; align-items: center; justify-content: center">{svg(I["plus"], 14)}</button></div>')

def day_head(p, d, note=False):
    nb = (f'<button aria-label="Day note" title="Deload — keep it light" style="width: 22px; height: 22px; border-radius: 6px; border: none; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center; padding: 0">{svg(NOTE_IC, 12)}</button>'
          if note else f'<button aria-label="Add note for {d}" title="Add note for {d}" style="width: 22px; height: 22px; border-radius: 6px; border: none; background: transparent; opacity: 0.55; color: {p["mute"]}; display: flex; align-items: center; justify-content: center; padding: 0">{svg(NOTE_IC, 12)}</button>')
    return f'<div style="display: flex; align-items: center; justify-content: center; gap: 6px"><span style="font-size: 12px; font-weight: 600; color: {p["ink2"]}">{d}</span>{nb}</div>'

def day_total(p, d, view, week=WEEK):
    ss = week[d]
    if not ss:
        return (f'<div style="height: 58px; border-radius: 10px; border: 1px dashed {p["line"]}; color: {p["mute"]}; font-size: 12px; display: flex; align-items: center; justify-content: center">'
                + ('Rest day' if d in REST else 'No session') + '</div>')
    mins = sum(S[s][0] for s in ss)
    if view == 1:
        parts = []
        for s in ss:
            parts += [b for b in S[s][2] if b not in parts]
        more = f'<span style="font-size: 11px; font-weight: 600; color: {p["mute"]}">+{len(parts) - 1}</span>' if len(parts) > 1 else ''
        inner = f'<div style="display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden">{bp(p, parts[0], True, True)}{more}</div>'
    else:
        inner = f'<span style="font-size: 11px; color: {p["mute"]}">{len(ss)} session{"s" if len(ss) > 1 else ""}</span>'
    return (f'<div style="height: 58px; box-sizing: border-box; padding: 8px 10px; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["surf"]}; box-shadow: 0 1px 3px rgba(0,0,0,0.05); display: flex; flex-direction: column; gap: 4px; overflow: hidden">'
            f'<span style="font-size: 13px; color: {p["ink2"]}"><b style="color: {p["ink"]}">{mins}</b> min</span>{inner}</div>')

def strip(p, view, week=WEEK, note_day='Fri'):
    cells = ''.join(day_head(p, d, d == note_day) for d in DAYS) + ''.join(day_total(p, d, view, week) for d in DAYS)
    return f'<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; padding: 12px; border-radius: 16px; background: {STRIP[p["name"]]}">{cells}</div>'

def weight(name):
    """Rough content height of a session tile (lines), used to decide which slot shrinks."""
    return sum(1 + (1 if fmt else 0) + len(exs) for _, _, fmt, exs in EXL[name])

STYLE = {'band': True, 'lanes': True}  # chosen 2026-12-01: header band + warm day lanes (variants.py has the others)

def tile(p, name, view, h=150, selected=False, note=False, flex='1 1 auto'):
    mins, blocks_, pri, sec, lv = S[name]
    bd = f'2px solid {p["ink"]}' if selected else f'1px solid {p["line"]}'
    nt = f'<span title="Has a note for the client" style="position: absolute; top: 9px; right: 9px; display: flex; color: {p["acc"]}">{svg(NOTE_IC, 13)}</span>' if note else ''
    if view == 1:
        body = ('<div style="display: flex; flex-wrap: wrap; gap: 4px">' + ''.join(bp(p, b, True, True) for b in pri)
                + ''.join(bp(p, b, False, True) for b in sec) + '</div>')
    else:
        blocks_html = []
        for L, title, fmt, exs in EXL[name]:
            fb = ''  # format shows as an icon chip next to the block name; words only in the session detail
            head = (f'<div style="display: flex; align-items: center; gap: 4px; min-width: 0">'
                    f'<span style="width: 17px; height: 17px; flex-shrink: 0; border-radius: 5px; background: {p["soft"]}; color: {p["ink"]}; font-size: 10px; font-weight: 700; display: flex; align-items: center; justify-content: center">{L}</span>'
                    f'<span style="flex: 1 1 auto; min-width: 0; font-size: 12px; font-weight: 700; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{title}</span>'
                    + (f'<span style="display: flex">{fmt_icon_chip(p, fmt, 16)}</span>' if fmt else '') + f'</div>{fb}')
            rows = ''.join(f'<div style="display: flex; align-items: baseline; gap: 6px; padding-left: 23px; font-size: 11px; line-height: 1.35; color: {p["ink2"]}"><span style="flex: 1 1 auto; min-width: 0">{e}</span>'
                           f'<span style="flex-shrink: 0; color: {p["mute"]}; font-variant-numeric: tabular-nums; white-space: nowrap">{dose}</span></div>' for e, dose in exs)
            blocks_html.append(f'<div style="display: flex; flex-direction: column; gap: 3px">{head}{rows}</div>')
        body = f'<div style="display: flex; flex-direction: column; gap: 9px">{"".join(blocks_html)}</div>'
    more = f'<span style="font-size: 11px; font-weight: 600; color: {p["mute"]}">+{len(pri) + len(sec) - 1}</span>' if len(pri) + len(sec) > 1 else ''
    foot = (f'<div style="margin-top: auto; padding-top: 8px; border-top: 1px solid {p["line"]}; display: flex; align-items: center; gap: 6px; min-width: 0">'
            f'<span style="font-size: 12px; color: {p["ink2"]}; white-space: nowrap"><b style="color: {p["ink"]}; font-size: 13px">{mins}</b> min</span>'
            f'<span style="margin-left: auto; font-size: 11px; color: {p["mute"]}; white-space: nowrap">{len(EXL[name])} block{"s" if len(EXL[name]) > 1 else ""}</span>'
            + '</div>')
    title = f'<span style="font-size: 14px; font-weight: 700; line-height: 1.25; padding-right: 16px">{name}</span>'
    if STYLE['band']:
        # header band in the training colour, like the client app's Today cards; body stays white
        ntb = f'<span title="Has a note for the client" style="display: flex; color: {p["acc"]}">{svg(NOTE_IC, 13)}</span>' if note else ''
        title = (f'<div style="margin: -11px -11px 0; padding: 10px 11px 9px; background: {p["accTint"]}; display: flex; align-items: flex-start; gap: 6px">'
                 f'<span style="flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px"><span style="font-size: 14px; font-weight: 700; line-height: 1.25">{name}</span>'
                 f'<span style="font-size: 11px; font-weight: 600; color: {p["acc"]}">{mins} min · {len(EXL[name])} block{"s" if len(EXL[name]) > 1 else ""}</span></span>{ntb}</div>')
        nt, foot = '', ''
    return (f'<a href="#" style="position: relative; flex: {flex}; min-height: 0; box-sizing: border-box; padding: 11px 11px 10px; border-radius: 14px; border: {bd}; background: {p["surf"]}; '
            f'box-shadow: 0 1px 2px rgba(20,20,20,0.05), 0 4px 12px rgba(20,20,20,0.04); text-decoration: none; color: {p["ink"]}; display: flex; flex-direction: column; gap: 10px; overflow: hidden">{nt}'
            f'{title}{body}{foot}</a>')

def rest(p, h=150):
    return (f'<div style="flex: 1 1 auto; min-height: {h}px; border-radius: 14px; border: 1.5px dashed {p["line"]}; color: {p["mute"]}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font-size: 12px">'
            f'<span style="display: flex">{svg("<path d=\"M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z\"></path>", 16)}</span>Rest day</div>')

def add_slot(p, h=44, drop=False, label='Add'):
    if drop:
        return (f'<div style="flex-shrink: 0; height: {h}px; border-radius: 12px; border: 1.5px dashed {p["acc"]}; background: {p["accTint"]}; color: {p["acc"]}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font-size: 12px; font-weight: 600">'
                f'{svg(I["plus"], 16)}Drop to add</div>')
    return (f'<button style="flex-shrink: 0; height: {h}px; border-radius: 12px; border: 1.5px dashed {p["line"]}; background: transparent; color: {p["mute"]}; font: 600 12px \'DM Sans\', sans-serif; display: flex; align-items: center; justify-content: center; gap: 5px">'
            f'{svg(I["plus"], 13)}{label}</button>')

SLOT_MIN = 56  # an empty slot next to a filled one shrinks to this

def empty_slot(p, flex, label='Empty', drop=False, rest_day=False):
    if drop:
        st = f'border: 1.5px dashed {p["acc"]}; background: {p["accTint"]}; color: {p["acc"]}; font-weight: 600'
        inner = f'{svg(I["plus"], 15)}Drop to add'
    elif rest_day:
        st = f'border: 1.5px dashed {p["line"]}; color: {p["mute"]}'
        inner = f'<span style="display: flex">{svg("<path d=\"M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z\"></path>", 16)}</span>Rest day'
    else:
        st = f'border: 1.5px dashed {p["line"]}; color: {p["mute"]}'
        inner = label
    if STYLE['lanes'] and not drop:
        # on a tinted lane, empty space is just quiet lane — no box
        st = f'border: 1.5px dashed transparent; color: {p["mute"]}'
        if not rest_day:
            inner = f'<span style="display: flex; opacity: 0.7">{svg(I["plus"], 14)}</span>{label}'
    return (f'<div style="flex: {flex}; min-height: {SLOT_MIN}px; box-sizing: border-box; border-radius: 14px; {st}; display: flex; flex-direction: column; '
            f'align-items: center; justify-content: center; gap: 4px; font-size: 12px">{inner}</div>')

def day_slots(p, d, ss, view, drop_day, selected, empty_label='Empty'):
    """Two slots per day. Empty next to filled -> shrinks; two sessions -> the smaller hugs its content."""
    if not ss and d in REST:  # rest day: one full-height tile, then "+ Add"
        return [empty_slot(p, '1 1 0', drop=(d == drop_day), rest_day=True)]
    slots = list(ss[:2]) + [None] * (2 - len(ss[:2]))
    filled = [s for s in slots if s]
    if not filled:
        flexes = ['1 1 0', '1 1 0']
    elif len(filled) == 1:
        flexes = ['0 0 auto' if s else '1 1 0' for s in slots]  # session hugs its content, empty slot takes the rest
    else:
        big = max(slots, key=weight)
        flexes = ['1 1 auto' if s == big else '0 0 auto' for s in slots]
    out = []
    for i, (s, fl) in enumerate(zip(slots, flexes)):
        if s:
            out.append(tile(p, s, view, 0, selected == (d, s), note=(d, s) == ('Mon', 'Full body C'), flex=fl))
        else:
            drop = d == drop_day and (i == 1 if filled else i == 0)
            out.append(empty_slot(p, fl, empty_label, drop, rest_day=(not filled and i == 0 and d in REST)))
    return out

def new_tile(p):
    """What "+ Add" creates: an empty, named-later session tile that takes library drops."""
    return (f'<div style="flex: 1 1 0; min-height: 150px; box-sizing: border-box; border-radius: 14px; border: 1.5px dashed {p["acc"]}; background: {p["surf"]}; '
            f'box-shadow: 0 0 0 4px {p["accTint"]}; display: flex; flex-direction: column; overflow: hidden">'
            f'<div style="padding: 10px 11px 9px; background: {p["accTint"]}; display: flex; flex-direction: column; gap: 2px">'
            f'<span style="display: flex; align-items: center; font-size: 14px; font-weight: 700; color: {p["mute"]}">New session<span style="width: 1px; height: 16px; margin-left: 2px; background: {p["ink"]}"></span></span>'
            f'<span style="font-size: 11px; font-weight: 600; color: {p["acc"]}">0 min · 0 blocks</span></div>'
            f'<div style="flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 10px; text-align: center; color: {p["acc"]}">'
            f'{svg(I["plus"], 16)}<span style="font-size: 11px; font-weight: 600; line-height: 1.4">Drag workouts, exercises or a saved session here</span></div></div>')

def grid(p, view, week=WEEK, drop_day=None, selected=None, empty_days=None, new_day=None):
    cols = []
    for d in DAYS:
        if empty_days is not None:
            items = day_slots(p, d, [], view, drop_day, selected, 'Drop a session' if d in empty_days else 'Empty')
        else:
            if d == new_day:  # just pressed "+ Add": sessions hug content, the new tile takes the rest
                items = [tile(p, s, view, 0, False, flex='0 0 auto') for s in week[d]] + [new_tile(p)]
            else:
                items = day_slots(p, d, week[d], view, drop_day, selected)
        add = add_slot(p, 38)
        lane = ''
        if STYLE['lanes']:
            add = add.replace(f'border: 1.5px dashed {p["line"]}; background: transparent', f'border: 1px solid {p["line"]}; background: {p["surf"]}', 1)
            rest_lane = d in REST and not (empty_days is None and week[d])
            lane = f'; padding: 6px; border-radius: 16px; background: {STRIP[p["name"]] if not rest_lane else "transparent"}' + (f'; border: 1.5px dashed {p["line"]}' if rest_lane else '')
        items.append(add)
        cols.append(f'<div style="display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; box-sizing: border-box{lane}">' + ''.join(items) + '</div>')
    # day lanes fill the editor height; sessions stretch, "+ Add" sits at the bottom
    return f'<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); align-items: stretch; gap: 8px; padding: 0 12px 4px; flex: 1 1 auto; min-height: 0; overflow: hidden">{"".join(cols)}</div>'

def load_bar(p):
    counts = [('Quads', 3), ('Full body', 3), ('Glutes', 2), ('Chest', 2), ('Back', 2), ('Shoulders', 1), ('Hamstrings', 1), ('Core', 0)]
    cells = ''.join(f'<span style="display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: {p["ink2"] if n else p["mute"]}">{bp(p, b, n > 1, True) if n else bp(p, b, False, True)}<b style="color: {p["ink"] if n else p["danger"]}">{n}×</b></span>' for b, n in counts)
    return (f'<div style="flex-shrink: 0; margin: 0 -24px -22px; padding: 12px 24px; border-top: 1px solid {p["line"]}; background: {Q[p["name"]]["bar"]}; display: flex; align-items: center; gap: 14px; flex-wrap: wrap">'
            f'<span style="font-size: 12px; font-weight: 600; color: {p["ink2"]}">This week</span>{cells}'
            f'<span style="margin-left: auto; font-size: 12px; color: {p["mute"]}">Filled = main muscle 2× or more · 0× = not trained</span></div>')

# ---------------- left panel ----------------
LIB_ITEMS = {
    'Sessions': [(n, f'{v[0]} min · {len(v[1])} block{"s" if len(v[1]) > 1 else ""}', v[2]) for n, v in S.items()],
    'Workouts': [('Upper push A', 'Sets &amp; reps · 45 min', ['Chest']), ('Conditioning', 'AMRAP · 12 min', ['Glutes']), ('Swing EMOM', 'EMOM · 10 min', ['Full body']),
                 ('Finisher', 'Tabata · 4 min', ['Full body']), ('Engine chipper', 'For time · cap 20 min', ['Full body']), ('Glute builder', 'Sets &amp; reps · 35 min', ['Glutes'])],
    'Templates': [('Hypertrophy — 12 weeks', '12 wks · 5 days', ['Gain muscle']), ('Beginner — 6 weeks', '6 wks · 3 days', ['Fitness']), ('Fat loss circuits', '8 wks · 4 days', ['Lose fat'])],
}

def library(p, which='Sessions'):
    q = Q[p['name']]
    pills = ''.join(f"<button style=\"flex: 1 1 0; min-width: 0; height: 30px; padding: 0; border-radius: 15px; font: 600 12px 'DM Sans', sans-serif; "
                    + (f'background: {p["btn"]}; color: {p["btnInk"]}; border: none' if t == which else f'background: {q["ctl"]}; color: {p["ink2"]}; border: 1px solid {p["line"]}')
                    + f'">{t}</button>' for t in ['Sessions', 'Workouts', 'Exercises', 'Templates'])
    srch = search(p, f'Search {which.lower()}…', 240).replace(f'background: {p["field"]}', f'background: {q["ctl"]}', 1)
    filt = (f'<button aria-label="Filters" style="width: 36px; height: 36px; flex-shrink: 0; border-radius: 10px; border: 1px solid {p["line"]}; background: {q["ctl"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">'
            + svg('<path d="M4 7h10"></path><path d="M18 7h2"></path><circle cx="16" cy="7" r="2"></circle><path d="M4 17h4"></path><path d="M12 17h8"></path><circle cx="10" cy="17" r="2"></circle>', 16) + '</button>')
    hints = {'Sessions': 'Drag onto a day, or select a day and press +. A day can hold several sessions.',
             'Workouts': 'Drop on a day to start a new session with it, or onto a session to add it as a block.',
             'Exercises': 'Drop on a day to start a new session, or onto a session to add it as a block.',
             'Templates': 'Drop on a week to copy that template’s weeks from there. You can undo it.'}
    icon = {'Sessions': 'session', 'Workouts': 'workout', 'Templates': 'tplan'}[which]
    cards = ''.join(
        f'<div style="display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 6px; border-radius: 12px; border: 1px solid {p["line"]}; background: {q["card"]}; box-shadow: 0 1px 3px rgba(0,0,0,0.05); cursor: grab">'
        f'<span style="display: flex; color: {p["mute"]}">{svg(I["drag"], 14)}</span><span style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 9px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I[icon], 17)}</span>'
        f'<span style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px"><span style="font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{n}</span>'
        f'<span style="font-size: 11px; color: {p["mute"]}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{s} · {", ".join(b)}</span></span>'
        f'<button aria-label="Add {n}" style="width: 28px; height: 28px; flex-shrink: 0; border-radius: 14px; border: 1px solid {p["line"]}; background: {q["ctl"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(I["plus"], 14)}</button></div>'
        for n, s, b in LIB_ITEMS[which])
    return (f'<div style="display: flex; gap: 6px">{pills}</div><div style="display: flex; gap: 8px">{srch}{filt}</div>' + hint(p, hints[which])
            + f'<div style="display: flex; flex-direction: column; gap: 7px">{cards}</div>')

GOALS = ['Gain muscle', 'Lose fat', 'Strength', 'Endurance', 'Mobility', 'Fitness', 'Health']

def info(p):
    q = Q[p['name']]
    goals = '<div style="display: flex; flex-wrap: wrap; gap: 6px">' + ''.join(chip(p, g, g == 'Strength') for g in GOALS) + '</div>'
    lv = '<div style="display: flex; flex-wrap: wrap; gap: 6px">' + ''.join(chip(p, l, l == 'Intermediate') for l in ['Beginner', 'Intermediate', 'Advanced']) + '</div>'
    days = '<div style="display: flex; gap: 5px">' + ''.join(
        f'<button aria-pressed="{"true" if d not in REST else "false"}" style="width: 34px; height: 30px; border-radius: 8px; font: 600 12px \'DM Sans\', sans-serif; '
        + (f'background: {q["chipOn"]}; color: {q["chipOnInk"]}; border: 1px solid {q["chipOn"]}' if d not in REST else f'background: {q["chipOff"]}; color: {q["chipOffInk"]}; border: 1px solid {p["line"]}')
        + f'">{d[0]}</button>' for d in DAYS) + '</div>'
    CH = ''.join(bp(p, b, True, True) for b in ['Quads', 'Full body', 'Chest', 'Back']) + bp(p, 'Core · 0×', False, True)
    foot = (f'<div style="margin-top: auto; padding-top: 10px; border-top: 1px solid {p["line"]}; display: flex; align-items: center; gap: 14px; font-size: 12px; color: {p["ink2"]}">'
            f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg("<circle cx=\"9\" cy=\"8\" r=\"3.5\"></circle><path d=\"M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5\"></path>", 14)}<b>4</b> clients</span>'
            f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg(I["lock"], 14)}Private · only you</span></div>')
    return (pfield(p, 'Template name', 'Strength base — 8 weeks', req=True) + pfield(p, 'Description', 'Four to five days, heavy lifts early in the week, conditioning on Friday.', multiline=True)
            + caps(p, 'GOAL') + goals + caps(p, 'LEVEL') + lv + caps(p, 'TRAINING DAYS') + days
            + hint(p, 'Days left out show as rest days in the editor.')
            + summary_card(p, '270', 'min / week', [('Sessions', '6'), ('Days', '5'), ('Avg', '45 min')], CH, 'WEEK 3 · TRAINING LOAD') + foot)

def editor_page(p, main_inner, tab='lib', which='Sessions', collapsed=False):
    tabs = (('TEMPLATE INFO', None), ('LIBRARY', 'tplan'))
    body = info(p) if tab == 'info' else library(p, which)
    pnl = panel(p, 'info' if tab == 'info' else 'ex', body, tabs, ('Template info', 'Library'))
    main = (f'<div style="position: relative; flex-grow: 1; min-width: 0; height: 900px; padding: 22px 24px; box-sizing: border-box; '
            f'background: radial-gradient(640px 280px at 88% 0%, {p["glow1"]}, transparent 70%), {p["page"]}; display: flex; flex-direction: column; gap: 14px; overflow: hidden">'
            + main_inner + '</div>')
    return (f'<div style="position: relative; width: 1440px; height: 900px; display: flex; background: {p["page"]}; font-family: \'DM Sans\', sans-serif; color: {p["ink"]}; overflow: hidden">'
            + rail(p, 'Training templates') + pnl + main + '</div>')

def week_main(p, view=0, drop_day=None, selected=None, empty=None):
    wk = {d: [] for d in DAYS} if empty is not None else WEEK
    inner = topbar(p, 0, view) + weeks(p) + strip(p, view, wk, note_day=None if empty is not None else 'Fri') + grid(p, view, drop_day=drop_day, selected=selected, empty_days=empty)
    if view == 1:
        inner += load_bar(p)
    return inner

def overlay_card(p, inner, top=170, left=150, width=640):
    return (f'<div style="position: absolute; top: {top}px; left: {left}px; width: {width}px; z-index: 5; border-radius: 18px; border: 1px solid {p["line"]}; background: {p["surf"]}; '
            f'box-shadow: 0 24px 60px rgba(0,0,0,0.22); padding: 20px 22px; display: flex; flex-direction: column; gap: 12px">{inner}</div>')

def session_popover(p):
    rows = ''.join(
        f'<div style="display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid {p["line"]}">{letter(p, L)}'
        f'<span style="font-size: 14px; font-weight: 600">{t}</span>{kind_tag(p, k)}<span style="margin-left: auto; display: flex; align-items: center; gap: 8px">{badge(p, f)}'
        f'<span style="font-size: 12px; color: {p["mute"]}">~{m} min</span></span></div>'
        for L, t, k, f, m in [('A', 'Strength', 'Workout', 'Sets &amp; reps', 25), ('B', 'Conditioning', 'Workout', 'AMRAP · 12 min', 12), ('C', 'Finisher', 'Workout', 'Tabata · 4 min', 4)])
    day = lambda d, on: (f'<button aria-pressed="{"true" if on else "false"}" style="width: 36px; height: 36px; border-radius: 10px; font: 600 13px \'DM Sans\', sans-serif; '
                         + (f'background: {p["btn"]}; color: {p["btnInk"]}; border: none' if on else f'background: {p["surf"]}; color: {p["ink"]}; border: 1px solid {p["line"]}') + f'">{d}</button>')
    copy = (f'<div style="display: flex; align-items: center; gap: 6px">' + ''.join(day(d[0], d in ('Wed', 'Sat')) for d in DAYS)
            + f'<span style="margin-left: auto">{btn_secondary(p, "Copy", None, 36)}</span></div>')
    inner = (f'<div style="display: flex; align-items: flex-start"><div style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 12px; color: {p["mute"]}">Mon · week 3</span>'
             f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 22px; font-weight: 600\">Full body C · ~50 min</span></div>"
             f'<button aria-label="Close" style="margin-left: auto; width: 32px; height: 32px; border: none; background: transparent; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(I["close"], 18)}</button></div>'
             f'<div style="display: flex; flex-wrap: wrap; gap: 4px">{bp(p, "Full body", True, True)}{bp(p, "Quads", True, True)}{bp(p, "Chest", False, True)}{level(p, "Intermediate")}</div>'
             f'<div style="display: flex; flex-direction: column">{rows}</div>'
             f'<div style="display: flex; gap: 8px">{btn_secondary(p, "Open in session editor", "pencil", 36)}{btn_secondary(p, "Swap session", "repeat", 36)}'
             f'<span style="margin-left: auto">{btn_secondary(p, "Remove from day", "trash", 36).replace(p["ink"] + "; font", p["danger"] + "; font", 1)}</span></div>'
             f'<span style="font-size: 13px; font-weight: 600; color: {p["ink2"]}">Note for the client</span>'
             f'<span style="min-height: 44px; padding: 11px 14px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; font-size: 14px; color: {p["ink"]}">Warm up 10 min on the bike before block A.</span>'
             f'<span style="font-size: 13px; font-weight: 600; color: {p["ink2"]}">Copy this session to</span>{copy}'
             f'<span style="font-size: 12px; color: {p["mute"]}">Changes here stay in this template. To change the library session, open it in the session editor.</span>')
    return overlay_card(p, inner, top=160, left=40, width=600)

def drop_dialog(p):
    inner = (f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 22px; font-weight: 600\">Friday already has a session</span>"
             f'<span style="font-size: 14px; line-height: 1.5; color: {p["ink2"]}">You are copying <b style="color: {p["ink"]}">Mon · Full body C</b> (50 min) onto <b style="color: {p["ink"]}">Fri</b>. What should happen with what is there now?</span>'
             f'<span style="font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["mute"]}">FRI · NOW</span>'
             f'<div style="display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid {p["line"]}; border-bottom: 1px solid {p["line"]}">'
             f'<span style="width: 30px; height: 30px; border-radius: 8px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I["session"], 15)}</span>'
             f'<span style="font-size: 14px; font-weight: 600">Engine day</span><span style="margin-left: auto; font-size: 13px; color: {p["mute"]}">35 min</span></div>'
             f'<div style="padding: 12px 14px; border-radius: 12px; background: {p["accTint"]}; font-size: 13px; line-height: 1.55; color: {p["ink2"]}">'
             f'<b style="color: {p["acc"]}">Replace</b> — Friday becomes Full body C only (50 min).<br><b style="color: {p["acc"]}">Add as second session</b> — Full body C is added after Engine day (85 min that day).</div>'
             f'<div style="display: flex; align-items: center; gap: 8px; padding-top: 4px"><button style="height: 40px; padding: 0 14px; border: none; background: transparent; color: {p["ink"]}; font: 600 14px \'DM Sans\', sans-serif">Cancel</button>'
             f'<span style="margin-left: auto"></span>{btn_secondary(p, "Add as second session")}{btn_primary(p, "Replace", None)}</div>')
    return (f'<div style="position: absolute; inset: 0; z-index: 4; background: rgba(10,10,12,0.45)"></div>' + overlay_card(p, inner, top=250, left=150, width=560))

def day_main(p):
    q = Q[p['name']]
    chipd = lambda d, on: (f'<button aria-pressed="{"true" if on else "false"}" style="height: 30px; padding: 0 11px; border-radius: 15px; font: 600 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 6px; '
                           + (f'background: {p["btn"]}; color: {p["btnInk"]}; border: none' if on else f'background: {p["surf"]}; color: {p["ink"]}; border: 1px solid {p["line"]}')
                           + f'">{d}<span style="width: 6px; height: 6px; border-radius: 3px; background: {p["mute"] if d in REST else p["acc"]}"></span></button>')
    nav = (f'<div style="display: flex; align-items: center; gap: 12px"><button aria-label="Previous week" style="width: 30px; height: 30px; border-radius: 15px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; display: flex; align-items: center; justify-content: center">{svg(I["chevL"], 15)}</button>'
           f"<span style=\"display: flex; flex-direction: column\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 20px; font-weight: 600\">Week 3</span><span style=\"font-size: 12px; color: {p['mute']}\">of 8 weeks</span></span>"
           f'<button aria-label="Next week" style="width: 30px; height: 30px; border-radius: 15px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; display: flex; align-items: center; justify-content: center">{svg(I["chevR"], 15)}</button>'
           f'<span style="margin-left: auto; display: flex; gap: 6px">' + ''.join(chipd(d, d == 'Mon') for d in DAYS) + '</span></div>')
    total = (f'<div style="border-radius: 14px; border: 1px solid {p["line"]}; background: {p["surf"]}; overflow: hidden"><div style="display: flex; align-items: center; gap: 12px; padding: 10px 16px">'
             f'<span style="font-size: 13px; font-weight: 700">Day total</span><span style="font-size: 13px; color: {p["ink2"]}"><b style="color: {p["ink"]}">50</b> min · 1 session</span>'
             f'{bp(p, "Full body", True, True)}{bp(p, "Quads", True, True)}{bp(p, "Chest", False, True)}'
             f'<span style="margin-left: auto; display: flex; gap: 8px">{btn_secondary(p, "Add", "plus", 32)}{btn_secondary(p, "Add day note", None, 32)}</span></div></div>')
    sess = (f'<section style="border-radius: 16px; background: {STRIP[p["name"]]}; padding: 12px; display: flex; flex-direction: column; gap: 10px; overflow: hidden; flex: 1 1 auto; min-height: 0">'
            f'<div style="display: flex; align-items: center; gap: 10px"><span style="display: flex; color: {p["mute"]}">{svg(I["drag"], 14)}</span>'
            f'<span style="font-size: 16px; font-weight: 700">Full body C</span><span style="font-size: 13px; color: {p["ink2"]}">~50 min · 3 blocks</span>'
            f'<span style="margin-left: auto; display: flex; gap: 8px">{btn_secondary(p, "Open in session editor", "pencil", 32)}'
            f'<button aria-label="Remove session" style="width: 32px; height: 32px; border-radius: 8px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["mute"]}; display: flex; align-items: center; justify-content: center">{svg(I["trash"], 15)}</button></span></div>'
            + block(p, 'A', 'Strength', 'Workout · Lower strength', 'Sets &amp; reps', 25, [line(p, '', 'Back squat', '4 × 6 · 80 kg', None, True), line(p, '', 'Bench press', '4 × 8 · 45 kg')])
            + block(p, 'B', 'Conditioning', 'Workout · Conditioning', 'AMRAP · 12 min', 12, [line(p, '10', 'Kettlebell swing', '24 kg', None, True), line(p, '8', 'Box jump', '60 cm box'), line(p, '6', 'Push-up', '')])
            + block(p, 'C', 'Finisher', 'Workout · Finisher', 'Tabata · 4 min', 4, [line(p, 'R1·5', 'Air bike', 'max calories', None, True), line(p, 'R2·6', 'Burpee', 'max reps')])
            + f'<div style="display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["surf"]}; font-size: 13px; color: {p["ink2"]}"><span style="display: flex; color: {p["acc"]}">{svg(NOTE_IC, 14)}</span>Warm up 10 min on the bike before block A.</div>'
            + '</section>')
    return topbar(p, 1, 0) + nav + total + sess

# ---------------- list + new drawer ----------------
TT = [('Strength base — 8 weeks', 'Heavy lifts early in the week, conditioning on Friday', 'Strength', 8, 5, 45, 4, 'Today'),
      ('Hypertrophy — 12 weeks', 'Upper / lower split, volume rises every block', 'Gain muscle', 12, 5, 55, 6, '2 days ago'),
      ('Fat loss circuits', 'Short full-body circuits and two easy cardio days', 'Lose fat', 8, 4, 40, 9, 'Last week'),
      ('Beginner — 6 weeks', 'Learn the main lifts, three days a week', 'Fitness', 6, 3, 40, 3, '12 Nov'),
      ('Mobility & core', 'Daily short sessions for desk workers', None, 4, 6, 20, 1, '3 Nov'),
      ('Half marathon support', 'Strength twice a week next to the running plan', 'Endurance', 10, 2, 35, 0, 'Oct')]

def goal_pill(p, g):
    if not g:
        return f'<span style="height: 28px; padding: 0 10px; border-radius: 14px; border: 1px dashed {p["line"]}; color: {p["mute"]}; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center">+ Set goal</span>'
    return (f'<span style="height: 28px; padding: 0 10px; border-radius: 14px; border: 1px solid {p["line"]}; color: {p["ink"]}; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap">'
            f'<span style="width: 7px; height: 7px; border-radius: 4px; background: {p["acc"]}"></span>{g}</span>')

def list_main(p):
    head = [th(p, 'Template'), th(p, 'Goal'), th(p, 'Length'), th(p, 'Days / week'), th(p, 'Avg session'), th(p, 'Used by'), th(p, 'Edited'), th(p, '')]
    rows = []
    for n, d, g, wk, days, avg, used, ed in TT:
        tile_ = f'<span style="width: 38px; height: 38px; border-radius: 10px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{svg(I["tplan"], 18)}</span>'
        rows.append([td(p, f'<div style="display: flex; align-items: center; gap: 12px">{tile_}<span style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 14px; font-weight: 600">{n}</span><span style="font-size: 12px; color: {p["mute"]}">{d}</span></span></div>'),
                     td(p, goal_pill(p, g)), td(p, f'{wk} weeks', '; white-space: nowrap'), td(p, f'<b>{days}</b> days', '; white-space: nowrap'),
                     td(p, f'<b>{avg}</b> min', '; white-space: nowrap'),
                     td(p, f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg("<circle cx=\"9\" cy=\"8\" r=\"3.5\"></circle><path d=\"M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5\"></path>", 14)}{used}</span>' if used else '—', f'; color: {p["ink2"]}'),
                     td(p, ed, f'; color: {p["ink2"]}; white-space: nowrap'),
                     td(p, f'<button aria-label="More for {n}" style="width: 30px; height: 30px; border: none; background: transparent; color: {p["mute"]}; font-size: 18px; font-weight: 700">···</button>')])
    top = eyebrow_title(p, 'Training templates', 'Reusable training plans — build once, assign to any client', btn_primary(p, 'New template'))
    filters = (f'<div style="display: flex; align-items: center; gap: 10px">{search(p, "Search templates…")}'
               + filter_chip(p, 'Goal') + filter_chip(p, 'Length') + filter_chip(p, 'Days per week') + filter_chip(p, 'In use') + '</div>')
    return top + filters + table(p, head, rows, 'Viewing 6 of 6')

def new_drawer(p):
    lab = lambda t, req=False, opt='': (f'<span style="font-size: 14px; font-weight: 600; color: {p["ink"]}">{t}' + (f'<span style="color: {p["danger"]}"> *</span>' if req else '')
                                       + (f'<span style="font-weight: 400; color: {p["mute"]}"> {opt}</span>' if opt else '') + '</span>')
    blk = lambda *parts: '<div style="display: flex; flex-direction: column; gap: 8px">' + ''.join(parts) + '</div>'
    hintp = lambda t: f'<span style="font-size: 13px; color: {p["mute"]}">{t}</span>'
    sq = lambda t: f'<button aria-label="{t}" style="width: 44px; height: 44px; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; display: flex; align-items: center; justify-content: center">{svg(I["plus"] if t == "More" else "<path d=\"M5 12h14\"></path>", 18)}</button>'
    stepper = (f'<div style="display: flex; align-items: center; gap: 14px">{sq("Fewer")}<span style="font-family: \'Outfit\', sans-serif; font-size: 26px; font-weight: 600">8</span>{sq("More")}'
               f'<span style="font-size: 14px; color: {p["mute"]}">weeks · 56 days</span></div>')
    days = '<div style="display: flex; flex-wrap: wrap; gap: 8px">' + ''.join(big_chip(p, d, d not in REST) for d in DAYS) + '</div>'
    body = '\n'.join([
        blk(lab('Name', True), f'<span style="height: 42px; padding: 0 14px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; display: flex; align-items: center; font-size: 15px">Strength base — 8 weeks</span>'),
        blk(lab('Description'), f'<span style="min-height: 58px; padding: 11px 14px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; font-size: 15px; line-height: 1.4">Heavy lifts early in the week, conditioning on Friday.</span>'),
        blk(lab('Goal', True), '<div style="display: flex; flex-wrap: wrap; gap: 8px">' + ''.join(big_chip(p, g, g == 'Strength') for g in GOALS[:5]) + '</div>', hintp('We suggest this template for clients with the same goal.')),
        blk(lab('Number of weeks', True), stepper),
        blk(lab('Training days'), days, hintp('Optional. The other days become rest days in the editor; you can change them later.')),
        blk(lab('Level'), '<div style="display: flex; flex-wrap: wrap; gap: 8px">' + ''.join(big_chip(p, l, l == 'Intermediate') for l in ['Beginner', 'Intermediate', 'Advanced']) + '</div>'),
    ])
    footer = '<span style="margin-left: auto"></span>' + btn_secondary(p, 'Cancel') + btn_primary(p, 'Create &amp; open editor', None)
    return drawer(p, 'New template', 'New template', 'Set the frame — you’ll fill the sessions in the editor', body, footer).replace(
        'padding: 20px 24px; display: flex; flex-direction: column; gap: 22px', 'padding: 18px 24px; display: flex; flex-direction: column; gap: 18px')

if __name__ == '__main__':
    out = []
    for p in PALS:
        n = p['name']
        W = lambda stem, title, body: out.append(write(f'{stem}{n}.dc.html', doc(p, title, body)))
        W('PageTrainingTemplates', 'Training templates', shell(p, 'Training templates', list_main(p)))
        W('PageTrainingTemplateNew', 'New training template', shell(p, 'Training templates', list_main(p), new_drawer(p)))
        W('PageTrainingTemplateEditorEmpty', 'Training template editor empty',
          editor_page(p, week_main(p, 0, drop_day='Thu', empty={'Mon', 'Tue', 'Thu', 'Fri', 'Sat'}), 'lib', 'Templates'))
        W('PageTrainingTemplateEditor', 'Training template editor', editor_page(p, week_main(p, 0, drop_day='Sat'), 'lib', 'Sessions'))
        W('PageTrainingTemplateBodyParts', 'Training template body parts', editor_page(p, week_main(p, 1), 'lib', 'Sessions'))
        W('PageTrainingTemplateSession', 'Training template session', editor_page(p, week_main(p, 0, selected=('Mon', 'Full body C')) + session_popover(p), 'lib', 'Sessions'))
        W('PageTrainingTemplateDay', 'Training template day', editor_page(p, day_main(p), 'lib', 'Workouts'))
        W('PageTrainingTemplateCardDrop', 'Training template card drop', editor_page(p, week_main(p, 0, selected=('Fri', 'Engine day')) + drop_dialog(p), 'lib', 'Sessions'))
        W('PageTrainingTemplateInfo', 'Training template info', editor_page(p, week_main(p, 0), 'info'))
    print('\n'.join(out))
