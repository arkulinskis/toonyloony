import anvil.server
from anvil import *
from anvil.js import window

from ._anvil_designer import PremiereTemplate
from ... import state, tl


class Premiere(PremiereTemplate):
    """#premiere/<key>: the cinema for families: a poster, the programme and one big "Take your seat". The films come from the
    server only when somebody presses play. The page tells search engines to stay away (noindex) while it is open."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.key = str(args[0]) if args else ""
        self.films = {}
        d = anvil.server.call("premiere_get", self.key)
        self.data = d if d.get("ok") else {}
        self.found_part.visible = bool(self.data)
        self.missing_part.visible = not self.data
        self.player_part.visible = False
        if not self.data:
            self.missing_label.text = d.get("error") or "This premiere is over."
            return
        self.dom_nodes["title"].textContent = d["title"]
        self.note_label.text, self.note_label.visible = d["note"], bool(d["note"])
        self.until_label.text = "On show until %s, %s." % (tl.TL.room.day(d["expires"]), tl.TL.room.time(d["expires"]))
        self.programme_panel.items = [dict(f, no=i + 1) for i, f in enumerate(d["films"])]
        self.programme_panel.add_event_handler("x-play", self._one)
        self.seat_button.visible = bool(d["films"])
        self.empty_label.visible = not d["films"]

    @handle("", "show")
    def form_show(self, **event_args):
        tl.TL.noindex(True)
        if self.data:
            tl.TL.drawShowPoster(self.dom_nodes["poster"], tl.js_value(self.data))

    @handle("", "hide")
    def form_hide(self, **event_args):
        tl.TL.noindex(False)

    def _film(self, f):
        if f["n"] not in self.films:
            blob = tl.class_film("premiere_film", self.key, f["n"])
            film = tl.attempt(lambda: tl.TL.room.open(blob)) if blob is not None else None
            if film is None:
                return None
            film.movie.name = f["title"]
            film.label = ("by " + f["by"]) if f["by"] else ""
            self.films[f["n"]] = film
        return self.films[f["n"]]

    def _play(self, which, name):
        self.seat_button.enabled = False
        films = window.Array()
        for i, f in enumerate(which):
            self.seat_button.text = "The lights go down... %d of %d" % (i + 1, len(which))
            film = self._film(f)
            if film is not None:
                films.push(film)
        self.seat_button.enabled, self.seat_button.text = True, "🎟️ Take your seat"
        if not films.length:
            return
        p = tl.TL.program(films, name, True)
        self.player_part.visible = True
        self.player.load(p.movie, p.chars)
        self.dom_nodes["screen"].scrollIntoView(tl.js_value({"block": "center"}))
        self.player.play()

    def _one(self, film, **event_args):
        self._play([film], "")

    @handle("seat_button", "click")
    def seat_button_click(self, **event_args):
        self._play(self.data.get("films") or [], self.data.get("title") or "")
