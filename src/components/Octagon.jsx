import React from "react";

// Top-down cage. Two markers show where the fight is: apart while standing,
// stacked on the mat (top fighter drawn over) once it hits the ground.
const OCTAGON_POINTS = Array.from({ length: 8 }, (_, i) => {
  const angle = (Math.PI / 8) + (i * Math.PI) / 4;
  return `${100 + 88 * Math.cos(angle)},${100 + 88 * Math.sin(angle)}`;
}).join(" ");

export default function Octagon({ position, fx }) {
  const ground = position.type === "ground";
  const top = position.top;
  const red = ground ? { x: top === "A" ? 98 : 108, y: top === "A" ? 96 : 108 } : { x: 76, y: 100 };
  const blue = ground ? { x: top === "B" ? 102 : 92, y: top === "B" ? 96 : 108 } : { x: 124, y: 100 };
  const spots = { A: red, B: blue };

  return (
    <div className={`octagon ${fx}`}>
      <svg viewBox="0 0 200 200" role="img" aria-label={ground ? `On the ground, ${top === "A" ? "red" : "blue"} on top` : "Standing"}>
        <polygon points={OCTAGON_POINTS} className="cage-fence" />
        <polygon points={OCTAGON_POINTS} className="cage-mat" transform="translate(100 100) scale(0.9) translate(-100 -100)" />
        <circle cx="100" cy="100" r="26" className="cage-logo" />
        <text x="100" y="104" className="cage-logo-text">MMALIFE</text>
        {/* Fixed DOM order so the markers glide instead of being re-inserted;
            the top fighter is shown by size and a ring rather than z-order. */}
        {["A", "B"].map((side) => (
          <g key={side} className={`fighter-dot dot-${side} ${ground && top === side ? "on-top" : ""}`} style={{ transform: `translate(${spots[side].x}px, ${spots[side].y}px)` }}>
            <circle r={ground && top === side ? 13 : 11} />
          </g>
        ))}
      </svg>
      <div className="octagon-pos mono">{ground ? `GROUND · ${top === "A" ? "RED" : "BLUE"} ON TOP` : "STANDING"}</div>
    </div>
  );
}
