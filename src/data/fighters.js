// Fictional starter roster. Deliberately not derived from real UFC fighters
// or UFC-sourced data, so MMALIFE doesn't inherit cagelab's open question
// about redistributing that data.
//
// Each fighter ships with a default game plan and 4 signature moves (see
// src/engine/moves.js). Players can edit both; these are just the defaults.
//
// These 8 are hand-made "featured" fighters. The world generator
// (src/world/generate.js) places each into its weight class at seedRank
// (0 = champion, 1-15 ranked, 16+ unranked) and fills the rest of every
// division with generated fighters.

export const ATTR_LABELS = {
  STRIKING: "Striking",
  GRAPPLING: "Grappling",
  WRESTLING: "Wrestling",
  CARDIO: "Cardio",
  POWER: "Power",
  CHIN: "Chin",
  SPEED: "Speed",
  IQ: "Fight IQ",
};

export const FIGHTERS = [
  {
    id: "varga", name: "Marco Varga", nickname: "Sledge", style: "Power Striker", weightClass: "WW", seedRank: 14,
    attrs: { STRIKING: 86, GRAPPLING: 60, WRESTLING: 62, CARDIO: 72, POWER: 91, CHIN: 78, SPEED: 80, IQ: 70 },
    plan: { pace: 55, where: 20, risk: 75 },
    signatures: [
      { technique: "overhand", power: 5, speed: 2 },
      { technique: "counter_hook", power: 4, speed: 2 },
      { technique: "flying_knee", power: 3, speed: 1 },
      { technique: "mounted_punches", power: 2, speed: 1 },
    ],
  },
  {
    id: "okafor", name: "Tomas Okafor", nickname: "Quiet Storm", style: "Counter Striker", weightClass: "LW", seedRank: 11,
    attrs: { STRIKING: 88, GRAPPLING: 65, WRESTLING: 68, CARDIO: 80, POWER: 72, CHIN: 75, SPEED: 86, IQ: 90 },
    plan: { pace: 45, where: 25, risk: 35 },
    signatures: [
      { technique: "counter_hook", power: 3, speed: 4 },
      { technique: "head_kick", power: 3, speed: 2 },
      { technique: "spinning_backfist", power: 2, speed: 2 },
      { technique: "guillotine", power: 2, speed: 2 },
    ],
  },
  {
    id: "brannock", name: "Ilya Brannock", nickname: "The Vise", style: "Wrestler", weightClass: "MW", seedRank: 10,
    attrs: { STRIKING: 66, GRAPPLING: 78, WRESTLING: 92, CARDIO: 86, POWER: 74, CHIN: 80, SPEED: 68, IQ: 78 },
    plan: { pace: 70, where: 85, risk: 40 },
    signatures: [
      { technique: "double_leg", power: 2, speed: 4 },
      { technique: "suplex", power: 4, speed: 1 },
      { technique: "elbow_storm", power: 3, speed: 2 },
      { technique: "arm_triangle", power: 2, speed: 2 },
    ],
  },
  {
    id: "dutra", name: "Rafael Dutra", nickname: "Anaconda", style: "Submission Specialist", weightClass: "FW", seedRank: 13,
    attrs: { STRIKING: 62, GRAPPLING: 93, WRESTLING: 77, CARDIO: 82, POWER: 64, CHIN: 74, SPEED: 72, IQ: 82 },
    plan: { pace: 55, where: 75, risk: 60 },
    signatures: [
      { technique: "darce", power: 4, speed: 3 },
      { technique: "rnc", power: 3, speed: 2 },
      { technique: "body_lock", power: 2, speed: 2 },
      { technique: "triangle", power: 2, speed: 2 },
    ],
  },
  {
    id: "moreau", name: "Kenji Moreau", nickname: "Granite", style: "Grinder", weightClass: "LHW", seedRank: 12,
    attrs: { STRIKING: 72, GRAPPLING: 70, WRESTLING: 77, CARDIO: 93, POWER: 70, CHIN: 93, SPEED: 66, IQ: 76 },
    plan: { pace: 75, where: 60, risk: 25 },
    signatures: [
      { technique: "single_leg", power: 2, speed: 3 },
      { technique: "crucifix", power: 3, speed: 2 },
      { technique: "liver_kick", power: 3, speed: 2 },
      { technique: "kimura", power: 3, speed: 2 },
    ],
  },
  {
    id: "calloway", name: "Deshawn Calloway", nickname: "Flash", style: "Speedster", weightClass: "BW", seedRank: 15,
    attrs: { STRIKING: 82, GRAPPLING: 64, WRESTLING: 66, CARDIO: 76, POWER: 76, CHIN: 68, SPEED: 95, IQ: 74 },
    plan: { pace: 70, where: 20, risk: 65 },
    signatures: [
      { technique: "superman_punch", power: 2, speed: 5 },
      { technique: "head_kick", power: 3, speed: 3 },
      { technique: "spinning_back_kick", power: 3, speed: 1 },
      { technique: "uppercut", power: 2, speed: 1 },
    ],
  },
  {
    id: "haldane", name: "Viktor Haldane", nickname: "Old Oak", style: "Veteran", weightClass: "HW", seedRank: 9,
    attrs: { STRIKING: 79, GRAPPLING: 78, WRESTLING: 77, CARDIO: 74, POWER: 76, CHIN: 77, SPEED: 70, IQ: 90 },
    plan: { pace: 45, where: 50, risk: 30 },
    signatures: [
      { technique: "counter_hook", power: 3, speed: 3 },
      { technique: "body_lock", power: 2, speed: 2 },
      { technique: "rnc", power: 3, speed: 2 },
      { technique: "guard_armbar", power: 3, speed: 2 },
    ],
  },
  {
    id: "pell", name: "Sam Pell", nickname: "Rookie", style: "Prospect", weightClass: "FLY", seedRank: 20,
    attrs: { STRIKING: 70, GRAPPLING: 66, WRESTLING: 68, CARDIO: 78, POWER: 70, CHIN: 72, SPEED: 76, IQ: 62 },
    plan: { pace: 60, where: 45, risk: 70 },
    signatures: [
      { technique: "overhand", power: 3, speed: 2 },
      { technique: "spinning_back_kick", power: 3, speed: 2 },
      { technique: "single_leg", power: 2, speed: 3 },
      { technique: "heel_hook", power: 3, speed: 2 },
    ],
  },
];

export const FIGHTER_BY_ID = Object.fromEntries(FIGHTERS.map((f) => [f.id, f]));

export function overall(fighter) {
  const vals = Object.values(fighter.attrs);
  return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
}
