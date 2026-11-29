import { test } from "node:test";
import assert from "node:assert/strict";
import { simulateFight, signatureRole, EXCHANGES_PER_ROUND } from "../src/engine/fight.js";
import {
  GRIPS, CLINCH_STRIKES, makeClinch, controllerOf, strikeOptions, takedownOptions, clinchAllows,
} from "../src/engine/clinch.js";
import { TECHNIQUE_BY_ID, signaturePosition } from "../src/engine/moves.js";
import { describeEvent, describePosition } from "../src/engine/commentary.js";
import { generateWorld } from "../src/world/generate.js";
import { WEIGHT_CLASSES } from "../src/world/weightClasses.js";

const world = generateWorld();
const seeds = (n, base = 1) => Array.from({ length: n }, (_, i) => (base + i * 2654435761) >>> 0);
const flat = (id, v, extra = {}) => ({ id, name: id, attrs: { STRIKING: v, GRAPPLING: v, WRESTLING: v, CARDIO: v, POWER: v, CHIN: v, SPEED: v, IQ: v }, ...extra });
const fighter = (id, attrs, plan, signatures = []) => ({ id, name: id, attrs: { STRIKING: 75, GRAPPLING: 75, WRESTLING: 75, CARDIO: 75, POWER: 75, CHIN: 75, SPEED: 75, IQ: 75, ...attrs }, plan: { pace: 50, where: 50, risk: 50, ...plan }, signatures });
const sig = (technique, power = 3, speed = 2) => ({ technique, power, speed });
const WRESTLER = fighter("wrestler", { WRESTLING: 88, GRAPPLING: 80, STRIKING: 66 }, { where: 90, pace: 70 }, [sig("body_lock"), sig("inside_trip"), sig("double_leg"), sig("arm_triangle")]);
const STRIKER = fighter("striker", { STRIKING: 88, SPEED: 82, WRESTLING: 64 }, { where: 10 }, [sig("overhand"), sig("head_kick"), sig("calf_kick"), sig("counter_hook")]);
const THAI = fighter("thai", { STRIKING: 84, POWER: 80, WRESTLING: 70 }, { where: 25, pace: 60 }, [sig("clinch_knee"), sig("clinch_elbow"), sig("liver_kick"), sig("calf_kick")]);

const CLINCH_STRIKE_TYPES = new Set(["clinch_strikes", "big_shot", "knockdown"]);
const nameOf = (id) => TECHNIQUE_BY_ID[id].name;

// Every world division, neighbours on the ladder, plus clinch-heavy pairs.
const sample = (() => {
  const out = [];
  for (const wc of WEIGHT_CLASSES) {
    const ladder = world.divisions[wc.id];
    for (let i = 0; i < 24; i++) {
      out.push(simulateFight(world.fighters[ladder[i]], world.fighters[ladder[(i + 1 + (i % 4)) % ladder.length]], { seed: (i * 7919 + wc.limit) >>> 0, rounds: i % 3 === 0 ? 5 : 3 }));
    }
  }
  for (const seed of seeds(80, 5)) {
    out.push(simulateFight(WRESTLER, STRIKER, { seed }));
    out.push(simulateFight(THAI, WRESTLER, { seed }));
    out.push(simulateFight(WRESTLER, { ...WRESTLER, id: "w2", name: "w2" }, { seed, rounds: 5 }));
  }
  return out;
})();
const events = sample.flatMap((r) => r.events.map((e) => ({ r, e })));

test("grip configurations are physically consistent", () => {
  const HAND_FREE = new Set(["free", "wrist control", "frame"]);
  const count = (arms, kind) => arms.filter((a) => a === kind).length;
  for (const [id, g] of Object.entries(GRIPS)) {
    const X = g.arms.X;
    const Y = g.arms.Y;
    assert.equal(X.length, 2, `${id}: two arms each`);
    assert.equal(Y.length, 2);
    // An underhook always sits under an overhook on the other side.
    assert.equal(count(X, "underhook"), count(Y, "overhook"), `${id}: X underhooks vs Y overhooks`);
    assert.equal(count(Y, "underhook"), count(X, "overhook"), `${id}: Y underhooks vs X overhooks`);
    // A body lock takes both arms; it can't share a hand with a collar tie.
    for (const arms of [X, Y]) {
      if (arms.includes("body lock")) assert.deepEqual(arms, ["body lock", "body lock"], `${id}: body lock uses both arms`);
    }
    if (g.symmetric) assert.deepEqual([...X].sort(), [...Y].sort(), `${id}: symmetric grips mirror`);
    // Punches and elbows need a hand that isn't wrapped up in a grip.
    for (const role of ["X", "Y"]) {
      const arms = g.arms[role];
      const strikes = g.strikes[role] ?? g.strikes.X;
      const handy = strikes.filter((t) => !CLINCH_STRIKES[t].knee);
      if (handy.length) assert.ok(arms.some((a) => HAND_FREE.has(a)), `${id} ${role} punches with no free hand`);
      for (const t of strikes) assert.ok(CLINCH_STRIKES[t], `${id}: unknown clinch strike ${t}`);
      for (const t of g.takedowns[role] ?? g.takedowns.X) assert.ok(TECHNIQUE_BY_ID[t], `${id}: unknown takedown ${t}`);
    }
  }
});

test("every clinch position the engine produces is a valid, self-consistent configuration", () => {
  let clinches = 0;
  for (const { e } of events) {
    for (const p of [e.positionBefore, e.positionAfter]) {
      if (p.type !== "clinch") continue;
      clinches++;
      assert.ok(GRIPS[p.grip], `unknown grip ${p.grip}`);
      assert.ok(p.env === "open" || p.env === "cage");
      assert.equal(p.against === null, p.env === "open", "only a cage clinch has someone against the fence");
      assert.equal(p.by === null, !!GRIPS[p.grip].symmetric, "symmetric grips have no owner, the rest have one");
      assert.deepEqual(p, makeClinch(p, p.idle), "control and owner match the rules");
    }
  }
  assert.ok(clinches > 2000, `only ${clinches} clinch positions in the sample`);
});

test("control rules: neutral clinching is nobody's control, pressure and dominant grips are", () => {
  assert.equal(makeClinch({ grip: "neutral" }).control, null);
  assert.equal(makeClinch({ grip: "neutral", env: "cage", against: "A" }).control, null);
  assert.equal(makeClinch({ grip: "over_under" }).control, null);
  assert.equal(makeClinch({ grip: "over_under", env: "cage", against: "A" }).control, "B");
  assert.equal(makeClinch({ grip: "underhook", by: "A" }).control, null, "a single underhook in the open isn't control yet");
  assert.equal(makeClinch({ grip: "underhook", by: "B", env: "cage", against: "A" }).control, "B");
  assert.equal(makeClinch({ grip: "underhook", by: "A", env: "cage", against: "A" }).control, null, "pinned fighter with an underhook: contested");
  assert.equal(makeClinch({ grip: "double_underhooks", by: "A", env: "cage", against: "A" }).control, "A", "grip control can beat cage pressure");
  assert.equal(makeClinch({ grip: "thai_plum", by: "B" }).control, "B");
  assert.equal(controllerOf({ type: "standing", top: null }), null);
  assert.equal(controllerOf({ type: "ground", top: "A" }), "A");
});

test("positions only change through the exchanges that change them", () => {
  const GRIP_CHANGERS = new Set(["clinch_grip", "clinch_takedown_stuffed", "signature"]);
  const PLACE_CHANGERS = new Set(["cage_pressure", "cage_reversal", "clinch_circle_off", "clinch_takedown_stuffed", "signature"]);
  for (const { e } of events) {
    const b = e.positionBefore;
    const a = e.positionAfter;
    if (b.type !== "clinch" || a.type !== "clinch") continue;
    if (a.grip !== b.grip || a.by !== b.by) assert.ok(GRIP_CHANGERS.has(e.type), `${e.type} changed the grip`);
    if (a.env !== b.env || a.against !== b.against) assert.ok(PLACE_CHANGERS.has(e.type), `${e.type} moved the clinch`);
    if (e.type === "cage_reversal") assert.equal(a.against, e.target, "a reversal puts the other fighter on the fence");
  }
});

test("clinch strikes and takedowns only come from grips that allow them", () => {
  let strikes = 0;
  let tds = 0;
  for (const { e } of events) {
    const b = e.positionBefore;
    if (b.type !== "clinch") continue;
    if (CLINCH_STRIKE_TYPES.has(e.type)) {
      strikes++;
      assert.ok(strikeOptions(b, e.actor).includes(e.technique), `${e.technique} from ${b.grip} (${e.actor === b.by ? "owner" : "other"})`);
    }
    if (e.type === "clinch_takedown" || e.type === "clinch_takedown_stuffed") {
      tds++;
      assert.ok(takedownOptions(b, e.actor).map(nameOf).includes(e.technique), `${e.technique} from ${b.grip}`);
    }
    if (e.type === "clinch_takedown") assert.deepEqual(e.positionAfter, { type: "ground", top: e.actor }, "a clinch takedown lands in top position");
  }
  assert.ok(strikes > 300 && tds > 100, `sample too thin: ${strikes} strike exchanges, ${tds} takedown attempts`);
});

test("clinch signatures fire only from the clinch and only when the grip allows them", () => {
  let fired = 0;
  for (const { e } of events) {
    if (e.type !== "signature") continue;
    const role = signatureRole(e.positionBefore, e.actor);
    assert.equal(signaturePosition({ technique: e.signature.technique }), role);
    if (role === "clinch") {
      fired++;
      assert.ok(clinchAllows(e.positionBefore, e.actor, e.signature.technique), `${e.signature.technique} from ${e.positionBefore.grip}`);
    }
  }
  assert.ok(fired > 20, `only ${fired} clinch signatures fired`);
});

test("fighters get into the clinch every way a real fight does", () => {
  const seen = { entry: 0, stuffedIntoClinch: 0, stuffedApart: 0, tieUp: 0 };
  for (const { e } of events) {
    if (e.type === "clinch_entry") seen.entry++;
    if (e.type === "takedown_stuffed") seen[e.positionAfter.type === "clinch" ? "stuffedIntoClinch" : "stuffedApart"]++;
    if (e.detail?.tieUp) {
      seen.tieUp++;
      assert.equal(e.positionAfter.type, "clinch");
    }
  }
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 5, `${k}: ${v}`);
});

test("clinches can last, stalled ones get split up, and nothing survives the horn", () => {
  let longest = 0;
  let refBreaks = 0;
  for (const r of sample) {
    let run = 0;
    for (const e of r.events) {
      if (r.events[e.index - 1]?.round !== e.round) {
        assert.equal(e.positionBefore.type, "standing", "every round starts apart");
        run = 0;
      }
      run = e.positionBefore.type === "clinch" ? run + 1 : 0;
      longest = Math.max(longest, run);
      if (e.type === "referee_break") {
        refBreaks++;
        assert.equal(e.positionBefore.type, "clinch");
        assert.equal(e.positionAfter.type, "standing");
        assert.equal(e.strikes, null, "a separation isn't a strike");
      }
    }
    const perRound = {};
    for (const e of r.events) perRound[e.round] = (perRound[e.round] ?? 0) + 1;
    for (const n of Object.values(perRound)) assert.ok(n <= EXCHANGES_PER_ROUND);
  }
  assert.ok(longest >= 4, `an active clinch should be able to last most of a round (longest ${longest})`);
  assert.ok(refBreaks > 0, "inactive clinches sometimes end with a referee separation");
});

test("the referee only separates a stalled clinch", () => {
  for (const { r, e } of events) {
    if (e.type !== "referee_break") continue;
    // Separation follows leaning: either this exchange was the stall, or the
    // ones right before it were. Real work resets the count.
    const prev = r.events[e.index - 1];
    if (prev?.positionAfter.type === "clinch" && prev.round === e.round) {
      assert.equal(prev.positionAfter.idle, e.positionBefore.idle);
    }
  }
  for (const { e } of events) {
    if (e.positionAfter.type === "clinch" && e.type !== "clinch_stall") assert.equal(e.positionAfter.idle, 0, `${e.type} should reset the referee count`);
  }
});

test("clinch strikes can finish fights, but trips and throws are never knockdowns", () => {
  const methods = new Set();
  for (const { r, e } of events) {
    if (e.finish && e.positionBefore.type === "clinch" && r.method === "KO/TKO") methods.add(r.finish.technique);
    if (e.type === "clinch_takedown" || e.type === "clinch_takedown_stuffed") assert.ok(e.type !== "knockdown" && !e.knockdown);
  }
  assert.ok([...methods].some((m) => ["knee", "elbow", "punches"].includes(m)), `clinch KO techniques: ${[...methods]}`);
});

test("styles clinch like themselves", () => {
  const n = 250;
  const avg = (a, b, f) => seeds(n, 33).reduce((s, seed) => s + f(simulateFight(a, b, { seed })), 0) / n;
  const clinchTdBy = (side) => (r) => r.events.filter((e) => e.actor === side && (e.type === "clinch_takedown" || e.type === "clinch_takedown_stuffed")).length;
  const clinchExchanges = (r) => r.events.filter((e) => e.positionBefore.type === "clinch").length;
  const kneesBy = (side) => (r) => r.events.filter((e) => e.actor === side && e.positionBefore.type === "clinch" && /knee/.test(e.technique ?? "")).length;
  const opp = flat("opp", 75);

  assert.ok(avg(WRESTLER, opp, clinchTdBy("A")) > avg(STRIKER, opp, clinchTdBy("A")) * 3, "wrestlers look for clinch takedowns far more than strikers");
  assert.ok(avg(WRESTLER, opp, clinchExchanges) > avg(STRIKER, opp, clinchExchanges) * 1.5, "wrestlers spend more time tied up");
  assert.ok(avg(THAI, opp, kneesBy("A")) > avg(STRIKER, opp, kneesBy("A")) * 1.5, "Muay Thai fighters throw more clinch knees");
  assert.ok(avg(STRIKER, { ...STRIKER, id: "s2", name: "s2" }, clinchExchanges) < avg(WRESTLER, { ...WRESTLER, id: "w2", name: "w2" }, clinchExchanges) / 2,
    "two strikers barely clinch; two wrestlers clinch a lot");
});

test("clinch work costs energy, and failed attacks cost the attacker more", () => {
  const a = flat("a", 75);
  const b = flat("b", 75);
  let attacker = 0;
  let defender = 0;
  let leaner = 0;
  let leanedOn = 0;
  for (const seed of seeds(600, 9)) {
    const r = simulateFight(a, b, { seed });
    r.events.forEach((e, i) => {
      const prev = r.events[i - 1];
      if (!prev || prev.round !== e.round) return;
      const d = (side) => e.snapshot[side].fatigue - prev.snapshot[side].fatigue;
      if (e.type === "clinch_takedown_stuffed") { attacker += d(e.actor); defender += d(e.target); }
      if (e.type === "clinch_stall") { leaner += d(e.actor); leanedOn += d(e.target); }
    });
  }
  assert.ok(attacker > defender * 1.2, `failed takedowns: attacker ${attacker.toFixed(2)} vs defender ${defender.toFixed(2)}`);
  assert.ok(leanedOn > leaner, "carrying a fighter leaning on you is tiring too");
});

test("clinch commentary is gender-neutral and the indicator never calls a neutral grip dominant", () => {
  const names = { A: "Mercer", B: "Voss" };
  for (const { e } of events) {
    const line = describeEvent(e, names);
    assert.ok(line && !/undefined|null/.test(line), `${e.type}: ${line}`);
    assert.ok(!/\b(he|she|him|her|his|hers)\b/i.test(line), `gendered: ${line}`);
  }
  for (const grip of Object.keys(GRIPS)) {
    for (const env of ["open", "cage"]) {
      const p = makeClinch({ grip, by: "A", env, against: env === "cage" ? "A" : null });
      const { title, detail } = describePosition(p, names);
      assert.ok(title && detail);
      if (GRIPS[grip].symmetric) assert.ok(/contested/.test(detail), `${grip}: ${detail}`);
    }
  }
  const split = describePosition(makeClinch({ grip: "underhook", by: "A", env: "cage", against: "A" }), names);
  assert.match(split.detail, /Voss pressing/, "cage pressure and grip shown separately when they belong to different fighters");
  assert.match(split.detail, /Mercer, single underhook/);
});

test("clinch fights are deterministic", () => {
  for (const seed of seeds(15, 2)) {
    assert.deepEqual(simulateFight(WRESTLER, THAI, { seed, rounds: 5 }), simulateFight(WRESTLER, THAI, { seed, rounds: 5 }));
  }
});
