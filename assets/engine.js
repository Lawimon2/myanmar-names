/* ------------------------------------------------------------------
   Myanmar Name Toolkit — engine
   Data: myRoman person-name corpus (Apache-2.0) + the dictionaries
   listed in data/sources. See NOTICE for full attribution.
   ------------------------------------------------------------------ */
(function (global) {
  'use strict';

  var D = null;              // raw payload
  var sylIdx = null;         // myanmar syllable -> index
  var romIdx = null;         // roman token -> index
  var nameByKey = null;      // "3,17,42" -> name index
  var nameByRom = null;      // "aungkyawwin" -> [name index, ...]
  var extraByEn = null;      // normalised english -> [mm, ...]
  var genderFull = null, genderTok = null;
  var romSorted = null;      // roman tokens sorted longest-first (for splitting)

  /* ---------- text helpers ---------- */
  var ZW = /[\u00AD\u200B\u200C\u200D\u2060\uFEFF\u00A0]/g;
  var MM_CHAR = /[\u1000-\u109F\uA9E0-\uA9FF\uAA60-\uAA7F]/;
  var MM_CONS = '\u1000-\u1021\u1023-\u1027\u1029\u102A\u103F\u1040-\u1049';

  function normMM(s) {
    if (!s) return '';
    s = String(s).normalize('NFC').replace(ZW, '').trim();
    s = s.replace(/([\u102B-\u103E\u1037\u1038\u103A\u1039])\1+/g, '$1');
    return s;
  }
  function normEN(s) { return String(s || '').toLowerCase().replace(ZW, '').replace(/[^a-z']+/g, ''); }
  function normENwords(s) {
    return String(s || '').toLowerCase().replace(ZW, '').replace(/[^a-z' ]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function titleCase(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  /* Burmese syllable segmentation — the sylbreak rule set by Ye Kyaw Thu. */
  var SYL_RE = new RegExp(
    '(?!\\u1039)([' + MM_CONS + '])(?![\\u103A\\u1039])|([a-zA-Z0-9\\s])', 'g');
  function sylbreak(text) {
    text = normMM(text);
    if (!text) return [];
    var out = [], cur = '';
    var consRe = new RegExp('[' + MM_CONS + ']');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i], prev = i ? text[i - 1] : '';
      /* Look past the tone marks: canonical ordering puts U+1037 (dot below,
         ccc 7) before U+103A (asat, ccc 9), so the asat that makes this
         consonant a final is not always the very next character. */
      var j = i + 1;
      while (j < text.length && (text[j] === '\u1037' || text[j] === '\u1038')) j++;
      var next = text[j] || '';
      var isCons = consRe.test(ch);
      var breakHere = isCons && prev !== '\u1039' &&
                      next !== '\u103A' && next !== '\u1039';
      if (ch === ' ') { if (cur) { out.push(cur); cur = ''; } continue; }
      if (breakHere && cur) { out.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur) out.push(cur);
    return out.map(normMM).filter(Boolean);
  }

  /* ---------- script / encoding detection ---------- */
  function detectScript(s) {
    s = String(s || '');
    var mm = (s.match(/[\u1000-\u109F]/g) || []).length;
    var la = (s.match(/[a-zA-Z]/g) || []).length;
    if (mm && la) return 'mixed';
    if (mm) return 'myanmar';
    if (la) return 'latin';
    return 'none';
  }

  /* Zawgyi heuristic.
     Only look for things that cannot occur in well-formed Unicode:
       - ေ (U+1031) or ြ (U+103C) that does NOT follow its consonant. Unicode
         stores both after the consonant; Zawgyi stores them in visual order,
         before it. Checking what precedes them is the reliable test — what
         follows is often just the next syllable.
       - ္ (U+1039) not followed by a consonant. In Unicode that is the
         stacking virama and a consonant must follow; Zawgyi uses it as asat.
       - the U+1033-U+1035 and U+1060-U+1097 code points, which Zawgyi
         reuses for its extra glyph shapes. */
  function zawgyiScore(s) {
    s = String(s || '');
    if (!MM_CHAR.test(s)) return 0;
    var hits = 0, total = 0;
    var cons = new RegExp('[' + MM_CONS + ']');
    var med = /[\u103B-\u103E]/;
    for (var i = 0; i < s.length; i++) {
      var c = s[i], p = i ? s[i - 1] : '', n = s[i + 1] || '';
      if (/[\u1000-\u109F]/.test(c)) total++;
      if (c === '\u1031' && !(cons.test(p) || med.test(p))) hits += 3;
      if (c === '\u103C' && !cons.test(p)) hits += 3;
      if (c === '\u103B' && !cons.test(p)) hits += 3;
      if (c === '\u1039' && !cons.test(n)) hits += 3;
      /* Zawgyi shifts the medials down one slot, so U+103A is its medial ya
         and is followed by a vowel. Unicode's U+103A is the asat and ends the
         cluster: only a tone mark or a new consonant can follow it. */
      if (c === '\u103A' && /[\u102B-\u1035]/.test(n)) hits += 3;
      if (/[\u1033\u1034\u1035\u1060-\u1097]/.test(c)) hits += 2;
      if (c === '\u104E' && n !== '\u1004') hits += 1;
    }
    if (!total) return 0;
    return Math.min(1, hits / Math.max(3, total * 0.3));
  }
  /* The code points alone cannot always separate the two encodings: a real
     Unicode stack (\u101C\u1039\u101C) looks much like a Zawgyi asat. So ask the corpus.
     Whichever reading produces more syllables that are real Myanmar name
     syllables is the reading that was meant. */
  /* A Pali stack such as \u101E\u1005\u1039\u1005\u102C is one syllable the corpus does not list on
     its own, but both halves are listed. Count it as known only when the two
     consonants really can stack: Burmese stacks within a varga (velar,
     palatal, retroflex, dental, labial) or doubles the same letter. Zawgyi
     using U+1039 as an asat produces pairs that cross those groups, and more
     than one virama in a syllable, so it does not qualify. */
  var VARGA = {};
  "\u1000\u1001\u1002\u1003\u1004|\u1005\u1006\u1007\u1008\u1009\u100A|\u100B\u100C\u100D\u100E\u100F|\u1010\u1011\u1012\u1013\u1014|\u1015\u1016\u1017\u1018\u1019"
    .split("|").forEach(function (g, gi) {
      for (var i = 0; i < g.length; i++) VARGA[g[i]] = gi;
    });
  function canStack(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    return VARGA[a] !== undefined && VARGA[a] === VARGA[b];
  }
  function sylKnown(x) {
    if (sylIdx.has(x)) return true;
    var i = x.indexOf("\u1039");
    if (i <= 0 || x.indexOf("\u1039", i + 1) >= 0) return false;
    var left = x.slice(0, i), right = x.slice(i + 1);
    if (!canStack(left[left.length - 1], right[0])) return false;
    return sylIdx.has(left + "\u103A") && sylIdx.has(right);
  }
  function knownRatio(t) {
    if (!sylIdx) return 0;
    var parts = sylbreak(t);
    if (!parts.length) return 0;
    var k = 0;
    for (var i = 0; i < parts.length; i++) if (sylKnown(parts[i])) k++;
    return k / parts.length;
  }
  function isZawgyi(s) {
    s = String(s || "");
    if (!MM_CHAR.test(s)) return false;
    var conv = toUnicode(s);
    if (conv === s) return false;
    if (sylIdx) {
      var asIs = knownRatio(s), asConv = knownRatio(conv);
      if (asConv > asIs) return true;
      if (asIs > asConv) return false;
    }
    return zawgyiScore(s) >= 0.5;
  }

  function toUnicode(s) {
    return (global.Rabbit && global.Rabbit.zg2uni) ? global.Rabbit.zg2uni(String(s || '')) : String(s || '');
  }
  function toZawgyi(s) {
    return (global.Rabbit && global.Rabbit.uni2zg) ? global.Rabbit.uni2zg(String(s || '')) : String(s || '');
  }
  /* Clean-up: normalise to Unicode NFC, strip zero-width and stray marks. */
  function cleanText(s) {
    var before = String(s || '');
    var notes = [];
    var out = before;
    if (isZawgyi(out)) { out = toUnicode(out); notes.push('converted Zawgyi to Unicode'); }
    if (ZW.test(out)) { out = out.replace(ZW, ''); notes.push('removed zero-width / non-breaking characters'); }
    var nfc = out.normalize('NFC');
    if (nfc !== out) { out = nfc; notes.push('normalised to Unicode NFC'); }
    var dedup = out.replace(/([\u102B-\u103E\u1037\u1038\u103A\u1039])\1+/g, '$1');
    if (dedup !== out) { out = dedup; notes.push('collapsed repeated combining marks'); }
    var sp = out.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
    if (sp !== out) { out = sp; notes.push('tidied spacing'); }
    return { text: out, notes: notes, changed: out !== before };
  }

  /* ---------- index building ---------- */
  function build(payload) {
    D = payload;
    sylIdx = new Map(); D.syl.forEach(function (s, i) { sylIdx.set(s, i); });
    romIdx = new Map(); D.rom.forEach(function (r, i) { romIdx.set(r, i); });

    nameByKey = new Map();
    nameByRom = new Map();
    for (var i = 0; i < D.names.length; i++) {
      nameByKey.set(D.names[i][0].join(','), i);
      var vars = D.names[i][1];
      for (var v = 0; v < vars.length; v++) {
        var key = vars[v].map(function (x) { return D.rom[x]; }).join('');
        var cur = nameByRom.get(key);
        if (!cur) nameByRom.set(key, [i]); else if (cur.indexOf(i) < 0) cur.push(i);
      }
    }
    extraByEn = new Map();
    (D.extraNames || []).forEach(function (e) {
      var k = normEN(e[0]);
      if (!k) return;
      if (!extraByEn.has(k)) extraByEn.set(k, []);
      if (extraByEn.get(k).indexOf(e[1]) < 0) extraByEn.get(k).push(e[1]);
    });
    genderFull = new Map(); (D.genderFull || []).forEach(function (e) { genderFull.set(e[0], [e[1], e[2]]); });
    genderTok = new Map(); (D.genderTok || []).forEach(function (e) { genderTok.set(e[0], [e[1], e[2]]); });

    romSorted = D.rom.slice().sort(function (a, b) { return b.length - a.length || a.localeCompare(b); });
  }

  /* ---------- Myanmar name -> English ---------- */
  function mmName(idx) { return D.names[idx][0].map(function (s) { return D.syl[s]; }).join(''); }

  function mm2en(input) {
    var text = normMM(input);
    var syl = sylbreak(text);
    var parts = syl.map(function (s) {
      var i = sylIdx.has(s) ? sylIdx.get(s) : -1;
      var roms = i >= 0 ? D.s2r[i].map(function (r) { return D.rom[r]; }) : [];
      return { mm: s, known: i >= 0, roms: roms };
    });
    var unknown = parts.filter(function (p) { return !p.known; }).map(function (p) { return p.mm; });

    // exact corpus match?
    var key = syl.map(function (s) { return sylIdx.has(s) ? sylIdx.get(s) : -1; }).join(',');
    var attested = [];
    if (key.indexOf('-1') < 0 && nameByKey.has(key)) {
      var ni = nameByKey.get(key);
      attested = D.names[ni][1].map(function (v) {
        return v.map(function (x) { return titleCase(D.rom[x]); }).join(' ');
      });
    }

    // composed spellings (top choices per syllable)
    var composed = [];
    if (parts.length && parts.every(function (p) { return p.known; })) {
      var acc = [[]];
      for (var i = 0; i < parts.length; i++) {
        var opts = parts[i].roms.slice(0, 3), next = [];
        for (var a = 0; a < acc.length && next.length < 60; a++)
          for (var o = 0; o < opts.length; o++) next.push(acc[a].concat([opts[o]]));
        acc = next;
      }
      composed = acc.map(function (a) { return a.map(titleCase).join(' '); });
    }

    var all = [], seen = {};
    attested.concat(composed).forEach(function (s) { if (s && !seen[s]) { seen[s] = 1; all.push(s); } });

    return {
      input: text,
      syllables: parts,
      unknown: unknown,
      exact: attested.length > 0,
      best: all[0] || '',
      variants: all,
      attestedCount: attested.length
    };
  }

  /* ---------- English name -> Myanmar ---------- */
  /* split a run of latin letters into known roman syllable tokens */
  function splitRoman(word) {
    if (romIdx.has(word)) return [word];
    var n = word.length;
    var best = new Array(n + 1).fill(null);
    best[0] = { parts: [], cost: 0 };
    for (var i = 0; i < n; i++) {
      if (!best[i]) continue;
      for (var len = Math.min(7, n - i); len >= 1; len--) {
        var piece = word.substr(i, len);
        if (!romIdx.has(piece)) continue;
        var cand = { parts: best[i].parts.concat([piece]), cost: best[i].cost + 1 };
        if (!best[i + len] || cand.cost < best[i + len].cost) best[i + len] = cand;
      }
    }
    return best[n] ? best[n].parts : null;
  }

  function en2mm(input) {
    var words = normENwords(input).split(' ').filter(Boolean);
    var flat = words.join('');
    var out = { input: input, tokens: [], candidates: [], exact: false, unknown: [], extra: [] };
    if (!words.length) return out;

    // 1. exact romanisation of a corpus name
    var hit = nameByRom.get(flat);
    if (hit) {
      out.exact = true;
      hit.slice(0, 12).forEach(function (ni) {
        out.candidates.push({ mm: mmName(ni), score: 1e6, source: 'corpus', exact: true, nameIdx: ni });
      });
    }
    // 2. an entry from the bundled full-name dictionaries
    var ex = extraByEn.get(normEN(input));
    if (ex) ex.slice(0, 6).forEach(function (mm) { out.extra.push(mm); });

    // 3. token by token
    var tokens = [];
    words.forEach(function (w) {
      var pieces = romIdx.has(w) ? [w] : (splitRoman(w) || [w]);
      pieces.forEach(function (p) { tokens.push(p); });
    });
    out.tokens = tokens.map(function (t) {
      var i = romIdx.has(t) ? romIdx.get(t) : -1;
      var sylls = i >= 0 ? D.r2s[i].map(function (s) { return D.syl[s]; }) : [];
      if (i < 0) out.unknown.push(t);
      return { rom: t, known: i >= 0, sylls: sylls };
    });

    if (out.tokens.every(function (t) { return t.known; })) {
      // beam over the top syllables of each token
      var beam = [{ seq: [], score: 0 }];
      for (var i = 0; i < out.tokens.length; i++) {
        var opts = D.r2s[romIdx.get(out.tokens[i].rom)].slice(0, 4), next = [];
        for (var b = 0; b < beam.length; b++)
          for (var o = 0; o < opts.length; o++)
            next.push({ seq: beam[b].seq.concat([opts[o]]), score: beam[b].score + 1 / (o + 1) });
        next.sort(function (x, y) { return y.score - x.score; });
        beam = next.slice(0, 40);
      }
      beam.forEach(function (c) {
        var k = c.seq.join(',');
        var known = nameByKey.has(k);
        var mm = c.seq.map(function (s) { return D.syl[s]; }).join('');
        if (out.candidates.some(function (x) { return x.mm === mm; })) return;
        out.candidates.push({
          mm: mm, score: c.score + (known ? 100 : 0),
          source: known ? 'corpus' : 'composed', exact: false,
          nameIdx: known ? nameByKey.get(k) : -1
        });
      });
    }
    out.candidates.sort(function (a, b) { return b.score - a.score; });
    out.candidates = out.candidates.slice(0, 10);
    return out;
  }

  /* ---------- validation ---------- */
  function validate(input) {
    var script = detectScript(input);
    var res = { input: input, script: script, level: 'unknown', messages: [], detail: null };

    if (script === 'none') { res.level = 'empty'; return res; }

    if (script === 'myanmar' || script === 'mixed') {
      var zg = zawgyiScore(input);
      if (zg >= 0.5) res.messages.push({ kind: 'warn', text: 'This looks like Zawgyi, not Unicode — convert it first.' });
      var r = mm2en(input);
      res.detail = r;
      if (r.exact) { res.level = 'known'; res.messages.push({ kind: 'ok', text: 'Found in the myRoman name corpus — a real, recorded Myanmar name.' }); }
      else if (!r.unknown.length && r.syllables.length) {
        res.level = 'plausible';
        res.messages.push({ kind: 'ok', text: 'Every syllable is a known Myanmar name syllable, but this exact combination is not in the corpus.' });
      } else {
        res.level = 'problem';
        res.messages.push({ kind: 'bad', text: 'Unrecognised syllable' + (r.unknown.length > 1 ? 's' : '') + ': ' + r.unknown.join(', ') });
      }
      return res;
    }

    var e = en2mm(input);
    res.detail = e;
    if (e.exact) { res.level = 'known'; res.messages.push({ kind: 'ok', text: 'This spelling is attested in the myRoman name corpus.' }); }
    else if (!e.unknown.length) {
      res.level = 'plausible';
      res.messages.push({ kind: 'ok', text: 'Every part is a known Burmese romanisation, but this exact spelling is not in the corpus.' });
    } else {
      res.level = 'problem';
      res.messages.push({ kind: 'bad', text: 'Not a known Burmese romanisation: ' + e.unknown.join(', ') });
      var sug = suggest(e.unknown[0]);
      if (sug.length) res.messages.push({ kind: 'hint', text: 'Did you mean: ' + sug.join(', ') + '?' });
    }
    return res;
  }

  /* nearest roman tokens by edit distance */
  function editDistance(a, b) {
    var m = a.length, n = b.length, prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++)
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur.slice();
    }
    return prev[n];
  }
  function suggest(token, limit) {
    token = normEN(token);
    if (!token) return [];
    var out = [];
    for (var i = 0; i < D.rom.length; i++) {
      var r = D.rom[i];
      if (Math.abs(r.length - token.length) > 2) continue;
      var d = editDistance(token, r);
      if (d <= 2) out.push([d, r]);
    }
    out.sort(function (a, b) { return a[0] - b[0] || a[1].localeCompare(b[1]); });
    return out.slice(0, limit || 5).map(function (x) { return titleCase(x[1]); });
  }

  /* ---------- gender hint ---------- */
  function gender(input) {
    var name = normENwords(input);
    if (!name && detectScript(input) === 'myanmar') {
      var r = mm2en(input);
      name = normENwords(r.best);
    }
    if (!name) return null;
    var full = genderFull.get(name);
    if (full) {
      var tot = full[0] + full[1];
      return { label: full[0] > full[1] ? 'male' : (full[1] > full[0] ? 'female' : 'either'),
               confidence: 'listed', male: full[0], female: full[1], basis: 'exact name in the name list', total: tot };
    }
    var m = 0, f = 0, hits = 0;
    name.split(' ').forEach(function (t) {
      var g = genderTok.get(t);
      if (g) { m += g[0]; f += g[1]; hits++; }
    });
    if (!hits) return null;
    var tot2 = m + f;
    var p = tot2 ? Math.max(m, f) / tot2 : 0;
    return {
      label: m > f ? 'male' : (f > m ? 'female' : 'either'),
      confidence: p > 0.8 ? 'strong' : (p > 0.6 ? 'leaning' : 'weak'),
      male: m, female: f, basis: hits + ' of ' + name.split(' ').length + ' name parts', total: tot2
    };
  }

  /* ---------- dictionary search ---------- */
  function searchNames(q, limit) {
    limit = limit || 60;
    q = String(q || '').trim();
    if (!q) return { items: [], total: 0 };
    var isMM = MM_CHAR.test(q);
    var out = [], i, n;
    if (isMM) {
      var qq = normMM(q);
      for (i = 0; i < D.names.length; i++) {
        n = mmName(i);
        var p = n.indexOf(qq);
        if (p < 0) continue;
        out.push([p === 0 ? (n.length === qq.length ? 0 : 1) : 2, i]);
      }
    } else {
      var qn = normEN(q), qw = normENwords(q).replace(/ /g, '');
      for (i = 0; i < D.names.length; i++) {
        var vars = D.names[i][1], hitRank = -1;
        for (var v = 0; v < vars.length; v++) {
          var str = vars[v].map(function (x) { return D.rom[x]; }).join('');
          var p2 = str.indexOf(qw || qn);
          if (p2 === 0) { hitRank = (str.length === (qw || qn).length) ? 0 : 1; break; }
          if (p2 > 0 && hitRank < 0) hitRank = 2;
        }
        if (hitRank >= 0) out.push([hitRank, i]);
      }
    }
    out.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var total = out.length;
    return {
      total: total,
      items: out.slice(0, limit).map(function (x) {
        var ni = x[1];
        return {
          idx: ni, mm: mmName(ni),
          syllables: D.names[ni][0].map(function (s) { return D.syl[s]; }),
          spellings: D.names[ni][1].map(function (v) {
            return v.map(function (y) { return titleCase(D.rom[y]); }).join(' ');
          })
        };
      })
    };
  }

  function nameAt(idx) {
    if (idx < 0 || idx >= D.names.length) return null;
    return {
      idx: idx, mm: mmName(idx),
      syllables: D.names[idx][0].map(function (s) { return D.syl[s]; }),
      spellings: D.names[idx][1].map(function (v) {
        return v.map(function (y) { return titleCase(D.rom[y]); }).join(' ');
      })
    };
  }

  function syllableInfo(s) {
    s = normMM(s);
    if (!sylIdx.has(s)) return null;
    return { mm: s, roms: D.s2r[sylIdx.get(s)].map(function (r) { return D.rom[r]; }) };
  }

  global.MMName = {
    build: build,
    meta: function () { return D && D.meta; },
    normMM: normMM, normEN: normEN, normENwords: normENwords, titleCase: titleCase,
    sylbreak: sylbreak, detectScript: detectScript,
    zawgyiScore: zawgyiScore, isZawgyi: isZawgyi,
    toUnicode: toUnicode, toZawgyi: toZawgyi, cleanText: cleanText,
    mm2en: mm2en, en2mm: en2mm, validate: validate, suggest: suggest,
    gender: gender, searchNames: searchNames, nameAt: nameAt, syllableInfo: syllableInfo
  };
})(typeof window !== 'undefined' ? window : globalThis);
