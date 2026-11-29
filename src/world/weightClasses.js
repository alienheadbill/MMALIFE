// The 8 men's divisions with their real weight limits (lbs).
//
// `tendencies` are small attribute shifts applied when generating fighters
// for a class. They encode real tendencies (heavier classes hit harder and
// gas sooner; lighter classes are faster with deeper tanks), so finish
// rates and fight shapes differ by class through the fighters themselves,
// without special-casing the engine.

export const WEIGHT_CLASSES = [
  { id: "FLY", name: "Flyweight", limit: 125, tendencies: { SPEED: 6, CARDIO: 5, POWER: -7, CHIN: 1 } },
  { id: "BW", name: "Bantamweight", limit: 135, tendencies: { SPEED: 4, CARDIO: 4, POWER: -4 } },
  { id: "FW", name: "Featherweight", limit: 145, tendencies: { SPEED: 2, CARDIO: 2, POWER: -2 } },
  { id: "LW", name: "Lightweight", limit: 155, tendencies: {} },
  { id: "WW", name: "Welterweight", limit: 170, tendencies: { POWER: 1, CARDIO: -1 } },
  { id: "MW", name: "Middleweight", limit: 185, tendencies: { POWER: 3, SPEED: -2, CARDIO: -2 } },
  { id: "LHW", name: "Light Heavyweight", limit: 205, tendencies: { POWER: 5, SPEED: -4, CARDIO: -4, CHIN: -1 } },
  { id: "HW", name: "Heavyweight", limit: 265, tendencies: { POWER: 8, SPEED: -7, CARDIO: -7, CHIN: -2 } },
];

export const WEIGHT_CLASS_BY_ID = Object.fromEntries(WEIGHT_CLASSES.map((w) => [w.id, w]));

// Champion + 15 ranked, like a real promotion's rankings.
export const RANKED_COUNT = 15;

export function rankLabel(index) {
  if (index === 0) return "C";
  if (index <= RANKED_COUNT) return `#${index}`;
  return "NR";
}
