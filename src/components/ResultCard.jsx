import React from "react";
import { describeResult } from "../engine/commentary.js";
import { encodeSeed } from "../engine/rng.js";
import StatSheet from "./StatSheet.jsx";

// Exhibition passes onRematch/onNewMatchup; career passes onContinue instead
// (a career fight is already recorded, so there is no rematch button).
export default function ResultCard({ result, fighterA, fighterB, onReplay, onRematch, onNewMatchup, onContinue, note }) {
  const names = { A: fighterA.name, B: fighterB.name };
  const winner = result.winner;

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

      <StatSheet stats={result.stats} names={names} />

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
