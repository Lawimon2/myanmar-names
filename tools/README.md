# tools

How `data/names.json` is made and checked. Node 18 or later, no dependencies.

## Build the index

Download the source files into one directory:

| file name | from |
|---|---|
| `myroman-person-name.txt` | `ye-kyaw-thu/myRoman` → `person-name/person-name.ver1.0.txt` |
| `gist-aungkoman.py` | the aungkoman gist `9279180344ab2e1e2ad0d56262fedb31` |
| `mich-mm2en.json`, `mich-en2mm.json` | `Michael95-m/myanmar_names` → `data/` |
| `saturngod-word.tsv` | `saturngod/myanmar_names` → `word.tsv` |
| `mghla-en-mm.csv` | `MgHla/Myanmar-Name_en-2-mm` → `MyanmarName-en-mm.csv` |
| `l16h7-males.txt`, `l16h7-females.txt` | `L16H7/Myanmar_Names` → `sorted males.txt`, `sorted females.txt` |

Then:

```
node --max-old-space-size=8192 tools/build-index.js <source-dir> data
```

It prints the record counts and the raw and gzipped size of the result.

To build an index you can use commercially, drop every source but
`myroman-person-name.txt` — the extra dictionaries only add syllable variants
and the gender hint, and the toolkit works without them.

## Check the engine

```
node --max-old-space-size=4096 tools/test-engine.js .
```

Runs segmentation, conversion in both directions, round trips over the whole
corpus, validation, encoding detection and search. Exits non-zero on failure.
