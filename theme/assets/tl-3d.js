/* tl-3d.js: ToonyLoony's 3D engine (loaded on demand by tl-3d-boot.js, needs three-tl.js = window.TL_THREE).

   The 2D drawing stays the truth. Nothing is modelled twice:
   - every body part (and prop, extra, face) is drawn by the 2D code (TL.drawPart) into its own picture, and that
     picture is "inflated" into a puffy 3D shape (a height field from how far each pixel is from the edge), so all
     18 heads x 25 hats x 37 props x ... work in 3D with their ink outlines, and anything new added in 2D just works;
   - the background is the 2D background, projected from the camera onto a floor and a back wall, so from the camera
     it looks exactly like the 2D picture but it now catches shadows, reflections, light and fog; a premade scene is
     also cut into pieces (trees, houses, clouds, hills...) that are puffed up and stand at their own depth, with
     their own shadows (see "the premade backgrounds, in pieces"); uploaded pictures and plain colours stay flat;
   - the camera is flat-on and lines up with the 2D stage: an actor whose feet are at stage y stands on the floor at
     the depth where the floor shows at that y, and is scaled so it is exactly as big as in 2D. So paths, hit boxes,
     speech bubbles and the canvas shapes (Wide/Reel/Square/Portrait + camera slider) need nothing new.
   - actors are painted back to front in the 2D order (depth test off for them), exactly like the 2D stage.

   Geometry (stage units, 1280 x 720): camera at height CAMH, horizon at stage y HY, focal F (stage px). The horizon
   sits at the top of the picture so the camera looks down at the floor (~27°): shadows on it read well.
   A floor point at depth D shows at y = HY + F*CAMH/D. Floor and wall meet at stage y FOLD.
   Looks (style, light, air, sliders) come from TL.r3d.look(movie): see tl-3d-boot.js. */
(function () {
  'use strict';
  var TL = window.TL, R = TL.r3d, T = window.TL_THREE;
  if (!T || !R) return;
  var W = 1280, H = 720, CX = 640, HY = 0, F = 1200, CAMH = 600, FOLD = 450;   // camera looks ~27° down at the floor
  var Q = 2.5;                       // texture pixels per character unit
  var D2R = Math.PI / 180;
  function depthAt(sy) { return F * CAMH / Math.max(8, sy - HY); }
  var DB = depthAt(FOLD);            // the back wall's depth
  function world(sx, sy, D, out) { out = out || new T.Vector3(); return out.set((sx - CX) * D / F, CAMH - (sy - HY) * D / F, -D); }

  /* ------------------------------------------------------------------ renderer, scene, camera */
  var canvas = document.createElement('canvas');
  var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); R.fail('The graphics card took a break (3D view lost). Showing 2D instead.'); });

  var scene = new T.Scene(), camera = new T.PerspectiveCamera(30, W / H, 50, 60000);
  camera.position.set(0, CAMH, 0); camera.updateMatrixWorld();
  scene.fog = new T.Fog(0xffffff, 800, 1e6);
  var pmrem = new T.PMREMGenerator(renderer);
  var envTex = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  var hemi = new T.HemisphereLight(0xffffff, 0x888888, 1);
  var sun = new T.DirectionalLight(0xffffff, 2);
  var SHMAP = renderer.capabilities.maxTextureSize >= 16384 ? 4096 : 2048;   // the shadow box spans the whole set now
  sun.castShadow = true; sun.shadow.mapSize.set(SHMAP, SHMAP); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  var fill = new T.DirectionalLight(0xffffff, 1);   // front light without shadows, so backlit faces aren't dark
  fill.position.set(.25, .35, 1); scene.add(fill);
  var rim = new T.DirectionalLight(0xffffff, 1);   // from behind and above: a bright edge that pops the shapes off the set
  rim.position.set(-.6, .7, -1); scene.add(hemi, sun, sun.target, rim);
  var party = [0xff4fa3, 0x2fd3ff, 0xffd23f].map(function (c) { var p = new T.PointLight(c, 0, 0, 0); scene.add(p); return p; });

  function setCamera(fr) {
    var n = camera.near;
    camera.projectionMatrix.makePerspective((fr.x - CX) / F * n, (fr.x + fr.w - CX) / F * n, HY / F * n, (HY - H) / F * n, n, camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  /* ------------------------------------------------------------------ the background: a floor and a wall */
  function bgGeometry() {
    var pos = [], uv = [], idx = [], v = new T.Vector3();
    function vert(sx, sy, D) { world(sx, sy, D, v); pos.push(v.x, v.y, v.z); uv.push(sx / W, 1 - sy / H); return pos.length / 3 - 1; }
    // wall: one quad at depth DB from above the picture down to the fold
    var a = vert(-400, -60, DB), b = vert(W + 400, -60, DB), c = vert(W + 400, FOLD, DB), d = vert(-400, FOLD, DB);
    idx.push(a, d, b, b, d, c);
    // floor: rows at the depth where each screen row shows the floor, so the projected picture stays put
    var cols = 10, rows = [], sy;
    for (sy = FOLD; sy < H + 80; sy += 6) rows.push(sy);
    var start = pos.length / 3;
    rows.forEach(function (y) { for (var i = 0; i <= cols; i++) vert(-400 + (W + 800) * i / cols, y, depthAt(y)); });
    for (var r = 0; r < rows.length - 1; r++) for (var i = 0; i < cols; i++) {
      var p0 = start + r * (cols + 1) + i, p1 = p0 + 1, p2 = p0 + cols + 1, p3 = p2 + 1;
      idx.push(p0, p2, p1, p1, p2, p3);
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    // one normal for wall and floor alike, so the light never shows a seam where they meet
    var nrm = new Float32Array(pos.length), BN = new T.Vector3(0, .9, .44).normalize();
    for (var q = 0; q < nrm.length; q += 3) { nrm[q] = BN.x; nrm[q + 1] = BN.y; nrm[q + 2] = BN.z; }
    g.setAttribute('normal', new T.BufferAttribute(nrm, 3));
    return g;
  }
  var BG_N = new T.Vector3(0, .9, .44).normalize();
  var bgMat = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0, emissive: 0xffffff });
  var bgMesh = new T.Mesh(bgGeometry(), bgMat);
  bgMesh.renderOrder = -10; bgMesh.frustumCulled = false;
  scene.add(bgMesh);
  /* Shadows go on a see-through copy of the floor and wall that shows nothing but them (a "shadow catcher"), so
     their strength is exactly the slider, whatever the light and however bright the picture. */
  var catcherMat = new T.ShadowMaterial({ opacity: .5, transparent: true, depthWrite: false, depthTest: false });
  var catcher = new T.Mesh(bgMesh.geometry, catcherMat);
  catcher.receiveShadow = true; catcher.renderOrder = -9; catcher.frustumCulled = false;
  scene.add(catcher);
  var bgCache = {}, bgOrder = [];
  function bgTexture(ref, fr) {
    var upload = ref && ref.indexOf('b:') !== 0 && ref.indexOf('c:') !== 0;
    var key = (ref || 'b:park') + (upload ? '|' + fr.x + ',' + fr.w : '');
    if (bgCache[key]) return bgCache[key];
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ok = TL.drawBackground(cv.getContext('2d'), ref, W, H, upload ? fr : null);
    var tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    if (!ok) return tex;   // a picture still loading: use it this frame, build the real one next time
    bgCache[key] = tex; bgOrder.push(key);
    if (bgOrder.length > 6) { var old = bgOrder.shift(); bgCache[old].dispose(); delete bgCache[old]; }
    return tex;
  }

  /* ------------------------------------------------------------------ the floor reflection */
  var rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
  var reflQuad = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    uniforms: { tex: { value: rt.texture }, texel: { value: new T.Vector3(1, 1, 0) }, blur: { value: 1 }, strength: { value: 0 }, fold: { value: FOLD / H } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tex; uniform vec3 texel; uniform float blur, strength, fold; varying vec2 vUv;\n' +
      'void main(){ vec2 o = texel.xy * blur; vec4 s = texture2D(tex, vUv) * .28;\n' +
      ' s += (texture2D(tex, vUv + vec2(o.x, 0.)) + texture2D(tex, vUv - vec2(o.x, 0.)) + texture2D(tex, vUv + vec2(0., o.y)) + texture2D(tex, vUv - vec2(0., o.y))) * .11;\n' +
      ' s += (texture2D(tex, vUv + o * 2.) + texture2D(tex, vUv - o * 2.) + texture2D(tex, vUv + vec2(o.x, -o.y) * 2.) + texture2D(tex, vUv + vec2(-o.x, o.y) * 2.)) * .07;\n' +
      ' float m = smoothstep(fold - .004, fold + .012, 1. - vUv.y);\n' +
      ' gl_FragColor = s * strength * m;\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n}',
    depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true
  }));
  reflQuad.frustumCulled = false; reflQuad.renderOrder = -8.5;   // on the floor: over the shadows, under the scene pieces and actors
  scene.add(reflQuad);
  var REFL_VS = 'uniform float uF; varying vec2 vUv; varying float vBelow;\n' +
    'void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vec4 mv = viewMatrix * wp;\n' +
    ' vBelow = max(0.0, -wp.y) * uF / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }';
  var REFL_FS = 'uniform sampler2D map; uniform float uFade, uDim; uniform vec3 uTint; varying vec2 vUv; varying float vBelow;\n' +
    'void main(){ vec4 c = texture2D(map, vUv); if (c.a < .5) discard; float f = clamp(1.0 - vBelow / uFade, 0.0, 1.0); f *= f;\n' +
    ' gl_FragColor = vec4(c.rgb * uTint * f, f) * uDim; }';
  var reflTint = new T.Color(1, 1, 1);
  function reflMaterial(tex, fade, dim) {   // fade: how far below the floor it fades out; dim: how strong
    return new T.ShaderMaterial({ uniforms: { map: { value: tex }, uF: { value: F }, uFade: { value: fade || 150 }, uDim: { value: dim == null ? 1 : dim }, uTint: { value: reflTint } },
      vertexShader: REFL_VS, fragmentShader: REFL_FS, depthTest: false, depthWrite: false, blending: 0 /* NoBlending */, side: T.DoubleSide });
  }

  /* ------------------------------------------------------------------ inflating a 2D part into a puffy 3D shape */
  var scratch = document.createElement('canvas'), sctx = scratch.getContext('2d', { willReadFrequently: true });
  function partRadius(sv, ch, L) {
    var k = sv.b.kind;
    if (k === 'prop') { var bx = TL.propBox(ch), s = L.size || 1; return Math.hypot(bx[0], bx[1]) / 2 * s * 1.35 + 30; }
    if (k === 'head') return Math.max(sv.len * 1.08 * 1.7, ch.paper ? sv.w * 1.5 : 0) + 30;
    return sv.len / 2 + Math.max(sv.w, 20) * 1.9 + 46;
  }
  function centreOf(sv) { return sv.b.kind === 'prop' ? 0 : sv.len / 2; }
  /* Draw one part into `cv` (already the right size), with the bone origin at (ox, oy) canvas px. */
  function paint(cv, sv, L, st, segI, ox, oy) {
    var c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(Q, 0, 0, Q, ox, oy);
    TL.drawPart(c, sv, L, st, segI);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  function sig(c, w, h) {  // a cheap fingerprint of a drawing, to see if it changes with time
    var d = c.getImageData(0, 0, w, h).data, s = 0;
    for (var i = 0; i < d.length; i += 28) s = (s * 31 + d[i] + d[i + 1] * 3 + d[i + 3] * 7) | 0;
    return s;
  }
  function buildPart(sv, ch, L, segI) {
    var r = partRadius(sv, ch, L), size = Math.min(1600, Math.ceil(r * 2 * Q)), q = size / (r * 2);
    scratch.width = size; scratch.height = size;
    var ox = (r - centreOf(sv)) * q, oy = r * q, st0 = { mouth: 0, blink: 0, t: 0 };
    var cq = Q; Q = q; paint(scratch, sv, L, st0, segI, ox, oy); Q = cq;
    var data = sctx.getImageData(0, 0, size, size).data, x0 = size, y0 = size, x1 = -1, y1 = -1, x, y;
    for (y = 0; y < size; y += 2) for (x = 0; x < size; x += 2) if (data[(y * size + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return { empty: true };
    var pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(size - 1, x1 + pad); y1 = Math.min(size - 1, y1 + pad);
    var cw = x1 - x0 + 1, chh = y1 - y0 + 1;
    var cv = document.createElement('canvas'); cv.width = cw; cv.height = chh;
    var rec = { cv: cv, q: q, ox: ox - x0, oy: oy - y0, segI: segI, vars: {}, mats: {}, empty: false };
    paintInto(rec, sv, L, st0);
    // Does it move by itself (ghost hems, flames, props that spin)? Then it is redrawn every frame.
    var s0 = sig(cv.getContext('2d'), cw, chh);
    paintInto(rec, sv, L, { mouth: 0, blink: 0, t: .37 });
    rec.dynamic = sig(cv.getContext('2d'), cw, chh) !== s0;
    paintInto(rec, sv, L, st0);
    rec.geo = inflate(cv.getContext('2d').getImageData(0, 0, cw, chh).data, cw, chh, rec);
    rec.tex = texOf(cv);
    rec.vars['0:0'] = rec.tex;
    return rec;
  }
  function paintInto(rec, sv, L, st) { var cq = Q; Q = rec.q; paint(rec.cv, sv, L, st, rec.segI, rec.ox, rec.oy); Q = cq; }
  function texOf(cv) { var t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
  /* Height field: each cell's distance from the edge (chamfer), turned into a rounded dome. */
  function inflate(px, w, h, rec, opt) {   // opt (scene pieces): {cells, bevel (stage px), rise}: rounded edges, flat middle
    var cs = Math.max(2, Math.round(Math.max(w, h) / (opt && opt.cells || 90))), nx = Math.ceil(w / cs), ny = Math.ceil(h / cs), n = nx * ny;
    var inside = new Uint8Array(n), dist = new Float32Array(n), BIG = 1e6, i, x, y;
    for (y = 0; y < ny; y++) for (x = 0; x < nx; x++) {
      var px0 = Math.min(w - 1, Math.round((x + .5) * cs)), py0 = Math.min(h - 1, Math.round((y + .5) * cs));
      i = y * nx + x; inside[i] = px[(py0 * w + px0) * 4 + 3] > 127 ? 1 : 0; dist[i] = inside[i] ? BIG : 0;
    }
    var A = 1, B = 1.4142;
    for (y = 0; y < ny; y++) for (x = 0; x < nx; x++) {
      i = y * nx + x; if (!inside[i]) continue;
      var d = dist[i];
      d = Math.min(d, x > 0 ? dist[i - 1] + A : 1, y > 0 ? dist[i - nx] + A : 1, x > 0 && y > 0 ? dist[i - nx - 1] + B : 1.4, x < nx - 1 && y > 0 ? dist[i - nx + 1] + B : 1.4);
      dist[i] = d;
    }
    for (y = ny - 1; y >= 0; y--) for (x = nx - 1; x >= 0; x--) {
      i = y * nx + x; if (!inside[i]) continue;
      var e = dist[i];
      e = Math.min(e, x < nx - 1 ? dist[i + 1] + A : 1, y < ny - 1 ? dist[i + nx] + A : 1, x < nx - 1 && y < ny - 1 ? dist[i + nx + 1] + B : 1.4, x > 0 && y < ny - 1 ? dist[i + nx - 1] + B : 1.4);
      dist[i] = e;
    }
    // soft blurs, so the slopes (and the shine on them) come out smooth: a distance field has creases along the
    // middle of every shape, which glossy styles would show as streaks
    for (var pass = 0; pass < 4; pass++) {
      var sm = new Float32Array(n);
      for (y = 0; y < ny; y++) for (x = 0; x < nx; x++) {
        i = y * nx + x; if (!inside[i]) continue;
        var tot = dist[i] * 2, wt = 2;
        if (x > 0) { tot += dist[i - 1]; wt++; } if (x < nx - 1) { tot += dist[i + 1]; wt++; }
        if (y > 0) { tot += dist[i - nx]; wt++; } if (y < ny - 1) { tot += dist[i + nx]; wt++; }
        sm[i] = Math.max(.5, tot / wt);
      }
      dist = sm;
    }
    var maxD = 0; for (i = 0; i < n; i++) if (dist[i] > maxD) maxD = dist[i];
    var unit = cs / rec.q;                        // one cell in character units
    var Rr = Math.max(1, maxD), heightU = maxD * unit;
    if (opt && opt.bevel) { Rr = Math.max(1, Math.min(maxD, opt.bevel / unit)); heightU = Rr * unit * (opt.rise || .8); }
    function hAt(ix, iy) {                        // corner height = mean of the 4 cells around it
      var s = 0;
      for (var dy = -1; dy <= 0; dy++) for (var dx = -1; dx <= 0; dx++) {
        var cx = ix + dx, cy = iy + dy; if (cx < 0 || cy < 0 || cx >= nx || cy >= ny) continue;
        var dd = dist[cy * nx + cx]; if (!dd) continue;
        var u = Math.min(1, dd / Rr); s += Math.pow(Math.sin(u * Math.PI / 2), .7);   // a rounded dome, not too steep at the rim
      }
      return s / 4 * heightU;
    }
    var pos = [], uv = [], idx = [], map = new Int32Array((nx + 1) * (ny + 1)).fill(-1);
    function corner(ix, iy) {
      var k = iy * (nx + 1) + ix; if (map[k] >= 0) return map[k];
      var cx = Math.min(w, ix * cs), cy = Math.min(h, iy * cs);
      pos.push((cx - rec.ox) / rec.q, (cy - rec.oy) / rec.q, hAt(ix, iy));
      uv.push(cx / w, 1 - cy / h);
      map[k] = pos.length / 3 - 1; return map[k];
    }
    for (y = 0; y < ny; y++) for (x = 0; x < nx; x++) {
      var near = 0;  // the cell or a neighbour is inside: the texture's own edge cuts the outline
      for (var j = -1; j <= 1 && !near; j++) for (var k2 = -1; k2 <= 1; k2++) { var xx = x + k2, yy = y + j; if (xx >= 0 && yy >= 0 && xx < nx && yy < ny && inside[yy * nx + xx]) { near = 1; break; } }
      if (!near) continue;
      var a = corner(x, y), b = corner(x + 1, y), c = corner(x, y + 1), d2 = corner(x + 1, y + 1);
      idx.push(a, b, c, b, d2, c);
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }

  /* ------------------------------------------------------------------ materials per look style */
  var toonRamp = (function () { var d = new Uint8Array([90, 170, 255]), t = new T.DataTexture(d, 3, 1, T.RedFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
  function makeMat(style, tex) {
    // transparent: drawn in the same pass as the shadow catcher, so renderOrder (the 2D order) decides what covers what
    var common = { map: tex, alphaTest: .5, transparent: true, depthTest: false, depthWrite: false, side: T.FrontSide, shadowSide: T.DoubleSide };
    if (style === 'cel') return new T.MeshToonMaterial(Object.assign({ gradientMap: toonRamp }, common));
    if (style === 'clay') return new T.MeshStandardMaterial(Object.assign({ roughness: .92, metalness: 0, envMapIntensity: .35 }, common));
    if (style === 'paper') return new T.MeshStandardMaterial(Object.assign({ roughness: 1, metalness: 0, envMapIntensity: .2 }, common));
    if (style === 'candy') return new T.MeshPhysicalMaterial(Object.assign({ roughness: .2, metalness: 0, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.2 }, common));
    return new T.MeshPhysicalMaterial(Object.assign({ roughness: .5, metalness: 0, clearcoat: .45, clearcoatRoughness: .38, envMapIntensity: .7 }, common));
  }

  /* ------------------------------------------------------------------ the part cache */
  var parts = new Map(), lookKeys = new WeakMap(), MAX_PARTS = 500;
  function charKey(ch) {
    var json = JSON.stringify(ch.look || {}) + '|' + (ch.bones || []).map(function (b) { return b.id + ':' + b.len + ':' + b.w + ':' + (b.part || '') + ':' + (b.col || ''); }).join(',') + (ch.paper && TL.paperKey ? '|' + TL.paperKey(ch) : '');
    var m = lookKeys.get(ch);
    if (m && m.json === json) return m.key;
    var key = (ch.id || 'x') + '#' + TL.hash(json);
    lookKeys.set(ch, { json: json, key: key });
    return key;
  }
  function getPart(ck, ch, L, sv, segI) {
    var key = ck + '|' + sv.b.id + '|' + segI, rec = parts.get(key);
    if (rec) { parts.delete(key); parts.set(key, rec); return rec; }   // most recently used last
    rec = buildPart(sv, ch, L, segI);
    parts.set(key, rec);
    if (parts.size > MAX_PARTS) {
      var oldest = parts.keys().next().value, o = parts.get(oldest); parts.delete(oldest);
      if (!o.empty) { o.geo.dispose(); if (o.smat) o.smat.dispose(); Object.keys(o.vars).forEach(function (k) { o.vars[k].dispose(); }); Object.keys(o.mats).forEach(function (k) { o.mats[k].dispose(); }); if (o.refl) o.refl.dispose(); }
    }
    return rec;
  }
  /* The texture for this moment: heads keep one per mouth/blink state, moving parts redraw. */
  function partTex(rec, sv, L, st) {
    if (rec.dynamic) { paintInto(rec, sv, L, st); rec.tex.needsUpdate = true; return rec.tex; }
    if (sv.b.kind !== 'head') return rec.tex;
    var m = Math.round((st.mouth || 0) * 2) / 2, b = (st.blink || 0) > .5 ? 1 : 0, k = m + ':' + b;
    if (!rec.vars[k]) {
      var cv = document.createElement('canvas'); cv.width = rec.cv.width; cv.height = rec.cv.height;
      var keep = rec.cv; rec.cv = cv; paintInto(rec, sv, L, { mouth: m, blink: b, t: 0 }); rec.cv = keep;
      rec.vars[k] = texOf(cv);
    }
    return rec.vars[k];
  }

  /* ------------------------------------------------------------------ mesh pools (reused every frame) */
  var charsRoot = new T.Group(); scene.add(charsRoot);
  var pool = [], blobs = [];
  var blobTex = (function () {
    var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  })();
  var blobGeo = new T.PlaneGeometry(1, 1); blobGeo.rotateX(-Math.PI / 2);
  function partMesh(i) {
    if (!pool[i]) { var m = new T.Mesh(); m.matrixAutoUpdate = false; m.frustumCulled = false; charsRoot.add(m); pool[i] = m; }
    return pool[i];
  }
  /* Shadow casters. A part is a puffy relief facing the camera, so a sun from the side would only see it edge-on and
     throw a thin line. Each actor gets an invisible copy turned (about its feet) to face the sun: that copy throws
     the shadow, the shape you see stays put. The same trick as paper-puppet and 2.5D games. */
  var casters = [];
  function casterMesh(i) {
    if (!casters[i]) { var m = new T.Mesh(); m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = true; m.renderOrder = -20; scene.add(m); casters[i] = m; }
    return casters[i];
  }
  function casterMat(tex) { return new T.MeshBasicMaterial({ map: tex, alphaTest: .5, colorWrite: false, depthWrite: false, depthTest: false, side: T.DoubleSide, shadowSide: T.DoubleSide }); }
  function blobMesh(i) {
    if (!blobs[i]) {
      var m = new T.Mesh(blobGeo, new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
      m.renderOrder = 5; m.frustumCulled = false; scene.add(m); blobs[i] = m;
    }
    return blobs[i];
  }

  /* ------------------------------------------------------------------ the premade backgrounds, in pieces
     A premade scene is drawn by code, shape by shape (tl-scenes.js). Its drawing is replayed through a tracer that
     notes where every shape lands; shapes drawn together that belong together (a house and its windows, a trunk and
     its crown, a cloud) become one piece. Each piece is cut out of the picture, puffed up like the actors' parts
     (rounded edges, flat middle) and stands at the depth where its bottom meets the floor, or just in front of the
     back wall if it floats (sun, clouds, planets, mountains far away). Sky, ground and flat things on the ground
     (paths, roads, ponds, flowers) stay painted on the floor and wall. From the camera every piece is exactly where the
     2D picture has it, so nothing moves; it just gets light, shadows, fog and reflections. Anything the 2D picture
     draws on top of a piece is cut out of it, so pieces never show more than the picture does. */
  var BGQ = 1.5, MAX_PIECES = 48;
  function colorAlpha(s) {
    if (s == null) return 1;
    if (typeof s !== 'string') return s.__minA != null ? s.__minA : 1;
    var m = /^(?:rgba|hsla)\(([^)]*)\)/i.exec(s);
    if (m) { var p = m[1].split(/[\s,\/]+/).filter(Boolean); return p.length >= 4 ? parseFloat(p[3]) * (p[3].indexOf('%') > 0 ? .01 : 1) : 1; }
    if (s === 'transparent') return 0;
    if (/^#[0-9a-f]{8}$/i.test(s)) return parseInt(s.slice(7), 16) / 255;
    if (/^#[0-9a-f]{4}$/i.test(s)) return parseInt(s[4] + s[4], 16) / 255;
    return 1;
  }
  /* A stand-in for a 2D context: everything goes to `base`, and every fill/stroke first asks
     onPaint(index, box (base pixels), alpha, glow, go): go() really paints it. */
  function tracer(base, onPaint) {
    var bx = [1e9, 1e9, -1e9, -1e9], n = 0;
    function add(p) {
      var m = base.getTransform();
      for (var i = 0; i < p.length; i += 2) {
        var X = m.a * p[i] + m.c * p[i + 1] + m.e, Y = m.b * p[i] + m.d * p[i + 1] + m.f;
        if (X < bx[0]) bx[0] = X; if (Y < bx[1]) bx[1] = Y; if (X > bx[2]) bx[2] = X; if (Y > bx[3]) bx[3] = Y;
      }
    }
    function sq(x, y, r) { return [x - r, y - r, x + r, y - r, x + r, y + r, x - r, y + r]; }
    function arcPts(x, y, rx, ry, rot, s, e, ccw) {   // points along the arc actually drawn (half a hill is half as tall)
      var span = ccw ? s - e : e - s; if (span < 0 || span > 2 * Math.PI) span = ((span % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
      var pts = [], c = Math.cos(rot || 0), sn = Math.sin(rot || 0), N = 24;
      for (var i = 0; i <= N; i++) { var a = s + (ccw ? -1 : 1) * span * i / N, px = rx * Math.cos(a), py = ry * Math.sin(a); pts.push(x + px * c - py * sn, y + px * sn + py * c); }
      return pts;
    }
    function rectBox(x, y, w, h) { var keep = bx; bx = [1e9, 1e9, -1e9, -1e9]; add([x, y, x + w, y, x + w, y + h, x, y + h]); var b = bx; bx = keep; return b; }
    function textBox(t, x, y) {
      var w = base.measureText(t).width, sz = parseFloat((/(\d+(?:\.\d+)?)px/.exec(base.font) || [0, 20])[1]), al = base.textAlign;
      return rectBox(al === 'center' ? x - w / 2 : (al === 'right' || al === 'end') ? x - w : x, y - sz, w, sz * 1.3);
    }
    function paint(kind, b, go) {
      var m = base.getTransform(), e = kind === 'stroke' ? base.lineWidth / 2 * Math.hypot(m.a, m.b) : 0;
      var glow = base.shadowBlur > 0 && colorAlpha(base.shadowColor) > 0;
      if (glow) e += base.shadowBlur * 2;
      var a = base.globalAlpha * colorAlpha(kind === 'stroke' ? base.strokeStyle : base.fillStyle);
      onPaint(n++, [b[0] - e, b[1] - e, b[2] + e, b[3] + e], a, glow, go, kind);
    }
    function grad(name) {
      return function () {
        var g = base[name].apply(base, arguments), addStop = g.addColorStop.bind(g); g.__minA = 1;
        g.addColorStop = function (o, c) { g.__minA = Math.min(g.__minA, colorAlpha(c)); addStop(o, c); };
        return g;
      };
    }
    var hooks = {
      beginPath: function () { bx = [1e9, 1e9, -1e9, -1e9]; base.beginPath(); },
      moveTo: function (x, y) { add([x, y]); base.moveTo(x, y); },
      lineTo: function (x, y) { add([x, y]); base.lineTo(x, y); },
      quadraticCurveTo: function (a, b, x, y) { add([a, b, x, y]); base.quadraticCurveTo(a, b, x, y); },
      bezierCurveTo: function (a, b, c, d, x, y) { add([a, b, c, d, x, y]); base.bezierCurveTo(a, b, c, d, x, y); },
      arcTo: function (a, b, c, d, r) { add([a, b, c, d]); base.arcTo(a, b, c, d, r); },
      arc: function (x, y, r, s, e, ccw) { add(arcPts(x, y, r, r, 0, s, e, ccw)); base.arc(x, y, r, s, e, ccw); },
      ellipse: function (x, y, rx, ry, rot, s, e, ccw) { add(arcPts(x, y, rx, ry, rot, s, e, ccw)); base.ellipse(x, y, rx, ry, rot, s, e, ccw); },
      rect: function (x, y, w, h) { add([x, y, x + w, y, x + w, y + h, x, y + h]); base.rect(x, y, w, h); },
      roundRect: function (x, y, w, h, r) { add([x, y, x + w, y, x + w, y + h, x, y + h]); base.roundRect(x, y, w, h, r); },
      fill: function () { var a = arguments; paint('fill', bx, function () { base.fill.apply(base, a); }); },
      stroke: function () { var a = arguments; paint('stroke', bx, function () { base.stroke.apply(base, a); }); },
      fillRect: function (x, y, w, h) { paint('fill', rectBox(x, y, w, h), function () { base.fillRect(x, y, w, h); }); },
      strokeRect: function (x, y, w, h) { paint('stroke', rectBox(x, y, w, h), function () { base.strokeRect(x, y, w, h); }); },
      fillText: function (t, x, y, mw) { paint('fill', textBox(t, x, y), function () { if (mw == null) base.fillText(t, x, y); else base.fillText(t, x, y, mw); }); },
      strokeText: function (t, x, y, mw) { paint('stroke', textBox(t, x, y), function () { if (mw == null) base.strokeText(t, x, y); else base.strokeText(t, x, y, mw); }); },
      createLinearGradient: grad('createLinearGradient'),
      createRadialGradient: grad('createRadialGradient')
    };
    return new Proxy(base, {
      get: function (t, k) { if (Object.prototype.hasOwnProperty.call(hooks, k)) return hooks[k]; var v = t[k]; return typeof v === 'function' ? v.bind(t) : v; },
      set: function (t, k, v) { t[k] = v; return true; }
    });
  }
  /* Which shapes make which piece. ops: [{box, alpha, glow}] in drawing order. Returns {gOf (piece per shape, -1 =
     stays on the set), groups: [{id, box, first}]}. */
  function planScene(ops) {
    var gOf = new Int16Array(ops.length).fill(-1), groups = [], cur = null;
    function inside(a, b) {  // how much of a lies inside b
      var w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
      return w > 0 && h > 0 ? w * h / Math.max(1, (a[2] - a[0]) * (a[3] - a[1])) : 0;
    }
    ops.forEach(function (o, i) {
      var b = o.box, w = b[2] - b[0], h = b[3] - b[1];
      if (!(w > 0 && h > 0) || o.glow) return;
      if (w >= W * .88 || w * h > W * H * .4) { cur = null; return; }      // sky, ground, walls, bands across: the set itself
      var small = Math.max(w, h) < 30 || w * h < 1100;
      var join = cur && (inside(b, cur.box) >= .6 || (!small && inside(cur.box, b) >= .8 && w * h < cur.area * 6));
      if (!join) {
        if (small) return;                                                  // crumbs on their own (stars, flowers) stay painted
        cur = { box: b.slice(), area: w * h, first: i, aMax: 0, ink: false, ops: [] }; groups.push(cur);
      } else {
        cur.box = [Math.min(cur.box[0], b[0]), Math.min(cur.box[1], b[1]), Math.max(cur.box[2], b[2]), Math.max(cur.box[3], b[3])];
        cur.area = (cur.box[2] - cur.box[0]) * (cur.box[3] - cur.box[1]);
      }
      cur.ops.push(i); cur.aMax = Math.max(cur.aMax, o.alpha); cur.ink = cur.ink || o.stroke;
    });
    var keep = groups.filter(function (g) {
      var b = g.box, w = b[2] - b[0], h = b[3] - b[1];
      if (g.aMax < .9 || Math.max(w, h) < 36) return false;                 // glows, smoke, see-through shapes, crumbs
      if (b[1] >= FOLD - 12 && (h < w * .5 || !g.ink || b[3] >= H - 4)) return false;   // painted on the floor: paths, ponds, rugs,
      // craters, tiles and pitch stripes (no ink outline), or cut by the bottom of the picture
      return true;
    }).sort(function (a, b) { return b.area - a.area; }).slice(0, MAX_PIECES).sort(function (a, b) { return a.first - b.first; });
    keep.forEach(function (g, id) { g.id = id; g.ops.forEach(function (i) { gOf[i] = id; }); });
    return { gOf: gOf, groups: keep };
  }
  function quadGeo(x0, y0, x1, y1) {  // a flat rectangle in stage units (y down), uv over it
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([x0, y0, 0, x1, y0, 0, x0, y1, 0, x1, y1, 0], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    return g;
  }
  function pieceMat(style, tex) {
    var c = { map: tex, emissiveMap: tex, emissive: 0xffffff, alphaTest: .5, transparent: true, depthTest: false, depthWrite: false };
    if (style === 'cel') return new T.MeshToonMaterial(Object.assign({ gradientMap: toonRamp }, c));
    var rough = { toy: .62, candy: .4, clay: .9, paper: 1 }[style] || .7;
    return new T.MeshStandardMaterial(Object.assign({ roughness: rough, metalness: 0, envMapIntensity: style === 'candy' ? .5 : .25 }, c));
  }
  function buildSet(sc) {
    var t0 = performance.now(), ops = [], tc = document.createElement('canvas'); tc.width = tc.height = 4;
    sc.draw(tracer(tc.getContext('2d'), function (i, b, a, glow, go, kind) {
      ops.push({ box: [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(W, b[2]), Math.min(H, b[3])], alpha: a, glow: glow, stroke: kind === 'stroke' });
    }));
    var plan = planScene(ops), gOf = plan.gOf;
    var flat = document.createElement('canvas'); flat.width = W; flat.height = H;
    sc.draw(tracer(flat.getContext('2d'), function (i, b, a, glow, go) { if (gOf[i] < 0) go(); }));
    var set = { tex: texOf(flat), pieces: [], root: new T.Group(), floorG: new T.Group(), wallG: new T.Group(), castG: new T.Group(),
      box: null, nFloor: 0, ms: 0 };
    set.root.add(set.floorG, set.wallG, set.castG);
    var bb = { x0: 1e9, x1: -1e9, y1: 0, z0: 1e9, z1: -1e9 };
    plan.groups.forEach(function (gr) {
      var b = gr.box, pad = 6;
      var x0 = Math.max(0, Math.floor(b[0]) - pad), y0 = Math.max(0, Math.floor(b[1]) - pad), x1 = Math.min(W, Math.ceil(b[2]) + pad), y1 = Math.min(H, Math.ceil(b[3]) + pad);
      var q = Math.min(BGQ, 2048 / Math.max(x1 - x0, y1 - y0)), cw = Math.ceil((x1 - x0) * q), chh = Math.ceil((y1 - y0) * q);
      if (cw < 8 || chh < 8) return;
      var cv = document.createElement('canvas'); cv.width = cw; cv.height = chh;
      var c = cv.getContext('2d', { willReadFrequently: true });
      c.setTransform(q, 0, 0, q, -x0 * q, -y0 * q);
      sc.draw(tracer(c, function (i, bx, a, glow, go) {
        if (gOf[i] === gr.id) go();
        else if (i > gr.first && a >= .9 && !glow) { c.globalCompositeOperation = 'destination-out'; go(); c.globalCompositeOperation = 'source-over'; }
      }));
      c.setTransform(1, 0, 0, 1, 0, 0);
      var px = c.getImageData(0, 0, cw, chh).data, xa = cw, xb = -1, ya = chh, yb = -1, x, y;
      for (y = 0; y < chh; y += 2) for (x = 0; x < cw; x += 2) if (px[(y * cw + x) * 4 + 3] > 127) { if (x < xa) xa = x; if (x > xb) xb = x; if (y < ya) ya = y; if (y > yb) yb = y; }
      if (xb < 0 || (xb - xa) / q < 24 || (yb - ya) / q < 24) return;        // cut away to (almost) nothing
      var sxa = x0 + xa / q, sxb = x0 + xb / q, sya = y0 + ya / q, syb = y0 + yb / q;
      var floor = syb > FOLD - 20, D = floor ? depthAt(Math.min(H, Math.max(FOLD + 2, syb))) : DB * .985, k = D / F;
      var rec = { q: q, ox: -x0 * q, oy: -y0 * q };
      var p = { geo: inflate(px, cw, chh, rec, { cells: 110, bevel: 26, rise: .9 }), tex: texOf(cv), floor: floor, D: D, k: k,
        gx: ((sxa + sxb) / 2 - CX) * k, mats: {}, refl: null, main: null };
      // the shadow copy of something wide is narrowed first: turned to face the sun, a whole mountain range would
      // reach from the back wall to the camera; narrowed, it throws a shadow as deep as a big tree's
      var cxs = (sxa + sxb) / 2, thin = Math.min(1, 160 / Math.max(1, sxb - sxa));
      p.SQ = new T.Matrix4().makeTranslation(cxs, 0, 0).multiply(new T.Matrix4().makeScale(thin, 1, 1)).multiply(new T.Matrix4().makeTranslation(-cxs, 0, 0));
      p.M = new T.Matrix4().makeTranslation(-CX * k, CAMH + HY * k, -D).multiply(new T.Matrix4().makeScale(k, -k, k));
      p.mesh = new T.Mesh(p.geo); p.mesh.matrixAutoUpdate = false; p.mesh.frustumCulled = false;
      p.mesh.renderOrder = -8 + set.pieces.length * .01;
      if (floor) {
        set.floorG.add(p.mesh); set.nFloor++;
        p.refl = reflMaterial(p.tex, 55, .5);   // scenery: a short, faint mirror image, the actors stay the stars
        p.caster = new T.Mesh(p.geo, casterMat(p.tex)); p.caster.matrixAutoUpdate = false; p.caster.frustumCulled = false;
        p.caster.castShadow = true; p.caster.renderOrder = -20; set.castG.add(p.caster);
        bb.x0 = Math.min(bb.x0, (sxa - CX) * k); bb.x1 = Math.max(bb.x1, (sxb - CX) * k);
        bb.z0 = Math.min(bb.z0, -D - 60); bb.z1 = Math.max(bb.z1, -D + 60); bb.y1 = Math.max(bb.y1, (syb - sya) * k);
      } else {
        // floating on the wall: a soft drop shadow just behind it, cast by the sun's direction
        var s = .25, pd = 12, dc = document.createElement('canvas'); dc.width = Math.ceil(cw * s) + pd * 2; dc.height = Math.ceil(chh * s) + pd * 2;
        var d2 = dc.getContext('2d'); d2.filter = 'blur(3px)'; d2.drawImage(cv, pd, pd, cw * s, chh * s); d2.filter = 'none';
        d2.globalCompositeOperation = 'source-in'; d2.fillStyle = '#fff'; d2.fillRect(0, 0, dc.width, dc.height);
        var e = pd / (s * q);
        var dtex = new T.CanvasTexture(dc);
        p.drop = new T.Mesh(quadGeo(x0 - e, y0 - e, x0 + dc.width / (s * q) - e, y0 + dc.height / (s * q) - e),
          new T.MeshBasicMaterial({ map: dtex, transparent: true, depthTest: false, depthWrite: false, opacity: .3 }));
        p.drop.matrixAutoUpdate = false; p.drop.frustumCulled = false; p.drop.renderOrder = p.mesh.renderOrder - .005;
        set.wallG.add(p.drop, p.mesh);
      }
      set.pieces.push(p);
    });
    if (set.nFloor) set.box = bb;
    set.ms = Math.round(performance.now() - t0);
    return set;
  }
  var sets = {}, setOrder = [], activeSet = null;
  function sceneSet(ref) {
    if (sets[ref] !== undefined) return sets[ref];
    var sc = TL.SCENES.filter(function (s) { return s.id === ref; })[0], set = null;
    if (sc) { try { set = buildSet(sc); } catch (e) { console.error('3D background pieces', e); set = null; } }   // null: the flat picture
    sets[ref] = set; setOrder.push(ref);
    if (setOrder.length > 3) { var old = setOrder.shift(); if (sets[old] && sets[old] !== activeSet) disposeSet(sets[old]); delete sets[old]; }
    return set;
  }
  function disposeSet(s) {
    s.tex.dispose();
    s.pieces.forEach(function (p) {
      p.geo.dispose(); p.tex.dispose(); Object.keys(p.mats).forEach(function (k) { p.mats[k].dispose(); });
      if (p.refl) p.refl.dispose(); if (p.caster) p.caster.material.dispose();
      if (p.drop) { p.drop.geometry.dispose(); p.drop.material.map.dispose(); p.drop.material.dispose(); }
    });
  }
  var pieceLit = { c: 1, e: .2 }, PM = new T.Matrix4(), PS = new T.Matrix4(), PR = new T.Matrix4(), PT = new T.Matrix4();
  function updateSet(set, lk, sunYaw) {
    var on = lk.shadow > .01, ox = Math.max(-36, Math.min(36, -sunDir.x / Math.max(.3, sunDir.y) * 10)), oy = 6 + 8 * (1 - sunDir.y);
    set.pieces.forEach(function (p) {
      var mat = p.mats[lk.style] || (p.mats[lk.style] = pieceMat(lk.style, p.tex));
      mat.color.setScalar(pieceLit.c); mat.emissiveIntensity = pieceLit.e;
      p.main = mat; p.mesh.material = mat;
      p.mesh.matrix.multiplyMatrices(p.M, PS.makeScale(1, 1, lk.puff));
      if (p.caster) {   // turned about its foot to face the sun, like the actors' shadow copies
        PM.makeTranslation(p.gx, 0, -p.D).multiply(PR.makeRotationY(sunYaw)).multiply(PT.makeTranslation(-p.gx, 0, p.D));
        p.caster.matrix.multiplyMatrices(PM, p.mesh.matrix).multiply(p.SQ); p.caster.visible = on;
      }
      if (p.drop) {
        p.drop.matrix.multiplyMatrices(p.M, PT.makeTranslation(ox, oy, 0));
        p.drop.material.opacity = lk.shadow * .42; p.drop.material.color.copy(catcherMat.color); p.drop.visible = on;
      }
    });
  }

  /* ------------------------------------------------------------------ air: dust, snow, rain, fireflies, bubbles, leaves, confetti */
  function spriteTex(kind) {
    var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d');
    if (kind === 'rain') { var g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(210,225,255,0)'); g.addColorStop(1, 'rgba(210,225,255,.95)'); x.fillStyle = g; x.fillRect(29, 0, 6, 64); }
    else if (kind === 'bubbles') { x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 4; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.stroke(); x.fillStyle = 'rgba(255,255,255,.25)'; x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(22, 22, 6, 0, 7); x.fill(); }
    else if (kind === 'leaves') { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(32, 32, 26, 12, .7, 0, 7); x.fill(); }
    else if (kind === 'confetti') { x.fillStyle = '#fff'; x.fillRect(16, 22, 32, 20); }
    else { var r = x.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); }
    return new T.CanvasTexture(c);
  }
  var AIR = {
    dust: { n: 260, size: 6, color: 0xfff2cc, add: true, op: .55 },
    snow: { n: 520, size: 9, color: 0xffffff, add: false, op: .95 },
    rain: { n: 600, size: 26, color: 0xcfe0ff, add: false, op: .75 },
    fireflies: { n: 90, size: 14, color: 0xd9ff6b, add: true, op: 1 },
    bubbles: { n: 140, size: 18, color: 0xdff6ff, add: false, op: .8 },
    leaves: { n: 120, size: 16, color: 0xffffff, add: false, op: 1, colors: ['#ff8a2b', '#ffc532', '#d9541e', '#9be15d'] },
    confetti: { n: 360, size: 12, color: 0xffffff, add: false, op: 1, colors: ['#ff4fa3', '#4757ff', '#ffc532', '#1fbf63', '#2fd3ff', '#ff3048'] }
  };
  var airSets = {};
  function airSet(kind) {
    if (airSets[kind]) return airSets[kind];
    var A = AIR[kind], seeds = [], tex = spriteTex(kind);
    var rnd = (function () { var s = TL.hash(kind) >>> 0 || 7; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    for (var i = 0; i < A.n; i++) seeds.push([rnd(), rnd(), rnd(), rnd()]);
    function layer(front) {
      var g = new T.BufferGeometry(), pos = new Float32Array(A.n * 3), col = new Float32Array(A.n * 3), c = new T.Color();
      for (var i = 0; i < A.n; i++) { c.set(A.colors ? A.colors[i % A.colors.length] : A.color); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
      var m = new T.PointsMaterial({ map: tex, size: A.size, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: A.op, depthWrite: false, depthTest: false,
        blending: A.add ? T.AdditiveBlending : T.NormalBlending, fog: !A.add });
      var p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = front ? 900000 : 8; p.visible = false; scene.add(p);
      return p;
    }
    airSets[kind] = { A: A, seeds: seeds, back: layer(false), front: layer(true) };
    return airSets[kind];
  }
  var tmpV = new T.Vector3();
  function updateAir(kind, amt, t) {
    Object.keys(airSets).forEach(function (k) { airSets[k].back.visible = airSets[k].front.visible = false; });
    if (!AIR[kind] || amt <= 0) return;
    var S = airSet(kind), A = S.A, n = Math.round(A.n * Math.min(1, amt)), half = Math.ceil(n / 2);
    [S.back, S.front].forEach(function (pts, layerI) {
      var pos = pts.geometry.attributes.position.array, used = 0;
      for (var i = layerI; i < n; i += 2) {
        var s = S.seeds[i], sx, sy, D, front = layerI === 1;
        D = front ? depthAt(640 + s[1] * 160) : depthAt(FOLD + 6 + s[1] * 120);
        var span = 900, x0 = s[0] * 1700 - 210;
        if (kind === 'snow') { sy = (s[2] * span + t * (45 + 40 * s[3])) % span - 80; sx = x0 + Math.sin(t * .9 + i) * 22; }
        else if (kind === 'rain') { sy = (s[2] * span + t * (900 + 300 * s[3])) % span - 80; sx = x0 + (sy * .08); }
        else if (kind === 'leaves' || kind === 'confetti') { sy = (s[2] * span + t * (60 + 50 * s[3])) % span - 80; sx = x0 + Math.sin(t * 1.3 + i * 1.7) * 40; }
        else if (kind === 'bubbles') { sy = span - ((s[2] * span + t * (50 + 40 * s[3])) % span) - 60; sx = x0 + Math.sin(t * 1.7 + i) * 16; }
        else if (kind === 'fireflies') { sy = 380 + s[2] * 300 + Math.sin(t * .7 + i * 2.1) * 40; sx = x0 + Math.cos(t * .5 + i) * 50; }
        else { sy = s[2] * 720 + Math.sin(t * .3 + i) * 30; sx = x0 + Math.sin(t * .2 + i * 3) * 50 + t * 6 % 60; }
        world(sx, sy, D, tmpV);
        if (kind !== 'fireflies' && kind !== 'dust' && kind !== 'bubbles' && tmpV.y < 0) tmpV.y = -9999;  // landed: out of sight
        pos[used * 3] = tmpV.x; pos[used * 3 + 1] = tmpV.y; pos[used * 3 + 2] = tmpV.z; used++;
      }
      pts.geometry.setDrawRange(0, used);
      pts.geometry.attributes.position.needsUpdate = true;
      // sizes are in screen pixels at the reference depth: world size = stage px * D/F, and three's point size
      // attenuation is size * (canvas height / 2) / depth
      pts.material.size = A.size * 2 * F / H * (layerI ? 1.25 : .9);
      pts.material.opacity = kind === 'fireflies' ? A.op * (.55 + .45 * Math.sin(t * 3)) : A.op;
      pts.visible = used > 0;
    });
    void half;
  }

  /* ------------------------------------------------------------------ the look: lights, fog, materials */
  /* si/hi: sun and sky strength (about 1 = a surface facing the camera shows its own colour); env: shine on glossy
     parts; E: how much of the background shows unlit; B: how bright the background ends up (1 = as drawn). */
  var LIGHT = {
    studio: { sun: 0xffffff, si: .95, sky: 0xffffff, ground: 0xd6d0ea, hi: .95, env: .5, E: .28, B: 1, fog: 0xe8ecff },
    sunny: { sun: 0xfff1d8, si: 1.15, sky: 0xd4ebff, ground: 0xc8dcaa, hi: .75, env: .6, E: .2, B: 1, fog: 0xdcefff },
    golden: { sun: 0xffa95a, si: 1.15, sky: 0xffd6a8, ground: 0x8a6a8e, hi: .6, env: .45, E: .16, B: .92, fog: 0xffc89a },
    night: { sun: 0xa9bcff, si: .8, sky: 0x4a5fb0, ground: 0x1a1e40, hi: .7, env: .25, E: .12, B: .55, fog: 0x1c2452 },
    spooky: { sun: 0x9dff9a, si: .95, sky: 0x6a4d9f, ground: 0x15122a, hi: .6, env: .25, E: .14, B: .6, fog: 0x3b2c5e },
    party: { sun: 0xffffff, si: .45, sky: 0x7a6cff, ground: 0x241640, hi: .65, env: .5, E: .2, B: .65, fog: 0x4a2a7a }
  };
  var WARM = new T.Color(0xffb070), COOL = new T.Color(0x9fc0ff), tmpC = new T.Color();
  function tint(hex, warm) { tmpC.set(hex); return tmpC.lerp(warm > 0 ? WARM : COOL, Math.abs(warm) * .55).clone(); }
  var sunDir = new T.Vector3(), FILL_N = new T.Vector3(.25, .35, 1).normalize();
  function applyLook(lk, t) {
    var P = LIGHT[lk.light] || LIGHT.studio, PI = Math.PI;
    sun.color.copy(tint(P.sun, lk.warm)); sun.intensity = P.si * PI;
    hemi.color.copy(tint(P.sky, lk.warm * .5)); hemi.groundColor.set(P.ground); hemi.intensity = P.hi * PI * .55;
    rim.color.copy(tint(P.sky, lk.warm * .3)); rim.intensity = P.hi * PI * .5;
    // the sun comes from the side (left or right), high or low, a touch behind the set: actors stand near the
    // bottom of the picture, so a shadow thrown forward would leave the frame and one thrown back would hide behind
    // them; sideways it lies on the floor next to them. A soft front light (fill) keeps the faces lit.
    var elev = (8 + lk.high * 67) * D2R, side = lk.sun < 0 ? Math.min(-.25, lk.sun) : Math.max(.25, lk.sun);
    sunDir.set(side * Math.cos(elev), Math.sin(elev), -.18 * Math.cos(elev)).normalize();
    fill.color.copy(sun.color); fill.intensity = sun.intensity * .55;
    sun.shadow.intensity = 1;
    catcherMat.opacity = lk.shadow * .72;
    catcherMat.color.copy(tint(P.ground, lk.warm * .3)).multiplyScalar(.35);
    sun.shadow.radius = 1 + lk.soft * 9;
    renderer.toneMappingExposure = lk.bright;
    scene.environmentIntensity = P.env;
    scene.fog.color.copy(tint(P.fog, lk.warm * .4));
    scene.fog.near = 750; scene.fog.far = lk.fog > .01 ? 750 + (DB - 650) / lk.fog * 1.4 : 1e7;   // full fog: the back wall ~70% hazy
    renderer.setClearColor(scene.fog.color);
    // the background: E of it shows as drawn, the rest is lit; scaled so that it ends up B bright under any light
    // (shadows, light colour and the sun's direction still show on it)
    var lit = (sun.intensity * Math.max(0, BG_N.dot(sunDir)) + fill.intensity * Math.max(0, BG_N.dot(FILL_N)) + hemi.intensity * (BG_N.y * .5 + .5)) / PI;
    bgMat.emissiveIntensity = P.E * P.B; bgMat.color.setScalar(Math.max(0, P.B - P.E * P.B) / Math.max(.2, lit));
    // scene pieces the same way, for a face looking at the camera (their rounded edges then catch more or less light)
    var litF = (sun.intensity * Math.max(0, sunDir.z) + fill.intensity * FILL_N.z + hemi.intensity * .5) / PI;
    // (more of their own colour than the flat set: a puffed shape turns most of its surface away from the light)
    var Ep = Math.max(.45, P.E);
    pieceLit.e = Ep * P.B; pieceLit.c = Math.max(0, P.B - Ep * P.B) / Math.max(.2, litF) * 1.15;
    reflTint.copy(tint(P.sky, lk.warm * .3)).lerp(new T.Color(1, 1, 1), .6);
    party.forEach(function (p, i) {
      if (lk.light !== 'party') { p.intensity = 0; return; }
      var a = t * 1.3 + i * 2.094;
      p.position.set(Math.cos(a) * 650, 380 + Math.sin(t * 2 + i) * 120, -1250 + Math.sin(a) * 250);
      p.intensity = 2.6 * PI * 1.2;
    });
  }

  /* ------------------------------------------------------------------ one frame */
  var M1 = new T.Matrix4(), M2 = new T.Matrix4(), M3 = new T.Matrix4(), SH = new T.Matrix4(), MP = new T.Matrix4(), box = { x0: 0, x1: 0, y1: 0, z0: 0, z1: 0 };
  var stats = { frames: 0, ms: 0, parts: 0 };
  function blink(id, t) { var ph = (TL.hash(id) % 1000) / 1000 * 3.6, k = (t + ph) % 3.7; return k < .07 ? k / .07 : k < .14 ? 1 - (k - .07) / .07 : 0; }

  function draw(ctx, movie, chars, t, fr, list, o) {
    var t0 = performance.now(), lk = R.look(movie);
    // output size: what the frame covers on the caller's canvas
    var tr = ctx.getTransform ? ctx.getTransform() : { a: 1, d: 1 };
    var pw = Math.max(16, Math.round(fr.w * Math.abs(tr.a))), ph = Math.max(16, Math.round(H * Math.abs(tr.d)));
    var cap = Math.min(1, 2048 / Math.max(pw, ph)); pw = Math.round(pw * cap); ph = Math.round(ph * cap);
    if (canvas.width !== pw || canvas.height !== ph) renderer.setSize(pw, ph, false);
    setCamera(fr);
    applyLook(lk, t);

    // a premade scene comes in pieces (see "the premade backgrounds, in pieces"); colours and pictures stay flat
    var ref = movie.bg || 'b:park', set = ref.indexOf('b:') === 0 ? sceneSet(ref) : null;
    if (set !== activeSet) { if (activeSet) scene.remove(activeSet.root); if (set) scene.add(set.root); activeSet = set; }
    var tex = set ? set.tex : bgTexture(movie.bg, fr);
    if (bgMat.map !== tex) { bgMat.map = tex; bgMat.emissiveMap = tex; bgMat.needsUpdate = true; }

    // actors, back to front (the 2D order)
    var used = 0, nb = 0, nc = 0, style = lk.style, puff = lk.puff, sunYaw = Math.atan2(sunDir.x, sunDir.z);
    box.x0 = 1e9; box.x1 = -1e9; box.y1 = 0; box.z0 = 1e9; box.z1 = -1e9;
    list.forEach(function (it, ai) {
      var a = it.a, st = it.st, ch = TL.charFor(chars, a.char), anim = TL.findAnim(ch, st.anim);
      var pose = Object.assign({}, TL.animPose(ch, anim, st.local, st.speed), { t: t }), s = a.s || 1, flip = st.f < 0;
      var L = Object.assign({}, TL.DEFAULT_LOOK, ch.look || {}), ck = charKey(ch); if (ch.paper) L._paper = ch;
      var face = { mouth: TL.mouthAt ? TL.mouthAt(movie, a.id, t) : 0, blink: blink(a.id, t), t: t };
      var air = TL.isAir && TL.isAir(ch), foot = TL.footY(ch) * s;
      var fy = Math.max(FOLD + 8, air ? Math.max(st.y + foot, 600) : st.y + foot);
      var D = depthAt(fy), k = D / F;
      M1.makeTranslation((st.x - CX) * k, CAMH - (st.y - HY) * k, -D);
      M1.multiply(M2.makeScale((flip ? -1 : 1) * k * s, -k * s, k * s));
      var solved = TL.solve(ch, pose).slice().sort(function (p, q) { return (p.b.z || 0) - (q.b.z || 0); }), segI = 0;
      // the shadow copy: turned about the point under the actor's hip to face the sun
      var gx = (st.x - CX) * k;
      SH.makeTranslation(gx, 0, -D).multiply(M2.makeRotationY(sunYaw)).multiply(M3.makeTranslation(-gx, 0, D));
      solved.forEach(function (sv, pi) {
        if (sv.b.kind === 'root') return;
        var rec = getPart(ck, ch, L, sv, sv.b.kind === 'seg' ? segI++ : 0);
        if (rec.empty) return;
        var m = partMesh(used++), tx = partTex(rec, sv, L, face);
        var mat = rec.mats[style] || (rec.mats[style] = makeMat(style, rec.tex));
        if (mat.map !== tx) mat.map = tx;
        if (!rec.refl) rec.refl = reflMaterial(rec.tex);
        rec.refl.uniforms.map.value = tx;
        m.geometry = rec.geo; m.material = mat; m.userData.main = mat; m.userData.refl = rec.refl;
        MP.makeRotationZ(sv.a).setPosition(sv.x, sv.y, (sv.b.z || 0) * .6);
        MP.multiply(M2.makeScale(1, 1, puff));
        m.matrix.multiplyMatrices(M1, MP);
        m.renderOrder = 1000 + ai * 100 + pi;
        m.visible = true;
        var cm = casterMesh(nc++), cmat = rec.smat || (rec.smat = casterMat(rec.tex));
        if (cmat.map !== tx) cmat.map = tx;
        cm.geometry = rec.geo; cm.material = cmat; cm.matrix.multiplyMatrices(SH, m.matrix); cm.matrixWorld.copy(cm.matrix);
        cm.visible = lk.shadow > .01;
      });
      // a soft contact shadow under whatever stands on the floor
      if (!air) {
        var lift = Math.max(0, -(pose.r ? pose.r[1] : 0)), kk = Math.max(.35, 1 - lift / 160), bm = blobMesh(nb++);
        bm.position.set((st.x - CX) * k, .5, -D);
        bm.scale.set(120 * s * k * kk * (L.width || 1), 1, 34 * s * k * kk);
        bm.material.opacity = .5 * lk.shadow * kk; bm.visible = lk.shadow > .01;
      }
      var hx = (st.x - CX) * k, hw = 160 * s * k;
      box.x0 = Math.min(box.x0, hx - hw); box.x1 = Math.max(box.x1, hx + hw); box.z0 = Math.min(box.z0, -D - hw); box.z1 = Math.max(box.z1, -D + hw);
      box.y1 = Math.max(box.y1, CAMH - (st.y - HY - 160 * s) * k);
    });
    for (var i = used; i < pool.length; i++) pool[i].visible = false;
    for (var ci = nc; ci < casters.length; ci++) casters[ci].visible = false;
    for (var j = nb; j < blobs.length; j++) blobs[j].visible = false;
    stats.parts = used;
    if (set) {
      updateSet(set, lk, sunYaw);
      if (set.box) { box.x0 = Math.min(box.x0, set.box.x0); box.x1 = Math.max(box.x1, set.box.x1); box.z0 = Math.min(box.z0, set.box.z0); box.z1 = Math.max(box.z1, set.box.z1); box.y1 = Math.max(box.y1, set.box.y1); }
    }

    // the sun's shadow box hugs the actors, the scene pieces and the shadows they throw
    if (list.length || (set && set.box)) {
      var cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2, ext = Math.max(box.x1 - box.x0, box.z1 - box.z0) / 2;
      var throwLen = Math.min(2500, box.y1 / Math.max(.15, sunDir.y) * Math.hypot(sunDir.x, sunDir.z));
      var r = ext + throwLen * .6 + 200;
      sun.target.position.set(cx - sunDir.x * throwLen * .4, 0, cz - sunDir.z * throwLen * .4);
      sun.position.copy(sun.target.position).addScaledVector(sunDir, 8000);
      var sc = sun.shadow.camera; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 10; sc.far = 20000; sc.updateProjectionMatrix();
      sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    }

    updateAir(lk.air, lk.airAmt, t);

    // reflections: the actors mirrored under the floor, drawn to a texture, then blended onto the floor
    var refl = lk.reflect > .01 && (used > 0 || (set && set.nFloor > 0));
    reflQuad.visible = false;
    if (refl) {
      var rw = Math.max(8, pw >> 1), rh = Math.max(8, ph >> 1);
      if (rt.width !== rw || rt.height !== rh) rt.setSize(rw, rh);
      bgMesh.visible = catcher.visible = false; setVisible(blobs, false); setAir(false); var castOn = casters.filter(function (c) { return c.visible; }); setVisible(castOn, false);
      charsRoot.scale.y = -1; charsRoot.updateMatrixWorld(true);
      pool.forEach(function (m) { if (m.visible) m.material = m.userData.refl; });
      if (set) {   // what stands on the floor is mirrored too; what floats on the wall is not
        set.wallG.visible = set.castG.visible = false; set.floorG.scale.y = -1; set.floorG.updateMatrixWorld(true);
        set.pieces.forEach(function (p) { if (p.floor) p.mesh.material = p.refl; });
      }
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.setClearColor(scene.fog.color, 1);
      pool.forEach(function (m) { if (m.visible) m.material = m.userData.main; });
      charsRoot.scale.y = 1; charsRoot.updateMatrixWorld(true);
      if (set) {
        set.wallG.visible = set.castG.visible = true; set.floorG.scale.y = 1; set.floorG.updateMatrixWorld(true);
        set.pieces.forEach(function (p) { p.mesh.material = p.main; });
      }
      bgMesh.visible = catcher.visible = true; setVisible(blobs, true, nb); setAir(true); setVisible(castOn, true);
      var u = reflQuad.material.uniforms;
      u.strength.value = lk.reflect * .75; u.blur.value = .6 + lk.soft * 1.6; u.texel.value.set(1 / rw, 1 / rh, 0);
      reflQuad.visible = true;
    }

    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    ctx.drawImage(canvas, fr.x, 0, fr.w, H);
    stats.frames++; stats.ms = stats.ms * .9 + (performance.now() - t0) * .1;
    return true;
  }
  function setVisible(arr, v, n) { arr.forEach(function (m, i) { m.visible = v && (n == null || i < n); }); }
  var airShown = [];
  function setAir(v) {
    if (!v) { airShown = []; Object.keys(airSets).forEach(function (k) { [airSets[k].back, airSets[k].front].forEach(function (p) { if (p.visible) { airShown.push(p); p.visible = false; } }); }); }
    else airShown.forEach(function (p) { p.visible = true; });
  }

  R.engine = {
    draw: draw,
    stats: function () {
      return { frames: stats.frames, ms: Math.round(stats.ms * 10) / 10, parts: stats.parts, cached: parts.size, size: [canvas.width, canvas.height],
        pieces: activeSet ? activeSet.pieces.length : 0, standing: activeSet ? activeSet.nFloor : 0, setMs: activeSet ? activeSet.ms : 0 };
    },
    renderer: renderer,
    _debug: { sun: sun, sunDir: sunDir, scene: scene, camera: camera, bgMesh: bgMesh, sceneSet: sceneSet }   // for tools/3d only
  };
})();
