from anvil import *

from ._anvil_designer import ClassFilmTemplate
from ... import state, tl


class ClassFilm(ClassFilmTemplate):
    """A film handed in. item = ClassRoom._film_out + {view: "teacher" | "mine" | "group" | "shown", picked}.
    Asks its panel: x-film(film, what) with what = watch | show | pick | delete | back."""

    def __init__(self, **properties):
        super().__init__(**properties)
        f = self.item
        view = f["view"]
        self.title_label.text = f["title"]
        parts = [f["by"]] + (["Group %s" % f["group"]] if f["group"] and view == "teacher" else []) + [tl.fmt_time(f["dur"])]
        self.by_label.text = " · ".join(p for p in parts if p)
        self.dom_nodes["pic"].src = f["thumb"] or str(tl.TL.bgPic("b:stage", 320, 180))
        self.watch_button.text = "▶ Watch"
        state.set_control_attr(self.watch_button, "aria-label", "Watch %s" % f["title"])
        self.show_button.visible = self.pick_check.visible = view == "teacher"
        self.show_button.text = "👀 Class sees it" if f["shown"] else "Show the class"
        state.set_control_attr(self.show_button, "aria-pressed", "true" if f["shown"] else "false")
        self.show_button.role = ["btn", "btn-sm"] + (["btn-primary"] if f["shown"] else [])
        self.pick_check.checked = bool(f.get("picked"))
        self.delete_button.visible = view in ("teacher", "mine")
        self.delete_button.text = "Delete" if view == "teacher" else "Take it back"
        extra = [w for w, on in (("🎙️ with recordings", f["voices"]), ("🖼️ with own pictures", f["pictures"])) if on]
        self.extra_label.text, self.extra_label.visible = " · ".join(extra), bool(extra)

    def _ask(self, what):
        self.parent.raise_event("x-film", film=self.item, what=what)

    @handle("watch_button", "click")
    def watch_button_click(self, **event_args):
        self._ask("watch")

    def pic_click(self, event):
        self._ask("watch")

    @handle("show_button", "click")
    def show_button_click(self, **event_args):
        self._ask("show")

    @handle("delete_button", "click")
    def delete_button_click(self, **event_args):
        self._ask("delete")

    @handle("pick_check", "change")
    def pick_check_change(self, **event_args):
        self.item["picked"] = self.pick_check.checked
        self._ask("pick")
