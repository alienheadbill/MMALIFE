// Shared engine helpers: ratings derived from attributes, damage scaling and
// small utilities. Pure; used by fight.js and clinch.js.

export const STOPPAGE_DAMAGE = 100;
export const STANDING = Object.freeze({ type: "standing", top: null });

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const other = (side) => (side === "A" ? "B" : "A");
export const sign = (side) => (side === "A" ? 1 : -1);

// Effective rating: fatigue and accumulated damage both sap output.
export function eff(c, key) {
  return c.attrs[key] * (1 - c.fatigue * 0.5) * (1 - Math.min(c.damage, 70) / 220);
}

export function strikeRating(c) {
  return eff(c, "STRIKING") * 0.55 + eff(c, "SPEED") * 0.3 + eff(c, "IQ") * 0.15;
}

// How much of an incoming shot actually lands. CHIN 90 -> ~0.76, CHIN 60 -> ~0.99.
export function chinFactor(c) {
  return 1.45 - c.attrs.CHIN / 130;
}

export function topGame(c) {
  return eff(c, "WRESTLING") * 0.6 + eff(c, "GRAPPLING") * 0.4;
}

export function bottomGame(c) {
  return eff(c, "WRESTLING") * 0.5 + eff(c, "GRAPPLING") * 0.5;
}
