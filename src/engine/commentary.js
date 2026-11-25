// Play-by-play text for fight events. Strictly downstream of the engine: it
// reads finished events and never feeds anything back. No randomness of its
// own: the wording variant comes from the event's index, so the same fight
// always reads the same way.

const pickVariant = (list, index) => list[index % list.length];
const an = (word) => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`);

const TEMPLATES = {
  strikes: [
    (a, b, e) => `${a} wins the exchange, landing a sharp ${e.technique}.`,
    (a, b, e) => `${a} beats ${b} to the punch with ${an(e.technique)}.`,
    (a, b, e) => `${a} finds a home for the ${e.technique}. ${b} resets.`,
    (a, b, e) => `Good work from ${a}: ${e.landed?.[e.actor] ?? 3} clean shots, capped by ${an(e.technique)}.`,
  ],
  big_shot: [
    (a, b, e) => `BIG ${e.technique.toUpperCase()} from ${a}! ${b} is rocked!`,
    (a, b, e) => `${a} cracks ${b} with ${an(e.technique)}. That one hurt.`,
    (a, b, e) => `${b} eats a huge ${e.technique}, and ${a} smells blood.`,
  ],
  knockdown: [
    (a, b, e) => `DOWN GOES ${b.toUpperCase()}! ${an(e.technique).replace(/^a/, "A")} from ${a} puts ${b} on the canvas!`,
    (a, b, e) => `${a} drops ${b} with ${an(e.technique)}!`,
  ],
  takedown: [
    (a, b) => `${a} changes levels and takes ${b} down.`,
    (a, b) => `Big double-leg from ${a}. ${b} is on the mat.`,
    (a, b) => `${a} drags ${b} to the mat against the fence.`,
  ],
  takedown_stuffed: [
    (a, b) => `${a} shoots, but ${b} sprawls and stuffs it.`,
    (a, b) => `${b} reads the takedown from ${a} and shuts it down.`,
  ],
  escape: [
    (a) => `${a} works back up to the feet.`,
    (a, b) => `${a} scrambles free from under ${b}.`,
  ],
  ground_strikes: [
    (a, b, e) => `${a} rains down ${e.technique} on ${b}.`,
    (a, b, e) => `Heavy top pressure from ${a}, landing ${e.technique}.`,
    (a, b) => `${a} postures up and lands. ${b} is covering.`,
  ],
  sub_defended: [
    (a, b, e) => `${a} hunts ${an(e.technique)}, but ${b} fights it off!`,
    (a, b, e) => `Tight ${e.technique} attempt from ${a}. ${b} survives.`,
  ],
  submission: [
    (a, b, e) => `${a} locks in the ${e.technique}... ${b} taps!`,
  ],
};

const FINISH_STRIKES = [
  (a, b, e) => `${a} swarms with ${e.technique === "strikes" ? "a flurry of strikes" : e.technique} and the referee waves it off!`,
  (a, b) => `${b} is taking too much. The ref steps in. ${a} wins it!`,
];

// Signature moves are a fighter's go-to techniques, always called by their
// real names, the way a broadcast team would call them.
const SIGNATURE_LINES = {
  strike: {
    finish: (a, b, t) => `${a} lands the ${t} and ${b} is out! The referee waves it off!`,
    knockdown: (a, b, t) => `${a} goes to the ${t} and it drops ${b}!`,
    landed: (a, b, t) => `${a} goes to the ${t} and lands it flush.`,
    missed: (a, b, t) => `${a} looks for the ${t}, but ${b} reads it and counters.`,
  },
  takedown: {
    finish: (a, b, t) => `${a} slams ${b} with ${an(t)} and ${b} is out cold!`,
    landed: (a, b, t) => `${a} hits a textbook ${t} and puts ${b} on the mat.`,
    missed: (a, b, t) => `${a} shoots for the ${t}, but ${b} defends.`,
  },
  ground_strike: {
    finish: (a, b, t) => `${a} unloads ${t} and the referee steps in!`,
    landed: (a, b, t) => `${a} lands heavy ${t}. ${b} needs to get out of there.`,
    missed: (a, b, t) => `${a} postures up for ${t}, but ${b} scrambles out.`,
  },
  top_sub: {
    finish: (a, b, t) => `${a} locks up the ${t}... ${b} taps!`,
    missed: (a, b, t) => `${a} goes for the ${t}, but ${b} defends and escapes.`,
  },
  bottom_sub: {
    finish: (a, b, t) => `Off the back, ${a} locks up the ${t}... ${b} taps!`,
    missed: (a, b, t) => `${a} attacks with the ${t} from the bottom, but ${b} pulls free.`,
  },
};

function describeSignature(event, a, b) {
  const lines = SIGNATURE_LINES[event.signature.category];
  let key = "missed";
  if (event.finish) key = "finish";
  else if (event.landedSignature) key = event.knockdown && lines.knockdown ? "knockdown" : "landed";
  return (lines[key] ?? lines.finish)(a, b, event.signature.name);
}

export function describeEvent(event, names) {
  const a = names[event.actor];
  const b = names[event.target];
  if (event.type === "signature") return describeSignature(event, a, b);
  if (event.finish && event.type !== "submission" && event.type !== "knockdown") {
    return pickVariant(FINISH_STRIKES, event.index)(a, b, event);
  }
  const list = TEMPLATES[event.type];
  if (!list) return `${a} and ${b} trade.`;
  const line = pickVariant(list, event.index)(a, b, event);
  if (event.finish && event.type === "knockdown") return `${line} It's all over!`;
  return line;
}

export function describeResult(result, names) {
  if (result.method === "Draw") return `${result.decisionType} draw after ${result.totalRounds} rounds.`;
  const winner = names[result.winner];
  if (result.method === "Decision") return `${winner} wins by ${result.decisionType.toLowerCase()} decision.`;
  const f = result.finish;
  return `${winner} wins by ${result.method} (${f.technique}), round ${f.round} at ${f.clock}.`;
}
