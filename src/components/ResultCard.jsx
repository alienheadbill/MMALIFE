import React from "react";
import { describeResult } from "../engine/commentary.js";
import { encodeSeed } from "../engine/rng.js";
import { formatControl } from "../ui/playback.js";

// Exhibition passes onRematch/onNewMatchup; career passes onContinue instead
// (a career fight is already recorded, so there is no rematch button).
export default function ResultCard({ result, fighterA, fighterB, onReplay, onRematch, onNewMatchup, onContinue, note }) {
  const names = { A: fighterA.name, B: fighterB.name };
  const winner = result.winner;
  const { A, B } = result.stats;
  const rows = [
    ["Sig. strikes", A.sigLanded, B.sigLanded],
    ["Takedowns", `${A.tdLanded}/${A.tdAttempts}`, `${B.tdLanded}/${B.tdAttempts}`],
    ["Sub attempts", A.subAttempts, B.subAttempts],
    ["Knockdowns", A.knockdowns, B.knockdowns],
    ["Signature moves", `${A.signatureLanded}/${A.signatureAttempts}`, `${B.signatureLanded}/${B.signatureAttempts}`],
    ["Control time", formatControl(A.controlSecs), formatControl(B.controlSecs)],
  ];

  return (
    <div className={`result ${winner ? `winner-${winner}` : "draw"}`}>
      <div className="result-eyebrow mono">{result.method === "Draw" ? "DRAW" : "WINNER"}</div>
      <h1 className="result-name">{winner ? names[winner] : `${fighterA.name} vs ${fighterB.name}`}</h1>
      <p className="result-line">{describeResult(result, names)}</p>
      {note && <p className="result-note">{note}</p>}

      {result.scorecards && (
        <div className="scorecards">
          {result.scorecards.map((c, i) => (
            <div className="scorecard" key={i}>
              <span className="mono">JUDGE {i + 1}</span>
              <b className={c.A > c.B ? "red" : ""}>{c.A}</b>
              <span>–</span>
              <b className={c.B > c.A ? "blue" : ""}>{c.B}</b>
            </div>
          ))}
        </div>
      )}

      <div className="stats">
        <div className="stats-head">
          <span className="red">{fighterA.name}</span>
          <span />
          <span className="blue">{fighterB.name}</span>
        </div>
        {rows.map(([label, a, b]) => (
          <div className="stats-row" key={label}>
            <b>{a}</b>
            <span>{label}</span>
            <b>{b}</b>
          </div>
        ))}
      </div>

      <div className="result-actions">
        {onContinue && <button className="btn-fight" onClick={onContinue}>Back to camp</button>}
        {onRematch && <button className="btn-fight" onClick={onRematch}>Rematch</button>}
        <button onClick={onReplay}>Watch again</button>
        {onNewMatchup && <button onClick={onNewMatchup}>New matchup</button>}
      </div>
      <div className="fight-code mono">
        FIGHT CODE <b>{encodeSeed(result.seed)}</b> · same code, fighters and rounds = same fight
      </div>
    </div>
  );
}
