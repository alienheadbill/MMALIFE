// =========================================================================
//  CLINCH: standing grappling between distance striking and the ground
// =========================================================================
// Pure and deterministic like the rest of the engine: every choice draws
// from the fight's seeded rng.
//
// A clinch position has two separate parts:
//   env / against - where it is: an open clinch in the middle of the cage,
//                   or a cage clinch with one fighter's back on the fence.
//   grip / by     - the grip configuration (GRIPS below) and who holds the
//                   upper hand in it. Symmetric grips (neutral, over-under)
//                   have no owner.
// Cage pressure and grip control can belong to different fighters: a
// fighter pinned on the fence can still hold double underhooks.
//
// Grips are whole configurations of both fighters' arms rather than
// individual hands, so they're physically consistent by construction: an
// underhook always faces an overhook, a two-arm body lock leaves no hand for
// a collar tie, and so on (checked in test/clinch.test.js). Each
// configuration lists the strikes and takedowns each fighter can actually
// reach from it.
//
// Each clinch exchange is one slice of the round (~35 seconds, like every
// other exchange): one fighter takes the initiative and tries one thing:
// grip fighting, strikes, a takedown, cage pressure, a reversal, a break,
// or (when tired or protecting a lead) leaning on the opponent. Stalled
// exchanges build toward a referee separation; any real work resets that.
//
// Clinch skill comes from existing attributes, no new ones:
//   grip fighting  - WRESTLING, GRAPPLING, POWER (strength), IQ
//   clinch defense - WRESTLING, GRAPPLING, POWER, SPEED, IQ
//   clinch strikes - STRIKING, POWER, IQ
//   takedowns      - WRESTLING, GRAPPLING, POWER
// All of them use effective ratings, so fatigue and damage weaken grips,
// defense, striking and takedowns.

import { STANDING, STOPPAGE_DAMAGE, clamp, other, sign, eff, strikeRating, chinFactor } from "./core.js";
import { TECHNIQUE_BY_ID } from "./moves.js";

// X = the fighter who owns the grip (`by`), Y = the opponent. In symmetric
// grips both fighters use the X lists.
export const GRIPS = {
  neutral: {
    label: "Neutral clinch", dominant: false, symmetric: true,
    arms: { X: ["wrist control", "frame"], Y: ["wrist control", "frame"] },
    strikes: { X: ["short punches", "knee to the body", "short elbow"] },
    takedowns: { X: ["single_leg", "double_leg", "knee_tap"] },
  },
  collar_tie: {
    label: "Single collar tie", dominant: false,
    arms: { X: ["collar tie", "free"], Y: ["frame", "free"] },
    strikes: { X: ["short uppercut", "short punches", "knee to the body", "short elbow"], Y: ["short punches", "short elbow"] },
    takedowns: { X: ["knee_tap", "single_leg", "judo_throw"], Y: ["double_leg", "single_leg"] },
  },
  thai_plum: {
    label: "Double collar tie", dominant: true,
    arms: { X: ["collar tie", "collar tie"], Y: ["frame", "frame"] },
    strikes: { X: ["knee to the head", "knee to the body"], Y: [] },
    takedowns: { X: [], Y: ["double_leg"] },
  },
  underhook: {
    label: "Single underhook", dominant: false,
    arms: { X: ["underhook", "free"], Y: ["overhook", "free"] },
    strikes: { X: ["short punches", "knee to the thigh", "knee to the body"], Y: ["short punches", "short elbow"] },
    takedowns: { X: ["single_leg", "double_leg", "inside_trip", "outside_trip"], Y: ["judo_throw"] },
  },
  over_under: {
    label: "Over-under", dominant: false, symmetric: true,
    arms: { X: ["underhook", "overhook"], Y: ["underhook", "overhook"] },
    strikes: { X: ["knee to the thigh", "knee to the body"] },
    takedowns: { X: ["inside_trip", "outside_trip", "judo_throw"] },
  },
  double_underhooks: {
    label: "Double underhooks", dominant: true,
    arms: { X: ["underhook", "underhook"], Y: ["overhook", "overhook"] },
    strikes: { X: ["knee to the thigh"], Y: ["knee to the body"] },
    takedowns: { X: ["body_lock", "suplex", "inside_trip", "outside_trip"], Y: ["judo_throw"] },
  },
  double_overhooks: {
    label: "Double overhooks", dominant: true,
    arms: { X: ["overhook", "overhook"], Y: ["underhook", "underhook"] },
    strikes: { X: ["knee to the body", "knee to the thigh"], Y: ["knee to the thigh"] },
    takedowns: { X: ["judo_throw"], Y: ["body_lock", "inside_trip"] },
  },
  front_body_lock: {
    label: "Front body lock", dominant: true,
    // Hands locked around the waist, under the opponent's arms: both of
    // X's arms are tied up, both of Y's are free to frame or strike.
    arms: { X: ["body lock", "body lock"], Y: ["free", "free"] },
    strikes: { X: ["knee to the thigh"], Y: ["short punches", "short elbow"] },
    takedowns: { X: ["body_lock", "suplex", "inside_trip", "outside_trip"], Y: [] },
  },
  rear_body_lock: {
    label: "Rear body lock", dominant: true,
    arms: { X: ["body lock", "body lock"], Y: ["hand fighting", "hand fighting"] },
    strikes: { X: ["knee to the thigh"], Y: [] },
    takedowns: { X: ["mat_return", "suplex"], Y: [] },
  },
};

// Grips with a single collar tie or underhook only count as control when
// they're backed up by cage pressure from the same fighter.
const PRESSURE_GRIPS = new Set(["collar_tie", "underhook", "over_under"]);

// Clinch strikes: target, damage multiplier, and what a finish is called.
export const CLINCH_STRIKES = {
  "short punches": { mix: { head: 0.6, body: 0.4, leg: 0 }, power: 0.75, finish: "punches", big: false },
  "short uppercut": { mix: { head: 1, body: 0, leg: 0 }, power: 1.1, finish: "punches", big: true },
  "short elbow": { mix: { head: 1, body: 0, leg: 0 }, power: 1.25, finish: "elbow", big: true },
  "knee to the head": { mix: { head: 1, body: 0, leg: 0 }, power: 1.5, finish: "knee", big: true, knee: true },
  "knee to the body": { mix: { head: 0, body: 1, leg: 0 }, power: 1.0, finish: "knee", big: true, knee: true },
  "knee to the thigh": { mix: { head: 0, body: 0, leg: 1 }, power: 0.55, finish: null, big: false, knee: true },
};

// What a clinch signature needs from the current grip.
const SIGNATURE_STRIKE_NEEDS = {
  clinch_knee: ["knee to the head", "knee to the body"],
  clinch_elbow: ["short elbow"],
};
const THAI_SIGS = ["clinch_knee", "clinch_elbow"];
const WRESTLE_SIGS = ["body_lock", "suplex", "judo_throw", "inside_trip", "outside_trip", "knee_tap", "mat_return"];
const THROWS = new Set(["judo_throw", "inside_trip", "outside_trip", "suplex"]);
const FENCE_FINISHES = new Set(["single_leg", "double_leg", "mat_return", "knee_tap"]);

// ---- Positions --------------------------------------------------------------

// Who has meaningful control: the owner of a dominant grip, or the fighter
// pressing the other into the cage with a supporting grip. Neutral hand
// fighting gives control to nobody, even on the fence.
function clinchController(env, against, grip, by) {
  if (GRIPS[grip].dominant) return by;
  if (env === "cage" && against) {
    const presser = other(against);
    if (grip === "over_under") return presser;
    if (PRESSURE_GRIPS.has(grip) && by === presser) return presser;
  }
  return null;
}

// `idle` counts stalled exchanges for the referee. It's only ever carried
// forward explicitly by a stall; any other exchange starts it over.
export function makeClinch({ env = "open", against = null, grip = "neutral", by = null }, idle = 0) {
  const owner = GRIPS[grip].symmetric ? null : by;
  const at = env === "cage" ? against : null;
  return { type: "clinch", env, against: at, grip, by: owner, control: clinchController(env, at, grip, owner), idle };
}

// The fighter credited with control time for a position (ground: on top).
export function controllerOf(position) {
  if (position.type === "ground") return position.top;
  if (position.type === "clinch") return position.control;
  return null;
}

export function roleOf(pos, side) {
  if (GRIPS[pos.grip].symmetric) return "X";
  return pos.by === side ? "X" : "Y";
}

export function strikeOptions(pos, side) {
  const g = GRIPS[pos.grip];
  return g.strikes[roleOf(pos, side)] ?? g.strikes.X;
}

export function takedownOptions(pos, side) {
  const g = GRIPS[pos.grip];
  const list = [...(g.takedowns[roleOf(pos, side)] ?? g.takedowns.X)];
  // Pressing someone into the fence lets a fighter run a double leg there,
  // unless both arms are already busy with a collar tie or rear body lock.
  const pressing = pos.env === "cage" && pos.against === other(side);
  if (pressing && !list.includes("double_leg") && !["thai_plum", "rear_body_lock", "front_body_lock"].includes(pos.grip)) list.push("double_leg");
  return list;
}

// Whether a clinch signature technique can be used from this exact grip.
export function clinchAllows(pos, side, technique) {
  const needs = SIGNATURE_STRIKE_NEEDS[technique];
  if (needs) return strikeOptions(pos, side).some((s) => needs.includes(s));
  return takedownOptions(pos, side).includes(technique);
}

// ---- Fighter profile ----------------------------------------------------------

export function gripFighting(c) {
  return eff(c, "WRESTLING") * 0.4 + eff(c, "GRAPPLING") * 0.2 + eff(c, "POWER") * 0.2 + eff(c, "IQ") * 0.2;
}
export function clinchDefense(c) {
  return eff(c, "WRESTLING") * 0.45 + eff(c, "GRAPPLING") * 0.15 + eff(c, "POWER") * 0.15 + eff(c, "SPEED") * 0.1 + eff(c, "IQ") * 0.15;
}
export function clinchStriking(c) {
  return eff(c, "STRIKING") * 0.5 + eff(c, "POWER") * 0.3 + eff(c, "IQ") * 0.2;
}
function clinchTakedown(c) {
  return eff(c, "WRESTLING") * 0.65 + eff(c, "GRAPPLING") * 0.2 + eff(c, "POWER") * 0.15;
}

// How a fighter approaches the clinch, from attributes, plan and signatures.
//   want     - -1 (keep it at range) .. 1 (wants to tie up)
//   thai     - 0..1, preference for collar ties and knees over underhooks
//   wrestle  - how much they look for takedowns once tied up
export function clinchProfile(c) {
  const ids = new Set(c.signatures.map((s) => s.technique));
  const thaiSigs = THAI_SIGS.filter((id) => ids.has(id)).length;
  const wrestleSigs = WRESTLE_SIGS.filter((id) => ids.has(id)).length;
  const gap = (c.attrs.WRESTLING - c.attrs.STRIKING) / 30;
  return {
    want: clamp(c.plan.where * 0.4 + clamp(gap, -1, 1) * 0.4 + thaiSigs * 0.6 + wrestleSigs * 0.15 + c.plan.pace * 0.1, -1, 1),
    thai: clamp(0.45 - gap * 0.35 + thaiSigs * 0.3 - wrestleSigs * 0.12, 0, 1),
    wrestle: clamp(gap * 0.5 + c.plan.where * 0.5 + wrestleSigs * 0.3, -1, 1.5),
    sigs: ids,
  };
}

function pickWeighted(rng, options) {
  const total = options.reduce((s, o) => s + o[o.length - 1], 0);
  let roll = rng.next() * total;
  for (const o of options) {
    roll -= o[o.length - 1];
    if (roll < 0) return o;
  }
  return options[options.length - 1];
}

// ---- Entries ---------------------------------------------------------------------

// Chance per distance exchange that `side` tries to tie up: wrestlers and
// clinch fighters by choice, anyone to smother a better striker or to
// survive after getting hurt.
export function clinchEntryChance(C, side, momentum, prof) {
  const c = C[side];
  const o = C[other(side)];
  const hurt = c.damage > 35 && momentum * sign(side) < -0.2 ? 0.05 : 0;
  const smother = clamp((o.attrs.STRIKING - c.attrs.STRIKING) / 400, 0, 0.04);
  return clamp(0.03 + Math.max(0, prof[side].want) * 0.12 + prof[side].want * 0.02 + hurt + smother, 0.01, 0.2);
}

function entryGrip(p, side, rng) {
  const r = rng.next();
  if (r < p.thai * 0.55) return { grip: "collar_tie", by: side };
  if (r < 0.6) return { grip: "underhook", by: side };
  if (r < 0.6 + Math.max(0, p.wrestle) * 0.1) return { grip: "front_body_lock", by: side };
  return { grip: "neutral", by: null };
}

export function clinchEntry(side, C, momentum, rng, prof) {
  const def = other(side);
  const att = C[side];
  const D = C[def];
  const p = clamp(
    0.56 + (gripFighting(att) - clinchDefense(D)) / 120 - (strikeRating(D) - strikeRating(att)) / 220
      + momentum * sign(side) * 0.08 - att.fatigue * 0.2,
    0.25, 0.85,
  );
  if (rng.chance(p)) {
    const toCage = rng.chance(clamp(0.3 + att.plan.pace * 0.1 + prof[side].want * 0.15, 0.12, 0.6));
    const { grip, by } = entryGrip(prof[side], side, rng);
    return {
      type: "clinch_entry", actor: side, target: def,
      points: { [side]: 0.5 },
      exertion: { [side]: 1.2, [def]: 1.1 },
      position: makeClinch({ env: toCage ? "cage" : "open", against: toCage ? def : null, grip, by }),
    };
  }
  // Caught coming in, or simply framed off and kept at range.
  if (rng.chance(0.5)) {
    const n = rng.int(1, 2);
    const damage = (2 + (eff(D, "POWER") / 100) * 3.5 * (0.5 + rng.next())) * chinFactor(att);
    att.damage += damage;
    const technique = rng.pick(["right hand", "left hook", "uppercut", "knee"]);
    return {
      type: "clinch_entry_stuffed", actor: side, target: def, strikeWinner: def,
      technique, damage, landed: { [def]: n, [side]: 0 },
      finish: att.damage >= STOPPAGE_DAMAGE ? { method: "KO/TKO", by: def, technique: "punches" } : null,
      points: { [def]: damage / 2.5 + 1 },
      exertion: { [side]: 1.2, [def]: 1 },
      position: STANDING,
    };
  }
  return {
    type: "clinch_entry_stuffed", actor: side, target: def,
    points: { [def]: 0.4 },
    exertion: { [side]: 1.1, [def]: 1 },
    position: STANDING,
  };
}

// A defended distance takedown: sometimes the fight just resets, sometimes
// the shot stalls into grip fighting, often against the fence it was driven to.
export function stuffedTakedownPosition(side, rng) {
  const def = other(side);
  if (!rng.chance(0.4)) return STANDING;
  const cage = rng.chance(0.45);
  const r = rng.next();
  const grip = r < 0.4 ? { grip: "underhook", by: side } : r < 0.65 ? { grip: "underhook", by: def } : { grip: "neutral", by: null };
  return makeClinch({ env: cage ? "cage" : "open", against: cage ? def : null, ...grip });
}

// After getting rocked at range, a fighter who still can may tie up to survive.
export function defensiveTieUp(hurt, C, rng, prof) {
  const c = C[hurt];
  if (c.fatigue > 0.5) return null;
  const p = clamp(0.2 + prof[hurt].want * 0.1 + (c.attrs.WRESTLING - 70) / 200, 0.05, 0.4);
  if (!rng.chance(p)) return null;
  return makeClinch({ env: "open", grip: rng.chance(0.5) ? "underhook" : "neutral", by: hurt });
}

// ---- Grip fighting ---------------------------------------------------------------

// Where `actor` can take the grip from here, with weights. Only transitions
// between compatible configurations: e.g. from a single underhook the
// opponent can pummel back to over-under, but can't jump to double
// overhooks (one of their arms isn't wrapped around anything).
function gripTargets(pos, actor, p) {
  const opp = other(actor);
  const g = pos.grip;
  if (g === "neutral") return [["collar_tie", actor, 0.3 + p.thai], ["underhook", actor, 0.3 + (1 - p.thai)], ["over_under", null, 0.2]];
  if (g === "over_under") return [["double_underhooks", actor, 0.8], ["rear_body_lock", actor, 0.08]];
  if (roleOf(pos, actor) === "X") {
    if (g === "collar_tie") return [["thai_plum", actor, 0.5 + p.thai], ["underhook", actor, 0.4 * (1 - p.thai)]];
    if (g === "underhook") return [["double_underhooks", actor, 0.7], ["front_body_lock", actor, 0.3 + (1 - p.thai) * 0.3]];
    if (g === "double_underhooks") return [["front_body_lock", actor, 0.7], ["rear_body_lock", actor, 0.22]];
    if (g === "front_body_lock") return [["rear_body_lock", actor, 0.3]];
    return []; // thai_plum, double_overhooks, rear_body_lock: nothing better from here
  }
  // Recovering from the opponent's grip.
  if (g === "collar_tie") return [["neutral", null, 0.6], ["collar_tie", actor, 0.1 + 0.4 * p.thai]];
  if (g === "thai_plum") return [["neutral", null, 0.6], ["collar_tie", opp, 0.4]];
  if (g === "underhook") return [["over_under", null, 0.8], ["neutral", null, 0.3]];
  if (g === "double_underhooks") return [["over_under", null, 0.6], ["double_overhooks", actor, 0.4]];
  if (g === "double_overhooks") return [["double_underhooks", opp, 0.5], ["over_under", null, 0.5]];
  if (g === "front_body_lock") return [["over_under", null, 0.5], ["neutral", null, 0.3], ["double_overhooks", actor, 0.2]];
  if (g === "rear_body_lock") return [["over_under", null, 0.5], ["neutral", null, 0.5]];
  return [];
}

// ---- Clinch exchange ---------------------------------------------------------------

function holdsUpperHand(pos, side) {
  return !GRIPS[pos.grip].symmetric && pos.by === side && GRIPS[pos.grip].dominant;
}

function pickClinchStrike(options, p, rng) {
  return pickWeighted(rng, options.map((t) => {
    const spec = CLINCH_STRIKES[t];
    let w = 1;
    if (spec.knee) w += p.thai * 0.8;
    if (t === "knee to the head" && p.sigs.has("clinch_knee")) w += 1;
    if (t === "short elbow" && p.sigs.has("clinch_elbow")) w += 1;
    return [t, w];
  }))[0];
}

function clinchStrikes(actor, pos, C, momentum, rng, prof) {
  const reactor = other(actor);
  const edge = (clinchStriking(C[actor]) - clinchStriking(C[reactor])) / 90 + momentum * sign(actor) * 0.08
    + (holdsUpperHand(pos, actor) ? 0.08 : 0);
  const reactorCanHit = strikeOptions(pos, reactor).length > 0;
  const w = !reactorCanHit || rng.chance(clamp(0.6 + edge, 0.25, 0.88)) ? actor : reactor;
  const l = other(w);
  const W = C[w];
  const L = C[l];
  const technique = pickClinchStrike(strikeOptions(pos, w), prof[w], rng);
  const spec = CLINCH_STRIKES[technique];
  const landed = { [w]: rng.int(1, 4), [l]: strikeOptions(pos, l).length ? rng.int(0, 1) : 0 };
  const bigChance = spec.big
    ? clamp(0.08 + (W.attrs.POWER - L.attrs.CHIN) / 300 + momentum * sign(w) * 0.02, 0.03, 0.16) * (1 + W.plan.risk * 0.3)
    : 0;
  const big = bigChance > 0 && rng.chance(bigChance);
  const signatureBoost = (spec.knee && prof[w].sigs.has("clinch_knee")) || (technique === "short elbow" && prof[w].sigs.has("clinch_elbow")) ? 1.15 : 1;
  const damage = (2.2 + (eff(W, "POWER") / 100) * 4.4 * (0.5 + rng.next())) * spec.power * signatureBoost * chinFactor(L) * (big ? 2.2 : 1);
  L.damage += damage;

  let type = big ? "big_shot" : "clinch_strikes";
  let position = makeClinch(pos);
  let finish = null;
  if (big) {
    const kd = clamp(0.25 + (L.damage - 20) / 90 + (W.attrs.POWER - L.attrs.CHIN) / 200, 0.08, 0.7);
    if (rng.chance(kd)) {
      type = "knockdown";
      const ko = clamp(0.32 + (L.damage - 30) / 100 + (W.attrs.POWER - L.attrs.CHIN) / 150, 0.08, 0.8);
      if (rng.chance(ko)) finish = { method: "KO/TKO", by: w, technique: spec.finish };
      else position = rng.chance(0.5) ? { type: "ground", top: w } : STANDING;
    }
  }
  if (!finish && L.damage >= STOPPAGE_DAMAGE) finish = { method: "KO/TKO", by: w, technique: spec.finish ?? "punches" };
  // Strikes make space: the exchange often ends with the fighters apart,
  // more so when either would rather be at range.
  let separated = false;
  if (!finish && position.type === "clinch") {
    const keepAway = Math.max(0, -prof.A.want, -prof.B.want);
    if (rng.chance(clamp(0.3 + keepAway * 0.3 - (holdsUpperHand(pos, w) ? 0.1 : 0), 0.1, 0.6))) {
      position = STANDING;
      separated = true;
    }
  }
  return {
    type, actor: w, target: l, technique, damage, landed, finish, position, detail: separated ? { separated } : undefined,
    points: { [w]: damage / 2.5 + 1 + (type === "knockdown" ? 4 : 0) },
    exertion: { [w]: spec.knee ? 1.35 : 1.2, [l]: 1.15 },
  };
}

// A takedown that didn't work: hold the clinch, give up the grip, get
// turned onto the fence, separate, or (on a throw or trip) land underneath.
function failedTakedown(side, technique, pos, rng) {
  const def = other(side);
  const r = rng.next();
  if (THROWS.has(technique) && r < 0.1) return { outcome: "countered", position: { type: "ground", top: def } };
  if (r < 0.4) return { outcome: "held", position: makeClinch(pos) };
  if (r < 0.6) {
    const grip = holdsUpperHand(pos, side) || GRIPS[pos.grip].symmetric ? "over_under" : "underhook";
    return { outcome: "grip", position: makeClinch({ ...pos, grip, by: def }) };
  }
  if (r < 0.75 && pos.env === "cage" && pos.against === def) return { outcome: "reversed", position: makeClinch({ ...pos, against: side }) };
  if (r < 0.92) return { outcome: "separated", position: STANDING };
  return { outcome: "held", position: makeClinch(pos) };
}

export function takedownChance(side, technique, pos, C, momentum, bonus = 0) {
  const def = other(side);
  const grip = holdsUpperHand(pos, side) ? (pos.grip === "rear_body_lock" ? 0.18 : 0.1) : holdsUpperHand(pos, def) ? -0.1 : 0;
  const fence = pos.env === "cage" ? (pos.against === def && FENCE_FINISHES.has(technique) ? 0.06 : pos.against === side ? -0.05 : 0) : 0;
  return clamp(
    0.3 + bonus + (clinchTakedown(C[side]) - clinchDefense(C[def])) / 100 + grip + fence
      + C[def].fatigue * 0.25 + momentum * sign(side) * 0.06,
    0.08, 0.8,
  );
}

function clinchTakedownAttempt(side, pos, C, momentum, rng, prof) {
  const def = other(side);
  const options = takedownOptions(pos, side);
  const technique = pickWeighted(rng, options.map((t) => [t, prof[side].sigs.has(t) ? 2.5 : 1]))[0];
  const name = TECHNIQUE_BY_ID[technique].name;
  // A fighter's signature technique is their best version of it.
  if (rng.chance(takedownChance(side, technique, pos, C, momentum, prof[side].sigs.has(technique) ? 0.05 : 0))) {
    const slam = THROWS.has(technique) ? (1 + (eff(C[side], "POWER") / 100) * 2) * chinFactor(C[def]) : 0;
    C[def].damage += slam;
    return {
      type: "clinch_takedown", actor: side, target: def, technique: name, damage: slam,
      points: { [side]: 2.5 + slam / 2.5 },
      exertion: { [side]: 1.7, [def]: 1.4 },
      position: { type: "ground", top: side },
    };
  }
  const { outcome, position } = failedTakedown(side, technique, pos, rng);
  return {
    type: "clinch_takedown_stuffed", actor: side, target: def, technique: name, detail: { outcome },
    points: { [def]: outcome === "countered" ? 2 : 0.75 },
    exertion: { [side]: 1.9, [def]: 1.4 },
    position,
  };
}

// One clinch exchange. Returns an outcome like the other resolvers.
export function clinchExchange(C, pos, momentum, rng, prof) {
  const ctrl = pos.control === "A" ? 0.1 : pos.control === "B" ? -0.1 : 0;
  const pA = clamp(
    0.5 + (gripFighting(C.A) - gripFighting(C.B)) / 100 + ctrl + momentum * 0.08 + (C.A.plan.pace - C.B.plan.pace) * 0.05,
    0.15, 0.85,
  );
  const actor = rng.chance(pA) ? "A" : "B";
  const opp = other(actor);
  const A = C[actor];
  const P = prof[actor];
  const behind = roleOf(pos, actor) === "Y";
  const targets = gripTargets(pos, actor, P);

  const actions = [];
  if (strikeOptions(pos, actor).length) {
    actions.push(["strike", 0.5 + P.thai * 0.35 + A.plan.risk * 0.1 + Math.max(0, (clinchStriking(A) - clinchStriking(C[opp])) / 60)]);
  }
  if (takedownOptions(pos, actor).length) actions.push(["takedown", 0.1 + Math.max(0, P.wrestle) * 0.45 + A.plan.where * 0.12]);
  if (targets.length) actions.push(["improve", 0.45 + (behind ? 0.25 : 0) + Math.max(0, P.wrestle) * 0.15]);
  if (pos.env === "open") actions.push(["pressure", 0.18 + Math.max(0, A.plan.pace) * 0.15 + Math.max(0, P.want) * 0.1]);
  else if (pos.against === actor) actions.push(["reverse", 0.35]);
  actions.push(["break", 0.25 + Math.max(0, -P.want) * 1.1 + (behind ? 0.2 : 0) + (pos.against === actor ? 0.1 : 0)]);
  if (pos.control === actor) actions.push(["hold", Math.max(0.05, 0.25 - A.plan.pace * 0.12 + A.fatigue * 0.6)]);
  else if (A.fatigue > 0.25) actions.push(["hold", A.fatigue * 0.4]);

  const [action] = pickWeighted(rng, actions);

  if (action === "strike") return clinchStrikes(actor, pos, C, momentum, rng, prof);
  if (action === "takedown") return clinchTakedownAttempt(actor, pos, C, momentum, rng, prof);

  if (action === "improve") {
    const [grip, by] = pickWeighted(rng, targets);
    const p = clamp(
      0.5 + (gripFighting(A) - gripFighting(C[opp])) / 90 - (holdsUpperHand(pos, opp) ? 0.1 : 0) - A.fatigue * 0.15 + C[opp].fatigue * 0.15,
      0.15, 0.85,
    );
    if (rng.chance(p)) {
      return {
        type: "clinch_grip", actor, target: opp, detail: { from: pos.grip, fromBy: pos.by, grip, by },
        points: { [actor]: 0.6 },
        exertion: { [actor]: 1.3, [opp]: 1.25 },
        position: makeClinch({ ...pos, grip, by }),
      };
    }
    return {
      type: "clinch_pummel", actor, target: opp, detail: { wanted: grip },
      points: { [opp]: 0.3 },
      exertion: { [actor]: 1.3, [opp]: 1.3 },
      position: makeClinch(pos),
    };
  }

  if (action === "pressure") {
    const p = clamp(0.5 + (gripFighting(A) + eff(A, "POWER") * 0.3 - gripFighting(C[opp]) - eff(C[opp], "POWER") * 0.3) / 100 + (pos.control === actor ? 0.1 : 0), 0.2, 0.85);
    if (rng.chance(p)) {
      return {
        type: "cage_pressure", actor, target: opp,
        points: { [actor]: 0.5 },
        exertion: { [actor]: 1.2, [opp]: 1.2 },
        position: makeClinch({ ...pos, env: "cage", against: opp }),
      };
    }
    return { type: "clinch_pummel", actor, target: opp, detail: { wanted: "cage" }, points: { [opp]: 0.2 }, exertion: { [actor]: 1.2, [opp]: 1.15 }, position: makeClinch(pos) };
  }

  if (action === "reverse") {
    const p = clamp(0.33 + (gripFighting(A) - gripFighting(C[opp])) / 100 - (holdsUpperHand(pos, opp) ? 0.1 : 0) - A.fatigue * 0.15, 0.1, 0.65);
    if (rng.chance(p)) {
      return {
        type: "cage_reversal", actor, target: opp,
        points: { [actor]: 0.8 },
        exertion: { [actor]: 1.35, [opp]: 1.2 },
        position: makeClinch({ ...pos, against: opp }),
      };
    }
    return { type: "clinch_pinned", actor, target: opp, points: { [opp]: 0.3 }, exertion: { [actor]: 1.35, [opp]: 1.1 }, position: makeClinch(pos) };
  }

  if (action === "break") {
    const p = clamp(
      0.55 + Math.max(0, -P.want) * 0.2 + (clinchDefense(A) - gripFighting(C[opp])) / 100 - (holdsUpperHand(pos, opp) ? 0.15 : 0)
        + (pos.env === "cage" ? (pos.against === actor ? -0.05 : 0.1) : 0) - A.fatigue * 0.2,
      0.12, 0.8,
    );
    if (!rng.chance(p)) {
      return { type: "clinch_break_failed", actor, target: opp, points: { [opp]: 0.3 }, exertion: { [actor]: 1.2, [opp]: 1.1 }, position: makeClinch(pos) };
    }
    // Off the fence: sometimes only as far as the open clinch.
    if (pos.env === "cage" && pos.against === actor && rng.chance(0.4)) {
      return { type: "clinch_circle_off", actor, target: opp, points: { [actor]: 0.3 }, exertion: { [actor]: 1.2, [opp]: 1.05 }, position: makeClinch({ ...pos, env: "open", against: null }) };
    }
    // A parting shot as they come apart.
    if (rng.chance(0.3)) {
      const striker = rng.chance(clamp(0.5 + (clinchStriking(A) - clinchStriking(C[opp])) / 80, 0.2, 0.8)) ? actor : opp;
      const technique = rng.pick(["short elbow", "short punches", "short uppercut"]);
      const damage = (1.5 + (eff(C[striker], "POWER") / 100) * 3 * (0.5 + rng.next())) * CLINCH_STRIKES[technique].power * chinFactor(C[other(striker)]);
      C[other(striker)].damage += damage;
      return {
        type: "clinch_break", actor, target: opp, strikeWinner: striker, technique, damage,
        landed: { [striker]: 1, [other(striker)]: 0 },
        detail: { parting: striker, from: pos.grip },
        finish: C[other(striker)].damage >= STOPPAGE_DAMAGE ? { method: "KO/TKO", by: striker, technique: CLINCH_STRIKES[technique].finish } : null,
        points: { [striker]: damage / 2.5 + 0.5 },
        exertion: { [actor]: 1.1, [opp]: 1 },
        position: STANDING,
      };
    }
    return { type: "clinch_break", actor, target: opp, detail: { from: pos.grip }, points: { [actor]: 0.2 }, exertion: { [actor]: 1.1, [opp]: 1 }, position: STANDING };
  }

  // "hold": leaning on the opponent with little real work. The referee
  // gives a stalled clinch some time, then splits them up. Any real work by
  // either fighter (strikes, grip fighting, takedown or escape attempts)
  // resets the count.
  const idle = pos.idle + 1;
  if (rng.chance(idle === 1 ? 0.25 : idle === 2 ? 0.65 : 0.9)) {
    return { type: "referee_break", actor, target: opp, points: {}, exertion: { [actor]: 0.9, [opp]: 0.95 }, position: STANDING };
  }
  return {
    type: "clinch_stall", actor, target: opp,
    points: { [actor]: pos.control === actor ? 0.15 : 0 },
    // Holding someone on the fence isn't free, and carrying the weight of a
    // fighter leaning on you costs a bit more.
    exertion: { [actor]: 0.9, [opp]: 1.05 },
    position: makeClinch(pos, idle),
  };
}

// ---- Clinch signatures -----------------------------------------------------------

const SIG_FINISH = { clinch_knee: "knee", clinch_elbow: "elbow" };

// Resolves a clinch signature. `done(landed, extra)` builds the outcome.
export function resolveClinchSignature(side, sig, category, pos, C, momentum, rng, done) {
  const def = other(side);
  const A = C[side];
  const D = C[def];
  const techName = TECHNIQUE_BY_ID[sig.technique].name;
  if (category === "clinch_strike") {
    const p = clamp(0.3 + sig.speed * 0.06 + (clinchStriking(A) - clinchStriking(D)) / 80, 0.15, 0.8);
    if (!rng.chance(p)) {
      return done(false, { damage: 0, landed: { [side]: 0, [def]: 0 }, points: { [def]: 1.5 }, exertion: { [side]: 1.4, [def]: 1.1 }, position: makeClinch(pos) });
    }
    const damage = (4 + (eff(A, "POWER") / 100) * 6) * (1 + (sig.power - 1) * 0.22) * chinFactor(D);
    D.damage += damage;
    let knockdown = false;
    let finish = null;
    let position = makeClinch(pos);
    const kd = clamp(0.04 + sig.power * 0.06 + (D.damage - 20) / 100 + (A.attrs.POWER - D.attrs.CHIN) / 200, 0.08, 0.8);
    if (rng.chance(kd)) {
      knockdown = true;
      const ko = clamp(0.16 + sig.power * 0.05 + (D.damage - 30) / 100 + (A.attrs.POWER - D.attrs.CHIN) / 150, 0.08, 0.85);
      if (rng.chance(ko)) finish = { method: "KO/TKO", by: side, technique: SIG_FINISH[sig.technique] };
      else position = rng.chance(0.5) ? { type: "ground", top: side } : STANDING;
    }
    if (!finish && D.damage >= STOPPAGE_DAMAGE) finish = { method: "KO/TKO", by: side, technique: SIG_FINISH[sig.technique] };
    return done(true, {
      damage, knockdown, finish, position, landed: { [side]: 1, [def]: 0 },
      points: { [side]: damage / 2.5 + 3 + (knockdown ? 4 : 0) },
      exertion: { [side]: 1.35, [def]: 1 },
    });
  }

  // clinch_takedown
  const p = takedownChance(side, sig.technique, pos, C, momentum, 0.06 + sig.speed * 0.05);
  if (!rng.chance(p)) {
    const { outcome, position } = failedTakedown(side, sig.technique, pos, rng);
    return done(false, { damage: 0, detail: { outcome }, points: { [def]: outcome === "countered" ? 2.5 : 2 }, exertion: { [side]: 2, [def]: 1.3 }, position });
  }
  const damage = (1.5 + sig.power * (THROWS.has(sig.technique) ? 1.7 : 1.1)) * chinFactor(D);
  D.damage += damage;
  let finish = null;
  if (sig.power >= 4 && THROWS.has(sig.technique) && rng.chance(clamp((D.damage - 50) / 120 + 0.02 * sig.power, 0, 0.25))) {
    finish = { method: "KO/TKO", by: side, technique: techName };
  }
  return done(true, {
    damage, finish,
    points: { [side]: 3 + damage / 2 },
    exertion: { [side]: 1.6, [def]: 1.5 },
    position: { type: "ground", top: side },
  });
}

// For the stat sheet: where a fighter's clinch strikes from this grip tend
// to land, and how accurate clinch striking is.
export function clinchTargetMix(options) {
  const mix = { head: 0, body: 0, leg: 0 };
  for (const t of options) for (const k of ["head", "body", "leg"]) mix[k] += CLINCH_STRIKES[t].mix[k];
  return mix;
}

export function clinchAccuracy(att, def, won) {
  return clamp(0.56 + (clinchStriking(att) - clinchDefense(def)) / 150 + (won ? 0.05 : -0.05) - att.fatigue * 0.15, 0.35, 0.82);
}

export function clinchTargetOf(technique) {
  const spec = CLINCH_STRIKES[technique];
  if (!spec) return null;
  if (spec.mix.leg === 1) return "leg";
  if (spec.mix.body === 1) return "body";
  return "head";
}
