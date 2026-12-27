"""The school privacy page (client_code/school_facts.py) says what the code does.

    python tools/testing/test_school_page.py      -> prints ALL OK, or what to change on the page

Fails when a class table gets a column the page doesn't mention, when a limit changes, or when a page can contact a web
address that isn't named.
"""
import pathlib
import re
import runpy

import yaml

ROOT = pathlib.Path(__file__).resolve().parents[2]
F = runpy.run_path(str(ROOT / "client_code" / "school_facts.py"))
src = (ROOT / "server_code" / "ClassRoom.py").read_text(encoding="utf-8")
schema = yaml.safe_load((ROOT / "anvil.yaml").read_text(encoding="utf-8"))["db_schema"]


def const(name):
    line = re.search(r"^%s = (.*?)(?:\s+#.*)?$" % name, src, re.M)
    assert line, "%s is gone from ClassRoom.py" % name
    v = eval(line.group(1))
    return list(v) if isinstance(v, tuple) else v


for key, want in (("days", const("DAYS")), ("max_days", const("MAX_DAYS")), ("door_hours", const("DOOR_HOURS")), ("code_len", const("CODE_LEN")),
                  ("way_back_minutes", const("WAY_BACK_MINUTES")), ("max_films", const("MAX_FILMS")), ("plain_mb", const("MAX_PLAIN") / 1e6),
                  ("full_mb", const("MAX_FULL") / 1e6), ("room_mb", const("MAX_ROOM") / 1e6), ("premiere_days", const("PREMIERE_DAYS")), ("premiere_len", const("PREMIERE_LEN"))):
    assert F["LIMITS"][key] == want, "LIMITS[%r] is %r on the page and %r in the code" % (key, F["LIMITS"][key], want)

TABLES = ("class_rooms", "class_members", "class_films", "class_pairs", "class_premieres")
real = sorted("%s.%s" % (t, c["name"]) for t in TABLES for c in schema[t]["columns"])
said = sorted([c for cols, _, _ in F["STORED"] for c in cols] + F["LINKS"])
assert real == said, "not on the page: %s; only on the page: %s; twice: %s" % (
    sorted(set(real) - set(said)), sorted(set(said) - set(real)), sorted(set(c for c in said if said.count(c) > 1)))
assert not [t for t in schema if t.startswith("class_") and t not in TABLES and t != "class_packs"], "a new class table: put it on the page"

# the words carry the same numbers
for lang, t in F["TEXT"].items():
    every = " ".join(" ".join(v) if isinstance(v, list) else v for v in t.values())
    L = F["LIMITS"]
    for n in L["days"] + [L["max_days"], L["door_hours"], L["code_len"], L["max_films"], int(L["room_mb"])] + L["premiere_days"]:
        assert re.search(r"\b%s\b" % n, every), "%s: the number %s is missing" % (lang, n)
    assert "\u2014" not in every and "\u2013" not in every
assert set(F["TEXT"]["en"]) == set(F["TEXT"]["fr"]) and all(len(F["TEXT"]["en"][k]) == len(F["TEXT"]["fr"][k]) for k in F["TEXT"]["en"] if isinstance(F["TEXT"]["en"][k], list))

# web addresses: contacted (on the page) or only a link / a name in the text
ONLY_NAMES = {"www.w3.org", "toonyloony.com", "arkvital.com", "addanapp.com", "schema.org", "www.sitemaps.org", "localhost", "127.0.0.1", "www.youtube.com"}
CONTACT = {"prepsto.com": "prepsto.com", "www.youtube-nocookie.com": "youtube-nocookie.com", "api.stripe.com": "stripe.com"}
found = set()
for f in [ROOT / "anvil.yaml"] + [p for d in ("theme", "client_code", "server_code") for p in (ROOT / d).rglob("*") if p.suffix in (".js", ".css", ".py", ".html", ".yaml")]:
    if f.name != "school_facts.py":
        found |= set(h.lower() for h in re.findall(r"(?:https?|wss?):\\?/\\?/([a-zA-Z0-9.-]+[a-zA-Z0-9])", f.read_text(encoding="utf-8", errors="replace")))
new = found - ONLY_NAMES - set(CONTACT)
assert not new, "web addresses the page doesn't name: %s" % sorted(new)
assert set(CONTACT.values()) | {"anvil.works", "accounts.google.com"} == set(F["OUTSIDE"]), "OUTSIDE and the code differ"
yt = [str(p.relative_to(ROOT)) for d in ("theme", "client_code") for p in (ROOT / d).rglob("*") if p.suffix in (".js", ".html", ".py") and "data-yt-film" in p.read_text(encoding="utf-8", errors="replace")]
assert all("Landing" in p or "tl-show" in p for p in yt), "YouTube isn't only on the front page: %s" % yt
print("ALL OK (school privacy page)")
