from anvil import *

from ._anvil_designer import MoviePickTemplate


class MoviePick(MoviePickTemplate):
    """One movie to tap (Dialogs/PickMovie). item = {key, name, pic}. Tells its panel: x-pick(key)."""

    def __init__(self, **properties):
        super().__init__(**properties)
        self.dom_nodes["name"].textContent = self.item["name"]
        if self.item["pic"]:
            self.dom_nodes["pic"].src = self.item["pic"]

    def pick(self, event):
        self.parent.raise_event("x-pick", key=self.item["key"])
