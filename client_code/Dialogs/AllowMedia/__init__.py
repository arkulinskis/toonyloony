from anvil import *

from ._anvil_designer import AllowMediaTemplate
from ... import state

WORDS = {
    "voices": ("Let recorded voices travel?", [
        "A child's voice is personal. Today it stays on the child's own device.",
        "If you switch this on, recordings, uploaded sounds and music go along with every film handed in from now on.",
        "They are stored on ToonyLoony's server until the class is erased. You can hear them, and so can the child's group. The whole class hears them when you show a film, and parents do when you put it in a premiere.",
        "Many schools ask parents first. That is for you to check: we can't do it for you."]),
    "pictures": ("Let own pictures travel?", [
        "Children can use a photo as a background, or turn a paper drawing into a character. Today those stay on the child's own device.",
        "If you switch this on, they go along with every film handed in from now on, and are stored until the class is erased.",
        "Tell the class first: places and drawings are fine, people and house numbers are not. Nothing here checks what is in a picture.",
        "Many schools ask parents first. That is for you to check: we can't do it for you."]),
}


class AllowMedia(AllowMediaTemplate):
    """What it means to let voices or pictures travel, before a teacher switches it on. Closes with True or None."""

    def __init__(self, kind="voices", **properties):
        super().__init__(**properties)
        title, lines = WORDS[kind]
        self.title_label.text = title
        state.heading(self.title_label, 2)
        self.text_label.text = "\n\n".join(lines)
        self.ok_button.enabled = False

    @handle("read_check", "change")
    def read_check_change(self, **event_args):
        self.ok_button.enabled = bool(self.read_check.checked)

    @handle("cancel_button", "click")
    def cancel_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=None)

    @handle("ok_button", "click")
    def ok_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=True)
