// =========================================================================
//  WORLD GENERATOR: fictional division rosters for all 8 weight classes
// =========================================================================
// Pure and deterministic: generateWorld(seed) always builds the same world,
// so every player (and, later, the server) shares the same CPU fighters.
// Division structure follows a real promotion's rankings: a champion, 15
// ranked contenders, and an unranked pool of prospects, gatekeepers and
// developing fighters (the unranked mix is adapted from cagelab's "roster
// ecology" buckets).
//
// Hand-made featured fighters (src/data/fighters.js) are slotted in at
// their seedRank; everyone else is generated.

import { createRng } from "../engine/rng.js";
import { ATTR_KEYS } from "../engine/fight.js";
import { SIGNATURE_BUDGET, SIGNATURE_SLOTS, STAT_MAX } from "../engine/moves.js";
import { FIGHTERS, overall } from "../data/fighters.js";
import { WEIGHT_CLASSES, RANKED_COUNT } from "./weightClasses.js";
import { FIRST_NAMES, LAST_NAMES, NICKNAMES } from "./names.js";

export const WORLD_SEED = 0x4d4d414c; // "MMAL"
export const WORLD_VERSION = 1;
export const UNRANKED_COUNT = 14;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Styles: attribute multipliers, a default game plan, and the pool of real
// techniques a fighter of that style tends to build around.
export const ARCHETYPES = [
  {
    style: "Power Striker",
    mult: { STRIKING: 1.08, POWER: 1.12, WRESTLING: 0.86, GRAPPLING: 0.85 },
    plan: { pace: 55, where: 20, risk: 70 },
    pool: ["overhand", "counter_hook", "uppercut", "flying_knee", "head_kick", "calf_kick", "mounted_punches", "elbow_storm"],
  },
  {
    style: "Counter Striker",
    mult: { STRIKING: 1.1, SPEED: 1.06, IQ: 1.08, POWER: 0.93, WRESTLING: 0.9 },
    plan: { pace: 45, where: 20, risk: 35 },
    pool: ["counter_hook", "head_kick", "spinning_backfist", "calf_kick", "liver_kick", "superman_punch", "spinning_back_kick", "guillotine"],
  },
  {
    style: "Muay Thai",
    mult: { STRIKING: 1.08, POWER: 1.03, CHIN: 1.03, GRAPPLING: 0.88, WRESTLING: 0.9 },
    plan: { pace: 60, where: 20, risk: 55 },
    pool: ["clinch_knee", "liver_kick", "calf_kick", "head_kick", "flying_knee", "uppercut", "elbow_storm"],
  },
  {
    style: "Wrestler",
    mult: { WRESTLING: 1.16, GRAPPLING: 1.03, CARDIO: 1.05, STRIKING: 0.88, SPEED: 0.96 },
    plan: { pace: 70, where: 85, risk: 40 },
    pool: ["double_leg", "single_leg", "body_lock", "suplex", "elbow_storm", "mounted_punches", "arm_triangle", "crucifix"],
  },
  {
    style: "Jiu-Jitsu",
    mult: { GRAPPLING: 1.18, IQ: 1.03, STRIKING: 0.86, POWER: 0.88 },
    plan: { pace: 55, where: 75, risk: 60 },
    pool: ["rnc", "darce", "arm_triangle", "triangle", "guard_armbar", "mounted_armbar", "kimura", "heel_hook", "omoplata", "body_lock", "judo_throw"],
  },
  {
    style: "Pressure Grinder",
    mult: { CARDIO: 1.12, CHIN: 1.08, WRESTLING: 1.05, SPEED: 0.92, POWER: 0.95 },
    plan: { pace: 80, where: 60, risk: 30 },
    pool: ["single_leg", "body_lock", "liver_kick", "calf_kick", "clinch_knee", "crucifix", "kimura", "elbow_storm"],
  },
  {
    style: "All-Rounder",
    mult: {},
    plan: { pace: 50, where: 50, risk: 45 },
    pool: ["overhand", "head_kick", "calf_kick", "double_leg", "single_leg", "elbow_storm", "rnc", "guillotine", "arm_triangle"],
  },
];

// Unranked pool mix (adapted from cagelab's premier-tier ecology).
const UNRANKED_BUCKETS = [
  { kind: "Ranking bubble", weight: 0.28, rating: [70, 75], fights: [10, 20], winRate: [0.66, 0.85] },
  { kind: "Hot prospect", weight: 0.18, rating: [67, 76], fights: [5, 10], winRate: [0.75, 1] },
  { kind: "Gatekeeper", weight: 0.24, rating: [65, 72], fights: [20, 32], winRate: [0.55, 0.7] },
  { kind: "Journeyman", weight: 0.22, rating: [60, 68], fights: [10, 20], winRate: [0.45, 0.6] },
  { kind: "Developing", weight: 0.08, rating: [56, 63], fights: [3, 8], winRate: [0.4, 0.75] },
];

function pickWeighted(rng, items) {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let roll = rng.next() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

function shuffled(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildAttrs(rng, rating, archetype, weightClass) {
  const attrs = {};
  for (const k of ATTR_KEYS) {
    const v = rating * (archetype.mult[k] ?? 1) + (weightClass.tendencies[k] ?? 0) + rng.range(-4, 4);
    attrs[k] = clamp(Math.round(v), 40, 99);
  }
  return attrs;
}

function buildSignatures(rng, archetype) {
  const techniques = shuffled(rng, archetype.pool).slice(0, SIGNATURE_SLOTS);
  const sigs = techniques.map((technique) => ({ technique, power: 1, speed: 1 }));
  let spare = SIGNATURE_BUDGET - SIGNATURE_SLOTS * 2;
  let guard = 200;
  while (spare > 0 && guard-- > 0) {
    const s = sigs[rng.int(0, sigs.length - 1)];
    const stat = rng.chance(0.5) ? "power" : "speed";
    if (s[stat] < STAT_MAX) { s[stat]++; spare--; }
  }
  return sigs;
}

function buildPlan(rng, archetype) {
  const j = () => Math.round(rng.range(-10, 10) / 5) * 5;
  return {
    pace: clamp(archetype.plan.pace + j(), 0, 100),
    where: clamp(archetype.plan.where + j(), 0, 100),
    risk: clamp(archetype.plan.risk + j(), 0, 100),
  };
}

function buildRecord(rng, fights, winRate) {
  const total = rng.int(fights[0], fights[1]);
  const w = Math.round(total * rng.range(winRate[0], winRate[1]));
  const d = rng.chance(0.08) ? 1 : 0;
  return { w, l: Math.max(0, total - w - d), d };
}

function makeNamer(rng) {
  const firsts = shuffled(rng, FIRST_NAMES);
  const lasts = shuffled(rng, LAST_NAMES);
  const taken = new Set(FIGHTERS.map((f) => f.name));
  let i = 0;
  return () => {
    for (;;) {
      const first = firsts[i % firsts.length];
      const last = lasts[(i + Math.floor(i / lasts.length)) % lasts.length];
      i++;
      const name = `${first} ${last}`;
      if (!taken.has(name)) { taken.add(name); return name; }
    }
  };
}

function generateFighter(rng, { id, name, weightClass, slot }) {
  const archetype = rng.pick(ARCHETYPES);
  let rating;
  let record;
  let tag = null;
  if (slot === 0) {
    rating = rng.range(87, 90);
    record = buildRecord(rng, [18, 28], [0.82, 0.95]);
  } else if (slot <= RANKED_COUNT) {
    rating = 87 - slot * 0.85 + rng.range(-1.5, 1.5);
    record = buildRecord(rng, [12, 26], [0.68, 0.88]);
  } else {
    const bucket = pickWeighted(rng, UNRANKED_BUCKETS);
    rating = rng.range(bucket.rating[0], bucket.rating[1]);
    record = buildRecord(rng, bucket.fights, bucket.winRate);
    tag = bucket.kind;
  }
  return {
    id,
    name,
    nickname: rng.chance(0.35) ? rng.pick(NICKNAMES) : null,
    style: archetype.style,
    weightClass: weightClass.id,
    age: rng.int(slot === 0 ? 27 : 22, slot === 0 ? 35 : 37),
    attrs: buildAttrs(rng, rating, archetype, weightClass),
    plan: buildPlan(rng, archetype),
    signatures: buildSignatures(rng, archetype),
    record,
    tag,
    generated: true,
  };
}

// Returns { seed, version, fighters: {id: fighter}, divisions: {wcId: [ids, champion first]} }.
export function generateWorld(seed = WORLD_SEED) {
  const rng = createRng(seed);
  const nextName = makeNamer(rng);
  const fighters = {};
  const divisions = {};

  for (const wc of WEIGHT_CLASSES) {
    const size = 1 + RANKED_COUNT + UNRANKED_COUNT;
    const ladder = new Array(size).fill(null);
    for (const f of FIGHTERS.filter((x) => x.weightClass === wc.id)) {
      ladder[Math.min(f.seedRank, size - 1)] = f.id;
      fighters[f.id] = { ...f, record: f.record ?? { w: 14 + (f.seedRank < 16 ? 4 : -8), l: 3, d: 0 }, age: f.age ?? 29, generated: false };
    }
    for (let slot = 0; slot < size; slot++) {
      if (ladder[slot]) continue;
      const id = `${wc.id.toLowerCase()}-${String(slot).padStart(2, "0")}`;
      fighters[id] = generateFighter(rng, { id, name: nextName(), weightClass: wc, slot });
      ladder[slot] = id;
    }
    // Unranked pool: best first, so "the fighters just above you" means
    // the next step up, like a real promotion's prospect ladder.
    const unranked = ladder.slice(RANKED_COUNT + 1).sort((a, b) => overall(fighters[b]) - overall(fighters[a]));
    divisions[wc.id] = [...ladder.slice(0, RANKED_COUNT + 1), ...unranked];
  }
  return { seed, version: WORLD_VERSION, fighters, divisions };
}
