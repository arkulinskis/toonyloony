/* tl-helper: small-hands helpers for the three editors.
     TL.helper(view, next)       the little helper: when nothing happened for a while it jumps in beside the next step and mimes it with
                                 a pointing hand (tap, or press and drag). No words on the screen. One tap on it switches it off for good
                                 (TL.helper.set(true) brings it back). next() -> {el | at: [x, y], act: 'tap' | 'drag', by: 90 (px), say} or null
     TL.undoer(o)                undo for the character and move editors: {changed(), undo(), redo(), can(), canRedo(), keep()}
                                 o = {key, get() -> plain data, set(data)}; steps survive a reload (TL.steps)
     TL.sig(o)                   a fingerprint of a document that doesn't care about key order, names or times
     TL.makeSequel(movieId)      "part two": same cast, look, shape and song, everybody where they ended. Resolves the new id
     TL.toBin(kind, id)          moves a character or movie to the bin (TL.bin). Resolves its name */
(function () {
  'use strict';
  var TL = window.TL = window.TL || {}, WAIT = 14000;

  function calm() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  TL.helper = function (view, next) {
    var box = null, last = Date.now(), T = 0, raf = 0, cv = null, ch = null, moves = { tap: 'wave', drag: 'cheer' };
    function hide() { cancelAnimationFrame(raf); if (box) box.remove(); box = null; }
    function poke() { last = Date.now(); hide(); }
    function show(s) {
      var r = s.el ? s.el.getBoundingClientRect() : { left: s.at[0], top: s.at[1], width: 0, height: 0 };
      if (s.el && (!r.width || r.bottom < 0 || r.top > innerHeight)) { if (s.tried) return; s.el.scrollIntoView({ block: 'center', inline: 'center', behavior: calm() ? 'auto' : 'smooth' }); s.tried = 1; setTimeout(function () { if (Date.now() - last > WAIT) show(s); }, 600); return; }
      hide();
      var x = r.left + r.width / 2, y = r.top + r.height * (s.el ? .62 : 0), left = x > innerWidth / 2;
      box = document.createElement('div'); box.className = 'hp';
      box.innerHTML = '<span class="hp-hand ' + s.act + '" style="--by:' + (s.by || 90) + 'px;left:' + x + 'px;top:' + y + 'px" aria-hidden="true">👆</span>' +
        '<button type="button" class="hp-who" style="left:' + TL.clamp(left ? x - 128 : x + 36, 6, innerWidth - 96) + 'px;top:' + TL.clamp(y - 34, 70, innerHeight - 104) + 'px" aria-label="Your helper: ' + UI.esc(s.say) + ' Press to send the helper away."><canvas width="176" height="176" aria-hidden="true"></canvas><i aria-hidden="true">×</i></button>';
      view.appendChild(box);
      cv = box.querySelector('canvas'); ch = ch || TL.PRESETS.p_biscuit || TL.PRESET_LIST[0];
      box.querySelector('button').addEventListener('click', function (e) { e.stopPropagation(); TL.helper.set(false); hide(); UI.toast('👋 Bye! You find the helper again in the Scene tab.'); });
      var t0 = performance.now();
      (function draw(now) {
        if (!box) return;
        var c = cv.getContext('2d'), t = calm() ? 0 : Math.max(0, (now || t0) - t0) / 1000, an = TL.findAnim(ch, calm() ? 'idle' : moves[s.act]) || ch.anims[0], bb = TL.bounds(ch, {}), k = Math.min(136 / bb.w, 136 / bb.h), jump = Math.abs(Math.sin(t * 5)) * (t % 3 < 1.3 ? 10 : 0);
        c.clearRect(0, 0, 176, 176); TL.drawChar(c, ch, TL.animPose(ch, an, t, 1), { x: 88 - (bb.x + bb.w / 2) * k, y: 88 - (bb.y + bb.h / 2) * k - jump, s: k, t: t, flip: left ? false : true });
        if (!calm()) raf = requestAnimationFrame(draw);
      })(t0);
    }
    function look() {
      if (document.hidden || !view.isConnected || !TL.helper.on() || box || Date.now() - last < WAIT || document.querySelector('.ui-modal-wrap, .modal.in, .modal.show')) return;
      var a = document.activeElement; if (a && a.matches && a.matches('input:not([type=range]):not([type=checkbox]), textarea')) return;
      var s = null; try { s = next(); } catch (e) { console.warn('helper', e); }
      if (s && (s.el || s.at)) show(s);
    }
    ['pointerdown', 'keydown', 'wheel'].forEach(function (n) { document.addEventListener(n, poke0, true); });
    function poke0(e) { if (box && box.querySelector('.hp-who').contains(e.target)) return; poke(); }
    window.addEventListener('scroll', gone, true); window.addEventListener('resize', gone);
    function gone() { if (box) hide(); }
    T = setInterval(look, 1000);
    return { poke: poke, now: function () { last = 0; look(); }, destroy: function () { clearInterval(T); hide(); ['pointerdown', 'keydown', 'wheel'].forEach(function (n) { document.removeEventListener(n, poke0, true); }); window.removeEventListener('scroll', gone, true); window.removeEventListener('resize', gone); } };
  };
  TL.helper.on = function () { return UI.store.get('helper', true) !== false; };
  TL.helper.set = function (v) { UI.store.set('helper', !!v); };

  function sorted(v) { if (Array.isArray(v)) return v.map(sorted); if (v && typeof v === 'object') { var o = {}; Object.keys(v).sort().forEach(function (k) { if (['thumb', 'updated', 'name', 'titleCast', '_pic'].indexOf(k) < 0 && v[k] !== undefined) o[k] = sorted(v[k]); }); return o; } return v; }
  TL.sig = function (o) { var s = JSON.stringify(sorted(o)); return s.length + ':' + TL.hash(s); };

  TL.undoer = function (o) {
    var hist = [], future = [], cur = JSON.stringify(o.get()), at = 0;
    function put(s) { cur = s; o.set(JSON.parse(s)); at = 0; }
    TL.steps.get(o.key).then(function (r) { if (r && !hist.length && r.now === TL.sig(JSON.parse(cur))) { hist = r.hist || []; future = r.future || []; if (o.ready) o.ready(); } });
    return {
      changed: function () {
        var s = JSON.stringify(o.get()); if (s === cur) return;
        var slide = window.event && window.event.type === 'input';
        if (!slide || Date.now() - at > 700) { hist.push(cur); if (hist.length > 60) hist.shift(); }  // one pull on a slider is one step
        at = Date.now(); cur = s; future = [];
      },
      undo: function () { if (!hist.length) return false; future.push(cur); put(hist.pop()); return true; },
      redo: function () { if (!future.length) return false; hist.push(cur); put(future.pop()); return true; },
      can: function () { return !!hist.length; }, canRedo: function () { return !!future.length; },
      keep: function () { return TL.steps.put(o.key, hist, future, TL.sig(JSON.parse(cur))); }
    };
  };

  function partName(n) {
    var m = /^(.*?),? *(?:part|episode)? *(\d{1,2})$/i.exec(n), base = m && m[1] ? m[1] : n, no = m && m[1] ? +m[2] + 1 : 2;
    return base.slice(0, 50).trim() + ', part ' + no;
  }
  TL.makeSequel = function (id) {
    return Promise.all([TL.store.getMovie(id), TL.store.chars()]).then(function (r) {
      if (!r[0]) throw Object.assign(new Error('That movie isn\'t here any more.'), { uiApi: true });
      var from = TL.splitMovie(TL.clone(r[0].movie)), chars = TL.charMap(r[1]), name = partName(from.head.name || 'My cartoon'), acts = from.scenes.filter(function (s) { return s.actors.length; }), end = acts[acts.length - 1] || from.scenes[0];
      var head = { id: TL.uid('m'), name: name };
      if (from.head.format) head.format = from.head.format; if (from.head.song) head.song = from.head.song;
      Object.keys(from.head).forEach(function (k) { if (/^look|^v$/.test(k)) head[k] = from.head[k]; });
      var seen = {}, cast = [];
      end.actors.forEach(function (a) { var e = TL.actorAt(a, end.dur), c = TL.clone(a); c.x = TL.clamp(e.x, 90, TL.W - 90); c.y = TL.clamp(e.y, 120, TL.H - 40); c.flip = e.f < 0; cast.push(c); seen[a.char + '|' + a.name] = 1; });
      var here = cast.length;
      acts.forEach(function (s) { s.actors.forEach(function (a) { var k = a.char + '|' + a.name; if (seen[k] || TL.isProp(TL.charFor(chars, a.char))) return; seen[k] = 1; var c = TL.clone(a), n = cast.length - here; c.x = 180 + (n * 190) % 920; c.y = TL.GROUND + 30; cast.push(c); }); });
      cast.forEach(function (c) { c.takes = []; });
      function scene(o) { return Object.assign({ dur: 10, bg: end.bg, actors: [], clips: [], bubbles: [], cut: 'cut' }, end.fx != null ? { fx: end.fx } : {}, end.look3d ? { look3d: TL.clone(end.look3d) } : {}, end.depth === false ? { depth: false } : {}, o); }
      var scenes = [scene({ dur: 4, title: { text: name, by: '', style: 'big' } }), scene({ actors: cast, cut: 'curtain' })].map(function (s) { return TL.dressScene(s, head); });
      var doc = TL.joinMovie(head, scenes);
      return TL.loadPictures(doc).then(function () {
        try { doc.thumb = TL.movieThumb(doc, chars, 5); } catch (e) { console.warn('sequel still', e); }
        return TL.store.saveMovie(doc);
      }).then(function () { return doc.id; });
    });
  };
  TL.toBin = function (kind, id) {
    var get = kind === 'char' ? TL.store.getChar(id) : TL.store.getMovie(id).then(function (r) { return r && r.movie; });
    return get.then(function (d) {
      if (!d) return '';
      return TL.bin.put(kind, d).then(function () { return kind === 'char' ? TL.store.delChar(id) : TL.store.delMovie(id); }).then(function () { return d.name; });
    });
  };
})();
