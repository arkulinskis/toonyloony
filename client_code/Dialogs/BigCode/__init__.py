from anvil import *

from ._anvil_designer import BigCodeTemplate


class BigCode(BigCodeTemplate):
    """A code as big as the screen allows, for the board: the class code, or one child's way back."""

    def __init__(self, title="", code="", lines=(), **properties):
        super().__init__(**properties)
        self.dom_nodes["title"].textContent = title
        self.dom_nodes["code"].textContent = code
        self.dom_nodes["code"].setAttribute("aria-label", " ".join(code))
        self.dom_nodes["lines"].textContent = " ".join(lines)

    @handle("close_button", "click")
    def close_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=None)
