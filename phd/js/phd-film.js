/**
 * PhD first fold, part 1: scroll-scrubbed video frames on the hero's pinned stage.
 * The film uses the first `data-film-end` share of the hero's scroll; after that its
 * last frame stays as the backdrop (with a light sky wash) while phd-hero.js plays
 * the story scenes on top.
 * Frames are the Work in Germany ones (public/germany/...), passed in via data attributes.
 * Markup: resources/views/front/phd/partials/hero.blade.php + film.blade.php
 */
(function () {
  'use strict';

  var hero = document.querySelector('[data-phd-hero]');
  var canvas = hero && hero.querySelector('[data-phd-canvas]');
  if (!hero || !canvas) return;

  // Reduced motion: no film; phd-hero.js shows a static final scene.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var ctx = canvas.getContext('2d');
  var total = parseInt(hero.getAttribute('data-frames'), 10) || 1;
  var base = (hero.getAttribute('data-frames-url') || '').replace(/\/+$/, '');
  var filmEnd = parseFloat(hero.getAttribute('data-film-end')) || 0.55;
  var captions = hero.querySelectorAll('.phd-cap');

  var images = [];
  var current = 1;   // frame on screen (eased)
  var target = 1;    // frame the scroll position asks for
  var drawn = -1;

  function frameUrl(i) {
    return base + '/ezgif-frame-' + String(i).padStart(3, '0') + '.jpg';
  }

  // ---- Canvas sizing (retina-aware) + "cover" drawing ----
  var cw = 0, ch = 0;
  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = window.innerWidth;
    ch = window.innerHeight;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawn = -1;
    draw(Math.round(current));
  }

  // Draw the requested frame, or the nearest one that has loaded so far.
  function draw(index) {
    var img = images[index];
    for (var d = 1; !img && d < total; d++) {
      img = images[index - d] || images[index + d];
    }
    if (!img) return;
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var s = Math.max(cw / iw, ch / ih);
    var w = iw * s, h = ih * s;
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    drawn = index;
  }

  // ---- Preload: first and last frame first, then the rest in small batches ----
  function load(i) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () {
        images[i] = img;
        if (drawn === -1 || Math.abs(i - Math.round(current)) < 3) draw(Math.round(current));
        resolve();
      };
      img.onerror = resolve;
      img.src = frameUrl(i);
    });
  }

  function preload() {
    var queue = [];
    for (var i = 2; i < total; i++) queue.push(i);
    var BATCH = 12;
    function next() {
      if (!queue.length) return;
      Promise.all(queue.splice(0, BATCH).map(load)).then(next);
    }
    Promise.all([load(1), load(total)]).then(next);
  }

  // ---- Scroll -> frame, captions, wash ----
  function onScroll() {
    var rect = hero.getBoundingClientRect();
    var span = rect.height - window.innerHeight;
    var p = span > 0 ? Math.min(Math.max(-rect.top / span, 0), 1) : 0;
    var fp = Math.min(p / filmEnd, 1);                 // film progress 0..1
    target = 1 + fp * (total - 1);

    hero.style.setProperty('--fp', fp.toFixed(4));
    // sky wash fades in over the final stretch of the film and stays for the story
    hero.style.setProperty('--wash', Math.min(Math.max((fp - 0.9) / 0.1, 0), 1).toFixed(3));
    hero.classList.toggle('is-story', p >= filmEnd);

    captions.forEach(function (c) {
      var from = parseFloat(c.getAttribute('data-from'));
      var to = parseFloat(c.getAttribute('data-to'));
      c.classList.toggle('is-on', p < filmEnd && fp >= from && fp <= to);
    });
  }

  // Smoothly ease the drawn frame toward the scroll target.
  function loop() {
    var diff = target - current;
    current = Math.abs(diff) > 0.05 ? current + diff * 0.2 : target;
    var f = Math.max(1, Math.min(total, Math.round(current)));
    if (f !== drawn) draw(f);
    requestAnimationFrame(loop);
  }

  // Skip intro: scroll to the point where the story starts.
  var skip = hero.querySelector('[data-phd-skip]');
  if (skip) {
    skip.addEventListener('click', function (e) {
      e.preventDefault();
      var top = hero.getBoundingClientRect().top + window.scrollY;
      var span = hero.offsetHeight - window.innerHeight;
      window.scrollTo({ top: top + span * filmEnd + 2, behavior: 'smooth' });
    });
  }

  window.addEventListener('resize', resize);
  window.addEventListener('scroll', onScroll, { passive: true });
  resize();
  onScroll();
  preload();
  requestAnimationFrame(loop);
})();
