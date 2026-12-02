#!/bin/sh
# Regenerate every training board (Exercises, Workouts, Sessions, Training templates, Client training plan)
# into ../project/. The live canvas stays the source of truth: publish there, then re-export the snapshot.
set -e
cd "$(dirname "$0")"
python3 editor2.py      # Exercises + Workouts (also runs phase1.py)
python3 sessions.py     # Sessions
python3 ttemplates.py   # Training templates
python3 custom.py       # Training templates: custom session board
python3 client.py       # Client training plan
python3 build_program.py  # Program + Session redraw of both training editors (overwrites their boards)
