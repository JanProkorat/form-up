"""Custom session that lives only in one template: built from workouts/exercises dropped on a day."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ttemplates as T
from ttemplates import *
from sessions import letter, kind_tag

T.S['Thursday conditioning'] = (30, ['A AMRAP 12′', 'B Plank'], ['Glutes', 'Core'], ['Quads'], 'Intermediate')
T.EXL['Thursday conditioning'] = [('A', 'Conditioning', 'AMRAP 12′', [('Kettlebell swing', '10'), ('Box jump', '8'), ('Push-up', '6')]),
                                  ('B', 'Plank', None, [('Plank', '3×45s')])]
CUSTOM = {'Thursday conditioning'}

_tile = T.tile
def tile_custom(p, name, view, h=150, selected=False, note=False, flex='1 1 auto'):
    html = _tile(p, name, view, h, selected, note, flex)
    if name in CUSTOM:
        tag = (f'<span style="align-self: flex-start; height: 18px; padding: 0 6px; border-radius: 5px; border: 1px dashed {p["acc"]}; color: {p["acc"]}; '
               f'font-size: 10px; font-weight: 700; display: inline-flex; align-items: center">Custom</span>')
        html = html.replace('<div style="display: flex; flex-direction: column; gap: 9px">', tag + '<div style="display: flex; flex-direction: column; gap: 9px">', 1)
    return html
T.tile = tile_custom

WEEK2 = dict(T.WEEK)
WEEK2['Thu'] = ['Lower strength', 'Thursday conditioning']

def add_menu(p):
    opt = lambda ic, t, d: (f'<button style="display: flex; align-items: flex-start; gap: 12px; padding: 12px; border-radius: 12px; border: 1px solid {p["line"]}; background: {p["surf"]}; text-align: left; font-family: inherit; color: {p["ink"]}">'
                            f'<span style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 9px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I[ic], 17)}</span>'
                            f'<span style="display: flex; flex-direction: column; gap: 3px"><span style="font-size: 14px; font-weight: 700">{t}</span><span style="font-size: 12px; line-height: 1.4; color: {p["mute"]}">{d}</span></span></button>')
    inner = (f'<span style="font-size: 12px; font-weight: 700; letter-spacing: 0.12em; color: {p["mute"]}">ADD TO TUE · WEEK 3</span>'
             + opt('session', 'Pick a saved session', 'Choose from your Sessions library. Changes stay in this template.')
             + opt('workout', 'Build one just here', 'Name it and drop in workouts and exercises. It stays only in this template.'))
    return (f'<div style="position: absolute; top: 590px; left: 140px; width: 330px; z-index: 5; border-radius: 16px; border: 1px solid {p["line"]}; background: {p["surf"]}; '
            f'box-shadow: 0 24px 60px rgba(0,0,0,0.22); padding: 14px; display: flex; flex-direction: column; gap: 10px">{inner}</div>')

def custom_popover(p):
    q = T.Q[p['name']]
    name_in = (f'<label style="display: flex; flex-direction: column; gap: 5px"><span style="font-size: 12px; font-weight: 600; color: {p["ink2"]}">Session name <span style="color: {p["danger"]}">*</span></span>'
               f'<span style="height: 42px; padding: 0 12px; box-sizing: border-box; border-radius: 10px; border: 2px solid {p["ink"]}; display: flex; align-items: center; font-size: 16px; font-weight: 600">Thursday conditioning<span style="width: 1px; height: 20px; margin-left: 2px; background: {p["ink"]}"></span></span></label>')
    def row(L, title, kind, fmt, mins, sub):
        return (f'<div style="display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid {p["line"]}">'
                f'<span style="display: flex; color: {p["mute"]}">{svg(I["drag"], 14)}</span>{letter(p, L)}'
                f'<span style="display: flex; flex-direction: column; gap: 2px; min-width: 0"><span style="display: flex; align-items: center; gap: 8px"><span style="font-size: 14px; font-weight: 600">{title}</span>{kind_tag(p, kind)}</span>'
                f'<span style="font-size: 12px; color: {p["mute"]}">{sub}</span></span>'
                f'<span style="margin-left: auto; display: flex; align-items: center; gap: 8px">{badge(p, fmt)}<span style="font-size: 12px; color: {p["mute"]}">~{mins} min</span>'
                f'<button aria-label="Remove {title}" style="width: 26px; height: 26px; border: none; background: transparent; color: {p["mute"]}; display: flex; align-items: center; justify-content: center">{svg(I["close"], 13)}</button></span></div>')
    blocks = (row('A', 'Conditioning', 'Workout', 'AMRAP · 12 min', 12, 'Kettlebell swing · Box jump · Push-up')
              + row('B', 'Plank', 'Exercise', 'Sets &amp; reps', 3, '3 × 45 s · rest 30 s'))
    drop = (f'<div style="height: 46px; border-radius: 12px; border: 1.5px dashed {p["acc"]}; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 13px; font-weight: 600">'
            f'{svg(I["plus"], 15)}Drag more workouts or exercises here, or press + in the library</div>')
    inner = (f'<div style="display: flex; align-items: center; gap: 8px"><span style="font-size: 12px; color: {p["mute"]}">Thu · week 3 · second session</span>'
             f'<span style="height: 20px; padding: 0 7px; border-radius: 5px; border: 1px dashed {p["acc"]}; color: {p["acc"]}; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center">Custom · only in this template</span>'
             f'<button aria-label="Close" style="margin-left: auto; width: 30px; height: 30px; border: none; background: transparent; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg(I["close"], 18)}</button></div>'
             + name_in
             + f'<div style="display: flex; align-items: center; gap: 8px"><span style="font-size: 13px; font-weight: 700">Blocks</span><span style="font-size: 12px; color: {p["mute"]}">~30 min · drag to reorder</span>'
             f'<span style="margin-left: auto; display: flex; gap: 4px">{bp(p, "Glutes", True, True)}{bp(p, "Core", True, True)}{bp(p, "Quads", False, True)}</span></div>'
             + f'<div style="display: flex; flex-direction: column">{blocks}</div>' + drop
             + f'<span style="font-size: 13px; font-weight: 600; color: {p["ink2"]}">Note for the client</span>'
             f'<span style="min-height: 40px; padding: 10px 14px; box-sizing: border-box; border-radius: 10px; border: 1px solid {p["line"]}; font-size: 14px; color: {p["mute"]}">Add a note — e.g. “Do this after the lifts, not before”</span>'
             + f'<div style="display: flex; align-items: center; gap: 8px; padding-top: 2px">'
             f'<button style="height: 38px; padding: 0 12px; border-radius: 10px; border: none; background: transparent; color: {p["danger"]}; font: 600 13px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 6px">{svg(I["trash"], 15)}Remove</button>'
             f'<span style="margin-left: auto"></span>{btn_secondary(p, "Save to my sessions", "session", 38)}{btn_primary(p, "Done", None)}</div>'
             + f'<span style="font-size: 12px; color: {p["mute"]}">“Save to my sessions” adds a copy to your Sessions library so you can reuse it in other plans.</span>')
    return T.overlay_card(p, inner, top=150, left=60, width=620)

def week_main2(p, selected=None, new_day=None):
    view = 0
    inner = T.topbar(p, 0, view) + T.weeks(p) + T.strip(p, view, WEEK2) + T.grid(p, view, week=WEEK2, selected=selected, new_day=new_day)
    return inner

if __name__ == '__main__':
    out = []
    for p in PALS:
        n = p['name']
        f1 = T.editor_page(p, week_main2(p, new_day='Fri'), 'lib', 'Sessions')
        f2 = T.editor_page(p, week_main2(p, ('Thu', 'Thursday conditioning')) + custom_popover(p), 'lib', 'Workouts')
        out.append(write(f'PageTrainingTemplateCustomSession{n}.dc.html',
                         doc(p, 'Training template custom session', frames(p, 2940, [('+ Add on Fri · new empty session, fill it from the library', f1),('Custom session · only in this template', f2)]), 2940, 928)))
    print('\n'.join(out))
