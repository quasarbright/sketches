// The one thing to look at in the middle of the far end of a place, dead ahead of where you start.
// Each is built about 1 m tall, standing on y = 0 and facing +z, and returns the parts that move.
export function things(ctx, K) {
  const { THREE, mergeGeometries, scene, lensify } = ctx, { box, cyl, ball, lathe, paint, limb } = K;
  const mat = K.material(""), smooth = K.material("", { side: THREE.DoubleSide });
  const lit = (o = {}) => lensify(new THREE.MeshBasicMaterial({ vertexColors: true, ...o }));
  const at = (g, c, x, y, z, sx = 1, sy = 1, sz = 1) => paint(g.scale(sx, sy, sz), c).translate(x, y, z);
  const S = (r, n = 40) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));
  const torus = (r, t, c, x, y, z, n = 48) => paint(new THREE.TorusGeometry(r, t, 12, n), c).translate(x, y, z);
  const drum = (r, d, c, x, y, z, n = 48) => cyl(r, r, d, c, 0, -d / 2, 0, n, 0.1).rotateX(Math.PI / 2).translate(x, y, z); // facing you
  const mesh = (parts, m = mat, to) => { const o = new THREE.Mesh(K.share(mergeGeometries(parts)), m); o.castShadow = o.receiveShadow = m === mat || m === smooth; o.frustumCulled = false; to?.add(o); return o; };
  const group = (to, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); to?.add(g); return g; };
  const mergeAll = (parts) => K.share(mergeGeometries(parts));
  const mirror = (f) => [-1, 1].flatMap(f);

  // An old steam engine, seen from the front: 1 m is the top of its chimney.
  function engine() {
    const G = group(), GREEN = 0x1f6f68, DARK = 0x263238, BRASS = 0xf0b84c, CREAM = 0xfff3dc, IRON = 0x46545a, CORAL = 0xe2654a;
    const cy = 0.55, R = 0.225;
    mesh([
      // boiler, its front ring and the round door
      drum(R, 0.9, GREEN, 0, cy, -0.32), drum(R + 0.012, 0.09, DARK, 0, cy, 0.12), torus(R - 0.004, 0.012, BRASS, 0, cy, 0.166, 72),
      at(S(R - 0.03, 56), IRON, 0, cy, 0.16, 1, 1, 0.22), torus(R - 0.032, 0.009, 0x65757b, 0, cy, 0.168, 72),
      ...Array.from({ length: 16 }, (_, i) => ball(0.0075, BRASS, Math.sin(i * Math.PI / 8) * (R - 0.016), cy + Math.cos(i * Math.PI / 8) * (R - 0.016), 0.17, 12)),
      ...mirror((s) => [box(0.15, 0.014, 0.012, DARK, 0.115 * -1, cy + s * 0.07 - 0.007, 0.196, 0.1)]), ball(0.014, BRASS, -0.19, cy + 0.07, 0.19, 12), ball(0.014, BRASS, -0.19, cy - 0.07, 0.19, 12),
      drum(0.018, 0.04, BRASS, 0, cy, 0.215, 24), box(0.09, 0.012, 0.012, BRASS, 0, cy - 0.006, 0.236, 0.1), box(0.012, 0.09, 0.012, BRASS, 0, cy - 0.045, 0.236, 0.1),
      ...[-0.15, -0.4, -0.65].map((z) => torus(R + 0.003, 0.009, BRASS, 0, cy, z, 64)),
      // chimney with a flared brass lip, dome and cab
      lathe([[0.085, 0], [0.062, 0.03], [0.055, 0.12], [0.066, 0.2], [0.09, 0.225], [0.09, 0.245], [0.07, 0.25], [0.055, 0.2]], DARK, 0, cy + R - 0.02, 0.05, 40), torus(0.09, 0.009, BRASS, 0, 0, 0).rotateX(Math.PI / 2).translate(0, cy + R + 0.215, 0.05),
      at(S(0.08, 32), BRASS, 0, cy + R + 0.01, -0.26, 1, 1.15, 1),
      box(0.62, 0.46, 0.36, GREEN, 0, 0.42, -0.86, 0.2), box(0.7, 0.03, 0.46, DARK, 0, 0.9, -0.84, 0.2), at(new THREE.CylinderGeometry(0.36, 0.36, 0.44, 40, 2, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2), DARK, 0, 0.92, -0.84, 1, 0.24, 1),
      ...mirror((s) => [box(0.13, 0.14, 0.02, CREAM, s * 0.215, 0.7, -0.678, 0.1), box(0.1, 0.11, 0.02, 0x9fdcec, s * 0.215, 0.715, -0.672, 0.1)]),
      // running boards, buffer beam, buffers, coupling
      ...mirror((s) => [box(0.12, 0.022, 1.0, DARK, s * 0.29, 0.36, -0.28, 0.2), box(0.02, 0.05, 1.0, CORAL, s * 0.35, 0.335, -0.28, 0.2)]),
      box(0.74, 0.12, 0.05, CORAL, 0, 0.245, 0.24, 0.1), box(0.76, 0.012, 0.056, CREAM, 0, 0.36, 0.24, 0.1), box(0.76, 0.012, 0.056, CREAM, 0, 0.238, 0.24, 0.1),
      ...mirror((s) => [drum(0.03, 0.1, IRON, s * 0.25, 0.305, 0.3, 24), drum(0.055, 0.02, 0x8b999e, s * 0.25, 0.305, 0.355, 32), drum(0.024, 0.006, 0xb8c4c8, s * 0.25, 0.305, 0.367, 24)]),
      box(0.035, 0.04, 0.05, IRON, 0, 0.196, 0.27, 0.1), torus(0.024, 0.008, 0x8b999e, 0, 0.215, 0.3, 24),
      // the pilot: bars fanned out low in front of the wheels
      ...Array.from({ length: 11 }, (_, i) => { const x = (i - 5) * 0.058; return limb([[x * 0.8, 0.24, 0.26], [x, 0.14, 0.36 - Math.abs(x) * 0.25], [x * 1.12, 0.055, 0.42 - Math.abs(x) * 0.5]], 0.011, 0.011, CORAL, 8); }),
      ...mirror((s) => [limb([[0, 0.05, 0.42], [s * 0.18, 0.05, 0.34], [s * 0.34, 0.05, 0.25]], 0.014, 0.014, CORAL, 8)]),
      // lamp brackets and housings: one big lamp up top, two small ones on the beam
      box(0.09, 0.02, 0.1, DARK, 0, cy + R - 0.005, 0.15, 0.1), drum(0.068, 0.09, DARK, 0, cy + R + 0.065, 0.16, 40), torus(0.066, 0.009, BRASS, 0, cy + R + 0.065, 0.206, 48),
      ...mirror((s) => [drum(0.034, 0.05, DARK, s * 0.3, 0.41, 0.24, 28), torus(0.033, 0.006, BRASS, s * 0.3, 0.41, 0.266, 32)]),
      // its number: 1/z
      box(0.13, 0.065, 0.012, BRASS, 0, 0.27, 0.268, 0.1), box(0.116, 0.051, 0.014, DARK, 0, 0.277, 0.269, 0.1),
      box(0.006, 0.032, 0.004, CREAM, -0.026, 0.286, 0.277, 0.1), box(0.005, 0.04, 0.004, CREAM, 0, 0, 0, 0.1).translate(0, -0.02, 0).rotateZ(-0.45).translate(0, 0.302, 0.277),
      box(0.024, 0.005, 0.004, CREAM, 0.028, 0.311, 0.277, 0.1), box(0.024, 0.005, 0.004, CREAM, 0.028, 0.287, 0.277, 0.1), box(0.005, 0.03, 0.004, CREAM, 0, -0.015, 0, 0.1).rotateZ(-0.7).translate(0.028, 0.3015, 0.277),
    ], mat, G);
    mesh([drum(0.058, 0.012, 0xfff2b8, 0, cy + R + 0.065, 0.205, 40), ...mirror((s) => [drum(0.028, 0.01, 0xfff2b8, s * 0.3, 0.41, 0.264, 28)])], lit(), G);
    // wheels and rods
    [0.0, -0.3, -0.6].forEach((z) => mirror((s) => { const w = group(G, s * 0.24, 0.15, z);
      mesh([torus(0.135, 0.016, IRON, 0, 0, 0), ...Array.from({ length: 5 }, (_, i) => box(0.018, 0.25, 0.02, CORAL, 0, -0.125, 0, 0.1).rotateZ(i * Math.PI / 5)), drum(0.03, 0.05, BRASS, 0, 0, 0, 20)].map((g) => g.rotateY(Math.PI / 2)), mat, w); return []; }));
    // a brass bell that swings, and steam
    mesh([...mirror((s) => [box(0.01, 0.09, 0.012, BRASS, s * 0.05, cy + R - 0.02, -0.08, 0.1)])], mat, G);
    const bell = group(G, 0, cy + R + 0.075, -0.08); mesh([lathe([[0.001, 0], [0.018, -0.002], [0.024, -0.025], [0.042, -0.055], [0.036, -0.055], [0.001, -0.02]], BRASS), ball(0.009, DARK, 0, -0.058, 0, 12)], smooth, bell);
    const blob = mergeAll([[0, 0, 0, 1], [0.7, 0.2, 0.1, 0.7], [-0.65, 0.1, 0.2, 0.75], [0.1, 0.6, -0.1, 0.72]].map(([x, y, z, r]) => at(S(r, 20), 0xffffff, x, y, z)));
    const puffs = Array.from({ length: 9 }, (_, i) => { const m = new THREE.Mesh(blob, i % 2 ? steamA : steamB); m.frustumCulled = false; G.add(m); return m; });
    const stand = [box(0.6, 0.94, 0.9, 0xcbbfa6, 0, 0, -0.1, 0.1), box(0.76, 0.06, 1.1, 0x6d4f3c, 0, 0.94, -0.1, 0.1)];
    return { group: G, stand, mid: 0.48, tick(t) {
      bell.rotation.x = 0.5 * Math.sin(t * 3.1);
      puffs.forEach((p, i) => { const u = (t * 0.2 + i / 9) % 1, r = 0.035 + 0.13 * Math.pow(u, 0.7); p.position.set(0.05 * Math.sin(u * 5 + i) + 0.3 * u * u, cy + R + 0.24 + 0.85 * u, 0.05 - 0.1 * u); p.scale.setScalar(r * (u > 0.75 ? (1 - u) * 4 : 1)); p.rotation.y = i + u; });
    } };
  }
  const steamA = K.light?.(0xffffff) ?? mat, steamB = K.light?.(0xeef4f6) ?? mat;

  // The stationmaster: a gull in a cap on a little handcar, swinging a lamp.
  function gull() {
    const G = group(), WHITE = 0xfffdf8, GRAY = 0x9fb0bd, NAVY = 0x23405e, GOLD = 0xf2b84c, BEAK = 0xf7a531, BLACK = 0x23262c, CORAL = 0xe2654a, WOOD = 0xb98a5c;
    mesh([ // the handcar
      box(0.86, 0.05, 0.5, WOOD, 0, 0.2, 0, 0.1), ...[-0.36, -0.18, 0, 0.18, 0.36].map((x) => box(0.012, 0.053, 0.51, 0x7d5a3c, x - 0.09, 0.2, 0, 0.1)), box(0.9, 0.07, 0.04, CORAL, 0, 0.175, 0.26, 0.1), box(0.9, 0.012, 0.044, 0xfff3dc, 0, 0.204, 0.262, 0.1),
      ...mirror((s) => [torus(0.095, 0.02, 0x46545a, 0, 0, 0).rotateY(Math.PI / 2).translate(s * 0.34, 0.115, 0.14), drum(0.02, 0.03, GOLD, s * 0.3, 0.21, 0.285, 20)]), cyl(0.014, 0.014, 0.7, 0x46545a, 0, -0.35, 0, 12).rotateZ(Math.PI / 2).translate(0, 0.115, 0.14),
      // legs and feet
      ...mirror((s) => [limb([[s * 0.075, 0.25, 0.03], [s * 0.07, 0.31, 0.01], [s * 0.065, 0.38, 0]], 0.014, 0.017, BEAK, 10), ...[-0.5, 0, 0.5].map((a) => limb([[s * 0.075, 0.262, 0.02], [s * 0.075 + Math.sin(a) * 0.05, 0.258, 0.06], [s * 0.075 + Math.sin(a) * 0.09, 0.254, 0.1]], 0.013, 0.007, BEAK, 8)), at(S(0.055, 16), BEAK, s * 0.075, 0.253, 0.062, 1, 0.1, 0.8)]),
    ], mat, G);
    const B = group(G, 0, 0.36, 0); // everything that sways
    mesh([
      paint(new THREE.SphereGeometry(0.2, 64, 64).scale(0.95, 1.08, 0.98), (x, y) => (y > -0.075 ? NAVY : WHITE)).translate(0, 0.17, 0), paint(new THREE.TorusGeometry(0.1815, 0.007, 10, 64).rotateX(Math.PI / 2).scale(0.965, 1, 0.995), GOLD).translate(0, 0.092, 0), at(S(0.13, 40), WHITE, 0, 0.34, 0.03, 1, 1.1, 0.95),
      at(S(0.12, 24), GRAY, 0, 0.1, -0.2, 0.9, 0.35, 1.5),
      // jacket: two rows of buttons on a navy front with a collar
      at(S(0.1, 40), WHITE, 0, 0.3, 0.1, 0.6, 0.5, 0.6), paint(new THREE.TorusGeometry(0.115, 0.022, 14, 56).rotateX(Math.PI / 2 + 0.25), NAVY).translate(0, 0.325, 0.02),
      ...mirror((s) => [0.13, 0.19].map((y) => ball(0.012, GOLD, s * 0.055, y, 0.186, 16))),
      ...mirror((s) => [at(new THREE.ConeGeometry(0.035, 0.055, 4, 2).rotateZ(s * Math.PI / 2), CORAL, s * 0.03, 0.262, 0.192, 1, 1, 0.35)]), ball(0.013, CORAL, 0, 0.262, 0.196, 16),
    ], mat, B);
    const H = group(B, 0, 0.4, 0.04);
    mesh([
      at(S(0.13, 56), WHITE, 0, 0.06, 0, 1.02, 0.96, 1),
      at(new THREE.ConeGeometry(0.036, 0.15, 28, 6).rotateX(Math.PI / 2), BEAK, 0, 0.035, 0.19, 1, 0.85, 1), at(S(0.022, 20), BEAK, 0, 0.026, 0.25, 0.9, 1.1, 1), ball(0.009, 0xd8402c, 0, 0.012, 0.25, 12),
      ...mirror((s) => [at(S(0.03, 28), WHITE, s * 0.062, 0.075, 0.096, 1, 1, 0.6), at(S(0.021, 28), BLACK, s * 0.064, 0.075, 0.111, 1, 1.1, 0.5), ball(0.0065, 0xffffff, s * 0.064 + 0.007, 0.084, 0.121, 12), box(0.05, 0.009, 0.01, 0x5a6a78, 0, 0, 0, 0.1).rotateZ(-s * 0.22).translate(s * 0.063, 0.109, 0.112)]),
      // the cap
      lathe([[0.118, 0], [0.124, 0.05], [0.16, 0.085], [0.158, 0.1], [0.1, 0.115], [0.001, 0.118]], NAVY, 0, 0.125, -0.005, 56), lathe([[0.121, 0.004], [0.127, 0.008], [0.129, 0.034], [0.124, 0.038]], CORAL, 0, 0.125, -0.005, 56),
      at(new THREE.CylinderGeometry(0.115, 0.125, 0.012, 40, 1, false, -1.25, 2.5), BLACK, 0, 0.127, 0.036, 1.05, 1, 1.05), drum(0.022, 0.01, GOLD, 0, 0.176, 0.134, 28), box(0.02, 0.005, 0.004, NAVY, 0, 0.176, 0.141, 0.05), box(0.005, 0.02, 0.004, NAVY, 0, 0.167, 0.141, 0.05),
    ], smooth, H);
    const lids = mesh([...mirror((s) => [at(S(0.032, 24), 0xdfe6ea, s * 0.062, 0.075, 0.098, 1, 1, 0.75)])], mat, H);
    const wing = (s) => [at(S(0.1, 32).translate(0, -0.1, 0), NAVY, 0, 0, 0, 0.42, 1.25, 0.75), at(S(0.07, 24), GRAY, 0, -0.23, 0, 0.45, 0.9, 0.8), at(S(0.045, 20), BLACK, 0, -0.285, 0, 0.42, 0.8, 0.8), torus(0.04, 0.007, GOLD, 0, 0, 0, 32).rotateX(Math.PI / 2).scale(1, 1, 1.5).translate(0, -0.2, 0)];
    const L = group(B, -0.185, 0.27, 0), Rr = group(B, 0.145, 0.265, 0.01); mesh(wing(-1), mat, L); mesh(wing(1), mat, Rr); Rr.rotation.set(-0.35, 0, 1.45);
    // the lamp hangs from the raised wing
    const lamp = group(B, 0.435, 0.27, 0.12);
    mesh([torus(0.03, 0.005, GOLD, 0, -0.02, 0, 28), cyl(0.012, 0.045, 0.035, NAVY, 0, -0.085, 0, 28), cyl(0.05, 0.05, 0.012, GOLD, 0, -0.092, 0, 28), cyl(0.05, 0.055, 0.02, GOLD, 0, -0.205, 0, 28), ...[0, 1, 2, 3].map((i) => cyl(0.004, 0.004, 0.1, GOLD, Math.sin(i * 1.571 + 0.78) * 0.044, -0.19, Math.cos(i * 1.571 + 0.78) * 0.044, 8))], mat, lamp);
    mesh([lathe([[0.001, 0], [0.034, 0.008], [0.04, 0.04], [0.034, 0.08], [0.001, 0.092]], 0xffe28a, 0, -0.188, 0, 28)], lit(), lamp);
    const stand = [box(0.62, 0.94, 0.4, 0xcbbfa6, 0, 0, 0, 0.1), box(0.8, 0.06, 0.5, 0x6d4f3c, 0, 0.94, 0, 0.1)];
    return { group: G, stand, mid: 0.48, tick(t) {
      B.rotation.z = 0.035 * Math.sin(t * 1.7); H.rotation.z = 0.12 * Math.sin(t * 0.9); H.rotation.y = 0.35 * Math.sin(t * 0.55);
      lamp.rotation.z = 0.55 * Math.sin(t * 2.6);
      const b = (t % 3.7) / 0.16; lids.visible = b < 1; L.rotation.z = -0.12 - 0.05 * Math.sin(t * 1.7);
    } };
  }

  // A fountain with bronze turtles: the biggest one on top spouts, four climb the bowl's rim.
  function turtles() {
    const G = group(), STONE = 0xfff0d6, STONE2 = 0xf2dcb8, BRONZE = 0x4f9a86, LIGHT = 0x7cc4a8, DARK = 0x2f6a62, GOLD = 0xd99a48, WATER = 0x57b8c4;
    const seg = (r, y) => paint(new THREE.RingGeometry(0.002, r, 64, 8).rotateX(-Math.PI / 2), WATER).translate(0, y, 0);
    mesh([
      cyl(0.6, 0.62, 0.05, STONE2, 0, 0, 0, 8, 0.1), lathe([[0.56, 0.05], [0.56, 0.08], [0.52, 0.1], [0.5, 0.17], [0.53, 0.2], [0.53, 0.23], [0.47, 0.23], [0.46, 0.1], [0.001, 0.1]], STONE, 0, 0, 0, 72),
      lathe([[0.16, 0.1], [0.15, 0.17], [0.08, 0.21], [0.07, 0.3], [0.1, 0.33], [0.07, 0.36], [0.09, 0.4], [0.22, 0.45], [0.36, 0.52], [0.38, 0.55], [0.38, 0.57], [0.345, 0.57], [0.2, 0.5], [0.001, 0.49]], STONE, 0, 0, 0, 72),
      ...Array.from({ length: 16 }, (_, i) => ball(0.017, GOLD, Math.sin(i * Math.PI / 8) * 0.531, 0.15, Math.cos(i * Math.PI / 8) * 0.531, 14)),
      lathe([[0.09, 0.49], [0.06, 0.53], [0.055, 0.58], [0.12, 0.62], [0.13, 0.65], [0.001, 0.655]], STONE2, 0, 0, 0, 48),
    ], smooth, G);
    const ripple = K.material(`c *= 0.85 + 0.35 * wn(p.xz * 9.0); c = mix(c, vec3(0.8, 0.97, 1.0), 0.5 * smoothstep(0.82, 0.98, 1.0 - abs(2.0 * wn(p.xz * 14.0 + 4.0) - 1.0)));`);
    mesh([seg(0.465, 0.195), seg(0.34, 0.55)], ripple, G);
    // one turtle, 1 long, nose toward +z; its head and flippers are separate
    const shell = () => { const g = new THREE.SphereGeometry(1, 48, 24, 0, 2 * Math.PI, 0, Math.PI / 2), p = g.attributes.position;
      const cells = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.sin(i * Math.PI / 3) * 0.55, Math.cos(i * Math.PI / 3) * 0.55]), ...Array.from({ length: 12 }, (_, i) => [Math.sin((i + 0.5) * Math.PI / 6) * 0.98, Math.cos((i + 0.5) * Math.PI / 6) * 0.98])];
      const edge = (x, z) => { let a = 9, b = 9; for (const [u, v] of cells) { const d = Math.hypot(x - u, z - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; };
      for (let i = 0; i < p.count; i++) { const k = 1 + 0.06 * Math.min(1, edge(p.getX(i), p.getZ(i)) / 0.16) ; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
      g.computeVertexNormals(); return paint(g, (x, y, z) => (edge(x, z) < 0.07 ? DARK : edge(x, z) < 0.2 ? BRONZE : LIGHT)).scale(0.34, 0.27, 0.42); };
    const body = [shell(), at(new THREE.TorusGeometry(1, 0.09, 14, 56).rotateX(Math.PI / 2), GOLD, 0, 0.005, 0, 0.35, 0.4, 0.43), at(S(0.3, 32), LIGHT, 0, -0.01, 0, 1.05, 0.25, 1.3), at(new THREE.ConeGeometry(0.05, 0.14, 12, 3).rotateX(-Math.PI / 2), BRONZE, 0, 0, -0.48)];
    const head = [limb([[0, 0, -0.05], [0, 0.05, 0.08], [0, 0.11, 0.16]], 0.085, 0.075, BRONZE, 20), at(S(0.115, 40), BRONZE, 0, 0.15, 0.2, 1, 0.92, 1.12), at(S(0.07, 24), LIGHT, 0, 0.12, 0.275, 1.05, 0.62, 0.9),
      ...mirror((s) => [ball(0.03, 0xfff3dc, s * 0.078, 0.185, 0.262, 20), ball(0.019, 0x1f2a2c, s * 0.084, 0.187, 0.283, 16), at(S(0.036, 20), BRONZE, s * 0.076, 0.203, 0.252, 1, 0.55, 1)])];
    const flip = (s, f) => [at(S(0.13, 28), BRONZE, s * 0.12, -0.03, f * 0.03, 1.15, 0.26, 0.62), at(S(0.06, 16), LIGHT, s * 0.2, -0.02, f * 0.03, 1, 0.3, 0.7)];
    const geos = { body: K.share(mergeGeometries(body)), head: K.share(mergeGeometries(head)), fl: [-1, 1].flatMap((s) => [1, -1].map((f) => ({ s, f, g: K.share(mergeGeometries(flip(s, f))) }))) };
    const one = (to, x, y, z, k, ry, rx) => { const T = group(to, x, y, z); T.rotation.set(rx, ry, 0, "YXZ"); T.scale.setScalar(k);
      const add = (g, a, b, c) => { const m = new THREE.Mesh(g, smooth); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.position.set(a, b, c); T.add(m); return m; };
      add(geos.body, 0, 0, 0); return { T, head: add(geos.head, 0, 0.02, 0.38), fl: geos.fl.map(({ s, f, g }) => ({ s, f, m: add(g, s * 0.27, 0, f * 0.24) })) }; };
    const top = one(G, 0, 0.69, 0, 0.44, 0.75, -0.3);
    const small = [0.62, -0.62, 2.5, -2.5].map((a) => one(G, Math.sin(a) * 0.4, 0.555, Math.cos(a) * 0.4, 0.2, a + Math.PI, -0.75));
    // water: an arc from the top turtle's mouth, and strands over the rim that shimmer downward
    const wet = K.light(0xdaf6fa), JET = group(G); JET.rotation.y = 0.75;
    mesh([limb([[0, 0.815, 0.29], [0, 0.86, 0.34], [0, 0.8, 0.4], [0, 0.56, 0.45], [0, 0.2, 0.47]], 0.008, 0.017, 0xe4fbff, 12)], wet, JET);
    mesh(Array.from({ length: 14 }, (_, i) => { const a = (i + 0.5) / 14 * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a); return limb([[s * 0.375, 0.565, c * 0.375], [s * 0.405, 0.55, c * 0.405], [s * 0.42, 0.4, c * 0.42], [s * 0.43, 0.2, c * 0.43]], 0.004, 0.009, 0xe4fbff, 8); }), wet, G);
    const dropG = at(S(0.012, 12), 0xffffff, 0, 0, 0, 1, 1.5, 1), drops = Array.from({ length: 26 }, (_, i) => { const m = new THREE.Mesh(dropG, wet); m.frustumCulled = false; (i < 14 ? G : JET).add(m); return m; });
    const stand = [box(0.9, 0.93, 0.9, 0xf2dcb8, 0, 0, 0, 0.1), box(1.2, 0.07, 1.2, 0xfff0d6, 0, 0.93, 0, 0.1)];
    return { group: G, stand, mid: 0.48, tick(t) {
      top.head.rotation.y = 0.0; top.head.rotation.x = 0.07 * Math.sin(t * 1.6);
      for (const { s, f, m } of top.fl) { m.rotation.z = s * (0.18 + 0.3 * Math.sin(t * 1.8 + (s * f > 0 ? 0 : Math.PI))); m.rotation.y = -s * f * 0.35; }
      small.forEach((o, i) => { o.head.rotation.y = 0.45 * Math.sin(t * 0.8 + i * 1.9); for (const { s, f, m } of o.fl) { m.rotation.y = -s * f * 0.4 + 0.35 * Math.sin(t * 2.1 + i + (s * f > 0 ? 0 : Math.PI)); } });
      drops.forEach((d, i) => { const u = (t * 1.1 + i * 0.618) % 1, a = (i % 14 + 0.5) / 14 * 2 * Math.PI, r = i < 14 ? 0.4 + 0.03 * u : 0, k = i * 2.4;
        if (i < 14) d.position.set(Math.sin(a) * r, 0.55 - 0.36 * u * u, Math.cos(a) * r); else d.position.set(Math.sin(k) * 0.09 * u, 0.2 + 0.32 * u * (1 - u), 0.47 + Math.cos(k) * 0.05 * u); });
    } };
  }

  // The Mouth of Truth, the round marble face in Rome, on a stone stand. Its eyes look around.
  function mouth() {
    const G = group(), F = group(G, 0, 0.62, 0.05), bump = (x, y, a, b, sx, sy) => Math.exp(-(((x - a) / sx) ** 2 + ((y - b) / sy) ** 2));
    const eye = { x: 0.125, y: 0.075, w: 0.066, h: 0.042 }, gap = { y: -0.165, w: 0.092, h: 0.036 };
    const inEye = (x, y) => ((Math.abs(x) - eye.x) / eye.w) ** 2 + ((y - eye.y) / eye.h) ** 2, inGap = (x, y) => (x / gap.w) ** 2 + ((y - gap.y) / gap.h) ** 2;
    const face = (x, y) => { const X = Math.abs(x), r = Math.hypot(x, y), a = Math.atan2(x, y);
      let h = 0.075 * Math.sqrt(Math.max(0, 1 - (r / 0.43) ** 4)); // the round of the face
      h += 0.032 * bump(X, y, 0.115, 0.142 - 0.35 * (X - 0.11) ** 2 * 4, 0.085, 0.022) + 0.045 * bump(X, y, 0.17, -0.055, 0.075, 0.07); // brows, cheeks
      h += 0.085 * Math.exp(-((X / (0.026 + 0.12 * Math.max(0, 0.12 - y) * 0.7)) ** 2)) * THREE.MathUtils.smoothstep(y, -0.09, -0.045) * (1 - THREE.MathUtils.smoothstep(y, 0.06, 0.15)) * (0.55 + 0.45 * (1 - (y + 0.05) / 0.2)); // nose
      h += 0.03 * bump(X, y, 0.036, -0.058, 0.02, 0.018);
      h += 0.03 * Math.exp(-(((Math.sqrt(inGap(x, y)) - 1.25) / 0.28) ** 2)) + 0.014 * Math.exp(-(((Math.sqrt(inEye(x, y)) - 1.2) / 0.22) ** 2)); // lips and lids
      const hair = THREE.MathUtils.smoothstep(r, 0.29 + 0.03 * Math.cos(a * 2), 0.335) * (1 - THREE.MathUtils.smoothstep(r, 0.43, 0.445)); // locks and beard
      h += hair * (0.03 + 0.026 * Math.abs(Math.sin(a * 11 + (x < 0 ? -1 : 1) * 9 * (r - 0.3) * (1 + 0.5 * Math.sin(a * 5)))));
      h += 0.02 * THREE.MathUtils.smoothstep(-y, 0.225, 0.25) * Math.abs(Math.sin(x * 34 + x * (y + 0.2) * 160)) * (1 - hair); // beard under the lip
      if (r > 0.445) h = 0.05 + 0.02 * Math.sin((r - 0.445) / 0.055 * Math.PI); // the rim
      h -= 0.1 * (1 - THREE.MathUtils.smoothstep(inEye(x, y), 0.75, 1.02)) + 0.13 * (1 - THREE.MathUtils.smoothstep(inGap(x, y), 0.75, 1.05));
      return h; };
    const g = new THREE.RingGeometry(0.0005, 0.5, 240, 130), p = g.attributes.position, c1 = new THREE.Color(0xfff2dc), c2 = new THREE.Color(0xa98a68), c3 = new THREE.Color(0x40302c), out = new THREE.Color();
    for (let i = 0; i < p.count; i++) p.setZ(i, face(p.getX(i), p.getY(i)));
    g.computeVertexNormals();
    const E = 0.012, tone = (x, y) => { // darker in the creases
      const h = face(x, y), low = (face(x + E, y) + face(x - E, y) + face(x, y + E) + face(x, y - E)) / 4 - h;
      out.copy(c1).lerp(c2, THREE.MathUtils.clamp(low * 90, 0, 0.85)); const hole = Math.max(1 - THREE.MathUtils.smoothstep(inEye(x, y), 0.7, 1.0), 1 - THREE.MathUtils.smoothstep(inGap(x, y), 0.7, 1.02)); return out.lerp(c3, hole); };
    const marble = K.material(`c *= 0.93 + 0.12 * wfbm(p.xy * 5.0);`, { side: THREE.DoubleSide });
    mesh([paint(g, tone), paint(new THREE.CylinderGeometry(0.499, 0.499, 0.2, 96, 2, true).rotateX(Math.PI / 2).translate(0, 0, -0.051), 0xe9d3ae), paint(new THREE.CircleGeometry(0.499, 96).translate(0, 0, -0.15), 0x5a463c)], marble, F);
    const eyes = [-1, 1].map((s) => { const e = group(F, s * eye.x, eye.y, 0.0); mesh([at(S(0.062, 48), 0xfffaf0, 0, 0, 0), at(S(0.0315, 32), 0x3d8f8c, 0, 0, 0.044, 1, 1, 0.62), at(S(0.0165, 24), 0x1c2224, 0, 0, 0.0585, 1, 1, 0.45), ball(0.0055, 0xffffff, 0.011, 0.012, 0.0635, 12)], lit(), e); return e; });
    // the stand: a scrolled bracket on a step
    mesh([box(0.86, 0.05, 0.4, 0xf6ead0, 0, 0, 0, 0.1), box(0.74, 0.05, 0.32, 0xe2c99a, 0, 0.05, 0, 0.1), box(0.4, 0.06, 0.2, 0xf6ead0, 0, 0.1, 0.02, 0.1), ...mirror((s) => [torus(0.052, 0.022, 0xfff0d6, s * 0.27, 0.165, 0.03, 40), drum(0.03, 0.05, 0xe0a850, s * 0.27, 0.165, 0.03, 28)])], mat, G);
    const stand = [box(0.72, 0.93, 0.36, 0xe2c99a, 0, 0, 0, 0.1), box(0.94, 0.07, 0.46, 0xf6ead0, 0, 0.93, 0, 0.1)];
    return { group: G, stand, mid: 0.48, tick(t) {
      const k = t * 0.45, i = Math.floor(k), u = THREE.MathUtils.smoothstep(k - i, 0, 0.16), spot = (n) => [[0, 0], [0.5, 0.05], [-0.5, 0.05], [0, 0.22], [0, 0], [-0.4, -0.12], [0.45, -0.1]][((n % 7) + 7) % 7];
      const [a, b] = spot(i - 1), [c, d] = spot(i); for (const e of eyes) { e.rotation.y = a + (c - a) * u; e.rotation.x = -(b + (d - b) * u); }
    } };
  }

  // Stand one at the far end. Lenses that zoom in on it differ by a factor of 30 in how much they see
  // there, so it takes its size from the lens: `size` m tall, or smaller where that wouldn't fit. Next
  // to it (within about 15 m) it's `size` tall in every lens.
  function place(make, { z, from, size, floor, eye, near = 1 }) {
    const o = make(), far = from - z, stand = mesh(o.stand); o.group.position.z = z; stand.position.set(0, floor, z); scene.add(o.group, stand);
    return (pos, width) => {
      const k = THREE.MathUtils.smoothstep(Math.hypot(pos.x, pos.z - z), 15, 45);
      const s = size * Math.pow(Math.min(1, near * Math.max(0.003, width(far)) / size), k);
      const y = floor + Math.max(0, eye - o.mid * s - floor) * THREE.MathUtils.smoothstep(1 - s / size, 0, 0.3);
      o.group.scale.setScalar(s); o.group.position.y = y;
      stand.visible = y > floor + 1e-4; stand.scale.set(s, y - floor, s); // something to stand on when it's small (1 m tall, stretched)
      o.tick(performance.now() / 1000);
    };
  }
  return { engine, gull, turtles, mouth, place };
}
