// Player edits to a roster fighter's game plan and signature moves.
// Stored per browser for now (accounts + Supabase come later), and always
// validated on the way in so a bad or stale saved entry falls back to the
// roster default instead of reaching the engine.

import { FIGHTER_BY_ID } from "../data/fighters.js";
import { validateLoadout } from "../engine/moves.js";

// v2: signatures are real techniques only (no custom names).
const STORAGE_KEY = "mmalife.loadouts.v2";

export function loadSavedLoadouts() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const clean = {};
    for (const [id, l] of Object.entries(parsed ?? {})) {
      if (FIGHTER_BY_ID[id] && l && validateLoadout(l).length === 0) clean[id] = l;
    }
    return clean;
  } catch {
    return {};
  }
}

export function persistLoadouts(loadouts) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loadouts));
  } catch {
    // Storage unavailable (private window, blocked): edits last for this visit only.
  }
}

export function resolveFighter(id, loadouts) {
  const base = FIGHTER_BY_ID[id];
  const custom = loadouts[id];
  if (!custom) return base;
  return {
    ...base,
    plan: { ...custom.plan },
    signatures: custom.signatures.map(({ technique, power, speed }) => ({ technique, power, speed })),
  };
}

export function sentenceCase(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function cloneLoadout(fighter) {
  return {
    plan: { ...fighter.plan },
    signatures: fighter.signatures.map((s) => ({ ...s })),
  };
}

export function planSummary(plan) {
  const describe = (v, lo, mid, hi) => (v <= 33 ? lo : v >= 67 ? hi : mid);
  return [
    describe(plan.pace, "Patient", "Steady pace", "High pace"),
    describe(plan.where, "Stand and bang", "Goes anywhere", "Takes it down"),
    describe(plan.risk, "Safe", "Calculated", "Reckless"),
  ];
}
