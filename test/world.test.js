import { test } from "node:test";
import assert from "node:assert/strict";
import { generateWorld, UNRANKED_COUNT } from "../src/world/generate.js";
import { WEIGHT_CLASSES, RANKED_COUNT } from "../src/world/weightClasses.js";
import { applyResult } from "../src/world/rankings.js";
import {
  creationBaseline, validateCreation, startCareer, opponentOptions, recordPlayerFight, train, trainingCost,
  isValidCareer, fighterIn, playerIndex, PLAYER_ID, CREATE_POINTS, TRAINING,
} from "../src/world/career.js";
import { simulateFight } from "../src/engine/fight.js";
import { validateLoadout } from "../src/engine/moves.js";
import { FIGHTERS, overall } from "../src/data/fighters.js";

const world = generateWorld();
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

// ---- World ----------------------------------------------------------------

test("the world is deterministic and covers all 8 weight classes", () => {
  assert.deepEqual(generateWorld(), world);
  assert.equal(Object.keys(world.divisions).length, WEIGHT_CLASSES.length);
  for (const wc of WEIGHT_CLASSES) {
    const ladder = world.divisions[wc.id];
    assert.equal(ladder.length, 1 + RANKED_COUNT + UNRANKED_COUNT);
    assert.equal(new Set(ladder).size, ladder.length);
    for (const id of ladder) assert.equal(world.fighters[id].weightClass, wc.id);
  }
});

test("every fighter is valid, uniquely named, and fictional-roster featured fighters are placed", () => {
  const all = Object.values(world.fighters);
  assert.equal(new Set(all.map((f) => f.name)).size, all.length);
  for (const f of all) {
    assert.deepEqual(validateLoadout(f), [], f.id);
    for (const v of Object.values(f.attrs)) assert.ok(v >= 40 && v <= 99);
  }
  for (const f of FIGHTERS) {
    const at = world.divisions[f.weightClass].indexOf(f.id);
    if (f.seedRank <= RANKED_COUNT) assert.equal(at, f.seedRank, f.id);
    else assert.ok(at > RANKED_COUNT, `${f.id} should be unranked`);
  }
});

test("the unranked pool is ordered best-first", () => {
  for (const wc of WEIGHT_CLASSES) {
    const o = world.divisions[wc.id].slice(RANKED_COUNT + 1).map((id) => overall(world.fighters[id]));
    for (let i = 1; i < o.length; i++) assert.ok(o[i] <= o[i - 1], wc.id);
  }
});

test("champions and top contenders are better than the unranked pool", () => {
  for (const wc of WEIGHT_CLASSES) {
    const o = world.divisions[wc.id].map((id) => overall(world.fighters[id]));
    assert.ok(avg(o.slice(0, 6)) > avg(o.slice(16)) + 8, `${wc.id} top vs unranked`);
  }
});

test("weight classes have real tendencies: heavyweights hit harder, flyweights are faster", () => {
  const stat = (wc, k) => avg(world.divisions[wc].map((id) => world.fighters[id].attrs[k]));
  assert.ok(stat("HW", "POWER") > stat("FLY", "POWER") + 8);
  assert.ok(stat("FLY", "SPEED") > stat("HW", "SPEED") + 8);
  assert.ok(stat("FLY", "CARDIO") > stat("HW", "CARDIO") + 6);
});

test("heavier divisions finish more fights than lighter ones", () => {
  const finishRate = (wc) => {
    const L = world.divisions[wc];
    let fin = 0, n = 0;
    for (let i = 1; i < L.length - 1; i++) for (let s = 0; s < 8; s++) {
      n++;
      if (simulateFight(world.fighters[L[i]], world.fighters[L[i + 1]], { seed: i * 131 + s }).finish) fin++;
    }
    return fin / n;
  };
  assert.ok(finishRate("HW") > finishRate("FLY"), "heavyweight should finish more often than flyweight");
});

// ---- Rankings -------------------------------------------------------------

test("ranking moves follow real-world logic", () => {
  const L = ["c", "r1", "r2", "r3", "r4", "r5"];
  assert.deepEqual(applyResult(L, "r4", "r2"), ["c", "r1", "r4", "r3", "r2", "r5"], "upset: take their spot, they slide");
  assert.deepEqual(applyResult(L, "r2", "r4"), ["c", "r2", "r1", "r3", "r5", "r4"], "expected: up one, loser down one");
  assert.deepEqual(applyResult(L, "r1", "c", { title: true }), ["r1", "c", "r2", "r3", "r4", "r5"], "new champ");
  assert.deepEqual(applyResult(L, "c", "r1", { title: true }), ["c", "r2", "r3", "r1", "r4", "r5"], "defense drops the challenger");
  assert.deepEqual(applyResult(L, "r1", "r2", { draw: true }), L);
  assert.throws(() => applyResult(L, "r1", "c"), /title/);
});

// ---- Career ---------------------------------------------------------------

function newFighterInput(wc = "LW") {
  const attrs = creationBaseline(wc);
  let points = CREATE_POINTS;
  for (const k of ["STRIKING", "WRESTLING", "CARDIO", "CHIN"]) { attrs[k] += 20; points -= 20; }
  assert.equal(points, 0);
  return {
    name: "Alex Moreno", nickname: "", weightClass: wc, attrs,
    plan: { pace: 55, where: 50, risk: 45 },
    signatures: [
      { technique: "overhand", power: 3, speed: 2 }, { technique: "double_leg", power: 2, speed: 3 },
      { technique: "rnc", power: 3, speed: 2 }, { technique: "calf_kick", power: 3, speed: 2 },
    ],
  };
}

test("creation rules: real names, point budget, valid loadout", () => {
  assert.deepEqual(validateCreation(newFighterInput()), []);
  assert.match(validateCreation({ ...newFighterInput(), name: "X" }).join(), /first and last name/);
  assert.match(validateCreation({ ...newFighterInput(), name: "Dr. ☠ Killer" }).join(), /first and last name/);
  const greedy = newFighterInput(); greedy.attrs.POWER += 10;
  assert.match(validateCreation(greedy).join(), /points/);
  const capped = newFighterInput(); capped.attrs.STRIKING = 81; capped.attrs.CHIN -= 6;
  assert.match(validateCreation(capped).join(), /out of range/);
});

test("a new career starts unranked at the bottom of the division", () => {
  const c = startCareer(world, newFighterInput(), 42);
  assert.equal(c.ladder.at(-1), PLAYER_ID);
  assert.equal(c.ladder.length, world.divisions.LW.length + 1);
  assert.ok(isValidCareer(c, world));
  const opts = opponentOptions(c, world);
  assert.ok(opts.length >= 2 && opts.length <= 3);
  for (const o of opts) {
    assert.equal(o.title, false);
    assert.equal(o.rounds, 3);
    assert.ok(c.ladder.indexOf(o.id) > RANKED_COUNT - 4, "a debut shouldn't be against a top contender");
    assert.ok(Math.abs(overall(world.fighters[o.id]) - overall(c.player)) <= 8, "debut opponents should be near your level");
  }
});

test("recording a fight updates records, history, rankings and the rest of the division", () => {
  let c = startCareer(world, newFighterInput(), 7);
  const opt = opponentOptions(c, world)[0];
  const result = simulateFight(fighterIn(c, world, PLAYER_ID), fighterIn(c, world, opt.id), { seed: 99, rounds: opt.rounds });
  const before = structuredClone(c);
  c = recordPlayerFight(c, world, opt, result);

  assert.deepEqual(before, startCareer(world, newFighterInput(), 7), "recording must not mutate the old career");
  assert.equal(c.fightCount, 1);
  assert.equal(c.history.length, 1);
  const rec = c.records[PLAYER_ID];
  assert.equal(rec.w + rec.l + rec.d, 1);
  assert.ok(c.trainingPoints >= TRAINING.lossOrDraw);
  assert.ok(c.news.length >= 3, "CPU fighters should fight between player fights");
  assert.equal(new Set(c.ladder).size, c.ladder.length);
  assert.equal(c.ladder.length, before.ladder.length);
  if (result.winner === "A") assert.ok(playerIndex(c) <= before.ladder.indexOf(PLAYER_ID) || c.history[0].rankAfter <= before.ladder.indexOf(PLAYER_ID));
});

test("a long career is consistent and can reach a title fight", () => {
  let c = startCareer(world, newFighterInput("WW"), 2024);
  let sawTitle = false;
  for (let i = 0; i < 40; i++) {
    // Spend training points like a player would.
    for (const k of ["STRIKING", "WRESTLING", "CHIN", "CARDIO", "POWER", "SPEED", "IQ", "GRAPPLING"]) {
      while (c.trainingPoints >= trainingCost(c.player.attrs[k]) && c.player.attrs[k] < 90) c = train(c, k);
    }
    const opt = opponentOptions(c, world)[0];
    if (opt.title) sawTitle = true;
    const r = simulateFight(fighterIn(c, world, PLAYER_ID), fighterIn(c, world, opt.id), { seed: 5000 + i, rounds: opt.rounds });
    c = recordPlayerFight(c, world, opt, r);
    assert.ok(isValidCareer(c, world));
    assert.equal(new Set(c.ladder).size, c.ladder.length);
  }
  assert.ok(sawTitle, "a trained-up fighter should earn a title shot within 40 fights");
  const totalCpuFights = Object.entries(c.records).filter(([id]) => id !== PLAYER_ID)
    .reduce((s, [id, r]) => s + r.w + r.l + r.d - (world.fighters[id].record.w + world.fighters[id].record.l + world.fighters[id].record.d), 0);
  assert.ok(totalCpuFights > 100, "the division should keep fighting around the player");
});

test("training costs more at higher levels and can't go past the cap", () => {
  let c = startCareer(world, newFighterInput(), 1);
  c = { ...c, trainingPoints: 100 };
  const v = c.player.attrs.STRIKING;
  c = train(c, "STRIKING");
  assert.equal(c.player.attrs.STRIKING, v + 1);
  assert.equal(c.trainingPoints, 100 - trainingCost(v));
  assert.equal(trainingCost(79), 1);
  assert.equal(trainingCost(85), 2);
  assert.equal(trainingCost(92), 3);
  const broke = { ...c, trainingPoints: 0 };
  assert.equal(train(broke, "POWER"), broke);
});
