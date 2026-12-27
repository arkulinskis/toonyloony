---
name: toonyloony
description: Context, workflow and recipes for ToonyLoony (folder toonyloony-forms), the user's Anvil app built as native Anvil Forms with JavaScript engines. A cartoon-making studio for kids: build characters from parts, animate them with joints and keyframes, hold-and-drag them on a stage to record movies (Wide 16:9, Reel 9:16, Square 1:1, Portrait 4:5) with voices, sounds and music. Load this before any feature request, bug fix, restyle, content change or deploy for this app.
---

# ToonyLoony: working on the app

**What it is:** a cartoon studio for young creators (about 12 years old). Areas: Cast + character builder (parts catalogue
on joints-and-sticks rigs), the animator (keyframes, a library of moves per character), the Studio (place actors on a
background, **hold an actor and drag it to record its path** while the clock runs and everyone else replays, voices with
lip-sync, sounds, music, speech bubbles, timeline, canvas shapes, video export), Library (sounds, music, voices, pictures),
Theater (featured shared cartoons) + Watch pages. **Guests use everything without an account** (saved in IndexedDB);
members (16+) save to the server and can share a watch link.

**Where it lives:**
- Folder `C:\Users\arkvi\Documents\CLAUDE\toonyloony-forms\` = the git clone of **github.com/arkulinskis/toonyloony**.
  "git" layout: the folder *is* the Anvil app; Anvil pulls master; pushing is the deploy. Live: **https://toonyloony.com**
  (Anvil address https://toonyloony.anvil.app).
- Converted on 2026-11-06 from the JavaScript-template version (folder `toonyloony`, source layout + tools/deploy.py) on
  branch `forms`, merged to master 2026-11-07. The old folder is retired (its tools/deploy.py refuses to run, so it can't
  overwrite master).
- Made the template-forms way (`APP_MAKER\template-forms`); Anvil's own agent skills describe the same model
  (`APP_MAKER\vendor\anvil-agent-references`).
- **README.md** lists every feature. Keep it up to date.

**What the user wants:** "Roblox style vibe" for 12-year-olds, 2D joints-and-sticks animation, keyframing, and above all the
**hold-to-record mechanic**. Look: chunky blocks, thick ink outlines, solid "block" shadows under buttons/cards (pinned
look: the design check's hard-offset-shadow notes are deliberate), faint stud pattern on the page. Palette: bg #eef1ff
(dark #11132b), surface #fff, ink #1a1d3a, brand indigo #4757ff (deep #2b36c9), accent yellow #ffc532, plus pink #ff4fa3,
green #1fbf63, rec red #ff3048 (#cf1b31 behind white text). Fonts: Lilita One (display, one weight: font-weight 400) +
Nunito. Emoji in headings and buttons are part of the kid look. Claude assumes details and builds; Claude deploys.
Mobile-first: every page must fit 390 px. Light and dark.

## Workflow for any change

1. `git pull --ff-only` (Anvil commits "Edited ..." when the user changes something in the IDE; read those commits).
2. Edit: a page's template and Python side by side, or an engine in `theme/assets/tl-*.js`.
3. `python tools/check.py` (no -I) -> **ALL CHECKS PASSED** (anvil validate, JS syntax, asset hashes, server tests, design check).
   After editing any theme asset: `python tools/assets.py` (check.py fails on stale hashes).
4. `python -I tools/ui_test.py` (Docker Desktop running) -> **ALL UI TESTS PASSED**: flow.js (the whole journey: builder,
   animator, Reel movie, hold-to-record, shape switch + squeeze, camera, export, voice, theater, sign-up + import, share),
   phone.js (every page at 390 px, incl. the three editors), admin.js, a11y.js (axe, light + dark), design.js (desktop +
   phone). `--only flow.js` runs one; server edits need `--restart`. `--shots DIR` = screenshots (guest + member pages,
   studio in Reel and Wide, builder, animator): Read them.
5. Commit only your files as arkulinskis with the Co-Authored-By line; `git push origin master`.

## Architecture

```
anvil.yaml          startup module `startup`; db_schema; services; head_html (fonts, Prepsto, SEO, theme assets with ?v=)
client_code/
  startup.py        legal kit, tl.setup() (engine bridge), get_me, router.start()
  router.py         PAGES / NAV / _form; same #addresses as the old version; NAV shows for guests too (not on landing/auth)
  state.py          me() (set_me also sets window.UI.me for the engines), call(), toast(), store, a11y helpers
  tl.py             THE bridge to the engines: TL (window.TL), py_value/js_value, _bridge (UI.api -> anvil.server.call),
                    TL.host (toast, confirm, ask_name, pick_starter, new_movie, voice, share, export_video, go),
                    shape_badge, poster, char_thumb, attempt (shows a rejected engine call as a toast)
  Layouts/Shell     header (studio menu, account menu, "Start making" on landing), footer, phone tab bar ("Sign in" for guests);
                    refresh(page) sets page-<name> / in-app classes on .ui-shell
  Pages/            Landing, Home, Cast, Library, Theater, Watch, Auth, Profile, Admin (+ Toons tab);
                    Build, Animate, Studio = Components/Screen hosting an engine (waits = True: the engine sets UI_READY)
  Components/       Screen (UI.mountScreen on show, destroy on hide), Player (TL.player)
  Items/            MovieTile, CharTile, TheaterCard, Sticker, SoundCard, PicCard, Pick, ShapePick, ToonRow, NavLink, FeedbackRow, UserRow
  Dialogs/          AskName, MovieMenu, PickStarter, NewMovie (shape + name + place + actors), CastPreview, Share,
                    Export (shape choice, preview, progress, download), Voice (hosts TL.mountVoice), Report
server_code/        common, Accounts, Admin, DemoData, Feedback, Toons (shape_of), Assets, Theater, SchemaCheck, seo_routes, legal_server
theme/assets/
  app.css           old ToonyLoony core + page CSS (identity), design-kit block, template role layer, Forms additions (last)
  app-kit.js        UI.esc/store/icon/ICONS (icons.css is built from it: tools/build_icons.py), light/dark, a11y observer
  tl-kit.js         UI.api/apiQuiet/upload via window.TL_BRIDGE, UI.toast/confirm via TL.host, UI.modal, UI.page + UI.mountScreen,
                    UI.go, UI.busy, UI.ago, [data-go] clicks: what the engines were written against
  tl-core.js        TL basics + TL.store (guest IndexedDB 'toonyloony' docs/blobs; member: server calls), importGuest
  tl-rig.js         TL.PARTS, rigs, TL.solve (FK), TL.drawChar, keyframes, STARTERS (12), PRESETS (p_*)
  tl-props.js       PROPS (37), TL.PROP_DEFS/PROP_LIST (p_o_*)
  tl-scenes.js      30 backgrounds ('b:park'...), colours ('c:#hex'), uploads; TL.drawBackground(ctx, ref, w, h, frame)
  tl-audio.js       synthesized sounds/music, mixer, voice FX, mic recorder
  tl-movie.js       movie format, TL.FORMATS / formatOf / frameOf / frameTransform / actorsOutside / remapActors,
                    TL.actorAt, TL.renderFrame(ctx, movie, chars, t, {frame, ...}), TL.movieCanvas (letterboxed), player, export
  tl-ui.js          thumbs, upload, dialogs as TL.host forwarders, TL.makeMovie, TL.copyPreset, TL.mountVoice, TL.exportJob, stickers
  tl-show.js        landing hero / steps, home duo, cast preview, posters, the YouTube click-to-play
  tl-room.js        TL.room: pack a film for the class (what may travel), open, adopt a partner's version, zip
  tl-class.js       print pages, tickets, posters, story cards, noindex
  tl-paper.js       paper drawings: light fit, cut-out, joints (`#paper`; `window.TL_PAPER` for tests)
  tl-helper.js      the miming helper, TL.undoer, TL.makeSequel, TL.toBin
  tl-screens.js     the three editors as UI.page mounts: build, animate, studio
tools/              check.py, assets.py, build_icons.py, make_icons.py, ui_test.py + ui/, live/drive.mjs (fake mic flags), testing/
```

**Classes (rules):** children never get an account; they prove who they are with {key, uid, secret} kept in the browser. Every function
in ClassRoom.py goes through `_mine` (teacher) or `_child` (child): keep it that way for new ones. If you store anything new about a class, change
`school_facts.py` too: `test_school_page.py` compares it with the tables. Never add contact between groups, counts of likes, or prices for children.

**Leaving an editor:** `TL.editorSave` holds the open editor's save; `TL.store.home/chars` wait for it through `TL.flush()`.

**Engines vs Forms:** canvas, pointer and audio work stays in JavaScript (Skulpt is too slow per frame). Python never loops
per frame. JS promises returned to Python are already awaited (`tl.TL.store.chars()` is the list). A JS object passed into
Python is a proxy: reading a missing field raises AttributeError (Dialogs/Voice `_get`). Python functions handed to JS
(TL.host, callbacks) return Promises in JS when they block (alert, server calls).

**Canvas shapes:** the stage is always 1280×720 stage units (ground ≈ y 560). `movie.format` ('reel' | 'square' |
'portrait'; missing = wide) picks a frame width (405 / 720 / 576 / 1280) at full height, centred on `movie.fx` (default
640, clamped). Every drawer maps the frame onto its canvas with `TL.frameTransform`; pointer input maps back through the
frame (studio `stagePt`). Uploaded pictures cover the frame (drawBackground's box); built-in scenes are cropped.
Export sizes = TL.FORMATS[].out. Old movies need nothing (wide).

**Data formats** (JSON made in the browser; the server only checks owner/size/limits):
- character: `{id: 'c_…', name, rig: 'biped'|'quad'|'worm', starter, look: {...}, bones: [...], anims: [{id, name, emoji, len, fps, loop, keys}], custom}`.
- movie: `{id: 'm_…', name, dur, bg, depth, format, fx, actors: [{id, char, name, x, y, s, z, flip, idle, rec: {anim, speed}, face, takes: [{id, t0, t1, anim, speed, pts: [[t, x, y, facing]]}]}], clips: [...], bubbles: [...]}`.
  Actor (x, y) = hip in stage units. `char` is a user uid or a preset `p_*`; assets are `b:*` built-ins or `a_*` uploads.

**Tables** (all server-only, unchanged by the conversion): users, app_settings, feedback, characters, movies, assets.

## Recipes

- **New page:** `Pages/X/` (template with the Shell layout + Python taking `args=()`), register in router PAGES/_form
  (+ NAV), add to tools/ui/phone.js, a11y.js, design.js and a journey line in flow.js.
- **New dialog:** `Dialogs/X`, closes with `self.raise_event("x-close-alert", value=...)`; open with
  `alert(X(...), buttons=[], role="app-dialog")`. Engines reach it through a new `TL.host` entry in tl.py `setup()` and a
  forwarder in tl-ui.js.
- **New server function:** `@anvil.server.callable(require_user=True)`, `C.require_user()`, ownership check, plain dicts;
  tests in tools/testing/test_server.py (PUBLIC set for public ones).
- **New table or column:** db_schema in anvil.yaml + tests; deploy; Schema Mismatch step ("source code is correct").
- **New shape:** a row in `TL.FORMATS` (id, name, ratio, emoji, use, w in stage units, out pixels); `SHAPES` in
  server_code/Toons.py; `SHAPE_BADGES` in tl.py.
- **New part / extra / body type / starter move / premade / prop / background / sound / music:** same as before, all in
  the engines: `TL.PARTS` + draw functions in tl-rig.js; props `PROPS` in tl-props.js (ids `p_o_*` never change); scenes
  `SCENES` in tl-scenes.js (ids `b:*` never change); sounds/music in tl-audio.js. Run assets.py afterwards.
- **Studio behaviour:** tl-screens.js studio part: `startRec`/`recFrame`/`stopRec`, `change()` (undo + autosave),
  `setFormat`, `drawPanel` tabs, `drawTimeline`. `window.TL_STUDIO` = {state() incl. frame, seek, setFormat} for tests.
- **Demo cartoons:** DemoData.py (`DEMO_MOVIES`, bump `DEMO_SET`). A demo movie can set `format`.
- **Restyle:** tokens at the top of app.css come from the scratch builder used in the conversion; edit app.css directly now
  (light + dark blocks), the spinner in theme.css, `LEGAL_THEME` in startup.py.

- **Backup files:** `theme/assets/tl-backup.js` (TL.backup.make/save/read/open; format in its header); `tl.backup()` /
  `tl.open_backup()`; Home `_draw_safe` (UI.store `lastBackup`, `persistAsked`). Opening checks everything before saving.
- **Idea machine:** rows in `client_code/ideas.py` (WANTS / TWISTS; prop ids `p_o_*` from tl-props.js), the dialog
  `Dialogs/IdeaMachine`, `tl.idea_machine()`, `TL.makeIdeaMovie` (placement, captions, clips). Idea of the day = a seeded
  generator on the date (`_DayRng`, not Skulpt's random) over the premade cast only. UI.store `ideaDay`.
- **Remix:** `TL.remixMovie` (tl-ui.js) + `Pages/Watch` remix_button/remix_part; server `Theater.remix_noted` (public,
  once per session, 20/hour, never the owner) and `_remix_source` (credit line resolved at watch time). `movies.remixes`
  is read/written in try/except so the app works before the Schema Mismatch is accepted.

## 3D (2026-12-18; the user's ask: "a 3d option just like Little Hero App")

- **The user's calls:** for everyone, **off by default** (UI.store "tl3d"); shown wherever a cartoon plays (studio stage,
  Watch/Theater players, landing stage, video export); builder and animator stay 2D; camera flat-on, lining up with 2D;
  the creator picks the feel, light, air, reflections and shadows per movie *after* the 2D cartoon is made (studio 🧊 3D tab).
- **Files:** `tl-3d-boot.js` (always loaded, small: switch, looks, `TL.r3d.draw`, lazy loading via `window.TL3D_FILES` in
  head_html), `tl-3d.js` (the engine, on demand), `three-tl.js` (three r171 parts listed in `tools/3d/three-entry.js`;
  rebuild with `cd tools/3d && npm install && node bundle.mjs` only when that list changes). assets.py refreshes all ?v=.
- **The 2D drawing is the truth.** `TL.renderFrame` sorts and positions as before; with 3D on it asks `TL.r3d.draw` to
  paint background + actors, then draws paths, selection and bubbles in 2D on top. Hit boxes are the 2D ones.
  Each part is drawn by `TL.drawPart` (tl-rig.js, shared with drawChar) into its own canvas and **inflated** (distance
  from the edge -> rounded height field), so every head, hat, prop and extra works in 3D without models. Heads keep one
  texture per mouth/blink state; parts that change with time (ghost hem, flames, spinning props) redraw every frame.
- **Camera:** horizon at stage y 0, focal 1200, camera height 600: looks ~27° down at the floor (a lower camera squashed
  floor shadows into lines). Feet at stage y stand at depth `1200*600/y`, scaled so they are exactly their 2D size. The
  background is projected from the camera onto a floor (rows at the matching depth) and a wall (fold at stage y 450).
- **Premade backgrounds in pieces (2026-12-19, the user: "it should make the background 3d as well"):** `buildSet` in
  tl-3d.js replays the scene's draw function through `tracer()` (a Proxy over a 2D context that notes each fill/stroke's
  box, alpha and glow) and `planScene()` groups shapes drawn together into pieces (an op mostly inside the current piece
  joins it; full-width or huge shapes = the set). Kept flat: alpha < .9 (smoke, beams), glows (shadowBlur), crumbs, and
  anything in the floor area that is wide-and-low, has no ink outline (tiles, pitch stripes) or touches the bottom edge.
  Each piece is replayed alone into its own canvas (later opaque shapes erase it with destination-out, so it never shows
  more than the 2D picture), inflated with a bevel (`inflate(..., {bevel})`: rounded edges, flat middle) and placed at
  `depthAt(its bottom)` (standing) or just in front of the wall (floating: soft drop shadow offset by the sun). Standing
  pieces get narrowed caster copies (a wide piece turned to the sun would throw a wall-to-camera wedge) and faint short
  reflections. Pieces, parts and the shadow catcher are all `transparent` so renderOrder (the 2D order) decides cover:
  catcher -9, reflections -8.5, pieces -8.., actors 1000+. 3 scenes cached; each builds in 15-140 ms, adds ~2-4 ms a frame.
  Check all 30: `node tools/3d/shot.mjs out.png @sheet.js` with demo(id) cases; `TL.r3d.engine._debug.sceneSet(id)`.
- **Shadows:** a part is a relief facing the camera, so each actor gets invisible **caster** copies turned (about its hip
  point) to face the sun; shadows land on a see-through **shadow catcher** (ShadowMaterial) over the background, so the
  shadow slider is exactly their strength. The sun comes from the side (shadows thrown forward leave the frame).
- **Reflections:** actors rendered mirrored under the floor into a half-size texture (unlit, fading with distance below
  the feet), blurred and blended below the fold.
- **Look:** `TL.r3d.look(movie)` = movie.look3d over the light's defaults over the background's suggestion (`BY_BG`).
  Picking a light or style resets its sliders (`TL.r3d.pick`). Video export: `TL.exportVideo(..., look '2d'|'3d')`;
  the Export dialog offers both. `TL.movieThumb` (saved) and small posters always 2D (`flat`).
- **Looking at it:** `node tools/3d/shot.mjs out.png "sheet([{title:'x', movie: demo('b:park', {light:'golden'}), three: true}])"`
  (real GPU, no server; `tools/3d/preview.html` has `demo()` and `sheet()`; `TL.r3d.engine._debug` for probing).
  In the app: `GL=1 python -I tools/ui_test.py --only flow.js` runs flow.js's 3D section with WebGL (without GL it checks
  the "no WebGL 2" message).

## Scenes, theatre, class tools (New Dawn, 2026-12)
- Movie document: scene 1 is the document itself, the others are in `movie.more`; `movie.song` = whole-movie music. Walk every
  scene with `TL.movieScenes(doc)` (Python: `Toons.scenes_of`), length = `TL.movieLength`. Never read `movie.actors` alone when
  collecting characters or uploads. A one-scene movie is exactly the old format, so old movies draw pixel for pixel the same.
- Backups are v2 only when a movie has scenes or a song; v1 files open for good.
- `tl-theatre.js` uses the app's own three.js bundle through nd-stage.js. New three.js classes: add to `tools/3d/three-entry.js`,
  then `node tools/3d/bundle.mjs`. Preview without the app: `tools/3d/theatre.html`. Reduced motion: still scenes, arrows step.
- Starters: `Starters.clean()` is a list of what may travel to a child. Keep it an allow-list; never pass on text or uploads.
- Money is never mentioned in the studio, Home, landing or Theater: only on `#grownups` and `#profile`, and only with a key set.

## Gotchas

- Guests: everything goes through `TL.store`; never call the toon server functions from a page for data guests also have.
- Ids are made in the browser (`TL.uid`); premade ids (`p_*`, `p_o_*`, `b:*`) are referenced by saved movies: never rename.
- `anvil.server.get_api_origin()` already ends in `/_/api`: media URLs are `UI.apiOrigin + '/media?k=KEY'`.
- Anvil components inside the engine markup: none. Engine markup uses the old classes (`.ui-btn`, `.tl-chip`...), styled by app.css.
- Engine screens redraw their own DOM: Python keeps no references into it.
- App Server 1.18 (local tests) vs hosted Anvil: see template-forms gotchas; test the branch link before merging.
- Test messages printed by ui_test.py must be ASCII.
- Accounts are 16+ (legal kit) even though the design is for ~12-year-olds: kids play as guests.

## Privacy & Terms (legal kit)

From `APP_MAKER/legal-kit`: change `apps/toonyloony.json`, then `python -I build.py toonyloony && python -I install.py toonyloony`
(after the merge, when apps.json points at this folder; before that: `install.APPS['toonyloony'] = ('toonyloony-forms',
'git'); install.install('toonyloony', False)`), then `python tools/assets.py`. Sign-up keeps the tick box (Pages/Auth).
Feedback = Prepsto only ("Submit feedback", code ptkszwg).
