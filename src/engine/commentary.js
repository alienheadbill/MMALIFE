// Play-by-play text for fight events. Strictly downstream of the engine: it
// reads finished events and never feeds anything back. No randomness of its
// own: the wording variant comes from the event's index, so the same fight
// always reads the same way.

import { GRIPS } from "./clinch.js";

const pickVariant = (list, index) => list[index % list.length];
const an = (word) => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`);
// "a knee to the body", but just "short punches".
const shot = (t) => (t.endsWith("punches") ? t : an(t));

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

// ---- Clinch ----------------------------------------------------------------

// How each grip sounds in a sentence, from the grip owner's side.
const GRIP_WON = {
  collar_tie: (a) => `${a} gets a collar tie`,
  thai_plum: (a) => `${a} locks up the double collar tie`,
  underhook: (a) => `${a} wins an underhook`,
  over_under: (a) => `${a} pummels back to over-under`,
  double_underhooks: (a) => `${a} pummels inside for double underhooks`,
  double_overhooks: (a) => `${a} clamps down with double overhooks`,
  front_body_lock: (a, b) => `${a} locks the hands around the waist of ${b}`,
  rear_body_lock: (a, b) => `${a} gets around to the back of ${b} and locks a rear body lock`,
  neutral: (a) => `${a} breaks the grip and resets the hand fight`,
};
const GRIP_NOUN = {
  neutral: "the hand fight", collar_tie: "the collar tie", thai_plum: "the double collar tie", underhook: "the underhook",
  over_under: "the over-under", double_underhooks: "double underhooks", double_overhooks: "double overhooks",
  front_body_lock: "the body lock", rear_body_lock: "the rear body lock", cage: "the fence",
};
const ENTRY = {
  collar_tie: (a, b) => `${a} closes the distance and ties up ${b} with a collar tie`,
  underhook: (a) => `${a} closes the distance and secures an underhook`,
  front_body_lock: (a, b) => `${a} ducks in and wraps up a body lock on ${b}`,
  neutral: (a, b) => `${a} ties up with ${b}`,
};

function describeClinch(event, a, b) {
  const after = event.positionAfter;
  const before = event.positionBefore;
  const d = event.detail ?? {};
  const v = event.index;
  switch (event.type) {
    case "clinch_entry": {
      const line = (ENTRY[after.grip] ?? ENTRY.neutral)(a, b);
      return after.env === "cage" ? `${line} and walks ${b} back to the cage.` : `${line}.`;
    }
    case "clinch_entry_stuffed":
      return event.landed
        ? `${a} tries to close the distance, but ${b} catches ${a} coming in with ${shot(event.technique)}.`
        : pickVariant([`${b} frames off and keeps ${a} at range.`, `${a} looks to tie up, but ${b} circles away.`], v);
    case "clinch_grip": {
      if (d.grip === "neutral" && d.from === "thai_plum") return `${a} breaks the double collar tie.`;
      if (d.grip === "neutral" && d.from === "collar_tie") return `${a} breaks the collar tie.`;
      if (d.grip === "over_under" && d.from === "rear_body_lock") return `${a} turns in to face ${b} and gets back to over-under.`;
      return `${(GRIP_WON[d.grip] ?? GRIP_WON.neutral)(a, b)}.`;
    }
    case "clinch_pummel":
      if (d.wanted === "cage") return `${a} tries to drive ${b} to the fence, but ${b} holds position.`;
      return pickVariant([
        `${b} pummels back inside, denying ${a} ${GRIP_NOUN[d.wanted] ?? "the grip"}.`,
        `${a} works for ${GRIP_NOUN[d.wanted] ?? "a better grip"}, but ${b} won't give it up.`,
        `Hand fighting in the clinch. ${b} shuts down the attempt at ${GRIP_NOUN[d.wanted] ?? "a grip"}.`,
      ], v);
    case "clinch_strikes": {
      const plum = before.grip === "thai_plum" && before.by === event.actor;
      const line = plum
        ? `${a} controls the head and lands ${shot(event.technique)}.`
        : pickVariant([`${a} lands ${shot(event.technique)} in the clinch.`, `${a} digs ${shot(event.technique)} up close.`, `Short work from ${a}, landing ${shot(event.technique)}.`], v);
      return d.separated ? `${line} The fighters come apart.` : line;
    }
    case "clinch_takedown":
      return pickVariant([`${a} hits ${shot(event.technique)} and puts ${b} on the mat.`, `${a} finishes the ${event.technique}. ${b} is down.`], v);
    case "clinch_takedown_stuffed": {
      const t = event.technique;
      if (d.outcome === "countered") return `${a} goes for ${an(t)}, but ${b} counters and lands on top!`;
      if (d.outcome === "grip") return `${a} attempts ${an(t)}, but ${b} defends and wins the better grip.`;
      if (d.outcome === "reversed") return `${a} attempts ${an(t)}, but ${b} defends and turns ${a} into the fence.`;
      if (d.outcome === "separated") return `${a} attempts ${an(t)}, but ${b} defends and the fighters separate.`;
      return pickVariant([`${a} attempts ${an(t)}, but ${b} maintains balance.`, `${b} widens the stance and stops ${an(t)} from ${a}.`], v);
    }
    case "cage_pressure":
      return `${a} pressures ${b} against the cage.`;
    case "cage_reversal":
      return `${a} reverses the position and puts ${b} against the fence.`;
    case "clinch_pinned":
      return `${a} tries to turn off the fence, but ${b} keeps ${a} pinned.`;
    case "clinch_break_failed":
      return before.env === "cage" && before.against === event.actor
        ? `${a} looks to get off the fence, but ${b} holds on.`
        : `${a} tries to break away, but ${b} keeps the clinch.`;
    case "clinch_circle_off":
      return `${a} circles off the cage, still tied up with ${b}.`;
    case "clinch_break": {
      const what = d.from === "neutral" || d.from === "over_under" ? "away" : GRIP_NOUN[d.from] ?? "away";
      const line = `${a} breaks ${what} and returns to striking range`;
      if (!event.landed) return `${line}.`;
      return d.parting === event.actor
        ? `${line}, landing ${shot(event.technique)} on the way out.`
        : `${line}, but ${b} lands ${shot(event.technique)} on the break.`;
    }
    case "clinch_stall":
      return before.env === "cage" && before.control === event.actor
        ? `${a} leans on ${b} against the cage. Not much work being done.`
        : "Little action in the clinch. The referee is watching.";
    case "referee_break":
      return "The referee separates the fighters after an inactive clinch.";
    default:
      return null;
  }
}

// What the position indicator under the octagon says. Cage pressure and
// grip control are shown separately when different fighters hold them, and
// a neutral or symmetric grip is never called dominant.
export function describePosition(position, names) {
  if (position.type === "standing") return { title: "STANDING", detail: "At range" };
  if (position.type === "ground") return { title: "GROUND", detail: `${names[position.top]} on top` };
  const g = GRIPS[position.grip];
  const title = position.grip === "thai_plum" ? "THAI CLINCH"
    : position.grip === "rear_body_lock" ? "REAR BODY LOCK"
      : position.env === "cage" ? "CAGE CLINCH" : "OPEN CLINCH";
  const grip = g.symmetric
    ? `${g.label}, contested`
    : position.grip === "rear_body_lock" ? `${names[position.by]}, controlling` : `${names[position.by]}, ${g.label.toLowerCase()}`;
  const presser = position.env === "cage" ? (position.against === "A" ? "B" : "A") : null;
  const pressing = presser && (g.symmetric || presser !== position.by) ? `${names[presser]} pressing on the fence · ` : "";
  const fence = position.env === "cage" && (position.grip === "thai_plum" || position.grip === "rear_body_lock") ? " · against the cage" : "";
  return { title, detail: `${pressing}${grip}${fence}` };
}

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
  clinch_strike: {
    finish: (a, b, t) => `${a} lands the ${t} and ${b} goes limp! The referee waves it off!`,
    knockdown: (a, b, t) => `${a} lands the ${t} and it drops ${b}!`,
    landed: (a, b, t) => `${a} lands the ${t}. That one hurt.`,
    missed: (a, b, t) => `${a} looks for the ${t}, but ${b} blocks it.`,
  },
  clinch_takedown: {
    finish: (a, b, t) => `${a} slams ${b} with ${an(t)} and ${b} doesn't get up!`,
    landed: (a, b, t) => `${a} hits ${an(t)} and puts ${b} on the mat.`,
    missed: (a, b, t) => `${a} attempts ${an(t)}, but ${b} maintains balance.`,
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
  const clinchLine = describeClinch(event, a, b);
  if (clinchLine) {
    if (event.finish) return `${clinchLine.replace(/\.$/, "")}, and the referee waves it off!`;
    return clinchLine;
  }
  if (event.finish && event.type !== "submission" && event.type !== "knockdown") {
    return pickVariant(FINISH_STRIKES, event.index)(a, b, event);
  }
  const list = TEMPLATES[event.type];
  if (!list) return `${a} and ${b} trade.`;
  const line = pickVariant(list, event.index)(a, b, event);
  if (event.finish && event.type === "knockdown") return `${line} It's all over!`;
  if (event.detail?.tieUp) return `${line} ${b} ties up to survive.`;
  if (event.detail?.separated) return `${line} They break apart.`;
  if (event.type === "takedown_stuffed" && event.positionAfter.type === "clinch") {
    return `${line} They end up tied up${event.positionAfter.env === "cage" ? " against the fence" : ""}.`;
  }
  return line;
}

export function describeResult(result, names) {
  if (result.method === "Draw") return `${result.decisionType} draw after ${result.totalRounds} rounds.`;
  const winner = names[result.winner];
  if (result.method === "Decision") return `${winner} wins by ${result.decisionType.toLowerCase()} decision.`;
  const f = result.finish;
  return `${winner} wins by ${result.method} (${f.technique}), round ${f.round} at ${f.clock}.`;
}
