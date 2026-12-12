import fs from 'node:fs';

function scan(file) {
  const src = fs.readFileSync(file, 'utf8');
  let line = 1, col = 0, depth = 0, inS = null, esc = false, negAt = null;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\n') { line++; col = 0; continue; }
    col++;
    if (inS) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === inS) inS = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { inS = ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') { depth--; if (depth < 0 && !negAt) negAt = { line, col }; }
  }
  console.log(file, '| finalDepth:', depth, '| unterminatedString:', inS, '| firstNegativeAt:', negAt);
  return src;
}

for (const f of process.argv.slice(2)) scan(f);
