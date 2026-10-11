// Mono code rendering: server-rendered syntax highlighting and lazy Mermaid.
// Mermaid uses one shared in-flight load and a generation guard across SPA routes.
(function () {
  'use strict';

  var MERMAID_CDN = 'https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js';
  var loading = null;
  var loadFailed = false;
  var generation = 0;
  var observer = null;
  var serial = 0;
  var queue = Promise.resolve();

  function mermaidThemeVars() {
    var style = getComputedStyle(document.documentElement);
    function color(name) { return style.getPropertyValue('--color-' + name).trim(); }
    return {
      dark: document.documentElement.dataset.theme === 'dark',
      background: color('bg'),
      primaryColor: color('surface'),
      primaryTextColor: color('text'),
      primaryBorderColor: color('rule'),
      lineColor: color('text-tertiary'),
      secondaryColor: color('surface-hover'),
      tertiaryColor: color('code-bg'),
      fontFamily: 'var(--font-sans)'
    };
  }

  function ensureMermaid() {
    if (window.mermaid) return Promise.resolve(window.mermaid);
    if (loading) return loading;
    loadFailed = false;
    loading = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      var timer = setTimeout(function () { fail(new Error('Mermaid CDN timeout')); }, 12000);
      function fail(error) {
        clearTimeout(timer);
        script.remove();
        loadFailed = true;
        reject(error);
      }
      script.src = MERMAID_CDN;
      script.async = true;
      script.onload = function () {
        clearTimeout(timer);
        if (window.mermaid) resolve(window.mermaid);
        else fail(new Error('Mermaid unavailable'));
      };
      script.onerror = function () { fail(new Error('Mermaid CDN unavailable')); };
      document.head.appendChild(script);
    });
    return loading;
  }

  function showFallback(pre, src, token) {
    if (!pre.isConnected || token !== generation) return;
    pre.textContent = src;
    pre.classList.add('mermaid-fallback');
    pre.classList.remove('mermaid-rendered');
    pre.removeAttribute('tabindex');
    pre.removeAttribute('aria-label');
    pre.removeAttribute('role');
    var notice = document.createElement('button');
    notice.type = 'button';
    notice.className = 'mermaid-retry';
    notice.textContent = '图表未加载，重试';
    notice.addEventListener('click', function () {
      if (!window.mermaid) loading = null;
      renderDiagram(pre, token);
    });
    pre.prepend(notice);
  }

  function renderDiagram(pre, token) {
    if (!pre.isConnected || token !== generation || pre._monoPending === token) return;
    var src = pre._monoSource;
    pre._monoPending = token;
    pre._monoRequested = true;
    pre.classList.remove('mermaid-fallback', 'mermaid-rendered');
    pre.removeAttribute('tabindex');
    pre.removeAttribute('aria-label');
    pre.removeAttribute('role');
    pre.textContent = src;
    // Mermaid configuration is global; serialize renders so a theme change
    // cannot change configuration during a previous render.
    queue = queue.catch(function () {}).then(function () {
      if (!pre.isConnected || token !== generation) return;
      return ensureMermaid().then(function (mermaid) {
        if (!pre.isConnected || token !== generation) return;
        var config = {
          startOnLoad: false,
          theme: 'base',
          themeVariables: mermaidThemeVars(),
          securityLevel: 'strict',
          fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim()
        };
        config.themeVariables.fontFamily = config.fontFamily;
        mermaid.initialize(config);
        return mermaid.render('mono-diagram-' + (++serial), src).then(function (result) {
          if (!pre.isConnected || token !== generation) return;
          pre.innerHTML = result.svg;
          if (result.bindFunctions) result.bindFunctions(pre);
          pre.setAttribute('aria-label', '查看 Mermaid 图表');
          pre.setAttribute('role', 'button');
          pre.tabIndex = 0;
          pre.classList.add('mermaid-rendered');
        });
      }).catch(function () { showFallback(pre, src, token); });
    }).finally(function () {
      if (pre._monoPending === token) delete pre._monoPending;
    });
  }

  function initMermaid() {
    var token = ++generation;
    if (observer) observer.disconnect();
    observer = null;
    var diagrams = document.querySelectorAll('main pre.mermaid');
    if (!diagrams.length) return;
    // Only request the library on diagram pages when a diagram approaches the viewport.
    if ('IntersectionObserver' in window) {
      var currentObserver = new IntersectionObserver(function (entries) {
        if (token !== generation) return;
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          currentObserver.unobserve(entry.target);
          renderDiagram(entry.target, token);
        });
      }, { rootMargin: '400px' });
      observer = currentObserver;
    }
    diagrams.forEach(function (pre) {
      if (pre._monoSource == null) pre._monoSource = pre.textContent;
      if (pre._monoRequested || !observer) renderDiagram(pre, token);
      else observer.observe(pre);
    });
  }

  new MutationObserver(initMermaid).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-theme']
  });

  // ---------- 代码复制 ----------
  function copyText(text, btn) {
    function done(ok) {
      btn.textContent = ok ? '已复制' : '复制失败';
      btn.setAttribute('aria-label', ok ? '已复制' : '复制失败');
      clearTimeout(btn._t);
      btn._t = setTimeout(function () {
        btn.textContent = '复制';
        btn.setAttribute('aria-label', '复制代码');
      }, 1600);
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }

  function initCodeCopy() {
    document.querySelectorAll('figure.highlight').forEach(function (fig) {
      if (fig.getAttribute('data-copy-ready')) return;
      var pre = fig.querySelector('td.code pre') || fig.querySelector('pre');
      if (!pre) return;
      fig.setAttribute('data-copy-ready', '1');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy';
      btn.textContent = '复制';
      btn.setAttribute('aria-label', '复制代码');
      btn.setAttribute('aria-live', 'polite');
      btn.addEventListener('click', function () { copyText(pre.textContent, btn); });
      fig.appendChild(btn);
    });
  }

  // ---------- 宽表格：小屏横向滚动，避免表格列被挤成竖排单字 ----------
  function initTables() {
    document.querySelectorAll('.post-content > table').forEach(function (table) {
      if (table.parentElement && table.parentElement.classList.contains('table-wrap')) return;
      var wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  // ---------- 统一入口：首屏 + SPA 路由 ——
  function wrapContent() {
    initMermaid();
    initCodeCopy();
    initTables();
  }

  wrapContent();
  document.addEventListener('mono:routechange', function () {
    if (loadFailed) loading = null;
    wrapContent();
  });

})();
