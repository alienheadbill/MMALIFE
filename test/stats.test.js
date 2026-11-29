import { test } from "node:test";
import assert from "node:assert/strict";
import { simulateFight, ROUND_SECONDS } from "../src/engine/fight.js";
import { tallyStats, accuracy } from "../src/engine/stats.js";
import { controllerOf } from "../src/engine/clinch.js";
import { buildTimeline, statsProgressAt } from "../src/ui/playback.js";
import { generateWorld } from "../src/world/generate.js";
import { WEIGHT_CLASSES } from "../src/world/weightClasses.js";
import { FIGHTER_BY_ID } from "../src/data/fighters.js";

const world = generateWorld();
const seeds = (n, base = 1) => Array.from({ length: n }, (_, i) => (base + i * 2654435761) >>> 0);
const PAIRS = ["sig", "total", "head", "body", "leg", "td", "signatures"];
const plan = (p) => ({ pace: 50, where: 50, risk: 50, ...p });
const flat = (id, v, extra = {}) => ({ id, name: id, attrs: { STRIKING: v, GRAPPLING: v, WRESTLING: v, CARDIO: v, POWER: v, CHIN: v, SPEED: v, IQ: v }, ...extra });

// A broad sample: every weight class, neighbours on the ladder, 3 and 5 rounds.
function* sampleFights(perClass = 40) {
  for (const wc of WEIGHT_CLASSES) {
    const ladder = world.divisions[wc.id];
    for (let i = 0; i < perClass; i++) {
      const a = world.fighters[ladder[i % ladder.length]];
      const b = world.fighters[ladder[(i + 1 + (i % 3)) % ladder.length]];
      const rounds = i % 3 === 0 ? 5 : 3;
      yield simulateFight(a, b, { seed: (i * 2654435761 + wc.limit) >>> 0, rounds });
    }
  }
}

const elapsed = (r, round) => (r.finish && r.finish.round === round ? r.finish.time : ROUND_SECONDS);

test("stat lines are internally consistent in every round and in total", () => {
  let finishes = 0;
  let fiveRounders = 0;
  for (const r of sampleFights()) {
    if (r.finish) finishes++;
    if (r.totalRounds === 5) fiveRounders++;
    const { total, rounds } = r.stats;
    const roundsFought = r.finish ? r.finish.round : r.totalRounds;
    assert.equal(rounds.length, roundsFought, "one stat line per round that actually happened");
    for (const line of [...rounds.flatMap((rd) => [rd.A, rd.B]), total.A, total.B]) {
      for (const k of PAIRS) {
        assert.ok(line[k].landed >= 0 && line[k].landed <= line[k].attempted, `${k} landed > attempted (seed ${r.seed})`);
      }
      assert.equal(line.head.landed + line.body.landed + line.leg.landed, line.sig.landed, "targets add up to sig. landed");
      assert.equal(line.head.attempted + line.body.attempted + line.leg.attempted, line.sig.attempted, "targets add up to sig. attempted");
      assert.ok(line.sig.landed <= line.total.landed && line.sig.attempted <= line.total.attempted, "sig. strikes never exceed total strikes");
      assert.ok(Number.isInteger(line.knockdowns) && Number.isInteger(line.subAttempts));
    }
    for (const rd of rounds) {
      assert.ok(rd.A.controlSecs + rd.B.controlSecs <= elapsed(r, rd.round), `round ${rd.round} control exceeds its elapsed time (seed ${r.seed})`);
    }
  }
  assert.ok(finishes > 50 && fiveRounders > 50, "sample covers finishes and 5-rounders");
});

test("round lines add up to the full-fight line", () => {
  for (const r of sampleFights(15)) {
    for (const side of ["A", "B"]) {
      const t = r.stats.total[side];
      const sum = (f) => r.stats.rounds.reduce((s, rd) => s + f(rd[side]), 0);
      for (const k of PAIRS) {
        assert.equal(sum((l) => l[k].landed), t[k].landed, k);
        assert.equal(sum((l) => l[k].attempted), t[k].attempted, k);
      }
      for (const k of ["controlSecs", "knockdowns", "subAttempts"]) assert.equal(sum((l) => l[k]), t[k], k);
    }
  }
});

test("stats are counted from what actually happened in the fight", () => {
  for (const r of sampleFights(15)) {
    const count = (side, pred) => r.events.filter((e) => e.actor === side && pred(e)).length;
    for (const side of ["A", "B"]) {
      const t = r.stats.total[side];
      // Every landed significant strike comes from an exchange's landed count.
      const landed = r.events.reduce((s, e) => s + (e.strikes ? e.landed[side] : 0), 0);
      assert.equal(t.sig.landed, landed);
      assert.equal(t.knockdowns, count(side, (e) => e.type === "knockdown" || e.knockdown));
      // A landed takedown always ends with the attacker on top.
      const tdSig = (e) => (e.signature?.category === "takedown" || e.signature?.category === "clinch_takedown") && e.landedSignature;
      const tdLanded = (e) => e.type === "takedown" || e.type === "clinch_takedown" || tdSig(e);
      assert.equal(t.td.landed, count(side, tdLanded));
      for (const e of r.events) {
        if (e.actor === side && tdLanded(e)) assert.deepEqual(e.positionAfter, { type: "ground", top: side });
      }
    }
    // Nothing accumulates after the finish.
    if (r.finish) assert.equal(r.events.at(-1).finish, true);
  }
});

test("control time only goes to the fighter in control, and stops at the finish", () => {
  for (const r of sampleFights(15)) {
    const expected = { A: 0, B: 0 };
    let prev = 0;
    let round = 0;
    for (const e of r.events) {
      if (e.round !== round) { round = e.round; prev = 0; }
      const before = controllerOf(e.positionBefore);
      if (before) expected[before] += e.t - prev;
      prev = e.t;
      const last = r.events[e.index + 1]?.round !== e.round;
      const after = controllerOf(e.positionAfter);
      if (last && !e.finish && after) expected[after] += ROUND_SECONDS - e.t;
    }
    assert.equal(r.stats.total.A.controlSecs, expected.A);
    assert.equal(r.stats.total.B.controlSecs, expected.B);
  }
});

test("accuracy is a dash (null) with no attempts and never above 100%", () => {
  assert.equal(accuracy({ landed: 0, attempted: 0 }), null);
  assert.equal(accuracy({ landed: 3, attempted: 4 }), 75);
  for (const r of sampleFights(10)) {
    for (const side of ["A", "B"]) {
      for (const k of PAIRS) {
        const a = accuracy(r.stats.total[side][k]);
        assert.ok(a === null || (a >= 0 && a <= 100));
      }
    }
  }
});

test("the same seed always produces the same stat sheet", () => {
  const a = FIGHTER_BY_ID.varga;
  const b = FIGHTER_BY_ID.brannock;
  for (const seed of seeds(20, 5)) {
    assert.deepEqual(simulateFight(a, b, { seed }).stats, simulateFight(a, b, { seed }).stats);
  }
});

test("live stats reveal only watched exchanges and end exactly on the final sheet", () => {
  for (const r of sampleFights(10)) {
    const steps = buildTimeline(r);
    let prevLanded = -1;
    for (let i = 0; i < steps.length; i++) {
      const progress = statsProgressAt(steps, i);
      const live = tallyStats(r, progress);
      // The live sheet is exactly the sheet of the fight so far.
      const watched = { ...r, events: r.events.slice(0, progress.events) };
      assert.deepEqual(live, tallyStats(watched, { roundsClosed: progress.roundsClosed }));
      // Rounds appear only once playback reaches them.
      const currentRound = steps[i].round ?? (r.finish?.round ?? r.totalRounds);
      assert.ok(live.rounds.length <= currentRound);
      const landed = live.total.A.sig.landed + live.total.B.sig.landed;
      assert.ok(landed >= prevLanded, "stats never go backwards");
      prevLanded = landed;
    }
    assert.deepEqual(tallyStats(r, statsProgressAt(steps, steps.length - 1)), r.stats, "final live sheet = result card sheet");
  }
});

test("a round's last stretch of control only counts once the horn sounds", () => {
  for (const seed of seeds(400, 31)) {
    const r = simulateFight(flat("a", 75, { plan: plan({ where: 100 }) }), flat("b", 72), { seed });
    const endsOnTop = r.events.find((e) => !e.finish && r.events[e.index + 1]?.round !== e.round && controllerOf(e.positionAfter));
    if (!endsOnTop) continue;
    const before = tallyStats(r, { events: endsOnTop.index + 1, roundsClosed: endsOnTop.round - 1 });
    const after = tallyStats(r, { events: endsOnTop.index + 1, roundsClosed: endsOnTop.round });
    const top = controllerOf(endsOnTop.positionAfter);
    assert.equal(after.total[top].controlSecs - before.total[top].controlSecs, ROUND_SECONDS - endsOnTop.t);
    return;
  }
  assert.fail("no fight ended a round on the ground");
});

test("stat output follows style: pace, wrestling and fight length", () => {
  const n = 300;
  const avg = (fa, fb, f) => seeds(n, 77).reduce((s, seed) => {
    const r = simulateFight(fa, fb, { seed });
    const mins = r.finish ? (r.finish.round - 1) * 5 + r.finish.time / 60 : 15;
    return s + f(r, mins);
  }, 0) / n;
  const opp = flat("opp", 75);
  const attPerMin = (r, m) => r.stats.total.A.sig.attempted / m;
  assert.ok(
    avg(flat("a", 75, { plan: plan({ pace: 100, where: 20 }) }), opp, attPerMin) > avg(flat("a", 75, { plan: plan({ pace: 0, where: 20 }) }), opp, attPerMin),
    "a high-pace striker throws more per minute than a patient one",
  );
  const ctrl = (r) => r.stats.total.A.controlSecs;
  assert.ok(
    avg(flat("a", 75, { plan: plan({ where: 100 }) }), opp, ctrl) > avg(flat("a", 75, { plan: plan({ where: 0 }) }), opp, ctrl) * 2,
    "a wrestle-heavy plan banks far more control time",
  );
  // Early finishes leave fewer numbers on the sheet than full decisions.
  let early = 0; let earlyN = 0; let dec = 0; let decN = 0;
  for (const seed of seeds(600, 3)) {
    const r = simulateFight(opp, flat("b", 75), { seed });
    const att = r.stats.total.A.sig.attempted + r.stats.total.B.sig.attempted;
    if (r.finish?.round === 1) { early += att; earlyN++; } else if (!r.finish) { dec += att; decN++; }
  }
  assert.ok(early / earlyN < (dec / decN) * 0.5, "first-round finishes produce far fewer strikes than decisions");
});
