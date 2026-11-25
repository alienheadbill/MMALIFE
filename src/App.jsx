import React, { useState } from "react";
import { simulateFight } from "./engine/fight.js";
import { randomSeed } from "./engine/rng.js";
import { loadSavedLoadouts, persistLoadouts, resolveFighter } from "./ui/loadouts.js";
import MatchupSetup from "./components/MatchupSetup.jsx";
import LoadoutEditor from "./components/LoadoutEditor.jsx";
import LiveFightViewer from "./components/LiveFightViewer.jsx";
import ResultCard from "./components/ResultCard.jsx";

// Resolve first, animate after: the whole fight is simulated synchronously
// the moment FIGHT is pressed. The viewer only reveals that finished result.
export default function App() {
  const [matchup, setMatchup] = useState({ a: "varga", b: "brannock", rounds: 3 });
  const [loadouts, setLoadouts] = useState(loadSavedLoadouts);
  const [fight, setFight] = useState(null); // { result, fighterA, fighterB, playKey }
  const [screen, setScreen] = useState("setup");
  const [editing, setEditing] = useState(null); // { side, id }

  const fighterA = resolveFighter(matchup.a, loadouts);
  const fighterB = resolveFighter(matchup.b, loadouts);

  function updateLoadouts(next) {
    setLoadouts(next);
    persistLoadouts(next);
  }

  function startFight(seed = randomSeed()) {
    // Snapshot the fighters as they were at the bell, so editing a loadout
    // later can't change a fight that already happened.
    const result = simulateFight(fighterA, fighterB, { seed, rounds: matchup.rounds });
    setFight({ result, fighterA, fighterB, playKey: Date.now() });
    setScreen("live");
  }

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => setScreen("setup")}>
          MMA<span>LIFE</span>
        </button>
        <span className="topbar-tag mono">FIGHT SIM · V0.2</span>
      </header>

      <main className="main">
        {screen === "setup" && (
          <MatchupSetup
            matchup={matchup}
            fighterA={fighterA}
            fighterB={fighterB}
            customIds={Object.keys(loadouts)}
            onChange={setMatchup}
            onEdit={(side) => { setEditing({ side, id: side === "A" ? matchup.a : matchup.b }); setScreen("edit"); }}
            onFight={(seed) => startFight(seed ?? undefined)}
          />
        )}
        {screen === "edit" && editing && (
          <LoadoutEditor
            key={editing.id}
            side={editing.side}
            fighter={resolveFighter(editing.id, loadouts)}
            isCustom={!!loadouts[editing.id]}
            onCancel={() => setScreen("setup")}
            onSave={(draft) => {
              updateLoadouts({ ...loadouts, [editing.id]: draft });
              setScreen("setup");
            }}
            onReset={() => {
              const { [editing.id]: _removed, ...rest } = loadouts;
              updateLoadouts(rest);
              setScreen("setup");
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
            onReplay={() => { setFight({ ...fight, playKey: Date.now() }); setScreen("live"); }}
            onRematch={() => startFight()}
            onNewMatchup={() => setScreen("setup")}
          />
        )}
      </main>
    </div>
  );
}
