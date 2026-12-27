/* tl-class: tools for grown-ups and teachers (#grownups) and the page a student opens (#starter/KEY).
     TL.starterMovie(data)       a story starter (server_code/Starters.py) as a fresh movie document (nothing saved)
     TL.saveStarter(data)        saves that movie as the student's own; resolves its id
     TL.openFilms()              pick several .toony files; resolves {films: [{movie, chars}], bad: [file names]}
                                 Nothing is saved or sent: uploads inside the files live in this tab only.
     TL.ownFilm(id)              one of your own movies as a film
     TL.printNode(el, title)      a page's text on paper (always dark on white, whatever the screen shows)
     TL.printTickets(show), TL.drawShowPoster(canvas, show), TL.saveShowPoster(show)   the class premiere (#premiere/KEY)
     TL.printCards(cards, words)  the Idea machine's who, where and what goes wrong as cards to cut out
     TL.noindex(on)               tells search engines to stay away from the page on screen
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
        return TL.loadPaper(d.chars);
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

  var BEATS_FR = { start: ['Le début', 'De qui parle-t-on ? Où sont-ils ? Que veulent-ils ?'], problem: ['Le problème', 'Oh non ! Qu\'est-ce qui tourne mal ?'], tries: ['Ils essaient', 'Que font-ils ? Est-ce que ça marche du premier coup ?'], peak: ['Le grand moment', 'La partie la plus excitante. Que se passe-t-il ?'], end: ['La fin', 'Comment va tout le monde ? Qu\'ont-ils appris ?'], '': ['Encore une idée', 'Un titre ? Une surprise rigolote ?'] };
  TL.sheetHtml = function (movie, chars, lang) {
    var cells = [], i, fr = lang === 'fr' && !movie;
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
      var b = TL.BEATS[k]; cells.push('<div class="c"><div class="p"></div><b>' + (n + 1) + '. ' + esc(fr ? BEATS_FR[k][0] : b ? b.name : 'One more idea') + '</b><p>' + esc(fr ? BEATS_FR[k][1] : b ? b.ask : 'A title? A silly twist?') + '</p><i></i><i></i></div>');
    });
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + esc(movie ? movie.name + ' storyboard' : 'Storyboard sheet') + '</title><style>@page{margin:12mm}body{font:13px/1.35 Nunito,Arial,sans-serif;color:#1a1d3a;margin:0}h1{font:400 26px "Lilita One",Arial,sans-serif;margin:0 0 4px}.n{display:flex;gap:24px;margin:0 0 14px}.n span{flex:1;border-bottom:1.5px solid #1a1d3a;padding-top:14px}.g{display:grid;grid-template-columns:1fr 1fr;gap:16px 20px}.c{break-inside:avoid}.p{aspect-ratio:16/9;border:2px solid #1a1d3a;border-radius:8px;overflow:hidden;margin-bottom:6px;display:grid;place-items:center}.p img{max-width:100%;max-height:100%;display:block}.c p{margin:2px 0}.c i{display:block;border-bottom:1px solid #8a90b5;height:22px}' + (movie ? '' : '@page{size:A4}.g{gap:10px 20px}.p{aspect-ratio:auto;height:52mm;margin-bottom:4px}.c i{height:19px}') + '</style></head><body><h1>' +
      esc(movie ? movie.name : fr ? 'Mon plan de dessin animé' : 'My cartoon plan') + '</h1>' + (movie ? '' : '<div class="n"><span>' + (fr ? 'Quel est le titre ?' : 'What is it called?') + '</span><span>' + (fr ? 'Qui joue dedans ?' : 'Who is in it?') + '</span></div>') + '<div class="g">' + cells.join('') + '</div></body></html>';
  };
  var FONTS = Array.prototype.map.call(document.querySelectorAll('link[rel="stylesheet"][href*="fonts.css"]'), function (l) { return '<link rel="stylesheet" href="' + l.href + '">'; }).join('');
  TL.printHtml = function (html, title) {
    var old = document.getElementById('tl-print'); if (old) old.remove();
    var f = document.createElement('iframe'); f.id = 'tl-print'; f.title = title || 'A page to print'; f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-10px';
    f.srcdoc = html.replace('</head>', FONTS + '</head>');
    f.onload = function () {
      var d = f.contentDocument, fonts = d && d.fonts ? Promise.all(['16px "Lilita One"', '16px Nunito'].map(function (x) { return d.fonts.load(x); })).catch(function () { return null; }) : Promise.resolve();
      fonts.then(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { UI.toast ? UI.toast('Printing didn\'t start. Try again.') : console.warn(e); } });
    };
    document.body.appendChild(f);
    return f;
  };
  TL.printSheets = function (movie, chars, lang) { return TL.printHtml(TL.sheetHtml(movie, chars, lang), 'Storyboard sheet to print'); };

  var INK = '#1a1d3a';
  function paper(title, lang, css, body) { return '<!doctype html><html lang="' + (lang || 'en') + '"><head><meta charset="utf-8"><meta name="color-scheme" content="light"><title>' + esc(title) + '</title><style>@page{size:A4;margin:12mm}*{box-sizing:border-box}html{color-scheme:light;background:#fff}body{font:11.5px/1.4 Nunito,Arial,sans-serif;color:' + INK + ';margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}' + css + '</style></head><body>' + body + '</body></html>'; }
  TL.printNode = function (el, title) {
    return TL.printHtml(paper(title, el.getAttribute('lang'), 'h1{font:400 23px/1.1 "Lilita One",Arial,sans-serif;margin:0 0 5px}h2{font:400 15px/1.2 "Lilita One",Arial,sans-serif;margin:9px 0 3px;break-after:avoid}h2 small{font:700 11px Nunito,Arial}p{margin:0 0 4px}.lead{font-size:12.5px}.small{font-size:10px}ul{margin:0;padding-left:16px}li{margin:0 0 2px}table{border-collapse:collapse;width:100%;margin:2px 0 5px}td,th{border:1px solid #8a90b5;padding:3px 6px;text-align:left;vertical-align:top}tr,.part{break-inside:avoid}.pair{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}.steps{list-style:none;margin:0;padding:0}.steps li{display:flex;gap:9px}.steps b{flex:none;width:26px;text-align:right}.goal{font-weight:700}.stuck{margin-top:3px}.lines{display:flex;gap:22px;margin:10px 0}.lines span{flex:1;border-bottom:1.5px solid ' + INK + ';padding-bottom:20px}.lines.two span{padding-bottom:70px}.marks td{height:66px;font-size:12px}.box{display:inline-block;width:12px;height:12px;border:1.5px solid ' + INK + ';border-radius:3px;margin-right:6px;vertical-align:-2px}', el.innerHTML), title);
  };

  /* ---- the class premiere: show = {title, note, expires, films: [{title, by, thumb}], code} */
  function img(src) { return new Promise(function (ok) { if (!src) return ok(null); var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
  function fitText(c, text, size, w) { do { c.font = '400 ' + size + 'px "Lilita One", sans-serif'; size -= 3; } while (c.measureText(text).width > w && size > 22); return size + 3; }
  TL.drawShowPoster = function (cv, show) {
    var films = list(show.films), c = cv.getContext('2d'), W = 900, H = 1200;
    return Promise.all([document.fonts.load('400 60px "Lilita One"'), document.fonts.load('800 26px Nunito')].concat(films.slice(0, 6).map(function (f) { return img(f.thumb); }))).then(function (r) {
      var pics = r.slice(2);
      cv.width = W; cv.height = H;
      c.fillStyle = '#b3203c'; c.fillRect(0, 0, W, H);
      for (var x = 0; x < W; x += 50) { c.fillStyle = x % 100 ? '#a01a34' : '#c22a48'; c.fillRect(x, 0, 50, H); }  // the curtain
      c.fillStyle = INK; TL.rr(c, 44, 44, W - 88, H - 88, 34); c.fill(); c.lineWidth = 10; c.strokeStyle = '#ffc532'; c.stroke();
      for (var b = 0; b < 26; b++) { c.beginPath(); c.arc(74 + b * (W - 148) / 25, 74, 7, 0, 7); c.fillStyle = b % 2 ? '#fff3c9' : '#ffc532'; c.fill(); }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      var words = String(show.title || 'Our film premiere').split(' '), lines = [words.join(' ')];
      c.font = '400 100px "Lilita One", sans-serif';
      if (c.measureText(lines[0]).width > 720 && words.length > 1) { var cut = Math.ceil(words.length / 2); lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')]; }
      var size = Math.min.apply(null, lines.map(function (l) { return fitText(c, l, 104, 740); }));
      c.font = '400 ' + size + 'px "Lilita One", sans-serif'; c.fillStyle = '#ffc532';
      lines.forEach(function (l, i) { c.fillText(l, W / 2, 180 + i * size * 1.05); });
      var y = 180 + lines.length * size * 1.05 - size * .3;
      if (show.note) { c.fillStyle = '#ffffff'; var ns = 34; do { c.font = '800 ' + ns + 'px Nunito, sans-serif'; ns--; } while (c.measureText(show.note).width > 740 && ns > 18); c.fillText(show.note, W / 2, y + 20); }
      y += 70;
      var n = Math.min(6, films.length), cols = n > 1 ? 2 : 1, pw = cols === 1 ? 700 : 370, ph = pw * 9 / 16, rows = Math.ceil(n / cols), step = Math.min(ph + 62, (H - 130 - y) / Math.max(1, rows));
      if (step < ph + 62) { ph = step - 62; pw = ph * 16 / 9; }
      for (var i = 0; i < n; i++) {
        var last = cols === 2 && n % 2 && i === n - 1, cx = cols === 1 || last ? W / 2 : W / 2 + (i % 2 ? 1 : -1) * 200, top = y + Math.floor(i / cols) * step;
        c.save(); TL.rr(c, cx - pw / 2, top, pw, ph, 14); c.clip(); c.fillStyle = '#4757ff'; c.fillRect(cx - pw / 2, top, pw, ph);
        if (pics[i]) { var k = Math.max(pw / pics[i].width, ph / pics[i].height); c.drawImage(pics[i], cx - pics[i].width * k / 2, top + ph / 2 - pics[i].height * k / 2, pics[i].width * k, pics[i].height * k); }
        c.restore(); c.lineWidth = 5; c.strokeStyle = '#ffffff'; TL.rr(c, cx - pw / 2, top, pw, ph, 14); c.stroke();
        c.fillStyle = '#ffffff'; fitText(c, films[i].title, 28, pw); c.fillText(films[i].title, cx, top + ph + 26);
      }
      c.fillStyle = '#fff3c9'; c.font = '800 24px Nunito, sans-serif'; c.fillText(films.length > n ? 'and ' + (films.length - n) + ' more. Made with ToonyLoony' : 'Made with ToonyLoony', W / 2, H - 84);
      return cv;
    });
  };
  TL.saveShowPoster = function (show) {
    return TL.drawShowPoster(document.createElement('canvas'), show).then(function (cv) { return new Promise(function (ok, no) { cv.toBlob(function (b) { if (!b) return no(new Error('The poster couldn\'t be made.')); TL.download(b, TL.safeName(show.title) + '-poster.png'); ok(true); }, 'image/png'); }); });
  };
  TL.ticketsHtml = function (show) {
    var day = TL.room.day(show.expires) + ', ' + TL.room.time(show.expires), code = String(show.code || '').replace(/(.{4})(?=.)/g, '$1-'), one = '<div class="t"><div><h2>' + esc(show.title) + '</h2><p>' + esc(show.note || 'Admit the whole family') + '</p><p class="u">toonyloony.com/#premiere/' + esc(code) + '</p><p class="s">On show until ' + esc(day) + '. For families only: please don\'t pass it on.</p></div><b>ADMIT<br>ONE<br>FAMILY</b></div>';
    return paper(show.title + ' tickets', 'en', '.g{display:grid;grid-template-columns:1fr 1fr;gap:7mm 6mm}.t{display:flex;border:2px dashed ' + INK + ';border-radius:10px;break-inside:avoid;min-height:58mm}.t div{flex:1;min-width:0;padding:5mm}.t h2{font:400 19px/1.1 "Lilita One",Arial,sans-serif;margin:0 0 5px;overflow-wrap:anywhere}.t p{margin:0 0 6px}.t .u{font-weight:800;overflow-wrap:anywhere}.t .s{font-size:9.5px}.t b{display:grid;place-items:center;text-align:center;width:21mm;border-left:2px dashed ' + INK + ';font:400 14px/1.4 "Lilita One",Arial,sans-serif;background:#ffc532;border-radius:0 8px 8px 0}', '<div class="g">' + new Array(9).join(one) + '</div>');
  };
  TL.printTickets = function (show) { return TL.printHtml(TL.ticketsHtml(show), 'Tickets to print'); };

  /* ---- story cards. cards = [{kind: 0 | 1 | 2, text, pic (url) or emoji}], words = [Who, Where, What goes wrong] */
  TL.cardsHtml = function (cards, words, lang) {
    var col = ['#4757ff', '#0f8a4a', '#c2410c'];
    return paper('Story cards', lang, '@page{margin:9mm}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}.c{border:2.5px solid;border-radius:10px;height:64mm;display:flex;flex-direction:column;overflow:hidden;break-inside:avoid;text-align:center}.c b{color:#fff;font:400 14px/1 "Lilita One",Arial,sans-serif;padding:7px}.c div{flex:1;min-height:0;display:grid;place-items:center;font-size:54px}.c img{max-width:92%;max-height:41mm;object-fit:contain;border-radius:6px}.c p{margin:0;padding:4px 8px 9px;font:800 13px/1.2 Nunito,Arial,sans-serif}', '<div class="g">' + cards.map(function (k) {
      return '<div class="c" style="border-color:' + col[k.kind] + '"><b style="background:' + col[k.kind] + '">' + esc(words[k.kind]) + '</b><div>' + (k.pic ? '<img alt="" src="' + k.pic + '">' : esc(k.emoji)) + '</div><p>' + esc(k.text) + '</p></div>'; }).join('') + '</div>');
  };
  TL.printCards = function (cards, words, lang) { return TL.printHtml(TL.cardsHtml(cards, words, lang), 'Story cards to print'); };

  TL.noindex = function (on) {
    var m = document.querySelector('meta[name="robots"][data-room]');
    if (on && !m) { m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex, nofollow, noarchive'; m.setAttribute('data-room', ''); document.head.appendChild(m); }
    if (!on && m) m.remove();
  };
})();
