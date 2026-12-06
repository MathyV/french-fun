# Content pipeline: adding a new proefwerk (or subject)

## Copyright rules (always)

- `assets/` is **git-ignored** and never published.
- Nothing visual or audio from the book goes into the app: no images, scans, layouts or recordings.
- Facts are used as data: word ↔ translation, gender, conjugation rules.
- Example sentences, texts and exercises are **always newly written**, never copied.
- Pronunciation comes from the browser's own text-to-speech.

## Steps

1. **Drop the assets** in `assets/<schoolyear>/<proefwerk-N>/` (for subjects other than French, use `assets/<subject>/<schoolyear>/<proefwerk-N>/`): the course PDF(s) and photos of the studiewijzer.
2. **Scope document**: Claude transcribes the studiewijzer into
   `docs/scope/<subject>-<schoolyear>-<proefwerk-N>.md`. Every "Ik kan …" row is mapped
   to book pages, and each row is marked in-scope, out-of-scope or unclear.
   **You confirm the scope.**
3. **Extraction**: Claude reads the referenced pages and fills
   `content/<subject>/<schoolyear>/<proefwerk-N>/*.json` following the schema
   (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md)).
   PDF text is extracted locally with `pdfjs-dist`, installed in a temp dir and not part of the project.
4. **Validate**: `npm run validate-content` checks the schema, duplicates,
   that every verb conjugates in every required tense, and that templates only
   reference existing data.
5. **Review**: you spot-check a generated sample session (`npm run sample -- <proefwerk>`).
6. **Register** the proefwerk under its subject in `content/index.json` (title, visible yes/no, current). Then commit and push, and GitHub Pages deploys.

Content that builds on earlier proefwerken (e.g. "déjà vu" vocab) can be
referenced by id instead of duplicated.

## A new subject

1. Add the subject to `content/index.json` (name, icon).
2. Content goes in `content/<subject>/…`. Generic generators (vocab, theory, mapping, reading, phrases)
   work immediately.
3. If the subject needs its own logic (like French conjugation), add a module in `src/subjects/<subject>/`
   that registers its generators and error diagnosis.
