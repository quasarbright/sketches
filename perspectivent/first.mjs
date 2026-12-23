// Picks the place this visit opens in, before three.js has even loaded, and shows its picture,
// blurred, until the real thing is drawn.
import { PLACES, pickPlace } from "./places.mjs";

export const store = {
  get: (k) => { try { return localStorage.getItem("perspectivent:" + k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem("perspectivent:" + k, v); } catch {} },
};
// places this device was too slow for (see `pace` in main.mjs)
export const slowPlaces = () => (store.get("slow") ?? "").split(",").filter(Boolean);
export const first = pickPlace(new URLSearchParams(location.search).get("place"), store.get("last"), slowPlaces());
store.set("last", first);
document.body.dataset.place = first;
document.getElementById("poster").style.backgroundImage = `url(places/${first}.webp)`;
PLACES.find((p) => p.id === first).load(); // start fetching it now
