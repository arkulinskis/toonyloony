from anvil import *

from ._anvil_designer import OpenClassTemplate
from ... import router, state


class OpenClass(OpenClassTemplate):
    """Open a class, or change its name, task, stage and end date. Closes with {name, task, days, starter} or None.
    room = the class to change (ClassRoom._room_out), or None for a new one."""

    def __init__(self, room=None, starters=(), days=(7, 14, 30), **properties):
        super().__init__(**properties)
        self.room = room
        state.heading(self.title_label, 2)
        state.set_control_attr(self.name_box, "maxlength", 40)
        state.set_control_attr(self.task_box, "maxlength", 400)
        self.days_drop.items = [("%d days" % d, d) for d in days]
        self.days_drop.selected_value = 14
        self.starter_drop.items = [("No stage, they start with an empty one", "")] + [
            ("%s, made %s" % (state.plural(s["scenes"], "scene"), state.short_date(s["created"])), s["key"]) for s in starters]
        self.starter_part.visible = bool(starters)
        if room:
            self.title_label.text, self.ok_button.text = "Class settings", "Save"
            self.name_box.text, self.task_box.text = room["name"], room["task"]
            if room["starter"] in [s["key"] for s in starters]:
                self.starter_drop.selected_value = room["starter"]
            self.days_drop.items = [("Keep the day it has now", 0)] + [("Erase in %d days from today" % d, d) for d in days]
            self.days_drop.selected_value = 0

    @handle("cancel_button", "click")
    def cancel_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=None)

    @handle("ok_button", "click")
    def ok_button_click(self, **event_args):
        name = (self.name_box.text or "").strip()
        if len(name) < 2:
            state.toast("Give the class a name, for example Room 12.", "error")
            return
        self.raise_event("x-close-alert", value={"name": name, "task": self.task_box.text or "", "days": self.days_drop.selected_value,
                                                 "starter": self.starter_drop.selected_value or ""})
