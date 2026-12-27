/* _tl_core: ToonyLoony's shared basics (window.TL): ids, small helpers, and TL.store, which saves characters,
     movies and uploads either in this browser (guests: IndexedDB) or in the member's account (server calls).
     Also the shared component styles (tiles, chips, thumbs, banners) used by every page. */
(function () {
  'use strict';
  var TL = window.TL = window.TL || {};
  TL.W = 1280; TL.H = 720;
  TL.MAX_DUR = 120;

  /* ------------------------------------------------------------------ helpers */
  TL.uid = function (prefix) {
    var a = 'abcdefghijklmnopqrstuvwxyz0123456789', s = '', r;
    try { r = crypto.getRandomValues(new Uint8Array(12)); } catch (e) { r = []; for (var j = 0; j < 12; j++) r.push(Math.floor(Math.random() * 256)); }
    for (var i = 0; i < 12; i++) s += a[r[i] % 36];
    return prefix + '_' + s;
  };
  TL.clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };
  TL.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  TL.lerp = function (a, b, u) { return a + (b - a) * u; };
  TL.fmtTime = function (s, tenths) {
    s = Math.max(0, s || 0);
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + (tenths ? r.toFixed(1) : Math.floor(r));
  };
  TL.guest = function () { return !UI.me; };
  TL.apiOrigin = function () { return UI.apiOrigin || (location.origin + '/_/api'); };
  TL.mediaUrl = function (key) { return TL.apiOrigin() + '/media?k=' + encodeURIComponent(key); };
  TL.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  TL.hash = function (s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
  TL.pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  TL.confetti = function (x, y) {
    var colors = ['#ff4fa3', '#ffc532', '#4757ff', '#1fbf63', '#2fa8ff', '#ff8a2b'];
    for (var i = 0; i < 26; i++) {
      var d = document.createElement('i');
      d.style.cssText = 'position:fixed;z-index:2000;pointer-events:none;width:9px;height:13px;border-radius:2px;left:' + (x || innerWidth / 2) + 'px;top:' + (y || innerHeight / 3) + 'px;background:' + colors[i % 6];
      document.body.appendChild(d);
      var a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 220;
      d.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(' + Math.cos(a) * v + 'px,' + (Math.sin(a) * v + 240) + 'px) rotate(' + (Math.random() * 720) + 'deg)', opacity: 0 }],
        { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = (function (el) { return function () { el.remove(); }; })(d);
    }
  };
  /* A canvas sized for crisp drawing at the device's pixel ratio; draw in CSS pixels. */
  TL.sizeCanvas = function (cv, w, h) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  };

  /* ------------------------------------------------------------------ guest storage: IndexedDB (in-memory if the browser refuses) */
  var mem = { docs: {}, blobs: {} }, dbp = null, useMem = false;
  function db() {
    if (useMem) return Promise.reject(new Error('mem'));
    if (!dbp) dbp = new Promise(function (res, rej) {
      try {
        var r = indexedDB.open('toonyloony', 1);
        r.onupgradeneeded = function () { var d = r.result; d.createObjectStore('docs', { keyPath: 'key' }); d.createObjectStore('blobs', { keyPath: 'id' }); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
        r.onblocked = function () { rej(new Error('blocked')); };
      } catch (e) { rej(e); }
    }).catch(function (e) {
      useMem = true;
      UI.toast('This browser won\'t let ToonyLoony save here (private window?). Your toons last until you close the tab.', 'error');
      throw e;
    });
    return dbp;
  }
  function idb(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), req = fn(t.objectStore(store));
        t.oncomplete = function () { res(req && 'result' in req ? req.result : undefined); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('Saving failed (is the device full?)')); };
      });
    }, function () {
      // in-memory fallback with the same operations
      var m = mem[store];
      return fn({
        getAll: function () { return { result: Object.keys(m).map(function (k) { return m[k]; }) }; },
        get: function (k) { return { result: m[k] }; },
        put: function (v) { m[v.key || v.id] = v; return { result: v.key || v.id }; },
        delete: function (k) { delete m[k]; return {}; },
        clear: function () { mem[store] = {}; return {}; }
      }).result;
    });
  }
  var local = {
    all: function (kind) { return idb('docs', 'readonly', function (s) { return s.getAll(); }).then(function (rows) { return (rows || []).filter(function (r) { return r.kind === kind; }).map(function (r) { return r.doc; }); }); },
    get: function (kind, id) { return idb('docs', 'readonly', function (s) { return s.get(kind + ':' + id); }).then(function (r) { return r ? r.doc : null; }); },
    put: function (kind, doc) { return idb('docs', 'readwrite', function (s) { return s.put({ key: kind + ':' + doc.id, kind: kind, id: doc.id, doc: doc }); }); },
    del: function (kind, id) { return idb('docs', 'readwrite', function (s) { return s.delete(kind + ':' + id); }); },
    blobs: function () { return idb('blobs', 'readonly', function (s) { return s.getAll(); }).then(function (r) { return r || []; }); },
    putBlob: function (rec) { return idb('blobs', 'readwrite', function (s) { return s.put(rec); }); },
    delBlob: function (id) { return idb('blobs', 'readwrite', function (s) { return s.delete(id); }); }
  };
  TL.local = local;

  /* ------------------------------------------------------------------ the bin: deleted characters, movies and scenes wait here
     for BIN_DAYS, in this browser (also for members: the account's copy is really deleted, this one can put it back).
       TL.bin.put(kind, doc, why)   kind 'char' | 'movie' | 'scene' (a scene keeps the movie it came from: {movie: id, movieName, at, scene})
       TL.bin.list()                newest first: [{id, kind, name, thumb, at, why, doc}]
       TL.bin.restore(id)           back where it was (a taken id gets a new one); resolves the entry
       TL.bin.empty(id)             throw one (or everything) away for good */
  var BIN_DAYS = 30, BIN_MAX = 60;
  TL.bin = {
    DAYS: BIN_DAYS,
    put: function (kind, doc, why) {
      var e = { id: TL.uid('z'), kind: kind, name: doc.name || 'No name', thumb: doc.thumb || null, at: new Date().toISOString(), why: why || '', doc: TL.clone(doc) };
      return local.put('bin', e).then(function () { return TL.bin.list(); }).then(function () { return e.id; });
    },
    list: function () {
      return local.all('bin').then(function (all) {
        all.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
        var old = all.filter(function (e, i) { return i >= BIN_MAX || Date.now() - Date.parse(e.at) > BIN_DAYS * 864e5; });
        return Promise.all(old.map(function (e) { return local.del('bin', e.id); })).then(function () { return all.filter(function (e) { return old.indexOf(e) < 0; }); });
      });
    },
    restore: function (id) {
      return local.get('bin', id).then(function (e) {
        if (!e) return null;
        var d = TL.clone(e.doc), p;
        if (e.kind === 'scene') p = TL.store.getMovie(d.movie).then(function (r) {
          if (!r) throw Object.assign(new Error('The movie this scene was in isn\'t here any more. Bring back the movie first.'), { uiApi: true });
          var parts = TL.splitMovie(r.movie);
          if (parts.scenes.length >= TL.MAX_SCENES) throw Object.assign(new Error('That movie is full (' + TL.MAX_SCENES + ' scenes). Take one out first.'), { uiApi: true });
          parts.scenes.splice(Math.min(d.at, parts.scenes.length), 0, TL.dressScene(d.scene, parts.head));
          var mv = TL.joinMovie(parts.head, parts.scenes); mv.thumb = r.movie.thumb;
          return TL.store.saveMovie(mv);
        });
        else p = (e.kind === 'char' ? TL.store.getChar(d.id) : TL.store.getMovie(d.id)).then(function (x) {
          if (x) { d.id = TL.uid(e.kind === 'char' ? 'c' : 'm'); d.name = (d.name + ' (from the bin)').slice(0, 60); }
          e.back = d.id;
          return e.kind === 'char' ? TL.store.saveChar(d) : TL.store.saveMovie(d);
        });
        return p.then(function () { return local.del('bin', id); }).then(function () { return e; });
      });
    },
    empty: function (id) { return id ? local.del('bin', id) : local.all('bin').then(function (all) { return Promise.all(all.map(function (e) { return local.del('bin', e.id); })); }); }
  };

  /* Undo that survives a reload: the last steps of each movie, character or set of moves, in this browser.
       TL.steps.get(key) -> {hist: [strings], future: [strings], now} or null; TL.steps.put(key, ...) keeps the newest ones */
  var STEP_KEEP = 25, STEP_BYTES = 6e6, STEP_DOCS = 12;
  TL.steps = {
    get: function (key) { return local.get('steps', key).then(function (r) { return r || null; }, function () { return null; }); },
    put: function (key, hist, future, now) {
      function cut(a) { var out = [], n = 0; for (var i = a.length - 1; i >= 0 && out.length < STEP_KEEP; i--) { n += a[i].length; if (n > STEP_BYTES) break; out.unshift(a[i]); } return out; }
      return local.put('steps', { id: key, at: new Date().toISOString(), hist: cut(hist), future: cut(future || []), now: now || '' }).then(function () { return local.all('steps'); }).then(function (all) {
        all.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
        return Promise.all(all.slice(STEP_DOCS).map(function (r) { return local.del('steps', r.id); }));
      }).catch(function (e) { console.warn('undo steps', e); });  // a full device: undo still works until the page closes
    }
  };

  function charSummary(d) { return { id: d.id, name: d.name, thumb: d.thumb || null, anims: (d.anims || []).length, starter: d.starter || '', custom: !!d.custom, updated: d.updated || null }; }
  function movieSummary(d) {
    var all = TL.movieScenes(d), sum = function (fn) { return all.reduce(function (n, s) { return n + fn(s); }, 0); };
    return { id: d.id, name: d.name, thumb: d.thumb || null, dur: all.length > 1 ? TL.movieLength(d) : d.dur || 0, scenes: all.length, actors: Math.max.apply(null, all.map(function (s) { return (s.actors || []).length; })), clips: sum(function (s) { return (s.clips || []).length; }), takes: sum(function (s) { return (s.actors || []).reduce(function (n, a) { return n + (a.takes || []).length; }, 0); }),
      format: d.format || 'wide', shared: false, share_key: null, featured: false, views: 0, updated: d.updated || null };
  }
  function newest(a, b) { return String(b.updated || '').localeCompare(String(a.updated || '')); }
  var blobUrls = {};
  function localAsset(r) {
    if (!blobUrls[r.id]) blobUrls[r.id] = URL.createObjectURL(r.blob);
    return { id: r.id, kind: r.kind, name: r.name, dur: r.dur || 0, size: r.size || (r.blob && r.blob.size) || 0, mime: r.mime || (r.blob && r.blob.type) || '', url: blobUrls[r.id], local: true, created: r.created };
  }
  function serverAsset(a) { return Object.assign({}, a, { url: TL.mediaUrl(a.key) }); }

  /* ------------------------------------------------------------------ TL.store: the same calls for guests and members */
  TL.assetIndex = {};
  TL.flush = function () {  // an editor that is being left still has its last change: lists wait for it, or they'd show the version before
    var f = TL.editorSave;
    return Promise.resolve(f ? f() : null).catch(function () { return null; });  // the editor itself says so when saving fails
  };
  function indexAssets(list) { list.forEach(function (a) { TL.assetIndex[a.id] = a; }); return list; }
  function cutReady(chars) { return (TL.loadPaper ? TL.loadPaper(chars) : Promise.resolve()).then(function () { return chars; }); }  // paper characters: their picture first
  TL.store = {
    home: function () { return TL.flush().then(function () {
      if (TL.guest()) return Promise.all([local.all('char'), local.all('movie')]).then(function (r) {
        return { chars: r[0].map(charSummary).sort(newest), movies: r[1].map(movieSummary).sort(newest), local: true };
      });
      return UI.api('toons_home');
    }); },
    chars: function () { return TL.flush().then(function () {
      if (TL.guest()) return local.all('char').then(function (l) { return cutReady(l.sort(newest)); });
      return UI.api('chars_full').then(function (r) { return cutReady(r.chars); });
    }); },
    getChar: function (id) {
      if (TL.isPreset(id)) return Promise.resolve(TL.clone(TL.PRESETS[id]));
      if (TL.guest()) return local.get('char', id).then(function (c) { return cutReady([c]).then(function () { return c; }); });
      return UI.api('char_get', id).then(function (r) { return cutReady([r.char]).then(function () { return r.char; }); }, function (e) { if (e.expected) return null; throw e; });
    },
    saveChar: function (doc, quiet) {
      doc.updated = new Date().toISOString();
      if (TL.guest()) return local.put('char', TL.clone(doc)).then(function () { return doc; });
      return (quiet ? UI.apiQuiet('char_save', doc) : UI.api('char_save', doc)).then(function () { return doc; });
    },
    delChar: function (id) { return TL.guest() ? local.del('char', id) : UI.api('char_delete', id); },
    getMovie: function (id) {
      if (TL.guest()) return local.get('movie', id).then(function (m) { return m ? { movie: m, shared: false } : null; });
      return UI.api('movie_get', id).then(function (r) { return r; }, function (e) { if (e.expected) return null; throw e; });
    },
    saveMovie: function (doc, quiet) {
      doc.updated = new Date().toISOString();
      if (TL.guest()) return local.put('movie', TL.clone(doc)).then(function () { return doc; });
      return (quiet ? UI.apiQuiet('movie_save', doc) : UI.api('movie_save', doc)).then(function () { return doc; });
    },
    delMovie: function (id) { return TL.guest() ? local.del('movie', id) : UI.api('movie_delete', id); },
    shareMovie: function (id, flag) { return UI.api('movie_share', id, !!flag); },
    assets: function () {
      if (TL.guest()) return local.blobs().then(function (rows) { return indexAssets(rows.map(localAsset).sort(function (a, b) { return String(b.created).localeCompare(String(a.created)); })); });
      return UI.api('asset_list').then(function (r) { return indexAssets(r.assets.map(serverAsset)); });
    },
    addAsset: function (blob, meta) {
      var rec = { id: /^a_[a-z0-9]{6,32}$/.test(meta.id || '') ? meta.id : TL.uid('a'), kind: meta.kind, name: meta.name || 'My file', dur: meta.dur || 0, size: blob.size, mime: blob.type, created: new Date().toISOString() };
      if (TL.guest()) {
        if (blob.size > 8e6) return Promise.reject(Object.assign(new Error('That file is too big (the limit is 8 MB).'), { uiApi: true }));
        rec.blob = blob;
        return local.putBlob(rec).then(function () { var a = localAsset(rec); TL.assetIndex[a.id] = a; return a; });
      }
      return UI.upload('asset_upload', blob, { id: rec.id, kind: rec.kind, name: rec.name, dur: rec.dur }).then(function (r) {
        var a = serverAsset(r.asset); TL.assetIndex[a.id] = a; return a;
      });
    },
    renameAsset: function (id, name) {
      if (TL.guest()) return local.blobs().then(function (rows) { var r = rows.filter(function (x) { return x.id === id; })[0]; if (!r) return; r.name = name; return local.putBlob(r); });
      return UI.api('asset_rename', id, name);
    },
    delAsset: function (id) { delete TL.assetIndex[id]; return TL.guest() ? local.delBlob(id) : UI.api('asset_delete', id); }
  };

  /* ------------------------------------------------------------------ moving a guest's toons into their new account */
  TL.guestStuff = function () {
    return Promise.all([local.all('char'), local.all('movie'), local.blobs()]).then(function (r) { return { chars: r[0], movies: r[1], blobs: r[2] }; },
      function () { return { chars: [], movies: [], blobs: [] }; });
  };
  TL.importGuest = function (progress) {
    return TL.guestStuff().then(function (g) {
      var steps = [], done = 0, total = g.blobs.length + g.chars.length + g.movies.length;
      var kept = {};  // blobs whose upload failed stay on this device (deleting them would lose the file)
      g.blobs.forEach(function (b) { steps.push(function () { return UI.upload('asset_upload', b.blob, { id: b.id, kind: b.kind, name: b.name, dur: b.dur }).catch(function (e) {
        if (!/already uploaded/.test(String((e && e.message) || ''))) { kept[b.id] = true; console.warn('importGuest: upload failed, kept locally', b.id, e); }
      }); }); });
      g.chars.forEach(function (c) { steps.push(function () { return UI.apiQuiet('char_save', c); }); });
      g.movies.forEach(function (m) { steps.push(function () { return UI.apiQuiet('movie_save', m); }); });
      return steps.reduce(function (p, step) {
        return p.then(step).then(function () { done++; if (progress) progress(done, total); });
      }, Promise.resolve()).then(function () {
        return Promise.all(g.chars.map(function (c) { return local.del('char', c.id); }).concat(g.movies.map(function (m) { return local.del('movie', m.id); }), g.blobs.filter(function (b) { return !kept[b.id]; }).map(function (b) { return local.delBlob(b.id); })));
      }).then(function () { return total - Object.keys(kept).length; });
    });
  };
})();
