// A look test: the same game seen in 3D. ?view=tilt looks from the front with rows and columns straight; ?view=iso is true
// isometric. What lies flat (floor, cables, sockets, locks, portals, belts, the line of time) is the 2D board itself, laid on
// the floor and over the walls. What stands up (walls, doors, crates, robots, plates, the exit) is built here.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { K, LAB, tile, badge, clockOf } from "./skins.js";
import { digits } from "./guys.js";

const ISO = new URLSearchParams(location.search).get("view") === "iso";
const WALL = ISO ? .22 : .27, LEAN = ISO ? -.12 : -.42, PITCH = ISO ? Math.atan(Math.SQRT1_2) : 54 * Math.PI / 180, YAW = ISO ? Math.PI / 4 : 0, CAP = .34;
const paint = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const lit = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });

export function make(board) {
  const wrap = board.parentElement, gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.domElement.id = "view3d"; Object.assign(gl.domElement.style, { position: "absolute", inset: 0, pointerEvents: "none" }); wrap.append(gl.domElement);
  board.style.visibility = "hidden";
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200), dir = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH));
  const right = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW)), up = dir.clone().cross(right);
  let scene, room, level = null, texB, bw = 0, bh = 0, geoKey = "", things = {}, robots = new Map(), sprites = [], used = 0;

  // ---- the room, once per level ----
  function build(L, wires) {
    scene = new THREE.Scene(); robots = new Map(); sprites = []; things = { doors: [], plates: [], crates: [] };
    scene.add(new THREE.HemisphereLight("#dfe9ff", K.light ? "#8c99ad" : "#46546c", K.light ? 1.75 : 1.9));
    const sun = new THREE.DirectionalLight("#fff", K.light ? 1.25 : 1.7), mid = new THREE.Vector3(L.w / 2, 0, L.h / 2), R = Math.max(L.w, L.h) * .75 + 1;
    sun.position.copy(mid).add(new THREE.Vector3(-3, 9, ISO ? 1.5 : 3)); sun.target.position.copy(mid); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0008; Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: .1, far: 40 }); scene.add(sun, sun.target);
    const at = (x, y) => (x < 0 || y < 0 || x >= L.w || y >= L.h ? "wall" : L.tiles[y * L.w + x]), open = (x, y) => !["wall", "cell"].includes(at(x, y));
    // solid where a wall is between rooms or carries a cable; elsewhere only a rim around the rooms, like the flat version
    const ray = (x, y, dx, dy) => { for (x += dx, y += dy; x >= 0 && y >= 0 && x < L.w && y < L.h; x += dx, y += dy) if (open(x, y)) return true; return false; };
    const on = new Set(wires.flatMap(([, a, b]) => [a, b])), inside = (x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h, carried = (x, y) => inside(x, y) && !open(x, y) && on.has(y * L.w + x), whole = (x, y) => inside(x, y) && !open(x, y) && (at(x, y) === "cell" || (open(x - 1, y) && open(x + 1, y)) || (open(x, y - 1) && open(x, y + 1)) || (ray(x, y, 1, 0) && ray(x, y, -1, 0) && ray(x, y, 0, 1) && ray(x, y, 0, -1)));
    const cuts = [0, CAP, 1 - CAP, 1], solid = (X, Y) => { // X, Y in thirds of a tile
      const x = Math.floor(X / 3), y = Math.floor(Y / 3), i = X - x * 3 - 1, j = Y - y * 3 - 1; if (open(x, y)) return false; if (whole(x, y)) return true;
      const near = (X, Y) => open(X, Y) || whole(X, Y); if ((i && near(x + i, y)) || (j && near(x, y + j)) || (i && j && near(x + i, y + j))) return true;
      // under a cable outside the rooms: just enough wall to carry it
      return carried(x, y) && (!i && !j || !(i && j) && carried(x + i, y + j)); };
    const pos = (X) => Math.floor(X / 3) + cuts[X - Math.floor(X / 3) * 3];
    const tops = quads(), sides = quads(), skin = quads(), rims = quads();
    for (let Y = -3; Y < L.h * 3 + 3; Y++) for (let X = -3; X < L.w * 3 + 3; X++) {
      if (!solid(X, Y)) continue; const x0 = pos(X), x1 = pos(X + 1), y0 = pos(Y), y1 = pos(Y + 1), H = WALL;
      tops.add([x0, H, y1], [x1, H, y1], [x1, H, y0], [x0, H, y0], [0, 1, 0]); skin.add([x0, H + .004, y1], [x1, H + .004, y1], [x1, H + .004, y0], [x0, H + .004, y0], [0, 1, 0], [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]);
      const e = .004, low = (dx, dy) => (open(Math.floor((X + dx) / 3), Math.floor((Y + dy) / 3)) ? 0 : -.3);
      // the sides carry whatever crosses the edge straight down, so a cable climbs the wall
      const side = (a, b, n, dx, dy) => { const l = low(dx, dy), u = [Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])], s0 = n[0] ? a[1] : a[0], s1 = n[0] ? b[1] : b[0];
        sides.add([a[0], l, a[1]], [b[0], l, b[1]], [b[0], H, b[1]], [a[0], H, a[1]], n, [[s0, l], [s1, l], [s1, H], [s0, H]]);
        const w = .05, h = H + .002; rims.add([a[0], h, a[1]], [b[0], h, b[1]], [b[0] - n[0] * w, h, b[1] - n[2] * w], [a[0] - n[0] * w, h, a[1] - n[2] * w], [0, 1, 0]);
        const p = (q) => [q[0] - n[0] * .012, q[1] - n[2] * .012], A = p(a), B = p(b); skin.add([a[0] + n[0] * e, Math.max(0, l), a[1] + n[2] * e], [b[0] + n[0] * e, Math.max(0, l), b[1] + n[2] * e], [b[0] + n[0] * e, H, b[1] + n[2] * e], [a[0] + n[0] * e, H, a[1] + n[2] * e], n, [A, B, B, A]); };
      if (!solid(X, Y + 1)) side([x0, y1], [x1, y1], [0, 0, 1], 0, 1); if (!solid(X, Y - 1)) side([x1, y0], [x0, y0], [0, 0, -1], 0, -1); if (!solid(X + 1, Y)) side([x1, y1], [x1, y0], [1, 0, 0], 1, 0); if (!solid(X - 1, Y)) side([x0, y0], [x0, y1], [-1, 0, 0], -1, 0);
    }
    const brick = paint(256, 128, (c) => { c.fillStyle = LAB.mortar; c.fillRect(0, 0, 256, 128); for (let k = 0; k < 4; k++) for (let i = -1; i < 3; i++) { c.fillStyle = LAB.bricks[(k * 2 + i + 3) % 3]; c.fillRect(i * 128 + (k % 2 ? 64 : 0) + 3, k * 32 + 3, 122, 26); } });
    brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.repeat.set(1, 1 / .56);
    const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !!o.cast; m.receiveShadow = o.get !== false; scene.add(m); return m; };
    add(tops.geo(), lit(LAB.cap), { cast: true }); add(rims.geo(), lit(LAB.edge)); add(sides.geo(), lit("#fff", { map: brick }), { cast: true });
    texB = new THREE.CanvasTexture(board); texB.colorSpace = THREE.SRGBColorSpace; texB.anisotropy = 8; texB.generateMipmaps = false; texB.minFilter = THREE.LinearFilter; bw = board.width; bh = board.height;
    const flat = new THREE.MeshBasicMaterial({ map: texB, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), toBoard = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / L.w, 1 - u.getY(i) / L.h); return g; };
    const floor = quads(), over = quads();
    const u = 64, ground = paint(L.w * u, L.h * u, (c) => { c.scale(u, u); for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (open(x, y)) { c.save(); c.translate(x, y); if (at(x, y) === "door") { c.fillStyle = LAB.bayIn; c.fillRect(0, 0, 1, 1); } else K.world.floor(c, x, y); c.restore(); } });
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (open(x, y)) for (const [q, h] of [[floor, 0], [over, .003]]) q.add([x, h, y + 1], [x + 1, h, y + 1], [x + 1, h, y], [x, h, y], [0, 1, 0], [[x, y + 1], [x + 1, y + 1], [x + 1, y], [x, y]]);
    add(toBoard(floor.geo()), lit("#fff", { map: ground, emissive: "#fff", emissiveMap: ground, emissiveIntensity: K.light ? 0 : .25 })); add(toBoard(over.geo()), flat, { get: false }).renderOrder = 1; add(toBoard(skin.geo()), flat, { get: false }).renderOrder = 1;
    // ---- what stands on it ----
    const box = (w, h, d, r, mat) => { const m = new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 4, r) : new THREE.BoxGeometry(w, h, d), mat); m.castShadow = m.receiveShadow = true; return m; }, cyl = (r, h, mat, r2 = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, 48), mat); m.castShadow = m.receiveShadow = true; return m; };
    L.tiles.forEach((t, i) => {
      const x = i % L.w + .5, z = Math.floor(i / L.w) + .5, S = K.sets[Math.max(0, L.color?.[i] ?? 0)], g = new THREE.Group(); g.position.set(x, 0, z);
      if (t === "door") {
        // a block with ribs that drops into the floor: it reads as shut from any side, whichever way the hall runs
        const ribs = (dark) => paint(192, 192, (c) => { c.scale(192, 192); c.fillStyle = dark ? S.main : S.mid; c.fillRect(0, 0, 1, 1); for (let y = .1; y < .95; y += .2) { c.fillStyle = S.dark; c.fillRect(.08, y, .84, .05); c.fillStyle = S.on; c.globalAlpha = .55; c.fillRect(.08, y + .05, .84, .03); c.globalAlpha = 1; } c.strokeStyle = S.on; c.lineWidth = .05; c.strokeRect(.025, .025, .95, .95); });
        const m = lit("#fff", { map: ribs(true) }), slab = new THREE.Mesh(new THREE.BoxGeometry(.9, .32, .9), [m, m, lit("#fff", { map: ribs(false) }), m, m, m]); slab.castShadow = slab.receiveShadow = true; g.add(slab);
        const frame = quads(); for (const [x0, z0, x1, z1] of [[-.5, -.5, .5, -.44], [-.5, .44, .5, .5], [-.5, -.44, -.44, .44], [.44, -.44, .5, .44]]) frame.add([x0, .008, z1], [x1, .008, z1], [x1, .008, z0], [x0, .008, z0], [0, 1, 0]);
        const f = new THREE.Mesh(frame.geo(), new THREE.MeshBasicMaterial({ color: S.main })); f.renderOrder = 2; g.add(f); things.doors.push([i, slab]);
      } else if (t === "plate") {
        const base = cyl(.44, .05, lit(LAB.rim), .42), cap = cyl(.34, .12, lit(S.mid), .32), top = cyl(.24, .005, lit(S.on)); base.position.y = .025; cap.add(top); top.position.y = .061; g.add(base, cap); things.plates.push([i, cap, S]);
      } else if (t === "goal") {
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(.92, .92), new THREE.MeshBasicMaterial({ map: paint(128, 128, (c) => { c.fillStyle = LAB.goalFrame; c.fillRect(0, 0, 128, 128); [["#ffe9a8", 12], ["#fff8dc", 24], ["#fff", 38]].forEach(([f, q]) => { c.fillStyle = f; c.fillRect(q, q, 128 - q * 2, 128 - q * 2); }); }) })); pad.rotation.x = -Math.PI / 2; pad.position.y = .008; g.add(pad);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .75, 40, 1, true), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: K.light ? THREE.NormalBlending : THREE.AdditiveBlending, map: paint(4, 64, (c) => { const q = c.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, "rgba(255,238,180,0)"); q.addColorStop(1, "rgba(255,238,180,.55)"); c.fillStyle = q; c.fillRect(0, 0, 4, 64); }) })); beam.position.y = .39; beam.renderOrder = 3; g.add(beam);
        const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: paint(192, 84, (c) => { c.fillStyle = "#1d2736"; c.beginPath(); c.roundRect(2, 2, 188, 80, 16); c.fill(); c.fillStyle = "#fff"; c.font = "700 54px Outfit, system-ui"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("EXIT", 96, 45); }) })); sign.scale.set(.62, .27, 1); sign.position.y = .92; sign.renderOrder = 6; g.add(sign);
      } else return;
      scene.add(g);
    });
    for (const _ of L.crates || []) { const g = new THREE.Group(), b = box(.8, .56, .8, .07, lit("#d9701f")), l = box(.84, .12, .84, .05, lit("#ffa54a")), n = box(.6, .02, .6, .01, lit("#f0872a")); b.position.y = .28; l.position.y = .6; n.position.y = .665; g.add(b, l, n); for (const a of [0, 1, 2, 3]) { const h = box(.26, .09, .02, .01, lit("#7c380a")); h.position.set(Math.sin(a * Math.PI / 2) * .4, .36, Math.cos(a * Math.PI / 2) * .4); h.rotation.y = a * Math.PI / 2; g.add(h); } scene.add(g); things.crates.push(g); }
    const q = clockOf(L);
    if (q) { const c = document.createElement("canvas"); c.width = Math.round(q.w * 160); c.height = 86; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t }), e = lit(LAB.bezel), b = new THREE.Mesh(new THREE.BoxGeometry(q.w, .54, .1), [e, e, e, e, m, e]); b.castShadow = true; b.rotation.x = LEAN; b.position.set(q.x, WALL + .24, Math.floor(q.tiles[0] / L.w) + .72); scene.add(b); things.clock = { c, t, w: q.w, last: "" }; }
    fit(tops.P); level = L;
  }
  // the whole building, as large as the space allows
  let view = null;
  function fit(P) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; const p = new THREE.Vector3();
    for (let i = 0; i < P.length; i += 3) for (const h of [-.3, WALL, .6]) { p.set(P[i], h, P[i + 2]); const u = p.dot(right), v = p.dot(up); a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v); }
    view = { a: a - .06, b: b + .06, c: c - .06, d: d + (ISO ? .06 : .2) };
  }
  // flat pictures that always face you: loose and held items, and tags
  const pics = new Map(), pic = (id, w, h, f) => { if (!pics.has(id)) pics.set(id, paint(w, h, f)); return pics.get(id); };
  function sprite(tex, x, y, z, w, h, o = 1, order = 5) {
    let s = sprites[used++]; if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); sprites.push(s); }
    if (s.parent !== scene) scene.add(s); s.visible = true; if (s.material.map !== tex) { s.material.map = tex; s.material.needsUpdate = true; } s.material.opacity = o; s.material.depthTest = true; s.scale.set(w, h, 1); s.position.set(x, y, z); s.renderOrder = order; return s;
  }
  const glow = paint(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,196,96,.75)"); g.addColorStop(.4, "rgba(255,180,80,.3)"); g.addColorStop(1, "rgba(255,170,60,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const battery = (n, max) => pic(`b${n},${max}`, 192, 192, (c) => tile(c, "battery", 0, 0, 192, { power: n, max, bare: true })), keyPic = () => pic("k", 192, 192, (c) => tile(c, "key", 0, 0, 192, { bare: true }));

  function robot(id) {
    if (robots.has(id)) return robots.get(id);
    const g = new THREE.Group(), body = new THREE.Group(), shell = lit("#fff"), arm = lit("#fff"), dark = lit("#5a6a82"), all = [shell, arm, dark];
    const M = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; body.add(m); return m; };
    M(new RoundedBoxGeometry(.54, .5, .42, 5, .14), shell, 0, .46, 0); for (const s of [-1, 1]) M(new RoundedBoxGeometry(.08, .17, .16, 3, .035), arm, s * .3, .42, 0);
    const wheel = M(new THREE.CylinderGeometry(.145, .145, .13, 28), lit(LAB.tire), 0, .145, 0); wheel.rotation.z = Math.PI / 2; all.push(wheel.material); const hub = M(new THREE.CylinderGeometry(.08, .08, .14, 20), lit("#c5cfdb"), 0, .145, 0); hub.rotation.z = Math.PI / 2; all.push(hub.material);
    M(new THREE.CylinderGeometry(.018, .018, .12, 8), dark, 0, .75, 0); const bulb = M(new THREE.SphereGeometry(.05, 20, 14), new THREE.MeshLambertMaterial(), 0, .83, 0); all.push(bulb.material);
    const sc = [0, 1].map((k) => { const c = document.createElement("canvas"); c.width = 160; c.height = 160; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(.4, .4), new THREE.MeshBasicMaterial({ map: t, transparent: true })); m.position.set(0, .465, k ? -.213 : .213); if (k) m.rotation.y = Math.PI; body.add(m); all.push(m.material); return { c, t, last: "" }; });
    g.add(body); scene.add(g); const r = { g, body, shell, arm, bulb, wheel, sc, all, yaw: null, t: 0 }; robots.set(id, r); return r;
  }
  function face(r, show, hue) {
    const blink = performance.now() % 3900 < 130, id = show + "," + blink;
    r.sc.forEach((q, k) => { if (q.last === (k ? String(show) : id)) return; q.last = k ? String(show) : id; const c = q.c.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 160, 160); c.scale(400, 400);
      c.fillStyle = "#0e1624"; c.beginPath(); c.roundRect(.03, .2, .34, .175, .04); c.fill(); digits(c, String(show), .2, .2875, .13, "#8df3ff", "#1b2f44");
      if (k) { c.fillStyle = "rgba(10,16,30,.35)"; for (const y of [.05, .095, .14]) { c.beginPath(); c.roundRect(.1, y, .2, .022, .011); c.fill(); } }
      else { c.fillStyle = "#141b2c"; c.beginPath(); c.roundRect(.03, .02, .34, .145, .06); c.fill(); c.fillStyle = "#eafcff"; for (const s of [-1, 1]) { c.beginPath(); c.roundRect(.2 + s * .08 - .027, blink ? .085 : .05, .054, blink ? .018 : .085, .024); c.fill(); } }
      q.t.needsUpdate = true; });
  }

  // d: L, wires, g (the frame shown), lift(i), crates, robots, loose, tags, clock
  function draw(d) {
    const { L } = d; if (level !== L) build(L, d.wires);
    if (bw !== board.width || bh !== board.height) { texB.dispose(); bw = board.width; bh = board.height; } texB.needsUpdate = true;
    const W = wrap.clientWidth, H = wrap.clientHeight, dpr = Math.min(3, devicePixelRatio || 1), id = [W, H, dpr].join();
    if (id !== geoKey) { geoKey = id; gl.setPixelRatio(dpr); gl.setSize(W, H); }
    const px = Math.min(W / (view.b - view.a), H / (view.d - view.c), innerHeight * .2), hw = W / px / 2, hh = H / px / 2, u = (view.a + view.b) / 2, v = (view.c + view.d) / 2; api.px = px;
    Object.assign(cam, { left: -hw, right: hw, top: hh, bottom: -hh }); cam.position.copy(right).multiplyScalar(u).addScaledVector(up, v).addScaledVector(dir, 60); cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, dir)); cam.updateProjectionMatrix();
    for (const [i, slab] of things.doors) { const k = d.lift(i); slab.position.y = .16 - k * .32; slab.visible = k < .999; }
    for (const [i, cap, S] of things.plates) { const to = d.pressed(i) ? 0 : 1, k = cap.userData.k = (cap.userData.k ?? to) + (to - (cap.userData.k ?? to)) * .35; cap.position.y = .015 + k * .075; cap.material.color.set(to ? S.mid : S.main); cap.children[0].material.emissive.set(to ? "#000" : S.on); }
    d.crates.forEach(([x, y], i) => things.crates[i]?.position.set(x + .5, 0, y + .5));
    used = 0; const seen = new Set();
    for (const { x, y, type, n, max } of d.loose) { const b = Math.sin(performance.now() / 450) * .02; sprite(type === "key" ? keyPic() : battery(n, max), x + .5, .42 + b, y + .5, .86, .86); }
    for (const q of d.robots) {
      const r = robot(q.k); seen.add(q.k); r.g.visible = true; r.g.position.set(q.x + .5, 0, q.y + (ISO ? .5 : .62)); // from the front its height carries it up the screen, so it stands a little forward
      // seen from the front, sideways is a three-quarter turn, so its number never faces away
      const side = ISO ? Math.PI / 2 : .7, to = { right: side, left: -side, up: Math.PI, down: 0 }[q.face] ?? 0, t = performance.now(); if (r.yaw == null || t - r.t > 400) r.yaw = to; let dy = (to - r.yaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2; r.yaw += dy * (1 - Math.exp(-(t - r.t) / 45)); r.t = t; r.body.rotation.y = r.yaw; r.g.quaternion.setFromAxisAngle(right, LEAN); // leaning back a little, so its face and number look up at you
      r.wheel.rotation.x = (q.x + q.y) * 6; r.shell.color.setHSL(((q.hue % 360) + 360) % 360 / 360, .9, .6); r.arm.color.setHSL(((q.hue % 360) + 360) % 360 / 360, .8, .45);
      r.bulb.material.color.set(q.live ? "#ffd98f" : r.shell.color); r.bulb.material.emissive.set(q.live ? "#ffc061" : "#000");
      const o = q.dim ? .55 : q.alpha ?? 1; for (const m of r.all) { if (m.transparent !== (o < 1) && m.type !== "MeshBasicMaterial") { m.transparent = o < 1; m.needsUpdate = true; } m.opacity = o; }
      face(r, q.show, q.hue); if (q.live) sprite(glow, ...r.bulb.getWorldPosition(new THREE.Vector3()).toArray(), .5, .5, .8, 4);
      const hand = (sd, tex, s) => { const p = right.clone().multiplyScalar(sd * .47).addScaledVector(dir, .3); sprite(tex, q.x + .5 + p.x, .4 + p.y, q.y + (ISO ? .5 : .62) + p.z, s, s, 1, 5); }, front = q.face === "left" ? -1 : 1;
      if (q.batts > 0) hand(front, battery(q.batts, q.max), .56); if (q.keys > 0) hand(q.batts > 0 ? -front : front, keyPic(), .52);
    }
    for (const [k, r] of robots) if (!seen.has(k)) r.g.visible = false;
    for (const q of d.tags) { const p = right.clone().multiplyScalar(-.42).addScaledVector(up, -.3).addScaledVector(dir, .8); sprite(pic(`t${q.col},${q.n}`, 128, 80, (c) => { c.translate(8, 0); badge(c, 0, -.74 * 240 + 4, 240, K.sets[q.col], q.n); }), q.x + .5 + p.x, p.y, q.y + .5 + p.z, .52, .325, 1, 8).material.depthTest = false; }
    for (let i = used; i < sprites.length; i++) sprites[i].visible = false;
    const ck = things.clock; if (ck) { const id = d.clock + "," + d.back; if (id !== ck.last) { ck.last = id; const c = ck.c.getContext("2d"), w = ck.w, on = d.back ? "#e2ccff" : "#8df3ff"; c.setTransform(160, 0, 0, 160, 0, 0); c.fillStyle = LAB.bezel; c.fillRect(0, 0, w, .54); c.fillStyle = d.back ? "#3a2a66" : "#0e1624"; c.beginPath(); c.roundRect(.05, .05, w - .1, .44, .05); c.fill(); const s = String(d.clock), h = .3, wide = s.length * h * .52 + (s.length - 1) * h * .27; if (w < 1.2) digits(c, s, w / 2, .27, .27, on, "#1b2f44"); else { const all = .47 + wide; c.fillStyle = on; c.save(); c.translate(w / 2 - all / 2, .28); c.scale(.01, .01); c.font = "600 40px Outfit, system-ui"; c.textBaseline = "middle"; c.fillText("t=", 0, 0); c.restore(); digits(c, s, w / 2 + all / 2 - wide / 2 + .02, .27, h, on, "#1b2f44"); } ck.t.needsUpdate = true; } }
    gl.render(scene, cam);
  }
  const api = { draw, px: 0, show(on) { gl.domElement.style.display = on ? "" : "none"; board.style.visibility = on ? "hidden" : ""; } }; return api;
}
// flat four-cornered faces, gathered into one mesh. uv is in tiles
function quads() {
  const P = [], N = [], U = [], I = [];
  return { P, add(a, b, c, d, n, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) { const i = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) N.push(...n); U.push(...uv.flat()); I.push(i, i + 1, i + 2, i, i + 2, i + 3); },
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; } };
}
