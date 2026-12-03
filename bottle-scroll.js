/* Golabii floral bottle section: reads how far the visitor has scrolled through it, sets the words where they were
   arranged, fades the workshop lists in, and hands the bottle's progress to its scene (scenes/bottle-scroll). */
(() => {
  'use strict';
  const section = document.getElementById('bottle');
  const PLACE = window.GOLABII_BOTTLE_PLACEMENT;
  if (!section || !PLACE) { if (section) section.classList.add('no-bs'); return; }
  const stage = section.querySelector('.bs-stage');
  const blocks = { head: section.querySelector('.bs-head'), left: section.querySelector('.bs-left'), right: section.querySelector('.bs-right') };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let profile = '';

  function place() {
    const next = stage.clientWidth >= stage.clientHeight ? 'wide' : 'tall';
    if (next === profile) return;
    profile = next;
    for (const k in blocks) {
      const b = PLACE[profile][k], el = blocks[k];
      el.style.setProperty('--x', b.x); el.style.setProperty('--y', b.y); el.style.setProperty('--s', b.size);
    }
  }

  function lists(q) {
    for (const k of ['left', 'right']) {
      const lis = blocks[k].children, n = lis.length;
      for (let i = 0; i < n; i++) {
        const t = clamp(q * (n + 1) - i - (k === 'right' ? 0.4 : 0), 0, 1);
        lis[i].style.opacity = t.toFixed(3);
        lis[i].style.transform = t < 1 ? 'translateY(' + ((1 - t) * 0.45).toFixed(3) + 'em)' : '';
      }
    }
  }

  let pT = 0, qT = 0, pS = 0, qS = 0, onScreen = false, raf = 0, prev = 0, sentActive = null;
  function measure() {
    const r = section.getBoundingClientRect(), vh = innerHeight || 1, range = r.height - stage.offsetHeight;
    const s = range > 0 ? clamp(-r.top / range, 0, 1) : 0;
    pT = clamp(s / 0.45, 0, 1); qT = clamp((s - 0.52) / 0.3, 0, 1);
    onScreen = r.bottom > 0 && r.top < vh;
  }
  function send(active) {
    const frame = window.GolabiiScenes && GolabiiScenes.frame('bottle-scroll');
    if (!frame || !frame.contentWindow) return;
    try { frame.contentWindow.postMessage({ type: 'golabii-bottle', p: pS, active }, location.origin); } catch (e) {}
    sentActive = active;
  }
  function tick(now) {
    raf = 0;
    const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0.016; prev = now;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 9);
    pS += (pT - pS) * k; qS += (qT - qS) * k;
    if (Math.abs(pT - pS) < 1e-4) pS = pT;
    if (Math.abs(qT - qS) < 1e-4) qS = qT;
    lists(qS);
    section.classList.toggle('is-moving', pS > 0.02);
    send(onScreen);
    if (onScreen || pS !== pT || qS !== qT) raf = requestAnimationFrame(tick);
    else prev = 0;
  }
  function wake() { measure(); if (!raf && (onScreen || sentActive !== false)) raf = requestAnimationFrame(tick); }

  place(); measure(); pS = pT; qS = qT; lists(qS);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => { place(); wake(); }, { passive: true });
  const host = section.querySelector('.scene-host');
  if (host) host.addEventListener('scene:load', () => { sentActive = null; wake(); });
  if (host) host.addEventListener('scene:ready', wake);
  wake();
})();
