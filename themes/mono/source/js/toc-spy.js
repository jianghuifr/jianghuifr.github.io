// One lifecycle for both responsive TOCs; each heading is measured once.
(function () {
  'use strict';

  var dispose = function () {};
  function init() {
    dispose();
    var wrapper = document.querySelector('.toc-wrapper');
    var bar = document.querySelector('.toc-indicator');
    var mobile = document.querySelector('.toc-mobile');
    if (!wrapper || !bar || !mobile) return;

    var groups = new Map();
    document.querySelectorAll('.toc a[href^="#"]').forEach(function (link) {
      var id = link.getAttribute('href').slice(1);
      try { id = decodeURIComponent(id); } catch (e) {}
      var heading = document.getElementById(id);
      if (!heading) return;
      if (!groups.has(id)) groups.set(id, { heading: heading, links: [] });
      groups.get(id).links.push(link);
    });
    var items = Array.from(groups.values());
    if (!items.length) return;

    mobile.classList.add('toc-enhanced');
    var summary = mobile.querySelector('summary');
    var mobileList = mobile.querySelector('.toc');
    var active = null, frame = 0, dead = false;
    var small = window.matchMedia('(max-width: 1080px)');
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    function ensureInView(container, link) {
      if (!link || !container.getClientRects().length || !link.getClientRects().length) return;
      var outer = container.getBoundingClientRect(), inner = link.getBoundingClientRect();
      if (inner.top < outer.top) container.scrollTop += inner.top - outer.top;
      else if (inner.bottom > outer.bottom) container.scrollTop += inner.bottom - outer.bottom;
    }

    function place(entry, instant) {
      var link = entry && entry.links.find(function (el) { return wrapper.contains(el); });
      if (!link || small.matches || !link.getClientRects().length) {
        bar.classList.remove('is-visible');
        return;
      }
      ensureInView(wrapper, link);
      if (instant || reduced.matches) bar.classList.add('no-anim');
      var rect = link.getBoundingClientRect();
      bar.style.height = rect.height + 'px';
      bar.style.transform = 'translateY(' + Math.round(rect.top - wrapper.getBoundingClientRect().top + wrapper.scrollTop) + 'px)';
      bar.classList.add('is-visible');
      if (instant || reduced.matches) {
        void bar.offsetHeight;
        bar.classList.remove('no-anim');
      }
    }

    function update(instant) {
      if (dead) return;
      var pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
      var threshold = (isNaN(pad) ? 72 : pad) + 8;
      var current = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i].heading.getBoundingClientRect().top <= threshold) current = items[i];
        else break;
      }
      if (current !== active || instant) {
        active = current;
        items.forEach(function (item) {
          item.links.forEach(function (link) {
            var on = item === current;
            link.classList.toggle('active', on);
            if (on) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
          });
        });
        place(active, instant);
        if (mobile.open && active) ensureInView(mobileList, active.links.find(function (el) { return mobile.contains(el); }));
      }
    }
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(function () { frame = 0; update(false); });
    }
    function resize() { if (!small.matches) mobile.open = false; update(true); }
    function onToggle() { if (mobile.open && active) ensureInView(mobileList, active.links.find(function (el) { return mobile.contains(el); })); }
    function onClick(e) {
      if (!mobile.open) return;
      if (!mobile.contains(e.target)) { mobile.open = false; return; }
      var link = e.target.closest('.toc a');
      if (link) {
        // Let native hash navigation perform the jump. Keep keyboard focus in the new section.
        mobile.open = false;
        var target = items.find(function (item) { return item.links.indexOf(link) >= 0; });
        if (target) {
          target.heading.setAttribute('tabindex', '-1');
          target.heading.focus({ preventScroll: true });
        }
      }
    }
    function onKey(e) {
      if (e.key === 'Escape' && mobile.open && !e.defaultPrevented) {
        mobile.open = false;
        e.preventDefault();
        summary.focus({ preventScroll: true });
      }
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    mobile.addEventListener('toggle', onToggle);
    var observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (observer) observer.observe(document.querySelector('.post-body-wrapper'));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { update(true); });
    update(true);

    dispose = function () {
      dead = true;
      if (frame) cancelAnimationFrame(frame);
      if (observer) observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', resize);
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
      mobile.removeEventListener('toggle', onToggle);
    };
  }

  init();
  document.addEventListener('mono:routechange', init);
})();
