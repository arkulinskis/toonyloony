"""Class story starters: a grown-up's (16+ account) half-built stage that a student finishes from a link (#starter/KEY).

What travels is deliberately small, because children open these links:
  - no words: titles, speech, the movie's name and the characters' names stay behind (nobody writes to a child here);
  - no uploads and no drawings: only premade characters, places and music; anything else becomes a premade stand-in;
  - goals come from a fixed list (GOALS, the browser's TL.MISSIONS), never typed in;
  - opening one stores nothing about the student: their copy lives in their own browser, and we only count openings.
clean() builds the stored document from a list of allowed keys, so nothing else can slip in from a changed browser.

Free: 1 starter per account. Lifetime access (lifetime_config.py): MAX_STARTERS. Opening a starter is always free.
The `starters` table arrives with this version: until the Schema Mismatch is accepted every call says so kindly."""
import re

import anvil.server
from anvil.tables import app_tables
import anvil.tables as tables

from . import common as C
from . import Lifetime, Toons

GOALS = ("scenes", "title", "end", "two", "say", "voice", "sound", "music", "own", "prop", "places", "cuts")
MAX_GOALS = 4
FREE_STARTERS, MAX_STARTERS = 1, 40
MAX_ACTORS = 12
PRESET = re.compile(r"^p_[a-z0-9_]{1,30}$")
PLACE = re.compile(r"^(b:[a-z0-9_]{1,30}|c:#[0-9a-fA-F]{3,8})$")
BUILTIN = re.compile(r"^b:[a-z0-9_]{1,30}$")
WORD = re.compile(r"^[a-z0-9_]{1,24}$")
NOT_YET = "Story starters aren't switched on yet. Please come back in a day or two."


def _table():
    """The starters table, or None while the database doesn't have it yet."""
    try:
        return app_tables.starters
    except AttributeError:
        return None


def _num(v, low, high, default):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v:
        return default
    return round(max(low, min(high, v)), 2)


def _like(v, pattern, default=None):
    return v if isinstance(v, str) and pattern.match(v) else default


def _scene(s):
    actors = []
    for a in Toons._items(s, "actors")[:MAX_ACTORS]:
        actors.append({"char": _like(a.get("char"), PRESET, "p_blox"), "x": _num(a.get("x"), -400, 1700, 640),
                       "y": _num(a.get("y"), -400, 1100, 560), "s": _num(a.get("s"), .2, 5, 1.3), "flip": bool(a.get("flip"))})
    out = {"dur": _num(s.get("dur"), 1, 120, 8), "bg": _like(s.get("bg"), PLACE, "b:park"), "depth": bool(s.get("depth", True)),
           "actors": actors}
    for k in ("cut", "beat"):
        v = _like(s.get(k), WORD)
        if v:
            out[k] = v
    if isinstance(s.get("title"), dict):
        out["title"] = {"style": _like(s["title"].get("style"), WORD, "big")}
    return out


def clean(doc, goals):
    """The document a starter keeps: see the top of this file."""
    scenes = Toons.scenes_of(doc)[:Toons.MAX_SCENES]
    song = doc.get("song") if isinstance(doc.get("song"), dict) else {}
    goals = [g for g in GOALS if isinstance(goals, list) and g in goals][:MAX_GOALS]
    return {"format": Toons.shape_of(doc), "scenes": [_scene(s) for s in scenes], "goals": goals,
            "song": _like(song.get("asset"), BUILTIN)}


def _out(r):
    d = r["data"] or {}
    return {"key": r["key"], "goals": d.get("goals") or [], "scenes": len(d.get("scenes") or []), "opens": r["opens"] or 0,
            "created": C.iso(r["created"]), "data": d}


def _limit(me):
    return MAX_STARTERS if Lifetime.unlocked(me) else FREE_STARTERS


@anvil.server.callable(require_user=True)
def starter_list():
    me, t = C.require_user(), _table()
    if t is None:
        return {"ready": False, "items": [], "limit": 0}
    return {"ready": True, "items": [_out(r) for r in t.search(tables.order_by("created", ascending=False), owner=me)],
            "limit": _limit(me)}


@anvil.server.callable(require_user=True)
def starter_create(uid, goals):
    """Make a starter from one of your own saved movies."""
    me, t = C.require_user(), _table()
    if t is None:
        return C.fail(NOT_YET)
    m = Toons._mine(app_tables.movies, me, uid)
    if m is None:
        return C.fail("Pick one of your movies first.")
    have, limit = len(t.search(owner=me)), _limit(me)
    if have >= limit:
        return C.fail(Lifetime.LOCKED_MESSAGE if limit < MAX_STARTERS else
                      "You have %d story starters, the most you can keep. Delete one first." % have)
    if C.rate_limited("starter", 30, 3600):
        return C.fail("That's a lot of story starters this hour. Please try again later.")
    data = clean(m["data"] or {}, goals)
    if not any(s["actors"] for s in data["scenes"]):
        return C.fail("Put at least one actor on the stage of that movie first.")
    r = t.add_row(owner=me, key=C.token(10), data=data, opens=0, created=C.now())
    return C.ok(starter=_out(r))


@anvil.server.callable(require_user=True)
def starter_delete(key):
    me, t = C.require_user(), _table()
    r = t.get(owner=me, key=key) if t is not None and isinstance(key, str) else None
    if r is not None:
        r.delete()
    return C.ok()


@anvil.server.callable
def starter_get(key):
    """For the student: the stage and the goals. Says nothing about who made it, and never asks for payment."""
    t = _table()
    if t is None:
        return C.fail(NOT_YET)
    ok = isinstance(key, str) and 4 <= len(key) <= 40 and key.replace("-", "").replace("_", "").isalnum()
    r = t.get(key=key) if ok else None
    if r is None:
        return C.fail("This story starter isn't here any more. Ask the person who gave you the link.")
    seen = anvil.server.session.get("starters") or []
    if key not in seen:
        r["opens"] = (r["opens"] or 0) + 1
        getattr(anvil.server, "session")["starters"] = (seen + [key])[-100:]
    return C.ok(data=r["data"] or {})
