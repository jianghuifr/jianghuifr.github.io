// Content-derived cache keys: identical bytes retain the same URL across builds.
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

hexo.extend.helper.register('mono_asset', function (asset) {
  var file = path.join(hexo.theme_dir, 'source', asset.replace(/^\/+/, ''));
  var hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
  return this.url_for(asset + '?v=' + hash);
});
