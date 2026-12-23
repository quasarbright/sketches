// What each part is called and what it does, in one place for the tool list, the panel and the
// about box
export const PARTS = [
  { kind: "track", name: "Track", key: "1", does: "Rolls marbles the way it points. Click and drag to lay a path." },
  { kind: "ramp", name: "Ramp", key: "2", does: "Rolls marbles down one y-level. Drag to build a slope: down from where you start, or up if you start on the floor." },
  { kind: "source", name: "Source", key: "3", does: "Drops marbles out of the bottom, on repeat, once, or when its cord is pulled. Select it to choose." },
  { kind: "lever", name: "Lever", key: "4", does: "Its flap shoves a marble out the open side and ends up covering that side, so the next one goes the other way." },
  { kind: "gate", name: "Gate", key: "5", does: "A seesaw. Marbles that drop on it roll off the low side. One that rolls in from the low side tips it over." },
  { kind: "plate", name: "Plate", key: "6", does: "Track with a plate in it. A marble rolls over the plate and pulls its cord." },
  { kind: "pad", name: "Jump Pad", key: "7", does: "Throws marbles to its landing cell. Drag the green ring to aim it." },
  { kind: "lift", name: "Lift", key: "", does: "Carries marbles straight up. Drag up to stack it. They get on at the bottom, and a panel at the top pushes them out the way it points." },
  { kind: "stopper", name: "Stopper", key: "8", does: "Track that holds marbles. Each pull on its cord lets one go." },
  { kind: "lamp", name: "Lamp", key: "9", does: "Goes on or off each time its cord is pulled." },
  { kind: "switch", name: "Switch", key: "0", does: "Click it while the machine runs to pull its cord." },
  { kind: "note", name: "Note", key: "", does: "Rings when a marble lands on it or rolls over it, and when its cord is pulled. A few on one cord play a chord." },
  { kind: "drain", name: "Drain", key: "", does: "Marbles that roll or fall in are gone." },
  { kind: "wall", name: "Wall", key: "", does: "Marbles stop against it." },
  { kind: "bumper", name: "Pusher", key: "", does: "A spring panel on each side. The one a marble touches shoots out and shoves it back. On a track it goes back one cell, and then the arrows bring it forward again." },
  { kind: "label", name: "Label", key: "", does: "A sign with your own text. Marbles ignore it." },
];
// parts from older machines. They still work, but can't be added.
const OLD = [
  { kind: "trigger", name: "Trigger", does: "A marble falls through it and pulls its cord. An older part: a plate does the same on a track." },
  { kind: "tally", name: "Tally", does: "Counts the marbles that fall through it. An older part: use levers and lamps to count." },
];
export const ALL_PARTS = [...PARTS, ...OLD];
export const PART = Object.fromEntries(ALL_PARTS.map((p) => [p.kind, p]));
