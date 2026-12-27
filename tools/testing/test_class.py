"""Classroom without accounts (server_code/ClassRoom.py, ClassPack.py) against the strict mock of Anvil.

    python tools/testing/test_class.py      -> prints ALL OK, or the first failure

Mostly about who may NOT do things: strangers, another teacher, another class, another group, a child who was taken out.
"""
import base64
import datetime as dt
import importlib
import json
import os
import pathlib
import shutil
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
_tmp = pathlib.Path(tempfile.mkdtemp())
shutil.copytree(PROJECT / "server_code", _tmp / "app")
(_tmp / "app" / "__init__.py").write_text("")
os.environ["ANVIL_APP_YAML"] = str(PROJECT / "anvil.yaml")
sys.path[:0] = [str(HERE / "mock"), str(_tmp)]
import anvil  # noqa: E402
import anvil.secrets  # noqa: E402
import anvil.server  # noqa: E402
import anvil.users  # noqa: E402
from anvil.tables import app_tables as T  # noqa: E402

R, P, L, A = (importlib.import_module("app." + n) for n in ("ClassRoom", "ClassPack", "Lifetime", "Accounts"))
R.time.sleep = lambda s: None
now = dt.datetime.now(dt.timezone.utc)


def call(name, *args):
    r = anvil.server.call(name, *args)
    if not isinstance(r, anvil.Media):
        json.dumps(r)
    return r


def as_user(row):
    anvil.users.CURRENT[0] = row
    anvil.server.session.use(row.get_id() if row is not None else "child%d" % id(object()))


def ok(r):
    assert isinstance(r, dict) and r.get("ok"), r
    return r


def bad(r, word=None):
    assert isinstance(r, dict) and r.get("ok") is False and r.get("error"), r
    assert word is None or word in r["error"], r
    return r


def b64(n):
    return base64.b64encode(b"x" * n).decode()


def film(uid="m_film000001", name="Rocket race", big=0, **kw):
    mv = {"id": uid, "name": name, "dur": 5, "bg": "a_photo00001", "thumb": "data:image/jpeg;base64,FACE", "actors": [{"id": "x", "char": "c_paper00001"}],
          "clips": [{"asset": "a_voice00001", "kind": "voice"}, {"asset": "b:s_boing", "kind": "sound"}], "bubbles": [], "song": {"asset": "a_song000001"},
          "title": {"text": name, "by": "Mia Surname"}, "remix_of": {"author": "A Stranger"},
          "more": [{"dur": 4, "bg": "b:space", "actors": [], "clips": [{"asset": "a_voice00001"}]}]}
    mv.update(kw)
    d = {"app": "toonyloony", "v": 2, "kind": "movie", "movies": [mv],
         "chars": [{"id": "c_paper00001", "name": "Paper Pat", "bones": [], "thumb": "data:image/jpeg;base64,FACE", "paper": {"parts": {"head": "data:image/png;base64,DRAWING"}}}],
         "assets": [{"id": "a_photo00001", "kind": "bg", "name": "IMG in our street.jpg", "mime": "image/jpeg", "data": "PHOTODATA"},
                    {"id": "a_voice00001", "kind": "voice", "name": "Mia Surname", "mime": "audio/webm", "data": "VOICEDATA"},
                    {"id": "a_song000001", "kind": "music", "name": "x", "mime": "audio/webm", "data": "SONGDATA" + "A" * big}]}
    return anvil.BlobMedia("application/json", json.dumps(d).encode(), name="x")


def stored(f):
    return f["file"].get_bytes().decode()


ana = T.users.add_row(email="ana@example.com", enabled=True, signed_up=now, display_name="Ana")
bob = T.users.add_row(email="bob@example.com", enabled=True, signed_up=now, display_name="Bob")

# ---- only a signed-in teacher opens a class
as_user(None)
for fn, args in (("class_list", ()), ("class_open", ("X y",)), ("class_get", ("k",)), ("class_set", ("k", {})), ("class_erase", ("k",)), ("class_child", ("k", "u", {})),
                 ("class_groups", ("k", 2)), ("class_way_back", ("k", "u")), ("class_film", ("k", "f", {})), ("class_film_file", ("k", "f")),
                 ("premiere_make", ("k", "t", "", [], 1)), ("premiere_down", ("k", "p")), ("pack_checkout", ()), ("pack_status", ())):
    try:
        call(fn, *args)
        raise SystemExit("%s works without an account" % fn)
    except anvil.server.PermissionDenied:
        pass
as_user(ana)
bad(call("class_open", " ", "", 14))
bad(call("class_open", "Room 12", "", 365), "how long")
room = ok(call("class_open", "Room 12", "Make a film about a lost sock.", 14, "abc123"))["room"]
key, code = room["key"], room["code"]
assert len(code) == 9 and room["door"] and not room["voices"] and not room["pictures"] and room["starter"] == "abc123"
assert not set(code.replace("-", "")) - set(R.CODE_CHARS)
as_user(bob)
other = ok(call("class_open", "Bob's class", "", 7))["room"]
for r in (call("class_get", key), call("class_set", key, {"voices": True}), call("class_groups", key, 2), call("premiere_make", key, "x", "", ["1"], 1)):
    bad(r)
ok(call("class_erase", key))
assert T.class_rooms.get(key=key) is not None, "another teacher can't erase it"
assert [i["name"] for i in call("class_list")["items"]] == ["Bob's class"]

# ---- joining
as_user(None)
bad(call("class_look", "nope"), "8 letters")
bad(call("class_look", None)), bad(call("class_look", {"a": 1})), bad(call("class_join", code, "")), bad(call("class_join", code, "x@y 555"), "first name")
look = ok(call("class_look", code.lower().replace("-", " ")))
assert look["room"]["name"] == "Room 12" and look["room"]["key"] == "" and "owner" not in json.dumps(look) and "ana" not in json.dumps(look).lower()
mia = ok(call("class_join", code, "  Mia  Surname Third "))
assert mia["name"] == "Mia Surname", "two words at most"
mia = mia["who"]
leo, leo2 = ok(call("class_join", code, "Leo")), ok(call("class_join", code, "leo"))
assert leo2["name"] == "leo 2"
leo, leo2 = leo["who"], leo2["who"]
assert T.class_members.get(uid=mia["uid"])["secret"] != mia["secret"], "only a hash of the secret is stored"
for w in (None, {}, dict(mia, secret="x"), dict(mia, uid=leo["uid"]), dict(mia, key=other["key"]), dict(mia, secret={"a": 1}), dict(mia, key=["x"])):
    bad(call("class_me", w)), bad(call("class_hand_in", film(), w, None)), bad(call("class_take_back", w, "1"))
    assert call("class_see_film", w, "1") is None and call("class_pair_file", w, "1") is None
for i in range(12):
    r = bad(call("class_look", "BBBB%04d" % 2222))
assert "a lot of tries" in r["error"], "guessing is slowed down"

# ---- handing in: voices, pictures and paper characters stay out until the teacher says so
as_user(None)
got = ok(call("class_hand_in", film(), mia, "data:image/jpeg;base64,AAAA"))
row = T.class_films.get_by_id(got["id"])
for word in ("PHOTODATA", "VOICEDATA", "SONGDATA", "DRAWING", "FACE", "A Stranger", "IMG in", "a_voice", "a_photo"):
    assert word not in stored(row), "%s must stay on the device" % word
assert "b:s_boing" in stored(row) and "b:park" in stored(row) and not row["voices"] and not row["pictures"] and row["dur"] == 9
again = ok(call("class_hand_in", film(name="Rocket race 2"), mia, "javascript:alert(1)"))
assert again["again"] and again["id"] == got["id"] and row["title"] == "Rocket race 2" and row["thumb"] is None
for junk in (b"{}", b"nope", b"[1]", json.dumps({"app": "toonyloony", "movies": [{"id": 1}]}).encode()):
    bad(call("class_hand_in", anvil.BlobMedia("application/json", junk), mia, None), "couldn't be read")
bad(call("class_hand_in", film(big=13_000_000), mia, None), "too big")
bad(call("class_hand_in", film(uid="m_big0000001", bubbles=[{"text": "y" * 1_600_000}]), mia, None), "too big")
as_user(ana)
r = ok(call("class_set", key, {"voices": True, "pictures": "yes"}))["room"]
assert r["voices"] and not r["pictures"], "only a real True switches it on"
as_user(None)
ok(call("class_hand_in", film(), mia, None))
assert "VOICEDATA" in stored(row) and "SONGDATA" in stored(row) and "PHOTODATA" not in stored(row) and "Mia Surname\", \"mime" not in stored(row) and row["voices"]
as_user(ana)
ok(call("class_set", key, {"voices": False, "pictures": True}))
as_user(None)
ok(call("class_hand_in", film(), mia, None))
assert "VOICEDATA" not in stored(row) and "PHOTODATA" in stored(row) and "DRAWING" in stored(row) and row["pictures"]

# ---- who sees what
fid = got["id"]
assert call("class_me", leo)["films"] == [] and call("class_see_film", leo, fid) is None, "nobody sees another child's film"
bad(call("class_take_back", leo, fid))
assert call("class_see_film", mia, fid) is not None
as_user(bob)
assert call("class_film_file", other["key"], fid) is None and call("class_film_file", key, fid) is None, "not through another class either"
bad(call("class_film", other["key"], fid, {"delete": True}))
bad(call("class_child", other["key"], mia["uid"], {"out": True}))
bad(call("class_way_back", other["key"], mia["uid"]))
bcode = other["code"]
as_user(None)
zed = ok(call("class_join", bcode, "Zed"))["who"]
assert call("class_see_film", zed, fid) is None
as_user(ana)
assert call("class_film_file", key, fid) is not None
ok(call("class_film", key, fid, {"shown": True}))
as_user(None)
seen = call("class_me", leo)["films"]
assert len(seen) == 1 and not seen[0]["ours"] and seen[0]["uid"] == "" and call("class_see_film", leo, fid) is not None
assert call("class_see_film", zed, fid) is None, "shown to this class, not to another"
ok(call("class_hand_in", film(), mia, None))
assert call("class_see_film", leo, fid) is None, "a new version has to be shown again"

# ---- groups and pairs
bad(call("class_pair_start", film(), mia, leo["uid"], "mover"), "own group")
as_user(ana)
for w in (mia, leo):
    ok(call("class_child", key, w["uid"], {"group": "3"}))
as_user(None)
m = call("class_me", leo)
assert [x["name"] for x in m["mates"]] == ["Mia Surname"] and m["films"][0]["ours"], "a group works together"
assert call("class_me", leo2)["mates"] == [] and call("class_me", leo2)["films"] == []
bad(call("class_pair_start", film(), mia, leo2["uid"], "mover")), bad(call("class_pair_start", film(), mia, mia["uid"], "mover")), bad(call("class_pair_start", film(), mia, zed["uid"], "mover"))
pair = ok(call("class_pair_start", film(name="Ours"), mia, leo["uid"], "mover"))["pair"]
assert pair["role"] == "mover" and not pair["turn"]
his = call("class_me", leo)["pairs"][0]
assert his["turn"] and his["role"] == "voice" and his["with"] == "Mia Surname"
assert call("class_pair_file", leo2, pair["uid"]) is None and call("class_pair_file", zed, pair["uid"]) is None
bad(call("class_pair_pass", film(), mia, pair["uid"], 1), "your turn")
ok(call("class_pair_pass", film(name="Ours 2"), leo, pair["uid"], 1))
bad(call("class_pair_pass", film(), leo, pair["uid"], 1), "your turn")
bad(call("class_pair_pass", film(), mia, pair["uid"], 1), "your turn")
ok(call("class_pair_pass", film(), mia, pair["uid"], 2))
as_user(ana)
ok(call("class_child", key, leo["uid"], {"group": "4"}))
assert len(T.class_pairs.search()) == 0, "a pair ends when somebody moves"
as_user(None)
assert call("class_me", leo)["films"] == [], "after moving, the old group's work is out of sight"
as_user(ana)
ok(call("class_groups", key, 2))
assert set(c["group"] for c in call("class_get", key)["room"]["children"]) <= {"1", "2"}
ok(call("class_groups", key, 0))

# ---- a way back, the door, a new code
way = ok(call("class_way_back", key, mia["uid"]))
as_user(None)
assert ok(call("class_look", way["code"]))["back"] is True
mia2 = ok(call("class_join", way["code"]))["who"]
assert mia2["uid"] == mia["uid"]
bad(call("class_me", mia)), ok(call("class_me", mia2)), bad(call("class_join", way["code"], "Eve"))
as_user(ana)
way = call("class_way_back", key, mia["uid"])
T.class_members.get(uid=mia["uid"])["way_until"] = now - dt.timedelta(minutes=1)
as_user(None)
bad(call("class_join", way["code"], "Eve"))
as_user(ana)
ok(call("class_set", key, {"door": False}))
as_user(None)
bad(call("class_look", code), "closed"), bad(call("class_join", code, "Late"), "closed"), ok(call("class_me", mia2))
as_user(ana)
new = ok(call("class_set", key, {"door": True, "code": True}))["room"]["code"]
as_user(None)
assert new != code and bad(call("class_join", code, "Late")) and ok(call("class_join", new, "Late"))

# ---- the premiere
as_user(ana)
bad(call("premiere_make", key, "Show", "", [], 1)), bad(call("premiere_make", key, "Show", "", [fid], 90))
pr = ok(call("premiere_make", key, "Our big show", "Friday 14:00", [fid, "[9,9]"], 3))["premiere"]
assert pr["films"] == 1 and pr["names"] is False
as_user(None)
page = ok(call("premiere_get", pr["key"]))
assert "Mia" not in json.dumps(page) and "Room 12" not in json.dumps(page) and page["films"][0]["by"] == ""
raw = call("premiere_film", pr["key"], 0).get_bytes().decode()
assert "Mia Surname" not in raw, "the 'by' line goes too"
for bad_n in (1, -1, None, "0", True):
    assert call("premiere_film", pr["key"], bad_n) is None
bad(call("premiere_get", "x")), bad(call("premiere_get", None))
as_user(bob)
ok(call("premiere_down", other["key"], pr["key"]))
assert T.class_premieres.get(key=pr["key"]) is not None
as_user(ana)
named = ok(call("premiere_make", key, "With names", "", [fid], 1, True))["premiere"]
as_user(None)
assert call("premiere_get", named["key"])["films"][0]["by"] == "Mia Surname"
ok(call("class_take_back", mia2, fid))
assert call("premiere_get", pr["key"])["films"] == [] and call("premiere_film", pr["key"], 0) is None, "taken back = gone from the cinema"
as_user(ana)
ok(call("premiere_down", key, pr["key"]))
as_user(None)
bad(call("premiere_get", pr["key"]))
T.class_premieres.get(key=named["key"])["expires"] = now - dt.timedelta(seconds=1)
bad(call("premiere_get", named["key"]))

# ---- taking a child out, leaving, the day everything goes
ok(call("class_hand_in", film(), mia2, None))
as_user(ana)
ok(call("class_child", key, mia2["uid"], {"out": True}))
assert len(T.class_films.search()) == 0
as_user(None)
bad(call("class_me", mia2)), ok(call("class_leave", leo)), bad(call("class_me", leo))
ok(call("class_hand_in", film(), leo2, None))
as_user(ana)
r = ok(call("class_set", key, {"days": 30}))["room"]
T.class_rooms.get(key=key)["created"] = now - dt.timedelta(days=55)
r = ok(call("class_set", key, {"days": 30}))["room"]
assert r["erase_at"][:10] == (now + dt.timedelta(days=5)).isoformat()[:10], "never longer than MAX_DAYS after opening"
T.class_rooms.get(key=key)["erase_at"] = now - dt.timedelta(seconds=1)
bad(call("class_get", key))
as_user(None)
bad(call("class_me", leo2)), bad(call("class_look", new))
call("get_me")
assert T.class_rooms.get(key=key) is None and not T.class_films.search() and len(T.class_members.search()) == 1, "the next visitor sweeps it away"
ok(call("class_me", zed))

# ---- the class pack: a small class is always free
L.gate_on, L.test_mode, L.stripe_key = (lambda s=None: True), (lambda: True), (lambda: "sk_test_x")
as_user(bob)
st = call("class_list")["pack"]
assert st["price"] == 49 and not st["has"] and st["free_children"] == 12
bad(call("class_open", "Second"), "One class")
as_user(None)
for i in range(11):
    ok(call("class_join", bcode, "Kid"))
full = bad(call("class_join", bcode, "Kid"), "full")
assert "pack" not in full["error"] and "$" not in full["error"], "children never read about money"
as_user(bob)
FORM = {}
L._stripe = lambda path, fields=None, method="POST": FORM.update(fields) or {"id": "cs_test_pack1", "url": "https://checkout.stripe.com/x"}
ok(call("pack_checkout"))
assert FORM["line_items[0][price_data][unit_amount]"] == "4900"
assert not P.has(bob), "opening the payment page is not paying"
buy = T.lifetime_purchases.add_row(user=bob, email="bob@example.com", status="held", session="cs_test_pack1", created=now, updated=now)
assert P.has(bob) and L.unlocked(bob)
bad(call("pack_checkout"))
as_user(None)
ok(call("class_join", bcode, "Kid"))
buy["status"] = "refunded"
assert not P.has(bob)
T.lifetime_purchases.add_row(user=ana, email="ana@example.com", status="paid", session="cs_test_life", created=now, updated=now)
as_user(ana)
assert not P.has(ana) and call("pack_status")["price"] == 30, "lifetime access counts towards the pack"
T.lifetime_purchases.add_row(user=ana, email="ana@example.com", status="granted", session=None, note="Class pack for a school", created=now, updated=now)
assert P.has(ana)

# ---- the live database doesn't have the tables yet
real = R._t
R._t = lambda n: None
as_user(ana)
assert call("class_list") == {"ready": False, "items": []}
bad(call("class_open", "Room 1"), "switched on"), bad(call("class_look", "BCDF2345"), "switched on"), bad(call("class_join", "BCDF2345", "Al"), "switched on")
bad(call("class_me", zed)), bad(call("premiere_get", "BCDF23452345")), call("get_me")
R._t = real
print("ALL OK (classes)")
