// Every screen has its own address: time-combinator/borrow is the level called Borrow, time-combinator/levels the list.
// The site only serves files, so each address has a small page that sends you into the game (tools/pages.mjs writes them).
//
// To add a level: nothing to do here, just run `node time-combinator/tools/pages.mjs` (engine.test.mjs fails until you do).
// To add a screen: put it in SCREENS, run the same tool, and let main.js's showScreen show it.
export const SCREENS = { levels: "Levels", editor: "Level editor" }; // address: what the tab says
// names no level may have, for screens that are still being made
export const KEPT = ["gym"];
// the address comes from the name players see, not from the id
export const slugOf = (lv) => lv.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
