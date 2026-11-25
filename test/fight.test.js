import { test } from "node:test";
import assert from "node:assert/strict";
import { simulateFight, estimateOdds, EXCHANGES_PER_ROUND, ROUND_SECONDS } from "../src/engine/fight.js";
import { describeEvent, describeResult } from "../src/engine/commentary.js";
import { FIGHTERS, FIGHTER_BY_ID } from "../src/data/fighters.js";

const flat = (id, v) => ({ id, name: id, attrs: { STRIKING: v, GRAPPLING: v, WRESTLING: v, CARDIO: v, POWER: v, CHIN: v, SPEED: v, IQ: v } });
const seeds = (n, base = 1) => Array.from({ length: n }, (_, i) => (base + i * 2654435761) >>> 0);

test("same seed and fighters produce an identical fight", () => {
  const a = FIGHTER_BY_ID.varga;
  const b = FIGHTER_BY_ID.brannock;
  for (const seed of seeds(25)) {
    assert.deepEqual(simulateFight(a, b, { seed }), simulateFight(a, b, { seed }));
  }
});

test("different seeds produce different fights", () => {
  const outcomes = new Set(seeds(40).map((seed) => {
    const r = simulateFight(flat("a", 75), flat("b", 75), { seed });
    return `${r.winner}|${r.method}|${r.finish?.round}|${r.events.length}`;
  }));
  assert.ok(outcomes.size > 10, `only ${outcomes.size} distinct outcomes`);
});

test("identical fighters are a coin flip regardless of corner", () => {
  let aWins = 0;
  let decided = 0;
  for (const seed of seeds(1500, 777)) {
    const r = simulateFight(flat("a", 78), flat("b", 78), { seed });
    if (r.winner) { decided++; if (r.winner === "A") aWins++; }
  }
  const share = aWins / decided;
  assert.ok(share > 0.45 && share < 0.55, `corner A won ${(share * 100).toFixed(1)}%`);
});

test("a clearly better fighter wins most of the time, but not always", () => {
  const odds = estimateOdds(flat("a", 82), flat("b", 72), { samples: 800 });
  assert.ok(odds.A > 0.8, `favorite only won ${(odds.A * 100).toFixed(1)}%`);
  assert.ok(odds.B > 0.01, "underdog never won");
});

test("finish mix for even fighters stays in a realistic band", () => {
  let ko = 0;
  let sub = 0;
  let draws = 0;
  const n = 2000;
  for (const seed of seeds(n, 99)) {
    const r = simulateFight(flat("a", 75), flat("b", 75), { seed });
    if (r.method === "KO/TKO") ko++;
    else if (r.method === "Submission") sub++;
    else if (r.method === "Draw") draws++;
  }
  const finishRate = (ko + sub) / n;
  const koShare = ko / (ko + sub);
  assert.ok(finishRate > 0.3 && finishRate < 0.6, `finish rate ${(finishRate * 100).toFixed(1)}%`);
  assert.ok(koShare > 0.55 && koShare < 0.8, `KO share of finishes ${(koShare * 100).toFixed(1)}%`);
  assert.ok(draws / n < 0.02, `draw rate ${((draws / n) * 100).toFixed(1)}%`);
});

test("style matters: an elite wrestler beats a pure striker more often than not", () => {
  const odds = estimateOdds(FIGHTER_BY_ID.brannock, FIGHTER_BY_ID.varga, { samples: 600 });
  assert.ok(odds.A > 0.55, `wrestler won ${(odds.A * 100).toFixed(1)}%`);
});

test("result shape is internally consistent", () => {
  for (const [i, a] of FIGHTERS.entries()) {
    const b = FIGHTERS[(i + 3) % FIGHTERS.length];
    for (const seed of seeds(30, i + 5)) {
      for (const rounds of [3, 5]) {
        const r = simulateFight(a, b, { seed, rounds });
        assert.ok(r.events.length > 0);
        assert.ok(r.events.length <= rounds * EXCHANGES_PER_ROUND);

        if (r.finish) {
          assert.equal(r.scorecards, null);
          assert.equal(r.winner, r.finish.by);
          assert.ok(r.finish.round >= 1 && r.finish.round <= rounds);
          const last = r.events.at(-1);
          assert.equal(last.finish, true);
          assert.equal(last.round, r.finish.round);
          assert.equal(r.events.filter((e) => e.finish).length, 1);
        } else {
          assert.equal(r.scorecards.length, 3);
          assert.equal(r.rounds.length, rounds);
          assert.ok(["Decision", "Draw"].includes(r.method));
          assert.ok(r.events.every((e) => !e.finish));
        }

        let prev = { round: 0, t: -1 };
        for (const e of r.events) {
          assert.ok(e.momentum >= -1 && e.momentum <= 1);
          assert.ok(e.t > 0 && e.t < ROUND_SECONDS);
          if (e.round === prev.round) assert.ok(e.t > prev.t, "clock went backwards within a round");
          else assert.ok(e.round === prev.round + 1, "skipped a round");
          prev = e;
        }
      }
    }
  }
});

test("commentary is pure and covers every event the engine emits", () => {
  const names = { A: "Red", B: "Blue" };
  const types = new Set();
  for (const seed of seeds(300, 4242)) {
    const r = simulateFight(FIGHTER_BY_ID.dutra, FIGHTER_BY_ID.calloway, { seed });
    for (const e of r.events) {
      types.add(e.type);
      const line = describeEvent(e, names);
      assert.equal(typeof line, "string");
      assert.ok(!line.includes("undefined"), line);
      assert.equal(line, describeEvent(e, names));
    }
    assert.ok(!describeResult(r, names).includes("undefined"));
  }
  for (const t of ["strikes", "big_shot", "takedown", "takedown_stuffed", "escape", "ground_strikes", "sub_defended"]) {
    assert.ok(types.has(t), `never saw ${t}`);
  }
});
