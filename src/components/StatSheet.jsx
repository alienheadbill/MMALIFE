import React, { useState } from "react";
import { accuracy } from "../engine/stats.js";
import { formatControl } from "../ui/playback.js";

// Broadcast-style stat comparison: red corner on the left, blue on the
// right, the category in the middle. Read-only: it shows a stat sheet from
// tallyStats() and never touches the fight.
//
// Bars show the value printed next to them: landed counts (not accuracy) for
// landed/attempted rows, the percentage itself for accuracy rows.
const ROWS = [
  { label: "Significant strikes", kind: "pair", key: "sig" },
  { label: "Sig. strike accuracy", kind: "acc", key: "sig" },
  { label: "Total strikes", kind: "pair", key: "total" },
  { label: "Total strike accuracy", kind: "acc", key: "total" },
  { label: "Head", kind: "pair", key: "head", sub: true },
  { label: "Body", kind: "pair", key: "body", sub: true },
  { label: "Leg", kind: "pair", key: "leg", sub: true },
  { label: "Takedowns", kind: "pair", key: "td" },
  { label: "Takedown accuracy", kind: "acc", key: "td" },
  { label: "Control time", kind: "time", key: "controlSecs" },
  { label: "Knockdowns", kind: "count", key: "knockdowns" },
  { label: "Submission attempts", kind: "count", key: "subAttempts" },
  { label: "Signature techniques", kind: "pair", key: "signatures" },
];

function cell(row, line) {
  const v = line[row.key];
  if (row.kind === "pair") return { text: `${v.landed}/${v.attempted}`, value: v.landed };
  if (row.kind === "acc") {
    const pct = accuracy(v);
    return { text: pct === null ? "–" : `${pct}%`, value: pct ?? 0, absolute: true };
  }
  if (row.kind === "time") return { text: formatControl(v), value: v };
  return { text: String(v), value: v };
}

function width(c, other) {
  if (c.absolute) return c.value;
  const max = Math.max(c.value, other.value);
  return max > 0 ? (c.value / max) * 100 : 0;
}

export default function StatSheet({ stats, names, live = false, status, compact = false }) {
  const [view, setView] = useState("fight");
  const roundLine = stats.rounds.find((rd) => rd.round === view);
  const shown = roundLine ?? stats.total;
  const current = roundLine ? view : "fight";

  return (
    <section className={`statsheet ${compact ? "compact" : ""}`} aria-label="Fight statistics">
      <div className="ss-head">
        <div className="ss-name red">
          <span className="mono">RED CORNER</span>
          <b>{names.A}</b>
        </div>
        <div className={`ss-status mono ${live ? "live" : "final"}`}>
          {live ? <><i aria-hidden="true" />LIVE</> : "FINAL"}
          {status && <small>{status}</small>}
        </div>
        <div className="ss-name blue">
          <span className="mono">BLUE CORNER</span>
          <b>{names.B}</b>
        </div>
      </div>

      <div className="ss-rounds segmented small" role="group" aria-label="Show stats for">
        <button className={current === "fight" ? "on" : ""} aria-pressed={current === "fight"} onClick={() => setView("fight")}>
          {live ? "So far" : "Full fight"}
        </button>
        {stats.rounds.map((rd) => (
          <button key={rd.round} className={current === rd.round ? "on" : ""} aria-pressed={current === rd.round} onClick={() => setView(rd.round)}>
            R{rd.round}
          </button>
        ))}
      </div>

      <div className="ss-rows">
        {ROWS.map((row) => {
          const a = cell(row, shown.A);
          const b = cell(row, shown.B);
          return (
            <div className={`ss-row ${row.sub ? "sub" : ""}`} key={row.label}>
              <span className="ss-val a">{a.text}</span>
              <span className="ss-bar a"><i style={{ width: `${width(a, b)}%` }} /></span>
              <span className="ss-label mono">{row.label}</span>
              <span className="ss-bar b"><i style={{ width: `${width(b, a)}%` }} /></span>
              <span className="ss-val b">{b.text}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
