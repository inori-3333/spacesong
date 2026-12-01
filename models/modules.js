/* models/modules.js — SPACESONG · rogue-mode ship modules.
 *
 *   SS.module(kit, def) -> THREE.Group
 *   def.id / def.mesh : cargo | armor | emp | laser | engine | radiator |
 *                       intimidate | refinery | drone | decoy
 *
 * Local space: +X forward, +Y up, centred on the origin.  Roughly 6-10 units
 * on each axis, with the mounting tray at y ≈ -2.2 so it sits on a hardpoint.
 * The chase camera looks down from behind, so each silhouette is designed to
 * read from above as well as from the side: a ribbed box, a layered shield,
 * a coil, a long barrel, nozzle fins, a comb of radiator plates, three horn
 * mouths, a tank, an open cradle and a buoy rack.
 *
 * Static parts are merged per material and cached per module id; the little
 * glow accent stays per-instance and is disposed with the model.
 */
(function () {
  'use strict';

  const SS = window.SpacesongModels || (window.SpacesongModels = {});
  const TAU = Math.PI * 2;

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

  function makeBuilder(kit) {
    const T = kit.T;
    const bins = new Map();
    const _m = new T.Matrix4();
    const _q = new T.Quaternion();
    const _e = new T.Euler();
    const _v = new T.Vector3();
    const _s = new T.Vector3();
    const _d = new T.Vector3();
    const unit = kit.cached('mod:unit', () => new T.BoxGeometry(1, 1, 1));
    const sphereGeo = kit.cached('mod:sphere', () => new T.SphereGeometry(1, 10, 7));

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
      put(mat, unit, x, y, z, rx, ry, rz, w, h, d);
    }
    function cb(mat, w, h, d, r, x, y, z, rx, ry, rz) {
      put(mat, kit.chamferBoxGeo(w, h, d, r == null ? 0.16 : r), x, y, z, rx, ry, rz);
    }
    function cylGeo(r0, r1, h, seg, open) {
      const a = r2(r0), b = r2(r1), c = r2(h);
      return kit.cached('mod:cy:' + a + ':' + b + ':' + c + ':' + seg + (open ? 'o' : ''),
        () => new T.CylinderGeometry(a, b, c, seg, 1, !!open));
    }
    function cyl(mat, r0, r1, h, seg, x, y, z, rx, ry, rz) {
      put(mat, cylGeo(r0, r1, h, seg), x, y, z, rx, ry, rz);
    }
    function cylX(mat, r0, r1, len, seg, x, y, z, open) {
      put(mat, cylGeo(r0, r1, len, seg, open), x, y, z, 0, 0, Math.PI / 2);
    }
    function cylZ(mat, r0, r1, len, seg, x, y, z) {
      put(mat, cylGeo(r0, r1, len, seg), x, y, z, Math.PI / 2, 0, 0);
    }
    function torusGeo(R, tube, rad, tub) {
      return kit.cached('mod:to:' + r2(R) + ':' + r2(tube) + ':' + rad + ':' + tub,
        () => new T.TorusGeometry(R, tube, rad, tub));
    }
    function ringX(mat, R, tube, rad, tub, x, y, z) {
      put(mat, torusGeo(R, tube, rad, tub), x, y, z, 0, Math.PI / 2, 0);
    }
    function ringY(mat, R, tube, rad, tub, x, y, z) {
      put(mat, torusGeo(R, tube, rad, tub), x, y, z, Math.PI / 2, 0, 0);
    }
    function ringZ(mat, R, tube, rad, tub, x, y, z) {
      put(mat, torusGeo(R, tube, rad, tub), x, y, z);
    }
    function ball(mat, r, x, y, z, sx, sy, sz) {
      put(mat, sphereGeo, x, y, z, 0, 0, 0,
        r * (sx == null ? 1 : sx), r * (sy == null ? 1 : sy), r * (sz == null ? 1 : sz));
    }
    function strut(mat, p0, p1, w, h) {
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dy, dz) || 0.001;
      _d.set(dx / len, dy / len, dz / len);
      _q.setFromUnitVectors(new T.Vector3(1, 0, 0), _d);
      _m.compose(
        _v.set((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2),
        _q, _s.set(len, h == null ? w : h, w)
      );
      const g = unit.clone();
      g.applyMatrix4(_m);
      push(mat, g);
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
    return { T, MAT: kit.MAT, box, cb, cyl, cylX, cylZ, ringX, ringY, ringZ, ball, strut, flush };
  }

  /* shared mount tray so every module reads as "bolted on" ------------------ */
  function tray(B) {
    const M = B.MAT;
    B.cb(M.hullDark, 6.6, 0.5, 4.4, 0.14, 0, -2.25, 0);
    B.cb(M.hullCarbon, 5.8, 0.3, 3.8, 0.1, 0, -1.94, 0);
    [-2.9, 2.9].forEach((x) => {
      B.box(M.hullGun, 0.34, 0.6, 4.2, x, -2.0, 0);
      B.box(M.steel, 0.22, 0.22, 0.22, x, -1.62, 1.7);
      B.box(M.steel, 0.22, 0.22, 0.22, x, -1.62, -1.7);
    });
    B.box(M.copper, 5.4, 0.12, 0.16, 0, -1.72, 2.2);
    B.box(M.copper, 5.4, 0.12, 0.16, 0, -1.72, -2.2);
  }

  /* ================================================================== *
   *  module bodies
   * ================================================================== */
  const BODIES = {
    /* ---- cargo: ribbed salvage container ------------------------------ */
    cargo(B) {
      const M = B.MAT;
      tray(B);
      B.cb(M.hullLight, 7.2, 3.2, 4.6, 0.22, 0, 0.2, 0);
      B.cb(M.hullCarbon, 5.8, 0.34, 3.4, 0.1, 0, 1.76, 0);
      B.cb(M.hullGun, 7.3, 0.55, 4.7, 0.12, 0, -1.2, 0);
      B.box(M.copper, 6.6, 0.12, 0.14, 0, 1.95, 1.9);
      // ribs across the top and flanks
      for (let i = 0; i < 5; i++) {
        const x = -3.0 + i * 1.5;
        B.box(M.hullDark, 0.34, 3.3, 4.8, x, 0.2, 0);
        B.box(M.steel, 0.4, 0.16, 4.85, x, 1.86, 0);
      }
      [-3.6, 3.6].forEach((x) => {
        B.box(M.hullDark, 0.4, 3.4, 4.8, x, 0.2, 0);
        B.box(M.copper, 0.5, 0.3, 4.85, x, 1.6, 0);
        B.box(M.copper, 0.5, 0.3, 4.85, x, -0.95, 0);
      });
      // hatches, fork pockets, status light
      B.cb(M.hullPale, 3.0, 0.24, 2.2, 0.1, 0.4, 1.82, 0);
      B.box(M.hullCarbon, 3.4, 0.08, 2.6, 0.4, 1.95, 0);
      B.cb(M.hullPale, 2.2, 0.18, 1.6, 0.08, -2.4, 1.9, 0);
      B.box(M.hullDark, 1.4, 0.12, 1.0, -2.4, 2.02, 0);
      B.box(M.copper, 4.0, 0.16, 0.3, 0, 0.9, 2.34);
      B.box(M.amberLight, 0.6, 0.2, 0.24, 3.35, 1.0, 2.2);
      B.box(M.hullDark, 2.6, 0.5, 1.4, -2.4, -1.7, 1.2);
      B.box(M.hullDark, 2.6, 0.5, 1.4, -2.4, -1.7, -1.2);
      return { glow: { c: 0xffb066, s: 4.6, o: 0.22, p: [3.3, 1.0, 2.3] } };
    },

    /* ---- armor: layered plate shield ---------------------------------- */
    armor(B) {
      const M = B.MAT;
      tray(B);
      B.cb(M.hullCarbon, 7.8, 1.2, 5.6, 0.3, 0, -1.2, 0);
      B.cb(M.hullPale, 8.2, 1.0, 5.8, 0.4, 0, -0.15, 0, 0, 0, 0.03);
      B.cb(M.hullBone, 6.6, 0.95, 4.8, 0.34, 0.3, 0.85, 0, 0, 0, 0.06);
      B.cb(M.hullLight, 5.0, 0.85, 3.8, 0.3, 0.8, 1.75, 0, 0, 0, 0.05);
      B.cb(M.hullGun, 3.6, 0.7, 2.8, 0.24, 1.2, 2.5, 0, 0, 0, 0.04);
      // layered edges + bolts
      B.box(M.hullDark, 8.1, 0.14, 0.2, 0, 0.32, 2.88);
      B.box(M.hullDark, 8.1, 0.14, 0.2, 0, 0.32, -2.88);
      B.box(M.copper, 6.6, 0.1, 0.16, 0.3, 1.28, 2.46);
      for (let i = 0; i < 6; i++) {
        const x = -3.2 + i * 1.3;
        B.box(M.steel, 0.14, 0.14, 0.14, x, 2.92, 0);
        B.box(M.steel, 0.14, 0.14, 0.14, x, 0.34, 2.94);
        B.box(M.steel, 0.14, 0.14, 0.14, x, 0.34, -2.94);
      }
      // side skirts and a hazard tab
      B.cb(M.hullGun, 1.0, 1.4, 5.4, 0.14, 3.9, -0.6, 0);
      B.cb(M.hullGun, 1.0, 1.4, 5.4, 0.14, -3.9, -0.6, 0);
      B.box(M.amberLight, 0.5, 0.5, 0.2, 4.2, 0.1, 2.2);
      return { glow: { c: 0xffa860, s: 3.4, o: 0.22, p: [4.2, 0.1, 2.3] } };
    },

    /* ---- emp: coil mast + antenna prongs ------------------------------ */
    emp(B) {
      const M = B.MAT;
      tray(B);
      B.cyl(M.hullDark, 2.7, 3.0, 0.8, 16, 0, -1.35, 0);
      B.cyl(M.hullGun, 2.2, 2.5, 0.8, 16, 0, -0.7, 0);
      B.cyl(M.hullCarbon, 0.62, 0.62, 4.4, 12, 0, 1.0, 0);
      // copper windings
      for (let i = 0; i < 4; i++) {
        B.ringY(M.copper, 1.55 - i * 0.12, 0.2, 6, 20, 0, -0.1 + i * 0.6, 0);
      }
      B.ringY(M.hullDark, 1.7, 0.24, 6, 22, 0, -0.45, 0);
      B.ringY(M.hullDark, 1.35, 0.2, 6, 20, 0, 2.35, 0);
      B.ball(M.hullPale, 0.7, 0, 2.75, 0, 1, 0.8, 1);
      B.cyl(M.steel, 0.1, 0.06, 1.5, 5, 0, 3.5, 0);
      B.ball(M.accentViolet, 0.22, 0, 4.3, 0);
      // four angled prongs with cold tips
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + 0.4;
        const cx = Math.cos(a), cz = Math.sin(a);
        B.strut(M.steel, [cx * 1.2, -0.5, cz * 1.2], [cx * 3.4, 2.6, cz * 3.4], 0.13);
        B.ball(M.cyanLight, 0.16, cx * 3.45, 2.72, cz * 3.45);
        B.cb(M.hullDark, 0.6, 0.4, 0.6, 0.08, cx * 2.1, 0.6, cz * 2.1);
      }
      // little dish on a side arm
      B.strut(M.hullGun, [0.4, 0.8, 0.6], [2.8, 1.6, 1.4], 0.16);
      B.ball(M.hullBone, 0.85, 2.9, 1.9, 1.5, 1, 0.22, 1);
      B.ringY(M.copper, 0.85, 0.07, 4, 14, 2.9, 2.0, 1.5);
      return { glow: { c: 0xb48cff, s: 6.0, o: 0.3, p: [0, 1.6, 0] } };
    },

    /* ---- laser: focusing barrel --------------------------------------- */
    laser(B) {
      const M = B.MAT;
      tray(B);
      B.cb(M.hullCarbon, 5.0, 0.9, 4.2, 0.16, -1.2, -1.3, 0);
      B.cb(M.hullGun, 3.8, 1.7, 3.0, 0.24, -2.0, -0.1, 0);
      B.cb(M.hullDark, 2.6, 0.7, 2.4, 0.14, -2.2, 0.95, 0);
      B.box(M.copper, 3.2, 0.16, 0.24, -2.0, 0.68, 1.52);
      // focusing barrel, raised above the housing
      B.cylX(M.hullGun, 0.95, 0.8, 1.4, 14, 0.0, 1.15, 0);
      B.cylX(M.steel, 0.58, 0.66, 4.4, 14, 2.1, 1.15, 0);
      for (let i = 0; i < 3; i++) {
        B.ringX(M.copper, 0.76, 0.1, 4, 14, 0.7 + i * 1.3, 1.15, 0);
        B.cb(M.hullCarbon, 1.1, 0.34, 0.34, 0.08, 0.7 + i * 1.3, 1.78, 0);
      }
      B.cylX(M.hullGun, 1.15, 0.86, 0.7, 16, 4.15, 1.15, 0);
      B.ringX(M.copper, 1.18, 0.12, 4, 16, 4.54, 1.15, 0);
      B.cylX(M.amberLight, 0.8, 0.8, 0.12, 16, 4.56, 1.15, 0);
      // capacitors + sight
      [-1.2, 1.2].forEach((z) => {
        B.cb(M.copper, 1.3, 1.3, 1.3, 0.16, -2.8, -0.2, z * 1.3);
        B.ringY(M.steel, 0.62, 0.08, 4, 12, -2.8, 0.45, z * 1.3);
      });
      B.cb(M.hullGun, 2.6, 0.4, 3.2, 0.12, -0.6, 0.35, 0);
      B.cyl(M.steel, 0.09, 0.05, 0.8, 5, -0.9, 1.7, 1.9);
      B.ball(M.roseLight, 0.12, -0.9, 2.15, 1.9);
      return { glow: { c: 0xffb266, s: 5.0, o: 0.35, p: [4.85, 1.15, 0] } };
    },

    /* ---- engine: nozzle + fins ---------------------------------------- */
    engine(B) {
      const M = B.MAT;
      tray(B);
      B.cb(M.hullGun, 4.8, 3.2, 4.0, 0.32, -0.4, 0.35, 0);
      B.cb(M.hullCarbon, 4.9, 0.5, 4.1, 0.12, -0.4, 1.86, 0);
      B.box(M.copper, 4.2, 0.14, 0.24, -0.4, 1.2, 2.02);
      // intake grille at the front
      B.cb(M.hullDark, 1.2, 2.6, 3.4, 0.18, 1.8, 0.35, 0);
      for (let i = 0; i < 4; i++) B.box(M.steel, 0.18, 0.26, 3.1, 2.15, 1.45 - i * 0.62, 0);
      B.ringX(M.copper, 1.45, 0.1, 4, 12, 2.4, 0.35, 0);
      // nozzle bell + glowing throat plug
      B.cylX(M.hullGun, 1.75, 1.15, 2.2, 18, -3.6, 0.35, 0, true);
      B.cylX(M.hullCarbon, 1.6, 1.02, 1.9, 16, -3.65, 0.35, 0, true);
      B.cylX(M.hullDark, 1.1, 0.55, 1.5, 14, -3.0, 0.35, 0);
      B.cylX(M.hullGun, 1.42, 1.42, 0.14, 16, -4.5, 0.35, 0);
      B.cylX(M.cyanLight, 0.9, 0.9, 0.1, 14, -4.42, 0.35, 0);
      B.ringX(M.copper, 1.78, 0.14, 4, 18, -4.72, 0.35, 0);
      B.ringX(M.steel, 1.22, 0.1, 4, 12, -2.55, 0.35, 0);
      for (let i = 0; i < 5; i++) {
        const a = i * TAU / 5;
        B.box(M.steel, 0.16, 1.25, 0.16, -4.44, 0.35 + Math.cos(a) * 0.72, Math.sin(a) * 0.72, a, 0, 0);
      }
      // four radial fins around the nozzle
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.35;
        B.cb(M.hullCarbon, 2.8, 1.6, 0.18, 0.05, -3.5, 0.35 + Math.cos(a) * 1.8, Math.sin(a) * 1.8, a, 0, 0);
        B.box(M.copper, 2.5, 0.12, 0.22, -3.5, 0.35 + Math.cos(a) * 2.5, Math.sin(a) * 2.5, a, 0, 0);
      }
      // top machinery + fuel line
      B.cyl(M.copper, 0.16, 0.16, 2.4, 6, -1.8, 2.2, 1.2);
      B.cylX(M.copper, 0.18, 0.18, 3.4, 6, -1.3, 2.0, 1.0);
      B.cb(M.hullDark, 1.4, 0.6, 1.4, 0.12, 0.3, 2.15, -0.8);
      B.box(M.amberLight, 0.4, 0.16, 0.4, 3.4, 0.7, 1.6);
      return { glow: { c: 0x7fe6ff, s: 6.0, o: 0.28, p: [-5.1, 0.35, 0] } };
    },

    /* ---- radiator: comb of thin plates -------------------------------- */
    radiator(B) {
      const M = B.MAT;
      tray(B);
      B.cb(M.hullCarbon, 5.6, 0.6, 2.4, 0.12, 0, -1.5, 0);
      // header pipes
      B.cylZ(M.hullGun, 0.32, 0.32, 5.6, 8, -3.2, 1.85, 0);
      B.cylZ(M.hullGun, 0.26, 0.26, 5.2, 8, 3.2, 1.85, 0);
      B.cylZ(M.copper, 0.2, 0.2, 5.2, 8, -3.2, 0.2, 0);
      // fins
      for (let i = 0; i < 7; i++) {
        const z = -2.4 + i * 0.8;
        B.cb(M.hullGun, 5.4, 3.4, 0.14, 0.04, 0, 0.1, z);
        B.box(M.hullGun, 5.2, 0.13, 0.18, 0, 1.75, z);
        B.box(M.hullDark, 5.2, 0.1, 0.16, 0, -1.5, z);
      }
      // end manifolds and pump
      B.cb(M.hullDark, 1.0, 2.0, 5.4, 0.14, -4.0, 0.2, 0);
      B.cb(M.hullDark, 1.0, 2.0, 5.4, 0.14, 4.0, 0.2, 0);
      B.cb(M.hullGun, 1.6, 1.4, 1.6, 0.2, 0, 1.4, 2.4);
      B.cyl(M.copper, 0.18, 0.18, 1.8, 6, 0, 2.4, 2.4);
      B.box(M.cyanLight, 0.22, 0.1, 1.0, -3.9, 2.3, 1.6);
      B.box(M.cyanLight, 0.22, 0.1, 1.0, -3.9, 2.3, -1.6);
      return { glow: { c: 0x7fe6ff, s: 4.4, o: 0.2, p: [-3.9, 2.2, 0] } };
    },

    /* ---- intimidate: speaker / array horns ---------------------------- */
    intimidate(B) {
      const M = B.MAT;
      tray(B);
      B.cb(M.hullDark, 5.8, 1.2, 4.6, 0.2, -0.6, -1.1, 0);
      B.cb(M.hullGun, 4.6, 2.2, 4.0, 0.26, -1.0, 0.4, 0);
      B.cb(M.hullCarbon, 4.8, 0.5, 4.2, 0.12, -1.0, 1.55, 0);
      // three horn mouths facing forward
      for (let i = 0; i < 3; i++) {
        const z = -1.6 + i * 1.6;
        B.cylX(M.hullGun, 1.4, 0.42, 3.0, 18, 2.2, 0.6, z, true);
        B.cylX(M.hullDark, 1.3, 0.34, 2.7, 16, 2.25, 0.6, z, true);
        B.ringX(M.copper, 1.42, 0.12, 4, 18, 3.72, 0.6, z);
        B.cylX(M.roseLight, 1.14, 1.14, 0.1, 16, 1.4, 0.6, z);
        B.cb(M.hullCarbon, 1.0, 1.0, 0.9, 0.1, 0.9, 0.6, z);
      }
      // warning lamp + two narrow antenna horns
      B.ball(M.roseLight, 0.3, -2.6, 2.0, 0);
      [-1, 1].forEach((sgn) => {
        B.cyl(M.hullGun, 0.28, 0.06, 2.6, 8, -2.6, 2.4, sgn * 1.5, 0, 0, 0);
        B.ringY(M.copper, 0.24, 0.06, 4, 10, -2.6, 3.55, sgn * 1.5);
        B.cb(M.hullDark, 0.8, 0.5, 0.8, 0.08, -2.6, 0.9, sgn * 1.5);
      });
      B.box(M.hullCarbon, 1.2, 0.4, 4.4, -2.4, 0.4, 0);
      return { glow: { c: 0xff5a6a, s: 5.0, o: 0.26, p: [1.6, 0.55, 0] } };
    },

    /* ---- refinery: tank + pipes --------------------------------------- */
    refinery(B) {
      const M = B.MAT;
      tray(B);
      B.cb(M.hullCarbon, 5.4, 0.8, 4.2, 0.16, -0.6, -1.4, 0);
      // vertical tank
      B.cyl(M.hullGun, 1.85, 1.95, 3.4, 18, -1.3, 0.6, 0);
      B.cyl(M.hullDark, 2.0, 2.0, 0.4, 18, -1.3, -0.95, 0);
      B.ball(M.hullGun, 1.85, -1.3, 2.3, 0, 1, 0.45, 1);
      B.ringY(M.copper, 1.5, 0.1, 4, 18, -1.3, 2.85, 0);
      B.cyl(M.hullDark, 0.5, 0.28, 0.5, 8, -1.3, 3.0, 0);
      B.ringY(M.copper, 1.98, 0.1, 4, 20, -1.3, 0.3, 0);
      B.ringY(M.copper, 1.98, 0.1, 4, 20, -1.3, 1.5, 0);
      B.cyl(M.steel, 0.12, 0.06, 1.4, 5, -1.3, 3.1, 0);
      B.ball(M.amberLight, 0.14, -1.3, 3.85, 0);
      // sight glass
      B.cylX(M.hullDark, 0.5, 0.5, 0.5, 10, -1.3, 0.6, 2.0);
      B.cylX(M.amberLight, 0.38, 0.38, 0.45, 10, -1.3, 0.6, 2.25);
      B.box(M.steel, 0.9, 0.24, 0.24, -1.3, 1.25, 2.0);
      // pump housing and pipes
      B.cb(M.hullGun, 1.8, 1.4, 1.6, 0.2, 1.0, -0.7, 0.2);
      B.cylX(M.copper, 0.24, 0.24, 3.0, 8, 2.1, -0.2, 1.3);
      B.cylX(M.copper, 0.26, 0.26, 2.6, 8, 0.4, 0.3, -1.9);
      B.cylX(M.copper, 0.2, 0.2, 2.2, 8, 1.7, -0.8, -1.0);
      B.cyl(M.copper, 0.24, 0.24, 1.4, 8, 3.0, -0.9, 1.3);
      B.cylX(M.steel, 0.16, 0.16, 2.0, 6, 0.6, 1.9, -1.6);
      B.cb(M.hullDark, 1.0, 0.8, 1.0, 0.1, 2.9, 0.0, -1.2);
      B.box(M.amberLight, 0.36, 0.18, 0.36, 2.95, 0.5, -1.2);
      B.cylX(M.steel, 0.14, 0.14, 1.2, 6, 0.2, 1.4, 1.9);
      return { glow: { c: 0xffa050, s: 3.8, o: 0.24, p: [-1.3, 0.6, 2.5] } };
    },

    /* ---- drone: maintenance cradle + docked drone --------------------- */
    drone(B) {
      const M = B.MAT;
      tray(B);
      // open cradle frame
      [[-2.8, -1.8], [2.8, -1.8], [-2.8, 1.8], [2.8, 1.8]].forEach(([x, z]) => {
        B.cb(M.hullGun, 0.5, 2.8, 0.5, 0.1, x, 0.0, z);
        B.box(M.steel, 0.8, 0.16, 0.8, x, 1.5, z);
      });
      B.box(M.hullCarbon, 6.2, 0.22, 0.3, 0, 1.55, -1.8);
      B.box(M.hullCarbon, 6.2, 0.22, 0.3, 0, 1.55, 1.8);
      B.box(M.hullCarbon, 0.3, 0.22, 3.6, 2.8, 1.55, 0);
      B.box(M.copper, 5.6, 0.12, 0.16, 0, 1.72, 2.0);
      // charging pads
      B.cb(M.hullDark, 2.0, 0.2, 2.0, 0.1, 0, -1.6, 0);
      B.box(M.cyanLight, 1.0, 0.08, 1.0, 0, -1.44, 0);
      B.box(M.hullCarbon, 1.6, 0.1, 0.16, 0, -1.42, 0);
      B.box(M.hullCarbon, 0.16, 0.1, 1.6, 0, -1.42, 0);
      // docked drone
      B.cb(M.hullPale, 1.9, 0.9, 1.6, 0.2, 0.1, 0.0, 0);
      B.cb(M.hullCarbon, 1.7, 0.4, 1.4, 0.12, 0.1, -0.6, 0);
      B.ball(M.hullDark, 0.62, 0.4, 0.55, 0, 1, 0.6, 1);
      B.cylX(M.hullDark, 0.3, 0.22, 0.5, 8, 1.2, 0.1, 0);
      B.ball(M.roseLight, 0.14, 1.45, 0.1, 0);
      B.ringY(M.hullGun, 1.5, 0.1, 4, 18, 0.1, 0.15, 0);
      B.ringY(M.hullCarbon, 1.9, 0.12, 4, 18, 0.1, 0.15, 0);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.6;
        B.strut(M.hullDark, [0.1, 0.15, 0], [Math.cos(a) * 1.8, 0.15, Math.sin(a) * 1.8], 0.12);
      }
      // control box
      B.cb(M.hullDark, 1.4, 0.8, 1.4, 0.14, -2.8, 1.6, 0);
      B.box(M.cyanLight, 0.4, 0.1, 0.4, -2.8, 2.03, 0.3);
      return { glow: { c: 0x7fe6ff, s: 5.0, o: 0.26, p: [0.1, 0.2, 0] } };
    },

    /* ---- decoy: buoy launcher ----------------------------------------- */
    decoy(B) {
      const M = B.MAT;
      tray(B);
      B.cb(M.hullDark, 5.6, 1.6, 4.6, 0.22, -0.6, -1.0, 0);
      B.cb(M.hullGun, 4.6, 1.2, 4.2, 0.2, -1.0, 0.1, 0);
      B.cb(M.hullCarbon, 4.8, 0.3, 4.3, 0.1, -1.0, 0.85, 0);
      // three launch tubes in an open rack above the body
      for (let i = 0; i < 3; i++) {
        const z = -1.55 + i * 1.55;
        B.cylX(M.hullDark, 0.66, 0.66, 3.8, 12, 0.7, 1.55, z, true);
        B.cylX(M.hullGun, 0.75, 0.75, 0.55, 12, 2.55, 1.55, z);
        B.cb(M.hullPale, 0.85, 0.85, 0.85, 0.24, 3.02, 1.55, z);
        B.box(M.amberLight, 0.42, 0.18, 0.42, 3.45, 1.72, z);
        B.ringX(M.copper, 0.68, 0.08, 4, 12, -0.4, 1.55, z);
        B.ringX(M.copper, 0.68, 0.08, 4, 12, 1.9, 1.55, z);
        B.cb(M.hullGun, 0.7, 0.9, 0.7, 0.1, -1.3, 1.0, z);
        B.cb(M.hullGun, 0.7, 0.9, 0.7, 0.1, 1.5, 1.0, z);
      }
      // hatch + control box + lamps
      B.cb(M.hullCarbon, 1.8, 0.3, 2.2, 0.1, -2.7, 0.95, 0);
      B.box(M.copper, 1.4, 0.12, 1.8, -2.7, 1.12, 0);
      B.box(M.steel, 0.24, 0.6, 0.24, -2.9, 1.5, 1.5);
      B.ball(M.amberLight, 0.2, -2.9, 1.9, 1.5);
      B.box(M.hullDark, 1.8, 1.1, 1.4, -2.3, -0.5, -1.5);
      B.box(M.copper, 1.4, 0.14, 0.24, -2.3, 0.1, -2.25);
      return { glow: { c: 0xffb066, s: 4.2, o: 0.3, p: [3.5, 1.6, 0] } };
    },
  };

  const ORDER = ['cargo', 'armor', 'emp', 'laser', 'engine', 'radiator', 'intimidate', 'refinery', 'drone', 'decoy'];

  function modelData(kit, id) {
    return kit.cached('mod:model:' + id, () => {
      const B = makeBuilder(kit);
      const meta = BODIES[id](B) || {};
      meta.parts = B.flush();
      return meta;
    });
  }

  SS.module = function (kit, def) {
    def = def || {};
    const T = kit.T;
    const id = ORDER.indexOf(def.mesh) >= 0 ? def.mesh
      : ORDER.indexOf(def.id) >= 0 ? def.id : 'cargo';
    const root = new T.Group();
    const data = modelData(kit, id);
    for (let i = 0; i < data.parts.length; i++) {
      root.add(new T.Mesh(data.parts[i].geo, data.parts[i].mat));
    }
    if (data.glow) {
      const g = data.glow;
      const sp = kit.makeGlowSprite(g.c, g.s, g.o);
      sp.position.set(g.p[0], g.p[1], g.p[2]);
      root.add(sp);
    }
    root.userData.module = { id: id };
    return root;
  };
  SS.moduleIds = ORDER;
})();
