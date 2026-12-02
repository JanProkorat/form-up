"""Four session-first editor layouts for comparison (not published)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ttemplates as T
from ttemplates import *
from sessions import block, line, letter, kind_tag
from editor2 import Q

ICON_ONLY = lambda p, f: fmt_icon_chip(p, f, 18)

def fmts_of(name):
    return [f for _, _, f, _ in EXL[name] if f]

def lane(p):
    return T.STRIP[p['name']]

def card_head(p, name, extra=''):
    mins = S[name][0]; nb = len(EXL[name])
    return (f'<div style="padding: 9px 12px; background: {p["accTint"]}; display: flex; align-items: center; gap: 8px">'
            f'<b style="font-size: 14px">{name}</b><span style="font-size: 12px; font-weight: 600; color: {p["acc"]}">{mins} min · {nb} block{"s" if nb > 1 else ""}</span>{extra}</div>')

# ---------- A · agenda rows ----------
def A(p):
    rows = []
    for d in DAYS:
        ss = WEEK[d]
        tot = sum(S[s][0] for s in ss)
        label = (f'<div style="width: 92px; flex-shrink: 0; display: flex; flex-direction: column; gap: 2px; padding-top: 10px">'
                 f'<b style="font-size: 14px">{d}</b><span style="font-size: 12px; color: {p["mute"]}">{f"{tot} min" if ss else "Rest day"}</span></div>')
        if not ss:
            rows.append(f'<div style="display: flex; gap: 12px; align-items: center">{label}<div style="flex: 1; height: 36px; border-radius: 12px; border: 1.5px dashed {p["line"]}; display: flex; align-items: center; padding: 0 14px; font-size: 12px; color: {p["mute"]}">Rest · drop a session to train this day</div></div>')
            continue
        cards = ''
        for s in ss:
            cols = ''.join(
                f'<div style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 3px; padding: 0 12px; border-left: 1px solid {p["line"]}">'
                f'<div style="display: flex; align-items: center; gap: 6px">{letter(p, L).replace("30px", "20px").replace("15px", "10px").replace("font-size: 13px", "font-size: 10px")}<b style="font-size: 12px">{t}</b>{ICON_ONLY(p, f) if f else ""}</div>'
                + ''.join(f'<div style="display: flex; gap: 6px; font-size: 11px; color: {p["ink2"]}"><span style="flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{e}</span><span style="color: {p["mute"]}">{q}</span></div>' for e, q in exs[:4])
                + '</div>' for L, t, f, exs in EXL[s])
            cards += (f'<div style="flex: {len(EXL[s])} 1 0; min-width: 0; border-radius: 14px; border: 1px solid {p["line"]}; background: {p["surf"]}; overflow: hidden">'
                      f'{card_head(p, s)}<div style="display: flex; padding: 10px 0">{cols}</div></div>')
        add = f'<button style="width: 40px; flex-shrink: 0; border-radius: 12px; border: 1.5px dashed {p["line"]}; background: transparent; color: {p["mute"]}">{svg(I["plus"], 15)}</button>'
        rows.append(f'<div style="display: flex; gap: 12px; align-items: stretch">{label}<div style="flex: 1; min-width: 0; display: flex; gap: 10px">{cards}{add}</div></div>')
    return T.topbar(p) + T.weeks(p) + f'<div style="display: flex; flex-direction: column; gap: 10px; overflow: hidden">{"".join(rows)}</div>'

# ---------- B · program board ----------
SHIFT = {1: {'Thu': ['Lower strength']}, 2: {}, 4: {}, 5: {'Fri': ['Engine day', 'Mobility reset']}, 6: {'Sat': []}}
def week_of(n):
    w = dict(WEEK); w.update(SHIFT.get(n, {})); return w

def chip(p, s, sel=False):
    icons = ''.join(ICON_ONLY(p, f) for f in fmts_of(s))
    bd = f'2px solid {p["ink"]}' if sel else f'1px solid {p["line"]}'
    return (f'<div style="border-radius: 10px; border: {bd}; background: {p["surf"]}; overflow: hidden">'
            f'<div style="height: 4px; background: {p["acc"]}"></div><div style="padding: 6px 8px; display: flex; flex-direction: column; gap: 3px">'
            f'<span style="font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{s}</span>'
            f'<span style="display: flex; align-items: center; gap: 4px; font-size: 11px; color: {p["mute"]}">{S[s][0]} min<span style="margin-left: auto; display: flex; gap: 3px">{icons}</span></span></div></div>')

def B(p, with_panel=True):
    head = '<span></span>' + ''.join(f'<span style="text-align: center; font-size: 12px; font-weight: 600; color: {p["ink2"]}">{d}</span>' for d in DAYS) + f'<span style="font-size: 12px; font-weight: 600; color: {p["ink2"]}; text-align: right">Load</span>'
    rows = ''
    for n in range(1, 7):
        w = week_of(n)
        cur = n == 3
        tot = sum(S[s][0] for d in DAYS for s in w[d])
        dot = (f'<span style="width: 8px; height: 8px; border-radius: 4px; background: {"#3F7D2A" if p["name"] == "C" else "#8CC152"}"></span>' if n <= 2
               else f'<span style="width: 8px; height: 8px; box-sizing: border-box; border-radius: 4px; border: 1.5px solid {p["acc"]}"></span>')
        lab = (f'<div style="display: flex; flex-direction: column; gap: 2px; padding: 6px 0"><span style="display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 700">{dot}Week {n}</span>'
               f'<span style="font-size: 11px; color: {p["mute"]}">{"published" if n <= 2 else "draft"}</span></div>')
        cells = ''
        for d in DAYS:
            ss = w[d]
            inner = ''.join(chip(p, s, cur and d == 'Mon') for s in ss) or (
                f'<div style="height: 100%; min-height: 50px; border-radius: 10px; border: 1.5px dashed {p["line"]}; display: flex; align-items: center; justify-content: center; font-size: 11px; color: {p["mute"]}">{"Rest" if d in REST else "+"}</div>')
            cells += f'<div style="display: flex; flex-direction: column; gap: 4px">{inner}</div>'
        bar = f'<div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px; padding-top: 6px"><b style="font-size: 13px">{tot}′</b><span style="width: 44px; height: 5px; border-radius: 3px; background: {p["line"]}; overflow: hidden"><span style="display: block; width: {min(100, tot / 3)}%; height: 100%; background: {p["acc"]}"></span></span></div>'
        bg = f'background: {lane(p)}; ' if cur else ''
        rows += f'<div style="display: grid; grid-template-columns: 84px repeat(7, minmax(0, 1fr)) 56px; gap: 6px; padding: 6px 8px; border-radius: 12px; {bg}">{lab}{cells}{bar}</div>'
    board = (T.topbar(p).replace('>Week</button>', '>Program</button>', 1)
             + f'<div style="display: grid; grid-template-columns: 84px repeat(7, minmax(0, 1fr)) 56px; gap: 6px; padding: 0 8px">{head}</div>'
             + f'<div style="display: flex; flex-direction: column; gap: 4px; overflow: hidden">{rows}</div>'
             + hint(p, 'Drag a session to another day or week · Alt-drag copies it · click to edit'))
    if not with_panel:
        return board
    q = Q[p['name']]
    blocks = ''.join(
        f'<div style="padding: 10px 0; border-top: 1px solid {p["line"]}; display: flex; flex-direction: column; gap: 4px">'
        f'<div style="display: flex; align-items: center; gap: 8px">{letter(p, L)}<b style="font-size: 14px">{t}</b>{fmt_chip(p, f) if f else ""}</div>'
        + ''.join(f'<div style="display: grid; grid-template-columns: 1fr 70px; gap: 6px; padding-left: 38px; font-size: 13px"><span>{e}</span><span style="text-align: right; font-weight: 600">{q2}</span></div>' for e, q2 in exs)
        + '</div>' for L, t, f, exs in EXL['Full body C'])
    panel = (f'<aside style="position: absolute; top: 60px; right: 0; bottom: 0; width: 380px; background: {p["surf"]}; border-left: 1px solid {p["line"]}; box-shadow: -12px 0 30px rgba(0,0,0,0.10); padding: 18px 20px; box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; overflow: hidden">'
             f'<div style="display: flex; align-items: center"><span style="font-size: 12px; color: {p["mute"]}">Week 3 · Mon</span><span style="margin-left: auto; color: {p["ink2"]}">{svg(I["close"], 16)}</span></div>'
             f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 22px; font-weight: 600\">Full body C</span>"
             f'<span style="font-size: 13px; color: {p["ink2"]}">~50 min · 3 blocks · {bp(p, "Full body", True, True)} {bp(p, "Quads", True, True)}</span>'
             f'{blocks}<div style="margin-top: auto; display: flex; gap: 8px">{btn_secondary(p, "Copy to weeks 4–8", "repeat", 36)}{btn_primary(p, "Edit session", "pencil")}</div></aside>')
    return board + panel

# ---------- C · week strip + focus editor ----------
def C(p):
    strip = ''
    for d in DAYS:
        ss = WEEK[d]; on = d == 'Mon'
        bd = f'2px solid {p["ink"]}' if on else f'1px solid {p["line"]}'
        body = ''.join(f'<span style="font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{s}</span>' for s in ss) or f'<span style="font-size: 12px; color: {p["mute"]}">{"Rest day" if d in REST else "—"}</span>'
        tot = sum(S[s][0] for s in ss)
        strip += (f'<div style="min-width: 0; border-radius: 12px; border: {bd}; background: {p["surf"] if ss else "transparent"}; padding: 8px 10px; display: flex; flex-direction: column; gap: 3px">'
                  f'<div style="display: flex; align-items: center"><b style="font-size: 12px; color: {p["ink2"]}">{d}</b><span style="margin-left: auto; font-size: 11px; color: {p["mute"]}">{f"{tot}′" if ss else ""}</span></div>{body}</div>')
    head = (f'<div style="display: flex; align-items: center; gap: 10px">'
            + ''.join(f'<button style="height: 32px; padding: 0 12px; border-radius: 16px; font: 600 13px \'DM Sans\', sans-serif; '
                      + (f'background: {p["btn"]}; color: {p["btnInk"]}; border: none' if i == 0 else f'background: {p["surf"]}; color: {p["ink"]}; border: 1px solid {p["line"]}') + f'">{t}</button>'
                      for i, t in enumerate(['Full body C · 50′', '+ Add session']))
            + f'<span style="margin-left: auto; font-size: 13px; color: {p["ink2"]}">Monday · week 3 · {bp(p, "Full body", True, True)} {bp(p, "Quads", True, True)}</span></div>')
    cols = '24px minmax(0, 1fr) 70px 80px 80px 70px 24px'
    def ex_table(exs):
        hdr = f'<div style="display: grid; grid-template-columns: {cols}; gap: 8px; font-size: 11px; font-weight: 600; color: {p["mute"]}; padding: 0 0 4px"><span></span><span>Exercise</span><span>Sets</span><span>Reps</span><span>Weight</span><span>Rest</span><span></span></div>'
        box = lambda v: f'<span style="height: 30px; padding: 0 8px; box-sizing: border-box; border-radius: 8px; border: 1px solid {p["line"]}; display: flex; align-items: center; font-size: 13px; font-weight: 600">{v}</span>'
        rows = ''.join(f'<div style="display: grid; grid-template-columns: {cols}; gap: 8px; align-items: center; padding: 5px 0; border-top: 1px solid {p["line"]}"><span style="color: {p["mute"]}; display: flex">{svg(I["drag"], 13)}</span><span style="font-size: 13px; font-weight: 600">{e}</span>{box(a)}{box(b)}{box(c)}{box(r)}<span style="color: {p["mute"]}; display: flex">{svg(I["close"], 12)}</span></div>'
                       for e, a, b, c, r in exs)
        return hdr + rows
    A_ = ex_table([('Back squat', '4', '6', '80 kg', '120 s'), ('Bench press', '4', '8', '45 kg', '90 s')])
    blocks = (block(p, 'A', 'Strength', 'Workout · Lower strength', 'Sets &amp; reps', 25, [A_])
              + block(p, 'B', 'Conditioning', 'Workout · Conditioning', 'AMRAP · 12 min', 12, [line(p, '10', 'Kettlebell swing', '24 kg', None, True), line(p, '8', 'Box jump', '60 cm box'), line(p, '6', 'Push-up', '')])
              + block(p, 'C', 'Finisher', 'Workout · Finisher', 'Tabata · 4 min', 4, [line(p, 'R1·5', 'Air bike', 'max calories', None, True), line(p, 'R2·6', 'Burpee', 'max reps')]))
    return (T.topbar(p) + T.weeks(p) + f'<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px">{strip}</div>'
            + head + f'<div style="display: flex; flex-direction: column; gap: 10px; overflow: hidden">{blocks}</div>')

# ---------- D · progression table ----------
PROG = [('Mon · Full body C', [('Back squat', ['4×6 · 70', '4×6 · 75', '4×6 · 80', '4×5 · 85', '3×5 · 90', '3×3 · 95', 'deload', '1RM test']),
                               ('Bench press', ['4×8 · 40', '4×8 · 42.5', '4×8 · 45', '4×6 · 47.5', '4×6 · 50', '3×5 · 52.5', 'deload', '1RM test'])]),
        ('Thu · Lower strength', [('Back squat', ['5×5 · 65', '5×5 · 70', '5×5 · 75', '5×5 · 80', '5×3 · 85', '5×3 · 90', 'deload', '—']),
                                  ('Romanian DL', ['4×8 · 50', '4×8 · 55', '4×8 · 60', '4×8 · 62.5', '4×6 · 65', '4×6 · 70', 'deload', '—'])]),
        ('Sat · Pull day', [('Pull-up', ['4×5', '4×6', '4×6', '4×8', '5×8', '5×8 +5 kg', 'deload', 'max reps']),
                            ('Barbell row', ['4×8 · 40', '4×8 · 42.5', '4×8 · 45', '4×8 · 47.5', '4×6 · 50', '4×6 · 52.5', 'deload', '—'])])]
def D(p):
    wk = ''.join(f'<span style="text-align: center; font-size: 12px; font-weight: 700; color: {p["ink"] if n == 3 else p["ink2"]}">Week {n}</span>' for n in range(1, 9))
    cols = '180px repeat(8, minmax(0, 1fr))'
    out = f'<div style="display: grid; grid-template-columns: {cols}; gap: 6px; padding: 0 8px">{"<span></span>"}{wk}</div>'
    for grp, exs in PROG:
        out += f'<div style="padding: 10px 8px 2px; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["acc"]}">{grp.upper()}</div>'
        for e, vals in exs:
            cells = ''
            for i, v in enumerate(vals):
                n = i + 1
                bg = lane(p) if n == 3 else p['surf']
                muted = v in ('deload', '—')
                up = (i > 0 and not muted and vals[i - 1] not in ('deload', '—') and v != vals[i - 1])
                arrow = f'<span style="color: {p["mute"]}; font-size: 10px">▲</span>' if up else ''
                cells += (f'<div style="height: 40px; border-radius: 9px; border: 1px solid {p["line"]}; background: {bg}; display: flex; align-items: center; justify-content: center; gap: 4px; '
                          f'font-size: 12px; font-weight: {500 if muted else 700}; color: {p["mute"] if muted else p["ink"]}">{v}{arrow}</div>')
            out += f'<div style="display: grid; grid-template-columns: {cols}; gap: 6px; align-items: center; padding: 3px 8px"><b style="font-size: 13px">{e}</b>{cells}</div>'
    tools = (f'<div style="display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; background: {lane(p)}; font-size: 13px">'
             f'<b>Fill weeks 4–6:</b>{btn_secondary(p, "+2.5 kg a week", None, 32)}{btn_secondary(p, "+1 rep a week", None, 32)}{btn_secondary(p, "Deload week 7", None, 32)}'
             f'<span style="margin-left: auto; color: {p["mute"]}">Select cells, then pick a rule · values are kg</span></div>')
    return (T.topbar(p).replace('>Week</button>', '>Progression</button>', 1) + T.weeks(p) + tools
            + f'<div style="display: flex; flex-direction: column; overflow: hidden">{out}</div>')

if __name__ == '__main__':
    for p in PALS:
        figs = [('A · Agenda rows', T.editor_page(p, A(p), 'lib', 'Sessions')),
                ('B · Program board + session panel', T.editor_page(p, B(p), 'lib', 'Sessions')),
                ('C · Week strip + focus editor', T.editor_page(p, C(p), 'lib', 'Workouts')),
                ('D · Progression table', T.editor_page(p, D(p), 'lib', 'Exercises' if False else 'Sessions'))]
        write(f'_Layouts{p["name"]}.dc.html', doc(p, 'Layouts', frames(p, 5940, figs), 5940, 928))
    print('ok')
