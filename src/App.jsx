import React, { useState } from "react";
import { simulateFight } from "./engine/fight.js";
import { randomSeed } from "./engine/rng.js";
import { FIGHTER_BY_ID } from "./data/fighters.js";
import MatchupSetup from "./components/MatchupSetup.jsx";
import LiveFightViewer from "./components/LiveFightViewer.jsx";
import ResultCard from "./components/ResultCard.jsx";

// Resolve first, animate after: the whole fight is simulated synchronously
// the moment FIGHT is pressed. The viewer only reveals that finished result.
export default function App() {
  const [matchup, setMatchup] = useState({ a: "varga", b: "brannock", rounds: 3 });
  const [fight, setFight] = useState(null); // { result, playKey }
  const [screen, setScreen] = useState("setup");

  function startFight(seed = randomSeed(), m = matchup) {
    const result = simulateFight(FIGHTER_BY_ID[m.a], FIGHTER_BY_ID[m.b], { seed, rounds: m.rounds });
    setFight({ result, playKey: Date.now() });
    setScreen("live");
  }

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => setScreen("setup")}>
          MMA<span>LIFE</span>
        </button>
        <span className="topbar-tag mono">FIGHT SIM · V0</span>
      </header>

      <main className="main">
        {screen === "setup" && (
          <MatchupSetup matchup={matchup} onChange={setMatchup} onFight={(seed) => startFight(seed ?? undefined)} />
        )}
        {screen === "live" && fight && (
          <LiveFightViewer
            key={fight.playKey}
            result={fight.result}
            fighterA={FIGHTER_BY_ID[matchup.a]}
            fighterB={FIGHTER_BY_ID[matchup.b]}
            onDone={() => setScreen("result")}
          />
        )}
        {screen === "result" && fight && (
          <ResultCard
            result={fight.result}
            fighterA={FIGHTER_BY_ID[matchup.a]}
            fighterB={FIGHTER_BY_ID[matchup.b]}
            onReplay={() => { setFight({ ...fight, playKey: Date.now() }); setScreen("live"); }}
            onRematch={() => startFight()}
            onNewMatchup={() => setScreen("setup")}
          />
        )}
      </main>
    </div>
  );
}
