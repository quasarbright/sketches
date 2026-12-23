// Every color in the game's art, dark and bright, and where the robot sits in its tile. Nothing here draws.
// The page's own colors (text, buttons, screens) are at the top of style.css.
const BRIGHT = {
  // the two colors of things that open doors, and the green of battery doors: `on` is lit up,
  // `mid` is the resting face, `dark` its shadow, `pale` a light marking on it, `cable` a cable that's
  // off, and `rim` and `bed` an empty socket
  sets: [
    { main: "#0d9488", mid: "#14a89b", dark: "#0b5f59", pale: "#d3fbf5", on: "#5eead4", cable: "#0b5f59", rim: "#0d9488", bed: "#d3fbf5" },
    { main: "#2f55e6", mid: "#4168f5", dark: "#1c3497", pale: "#dde5ff", on: "#9db5ff", cable: "#1c3497", rim: "#2f55e6", bed: "#dde5ff" },
    { main: "#3f8f1f", mid: "#55a832", dark: "#28610f", pale: "#e4f8d8", on: "#a6ec7f", cable: "#28610f", rim: "#3f8f1f", bed: "#e4f8d8" },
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
  shadow: "rgba(30,42,62,.24)",
  plate: { side: "#9aa8ba", rim: "#c9d2dd" },
  door: { sill: "#c2ccd8", way: "#e9eef4", shade: "rgba(35,50,72,.2)", post: "#5d6c81", postLight: "#8a99ad", lamp: "#b8ff9c" },
  exit: { frame: "#1d2736", light: ["#ffe9a8", "#fff8dc", "#ffffff"], sign: "#ffffff" },
  portal: { hole: "#1e1145", text: "#efe6ff", glow: "124,58,237", rim: ["#6d28d9", "#a855f7", "#f0dcff"] },
  battery: { case: "#ffffff", body: "#121a26", gold: "#ffc93d", tip: "#e0a526", charge: "#6fdc4b", shine: "rgba(255,255,255,.35)", text: "#ffffff", textEdge: "#0b1a08" },
  slot: "#0e1624",
  lock: { side: "#8796a9", face: "#dfe5ec", hole: "#f3f5f8" },
  key: { edge: "#7a5210", face: "#ffcf4d" },
  crate: { side: "#c4601a", rim: "#ffa54a", top: "#f0872a", grip: "#7c380a", rib: "#a94e12" },
  belt: { edge: "#66758a", bed: "#39445a", arrow: "#c5cfdb" },
  cell: { frame: "#1d2736", empty: "#46566c" },
  start: "#93a1b4",
  gate: { bar: "#5d6c81", shut: "#2a3445", sign: "#1d2736", signText: "#ffffff" },
  screen: { frame: "#e6ecf3", glass: "#0e1624", lit: "#8df3ff", unlit: "#1b2f44", backGlass: "rgba(160,110,255,.35)", backLit: "#e2ccff" },
  robot: { sat: 78, light: 65, tire: "#1c2432", tread: "#66758c", hub: "#c5cfdb", metal: "#3d4a5f", face: "#141b2c", eyes: "#eafcff", outline: "#111827", halo: "#ffffff" },
  cable: { case: "#17202e", core: "#ffffff" },
  badge: { rim: "#ffffff", bolt: "#ffd23f", text: "#ffffff" },
};
const S = BRIGHT.sets;
const DARK = {
  ...BRIGHT,
  sets: [
    { ...S[0], cable: "#0f7d74", rim: "#0f7d74", bed: "#123a3c" },
    { ...S[1], cable: "#3350cf", rim: "#3350cf", bed: "#1c2a5c" },
    { ...S[2], cable: "#3c8420", rim: "#3c8420", bed: "#21401a" },
  ],
  selfInk: "85%, 74%", later: .6, forecast: "4d",
  room: {
    outside: "#0f141d", floor: "#232c3b", floorAlt: "#1f2734", seam: "#2e394b", wallShade: "rgba(0,0,0,.3)",
    cap: "#4d5b74", capSide: "#2d384b", capEdge: "#05080d", capLight: "#7f90ad", drop: "#090c12",
    mortar: "#1b2331", bricks: ["#36435b", "#3f4d68", "#3a4862"], foot: "#111824", brickShade: "rgba(20,30,46,.28)",
  },
  shadow: "rgba(0,0,0,.4)",
  plate: { side: "#3a465a", rim: "#5b6a83" },
  door: { ...BRIGHT.door, sill: "#171e2b", way: "#2a3547" },
  exit: { ...BRIGHT.exit, frame: "#3d4b63" },
  lock: { ...BRIGHT.lock, side: "#3a465a", face: "#5b6a83" },
  belt: { ...BRIGHT.belt, edge: "#5b6a83", bed: "#121925" },
  start: "#7384a0",
  screen: { ...BRIGHT.screen, frame: "#a9b7cc" },
  robot: { ...BRIGHT.robot, tire: "#4b5a72", tread: "#a3b3c9" },
  cable: { ...BRIGHT.cable, case: "#070b12" },
};
// the look being drawn now: everything reads its colors from here as it draws, so it can change at any time
export const K = {};
export const setLook = (name) => Object.assign(K, name === "bright" ? BRIGHT : DARK);
setLook(document.documentElement.dataset.look);
// Where things touch the ground, in tiles from the top of one: the robot is drawn at `size`, with the bottom of
// its wheel on `at`; its tracks, `trackWidth` wide, and the cables that run sideways are on `track`; plates sit
// `plate` lower than their drawing. `foot` is where the wheel ends in the robot's own drawing.
export const STAND = { size: .86, at: .6, foot: .955, track: .57, trackWidth: .27, plate: .04 };
// what the screens on the robot say: "lived" is how many turns that robot has lived, "turn" the level's turn
export const CHEST = "lived";
