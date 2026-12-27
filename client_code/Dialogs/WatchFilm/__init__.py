from anvil import *

from ._anvil_designer import WatchFilmTemplate
from ... import state


class WatchFilm(WatchFilmTemplate):
    """Watch a film of the class (tl.watch_film). film = {movie, chars} from TL.room.open; nothing is saved."""

    def __init__(self, film=None, title="", note="", **properties):
        super().__init__(**properties)
        self.film = film
        self.title_label.text = title or "A cartoon"
        self.note_label.text, self.note_label.visible = note, bool(note)
        state.heading(self.title_label, 2)

    @handle("", "show")
    def form_show(self, **event_args):
        if self.film is not None:
            self.player.load(self.film.movie, self.film.chars)

    @handle("close_button", "click")
    def close_button_click(self, **event_args):
        self.player.stop()
        self.raise_event("x-close-alert", value=None)
