/*
 * Site-wide "academically" wordmark above the footer
 * (component: resources/views/components/front/brand-mark.blade.php).
 * - adds .is-in when it scrolls into view (colour sweep + graduation cap)
 * - on hover, a spotlight follows the mouse (--mx / --my)
 * Self-contained: no globals, only touches [data-ac-brandmark].
 */
(function () {
  'use strict';

  function init() {
    var word = document.querySelector('[data-ac-brandmark]');
    if (!word || word.getAttribute('data-ac-ready')) return;
    word.setAttribute('data-ac-ready', '1');

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduce || !('IntersectionObserver' in window)) {
      word.classList.add('is-in');
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            word.classList.add('is-in');
            io.disconnect();
          }
        });
      }, { threshold: 0.25 });
      io.observe(word);
    }

    if (reduce || !(window.matchMedia && window.matchMedia('(hover: hover)').matches)) return;

    var frame = 0;
    word.addEventListener('mouseenter', function () { word.classList.add('is-hover'); });
    word.addEventListener('mouseleave', function () { word.classList.remove('is-hover'); });
    word.addEventListener('mousemove', function (e) {
      if (frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        var r = word.getBoundingClientRect();
        if (!r.width || !r.height) return;
        word.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        word.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
