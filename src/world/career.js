// =========================================================================
//  CAREER vs CPU
// =========================================================================
// The player creates a fighter, joins a division at the bottom of the
// unranked pool, and climbs by beating CPU fighters near their rank. Title
// fights are 5 rounds. Between the player's fights, the rest of the
// division keeps fighting (a "world tick"), so the rankings move on their own.
//
// Pure: every function returns a new career object. The UI simulates the
// player's fight, records it with recordPlayerFight BEFORE playing it back,
// and saves immediately, so a result can't be re-rolled by refreshing.

import { simulateFight, ATTR_KEYS } from "../engine/fight.js";
import { validateLoadout } from "../engine/moves.js";
import { createRng } from "../engine/rng.js";
import { WEIGHT_CLASS_BY_ID, RANKED_COUNT } from "./weightClasses.js";
import { applyResult } from "./rankings.js";
import { overall } from "../data/fighters.js";

export const CAREER_VERSION = 1;
export const PLAYER_ID = "player";
export const CREATE_BASE = 55;
export const CREATE_POINTS = 80;
export const CREATE_CAP = 80;
export const ATTR_CAP = 97;
export const CPU_FIGHTS_PER_TICK = 3;
// Training points per fight. A fighter improves fastest early in a career;
// rising training costs above 80 (see trainingCost) slow the climb at the top.
export const TRAINING = { win: 10, lossOrDraw: 6, finishBonus: 3, titleBonus: 5 };

const NAME_RE = /^[\p{L}][\p{L} .'-]*$/u;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Starting attributes before the player spends creation points: a flat base
// plus the weight class's real tendencies (heavyweights start with more
// power, flyweights with more speed and cardio).
export function creationBaseline(weightClassId) {
  const t = WEIGHT_CLASS_BY_ID[weightClassId].tendencies;
  return Object.fromEntries(ATTR_KEYS.map((k) => [k, CREATE_BASE + (t[k] ?? 0)]));
}

export function validateCreation({ name, nickname, weightClass, attrs, plan, signatures }) {
  const errors = [];
  const n = (name ?? "").trim();
  if (n.length < 3 || n.length > 30 || !NAME_RE.test(n) || !n.includes(" ")) errors.push("Enter a first and last name (letters only, up to 30 characters).");
  const nick = (nickname ?? "").trim();
  if (nick && (nick.length > 20 || !NAME_RE.test(nick))) errors.push("Nicknames can be up to 20 letters.");
  if (!WEIGHT_CLASS_BY_ID[weightClass]) {
    errors.push("Pick a weight class.");
    return errors;
  }
  const base = creationBaseline(weightClass);
  let spent = 0;
  for (const k of ATTR_KEYS) {
    const v = attrs?.[k];
    if (!Number.isInteger(v) || v < base[k] || v > Math.max(CREATE_CAP, base[k])) errors.push(`${k} is out of range.`);
    else spent += v - base[k];
  }
  if (spent > CREATE_POINTS) errors.push(`You've spent ${spent} points; the limit is ${CREATE_POINTS}.`);
  errors.push(...validateLoadout({ plan, signatures }));
  return errors;
}

export function startCareer(world, input, seed) {
  const errors = validateCreation(input);
  if (errors.length) throw new Error(errors.join(" "));
  const wc = input.weightClass;
  const records = {};
  for (const id of world.divisions[wc]) records[id] = { ...world.fighters[id].record };
  return {
    version: CAREER_VERSION,
    worldVersion: world.version,
    seed: seed >>> 0,
    weightClass: wc,
    player: {
      id: PLAYER_ID,
      name: input.name.trim(),
      nickname: input.nickname?.trim() || null,
      style: "Your fighter",
      weightClass: wc,
      age: 23,
      attrs: { ...input.attrs },
      plan: { ...input.plan },
      signatures: input.signatures.map(({ technique, power, speed }) => ({ technique, power, speed })),
    },
    ladder: [...world.divisions[wc], PLAYER_ID],
    records: { ...records, [PLAYER_ID]: { w: 0, l: 0, d: 0 } },
    fightCount: 0,
    trainingPoints: 0,
    history: [],
    news: [],
  };
}

export function fighterIn(career, world, id) {
  if (id === PLAYER_ID) return { ...career.player, record: career.records[PLAYER_ID] };
  return { ...world.fighters[id], record: career.records[id] };
}

export function playerIndex(career) {
  return career.ladder.indexOf(PLAYER_ID);
}

function winStreak(career) {
  let n = 0;
  for (let i = career.history.length - 1; i >= 0 && career.history[i].outcome === "W"; i--) n++;
  return n;
}

// Up to 3 opponents near the player's spot. A title shot replaces the list
// when the player has earned one (#1, or top 3 on a 2+ fight win streak).
export function opponentOptions(career, world) {
  const idx = playerIndex(career);
  const L = career.ladder;
  const recent = new Set(career.history.slice(-2).map((h) => h.opponentId));
  if (idx === 0) return [{ id: L[1], title: true, rounds: 5 }];
  if (idx === 1 || (idx <= 3 && winStreak(career) >= 2)) {
    return [{ id: L[0], title: true, rounds: 5 }];
  }
  const rng = createRng((career.seed + career.fightCount * 7919) >>> 0);

  // Unranked: matchmakers pair prospects by level, not by list position, so
  // offer the fighters whose rating is closest to (slightly above) yours.
  if (idx > RANKED_COUNT) {
    const mine = overall(career.player);
    const scored = [];
    for (let i = RANKED_COUNT - 2; i < L.length; i++) {
      if (i === idx || recent.has(L[i])) continue;
      scored.push({ id: L[i], gap: Math.abs(overall(world.fighters[L[i]]) - (mine + 3)) });
    }
    scored.sort((a, b) => a.gap - b.gap);
    const shortlist = scored.slice(0, 5);
    const pick = [];
    while (pick.length < 3 && shortlist.length) pick.push(shortlist.splice(rng.int(0, shortlist.length - 1), 1)[0].id);
    return pick.sort((x, y) => L.indexOf(x) - L.indexOf(y)).map((id) => ({ id, title: false, rounds: 3 }));
  }

  const lo = Math.max(1, idx - 4);
  const hi = Math.min(L.length - 1, idx + 1);
  const pool = [];
  for (let i = lo; i <= hi; i++) if (i !== idx && i !== 0 && !recent.has(L[i])) pool.push(L[i]);
  // Prefer the fighters just above: that's how you climb.
  const above = pool.filter((id) => L.indexOf(id) < idx);
  const below = pool.filter((id) => L.indexOf(id) > idx);
  const pick = [];
  while (pick.length < 2 && above.length) pick.push(above.splice(rng.int(0, above.length - 1), 1)[0]);
  if (below.length) pick.push(below[0]);
  while (pick.length < 3 && above.length) pick.push(above.shift());
  return pick.sort((x, y) => L.indexOf(x) - L.indexOf(y)).map((id) => ({ id, title: false, rounds: 3 }));
}

function bumpRecord(records, id, outcome) {
  const r = { ...records[id] };
  if (outcome === "W") r.w++;
  else if (outcome === "L") r.l++;
  else r.d++;
  return { ...records, [id]: r };
}

function settle(career, aId, bId, result, title) {
  const draw = !result.winner;
  const winnerId = result.winner === "A" ? aId : bId;
  const loserId = result.winner === "A" ? bId : aId;
  let records = career.records;
  if (draw) {
    records = bumpRecord(bumpRecord(records, aId, "D"), bId, "D");
  } else {
    records = bumpRecord(bumpRecord(records, winnerId, "W"), loserId, "L");
  }
  const ladder = draw ? career.ladder : applyResult(career.ladder, winnerId, loserId, { title });
  return { ...career, records, ladder };
}

// CPU-vs-CPU fights elsewhere in the division. Every third player fight,
// a CPU champion also defends the belt against the top contender.
export function runWorldTick(career, world) {
  const rng = createRng((career.seed ^ Math.imul(career.fightCount + 1, 0x9e3779b1)) >>> 0);
  let c = career;
  const news = [];
  const busy = new Set([PLAYER_ID]);
  const pairs = [];

  const champ = c.ladder[0];
  const top = c.ladder[1];
  if (career.fightCount % 3 === 0 && champ !== PLAYER_ID && top !== PLAYER_ID) {
    pairs.push([champ, top, true]);
    busy.add(champ).add(top);
  }
  let guard = 50;
  while (pairs.length < CPU_FIGHTS_PER_TICK + (pairs[0]?.[2] ? 1 : 0) && guard-- > 0) {
    const i = rng.int(1, c.ladder.length - 2);
    const j = Math.min(c.ladder.length - 1, i + rng.int(1, 2));
    const a = c.ladder[i];
    const b = c.ladder[j];
    if (busy.has(a) || busy.has(b)) continue;
    busy.add(a).add(b);
    pairs.push([a, b, false]);
  }

  for (const [aId, bId, title] of pairs) {
    const seed = rng.int(0, 0xffffffff) >>> 0;
    const result = simulateFight(fighterIn(c, world, aId), fighterIn(c, world, bId), { seed, rounds: title ? 5 : 3 });
    c = settle(c, aId, bId, result, title);
    news.push({
      fightNo: career.fightCount,
      a: aId, b: bId, title,
      winner: result.winner ? (result.winner === "A" ? aId : bId) : null,
      method: result.method, decisionType: result.decisionType,
      round: result.finish?.round ?? null, clock: result.finish?.clock ?? null,
      technique: result.finish?.technique ?? null,
    });
  }
  return { ...c, news: [...news, ...career.news].slice(0, 15) };
}

// Records the player's fight (player is always corner A), awards training
// points, then lets the rest of the division fight.
export function recordPlayerFight(career, world, option, result) {
  const rankBefore = playerIndex(career);
  let c = settle(career, PLAYER_ID, option.id, result, option.title);
  const outcome = !result.winner ? "D" : result.winner === "A" ? "W" : "L";
  const finishWin = outcome === "W" && !!result.finish;
  const earned = outcome === "W" ? TRAINING.win + (finishWin ? TRAINING.finishBonus : 0) + (option.title ? TRAINING.titleBonus : 0) : TRAINING.lossOrDraw;
  c = {
    ...c,
    fightCount: career.fightCount + 1,
    trainingPoints: career.trainingPoints + earned,
    history: [...career.history, {
      fightNo: career.fightCount + 1,
      opponentId: option.id,
      title: option.title,
      outcome,
      method: result.method,
      decisionType: result.decisionType,
      round: result.finish?.round ?? null,
      clock: result.finish?.clock ?? null,
      technique: result.finish?.technique ?? null,
      seed: result.seed,
      rankBefore,
      rankAfter: playerIndex(c),
      pointsEarned: earned,
    }],
  };
  c = runWorldTick(c, world);
  // Rank after the whole week, so CPU results that bump the player show up.
  const last = c.history[c.history.length - 1];
  return { ...c, history: [...c.history.slice(0, -1), { ...last, rankAfterWeek: playerIndex(c) }] };
}

// Training: 1 point per attribute level up to 80, 2 up to 90, 3 beyond.
export function trainingCost(value) {
  if (value >= 90) return 3;
  if (value >= 80) return 2;
  return 1;
}

export function train(career, attr) {
  const v = career.player.attrs[attr];
  const cost = trainingCost(v);
  if (!ATTR_KEYS.includes(attr) || v >= ATTR_CAP || career.trainingPoints < cost) return career;
  return {
    ...career,
    trainingPoints: career.trainingPoints - cost,
    player: { ...career.player, attrs: { ...career.player.attrs, [attr]: clamp(v + 1, 0, ATTR_CAP) } },
  };
}

export function updatePlayerLoadout(career, loadout) {
  if (validateLoadout(loadout).length) return career;
  return { ...career, player: { ...career.player, plan: { ...loadout.plan }, signatures: loadout.signatures.map((s) => ({ ...s })) } };
}

// Loose structural check for a career loaded from storage.
export function isValidCareer(career, world) {
  try {
    if (!career || career.version !== CAREER_VERSION || career.worldVersion !== world.version) return false;
    if (!world.divisions[career.weightClass]) return false;
    if (!career.ladder.includes(PLAYER_ID)) return false;
    if (career.ladder.some((id) => id !== PLAYER_ID && !world.fighters[id])) return false;
    if (validateLoadout(career.player).length) return false;
    return ATTR_KEYS.every((k) => Number.isInteger(career.player.attrs[k]) && career.player.attrs[k] <= ATTR_CAP);
  } catch {
    return false;
  }
}
