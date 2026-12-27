/* tl-room: a class without accounts (#join, #myclass, #classes), the browser's half. The server's half is ClassRoom.py.
     TL.room.me() / keep(v) / forget()   what this browser knows: {who: {key, uid, secret}, name, room, pairs: {pair uid: movie id}}
     TL.room.strip(file, allow)          takes recordings and pictures out of a .toony document unless allow.voices / allow.pictures;
                                         returns {voices, pictures}: how many stayed behind. The server checks the same again.
     TL.room.pack(movieId, allow)        one of your films ready to hand in: {blob, thumb, title, left}
     TL.room.open(blob)                  a film from the class, to watch: {movie, chars}. Nothing is saved.
     TL.room.adopt(blob, asId, allow)    a partner's film as your own (your old copy goes to the bin first); resolves its id. What the
                                         class doesn't let travel (your recordings, your pictures) comes back from your old copy
     TL.room.bundle(room, films)         everything the teacher downloads, as one zip: {blob, name}
     TL.zip([{name, data}])              a plain zip file (nothing is compressed: films already are small) */
(function () {
  'use strict';
  var TL = window.TL = window.TL || {};
  function list(x) { return Array.isArray(x) ? x : []; }
  function isUpload(r) { return typeof r === 'string' && /^a_/.test(r); }
  function chain(items, fn) { var out = []; return items.reduce(function (p, it, i) { return p.then(function () { return fn(it, i); }).then(function (v) { out.push(v); }); }, Promise.resolve()).then(function () { return out; }); }

  function strip(d, allow) {
    allow = allow || {};
    var left = { voices: 0, pictures: 0 }, ok = {};
    d.assets = list(d.assets).filter(function (a) {
      var pic = a.kind === 'bg', yes = pic ? allow.pictures : allow.voices;
      if (yes) ok[a.id] = 1; else left[pic ? 'pictures' : 'voices']++;
      return yes;
    });
    list(d.movies).forEach(function (m) {
      TL.movieScenes(m).forEach(function (s) {
        if (isUpload(s.bg) && !ok[s.bg]) s.bg = 'b:park';
        s.clips = list(s.clips).filter(function (c) { return c && (!isUpload(c.asset) || ok[c.asset]); });
      });
      if (m.song && isUpload(m.song.asset) && !ok[m.song.asset]) delete m.song;
      delete m.thumb; delete m.remix_of; delete m.updated;
    });
    list(d.chars).forEach(function (c) { delete c.thumb; if (c.paper && !allow.pictures) { delete c.paper; left.pictures++; } });
    return left;
  }

  /* Recordings and pictures that had to stay here go back into the scenes they were in. */
  function putBack(mv, had, allow) {
    var now = TL.movieScenes(mv), was = TL.movieScenes(had);
    function marks(s) { var o = {}; list(s.bubbles).forEach(function (b) { o[b.id] = 1; }); list(s.actors).forEach(function (a) { list(a.takes).forEach(function (k) { o[k.id] = 1; }); }); return o; }
    was.forEach(function (old, i) {
      var m = marks(old), s = now.filter(function (n) { return Object.keys(marks(n)).some(function (k) { return m[k]; }); })[0] || (now.length === was.length ? now[i] : null);
      if (!s) return;
      if (!allow.voices) list(old.clips).forEach(function (c) { if (isUpload(c.asset) && !list(s.clips).some(function (x) { return x.id === c.id; })) (s.clips = list(s.clips)).push(c); });
      if (!allow.pictures && isUpload(old.bg) && s.bg === 'b:park') s.bg = old.bg;
    });
    if (!allow.voices && had.song && isUpload(had.song.asset) && !mv.song) mv.song = had.song;
  }
  function film(blob) {
    return TL.filmsFrom([blob]).then(function (r) {
      if (!r.films.length) throw Object.assign(new Error('That film couldn\'t be opened.'), { uiApi: true });
      return r.films[0];
    });
  }

  /* ------------------------------------------------------------------ zip */
  var CRC = null;
  function crc32(u) {
    if (!CRC) { CRC = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    var x = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) x = CRC[(x ^ u[i]) & 255] ^ (x >>> 8);
    return (x ^ 0xFFFFFFFF) >>> 0;
  }
  function bytes(data) { return typeof data === 'string' ? Promise.resolve(new TextEncoder().encode(data)) : new Response(data).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  TL.zip = function (files) {
    var now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, day = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
    var parts = [], dir = [], at = 0, size = 0, seen = {};
    function head(sig, len, fill) { var b = new DataView(new ArrayBuffer(len)); b.setUint32(0, sig, true); fill(b); return new Uint8Array(b.buffer); }
    return chain(files, function (f) {
      return bytes(f.data).then(function (u) {
        var nm = f.name, n = 2; while (seen[nm.toLowerCase()]) nm = f.name.replace(/(\.[a-z]+)?$/i, function (e) { return ' ' + n + e; }), n++;
        seen[nm.toLowerCase()] = 1;
        var name = new TextEncoder().encode(nm), crc = crc32(u);
        function common(b, o) { b.setUint16(o, 20, true); b.setUint16(o + 2, 0x0800, true); b.setUint16(o + 4, 0, true); b.setUint16(o + 6, time, true); b.setUint16(o + 8, day, true); b.setUint32(o + 10, crc, true); b.setUint32(o + 14, u.length, true); b.setUint32(o + 18, u.length, true); b.setUint16(o + 22, name.length, true); }
        parts.push(head(0x04034b50, 30, function (b) { common(b, 4); }), name, u);
        var where = at;
        dir.push(head(0x02014b50, 46, function (b) { b.setUint16(4, 20, true); common(b, 6); b.setUint32(42, where, true); }), name);
        at += 30 + name.length + u.length; size += 46 + name.length;
      });
    }).then(function () {
      var n = files.length;
      return new Blob(parts.concat(dir, [head(0x06054b50, 22, function (b) { b.setUint16(8, n, true); b.setUint16(10, n, true); b.setUint32(12, size, true); b.setUint32(16, at, true); })]), { type: 'application/zip' });
    });
  };
  function fileName(s) { return String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60) || 'film'; }
  function cell(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }  // a name can't become a spreadsheet formula

  TL.room = {
    me: function () { var v = UI.store.get('class', null); return v && v.who && v.who.secret ? v : null; },
    keep: function (v) { UI.store.set('class', v); return v; },
    forget: function () { UI.store.set('class', null); },
    strip: strip,
    pack: function (movieId, allow) {
      return TL.backup.make({ movie: movieId }).then(function (r) { return r.blob.text(); }).then(function (txt) {
        var d = JSON.parse(txt), left = strip(d, allow), blob = new Blob([JSON.stringify(d)], { type: 'application/json' });
        return film(blob).then(function (f) {
          return TL.loadPictures(f.movie).then(function () {
            var thumb = null; try { thumb = TL.movieThumb(f.movie, f.chars, null); } catch (e) { console.warn('class still', e); }
            return { blob: blob, thumb: thumb && thumb.length < 60000 ? thumb : null, title: d.movies[0].name || 'My cartoon', left: left };
          });
        });
      });
    },
    open: function (blob) { return film(blob).then(function (f) { return TL.loadPictures(f.movie).then(function () { return f; }); }); },
    adopt: function (blob, asId, allow) {
      return blob.text().then(function (txt) {
        var d = JSON.parse(txt), mv = d.movies[0];
        return (asId ? TL.store.getMovie(asId).catch(function () { return null; }) : Promise.resolve(null)).then(function (old) {
          var had = old && old.movie;
          if (had) { mv.id = asId; putBack(mv, had, allow || {}); } else asId = null;
          return (had ? TL.bin.put('movie', had, 'before your partner\'s version') : Promise.resolve()).then(function () { return had ? TL.store.delMovie(asId) : null; });
        }).then(function () {  // a character that is already on this device stays as it is, unless the partner really changed it
          return Promise.all(list(d.chars).map(function (c) {
            return TL.store.getChar(c.id).catch(function () { return null; }).then(function (mine) {
              if (!mine) return c;
              if ((mine.paper && !c.paper) || !(String(c.updated || '') > String(mine.updated || ''))) return null;
              return TL.bin.put('char', mine, 'before your partner\'s version').then(function () { return TL.store.saveChar(c, true); }).then(function () { return null; });
            });
          })).then(function (cs) { d.chars = cs.filter(Boolean); });
        }).then(function () { return TL.backup.open(new Blob([JSON.stringify(d)], { type: 'application/json' }), { same: true }); });
      }).then(function (out) {
        if (!out || !out.ids || !out.ids.length) throw Object.assign(new Error((out && out.error) || 'That film couldn\'t be opened.'), { uiApi: true });
        return out.ids[0];
      });
    },
    /* room = class_get's room; films = [{info, blob}] in the same order as room.films. */
    bundle: function (room, films) {
      var rows = [['Child', 'Group', 'Film', 'Scenes', 'Seconds', 'Handed in', 'Recordings', 'Pictures', 'File'].map(cell).join(',')], files = [];
      return chain(films, function (x) {
        var i = x.info, base = (i.group ? 'Group ' + i.group + '/' : '') + fileName(i.by + ' - ' + i.title);
        rows.push([i.by, i.group, i.title, i.scenes, i.dur, String(i.handed || '').slice(0, 16).replace('T', ' '), i.voices ? 'yes' : 'no', i.pictures ? 'yes' : 'no', base + '.toony'].map(cell).join(','));
        files.push({ name: base + '.toony', data: x.blob });
        return film(x.blob).then(function (f) { return TL.loadPictures(f.movie).then(function () { return new Promise(function (ok) { TL.poster(f.movie, f.chars).toBlob(function (b) { if (b) files.push({ name: base + ' poster.png', data: b }); ok(); }, 'image/png'); }); }); })
          .catch(function (e) { console.warn('poster for the zip', e); });
      }).then(function () {
        list(room.children).forEach(function (c) { if (!c.films) rows.push([c.name, c.group, 'nothing handed in', '', '', '', '', '', ''].map(cell).join(',')); });
        files.unshift({ name: 'Overview.csv', data: '\ufeff' + rows.join('\r\n') }, { name: 'Read me.txt', data: 'Films of ' + room.name + '\r\n\r\nOpen a .toony file at toonyloony.com: My toons, Open a file. Or show them all at once: For grown-ups, Film show.\r\nThe posters are ordinary pictures.\r\nThe class itself is erased on ' + String(room.erase_at).slice(0, 10) + '. These copies are yours to look after: they hold first names, and recordings if you switched those on.\r\n' });
        return TL.zip(files);
      }).then(function (blob) { return { blob: blob, name: fileName(room.name) + ' films.zip', mb: Math.round(blob.size / 1e5) / 10 }; });
    }
  };

  TL.room.day = function (iso, lang) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(lang || 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
  TL.room.time = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  TL.fetchBlob = function (url) { return fetch(url, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw Object.assign(new Error('That film couldn\'t be fetched. Please try again.'), { uiApi: true }); return r.blob(); }); };
  TL.blobOf = function (u8) { return new Blob([u8], { type: 'application/json' }); };
  /* A shared tablet: everything a guest made in this browser goes, also the bin and the undo steps. */
  TL.clearDevice = function () {
    return Promise.all(['char', 'movie', 'bin', 'steps'].map(function (k) { return TL.local.all(k).then(function (all) { return Promise.all(all.map(function (d) { return TL.local.del(k, d.id); })); }); })
      .concat(TL.local.blobs().then(function (all) { return Promise.all(all.map(function (b) { return TL.local.delBlob(b.id); })); }))).then(function () { UI.store.set('flags', {}); UI.store.set('lastBackup', null); });
  };

  /* An animal for everybody who doesn't want to type a name. */
  var ANIMALS = ['Otter', 'Panda', 'Fox', 'Owl', 'Koala', 'Tiger', 'Dolphin', 'Hedgehog', 'Penguin', 'Rabbit', 'Turtle', 'Zebra', 'Llama', 'Beaver', 'Falcon', 'Gecko', 'Moose', 'Seal', 'Badger', 'Lynx'];
  var WORDS = ['Blue', 'Happy', 'Quick', 'Brave', 'Sleepy', 'Funny', 'Golden', 'Clever', 'Silver', 'Jolly', 'Tiny', 'Green'];
  TL.room.animal = function () { return TL.pick(WORDS) + ' ' + TL.pick(ANIMALS); };
})();
