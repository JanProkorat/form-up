# Form Up redesign — design source of truth

Repo snapshot of the **Form Up redesign canvases**, the design source of truth for
the web portal and the mobile apps. Since 2026-11-03 the design lives on three
private claude.ai Design artifacts, one page per module (only the main Claude
session can open them; agents read this snapshot):

| Canvas | Link | Holds |
|---|---|---|
| Web portal | <https://claude.ai/artifact/5GDTsJDGYJ9RevCTva3ciK> | Web portal pages (`Page*`) and the emails (`Email*`) |
| Client app (Mix) | <https://claude.ai/artifact/FVRaXZNeAQx3b2wKPB4NNA> | Client mobile app, unprefixed board names (`Main`, `Payments`, `OnboardingAbout`, …) |
| Coach app | <https://claude.ai/artifact/9ePcFr5gAj5uqzPHzqzXyR> | Coach mobile app (`Coach*`) |

Frozen and no longer updated: the old combined canvas
(<https://claude.ai/artifact/HFzM8WqykBxJvkLdiqU85h>) and the Glass client-app canvas
(<https://claude.ai/artifact/KMXvDF1KzZuqkq6LAsTDr9>, `Glass*` boards).

**Client app = Mix canvas, exported 2026-12-09 from Mix 1796812571-6f79 (#2569, epic #2566).**
The Mix canvas replaces the Glass boards as the client-app design. Its 100 boards are in
`source/mix/project/` (with the canvas's `canvas.json` and shared stylesheet `mix.css`), exported
light and dark to `mix-light/` and `mix-dark/` (HTML + PNG) and to the clickable prototype
`interactive-mix/`. The "Today · directions" page (`TodayDir*`, 6 boards) is exploration and is not
exported. Mix is kept as its own canvas, not merged into `source/project/`: its board names have
no prefix, and `Main.dc.html` already names the concepts board "C · Palette" there (checked against
the merged `canvas.json`; the only clash). Each Mix board draws a dark phone and a light phone from
one template (`<sc-for list="{{themes}}">`, theme class `dk` / `lt` on the phone); the exporters
render one theme per file. Static files keep the board's single column with its theme label
(454 px wide); prototype pages show the phone alone and follow the boards' own links.

**Superseded:** the Glass client-app boards (`mobile-light/`, `mobile-dark/`, `interactive-client/`,
`source/project/Glass*`) stay in the snapshot unchanged, so `screens.json` readers keep working.
Do not build client screens from them.

**Snapshot of web portal 1794226496-cc4b, client app 1794307123-abc5 and coach app
1794226497-216b, exported 2026-11-10 (#2056).** Partial update on 2026-11-10 (#2065):
`PageAdminCoachProfile`, `PageAdminCoachDialogs` and `PageAdminCoaches` taken from web
portal 1794314120-6fd1 and `PageAdminCoachDrawer` removed; other web boards are still
from 1794226496-cc4b, and PNGs for the new boards are not rendered yet. Partial update on 2026-11-11
(#2070): `PageAdminCoachDialogs` and `PageAdminCoachProfile` updated and `PagePlanChangedNotice`,
`PagePlanEndedNotice` and `PagePlanNotifications` added from web portal 1794403060-8947, also without PNGs.
Partial update on 2026-11-12 (#2080): `PagePlanPicker` updated and `PagePlanDecision` added from web portal
1794472027-2409, without PNGs. Partial update on 2026-11-12 (#2084): `PageClientsRestricted` and
`PageClientDetailRestricted` added from web portal 1794478908-c7e5, without PNGs. Partial update on 2026-11-12
(#2086): `PageClients` and `PageClientsRestricted` updated (tabs by plan cap, plan filter menu) from web portal 1794494910-0948, then `PageLapseKeepClients`
updated and `PageClientsChoicePending` added from web portal 1794497663-42f9, without PNGs. Partial
update on 2026-11-12: `PageAdminCoachProfile` (back button beside the avatar, compact plan card, History scrolling inside its card) from web portal 1794519679-7991. The #2056 export was a full re-sync: boards the
canvases had folded into combined boards (e.g. the `PageReset*` steps into
`PageResetPasswordFlow`, the settings dialogs into `PageDialogs`) are gone, and the
clickable prototypes link to the combined board instead. The concepts and logo boards
are not on the new canvases and are kept as they were. If a canvas has moved on,
re-export before relying on this copy (see Rebuilding).

**Partial update, 2026-12-03 (#2475):** `PageCoachOverview` (the coach landing page after sign-in) and
`PageCoachOverviewNew` (the same page for a new coach, with the setup checklist) added (C and D) from web
portal 1796287822-600f (canvas v133). Static export, PNGs and prototypes for these four boards only; the
merged `canvas.json` lists them at the bottom of the web page.

**Partial update, 2026-12-15 (#2699, training template editor):** `PageTrainingTemplateSessionPopup` (click a
session in the Program grid → detail popup) and `PageTrainingTemplateDay` (Day view, every session of the day
stacked, one tinted panel each), C and D, added from web portal 1797340862-21ee. They supersede
`PageTrainingTemplateSession`, which is still in the snapshot. Static export, PNGs and prototypes for these boards only.

**Partial update, 2026-12-11 (#2664, workout setup):** `PageWorkoutSetup` (C and D: New workout drawer with
presets, editor for "Rounds, no score" and for a circuit, rules table) added from web portal 1796991580-f5f3;
`WorkoutRounds`, `WorkoutRoundRest` and `WorkoutScore` (live workout: round counter, rest between rounds,
time's-up score entry) added to the Mix Training row from Mix 1796991617-2952. Static export, PNGs and
prototypes for these boards only. Where the older `PageWorkoutEditorFormats` / `PageWorkoutNew` boards
differ (their "Score" dropdown, "How it runs" text), `PageWorkoutSetup` wins.

**Partial update, 2026-11-11 (#2067):** only `PageHomeC` and `PageHomeD` were
re-exported, from web portal 1794399291-7102. Every other board is still from the
versions above.

**Partial update, 2026-11-11 (#2071):** only `GlassRecipeDetail`, `GlassCookingSteps`
(client app 1794404545-f55b) and `PageRecipeDrawerTabs` (web portal 1794404068-898e)
were re-exported, light and dark. `GlassRecipeDetail` is now 1280 px tall; the merged
`canvas.json` keeps the old row positions, so it overlaps the row below there only.

**Partial update, 2026-11-14 (#2113):** `PageAdminPromotionEnd` (C and D, frames "1 End button"
and "2 End promotion") added from web portal 1794676722-091e, source files only: no static
export, no PNGs, and the merged `canvas.json` does not list it yet.

**Partial update, 2026-11-19 (#2156, code field):** `PageRegisterPlanCode` (sign-up confirm bar with a "Have a code?"
field, wrong-period code refused) and `PagePlanPickerAnnualCode` (/plan confirm bar, code applied with a remove button)
added (C and D) from web portal 1795097417-de32 (canvas v68). Source files only: no static export, no PNGs, merged
`canvas.json` not updated.

**Partial update, 2026-11-19 (#2156):** annual billing boards added (C and D): `PagePricingAnnual`,
`PageRegisterPlanAnnual`, `PagePlanPickerAnnualSelected`, `PageSettingsPlanAnnual`, `PageAdminPlanEditorAnnual`,
`PageAdminPromotionDrawerAnnual`, from web portal 1795086551-384f (canvas v66). Source files only: no static
export, no PNGs, merged `canvas.json` not updated. Prices on them are placeholders (annual = 10 × monthly).

**Partial update, 2026-11-16 (#2154):** `PageSettingsPlanScheduled` updated ("Cancel change" beside the scheduled
line) and `PagePlanPickerKeep` added (C and D, keep the current plan while a switch to Free is scheduled) from web
portal 1794833339-d392 (canvas v58), source files only: no static export, no PNGs, merged `canvas.json` not updated.

**Partial update, 2026-11-16 (#2144):** `PagePlanPickerSelected` updated (back button beside the title, upgrade
"pay now" hint), `PagePlanPickerDowngrade` and `PageSettingsPlanScheduled` added (C and D) from web portal
1794821595-7b47 (canvas v56), source files only: no static export, no PNGs, merged `canvas.json` not updated.

**Partial update, 2026-11-15 (#2142):** `PageRegisterPlanSelected` and `PagePlanPickerSelected` (C and D,
select a plan then confirm in a sticky bottom bar, Pro selected) added from web portal 1794776115-811e (canvas v54),
source files only: no static export, no PNGs, and the merged `canvas.json` does not list them yet.

**Partial update, 2026-11-15 (#2139):** `PageRegisterPlanBothRoles` (C and D, the sign-up plan
step for a coach who picked both roles) added from web portal 1794760905-f0cb (canvas v53), source
files only: no static export, no PNGs, and the merged `canvas.json` does not list it yet.

**Partial update, 2026-11-14 (#2107):** `PageAdminPlanDrawer` was replaced by
`PageAdminPlanEditor` and `PageAdminPlanEditorNew` (web portal 1794650599-2dcb), light
and dark. The admin coach boards moved one column right (`39-06`…`39-08`, `40-06`…`40-08`).
The editor boards are 1360 px tall; the merged `canvas.json` keeps the old row
positions, so they overlap the dark admin row there only. Links to the old drawer
open the editor (`MERGED` in `export_interactive.py`).

**Partial update, 2026-11-14 (#2119):** `PagePricing` (the public `/pricing` page) added
from web portal 1794683917-97bf (canvas v51), light and dark (`web/51-01`, `web/52-01`), and
`PageHome` gained a "Pricing" link in its header. In the canvas Pricing is its own page;
the merged `canvas.json` stacks it below the last web board. The launch-offer banner and
crossed-out prices on the board belong to #1599, not #2119. The interactive prototype was
not re-exported.

**Partial update, 2026-11-15 (#2130):** `PageAdminReports` (C and D) added from web portal
1794736264-9e39, with static export, clickable prototype and PNGs (`39-09`, `40-09`). In the
merged `canvas.json` it sits right of the coach dialogs; `PageAdminPromotionEnd` is still unlisted.

**Partial update, 2026-11-21 (#1538):** `PageClientAutomationOverrideCheckIn` (C and D, the check-in
drawer changed for one client, with a form picker) added on the check-in row, and `PageCheckIns`
(C and D, the weekly check-in review page) added as a new row at the bottom, from web portal
1795247449-d5a6. `GlassCheckInHistory` (light and dark, "When check-ins arrive" card) updated from
client app 1795247417-cb01. Static export and clickable prototype, without PNGs.

**Web re-sync, 2026-11-23 (#2351):** every web portal and email board re-exported from web portal
1795433849-28ce (canvas v77), with static export, clickable prototype and PNGs. The canvas now has one
page per screen in sidebar order (starting at "Start here"), and every board uses the same sidebar
(Clients, Inbox, Check-ins · Library · Business · Form Up admin), collapsed rail and client header
(Overview, Nutrition, Photos, Payment, Automations, Forms; no Tasks, Notes, Workouts or Metrics).
Web export file names changed because their row-column prefix follows the new page layout. Client-app
and coach-app boards are unchanged: they are still from the versions above.

**Web re-sync, 2026-11-23 (#2360):** every web portal and email board re-exported from web portal
1795438181-b5db (canvas v81). Adds `PageAdminHome` (C and D, the admin Overview at `/admin`: This month,
Needs attention, Quick actions) on its own page, adds "Overview" as the first item of the Form Up admin
sidebar on every admin board, and removes the `ClientHeaderOptions` exploration board.

**Partial update, 2026-11-23 (#2360, KPI tiles):** only `PageAdminHome` (C and D) re-exported, from web
portal 1795468435-1bec (canvas v84): "This month" became "Last 30 days" (the reports API periods are
rolling), and every tile's note now compares with the 30 days before. Other exports are unchanged, and
their PNGs were not re-rendered.

**Partial update, 2026-11-26 (#2092, #2091):** the 34 client-detail boards (`PageClientDetail` and its
Trainer/Nutritionist/Restricted variants, `PageClientNutrition*`, `PageClientPhotos*`, `PageClientPayment*`,
`PageClientAutomation*`, `PageClientForms*`, C and D) re-exported from web portal 1795692234-55ef (canvas
v87): the client's avatar (initials, 64 px) sits between the back button and the name, as on
`PageAdminCoachProfile`. `PageClientNutrition` also gains ‹ › arrows, a "Today" button and the visible
range label in the Plan timeline title row. Web PNGs re-rendered; other exports unchanged.

**Web re-sync, 2026-11-30 (#1368, #2441):** every web portal and email board re-exported from web portal
1796044599-0bc7 (canvas v93). `PageClientNutrition` (C and D) no longer has "Preview as client";
`PageSidebarAccountCard` (C and D) added on the Start here page as the #2441 proposal, not yet approved.
No other board changed between canvas v87 and v93; the other diffs are re-render churn. Web and email PNGs
re-rendered (280); client-app and coach-app exports unchanged.

**Partial update, 2026-12-01 (#2428):** only `PageClientPlanInfoC` re-exported, from web portal 1796063190-1e5c
(canvas v96): the allergy banner text in light mode uses the darker red #9F1F17 (6.4:1 on #FBE3DF), as shipped in
#2452. The dark board is unchanged. Its PNG (`web/27-05-page-client-plan-info-c.png`) was re-rendered.

**Web re-sync, 2026-12-01 (training designs):** every web portal and email board re-exported from web portal
1796124111-57a1 (canvas v122). Adds five training pages, 64 boards (C and D): **Client training plan**
(`PageClientTraining*`: Training tab, no-plan state with matched templates, new plan, week editor, day view, Plan info,
start over, published week with locked days, end plan early, panel closed), **Exercises** (`PageExercises`,
`PageExerciseDrawer`), **Workouts** (`PageWorkouts`, `PageWorkoutsTable`, `PageWorkoutNew*`, `PageWorkoutEditor*`
with one layout per format), **Sessions** (`PageSessions`, `PageSessionNew`, `PageSessionEditor*`) and **Training
templates** (`PageTrainingTemplate*`). Only the new boards show the Exercises / Workouts / Sessions / Training
templates sidebar entries. Workout formats have their own colour and icon (Sets & reps orange, For time blue, AMRAP
violet, EMOM teal, Tabata rose). The boards are generated by `source/training/` (`build_all.sh` writes them into
`source/project/`); edit the generators or the live boards, then publish to the canvas and re-export. Several boards
lead the backend (public workouts, richer exercise fields, coach-picked EMOM/Tabata slots, sessions that live only in
one template). The clickable prototype has the new screens but no links into or between them yet. Web and email PNGs
re-rendered; client-app and coach-app exports unchanged.

**Web re-sync, 2026-12-01 (training editors redrawn):** web portal 1796129054-e408 (canvas v123). Both training
editors (`PageTrainingTemplateEditor*`, `PageClientTrainingEditor*`) are now a **Program view** (rows = weeks, columns
= days, sessions as chips, load column, "+ Add week") plus a **Session view** (click a chip: week strip, day strip,
full-width blocks). `PageTrainingTemplateBodyParts`, `PageTrainingTemplateDay` and `PageTrainingTemplateCardDrop` are
gone; `PageTrainingTemplateDrop` (drop a workout on a day or onto a session) and `PageTrainingTemplateAddWeek` (add-week
menu, week row menu) are new. Generated by `source/training/build_program.py` (last step of `build_all.sh`). Web and
email exports and PNGs re-rendered.

**Partial update, 2026-12-22 (#2491, client training plan editor):** all 25 `PageClientTraining*` boards (C and D)
taken from web portal 1797945221-5d56, approved 2026-12-22. They replace the ten boards of 2026-12-01 and follow the
shipped training template editor (Program and Day views). `PageClientTrainingClosed` now means a finished, read-only
plan; the closed side panel is `PageClientTrainingPanelClosed`. `PageClientTrainingOfflineSync` and
`PageClientTrainingDayOfflineSync` are for a later epic: the client app cannot log training offline yet. These boards
are no longer generated by `source/training/`; edit the live canvas. Static export, PNGs and prototypes for these
boards only.

**Partial update, 2026-12-31 (#2755, #2756, tab after the last plan ended):** `PageClientTrainingAfterPlan` and
`PageClientNutritionAfterPlan` (C and D: "Time for the next plan" card, timeline with an open "No plan" gap, how the
last plan went) added from web portal 1798710218-aa9d. In the merged `canvas.json` they are the last boards of the
client training row and the Nutrition tab row. Static export, PNGs and prototypes for these four boards only.

| Path | Contents |
|---|---|
| `index.html` | Gallery of every board, grouped by app and module |
| `interactive/` | Clickable web-portal prototype, light and dark (open `interactive/index.html`) |
| `interactive-mix/` | Clickable client-app prototype (Mix), light and dark, shown in a phone frame; starts at Launch |
| `interactive-client/`, `interactive-coach/` | Clickable client-app (Glass, superseded) and coach-app prototypes, light and dark, shown in a phone frame |
| `web/` | Web portal: entry page, registration, clients, client detail (Overview, Training, Nutrition, Photos, Payment, Automations and Forms tabs), client plan editor, client training plan editor, exercises, workouts, sessions, training templates, inbox, check-ins, recipes, ingredients, plan templates, forms, automations, packages and discounts, coach profile, settings (incl. payments, plan and billing) and account menu, password reset, coach plans (plan picker, sign-up plan step, paywalls, plan ended), Form Up admin (plans, promotions, coaches, reports) — light and dark |
| `mix-light/`, `mix-dark/` | Client mobile app (Mix canvas) |
| `mobile-light/`, `mobile-dark/` | Client mobile app (Liquid Glass, superseded by Mix) |
| `coach-light/`, `coach-dark/` | Coach mobile app |
| `email/` | Account, notification and payment emails — light (`C`) and dark (`D`) |
| `concepts/`, `logo/` | Colour concept frames and logo explorations |
| `screens.json` | Board list with sizes, used by the screenshot script |
| `source/` | Generators (`gen*.py`), board files (`project/*.dc.html`) and canvas layout (`project/canvas.json`); the Mix canvas in `mix/project/` |

Board files are named after the canvas boards. In `source/project/`, web boards
end in `C` (light) or `D` (dark), e.g. `PageTemplateDayC.dc.html`; mobile boards
end in `Light` / `Dark`. Exported file names add a row-column prefix: web
files keep the theme letter (`web/13-07-page-template-day-c.html`), client-app
files drop the `Glass` prefix, and mobile files drop the theme suffix, which the
folder carries instead (`mobile-dark/02-01-today.html`,
`coach-dark/02-01-coach-today.html`). Mix files are named after the board, row-column prefix first,
counted down the Mix pages in canvas order (`mix-dark/05-03-main.html` is board `Main`). To find a
board reliably by name, open `source/project/<Board>.dc.html`, or `source/mix/project/<Board>.dc.html`
for the client app.

Sample names, numbers and copy are placeholders, not product decisions.

## Clickable prototypes

`interactive/` holds one page per web board and theme. The sidebar, tabs,
switches, drawers, dialogs and the library panel link to the matching board.
`interactive-client/` (starts at Login) and `interactive-coach/` (starts at
coach setup; sign-up is shared with clients) do the same for the mobile apps: the tab bar, back buttons, list
rows and primary buttons link through, and the phone is centred and scaled to
the window.
The floating bar at the bottom right switches light/dark, jumps to any screen
and toggles **Hotspots** (or press `H`) to show what is clickable. Interactions
are approximations: a click jumps to the board that shows the result.

## Rebuilding

```bash
cd source
python3 merge_canvases.py <web> <client> <coach>   # three canvases → project/ (one merged canvas.json)
python3 export_static.py ..          # boards → standalone HTML + index.html + screens.json
python3 export_interactive.py ..     # boards → clickable prototypes in ../interactive*/
node screenshot.mjs ..               # PNG per screen (uses web/node_modules/playwright and Brave)
```

To re-sync one canvas only, pass `-` for the canvas you keep (`merge_canvases.py <web> - -` keeps
the client-app and coach-app boards as they are), and limit the screenshots to the folders that
changed (`node screenshot.mjs .. web email`).

Before exporting, download each canvas's `project/canvas.json` and every board file
into its own folder (`<web>/project/…`, `<client>/project/…`, `<coach>/project/…`) and
run `merge_canvases.py`. It stacks every module page of a canvas under one export page
(`web`, `email`, `glass`, `coach`), replaces the board files in `source/project/` and
removes boards that left the canvases. Clear the generated `.html`/`.png` files in the
export folders first, or renamed boards leave stale copies behind. A board the canvas
folds into another one needs an entry in `MERGED` in `export_interactive.py` so old
prototype links still land somewhere. In each mobile module, light boards sit above
dark ones; the exports split them into `*-light/` and `*-dark/` by the `Light`/`Dark`
file suffix. New board files are gitignored: stage them with `git add -f`. Screenshots use reduced motion, so
animated boards (launch screen, logo marks) show their finished frame. The `gen*.py` scripts regenerate the board files;
`gen.py` and `gen2.py` also rewrite `project/canvas.json` — restore it afterwards.

### Re-exporting the Mix canvas (client app)

Mix does not go through `merge_canvases.py`. Download the live canvas's `project/canvas.json`,
`project/mix.css` and every `project/*.dc.html` except `TodayDir*` into `source/mix/project/`
(replace the folder's contents, so boards that left the canvas go too), then:

```bash
cd source
python3 export_static.py ..                    # also writes mix-light/, mix-dark/ and the Mix gallery rows
python3 export_interactive.py ..               # also writes interactive-mix/; reports links to missing boards
node screenshot.mjs .. mix-light mix-dark      # Mix PNGs only
```

Clear the generated files in `mix-light/`, `mix-dark/` and `interactive-mix/` first if boards were
renamed. `mix_boards.py` lists the skipped pages (`SKIP_PAGES`). Update the Mix version above, and
check new board names against `source/project/canvas.json` if Mix is ever merged.
