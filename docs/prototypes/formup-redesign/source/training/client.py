"""Phase 4: a client's training plan — client detail Training tab + plan editor (mirrors PageClientNutrition / PageClientPlan*)."""
import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ttemplates as T
from ttemplates import *
from editor2 import Q, panel, pfield, caps, chip, hint, summary_card, big_chip, rail

CHECK = '<path d="M5 12.5l4.5 4.5L19 7.5"></path>'
LOCK = I['lock']
GREEN = {'C': '#3F7D2A', 'D': '#8CC152'}

# ---------------- shared bits ----------------
def nav_clients(p):
    html = nav(p, None)
    s = open(f"{PROJ}/PageIngredients{p['name']}.dc.html").read()
    act = re.search(r'<a href="#" style="([^"]*)">(?:(?!</a>).)*Ingredients', s).group(1)
    dot = re.search(r'<span style="margin-left: auto[^"]*"></span>', s).group(0)
    m = re.search(r'<a href="#" style="([^"]*)">((?:(?!</a>).)*?)Clients</a>', html)
    return html.replace(m.group(0), f'<a href="#" style="{act}">{m.group(2)}Clients{dot}</a>', 1)

def avatar(p, s=28, f=11):
    return f'<span style="width: {s}px; height: {s}px; flex-shrink: 0; border-radius: {s//2}px; background: {p["btn"]}; color: {p["btnInk"]}; font-size: {f}px; font-weight: 700; display: flex; align-items: center; justify-content: center">ES</span>'

def rail_clients(p):
    html = rail(p, None)
    s = open(f"{PROJ}/PageTemplateInfo{p['name']}.dc.html").read()
    m = re.search(r'aria-label="Plan templates" title="Plan templates" style="([^"]*)">(<span[^>]*></span>)', s)
    c = re.search(r'aria-label="Clients" title="Clients" style="([^"]*)">', html)
    return html.replace(c.group(0), f'aria-label="Clients" title="Clients" style="{m.group(1)}">{m.group(2)}', 1)

PUB, NOW = 2, 3  # weeks 1-2 published, editing week 3

def client_weeks(p, active=NOW, total=8):
    def w(n):
        pub = n <= PUB
        dot = (f'<span style="width: 8px; height: 8px; border-radius: 4px; background: {GREEN[p["name"]]}"></span>' if pub
               else f'<span style="width: 8px; height: 8px; box-sizing: border-box; border-radius: 4px; border: 1.5px solid {p["acc"]}"></span>')
        st = f'background: {p["btn"]}; color: {p["btnInk"]}' if n == active else f'background: {p["surf"]}; color: {p["ink2"]}; border: 1px solid {p["line"]}'
        return f'<a href="#" style="flex-shrink: 0; height: 28px; padding: 0 10px; border-radius: 14px; {st}; text-decoration: none; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px; box-sizing: border-box">{dot}Week {n}</a>'
    rb = lambda lbl, ic: f'<button aria-label="{lbl}" style="width: 28px; height: 28px; flex-shrink: 0; border-radius: 14px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; display: flex; align-items: center; justify-content: center">{svg(I[ic], 15)}</button>'
    legend = (f'<span style="flex-shrink: 0; display: flex; align-items: center; gap: 10px; font-size: 12px; color: {p["mute"]}">'
              f'<span style="display: inline-flex; align-items: center; gap: 5px"><span style="width: 8px; height: 8px; border-radius: 4px; background: {GREEN[p["name"]]}"></span>{PUB} published</span>'
              f'<span style="display: inline-flex; align-items: center; gap: 5px"><span style="width: 8px; height: 8px; box-sizing: border-box; border-radius: 4px; border: 1.5px solid {p["acc"]}"></span>{total - PUB} draft</span></span>')
    return (f'<div style="display: flex; align-items: center; gap: 8px">{rb("Earlier weeks", "chevL")}<div style="flex: 1; min-width: 0; display: flex; gap: 8px; overflow: hidden">'
            + ''.join(w(n) for n in range(1, total + 1)) + f'</div>{rb("Later weeks", "chevR")}'
            f'<button aria-label="Add week" style="width: 28px; height: 28px; flex-shrink: 0; border-radius: 14px; border: 1px dashed {p["line"]}; background: transparent; color: {p["mute"]}; display: flex; align-items: center; justify-content: center">{svg(I["plus"], 14)}</button>{legend}</div>')

def client_topbar(p, publish='Publish week 3', range_on=0, view_on=0, name='Strength base — 8 weeks', disabled=False):
    html = T.topbar(p, range_on, view_on, name)
    html = html.replace('aria-label="Back to training templates" title="Back to training templates"', 'aria-label="Back to Eva" title="Back to Eva"')
    html = re.sub(r'<span style="font-size: 13px; color: [^"]*; white-space: nowrap">Training templates /</span>',
                  f'{avatar(p)}<span style="font-size: 13px; color: {p["mute"]}; white-space: nowrap">Eva Svobodová /</span>', html, 1)
    op = '; opacity: 0.45' if disabled else ''
    html = html.replace('font-size: 24px; font-weight: 600; white-space: nowrap">', 'font-size: 21px; font-weight: 600; white-space: nowrap">', 1)
    return html.replace(f'{svg(CHECK, 16)}Save</button>', f'{svg(CHECK, 16)}{publish}</button>').replace(
        f"background: {p['btn']}; color: {p['btnInk']}; font: 600 13px", f"background: {p['btn']}; color: {p['btnInk']}{op}; font: 600 13px", 1)

# ---------------- plan info tab ----------------
def plan_info(p, alert=True):
    q = Q[p['name']]
    al = (f'<div style="display: flex; gap: 8px; padding: 10px 12px; border-radius: 10px; background: {p["dangerBg"]}; color: {p["danger"]}; font-size: 13px; line-height: 1.4">'
          f'{svg("<path d=\"M12 4l9 16H3z\"></path><path d=\"M12 10v4\"></path><path d=\"M12 17v.1\"></path>", 15)}'
          f'<span><b>2 exercises load the lower back</b> — Eva reported back pain. <u>Show them</u></span></div>') if alert else ''
    row = lambda k, v: f'<div style="display: grid; grid-template-columns: 92px 1fr; gap: 8px; font-size: 13px"><span style="color: {p["mute"]}">{k}</span><span style="font-weight: 600">{v}</span></div>'
    about = (f'<div style="display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 12px; border: 1px solid {p["line"]}; background: {q["card"]}">'
             + row('Goal', 'Strength · lose 6 kg') + row('Experience', '2 years, gym')
             + row('Injuries', f'<span style="padding: 2px 8px; border-radius: 10px; background: {p["dangerBg"]}; color: {p["danger"]}; font-size: 12px">Lower back pain</span>')
             + row('Equipment', 'Full gym · home dumbbells') + row('Can train', '4–5 days · 60 min')
             + f'<a href="#" style="font-size: 12px; font-weight: 600; color: {p["ink"]}">From Eva’s onboarding form · open profile</a></div>')
    dates = (f'<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px">{pfield(p, "Starts", "Mon 2 Nov", select=True, req=True)}{pfield(p, "Ends", "Sun 27 Dec")}</div>'
             + hint(p, 'Plans start on a Monday. 8 weeks — add or remove weeks in the week strip.'))
    days = '<div style="display: flex; gap: 5px">' + ''.join(
        f'<button aria-pressed="{"true" if d not in REST else "false"}" style="width: 34px; height: 30px; border-radius: 8px; font: 600 12px \'DM Sans\', sans-serif; '
        + (f'background: {q["chipOn"]}; color: {q["chipOnInk"]}; border: 1px solid {q["chipOn"]}' if d not in REST else f'background: {q["chipOff"]}; color: {q["chipOffInk"]}; border: 1px solid {p["line"]}')
        + f'">{d[0]}</button>' for d in DAYS) + '</div>'
    end = (f'<div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px; padding-top: 10px; border-top: 1px solid {p["line"]}">'
           f'<span style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: {p["ink2"]}">{svg(I["tplan"], 14)}<span>Started from template <b>Strength base — 8 weeks</b></span></span>'
           f'<button style="align-self: flex-start; height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid {p["line"]}; background: {q["ctl"]}; color: {p["danger"]}; font: 600 12px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 6px">{svg("<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"1.5\"></rect>", 13)}End plan early</button></div>')
    return (al + pfield(p, 'Plan name', 'Strength base — 8 weeks', req=True) + caps(p, 'ABOUT EVA') + about + caps(p, 'DATES') + dates
            + caps(p, 'TRAINING DAYS') + days + hint(p, 'Copied from the template · Eva can train 4–5 days.') + end)

def client_page(p, main_inner, tab='lib', which='Sessions', collapsed=False, alert_dot=True, info_alert=True):
    tabs = (('PLAN INFO', None), ('LIBRARY', 'tplan'))
    body = plan_info(p, info_alert) if tab == 'info' else T.library(p, which)
    if collapsed:
        pnl = (f'<aside aria-label="Side panel, collapsed" style="width: 56px; flex-shrink: 0; background: {Q[p["name"]]["panel"]}; border-right: 2px solid {Q[p["name"]]["pline"]}; '
               f'padding: 18px 0; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; gap: 14px; color: {p["ink2"]}">'
               f'<button aria-label="Expand panel" style="width: 34px; height: 34px; border-radius: 9px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink2"]}; display: flex; align-items: center; justify-content: center">{svg("<path d=\"M9 6l6 6-6 6\"></path><path d=\"M4 4v16\"></path>", 15)}</button>'
               f'<span style="position: relative; display: flex">{svg(I["info"], 18)}<span style="position: absolute; top: -3px; right: -4px; width: 7px; height: 7px; border-radius: 4px; background: {p["danger"]}"></span></span>{svg(I["tplan"], 18)}</aside>')
    else:
        pnl = panel(p, 'info' if tab == 'info' else 'ex', body, tabs, ('Plan info', 'Library'))
        if alert_dot:
            pnl = pnl.replace('PLAN INFO</button>', f'PLAN INFO<span style="width: 7px; height: 7px; border-radius: 4px; background: {p["danger"]}"></span></button>', 1)
    main = (f'<div style="position: relative; flex-grow: 1; min-width: 0; height: 900px; padding: 22px 24px; box-sizing: border-box; '
            f'background: radial-gradient(640px 280px at 88% 0%, {p["glow1"]}, transparent 70%), {p["page"]}; display: flex; flex-direction: column; gap: 14px; overflow: hidden">'
            + main_inner + '</div>')
    return (f'<div style="position: relative; width: 1440px; height: 900px; display: flex; background: {p["page"]}; font-family: \'DM Sans\', sans-serif; color: {p["ink"]}; overflow: hidden">'
            + rail_clients(p) + pnl + main + '</div>')

def week(p, view=0, drop_day=None, selected=None, publish='Publish week 3', active=NOW, locked=False):
    T.LOCKED = locked
    inner = client_topbar(p, publish, 0, view) + client_weeks(p, active) + T.strip(p, view) + T.grid(p, view, drop_day=drop_day, selected=selected)
    T.LOCKED = False
    return inner

# ---------------- locked (past days) ----------------
STATUS = {('Mon', 'Full body C'): 'done', ('Tue', 'Upper push day'): 'done', ('Tue', 'Mobility reset'): 'missed', ('Thu', 'Core finisher'): 'part'}
PAST = {'Mon', 'Tue', 'Wed'}
T.LOCKED = False
_tile = T.tile
def tile_locked(p, name, view, h=150, selected=False, note=False, flex='1 1 auto'):
    html = _tile(p, name, view, h, selected, note, flex)
    if not T.LOCKED:
        return html
    day = next((d for d in DAYS if name in T.WEEK[d]), None)
    st = STATUS.get((day, name))
    if False:  # locks sit on the day headers only, tiles stay clean
        html = html.replace('<span style="font-size: 14px; font-weight: 700; line-height: 1.25">' + name,
                            f'<span style="font-size: 14px; font-weight: 700; line-height: 1.25; display: flex; align-items: center; gap: 6px">{name}<span style="display: flex; color: {p["mute"]}">{svg(LOCK, 12)}</span>', 1)
    if st:
        chip_ = {'done': (f'{svg(CHECK, 12)}Done', p['ink'], p['soft']),
                 'missed': (f'{svg(I["close"], 12)}Missed', p['danger'], p['dangerBg']),
                 'part': ('◑ 2 of 3 blocks', p['ink2'], p['soft'])}[st]
        badge_ = f'<span style="align-self: flex-start; height: 22px; padding: 0 8px; border-radius: 11px; background: {chip_[2]}; color: {chip_[1]}; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px">{chip_[0]}</span>'
        html = html.replace('<div style="display: flex; flex-direction: column; gap: 9px">', badge_ + '<div style="display: flex; flex-direction: column; gap: 9px">', 1)
        if st == 'missed':
            html = html.replace('gap: 10px; overflow: hidden">', 'gap: 10px; overflow: hidden; opacity: 0.72">', 1)
    return html
T.tile = tile_locked

def locked_week(p):
    inner = week(p, 0, publish='Publish changes', active=2, locked=True)
    for d in ['Mon', 'Tue', 'Wed']:
        inner = inner.replace(f'font-weight: 600; color: {p["ink2"]}">{d}</span>', f'font-weight: 600; color: {p["ink2"]}">{d}</span><span style="display: flex; color: {p["mute"]}">{svg(LOCK, 11)}</span>', 1)
    inner = inner.replace(f'font-weight: 600; color: {p["ink2"]}">Thu</span>',
                          f'font-weight: 600; color: {p["ink2"]}">Thu</span><span style="height: 18px; padding: 0 7px; border-radius: 9px; background: {p["btn"]}; color: {p["btnInk"]}; font-size: 10px; font-weight: 700; display: inline-flex; align-items: center">Today</span>', 1)
    return inner

# ---------------- dialogs ----------------
def dialog(p, inner, top=200, w=640):
    return (f'<div style="position: absolute; inset: 0; z-index: 4; background: rgba(10,10,12,0.45)"></div>'
            f'<div style="position: absolute; top: {top}px; left: calc(50% - {w // 2}px + 190px); width: {w}px; z-index: 5; border-radius: 20px; background: {p["surf"]}; '
            f'box-shadow: 0 24px 60px rgba(0,0,0,0.25); padding: 26px 28px; box-sizing: border-box; display: flex; flex-direction: column; gap: 14px">{inner}</div>')

def bullets(p, items):
    return (f'<div style="display: flex; flex-direction: column; gap: 9px; padding: 14px 16px; border-radius: 14px; border: 1px solid {p["line"]}">'
            + ''.join(f'<div style="display: flex; gap: 10px; font-size: 14px; line-height: 1.45"><span style="margin-top: 7px; width: 7px; height: 7px; flex-shrink: 0; border-radius: 4px; background: {c}"></span><span>{t}</span></div>' for c, t in items) + '</div>')

def start_over(p):
    inner = (f'<div style="display: flex; gap: 14px"><span style="width: 48px; height: 48px; flex-shrink: 0; border-radius: 14px; background: {p["dangerBg"]}; color: {p["danger"]}; display: flex; align-items: center; justify-content: center">{svg(I["repeat"], 22)}</span>'
             f"<div style=\"display: flex; flex-direction: column; gap: 4px\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 24px; font-weight: 600\">Use “Hypertrophy — 12 weeks” instead?</span>"
             f'<span style="font-size: 14px; color: {p["ink2"]}">This plan already has sessions. The template will replace them.</span></div></div>'
             + bullets(p, [(p['danger'], '<b>Weeks 3–8</b> (drafts) get the template’s sessions.'),
                           (GREEN[p['name']], '<b>Weeks 1–2</b> are published — Eva keeps them unchanged.'),
                           (p['mute'], 'The template has 12 weeks; the plan grows to <b>14 weeks</b>, ending Sun 7 Feb.')])
             + f'<label style="display: flex; align-items: center; gap: 10px; font-size: 14px"><span style="width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid {p["line"]}"></span>Keep 8 weeks — use only the template’s first 6</label>'
             + f'<div style="display: flex; justify-content: flex-end; gap: 10px">{btn_secondary(p, "Cancel")}'
             f'<button style="height: 40px; padding: 0 16px; border-radius: 10px; border: none; background: {p["danger"]}; color: #FFFFFF; font: 600 14px \'DM Sans\', sans-serif">Replace draft weeks</button></div>')
    return dialog(p, inner, 200, 660)

def end_plan(p):
    inner = (f'<div style="display: flex; gap: 14px"><span style="width: 48px; height: 48px; flex-shrink: 0; border-radius: 14px; background: {p["dangerBg"]}; color: {p["danger"]}; display: flex; align-items: center; justify-content: center">{svg("<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"1.5\"></rect>", 20)}</span>'
             f"<div style=\"display: flex; flex-direction: column; gap: 4px\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 24px; font-weight: 600\">End “Strength base” early?</span>"
             f'<span style="font-size: 14px; color: {p["ink2"]}">Eva stops seeing sessions after the day you pick.</span></div></div>'
             + f'<div style="display: flex; flex-direction: column; gap: 6px"><span style="font-size: 13px; font-weight: 600; color: {p["ink2"]}">Last training day</span>'
             f'<span style="height: 42px; padding: 0 12px; border-radius: 10px; border: 2px solid {p["ink"]}; display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600">{svg(I["tplan"], 16)}Sun 15 Nov · end of week 2{svg(I["chevD"], 15).replace("<svg", "<svg style=\"margin-left: auto\"", 1)}</span></div>'
             + bullets(p, [(GREEN[p['name']], '<b>Weeks 1–2</b> stay in Eva’s history with what she logged.'),
                           (p['danger'], '<b>Weeks 3–8</b> (6 drafts) are deleted. Save them as a template first if you want to reuse them.'),
                           (p['mute'], 'Eva gets a notification. You can start a new plan from the Training tab.')])
             + f'<div style="display: flex; align-items: center; gap: 10px"><a href="#" style="font-size: 14px; font-weight: 600; color: {p["ink"]}">Save weeks 3–8 as a template</a><span style="margin-left: auto"></span>{btn_secondary(p, "Cancel")}'
             f'<button style="height: 40px; padding: 0 16px; border-radius: 10px; border: none; background: {p["danger"]}; color: #FFFFFF; font: 600 14px \'DM Sans\', sans-serif">End plan on 15 Nov</button></div>')
    return dialog(p, inner, 180, 660)

def blank_main(p):
    bar = client_topbar(p, 'Publish week 1', name='New training plan', disabled=True)
    wk = (f'<div style="display: flex; align-items: center; gap: 8px"><a href="#" style="height: 28px; padding: 0 10px; border-radius: 14px; background: {p["btn"]}; color: {p["btnInk"]}; text-decoration: none; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px">'
          f'<span style="width: 8px; height: 8px; box-sizing: border-box; border-radius: 4px; border: 1.5px solid {p["btnInk"]}"></span>Week 1</a>'
          f'<span style="margin-left: auto; font-size: 12px; color: {p["mute"]}">1 empty · nothing published</span></div>')
    days = ''.join(f'<span style="text-align: center; font-size: 12px; font-weight: 600; color: {p["ink2"]}">{d}</span>' for d in DAYS)
    lanes = ''.join(f'<div style="height: 210px; border-radius: 16px; background: {T.STRIP[p["name"]]}"></div>' for _ in DAYS)
    pick = ''.join(big_chip(p, d, d not in REST) for d in DAYS)
    card = (f'<div style="position: absolute; left: 50%; top: 360px; transform: translateX(-50%); width: 820px; border-radius: 22px; background: {p["surf"]}; box-shadow: 0 24px 60px rgba(0,0,0,0.16); padding: 28px 32px; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px">'
            f'<div style="display: flex; gap: 14px"><span style="width: 44px; height: 44px; flex-shrink: 0; border-radius: 12px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I["tplan"], 20)}</span>'
            f"<div style=\"display: flex; flex-direction: column; gap: 4px\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 26px; font-weight: 600\">Which days does Eva train?</span>"
            f'<span style="font-size: 14px; line-height: 1.5; color: {p["ink2"]}">The other days become rest days. From her onboarding: <b style="color: {p["ink"]}">4–5 days, 60 min</b>. You can change it later in Plan info.</span></div></div>'
            f'<div style="display: flex; flex-wrap: wrap; gap: 8px">{pick}</div>'
            f'<div style="display: flex; align-items: center; gap: 10px; padding-top: 14px; border-top: 1px solid {p["line"]}"><span style="display: flex; color: {p["mute"]}">{svg(I["repeat"], 16)}</span>'
            f'<span style="font-size: 14px">Or <a href="#" style="font-weight: 600; color: {p["ink"]}">start from a template</a> — Eva’s best match is on the left.</span>'
            f'<span style="margin-left: auto">{btn_primary(p, "Done (5 days)", None)}</span></div></div>')
    return bar + wk + f'<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; padding: 0 12px">{days}{lanes}</div>' + card

def templates_lib(p):
    q = Q[p['name']]
    items = [('Strength base — 8 weeks', 'Strength', '8 wks · 5 days · 50 min', '✓ goal · ✓ days · ✓ no spinal loading', True),
             ('Hypertrophy — 12 weeks', 'Strength', '12 wks · 5 days · 55 min', '✓ goal · ✓ days · ~ 2 back-heavy lifts', False),
             ('Beginner — 6 weeks', 'Fitness', '6 wks · 3 days · 40 min', '~ goal · days 3 of 5', False)]
    cards = ''.join(
        f'<div style="display: flex; flex-direction: column; gap: 7px; padding: 12px 14px; border-radius: 14px; border: {"2px solid " + GREEN[p["name"]] if best else "1px solid " + p["line"]}; background: {q["card"]}">'
        f'<div style="display: flex; align-items: center; gap: 8px"><span style="display: flex; color: {p["mute"]}">{svg(I["drag"], 13)}</span><span style="font-size: 14px; font-weight: 700">{n}</span>'
        + (f'<span style="margin-left: auto; padding: 2px 7px; border-radius: 6px; background: {p["okBg"]}; color: {p["okInk"]}; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; white-space: nowrap">BEST MATCH</span>' if best else '')
        + f'</div><span style="font-size: 12px; color: {p["mute"]}"><b style="color: {p["ink2"]}">● {g}</b> · {s}</span>'
        f'<div style="display: flex; align-items: center"><span style="font-size: 12px; color: {p["ink2"]}">{m}</span><span style="margin-left: auto">{btn_secondary(p, "Use", None, 30)}</span></div></div>'
        for n, g, s, m, best in items)
    pills = ''.join(f"<button style=\"flex: 1 1 0; min-width: 0; height: 30px; padding: 0; border-radius: 15px; font: 600 12px 'DM Sans', sans-serif; "
                    + (f'background: {p["btn"]}; color: {p["btnInk"]}; border: none' if t == 'Templates' else f'background: {q["ctl"]}; color: {p["ink2"]}; border: 1px solid {p["line"]}')
                    + f'">{t}</button>' for t in ['Sessions', 'Workouts', 'Exercises', 'Templates'])
    return (f'<div style="display: flex; gap: 6px">{pills}</div>' + search(p, 'Search templates…', 284).replace(f'background: {p["field"]}', f'background: {q["ctl"]}', 1)
            + hint(p, 'Matched to Eva — goal Strength, 5 days, lower back pain. Drag onto the week or press Use.') + f'<div style="display: flex; flex-direction: column; gap: 8px">{cards}</div>')

def client_page_templates(p, main_inner):
    html = client_page(p, main_inner, 'lib', 'Sessions', alert_dot=True)
    s = html.index('<div style="display: flex; gap: 6px">'); e = html.index('</aside>', s)
    return html[:s] + templates_lib(p) + html[e:]

# ---------------- client detail: Training tab ----------------
def card(p, title, aside, inner, extra=''):
    a = f'<span style="margin-left: auto; font-size: 13px; color: {p["mute"]}">{aside}</span>' if aside else ''
    return (f'<section style="border-radius: 18px; border: 1px solid {p["line"]}; background: {p["surf"]}; padding: 20px 22px; display: flex; flex-direction: column; gap: 14px{extra}">'
            f'<div style="display: flex; align-items: center"><h2 style="margin: 0; font-size: 17px; font-weight: 700">{title}</h2>{a}</div>{inner}</section>')

def client_header(p, plan='Week 3 of 8'):
    stat = lambda k, v: f'<div style="display: flex; flex-direction: column; gap: 4px; padding: 0 18px; border-left: 1px solid {p["line"]}"><span style="font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["mute"]}">{k}</span><span style="font-size: 18px; font-weight: 700; white-space: nowrap">{v}</span></div>'
    tabs = ''.join(f'<a href="#" style="padding: 0 2px 11px; text-decoration: none; font-size: 15px; color: {p["ink"] if t == "Training" else p["mute"]}; font-weight: {600 if t == "Training" else 500}; border-bottom: 2px solid {p["ink"] if t == "Training" else "transparent"}">{t}</a>'
                   for t in ['Overview', 'Training', 'Nutrition', 'Photos', 'Payment', 'Automations', 'Forms'])
    return (f'<div style="display: flex; align-items: center; gap: 16px"><button aria-label="Back" style="width: 38px; height: 38px; border-radius: 10px; border: 1px solid {p["line"]}; background: {p["surf"]}; color: {p["ink"]}; display: flex; align-items: center; justify-content: center">{svg(I["chevL"], 16)}</button>'
            f'<span style="width: 60px; height: 60px; border-radius: 30px; background: {p["soft"]}; font-size: 20px; font-weight: 600; display: flex; align-items: center; justify-content: center">ES</span>'
            f"<div style=\"display: flex; flex-direction: column; gap: 3px\"><span style=\"display: flex; align-items: center; gap: 10px\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 28px; font-weight: 600\">Eva Svobodová</span>"
            f'<span style="font-size: 13px; color: {p["ink2"]}">● Active</span></span><span style="font-size: 14px; color: {p["mute"]}">34 years · Female · 168 cm</span></div>'
            f'<div style="margin-left: auto; display: flex">{stat("GOAL", "Strength")}{stat("WEIGHT", "68.9 kg")}{stat("TRAINING PLAN", plan)}{stat("MEAL PLAN", "Week 5 of 12")}</div></div>'
            f'<div style="display: flex; align-items: flex-end; gap: 28px; border-bottom: 1px solid {p["line"]}">{tabs}<span style="margin-left: auto; padding-bottom: 8px">{btn_primary(p, "Chat", None)}</span></div>')

def segbar(p):
    cols = [GREEN[p['name']]] * 2 + [p['danger']] + [p['accTint']] * 1 + [p['line']] * 4
    return '<div style="display: flex; gap: 4px">' + ''.join(f'<span style="flex: 1 1 0; height: 8px; border-radius: 4px; background: {c}"></span>' for c in cols) + '</div>'

def training_tab(p, empty=False):
    head = client_header(p, 'No plan yet' if empty else 'Week 3 of 8')
    if empty:
        return head + empty_recommend(p)
    if False:
        body = card(p, '', '', (f'<div style="display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 36px 0; text-align: center">'
                                f'<span style="width: 60px; height: 60px; border-radius: 18px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I["tplan"], 26)}</span>'
                                f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 26px; font-weight: 600\">Eva has no training plan yet</span>"
                                f'<span style="max-width: 480px; font-size: 15px; line-height: 1.5; color: {p["ink2"]}">Start from a template that matches her goal and schedule, or build the weeks yourself.</span>'
                                f'<div style="display: flex; gap: 10px; margin-top: 6px">{btn_primary(p, "Start from a template", "tplan")}{btn_secondary(p, "Blank plan", "plus")}</div>'
                                f'<span style="font-size: 13px; color: {p["mute"]}">Best match: <b style="color: {p["ink"]}">Strength base — 8 weeks</b> · 5 days · no spinal loading</span></div>'))
        prof = training_profile(p)
        return head + body + f'<div style="display: grid; grid-template-columns: 2fr 1fr; gap: 18px">{card(p, "Past plans", "none yet", hint(p, "Plans Eva finished or ended show here, with how much she completed."))}{prof}</div>'
    cur = (f'<section style="border-radius: 18px; border: 1px solid {p["line"]}; background: {p["surf"]}; padding: 22px 26px; display: flex; flex-direction: column; gap: 14px">'
           f'<div style="display: flex; align-items: center; gap: 16px"><span style="width: 58px; height: 58px; border-radius: 16px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I["tplan"], 26)}</span>'
           f'<div style="display: flex; flex-direction: column; gap: 3px"><span style="font-size: 12px; font-weight: 700; letter-spacing: 0.12em; color: {p["acc"]}">● CURRENT TRAINING PLAN</span>'
           f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 28px; font-weight: 600\">Strength base — 8 weeks</span>"
           f'<span style="font-size: 15px; color: {p["ink2"]}">Week 3 of 8 · 5 days, ~50 min · made from a template · started 2 Nov</span></div>'
           f'<span style="margin-left: auto">{btn_primary(p, "Open editor", "pencil")}</span></div>{segbar(p)}'
           f'<div style="display: flex; align-items: center; gap: 18px; font-size: 13px; color: {p["ink2"]}">'
           + ''.join(f'<span style="display: inline-flex; align-items: center; gap: 6px"><span style="width: 9px; height: 9px; border-radius: 5px; background: {c}"></span>{t}</span>'
                     for c, t in [(GREEN[p['name']], 'Done'), (p['danger'], 'This week'), (p['accTint'], 'Published, upcoming'), (p['line'], 'Draft — client can’t see it yet')])
           + f'<b style="margin-left: auto; color: {p["ink"]}">Week 4 needs publishing by Sunday</b></div></section>')
    days = [('Mon', 'Full body C', 'done'), ('Tue', 'Upper push · Mobility', 'half'), ('Wed', 'Rest', 'rest'), ('Thu', 'Core · Lower', 'today'), ('Fri', 'Engine day', ''), ('Sat', 'Pull day', ''), ('Sun', 'Rest', 'rest')]
    def cell(d, n, s):
        bg = {'done': GREEN[p['name']] + '55', 'half': p['accTint'], 'today': 'transparent', 'rest': 'transparent', '': p['soft']}[s]
        bd = f'1.5px dashed {p["line"]}' if s in ('rest', 'today') else 'none'
        lbl = {'done': '1/1', 'half': '1/2', 'today': 'today', 'rest': 'rest', '': '—'}[s]
        return (f'<div style="display: flex; flex-direction: column; align-items: center; gap: 6px"><span style="width: 100%; height: 56px; border-radius: 10px; background: {bg}; border: {bd}"></span>'
                f'<span style="font-size: 13px; font-weight: 600">{d}</span><span style="font-size: 12px; color: {p["mute"]}">{lbl}</span></div>')
    week_card = card(p, 'This week', 'Week 3 · Mon – Wed done',
                     f"<span style=\"display: flex; align-items: baseline; gap: 8px\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 36px; font-weight: 600\">2</span><span style=\"font-size: 17px; font-weight: 600; color: {p['ink2']}\">of 3 sessions</span><span style=\"font-size: 14px; color: {p['mute']}\">done so far · 67 %</span></span>"
                     f'<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px">{"".join(cell(*x) for x in days)}</div>'
                     f'<div style="display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: 1px solid {p["line"]}"><span style="font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["mute"]}">BY FORMAT</span>'
                     + ''.join(f'<div style="display: grid; grid-template-columns: 130px 1fr 40px; gap: 12px; align-items: center; font-size: 13px"><span style="display: flex">{fmt_chip(p, f)}</span>'
                               f'<span style="height: 6px; border-radius: 3px; background: {p["line"]}; overflow: hidden"><span style="display: block; width: {v}%; height: 100%; background: {fmt_color(p, fmt_key(f))}"></span></span><span>{t}</span></div>'
                               for f, v, t in [('Sets &amp; reps', 100, '6/6'), ('AMRAP', 100, '1/1'), ('Tabata', 0, '0/1')]) + '</div>')
    bars = [(55, 60), (57.5, 62.5), (60, 65), (62.5, 67.5), (65, 70)]
    chart = ''.join(f'<div style="display: flex; flex-direction: column; align-items: center; gap: 6px; flex: 1"><div style="display: flex; align-items: flex-end; gap: 4px; height: 150px">'
                    f'<span style="width: 14px; height: {a * 2}px; border-radius: 4px; background: {p["accTint"]}"></span><span style="width: 14px; height: {b * 2}px; border-radius: 4px; background: {p["acc"]}"></span></div>'
                    f'<span style="font-size: 12px; color: {p["mute"]}">W{i + 1}</span></div>' for i, (a, b) in enumerate(bars))
    working = card(p, 'Is it working?', 'Last 5 weeks',
                   f"<span style=\"display: flex; align-items: baseline; gap: 10px\"><span style=\"font-family: 'Outfit', sans-serif; font-size: 34px; font-weight: 600\">+10 kg</span><span style=\"font-size: 14px; font-weight: 600; color: {GREEN[p['name']]}\">back squat, 5 × 5</span></span>"
                   f'<div style="display: flex; gap: 6px">{chart}</div>'
                   f'<div style="display: flex; gap: 16px; font-size: 13px; color: {p["ink2"]}"><span>▮ Planned kg</span><span style="color: {p["acc"]}">▮ Logged kg</span></div>')
    past = card(p, 'Past plans', '2 plans', ''.join(
        f'<div style="display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid {p["line"]}"><span style="width: 38px; height: 38px; border-radius: 10px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I["tplan"], 17)}</span>'
        f'<span style="display: flex; flex-direction: column; gap: 2px"><b style="font-size: 15px">{n}</b><span style="font-size: 13px; color: {p["mute"]}">{d}</span></span>'
        f'<span style="margin-left: auto; text-align: right"><b>{a}</b><br><span style="font-size: 12px; color: {p["mute"]}">sessions done</span></span></div>'
        for n, d, a in [('Beginner — 6 weeks', '7 Sep – 18 Oct · 6 weeks', '88 %'), ('Onboarding week', '31 Aug – 6 Sep · 1 week', '67 %')])
        + hint(p, 'Open one to see it read-only, or reuse it: <b>Duplicate for Eva</b> · <b>Save as template</b>'))
    return head + cur + f'<div style="display: grid; grid-template-columns: 1.4fr 1fr; gap: 18px">{week_card}{working}</div>' + f'<div style="display: grid; grid-template-columns: 1.4fr 1fr; gap: 18px">{past}{training_profile(p)}</div>'

def empty_recommend(p):
    """No plan yet — mirrors the empty Nutrition tab: matched templates + use / copy / blank."""
    ok, warn = GREEN[p['name']], p['acc']
    def tcard(name, desc, meta, checks, best):
        bd = f'2px solid {ok}' if best else f'1px solid {p["line"]}'
        bm = (f'<span style="margin-left: auto; padding: 2px 7px; border-radius: 6px; background: {p["okBg"]}; color: {p["okInk"]}; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; white-space: nowrap">BEST MATCH</span>' if best else '')
        ch = ''.join(f'<span style="white-space: nowrap; color: {ok if c[0] == "✓" else warn}">{c}</span>' for c in checks)
        return (f'<div style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 8px; padding: 14px; border-radius: 14px; border: {bd}; background: {p["surf"]}">'
                f'<div style="display: flex; align-items: center"><span style="width: 28px; height: 28px; border-radius: 8px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I["tplan"], 15)}</span>{bm}</div>'
                f'<b style="font-size: 15px">{name}</b><span style="min-height: 34px; font-size: 12px; line-height: 1.4; color: {p["ink2"]}">{desc}</span>'
                f'<span style="font-size: 12px; font-weight: 600">{meta}</span>'
                f'<div style="display: flex; flex-wrap: wrap; gap: 4px 10px; padding-top: 8px; border-top: 1px solid {p["line"]}; font-size: 11px">{ch}</div></div>')
    cards = (tcard('Strength base — 8 weeks', 'Heavy lifts early in the week, conditioning on Friday', '8 weeks · 5 days · ~50 min', ['✓ Strength', '✓ 5 days', '✓ no spinal loading'], True)
             + tcard('Hypertrophy — 12 weeks', 'Upper / lower split, volume rises every block', '12 weeks · 5 days · ~55 min', ['✓ Strength', '✓ 5 days', '~ 2 back-heavy lifts'], False)
             + tcard('Beginner — 6 weeks', 'Learn the main lifts, three days a week', '6 weeks · 3 days · ~40 min', ['~ Fitness', '~ 3 of 5 days', '✓ no spinal loading'], False))
    actions = (f'<div style="display: flex; align-items: center; gap: 10px; padding-top: 14px; border-top: 1px solid {p["line"]}">'
               f'{btn_primary(p, "Use “Strength base — 8 weeks”", None).replace(">Use", ">" + svg(CHECK, 15) + "Use", 1)}'
               f'{btn_secondary(p, "Copy from another client", "repeat")}'
               f'<button style="height: 40px; padding: 0 10px; border: none; background: transparent; color: {p["ink"]}; font: 600 13px \'DM Sans\', sans-serif; display: inline-flex; align-items: center; gap: 6px">{svg(I["plus"], 15)}Start blank</button>'
               f'<a href="#" style="margin-left: auto; font-size: 13px; font-weight: 600; color: {p["ink"]}">Browse all templates</a></div>')
    main = (f'<section style="flex: 1 1 0; min-width: 0; align-self: flex-start; border-radius: 18px; border: 1px solid {p["line"]}; background: {p["surf"]}; padding: 24px 26px; display: flex; flex-direction: column; gap: 18px">'
            f'<div style="display: flex; gap: 16px"><span style="width: 56px; height: 56px; flex-shrink: 0; border-radius: 14px; background: {p["accTint"]}; color: {p["acc"]}; display: flex; align-items: center; justify-content: center">{svg(I["tplan"], 26)}</span>'
            f'<div style="display: flex; flex-direction: column; gap: 6px"><span style="font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: {p["acc"]}">● TRAINING</span>'
            f"<span style=\"font-family: 'Outfit', sans-serif; font-size: 26px; font-weight: 600\">Eva has no training plan yet</span>"
            f'<span style="max-width: 520px; font-size: 14px; line-height: 1.5; color: {p["ink2"]}">Start from a template that fits her goal, copy a plan from another client, or build one from scratch. Nothing is visible to Eva until you publish a week.</span></div></div>'
            f'<span style="font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["ink2"]}">MATCHED TO EVA · GOAL STRENGTH · 5 DAYS · LOWER BACK PAIN</span>'
            f'<div style="display: flex; gap: 12px">{cards}</div>{actions}</section>')
    past = card(p, 'Past plans', 'none yet', f'<span style="font-size: 13px; line-height: 1.5; color: {p["ink2"]}">Finished plans land here, with how well Eva followed them.</span>')
    side = f'<div style="width: 330px; flex-shrink: 0; display: flex; flex-direction: column; gap: 16px">{training_profile(p)}{past}</div>'
    return f'<div style="display: flex; gap: 16px; align-items: flex-start">{main}{side}</div>'

def training_profile(p):
    grp = lambda t, chips: f'<span style="font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: {p["mute"]}">{t}</span><div style="display: flex; flex-wrap: wrap; gap: 6px">{chips}</div>'
    c = lambda t, red=False: f'<span style="height: 30px; padding: 0 12px; border-radius: 15px; border: 1px solid {p["danger"] if red else p["line"]}; color: {p["danger"] if red else p["ink"]}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center">{t}</span>'
    return card(p, 'Eva’s training profile', f'<a href="#" style="color: {p["ink"]}; font-weight: 600">Edit</a>',
                grp('EXPERIENCE', c('2 years') + c('Gym')) + grp('INJURIES', c('Lower back pain', True)) + grp('EQUIPMENT', c('Full gym') + c('Home dumbbells'))
                + grp('AVAILABILITY', c('4–5 days') + c('60 min')) + hint(p, 'From onboarding · updated 2 Nov'))

def client_shell(p, inner):
    return (f'<div style="position: relative; width: 1440px; height: 900px; display: flex; background: {p["page"]}; font-family: \'DM Sans\', sans-serif; color: {p["ink"]}; overflow: hidden">'
            + nav_clients(p) + f'<main style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 18px; padding: 26px 30px; overflow: hidden; '
            f'background: radial-gradient(640px 280px at 88% 0%, {p["glow1"]}, transparent 70%), {p["page"]}">{inner}</main></div>')

def day_main_client(p):
    html = T.day_main(p)
    s = html.index('</div></div>', html.index('Save</button>')) + len('</div></div>')
    return client_topbar(p) + html[s:]

if __name__ == '__main__':
    out = []
    for p in PALS:
        n = p['name']
        W = lambda stem, title, body: out.append(write(f'{stem}{n}.dc.html', doc(p, title, body)))
        W('PageClientTraining', 'Client training', client_shell(p, training_tab(p)))
        W('PageClientTrainingEmpty', 'Client training empty', client_shell(p, training_tab(p, True)))
        W('PageClientTrainingEditor', 'Client training plan editor', client_page(p, week(p, 0, drop_day='Sat'), 'lib', 'Sessions'))
        W('PageClientTrainingInfo', 'Client training plan info', client_page(p, week(p, 0), 'info'))
        W('PageClientTrainingDay', 'Client training plan day', client_page(p, day_main_client(p), 'lib', 'Workouts'))
        W('PageClientTrainingStartOver', 'Client training start over', client_page_templates(p, week(p, 0) + start_over(p)))
        W('PageClientTrainingBlank', 'Client training blank', client_page_templates(p, blank_main(p)))
        W('PageClientTrainingWeekLocked', 'Client training week locked', client_page(p, locked_week(p), 'lib', 'Sessions'))
        W('PageClientTrainingEnd', 'Client training end plan', client_page(p, week(p, 0), 'info', info_alert=False) .replace('</div></div></div>', '</div></div></div>', 0) + '')
        W('PageClientTrainingClosed', 'Client training panel closed', client_page(p, week(p, 1), collapsed=True))
    # end-plan dialog over the info board
    for p in PALS:
        n = p['name']
        body = client_page(p, week(p, 0), 'info', info_alert=False)
        body = body[:-len('</div>')] + end_plan(p) + '</div>'
        write(f'PageClientTrainingEnd{n}.dc.html', doc(p, 'Client training end plan', body))
    print('\n'.join(out))
