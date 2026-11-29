import { test } from "node:test";
import assert from "node:assert/strict";
import { simulateFight, estimateOdds, signatureRole } from "../src/engine/fight.js";
import {
  validateLoadout, signatureGate, signaturePosition, budgetUsed,
  SIGNATURE_BUDGET, SIGNATURE_SLOTS, BASE_TECHNIQUES, CATEGORIES, BOTTOM_GATE_DISCOUNT, CLINCH_CONTROL_GATE_DISCOUNT, TECHNIQUE_BY_ID,
} from "../src/engine/moves.js";
import { describeEvent } from "../src/engine/commentary.js";
import { FIGHTERS, FIGHTER_BY_ID } from "../src/data/fighters.js";

const seeds = (n, base = 1) => Array.from({ length: n }, (_, i) => (base + i * 2654435761) >>> 0);
const flat = (id, v, extra = {}) => ({ id, name: id, attrs: { STRIKING: v, GRAPPLING: v, WRESTLING: v, CARDIO: v, POWER: v, CHIN: v, SPEED: v, IQ: v }, ...extra });
const loadout = (sigs) => sigs.map(([technique, power, speed]) => ({ technique, power, speed }));
const validSigs = () => loadout([["overhand", 3, 2], ["double_leg", 2, 3], ["rnc", 3, 2], ["triangle", 2, 3]]);
const NEUTRAL = { pace: 50, where: 50, risk: 50 };

// ---- Data model -----------------------------------------------------------

test("every roster fighter has a valid loadout of real techniques", () => {
  for (const f of FIGHTERS) {
    assert.deepEqual(validateLoadout(f), [], f.id);
    assert.equal(f.signatures.length, SIGNATURE_SLOTS);
    for (const s of f.signatures) assert.deepEqual(Object.keys(s).sort(), ["power", "speed", "technique"], `${f.id} has extra signature fields`);
  }
});

test("loadout validation catches each kind of mistake", () => {
  assert.deepEqual(validateLoadout({ plan: NEUTRAL, signatures: validSigs() }), []);

  const tooFew = validSigs().slice(0, 3);
  assert.match(validateLoadout({ plan: NEUTRAL, signatures: tooFew }).join(), /exactly 4/);

  const overBudget = loadout([["overhand", 5, 5], ["suplex", 5, 5], ["rnc", 1, 1], ["triangle", 1, 1]]);
  assert.ok(budgetUsed(overBudget) > SIGNATURE_BUDGET);
  assert.match(validateLoadout({ plan: NEUTRAL, signatures: overBudget }).join(), /budget/);

  const badStat = validSigs(); badStat[0] = { ...badStat[0], power: 6 };
  assert.match(validateLoadout({ plan: NEUTRAL, signatures: badStat }).join(), /power must be/);

  const badTech = validSigs(); badTech[1] = { ...badTech[1], technique: "chokeslam" };
  assert.match(validateLoadout({ plan: NEUTRAL, signatures: badTech }).join(), /unknown technique/);

  const dupes = validSigs(); dupes[2] = { ...dupes[2], technique: "overhand" };
  assert.match(validateLoadout({ plan: NEUTRAL, signatures: dupes }).join(), /different technique/);

  assert.match(validateLoadout({ plan: { ...NEUTRAL, risk: 101 }, signatures: validSigs() }).join(), /risk/);
});

test("every technique maps to a known category, and gates grow with power + speed", () => {
  for (const t of BASE_TECHNIQUES) assert.ok(CATEGORIES[t.category], t.id);
  const weak = { technique: "overhand", power: 1, speed: 1 };
  const strong = { technique: "overhand", power: 5, speed: 5 };
  assert.ok(signatureGate(weak) < signatureGate(strong));
  assert.ok(signatureGate(weak) > 0.3, "every standing gate must exceed the momentum leader threshold");
});

// ---- Engine behavior ------------------------------------------------------

test("a neutral plan with no signatures is the same as no loadout at all", () => {
  for (const seed of seeds(30)) {
    const plain = simulateFight(flat("a", 76), flat("b", 74), { seed });
    const neutral = simulateFight(flat("a", 76, { plan: NEUTRAL, signatures: [] }), flat("b", 74, { plan: NEUTRAL, signatures: [] }), { seed });
    assert.deepEqual(neutral, plain);
  }
});

test("loadout fights are deterministic", () => {
  for (const seed of seeds(20, 3)) {
    assert.deepEqual(
      simulateFight(FIGHTER_BY_ID.dutra, FIGHTER_BY_ID.calloway, { seed }),
      simulateFight(FIGHTER_BY_ID.dutra, FIGHTER_BY_ID.calloway, { seed }),
    );
  }
});

test("signatures only fire with enough momentum and from the right position", () => {
  let fired = 0;
  for (const a of FIGHTERS) for (const b of FIGHTERS) {
    if (a === b) continue;
    for (const seed of seeds(25, 11)) {
      const r = simulateFight(a, b, { seed });
      const owners = { A: a, B: b };
      r.events.forEach((e, i) => {
        if (e.type !== "signature") return;
        fired++;
        const prev = r.events[i - 1];
        const before = !prev ? 0 : prev.round !== e.round ? prev.momentum * 0.5 : prev.momentum;
        const own = before * (e.actor === "A" ? 1 : -1);
        const sig = owners[e.actor].signatures.find((s) => s.technique === e.signature.technique);
        assert.ok(sig, "signature not in the actor's loadout");
        assert.equal(e.signature.name, TECHNIQUE_BY_ID[sig.technique].name, "signatures are always shown by their real technique name");

        const pos = e.positionBefore;
        const role = signatureRole(pos, e.actor);
        assert.equal(signaturePosition(sig), role, `${sig.technique} used from ${role}`);
        const discount = role === "bottom" ? BOTTOM_GATE_DISCOUNT : role === "clinch" && pos.control === e.actor ? CLINCH_CONTROL_GATE_DISCOUNT : 0;
        assert.ok(own >= signatureGate(sig) - discount - 0.002, `${sig.technique} fired at momentum ${own}`);
      });
    }
  }
  assert.ok(fired > 500, `only ${fired} signature attempts across the round-robin`);
});

test("game plan sliders push the fight the way they say", () => {
  const avg = (fn, fa, fb, n = 500) => seeds(n, 21).reduce((s, seed) => s + fn(simulateFight(fa, fb, { seed })), 0) / n;
  const opp = flat("opp", 75);

  const tds = (r) => r.stats.total.A.td.attempted;
  assert.ok(
    avg(tds, flat("a", 75, { plan: { ...NEUTRAL, where: 100 } }), opp) > avg(tds, flat("a", 75, { plan: { ...NEUTRAL, where: 0 } }), opp) + 1,
    "where=100 should shoot far more than where=0",
  );

  const kds = (r) => r.stats.total.A.knockdowns + r.stats.total.B.knockdowns;
  assert.ok(
    avg(kds, flat("a", 75, { plan: { ...NEUTRAL, risk: 100 } }), opp) > avg(kds, flat("a", 75, { plan: { ...NEUTRAL, risk: 0 } }), opp) * 1.2,
    "risk=100 should produce more knockdowns (both ways)",
  );

  const lateFatigue = (r) => r.events.at(-1).snapshot.A.fatigue;
  assert.ok(
    avg(lateFatigue, flat("a", 75, { plan: { ...NEUTRAL, pace: 100 } }), opp) > avg(lateFatigue, flat("a", 75, { plan: { ...NEUTRAL, pace: 0 } }), opp),
    "pace=100 should tire a fighter out faster",
  );
});

test("signature moves matter without taking over", () => {
  const bare = (f) => ({ ...f, signatures: [] });
  let n = 0, finWith = 0, finWithout = 0, sigFinishes = 0;
  for (const a of FIGHTERS) for (const b of FIGHTERS) {
    if (a === b) continue;
    for (const seed of seeds(40, 31)) {
      n++;
      const r = simulateFight(a, b, { seed });
      if (r.finish) { finWith++; if (r.events.at(-1).type === "signature") sigFinishes++; }
      if (simulateFight(bare(a), bare(b), { seed }).finish) finWithout++;
    }
  }
  assert.ok(finWith > finWithout, "signatures should add finishes");
  const share = sigFinishes / finWith;
  assert.ok(share > 0.15 && share < 0.5, `signature share of finishes ${(share * 100).toFixed(0)}%`);
  assert.ok(finWith / n < 0.7, `finish rate ${((finWith / n) * 100).toFixed(0)}%`);
});

test("a better fighter still usually beats a worse one, signatures or not", () => {
  const sigs = validSigs();
  const odds = estimateOdds(flat("a", 82, { plan: NEUTRAL, signatures: sigs }), flat("b", 72, { plan: NEUTRAL, signatures: sigs }), { samples: 600 });
  assert.ok(odds.A > 0.75, `favorite won ${(odds.A * 100).toFixed(0)}%`);
});

test("signature commentary uses the real technique name and never leaks undefined", () => {
  const names = { A: "Red", B: "Blue" };
  const seen = new Set();
  for (const a of FIGHTERS) for (const b of FIGHTERS) {
    if (a === b) continue;
    for (const seed of seeds(10, 41)) {
      for (const e of simulateFight(a, b, { seed }).events) {
        if (e.type !== "signature") continue;
        const line = describeEvent(e, names);
        assert.ok(line.toLowerCase().includes(e.signature.name.toLowerCase()), line);
        assert.ok(!line.includes("undefined"), line);
        assert.ok(!/the the |an an|a a/i.test(line), line);
        seen.add(`${e.signature.category}:${e.finish ? "finish" : e.landedSignature ? "landed" : "missed"}`);
      }
    }
  }
  for (const k of ["strike:landed", "strike:missed", "strike:finish", "takedown:landed", "takedown:missed", "top_sub:finish", "top_sub:missed"]) {
    assert.ok(seen.has(k), `never saw ${k}`);
  }
});
