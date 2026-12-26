import anvil.server
from anvil import *
from anvil.js import window

from ._anvil_designer import StarterTemplate
from ... import router, state, tl


class Starter(StarterTemplate):
    """#starter/<key>: what a student sees when they open a class story starter: the stage, the goals and one button that
    makes their own copy (guests: in this browser). Always free, no account, nothing about the student is stored."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.data = None
        d = anvil.server.call("starter_get", args[0] if args else "")
        ok = bool(d.get("ok"))
        self.found_part.visible = ok
        self.missing_part.visible = not ok
        if not ok:
            self.missing_label.text = d.get("error") or "Check the link and try again."
            return
        self.data = d["data"]
        words = {m[0]: "%s %s" % (m[1], m[2]) for m in tl.py_value(tl.TL.MISSIONS)}
        goals = [words[g] for g in self.data.get("goals") or [] if g in words]
        self.goals_part.visible = bool(goals)
        for g in goals:
            li = window.document.createElement("li")
            li.textContent = g
            self.dom_nodes["goals"].appendChild(li)

    @handle("", "show")
    def form_show(self, **event_args):
        if self.data:
            movie = tl.TL.starterMovie(tl.js_value(self.data))
            self.theatre.load(movie, tl.js_value({}), state.plural(len(self.data.get("scenes") or []), "scene") + " to fill with your story")

    @handle("start_button", "click")
    def start_button_click(self, **event_args):
        self.start_button.enabled = False
        movie_id = tl.attempt(lambda: tl.TL.saveStarter(tl.js_value(self.data)))
        if movie_id:
            router.go("studio", str(movie_id))
        else:
            self.start_button.enabled = True
