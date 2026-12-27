from anvil import *
from anvil.js import window

from ._anvil_designer import PremiereRowTemplate
from ... import router, state, tl


class PremiereRow(PremiereRowTemplate):
    """A premiere that is running. item = ClassRoom._premiere_out. Asks the page: x-premiere(premiere, what) with tickets | poster | down."""

    def __init__(self, **properties):
        super().__init__(**properties)
        p = self.item
        self.name_label.text = p["title"]
        self.sub_label.text = "%s · %s · the link stops on %s at %s" % (state.plural(p["films"], "film"), "with first names" if p["names"] else "no names",
                                                                       tl.TL.room.day(p["expires"]), tl.TL.room.time(p["expires"]))
        state.set_attr(self.open_link, "href", router.href("premiere", p["key"]))

    @handle("copy_button", "click")
    def copy_button_click(self, **event_args):
        url = str(window.location.href).split("#")[0] + router.href("premiere", self.item["key"])
        try:
            window.navigator.clipboard.writeText(url)
            state.toast("Link copied. Send it to the families.", "ok")
        except Exception:
            state.toast(url)

    @handle("tickets_button", "click")
    def tickets_button_click(self, **event_args):
        self.parent.raise_event("x-premiere", premiere=self.item, what="tickets")

    @handle("poster_button", "click")
    def poster_button_click(self, **event_args):
        self.parent.raise_event("x-premiere", premiere=self.item, what="poster")

    @handle("down_button", "click")
    def down_button_click(self, **event_args):
        self.parent.raise_event("x-premiere", premiere=self.item, what="down")
