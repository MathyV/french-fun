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
   (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md)).
   PDF text is extracted locally with `pdfjs-dist`, installed in a temp dir and not part of the project.
5. **Validate**: `npm run validate-content` checks every file against the schemas and the cross-file checks
   (ids, topics, references between files). It reports every problem as file plus JSON path and exits non-zero
   if there is any. CI runs it before the build.
   TODO: also check that every verb conjugates in every required tense and that templates only reference
   existing data, once the engines and templates exist.
6. **Review**: you preview the proefwerk with `npm run dev`, which includes hidden proefwerken, and spot-check
   a generated sample session.
7. **Publish**: set `"visible": true` in `content/index.json`. Then commit and push, and GitHub Pages deploys.

Content that builds on earlier proefwerken (e.g. "déjà vu" vocab) can be
referenced by id instead of duplicated.
