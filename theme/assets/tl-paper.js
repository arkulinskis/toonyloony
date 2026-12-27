/* tl-paper: a character drawn on real paper (#paper). The photo is worked on in this page only: it is never sent and never kept.
   What is kept is the cut-out, inside the character: char.paper = {v, pic (data URL, up to 340 px), rig, j: {joint: [x, y]}}.
     TL.paperChar(pic, rig, j, name)   a biped or quad character whose sticks have the lengths of the drawing
     TL.loadPaper(chars)               decodes and cuts the pictures of paper characters; everything that draws waits for it
     TL.drawPaper(ctx, sv, ch)         one part in its bone frame (TL.drawPart asks for it, so 2D, 3D and video all work)
     TL.paperKey(ch)                   changes when the picture is ready (the 3D part cache)
     TL.paperMask(img)                 finds the drawing: {w, h, rgb, mask, paper (0..1: how much of the picture is plain paper)}
     TL.paperJoints(mask, w, h, rig)   where the joints probably are
   Without char.paper (a class where pictures don't travel) the same character is drawn as an ordinary block hero. */
(function () {
  'use strict';
  var TL = window.TL = window.TL || {}, esc = UI.esc;
  var KEEP = 340, WORK = 560;
  /* joint: [key, what the child reads, a small in-between dot?]; bones: [bone, from joint, to joint, parent joint (its offset is measured from there)] */
  var RIGS = {
    biped: { name: 'Two legs', emoji: '🧍', joints: [['top', 'Top of the head'], ['neck', 'Neck'], ['hip', 'Bottom of the tummy'], ['shL', 'Shoulder'], ['elL', 'Elbow', 1], ['haL', 'Hand'], ['shR', 'Other shoulder'], ['elR', 'Other elbow', 1], ['haR', 'Other hand'],
      ['leL', 'Top of the leg'], ['knL', 'Knee', 1], ['foL', 'Foot'], ['leR', 'Top of the other leg'], ['knR', 'Other knee', 1], ['foR', 'Other foot']],
      bones: [['torso', 'hip', 'neck'], ['head', 'neck', 'top'], ['aL1', 'shL', 'elL'], ['aL2', 'elL', 'haL'], ['aR1', 'shR', 'elR'], ['aR2', 'elR', 'haR'], ['lL1', 'leL', 'knL'], ['lL2', 'knL', 'foL'], ['lR1', 'leR', 'knR'], ['lR2', 'knR', 'foR']] },
    quad: { name: 'Four legs', emoji: '🐕', joints: [['top', 'Top of the head'], ['neck', 'Neck'], ['hip', 'Back end'], ['blT', 'Back leg, top'], ['blK', 'Back knee', 1], ['blF', 'Back foot'], ['brT', 'Other back leg, top'], ['brK', 'Other back knee', 1], ['brF', 'Other back foot'],
      ['flT', 'Front leg, top'], ['flK', 'Front knee', 1], ['flF', 'Front foot'], ['frT', 'Other front leg, top'], ['frK', 'Other front knee', 1], ['frF', 'Other front foot']],
      bones: [['torso', 'hip', 'neck'], ['head', 'neck', 'top'], ['bl1', 'blT', 'blK'], ['bl2', 'blK', 'blF'], ['br1', 'brT', 'brK'], ['br2', 'brK', 'brF'], ['fl1', 'flT', 'flK'], ['fl2', 'flK', 'flF'], ['fr1', 'frT', 'frK'], ['fr2', 'frK', 'frF']] }
  };
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function ctxOf(c) { return c.getContext('2d', { willReadFrequently: true }); }

  /* ------------------------------------------------------------------ finding the drawing */
  /* Paper is never evenly lit: the light on it is measured first, and ink is what is darker or more colourful than
     the paper around it. Then everything the outside can't reach is inside the drawing (so a white face stays white). */
  function solve(use, basis, k) {  // least squares, 6 unknowns, with a little weight on "flat" so a corner can't run away
    var A = [], i, j, r, c; for (i = 0; i < 6; i++) { A.push([0, 0, 0, 0, 0, 0, 0]); A[i][i] = i ? use.length * .004 : 1e-9; }
    use.forEach(function (p) { var b = basis(p); for (i = 0; i < 6; i++) { for (j = 0; j < 6; j++) A[i][j] += b[i] * b[j]; A[i][6] += b[i] * p[k]; } });
    for (i = 0; i < 6; i++) { r = i; for (j = i + 1; j < 6; j++) if (Math.abs(A[j][i]) > Math.abs(A[r][i])) r = j; var t = A[i]; A[i] = A[r]; A[r] = t; for (j = 0; j < 6; j++) if (j !== i) { var f = A[j][i] / (A[i][i] || 1e-9); for (c = i; c < 7; c++) A[j][c] -= f * A[i][c]; } }
    return A.map(function (row, n) { return row[6] / (row[n] || 1e-9); });
  }
  TL.paperMask = function (img, strength, pre) {
    var d = pre;
    if (!d) {
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(1, WORK / Math.max(iw, ih)), c = canvas(iw * k, ih * k), x = ctxOf(c);
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      var px = x.getImageData(0, 0, c.width, c.height).data, w = c.width, h = c.height, n = w * h, i, j, ch;
      // the light on the paper as a smooth surface: fitted to the brightest points, then again without what is darker than it
      var pts = [], fit = null, one = Math.max(5, Math.round(w / 60)), pass, q, r;
      for (j = one >> 1; j < h; j += one) for (i = one >> 1; i < w; i += one) { var o = (j * w + i) * 4; pts.push([i / w - .5, j / h - .5, px[o], px[o + 1], px[o + 2], px[o] + px[o + 1] + px[o + 2]]); }
      pts.sort(function (p, z) { return z[5] - p[5]; });
      var use = pts.slice(0, Math.max(12, Math.floor(pts.length * .35)));
      function basis(p) { return [1, p[0], p[1], p[0] * p[1], p[0] * p[0], p[1] * p[1]]; }
      function at(co, p) { var bs = basis(p), v = 0; for (var z = 0; z < 6; z++) v += co[z] * bs[z]; return v; }
      for (pass = 0; pass < 5; pass++) {
        fit = [2, 3, 4, 5].map(function (k) { return solve(use, basis, k); });
        use = pts.filter(function (p) { var m = at(fit[3], p); return p[5] > m * .93 && p[5] < m * 1.1; });
        if (use.length < 12) { use = pts.slice(0, 12); fit = [2, 3, 4, 5].map(function (k) { return [use.reduce(function (sum, p) { return sum + p[k]; }, 0) / 12, 0, 0, 0, 0, 0]; }); break; }
      }
      var rgb = new Uint8ClampedArray(n * 3), ink = new Float32Array(n);
      for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
        var p4 = (j * w + i) * 4, p = j * w + i, lo = 9, hi = 0, xy = [i / w - .5, j / h - .5];
        for (ch = 0; ch < 3; ch++) {
          var bg = at(fit[ch], xy); r = Math.min(1.05, px[p4 + ch] / Math.max(40, bg));
          rgb[p * 3 + ch] = Math.min(255, r * 252); lo = Math.min(lo, r); hi = Math.max(hi, r);
        }
        ink[p] = Math.max((1 - (lo + hi) / 2) * 1.25, (hi - lo) * 1.35);
      }
      var plain = 0; for (i = 0; i < n; i++) if (ink[i] < .13) plain++;
      d = { w: w, h: h, rgb: rgb, ink: ink, paper: plain / n };
    }
    d.mask = fill(d, .36 - (strength == null ? .5 : strength) * .28);
    return d;
  };
  function grow(m, w, h, r, on) {  // dilate (on = 1) or erode (on = 0) by r steps
    for (var s = 0; s < r; s++) {
      var o = m.slice();
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var p = y * w + x; if ((o[p] ? 1 : 0) === on) continue; if ((x && (o[p - 1] ? 1 : 0) === on) || (x < w - 1 && (o[p + 1] ? 1 : 0) === on) || (y && (o[p - w] ? 1 : 0) === on) || (y < h - 1 && (o[p + w] ? 1 : 0) === on)) m[p] = on; }
    }
    return m;
  }
  function pieces(m, w, h) {
    var id = new Int32Array(w * h), out = [], st = [];
    for (var s = 0; s < w * h; s++) if (m[s] && !id[s]) {
      var c = { n: 0, edge: 0, id: out.length + 1 }; out.push(c); st.push(s); id[s] = c.id;
      while (st.length) { var p = st.pop(), x = p % w, y = (p - x) / w; c.n++; if (!x || !y || x === w - 1 || y === h - 1) c.edge++;
        if (x && m[p - 1] && !id[p - 1]) { id[p - 1] = c.id; st.push(p - 1); } if (x < w - 1 && m[p + 1] && !id[p + 1]) { id[p + 1] = c.id; st.push(p + 1); }
        if (y && m[p - w] && !id[p - w]) { id[p - w] = c.id; st.push(p - w); } if (y < h - 1 && m[p + w] && !id[p + w]) { id[p + w] = c.id; st.push(p + w); } }
    }
    return { id: id, list: out };
  }
  function fill(d, cut) {
    var w = d.w, h = d.h, n = w * h, m = new Uint8Array(n), i, gap = 3;
    for (i = 0; i < n; i++) m[i] = d.ink[i] > cut ? 1 : 0;
    // things that hang over the edge of the picture (a table, a thumb, a shadow) go, unless nothing else is there
    var pc = pieces(m, w, h), inner = pc.list.filter(function (c) { return !c.edge; }).reduce(function (s, c) { return Math.max(s, c.n); }, 0);
    var drop = {}; pc.list.forEach(function (c) { if ((c.edge && inner > c.n * .12) || c.n < 14) drop[c.id] = 1; });
    for (i = 0; i < n; i++) if (m[i] && drop[pc.id[i]]) m[i] = 0;
    grow(m, w, h, gap, 1);
    var out = new Uint8Array(n), st = [];  // the outside, from the border in
    function go(p) { if (!m[p] && !out[p]) { out[p] = 1; st.push(p); } }
    for (i = 0; i < w; i++) { go(i); go(n - 1 - i); } for (i = 0; i < h; i++) { go(i * w); go(i * w + w - 1); }
    while (st.length) { var p = st.pop(), x = p % w; if (x) go(p - 1); if (x < w - 1) go(p + 1); if (p >= w) go(p - w); if (p < n - w) go(p + w); }
    for (i = 0; i < n; i++) m[i] = out[i] ? 0 : 1;
    grow(m, w, h, gap - 1, 0);
    pc = pieces(m, w, h); var big = pc.list.reduce(function (s, c) { return Math.max(s, c.n); }, 0), ok = {};
    pc.list.forEach(function (c) { if (c.n > big * .03) ok[c.id] = 1; });
    for (i = 0; i < n; i++) if (m[i] && !ok[pc.id[i]]) m[i] = 0;
    return m;
  }
  function box(m, w, h) {
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (m[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  /* The cut-out as a canvas, cropped to the drawing, with a soft edge. */
  function cutOut(d, flip) {
    var b = box(d.mask, d.w, d.h); if (!b || b.w < 12 || b.h < 12) return null;
    var full = canvas(d.w, d.h), im = new ImageData(d.w, d.h);
    for (var i = 0; i < d.mask.length; i++) { im.data[i * 4] = d.rgb[i * 3]; im.data[i * 4 + 1] = d.rgb[i * 3 + 1]; im.data[i * 4 + 2] = d.rgb[i * 3 + 2]; im.data[i * 4 + 3] = d.mask[i] ? 255 : 0; }
    ctxOf(full).putImageData(im, 0, 0);
    var k = Math.min(1, KEEP / Math.max(b.w, b.h)), pad = 3, c = canvas(b.w * k + pad * 2, b.h * k + pad * 2), x = ctxOf(c);
    if (flip) { x.translate(c.width, 0); x.scale(-1, 1); }
    x.imageSmoothingQuality = 'high'; x.drawImage(full, b.x, b.y, b.w, b.h, pad, pad, b.w * k, b.h * k);
    return c;
  }
  function solid(cv) { var a = ctxOf(cv).getImageData(0, 0, cv.width, cv.height).data, m = new Uint8Array(cv.width * cv.height); for (var i = 0; i < m.length; i++) m[i] = a[i * 4 + 3] > 90 ? 1 : 0; return m; }

  /* ------------------------------------------------------------------ guessing the joints */
  TL.paperJoints = function (m, w, h, rig) {
    var b = box(m, w, h) || { x: 0, y: 0, w: w, h: h }, j = {}, y, x, run = [];
    function at(fx, fy) { return [b.x + b.w * fx, b.y + b.h * fy]; }
    function mid(p, q) { return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }
    for (y = b.y; y < b.y + b.h; y++) { var l = -1, r = -1, n = 0; for (x = b.x; x < b.x + b.w; x++) if (m[y * w + x]) { if (l < 0) l = x; r = x; n++; } run.push({ l: l, r: r, n: n }); }
    function row(f) { return run[TL.clamp(Math.round(f * b.h), 0, run.length - 1)]; }
    function lowest(x0, x1) { for (var yy = b.y + b.h - 1; yy > b.y + b.h * .4; yy--) { var a = -1, z = -1; for (var xx = Math.round(x0); xx < x1; xx++) if (m[yy * w + xx]) { if (a < 0) a = xx; z = xx; } if (a >= 0 && z - a >= 1) return [(a + z) / 2, yy - Math.min(4, b.h * .02)]; } return null; }
    if (rig === 'quad') {
      j.neck = at(.7, .38); j.top = at(.82, .02); j.hip = at(.14, .45);
      var xs = [[.02, .28, 'bl', .2], [.24, .46, 'br', .32], [.5, .7, 'fl', .62], [.66, .92, 'fr', .74]];
      xs.forEach(function (s) { var f = lowest(b.x + b.w * s[0], b.x + b.w * s[1]) || at(s[3], .97); j[s[2] + 'F'] = f; j[s[2] + 'T'] = [f[0] * .6 + (b.x + b.w * s[3]) * .4, b.y + b.h * .62]; j[s[2] + 'K'] = mid(f, j[s[2] + 'T']); });
      return j;
    }
    // the neck: the narrowest place under the head, measured in the piece around the middle line (raised arms don't count)
    var xsum = [], hist = new Int32Array(w), all = 0, acc = 0, nx = b.x + b.w / 2;
    for (y = Math.round(b.y + b.h * .1); y < b.y + b.h * .7; y++) for (x = b.x; x < b.x + b.w; x++) if (m[y * w + x]) { hist[x]++; all++; }
    for (x = 0; x < w; x++) { acc += hist[x]; if (acc >= all / 2) { nx = x; break; } }
    for (y = b.y; y < b.y + b.h; y++) { var p0 = Math.round(nx), p1 = p0; if (!m[y * w + p0]) { xsum.push(null); continue; } while (p0 > b.x && m[y * w + p0 - 1]) p0--; while (p1 < b.x + b.w - 1 && m[y * w + p1 + 1]) p1++; xsum.push([p0, p1]); }
    var neckAt = Math.round(b.h * .32), least = 1e9, wide = 0;
    for (y = Math.round(b.h * .06); y < b.h * .5; y++) { var rr = xsum[y]; if (!rr) continue; var wd = rr[1] - rr[0]; wide = Math.max(wide, wd); if (y > b.h * .14 && wide > b.w * .12 && wd < wide * .96 && wd + Math.abs(y / b.h - .34) * wide * .5 < least) { least = wd + Math.abs(y / b.h - .34) * wide * .5; neckAt = y; } }
    var nr = xsum[neckAt], ny = b.y + neckAt, tr = row(.03); if (nr && nr[1] - nr[0] < b.w * .6) nx = (nr[0] + nr[1]) / 2;
    j.neck = [nx, ny]; j.top = [tr.n ? (tr.l + tr.r) / 2 * .5 + nx * .5 : nx, b.y + 1];
    // between the legs: the highest row (from below) where the middle is empty with something on both sides
    var hipY = b.y + b.h * .64, seen = false;
    for (y = Math.round(b.h * .94); y > b.h * .45; y--) { var gap = 0, le = 0, ri = 0; for (x = b.x; x < b.x + b.w; x++) { var q = m[(b.y + y) * w + x]; if (q) { if (x < nx) le = 1; else ri = 1; } else if (Math.abs(x - nx) < b.w * .12) gap++; } if (gap > 2 && le && ri && !m[(b.y + y) * w + Math.round(nx)]) { seen = true; hipY = b.y + y; } else if (seen) break; }
    hipY = Math.max(hipY - b.h * .03, ny + b.h * .12); j.hip = [nx, hipY];
    // how thick the body is, measured from the middle line out
    var ths = []; for (y = Math.round(ny + (hipY - ny) * .45); y < hipY; y++) { var a1 = Math.round(nx), a2 = a1; while (a1 > b.x && m[y * w + a1 - 1]) a1--; while (a2 < b.x + b.w - 1 && m[y * w + a2 + 1]) a2++; ths.push(Math.min(nx - a1, a2 - nx)); }
    ths.sort(function (p, q) { return p - q; }); var half = TL.clamp(ths.length ? ths[Math.floor(ths.length / 2)] : b.w * .12, b.w * .035, b.w * .26), shY = ny + Math.max(3, (hipY - ny) * .16);
    // hands: the points furthest left and right between chin and knees
    var hl = [1e9, shY], hr = [-1, shY];
    for (y = Math.round(b.h * .2); y < Math.min(b.h * .8, hipY - b.y + b.h * .1); y++) { if (!run[y].n) continue; if (b.y + y < ny - b.h * .12) continue; if (run[y].l < hl[0]) hl = [run[y].l, b.y + y]; if (run[y].r > hr[0]) hr = [run[y].r, b.y + y]; }
    if (hl[0] > nx - half * 1.25) hl = [nx - half * 1.1, hipY - 4]; if (hr[0] < nx + half * 1.25) hr = [nx + half * 1.1, hipY - 4];
    j.shL = [nx - half * .7, shY]; j.shR = [nx + half * .7, shY]; j.haL = [hl[0] + 4, hl[1]]; j.haR = [hr[0] - 4, hr[1]]; j.elL = mid(j.shL, j.haL); j.elR = mid(j.shR, j.haR);
    j.foL = lowest(b.x, nx) || at(.35, .98); j.foR = lowest(nx, b.x + b.w) || at(.65, .98);
    j.leL = [nx - half * .5, hipY]; j.leR = [nx + half * .5, hipY]; j.knL = mid(j.leL, j.foL); j.knR = mid(j.leR, j.foR);
    return j;
  };

  /* ------------------------------------------------------------------ cutting the picture into parts */
  /* Every point goes to the stick it can reach first THROUGH the drawing, so an arm beside the body stays an arm. Around a
     joint both parts keep the picture, so nothing tears when it bends. */
  function cut(pic, rig, j) {
    var w = pic.width, h = pic.height, n = w * h, m = solid(pic), R = RIGS[rig], own = new Uint8Array(n).fill(255), dist = new Int32Array(n).fill(1e9), buckets = [], out = {};
    function push(p, d, o) { if (d < dist[p]) { dist[p] = d; own[p] = o; (buckets[d] = buckets[d] || []).push(p); } }
    R.bones.forEach(function (bn, i) {
      var a = j[bn[1]], z = j[bn[2]], len = Math.max(1, Math.hypot(z[0] - a[0], z[1] - a[1])), skip = i > 1 && /1$/.test(bn[0]) ? .12 : 0;
      for (var s = skip * len; s <= len; s++) { var x = TL.clamp(Math.round(a[0] + (z[0] - a[0]) * s / len), 0, w - 1), y = TL.clamp(Math.round(a[1] + (z[1] - a[1]) * s / len), 0, h - 1); push(y * w + x, i > 1 ? 4 : 0, i); }
    });
    for (var d = 0; d < buckets.length; d++) { var bk = buckets[d]; if (!bk) continue;
      for (var q = 0; q < bk.length; q++) { var p = bk[q]; if (dist[p] !== d) continue; var x = p % w, c = own[p] < 2 ? 3 : 4;
        [[x > 0, -1], [x < w - 1, 1], [p >= w, -w], [p < n - w, w]].forEach(function (s) { if (s[0]) push(p + s[1], d + c * (m[p + s[1]] ? 1 : 7), own[p]); }); }
      buckets[d] = null; }
    // how thick the drawing is around a point (steps to the nearest empty point)
    function thick(pt) { var x = Math.round(pt[0]), y = Math.round(pt[1]), r; for (r = 1; r < 60; r++) for (var a = 0; a < 12; a++) { var xx = Math.round(x + Math.cos(a * .5236) * r), yy = Math.round(y + Math.sin(a * .5236) * r); if (xx < 0 || yy < 0 || xx >= w || yy >= h || !m[yy * w + xx]) return r; } return r; }
    var src = ctxOf(pic).getImageData(0, 0, w, h);
    R.bones.forEach(function (bn, i) {
      var a = j[bn[1]], z = bn[0] === 'head' ? [j.neck[0], Math.min(j.top[1], j.neck[1] - 6)] : j[bn[2]], r = Math.min(thick(a) + 2, w * .14), near = {}, x0 = w, y0 = h, x1 = -1, y1 = -1, im = new ImageData(w, h), side = 0;
      R.bones.forEach(function (o, k) { if (k !== i && (o[2] === bn[1] || o[1] === bn[1] || o[0] === 'torso' || (i === 0))) near[k] = 1; });
      var ang = Math.atan2(z[1] - a[1], z[0] - a[0]);
      for (var p = 0; p < n; p++) {
        var al = src.data[p * 4 + 3]; if (!al) continue;
        var x = p % w, y = (p - x) / w, mine = own[p] === i;
        if (!mine && near[own[p]]) mine = Math.hypot(x - a[0], y - a[1]) < r;
        if (!mine) continue;
        im.data[p * 4] = src.data[p * 4]; im.data[p * 4 + 1] = src.data[p * 4 + 1]; im.data[p * 4 + 2] = src.data[p * 4 + 2]; im.data[p * 4 + 3] = al;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        side = Math.max(side, Math.abs((y - a[1]) * Math.cos(ang) - (x - a[0]) * Math.sin(ang)));
      }
      var len = Math.max(4, Math.hypot(z[0] - a[0], z[1] - a[1])), part = { ax: a[0], ay: a[1], ang: ang, len: len, side: side };
      if (x1 >= 0) { var c = canvas(x1 - x0 + 1, y1 - y0 + 1); c.getContext('2d').putImageData(im, -x0, -y0); part.cv = c; part.x = x0; part.y = y0; }
      out[bn[0]] = part;
    });
    return out;
  }

  /* ------------------------------------------------------------------ the character */
  TL.paperChar = function (pic, rig, j, name, old) {
    var R = RIGS[rig], ch = old ? TL.clone(old) : TL.newCharacter(rig === 'quad' ? 'pup' : 'hero', name || 'Paper friend'), jj = {}, by = {};
    if (rig === 'quad') ch.bones = ch.bones.filter(function (b) { return b.id !== 'tail'; });
    R.joints.forEach(function (q) { jj[q[0]] = [Math.round(j[q[0]][0] * 10) / 10, Math.round(j[q[0]][1] * 10) / 10]; });
    var parts = cut(pic, rig, jj), lowest = Math.max.apply(null, R.bones.map(function (b) { return jj[b[2]][1]; })), tall = lowest - Math.min(jj.top[1], jj.neck[1] - 6), k = (rig === 'quad' ? 150 : 194) / Math.max(20, tall);
    ch.bones.forEach(function (b) { by[b.id] = b; });
    R.bones.forEach(function (bn) {
      var b = by[bn[0]], p = parts[bn[0]], a = jj[bn[1]], hip = jj.hip, t = parts.torso; if (!b) return;
      b.len = Math.round(p.len * k * 10) / 10; b.w = Math.round(TL.clamp(p.side * 1.5 * k, 8, 150));
      if (bn[0] === 'torso') { b.ox = 0; b.oy = 0; }
      else if (b.p === 'torso') { var dx = a[0] - hip[0], dy = a[1] - hip[1], c = Math.cos(t.ang), s = Math.sin(t.ang); b.at = Math.round((dx * c + dy * s) / t.len * 1000) / 1000; b.ox = 0; b.oy = Math.round((dy * c - dx * s) * k * 10) / 10; }
      else if (b.p === 'root') { b.ox = Math.round((a[0] - hip[0]) * k * 10) / 10; b.oy = Math.round((a[1] - hip[1]) * k * 10) / 10; }
    });
    if (name) ch.name = name;
    ch.starter = 'paper'; ch.custom = true;
    var url = pic.toDataURL('image/png'), small = pic, size = KEEP;
    while (url.length > 230000 && size > 150) { size -= 50; var f = size / Math.max(pic.width, pic.height); small = canvas(pic.width * f, pic.height * f); var sx = small.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(pic, 0, 0, small.width, small.height); url = small.toDataURL('image/png'); }
    if (small !== pic) { var q = small.width / pic.width; Object.keys(jj).forEach(function (n) { jj[n] = [Math.round(jj[n][0] * q * 10) / 10, Math.round(jj[n][1] * q * 10) / 10]; }); parts = cut(small, rig, jj); }
    ch.paper = { v: 1, pic: url, rig: rig, j: jj };
    ready[keyOf(ch)] = parts;
    return ch;
  };
  var ready = {}, waiting = {}, keys = new WeakMap();
  function keyOf(ch) { var p = ch.paper, k = keys.get(p); if (!k) { k = TL.hash(String(p.pic)) + ':' + TL.hash(JSON.stringify(p.j)); keys.set(p, k); } return k; }
  function good(p) { return p && RIGS[p.rig] && typeof p.pic === 'string' && /^data:image\/(png|webp|jpeg);base64,/.test(p.pic) && p.j && RIGS[p.rig].joints.every(function (q) { var a = p.j[q[0]]; return Array.isArray(a) && isFinite(a[0]) && isFinite(a[1]); }); }
  function load(ch) {
    if (!good(ch.paper)) return Promise.resolve();
    var k = keyOf(ch); if (ready[k]) return Promise.resolve();
    if (!waiting[k]) waiting[k] = new Promise(function (ok) {
      var i = new Image();
      i.onload = function () { try { var c = canvas(Math.min(i.width, 600), Math.min(i.height, 600)); ctxOf(c).drawImage(i, 0, 0); ready[k] = cut(c, ch.paper.rig, ch.paper.j); } catch (e) { console.warn('paper character', e); } delete waiting[k]; window.dispatchEvent(new Event('tl3d')); ok(); };
      i.onerror = function () { delete waiting[k]; ok(); };
      i.src = ch.paper.pic;
    });
    return waiting[k];
  }
  TL.loadPaper = function (chars) { return Promise.all((chars || []).filter(function (c) { return c && c.paper; }).map(load)); };
  TL.paperKey = function (ch) { return ch.paper && good(ch.paper) ? keyOf(ch) + (ready[keyOf(ch)] ? '' : '?') : ''; };
  TL.drawPaper = function (ctx, sv, ch, st) {
    if (!good(ch.paper)) return false;
    var id = sv.b.id, parts = ready[keyOf(ch)];
    if (!RIGS[ch.paper.rig].bones.some(function (b) { return b[0] === id; })) return false;  // an extra: a hat stand, a sword
    if (!parts) { load(ch); return true; }
    var p = parts[id]; if (!p || !p.cv) return true;
    var k = sv.len / p.len, mo = id === 'head' && st ? st.mouth || 0 : 0;
    ctx.scale(k * (1 + mo * .07), k * (1 - mo * .03)); ctx.rotate(-p.ang); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(p.cv, p.x - p.ax, p.y - p.ay);
    return true;
  };

  /* A drawing to try it with, drawn here so nobody needs a camera to see how it works. */
  TL.paperExample = function () {
    var c = canvas(600, 760), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 600, 760); g.addColorStop(0, '#f4f0e6'); g.addColorStop(1, '#cfc9bd'); x.fillStyle = g; x.fillRect(0, 0, 600, 760);
    x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#2b2d42'; x.lineWidth = 9;
    function f(col) { x.fillStyle = col; x.fill(); x.stroke(); }
    function limb(p, col, t) { x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(p[2], p[3]); x.lineWidth = t + 14; x.strokeStyle = '#2b2d42'; x.stroke(); x.lineWidth = t; x.strokeStyle = col; x.stroke(); x.strokeStyle = '#2b2d42'; x.lineWidth = 9; }
    limb([222, 340, 92, 420], '#ffb26b', 26); limb([378, 340, 508, 262], '#ffb26b', 26); limb([262, 520, 232, 690], '#4d7cff', 34); limb([338, 520, 372, 690], '#4d7cff', 34);
    x.beginPath(); x.ellipse(214, 700, 46, 22, 0, 0, 7); f('#e5484d'); x.beginPath(); x.ellipse(392, 700, 46, 22, 0, 0, 7); f('#e5484d');
    x.beginPath(); x.moveTo(232, 306); x.quadraticCurveTo(200, 440, 216, 540); x.lineTo(384, 540); x.quadraticCurveTo(400, 440, 368, 306); x.closePath(); f('#66c97a');
    for (var i = 0; i < 3; i++) { x.beginPath(); x.arc(300, 372 + i * 54, 9, 0, 7); f('#ffffff'); }
    x.beginPath(); x.arc(300, 190, 112, 0, 7); f('#ffffff');
    x.beginPath(); x.moveTo(196, 150); [214, 92, 240, 128, 262, 62, 292, 112, 322, 54, 344, 114, 378, 78, 404, 150].forEach(function (v, k, a) { if (k % 2 === 0) x.lineTo(v, a[k + 1]); }); x.closePath(); f('#8a5cf5');
    x.beginPath(); x.arc(262, 196, 14, 0, 7); x.fillStyle = '#2b2d42'; x.fill(); x.beginPath(); x.arc(340, 196, 14, 0, 7); x.fill(); x.beginPath(); x.arc(300, 224, 46, .3, 2.8); x.stroke();
    return c;
  };

  /* The front page: the drawing lies there; a tap cuts it out and it walks off the paper. The real thing, not a film. */
  TL.paperDemo = function (cv, btn) {
    var ex = TL.paperExample(), ch = null, raf = 0, t0 = 0, c = cv.getContext('2d'), W = cv.width, H = cv.height, sh = H * .92, sw = sh * ex.width / ex.height;
    function sheet(a) { c.save(); c.translate(W * .23, H * .5); c.rotate(-.04); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 18; c.shadowOffsetY = 6; c.fillStyle = '#f0ebdf'; c.fillRect(-sw / 2, -sh / 2, sw, sh); c.shadowColor = 'transparent'; c.globalAlpha = a; c.drawImage(ex, -sw / 2, -sh / 2, sw, sh); c.restore(); }
    function draw(now) {
      if (!cv.isConnected) return;
      c.clearRect(0, 0, W, H); sheet(ch ? .16 : 1);
      if (ch) {
        var calm = matchMedia('(prefers-reduced-motion: reduce)').matches, t = calm ? 3 : (now - t0) / 1000, k = H / 330, go = Math.min(1, t / 2.6), an = go < 1 ? 'walk' : ['wave', 'dance', 'jump'][Math.floor((t - 2.6) / 3) % 3], foot = TL.footY(ch);
        TL.drawChar(c, ch, TL.animPose(ch, TL.findAnim(ch, calm ? 'wave' : an), calm ? .4 : t, 1), { x: W * (.23 + .5 * go), y: H * .9 - foot * k, s: k, t: t, shadow: foot });
        if (!calm) raf = requestAnimationFrame(draw);
      }
    }
    function go() { cancelAnimationFrame(raf); if (!ch) { var d = TL.paperMask(ex, .5), pic = cutOut(d), j = TL.paperJoints(solid(pic), pic.width, pic.height, 'biped'); ch = TL.paperChar(pic, 'biped', j, 'Doodle'); } t0 = performance.now(); draw(t0); btn.textContent = 'Once more'; }
    btn.addEventListener('click', go); cv.addEventListener('click', go);
    draw(0);
  };

  /* ------------------------------------------------------------------ the page: photo, scissors, joints */
  UI.page('paper', { title: 'Draw it on paper' }, function (view, ctx) {
    var step = 1, data = null, strength = .5, undoMasks = [], brush = '', rig = 'biped', flip = false, pic = null, joints = null, moved = {}, drag = null, sel = 'top', shown = null, anim = 'walk', name = '', raf = 0, dead = false, old = null, busy = false, jhist = [];
    var STEPS = ['Photo', 'Scissors', 'Joints'];
    function head(title, say) {
      return '<a class="ui-btn ghost sm" href="#cast" data-go="cast">' + UI.icon('back') + 'Cast</a><ol class="pp-steps">' + STEPS.map(function (s, i) { return '<li class="' + (i + 1 === step ? 'on' : i + 1 < step ? 'done' : '') + '"' + (i + 1 === step ? ' aria-current="step"' : '') + '><b>' + (i + 1) + '</b>' + s + '</li>'; }).join('') + '</ol><h1>' + title + '</h1><p class="pp-say">' + say + '</p>';
    }
    function draw() {
      if (dead) return;
      cancelAnimationFrame(raf);
      if (step === 1) {
        view.innerHTML = '<div class="ui-wrap pp">' + head('Draw it on paper', 'Draw somebody with a thick pen on white paper. Arms and legs away from the body. Then take a photo from above, with only paper in it.') +
          '<div class="pp-two"><canvas class="pp-ex" data-ex width="300" height="380" role="img" aria-label="An example: a drawn figure with arms and legs apart"></canvas><div>' +
          '<label class="ui-check pp-tick"><input type="checkbox" data-mine> <span>This is a drawing. It isn\'t a photo of a person.</span></label>' +
          '<div class="ui-row"><button class="ui-btn yellow lg" data-photo disabled>📷 Take or pick a photo</button><button class="ui-btn" data-example>Try it with this one</button></div><p class="pp-msg" role="status" data-msg></p>' +
          '<p class="small muted">The photo never leaves this device and isn\'t kept. Only the figure you cut out becomes your character.</p></div></div></div>';
        var ex = TL.paperExample(), c = view.querySelector('[data-ex]'); c.getContext('2d').drawImage(ex, 0, 0, c.width, c.height);
      } else if (step === 2) {
        view.innerHTML = '<div class="ui-wrap pp">' + head('Cut it out', 'We cut along the edge. Is something missing or too much? Slide, or use the rubber and the brush.') +
          '<div class="pp-two"><canvas class="pp-cv" data-cv aria-label="Your drawing, cut out"></canvas><div class="pp-side"><label class="tl-range"><span>Lines</span><input type="range" min="0" max="1" step="0.05" value="' + strength + '" data-str aria-label="How faint a line may be"><output>' + word() + '</output></label>' +
          '<div class="ui-seg pp-tools" role="group" aria-label="Tool"><button type="button" data-brush="rub">🧽 Rub out</button><button type="button" data-brush="back">🖌️ Bring back</button></div>' +
          '<div class="ui-row"><button class="ui-btn st-undo" data-undo>' + UI.icon('undo') + 'Undo</button><button class="ui-btn" data-again>Another photo</button></div>' +
          '<button class="ui-btn primary lg" data-next>Now the joints</button><p class="pp-msg" role="status" data-msg></p></div></div></div>';
        paintCut(); marks();
      } else {
        view.innerHTML = '<div class="ui-wrap pp">' + head('Put the joints in', 'Drag each dot to where the body bends. The figure on the right walks along with you.') +
          '<div class="pp-three"><canvas class="pp-cv" data-jc tabindex="0" aria-label="The joints. Enter picks the next one, the arrow keys move it."></canvas><div class="pp-side"><canvas class="pp-live" data-live width="560" height="600" role="img" aria-label="Your character moving"></canvas>' +
          '<div class="tl-chips">' + [['walk', '🚶 Walk'], ['wave', '👋 Wave'], ['dance', '🕺 Dance'], ['jump', '🦘 Jump']].filter(function (a) { return rig === 'biped' || a[0] === 'walk' || a[0] === 'jump'; }).map(function (a) { return '<button type="button" class="tl-chip' + (a[0] === anim ? ' on' : '') + '" data-anim="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div></div>' +
          '<div class="pp-side"><p class="pp-joint" role="status" data-jn></p><div class="ui-seg" role="group" aria-label="How many legs">' + Object.keys(RIGS).map(function (r) { return '<button type="button" data-rig="' + r + '" class="' + (r === rig ? 'on' : '') + '" aria-pressed="' + (r === rig) + '">' + RIGS[r].emoji + ' ' + RIGS[r].name + '</button>'; }).join('') + '</div>' +
          '<div class="ui-row"><button class="ui-btn st-undo" data-undo>' + UI.icon('undo') + 'Undo</button><button class="ui-btn" data-guess>Guess again</button><button class="ui-btn" data-flip>↔ Look the other way</button></div>' +
          '<label class="ui-field"><span>Their name</span><input type="text" maxlength="40" data-name value="' + esc(name) + '"></label>' +
          '<button class="ui-btn yellow lg" data-save>' + (old ? 'Save the joints' : 'Bring them to life') + '</button>' + (old ? '' : '<button class="ui-btn ghost sm" data-back>Back to the scissors</button>') + '<p class="pp-msg" role="status" data-msg></p></div></div></div>';
        sayJoint(); refit(); raf = requestAnimationFrame(tick);
      }
      marks();
      if (step > 1 || view._shown) { var h = view.querySelector('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); window.scrollTo(0, 0); } view._shown = 1;
    }
    function say(t) { var m = view.querySelector('[data-msg]'); if (m) m.textContent = t || ''; }
    function word() { return strength < .35 ? 'Only thick' : strength > .65 ? 'Also faint' : 'Normal'; }
    function marks() {
      view.querySelectorAll('[data-brush]').forEach(function (b) { var on = b.getAttribute('data-brush') === brush; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      var u = view.querySelector('[data-undo]'); if (u) u.disabled = step === 2 ? !undoMasks.length : !jhist.length;
    }

    /* ---- 1: the photo */
    function take(img, sure) {
      busy = true; say('Looking for your drawing...');
      return TL.sleep(30).then(function () {
        data = TL.paperMask(img, strength = .5); undoMasks = []; brush = ''; busy = false;
        var b = box(data.mask, data.w, data.h);
        if (!b) { say('We couldn\'t find a drawing. Try more light, a thicker pen, and only paper in the picture.'); return; }
        if (!sure && data.paper < .34) return UI.confirm({ title: 'Is this a drawing on paper?', text: 'There is a lot of colour and little paper in this picture. We can\'t tell what is in it, but photos of people don\'t belong here. Is it a drawing?', ok: 'Yes, a drawing', cancel: 'Take another one' })
          .then(function (y) { if (y) { step = 2; draw(); } else { data = null; say(''); } });
        step = 2; draw();
      });
    }
    function choose() {
      TL.chooseFile('image/*').then(function (f) {
        if (!f) return;
        if (f.size > 4e7) return say('That picture is too big.');
        var url = URL.createObjectURL(f), i = new Image();
        i.onload = function () { take(i).then(function () { URL.revokeObjectURL(url); }); }; i.onerror = function () { URL.revokeObjectURL(url); say('This file isn\'t a picture we can open. Try a JPG or a PNG.'); }; i.src = url;
      });
    }

    /* ---- 2: scissors */
    function paintCut() {
      var cv = view.querySelector('[data-cv]'); if (!cv || !data) return;
      cv.width = data.w; cv.height = data.h;
      var c = cv.getContext('2d'), im = c.createImageData(data.w, data.h);
      for (var i = 0; i < data.mask.length; i++) { var on = data.mask[i], x = i % data.w, y = (i - x) / data.w, bg = ((x >> 4) + (y >> 4)) & 1 ? [214, 222, 255] : [232, 237, 255]; for (var k = 0; k < 3; k++) im.data[i * 4 + k] = on ? data.rgb[i * 3 + k] : bg[k] * .82 + data.rgb[i * 3 + k] * .18; im.data[i * 4 + 3] = 255; }
      c.putImageData(im, 0, 0);
    }
    function dab(p, q) {
      var r = Math.max(7, data.w * .028), n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (r / 2))), v = brush === 'back' ? 1 : 0;
      for (var s = 0; s <= n; s++) { var cx = p[0] + (q[0] - p[0]) * s / n, cy = p[1] + (q[1] - p[1]) * s / n; for (var y = Math.max(0, Math.floor(cy - r)); y < Math.min(data.h, cy + r); y++) for (var x = Math.max(0, Math.floor(cx - r)); x < Math.min(data.w, cx + r); x++) if (Math.hypot(x - cx, y - cy) < r) data.mask[y * data.w + x] = v; }
      paintCut();
    }

    /* ---- 3: joints */
    function toJoints() {
      if (!box(data.mask, data.w, data.h) || !(pic = cutOut(data, flip))) { say('There is nothing left to cut out. Press Undo, or slide to the right.'); return; }
      if (!data.seen) { data.seen = 1; rig = pic.width > pic.height * 1.15 ? 'quad' : 'biped'; anim = 'walk'; sel = 'top'; }  // wider than tall: probably an animal
      joints = TL.paperJoints(solid(pic), pic.width, pic.height, rig); moved = {}; jhist = []; step = 3; draw();
    }
    function refit() { try { shown = TL.paperChar(pic, rig, joints, name || 'Paper friend', null); } catch (e) { console.error('paper', e); } paintJoints(); }
    function geo() { var cv = view.querySelector('[data-jc]'), w = pic.width, h = pic.height, pad = 26, k = Math.min(620 / w, 700 / h); return { cv: cv, k: k, pad: pad, W: w * k + pad * 2, H: h * k + pad * 2 }; }
    function paintJoints() {
      var g = geo(); if (!g.cv) return;
      if (g.cv.width !== Math.round(g.W) || g.cv.height !== Math.round(g.H)) { g.cv.width = Math.round(g.W); g.cv.height = Math.round(g.H); }
      var c = g.cv.getContext('2d'); c.clearRect(0, 0, g.W, g.H); c.globalAlpha = .82; c.drawImage(pic, g.pad, g.pad, pic.width * g.k, pic.height * g.k); c.globalAlpha = 1;
      function P(n) { return [joints[n][0] * g.k + g.pad, joints[n][1] * g.k + g.pad]; }
      c.lineCap = 'round';
      [['#ffffff', 11], ['#4757ff', 6]].forEach(function (s) { c.strokeStyle = s[0]; c.lineWidth = s[1]; RIGS[rig].bones.forEach(function (b) { var a = P(b[1]), z = P(b[2]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(z[0], z[1]); c.stroke(); }); });
      RIGS[rig].joints.forEach(function (q) { var p = P(q[0]), r = q[2] ? 10 : 16; c.beginPath(); c.arc(p[0], p[1], sel === q[0] ? r + 5 : r, 0, 7); c.fillStyle = sel === q[0] ? '#ff4fa3' : q[2] ? '#ffffff' : '#ffc532'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#1a1d3a'; c.stroke(); });
    }
    function sayJoint() { var e = view.querySelector('[data-jn]'), q = RIGS[rig].joints.filter(function (x) { return x[0] === sel; })[0]; if (e && q) e.textContent = '📍 ' + q[1]; }
    function put(n, x, y) {
      joints[n] = [TL.clamp(x, 0, pic.width - 1), TL.clamp(y, 0, pic.height - 1)]; moved[n] = 1;
      RIGS[rig].joints.forEach(function (q, i, all) { if (!q[2] || moved[q[0]]) return; var a = joints[all[i - 1][0]], b = joints[all[i + 1][0]]; joints[q[0]] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; });  // a knee stays between leg and foot until it is moved itself
    }
    function keepJ() { jhist.push(JSON.stringify({ j: joints, m: moved, f: flip, r: rig })); if (jhist.length > 60) jhist.shift(); marks(); }
    function tick(now) {
      raf = requestAnimationFrame(tick);
      var cv = view.querySelector('[data-live]'); if (!cv || !shown) return;
      var c = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, t = still ? 0 : now / 1000, bb = TL.bounds(shown, {}), s = Math.min(460 / bb.w, 470 / bb.h);
      c.clearRect(0, 0, 560, 600);
      TL.drawChar(c, shown, TL.animPose(shown, TL.findAnim(shown, anim), t, 1), { x: 280 - (bb.x + bb.w / 2) * s, y: 540 - TL.footY(shown) * s, s: s, t: t, shadow: TL.footY(shown) });
    }
    function save() {
      if (busy) return; busy = true;
      var c = TL.paperChar(pic, rig, joints, (name || '').trim().slice(0, 40) || 'Paper friend', old && old.paper.rig === rig ? old : null);
      if (old) c.id = old.id;
      c.thumb = TL.charThumb(c);
      if (JSON.stringify(c).length > 390000) { busy = false; return say('This drawing is too big to save. Rub out some of it, or take the photo from further away.'); }
      TL.store.saveChar(c).then(function () { TL.store_flag('paper', true); TL.confetti(); UI.toast(c.name + ' is in your cast. Give them a movie!', 'ok'); UI.go('animate', c.id); }, function (e) { busy = false; say((e && e.message) || 'That didn\'t save. Please try again.'); });
    }

    view.addEventListener('change', function (e) { if (e.target.matches('[data-mine]')) view.querySelector('[data-photo]').disabled = !e.target.checked; });
    view.addEventListener('input', function (e) {
      if (e.target.matches('[data-str]')) { if (!drag) { undoMasks.push([data.mask, strength]); drag = { slide: 1 }; } strength = +e.target.value; TL.paperMask(null, strength, data); e.target.nextElementSibling.textContent = word(); paintCut(); marks(); clearTimeout(view._sl); view._sl = setTimeout(function () { drag = null; }, 500); }
      if (e.target.matches('[data-name]')) name = e.target.value;
    });
    view.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || busy) return;
      if (b.hasAttribute('data-photo')) choose();
      else if (b.hasAttribute('data-example')) take(TL.paperExample(), true);
      else if (b.hasAttribute('data-brush')) { var w = b.getAttribute('data-brush'); brush = brush === w ? '' : w; marks(); say(brush === 'rub' ? 'Rub over what doesn\'t belong.' : brush ? 'Paint over what is missing.' : ''); }
      else if (b.hasAttribute('data-again')) { step = 1; data = null; draw(); }
      else if (b.hasAttribute('data-next')) toJoints();
      else if (b.hasAttribute('data-back')) { step = 2; draw(); }
      else if (b.hasAttribute('data-undo')) {
        if (step === 2 && undoMasks.length) { var m = undoMasks.pop(); data.mask = m[0]; strength = m[1]; view.querySelector('[data-str]').value = strength; view.querySelector('[data-str]').nextElementSibling.textContent = word(); paintCut(); marks(); }
        else if (step === 3 && jhist.length) { var s = JSON.parse(jhist.pop()); if (s.f !== flip) mirror(); joints = s.j; moved = s.m; if (s.r !== rig) { rig = s.r; sel = 'top'; draw(); } else { refit(); sayJoint(); marks(); } }
      }
      else if (b.hasAttribute('data-rig')) { if (b.getAttribute('data-rig') === rig) return; keepJ(); rig = b.getAttribute('data-rig'); sel = 'top'; anim = 'walk'; moved = {}; joints = TL.paperJoints(solid(pic), pic.width, pic.height, rig); draw(); }
      else if (b.hasAttribute('data-guess')) { keepJ(); moved = {}; joints = TL.paperJoints(solid(pic), pic.width, pic.height, rig); refit(); }
      else if (b.hasAttribute('data-flip')) { keepJ(); mirror(); Object.keys(joints).forEach(function (n) { joints[n] = [pic.width - 1 - joints[n][0], joints[n][1]]; }); refit(); }
      else if (b.hasAttribute('data-anim')) { anim = b.getAttribute('data-anim'); view.querySelectorAll('[data-anim]').forEach(function (x) { x.classList.toggle('on', x === b); }); }
      else if (b.hasAttribute('data-save')) save();
    });
    function mirror() { flip = !flip; var c = canvas(pic.width, pic.height), x = ctxOf(c); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(pic, 0, 0); pic = c; }
    function at(e, cv) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * cv.width, (e.clientY - r.top) / r.height * cv.height, cv.width / r.width]; }
    view.addEventListener('pointerdown', function (e) {
      var cv = e.target; if (!cv.matches || !cv.matches('[data-cv],[data-jc]')) return;
      var p = at(e, cv);
      if (cv.hasAttribute('data-cv')) { if (!brush) { say('Pick the rubber or the brush first.'); return; } undoMasks.push([data.mask.slice(), strength]); if (undoMasks.length > 25) undoMasks.shift(); drag = { from: p }; dab(p, p); marks(); }
      else {
        var g = geo(), best = null, bd = 44 * p[2];
        RIGS[rig].joints.forEach(function (q) { var d = Math.hypot(joints[q[0]][0] * g.k + g.pad - p[0], joints[q[0]][1] * g.k + g.pad - p[1]) + (q[2] ? 6 : 0); if (d < bd) { bd = d; best = q[0]; } });
        if (!best) return;
        sel = best; keepJ(); drag = { joint: best, off: [joints[best][0] * g.k + g.pad - p[0], joints[best][1] * g.k + g.pad - p[1]] }; sayJoint(); paintJoints();
      }
      try { cv.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); if (cv.tabIndex === 0) cv.focus({ preventScroll: true });
    });
    view.addEventListener('pointermove', function (e) {
      if (!drag || !e.target.matches || !e.target.matches('[data-cv],[data-jc]')) return;
      var p = at(e, e.target);
      if (drag.from) { dab(drag.from, p); drag.from = p; }
      else if (drag.joint) { var g = geo(); put(drag.joint, (p[0] + drag.off[0] - g.pad) / g.k, (p[1] + drag.off[1] - g.pad) / g.k); drag.moved = 1; paintJoints(); if (!drag.t || performance.now() - drag.t > 140) { drag.t = performance.now(); refit(); } }
    });
    function up() { if (drag && drag.joint) { if (drag.moved) refit(); else { jhist.pop(); marks(); } } if (drag && !drag.slide) drag = null; }
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('keydown', function (e) {
      if (!e.target.matches('[data-jc]')) return;
      var all = RIGS[rig].joints, i = all.findIndex(function (q) { return q[0] === sel; }), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], f = e.shiftKey ? 10 : 3;
      if (e.key === 'Enter' || e.key === ' ') { sel = all[(i + 1) % all.length][0]; sayJoint(); paintJoints(); e.preventDefault(); }
      else if (d) { keepJ(); put(sel, joints[sel][0] + d[0] * f, joints[sel][1] + d[1] * f); refit(); e.preventDefault(); }
    });
    window.TL_PAPER = { step: function () { return step; }, joints: function () { return joints; }, take: take, char: function () { return shown; }, data: function () { return data; } };  // for tests

    var ready1 = (ctx.args[0] ? TL.store.getChar(ctx.args[0]) : Promise.resolve(null)).then(function (c) {
      if (!c || !good(c.paper)) { draw(); return; }
      old = c; name = c.name; rig = c.paper.rig; joints = TL.clone(c.paper.j); RIGS[rig].joints.forEach(function (q) { moved[q[0]] = 1; }); step = 3;
      return new Promise(function (ok) { var i = new Image(); i.onload = function () { pic = canvas(i.width, i.height); ctxOf(pic).drawImage(i, 0, 0); draw(); ok(); }; i.onerror = function () { step = 1; old = null; draw(); ok(); }; i.src = c.paper.pic; });
    });
    return { ready: ready1, destroy: function () { dead = true; cancelAnimationFrame(raf); delete window.TL_PAPER; } };
  });
})();
