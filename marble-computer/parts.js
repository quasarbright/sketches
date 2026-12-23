// What each part is called and what it does, in one place for the tool list, the panel and the
// about box
export const PARTS = [
  { kind: "track", name: "Track", key: "1", does: "Rolls marbles the way it points. Click and drag to lay a path." },
  { kind: "ramp", name: "Ramp", key: "2", does: "Rolls marbles down one level. Drag to build a slope: down from where you start, or up if you start on the floor." },
  { kind: "source", name: "Source", key: "3", does: "Drops marbles, on repeat, once, or when its cord is pulled. Select it to choose." },
  { kind: "lever", name: "Lever", key: "4", does: "Its flap shoves a marble out the open side and ends up covering that side. It remembers one bit." },
  { kind: "gate", name: "Gate", key: "5", does: "A seesaw. Marbles that drop on it roll off the low side. One that rolls in from the low side tips it over." },
  { kind: "trigger", name: "Trigger", key: "6", does: "A marble falls through it and pulls its cord." },
  { kind: "pad", name: "Jump Pad", key: "7", does: "Throws marbles to its landing cell. Drag the green ring to aim it." },
  { kind: "tally", name: "Tally", key: "8", does: "Counts the marbles that fall through it. Pulling its cord sets it back to 0." },
  { kind: "label", name: "Label", key: "9", does: "A sign with your own text. Marbles ignore it." },
];
export const PART = Object.fromEntries(PARTS.map((p) => [p.kind, p]));
