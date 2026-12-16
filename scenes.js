/* Rug controls and playback visibility. The scene manager loads the rug as it enters range. */
(() => {
  'use strict';
  const Scenes = window.GolabiiScenes;
  const rugHost = document.querySelector('.scene-host[data-scene="rug"]');
  const experience = document.getElementById('intro');
  const choices = [...document.querySelectorAll('[data-rug-choice]')];
  let sceneVisible = false;

  function sendVisibility() {
    const frame = Scenes.frame('rug');
    frame?.contentWindow?.postMessage({
      type: 'scene-visibility',
      visible: sceneVisible && !document.hidden,
    }, location.origin);
  }

  rugHost.addEventListener('scene:load', sendVisibility);
  rugHost.addEventListener('scene:ready', sendVisibility);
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

  // Start the first screen immediately. Section links still use the scene manager's normal queue.
  if (!document.hidden && !scrollY && (!location.hash || location.hash === '#top')) {
    Scenes.load('rug');
    flowerRain();
  }

  // Only the first visit gets a short pass of roses and saffron. Never wait for it.
  async function flowerRain() {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches || navigator.connection?.saveData || !Element.prototype.animate) return;
    const replay = new URLSearchParams(location.search).get('intro') === 'replay';
    try {
      if (!replay && sessionStorage.getItem('gpBurst')) return;
      sessionStorage.setItem('gpBurst', '1');
    } catch { if (!replay) return; }

    const rain = document.createElement('div');
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal, passive: true };
    const fadeAfter = 850;
    let artwork, fade;
    const deadline = setTimeout(finish, 240);
    function finish() {
      if (lifetime.signal.aborted) return;
      clearTimeout(deadline);
      lifetime.abort();
      rain.remove();
      if (artwork) URL.revokeObjectURL(artwork);
    }
    // A tap or scroll during the download also cancels the opening.
    for (const event of ['scroll', 'keydown', 'pointerdown', 'pagehide', 'blur']) {
      window.addEventListener(event, finish, options);
    }
    document.addEventListener('visibilitychange', finish, options);
    motion.addEventListener?.('change', finish, options);
    rugHost.addEventListener('scene:ready', () => {
      if (!fade) return finish();
      if (fade.currentTime < fadeAfter) fade.currentTime = fadeAfter;
    }, options);

    // One cancellable request. Decoding and CSS both use the same local bytes.
    try {
      const response = await fetch('assets/saffron-parade/rain.webp', { priority: 'low', signal: lifetime.signal });
      if (!response.ok) return finish();
      const blob = await response.blob();
      if (lifetime.signal.aborted) return;
      artwork = URL.createObjectURL(blob);
      const sheet = new Image();
      sheet.src = artwork;
      await sheet.decode();
    } catch { return finish(); }
    if (lifetime.signal.aborted) return;
    clearTimeout(deadline);

    rain.id = 'gpBurst';
    rain.setAttribute('aria-hidden', 'true');
    rain.style.setProperty('--flowers', 'url("' + artwork + '")');
    addFlowers(rain);
    document.body.append(rain);

    fade = rain.animate([{ opacity: 1 }, { opacity: 0 }], { delay: fadeAfter, duration: 260, fill: 'forwards' });
    fade.onfinish = finish;
  }

  // The 4 × 3 sheet contains ten shaded blooms and two sets of loose petals.
  // Animate the groups as a whole so the browser can move them while the rug is busy.
  function addFlowers(rain) {
    const columns = Math.max(2, Math.min(7, Math.round(3.2 * innerWidth / innerHeight)));
    const size = Math.min(380, Math.max(innerWidth / columns, innerHeight * 0.24));
    const random = Math.random;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < columns; col++) {
        const group = document.createElement('div');
        group.style.left = ((col + .3 + random() * .4) / columns * 100) + '%';
        group.style.width = size + 'px';
        const count = row === 0 || row === 4 ? 2 : 5;
        for (let j = 0; j < count; j++) {
          const flower = document.createElement('i');
          const angle = j * Math.PI / 2;
          const radius = j === 0 ? 0 : 28 + random() * 17;
          const cell = j === 1 ? 10 + (row + col) % 2 : Math.floor(random() * 10);
          const width = 35 + random() * 32;
          flower.style.cssText = `
            left:${50 - width / 2 + radius * Math.cos(angle)}%;
            top:${50 - width / 2 + radius * Math.sin(angle)}%;
            width:${width}%; transform:rotate(${random()}turn);
            background-position:${cell % 4 * 100 / 3}% ${Math.floor(cell / 4) * 50}%;`;
          group.append(flower);
        }
        const start = random() * 360;
        const drift = random() * 40 - 20;
        group.animate([
          { transform: `translate(-50%, -115%) rotate(${start}deg)` },
          { transform: `translate(${drift - 50}%, 100vh) rotate(${start + drift * 4}deg)` }
        ], { duration: 910 + random() * 260, delay: row * 165 - 248 + random() * 65, fill: 'both' });
        rain.append(group);
      }
    }
  }
})();
