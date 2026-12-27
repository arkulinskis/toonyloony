from anvil import *

from ._anvil_designer import MakePremiereTemplate
from ... import state


class MakePremiere(MakePremiereTemplate):
    """Title, a line for the ticket, how long the link works, first names or not. Closes with that as a dict, or None."""

    def __init__(self, films=(), room_name="", voices=False, **properties):
        super().__init__(**properties)
        state.heading(self.title_label, 2)
        state.set_control_attr(self.name_box, "maxlength", 50)
        state.set_control_attr(self.note_box, "maxlength", 80)
        self.name_box.text = "Our film premiere"
        self.days_drop.items = [("1 day", 1), ("3 days", 3), ("7 days", 7)]
        self.days_drop.selected_value = 3
        self.films_label.text = "%s: %s" % (state.plural(len(films), "film"), ", ".join(f["title"] for f in films))
        self.dom_nodes["voices_li"].hidden = not any(f["voices"] or f["pictures"] for f in films)

    @handle("cancel_button", "click")
    def cancel_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=None)

    @handle("ok_button", "click")
    def ok_button_click(self, **event_args):
        self.raise_event("x-close-alert", value={"title": self.name_box.text or "", "note": self.note_box.text or "", "days": self.days_drop.selected_value,
                                                 "names": bool(self.names_check.checked)})
