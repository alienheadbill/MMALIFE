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
| `src/engine/clinch.js` | The clinch phase: grip configurations, entries, grip fighting, clinch strikes and takedowns, cage pressure and reversals, breaks and referee separations. |
| `src/engine/core.js` | Shared attribute ratings and helpers used by the fight and clinch code. |
| `src/engine/stats.js` | The broadcast stat sheet (significant/total strikes by target, takedowns, control time, knockdowns, sub attempts), per round and in total. It's tallied from the fight's events, and the live viewer uses the same function. |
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

### Fight stats

Every fight has a broadcast-style stat sheet, in the live viewer's **Stats** tab and on the result card, for the full fight or any single round. Every number is counted from the fight's own events (`tallyStats`). The live sheet only counts exchanges you've already watched, and when the fight ends it matches the result card exactly.

- The engine decides each exchange's landed significant strikes, takedowns, knockdowns, submission attempts and positions.
- Attempts, head/body/leg targets and non-significant ground strikes are filled in per exchange from the fighters' striking against defense, fatigue, pace, risk and signature techniques. They use a separate seeded stream, so they never change a fight's outcome.
- Until the clinch phase arrives (roadmap 4.2), every standing strike is a distance strike, so non-significant strikes only come from the ground.
- Control time is time on top on the ground.
- `npm run calibrate` prints the stat bands by weight class and style.

### The clinch

Standing fights now have two ranges: distance and the clinch. Fighters tie up on purpose (wrestlers looking for underhooks and the fence, Muay Thai fighters looking for collar ties), to smother a better striker, to survive after getting rocked, or when a takedown stalls.

- **Grips:** neutral, single collar tie, double collar tie, single underhook, over-under, double underhooks, double overhooks, front body lock and rear standing body lock.
  - Each grip is a whole configuration of both fighters' arms, so it's always physically consistent: an underhook always faces an overhook, and a two-arm body lock leaves no hand free for a collar tie.
  - Each grip lists the strikes and takedowns each fighter can actually reach from it. Knees come from the collar tie, trips and throws from over-under, and a mat return needs the back.
- **Location is separate from grips.** A fighter can be pinned on the fence and still own double underhooks. The position indicator shows both.
- **What happens in an exchange:** each clinch exchange, the fighter with the initiative fights for grips, strikes, shoots, drives to the fence, reverses, breaks away, or leans and stalls.
- **The referee:** stalled exchanges build toward a separation. Any real work resets the count.
- **Control time** counts dominant grips and pinning someone on the fence with a supporting grip. Neutral hand fighting counts for nobody.
- **Skills from existing attributes:**
  - Grip fighting: WRESTLING, GRAPPLING, POWER, IQ.
  - Clinch striking: STRIKING, POWER, IQ.
  - Clinch takedowns: WRESTLING, GRAPPLING, POWER.
  - Fatigue and damage weaken all of them.
- **Clinch signatures:** knee from the Thai clinch, elbow in the clinch, body-lock takedown, suplex, hip throw, inside trip, outside trip, knee tap, mat return. They only fire from a grip that allows them, with a lower momentum gate when the fighter has clinch control.

### Fight model

A fight is made of rounds, and each round has 8 exchanges (about 35 seconds each). An exchange at range is a strike exchange, a takedown attempt or a clinch entry. In the clinch it's grip fighting, clinch strikes, a clinch takedown, cage pressure or a break. On the ground it's an escape, ground and pound, or a submission attempt from top or bottom. Damage, fatigue, and momentum carry over across the whole fight. Momentum is a -1..1 tug of war that gives whoever holds it a small edge, so it snowballs. That gives the future "Rage" or finisher system something to hook into.

The math started from cagelab's round-based sim (output by phase, POWER against CHIN for damage, fatigue driven by CARDIO), rebuilt at exchange granularity. Current calibration for evenly matched 3-rounders: about 40% finishes, KO:sub about 70:30, under 1% draws.

## Roadmap and workflow

- [docs/ROADMAP.md](docs/ROADMAP.md): milestones and tasks, each one sized to a single PR.
- [docs/WORKFLOW.md](docs/WORKFLOW.md): how tasks are planned with GPT and built with Claude Code, including the GPT brief and the task prompt format.
