/**
 * PhD first fold: pinned scroll story (3 scenes) + a DNA helix that turns with scroll.
 * Markup: resources/views/front/phd/partials/hero.blade.php
 */
(function () {
  'use strict';

  var hero = document.querySelector('[data-phd-hero]');
  if (!hero) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.querySelector('.phd') || document.documentElement;
  var scenes = hero.querySelectorAll('[data-scene]');
  var dots = hero.querySelectorAll('.phd-progress li');
  var steps = hero.querySelectorAll('[data-step]');
  var helix = hero.querySelector('[data-phd-helix]');

  // Keep the stage clear of the fixed site header.
  function setHeaderOffset() {
    var header = document.getElementById('header');
    if (header) root.style.setProperty('--phd-header', header.offsetHeight + 'px');
  }
  setHeaderOffset();
  window.addEventListener('load', setHeaderOffset);
  window.addEventListener('resize', setHeaderOffset);

  // Reduced motion: no pinning, just the final scene (CSS handles the layout).
  if (reduce) {
    hero.classList.add('is-static');
    scenes.forEach(function (s) { s.classList.toggle('is-active', s.getAttribute('data-scene') === '2'); });
    return;
  }

  // ---- DNA helix (two strands of dots joined by rungs) ----
  var NS = 'http://www.w3.org/2000/svg';
  var PAIRS = 22;
  var nodes = [];
  if (helix) {
    for (var i = 0; i < PAIRS; i++) {
      var rung = document.createElementNS(NS, 'line');
      rung.setAttribute('class', 'phd-rung');
      var a = document.createElementNS(NS, 'circle');
      a.setAttribute('class', 'phd-node phd-node--a');
      var b = document.createElementNS(NS, 'circle');
      b.setAttribute('class', 'phd-node phd-node--b');
      helix.appendChild(rung);
      helix.appendChild(a);
      helix.appendChild(b);
      nodes.push([rung, a, b]);
    }
  }

  function drawHelix(turn) {
    var cx = 120, amp = 70, gap = 760 / PAIRS;
    for (var i = 0; i < nodes.length; i++) {
      var ang = turn + i * 0.5;
      var s = Math.sin(ang), c = Math.cos(ang);
      var y = gap / 2 + i * gap;
      var xa = cx + amp * s, xb = cx - amp * s;
      // depth: the strand in front is bigger and brighter
      var ra = 4 + 3 * (c + 1) / 2, rb = 4 + 3 * (1 - c) / 2;
      var n = nodes[i];
      n[0].setAttribute('x1', xa); n[0].setAttribute('y1', y);
      n[0].setAttribute('x2', xb); n[0].setAttribute('y2', y);
      n[1].setAttribute('cx', xa); n[1].setAttribute('cy', y); n[1].setAttribute('r', ra);
      n[1].style.opacity = 0.45 + 0.55 * (c + 1) / 2;
      n[2].setAttribute('cx', xb); n[2].setAttribute('cy', y); n[2].setAttribute('r', rb);
      n[2].style.opacity = 0.45 + 0.55 * (1 - c) / 2;
    }
  }

  // ---- Scroll story ----
  // The film (phd-film.js) uses the first `data-film-end` share of the scroll;
  // the story scenes run over the rest. `progress` below is the STORY progress (0..1).
  var filmEnd = parseFloat(hero.getAttribute('data-film-end')) || 0;
  var active = -2;
  var progress = 0;

  function sceneFor(p) {
    if (p < 0.3) return 0;
    if (p < 0.64) return 1;
    return 2;
  }

  function update() {
    var rect = hero.getBoundingClientRect();
    var span = rect.height - window.innerHeight;
    var whole = span > 0 ? Math.min(Math.max(-rect.top / span, 0), 1) : 1;
    var inStory = whole >= filmEnd;
    progress = filmEnd < 1 ? Math.min(Math.max((whole - filmEnd) / (1 - filmEnd), 0), 1) : 1;
    hero.style.setProperty('--p', progress.toFixed(4));

    var next = inStory ? sceneFor(progress) : -1;   // -1: film still playing, no scene
    if (next !== active) {
      active = next;
      scenes.forEach(function (s, k) { s.classList.toggle('is-active', k === active); });
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k <= active); });
      hero.setAttribute('data-active', active);
    }

    // Scene 2: light the steps up one after another across its scroll range.
    var rp = Math.min(Math.max((progress - 0.3) / 0.3, 0), 1);
    hero.style.setProperty('--rp', rp.toFixed(4));
    steps.forEach(function (st, k) {
      st.classList.toggle('is-on', rp >= (k + 0.35) / steps.length || active === 2);
    });
  }

  var ticking = false;
  window.addEventListener('scroll', function () {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(function () { ticking = false; update(); });
    }
  }, { passive: true });
  window.addEventListener('resize', update);
  update();

  // Helix: turns with scroll plus a slow idle drift; paused while the hero is off screen.
  var visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(hero);
  }
  function loop(t) {
    if (visible && helix) drawHelix(progress * Math.PI * 5 + t * 0.00035);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // In-page links (CTAs, down arrow) are smooth-scrolled by phd-sections.js.
})();
