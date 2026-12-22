# Myanmar Name Toolkit

A browser tool for writing Myanmar names correctly, in either script.

**Live site:** https://lawimon2.github.io/myanmar-names/

Type a name in Burmese script or in English letters and you get:

- **the other spelling** — Burmese → English and English → Burmese
- **every spelling in use** — ဝင်း is written Win, Winn and Wynn; all of them are shown
- **a name check** — is this a recorded Myanmar name, is it merely plausible, or is a syllable wrong
- **the syllable breakdown** — each syllable with the spellings people use for it
- **a gender hint** — from a list of 4,919 Myanmar first names
- **Zawgyi ↔ Unicode** conversion and clean-up, on the Text tools tab
- **a searchable dictionary** of all 29,241 names

Everything runs in the browser. No name you type leaves your device.

## What is in the index

| | |
|---|---|
| Myanmar names | 29,241 |
| recorded name/spelling pairs | 100,104 |
| Myanmar syllables | 1,477 |
| English syllable spellings | 1,457 |
| extra name-dictionary pairs | 12,005 |
| gendered first names | 4,919 |

The index is one 2.7 MB JSON file (about 0.5 MB over the wire), loaded once per visit.

## How the conversion works

**Burmese → English.** The name is segmented into syllables with the *sylbreak* rules, then
each syllable is looked up in a table of romanisations built from the myRoman corpus. If the
whole name is in the corpus, its recorded spellings are shown first and marked as such;
otherwise a spelling is composed from the most common choice for each syllable.

**English → Burmese.** The letters are split into known romanised syllables (longest match,
so `aungkyawwin` works as well as `Aung Kyaw Win`), each is mapped back to the Burmese
syllables it can stand for, and candidates are ranked — a combination that forms a name
actually in the corpus wins. Where several Burmese syllables share one English spelling,
all of them are offered, because no algorithm can know which one was meant.

**Encoding detection.** Code points alone cannot always separate Zawgyi from Unicode: a real
Pali stack such as သစ္စာ uses U+1039 much as Zawgyi uses it for the asat. So the corpus
decides — whichever reading produces more real Myanmar name syllables is the reading that was
meant, with a varga check so legitimate stacks are not mistaken for Zawgyi. Measured over the
corpus: 0 false positives and 9 misses in 4,178 names.

## Layout

```
index.html              the page
assets/engine.js        conversion, validation, segmentation, encoding detection
assets/app.js           the interface
assets/styles.css       styling
assets/rabbit.js        Zawgyi ↔ Unicode rules (vendored, WTFPL)
assets/fonts/           Pyidaungsu, self-hosted
data/names.json         the compiled index
data/sources/           original source files and their licences
```

## Credits

Built on the work of others — see [Sources](https://lawimon2.github.io/myanmar-names/#/about)
in the app, and `NOTICE` in this repository, for the full list with licences. The name data
comes from [ye-kyaw-thu/myRoman](https://github.com/ye-kyaw-thu/myRoman) (Apache-2.0).

## Licence

See `LICENSE`. In short: the code here is MIT, the bundled data keeps its own licences, and
because one of the bundled dictionaries is CC BY-NC-ND 4.0 the site as a whole is for
non-commercial use.
