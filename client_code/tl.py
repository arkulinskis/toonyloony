"""ToonyLoony's JavaScript engines (theme/assets/tl-*.js, window.TL) seen from Python.

The engines draw characters, scenes and movies, keep guests' toons in the browser (TL.store: IndexedDB for guests,
server calls for members), play audio and run the three editors. Python reaches them only through this module:

    tl.setup()              once at start-up: the server bridge (UI.api in the engines) and TL.host (the dialogs)
    tl.TL                   window.TL itself (TL.store.home(), TL.PRESETS ...): a JS promise returned to Python is
                            already awaited, so `tl.TL.store.chars()` gives the list
    tl.py_value(x)          a JS object/array as plain Python dicts/lists (for RepeatingPanel items)
    tl.js_value(x)          a Python dict/list as a real JS object (to hand to the engines)
    tl.FORMATS              the canvas shapes (Wide 16:9, Reel 9:16, Square 1:1, Portrait 4:5) as dicts
"""
import json

import anvil
import anvil.js
from anvil import alert, confirm
import anvil.server
from anvil.js import window

from . import router, state

TL = window.TL
UI = window.UI
NULL = anvil.js.call(window.Function("return null"))  # "no JS object yet", typed for the validator


def py_value(x):
    """JS -> plain Python (dicts, lists, str, numbers). None stays None."""
    if x is None:
        return None
    return json.loads(window.JSON.stringify(x))


def js_value(x):
    """Python -> a real JS object (not a proxy of a Python dict)."""
    return window.JSON.parse(json.dumps(x))


def plain(x):
    """A copy of Python data (texts from another module): plain dicts and lists the validator doesn't count the types of."""
    return json.loads(json.dumps(x))


def formats():
    return py_value(TL.FORMATS)


# ---------------------------------------------------------------- server calls for the engines (UI.api, UI.upload)
def _bridge(kind, payload_json):
    """Called from JS. Always returns a JSON string: {"result": ...} or {"error": ...}."""
    p = json.loads(payload_json) if payload_json else {}
    try:
        if kind == "call":
            call = anvil.server.call_s if p.get("quiet") else anvil.server.call
            return json.dumps({"result": call(p["fn"], *(p.get("args") or []))})
        if kind == "upload":
            # UI.upload(fn, blob, ...): the browser File/Blob becomes Anvil Media (no JSON copy of the bytes)
            media = anvil.js.to_media(UI._file)
            return json.dumps({"result": anvil.server.call(p["fn"], media, *(p.get("args") or []))})
        return json.dumps({"error": "Unknown request: %s" % kind})
    except Exception as e:
        kind_of = type(e).__name__  # (some of Anvil's exception classes aren't in the validator's stubs)
        if kind_of == "SessionExpiredError":
            return json.dumps({"error": "Your session expired. Reload the page and sign in again.", "reload": True})
        if kind_of == "AppOfflineError":
            return json.dumps({"error": "You seem to be offline. Check your connection and try again."})
        if kind_of == "PermissionDenied":
            return json.dumps({"error": str(e) or "You don't have access to that.", "denied": True})
        print("bridge %s %s failed: %r" % (kind, p.get("fn", ""), e))
        return json.dumps({"error": "Something went wrong. Please try again.", "detail": repr(e)[:300]})


# ---------------------------------------------------------------- TL.host: what the engines ask Python to show
def _toast(message, kind=""):
    state.toast(message, kind or None)


def _confirm(options_json):
    o = json.loads(options_json or "{}")
    return bool(confirm(o.get("text") or "", title=o.get("title") or "Are you sure?",
                        buttons=[(o.get("cancel") or "Cancel", False), (o.get("ok") or "OK", True)], role="app-dialog"))


def ask_name(title, value="", ok="Save"):
    from .Dialogs.AskName import AskName
    return alert(AskName(title=title, value=value, ok=ok), buttons=[], role="app-dialog", dismissible=True)


def pick_starter():
    from .Dialogs.PickStarter import PickStarter
    return alert(PickStarter(), buttons=[], large=True, role="app-dialog", dismissible=True)


def new_movie():
    """The New movie dialog. Opens the studio with the saved movie; returns its id (or None)."""
    from .Dialogs.NewMovie import NewMovie
    movie_id = alert(NewMovie(), buttons=[], large=True, role="app-dialog", dismissible=True)
    if movie_id == "idea":  # "Give me an idea" in the dialog
        return idea_machine()
    if movie_id:
        router.go("studio", movie_id)
    return movie_id


def idea_machine():
    """The Idea machine: spin a story, then film it (TL.makeIdeaMovie) and open the studio. Returns the movie id or None."""
    from .Dialogs.IdeaMachine import IdeaMachine
    dlg = IdeaMachine()
    idea = alert(dlg, buttons=[], large=True, role="app-dialog", dismissible=True)
    if not idea:
        return None
    shape = state.store_get("lastShape", "wide")
    movie_id = attempt(lambda: TL.makeIdeaMovie(js_value(idea), shape, dlg.my_chars))
    if not movie_id:
        return None
    state.toast("Your story is ready! Hold an actor and drag to film. 🎬", "ok")
    router.go("studio", str(movie_id))
    return str(movie_id)


# ---------------------------------------------------------------- backup files (.toony, tl-backup.js)
ASSET_WORDS = (("bg", "picture"), ("voice", "voice"), ("sound", "sound"), ("music", "music loop"))


def _counts_text(c):
    parts = [state.plural(int(c.get("movies") or 0), "movie"), state.plural(int(c.get("chars") or 0), "character")]
    parts = [p for p in parts if not p.startswith("0 ")]
    parts += [state.plural(int(c.get(k) or 0), word) for k, word in ASSET_WORDS if c.get(k)]
    return ", ".join(parts)


def backup(movie_id=None):
    """Save everything (or one movie with its own characters and uploads) as a .toony file. Returns True when saved."""
    state.toast("Packing your toons into a file...")
    r = attempt(lambda: TL.backup.save(js_value({"movie": movie_id} if movie_id else {})))
    if r is None:
        return False
    c = py_value(r.counts) or {}
    msg = "Saved %s (%s MB). Keep the file somewhere safe: a USB stick, your email or a cloud drive." % (
        _counts_text(c) or "your toons", r.mb)
    if r.skipped:
        msg += " %s couldn't be packed." % state.plural(int(r.skipped), "file")
    state.toast(msg, "ok")
    return True


def open_backup():
    """Pick a .toony file and add everything in it (never overwriting). Returns the counts dict, or None."""
    f = TL.chooseFile(".toony,application/json,.json")
    if not f:
        return None
    state.toast("Opening your backup...")
    r = attempt(lambda: TL.backup.open(f))
    if r is None:
        return None
    c = py_value(r) or {}
    text = _counts_text(c)
    if text:
        msg = "Opened " + text + "!"
        if c.get("failed"):
            msg += " %s couldn't be added: %s" % (state.plural(int(c["failed"]), "thing"), c.get("error") or "")
        state.toast(msg, "ok")
        TL.confetti()
    else:
        state.toast("Nothing could be opened from that file. " + (c.get("error") or ""), "error")
    return c


def open_bin():
    """The bin (deleted characters, movies, scenes). True when something came back."""
    from .Dialogs.Bin import Bin
    return bool(alert(Bin(), buttons=[], role="app-dialog", dismissible=False))


def sequel(movie_id):
    """Part two of a movie, opened in the studio."""
    new_id = attempt(lambda: TL.makeSequel(movie_id))
    if new_id:
        state.toast("🍿 Part two! Everybody is here again.", "ok")
        router.go("studio", str(new_id))


def create_character():
    """Pick a body type, save the new character, open the builder (TL.createCharacter does the work)."""
    TL.createCharacter()


def voice(opts=None):
    from .Dialogs.Voice import Voice
    return alert(Voice(opts=opts), buttons=[], role="app-dialog", dismissible=False)


def share(movie_id, state_json=""):
    if not state.me():
        if confirm("Your movie lives on this device. A grown-up (16 or older) can make a free account to keep your "
                   "toons safe and get a link to share them.", title="Sharing needs an account",
                   buttons=[("Not now", False), ("Make an account", True)], role="app-dialog"):
            router.go("auth", "signup")
        return None
    from .Dialogs.Share import Share
    alert(Share(movie_id=movie_id, share_state=json.loads(state_json) if state_json else None),
          buttons=[], role="app-dialog", dismissible=True)
    return None


def export_video(movie, chars):
    from .Dialogs.Export import Export
    alert(Export(movie=movie, chars=chars), buttons=[], large=True, role="app-dialog", dismissible=False)
    return None


# ---------------------------------------------------------------- films of a class (ClassRoom.py, tl-room.js)
def media_blob(media):
    """A file the server sent (Anvil Media) as a browser Blob. Files from a table have an address: fetch that."""
    url = getattr(media, "url", None)
    return TL.fetchBlob(url) if url else TL.blobOf(media.get_bytes())


def class_film(fn, *args):
    """Fetch one film with a server function that returns Media or None: a Blob, or None (and says so)."""
    media = attempt(lambda: anvil.server.call(fn, *args))
    if media is None:
        state.toast("That film isn't here any more.", "error")
        return None
    return attempt(lambda: media_blob(media))


def watch_film(blob, title, note=""):
    """Watch a film of the class in a dialog. Nothing is saved."""
    f = attempt(lambda: TL.room.open(blob)) if blob is not None else None
    if f is not None:
        from .Dialogs.WatchFilm import WatchFilm
        alert(WatchFilm(film=f, title=title, note=note), buttons=[], large=True, role="app-dialog", dismissible=True)


def send_film(movie_id, room, fn, *args):
    """Pack one of your films by the rules of the class and send it: the server's reply, or None."""
    p = attempt(lambda: TL.room.pack(movie_id, js_value({"voices": room["voices"], "pictures": room["pictures"]})))
    if p is None:
        return None
    left = []
    if p.left.voices:
        left.append(state.plural(int(p.left.voices), "recording"))
    if p.left.pictures:
        left.append(state.plural(int(p.left.pictures), "own picture"))
    if left:
        one = int(p.left.voices or 0) + int(p.left.pictures or 0) == 1
        state.toast("%s %s on this device. Everything else goes along." % (" and ".join(left), "stays" if one else "stay"))
    media = anvil.js.to_media(p.blob)
    return state.call(fn, media, *[p.thumb if a == "THUMB" else a for a in args])


CARD_WORDS = {"en": ["Who?", "Where?", "What goes wrong?"], "fr": ["Qui ?", "Où ?", "Qu'est-ce qui tourne mal ?"]}


def print_cards(lang="en"):
    """The Idea machine's reels as 36 cards to cut out: who, where and what goes wrong."""
    from . import ideas
    cards = [{"kind": 0, "text": str(c.name), "pic": char_thumb(c)} for c in list(TL.PRESET_LIST)[:12]]
    for s in py_value(TL.SCENES)[:12]:
        cards.append({"kind": 1, "text": ideas.PLACES_FR.get(s["id"], s["name"]) if lang == "fr" else s["name"], "pic": str(TL.bgPic(s["id"], 320, 180))})
    for i in ideas.CARD_TWISTS:
        words = ideas.TWISTS_FR[i] if lang == "fr" else ideas.TWISTS[i][0]
        cards.append({"kind": 2, "text": words[0].upper() + words[1:], "emoji": ideas.TWISTS[i][1]})
    TL.printCards(js_value(cards), js_value(CARD_WORDS[lang]), lang)


def _go(target_hash):
    router.show()


def setup():
    window.TL_BRIDGE = _bridge
    try:
        UI.apiOrigin = anvil.server.get_api_origin()  # ends in /_/api; media URLs add /media?k=KEY
    except Exception:
        UI.apiOrigin = window.location.origin + "/_/api"
    TL.host = js_value({})
    for name, fn in (("toast", _toast), ("confirm", _confirm), ("ask_name", ask_name), ("pick_starter", pick_starter),
                     ("new_movie", new_movie), ("voice", voice), ("share", share), ("export_video", export_video),
                     ("go", _go)):
        TL.host[name] = fn


def store_flag(key, value=None):
    """The little achievement flags the sticker book reads (same storage as the engines: TL.store_flag)."""
    if value is None:
        return bool(TL.store_flag(key))
    return bool(TL.store_flag(key, True))


def fmt_time(seconds):
    return str(TL.fmtTime(seconds or 0))


SHAPE_BADGES = {"reel": "📱 Reel", "square": "🟨 Square", "portrait": "🖼️ Portrait"}


def shape_badge(fmt):
    """'📱 Reel' for a movie in a tall or square shape, '' for the usual wide one."""
    return SHAPE_BADGES.get(fmt or "", "")


def poster(data, dur=None):
    """A JPEG data URL still of a movie (for cards without a thumbnail), or ''."""
    if not data:
        return ""
    try:
        t = min(3, (dur or 9) / 3)
        return str(TL.movieCanvas(js_value(data), js_value({}), t, 320, 180).toDataURL("image/jpeg", 0.72))
    except Exception as e:
        print("poster failed: %r" % e)
        return ""


def char_thumb(ch):
    """The picture of a character (a JS character object or a preset id)."""
    if isinstance(ch, str):
        ch = TL.PRESETS[ch]
    return str(TL.thumbOf(ch) or "")


def attempt(fn, default=None):
    """Run an engine call that may reject (a server {"ok": False}, a full device): show the message, return default."""
    try:
        return fn()
    except Exception as e:
        msg = str(getattr(e, "message", "") or e) or "That didn't work."
        state.toast(msg.replace("Error: ", ""), "error")
        return default
