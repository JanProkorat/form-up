"""Scratch comparison of visual directions for the training week grid (not published)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ttemplates as T
from tgen import C, D, doc, frames, write

V = [('A · Header band', {'band': True, 'lanes': False}),
     ('B · Warm day lanes', {'band': False, 'lanes': True}),
     ('C · Band + lanes', {'band': True, 'lanes': True})]
for p in (C, D):
    figs = []
    for cap, st in V:
        T.STYLE.update(st)
        figs.append((cap, T.editor_page(p, T.week_main(p, 0), 'lib', 'Sessions')))
    write(f'_Options{p["name"]}.dc.html', doc(p, 'Options', frames(p, 4440, figs), 4440, 928))
T.STYLE.update({'band': False, 'lanes': False})
print('ok')
