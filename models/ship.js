/* models/ship.js — SPACESONG player ship.
 * "SALT" class deep-space liner / mining ark.
 * Bow +X, stern -X. Length ~57, width ~27, height ~20.
 * Static hard surface is merged per material; window panes and greebles are
 * instanced. Engine exit plane sits at x = -25.
 */
(function () {
  'use strict';

  window.SpacesongModels = window.SpacesongModels || {};

  window.SpacesongModels.ship = function (kit, opts) {
    opts = opts || {};
    const T = kit.T;
    const MAT = kit.MAT;
    const cached = kit.cached;
    const seeded = kit.seeded;

    const root = new T.Group();
    const bank = new T.Group();
    root.add(bank);

    /* ------------------------------------------------------------------ *
     *  static geometry accumulator, merged per material
     * ------------------------------------------------------------------ */
    const buckets = new Map();
    const _e = new T.Euler();
    const _q = new T.Quaternion();
    const _v = new T.Vector3();
    const _s = new T.Vector3();

    function addMatrix(geo, mat, m) {
      let list = buckets.get(mat);
      if (!list) {
        list = [];
        buckets.set(mat, list);
      }
      list.push(geo, m);
    }

    function put(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
      rx = rx || 0; ry = ry || 0; rz = rz || 0;
      sx = sx == null ? 1 : sx;
      sy = sy == null ? sx : sy;
      sz = sz == null ? sx : sz;
      _e.set(rx, ry, rz, 'XYZ');
      _q.setFromEuler(_e);
      _v.set(x, y, z);
      _s.set(sx, sy, sz);
      addMatrix(geo, mat, new T.Matrix4().compose(_v, _q, _s));
    }

    // mirror a z-symmetric primitive across z = 0
    function putMirror(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
      put(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz);
      rx = rx || 0; ry = ry || 0; rz = rz || 0;
      sx = sx == null ? 1 : sx;
      sy = sy == null ? sx : sy;
      sz = sz == null ? sx : sz;
      _e.set(rx, ry, rz, 'XYZ');
      _q.setFromEuler(_e);
      addMatrix(geo, mat, new T.Matrix4().compose(
        new T.Vector3(x, y, -z),
        new T.Quaternion(-_q.x, -_q.y, _q.z, _q.w),
        new T.Vector3(sx, sy, sz)
      ));
    }

    // crisp industrial chamfer box (same silhouette language as kit.chamfer,
    // one-segment bevels keep the triangle count low so detail can stay dense)
    function chamGeo(w, h, d, r) {
      w = Math.max(0.04, w); h = Math.max(0.04, h); d = Math.max(0.04, d);
      const k = 'ship.cham:' + w.toFixed(3) + ':' + h.toFixed(3) + ':' + d.toFixed(3) + ':' + (r == null ? 'a' : r);
      return cached(k, () => {
        const b = Math.max(0.015, Math.min(r == null ? Math.min(w, h, d) * 0.17 : r, Math.min(w, h, d) * 0.42));
        const shape = kit.roundedRectShape(
          Math.max(0.03, w - 2 * b), Math.max(0.03, h - 2 * b),
          Math.min(b, Math.min(w, h) * 0.45)
        );
        const geo = new T.ExtrudeGeometry(shape, {
          depth: Math.max(0.02, d - 2 * b),
          bevelEnabled: true,
          bevelThickness: b,
          bevelSize: b,
          bevelSegments: 1,
          curveSegments: 1,
        });
        geo.translate(0, 0, -(d / 2 - b));
        geo.computeVertexNormals();
        return geo;
      });
    }
    function C(w, h, d, mat, x, y, z, rx, ry, rz, r) {
      put(chamGeo(w, h, d, r), mat, x, y, z, rx, ry, rz);
    }
    function CM(w, h, d, mat, x, y, z, rx, ry, rz, r) {
      putMirror(chamGeo(w, h, d, r), mat, x, y, z, rx, ry, rz);
    }

    function rodGeo(r1, r2, len, seg) {
      const k = 'ship.rod:' + r1 + ':' + r2 + ':' + len + ':' + (seg || 8);
      return cached(k, () => new T.CylinderGeometry(r1, r2, len, seg || 8));
    }
    function rodX(r1, r2, len, mat, x, y, z, seg) {
      put(rodGeo(r1, r2, len, seg), mat, x, y, z, 0, 0, Math.PI / 2);
    }
    function rodY(r1, r2, len, mat, x, y, z, seg) {
      put(rodGeo(r1, r2, len, seg), mat, x, y, z);
    }
    function rodZ(r1, r2, len, mat, x, y, z, seg) {
      put(rodGeo(r1, r2, len, seg), mat, x, y, z, Math.PI / 2, 0, 0);
    }

    function torusGeo(r, tube, seg, tub) {
      const k = 'ship.torus:' + r + ':' + tube + ':' + (seg || 5) + ':' + (tub || 14);
      return cached(k, () => new T.TorusGeometry(r, tube, seg || 5, tub || 14));
    }
    function ringX(r, tube, mat, x, y, z, seg, tub) {
      put(torusGeo(r, tube, seg, tub), mat, x, y, z, 0, Math.PI / 2, 0);
    }
    function ringY(r, tube, mat, x, y, z, seg, tub) {
      put(torusGeo(r, tube, seg, tub), mat, x, y, z, Math.PI / 2, 0, 0);
    }
    function ringZ(r, tube, mat, x, y, z, seg, tub) {
      put(torusGeo(r, tube, seg, tub), mat, x, y, z, 0, 0, 0);
    }

    const sphereGeo = cached('ship.sphere', () => new T.SphereGeometry(1, 10, 7));
    function ball(mat, x, y, z, sx, sy, sz) {
      put(sphereGeo, mat, x, y, z, 0, 0, 0, sx, sy == null ? sx : sy, sz == null ? sx : sz);
    }

    const unitBox = cached('ship.unitbox', () => new T.BoxGeometry(1, 1, 1));
    function seam(x1, z1, x2, z2, y, w, mat) {
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.02) return;
      put(unitBox, mat || MAT.hullCarbon,
        (x1 + x2) / 2, y, (z1 + z2) / 2, 0, -Math.atan2(dz, dx), 0,
        len, 0.09, w || 0.12);
    }

    /* ------------------------------------------------------------------ *
     *  instanced panes & greebles
     * ------------------------------------------------------------------ */
    const warmPanes = [];
    const coolPanes = [];
    const greeDark = [];
    const greeSteel = [];
    const greeCopper = [];

    function pane(list, x, y, z, yaw, w, h) {
      _e.set(0, yaw || 0, 0, 'XYZ');
      _q.setFromEuler(_e);
      _v.set(x, y, z);
      _s.set(w, h, 0.2);
      list.push(new T.Matrix4().compose(_v, _q, _s));
    }
    function rowX(list, x0, x1, n, y, z, w, h) {
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? (x0 + x1) * 0.5 : x0 + (x1 - x0) * (i / (n - 1));
        pane(list, x, y, z, 0, w, h);
      }
    }
    function rowZ(list, z0, z1, n, x, y, w, h) {
      for (let i = 0; i < n; i++) {
        const z = n === 1 ? (z0 + z1) * 0.5 : z0 + (z1 - z0) * (i / (n - 1));
        pane(list, x, y, z, Math.PI / 2, w, h);
      }
    }
    function gree(list, x, y, z, w, h, d, ry) {
      _e.set(0, ry || 0, 0, 'XYZ');
      _q.setFromEuler(_e);
      _v.set(x, y, z);
      _s.set(w, h, d);
      list.push(new T.Matrix4().compose(_v, _q, _s));
    }

    /* ================================================================== *
     *  1. main hull
     * ================================================================== */
    put(kit.loftHull([
      { x: -24.6, ry: 3.2, rz: 4.2, y: -0.3 },
      { x: -21.0, ry: 4.0, rz: 5.2, y: -0.2 },
      { x: -15.0, ry: 4.4, rz: 5.7, y: -0.1 },
      { x: -7.0, ry: 4.6, rz: 6.0, y: 0 },
      { x: 0.0, ry: 4.6, rz: 6.0, y: 0 },
      { x: 7.0, ry: 4.4, rz: 5.8, y: 0.1 },
      { x: 13.5, ry: 4.1, rz: 5.4, y: 0.2 },
      { x: 19.5, ry: 3.6, rz: 4.6, y: 0.4 },
      { x: 24.5, ry: 3.1, rz: 3.9, y: 0.6 },
      { x: 28.0, ry: 2.4, rz: 3.0, y: 0.8 },
      { x: 30.2, ry: 1.7, rz: 2.2, y: 0.9 },
    ], 24), MAT.hullGun, 0, 0, 0, 0, 0, 0);

    // blunt armoured prow with a ceramic shield
    C(2.6, 4.5, 4.6, MAT.hullGun, 30.9, 0.9, 0, 0, 0, 0, 0.55);
    C(0.4, 2.4, 3.6, MAT.hullGun, 31.28, 0.9, 0, 0, 0, 0, 0.18);
    C(0.16, 0.5, 3.2, MAT.hullCarbon, 31.46, 1.9, 0, 0, 0, 0, 0.03);
    C(0.9, 2.5, 2.2, MAT.hullGun, 32.0, 0.55, 0, 0, 0, 0, 0.3);
    C(0.28, 0.7, 1.4, MAT.hullCarbon, 32.42, 0.1, 0, 0, 0, 0, 0.1);
    C(0.35, 0.35, 1.6, MAT.hullCarbon, 32.15, 1.35, 0, 0, 0, 0, 0.1);
    C(0.25, 0.12, 1.0, MAT.shipAccent, 32.42, 1.35, 0, 0, 0, 0, 0.05);
    CM(3.0, 1.15, 0.6, MAT.hullCarbon, 30.4, -0.35, 2.45, 0, 0, 0, 0.18);
    CM(2.6, 0.9, 0.5, MAT.hullGun, 29.6, 1.9, 2.3, 0, 0, 0, 0.16);

    // icebreaker chin: stacked, angled plates
    C(5.8, 0.6, 4.2, MAT.hullCarbon, 28.2, -1.25, 0, 0, 0, 0.42, 0.18);
    C(4.8, 0.5, 3.4, MAT.hullGun, 28.6, -1.95, 0, 0, 0, 0.42, 0.16);
    C(3.6, 0.45, 2.6, MAT.hullCarbon, 29.15, -2.6, 0, 0, 0, 0.42, 0.14);
    C(3.2, 0.08, 2.4, MAT.copper, 29.15, -2.36, 0, 0, 0, 0.42, 0.03);
    CM(1.5, 0.5, 2.2, MAT.hullDark, 27.4, -1.5, 3.0, 0, 0, 0.3, 0.1);

    // keel strake + underside hangar bay
    C(12.0, 0.7, 3.4, MAT.hullCarbon, -4.5, -4.25, 0, 0, 0, 0, 0.18);
    C(10.0, 0.6, 3.0, MAT.hullCarbon, 10.5, -3.95, 0, 0, 0, 0, 0.18);
    C(9.6, 1.0, 6.6, MAT.hullGun, 2.0, -4.55, 0, 0, 0, 0, 0.26);
    C(7.8, 0.9, 4.9, MAT.hullCarbon, 2.0, -4.82, 0, 0, 0, 0, 0.22);
    for (let i = 0; i < 5; i++) {
      const hx = -0.7 + i * 1.35;
      pane(warmPanes, hx, -5.16, 2.08, 0, 0.88, 0.17);
      pane(warmPanes, hx, -5.16, -2.08, 0, 0.88, 0.17);
    }
    pane(warmPanes, 2.0, -5.12, 0, 0, 2.6, 0.42);
    C(0.9, 0.5, 3.0, MAT.copper, -2.2, -5.08, 0, 0, 0, 0, 0.12);
    C(0.9, 0.5, 3.0, MAT.copper, 6.2, -5.08, 0, 0, 0, 0, 0.12);
    // hangar side warm slots (visible from low side views)
    for (let i = 0; i < 3; i++) {
      pane(warmPanes, -0.6 + i * 2.2, -4.62, 3.28, 0, 1.15, 0.5);
      pane(warmPanes, -0.6 + i * 2.2, -4.62, -3.28, 0, 1.15, 0.5);
    }

    // side armour belt, pale but tapered and broken up
    [[-14.5, 8.5, 1.1], [-6.0, 9.0, 1.3], [4.0, 11.0, 1.3], [14.0, 8.0, 1.0]].forEach(([x, len, h]) => {
      CM(len, h, 0.5, MAT.hullBone, x, 1.5, 5.96, 0, 0, 0, 0.16);
      CM(len - 0.8, 0.12, 0.56, MAT.hullCarbon, x, 0.76, 6.0, 0, 0, 0, 0.04);
      CM(len - 0.4, 0.16, 0.55, MAT.hullPale, x, 2.18, 5.96, 0, 0, 0, 0.05);
    });
    // hull frames / mechanical ribs
    [-18.5, -12.0, -5.5, 1.0, 7.5, 13.8, 19.5].forEach((x) => {
      CM(0.55, 2.6, 0.6, MAT.hullCarbon, x, 0.55, 5.72, 0, 0, 0, 0.06);
      CM(0.42, 0.9, 0.55, MAT.hullDark, x, -2.2, 5.2, 0, 0, 0.12, 0.05);
    });
    // dark boot stripe low on the hull
    CM(29.0, 0.42, 0.4, MAT.hullCarbon, 3.0, -2.65, 5.32, 0, 0, 0, 0.05);
    // service doors, both sides
    [-3.2, 11.0, 18.0].forEach((dx) => {
      CM(2.4, 1.5, 0.22, MAT.hullDark, dx, 0.55, 5.9, 0, 0, 0, 0.05);
      CM(2.7, 0.16, 0.3, MAT.hullBone, dx, 1.36, 5.96, 0, 0, 0, 0.04);
      CM(2.7, 0.16, 0.3, MAT.hullBone, dx, -0.26, 5.96, 0, 0, 0, 0.04);
      CM(0.16, 1.5, 0.3, MAT.hullBone, dx - 1.28, 0.55, 5.96, 0, 0, 0, 0.04);
      CM(0.16, 1.5, 0.3, MAT.hullBone, dx + 1.28, 0.55, 5.96, 0, 0, 0, 0.04);
      CM(0.5, 0.13, 0.18, MAT.copper, dx + 0.55, 0.85, 6.04, 0, 0, 0, 0.03);
    });
    // outboard fuel drums tucked under the shelf
    rodX(1.05, 1.05, 5.2, MAT.hullBone, 8.5, -1.9, 6.15, 10);
    rodX(1.05, 1.05, 5.2, MAT.hullBone, 8.5, -1.9, -6.15, 10);
    ringX(1.1, 0.1, MAT.copper, 6.4, -1.9, 6.15, 4, 10);
    ringX(1.1, 0.1, MAT.copper, 10.6, -1.9, 6.15, 4, 10);
    ringX(1.1, 0.1, MAT.copper, 6.4, -1.9, -6.15, 4, 10);
    ringX(1.1, 0.1, MAT.copper, 10.6, -1.9, -6.15, 4, 10);
    ball(MAT.hullBone, -10.5, 1.1, 6.5, 1.5);
    ball(MAT.hullBone, -10.5, 1.1, -6.5, 1.5);
    ringX(1.5, 0.1, MAT.copper, -10.5, 1.1, 6.5, 4, 10);
    ringX(1.5, 0.1, MAT.copper, -10.5, 1.1, -6.5, 4, 10);
    rodY(0.22, 0.22, 1.3, MAT.copper, -10.5, 2.4, 6.5, 6);
    rodY(0.22, 0.22, 1.3, MAT.copper, -10.5, 2.4, -6.5, 6);

    // matte carbon flank panels break up the metallic sheen
    [[-11.0, 5.4], [0.5, 6.4], [12.5, 5.0]].forEach(([x, len]) => {
      CM(len, 1.35, 0.22, MAT.hullCarbon, x, 0.2, 5.97, 0, 0, 0, 0.04);
      CM(len * 0.72, 0.12, 0.3, MAT.steel, x, 0.86, 6.01, 0, 0, 0, 0.03);
    });

    // wear and service runs on the flanks
    [[-9.0, 4.2], [7.2, -3.0], [16.5, 2.0]].forEach(([x, len]) => {
      CM(len, 0.5, 0.18, MAT.hullCarbon, x, -1.5, 5.94, 0, 0, 0, 0.05);
      CM(len * 0.55, 0.18, 0.2, MAT.copper, x + len * 0.2, -1.1, 6.0, 0, 0, 0, 0.03);
    });
    rodX(0.11, 0.11, 16.5, MAT.copper, 4.0, 1.0, 6.16, 5);
    rodX(0.09, 0.09, 14.0, MAT.hullDark, 4.0, 0.82, 6.18, 5);
    for (let i = 0; i < 4; i++) {
      CM(0.22, 0.3, 0.4, MAT.steel, -2.5 + i * 4.4, 1.0, 6.2, 0, 0, 0, 0.03);
    }
    // bow breakwater with hazard stripes
    C(0.5, 1.0, 5.2, MAT.hullGun, 24.3, 3.85, 0, 0, 0, 0, 0.16);
    CM(0.55, 0.14, 0.7, MAT.amberLight, 24.3, 4.35, 1.4, 0, 0, 0, 0.04);
    CM(0.55, 0.14, 0.7, MAT.amberLight, 24.3, 4.35, -1.4, 0, 0, 0, 0.04);

    // shelf / armour ledge: mid grey body, thin bright edge
    C(9.5, 0.55, 11.6, MAT.hullGun, -12.6, 2.75, 0, 0, 0, 0, 0.18);
    C(12.0, 0.58, 12.5, MAT.hullGun, -1.7, 2.77, 0, 0, 0, 0, 0.18);
    C(11.0, 0.55, 12.1, MAT.hullGun, 9.6, 2.75, 0, 0, 0, 0, 0.18);
    C(7.2, 0.5, 11.0, MAT.hullGun, 18.2, 2.75, 0, 0, 0, 0, 0.18);
    CM(29.0, 0.13, 0.22, MAT.hullLight, 2.0, 3.03, 6.08, 0, 0, 0, 0.04);
    CM(29.0, 0.13, 0.18, MAT.hullLight, 2.0, 2.55, 6.18, 0, 0, 0, 0.03);
    // exposed machinery under the shelf
    for (let i = 0; i < 9; i++) {
      const x = -15 + i * 4.0;
      CM(1.7, 0.5, 0.55, MAT.hullCarbon, x, 2.18, 5.75, 0, 0, 0, 0.08);
      CM(0.5, 0.26, 0.7, MAT.steel, x + 0.75, 2.3, 5.8, 0, 0, 0, 0.06);
    }

    /* ================================================================== *
     *  2. promenade deck
     * ================================================================== */
    put(kit.loftHull([
      { x: -16.5, ry: 0.85, rz: 3.0, y: 4.0 },
      { x: -12.0, ry: 1.1, rz: 4.0, y: 4.0 },
      { x: -4.0, ry: 1.2, rz: 4.5, y: 4.1 },
      { x: 4.0, ry: 1.2, rz: 4.5, y: 4.1 },
      { x: 12.0, ry: 1.1, rz: 4.2, y: 4.2 },
      { x: 18.5, ry: 0.95, rz: 3.6, y: 4.3 },
      { x: 23.5, ry: 0.6, rz: 2.5, y: 4.4 },
    ], 20), MAT.hullGun, 0, 0, 0, 0, 0, 0);

    C(13.0, 0.4, 7.6, MAT.hullGun, -10.6, 5.3, 0, 0, 0, 0, 0.14);
    C(13.0, 0.4, 7.4, MAT.hullGun, 2.0, 5.3, 0, 0, 0, 0, 0.14);
    C(9.0, 0.4, 6.4, MAT.hullGun, 12.6, 5.3, 0, 0, 0, 0, 0.14);
    C(3.0, 0.36, 3.4, MAT.hullGun, 19.6, 5.35, 0, 0, 0, 0, 0.12);
    // deck edge trim and a dark shadow gap beneath each tier
    CM(30.0, 0.1, 0.16, MAT.hullPale, 2.6, 5.49, 3.72, 0, 0, 0, 0.03);
    CM(29.0, 0.34, 0.35, MAT.hullCarbon, 2.2, 4.72, 4.32, 0, 0, 0, 0.05);
    CM(29.0, 0.26, 0.25, MAT.hullPale, 2.2, 3.22, 4.85, 0, 0, 0, 0.04);

    // layered deck furniture: walkway, hatches, vents, cable trays, markings
    C(27.0, 0.07, 1.1, MAT.hullCarbon, 0.6, 5.53, 0, 0, 0, 0, 0.02);
    CM(27.0, 0.05, 0.06, MAT.copper, 0.6, 5.58, 0.58, 0, 0, 0, 0.02);
    CM(27.0, 0.05, 0.06, MAT.copper, 0.6, 5.58, -0.58, 0, 0, 0, 0.02);
    [-12.4, -7.0, 2.4, 8.8, 14.2].forEach((x) => {
      CM(1.7, 0.15, 1.25, MAT.hullLight, x, 5.5, 2.6, 0, 0, 0, 0.05);
      CM(1.9, 0.05, 1.45, MAT.hullCarbon, x, 5.45, 2.6, 0, 0, 0, 0.03);
      CM(0.4, 0.12, 0.15, MAT.steel, x, 5.58, 2.3, 0, 0, 0, 0.03);
      CM(1.7, 0.15, 1.25, MAT.hullLight, x, 5.5, -2.6, 0, 0, 0, 0.05);
      CM(1.9, 0.05, 1.45, MAT.hullCarbon, x, 5.45, -2.6, 0, 0, 0, 0.03);
      CM(0.4, 0.12, 0.15, MAT.steel, x, 5.58, -2.3, 0, 0, 0, 0.03);
    });
    [-11.5, -1.0, 9.5].forEach((x) => {
      CM(2.0, 0.2, 1.05, MAT.hullCarbon, x, 5.56, 3.3, 0, 0, 0, 0.04);
      for (let i = 0; i < 4; i++) {
        CM(1.8, 0.055, 0.1, MAT.steel, x, 5.67, 2.95 + i * 0.22, 0, 0, 0, 0.02);
        CM(1.8, 0.055, 0.1, MAT.steel, x, 5.67, -2.95 - i * 0.22, 0, 0, 0, 0.02);
      }
    });
    // pale armour patches on the dark deck
    [-9.5, 12.0].forEach((x) => {
      CM(3.4, 0.1, 2.0, MAT.hullLight, x, 5.51, 1.6, 0, 0, 0, 0.04);
      CM(3.5, 0.04, 2.1, MAT.hullCarbon, x, 5.46, 1.6, 0, 0, 0, 0.02);
    });
    CM(24.0, 0.04, 0.08, MAT.shipAccent, 1.0, 5.56, 3.05, 0, 0, 0, 0.02);
    CM(24.0, 0.04, 0.08, MAT.shipAccent, 1.0, 5.56, -3.05, 0, 0, 0, 0.02);
    // copper cable trays running fore-aft
    rodX(0.09, 0.09, 23.0, MAT.steel, 2.0, 5.62, 3.35, 5);
    rodX(0.09, 0.09, 23.0, MAT.steel, 2.0, 5.62, -3.35, 5);
    for (let i = 0; i < 6; i++) {
      CM(0.3, 0.22, 0.6, MAT.hullDark, -9.5 + i * 4.4, 5.6, 3.35, 0, 0, 0, 0.04);
      CM(0.3, 0.22, 0.6, MAT.hullDark, -9.5 + i * 4.4, 5.6, -3.35, 0, 0, 0, 0.04);
    }
    // hull number plates on the bow flanks
    CM(2.4, 0.45, 0.22, MAT.hullLight, 22.6, 2.3, 5.32, 0, 0, 0, 0.04);
    CM(1.9, 0.07, 0.26, MAT.hullCarbon, 22.6, 2.3, 5.42, 0, 0, 0, 0.02);
    CM(0.6, 0.12, 0.26, MAT.shipAccent, 21.4, 2.3, 5.38, 0, 0, 0, 0.02);

    // promenade windows
    for (let i = 0; i < 21; i++) {
      const x = -13.6 + i * 1.32;
      const warm = (i % 7 === 3);
      pane(warm ? warmPanes : coolPanes, x, 4.56, 4.44, 0, 0.6, 0.28);
      pane(warm ? warmPanes : coolPanes, x, 4.56, -4.44, 0, 0.6, 0.28);
    }
    for (let i = 0; i < 8; i++) {
      const x = -12.0 + i * 3.1;
      pane(coolPanes, x, 3.64, 4.6, 0, 0.8, 0.18);
      pane(coolPanes, x, 3.64, -4.6, 0, 0.8, 0.18);
    }
    // promenade railing
    for (let i = 0; i <= 11; i++) {
      const x = -14 + i * 2.5;
      rodY(0.05, 0.05, 0.55, MAT.steel, x, 5.75, 3.72, 5);
      rodY(0.05, 0.05, 0.55, MAT.steel, x, 5.75, -3.72, 5);
    }
    rodX(0.05, 0.05, 28.0, MAT.steel, 0.5, 6.0, 3.72, 5);
    rodX(0.05, 0.05, 28.0, MAT.steel, 0.5, 6.0, -3.72, 5);
    rodX(0.045, 0.045, 28.0, MAT.steel, 0.5, 5.66, 3.72, 5);
    rodX(0.045, 0.045, 28.0, MAT.steel, 0.5, 5.66, -3.72, 5);

    // armoured side sponsons with intake grilles and work lights
    [-7.5, 12.0].forEach((x) => {
      CM(3.4, 1.7, 1.5, MAT.hullGun, x, -0.9, 6.3, 0, 0, 0, 0.2);
      CM(2.6, 0.45, 1.55, MAT.hullCarbon, x, 0.15, 6.35, 0, 0, 0, 0.08);
      for (let i = 0; i < 3; i++) CM(1.0, 0.12, 0.12, MAT.steel, x - 0.8 + i * 0.8, -0.95, 7.06, 0, 0, 0, 0.03);
      CM(0.45, 0.28, 0.3, MAT.windowWarm, x + 1.25, -0.35, 7.03, 0, 0, 0, 0.14);
      CM(0.18, 0.18, 0.18, MAT.shipAccent, x - 1.25, -0.3, 7.06, 0, 0, 0, 0.04);
      CM(0.1, 0.55, 0.55, MAT.copper, x - 0.4, -1.55, 6.9, 0, 0, 0, 0.03);
    });
    // small porthole rows on the lower hull
    for (let i = 0; i < 4; i++) {
      pane(coolPanes, 4.6 + i * 1.15, -0.55, 5.99, 0, 0.4, 0.34);
      pane(coolPanes, 4.6 + i * 1.15, -0.55, -5.99, 0, 0.4, 0.34);
      pane(coolPanes, -15.2 + i * 1.15, -0.55, 5.86, 0, 0.42, 0.3);
      pane(coolPanes, -15.2 + i * 1.15, -0.55, -5.86, 0, 0.42, 0.3);
    }

    // dorsal docking collar on the aft deck
    ringY(2.45, 0.3, MAT.steel, -13.0, 5.58, 0, 5, 18);
    ringY(2.45, 0.13, MAT.copper, -13.0, 5.72, 0, 4, 14);
    C(3.2, 0.2, 3.2, MAT.hullCarbon, -13.0, 5.6, 0, 0, 0, 0, 0.12);
    C(2.1, 0.1, 2.1, MAT.hullLight, -13.0, 5.72, 0, 0, 0, 0, 0.08);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.78;
      CM(0.9, 0.35, 0.6, MAT.hullDark,
        -13.0 + Math.cos(a) * 2.45, 5.62, Math.sin(a) * 2.45, 0, 0, 0, 0.06);
      CM(0.4, 0.2, 0.2, MAT.amberLight,
        -13.0 + Math.cos(a) * 2.45, 5.85, Math.sin(a) * 2.45, 0, 0, 0, 0.04);
    }

    // lifeboat pods on the shelf
    [-13.4, -8.2, -3.0].forEach((x) => {
      CM(2.6, 0.95, 1.15, MAT.hullLight, x, 3.55, 5.4, 0, 0, 0, 0.36);
      CM(0.28, 0.8, 1.1, MAT.copper, x - 0.75, 3.55, 5.4, 0, 0, 0, 0.07);
      CM(1.0, 0.16, 1.2, MAT.hullCarbon, x + 0.2, 3.97, 5.4, 0, 0, 0, 0.04);
      rodY(0.06, 0.06, 0.9, MAT.steel, x - 0.6, 4.4, 5.95, 5);
      rodY(0.06, 0.06, 0.9, MAT.steel, x + 0.6, 4.4, 5.95, 5);
      rodX(0.06, 0.06, 1.4, MAT.steel, x, 4.85, 5.95, 5);
    });

    /* ================================================================== *
     *  3. cargo deck
     * ================================================================== */
    put(kit.loftHull([
      { x: -9.5, ry: 0.5, rz: 1.7, y: 5.9 },
      { x: -7.5, ry: 0.72, rz: 2.8, y: 5.9 },
      { x: -2.0, ry: 0.82, rz: 3.25, y: 5.95 },
      { x: 4.0, ry: 0.82, rz: 3.25, y: 5.95 },
      { x: 10.0, ry: 0.72, rz: 2.9, y: 5.9 },
      { x: 14.5, ry: 0.52, rz: 2.1, y: 5.85 },
    ], 18), MAT.hullGun, 0, 0, 0, 0, 0, 0);

    C(20.0, 0.28, 5.9, MAT.hullCarbon, 2.2, 6.74, 0, 0, 0, 0, 0.1);
    C(3.6, 0.24, 4.2, MAT.hullCarbon, 13.0, 6.76, 0, 0, 0, 0, 0.08);
    // dark cargo wells break the pale top
    C(10.0, 0.2, 2.4, MAT.hullCarbon, -3.0, 6.86, 0, 0, 0, 0, 0.06);

    // containers
    const contMat = [MAT.hullLight, MAT.copper, MAT.hullGun, MAT.hullGun, MAT.hullBone];
    const cargo = [
      [-6.4, 1.8, 0], [-6.4, -1.8, 1], [-1.2, 1.8, 2], [-1.2, -1.8, 3],
      [4.0, 1.8, 4], [4.0, -1.8, 1],
    ];
    cargo.forEach(([x, z, mi], idx) => {
      const m = contMat[mi % contMat.length];
      C(4.5, 1.9, 2.8, m, x, 7.88, z, 0, 0, 0, 0.12);
      C(0.3, 2.0, 2.9, MAT.hullDark, x - 2.0, 7.88, z, 0, 0, 0, 0.05);
      C(0.3, 2.0, 2.9, MAT.hullDark, x + 2.0, 7.88, z, 0, 0, 0, 0.05);
      C(0.22, 0.22, 2.95, MAT.copper, x, 8.82, z, 0, 0, 0, 0.04);
      if (idx % 3 === 0) C(4.3, 0.14, 2.6, MAT.hullCarbon, x, 8.84, z, 0, 0, 0, 0.03);
    });
    // second stack for a broken skyline
    C(3.8, 1.6, 2.5, MAT.hullGun, -6.4, 9.63, 1.8, 0, 0, 0, 0.12);
    C(0.28, 1.7, 2.6, MAT.hullDark, -8.2, 9.63, 1.8, 0, 0, 0, 0.04);
    C(0.28, 1.7, 2.6, MAT.hullDark, -4.6, 9.63, 1.8, 0, 0, 0, 0.04);
    C(0.2, 0.2, 2.62, MAT.copper, -6.4, 10.42, 1.8, 0, 0, 0, 0.03);

    // cargo gantry crane
    C(0.9, 1.0, 0.9, MAT.hullDark, 8.6, 7.28, 3.15, 0, 0, 0, 0.1);
    C(0.9, 1.0, 0.9, MAT.hullDark, 8.6, 7.28, -3.15, 0, 0, 0, 0.1);
    CM(0.7, 3.3, 0.7, MAT.steel, 8.6, 9.0, 3.15, 0, 0, 0, 0.08);
    C(1.5, 0.8, 7.6, MAT.hullGun, 8.6, 10.75, 0, 0, 0, 0, 0.12);
    C(0.6, 0.9, 1.2, MAT.copper, 8.6, 10.05, -0.6, 0, 0, 0, 0.08);
    rodY(0.05, 0.05, 1.6, MAT.steel, 8.6, 9.1, -0.6, 4);
    C(0.8, 0.65, 0.8, MAT.hullDark, 8.6, 8.2, -0.6, 0, 0, 0, 0.08);
    CM(0.18, 0.18, 6.5, MAT.copper, 8.6, 11.18, 1.6, 0, 0, 0, 0.03);
    CM(0.28, 0.55, 0.28, MAT.amberLight, 8.6, 11.18, 3.5, 0, 0, 0, 0.05);

    // heavy deck machinery: horizontal tank, cable drum, cargo hatch
    rodX(0.92, 0.92, 6.4, MAT.hullBone, -3.6, 7.55, 0, 12);
    ringX(1.0, 0.12, MAT.copper, -6.2, 7.55, 0, 4, 12);
    ringX(1.0, 0.12, MAT.copper, -1.0, 7.55, 0, 4, 12);
    C(1.4, 0.5, 2.0, MAT.hullDark, -6.6, 7.25, 0, 0, 0, 0, 0.1);
    C(1.4, 0.5, 2.0, MAT.hullDark, -0.6, 7.25, 0, 0, 0, 0, 0.1);
    rodZ(0.75, 0.75, 1.4, MAT.copper, 11.4, 7.6, 0, 10);
    C(1.7, 1.5, 0.35, MAT.hullGun, 11.4, 7.6, 0.86, 0, 0, 0, 0.1);
    C(1.7, 1.5, 0.35, MAT.hullGun, 11.4, 7.6, -0.86, 0, 0, 0, 0.1);
    C(0.3, 0.3, 1.9, MAT.hullDark, 11.4, 8.45, 0, 0, 0, 0, 0.05);
    // main cargo hatch on the centreline
    C(5.6, 0.14, 1.6, MAT.hullBone, 1.6, 7.02, 0, 0, 0, 0, 0.04);
    C(5.9, 0.06, 1.85, MAT.hullCarbon, 1.6, 6.99, 0, 0, 0, 0, 0.03);
    for (let i = 0; i < 4; i++) CM(0.28, 0.16, 0.3, MAT.steel, -1.1 + i * 1.7, 7.1, 0.9, 0, 0, 0, 0.04);
    CM(0.5, 0.3, 0.5, MAT.shipAccent, 4.6, 7.16, 0.8, 0, 0, 0, 0.04);

    // deck pipes, vents, stacks
    rodX(0.15, 0.15, 19.5, MAT.copper, 2.0, 7.04, 2.55, 7);
    rodX(0.15, 0.15, 19.5, MAT.copper, 2.0, 7.04, -2.55, 7);
    for (let i = 0; i < 5; i++) {
      C(0.4, 0.4, 0.8, MAT.hullDark, -6 + i * 4.0, 7.1, 2.55, 0, 0, 0, 0.07);
      C(0.4, 0.4, 0.8, MAT.hullDark, -6 + i * 4.0, 7.1, -2.55, 0, 0, 0, 0.07);
    }
    C(2.2, 0.8, 1.5, MAT.hullGun, 12.3, 7.12, 1.5, 0, 0, 0, 0.12);
    C(2.2, 0.8, 1.5, MAT.hullGun, 12.3, 7.12, -1.5, 0, 0, 0, 0.12);
    C(1.7, 0.2, 1.0, MAT.hullCarbon, 12.3, 7.57, 1.5, 0, 0, 0, 0.04);
    C(1.7, 0.2, 1.0, MAT.hullCarbon, 12.3, 7.57, -1.5, 0, 0, 0, 0.04);
    // twin heat stacks (ocean-liner silhouette cue, heatsinks in space)
    CM(1.1, 2.6, 1.1, MAT.hullCarbon, -3.4, 8.2, 2.85, 0, 0, 0, 0.18);
    CM(1.3, 0.25, 1.3, MAT.hullGun, -3.4, 9.55, 2.85, 0, 0, 0, 0.06);
    CM(0.24, 0.28, 0.24, MAT.amberLight, -3.4, 9.74, 2.85, 0, 0, 0, 0.05);
    CM(0.35, 2.2, 0.35, MAT.copper, -3.4, 8.1, 3.42, 0, 0, 0, 0.05);
    // warm / cool cabin windows along the cargo deck
    for (let i = 0; i < 7; i++) {
      const x = -6.6 + i * 2.7;
      if (i % 2 === 0) {
        pane(warmPanes, x, 6.2, 2.94, 0, 0.85, 0.3);
        pane(warmPanes, x, 6.2, -2.94, 0, 0.85, 0.3);
      } else {
        pane(coolPanes, x, 6.2, 2.94, 0, 0.85, 0.28);
        pane(coolPanes, x, 6.2, -2.94, 0, 0.85, 0.28);
      }
    }
    // small radar dish on the cargo deck
    rodY(0.11, 0.09, 1.3, MAT.steel, 12.8, 7.55, -2.6, 5);
    C(0.15, 1.5, 1.5, MAT.hullBone, 12.8, 8.45, -2.6, 0.4, 0, 0, 0.1);
    ringX(0.75, 0.06, MAT.copper, 12.8, 8.45, -2.6, 4, 12);
    C(0.12, 0.12, 1.4, MAT.steel, 12.8, 8.45, -1.9, 0, 0, 0, 0.03);

    /* ================================================================== *
     *  4. command tower (forward)
     * ================================================================== */
    // dark core bridging the deck and the tower
    C(3.4, 4.6, 5.6, MAT.hullCarbon, 16.9, 8.2, 0, 0, 0, 0, 0.3);
    C(8.5, 2.15, 9.5, MAT.hullGun, 20.0, 6.05, 0, 0, 0, 0, 0.42);
    C(8.7, 0.28, 9.7, MAT.hullPale, 20.0, 7.03, 0, 0, 0, 0, 0.1);
    C(6.7, 1.9, 7.5, MAT.hullLight, 20.3, 8.22, 0, 0, 0, 0, 0.38);
    C(6.9, 0.2, 7.7, MAT.hullCarbon, 20.3, 9.15, 0, 0, 0, 0, 0.07);
    C(4.7, 1.65, 5.7, MAT.hullGun, 20.7, 9.97, 0, 0, 0, 0, 0.33);
    C(4.9, 0.18, 5.9, MAT.hullLight, 20.7, 10.78, 0, 0, 0, 0, 0.07);
    C(2.9, 1.2, 3.5, MAT.hullLight, 21.1, 11.42, 0, 0, 0, 0, 0.28);
    // bridge wings overhanging both sides
    C(5.2, 0.26, 11.6, MAT.hullGun, 20.9, 7.28, 0, 0, 0, 0, 0.1);
    CM(5.2, 0.3, 0.26, MAT.hullLight, 20.9, 7.12, 5.78, 0, 0, 0, 0.05);
    CM(5.2, 0.24, 0.3, MAT.hullCarbon, 20.9, 7.45, 5.5, 0, 0, 0, 0.05);
    CM(1.6, 0.28, 0.9, MAT.hullGun, 22.4, 7.5, 4.4, 0, 0, 0, 0.06);
    ball(MAT.hullBone, 20.6, 7.48, 5.35, 0.5, 0.28, 0.5);
    CM(0.22, 0.22, 0.65, MAT.hullDark, 20.6, 7.5, 5.75, 0, 0, 0, 0.05);
    // bridge wing railing
    for (let i = 0; i <= 4; i++) {
      const x = 18.6 + i * 1.15;
      CM(0.045, 0.5, 0.045, MAT.copper, x, 7.68, 5.7, 0, 0, 0, 0.02);
    }
    CM(4.9, 0.045, 0.045, MAT.copper, 20.9, 7.92, 5.7, 0, 0, 0, 0.02);
    // tower-side fins
    CM(2.4, 2.6, 0.24, MAT.hullCarbon, 18.4, 8.25, 4.2, 0, 0, 0.18, 0.05);
    CM(1.6, 1.6, 0.2, MAT.hullCarbon, 18.0, 6.2, 4.9, 0, 0, 0.16, 0.04);
    // vent grill on the back of the tower
    C(2.2, 1.6, 0.3, MAT.hullDark, 17.0, 9.6, 0, 0, 0, 0, 0.06);
    for (let i = 0; i < 4; i++) C(2.3, 0.13, 0.34, MAT.steel, 17.0, 9.15 + i * 0.32, 0, 0, 0, 0, 0.03);

    // rear faces of the tower, and a small forest of antennas on the roof
    rowZ(warmPanes, -2.1, 2.1, 3, 16.02, 8.27, 0.8, 0.36);
    rowZ(coolPanes, -2.6, 2.6, 4, 16.06, 6.55, 0.7, 0.28);
    rodY(0.04, 0.015, 2.6, MAT.steel, 19.6, 13.0, 1.5, 4);
    rodY(0.035, 0.015, 2.0, MAT.steel, 22.5, 12.7, -1.4, 4);
    rodY(0.03, 0.015, 1.5, MAT.steel, 20.2, 12.5, -2.2, 4);
    rodZ(0.03, 0.03, 1.1, MAT.steel, 19.6, 12.4, 1.5, 4);
    ball(MAT.navWhite, 19.6, 14.35, 1.5, 0.09);
    ball(MAT.navRed, 22.5, 13.75, -1.4, 0.08);
    C(0.9, 0.3, 0.9, MAT.hullDark, 22.9, 12.38, 0.9, 0, 0, 0, 0.06);
    rodY(0.05, 0.05, 0.5, MAT.copper, 22.9, 12.72, 0.9, 4);
    ball(MAT.navWhite, 22.9, 13.0, 0.9, 0.07);

    // overhanging armoured brow above the base tier
    C(4.6, 1.0, 9.7, MAT.hullGun, 23.1, 7.35, 0, 0, 0, -0.12, 0.38);
    C(4.7, 0.18, 9.8, MAT.hullLight, 23.1, 7.9, 0, 0, 0, -0.12, 0.06);
    C(0.45, 0.34, 9.2, MAT.hullCarbon, 25.42, 7.12, 0, 0, 0, -0.12, 0.07);
    CM(1.1, 0.5, 0.5, MAT.copper, 24.2, 7.5, 4.6, 0, 0, -0.12, 0.05);
    CM(1.1, 0.5, 0.5, MAT.copper, 24.2, 7.5, -4.6, 0, 0, -0.12, 0.05);
    // forward bridge spot lamps under the brow edge
    CM(0.42, 0.3, 0.5, MAT.windowCool, 25.5, 6.92, 2.4, 0, 0, 0, 0.18);
    CM(0.42, 0.3, 0.5, MAT.windowCool, 25.5, 6.92, -2.4, 0, 0, 0, 0.18);
    CM(0.42, 0.3, 0.5, MAT.windowWarm, 25.5, 6.92, 0.8, 0, 0, 0, 0.18);
    // heavy side ribs on the tower block
    CM(0.6, 3.2, 0.5, MAT.hullCarbon, 17.9, 8.4, 3.95, 0, 0, 0.1, 0.06);
    CM(0.6, 2.4, 0.5, MAT.hullCarbon, 22.9, 8.4, 3.95, 0, 0, -0.1, 0.06);
    CM(0.35, 1.1, 0.5, MAT.hullPale, 18.0, 10.25, 3.9, 0, 0, 0.1, 0.04);
    CM(0.35, 1.1, 0.5, MAT.hullPale, 22.9, 10.25, 3.9, 0, 0, -0.1, 0.04);

    // tier 0 windows
    rowX(coolPanes, 16.7, 23.1, 7, 6.55, 4.79, 0.66, 0.34);
    rowX(coolPanes, 16.7, 23.1, 7, 6.55, -4.79, 0.66, 0.34);
    rowZ(coolPanes, -3.4, 3.4, 6, 24.27, 6.55, 0.9, 0.36);
    // tier 1 command deck
    rowX(coolPanes, 17.5, 23.5, 8, 8.27, 3.78, 0.58, 0.32);
    rowX(coolPanes, 17.5, 23.5, 8, 8.27, -3.78, 0.58, 0.32);
    rowZ(warmPanes, -2.6, 2.6, 5, 23.67, 8.27, 0.85, 0.34);
    // tier 1 warm spots
    pane(warmPanes, 19.3, 8.27, 3.8, 0, 0.58, 0.32);
    pane(warmPanes, 19.3, 8.27, -3.8, 0, 0.58, 0.32);
    pane(warmPanes, 21.9, 8.27, 3.8, 0, 0.58, 0.32);
    pane(warmPanes, 21.9, 8.27, -3.8, 0, 0.58, 0.32);
    // tier 2 wheelhouse
    rowX(warmPanes, 19.0, 22.7, 5, 9.98, 2.88, 0.52, 0.3);
    rowX(warmPanes, 19.0, 22.7, 5, 9.98, -2.88, 0.52, 0.3);
    rowZ(warmPanes, -1.95, 1.95, 4, 23.02, 9.98, 0.92, 0.4);
    C(0.14, 0.95, 4.6, MAT.glass, 23.16, 10.03, 0, 0, 0, 0, 0.05);
    C(0.22, 0.14, 4.8, MAT.copper, 23.18, 10.52, 0, 0, 0, 0, 0.04);
    C(0.18, 0.5, 4.7, MAT.hullCarbon, 23.18, 10.6, 0, 0, 0, 0, 0.04);
    // tier 3 sensor cupola
    rowX(coolPanes, 20.35, 21.75, 3, 11.57, 1.8, 0.48, 0.26);
    rowX(coolPanes, 20.35, 21.75, 3, 11.57, -1.8, 0.48, 0.26);
    pane(coolPanes, 22.58, 11.57, 0, Math.PI / 2, 1.9, 0.26);
    C(1.9, 0.6, 2.5, MAT.hullGun, 21.0, 12.2, 0, 0, 0, 0, 0.16);
    C(2.1, 0.14, 2.7, MAT.hullPale, 21.0, 12.55, 0, 0, 0, 0, 0.05);
    CM(0.4, 0.38, 0.4, MAT.steel, 20.0, 12.72, 0.9, 0, 0, 0, 0.05);
    CM(0.32, 0.3, 0.32, MAT.steel, 22.0, 12.7, -0.9, 0, 0, 0, 0.05);
    C(0.12, 0.9, 0.9, MAT.hullBone, 20.0, 13.15, 0.9, 0.4, 0, 0, 0.08);
    ringX(0.5, 0.05, MAT.copper, 20.0, 13.15, 0.9, 4, 10);

    // railings, ladders
    for (let i = 0; i < 4; i++) {
      rodY(0.045, 0.045, 0.72, MAT.copper, 17.2 + i * 1.5, 11.75, 1.7, 4);
      rodY(0.045, 0.045, 0.72, MAT.copper, 17.2 + i * 1.5, 11.75, -1.7, 4);
    }
    rodX(0.045, 0.045, 4.6, MAT.copper, 19.4, 12.1, 1.7, 4);
    rodX(0.045, 0.045, 4.6, MAT.copper, 19.4, 12.1, -1.7, 4);
    rodY(0.055, 0.055, 3.9, MAT.steel, 24.35, 7.55, 1.9, 5);
    rodY(0.055, 0.055, 3.9, MAT.steel, 24.35, 7.55, 2.5, 5);
    for (let i = 0; i < 7; i++) rodZ(0.04, 0.04, 0.62, MAT.copper, 24.35, 5.75 + i * 0.55, 2.2, 4);

    // main mast
    rodY(0.3, 0.11, 2.7, MAT.steel, 21.3, 13.05, 0, 7);
    rodZ(0.07, 0.07, 3.9, MAT.steel, 21.3, 12.8, 0, 5);
    rodZ(0.055, 0.055, 2.7, MAT.steel, 21.3, 13.65, 0, 5);
    rodY(0.045, 0.02, 1.15, MAT.steel, 20.5, 13.9, 0.9, 4);
    rodY(0.045, 0.02, 1.1, MAT.steel, 22.1, 13.8, -0.7, 4);
    rodX(0.06, 0.06, 0.8, MAT.steel, 21.72, 13.25, 1.6, 4);
    ball(MAT.hullBone, 21.3, 13.2, 1.6, 0.75, 0.16, 0.75);
    ringY(0.75, 0.08, MAT.copper, 21.3, 13.25, 1.6, 4, 12);
    ball(MAT.navRed, 21.3, 14.48, -0.02, 0.14);
    ball(MAT.navWhite, 21.3, 13.67, 1.38, 0.13);
    ball(MAT.navWhite, 21.3, 13.67, -1.38, 0.13);
    ball(MAT.amberLight, 18.0, 7.15, 5.5, 0.22);
    ball(MAT.amberLight, 18.0, 7.15, -5.5, 0.22);

    /* ================================================================== *
     *  5. forecastle, bow gear
     * ================================================================== */
    C(5.8, 0.5, 5.7, MAT.hullGun, 26.4, 3.45, 0, 0, 0, -0.06, 0.14);
    CM(5.4, 0.8, 0.32, MAT.hullGun, 26.3, 3.95, 2.8, 0, 0, -0.06, 0.07);
    CM(5.4, 0.8, 0.32, MAT.hullGun, 26.3, 3.95, -2.8, 0, 0, -0.06, 0.07);
    // forecastle deckhouse
    C(3.8, 1.4, 3.1, MAT.hullGun, 27.6, 4.25, 0, 0, 0, 0, 0.26);
    C(4.0, 0.22, 3.3, MAT.hullGun, 27.6, 5.0, 0, 0, 0, 0, 0.08);
    C(4.1, 0.05, 3.4, MAT.hullLight, 27.6, 5.13, 0, 0, 0, 0, 0.02);
    C(0.7, 0.5, 0.7, MAT.hullDark, 28.9, 5.05, 0.9, 0, 0, 0, 0.08);
    C(0.7, 0.5, 0.7, MAT.hullDark, 27.0, 5.05, -0.9, 0, 0, 0, 0.08);
    rowZ(warmPanes, -0.7, 0.7, 2, 29.5, 4.35, 0.62, 0.28);
    pane(warmPanes, 27.2, 4.35, 1.58, 0, 1.2, 0.34);
    pane(warmPanes, 27.2, 4.35, -1.58, 0, 1.2, 0.34);
    // forecastle rail
    for (let i = 0; i < 4; i++) {
      rodY(0.045, 0.045, 0.55, MAT.steel, 24.8 + i * 1.1, 4.15, 2.6, 4);
      rodY(0.045, 0.045, 0.55, MAT.steel, 24.8 + i * 1.1, 4.15, -2.6, 4);
    }
    rodX(0.045, 0.045, 4.2, MAT.steel, 26.4, 4.4, 2.6, 4);
    rodX(0.045, 0.045, 4.2, MAT.steel, 26.4, 4.4, -2.6, 4);
    // windlass, bollards, davit
    rodZ(0.32, 0.32, 3.3, MAT.copper, 25.1, 3.85, 0, 8);
    ringZ(0.7, 0.11, MAT.steel, 25.1, 3.85, 0.7, 4, 10);
    ringZ(0.7, 0.11, MAT.steel, 25.1, 3.85, -0.7, 4, 10);
    C(1.5, 0.5, 1.0, MAT.hullDark, 25.1, 3.55, 0, 0, 0, 0, 0.08);
    CM(0.5, 0.55, 0.5, MAT.steel, 24.4, 3.85, 2.2, 0, 0, 0, 0.08);
    CM(0.5, 0.55, 0.5, MAT.steel, 24.4, 3.85, -2.2, 0, 0, 0, 0.08);
    CM(0.5, 0.55, 0.5, MAT.steel, 29.8, 3.55, 2.1, 0, 0, 0, 0.08);
    CM(0.5, 0.55, 0.5, MAT.steel, 29.8, 3.55, -2.1, 0, 0, 0, 0.08);
    // forward searchlights
    CM(0.62, 0.6, 0.85, MAT.hullDark, 30.0, 3.7, 1.6, 0, 0, 0, 0.1);
    CM(0.62, 0.6, 0.85, MAT.hullDark, 30.0, 3.7, -1.6, 0, 0, 0, 0.1);
    CM(0.14, 0.36, 0.44, MAT.windowCool, 30.36, 3.7, 1.6, 0, 0, 0, 0.2);
    CM(0.14, 0.36, 0.44, MAT.windowCool, 30.36, 3.7, -1.6, 0, 0, 0, 0.2);
    // bow aerial + thruster
    rodY(0.045, 0.02, 2.0, MAT.steel, 28.9, 4.9, 0, 4);
    ball(MAT.navRed, 28.9, 5.95, 0, 0.1);
    rodX(0.9, 0.7, 1.2, MAT.hullDark, 30.7, 0.9, 0, 10);
    ringX(0.9, 0.1, MAT.copper, 31.28, 0.9, 0, 4, 10);
    ball(MAT.navWhite, 30.45, 2.2, 2.5, 0.12);

    /* ================================================================== *
     *  6. outrigger arms + cargo pods
     * ================================================================== */
    [7.6, -9.4].forEach((ax) => {
      CM(2.8, 1.15, 5.6, MAT.hullGun, ax, 1.35, 7.95, 0, 0, 0, 0.13);
      CM(2.2, 0.55, 4.8, MAT.hullCarbon, ax, 0.55, 8.1, 0, 0, 0, 0.08);
      CM(0.5, 0.5, 3.0, MAT.steel, ax, 1.9, 7.4, 0, 0, 0.62, 0.05);
      CM(0.5, 0.5, 3.0, MAT.steel, ax, 0.75, 8.5, 0, 0, -0.55, 0.05);
      CM(0.5, 2.5, 1.4, MAT.hullLight, ax, 1.4, 5.85, 0, 0, 0, 0.08);
      rodZ(0.12, 0.12, 5.2, MAT.copper, ax + 0.9, 2.05, 7.9, 5);
      rodZ(0.1, 0.1, 5.2, MAT.hullDark, ax - 0.9, 1.9, 7.9, 5);
    });
    // diagonal trusses tying the outriggers back into the hull
    [[5.5, 1], [-10.5, 1], [5.5, -1], [-10.5, -1]].forEach(([x, side]) => {
      const y1 = 3.0, z1 = side * 9.6, y2 = 4.9, z2 = side * 4.2;
      const dy = y2 - y1, dz = z2 - z1;
      const len = Math.hypot(dy, dz);
      const a = Math.atan2(dz, dy);
      put(rodGeo(0.26, 0.26, len, 6), MAT.steel, x, (y1 + y2) / 2, (z1 + z2) / 2, a, 0, 0);
      C(0.9, 0.35, 0.9, MAT.hullGun, x, y1, z1, 0, 0, 0, 0.1);
      C(0.9, 0.45, 0.7, MAT.hullDark, x, y2, z2, 0, 0, 0, 0.08);
      put(rodGeo(0.09, 0.09, len * 0.62, 4), MAT.copper,
        x, y1 + dy * 0.36, z1 + dz * 0.36, a, 0, 0);
    });

    const podLoft = kit.loftHull([
      { x: -18.0, ry: 1.35, rz: 0.95, y: 0.55 },
      { x: -15.5, ry: 2.0, rz: 1.45, y: 0.55 },
      { x: -9.0, ry: 2.3, rz: 1.8, y: 0.6 },
      { x: -2.0, ry: 2.3, rz: 1.8, y: 0.6 },
      { x: 3.0, ry: 2.05, rz: 1.55, y: 0.6 },
      { x: 6.8, ry: 1.3, rz: 0.95, y: 0.65 },
    ], 16);
    putMirror(podLoft, MAT.hullGun, 0, 0, 10.9, 0, 0, 0);
    CM(21.5, 0.34, 1.5, MAT.hullLight, -5.5, 2.82, 10.9, 0, 0, 0, 0.1);
    CM(21.5, 0.3, 1.2, MAT.hullCarbon, -5.5, -1.6, 10.9, 0, 0, 0, 0.08);
    CM(20.0, 0.1, 0.2, MAT.hullPale, -5.0, 3.0, 10.9, 0, 0, 0, 0.03);
    CM(20.0, 0.18, 0.24, MAT.hullPale, -5.0, 2.45, 11.6, 0, 0, 0, 0.03);

    // pod ribs / windows / docking collar
    [-14.0, -8.0, -2.0, 3.0].forEach((rx) => {
      CM(0.5, 4.0, 3.5, MAT.hullCarbon, rx, 0.55, 10.9, 0, 0, 0, 0.08);
    });
    rowX(warmPanes, -13.6, 3.2, 6, 1.05, 12.54, 0.58, 0.38);
    rowX(coolPanes, -13.5, 3.0, 6, 1.72, 12.54, 0.5, 0.18);
    ringZ(1.35, 0.18, MAT.steel, -10.7, 0.4, 12.62, 5, 16);
    ringZ(1.35, 0.09, MAT.copper, -10.7, 0.4, 12.72, 4, 12);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      C(0.3, 0.6, 0.3, MAT.hullDark,
        -10.7 + Math.cos(a) * 1.35, 0.4 + Math.sin(a) * 1.35, 12.66, 0, 0, 0, 0.06);
    }
    // outboard cargo pods
    CM(4.6, 2.2, 1.7, MAT.copper, -4.4, 0.2, 12.75, 0, 0, 0, 0.12);
    CM(4.7, 0.16, 1.76, MAT.hullDark, -4.4, 1.28, 12.75, 0, 0, 0, 0.03);
    CM(4.7, 0.16, 1.76, MAT.hullDark, -4.4, -0.88, 12.75, 0, 0, 0, 0.03);
    CM(4.6, 2.2, 1.7, MAT.hullLight, 2.6, 0.2, 12.75, 0, 0, 0, 0.12);
    CM(4.7, 0.16, 1.76, MAT.hullDark, 2.6, 1.28, 12.75, 0, 0, 0, 0.03);
    // pod tail thruster
    rodX(1.0, 0.8, 1.6, MAT.hullDark, -19.0, 0.6, 10.9, 10);
    ringX(1.0, 0.1, MAT.copper, -19.8, 0.6, 10.9, 4, 10);
    ball(MAT.shipAccent, -19.88, 0.6, 10.9, 0.28, 0.28, 0.2);
    CM(0.8, 0.8, 1.1, MAT.hullDark, 4.8, -0.6, 12.4, 0, 0, 0, 0.08);
    CM(0.24, 0.24, 0.3, MAT.shipAccent, 5.3, -0.6, 12.4, 0, 0, 0, 0.05);

    // pod-top vertical tanks (refinery outrigger feel)
    CM(2.1, 3.4, 2.1, MAT.hullGun, -12.4, 4.55, 10.9, 0, 0, 0, 0.28);
    CM(2.2, 0.2, 2.2, MAT.hullPale, -12.4, 6.32, 10.9, 0, 0, 0, 0.06);
    ringY(1.08, 0.08, MAT.copper, -12.4, 3.4, 10.9, 4, 12);
    ringY(1.08, 0.08, MAT.copper, -12.4, 5.6, 10.9, 4, 12);
    CM(0.5, 0.4, 0.5, MAT.hullDark, -12.4, 6.55, 10.9, 0, 0, 0, 0.06);
    rodZ(0.22, 0.22, 2.6, MAT.copper, -11.2, 2.9, 10.5, 5);
    // one container rack and one radiator fin per pod
    CM(5.0, 1.4, 2.0, MAT.hullGun, -6.4, 3.3, 10.9, 0, 0, 0, 0.1);
    CM(0.26, 1.35, 2.05, MAT.hullDark, -8.7, 3.3, 10.9, 0, 0, 0, 0.04);
    CM(0.26, 1.35, 2.05, MAT.hullDark, -4.1, 3.3, 10.9, 0, 0, 0, 0.04);
    CM(4.6, 1.1, 1.8, MAT.copper, -9.5, 4.55, 10.9, 0, 0, 0, 0.1);
    CM(2.4, 2.6, 0.22, MAT.hullCarbon, 1.6, 4.2, 10.9, 0, 0, 0, 0.05);
    CM(2.4, 0.14, 0.28, MAT.copper, 1.6, 5.5, 10.9, 0, 0, 0, 0.03);
    // pod antennas and docking floods
    CM(0.34, 0.3, 0.34, MAT.hullDark, -16.2, 2.95, 10.9, 0, 0, 0, 0.05);
    rodY(0.035, 0.015, 2.5, MAT.steel, -16.2, 4.3, 10.9, 4);
    rodY(0.035, 0.015, 1.7, MAT.steel, -16.2, 3.9, -10.9, 4);
    ball(MAT.navWhite, -16.2, 5.55, 10.9, 0.08);
    ball(MAT.navRed, -16.2, 4.75, -10.9, 0.08);
    pane(warmPanes, -16.9, 1.1, 11.98, 0, 0.75, 0.5);
    pane(warmPanes, -16.9, 1.1, -11.98, 0, 0.75, 0.5);
    CM(0.4, 0.4, 0.4, MAT.hullDark, -15.0, 2.95, -10.9, 0, 0, 0, 0.05);
    rodY(0.03, 0.012, 1.8, MAT.steel, -15.0, 3.9, -10.9, 4);

    // pod nav lights (port red / starboard green) at the widest point
    ball(MAT.navRed, -14.6, 1.4, -13.0, 0.3);
    ball(MAT.navGreen, -14.6, 1.4, 13.0, 0.3);
    ball(MAT.navWhite, -17.6, 0.6, 10.9, 0.2);
    ball(MAT.navWhite, -17.6, 0.6, -10.9, 0.2);

    /* ================================================================== *
     *  7. stern engine bank
     * ================================================================== */
    C(4.8, 9.0, 17.4, MAT.hullGun, -20.5, 0.3, 0, 0, 0, 0, 0.45);
    C(1.9, 7.8, 15.2, MAT.hullCarbon, -22.5, 0.3, 0, 0, 0, 0, 0.26);
    // transom ribs and hazard marks
    [-3.1, -1.5, 2.2, 3.7].forEach((y) => {
      C(0.45, 0.4, 15.4, MAT.hullGun, -22.85, y, 0, 0, 0, 0, 0.08);
    });
    C(0.32, 8.4, 0.38, MAT.hullPale, -23.05, 0.3, 7.55, 0, 0, 0, 0.06);
    C(0.32, 8.4, 0.38, MAT.hullPale, -23.05, 0.3, -7.55, 0, 0, 0, 0.06);
    C(0.3, 0.7, 14.6, MAT.hullDark, -23.1, 0.3, 0, 0, 0, 0, 0.06);
    C(0.18, 0.5, 2.2, MAT.amberLight, -22.8, 1.2, 3.0, 0, 0, 0, 0.03);
    C(0.18, 0.5, 2.2, MAT.amberLight, -22.8, 1.2, -3.0, 0, 0, 0, 0.03);
    // engine block top machinery
    C(4.2, 0.5, 12.2, MAT.hullCarbon, -20.6, 4.85, 0, 0, 0, 0, 0.1);
    for (let i = 0; i < 4; i++) {
      C(0.28, 0.28, 11.2, MAT.copper, -22.0 + i * 0.9, 5.1, 0, 0, 0, 0, 0.04);
    }
    // aft deck / radiator array
    C(7.0, 1.4, 9.2, MAT.hullGun, -18.8, 4.7, 0, 0, 0, 0, 0.26);
    C(7.0, 0.28, 9.4, MAT.hullGun, -18.8, 5.44, 0, 0, 0, 0, 0.08);
    for (let i = 0; i < 5; i++) {
      const z = -4.2 + i * 2.1;
      C(5.2, 3.1, 0.26, MAT.hullCarbon, -19.4, 7.0, z, 0, 0, 0, 0.05);
      C(5.2, 0.14, 0.32, MAT.copper, -19.4, 8.49, z, 0, 0, 0, 0.02);
      C(0.5, 3.2, 0.32, MAT.steel, -21.9, 7.0, z, 0, 0, 0, 0.03);
    }
    rodZ(0.11, 0.11, 10.8, MAT.copper, -21.7, 6.35, 0, 6);
    // aft deck lockers, tanks, winch
    C(3.0, 1.1, 2.0, MAT.hullDark, -15.7, 5.6, 2.6, 0, 0, 0, 0.1);
    C(3.0, 1.1, 2.0, MAT.hullDark, -15.7, 5.6, -2.6, 0, 0, 0, 0.1);
    rodY(0.28, 0.28, 1.6, MAT.copper, -15.7, 6.75, 2.6, 6);
    rodY(0.28, 0.28, 1.6, MAT.copper, -15.7, 6.75, -2.6, 6);
    rodZ(0.3, 0.3, 2.0, MAT.steel, -16.9, 6.0, 0, 6);
    ringZ(0.55, 0.1, MAT.copper, -16.9, 6.0, 0.5, 4, 10);
    // aft mast
    rodY(0.22, 0.08, 6.6, MAT.steel, -21.2, 8.8, 0, 7);
    rodZ(0.065, 0.065, 3.2, MAT.steel, -21.2, 10.8, 0, 5);
    rodZ(0.05, 0.05, 2.1, MAT.steel, -21.2, 11.7, 0, 5);
    ball(MAT.navRed, -21.2, 12.2, 0, 0.13);
    ball(MAT.navWhite, -21.2, 10.85, 1.55, 0.105);
    ball(MAT.navWhite, -21.2, 10.85, -1.55, 0.105);
    ball(MAT.hullBone, -21.2, 9.8, 0.9, 0.6, 0.14, 0.6);
    ringY(0.6, 0.07, MAT.copper, -21.2, 9.85, 0.9, 4, 10);

    // aft deck railing + work lamps
    for (let i = 0; i <= 4; i++) {
      const z = -4.4 + i * 2.2;
      CM(0.05, 0.6, 0.05, MAT.steel, -15.3, 5.8, z, 0, 0, 0, 0.02);
      CM(0.05, 0.6, 0.05, MAT.steel, -22.2, 5.8, z, 0, 0, 0, 0.02);
    }
    CM(0.05, 0.05, 8.8, MAT.steel, -15.3, 6.05, 0, 0, 0, 0, 0.02);
    CM(0.05, 0.05, 8.8, MAT.steel, -22.2, 6.05, 0, 0, 0, 0, 0.02);
    ball(MAT.windowWarm, -22.5, 4.0, 5.9, 0.28);
    ball(MAT.windowWarm, -22.5, 4.0, -5.9, 0.28);
    rodX(0.16, 0.16, 5.5, MAT.copper, -17.4, 7.8, 4.55, 6);
    rodX(0.16, 0.16, 5.5, MAT.copper, -17.4, 7.8, -4.55, 6);

    // engines: exit plane x = -25
    const nozzles = [-5.6, 0, 5.6];
    const bellGeo = cached('ship.bell', () => {
      const g = new T.CylinderGeometry(2.55, 1.75, 4.7, 24, 1, true);
      g.rotateZ(Math.PI / 2);
      return g;
    });
    const linerGeo = cached('ship.bellLiner', () => {
      const g = new T.CylinderGeometry(2.18, 1.5, 3.8, 20, 1, true);
      g.rotateZ(Math.PI / 2);
      return g;
    });
    // nested plumes with a vertex-colour falloff: bright at the nozzle,
    // fading to nothing at the tip, so there is no hard flat triangle edge
    const plumeParts = [];
    function addPlume(r, oy, oz, tint) {
      const g = new T.ConeGeometry(r, 1, 12, 1, true);
      g.rotateZ(Math.PI / 2);
      const pa = g.attributes.position;
      const ca = new Float32Array(pa.count * 3);
      for (let i = 0; i < pa.count; i++) {
        const t = Math.max(0, Math.min(1, pa.getX(i) + 0.5));
        const f = Math.pow(t, 1.9);
        ca[i * 3] = tint[0] * f;
        ca[i * 3 + 1] = tint[1] * f;
        ca[i * 3 + 2] = tint[2] * f;
      }
      g.setAttribute('color', new T.BufferAttribute(ca, 3));
      plumeParts.push(g, new T.Matrix4().makeTranslation(0, oy, oz));
    }
    addPlume(2.25, 0, 0, [0.3, 0.75, 1.0]);
    addPlume(1.55, 0, 0, [0.55, 0.92, 1.0]);
    addPlume(0.8, 0, 0, [1.0, 1.0, 1.0]);
    [[0.95, 0], [-0.95, 0], [0, 0.9], [0, -0.9]].forEach(([oy, oz]) => {
      addPlume(0.52, oy, oz, [0.45, 0.88, 1.0]);
    });
    const flameGeo = mergeGeos(plumeParts);
    flameGeo.userData.owned = true;
    const flames = [];
    const glows = [];
    const engineAnchors = [];

    nozzles.forEach((z) => {
      const anchor = new T.Object3D();
      anchor.position.set(-25.0, 0.45, z);
      bank.add(anchor);
      engineAnchors.push(anchor);

      put(bellGeo, MAT.hullGun, -22.7, 0.45, z, 0, 0, 0);
      put(linerGeo, MAT.hullCarbon, -22.6, 0.45, z, 0, 0, 0);
      ringX(2.55, 0.22, MAT.copper, -24.85, 0.45, z, 5, 18);
      ringX(2.42, 0.15, MAT.steel, -21.0, 0.45, z, 4, 14);
      // outer cowl, hydraulic actuators and a deep throat
      ringX(2.92, 0.16, MAT.hullGun, -23.85, 0.45, z, 5, 18);
      ringX(2.78, 0.1, MAT.steel, -23.3, 0.45, z, 4, 14);
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094 + 0.5;
        const yy = 0.45 + Math.cos(a) * 2.8;
        const zz = z + Math.sin(a) * 2.8;
        rodX(0.075, 0.075, 1.5, MAT.steel, -23.45, yy, zz, 4);
        C(0.24, 0.24, 0.24, MAT.hullDark, -22.7, yy, zz, 0, 0, 0, 0.04);
        C(0.24, 0.24, 0.24, MAT.hullDark, -24.15, yy, zz, 0, 0, 0, 0.04);
      }
      C(1.25, 1.25, 0.5, MAT.hullCarbon, -24.05, 0.45, z, 0, 0, 0, 0.2);
      ringX(1.62, 0.08, MAT.shipAccent, -23.75, 0.45, z, 4, 12);

      ringX(1.9, 0.09, MAT.shipAccent, -24.4, 0.45, z, 4, 14);
      // exhaust manifolds
      rodX(0.2, 0.2, 3.6, MAT.copper, -21.8, 3.25, z * 0.72, 6);
      C(0.5, 0.5, 0.5, MAT.hullDark, -23.2, 3.25, z * 0.72, 0, 0, 0, 0.06);
      C(0.5, 0.5, 0.5, MAT.hullDark, -20.6, 3.25, z * 0.72, 0, 0, 0, 0.06);

      const fm = new T.MeshBasicMaterial({
        color: 0x6fe8ff, transparent: true, opacity: 0.5, vertexColors: true,
        blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
      });
      fm.userData.owned = true;
      const flame = new T.Mesh(flameGeo, fm);
      flame.position.set(-25.4 - 6, 0.45, z);
      flame.scale.x = 12;
      bank.add(flame);
      flames.push(flame);

      const outer = kit.makeGlowSprite(0x7fe6ff, 15, 0.5);
      outer.position.set(-26.7, 0.5, z);
      bank.add(outer);
      glows.push(outer);
      const core = kit.makeGlowSprite(0xffc98a, 7, 0.5);
      core.position.set(-25.9, 0.5, z);
      bank.add(core);
      glows.push(core);
    });

    // heat shields between bells
    [-2.85, 2.85].forEach((z) => {
      C(4.6, 4.2, 0.24, MAT.hullCarbon, -22.6, 0.7, z, 0, 0, 0, 0.04);
      C(4.6, 0.14, 0.3, MAT.copper, -22.6, 2.75, z, 0, 0, 0, 0.02);
    });
    // stern attitude thruster clusters
    [[8.8, 3.3], [8.8, -2.8]].forEach(([z, y]) => {
      CM(1.2, 1.2, 1.8, MAT.hullDark, -21.2, y, z, 0, 0, 0, 0.12);
      CM(0.3, 0.3, 0.4, MAT.shipAccent, -21.2, y, z + 1.0, 0, 0, 0, 0.06);
      CM(1.0, 0.9, 0.9, MAT.hullGun, -23.0, y - 1.5, 7.5, 0, 0, 0, 0.08);
      CM(0.22, 0.22, 0.26, MAT.shipAccent, -23.4, y - 1.5, 7.5, 0, 0, 0, 0.05);
    });

    /* ================================================================== *
     *  8. deck seams + greeble density
     * ================================================================== */
    [-1.9, 1.9].forEach((z) => seam(-14.5, z, 17.6, z, 5.51, 0.11));
    [-3.35, 3.35].forEach((z) => seam(-14.5, z, 16.5, z, 5.51, 0.09));
    [-10.5, -5.5, 0.5, 6.0, 11.0, 15.5].forEach((x) => seam(x, -3.4, x, 3.4, 5.51, 0.09));
    [-6.5, 0.0, 6.5].forEach((x) => seam(x, -2.6, x, 2.6, 6.95, 0.09));
    [-1.6, 1.6].forEach((z) => seam(-6.5, z, 11.5, z, 6.95, 0.09));
    seam(-22, 5.2, 24, 5.2, 2.4, 0.09);
    seam(-22, -5.2, 24, -5.2, 2.4, 0.09);
    seam(-22.5, 0, -15.5, 0, 5.47, 0.09);
    seam(-16.5, -4.2, -16.5, 4.2, 5.47, 0.09);
    seam(-17.5, 10.1, 6.0, 10.1, 2.34, 0.08);
    seam(-17.5, -10.1, 6.0, -10.1, 2.34, 0.08);

    const rnd = seeded(9137);
    // promenade deck clutter
    for (let i = 0; i < 34; i++) {
      const x = -14.4 + rnd(29.5);
      const side = rnd() < 0.5 ? 1 : -1;
      const z = side * (3.3 + rnd(0.85));
      gree(greeDark, x, 5.55 + rnd(0.12), z, 0.35 + rnd(1.2), 0.12 + rnd(0.35), 0.3 + rnd(0.7), rnd(0.9));
    }
    // stern deck gear
    for (let i = 0; i < 16; i++) {
      const x = -22.3 + rnd(2.6);
      const side = rnd() < 0.5 ? 1 : -1;
      gree(greeDark, x, 5.53 + rnd(0.12), side * (1.2 + rnd(5.4)), 0.4 + rnd(1.0), 0.15 + rnd(0.3), 0.3 + rnd(0.6), rnd(0.8));
    }
    // pod tops
    for (let i = 0; i < 18; i++) {
      const x = -16.5 + rnd(19.0);
      const side = rnd() < 0.5 ? 1 : -1;
      gree(greeDark, x, 3.02 + rnd(0.1), side * (10.2 + rnd(1.1)), 0.3 + rnd(0.8), 0.12 + rnd(0.3), 0.25 + rnd(0.6), rnd(0.7));
    }
    // bridge wing / tower roof
    for (let i = 0; i < 10; i++) {
      const x = 18.6 + rnd(4.2);
      const side = rnd() < 0.5 ? 1 : -1;
      gree(greeDark, x, 7.48 + rnd(0.1), side * (3.2 + rnd(1.8)), 0.25 + rnd(0.7), 0.1 + rnd(0.22), 0.25 + rnd(0.5), rnd(0.8));
    }
    // steel bits and copper junction boxes
    for (let i = 0; i < 14; i++) {
      const x = -13.0 + rnd(8.0);
      const side = rnd() < 0.5 ? 1 : -1;
      gree(greeSteel, x, 5.62, side * (3.5 + rnd(0.5)), 0.2 + rnd(0.4), 0.1 + rnd(0.2), 0.2 + rnd(0.35), rnd(1.2));
    }
    for (let i = 0; i < 16; i++) {
      const x = -14.0 + rnd(28.0);
      const side = rnd() < 0.5 ? 1 : -1;
      gree(greeCopper, x, 5.5, side * (3.35 + rnd(0.4)), 0.2 + rnd(0.25), 0.16, 0.2 + rnd(0.25), rnd(1.0));
    }
    for (let i = 0; i < 10; i++) {
      const x = -15.0 + rnd(20.0);
      const side = rnd() < 0.5 ? 1 : -1;
      gree(greeSteel, x, 3.02, side * (10.5 + rnd(0.8)), 0.22 + rnd(0.4), 0.12 + rnd(0.2), 0.2 + rnd(0.4), rnd(0.9));
    }

    /* ------------------------------------------------------------------ *
     *  flush merged buckets
     * ------------------------------------------------------------------ */
    function mergeGeos(list) {
      let count = 0;
      const entries = [];
      for (let i = 0; i < list.length; i += 2) {
        const src = list[i];
        const g = src.index ? src.toNonIndexed() : src;
        entries.push(g, list[i + 1]);
        count += g.attributes.position.count;
      }
      let hasColor = false;
      for (let i = 0; i < entries.length; i += 2) if (entries[i].attributes.color) hasColor = true;
      const pos = new Float32Array(count * 3);
      const nor = new Float32Array(count * 3);
      const uv = new Float32Array(count * 2);
      const col = hasColor ? new Float32Array(count * 3) : null;
      const v = new T.Vector3();
      const n = new T.Vector3();
      const nm = new T.Matrix3();
      let o = 0;
      for (let i = 0; i < entries.length; i += 2) {
        const g = entries[i];
        const m = entries[i + 1];
        const pa = g.attributes.position;
        const na = g.attributes.normal;
        const ua = g.attributes.uv;
        nm.getNormalMatrix(m);
        for (let k = 0; k < pa.count; k++) {
          v.fromBufferAttribute(pa, k).applyMatrix4(m);
          pos[o * 3] = v.x;
          pos[o * 3 + 1] = v.y;
          pos[o * 3 + 2] = v.z;
          if (na) {
            n.fromBufferAttribute(na, k).applyMatrix3(nm).normalize();
            nor[o * 3] = n.x;
            nor[o * 3 + 1] = n.y;
            nor[o * 3 + 2] = n.z;
          } else {
            nor[o * 3 + 1] = 1;
          }
          if (ua) {
            uv[o * 2] = ua.getX(k);
            uv[o * 2 + 1] = ua.getY(k);
          }
          if (col) {
            const ca = g.attributes.color;
            col[o * 3] = ca ? ca.getX(k) : 1;
            col[o * 3 + 1] = ca ? ca.getY(k) : 1;
            col[o * 3 + 2] = ca ? ca.getZ(k) : 1;
          }
          o++;
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      if (col) geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      return geo;
    }

    function mergeBucket(list) {
      const geo = mergeGeos(list);
      geo.userData.owned = true;
      return geo;
    }

    buckets.forEach((list, mat) => {
      bank.add(new T.Mesh(mergeBucket(list), mat));
    });

    function buildInstanced(geo, mat, mats) {
      if (!mats.length) return;
      const im = new T.InstancedMesh(geo, mat, mats.length);
      for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false;
      bank.add(im);
    }
    const paneGeo = cached('ship.panebox', () => new T.BoxGeometry(1, 1, 1));
    const greeGeo = cached('ship.greebox', () => kit.chamferBoxGeo(1, 1, 1, 0.18));
    buildInstanced(paneGeo, MAT.windowWarm, warmPanes);
    buildInstanced(paneGeo, MAT.windowCool, coolPanes);
    buildInstanced(greeGeo, MAT.hullDark, greeDark);
    buildInstanced(greeGeo, MAT.steel, greeSteel);
    buildInstanced(greeGeo, MAT.copper, greeCopper);

    // lamps, beacons, hangar and engine atmosphere
    const navRedGlow = kit.makeGlowSprite(0xff6a7e, 3.2, 0.5);
    navRedGlow.position.set(-14.6, 1.4, -13.0);
    bank.add(navRedGlow);
    const navGreenGlow = kit.makeGlowSprite(0x7dffba, 3.2, 0.5);
    navGreenGlow.position.set(-14.6, 1.4, 13.0);
    bank.add(navGreenGlow);
    const mastGlow = kit.makeGlowSprite(0xff7a8e, 2.8, 0.55);
    mastGlow.position.set(21.3, 14.48, 0);
    bank.add(mastGlow);
    const hangarGlow = kit.makeGlowSprite(0xffb06a, 15, 0.28);
    hangarGlow.position.set(2.0, -5.2, 0);
    bank.add(hangarGlow);

    const glowCore = kit.makeGlowSprite(0x7fe6ff, 58, 0.015);
    root.add(glowCore);

    root.userData.ship = {
      bank,
      flames,
      glows,
      engineAnchors,
      accentMat: MAT.shipAccent,
      canopy: null,
      glowCore,
    };
    return root;
  };
})();
