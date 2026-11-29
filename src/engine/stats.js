// =========================================================================
//  FIGHT STATS: the broadcast stat sheet, tallied from engine events
// =========================================================================
// Pure. Every number here is counted from the fight's events; nothing is
// generated. The engine calls tallyStats(result) for the final sheet, and the
// live viewer calls it with how far playback has got, so the live sheet is
// always a prefix of the final one and never shows an exchange early.
//
// Definitions (close to how real MMA stat services count):
//   significant strikes - distance strikes, and power strikes in the clinch
//                         and on the ground, split by target (head/body/leg)
//   total strikes       - significant plus the short, light strikes in the
//                         clinch and on the ground
//   takedowns           - from range or the clinch; an attempt lands only
//                         when it ends in top position on the ground
//   control time        - time on top on the ground, plus time holding a
//                         dominant clinch grip or pinning the opponent on the
//                         fence with a supporting grip. Neutral clinch work
//                         is nobody's control, and only one fighter can be
//                         in control at a time.
//   knockdowns          - a strike that drops the opponent, finishing ones included
//   submission attempts - each submission exchange counts once

import { ROUND_SECONDS } from "./fight.js";
import { controllerOf } from "./clinch.js";

const pair = () => ({ landed: 0, attempted: 0 });

export function emptyStatLine() {
  return {
    sig: pair(), total: pair(), head: pair(), body: pair(), leg: pair(),
    td: pair(), controlSecs: 0, knockdowns: 0, subAttempts: 0, signatures: pair(),
  };
}

function addPair(into, [landed, attempted]) {
  into.landed += landed;
  into.attempted += attempted;
}

function addLine(into, from) {
  for (const k of ["sig", "total", "head", "body", "leg", "td", "signatures"]) {
    into[k].landed += from[k].landed;
    into[k].attempted += from[k].attempted;
  }
  into.controlSecs += from.controlSecs;
  into.knockdowns += from.knockdowns;
  into.subAttempts += from.subAttempts;
}

const SUB_TYPES = new Set(["submission", "sub_defended"]);

function tallyEvent(e, R) {
  const a = e.actor;
  if (e.strikes) {
    for (const side of ["A", "B"]) {
      const s = e.strikes[side];
      const line = R[side];
      for (const t of ["head", "body", "leg"]) {
        addPair(line[t], s[t]);
        addPair(line.sig, s[t]);
        addPair(line.total, s[t]);
      }
      addPair(line.total, s.other);
    }
  }
  const category = e.signature?.category;
  if (e.type === "takedown" || e.type === "clinch_takedown") addPair(R[a].td, [1, 1]);
  if (e.type === "takedown_stuffed" || e.type === "clinch_takedown_stuffed") addPair(R[a].td, [0, 1]);
  if (category === "takedown" || category === "clinch_takedown") addPair(R[a].td, [e.landedSignature ? 1 : 0, 1]);
  if (SUB_TYPES.has(e.type) || category === "top_sub" || category === "bottom_sub") R[a].subAttempts++;
  if (e.type === "knockdown" || e.knockdown) R[a].knockdowns++;
  if (e.type === "signature") addPair(R[a].signatures, [e.landedSignature ? 1 : 0, 1]);
}

// Tally the first `events` events. A round's last stretch of control time
// (from its final exchange to the horn) only counts once `roundsClosed`
// rounds have reached the horn. With no options, the whole fight.
// Returns { total: {A, B}, rounds: [{ round, A, B }] }.
export function tallyStats(result, { events = result.events.length, roundsClosed = Infinity } = {}) {
  const shown = result.events.slice(0, events);
  const rounds = [];
  let R = null;
  let prevT = 0;
  for (let i = 0; i < shown.length; i++) {
    const e = shown[i];
    if (!R || R.round !== e.round) {
      R = { round: e.round, A: emptyStatLine(), B: emptyStatLine() };
      rounds.push(R);
      prevT = 0;
    }
    // Control for the stretch leading up to this exchange.
    const before = controllerOf(e.positionBefore);
    if (before) R[before].controlSecs += e.t - prevT;
    prevT = e.t;
    tallyEvent(e, R);

    const lastOfRound = result.events[e.index + 1]?.round !== e.round;
    const after = controllerOf(e.positionAfter);
    if (lastOfRound && !e.finish && e.round <= roundsClosed && after) R[after].controlSecs += ROUND_SECONDS - e.t;
  }

  const total = { A: emptyStatLine(), B: emptyStatLine() };
  for (const rd of rounds) {
    addLine(total.A, rd.A);
    addLine(total.B, rd.B);
  }
  return { total, rounds };
}

// Landed / attempted as a whole percent, or null when nothing was attempted.
export function accuracy({ landed, attempted }) {
  return attempted > 0 ? Math.round((landed / attempted) * 100) : null;
}
