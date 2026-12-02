"""Program + Session editor (chosen 2026-12-01) for training templates and a client's training plan.
Program view: weeks = rows, days = columns, sessions as chips, load per week, "+ Add week" row.
Session view: back to Program, 7-day strip, full-width blocks editor."""
import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ttemplates as T
from ttemplates import *
import layouts as L
import client as CL
from combo import views
from sessions import block, line, letter
from editor2 import Q

GREEN = CL.GREEN
NOTE_IC = T.NOTE_IC
CHECK = '<path d="M5 12.5l4.5 4.5L19 7.5"></path>'
MOON = '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"></path>'
DOTS = '<circle cx="6" cy="12" r="1.3"></circle><circle cx="12" cy="12" r="1.3"></circle><circle cx="18" cy="12" r="1.3"></circle>'
COLS = '96px repeat(7, minmax(0, 1fr)) 60px'

SHIFT = {1: {'Thu': ['Lower strength']}, 5: {'Fri': ['Engine day', 'Mobility reset']}, 8: {'Sat': [], 'Fri': ['Engine day']}}
def week_of(n):
    w = {d: list(v) for d, v in WEEK.items()}
    w.update({k: list(v) for k, v in SHIFT.get(n, {}).items()})
    return w

# ---------------- chips ----------------
def chip(p, s, sel=False, status=None, custom=False, drop_target=False):
    icons = ''.join(fmt_icon_chip(p, f, 16) for f in L.fmts_of(s))
    bd = f'2px solid {p["ink"]}' if sel else (f'2px dashed {p["acc"]}' if drop_target else f'1px solid {p["line"]}')
    stat = ''
    if status == 'done':
        stat = f'<span title="Done" style="display: flex; color: {p["ink"]}">{svg(CHECK, 13)}</span>'
    elif status == 'missed':
        stat = f'<span title="Missed" style="display: flex; color: {p["danger"]}">{svg(I["close"], 12)}</span>'
    elif status == 'part':
        stat = f'<span title="2 of 3 blocks" style="font-size: 10px; font-weight: 700; color: {p["ink2"]}">◑</span>'
    tag = f'<span style="height: 15px; padding: 0 4px; border-radius: 4px; border: 1px dashed {p["acc"]}; color: {p["acc"]}; font-size: 9px; font-weight: 700; display: inline-flex; align-items: center">Custom</span>' if custom else ''
    op = '; opacity: 0.6' if status == 'missed' else ''
    extra = (f'<div style="padding: 4px 8px; background: {p["accTint"]}; color: {p["acc"]}; font-size: 11px; font-weight: 700; display: flex; align-items: center; gap: 4px">{svg(I["plus"], 11)}Add to {s}</div>' if drop_target else '')
    return (f'<div style="border-radius: 10px; border: {bd}; background: {p["surf"]}; overflow: hidden; box-shadow: 0 1px 2px rgba(20,20,20,0.05){op}">'
            f'<div style="height: 4px; background: {p["acc"]}"></div><div style="padding: 6px 8px; display: flex; flex-direction: column; gap: 3px">'
            f'<span style="display: flex; align-items: center; gap: 4px; min-width: 0"><span style="flex: 1 1 auto; min-width: 0; font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{s}</span>{tag}{stat}</span>'
            f'<span style="display: flex; align-items: center; gap: 4px; font-size: 11px; color: {p["mute"]}">{S[s][0]} min<span style="margin-left: auto; display: flex; gap: 3px">{icons}</span></span></div>{extra}</div>')

def empty_cell(p, d, state=None, ghost=None, h=52):
    if state == 'drop':
        g = chip(p, ghost, custom=True).replace('border-radius: 10px; border: 1px solid', 'border-radius: 10px; opacity: 0.85; border: 1px solid', 1) if ghost else ''
        return (f'<div style="min-height: {h}px; box-sizing: border-box; border-radius: 10px; border: 2px dashed {p["acc"]}; background: {p["accTint"]}; padding: 5px; display: flex; flex-direction: column; gap: 4px">'
                f'<span style="font-size: 11px; font-weight: 700; color: {p["acc"]}; display: flex; align-items: center; gap: 4px">{svg(I["plus"], 11)}New session</span>{g}</div>')
    if d in REST:
        return (f'<div style="min-height: {h}px; height: 100%; box-sizing: border-box; border-radius: 10px; border: 1.5px dashed {p["line"]}; display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 11px; color: {p["mute"]}">'
                f'{svg(MOON, 12)}Rest</div>')
    plus = f'<span style="display: flex; color: {p["mute"]}; opacity: 0.6">{svg(I["plus"], 14)}</span>'
    if state == 'hover':
        plus = f'<button aria-label="Add a session" style="width: 28px; height: 28px; border-radius: 14px; border: none; background: {p["btn"]}; color: {p["btnInk"]}; display: flex; align-items: center; justify-content: center">{svg(I["plus"], 14)}</button>'
    return (f'<div style="min-height: {h}px; height: 100%; box-sizing: border-box; border-radius: 10px; background: {T.STRIP[p["name"]]}; display: flex; align-items: center; justify-content: center">{plus}</div>')

# ---------------- program view ----------------
def week_label(p, n, client=False, changed=False):
    w = week_of(n)
    tot = sum(S[s][0] for d in DAYS for s in w[d])
    if client:
        pub = n <= CL.PUB
        dot = (f'<span style="width: 8px; height: 8px; border-radius: 4px; background: {GREEN[p["name"]]}"></span>' if pub
               else f'<span style="width: 8px; height: 8px; box-sizing: border-box; border-radius: 4px; border: 1.5px solid {p["acc"]}"></span>')
        sub = ('published' if pub else 'draft') + (f' · <b style="color: {p["acc"]}">1 change</b>' if changed else '')
    else:
        dot, sub = '', f'{len([s for d in DAYS for s in w[d]])} sessions'
    return (f'<div style="display: flex; align-items: flex-start; gap: 2px; padding: 4px 0"><span style="display: flex; color: {p["mute"]}; margin-top: 2px; cursor: grab">{svg(I["drag"], 12)}</span>'
            f'<div style="display: flex; flex-direction: column; gap: 2px"><span style="display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 700">{dot}Week {n}</span>'
            f'<span style="font-size: 11px; color: {p["mute"]}">{sub}</span>'
            f'<button aria-label="Week {n} options" style="align-self: flex-start; width: 22px; height: 18px; padding: 0; border: none; background: transparent; color: {p["mute"]}; display: flex">{svg(DOTS, 16)}</button></div></div>')

def load_cell(p, n):
    tot = sum(S[s][0] for d in DAYS for s in week_of(n)[d])
    return (f'<div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px; padding-top: 6px"><b style="font-size: 13px">{tot}′</b>'
            f'<span style="width: 44px; height: 5px; border-radius: 3px; background: {p["line"]}; overflow: hidden"><span style="display: block; width: {min(100, tot / 3.2):.0f}%; height: 100%; background: {p["acc"]}"></span></span></div>')

def program(p, weeks=range(1, 7), client=False, empty=False, sel=None, drop=None, hover=None, status=False, current=None, changed=None, add_row=True, today=None):
    head = '<span></span>' + ''.join(f'<span style="text-align: center; font-size: 12px; font-weight: 600; color: {p["ink2"]}">{d}</span>' for d in DAYS) + f'<span style="text-align: right; font-size: 12px; font-weight: 600; color: {p["ink2"]}">Load</span>'
    rows = ''
    for n in weeks:
        w = {d: [] for d in DAYS} if empty else week_of(n)
        cells = ''
        for d in DAYS:
            ss = w[d]
            items = []
            for s in ss:
                st = None
                if status:
                    if n <= 2:
                        st = 'missed' if (n, d) in ((1, 'Sat'), (2, 'Tue')) and s != 'Upper push day' else 'done'
                    elif n == 3 and d in ('Mon', 'Tue'):
                        st = 'missed' if s == 'Mobility reset' else 'done'
                    elif n == 3 and d == 'Thu' and s == 'Core finisher':
                        st = 'part'
                items.append(chip(p, s, sel == (n, d, s), st, drop_target=(drop == ('chip', n, d, s))))
            if drop and drop[0] == 'empty' and drop[1:3] == (n, d):
                items.append(empty_cell(p, d, 'drop', drop[3]))
            elif not ss:
                items.append(empty_cell(p, d, 'hover' if hover == (n, d) else None))
            tday = f'; box-shadow: 0 0 0 2px {p["ink"]}; border-radius: 12px' if today == (n, d) else ''
            cells += f'<div style="display: flex; flex-direction: column; gap: 4px; padding: 2px{tday}">{"".join(items)}</div>'
        bg = f'background: {T.STRIP[p["name"]]}; ' if current == n else ''
        lab = week_label(p, n, client, changed == n)
        if status and n <= 2:
            lab = lab.replace('Week ' + str(n) + '</span>', f'Week {n}<span style="display: flex; color: {p["mute"]}">{svg(I["lock"], 11)}</span></span>', 1)
        rows += f'<div style="display: grid; grid-template-columns: {COLS}; gap: 6px; padding: 6px 8px; border-radius: 12px; {bg}">{lab}{cells}{load_cell(p, n) if not empty else "<span></span>"}</div>'
    add = ''
    if add_row:
        add = (f'<button style="margin: 2px 8px 0; height: 40px; border-radius: 12px; border: 1.5px dashed {p["line"]}; background: transparent; color: {p["ink2"]}; '
               f'font: 600 13px \'DM Sans\', sans-serif; display: flex; align-items: center; justify-content: center; gap: 6px">{svg(I["plus"], 14)}Add week</button>')
    return (f'<div style="display: grid; grid-template-columns: {COLS}; gap: 6px; padding: 0 8px">{head}</div>'
            f'<div style="display: flex; flex-direction: column; gap: 4px; overflow: hidden">{rows}{add}</div>')

def tip(p, text, top, left):
    return (f'<div style="position: absolute; top: {top}px; left: {left}px; z-index: 3; padding: 8px 10px; border-radius: 10px; background: {p["btn"]}; color: {p["btnInk"]}; '
            f'font-size: 12px; font-weight: 600; box-shadow: 0 8px 20px rgba(0,0,0,0.2); white-space: nowrap">{text}</div>')

def tpl_top(p, view=0):
    return views(p, T.topbar(p), view)

def cli_top(p, view=0, publish='Publish week 3'):
    return views(p, CL.client_topbar(p, publish), view)

# ---------------- session view ----------------
def strip7(p, sel_day, week=None):
    w = week or week_of(3)
    out = ''
    for d in DAYS:
        ss = w[d]; on = d == sel_day
        bd = f'2px solid {p["ink"]}' if on else f'1px solid {p["line"]}'
        body = ''.join(f'<span style="font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{s}</span>' for s in ss) or f'<span style="font-size: 12px; color: {p["mute"]}">{"Rest day" if d in REST else "—"}</span>'
        tot = sum(S[s][0] for s in ss)
        out += (f'<div style="min-width: 0; border-radius: 12px; border: {bd}; background: {p["surf"] if ss else "transparent"}; padding: 8px 10px; display: flex; flex-direction: column; gap: 3px">'
                f'<div style="display: flex; align-items: center"><b style="font-size: 12px; color: {p["ink2"]}">{d}</b><span style="margin-left: auto; font-size: 11px; color: {p["mute"]}">{f"{tot}′" if ss else ""}</span></div>{body}</div>')
    return f'<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px">{out}</div>'

def crumb(p, text, actions=True):
    a = (f'<span style="margin-left: auto; display: flex; gap: 8px">{btn_secondary(p, "Copy to other weeks", "repeat", 32)}{btn_secondary(p, "Save to my sessions", "session", 32)}</span>' if actions else '')
    return (f'<div style="display: flex; align-items: center; gap: 10px; font-size: 13px; color: {p["ink2"]}">'
            f'<a href="#" style="display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; text-decoration: none; font-weight: 600">{svg(I["chevL"], 14)}Program</a>'
            f'<span>{text}</span>{a}</div>')

def pills(p, names, active):
    out = ''
    for i, t in enumerate(names):
        on = i == active
        out += (f'<button style="height: 32px; padding: 0 12px; border-radius: 16px; font: 600 13px \'DM Sans\', sans-serif; '
                + (f'background: {p["btn"]}; color: {p["btnInk"]}; border: none' if on else f'background: {p["surf"]}; color: {p["ink"]}; border: 1px solid {p["line"]}') + f'">{t}</button>')
    return out

def ex_table(p, exs):
    cols = '24px minmax(0, 1fr) 70px 80px 80px 70px 24px'
    hdr = f'<div style="display: grid; grid-template-columns: {cols}; gap: 8px; font-size: 11px; font-weight: 600; color: {p["mute"]}; padding: 0 0 4px"><span></span><span>Exercise</span><span>Sets</span><span>Reps</span><span>Weight</span><span>Rest</span><span></span></div>'
    box = lambda v: f'<span style="height: 30px; padding: 0 8px; box-sizing: border-box; border-radius: 8px; border: 1px solid {p["line"]}; display: flex; align-items: center; font-size: 13px; font-weight: 600">{v}</span>'
    return hdr + ''.join(f'<div style="display: grid; grid-template-columns: {cols}; gap: 8px; align-items: center; padding: 5px 0; border-top: 1px solid {p["line"]}"><span style="color: {p["mute"]}; display: flex">{svg(I["drag"], 13)}</span><span style="font-size: 13px; font-weight: 600">{e}</span>{box(a)}{box(b)}{box(c)}{box(r)}<span style="color: {p["mute"]}; display: flex">{svg(I["close"], 12)}</span></div>'
                         for e, a, b, c, r in exs)

def full_body_blocks(p, note=True):
    A_ = ex_table(p, [('Back squat', '4', '6', '80 kg', '120 s'), ('Bench press', '4', '8', '45 kg', '90 s')])
    n = (f'<div style="display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["surf"]}; font-size: 13px; color: {p["ink2"]}">'
         f'<span style="display: flex; color: {p["acc"]}">{svg(NOTE_IC, 14)}</span>Warm up 10 min on the bike before block A.</div>') if note else ''
    return (block(p, 'A', 'Strength', 'Workout · Lower strength', 'Sets &amp; reps', 25, [A_])
            + block(p, 'B', 'Conditioning', 'Workout · Conditioning', 'AMRAP · 12 min', 12, [line(p, '10', 'Kettlebell swing', '24 kg', None, True), line(p, '8', 'Box jump', '60 cm box'), line(p, '6', 'Push-up', '')])
            + block(p, 'C', 'Finisher', 'Workout · Finisher', 'Tabata · 4 min', 4, [line(p, 'R1·5', 'Air bike', 'max calories', None, True), line(p, 'R2·6', 'Burpee', 'max reps')]) + n)

def session_view(p, top, weeks_html, title, day, pill_names, active, body, right='', week=None):
    return (top + crumb(p, title) + weeks_html + strip7(p, day, week)
            + f'<div style="display: flex; align-items: center; gap: 10px">{pills(p, pill_names, active)}<span style="margin-left: auto; display: flex; align-items: center; gap: 6px; font-size: 13px; color: {p["ink2"]}">{right}</span></div>'
            + f'<div style="display: flex; flex-direction: column; gap: 10px; overflow: hidden">{body}</div>')

def new_session_body(p):
    return (f'<div style="display: flex; flex-direction: column; gap: 10px">'
            f'<label style="display: flex; flex-direction: column; gap: 5px; max-width: 420px"><span style="font-size: 12px; font-weight: 600; color: {p["ink2"]}">Session name <span style="color: {p["danger"]}">*</span></span>'
            f'<span style="height: 42px; padding: 0 12px; box-sizing: border-box; border-radius: 10px; border: 2px solid {p["ink"]}; display: flex; align-items: center; font-size: 15px; font-weight: 600">Friday conditioning<span style="width: 1px; height: 18px; margin-left: 2px; background: {p["ink"]}"></span></span></label>'
            f'<div style="height: 300px; border-radius: 16px; border: 2px dashed {p["acc"]}; background: {p["accTint"]}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center; color: {p["acc"]}">'
            f'{svg(I["plus"], 22)}<b style="font-size: 16px">Drag workouts or exercises here</b>'
            f'<span style="max-width: 420px; font-size: 13px; line-height: 1.5; color: {p["ink2"]}">Each becomes a block — A, B, C — in the order the client does them. Or press + on a library card. A saved session dropped here replaces this empty one.</span></div></div>')

# ---------------- add-week + week menu ----------------
def menu(p, title, items, top, left, w=300):
    rows = ''.join(f'<button style="display: flex; align-items: flex-start; gap: 10px; padding: 9px 10px; border-radius: 10px; border: none; background: {p["soft"] if i == 0 else "transparent"}; text-align: left; font-family: inherit; color: {p["ink"]}">'
                   f'<span style="display: flex; color: {p["ink2"]}; margin-top: 1px">{svg(I[ic], 15)}</span><span style="display: flex; flex-direction: column; gap: 2px"><b style="font-size: 13px">{t}</b>'
                   + (f'<span style="font-size: 12px; color: {p["mute"]}">{d}</span>' if d else '') + '</span></button>'
                   for i, (ic, t, d) in enumerate(items))
    return (f'<div style="position: absolute; top: {top}px; left: {left}px; width: {w}px; z-index: 5; border-radius: 14px; border: 1px solid {p["line"]}; background: {p["surf"]}; '
            f'box-shadow: 0 20px 50px rgba(0,0,0,0.2); padding: 8px; display: flex; flex-direction: column; gap: 2px">'
            + (f'<span style="padding: 4px 10px 6px; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["mute"]}">{title}</span>' if title else '') + rows + '</div>')

ADD_WEEK = [('repeat', 'Copy last week', 'Week 9 = week 8, same sessions'),
            ('tplan', 'Copy with progression', 'Same sessions, +2.5 kg or +1 rep on sets &amp; reps'),
            ('plus', 'Empty week', 'Training days from Plan info, nothing in them')]
WEEK_MENU = [('repeat', 'Duplicate week', ''), ('plus', 'Insert week above', ''), ('plus', 'Insert week below', ''),
             ('close', 'Clear sessions', ''), ('trash', 'Delete week', '')]
