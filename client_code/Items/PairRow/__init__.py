from anvil import *

from ._anvil_designer import PairRowTemplate


class PairRow(PairRowTemplate):
    """A film two children make together, for one of them. item = ClassRoom._pair_out + {here: has this device the newest one}.
    Asks its panel: x-pair(pair, what) with what = open | pass | stop."""

    def __init__(self, **properties):
        super().__init__(**properties)
        p = self.item
        job = "🕹️ You move the actors" if p["role"] == "mover" else "🎙️ You do the voices"
        self.title_label.text = "%s, with %s" % (p["title"], p["with"] or "your partner")
        self.state_label.text = "%s. %s" % (job, "It's your turn!" if p["turn"] else "Now it's %s's turn." % (p["with"] or "your partner"))
        self.open_button.visible = p["turn"]
        self.open_button.text = "Keep going" if p["here"] else "Open the film"
        self.pass_button.visible = p["turn"] and p["here"]
        self.pass_button.text = "Pass it to %s" % (p["with"] or "your partner")

    def _ask(self, what):
        self.parent.raise_event("x-pair", pair=self.item, what=what)

    @handle("open_button", "click")
    def open_button_click(self, **event_args):
        self._ask("open")

    @handle("pass_button", "click")
    def pass_button_click(self, **event_args):
        self._ask("pass")

    @handle("stop_button", "click")
    def stop_button_click(self, **event_args):
        self._ask("stop")
