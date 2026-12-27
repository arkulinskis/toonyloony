import json

from anvil import *
from anvil.js import window

from ._anvil_designer import MyClassTemplate
from ... import router, state, tl


class MyClass(MyClassTemplate):
    """#myclass: a child's side of a class: the task, handing films in, films made with a partner, films the teacher shows.
    Who they are lives in this browser only (TL.room.me). Looks for news every few seconds while the page is open."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.room, self.last = {}, ""
        self.kept = tl.py_value(tl.TL.room.me())
        for panel in (self.films_panel, self.shown_panel):
            panel.add_event_handler("x-film", self._film)
        self.pairs_panel.add_event_handler("x-pair", self._pair)
        self.in_part.visible = False
        self.out_part.visible = False
        if not self.kept:
            self._gone("You aren't in a class on this device yet.")
        else:
            self.load(True)

    def _gone(self, why):
        self.in_part.visible, self.out_part.visible = False, True
        self.out_label.text = why
        self.news_timer.interval = 0

    def _who(self):
        return self.kept["who"]

    def load(self, loud=False):
        d = state.call("class_me", self._who()) if loud else state.call_quiet("class_me", self._who())
        if not d:
            if loud:
                self._gone("This class is closed, or you were taken out of it.")
            return
        if d.get("ok") is False:
            tl.TL.room.forget()
            self._gone(d.get("error") or "This class is closed.")
            return
        text = json.dumps(d)
        if text == self.last:
            return
        self.last, self.data, self.room = text, d, d["room"]
        self.in_part.visible = True
        room = d["room"]
        self.dom_nodes["room"].textContent = room["name"]
        self.who_label.text = "You are %s%s" % (d["name"], " in group %s, with %s" % (d["group"], ", ".join(m["name"] for m in d["mates"]) or "nobody else yet") if d["group"] else "")
        self.task_part.visible = bool(room["task"] or room["starter"])
        self.task_label.text = room["task"] or "Your teacher set a stage for you."
        self.starter_link.visible = bool(room["starter"])
        state.set_attr(self.starter_link, "href", router.href("starter", room["starter"]))
        ours = [dict(f, view="mine" if f["mine"] else "group") for f in d["films"] if f["ours"]]
        shown = [dict(f, view="shown") for f in d["films"] if not f["ours"]]
        self.films_panel.items = ours
        self.films_note.text = ("%d of %d films handed in." % (len([f for f in ours if f["mine"]]), d["limit"]) if ours else "Nothing handed in yet.")
        self.shown_part.visible = bool(shown)
        self.shown_panel.items = shown
        pairs = self.kept.get("pairs") or {}
        self.pairs_panel.items = [dict(p, here=(pairs.get(p["uid"]) or {}).get("version") == p["version"]) for p in d["pairs"]]
        self.pair_button.visible = bool(d["mates"])
        self.pair_note.text = ("One of you moves the actors, the other one does the voices. You take turns, each on your own tablet." if d["mates"] else
                               "Together on one tablet: open a movie and press \"Two of us\" in the Story tab. On two tablets: ask your teacher to put you in a group.")
        self.erase_label.text = "Everything in this class is erased on %s. Films on this device stay on this device." % tl.TL.room.day(room["erase_at"])
        self.voices_label.text = ("Your teacher switched recordings on: recorded voices go along with a film you hand in." if room["voices"]
                                  else "Voices you record stay on this device.")
        self.pictures_label.text = ("Your own pictures and paper characters go along too." if room["pictures"]
                                    else "Your own pictures and paper characters stay on this device.")

    @handle("news_timer", "tick")
    def news_timer_tick(self, **event_args):
        if self.kept and not window.document.hidden:
            self.load()

    def _movies(self):
        ms = tl.py_value(tl.TL.store.home().movies) or []
        if not ms:
            state.toast("Make a movie first: My toons, New movie.")
        return ms

    @handle("hand_button", "click")
    def hand_button_click(self, **event_args):
        ms = self._movies()
        if not ms:
            return
        from ...Dialogs.PickMovie import PickMovie
        movie_id = alert(PickMovie(title="Which film do you want to hand in?", movies=ms), buttons=[], large=True, role="app-dialog", dismissible=True)
        if not movie_id:
            return
        self.hand_button.enabled, self.hand_button.text = False, "Handing in..."
        r = tl.send_film(movie_id, self.room, "class_hand_in", self._who(), "THUMB")
        self.hand_button.enabled, self.hand_button.text = True, "📬 Hand in a film"
        if r:
            state.toast("Your teacher has the new version." if r["again"] else "Handed in! Your teacher can watch it now.", "ok")
            tl.TL.confetti()
            self.load(True)

    def _film(self, film, what, **event_args):
        if what == "watch":
            tl.watch_film(tl.class_film("class_see_film", self._who(), film["id"]), film["title"], film["by"])
        elif what == "delete" and confirm("Your teacher can't see it any more. Your own copy on this device stays.", title="Take this film back?",
                                          buttons=[("Cancel", False), ("Take it back", True)], role="app-dialog"):
            state.call("class_take_back", self._who(), film["id"])
            self.load(True)

    # ---- two tablets
    def _note_pair(self, uid, movie_id, version):
        pairs = self.kept.setdefault("pairs", {})
        pairs[uid] = {"movie": movie_id, "version": version}
        tl.TL.room.keep(tl.js_value(self.kept))

    @handle("pair_button", "click")
    def pair_button_click(self, **event_args):
        ms = self._movies()
        if not ms:
            return
        from ...Dialogs.StartPair import StartPair
        r = alert(StartPair(movies=ms, mates=self.data["mates"], voices=self.room["voices"]), buttons=[], role="app-dialog", dismissible=True)
        if not r:
            return
        done = tl.send_film(r[0], self.room, "class_pair_start", self._who(), r[1], r[2])
        if done:
            self._note_pair(done["pair"]["uid"], r[0], 0)
            state.toast("Passed to %s! You'll see it here when it comes back." % done["pair"]["with"], "ok")
            self.load(True)

    def _pair(self, pair, what, **event_args):
        have = (self.kept.get("pairs") or {}).get(pair["uid"]) or {}
        if what == "open":
            if not pair["here"]:
                blob = tl.class_film("class_pair_file", self._who(), pair["uid"])
                movie_id = tl.attempt(lambda: tl.TL.room.adopt(blob, have.get("movie"), tl.js_value({"voices": self.room["voices"], "pictures": self.room["pictures"]}))) if blob is not None else None
                if not movie_id:
                    return
                self._note_pair(pair["uid"], str(movie_id), pair["version"])
                have = {"movie": str(movie_id)}
            router.go("studio", have["movie"])
        elif what == "pass":
            r = tl.send_film(have["movie"], self.room, "class_pair_pass", self._who(), pair["uid"], pair["version"])
            if r:
                self._note_pair(pair["uid"], have["movie"], 0)
                state.toast("Passed to %s!" % pair["with"], "ok")
                self.load(True)
        elif confirm("Both of you keep the copy on your own tablet.", title="Stop making this film together?",
                     buttons=[("Cancel", False), ("Stop", True)], role="app-dialog"):
            state.call("class_pair_stop", self._who(), pair["uid"])
            self.load(True)

    # ---- leaving
    @handle("leave_button", "click")
    def leave_button_click(self, **event_args):
        what = alert("Somebody else needs this tablet? Leave here. Your films stay handed in, and your teacher can give you a code to come back.",
                     title="Leave the class on this device?", role="app-dialog",
                     buttons=[("Stay", None), ("Leave, keep my toons here", "leave"), ("Leave and clear this tablet", "clear")])
        if not what:
            return
        if what == "clear":
            if not confirm("Every movie, character and recording made in this browser goes, also from the bin. Films you handed in stay with your teacher.",
                           title="Clear this tablet?", buttons=[("Cancel", False), ("Clear it", True)], role="app-dialog"):
                return
            tl.attempt(lambda: tl.TL.clearDevice())
        tl.TL.room.forget()
        router.go("join")

    @handle("erase_button", "click")
    def erase_button_click(self, **event_args):
        if confirm("Your name and every film you handed in are deleted from the class. The toons on this device stay.", title="Take everything of mine out?",
                   buttons=[("Cancel", False), ("Take it out", True)], role="app-dialog"):
            state.call("class_leave", self._who())
            tl.TL.room.forget()
            router.go("join")
