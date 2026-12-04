'use strict';

// Exclude the same whole declaration lines as the original D6 audit, once per file.
function outsideRegistry(src) {
  const start = src.indexOf('const __REG = {');
  if (start < 0) return src;
  let depth = 0, end = src.indexOf('{', start);
  for (; end < src.length; end++) {
    if (src[end] === '{') depth++;
    else if (src[end] === '}' && --depth === 0) { end++; break; }
  }
  const after = src.indexOf('\n', end);
  return src.slice(0, src.lastIndexOf('\n', start) + 1) + '\n' + (after < 0 ? '' : src.slice(after + 1));
}

function deadKeys(registry, sources) {
  const bodies = sources.map(outsideRegistry);
  const missing = [];
  for (const row of registry) {
    if (row.orphan || !row.def || typeof row.def !== 'object') continue;
    for (const key of Object.keys(row.def)) {
      const literal = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const use = new RegExp('\\.' + literal + '\\b');
      if (!bodies.some(body => use.test(body))) missing.push((row.module || '?') + '.' + key + '（' + row.key + '）');
    }
  }
  return missing;
}
module.exports = { deadKeys };
