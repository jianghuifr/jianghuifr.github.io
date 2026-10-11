// Mono theme app — nav, theme toggle, progress, back-to-top,
// page transitions, lightbox, search (search.xml). No dependencies.
(function () {
  'use strict';

  var STORAGE_KEY = 'mono-theme';

  var root = document.documentElement;
  var systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  var preference = normalizePreference(root.dataset.themePreference);
  var nextPreference = { light: 'dark', dark: 'auto', auto: 'light' };
  var themeNames = { light: '浅色', dark: '深色', auto: '跟随系统' };

  function normalizePreference(value) {
    return value === 'light' || value === 'dark' ? value : 'auto';
  }

  function applyTheme(next, persist, animate) {
    preference = normalizePreference(next);
    var theme = preference === 'auto' ? (systemTheme.matches ? 'dark' : 'light') : preference;
    if (persist) {
      try {
        if (preference === 'auto') localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, preference);
      } catch (e) {}
    }
    if (animate && root.dataset.theme !== theme && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('theme-fade');
      clearTimeout(applyTheme.timer);
      applyTheme.timer = setTimeout(function () { root.classList.remove('theme-fade'); }, 420);
    }
    root.dataset.themePreference = preference;
    root.dataset.theme = theme;
    var label = '当前主题：' + themeNames[preference] + '；点击切换至' + themeNames[nextPreference[preference]];
    document.querySelectorAll('.theme-toggle').forEach(function (btn) {
      btn.setAttribute('aria-label', label);
      btn.title = label;
    });
  }

  // ---------- mobile nav ----------
  (function () {
    var toggle = document.querySelector('.nav-toggle');
    var nav = document.getElementById('site-nav');
    if (!toggle || !nav) return;

    var overlay = document.createElement('div');
    overlay.className = 'nav-overlay';
    overlay.style.cssText = 'display:none;position:fixed;inset:0;z-index:99;background:rgba(0,0,0,0.2);';
    document.body.appendChild(overlay);

    function close() {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', '打开导航');
      nav.classList.remove('open');
      overlay.style.display = 'none';
    }
    function open() {
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', '关闭导航');
      nav.classList.add('open');
      overlay.style.display = 'block';
    }

    toggle.addEventListener('click', function (e) {
      if (nav.classList.contains('open')) close();
      else {
        open();
        if (e.detail === 0) {
          var first = nav.querySelector('.nav-link');
          if (first) first.focus();
        }
      }
    });
    nav.addEventListener('click', function (e) {
      // 点击导航链接、搜索按钮、主题切换按钮都自动收起菜单
      if (e.target.closest('.nav-link') || e.target.closest('.search-toggle') || e.target.closest('.theme-toggle')) close();
    });
    overlay.addEventListener('click', close);
    document.querySelectorAll('.header-actions .icon-btn').forEach(function (button) {
      button.addEventListener('click', close);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        e.preventDefault();
        close();
        toggle.focus();
      }
    });
    window.matchMedia('(max-width: 768px)').addEventListener('change', close);
    document.addEventListener('mono:routechange', close);
    window.addEventListener('scroll', function () {
      if (nav.classList.contains('open')) close();
    }, { passive: true });
  })();

  // ---------- theme cycle (system → light → dark → system) ----------
  (function () {
    document.querySelectorAll('.theme-toggle').forEach(function (toggle) {
      toggle.addEventListener('click', function () {
        applyTheme(nextPreference[preference], true, true);
      });
    });
    systemTheme.addEventListener('change', function () {
      if (preference === 'auto') applyTheme('auto', false, true);
    });
    window.addEventListener('storage', function (e) {
      if (e.key === STORAGE_KEY || e.key === null) applyTheme(e.newValue, false, true);
    });
    applyTheme(preference, false, false);
  })();

  // ---------- reading progress + back to top ----------
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function () {
    var bar = document.getElementById('reading-progress-bar');
    var topBtn = document.getElementById('back-to-top');
    var ticking = false;
    function update() {
      ticking = false;
      var doc = document.documentElement;
      var y = window.pageYOffset || doc.scrollTop;
      var max = doc.scrollHeight - window.innerHeight;
      if (bar) bar.style.width = (max > 0 ? Math.min(1, y / max) : 0) * 100 + '%';
      if (topBtn) topBtn.classList.toggle('is-visible', y > 420);
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    if (topBtn) {
      topBtn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    }
    document.addEventListener('mono:routechange', update);
    window.addEventListener('resize', update, { passive: true });
    update();
  })();

  // ---------- lightbox ----------
  // 普通图片与 Mermaid SVG；关闭按钮/Esc/点背景退出。
  (function () {
    var overlay = document.getElementById('lightbox');
    var stage = document.getElementById('lightbox-stage');
    var caption = document.getElementById('lightbox-caption');
    var closeBtn = document.getElementById('lightbox-close');
    if (!overlay || !stage) return;
    var lastFocus = null;
    var activeCleanup = null; // 关闭时清理

    function open(content, capText) {
      closeCurrent();
      lastFocus = document.activeElement;
      stage.innerHTML = '';
      stage.appendChild(content);
      caption.textContent = capText || '';
      caption.style.display = capText ? '' : 'none';
      overlay.setAttribute('aria-hidden', 'false');
      overlay.classList.add('open');
      document.body.style.overflow = 'hidden';
      // 键盘可达性：焦点移进灯箱，Tab/读屏不会仍停在背后的页面上
      if (closeBtn) closeBtn.focus();
    }

    function closeCurrent() {
      if (activeCleanup) { activeCleanup(); activeCleanup = null; }
    }

    function close(restoreFocus) {
      closeCurrent();
      overlay.setAttribute('aria-hidden', 'true');
      overlay.classList.remove('open');
      document.body.style.overflow = '';
      stage.innerHTML = '';
      if (restoreFocus !== false && lastFocus && lastFocus.isConnected && lastFocus.focus) lastFocus.focus();
      lastFocus = null;
    }
    document.addEventListener('mono:routechange', function () {
      if (overlay.classList.contains('open')) close(false);
    });

    // --- 图片 ---
    function imageLb(img) {
      var c = document.createElement('img');
      c.className = 'lightbox-media';
      c.src = img.currentSrc || img.src;
      c.alt = img.alt || '';
      open(c, img.alt);
    }

    // 正文图片可用键盘打开
    function decorateImages() {
      document.querySelectorAll('.post-content img').forEach(function (img) {
        if (img.closest('a') || img.getAttribute('data-lb-ready')) return;
        img.setAttribute('data-lb-ready', '1');
        img.tabIndex = 0;
        img.setAttribute('role', 'button');
        img.setAttribute('aria-label', '查看大图' + (img.alt ? '：' + img.alt : ''));
        img.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); imageLb(img); }
        });
      });
    }
    decorateImages();
    document.addEventListener('mono:routechange', decorateImages);

    // --- mermaid svg: 深克隆 + 缩放平移 ---
    function svgLb(origin) {
      var s = origin.cloneNode(true);
      s.classList.add('lightbox-media');
      s.removeAttribute('width');
      s.style.maxWidth = '';
      s.style.width = '';
      s.style.height = '';
      s.style.display = 'block';

      var vb = s.getAttribute('viewBox');
      if (vb) {
        var parts = vb.split(/\s+/).map(Number);
        var ratio = parts[3] / parts[2];
        var maxW = Math.min(window.innerWidth - 96, 1600);
        var maxH = window.innerHeight - 130;
        var w = maxW;
        if (ratio > 0 && w * ratio > maxH) w = maxH / ratio;
        s.setAttribute('width', Math.round(w));
        s.setAttribute('height', Math.round(w * ratio));
      }
      open(s, '');

      // 缩放 + 平移（滚轮/双击放大，拖拽移动）
      var scale = 1, tx = 0, ty = 0, dragging = false, sx = 0, sy = 0, stx = 0, sty = 0;
      function apply() {
        s.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
        s.style.transformOrigin = 'center';
        s.style.cursor = scale > 1 ? 'grab' : 'zoom-in';
      }
      function onWheel(e) {
        e.preventDefault();
        scale = Math.min(4, Math.max(0.5, scale * (e.deltaY < 0 ? 1.12 : 0.9)));
        apply();
      }
      function onDblClick(e) {
        e.preventDefault();
        if (scale > 1) { scale = 1; tx = 0; ty = 0; }
        else { scale = 2; }
        apply();
      }
      function onMouseDown(e) {
        if (scale <= 1) return;
        dragging = true; sx = e.clientX; sy = e.clientY; stx = tx; sty = ty;
      }
      function onMouseMove(e) {
        if (!dragging) return;
        tx = stx + (e.clientX - sx);
        ty = sty + (e.clientY - sy);
        apply();
      }
      function onMouseUp() { dragging = false; }
      stage.addEventListener('wheel', onWheel, { passive: false });
      stage.addEventListener('dblclick', onDblClick);
      stage.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      // 这些监听挂在常驻的 stage / window 上，关闭时必须摘掉，
      // 否则每开一次 mermaid 灯箱就多一层（N 次后每次 mousemove 跑 N 份）
      activeCleanup = function () {
        stage.removeEventListener('wheel', onWheel);
        stage.removeEventListener('dblclick', onDblClick);
        stage.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        scale = 1; tx = 0; ty = 0;
      };
      apply();
    }

    // 关闭按钮
    if (closeBtn) closeBtn.addEventListener('click', close);

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!(t instanceof Element)) return;

      // 灯箱开着时：点遮罩/图注/关闭按钮退出（不拦截图表内部交互）
      if (overlay.classList.contains('open')) {
        if (t === overlay || t === caption || t === closeBtn) { e.preventDefault(); close(); }
        return;
      }

      if (!t.closest('.post-content')) return;

      // mermaid 图
      var mermaidPre = t.closest('pre.mermaid');
      if (mermaidPre) {
        var svg = mermaidPre.querySelector('svg');
        if (svg) { e.preventDefault(); svgLb(svg); }
        return;
      }

      // 普通图片
      if (t.tagName === 'IMG') {
        if (t.closest('a')) return;
        e.preventDefault();
        imageLb(t);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (!overlay.classList.contains('open')) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('pre.mermaid.mermaid-rendered')) {
          var svg = e.target.querySelector('svg');
          if (svg) { e.preventDefault(); svgLb(svg); }
        }
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      // 灯箱内可聚焦元素只有关闭按钮：Tab 不能跑到遮罩后的页头上
      if (e.key === 'Tab') {
        e.preventDefault();
        if (closeBtn) closeBtn.focus();
      }
    });
  })();

  // ---------- search ----------
  (function () {
    var overlay = document.getElementById('search-overlay');
    var input = document.getElementById('search-input');
    var results = document.getElementById('search-results');
    var empty = document.getElementById('search-empty');
    var closeBtn = document.getElementById('search-close');
    var clearBtn = document.getElementById('search-clear');
    var toggles = document.querySelectorAll('.search-toggle');
    if (!overlay || !input || !results || !empty) return;

    var INDEX_URL = overlay.getAttribute('data-search-url');
    var tagAliases = new Map();
    try {
      Object.entries(JSON.parse(overlay.getAttribute('data-tag-aliases') || '{}')).forEach(function (entry) {
        tagAliases.set(entry[0].toLowerCase(), entry[1].toLowerCase());
      });
    } catch (e) {}
    var indexCache = null;
    var indexLoading = false;
    var indexFailed = false;
    var lastFocus = null;
    var status = document.getElementById('search-status');

    function decodeEntities(s) {
      return String(s == null ? '' : s)
        .replace(/&#(x[0-9a-f]+|\d+);/gi, function (match, value) {
          var cp = value[0].toLowerCase() === 'x' ? parseInt(value.slice(1), 16) : Number(value);
          return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : match;
        })
        .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
    }
    function plainText(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

    function loadIndex() {
      if (indexCache) return Promise.resolve(indexCache);
      indexLoading = true;
      indexFailed = false;
      return fetch(INDEX_URL).then(function (r) {
        if (!r.ok) throw new Error('fetch failed: ' + r.status);
        return r.text();
      }).then(function (text) {
        var doc = new DOMParser().parseFromString(text, 'text/xml');
        if (doc.querySelector('parsererror')) throw new Error('parse failed');
        var posts = [];
        doc.querySelectorAll('entry').forEach(function (entry) {
          var t = entry.querySelector('title'), u = entry.querySelector('url'), c = entry.querySelector('content');
          if (!t || !u) return;
          var labels = Array.from(entry.querySelectorAll('categories > category, tags > tag')).map(function (node) {
            return { text: plainText(node.textContent), tag: node.tagName.toLowerCase() === 'tag' };
          });
          posts.push({ title: t.textContent, url: u.textContent, text: plainText(decodeEntities(c ? c.textContent : '')), labels: labels });
        });
        indexLoading = false;
        indexCache = posts;
        return posts;
      });
    }

    function queryTerms(q) {
      return Array.from(new Set(q.toLowerCase().trim().split(/\s+/).filter(Boolean)));
    }
    function appendHighlight(el, text, terms) {
      var pattern = terms.slice().sort(function (a, b) { return b.length - a.length; }).map(function (w) {
        return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('|');
      if (!pattern) { el.textContent = text; return; }
      var re = new RegExp(pattern, 'gi'), from = 0, match;
      while ((match = re.exec(text))) {
        el.appendChild(document.createTextNode(text.slice(from, match.index)));
        var mark = document.createElement('mark');
        mark.textContent = match[0];
        el.appendChild(mark);
        from = re.lastIndex;
      }
      el.appendChild(document.createTextNode(text.slice(from)));
    }
    function snippet(text, terms) {
      var lower = text.toLowerCase();
      var hits = terms.map(function (word) { return { index: lower.indexOf(word), length: word.length }; })
        .filter(function (hit) { return hit.index >= 0; }).sort(function (a, b) { return a.index - b.index; });
      if (!hits.length) return text.slice(0, 105) + (text.length > 105 ? '…' : '');
      var hit = hits[0], start = Math.max(0, hit.index - 33), end = Math.min(text.length, hit.index + hit.length + 55);
      return (start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
    }
    function search(posts, terms) {
      var scored = [];
      posts.forEach(function (p) {
        var title = p.title.toLowerCase(), body = p.text.toLowerCase(), score = 0;
        var labelTexts = p.labels.map(function (l) { return l.text.toLowerCase(); });
        if (!terms.every(function (w) {
          var titleHit = title.includes(w), bodyHit = body.includes(w);
          var exact = labelTexts.includes(w), labelHit = labelTexts.some(function (label) { return label.includes(w); });
          var aliasHit = tagAliases.has(w) && p.labels.some(function (l) { return l.tag && l.text.toLowerCase() === tagAliases.get(w); });
          score += (titleHit ? 6 : 0) + (exact ? 5 : labelHit ? 3 : aliasHit ? 2 : 0) + (bodyHit ? 1 : 0);
          return titleHit || labelHit || aliasHit || bodyHit;
        })) return;
        scored.push({ post: p, score: score });
      });
      scored.sort(function (a, b) { return b.score - a.score; });
      return scored.map(function (item) { return item.post; });
    }

    function render(q) {
      var terms = queryTerms(q);
      results.replaceChildren();
      if (status) status.textContent = '';
      empty.hidden = false;
      if (indexLoading) { empty.textContent = '索引加载中…'; return; }
      if (indexFailed) { empty.textContent = '搜索索引加载失败，请关闭后重试'; return; }
      if (!terms.length) { empty.hidden = true; return; }
      var currentItems = indexCache ? search(indexCache, terms) : [];
      if (!currentItems.length) {
        empty.textContent = '没有找到与 “' + q.trim() + '” 相关的文章';
        return;
      }
      empty.hidden = true;
      if (status) status.textContent = '找到 ' + currentItems.length + ' 篇文章';
      var frag = document.createDocumentFragment();
      currentItems.forEach(function (p) {
        var a = document.createElement('a');
        a.className = 'search-result';
        a.href = p.url;
        var title = document.createElement('div');
        title.className = 'search-result-title';
        appendHighlight(title, p.title, terms);
        var snip = document.createElement('div');
        snip.className = 'search-result-snippet';
        appendHighlight(snip, snippet(p.text, terms), terms);
        a.appendChild(title);
        a.appendChild(snip);
        var matchingLabels = p.labels.filter(function (l) {
          var label = l.text.toLowerCase();
          return terms.some(function (w) { return label.includes(w) || (l.tag && tagAliases.get(w) === label); });
        });
        if (matchingLabels.length) {
          var meta = document.createElement('div');
          meta.className = 'search-result-meta';
          appendHighlight(meta, matchingLabels.map(function (l) { return (l.tag ? '#' : '') + l.text; }).join(' · '), terms.concat(terms.map(function (w) { return tagAliases.get(w); }).filter(Boolean)));
          a.appendChild(meta);
        }
        frag.appendChild(a);
      });
      results.appendChild(frag);
    }

    var timer = null;
    function scheduleRender() {
      if (clearBtn) clearBtn.hidden = !input.value;
      clearTimeout(timer);
      timer = setTimeout(function () { render(input.value); }, 110);
    }
    input.addEventListener('input', function (e) { if (!e.isComposing) scheduleRender(); });
    input.addEventListener('compositionend', scheduleRender);
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        clearTimeout(timer);
        input.value = '';
        clearBtn.hidden = true;
        render('');
        input.focus();
      });
    }

    function openSearch() {
      // 灯箱开着时不再叠一层搜索（两个遮罩都会锁 body overflow，Esc 也只能关掉一层）
      var lightbox = document.getElementById('lightbox');
      if (lightbox && lightbox.classList.contains('open')) return;
      lastFocus = document.activeElement;
      if (!lastFocus || lastFocus === document.body || lastFocus === document.documentElement) {
        lastFocus = document.querySelector('.search-toggle');
      }
      overlay.classList.add('open');
      overlay.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      input.focus();
      if (!indexCache && !indexLoading) {
        loadIndex().then(function () { if (overlay.classList.contains('open')) render(input.value); })
          .catch(function () { indexLoading = false; indexFailed = true; if (overlay.classList.contains('open')) render(input.value); });
      }
      render(input.value);
    }
    function closeSearch(restoreFocus) {
      var wasOpen = overlay.classList.contains('open');
      overlay.classList.remove('open');
      overlay.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      clearTimeout(timer);
      input.value = ''; results.replaceChildren(); empty.hidden = true;
      if (status) status.textContent = '';
      if (clearBtn) clearBtn.hidden = true;
      // 只在用户主动关闭时把焦点还给触发按钮；SPA 切页（点搜索结果）后不要抢焦点
      if (wasOpen && restoreFocus !== false && lastFocus && lastFocus.isConnected && lastFocus.focus) lastFocus.focus();
      lastFocus = null;
    }
    toggles.forEach(function (b) { b.addEventListener('click', function () {
      overlay.classList.contains('open') ? closeSearch(false) : openSearch();
    }); });
    closeBtn.addEventListener('click', function () { closeSearch(true); });
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) closeSearch(true); });
    // 点击搜索结果会被 SPA 路由接走（无整页刷新）：必须在这里关闭遮罩，
    // 否则遮罩会盖住刚打开的文章，且 body 的 overflow:hidden 一直留着
    document.addEventListener('mono:routechange', function () { closeSearch(false); });

    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        overlay.classList.contains('open') ? closeSearch(true) : openSearch();
        return;
      }
      var isOpen = overlay.classList.contains('open');
      if (e.key === 'Escape' && isOpen) { e.preventDefault(); closeSearch(true); return; }
      // 焦点陷阱：Tab 在输入框 / 清空 / Esc / 结果链接之间循环，不会跑到遮罩后的页头
      if (e.key === 'Tab' && isOpen) {
        var nodes = overlay.querySelectorAll('input, button, a[href]');
        var focusables = Array.prototype.filter.call(nodes, function (el) { return el.getClientRects().length > 0; });
        if (focusables.length) {
          var first = focusables[0], last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
        return;
      }
      if (!isOpen || e.isComposing || e.keyCode === 229) return;
      var items = Array.from(results.querySelectorAll('.search-result'));
      var selected = items.indexOf(document.activeElement);
      if (!items.length || (selected < 0 && input !== document.activeElement)) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.key === 'ArrowUp' && selected === 0) { input.focus(); return; }
        var next = e.key === 'ArrowDown' ? Math.min(selected + 1, items.length - 1) : selected < 0 ? items.length - 1 : selected - 1;
        items[next].focus({ preventScroll: true });
        items[next].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && document.activeElement === input) {
        e.preventDefault();
        // Flush a pending debounced input before activating the first result.
        clearTimeout(timer);
        render(input.value);
        var first = results.querySelector('.search-result');
        if (first) first.click();
      }
    });
  })();

  // ---------- 导航显隐（仅博客区）----------
  // 导航只在 /blog* 显示；其余页面只有 logo 回首页 + 搜索/主题。
  // routechange 事件带 detail.url，用当前路由确定选中栏目。
  function applyNavVisibility(ev) {
    var raw = (ev && ev.detail && ev.detail.url) || location.href;
    var path;
    try { path = new URL(raw, location.href).pathname; } catch (e) { path = location.pathname; }
    var isBlog = path === '/blog' || path.indexOf('/blog/') === 0;
    var links = document.querySelectorAll('.nav-link');
    var current = null;
    var currentLen = -1;
    links.forEach(function (a) {
      a.style.display = isBlog ? '' : 'none';
      a.removeAttribute('aria-current');
      if (!isBlog) return;
      var hrefPath = '/';
      try { hrefPath = new URL(a.getAttribute('href'), location.href).pathname; } catch (e) {}
      // 取前缀最长的可见链接作为当前栏目（文章页归到「博客」，标签/分类详情归到对应栏目）
      var matches = path.replace(/\/$/, '') === hrefPath.replace(/\/$/, '') || (hrefPath !== '/' && path.indexOf(hrefPath) === 0);
      if (matches && hrefPath.length > currentLen) { current = a; currentLen = hrefPath.length; }
    });
    if (current) current.setAttribute('aria-current', 'page');

    var menu = document.querySelector('.nav-toggle');
    if (menu) menu.hidden = !isBlog;
  }
  applyNavVisibility();
  document.addEventListener('mono:routechange', applyNavVisibility);

  // ---------- SPA router ----------
  // Keep the old content visible while fetching. A shared request lifecycle
  // covers links and history navigation; only the latest request can commit.
  (function () {
    var mainEl = document.getElementById('main-content');
    if (!mainEl) return;

    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var currentRoute = location.pathname + location.search;
    var currentHash = location.hash;
    var scrollMemo = Object.create(null);
    var requestId = 0, controller = null, animationTimer = null;
    var routeScripts = [];
    var managedHead = [
      'link[rel="canonical"]', 'link[rel="prev"]', 'link[rel="next"]',
      'meta[name="description"]', 'meta[name="keywords"]', 'meta[name="robots"]',
      'meta[property^="og:"]', 'meta[property^="article:"]',
      'meta[name^="twitter:"]', 'meta[property^="twitter:"]',
      'script[type="application/ld+json"]'
    ].join(',');

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    function scrollKey(route, hash) { return route + (hash || ''); }
    function rememberScroll() { scrollMemo[scrollKey(currentRoute, currentHash)] = window.scrollY; }
    window.addEventListener('scroll', function () {
      if (location.pathname + location.search === currentRoute && location.hash === currentHash) rememberScroll();
    }, { passive: true });

    function stopPending() {
      requestId++;
      if (controller) controller.abort();
      controller = null;
      mainEl.removeAttribute('aria-busy');
    }

    function playPageEntry(animate) {
      clearTimeout(animationTimer);
      mainEl.classList.remove('page-in');
      if (!animate || reduce.matches) return;
      // Animate only the new reading surfaces, not main itself: it contains a fixed mobile TOC.
      mainEl.classList.add('page-in');
      animationTimer = setTimeout(function () { mainEl.classList.remove('page-in'); }, 360);
    }
    // Direct visits use the same entry as SPA navigation, except anchor/history restores.
    var navigation = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    playPageEntry(!location.hash && (!navigation || navigation.type === 'navigate'));
    reduce.addEventListener('change', function () {
      if (reduce.matches) playPageEntry(false);
    });

    function syncHead(doc) {
      document.head.querySelectorAll(managedHead).forEach(function (node) { node.remove(); });
      doc.head.querySelectorAll(managedHead).forEach(function (node) {
        document.head.appendChild(document.importNode(node, true));
      });
      document.title = doc.title || document.title;
    }

    function scrollToPosition(y) { window.scrollTo({ top: y, behavior: 'instant' }); }
    function scrollToHash(hash, behavior) {
      if (!hash || hash.length < 2) return false;
      var id = hash.slice(1);
      try { id = decodeURIComponent(id); } catch (e) {}
      var el = document.getElementById(id);
      if (!el) return false;
      el.scrollIntoView({ block: 'start', behavior: behavior || 'instant' });
      return true;
    }

    function applyHtml(doc, newMain, url, opts) {
      if (opts.push !== false) history.pushState(null, '', url.href);
      else if (location.href !== url.href) history.replaceState(history.state, '', url.href);
      var isHome = (url.pathname === '/' || url.pathname === '/index.html');
      // Remove executed route-specific scripts before adding the new article.
      routeScripts.forEach(function (node) { node.remove(); });
      routeScripts = [];
      mainEl.innerHTML = newMain.innerHTML;
      currentRoute = url.pathname + url.search;
      currentHash = url.hash;
      document.body.style.overflow = '';
      document.body.toggleAttribute('data-noheader', isHome);
      syncHead(doc);
      var announcer = document.getElementById('route-announcer');
      if (announcer) announcer.textContent = document.title;

      // DOMParser does not execute scripts. Preserve authored inline/route scripts;
      // globally initialized modules (including TOC) listen to routechange instead.
      newMain.querySelectorAll('script').forEach(function (source) {
        var ns = document.createElement('script');
        Array.from(source.attributes).forEach(function (attr) { ns.setAttribute(attr.name, attr.value); });
        if (source.hasAttribute('src')) {
          ns.src = new URL(source.getAttribute('src'), url).href;
          ns.async = false;
        } else ns.textContent = source.textContent;
        document.body.appendChild(ns);
        routeScripts.push(ns);
      });

      document.dispatchEvent(new CustomEvent('mono:routechange', { detail: { url: url.href, isHome: isHome } }));
      mainEl.focus({ preventScroll: true });
      var memo = scrollMemo[scrollKey(currentRoute, currentHash)];
      if (opts.push === false && typeof memo === 'number') scrollToPosition(memo);
      else if (!scrollToHash(url.hash)) scrollToPosition(0);
      rememberScroll();
      playPageEntry(opts.push !== false && !url.hash);
    }

    function navigateTo(url, opts) {
      opts = opts || {};
      stopPending();
      var id = requestId;
      controller = new AbortController();
      mainEl.setAttribute('aria-busy', 'true');
      fetch(url.href, { credentials: 'same-origin', signal: controller.signal })
        .then(function (response) {
          if (!response.ok || !/text\/html/i.test(response.headers.get('content-type') || '')) throw new Error('not an HTML page');
          var finalUrl = new URL(response.url || url.href);
          if (finalUrl.origin !== location.origin) throw new Error('unexpected redirect');
          finalUrl.hash = url.hash;
          return response.text().then(function (html) { return { html: html, url: finalUrl }; });
        })
        .then(function (result) {
          if (id !== requestId) return;
          var doc = new DOMParser().parseFromString(result.html, 'text/html');
          var newMain = doc.querySelector('#main-content');
          if (!newMain) throw new Error('missing main');
          applyHtml(doc, newMain, result.url, opts);
          controller = null;
          mainEl.removeAttribute('aria-busy');
        })
        .catch(function () {
          if (id !== requestId) return;
          controller = null;
          mainEl.removeAttribute('aria-busy');
          if (opts.push === false) location.reload();
          else location.assign(url.href);
        });
    }

    // Non-HTML assets, external links, downloads, and modified clicks stay native.
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button !== undefined && e.button !== 0)) return;
      var a = e.target instanceof Element ? e.target.closest('a') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      var href = a.getAttribute('href');
      if (!href) return;
      var url;
      try { url = new URL(a.href, location.href); } catch (err) { return; }
      if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
      var lastSegment = url.pathname.split('/').pop();
      if (lastSegment.indexOf('.') >= 0 && !/\.html?$/i.test(lastSegment)) return;
      var sameRoute = url.pathname + url.search === location.pathname + location.search;
      if (sameRoute && url.pathname + url.search === currentRoute) {
        rememberScroll();
        stopPending();
        if (url.hash) return; // native anchors, including copyable heading links
        e.preventDefault();
        if (location.hash) {
          history.pushState(null, '', url.href);
          currentHash = '';
        }
        window.scrollTo({ top: 0, behavior: reduce.matches ? 'instant' : 'smooth' });
        return;
      }
      rememberScroll();
      e.preventDefault();
      navigateTo(url);
    }, true);

    window.addEventListener('hashchange', function () {
      if (location.pathname + location.search === currentRoute) currentHash = location.hash;
    });
    window.addEventListener('popstate', function () {
      var url = new URL(location.href);
      if (url.pathname + url.search === currentRoute) {
        stopPending();
        currentHash = url.hash;
        var memo = scrollMemo[scrollKey(currentRoute, currentHash)];
        if (typeof memo === 'number') scrollToPosition(memo);
        else if (!scrollToHash(currentHash)) scrollToPosition(0);
        return;
      }
      navigateTo(url, { push: false });
    });
  })();

})();
