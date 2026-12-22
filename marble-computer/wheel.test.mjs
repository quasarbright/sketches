import { test } from "node:test";
import assert from "node:assert/strict";
import { Wheel } from "./wheel.js";

const pad = (x, y, more = {}) => ({ deltaX: x, deltaY: y, wheelDeltaX: -3 * x, wheelDeltaY: -3 * y, deltaMode: 0, ...more });
const notch = (n, more = {}) => ({ deltaX: 0, deltaY: 100 * n, wheelDeltaX: 0, wheelDeltaY: -120 * n, deltaMode: 0, ...more });
const swipe = (events, w = new Wheel(), t = 0) => events.map((e) => w.read(e, (t += 16)));

test("a swipe only looks around, whichever way it goes", () => {
  for (const s of [[pad(12, 0), pad(30, 0), pad(40, 0)], [pad(0, 8), pad(0, 40), pad(0, 1)], [pad(3, 5), pad(20, 0), pad(0, -100)]]) {
    assert.deepEqual([...new Set(swipe(s).map((r) => r.does))], ["orbit"]);
  }
});
test("the slow tail of a swipe never turns into a zoom", () => {
  const tail = [pad(20, 40), ...Array.from({ length: 60 }, (_, i) => (i % 2 ? pad(1, 0) : { deltaX: 0, deltaY: 1, wheelDeltaX: 0, wheelDeltaY: 0, deltaMode: 0 }))];
  assert.ok(swipe(tail).every((r) => r.does === "orbit"));
});
test("shift makes a swipe pan", () => assert.equal(swipe([pad(10, 4, { shiftKey: true })])[0].does, "pan"));
test("one wild event can't throw the camera", () => {
  assert.equal(swipe([pad(900, 900)])[0].x, -80);
  assert.ok(swipe([{ ...pad(0, 400), ctrlKey: true }])[0].by < 1.2);
  assert.ok(swipe([notch(20)])[0].by < 1.3);
});
test("a pinch zooms, in the direction of the fingers", () => {
  assert.ok(swipe([{ ...pad(0, -6), ctrlKey: true }])[0].by < 1);
  assert.ok(swipe([{ ...pad(0, 6), ctrlKey: true }])[0].by > 1);
});
test("a mouse wheel zooms, also with shift, on a Mac, and in lines", () => {
  const all = [notch(1), notch(-1), { ...notch(0), deltaX: 100, wheelDeltaX: -120, shiftKey: true }, { ...notch(0), deltaY: 4.000244140625, wheelDeltaY: -120 }, { deltaX: 0, deltaY: 3, deltaMode: 1 }];
  for (const e of all) { const r = swipe([e])[0]; assert.equal(r.does, "zoom"); assert.ok(Math.abs(Math.log(r.by)) > 0.1); }
});
test("a new gesture is looked at afresh", () => {
  const w = new Wheel();
  assert.equal(w.read(pad(5, 5), 0).does, "orbit");
  assert.equal(w.read(notch(1), 1000).does, "zoom");
});
