# Dictionary data

The offline English–Persian dictionary is built from two parts.

## Wiktionary extract

`source/en-fa-enwiktionary.txt` is the English–Persian word list published by the
[open-dsl-dict/wiktionary-dict](https://github.com/open-dsl-dict/wiktionary-dict) project
(file `src/en-fa-enwiktionary.txt`, version 20150102).

- Source: English Wiktionary, collected by Matthias Buchmeier
- Size in the upstream header: 10,283 English glosses and 13,300 Persian translations
- License: Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0) and the GNU Free Documentation License
- Upstream URL noted in the file: http://en.wiktionary.org/wiki/User:Matthias_Buchmeier

That extract is included here unmodified, apart from dropping a download-page header that was not part of the dictionary. The built database is a derived work. If you redistribute `assets/dictionary.db` or the extract, keep this attribution and the same license.

## Supplement

`source/supplement.tsv` is an original list of additional learner headwords and everyday meanings written for this project. It fills gaps in the 2015 extract (for example modern words such as `resilient`). Those rows are not taken from the Wiktionary file.

`shared/scripts/build-dictionary.ts` merges both, normalizes spelling for search, and writes `mobile-app/assets/dictionary.db`.
