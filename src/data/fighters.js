// Fictional starter roster. Deliberately not derived from real UFC fighters
// or UFC-sourced data, so MMALIFE doesn't inherit cagelab's open question
// about redistributing that data.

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
    id: "varga", name: "Marco Varga", nickname: "Sledge", style: "Power Striker",
    attrs: { STRIKING: 86, GRAPPLING: 60, WRESTLING: 62, CARDIO: 72, POWER: 91, CHIN: 78, SPEED: 80, IQ: 70 },
  },
  {
    id: "okafor", name: "Tomas Okafor", nickname: "Quiet Storm", style: "Counter Striker",
    attrs: { STRIKING: 88, GRAPPLING: 65, WRESTLING: 68, CARDIO: 80, POWER: 72, CHIN: 75, SPEED: 86, IQ: 90 },
  },
  {
    id: "brannock", name: "Ilya Brannock", nickname: "The Vise", style: "Wrestler",
    attrs: { STRIKING: 66, GRAPPLING: 78, WRESTLING: 92, CARDIO: 86, POWER: 74, CHIN: 80, SPEED: 68, IQ: 78 },
  },
  {
    id: "dutra", name: "Rafael Dutra", nickname: "Anaconda", style: "Submission Specialist",
    attrs: { STRIKING: 62, GRAPPLING: 93, WRESTLING: 77, CARDIO: 82, POWER: 64, CHIN: 74, SPEED: 72, IQ: 82 },
  },
  {
    id: "moreau", name: "Kenji Moreau", nickname: "Granite", style: "Grinder",
    attrs: { STRIKING: 72, GRAPPLING: 70, WRESTLING: 77, CARDIO: 93, POWER: 70, CHIN: 93, SPEED: 66, IQ: 76 },
  },
  {
    id: "calloway", name: "Deshawn Calloway", nickname: "Flash", style: "Speedster",
    attrs: { STRIKING: 82, GRAPPLING: 64, WRESTLING: 66, CARDIO: 76, POWER: 76, CHIN: 68, SPEED: 95, IQ: 74 },
  },
  {
    id: "haldane", name: "Viktor Haldane", nickname: "Old Oak", style: "Veteran",
    attrs: { STRIKING: 79, GRAPPLING: 78, WRESTLING: 77, CARDIO: 74, POWER: 76, CHIN: 77, SPEED: 70, IQ: 90 },
  },
  {
    id: "pell", name: "Sam Pell", nickname: "Rookie", style: "Prospect",
    attrs: { STRIKING: 70, GRAPPLING: 66, WRESTLING: 68, CARDIO: 78, POWER: 70, CHIN: 72, SPEED: 76, IQ: 62 },
  },
];

export const FIGHTER_BY_ID = Object.fromEntries(FIGHTERS.map((f) => [f.id, f]));

export function overall(fighter) {
  const vals = Object.values(fighter.attrs);
  return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
}
