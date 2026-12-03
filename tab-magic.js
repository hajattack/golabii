// Golabii tab magic, desktop only:
// 1. The tab icon is a bottle that fills with saffron as the visitor scrolls, and sloshes when they stop.
// 2. While they are in another tab, the bottle dims and the title calls them back.
// 3. While they scroll, liquid ripples through the end of the address bar, then drains so the URL is clean again.
(() => {
  'use strict';
  if (!window.matchMedia || !matchMedia('(pointer: fine)').matches) return;   // phones: keep the still icon, save the battery
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const SIZE = 64, BURGUNDY = '#44131d', EMPTY = '#5e1b29', GLASS = '#f1d48a', CORK = '#e2b04a';
  const BODY = { x: 20, y: 22, w: 24, h: 34, r: 7 }, TOP = BODY.y + 2, BOTTOM = BODY.y + BODY.h - 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let icon = document.querySelector('link[rel~="icon"]');
  if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.appendChild(icon); }
  icon.type = 'image/png';

  const homeTitle = document.title;
  const awayTitles = ['Still steeping for you…', 'The roses are waiting'];

  // ---- state ----
  let level = progress(), shown = level, tilt = 0, tiltVel = 0, wave = 0;
  let lastY = scrollY, lastT = performance.now(), velocity = 0;
  let raf = 0, lastIconAt = 0, away = false;

  function progress() {
    const max = document.documentElement.scrollHeight - innerHeight;
    return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
  }

  // ---- drawing ----
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  function draw(dim) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    roundRect(0, 0, SIZE, SIZE, 14); ctx.fillStyle = BURGUNDY; ctx.fill();

    ctx.fillStyle = EMPTY;                                   // neck and body, empty glass
    ctx.fillRect(27, 12, 10, 12);
    roundRect(BODY.x, BODY.y, BODY.w, BODY.h, BODY.r); ctx.fill();

    const surface = BOTTOM - (BOTTOM - TOP) * (0.06 + 0.94 * shown);   // a little saffron always waits at the bottom
    ctx.save();
    roundRect(BODY.x + 1.2, BODY.y + 1.2, BODY.w - 2.4, BODY.h - 2.4, BODY.r - 1);
    if (shown > 0.985) ctx.rect(28.2, 13, 7.6, 11);         // full: it rises into the neck
    ctx.clip();
    const grad = ctx.createLinearGradient(0, surface - 4, 0, BOTTOM);
    grad.addColorStop(0, '#f6cf68'); grad.addColorStop(1, '#d48a1c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    const t = performance.now() / 1000;
    for (let x = BODY.x - 2; x <= BODY.x + BODY.w + 2; x += 2) {
      const lean = tilt * 7 * (x - 32) / 12;                 // the surface leans against the scroll, then rocks back
      const ripple = Math.sin(t * 9 + x * 0.55) * 1.4 * wave;
      const y = surface + lean + ripple - (shown > 0.985 ? 12 : 0);
      x === BODY.x - 2 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.lineTo(BODY.x + BODY.w + 2, SIZE); ctx.lineTo(BODY.x - 2, SIZE); ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.strokeStyle = GLASS; ctx.lineWidth = 2.4;            // the glass itself
    ctx.strokeRect(27, 12, 10, 12);
    roundRect(BODY.x, BODY.y, BODY.w, BODY.h, BODY.r); ctx.stroke();
    roundRect(25, 6.5, 14, 7, 2.2); ctx.fillStyle = CORK; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(24.6, 28); ctx.lineTo(24.6, 48); ctx.stroke();

    if (dim) {                                               // away: the light goes out of it
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(14, 4, 7, .58)'; ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.globalCompositeOperation = 'source-over';
    }
    icon.href = canvas.toDataURL('image/png');
  }

  // ---- motion ----
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const y = scrollY;
    const v = dt > 0 ? (y - lastY) / dt : 0; lastY = y;
    velocity += (v - velocity) * Math.min(1, dt * 10);
    level = progress();

    if (calm) { shown = level; tilt = 0; wave = 0; }
    else {
      shown += (level - shown) * Math.min(1, dt * 5);
      const target = Math.max(-0.7, Math.min(0.7, -velocity / 2600));
      tiltVel += ((target - tilt) * 140 - tiltVel * 7) * dt;   // a damped spring: lean while moving, rock when stopping
      tilt += tiltVel * dt;
      wave = Math.min(1, Math.max(wave * Math.exp(-dt * 2.2), Math.abs(velocity) / 1800));
    }

    if (now - lastIconAt > 80) { lastIconAt = now; draw(false); }
    sloshUrl(now);

    const settled = Math.abs(level - shown) < 0.002 && Math.abs(tilt) < 0.004 && Math.abs(tiltVel) < 0.01 && wave < 0.02 && Math.abs(velocity) < 2;
    if (settled) { shown = level; tilt = tiltVel = wave = velocity = 0; draw(false); drainUrl(); }
    else wake();
  }

  function wake() { if (!raf && !away) raf = requestAnimationFrame(frame); }

  // ---- the address bar ----
  // While liquid moves, the end of the URL becomes a little wave (golabii.com/#▃▄▅▆▅▄▃▂▂▃).
  // It drains the moment things settle, or the moment the visitor reaches for the address bar,
  // so a copied link is always the clean one.
  const BARS = '▁▂▃▄▅▆▇█', WIDTH = 12, URL_EVERY = 400;
  let realHash = isWave(location.hash) ? '' : location.hash, lastUrlAt = 0, urlWet = false, urlBroken = calm;

  function isWave(hash) { try { return /^#[▁-█]+$/.test(decodeURIComponent(hash)); } catch { return false; } }
  function cleanUrl() { return location.pathname + location.search + realHash; }

  function sloshUrl(now) {
    if (urlBroken || !document.hasFocus()) return;
    if (wave < 0.12 && Math.abs(tilt) < 0.04) { drainUrl(); return; }   // calm enough: the bar drains
    if (now - lastUrlAt < URL_EVERY) return;
    lastUrlAt = now;
    const t = now / 1000, base = 1 + shown * 5;
    let s = '';
    for (let i = 0; i < WIDTH; i++) {
      const h = base + tilt * 3 * (i - (WIDTH - 1) / 2) / ((WIDTH - 1) / 2) + Math.sin(t * 5 + i * 0.75) * 1.6 * wave;
      s += BARS[Math.max(0, Math.min(7, Math.round(h)))];
    }
    try { history.replaceState(history.state, '', location.pathname + location.search + '#' + s); urlWet = true; }
    catch { urlBroken = true; drainUrl(); }                  // a browser that limits URL changes simply gets the clean URL
  }

  function drainUrl() {
    if (!urlWet) return;
    urlWet = false;
    try { history.replaceState(history.state, '', cleanUrl()); } catch { /* nothing to undo */ }
  }

  addEventListener('hashchange', () => { if (!isWave(location.hash)) realHash = location.hash; });
  addEventListener('blur', drainUrl);                        // focusing the address bar blurs the page
  addEventListener('pagehide', drainUrl);

  // ---- away and back ----
  let awayTimer = 0, backTimer = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      away = true;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      drainUrl();
      clearTimeout(backTimer);
      draw(true);
      let i = 0;
      document.title = awayTitles[0];
      awayTimer = setInterval(() => { i = (i + 1) % awayTitles.length; document.title = awayTitles[i]; }, 7000);
    } else {
      away = false;
      clearInterval(awayTimer);
      document.title = 'Golabii — welcome back';
      backTimer = setTimeout(() => { document.title = homeTitle; }, 2200);
      if (!calm) { tiltVel = 4; wave = 0.7; }                // a happy little slosh on return
      lastT = performance.now(); lastY = scrollY;
      draw(false); wake();
    }
  });

  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake, { passive: true });
  draw(false);
})();
