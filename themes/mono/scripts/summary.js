// Plain-text summaries shared by article lists and document metadata.
'use strict';

function decode(value) {
  var entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, function (all, entity) {
    if (entity[0] !== '#') return entities[entity.toLowerCase()] || all;
    var cp = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : all;
  });
}

function plain(value) {
  return decode(String(value || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

function prose(value) {
  return String(value || '')
    .replace(/<(style|script|pre|table|figure|h[1-6])\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<img\b[^>]*>/gi, ' ');
}

function truncate(text, limit) {
  var chars = Array.from(text);
  if (chars.length <= limit) return text;
  var cut = limit;
  // Prefer a sentence boundary, then punctuation or a word boundary.
  for (var i = limit - 1; i >= limit * 0.55; i--) {
    if (/[。！？.!?]/.test(chars[i]) && (chars[i] !== '.' || /\s/.test(chars[i + 1] || ''))) {
      return chars.slice(0, i + 1).join('');
    }
  }
  for (var j = limit - 1; j >= limit * 0.65; j--) {
    if (/[，、；;：:,\s]/.test(chars[j])) { cut = j; break; }
  }
  // If the cutoff lands inside a long ASCII token, avoid leaving a partial identifier.
  while (cut > limit * 0.5 && /[\w-]/.test(chars[cut - 1] || '') && /[\w-]/.test(chars[cut] || '')) cut--;
  return chars.slice(0, cut).join('').replace(/[，、；;：:,\s]+$/, '') + '…';
}

hexo.extend.helper.register('mono_summary', function (post, limit) {
  var explicit = plain(post.description || prose(post.excerpt));
  if (explicit) return truncate(explicit, limit);
  var content = prose(post.content);
  // Use the first meaningful prose paragraph, not text flattened across different sections.
  var match;
  var paragraphs = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  while ((match = paragraphs.exec(content))) {
    var text = plain(match[1]);
    if (text) return truncate(text, limit);
  }
  return truncate(plain(content.replace(/<\/(li|div|ul|ol|blockquote)>/gi, ' ')), limit);
});
