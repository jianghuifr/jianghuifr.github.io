// Preserve retired tag URLs without adding another term to the tag cloud or sitemap.
'use strict';
var fs = require('fs');
var path = require('path');

function readAliases() {
  return JSON.parse(fs.readFileSync(path.join(hexo.theme_dir, 'tag-aliases.json'), 'utf8'));
}

hexo.extend.helper.register('mono_tag_alias_data', function () {
  return JSON.stringify(readAliases());
});

hexo.extend.generator.register('tag_aliases', function (locals) {
  var aliases = readAliases();
  var base = String(hexo.config.url).replace(/\/+$/, '');
  var tagDir = String(hexo.config.tag_dir).replace(/^\/+|\/+$/g, '');
  function escape(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  return Object.keys(aliases).map(function (oldName) {
    var target = locals.tags.findOne({ name: aliases[oldName] });
    if (locals.tags.findOne({ name: oldName }) || !target || !target.path) {
      throw new Error('Invalid retired tag mapping: ' + oldName + ' → ' + aliases[oldName]);
    }
    var route = encodeURI('/' + target.path.replace(/^\/+/, '').replace(/index\.html$/, ''));
    var url = escape(base + route);
    var redirect = escape(route);
    return {
      path: tagDir + '/' + oldName + '/index.html',
      data: '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<meta name="robots" content="noindex">' +
        '<link rel="canonical" href="' + url + '">' +
        '<meta http-equiv="refresh" content="0; url=' + redirect + '">' +
        '<title>标签已合并：' + escape(aliases[oldName]) + '</title></head>' +
        '<body><p>标签已合并至 <a href="' + redirect + '">' + escape(aliases[oldName]) + '</a>。</p></body></html>\n'
    };
  });
});
