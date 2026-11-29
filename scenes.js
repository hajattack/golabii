/* The floral opening and the rug hero.
   The opening doubles as the loading buffer: it stays up until the rug hero and the artwork right below it are
   ready (at least MIN_OPEN, never longer than MAX_OPEN), instead of running on a fixed clock. The scene manager
   (scene-manager.js) holds every other scene back until the opening has let go. */
(() => {
  'use strict';
  const Scenes = window.GolabiiScenes;
  const loader = document.getElementById('pageLoader');
  const skip = document.getElementById('skipOpening');
  const replay = document.getElementById('replayOpening');
  const rugHost = document.querySelector('.scene-host[data-scene="rug"]');
  const experience = document.getElementById('intro');
  const nextArt = document.querySelector('.ingredients-bg');
  const choices = [...document.querySelectorAll('[data-rug-choice]')];
  const background = [...document.querySelectorAll('body > nav, body > main, body > footer')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const MIN_OPEN = 2000, MIN_OPEN_REDUCED = 1300, MAX_OPEN = 6000;
  let minTimer, maxTimer, rugTimer, cleanupTimer, mountPending, scene;
  let opening = false;
  let replaying = false;
  let stayOpen = false;        // the visitor chose to explore the opening (tilt, replay): only Enter or Escape closes it
  let sceneVisible = true;
  let openedAt = 0;
  let rugReady = false;
  let nextReady = !nextArt;

  const rugFrame = () => Scenes.frame('rug');

  function prepareRug() {
    clearTimeout(rugTimer);
    // After a reload further down the page the rug is not what the visitor returns to: nothing to wait for.
    if (Scenes.distance('rug') > 1) { rugReady = true; tryRelease(); return; }
    if (Scenes.state('rug') === 'live') { rugReady = true; tryRelease(); return; }
    Scenes.load('rug');
  }
  function sendVisibility() {
    const frame = rugFrame();
    if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type: 'scene-visibility', visible: sceneVisible && !document.hidden && !opening }, location.origin);
  }
  function tryRelease() {
    if (!opening || replaying || stayOpen) return;
    const elapsed = performance.now() - openedAt;
    const minimum = reducedMotion.matches ? MIN_OPEN_REDUCED : MIN_OPEN;
    if (elapsed >= MAX_OPEN - 20 || (elapsed >= minimum - 20 && rugReady && nextReady)) releaseOpening();
  }
  function releaseOpening() {
    if (!opening) return;
    opening = false;
    clearTimeout(minTimer);
    clearTimeout(maxTimer);
    const shouldRestoreFocus = loader.contains(document.activeElement);
    loader.classList.add('loaded');
    loader.setAttribute('aria-hidden', 'true');
    loader.inert = true;
    document.documentElement.classList.remove('has-floral-opening');
    background.forEach(node => { node.inert = false; });
    prepareRug();
    sendVisibility();
    Scenes.hold(false);
    if (replaying || shouldRestoreFocus) {
      const target = replaying ? replay : document.querySelector('.main-nav a');
      target?.focus({ preventScroll: true });
    }
    // Let the same scene fade out, then release its GPU resources.
    cleanupTimer = setTimeout(() => {
      scene?.dispose();
      scene = null;
      loader.spatialScene = null;
    }, reducedMotion.matches ? 0 : 880);
  }
  function mountScene() {
    if (scene) { scene.resume(); return; }
    if (mountPending || !window.GolabiiFloralScene) return;
    mountPending = window.GolabiiFloralScene.mount(loader).then(controller => {
      if (!opening) { controller.dispose(); return; }
      scene = controller;
      loader.spatialScene = controller;
      controller.resume();
    }).catch(() => {
      loader.dataset.spatialState = 'fallback';
      document.getElementById('openingHint').textContent = 'Golabii in bloom';
    }).finally(() => {
      mountPending = null;
      // The opening has had first access to decoding: the rug can start behind it.
      if (opening && !replaying) prepareRug();
    });
  }
  function showOpening(isReplay = false) {
    clearTimeout(cleanupTimer);
    clearTimeout(minTimer);
    clearTimeout(maxTimer);
    opening = true;
    replaying = isReplay;
    stayOpen = false;
    Scenes.hold(true);
    loader.inert = false;
    loader.removeAttribute('aria-hidden');
    loader.classList.remove('loaded');
    document.documentElement.classList.add('has-floral-opening');
    background.forEach(node => { node.inert = true; });
    skip.focus({ preventScroll: true });
    requestAnimationFrame(() => { if (opening) skip.focus({ preventScroll: true }); });
    sendVisibility();
    mountScene();
    // Replaying is intentional exploration; Enter or Escape exits immediately.
    if (!isReplay) {
      openedAt = performance.now();
      minTimer = setTimeout(tryRelease, reducedMotion.matches ? MIN_OPEN_REDUCED : MIN_OPEN);
      maxTimer = setTimeout(tryRelease, MAX_OPEN);
      rugTimer = setTimeout(prepareRug, 900);      // in case the opening scene itself is slow to mount
    }
  }

  rugHost.addEventListener('scene:load', sendVisibility);
  rugHost.addEventListener('scene:ready', () => { rugReady = true; sendVisibility(); tryRelease(); });
  if (nextArt) {
    const done = () => { nextReady = true; tryRelease(); };
    if (nextArt.complete) (nextArt.decode ? nextArt.decode().then(done, done) : done());
    else { nextArt.addEventListener('load', done, { once: true }); nextArt.addEventListener('error', done, { once: true }); }
  }
  for (const button of choices) {
    button.addEventListener('click', () => {
      const choice = button.dataset.rugChoice;
      if (experience.dataset.rug === choice) return;
      experience.dataset.rug = choice;
      choices.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
      Scenes.setSource('rug', `scenes/rug-${choice}.html`, `rug-${choice}`, `${choice === 'yellow' ? 'Saffron yellow' : 'Burgundy velvet'} rug — drag to uncover the bottle`);
    });
  }
  new IntersectionObserver(([entry]) => {
    sceneVisible = entry.isIntersecting;
    sendVisibility();
  }, { threshold: 0.01 }).observe(rugHost);
  document.addEventListener('visibilitychange', sendVisibility);
  skip.addEventListener('click', releaseOpening);
  replay.addEventListener('click', () => showOpening(true));
  document.getElementById('tiltOpening').addEventListener('click', () => { stayOpen = true; });
  document.addEventListener('keydown', event => {
    if (!opening) return;
    if (event.key === 'Escape') releaseOpening();
    if (event.key === 'Tab') {
      const controls = [...loader.querySelectorAll('button')].filter(button => !button.hidden && !button.disabled && getComputedStyle(button).display !== 'none');
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener('pagehide', () => { scene?.dispose(); scene = null; });
  window.addEventListener('pageshow', event => { if (event.persisted && opening) mountScene(); });
  showOpening();
})();
