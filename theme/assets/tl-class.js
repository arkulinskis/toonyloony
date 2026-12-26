/* tl-class: tools for grown-ups and teachers (#grownups) and the page a student opens (#starter/KEY).
     TL.starterMovie(data)       a story starter (server_code/Starters.py) as a fresh movie document (nothing saved)
     TL.saveStarter(data)        saves that movie as the student's own; resolves its id
     TL.openFilms()              pick several .toony files; resolves {films: [{movie, chars}], bad: [file names]}
                                 Nothing is saved or sent: uploads inside the files live in this tab only.
     TL.ownFilm(id)              one of your own movies as a film
     TL.printSheets(movie, chars) a storyboard to print: the movie's scenes, or empty frames without one */
(function () {
  'use strict';
  var TL = window.TL = window.TL || {}, esc = function (s) { return UI.esc(String(s == null ? '' : s)); };
  function list(x) { return Array.isArray(x) ? x : []; }

  TL.starterMovie = function (data) {
    data = data || {};
    var mv = TL.newMovie('My story', data.format);
    var scenes = list(data.scenes).map(function (s) {
      var o = { dur: s.dur || 8, bg: s.bg || 'b:park', depth: s.depth !== false, clips: [], bubbles: [], actors: list(s.actors).map(function (a) {
        var ch = TL.PRESETS[a.char] || TL.PRESETS.p_blox, n = TL.newActor(ch, a.x, a.y); n.s = a.s; n.flip = !!a.flip; return n;
      }) };
      if (s.cut) o.cut = s.cut;
      if (s.beat) o.beat = s.beat;
      if (s.title) o.title = { text: s.title.style === 'end' ? 'The End' : 'My story', by: '', style: s.title.style };
      return o;
    });
    if (!scenes.length) return mv;
    Object.assign(mv, scenes[0]);
    if (scenes.length > 1) mv.more = scenes.slice(1);
    // the same person in several scenes keeps one id, so names and goals follow them
    var ids = {};
    TL.movieScenes(mv).forEach(function (s) { var n = {}; s.actors.forEach(function (a) { n[a.char] = (n[a.char] || 0) + 1; var k = a.char + n[a.char]; if (ids[k]) a.id = ids[k]; else ids[k] = a.id; }); });
    if (data.song) mv.song = { asset: data.song, vol: .25 };
    if (list(data.goals).length) mv.mission = data.goals.slice();
    return mv;
  };
  TL.saveStarter = function (data) {
    var mv = TL.starterMovie(data);
    mv.thumb = TL.movieThumb(mv, {}, 1);
    return TL.store.saveMovie(mv).then(function () { TL.store_flag('movie', true); return mv.id; });
  };

  /* "Take it apart" on the landing page: the example movie as one of your own. */
  TL.copyExample = function () {
    var mv = TL.storyExample(); mv.id = TL.uid('m'); mv.name = 'The Last Slice (my copy)';
    mv.thumb = TL.movieThumb(mv, {}, null);
    return TL.store.saveMovie(mv).then(function () { TL.store_flag('movie', true); return mv.id; });
  };

  function pickFiles() {
    return new Promise(function (resolve) {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.toony,application/json,.json'; inp.multiple = true; inp.style.display = 'none';
      inp.onchange = function () { resolve(Array.from(inp.files || [])); inp.remove(); };
      inp.addEventListener('cancel', function () { resolve([]); inp.remove(); });
      document.body.appendChild(inp); inp.click();
    });
  }
  TL.filmsFrom = function (files) {
    var out = { films: [], bad: [] };
    return files.reduce(function (p, f) {
      return p.then(function () { return TL.backup.read(f); }).then(function (d) {
        var ids = {}, chars = {};
        d.assets.forEach(function (a) { var id = TL.uid('a'); ids[a.id] = id; TL.assetIndex[id] = { id: id, kind: a.kind, name: a.name, dur: a.dur, url: URL.createObjectURL(a.blob) }; });
        d.chars.forEach(function (c) { chars[c.id] = c; });
        d.movies.forEach(function (m0) {
          var m = TL.clone(m0);
          if (m.song && ids[m.song.asset]) m.song.asset = ids[m.song.asset];
          TL.movieScenes(m).forEach(function (s) {
            s.actors = list(s.actors); s.bubbles = list(s.bubbles);
            if (ids[s.bg]) s.bg = ids[s.bg];
            s.clips = list(s.clips); s.clips.forEach(function (c) { if (ids[c.asset]) c.asset = ids[c.asset]; });
          });
          out.films.push({ movie: m, chars: chars });
        });
        if (!d.movies.length) out.bad.push(f.name);
      }).catch(function () { out.bad.push(f.name); });
    }, Promise.resolve()).then(function () { return out; });
  };
  TL.openFilms = function () { return pickFiles().then(TL.filmsFrom); };
  TL.ownFilm = function (id) {
    return Promise.all([TL.store.getMovie(id), TL.store.chars(), TL.store.assets ? TL.store.assets() : null]).then(function (r) { return { movie: r[0].movie, chars: TL.charMap(r[1]) }; });
  };

  /* A film poster (1200 x 1600) of a movie: its best moment, the title and who is in it. Movie menu, "Make a poster". */
  TL.poster = function (movie, chars) {
    var cv = document.createElement('canvas'); cv.width = 1200; cv.height = 1600;
    var c = cv.getContext('2d'), scenes = TL.movieScenes(movie), COL = ['#4757ff', '#d6338a', '#0f8a4a', '#c2410c'], col = COL[TL.hash(movie.id || movie.name || 'x') % COL.length];
    var s = scenes.slice().sort(function (a, b) { return score(b) - score(a); })[0];
    function score(x) { return (x.title ? -5 : 0) + list(x.actors).length + list(x.bubbles).length * .5 + (x.beat === 'peak' ? 3 : x.beat === 'end' ? 1 : 0); }
    c.fillStyle = col; c.fillRect(0, 0, 1200, 1600);
    c.fillStyle = 'rgba(255,255,255,.12)'; for (var y = 30; y < 1600; y += 60) for (var x = 30; x < 1200; x += 60) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
    function fit(text, font, size, w) { do { c.font = font.replace('#', size); size -= 4; } while (c.measureText(text).width > w && size > 30); return size + 4; }
    function words(text, w, size, max) {  // one or two lines of big letters
      var all = text.split(/\s+/), best = [text];
      c.font = '400 ' + size + 'px "Lilita One", sans-serif';
      if (c.measureText(text).width > w && all.length > 1) { var cut = 1, gap = 1e9; for (var i = 1; i < all.length; i++) { var d = Math.abs(c.measureText(all.slice(0, i).join(' ')).width - c.measureText(all.slice(i).join(' ')).width); if (d < gap) { gap = d; cut = i; } } best = [all.slice(0, cut).join(' '), all.slice(cut).join(' ')]; }
      return best;
    }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    var name = String(movie.name || 'My cartoon'), lines = words(name, 1060, 170), size = Math.min.apply(null, lines.map(function (l) { return fit(l, '400 #px "Lilita One", sans-serif', lines.length > 1 ? 146 : 170, 1060); }));
    c.font = '400 ' + size + 'px "Lilita One", sans-serif';
    var top = lines.length > 1 ? 128 : 210;
    lines.forEach(function (l, i) { var ly = top + i * size * 1.02; c.lineWidth = size * .2; c.strokeStyle = '#1a1d3a'; c.strokeText(l, 600, ly + 8); c.fillStyle = '#ffc532'; c.fillText(l, 600, ly); });
    // the picture: a square cut out of the scene, round the people in it
    var m = Object.assign({}, s, { id: movie.id, format: movie.format, bubbles: [], title: null }); delete m.more; delete m.cam;
    var t = Math.min(s.dur || 3, Math.max(.5, TL.movieEnd(s) * .55)), fr = TL.frameOf(m), pic = TL.movieCanvas(m, chars || {}, t, Math.round(fr.w * 1.6), 1152);
    var mid = list(s.actors).reduce(function (n, a) { return n + TL.actorAt(a, t).x; }, 0) / Math.max(1, list(s.actors).length), side = Math.min(pic.width, pic.height), sx = TL.clamp((mid - fr.x) * 1.6 - side / 2, 0, pic.width - side);
    c.fillStyle = '#1a1d3a'; TL.rr(c, 94, 424, 1012, 892, 44); c.fill();
    c.save(); TL.rr(c, 110, 434, 980, 860, 34); c.clip(); c.drawImage(pic, sx, side * .12, side, side * .8776, 110, 434, 980, 860); c.restore();
    var cast = TL.castNames(scenes, chars || {}).slice(0, 5).join('  ·  ');
    c.fillStyle = '#ffffff';
    if (cast) { c.font = '800 34px Nunito, sans-serif'; c.fillText('Starring', 600, 1376); fit(cast, '400 #px "Lilita One", sans-serif', 64, 1060); c.fillText(cast, 600, 1436); }
    c.font = '800 32px Nunito, sans-serif'; c.fillText('Made with ToonyLoony', 600, 1530);
    return cv;
  };
  TL.savePoster = function (movie, chars) {
    return Promise.all([document.fonts.load('400 60px "Lilita One"'), document.fonts.load('800 30px Nunito'), TL.loadPictures(movie)]).then(function () {
      return new Promise(function (ok, no) { TL.poster(movie, chars).toBlob(function (b) { if (!b) return no(new Error('The poster couldn\'t be made.')); TL.download(b, TL.safeName(movie.name) + '-poster.png'); ok(true); }, 'image/png'); });
    });
  };

  TL.sheetHtml = function (movie, chars) {
    var cells = [], i;
    if (movie) TL.movieScenes(movie).forEach(function (s, n) {
      var m = Object.assign({}, s, { id: movie.id, format: movie.format }); delete m.more;
      var o = TL.formatOf(movie).out, w = 640, h = Math.round(w * o[1] / o[0]);
      if (h > 640) { w = Math.round(w * 480 / h); h = 480; }
      var pic = ''; try { pic = TL.movieCanvas(m, chars || {}, Math.min(s.dur || 3, Math.max(.5, TL.movieEnd(s) * .5)), w, h).toDataURL('image/jpeg', .85); } catch (e) { console.warn('storyboard picture', e); }
      var b = TL.BEATS[s.beat];
      cells.push('<div class="c"><div class="p">' + (pic ? '<img src="' + pic + '" alt="">' : '') + '</div><b>' + (n + 1) + '. ' + esc(b ? b.name : s.title ? 'Title' : 'Scene') + '</b>' +
        list(s.bubbles).filter(function (x) { return x.text; }).slice(0, 3).map(function (x) { return '<p>' + esc(x.text) + '</p>'; }).join('') + '<i></i></div>');
    });
    else ['start', 'problem', 'tries', 'peak', 'end', ''].forEach(function (k, n) {
      var b = TL.BEATS[k]; cells.push('<div class="c"><div class="p"></div><b>' + (n + 1) + '. ' + esc(b ? b.name : 'One more idea') + '</b><p>' + esc(b ? b.ask : 'A title? A silly twist?') + '</p><i></i><i></i></div>');
    });
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + esc(movie ? movie.name + ' storyboard' : 'Storyboard sheet') + '</title><style>@page{margin:12mm}body{font:13px/1.35 Nunito,Arial,sans-serif;color:#1a1d3a;margin:0}h1{font:400 26px "Lilita One",Arial,sans-serif;margin:0 0 4px}.n{display:flex;gap:24px;margin:0 0 14px}.n span{flex:1;border-bottom:1.5px solid #1a1d3a;padding-top:14px}.g{display:grid;grid-template-columns:1fr 1fr;gap:16px 20px}.c{break-inside:avoid}.p{aspect-ratio:16/9;border:2px solid #1a1d3a;border-radius:8px;overflow:hidden;margin-bottom:6px;display:grid;place-items:center}.p img{max-width:100%;max-height:100%;display:block}.c p{margin:2px 0}.c i{display:block;border-bottom:1px solid #8a90b5;height:22px}</style></head><body><h1>' +
      esc(movie ? movie.name : 'My cartoon plan') + '</h1>' + (movie ? '' : '<div class="n"><span>What is it called?</span><span>Who is in it?</span></div>') + '<div class="g">' + cells.join('') + '</div></body></html>';
  };
  TL.printSheets = function (movie, chars) {
    var old = document.getElementById('tl-print'); if (old) old.remove();
    var f = document.createElement('iframe'); f.id = 'tl-print'; f.title = 'Storyboard sheet to print'; f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-10px';
    f.srcdoc = TL.sheetHtml(movie, chars);
    f.onload = function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { UI.toast ? UI.toast('Printing didn\'t start. Try again.') : console.warn(e); } };
    document.body.appendChild(f);
  };
})();
