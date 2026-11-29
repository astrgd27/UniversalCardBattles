# Universal Card Battles

A product for **making trading card games**. The Game Maker (Workshop) is the main product; games made there are played in a robust play mode (AI battles, shop, scenarios and campaigns, later multiplayer). A headless deterministic TypeScript rules engine runs any game defined as a data module. The browser UI is in `apps/web`.

Benchmark: five default modules are mechanics-faithful, differently themed clones of real TCGs (see `docs/STATUS.md`). Workshop Basic/Advanced features should reach ~80% of each source game and scripting ~95%.

- Spec: `docs/SPEC.md` (a condensed form of the design PDF; never re-read the PDF).
- Rules DSL reference: `docs/DSL.md`. Author guide: `docs/AUTHORING.md`.
- Progress and the next step: `docs/STATUS.md`. **Read this first, and update it at the end of every session.**

## Token budget rules (follow strictly)

1. **Orient from docs, not code.** Read `STATUS.md`, then only what the task needs. Use `grep -n` and line ranges instead of whole-file reads. Never re-read a file you just wrote.
2. **No build step.** Node 22 runs `.ts` directly (type stripping). Use only erasable TS: no `enum`, `namespace` or parameter properties, and use `import type` for types.
3. **Quiet tooling.** Use `npm run -s check` (typecheck plus tests, dot reporter, failures only), `npm run -s sim <game> -- --games=200` (a one-line summary) `npm run -s validate <dir|zip>` (`file:line:col` errors) `npm run -s events <game> <type...>` (event counts) `npm run -s tourney <game> -- --agents=heuristic,random` (AI win rates) and `npm run -s bench` (large-board timings). After an intended behaviour change, run `npm run -s golden`. Pipe anything long through `tail`/`grep`.
4. **Content is data.** Games, cards, decks and campaigns are compact JSON using the S-expression DSL, never TS code. Adding a game must not touch `packages/engine`.
5. **Write whole files in one pass.** Plan the design in your head first, then write. Avoid edit-and-rerun churn.
6. **No subagents.** Verify the UI with `npm run -s e2e` (Playwright, text output). Take at most one 1x screenshot, and only when the layout itself changed.
7. **Small commits per vertical slice**, on the session branch.

## UI layout check (do this whenever you add or change any screen)

Every interface must use the full screen width: prefer more horizontal and less vertical.
- Page containers use `max-width: var(--page)`, never a fixed narrow width.
- Small settings panels sit side by side. In the Workshop, `stationFlow` flows runs of small `.mk-panel`s into columns. Panels holding grids or long lists stay full width (the `BIG` selector in `ui/maker.ts`).
- Lists of similar editors (shop items, packs, runs) tile across the width. Use tables for value × currency grids.
- Optional or advanced parts go in fold-outs (`fold()` in `ui/maker.ts`). The header shows the current state, so nobody has to open one to check it.
- Avoid one-field-per-row stacks, labels floating beside inputs, and rows stretched edge to edge with lots of empty space.
- After a change, check the screen at a wide desktop (~1900px) and at iPad (~1024px). In your report, note that you did this check.

## Scale check (do this whenever a screen lists game content)

Full TCGs have thousands of cards, hundreds of keywords, tribes and sets, and single-player games can have hundreds of battles. No screen may assume a small game.
- Never render one control per item of a content list (a checkbox per battle, a dropdown with every card, every card face at once). Use the helpers in `apps/web/src/ui/scale.ts`:
  - `searchList`: search, filters, sort and paging for a list.
  - `pickMany` / `pickOne`: searchable pickers, which can create new values (for example traits).
  - `pager`: paging only.
  - `capped`: show N items, then "show all".
  - `foldBox`, and `fold()` in the Workshop: lazy fold-outs whose body is only built while open.
- Long lists of editors (battles, runs, packs, shop items, keywords) are searchable lists of lazy fold-outs. Each fold-out's header summarises the item.
- Test with the full-size game: `npm run -s stress -- --out=<file>` writes a 2,000-card, 300-battle `.maker.json`, and `stress.test.ts` checks that it builds. Every Workshop station and game screen should render in well under a second with it.

## Layout

- `packages/engine/src`: the kernel (types, util, rng, expr, effects, match, view, validate, module). It is browser-safe and has no node imports.
- `packages/ai/src`: agents that see only `observe()` views and `listActions()`.
- `packages/module-sdk/src`: ZIP/JSON/package loading (browser-safe), plus `node.ts` (disk) and `cli.ts`.
- `packages/campaign/src`: campaign runtime (profiles, encounters, rewards ledger, boosters, shop). It sits outside the match engine.
- `packages/modules/<id>/`: the default modules the app ships (`manifest.json`, `rules.json`, `cards.json`, `decks.json`).
- `packages/maker/src`: the Workshop's blueprint format, compiler, recipes, rulebook and CSV tools (browser-safe).
- `packages/test-harness/fixtures/<id>/`: small engine test fixtures, never loaded by the app.
- `packages/test-harness`: the node module loader, match runner, sim CLI, and tests (`tests/*.test.ts`).
- `apps/web`: the browser UI (`main.ts` controller, `ui/` screens rendered only from player views, `modules.ts`, `e2e.mjs`). `npm run dev` / `build` / `e2e`.
- Imports go through `#engine`, `#ai`, `#campaign`, `#sdk`, `#sdk/node` and `#harness` (package.json `imports`).

## Non-negotiables (from the spec)

- The engine enforces every rule and never asks the user to adjudicate. It produces the legal actions and structured explanations for rejected ones.
- Nothing game-specific goes in the engine. If a module needs a new capability, add a generic primitive and document it in `docs/DSL.md`.
- Hidden information never leaks through views, legal actions, logs or errors. AI sees only views.
- Determinism: the same module, seed and command log must give an identical event hash.
- All content is original: never copy names, characters, card text, art or setting from real TCGs. Mechanics may be emulated. Real games may be named only in internal design docs and tests as mechanics references, never in the app, cards or modules.
