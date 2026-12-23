// the places you can be in, and which one opens
export const PLACES = [
  { id: "square", name: "Italian square", load: () => import("./worlds/square.mjs") },
  { id: "shrine", name: "Shrine path", load: () => import("./worlds/shrine.mjs") },
  { id: "tracks", name: "Train tracks", load: () => import("./worlds/tracks.mjs") },
];

// A link can name a place (?place=shrine). Otherwise it's a random one, never the one you had last
// time, and never one this device was too slow for (unless that leaves nothing to pick from).
export function pickPlace(asked, last, slow = [], random = Math.random) {
  const ids = PLACES.map((p) => p.id);
  if (ids.includes(asked)) return asked;
  const fresh = ids.filter((id) => id !== last), ok = fresh.filter((id) => !slow.includes(id));
  const from = ok.length ? ok : fresh;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
}
export const nextPlace = (id) => PLACES[(PLACES.findIndex((p) => p.id === id) + 1) % PLACES.length].id;
