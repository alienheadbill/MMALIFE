// Prints the engine's aggregate behavior so tuning changes can be checked
// against real-world targets. Run with: npm run calibrate
//
// Targets (rough, from public top-promotion outcome data):
//   - evenly matched 3-rounders finish ~45-55% of the time
//   - KO/TKO : Submission among finishes ~ 63 : 37
//   - a clearly better fighter (~+15 overall) wins ~85-92%
//   - draws are rare (< 2%)

import { simulateFight } from "../src/engine/fight.js";
import { FIGHTERS } from "../src/data/fighters.js";
import { generateWorld } from "../src/world/generate.js";
import { WEIGHT_CLASSES } from "../src/world/weightClasses.js";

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
    out.kd += r.stats.total.A.knockdowns + r.stats.total.B.knockdowns;
    out.sigAtt += r.stats.total.A.signatures.attempted + r.stats.total.B.signatures.attempted;
    out.sigLand += r.stats.total.A.signatures.landed + r.stats.total.B.signatures.landed;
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
    agg.sigAtt += r.stats.total.A.signatures.attempted + r.stats.total.B.signatures.attempted;
    agg.sigLand += r.stats.total.A.signatures.landed + r.stats.total.B.signatures.landed;
  }
}

console.table(rows);
console.log(`Roster round-robin (${agg.n} fights): finish ${((agg.fin / agg.n) * 100).toFixed(1)}%, `
  + `KO:Sub ${Math.round((agg.ko / agg.fin) * 100)}:${Math.round((agg.sub / agg.fin) * 100)}, draws ${((agg.draw / agg.n) * 100).toFixed(1)}%, `
  + `signature attempts/fight ${(agg.sigAtt / agg.n).toFixed(2)}, landed ${((agg.sigLand / agg.sigAtt) * 100).toFixed(0)}%, `
  + `finishes by signature ${((agg.sigFinish / agg.fin) * 100).toFixed(0)}%`);

// ---- Stat sheet (task 4.1) -------------------------------------------------
// Broad sample: every weight class, every style, 3- and 5-rounders, world
// fighters matched against nearby ladder neighbours. Rough real-world bands:
// sig. strikes landed 2-6 per minute per fighter, sig. accuracy ~35-60%,
// takedown accuracy ~25-55%, knockdowns and sub attempts usually 0.
const world = generateWorld();
const minutes = (r) => (r.finish ? (r.finish.round - 1) * 5 + r.finish.time / 60 : r.totalRounds * 5);
const blank = () => ({ fighters: 0, mins: 0, sigL: 0, sigA: 0, totL: 0, totA: 0, head: 0, body: 0, leg: 0, tdL: 0, tdA: 0, ctrl: 0, kd: 0, sub: 0 });
function addSide(acc, line, mins) {
  acc.fighters++; acc.mins += mins;
  acc.sigL += line.sig.landed; acc.sigA += line.sig.attempted;
  acc.totL += line.total.landed; acc.totA += line.total.attempted;
  acc.head += line.head.landed; acc.body += line.body.landed; acc.leg += line.leg.landed;
  acc.tdL += line.td.landed; acc.tdA += line.td.attempted;
  acc.ctrl += line.controlSecs; acc.kd += line.knockdowns; acc.sub += line.subAttempts;
}
function statRow(acc) {
  const pc = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "-");
  const per15 = (x) => ((x / acc.mins) * 15).toFixed(2);
  return {
    "sig/min": (acc.sigL / acc.mins).toFixed(2),
    "sig att/min": (acc.sigA / acc.mins).toFixed(2),
    "sig acc": pc(acc.sigL, acc.sigA),
    "total/min": (acc.totL / acc.mins).toFixed(2),
    "head:body:leg": `${pc(acc.head, acc.sigL)}:${pc(acc.body, acc.sigL)}:${pc(acc.leg, acc.sigL)}`,
    "TD att/15m": per15(acc.tdA),
    "TD acc": pc(acc.tdL, acc.tdA),
    "ctrl/15m": `${((acc.ctrl / acc.mins) * 15 / 60).toFixed(2)}m`,
    "KD/15m": per15(acc.kd),
    "sub att/15m": per15(acc.sub),
  };
}
const byClass = {};
const byStyle = {};
const all = blank();
let checked = 0;
for (const wc of WEIGHT_CLASSES) {
  const ladder = world.divisions[wc.id];
  byClass[wc.name] = blank();
  for (let i = 0; i < ladder.length; i++) {
    for (const off of [1, 2, 3]) {
      const j = (i + off) % ladder.length;
      const a = world.fighters[ladder[i]];
      const b = world.fighters[ladder[j]];
      for (let k = 0; k < 12; k++) {
        const rounds = k % 4 === 0 ? 5 : 3;
        const r = simulateFight(a, b, { seed: (i * 977 + j * 131 + k * 2654435761) >>> 0, rounds });
        const m = minutes(r);
        for (const [side, f] of [["A", a], ["B", b]]) {
          const line = r.stats.total[side];
          addSide(all, line, m);
          addSide(byClass[wc.name], line, m);
          (byStyle[f.style ?? "Featured"] ??= blank());
          addSide(byStyle[f.style ?? "Featured"], line, m);
        }
        // Integrity: control time never exceeds elapsed time.
        if (r.stats.total.A.controlSecs + r.stats.total.B.controlSecs > m * 60 + 0.001) throw new Error(`control > elapsed, seed ${r.seed}`);
        checked++;
      }
    }
  }
}
console.log(`
Stat sheet across ${checked} world fights (per fighter):`);
console.table({ "ALL": statRow(all), ...Object.fromEntries(Object.entries(byClass).map(([k, v]) => [k, statRow(v)])) });
console.table(Object.fromEntries(Object.entries(byStyle).map(([k, v]) => [k, statRow(v)])));
