# MMALIFE

MMA sim with player-authored movesets, live momentum, and player-run federations.

**Status: V0.3: divisions and career mode.** Three ways to play:

- **Career (vs CPU):** create a fighter, pick one of 8 real weight classes, and climb from unranked prospect to champion. Matchmaking is by level, title fights are 5 rounds, and you train attributes with points earned from every fight. The rest of the division keeps fighting between your fights, so the rankings move on their own.
- **Divisions:** browse every weight class: a champion, 15 ranked contenders, and an unranked pool of prospects, gatekeepers and journeymen.
- **Exhibition:** book any two fighters from any division, edit their game plans and signature techniques, and watch it play out.

Online challenges against real players are planned (see [docs/ONLINE.md](docs/ONLINE.md)).

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests (node:test, no framework)
npm run calibrate  # aggregate outcome report for tuning the engine
```

## How it's built

| Path | What it is |
| --- | --- |
| `src/engine/fight.js` | The fight engine. Pure and seeded: `simulateFight(a, b, { seed, rounds })` returns the same result every time for the same inputs. No React, no `Math.random`. |
| `src/engine/moves.js` | Signature-move techniques, game plans, momentum gates, and loadout validation. |
| `src/engine/rng.js` | Seeded RNG (mulberry32) and fight codes, which are the seed in base 36. |
| `src/engine/commentary.js` | Play-by-play text. Reads finished events and never feeds back into the engine. |
| `src/ui/playback.js` | Turns a finished result into a timed playback script. |
| `src/world/` | Weight classes, the seeded world generator (240 fictional fighters), rankings, and career logic. All pure and tested. |
| `src/components/` | Home, career create/hub, divisions browser, exhibition setup, loadout editor, live viewer, result card. |
| `src/ui/careerStore.js` | Career save, per browser until accounts exist. |
| `src/ui/loadouts.js` | Player edits to loadouts, saved per browser until accounts exist. |
| `src/data/fighters.js` | Fictional starter roster. |
| `scripts/calibrate.mjs` | Runs thousands of fights and prints finish rate, KO:sub split, upset rate, etc. |

### Rule: the engine decides, the UI reveals

The whole fight is simulated the moment FIGHT is pressed. The viewer only animates toward a result that already exists. It never re-rolls or re-derives anything. The same rule will let fights resolve on a server later, so both players can trust the result.

### Game plans and signature moves

Players don't pick moves during a fight. They set them up beforehand, and the engine plays the fight out. That way fights can resolve server-side, with no one online, once federations exist.

- **Game plan:** three 0-100 sliders.
  - **Pace:** wins more exchanges, but burns stamina.
  - **Where:** stand and strike, or take it down.
  - **Risk:** throws more bombs and signature moves, but gets caught more.
- **4 signature moves:** a fighter's go-to techniques, picked from a list of real MMA techniques in five categories (strike, takedown, ground strike, top submission, guard submission). Each technique can only be picked once, and moves are always called by their real names. Power and speed (1-5 each) come from a shared 20-point budget.
- **Momentum gates:** a fighter can only attempt a signature move once their momentum reaches its gate, and bigger moves need more. Every attempt spends momentum, so a miss hands the fight back. Guard submissions are comeback moves with a much lower gate.

Roster round-robin calibration with default loadouts: about 58% of fights end in a finish, signature moves cause about a third of finishes, strike signatures land about half the time, and draws are under 1%.

### World and career

- **One shared world:** it's generated from a fixed seed (`generateWorld()`), so every player starts with the same fighters.
- **Weight classes have real tendencies:** heavyweights hit harder and gas sooner, flyweights are faster with deeper tanks. Those tendencies show up in the fighters' attributes, and heavier divisions finish more fights (tested).
- **Rankings:** beat someone above you and you take their spot. The belt changes hands only in a title fight.
- **Career integrity:** a career fight is recorded and saved before the replay starts, so refreshing can't re-roll a loss.

### Fight model

A fight is made of rounds, and each round has 8 exchanges. An exchange is a strike exchange, a takedown attempt, a ground exchange (escape, ground and pound, or a submission attempt), or a submission attempt from the bottom. Damage, fatigue, and momentum carry over across the whole fight. Momentum is a -1..1 tug of war that gives whoever holds it a small edge, so it snowballs. That gives the future "Rage" or finisher system something to hook into.

The math started from cagelab's round-based sim (output by phase, POWER against CHIN for damage, fatigue driven by CARDIO), rebuilt at exchange granularity. Current calibration for evenly matched 3-rounders: about 40% finishes, KO:sub about 70:30, under 1% draws.

## Roadmap

1. ~~Baseline sim you watch, with live viewer and tests~~
2. ~~Game plans and 4 signature moves per fighter, unlocked and spent through momentum~~ (this)
3. ~~Weight classes, divisions, create-a-fighter, career vs CPU~~ (this)
4. Online async challenges on Supabase, with fights resolved server-side from a seed ([plan](docs/ONLINE.md))
5. Realism pass: a clinch phase and real ground positions (guard, half guard, side control, mount, back), plus Fight of the Night and Performance of the Night bonuses
6. Player-run promotions (federations)
