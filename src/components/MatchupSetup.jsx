import React, { useMemo, useState } from "react";
import { FIGHTERS, ATTR_LABELS, overall } from "../data/fighters.js";
import { estimateOdds, ATTR_KEYS } from "../engine/fight.js";
import { signatureGate, signaturePosition, BOTTOM_GATE_DISCOUNT, TECHNIQUE_BY_ID } from "../engine/moves.js";
import { decodeSeed } from "../engine/rng.js";
import { planSummary, sentenceCase } from "../ui/loadouts.js";

const POSITION_SHORT = { standing: "STAND", top: "TOP", bottom: "GUARD" };

function CornerPicker({ side, fighter, otherId, isCustom, onPick, onEdit }) {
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

      <div className="loadout-summary">
        <div className="section-row">
          <span className="section-title mono">GAME PLAN + SIGNATURE MOVES{isCustom ? " · CUSTOM" : ""}</span>
          <button className="link-btn" onClick={onEdit}>Edit loadout</button>
        </div>
        <div className="plan-tags">
          {planSummary(fighter.plan).map((t) => <span key={t}>{t}</span>)}
        </div>
        <ul className="sig-list">
          {fighter.signatures.map((s) => {
            const pos = signaturePosition(s);
            const gate = Math.round((signatureGate(s) - (pos === "bottom" ? BOTTOM_GATE_DISCOUNT : 0)) * 100);
            return (
              <li key={s.technique}>
                <b>{sentenceCase(TECHNIQUE_BY_ID[s.technique].name)}</b>
                <span className="mono">{POSITION_SHORT[pos]} · P{s.power} S{s.speed} · {gate <= 0 ? "ANY" : `${gate}%`}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="roster">
        {FIGHTERS.map((f) => (
          <button
            key={f.id}
            className={`roster-chip ${f.id === fighter.id ? "selected" : ""}`}
            disabled={f.id === otherId}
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

export default function MatchupSetup({ matchup, fighterA, fighterB, customIds, onChange, onEdit, onFight }) {
  const [code, setCode] = useState("");
  // Keyed on content, not identity: resolved fighters are rebuilt every render.
  const oddsKey = JSON.stringify([fighterA, fighterB, matchup.rounds]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const odds = useMemo(() => estimateOdds(fighterA, fighterB, { rounds: matchup.rounds, samples: 400 }), [oddsKey]);
  const codeSeed = code.trim() ? decodeSeed(code) : null;
  const codeInvalid = code.trim() !== "" && codeSeed === null;

  return (
    <div className="setup">
      <div className="corners">
        <CornerPicker
          side="A" fighter={fighterA} otherId={matchup.b} isCustom={customIds.includes(matchup.a)}
          onPick={(id) => onChange({ ...matchup, a: id })} onEdit={() => onEdit("A")}
        />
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
        <CornerPicker
          side="B" fighter={fighterB} otherId={matchup.a} isCustom={customIds.includes(matchup.b)}
          onPick={(id) => onChange({ ...matchup, b: id })} onEdit={() => onEdit("B")}
        />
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
