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

  // A tab opened in the background should play its opening when first viewed.
  function openHomepage() {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange', openHomepage);
    if (scrollY > 1 || (location.hash && location.hash !== '#top' && location.hash !== '#intro')) return;
    Scenes.load('rug');
    flowerRain();
  }
  if (document.hidden) document.addEventListener('visibilitychange', openHomepage);
  else openHomepage();

  // Give every top-of-page load a complete fall, including reloads with a cached rug.
  async function flowerRain() {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches || navigator.connection?.saveData || !Element.prototype.animate) return;

    const rain = document.createElement('div');
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal, passive: true };
    let artwork;
    function finish() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      rain.remove();
      if (artwork) URL.revokeObjectURL(artwork);
    }
    // A tap or scroll during the download also cancels the opening.
    for (const event of ['keydown', 'pointerdown', 'pagehide']) {
      window.addEventListener(event, finish, options);
    }
    window.addEventListener('scroll', () => { if (scrollY > 1) finish(); }, options);
    // A pointer press inside the rug iframe doesn't bubble up to this document.
    window.addEventListener('blur', () => {
      if (document.activeElement === Scenes.frame('rug')) finish();
    }, options);
    motion.addEventListener?.('change', finish, options);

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
    if (document.hidden) document.addEventListener('visibilitychange', play, { ...options, once: true });
    else play();

    function play() {
      rain.id = 'gpBurst';
      rain.setAttribute('aria-hidden', 'true');
      rain.style.setProperty('--flowers', 'url("' + artwork + '")');
      addFlowers(rain);
      document.body.append(rain);
      // Start the clock only once the image is decoded. The rug never waits for this animation.
      const fade = rain.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 1280, duration: 380, fill: 'forwards' });
      fade.onfinish = finish;
      document.addEventListener('visibilitychange', finish, options);
    }
  }

  // The 4 × 3 sheet contains ten shaded blooms and two sets of loose petals.
  // Animate the groups as a whole so the browser can move them while the rug is busy.
  function addFlowers(rain) {
    const columns = Math.max(2, Math.min(7, Math.round(3.2 * innerWidth / innerHeight)));
    const size = Math.min(440, Math.max(innerWidth / columns, innerHeight * 0.27));
    const random = Math.random;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < columns; col++) {
        const group = document.createElement('div');
        group.style.left = ((col + .3 + random() * .4) / columns * 100) + '%';
        group.style.width = size + 'px';
        const count = row === 0 || row === 4 ? 3 : 8;
        for (let j = 0; j < count; j++) {
          const flower = document.createElement('i');
          const angle = j * Math.PI / 3;
          const radius = j === 0 ? 0 : j === count - 1 ? 56 : 31 + random() * 15;
          const cell = j === count - 1 ? 10 + (row + col) % 2 : Math.floor(random() * 10);
          const width = 40 + random() * 33;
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
        ], { duration: 1370 + random() * 330, delay: row * 210 - 375 + random() * 85, fill: 'both' });
        rain.append(group);
      }
    }
  }
})();
