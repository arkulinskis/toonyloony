from anvil import *
from anvil.js import window

from ._anvil_designer import JoinTemplate
from ... import router, state, tl


class Join(JoinTemplate):
    """#join, #join/<code>: a child opens the class door. First the code, then what happens with the work, then a first
    name or an animal name. No account, no email, no age. The server gives this browser a secret (TL.room.keep)."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.code = ""
        self.name_part.visible = False
        self.have_part.visible = False
        have = tl.TL.room.me()
        if have:
            self.have_part.visible = True
            self.have_label.text = "On this device, %s is already in %s." % (have.name, have.room)
        state.set_control_attr(self.code_box, "maxlength", 12)
        state.set_control_attr(self.code_box, "autocapitalize", "characters")
        state.set_control_attr(self.code_box, "autocomplete", "off")
        state.set_control_attr(self.code_box, "spellcheck", "false")
        state.set_control_attr(self.name_box, "maxlength", 20)
        state.set_control_attr(self.name_box, "autocomplete", "off")
        if args:
            self.code_box.text = str(args[0])[:12]
            window.history.replaceState(None, "", "#join")  # the code doesn't stay in the address or the history

    @handle("", "show")
    def form_show(self, **event_args):
        if not self.have_part.visible:
            state.focus(self.code_box)

    def _look(self):
        self.code_button.enabled = False
        r = state.call("class_look", self.code_box.text or "")
        self.code_button.enabled = True
        if not r:
            return
        self.code = self.code_box.text
        if r["back"]:
            self._join("")
            return
        room = r["room"]
        self.code_part.visible, self.name_part.visible = False, True
        self.dom_nodes["room"].textContent = room["name"]
        self.erase_label.text = "Everything here is erased on %s." % tl.TL.room.day(room["erase_at"])
        self.voice_label.text = ("Your teacher switched recordings on: your voice goes along with a film you hand in." if room["voices"]
                                 else "Voices you record stay on this device.")
        state.focus(self.name_box)

    @handle("code_box", "pressed_enter")
    def code_box_pressed_enter(self, **event_args):
        self._look()

    @handle("code_button", "click")
    def code_button_click(self, **event_args):
        self._look()

    @handle("animal_button", "click")
    def animal_button_click(self, **event_args):
        self.name_box.text = str(tl.TL.room.animal())

    @handle("name_box", "pressed_enter")
    def name_box_pressed_enter(self, **event_args):
        self._join(self.name_box.text or "")

    @handle("join_button", "click")
    def join_button_click(self, **event_args):
        self._join(self.name_box.text or "")

    def _join(self, name):
        self.join_button.enabled = False
        r = state.call("class_join", self.code, name)
        self.join_button.enabled = True
        if not r:
            return
        tl.TL.room.keep(tl.js_value({"who": r["who"], "name": r["name"], "room": self.dom_nodes["room"].textContent or "the class", "pairs": {}}))
        router.go("myclass")
