import React, { useMemo, useState } from "react";
import { estimateOdds } from "../engine/fight.js";
import { decodeSeed } from "../engine/rng.js";
import { WEIGHT_CLASSES, rankLabel } from "../world/weightClasses.js";
import FighterProfile from "./FighterProfile.jsx";

// Exhibition: any fighter vs any fighter, picked by division. Doesn't touch
// the career. Cross-division fights are allowed (superfights), like real
// promotions occasionally book.
function CornerPicker({ side, world, fighter, otherId, isCustom, onPick, onEdit }) {
  const [wc, setWc] = useState(fighter.weightClass);
  const ladder = world.divisions[wc];
  return (
    <div className={`corner-pick corner-${side}`}>
      <div className="corner-label mono">{side === "A" ? "RED CORNER" : "BLUE CORNER"}</div>
      <div className="pick-row">
        <select value={wc} onChange={(e) => { setWc(e.target.value); onPick(world.divisions[e.target.value][0]); }} aria-label={`${side === "A" ? "Red" : "Blue"} corner weight class`}>
          {WEIGHT_CLASSES.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <select value={fighter.id} onChange={(e) => onPick(e.target.value)} aria-label={`${side === "A" ? "Red" : "Blue"} corner fighter`}>
          {ladder.map((id, i) => (
            <option key={id} value={id} disabled={id === otherId}>{rankLabel(i)} · {world.fighters[id].name}</option>
          ))}
        </select>
      </div>
      <FighterProfile fighter={fighter} side={side} rankText={rankLabel(world.divisions[fighter.weightClass].indexOf(fighter.id))}>
        <div className="section-row profile-foot">
          <span className="mono section-title">{isCustom ? "CUSTOM LOADOUT" : "DEFAULT LOADOUT"}</span>
          <button className="link-btn" onClick={onEdit}>Edit loadout</button>
        </div>
      </FighterProfile>
    </div>
  );
}

export default function MatchupSetup({ world, matchup, fighterA, fighterB, customIds, onChange, onEdit, onFight }) {
  const [code, setCode] = useState("");
  const oddsKey = JSON.stringify([fighterA, fighterB, matchup.rounds]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const odds = useMemo(() => estimateOdds(fighterA, fighterB, { rounds: matchup.rounds, samples: 400 }), [oddsKey]);
  const codeSeed = code.trim() ? decodeSeed(code) : null;
  const codeInvalid = code.trim() !== "" && codeSeed === null;
  const superfight = fighterA.weightClass !== fighterB.weightClass;

  return (
    <div className="setup">
      <div className="corners">
        <CornerPicker side="A" world={world} fighter={fighterA} otherId={matchup.b} isCustom={customIds.includes(matchup.a)}
          onPick={(id) => onChange({ ...matchup, a: id })} onEdit={() => onEdit("A")} />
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
            {superfight && <div className="odds-note mono superfight">SUPERFIGHT · DIFFERENT DIVISIONS</div>}
          </div>
        </div>
        <CornerPicker side="B" world={world} fighter={fighterB} otherId={matchup.a} isCustom={customIds.includes(matchup.b)}
          onPick={(id) => onChange({ ...matchup, b: id })} onEdit={() => onEdit("B")} />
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
