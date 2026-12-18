/* tl-3d-boot.js: the 3D switch and the 3D look settings (2026-12-18, the user's ask: "a 3d option just like Little Hero
   App"; for everyone, OFF by default). Always loaded (small). The engine (tl-3d.js) and three.js (three-tl.js, about
   490 KB) load the first time something is drawn in 3D.

   The 2D drawing stays the truth: who stands where, every path, every hit box and every speech bubble come from the
   2D code. With the switch on, TL.renderFrame asks TL.r3d.draw() to paint the background and the actors with lights,
   shadows, reflections and fog instead; bubbles, paths and selection boxes stay 2D on top. When 3D can't run (no
   WebGL 2, still loading, an error) the same frame is simply drawn in 2D.

     TL.r3d.supported()      WebGL 2 is there
     TL.r3d.on()             draw in 3D now (switch on + supported + nothing broke)
     TL.r3d.wanted()         the switch (UI.store "tl3d", not set = off)
     TL.r3d.set(v)           flip the switch; fires window event "tl3d" so open players and the studio redraw
     TL.r3d.ready()          Promise: engine loaded
     TL.r3d.draw(ctx, movie, chars, t, frame, list, o)   true when it painted the frame in 3D (false = do 2D)
     TL.r3d.look(movie)      the movie's 3D look: movie.look3d over the suggestion for its background
     TL.r3d.STYLES / LIGHTS / AIRS   the choices the studio's 3D tab shows

   movie.look3d (all optional, set in the studio's 3D tab once the 2D cartoon is made):
     {style, puff, light, sun, high, bright, warm, air, airAmt, fog, reflect, shadow, soft} */
(function () {
  'use strict';
  var TL = window.TL = window.TL || {}, UI = window.UI;
  var R = TL.r3d = {}, failed = '', gl = null, loading = null;

  /* ------------------------------------------------------------------ the choices */
  R.STYLES = [
    { id: 'toy', name: 'Toy plastic', emoji: '🧸', puff: 1, use: 'Shiny and chunky, like real toys' },
    { id: 'clay', name: 'Soft clay', emoji: '🏺', puff: .9, use: 'Matte and squishy, like claymation' },
    { id: 'candy', name: 'Candy gloss', emoji: '🍬', puff: 1.1, use: 'Extra shiny, like a lollipop' },
    { id: 'cel', name: 'Cartoon shading', emoji: '✏️', puff: .8, use: 'Flat cartoon shadows, still 3D' },
    { id: 'paper', name: 'Paper cut-out', emoji: '✂️', puff: .3, use: 'Thin card puppets on a little stage' }
  ];
  R.LIGHTS = [
    { id: 'studio', name: 'Studio', emoji: '💡', use: 'Soft and even, colours stay true' },
    { id: 'sunny', name: 'Sunny day', emoji: '☀️', use: 'Bright sun, crisp shadows' },
    { id: 'golden', name: 'Golden hour', emoji: '🌅', use: 'Low warm sun, long shadows' },
    { id: 'night', name: 'Moonlight', emoji: '🌙', use: 'Cool and dark, a moon up high' },
    { id: 'spooky', name: 'Spooky', emoji: '👻', use: 'Green glow from below' },
    { id: 'party', name: 'Party', emoji: '🪩', use: 'Coloured lights that swirl' }
  ];
  R.AIRS = [
    { id: 'none', name: 'Clear', emoji: '🫧' }, { id: 'dust', name: 'Dust motes', emoji: '✨' }, { id: 'snow', name: 'Snow', emoji: '❄️' },
    { id: 'rain', name: 'Rain', emoji: '🌧️' }, { id: 'fireflies', name: 'Fireflies', emoji: '🪲' }, { id: 'bubbles', name: 'Bubbles', emoji: '🫧' },
    { id: 'leaves', name: 'Falling leaves', emoji: '🍂' }, { id: 'confetti', name: 'Confetti', emoji: '🎉' }
  ];
  /* The sliders: [key, label, min, max, step, words for low/high]. */
  R.SLIDERS = {
    puff: ['puff', 'Puffiness', 0.1, 1.5, 0.05, 'Flat', 'Puffy'],
    sun: ['sun', 'Sun direction', -1, 1, 0.05, 'From the left', 'From the right'],
    high: ['high', 'Sun height', 0.1, 1, 0.05, 'Low', 'High'],
    bright: ['bright', 'Brightness', 0.4, 1.8, 0.05, 'Dim', 'Bright'],
    warm: ['warm', 'Colour of the light', -1, 1, 0.05, 'Cool', 'Warm'],
    airAmt: ['airAmt', 'How much', 0, 1, 0.05, 'A little', 'Lots'],
    fog: ['fog', 'Fog and haze', 0, 1, 0.05, 'Clear', 'Foggy'],
    reflect: ['reflect', 'Floor reflections', 0, 1, 0.05, 'None', 'Mirror'],
    shadow: ['shadow', 'Shadow strength', 0, 1, 0.05, 'None', 'Dark'],
    soft: ['soft', 'Shadow softness', 0, 1, 0.05, 'Sharp', 'Soft']
  };
  var LIGHT_DEFAULTS = {
    studio: { sun: -.5, high: .62, bright: 1, warm: 0, fog: .1, shadow: .55, soft: .7, reflect: .15 },
    sunny: { sun: -.6, high: .6, bright: 1.15, warm: .2, fog: .08, shadow: .75, soft: .25, reflect: .1 },
    golden: { sun: .85, high: .22, bright: 1, warm: .8, fog: .3, shadow: .7, soft: .45, reflect: .2 },
    night: { sun: -.3, high: .8, bright: .8, warm: -.7, fog: .35, shadow: .6, soft: .5, reflect: .25 },
    spooky: { sun: .2, high: .15, bright: .85, warm: -.3, fog: .55, shadow: .65, soft: .6, reflect: .2 },
    party: { sun: 0, high: .7, bright: 1, warm: 0, fog: .25, shadow: .5, soft: .6, reflect: .45 }
  };
  /* What fits each background before the creator changes anything. */
  var BY_BG = {
    'b:space': ['night', 'dust'], 'b:spooky': ['spooky', 'fireflies'], 'b:camping': ['night', 'fireflies'], 'b:nightcity': ['night', 'rain'],
    'c:#1a1d3a': ['night', 'none'], 'b:beach': ['golden', 'none'], 'b:desert': ['golden', 'dust'], 'b:volcano': ['golden', 'dust'],
    'b:snow': ['sunny', 'snow'], 'b:sea': ['studio', 'bubbles'], 'b:stage': ['party', 'confetti'], 'b:arcade': ['party', 'none'],
    'b:park': ['sunny', 'none'], 'b:farm': ['sunny', 'none'], 'b:playground': ['sunny', 'none'], 'b:stadium': ['sunny', 'confetti'],
    'b:jungle': ['golden', 'leaves'], 'b:dinoland': ['golden', 'dust'], 'b:cave': ['night', 'dust'], 'b:candy': ['studio', 'confetti'],
    'b:clouds': ['sunny', 'none'], 'b:pirate': ['golden', 'none'], 'b:racetrack': ['sunny', 'dust'], 'b:city': ['sunny', 'none'],
    'b:castle': ['golden', 'none'], 'b:blocky': ['sunny', 'none']
  };
  R.suggest = function (bg) { var s = BY_BG[bg] || ['studio', 'none']; return { light: s[0], air: s[1] }; };
  /* The full look of a movie: the creator's choices over the defaults of their light, over the background's suggestion. */
  R.look = function (movie) {
    var own = (movie && movie.look3d) || {}, sug = R.suggest(movie && movie.bg);
    var light = own.light || sug.light, style = own.style || 'toy';
    var st = R.STYLES.filter(function (s) { return s.id === style; })[0] || R.STYLES[0];
    var out = Object.assign({ style: st.id, puff: st.puff, light: light, air: sug.air, airAmt: .5 }, LIGHT_DEFAULTS[light] || LIGHT_DEFAULTS.studio);
    Object.keys(own).forEach(function (k) { if (own[k] != null) out[k] = own[k]; });
    Object.keys(R.SLIDERS).forEach(function (k) { var s = R.SLIDERS[k], v = +out[k]; out[k] = isFinite(v) ? Math.min(s[3], Math.max(s[2], v)) : 0; });
    return out;
  };
  /* Picking a style or a light resets the sliders that belong to it (so the preset shows as meant). */
  R.pick = function (movie, key, id) {
    var lk = movie.look3d = movie.look3d || {};
    lk[key] = id;
    if (key === 'light') Object.keys(LIGHT_DEFAULTS[id] || {}).forEach(function (k) { delete lk[k]; });
    if (key === 'style') delete lk.puff;
  };

  /* ------------------------------------------------------------------ the switch */
  R.supported = function () {
    if (gl == null) {
      try { var c = document.createElement('canvas'), x = c.getContext('webgl2'); gl = !!x; if (x && x.getExtension('WEBGL_lose_context')) x.getExtension('WEBGL_lose_context').loseContext(); } catch (e) { gl = false; }
    }
    return gl;
  };
  R.wanted = function () { return UI.store.get('tl3d', false) === true; };
  R.on = function () { return R.wanted() && !failed && R.supported(); };
  R.problem = function () { return failed || (R.supported() ? '' : 'This browser has no WebGL 2, which 3D needs. Your cartoons stay 2D here.'); };
  R.set = function (v) {
    UI.store.set('tl3d', !!v);
    if (v && R.supported()) R.ready().then(fire, function () {});
    fire();
  };
  function fire() { try { window.dispatchEvent(new CustomEvent('tl3d', { detail: { on: R.on() } })); } catch (e) { /* old browsers: the next redraw picks it up */ } }

  /* ------------------------------------------------------------------ loading, once */
  var F = window.TL3D_FILES || {};
  function url(name) { return F[name] || '_/theme/' + name; }
  function script(name) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = url(name); s.onload = ok; s.onerror = function () { no(new Error(name + ' did not load')); };
      document.head.appendChild(s);
    });
  }
  R.ready = function () {
    if (loading) return loading;
    var pill = null, slow = setTimeout(function () {
      pill = document.createElement('div'); pill.className = 't3-pill'; pill.setAttribute('role', 'status');
      pill.textContent = '🧊 Building the 3D stage…'; document.body.appendChild(pill);
    }, 300);
    loading = (window.TL_THREE ? Promise.resolve() : script('three-tl.js')).then(function () {
      return R.engine ? null : script('tl-3d.js');
    }).then(function () {
      clearTimeout(slow); if (pill) pill.remove();
      if (!R.engine) throw new Error('the 3D engine did not start');
      fire();
      return R.engine;
    }, function (e) {
      clearTimeout(slow); if (pill) pill.remove();
      R.fail('The 3D view couldn’t load (' + e.message + '). Showing 2D instead.');
      throw e;
    });
    return loading;
  };
  R.fail = function (why) {
    if (failed) return;
    failed = why;
    if (window.console) console.error('3D', why);
    if (UI.toast) UI.toast(why, 'error');
    fire();
  };
  R.failed = function () { return failed; };

  /* ------------------------------------------------------------------ drawing a frame */
  R.draw = function (ctx, movie, chars, t, frame, list, o) {
    if (!(o && o.three) && !R.on()) return false;   // o.three: this picture asked for 3D (a 3D video export)
    if (failed || !R.supported()) return false;
    if (!R.engine) { R.ready().catch(function () {}); return false; }
    try { return R.engine.draw(ctx, movie, chars, t, frame, list, o || {}); }
    catch (e) { R.fail('3D hit a problem (' + (e && e.message || e) + '). Showing 2D instead.'); return false; }
  };
  /* Make sure the engine is there before something that can't wait (a video export) starts. */
  R.prepare = function (force) { return (force ? !failed && R.supported() : R.on()) ? R.ready().catch(function () { return null; }) : Promise.resolve(null); };
  if (R.on()) setTimeout(function () { R.ready().catch(function () {}); }, 1500);  // warm up for people who turned it on
})();
