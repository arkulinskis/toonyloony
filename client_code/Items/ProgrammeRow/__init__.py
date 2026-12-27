from anvil import *

from ._anvil_designer import ProgrammeRowTemplate
from ... import tl


class ProgrammeRow(ProgrammeRowTemplate):
    """A film of the premiere. item = {n, no, title, by, thumb, dur}. Asks the page: x-play(film)."""

    def __init__(self, **properties):
        super().__init__(**properties)
        f = self.item
        self.dom_nodes["title"].textContent = f["title"]
        self.dom_nodes["sub"].textContent = " · ".join(x for x in (f["by"], tl.fmt_time(f["dur"])) if x)

    def play(self, event):
        self.parent.raise_event("x-play", film=self.item)
