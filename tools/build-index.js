/* Build the compiled name index for the Myanmar Name Toolkit. */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const SRC = process.argv[2];           // .../names/src
const OUT = process.argv[3];           // .../myanmar-names/data
fs.mkdirSync(OUT, { recursive: true });
const R = f => fs.readFileSync(path.join(SRC, f), 'utf8');

/* ---------- Myanmar Unicode normalisation ---------- */
const ZW = /[\u00AD\u200B\u200C\u200D\u2060\uFEFF\u00A0]/g;
function normMM(s) {
  if (!s) return '';
  s = s.normalize('NFC').replace(ZW, '').trim();
  // collapse accidentally doubled combining marks (seen in the corpus, e.g. မြင့့််)
  s = s.replace(/([\u102B-\u103E\u1037\u1038\u103A\u1039])\1+/g, '$1');
  return s;
}
const normEN = s => String(s || '').toLowerCase().replace(ZW, '').replace(/[^a-z']+/g, '');
const normENkeep = s => String(s || '').toLowerCase().replace(ZW, '').replace(/[^a-z' ]+/g, ' ')
  .replace(/\s+/g, ' ').trim();

/* ---------- 1. myRoman parallel corpus (Apache-2.0) ---------- */
const s2rC = new Map();   // syllable -> Map(rom -> count)
const r2sC = new Map();   // rom -> Map(syllable -> count)
const nameMap = new Map();// myanmar name -> { syl:[], vars:Set("ka kyoe kyar") }
let rows = 0;

for (const line of R('myroman-person-name.txt').split(/\r?\n/)) {
  if (!line) continue;
  const f = line.split('\t');
  if (f.length < 4) continue;
  rows++;
  const mm = normMM(f[1]);
  const syl = f[2].trim().split(/\s+/).map(normMM).filter(Boolean);
  const romT = f[3].trim().split(/\s+/).map(normEN).filter(Boolean);
  if (!mm || !syl.length) continue;

  if (!nameMap.has(mm)) nameMap.set(mm, { syl: syl, vars: new Set() });
  const rec = nameMap.get(mm);
  if (syl.length === romT.length) {
    rec.vars.add(romT.join(' '));
    for (let i = 0; i < syl.length; i++) {
      const s = syl[i], r = romT[i];
      if (!s2rC.has(s)) s2rC.set(s, new Map());
      s2rC.get(s).set(r, (s2rC.get(s).get(r) || 0) + 1);
      if (!r2sC.has(r)) r2sC.set(r, new Map());
      r2sC.get(r).set(s, (r2sC.get(r).get(s) || 0) + 1);
    }
  }
}
console.error('myRoman rows: %d  names: %d  syllables: %d  rom tokens: %d',
  rows, nameMap.size, s2rC.size, r2sC.size);

/* ---------- 2. extra syllable dictionaries (lower weight) ---------- */
const EXTRA_W = 1;   // counts added so corpus frequency still dominates
function addPair(mmSyl, romTok, w, src) {
  const s = normMM(mmSyl), r = normEN(romTok);
  if (!s || !r) return false;
  if (!s2rC.has(s)) s2rC.set(s, new Map());
  s2rC.get(s).set(r, (s2rC.get(s).get(r) || 0) + w);
  if (!r2sC.has(r)) r2sC.set(r, new Map());
  r2sC.get(r).set(s, (r2sC.get(r).get(s) || 0) + w);
  return true;
}
const srcStats = {};
function note(src, n) { srcStats[src] = n; }

// 2a. gist by aungkoman — Myanmar Name Dictionary (no licence stated)
{
  const g = R('gist-aungkoman.py');
  let n = 0;
  const grab = (block, flip) => {
    const re = /"([^"]+)"\s*:\s*"([^"]*)"/g; let m;
    while ((m = re.exec(block))) {
      const a = m[1], b = m[2];
      if (!b) continue;
      if (flip) { if (addPair(b, a, EXTRA_W)) n++; }
      else { if (addPair(a, b, EXTRA_W)) n++; }
    }
  };
  const mm2en = (g.match(/mm2en\s*=\s*\{([\s\S]*?)\n\}/) || [])[1] || '';
  const en2mm = (g.match(/en2mm\s*=\s*\{([\s\S]*?)\n\}/) || [])[1] || '';
  grab(mm2en, false);
  grab(en2mm, true);
  note('gist-aungkoman', n);
}
// 2b. Michael95-m (no licence stated; itself derived from myRoman)
{
  let n = 0;
  const a = JSON.parse(R('mich-mm2en.json')), b = JSON.parse(R('mich-en2mm.json'));
  for (const k in a) if (addPair(k, a[k], EXTRA_W)) n++;
  for (const k in b) if (addPair(b[k], k, EXTRA_W)) n++;
  note('Michael95-m', n);
}
// 2c. saturngod word.tsv (no licence stated; derived from myRoman)
{
  let n = 0;
  for (const l of R('saturngod-word.tsv').split(/\r?\n/)) {
    const f = l.split('\t'); if (f.length < 2) continue;
    if (addPair(f[1], f[0], EXTRA_W)) n++;
  }
  note('saturngod', n);
}

/* ---------- 3. full-name dictionaries ---------- */
// 3a. MgHla en->mm (CC BY-NC-ND 4.0 — used unmodified, see data/sources/)
const extraNames = [];   // [en, mm, sourceId]
{
  let n = 0;
  const lines = R('mghla-en-mm.csv').split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i]; if (!l) continue;
    // simple CSV: fields may be quoted
    const f = []; let cur = '', q = false;
    for (let j = 0; j < l.length; j++) {
      const c = l[j];
      if (q) { if (c === '"') { if (l[j + 1] === '"') { cur += '"'; j++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',') { f.push(cur); cur = ''; }
      else cur += c;
    }
    f.push(cur);
    const en = (f[0] || '').trim(), mm = normMM(f[1] || '');
    if (!en || !mm) continue;
    if (!/[a-zA-Z]/.test(en)) continue;            // drop numeric/punctuation rows
    if (!/[\u1000-\u109F]/.test(mm)) continue;     // keep only real Myanmar output
    extraNames.push([en, mm, 'mghla']);
    n++;
  }
  note('MgHla', n);
}

/* ---------- 4. gender lists (L16H7, no licence stated) ---------- */
const genderFull = new Map();      // normalised english full name -> [m,f]
const genderTok = new Map();       // roman token -> [m,f]
{
  const add = (list, idx) => {
    let n = 0;
    for (const raw of list.split(/\r?\n/)) {
      const name = normENkeep(raw);
      if (!name) continue;
      n++;
      if (!genderFull.has(name)) genderFull.set(name, [0, 0]);
      genderFull.get(name)[idx]++;
      for (const t of name.split(' ')) {
        if (!t) continue;
        if (!genderTok.has(t)) genderTok.set(t, [0, 0]);
        genderTok.get(t)[idx]++;
      }
    }
    return n;
  };
  const m = add(R('l16h7-males.txt'), 0);
  const f = add(R('l16h7-females.txt'), 1);
  note('L16H7', m + f);
}

/* ---------- 5. serialise ---------- */
const sylList = [...s2rC.keys()].sort();
const sylIdx = new Map(sylList.map((s, i) => [s, i]));
const romSet = new Set(); for (const m of s2rC.values()) for (const r of m.keys()) romSet.add(r);
const romList = [...romSet].sort();
const romIdx = new Map(romList.map((r, i) => [r, i]));

const s2r = sylList.map(s =>
  [...s2rC.get(s).entries()].sort((a, b) => b[1] - a[1]).map(e => romIdx.get(e[0])));
const r2s = romList.map(r =>
  [...(r2sC.get(r) || new Map()).entries()].sort((a, b) => b[1] - a[1])
    .map(e => sylIdx.get(e[0])).filter(x => x !== undefined));

// names: [ [sylIdx...], [ [romIdx...], ... ] ]
const names = [];
let skipped = 0;
for (const [mm, rec] of nameMap) {
  const s = rec.syl.map(x => sylIdx.get(x));
  if (s.some(x => x === undefined)) { skipped++; continue; }
  const vars = [];
  for (const v of rec.vars) {
    const a = v.split(' ').map(x => romIdx.get(x));
    if (a.some(x => x === undefined)) continue;
    vars.push(a);
  }
  if (!vars.length) continue;
  names.push([s, vars]);
}
console.error('names serialised: %d (skipped %d)', names.length, skipped);

const payload = {
  meta: {
    built: new Date().toISOString().slice(0, 10),
    counts: {
      names: names.length, syllables: sylList.length, romTokens: romList.length,
      pairs: names.reduce((n, x) => n + x[1].length, 0),
      extraNames: extraNames.length,
      genderNames: genderFull.size
    },
    sources: srcStats
  },
  syl: sylList,
  rom: romList,
  s2r, r2s,
  names,
  extraNames,
  genderFull: [...genderFull.entries()].map(([k, v]) => [k, v[0], v[1]]),
  genderTok: [...genderTok.entries()].map(([k, v]) => [k, v[0], v[1]])
};

const json = JSON.stringify(payload);
fs.writeFileSync(path.join(OUT, 'names.json'), json);
const gz = zlib.gzipSync(Buffer.from(json), { level: 9 });
console.error('--- counts:', JSON.stringify(payload.meta.counts));
console.error('--- sources:', JSON.stringify(srcStats));
console.error('names.json      : %s MB', (Buffer.byteLength(json) / 1048576).toFixed(2));
console.error('gzipped (served): %s MB', (gz.length / 1048576).toFixed(2));
