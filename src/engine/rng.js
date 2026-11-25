// Seeded RNG. Every random decision the fight engine makes goes through one
// of these, so the same seed + the same two fighters always produce the
// exact same fight. That's what lets a result be replayed, shared, or
// (later) resolved on a server and trusted by both players.

export function mulberry32(seed) {
  let s = seed | 0;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    chance: (p) => next() < p,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
  };
}

// UI-only: picks a fresh seed for a new fight. The engine never calls this.
export function randomSeed() {
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

// Fight codes are just the seed in base 36 so they're short enough to share.
export function encodeSeed(seed) {
  return (seed >>> 0).toString(36).toUpperCase();
}

export function decodeSeed(code) {
  const text = String(code ?? "").trim();
  if (!/^[0-9a-z]+$/i.test(text)) return null;
  const n = parseInt(text, 36);
  return Number.isFinite(n) && n >= 0 && n <= 0xffffffff ? n : null;
}
