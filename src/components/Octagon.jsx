import React from "react";
import { describePosition } from "../engine/commentary.js";

// Top-down cage. Markers show where the fight is: apart at range, chest to
// chest in an open clinch, one fighter pinned on the fence in a cage clinch,
// stacked on the mat on the ground. Read-only: it draws the position the
// engine already resolved for this exchange.
const OCTAGON_POINTS = Array.from({ length: 8 }, (_, i) => {
  const angle = (Math.PI / 8) + (i * Math.PI) / 4;
  return `${100 + 88 * Math.cos(angle)},${100 + 88 * Math.sin(angle)}`;
}).join(" ");

const at = (angle, r) => ({ x: 100 + r * Math.cos(angle), y: 100 + r * Math.sin(angle) });

// `anchor` is a number that stays the same for one whole clinch, so the
// pair doesn't jump around the cage between exchanges.
function spotsFor(position, anchor) {
  if (position.type === "ground") {
    const top = position.top;
    return {
      A: { x: top === "A" ? 98 : 108, y: top === "A" ? 96 : 108 },
      B: { x: top === "B" ? 102 : 92, y: top === "B" ? 96 : 108 },
    };
  }
  if (position.type === "clinch") {
    const angle = ((anchor * 3) % 8) * (Math.PI / 4) + Math.PI / 8;
    if (position.env === "cage") {
      const pinned = position.against;
      const presser = pinned === "A" ? "B" : "A";
      return { [pinned]: at(angle, 68), [presser]: at(angle, 52) };
    }
    const across = angle + Math.PI / 2;
    const mid = at(angle, 14);
    return {
      A: { x: mid.x + 7.5 * Math.cos(across), y: mid.y + 7.5 * Math.sin(across) },
      B: { x: mid.x - 7.5 * Math.cos(across), y: mid.y - 7.5 * Math.sin(across) },
    };
  }
  return { A: { x: 76, y: 100 }, B: { x: 124, y: 100 } };
}

export default function Octagon({ position, fx, names, anchor = 0 }) {
  const spots = spotsFor(position, anchor);
  const label = describePosition(position, names);
  const highlight = position.type === "ground" ? position.top : position.type === "clinch" ? position.control : null;
  const clinch = position.type === "clinch";

  return (
    <div className={`octagon ${fx}`}>
      <svg viewBox="0 0 200 200" role="img" aria-label={`${label.title}: ${label.detail}`}>
        <polygon points={OCTAGON_POINTS} className="cage-fence" />
        <polygon points={OCTAGON_POINTS} className="cage-mat" transform="translate(100 100) scale(0.9) translate(-100 -100)" />
        <circle cx="100" cy="100" r="26" className="cage-logo" />
        <text x="100" y="104" className="cage-logo-text">MMALIFE</text>
        <line
          className={`clinch-link ${clinch ? "on" : ""}`}
          x1={spots.A.x} y1={spots.A.y} x2={spots.B.x} y2={spots.B.y}
        />
        {/* Fixed DOM order so the markers glide instead of being re-inserted;
            the fighter on top or in control gets a gold ring. */}
        {["A", "B"].map((side) => (
          <g key={side} className={`fighter-dot dot-${side} ${highlight === side ? "on-top" : ""}`} style={{ transform: `translate(${spots[side].x}px, ${spots[side].y}px)` }}>
            <circle r={position.type === "ground" && position.top === side ? 13 : clinch ? 10 : 11} />
          </g>
        ))}
      </svg>
      <div className="octagon-pos mono">{label.title}</div>
      <div className="octagon-detail">{label.detail}</div>
    </div>
  );
}
