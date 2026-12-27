from anvil import *

from ._anvil_designer import BinTemplate
from ... import state, tl

KIND = {"char": "Character", "movie": "Movie", "scene": "Scene"}


class Bin(BinTemplate):
    """Deleted characters, movies and scenes of this browser (TL.bin). Bring back, or empty it. Closes with True when
    something came back."""

    def __init__(self, **properties):
        super().__init__(**properties)
        state.heading(self.title_label, 2)
        self.back = False
        self.note_label.text = "Things wait here for %d days, in this browser only. Then they go when you next open the bin." % int(tl.TL.bin.DAYS)
        self.things_panel.add_event_handler("x-back", self._back)
        self._draw()

    def _draw(self):
        items = []
        for e in tl.TL.bin.list():
            why = " · " + str(e.why) if e.why else ""
            items.append({"id": str(e.id), "name": str(e.name), "thumb": str(e.thumb or ""), "sub": "%s · %s%s" % (KIND.get(str(e.kind), ""), state.ago(str(e.at)), why)})
        self.things_panel.items = items
        self.empty_label.visible = not items
        self.empty_button.visible = bool(items)

    def _back(self, thing, **event_args):
        if tl.attempt(lambda: tl.TL.bin.restore(thing["id"])) is not None:
            state.toast("%s is back!" % thing["name"], "ok")
            self.back = True
        self._draw()

    @handle("empty_button", "click")
    def empty_button_click(self, **event_args):
        if confirm("Everything in the bin goes away for good.", title="Empty the bin?", buttons=[("Keep it", False), ("Empty it", True)], role="app-dialog"):
            tl.attempt(lambda: tl.TL.bin.empty())
            self._draw()

    @handle("close_button", "click")
    def close_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=self.back)
