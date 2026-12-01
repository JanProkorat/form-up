"""Redraw the training template editor and the client training plan editor in the Program + Session layout."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from programs import *
import ttemplates as T
import client as CL

# a workout being dragged, shown as a ghost chip
T.S['Swing EMOM'] = (10, ['A EMOM 10′'], ['Glutes'], [], 'Intermediate')
T.EXL['Swing EMOM'] = [('A', 'Swings', 'EMOM 10′', [('KB swing', '12'), ('Burpee', '8')])]
S, EXL = T.S, T.EXL
CL.T.tile = CL.T.tile  # keep client's tile patch harmless

def tpl(p, main, tab='lib', which='Sessions'):
    return T.editor_page(p, main, tab, which)

def cli(p, main, tab='lib', which='Sessions', **kw):
    return CL.client_page(p, main, tab, which, **kw)

def week_strip_tpl(p):
    return T.weeks(p)

def week_strip_cli(p):
    return CL.client_weeks(p)

ACTIVE_TIP = 'Click to open in Session view · drag to move · Alt-drag copies'

def build(p):
    n = p['name']
    out = {}
    # ---------- training templates ----------
    out['PageTrainingTemplateEditorEmpty'] = tpl(p, tpl_top(p) + program(p, range(1, 7), empty=True, current=1)
                                                 + tip(p, 'Drop a template on a week row to fill from there · or press + on a day', 150, 300), 'lib', 'Templates')
    out['PageTrainingTemplateEditor'] = tpl(p, tpl_top(p) + program(p, sel=(3, 'Mon', 'Full body C')) + tip(p, ACTIVE_TIP, 436, 112))
    out['PageTrainingTemplateSession'] = tpl(p, session_view(p, tpl_top(p, 1), week_strip_tpl(p), 'Week 3 · Monday · Full body C', 'Mon',
                                                             ['Full body C · 50′', '+ Add session'], 0, full_body_blocks(p),
                                                             f'Monday · week 3 · {bp(p, "Full body", True, True)} {bp(p, "Quads", True, True)}'), 'lib', 'Workouts')
    f1 = tpl(p, tpl_top(p) + program(p, drop=('empty', 3, 'Fri', 'Swing EMOM'))
             + tip(p, 'Drop on the empty part of a day → a new session with this workout as block A', 470, 330), 'lib', 'Workouts')
    f2 = tpl(p, tpl_top(p) + program(p, drop=('chip', 3, 'Mon', 'Full body C'))
             + tip(p, 'Drop on a session → added as its next block (D)', 470, 112), 'lib', 'Workouts')
    out['PageTrainingTemplateDrop'] = frames(p, 2940, [('Drop a workout on the empty part of a day', f1), ('Drop a workout onto a session', f2)])
    g1 = tpl(p, tpl_top(p) + program(p, range(3, 9), hover=(8, 'Sat'))
             + tip(p, '+ on an empty day opens the Session view with a new session', 640, 560))
    g2 = tpl(p, session_view(p, tpl_top(p, 1), week_strip_tpl(p).replace('>Week 3</a>', '>Week 3</a>', 1), 'Week 8 · Saturday · new session', 'Sat',
                             ['New session'], 0, new_session_body(p), 'Saturday · week 8', week=week_of(8)), 'lib', 'Workouts')
    out['PageTrainingTemplateCustomSession'] = frames(p, 2940, [('Press + on an empty day', g1), ('New session, only in this template — fill it from the library', g2)])
    h1 = tpl(p, tpl_top(p) + program(p, range(4, 9)) + menu(p, 'ADD WEEK 9', ADD_WEEK, 560, 330, 340))
    h2 = tpl(p, tpl_top(p) + program(p, range(1, 7)) + menu(p, 'WEEK 2', WEEK_MENU, 270, 40, 230))
    out['PageTrainingTemplateAddWeek'] = frames(p, 2940, [('+ Add week · copy last week by default', h1), ('Week row menu · drag the week label to reorder', h2)])
    out['PageTrainingTemplateInfo'] = tpl(p, tpl_top(p) + program(p), 'info')
    # ---------- client training plan ----------
    out['PageClientTrainingEditor'] = cli(p, cli_top(p) + program(p, client=True, current=3, sel=(3, 'Mon', 'Full body C')) + tip(p, ACTIVE_TIP, 436, 112))
    out['PageClientTrainingDay'] = cli(p, session_view(p, cli_top(p, 1), week_strip_cli(p), 'Week 3 · Monday · Full body C', 'Mon',
                                                       ['Full body C · 50′', '+ Add session'], 0, full_body_blocks(p),
                                                       f'Monday · week 3 · {bp(p, "Full body", True, True)} {bp(p, "Quads", True, True)}'), 'lib', 'Workouts')
    out['PageClientTrainingInfo'] = cli(p, cli_top(p) + program(p, client=True, current=3), 'info')
    out['PageClientTrainingStartOver'] = CL.client_page_templates(p, cli_top(p) + program(p, client=True, current=3) + CL.start_over(p))
    legend = (f'<div style="display: flex; align-items: center; gap: 14px; font-size: 12px; color: {p["ink2"]}">'
              f'<span style="display: inline-flex; align-items: center; gap: 5px">{svg(I["lock"], 12)}Published weeks: past days locked</span>'
              f'<span style="display: inline-flex; align-items: center; gap: 5px">{svg(CHECK, 13)}done</span>'
              f'<span style="display: inline-flex; align-items: center; gap: 5px; color: {p["danger"]}">{svg(I["close"], 12)}missed</span>'
              f'<span>◑ partly</span><span style="display: inline-flex; align-items: center; gap: 5px"><span style="width: 14px; height: 10px; border-radius: 3px; border: 2px solid {p["ink"]}"></span>today</span></div>')
    out['PageClientTrainingWeekLocked'] = cli(p, cli_top(p, 0, 'Publish changes to week 2') + legend + program(p, client=True, current=3, status=True, changed=2, today=(3, 'Thu')))
    body = cli(p, cli_top(p) + program(p, client=True, current=3), 'info', info_alert=False)
    out['PageClientTrainingEnd'] = body[:-len('</div>')] + CL.end_plan(p) + '</div>'
    out['PageClientTrainingClosed'] = cli(p, cli_top(p) + program(p, client=True, current=3), collapsed=True)
    return out

SIZES = {'PageTrainingTemplateDrop': (2940, 928), 'PageTrainingTemplateCustomSession': (2940, 928), 'PageTrainingTemplateAddWeek': (2940, 928)}

if __name__ == '__main__':
    for p in PALS:
        for stem, html in build(p).items():
            w, h = SIZES.get(stem, (1440, 900))
            write(f'{stem}{p["name"]}.dc.html', doc(p, stem, html, w, h))
    print('ok')
