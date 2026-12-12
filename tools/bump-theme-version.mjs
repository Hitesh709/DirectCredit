import fs from 'node:fs';

const v = process.argv[2] || '2';
let changed = 0;
for (const f of fs.readdirSync('.').filter((f) => f.endsWith('.html'))) {
  const src = fs.readFileSync(f, 'utf8');
  const out = src
    .replace(/theme-premium\.css\?v=[\w.]+/g, `theme-premium.css?v=${v}`)
    .replace(/theme-premium\.js\?v=[\w.]+/g, `theme-premium.js?v=${v}`);
  if (out !== src) {
    fs.writeFileSync(f, out, 'utf8');
    changed++;
  }
}
console.log(`bumped to v=${v} in ${changed} files`);
