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
})();
