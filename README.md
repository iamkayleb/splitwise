# Fairshare

Split shared costs with friends and settle up in the fewest payments.

Fairshare is a phone-first web app. Create a group for a trip, a flat or a
dinner, record who paid for what, and it works out who owes whom. Everything
stays in your browser: no account, no sign-up, no server.

> **Status:** foundation only. The home screen is live; the features are being
> built issue by issue. See [`docs/PRODUCT.md`](docs/PRODUCT.md) for what the
> product is, what "working" means, and what is deliberately out of scope.

## Running it locally

Requires Node.js 20 or newer and pnpm.

```bash
pnpm install
pnpm dev
```

Then open http://localhost:5173.

| Command                                              | What it does                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------- |
| `pnpm test`                                          | Unit and logic tests (Vitest), with coverage                               |
| `pnpm lint` / `pnpm typecheck` / `pnpm format:check` | Static checks                                                              |
| `pnpm build && pnpm start`                           | Build the site and serve it at http://localhost:3000                       |
| `pnpm test:e2e`                                      | Browser journeys and design conformance (Playwright), against `pnpm start` |

## How work gets done here

This repository is built mostly by AI coding agents, driven by the
[iamkayleb/Workflows](https://github.com/iamkayleb/Workflows) pipeline:

1. **An issue describes one small change**, in the format below.
2. **Labelling it `agent:claude` or `agent:cursor` (plus `ready:agent`)**
   starts the pipeline: a pull request is opened and an agent works on it.
3. **Keepalive** keeps the agent going round by round until every task and
   acceptance criterion is checked off and the checks are green.
4. **You merge.** After the merge, the verifier checks the result against the
   issue's acceptance criteria.

Every pull request must pass:

- **CI**: lint, formatting, type check and unit tests;
- **UI Acceptance**: the Playwright journeys tagged `[AC-n]`, plus the design
  conformance suite, which checks every screen listed in
  `design-system/spec.json` for a dark background, readable contrast, 44px tap
  targets and no sideways scrolling at phone width;
- **Gate**: the pipeline's own checks.

### Issue format

Write issues with these sections, in this order:

- **Why**: the problem, with file and line references where they exist.
- **Scope**: what this change does, in a sentence or two.
- **Non-Goals**: what it must not do (always including anything in
  `docs/PRODUCT.md`'s "Not to build" list that it is close to).
- **Tasks**: checkboxes, each naming the exact file it touches.
- **Acceptance Criteria**: checkboxes, `[AC-n] <journey> — asserted in
<test file>`, ending with "`pnpm test`, `pnpm lint` and `pnpm typecheck` all
  pass".
- **Implementation Notes**: starting with "Read `docs/PRODUCT.md` first", then
  the patterns to follow and the traps to avoid.

## Deployment

Every push to `main` publishes the app to GitHub Pages
(`.github/workflows/deploy-pages.yml`). One-time setup: **Settings → Pages →
Build and deployment → Source: GitHub Actions**.

## Repository layout

The app lives in `src/`, `e2e/`, `tests/` and the config files at the root.
Everything under `.github/`, `scripts/`, `tools/`, `config/` and most of
`design-system/` is the agent pipeline, copied from the Workflows consumer
template; change those in Workflows, not here.
