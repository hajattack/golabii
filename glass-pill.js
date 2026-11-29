/* GOLABII — Glass Ember pill: a tap lights it on touch screens; only keyboard focus lights it otherwise */
(() => {
  const root = document.documentElement;
  addEventListener('keydown', e => { if (e.key === 'Tab') root.classList.add('kbd'); }, true);
  addEventListener('pointerdown', () => root.classList.remove('kbd'), true);
  document.querySelectorAll('.gp[href]').forEach(a => {
    a.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      a.classList.add('is-lit');
      setTimeout(() => a.classList.remove('is-lit'), 900);
    });
  });
})();
