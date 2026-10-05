// One-time repair: un-string token calls that a bad conversion pass wrote as
// CSS-string literals (color: 'ACCENT', background: 'alpha(TEXT,6)', etc).
// Every integer alpha maps back to 0.NN (verified 1:1 against git HEAD originals).
import { readFileSync, writeFileSync } from 'fs';

const files = [
  'src/app/admin/team/page.tsx',
  'src/app/become-a-creator/page.tsx',
  'src/components/wizard/CastCrewStep.tsx',
  'src/components/wizard/DistributionStep.tsx',
  'src/components/wizard/EncodeProcessList.tsx',
  'src/components/wizard/FilmWizard.tsx',
  'src/components/wizard/MetadataStep.tsx',
  'src/components/wizard/PeoplePicker.tsx',
  'src/components/wizard/PreviewStep.tsx',
  'src/components/wizard/ProgressStrip.tsx',
  'src/components/wizard/SourceStep.tsx',
  'src/components/wizard/TracksEditor.tsx',
];

const TOK = '(?:ACCENT|MUTED|TEXT|p\\.(?:void|newsprint|riso|protest|matatu|smoke)|control\\.danger)';

function fix(content) {
  let out = content;
  let alphaHits = 0, bareHits = 0, attrHits = 0;

  // 1) 'alpha(TOK, 0.N' or 'alpha(TOK, N' (integer 0. lost) -> alpha(TOK, 0.N)
  out = out.replace(new RegExp(`\\'alpha\\((${TOK}),\\s*(0?\\.?\\d+)\\)\\'`, 'g'), (m, tok, num) => {
    alphaHits++;
    const n = num.startsWith('0.') || num.startsWith('.') ? num : `0.${num}`;
    return `alpha(${tok}, ${n})`;
  });

  // 2) 'TOK' as a standalone string -> TOK (style values, default params, hover setters)
  out = out.replace(new RegExp(`\\'(${TOK})\\'`, 'g'), (m, tok) => {
    bareHits++;
    return tok;
  });

  // 3) JSX attribute color="TOK" -> color={TOK}
  out = out.replace(new RegExp(`((?:^|\\s)(?:color|fill|stroke))="(${TOK})"`, 'g'), (m, attr, tok) => {
    attrHits++;
    return `${attr}={${tok}}`;
  });

  return { out, alphaHits, bareHits, attrHits };
}

let total = 0;
for (const f of files) {
  const before = readFileSync(f, 'utf-8');
  const { out, alphaHits, bareHits, attrHits } = fix(before);
  if (out === before) { console.log(`no change: ${f}`); continue; }
  writeFileSync(f, out);
  total += alphaHits + bareHits + attrHits;
  console.log(`${f}: alpha=${alphaHits} bare=${bareHits} attr=${attrHits}`);
}
console.log(`\nTOTAL replacements: ${total}`);
