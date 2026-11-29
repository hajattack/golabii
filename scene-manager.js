/* Golabii scene manager
   Every heavy 3D scene on the home page lives in its own iframe inside a .scene-host, on top of a still poster.
   A scene is loaded when it comes within one screen of the viewport (one at a time, nearest first), fades in over its
   poster once it reports its first frame, and is released again, GPU memory included, once it is far enough away.
   So only the scenes around the visitor are ever alive, however long the page gets.

   Markup:  <div class="scene-host" data-scene="name" [data-keep="3"] [data-keep-small="2.5"]>
              <picture class="scene-poster">…</picture>
              <iframe data-src="scenes/…"></iframe>
            </div>
   A scene says it is ready with  parent.postMessage({ type: 'golabii-scene-ready' }, location.origin).
   Events on the host: scene:load (document loaded), scene:ready (first frame), scene:unload (released). */
(() => {
  'use strict';
  const hosts = [...document.querySelectorAll('.scene-host[data-scene]')];
  const small = matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches;
  const AHEAD = 1;                    // screens: load a scene when it is this close
  const KEEP = small ? 1.5 : 2;       // screens: release a scene when it is further away than this
  const CAP = small ? 2 : 3;          // scenes alive at once; the furthest one makes room for a nearer one
  const SWAP_MARGIN = 0.35;           // screens: how much more a newcomer must be worth than the scene it replaces
  const SETTLE = 140;                 // ms in range before loading, so scenes flown past are never started
  const READY_AFTER_LOAD = 4000;      // ms: a scene that never reports ready is shown anyway
  const READY_TIMEOUT = 10000;
  const slots = new Map();
  let held = false, raf = 0, timer = 0;
  let direction = 0, anchorY = window.scrollY;      // direction of travel: 1 down, -1 up (turns only after a quarter screen)

  const emit = (slot, type) => slot.host.dispatchEvent(new CustomEvent('scene:' + type, { detail: { name: slot.name } }));

  for (const host of hosts) {
    const frame = host.querySelector('iframe');
    if (!frame || !frame.dataset.src) continue;
    const keep = parseFloat((small && host.dataset.keepSmall) || host.dataset.keep) || KEEP;
    slots.set(host.dataset.scene, {
      host, name: host.dataset.scene, frame, blank: frame.cloneNode(false), src: frame.dataset.src,
      keep: Math.max(AHEAD + 0.5, keep), state: 'idle', since: 0, dist: Infinity, timers: [],
    });
  }

  // Distance from the viewport in screens: 0 while any part of the scene is on screen.
  function distance(slot) {
    const r = slot.host.getBoundingClientRect(), vh = window.innerHeight || 1;
    if (!r.width && !r.height) return Infinity;
    slot.side = r.bottom < 0 ? -1 : r.top > vh ? 1 : 0;          // above, below or on screen
    return (r.bottom < 0 ? -r.bottom : r.top > vh ? r.top - vh : 0) / vh;
  }

  function clearTimers(slot) { slot.timers.forEach(clearTimeout); slot.timers.length = 0; }

  function load(slot) {
    if (slot.state !== 'idle') return;
    slot.state = 'loading';
    slot.host.classList.add('is-loading');
    const frame = slot.frame;
    frame.addEventListener('load', () => {
      if (slot.frame !== frame || slot.state !== 'loading') return;
      emit(slot, 'load');
      slot.timers.push(setTimeout(() => live(slot), READY_AFTER_LOAD));
    }, { once: true });
    slot.timers.push(setTimeout(() => live(slot), READY_TIMEOUT));
    frame.src = slot.src;
  }

  function live(slot) {
    if (slot.state !== 'loading') return;
    clearTimers(slot);
    slot.state = 'live';
    slot.host.classList.remove('is-loading');
    slot.host.classList.add('is-live');
    emit(slot, 'ready');
    schedule();
  }

  // Hand the GPU memory back straight away instead of waiting for garbage collection (this is what phones run out of).
  function loseContexts(frame) {
    try {
      for (const canvas of frame.contentDocument.querySelectorAll('canvas')) {
        for (const type of ['webgl2', 'webgl']) {
          const gl = canvas.getContext(type);
          if (gl) { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); break; }
        }
      }
    } catch (error) { /* the document is already gone */ }
  }

  function unload(slot) {
    if (slot.state === 'idle') return;
    clearTimers(slot);
    loseContexts(slot.frame);
    const fresh = slot.blank.cloneNode(false);
    slot.frame.replaceWith(fresh);          // dropping the iframe discards its whole document
    slot.frame = fresh;
    slot.state = 'idle';
    slot.since = 0;
    slot.host.classList.remove('is-live', 'is-loading');
    emit(slot, 'unload');
  }

  function evaluate() {
    raf = 0;
    const now = performance.now(), y = window.scrollY, moved = y - anchorY;
    if (direction && Math.sign(moved) === direction) anchorY = y;                                                       // still travelling the same way
    else if (Math.abs(moved) > (window.innerHeight || 1) * 0.25) { direction = Math.sign(moved); anchorY = y; }      // set off, or turned round
    let busy = false, pending = false;
    const list = [...slots.values()];
    for (const slot of list) {
      slot.dist = distance(slot);
      if (slot.state !== 'idle' && slot.dist > slot.keep) unload(slot);
      if (slot.state === 'loading') busy = true;
      if (slot.state === 'idle' && slot.dist > AHEAD) slot.since = 0;
    }
    if (held) return;
    const wanted = list.filter(slot => slot.state === 'idle' && slot.dist <= AHEAD).sort((a, b) => cost(a) - cost(b));
    for (const slot of wanted) {
      if (!slot.since) slot.since = now;
      const settled = now - slot.since >= SETTLE;
      // A scene on screen always loads; scenes ahead wait their turn so they never compete with each other.
      if (!settled || (busy && slot.dist > 0)) { pending = true; continue; }
      if (!makeRoom(slot, list)) continue;         // the scenes already alive are nearer: scrolling on will ask again
      load(slot); busy = true;
    }
    if (pending) { clearTimeout(timer); timer = setTimeout(schedule, SETTLE + 20); }
  }

  // How much a scene is worth keeping: its distance, with a screen added when it lies behind the direction of travel.
  const cost = slot => slot.dist + (direction && slot.side === -direction ? 1 : 0);

  // Keep at most CAP scenes alive: the least valuable off-screen scene gives way to a scene on screen, or to one that
  // is clearly more valuable. One ordering decides both ways round, so two scenes can never keep evicting each other.
  function makeRoom(slot, list) {
    const alive = list.filter(other => other.state !== 'idle');
    if (alive.length < CAP) return true;
    const off = alive.filter(other => other.dist > 0).sort((a, b) => cost(b) - cost(a));
    if (!off.length) return slot.dist === 0;
    if (slot.dist === 0 || cost(slot) + SWAP_MARGIN < cost(off[0])) { unload(off[0]); return true; }
    return false;
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(evaluate); }

  window.addEventListener('message', event => {
    if (event.origin !== location.origin || !event.data) return;
    const type = event.data.type;
    if (type !== 'golabii-scene-ready' && type !== 'rug-ready') return;
    for (const slot of slots.values()) {
      if (slot.frame.contentWindow === event.source) { live(slot); break; }
    }
  });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('orientationchange', schedule, { passive: true });
  window.addEventListener('load', schedule);
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });

  window.GolabiiScenes = {
    // While held (the opening is up) nothing loads on its own; load(name) still works.
    hold(on) { held = !!on; if (!held) schedule(); },
    frame(name) { const slot = slots.get(name); return slot ? slot.frame : null; },
    state(name) { const slot = slots.get(name); return slot ? slot.state : null; },
    distance(name) { const slot = slots.get(name); return slot ? distance(slot) : Infinity; },
    load(name) { const slot = slots.get(name); if (slot) load(slot); },
    // Point a scene at another document (the rug colours); posters follow by name.
    setSource(name, src, poster, title) {
      const slot = slots.get(name);
      if (!slot) return;
      const wasActive = slot.state !== 'idle';
      unload(slot);
      slot.src = src;
      slot.blank.dataset.src = src;
      slot.frame.dataset.src = src;
      if (title) { slot.blank.title = title; slot.frame.title = title; }
      if (poster) {
        const source = slot.host.querySelector('.scene-poster source'), img = slot.host.querySelector('.scene-poster img');
        if (source) source.srcset = `assets/posters/${poster}-phone.webp`;
        if (img) img.src = `assets/posters/${poster}-desktop.webp`;
      }
      if (wasActive) load(slot);
    },
    alive() { return [...slots.values()].filter(slot => slot.state !== 'idle').map(slot => slot.name); },
  };

  schedule();
})();
