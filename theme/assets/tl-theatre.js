/* tl-theatre: a toy theatre that plays a ToonyLoony movie (New Dawn, 2026-12). Built from chunky blocks like the rest of
   the app: brick towers, a name sign with light bulbs, red curtains that close between the scenes, a painted backdrop, and
   every actor as a cut-out puppet (standing in a wooden foot, or hanging on a thread when it flies), casting real shadows.

   It is the movie itself, not a picture of it: backdrop = the scene's place, puppets = the actors in the pose and place
   they have at that moment (TL.actorAt), bubbles and title words as in the studio. Landing: a labelled example. Home: the
   child's newest movie.

     TL.theatre.mount(el, {movie, chars, sound}) -> {toggle, next, prev, mute, set(movie, chars), state(), dispose}
     el needs a still picture in a child .nd-still (TL.theatre.still(canvas, movie, chars) draws it): it stays for people
     without WebGL. The camera is flat-on and never moves. Reduced motion: one still scene, the buttons step through.

   Uses the app's own three.js (three-tl.js, the one the 3D cartoons use), loaded when the theatre comes near the screen,
   through nd-stage.js (which would otherwise load a second copy). */
(function () {
  'use strict';
  var TL = window.TL = window.TL || {}, TH = TL.theatre = {}, U = 100, GAP = 1.5, W = 1280, H = 720;

  TH.still = function (cv, movie, chars) {
    if (!cv || !movie) return;
    var parts = TL.movieScenes(movie), s = parts.filter(function (x) { return (x.actors || []).length && !x.title; })[0] || parts[0];
    var m = Object.assign({}, s, { id: movie.id, format: movie.format }); delete m.more;
    try { cv.getContext('2d').drawImage(TL.movieCanvas(m, chars || {}, Math.min(s.dur || 3, Math.max(1, TL.movieEnd(s) * .55)), cv.width, cv.height), 0, 0); } catch (e) { console.warn('theatre still', e); }
  };

  function engine() {
    if (window.THREE && window.THREE.WebGLRenderer) return Promise.resolve();
    if (window.TL_THREE) { window.THREE = window.TL_THREE; return Promise.resolve(); }
    if (!engine.p) engine.p = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = (window.TL3D_FILES || {})['three-tl.js'] || '_/theme/three-tl.js';
      s.onload = function () { window.THREE = window.TL_THREE; ok(); }; s.onerror = function () { engine.p = null; no(new Error('three.js did not load')); };
      document.head.appendChild(s);
    });
    return engine.p;
  }

  TH.mount = function (el, opts) {
    opts = opts || {};
    var movie = opts.movie, chars = opts.chars || {}, reel = null, T = 0, paused = false, mixer = null, sound = false, stage = null, dead = false, world = null, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var api = {
      toggle: function () { paused = !paused; audio(); tell(); return !paused; },
      next: function () { jump(1); }, prev: function () { jump(-1); },
      mute: function (v) { sound = !v; audio(); tell(); },
      set: function (m, c) { movie = m; chars = c || {}; load(); },
      state: function () { var p = reel ? at() : null; return { playing: !paused && !calm, calm: calm, sound: sound, scene: p ? p.i : 0, scenes: reel ? reel.scenes.length : 0, t: T, on: !!world }; },
      dispose: function () { dead = true; if (mixer) mixer.stop(); if (io) io.disconnect(); if (stage) stage.dispose(); }
    };
    function tell() { if (opts.onchange) try { opts.onchange(api.state()); } catch (e) { console.error(e); } }
    /* The theatre's clock: every scene is GAP seconds longer than in the film, for the curtain. */
    function total() { return reel.dur + GAP * reel.scenes.length; }
    function at() {
      var x = T, i = 0; while (i < reel.scenes.length - 1 && x >= reel.scenes[i].dur + GAP) { x -= reel.scenes[i].dur + GAP; i++; }
      var d = reel.scenes[i].dur, local = Math.min(d, Math.max(0, x - GAP * .5)), o = Math.min(1, x / (GAP * .55)), c = Math.min(1, (d + GAP - x) / (GAP * .5));
      return { i: i, s: reel.scenes[i], t: local, open: Math.max(0, Math.min(o, c)), start: T - x };
    }
    function jump(d) {
      if (!reel) return;
      var n = reel.scenes.length, i = (at().i + d + n) % n, x = 0; for (var k = 0; k < i; k++) x += reel.scenes[k].dur + GAP;
      T = x + (calm ? GAP * .6 + Math.min(reel.scenes[i].dur * .55, 3) : 0); audio(); tell(); if (stage) stage.redraw();
    }
    function audio() {
      if (mixer) { mixer.stop(); mixer = null; }
      if (!sound || paused || !reel || calm) return;
      var clips = [], x = 0;
      reel.scenes.forEach(function (s) { TL.soundsOf(s.m).forEach(function (c) { var t = x + GAP * .5; clips.push(Object.assign({}, c, { t: c.t + t, end: t + s.dur })); }); x += s.dur + GAP; });
      if (movie.song && movie.song.asset) clips.push(TL.songClip(movie.song, 0, x));
      TL.audioCtx(); mixer = TL.mixer({ clips: clips, bubbles: [] }); mixer.start(T);
    }
    function load() {
      reel = TL.reel(movie, chars); T = calm ? GAP * .6 : 0; if (calm && reel.scenes.length > 1) jump(1);
      Promise.all([TL.preloadAudio(movie).catch(function () {}), TL.loadPictures(movie)]).then(function () { if (dead) return; if (world) world.fresh(); audio(); if (stage) stage.redraw(); });
      if (world) world.fresh();
      tell(); if (stage) stage.redraw();
    }
    load();

    function start() { engine().then(function () { if (!dead && el.isConnected) stage = window.ND.stage(el, { fov: 25, camera: [0, 4.35, 27.5], look: [0, 3.78, 0], build: build }); }, function (e) { console.warn('theatre: still picture kept (' + e.message + ')'); }); }
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
      var on = es[es.length - 1].isIntersecting;
      if (on && !stage && TL.r3d && TL.r3d.supported() && window.ND) { io.disconnect(); io = null; start(); }
    }, { rootMargin: '300px' }) : null;
    if (io) io.observe(el);

    /* ------------------------------------------------------------------ the building */
    function build(ctx) {
      var X = ctx.THREE, scene = ctx.scene, R = ctx.renderer, small = ctx.small;
      R.localClippingEnabled = true; var wings = [new X.Plane(new X.Vector3(1, 0, 0), 7.3), new X.Plane(new X.Vector3(-1, 0, 0), 7.3)];  // puppets waiting off-stage stay hidden
      R.shadowMap.enabled = true; R.shadowMap.type = X.PCFSoftShadowMap;
      function col(c) { return new X.Color(c); }
      function mat(c, rough, extra) { return new X.MeshStandardMaterial(Object.assign({ color: col(c), roughness: rough == null ? .45 : rough, metalness: 0 }, extra || {})); }
      function add(geo, m, x, y, z, shadow) { var o = new X.Mesh(geo, m); o.position.set(x, y, z); if (shadow !== 0) { o.castShadow = shadow !== 2; o.receiveShadow = true; } scene.add(o); return o; }
      function slab(w, h, d, r) {  // a rounded block, bevelled all round
        var s = new X.Shape(), b = Math.min(.07, r * .6), x = w / 2 - b, y = h / 2 - b; r = Math.max(.01, r - b);
        s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
        var g = new X.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 5 }); g.translate(0, 0, -(d - 2 * b) / 2); return g;
      }
      scene.add(new X.HemisphereLight(0xfff4e2, 0x4a4f8a, 1.5));
      var key = new X.SpotLight(0xfff1d8, 900, 60, .42, .5, 2); key.position.set(-8.5, 15, 17); key.target.position.set(.4, 2.6, -1); key.castShadow = true;
      key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); key.shadow.camera.near = 8; key.shadow.camera.far = 40; key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.radius = 5; scene.add(key, key.target);
      var fill = new X.DirectionalLight(0xbfcaff, .75); fill.position.set(9, 5, 14); scene.add(fill);
      var rim = new X.DirectionalLight(0xffd0a0, .9); rim.position.set(3, 9, -9); scene.add(rim);

      // brick towers and the beam (one instanced block, one instanced stud)
      var BR = ['#4757ff', '#ff4fa3', '#ffc532', '#1fbf63', '#1fb8e6', '#ff8a2b'], rows = 8, bh = 1.02, bricks = [], k;
      [-1, 1].forEach(function (side, si) { for (var i = 0; i < rows; i++) bricks.push([side * 7.55, i * bh + bh / 2 - .35, BR[(i + si * 3) % BR.length]]); });
      var bg = new X.InstancedMesh(slab(1.7, bh - .02, 1.7, .16), mat('#ffffff', .32), bricks.length), stud = new X.InstancedMesh(new X.CylinderGeometry(.24, .25, .17, 24), mat('#ffffff', .32), bricks.length * 2 + 4), o3 = new X.Object3D();
      bricks.forEach(function (b, i) {
        o3.position.set(b[0], b[1], .7); o3.rotation.set(0, 0, 0); o3.updateMatrix(); bg.setMatrixAt(i, o3.matrix); bg.setColorAt(i, col(b[2]));
        [-.4, .4].forEach(function (dx, j) { o3.position.set(b[0] + dx, b[1], 1.62); o3.rotation.set(Math.PI / 2, 0, 0); o3.updateMatrix(); stud.setMatrixAt(i * 2 + j, o3.matrix); stud.setColorAt(i * 2 + j, col(b[2])); });
      });
      [[-7.95], [-7.15], [7.15], [7.95]].forEach(function (p, i) { o3.position.set(p[0], rows * bh - .28, .7); o3.rotation.set(0, 0, 0); o3.updateMatrix(); var n = bricks.length * 2 + i; stud.setMatrixAt(n, o3.matrix); stud.setColorAt(n, col(bricks[i < 2 ? rows - 1 : rows * 2 - 1][2])); });
      [bg, stud].forEach(function (m) { m.castShadow = m.receiveShadow = true; scene.add(m); });
      add(slab(13.6, 1.05, 1.3, .2), mat('#2b36c9', .35), 0, 7.62, .62);

      // the sign: the movie's name, with light bulbs round it
      var sg = document.createElement('canvas'); sg.width = 1024; sg.height = 200;
      var sgT = new X.CanvasTexture(sg); sgT.colorSpace = X.SRGBColorSpace; sgT.anisotropy = 4;
      add(slab(9.7, 1.86, .5, .34), mat('#1a1d3a', .5), 0, 8.15, 1.42);
      var face = add(new X.PlaneGeometry(8.9, 1.3), new X.MeshBasicMaterial({ map: sgT, toneMapped: false }), 0, 8.15, 1.69, 0);
      var nb = 26, bulbs = [0, 1].map(function (n) { var m = new X.InstancedMesh(new X.SphereGeometry(.085, 12, 8), new X.MeshBasicMaterial({ color: 0xffe08a }), nb / 2); scene.add(m); return m; });
      for (k = 0; k < nb; k++) { var u = k / nb * 2 * (9.2 + 1.55), px, py; if (u < 9.2) { px = -4.6 + u; py = .775; } else if (u < 10.75) { px = 4.6; py = .775 - (u - 9.2); } else if (u < 19.95) { px = 4.6 - (u - 10.75); py = -.775; } else { px = -4.6; py = -.775 + (u - 19.95); }
        o3.rotation.set(0, 0, 0); o3.position.set(px, 8.15 + py, 1.72); o3.updateMatrix(); bulbs[k % 2].setMatrixAt(k >> 1, o3.matrix); }

      // stage floor (painted in the colour of the scene's ground), wooden front, footlights
      var floorM = mat('#6fcf5b', .8), floor = add(slab(14.2, .3, 5.6, .05), floorM, 0, -.15, -1.15, 2);
      var wood = mat('#c98a4b', .6), dark = mat('#8a5528', .7);
      add(slab(16.9, .62, 1.5, .14), wood, 0, -.38, 2.3, 2);
      for (k = 0; k < 8; k++) add(new X.BoxGeometry(.035, .5, .02), dark, -7 + k * 2, -.38, 3.06, 0);
      add(slab(18, .5, 2.1, .14), mat('#a86c35', .65), 0, -.92, 2.25, 2);
      var shell = mat('#ffc532', .3), glow = new X.MeshBasicMaterial({ color: 0xfff3c0 });
      for (k = 0; k < 6; k++) { var fx = -5.25 + k * 2.1, c0 = add(new X.SphereGeometry(.27, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), shell, fx, -.06, 2.72); c0.scale.set(1.15, .95, .7); var g0 = add(new X.SphereGeometry(.2, 12, 8), glow, fx, .0, 2.56, 0); g0.scale.set(1, .5, .4); }
      var foot = new X.PointLight(0xffd890, 14, 9, 2); foot.position.set(0, .5, 2.4); scene.add(foot);

      // the backdrop
      var bd = document.createElement('canvas'); bd.width = small ? 960 : 1280; bd.height = small ? 540 : 720;
      var bdT = new X.CanvasTexture(bd); bdT.colorSpace = X.SRGBColorSpace; bdT.anisotropy = 4;
      var back = add(new X.PlaneGeometry(15.4, 8.66), new X.MeshStandardMaterial({ map: bdT, roughness: .95, emissive: 0xffffff, emissiveMap: bdT, emissiveIntensity: .42 }), 0, 2.95, -3.7, 2);

      // curtains: two cloths with real folds, gathered to the sides when open
      var SEG = small ? 60 : 96, cloth = mat('#e02c4d', .72, { side: X.DoubleSide }), trim = mat('#ffc532', .4, { side: X.DoubleSide }), last = -1;
      var cur = [-1, 1].map(function (side) { return { side: side, a: add(new X.PlaneGeometry(1, 7.3, SEG, 1), cloth, 0, 3.5, 0), b: add(new X.PlaneGeometry(1, .22, SEG, 1), trim, 0, .16, 0, 0) }; });
      function curtain(open) {
        if (Math.abs(open - last) < .002) return; last = open;
        var w = 6.95 - 5.55 * open, amp = .1 + .17 * open;
        cur.forEach(function (c) { [c.a, c.b].forEach(function (m) {
          var p = m.geometry.attributes.position; for (var i = 0; i < p.count; i++) { var u = (i % (SEG + 1)) / SEG, x = c.side < 0 ? -6.95 + u * w : 6.95 - u * w; p.setX(i, x); p.setZ(i, .15 + Math.sin(u * Math.PI * 2 * 7.5) * amp + (m === c.b ? .012 : 0)); }
          p.needsUpdate = true; m.geometry.computeVertexNormals();
        }); });
      }
      var val = new X.PlaneGeometry(13.9, 1.25, 180, 6), vp = val.attributes.position;
      for (k = 0; k < vp.count; k++) { var vx = vp.getX(k), v = .5 - vp.getY(k) / 1.25, sc = Math.abs(Math.sin((vx + 6.95) / 13.9 * Math.PI * 6)); vp.setY(k, .62 - v * (.62 + .62 * sc)); vp.setZ(k, Math.sin(vx * 7.5) * .07 * (1 - v * .4) + v * .12); }
      val.computeVertexNormals(); add(val, mat('#c81f40', .72, { side: X.DoubleSide }), 0, 6.55, .62);

      // words and bubbles on a sheet of glass in front of the puppets
      var ov = document.createElement('canvas'); ov.width = 1024; ov.height = 576; var ovc = ov.getContext('2d'), ovT = new X.CanvasTexture(ov); ovT.colorSpace = X.SRGBColorSpace;
      var OZ = 1.25, glass = add(new X.PlaneGeometry(12.8, 7.2), new X.MeshBasicMaterial({ map: ovT, transparent: true, depthWrite: false, toneMapped: false }), 0, 3.5, OZ, 0); glass.renderOrder = 5; var ovOn = true;

      // puppets
      var pool = [], CW = small ? 192 : 256, CH = Math.round(CW * 1.25), baseG = slab(1.05, .2, .5, .08), threadG = new X.CylinderGeometry(.012, .012, 1, 6), tmp = document.createElement('canvas'), tc = tmp.getContext('2d'); tmp.width = CW; tmp.height = CH;
      var footM = mat('#c98a4b', .6, { clippingPlanes: wings });
      function puppet(i) {
        if (pool[i]) return pool[i];
        var cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
        var tx = new X.CanvasTexture(cv); tx.colorSpace = X.SRGBColorSpace;
        var m = add(new X.PlaneGeometry(1, 1), new X.MeshStandardMaterial({ map: tx, alphaTest: .5, roughness: .6, side: X.DoubleSide, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: .3, clippingPlanes: wings }), 0, 0, 0);
        return (pool[i] = { cv: cv, c: cv.getContext('2d'), tx: tx, m: m, base: add(baseG, footM, 0, .06, 0), thread: add(threadG, mat('#f7ead0', .8), 0, 0, 0, 0) });
      }
      function cutout(p, ch, pose, st, a, t, m) {
        var s = a.s || 1, bb = TL.bounds(ch, pose), w = Math.max(70, bb.w * s) * 1.16 + 26, h = Math.max(70, bb.h * s) * 1.12 + 26, side = Math.max(w / CW, h / CH), q = 1 / side, flip = st.f < 0;
        var mx = (flip ? -(bb.x + bb.w / 2) : bb.x + bb.w / 2) * s, my = (bb.y + bb.h / 2) * s, x0 = CW / 2 - mx * q, y0 = CH / 2 - my * q;
        tc.setTransform(1, 0, 0, 1, 0, 0); tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, CW, CH);
        TL.drawChar(tc, ch, pose, { x: x0, y: y0, s: s * q, flip: flip, t: t, mouth: TL.mouthAt(m, a.id, t), blink: ((t + (TL.hash(a.id) % 30) / 10) % 3.4) < .12 ? 1 : 0 });
        var c = p.c; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, CW, CH);
        for (var n = 0; n < 12; n++) c.drawImage(tmp, Math.cos(n * Math.PI / 6) * 4.5, Math.sin(n * Math.PI / 6) * 4.5);  // the white paper edge
        c.globalCompositeOperation = 'source-in'; c.fillStyle = '#fffdf6'; c.fillRect(0, 0, CW, CH);
        c.globalCompositeOperation = 'source-over'; c.drawImage(tmp, 0, 0);
        p.tx.needsUpdate = true;
        return { cx: st.x + mx, cy: st.y + my, w: CW * side, h: CH * side, top: st.y + bb.y * s };
      }

      var now = -1, paintT = 0;
      function scenery(p) {
        now = p.i; var m = p.s.m, c = bd.getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0); c.save(); c.scale(bd.width / W, bd.height / H); TL.drawBackground(c, m.bg, W, H, { x: 0, y: 0, w: W, h: H });
        var big = m.title && (m.title.style === 'end' || m.title.style === 'film'); if (big) TL.drawTitle(c, m.title, 9, { x: 0, y: 0, w: W, h: H }, m.titleCast);
        c.restore(); bdT.needsUpdate = true;
        var ground = '#6fcf5b'; try { var d = c.getImageData(Math.round(bd.width * .16), Math.round(bd.height * .95), 1, 1).data; ground = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')'; } catch (e) { /* a picture from elsewhere can't be read: green it is */ }
        floorM.color.copy(col(ground)).lerp(col('#ffffff'), .04);
        back.position.y = big ? 3.62 : 2.95; back.scale.setScalar(big ? .93 : 1);
      }
      function sign() {
        var c = sg.getContext('2d'); c.fillStyle = '#1a1d3a'; c.fillRect(0, 0, sg.width, sg.height);
        var text = String(movie.name || 'My cartoon'), size = 118; c.textAlign = 'center'; c.textBaseline = 'middle';
        do { c.font = '400 ' + size + 'px "Lilita One", Nunito, sans-serif'; size -= 6; } while (c.measureText(text).width > 940 && size > 40);
        c.lineJoin = 'round'; c.fillStyle = '#ffc532'; c.fillText(text, 512, 106); sgT.needsUpdate = true;
      }
      sign(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!dead) { sign(); if (stage) stage.redraw(); } });
      world = { fresh: function () { now = -1; sign(); } };
      var v3 = new X.Vector3();

      function frame(time, dt) {
        if (!calm && !paused) { T += dt; if (T >= total()) { T = 0; audio(); } }
        var p = at(), m = p.s.m, t = p.t;
        if (p.i !== now) { scenery(p); tell(); }
        curtain(calm ? 1 : p.open * p.open * (3 - 2 * p.open)); glass.material.opacity = calm ? 1 : Math.max(0, p.open * 2 - 1);  // no floating words on a closed curtain
        bulbs[0].material.color.setHex(calm || Math.floor(time * 2.5) % 2 ? 0xffe9a8 : 0x9a7428); bulbs[1].material.color.setHex(calm || !(Math.floor(time * 2.5) % 2) ? 0xffe9a8 : 0x9a7428);
        paintT -= dt; var paint = calm || paintT <= 0; if (paint) paintT = 1 / 24;
        if (!paint) return;
        var marks = {}, n = 0;
        (m.actors || []).slice(0, 8).forEach(function (a) {
          var st = TL.actorAt(a, t), ch = TL.charFor(chars, a.char), anim = TL.findAnim(ch, st.anim), pose = TL.animPose(ch, anim, st.local, st.speed);
          var pu = puppet(n++), g = cutout(pu, ch, pose, st, a, t, m), feet = st.y + TL.footY(ch) * (a.s || 1), air = feet < 520, z = air ? -2.35 : -2.35 + Math.min(1, (feet - 520) / 220) * 3.1, lift = air ? (520 - feet) / U : 0;
          pu.m.visible = true; pu.m.scale.set(g.w / U, g.h / U, 1); pu.m.position.set((g.cx - 640) / U, (feet - g.cy) / U + lift + .1, z);
          pu.base.visible = !air; pu.base.position.set((st.x - 640) / U, .06, z); pu.thread.visible = air; if (air) { var top = pu.m.position.y + g.h / U * .36; pu.thread.scale.y = Math.max(.1, 8 - top); pu.thread.position.set((st.x - 640) / U, (8 + top) / 2, z - .02); }
          marks[a.id] = { x: pu.m.position.x, y: (feet - g.top) / U + lift + .1, z: z };
        });
        for (var q = n; q < pool.length; q++) pool[q].m.visible = pool[q].base.visible = pool[q].thread.visible = false;
        var bubbles = (m.bubbles || []).filter(function (b) { return b.text && t >= b.t0 && t <= b.t1; }), words = m.title && m.title.style !== 'end' && m.title.style !== 'film';
        if (bubbles.length || words || ovOn) {
          ovc.setTransform(1, 0, 0, 1, 0, 0); ovc.clearRect(0, 0, 1024, 576); ovc.setTransform(.8, 0, 0, .8, 0, 0);
          var fr = { x: 0, y: 0, w: W, h: H }, cam = ctx.camera;
          if (words) TL.drawTitle(ovc, m.title, t + .4, fr);
          bubbles.forEach(function (b) {
            if (!b.actor) { TL.drawBubble(ovc, b, null, null, t, fr); return; }
            var k0 = marks[b.actor]; if (!k0) return;
            v3.set(k0.x, k0.y, k0.z); var f = (cam.position.z - OZ) / (cam.position.z - k0.z);  // onto the glass, along the line of sight
            var gx = cam.position.x + (v3.x - cam.position.x) * f, gy = cam.position.y + (v3.y - cam.position.y) * f;
            TL.drawBubble(ovc, b, 640 + gx * U, 360 - (gy - 3.5) * U, t, fr);
          });
          ovT.needsUpdate = true; ovOn = !!(bubbles.length || words); glass.visible = ovOn;
        }
      }
      return { frame: frame,
        resize: function (w, h) {  // the whole theatre stays in the picture, whatever the shape of the box
          var c = ctx.camera, need = 18.6 / 11.1, a = w / h, d = 27.5 * (a < need ? need / a : 1); c.position.z = d; c.lookAt(0, 3.78, 0); c.updateProjectionMatrix(); },
        dispose: function () { world = null; if (mixer) mixer.stop(); } };
    }
    return api;
  };
})();
