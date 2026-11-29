# MMALIFE roadmap

Each numbered task is sized to be **one branch and one PR**. Work through them roughly in order. Within a milestone the order is a suggestion, unless a task says it depends on another.

Status key: ✅ done · 🔨 in progress · ⏳ ready to start · 🔒 blocked (the reason is given)

How a task gets from idea to merged code: [WORKFLOW.md](WORKFLOW.md).

---

## Done

| # | Milestone | PR |
| --- | --- | --- |
| 1 | Baseline sim with live viewer, seeded engine, tests | alienheadbill/MMALIFE#1 |
| 2 | Game plans + 4 signature techniques per fighter | alienheadbill/MMALIFE#2 |
| 3 | 8 weight classes, 240-fighter world, rankings, create-a-fighter, career vs CPU | alienheadbill/MMALIFE#3 |

---

## Milestone 4: Realism pass on the fight itself

**No blockers.** Every task here changes outcomes, so each one bumps `ENGINE_VERSION` and re-runs `npm run calibrate`. Target bands are loosely based on modern top-promotion averages: roughly half of fights go to decision, KO/TKO beats submission about 2:1, and draws are rare.

| # | Task | Status |
| --- | --- | --- |
| 4.1 | **Fight stat sheet:** significant strikes (landed/attempted, head/body/leg), takedowns (landed/attempted), control time, knockdowns, submission attempts, per round and in total. Shown on the result card like a real broadcast stat graphic. | ⏳ |
| 4.2 | **Clinch phase:** clinch against the cage and the Thai clinch become positions. They bring knees, dirty boxing, clinch takedowns (body lock, trips, throws), and breaking away. | ⏳ |
| 4.3 | **Real ground positions:** guard, half guard, side control, mount, back mount. Fighters pass, sweep, scramble and stand up, and each submission is only possible from the positions it really comes from. Depends on 4.2. | ⏳ |
| 4.4 | **Judging to the unified rules:** effective striking and grappling come first, then effective aggression, then cage control. 10-8 rounds go by impact, dominance and duration. Three judges can see a close round differently. | ⏳ |
| 4.5 | **Stoppages done right:** referee stoppage when there's no intelligent defense, doctor stoppage for cuts, corner stoppage between rounds. Shown as the real result types (TKO (doctor stoppage), TKO (corner stoppage)). | ⏳ |

## Milestone 5: Fight night and career depth

**No blockers.** Changes to the world generator bump `WORLD_VERSION`.

| # | Task | Status |
| --- | --- | --- |
| 5.1 | **Events and fight cards:** each player fight sits on a numbered event card (prelims, main card, main event), and the CPU results from the rest of the card are shown. | ⏳ |
| 5.2 | **Post-fight bonuses:** Fight of the Night and Performance of the Night, chosen from the stat sheet. Depends on 4.1. | ⏳ |
| 5.3 | **Purses and contracts:** show money plus win money, bonus money, and a fight-count contract that you re-sign when it runs out. | ⏳ |
| 5.4 | **A living world:** age curves, injuries and layoffs, CPU retirements, and new prospects entering the unranked pool. | ⏳ |
| 5.5 | **Training camps:** pick a gym before each fight. Each gym boosts certain attributes (a wrestling room, a striking camp, a jiu-jitsu academy). | ⏳ |
| 5.6 | **Women's divisions:** strawweight (115), flyweight (125), bantamweight (135), featherweight (145). | ⏳ |

## Milestone 6: Accounts and online play

**🔒 Blocked until a new Supabase project exists.** You create it and paste the project URL and anon key into the session. Full plan: [ONLINE.md](ONLINE.md).

| # | Task | Status |
| --- | --- | --- |
| 6.1 | **Supabase setup:** project, env vars, sign-in (email magic link), `profiles` table, RLS. | 🔒 |
| 6.2 | **Cloud save:** fighters and careers move to the database, with server-side validation (`validateCreation`, `validateLoadout`). | 🔒 |
| 6.3 | **Async challenges:** send, accept and decline. An Edge Function resolves the fight with a server-picked seed, and both players watch the same replay. | 🔒 |
| 6.4 | **Online rankings** per weight class. | 🔒 |
| 6.5 | **Shareable fight links:** a URL that replays any stored fight. | 🔒 |

## Milestone 7: Player-run promotions

**🔒 Depends on milestone 6.**

| # | Task | Status |
| --- | --- | --- |
| 7.1 | Create a promotion, set its divisions, sign fighters (player-made and CPU). | 🔒 |
| 7.2 | Book events and cards. The server resolves the whole card. | 🔒 |
| 7.3 | Promotion pages: champions, title history, records, rankings. | 🔒 |

---

## Parking lot (ideas, not scheduled)

- **Per-round game plans set before the fight:** "wrestle early, strike late." This is realistic corner strategy, and it keeps "the engine decides, the UI reveals." Changing the plan live between rounds is not, because that breaks server resolution.
- **Rivalries and callouts** that make a rematch or title shot more likely.
- **Weight cuts:** missing weight costs a share of the purse and some stamina.
- **Fighter-of-the-year awards** and a hall of fame.
