import React, { useEffect, useMemo, useState } from "react";
import { describeEvent } from "../engine/commentary.js";
import { tallyStats } from "../engine/stats.js";
import { buildTimeline, stepDurationMs, latestEventAt, healthPct, staminaPct, statsProgressAt } from "../ui/playback.js";
import Octagon from "./Octagon.jsx";
import StatSheet from "./StatSheet.jsx";
import { sentenceCase } from "../ui/loadouts.js";

// Plays back an ALREADY-FINISHED fight. Everything here is read off the
// result's events; nothing is simulated or re-rolled.
export default function LiveFightViewer({ result, fighterA, fighterB, onDone }) {
  const steps = useMemo(() => buildTimeline(result), [result]);
  const names = useMemo(() => ({ A: fighterA.name, B: fighterB.name }), [fighterA, fighterB]);
  const [index, setIndex] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [tab, setTab] = useState("feed");

  const step = steps[index];

  useEffect(() => {
    if (paused) return undefined;
    if (step.kind === "final") {
      const t = setTimeout(onDone, 900);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setIndex((i) => Math.min(i + 1, steps.length - 1)), stepDurationMs(step) / speed);
    return () => clearTimeout(t);
  }, [index, speed, paused, step, steps.length, onDone]);

  const ev = latestEventAt(steps, index);
  const momentum = ev ? ev.momentum : 0;
  const snap = ev ? ev.snapshot : { A: { damage: 0, fatigue: 0 }, B: { damage: 0, fatigue: 0 } };
  // Between rounds everyone is back in their corner: no clinch or ground
  // position carries over the horn.
  const betweenRounds = step.kind === "round_start" || step.kind === "round_end";
  const position = ev && !betweenRounds ? ev.positionAfter : { type: "standing", top: null };
  const anchor = clinchAnchor(result.events, ev);
  const round = step.kind === "final" ? (result.finish?.round ?? result.totalRounds) : step.round;
  const clock = step.kind === "round_start" ? "0:00" : step.kind === "round_end" ? "5:00" : ev?.clock ?? "0:00";
  const fx = step.kind === "event" ? effectFor(step.event) : "";

  const feed = useMemo(() => {
    const lines = [];
    for (let i = 0; i <= index && i < steps.length; i++) {
      const s = steps[i];
      if (s.kind === "event") {
        const e = s.event;
        lines.push({
          key: `e${e.index}`, round: s.round, clock: e.clock, text: describeEvent(e, names), side: e.actor,
          big: e.finish || e.type === "knockdown" || e.type === "big_shot" || e.knockdown,
          signature: e.type === "signature" ? e.signature.name : null,
        });
      }
      if (s.kind === "round_start") lines.push({ key: `rs${s.round}`, divider: true, text: `ROUND ${s.round}` });
    }
    return lines.reverse().slice(0, 9);
  }, [index, steps, names]);

  // Live stats: a tally of only the exchanges shown so far (see statsProgressAt).
  const liveStats = useMemo(
    () => (tab === "stats" ? tallyStats(result, statsProgressAt(steps, index)) : null),
    [tab, result, steps, index],
  );

  // Center-anchored tug of war: red (A) grows left, blue (B) grows right.
  const fillWidth = Math.abs(momentum) * 50;
  const fillLeft = momentum >= 0 ? 50 - fillWidth : 50;

  return (
    <div className={`live ${fx}`}>
      <div className="live-head">
        <FighterStatus side="A" fighter={fighterA} snap={snap.A} />
        <div className="live-clock">
          <div className="mono live-round">ROUND {round} / {result.totalRounds}</div>
          <div className="live-time mono">{clock}</div>
          <div className="round-pips">
            {Array.from({ length: result.totalRounds }, (_, i) => (
              <span key={i} className={i + 1 < round ? "done" : i + 1 === round ? "now" : ""} />
            ))}
          </div>
        </div>
        <FighterStatus side="B" fighter={fighterB} snap={snap.B} />
      </div>

      <div className="momentum">
        <div className="momentum-labels mono">
          <span className={`red ${momentum > 0.3 ? "lead" : ""}`}>◀ RED</span>
          <span>MOMENTUM</span>
          <span className={`blue ${momentum < -0.3 ? "lead" : ""}`}>BLUE ▶</span>
        </div>
        <div className="momentum-track">
          <div className={`momentum-fill ${momentum >= 0 ? "red" : "blue"} ${ev?.flipped ? "flip" : ""}`} style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }} />
          <div className="momentum-center" />
        </div>
      </div>

      <div className="live-body">
        <Octagon position={position} fx={fx} names={names} anchor={anchor} />
        <div className="live-side">
          <div className="segmented small live-tabs" role="group" aria-label="Show">
            <button className={tab === "feed" ? "on" : ""} aria-pressed={tab === "feed"} onClick={() => setTab("feed")}>Play-by-play</button>
            <button className={tab === "stats" ? "on" : ""} aria-pressed={tab === "stats"} onClick={() => setTab("stats")}>Stats</button>
          </div>
          {tab === "stats" ? (
            <StatSheet stats={liveStats} names={names} live compact status={`R${round} ${clock}`} />
          ) : (
            <ol className="feed" aria-live="polite">
              {feed.map((l) => l.divider ? (
                <li key={l.key} className="feed-divider mono">{l.text}</li>
              ) : (
                <li key={l.key} className={`feed-line side-${l.side} ${l.big ? "big" : ""} ${l.signature ? "signature" : ""}`}>
                  <span className="mono feed-clock">{l.clock}</span>
                  <span>
                    {l.signature && <span className="sig-tag mono">SIGNATURE</span>}
                    {l.text}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {step.kind === "event" && step.event.type === "signature" && (
        <div className={`sig-banner side-${step.event.actor} ${step.event.landedSignature ? "landed" : "missed"}`} key={step.event.index}>
          <span className="mono">{step.event.actor === "A" ? fighterA.name : fighterB.name}</span>
          <b>{sentenceCase(step.event.signature.name)}</b>
          <span className="mono">{signatureOutcome(step.event)}</span>
        </div>
      )}

      {step.kind === "round_end" && !result.finish && (
        <div className="round-banner mono">END OF ROUND {step.round}</div>
      )}

      <div className="live-controls">
        <button onClick={() => setPaused((p) => !p)}>{paused ? "Play" : "Pause"}</button>
        <div className="segmented small">
          {[1, 2, 4].map((s) => (
            <button key={s} className={speed === s ? "on" : ""} onClick={() => setSpeed(s)}>{s}x</button>
          ))}
        </div>
        <button onClick={onDone}>Skip to result</button>
      </div>
    </div>
  );
}

const MISSED_LABEL = {
  strike: "COUNTERED", takedown: "STUFFED", clinch_strike: "BLOCKED", clinch_takedown: "DEFENDED",
  ground_strike: "ESCAPED", top_sub: "ESCAPED", bottom_sub: "ESCAPED",
};

// The index of the exchange where the current clinch began, so the octagon
// keeps a clinch in one spot on the cage for as long as it lasts.
function clinchAnchor(events, ev) {
  if (!ev || ev.positionAfter.type !== "clinch") return 0;
  let i = ev.index;
  while (i > 0 && events[i - 1].round === ev.round && events[i - 1].positionAfter.type === "clinch") i--;
  return i;
}

function signatureOutcome(e) {
  if (e.finish) return e.signature.category.endsWith("_sub") ? "TAP!" : "FINISH!";
  if (e.knockdown) return "KNOCKDOWN!";
  return e.landedSignature ? "LANDS" : MISSED_LABEL[e.signature.category];
}

function effectFor(e) {
  if (e.finish) return "fx-finish";
  if (e.type === "knockdown" || e.knockdown) return "fx-knockdown";
  if (e.type === "signature") return e.landedSignature ? "fx-big fx-signature" : "fx-signature";
  if (e.type === "big_shot") return "fx-big";
  return "";
}

function FighterStatus({ side, fighter, snap }) {
  const hp = healthPct(snap.damage);
  const st = staminaPct(snap.fatigue);
  return (
    <div className={`status status-${side}`}>
      <div className="status-name">{fighter.name}</div>
      <div className="status-nick">{fighter.nickname ? `“${fighter.nickname}”` : " "}</div>
      <Meter label="HEALTH" pct={hp} kind={hp < 35 ? "danger" : "health"} side={side} />
      <Meter label="STAMINA" pct={st} kind="stamina" side={side} />
    </div>
  );
}

function Meter({ label, pct, kind, side }) {
  return (
    <div className={`meter meter-${kind} meter-${side}`}>
      <span className="meter-label mono">{label}</span>
      <span className="meter-track"><span className="meter-fill" style={{ width: `${pct}%` }} /></span>
    </div>
  );
}
