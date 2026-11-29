// Turns a finished fight result into a timed playback script for the live
// viewer. Presentation only: no randomness, never imported by the engine.

export const MAX_FATIGUE = 0.6;

export function buildTimeline(result) {
  const steps = [];
  let round = 0;
  for (const event of result.events) {
    if (event.round !== round) {
      if (round > 0) steps.push({ kind: "round_end", round });
      round = event.round;
      steps.push({ kind: "round_start", round });
    }
    steps.push({ kind: "event", round, event });
  }
  if (!result.finish && round > 0) steps.push({ kind: "round_end", round });
  steps.push({ kind: "final" });
  return steps;
}

// Base pacing at 1x. Big moments get more room to land.
export function stepDurationMs(step) {
  if (step.kind === "round_start") return 1300;
  if (step.kind === "round_end") return 1500;
  if (step.kind === "final") return 0;
  const e = step.event;
  if (e.finish) return 2800;
  if (e.type === "knockdown" || e.knockdown) return 1900;
  if (e.type === "signature") return 1700;
  if (e.type === "big_shot") return 1400;
  if (e.type === "submission" || e.type === "sub_defended") return 1300;
  if (e.type === "takedown" || e.type === "clinch_takedown") return 1100;
  if (e.type === "referee_break" || e.type === "cage_reversal" || e.type === "clinch_takedown_stuffed") return 1100;
  return 850;
}

// The latest engine event at or before a step, which drives every meter.
export function latestEventAt(steps, index) {
  for (let i = Math.min(index, steps.length - 1); i >= 0; i--) {
    if (steps[i].kind === "event") return steps[i].event;
  }
  return null;
}

export function healthPct(damage) {
  return Math.max(0, Math.min(100, 100 - damage));
}

export function staminaPct(fatigue) {
  return Math.max(0, Math.min(100, Math.round((1 - fatigue / MAX_FATIGUE) * 100)));
}

export function formatControl(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// How much of the stat sheet playback has revealed at a step: the events
// shown so far, and the last round that reached the horn. Pass straight to
// tallyStats(result, ...). Pausing or changing speed only changes when
// steps happen, never what a step reveals.
export function statsProgressAt(steps, index) {
  let events = 0;
  let roundsClosed = 0;
  for (let i = 0; i <= Math.min(index, steps.length - 1); i++) {
    if (steps[i].kind === "event") events++;
    else if (steps[i].kind === "round_end") roundsClosed = steps[i].round;
  }
  return { events, roundsClosed };
}
