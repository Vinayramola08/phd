/**
 * PhD world fold (front/phd/partials/earth.blade.php).
 * Scroll-scrubbed globe frames (public/phd/earth/{desktop|mobile}/0001.webp ...) drawn on a
 * canvas inside a sticky stage; HTML pins follow the countries using tracks.json (per-frame
 * screen positions baked by the renderer); captions and the scene bar follow the scroll.
 * Frames load only when the fold is near, coarse-to-fine, and half of them on Save-Data / slow
 * connections. Reduced motion or no JS: the section stays a single still frame (CSS default).
 */
(function () {
  'use strict';

  var sec = document.querySelector('[data-phd-earth]');
  if (!sec) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var canvas = sec.querySelector('[data-earth-canvas]');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d');
  var COUNT0 = parseInt(sec.getAttribute('data-frame-count'), 10) || 160;
  var COUNT = COUNT0;
  var conn = navigator.connection || {};
  var lite = !!conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || '');

  var scenes = Array.prototype.map.call(sec.querySelectorAll('[data-earth-scene]'), function (el) {
    return {
      el: el,
      from: parseFloat(el.getAttribute('data-from')),
      to: parseFloat(el.getAttribute('data-to')),
      places: (el.getAttribute('data-places') || '').split(',').filter(Boolean),
      key: (el.className.match(/phd-earth-scene--(\w+)/) || [])[1]
    };
  });
  var pins = {};
  Array.prototype.forEach.call(sec.querySelectorAll('[data-pin]'), function (p) {
    pins[p.getAttribute('data-pin')] = p;
  });
  var barButtons = Array.prototype.slice.call(sec.querySelectorAll('[data-earth-jump]'));

  var set = null;       // 'desktop' | 'mobile'
  var tracks = null;    // { desktop: {w,h,frames,tracks}, mobile: {...} }
  var frames = [];      // Image per frame index
  var ready = [];       // loaded flags
  var started = false;
  var running = false;
  var cur = 0, target = 0, drawnFrame = -1, drawnKey = '';
  var cw = 0, ch = 0, dpr = 1;
  var activeScene = null;

  sec.classList.add('is-live');

  function pickSet() {
    return (window.innerWidth < 768 || window.innerHeight > window.innerWidth * 1.05) ? 'mobile' : 'desktop';
  }

  function frameUrl(i) {
    var base = sec.getAttribute(set === 'mobile' ? 'data-frames-mobile' : 'data-frames-desktop').replace(/\/+$/, '');
    var v = sec.getAttribute('data-frames-version');
    return base + '/' + String(i + 1).padStart(4, '0') + '.webp' + (v ? '?v=' + v : '');
  }

  // coarse to fine: 0, every 16th, 8th, 4th, 2nd, then the rest
  function loadOrder() {
    var order = [0, COUNT - 1], seen = {};
    seen[0] = seen[COUNT - 1] = true;
    [16, 8, 4, 2, 1].forEach(function (step) {
      if (lite && step === 1) return;
      for (var i = 0; i < COUNT; i += step) {
        if (!seen[i]) { seen[i] = true; order.push(i); }
      }
    });
    return order;
  }

  function loadFrames() {
    frames = new Array(COUNT);
    ready = new Array(COUNT);
    var queue = loadOrder();
    var active = 0, LIMIT = 6, mySet = set;
    function next() {
      while (active < LIMIT && queue.length) {
        (function (i) {
          var img = new Image();
          active++;
          img.decoding = 'async';
          img.onload = img.onerror = function () {
            active--;
            if (mySet !== set) return;      // the set changed (rotation / resize)
            if (img.naturalWidth) { frames[i] = img; ready[i] = true; drawnFrame = -1; }
            next();
          };
          img.src = frameUrl(i);
        })(queue.shift());
      }
    }
    next();
  }

  function nearestReady(i) {
    if (ready[i]) return i;
    for (var d = 1; d < COUNT; d++) {
      if (i - d >= 0 && ready[i - d]) return i - d;
      if (i + d < COUNT && ready[i + d]) return i + d;
    }
    return -1;
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = Math.max(1, Math.round(rect.width));
    ch = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    drawnFrame = -1;
    var want = pickSet();
    if (want !== set) {
      set = want;
      COUNT = set === 'mobile' ? (parseInt(sec.getAttribute('data-frame-count-mobile'), 10) || COUNT0) : COUNT0;
      sec.setAttribute('data-earth-set', set);
      if (started) loadFrames();
    }
  }

  function progress() {
    var rect = sec.getBoundingClientRect();
    var total = sec.offsetHeight - window.innerHeight;
    if (total <= 0) return 0;
    return Math.min(1, Math.max(0, -rect.top / total));
  }

  // cover-fit geometry of a frame inside the stage
  function fit() {
    var t = tracks && tracks[set];
    var fw = t ? t.w : 1440, fh = t ? t.h : 810;
    var s = Math.max(cw / fw, ch / fh);
    return { s: s, fw: fw, fh: fh, dx: (cw - fw * s) / 2, dy: (ch - fh * s) / 2 };
  }

  // draws the closest loaded frame and returns its index (pins use the same frame)
  function draw(fi) {
    var i = nearestReady(fi);
    if (i < 0) return -1;
    var key = set + i + 'x' + cw + 'x' + ch;
    if (key === drawnKey) return i;
    var f = fit();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(frames[i], f.dx, f.dy, f.fw * f.s, f.fh * f.s);
    drawnKey = key;
    if (!sec.classList.contains('has-frame')) sec.classList.add('has-frame');
    return i;
  }

  // candidate label boxes around a dot: beside it first, then above/below, then shifted rows
  var GAP = 16;
  function candidates(px, py, w, h, preferLeft) {
    var row = h + 6, list = [];
    var right = { x: px + GAP, y: py - h / 2 }, left = { x: px - GAP - w, y: py - h / 2 };
    var sides = preferLeft ? [left, right] : [right, left];
    sides.forEach(function (s) { list.push(s); });
    list.push({ x: px - w / 2, y: py - GAP - h }, { x: px - w / 2, y: py + GAP });
    [-1, 1, -2, 2, -3, 3].forEach(function (k) {
      sides.forEach(function (s) { list.push({ x: s.x, y: s.y + k * row }); });
    });
    return list.map(function (c) { return { x: c.x, y: c.y, w: w, h: h }; });
  }
  function overlaps(a, b) {
    return a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4 && a.y < b.y + b.h + 4 && b.y < a.y + a.h + 4;
  }
  // areas labels must keep clear of: the caption and the scene bar
  function blockedAreas() {
    var out = [], base = canvas.getBoundingClientRect();
    [sec.querySelector('.phd-earth-scene.is-active'), sec.querySelector('.phd-earth-kicker'), sec.querySelector('.phd-earth-bar')].forEach(function (el) {
      if (!el) return;
      var r = el.getBoundingClientRect();
      if (r.width) out.push({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height });
    });
    return out;
  }

  function placePins(fi, scene) {
    var t = tracks && tracks[set];
    var on = scene ? scene.places : [];
    var f = fit();
    var visible = [];
    Object.keys(pins).forEach(function (code) {
      var el = pins[code];
      var tr = t && t.tracks[code];
      var show = false;
      if (tr && on.indexOf(code) !== -1) {
        var x = tr[fi * 3], y = tr[fi * 3 + 1], z = tr[fi * 3 + 2];
        var px = f.dx + x * f.fw * f.s, py = f.dy + y * f.fh * f.s;
        show = z > 0.12 && px > 8 && px < cw - 8 && py > 8 && py < ch - 8;
        if (show) {
          el.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
          visible.push({ el: el, px: px, py: py });
        }
      }
      el.classList.toggle('is-on', show);
    });

    // place labels so they don't cover each other, other dots or the caption (greedy)
    if (!visible.length) return;
    var blocked = blockedAreas();
    // a dot that sits under the caption or the bar is hidden altogether
    visible = visible.filter(function (v) {
      var dot = { x: v.px - 8, y: v.py - 8, w: 16, h: 16 };
      var hidden = blocked.some(function (o) { return overlaps(dot, o); });
      if (hidden) v.el.classList.remove('is-on');
      return !hidden;
    });
    visible.sort(function (a, b) { return a.py - b.py; });
    var taken = visible.map(function (v) { return { x: v.px - 9, y: v.py - 9, w: 18, h: 18 }; }).concat(blocked);
    visible.forEach(function (v) {
      var tag = v.el.querySelector('.phd-earth-tag');
      var w = tag.offsetWidth || 150, h = tag.offsetHeight || 40;
      var list = candidates(v.px, v.py, w, h, v.px > cw * 0.7);
      var box = null;
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        var inside = b.x > 4 && b.x + b.w < cw - 4 && b.y > 4 && b.y + b.h < ch - 4;
        if (inside && !taken.some(function (o) { return overlaps(b, o); })) { box = b; break; }
      }
      // no room anywhere: keep the dot, drop the label rather than overlap something
      v.el.classList.toggle('is-crowded', !box);
      if (!box) {
        var lead0 = v.el.querySelector('.phd-earth-lead');
        if (lead0) lead0.style.opacity = '0';
        return;
      }
      taken.push(box);
      tag.style.setProperty('--tx', Math.round(box.x - v.px) + 'px');
      tag.style.setProperty('--ty', Math.round(box.y - v.py) + 'px');

      // thin leader line when the label had to move away from its dot
      var ax = Math.min(Math.max(v.px, box.x), box.x + box.w), ay = Math.min(Math.max(v.py, box.y), box.y + box.h);
      var len = Math.hypot(ax - v.px, ay - v.py);
      var lead = v.el.querySelector('.phd-earth-lead');
      if (!lead) { lead = document.createElement('span'); lead.className = 'phd-earth-lead'; v.el.insertBefore(lead, v.el.firstChild); }
      if (len > GAP + 10) {
        lead.style.width = (len - 8).toFixed(1) + 'px';
        lead.style.transform = 'rotate(' + Math.atan2(ay - v.py, ax - v.px).toFixed(4) + 'rad)';
        lead.style.opacity = '1';
      } else {
        lead.style.opacity = '0';
      }
    });
  }

  function sceneAt(u) {
    for (var i = 0; i < scenes.length; i++) {
      if (u >= scenes[i].from && u <= scenes[i].to) return scenes[i];
    }
    return null;
  }

  function update() {
    // text, pins and the bar follow the frame on screen (not the raw scroll), so they stay in sync
    var u = COUNT > 1 ? cur / (COUNT - 1) : 0;
    var scene = sceneAt(u);
    if (scene !== activeScene) {
      scenes.forEach(function (s) { s.el.classList.toggle('is-active', s === scene); });
      activeScene = scene;
    }
    var shown = draw(Math.round(cur));
    placePins(shown, shown < 0 ? null : scene);
    barButtons.forEach(function (b) {
      var s = scenes.filter(function (x) { return x.key === b.getAttribute('data-earth-key'); })[0];
      if (!s) return;
      var p = Math.min(1, Math.max(0, (u - s.from) / (s.to - s.from)));
      b.style.setProperty('--p', p.toFixed(3));
      b.classList.toggle('is-active', s === scene);
      b.classList.toggle('is-done', u > s.to);
    });
  }

  function loop() {
    if (!running) return;
    var u = progress();
    target = u * (COUNT - 1);
    cur += (target - cur) * 0.2;
    if (Math.abs(target - cur) < 0.05) cur = target;
    update();
    requestAnimationFrame(loop);
  }

  function start() {
    if (started) return;
    started = true;
    resize();
    loadFrames();
    if (window.__EARTH_TRACKS) { tracks = window.__EARTH_TRACKS; return; }
    var x = new XMLHttpRequest();
    x.open('GET', sec.getAttribute('data-tracks'));
    x.responseType = 'json';
    x.onload = function () { if (x.status === 200 && x.response) tracks = x.response; };
    x.send();
  }

  // jump to a scene from the bar
  barButtons.forEach(function (b) {
    b.addEventListener('click', function () {
      var u = parseFloat(b.getAttribute('data-earth-jump'));
      var top = sec.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + u * (sec.offsetHeight - window.innerHeight), behavior: 'smooth' });
    });
  });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  });

  if ('IntersectionObserver' in window) {
    // start loading about a screen and a half before the fold, animate only while it is near
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) start();
    }, { rootMargin: '150% 0px 150% 0px' }).observe(sec);
    new IntersectionObserver(function (entries) {
      var near = entries[0].isIntersecting;
      if (near && !running) { running = true; resize(); requestAnimationFrame(loop); }
      if (!near) running = false;
    }, { rootMargin: '20% 0px 20% 0px' }).observe(sec);
  } else {
    start();
    running = true;
    requestAnimationFrame(loop);
  }
})();
