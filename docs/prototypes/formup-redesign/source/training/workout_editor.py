import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tgen import *

# Formats mirror backend WorkoutFormat + WodConfig (Domain/Enums/WorkoutFormat.cs, Domain/Documents/WodConfig.cs).
FORMATS = [('Standard', 'Sets &amp; reps', 'Sets, reps and weight'),
           ('ForTime', 'For time', 'Finish the work fast'),
           ('AMRAP', 'AMRAP', 'Most rounds in time'),
           ('EMOM', 'EMOM', 'Work every minute'),
           ('Tabata', 'Tabata', 'Work and rest intervals')]

def card(p, inner, pad='16px 18px', gap=14, extra=''):
    return f'<section style="border-radius: 16px; border: 1px solid {p["line"]}; background: {p["surf"]}; padding: {pad}; display: flex; flex-direction: column; gap: {gap}px{extra}">{inner}</section>'

def h2(p, text, aside=''):
    a = f'<span style="margin-left: auto; display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 500; color: {p["mute"]}">{aside}</span>' if aside else ''
    return f'<div style="display: flex; align-items: center; gap: 8px"><h2 style="margin: 0; font-size: 14px; font-weight: 700">{text}</h2>{a}</div>'

def box(p, v, unit='', w=None, strong=True, muted=False):
    ww = f'width: {w}px; ' if w else ''
    u = f'<span style="margin-left: auto; padding-left: 6px; font-weight: 400; color: {p["mute"]}">{unit}</span>' if unit else ''
    col = p['mute'] if muted else p['ink']
    return f'<span style="{ww}height: 32px; padding: 0 9px; box-sizing: border-box; border-radius: 8px; border: 1px solid {p["line"]}; background: {p["field"]}; display: flex; align-items: center; font-size: 13px; font-weight: {600 if strong else 400}; color: {col}; white-space: nowrap">{v}{u}</span>'

def setting(p, label, v, unit):
    return (f'<label style="display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: {p["ink2"]}"><span>{label}</span>'
            f'{box(p, v, unit, 132)}</label>')

def topbar(p, name, fmt_badge):
    back = f'<button aria-label="Back to workouts" style="width: 40px; height: 40px; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; display: flex; align-items: center; justify-content: center">{svg(I["chevL"],18)}</button>'
    trash = f'<button aria-label="Delete workout" style="width: 40px; height: 40px; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["danger"]}; display: flex; align-items: center; justify-content: center">{svg(I["trash"],17)}</button>'
    saved = f'<span style="display: inline-flex; align-items: center; gap: 5px; font-size: 13px; color: {p["mute"]}">{svg("<path d=\"M5 12.5l4.5 4.5L19 7.5\"></path>",15)}Saved</span>'
    return (f'<div style="display: flex; align-items: center; gap: 12px">{back}'
            f'<span style="font-size: 14px; color: {p["mute"]}">Workouts /</span>'
            f"<h1 style=\"margin: 0; font-family: 'Outfit', sans-serif; font-size: 26px; font-weight: 600; letter-spacing: -0.01em\">{name}</h1>{fmt_badge}{saved}"
            f'<span style="margin-left: auto; display: flex; gap: 8px">{trash}{btn_secondary(p, "Duplicate")}{btn_primary(p, "Save workout", None)}</span></div>')

def fmt_badge(p, text):
    return f'<span style="height: 26px; padding: 0 10px; border-radius: 13px; background: {p["accTint"]}; color: {p["acc"]}; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap">{svg(I["clock"],13)}{text}</span>'

def format_picker(p, active):
    tiles = []
    for key, label, desc in FORMATS:
        on = key == active
        border = f'2px solid {p["acc"]}' if on else f'1px solid {p["line"]}'
        bg = p['accTint'] if on else p['surf']
        pad = '9px 11px' if on else '10px 12px'
        tiles.append(f'<button aria-pressed="{"true" if on else "false"}" style="flex: 1 1 0; min-width: 0; text-align: left; padding: {pad}; border-radius: 12px; border: {border}; background: {bg}; color: {p["ink"]}; font-family: inherit; display: flex; flex-direction: column; gap: 2px">'
                     f'<span style="font-size: 13px; font-weight: 700; color: {p["acc"] if on else p["ink"]}">{label}</span>'
                     f'<span style="font-size: 11px; color: {p["mute"]}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{desc}</span></button>')
    return f'<div role="group" aria-label="Workout format" style="display: flex; gap: 8px">{"".join(tiles)}</div>'

def explainer(p, text):
    return (f'<div style="min-height: 32px; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 4px 12px; border-radius: 10px; background: {p["soft"]}; font-size: 12px; color: {p["ink2"]}">'
            f'<span style="display: flex; color: {p["acc"]}">{svg(I["info"],15)}</span>{text}</div>')

def details(p, name, notes, fmt, settings_html, expl, chips):
    name_f = (f'<label style="flex: 1 1 0; display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: {p["ink2"]}"><span>Name</span>'
              f'<span style="height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid {p["line"]}; display: flex; align-items: center; font-size: 13px; font-weight: 600; color: {p["ink"]}">{name}</span></label>')
    notes_f = (f'<label style="flex: 2 1 0; display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: {p["ink2"]}"><span>Notes for the client</span>'
               f'<span style="height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid {p["line"]}; display: flex; align-items: center; font-size: 13px; color: {p["ink"]}; white-space: nowrap; overflow: hidden">{notes}</span></label>')
    body = f'<div style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: {p["ink2"]}">Body parts<span style="font-weight: 400; color: {p["mute"]}">· from the exercises</span><span style="display: flex; gap: 4px; margin-left: 4px">{chips}</span></div>'
    settings = f'<div style="display: flex; align-items: flex-end; gap: 12px">{settings_html}<span style="flex: 1 1 0; min-width: 0">{expl}</span></div>'
    return card(p, f'<div style="display: flex; gap: 12px">{name_f}{notes_f}</div>'
                + h2(p, 'Format') + format_picker(p, fmt) + settings + body, pad='14px 18px', gap=10)

# ---------------- exercise rows ----------------
def ex_head(p, cols, labels):
    return (f'<div style="display: grid; grid-template-columns: {cols}; gap: 10px; align-items: center; padding: 0 0 6px; font-size: 11px; font-weight: 600; color: {p["mute"]}">'
            + ''.join(f'<span>{l}</span>' for l in labels) + '</div>')

NOTE_IC = '<path d="M5 4.5h14v11l-4 4H5z"></path><path d="M15 19.5v-4h4"></path><path d="M8.5 9h7"></path><path d="M8.5 12.5h4"></path>'

def note_line(p, note):
    """Per-exercise note for the client (SessionExercise.Notes): text, or an 'Add note' prompt."""
    if note:
        return (f'<button aria-label="Edit note" style="align-self: flex-start; max-width: 100%; margin-top: 3px; padding: 2px 8px; border-radius: 6px; border: none; background: {p["soft"]}; '
                f'color: {p["ink2"]}; font: 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 5px; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">'
                f'<span style="display: flex; flex-shrink: 0; color: {p["mute"]}">{svg(NOTE_IC, 12)}</span>{note}</button>')
    return (f'<button style="align-self: flex-start; margin-top: 2px; padding: 0; border: none; background: transparent; color: {p["mute"]}; font: 600 11px \'DM Sans\', sans-serif; '
            f'display: inline-flex; align-items: center; gap: 4px">{svg(I["plus"], 11)}Add note</button>')

def ex_name(p, n, sub, col, note=None):
    nl = note_line(p, note) if note is not None else ''
    return (f'{thumb(col, 32, 8)}<span style="display: flex; flex-direction: column; gap: 1px; min-width: 0"><span style="font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{n}</span>'
            f'<span style="font-size: 11px; color: {p["mute"]}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{sub}</span>{nl}</span>')

def handle(p):
    return f'<span style="color: {p["mute"]}; display: flex">{svg(I["drag"],13)}</span>'

def rm(p, n):
    return f'<button aria-label="Remove {n}" style="width: 24px; height: 24px; border: none; background: transparent; color: {p["mute"]}; display: flex; align-items: center; justify-content: center">{svg(I["close"],13)}</button>'

def ex_row(p, cols, cells, top=True, pad=8):
    bt = f'border-top: 1px solid {p["line"]}; ' if top else ''
    return f'<div style="display: grid; grid-template-columns: {cols}; gap: 10px; align-items: center; padding: {pad}px 0; {bt}">{"".join(cells)}</div>'

def add_row(p, label='Add exercise'):
    return (f'<div style="display: flex; align-items: center; gap: 10px; padding-top: 10px; border-top: 1px solid {p["line"]}">'
            f'<button style="height: 32px; padding: 0 10px; border-radius: 8px; border: 1px dashed {p["line"]}; background: transparent; color: {p["ink2"]}; font: 600 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 6px">{svg(I["plus"],14)}{label}</button>'
            f'<span style="font-size: 12px; color: {p["mute"]}">or drag one from the library</span></div>')

def set_type(p, t):
    styles = {'Warm-up': (p['soft'], p['ink2']), 'Normal': ('transparent', p['ink2']), 'Drop set': (p['accTint'], p['acc'])}
    bg, fg = styles[t]
    return f'<span style="height: 26px; padding: 0 8px; border-radius: 7px; border: 1px solid {p["line"]}; background: {bg}; color: {fg}; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap">{t}{svg(I["chevD"],12)}</span>'

def standard_list(p):
    out = []
    # expanded exercise with its sets
    out.append(f'<div style="display: flex; flex-direction: column; gap: 8px; padding: 2px 0 10px">'
               f'<div style="display: grid; grid-template-columns: 18px 32px minmax(0, 1fr) auto 24px; gap: 10px; align-items: center">{handle(p)}{ex_name(p, "Bench press", "Chest · Triceps · Shoulders · Barbell", "#C9CFDC", "Pause 1 s on the chest, feet flat on the floor")}'
               f'<span style="display: flex; align-items: center; gap: 8px; font-size: 12px; color: {p["mute"]}">Measure{box(p, "Reps", "", None)}</span>{rm(p, "Bench press")}</div>')
    cols = '40px 108px 84px 92px 64px 84px 1fr'
    sets = [('1', 'Warm-up', '10', '40', '—', '60'), ('2', 'Normal', '6–8', '70', '8', '120'),
            ('3', 'Normal', '6–8', '72.5', '9', '120'), ('4', 'Drop set', '10', '55', '10', '—')]
    st = (f'<div style="margin-left: 60px; border-radius: 12px; background: {p["soft"]}; padding: 8px 12px; display: flex; flex-direction: column">'
          + ex_head(p, cols, ['Set', 'Type', 'Reps', 'Weight', 'RPE', 'Rest', '']))
    for i, (n, t, r, kg, rpe, rest) in enumerate(sets):
        st += ex_row(p, cols, [f'<span style="font-size: 13px; font-weight: 700">{n}</span>', set_type(p, t), box(p, r), box(p, kg, 'kg'), box(p, rpe, '', None, True, rpe == '—'),
                               box(p, rest, '' if rest == '—' else 's', None, True, rest == '—'), ''], top=i > 0, pad=4)
    st += (f'<div style="padding-top: 6px"><button style="height: 28px; padding: 0 8px; border-radius: 7px; border: 1px dashed {p["line"]}; background: transparent; color: {p["ink2"]}; font: 600 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 5px">{svg(I["plus"],13)}Add set</button></div></div>')
    out[-1] += st + '</div>'
    # collapsed rows
    cols2 = '18px 32px minmax(0, 1fr) 210px 24px'
    rows = [('Incline dumbbell press', 'Chest · Shoulders · Dumbbells', '#D8CFE3', '3 × 8–10 · 26 kg · rest 90 s', None, ''),
            ('Lateral raise', 'Shoulders · Dumbbells', '#E6D8C2', '3 × 15 · 8 kg', 'A', 'Slow lowering, 3 s down'),
            ('Rope pushdown', 'Triceps · Machine', '#CBD8C4', '3 × 12 · 25 kg · rest 60 s', 'A', '')]
    for n, sub, col, summ, ss, note in rows:
        lead = handle(p)
        name = ex_name(p, n, sub, col, note)
        if ss:
            name = name.replace('</span></span>', f' · <b style="color: {p["acc"]}">Superset {ss}</b></span></span>', 1) if False else name
        sumc = f'<span style="justify-self: end; display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: {p["ink"]}">{summ}<span style="display: flex; color: {p["mute"]}">{svg(I["chevD"],15)}</span></span>'
        out.append(ex_row(p, cols2, [lead, name, sumc, rm(p, n)]))
    # superset bracket around the last two rows
    ss_rows = out[-2:]
    out = out[:-2]
    out.append(f'<div style="position: relative; border-top: 1px solid {p["line"]}; margin-left: 0">'
               f'<span style="position: absolute; left: -14px; top: 10px; bottom: 10px; width: 4px; border-radius: 2px; background: {p["acc"]}"></span>'
               f'<span style="position: absolute; right: 40px; top: -10px; height: 20px; padding: 0 8px; border-radius: 10px; background: {p["accTint"]}; color: {p["acc"]}; font-size: 11px; font-weight: 700; display: flex; align-items: center">Superset · no rest between</span>'
               + ss_rows[0].replace(f'border-top: 1px solid {p["line"]}; ', '', 1) + ss_rows[1] + '</div>')
    return ''.join(out)

def simple_list(p, cols, labels, rows):
    out = ex_head(p, cols, labels)
    for i, r in enumerate(rows):
        out += ex_row(p, cols, r, top=True)
    return out

def fortime_list(p):
    cols = '18px 32px minmax(0, 1fr) 104px 96px 96px 24px'
    rows = []
    data = [('Row', 'Full body · Machine', '#C4D3DA', 'Distance', '1000', 'm', '—', ''),
            ('Thruster', 'Quadriceps · Shoulders · Barbell', '#D9C7B4', 'Reps', '50', '', '40', 'kg'),
            ('Pull-up', 'Back · Biceps · Bodyweight', '#CBD8C4', 'Reps', '30', '', '—', ''),
            ('Run', 'Full body · None', '#E6D8C2', 'Distance', '800', 'm', '—', '')]
    for n, sub, col, mt, v, u, kg, ku in data:
        rows.append([handle(p), ex_name(p, n, sub, col), box(p, mt, '', None, False), box(p, v, u), box(p, kg, ku, None, True, kg == '—'), rm(p, n)])
    return simple_list(p, cols, ['', '', 'Exercise · in this order', 'Measure', 'Target', 'Weight', ''], rows)

def amrap_list(p):
    cols = '18px 32px minmax(0, 1fr) 96px 96px 150px 24px'
    data = [('Kettlebell swing', 'Glutes · Hamstrings · Kettlebell', '#E6D8C2', '10', '24', 'kg', 'Russian swing'),
            ('Box jump', 'Quadriceps · Glutes · None', '#D9C7B4', '8', '—', '', '60 cm box'),
            ('Push-up', 'Chest · Triceps · Bodyweight', '#D8CFE3', '6', '—', '', '')]
    rows = [[handle(p), ex_name(p, n, sub, col), box(p, r, 'reps'), box(p, kg, ku, None, True, kg == '—'), box(p, note or 'Add a note', '', None, False, not note), rm(p, n)]
            for n, sub, col, r, kg, ku, note in data]
    return simple_list(p, cols, ['', '', 'Exercise · one round', 'Reps', 'Weight', 'Note', ''], rows)

def slot_picker(p, total, on, label):
    """Coach toggles which minutes / rounds an exercise runs in."""
    cells = ''.join(
        f'<button aria-pressed="{"true" if i in on else "false"}" aria-label="{label} {i}" style="width: 22px; height: 26px; padding: 0; border-radius: 6px; '
        f'border: 1px solid {p["acc"] if i in on else p["line"]}; background: {p["accTint"] if i in on else "transparent"}; color: {p["acc"] if i in on else p["mute"]}; '
        f'font: {700 if i in on else 500} 11px \'DM Sans\', sans-serif">{i}</button>' for i in range(1, total + 1))
    return f'<div role="group" aria-label="{label}s" style="display: flex; gap: 3px">{cells}</div>'

def emom_list(p):
    cols = '18px 32px minmax(0, 1fr) 260px 84px 84px 24px'
    data = [('Kettlebell swing', 'Glutes · Hamstrings · Kettlebell', '#E6D8C2', {1, 3, 5, 7, 9}, '12', '24', 'kg'),
            ('Burpee', 'Full body · Bodyweight', '#D4D9D2', {2, 4, 6, 8}, '8', '—', '')]
    rows = []
    for n, sub, col, mins, r, kg, ku in data:
        rows.append([handle(p), ex_name(p, n, sub, col), slot_picker(p, 10, mins, 'Minute'),
                     box(p, r, '' if r == '—' else 'reps', None, True, r == '—'), box(p, kg, ku, None, True, kg == '—'), rm(p, n)])
    note = f'<div style="padding-top: 8px; font-size: 12px; color: {p["mute"]}">Tap the minutes each exercise runs in. A minute with no exercise is a rest minute (here: minute 10).</div>'
    return simple_list(p, cols, ['', '', 'Exercise', 'Minutes', 'Reps', 'Weight', ''], rows) + note

def tabata_list(p):
    cols = '18px 32px minmax(0, 1fr) 210px 140px 24px'
    data = [('Air bike', 'Full body · Machine', '#C4D3DA', {1, 5}, 'Max calories'),
            ('Burpee', 'Full body · Bodyweight', '#D4D9D2', {2, 6}, 'Max reps'),
            ('Mountain climber', 'Core · Shoulders · Bodyweight', '#E3D3D6', {3, 7}, 'Max reps'),
            ('Jump squat', 'Quadriceps · Glutes · Bodyweight', '#D9C7B4', {4, 8}, 'Max reps')]
    rows = []
    for n, sub, col, rounds, goal in data:
        rows.append([handle(p), ex_name(p, n, sub, col), slot_picker(p, 8, rounds, 'Round'), box(p, goal, '', None, False), rm(p, n)])
    note = f'<div style="padding-top: 8px; font-size: 12px; color: {p["mute"]}">Tap the rounds each exercise runs in. Every round needs exactly one exercise.</div>'
    return simple_list(p, cols, ['', '', 'Exercise', 'Rounds', 'Goal', ''], rows) + note

def exercises_card(p, title_aside, inner):
    return card(p, h2(p, 'Exercises', title_aside) + f'<div style="display: flex; flex-direction: column">{inner}</div>' + add_row(p), extra='; flex: 1 1 auto; min-height: 0; overflow: hidden')

# ---------------- library panel ----------------
LIB = [('Back squat', 'Quadriceps · Glutes', 'Barbell', '#D9C7B4'), ('Deadlift', 'Hamstrings · Back', 'Barbell', '#E2C9B8'),
       ('Kettlebell swing', 'Glutes · Hamstrings', 'Kettlebell', '#E6D8C2'), ('Pull-up', 'Back · Biceps', 'Bodyweight', '#CBD8C4'),
       ('Dip', 'Triceps · Chest', 'Bodyweight', '#D8CFE3'), ('Face pull', 'Shoulders · Back', 'Machine', '#C4D3DA'),
       ('Goblet squat', 'Quadriceps · Glutes', 'Kettlebell', '#D9C7B4'), ('Plank', 'Core', 'Bodyweight', '#D4D9D2')]

def library(p):
    rows = ''.join(
        f'<div style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; border: 1px solid {p["line"]}; background: {p["surf"]}">'
        f'{handle(p)}{thumb(c, 32, 8)}<span style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 1px"><span style="font-size: 13px; font-weight: 600">{n}</span><span style="font-size: 11px; color: {p["mute"]}">{m} · {e}</span></span>'
        f'<button style="height: 28px; padding: 0 10px; border-radius: 8px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; font: 600 12px \'DM Sans\', sans-serif">Add</button></div>'
        for n, m, e, c in LIB)
    chips = ''.join(f'<button style="height: 28px; padding: 0 10px; border-radius: 999px; border: 1px {"solid " + p["acc"] if i == 0 else "dashed " + p["line"]}; background: {p["field"]}; color: {p["ink2"]}; font: 500 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap">{svg(I["plus"],12)}{l}</button>'
                    for i, l in enumerate(['Body part', 'Equipment', 'Category']))
    return (f'<aside aria-label="Exercise library" style="width: 320px; flex-shrink: 0; border-left: 1px solid {p["line"]}; background: {p["page"]}; padding: 20px 18px; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; overflow: hidden">'
            f'<div style="display: flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: {p["ink2"]}">{svg(I["dumbbell"],15)}EXERCISE LIBRARY</div>'
            + search(p, 'Search exercises…', 284) + f'<div style="display: flex; gap: 6px">{chips}</div>'
            + f'<span style="font-size: 12px; color: {p["mute"]}">Drag onto the list or press Add.</span>'
            + f'<div style="display: flex; flex-direction: column; gap: 8px">{rows}</div></aside>')

def editor_shell(p, top, left):
    """Editor page: sidebar + main column + exercise library on the right."""
    return (f'<div style="position: relative; width: 1440px; height: 900px; display: flex; background: {p["page"]}; font-family: \'DM Sans\', sans-serif; color: {p["ink"]}; overflow: hidden">\n'
            + nav(p, 'Workouts') + '\n'
            + f'<main style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; background: radial-gradient(640px 280px at 70% 0%, {p["glow1"]}, transparent 70%), {p["page"]}; padding: 22px 24px; gap: 14px; overflow: hidden">\n'
            + top + '\n' + left + '\n</main>\n' + library(p) + '\n</div>')

CH = lambda p, pri, sec=(): ''.join(bp(p, b, True, True) for b in pri) + ''.join(bp(p, b, False, True) for b in sec)

def editor(p, fmt):
    if fmt == 'Standard':
        return editor_shell(p, topbar(p, 'Upper push A', fmt_badge(p, 'Sets &amp; reps · ~45 min')),
            details(p, 'Upper push A', 'Heavy press first, then volume.', 'Standard',
                    setting(p, 'Default rest between sets', '90', 's'),
                    explainer(p, 'Client logs every set: reps, weight and how hard it felt (RPE). Rest timer runs between sets.'),
                    CH(p, ['Chest', 'Shoulders'], ['Triceps']))
            + exercises_card(p, '4 exercises · 14 sets · ~45 min', standard_list(p)))
    if fmt == 'ForTime':
        return editor_shell(p, topbar(p, 'Engine chipper', fmt_badge(p, 'For time · cap 20 min')),
            details(p, 'Engine chipper', 'Steady pace on the row, break pull-ups early.', 'ForTime',
                    setting(p, 'Time cap', '20', 'min'),
                    explainer(p, 'Client does all the work in order as fast as possible. Score: finish time, or reps done at the cap.'),
                    CH(p, ['Full body'], ['Quadriceps', 'Back']))
            + exercises_card(p, '4 exercises · score: time', fortime_list(p)))
    if fmt == 'AMRAP':
        return editor_shell(p, topbar(p, 'Conditioning', fmt_badge(p, 'AMRAP · 12 min')),
            details(p, 'Conditioning', 'Keep moving, scale box height if needed.', 'AMRAP',
                    setting(p, 'Time cap', '12', 'min'),
                    explainer(p, 'Client does as many rounds as they can in 12 minutes. Score: rounds plus extra reps.'),
                    CH(p, ['Glutes', 'Quadriceps'], ['Chest', 'Hamstrings']))
            + exercises_card(p, '3 exercises · score: rounds + reps', amrap_list(p)))
    if fmt == 'EMOM':
        return editor_shell(p, topbar(p, 'Swing EMOM', fmt_badge(p, 'EMOM · 10 min')),
            details(p, 'Swing EMOM', 'Rest for the rest of each minute.', 'EMOM',
                    setting(p, 'Interval', '60', 's') + setting(p, 'Rounds', '10', '') + f'<span style="padding-bottom: 8px; font-size: 13px; color: {p["mute"]}">= <b style="color: {p["ink"]}">10 min</b> total</span>',
                    explainer(p, 'Each minute: do that minute’s reps, then rest until the next minute.'),
                    CH(p, ['Glutes', 'Full body'], ['Hamstrings']))
            + exercises_card(p, '2 exercises · 9 work minutes', emom_list(p)))
    return editor_shell(p, topbar(p, 'Finisher', fmt_badge(p, 'Tabata · 4 min')),
        details(p, 'Finisher', 'All out on every work interval.', 'Tabata',
                setting(p, 'Work', '20', 's') + setting(p, 'Rest', '10', 's') + setting(p, 'Rounds', '8', '') + f'<span style="padding-bottom: 8px; font-size: 13px; color: {p["mute"]}">= <b style="color: {p["ink"]}">4 min</b> total</span>',
                explainer(p, 'Work 20 s, rest 10 s, 8 times. Each round runs the exercise picked for it.'),
                CH(p, ['Full body'], ['Core', 'Quadriceps']))
        + exercises_card(p, '4 exercises · 8 rounds', tabata_list(p)))

if __name__ == '__main__':
    out = []
    for p in PALS:
        n = p['name']
        out.append(write(f'PageWorkoutEditor{n}.dc.html', doc(p, 'Workout editor', editor(p, 'Standard'))))
        figs = [(cap, editor(p, f)) for cap, f in [('For time', 'ForTime'), ('AMRAP', 'AMRAP'), ('EMOM', 'EMOM'), ('Tabata', 'Tabata')]]
        out.append(write(f'PageWorkoutEditorFormats{n}.dc.html', doc(p, 'Workout editor formats', frames(p, 5940, figs), 5940, 928)))
    print('\n'.join(out))
