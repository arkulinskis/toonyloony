from anvil import *

from ._anvil_designer import StartPairTemplate
from ... import state


class StartPair(StartPairTemplate):
    """Two children, two tablets: which movie, with whom, who does what. Closes with (movie id, partner uid, role) or None."""

    def __init__(self, movies=(), mates=(), voices=False, **properties):
        super().__init__(**properties)
        state.heading(self.title_label, 2)
        self.movie_drop.items = [(m.get("name") or "My cartoon", m["id"]) for m in movies]
        self.mate_drop.items = [(m["name"], m["uid"]) for m in mates]
        self.role_drop.items = [("I move the actors", "mover"), ("I do the voices", "voice")]
        self.voice_note.visible = not voices

    @handle("cancel_button", "click")
    def cancel_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=None)

    @handle("ok_button", "click")
    def ok_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=(self.movie_drop.selected_value, self.mate_drop.selected_value, self.role_drop.selected_value))
