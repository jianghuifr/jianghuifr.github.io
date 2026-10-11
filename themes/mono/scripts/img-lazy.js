// Add loading hints and intrinsic dimensions before the browser sees the HTML.
'use strict';
var fs = require('fs');
var path = require('path');

function sizeOf(file) {
  try {
    var b = fs.readFileSync(file);
    // PNG IHDR
    if (b.length >= 24 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      return [b.readUInt32BE(16), b.readUInt32BE(20)];
    }
    // WebP: extended, lossless, and lossy bitstream headers.
    if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      var type = b.toString('ascii', 12, 16);
      if (type === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
      if (type === 'VP8L' && b[20] === 0x2f) {
        var bits = b.readUInt32LE(21);
        return [1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)];
      }
      if (type === 'VP8 ' && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
        return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
      }
    }
    // JPEG: find the start-of-frame segment rather than guessing dimensions.
    if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
      var offset = 2;
      while (offset + 4 < b.length && b[offset] === 0xff) {
        while (b[offset] === 0xff) offset++;
        var marker = b[offset++];
        if (marker === 0xda || marker === 0xd9 || offset + 2 > b.length) break;
        var len = b.readUInt16BE(offset);
        if (len < 2 || offset + len > b.length) break;
        if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && len >= 7) {
          return [b.readUInt16BE(offset + 5), b.readUInt16BE(offset + 3)];
        }
        offset += len;
      }
    }
  } catch (e) { /* unsupported or unavailable file: keep original HTML */ }
  return null;
}

hexo.extend.filter.register('after_render:html', function (str) {
  return str.replace(/<img\b([^>]*?)>/gi, function (match, attrs) {
    var src = attrs.match(/\s+src\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    var url = src && (src[1] || src[2]);
    if (!url || /\.svg(?:[?#]|$)/i.test(url)) return match;
    var extra = '';
    if (!/\sdata-no-lazy(?:\s|=|$)/i.test(attrs) && !/\sloading\s*=/i.test(attrs)) extra += ' loading="lazy"';
    if (!/\sdecoding\s*=/i.test(attrs)) extra += ' decoding="async"';

    // Only read local source/images files. Never access network or arbitrary paths.
    if (url.startsWith('/images/') && !/\s(?:width|height)\s*=/i.test(attrs)) {
      try {
        var dir = path.resolve(hexo.source_dir, 'images');
        var file = path.resolve(dir, decodeURIComponent(url.split(/[?#]/)[0].slice('/images/'.length)));
        if (file.startsWith(dir + path.sep)) {
          var size = sizeOf(file);
          if (size && size.every(function (v) { return v > 0; })) extra += ' width="' + size[0] + '" height="' + size[1] + '"';
        }
      } catch (e) {}
    }
    return '<img' + extra + attrs + '>';
  });
});
