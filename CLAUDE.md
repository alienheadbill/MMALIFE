# MMALIFE: notes for Claude

- Realism first. MMALIFE should stay as close to real MMA as possible. Borrow ideas from TWG-style sims (watching the fight play out, game plans, momentum, go-to moves), not its fantasy elements. Techniques, positions, scoring and results use real MMA terms, and players never invent move names.

- Stack: Vite + React 19, plain JS (ESM). Tests use Node's built-in `node:test` + `node:assert/strict` in `test/*.test.js`. There's no UI test layer. Test the engine's rules and invariants, not React trees.
- `src/engine/` must stay pure: no React, DOM, or `Math.random`. All randomness goes through `createRng(seed)`. Determinism is tested, and later work depends on it (server-resolved fights, shareable fight codes).
- Engine decides, UI reveals. Components and `src/ui/` only read finished results. Nothing downstream (commentary, playback) may feed back into the engine.
- When changing engine numbers, run `npm run calibrate` before and after, and keep `test/fight.test.js` bands passing. Bump `ENGINE_VERSION` when a change alters outcomes for an existing seed.
- Loadouts (game plan + 4 signature moves) are defined and validated in `src/engine/moves.js`. Anything that accepts a loadout from outside (local storage now, a server later) must run `validateLoadout` first. A neutral plan with no signatures must stay identical to plain stat-only fights (this is tested).
- Fighter data is fictional on purpose. Don't import real UFC or fighter data.
- Commentary is gender-neutral (use names, not he/she), since player-made fighters are coming.
- Backend direction: Supabase for auth, federations, and server-side fight resolution.
