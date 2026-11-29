const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function boot(autoplayAllowed = true, reducedMotion = false) {
  let now = 0, raf, latest, playCalls = 0;
  const noop = () => {};
  const context2d = new Proxy({}, { get: (_, key) => {
    if (key.startsWith('create')) return () => ({ addColorStop: noop });
    if (key === 'arc' || key === 'ellipse') return (...values) => assert(values.every(Number.isFinite), 'Canvas coordinates must remain finite');
    return noop;
  }, set: () => true });
  function element() {
    const attrs = {}, listeners = {};
    return { style: {}, listeners, hidden: false, textContent: '', classList: { add: noop, remove: noop },
      setAttribute: (k, v) => attrs[k] = v, getAttribute: k => attrs[k],
      addEventListener: (event, fn) => listeners[event] = fn, getContext: () => context2d,
      getBoundingClientRect: () => ({ width: 390, height: 844 }), setPointerCapture: noop };
  }
  const elements = new Map();
  const get = id => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
  get('birthday-config').textContent = JSON.stringify({ name: '小e', wish: '尽情享受你的二十岁吧！', photos: ['test-photo'] });
  const documentEvents = {};
  const document = { hidden: false, getElementById: get, createElement: element, querySelector: () => get('brand'), addEventListener: (event, fn) => documentEvents[event] = fn };
  const music=get('bg-music');music.paused=true;music.currentTime=0;music.error=null;
  music.play=()=>{playCalls++;if(autoplayAllowed){music.paused=false;music.currentTime=.01;music.listeners.playing?.();return Promise.resolve();}const error=new Error('Autoplay blocked');error.name='NotAllowedError';return Promise.reject(error);};
  music.pause=()=>{music.paused=true;music.listeners.pause?.();};music.load=noop;
  class Image { constructor() { this.width = 320; this.height = 410; } set src(_) { this.onload?.(); } }
  const globals = { document, window: { addEventListener: noop }, Image, ResizeObserver: class { observe() {} },
    matchMedia: () => ({ matches: reducedMotion }), devicePixelRatio: 1, performance: { now: () => now },
    requestAnimationFrame: fn => raf = fn, setTimeout: () => 1, clearTimeout: noop,
    __capture: (spheres, photos, layout) => latest = JSON.parse(JSON.stringify({ spheres, photos, layout })) };
  const app = fs.readFileSync(require.resolve('../app.js'), 'utf8')
    .replace('renderer.render(spheres,cards,l,t);', '__capture(spheres,cards,l);renderer.render(spheres,cards,l,t);');
  vm.runInNewContext(app, globals);
  await Promise.resolve(); await Promise.resolve();
  return { get, documentEvents, tick(time) { while(now + 16 < time) { now += 16; raf(now); } now = time; raf(time); return latest; },
    allowAudio() { autoplayAllowed = true; }, attempts: () => playCalls, audio: () => music };
}
const averageMovement = (a, b) => a.spheres.reduce((sum, s, i) => sum + Math.hypot(...s.p.map((v, j) => v - b.spheres[i].p[j])), 0) / a.spheres.length;
(async () => {
  const app = await boot();
  assert(!app.audio().paused, 'Music must start on page open when the browser permits it');
  assert.equal(app.get('sound').getAttribute('aria-pressed'),'true');
  const initial = app.tick(0);
  app.get('candle-hit').onclick();
  const opening = app.tick(800), halfway = app.tick(2000), settled = app.tick(5000);
  assert(averageMovement(initial, opening) > 3 && averageMovement(opening, halfway) > 30, 'Candy must spread gradually rather than jump directly to its destination');
  assert(settled.photos.length === 3, 'The original photo cards must remain in the revealed space');
  const later = app.tick(6000);
  assert(averageMovement(settled, later) > 3, 'Candy must keep visibly floating after the reveal');
  const { cx, cy, scale } = later.layout;
  const centerCount = later.spheres.filter(({ p }) => { const f = 1500 / (1500 + p[2]); const x = cx + p[0] * scale * f, y = cy - p[1] * scale * f; return x > 90 && x < 300 && y > 220 && y < 650; }).length;
  assert(centerCount > 25, 'Revealed candy must also fill the middle of the screen');
  const canvas = app.get('cake');
  canvas.listeners.pointerdown({ clientX: 70, clientY: 310, pointerId: 1 });
  canvas.listeners.pointermove({ clientX: 210, clientY: 350 });
  canvas.listeners.pointerup();
  const rotated = app.tick(6016);
  assert(averageMovement(later, rotated) > 45, 'Dragging must rotate candy after the explosion');
  assert(Math.hypot(...rotated.photos[0].corners[0].map((v, i) => v - later.photos[0].corners[0][i])) > 15, 'Dragging must rotate the photo cards with the space');
  app.get('make-wish').onclick();
  assert(averageMovement(initial, app.tick(6032)) < 6, 'Replay must restore the cake and reset the space camera');
  app.get('sound').onclick();
  const pausedAttempts = app.attempts();
  app.documentEvents.pointerdown({ target: { closest: () => false } });
  assert.equal(app.attempts(), pausedAttempts, 'An explicit mute must survive ordinary swipes');
  const reduced = await boot(true, true);
  const reducedInitial = reduced.tick(0);reduced.get('candle-hit').onclick();
  const reducedOpening = reduced.tick(800),reducedLater = reduced.tick(5000),reducedMoving = reduced.tick(6000);
  assert(averageMovement(reducedInitial,reducedOpening)>3 && averageMovement(reducedOpening,reducedLater)>30,'Reduced motion must retain the requested gentle reveal');
  assert(averageMovement(reducedLater,reducedMoving)>2,'Reduced motion must retain gentle visible drift');
  reduced.get('motion').onclick();const pausedSpace = reduced.tick(7000),stillPaused = reduced.tick(8000);
  assert(averageMovement(pausedSpace,stillPaused)<.001,'Pause floating must freeze the candy space');
  const blocked = await boot(false);
  assert(blocked.audio().paused, 'Blocked autoplay must not be reported as playing');
  assert.equal(blocked.get('sound').getAttribute('aria-pressed'),'false');
  assert(!blocked.get('music-hint').hidden,'Blocked autoplay must show a visible ordinary-touch hint');
  blocked.allowAudio(); blocked.documentEvents.touchend({ target: { closest: () => false } });
  assert(!blocked.audio().paused, 'First ordinary touch must start music without a dedicated music-button click');
  assert(blocked.get('music-hint').hidden,'The hint must disappear only after playback starts');
  console.log('PASS: gradual spread, continuous motion, center density, space/photo drag rotation, replay, autoplay fallback, and mute');
})().catch(error => { console.error(error); process.exitCode = 1; });
