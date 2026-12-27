import anvil.server
from anvil import *
from anvil.js import window

from ._anvil_designer import ClassesTemplate
from ... import router, state


class Classes(ClassesTemplate):
    """#classes: a teacher's open classes. The price (class pack) shows here only when payments are on, and only as one line
    that links to the grown-ups' page."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.data = state.call("class_list") or dict(ready=None, items=None, pack=None)
        ready = bool(self.data["ready"])
        items = list(self.data["items"] or [])
        self.rooms_panel.items = items
        self.empty_label.visible = not items
        self.empty_label.text = "No open class yet." if ready else "Classes aren't switched on yet. Please come back in a day or two."
        self.open_button.visible = ready
        p = self.data.get("pack") or {}
        self.pack_part.visible = bool(p.get("gate")) and not p.get("has")
        self.pack_label.text = "Free: %s at a time with up to %d children." % ("one class" if p.get("free_classes") == 1 else "%s classes" % p.get("free_classes"), p.get("free_children") or 0)

    @handle("open_button", "click")
    def open_button_click(self, **event_args):
        from ...Dialogs.OpenClass import OpenClass
        starters = (state.call_quiet("starter_list") or {}).get("items") or []
        r = alert(OpenClass(starters=starters, days=self.data["days"]), buttons=[], role="app-dialog", dismissible=True)
        if not r:
            return
        d = state.call("class_open", r["name"], r["task"], r["days"], r["starter"])
        if d:
            router.go("class", d["room"]["key"])
