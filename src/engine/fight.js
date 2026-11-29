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
// a ground exchange, a submission attempt, or a signature move.
//
// State carried across the whole fight:
//   damage   - accumulated, raises knockdown/stoppage risk and saps output
//   fatigue  - grows every exchange from (100 - CARDIO), more when grappling
//   momentum - -1..1 tug of war (+ favors corner A). Snowballs a little:
//              the fighter with momentum lands and finishes slightly more,
//              and only the fighter holding enough of it can attempt a
//              signature move (see moves.js). Attempts spend it.
//
// Each fighter's game plan (pace / where / risk, see moves.js) nudges the
// engine's choices. A neutral plan and no signatures reproduce engine v1
// exactly, including RNG consumption, so plain stat-only fighters still
// calibrate the same way.
//
// Starting math adapted from cagelab's round-based simulateRounds (phase
// output, POWER vs CHIN damage, fatigue from CARDIO), rebuilt at exchange
// granularity. Tuning targets live in scripts/calibrate.mjs.

import { createRng } from "./rng.js";
import { tallyStats } from "./stats.js";
import { STOPPAGE_DAMAGE, STANDING, clamp, other, sign, eff, strikeRating, chinFactor, topGame, bottomGame } from "./core.js";
import {
  clinchProfile, clinchEntryChance, clinchEntry, stuffedTakedownPosition, defensiveTieUp, clinchExchange, clinchAllows,
  resolveClinchSignature, strikeOptions, clinchTargetMix, clinchAccuracy, clinchTargetOf,
} from "./clinch.js";
import { normalizePlan, signatureGate, signaturePosition, signatureCategory, TECHNIQUE_BY_ID, BOTTOM_GATE_DISCOUNT, CLINCH_CONTROL_GATE_DISCOUNT } from "./moves.js";

export const ENGINE_VERSION = 4;
export const ATTR_KEYS = ["STRIKING", "GRAPPLING", "WRESTLING", "CARDIO", "POWER", "CHIN", "SPEED", "IQ"];
export const ROUND_SECONDS = 300;
export const EXCHANGES_PER_ROUND = 8;

const MAX_FATIGUE = 0.6;

const STAND_STRIKES = ["jab-cross", "left hook", "right hand", "leg kick", "body kick", "uppercut", "elbow", "knee"];
const KO_STRIKES = ["right hand", "left hook", "head kick", "uppercut", "knee", "elbow"];
const GNP_STRIKES = ["elbows", "hammerfists", "short punches"];
const TOP_SUBS = ["rear-naked choke", "arm-triangle choke", "kimura", "armbar", "d'arce choke"];
const BOTTOM_SUBS = ["guillotine", "triangle choke", "armbar"];

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

export function formatClock(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function makeCorner(fighter) {
  return {
    attrs: fighter.attrs,
    plan: normalizePlan(fighter.plan),
    signatures: fighter.signatures ?? [],
    damage: 0,
    fatigue: 0,
  };
}

function shootChance(att, def) {
  return clamp(
    0.08 + (att.attrs.WRESTLING - def.attrs.WRESTLING) / 200 + (att.attrs.GRAPPLING - def.attrs.GRAPPLING) / 500 + att.plan.where * 0.1,
    0.02, att.plan.where > 0 ? 0.38 : 0.28,
  );
}

// ---- Exchange resolvers ---------------------------------------------------
// Each returns an outcome; the main loop does the shared bookkeeping
// (fatigue, points, momentum, the event record).

// At range: a shot at a takedown, an attempt to tie up, or a striking exchange.
function standingExchange(C, momentum, rng, prof) {
  const sA = shootChance(C.A, C.B);
  const sB = shootChance(C.B, C.A);
  const cA = clinchEntryChance(C, "A", momentum, prof);
  const cB = clinchEntryChance(C, "B", momentum, prof);
  const r = rng.next();
  if (r < sA) return takedownAttempt("A", C, momentum, rng);
  if (r < sA + sB) return takedownAttempt("B", C, momentum, rng);
  if (r < sA + sB + cA) return clinchEntry("A", C, momentum, rng, prof);
  if (r < sA + sB + cA + cB) return clinchEntry("B", C, momentum, rng, prof);
  return strikeExchange(C, momentum, rng, prof);
}

function takedownAttempt(side, C, momentum, rng) {
  const def = other(side);
  const att = C[side];
  const p = clamp(0.42 + (eff(att, "WRESTLING") - eff(C[def], "WRESTLING")) / 110 + momentum * sign(side) * 0.1, 0.12, 0.8);
  if (rng.chance(p)) {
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
    position: stuffedTakedownPosition(side, rng),
  };
}

function strikeExchange(C, momentum, rng, prof) {
  const paceEdge = (C.A.plan.pace - C.B.plan.pace) * 0.03;
  const pA = clamp(0.5 + (strikeRating(C.A) - strikeRating(C.B)) / 90 + momentum * 0.1 + paceEdge, 0.2, 0.8);
  const w = rng.chance(pA) ? "A" : "B";
  const l = other(w);
  const W = C[w];
  const L = C[l];

  const landed = { [w]: rng.int(2, 5), [l]: rng.int(0, 2) };

  // Risk: a reckless winner throws more bombs; a reckless loser is easier to catch.
  const riskMult = (1 + W.plan.risk * 0.35) * (1 + L.plan.risk * 0.2);
  const bigChance = clamp(0.1 + (W.attrs.POWER - L.attrs.CHIN) / 250 + momentum * sign(w) * 0.03, 0.03, 0.18) * riskMult;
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
      const koChance = clamp(0.36 + (L.damage - 30) / 100 + (W.attrs.POWER - L.attrs.CHIN) / 150, 0.08, 0.85);
      if (rng.chance(koChance)) finish = { method: "KO/TKO", by: w, technique };
      else if (rng.chance(0.5)) position = { type: "ground", top: w };
    }
  }
  if (!finish && L.damage >= STOPPAGE_DAMAGE) finish = { method: "KO/TKO", by: w, technique: "strikes" };

  // Rocked but still on their feet: the hurt fighter may tie up to survive.
  let tieUp = false;
  if (big && !finish && position.type === "standing") {
    const clinch = defensiveTieUp(l, C, rng, prof);
    if (clinch) { position = clinch; tieUp = true; }
  }

  return {
    type, actor: w, target: l, technique, damage, landed, finish, position, tieUp,
    points: { [w]: damage / 2.5 + 1 + (type === "knockdown" ? 4 : 0) },
    exertion: { A: 1, B: 1 },
  };
}

function groundExchange(C, top, momentum, rng) {
  const bottom = other(top);
  const T = C[top];
  const Bo = C[bottom];

  // A bottom fighter who wants it standing works harder to get up; a top
  // fighter who wants it on the mat works harder to keep it there.
  const planPull = -Bo.plan.where * 0.08 - T.plan.where * 0.06;
  const escape = clamp(0.28 + (bottomGame(Bo) - topGame(T)) / 110 - momentum * sign(top) * 0.08 + planPull, 0.08, 0.65);
  if (rng.chance(escape)) {
    return {
      type: "escape", actor: bottom, target: top,
      points: { [bottom]: 0.75 },
      exertion: { [bottom]: 1.5, [top]: 1.2 },
      position: STANDING,
    };
  }

  const subTop = clamp(0.14 + (T.attrs.GRAPPLING - Bo.attrs.GRAPPLING) / 220, 0.04, 0.3) * (1 + T.plan.risk * 0.3);
  const subBottom = clamp(0.03 + (Bo.attrs.GRAPPLING - T.attrs.GRAPPLING) / 260, 0.01, 0.12);
  const r = rng.next();
  if (r < subTop) return subAttempt(top, false, C, momentum, rng);
  if (r < subTop + subBottom) return subAttempt(bottom, true, C, momentum, rng);

  // Ground and pound.
  const quality = rng.next();
  const damage = (1.5 + (eff(T, "POWER") / 100) * 3.5 * (0.5 + quality)) * chinFactor(Bo);
  Bo.damage += damage;
  const landed = { [top]: rng.int(3, 7), [bottom]: 0 };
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
  return { ...base, type: "sub_defended", position: failedSubPosition(side, fromBottom, rng) };
}

function failedSubPosition(side, fromBottom, rng) {
  if (fromBottom) return rng.chance(0.4) ? STANDING : { type: "ground", top: other(side) };
  return rng.chance(0.35) ? STANDING : { type: "ground", top: side };
}

// ---- Signature moves ------------------------------------------------------

// Signatures are gated by momentum (see moves.js). Standing and on top, every
// gate is > 0.3, so only the fighter holding momentum can qualify. Guard
// submissions are comeback moves: from the bottom the gate drops by
// BOTTOM_GATE_DISCOUNT, so a fighter who's only a little behind can still
// throw one up. Returns null without touching the RNG when nobody has an
// eligible move, which is what keeps signature-less fights identical to v1.
function eligibleSignatures(C, side, position, momentum) {
  const own = momentum * sign(side);
  const role = signatureRole(position, side);
  const discount = role === "bottom" ? BOTTOM_GATE_DISCOUNT
    : role === "clinch" && position.control === side ? CLINCH_CONTROL_GATE_DISCOUNT : 0;
  return C[side].signatures.filter((s) => signaturePosition(s) === role && signatureGate(s) - discount <= own
    // In the clinch, the grip has to allow the technique: a knee from the
    // Thai clinch needs a collar tie, a mat return needs the back.
    && (role !== "clinch" || clinchAllows(position, side, s.technique)));
}

export function signatureRole(position, side) {
  if (position.type === "standing") return "standing";
  if (position.type === "clinch") return "clinch";
  return position.top === side ? "top" : "bottom";
}

function maybeSignature(C, position, momentum, rng) {
  const order = momentum >= 0 ? ["A", "B"] : ["B", "A"];
  for (const side of order) {
    const eligible = eligibleSignatures(C, side, position, momentum);
    if (eligible.length === 0) continue;

    const attemptChance = clamp(0.4 + C[side].plan.risk * 0.25, 0.15, 0.65);
    if (!rng.chance(attemptChance)) return null;

    // Weighted toward the bigger moves the fighter can currently afford.
    const total = eligible.reduce((s, m) => s + m.power + m.speed, 0);
    let roll = rng.next() * total;
    let sig = eligible[eligible.length - 1];
    for (const m of eligible) {
      roll -= m.power + m.speed;
      if (roll < 0) { sig = m; break; }
    }
    return resolveSignature(side, sig, C, rng, position, momentum);
  }
  return null;
}

function resolveSignature(side, sig, C, rng, position, momentum) {
  const def = other(side);
  const A = C[side];
  const D = C[def];
  const category = signatureCategory(sig);
  const techName = TECHNIQUE_BY_ID[sig.technique].name;
  const base = {
    type: "signature", actor: side, target: def,
    technique: techName,
    signature: { technique: sig.technique, name: techName, category, power: sig.power, speed: sig.speed },
    spend: signatureGate(sig) * 0.5,
  };
  const landedSig = (extra) => {
    return { ...base, landedSignature: true, ...extra };
  };
  const missed = (extra) => ({ ...base, landedSignature: false, ...extra });

  if (category === "clinch_strike" || category === "clinch_takedown") {
    return resolveClinchSignature(side, sig, category, position, C, momentum, rng, (landed, extra) => (landed ? landedSig(extra) : missed(extra)));
  }

  if (category === "strike") {
    const p = clamp(0.2 + sig.speed * 0.06 + (strikeRating(A) - strikeRating(D)) / 80, 0.1, 0.75);
    if (!rng.chance(p)) {
      const counter = (2 + rng.next() * 3) * chinFactor(A);
      A.damage += counter;
      return missed({ damage: 0, counterDamage: counter, landed: { [side]: 0, [def]: 1 }, points: { [def]: 3 }, exertion: { [side]: 1.6, [def]: 1 }, position: STANDING });
    }
    const damage = (5 + (eff(A, "POWER") / 100) * 7) * (1 + (sig.power - 1) * 0.22) * chinFactor(D);
    D.damage += damage;
    let knockdown = false;
    let finish = null;
    let position = STANDING;
    const kd = clamp(0.04 + sig.power * 0.07 + (D.damage - 20) / 100 + (A.attrs.POWER - D.attrs.CHIN) / 200, 0.1, 0.85);
    if (rng.chance(kd)) {
      knockdown = true;
      const ko = clamp(0.18 + sig.power * 0.05 + (D.damage - 30) / 100 + (A.attrs.POWER - D.attrs.CHIN) / 150, 0.1, 0.9);
      if (rng.chance(ko)) finish = { method: "KO/TKO", by: side, technique: techName };
      else if (rng.chance(0.5)) position = { type: "ground", top: side };
    }
    if (!finish && D.damage >= STOPPAGE_DAMAGE) finish = { method: "KO/TKO", by: side, technique: techName };
    return landedSig({
      damage, knockdown, finish, position, landed: { [side]: 1, [def]: 0 },
      points: { [side]: damage / 2.5 + 3 + (knockdown ? 4 : 0) },
      exertion: { [side]: 1.3, [def]: 1 },
    });
  }

  if (category === "takedown") {
    const p = clamp(0.36 + sig.speed * 0.07 + (eff(A, "WRESTLING") - eff(D, "WRESTLING")) / 90, 0.12, 0.85);
    if (!rng.chance(p)) {
      return missed({ damage: 0, points: { [def]: 2 }, exertion: { [side]: 2, [def]: 1.2 }, position: stuffedTakedownPosition(side, rng) });
    }
    const damage = (1.5 + sig.power * 1.6) * chinFactor(D);
    D.damage += damage;
    let finish = null;
    if (sig.power >= 4 && rng.chance(clamp((D.damage - 50) / 120 + 0.02 * sig.power, 0, 0.25))) {
      finish = { method: "KO/TKO", by: side, technique: techName };
    }
    return landedSig({
      damage, finish,
      points: { [side]: 3 + damage / 2 },
      exertion: { [side]: 1.5, [def]: 1.5 },
      position: { type: "ground", top: side },
    });
  }

  if (category === "ground_strike") {
    const p = clamp(0.45 + sig.speed * 0.06 + (topGame(A) - bottomGame(D)) / 120, 0.2, 0.85);
    if (!rng.chance(p)) {
      return missed({ damage: 0, landed: { [side]: 0, [def]: 0 }, points: { [def]: 1.5 }, exertion: { [side]: 1.5, [def]: 1.5 }, position: STANDING });
    }
    const damage = (3 + (eff(A, "POWER") / 100) * 5) * (1 + (sig.power - 1) * 0.2) * chinFactor(D);
    D.damage += damage;
    const landed = { [side]: rng.int(4, 8), [def]: 0 };
    let finish = null;
    if (D.damage >= STOPPAGE_DAMAGE || (D.damage > 45 && rng.chance(clamp((D.damage - 45) / 110 + sig.power * 0.04, 0, 0.8)))) {
      finish = { method: "KO/TKO", by: side, technique: techName };
    }
    return landedSig({
      damage, finish, landed,
      points: { [side]: damage / 2.5 + 3 },
      exertion: { [side]: 1.4, [def]: 1.4 },
      position: { type: "ground", top: side },
    });
  }

  // top_sub / bottom_sub
  const fromBottom = category === "bottom_sub";
  const p = clamp(
    0.02 + sig.speed * 0.03 + sig.power * 0.035 + (eff(A, "GRAPPLING") - eff(D, "GRAPPLING")) / 130
      + D.fatigue * 0.3 + D.damage / 400 - (fromBottom ? 0.04 : 0),
    0.04, 0.55,
  );
  if (rng.chance(p)) {
    return landedSig({
      damage: 0,
      finish: { method: "Submission", by: side, technique: techName },
      points: { [side]: 4 },
      exertion: { [side]: 1.7, [def]: 1.6 },
      position: { type: "ground", top: fromBottom ? def : side },
    });
  }
  return missed({
    damage: 0,
    points: { [side]: 1, [def]: 1.5 },
    exertion: { [side]: 1.9, [def]: 1.5 },
    position: failedSubPosition(side, fromBottom, rng),
  });
}

// ---- Strike detail --------------------------------------------------------
// The resolvers above decide how many significant strikes each fighter LANDS
// in an exchange. The stat sheet also needs what was thrown, where it landed
// (head / body / leg), and the short non-significant strikes from top
// position. strikeDetail fills that in from the exchange's real outcome and
// both fighters' current state (striking vs defense, fatigue, pace, risk,
// signature techniques). It never changes a landed significant count, and it
// draws from its own seeded stream, so adding it changed no fight outcomes.
// Approximation until the clinch phase (roadmap 4.2): standing strikes are
// all distance strikes, so non-significant strikes only come from the ground.

const DETAIL_SALT = 0x5747a75;
const TARGET_ACC = { head: 0.85, body: 1.3, leg: 1.45 }; // vs the fighter's base accuracy
const LEG_TECHNIQUES = new Set(["leg kick", "calf_kick"]);
const BODY_TECHNIQUES = new Set(["body kick", "liver_kick", "spinning_back_kick"]);

const emptyStrikes = () => ({ head: [0, 0], body: [0, 0], leg: [0, 0], other: [0, 0] });
const roundRandom = (rng, x) => Math.floor(Math.max(0, x) + rng.next());

function targetOf(technique) {
  if (LEG_TECHNIQUES.has(technique)) return "leg";
  if (BODY_TECHNIQUES.has(technique)) return "body";
  return "head";
}

// Where a fighter's landed distance strikes tend to go. Kickers with a calf
// kick or body-kick signature work the legs and body more.
function standingMix(c) {
  const ids = new Set(c.signatures.map((s) => s.technique));
  return {
    head: 0.56,
    body: 0.2 + (ids.has("liver_kick") || ids.has("spinning_back_kick") ? 0.07 : 0),
    leg: 0.24 + (ids.has("calf_kick") ? 0.1 : 0),
  };
}
const GROUND_MIX = { head: 0.82, body: 0.18, leg: 0 };

function pickTarget(rng, mix) {
  let roll = rng.next() * (mix.head + mix.body + mix.leg);
  for (const t of ["head", "body", "leg"]) {
    roll -= mix[t];
    if (roll < 0) return t;
  }
  return "head";
}

function standingAccuracy(att, def, wonExchange) {
  const defense = eff(def, "SPEED") * 0.45 + eff(def, "IQ") * 0.35 + eff(def, "STRIKING") * 0.2;
  return clamp(
    0.42 + (strikeRating(att) - defense) / 150 + (wonExchange ? 0.05 : -0.05)
      - att.fatigue * 0.15 - att.plan.pace * 0.04 - att.plan.risk * 0.03,
    0.22, 0.7,
  );
}

function groundAccuracy(top, bottom) {
  return clamp(0.64 + (topGame(top) - bottomGame(bottom)) / 200 - top.fatigue * 0.12, 0.45, 0.85);
}

// How much a fighter throws when nothing lands: pace up, fatigue down.
const volume = (c) => (1 + c.plan.pace * 0.3) * (1 - c.fatigue * 0.6);

// n landed strikes at one target, plus the misses that went with them.
function addLanded(line, target, n, accuracy, rng) {
  if (n <= 0) return;
  const acc = Math.min(0.92, accuracy * TARGET_ACC[target]);
  line[target][0] += n;
  line[target][1] += n + roundRandom(rng, (n * (1 - acc)) / acc);
}

function addMisses(line, n, mix, rng) {
  for (let i = 0; i < n; i++) line[pickTarget(rng, mix)][1]++;
}

// Spread n landed strikes over targets (the first one at `first` when given).
function addLandedSpread(line, n, mix, accuracy, rng, first = null) {
  const counts = { head: 0, body: 0, leg: 0 };
  for (let i = 0; i < n; i++) counts[i === 0 && first ? first : pickTarget(rng, mix)]++;
  for (const t of ["head", "body", "leg"]) addLanded(line, t, counts[t], accuracy, rng);
}

function addGroundStrikes(lines, top, bottom, n, C, rng) {
  const T = C[top];
  addLandedSpread(lines[top], n, GROUND_MIX, groundAccuracy(T, C[bottom]), rng);
  // Short, non-significant shots that come with ground and pound.
  const other = roundRandom(rng, n * rng.range(0.6, 1.3));
  lines[top].other[0] += other;
  lines[top].other[1] += other + roundRandom(rng, other * 0.2);
  // The bottom fighter's strikes from guard.
  const thrown = roundRandom(rng, rng.range(0, 2));
  for (let i = 0; i < thrown; i++) {
    lines[bottom].other[1]++;
    if (rng.chance(0.5)) lines[bottom].other[0]++;
  }
}

// Clinch strikes: the significant ones (knees, elbows, punches thrown with
// power) at the targets the grip allows, plus short, light punches from any
// free hand, which count only toward total strikes.
function addClinchStrikes(lines, pos, w, landed, technique, C, rng) {
  for (const s of [w, other(w)]) {
    const options = strikeOptions(pos, s);
    if (options.length === 0) continue;
    const mix = clinchTargetMix(options);
    const won = s === w;
    addLandedSpread(lines[s], landed[s] ?? 0, mix, clinchAccuracy(C[s], C[other(s)], won), rng, won ? clinchTargetOf(technique) : null);
    if (options.includes("short punches") || options.includes("short uppercut")) {
      const light = roundRandom(rng, rng.range(0.5, 3) * volume(C[s]));
      lines[s].other[0] += light;
      lines[s].other[1] += light + roundRandom(rng, light * 0.3);
    } else if (!landed[s]) {
      addMisses(lines[s], roundRandom(rng, rng.range(0, 1.5)), mix, rng);
    }
  }
}

// Returns { A, B } strike lines (each target as [landed, attempted]), or
// null for exchanges with no striking.
function strikeDetail(o, positionBefore, C, rng) {
  const category = o.signature?.category;
  const striking = o.type === "strikes" || o.type === "big_shot" || o.type === "knockdown" || o.type === "ground_strikes"
    || o.type === "clinch_strikes" || (o.landed && (o.type === "clinch_entry_stuffed" || o.type === "clinch_break"))
    || category === "strike" || category === "ground_strike" || category === "clinch_strike";
  if (!striking) return null;

  const lines = { A: emptyStrikes(), B: emptyStrikes() };
  const side = o.actor;
  const def = o.target;

  if (o.type === "clinch_break") {
    // One parting shot as the fighters come apart.
    const s = o.strikeWinner;
    const t = clinchTargetOf(o.technique);
    lines[s][t][0]++;
    lines[s][t][1]++;
  } else if (category === "clinch_strike") {
    lines[side].head[1]++;
    if (o.landedSignature) lines[side].head[0]++;
    addClinchStrikes(lines, positionBefore, side, { [side]: 0, [def]: 0 }, null, C, rng);
  } else if (positionBefore.type === "clinch") {
    addClinchStrikes(lines, positionBefore, side, o.landed, o.technique, C, rng);
  } else if (o.type === "ground_strikes" || (category === "ground_strike" && o.landedSignature)) {
    addGroundStrikes(lines, side, def, o.landed[side], C, rng);
  } else if (category === "ground_strike") {
    // The ground strikes signature that didn't land: the bottom fighter got up.
    addMisses(lines[side], 1 + roundRandom(rng, rng.range(0, 2)), GROUND_MIX, rng);
  } else if (category === "strike") {
    const target = targetOf(o.signature.technique);
    lines[side][target][1]++;
    if (o.landedSignature) {
      lines[side][target][0]++;
      addMisses(lines[side], roundRandom(rng, rng.range(0, 1.5) * volume(C[side])), standingMix(C[side]), rng);
      addMisses(lines[def], roundRandom(rng, rng.range(0, 1.2) * volume(C[def])), standingMix(C[def]), rng);
    } else {
      // Countered: the defender's counter shot lands.
      lines[def].head[0]++;
      lines[def].head[1]++;
    }
  } else {
    // A standing exchange: the winner and the loser both throw. (When a
    // clinch entry is intercepted, the winner is the defender.)
    const w = o.strikeWinner ?? side;
    for (const s of [w, other(w)]) {
      const n = o.landed[s] ?? 0;
      const won = s === w;
      addLandedSpread(lines[s], n, standingMix(C[s]), standingAccuracy(C[s], C[other(s)], won), rng, won ? targetOf(o.technique) : null);
      if (n === 0) addMisses(lines[s], roundRandom(rng, (won ? 1.6 : 1) * volume(C[s])), standingMix(C[s]), rng);
    }
  }
  return lines;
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
  // Strike-level detail (attempts, targets) comes from its own stream, so it
  // never shifts the draws that decide the fight. See strikeDetail().
  const detailRng = createRng((seed ^ DETAIL_SALT) >>> 0);
  const C = { A: makeCorner(fighterA), B: makeCorner(fighterB) };
  const prof = { A: clinchProfile(C.A), B: clinchProfile(C.B) };

  let momentum = 0;
  let leader = null;
  let finish = null;
  const events = [];
  const rounds = [];

  for (let round = 1; round <= totalRounds && !finish; round++) {
    // Every round starts apart in the center: no grip or position survives the horn.
    let position = STANDING;
    const points = { A: 0, B: 0 };

    for (let x = 0; x < EXCHANGES_PER_ROUND && !finish; x++) {
      const t = Math.round(((x + 0.1 + rng.next() * 0.8) / EXCHANGES_PER_ROUND) * ROUND_SECONDS);
      const positionBefore = position;
      let o = maybeSignature(C, position, momentum, rng);
      if (o) momentum -= sign(o.actor) * o.spend;
      else {
        if (position.type === "standing") o = standingExchange(C, momentum, rng, prof);
        else if (position.type === "clinch") o = clinchExchange(C, position, momentum, rng, prof);
        else o = groundExchange(C, position.top, momentum, rng);
      }

      const strikes = strikeDetail(o, positionBefore, C, detailRng);

      for (const side of ["A", "B"]) {
        const c = C[side];
        const drain = ((100 - c.attrs.CARDIO) / 2600 + 0.004) * (o.exertion?.[side] ?? 1) * (1 + c.plan.pace * 0.25);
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
      if (o.finish) finish = { ...o.finish, round, time: t, clock: formatClock(t) };

      const event = {
        index: events.length,
        round, t, clock: formatClock(t),
        type: o.type, actor: o.actor, target: o.target,
        technique: o.technique ?? null,
        damage: o.damage != null ? r1(o.damage) : 0,
        landed: o.landed ?? null,
        strikes,
        detail: o.detail ?? (o.tieUp ? { tieUp: true } : null),
        positionBefore, positionAfter: position,
        momentum: r3(momentum), flipped,
        finish: !!o.finish,
        snapshot: {
          A: { damage: r1(C.A.damage), fatigue: r3(C.A.fatigue) },
          B: { damage: r1(C.B.damage), fatigue: r3(C.B.fatigue) },
        },
      };
      if (o.type === "signature") {
        event.signature = o.signature;
        event.landedSignature = o.landedSignature;
        event.knockdown = !!o.knockdown;
      }
      events.push(event);
    }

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

  const result = {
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
  };
  // Every stat is a tally of the events above, the same function the live
  // viewer uses, so live and final numbers can't disagree.
  result.stats = tallyStats(result);
  return result;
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
