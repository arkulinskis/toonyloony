from anvil import *

from ._anvil_designer import LessonTemplate
from ... import lesson_text, router, tl


def _esc(s):
    return str(tl.UI.esc(s))


def _list(items):
    return "<ul>%s</ul>" % "".join("<li>%s</li>" % _esc(i) for i in items)


def sheet_html(t):
    head = "<td></td>" + "".join("<th scope='col'>%s</th>" % _esc(x) for x in t["levels"])
    rows = "".join("<tr><th scope='row'>%s</th>%s</tr>" % (_esc(m[0]), "".join("<td><i class='box'></i>%s</td>" % _esc(x) for x in m[1])) for m in t["marks"])
    return ("<h2>%s</h2><div class='lines'><span>%s</span><span>%s</span></div><table class='marks'><thead><tr>%s</tr></thead><tbody>%s</tbody></table>"
            "<div class='lines two'><span>%s</span><span>%s</span></div>") % (_esc(t["sheet"]), _esc(t["group"]), _esc(t["film"]), head, rows, _esc(t["good"]), _esc(t["next"]))


class Lesson(LessonTemplate):
    """#lesson and #lesson/fr: the lesson in four parts with timing, and a marking sheet (words: client_code/lesson_text.py)."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.lang = "fr" if args and args[0] == "fr" else "en"
        t = self.t = tl.plain(lesson_text.LESSON)[self.lang]
        html = "<h1>%s</h1><p class='lead'>%s</p><div class='pair'><section><h2>%s</h2>%s</section><section><h2>%s</h2>%s</section></div>" % (
            _esc(t["title"]), _esc(t["lead"]), _esc(t["need"]), _list(t["need_list"]), _esc(t["start"]), _list(t["start_list"]))
        for i, p in enumerate(t["parts"]):
            steps = "".join("<li><b style='--w:%s'>%d</b><span>%s</span></li>" % (m, m, _esc(s)) for m, s in p["steps"])
            html += "<section class='part'><h2>%d. %s <small>%d %s</small></h2><p class='goal'>%s</p><ol class='steps'>%s</ol><p class='stuck'><b>%s</b> %s</p></section>" % (
                i + 1, _esc(p["name"]), p["min"], _esc(t["minutes"]), _esc(p["goal"]), steps, _esc(t["stuckword"]), _esc(p["stuck"]))
        html += "<section><h2>%s</h2>%s</section>" % (_esc(t["home"]), _list(t["home_list"]))
        self.dom_nodes["art"].innerHTML = html
        self.dom_nodes["sheet"].innerHTML = sheet_html(t)
        for n in ("art", "sheet"):
            self.dom_nodes[n].setAttribute("lang", self.lang)
        self.print_button.text, self.sheet_button.text = t["print"], t["printsheet"]
        self.cards_button.text, self.board_button.text, self.other_button.text = t["cards"], t["board"], t["other"]

    @handle("print_button", "click")
    def print_button_click(self, **event_args):
        tl.TL.printNode(self.dom_nodes["art"], self.t["title"], "facts")

    @handle("sheet_button", "click")
    def sheet_button_click(self, **event_args):
        tl.TL.printNode(self.dom_nodes["sheet"], self.t["sheet"], "facts")

    @handle("cards_button", "click")
    def cards_button_click(self, **event_args):
        tl.print_cards(self.lang)

    @handle("board_button", "click")
    def board_button_click(self, **event_args):
        tl.TL.printSheets(None, None, self.lang)

    @handle("other_button", "click")
    def other_button_click(self, **event_args):
        router.go("lesson", "" if self.lang == "fr" else "fr")
