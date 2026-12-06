# Content pipeline: adding a new proefwerk

## Copyright rules (always)

- `assets/` is **git-ignored** and never published.
- Nothing visual or audio from the book goes into the app: no images, scans, layouts or recordings.
- Facts are used as data: word ↔ translation, gender, conjugation rules.
- Example sentences, texts and exercises are **always newly written**, never copied.
- Pronunciation comes from the browser's own text-to-speech.

## Steps

1. **Drop the assets** in `assets/<schoolyear>/<proefwerk-N>/`: the course PDF(s) and photos of the studiewijzer.
2. **Scope document**: Claude transcribes the studiewijzer into
   `docs/scope/frans-<schoolyear>-<proefwerk-N>.md`. Every "Ik kan …" row is mapped
   to book pages, and each row is marked in-scope, out-of-scope or unclear.
   **You confirm the scope.**
3. **Register** the proefwerk in `content/index.json` with `"visible": false` (and `current` as wanted). The
   validator rejects a content folder that is not registered, so this comes before extraction and validation.
   A hidden proefwerk is not deployed: `npm run build` leaves it out and its title is not published.
4. **Extraction**: Claude reads the referenced pages and fills
   `content/<schoolyear>/<proefwerk-N>/*.json` following the schema
   (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md)):
   1. **Text per book page.** PDF text is extracted locally with `pdfjs-dist`, installed in a temp dir and not
      part of the project, one text per book page. The scope document gives the offset between PDF page and book
      page per PDF, so every item can record its book `page`.
   2. **One fragment per section.** Each En route (studiewijzer section) is extracted on its own into vocab,
      verbs, phrases and rule cards with theory questions, limited to the pages and rows the scope document marks
      in scope.
   3. **Integration.** The fragments are merged into one proefwerk folder: an item that occurs in two sections
      becomes one item (one id, the first page, one topic), rule cards on the same rule are merged with all their
      examples and questions, `related` links are added across sections, and examples that come close to a
      sentence of the book are rewritten.
   4. **Exercises.** `exercises.json` declares the exercise types over the existing generators. Every exercise and
      every topic it covers needs at least 4 items, which decides how words are grouped into tiles.
   5. **Review document.** Claude reports the merges, the additions one section found and another did not list,
      the rewrites and the open questions, for your review.
5. **Validate**: `npm run validate-content` checks every file against the schemas and the cross-file checks
   (ids, topics, references between files, rule card ids against the engines' rule ids), then runs every
   exercise through its generator: the config, the interactions, the minimum number of items per exercise and per
   topic, that every item builds, and that every rule the exercise can diagnose has a rule card. It reports every
   problem as file plus JSON path and exits non-zero if there is any. CI runs it before the build.
   `tests/ui-round-smoke.test.ts` also plays whole rounds of every exercise on the real content.
   TODO: also check that templates only reference existing data, once templates exist.
6. **Review**: you review the content and preview the proefwerk with `npm run dev`, which includes hidden
   proefwerken, and spot-check a few rounds of every exercise.
7. **Publish**: set `"visible": true` in `content/index.json`. Then commit and push, and GitHub Pages deploys.

Content that builds on earlier proefwerken (e.g. "déjà vu" vocab) can be
referenced by id instead of duplicated.
