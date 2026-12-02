"""Phase 2: Sessions — list, New session drawer, session editor (blocks of workouts and exercises).
Fields follow backend SessionTemplate: name, description, difficulty, estimated duration,
ordered Workouts (each with its own format) + StandaloneExercises, Visibility."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tgen import *
from editor2 import Q, rail, panel, pfield, caps, chip, hint, summary_card, topbar, badge, mcard, big_chip, recolor, thumb as _t
from workout_editor import note_line

# ---------------- list ----------------
SESS = [
    ('Full body C', 'Strength, then an AMRAP and a Tabata finisher', ['Sets &amp; reps', 'AMRAP · 12 min', 'Tabata · 4 min'], '3 blocks · 9 exercises', ['Full body'], ['Quads', 'Chest'], 50, 'Intermediate', 5, 'My library'),
    ('Upper push day', 'Press focus with a superset to finish', ['Sets &amp; reps'], '2 blocks · 6 exercises', ['Chest', 'Shoulders'], ['Triceps'], 55, 'Intermediate', 3, 'My library'),
    ('Lower strength', 'Squat and hinge, heavy and slow', ['Sets &amp; reps'], '2 blocks · 5 exercises', ['Quads', 'Glutes'], ['Hamstrings'], 60, 'Advanced', 2, 'Public'),
    ('Beginner full body', 'Learn the main movement patterns', ['Sets &amp; reps', 'EMOM · 10 min'], '3 blocks · 7 exercises', ['Full body'], [], 40, 'Beginner', 8, 'Public'),
    ('Engine day', 'Row, run and a chipper for time', ['For time · cap 20 min', 'EMOM · 10 min'], '2 blocks · 6 exercises', ['Full body'], ['Back'], 35, 'Intermediate', 1, 'My library'),
    ('Mobility reset', 'Hips and spine, easy pace', ['Sets &amp; reps'], '1 block · 5 exercises', ['Hips'], ['Lower back'], 20, 'Beginner', 4, 'Public'),
]

def fmtpill(p, text):
    return fmt_chip(p, text)

def level(p, lv):
    bars = {'Beginner': 1, 'Intermediate': 2, 'Advanced': 3}[lv]
    b = ''.join(f'<span style="width: 4px; height: {6 + i * 3}px; border-radius: 1px; background: {p["ink"] if i < bars else p["line"]}"></span>' for i in range(3))
    return f'<span style="display: inline-flex; align-items: center; gap: 7px; color: {p["ink2"]}"><span style="display: inline-flex; align-items: flex-end; gap: 2px">{b}</span>{lv}</span>'

def sessions_main(p):
    head = [th(p, 'Session', 'down'), th(p, 'Content'), th(p, 'Formats'), th(p, 'Body parts'), th(p, 'Time', 'sort'), th(p, 'Level', 'sort'), th(p, 'Used in', 'sort'), th(p, '')]
    rows = []
    for name, desc, fmts, content, pri, sec, mins, lv, used, lib in SESS:
        tile = f'<span style="width: 38px; height: 38px; border-radius: 10px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{svg(I["session"], 18)}</span>'
        libic = f'<span title="{lib}" style="display: inline-flex; color: {p["mute"]}">{svg(I["lock"] if lib == "My library" else I["globe"], 12)}</span>'
        rows.append([
            td(p, f'<div style="display: flex; align-items: center; gap: 12px">{tile}<span style="display: flex; flex-direction: column; gap: 2px; min-width: 0"><span style="display: inline-flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600">{name}{libic}</span><span style="font-size: 12px; color: {p["mute"]}">{desc}</span></span></div>'),
            td(p, content, f'; color: {p["ink2"]}; white-space: nowrap'),
            td(p, '<div style="display: flex; flex-direction: column; align-items: flex-start; gap: 4px">' + ''.join(fmtpill(p, f) for f in fmts) + '</div>'),
            td(p, '<div style="display: flex; flex-wrap: wrap; gap: 4px">' + ''.join(bp(p, b, True, True) for b in pri) + ''.join(bp(p, b, False, True) for b in sec) + '</div>'),
            td(p, f'<b style="color: {p["ink"]}">{mins}</b> min', f'; color: {p["ink2"]}; white-space: nowrap'),
            td(p, level(p, lv), '; white-space: nowrap'),
            td(p, f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg(I["tplan"], 14)}{used} {"plan" if used == 1 else "plans"}</span>', f'; color: {p["ink2"]}; white-space: nowrap'),
            td(p, f'<button aria-label="More for {name}" style="width: 30px; height: 30px; border: none; background: transparent; color: {p["mute"]}; font-size: 18px; font-weight: 700">···</button>'),
        ])
    top = eyebrow_title(p, 'Sessions', 'Ready-made training days — build once, drop into any plan or template', btn_primary(p, 'New session'))
    filters = (f'<div style="display: flex; align-items: center; gap: 10px">{search(p, "Search sessions…")}'
               + filter_chip(p, 'Body part') + filter_chip(p, 'Format') + filter_chip(p, 'Level') + filter_chip(p, 'Time')
               + f'<span style="margin-left: auto">{seg(p, ["All · 24", "My library · 15", "Public · 9"], 0)}</span></div>')
    return top + filters + table(p, head, rows, 'Viewing 6 of 24')

# ---------------- New session drawer ----------------
def new_session_drawer(p):
    lab = lambda t, req=False: f'<span style="font-size: 14px; font-weight: 600; color: {p["ink"]}">{t}' + (f'<span style="color: {p["danger"]}"> *</span>' if req else '') + '</span>'
    inp = lambda v: f'<span style="height: 42px; padding: 0 14px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["field"]}; display: flex; align-items: center; font-size: 15px; color: {p["ink"]}">{v}</span>'
    blk = lambda *parts: '<div style="display: flex; flex-direction: column; gap: 8px">' + ''.join(parts) + '</div>'
    hintp = lambda t: f'<span style="font-size: 13px; color: {p["mute"]}">{t}</span>'
    body = '\n'.join([
        blk(lab('Name', True), inp('Full body D')),
        blk(lab('Description'), f'<span style="min-height: 64px; padding: 11px 14px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; font-size: 15px; line-height: 1.4; color: {p["ink"]}">Strength first, short conditioning after.</span>'),
        blk(lab('Level', True), '<div style="display: flex; flex-wrap: wrap; gap: 8px">' + ''.join(big_chip(p, l, l == 'Intermediate') for l in ['Beginner', 'Intermediate', 'Advanced']) + '</div>',
            hintp('Shown to clients and used to suggest sessions in plans.')),
        blk(lab('Library'), f'<div style="display: flex; flex-wrap: wrap; gap: 8px">{big_chip(p, "My library · only you", True)}{big_chip(p, "Public · all coaches", False)}</div>'),
        f'<div style="display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; background: {p["soft"]}; font-size: 13px; line-height: 1.45; color: {p["ink2"]}"><span style="display: flex; color: {p["acc"]}">{svg(I["info"], 16)}</span>'
        f'<span>In the editor you build the session from <b style="color: {p["ink"]}">workouts</b> and single <b style="color: {p["ink"]}">exercises</b>. Time and body parts are worked out from them.</span></div>',
    ])
    footer = '<span style="margin-left: auto"></span>' + btn_secondary(p, 'Cancel') + btn_primary(p, 'Create &amp; open editor', None)
    return drawer(p, 'New session', 'New session', 'Set the basics — you’ll add workouts and exercises in the editor', body, footer)

# ---------------- editor ----------------
def letter(p, L):
    return f'<span style="width: 30px; height: 30px; flex-shrink: 0; border-radius: 15px; background: {p["soft"]}; color: {p["ink"]}; font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center">{L}</span>'

def icon_btn(p, label, ic, color=None):
    return f'<button aria-label="{label}" title="{label}" style="width: 28px; height: 28px; border-radius: 8px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {color or p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(I[ic], 14)}</button>'

def kind_tag(p, text):
    return f'<span style="height: 22px; padding: 0 8px; box-sizing: border-box; border-radius: 6px; border: 1px solid {p["line"]}; color: {p["mute"]}; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap">{text}</span>'

def line(p, lead, name, right, note=None, first=False):
    bt = '' if first else f'border-top: 1px solid {p["line"]}; '
    nl = note_line(p, note) if note is not None else ''
    return (f'<div style="display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 7px 0; {bt}">'
            f'<span style="font-size: 13px; font-weight: 700; color: {p["acc"]}">{lead}</span>'
            f'<span style="display: flex; flex-direction: column; min-width: 0"><span style="font-size: 13px; font-weight: 600">{name}</span>{nl}</span>'
            f'<span style="font-size: 13px; color: {p["ink2"]}; white-space: nowrap">{right}</span></div>')

def block(p, L, title, kind, fmt, mins, lines, foot='', edited=False):
    ed = kind_tag(p, 'Changed for this session') if edited else ''
    head = (f'<div style="display: flex; align-items: center; gap: 10px"><span style="display: flex; color: {p["mute"]}">{svg(I["drag"], 14)}</span>{letter(p, L)}'
            f'<span style="font-size: 15px; font-weight: 700">{title}</span>{kind_tag(p, kind)}{ed}'
            f'<span style="margin-left: auto; display: flex; align-items: center; gap: 8px">{badge(p, fmt)}<span style="font-size: 12px; color: {p["mute"]}">~{mins} min</span>'
            f'{icon_btn(p, "Edit " + title, "pencil")}{icon_btn(p, "Remove " + title, "close")}</span></div>')
    f = f'<span style="font-size: 12px; color: {p["mute"]}; padding-left: 44px">{foot}</span>' if foot else ''
    body = ''.join(lines)
    k = fmt_key(fmt)
    if k:  # line leads (reps, rounds) take the block's format colour
        body = recolor(p, body, k)
    return (f'<section style="border-radius: 16px; border: 1px solid {p["line"]}; background: {p["surf"]}; padding: 12px 16px; display: flex; flex-direction: column; gap: 6px">'
            f'{head}<div style="padding-left: 44px; display: flex; flex-direction: column">{body}</div>{f}</section>')

def blocks(p):
    a = block(p, 'A', 'Strength', 'Workout · Lower strength', 'Sets &amp; reps', 25, [
        line(p, '', 'Back squat', '4 × 6 · 80 kg · rest 120 s', 'Belt on the top set', True),
        line(p, '', 'Bench press', '4 × 8 · 45 kg · rest 90 s', '')])
    b = block(p, 'B', 'Conditioning', 'Workout · Conditioning', 'AMRAP · 12 min', 12, [
        line(p, '10', 'Kettlebell swing', '24 kg', None, True), line(p, '8', 'Box jump', '60 cm box'), line(p, '6', 'Push-up', '')],
        'Score: rounds + reps', edited=True)
    c = block(p, 'C', 'Finisher', 'Workout · Finisher', 'Tabata · 4 min', 4, [
        line(p, 'R1·5', 'Air bike', 'max calories', None, True), line(p, 'R2·6', 'Burpee', 'max reps'), line(p, 'R3·7', 'Mountain climber', 'max reps'), line(p, 'R4·8', 'Jump squat', 'max reps')])
    d = block(p, 'D', 'Plank', 'Exercise', 'Sets &amp; reps', 3, [line(p, '', 'Plank', '3 × 45 s · rest 30 s', 'Squeeze glutes, ribs down', True)])
    drop = (f'<div style="display: flex; align-items: center; justify-content: center; gap: 8px; height: 44px; border-radius: 12px; border: 1px dashed {p["line"]}; font-size: 12px; color: {p["mute"]}">'
            f'{svg(I["plus"], 14)}Drop a workout or an exercise here</div>')
    return f'<div style="display: flex; flex-direction: column; gap: 10px; overflow: hidden">{a}{b}{c}{d}{drop}</div>'

def lib_body(p, which='workouts'):
    q = Q[p['name']]
    pill = lambda t, n, on: (f"<button style=\"height: 32px; padding: 0 14px; border-radius: 16px; font: 600 13px 'DM Sans', sans-serif; "
                             + (f'background: {p["btn"]}; color: {p["btnInk"]}; border: none' if on else f'background: {q["ctl"]}; color: {p["ink2"]}; border: 1px solid {p["line"]}')
                             + f'">{t}<span style="margin-left: 5px; font-weight: 500; opacity: 0.6">{n}</span></button>')
    pills = f'<div style="display: flex; justify-content: center; gap: 6px">{pill("Workouts", 36, which == "workouts")}{pill("Exercises", 412, which != "workouts")}</div>'
    srch = search(p, 'Search workouts…', 240).replace(f'background: {p["field"]}', f'background: {q["ctl"]}', 1)
    filt = (f'<button aria-label="Filters" style="width: 36px; height: 36px; flex-shrink: 0; border-radius: 10px; border: 1px solid {p["line"]}; background: {q["ctl"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">'
            + svg('<path d="M4 7h10"></path><path d="M18 7h2"></path><circle cx="16" cy="7" r="2"></circle><path d="M4 17h4"></path><path d="M12 17h8"></path><circle cx="10" cy="17" r="2"></circle>', 16) + '</button>')
    W = [('Upper push A', 'Sets &amp; reps · 4 ex · 45 min', '#D9C7B4'), ('Lower strength', 'Sets &amp; reps · 5 ex · 55 min', '#C9CFDC'),
         ('Conditioning', 'AMRAP · 12 min · 3 ex', '#D4D9D2'), ('Pull day', 'Sets &amp; reps · 6 ex · 50 min', '#CBD8C4'),
         ('Engine chipper', 'For time · cap 20 min · 4 ex', '#E6D8C2'), ('Swing EMOM', 'EMOM · 10 min · 2 ex', '#C4D3DA'),
         ('Finisher', 'Tabata · 4 min · 4 ex', '#E3D3D6'), ('Glute builder', 'Sets &amp; reps · 5 ex · 35 min', '#E2C9B8')]
    cards = ''.join(
        f'<div style="display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 6px; border-radius: 12px; border: 1px solid {p["line"]}; background: {q["card"]}; box-shadow: 0 1px 3px rgba(0,0,0,0.05); cursor: grab">'
        f'<span style="display: flex; color: {p["mute"]}">{svg(I["drag"], 14)}</span><span style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 9px; background: {c}"></span>'
        f'<span style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px"><span style="font-size: 13px; font-weight: 600">{n}</span>'
        f'<span style="font-size: 11px; color: {p["mute"]}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{s}</span></span>'
        f'<button aria-label="Add {n}" style="width: 28px; height: 28px; flex-shrink: 0; border-radius: 14px; border: 1px solid {p["line"]}; background: {q["ctl"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(I["plus"], 14)}</button></div>'
        for n, s, c in W)
    return (pills + f'<div style="display: flex; gap: 8px">{srch}{filt}</div>'
            + hint(p, 'Drag a workout in as its own block. It’s copied, so changes here don’t touch your library workout.')
            + f'<div style="display: flex; flex-direction: column; gap: 7px">{cards}</div>')

def info_body(p):
    CH = ''.join(bp(p, b, True, True) for b in ['Full body', 'Quads']) + ''.join(bp(p, b, False, True) for b in ['Chest', 'Core'])
    lv = '<div style="display: flex; flex-wrap: wrap; gap: 6px">' + ''.join(chip(p, l, l == 'Intermediate') for l in ['Beginner', 'Intermediate', 'Advanced']) + '</div>'
    auto = f'<span style="margin-left: 6px; padding: 1px 6px; border-radius: 5px; background: {p["accTint"]}; color: {p["acc"]}; font-size: 10px; font-weight: 700">AUTO</span>'
    foot = (f'<div style="margin-top: auto; padding-top: 10px; border-top: 1px solid {p["line"]}; display: flex; align-items: center; gap: 14px; font-size: 12px; color: {p["ink2"]}">'
            f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg(I["tplan"], 14)}<b>5</b> plans</span>'
            f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg(I["lock"], 14)}My library · only you</span></div>')
    return (pfield(p, 'Session name', 'Full body C', req=True) + pfield(p, 'Description', 'Strength, then an AMRAP and a Tabata finisher.', multiline=True)
            + caps(p, 'LEVEL') + lv + pfield(p, 'Estimated time', '~50' + auto, 'min')
            + hint(p, 'Worked out from the blocks. Type a number to override it.')
            + summary_card(p, '~50', 'min', [('Blocks', '4'), ('Exercises', '10'), ('Formats', '3')], CH, 'SESSION SUMMARY') + foot)

def editor(p, tab='ex', empty=False):
    tabs = (('SESSION INFO', None), ('LIBRARY', 'workout'))
    body = info_body(p) if tab == 'info' else lib_body(p)
    if empty:
        content = (f'<div style="flex: 1 1 auto; border-radius: 16px; border: 2px dashed {p["line"]}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center">'
                   f'<span style="width: 56px; height: 56px; border-radius: 28px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I["session"], 26)}</span>'
                   f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 22px; font-weight: 600\">Build the session</span>"
                   f'<span style="max-width: 420px; font-size: 14px; line-height: 1.5; color: {p["mute"]}">Drag workouts and exercises from the library. Each one becomes a block — A, B, C — in the order the client does them.</span>'
                   f'<span style="display: flex; gap: 8px; margin-top: 6px">{btn_secondary(p, "Browse workouts", "workout")}{btn_secondary(p, "Browse exercises", "dumbbell")}</span></div>')
        name, bdg = 'Full body D', badge(p, 'Empty')
    else:
        content = blocks(p)
        name, bdg = 'Full body C', badge(p, '4 blocks · ~50 min')
    main = (f'<div style="position: relative; flex-grow: 1; min-width: 0; height: 900px; padding: 22px 24px; box-sizing: border-box; '
            f'background: radial-gradient(640px 280px at 88% 0%, {p["glow1"]}, transparent 70%), {p["page"]}; display: flex; flex-direction: column; gap: 12px; overflow: hidden">'
            + topbar(p, name, bdg, 'Sessions') + content + '</div>')
    return (f'<div style="position: relative; width: 1440px; height: 900px; display: flex; background: {p["page"]}; font-family: \'DM Sans\', sans-serif; color: {p["ink"]}; overflow: hidden">'
            + rail(p, 'Sessions') + panel(p, tab, body, tabs, ('Session info', 'Library')) + main + '</div>')

if __name__ == '__main__':
    out = []
    for p in PALS:
        n = p['name']
        out.append(write(f'PageSessions{n}.dc.html', doc(p, 'Sessions', shell(p, 'Sessions', sessions_main(p)))))
        out.append(write(f'PageSessionNew{n}.dc.html', doc(p, 'New session', shell(p, 'Sessions', sessions_main(p), new_session_drawer(p)))))
        out.append(write(f'PageSessionEditor{n}.dc.html', doc(p, 'Session editor', editor(p))))
        figs = [('Session info tab', editor(p, 'info')), ('Just created · empty', editor(p, 'ex', True))]
        out.append(write(f'PageSessionEditorStates{n}.dc.html', doc(p, 'Session editor states', frames(p, 2940, figs), 2940, 928)))
    print('\n'.join(out))
