import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || '.');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
const CSS = '<link rel="stylesheet" href="theme-premium.css?v=1">';
const JS = '<script src="theme-premium.js?v=1"></script>';

let changed = 0;
for (const f of files) {
  const p = path.join(dir, f);
  let html = fs.readFileSync(p, 'utf8');
  const before = html;
  if (!html.includes('theme-premium.css')) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, CSS + '</head>');
    else html = CSS + html;
  }
  if (!html.includes('theme-premium.js')) {
    if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, JS + '</body>');
    else html = html + JS;
  }
  if (html !== before) {
    fs.writeFileSync(p, html, 'utf8');
    changed++;
    console.log('patched', f);
  }
}
console.log('changed', changed, 'of', files.length);
