/* tl-reel: several scenes in one movie. Loads after tl-movie.js.

     An old movie is one scene, and stays exactly the same document. A movie with more scenes keeps its first scene where
     it always was (dur, bg, actors, clips ... at the top level) and puts the others in movie.more:
       movie = {id, name, format, ..., <scene 1's fields>, more: [scene 2, scene 3, ...], song: {asset, vol}, mission: [ids], plan}
       scene = {dur, bg, depth, fx, actors, clips, bubbles, look3d, cut, title, beat}
       cut   = how this scene begins: missing/'cut' | 'iris' | 'curtain' | 'fade' | 'wipe'
       title = {text, by, style: 'big' | 'film' | 'comic' | 'end'}   lettering over the scene (a title card is a scene with only this)
       beat  = which part of the story it is (TL.BEATS)
     So a version of the app that doesn't know scenes simply plays the first one.

     TL.movieScenes(doc)      every scene of a stored movie (to walk its actors, clips, pictures)
     TL.splitMovie(doc)       {head, scenes}: what the studio edits; TL.joinMovie(head, scenes) puts it back
     TL.movieLength(doc)      seconds, all scenes together
     TL.reel(doc)             plays it as one film: {scenes: [{m, t0, dur}], dur, sound, at(T), draw(ctx, w, h, chars, T, o)}
     TL.program(films)        several movies after each other, as one movie (the grown-ups' film show)
     TL.drawTitle, TL.drawCut, TL.thinPath, TL.MISSIONS, TL.missionState, TL.challenge, TL.storyExample */
(function () {
  'use strict';
  var TL = window.TL = window.TL || {}, W = 1280, H = 720, INK = '#1a1d3a';
  var KEYS = ['dur', 'bg', 'depth', 'fx', 'actors', 'clips', 'bubbles', 'look3d', 'cut', 'title', 'beat', 'cam', 'camOn'];
  TL.MAX_SCENES = 12;

  TL.CUTS = [['cut', '✂️', 'Straight cut'], ['iris', '⭕', 'Circle'], ['curtain', '🎭', 'Curtain'], ['fade', '🌑', 'Fade'], ['wipe', '🌈', 'Stripes']];
  TL.TITLE_STYLES = [['big', '🔤', 'Big letters'], ['comic', '💥', 'Comic'], ['film', '🎞️', 'Old film'], ['end', '🏁', 'The end']];
  TL.BEATS = {
    start: { name: 'The start', emoji: '🌱', ask: 'Who is it about? Where are they? What do they want?' },
    problem: { name: 'The problem', emoji: '⚡', ask: 'Oh no! What goes wrong?' },
    tries: { name: 'They try', emoji: '🧗', ask: 'What do they do about it? Does it work the first time?' },
    peak: { name: 'The big moment', emoji: '🌋', ask: 'The most exciting part. What happens?' },
    end: { name: 'The ending', emoji: '🌈', ask: 'How is everything now? What did they learn?' }
  };
  TL.PLANS = {
    one: [null],
    three: ['title', 'start', 'problem', 'end'],
    five: ['title', 'start', 'problem', 'tries', 'peak', 'end']
  };

  /* ------------------------------------------------------------------ the document */
  function list(x) { return Array.isArray(x) ? x : []; }
  TL.movieScenes = function (doc) { return doc ? [doc].concat(list(doc.more).filter(function (s) { return s && typeof s === 'object'; })) : []; };
  function sceneDur(s) { return Math.max(1, +s.dur || TL.movieEnd(s) || 5); }
  TL.movieLength = function (doc) { return TL.movieScenes(doc).reduce(function (n, s) { return n + sceneDur(s); }, 0); };
  function dress(s, head) {  // a scene the drawing code can use as if it were a whole movie
    s.id = head.id; s.name = head.name;
    if (head.format) s.format = head.format; else delete s.format;
    s.actors = list(s.actors); s.clips = list(s.clips); s.bubbles = list(s.bubbles); s.dur = s.dur || 5;
    return s;
  }
  TL.splitMovie = function (doc) {
    var head = {};
    Object.keys(doc).forEach(function (k) { if (KEYS.indexOf(k) < 0 && k !== 'more' && k !== 'thumb') head[k] = doc[k]; });
    return { head: head, scenes: TL.movieScenes(doc).map(function (s) {
      var o = {}; KEYS.forEach(function (k) { if (s[k] !== undefined) o[k] = s[k]; });
      return dress(o, head);
    }) };
  };
  function bare(s) { var o = {}; KEYS.forEach(function (k) { if (s[k] !== undefined) o[k] = s[k]; }); return o; }
  TL.joinMovie = function (head, scenes) {
    var doc = Object.assign({}, head, bare(scenes[0]));
    if (scenes.length > 1) doc.more = scenes.slice(1).map(bare);
    return doc;
  };
  TL.dressScene = dress;
  /* The names on "The end" card: everybody who was in it, props left out. */
  TL.castNames = function (scenes, chars) {
    var seen = {}, out = [];
    scenes.forEach(function (s) { list(s.actors).forEach(function (a) {
      var ch = TL.charFor(chars, a.char); if (TL.isProp && TL.isProp(ch)) return;
      var n = a.name || ch.name; if (!seen[n]) { seen[n] = 1; out.push(n); }
    }); });
    return out;
  };
  /* Fewer points for the same path: drop a point when the straight line between its neighbours is within eps. The time
     is kept, so nobody moves faster or slower. Only used on new takes. */
  TL.thinPath = function (pts, eps) {
    if (!pts || pts.length < 4) return pts;
    eps = eps || 1.2;
    var out = [pts[0]], a = 0;
    for (var i = 2; i < pts.length; i++) {
      var p = pts[a], q = pts[i], ok = pts[i - 1][3] === p[3] && q[3] === p[3] && i - a < 60;
      for (var j = a + 1; ok && j < i; j++) {
        var u = (pts[j][0] - p[0]) / Math.max(1e-6, q[0] - p[0]);
        if (Math.abs(p[1] + (q[1] - p[1]) * u - pts[j][1]) > eps || Math.abs(p[2] + (q[2] - p[2]) * u - pts[j][2]) > eps) ok = false;
      }
      if (!ok) { out.push(pts[i - 1]); a = i - 1; }
    }
    out.push(pts[pts.length - 1]);
    return out;
  };

  /* ------------------------------------------------------------------ lettering */
  function fit(ctx, text, max, size, font) {
    do { ctx.font = '400 ' + size + 'px ' + font; size -= 4; } while (ctx.measureText(text).width > max && size > 26);
    return size + 4;
  }
  function split(ctx, text, max, size, font) {
    ctx.font = '400 ' + size + 'px ' + font;
    if (ctx.measureText(text).width <= max) return [text];
    var words = text.split(/\s+/), best = [text], score = 1e9;
    for (var i = 1; i < words.length; i++) {
      var a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), w = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
      if (w < score) { score = w; best = [a, b]; }
    }
    return best;
  }
  TL.drawTitle = function (ctx, ti, t, fr, cast) {
    var F = '"Lilita One", Nunito, sans-serif', cx = fr.x + fr.w / 2, max = fr.w - 90, st = ti.style || 'big', text = String(ti.text || '').slice(0, 60);
    var pop = Math.min(1, t / .35), e = 1 - Math.pow(1 - pop, 3), sc = t < .35 ? .7 + .3 * e + Math.sin(pop * Math.PI) * .06 : 1;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (st === 'film' || st === 'end') {
      ctx.fillStyle = '#17131f'; ctx.fillRect(fr.x, 0, fr.w, H);
      ctx.strokeStyle = '#f7ead0'; ctx.lineWidth = 5; TL.rr(ctx, fr.x + 34, 34, fr.w - 68, H - 68, 26); ctx.stroke();
      ctx.lineWidth = 2; TL.rr(ctx, fr.x + 48, 48, fr.w - 96, H - 96, 18); ctx.stroke();
      ctx.fillStyle = '#f7ead0';
      [[fr.x + 70, 70], [fr.x + fr.w - 70, 70], [fr.x + 70, H - 70], [fr.x + fr.w - 70, H - 70]].forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, 7); ctx.fill(); });
      max -= 60;
    }
    var lines = split(ctx, text, max, 118, F), size = 118;
    lines.forEach(function (l) { size = Math.min(size, fit(ctx, l, max, 118, F)); });
    var lh = size * 1.02, cy = st === 'end' ? 210 : st === 'film' ? 320 : 290, y0 = cy - (lines.length - 1) * lh / 2;
    ctx.translate(cx, cy); ctx.scale(sc, sc); if (st === 'comic') ctx.rotate(-.05); ctx.translate(-cx, -cy);
    if (st === 'comic') {
      var bw = 0; ctx.font = '400 ' + size + 'px ' + F; lines.forEach(function (l) { bw = Math.max(bw, ctx.measureText(l).width); });
      var rx = Math.min(bw * .5 + 130, fr.w * .54), ry = lines.length * lh * .5 + 104, n = 22;
      [['#1a1d3a', 14], ['#ff4fa3', 0]].forEach(function (pass) {
        ctx.beginPath();
        for (var i = 0; i < n * 2; i++) { var a = i / (n * 2) * Math.PI * 2, r = i % 2 ? .84 : 1 + ((i * 7) % 5) * .025; ctx.lineTo(cx + Math.cos(a) * rx * r, cy + pass[1] + Math.sin(a) * ry * r); }
        ctx.closePath(); ctx.fillStyle = pass[0]; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
      });
    }
    ctx.font = '400 ' + size + 'px ' + F;
    lines.forEach(function (l, i) {
      var y = y0 + i * lh;
      if (st === 'film' || st === 'end') { ctx.fillStyle = '#f7ead0'; ctx.fillText(l, cx, y); return; }
      ctx.lineWidth = 26; ctx.strokeStyle = INK; ctx.strokeText(l, cx, y + 9); ctx.strokeText(l, cx, y);
      ctx.lineWidth = 0; ctx.fillStyle = '#d99a00'; ctx.fillText(l, cx, y + 7); ctx.fillStyle = st === 'comic' ? '#ffffff' : '#ffc532'; ctx.fillText(l, cx, y);
    });
    var by = String(ti.by || '').slice(0, 60), yb = y0 + lines.length * lh + (st === 'comic' ? 60 : 14);
    if (by) {
      var bs = fit(ctx, by, max - 60, 40, F); ctx.font = '400 ' + bs + 'px ' + F;
      if (st === 'film' || st === 'end') { ctx.fillStyle = '#ffc532'; ctx.fillText(by, cx, yb); }
      else { var w = ctx.measureText(by).width + 56; TL.rr(ctx, cx - w / 2, yb - bs * .85, w, bs * 1.7, 18); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = INK; ctx.fillText(by, cx, yb + 2); }
    }
    ctx.restore();
    if (st === 'end' && cast && cast.length) {
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f7ead0'; ctx.globalAlpha = Math.min(1, Math.max(0, (t - .4) / .4)); ctx.font = '800 26px Nunito, sans-serif';
      var top = Math.max(yb + 62, 390); ctx.fillText('Starring', cx, top);
      var show = cast.slice(0, 6), cols = fr.w > 700 && show.length > 3 ? 2 : 1, rows = Math.ceil(show.length / cols);
      show.forEach(function (nm, i) {
        var x = cols === 1 ? cx : cx + (i % 2 ? 1 : -1) * fr.w * .2, y = top + 46 + Math.floor(i / cols) * Math.min(50, (H - 90 - top - 46) / Math.max(1, rows - 1 || 1));
        fit(ctx, nm, fr.w / cols - 120, 36, F); ctx.fillText(nm, x, y);
      });
      ctx.restore();
    }
  };

  /* ------------------------------------------------------------------ from one scene to the next
     k = how much is covered (0..1); closing = the end of a scene (true) or the start of the next one (false). */
  TL.drawCut = function (ctx, fr, kind, k, closing) {
    if (!(k > 0) || !kind || kind === 'cut') return;
    k = Math.min(1, k); var e = k * k * (3 - 2 * k), x = fr.x, w = fr.w;
    ctx.save(); ctx.beginPath(); ctx.rect(x, 0, w, H); ctx.clip();
    if (kind === 'fade') { ctx.fillStyle = 'rgba(13,15,36,' + e + ')'; ctx.fillRect(x, 0, w, H); }
    else if (kind === 'iris') {
      var R = Math.hypot(w / 2, 400), r = R * (1 - e), cx = x + w / 2, cy = 380;
      ctx.fillStyle = '#0d0f24'; ctx.beginPath(); ctx.rect(x, 0, w, H); if (r > .5) ctx.arc(cx, cy, r, 0, Math.PI * 2, true); ctx.fill('evenodd');
      if (r > 4) { ctx.lineWidth = 10; ctx.strokeStyle = '#ffc532'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
    } else if (kind === 'curtain') {
      var half = w / 2 * e + 2, folds = 7;
      [0, 1].forEach(function (side) {
        for (var i = 0; i < folds; i++) {
          var a = i / folds * half, b = (i + 1) / folds * half + 1, x0 = side ? x + w - b : x + a;
          ctx.fillStyle = i % 2 ? '#b3203c' : '#d9304f'; ctx.fillRect(x0, 0, b - a, H);
          ctx.fillStyle = 'rgba(26,8,24,.28)'; ctx.fillRect(side ? x0 : x0 + (b - a) * .72, 0, (b - a) * .28, H);
        }
        ctx.fillStyle = '#ffc532'; ctx.fillRect(side ? x + w - half : x, H - 40, half, 14);
        ctx.fillStyle = INK; ctx.fillRect(side ? x + w - half - 3 : x + half - 3, 0, 6, H);
      });
    } else if (kind === 'wipe') {
      var cols = ['#4757ff', '#ff4fa3', '#ffc532', '#1fbf63'], sk = 130, bw = 60, full = w + sk + bw * cols.length;
      var edge = closing ? x - sk + full * e : x + w + sk - full * e, d = closing ? 1 : -1;  // in from the left, out to the right
      function slab(a, b, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(a + sk, 0); ctx.lineTo(b + sk, 0); ctx.lineTo(b, H); ctx.lineTo(a, H); ctx.closePath(); ctx.fill(); }
      slab(closing ? x - 2 * sk : edge, closing ? edge : x + w + 2 * sk, INK);
      cols.forEach(function (c, i) { var p = edge - d * i * bw; slab(Math.min(p, p - d * (bw + 1)), Math.max(p, p - d * (bw + 1)), c); });
    }
    ctx.restore();
  };

  /* ------------------------------------------------------------------ the whole film */
  var CUT = .5;
  TL.reel = function (doc, chars) {
    var parts = TL.movieScenes(doc), many = parts.length > 1, t0 = 0;
    var cast = parts.some(function (s) { return s.title && s.title.style === 'end'; }) ? TL.castNames(parts, chars || {}) : null;
    var scenes = parts.map(function (s) {
      var m = many ? dress(Object.assign({}, s, { format: s.format }), { id: doc.id, name: doc.name, format: s.format || doc.format }) : s;
      if (many) delete m.more;
      if (cast) m = Object.assign({}, m, { titleCast: s.titleCast || cast });
      var o = { m: m, t0: t0, dur: sceneDur(s) }; t0 += o.dur;
      return o;
    });
    var clips = [];
    scenes.forEach(function (s) {
      TL.soundsOf(s.m).forEach(function (c) { clips.push(many ? Object.assign({}, c, { t: c.t + s.t0, end: s.t0 + s.dur }) : c); });
    });
    if (doc.song && doc.song.asset) clips.push(TL.songClip(doc.song, 0, t0));
    var R = {
      scenes: scenes, dur: t0, sound: { clips: clips, bubbles: [] }, format: doc.format,
      at: function (T) {
        var i = scenes.length - 1; while (i > 0 && T < scenes[i].t0) i--;
        return { i: i, s: scenes[i], t: Math.min(scenes[i].dur, Math.max(0, T - scenes[i].t0)) };
      },
      /* o.fmt: draw in this shape (a video export); else each scene's own, letterboxed when it doesn't fit the canvas. */
      draw: function (ctx, cw, ch, ch2, T, o) {
        o = o || {};
        var p = R.at(T), m = p.s.m, fr = TL.frameOf(m, o.fmt), k = Math.min(cw / fr.w, ch / fr.h), dw = fr.w * k, dh = fr.h * k;
        var boxed = Math.abs(dw - cw) > 3 || Math.abs(dh - ch) > 3;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.save();
        if (boxed) { ctx.fillStyle = '#0d0f24'; ctx.fillRect(0, 0, cw, ch); ctx.beginPath(); ctx.rect((cw - dw) / 2, (ch - dh) / 2, dw, dh); ctx.clip(); ctx.setTransform(k, 0, 0, k, (cw - dw) / 2 - fr.x * k, (ch - dh) / 2); }
        else TL.frameTransform(ctx, fr, cw, ch);
        TL.renderFrame(ctx, m, ch2, p.t, { frame: fr, flat: o.flat, three: o.three, cam: true });
        if (many) {
          var next = scenes[p.i + 1], d = Math.min(CUT, p.s.dur / 3);
          if (p.i > 0 && p.t < d) TL.drawCut(ctx, fr, m.cut, 1 - p.t / d, false);
          if (next && p.s.dur - p.t < d) TL.drawCut(ctx, fr, next.m.cut, 1 - (p.s.dur - p.t) / d, true);
        }
        ctx.restore();
        return p;
      }
    };
    return R;
  };
  TL.songClip = function (song, t, total) { return { id: 'song', asset: song.asset, kind: 'music', t: t, len: total, vol: song.vol == null ? .35 : song.vol, rate: 1 }; };
  TL.loadPictures = function (doc) {
    return Promise.all(TL.movieScenes(doc).map(function (s) { return s.bg && TL.assetIndex[s.bg] ? TL.loadImage(s.bg).catch(function () { return null; }) : null; }));
  };
  /* films = [{movie, chars: {id: character}, label}] -> {movie, chars}: one long movie. Characters are renamed per film, because two
     children may have changed the same one. With cards: a title card before each film. */
  TL.program = function (films, name, cards) {
    var chars = {}, scenes = [];
    if (cards && name) scenes.push({ dur: 4, bg: 'c:#1a1d3a', actors: [], clips: [], bubbles: [], title: { text: name, by: films.length === 1 ? '1 film' : films.length + ' films', style: 'big' } });
    films.forEach(function (f, n) {
      var pre = 'f' + n + '-', own = f.chars || {}, cast = TL.castNames(TL.movieScenes(f.movie), own);
      Object.keys(own).forEach(function (id) { chars[pre + id] = Object.assign({}, own[id], { id: pre + id }); });
      if (cards) scenes.push({ dur: 3, bg: 'c:#1a1d3a', actors: [], clips: [], bubbles: [], cut: 'curtain', title: { text: f.movie.name || 'A cartoon', by: f.label || '', style: 'film' } });
      TL.movieScenes(f.movie).forEach(function (s, i) {
        var c = TL.clone(bare(s)); c.format = f.movie.format || 'wide';
        list(c.actors).forEach(function (a) { if (own[a.char]) a.char = pre + a.char; });
        c.dur = sceneDur(s); c.titleCast = cast;
        if (!i) c.cut = 'curtain';
        if (f.movie.song && f.movie.song.asset) { c.clips = list(c.clips); c.clips.push(TL.songClip(f.movie.song, 0, c.dur)); }
        scenes.push(c);
      });
    });
    var first = scenes[0] || { dur: 1, actors: [] };
    var doc = Object.assign({}, first, { id: 'm_filmshow', name: name || 'Film show', more: scenes.slice(1) });
    doc.format = first.format || 'wide';
    doc.more.forEach(function (s) { if (!s.format) s.format = 'wide'; });
    return { movie: doc, chars: chars };
  };

  /* ------------------------------------------------------------------ missions: little goals that tick themselves */
  function some(doc, fn) { return TL.movieScenes(doc).some(fn); }
  function count(doc, fn) { return TL.movieScenes(doc).reduce(function (n, s) { return n + fn(s); }, 0); }
  function talks(b) { return b && b.actor && b.text; }
  TL.MISSIONS = [
    ['scenes', '🎞️', 'Tell it in 3 scenes or more', function (d) { return TL.movieScenes(d).filter(function (s) { return list(s.actors).length; }).length >= 3; }],
    ['title', '🔤', 'Start with a title', function (d) { return some(d, function (s) { return s.title && s.title.text && s.title.text !== 'My story' && s.title.style !== 'end'; }); }],
    ['end', '🏁', 'Finish with an end card', function (d) { return some(d, function (s) { return s.title && s.title.style === 'end'; }); }],
    ['two', '🎭', 'Move 2 actors or more', function (d) { var m = {}; TL.movieScenes(d).forEach(function (s) { list(s.actors).forEach(function (a) { if (list(a.takes).length) m[a.id] = 1; }); }); return Object.keys(m).length >= 2; }],
    ['say', '💬', 'Let them say 3 things', function (d) { return count(d, function (s) { return list(s.bubbles).filter(talks).length + list(s.clips).filter(function (c) { return c.kind === 'voice'; }).length; }) >= 3; }],
    ['voice', '🎙️', 'Give someone a voice', function (d) { return some(d, function (s) { return list(s.clips).some(function (c) { return c.kind === 'voice'; }) || list(s.bubbles).some(function (b) { return b.talk; }); }); }],
    ['sound', '🔊', 'Add 2 sound effects', function (d) { return count(d, function (s) { return list(s.clips).filter(function (c) { return c.kind === 'sound'; }).length; }) >= 2; }],
    ['music', '🎵', 'Pick some music', function (d) { return !!(d.song && d.song.asset) || some(d, function (s) { return list(s.clips).some(function (c) { return c.kind === 'music'; }); }); }],
    ['own', '🧍', 'Use a character you made', function (d) { return some(d, function (s) { return list(s.actors).some(function (a) { return !TL.isPreset(a.char); }); }); }],
    ['prop', '🎁', 'Use a prop', function (d) { return some(d, function (s) { return list(s.actors).some(function (a) { return String(a.char).indexOf('p_o_') === 0; }); }); }],
    ['places', '🏞️', 'Go to 2 different places', function (d) { var m = {}; TL.movieScenes(d).forEach(function (s) { if (list(s.actors).length) m[s.bg] = 1; }); return Object.keys(m).length >= 2; }],
    ['cuts', '🎬', 'Use a circle, curtain, fade or stripes', function (d) { return some(d, function (s) { return s.cut && s.cut !== 'cut'; }); }]
  ];
  TL.missionState = function (doc) {
    return list(doc && doc.mission).map(function (id) {
      var m = TL.MISSIONS.filter(function (x) { return x[0] === id; })[0];
      return m ? { id: id, emoji: m[1], text: m[2], done: !!m[3](doc) } : null;
    }).filter(Boolean);
  };
  /* This week's challenge: the same for everyone, worked out from the date (nothing is sent or counted anywhere). */
  var THEMES = [
    ['The world\'s worst superhero', 'b:city', 'p_o_rocket', ['scenes', 'title', 'say']], ['Pizza from outer space', 'b:space', 'p_o_pizza', ['two', 'sound', 'end']],
    ['The day the floor was lava', 'b:volcano', 'p_o_chest', ['two', 'sound', 'cuts']], ['A very small dragon', 'b:castle', 'p_o_campfire', ['title', 'say', 'music']],
    ['Lost in the candy forest', 'b:candy', 'p_o_cake', ['scenes', 'places', 'end']], ['The robot who couldn\'t dance', 'b:stage', 'p_o_drum', ['music', 'two', 'title']],
    ['Nobody believes the pup', 'b:park', 'p_o_ufo', ['say', 'voice', 'scenes']], ['The slowest race ever', 'b:racetrack', 'p_o_trophy', ['two', 'sound', 'say']],
    ['A ghost who is scared of people', 'b:spooky', 'p_o_gift', ['title', 'voice', 'end']], ['Two friends, one boat', 'b:sea', 'p_o_boat', ['two', 'say', 'cuts']],
    ['The mystery present', 'b:snow', 'p_o_gift', ['scenes', 'prop', 'end']], ['Dinosaur at the bus stop', 'b:dinoland', 'p_o_car', ['say', 'sound', 'title']],
    ['The balloon that ran away', 'b:playground', 'p_o_balloons', ['places', 'prop', 'music']], ['My sock is a pirate', 'b:pirate', 'p_o_chest', ['own', 'voice', 'title']]
  ];
  TL.challenge = function (now) {
    var d = now ? new Date(now) : new Date(), day = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 3) / 7), t = THEMES[day % THEMES.length];
    var left = 7 - ((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 3) % 7);
    return { week: day, name: t[0], bg: t[1], prop: TL.PRESETS[t[2]] ? t[2] : null, mission: t[3], left: left,
      goals: t[3].map(function (id) { var m = TL.MISSIONS.filter(function (x) { return x[0] === id; })[0]; return { emoji: m[1], text: m[2] }; }) };
  };

  /* ------------------------------------------------------------------ a finished example in four scenes (landing, "Take it apart") */
  TL.storyExample = function () {
    function hop(a, anim, pts, sp) { a.takes.push({ id: TL.uid('k'), t0: pts[0][0], t1: pts[pts.length - 1][0], anim: anim, speed: sp || 1, pts: pts.map(function (p, i) { var q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(0, i - 1)]; return [p[0], p[1], p[2], (q[1] - p[1] || p[1] - o[1]) < 0 ? -1 : 1]; }) }); }
    function act(id, x, y, name, flip, s) { var a = TL.newActor(TL.PRESETS[id], x, y); a.id = 'x_' + (id + 'example00').replace(/[^a-z0-9]/g, '').slice(0, 14); if (name) a.name = name; a.flip = !!flip; if (s) a.s = s; return a; }
    function prop(id, x, y) { var ch = TL.PRESETS[id]; return act(id, x, y == null ? Math.round(TL.GROUND + (TL.footY(TL.PRESETS.p_blox) - TL.footY(ch)) * 1.3) : y); }
    function say(a, t0, t1, text, talk, style) { var b = { id: TL.uid('b'), actor: a ? a.id : null, t0: t0, t1: t1, text: text, style: style || 'say' }; if (talk) b.talk = talk; return b; }
    function snd(id, t) { return { id: TL.uid('q'), asset: 'b:s_' + id, kind: 'sound', t: t, vol: .8, rate: 1 }; }
    var s0 = { dur: 3.5, bg: 'b:park', actors: [prop('p_o_pizza', 640, 520)], clips: [], bubbles: [], title: { text: 'The Last Slice', by: 'A ToonyLoony cartoon', style: 'big' } };
    s0.actors[0].s = 1.9;
    var blox = act('p_blox', 230, 560, 'Blox'), pup = act('p_biscuit', 90, 590, 'Biscuit'), piz = prop('p_o_pizza', 1010);
    hop(blox, 'walk', [[.6, 230, 560], [3.2, 720, 560]]); hop(pup, 'run', [[1.2, 90, 590], [3.6, 520, 590]]);
    var s1 = { dur: 7, bg: 'b:park', beat: 'start', cut: 'iris', actors: [blox, pup, piz], clips: [snd('boing', 3.4)], bubbles: [say(blox, 3.4, 5.4, 'The last slice! It is mine!', 'kid'), say(pup, 5.2, 6.8, 'Woof?', 'squeaky', 'think')] };
    var b2 = act('p_blox', 400, 560, 'Blox', false), p2 = act('p_biscuit', 210, 590, 'Biscuit'), z2 = prop('p_o_pizza', 860), u2 = prop('p_o_ufo', 1180, 150);
    hop(u2, 'idle', [[.3, 1500, 120], [2.2, 860, 170], [4.6, 860, 170], [6.4, 300, -140]]); hop(z2, 'idle', [[2.8, 860, z2.y], [4.6, 860, 240], [6.4, 300, -70]]);
    hop(b2, 'run', [[3.4, 400, 560], [5.4, 820, 560]], 1.5);
    var s2 = { dur: 7, bg: 'b:park', beat: 'problem', cut: 'wipe', actors: [b2, p2, z2, u2], clips: [snd('magic', 2.6)], bubbles: [say(b2, 1.6, 3.3, 'What is that?!', 'kid', 'shout'), say(b2, 5.3, 6.9, 'Hey! My pizza!', 'kid')] };
    var b3 = act('p_blox', 360, 560, 'Blox'), p3 = act('p_biscuit', 200, 590, 'Biscuit'), al = act(TL.PRESETS.p_zorp ? 'p_zorp' : 'p_blox', 1000, 560, 'Zorp', true), z3 = prop('p_o_pizza', 700);
    hop(al, 'walk', [[.8, 1100, 560], [2.6, 880, 560]]); hop(b3, 'dance', [[4.6, 360, 560], [7.6, 380, 560]]); hop(p3, 'wag', [[4.6, 200, 590], [7.6, 210, 590]]);
    var s3 = { dur: 8, bg: 'b:space', beat: 'end', cut: 'curtain', cam: 'in', camOn: al.id, actors: [z3, b3, p3, al], clips: [snd('tada', 4.6)], bubbles: [say(al, 2.6, 4.5, 'We can share it!', 'alien'), say(b3, 4.8, 6.6, 'Best pizza party ever!', 'kid')] };
    var s4 = { dur: 4, bg: 'c:#1a1d3a', cut: 'fade', actors: [], clips: [], bubbles: [], title: { text: 'The End', by: '', style: 'end' } };
    [s1, s2, s3].forEach(function (s) { s.clips = s.clips.filter(function (c) { return TL.builtinAudio(c.asset); }); });
    return Object.assign({ id: 'm_example00', name: 'The Last Slice', v: 1, depth: true }, s0, { more: [s1, s2, s3, s4], song: { asset: TL.MUSIC[0].id, vol: .22 } });
  };
})();
