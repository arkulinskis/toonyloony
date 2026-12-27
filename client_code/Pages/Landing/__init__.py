from anvil import *

from ._anvil_designer import LandingTemplate
from ... import router, state, tl


class Landing(LandingTemplate):
    """#landing: the pitch for visitors (and "About" for members). The toy theatre plays a labelled
    example movie (TL.storyExample); "Take it apart" puts a copy of it in the visitor's studio. Lower down, a before/after
    stage: drag the handle between the storyboard you make and the cartoon you get (TL.show.hero)."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        me = state.me()
        self.guest_cta.visible = not me
        self.member_cta.visible = bool(me)
        self.grown_note.visible = not me

    @handle("", "show")
    def form_show(self, **event_args):
        self.theatre.load(tl.TL.storyExample(), tl.js_value({}), "Our example: The Last Slice")
        d = self.dom_nodes
        tl.TL.show.hero(d["before"], d["after"], d["slider"], d["ba"])
        tl.TL.show.steps(d["step0"], d["step1"], d["step2"])
        tl.TL.paperDemo(d["paper"], d["paper_btn"])

    @handle("apart_button", "click")
    def apart_button_click(self, **event_args):
        self.apart_button.enabled = False
        movie_id = tl.attempt(lambda: tl.TL.copyExample())
        if movie_id:
            router.go("studio", str(movie_id))
        else:
            self.apart_button.enabled = True
