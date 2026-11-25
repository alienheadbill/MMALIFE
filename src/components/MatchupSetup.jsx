import React, { useMemo, useState } from "react";
import { FIGHTERS, FIGHTER_BY_ID, ATTR_LABELS, overall } from "../data/fighters.js";
import { estimateOdds, ATTR_KEYS } from "../engine/fight.js";
import { decodeSeed } from "../engine/rng.js";

function CornerPicker({ side, value, otherValue, onPick }) {
  const fighter = FIGHTER_BY_ID[value];
  return (
    <section className={`corner corner-${side}`}>
      <div className="corner-label mono">{side === "A" ? "RED CORNER" : "BLUE CORNER"}</div>
      <div className="corner-name">{fighter.name}</div>
      <div className="corner-sub">
        “{fighter.nickname}” · {fighter.style} · <b>{overall(fighter)}</b> OVR
      </div>

      <div className="attr-list">
        {ATTR_KEYS.map((k) => (
          <div className="attr-row" key={k}>
            <span className="attr-name">{ATTR_LABELS[k]}</span>
            <span className="attr-bar"><span style={{ width: `${fighter.attrs[k]}%` }} /></span>
            <span className="attr-val mono">{fighter.attrs[k]}</span>
          </div>
        ))}
      </div>

      <div className="roster">
        {FIGHTERS.map((f) => (
          <button
            key={f.id}
            className={`roster-chip ${f.id === value ? "selected" : ""}`}
            disabled={f.id === otherValue}
            onClick={() => onPick(f.id)}
          >
            <span>{f.name.split(" ").at(-1)}</span>
            <small>{f.style}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function MatchupSetup({ matchup, onChange, onFight }) {
  const [code, setCode] = useState("");
  const a = FIGHTER_BY_ID[matchup.a];
  const b = FIGHTER_BY_ID[matchup.b];
  const odds = useMemo(() => estimateOdds(a, b, { rounds: matchup.rounds, samples: 400 }), [a, b, matchup.rounds]);
  const codeSeed = code.trim() ? decodeSeed(code) : null;
  const codeInvalid = code.trim() !== "" && codeSeed === null;

  return (
    <div className="setup">
      <div className="corners">
        <CornerPicker side="A" value={matchup.a} otherValue={matchup.b} onPick={(id) => onChange({ ...matchup, a: id })} />
        <div className="versus">
          <div className="versus-mark">VS</div>
          <div className="odds">
            <div className="odds-row">
              <b className="red">{Math.round(odds.A * 100)}%</b>
              <span className="mono">WIN ODDS</span>
              <b className="blue">{Math.round(odds.B * 100)}%</b>
            </div>
            <div className="odds-bar">
              <span className="red" style={{ width: `${odds.A * 100}%` }} />
              <span className="blue" style={{ width: `${odds.B * 100}%` }} />
            </div>
            <div className="odds-note">{Math.round(odds.finishRate * 100)}% chance it doesn't go the distance</div>
          </div>
        </div>
        <CornerPicker side="B" value={matchup.b} otherValue={matchup.a} onPick={(id) => onChange({ ...matchup, b: id })} />
      </div>

      <div className="fight-controls">
        <div className="segmented" role="group" aria-label="Rounds">
          {[3, 5].map((n) => (
            <button key={n} className={matchup.rounds === n ? "on" : ""} onClick={() => onChange({ ...matchup, rounds: n })}>
              {n} rounds
            </button>
          ))}
        </div>
        <label className={`code-input ${codeInvalid ? "invalid" : ""}`}>
          <span className="mono">FIGHT CODE</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="optional" maxLength={8} />
        </label>
        <button className="btn-fight" disabled={codeInvalid} onClick={() => onFight(codeSeed)}>
          FIGHT
        </button>
      </div>
    </div>
  );
}
