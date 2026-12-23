// What each part is called and what it does, in one place for the tool list, the panel and the
// about box
export const PARTS = [
  { kind: "track", name: "Track", key: "1", does: "Rolls marbles the way it points. Click and drag to lay a path." },
  { kind: "ramp", name: "Ramp", key: "2", does: "Rolls marbles down one y-level. Drag to build a slope: down from where you start, or up if you start on the floor." },
  { kind: "source", name: "Source", key: "3", does: "Drops marbles out of the bottom, once or on repeat. Click its light bulb to turn it on or off." },
  { kind: "lever", name: "Flipper", key: "4", does: "Each marble goes out the open side and flips it over, so the next one goes the other way. Green or red up shows which way it's set." },
  { kind: "gate", name: "Seesaw", key: "5", does: "Marbles that drop on it roll off the low side. One that rolls in from the low side tips it over." },
  { kind: "stopper", name: "Stopper", key: "6", does: "Keeps one marble. When a second one rolls in behind it, it lets both go." },
  { kind: "lift", name: "Lift", key: "7", does: "Carries marbles up, then pushes them out the way it points. Drag up to make it taller." },
  { kind: "note", name: "Note", key: "8", does: "Rings when a marble lands on it or rolls over it." },
  { kind: "drain", name: "Drain", key: "9", does: "Marbles that roll or fall in are gone." },
  { kind: "wall", name: "Wall", key: "0", does: "Marbles stop against it." },
  { kind: "bumper", name: "Pusher", key: "", does: "A spring panel on each side. The one a marble touches shoots out and shoves it back. On a track it goes back one cell, and then the arrows bring it forward again." },
  { kind: "label", name: "Label", key: "", does: "A sign with your own text. Marbles ignore it." },
];
// parts from older machines. They still work, but can't be added.
const OLD = [
  { kind: "plate", name: "Plate", does: "A marble rolls over it and pulls its cord. An older part: it works, but you can't add more." },
  { kind: "pad", name: "Jump Pad", does: "Throws marbles to its landing cell. Drag the green ring to aim it. An older part: use a lift now." },
  { kind: "lamp", name: "Lamp", does: "Goes on or off each time its cord is pulled. An older part: a marble in a Stopper shows an answer now." },
  { kind: "switch", name: "Switch", does: "Click it while the machine runs to pull its cord. An older part: a source has its own light bulb now." },
  { kind: "trigger", name: "Trigger", does: "A marble falls through it and pulls its cord. An older part: it works, but you can't add more." },
  { kind: "tally", name: "Tally", does: "Counts the marbles that fall through it. An older part: use Flippers to count." },
];
export const ALL_PARTS = [...PARTS, ...OLD];
export const PART = Object.fromEntries(ALL_PARTS.map((p) => [p.kind, p]));
export const isOld = (design) => design.cords.length > 0 || [...design.parts.values()].some((p) => OLD.some((q) => q.kind === p.kind));
