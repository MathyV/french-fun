# French=FUN 🇫🇷

A playful, Duolingo-style practice app for French school tests (*proefwerken*). The name
**French=FUN** is shown in the UI and the browser title. It runs entirely in the
browser and is hosted on GitHub Pages. There are no accounts, and progress is stored on the device.

**Status:** in development. Milestones 1 to 3 (foundation, content of proefwerk 1, core loop) are built;
proefwerk 1 is published.

## Documentation

- [Project plan](docs/PLAN.md): goals, architecture, exercise types, gamification
- [Exercise system](docs/EXERCISE-SYSTEM.md): exercise types per proefwerk, free choice
- [Feedback & explanations on mistakes](docs/FEEDBACK-AND-EXPLANATIONS.md)
- [Answer checker](docs/CHECKER.md): normalisation, outcome kinds, outcome policy
- [Practice round](docs/SESSION.md): round flow, XP, feedback model
- [Adding a proefwerk](docs/CONTENT-PIPELINE.md): the steps from studiewijzer to publishing, choosing exercises,
  the validator rules that commonly bite, and which ids must stay stable
- [Content schema](docs/CONTENT-SCHEMA.md): every content file and field
- [Progress storage](docs/PROGRESS.md): stored keys and versions, failure notices, migrations
- Scope per proefwerk: [Frans 2026-2027 Proefwerk 1](docs/scope/frans-2026-2027-proefwerk-1.md)

## Development

Requires Node `^24.0.0 || >=26.0.0` (scripts run with Node's type stripping).

| Command | Does |
|---|---|
| `npm run dev` | Dev server. Includes hidden (`visible: false`) proefwerken for preview. |
| `npm run build` | Production build into `dist/`. Hidden proefwerken are left out. |
| `npm run preview` | Serves the production build locally. |
| `npm test` | Vitest: the logic in `src/core` and the pure `.ts` files of `src/ui`. |
| `npm run check` | `svelte-check` and `tsc` (app, Node scripts, end-to-end tests). |
| `npm run validate-content` | Validates all files under `content/`. |
| `npm run build:e2e` | End-to-end build into `dist-e2e/` (`vite build --mode e2e`). Includes hidden proefwerken, so it is only for the end-to-end tests and is never deployed. |
| `npm run test:e2e` | Runs `build:e2e`, then the Playwright tests in `e2e/` in Chromium at a phone (360x780) and a desktop (1280x800) viewport. Every screen they visit is audited for layout and accessibility (`e2e/audit.ts`: no horizontal overflow, touch targets of 44px, text fields of 16px, named controls, headings). Screenshots of the main screens go to `e2e-screenshots/<viewport>/`. |

The end-to-end tests serve `dist-e2e/` through Playwright's request interception, so they need no web server or
open port. `@playwright/test` is pinned to an exact version because Playwright's browsers only work with the
version they belong to. Locally the browsers come from `PLAYWRIGHT_BROWSERS_PATH` (on NixOS the Nix
`playwright-test` package provides them; its `playwright` wrapper script names the path); CI installs Chromium
with `npx playwright install --with-deps chromium`.

Deployment: GitHub Actions deploys to GitHub Pages. In the repository, set Settings > Pages > Source to
GitHub Actions.

## Copyright

Course materials in `assets/` are private source material and are git-ignored. The app
contains only original wording; no images, texts or audio from the course are published.
