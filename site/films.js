// The wall of films: point at a box, or tap it, and it is the one on the big print.
(() => {
  'use strict';
  const wall = document.getElementById('wall'), big = document.getElementById('film-big');
  const name = document.getElementById('film-name'), words = document.getElementById('film-words');
  if (!wall || !big) return;
  const load = button => {
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    wall.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    const small = button.firstElementChild, large = `site/film/${button.dataset.film}-large.webp`;
    name.textContent = small.alt;
    words.textContent = button.dataset.words;
    big.src = small.currentSrc || small.src;           // at once, then the sharp one
    const sharp = new Image();
    sharp.onload = () => { if (button.getAttribute('aria-pressed') === 'true') big.src = large; };
    sharp.src = large;
  };
  wall.addEventListener('click', e => load(e.target.closest('button')));
  wall.addEventListener('focusin', e => load(e.target.closest('button')));
  if (matchMedia('(hover: hover)').matches) wall.addEventListener('pointerover', e => load(e.target.closest('button')));
})();
