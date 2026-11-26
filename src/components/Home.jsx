import React from "react";
import { overall } from "../data/fighters.js";
import { WEIGHT_CLASS_BY_ID, rankLabel } from "../world/weightClasses.js";
import { PLAYER_ID, playerIndex } from "../world/career.js";
import { recordText } from "./FighterProfile.jsx";

export default function Home({ career, onCareer, onDivisions, onExhibition }) {
  return (
    <div className="home">
      <div className="home-hero">
        <h1>Build a fighter. Climb a division. Win the belt.</h1>
        <p>Set the game plan, then watch every exchange play out. Strikes, takedowns, scrambles and submissions, scored by three judges.</p>
      </div>
      <div className="mode-grid">
        <button className="mode-card primary" onClick={onCareer}>
          <span className="mono">CAREER · VS CPU</span>
          {career ? (
            <>
              <b>{career.player.name}</b>
              <small>
                {WEIGHT_CLASS_BY_ID[career.weightClass].name} · {rankLabel(playerIndex(career)) === "NR" ? "Unranked" : rankLabel(playerIndex(career)) === "C" ? "Champion" : `Ranked ${rankLabel(playerIndex(career))}`}
                {" · "}{recordText(career.records[PLAYER_ID])} · {overall(career.player)} OVR
              </small>
              <em>Continue career</em>
            </>
          ) : (
            <>
              <b>Start a career</b>
              <small>Create a fighter, pick a weight class and climb from unranked prospect to champion.</small>
              <em>Create fighter</em>
            </>
          )}
        </button>
        <button className="mode-card" onClick={onDivisions}>
          <span className="mono">DIVISIONS</span>
          <b>Rankings</b>
          <small>8 weight classes, from flyweight to heavyweight. Champions, top 15 and prospects.</small>
        </button>
        <button className="mode-card" onClick={onExhibition}>
          <span className="mono">EXHIBITION</span>
          <b>Book any fight</b>
          <small>Any two fighters, any division. Tweak their game plans and watch it play out.</small>
        </button>
        <div className="mode-card disabled" aria-disabled="true">
          <span className="mono">ONLINE · COMING SOON</span>
          <b>Challenge real players</b>
          <small>Send your fighter's game plan to another player. The fight is decided on the server and you both watch the replay.</small>
        </div>
      </div>
    </div>
  );
}
