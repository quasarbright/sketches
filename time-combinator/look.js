// Every color in the game's art, dark and bright, and where the robot sits in its tile. Nothing here draws.
// The page's own colors (text, buttons, screens) are at the top of style.css.
const BRIGHT = {
  // the two colors of things that open doors, and the green of battery doors: `on` is lit up,
  // `mid` is the resting face, `dark` its shadow, `pale` a light marking on it, `bed` the sunken floor of a socket
  // or lock, `core` the thin light down the middle of a lit cable (a tint, never white, or it stops looking neon: Mike), `dim` anything switched off and `cable` a cable that's off. On glows a little, off is clearly dimmer (Mike)
  sets: [
    { main: "#0d9488", mid: "#14a89b", dark: "#0b5f59", pale: "#d3fbf5", on: "#2ce8cb", core: "#a5fff0", cable: "#0b5f59", dim: "#0b5f59", bed: "#d3fbf5" },
    { main: "#2f55e6", mid: "#4168f5", dark: "#1c3497", pale: "#dde5ff", on: "#3f78ff", core: "#8db0ff", cable: "#1c3497", dim: "#1c3497", bed: "#dde5ff" },
    { main: "#3f8f1f", mid: "#55a832", dark: "#28610f", pale: "#e4f8d8", on: "#7dea45", core: "#d2ffb5", cable: "#28610f", dim: "#28610f", bed: "#e4f8d8" },
    { main: "#6b7a92", mid: "#8595ae", dark: "#46546a", pale: "#ffffff", on: "#ffffff", core: "#c9d8ee", cable: "#46546a", dim: "#46546a", bed: "#ffffff" }, // the battery in the wall that's always on
  ],
  // the past selves' colors, as numbers on the timeline and tracks: hsl(hue, this)
  selfInk: "75%, 50%",
  // the timeline: how strong the turns to come are, and the page color laid over the ones after now
  later: .28, forecast: "8c",
  room: {
    outside: "#c3ccd7", floor: "#f3f5f8", floorAlt: "#ebeff3", seam: "#dbe1e8", wallShade: "rgba(45,62,88,.2)",
    cap: "#64748c", capSide: "#46546a", capEdge: "#2a3445", capLight: "#94a5bd", drop: "rgb(173,184,198)",
    mortar: "#77869b", bricks: ["#a3b1c4", "#aebbcc", "#a9b6c8"], foot: "#3a475c", brickShade: "rgba(20,30,46,.28)",
  },
  future: { soft: .2, line: .85, core: .3, off: "#e0102f" }, // the line of where a past self is going
  shadow: "rgba(30,42,62,.24)",
  steel: { side: "#9aa8ba", rim: "#c9d2dd", barrel: "#8593a8", turned: "#a9b7cb" },
  door: { way: "#e9eef4", shade: "rgba(35,50,72,.2)", lamp: "#b8ff9c" },
  exit: { frame: "#1d2736", light: ["#ffe9a8", "#fff8dc"], floor: "#f3cf7c", sign: "#ffffff", lamp: "#6df59a", steel: { face: "#aebaca", edge: "#7c8ba1", light: "#cfd8e3" } },
  portal: { hole: "#1e1145", text: "#efe6ff", glow: "124,58,237", rim: ["#6d28d9", "#a855f7", "#f0dcff"], goo: { side: "#5322a0", top: "#6b31bd" }, hatch: { lid: "#776c93", lite: "#aca2c8", glint: "#dcd4f0", seam: "#443a5e", rim: "#4b4166" }, wreck: { soot: "rgba(24,22,28,.3)", frame: "#4a4a52", ring: "#6a6176", frameLight: "#77767f", crack: "#1c1a1f", pit: "#0d0b10", side: "#0f0d12", blade: "#3a363f", bladeLight: "#7b747f", edge: "#15131a" } }, // hatch: over one that has no power
  locker: { hole: "#0d2a14", text: "#e6ffdc", rim: ["#33b01c", "#6fdc4b", "#e0ffd4"], goo: ["#3f8f34", "#2f7a26"], late: "#ff5c72", tray: "#16291b", groove: "#274330", still: "#4d7f50" }, // a portal for batteries: the green of their charge, not of the doors (Mike)
  battery: { case: "#ffffff", body: "#121a26", nub: "#b9c6d8", charge: "#6fdc4b", shine: "rgba(255,255,255,.35)", text: "#ffffff", textEdge: "#0b1a08" },
  slot: "#0e1624",
  key: { edge: "#7a5210", face: "#ffcf4d", shine: "#ffe69a" },
  crate: { side: "#c4601a", rim: "#ffa54a", top: "#f0872a", grip: "#7c380a", rib: "#a94e12" },
  jam: { side: "#b3001f", rim: "#ff5468", top: "#f5102f", grip: "#5e0010", rib: "#8c0018" }, // a crate two people push at once
  crumble: { hole: "#1a1613", wall: "#6d6255", wallEdge: "#3a332c", side: "#8d7f6a", slab: ["#cdbfa6", "#c2b399", "#d6c9b2"] },
  belt: { edge: "#66758a", bed: "#39445a", arrow: "#c5cfdb" },
  cell: { frame: "#1d2736", empty: "#46566c" },
  start: "#93a1b4",
  gate: { bar: "#5d6c81", shut: "#2a3445", sign: "#1d2736", signText: "#ffffff" },
  screen: { frame: "#e6ecf3", glass: "#0e1624", lit: "#8df3ff", unlit: "#1b2f44" },
  // `lamp` is the light on the antenna of the robot you're moving, and `glow` round it
  robot: { sat: 78, light: 65, metal: "#5d6c81", face: "#0e1624", eyes: "#ffffff", lamp: "#ffab1a", glow: "255,170,30", glowing: .55 },
  cable: { case: "#17202e" },
  lines: ["#00b8a6", "#2b5cff", "#38b016"], // on the timeline, while a color's doors are open
  sign: { back: "#ffffff", edge: "#8493a8", wait: "#ffffff", waitEdge: "rgba(14,22,36,.62)", held: (S) => S.main },
};
// a plate that's up (`well`, `face`, `top`) and the arrows of a belt that's stopped
for (const s of BRIGHT.sets) Object.assign(s, { well: s.dark, face: s.main, top: s.mid, arrow: s.dark, railOff: s.dark });
const S = BRIGHT.sets;
const DARK = {
  ...BRIGHT,
  sets: [
    { ...S[0], cable: "#0c5955", dim: "#0c5955", bed: "#123a3c", railOff: "#123a3c", well: "#0f4948", face: "#0b5f59", top: S[0].main, arrow: "#0e4e4c" },
    { ...S[1], cable: "#1c328e", dim: "#1c328e", bed: "#1c2a5c", railOff: "#1c2a5c", well: "#1c2e74", face: "#1c3497", top: S[1].main, arrow: "#1c307c" },
    { ...S[2], cable: "#275c11", dim: "#275c11", bed: "#21401a", railOff: "#21401a", well: "#244d16", face: "#28610f", top: S[2].main, arrow: "#255214" },
    { ...S[3], main: "#8fa3c2", cable: "#3a465a", dim: "#3a465a", on: "#e8f1ff", core: "#8fb4ea" },
  ],
  selfInk: "85%, 74%", later: .42, forecast: "4d",
  room: {
    outside: "#0f141d", floor: "#232c3b", floorAlt: "#1f2734", seam: "#2e394b", wallShade: "rgba(0,0,0,.3)",
    cap: "#4d5b74", capSide: "#2d384b", capEdge: "#05080d", capLight: "#7f90ad", drop: "#090c12",
    mortar: "#1b2331", bricks: ["#36435b", "#3f4d68", "#3a4862"], foot: "#111824", brickShade: "rgba(20,30,46,.28)",
  },
  future: { soft: .2, line: .8, core: .35, off: "#ff3b4e" },
  portal: { ...BRIGHT.portal, hatch: { lid: "#3a3253", lite: "#665990", glint: "#9184bd", seam: "#17122a", rim: "#5a4f7a" }, wreck: { soot: "rgba(0,0,0,.5)", frame: "#34343c", ring: "#5b5268", frameLight: "#5c5b66", crack: "#0a090c", pit: "#060508", side: "#070609", blade: "#3a363d", bladeLight: "#7d7580", edge: "#121014" } },
  shadow: "rgba(0,0,0,.4)",
  steel: { ...BRIGHT.steel, side: "#3a465a", rim: "#5b6a83", barrel: "#77869e" },
  door: { ...BRIGHT.door, way: "#2a3547" },
  exit: { ...BRIGHT.exit, frame: "#3d4b63", steel: { face: "#8292ab", edge: "#55647d", light: "#a6b4c9" } },
  crumble: { hole: "#07080b", wall: "#3b352f", wallEdge: "#1c1916", side: "#4d453b", slab: ["#8f8371", "#847866", "#998d7b"] },
  locker: { ...BRIGHT.locker, goo: ["#245c22", "#1b4a1b"] },
  belt: { ...BRIGHT.belt, edge: "#5b6a83", bed: "#121925" },
  start: "#7384a0",
  screen: { ...BRIGHT.screen, frame: "#a9b7cc" },
  robot: { ...BRIGHT.robot, lamp: "#ffd98f", glow: "255,186,84", glowing: .5 },
  cable: { ...BRIGHT.cable, case: "#070b12" },
  lines: ["#2ce8cb", "#3f78ff", "#7dea45"],
  sign: { back: "#0e1624", edge: "#45536b", wait: "#ffffff", waitEdge: "rgba(14,22,36,.62)", held: (S) => S.on },
};
// the look being drawn now: everything reads its colors from here as it draws, so it can change at any time
export const K = {};
export const setLook = (name) => Object.assign(K, name === "bright" ? BRIGHT : DARK);
setLook(document.documentElement.dataset.look);
// Where things sit in a tile: the robot is front on in the middle of its square. The cables that run sideways are on
// `track`, plates sit `plate` lower than their drawing, and the middle of a robot is at `mid`.
export const STAND = { at: .5, track: .57, plate: .04, mid: .52 };
// what the screens on the robot say: "lived" is how many turns that robot has lived, "turn" the level's turn
export const CHEST = "lived";
