/**
 * PhD page sections below the hero:
 *  - reveal on scroll ([data-reveal] gets .is-in)
 *  - sticky subnav: shows after the hero, highlights the section in view, reading progress
 *  - process: a plane flies a serpentine route through the steps as you scroll
 *  - smooth scrolling for in-page links, offset for the fixed header + subnav
 */
(function () {
  'use strict';

  var root = document.querySelector('.phd');
  if (!root) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Reveal on scroll ----
  var revealEls = root.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -60px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  // ---- Sticky subnav ----
  var hero = root.querySelector('[data-phd-hero]');
  var subnav = root.querySelector('[data-phd-subnav]');
  var links = subnav ? subnav.querySelectorAll('ul a') : [];
  var sections = Array.prototype.map.call(links, function (a) {
    return document.querySelector(a.getAttribute('href'));
  });
  var progressBar = subnav ? subnav.querySelector('.phd-subnav-progress') : null;

  function headerH() {
    var h = document.getElementById('header');
    return h ? h.offsetHeight : 90;
  }

  // ---- Process: thin S-curve that draws in as the section scrolls past ----
  // The curve is drawn in a fixed 600x560 viewBox. Each step is pinned (in %) to the point on
  // the curve nearest its anchor, so dots and labels scale with the section.
  var curve = root.querySelector('[data-phd-curve]');
  var cPath = curve && curve.querySelector('[data-curve-path]');
  var cInk = curve && curve.querySelector('[data-curve-ink]');
  var cSteps = curve ? curve.querySelectorAll('[data-curve-step]') : [];
  var cLen = 0;
  var cStepLens = [];
  var cTarget = 0;
  var cNow = 0;
  var VB_W = 600, VB_H = 560;
  // anchors in viewBox units: six steps + destination, following the bends of the curve
  var C_ANCHORS = [[46, 77], [331, 98], [508, 231], [177, 264], [154, 340], [351, 382], [330, 488]];

  function setupCurve() {
    if (!curve || !cPath) return;
    cLen = cPath.getTotalLength();
    cInk.style.strokeDasharray = cLen;
    var samples = [];
    for (var s = 0; s <= 1200; s++) {
      var l = (s / 1200) * cLen;
      var pt = cPath.getPointAtLength(l);
      samples.push({ l: l, x: pt.x, y: pt.y });
    }
    cStepLens = [];
    cSteps.forEach(function (st, i) {
      var a = C_ANCHORS[i] || C_ANCHORS[C_ANCHORS.length - 1];
      var best = samples[0], bestD = Infinity;
      samples.forEach(function (sm) {
        var d = (sm.x - a[0]) * (sm.x - a[0]) + (sm.y - a[1]) * (sm.y - a[1]);
        if (d < bestD) { bestD = d; best = sm; }
      });
      st.style.left = (best.x / VB_W * 100) + '%';
      st.style.top = (best.y / VB_H * 100) + '%';
      // labels near the right edge, and the destination (the curve bends back under it), sit to the left
      st.classList.toggle('is-flip', best.x > VB_W * 0.72 || st.classList.contains('is-dest'));
      cStepLens.push(best.l);
    });
    drawCurve(cNow);
  }

  function drawCurve(p) {
    if (!cLen) return;
    var len = p * cLen;
    cInk.style.strokeDashoffset = cLen - len;
    cSteps.forEach(function (st, i) { st.classList.toggle('is-on', len >= cStepLens[i] - 2); });
  }

  function curveLoop() {
    var diff = cTarget - cNow;
    if (Math.abs(diff) > 0.0005) {
      cNow += diff * 0.12;
      drawCurve(cNow);
    }
    requestAnimationFrame(curveLoop);
  }

  if (curve) {
    setupCurve();
    if (reduce) {
      cNow = cTarget = 1;
      drawCurve(1);
    } else {
      requestAnimationFrame(curveLoop);
    }
  }

  var ticking = false;
  function onFrame() {
    ticking = false;
    var vh = window.innerHeight;
    var top = headerH();

    if (subnav) {
      var show = hero ? hero.getBoundingClientRect().bottom < top + 10 : true;
      subnav.classList.toggle('is-visible', show);
      subnav.style.top = top + 'px';

      var line = top + subnav.offsetHeight + 80;
      var active = -1;
      sections.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= line) active = i; });
      links.forEach(function (a, i) { a.classList.toggle('is-active', i === active); });

      if (progressBar) {
        var max = document.documentElement.scrollHeight - vh;
        progressBar.style.transform = 'scaleX(' + (max > 0 ? window.scrollY / max : 0) + ')';
      }
    }

    if (curve && !reduce && cLen) {
      // starts drawing when the curve's top reaches 75% of the screen, done when its bottom reaches 75%
      var r = curve.getBoundingClientRect();
      var startAt = vh * 0.75;
      cTarget = Math.min(Math.max((startAt - r.top) / Math.max(r.height, 1), 0), 1);
    }
  }
  function request() {
    if (!ticking) { ticking = true; requestAnimationFrame(onFrame); }
  }
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  onFrame();

  // ---- FAQ: accordion (one open at a time) + live search ----
  var faq = root.querySelector('[data-faq]');
  if (faq) {
    var items = faq.querySelectorAll('[data-faq-item]');
    var search = root.querySelector('[data-faq-search]');
    var count = root.querySelector('[data-faq-count]');
    var empty = faq.querySelector('[data-faq-empty]');

    function setOpen(item, open) {
      item.classList.toggle('is-open', open);
      item.querySelector('button').setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    items.forEach(function (item) {
      item.querySelector('button').addEventListener('click', function () {
        var open = !item.classList.contains('is-open');
        items.forEach(function (other) { if (other !== item) setOpen(other, false); });
        setOpen(item, open);
      });
    });

    if (search) {
      search.addEventListener('input', function () {
        var terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
        var shown = 0;
        items.forEach(function (item) {
          var text = item.textContent.toLowerCase();
          var match = terms.every(function (t) { return text.indexOf(t) !== -1; });
          item.hidden = !match;
          if (match) shown++;
        });
        if (empty) empty.hidden = shown !== 0;
        if (count) {
          count.textContent = terms.length
            ? shown + (shown === 1 ? ' question matches' : ' questions match')
            : items.length + ' questions';
        }
        // with a search, open the first match so the answer is visible straight away
        if (terms.length) {
          var first = Array.prototype.find.call(items, function (i) { return !i.hidden; });
          items.forEach(function (i) { setOpen(i, i === first); });
        }
      });
    }
  }



  // ---- Smooth in-page scrolling (offset for header + subnav) ----
  root.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#phd-"]');
    if (!a || a.hasAttribute('data-phd-skip')) return;
    var target = document.getElementById(a.getAttribute('href').slice(1));
    if (!target) return;
    e.preventDefault();
    var offset = headerH() + (subnav ? subnav.offsetHeight : 0) + 12;
    var y = target.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
  });
})();

/**
 * Eligibility panels (front/phd/partials/eligibility.blade.php):
 * one profession panel is open at a time; hover (mouse), click/tap or keyboard opens another.
 * While the section is on screen it cycles gently until the visitor interacts with it.
 */
(function () {
  'use strict';

  var fan = document.querySelector('[data-phd-fan]');
  if (!fan) return;
  var items = Array.prototype.slice.call(fan.querySelectorAll('[data-fan-item]'));
  if (items.length < 2) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var CYCLE_MS = 5000;
  var current = 0;
  var timer = null;
  var hoverTimer = null;
  var userTookOver = false;
  var inView = false;

  fan.classList.add('is-ready');
  fan.style.setProperty('--fan-ms', CYCLE_MS + 'ms');

  function open(index) {
    if (index === current && items[index].classList.contains('is-active')) return;
    current = index;
    items.forEach(function (item, i) {
      var on = i === index;
      item.classList.toggle('is-active', on);
      var btn = item.querySelector('.phd-fan-trigger');
      if (btn) btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    restartProgress();
  }

  // restart the progress-line animation on the newly opened panel
  function restartProgress() {
    if (!fan.classList.contains('is-cycling')) return;
    fan.classList.remove('is-cycling');
    void fan.offsetWidth;
    fan.classList.add('is-cycling');
  }

  function stopCycle() {
    clearInterval(timer);
    timer = null;
    fan.classList.remove('is-cycling');
  }

  function startCycle() {
    if (reduce || userTookOver || timer || !inView) return;
    fan.classList.add('is-cycling');
    restartProgress();
    timer = setInterval(function () { open((current + 1) % items.length); }, CYCLE_MS);
  }

  function takeOver() {
    userTookOver = true;
    stopCycle();
  }

  items.forEach(function (item, i) {
    var btn = item.querySelector('.phd-fan-trigger');
    if (!btn) return;

    btn.addEventListener('click', function () { takeOver(); open(i); });
    btn.addEventListener('focus', function () { takeOver(); open(i); });

    if (canHover) {
      item.addEventListener('mouseenter', function () {
        takeOver();
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(function () { open(i); }, 90);
      });
      item.addEventListener('mouseleave', function () { clearTimeout(hoverTimer); });
    }
  });

  // arrow keys move between panels
  fan.addEventListener('keydown', function (e) {
    var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || !e.target.classList.contains('phd-fan-trigger')) return;
    e.preventDefault();
    var next = (current + step + items.length) % items.length;
    items[next].querySelector('.phd-fan-trigger').focus();
  });

  // cycle only while the panels are on screen
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
      if (inView) startCycle(); else stopCycle();
    }, { threshold: 0.45 }).observe(fan);
  }
})();
