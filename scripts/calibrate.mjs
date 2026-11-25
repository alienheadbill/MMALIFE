// Prints the engine's aggregate behavior so tuning changes can be checked
// against real-world targets. Run with: npm run calibrate
//
// Targets (rough, from public UFC outcome data):
//   - evenly matched 3-rounders finish ~45-55% of the time
//   - KO/TKO : Submission among finishes ~ 63 : 37
//   - a clearly better fighter (~+15 overall) wins ~85-92%
//   - draws are rare (< 2%)

import { simulateFight } from "../src/engine/fight.js";
import { FIGHTERS } from "../src/data/fighters.js";

const N = Number(process.argv[2] ?? 4000);

function flat(id, v) {
  return { id, name: id, attrs: { STRIKING: v, GRAPPLING: v, WRESTLING: v, CARDIO: v, POWER: v, CHIN: v, SPEED: v, IQ: v } };
}

function run(a, b, rounds = 3, n = N) {
  const out = { A: 0, B: 0, draw: 0, ko: 0, sub: 0, dec: 0, finishRound: 0, kd: 0, sigAtt: 0, sigLand: 0, sigFinish: 0 };
  for (let i = 0; i < n; i++) {
    const r = simulateFight(a, b, { seed: (i * 2654435761 + 12345) >>> 0, rounds });
    if (r.winner === "A") out.A++; else if (r.winner === "B") out.B++; else out.draw++;
    if (r.method === "KO/TKO") out.ko++;
    else if (r.method === "Submission") out.sub++;
    else out.dec++;
    if (r.finish) out.finishRound += r.finish.round;
    out.kd += r.stats.A.knockdowns + r.stats.B.knockdowns;
    out.sigAtt += r.stats.A.signatureAttempts + r.stats.B.signatureAttempts;
    out.sigLand += r.stats.A.signatureLanded + r.stats.B.signatureLanded;
    if (r.finish && r.events.at(-1).type === "signature") out.sigFinish++;
  }
  const fin = out.ko + out.sub;
  const pct = (x) => `${((x / n) * 100).toFixed(1)}%`;
  return {
    "A wins": pct(out.A), "B wins": pct(out.B), draw: pct(out.draw),
    finish: pct(fin),
    "KO:Sub": fin ? `${Math.round((out.ko / fin) * 100)}:${Math.round((out.sub / fin) * 100)}` : "-",
    "avg finish rd": fin ? (out.finishRound / fin).toFixed(2) : "-",
    "KD/fight": (out.kd / n).toFixed(2),
    "sig att/fight": (out.sigAtt / n).toFixed(2),
    "sig land": out.sigAtt ? `${Math.round((out.sigLand / out.sigAtt) * 100)}%` : "-",
    "sig finishes": fin ? `${Math.round((out.sigFinish / fin) * 100)}%` : "-",
  };
}

const rows = {
  "even 75 v 75": run(flat("a", 75), flat("b", 75)),
  "even 85 v 85": run(flat("a", 85), flat("b", 85)),
  "even 75 v 75 (5 rds)": run(flat("a", 75), flat("b", 75), 5),
  "80 v 72": run(flat("a", 80), flat("b", 72)),
  "85 v 70": run(flat("a", 85), flat("b", 70)),
};
const byId = Object.fromEntries(FIGHTERS.map((f) => [f.id, f]));
const bare = (f) => ({ ...f, plan: undefined, signatures: [] });
const pairs = [["varga", "brannock"], ["okafor", "dutra"], ["moreau", "calloway"], ["haldane", "pell"], ["varga", "okafor"], ["brannock", "dutra"]];
for (const [x, y] of pairs) {
  rows[`${x} v ${y}`] = run(byId[x], byId[y], 3, Math.min(N, 2000));
  rows[`${x} v ${y} [stats only]`] = run(bare(byId[x]), bare(byId[y]), 3, Math.min(N, 2000));
}

// Whole roster, every pairing, with loadouts: the aggregate numbers players will actually see.
const agg = { n: 0, ko: 0, sub: 0, draw: 0, sigAtt: 0, sigLand: 0, sigFinish: 0, fin: 0 };
for (const a of FIGHTERS) for (const b of FIGHTERS) {
  if (a === b) continue;
  for (let i = 0; i < 150; i++) {
    const r = simulateFight(a, b, { seed: (i * 2654435761 + 777) >>> 0 });
    agg.n++;
    if (r.method === "KO/TKO") agg.ko++;
    else if (r.method === "Submission") agg.sub++;
    else if (r.method === "Draw") agg.draw++;
    if (r.finish) { agg.fin++; if (r.events.at(-1).type === "signature") agg.sigFinish++; }
    agg.sigAtt += r.stats.A.signatureAttempts + r.stats.B.signatureAttempts;
    agg.sigLand += r.stats.A.signatureLanded + r.stats.B.signatureLanded;
  }
}

console.table(rows);
console.log(`Roster round-robin (${agg.n} fights): finish ${((agg.fin / agg.n) * 100).toFixed(1)}%, `
  + `KO:Sub ${Math.round((agg.ko / agg.fin) * 100)}:${Math.round((agg.sub / agg.fin) * 100)}, draws ${((agg.draw / agg.n) * 100).toFixed(1)}%, `
  + `signature attempts/fight ${(agg.sigAtt / agg.n).toFixed(2)}, landed ${((agg.sigLand / agg.sigAtt) * 100).toFixed(0)}%, `
  + `finishes by signature ${((agg.sigFinish / agg.fin) * 100).toFixed(0)}%`);
