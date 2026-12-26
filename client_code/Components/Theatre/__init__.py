import anvil.js
from anvil import *

from ._anvil_designer import TheatreTemplate
from ... import tl


class Theatre(TheatreTemplate):
    """The toy theatre (theme/assets/tl-theatre.js) with its buttons. load(movie, chars, caption) puts a movie on; it is
    taken down when the page goes away. Silent until someone presses Sound."""

    def __init__(self, **properties):
        self.ctl = tl.NULL
        self._movie = self._chars = tl.NULL
        super().__init__(**properties)
        self.controls.visible = False
        self._changed_js = anvil.js.report_exceptions(self._changed)

    def load(self, movie, chars, caption=""):
        self._movie, self._chars = movie, chars
        self.caption_label.text = caption
        self.dom_nodes["still"].setAttribute("aria-label", "A toy theatre showing the cartoon %s" % (movie.name or ""))
        tl.TL.theatre.still(self.dom_nodes["still"], movie, chars)
        if self.ctl is not None:
            self.ctl.set(movie, chars)
        else:
            self._start()

    def _start(self):
        opts = tl.js_value({})
        opts.movie, opts.chars, opts.onchange = self._movie, self._chars, self._changed_js
        self.ctl = tl.TL.theatre.mount(self.dom_nodes["host"], opts)
        self.controls.visible = True
        self._changed(self.ctl.state())

    def _changed(self, st):
        play, sound = self.dom_nodes["play"], self.dom_nodes["sound"]
        on = bool(st.playing)
        for node in (play, sound):  # reduced motion: still scenes, stepped through with the arrows
            node.hidden = bool(st.calm)
        play.innerHTML = '<span aria-hidden="true">%s</span>' % ("⏸" if on else "▶")
        play.setAttribute("aria-label", "Pause" if on else "Play")
        play.setAttribute("title", "Pause" if on else "Play")
        heard = bool(st.sound)
        sound.textContent = "🔊 Sound on" if heard else "🔇 Sound off"
        sound.setAttribute("aria-pressed", "true" if heard else "false")

    def prev_click(self, event):
        self.ctl.prev()

    def next_click(self, event):
        self.ctl.next()

    def play_click(self, event):
        self.ctl.toggle()

    def sound_click(self, event):
        self.ctl.mute(bool(self.ctl.state().sound))

    @handle("", "show")
    def form_show(self, **event_args):
        if self.ctl is None and self._movie is not None:
            self._start()

    @handle("", "hide")
    def form_hide(self, **event_args):
        self.stop()

    def stop(self):
        if self.ctl is not None:
            self.ctl.dispose()
            self.ctl = tl.NULL
