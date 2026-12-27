from anvil import *

from ._anvil_designer import PickMovieTemplate
from ... import state


class PickMovie(PickMovieTemplate):
    """Tap one of the movies on this device. Closes with its id, or None. movies = TL.store.home().movies as dicts."""

    def __init__(self, title="Which movie?", movies=(), **properties):
        super().__init__(**properties)
        self.title_label.text = title
        state.heading(self.title_label, 2)
        self.movies_panel.add_event_handler("x-pick", self._pick)
        self.movies_panel.items = [{"key": m["id"], "name": m.get("name") or "My cartoon", "pic": m.get("thumb") or ""} for m in movies]

    def _pick(self, key, **event_args):
        self.raise_event("x-close-alert", value=key)

    @handle("cancel_button", "click")
    def cancel_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=None)
