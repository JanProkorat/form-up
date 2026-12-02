"""Workout editor in the plan/template editor layout: collapsed rail, left panel
(Workout info | Exercises tabs), main area that changes with the workout format."""
import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tgen import *
from workout_editor import box, slot_picker, ex_head, ex_name, handle, rm, ex_row, set_type, standard_list, simple_list

Q = {'C': dict(panel='#F3F1EC', pline='#D6D1C7', tabOn='#3A3835', tabOff='#6B6863', ctl='#FFFFFF', chipOn='#141414', chipOnInk='#FFFFFF',
               chipOff='#FFFFFF', chipOffInk='#141414', card='#FFFFFF', bar='#FFFFFF'),
     'D': dict(panel='#1B1B1E', pline='#3A3A40', tabOn='#CFCAC2', tabOff='#958F87', ctl='#26262A', chipOn='#F4F2EE', chipOnInk='#26262A',
               chipOff='#26262A', chipOffInk='#F4F2EE', card='#26262A', bar='#18181A')}

# ---------- collapsed rail, copied from the template editor and extended ----------
def rail(p, active='Workouts'):
    s = open(f"{PROJ}/PageTemplateInfo{p['name']}.dc.html").read()
    n0 = s.index('<nav aria-label="Main navigation, collapsed"'); n1 = s.index('</nav>', n0) + 6
    nav = s[n0:n1]
    inact = re.search(r'<a href="#" aria-label="Recipes" title="Recipes" style="([^"]*)"', nav).group(1)
    act_m = re.search(r'<a href="#" aria-label="Plan templates" title="Plan templates" style="([^"]*)">(<span[^>]*></span>)', nav)
    act_style, marker = act_m.group(1), act_m.group(2)
    pt_start = nav.index('<a href="#" aria-label="Plan templates"'); pt_end = nav.index('</a>', pt_start) + 4
    pt = nav[pt_start:pt_end].replace(act_style, inact, 1).replace(marker, '', 1)
    def item(label, icon, on=False):
        st = act_style if on else inact
        return f'<a href="#" aria-label="{label}" title="{label}" style="{st}">{marker if on else ""}{svg(I[icon], 18)}</a>'
    extra = ''.join(item(l, ic, l == active) for l, ic in [('Exercises', 'dumbbell'), ('Workouts', 'workout'), ('Sessions', 'session'), ('Training templates', 'tplan')])
    return nav[:pt_start] + pt + extra + nav[pt_end:]

# ---------- left panel ----------
def panel(p, tab, body, tabs=(('WORKOUT INFO', None), ('EXERCISES', 'dumbbell')), label=('Workout info', 'Exercise library')):
    q = Q[p['name']]
    def t(label, icon, on):
        sel = f'color: {q["tabOn"]}; box-shadow: inset 0 -2px 0 {q["tabOn"]}' if on else f'color: {q["tabOff"]}'
        return (f'<button role="tab" aria-selected="{"true" if on else "false"}" style="display: flex; align-items: center; gap: 7px; height: 30px; padding: 0; border: none; background: transparent; '
                f"font: 700 11px 'DM Sans', sans-serif; letter-spacing: 0.14em; {sel}\">{svg(icon, 14)}{label}</button>")
    info_ic = '<circle cx="12" cy="12" r="8.5"></circle><path d="M12 11v5"></path><path d="M12 8h.01"></path>'
    head = (f'<div style="display: flex; align-items: center; gap: 8px"><div role="tablist" aria-label="Side panel" style="display: flex; align-items: center; gap: 16px">'
            + t(tabs[0][0], info_ic, tab == 'info') + t(tabs[1][0], I[tabs[1][1]], tab == 'ex') + '</div>'
            + f'<button aria-label="Collapse panel" title="Collapse panel" style="margin-left: auto; width: 30px; height: 30px; border-radius: 8px; border: 1px solid {p["line"]}; background: {q["ctl"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">'
            + svg('<path d="M15 6l-6 6 6 6"></path><path d="M20 4v16"></path>', 14) + '</button></div>')
    return (f'<aside aria-label="{label[0] if tab == "info" else label[1]}" style="position: relative; z-index: 1; width: 320px; flex-shrink: 0; background: {q["panel"]}; border-right: 2px solid {q["pline"]}; '
            f'box-shadow: 6px 0 24px rgba(0,0,0,0.07); padding: 18px 16px; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; overflow: hidden">{head}{body}</aside>')

def plabel(p, text, req=False):
    star = f' <span style="color: {p["danger"]}">*</span>' if req else ''
    return f'<span style="font-size: 12px; font-weight: 600; color: {p["ink2"]}">{text}{star}</span>'

def pfield(p, label, value, unit='', req=False, multiline=False, select=False):
    q = Q[p['name']]
    u = f'<span style="margin-left: auto; font-weight: 400; color: {p["mute"]}; display: flex">{unit}</span>' if unit else ''
    if select:
        u = f'<span style="margin-left: auto; font-weight: 400; color: {p["mute"]}; display: flex">{svg(I["chevD"], 14)}</span>'
    if multiline:
        inner = (f'<span style="min-height: 54px; padding: 9px 11px 0; box-sizing: border-box; border-radius: 9px; border: 1px solid {p["line"]}; background: {q["ctl"]}; '
                 f'font-size: 13px; line-height: 1.4">{value}</span>')
    else:
        inner = (f'<span style="height: 38px; padding: 0 11px; box-sizing: border-box; border-radius: 9px; border: 1px solid {p["line"]}; background: {q["ctl"]}; display: flex; align-items: center; '
                 f'gap: 8px; font-size: 13px; font-weight: 600; white-space: nowrap">{value}{u}</span>')
    return f'<div style="display: flex; flex-direction: column; gap: 5px">{plabel(p, label, req) if label else ""}{inner}</div>'

def caps(p, text):
    return f'<span style="padding-top: 6px; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["mute"]}">{text}</span>'

def chip(p, text, on):
    q = Q[p['name']]
    bg, fg, bd = (q['chipOn'], q['chipOnInk'], q['chipOn']) if on else (q['chipOff'], q['chipOffInk'], p['line'])
    return f'<button aria-pressed="{"true" if on else "false"}" style="height: 28px; padding: 0 10px; border-radius: 14px; font: 600 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; background: {bg}; color: {fg}; border: 1px solid {bd}">{text}</button>'

def hint(p, text):
    return f'<span style="font-size: 11px; line-height: 1.45; color: {p["mute"]}">{text}</span>'

FMT = [('Standard', 'Sets &amp; reps'), ('ForTime', 'For time'), ('AMRAP', 'AMRAP'), ('EMOM', 'EMOM'), ('Tabata', 'Tabata')]

def grid(cols, *cells):
    return f'<div style="display: grid; grid-template-columns: {cols}; gap: 8px">' + ''.join(cells) + '</div>'

def summary_card(p, big, unit, rows, chips, title='WORKOUT SUMMARY'):
    q = Q[p['name']]
    r = ''.join(f'<div style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 11px; color: {p["mute"]}">{k}</span><span style="font-size: 13px; font-weight: 700">{v}</span></div>' for k, v in rows)
    return (f'<div style="display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: 14px; border: 1px solid {p["line"]}; background: {q["card"]}; box-shadow: 0 1px 2px rgba(20,20,20,0.06), 0 6px 16px rgba(20,20,20,0.07)">'
            f'<span style="font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["mute"]}">{title}</span>'
            f"<span style=\"display: flex; align-items: baseline; gap: 6px\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 26px; font-weight: 600; color: {p['acc']}\">{big}</span><span style=\"font-size: 13px; color: {p['mute']}\">{unit}</span></span>"
            f'<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px">{r}</div>'
            f'<div style="display: flex; flex-wrap: wrap; gap: 4px">{chips}</div></div>')

def info_body(p, w):
    chips = ''.join(fmt_option(p, key, label, key == w['fmt']) for key, label in FMT)
    foot = (f'<div style="margin-top: auto; padding-top: 10px; border-top: 1px solid {p["line"]}; display: flex; align-items: center; gap: 14px; font-size: 12px; color: {p["ink2"]}">'
            f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg(I["session"], 14)}<b>{w["used"]}</b> sessions</span>'
            f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg(I["globe"] if w["public"] else I["lock"], 14)}{"Public · all coaches" if w["public"] else "My library · only you"}</span></div>')
    return (pfield(p, 'Workout name', w['name'], req=True) + pfield(p, 'Note for the client', w['note'], multiline=True)
            + caps(p, 'FORMAT') + f'<div role="group" aria-label="Format" style="display: flex; flex-wrap: wrap; gap: 6px">{chips}</div>'
            + w['settings'] + hint(p, w['hint']) + summary_card(p, *w['summary']) + foot)

LIB = [('Back squat', 'Quadriceps · Glutes', 'Barbell', '#D9C7B4'), ('Deadlift', 'Hamstrings · Back', 'Barbell', '#E2C9B8'),
       ('Kettlebell swing', 'Glutes · Hamstrings', 'Kettlebell', '#E6D8C2'), ('Pull-up', 'Back · Biceps', 'Bodyweight', '#CBD8C4'),
       ('Dip', 'Triceps · Chest', 'Bodyweight', '#D8CFE3'), ('Face pull', 'Shoulders · Back', 'Machine', '#C4D3DA'),
       ('Goblet squat', 'Quadriceps · Glutes', 'Kettlebell', '#D9C7B4'), ('Plank', 'Core', 'Bodyweight', '#D4D9D2'),
       ('Burpee', 'Full body', 'Bodyweight', '#D4D9D2'), ('Box jump', 'Quadriceps · Glutes', 'None', '#E6D8C2')]

def ex_body(p):
    q = Q[p['name']]
    filt = (f'<button aria-label="Filters" style="width: 36px; height: 36px; flex-shrink: 0; border-radius: 10px; border: 1px solid {p["line"]}; background: {q["ctl"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">'
            + svg('<path d="M4 7h10"></path><path d="M18 7h2"></path><circle cx="16" cy="7" r="2"></circle><path d="M4 17h4"></path><path d="M12 17h8"></path><circle cx="10" cy="17" r="2"></circle>', 16) + '</button>')
    srch = search(p, 'Search exercises…', 240).replace(f'background: {p["field"]}', f'background: {q["ctl"]}', 1)
    chips = ''.join(chip(p, t, i == 0) for i, t in enumerate(['All', 'Mine', 'Strength', 'Cardio', 'Mobility']))
    cards = ''.join(
        f'<div style="display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 6px; border-radius: 12px; border: 1px solid {p["line"]}; background: {q["card"]}; box-shadow: 0 1px 3px rgba(0,0,0,0.05); cursor: grab">'
        f'<span style="display: flex; color: {p["mute"]}">{svg(I["drag"], 14)}</span>{thumb(c, 34, 9)}'
        f'<span style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px"><span style="font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{n}</span>'
        f'<span style="font-size: 11px; color: {p["mute"]}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{m} · {e}</span></span>'
        f'<button aria-label="Add {n}" style="width: 28px; height: 28px; flex-shrink: 0; border-radius: 14px; border: 1px solid {p["line"]}; background: {q["ctl"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(I["plus"], 14)}</button></div>'
        for n, m, e, c in LIB)
    return (f'<div style="display: flex; gap: 8px">{srch}{filt}</div><div style="display: flex; flex-wrap: wrap; gap: 6px">{chips}</div>'
            + hint(p, 'Drag onto the list, or press + to add at the end.') + f'<div style="display: flex; flex-direction: column; gap: 7px">{cards}</div>')

# ---------- main area ----------
def topbar(p, name, badge, crumb='Workouts'):
    q = Q[p['name']]
    ib = lambda lbl, path: f'<button aria-label="{lbl}" title="{lbl}" style="width: 30px; height: 30px; border-radius: 8px; border: 1px solid {p["line"]}; background: {q["bar"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(path, 16)}</button>'
    check = '<path d="M5 12.5l4.5 4.5L19 7.5"></path>'
    return (f'<div style="flex-shrink: 0; margin: -22px -24px 2px; padding: 10px 24px; background: {q["bar"]}; border-bottom: 1px solid {p["line"]}; display: flex; align-items: center; gap: 12px">'
            f'<a href="#" aria-label="Back to {crumb.lower()}" title="Back to {crumb.lower()}" style="width: 30px; height: 30px; border-radius: 8px; border: 1px solid {p["line"]}; background: {q["bar"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; text-decoration: none">{svg(I["chevL"], 16)}</a>'
            f'<span style="font-size: 13px; color: {p["mute"]}">{crumb} /</span>'
            f"<h1 style=\"margin: 0; font-family: 'Outfit', sans-serif; font-size: 24px; font-weight: 600\">{name}</h1>{badge}"
            f'<span style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: {p["mute"]}">{svg(check, 13)}Saved</span>'
            f'<div style="margin-left: auto; display: flex; align-items: center; gap: 8px">'
            + ib('Undo', '<path d="M9 14L4 9l5-5"></path><path d="M4 9h11a5 5 0 0 1 0 10h-3"></path>')
            + ib('Redo', '<path d="M15 14l5-5-5-5"></path><path d="M20 9H9a5 5 0 0 0 0 10h3"></path>')
            + f"<button style=\"height: 30px; padding: 0 12px; border-radius: 8px; border: none; background: {p['btn']}; color: {p['btnInk']}; font: 600 13px 'DM Sans', sans-serif; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap\">{svg(check, 16)}Save</button></div></div>")

def badge(p, text):
    return fmt_chip(p, text, 24, 12)

def recolor(p, html, key):
    """Swap the training orange for the workout format's colour."""
    return html.replace(p['accTint'], fmt_tint(p, key)).replace(p['acc'], fmt_color(p, key))

def exc(p, key, i):
    """Exercise i inside an EMOM/Tabata plan: same format hue, told apart by lightness (solid, mid, light, outline)."""
    c = fmt_color(p, key)
    on_solid = '#FFFFFF' if p['name'] == 'C' else '#141414'
    return [(c, on_solid, f'background: {c}'),
            (c + '66', p['ink'], f'background: {c}99'),
            (fmt_tint(p, key) + f'; box-shadow: inset 0 0 0 1.5px {c}', p['ink'], f'box-shadow: inset 0 0 0 2px {c}'),
            ('transparent; box-shadow: inset 0 0 0 1.5px ' + c + '; background-image: repeating-linear-gradient(135deg, ' + c + '33 0 4px, transparent 4px 8px)', p['ink'],
             f'box-shadow: inset 0 0 0 2px {c}; background-image: repeating-linear-gradient(135deg, {c}66 0 2px, transparent 2px 4px)')][i]

def fmt_option(p, key, label, on):
    """Format choice chip: selection stays ink; the icon always shows the format colour."""
    q = Q[p['name']]
    ic_col = fmt_color(p, key)
    bg, fg, bd = (q['chipOn'], q['chipOnInk'], q['chipOn']) if on else (q['chipOff'], q['chipOffInk'], p['line'])
    return (f'<button aria-pressed="{"true" if on else "false"}" style="height: 28px; padding: 0 10px 0 8px; border-radius: 14px; font: 600 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 5px; '
            f'background: {bg}; color: {fg}; border: 1px solid {bd}"><span style="display: flex; color: {ic_col}">{svg(FMT_ICON[key], 13)}</span>{label}</button>')

def mcard(p, title, aside, inner, grow=False):
    a = f'<span style="margin-left: auto; font-size: 12px; color: {p["mute"]}">{aside}</span>' if aside else ''
    g = '; flex: 1 1 auto; min-height: 0; overflow: hidden' if grow else ''
    return (f'<section style="border-radius: 16px; border: 1px solid {p["line"]}; background: {p["surf"]}; padding: 14px 18px; display: flex; flex-direction: column; gap: 10px{g}">'
            f'<div style="display: flex; align-items: center; gap: 8px"><h2 style="margin: 0; font-size: 14px; font-weight: 700">{title}</h2>{a}</div>{inner}</section>')

def add_line(p):
    return (f'<div style="display: flex; align-items: center; justify-content: center; gap: 8px; height: 40px; border-radius: 12px; border: 1px dashed {p["line"]}; font-size: 12px; color: {p["mute"]}">'
            f'{svg(I["plus"], 14)}Drop an exercise here, or press + in the library</div>')

def strip(p, cells, label):
    """Timeline of minutes / rounds, coloured by exercise."""
    return (f'<div role="img" aria-label="{label}" style="display: flex; gap: 4px">'
            + ''.join(f'<div style="flex: {w} 1 0; min-width: 0; height: 46px; border-radius: 8px; background: {bg}; color: {fg}; padding: 5px 7px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden">'
                      f'<span style="font-size: 10px; font-weight: 700; opacity: 0.8">{top}</span><span style="font-size: 11px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{txt}</span></div>'
                      for w, bg, fg, top, txt in cells) + '</div>')

def emom_strip(p):
    plan = {1: 0, 3: 0, 5: 0, 7: 0, 9: 0, 2: 1, 4: 1, 6: 1, 8: 1}
    names = ['KB swing · 12', 'Burpee · 8']
    cells = []
    for m in range(1, 11):
        if m in plan:
            bg, fg, _ = exc(p, 'EMOM', plan[m])
            cells.append((1, bg, fg, f'MIN {m}', names[plan[m]]))
        else:
            cells.append((1, p['soft'], p['mute'], f'MIN {m}', 'Rest'))
    return strip(p, cells, 'EMOM minute plan')

def tabata_strip(p):
    plan = {1: 0, 5: 0, 2: 1, 6: 1, 3: 2, 7: 2, 4: 3, 8: 3}
    names = ['Air bike', 'Burpee', 'Climber', 'Jump squat']
    cells = []
    for r in range(1, 9):
        bg, fg, _ = exc(p, 'Tabata', plan[r])
        cells.append((2, bg, fg, f'R{r} · 20 s', names[plan[r]]))
        cells.append((1, p['soft'], p['mute'], '10 s', 'Rest'))
    return strip(p, cells[:-1], 'Tabata round plan')

def emom_rows(p):
    cols = '18px 32px minmax(0, 1fr) 270px 90px 90px 24px'
    data = [('Kettlebell swing', 'Glutes · Hamstrings · Kettlebell', '#E6D8C2', {1, 3, 5, 7, 9}, '12', '24', 'kg', 0, 'Hips drive it, arms just guide'),
            ('Burpee', 'Full body · Bodyweight', '#D4D9D2', {2, 4, 6, 8}, '8', '—', '', 1, '')]
    rows = []
    for n, sub, col, mins, r, kg, ku, ci, note in data:
        dot = f'<span style="width: 12px; height: 12px; border-radius: 6px; {exc(p, "EMOM", ci)[2]}"></span>'
        rows.append([dot, ex_name(p, n, sub, col, note), recolor(p, slot_picker(p, 10, mins, 'Minute'), 'EMOM'), box(p, r, 'reps'), box(p, kg, ku, None, True, kg == '—'), rm(p, n)])
    return simple_list(p, cols, ['', '', 'Exercise', 'Runs in minutes', 'Reps', 'Weight', ''], rows)

def tabata_rows(p):
    cols = '18px 32px minmax(0, 1fr) 220px 150px 24px'
    data = [('Air bike', 'Full body · Machine', '#C4D3DA', {1, 5}, 'Max calories', 0, 'Arms and legs together'), ('Burpee', 'Full body · Bodyweight', '#D4D9D2', {2, 6}, 'Max reps', 1, ''),
            ('Mountain climber', 'Core · Shoulders · Bodyweight', '#E3D3D6', {3, 7}, 'Max reps', 2, ''), ('Jump squat', 'Quadriceps · Glutes · Bodyweight', '#D9C7B4', {4, 8}, 'Max reps', 3, 'Land soft, knees out')]
    rows = []
    for n, sub, col, rounds, goal, ci, note in data:
        dot = f'<span style="width: 12px; height: 12px; border-radius: 6px; {exc(p, "Tabata", ci)[2]}"></span>'
        rows.append([dot, ex_name(p, n, sub, col, note), recolor(p, slot_picker(p, 8, rounds, 'Round'), 'Tabata'), box(p, goal, '', None, False), rm(p, n)])
    return simple_list(p, cols, ['', '', 'Exercise', 'Runs in rounds', 'Goal', ''], rows)

def amrap_main(p):
    cols = '18px 32px minmax(0, 1fr) 110px 110px 24px'
    data = [('Kettlebell swing', 'Glutes · Hamstrings · Kettlebell', '#E6D8C2', '10', '24', 'kg', 'Russian swing, to eye level'),
            ('Box jump', 'Quadriceps · Glutes · None', '#D9C7B4', '8', '—', '', '60 cm box, step down'),
            ('Push-up', 'Chest · Triceps · Bodyweight', '#D8CFE3', '6', '—', '', '')]
    rows = [[handle(p), ex_name(p, n, sub, col, note), box(p, r, 'reps'), box(p, kg, ku, None, True, kg == '—'), rm(p, n)]
            for n, sub, col, r, kg, ku, note in data]
    loop = (f'<div style="display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 12px; background: {p["accTint"]}">'
            f'<span style="display: flex; color: {p["acc"]}">{svg(I["repeat"], 22)}</span>'
            f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 28px; font-weight: 600; color: {p['acc']}\">12:00</span>"
            f'<span style="font-size: 13px; color: {p["ink2"]}">Repeat the round below until time runs out. Score: <b style="color: {p["ink"]}">rounds + extra reps</b>.</span></div>')
    return mcard(p, 'How it runs', '', loop) + mcard(p, 'One round', '3 exercises · 24 reps', simple_list(p, cols, ['', '', 'Exercise', 'Reps', 'Weight', ''], rows) + add_line(p), grow=True)

def fortime_main(p):
    cols = '18px 28px 32px minmax(0, 1fr) 110px 100px 100px 24px'
    data = [('Row', 'Full body · Machine', '#C4D3DA', 'Distance', '1000', 'm', '—', '', 'Damper on 5'), ('Thruster', 'Quadriceps · Shoulders · Barbell', '#D9C7B4', 'Reps', '50', '', '40', 'kg', 'Break into sets of 10'),
            ('Pull-up', 'Back · Biceps · Bodyweight', '#CBD8C4', 'Reps', '30', '', '—', '', ''), ('Run', 'Full body · None', '#E6D8C2', 'Distance', '800', 'm', '—', '', '')]
    rows = []
    for i, (n, sub, col, mt, v, u, kg, ku, note) in enumerate(data):
        num = f'<span style="width: 24px; height: 24px; border-radius: 12px; background: {p["btn"]}; color: {p["btnInk"]}; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center">{i + 1}</span>'
        rows.append([handle(p), num, ex_name(p, n, sub, col, note), box(p, mt, '', None, False), box(p, v, u), box(p, kg, ku, None, True, kg == '—'), rm(p, n)])
    flow = (f'<div style="display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 12px; background: {p["accTint"]}">'
            f'<span style="display: flex; color: {p["acc"]}">{svg(I["clock"], 22)}</span>'
            f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 28px; font-weight: 600; color: {p['acc']}\">cap 20:00</span>"
            f'<span style="font-size: 13px; color: {p["ink2"]}">Do every step in order, as fast as possible. Score: <b style="color: {p["ink"]}">finish time</b>, or reps done at the cap.</span></div>')
    return mcard(p, 'How it runs', '', flow) + mcard(p, 'Steps, in order', '4 steps', simple_list(p, cols, ['', '', '', 'Exercise', 'Measure', 'Target', 'Weight', ''], rows) + add_line(p), grow=True)

def emom_main(p):
    return (mcard(p, 'Minute plan', '10 × 60 s · 9 work minutes, 1 rest', emom_strip(p))
            + mcard(p, 'Exercises', 'Tap the minutes each exercise runs in', emom_rows(p) + add_line(p), grow=True))

def tabata_main(p):
    return (mcard(p, 'Round plan', '8 rounds · 20 s work, 10 s rest · 4 min', tabata_strip(p))
            + mcard(p, 'Exercises', 'Tap the rounds each exercise runs in', tabata_rows(p) + add_line(p), grow=True))

def standard_main(p):
    return mcard(p, 'Exercises', '4 exercises · 14 sets · ~45 min · drag to reorder', standard_list(p) + add_line(p), grow=True)

def page(p, w, tab):
    body = info_body(p, w) if tab == 'info' else ex_body(p)
    main = (f'<div style="position: relative; flex-grow: 1; min-width: 0; height: 900px; padding: 22px 24px; box-sizing: border-box; '
            f'background: radial-gradient(640px 280px at 88% 0%, {p["glow1"]}, transparent 70%), {p["page"]}; display: flex; flex-direction: column; gap: 14px; overflow: hidden">'
            + topbar(p, w['name'], badge(p, w['badge'])) + w['main'](p) + '</div>')
    return (f'<div style="position: relative; width: 1440px; height: 900px; display: flex; background: {p["page"]}; font-family: \'DM Sans\', sans-serif; color: {p["ink"]}; overflow: hidden">'
            + rail(p) + panel(p, tab, body) + main + '</div>')

def W(p):
    CH = lambda pri, sec=(): ''.join(bp(p, b, True, True) for b in pri) + ''.join(bp(p, b, False, True) for b in sec)
    f = lambda *a, **k: pfield(p, *a, **k)
    return {
        'Standard': dict(fmt='Standard', name='Upper push A', note='Heavy press first, then volume.', badge='Sets &amp; reps · ~45 min', main=standard_main,
                         settings=grid('1fr 1fr', f('Rest between sets', '90', 's'), f('Rest between exercises', '120', 's')),
                         hint='Client logs every set: reps, weight and RPE. A rest timer runs between sets.',
                         summary=('~45', 'min', [('Exercises', '4'), ('Sets', '14'), ('Equipment', '3')], CH(['Chest', 'Shoulders'], ['Triceps'])), used=3, public=False),
        'ForTime': dict(fmt='ForTime', name='Engine chipper', note='Steady pace on the row, break pull-ups early.', badge='For time · cap 20 min', main=fortime_main,
                        settings=grid('1fr 1fr', f('Time cap', '20', 'min'), f('Score', 'Time', select=True)),
                        hint='All steps in order, as fast as possible. If the cap hits first, the score is reps done.',
                        summary=('20', 'min cap', [('Steps', '4'), ('Total reps', '80'), ('Distance', '1.8 km')], CH(['Full body'], ['Quadriceps', 'Back'])), used=1, public=True),
        'AMRAP': dict(fmt='AMRAP', name='Conditioning', note='Keep moving, scale box height if needed.', badge='AMRAP · 12 min', main=amrap_main,
                      settings=grid('1fr 1fr', f('Time cap', '12', 'min'), f('Score', 'Rounds + reps', select=True)),
                      hint='Client repeats the round until time runs out, then logs rounds and extra reps.',
                      summary=('12', 'min', [('Exercises', '3'), ('Reps / round', '24'), ('Equipment', '1')], CH(['Glutes', 'Quadriceps'], ['Chest'])), used=2, public=True),
        'EMOM': dict(fmt='EMOM', name='Swing EMOM', note='Rest for the rest of each minute.', badge='EMOM · 10 min', main=emom_main,
                     settings=grid('1fr 1fr', f('Interval', '60', 's'), f('Rounds', '10')) + hint(p, '= <b>10 min</b> total'),
                     hint='Each interval: do its reps, rest until the next one starts. Pick the minutes for each exercise in the main area.',
                     summary=('10', 'min', [('Exercises', '2'), ('Work min', '9'), ('Rest min', '1')], CH(['Glutes', 'Full body'], ['Hamstrings'])), used=4, public=False),
        'Tabata': dict(fmt='Tabata', name='Finisher', note='All out on every work interval.', badge='Tabata · 4 min', main=tabata_main,
                       settings=grid('1fr 1fr 1fr', f('Work', '20', 's'), f('Rest', '10', 's'), f('Rounds', '8')) + hint(p, '= <b>4 min</b> total'),
                       hint='Work, rest, repeat. Pick the rounds for each exercise in the main area.',
                       summary=('4', 'min', [('Exercises', '4'), ('Rounds', '8'), ('Work', '2:40')], CH(['Full body'], ['Core', 'Quadriceps'])), used=6, public=True),
    }

def big_chip(p, text, on):
    """Large choice pill, as in the New template drawer (selected = dark with a check)."""
    check = svg('<path d="M5 12.5l4.5 4.5L19 7.5"></path>', 14) if on else ''
    st = (f'background: {p["btn"]}; color: {p["btnInk"]}; border: 1px solid {p["btn"]}' if on
          else f'background: {p["surf"]}; color: {p["ink"]}; border: 1px solid {p["line"]}')
    return f'<button aria-pressed="{"true" if on else "false"}" style="height: 36px; padding: 0 14px; border-radius: 18px; {st}; font: 500 14px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 6px">{check}{text}</button>'

NEW = {  # name, note, settings [(label, value, unit, required)], columns, explanation
    'Standard': ('Upper push B', 'Heavy press first, then volume.', [('Rest between sets', '90', 's', False), ('Rest between exercises', '120', 's', False)], 2,
                 'Client logs every set: reps, weight and RPE. A rest timer runs between sets. You set the sets per exercise in the editor.'),
    'ForTime': ('Engine chipper', 'Steady pace on the row.', [('Time cap', '20', 'min', True), ('Score', 'Time', 'select', False)], 2,
                'All steps in order, as fast as possible. If the cap hits first, the score is reps done.'),
    'AMRAP': ('Conditioning', 'Keep moving, scale box height if needed.', [('Time cap', '12', 'min', True), ('Score', 'Rounds + reps', 'select', False)], 2,
              'Client repeats one round until time runs out, then logs rounds and extra reps.'),
    'EMOM': ('Swing EMOM', 'Rest for the rest of each minute.', [('Interval', '60', 's', True), ('Rounds', '10', '', True)], 2,
             '= <b>10 min</b> total. In the editor you pick which minutes each exercise runs in; empty minutes are rest.'),
    'Tabata': ('Finisher', 'All out on every work interval.', [('Work', '20', 's', True), ('Rest', '10', 's', True), ('Rounds', '8', '', True)], 3,
               '= <b>4 min</b> total. In the editor you pick which rounds each exercise runs in.'),
}

def new_workout_drawer(p, fmt='AMRAP'):
    lab = lambda t, req=False, opt='': (f'<span style="font-size: 14px; font-weight: 600; color: {p["ink"]}">{t}'
                                       + (f'<span style="color: {p["danger"]}"> *</span>' if req else '')
                                       + (f'<span style="font-weight: 400; color: {p["mute"]}"> {opt}</span>' if opt else '') + '</span>')
    inp = lambda v, unit='', h=42, sel=False: (f'<span style="height: {h}px; padding: 0 14px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["field"]}; display: flex; align-items: center; font-size: 15px; color: {p["ink"]}">{v}'
                                               + (f'<span style="margin-left: auto; color: {p["mute"]}">{unit}</span>' if unit else '')
                                               + (f'<span style="margin-left: auto; display: flex; color: {p["mute"]}">{svg(I["chevD"])}</span>' if sel else '') + '</span>')
    blk = lambda *parts: '<div style="display: flex; flex-direction: column; gap: 8px">' + ''.join(parts) + '</div>'
    hintp = lambda t: f'<span style="font-size: 13px; color: {p["mute"]}">{t}</span>'
    name, note, settings, ncol, expl = NEW[fmt]
    fmts = ''.join(big_chip(p, lbl, k == fmt).replace('gap: 6px">', f'gap: 6px"><span style="display: flex; color: {fmt_color(p, k)}">{svg(FMT_ICON[k], 15)}</span>', 1) for k, lbl in FMT)
    cells = ''.join(blk(lab(l, req), inp(v, sel=True) if u == 'select' else inp(v, u)) for l, v, u, req in settings)
    body = '\n'.join([
        blk(lab('Name', True), inp(name)),
        blk(lab('Note for the client'), f'<span style="min-height: 64px; padding: 11px 14px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; font-size: 15px; line-height: 1.4; color: {p["ink"]}">{note}</span>'),
        blk(lab('Format', True), f'<div role="group" aria-label="Format" style="display: flex; flex-wrap: wrap; gap: 8px">{fmts}</div>',
            hintp('Sets how the editor and the client app run this workout. You can change it later.')),
        blk(f'<div style="display: grid; grid-template-columns: repeat({ncol}, minmax(0, 1fr)); gap: 12px">{cells}</div>', hintp(expl)),
        blk(lab('Library'), f'<div style="display: flex; flex-wrap: wrap; gap: 8px">{big_chip(p, "My library · only you", True)}{big_chip(p, "Public · all coaches", False)}</div>'),
    ])
    footer = '<span style="margin-left: auto"></span>' + btn_secondary(p, 'Cancel') + btn_primary(p, 'Create &amp; open editor', None)
    return drawer(p, 'New workout', 'New workout', 'Set the basics — you’ll add exercises in the editor', body, footer)

if __name__ == '__main__':
    import phase1  # rewrites the list boards and gives the card grid for the background
    out = []
    for p in PALS:
        n = p['name']; w = W(p)
        bg = phase1.workouts_cards_main(p)
        out.append(write(f'PageWorkoutNew{n}.dc.html', doc(p, 'New workout', shell(p, 'Workouts', bg, new_workout_drawer(p, 'Standard')))))
        nf = [(cap, shell(p, 'Workouts', bg, new_workout_drawer(p, k))) for cap, k in [('For time', 'ForTime'), ('AMRAP', 'AMRAP'), ('EMOM', 'EMOM'), ('Tabata', 'Tabata')]]
        out.append(write(f'PageWorkoutNewFormats{n}.dc.html', doc(p, 'New workout formats', frames(p, 5940, nf), 5940, 928)))
        out.append(write(f'PageWorkoutEditor{n}.dc.html', doc(p, 'Workout editor', page(p, w['Standard'], 'ex'))))
        figs = [(cap, page(p, w[k], 'info')) for cap, k in [('Sets &amp; reps · Workout info tab', 'Standard'), ('For time', 'ForTime'), ('AMRAP', 'AMRAP'), ('EMOM', 'EMOM'), ('Tabata', 'Tabata')]]
        out.append(write(f'PageWorkoutEditorFormats{n}.dc.html', doc(p, 'Workout editor formats', frames(p, 7440, figs), 7440, 928)))
    print('\n'.join(out))
