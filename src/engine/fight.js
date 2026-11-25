// =========================================================================
//  FIGHT ENGINE
// =========================================================================
// Pure and deterministic: simulateFight(a, b, { seed }) always returns the
// same result for the same inputs. No React, no DOM, no Math.random. The UI
// takes the finished result and animates toward it; it never re-derives or
// re-rolls anything ("engine decides, UI reveals").
//
// A fight is a series of rounds, and each round is a series of exchanges.
// Each exchange resolves one thing: a striking exchange, a takedown attempt,
// a ground exchange, or a submission attempt. That's the unit where
// player-chosen moves plug in later: an exchange becomes "which move did
// each fighter commit to", instead of the engine choosing for them.
//
// State carried across the whole fight:
//   damage   - accumulated, raises knockdown/stoppage risk and saps output
//   fatigue  - grows every exchange from (100 - CARDIO), more when grappling
//   momentum - -1..1 tug of war (+ favors corner A). Snowballs a little:
//              the fighter with momentum lands and finishes slightly more.
//
// Starting math adapted from cagelab's round-based simulateRounds (phase
// output, POWER vs CHIN damage, fatigue from CARDIO), rebuilt at exchange
// granularity. Tuning targets live in scripts/calibrate.mjs.

import { createRng } from "./rng.js";

export const ENGINE_VERSION = 1;
export const ATTR_KEYS = ["STRIKING", "GRAPPLING", "WRESTLING", "CARDIO", "POWER", "CHIN", "SPEED", "IQ"];
export const ROUND_SECONDS = 300;
export const EXCHANGES_PER_ROUND = 8;

const MAX_FATIGUE = 0.6;
const STOPPAGE_DAMAGE = 100;

const STAND_STRIKES = ["jab-cross", "left hook", "right hand", "leg kick", "body kick", "uppercut", "elbow", "knee"];
const KO_STRIKES = ["right hand", "left hook", "head kick", "uppercut", "knee", "elbow"];
const GNP_STRIKES = ["elbows", "hammerfists", "short punches"];
const TOP_SUBS = ["rear-naked choke", "arm-triangle choke", "kimura", "armbar", "d'arce choke"];
const BOTTOM_SUBS = ["guillotine", "triangle choke", "armbar"];

const STANDING = Object.freeze({ type: "standing", top: null });

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const other = (side) => (side === "A" ? "B" : "A");
const sign = (side) => (side === "A" ? 1 : -1);
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

export function formatClock(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function makeCorner(fighter) {
  return {
    attrs: fighter.attrs,
    damage: 0,
    fatigue: 0,
    stats: { sigLanded: 0, tdLanded: 0, tdAttempts: 0, subAttempts: 0, knockdowns: 0, controlSecs: 0 },
  };
}

// Effective rating: fatigue and accumulated damage both sap output.
function eff(c, key) {
  return c.attrs[key] * (1 - c.fatigue * 0.5) * (1 - Math.min(c.damage, 70) / 220);
}

function strikeRating(c) {
  return eff(c, "STRIKING") * 0.55 + eff(c, "SPEED") * 0.3 + eff(c, "IQ") * 0.15;
}

// How much of an incoming shot actually lands. CHIN 90 -> ~0.76, CHIN 60 -> ~0.99.
function chinFactor(c) {
  return 1.45 - c.attrs.CHIN / 130;
}

function shootChance(att, def) {
  return clamp(0.08 + (att.attrs.WRESTLING - def.attrs.WRESTLING) / 200 + (att.attrs.GRAPPLING - def.attrs.GRAPPLING) / 500, 0.02, 0.28);
}

// ---- Exchange resolvers ---------------------------------------------------
// Each returns an outcome; the main loop does the shared bookkeeping
// (fatigue, points, momentum, the event record).

function standingExchange(C, momentum, rng) {
  const sA = shootChance(C.A, C.B);
  const sB = shootChance(C.B, C.A);
  const r = rng.next();
  if (r < sA) return takedownAttempt("A", C, momentum, rng);
  if (r < sA + sB) return takedownAttempt("B", C, momentum, rng);
  return strikeExchange(C, momentum, rng);
}

function takedownAttempt(side, C, momentum, rng) {
  const def = other(side);
  const att = C[side];
  att.stats.tdAttempts++;
  const p = clamp(0.42 + (eff(att, "WRESTLING") - eff(C[def], "WRESTLING")) / 110 + momentum * sign(side) * 0.1, 0.12, 0.8);
  if (rng.chance(p)) {
    att.stats.tdLanded++;
    return {
      type: "takedown", actor: side, target: def,
      points: { [side]: 2.5 },
      exertion: { [side]: 1.6, [def]: 1.4 },
      position: { type: "ground", top: side },
    };
  }
  return {
    type: "takedown_stuffed", actor: side, target: def,
    points: { [def]: 0.75 },
    exertion: { [side]: 1.8, [def]: 1.2 },
    position: STANDING,
  };
}

function strikeExchange(C, momentum, rng) {
  const pA = clamp(0.5 + (strikeRating(C.A) - strikeRating(C.B)) / 90 + momentum * 0.1, 0.2, 0.8);
  const w = rng.chance(pA) ? "A" : "B";
  const l = other(w);
  const W = C[w];
  const L = C[l];

  const landed = { [w]: rng.int(2, 5), [l]: rng.int(0, 2) };
  W.stats.sigLanded += landed[w];
  L.stats.sigLanded += landed[l];

  const bigChance = clamp(0.1 + (W.attrs.POWER - L.attrs.CHIN) / 250 + momentum * sign(w) * 0.03, 0.03, 0.18);
  const big = rng.chance(bigChance);
  const quality = rng.next();
  const damage = (2.5 + (eff(W, "POWER") / 100) * 5 * (0.5 + quality)) * chinFactor(L) * (big ? 2.4 : 1);
  const technique = big ? rng.pick(KO_STRIKES) : rng.pick(STAND_STRIKES);
  L.damage += damage;

  let type = big ? "big_shot" : "strikes";
  let position = STANDING;
  let finish = null;
  if (big) {
    const kdChance = clamp(0.3 + (L.damage - 20) / 90 + (W.attrs.POWER - L.attrs.CHIN) / 200, 0.1, 0.75);
    if (rng.chance(kdChance)) {
      type = "knockdown";
      W.stats.knockdowns++;
      const koChance = clamp(0.36 + (L.damage - 30) / 100 + (W.attrs.POWER - L.attrs.CHIN) / 150, 0.08, 0.85);
      if (rng.chance(koChance)) finish = { method: "KO/TKO", by: w, technique };
      else if (rng.chance(0.5)) position = { type: "ground", top: w };
    }
  }
  if (!finish && L.damage >= STOPPAGE_DAMAGE) finish = { method: "KO/TKO", by: w, technique: "strikes" };

  return {
    type, actor: w, target: l, technique, damage, landed, finish, position,
    points: { [w]: damage / 2.5 + 1 + (type === "knockdown" ? 4 : 0) },
    exertion: { A: 1, B: 1 },
  };
}

function groundExchange(C, top, momentum, rng) {
  const bottom = other(top);
  const T = C[top];
  const Bo = C[bottom];

  const bottomGame = eff(Bo, "WRESTLING") * 0.5 + eff(Bo, "GRAPPLING") * 0.5;
  const topGame = eff(T, "WRESTLING") * 0.6 + eff(T, "GRAPPLING") * 0.4;
  const escape = clamp(0.28 + (bottomGame - topGame) / 110 - momentum * sign(top) * 0.08, 0.08, 0.65);
  if (rng.chance(escape)) {
    return {
      type: "escape", actor: bottom, target: top,
      points: { [bottom]: 0.75 },
      exertion: { [bottom]: 1.5, [top]: 1.2 },
      position: STANDING,
    };
  }

  const subTop = clamp(0.14 + (T.attrs.GRAPPLING - Bo.attrs.GRAPPLING) / 220, 0.04, 0.3);
  const subBottom = clamp(0.03 + (Bo.attrs.GRAPPLING - T.attrs.GRAPPLING) / 260, 0.01, 0.12);
  const r = rng.next();
  if (r < subTop) return subAttempt(top, false, C, momentum, rng);
  if (r < subTop + subBottom) return subAttempt(bottom, true, C, momentum, rng);

  // Ground and pound.
  const quality = rng.next();
  const damage = (1.5 + (eff(T, "POWER") / 100) * 3.5 * (0.5 + quality)) * chinFactor(Bo);
  Bo.damage += damage;
  const landed = { [top]: rng.int(3, 7), [bottom]: 0 };
  T.stats.sigLanded += landed[top];
  let finish = null;
  if (Bo.damage >= STOPPAGE_DAMAGE || (Bo.damage > 55 && rng.chance((Bo.damage - 55) / 150))) {
    finish = { method: "KO/TKO", by: top, technique: rng.pick(GNP_STRIKES) };
  }
  return {
    type: "ground_strikes", actor: top, target: bottom,
    technique: finish ? finish.technique : rng.pick(GNP_STRIKES),
    damage, landed, finish,
    points: { [top]: damage / 2.5 + 1.5 },
    exertion: { [top]: 1.3, [bottom]: 1.4 },
    position: { type: "ground", top },
  };
}

function subAttempt(side, fromBottom, C, momentum, rng) {
  const def = other(side);
  const att = C[side];
  const D = C[def];
  att.stats.subAttempts++;
  const technique = rng.pick(fromBottom ? BOTTOM_SUBS : TOP_SUBS);
  const p = clamp(
    0.2 + (eff(att, "GRAPPLING") - eff(D, "GRAPPLING")) / 110 + D.fatigue * 0.35 + D.damage / 280
      + momentum * sign(side) * 0.05 - (fromBottom ? 0.06 : 0),
    0.04, 0.6,
  );
  const base = {
    actor: side, target: def, technique,
    points: { [side]: 2, [def]: 0.5 },
    exertion: { [side]: 1.7, [def]: 1.5 },
  };
  if (rng.chance(p)) {
    return { ...base, type: "submission", finish: { method: "Submission", by: side, technique }, position: { type: "ground", top: fromBottom ? def : side } };
  }
  let position;
  if (fromBottom) position = rng.chance(0.4) ? STANDING : { type: "ground", top: def };
  else position = rng.chance(0.35) ? STANDING : { type: "ground", top: side };
  return { ...base, type: "sub_defended", position };
}

// ---- Scoring --------------------------------------------------------------

function scoreCards(rounds, rng) {
  return [0, 1, 2].map(() => {
    let A = 0;
    let B = 0;
    for (const rd of rounds) {
      const a = rd.points.A * rng.range(0.85, 1.15);
      const b = rd.points.B * rng.range(0.85, 1.15);
      const hi = Math.max(a, b);
      const lo = Math.min(a, b);
      const loserScore = hi - lo > 24 && lo < hi * 0.2 ? 8 : 9;
      if (a >= b) { A += 10; B += loserScore; } else { B += 10; A += loserScore; }
    }
    return { A, B };
  });
}

function decide(cards) {
  const aCards = cards.filter((c) => c.A > c.B).length;
  const bCards = cards.filter((c) => c.B > c.A).length;
  const draws = 3 - aCards - bCards;
  if (aCards >= 2 || bCards >= 2) {
    const winner = aCards >= 2 ? "A" : "B";
    const loserCards = winner === "A" ? bCards : aCards;
    const decisionType = loserCards === 0 && draws === 0 ? "Unanimous" : loserCards === 1 ? "Split" : "Majority";
    return { winner, decisionType };
  }
  return { winner: null, decisionType: draws === 3 ? "Unanimous" : draws === 2 ? "Majority" : "Split" };
}

// ---- Main entry -----------------------------------------------------------

export function simulateFight(fighterA, fighterB, options = {}) {
  const seed = (options.seed ?? 1) >>> 0;
  const totalRounds = options.rounds ?? 3;
  const rng = createRng(seed);
  const C = { A: makeCorner(fighterA), B: makeCorner(fighterB) };

  let momentum = 0;
  let leader = null;
  let finish = null;
  const events = [];
  const rounds = [];

  for (let round = 1; round <= totalRounds && !finish; round++) {
    let position = STANDING;
    let prevT = 0;
    const points = { A: 0, B: 0 };

    for (let x = 0; x < EXCHANGES_PER_ROUND && !finish; x++) {
      const t = Math.round(((x + 0.1 + rng.next() * 0.8) / EXCHANGES_PER_ROUND) * ROUND_SECONDS);
      if (position.type === "ground") C[position.top].stats.controlSecs += t - prevT;

      const positionBefore = position;
      const o = position.type === "standing"
        ? standingExchange(C, momentum, rng)
        : groundExchange(C, position.top, momentum, rng);

      for (const side of ["A", "B"]) {
        const c = C[side];
        const drain = ((100 - c.attrs.CARDIO) / 2600 + 0.004) * (o.exertion?.[side] ?? 1);
        c.fatigue = clamp(c.fatigue + drain, 0, MAX_FATIGUE);
      }

      const pA = o.points.A ?? 0;
      const pB = o.points.B ?? 0;
      points.A += pA;
      points.B += pB;
      momentum = clamp(momentum * 0.72 + clamp((pA - pB) / 14, -0.55, 0.55), -1, 1);
      const nowLeader = momentum >= 0.3 ? "A" : momentum <= -0.3 ? "B" : leader;
      const flipped = leader !== null && nowLeader !== leader;
      leader = nowLeader;

      position = o.position;
      prevT = t;
      if (o.finish) finish = { ...o.finish, round, time: t, clock: formatClock(t) };

      events.push({
        index: events.length,
        round, t, clock: formatClock(t),
        type: o.type, actor: o.actor, target: o.target,
        technique: o.technique ?? null,
        damage: o.damage != null ? r1(o.damage) : 0,
        landed: o.landed ?? null,
        positionBefore, positionAfter: position,
        momentum: r3(momentum), flipped,
        finish: !!o.finish,
        snapshot: {
          A: { damage: r1(C.A.damage), fatigue: r3(C.A.fatigue) },
          B: { damage: r1(C.B.damage), fatigue: r3(C.B.fatigue) },
        },
      });
    }

    if (!finish && position.type === "ground") C[position.top].stats.controlSecs += ROUND_SECONDS - prevT;
    rounds.push({ round, points: { A: r1(points.A), B: r1(points.B) }, _raw: points });

    // Between rounds: some recovery, and the corner resets momentum halfway.
    for (const side of ["A", "B"]) {
      C[side].fatigue *= 0.75;
      C[side].damage *= 0.72;
    }
    momentum *= 0.5;
  }

  let winner;
  let method;
  let decisionType = null;
  let scorecards = null;
  if (finish) {
    winner = finish.by;
    method = finish.method;
  } else {
    scorecards = scoreCards(rounds.map((rd) => ({ points: rd._raw })), rng);
    ({ winner, decisionType } = decide(scorecards));
    method = winner ? "Decision" : "Draw";
  }

  return {
    engineVersion: ENGINE_VERSION,
    seed,
    totalRounds,
    fighters: {
      A: { id: fighterA.id, name: fighterA.name },
      B: { id: fighterB.id, name: fighterB.name },
    },
    winner,
    method,
    decisionType,
    finish: finish ? { round: finish.round, time: finish.time, clock: finish.clock, by: finish.by, technique: finish.technique } : null,
    events,
    rounds: rounds.map(({ round, points }) => ({ round, points })),
    scorecards,
    stats: { A: { ...C.A.stats }, B: { ...C.B.stats } },
  };
}

// Monte Carlo odds for the pre-fight preview: just runs the real engine many
// times on fixed seeds, so the odds can never drift from what the engine does.
export function estimateOdds(fighterA, fighterB, { rounds = 3, samples = 300, seedBase = 0x9e3779b9 } = {}) {
  let A = 0;
  let B = 0;
  let draw = 0;
  let finishes = 0;
  for (let i = 0; i < samples; i++) {
    const res = simulateFight(fighterA, fighterB, { rounds, seed: (seedBase + i * 2654435761) >>> 0 });
    if (res.winner === "A") A++;
    else if (res.winner === "B") B++;
    else draw++;
    if (res.finish) finishes++;
  }
  return { A: A / samples, B: B / samples, draw: draw / samples, finishRate: finishes / samples };
}
