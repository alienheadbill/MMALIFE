// Division rankings as a ladder: index 0 is the champion, 1-15 are ranked,
// everything after is unranked (ordered loosely, closest to the rankings
// first). Pure functions; every update returns a new array.
//
// Rules, kept close to how real rankings move:
//   - The belt only changes hands in a title fight.
//   - Beating someone ranked above you takes their spot; they slide down.
//   - Beating someone below you nudges you up one; they drop one.
//   - Losing a title fight as challenger drops you two spots.
//   - Draws don't move anyone.

function moveTo(ladder, id, index) {
  const without = ladder.filter((x) => x !== id);
  const at = Math.max(0, Math.min(index, without.length));
  return [...without.slice(0, at), id, ...without.slice(at)];
}

export function applyResult(ladder, winnerId, loserId, { title = false, draw = false } = {}) {
  if (draw) return [...ladder];
  const wi = ladder.indexOf(winnerId);
  const li = ladder.indexOf(loserId);
  if (wi < 0 || li < 0) throw new Error("Both fighters must be in the division");

  if (title) {
    if (wi === 0) return moveTo(ladder, loserId, Math.min(li + 2, ladder.length - 1));
    if (li !== 0) throw new Error("A title fight must involve the champion");
    return moveTo(ladder, winnerId, 0); // old champ slides to #1
  }
  if (wi === 0 || li === 0) throw new Error("The champion only fights for the title");

  if (wi > li) {
    // Upset: winner takes the loser's spot, loser drops one more below that.
    const next = moveTo(ladder, winnerId, li);
    return moveTo(next, loserId, Math.min(li + 2, next.length - 1));
  }
  // Expected result: winner up one (never into the champion's spot), loser down one.
  const next = moveTo(ladder, winnerId, Math.max(1, wi - 1));
  return moveTo(next, loserId, Math.min(next.indexOf(loserId) + 1, next.length - 1));
}
