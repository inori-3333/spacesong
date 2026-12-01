/* models/structures.js — 轨道空间站 / 信标 / 星门
 * 「深空工业挽歌」：巨大、沉默、被使用了几十年的机器。
 * 契约见 models/README.md。
 *
 * 做法：所有大件都由大量小零件「烘焙合并」成极少的 draw call ——
 * 每个材质一个 Mesh；会转动的部件单独一组。
 */
(function () {
  'use strict';
  const SS = window.SpacesongModels || (window.SpacesongModels = {});
  const TAU = Math.PI * 2;

  /* ------------------------------------------------------------------ *
   *  几何合并：把几千个三角面的零件压进一个 BufferGeometry
   * ------------------------------------------------------------------ */
  function mergeParts(T, list) {
    const prepared = [];
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      const src = list[i];
      if (!src || !src.attributes || !src.attributes.position) continue;
      const cloned = !!src.index;
      const g = cloned ? src.toNonIndexed() : src;
      prepared.push({ g, cloned });
      total += g.attributes.position.count;
    }
    if (!total) return null;
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const uvs = new Float32Array(total * 2);
    let fo = 0, uo = 0;
    for (let i = 0; i < prepared.length; i++) {
      const g = prepared[i].g;
      const n = g.attributes.position.count;
      const pa = g.attributes.position.array;
      for (let k = 0; k < n * 3; k++) pos[fo + k] = pa[k];
      const na = g.attributes.normal ? g.attributes.normal.array : null;
      if (na) for (let k = 0; k < n * 3; k++) nor[fo + k] = na[k];
      const ua = g.attributes.uv ? g.attributes.uv.array : null;
      if (ua) for (let k = 0; k < n * 2; k++) uvs[uo + k] = ua[k];
      fo += n * 3;
      uo += n * 2;
      if (prepared[i].cloned) g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  }

  /* ------------------------------------------------------------------ *
   *  建造器：所有几何先进桶，最后按材质合并
   * ------------------------------------------------------------------ */
  function makeBuilder(kit) {
    const T = kit.T;
    const bins = new Map();
    const _m4 = new T.Matrix4();
    const _q = new T.Quaternion();
    const _e = new T.Euler();
    const _v = new T.Vector3();
    const _s = new T.Vector3();
    const _d = new T.Vector3();
    const _up = new T.Vector3(0, 1, 0);
    const _ax = new T.Vector3(1, 0, 0);
    const unit = kit.cached('ss:unit', () => new T.BoxGeometry(1, 1, 1));

    function push(mat, geo) {
      let arr = bins.get(mat);
      if (!arr) { arr = []; bins.set(mat, arr); }
      arr.push(geo);
    }
    function pushM(mat, geo, m) {
      const g = geo.clone();
      g.applyMatrix4(m);
      push(mat, g);
    }
    function take(mat, geo, x, y, z, rx, ry, rz, sx, sy, sz) {
      _e.set(rx || 0, ry || 0, rz || 0, 'XYZ');
      _q.setFromEuler(_e);
      _m4.compose(
        _v.set(x || 0, y || 0, z || 0),
        _q,
        _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz)
      );
      pushM(mat, geo, _m4);
    }

    /* 单位盒缩放 —— 便宜的小零件主力 */
    function box(mat, w, h, d, x, y, z, rx, ry, rz) {
      take(mat, unit, x, y, z, rx, ry, rz, w, h, d);
    }
    /* 倒角块 —— 大装甲、近景转折面 */
    function cbox(mat, w, h, d, r, x, y, z, rx, ry, rz) {
      take(mat, kit.chamferBoxGeo(w, h, d, r), x, y, z, rx, ry, rz);
    }
    function cyl(mat, r0, r1, h, seg, x, y, z, rx, ry, rz) {
      const g = kit.cached('ss:cy:' + r0 + ':' + r1 + ':' + h + ':' + seg,
        () => new T.CylinderGeometry(r0, r1, h, seg));
      take(mat, g, x, y, z, rx, ry, rz);
    }
    /* 任意轴向的圆柱（管线、铰链） */
    function cylA(mat, r0, r1, len, seg, x, y, z, dx, dy, dz) {
      const g = kit.cached('ss:cy:' + r0 + ':' + r1 + ':' + len + ':' + seg,
        () => new T.CylinderGeometry(r0, r1, len, seg));
      _d.set(dx, dy, dz).normalize();
      _q.setFromUnitVectors(_up, _d);
      _m4.compose(_v.set(x, y, z), _q, _s.set(1, 1, 1));
      pushM(mat, g, _m4);
    }
    function torus(mat, R, tube, seg, x, y, z, rx, ry, rz) {
      const g = kit.cached('ss:to:' + R + ':' + tube + ':' + seg,
        () => new T.TorusGeometry(R, tube, 6, seg));
      take(mat, g, x, y, z, rx == null ? Math.PI / 2 : rx, ry || 0, rz || 0);
    }
    function ringH(mat, R, tube, y, seg) {
      torus(mat, R, tube, seg, 0, y, 0, Math.PI / 2, 0, 0);
    }
    function sphere(mat, r, x, y, z, sx, sy, sz) {
      const g = kit.cached('ss:sp:' + r, () => new T.SphereGeometry(r, 10, 8));
      take(mat, g, x, y, z, 0, 0, 0, sx, sy, sz);
    }
    /* 空间两点之间的方梁 */
    function strut(mat, p0, p1, w, h) {
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dy, dz) || 0.001;
      _d.set(dx / len, dy / len, dz / len);
      _q.setFromUnitVectors(_ax, _d);
      _m4.compose(
        _v.set((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2),
        _q,
        _s.set(len, h == null ? w : h, w)
      );
      pushM(mat, unit, _m4);
    }
    /* 带倾斜法线的板：X 方向 = ax，Y 方向（法线）由 up 提示正交化 */
    function boxBasis(mat, w, h, d, px, py, pz, axx, axy, axz, ux, uy, uz) {
      const X = new T.Vector3(axx, axy, axz).normalize();
      const U = new T.Vector3(ux, uy, uz);
      U.addScaledVector(X, -X.dot(U));
      if (U.lengthSq() < 1e-6) U.set(0, 1, 0);
      U.normalize();
      const Z = new T.Vector3().crossVectors(X, U).normalize();
      const m = new T.Matrix4().makeBasis(X, U, Z);
      m.scale(new T.Vector3(w, h, d));
      m.setPosition(px, py, pz);
      pushM(mat, unit, m);
    }
    /* 下垂的缆索 */
    function cable(mat, p0, p1, sag, segs, w) {
      let prev = p0;
      for (let i = 1; i <= segs; i++) {
        const k = i / segs;
        const x = p0[0] + (p1[0] - p0[0]) * k;
        const y = p0[1] + (p1[1] - p0[1]) * k - Math.sin(k * Math.PI) * sag;
        const z = p0[2] + (p1[2] - p0[2]) * k;
        strut(mat, prev, [x, y, z], w == null ? 0.09 : w);
        prev = [x, y, z];
      }
    }
    function flush(parent) {
      const meshes = [];
      bins.forEach((list, mat) => {
        const geo = mergeParts(T, list);
        if (!geo) return;
        geo.userData.owned = true;
        const mesh = new T.Mesh(geo, mat);
        meshes.push(mesh);
        if (parent) parent.add(mesh);
      });
      bins.clear();
      return meshes;
    }

    return {
      box, cbox, cyl, cylA, torus, ringH, sphere, strut, boxBasis, cable, take, pushM, flush,
    };
  }

  const outP = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

  /* ================================================================== *
   *  轨道空间站 RELAY-9
   * ================================================================== */
  SS.station = function (kit, s) {
    const T = kit.T, MAT = kit.MAT;
    const g = new T.Group();
    const ringG = new T.Group();
    g.add(ringG);

    const B = makeBuilder(kit);   // 静止核心
    const R = makeBuilder(kit);   // 外环（自转）

    const RING = 80;      // 外环半径
    const RY = 6.2;       // 甲板高度

    /* ---------------- 龙骨 / 尾部 ---------------- */
    B.cyl(MAT.hullGun, 6.4, 10.8, 11, 18, 0, -5.4, 0);
    B.cbox(MAT.hullDark, 16, 2.6, 16, 0.9, 0, -0.9, 0);
    B.cyl(MAT.hullCarbon, 4.6, 7.0, 3.2, 12, 0, -12, 0);
    B.cbox(MAT.hullGun, 9.5, 1.6, 9.5, 0.5, 0, -13.4, 0);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      const cx = Math.cos(a) * 5.4, cz = Math.sin(a) * 5.4;
      B.cyl(MAT.hullCarbon, 1.0, 2.2, 3.0, 10, cx, -15, cz);
      B.torus(MAT.copper, 1.6, 0.2, 10, cx, -16.2, cz, Math.PI / 2, 0, 0);
      // 尾部姿态喷口
      B.cyl(MAT.steel, 0.5, 0.5, 1.6, 6, Math.cos(a) * 9.5, -6.5, Math.sin(a) * 9.5, 0, Math.PI / 2 - a, 0);
    }
    // 龙骨上的管线束
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 + 0.4;
      B.cylA(MAT.copper, 0.28, 0.28, 12, 6,
        Math.cos(a) * 8.6, -6, Math.sin(a) * 8.6,
        Math.cos(a) * 0.25, -1, Math.sin(a) * 0.25);
    }

    /* ---------------- 居住鼓 A ---------------- */
    B.cyl(MAT.hull, 24.4, 23.5, 18, 40, 0, 8.8, 0);
    B.cyl(MAT.hullDark, 25.1, 25.1, 2.8, 40, 0, 0.6, 0);
    B.cyl(MAT.hullGun, 24.2, 24.2, 2.6, 40, 0, 17.2, 0);
    B.ringH(MAT.steel, 22.4, 0.45, 3.0, 64);
    B.ringH(MAT.copper, 24.8, 0.3, 12.4, 64);
    // 成排窗光（暖 / 冷 / 深）—— 每环 24 扇，三段不同色温
    for (let row = 0; row < 3; row++) {
      const wm = row === 0 ? MAT.windowWarm : (row === 1 ? MAT.windowCool : MAT.windowDeep);
      const y = [4.2, 8.8, 13.4][row];
      const rr = row === 0 ? 24.35 : (row === 1 ? 24.1 : 23.85);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU + (row % 2 ? 0.131 : 0);
        B.box(wm, 0.8, 1.6, 2.6, Math.cos(a) * rr, y, Math.sin(a) * rr, 0, -a, 0);
        if (i % 2 === 0) {
          // 窗框
          B.box(MAT.hullCarbon, 0.5, 2.1, 3.1, Math.cos(a) * rr, y, Math.sin(a) * rr, 0, -a, 0);
        }
      }
    }
    // 竖向加强肋
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      B.box(MAT.hullLight, 1.3, 17.4, 2.9, Math.cos(a) * 24.2, 8.8, Math.sin(a) * 24.2, 0, -a, 0);
      B.box(MAT.hullCarbon, 1.6, 1.4, 3.4, Math.cos(a) * 24.2, 17.4, Math.sin(a) * 24.2, 0, -a, 0);
    }
    // 上下装甲腰带（打破圆柱的单调）
    for (const by of [2.4, 16.2]) {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        B.cbox(i % 3 === 0 ? MAT.hullLight : MAT.hullGun, 2.2, 2.0, 5.2, 0.3,
          Math.cos(a) * 25.0, by, Math.sin(a) * 25.0, 0, -a, 0);
      }
    }
    // 鼓身外挂设备槽
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.15;
      const ca = Math.cos(a), sa = Math.sin(a);
      B.box(MAT.hullDark, 2.6, 2.2, 1.8, ca * 25.3, 7.0, sa * 25.3, 0, -a, 0);
      B.box(MAT.copper, 0.35, 0.35, 1.4, ca * 25.7, 7.6, sa * 25.7, 0, -a, 0);
      if (i % 3 === 0) B.box(MAT.amberLight, 0.3, 0.3, 1.2, ca * 25.6, 6.0, sa * 25.6, 0, -a, 0);
    }

    // 气闸（4 个）+ 对接环
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      B.cbox(MAT.hullLight, 3.8, 5.4, 4.6, 0.45, cx * 26.2, 8.6, cz * 26.2, 0, -a, 0);
      B.cylA(MAT.hullGun, 2.1, 2.1, 1.6, 14, cx * 28.6, 8.6, cz * 28.6, cx, 0, cz);
      B.cylA(MAT.glass, 1.7, 1.7, 0.5, 14, cx * 29.5, 8.6, cz * 29.5, cx, 0, cz);
      B.box(MAT.amberLight, 0.4, 0.35, 3.0, cx * 28.9, 11.4, cz * 28.9, 0, -a, 0);
      // 气闸踏板
      B.box(MAT.hullDark, 2.6, 0.3, 3.2, cx * 28.2, 5.9, cz * 28.2, 0, -a, 0);
    }
    // 鼓顶的小型设备层
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.1;
      B.box(MAT.hullGun, 2.2, 1.1, 1.8, Math.cos(a) * 21.2, 18.9, Math.sin(a) * 21.2, 0, -a, 0);
      if (i % 3 === 0) B.cyl(MAT.copper, 0.35, 0.35, 1.6, 6, Math.cos(a) * 19.4, 19.6, Math.sin(a) * 19.4);
    }

    /* ---------------- 颈部 A ---------------- */
    B.cyl(MAT.hullGun, 10.6, 12.2, 6, 16, 0, 21.4, 0);
    B.ringH(MAT.steel, 10.9, 0.5, 22.6, 40);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5;
      B.strut(MAT.hullDark, outP(a, 12.6, 18.4), outP(a, 9.4, 24.2), 0.55);
      B.cylA(MAT.copper, 0.3, 0.3, 5.4, 6, Math.cos(a) * 11.4, 21.2, Math.sin(a) * 11.4, 0, 1, 0);
    }

    /* ---------------- 居住鼓 B ---------------- */
    B.cyl(MAT.hull, 17.6, 16.8, 11, 32, 0, 29.6, 0);
    B.cyl(MAT.hullDark, 18.1, 18.1, 1.8, 32, 0, 24.9, 0);
    B.cyl(MAT.hullGun, 17.6, 17.6, 1.8, 32, 0, 34.3, 0);
    for (let row = 0; row < 2; row++) {
      const wm = row === 0 ? MAT.windowCool : MAT.windowWarm;
      const y = [27.0, 32.0][row];
      const rr = row === 0 ? 17.55 : 17.25;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + 0.1;
        B.box(wm, 0.7, 1.4, 2.5, Math.cos(a) * rr, y, Math.sin(a) * rr, 0, -a, 0);
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.7;
      B.box(MAT.hullPale, 1.1, 10.4, 2.2, Math.cos(a) * 17.5, 29.6, Math.sin(a) * 17.5, 0, -a, 0);
    }
    // 散热鳍（4 片，向外的薄板）
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4 + 0.52;
      const cx = Math.cos(a), cz = Math.sin(a);
      B.boxBasis(MAT.hullGun, 11.5, 0.45, 7.8, cx * 25.0, 27.2, cz * 25.0, cx, 0, cz, 0, 1, 0);
      B.boxBasis(MAT.hullCarbon, 10.4, 0.6, 0.6, cx * 25.0, 27.2, cz * 25.0, cx, 0, cz, 0, 1, 0);
      for (let k = 0; k < 4; k++) {
        B.boxBasis(MAT.hullDark, 10.0, 0.7, 0.3, cx * 25.0, 27.2, cz * 25.0, cx, 0, cz, 0, 1, 0);
      }
      B.cylA(MAT.copper, 0.4, 0.4, 6.2, 6, cx * 19.0, 27.2, cz * 19.0, cx, 0, cz);
    }

    /* ---------------- 颈部 B / 指挥鼓 C ---------------- */
    B.cyl(MAT.hullDark, 7.4, 8.2, 5.2, 12, 0, 37.6, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      B.box(MAT.steel, 0.7, 5.4, 0.7, Math.cos(a) * 8.4, 37.6, Math.sin(a) * 8.4);
    }
    B.cyl(MAT.hull, 13.2, 12.4, 12, 32, 0, 45.8, 0);
    B.cyl(MAT.hullDark, 13.5, 13.5, 1.6, 32, 0, 40.2, 0);
    B.cyl(MAT.glass, 12.5, 12.5, 3.6, 32, 0, 45.8, 0);
    B.ringH(MAT.hullGun, 13.0, 0.7, 42.4, 48);
    B.ringH(MAT.hullGun, 12.7, 0.7, 49.2, 48);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      B.box(MAT.hullGun, 0.55, 3.8, 0.9, Math.cos(a) * 12.6, 45.8, Math.sin(a) * 12.6, 0, -a, 0);
    }
    // 指挥层遮阳檐
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      B.boxBasis(MAT.hullGun, 5.2, 0.35, 2.4, Math.cos(a) * 14.4, 51.6, Math.sin(a) * 14.4, Math.cos(a), 0, Math.sin(a), 0, 1, 0);
    }

    /* ---------------- 顶部：装甲盖 / 雷达 / 桅杆 ---------------- */
    B.cyl(MAT.hullGun, 13.8, 12.6, 2.6, 32, 0, 52.6, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      B.cbox(MAT.hullLight, 4.6, 1.2, 3.0, 0.25, Math.cos(a) * 10.6, 54.2, Math.sin(a) * 10.6, 0, -a, 0.06);
    }
    B.cyl(MAT.hullDark, 9.4, 8.8, 2.2, 16, 0, 55.6, 0);
    // 雷达碟（浅碟）
    B.cyl(MAT.ceramic, 3.8, 0.8, 1.7, 18, -6.4, 58.6, 2.6, 0.34, 0, 0.18);
    B.cyl(MAT.steel, 0.5, 0.5, 2.4, 6, -6.4, 57.2, 2.6);
    B.cyl(MAT.ceramic, 2.2, 0.5, 1.1, 14, 6.2, 58.2, -3.4, -0.3, 0, -0.2);
    B.cyl(MAT.steel, 0.35, 0.35, 2.0, 6, 6.2, 57.2, -3.4);
    // 全向天线
    B.cyl(MAT.steel, 0.24, 0.12, 7.4, 6, 3.4, 59.4, 4.6);
    B.sphere(MAT.cyanLight, 0.42, 3.4, 63.2, 4.6);
    B.cyl(MAT.steel, 0.2, 0.1, 5.2, 6, -2.6, 58.4, -5.6);
    // 顶部 RCS
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.9;
      B.cbox(MAT.hullCarbon, 3.2, 1.8, 3.2, 0.3, Math.cos(a) * 9.6, 56.4, Math.sin(a) * 9.6, 0, -a, 0);
      B.cyl(MAT.steel, 0.32, 0.32, 1.4, 6, Math.cos(a) * 11.4, 56.4, Math.sin(a) * 11.4, 0, Math.PI / 2 - a, 0);
    }

    /* ---------------- 桅杆 ---------------- */
    B.cyl(MAT.hullGun, 1.9, 1.5, 3.4, 10, 0, 57.8, 0);
    B.cyl(MAT.steel, 1.35, 0.45, 40, 8, 0, 79.5, 0);
    for (const yy of [64.5, 74.5, 84.5]) {
      B.ringH(MAT.hullGun, 3.6, 0.32, yy, 20);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.4;
        B.box(MAT.hullDark, 0.5, 0.6, 3.2, Math.cos(a) * 1.9, yy, Math.sin(a) * 1.9, 0, -a, 0);
        B.sphere(MAT.navWhite, 0.28, Math.cos(a) * 3.5, yy + 0.35, Math.sin(a) * 3.5);
      }
    }
    // 桅杆拉索
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.3;
      B.cable(MAT.copper, outP(a, 11.4, 57.4), outP(a, 0.9, 90.5), 0.5, 4, 0.075);
      B.strut(MAT.hullDark, outP(a, 10.8, 57.2), outP(a, 0.8, 90.6), 0.16);
    }
    // 桅杆横桁
    B.box(MAT.hullGun, 9.5, 0.5, 0.5, 0, 88.4, 0, 0, 0, 0.06);
    B.box(MAT.hullGun, 7.2, 0.4, 0.4, 0, 92.6, 0, 0, 0, -0.05);
    B.cyl(MAT.steel, 0.6, 0.5, 3.2, 8, 0, 99.2, 0);
    // 顶部设备平台 + 天线簇
    B.cyl(MAT.hullGun, 3.2, 3.6, 1.2, 8, 0, 95.4, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.6;
      B.box(MAT.hullCarbon, 1.8, 1.4, 1.2, Math.cos(a) * 2.4, 96.5, Math.sin(a) * 2.4, 0, -a, 0);
      B.cyl(MAT.steel, 0.18, 0.1, 3.4, 5, Math.cos(a) * 2.9, 98.4, Math.sin(a) * 2.9);
      B.sphere(MAT.navWhite, 0.26, Math.cos(a) * 2.9, 100.2, Math.sin(a) * 2.9);
      B.strut(MAT.hullDark, [Math.cos(a) * 3.0, 95.9, Math.sin(a) * 3.0], [Math.cos(a) * 0.7, 99.4, Math.sin(a) * 0.7], 0.16);
    }
    B.cyl(MAT.ceramic, 2.0, 0.4, 1.0, 12, 2.6, 97.2, -1.6, 0.5, 0, 0.3);
    // 顶端航标（外层会替换材质）
    const mastTip = new T.Mesh(kit.cached('ss:tip', () => new T.SphereGeometry(1.45, 10, 8)), MAT.roseLight);
    mastTip.position.set(0, 101.4, 0);
    g.add(mastTip);
    B.cyl(MAT.hullDark, 0.9, 0.5, 1.4, 6, 0, 100.4, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      B.strut(MAT.steel, outP(a, 0.7, 99.9), outP(a, 1.6, 101.2), 0.16);
    }

    /* ---------------- 太阳能翼：4 组 ---------------- */
    const YS = 33.6;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;   // 水平切向
      // 支撑桁架（三根弦 + 斜撑）
      for (const off of [-2.0, 0, 2.0]) {
        B.box(MAT.hullGun, 40, 0.7, 0.7, ca * 33 + tx * off, YS + 2.0, sa * 33 + tz * off, 0, -a, 0);
        B.box(MAT.hullGun, 40, 0.7, 0.7, ca * 33 + tx * off, YS - 2.0, sa * 33 + tz * off, 0, -a, 0);
      }
      for (let k = 0; k < 9; k++) {
        const r0 = 14 + k * 4.6;
        const r1 = r0 + 4.6;
        B.box(MAT.hullDark, 0.5, 4.4, 0.5, ca * r0 + tx * 2.0, YS, sa * r0 + tz * 2.0);
        B.box(MAT.hullDark, 0.5, 4.4, 0.5, ca * r0 - tx * 2.0, YS, sa * r0 - tz * 2.0);
        if (k % 2 === 0) {
          B.strut(MAT.hullDark, [ca * r0 + tx * 2.0, YS - 2.0, sa * r0 + tz * 2.0], [ca * r1 + tx * 2.0, YS + 2.0, sa * r1 + tz * 2.0], 0.34);
        } else {
          B.strut(MAT.hullDark, [ca * r0 - tx * 2.0, YS + 2.0, sa * r0 - tz * 2.0], [ca * r1 - tx * 2.0, YS - 2.0, sa * r1 - tz * 2.0], 0.34);
        }
        if (k % 2 === 0) B.cylA(MAT.copper, 0.28, 0.28, 5.8, 6, ca * (r0 + 2.3), YS - 2.5, sa * (r0 + 2.3), ca, 0, sa);
      }
      // 铰链
      B.cylA(MAT.hullGun, 2.7, 2.7, 7.4, 14, ca * 54.2, YS, sa * 54.2, tx, 0, tz);
      B.cylA(MAT.copper, 1.1, 1.1, 8.2, 10, ca * 54.2, YS, sa * 54.2, tx, 0, tz);
      B.box(MAT.hullDark, 2.4, 4.0, 4.6, ca * 50.0, YS, sa * 50.0, 0, -a, 0);
      // 两块太阳能板（带边框与横肋，略向上倾斜）
      const tilt = 0.38;
      const panel = (r0, r1, halfW) => {
        const rc = (r0 + r1) / 2;
        const nx = ca * tilt, nz = sa * tilt;
        B.boxBasis(MAT.solar, halfW * 2, 0.42, r1 - r0, ca * rc, YS, sa * rc, tx, 0, tz, nx, 1, nz);
        // 长边边框
        for (const sgn of [-1, 1]) {
          B.boxBasis(MAT.hullGun, 1.5, 1.2, r1 - r0 + 0.5,
            ca * rc + tx * (halfW * sgn), YS + 0.3, sa * rc + tz * (halfW * sgn), tx, 0, tz, nx, 1, nz);
        }
        // 端框
        for (const rr of [r0, r1]) {
          B.boxBasis(MAT.hullGun, halfW * 2 + 0.7, 1.2, 1.3, ca * rr, YS + 0.3, sa * rr, tx, 0, tz, nx, 1, nz);
        }
        // 横肋
        for (let k = 1; k <= 4; k++) {
          const rr = r0 + (r1 - r0) * (k / 5);
          B.boxBasis(MAT.hullDark, halfW * 2, 0.7, 0.32, ca * rr, YS + 0.34, sa * rr, tx, 0, tz, nx, 1, nz);
        }
        // 板下纵梁
        B.boxBasis(MAT.hullCarbon, 2.0, 1.2, r1 - r0, ca * rc, YS - 0.8, sa * rc, tx, 0, tz, 0, 1, 0);
        // 端头姿态喷口 / 航标
        B.box(MAT.hullCarbon, 1.6, 1.0, 1.6, ca * (r1 - 1.0), YS - 0.9, sa * (r1 - 1.0), 0, -a, 0);
      };
      panel(55.0, 76.0, 12.0);
      panel(78.0, 98.5, 10.4);
      // 端头航标
      B.sphere(MAT.navWhite, 0.5, ca * 99.4, YS + 0.6, sa * 99.4);
      B.sphere(MAT.navRed, 0.34, ca * 99.4, YS - 0.9, sa * 99.4);
      // 桁架末端的汇流盒
      B.cbox(MAT.hullGun, 2.6, 2.2, 3.0, 0.3, ca * 52.4, YS - 1.6, sa * 52.4, 0, -a, 0);
      B.cylA(MAT.copper, 0.5, 0.5, 3.4, 6, ca * 52.4, YS + 0.8, sa * 52.4, ca, 0, sa);
    }

    /* ---------------- 对接臂 + 停泊的小船 ---------------- */
    for (let i = 0; i < 2; i++) {
      const a = 0.42 + i * Math.PI + 0.5;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;
      const Y = 13.6;
      // 对接臂桁架
      B.box(MAT.hullGun, 11.5, 2.4, 2.2, ca * 29.5, Y, sa * 29.5, 0, -a, 0);
      B.box(MAT.hullDark, 11.5, 0.5, 0.5, ca * 29.5 + tx * 1.3, Y + 1.6, sa * 29.5 + tz * 1.3, 0, -a, 0);
      B.box(MAT.hullDark, 11.5, 0.5, 0.5, ca * 29.5 - tx * 1.3, Y + 1.6, sa * 29.5 - tz * 1.3, 0, -a, 0);
      B.cylA(MAT.steel, 1.5, 1.5, 2.4, 12, ca * 35.6, Y, sa * 35.6, ca, 0, sa);
      B.cylA(MAT.copper, 0.8, 0.8, 3.0, 10, ca * 36.2, Y, sa * 36.2, ca, 0, sa);
      B.box(MAT.hullPale, 2.0, 2.8, 3.2, ca * 24.6, Y + 0.2, sa * 24.6, 0, -a, 0);
      // 停泊飞船：机头朝外，长约 11
      const sx = ca * 38.6, sz = sa * 38.6;
      const yaw = -a + Math.PI / 2; // 沿切向停泊
      const ox = tx, oz = tz;
      B.cbox(MAT.hullGun, 8.6, 2.2, 3.0, 0.4, sx, Y + 0.4, sz, 0, yaw, 0);
      B.cbox(MAT.hullBone, 3.4, 1.4, 2.4, 0.3, sx + ox * 4.6, Y + 0.5, sz + oz * 4.6, 0, yaw, 0);
      B.box(MAT.hullCarbon, 2.2, 0.5, 3.6, sx - ox * 3.4, Y + 0.2, sz - oz * 3.4, 0, yaw, 0);
      B.box(MAT.accent, 0.6, 0.35, 1.6, sx - ox * 4.4, Y + 0.55, sz - oz * 4.4, 0, yaw, 0);
      B.box(MAT.hullDark, 1.2, 0.35, 0.9, sx + ox * 1.2, Y - 0.5, sz + oz * 1.2, 0, yaw, 0);
      B.sphere(MAT.navRed, 0.22, sx + ox * 2.4, Y + 0.9, sz + oz * 2.4);
      B.sphere(MAT.navGreen, 0.22, sx - ox * 2.0, Y + 0.9, sz - oz * 2.0);
      // 碰撞警示灯
      B.sphere(MAT.amberLight, 0.32, ca * 34.8, Y + 1.9, sa * 34.8);
    }

    /* ---------------- 货运吊舱 ---------------- */
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.9;
      const ca = Math.cos(a), sa = Math.sin(a);
      B.cbox(MAT.hullLight, 7.2, 5.2, 5.6, 0.5, ca * 13.4, -6.4, sa * 13.4, 0, -a, 0.05);
      B.box(MAT.hullCarbon, 7.6, 0.7, 6.0, ca * 13.4, -9.1, sa * 13.4, 0, -a, 0);
      B.box(MAT.copper, 7.4, 0.4, 0.5, ca * 13.4, -3.8, sa * 13.4, 0, -a, 0);
      B.strut(MAT.hullGun, outP(a, 9.4, -2.6), outP(a, 12.4, -4.2), 0.5);
      B.strut(MAT.hullGun, outP(a, 9.4, -2.6), outP(a, 12.4, -8.4), 0.5);
      B.box(MAT.amberLight, 0.35, 0.3, 3.4, ca * 13.4, -3.5, sa * 13.4, 0, -a, 0);
    }

    /* ---------------- 固定轴承环（外环与核心的接缝） ---------------- */
    B.ringH(MAT.hullDark, 25.2, 0.7, 3.2, 64);
    B.ringH(MAT.steel, 25.6, 0.4, 9.2, 64);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      B.box(MAT.hullGun, 1.2, 0.5, 1.0, Math.cos(a) * 25.4, 6.2, Math.sin(a) * 25.4, 0, -a, 0);
    }

    /* ================= 会转动的外环 ================= */
    // 轴承套（辐条从这里出发）
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      R.cbox(MAT.hullGun, 1.6, 5.2, 5.6, 0.3, Math.cos(a) * 26.6, 6.4, Math.sin(a) * 26.6, 0, -a, 0);
      R.box(MAT.hullDark, 0.5, 1.0, 4.2, Math.cos(a) * 27.3, 8.4, Math.sin(a) * 27.3, 0, -a, 0);
    }
    R.ringH(MAT.steel, 27.0, 0.5, 3.6, 64);
    R.ringH(MAT.steel, 27.0, 0.5, 9.2, 64);

    // 4 条辐条桁架
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;
      const r0 = 27.2, r1 = 73.4, ym = 4.9;
      const len = r1 - r0, rc = (r0 + r1) / 2;
      // 4 根弦
      for (const oy of [-1.9, 1.9]) {
        for (const ot of [-1.5, 1.5]) {
          R.box(MAT.hullGun, len, 0.6, 0.6, ca * rc + tx * ot, ym + oy, sa * rc + tz * ot, 0, -a, 0);
        }
      }
      // 竖杆与斜撑
      for (let k = 0; k <= 9; k++) {
        const rr = r0 + (len) * (k / 9);
        const px = ca * rr, pz = sa * rr;
        R.box(MAT.hullDark, 0.45, 3.8, 0.45, px + tx * 1.5, ym, pz + tz * 1.5);
        R.box(MAT.hullDark, 0.45, 3.8, 0.45, px - tx * 1.5, ym, pz - tz * 1.5);
        R.box(MAT.hullDark, 0.4, 0.4, 3.1, px, ym + 1.9, pz);
        R.box(MAT.hullDark, 0.4, 0.4, 3.1, px, ym - 1.9, pz);
        if (k < 9) {
          const rr2 = r0 + len * ((k + 1) / 9);
          const sgn = k % 2 ? 1 : -1;
          R.strut(MAT.steel, [px + tx * 1.5 * sgn, ym - 1.9, pz + tz * 1.5 * sgn], [ca * rr2 + tx * 1.5 * sgn, ym + 1.9, sa * rr2 + tz * 1.5 * sgn], 0.24);
        }
      }
      // 中央升降管道 + 缆线
      R.cylA(MAT.hullLight, 1.5, 1.5, len, 10, ca * rc, ym, sa * rc, ca, 0, sa);
      R.cylA(MAT.copper, 0.35, 0.35, len, 6, ca * rc + tx * 1.9, ym + 2.2, sa * rc + tz * 1.9, ca, 0, sa);
      for (let k = 0; k < 3; k++) {
        const rr = r0 + 6 + k * 14;
        R.cylA(MAT.steel, 2.0, 2.0, 1.4, 12, ca * rr, ym, sa * rr, ca, 0, sa);
      }
    }

    // 外环主结构（藏在装甲之下）
    R.ringH(MAT.hullGun, RING, 1.8, 2.4, 96);
    R.ringH(MAT.hullDark, RING - 8, 1.0, 2.0, 96);
    R.ringH(MAT.hullDark, RING + 8, 1.2, 2.0, 96);
    // 外缘电缆桥架 / 内缘管线
    R.ringH(MAT.copper, RING + 9.9, 0.3, 7.1, 96);
    R.ringH(MAT.copper, RING - 9.0, 0.3, 6.9, 96);
    R.ringH(MAT.hullGun, RING + 9.0, 0.4, 1.1, 96);

    const SEG = 36, SEGL = 12.6;
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;
      const tone = i % 3;
      // 甲板：外侧环道 / 中央格栅 / 内侧环道
      R.box(tone === 1 ? MAT.hull : MAT.hullGun, 6.0, 0.9, SEGL * 0.98, ca * (RING + 5.1), RY, sa * (RING + 5.1), 0, -a, 0);
      R.box(MAT.hullCarbon, 6.2, 0.7, SEGL * 0.98, ca * RING, RY - 0.05, sa * RING, 0, -a, 0);
      R.box(MAT.hull, 4.2, 0.9, SEGL * 0.98, ca * (RING - 6.1), RY, sa * (RING - 6.1), 0, -a, 0);
      // 格栅条
      for (let k = 0; k < 5; k++) {
        R.box(MAT.hullDark, 5.2, 0.16, 0.38,
          ca * RING + tx * (k * 2.5 - 5.0), RY + 0.36, sa * RING + tz * (k * 2.5 - 5.0), 0, -a, 0);
      }
      // 横向面板缝
      for (const sgn of [-1, 1]) {
        R.box(MAT.hullCarbon, 17.2, 0.3, 0.6,
          ca * RING + tx * (sgn * SEGL * 0.48), RY + 0.6, sa * RING + tz * (sgn * SEGL * 0.48), 0, -a, 0);
      }
      // 外壁（甲板以下）
      R.box(tone === 2 ? MAT.hull : MAT.hullGun, 1.9, 6.6, SEGL * 0.97, ca * (RING + 8.4), 2.8, sa * (RING + 8.4), 0.03, -a, 0);
      // 竖向加强肋（分段接缝处）
      for (const sgn of [-1, 1]) {
        R.box(MAT.hullDark, 2.6, 7.0, 1.0,
          ca * (RING + 8.6) + tx * (sgn * SEGL * 0.46), 2.8, sa * (RING + 8.6) + tz * (sgn * SEGL * 0.46), 0, -a, 0);
      }
      // 外侧瓦片装甲（上下两排、错缝）
      R.box(tone === 1 ? MAT.hullDark : MAT.hullLight, 0.9, 2.0, SEGL * 0.4, ca * (RING + 9.5), 4.7, sa * (RING + 9.5), 0, -a, 0);
      R.box(tone === 1 ? MAT.hull : MAT.hullGun, 0.8, 1.8, SEGL * 0.4, ca * (RING + 9.45), 2.4, sa * (RING + 9.45), 0, -a, 0);
      // 外侧暖光窗（生活舱）
      for (let k = -1; k <= 1; k++) {
        R.box(k === 0 ? MAT.windowWarm : MAT.windowDeep, 0.4, 0.9, 1.5,
          ca * (RING + 9.45) + tx * (k * 4.2), 3.9, sa * (RING + 9.45) + tz * (k * 4.2), 0, -a, 0);
      }
      // 外壁灯带
      R.box(i % 6 === 0 ? MAT.amberLight : MAT.cyanLight, 0.5, 0.55, 9.6,
        ca * (RING + 9.5), 5.85, sa * (RING + 9.5), 0, -a, 0);
      // 外缘栏杆
      for (let k = -1; k <= 1; k++) {
        R.box(MAT.steel, 0.2, 2.6, 0.2, ca * (RING + 6.8) + tx * (k * 4.6), RY + 1.9, sa * (RING + 6.8) + tz * (k * 4.6));
        R.box(MAT.hullDark, 1.2, 0.3, 1.2, ca * (RING + 6.8) + tx * (k * 4.6), RY + 0.6, sa * (RING + 6.8) + tz * (k * 4.6));
      }
      R.box(MAT.hullLight, 0.16, 0.16, SEGL * 0.96, ca * (RING + 6.8), RY + 3.2, sa * (RING + 6.8), 0, -a, 0);
      // 内壁 + 内侧成排窗
      R.box(MAT.hullCarbon, 1.3, 6.0, SEGL * 0.96, ca * (RING - 7.9), 3.1, sa * (RING - 7.9), 0, -a, 0);
      for (let k = -1; k <= 1; k++) {
        R.box(MAT.windowCool, 0.45, 1.2, 2.4,
          ca * (RING - 8.7) + tx * (k * 3.8), 4.5, sa * (RING - 8.7) + tz * (k * 3.8), 0, -a, 0);
      }
      // 内缘栏杆
      for (let k = -1; k <= 1; k++) {
        R.box(MAT.steel, 0.18, 2.4, 0.18, ca * (RING - 6.6) + tx * (k * 4.6), RY + 1.8, sa * (RING - 6.6) + tz * (k * 4.6));
      }
      R.box(MAT.hullLight, 0.14, 0.14, SEGL * 0.96, ca * (RING - 6.6), RY + 3.0, sa * (RING - 6.6), 0, -a, 0);
      // 龙骨 / 下部装甲
      R.box(MAT.hullDark, 10.2, 5.2, SEGL * 0.97, ca * (RING + 0.4), -3.2, sa * (RING + 0.4), 0, -a, 0);
      R.box(MAT.hullGun, 11.6, 0.7, SEGL * 0.95, ca * (RING + 0.4), -0.6, sa * (RING + 0.4), 0, -a, 0);
      R.box(MAT.hullCarbon, 8.6, 0.7, SEGL * 0.9, ca * (RING + 0.4), -6.2, sa * (RING + 0.4), 0, -a, 0);
      // 下部斜撑
      for (const sgn of [-1, 1]) {
        R.strut(MAT.hullGun,
          [ca * (RING - 7.6) + tx * sgn * 4.6, -0.2, sa * (RING - 7.6) + tz * sgn * 4.6],
          [ca * (RING - 1.6) + tx * sgn * 4.6, -6.0, sa * (RING - 1.6) + tz * sgn * 4.6], 0.45);
      }
      // 机械齿 / 夹具
      R.box(MAT.hullCarbon, 2.4, 2.2, 2.0, ca * (RING - 10.8), -2.4, sa * (RING - 10.8), 0, -a, 0);
      R.box(MAT.hullGun, 2.0, 1.0, 0.7, ca * (RING - 10.2), -1.0, sa * (RING - 10.2), 0, -a, 0);
      // 散热鳍（每 4 段）
      if (i % 4 === 2) {
        R.box(MAT.hullGun, 8.0, 6.4, 0.4, ca * (RING + 2.0), -9.4, sa * (RING + 2.0), 0, -a, 0);
        R.box(MAT.hullDark, 8.4, 0.6, 0.5, ca * (RING + 2.0), -9.4, sa * (RING + 2.0), 0, -a, 0);
      }
      // 甲板设备（每 4 段一处）
      if (i % 4 === 1) {
        R.cyl(MAT.hullLight, 1.5, 1.5, 4.2, 10, ca * (RING + 4.2), RY + 1.4, sa * (RING + 4.2), Math.PI / 2, -a, 0);
        R.box(MAT.hullDark, 3.0, 1.0, 3.2, ca * (RING + 1.2), RY + 0.8, sa * (RING + 1.2), 0, -a, 0);
        R.box(MAT.copper, 0.4, 0.4, 2.6, ca * (RING + 1.2), RY + 1.5, sa * (RING + 1.2), 0, -a, 0);
        R.box(MAT.amberLight, 0.3, 0.3, 1.2, ca * (RING + 1.2), RY + 1.8, sa * (RING + 1.2), 0, -a, 0);
      }
      // 甲板货柜 / 检修吊臂
      if (i % 9 === 4) {
        R.cbox(MAT.hullLight, 5.2, 3.0, 3.0, 0.3, ca * (RING + 4.6) + tx * 0, RY + 2.4, sa * (RING + 4.6), 0, -a, 0);
        R.cbox(MAT.hullGun, 4.4, 2.6, 2.6, 0.3, ca * (RING - 3.6), RY + 2.0, sa * (RING - 3.6), 0, -a, 0);
        R.box(MAT.amberLight, 3.6, 0.3, 0.4, ca * (RING + 4.6), RY + 4.0, sa * (RING + 4.6), 0, -a, 0);
        R.box(MAT.hullDark, 0.4, 6.0, 0.4, ca * (RING + 3.4), RY + 3.0, sa * (RING + 3.4));
        R.box(MAT.hullDark, 5.6, 0.4, 0.4, ca * (RING + 3.4) + tx * 2.4, RY + 6.0, sa * (RING + 3.4) + tz * 2.4, 0, -a, 0);
      }
      // 面板编号块
      if (i % 5 === 0) {
        R.box(MAT.hullBone, 0.4, 1.4, 3.2, ca * (RING + 9.95), 4.0, sa * (RING + 9.95), 0, -a, 0);
        R.box(MAT.hullCarbon, 0.5, 0.5, 2.0, ca * (RING + 9.95), 2.2, sa * (RING + 9.95), 0, -a, 0);
      }
    }

    // 外环上的对接夹钳（4 处）
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2 + 0.12;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;
      for (const sgn of [-1, 1]) {
        R.box(MAT.hullLight, 8.4, 1.2, 1.4, ca * (RING + 12.4) + tx * (sgn * 3.4), RY + 2.0, sa * (RING + 12.4) + tz * (sgn * 3.4), 0, -a + sgn * 0.1, 0);
        R.box(MAT.hullGun, 2.8, 3.6, 2.8, ca * (RING + 13.8) + tx * (sgn * 3.4), RY + 1.6, sa * (RING + 13.8) + tz * (sgn * 3.4), 0, -a, 0);
        R.sphere(i % 2 ? MAT.navGreen : MAT.navRed, 0.6, ca * (RING + 13.8) + tx * (sgn * 3.4), RY + 3.8, sa * (RING + 13.8) + tz * (sgn * 3.4));
      }
      R.torus(MAT.steel, 2.6, 0.4, 16, ca * (RING + 13.6), RY + 1.8, sa * (RING + 13.6), Math.PI / 2, 0, -a);
      R.box(MAT.amberLight, 1.6, 0.4, 0.5, ca * (RING + 14.6), RY + 4.2, sa * (RING + 14.6), 0, -a, 0);
    }

    /* ---------------- 氛围辉光 ---------------- */
    const glow = kit.makeGlowSprite(0x6fdcff, 250, 0.16);
    glow.position.y = 14;
    g.add(glow);

    B.flush(g);
    R.flush(ringG);

    g.userData.station = { ringG, mastTip, glow };
    return g;
  };

  /* ================================================================== *
   *  信标
   * ================================================================== */
  SS.beacon = function (kit, b, index) {
    const T = kit.T, MAT = kit.MAT;
    const g = new T.Group();
    const B = makeBuilder(kit);
    const idx = ((index | 0) % 4 + 4) % 4;
    const ROT = Math.PI / 6;      // 六边形面朝外

    /* ---------------- 六边形基座 ---------------- */
    B.cyl(MAT.hullDark, 24.4, 25.2, 3.0, 6, 0, 1.5, 0, 0, ROT, 0);
    B.cyl(MAT.hullGun, 19.6, 20.4, 3.8, 6, 0, 4.6, 0, 0, ROT, 0);
    B.cyl(MAT.hull, 15.6, 16.4, 2.6, 6, 0, 7.6, 0, 0, ROT, 0);
    B.cyl(MAT.hullGun, 14.2, 15.2, 1.5, 6, 0, 9.5, 0, 0, ROT, 0);
    // 面板与凹槽
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      // 基座（外径 25，边心距 ≈21.6）
      B.cbox(i % 2 ? MAT.hullGun : MAT.hull, 1.4, 2.3, 24.0, 0.3, ca * 22.2, 1.5, sa * 22.2, 0, -a, 0);
      // 第二层
      B.cbox(MAT.hullGun, 1.2, 2.6, 18.6, 0.28, ca * 17.4, 4.6, sa * 17.4, 0, -a, 0);
      B.box(MAT.hullCarbon, 0.7, 0.5, 16.6, ca * 17.9, 6.1, sa * 17.9, 0, -a, 0);
      // 第三层
      B.cbox(MAT.hullLight, 0.9, 1.5, 14.2, 0.24, ca * 13.9, 7.6, sa * 13.9, 0, -a, 0);
      // 凹槽灯带
      B.box(MAT.amberLight, 0.35, 0.42, 13.0, ca * 22.6, 2.9, sa * 22.6, 0, -a, 0);
      // 竖向呼吸灯
      for (const sgn of [-1, 1]) {
        const tx = -sa, tz = ca;
        B.box(MAT.cyanLight, 0.3, 2.0, 0.34, ca * 17.6 + tx * (sgn * 4.9), 4.6, sa * 17.6 + tz * (sgn * 4.9), 0, -a, 0);
      }
      // 侧面桁架肋
      B.box(MAT.hullDark, 1.8, 6.4, 0.6, ca * 20.2 + (-sa) * 11.0, 4.4, sa * 20.2 + ca * 11.0, 0, -a, 0);
      B.box(MAT.hullDark, 1.8, 6.4, 0.6, ca * 20.2 - (-sa) * 11.0, 4.4, sa * 20.2 - ca * 11.0, 0, -a, 0);
    }
    // 六角柱脚
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + ROT;
      B.cbox(MAT.hullGun, 4.2, 5.2, 3.4, 0.4, Math.cos(a) * 17.4, 3.4, Math.sin(a) * 17.4, 0, -a, 0);
      B.box(MAT.hullCarbon, 4.6, 1.0, 3.8, Math.cos(a) * 17.6, 0.9, Math.sin(a) * 17.6, 0, -a, 0);
    }
    // 基座顶面的符文灯带
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.18;
      const ca = Math.cos(a), sa = Math.sin(a);
      B.box(MAT.amberLight, 0.42, 0.16, 2.6, ca * 22.2, 3.05, sa * 22.2, 0, -a, 0);
      if (i % 2 === 0) B.box(MAT.cyanLight, 0.24, 0.14, 1.4, ca * 19.4, 6.5, sa * 19.4, 0, -a, 0);
    }
    B.ringH(MAT.copper, 22.8, 0.28, 3.0, 48);
    B.ringH(MAT.steel, 20.6, 0.38, 6.5, 40);
    B.ringH(MAT.copper, 16.4, 0.22, 8.9, 36);
    // 面板缝与螺栓
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const yy of [1.4, 4.4, 7.4]) {
        B.box(MAT.hullCarbon, 0.35, 0.16, 20.0 - yy * 0.6, ca * (23.0 - yy * 0.75), yy, sa * (23.0 - yy * 0.75), 0, -a, 0);
      }
      for (let k = 0; k < 4; k++) {
        const o = (k - 1.5) * 5.4;
        B.box(MAT.steel, 0.55, 0.3, 0.55,
          ca * 22.6 + (-sa) * o, 2.9, sa * 22.6 + ca * o, 0, -a, 0);
        B.box(MAT.steel, 0.45, 0.3, 0.45,
          ca * 17.6 + (-sa) * o * 0.82, 6.4, sa * 17.6 + ca * o * 0.82, 0, -a, 0);
      }
      // 铜质导管：基座 → 塔架
      B.cylA(MAT.copper, 0.24, 0.24, 11, 6, ca * 21.2, 8.4, sa * 21.2, ca * 0.4, 1, sa * 0.4);
      B.box(MAT.hullDark, 1.2, 0.8, 1.2, ca * 21.0, 4.2, sa * 21.0, 0, -a, 0);
    }
    // 基座上的检修平台（6 处）
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.1;
      const ca = Math.cos(a), sa = Math.sin(a);
      B.box(MAT.hullGun, 6.4, 0.5, 3.0, ca * 22.6, 3.1, sa * 22.6, 0, -a, 0);
      B.box(MAT.hullDark, 5.6, 0.3, 2.2, ca * 22.6, 3.5, sa * 22.6, 0, -a, 0);
    }
    // 基座上的电缆卷
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      B.torus(MAT.copper, 2.2, 0.28, 14, Math.cos(a) * 14.6, 6.2, Math.sin(a) * 14.6, Math.PI / 2, 0, 0);
      B.cylA(MAT.copper, 0.36, 0.36, 5.6, 6, Math.cos(a) * 17.4, 5.6, Math.sin(a) * 17.4, Math.cos(a), 0.4, Math.sin(a));
    }

    /* ---------------- 三根斜撑塔架 ---------------- */
    const towerTop = 38.6;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 2 + 0.16;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;
      const p0 = [ca * 16.6, 9.4, sa * 16.6];
      const p1 = [ca * 9.4, towerTop, sa * 9.4];
      // 双弦
      for (const sgn of [-1, 1]) {
        B.strut(MAT.hullGun, [p0[0] + tx * sgn * 0.85, p0[1], p0[2] + tz * sgn * 0.85],
          [p1[0] + tx * sgn * 0.85, p1[1], p1[2] + tz * sgn * 0.85], 0.52);
      }
      // 横撑 / 斜撑
      for (let k = 0; k <= 5; k++) {
        const t0 = k / 6;
        const t1 = (k + 1) / 6;
        const q0 = [p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0, p0[2] + (p1[2] - p0[2]) * t0];
        const q1 = [p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1, p0[2] + (p1[2] - p0[2]) * t1];
        B.box(MAT.hullDark, 0.34, 0.34, 1.9, q0[0], q0[1], q0[2], 0, -a, 0);
        if (k < 5) {
          const sgn = k % 2 ? 1 : -1;
          B.strut(MAT.hullDark, [q0[0] + tx * sgn * 0.85, q0[1], q0[2] + tz * sgn * 0.85],
            [q1[0] - tx * sgn * 0.85, q1[1], q1[2] - tz * sgn * 0.85], 0.26);
        }
      }
      // 塔脚
      B.cbox(MAT.hullDark, 3.4, 2.4, 3.0, 0.3, p0[0], 9.6, p0[2], 0, -a, 0);
      B.box(MAT.hullLight, 4.0, 0.5, 3.6, p0[0], 10.7, p0[2], 0, -a, 0);
      // 顶部灯头（照向晶体）
      B.cbox(MAT.hullGun, 2.2, 1.6, 2.0, 0.2, p1[0] * 0.94, towerTop + 0.6, p1[2] * 0.94, 0, -a, 0);
      B.box(MAT.cyanLight, 0.7, 0.5, 0.9, p1[0] * 0.72, towerTop + 0.7, p1[2] * 0.72, 0, -a, 0);
      // 铜导管
      B.cylA(MAT.copper, 0.24, 0.24, 26, 6, (p0[0] + p1[0]) * 0.5 + tx * 1.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5 + tz * 1.5,
        (p1[0] - p0[0]) / 30, (p1[1] - p0[1]) / 30, (p1[2] - p0[2]) / 30);
      // 电缆（基座 → 塔顶）
      B.cable(MAT.copper, [ca * 20.4, 6.6, sa * 20.4], [p1[0] + tx * 0.9, towerTop - 0.4, p1[2] + tz * 0.9], 1.5, 5, 0.075);
    }

    /* ---------------- 顶部机械冠 / 悬浮晶体 ---------------- */
    const CY = 25.8;   // 晶体中心
    // 冠环
    B.cyl(MAT.hullGun, 11.0, 11.8, 2.2, 6, 0, 39.6, 0, 0, ROT, 0);
    B.cyl(MAT.hullDark, 9.6, 10.4, 1.4, 6, 0, 41.2, 0, 0, ROT, 0);
    B.ringH(MAT.steel, 11.6, 0.4, 40.7, 42);
    B.ringH(MAT.copper, 9.9, 0.25, 38.2, 36);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + ROT;
      B.cbox(MAT.hullLight, 1.2, 1.8, 3.6, 0.25, Math.cos(a) * 11.4, 40.2, Math.sin(a) * 11.4, 0, -a, 0);
      B.box(MAT.hullCarbon, 0.8, 2.4, 0.8, Math.cos(a) * 9.4, 37.0, Math.sin(a) * 9.4, 0, -a, 0);
    }
    // 冠内链索（晶体悬浮的机械依托）
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      B.strut(MAT.copper, outP(a, 9.2, 39.2), outP(a, 5.6, 33.6), 0.16);
      B.strut(MAT.copper, outP(a, 5.6, 33.6), outP(a, 4.8, 31.2), 0.12);
    }
    // 晶体下方的悬浮基座（发射器）
    B.cyl(MAT.hullGun, 7.2, 8.4, 1.8, 12, 0, 12.4, 0);
    B.cyl(MAT.hullCarbon, 5.4, 6.2, 1.2, 12, 0, 13.6, 0);
    B.ringH(MAT.cyanLight, 6.6, 0.22, 14.4, 24);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      B.box(MAT.steel, 0.5, 1.0, 1.6, Math.cos(a) * 6.0, 14.4, Math.sin(a) * 6.0, 0, -a, 0);
    }
    // 悬浮碎片
    const rnd = kit.seeded(911 + idx * 37);
    for (let i = 0; i < 8; i++) {
      const a = rnd(TAU), rad = 6.0 + rnd() * 3.2, yy = 17.5 + rnd() * 15;
      B.sphere(MAT.ice, 0.55 + rnd() * 0.5, Math.cos(a) * rad, yy, Math.sin(a) * rad, 1, 1.6 + rnd(), 0.8);
    }

    /* 晶体本体（材质由外层驱动发光） */
    const crystalMat = new T.MeshStandardMaterial({
      color: 0x0a2028, emissive: 0x2c8ea0, emissiveIntensity: 0.4,
      metalness: 0.55, roughness: 0.16, envMapIntensity: 1.6,
      flatShading: true,
    });
    crystalMat.userData.owned = true;
    const crystalGeo = kit.cached('bc:crystal', () => {
      const pts = [
        new T.Vector2(0.05, -11.0),
        new T.Vector2(2.5, -8.4),
        new T.Vector2(4.3, -3.2),
        new T.Vector2(4.7, 0.6),
        new T.Vector2(3.9, 4.0),
        new T.Vector2(2.2, 7.4),
        new T.Vector2(0.05, 10.6),
      ];
      const geo = new T.LatheGeometry(pts, 6);
      geo.computeVertexNormals();
      return geo;
    });
    const crystal = new T.Mesh(crystalGeo, crystalMat);
    crystal.position.y = CY;
    crystal.rotation.y = 0.4 + idx * 0.2;
    crystal.scale.set(0.54, 0.62, 0.54);
    g.add(crystal);

    const coreMat = new T.MeshBasicMaterial({
      color: 0x2f8fb0, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    coreMat.userData.owned = true;
    const core = new T.Mesh(crystalGeo, coreMat);
    core.position.y = CY;
    core.rotation.y = crystal.rotation.y;
    core.scale.set(0.2, 0.42, 0.2);
    g.add(core);

    /* 机械笼：3 个旋转环 + 固定线圈弧 */
    const cage = [];
    for (let i = 0; i < 3; i++) {
      const rr = 7.2 + i * 1.15;
      const geo = kit.cached('bc:cage' + i, () => new T.TorusGeometry(rr, 0.19, 5, 44));
      const m = new T.Mesh(geo, i === 1 ? MAT.copper : MAT.steel);
      m.position.y = CY;
      m.rotation.x = 0.62 + i * 0.72;
      m.rotation.z = 0.12 * i;
      g.add(m);
      cage.push(m);
    }
    // 线圈弧（竖直半环，环绕晶体）
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.3;
      const geo = kit.cached('bc:arc', () => new T.TorusGeometry(9.0, 0.26, 5, 26, Math.PI));
      const m = new T.Mesh(geo, MAT.hullDark);
      m.position.y = CY;
      m.rotation.y = a;
      g.add(m);
      const geo2 = kit.cached('bc:arc2', () => new T.TorusGeometry(9.7, 0.14, 5, 26, Math.PI));
      const m2 = new T.Mesh(geo2, MAT.copper);
      m2.position.y = CY;
      m2.rotation.y = a + 0.12;
      g.add(m2);
      // 线圈节
      for (let k = 0; k < 3; k++) {
        const ang = (k + 1) * Math.PI / 4;
        B.torus(MAT.copper, 0.85, 0.16, 10,
          Math.cos(ang) * 9.0 * Math.cos(a), CY + Math.sin(ang) * 9.0, Math.cos(ang) * 9.0 * -Math.sin(a),
          Math.PI / 2, a, 0);
      }
    }
    // 笼架竖梁
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + ROT;
      B.box(MAT.hullDark, 0.42, 20.5, 0.42, Math.cos(a) * 9.9, CY - 0.6, Math.sin(a) * 9.9);
      B.box(MAT.steel, 1.4, 0.3, 1.4, Math.cos(a) * 9.9, 37.2, Math.sin(a) * 9.9);
      B.box(MAT.steel, 1.4, 0.3, 1.4, Math.cos(a) * 9.9, 15.4, Math.sin(a) * 9.9);
    }

    /* ---------------- 顶部信标 ---------------- */
    B.cyl(MAT.hullGun, 4.8, 6.2, 3.4, 8, 0, 43.0, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      B.box(MAT.hullDark, 0.5, 2.4, 2.0, Math.cos(a) * 5.2, 43.2, Math.sin(a) * 5.2, 0, -a, 0);
    }
    B.cyl(MAT.ceramic, 2.6, 2.6, 1.2, 14, 0, 45.0, 0);
    B.cyl(MAT.glass, 3.1, 3.1, 3.8, 14, 0, 47.6, 0);
    B.ringH(MAT.cyanLight, 3.35, 0.28, 46.0, 24);
    B.ringH(MAT.cyanLight, 3.35, 0.28, 49.2, 24);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      B.box(MAT.steel, 0.36, 3.8, 0.36, Math.cos(a) * 3.2, 47.6, Math.sin(a) * 3.2);
    }
    B.cyl(MAT.hullGun, 2.4, 2.0, 1.4, 10, 0, 50.2, 0);
    B.cyl(MAT.steel, 0.42, 0.24, 5.6, 8, 0, 53.2, 0);
    B.sphere(MAT.cyanLight, 0.5, 0, 56.0, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      B.strut(MAT.steel, outP(a, 0.5, 52.6), outP(a, 1.7, 54.6), 0.12);
    }

    /* ---------------- 光柱（材质由外层驱动） ---------------- */
    const beamMat = new T.ShaderMaterial({
      uniforms: {
        uColor: { value: new T.Color(0x8beeff) },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          vUv = uv;
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vView = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          vec3 N = normalize(vN);
          vec3 V = normalize(vView);
          float facing = abs(dot(N, V));
          // 轮廓处用极宽的过渡，避免出现清晰的锥体边线
          float rim = smoothstep(0.0, 0.92, 1.0 - facing);
          // 竖向：底部略亮，越往上越淡
          float vert = smoothstep(0.0, 0.05, vUv.y) * (1.0 - smoothstep(0.30, 1.0, vUv.y));
          // 内部填充 + 柔和边缘（都是加法，整体是一道可见的青白光柱）
          float a = (0.34 + rim * 0.62) * vert * uOpacity;
          gl_FragColor = vec4(uColor * a * 3.6, 1.0);
        }
      `,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    beamMat.userData.owned = true;
    const beamGeo = kit.cached('bc:beam', () => {
      const q = new T.CylinderGeometry(26, 3.4, 170, 28, 1, true);
      q.translate(0, 85, 0);
      // 光柱几乎不参与取景：只把下段算进包围盒，避免画廊镜头被拉太远
      q.boundingBox = new T.Box3(new T.Vector3(-18, 0, -18), new T.Vector3(18, 40, 18));
      q.boundingSphere = new T.Sphere(new T.Vector3(0, 24, 0), 27);
      return q;
    });
    const beam = new T.Mesh(beamGeo, beamMat);
    beam.position.y = 54.0;
    beam.frustumCulled = false;
    g.add(beam);

    const glow = kit.makeGlowSprite(0x7fe6ff, 46, 0.07);
    glow.position.y = CY;
    g.add(glow);

    B.flush(g);

    // 每座信标略微不同：朝向、符文节奏
    g.rotation.y = idx * 0.42;
    g.userData.beacon = {
      crystalMat, coreMat, beamMat, glow, cage,
      lit: false, pulse: b.phase,
    };
    g.scale.setScalar(1.45);
    return g;
  };

  /* ================================================================== *
   *  星门
   * ================================================================== */
  SS.gate = function (kit, gt) {
    const T = kit.T, MAT = kit.MAT;
    const g = new T.Group();
    const B = makeBuilder(kit);

    const ringMat = new T.MeshStandardMaterial({
      color: 0x1b1309, emissive: 0xffa14f, emissiveIntensity: 0.55,
      metalness: 0.9, roughness: 0.3, envMapIntensity: 1.15,
    });
    ringMat.userData.owned = true;

    // 灯带材质：每帧跟随 ringMat 的发光色（关=橙 / 开=紫）
    const lampMat = new T.MeshStandardMaterial({
      color: 0x140b03, emissive: 0xffa14f, emissiveIntensity: 2.2,
      metalness: 0.3, roughness: 0.4,
    });
    lampMat.userData.owned = true;

    /* ---------------- 固定托架（29 段桁架环，r≈171） ---------------- */
    const CR = 171, CSEG = 28;
    for (let i = 0; i < CSEG; i++) {
      const a = (i / CSEG) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;
      const half = Math.PI * CR / CSEG;
      for (const yy of [30, 12]) {
        B.box(MAT.hullGun, 1.6, 1.4, half * 1.96, ca * CR, yy, sa * CR, 0, -a, 0);
        B.box(MAT.hullDark, 0.8, 0.8, half * 1.96, ca * (CR + 1.6), yy - 0.9, sa * (CR + 1.6), 0, -a, 0);
      }
      // 竖杆 + 斜撑
      for (const sgn of [-1, 1]) {
        B.box(MAT.hullGun, 0.9, 18, 0.9,
          ca * CR + tx * (sgn * half * 0.9), 21, sa * CR + tz * (sgn * half * 0.9));
      }
      B.strut(MAT.hullDark, [ca * CR + tx * -half * 0.9, 12, sa * CR + tz * -half * 0.9],
        [ca * CR + tx * half * 0.9, 30, sa * CR + tz * half * 0.9], 0.45);
      B.strut(MAT.hullDark, [ca * CR + tx * -half * 0.9, 30, sa * CR + tz * -half * 0.9],
        [ca * CR + tx * half * 0.9, 12, sa * CR + tz * half * 0.9], 0.45);
      // 内侧磁力夹钳（伸向环体）
      if (i % 2 === 0) {
        B.box(MAT.hullPale, 12.0, 1.4, 2.4, ca * (CR - 6.2), 27.4, sa * (CR - 6.2), 0, -a, 0);
        B.cbox(MAT.hullGun, 3.4, 3.0, 3.6, 0.4, ca * (CR - 12.4), 26.4, sa * (CR - 12.4), 0, -a, 0);
        B.box(MAT.amberLight, 2.4, 0.4, 2.8, ca * (CR - 12.4), 28.2, sa * (CR - 12.4), 0, -a, 0);
      }
      // 托架灯
      if (i % 3 === 0) {
        B.box(MAT.amberLight, 0.6, 0.5, 3.2, ca * (CR + 1.2), 31.0, sa * (CR + 1.2), 0, -a, 0);
      }
    }
    B.ringH(MAT.hullGun, CR, 1.1, 12, 96);
    B.ringH(MAT.hullDark, CR, 1.1, 30, 96);
    B.ringH(MAT.copper, CR + 2.2, 0.34, 20, 96);

    /* ---------------- 四座立柱（r=186，高≈78） ---------------- */
    const PR = 186;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;
      /* --- 基座：三层台阶 + 机械平台 --- */
      B.box(MAT.hullDark, 20.0, 3.0, 20.0, ca * PR, 1.7, sa * PR, 0, -a, 0);
      B.box(MAT.hullGun, 14.6, 3.2, 14.6, ca * PR, 4.4, sa * PR, 0, -a, 0);
      B.cbox(MAT.hull, 9.8, 2.6, 9.8, 0.6, ca * PR, 7.2, sa * PR, 0, -a, 0);
      for (let k = 0; k < 8; k++) {
        const ka = (k / 8) * TAU + 0.3;
        B.cbox(MAT.hullGun, 2.4, 1.8, 2.4, 0.3, ca * PR + Math.cos(ka) * 8.4, 3.4, sa * PR + Math.sin(ka) * 8.4, 0, -ka, 0);
      }
      // 基座设备：储罐 / 机柜 / 管线
      for (let k = 0; k < 3; k++) {
        const ka = (k / 3) * TAU + 0.5;
        const px = ca * PR + Math.cos(ka) * 7.4, pz = sa * PR + Math.sin(ka) * 7.4;
        B.cyl(MAT.hullLight, 2.1, 2.1, 5.2, 12, px, 7.0, pz);
        B.cyl(MAT.hullDark, 2.4, 2.4, 0.8, 12, px, 9.9, pz);
        B.cyl(MAT.copper, 0.35, 0.35, 3.2, 6, px * 0.96, 9.2, pz * 0.96);
      }
      B.cbox(MAT.hullLight, 5.2, 3.4, 4.6, 0.4, ca * PR + tx * 6.4, 8.6, sa * PR + tz * 6.4, 0, -a, 0);
      B.box(MAT.amberLight, 2.6, 0.35, 0.4, ca * PR + tx * 6.4, 10.4, sa * PR + tz * 6.4, 0, -a, 0);
      // 中央主柱
      B.cyl(MAT.hullGun, 2.6, 2.0, 64, 12, ca * PR, 40.5, sa * PR);
      for (let k = 0; k < 7; k++) {
        B.cyl(MAT.hullDark, 2.9, 2.9, 0.7, 12, ca * PR, 12 + k * 9, sa * PR);
      }
      // 三条立柱腿（分两段）
      const legs = [];
      for (let k = 0; k < 3; k++) {
        const ka = (k / 3) * TAU + 0.5;
        const lx = Math.cos(ka) * 5.0, lz = Math.sin(ka) * 5.0;
        legs.push({ x: lx, z: lz, topX: lx * 0.4, topZ: lz * 0.4 });
      }
      for (const L of legs) {
        const x0 = ca * PR + L.x, z0 = sa * PR + L.z;
        const x1 = ca * PR + L.topX, z1 = sa * PR + L.topZ;
        B.strut(MAT.hullGun, [x0, 8.2, z0], [(x0 + x1) / 2, 41, (z0 + z1) / 2], 2.0);
        B.strut(MAT.hullGun, [(x0 + x1) / 2, 41, (z0 + z1) / 2], [x1, 73, z1], 1.5);
        // 铜质导管沿腿
        B.cylA(MAT.copper, 0.42, 0.42, 62, 6, (x0 + x1) / 2 + 1.2, 41, (z0 + z1) / 2 + 1.2, (x1 - x0) / 62, 1, (z1 - z0) / 62);
      }
      // 水平环箍 + X 斜撑
      for (const yy of [14, 26, 38, 50, 62, 70]) {
        const k = (yy - 8.2) / (73 - 8.2);
        for (let q = 0; q < 3; q++) {
          const A = legs[q], Bq = legs[(q + 1) % 3];
          const ax = ca * PR + A.x * (1 - k) + A.topX * k, az = sa * PR + A.z * (1 - k) + A.topZ * k;
          const bx = ca * PR + Bq.x * (1 - k) + Bq.topX * k, bz = sa * PR + Bq.z * (1 - k) + Bq.topZ * k;
          B.strut(MAT.hullDark, [ax, yy, az], [bx, yy, bz], 0.6);
          if (yy < 70) {
            const yy2 = yy + 12;
            const k2 = (yy2 - 8.2) / (73 - 8.2);
            const ax2 = ca * PR + A.x * (1 - k2) + A.topX * k2, az2 = sa * PR + A.z * (1 - k2) + A.topZ * k2;
            B.strut(MAT.hullCarbon, [ax, yy, az], [ax2, yy2, az2], 0.38);
          }
        }
      }
      // 中部检修平台
      B.box(MAT.hullGun, 11.6, 0.9, 11.6, ca * PR, 40.4, sa * PR, 0, -a, 0);
      B.ringH(MAT.steel, 5.9, 0.18, 41.6, 16);
      for (let k = 0; k < 10; k++) {
        const ka = (k / 10) * TAU;
        B.box(MAT.steel, 0.16, 2.4, 0.16, ca * PR + Math.cos(ka) * 5.7, 41.8, sa * PR + Math.sin(ka) * 5.7);
      }
      // 上部外挂散热板（剪影）
      B.box(MAT.hullGun, 1.0, 26, 5.4, ca * (PR + 5.2), 56, sa * (PR + 5.2), 0, -a, 0);
      B.box(MAT.hullDark, 0.6, 0.6, 5.0, ca * (PR + 5.4), 68.6, sa * (PR + 5.4), 0, -a, 0);
      // 顶部机械室
      B.cbox(MAT.hullGun, 10.2, 3.6, 10.2, 0.7, ca * PR, 75.2, sa * PR, 0, -a, 0);
      B.cbox(MAT.hullLight, 6.6, 1.8, 6.6, 0.5, ca * PR, 77.9, sa * PR, 0, -a, 0);
      B.cyl(MAT.steel, 1.6, 1.2, 2.4, 10, ca * PR, 79.7, sa * PR);
      B.sphere(MAT.cyanLight, 0.85, ca * PR, 81.5, sa * PR);
      // 天线阵列
      B.cyl(MAT.steel, 0.32, 0.16, 9.0, 6, ca * PR, 86.6, sa * PR);
      B.box(MAT.hullGun, 4.4, 0.26, 0.26, ca * PR, 89.6, sa * PR, 0, -a, 0);
      B.sphere(MAT.navRed, 0.36, ca * PR, 91.4, sa * PR);
      for (const sgn of [-1, 1]) {
        B.box(MAT.hullDark, 1.8, 1.6, 1.8, ca * PR + tx * (sgn * 4.2), 78.6, sa * PR + tz * (sgn * 4.2), 0, -a, 0);
      }
      // 探照灯
      for (const sgn of [-1, 1]) {
        const lx = ca * (PR - 1.6) + tx * (sgn * 4.4);
        const lz = sa * (PR - 1.6) + tz * (sgn * 4.4);
        B.box(MAT.hullCarbon, 1.8, 1.6, 1.8, lx, 73.4, lz, 0, -a, 0);
        B.box(MAT.cyanLight, 0.9, 0.9, 0.5, lx - ca * 1.1, 73.4, lz - sa * 1.1, 0, -a, 0);
      }
      // 基座旁的检修平台 / 货箱 / 栏杆
      const px = ca * (PR - 12), pz = sa * (PR - 12);
      B.box(MAT.hullGun, 16, 0.8, 11, px, 8.4, pz, 0, -a, 0);
      B.box(MAT.hullCarbon, 15, 0.4, 0.4, px, 9.6, pz + 5.2, 0, -a, 0);
      B.box(MAT.hullCarbon, 15, 0.4, 0.4, px, 9.6, pz - 5.2, 0, -a, 0);
      B.box(MAT.hullCarbon, 0.4, 0.4, 10.4, px + 7.6, 9.6, pz, 0, -a, 0);
      B.box(MAT.hullCarbon, 0.4, 0.4, 10.4, px - 7.6, 9.6, pz, 0, -a, 0);
      for (let k = 0; k < 4; k++) {
        B.box(MAT.steel, 0.2, 1.2, 0.2, px - 7.6 + k * 5.0, 8.9, pz + 5.2);
      }
      B.cbox(MAT.hullLight, 3.4, 2.6, 3.4, 0.3, px + 3.4, 10.1, pz + 1.4, 0, -a, 0.2);
      B.cbox(MAT.hullDark, 2.6, 2.0, 2.8, 0.25, px - 2.6, 9.8, pz - 1.6, 0, -a + 0.4, 0);
      B.box(MAT.amberLight, 0.4, 0.35, 1.4, px + 3.4, 11.5, pz + 1.4, 0, -a, 0);
      // 爬梯
      for (let k = 0; k < 14; k++) {
        B.box(MAT.steel, 1.0, 0.14, 0.14, ca * (PR + 3.2) + tx * 2.4, 10 + k * 2.0, sa * (PR + 3.2) + tz * 2.4, 0, -a, 0);
      }
      // 缆索：柱顶 → 托架
      B.cable(MAT.copper, [ca * PR + tx * 3.2, 74, sa * PR + tz * 3.2], [ca * (CR + 2), 32, sa * (CR + 2)], 6.2, 6, 0.22);
      B.cable(MAT.steel, [ca * PR - ca * 4, 72, sa * PR - sa * 4], [ca * (CR - 1), 30, sa * (CR - 1)], 4.0, 5, 0.12);
      // 警示条纹
      for (let k = 0; k < 3; k++) {
        B.box(k % 2 ? MAT.amberLight : MAT.hullCarbon, 13.4, 0.5, 0.6, ca * PR, 3.4 + k * 0.9, sa * PR, 0, -a, 0);
      }
      // 支撑桁架：立柱 → 托架
      for (const yy of [22, 48]) {
        B.strut(MAT.hullGun, [ca * (PR - 5.0), yy, sa * (PR - 5.0)], [ca * (CR + 1.0), yy, sa * (CR + 1.0)], 1.2);
        B.strut(MAT.hullDark, [ca * (PR - 5.0), yy + 3.0, sa * (PR - 5.0)], [ca * (CR + 1.0), yy - 3.0, sa * (CR + 1.0)], 0.5);
      }
    }
    // 柱顶之间的悬索
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * TAU + Math.PI / 4;
      const a1 = ((i + 1) / 4) * TAU + Math.PI / 4;
      B.cable(MAT.steel, outP(a0, PR, 74.5), outP(a1, PR, 74.5), 16, 8, 0.13);
    }
    // 环外侧的微型检修艇（尺度参照）
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + 0.6;
      const ca = Math.cos(a), sa = Math.sin(a);
      B.cbox(MAT.hullLight, 3.4, 1.2, 1.6, 0.28, ca * 158, 13.6 + i * 1.6, sa * 158, 0, -a + 0.6, 0);
      B.box(MAT.hullCarbon, 1.4, 0.5, 1.0, ca * 156.6, 13.4 + i * 1.6, sa * 156.6, 0, -a + 0.6, 0);
      B.sphere(MAT.cyanLight, 0.3, ca * 160.2, 13.7 + i * 1.6, sa * 160.2);
    }

    /* ---------------- 三层同心装甲环（自转） ---------------- */
    const rings = [];
    const LAYERS = [
      { r: 152, n: 36, y: 7.2, h: 5.6, w: 12.0, thick: 9.4 },
      { r: 132, n: 24, y: 5.0, h: 4.2, w: 14.0, thick: 6.4 },
      { r: 112, n: 18, y: 3.4, h: 3.2, w: 16.0, thick: 4.2 },
    ];
    LAYERS.forEach((L, li) => {
      const RB = makeBuilder(kit);
      const rr = L.r, n = L.n, segLen = TAU * rr / n;
      // 结构龙骨
      RB.ringH(MAT.hullDark, rr, L.h * 0.34, L.y - L.h * 0.55, 96);
      RB.ringH(MAT.hullGun, rr, L.h * 0.22, L.y + L.h * 0.5, 96);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const tx = -sa, tz = ca;
        const odd = i % 2 === 1;
        // 主装甲块（外层倒角，内层平板省面数）
        if (li === 0) {
          RB.cbox(odd ? MAT.hull : MAT.hullGun, L.thick, L.h, segLen * 0.9, 0.5,
            ca * rr, L.y, sa * rr, 0, -a, 0);
        } else {
          RB.box(odd ? MAT.hull : MAT.hullGun, L.thick, L.h, segLen * 0.9,
            ca * rr, L.y, sa * rr, 0, -a, 0);
          RB.box(MAT.hullLight, L.thick * 0.55, L.h * 0.18, segLen * 0.86,
            ca * rr, L.y + L.h * 0.5, sa * rr, 0, -a, 0);
        }
        // 环体材质的上盖（会被外层改发光色）
        RB.box(ringMat, L.thick * 0.30, L.h * 0.22, segLen * 0.8,
          ca * rr, L.y + L.h * 0.66, sa * rr, 0, -a, 0);
        // 机械上盖
        RB.box(MAT.hullGun, L.thick * 0.62, L.h * 0.3, segLen * 0.84,
          ca * rr, L.y + L.h * 0.52, sa * rr, 0, -a, 0);
        RB.box(MAT.hullDark, L.thick * 0.5, L.h * 0.2, segLen * 0.4,
          ca * rr, L.y + L.h * 0.72, sa * rr, 0, -a, 0);
        // 外侧倒角装甲
        if (li === 0) {
          RB.cbox(MAT.hullLight, L.thick * 0.3, L.h * 0.7, segLen * 0.8, 0.32,
            ca * (rr + L.thick * 0.5), L.y + L.h * 0.1, sa * (rr + L.thick * 0.5), 0.12, -a, 0);
        } else {
          RB.box(MAT.hull, L.thick * 0.28, L.h * 0.62, segLen * 0.8,
            ca * (rr + L.thick * 0.5), L.y + L.h * 0.1, sa * (rr + L.thick * 0.5), 0.12, -a, 0);
        }
        // 内侧凹槽
        RB.box(MAT.hullCarbon, L.thick * 0.2, L.h * 0.5, segLen * 0.78,
          ca * (rr - L.thick * 0.5), L.y - L.h * 0.1, sa * (rr - L.thick * 0.5), 0, -a, 0);
        // 灯带
        RB.box(lampMat, L.thick * 0.12, L.h * 0.16, segLen * 0.62,
          ca * (rr + L.thick * 0.64), L.y + L.h * 0.12, sa * (rr + L.thick * 0.64), 0, -a, 0);
        if (i % 3 === 0) {
          RB.box(lampMat, L.thick * 0.7, L.h * 0.12, segLen * 0.2,
            ca * rr, L.y + L.h * 0.86, sa * rr, 0, -a, 0);
        }
        // 机械齿
        const teethCount = li === 0 ? 3 : 2;
        for (let k = 0; k < teethCount; k++) {
          const off = (k - (teethCount - 1) / 2) * (segLen * 0.27);
          const bx = ca * (rr - L.thick * 0.72) + tx * off;
          const bz = sa * (rr - L.thick * 0.72) + tz * off;
          RB.box(MAT.hullCarbon, L.thick * 0.34, L.h * 0.5, segLen * 0.14, bx, L.y - L.h * 0.2, bz, 0, -a, 0);
          RB.box(MAT.hullGun, L.thick * 0.22, L.h * 0.22, segLen * 0.07, bx, L.y - L.h * 0.05, bz, 0, -a, 0);
        }
        // 螺栓 / 面板缝
        for (const sgn of [-1, 1]) {
          RB.box(MAT.steel, L.thick * 0.5, 0.3, 0.35,
            ca * rr + tx * (sgn * segLen * 0.4), L.y + L.h * 0.55, sa * rr + tz * (sgn * segLen * 0.4), 0, -a, 0);
        }
        if (li === 0 && i % 4 === 0) {
          // 散热鳍 / 检修架
          RB.box(MAT.hullGun, L.thick * 0.5, L.h * 1.5, segLen * 0.5,
            ca * (rr + L.thick * 0.95), L.y - L.h * 0.2, sa * (rr + L.thick * 0.95), 0.3, -a, 0);
          RB.box(MAT.hullDark, L.thick * 0.45, 0.4, segLen * 0.55,
            ca * (rr + L.thick * 0.95), L.y - L.h * 0.9, sa * (rr + L.thick * 0.95), 0, -a, 0);
        }
      }
      // 环体内部的能量导管
      RB.ringH(MAT.copper, rr - L.thick * 0.8, 0.28, L.y - L.h * 0.45, 96);
      const grp = new T.Group();
      RB.flush(grp);
      g.add(grp);
      rings.push(grp);
    });

    /* ---------------- 齿状灯（独立自转组） ---------------- */
    const teethMat = new T.MeshBasicMaterial({
      color: 0xffb266, transparent: true, opacity: 0.5,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    teethMat.userData.owned = true;
    const teeth = new T.Group();
    {
      const TB = makeBuilder(kit);
      const TN = 36, TR = 164;
      for (let i = 0; i < TN; i++) {
        const a = (i / TN) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const tx = -sa, tz = ca;
        // 机械卡爪（实体）
        TB.box(MAT.hullCarbon, 5.4, 2.2, 4.0, ca * TR, 8.0, sa * TR, 0, -a, 0);
        TB.box(MAT.hullGun, 4.4, 1.0, 3.2, ca * TR, 9.4, sa * TR, 0, -a, 0);
        TB.box(MAT.steel, 1.2, 3.4, 1.2, ca * (TR - 2.2), 9.0, sa * (TR - 2.2), 0, -a, 0);
        // 齿状灯
        TB.box(teethMat, 3.6, 0.6, 2.4, ca * (TR - 3.6), 10.0, sa * (TR - 3.6), 0, -a, 0);
        TB.box(teethMat, 0.9, 0.5, 6.0, ca * (TR + 1.4), 9.4, sa * (TR + 1.4), 0, -a, 0);
        TB.box(teethMat, 1.4, 1.8, 0.7, ca * TR + tx * 2.0, 9.0, sa * TR + tz * 2.0, 0, -a, 0);
        TB.box(teethMat, 1.4, 1.8, 0.7, ca * TR - tx * 2.0, 9.0, sa * TR - tz * 2.0, 0, -a, 0);
      }
      // 外圈导轨
      TB.ringH(MAT.hullDark, TR, 0.5, 6.4, 96);
      TB.ringH(MAT.copper, TR, 0.22, 10.6, 96);
      TB.flush(teeth);
    }
    g.add(teeth);

    /* ---------------- 星门能量面（平铺 y≈2.3） ---------------- */
    const portalMat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        uniform float uOpen;
        varying vec2 vUv;

        void main() {
          vec2 p = vUv - 0.5;
          float r = length(p) * 2.0;
          float ang = atan(p.y, p.x);
          float t = uTime;
          float open = clamp(uOpen, 0.0, 1.0);

          float warp = log(r + 0.085);
          float arm = sin(ang * 3.0 - warp * 7.2 + t * (1.1 + open * 2.6));
          float swirl = pow(max(arm, 0.0), 15.0);
          float fil = pow(max(sin(ang * 9.0 + warp * 4.4 - t * 1.5), 0.0), 26.0)
                    * smoothstep(0.18, 0.95, r);
          float streak = pow(max(sin(ang * 13.0 - t * 1.6 - r * 5.0), 0.0), 40.0)
                    * smoothstep(0.45, 1.0, r) * 0.5;
          float hole = smoothstep(0.0, 0.19, r);
          float rim = smoothstep(0.935, 0.972, r) * (1.0 - smoothstep(0.976, 0.996, r));
          float rimSoft = pow(smoothstep(0.55, 1.0, r), 4.5);

          vec3 cyan = vec3(0.10, 0.64, 1.0);
          vec3 violet = vec3(0.48, 0.10, 1.0);
          vec3 hot = vec3(0.58, 0.88, 1.0);
          vec3 ember = vec3(1.0, 0.40, 0.10);

          vec3 col = mix(violet, cyan, 0.5 + 0.5 * sin(r * 6.5 - t * 1.1 + uOpen * 1.8));
          col = mix(col, hot, swirl * 0.42);

          float aOpen = (swirl * 1.1 + fil * 0.6 + streak * 0.28 + rimSoft * 0.2) * hole + rim * 1.25;
          float aClosed = (0.045 + swirl * 0.05 + fil * 0.03) * hole * (0.8 + 0.2 * sin(t * 0.7 + r * 5.0)) + rim * 0.07;
          vec3 colClosed = ember * (0.45 + 0.55 * swirl);

          float mixK = smoothstep(0.03, 0.6, open);
          float a = mix(aClosed, aOpen, mixK);
          vec3 c = mix(colClosed, col, mixK);
          float pulse = 0.92 + 0.08 * sin(t * 2.2 + uOpen * 3.0);
          gl_FragColor = vec4(c * a * 0.8 * pulse, 1.0);
        }
      `,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    portalMat.userData.owned = true;

    const portal = new T.Mesh(kit.cached('gt:portal', () => new T.CircleGeometry(146, 128)), portalMat);
    portal.rotation.x = -Math.PI / 2;
    portal.position.y = 2.3;
    g.add(portal);

    // 边缘光环（同材质，叠加在破晓口边缘）
    const portalRim = new T.Mesh(kit.cached('gt:portalRim', () => new T.RingGeometry(138, 146, 128)), portalMat);
    portalRim.rotation.x = -Math.PI / 2;
    portalRim.position.y = 2.45;
    g.add(portalRim);

    // 能量面下的机械格栅（实体，防止「空环」感）
    const GB = makeBuilder(kit);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      GB.box(MAT.hullDark, 16, 0.6, 3.2, Math.cos(a) * 143, 0.6, Math.sin(a) * 143, 0, -a, 0);
    }
    GB.ringH(MAT.hullGun, 147, 2.6, 2.8, 128);
    GB.ringH(MAT.hullCarbon, 147, 2.2, 0.2, 128);
    // 内缘的发射器
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      GB.cbox(MAT.hullGun, 4.6, 3.2, 6.0, 0.5, ca * 144, 4.6, sa * 144, 0, -a, 0);
      GB.box(MAT.cyanLight, 1.2, 0.8, 3.4, ca * 141.6, 4.4, sa * 141.6, 0, -a, 0);
      GB.box(MAT.hullPale, 3.4, 1.0, 5.0, ca * 144, 6.4, sa * 144, 0, -a, 0);
    }
    GB.flush(g);

    const glow = kit.makeGlowSprite(0xb48cff, 400, 0.10);
    glow.position.y = 10;
    g.add(glow);

    const light = new T.PointLight(0xb48cff, 0, 900, 2);
    light.position.y = 30;
    g.add(light);

    B.flush(g);

    // 灯带跟随环体的发光色
    g.traverse((o) => {
      if (o.isMesh && o.material === lampMat) {
        o.onBeforeRender = () => {
          lampMat.emissive.copy(ringMat.emissive);
          lampMat.emissiveIntensity = ringMat.emissiveIntensity * 1.9;
        };
      }
    });

    g.userData.gate = {
      ringMat, teethMat, portalMat, portal, glow, light, rings, teeth,
      open: gt.open, uOpen: gt.open ? 1 : 0,
    };
    return g;
  };
})();
