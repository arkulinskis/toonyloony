from anvil import *

from ._anvil_designer import RoomRowTemplate
from ... import router, state, tl


class RoomRow(RoomRowTemplate):
    """One of your open classes. item = ClassRoom._room_out."""

    def __init__(self, **properties):
        super().__init__(**properties)
        r = self.item
        self.name_label.text = r["name"]
        self.sub_label.text = "%s · erased on %s" % ("1 child" if r["children"] == 1 else "%d children" % r["children"], tl.TL.room.day(r["erase_at"]))
        state.set_attr(self.open_link, "href", router.href("class", r["key"]))
