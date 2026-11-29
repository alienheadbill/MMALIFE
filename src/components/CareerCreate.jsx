import React, { useMemo, useState } from "react";
import { WEIGHT_CLASSES, WEIGHT_CLASS_BY_ID } from "../world/weightClasses.js";
import { ATTR_LABELS } from "../data/fighters.js";
import { ATTR_KEYS } from "../engine/fight.js";
import { DEFAULT_PLAN } from "../engine/moves.js";
import { creationBaseline, validateCreation, CREATE_POINTS, CREATE_CAP } from "../world/career.js";
import LoadoutEditor from "./LoadoutEditor.jsx";

const STARTER_SIGNATURES = [
  { technique: "overhand", power: 3, speed: 2 },
  { technique: "double_leg", power: 2, speed: 3 },
  { technique: "calf_kick", power: 3, speed: 2 },
  { technique: "rnc", power: 3, speed: 2 },
];

// Three steps: who you are and where you fight, your attributes, your loadout.
export default function CareerCreate({ onCreate, onCancel }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [nickname, setNickname] = useState("");
  const [weightClass, setWeightClass] = useState("LW");
  const [attrs, setAttrs] = useState(() => creationBaseline("LW"));
  const base = useMemo(() => creationBaseline(weightClass), [weightClass]);
  const spent = ATTR_KEYS.reduce((s, k) => s + attrs[k] - base[k], 0);
  const left = CREATE_POINTS - spent;

  const identityErrors = validateCreation({ name, nickname, weightClass, attrs, plan: DEFAULT_PLAN, signatures: STARTER_SIGNATURES })
    .filter((e) => /name|Nickname|weight class/i.test(e));

  function pickClass(id) {
    setWeightClass(id);
    setAttrs(creationBaseline(id)); // points reset: tendencies differ by class
  }
  function bump(k, d) {
    // Functional update: rapid clicks must each count, not reuse a stale value.
    setAttrs((cur) => {
      const v = cur[k] + d;
      const curLeft = CREATE_POINTS - ATTR_KEYS.reduce((s, key) => s + cur[key] - base[key], 0);
      if (v < base[k] || v > Math.max(CREATE_CAP, base[k]) || (d > 0 && curLeft <= 0)) return cur;
      return { ...cur, [k]: v };
    });
  }

  const draftFighter = {
    id: "player", name: name.trim() || "Your fighter", nickname: nickname.trim() || null, style: "Your fighter",
    weightClass, attrs, plan: { ...DEFAULT_PLAN }, signatures: STARTER_SIGNATURES,
  };

  return (
    <div className="create">
      <div className="steps mono">
        {["FIGHTER", "ATTRIBUTES", "GAME PLAN"].map((s, i) => (
          <span key={s} className={i === step ? "on" : i < step ? "done" : ""}>{i + 1}. {s}</span>
        ))}
      </div>

      {step === 0 && (
        <div className="panel">
          <h2 className="corner-name">Create your fighter</h2>
          <div className="form-grid">
            <label>
              <span className="mono">FULL NAME</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First Last" maxLength={30} autoFocus />
            </label>
            <label>
              <span className="mono">NICKNAME (OPTIONAL)</span>
              <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={20} />
            </label>
          </div>
          <div className="section-title mono">WEIGHT CLASS</div>
          <div className="class-grid">
            {WEIGHT_CLASSES.map((w) => (
              <button key={w.id} className={w.id === weightClass ? "on" : ""} onClick={() => pickClass(w.id)}>
                <b>{w.name}</b>
                <span className="mono">{w.limit} LBS</span>
              </button>
            ))}
          </div>
          <p className="help">{classBlurb(weightClass)}</p>
          {identityErrors.length > 0 && name.trim() !== "" && <ul className="errors">{identityErrors.map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="editor-actions">
            <button className="btn-fight" disabled={identityErrors.length > 0} onClick={() => setStep(1)}>Next</button>
            <button onClick={onCancel}>Cancel</button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="panel">
          <div className="section-row">
            <h2 className="corner-name">Attributes</h2>
            <span className={`budget mono ${left < 0 ? "over" : ""}`}>{left} POINTS LEFT</span>
          </div>
          <p className="help">
            You start as a prospect. Spend {CREATE_POINTS} points (max {CREATE_CAP} in any attribute). You'll earn more through
            training after every fight.
          </p>
          <div className="attr-edit">
            {ATTR_KEYS.map((k) => (
              <div className="stepper attr-stepper" key={k}>
                <span>{ATTR_LABELS[k]}</span>
                <button onClick={() => bump(k, -1)} disabled={attrs[k] <= base[k]} aria-label={`Lower ${ATTR_LABELS[k]}`}>−</button>
                <span className="attr-bar"><span style={{ width: `${attrs[k]}%` }} /></span>
                <button onClick={() => bump(k, 1)} disabled={left <= 0 || attrs[k] >= Math.max(CREATE_CAP, base[k])} aria-label={`Raise ${ATTR_LABELS[k]}`}>+</button>
                <span className="mono attr-val">{attrs[k]}</span>
              </div>
            ))}
          </div>
          <div className="editor-actions">
            <button className="btn-fight" onClick={() => setStep(2)}>Next</button>
            <button onClick={() => setStep(0)}>Back</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <LoadoutEditor
          fighter={draftFighter}
          defaults={draftFighter}
          saveLabel="Start career"
          onCancel={() => setStep(1)}
          onSave={(loadout) => onCreate({ name, nickname, weightClass, attrs, ...loadout })}
        />
      )}
    </div>
  );
}

function classBlurb(id) {
  const wc = WEIGHT_CLASS_BY_ID[id];
  const notes = {
    FLY: "The fastest division. Deep gas tanks, lots of scrambles, fewer knockouts.",
    BW: "Fast and technical, with a little more pop than flyweight.",
    FW: "Speed and power start to balance out.",
    LW: "The deepest division in the sport. No real tendencies either way.",
    WW: "Slightly more power, slightly less cardio.",
    MW: "Power starts to take over. Fights end faster.",
    LHW: "Big hitters. One clean shot can end it.",
    HW: "Most knockouts in the sport, and the hardest to make five rounds.",
  };
  return `${wc.name} (${wc.limit} lbs): ${notes[id]}`;
}
