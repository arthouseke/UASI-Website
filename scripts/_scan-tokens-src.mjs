// Temp scan: find string-literal token usages across ALL of src/.
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const root = 'src';
const files = [];
const walk = (d) => {
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx|ts)$/.test(p)) files.push(p);
  }
};
walk(root);

const re = /'((?:alpha\([^)]*\)|ACCENT|MUTED|TEXT|p\.protest|p\.void|p\.matatu|p\.riso|p\.gold|p\.smoke|p\.newsprint|control\.[A-Za-z.]+))'/g;
let total = 0;
for (const f of files.sort()) {
  const lines = readFileSync(f, 'utf-8').split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    if (/^import /.test(line) || /^export /.test(line)) return;
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(line))) hits.push(`${i + 1}: ${m[1]}`);
  });
  if (hits.length) {
    total += hits.length;
    console.log(`${f} (${hits.length})`);
    hits.forEach((h) => console.log(`   ${h}`));
  }
}
console.log(`\nTOTAL ${total}`);
