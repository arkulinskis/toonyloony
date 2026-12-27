from anvil import *

from ._anvil_designer import ChildMenuTemplate
from ... import state


class ChildMenu(ChildMenuTemplate):
    """One child in a class, for the teacher. Closes with {"name", "group"} | {"back": True} | {"out": True} | None."""

    def __init__(self, child=None, **properties):
        super().__init__(**properties)
        self.child = dict(child or {})
        self.title_label.text = str(self.child.get("name") or "")
        state.heading(self.title_label, 2)
        state.set_control_attr(self.name_box, "maxlength", 20)
        self.name_box.text = str(self.child.get("name") or "")
        self.group_drop.items = [("No group", "")] + [("Group %d" % n, str(n)) for n in range(1, 13)]
        self.group_drop.selected_value = str(self.child.get("group") or "")

    @handle("cancel_button", "click")
    def cancel_button_click(self, **event_args):
        self.raise_event("x-close-alert", value=None)

    @handle("ok_button", "click")
    def ok_button_click(self, **event_args):
        self.raise_event("x-close-alert", value={"name": self.name_box.text or "", "group": self.group_drop.selected_value or ""})

    @handle("back_button", "click")
    def back_button_click(self, **event_args):
        self.raise_event("x-close-alert", value={"back": True})

    @handle("out_button", "click")
    def out_button_click(self, **event_args):
        n = self.child["films"]
        if confirm("%s and %s are deleted. The child's own copies stay on their device." % (str(self.child.get("name") or ""), state.plural(n, "film")) if n else
                   "They can join again with the class code while the door is open.", title="Take %s out of the class?" % str(self.child.get("name") or ""),
                   buttons=[("Cancel", False), ("Take out", True)], role="app-dialog"):
            self.raise_event("x-close-alert", value={"out": True})
