import React, { useMemo, useState } from "react";
import {
  BASE_TECHNIQUES, CATEGORIES, TECHNIQUE_BY_ID, CLINCH_CONTROL_GATE_DISCOUNT, SIGNATURE_BUDGET, STAT_MIN, STAT_MAX,
  budgetUsed, signatureGate, validateLoadout, BOTTOM_GATE_DISCOUNT,
} from "../engine/moves.js";
import { cloneLoadout, sentenceCase } from "../ui/loadouts.js";

const SLIDERS = [
  { key: "pace", label: "Pace", lo: "Patient", hi: "Relentless", help: "Higher pace wins more exchanges but burns stamina faster." },
  { key: "where", label: "Where", lo: "Stand and strike", hi: "Take it down", help: "Where this fighter tries to put the fight." },
  { key: "risk", label: "Risk", lo: "Safe", hi: "Reckless", help: "Reckless throws more bombs and signature moves, and gets caught more too." },
];

const POSITION_LABEL = { standing: "At range", clinch: "In the clinch", top: "On top", bottom: "Off the back" };

// `defaults` is the loadout "Restore defaults" goes back to (the roster
// default for a CPU fighter, or the last saved loadout for your own fighter).
export default function LoadoutEditor({ fighter, side = "A", defaults, onSave, onReset, onCancel, isCustom, saveLabel = "Save loadout" }) {
  const [draft, setDraft] = useState(() => cloneLoadout(fighter));
  const errors = useMemo(() => validateLoadout(draft), [draft]);
  const used = budgetUsed(draft.signatures);
  const takenTechniques = new Set(draft.signatures.map((s) => s.technique));

  const setPlan = (key, value) => setDraft((d) => ({ ...d, plan: { ...d.plan, [key]: value } }));
  const setSig = (i, patch) => setDraft((d) => ({ ...d, signatures: d.signatures.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const step = (i, stat, delta) => {
    const s = draft.signatures[i];
    const next = Math.max(STAT_MIN, Math.min(STAT_MAX, s[stat] + delta));
    if (delta > 0 && used >= SIGNATURE_BUDGET) return;
    setSig(i, { [stat]: next });
  };

  return (
    <div className={`editor corner-${side}`}>
      <div className="editor-head">
        <div>
          <div className="corner-label mono">LOADOUT</div>
          <h2 className="corner-name">{fighter.name}</h2>
          <div className="corner-sub">{fighter.nickname ? `“${fighter.nickname}” · ` : ""}{fighter.style}</div>
        </div>
        {onCancel && <button className="link-btn" onClick={onCancel}>Back</button>}
      </div>

      <section className="editor-section">
        <h3 className="section-title mono">GAME PLAN</h3>
        {SLIDERS.map((s) => (
          <div className="plan-slider" key={s.key}>
            <div className="plan-slider-top">
              <b>{s.label}</b>
              <span className="mono">{draft.plan[s.key]}</span>
            </div>
            <input
              type="range" min="0" max="100" step="5"
              value={draft.plan[s.key]}
              onChange={(e) => setPlan(s.key, Number(e.target.value))}
              aria-label={s.label}
            />
            <div className="plan-slider-ends"><span>{s.lo}</span><span>{s.hi}</span></div>
            <p className="help">{s.help}</p>
          </div>
        ))}
      </section>

      <section className="editor-section">
        <div className="section-row">
          <h3 className="section-title mono">SIGNATURE MOVES</h3>
          <span className={`budget mono ${used > SIGNATURE_BUDGET ? "over" : ""}`}>
            {used} / {SIGNATURE_BUDGET} POINTS
          </span>
        </div>
        <p className="help">
          A fighter's four go-to techniques. They come out once the fighter has enough momentum, and every attempt spends
          some. More power and speed makes the technique more dangerous, but it needs more momentum to set up.
        </p>

        <div className="sig-grid">
          {draft.signatures.map((sig, i) => {
            const tech = TECHNIQUE_BY_ID[sig.technique];
            const position = CATEGORIES[tech.category].position;
            const gate = Math.round((signatureGate(sig) - (position === "bottom" ? BOTTOM_GATE_DISCOUNT : 0)) * 100);
            return (
              <div className="sig-card" key={i}>
                <div className="sig-title">{sentenceCase(tech.name)}</div>
                <select value={sig.technique} onChange={(e) => setSig(i, { technique: e.target.value })} aria-label={`Signature ${i + 1} technique`}>
                  {Object.entries(CATEGORIES).map(([cat, c]) => (
                    <optgroup key={cat} label={c.label}>
                      {BASE_TECHNIQUES.filter((t) => t.category === cat).map((t) => (
                        <option key={t.id} value={t.id} disabled={t.id !== sig.technique && takenTechniques.has(t.id)}>
                          {sentenceCase(t.name)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className="sig-stats">
                  {["power", "speed"].map((stat) => (
                    <div className="stepper" key={stat}>
                      <span className="mono">{stat.toUpperCase()}</span>
                      <button onClick={() => step(i, stat, -1)} disabled={sig[stat] <= STAT_MIN} aria-label={`Lower ${stat}`}>−</button>
                      <span className="pips">
                        {Array.from({ length: STAT_MAX }, (_, k) => <i key={k} className={k < sig[stat] ? "on" : ""} />)}
                      </span>
                      <button onClick={() => step(i, stat, 1)} disabled={sig[stat] >= STAT_MAX || used >= SIGNATURE_BUDGET} aria-label={`Raise ${stat}`}>+</button>
                    </div>
                  ))}
                </div>
                <div className="sig-meta mono">
                  <span>{POSITION_LABEL[position]}</span>
                  <span>
                    {gate <= 0 ? "Usable even when behind" : `Needs ${gate}% momentum`}
                    {position === "clinch" ? ` (${Math.max(0, gate - Math.round(CLINCH_CONTROL_GATE_DISCOUNT * 100))}% with clinch control)` : ""}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {errors.length > 0 && (
        <ul className="errors">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      <div className="editor-actions">
        <button className="btn-fight" disabled={errors.length > 0} onClick={() => onSave(draft)}>{saveLabel}</button>
        {defaults && <button onClick={() => setDraft(cloneLoadout(defaults))}>Restore defaults</button>}
        {isCustom && <button onClick={onReset}>Reset and close</button>}
      </div>
    </div>
  );
}
