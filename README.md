# ToonyLoony

A cartoon-making studio for young creators (designed for about 12-year-olds, in a chunky Roblox-style look). You build
characters from a catalogue of parts, teach them moves with joints, sticks and keyframes, then place them on a stage,
**hold a character and drag it around to record its movement** while everyone else replays theirs, and add voices,
sounds, music and speech bubbles. Works without an account (everything stays in the browser); a free account (16+)
saves toons in the cloud and lets you share a watch link. Movies come in four canvas shapes: **Wide 16:9** (YouTube),
**Reel 9:16** (Reels, TikTok, Shorts), **Square 1:1** (Instagram posts) and **Portrait 4:5** (the Instagram feed).
Built on [Anvil](https://anvil.works) as native Anvil Forms (Python Forms with HTML templates; the drawing, audio and
editor engines are JavaScript).

- **App repo:** github.com/arkulinskis/toonyloony (branch `master`). Anvil pulls `master`.
- **Live:** https://toonyloony.com (custom domain; Anvil address https://toonyloony.anvil.app)

## What it does

**For everyone (guests too, saved in the browser's IndexedDB):**
- **Landing** (`#landing`): the pitch, a live mini stage that films itself, how it works, features, FAQ for kids and parents.
- **My toons** (`#home`): new movie (shape, name, place, actors) / new character, your movies and cast, the sticker book (8 achievements), picks from the Theater.
  Guests see a note that their toons live on this device; members who made toons as a guest on that device can move them in.
- **Stories in scenes** (studio, `tl-reel.js`): up to 12 scenes in one movie on a storyboard strip, title and end cards (cast named by
  themselves), five cuts (straight, circle, curtain, fade, stripes), a question for each part of the story, whole-movie music and
  playback. New movie asks "How long is your story?" (one scene, 3, 5); the Idea machine films in 3 scenes or 1.
- **Camera moves** (Story tab): closer and closer, further away, follow an actor, shake. Shown while playing and in videos; old movies
  have none and look the same. **Posters** (movie menu): a 1200 x 1600 PNG with the title and the cast.
- **Toony talk** (speech bubbles): a typed line spoken in a made-up cartoon voice (kid, squeaky, deep, robot, alien), with lip-sync,
  also in the saved video. Made in the browser: no microphone, no speech service, the text goes nowhere.
- **Toy theatre** (`Components/Theatre`, `tl-theatre.js`): a 3D stage of blocks that plays a movie with paper puppets. Landing: our
  example "The Last Slice" ("Take it apart" copies it into your studio). Watch pages: "In the toy theatre". Home: your newest movie.
- **This week's challenge** (Home): a title, a place, a prop and goals that tick themselves; worked out from the date, nothing counted.
- **For grown-ups and teachers** (`#grownups`, linked from the footer and account pages only): class **story starters** (a
  half-built stage behind a link `#starter/<key>`; `server_code/Starters.py` keeps premade actors, places and fixed goals only, no
  words, names or uploads), a **film show** (many .toony files as one programme or one video, never uploaded) and printed
  storyboard sheets (`tl-class.js`). Lifetime access ($19 once, off until a Stripe key is set) adds starters 2 to 40 and shows
  with more than 3 films. The studio and everything a child makes stay free.
- **Classes without accounts** (`#classes`, `#class/<key>` for the teacher, `#join` and `#myclass` for children; `server_code/ClassRoom.py`,
  `tl-room.js`): the teacher (16+, signed in) opens a class for 7, 14 or 30 days, children come in with an 8-character code and a first name
  or an animal name, work in groups, hand in films. Teacher: watch, show to the class, groups, close the door, take a child out, one zip, erase.
  Recorded voices and own pictures stay on the children's devices unless the teacher switches them on. Expired classes are refused at once and
  deleted when somebody next opens the app (no background job).
- **School privacy page** (`#school-privacy`, `/fr`; text in `school_facts.py`, tested against the schema and code by
  `tools/testing/test_school_page.py`) and **Lesson in four parts** (`#lesson`, `/fr`; `lesson_text.py`): both print.
- **Class premiere** (`#premiere/<key>`): poster, tickets and the films the teacher picked; the link stops after 1, 3 or 7 days or at once,
  no names unless switched on, noindex.
- **Draw it on paper** (`#paper`, `tl-paper.js`): a photo of a drawing is cut out on the device, joints placed by hand, saved as a character.
- **Two of us** (Story tab: one moves, one is the voice, same device) and **films passed between two tablets** of the same class group.
- **Undo and the bin**: big Undo that survives a reload; deleted movies, characters and scenes wait 30 days in the bin (this browser).
- **Part two** (movie menu, Story tab): a new movie with the same cast, look and music. **Helper** (`tl-helper.js`): mimes the next step when
  nothing happened for 14 seconds; one tap switches it off. **Three cards** in the Idea machine, also to print (EN + FR).
- **Class pack** ($49 once, `ClassPack.py`): 8 classes of 40 instead of 1 class of 12; prices only on `#grownups` and only with a Stripe key.
- **Backup files (.toony):** Home's "💾 Keep your toons safe" card (**Save a backup** = everything, **Open a file**) and
  the movie menu's **📦 Save as a file** (one movie, its own characters and uploads). For guests the card says how many
  movies live only in this browser and the last backup, and turns yellow after a week without one. Opening adds copies
  and never overwrites (taken ids get new ones). The first backup asks the browser for persistent storage. No server change.
- **Idea machine** (Home hero "🎲 Idea machine", New movie "🎲 Give me an idea"): four reels, WHO (hero + sidekick),
  WHERE, WANTS, BUT..., each with a lock; Spin shuffles the unlocked ones; the first open each day shows the ⭐ Idea of the
  day (the same for everyone). "Make this movie" opens the studio with the actors, the wanted prop (and the twist's), three
  story captions at 0.5 / 7 / 15 s, a drum roll into the twist and a 20 s length (`client_code/ideas.py`, `TL.makeIdeaMovie`).
- **Cast** (`#cast`): your characters, the premade cast (27: Blox, Pixel, Sir Clank, Noodle, Biscuit, Captain Beaky, Zorp,
  Wiggles, Ninja Kai, Astro Ava, Cowboy Tex, Boo, Rex, Prince Hoppy, Pumpkin Jack, Bjorn, Bamboo, Rusty, Squeak, Chef Pepper,
  DJ Beats, Mr Bones, Coco, Rosie, Flash, Pip, Bun Bun) and the **props** (37 stage objects: ball, beach ball, box, present,
  treasure chest, trees, bush, rock, flower pot, car, rocket, sailboat, skateboard, cake, pizza, apple, campfire, table, chair,
  street lamp, arrow sign, house, snowman, jack-o'-lantern, trophy, toy bricks, drum, magic portal, UFO, cloud, sun, moon,
  star, heart, balloons, rainbow). Premade characters and props can be used directly in movies or copied ("Make it mine";
  a copied prop can be recoloured and resized).
- **Character builder** (`#build/<id>`): 12 body types (hero, stickman, robot, birdy, monster, pup, kitty, caterpillar,
  ghost, dino, froggy, bunny) on 3 rigs (biped, four legs, caterpillar). Tabs: head (18), face (15 eyes, 13 mouths), hair &
  hats (25), body (14), arms & legs (6/6 styles, incl. no legs), hands & feet, extras (tail, wings, cape, sword, wand, balloon,
  shield, backpack, jetpack, guitar, umbrella, hammer, flag, torch, ice cream, microphone, scarf, bug net: each is an
  extra stick on the rig), 6 colour slots × 24 colours + any colour, sizes (height, chunky, head, arms, legs), "Surprise me".
  Props open in the same builder with just colours (main + second) and size.
  Live animated preview; tap a body part to open its tab. Autosaves.
- **Moves / animator** (`#animate/<id>/<animId>`): each character's library of moves (15 starter moves for bipeds:
  idle, walk, run, sneak, jump, wave, talk, dance, cheer, sit, dizzy, kick, flap, fly, spin; 7 for four-legged, 5 for the
  caterpillar). Keyframe editor: drag joint dots to bend (FK), drag the square to move the body, tilt slider, frame strip with
  ◆ keys, onion skin, copy/paste/mirror/reset pose, frames count, speed (fps), loop, play. New / rename / copy / delete moves,
  bring back starter moves. Keyboard: space, arrows, K.
- **Canvas shapes:** Wide 16:9, Reel 9:16, Square 1:1, Portrait 4:5. Picked in the New movie dialog (the last choice is
  remembered) and changeable any time in the studio (the shape button in the top bar, or Scene → Canvas shape). The stage
  stays 1280×720 units and the shape is a camera frame over it, so every background, prop and old movie works in every
  shape; a **Camera** slider slides a narrow frame left or right over the place. Switching to a narrower shape offers to
  **squeeze everyone in** (actors' places and paths move into the frame; Undo puts them back). Bubbles and captions stay
  inside the frame, uploaded pictures fill it. Videos come out at 1280×720, 720×1280, 1080×1080 or 864×1080; the Make a
  video dialog can also crop a movie to another shape. Tiles, Theater cards and Admin show a 📱 Reel / 🟨 Square / 🖼️ Portrait badge.
- **Studio** (`#studio/<id>`): the stage (in the movie's shape, over 1280×720 stage units) and the **hold-to-record** mechanic: tap an actor to pick it
  and choose the move + speed for its next take; press and hold it (or start dragging) and the clock runs, others replay, sounds
  play; let go to stop. Recording over part of an old take replaces just that part. Facing follows the movement (or fixed),
  idle move when standing still, size, layering, 🐢 slow-mo recording, ✋ move mode (moves an actor's whole path).
  Timeline: rows per actor (takes), bubbles, voices, sounds, music; click to select, drag clips/bubbles to move them, click
  the ruler to scrub. Panel tabs: Actor, Cast (add actors and props: props are held and recorded like actors, with their own
  moves: still, bounce, spin, roll, wobble, float, shake; flying ones start in the sky), Scene (30 drawn backgrounds, colours, your pictures; movie
  length up to 2 min; depth by height), Sounds (22 sound effects, 8 music loops, voices, your uploads), Bubbles (say, think,
  shout, caption). **Voices**: record while the movie plays (muted), pick who's talking (their mouth follows the loudness),
  effects normal / giant / chipmunk / tiny / robot / echo. Bubbles also flap the mouth. Undo/redo, autosave with thumbnail,
  **download a video** (MP4 or WebM, recorded in the browser, in the movie's shape or cropped to another), **share** (members).
- **3D** (2026-12-18, off by default): one switch, remembered in this browser (account menu "Cartoons 2D / 🧊 3D", the studio's
  **🧊 3D** tab, or the **3D** button on every player) shows cartoons in 3D: the studio stage, Watch and Theater players and
  the landing stage. Same moves, same places: every part, prop and background is the 2D drawing turned 3D (parts are
  "inflated"; a premade background is cut into its trees, houses, clouds and hills, each puffed up and standing at its own
  depth with its own shadow, while sky, ground, paths and floors stay painted on a floor and a wall; uploaded pictures and
  plain colours stay flat), with real light, shadows, reflections and fog. The
  creator sets each movie's **3D look** in the studio's 3D tab once the 2D cartoon is made: **feel** (Toy plastic, Soft clay,
  Candy gloss, Cartoon shading, Paper cut-out + puffiness), **light** (Studio, Sunny day, Golden hour, Moonlight, Spooky,
  Party + sun direction, sun height, brightness, warm/cool), **in the air** (dust, snow, rain, fireflies, bubbles, leaves,
  confetti + amount, fog and haze), **floor reflections**, **shadow strength and softness**. Each background suggests a look
  until the creator picks. Saved with the movie (`movie.look3d`), so viewers with 3D on see it as the creator set it.
  **Make a video** offers 🎨 2D or 🧊 3D. Saved thumbnails and small posters stay 2D. No WebGL 2 = 2D, with a note.
- **Library** (`#library/<tab>`): premade sounds, music and places; your uploads (sounds, music, voices, pictures):
  listen, upload, record a voice, rename, delete.
- **Theater** (`#theater`): featured cartoons (admin-picked) and your shared ones. **Watch** (`#watch/<key>`): the player
  in the movie's own shape (play, scrub, full screen), copy link, report, "make your own", and **🔁 Remix it** (not on
  your own): a copy in your studio, "Remix of ...", with the maker's characters copied but never their uploaded voices,
  sounds or pictures. A remix's Watch page shows "🔁 Remix of <name> by <maker>" (linked while the original is shared);
  the original shows "🔁 N remixes" (optional `movies.remixes` column, `remix_noted`).

**For members (16+):** everything above saved in their account, share links, moving guest toons in.

**For admins** (`#admin`; your admin email (App Secret `admin_emails`) becomes an admin on first sign-in):
- **Overview:** people, movies, characters, shared movies, uploads, feedback.
- **Toons:** every shared movie: watch, feature in the Theater / un-feature, stop sharing.
- **Feedback inbox:** New / Read / Done, private notes. Toon reports arrive here ("Report about the cartoon ...").
- **Users:** search, make admin, disable an account.
- **Demo data:** 4 fictional creators and 15 featured cartoons (made of the premade cast, props, scenes and sounds); remove or reload. New cartoons reach a site that already has the demo by themselves (`DEMO_SET` top-up).

## Setting it up in Anvil (once)

1. In the Anvil editor: **Create app → Clone from GitHub**, and paste `https://github.com/arkulinskis/toonyloony`.
2. **Users** service: email + password and "Continue with Google", sign-up allowed (already set in `anvil.yaml`; check it).
3. Open the app in the editor. If it shows a **Schema Mismatch** alert, choose **"The schema of the source code is correct"** so Anvil creates the tables.
4. **Run** it and sign up with **your admin email** (App Secret `admin_emails`) straight away (that account becomes the admin).
5. **Publish** (Publish → public URL, or your own domain).

<!-- libraries:start -->
## Libraries and outside services

What this project uses besides its own code. Generated by `APP_MAKER/tools/libraries.py`; to change it, edit `APP_MAKER/libraries/catalog.py` and re-run the script.

| Name | How it gets in | Used here for |
|---|---|---|
| [three.js](https://threejs.org) | Copied into the app | the 3D option (off by default): cartoons with light, shadows, reflections and fog; only the parts it uses (three-tl.js, r171) |
| [YouTube embeds](https://developers.google.com/youtube/player_parameters) | Outside web service | Plays a YouTube video inside the page (the privacy-friendlier youtube-nocookie address). |
| [Google Fonts](https://fonts.google.com) | Copied into the app | Lilita One, Nunito |

**Built into the browser:** Canvas 2D, WebGL, Web Audio API, Camera, microphone and screen, MediaRecorder, Vibration, localStorage, Clipboard, File downloads (Blob), Fullscreen, IndexedDB, Storage API, Web Animations.

**Anvil platform:** Anvil, Anvil Data Tables, Anvil JS bridge (anvil.js), Anvil Secrets, Anvil Users, Anvil Email, Anvil Google service, Anvil HTTP, Anvil timezones (anvil.tz).

**Build and test tools (not shipped):** axe-core, Node.js, Headless Chrome (DevTools Protocol), PyYAML, esbuild.

<!-- libraries:end -->

## Working on it

See `.claude/skills/toonyloony/SKILL.md`. In short:

```
python tools/check.py                 # Anvil's validator, JS syntax, asset hashes, server tests, design check -> ALL CHECKS PASSED
python -I tools/ui_test.py            # the app in the Anvil App Server (Docker) + headless Chrome -> ALL UI TESTS PASSED
python -I tools/ui_test.py --shots D  # screenshots of every page (desktop + phone, light + dark)
git push origin master                # deploy: Anvil pulls master
```

## Project layout

```
client_code/   startup.py, router.py (pages + addresses), state.py, auth.py, tl.py (the bridge to the JS engines), legal.py
               Layouts/Shell, Pages/ (Landing, Home, Cast, Build, Animate, Studio, Library, Theater, Watch, Auth, Profile, Admin)
               Components/ (Screen = an editor engine, Player), Items/ (tiles, cards, pickers), Dialogs/ (New movie, Export, Voice ...)
server_code/   common.py, Accounts.py, Feedback.py, Admin.py, DemoData.py, legal_server.py, Toons.py, Assets.py, Theater.py, seo_routes.py
theme/assets/  app.css (tokens, design kit, every page, the role layer), icons.css, app-kit.js, tl-kit.js (UI helpers for the engines),
               tl-core/rig/props/scenes/audio/movie/ui/show/screens.js (the ToonyLoony engines), icon.svg + PNG icons, theme.css (spinner)
tools/         check.py, assets.py, build_icons.py, make_icons.py, ui_test.py + ui/ (flow, phone, admin, a11y, design), live/drive.mjs, testing/
```
