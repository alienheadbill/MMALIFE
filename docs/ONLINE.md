# Online play plan (async challenges on Supabase)

Status: **planned, not built.** It needs a new Supabase project. Once one exists, add its URL and anon key to `.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The anon key is safe in the browser: Row Level Security does the protecting. Never commit the service-role key.

## How it plays

1. Players sign in. Each account has fighters (a created fighter plus their career).
2. A player challenges another player's fighter in the same weight class. Superfights across divisions can be allowed later.
3. The defender accepts.
4. **The server simulates the fight.** It uses both fighters' locked loadouts (attributes, game plan, 4 signature techniques) and a server-chosen seed. The result is stored.
5. Both players open the fight and watch the same replay. The client re-runs `simulateFight` with the stored inputs and seed, and must get the stored result.

Nobody needs to be online at the same time. No client ever picks the seed or reports a result, so there's nothing to cheat. This is the same rule as offline: the engine decides, the UI reveals.

## Why this works with the current code

- `src/engine/` is pure ESM with no React, DOM or `Math.random`. It runs unchanged in a Supabase Edge Function (Deno).
- Fights are fully determined by the two fighters, the round count and the seed, and the engine is versioned (`ENGINE_VERSION`). A stored fight can always be replayed exactly by the same engine version.
- `validateLoadout` and `validateCreation` already exist. The server runs them on every submitted fighter.

## Schema sketch (`mmalife` schema, RLS on every table)

| Table | Key columns | Notes |
| --- | --- | --- |
| `profiles` | `user_id` (auth.users), `display_name` | One row per account. |
| `fighters` | `id`, `owner`, `name`, `nickname`, `weight_class`, `attrs` jsonb, `loadout` jsonb, `record` jsonb, `rating` | Owner can update only their own loadout. Attributes change only through server-side training and fight results, never directly from the client. |
| `challenges` | `id`, `challenger_fighter`, `defender_fighter`, `rounds`, `status` (pending/accepted/declined/expired/resolved), `created_at` | Insert: challenger's owner. Accept/decline: defender's owner. |
| `fights` | `id`, `challenge_id`, `engine_version`, `seed`, `fighter_a` jsonb snapshot, `fighter_b` jsonb snapshot, `rounds`, `result` jsonb, `created_at` | Written only by the resolver function. Both participants can read their fights. |

Accepting a challenge calls an Edge Function, or a `SECURITY DEFINER` RPC that invokes it. That function:
1. Locks the challenge row.
2. Snapshots both fighters.
3. Picks a seed server-side.
4. Runs `simulateFight`.
5. Writes `fights`, updates both records, and marks the challenge resolved, all in one transaction.

This is the same "authoritative server pick" pattern as cagelab's Fight Card Daily (`SECURITY DEFINER` RPCs over a private schema).

## Open decisions for later

- **Online rankings:** a separate online ladder per weight class, or Elo-style ratings.
- **Online training:** whether online fighters train like career fighters, or play at a fixed level so ranked online play stays fair.
- **Player-run promotions (federations):** promotions → divisions → events → bouts. Other wrestling-sim projects use this same shape for their federation managers.
