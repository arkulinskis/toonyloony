from anvil import *

from ._anvil_designer import BinRowTemplate


class BinRow(BinRowTemplate):
    """One thing in the bin. item = {id, name, thumb, sub}. Tells its panel: x-back(thing)."""

    def __init__(self, **properties):
        super().__init__(**properties)
        self.name_label.text = self.item["name"]
        self.sub_label.text = self.item["sub"]
        if self.item["thumb"]:
            self.dom_nodes["pic"].src = self.item["thumb"]

    @handle("back_button", "click")
    def back_button_click(self, **event_args):
        self.back_button.enabled = False
        self.parent.raise_event("x-back", thing=self.item)
