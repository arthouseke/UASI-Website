// Temp scan: find string-literal token usages in wizard/studio/admin components.
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const roots = ['src/components/wizard', 'src/components/studio', 'src/components/admin', 'src/components/media', 'src/components/ui'];
const files = [];
for (const root of roots) {
  const walk = (d) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx|ts)$/.test(p)) files.push(p);
    }
  };
  walk(root);
}

const re = /'((?:alpha\([^)]*\)|ACCENT|MUTED|TEXT|p\.protest|control\.[A-Za-z.]+|p\.(?:void|newsprint|riso|protest|gold|smoke)))'/g;
for (const f of files.sort()) {
  const lines = readFileSync(f, 'utf-8').split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(line))) hits.push(`${i + 1}: ${m[1]}`);
  });
  if (hits.length) {
    console.log(`\n${f} (${hits.length})`);
    hits.forEach((h) => console.log('   ' + h));
  }
}
