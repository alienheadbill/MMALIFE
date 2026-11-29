import React from "react";
import { ATTR_LABELS, overall } from "../data/fighters.js";
import { ATTR_KEYS } from "../engine/fight.js";
import { TECHNIQUE_BY_ID } from "../engine/moves.js";
import { WEIGHT_CLASS_BY_ID } from "../world/weightClasses.js";
import { planSummary, sentenceCase } from "../ui/loadouts.js";

export function recordText(r) {
  if (!r) return "0-0";
  return `${r.w}-${r.l}${r.d ? `-${r.d}` : ""}`;
}

// Compact, read-only fighter card used across divisions, career and exhibition.
export default function FighterProfile({ fighter, rankText, side = "neutral", children }) {
  const wc = WEIGHT_CLASS_BY_ID[fighter.weightClass];
  return (
    <section className={`profile corner-${side}`}>
      <div className="profile-top">
        <div>
          <div className="corner-label mono">{wc ? `${wc.name.toUpperCase()} · ${wc.limit} LBS` : ""}{rankText ? ` · ${rankText}` : ""}</div>
          <div className="corner-name">{fighter.name}</div>
          <div className="corner-sub">
            {fighter.nickname ? `“${fighter.nickname}” · ` : ""}{fighter.style}
            {fighter.age ? ` · Age ${fighter.age}` : ""}
          </div>
        </div>
        <div className="profile-stats">
          <div><b>{recordText(fighter.record)}</b><span className="mono">RECORD</span></div>
          <div><b>{overall(fighter)}</b><span className="mono">OVR</span></div>
        </div>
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
        <div className="plan-tags">
          {planSummary(fighter.plan).map((t) => <span key={t}>{t}</span>)}
        </div>
        <ul className="sig-list">
          {fighter.signatures.map((s) => (
            <li key={s.technique}>
              <b>{sentenceCase(TECHNIQUE_BY_ID[s.technique].name)}</b>
              <span className="mono">P{s.power} S{s.speed}</span>
            </li>
          ))}
        </ul>
      </div>
      {children}
    </section>
  );
}
