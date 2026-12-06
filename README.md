# French=FUN 🇫🇷

A playful, Duolingo-style practice app for French school tests (*proefwerken*). The name
**French=FUN** is shown in the UI and the browser title. It runs entirely in the
browser and is hosted on GitHub Pages. There are no accounts, and progress is stored on the device.

**Status:** in development. Milestones 1 to 3 (foundation, content of proefwerk 1, core loop) are built;
proefwerk 1 is still hidden (`visible: false`) pending the owner's review of its content.

## Documentation

- [Project plan](docs/PLAN.md): goals, architecture, exercise types, gamification
- [Exercise system](docs/EXERCISE-SYSTEM.md): exercise types per proefwerk, free choice
- [Feedback & explanations on mistakes](docs/FEEDBACK-AND-EXPLANATIONS.md)
- [Answer checker](docs/CHECKER.md): normalisation, outcome kinds, outcome policy
- [Practice round](docs/SESSION.md): round flow, XP, feedback model
- [Content pipeline](docs/CONTENT-PIPELINE.md): how to add a new proefwerk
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
| `npm run check` | `svelte-check` and `tsc`. |
| `npm run validate-content` | Validates all files under `content/`. |

Deployment: GitHub Actions deploys to GitHub Pages. In the repository, set Settings > Pages > Source to
GitHub Actions.

## Copyright

Course materials in `assets/` are private source material and are git-ignored. The app
contains only original wording; no images, texts or audio from the course are published.
