import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tgen import *

# ---------------- data ----------------
EX = [  # name, video length, thumb, primary, secondary, equipment, category, tags, library
    ('Barbell back squat', '0:42', '#D9C7B4', ['Quads', 'Glutes'], ['Hamstrings', 'Core'], 'Barbell', 'Strength', ['Compound'], 'System'),
    ('Bench press', '0:38', '#C9CFDC', ['Chest'], ['Triceps', 'Shoulders'], 'Barbell, bench', 'Strength', ['Compound'], 'System'),
    ('Romanian deadlift', '0:51', '#E2C9B8', ['Hamstrings', 'Glutes'], ['Lower back'], 'Barbell', 'Strength', ['Compound'], 'Mine'),
    ('Pull-up', '0:29', '#CBD8C4', ['Back'], ['Biceps'], 'Pull-up bar', 'Strength', [], 'System'),
    ('Dumbbell shoulder press', '0:33', '#D8CFE3', ['Shoulders'], ['Triceps'], 'Dumbbells', 'Strength', ['Beginner'], 'Mine'),
    ('Walking lunge', '0:35', '#E6D8C2', ['Quads', 'Glutes'], [], 'Dumbbells', 'Strength', ['Unilateral'], 'Shared'),
    ('Plank', '0:24', '#D4D9D2', ['Core'], ['Shoulders'], 'Bodyweight', 'Core', ['Home'], 'System'),
    ('Rowing machine intervals', '0:46', '#C4D3DA', ['Full body'], [], 'Rowing machine', 'Cardio', ['Finisher'], 'Mine'),
    ('Hip flexor stretch', '0:31', '#E3D3D6', ['Hips'], [], 'None', 'Mobility', ['Rehab'], 'System'),
]

def exercises_main(p):
    head = [th(p, 'Name', 'down'), th(p, 'Body parts'), th(p, 'Equipment', 'sort'), th(p, 'Category', 'sort'), th(p, 'Tags'), th(p, 'Library', 'sort')]
    rows = []
    for name, ln, col, pri, sec, eq, cat, tags, lib in EX:
        rows.append([
            td(p, f'<div style="display: flex; align-items: center; gap: 12px">{thumb(col)}<span style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 14px; font-weight: 600">{name}</span><span style="font-size: 12px; color: {p["mute"]}">Video · {ln}</span></span></div>'),
            td(p, '<div style="display: flex; flex-wrap: wrap; gap: 4px">' + ''.join(bp(p, b) for b in pri) + ''.join(bp(p, b, False) for b in sec) + '</div>'),
            td(p, eq, f'; color: {p["ink2"]}'),
            td(p, cat, f'; color: {p["ink2"]}'),
            td(p, '<div style="display: flex; gap: 6px">' + ''.join(tag(t, TAGC[t]) for t in tags) + '</div>'),
            td(p, lib_badge(p, lib)),
        ])
    filters = (f'<div style="display: flex; align-items: center; gap: 10px">{search(p, "Search exercises…")}'
               + filter_chip(p, 'Body part', 2) + filter_chip(p, 'Equipment') + filter_chip(p, 'Category') + filter_chip(p, 'Owner') + filter_chip(p, 'Tags')
               + f'<span style="margin-left: auto">{btn_primary(p, "New Exercise")}</span></div>')
    legend = (f'<div style="display: flex; align-items: center; gap: 14px; font-size: 12px; color: {p["mute"]}; margin-top: -6px">'
              f'<span style="display: inline-flex; align-items: center; gap: 6px">{bp(p, "Quads", True, True)} main muscles</span>'
              f'<span style="display: inline-flex; align-items: center; gap: 6px">{bp(p, "Core", False, True)} also worked</span></div>')
    return eyebrow_title(p, 'Exercises') + '\n' + filters + '\n' + legend + '\n' + table(p, head, rows, 'Viewing 9 of 412')

def exercise_drawer(p):
    video = (f'<div style="position: relative; height: 112px; border-radius: 12px; background: linear-gradient(135deg, #E2C9B8, #C9A58C)">'
             f'<span style="position: absolute; top: 50%; left: 50%; width: 52px; height: 52px; margin: -26px 0 0 -26px; border-radius: 26px; background: rgba(20,20,20,0.6); color: #FFFFFF; display: flex; align-items: center; justify-content: center">{svg(I["play"],22)}</span>'
             f'<span style="position: absolute; left: 10px; bottom: 10px; height: 24px; padding: 0 9px; border-radius: 12px; background: rgba(255,255,255,0.92); color: #141414; font-size: 11px; font-weight: 600; display: flex; align-items: center; gap: 5px">{svg(I["video"],12)}rdl-demo.mp4 · 0:51</span>'
             f'<div style="position: absolute; top: 10px; right: 10px; display: flex; gap: 6px">'
             f'<button aria-label="Replace video" style="width: 34px; height: 34px; border-radius: 10px; border: none; background: rgba(255,255,255,0.92); color: #141414; display: flex; align-items: center; justify-content: center">{svg(I["pencil"])}</button>'
             f'<button aria-label="Remove video" style="width: 34px; height: 34px; border-radius: 10px; border: none; background: rgba(255,255,255,0.92); color: #9F1F17; display: flex; align-items: center; justify-content: center">{svg(I["trash"])}</button></div></div>'
             f'<div style="display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid {p["line"]}; font-size: 13px; color: {p["mute"]}">{svg(I["link"])}Or paste a YouTube link</div>')
    basic = (grid2(field(p, 'Name', 'Romanian deadlift', req=True), multi(p, 'My tags', [tag('Compound', TAGC['Compound'])]))
             + grid2(field(p, 'Category', 'Strength', req=True, select=True), multi(p, 'Equipment', [nchip(p, 'Barbell')])))
    basic = f'<div style="display: flex; flex-direction: column; gap: 12px">{basic}</div>'
    body = grid2(multi(p, 'Main muscles', [gchip(p, 'Hamstrings'), gchip(p, 'Glutes')]),
                 multi(p, 'Also worked', [nchip(p, 'Lower back')]))
    steps = ['Stand tall, bar over mid-foot, soft knees.', 'Push hips back, bar close to legs, back flat.', 'Stop when you feel the hamstrings stretch, then drive hips forward.']
    st = ''.join(
        f'<div style="display: flex; align-items: flex-start; gap: 10px"><span style="width: 22px; height: 22px; flex-shrink: 0; border-radius: 11px; background: {p["btn"]}; color: {p["btnInk"]}; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center">{i+1}</span>'
        f'<span style="flex-grow: 1; min-height: 22px; font-size: 13px; color: {p["ink"]}">{s}</span></div>' for i, s in enumerate(steps))
    st += f'<button style="align-self: flex-start; height: 32px; padding: 0 10px; border-radius: 8px; border: 1px dashed {p["line"]}; background: transparent; color: {p["ink2"]}; font: 600 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 6px">{svg(I["plus"],14)}Add step</button>'
    tags = multi(p, 'My tags', [tag('Compound', TAGC['Compound'])])
    bodyhtml = '\n'.join([
        section(p, 'video', 'Video &amp; picture', video),
        section(p, 'info', 'Basic Information', basic),
        section(p, 'body', 'Body parts', body, 'Shown in plan tiles'),
        section(p, 'steps', 'Instructions', f'<div style="display: flex; flex-direction: column; gap: 10px">{st}</div>'),
    ])
    footer = btn_danger(p) + '<span style="margin-left: auto"></span>' + btn_secondary(p, 'Cancel') + btn_primary(p, 'Save Exercise', None)
    return drawer(p, 'Edit Exercise', 'Edit Exercise', "Edit this exercise's details", bodyhtml, footer).replace(
        'overflow: hidden; padding: 20px 24px; display: flex; flex-direction: column; gap: 22px', 'overflow: hidden; padding: 20px 24px; display: flex; flex-direction: column; gap: 20px')

# ---------------- workouts ----------------
WO = [  # name, minutes, thumb, lib, exercises, rounds, type, primary, secondary, tags
    ('Upper push A', 45, '#D9C7B4', 'My library', 4, '14 sets', 'Sets &amp; reps', ['Chest', 'Shoulders'], ['Triceps'], ['Hypertrophy']),
    ('Lower strength', 55, '#C9CFDC', 'My library', 5, '18 sets', 'Sets &amp; reps', ['Quads', 'Glutes'], ['Hamstrings'], ['Strength']),
    ('Conditioning', 12, '#D4D9D2', 'Public', 3, 'score rounds + reps', 'AMRAP · 12 min', ['Glutes', 'Quads'], ['Chest'], ['Finisher']),
    ('Pull day', 50, '#CBD8C4', 'My library', 6, '20 sets', 'Sets &amp; reps', ['Back'], ['Biceps'], ['Hypertrophy']),
    ('Engine chipper', 20, '#E6D8C2', 'Public', 4, 'score time', 'For time · cap 20 min', ['Full body'], [], ['Beginner']),
    ('Swing EMOM', 10, '#C4D3DA', 'My library', 2, '9 work minutes', 'EMOM · 10 min', ['Glutes', 'Full body'], [], ['Quick']),
    ('Finisher', 4, '#E3D3D6', 'Public', 4, '20 s on · 10 s off', 'Tabata · 4 min', ['Full body'], ['Core'], ['Finisher']),
    ('Glute builder', 35, '#E2C9B8', 'My library', 5, '15 sets', 'Sets &amp; reps', ['Glutes'], ['Hamstrings'], []),
]

def fmtpill(p, text):
    """Workout format chip: format colour + icon."""
    return fmt_chip(p, text)

def workouts_header(p, cards):
    top = eyebrow_title(p, 'Workouts', 'Your workout library — drag them into sessions, plans and templates', btn_primary(p, 'New workout'))
    filters = (f'<div style="display: flex; align-items: center; gap: 10px">{search(p, "Search workouts…")}'
               + filter_chip(p, 'Body part', 1) + filter_chip(p, 'Format') + filter_chip(p, 'Equipment') + filter_chip(p, 'Tags')
               + f'<span style="margin-left: auto; display: flex; gap: 8px">{seg(p, ["All · 36", "My library · 24", "Public · 12"], 0)}{layout_toggle(p, cards)}</span></div>')
    return top + filters

def wcard(p, w):
    name, mins, col, lib, n, rounds, typ, pri, sec, tags = w
    libic = I['lock'] if lib == 'My library' else I['globe']
    tg = ''.join(tag(t, TAGC[t]) for t in tags) or f'<span style="font-size: 11px; color: {p["mute"]}">No tags</span>'
    return (f'<a href="#" style="display: flex; flex-direction: column; border-radius: 16px; border: 1px solid {p["line"]}; background: {p["surf"]}; overflow: hidden; text-decoration: none; color: {p["ink"]}">'
            f'<div style="position: relative; height: 116px; background: {col}"><span style="position: absolute; top: 10px; left: 10px"><span style="height: 24px; padding: 0 9px; border-radius: 12px; background: rgba(20,20,20,0.6); color: #FFFFFF; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; gap: 5px">{svg(libic,12)}{lib}</span></span>'
            f'<span style="position: absolute; top: 10px; right: 10px; height: 24px; padding: 0 9px; border-radius: 12px; background: rgba(255,255,255,0.9); color: #141414; font-size: 11px; font-weight: 600; display: flex; align-items: center; gap: 5px">{svg(I["clock"],12)}{mins} min</span></div>'
            f'<div style="padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 8px"><span style="font-size: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{name}</span>'
            f'<span style="display: flex; align-items: baseline; gap: 6px; font-size: 12px; color: {p["mute"]}"><b style="font-size: 14px; color: {p["ink"]}">{n}</b>exercises · {rounds}</span>'
            f'<div style="display: flex; flex-wrap: wrap; gap: 4px">' + ''.join(bp(p, b, True, True) for b in pri) + ''.join(bp(p, b, False, True) for b in sec) + '</div>'
            f'<div style="display: flex; flex-wrap: wrap; gap: 5px">{fmtpill(p, typ)}</div>'
            f'<div style="display: flex; flex-wrap: wrap; gap: 5px; padding-top: 8px; border-top: 1px solid {p["line"]}">{tg}</div></div></a>')

def workouts_cards_main(p):
    return workouts_header(p, True) + '<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px">' + ''.join(wcard(p, w) for w in WO) + '</div>'

def workouts_table_main(p):
    head = [th(p, 'Name', 'down'), th(p, 'Exercises', 'sort'), th(p, 'Body parts'), th(p, 'Format'), th(p, 'Tags'), th(p, 'Library', 'sort')]
    rows = []
    for name, mins, col, lib, n, rounds, typ, pri, sec, tags in WO:
        rows.append([
            td(p, f'<div style="display: flex; align-items: center; gap: 12px">{thumb(col, play=False)}<span style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 14px; font-weight: 600">{name}</span><span style="font-size: 12px; color: {p["mute"]}">{mins} min</span></span></div>'),
            td(p, f'<span style="font-weight: 600; color: {p["ink"]}">{n}</span> · {rounds}', f'; color: {p["ink2"]}'),
            td(p, '<div style="display: flex; flex-wrap: wrap; gap: 4px">' + ''.join(bp(p, b) for b in pri) + ''.join(bp(p, b, False) for b in sec) + '</div>'),
            td(p, fmtpill(p, typ)),
            td(p, '<div style="display: flex; gap: 6px">' + ''.join(tag(t, TAGC[t]) for t in tags) + '</div>'),
            td(p, lib_text(p, lib)),
        ])
    return workouts_header(p, False) + table(p, head, rows, 'Viewing 8 of 36')

WEX = [  # name, thumb, primary, sets, reps, rest
    ('Bench press', '#C9CFDC', 'Chest · Triceps', '4', '6–8', '120 s'),
    ('Incline dumbbell press', '#D8CFE3', 'Chest · Shoulders', '3', '8–10', '90 s'),
    ('Dumbbell shoulder press', '#D8CFE3', 'Shoulders · Triceps', '3', '10', '90 s'),
    ('Cable fly', '#C4D3DA', 'Chest', '3', '12–15', '60 s'),
    ('Lateral raise', '#E6D8C2', 'Shoulders', '3', '15', '45 s'),
    ('Rope pushdown', '#CBD8C4', 'Triceps', '3', '12', '45 s'),
]

def w_details(p):
    basic = (field(p, 'Name', 'Upper push A', req=True)
             + grid2(field(p, 'Type', 'Straight sets', req=True, select=True), field(p, 'Duration (min)', '45'))
             + f'<label style="display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500; color: {p["ink2"]}"><span>Description</span><span style="min-height: 56px; padding: 10px 12px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; font-size: 14px; color: {p["ink"]}">Heavy press first, then volume for chest and shoulders.</span></label>')
    body = multi(p, 'Body parts', [gchip(p, 'Chest'), gchip(p, 'Shoulders'), nchip(p, 'Triceps')], hint='Worked out from the exercises.')
    tags = grid2(multi(p, 'Equipment', [nchip(p, 'Barbell'), nchip(p, 'Dumbbells'), nchip(p, 'Cable')]), multi(p, 'My tags', [tag('Hypertrophy', TAGC['Hypertrophy'])]))
    return '\n'.join([section(p, 'info', 'Basic Information', f'<div style="display: flex; flex-direction: column; gap: 12px">{basic}</div>'),
                      section(p, 'body', 'Body parts', body), section(p, 'tag', 'Equipment &amp; Tags', tags)])

def w_exercises(p):
    s = f'<div style="height: 42px; border-radius: 10px; border: 1px solid {p["line"]}; display: flex; align-items: center; gap: 8px; padding: 0 12px; font-size: 13px; color: {p["mute"]}">{svg(I["search"],15)}Search exercises to add…</div>'
    cols = '18px 32px minmax(0, 1fr) 52px 70px 64px 24px'
    hdr = (f'<div style="display: grid; grid-template-columns: {cols}; gap: 10px; align-items: center; padding: 0 0 6px; font-size: 11px; font-weight: 600; color: {p["mute"]}">'
           f'<span></span><span></span><span>Exercise</span><span>Sets</span><span>Reps</span><span>Rest</span><span></span></div>')
    def box(v):
        return f'<span style="height: 32px; padding: 0 8px; box-sizing: border-box; border-radius: 8px; border: 1px solid {p["line"]}; display: flex; align-items: center; font-size: 13px; font-weight: 600">{v}</span>'
    rows = ''.join(
        f'<div style="display: grid; grid-template-columns: {cols}; gap: 10px; align-items: center; padding: 9px 0; border-top: 1px solid {p["line"]}">'
        f'<span style="color: {p["mute"]}; display: flex">{svg(I["drag"],13)}</span>{thumb(c, 32, 8)}'
        f'<span style="display: flex; flex-direction: column; gap: 1px; min-width: 0"><span style="font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{n}</span><span style="font-size: 11px; color: {p["mute"]}">{b}</span></span>'
        f'{box(st)}{box(r)}{box(rs)}'
        f'<button aria-label="Remove {n}" style="width: 24px; height: 24px; border: none; background: transparent; color: {p["mute"]}; display: flex; align-items: center; justify-content: center">{svg(I["close"],13)}</button></div>'
        for n, c, b, st, r, rs in WEX)
    total = (f'<div style="border-radius: 12px; background: {p["accTint"]}; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px">'
             f'<span style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: {p["acc"]}">TOTAL · 6 EXERCISES · 19 SETS</span>'
             f'<span style="display: flex; align-items: baseline; gap: 6px; font-size: 13px; color: {p["ink2"]}"><b style="font-family: \'Outfit\', sans-serif; font-size: 22px; color: {p["ink"]}">~45 min</b>with rests</span>'
             f'<div style="display: flex; flex-wrap: wrap; gap: 4px">{bp(p,"Chest",True,True)}{bp(p,"Shoulders",True,True)}{bp(p,"Triceps",False,True)}</div></div>')
    return s + f'<div style="display: flex; flex-direction: column">{hdr}{rows}</div>' + total

def w_media(p):
    main = (f'<div style="position: relative; height: 190px; border-radius: 12px; background: linear-gradient(135deg, #D9C7B4, #BFA58C)">'
            f'<span style="position: absolute; top: 10px; left: 10px; height: 24px; padding: 0 9px; border-radius: 12px; background: rgba(255,255,255,0.92); color: #141414; font-size: 11px; font-weight: 600; display: flex; align-items: center">Cover picture</span>'
            f'<div style="position: absolute; top: 10px; right: 10px; display: flex; gap: 6px"><button aria-label="Replace picture" style="width: 34px; height: 34px; border-radius: 10px; border: none; background: rgba(255,255,255,0.92); color: #141414; display: flex; align-items: center; justify-content: center">{svg(I["pencil"])}</button>'
            f'<button aria-label="Remove picture" style="width: 34px; height: 34px; border-radius: 10px; border: none; background: rgba(255,255,255,0.92); color: #9F1F17; display: flex; align-items: center; justify-content: center">{svg(I["trash"])}</button></div></div>'
            f'<span style="font-size: 12px; color: {p["mute"]}">Shown on the workout card and at the top of the workout in the client app. Exercise videos come from each exercise.</span>')
    up = (f'<div style="height: 120px; border-radius: 12px; border: 1px dashed {p["line"]}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: {p["mute"]}; font-size: 13px">'
          f'{svg(I["upload"],20)}<span style="font-weight: 600; color: {p["ink2"]}">Drop a picture or click to upload</span><span style="font-size: 12px">JPEG, PNG or WebP, up to 5 MB</span></div>')
    return section(p, 'picture', 'Cover picture', main) + up

def workout_drawer(p, active):
    bodies = [w_details, w_exercises, w_media]
    footer = btn_danger(p) + '<span style="margin-left: auto"></span>' + btn_secondary(p, 'Cancel') + btn_primary(p, 'Save Workout', None)
    return drawer(p, 'Edit Workout', 'Edit Workout', 'Upper push A · 6 exercises · ~45 min', bodies[active](p), footer, width=600,
                  tabs=(['Details', 'Exercises · 6', 'Media · 1'], active), head_thumb='#D9C7B4')

out = []
for p in PALS:
    n = p['name']
    out.append(write(f'PageExercises{n}.dc.html', doc(p, 'Exercises', shell(p, 'Exercises', exercises_main(p)))))
    out.append(write(f'PageExerciseDrawer{n}.dc.html', doc(p, 'Exercise drawer', shell(p, 'Exercises', exercises_main(p), exercise_drawer(p)))))
    out.append(write(f'PageWorkouts{n}.dc.html', doc(p, 'Workouts', shell(p, 'Workouts', workouts_cards_main(p)))))
    out.append(write(f'PageWorkoutsTable{n}.dc.html', doc(p, 'Workouts table', shell(p, 'Workouts', workouts_table_main(p)))))
    # Workout drawer replaced by the full-page editor (workout_editor.py).
print('\n'.join(out))
