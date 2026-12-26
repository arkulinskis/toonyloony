from anvil import *
from anvil.js import window

from ._anvil_designer import StarterRowTemplate
from ... import router, state, tl


class StarterRow(StarterRowTemplate):
    """One of your class story starters. item = {key, goals, scenes, opens, created, data} (Starters.starter_list).
    Asks the page to delete it: x-delete."""

    def __init__(self, **properties):
        super().__init__(**properties)
        s = self.item
        goals = {m[0]: "%s %s" % (m[1], m[2]) for m in tl.py_value(tl.TL.MISSIONS)}
        place = (s["data"].get("scenes") or [{}])[0].get("bg") or "b:park"
        self.dom_nodes["pic"].src = str(tl.TL.bgPic(place, 320, 180))
        self.name_label.text = "%s · opened %s" % (state.plural(s["scenes"], "scene"), state.plural(s["opens"], "time"))
        self.goals_label.text = " · ".join(goals[g] for g in s["goals"] if g in goals) or "No goals: they decide everything"
        state.set_attr(self.open_link, "href", router.href("starter", s["key"]))

    @handle("copy_button", "click")
    def copy_button_click(self, **event_args):
        url = str(window.location.href).split("#")[0] + router.href("starter", self.item["key"])
        try:
            window.navigator.clipboard.writeText(url)
            state.toast("Link copied. Send it to your class!", "ok")
        except Exception:
            state.toast(url)

    @handle("delete_button", "click")
    def delete_button_click(self, **event_args):
        self.parent.raise_event("x-delete", key=self.item["key"])
