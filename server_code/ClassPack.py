"""The class pack: one payment for schools, next to lifetime access (Lifetime.py, the same in every app and not changed).

    FREE   one class at a time with up to 12 children: a club, a small group, a trial lesson
    PACK   $49 once: 8 classes at a time with up to 40 children each, plus everything in lifetime access.
           Somebody who already has lifetime access pays the difference.

While no Stripe key is set (Lifetime.gate_on() is False) everybody has the pack's limits and no price is shown anywhere.
Children never see any of this: a full class says "Tell your teacher".

How the purchase is recognised: class_packs remembers which Stripe Checkout Sessions were for a pack. The payment itself is
recorded by Lifetime (lifetime_confirm or its webhook) under the same session id, so capture, refund and disputes in
Admin -> Lifetime sales work for packs too. "Give free" there with the note "class pack" gives one away.
"""
import anvil.server
from anvil.tables import app_tables

from . import common as C
from . import Lifetime

PRICE = 49
FREE_CLASSES, FREE_CHILDREN = 1, 12
PACK_CLASSES, PACK_CHILDREN = 8, 40
MORE_CLASSES = "One class at a time is free. Erase the old one first, or get the class pack."


def _table():
    try:
        return app_tables.class_packs
    except AttributeError:
        return None


def has(user):
    if not Lifetime.gate_on():
        return True
    if user is None:
        return False
    if C.is_admin(user):
        return True
    t = _table()
    sessions = set(r["session"] for r in t.search(user=user)) if t is not None else set()
    s = Lifetime.settings()
    return any(Lifetime._active(r, s) and (r["session"] in sessions if r["session"] else "class pack" in (r["note"] or "").lower())
               for r in app_tables.lifetime_purchases.search(user=user))


def classes(user):
    return PACK_CLASSES if has(user) else FREE_CLASSES


def children(user):
    return PACK_CHILDREN if has(user) else FREE_CHILDREN


def price(user):
    """What this person would pay: the pack, minus lifetime access they already bought."""
    paid = any(Lifetime._active(r, Lifetime.settings()) for r in app_tables.lifetime_purchases.search(user=user)) if user is not None else False
    return PRICE - int(Lifetime.settings()["price"]) if paid else PRICE


def status(user):
    on = Lifetime.gate_on()
    return {"gate": on, "has": has(user), "price": price(user) if on else None, "full": PRICE, "free_classes": FREE_CLASSES,
            "free_children": FREE_CHILDREN, "classes": PACK_CLASSES, "children": PACK_CHILDREN, "test_mode": on and Lifetime.test_mode()}


@anvil.server.callable(require_user=True)
def pack_status():
    return status(C.require_user())


@anvil.server.callable(require_user=True)
def pack_checkout():
    """{url}: the Stripe Checkout page for the class pack."""
    me, t = C.require_user(), _table()
    if t is None or not Lifetime.gate_on():
        return C.fail("Everything is free right now, so there is nothing to buy.")
    if has(me):
        return C.fail("You already have the class pack.")
    s, ref = Lifetime.settings(), Lifetime.user_ref(me)
    origin = (anvil.server.get_app_origin() or "").rstrip("/")
    fields = [("mode", "payment"), ("success_url", origin + "/#lifetime/{CHECKOUT_SESSION_ID}"), ("cancel_url", origin + "/#lifetime-cancelled"),
              ("client_reference_id", ref), ("customer_email", me["email"] or ""), ("payment_method_types[0]", "card"),
              ("line_items[0][quantity]", "1"), ("line_items[0][price_data][currency]", s["currency"]),
              ("line_items[0][price_data][unit_amount]", str(price(me) * 100)),
              ("line_items[0][price_data][product_data][name]", "%s: class pack" % Lifetime.app_name()),
              ("line_items[0][price_data][product_data][description]",
               "One payment: %d classes at a time, up to %d children each, and lifetime access." % (PACK_CLASSES, PACK_CHILDREN)),
              ("payment_intent_data[capture_method]", s["capture"]),
              ("payment_intent_data[description]", "%s class pack" % Lifetime.app_name()),
              ("payment_intent_data[metadata][lifetime]", "1"), ("payment_intent_data[metadata][user]", ref),
              ("metadata[lifetime]", "1"), ("metadata[pack]", "class"), ("allow_promotion_codes", "true")]
    try:
        r = Lifetime._stripe("checkout/sessions", fields)
    except Exception as e:
        print("Class pack checkout failed: %r" % (e,))
        return C.fail("We couldn't reach the payment page. Please try again in a minute.")
    url, sid = (str(r.get("url") or ""), C.text(r.get("id"), 120)) if isinstance(r, dict) else ("", "")
    if not url.startswith("https://") or not sid:
        return C.fail("We couldn't reach the payment page.")
    t.add_row(user=me, session=sid, created=C.now())  # before anybody pays: the payment is recognised by this id
    return C.ok(url=url)
