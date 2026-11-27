from anvil import *

from ._anvil_designer import PickStarterTemplate
from ... import lifetime, state, tl

FREE_STARTERS = ("hero", "stick", "bot")  # lifetime access: the other body types need it once the gate is on


class PickStarter(PickStarterTemplate):
    """The 12 body types (TL.STARTERS), drawn by the engine. Closes with the chosen starter id, or None."""

    def __init__(self, **properties):
        super().__init__(**properties)
        state.heading(self.title_label, 2)
        badge = lifetime.badge()  # "" while unlocked or the gate is off
        self.starters_panel.items = [{"key": s[0], "img": str(tl.TL.starterPic(s[0])),
                                      "label": s[1] + (" 🔒" if badge and s[0] not in FREE_STARTERS else "")}
                                     for s in tl.py_value(tl.TL.STARTERS)]
        self.starters_panel.add_event_handler("x-pick", self._pick)

    def _pick(self, key, **event_args):
        if key not in FREE_STARTERS and not lifetime.gate("Every body type"):
            return
        self.raise_event("x-close-alert", value=key)
