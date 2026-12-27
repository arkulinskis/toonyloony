from anvil import *
from anvil.js import window

from ._anvil_designer import GrownupsTemplate
from ... import lifetime, router, state, tl

FREE_FILMS = 3
MAX_GOALS = 4


class Grownups(GrownupsTemplate):
    """#grownups: tools for teachers and parents, linked from the footer and the account pages, never from the studio menu.
    Story starters (server: Starters.py, members), the film show and printed storyboards (tl-class.js, nothing leaves this
    computer). The price is mentioned here only, and only once payments are switched on (lifetime.gate_on)."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.films = []
        self.goals = ["two", "say", "sound"]
        self.used, self.limit = 0, 1
        me = state.me()
        self.starters_guest.visible = not me
        self.starters_member.visible = bool(me)
        self.show_part.visible = self.player_part.visible = False
        self.goals_panel.add_event_handler("x-pick", self._goal)
        self.starters_panel.add_event_handler("x-delete", self._delete)
        self.films_panel.add_event_handler("x-film", self._film)
        gate = lifetime.gate_on()
        self.price_part.visible = gate and not lifetime.unlocked()
        if gate:
            self.price_label.text = "$%s once" % lifetime.status().get("price")
        self.movies = tl.py_value(tl.TL.store.home().movies) or []
        self.own_button.visible = self.movie_sheet_button.visible = bool(self.movies)
        self.dom_nodes["class_link"].setAttribute("href", "#classes" if me else "#auth/signup")
        self.dom_nodes["class_link"].textContent = "Your classes" if me else "Make a free account (16+)"
        p = (state.call_quiet("pack_status") or {}) if gate and me else {}
        self.pack_part.visible = gate and not p.get("has")
        self.dom_nodes["class_note"].textContent = ("Only you need an account. " + ("One class at a time with up to 12 children is free." if self.pack_part.visible else
                                                    "Up to 40 children in a class."))
        if gate:
            self.pack_label.text = "$%s once" % (p.get("price") or 49)
            self.pack_text.text = ("For schools: 8 classes at a time with up to 40 children each, and everything in lifetime access. No subscription, no price per child. "
                                   "One class at a time with up to 12 children stays free." + (" You already have lifetime access, so you pay the difference." if p.get("price") and p["price"] < 49 else ""))
            self.pack_button.text = "Get the class pack" if me else "Make a free account first"
        self.section = str(args[0]) if args else ""
        self._draw_goals()
        self._draw_films()
        if me:
            self.movie_drop.items = [(m.get("name") or "My cartoon", m["id"]) for m in self.movies]
            self._starters()

    @handle("", "show")
    def form_show(self, **event_args):
        el = window.document.getElementById("gu-" + self.section) if self.section else None
        if el:
            el.scrollIntoView()

    @handle("pack_button", "click")
    def pack_button_click(self, **event_args):
        if not state.me():
            router.go("auth", "signup")
            return
        self.pack_button.enabled = False
        r = state.call("pack_checkout")
        if r:
            window.location.href = r["url"]
        else:
            self.pack_button.enabled = True

    @handle("cards_button", "click")
    def cards_button_click(self, **event_args):
        tl.print_cards()

    def jump_click(self, event):
        el = window.document.getElementById(event.currentTarget.getAttribute("data-to"))
        if el:
            el.scrollIntoView()

    # ---- story starters
    def _draw_goals(self, focus=None):
        self.goals_panel.items = [{"key": m[0], "label": "%s %s" % (m[1], m[2]), "on": m[0] in self.goals}
                                  for m in tl.py_value(tl.TL.MISSIONS)]
        if focus:
            state.refocus(self, focus)

    def _goal(self, key, **event_args):
        if key in self.goals:
            self.goals.remove(key)
        elif len(self.goals) < MAX_GOALS:
            self.goals.append(key)
        else:
            state.toast("Four goals is plenty. Take one out first.")
        self._draw_goals(key)

    def _starters(self):
        d = state.call("starter_list")
        if not d:
            return
        self.starters_panel.items = d["items"]
        self.used, self.limit = len(d["items"]), d["limit"]
        self.make_part.visible = bool(d["ready"]) and bool(self.movies)
        if not d["ready"]:
            self.starters_note.text = "Story starters aren't switched on yet. Please come back in a day or two."
        elif not self.movies:
            self.starters_note.text = "Make a movie first (a place and some actors is enough), then come back here."
        else:
            self.starters_note.text = "%d of %s used." % (self.used, state.plural(self.limit, "story starter"))

    @handle("make_button", "click")
    def make_button_click(self, **event_args):
        if self.used >= self.limit and not lifetime.gate("A second story starter"):
            return
        self.make_button.enabled = False
        r = state.call("starter_create", self.movie_drop.selected_value, self.goals)
        self.make_button.enabled = True
        if r:
            state.toast("Your story starter is ready. Copy its link below.", "ok")
            self._starters()

    def _delete(self, key, **event_args):
        if confirm("The link stops working. Copies that students already made stay theirs.", title="Delete this story starter?",
                   buttons=[("Cancel", False), ("Delete", True)], role="app-dialog"):
            state.call("starter_delete", key)
            self._starters()

    # ---- film show
    def _draw_films(self):
        rows = []
        for i, f in enumerate(self.films):
            pic = tl.TL.movieThumb(f.movie, f.chars, None)
            rows.append({"index": i, "last": i == len(self.films) - 1, "name": str(f.movie.name or "A cartoon"),
                         "sub": tl.fmt_time(tl.TL.movieLength(f.movie)), "pic": str(pic or "")})
        self.films_panel.items = rows
        self.show_part.visible = bool(rows)
        total = sum(float(tl.TL.movieLength(f.movie)) for f in self.films)
        self.films_note.text = ("%s, %s in all." % (state.plural(len(rows), "film"), tl.fmt_time(total)) if rows
                                else "No films yet. Start with a file or one of your own movies.")

    def _film(self, index, what, **event_args):
        f = self.films.pop(index)
        if what != "out":
            self.films.insert(max(0, index + (-1 if what == "up" else 1)), f)
        self._stop()
        self._draw_films()

    def _stop(self):
        self.player.stop()
        self.player_part.visible = False

    @handle("files_button", "click")
    def files_button_click(self, **event_args):
        r = tl.attempt(lambda: tl.TL.openFilms())
        if r is None:
            return
        self.films += list(r.films)
        bad = list(r.bad)
        if bad:
            state.toast("%s couldn't be opened: %s" % (state.plural(len(bad), "file"), ", ".join(str(b) for b in bad[:3])), "error")
        self._stop()
        self._draw_films()

    def _pick_movie(self, title):
        drop = DropDown(items=[(m.get("name") or "My cartoon", m["id"]) for m in self.movies])
        ok = alert(drop, title=title, buttons=[("Cancel", False), ("OK", True)], role="app-dialog")
        return tl.attempt(lambda: tl.TL.ownFilm(drop.selected_value)) if ok else None

    @handle("own_button", "click")
    def own_button_click(self, **event_args):
        f = self._pick_movie("Which movie?")
        if f is not None:
            self.films.append(f)
            self._stop()
            self._draw_films()

    def _program(self):
        """The whole show as one movie, or None (more than 3 films is part of lifetime access)."""
        if len(self.films) > FREE_FILMS and not lifetime.gate("A film show with more than %d films" % FREE_FILMS):
            return None
        films = window.Array()
        for f in self.films:
            films.push(f)
        return tl.TL.program(films, (self.show_name.text or "").strip() or "Our film show", True)

    @handle("play_button", "click")
    def play_button_click(self, **event_args):
        p = self._program()
        if p is not None:
            self.player_part.visible = True
            self.player.load(p.movie, p.chars)
            box = window.document.getElementById("gu-player")
            if box:
                box.scrollIntoView()

    @handle("video_button", "click")
    def video_button_click(self, **event_args):
        p = self._program()
        if p is not None:
            tl.export_video(p.movie, p.chars)

    # ---- storyboard sheets
    @handle("sheet_button", "click")
    def sheet_button_click(self, **event_args):
        tl.TL.printSheets(None, None)

    @handle("movie_sheet_button", "click")
    def movie_sheet_button_click(self, **event_args):
        f = self._pick_movie("Print which movie?")
        if f is not None:
            tl.TL.printSheets(f.movie, f.chars)

    @handle("offer_button", "click")
    def offer_button_click(self, **event_args):
        lifetime.offer()
