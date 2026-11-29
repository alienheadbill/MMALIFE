import React, { useState } from "react";
import { WEIGHT_CLASSES, RANKED_COUNT, rankLabel } from "../world/weightClasses.js";
import { overall } from "../data/fighters.js";
import { PLAYER_ID, fighterIn } from "../world/career.js";
import FighterProfile, { recordText } from "./FighterProfile.jsx";

// Rankings for every weight class. The player's own division shows the live
// career ladder (with the player in it); the rest show the shared world.
export default function DivisionsBrowser({ world, career, initialClass }) {
  const [wc, setWc] = useState(initialClass ?? career?.weightClass ?? "LW");
  const live = career && career.weightClass === wc;
  const ladder = live ? career.ladder : world.divisions[wc];
  const fighterOf = (id) => (live ? fighterIn(career, world, id) : world.fighters[id]);
  const [selected, setSelected] = useState(null);
  const selId = selected && ladder.includes(selected) ? selected : ladder[0];
  const sel = fighterOf(selId);

  return (
    <div className="divisions">
      <div className="class-tabs" role="tablist">
        {WEIGHT_CLASSES.map((w) => (
          <button key={w.id} role="tab" aria-selected={w.id === wc} className={w.id === wc ? "on" : ""} onClick={() => { setWc(w.id); setSelected(null); }}>
            {w.name}
            <small className="mono">{w.limit}</small>
          </button>
        ))}
      </div>

      <div className="divisions-body">
        <ol className="ladder">
          {ladder.map((id, i) => {
            const f = fighterOf(id);
            return (
              <React.Fragment key={id}>
                {i === RANKED_COUNT + 1 && <li className="ladder-divider mono">UNRANKED</li>}
                <li>
                  <button className={`ladder-row ${id === selId ? "on" : ""} ${id === PLAYER_ID ? "you" : ""} ${i === 0 ? "champ" : ""}`} onClick={() => setSelected(id)}>
                    <span className="ladder-rank mono">{rankLabel(i)}</span>
                    <span className="ladder-name">
                      {f.name}
                      {id === PLAYER_ID && <em className="mono"> YOU</em>}
                      <small>{f.style}{f.tag ? ` · ${f.tag}` : ""}</small>
                    </span>
                    <span className="ladder-rec mono">{recordText(f.record)}</span>
                    <span className="ladder-ovr mono">{overall(f)}</span>
                  </button>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
        <div className="divisions-profile">
          <FighterProfile fighter={sel} rankText={rankLabel(ladder.indexOf(selId)) === "C" ? "CHAMPION" : rankLabel(ladder.indexOf(selId))} />
        </div>
      </div>
    </div>
  );
}
