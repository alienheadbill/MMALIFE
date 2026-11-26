// Career save, per browser for now. Validated on load so a stale or broken
// save (e.g. from an older version) is dropped instead of crashing the app.
import { isValidCareer } from "../world/career.js";

const KEY = "mmalife.career.v1";

export function loadCareer(world) {
  try {
    const raw = window.localStorage.getItem(KEY);
    const career = raw ? JSON.parse(raw) : null;
    return career && isValidCareer(career, world) ? career : null;
  } catch {
    return null;
  }
}

export function saveCareer(career) {
  try {
    if (career) window.localStorage.setItem(KEY, JSON.stringify(career));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: the career lasts for this visit only.
  }
}
