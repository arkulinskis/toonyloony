from anvil import *

from ._anvil_designer import FilmRowTemplate
from ... import state


class FilmRow(FilmRowTemplate):
    """A film in the film show. item = {index, last, name, sub, pic}. Asks the page: x-film (index, what)."""

    def __init__(self, **properties):
        super().__init__(**properties)
        f = self.item
        self.dom_nodes["pic"].src = f["pic"]
        self.name_label.text = "%d. %s" % (f["index"] + 1, f["name"])
        self.len_label.text = f["sub"]
        self.up_button.enabled = f["index"] > 0
        self.down_button.enabled = not f["last"]
        for b, word in ((self.up_button, "Earlier"), (self.down_button, "Later"), (self.remove_button, "Take out")):
            state.set_control_attr(b, "aria-label", "%s: %s" % (word, f["name"]))

    @handle("up_button", "click")
    def up_button_click(self, **event_args):
        self.parent.raise_event("x-film", index=self.item["index"], what="up")

    @handle("down_button", "click")
    def down_button_click(self, **event_args):
        self.parent.raise_event("x-film", index=self.item["index"], what="down")

    @handle("remove_button", "click")
    def remove_button_click(self, **event_args):
        self.parent.raise_event("x-film", index=self.item["index"], what="out")
