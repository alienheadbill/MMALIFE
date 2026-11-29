// =========================================================================
//  SIGNATURE MOVES + GAME PLANS: data model and validation
// =========================================================================
// A fighter brings two player-authored things into a fight:
//
//   plan        - three 0..100 sliders (50 = neutral) the engine follows:
//                   pace  - how hard they push (output vs. gas tank)
//                   where - stand and strike (0) <-> take it down (100)
//                   risk  - safe (0) <-> reckless (100): more bombs and
//                           signature attempts, but easier to catch too
//
//   signatures  - exactly 4 signature moves: the fighter's best real MMA
//                 techniques, each picked once from TECHNIQUES (which fixes
//                 its category and the position it's used from: distance,
//                 clinch, top or guard), with power
//                 and speed ratings (1-5) drawn from a shared budget. They
//                 are always shown by their real technique name; players
//                 don't name moves, to keep the sim true to real MMA.
//
// Signatures are gated by momentum: a fighter can only attempt one once
// their momentum reaches the move's gate, and every attempt spends
// momentum, whether it lands or not. Stronger moves need more momentum.

export const SIGNATURE_SLOTS = 4;
export const SIGNATURE_BUDGET = 20; // total power + speed across all 4 moves
export const STAT_MIN = 1;
export const STAT_MAX = 5;

export const CATEGORIES = {
  strike: { label: "Strike", position: "standing" },
  takedown: { label: "Takedown", position: "standing" },
  clinch_strike: { label: "Clinch strike", position: "clinch" },
  clinch_takedown: { label: "Clinch takedown", position: "clinch" },
  ground_strike: { label: "Ground strike", position: "top" },
  top_sub: { label: "Submission (top)", position: "top" },
  bottom_sub: { label: "Submission (guard)", position: "bottom" },
};

export const BASE_TECHNIQUES = [
  { id: "overhand", name: "overhand right", category: "strike" },
  { id: "counter_hook", name: "counter left hook", category: "strike" },
  { id: "uppercut", name: "uppercut", category: "strike" },
  { id: "head_kick", name: "head kick", category: "strike" },
  { id: "liver_kick", name: "body kick to the liver", category: "strike" },
  { id: "calf_kick", name: "calf kick", category: "strike" },
  { id: "flying_knee", name: "flying knee", category: "strike" },
  { id: "spinning_backfist", name: "spinning backfist", category: "strike" },
  { id: "spinning_back_kick", name: "spinning back kick", category: "strike" },
  { id: "superman_punch", name: "superman punch", category: "strike" },

  { id: "clinch_knee", name: "knee from the Thai clinch", category: "clinch_strike" },
  { id: "clinch_elbow", name: "elbow in the clinch", category: "clinch_strike" },

  { id: "double_leg", name: "double-leg takedown", category: "takedown" },
  { id: "single_leg", name: "single-leg takedown", category: "takedown" },

  { id: "body_lock", name: "body-lock takedown", category: "clinch_takedown" },
  { id: "suplex", name: "suplex", category: "clinch_takedown" },
  { id: "judo_throw", name: "hip throw", category: "clinch_takedown" },
  { id: "inside_trip", name: "inside trip", category: "clinch_takedown" },
  { id: "outside_trip", name: "outside trip", category: "clinch_takedown" },
  { id: "knee_tap", name: "knee tap", category: "clinch_takedown" },
  { id: "mat_return", name: "mat return", category: "clinch_takedown" },

  { id: "elbow_storm", name: "ground-and-pound elbows", category: "ground_strike" },
  { id: "mounted_punches", name: "punches from mount", category: "ground_strike" },
  { id: "crucifix", name: "elbows from the crucifix", category: "ground_strike" },

  { id: "rnc", name: "rear-naked choke", category: "top_sub" },
  { id: "arm_triangle", name: "arm-triangle choke", category: "top_sub" },
  { id: "darce", name: "d'arce choke", category: "top_sub" },
  { id: "kimura", name: "kimura", category: "top_sub" },
  { id: "mounted_armbar", name: "armbar from mount", category: "top_sub" },

  { id: "triangle", name: "triangle choke", category: "bottom_sub" },
  { id: "guard_armbar", name: "armbar from guard", category: "bottom_sub" },
  { id: "omoplata", name: "omoplata", category: "bottom_sub" },
  { id: "heel_hook", name: "heel hook", category: "bottom_sub" },
  { id: "guillotine", name: "guillotine choke", category: "bottom_sub" },
];

export const TECHNIQUE_BY_ID = Object.fromEntries(BASE_TECHNIQUES.map((t) => [t.id, t]));

export const DEFAULT_PLAN = Object.freeze({ pace: 50, where: 50, risk: 50 });

// Guard submissions are comeback moves: from the bottom, a move's momentum
// gate drops by this much, so a fighter who's slightly behind can still try one.
export const BOTTOM_GATE_DISCOUNT = 0.5;

// In the clinch, a fighter who holds control (a dominant grip, or pinning
// the opponent on the fence) has the opening for a go-to knee or trip, so
// the gate drops a little. It still has to be the right grip for the move.
export const CLINCH_CONTROL_GATE_DISCOUNT = 0.3;

// Momentum (from the attacker's side, 0..1) needed to attempt this move.
// 1/1 -> 0.33, 3/2 -> 0.50, 5/5 -> 0.77.
export function signatureGate(sig) {
  return 0.22 + 0.055 * (sig.power + sig.speed);
}

export function signaturePosition(sig) {
  return CATEGORIES[TECHNIQUE_BY_ID[sig.technique].category].position;
}

export function signatureCategory(sig) {
  return TECHNIQUE_BY_ID[sig.technique].category;
}

export function budgetUsed(signatures) {
  return signatures.reduce((s, m) => s + m.power + m.speed, 0);
}

const isInt = (v) => Number.isInteger(v);

// Returns a list of human-readable problems; empty means valid.
export function validateLoadout({ plan, signatures }) {
  const errors = [];
  for (const key of ["pace", "where", "risk"]) {
    const v = plan?.[key];
    if (!isInt(v) || v < 0 || v > 100) errors.push(`Game plan "${key}" must be a whole number from 0 to 100.`);
  }
  if (!Array.isArray(signatures) || signatures.length !== SIGNATURE_SLOTS) {
    errors.push(`A fighter needs exactly ${SIGNATURE_SLOTS} signature moves.`);
    return errors;
  }
  signatures.forEach((sig, i) => {
    const label = `Signature ${i + 1}`;
    if (!TECHNIQUE_BY_ID[sig.technique]) errors.push(`${label} uses an unknown technique.`);
    for (const stat of ["power", "speed"]) {
      const v = sig[stat];
      if (!isInt(v) || v < STAT_MIN || v > STAT_MAX) errors.push(`${label}'s ${stat} must be ${STAT_MIN}-${STAT_MAX}.`);
    }
  });
  const techniques = signatures.map((s) => s.technique);
  if (new Set(techniques).size !== techniques.length) errors.push("Each signature move must be a different technique.");
  if (errors.length === 0 && budgetUsed(signatures) > SIGNATURE_BUDGET) {
    errors.push(`Signature moves use ${budgetUsed(signatures)} points; the budget is ${SIGNATURE_BUDGET}.`);
  }
  return errors;
}

// Plan sliders mapped to -1..1 (0 = neutral). Missing plan = neutral.
export function normalizePlan(plan) {
  const p = plan ?? DEFAULT_PLAN;
  const n = (v) => (Math.max(0, Math.min(100, v ?? 50)) - 50) / 50;
  return { pace: n(p.pace), where: n(p.where), risk: n(p.risk) };
}
