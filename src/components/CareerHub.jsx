import React, { useMemo, useState } from "react";
import { estimateOdds, ATTR_KEYS } from "../engine/fight.js";
import { ATTR_LABELS, overall } from "../data/fighters.js";
import { WEIGHT_CLASS_BY_ID, rankLabel, RANKED_COUNT } from "../world/weightClasses.js";
import {
  PLAYER_ID, fighterIn, opponentOptions, playerIndex, trainingCost, ATTR_CAP,
} from "../world/career.js";
import FighterProfile, { recordText } from "./FighterProfile.jsx";
import LoadoutEditor from "./LoadoutEditor.jsx";

function rankText(i) {
  const l = rankLabel(i);
  return l === "C" ? "CHAMPION" : l === "NR" ? "UNRANKED" : `RANKED ${l}`;
}

export default function CareerHub({ career, world, onFight, onTrain, onSaveLoadout, onRetire, onBrowse }) {
  const [editing, setEditing] = useState(false);
  const [confirmRetire, setConfirmRetire] = useState(false);
  const me = fighterIn(career, world, PLAYER_ID);
  const idx = playerIndex(career);
  const wc = WEIGHT_CLASS_BY_ID[career.weightClass];
  const options = useMemo(() => opponentOptions(career, world), [career]);
  const oddsKey = JSON.stringify([career.player, career.fightCount, options]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const odds = useMemo(() => options.map((o) => estimateOdds(me, fighterIn(career, world, o.id), { rounds: o.rounds, samples: 200 })), [oddsKey]);

  if (editing) {
    return (
      <LoadoutEditor
        fighter={me}
        defaults={career.player}
        onCancel={() => setEditing(false)}
        onSave={(l) => { onSaveLoadout(l); setEditing(false); }}
      />
    );
  }

  const lastFight = career.history.at(-1);

  return (
    <div className="hub">
      <div className="hub-head">
        <div>
          <div className="corner-label mono">{wc.name.toUpperCase()} · {rankText(idx)}</div>
          <h1 className="corner-name hub-name">{career.player.name}</h1>
          <div className="corner-sub">
            {career.player.nickname ? `“${career.player.nickname}” · ` : ""}
            <b>{recordText(career.records[PLAYER_ID])}</b> · {overall(me)} OVR · {career.fightCount} pro fights
          </div>
        </div>
        <div className="hub-actions">
          <button onClick={() => setEditing(true)}>Game plan</button>
          <button onClick={onBrowse}>Rankings</button>
        </div>
      </div>

      {lastFight && <LastFightBanner fight={lastFight} career={career} world={world} />}

      <div className="hub-grid">
        <section className="panel">
          <div className="section-row">
            <h3 className="section-title mono">{options[0]?.title ? "TITLE FIGHT" : "NEXT FIGHT · PICK YOUR OPPONENT"}</h3>
          </div>
          <div className="opp-list">
            {options.map((o, i) => {
              const f = fighterIn(career, world, o.id);
              const oi = career.ladder.indexOf(o.id);
              return (
                <div className={`opp-card ${o.title ? "title" : ""}`} key={o.id}>
                  <div className="opp-main">
                    <span className="ladder-rank mono">{rankLabel(oi)}</span>
                    <div>
                      <b>{f.name}</b>
                      <small>{f.style} · {recordText(f.record)} · {overall(f)} OVR{f.tag ? ` · ${f.tag}` : ""}</small>
                    </div>
                  </div>
                  <div className="opp-odds">
                    <div className="odds-bar"><span className="red" style={{ width: `${odds[i].A * 100}%` }} /><span className="blue" style={{ width: `${odds[i].B * 100}%` }} /></div>
                    <span className="mono">{Math.round(odds[i].A * 100)}% to win · {o.rounds} rounds{o.title ? " · FOR THE BELT" : ""}</span>
                  </div>
                  <button className={o.title ? "btn-fight" : "btn-secondary"} onClick={() => onFight(o)}>{o.title ? "Fight for the title" : "Take the fight"}</button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel">
          <div className="section-row">
            <h3 className="section-title mono">TRAINING CAMP</h3>
            <span className="budget mono">{career.trainingPoints} POINTS</span>
          </div>
          <p className="help">Earn points from every fight. Raising an attribute costs 1 point below 80, 2 below 90, and 3 after that.</p>
          <div className="attr-edit">
            {ATTR_KEYS.map((k) => {
              const v = career.player.attrs[k];
              const cost = trainingCost(v);
              return (
                <div className="stepper attr-stepper train" key={k}>
                  <span>{ATTR_LABELS[k]}</span>
                  <span className="attr-bar"><span style={{ width: `${v}%` }} /></span>
                  <span className="mono attr-val">{v}</span>
                  <button onClick={() => onTrain(k)} disabled={v >= ATTR_CAP || career.trainingPoints < cost} aria-label={`Train ${ATTR_LABELS[k]} for ${cost} points`}>
                    +{cost > 1 ? <small>{cost}</small> : null}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel">
          <h3 className="section-title mono">AROUND THE DIVISION</h3>
          {career.news.length === 0 ? <p className="help">Results from the rest of the {wc.name.toLowerCase()} division show up here after your fights.</p> : (
            <ul className="news">
              {career.news.slice(0, 8).map((n, i) => {
                const a = fighterIn(career, world, n.a).name;
                const b = fighterIn(career, world, n.b).name;
                const w = n.winner ? fighterIn(career, world, n.winner).name : null;
                const l = n.winner ? (n.winner === n.a ? b : a) : null;
                return (
                  <li key={i} className={n.title ? "title" : ""}>
                    {n.title && <span className="sig-tag mono">TITLE</span>}
                    {w ? <><b>{w}</b> def. {l}</> : <>{a} and {b} fight to a draw</>}
                    <small className="mono">{methodText(n)}</small>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel">
          <h3 className="section-title mono">TOP OF THE DIVISION</h3>
          <ol className="mini-ladder">
            {career.ladder.slice(0, Math.min(RANKED_COUNT + 1, 8)).map((id, i) => (
              <li key={id} className={id === PLAYER_ID ? "you" : ""}>
                <span className="mono">{rankLabel(i)}</span> {fighterIn(career, world, id).name}
              </li>
            ))}
            {idx >= 8 && <li className="you"><span className="mono">{rankLabel(idx)}</span> {career.player.name}</li>}
          </ol>
          <button className="link-btn" onClick={onBrowse}>Full rankings</button>
        </section>
      </div>

      <details className="hub-profile">
        <summary className="mono">YOUR FIGHTER CARD</summary>
        <FighterProfile fighter={me} rankText={rankText(idx)} side="A" />
      </details>

      <div className="retire">
        {confirmRetire ? (
          <span>
            Retire {career.player.name}? This deletes the career and can't be undone.{" "}
            <button className="link-btn danger" onClick={onRetire}>Yes, retire</button>{" "}
            <button className="link-btn" onClick={() => setConfirmRetire(false)}>Keep fighting</button>
          </span>
        ) : (
          <button className="link-btn danger" onClick={() => setConfirmRetire(true)}>Retire this fighter</button>
        )}
      </div>
    </div>
  );
}

function methodText(n) {
  if (n.method === "Decision") return `${n.decisionType} decision`;
  if (n.method === "Draw") return `${n.decisionType} draw`;
  return `${n.method}${n.technique ? ` (${n.technique})` : ""}, R${n.round} ${n.clock}`;
}

function LastFightBanner({ fight, career, world }) {
  const opp = fighterIn(career, world, fight.opponentId).name;
  const word = fight.outcome === "W" ? "WIN" : fight.outcome === "L" ? "LOSS" : "DRAW";
  const before = rankLabel(fight.rankBefore);
  const after = rankLabel(fight.rankAfterWeek ?? fight.rankAfter);
  return (
    <div className={`last-fight ${fight.outcome}`}>
      <span className="mono">LAST FIGHT · {word}</span>
      <span>
        {fight.outcome === "W" ? "Beat" : fight.outcome === "L" ? "Lost to" : "Drew with"} <b>{opp}</b> by {methodText(fight)}.
        {" "}Ranking {before} → {after}. +{fight.pointsEarned} training points.
        {fight.title && fight.outcome === "W" ? " NEW CHAMPION!" : ""}
      </span>
    </div>
  );
}
