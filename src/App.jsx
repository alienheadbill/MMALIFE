import React, { useState } from "react";
import { simulateFight } from "./engine/fight.js";
import { randomSeed } from "./engine/rng.js";
import { generateWorld } from "./world/generate.js";
import { rankLabel } from "./world/weightClasses.js";
import {
  startCareer, recordPlayerFight, fighterIn, train, updatePlayerLoadout, PLAYER_ID,
} from "./world/career.js";
import { loadSavedLoadouts, persistLoadouts, resolveFighter } from "./ui/loadouts.js";
import { loadCareer, saveCareer } from "./ui/careerStore.js";
import Home from "./components/Home.jsx";
import CareerCreate from "./components/CareerCreate.jsx";
import CareerHub from "./components/CareerHub.jsx";
import DivisionsBrowser from "./components/DivisionsBrowser.jsx";
import MatchupSetup from "./components/MatchupSetup.jsx";
import LoadoutEditor from "./components/LoadoutEditor.jsx";
import LiveFightViewer from "./components/LiveFightViewer.jsx";
import ResultCard from "./components/ResultCard.jsx";

// The shared world: same seed for every player, so everyone's divisions
// start with the same fighters.
const WORLD = generateWorld();

// Resolve first, animate after: every fight is simulated synchronously the
// moment it starts. Career fights are also recorded and saved before the
// playback begins, so a result can't be re-rolled by refreshing.
export default function App() {
  const [screen, setScreen] = useState("home");
  const [career, setCareer] = useState(() => loadCareer(WORLD));
  const [matchup, setMatchup] = useState({ a: "lw-00", b: "lw-01", rounds: 3 });
  const [loadouts, setLoadouts] = useState(() => loadSavedLoadouts(WORLD));
  const [editing, setEditing] = useState(null); // { side, id }
  const [fight, setFight] = useState(null); // { result, fighterA, fighterB, playKey, mode, note }

  const exA = resolveFighter(matchup.a, loadouts, WORLD);
  const exB = resolveFighter(matchup.b, loadouts, WORLD);

  function updateCareer(next) {
    setCareer(next);
    saveCareer(next);
  }

  function updateLoadouts(next) {
    setLoadouts(next);
    persistLoadouts(next);
  }

  function startExhibition(seed = randomSeed()) {
    const result = simulateFight(exA, exB, { seed, rounds: matchup.rounds });
    setFight({ result, fighterA: exA, fighterB: exB, playKey: Date.now(), mode: "exhibition" });
    setScreen("live");
  }

  function startCareerFight(option) {
    const me = fighterIn(career, WORLD, PLAYER_ID);
    const opp = fighterIn(career, WORLD, option.id);
    const result = simulateFight(me, opp, { seed: randomSeed(), rounds: option.rounds });
    const next = recordPlayerFight(career, WORLD, option, result);
    updateCareer(next);
    const h = next.history.at(-1);
    const note = `Ranking ${rankLabel(h.rankBefore)} → ${rankLabel(h.rankAfterWeek ?? h.rankAfter)} · +${h.pointsEarned} training points`
      + (option.title && h.outcome === "W" ? " · NEW CHAMPION" : "");
    setFight({ result, fighterA: me, fighterB: opp, playKey: Date.now(), mode: "career", note });
    setScreen("live");
  }

  const nav = [
    ["home", "Home"],
    ["career", "Career"],
    ["divisions", "Divisions"],
    ["exhibition", "Exhibition"],
  ];

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => setScreen("home")}>
          MMA<span>LIFE</span>
        </button>
        <nav className="topnav">
          {nav.map(([id, label]) => (
            <button key={id} className={screen === id ? "on" : ""} onClick={() => setScreen(id)}>{label}</button>
          ))}
        </nav>
      </header>

      <main className="main">
        {screen === "home" && (
          <Home career={career} onCareer={() => setScreen("career")} onDivisions={() => setScreen("divisions")} onExhibition={() => setScreen("exhibition")} />
        )}

        {screen === "career" && !career && (
          <CareerCreate
            onCancel={() => setScreen("home")}
            onCreate={(input) => updateCareer(startCareer(WORLD, input, randomSeed()))}
          />
        )}
        {screen === "career" && career && (
          <CareerHub
            career={career}
            world={WORLD}
            onFight={startCareerFight}
            onTrain={(attr) => updateCareer(train(career, attr))}
            onSaveLoadout={(l) => updateCareer(updatePlayerLoadout(career, l))}
            onRetire={() => { updateCareer(null); setScreen("home"); }}
            onBrowse={() => setScreen("divisions")}
          />
        )}

        {screen === "divisions" && <DivisionsBrowser world={WORLD} career={career} />}

        {screen === "exhibition" && (
          <MatchupSetup
            world={WORLD}
            matchup={matchup}
            fighterA={exA}
            fighterB={exB}
            customIds={Object.keys(loadouts)}
            onChange={setMatchup}
            onEdit={(side) => { setEditing({ side, id: side === "A" ? matchup.a : matchup.b }); setScreen("edit"); }}
            onFight={(seed) => startExhibition(seed ?? undefined)}
          />
        )}
        {screen === "edit" && editing && (
          <LoadoutEditor
            key={editing.id}
            side={editing.side}
            fighter={resolveFighter(editing.id, loadouts, WORLD)}
            defaults={WORLD.fighters[editing.id]}
            isCustom={!!loadouts[editing.id]}
            onCancel={() => setScreen("exhibition")}
            onSave={(draft) => { updateLoadouts({ ...loadouts, [editing.id]: draft }); setScreen("exhibition"); }}
            onReset={() => {
              const { [editing.id]: _removed, ...rest } = loadouts;
              updateLoadouts(rest);
              setScreen("exhibition");
            }}
          />
        )}

        {screen === "live" && fight && (
          <LiveFightViewer
            key={fight.playKey}
            result={fight.result}
            fighterA={fight.fighterA}
            fighterB={fight.fighterB}
            onDone={() => setScreen("result")}
          />
        )}
        {screen === "result" && fight && (
          <ResultCard
            result={fight.result}
            fighterA={fight.fighterA}
            fighterB={fight.fighterB}
            note={fight.note}
            onReplay={() => { setFight({ ...fight, playKey: Date.now() }); setScreen("live"); }}
            {...(fight.mode === "career"
              ? { onContinue: () => setScreen("career") }
              : { onRematch: () => startExhibition(), onNewMatchup: () => setScreen("exhibition") })}
          />
        )}
      </main>
    </div>
  );
}
