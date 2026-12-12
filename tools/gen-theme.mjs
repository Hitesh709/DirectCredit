import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || '.');
const skip = new Set(['titan-inspired-theme.css', 'theme-premium.css']);
const files = fs.readdirSync(dir).filter(f => f.endsWith('.css') && !skip.has(f));

function lum(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  if (h.length !== 6) return null;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return { L: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, chroma: Math.max(r, g, b) - Math.min(r, g, b) };
}

// Walk CSS, skipping @media/@supports blocks (their base rules handle it) and keyframes/font-face
function rules(css) {
  const out = [];
  let i = 0, buf = '', depth = 0, sel = '', stack = [];
  while (i < css.length) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? css.length : e + 2; continue; }
    if (c === '{') {
      stack.push(sel.trim());
      sel = '';
      depth++;
      i++;
      continue;
    }
    if (c === '}') {
      stack.pop();
      depth--;
      sel = '';
      buf = '';
      i++;
      continue;
    }
    if (depth === 0) { sel += c; i++; continue; }
    // inside a block
    if (c === ';') { buf += c; i++; continue; }
    // collect declaration value
    buf += c; i++;
    // detect end of a declaration is ';' or '}' handled above
  }
  return out;
}

// Simpler tokenizer: parse into (prelude, body) pairs at depth 1 only
function parse(css) {
  const items = [];
  const n = css.length;
  let i = 0, prelude = '';
  const readBlock = (start) => {
    let depth = 1, j = start;
    while (j < n && depth > 0) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      if (depth === 0) break;
      j++;
    }
    return { body: css.slice(start, j), end: j + 1 };
  };
  while (i < n) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '{') {
      const { body, end } = readBlock(i + 1);
      items.push({ prelude: prelude.trim(), body });
      prelude = ''; i = end; continue;
    }
    if (c === '}') { prelude = ''; i++; continue; }
    prelude += c; i++;
  }
  return items;
}

const bag = { surface: new Map(), text: new Map(), border: new Map() };
const add = (map, sel) => { if (!sel) return; map.set(sel, (map.get(sel) || 0) + 1); };

function isLightBg(v) {
  const hexes = [...v.matchAll(/#([0-9a-fA-F]{3,8})\b/g)].map(m => m[1]);
  let light = false;
  for (const h of hexes) {
    const r = lum('#' + h);
    if (r && r.L > 0.80 && r.chroma < 45) light = true;
  }
  if (/\bwhite\b/i.test(v)) light = true;
  if (/rgba?\(\s*2[0-5][0-9]\s*,\s*2[0-5][0-9]\s*,\s*2[0-5][0-9]/.test(v)) light = true;
  if (/var\(--(dc-surface|fp-surface|dc-canvas|fp-bg|surface|card|panel|bg)\)/.test(v)) light = true;
  return light;
}

function isDarkText(v) {
  const m = v.match(/#([0-9a-fA-F]{3,8})\b/);
  if (!m) return false;
  const r = lum('#' + m[1]);
  return r && r.L < 0.42 && r.chroma < 42;
}

function isLightBorder(v) {
  const m = v.match(/#([0-9a-fA-F]{3,8})\b/);
  if (!m) return false;
  const r = lum('#' + m[1]);
  return r && r.L > 0.75 && r.chroma < 45;
}

for (const f of files) {
  const css = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const { prelude, body } of parse(css)) {
    if (!prelude || prelude.startsWith('@')) continue;
    const sels = prelude.split(',').map(s => s.trim()).filter(Boolean);
    for (const decl of body.split(';')) {
      const idx = decl.indexOf(':');
      if (idx < 0) continue;
      const prop = decl.slice(0, idx).trim().toLowerCase();
      const val = decl.slice(idx + 1).trim();
      if (prop === 'background' || prop === 'background-color' || prop === 'background-image') {
        if (isLightBg(val)) sels.forEach(s => add(bag.surface, s));
      } else if (prop === 'color') {
        if (isDarkText(val)) sels.forEach(s => add(bag.text, s));
      } else if (prop === 'border' || prop === 'border-color' || prop === 'border-bottom-color' || prop === 'border-top-color') {
        if (isLightBorder(val)) sels.forEach(s => add(bag.border, s));
      }
    }
  }
}

const dump = (m, label) => {
  const keys = [...m.keys()];
  console.log(`/* ${label}: ${keys.length} */`);
  return keys.join(',\n');
};

const out = {
  surface: [...bag.surface.keys()],
  text: [...bag.text.keys()],
  border: [...bag.border.keys()],
};

fs.writeFileSync(path.join(dir, 'tools', 'theme-parts.json'), JSON.stringify(out, null, 1));
console.log('surface', out.surface.length, 'text', out.text.length, 'border', out.border.length);
