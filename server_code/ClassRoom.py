"""Classroom without accounts: a teacher (an account, 16 or older) opens a class, children join with its code and a first
name or an animal name, work alone or in groups and hand films in. Nothing here ever creates an account for a child.

    class_rooms      the class: code, door (open until a time), days, erase_at, the two switches "voices" and "pictures"
    class_members    one row per child: the typed name, a group, and the SHA-256 of a secret only that browser holds
    class_films      a film somebody handed in (.toony file), at most MAX_FILMS per child
    class_pairs      a film two children of one group pass back and forth (one moves, one records the voice)
    class_premieres  a cinema page for parents: a link that expires, with the films the teacher picked

Who may see what
    the teacher            everything in their own class, nobody else's
    a child                their own films, the films of their own group, and films the teacher shows to the class
    a parent with a link   the picked films of one premiere until it expires or is taken down
    everybody else         nothing (also the admin: there is no admin screen for classes)

Voices and pictures: clean_file() takes every upload, recording and paper character out of a film before it is stored,
unless the teacher switched that on. The browser does the same first (TL.room.strip), so they never leave the device.

Erasing: erase_at is fixed when the class opens (DAYS choices) and can be moved, never past MAX_DAYS after opening. From that
moment every function here treats the class as gone. sweep() deletes the rows themselves; it runs whenever somebody opens
ToonyLoony (get_me), because this app has no background jobs. tools/testing/test_school_page.py checks that the school
privacy page says the same as this file.
"""
import datetime as dt
import hashlib
import json
import random
import re
import secrets
import time

import anvil
import anvil.server
import anvil.tables as tables
import anvil.tables.query as q
from anvil.tables import app_tables

from . import common as C
from . import ClassPack

DAYS = (7, 14, 30)                 # how long a class may live; the teacher picks, children see the date
MAX_DAYS = 60                      # never longer than this after opening, however often it is changed
DOOR_HOURS = 2                     # the door closes by itself
CODE_CHARS = "BCDFGHJKMNPQRSTVWXYZ23456789"  # no vowels (no accidental words), nothing that looks like something else
CODE_LEN = 8                       # 28 ** 8 = 377 billion codes
PREMIERE_LEN = 12
WAY_BACK_MINUTES = 30
MAX_FILMS = 6                      # films one child can have handed in
MAX_PAIRS = 4                      # films one child can be making with a partner
MAX_PLAIN = 1500 * 1000            # a film without recordings and pictures
MAX_FULL = 8 * 1000 * 1000         # with them
MAX_ROOM = 200 * 1000 * 1000       # everything in one class
MAX_GROUPS = 12
MAX_PREMIERES = 5
PREMIERE_DAYS = (1, 3, 7)
MAX_PREMIERE_FILMS = 40
NOT_YET = "Classes aren't switched on yet. Please come back in a day or two."
GONE = "This class is closed and everything in it is erased."


# ------------------------------------------------------------------------------------------------ small helpers
def _t(name):
    """The table, or None while the live database doesn't have it yet."""
    try:
        return getattr(app_tables, name)
    except AttributeError:
        return None


def ready():
    return all(_t(n) is not None for n in ("class_rooms", "class_members", "class_films", "class_pairs", "class_premieres"))


def _safely(fn, *args):
    """fn in a transaction. Thirty children press the same button at the same second: keep trying, a little apart."""
    for go in range(14):
        try:
            return tables.in_transaction(fn)(*args)
        except tables.TransactionConflict:
            if go == 13:
                raise
            time.sleep(random.uniform(.03, .12) * (go + 1))


def _hash(secret):
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def _code(n):
    return "".join(secrets.choice(CODE_CHARS) for _ in range(n))


def plain_code(code):
    """'bcdf 2345' and 'BCDF-2345' are the same code."""
    return re.sub(r"[^A-Z0-9]", "", str(code or "").upper())[:20] if isinstance(code, str) else ""


def _aware(v):
    return v if v.tzinfo else v.replace(tzinfo=dt.timezone.utc)


def _past(v):
    return v is None or _aware(v) <= C.now()


def child_name(value):
    """A first name or an animal name: letters, at most 20 of them. Never an address, a number or a sentence."""
    s = C.text(value, 60)
    if "@" in s or "/" in s:
        return ""
    s = "".join(ch for ch in s if ch.isalpha() or ch in " '-’").strip(" '-’")
    return " ".join(s.split()[:2])[:20].strip()


def _row(table, **kw):
    """One row or None for a key that comes from a browser."""
    if any(not isinstance(v, (str, bool)) and not hasattr(v, "get_id") for v in kw.values()):
        return None
    found = list(table.search(**kw)[:1])
    return found[0] if found else None


def _live(room):
    return room is not None and not _past(room["erase_at"])


def _mine(key):
    """The signed-in teacher's own class, or None. Somebody else's class looks exactly like one that doesn't exist."""
    me = C.require_user()
    room = _row(app_tables.class_rooms, key=key, owner=me) if ready() and isinstance(key, str) and key else None
    return room if _live(room) else None


def _child(who):
    """The child's row for the {key, uid, secret} their browser holds, or None."""
    if not ready() or not isinstance(who, dict) or not all(isinstance(who.get(k), str) and who.get(k) for k in ("key", "uid", "secret")):
        return None
    room = _row(app_tables.class_rooms, key=who["key"][:60])
    if not _live(room):
        return None
    m = _row(app_tables.class_members, room=room, uid=who["uid"][:60])
    if m is None or not m["secret"] or not secrets.compare_digest(m["secret"], _hash(who["secret"][:80])):
        return None
    return m


OUT = "You aren't in this class any more. Ask your teacher for the code."


def _member(room, uid):
    return _row(app_tables.class_members, room=room, uid=uid) if isinstance(uid, str) and uid else None


# ------------------------------------------------------------------------------------------------ what may be in a film
def _is_upload(ref):
    return isinstance(ref, str) and ref.startswith("a_")


def clean_file(media, voices, pictures):
    """A child's .toony file, checked and rebuilt: one film, its own characters, and only the uploads the teacher allows.
    (bytes, facts) or (None, message)."""
    size = getattr(media, "length", None) or 0
    limit = MAX_FULL if voices or pictures else MAX_PLAIN
    too_big = "This film is too big to hand in (%s MB at most). Try fewer own pictures or shorter recordings." % (limit / 1e6)
    if size > MAX_FULL * 1.5:
        return None, too_big
    try:
        d = json.loads(media.get_bytes().decode("utf-8"))
    except Exception:
        return None, "That film couldn't be read."
    if not isinstance(d, dict) or d.get("app") != "toonyloony" or not isinstance(d.get("movies"), list) or len(d["movies"]) != 1:
        return None, "That film couldn't be read."
    mv = d["movies"][0]
    if not isinstance(mv, dict) or not isinstance(mv.get("id"), str) or not isinstance(mv.get("actors"), list):
        return None, "That film couldn't be read."
    kinds = set((["voice", "sound", "music"] if voices else []) + (["bg"] if pictures else []))
    keep, assets = set(), []
    for a in (d.get("assets") if isinstance(d.get("assets"), list) else [])[:80]:
        if isinstance(a, dict) and a.get("kind") in kinds and _is_upload(a.get("id")) and isinstance(a.get("data"), str):
            assets.append({k: a.get(k) for k in ("id", "kind", "dur", "mime", "data")})
            assets[-1]["name"] = "Recording" if a["kind"] != "bg" else "Picture"  # file names can say who and where
            keep.add(a["id"])
    scenes = [mv] + [s for s in (mv.get("more") if isinstance(mv.get("more"), list) else []) if isinstance(s, dict)][:20]
    dur = 0.0
    for s in scenes:
        if _is_upload(s.get("bg")) and s["bg"] not in keep:
            s["bg"] = "b:park"
        s["clips"] = [c for c in (s.get("clips") if isinstance(s.get("clips"), list) else [])
                      if isinstance(c, dict) and (not _is_upload(c.get("asset")) or c["asset"] in keep)]
        try:
            dur += min(600.0, max(0.0, float(s.get("dur") or 0)))
        except (TypeError, ValueError):
            pass
    song = mv.get("song")
    if isinstance(song, dict) and _is_upload(song.get("asset")) and song["asset"] not in keep:
        mv.pop("song", None)
    if len(scenes) > 1:
        mv["more"] = scenes[1:]
    for k in ("thumb", "remix_of", "updated", "pair"):  # the still could show a picture; a remix names a stranger
        mv.pop(k, None)
    chars, has_paper = [], False
    for c in (d.get("chars") if isinstance(d.get("chars"), list) else [])[:14]:
        if not isinstance(c, dict) or not isinstance(c.get("id"), str) or not isinstance(c.get("bones"), list):
            continue
        c.pop("thumb", None)
        if c.get("paper") is not None:
            if pictures:
                has_paper = True
            else:
                c.pop("paper", None)
        chars.append(c)
    out = {"app": "toonyloony", "v": 2 if len(scenes) > 1 or mv.get("song") else 1, "made": C.iso(C.now()), "kind": "movie",
           "chars": chars, "movies": [mv], "assets": assets}
    raw = json.dumps(out, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    if len(raw) > limit:
        return None, too_big
    return raw, {"title": C.text(mv.get("name"), 60) or "My cartoon", "uid": C.text(mv["id"], 40), "size": len(raw),
                 "dur": round(dur, 1), "scenes": len(scenes), "voices": any(a["kind"] != "bg" for a in assets),
                 "pictures": has_paper or any(a["kind"] == "bg" for a in assets)}


def _thumb(v):
    return v if isinstance(v, str) and len(v) < 60000 and re.match(r"^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$", v) else None


def _media(raw, name="film.toony"):
    return anvil.BlobMedia("application/json", raw, name=name)


def _used(room):
    return sum(r["size"] or 0 for r in app_tables.class_films.search(q.fetch_only("size"), room=room)) + \
        sum(r["size"] or 0 for r in app_tables.class_pairs.search(q.fetch_only("size"), room=room))


# ------------------------------------------------------------------------------------------------ erasing
def _erase(room):
    """The class and everything that belongs to it. Children of the row first, so a half-done erase is finished next time."""
    for name in ("class_premieres", "class_pairs", "class_films", "class_members"):
        for r in _t(name).search(room=room):
            r.delete()
    room.delete()


def sweep():
    """Delete classes whose day has come (called by get_me: whenever somebody opens the app). Never breaks the caller."""
    if not ready():
        return 0
    n = 0
    try:
        for room in list(app_tables.class_rooms.search(erase_at=q.less_than_or_equal_to(C.now()))[:3]):
            _erase(room)
            n += 1
        for p in list(app_tables.class_premieres.search(expires=q.less_than_or_equal_to(C.now()))[:20]):
            p.delete()
    except Exception as e:  # two visitors sweeping at once: the other one finishes it
        print("class sweep: %r" % (e,))
    return n


# ------------------------------------------------------------------------------------------------ what each side gets
def _film_out(r, with_thumb=True):
    m = r["member"]
    return {"id": r.get_id(), "uid": r["uid"], "title": r["title"], "by": m["name"] if m else "", "by_uid": m["uid"] if m else "",
            "group": r["group"] or "", "size": r["size"] or 0, "dur": r["dur"] or 0, "scenes": r["scenes"] or 1,
            "thumb": r["thumb"] if with_thumb else None, "voices": bool(r["voices"]), "pictures": bool(r["pictures"]),
            "shown": bool(r["shown"]), "handed": C.iso(r["handed"])}


def _room_head(room):
    return {"key": room["key"], "name": room["name"], "task": room["task"] or "", "starter": room["starter"] or "",
            "erase_at": C.iso(room["erase_at"]), "voices": bool(room["voices"]), "pictures": bool(room["pictures"])}


def _premiere_out(p):
    return {"key": p["key"], "title": p["title"], "note": p["note"] or "", "films": len(p["films"] or []), "names": bool(p["names"]),
            "expires": C.iso(p["expires"])}


def _room_out(room, full=False):
    d = _room_head(room)
    d.update(code=room["code"][:4] + "-" + room["code"][4:], door=not _past(room["door_until"]), door_until=C.iso(room["door_until"]),
             days=room["days"], created=C.iso(room["created"]),
             last_day=C.iso(_aware(room["created"]) + dt.timedelta(days=MAX_DAYS)))
    if not full:
        d["children"] = len(app_tables.class_members.search(room=room))
        return d
    films = [_film_out(r) for r in app_tables.class_films.search(tables.order_by("handed", ascending=False), room=room)]
    count = {}
    for f in films:
        count[f["by_uid"]] = count.get(f["by_uid"], 0) + 1
    d["children"] = [{"uid": m["uid"], "name": m["name"], "group": m["group"] or "", "films": count.get(m["uid"], 0)}
                     for m in app_tables.class_members.search(tables.order_by("joined"), room=room)]
    d["films"], d["seats"] = films, ClassPack.children(room["owner"])
    d["used"], d["max"] = _used(room), MAX_ROOM
    d["pairs"] = [{"title": p["title"], "a": p["mover"]["name"] if p["mover"] else "", "b": p["voice"]["name"] if p["voice"] else ""}
                  for p in app_tables.class_pairs.search(room=room)]
    d["premieres"] = [_premiere_out(p) for p in app_tables.class_premieres.search(tables.order_by("created", ascending=False), room=room)
                      if not _past(p["expires"])]
    return d


# ------------------------------------------------------------------------------------------------ the teacher
@anvil.server.callable(require_user=True)
def class_list():
    me = C.require_user()
    if not ready():
        return {"ready": False, "items": []}
    sweep()
    rows = [r for r in app_tables.class_rooms.search(tables.order_by("created", ascending=False), owner=me) if _live(r)]
    return {"ready": True, "items": [_room_out(r) for r in rows], "days": list(DAYS), "pack": ClassPack.status(me)}


@anvil.server.callable(require_user=True)
def class_open(name, task="", days=14, starter=""):
    me = C.require_user()
    if not ready():
        return C.fail(NOT_YET)
    name = C.text(name, 40)
    if len(name) < 2:
        return C.fail("Give the class a name, for example Room 12.")
    if days not in DAYS:
        return C.fail("Pick how long the class may stay.")
    have = len([r for r in app_tables.class_rooms.search(owner=me) if _live(r)])
    if have >= ClassPack.classes(me):
        return C.fail(ClassPack.MORE_CLASSES if not ClassPack.has(me) else "You have %d open classes, the most there can be. Erase one first." % have)
    if C.rate_limited("class_open", 20, 3600):
        return C.fail("That's a lot of new classes this hour. Please try again later.")
    code = _code(CODE_LEN)
    while _row(app_tables.class_rooms, code=code) is not None:
        code = _code(CODE_LEN)
    now = C.now()
    room = app_tables.class_rooms.add_row(owner=me, key=C.token(12), code=code, name=name, task=C.text(task, 400, multiline=True),
                                          starter=_starter(starter), door_until=now + dt.timedelta(hours=DOOR_HOURS), days=days,
                                          created=now, erase_at=now + dt.timedelta(days=days), voices=False, pictures=False, seq=0)
    return C.ok(room=_room_out(room, True))


def _starter(key):
    key = C.text(key, 40)
    return key if key.isalnum() else ""


@anvil.server.callable(require_user=True)
def class_get(key):
    room = _mine(key)
    return C.fail(GONE) if room is None else C.ok(room=_room_out(room, True))


@anvil.server.callable(require_user=True)
def class_set(key, change):
    """One change at a time: {door|code|voices|pictures|name|task|starter|days: value}."""
    room = _mine(key)
    if room is None:
        return C.fail(GONE)
    change = change if isinstance(change, dict) else {}
    now = C.now()
    if "door" in change:
        room["door_until"] = now + dt.timedelta(hours=DOOR_HOURS) if change["door"] else now
    if change.get("code"):
        code = _code(CODE_LEN)
        while _row(app_tables.class_rooms, code=code) is not None:
            code = _code(CODE_LEN)
        room["code"] = code
    for k in ("voices", "pictures"):
        if k in change:
            room[k] = change[k] is True
    if "name" in change:
        name = C.text(change["name"], 40)
        if len(name) < 2:
            return C.fail("Give the class a name, for example Room 12.")
        room["name"] = name
    if "task" in change:
        room["task"] = C.text(change["task"], 400, multiline=True)
    if "starter" in change:
        room["starter"] = _starter(change["starter"])
    if "days" in change:
        if change["days"] not in DAYS:
            return C.fail("Pick how long the class may stay.")
        room.update(days=change["days"], erase_at=min(now + dt.timedelta(days=change["days"]), _aware(room["created"]) + dt.timedelta(days=MAX_DAYS)))
    return C.ok(room=_room_out(room, True))


@anvil.server.callable(require_user=True)
def class_erase(key):
    room = _mine(key)
    if room is not None:
        _erase(room)
    return C.ok()


@anvil.server.callable(require_user=True)
def class_child(key, uid, change):
    """Rename, move to a group, or take a child out (with everything they handed in)."""
    room = _mine(key)
    m = _member(room, uid) if room is not None else None
    if m is None:
        return C.fail("That child isn't in this class any more.")
    change = change if isinstance(change, dict) else {}
    if change.get("out"):
        for p in list(app_tables.class_pairs.search(mover=m)) + list(app_tables.class_pairs.search(voice=m)):
            p.delete()
        for f in app_tables.class_films.search(member=m):
            f.delete()
        m.delete()
    if "group" in change and not change.get("out"):
        _move(m, C.text(change["group"], 2))
    if "name" in change and not change.get("out"):
        name = child_name(change["name"])
        if len(name) < 2:
            return C.fail("Type a first name or an animal name, letters only.")
        m["name"] = name
    return C.ok(room=_room_out(room, True))


def _move(m, group):
    """The films go along with the child: the old group must not keep seeing them."""
    group = group if group.isdigit() and 1 <= int(group) <= MAX_GROUPS else ""
    if (m["group"] or "") == group:
        return
    for p in list(app_tables.class_pairs.search(mover=m)) + list(app_tables.class_pairs.search(voice=m)):
        p.delete()  # a pair lives inside one group
    m["group"] = group
    for f in app_tables.class_films.search(member=m):
        f["group"] = group


@anvil.server.callable(require_user=True)
def class_groups(key, size):
    """Everybody into groups of 2 to 5, by chance (0 = no groups)."""
    room = _mine(key)
    if room is None:
        return C.fail(GONE)
    if size not in (0, 2, 3, 4, 5):
        return C.fail("Pick a group size.")
    kids = list(app_tables.class_members.search(room=room))
    random.shuffle(kids)
    n = max(1, len(kids) // size) if size else 0
    if n > MAX_GROUPS:
        n = MAX_GROUPS
    for i, m in enumerate(kids):
        _move(m, str(i % n + 1) if n else "")
    return C.ok(room=_room_out(room, True))


@anvil.server.callable(require_user=True)
def class_way_back(key, uid):
    """A one-time code for a child whose tablet changed. It works for WAY_BACK_MINUTES and only once."""
    room = _mine(key)
    m = _member(room, uid) if room is not None else None
    if m is None:
        return C.fail("That child isn't in this class any more.")
    code = _code(CODE_LEN)
    m.update(way_back=_hash(code), way_until=C.now() + dt.timedelta(minutes=WAY_BACK_MINUTES))
    return C.ok(code=code[:4] + "-" + code[4:], minutes=WAY_BACK_MINUTES, name=m["name"])


def _film_in(room, film_id):
    f = C.row_by_id(app_tables.class_films, film_id)
    return f if f is not None and room is not None and f["room"] == room else None


@anvil.server.callable(require_user=True)
def class_film(key, film_id, change):
    """Show a film to the whole class (or not), or delete it."""
    room = _mine(key)
    f = _film_in(room, film_id)
    if f is None:
        return C.fail("That film isn't here any more.")
    change = change if isinstance(change, dict) else {}
    if change.get("delete"):
        f.delete()
    elif "shown" in change:
        f["shown"] = change["shown"] is True
    return C.ok(room=_room_out(room, True))


@anvil.server.callable(require_user=True)
def class_film_file(key, film_id):
    """The film itself, for the teacher. Media, or None."""
    f = _film_in(_mine(key), film_id)
    return f["file"] if f is not None else None


# ------------------------------------------------------------------------------------------------ children
def _wrong(message):
    """A wrong code: ten tries in ten minutes per visit, and every one takes a moment."""
    if C.rate_limited("class_code", 10, 600):
        return C.fail("That was a lot of tries. Take a break, then ask your teacher to read the code out loud.")
    time.sleep(.4)
    return C.fail(message)


@anvil.server.callable
def class_look(code):
    """Which class a code opens, before anybody types a name: what it is called, and what happens to the work."""
    if not ready():
        return C.fail(NOT_YET)
    code = plain_code(code)
    if len(code) != CODE_LEN:
        return C.fail("A class code has 8 letters and numbers, like BCDF-2345.")
    back = _row(app_tables.class_members, way_back=_hash(code))
    if back is not None and not _past(back["way_until"]) and _live(back["room"]):
        return C.ok(back=True, name=back["name"], room=_room_head(back["room"]))
    room = _row(app_tables.class_rooms, code=code)
    if not _live(room):
        return _wrong("No class has that code. Look at the board and try again.")
    if _past(room["door_until"]):
        return C.fail("The door of this class is closed. Ask your teacher to open it.")
    return C.ok(back=False, room=dict(_room_head(room), key=""))


def _join(room_id, code, name):
    room = app_tables.class_rooms.get_by_id(room_id)
    if room is None or room["code"] != code or _past(room["door_until"]):
        return C.fail("The door of this class is closed. Ask your teacher to open it.")
    kids = [m["name"] for m in app_tables.class_members.search(room=room)]
    if len(kids) >= ClassPack.children(room["owner"]):
        return C.fail("This class is full. Tell your teacher.")
    room["seq"] = (room["seq"] or 0) + 1  # everybody who joins writes this cell, so two joins can't both take the last chair
    taken, base, n = set(k.lower() for k in kids), name, 2
    while name.lower() in taken:
        name, n = "%s %d" % (base[:17], n), n + 1
    secret = secrets.token_urlsafe(24)
    m = app_tables.class_members.add_row(room=room, uid=C.token(9), name=name, secret=_hash(secret), group="", way_back=None,
                                         way_until=None, joined=C.now())
    return C.ok(who={"key": room["key"], "uid": m["uid"], "secret": secret}, name=name)


@anvil.server.callable
def class_join(code, name=""):
    """{who: {key, uid, secret}}: the browser keeps it, that is the whole "account"."""
    if not ready():
        return C.fail(NOT_YET)
    code = plain_code(code)
    if len(code) != CODE_LEN:
        return C.fail("A class code has 8 letters and numbers, like BCDF-2345.")
    back = _row(app_tables.class_members, way_back=_hash(code))
    if back is not None and not _past(back["way_until"]) and _live(back["room"]):
        secret = secrets.token_urlsafe(24)
        back.update(secret=_hash(secret), way_back=None, way_until=None)  # the old tablet is signed out
        return C.ok(who={"key": back["room"]["key"], "uid": back["uid"], "secret": secret}, name=back["name"])
    room = _row(app_tables.class_rooms, code=code)
    if not _live(room):
        return _wrong("No class has that code. Look at the board and try again.")
    name = child_name(name)
    if len(name) < 2:
        return C.fail("Type a first name or an animal name, letters only.")
    return _safely(_join, room.get_id(), code, name)


def _can_see(m, f):
    if f is None or f["room"] != m["room"]:
        return False
    return f["member"] == m or bool(f["shown"]) or bool(m["group"] and f["group"] == m["group"])


def _pair_out(p, m):
    role = "mover" if p["mover"] == m else "voice"
    other = p["voice"] if role == "mover" else p["mover"]
    return {"uid": p["uid"], "title": p["title"], "role": role, "turn": p["turn"] == role, "with": other["name"] if other else "",
            "version": p["version"]}


@anvil.server.callable
def class_me(who):
    """Everything on the child's class page."""
    m = _child(who)
    if m is None:
        return C.fail(OUT)
    room = m["room"]
    films = [f for f in app_tables.class_films.search(tables.order_by("handed", ascending=False), room=room) if _can_see(m, f)]
    out = []
    for f in films:
        d = _film_out(f)
        d["mine"] = f["member"] == m
        d["ours"] = bool(d["mine"] or (m["group"] and f["group"] == m["group"]))
        if not d["ours"]:
            d["group"], d["uid"], d["by_uid"] = "", "", ""
        out.append(d)
    mates = [{"uid": x["uid"], "name": x["name"]} for x in app_tables.class_members.search(room=room, group=m["group"]) if x != m] if m["group"] else []
    pairs = [_pair_out(p, m) for p in list(app_tables.class_pairs.search(mover=m)) + list(app_tables.class_pairs.search(voice=m))]
    return C.ok(room=dict(_room_head(room), key=""), name=m["name"], uid=m["uid"], group=m["group"] or "", mates=mates, films=out,
                pairs=pairs, limit=MAX_FILMS)


def _hand_in(member_id, media, facts, thumb):
    m = app_tables.class_members.get_by_id(member_id)
    if m is None:
        return C.fail(OUT)
    values = dict(title=facts["title"], file=media, size=facts["size"], dur=facts["dur"], scenes=facts["scenes"], thumb=thumb,
                  voices=facts["voices"], pictures=facts["pictures"], handed=C.now())
    same = [f for f in app_tables.class_films.search(room=m["room"], uid=facts["uid"])
            if f["member"] == m or (m["group"] and f["group"] == m["group"])]
    if same:
        same[0].update(shown=False, **values)  # a new version is not what the teacher looked at
        return C.ok(id=same[0].get_id(), again=True)
    if len(app_tables.class_films.search(member=m)) >= MAX_FILMS:
        return C.fail("You handed in %d films already. Take one back first." % MAX_FILMS)
    r = app_tables.class_films.add_row(room=m["room"], member=m, uid=facts["uid"], group=m["group"] or "", shown=False, **values)
    return C.ok(id=r.get_id(), again=False)


def _child_file(who, media):
    """(member, raw, facts) of a file a child sends, or (None, message, None)."""
    m = _child(who)
    if m is None:
        return None, OUT, None
    if C.rate_limited("class_send", 60, 3600):
        return None, "That was a lot of sending. Wait a little, then try again.", None
    raw, facts = clean_file(media, bool(m["room"]["voices"]), bool(m["room"]["pictures"]))
    if raw is None:
        return None, facts, None
    if _used(m["room"]) + len(raw) > MAX_ROOM:
        return None, "The class box is full. Tell your teacher.", None
    return m, raw, facts


@anvil.server.callable
def class_hand_in(media, who, thumb=None):
    m, raw, facts = _child_file(who, media)
    if m is None:
        return C.fail(raw)
    return _safely(_hand_in, m.get_id(), _media(raw), facts, _thumb(thumb))


@anvil.server.callable
def class_take_back(who, film_id):
    """A child deletes a film they handed in."""
    m = _child(who)
    f = C.row_by_id(app_tables.class_films, film_id) if m is not None else None
    if f is None or f["room"] != m["room"] or f["member"] != m:
        return C.fail("That isn't your film.")
    f.delete()
    return C.ok()


@anvil.server.callable
def class_see_film(who, film_id):
    """The film file for a child who may see it. Media, or None."""
    m = _child(who)
    f = C.row_by_id(app_tables.class_films, film_id) if m is not None else None
    return f["file"] if f is not None and _can_see(m, f) else None


@anvil.server.callable
def class_leave(who):
    """A child takes themselves and everything they handed in out of the class."""
    m = _child(who)
    if m is not None:
        for p in list(app_tables.class_pairs.search(mover=m)) + list(app_tables.class_pairs.search(voice=m)):
            p.delete()
        for f in app_tables.class_films.search(member=m):
            f.delete()
        m.delete()
    return C.ok()


# ------------------------------------------------------------------------------------------------ two children, two tablets
def _pair_of(m, uid):
    p = _row(app_tables.class_pairs, room=m["room"], uid=uid) if isinstance(uid, str) and uid else None
    return p if p is not None and (p["mover"] == m or p["voice"] == m) else None


@anvil.server.callable
def class_pair_start(media, who, partner, role="mover"):
    """Give your film to a partner in your own group. role = what YOU do; the partner is next."""
    m, raw, facts = _child_file(who, media)
    if m is None:
        return C.fail(raw)
    other = _member(m["room"], partner)
    if other is None or other == m or not m["group"] or other["group"] != m["group"]:
        return C.fail("Pick somebody from your own group.")
    if len(app_tables.class_pairs.search(mover=m)) + len(app_tables.class_pairs.search(voice=m)) >= MAX_PAIRS:
        return C.fail("You are making %d films together already. Finish one first." % MAX_PAIRS)
    role = role if role in ("mover", "voice") else "mover"
    p = app_tables.class_pairs.add_row(room=m["room"], uid=C.token(9), mover=m if role == "mover" else other, voice=other if role == "mover" else m,
                                       turn="voice" if role == "mover" else "mover", version=1, title=facts["title"], file=_media(raw),
                                       size=facts["size"], updated=C.now())
    return C.ok(pair=_pair_out(p, m))


@anvil.server.callable
def class_pair_file(who, uid):
    m = _child(who)
    p = _pair_of(m, uid) if m is not None else None
    return p["file"] if p is not None else None


def _pass(pair_id, member_id, version, media, facts):
    p, m = app_tables.class_pairs.get_by_id(pair_id), app_tables.class_members.get_by_id(member_id)
    if p is None or m is None:
        return C.fail("This film was stopped. Your own copy is still on this device.")
    role = "mover" if p["mover"] == m else "voice"
    if p["turn"] != role or p["version"] != version:
        return C.fail("It isn't your turn right now. Open the newest version when your partner passes it.")
    p.update(turn="voice" if role == "mover" else "mover", version=version + 1, title=facts["title"], file=media, size=facts["size"], updated=C.now())
    return C.ok(pair=_pair_out(p, m))


@anvil.server.callable
def class_pair_pass(media, who, uid, version):
    m, raw, facts = _child_file(who, media)
    if m is None:
        return C.fail(raw)
    p = _pair_of(m, uid)
    if p is None:
        return C.fail("This film was stopped. Your own copy is still on this device.")
    return _safely(_pass, p.get_id(), m.get_id(), version, _media(raw), facts)


@anvil.server.callable
def class_pair_stop(who, uid):
    m = _child(who)
    p = _pair_of(m, uid) if m is not None else None
    if p is not None:
        p.delete()
    return C.ok()


# ------------------------------------------------------------------------------------------------ the premiere
@anvil.server.callable(require_user=True)
def premiere_make(key, title, note, film_ids, days, names=False):
    room = _mine(key)
    if room is None:
        return C.fail(GONE)
    ids = [i for i in film_ids if isinstance(i, str)][:MAX_PREMIERE_FILMS] if isinstance(film_ids, list) else []
    ids = [i for i in ids if _film_in(room, i) is not None]
    if not ids:
        return C.fail("Pick at least one film.")
    if days not in PREMIERE_DAYS:
        return C.fail("Pick how long the link should work.")
    if len([p for p in app_tables.class_premieres.search(room=room) if not _past(p["expires"])]) >= MAX_PREMIERES:
        return C.fail("%d premieres at a time is the most. Take one down first." % MAX_PREMIERES)
    p = app_tables.class_premieres.add_row(room=room, key=_code(PREMIERE_LEN), title=C.text(title, 50) or "Our film premiere", note=C.text(note, 80),
                                           films=ids, names=names is True, created=C.now(),
                                           expires=min(C.now() + dt.timedelta(days=days), _aware(room["erase_at"])))
    return C.ok(premiere=_premiere_out(p), room=_room_out(room, True))


@anvil.server.callable(require_user=True)
def premiere_down(key, premiere_key):
    room = _mine(key)
    p = _row(app_tables.class_premieres, room=room, key=premiere_key) if room is not None and isinstance(premiere_key, str) else None
    if p is not None:
        p.delete()
    return C.ok(room=_room_out(room, True)) if room is not None else C.ok()


def _premiere(key):
    key = plain_code(key)
    p = _row(app_tables.class_premieres, key=key) if ready() and len(key) == PREMIERE_LEN else None
    return p if p is not None and not _past(p["expires"]) and _live(p["room"]) else None


@anvil.server.callable
def premiere_get(key):
    """The cinema page: titles and stills. First names only if the teacher chose that. Nothing is counted."""
    p = _premiere(key)
    if p is None:
        if C.rate_limited("premiere", 20, 600):
            return C.fail("That was a lot of tries. Please wait a few minutes.")
        return C.fail("This premiere is over, or the link isn't complete. Ask the teacher who sent it.")
    films = []
    for i, fid in enumerate(p["films"] or []):
        f = _film_in(p["room"], fid)
        if f is not None:  # a film the child or teacher deleted is gone from here at once
            films.append({"n": i, "title": f["title"], "by": (f["member"]["name"] if f["member"] else "") if p["names"] else "",
                          "thumb": f["thumb"], "dur": f["dur"] or 0})
    return C.ok(title=p["title"], note=p["note"] or "", expires=C.iso(p["expires"]), films=films)


@anvil.server.callable
def premiere_film(key, n):
    """One film of the programme. Media, or None."""
    p = _premiere(key)
    films = (p["films"] or []) if p is not None else []
    f = _film_in(p["room"], films[n]) if isinstance(n, int) and not isinstance(n, bool) and 0 <= n < len(films) else None
    if f is None:
        return None
    return f["file"] if p["names"] else _media(without_names(f["file"].get_bytes()))


def without_names(raw):
    """The film without its "by ..." line, for a premiere without first names. Words inside the story stay as they are."""
    d = json.loads(raw.decode("utf-8"))
    for mv in d.get("movies") or []:
        for s in [mv] + (mv.get("more") or []):
            if isinstance(s.get("title"), dict):
                s["title"]["by"] = ""
    return json.dumps(d, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
