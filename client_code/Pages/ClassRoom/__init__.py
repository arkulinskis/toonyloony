import json

from anvil import *
from anvil.js import window

from ._anvil_designer import ClassRoomTemplate
from ... import router, state, tl


class ClassRoom(ClassRoomTemplate):
    """#class/<key>: the teacher's overview of one class: the code and the door, children and groups, films handed in,
    download of everything, the premiere, and the switches (recordings, pictures, the day it is erased)."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.key = str(args[0]) if args else ""
        self.room, self.last, self.picked = {}, "", set()
        self.children_panel.add_event_handler("x-child", self._child)
        self.films_panel.add_event_handler("x-film", self._film)
        self.premieres_panel.add_event_handler("x-premiere", self._premiere)
        self.size_drop.items = [("in twos", 2), ("in threes", 3), ("in fours", 4), ("in fives", 5), ("without groups", 0)]
        self.found_part.visible = False
        d = state.call("class_get", self.key)
        self.missing_part.visible = not d
        if d:
            self.found_part.visible = True
            self.draw(d["room"])
        else:
            self.news_timer.interval = 0

    def _took(self, d):
        """Every change answers with the class as it is now."""
        if d and d.get("room"):
            self.draw(d["room"])
        return d

    def draw(self, room):
        text = json.dumps([room, sorted(self.picked)])
        if text == self.last:
            return
        self.last, self.room = text, room
        self.dom_nodes["name"].textContent = room["name"]
        self.dom_nodes["code"].textContent = room["code"]
        self.dom_nodes["code"].setAttribute("aria-label", "Class code " + " ".join(room["code"]))
        self.door_label.text = ("The door is open until %s, then it closes by itself." % tl.TL.room.time(room["door_until"]) if room["door"] else
                                "The door is closed. Children who are in can go on working.")
        self.door_button.text = "Close the door" if room["door"] else "Open the door for 2 hours"
        self.erase_label.text = "Everything here is erased on %s." % tl.TL.room.day(room["erase_at"])
        kids = room["children"]
        self.children_panel.items = sorted(kids, key=lambda c: (int(c["group"] or 99), c["name"].lower()))
        done = len([c for c in kids if c["films"]])
        self.children_note.text = ("%d of %d children handed something in. Room for %d." % (done, len(kids), room["seats"]) if kids else
                                   "Nobody is in yet. Write the code on the board.")
        self.group_row.visible = len(kids) > 1
        films = room["films"]
        ids = set(f["id"] for f in films)
        self.picked = set(i for i in self.picked if i in ids)
        self.films_panel.items = [dict(f, view="teacher", picked=f["id"] in self.picked) for f in films]
        self.films_note.text = ("%s. The class box holds %s of %d MB." % (state.plural(len(films), "film"), max(0.1, round(room["used"] / 1e6, 1)) if room["used"] else 0, room["max"] // 1000000)
                                if films else "Films appear here by themselves when children hand them in.")
        self.zip_button.visible = bool(films)
        self.pairs_label.visible = bool(room["pairs"])
        self.pairs_label.text = "Made together right now: " + ", ".join("%s (%s and %s)" % (p["title"], p["a"], p["b"]) for p in room["pairs"])
        self._draw_pick()
        self.premieres_panel.items = room["premieres"]
        self.voices_button.text = "Switch off" if room["voices"] else "Switch on"
        self.voices_label.text = ("On: recordings travel with a film and are stored until the class is erased." if room["voices"] else
                                  "Off: recordings stay on the children's devices. Speech bubbles and Toony talk travel.")
        self.pictures_button.text = "Switch off" if room["pictures"] else "Switch on"
        self.pictures_label.text = ("On: own pictures and paper characters travel with a film." if room["pictures"] else
                                    "Off: own pictures and paper characters stay on the children's devices.")

    def _draw_pick(self):
        n = len(self.picked)
        self.premiere_button.enabled = n > 0
        self.premiere_button.text = "Open a cinema with %s" % state.plural(n, "film") if n else "Tick films first"

    @handle("news_timer", "tick")
    def news_timer_tick(self, **event_args):
        if window.document.hidden or window.document.querySelector(".modal.in, .modal.show"):
            return
        d = state.call_quiet("class_get", self.key)
        if d and d.get("room"):
            self.draw(d["room"])

    # ---- the code and the door
    @handle("board_button", "click")
    def board_button_click(self, **event_args):
        from ...Dialogs.BigCode import BigCode
        if not self.room["door"]:
            self._took(state.call("class_set", self.key, {"door": True}))
        alert(BigCode(title=self.room["name"], code=self.room["code"], lines=["Type a first name or an animal name. No last names."]),
              buttons=[], large=True, role="app-dialog", dismissible=True)

    @handle("door_button", "click")
    def door_button_click(self, **event_args):
        self._took(state.call("class_set", self.key, {"door": not self.room["door"]}))

    @handle("code_button", "click")
    def code_button_click(self, **event_args):
        if confirm("The old code stops working. Children who are in stay in.", title="Make a new code?", buttons=[("Cancel", False), ("New code", True)], role="app-dialog"):
            self._took(state.call("class_set", self.key, {"code": True}))

    # ---- children
    def _child(self, child, **event_args):
        from ...Dialogs.ChildMenu import ChildMenu
        r = alert(ChildMenu(child=child), buttons=[], role="app-dialog", dismissible=True)
        if not r:
            return
        if r.get("back"):
            d = state.call("class_way_back", self.key, child["uid"])
            if d:
                from ...Dialogs.BigCode import BigCode
                alert(BigCode(title="Way back for %s" % d["name"], code=d["code"],
                              lines=["Works once, for %d minutes. The old tablet is signed out." % d["minutes"]]), buttons=[], role="app-dialog", dismissible=True)
            return
        self._took(state.call("class_child", self.key, child["uid"], r))

    @handle("groups_button", "click")
    def groups_button_click(self, **event_args):
        if any(c["group"] for c in self.room["children"]) and not confirm(
                "Everybody gets a new group. Films move with their maker, and films two children are making together stop.",
                title="Shuffle the groups?", buttons=[("Cancel", False), ("Shuffle", True)], role="app-dialog"):
            return
        self._took(state.call("class_groups", self.key, self.size_drop.selected_value))

    # ---- films
    def _film(self, film, what, **event_args):
        if what == "watch":
            tl.watch_film(tl.class_film("class_film_file", self.key, film["id"]), film["title"], film["by"])
        elif what == "show":
            self._took(state.call("class_film", self.key, film["id"], {"shown": not film["shown"]}))
        elif what == "pick":
            if film["picked"]:
                self.picked.add(film["id"])
            else:
                self.picked.discard(film["id"])
            self._draw_pick()
        elif confirm("%s's own copy stays on their device." % (film["by"] or "The child"), title='Delete "%s"?' % film["title"],
                     buttons=[("Cancel", False), ("Delete", True)], role="app-dialog"):
            self._took(state.call("class_film", self.key, film["id"], {"delete": True}))

    @handle("zip_button", "click")
    def zip_button_click(self, **event_args):
        self.zip_button.enabled = False
        films, missed = window.Array(), 0
        todo = self.room["films"]
        try:
            for i, f in enumerate(todo):
                self.zip_button.text = "Fetching film %d of %d..." % (i + 1, len(todo))
                blob = tl.class_film("class_film_file", self.key, f["id"])
                if blob is None:
                    missed += 1
                    continue
                x = tl.js_value({"info": f})
                x.blob = blob
                films.push(x)
            self.zip_button.text = "Packing..."
            r = tl.attempt(lambda: tl.TL.room.bundle(tl.js_value(self.room), films))
            if r is not None:
                tl.TL.download(r.blob, r.name)
                state.toast("Saved %s (%s MB): the films, a poster of each and a list.%s" % (
                    r.name, r.mb, " %s couldn't be fetched, try again." % state.plural(missed, "film") if missed else ""), "error" if missed else "ok")
        finally:
            self.zip_button.enabled, self.zip_button.text = True, "Download everything (.zip)"

    # ---- the premiere
    @handle("premiere_button", "click")
    def premiere_button_click(self, **event_args):
        from ...Dialogs.MakePremiere import MakePremiere
        films = [f for f in self.room["films"] if f["id"] in self.picked]
        r = alert(MakePremiere(films=films, room_name=self.room["name"]), buttons=[], role="app-dialog", dismissible=True)
        if not r:
            return
        d = self._took(state.call("premiere_make", self.key, r["title"], r["note"], [f["id"] for f in reversed(films)], r["days"], r["names"]))
        if d:
            state.toast("The cinema is open. Copy the link or print the tickets.", "ok")

    def _premiere(self, premiere, what, **event_args):
        if what == "down":
            if confirm("The link stops working right away.", title="Take this premiere down?", buttons=[("Cancel", False), ("Take it down", True)], role="app-dialog"):
                self._took(state.call("premiere_down", self.key, premiere["key"]))
            return
        d = state.call("premiere_get", premiere["key"])
        if not d:
            return
        d["code"] = premiere["key"]
        if what == "tickets":
            tl.TL.printTickets(tl.js_value(d))
        else:
            tl.attempt(lambda: tl.TL.saveShowPoster(tl.js_value(d)))

    # ---- the switches
    def _allow(self, kind):
        if self.room[kind]:
            self._took(state.call("class_set", self.key, {kind: False}))
            state.toast("Off from now on. Films that are already here keep theirs until you delete them or the class is erased.")
            return
        from ...Dialogs.AllowMedia import AllowMedia
        if alert(AllowMedia(kind=kind), buttons=[], role="app-dialog", dismissible=True):
            self._took(state.call("class_set", self.key, {kind: True}))

    @handle("voices_button", "click")
    def voices_button_click(self, **event_args):
        self._allow("voices")

    @handle("pictures_button", "click")
    def pictures_button_click(self, **event_args):
        self._allow("pictures")

    @handle("settings_button", "click")
    def settings_button_click(self, **event_args):
        from ...Dialogs.OpenClass import OpenClass
        starters = (state.call_quiet("starter_list") or {}).get("items") or []
        r = alert(OpenClass(room=self.room, starters=starters), buttons=[], role="app-dialog", dismissible=True)
        if r:
            if not r["days"]:
                r.pop("days")
            self._took(state.call("class_set", self.key, r))

    @handle("erase_button", "click")
    def erase_button_click(self, **event_args):
        if confirm("All names, groups, films and premieres of %s are deleted now. This can't be undone. Download everything first if you want to keep it." % self.room["name"],
                   title="Erase this class?", buttons=[("Cancel", False), ("Erase everything", True)], role="app-dialog"):
            state.call("class_erase", self.key)
            state.toast("Erased.", "ok")
            router.go("classes")
