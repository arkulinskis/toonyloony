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
