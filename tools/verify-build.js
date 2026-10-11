// Check the generated site without external requests or new dependencies.
// CI runs this before uploading the GitHub Pages artifact.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '../public');
const origin = 'https://jianghuifr.github.io';
const errors = [];
const pages = new Map();
const assets = new Map();
const aliases = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../themes/mono/tag-aliases.json'), 'utf8'));
const aliasRoutes = new Map(Object.entries(aliases).map(([old, target]) => ['/blog/tags/' + old + '/', '/blog/tags/' + target + '/']));
const expectedAssets = ['/css/theme.css', '/js/app.js', '/js/code.js', '/js/toc-spy.js'];
const ensure = (condition, label) => { if (!condition) errors.push(label); };

function decode(value) {
  return String(value || '').replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (m, e) => {
    if (e[0] !== '#') return ({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'})[e.toLowerCase()] || m;
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
}

function attributes(tag) {
  const obj = {};
  for (const m of tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    obj[m[1].toLowerCase()] = decode(m[2] ?? m[3]);
  }
  return obj;
}

function readFiles(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) readFiles(file);
    else if (file.endsWith('.html')) {
      const relative = path.relative(root, file).split(path.sep).join('/');
      const route = '/' + relative.replace(/index\.html$/, '');
      const html = fs.readFileSync(file, 'utf8');
      // Inspect generated attributes, excluding raw script contents and comments.
      const tags = Array.from(html.replace(/<!--[\s\S]*?-->/g, '').replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1</script>').matchAll(/<([a-z][\w:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi),
        m => ({tag: m[1].toLowerCase(), a: attributes(m[0])}));
      const ids = tags.map(t => t.a.id).filter(Boolean);
      ensure(ids.length === new Set(ids).size, route + ': duplicate HTML id');
      const canonical = tags.filter(t => t.tag === 'link' && t.a.rel === 'canonical');
      if (aliasRoutes.has(route)) {
        const target = new URL(aliasRoutes.get(route), origin).href;
        const refresh = tags.filter(t => t.tag === 'meta' && t.a['http-equiv'] === 'refresh');
        const robots = tags.filter(t => t.tag === 'meta' && t.a.name === 'robots');
        ensure(canonical.length === 1 && canonical[0].a.href === target, route + ': invalid redirect canonical');
        ensure(refresh.length === 1 && refresh[0].a.content === '0; url=' + new URL(target).pathname, route + ': invalid redirect refresh');
        ensure(robots.length === 1 && robots[0].a.content === 'noindex', route + ': redirect must be noindex');
        ensure(tags.some(t => t.tag === 'a' && t.a.href === new URL(target).pathname), route + ': missing redirect fallback link');
        ensure(!aliasRoutes.has(aliasRoutes.get(route)), route + ': redirect chain');
        pages.set(file, {route, ids: new Set(ids), tags, post: false, alias: true});
        continue;
      }
      ensure(canonical.length === 1 && new URL(canonical[0].a.href).pathname === new URL(route, origin).pathname,
        route + ': missing or incorrect canonical link');
      const og = tags.filter(t => t.tag === 'meta' && t.a.property === 'og:url');
      ensure(og.length === 1 && canonical.length === 1 && og[0].a.content === canonical[0].a.href, route + ': OG URL mismatch');
      const desc = tags.filter(t => t.tag === 'meta' && t.a.name === 'description');
      ensure(desc.length === 1 && !!desc[0].a.content, route + ': missing description');
      ensure(tags.filter(t => t.tag === 'main' && t.a.id === 'main-content').length === 1, route + ': missing main region');
      const themeButtons = tags.filter(t => t.tag === 'button' && (t.a.class || '').split(/\s+/).includes('theme-toggle'));
      ensure(themeButtons.length === 2 && themeButtons.every(t => t.a.type === 'button' && t.a['aria-label'] && !t.a['aria-expanded'] && !t.a['aria-controls']), route + ': expected direct theme cycle buttons');
      ensure(!tags.some(t => 'data-theme-choice' in t.a || (t.a.class || '').split(/\s+/).includes('theme-options')), route + ': obsolete theme menu');
      const searchOverlay = tags.find(t => t.a.id === 'search-overlay');
      try {
        ensure(!!searchOverlay && JSON.stringify(JSON.parse(searchOverlay.a['data-tag-aliases'])) === JSON.stringify(aliases), route + ': missing search alias map');
      } catch (e) { errors.push(route + ': invalid search alias map'); }
      const post = /^\/blog\/\d{4}\/\d{2}\/\d{2}\//.test(route);
      const jsonld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
      ensure(jsonld.length === (post ? 1 : 0), route + ': unexpected article JSON-LD');
      if (post && jsonld.length) {
        try { ensure(JSON.parse(jsonld[0][1])['@graph'][0].mainEntityOfPage === canonical[0].a.href, route + ': JSON-LD canonical mismatch'); }
        catch (e) { errors.push(route + ': invalid JSON-LD'); }
      }
      if (/^\/blog\/(categories|tags)\/[^/]+\//.test(route)) {
        ensure(tags.some(t => t.tag === 'header' && t.a.class === 'collection-header'), route + ': missing collection context');
      }
      for (const asset of expectedAssets) {
        const reference = tags.filter(t => (t.a.src || t.a.href || '').startsWith(asset + '?v='));
        if (!assets.has(asset)) {
          const bytes = fs.readFileSync(path.join(root, asset));
          assets.set(asset, crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12));
        }
        ensure(reference.length === 1 && (reference[0].a.src || reference[0].a.href) === asset + '?v=' + assets.get(asset),
          route + ': incorrect content hash for ' + asset);
      }
      ensure(!/\b(?:echarts|giscus|waline)\b/.test(tags.map(t => t.a.class || '').join(' ')), route + ': unused chart/comment feature');
      pages.set(file, {route, ids: new Set(ids), tags, post});
    }
  }
}

function localFile(url) {
  let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  return fs.existsSync(file) && fs.statSync(file).isFile() ? file : null;
}

function checkURL(value, route, checkAnchor = true) {
  try {
    const url = new URL(value, origin + route);
    if (url.origin !== origin) return;
    const file = localFile(url);
    ensure(!!file, route + ': broken local URL ' + value);
    if (file && checkAnchor && url.hash && pages.has(file)) {
      ensure(pages.get(file).ids.has(decodeURIComponent(url.hash.slice(1))), route + ': broken anchor ' + value);
    }
    return file;
  } catch (e) { errors.push(route + ': invalid URL ' + value); }
}

try {
  readFiles(root);
  for (const {route, tags} of pages.values()) {
    for (const {tag, a} of tags) {
      const ref = tag === 'a' || tag === 'link' ? a.href : tag === 'script' || tag === 'img' ? a.src : null;
      if (ref) checkURL(ref, route);
      if (tag === 'img' && /^\/images\/[^?#]+\.(?:png|webp|jpe?g)(?:[?#]|$)/i.test(a.src || '')) {
        ensure(+a.width > 0 && +a.height > 0, route + ': missing intrinsic dimensions ' + a.src);
      }
    }
  }
  for (const [route, target] of aliasRoutes) {
    const alias = checkURL(route, '/');
    const destination = checkURL(target, '/');
    ensure(!!alias && !!pages.get(alias)?.alias, route + ': missing alias page');
    ensure(!!destination && !pages.get(destination)?.alias, route + ': missing active tag destination');
  }
  const postCount = [...pages.values()].filter(p => p.post).length;
  const xml = name => fs.readFileSync(path.join(root, name + '.xml'), 'utf8');
  const urls = (text, tag) => [...text.matchAll(new RegExp('<' + tag + '>([^<]+)</' + tag + '>', 'g'))].map(m => decode(m[1]));
  const sitemap = urls(xml('sitemap'), 'loc');
  const search = urls(xml('search'), 'url');
  const atom = urls(xml('atom'), 'id').slice(1);
  ensure(pages.size > 0 && postCount > 0, 'no generated pages or posts');
  ensure(new Set(sitemap).size === sitemap.length && sitemap.length <= pages.size - 1, 'sitemap page count/duplicates (404 excluded)');
  for (const route of ['/', '/blog/', '/blog/categories/', '/blog/tags/']) {
    ensure(sitemap.includes(origin + route), 'sitemap missing core route ' + route);
  }
  ensure(!sitemap.some(u => u.endsWith('/404.html')), '404 in sitemap');
  ensure(!sitemap.some(u => aliasRoutes.has(decodeURIComponent(new URL(u).pathname))), 'retired tags in sitemap');
  ensure(search.length === postCount && new Set(search).size === postCount, 'search index count/duplicates');
  ensure(atom.length === Math.min(20, postCount) && new Set(atom).size === atom.length, 'Atom feed count/duplicates');
  for (const url of [...sitemap, ...search, ...atom]) checkURL(url, '/');
  ensure(!fs.existsSync(path.join(root, 'album')), 'album pages still generated');
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log('Verified ' + pages.size + ' pages (' + aliasRoutes.size + ' retired tag redirects), ' + postCount + ' posts, local links/anchors, metadata, asset hashes, images, sitemap, search and Atom.');
} catch (e) {
  console.error(e.stack || e);
  process.exitCode = 1;
}
