/* ------------------------------------------------------------------
   Myanmar Name Toolkit — UI
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  var E = window.MMName;
  var $ = function (id) { return document.getElementById(id); };
  var view = $('view'), boot = $('boot');
  var ready = false;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function nf(n) { return Number(n || 0).toLocaleString('en-US'); }

  /* ---------- theme ---------- */
  (function theme() {
    var saved = null;
    try { saved = localStorage.getItem('mmn-theme'); } catch (e) { }
    var dark = saved ? saved === 'dark'
      : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    $('themeBtn').addEventListener('click', function () {
      var now = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', now);
      try { localStorage.setItem('mmn-theme', now); } catch (e) { }
    });
  })();

  /* ---------- toast ---------- */
  var toastT = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('show'); }, 1900);
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied'); },
        function () { toast('Could not copy'); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('Copied'); } catch (e) { toast('Could not copy'); }
      document.body.removeChild(ta);
    }
  }

  /* ---------- icons ---------- */
  var ICO = {
    search: '<svg class="search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    bad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>',
    hint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>',
    none: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'
  };

  /* ---------- data load ---------- */
  function load() {
    var url = 'data/names.json';
    var bar = $('bootBar'), sub = $('bootSub');
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.onprogress = function (e) {
      if (e.lengthComputable) bar.style.width = Math.round(e.loaded / e.total * 92) + '%';
      else bar.style.width = Math.min(90, (e.loaded / 560000) * 90) + '%';
    };
    xhr.onload = function () {
      if (xhr.status !== 200) { fail('Could not load the data file (HTTP ' + xhr.status + ').'); return; }
      bar.style.width = '96%'; sub.textContent = 'building the index…';
      setTimeout(function () {
        try {
          E.build(JSON.parse(xhr.responseText));
          bar.style.width = '100%';
          ready = true;
          var m = E.meta();
          $('builtOn').textContent = 'Index built ' + m.built + ' · ' +
            nf(m.counts.names) + ' names · ' + nf(m.counts.pairs) + ' recorded spellings';
          boot.hidden = true; view.hidden = false;
          route();
        } catch (err) { fail('The data file could not be read: ' + err.message); }
      }, 20);
    };
    xhr.onerror = function () { fail('Network error while loading the data file.'); };
    xhr.send();
  }
  function fail(msg) {
    boot.innerHTML = '<div class="empty"><p class="empty-title">' + esc(msg) + '</p>' +
      '<p class="empty-sub">Reload the page to try again.</p></div>';
  }

  /* ---------- tabs ---------- */
  function setTab(name) {
    var as = $('tabs').querySelectorAll('a');
    for (var i = 0; i < as.length; i++)
      as[i].classList.toggle('on', as[i].getAttribute('data-tab') === name);
  }

  /* ---------- shared input dock ---------- */
  function dock(id, value, placeholder) {
    return '<div class="input-dock"><div class="search-wrap">' + ICO.search +
      '<input id="' + id + '" type="text" value="' + esc(value) + '" autocomplete="off" ' +
      'autocapitalize="off" autocorrect="off" spellcheck="false" ' +
      'placeholder="' + esc(placeholder) + '"></div>' +
      '<div class="input-note" id="' + id + 'Note"></div></div>';
  }

  /* =================================================================
     View: the name tool
     ================================================================= */
  var EXAMPLES = [
    'Aung Kyaw Win', 'Thida Soe', 'Nay Chi Htet',
    '\u1021\u1031\u102C\u1004\u103A\u1000\u103B\u1031\u102C\u103A\u101D\u1004\u103A\u1038',
    '\u1019\u103B\u102D\u102F\u1038\u1019\u103B\u102D\u102F\u1038'
  ];

  function viewName(q) {
    setTab('name');
    var html = '';
    {
      var m = E.meta();
      html += '<div class="hero' + (q ? ' compact' : '') + '" id="hero">' +
        '<h1>Write any Myanmar name correctly</h1>' +
        '<p class="hero-sub">Type a name in Burmese script or in English letters. ' +
        'You get the other spelling, every spelling that is actually used, the syllable breakdown, ' +
        'and a check on whether the name is written correctly.</p>' +
        '<div class="stats">' +
        '<span class="stat"><b>' + nf(m.counts.names) + '</b> names</span>' +
        '<span class="stat"><b>' + nf(m.counts.pairs) + '</b> recorded spellings</span>' +
        '<span class="stat"><b>' + nf(m.counts.syllables) + '</b> syllables</span>' +
        '</div></div>';
    }
    html += dock('q', q || '', 'Aung Kyaw Win  \u2022  \u1021\u1031\u102C\u1004\u103A\u1000\u103B\u1031\u102C\u103A\u101D\u1004\u103A\u1038');
    html += '<div id="out"></div>';
    html += '<div class="examples" id="examples"' + (q ? ' hidden' : '') + '>' +
      EXAMPLES.map(function (x) {
        var isMM = /[\u1000-\u109F]/.test(x);
        return '<a class="chip' + (isMM ? ' mm' : '') + '" href="#/q/' + encodeURIComponent(x) + '">' + esc(x) + '</a>';
      }).join('') + '</div>';
    view.innerHTML = '<div class="view">' + html + '</div>';
    wireQ('q', function (val) {
      var h = val ? '#/q/' + encodeURIComponent(val) : '#/';
      if (location.hash !== h) history.replaceState(null, '', h);
      renderName(val);
    });
    renderName(q || '');
  }

  function wireQ(id, onInput) {
    var input = $(id);
    if (!input) return;
    var wrap = input.parentNode;
    var btn = document.createElement('button');
    btn.className = 'clear-btn'; btn.type = 'button';
    btn.setAttribute('aria-label', 'Clear'); btn.innerHTML = ICO.x;
    btn.hidden = !input.value;
    btn.addEventListener('click', function () {
      input.value = ''; btn.hidden = true; input.focus(); onInput('');
    });
    wrap.appendChild(btn);
    var t = null;
    input.addEventListener('input', function () {
      btn.hidden = !input.value;
      clearTimeout(t);
      t = setTimeout(function () { onInput(input.value); }, 110);
    });
    if (!('ontouchstart' in window)) setTimeout(function () { input.focus(); }, 30);
  }

  function msgHtml(kind, text) {
    var ico = ICO[kind] || ICO.hint;
    return '<div class="msg ' + kind + '">' + ico + '<div>' + text + '</div></div>';
  }

  function renderName(raw) {
    var out = $('out'), note = $('qNote');
    if (!out) return;
    var val = String(raw || '').trim();
    var hero = $('hero'), ex = $('examples');
    if (hero) hero.classList.toggle('compact', !!val);
    if (ex) ex.hidden = !!val;
    if (!val) { out.innerHTML = ''; if (note) note.innerHTML = ''; return; }

    var script = E.detectScript(val);
    var zg = E.isZawgyi(val);
    var pills = [];
    pills.push('<span class="pill brand">' +
      (script === 'myanmar' ? 'Burmese script' : script === 'latin' ? 'English letters' :
        script === 'mixed' ? 'Mixed script' : 'No letters') + '</span>');
    if (zg) pills.push('<span class="pill warn">Looks like Zawgyi</span>');
    if (note) note.innerHTML = pills.join('') +
      '<span>Detected automatically — the direction follows the script you typed.</span>';

    var html = '';
    var working = val;
    if (zg) {
      var conv = E.toUnicode(val);
      html += '<div class="card"><div class="card-head"><h2>Zawgyi detected</h2></div>' +
        '<div class="card-body">' +
        msgHtml('warn', 'This text is encoded in Zawgyi. It was converted to Unicode before being looked up.') +
        '<div class="answer" style="margin-top:14px"><div class="answer-main">' +
        '<p class="answer-big mm">' + esc(conv) + '</p>' +
        '<p class="answer-sub">Unicode version of what you typed</p></div>' +
        '<button class="copy-btn" data-copy="' + esc(conv) + '">' + ICO.copy + 'Copy</button>' +
        '</div></div></div>';
      working = conv;
    }

    if (script === 'myanmar' || (script === 'mixed' && /[\u1000-\u109F]/.test(working))) {
      html += mm2enCards(working);
    } else if (script === 'latin' || script === 'mixed') {
      html += en2mmCards(working);
    } else {
      html += '<div class="empty"><p class="empty-title">Nothing to look up</p>' +
        '<p class="empty-sub">Type a name in Burmese script or in English letters.</p></div>';
    }
    out.innerHTML = html;
    wireCopy(out);
  }

  function wireCopy(root) {
    var bs = root.querySelectorAll('[data-copy]');
    for (var i = 0; i < bs.length; i++) {
      bs[i].addEventListener('click', function () { copy(this.getAttribute('data-copy')); });
    }
  }

  /* ----- Burmese -> English ----- */
  function mm2enCards(text) {
    var r = E.mm2en(text);
    var html = '';

    if (!r.syllables.length) {
      return '<div class="empty"><p class="empty-title">No Burmese syllables found</p></div>';
    }

    var best = r.best || '(no spelling available)';
    html += '<div class="card"><div class="card-head"><h2>English spelling</h2>' +
      (r.exact ? '<span class="pill ok">' + r.attestedCount + ' recorded spelling' + (r.attestedCount > 1 ? 's' : '') + '</span>'
        : '<span class="pill">built from syllables</span>') + '</div>' +
      '<div class="card-body"><div class="answer"><div class="answer-main">' +
      '<p class="answer-big">' + esc(best) + '</p>' +
      '<p class="answer-sub mm">' + esc(r.input) + '</p></div>' +
      '<button class="copy-btn" data-copy="' + esc(best) + '">' + ICO.copy + 'Copy</button></div>';

    if (r.variants.length > 1) {
      html += '<div style="margin-top:16px"><div class="card-head" style="background:none;border:0;padding:0 0 8px"><h2>Other spellings in use</h2></div>' +
        '<div class="variants">' +
        r.variants.slice(1, 25).map(function (v, i) {
          var isCorpus = i + 1 < r.attestedCount;
          return '<button class="variant' + (isCorpus ? ' is-corpus' : '') + '" data-copy="' + esc(v) + '">' +
            esc(v) + (isCorpus ? '<span class="tag">recorded</span>' : '') + '</button>';
        }).join('') + '</div></div>';
    }
    html += '</div></div>';

    html += validationCard(text);
    html += syllableCard(r.syllables);
    html += genderCard(best);
    return html;
  }

  /* ----- English -> Burmese ----- */
  function en2mmCards(text) {
    var r = E.en2mm(text);
    var html = '';
    var top = r.candidates[0];

    html += '<div class="card"><div class="card-head"><h2>Burmese spelling</h2>' +
      (r.exact ? '<span class="pill ok">in the name corpus</span>'
        : (top ? '<span class="pill">best match</span>' : '<span class="pill bad">no match</span>')) +
      '</div><div class="card-body">';

    if (top) {
      html += '<div class="answer"><div class="answer-main">' +
        '<p class="answer-big mm">' + esc(top.mm) + '</p>' +
        '<p class="answer-sub">' + esc(E.normENwords(text).split(' ').map(E.titleCase).join(' ')) + '</p>' +
        '</div><button class="copy-btn" data-copy="' + esc(top.mm) + '">' + ICO.copy + 'Copy</button></div>';

      if (r.candidates.length > 1) {
        html += '<div style="margin-top:16px"><div class="card-head" style="background:none;border:0;padding:0 0 8px">' +
          '<h2>Other possible spellings</h2></div><div class="variants">' +
          r.candidates.slice(1).map(function (c) {
            return '<button class="variant mm' + (c.source === 'corpus' ? ' is-corpus' : '') +
              '" data-copy="' + esc(c.mm) + '">' + esc(c.mm) +
              (c.source === 'corpus' ? '<span class="tag">known name</span>' : '') + '</button>';
          }).join('') + '</div>' +
          '<p class="prose" style="margin:10px 0 0;font-size:12.5px">Burmese syllables can share one English spelling, ' +
          'so more than one Burmese name can be written the same way in English. Pick the one you know is right.</p></div>';
      }
    } else {
      html += msgHtml('bad', 'No Burmese spelling could be built from this. ' +
        (r.unknown.length ? 'Unrecognised: <b>' + esc(r.unknown.join(', ')) + '</b>' : ''));
    }

    if (r.extra.length) {
      html += '<div style="margin-top:16px"><div class="card-head" style="background:none;border:0;padding:0 0 8px">' +
        '<h2>From the bundled name dictionary</h2></div><div class="variants">' +
        r.extra.map(function (mm) {
          return '<button class="variant mm" data-copy="' + esc(mm) + '">' + esc(mm) + '</button>';
        }).join('') + '</div></div>';
    }
    html += '</div></div>';

    html += validationCard(text);

    if (r.tokens.length) {
      html += '<div class="card"><div class="card-head"><h2>Syllable by syllable</h2></div><div class="card-body">' +
        '<table class="syl-table"><thead><tr><th class="syl-n">#</th><th>English</th><th>Burmese syllables</th></tr></thead><tbody>' +
        r.tokens.map(function (t, i) {
          return '<tr><td class="syl-n">' + (i + 1) + '</td>' +
            '<td style="font-weight:600">' + esc(E.titleCase(t.rom)) + '</td>' +
            '<td>' + (t.known
              ? '<div class="syl-roms">' + t.sylls.slice(0, 8).map(function (s, j) {
                return '<span class="syl-rom mm' + (j === 0 ? ' first' : '') + '" style="font-size:16px">' + esc(s) + '</span>';
              }).join('') + '</div>'
              : '<span class="syl-bad">not a known Burmese romanisation</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }
    html += genderCard(text);
    return html;
  }

  /* ----- validation ----- */
  function validationCard(text) {
    var v = E.validate(text);
    var label = { known: 'Correct — a recorded name', plausible: 'Looks valid', problem: 'Needs attention', empty: '—' }[v.level] || '';
    var pill = { known: 'ok', plausible: 'ok', problem: 'bad' }[v.level] || '';
    return '<div class="card"><div class="card-head"><h2>Name check</h2>' +
      '<span class="pill ' + pill + '">' + esc(label) + '</span></div>' +
      '<div class="card-body tight"><div class="msgs" style="margin-top:8px">' +
      v.messages.map(function (m) { return msgHtml(m.kind, m.text); }).join('') +
      '</div></div></div>';
  }

  /* ----- syllable table (Burmese side) ----- */
  function syllableCard(parts) {
    return '<div class="card"><div class="card-head"><h2>Syllable by syllable</h2>' +
      '<span class="pill">' + parts.length + ' syllable' + (parts.length > 1 ? 's' : '') + '</span></div>' +
      '<div class="card-body"><table class="syl-table"><thead><tr>' +
      '<th class="syl-n">#</th><th>Syllable</th><th>Spellings in use</th></tr></thead><tbody>' +
      parts.map(function (p, i) {
        return '<tr><td class="syl-n">' + (i + 1) + '</td>' +
          '<td class="syl-mm">' + esc(p.mm) + '</td><td>' +
          (p.known
            ? '<div class="syl-roms">' + p.roms.slice(0, 10).map(function (r, j) {
              return '<span class="syl-rom' + (j === 0 ? ' first' : '') + '">' + esc(E.titleCase(r)) + '</span>';
            }).join('') + '</div>'
            : '<span class="syl-bad">not a known name syllable</span>') +
          '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* ----- gender hint ----- */
  function genderCard(name) {
    var g = E.gender(name);
    if (!g || !g.total) return '';
    var m = g.male, f = g.female, tot = m + f;
    var pm = Math.round(m / tot * 100), pf = 100 - pm;
    var label = g.label === 'male' ? 'Usually a man\u2019s name'
      : g.label === 'female' ? 'Usually a woman\u2019s name' : 'Used for either';
    return '<div class="card"><div class="card-head"><h2>Who uses this name</h2>' +
      '<span class="pill">' + esc(g.confidence) + '</span></div><div class="card-body tight">' +
      '<p style="margin:10px 0 0;font-weight:600">' + esc(label) + '</p>' +
      '<div class="meter"><span class="m" style="width:' + pm + '%"></span>' +
      '<span class="f" style="width:' + pf + '%"></span></div>' +
      '<div class="meter-legend">' +
      '<span><i class="dot" style="background:#2f7df0"></i>Male <b>' + pm + '%</b></span>' +
      '<span><i class="dot" style="background:#e0609b"></i>Female <b>' + pf + '%</b></span>' +
      '</div>' +
      '<p class="prose" style="margin:10px 0 0;font-size:12.5px">From a list of ' +
      nf(E.meta().counts.genderNames) + ' Myanmar first names, matched on ' + esc(g.basis) +
      '. Many Myanmar names are used by anyone \u2014 treat this as a hint, not a rule.</p>' +
      '</div></div>';
  }

  /* =================================================================
     View: dictionary
     ================================================================= */
  var dictLimit = 60, dictQ = '';
  function viewDict(q) {
    setTab('dict');
    dictQ = q || ''; dictLimit = 60;
    var m = E.meta();
    var html = '<div class="hero" style="padding:22px 0 0">' +
      '<h1>Name dictionary</h1>' +
      '<p class="hero-sub">Every one of the ' + nf(m.counts.names) +
      ' Myanmar names in the corpus, with all ' + nf(m.counts.pairs) +
      ' spellings people actually use. Search in either script.</p></div>' +
      dock('dq', dictQ, 'Search names \u2014 Thida, \u1019\u103C\u1004\u1037\u103A, Aung \u2026') +
      '<div id="dout"></div>';
    view.innerHTML = '<div class="view">' + html + '</div>';
    $('dqNote').innerHTML = '<span>Matches the Burmese spelling and every English spelling on record.</span>';
    wireQ('dq', function (val) {
      dictQ = val; dictLimit = 60;
      var h = val ? '#/dict/' + encodeURIComponent(val) : '#/dict';
      if (location.hash !== h) history.replaceState(null, '', h);
      renderDict();
    });
    renderDict();
  }

  function renderDict() {
    var out = $('dout'); if (!out) return;
    if (!dictQ.trim()) {
      out.innerHTML = '<div class="empty">' + ICO.none +
        '<p class="empty-title">Start typing a name</p>' +
        '<p class="empty-sub">Burmese script or English letters \u2014 both work.</p></div>';
      return;
    }
    var res = E.searchNames(dictQ, dictLimit);
    if (!res.total) {
      out.innerHTML = '<div class="empty">' + ICO.none +
        '<p class="empty-title">No name matches \u201c' + esc(dictQ) + '\u201d</p>' +
        '<p class="empty-sub">The corpus holds recorded names only \u2014 try the Name tab to build a spelling from syllables.</p></div>';
      return;
    }
    var html = '<div class="results-head"><span>' + nf(res.total) + ' name' +
      (res.total > 1 ? 's' : '') + '</span>' +
      (res.total > res.items.length ? '<span>showing ' + nf(res.items.length) + '</span>' : '') + '</div>';
    html += '<ul class="list">' + res.items.map(function (n) {
      return '<li><a class="row" href="#/name/' + n.idx + '"><span class="row-body">' +
        '<span class="row-mm">' + esc(n.mm) + '</span>' +
        '<span class="row-name">' + esc(n.spellings[0]) + '</span>' +
        '<span class="row-sub">' + (n.spellings.length > 1
          ? esc(n.spellings.slice(1, 5).join(' \u00b7 ')) +
            (n.spellings.length > 5 ? ' \u00b7 +' + (n.spellings.length - 5) + ' more' : '')
          : 'one recorded spelling') + '</span>' +
        '</span><span class="row-go">' + ICO.go + '</span></a></li>';
    }).join('') + '</ul>';
    if (res.total > res.items.length)
      html += '<button class="more-btn" id="moreBtn">Show more</button>';
    out.innerHTML = html;
    var mb = $('moreBtn');
    if (mb) mb.addEventListener('click', function () { dictLimit += 120; renderDict(); });
  }

  /* =================================================================
     View: one name
     ================================================================= */
  function viewOneName(idx) {
    setTab('dict');
    var n = E.nameAt(idx);
    if (!n) { view.innerHTML = '<div class="empty"><p class="empty-title">Name not found</p></div>'; return; }
    var r = E.mm2en(n.mm);
    var html = '<a class="back-link" href="#/dict' + (dictQ ? '/' + encodeURIComponent(dictQ) : '') + '">' +
      ICO.back + 'Back to the dictionary</a>' +
      '<div class="card" style="margin-top:4px"><div class="card-head"><h2>Recorded name</h2>' +
      '<span class="pill ok">in the corpus</span></div><div class="card-body">' +
      '<div class="answer"><div class="answer-main">' +
      '<p class="answer-big mm">' + esc(n.mm) + '</p>' +
      '<p class="answer-sub">' + esc(n.spellings[0]) + '</p></div>' +
      '<button class="copy-btn" data-copy="' + esc(n.mm) + '">' + ICO.copy + 'Copy</button></div>' +
      '<div style="margin-top:16px"><div class="card-head" style="background:none;border:0;padding:0 0 8px">' +
      '<h2>All ' + n.spellings.length + ' recorded spelling' + (n.spellings.length > 1 ? 's' : '') + '</h2></div>' +
      '<div class="variants">' + n.spellings.map(function (s) {
        return '<button class="variant is-corpus" data-copy="' + esc(s) + '">' + esc(s) + '</button>';
      }).join('') + '</div></div></div></div>';
    html += syllableCard(r.syllables);
    html += genderCard(n.spellings[0]);
    view.innerHTML = '<div class="view">' + html + '</div>';
    wireCopy(view);
    window.scrollTo(0, 0);
  }

  /* =================================================================
     View: text tools
     ================================================================= */
  function viewText() {
    setTab('text');
    view.innerHTML = '<div class="view">' +
      '<div class="hero" style="padding:22px 0 0"><h1>Text tools</h1>' +
      '<p class="hero-sub">Convert between Zawgyi and Unicode, and tidy Myanmar text that came ' +
      'from an old system \u2014 zero-width characters, repeated marks, wrong normalisation.</p></div>' +
      '<div class="card"><div class="card-head"><h2>Zawgyi \u2194 Unicode</h2>' +
      '<span class="pill" id="zgPill">\u2014</span></div><div class="card-body">' +
      '<div class="ta-grid">' +
      '<div class="ta-box"><label for="tIn">Input</label>' +
      '<textarea id="tIn" placeholder="Paste Myanmar text here" spellcheck="false"></textarea></div>' +
      '<div class="ta-box"><label for="tOut">Output</label>' +
      '<textarea id="tOut" readonly placeholder="Result appears here" spellcheck="false"></textarea></div>' +
      '</div>' +
      '<div class="tool-bar">' +
      '<button class="btn btn-primary" id="bAuto">Auto fix \u2192 Unicode</button>' +
      '<button class="btn" id="bZ2U">Zawgyi \u2192 Unicode</button>' +
      '<button class="btn" id="bU2Z">Unicode \u2192 Zawgyi</button>' +
      '<button class="btn" id="bClean">Clean up only</button>' +
      '<button class="btn" id="bCopy">' + ICO.copy + 'Copy output</button>' +
      '<button class="btn" id="bSwap">Output \u2192 input</button>' +
      '</div><div class="msgs" id="tMsgs" style="margin-top:12px"></div>' +
      '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Syllable breakdown</h2></div>' +
      '<div class="card-body"><p class="prose" style="margin:0 0 10px">Burmese text split into syllables, ' +
      'the same way the name tools split it.</p><div id="tSyl" class="variants"></div></div></div>' +
      '</div>';

    var tin = $('tIn'), tout = $('tOut');
    function refresh() {
      var s = tin.value;
      var score = E.isZawgyi(s);
      $('zgPill').className = 'pill ' + (score ? 'warn' : (/[\u1000-\u109F]/.test(s) ? 'ok' : ''));
      $('zgPill').textContent = !/[\u1000-\u109F]/.test(s) ? 'no Myanmar text'
        : (score ? 'looks like Zawgyi' : 'looks like Unicode');
      var syl = E.sylbreak(score ? E.toUnicode(s) : s);
      $('tSyl').innerHTML = syl.length
        ? syl.slice(0, 400).map(function (x) {
            return '<span class="variant mm" style="cursor:default">' + esc(x) + '</span>';
          }).join('')
        : '<span class="prose">\u2014</span>';
    }
    function setOut(text, notes) {
      tout.value = text;
      $('tMsgs').innerHTML = notes && notes.length
        ? notes.map(function (n) { return msgHtml('ok', n); }).join('')
        : msgHtml('hint', 'Nothing needed changing.');
    }
    tin.addEventListener('input', refresh);
    $('bAuto').addEventListener('click', function () {
      var r = E.cleanText(tin.value); setOut(r.text, r.notes);
    });
    $('bZ2U').addEventListener('click', function () {
      setOut(E.toUnicode(tin.value), ['converted Zawgyi to Unicode']);
    });
    $('bU2Z').addEventListener('click', function () {
      setOut(E.toZawgyi(tin.value), ['converted Unicode to Zawgyi']);
    });
    $('bClean').addEventListener('click', function () {
      var s = tin.value.normalize('NFC')
        .replace(/[\u00AD\u200B\u200C\u200D\u2060\uFEFF\u00A0]/g, '')
        .replace(/([\u102B-\u103E\u1037\u1038\u103A\u1039])\1+/g, '$1')
        .replace(/[ \t]+/g, ' ').trim();
      setOut(s, ['normalised, zero-width characters and repeated marks removed']);
    });
    $('bCopy').addEventListener('click', function () { copy(tout.value); });
    $('bSwap').addEventListener('click', function () {
      tin.value = tout.value; refresh(); tout.value = '';
    });
    refresh();
  }

  /* =================================================================
     View: sources
     ================================================================= */
  var SOURCES = [
    ['ye-kyaw-thu/myRoman', 'https://github.com/ye-kyaw-thu/myRoman',
      'Burmese romanisation corpora. The person-name file is the backbone of this site: 100,121 lines pairing a Myanmar name with a spelling people use.',
      'Apache-2.0', 'free'],
    ['Rabbit-Converter/Rabbit', 'https://github.com/Rabbit-Converter/Rabbit',
      'The Zawgyi \u2194 Unicode conversion rules, bundled as assets/rabbit.js.', 'WTFPL', 'free'],
    ['trhura/python-myanmar', 'https://github.com/trhura/python-myanmar',
      'Myanmar text processing library \u2014 reference for syllable handling and encoding conversion.', 'MIT', 'free'],
    ['ageekdev/myanmar-name-converter-flutter', 'https://github.com/ageekdev/myanmar-name-converter-flutter',
      'Two-way name converter for Flutter \u2014 reference for the conversion approach.', 'MIT', 'free'],
    ['myanmaropenwordnet/mya2rom', 'https://github.com/myanmaropenwordnet/mya2rom',
      'Scholarly romanisation of Myanmar script (IPA, MLCTS) \u2014 consulted for the syllable rules.',
      'CC BY-SA 4.0', 'careful'],
    ['MgHla/Myanmar-Name_en-2-mm', 'https://github.com/MgHla/Myanmar-Name_en-2-mm',
      '12,005 English \u2192 Myanmar name pairs. The file is included unmodified at data/sources/ as the licence requires; it is read, not rewritten.',
      'CC BY-NC-ND 4.0', 'careful'],
    ['aungkoman \u2014 Myanmar Name Dictionary', 'https://gist.github.com/aungkoman/9279180344ab2e1e2ad0d56262fedb31',
      'Syllable dictionary, 1,498 pairs in both directions.', 'no licence stated', 'none'],
    ['saturngod/myanmar_names', 'https://github.com/saturngod/myanmar_names',
      'Syllable pairs derived from myRoman, 1,089 unique.', 'no licence stated', 'none'],
    ['Michael95-m/myanmar_names', 'https://github.com/Michael95-m/myanmar_names',
      'Rule-based converter with 2,924 syllable pairs in both directions.', 'no licence stated', 'none'],
    ['L16H7/Myanmar_Names', 'https://github.com/L16H7/Myanmar_Names',
      '3,020 male and 2,304 female Myanmar first names \u2014 the basis of the "who uses this name" hint.',
      'no licence stated', 'none'],
    ['Pyidaungsu font', 'https://github.com/hypertant/fonts/tree/main/apps/Pyidaungsu',
      'The Myanmar typeface this site is set in, bundled at assets/fonts/.', 'SIL OFL 1.1', 'free']
  ];

  function viewAbout() {
    setTab('about');
    var m = E.meta();
    var html = '<div class="hero" style="padding:22px 0 0"><h1>Where the data comes from</h1>' +
      '<p class="hero-sub">Every source you asked for is credited below, with its licence. ' +
      'Original files are kept under <code>data/sources/</code> in the repository.</p></div>' +
      '<div class="card"><div class="card-head"><h2>What is in the index</h2></div>' +
      '<div class="card-body"><div class="stats" style="margin-top:0;justify-content:flex-start">' +
      '<span class="stat"><b>' + nf(m.counts.names) + '</b> Myanmar names</span>' +
      '<span class="stat"><b>' + nf(m.counts.pairs) + '</b> recorded spellings</span>' +
      '<span class="stat"><b>' + nf(m.counts.syllables) + '</b> syllables</span>' +
      '<span class="stat"><b>' + nf(m.counts.romTokens) + '</b> English syllable spellings</span>' +
      '<span class="stat"><b>' + nf(m.counts.extraNames) + '</b> dictionary name pairs</span>' +
      '<span class="stat"><b>' + nf(m.counts.genderNames) + '</b> gendered first names</span>' +
      '</div><p class="prose" style="margin:14px 0 0">Index built ' + esc(m.built) +
      '. Everything runs in your browser \u2014 no name you type is sent anywhere.</p></div></div>' +

      '<div class="card"><div class="card-head"><h2>Sources</h2></div><div class="card-body">' +
      '<table class="src-table"><thead><tr><th>Source</th><th>What it contributes</th><th>Licence</th></tr></thead><tbody>' +
      SOURCES.map(function (s) {
        return '<tr><td style="font-weight:600"><a href="' + esc(s[1]) + '" target="_blank" rel="noopener">' +
          esc(s[0]) + '</a></td><td class="prose" style="margin:0">' + esc(s[2]) + '</td>' +
          '<td><span class="lic ' + s[4] + '">' + esc(s[3]) + '</span></td></tr>';
      }).join('') + '</tbody></table></div></div>' +

      '<div class="card"><div class="card-head"><h2>Licence notes</h2></div><div class="card-body prose">' +
      '<p>This site is non-commercial and is published for reference and study.</p>' +
      '<ul>' +
      '<li><b>myRoman</b> (Apache-2.0) supplies the name corpus. Attribution is required and given here.</li>' +
      '<li><b>MgHla</b> is CC BY-NC-ND 4.0: no derivatives and non-commercial. Its CSV is shipped byte-for-byte at ' +
      '<code>data/sources/MgHla_MyanmarName-en-mm.csv</code> with its licence text; no adapted copy is distributed.</li>' +
      '<li><b>mya2rom</b> is CC BY-SA 4.0. Its rules were consulted, not copied into the shipped index.</li>' +
      '<li>Four sources \u2014 the aungkoman gist, saturngod, Michael95-m and L16H7 \u2014 state no licence, which in most ' +
      'countries means the author keeps all rights. They are credited here and used on request of this site\u2019s owner; ' +
      'any author who would rather not be included can ask for removal.</li>' +
      '</ul>' +
      '<h3>How the conversion works</h3>' +
      '<p>A Burmese name is split into syllables with the <i>sylbreak</i> rules, each syllable is looked up in a table of ' +
      'spellings built from the corpus, and the exact name is checked against the corpus itself. Going the other way, the ' +
      'English letters are split into known romanised syllables and mapped back; candidates that form a recorded name are ' +
      'ranked first. Where several Burmese syllables share one English spelling, all of them are offered.</p>' +
      '</div></div>';
    view.innerHTML = '<div class="view">' + html + '</div>';
    window.scrollTo(0, 0);
  }

  /* =================================================================
     routing
     ================================================================= */
  function route() {
    if (!ready) return;
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('/');
    if (parts[0] === 'dict') { viewDict(parts[1] ? decodeURIComponent(parts.slice(1).join('/')) : ''); }
    else if (parts[0] === 'name') { viewOneName(parseInt(parts[1], 10)); }
    else if (parts[0] === 'text') { viewText(); }
    else if (parts[0] === 'about') { viewAbout(); }
    else if (parts[0] === 'q') { viewName(parts[1] ? decodeURIComponent(parts.slice(1).join('/')) : ''); }
    else { viewName(''); }
  }

  window.addEventListener('hashchange', route);
  load();
})();
