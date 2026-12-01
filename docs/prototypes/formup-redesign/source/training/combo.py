"""B + C combined: Program board (default) -> click a session -> Session view (week strip + focus editor)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ttemplates as T
from ttemplates import *
import layouts as L

def views(p, html, on):
    """Top bar: the Week/Day switch becomes Program / Session; drop the Sessions/Body parts switch."""
    import re
    html = re.sub(r'<div role="group" aria-label="View"[^>]*>.*?</div>', '', html, count=1, flags=re.S)
    a, b = ('Program', 'Session')
    html = html.replace('>Week</button>', f'>{a}</button>', 1).replace('>Day</button>', f'>{b}</button>', 1).replace('>Program</button>', f'>{a}</button>', 1)
    if on == 1:  # swap the pressed state
        html = html.replace('aria-pressed="true"', 'aria-pressed="X"', 1).replace('aria-pressed="false"', 'aria-pressed="true"', 1).replace('aria-pressed="X"', 'aria-pressed="false"', 1)
        seg_on = f'background: {p["segOn"]}; color: {p["ink"]}; box-shadow: 0 1px 3px rgba(0,0,0,0.12); font-weight: 600'
        seg_off = f'background: transparent; color: {p["mute"]}; font-weight: 500'
        i = html.index(f'>{a}</button>'); j = html.index(f'>{b}</button>')
        head = html[:i]; k = head.rindex('style="'); head = head[:k] + head[k:].replace(seg_on, seg_off, 1)
        mid = html[i:j]; k = mid.rindex('style="'); mid = mid[:k] + mid[k:].replace(seg_off, seg_on, 1)
        html = head + mid + html[j:]
    return html

def board(p):
    html = L.B(p, with_panel=False)
    html = views(p, html, 0)
    # hover hint on the selected chip
    tip = (f'<div style="position: absolute; top: 440px; left: 112px; z-index: 3; padding: 8px 10px; border-radius: 10px; background: {p["btn"]}; color: {p["btnInk"]}; '
           f'font-size: 12px; font-weight: 600; box-shadow: 0 8px 20px rgba(0,0,0,0.2)">Click to open in Session view · drag to move</div>')
    return html + tip

def session(p):
    html = L.C(p)
    html = views(p, html, 1)
    crumb = (f'<div style="display: flex; align-items: center; gap: 10px; font-size: 13px; color: {p["ink2"]}">'
             f'<a href="#" style="display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; text-decoration: none; font-weight: 600">{svg(I["chevL"], 14)}Program</a>'
             f'<span>Week 3 · Monday · Full body C</span>'
             f'<span style="margin-left: auto; display: flex; gap: 8px">{btn_secondary(p, "Copy to other weeks", "repeat", 32)}{btn_secondary(p, "Save to my sessions", "session", 32)}</span></div>')
    # put the crumb right under the top bar, above the week chips
    k = html.index('<div style="display: flex; align-items: center; gap: 8px">', 1)
    return html[:k] + crumb + html[k:]

if __name__ == '__main__':
    for p in PALS:
        figs = [('1 · Program (default) — the whole plan, sessions as chips', T.editor_page(p, board(p), 'lib', 'Sessions')),
                ('2 · Session — click a chip: week strip + full-width editor', T.editor_page(p, session(p), 'lib', 'Workouts'))]
        write(f'_Combo{p["name"]}.dc.html', doc(p, 'Combo', frames(p, 2940, figs), 2940, 928))
    print('ok')
