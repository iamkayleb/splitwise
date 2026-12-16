# Fairshare — what this product is

> **Read this before writing a line of code in this repository.** An issue tells
> you what to build. This tells you what you are building it *for*, and it
> overrides anything an issue implies about direction. If an issue asks for
> something this document lists under "Not to build", say so on the pull request
> and stop; do not build it quietly.

---

## The product in one paragraph

Friends share costs: a trip, a flat, a dinner. One person pays the hotel,
another the taxi, a third the groceries. Fairshare lets them record who paid for
what, in a group, on a phone, and then tells them who owes whom, reduced to the
**fewest payments** that settle everything. It is a web app that runs entirely
in the browser: no account, no sign-up, no server. It is hosted free on GitHub
Pages.

## Who it is for

Small groups (2–12 people) who are together, or have just been, and want to
settle up without a spreadsheet. One person usually keeps the group on their
phone and reads out or shares the result.

## What "working" means

A person can, on a 390px-wide phone screen and without instructions:

1. create a group and name the people in it;
2. add an expense: what it was, how much, who paid, and who it was for;
3. see each person's balance (owed or owing) that adds up to zero across the
   group;
4. see the settle-up plan: the fewest payments that bring every balance to zero;
5. close the browser, come back later, and find everything still there.

Everything else is secondary to those five.

---

## Not to build

Each of these is a reasonable idea, and each one is out of scope until this
section changes. An issue asking for one is off-thesis.

- **Accounts, login, or a backend.** Data stays in the browser. Nothing is sent
  anywhere.
- **Syncing between devices or people.** One phone holds a group. (Sharing a
  read-only *summary*, as text, is in scope; live sharing is not.)
- **Real payments** (bank, card, mobile money). Fairshare says who should pay
  whom; it never moves money.
- **Currency conversion.** A group has one currency, chosen when it is created.
- **Receipt scanning, notifications, analytics, ads.**
- **A light theme.** One mode, dark.

---

## Rules every change follows

### Money

- Amounts are stored as **integers in minor units** (cents, kobo). Never store a
  floating-point amount: `0.1 + 0.2 !== 0.3`, and a split that is off by a cent
  is a bug a person will see.
- **One helper formats money, everywhere** (it will live in `src/lib/money.ts`).
  The same amount must never appear two ways on two screens.
- When an amount does not split evenly, the leftover cents go to named people in
  a stated, tested order. No cent is created or lost: the shares of an expense
  always add up to the expense.

### Logic lives apart from screens

- Calculations (balances, splits, the settle-up plan) are **pure functions in
  `src/lib/`**, with no React and no browser APIs, tested with Vitest. A screen
  calls them; it never re-implements them.
- Browser storage is reached only through one module (it will live in
  `src/lib/storage.ts`), and the stored data carries a version number, so a
  later change can read what an earlier version saved.

### Design

- The app is **dark, one mode**, built **only from design tokens**: `bg-bg`,
  `bg-surface`, `bg-panel`, `text-ink`, `text-muted`, `border-default`,
  `rounded-card`, `bg-accent`, `text-accent-contrast`, `rounded-btn`,
  `text-ds-*`, `p-card`. The full list is in `design-system/spec.json` under
  `tokens`, and the values are in `design-system/tailwind-preset.js`.
- **Never** raw Tailwind palette classes (`slate-*`, `gray-*`, `emerald-*`,
  `white`, `black`, ...) or arbitrary colours (`bg-[#123456]`).
  `tests/design-tokens.test.ts` fails the build on them.
- **Phone first**, designed at 390×844. Every tap target is at least 44px tall.
  Nothing scrolls sideways.
- **Every screen a person can reach is listed in `routes.enforced` in
  `design-system/spec.json`.** `e2e/conformance.spec.ts` then checks its
  background, contrast, tap targets and width in a real browser on every pull
  request. A new screen that is not listed there is not checked by anything.
- **No dead ends.** Every empty list says what is missing and, when there is a
  next step, offers it. Every error says what to do about it.

### Tests and acceptance criteria

- Criteria are written as **journeys**: what a person can do, not what a
  screen contains. "A person adds a dinner paid by Ada for three people and sees
  Ada owed two-thirds of it" is a criterion. "The form has an amount field" is
  not; it can be true of a form that does not work.
- Each criterion is tagged `[AC-n]` in the title of the test that proves it.
  Browser journeys go in `e2e/*.spec.ts` (Playwright); calculations go in
  `src/**/*.test.ts` (Vitest). The UI acceptance lane reports each `[AC-n]` on
  the pull request.
- Do not restate the design rules as criteria. Conformance already checks them
  for every listed route; adding the route to `spec.json` is the requirement.
- Each browser spec creates the data it needs through the interface. There is no
  shared seed: specs that depend on each other's leftovers fail for reasons that
  have nothing to do with the code.

---

## How the code is laid out

| Path | What lives there |
|---|---|
| `src/App.tsx` | The app shell and home screen. |
| `src/lib/` | Pure logic: money, splits, balances, settle-up, storage. |
| `src/components/` | Screens and shared UI pieces. |
| `src/index.css` | Token overrides for this app's dark palette. The only CSS file. |
| `tests/` | Repository-wide guards, such as the design-token check. |
| `e2e/` | Playwright journeys, tagged `[AC-n]`, plus the design conformance suite. |
| `design-system/` | Synced from iamkayleb/Workflows, except `spec.json`, which is this app's own. |
| `.github/`, `scripts/`, `tools/`, `config/` | The agent pipeline, synced from iamkayleb/Workflows. Fix those in Workflows, not here. |

## Commands

```bash
pnpm install          # once
pnpm dev              # run the app at http://localhost:5173
pnpm lint && pnpm typecheck && pnpm format:check && pnpm test
pnpm build && pnpm start   # serve the built app at http://localhost:3000
pnpm test:e2e         # browser specs, against the server started above
```

`pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm format:check` run in CI
(`.github/workflows/ci.yml`); the browser specs run in the UI acceptance lane
(`.github/workflows/ui-acceptance.yml`). Both must pass before a pull request
can merge.
