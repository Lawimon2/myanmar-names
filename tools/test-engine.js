/* Headless check of the Myanmar Name Toolkit engine. */
const fs = require('fs'), vm = require('vm');
const APP = process.argv[2];
const sandbox = { console, globalThis: null };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(APP + '/assets/rabbit.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(APP + '/assets/engine.js', 'utf8'), sandbox);
const E = sandbox.MMName;
E.build(JSON.parse(fs.readFileSync(APP + '/data/names.json', 'utf8')));

const m = E.meta();
console.log('meta:', JSON.stringify(m.counts));
let fails = 0;
const ok = (cond, label, extra) => {
  console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '   ' + extra : ''));
  if (!cond) fails++;
};
const line = t => console.log('\n--- ' + t);

line('syllable segmentation');
[['\u1021\u1031\u102C\u1004\u103A\u1000\u103B\u1031\u102C\u103A\u101D\u1004\u103A\u1038', 3],
 ['\u101E\u102E\u1010\u102C\u1005\u102D\u102F\u1038', 3],
 ['\u1019\u103C\u1004\u1037\u103A', 1]].forEach(([mm, n]) => {
  const s = E.sylbreak(mm);
  ok(s.length === n, 'sylbreak ' + mm + ' -> ' + n, '[' + s.join(' | ') + ']');
});

line('Burmese -> English');
['\u1021\u1031\u102C\u1004\u103A\u1000\u103B\u1031\u102C\u103A\u101D\u1004\u103A\u1038',
 '\u101E\u102E\u1010\u102C\u1005\u102D\u102F\u1038',
 '\u1019\u1019\u103C\u102D\u102F\u1037'].forEach(mm => {
  const r = E.mm2en(mm);
  ok(!!r.best, 'mm2en ' + mm,
    'best="' + r.best + '" exact=' + r.exact + ' attested=' + r.attestedCount +
    ' variants=' + r.variants.length + ' unknown=[' + r.unknown.join(',') + ']');
  if (r.variants.length > 1) console.log('           alts: ' + r.variants.slice(1, 6).join(' / '));
});

line('English -> Burmese');
['Aung Kyaw Win', 'Thida Soe', 'Nay Chi Htet', 'Myo Myo', 'aungkyawwin', 'Zaw Zaw Htun'].forEach(en => {
  const r = E.en2mm(en);
  const top = r.candidates[0];
  ok(!!top, 'en2mm ' + en,
    'top="' + (top ? top.mm : '-') + '" exact=' + r.exact + ' cands=' + r.candidates.length +
    ' unknown=[' + r.unknown.join(',') + '] extra=' + r.extra.length);
  if (r.candidates.length > 1)
    console.log('           alts: ' + r.candidates.slice(1, 5).map(c => c.mm + '(' + c.source + ')').join(' / '));
});

line('round trip: every corpus name back to itself');
{
  let tried = 0, hit = 0;
  for (let i = 0; i < 4000; i += 1) {
    const n = E.nameAt(i * 7 % 29241);
    if (!n) continue;
    tried++;
    const back = E.en2mm(n.spellings[0]);
    if (back.candidates.some(c => c.mm === n.mm)) hit++;
  }
  const pct = (hit / tried * 100).toFixed(1);
  ok(hit / tried > 0.9, 'round trip EN->MM recovers the original name', hit + '/' + tried + ' = ' + pct + '%');
}
{
  let tried = 0, hit = 0;
  for (let i = 0; i < 4000; i += 1) {
    const n = E.nameAt(i * 11 % 29241);
    if (!n) continue;
    tried++;
    const fwd = E.mm2en(n.mm);
    if (fwd.variants.indexOf(n.spellings[0]) >= 0) hit++;
  }
  const pct = (hit / tried * 100).toFixed(1);
  ok(hit / tried > 0.95, 'round trip MM->EN offers the recorded spelling', hit + '/' + tried + ' = ' + pct + '%');
}

line('validation');
[['Aung Kyaw Win', 'known'],
 ['\u1021\u1031\u102C\u1004\u103A\u1000\u103B\u1031\u102C\u103A\u101D\u1004\u103A\u1038', 'known'],
 ['Xqzzy Blorp', 'problem']].forEach(([inp, want]) => {
  const v = E.validate(inp);
  ok(v.level === want, 'validate("' + inp + '") = ' + want, 'got ' + v.level +
    ' :: ' + v.messages.map(x => x.kind + ': ' + x.text).join(' | '));
});

line('zawgyi detection + conversion');
{
  const uni = '\u1021\u1031\u102C\u1004\u103A\u1000\u103B\u1031\u102C\u103A\u101D\u1004\u103A\u1038';
  const zg = E.toZawgyi(uni);
  ok(zg !== uni, 'uni2zg changes the bytes', JSON.stringify(zg));
  ok(E.zawgyiScore(zg) >= 0.5, 'zawgyi text scores as Zawgyi', 'score=' + E.zawgyiScore(zg).toFixed(2));
  ok(E.zawgyiScore(uni) < 0.5, 'unicode text does not', 'score=' + E.zawgyiScore(uni).toFixed(2));
  ok(E.toUnicode(zg) === uni, 'zg2uni restores the original', JSON.stringify(E.toUnicode(zg)));
}
{
  const dirty = '\u1021\u1031\u102C\u1004\u103A\u200B\u1000\u103B\u1031\u102C\u103A  \u101D\u1004\u103A\u1038';
  const c = E.cleanText(dirty);
  ok(c.changed && !/\u200B/.test(c.text), 'cleanText strips zero-width', JSON.stringify(c.text) + ' :: ' + c.notes.join('; '));
}

line('gender hint');
['Aung Kyaw', 'Thida', 'Nilar', 'Zaw Win'].forEach(n => {
  const g = E.gender(n);
  ok(!!g, 'gender ' + n, g ? g.label + ' (' + g.confidence + ', m=' + g.male + ' f=' + g.female + ', ' + g.basis + ')' : 'none');
});

line('dictionary search');
[['thida', 1], ['\u1021\u1031\u102C\u1004\u103A', 1], ['aung kyaw', 1]].forEach(([q]) => {
  const r = E.searchNames(q, 5);
  ok(r.total > 0, 'search "' + q + '"', r.total + ' hits; first = ' +
    (r.items[0] ? r.items[0].mm + ' / ' + r.items[0].spellings[0] : '-'));
});

line('ambiguity is surfaced');
{
  const r = E.en2mm('Than');
  ok(r.candidates.length > 1, '"Than" offers several Burmese spellings',
    r.candidates.map(c => c.mm).join(' / '));
}


line('encoding detection across the whole corpus');
{
  let falsePos = 0, missed = 0, badTrip = 0, n = 0;
  for (let i = 0; i < 29241; i += 7) {
    const rec = E.nameAt(i); if (!rec) continue;
    n++;
    if (E.isZawgyi(rec.mm)) falsePos++;
    const zg = E.toZawgyi(rec.mm);
    if (zg !== rec.mm && !E.isZawgyi(zg)) missed++;
    if (E.toUnicode(zg) !== rec.mm) badTrip++;              // round trip broken
  }
  ok(falsePos === 0, 'no Unicode name is flagged as Zawgyi', falsePos + ' of ' + n);
  ok(missed / n < 0.01, 'Zawgyi text is detected', missed + ' missed of ' + n);
  ok(badTrip / n < 0.01, 'uni -> zg -> uni round trip', badTrip + ' broken of ' + n);
}

line('every corpus name segments the way the corpus segments it');
{
  let bad = 0, n = 0;
  for (let i = 0; i < 29241; i += 3) {
    const rec = E.nameAt(i); if (!rec) continue;
    n++;
    const s = E.sylbreak(rec.mm);
    if (s.join('|') !== rec.syllables.join('|')) bad++;
  }
  ok(bad / n < 0.01, 'sylbreak agrees with the corpus segmentation', bad + ' differ of ' + n);
}

console.log('\n==== ' + (fails ? fails + ' FAILURE(S)' : 'all checks passed') + ' ====');
process.exit(fails ? 1 : 0);
