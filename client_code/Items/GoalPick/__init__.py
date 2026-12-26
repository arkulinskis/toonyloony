import anvil.js
from anvil import *

from ._anvil_designer import GoalPickTemplate
from ... import state


class GoalPick(GoalPickTemplate):
    """A goal chip for a story starter. item = {key, label, on}. Asks the page: x-pick."""

    def __init__(self, **properties):
        super().__init__(**properties)
        node = anvil.js.get_dom_node(self.btn)
        node.textContent = self.item["label"]
        node.classList.toggle("on", bool(self.item["on"]))
        state.set_attr(self.btn, "aria-pressed", "true" if self.item["on"] else "false")
        state.set_attr(self.btn, "data-key", self.item["key"])

    def btn_click(self, event):
        self.parent.raise_event("x-pick", key=self.item["key"])
