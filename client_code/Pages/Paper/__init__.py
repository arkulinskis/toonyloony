from anvil import *

from ._anvil_designer import PaperTemplate


class Paper(PaperTemplate):
    """#paper: draw it on paper: a photo of a drawing becomes a character (theme/assets/tl-paper.js, all on this device)."""

    waits = True  # router: the screen sets UI_READY itself once it has loaded

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.screen.mount(list(args))
