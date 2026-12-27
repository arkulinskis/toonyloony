from anvil import *

from ._anvil_designer import ChildChipTemplate
from ... import state


class ChildChip(ChildChipTemplate):
    """A child in the class overview. item = {uid, name, group, films}. Asks the page: x-child(child)."""

    def __init__(self, **properties):
        super().__init__(**properties)
        c = self.item
        self.dom_nodes["name"].textContent = c["name"]
        self.dom_nodes["sub"].textContent = ("Group %s · " % c["group"] if c["group"] else "") + (state.plural(c["films"], "film") if c["films"] else "nothing yet")
        self.dom_nodes["root"].classList.toggle("done", bool(c["films"]))

    def btn_click(self, event):
        self.parent.raise_event("x-child", child=self.item)
