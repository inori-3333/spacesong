/* models/enemies.js — SPACESONG · rogue-mode hostiles.
 *
 *   SS.enemy(kit, e) -> THREE.Group
 *   e.type : 'raider' | 'drone' | 'jelly' | 'elite' | 'boss'
 *
 * Art direction: deep-space industrial elegy.
 *   raider / elite / boss — jury-rigged salvage hulls: asymmetric armour,
 *      exposed pipes, bolted patches, warm orange hazard lamps, visible
 *      engine glow.  Not neon, not toy.
 *   drone  — compact automated security: white/black panels, spinning
 *      rotor ring, one big red eye.
 *   jelly  — translucent void creature: rose/violet bioluminescent bell,
 *      cold inner core, slowly swaying tendrils.
 *
 * Local space: +X forward, +Y up, centred on the origin in X/Z.  Ships hover,
 * so the hull is centred vertically (renderer adds its own hover height).
 * Static shell geometry is merged per material and cached once per type;
 * animated bits (rotor, tendrils, plumes, lamps) stay per instance.
 */
(function () {
  'use strict';

  const SS = window.SpacesongModels || (window.SpacesongModels = {});
  const TAU = Math.PI * 2;
  const TYPES = ['raider', 'drone', 'jelly', 'elite', 'boss'];
  const KIND = { raider: 'rival', elite: 'rival', drone: 'auto', jelly: 'monster', boss: 'boss' };

  /* ================================================================== *
   *  geometry merge — every static part is baked into one mesh/material
   * ================================================================== */
  function mergeParts(T, list) {
    const prep = [];
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      const src = list[i];
      if (!src || !src.attributes || !src.attributes.position) continue;
      const g = src.index ? src.toNonIndexed() : src;
      prep.push(g);
      total += g.attributes.position.count;
      if (g !== src) src.dispose();
    }
    if (!total) return null;
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    let o = 0, u = 0;
    for (let i = 0; i < prep.length; i++) {
      const g = prep[i];
      const n = g.attributes.position.count;
      const pa = g.attributes.position.array;
      const na = g.attributes.normal ? g.attributes.normal.array : null;
      const ua = g.attributes.uv ? g.attributes.uv.array : null;
      for (let k = 0; k < n * 3; k++) {
        pos[o + k] = pa[k];
        nor[o + k] = na ? na[k] : (k % 3 === 1 ? 1 : 0);
      }
      if (ua) for (let k = 0; k < n * 2; k++) uv[u + k] = ua[k];
      o += n * 3;
      u += n * 2;
      g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('uv', new T.BufferAttribute(uv, 2));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  }

  /* ================================================================== *
   *  builder: parts go into per-material bins, then merge
   * ================================================================== */
  function makeBuilder(kit, scale) {
    const T = kit.T;
    const MAT = kit.MAT;
    const S = scale || 1;
    const bins = new Map();
    const hazards = [];
    const _m = new T.Matrix4();
    const _q = new T.Quaternion();
    const _e = new T.Euler();
    const _v = new T.Vector3();
    const _s = new T.Vector3();
    const _d = new T.Vector3();
    const unit = kit.cached('en:unit', () => new T.BoxGeometry(1, 1, 1));
    const sphereGeo = kit.cached('en:sphere', () => new T.SphereGeometry(1, 10, 7));

    function push(mat, geo) {
      const arr = bins.get(mat);
      if (arr) arr.push(geo);
      else bins.set(mat, [geo]);
    }
    function put(mat, geo, x, y, z, rx, ry, rz, sx, sy, sz) {
      _e.set(rx || 0, ry || 0, rz || 0, 'XYZ');
      _q.setFromEuler(_e);
      _m.compose(
        _v.set(x || 0, y || 0, z || 0), _q,
        _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz)
      );
      const g = geo.clone();
      g.applyMatrix4(_m);
      push(mat, g);
    }
    const r2 = (v) => Math.round(v * 100) / 100;

    function box(mat, w, h, d, x, y, z, rx, ry, rz) {
      put(mat, unit, x * S, y * S, z * S, rx, ry, rz, w * S, h * S, d * S);
    }
    function cb(mat, w, h, d, r, x, y, z, rx, ry, rz) {
      put(mat, kit.chamferBoxGeo(w * S, h * S, d * S, (r == null ? 0.16 : r) * S),
        x * S, y * S, z * S, rx, ry, rz);
    }
    function cylGeo(r0, r1, h, seg, open) {
      const a = r2(r0 * S), b = r2(r1 * S), c = r2(h * S);
      return kit.cached('en:cy:' + a + ':' + b + ':' + c + ':' + seg + (open ? 'o' : ''),
        () => new T.CylinderGeometry(a, b, c, seg, 1, !!open));
    }
    function cyl(mat, r0, r1, h, seg, x, y, z, rx, ry, rz) {
      put(mat, cylGeo(r0, r1, h, seg), x * S, y * S, z * S, rx, ry, rz);
    }
    // cylinder whose axis points down -X (top radius sits at the -X end)
    function cylX(mat, r0, r1, len, seg, x, y, z, open) {
      put(mat, cylGeo(r0, r1, len, seg, open), x * S, y * S, z * S, 0, 0, Math.PI / 2);
    }
    function cylZ(mat, r0, r1, len, seg, x, y, z) {
      put(mat, cylGeo(r0, r1, len, seg), x * S, y * S, z * S, Math.PI / 2, 0, 0);
    }
    function torusGeo(R, tube, rad, tub) {
      const a = r2(R * S), b = r2(tube * S);
      return kit.cached('en:to:' + a + ':' + b + ':' + rad + ':' + tub,
        () => new T.TorusGeometry(a, b, rad, tub));
    }
    function ringX(mat, R, tube, rad, tub, x, y, z) {
      put(mat, torusGeo(R, tube, rad, tub), x * S, y * S, z * S, 0, Math.PI / 2, 0);
    }
    function ringY(mat, R, tube, rad, tub, x, y, z) {
      put(mat, torusGeo(R, tube, rad, tub), x * S, y * S, z * S, Math.PI / 2, 0, 0);
    }
    function ringZ(mat, R, tube, rad, tub, x, y, z) {
      put(mat, torusGeo(R, tube, rad, tub), x * S, y * S, z * S);
    }
    function ball(mat, r, x, y, z, sx, sy, sz) {
      put(mat, sphereGeo, x * S, y * S, z * S, 0, 0, 0,
        r * S * (sx == null ? 1 : sx), r * S * (sy == null ? 1 : sy), r * S * (sz == null ? 1 : sz));
    }
    function strut(mat, p0, p1, w, h) {
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dy, dz) || 0.001;
      _d.set(dx / len, dy / len, dz / len);
      _q.setFromUnitVectors(new T.Vector3(1, 0, 0), _d);
      _m.compose(
        _v.set((p0[0] + p1[0]) / 2 * S, (p0[1] + p1[1]) / 2 * S, (p0[2] + p1[2]) / 2 * S),
        _q, _s.set(len * S, (h == null ? w : h) * S, w * S)
      );
      const g = unit.clone();
      g.applyMatrix4(_m);
      push(mat, g);
    }
    function cable(mat, p0, p1, sag, segs, w) {
      let prev = p0;
      for (let i = 1; i <= segs; i++) {
        const k = i / segs;
        const p = [
          p0[0] + (p1[0] - p0[0]) * k,
          p0[1] + (p1[1] - p0[1]) * k - Math.sin(k * Math.PI) * sag,
          p0[2] + (p1[2] - p0[2]) * k,
        ];
        strut(mat, prev, p, w == null ? 0.09 : w);
        prev = p;
      }
    }
    function loft(mat, profiles, radial) {
      const ps = profiles.map((p) => ({
        x: p.x * S, y: (p.y || 0) * S, ry: p.ry * S, rz: p.rz * S,
      }));
      put(mat, kit.loftHull(ps, radial), 0, 0, 0);
    }
    function P(x, y, z) { return [x * S, y * S, z * S]; }
    function hazard(x, y, z, sx, sy, sz) {
      hazards.push([
        x * S, y * S, z * S,
        (sx == null ? 0.42 : sx) * S, (sy == null ? 0.3 : sy) * S, (sz == null ? 0.42 : sz) * S,
      ]);
    }
    function flush() {
      const out = [];
      bins.forEach((list, mat) => {
        const geo = mergeParts(T, list);
        if (geo) out.push({ geo, mat });
      });
      bins.clear();
      return out;
    }
    return {
      T, MAT, S, kit, P, hazard, hazards, box, cb, cyl, cylX, cylZ, ringX, ringY, ringZ,
      ball, strut, cable, loft, flush,
    };
  }

  /* merged little box cluster (lamps) cached per key */
  function boxesGeo(kit, key, list) {
    return kit.cached('en:boxes:' + key, () => {
      const T = kit.T;
      const unit = kit.cached('en:unit', () => new T.BoxGeometry(1, 1, 1));
      const geos = list.map((b) => {
        const g = unit.clone();
        g.scale(b[3], b[4], b[5]);
        g.translate(b[0], b[1], b[2]);
        return g;
      });
      const merged = mergeParts(T, geos);
      return merged;
    });
  }

  /* additive engine plume: unit cone with a vertex-colour falloff.
     Base (bright) at +X, tip (transparent) at -X. */
  function plumeGeo(kit, key, rgb) {
    return kit.cached('en:plume:' + key, () => {
      const T = kit.T;
      const g = new T.ConeGeometry(1, 1, 12, 1, true);
      g.rotateZ(Math.PI / 2);
      const pa = g.attributes.position;
      const ca = new Float32Array(pa.count * 3);
      for (let i = 0; i < pa.count; i++) {
        const t = Math.max(0, Math.min(1, pa.getX(i) + 0.5));
        const f = Math.pow(t, 1.8);
        ca[i * 3] = rgb[0] * f;
        ca[i * 3 + 1] = rgb[1] * f;
        ca[i * 3 + 2] = rgb[2] * f;
      }
      g.setAttribute('color', new T.BufferAttribute(ca, 3));
      g.computeBoundingSphere();
      return g;
    });
  }

  function addStatics(T, root, parts) {
    for (let i = 0; i < parts.length; i++) root.add(new T.Mesh(parts[i].geo, parts[i].mat));
  }

  function flashMat(kit, color, intensity) {
    const m = kit.emissiveMat(color, intensity);
    m.userData.owned = true;
    return m;
  }

  /* ================================================================== *
   *  RAIDER  (also the base of the ELITE)  — length 38 / 52
   * ================================================================== */
  function raiderBody(B, kit, elite) {
    const MAT = B.MAT;
    const rnd = kit.seeded(elite ? 7731 : 4231);
    const meta = { hazards: B.hazards };

    /* ---- 1. welded wedge hull (angular cross-section) ------------------ */
    B.loft(MAT.hullDark, [
      { x: -18.0, ry: 2.2, rz: 3.0, y: 0.2 },
      { x: -15.0, ry: 2.9, rz: 4.2, y: 0.4 },
      { x: -10.0, ry: 3.4, rz: 5.2, y: 0.5 },
      { x: -4.0, ry: 3.6, rz: 5.6, y: 0.5 },
      { x: 2.0, ry: 3.3, rz: 5.2, y: 0.4 },
      { x: 8.0, ry: 2.7, rz: 4.4, y: 0.3 },
      { x: 13.0, ry: 2.0, rz: 3.4, y: 0.2 },
      { x: 16.4, ry: 1.2, rz: 2.2, y: 0.1 },
      { x: 17.6, ry: 0.6, rz: 1.2, y: 0.0 },
    ], 12);

    // dark deck pan, belly and keel
    B.cb(MAT.hullCarbon, 20.0, 0.42, 4.0, 0.18, -1.5, 4.06, 0);
    B.box(MAT.hullDark, 19.0, 0.12, 0.16, -1.5, 4.28, 1.3);
    B.cb(MAT.hullDark, 6.6, 0.18, 3.6, 0.08, -4.6, 4.28, 0);
    B.cb(MAT.hullDark, 5.6, 0.18, 3.4, 0.08, 8.0, 4.24, 0);
    B.box(MAT.hullDark, 19.0, 0.12, 0.16, -1.5, 4.28, -1.3);
    B.cb(MAT.hullCarbon, 15.0, 0.7, 5.0, 0.24, -1.0, -2.2, 0);
    B.cb(MAT.hullDark, 10.0, 0.5, 2.8, 0.18, 0.5, -2.7, 0);
    B.box(MAT.copper, 8.0, 0.13, 0.15, -1.0, -2.5, 1.5);
    B.box(MAT.copper, 8.0, 0.13, 0.15, -1.0, -2.5, -1.5);

    /* ---- 2. flank chines: the knife silhouette ------------------------ */
    for (let i = 0; i < 6; i++) {
      const x = -10.5 + i * 4.4;
      B.cb(i % 2 ? MAT.hullGun : MAT.hullDark, 4.1, 1.15, 2.0, 0.3, x, 1.95, 5.25, 0, 0, 0.02);
      B.cb(MAT.hullCarbon, 4.0, 0.4, 2.3, 0.12, x, 1.2, 5.5);
    }
    B.cb(MAT.hullGun, 4.0, 1.15, 2.0, 0.3, 15.0, 1.95, 4.75, 0, -0.06, 0.02);
    B.box(MAT.copper, 23.5, 0.11, 0.13, 1.0, 2.52, 6.2);
    B.cb(MAT.hullCarbon, 21.0, 0.95, 1.7, 0.28, -1.5, 1.75, -5.25);
    B.box(MAT.copper, 20.0, 0.11, 0.13, -1.5, 2.22, -6.0);
    // chine ribs and rivet rows
    for (let i = 0; i < 7; i++) {
      const x = -11.0 + i * 4.2;
      B.box(MAT.hullDark, 0.45, 0.5, 2.2, x, 2.1, 5.5);
      B.box(MAT.steel, 0.12, 0.12, 0.12, x + 0.9, 2.55, 6.24);
      B.box(MAT.hullDark, 0.4, 0.4, 1.9, x, 2.0, -5.45);
    }

    /* ---- 3. bow: ram, split mandible prongs, chin gun ----------------- */
    B.cb(MAT.hullGun, 2.6, 2.2, 3.2, 0.45, 18.4, 0.55, 0);
    B.cb(MAT.hullCarbon, 1.3, 1.3, 2.2, 0.24, 19.5, 0.5, 0);
    B.cb(MAT.copper, 0.5, 0.75, 2.9, 0.14, 18.9, 1.35, 0);
    B.hazard(18.9, 1.0, 1.35, 0.3, 0.5, 0.55);
    B.hazard(18.9, 1.0, -1.35, 0.3, 0.5, 0.55);
    // starboard mandible: long blade
    B.cb(MAT.hullGun, 8.6, 0.75, 1.0, 0.26, 15.4, 0.4, 3.55, 0, -0.13, 0);
    B.cb(MAT.hullCarbon, 8.2, 0.35, 0.65, 0.1, 15.4, -0.02, 3.5, 0, -0.13, 0);
    B.box(MAT.copper, 7.6, 0.09, 0.1, 15.4, 0.44, 3.98, 0, -0.13, 0);
    B.ball(MAT.navGreen, 0.1, 18.7, 0.44, 4.6);
    // port mandible: shorter, bent outward
    B.cb(MAT.hullGun, 6.8, 0.7, 0.9, 0.24, 13.8, 0.3, -3.4, 0, 0.15, 0.02);
    B.cb(MAT.hullCarbon, 3.0, 0.4, 0.7, 0.12, 10.6, 0.2, -3.15, 0, 0.15, 0);
    B.ball(MAT.navRed, 0.1, 17.2, 0.2, -3.85);
    // chin turret
    B.cb(MAT.hullDark, 2.4, 1.1, 2.0, 0.22, 13.6, -2.35, 0);
    B.cylX(MAT.hullDark, 0.28, 0.36, 4.2, 8, 16.4, -2.35, 0.55);
    B.cylX(MAT.hullDark, 0.28, 0.36, 4.2, 8, 16.4, -2.35, -0.55);
    B.ringX(MAT.copper, 0.38, 0.08, 4, 8, 18.4, -2.35, 0.55);
    B.ringX(MAT.copper, 0.38, 0.08, 4, 8, 18.4, -2.35, -0.55);

    /* ---- 4. bridge castle, offset to port ----------------------------- */
    B.cb(MAT.hullDark, 5.0, 2.4, 4.2, 0.45, 9.4, 4.55, -1.0);
    B.cb(MAT.hullGun, 4.2, 1.6, 3.5, 0.34, 9.4, 6.35, -1.0);
    B.cb(MAT.hullCarbon, 2.8, 0.9, 2.5, 0.24, 9.4, 7.55, -1.0);
    B.box(MAT.hullBone, 4.4, 0.12, 0.16, 9.4, 5.82, -2.78);
    B.box(MAT.copper, 4.3, 0.09, 0.14, 9.4, 7.18, -2.66);
    // window bands on the forward face
    for (let i = 0; i < 3; i++) {
      B.box(MAT.windowWarm, 0.18, 0.3, 0.55, 11.65, 6.42, -2.0 + i * 1.05);
      B.box(MAT.windowDeep, 0.16, 0.24, 0.45, 11.78, 5.22, -1.9 + i * 1.0);
    }
    B.box(MAT.glass, 0.28, 0.72, 2.9, 11.55, 6.4, -1.0);
    B.box(MAT.hullCarbon, 0.4, 0.22, 3.2, 11.62, 7.0, -1.0);
    // side windows + rail
    for (let i = 0; i < 3; i++) {
      B.box(MAT.windowWarm, 0.7, 0.3, 0.2, 8.4 + i * 1.1, 6.3, 0.82);
      B.box(MAT.windowCool, 0.55, 0.22, 0.2, 8.6 + i * 1.1, 5.15, 0.9);
      B.box(MAT.windowWarm, 0.7, 0.3, 0.2, 8.4 + i * 1.1, 6.3, -2.82);
    }
    B.box(MAT.copper, 0.1, 0.1, 3.2, 7.9, 7.0, -1.0);
    // bridge mast + dish
    B.cyl(MAT.steel, 0.07, 0.02, 2.2, 4, 8.0, 8.8, -1.8);
    B.ball(MAT.navRed, 0.11, 8.0, 9.95, -1.8);
    B.cyl(MAT.steel, 0.1, 0.07, 1.1, 5, 10.6, 8.3, -2.6);
    B.ball(MAT.hullBone, 0.6, 10.6, 8.9, -2.6, 1, 0.24, 1);
    // sensor eye on the bridge brow
    B.cb(MAT.hullCarbon, 1.5, 1.0, 1.2, 0.2, 11.9, 5.55, 0.9);
    B.cylX(MAT.hullDark, 0.62, 0.48, 0.6, 10, 12.4, 5.55, 0.9);
    meta.eye = B.P(12.72, 5.55, 0.9);
    meta.eyeR = 0.42;
    // lit cargo door on the starboard flank
    B.cb(MAT.hullDark, 2.8, 1.7, 0.3, 0.08, 6.0, 1.0, 4.55);
    B.box(MAT.windowWarm, 2.4, 0.5, 0.16, 6.0, 1.0, 4.72);
    B.box(MAT.hullBone, 2.9, 0.12, 0.2, 6.0, 1.85, 4.66);
    B.box(MAT.hullBone, 2.9, 0.12, 0.2, 6.0, 0.15, 4.66);

    /* ---- 5. starboard shoulder pod: armour + big cannon --------------- */
    B.cb(MAT.hullGun, 10.0, 2.6, 3.2, 0.5, -2.5, 2.8, 5.9);
    B.cb(MAT.hullCarbon, 10.4, 0.4, 3.4, 0.12, -2.5, 1.32, 5.9);
    B.cb(MAT.hullGun, 8.2, 0.9, 2.8, 0.28, -3.5, 4.4, 5.65);
    B.cb(MAT.hullLight, 5.6, 0.34, 2.2, 0.12, -3.6, 4.92, 5.55);
    B.cb(MAT.hullCarbon, 5.2, 0.5, 2.0, 0.16, -1.2, 5.0, 5.5);
    B.box(MAT.hullBone, 8.0, 0.11, 0.16, -3.5, 4.86, 7.04);
    B.box(MAT.hullBone, 5.0, 0.1, 0.14, -1.2, 5.28, 6.46);
    B.cb(MAT.copper, 2.8, 1.1, 1.4, 0.14, -7.2, 3.5, 6.55, 0, 0.1, 0.1);
    B.box(MAT.hullDark, 8.0, 0.16, 0.4, -3.5, 4.65, 7.15);
    for (let i = 0; i < 4; i++) {
      B.box(MAT.amberLight, 0.24, 0.17, 0.24, 0.1 - i * 1.8, 4.8, 6.65);
    }
    // shoulder cannon, forward
    B.cb(MAT.hullDark, 2.8, 1.4, 1.8, 0.2, 2.8, 3.95, 6.0);
    B.cylX(MAT.hullGun, 0.42, 0.56, 5.2, 10, 6.4, 3.95, 6.0);
    B.ringX(MAT.copper, 0.58, 0.1, 4, 10, 9.0, 3.95, 6.0);
    B.ringX(MAT.steel, 0.5, 0.08, 4, 10, 4.3, 3.95, 6.0);
    B.box(MAT.copper, 0.7, 0.2, 0.22, 3.4, 3.55, 6.0);
    // barrel heat shroud
    B.cb(MAT.hullCarbon, 1.4, 0.5, 0.5, 0.1, 6.9, 4.25, 6.0);

    /* ---- 6. port side: open repair frame, pipes, drums ---------------- */
    // outrigger rail and ribs
    B.cb(MAT.hullGun, 17.0, 0.5, 0.5, 0.14, -3.5, 1.0, -6.55);
    for (let i = 0; i < 4; i++) {
      const x = -11.5 + i * 5.8;
      B.strut(MAT.steel, [x, 1.7, -4.8], [x + 1.1, 1.0, -6.55], 0.26);
      B.strut(MAT.hullDark, [x + 1.1, 1.0, -6.55], [x + 0.3, 3.6, -5.1], 0.16);
      B.box(MAT.hullDark, 0.4, 0.4, 0.4, x + 1.1, 1.0, -6.55);
    }
    // pipe bundle
    B.cylX(MAT.copper, 0.24, 0.24, 15.0, 8, -0.5, 2.55, -5.25);
    B.cylX(MAT.copper, 0.19, 0.19, 13.0, 8, -0.5, 2.1, -5.7);
    B.cylX(MAT.steel, 0.14, 0.14, 11.0, 8, -0.5, 2.95, -5.45);
    for (let i = 0; i < 5; i++) {
      const x = -8.5 + i * 3.6;
      B.box(MAT.hullDark, 0.32, 0.75, 0.95, x, 2.5, -5.45);
      B.box(MAT.copper, 0.22, 0.13, 0.55, x, 2.94, -5.2);
    }
    // fuel drum on the rail
    B.cylX(MAT.hullBone, 0.85, 0.85, 3.2, 10, -8.6, 1.95, -6.55);
    B.ringX(MAT.copper, 0.88, 0.1, 4, 10, -10.1, 1.95, -6.55);
    B.ringX(MAT.copper, 0.88, 0.1, 4, 10, -7.1, 1.95, -6.55);
    // strapped cargo crate
    B.cb(MAT.copper, 3.6, 1.7, 1.7, 0.2, -13.2, 2.75, -6.15, 0, 0.06, 0.04);
    B.box(MAT.hullDark, 3.7, 0.2, 1.75, -13.2, 2.75, -6.15);
    B.box(MAT.hullDark, 0.2, 1.75, 1.75, -14.2, 2.75, -6.15);
    B.box(MAT.hullPale, 1.1, 0.14, 1.1, -13.1, 3.65, -6.15);
    // patched plate + weathering
    B.cb(MAT.hullLight, 4.4, 1.3, 0.42, 0.12, 6.3, 1.9, -4.95, 0, 0, 0.12);
    B.box(MAT.copper, 3.2, 0.14, 0.18, 6.5, 2.4, -5.18);
    B.cb(MAT.hullCarbon, 2.4, 0.9, 0.36, 0.08, 12.0, 1.2, -3.9, 0, 0, 0.06);
    // jury-rigged antenna rack
    B.cb(MAT.hullDark, 1.3, 0.5, 1.1, 0.14, 3.0, 3.15, -5.55);
    B.strut(MAT.steel, [3.0, 3.3, -5.55], [0.4, 6.9, -6.3], 0.1);
    B.strut(MAT.steel, [3.0, 3.3, -5.55], [5.4, 5.9, -6.5], 0.08);
    B.ball(MAT.navRed, 0.12, 0.4, 6.95, -6.3);
    B.ball(MAT.navWhite, 0.1, 5.4, 5.95, -6.5);

    // amber marker strips on the flanks
    for (let i = 0; i < 5; i++) {
      B.box(MAT.amberLight, 0.9, 0.16, 0.2, -10.0 + i * 4.6, 2.62, 6.11);
      B.box(MAT.amberLight, 0.9, 0.16, 0.2, -10.0 + i * 4.6, 2.32, -5.92);
    }
    // reactor vent on the port shoulder, warm glow
    B.cb(MAT.hullDark, 3.4, 1.6, 0.4, 0.08, 0.5, 3.2, -4.6);
    B.box(MAT.amberLight, 3.0, 0.5, 0.18, 0.5, 3.2, -4.82);
    B.box(MAT.hullCarbon, 3.2, 0.26, 0.3, 0.5, 3.55, -4.78);

    /* ---- 7. dorsal spine, vents, tail fin ----------------------------- */
    B.box(MAT.copper, 15.0, 0.1, 0.14, -1.0, 4.32, 0.55);
    B.box(MAT.copper, 15.0, 0.1, 0.14, -1.0, 4.32, -0.55);
    // vent banks
    for (let i = 0; i < 3; i++) {
      const x = 3.0 + i * 3.0;
      B.box(MAT.hullDark, 1.9, 0.26, 1.0, x, 4.32, 0.72);
      B.box(MAT.hullDark, 1.9, 0.26, 1.0, x, 4.32, -0.72);
      for (let k = 0; k < 4; k++) {
        B.box(MAT.steel, 1.7, 0.06, 0.09, x, 4.48, 0.42 + k * 0.2);
        B.box(MAT.steel, 1.7, 0.06, 0.09, x, 4.48, -0.42 - k * 0.2);
      }
    }
    // deck hatch and winch
    B.cb(MAT.hullGun, 3.2, 0.42, 2.4, 0.16, -6.5, 4.2, 0);
    B.box(MAT.hullCarbon, 2.5, 0.14, 1.8, -6.5, 4.44, 0);
    B.box(MAT.amberLight, 0.26, 0.14, 0.26, -6.5, 4.53, 1.05);
    B.cylZ(MAT.copper, 0.32, 0.32, 2.6, 8, -10.0, 4.35, 0);
    B.box(MAT.hullDark, 0.9, 0.5, 1.2, -10.0, 4.3, 0);
    // tail fin
    B.cb(MAT.hullDark, 3.8, 3.6, 0.45, 0.26, -13.6, 6.4, 0, 0, 0, -0.34);
    B.cb(MAT.hullCarbon, 2.6, 1.6, 0.4, 0.18, -14.9, 7.9, 0, 0, 0, -0.34);
    B.strut(MAT.copper, [-11.2, 4.6, 0], [-15.0, 8.6, 0], 0.12);
    B.box(MAT.hullCarbon, 1.2, 0.5, 0.55, -14.3, 7.4, 0);
    B.hazard(-14.9, 8.72, 0, 0.34, 0.26, 0.26);
    // port outrigger pylon (silhouette counterweight to the shoulder pod)
    B.strut(MAT.steel, [-1.5, 2.9, -5.0], [-1.2, 2.3, -7.8], 0.3);
    B.strut(MAT.hullDark, [-1.5, 1.7, -5.2], [-1.2, 2.3, -7.8], 0.2);
    B.cb(MAT.hullGun, 4.2, 0.35, 2.4, 0.16, -2.6, 2.35, -7.7, 0, 0.1, -0.05);
    B.cb(MAT.hullCarbon, 1.6, 0.5, 1.2, 0.1, -1.0, 2.25, -8.3);
    B.box(MAT.amberLight, 0.3, 0.2, 0.3, -0.4, 2.5, -8.3);
    B.cyl(MAT.steel, 0.05, 0.02, 1.8, 4, -4.4, 3.3, -7.6);
    B.ball(MAT.navRed, 0.1, -4.4, 4.2, -7.6);
    // small stern fins
    [-1, 1].forEach((sgn) => {
      B.cb(MAT.hullGun, 3.6, 0.35, 1.9, 0.12, -14.6, 2.8, sgn * 5.6, 0, 0, sgn * 0.22);
      B.box(MAT.copper, 3.2, 0.08, 0.1, -14.6, 3.0, sgn * 6.4);
    });
    // antennas + radar
    B.cyl(MAT.steel, 0.05, 0.015, 2.6, 4, -6.2, 5.7, 1.4);
    B.cyl(MAT.steel, 0.045, 0.012, 2.0, 4, -8.0, 5.4, -1.3);
    B.ball(MAT.navWhite, 0.1, -6.2, 7.05, 1.4);
    B.ball(MAT.navRed, 0.09, -8.0, 6.45, -1.3);
    B.cyl(MAT.steel, 0.12, 0.09, 1.3, 6, 1.4, 4.5, -2.4);
    B.ball(MAT.hullBone, 0.8, 1.4, 5.15, -2.4, 1, 0.24, 1);
    // cables
    B.cable(MAT.hullDark, [7.4, 4.72, 1.15], [-11.4, 5.2, 0.4], 0.6, 6, 0.08);
    B.cable(MAT.copper, [3.0, 3.5, -5.5], [-10.6, 3.0, -4.9], 0.45, 5, 0.06);
    B.cable(MAT.copper, [-7.0, 3.3, 5.6], [-13.0, 3.0, 5.6], 0.3, 4, 0.06);

    /* ---- 8. stern engine bank ----------------------------------------- */
    B.cb(MAT.hullDark, 5.0, 5.0, 8.8, 0.5, -16.2, 0.8, 0);
    B.cb(MAT.hullCarbon, 1.8, 3.9, 7.2, 0.26, -18.3, 0.8, 0);
    B.box(MAT.hullCarbon, 3.0, 3.4, 0.26, -17.3, 0.8, 0);
    B.box(MAT.copper, 0.24, 2.8, 0.24, -17.3, 3.0, 0);
    B.box(MAT.amberLight, 2.4, 0.2, 0.18, -18.5, 3.1, 2.0);
    B.box(MAT.amberLight, 2.4, 0.2, 0.18, -18.5, 3.1, -2.0);
    B.hazard(-18.7, 0.9, 3.5, 0.24, 0.28, 1.0);
    B.hazard(-18.7, 0.9, -3.5, 0.24, 0.28, 1.0);

    const nozzles = [];
    [[-3.05, 0.9, 2.15], [3.05, 0.9, 2.15]].forEach(([z, y, r], i) => {
      B.cylX(MAT.hullGun, r, 1.4, 3.4, 16, -18.1, y, z, true);
      B.cylX(MAT.hullCarbon, r * 0.85, 1.18, 3.0, 14, -18.1, y, z, true);
      B.ringX(MAT.copper, r + 0.04, 0.13, 4, 16, -19.74, y, z);
      B.ringX(MAT.steel, 1.43, 0.1, 4, 12, -16.4, y, z);
      B.box(MAT.hullDark, 0.38, 0.38, 0.38, -18.7, y + r + 0.18, z);
      nozzles.push({ p: B.P(-19.6, y, z), r: r, len: 2.3 + i * 0.3 });
    });
    // asymmetric outrigger engine
    B.cb(MAT.hullDark, 2.2, 1.6, 3.8, 0.28, -13.1, 2.9, 5.4);
    B.cb(MAT.hullGun, 1.2, 1.0, 3.0, 0.2, -11.4, 2.7, 5.2);
    B.box(MAT.copper, 0.7, 0.16, 0.5, -12.4, 3.7, 5.4);
    B.strut(MAT.steel, [-11.6, 2.7, 4.4], [-11.0, 2.4, 5.2], 0.26);
    B.cylX(MAT.hullGun, 1.12, 0.78, 2.2, 12, -15.9, 2.9, 5.4, true);
    B.ringX(MAT.copper, 1.16, 0.1, 4, 12, -17.0, 2.9, 5.4);
    nozzles.push({ p: B.P(-16.9, 2.9, 5.4), r: 1.1, len: 1.8 });
    // heat fins
    [-1.9, 1.9].forEach((z) => {
      B.cb(MAT.hullCarbon, 3.0, 1.5, 0.16, 0.08, -15.0, 3.7, z, 0, 0, -0.16);
      B.box(MAT.copper, 2.8, 0.1, 0.22, -15.0, 4.4, z);
    });
    B.cb(MAT.hullGun, 3.8, 0.5, 9.0, 0.16, -14.0, 4.25, 0);
    B.box(MAT.copper, 3.4, 0.08, 0.14, -14.0, 4.52, 4.4);
    B.box(MAT.copper, 3.4, 0.08, 0.14, -14.0, 4.52, -4.4);

    /* ---- 9. elite: extra armour, spikes, fourth engine ---------------- */
    if (elite) {
      B.cb(MAT.hullBone, 9.0, 1.4, 0.9, 0.3, -2.0, 2.0, -4.95, 0, 0, 0.04);
      B.cb(MAT.hullLight, 6.5, 1.1, 0.8, 0.26, -7.5, 2.6, -4.8, 0, 0, -0.06);
      B.cb(MAT.hullGun, 7.0, 1.8, 1.8, 0.3, -10.5, 1.4, -5.5);
      B.box(MAT.steel, 6.2, 0.18, 0.2, -10.5, 2.35, -6.2);
      B.cb(MAT.hullBone, 5.0, 1.0, 2.0, 0.3, 8.5, 2.2, 5.2, 0, -0.12, 0.08);
      B.cb(MAT.copper, 2.6, 0.9, 1.4, 0.14, 12.4, 1.6, 4.6, 0, 0.1, 0);
      B.hazard(-13.0, 3.6, -5.9, 0.5, 0.36, 0.5);
      B.hazard(1.0, 4.3, 5.9, 0.35, 0.3, 0.4);
      // spike rack
      [[2.4, 0.5, 0.34], [-2.4, 0.5, 0.34], [4.4, 2.6, 0.26], [-4.4, 2.4, 0.26]].forEach(([z, y, r]) => {
        B.cylX(MAT.hullPale, r, 0.02, 5.8, 6, 20.6, y, z);
        B.cylX(MAT.hullCarbon, r * 1.5, r * 0.6, 1.0, 6, 18.0, y, z);
      });
      for (let i = 0; i < 5; i++) {
        const x = -10.5 + i * 3.6;
        B.cyl(MAT.hullDark, 0.2, 0.02, 1.9, 5, x, 4.6, 6.2, 0, 0, -0.5);
      }
      // fourth engine, hard port
      B.cb(MAT.hullDark, 1.6, 1.5, 3.2, 0.2, -15.0, -1.4, -5.4);
      B.cylX(MAT.hullGun, 1.05, 0.75, 2.4, 12, -17.0, -1.4, -5.4, true);
      B.ringX(MAT.amberLight, 1.1, 0.12, 4, 12, -18.15, -1.4, -5.4);
      nozzles.push({ p: B.P(-18.1, -1.4, -5.4), r: 1.02, len: 4.4 });
      B.cb(MAT.hullGun, 0.5, 2.4, 3.4, 0.2, -11.6, 6.3, 0, 0, 0, 0);
      B.cyl(MAT.steel, 0.07, 0.02, 3.0, 4, -11.6, 8.4, 0);
      B.ball(MAT.amberLight, 0.16, -11.6, 9.9, 0);
      // dorsal armour ridge
      for (let i = 0; i < 5; i++) {
        const x = -9.5 + i * 3.4;
        B.cb(MAT.hullGun, 2.6, 0.5, 3.0, 0.2, x, 4.55, 0);
        B.box(MAT.hullBone, 2.2, 0.1, 2.6, x, 4.82, 0);
        B.box(MAT.copper, 2.2, 0.1, 0.2, x, 4.86, 1.25);
        B.box(MAT.copper, 2.2, 0.1, 0.2, x, 4.86, -1.25);
        B.cyl(MAT.hullDark, 0.18, 0.02, 1.3, 5, x, 5.3, 0);
      }
      // port weapon pod
      B.cb(MAT.hullGun, 4.6, 2.2, 2.4, 0.3, -4.5, 3.0, -5.6);
      B.cb(MAT.hullBone, 3.4, 0.8, 1.8, 0.2, -4.5, 4.2, -5.4);
      B.cylX(MAT.hullDark, 0.4, 0.5, 4.4, 8, -0.4, 3.2, -5.9);
      B.ringX(MAT.copper, 0.52, 0.09, 4, 8, 1.6, 3.2, -5.9);
      B.hazard(-6.6, 4.3, -5.4, 0.4, 0.3, 0.4);
      // heavy ribs + bolts
      for (let i = 0; i < 6; i++) {
        const x = -12.0 + i * 4.2;
        B.cb(MAT.hullCarbon, 0.5, 2.2, 0.4, 0.08, x, 1.4, 5.9);
        B.cb(MAT.hullCarbon, 0.5, 2.2, 0.4, 0.08, x, 1.4, -5.6);
        B.box(MAT.steel, 0.12, 0.12, 0.12, x, 2.7, 6.18);
        B.box(MAT.steel, 0.12, 0.12, 0.12, x, 2.7, -5.88);
      }
      // second tail fin + mast light
      B.cb(MAT.hullGun, 2.0, 2.4, 0.4, 0.2, -14.6, 7.6, 0, 0, 0, -0.5);
      B.cyl(MAT.steel, 0.05, 0.02, 1.6, 4, -15.4, 9.2, 0);
      B.ball(MAT.amberLight, 0.14, -15.4, 10.0, 0);
      // extra heat shields
      B.cb(MAT.hullCarbon, 3.0, 2.0, 0.24, 0.08, -18.6, 1.0, 1.6, 0, 0, 0.1);
      B.cb(MAT.hullCarbon, 3.0, 2.0, 0.24, 0.08, -18.6, 1.0, -1.6, 0, 0, 0.1);
      // spare parts strapped along the shoulder
      B.cylX(MAT.steel, 0.14, 0.14, 5.0, 6, -2.0, 4.9, 6.7);
      B.cylX(MAT.copper, 0.12, 0.12, 4.4, 6, -2.0, 5.1, 7.0);
      for (let i = 0; i < 3; i++) B.box(MAT.hullDark, 0.3, 0.4, 0.6, -4.0 + i * 2.0, 4.9, 6.6);
    }

    /* ---- 10. seeded greebles ------------------------------------------ */
    for (let i = 0; i < 38; i++) {
      const x = -13.0 + rnd(27.0);
      const side = rnd() < 0.5 ? 1 : -1;
      const z = side * (3.0 + rnd(1.9));
      const y = 0.4 + rnd(3.2);
      B.box(rnd() < 0.28 ? MAT.copper : MAT.hullDark,
        0.24 + rnd(1.0), 0.1 + rnd(0.3), 0.2 + rnd(0.55), x, y, z);
    }
    for (let i = 0; i < 16; i++) {
      const x = -12.0 + rnd(24.0);
      B.box(MAT.hullDark, 0.2 + rnd(0.45), 0.08 + rnd(0.18), 0.18 + rnd(0.35),
        x, 4.34 + rnd(0.1), (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd(1.0)));
    }
    // rivets along the chine
    for (let i = 0; i < 12; i++) {
      const x = -12.5 + i * 2.6;
      B.box(MAT.steel, 0.1, 0.1, 0.1, x, 2.62, 6.24);
      B.box(MAT.steel, 0.1, 0.1, 0.1, x, 2.3, -6.04);
    }

    /* ---- 7b. extra deck machinery, seams, wear ------------------------ */
    // radiator bank on the port shoulder
    for (let i = 0; i < 4; i++) {
      const z = -2.0 - i * 0.8;
      B.cb(MAT.hullCarbon, 5.6, 1.8, 0.16, 0.06, -8.2, 4.75, z, 0, 0, 0);
      B.box(MAT.steel, 5.2, 0.1, 0.22, -8.2, 5.65, z);
      B.box(MAT.steel, 0.16, 1.6, 0.22, -6.1, 4.75, z);
    }
    // spare pipe rack, starboard deck
    B.cylX(MAT.steel, 0.15, 0.15, 7.2, 6, -8.0, 4.55, 2.9);
    B.cylX(MAT.copper, 0.12, 0.12, 6.4, 6, -8.0, 4.78, 3.15);
    for (let i = 0; i < 3; i++) B.box(MAT.hullDark, 0.32, 0.42, 0.7, -10.4 + i * 2.6, 4.55, 3.05);
    // louvres behind the cockpit
    for (let i = 0; i < 5; i++) {
      B.box(MAT.hullCarbon, 3.0, 0.1, 0.12, 5.4, 4.64, -2.0 - i * 0.4);
    }
    B.box(MAT.hullCarbon, 3.4, 0.2, 2.4, 5.4, 4.5, -3.2);
    // side panel seams
    for (let i = 0; i < 9; i++) {
      const x = -13.0 + i * 3.3;
      B.box(MAT.hullDark, 0.09, 0.9, 0.1, x, 3.35, 4.9);
      B.box(MAT.hullDark, 0.09, 0.9, 0.1, x, 3.3, -4.9);
    }
    // welded patches / rust streaks
    B.cb(MAT.hullDark, 2.4, 1.1, 0.3, 0.06, -4.6, 2.9, 4.86, 0, 0, 0.05);
    B.box(MAT.copper, 1.8, 0.1, 0.16, -4.8, 3.55, 5.0);
    B.cb(MAT.hullDark, 1.8, 0.9, 0.26, 0.05, 13.2, 2.0, -4.35, 0, 0, 0.08);
    B.box(MAT.copper, 1.4, 0.08, 0.14, 13.4, 2.5, -4.45);
    // stern tow gear
    B.cylX(MAT.steel, 0.28, 0.28, 2.4, 8, -19.0, -1.6, 4.6);
    B.ringX(MAT.copper, 0.32, 0.09, 4, 10, -20.1, -1.6, 4.6);
    B.box(MAT.hullDark, 0.5, 0.5, 1.2, -18.2, -1.6, 4.6);
    // additional hull bolts
    for (let i = 0; i < 18; i++) {
      const x = -12.0 + i * 1.5;
      const sgn = i % 2 ? 1 : -1;
      B.box(MAT.steel, 0.09, 0.09, 0.09, x, 2.75, sgn * 6.28);
    }

    /* ---- anchors ------------------------------------------------------ */
    meta.glow = B.P(-19.2, 1.0, 0);
    meta.glowScale = 9;
    meta.nozzles = nozzles;
    meta.hazardList = B.hazards;
    return meta;
  }

  function hazList(B) {
    return B.hazards;
  }

  /* ================================================================== *
   *  DRONE — compact automated security, rotor ring, one red eye
   * ================================================================== */
  function droneBody(B, kit) {
    const MAT = B.MAT;
    const meta = { hazards: B.hazards };

    /* black chassis + white armour shell */
    B.cb(MAT.hullCarbon, 5.0, 1.4, 4.4, 0.42, 0.4, -1.35, 0);
    B.cb(MAT.hullPale, 4.6, 2.2, 3.9, 0.5, 0.4, 0.3, 0);
    B.cb(MAT.hullCarbon, 4.7, 0.45, 4.0, 0.12, 0.4, 1.42, 0);
    B.cb(MAT.hullPale, 3.9, 0.5, 3.3, 0.16, 0.4, 1.66, 0);
    B.box(MAT.hullDark, 0.26, 0.16, 3.4, 0.4, 1.94, 0);
    B.box(MAT.hullDark, 3.4, 0.16, 0.26, 0.4, 1.94, 0);
    // black/white alternating side panels
    [-1, 1].forEach((sgn) => {
      B.cb(MAT.hullPale, 1.5, 0.9, 0.4, 0.12, 0.5, 0.6, sgn * 2.0);
      B.cb(MAT.hullCarbon, 1.4, 0.7, 0.35, 0.1, 0.4, -0.6, sgn * 2.05);
      B.box(MAT.hullDark, 1.2, 0.18, 0.4, 0.4, 1.2, sgn * 2.02);
    });
    // rear vent block and twin thrusters
    B.cb(MAT.hullDark, 2.6, 1.6, 1.4, 0.24, -2.6, 0.15, 0);
    for (let i = 0; i < 4; i++) B.box(MAT.steel, 2.2, 0.1, 0.12, -2.6, 0.9 - i * 0.3, 0.72);
    [-1.1, 1.1].forEach((z) => {
      B.cylX(MAT.hullGun, 0.34, 0.24, 1.0, 8, -3.9, -0.4, z, true);
      B.ringX(MAT.copper, 0.36, 0.07, 4, 10, -4.35, -0.4, z);
    });
    // white nose armour + black collar
    B.cb(MAT.hullPale, 1.9, 1.7, 3.0, 0.4, 3.2, 0.25, 0);
    B.cb(MAT.hullCarbon, 1.2, 1.2, 2.2, 0.24, 4.0, 0.2, 0);
    B.box(MAT.hullDark, 0.5, 1.0, 2.4, 3.2, 0.25, 0);
    // single red eye: dark cowl + lens barrel
    B.cylX(MAT.hullDark, 1.15, 0.95, 0.9, 14, 4.55, 0.25, 0);
    B.ringX(MAT.steel, 1.14, 0.09, 4, 14, 5.02, 0.25, 0);
    B.box(MAT.hullCarbon, 0.35, 0.55, 2.2, 4.9, 0.85, 0);
    B.box(MAT.hullCarbon, 0.35, 0.55, 2.2, 4.9, -0.35, 0);
    // top sensor dome + mast
    B.ball(MAT.hullDark, 1.35, -0.4, 1.75, -1.0, 1, 0.6, 1);
    B.cyl(MAT.steel, 0.055, 0.02, 2.4, 4, -1.3, 2.2, 1.3);
    B.ball(MAT.navRed, 0.11, -1.3, 3.45, 1.3);
    B.cyl(MAT.steel, 0.045, 0.015, 1.5, 4, 1.2, 2.1, -1.5);
    B.ball(MAT.navWhite, 0.08, 1.2, 2.9, -1.5);
    // underside scanner + skids
    B.cb(MAT.hullDark, 1.8, 0.7, 1.8, 0.2, 1.1, -2.25, 0);
    B.ball(MAT.roseLight, 0.24, 1.1, -2.65, 0);
    [-1, 1].forEach((sgn) => {
      B.cb(MAT.hullCarbon, 2.6, 0.24, 0.4, 0.1, 0.8, -2.0, sgn * 1.5);
    });
    // static arms tying the core to the rotor plane
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 + 0.55;
      const cx = Math.cos(a), cz = Math.sin(a);
      B.strut(MAT.hullDark, [cx * 2.2, -0.85, cz * 2.2], [cx * 6.9, -0.85, cz * 6.9], 0.34);
      B.cb(MAT.hullGun, 0.9, 0.55, 0.9, 0.12, cx * 5.0, -0.85, cz * 5.0);
      B.cb(MAT.hullPale, 0.8, 0.2, 0.8, 0.08, cx * 5.0, -0.52, cz * 5.0);
    }
    // rotor shroud ring under the blades
    B.ringY(MAT.hullCarbon, 8.55, 0.22, 5, 44, 0, -0.42, 0);
    // little greebles around the hull
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const r = 2.2 + (i % 3) * 0.45;
      B.box(i % 4 === 0 ? MAT.steel : MAT.hullDark, 0.22 + (i % 3) * 0.1, 0.12,
        0.2 + (i % 2) * 0.12, Math.cos(a) * r, 0.7 + (i % 2) * 0.5, Math.sin(a) * r);
    }

    meta.eye = B.P(5.15, 0.25, 0);
    meta.eyeR = 0.82;
    meta.glow = B.P(5.0, 0.25, 0);
    meta.glowScale = 6.5;
    meta.hazardList = B.hazards.concat([
      B.P(-3.2, 0.2, 2.0).concat([0.3, 0.24, 0.3]),
      B.P(-3.2, 0.2, -2.0).concat([0.3, 0.24, 0.3]),
    ]);
    return meta;
  }

  /* rotor: ring + four blades; spins on its own group */
  function droneRotorGeo(kit) {
    return kit.cached('en:drone:rotor', () => {
      const T = kit.T;
      const geos = [];
      const ring = new T.TorusGeometry(8.55, 0.36, 8, 44);
      ring.rotateX(Math.PI / 2);
      geos.push(ring);
      const hub = new T.TorusGeometry(2.7, 0.34, 6, 28);
      hub.rotateX(Math.PI / 2);
      geos.push(hub);
      const hub2 = new T.TorusGeometry(3.6, 0.12, 4, 32);
      hub2.rotateX(Math.PI / 2);
      geos.push(hub2);
      const unit = new T.BoxGeometry(1, 1, 1);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.6;
        const blade = unit.clone();
        blade.scale(5.6, 0.2, 1.9);
        blade.rotateY(a);
        blade.translate(Math.cos(a) * -3.4, 0, Math.sin(a) * -3.4);
        geos.push(blade);
        const vane = unit.clone();
        vane.scale(1.6, 0.62, 0.55);
        vane.translate(Math.cos(a) * -6.4, 0.16, Math.sin(a) * -6.4);
        geos.push(vane);
      }
      return mergeParts(T, geos);
    });
  }
  function droneTipsGeo(kit) {
    return kit.cached('en:drone:tips', () => {
      const T = kit.T, unit = new T.BoxGeometry(1, 1, 1);
      const geos = [];
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.6;
        const b = unit.clone();
        b.scale(0.5, 0.3, 0.9);
        b.rotateY(a);
        b.translate(Math.cos(a) * 8.4, 0.05, Math.sin(a) * 8.4);
        geos.push(b);
      }
      return mergeParts(T, geos);
    });
  }

  /* ================================================================== *
   *  JELLY — translucent void creature
   * ================================================================== */
  function jellyLathe(T, pts, seg, sx, sy, sz) {
    const p = pts.map(([r, y]) => new T.Vector2(Math.max(0.001, r * sx), y * sy));
    const g = new T.LatheGeometry(p, seg);
    if (sz !== 1) g.scale(1, 1, sz);
    g.computeVertexNormals();
    return g;
  }

  function jellyTendrils(T, count, segs) {
    const roots = [];
    const verts = count * (segs + 1) * 2;
    const pos = new Float32Array(verts * 3);
    const nor = new Float32Array(verts * 3);
    const col = new Float32Array(verts * 3);
    const idx = [];
    const rnd = (i) => {
      const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    for (let t = 0; t < count; t++) {
      const a = (t / count) * TAU + 0.14;
      const rr = 13.2 + rnd(t) * 1.4;
      const len = 10.5 + rnd(t + 7) * 6.5;
      const w = 0.55 + rnd(t + 13) * 0.5;
      roots.push({ a, r: rr, len, w, ph: rnd(t + 21) * TAU, segs });
      const base = t * (segs + 1) * 2;
      for (let i = 0; i <= segs; i++) {
        const k = i / segs;
        const reach = rr * (1 + 0.10 * k);
        const cx = Math.cos(a) * reach;
        const cz = Math.sin(a) * reach;
        const cy = -len * k;
        const ww = w * (1 - k * 0.82);
        const tx = -Math.sin(a) * ww, tz = Math.cos(a) * ww;
        for (let s = 0; s < 2; s++) {
          const o = (base + i * 2 + s) * 3;
          pos[o] = cx + (s ? tx : -tx);
          pos[o + 1] = cy;
          pos[o + 2] = cz + (s ? tz : -tz);
          nor[o] = Math.cos(a) * 0.6;
          nor[o + 1] = 0.3;
          nor[o + 2] = Math.sin(a) * 0.6;
          const f = Math.pow(1 - k, 0.7);
          col[o] = 0.2 + 0.52 * f;
          col[o + 1] = 0.05 + 0.22 * f;
          col[o + 2] = 0.3 + 0.68 * f;
        }
      }
      for (let i = 0; i < segs; i++) {
        const a0 = base + i * 2;
        idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    return { geo, roots, segs };
  }

  function jellyBody(kit) {
    const T = kit.T;
    const MAT = kit.MAT;
    const B = makeBuilder(kit, 1);
    const meta = { hazards: B.hazards };

    meta.bellPts = [
      [14.7, 0.0], [14.9, 1.4], [13.9, 3.7], [11.7, 6.3],
      [8.3, 8.5], [4.3, 10.3], [0.001, 11.3],
    ];

    // rim lobes (scalloped edge)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const r = 14.3 + (i % 2 ? 0.25 : 0);
      B.ball(i % 4 === 0 ? MAT.roseLight : MAT.accentViolet, 0.8,
        Math.cos(a) * r, 0.45 + (i % 2 ? 0.15 : -0.1), Math.sin(a) * r, 1.5, 0.5, 1.5);
    }
    // bioluminescent freckles across the bell
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU * 2.0 + 0.2;
      const yo = 1.8 + (i % 7) * 1.15;
      const rr = 14.4 * Math.pow(1 - (yo / 12.5), 0.62);
      B.ball(i % 4 === 0 ? MAT.roseLight : MAT.accentViolet, 0.2 + (i % 2) * 0.09,
        Math.cos(a) * rr * 0.985, yo, Math.sin(a) * rr * 0.985, 1, 1.6, 1);
    }
    // inner rim ring, cold violet
    B.ringY(MAT.accentViolet, 12.6, 0.2, 5, 40, 0, 1.2, 0);
    B.ringY(MAT.accentViolet, 14.5, 0.13, 4, 44, 0, 0.35, 0);
    B.ringY(MAT.roseLight, 9.8, 0.13, 4, 36, 0, 2.4, 0);
    // mouth / core housing at the rim centre
    B.cb(MAT.roseLight, 5.2, 0.3, 5.2, 0.6, 0, 0.6, 0);
    // front eye cluster (3 dots)
    B.ball(MAT.navWhite, 0.42, 10.4, 5.6, 0);
    B.ball(MAT.roseLight, 0.3, 8.6, 6.7, 2.1);
    B.ball(MAT.roseLight, 0.3, 8.6, 6.7, -2.1);
    // small fins at the rim (direction cue)
    B.cb(MAT.accentViolet, 3.6, 0.35, 1.1, 0.3, 14.0, 0.3, 0, 0, 0.22, 0);
    B.cb(MAT.roseLight, 2.8, 0.28, 0.9, 0.26, 14.4, 1.3, 2.6, 0, 0.1, 0);

    meta.parts = B.flush();
    meta.parts.forEach((p) => { p.geo.userData.owned = true; });

    // bell shells (unique materials per instance)
    const bellGeo = jellyLathe(T, meta.bellPts, 34, 1, 1, 1);
    bellGeo.userData.owned = true;
    const innerGeo = jellyLathe(T, meta.bellPts, 26, 0.78, 0.86, 0.78);
    innerGeo.userData.owned = true;
    const shellMat = new T.MeshPhysicalMaterial({
      color: 0x1d0c2a, emissive: 0x6e2a72, emissiveIntensity: 0.42,
      metalness: 0.06, roughness: 0.42, transparent: true, opacity: 0.46,
      side: T.DoubleSide, depthWrite: false, clearcoat: 0.2, clearcoatRoughness: 0.5,
      envMapIntensity: 0.9,
    });
    shellMat.userData.owned = true;
    const innerMat = new T.MeshBasicMaterial({
      color: 0x6a3aa8, transparent: true, opacity: 0.16,
      side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
    });
    innerMat.userData.owned = true;
    meta.bellGeo = bellGeo;
    meta.innerGeo = innerGeo;
    meta.shellMat = shellMat;
    meta.innerMat = innerMat;

    // core
    meta.coreGeo = jellyLathe(T, [[6.2, 0], [5.8, 2.4], [4.2, 4.6], [2.2, 6.2], [0.001, 7.0]], 20, 1, 1, 1);
    meta.coreGeo.userData.owned = true;
    meta.coreMat = new T.MeshBasicMaterial({
      color: 0xd08cff, transparent: true, opacity: 0.42,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    meta.coreMat.userData.owned = true;

    // tendrils
    const td = jellyTendrils(T, 22, 13);
    td.geo.userData.owned = true;
    const tendrilMat = new T.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, emissive: 0x6a2a78, emissiveIntensity: 0.8,
      metalness: 0.1, roughness: 0.4, transparent: true, opacity: 0.5,
      side: T.DoubleSide, depthWrite: false,
    });
    tendrilMat.userData.owned = true;
    meta.tendrilData = td;
    meta.tendrilMat = tendrilMat;

    meta.eye = [10.4, 5.6, 0];
    meta.eyeR = 0.5;
    meta.glow = [0, 6.5, 0];
    meta.glowScale = 16;
    meta.hazardList = [];
    return meta;
  }

  /* ================================================================== *
   *  BOSS — salvage flagship: bridge, hangar, five engines
   * ================================================================== */
  function bossBody(B, kit) {
    const MAT = B.MAT;
    const rnd = kit.seeded(9187);
    const meta = { hazards: B.hazards };

    /* ---- hull --------------------------------------------------------- */
    B.loft(MAT.hullDark, [
      { x: -55.0, ry: 3.6, rz: 5.5, y: 1.2 },
      { x: -48.0, ry: 4.8, rz: 7.6, y: 1.4 },
      { x: -36.0, ry: 5.8, rz: 10.2, y: 1.6 },
      { x: -20.0, ry: 6.4, rz: 12.2, y: 1.6 },
      { x: -2.0, ry: 6.6, rz: 12.8, y: 1.4 },
      { x: 16.0, ry: 6.0, rz: 11.8, y: 1.2 },
      { x: 32.0, ry: 4.8, rz: 9.6, y: 1.0 },
      { x: 44.0, ry: 3.2, rz: 6.6, y: 0.8 },
      { x: 52.0, ry: 1.8, rz: 3.4, y: 0.6 },
      { x: 57.0, ry: 0.7, rz: 1.5, y: 0.4 },
    ], 26);
    B.cb(MAT.hullCarbon, 96.0, 2.2, 16.0, 0.5, -2.0, -5.3, 0);
    B.cb(MAT.hullDark, 72.0, 1.2, 9.0, 0.3, 0.0, -7.0, 0);
    B.box(MAT.copper, 40.0, 0.18, 0.2, -6.0, -6.0, 4.2);
    B.box(MAT.copper, 40.0, 0.18, 0.2, -6.0, -6.0, -4.2);

    /* ---- armour belts and frames ------------------------------------- */
    for (let i = 0; i < 10; i++) {
      const x = -40 + i * 8.0;
      const wide = Math.max(0.55, 1 - Math.abs(x + 4) / 60);
      const z = 8.8 + wide * 3.0;
      B.cb(i === 1 || i === 6 ? MAT.hullBone : MAT.hullGun, 7.4, 2.2, 0.8, 0.26, x, 2.2, z);
      B.cb(MAT.hullCarbon, 6.8, 0.45, 0.5, 0.1, x, 1.1, z + 0.1);
      B.cb(MAT.hullCarbon, 4.0, 0.6, 0.6, 0.14, x + 0.6, 3.5, z - 0.2);
      B.box(MAT.copper, 3.0, 0.14, 0.24, x + 0.6, 3.95, z - 0.2);
      B.box(MAT.amberLight, 0.7, 0.15, 0.22, x - 1.8, 3.25, z + 0.35);
    }
    // frames across the top / side ribs
    for (let i = 0; i < 13; i++) {
      const x = -50 + i * 8.0;
      B.box(MAT.hullCarbon, 0.75, 0.45, 19.0, x, 7.45, 0);
      B.cb(MAT.hullGun, 0.7, 3.0, 0.8, 0.14, x, 1.8, 11.6);
      B.cb(MAT.hullGun, 0.7, 3.0, 0.8, 0.14, x, 1.8, -11.6);
      B.box(MAT.copper, 0.2, 2.6, 0.2, x, 1.8, 12.1);
    }
    // bow ram + prongs
    B.cb(MAT.hullGun, 6.4, 4.6, 6.0, 0.6, 54.0, 0.8, 0);
    B.cb(MAT.hullBone, 2.6, 4.0, 5.2, 0.5, 57.0, 0.8, 0);
    B.cb(MAT.hullCarbon, 1.1, 2.6, 3.0, 0.3, 58.3, 0.4, 0);
    B.box(MAT.copper, 0.5, 0.9, 4.4, 55.6, 2.9, 0);
    B.hazard(57.9, 2.6, 1.6, 0.7, 0.5, 1.2);
    B.hazard(57.9, 2.6, -1.6, 0.7, 0.5, 1.2);
    [[3.8, 0.6], [-3.8, 0.6], [2.2, 3.6], [-2.2, 3.6]].forEach(([z, y]) => {
      B.cylX(MAT.hullPale, 0.62, 0.02, 9.0, 6, 57.0, y, z);
      B.cb(MAT.hullCarbon, 2.4, 1.6, 1.8, 0.3, 50.0, y, z);
    });

    /* ---- bridge castle ------------------------------------------------ */
    B.cb(MAT.hullGun, 26.0, 4.2, 20.0, 0.7, 20.0, 8.6, 0);
    B.cb(MAT.hullCarbon, 26.6, 0.5, 20.6, 0.14, 20.0, 6.7, 0);
    B.cb(MAT.hullDark, 20.0, 3.4, 16.0, 0.6, 20.5, 12.0, 0);
    B.cb(MAT.hullCarbon, 20.6, 0.4, 16.6, 0.12, 20.5, 10.4, 0);
    B.cb(MAT.hullGun, 14.0, 3.0, 12.0, 0.5, 21.0, 14.6, 0);
    B.cb(MAT.hullDark, 9.0, 2.4, 8.0, 0.4, 21.5, 17.0, 0);
    B.box(MAT.hullPale, 26.2, 0.1, 0.3, 20.0, 10.75, 10.02);
    B.box(MAT.hullPale, 20.4, 0.1, 0.28, 20.5, 13.72, 8.02);
    B.box(MAT.hullBone, 14.2, 0.09, 0.24, 21.0, 16.14, 6.04);
    B.cb(MAT.hullCarbon, 6.0, 1.1, 5.2, 0.3, 21.5, 18.7, 0);
    // bridge wings
    B.box(MAT.hullGun, 7.0, 0.5, 27.0, 22.0, 9.4, 0);
    B.box(MAT.hullLight, 7.2, 0.14, 27.2, 22.0, 9.7, 0);
    [-13.2, 13.2].forEach((z) => {
      B.cb(MAT.hullCarbon, 5.4, 0.5, 0.5, 0.12, 22.0, 9.2, z);
      B.box(MAT.copper, 5.0, 0.1, 0.1, 22.0, 9.6, z);
      B.ball(MAT.navWhite, 0.2, 19.6, 9.55, z);
      B.cyl(MAT.steel, 0.06, 0.02, 1.6, 4, 24.2, 10.4, z);
    });
    // windows: warm command rows and cold habitation rows
    for (let i = 0; i < 9; i++) {
      const x = 12.5 + i * 1.9;
      B.box(MAT.windowWarm, 0.9, 0.4, 0.24, x, 8.8, 10.05);
      B.box(MAT.windowCool, 0.9, 0.4, 0.24, x, 8.8, -10.05);
      B.box(MAT.windowWarm, 0.85, 0.38, 0.24, x, 12.1, 8.05);
      B.box(MAT.windowWarm, 0.85, 0.38, 0.24, x, 12.1, -8.05);
    }
    for (let i = 0; i < 6; i++) {
      const x = 17.6 + i * 1.9;
      B.box(MAT.windowWarm, 0.8, 0.36, 0.22, x, 14.7, 6.08);
      B.box(MAT.windowWarm, 0.8, 0.36, 0.22, x, 14.7, -6.08);
      B.box(MAT.windowWarm, 0.7, 0.3, 0.2, x, 17.1, 4.1);
      B.box(MAT.windowCool, 0.7, 0.3, 0.2, x, 17.1, -4.1);
    }
    // front face of the tower (facing +X)
    for (let z = -5.4; z <= 5.4; z += 1.8) {
      B.box(MAT.windowWarm, 0.24, 0.5, 1.0, 30.15, 9.1, z);
      B.box(MAT.windowWarm, 0.24, 0.42, 0.9, 30.55, 12.3, z);
      B.box(MAT.windowWarm, 0.22, 0.36, 0.8, 27.9, 14.8, z * 0.8);
    }
    // roof gear, masts, dish
    B.cb(MAT.hullDark, 3.4, 1.2, 3.4, 0.28, 15.0, 19.9, 0);
    B.cyl(MAT.steel, 0.26, 0.09, 6.0, 7, 20.0, 22.2, 0);
    B.cyl(MAT.steel, 0.16, 0.06, 4.4, 6, 17.0, 21.4, 2.4);
    B.cyl(MAT.steel, 0.12, 0.05, 3.6, 5, 17.0, 21.0, -2.6);
    B.box(MAT.steel, 0.1, 0.1, 3.6, 20.0, 24.4, 0);
    B.box(MAT.steel, 0.1, 0.1, 2.8, 17.0, 23.2, 0);
    B.ball(MAT.navRed, 0.22, 20.0, 25.2, 0);
    B.ball(MAT.navWhite, 0.15, 17.0, 23.9, 2.4);
    B.ball(MAT.navWhite, 0.15, 17.0, 23.4, -2.6);
    B.ball(MAT.hullBone, 1.7, 24.0, 20.4, -1.6, 1, 0.22, 1);
    B.ringY(MAT.copper, 1.7, 0.1, 4, 16, 24.0, 20.5, -1.6);
    B.cyl(MAT.steel, 0.1, 0.07, 1.8, 5, 24.0, 19.6, -1.6);
    // sensor eye on the bridge brow
    B.cb(MAT.hullDark, 2.6, 1.7, 2.2, 0.24, 31.0, 9.0, 0);
    B.cylX(MAT.hullCarbon, 0.95, 0.72, 0.7, 12, 32.0, 9.0, 0);
    B.hazard(31.4, 10.2, 0, 0.4, 0.3, 0.9);

    /* ---- starboard hangar -------------------------------------------- */
    B.cb(MAT.hullGun, 30.0, 8.4, 5.4, 0.6, -16.0, 3.0, 12.4);
    B.cb(MAT.hullBone, 30.6, 0.9, 5.8, 0.2, -16.0, 7.2, 12.4);
    B.cb(MAT.hullCarbon, 24.0, 5.8, 1.0, 0.2, -16.0, 2.8, 15.1);
    B.box(MAT.hullDark, 23.0, 5.0, 0.6, -16.0, 2.8, 15.55);
    // frame lips + hazard stripes
    B.box(MAT.hullGun, 24.4, 0.5, 0.7, -16.0, 5.6, 15.4);
    B.box(MAT.hullGun, 24.4, 0.4, 0.7, -16.0, 0.15, 15.4);
    B.box(MAT.hullGun, 0.5, 5.4, 0.7, -28.1, 2.8, 15.4);
    B.box(MAT.hullGun, 0.5, 5.4, 0.7, -3.9, 2.8, 15.4);
    B.box(MAT.copper, 23.6, 0.1, 0.18, -16.0, 5.86, 15.72);
    B.box(MAT.copper, 23.6, 0.1, 0.18, -16.0, 0.42, 15.72);
    for (let i = 0; i < 7; i++) B.hazard(-26.8 + i * 3.6, 0.45, 15.7, 1.2, 0.34, 0.24);
    // interior: warm deck strips and docked craft
    for (let i = 0; i < 3; i++) {
      B.box(MAT.windowWarm, 22.0, 0.22, 0.3, -16.0, 1.2 + i * 1.6, 15.05);
    }
    B.box(MAT.windowWarm, 19.0, 0.3, 2.6, -16.0, 0.15, 13.9);
    [-22.0, -10.0].forEach((x) => {
      B.cb(MAT.hullDark, 5.0, 1.4, 2.2, 0.3, x, 1.0, 13.8);
      B.cb(MAT.hullCarbon, 2.2, 0.8, 1.6, 0.2, x + 1.2, 1.9, 13.8);
      B.box(MAT.windowCool, 0.5, 0.2, 0.4, x + 1.6, 1.7, 14.8);
    });
    for (let i = 0; i < 3; i++) B.box(MAT.hullCarbon, 0.5, 5.2, 0.5, -26.0 + i * 10.0, 2.8, 15.35);
    B.cb(MAT.copper, 4.4, 1.2, 2.4, 0.16, -16.0, 6.2, 15.0);
    B.box(MAT.amberLight, 3.6, 0.18, 0.2, -16.0, 6.5, 16.3);
    // crane arm outside the hangar
    B.cb(MAT.hullGun, 2.2, 1.4, 2.2, 0.24, -33.0, 7.4, 10.0);
    B.strut(MAT.steel, [-33.0, 8.0, 10.0], [-42.0, 12.0, 6.5], 0.42);
    B.strut(MAT.steel, [-33.0, 8.0, 10.0], [-43.0, 9.0, 12.5], 0.3);
    B.cable(MAT.hullDark, [-42.0, 12.0, 6.5], [-42.0, 7.5, 6.5], 0, 3, 0.09);
    B.cb(MAT.hullDark, 2.2, 0.7, 2.2, 0.18, -42.0, 7.2, 6.5);

    /* ---- engines ------------------------------------------------------ */
    B.cb(MAT.hullDark, 11.0, 10.5, 27.0, 0.7, -50.0, 1.2, 0);
    B.cb(MAT.hullCarbon, 3.2, 8.4, 24.0, 0.35, -54.2, 1.2, 0);
    B.cb(MAT.hullBone, 7.0, 1.2, 28.0, 0.24, -50.0, 6.6, 0);
    // top fuel drums
    for (let i = 0; i < 5; i++) {
      B.cylX(i % 2 ? MAT.hullLight : MAT.copper, 1.15, 1.15, 3.6, 10, -48.0, 8.6, -8.0 + i * 4.0);
      B.ringX(MAT.copper, 1.18, 0.12, 4, 10, -49.6, 8.6, -8.0 + i * 4.0);
      B.ringX(MAT.copper, 1.18, 0.12, 4, 10, -46.4, 8.6, -8.0 + i * 4.0);
    }
    B.box(MAT.copper, 4.0, 0.16, 0.3, -48.0, 9.6, 0);
    const nozzles = [];
    const engZ = [-11.2, -5.6, 0, 5.6, 11.2];
    const engR = [2.7, 2.6, 3.2, 2.6, 2.7];
    engZ.forEach((z, i) => {
      const r = engR[i];
      B.cylX(MAT.hullDark, r, r * 0.66, 4.6, 18, -55.6, 1.2, z, true);
      B.cylX(MAT.hullCarbon, r * 0.84, r * 0.56, 4.0, 16, -55.6, 1.2, z, true);
      B.ringX(MAT.copper, r + 0.05, 0.18, 4, 18, -58.0, 1.2, z);
      B.ringX(MAT.steel, r * 0.68, 0.12, 4, 12, -53.4, 1.2, z);
      B.box(MAT.hullDark, 0.7, 0.7, 0.7, -56.6, 1.2 + r + 0.25, z);
      B.hazard(-58.6, 3.6, z * 0.86, 0.5, 0.35, 0.5);
      nozzles.push({ p: B.P(-58.2, 1.2, z), r: r, len: 8.2 + (i === 2 ? 2.0 : 0) });
    });
    // heat shields between the bells
    [-8.4, -2.8, 2.8, 8.4].forEach((z) => {
      B.cb(MAT.hullCarbon, 5.2, 3.0, 0.3, 0.1, -56.6, 1.4, z);
      B.box(MAT.copper, 4.8, 0.14, 0.4, -56.6, 3.0, z);
    });
    B.box(MAT.amberLight, 6.0, 0.3, 0.25, -52.0, 5.4, 10.6);
    B.box(MAT.amberLight, 6.0, 0.3, 0.25, -52.0, 5.4, -10.6);

    /* ---- deck machinery ----------------------------------------------- */
    const containers = [
      [-34, 4.6, 0.2], [-28.5, -4.9, -0.16], [-22, 5.2, 0.1], [-12, 6.4, 0.05],
      [-6, -6.0, -0.1], [2, 5.6, 0.2], [8, -5.4, 0.12], [30, 5.0, 0.1], [38, -4.0, -0.1],
    ];
    containers.forEach(([x, z, ry], i) => {
      const m = [MAT.hullLight, MAT.copper, MAT.hullGun, MAT.hullBone, MAT.hullGun][i % 5];
      B.cb(m, 5.0, 2.2, 3.0, 0.2, x, 8.1, z, 0, ry, 0);
      B.box(MAT.hullDark, 5.1, 0.22, 3.1, x, 8.1, z, 0, ry, 0);
      B.box(MAT.hullDark, 0.24, 2.3, 3.1, x - 2.1, 8.1, z, 0, ry, 0);
      B.box(MAT.hullDark, 0.24, 2.3, 3.1, x + 2.1, 8.1, z, 0, ry, 0);
      B.box(MAT.copper, 4.4, 0.14, 0.2, x, 9.25, z, 0, ry, 0);
    });
    // turrets
    [[-26, 4.0], [4, -3.6], [34, 3.4]].forEach(([x, z]) => {
      B.cyl(MAT.hullGun, 2.6, 3.0, 1.1, 12, x, 8.4, z);
      B.cb(MAT.hullGun, 3.6, 1.9, 3.2, 0.4, x, 9.6, z);
      B.cb(MAT.hullCarbon, 2.4, 1.0, 2.2, 0.2, x, 10.7, z);
      [-0.55, 0.55].forEach((dz) => {
        B.cylX(MAT.hullDark, 0.3, 0.38, 6.4, 8, x + 3.8, 9.7, z + dz);
        B.ringX(MAT.copper, 0.4, 0.09, 4, 8, x + 7.0, 9.7, z + dz);
      });
      B.hazard(x + 1.6, 10.4, z + 1.6, 0.4, 0.3, 0.3);
    });
    // radiator bank on the aft deck
    for (let i = 0; i < 6; i++) {
      const z = -7.0 + i * 2.8;
      B.cb(MAT.hullCarbon, 8.0, 4.6, 0.26, 0.05, -36.0, 10.6, z, 0, 0, 0);
      B.box(MAT.copper, 7.6, 0.14, 0.32, -36.0, 12.8, z);
    }
    B.box(MAT.steel, 0.4, 0.4, 16.0, -40.0, 10.0, 0);
    // deck pipes and lockers
    B.cylX(MAT.copper, 0.28, 0.28, 30.0, 8, 14.0, 7.2, 8.4);
    B.cylX(MAT.copper, 0.28, 0.28, 30.0, 8, 14.0, 7.2, -8.4);
    for (let i = 0; i < 6; i++) {
      B.box(MAT.hullDark, 0.6, 0.6, 1.0, 4.0 + i * 5.0, 7.2, 8.4);
      B.box(MAT.hullDark, 0.6, 0.6, 1.0, 4.0 + i * 5.0, 7.2, -8.4);
    }
    [0, 1, 2].forEach((i) => {
      B.cb(MAT.hullDark, 3.2, 1.2, 2.2, 0.16, -30.0 + i * 8.0, 7.2, -9.2);
      B.cyl(MAT.copper, 0.22, 0.22, 1.4, 6, -30.0 + i * 8.0, 8.2, -9.2);
    });
    // foredeck hatch + crane
    B.cb(MAT.hullBone, 8.0, 0.3, 5.0, 0.2, 44.0, 7.4, 0);
    B.box(MAT.hullCarbon, 8.4, 0.12, 5.4, 44.0, 7.25, 0);
    B.cb(MAT.hullGun, 2.4, 1.4, 2.4, 0.24, 38.0, 8.4, -6.0);
    B.strut(MAT.steel, [38.0, 9.0, -6.0], [32.0, 12.6, -8.0], 0.36);
    B.cable(MAT.hullDark, [32.0, 12.6, -8.0], [33.0, 8.4, -8.0], 0, 3, 0.08);

    /* ---- wear, pipes, extra structure --------------------------------- */
    // long top pipe runs
    B.cylX(MAT.copper, 0.3, 0.3, 40.0, 8, -8.0, 7.6, 6.4);
    B.cylX(MAT.steel, 0.24, 0.24, 34.0, 8, -8.0, 7.2, 6.9);
    B.cylX(MAT.copper, 0.3, 0.3, 40.0, 8, -8.0, 7.6, -6.4);
    for (let i = 0; i < 8; i++) {
      B.box(MAT.hullDark, 0.7, 0.7, 1.0, -24.0 + i * 5.0, 7.5, 6.4);
      B.box(MAT.hullDark, 0.7, 0.7, 1.0, -24.0 + i * 5.0, 7.5, -6.4);
    }
    // rust / weld patches on the flanks
    B.cb(MAT.copper, 8.0, 3.0, 1.1, 0.14, -6.0, 3.0, 12.6, 0, 0.04, 0.03);
    B.box(MAT.hullDark, 7.4, 0.24, 0.3, -6.0, 4.3, 13.1);
    B.cb(MAT.hullCarbon, 6.0, 2.2, 0.9, 0.12, 18.0, 3.4, -12.4, 0, -0.05, 0);
    B.box(MAT.copper, 5.4, 0.2, 0.24, 18.0, 4.4, -12.8);
    B.cb(MAT.hullPale, 4.0, 1.6, 0.7, 0.1, -34.0, 4.6, -11.9);
    B.box(MAT.hullDark, 3.6, 0.2, 0.2, -34.0, 5.1, -12.2);
    // extra frames and buttresses along the flanks
    for (let i = 0; i < 6; i++) {
      const x = -30.0 + i * 11.0;
      B.cb(MAT.hullGun, 1.0, 5.0, 1.0, 0.14, x, 3.0, 12.0);
      B.cb(MAT.hullGun, 1.0, 5.0, 1.0, 0.14, x, 3.0, -12.0);
      B.strut(MAT.steel, [x, 5.0, 12.4], [x, 6.4, 10.2], 0.26);
      B.strut(MAT.steel, [x, 5.0, -12.4], [x, 6.4, -10.2], 0.26);
    }
    // deck cable runs and lockers
    B.cable(MAT.hullDark, [-26.0, 8.0, 0], [-46.0, 7.6, 4.0], 1.6, 8, 0.1);
    B.cable(MAT.copper, [-18.0, 8.3, -6.0], [-40.0, 7.8, -9.0], 1.4, 8, 0.08);
    for (let i = 0; i < 4; i++) {
      B.cb(MAT.hullDark, 2.6, 1.1, 1.8, 0.16, -40.0 + i * 3.4, 7.6, -2.6);
      B.cyl(MAT.copper, 0.18, 0.18, 1.0, 6, -40.0 + i * 3.4, 8.4, -2.6);
    }
    // bow prong greebles
    for (let i = 0; i < 3; i++) {
      B.box(MAT.hullDark, 1.4, 0.4, 1.2, 50.0 + i * 1.6, 3.2, 2.4);
      B.box(MAT.steel, 0.3, 0.3, 0.3, 50.0 + i * 1.6, 3.5, 2.4);
    }

    /* ---- secondary structure / more detail ---------------------------- */
    // port-side armoured blister + sponsons
    B.cb(MAT.hullGun, 16.0, 5.0, 3.0, 0.4, 6.0, 5.0, -12.6);
    B.cb(MAT.hullCarbon, 16.4, 0.6, 3.4, 0.12, 6.0, 7.6, -12.6);
    for (let i = 0; i < 5; i++) {
      B.box(MAT.hullDark, 2.4, 0.5, 0.4, 0.0 + i * 3.0, 5.4, -14.1);
      B.box(MAT.amberLight, 0.6, 0.2, 0.24, 0.0 + i * 3.0, 5.9, -14.1);
    }
    B.cb(MAT.hullBone, 4.0, 1.4, 2.2, 0.2, -6.0, 6.0, -13.0);
    B.box(MAT.copper, 3.4, 0.16, 0.24, -6.0, 6.7, -13.4);
    // flank window rows (habitation) and bolts
    for (let i = 0; i < 14; i++) {
      const x = -36.0 + i * 5.0;
      B.box(MAT.windowWarm, 0.65, 0.35, 0.22, x, 3.4, 13.35);
      B.box(MAT.windowCool, 0.65, 0.35, 0.22, x, 3.4, -13.35);
      B.box(MAT.steel, 0.12, 0.12, 0.12, x, 4.0, 13.5);
      B.box(MAT.steel, 0.12, 0.12, 0.12, x, 4.0, -13.5);
    }
    // flight deck lights along the spine
    for (let i = 0; i < 18; i++) {
      const x = -44.0 + i * 5.4;
      B.box(MAT.amberLight, 0.4, 0.12, 0.22, x, 7.62, 3.9);
      B.box(MAT.amberLight, 0.4, 0.12, 0.22, x, 7.62, -3.9);
    }
    // extra turret barbettes
    [[-40, 0], [-4, 0], [18, 0], [-16, 7.0], [24, -6.0]].forEach(([x, z]) => {
      B.cyl(MAT.hullDark, 1.8, 2.2, 0.8, 12, x, 8.4, z);
      B.cb(MAT.hullGun, 2.6, 1.4, 2.4, 0.3, x, 9.4, z);
      B.cb(MAT.hullCarbon, 1.8, 0.7, 1.6, 0.16, x, 10.2, z);
      B.cylX(MAT.hullDark, 0.22, 0.28, 4.6, 8, x + 2.8, 9.5, z);
      B.ringX(MAT.copper, 0.3, 0.07, 4, 8, x + 4.9, 9.5, z);
    });
    // fuel bladders on the aft deck
    for (let i = 0; i < 3; i++) {
      B.cylX(MAT.hullLight, 2.1, 2.1, 6.0, 14, -40.0, 9.0, -4.0 + i * 4.0);
      B.ringX(MAT.copper, 2.14, 0.13, 4, 14, -42.6, 9.0, -4.0 + i * 4.0);
      B.ringX(MAT.copper, 2.14, 0.13, 4, 14, -37.4, 9.0, -4.0 + i * 4.0);
      B.box(MAT.hullDark, 5.0, 0.3, 0.4, -40.0, 10.9, -4.0 + i * 4.0);
    }
    // big radiator wings on the port flank
    for (let i = 0; i < 4; i++) {
      const x = -30.0 + i * 8.0;
      B.cb(MAT.hullCarbon, 7.0, 5.4, 0.3, 0.06, x, 8.0, -14.2);
      B.box(MAT.copper, 6.6, 0.14, 0.34, x, 10.6, -14.2);
      B.box(MAT.steel, 0.3, 5.0, 0.36, x - 3.3, 8.0, -14.2);
    }
    B.box(MAT.steel, 0.4, 0.4, 4.0, -42.0, 6.0, -14.2);
    // bow sensor array
    B.cb(MAT.hullDark, 3.0, 2.0, 3.0, 0.24, 46.0, 6.4, 0);
    B.ball(MAT.hullBone, 1.5, 46.0, 7.6, 0, 1, 0.3, 1);
    B.ringY(MAT.copper, 1.5, 0.1, 4, 16, 46.0, 7.8, 0);
    B.cyl(MAT.steel, 0.1, 0.05, 2.2, 5, 46.0, 8.8, 0);
    B.ball(MAT.navWhite, 0.14, 46.0, 9.9, 0);
    B.cyl(MAT.steel, 0.08, 0.04, 1.6, 4, 44.0, 8.0, 2.0);
    // engine-bay piping
    for (let i = 0; i < 4; i++) {
      B.cylX(MAT.copper, 0.2, 0.2, 9.0, 6, -48.0, 5.2 + i * 0.45, -12.0 + i * 0.6);
      B.box(MAT.hullDark, 0.5, 0.5, 0.5, -45.0, 5.2 + i * 0.45, -12.0 + i * 0.6);
    }

    /* ---- greebles / wear ---------------------------------------------- */
    for (let i = 0; i < 52; i++) {
      const x = -44.0 + rnd(88.0);
      const side = rnd() < 0.5 ? 1 : -1;
      const z = side * (5.0 + rnd(6.6));
      const y = 6.4 + rnd(1.4);
      B.box(rnd() < 0.28 ? MAT.copper : MAT.hullDark,
        0.3 + rnd(1.5), 0.12 + rnd(0.4), 0.3 + rnd(0.8), x, y, z);
    }
    for (let i = 0; i < 22; i++) {
      const x = -46.0 + rnd(90.0);
      const side = rnd() < 0.5 ? 1 : -1;
      B.box(MAT.hullDark, 0.3 + rnd(0.8), 0.14 + rnd(0.4), 0.3 + rnd(0.6),
        x, -2.0 - rnd(3.0), side * (4.0 + rnd(7.0)));
    }
    for (let i = 0; i < 10; i++) {
      const x = -20.0 + i * 5.4;
      B.hazard(x, 7.55, 9.6, 0.5, 0.32, 0.42);
      B.hazard(x, 7.55, -9.6, 0.5, 0.32, 0.42);
    }

    /* ---- anchor ------------------------------------------------------- */
    meta.eye = B.P(32.6, 9.0, 0);
    meta.eyeR = 1.0;
    meta.glow = B.P(-58.0, 1.4, 0);
    meta.glowScale = 20;
    meta.nozzles = nozzles;
    meta.hazardList = B.hazards;
    return meta;
  }

  /* ================================================================== *
   *  instance assembly
   * ================================================================== */
  function makePlumeMat(kit, tint) {
    const T = kit.T;
    const m = new T.MeshBasicMaterial({
      color: tint, vertexColors: true, transparent: true, opacity: 0.55,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    m.userData.owned = true;
    return m;
  }

  function raiderModel(kit, e, root, elite) {
    const T = kit.T;
    const key = elite ? 'elite' : 'raider';
    const data = kit.cached('en:model:' + key, () => {
      const B = makeBuilder(kit, elite ? 1.37 : 1);
      const meta = raiderBody(B, kit, elite);
      meta.parts = B.flush();
      return meta;
    });
    addStatics(T, root, data.parts);

    const hazMat = flashMat(kit, 0xff4a22, 3.0);
    root.add(new T.Mesh(boxesGeo(kit, key + ':haz', data.hazardList), hazMat));

    const glow = kit.makeGlowSprite(0xff7a34, data.glowScale, 0.3);
    glow.position.fromArray(data.glow);
    root.add(glow);

    const eyeMat = flashMat(kit, elite ? 0xff5a3c : 0xff8a3c, 2.9);
    const eyeGeo = kit.cached('en:eye', () => new T.SphereGeometry(1, 14, 10));
    const eye = new T.Mesh(eyeGeo, eyeMat);
    eye.position.fromArray(data.eye);
    eye.scale.setScalar(data.eyeR);
    root.add(eye);

    const pgeo = plumeGeo(kit, elite ? 'orangeR' : 'orange', elite ? [0.95, 0.36, 0.18] : [0.95, 0.5, 0.22]);
    const pmat = makePlumeMat(kit, 0xcfcfcf);
    pmat.opacity = 0.22;
    const cgeo = plumeGeo(kit, 'core', [1.0, 0.86, 0.6]);
    const cmat = makePlumeMat(kit, 0xbfbfbf);
    cmat.opacity = 0.38;
    const flames = [];
    const glows = [];
    data.nozzles.forEach((n, i) => {
      const outer = new T.Mesh(pgeo, pmat);
      outer.position.set(n.p[0], n.p[1], n.p[2]);
      outer.scale.set(n.len, n.r * 0.8, n.r * 0.8);
      root.add(outer);
      const core = new T.Mesh(cgeo, cmat);
      core.position.set(n.p[0] - 0.1, n.p[1], n.p[2]);
      core.scale.set(n.len * 0.55, n.r * 0.45, n.r * 0.45);
      root.add(core);
      flames.push({ mesh: outer, len: n.len, x: n.p[0], y: n.p[1], z: n.p[2], ph: i * 2.1 });
      const s = kit.makeGlowSprite(0xffb266, Math.max(4.0, n.r * 3.6), 0.55);
      s.position.set(n.p[0] - 0.8, n.p[1], n.p[2]);
      root.add(s);
      glows.push(s);
    });

    const ud = {
      glow,
      eye,
      core: root.children[0],
      flames,
      glows,
      update(node, ee, t) {
        const ph = (ee && ee.phase) || 0;
        hazMat.emissiveIntensity = Math.sin(t * 2.6 + ph) > 0.2 ? 3.4 : 0.25;
        for (let i = 0; i < flames.length; i++) {
          const f = flames[i];
          const k = 0.9 + Math.sin(t * 11 + f.ph + ph) * 0.1;
          f.mesh.scale.x = f.len * k;
          f.mesh.position.x = f.x - f.len * k * 0.5;
          if (i === 0) pmat.opacity = 0.42 + Math.sin(t * 13 + ph) * 0.12;
        }
        for (let i = 0; i < glows.length; i++) {
          glows[i].material.opacity = 0.34 + Math.sin(t * 9 + i * 1.7 + ph) * 0.14;
        }
        glow.material.opacity = 0.2 + Math.sin(t * 3.1 + ph) * 0.07;
      },
    };
    return ud;
  }

  function droneModel(kit, e, root) {
    const T = kit.T;
    const data = kit.cached('en:model:drone', () => {
      const B = makeBuilder(kit, 1);
      const meta = droneBody(B, kit);
      meta.parts = B.flush();
      return meta;
    });
    addStatics(T, root, data.parts);

    const hazMat = flashMat(kit, 0xff2214, 2.8);
    root.add(new T.Mesh(boxesGeo(kit, 'drone:haz', data.hazardList), hazMat));

    const rotor = new T.Group();
    rotor.position.set(0, 0.15, 0);
    root.add(rotor);
    rotor.add(new T.Mesh(droneRotorGeo(kit), kit.MAT.hullDark));
    const tipMat = flashMat(kit, 0xff4a3a, 3.0);
    rotor.add(new T.Mesh(droneTipsGeo(kit), tipMat));

    const glow = kit.makeGlowSprite(0xff5a46, data.glowScale, 0.28);
    glow.position.fromArray(data.glow);
    root.add(glow);
    const under = kit.makeGlowSprite(0x8fe8ff, 7.0, 0.16);
    under.position.set(0, -2.6, 0);
    root.add(under);

    const eyeMat = flashMat(kit, 0xff2a22, 3.6);
    const eyeGeo = kit.cached('en:eyeDrone', () => new T.SphereGeometry(1, 16, 12));
    const eye = new T.Mesh(eyeGeo, eyeMat);
    eye.position.fromArray(data.eye);
    eye.scale.set(data.eyeR, data.eyeR, data.eyeR * 0.7);
    root.add(eye);

    const ud = {
      glow,
      eye,
      core: root.children[0],
      rotor,
      update(node, ee, t) {
        const ph = (ee && ee.phase) || 0;
        rotor.rotation.y = -t * 7.4;
        tipMat.emissiveIntensity = Math.sin(t * 12 + ph) > 0.1 ? 3.0 : 0.2;
        under.material.opacity = 0.1 + Math.sin(t * 5 + ph) * 0.05;
        glow.material.opacity = 0.2 + Math.sin(t * 4.4 + ph) * 0.08;
      },
    };
    return ud;
  }

  function jellyModel(kit, e, root) {
    const T = kit.T;
    const data = jellyBody(kit);
    addStatics(T, root, data.parts);

    const bellG = new T.Group();
    root.add(bellG);
    const bell = new T.Mesh(data.bellGeo, data.shellMat);
    bellG.add(bell);
    const inner = new T.Mesh(data.innerGeo, data.innerMat);
    inner.position.y = 0.4;
    bellG.add(inner);
    const core = new T.Mesh(data.coreGeo, data.coreMat);
    core.position.y = 1.6;
    bellG.add(core);

    const glow = kit.makeGlowSprite(0xb066c8, data.glowScale, 0.2);
    glow.position.fromArray(data.glow);
    root.add(glow);
    const underGlow = kit.makeGlowSprite(0x7a5cff, 24, 0.13);
    underGlow.position.set(0, -6.0, 0);
    root.add(underGlow);

    const eyeMat = flashMat(kit, 0xffd0e4, 2.6);
    const eyeGeo = kit.cached('en:eyeJelly', () => new T.SphereGeometry(1, 12, 9));
    const eye = new T.Mesh(eyeGeo, eyeMat);
    eye.position.fromArray(data.eye);
    eye.scale.setScalar(data.eyeR);
    root.add(eye);

    const td = data.tendrilData;
    const tm = new T.Mesh(td.geo, data.tendrilMat);
    tm.frustumCulled = false;
    root.add(tm);
    const pos = td.geo.attributes.position.array;
    const base = pos.slice(0);
    const roots = td.roots;
    const segs = td.segs;

    const ud = {
      glow,
      eye,
      core: bell,
      update(node, ee, t) {
        const ph = (ee && ee.phase) || 0;
        const pulse = Math.sin(t * 1.1 + ph);
        bellG.scale.set(1 + pulse * 0.018, 1 + pulse * 0.045, 1 + pulse * 0.018);
        bellG.rotation.z = Math.sin(t * 0.42 + ph) * 0.035;
        bellG.rotation.x = Math.cos(t * 0.37 + ph) * 0.025;
        data.shellMat.opacity = 0.42 + pulse * 0.05;
        data.coreMat.opacity = 0.42 + pulse * 0.1;
        glow.material.opacity = 0.18 + Math.max(0, pulse) * 0.1;
        underGlow.material.opacity = 0.1 + Math.max(0, -pulse) * 0.08;
        for (let ti = 0; ti < roots.length; ti++) {
          const rt = roots[ti];
          for (let i = 0; i <= segs; i++) {
            const k = i / segs;
            const o = (ti * (segs + 1) + i) * 6;
            const swayA = Math.sin(t * 0.95 + rt.ph + k * 2.4) * 1.5 * Math.pow(k, 1.25);
            const swayB = Math.cos(t * 0.72 + rt.ph * 1.7 + k * 1.9) * 1.1 * Math.pow(k, 1.3);
            const reach = rt.r * (1 + 0.10 * k);
            const aX = Math.cos(rt.a), aZ = Math.sin(rt.a);
            const cx = aX * reach + aX * swayA - aZ * swayB;
            const cz = aZ * reach + aZ * swayA + aX * swayB;
            const cy = -rt.len * k + Math.sin(t * 1.3 + rt.ph + k * 3.0) * 0.5 * k;
            const ww = rt.w * (1 - k * 0.82) * (1 + pulse * 0.05);
            const tx = -aZ * ww, tz = aX * ww;
            pos[o] = cx - tx; pos[o + 1] = cy; pos[o + 2] = cz - tz;
            pos[o + 3] = cx + tx; pos[o + 4] = cy; pos[o + 5] = cz + tz;
          }
        }
        td.geo.attributes.position.needsUpdate = true;
      },
    };
    return ud;
  }

  function bossModel(kit, e, root) {
    const T = kit.T;
    const data = kit.cached('en:model:boss', () => {
      const B = makeBuilder(kit, 1);
      const meta = bossBody(B, kit);
      meta.parts = B.flush();
      return meta;
    });
    addStatics(T, root, data.parts);

    const hazMat = flashMat(kit, 0xff4a1e, 3.2);
    root.add(new T.Mesh(boxesGeo(kit, 'boss:haz', data.hazardList), hazMat));

    const glow = kit.makeGlowSprite(0xff7c30, data.glowScale, 0.26);
    glow.position.fromArray(data.glow);
    root.add(glow);
    const hangarGlow = kit.makeGlowSprite(0xffb066, 24, 0.2);
    hangarGlow.position.set(-16, 3.0, 16.5);
    root.add(hangarGlow);

    const eyeMat = flashMat(kit, 0xff3a26, 3.4);
    const eyeGeo = kit.cached('en:eyeBoss', () => new T.SphereGeometry(1, 16, 12));
    const eye = new T.Mesh(eyeGeo, eyeMat);
    eye.position.fromArray(data.eye);
    eye.scale.set(data.eyeR, data.eyeR * 0.72, data.eyeR);
    root.add(eye);

    const pgeo = plumeGeo(kit, 'boss', [1.0, 0.5, 0.16]);
    const pmat = makePlumeMat(kit, 0xffffff);
    const cgeo = plumeGeo(kit, 'core', [1.0, 0.86, 0.6]);
    const cmat = makePlumeMat(kit, 0xbfbfbf);
    cmat.opacity = 0.38;
    const flames = [];
    const glows = [];
    data.nozzles.forEach((n, i) => {
      const outer = new T.Mesh(pgeo, pmat);
      outer.position.set(n.p[0], n.p[1], n.p[2]);
      outer.scale.set(n.len, n.r * 0.8, n.r * 0.8);
      root.add(outer);
      const core = new T.Mesh(cgeo, cmat);
      core.position.set(n.p[0] - 0.2, n.p[1], n.p[2]);
      core.scale.set(n.len * 0.5, n.r * 0.55, n.r * 0.55);
      root.add(core);
      flames.push({ mesh: outer, len: n.len, x: n.p[0], ph: i * 1.7 });
      const s = kit.makeGlowSprite(0xffa860, Math.max(6, n.r * 3.6), 0.4);
      s.position.set(n.p[0] - 0.8, n.p[1], n.p[2]);
      root.add(s);
      glows.push(s);
    });

    const ud = {
      glow,
      eye,
      core: root.children[0],
      flames,
      glows,
      update(node, ee, t) {
        const ph = (ee && ee.phase) || 0;
        hazMat.emissiveIntensity = Math.sin(t * 2.2 + ph) > 0.0 ? 3.2 : 0.3;
        hangarGlow.material.opacity = 0.16 + Math.sin(t * 1.7 + ph) * 0.05;
        for (let i = 0; i < flames.length; i++) {
          const f = flames[i];
          const k = 0.92 + Math.sin(t * 8 + f.ph + ph) * 0.08;
          f.mesh.scale.x = f.len * k;
          f.mesh.position.x = f.x - f.len * k * 0.5;
        }
        pmat.opacity = 0.45 + Math.sin(t * 10 + ph) * 0.1;
        for (let i = 0; i < glows.length; i++) {
          glows[i].material.opacity = 0.3 + Math.sin(t * 7 + i * 1.3 + ph) * 0.12;
        }
      },
    };
    return ud;
  }

  /* ================================================================== *
   *  public entry
   * ================================================================== */
  SS.enemy = function (kit, e) {
    e = e || {};
    const T = kit.T;
    const type = TYPES.indexOf(e.type) >= 0 ? e.type : 'raider';
    const root = new T.Group();
    let ud;
    if (type === 'drone') ud = droneModel(kit, e, root);
    else if (type === 'jelly') ud = jellyModel(kit, e, root);
    else if (type === 'boss') ud = bossModel(kit, e, root);
    else ud = raiderModel(kit, e, root, type === 'elite');
    ud.type = type;
    ud.kind = e.kind || KIND[type];
    if (!ud.core) ud.core = root.children[0] || null;
    root.userData.enemy = ud;
    return root;
  };
})();
