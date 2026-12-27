from anvil import *

from ._anvil_designer import SchoolPrivacyTemplate
from ... import router, school_facts, tl


def _esc(s):
    return str(tl.UI.esc(s))


def _list(items):
    return "<ul>%s</ul>" % "".join("<li>%s</li>" % _esc(i) for i in items)


class SchoolPrivacy(SchoolPrivacyTemplate):
    """#school-privacy and #school-privacy/fr: what a class stores, for how long and who sees it, for a principal. The words live in
    client_code/school_facts.py, which tools/testing/test_school_page.py compares with the code. Prints on two pages."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.lang = "fr" if args and args[0] == "fr" else "en"
        t = tl.plain(school_facts.TEXT)[self.lang]
        n = 1 if self.lang == "en" else 2
        rows = "".join("<tr><td>%s</td><td>%s</td></tr>" % (_esc(r[n][0]), _esc(r[n][1])) for r in school_facts.STORED)
        out = [(o[0] if self.lang == "en" else o[1]) for o in school_facts.OUTSIDE.values()]
        html = "<h1>%s</h1><p class='lead'>%s</p>" % (_esc(t["title"]), _esc(t["lead"]))
        html += "<section><h2>%s</h2>%s</section>" % (_esc(t["never"]), _list(t["never_list"]))
        html += "<section><h2>%s</h2>%s</section>" % (_esc(t["device"]), _list(t["device_list"]))
        html += "<section><h2>%s</h2><table><thead><tr><th>%s</th><th>%s</th></tr></thead><tbody>%s</tbody></table><p>%s</p><p>%s</p></section>" % (
            _esc(t["stored"]), _esc(t["what"]), _esc(t["why"]), rows, _esc(t["links"]), _esc(t["error"]))
        for head, items in (("who", t["who_list"]), ("long", t["long_list"]), ("outside", out), ("safety", t["safety_list"])):
            html += "<section><h2>%s</h2>%s</section>" % (_esc(t[head]), _list(items))
        html += "<section><h2>%s</h2><p>%s</p></section><p class='small'>%s toonyloony.com/#school-privacy%s</p>" % (
            _esc(t["yours"]), _esc(t["yours_text"]), _esc(t["dated"]), "/fr" if self.lang == "fr" else "")
        node = self.dom_nodes["art"]
        node.setAttribute("lang", self.lang)
        node.innerHTML = html
        self.print_button.text, self.other_button.text = t["print"], t["other"]

    @handle("print_button", "click")
    def print_button_click(self, **event_args):
        tl.TL.printNode(self.dom_nodes["art"], school_facts.TEXT[self.lang]["title"], "facts")

    @handle("other_button", "click")
    def other_button_click(self, **event_args):
        router.go("school-privacy", "" if self.lang == "fr" else "fr")
