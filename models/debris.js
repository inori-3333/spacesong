/* models/debris.js — asteroids, derelicts, ice shards, pickups.
   External model module; see models/README.md for the contract.
   Only shared geometry goes through kit.cached(); per-instance resources
   are flagged with userData.owned. */
(function () {
  'use strict';

  const T = window.THREE;
  if (!T) return;
  const NS = (window.SpacesongModels = window.SpacesongModels || {});

  const TAU = Math.PI * 2;
  const UP = new T.Vector3(0, 1, 0);

  /* ------------------------------------------------------------------ *
   *  tiny math
   * ------------------------------------------------------------------ */
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smoothstep = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  function ihash(x, y, z) {
    let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    n = (n ^ (n >>> 16)) >>> 0;
    return n / 4294967296;
  }

  // value noise (fast, no trig) — 0..1
  function vnoise(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const w = zf * zf * (3 - 2 * zf);
    const c000 = ihash(xi, yi, zi), c100 = ihash(xi + 1, yi, zi);
    const c010 = ihash(xi, yi + 1, zi), c110 = ihash(xi + 1, yi + 1, zi);
    const c001 = ihash(xi, yi, zi + 1), c101 = ihash(xi + 1, yi, zi + 1);
    const c011 = ihash(xi, yi + 1, zi + 1), c111 = ihash(xi + 1, yi + 1, zi + 1);
    const x00 = c000 + (c100 - c000) * u;
    const x10 = c010 + (c110 - c010) * u;
    const x01 = c001 + (c101 - c001) * u;
    const x11 = c011 + (c111 - c011) * u;
    const y0 = x00 + (x10 - x00) * v;
    const y1 = x01 + (x11 - x01) * v;
    return y0 + (y1 - y0) * w;
  }

  function fbm(x, y, z, oct) {
    let amp = 0.5, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * vnoise(x * f, y * f, z * f);
      norm += amp;
      f *= 2.03;
      amp *= 0.5;
    }
    return sum / norm;
  }

  // ridged variant; returns 0..1 with sharp crests
  function ridged(x, y, z, oct) {
    let amp = 0.5, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      const n = 1 - Math.abs(vnoise(x * f, y * f, z * f) * 2 - 1);
      sum += amp * n;
      norm += amp;
      f *= 2.07;
      amp *= 0.5;
    }
    return sum / norm;
  }

  /* ------------------------------------------------------------------ *
   *  geometry helpers
   * ------------------------------------------------------------------ */
  // Weld a non-indexed PolyhedronGeometry. UVs are part of the key so the
  // equirectangular seam keeps both sides of the cut (see PolyhedronGeometry).
  function weldGeometry(geo) {
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const map = new Map();
    const verts = [], uvs = [], idx = [];
    const q = 1e5;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const u = uv ? uv.getX(i) : 0, v = uv ? uv.getY(i) : 0;
      const key = Math.round(x * q) + ',' + Math.round(y * q) + ',' + Math.round(z * q) +
        ',' + Math.round(u * 512) + ',' + Math.round(v * 512);
      let id = map.get(key);
      if (id === undefined) {
        id = verts.length / 3;
        map.set(key, id);
        verts.push(x, y, z);
        uvs.push(u, v);
      }
      idx.push(id);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    out.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    out.setIndex(idx);
    return out;
  }

  // average normals of coincident vertices (removes normal seams at the UV cut)
  function weldNormals(geo) {
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const acc = new Map();
    const q = 1e5;
    for (let i = 0; i < pos.count; i++) {
      const key = Math.round(pos.getX(i) * q) + ',' + Math.round(pos.getY(i) * q) + ',' + Math.round(pos.getZ(i) * q);
      let a = acc.get(key);
      if (!a) { a = [0, 0, 0]; acc.set(key, a); }
      a[0] += nor.getX(i); a[1] += nor.getY(i); a[2] += nor.getZ(i);
    }
    for (let i = 0; i < pos.count; i++) {
      const key = Math.round(pos.getX(i) * q) + ',' + Math.round(pos.getY(i) * q) + ',' + Math.round(pos.getZ(i) * q);
      const a = acc.get(key);
      const len = Math.hypot(a[0], a[1], a[2]) || 1;
      nor.setXYZ(i, a[0] / len, a[1] / len, a[2] / len);
    }
    nor.needsUpdate = true;
  }

  function mergeGeos(list) {
    const pos = [], idx = [];
    let base = 0;
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) pos.push(p.getX(k), p.getY(k), p.getZ(k));
      const ix = g.index;
      if (ix) {
        for (let k = 0; k < ix.count; k++) idx.push(base + ix.getX(k));
      } else {
        for (let k = 0; k < p.count; k++) idx.push(base + k);
      }
      base += p.count;
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setIndex(idx);
    out.computeVertexNormals();
    return out;
  }

  /* ------------------------------------------------------------------ *
   *  module cache (shared across all instances of every model)
   * ------------------------------------------------------------------ */
  let C = null;
  function cache(kit) {
    if (C && C.mat === kit.MAT) return C;
    C = {
      mat: kit.MAT,
      kit,
      astMat: null,
      astVariants: null,
      oreMats: null,
      crystalGeos: null,
      iceMat: null,
      iceCoreMat: null,
      derMat: null,
      derHazardMap: null,
      pickup: null,
    };
    return C;
  }

  /* ------------------------------------------------------------------ *
   *  ASTEROID
   * ------------------------------------------------------------------ */
  function makeOreCluster(kit, seed, shards) {
    const rnd = kit.seeded(seed);
    const parts = [];
    const m4 = new T.Matrix4();
    const eul = new T.Euler();
    const q = new T.Quaternion();
    for (let s = 0; s < shards; s++) {
      const height = 0.52 + rnd(0.72);
      const rad = 0.085 + rnd(0.1);
      const sides = 5;
      const ringY = [0, height * 0.46, height * 0.8];
      const ringR = [1, 0.72 + rnd(0.22), 0.34 + rnd(0.16)];
      const positions = [], indices = [];
      for (let ri = 0; ri < ringY.length; ri++) {
        const y = ringY[ri];
        const rr = rad * ringR[ri];
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * TAU + (ri % 2 ? 0.16 : 0) + rnd(0.1);
          const jr = rr * (0.72 + rnd(0.56));
          positions.push(Math.cos(a) * jr, y + (rnd(0.06) - 0.03) * height, Math.sin(a) * jr);
        }
      }
      const tip = positions.length / 3;
      positions.push(rnd(0.04) - 0.02, height * (0.98 + rnd(0.06)), rnd(0.04) - 0.02);
      for (let ri = 0; ri < ringY.length - 1; ri++) {
        for (let k = 0; k < sides; k++) {
          const a = ri * sides + k;
          const b = ri * sides + ((k + 1) % sides);
          const c = (ri + 1) * sides + k;
          const d = (ri + 1) * sides + ((k + 1) % sides);
          indices.push(a, c, b, b, c, d);
        }
      }
      const last = (ringY.length - 1) * sides;
      for (let k = 0; k < sides; k++) indices.push(last + k, tip, last + ((k + 1) % sides));

      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      eul.set(rnd(0.55) - 0.275, rnd(TAU), rnd(0.55) - 0.275);
      q.setFromEuler(eul);
      m4.makeRotationFromQuaternion(q);
      m4.setPosition(rnd(0.22) - 0.11, 0, rnd(0.22) - 0.11);
      g.applyMatrix4(m4);
      parts.push(g);
    }
    return mergeGeos(parts);
  }

  function makeAsteroidVariant(kit, seed) {
    const rnd = kit.seeded(seed);
    const ox = rnd(80) - 40, oy = rnd(80) - 40, oz = rnd(80) - 40;
    const sx = 0.83 + rnd(0.34);
    const sy = 0.77 + rnd(0.4);
    const sz = 0.83 + rnd(0.34);
    const phase = rnd(TAU);

    const craters = [];
    const tmpA = new T.Vector3();
    const tmpB = new T.Vector3();
    const addCrater = (dir, r, depth, rim, ore) => {
      const n = dir.clone().normalize();
      tmpA.set(Math.abs(n.y) < 0.86 ? 0 : 1, Math.abs(n.y) < 0.86 ? 1 : 0, 0);
      const tx = new T.Vector3().crossVectors(n, tmpA).normalize();
      const bx = new T.Vector3().crossVectors(n, tx).normalize();
      craters.push({
        x: n.x, y: n.y, z: n.z,
        tx: tx.x, ty: tx.y, tz: tx.z,
        bx: bx.x, by: bx.y, bz: bx.z,
        r, d: depth, rim,
        rays: 5 + ((rnd(6)) | 0),
        ph: rnd(TAU),
        cosOut: Math.cos(Math.min(Math.PI, r * 2.3)),
        ore: !!ore,
      });
    };

    // evenly-ish spread ore anchors around the rock
    const anchors = [];
    const baseAngles = [0.45, 2.25, 3.7, 5.15];
    for (let i = 0; i < 4; i++) {
      const a = baseAngles[i] + rnd(0.65) - 0.325;
      const ey = rnd(0.85) - 0.22;
      const sr = Math.sqrt(Math.max(0.02, 1 - ey * ey));
      const dir = new T.Vector3(Math.cos(a) * sr, ey, Math.sin(a) * sr).normalize();
      addCrater(dir, 0.115 + rnd(0.06), 0.032 + rnd(0.016), 0.011 + rnd(0.006), true);
      anchors.push({ dir });
    }

    // big impact + medium/small craters
    for (let i = 0; i < 9; i++) {
      const th = rnd(TAU), ph = Math.acos(2 * rnd() - 1);
      const dir = new T.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
      if (i === 0) addCrater(dir, 0.31 + rnd(0.12), 0.086 + rnd(0.034), 0.03 + rnd(0.014));
      else if (i < 3) addCrater(dir, 0.17 + rnd(0.1), 0.04 + rnd(0.024), 0.015 + rnd(0.008));
      else addCrater(dir, 0.075 + rnd(0.085), 0.014 + rnd(0.02), 0.005 + rnd(0.007));
    }

    // radius + surface details at a unit direction
    // a large sheared-off face: keeps the silhouette from reading as a ball
    const cutDir = new T.Vector3(rnd(2) - 1, rnd(1.6) - 0.8, rnd(2) - 1).normalize();
    const cutOff = 0.5 + rnd(0.12);

    const evalRock = (v) => {
      const n1 = fbm(v.x * 1.14 + ox, v.y * 1.14 + oy, v.z * 1.14 + oz, 3);
      const n2 = ridged(v.x * 3.35 - ox, v.y * 3.35 + oy, v.z * 3.35 - oz, 3);
      const n3 = vnoise(v.x * 13.0 + oz, v.y * 13.0 - ox, v.z * 13.0 + oy);
      let r = 1.0
        + (n1 - 0.5) * 0.74
        + (n2 - 0.5) * 0.165
        + (n3 - 0.5) * 0.02;
      // terraces / stratified cliff shelves
      const layer = Math.round(n1 * 4) / 4;
      r += (layer - n1) * 0.11;
      // large sheared face with a sharp edge
      const pd = v.x * cutDir.x + v.y * cutDir.y + v.z * cutDir.z - cutOff;
      if (pd > 0) r -= pd * 0.52 + pd * pd * 0.35;
      // hairline fracture trenches
      const faultN = fbm(v.x * 3.1 + 11.3, v.y * 3.1 - 4.7, v.z * 3.1 + 8.1, 2);
      const crack = Math.max(0, 1 - Math.abs(faultN - 0.5) * 26);
      r -= crack * crack * 0.034;

      let crater = 0, dust = 0, ray = 0;
      for (let ci = 0; ci < craters.length; ci++) {
        const c = craters[ci];
        const dot = v.x * c.x + v.y * c.y + v.z * c.z;
        if (dot < c.cosOut) continue;
        const ang = Math.acos(dot > 1 ? 1 : dot);
        const t = ang / c.r;
        if (t < 1) {
          // flat-ish floor, steep wall, crisp raised lip
          const floor = 1 - smoothstep(0.4, 0.985, t);
          r -= c.d * floor;
          const rr = Math.exp(-Math.pow((t - 0.99) / 0.075, 2));
          r += c.rim * rr;
          crater = Math.max(crater, floor * 0.9 + (1 - t) * 0.1);
          if (rr > 0.3) dust = Math.max(dust, rr);
        } else if (t < 2.25) {
          const e = Math.exp(-(t - 1) * 2.7);
          const a = Math.atan2(
            v.x * c.tx + v.y * c.ty + v.z * c.tz,
            v.x * c.bx + v.y * c.by + v.z * c.bz
          );
          const rayv = Math.pow(0.5 + 0.5 * Math.sin(a * c.rays + c.ph), 7);
          r += c.rim * 0.19 * e * (0.25 + 0.75 * rayv);
          dust = Math.max(dust, rayv * e * 0.5);
          ray = Math.max(ray, rayv * e);
        }
      }
      return { r, n1, n2, n3, crack, crater, dust, ray };
    };

    // anchor base points on the final displaced surface
    const anchorPts = [];
    const SX2 = sx * sx, SY2 = sy * sy, SZ2 = sz * sz;
    for (let i = 0; i < anchors.length; i++) {
      const d = anchors[i].dir;
      const e = evalRock(d);
      const rr = Math.max(0.56, e.r);
      const p = new T.Vector3(d.x * rr * sx, d.y * rr * sy, d.z * rr * sz);
      const n = new T.Vector3(d.x / SX2, d.y / SY2, d.z / SZ2).normalize();
      // ore veins are tied to the anchor directions; must recompute in the loop too
      const a = anchors[i];
      a.p = p;
      a.n = n;
      a.cosOut = Math.cos(0.72);
      a.ph = rnd(TAU);
      a.rays = 7 + ((rnd(5)) | 0);
      anchorPts.push(p);
    }

    // ore crack glow (in local radius-1 space)
    const oreAt = (v) => {
      let core = 0, crack = 0;
      for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i];
        const dot = v.x * a.dir.x + v.y * a.dir.y + v.z * a.dir.z;
        if (dot < a.cosOut) continue;
        const ang = Math.acos(dot > 1 ? 1 : dot);
        const g = Math.exp(-(ang / 0.115) * (ang / 0.115));
        if (g > core) core = g;
        // radial fissures around the pocket
        const u = new T.Vector3().crossVectors(
          a.dir,
          Math.abs(a.dir.y) < 0.86 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0)
        ).normalize();
        const w = new T.Vector3().crossVectors(a.dir, u).normalize();
        const aa = Math.atan2(v.dot(w), v.dot(u));
        const rv = Math.pow(0.5 + 0.5 * Math.sin(aa * a.rays + a.ph), 9);
        const band = Math.exp(-Math.pow((ang - 0.19) / 0.09, 2));
        const cc = rv * band;
        if (cc > crack) crack = cc;
      }
      return { core, crack };
    };

    const base = new T.IcosahedronGeometry(1, 31);
    const geo = weldGeometry(base);
    base.dispose();
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const v = new T.Vector3();
    const warm = [0.585, 0.525, 0.435];
    const cool = [0.375, 0.415, 0.475];
    const dark = [0.135, 0.13, 0.125];
    const veinCol = [0.82, 0.79, 0.67];
    const violet = [0.72, 0.42, 1.0];
    const violetHot = [1.45, 0.72, 2.2];

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const e = evalRock(v);
      const rr = Math.max(0.54, e.r);
      const px = v.x * rr * sx, py = v.y * rr * sy, pz = v.z * rr * sz;
      pos.setXYZ(i, px, py, pz);

      // --- stratified rock colour -------------------------------------
      const bandT = 0.5 + 0.5 * Math.sin(v.y * 16.5 + e.n1 * 4.4 + phase);
      let col = mix3(cool, warm, bandT);
      const seam = smoothstep(0.16, 0.0, bandT);
      const pn = fbm(v.x * 5.4 + 31.7, v.y * 5.4 - 17.3, v.z * 5.4 + 7.9, 2);
      const patch = smoothstep(0.557, 0.71, pn);
      col = mix3(col, dark, patch * 0.62);
      // bright mineral veins: thin, slightly irregular
      const vn = fbm(v.x * 7.6 - 9.1, v.y * 7.6 + 13.7, v.z * 7.6 - 21.3, 2);
      const vein = Math.max(0, 1 - Math.abs(vn - 0.535) * 23);
      col = mix3(col, veinCol, Math.min(1, vein * 0.8 + vein * vein * 0.5));
      // granular speckle
      const sp = (e.n3 - 0.5) * 0.16;
      col[0] += sp; col[1] += sp; col[2] += sp;
      // crater floors darker, rims / ejecta bright with fresh dust
      col[0] *= 1 - e.crater * 0.5; col[1] *= 1 - e.crater * 0.48; col[2] *= 1 - e.crater * 0.43;
      const dust = Math.min(1, e.dust);
      col = mix3(col, [0.92, 0.885, 0.79], dust * 0.68);
      col[0] *= 1 - seam * 0.22; col[1] *= 1 - seam * 0.21; col[2] *= 1 - seam * 0.2;
      col[0] *= 1 - e.crack * 0.42; col[1] *= 1 - e.crack * 0.4; col[2] *= 1 - e.crack * 0.36;

      // --- ore pocket stain + glowing fissures ------------------------
      const ore = oreAt(v);
      if (ore.core > 0.001) {
        const g = Math.min(1, ore.core);
        col = mix3(col, violet, g * 0.72);
        col[0] += violetHot[0] * ore.crack * 0.55;
        col[1] += violetHot[1] * ore.crack * 0.55;
        col[2] += violetHot[2] * ore.crack * 0.55;
      }
      colors[i * 3] = col[0];
      colors[i * 3 + 1] = col[1];
      colors[i * 3 + 2] = col[2];
    }

    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    weldNormals(geo);
    geo.computeBoundingSphere();
    geo.userData.anchors = anchors;
    return geo;
  }

  function ensureAsteroids(kit) {
    const c = cache(kit);
    if (c.astVariants) return c;
    const map = kit.TEX.rock.clone();
    map.needsUpdate = true;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(2.6, 2.6);
    map.anisotropy = 8;
    const mat = new T.MeshStandardMaterial({
      color: 0x827c72,
      map,
      bumpMap: map,
      bumpScale: 0.62,
      metalness: 0.02,
      roughness: 0.96,
      vertexColors: true,
      envMapIntensity: 0.28,
    });
    c.astMat = mat;
    c.astVariants = [];
    for (let i = 0; i < 8; i++) c.astVariants.push(makeAsteroidVariant(kit, 11 + i * 97));

    const mkOre = (color, emissive) => new T.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity: 1.7,
      metalness: 0.28,
      roughness: 0.22,
      flatShading: true,
      envMapIntensity: 0.7,
    });
    c.oreMats = [mkOre(0x1c0b38, 0x6a2fff), mkOre(0x06202a, 0x25c8ff)];
    c.crystalGeos = [
      makeOreCluster(kit, 301, 4),
      makeOreCluster(kit, 733, 3),
      makeOreCluster(kit, 977, 5),
    ];
    return c;
  }

  NS.asteroid = function (kit, a, index) {
    const c = ensureAsteroids(kit);
    const group = new T.Group();
    const variant = c.astVariants[((index | 0) % 8 + 8) % 8];
    const mesh = new T.Mesh(variant, c.astMat);
    group.add(mesh);

    const anchors = variant.userData.anchors;
    const crystals = [];
    const rnd = kit.seeded((index | 0) * 7919 + 17);
    for (let i = 0; i < 4; i++) {
      const a0 = anchors[i];
      const cluster = c.crystalGeos[(i + index) % 3];
      const cs = 0.16 + rnd(0.12);
      const m = new T.Mesh(cluster, c.oreMats[i % 2]);
      m.position.copy(a0.p).multiplyScalar(0.982);
      const q = new T.Quaternion().setFromUnitVectors(UP, a0.n);
      const tilt = new T.Quaternion().setFromEuler(new T.Euler(rnd(0.4) - 0.2, rnd(TAU), rnd(0.4) - 0.2));
      m.quaternion.copy(q).multiply(tilt);
      m.scale.set(cs * (0.8 + rnd(0.45)), cs * (1.15 + rnd(0.85)), cs * (0.8 + rnd(0.45)));
      m.visible = i < (a.ore || 0);
      group.add(m);
      crystals.push(m);
    }

    // very soft ore aura, one sprite for the whole rock
    if ((a.ore || 0) > 0) {
      const aura = kit.makeGlowSprite(0x9a5bff, 1.5, 0.16);
      aura.position.copy(anchors[0].p).multiplyScalar(1.05);
      group.add(aura);
    }

    group.scale.setScalar(a.r * 1.02);
    const tiltX = a.rot * 0.6 + ((index | 0) * 0.37);
    const tiltZ = a.rot * 0.3;
    group.rotation.set(tiltX, -a.rot, tiltZ);
    group.userData.ast = { mesh, crystals, tiltX, tiltZ };
    return group;
  };

  /* ------------------------------------------------------------------ *
   *  DERELICT — broken freighter, length ~42
   * ------------------------------------------------------------------ */
  function tearOffset(th, seed) {
    const n = vnoise(th * 2.1 + seed, 1.0, 3.3) * 2 - 1;
    return (Math.sin(th * 3.3 + seed) * 0.62 + Math.sin(th * 8.1 + seed * 0.13) * 0.38 + n * 0.7) * 1.15;
  }

  // generic open hull shell: elliptical cross section around X, missing arc on +Z,
  // ragged tearing at one end, vertex colours carry plating + soot.
  function hullSectionGeo(kit, cfg) {
    const nX = cfg.nX || 18, nV = cfg.nV || 30;
    const positions = [], uvs = [], colors = [], indices = [];
    const seed = cfg.seed || 1;
    for (let i = 0; i <= nX; i++) {
      const u = i / nX;
      const x0 = cfg.x0 + (cfg.x1 - cfg.x0) * u;
      const ryn = cfg.ry0 + (cfg.ry1 - cfg.ry0) * u;
      const rzn = cfg.rz0 + (cfg.rz1 - cfg.rz0) * u;
      const tear = cfg.tearStart ? Math.pow(1 - u, 2.6) : cfg.tearEnd ? Math.pow(u, 2.6) : 0;
      for (let j = 0; j <= nV; j++) {
        const v = j / nV;
        const th = cfg.theta0 + cfg.thetaLen * v;
        const nA = vnoise(th * 2.1 + seed, u * 4.0, seed * 0.7) * 2 - 1;
        const jag = tearOffset(th, seed);
        const x = x0 + jag * tear * (cfg.tearAmp || 1.15);
        const flare = 1 + tear * (cfg.flare || 0.055) * nA;
        const dent = 1 + (vnoise(u * 9 + seed, th * 3.0, 0.3) * 2 - 1) * 0.02;
        const y = Math.cos(th) * ryn * flare * dent;
        const z = Math.sin(th) * rzn * flare * dent;
        positions.push(x, y, z);
        uvs.push(v * 1.65, (x - cfg.uvX) / 10.5);
        const plate = 0.44 + 0.55 * vnoise(u * 7 + seed, th * 2.0, 1.7);
        const oxideN = vnoise(u * 3.4 + seed * 1.7, th * 1.6, 8.3);
        const oxide = smoothstep(0.5, 0.73, oxideN);
        const cold = smoothstep(0.56, 0.8, vnoise(u * 4.6 - seed, th * 3.2 + seed, 6.1));
        const sootN = vnoise(u * 5 + seed * 2, th * 2.6, 4.4);
        const soot = clamp01(tear * 1.9 * (0.25 + 0.75 * sootN) + Math.max(0, sootN - 0.6) * 1.4);
        let cr = plate * 0.6 + oxide * 0.3 + cold * 0.02;
        let cg = plate * 0.56 + oxide * 0.12 + cold * 0.05;
        let cb = plate * 0.54 + oxide * 0.015 + cold * 0.12;
        cr *= 1 - soot * 0.82; cg *= 1 - soot * 0.85; cb *= 1 - soot * 0.83;
        colors.push(cr, cg, cb);
      }
    }
    for (let i = 0; i < nX; i++) {
      for (let j = 0; j < nV; j++) {
        const a = i * (nV + 1) + j;
        const b = a + nV + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  // jagged lip following the torn edge of a hull section
  function hullEdgeGeo(kit, cfg, atStart) {
    const seed = cfg.seed || 1;
    const pts = [];
    const u = atStart ? 0 : 1;
    const ryn = atStart ? cfg.ry0 : cfg.ry1;
    const rzn = atStart ? cfg.rz0 : cfg.rz1;
    const x0 = atStart ? cfg.x0 : cfg.x1;
    const samples = 40;
    for (let j = 0; j <= samples; j++) {
      const th = cfg.theta0 + cfg.thetaLen * (j / samples);
      const nA = vnoise(th * 2.1 + seed, u * 4.0, seed * 0.7) * 2 - 1;
      const flare = 1 + 0.055 * nA;
      const dent = 1 + (vnoise(u * 9 + seed, th * 3.0, 0.3) * 2 - 1) * 0.02;
      pts.push(new T.Vector3(
        x0 + tearOffset(th, seed) * (cfg.tearAmp || 1.15),
        Math.cos(th) * ryn * flare * dent,
        Math.sin(th) * rzn * flare * dent
      ));
    }
    const curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
    return new T.TubeGeometry(curve, 52, 0.15, 4, false);
  }

  function tornPlateGeo(kit, seed, w, h) {
    const rnd = kit.seeded(seed);
    const shape = new T.Shape();
    const n = 5;
    shape.moveTo(-w * 0.5, -h * 0.5);
    for (let i = 0; i < n; i++) {
      const x = -w * 0.5 + (i + 1) * (w / (n + 1));
      shape.lineTo(x + rnd(0.35) - 0.17, h * (0.25 + rnd(0.32)));
    }
    shape.lineTo(w * 0.5, h * 0.5);
    shape.lineTo(w * 0.5, -h * 0.5);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, {
      depth: 0.18, bevelEnabled: true, bevelThickness: 0.06,
      bevelSize: 0.05, bevelSegments: 1, curveSegments: 1,
    });
    geo.translate(0, 0, -0.09);
    return geo;
  }

  function derelictHullTexture(kit) {
    const W = 1024, H = 512;
    const cv = kit.makeCanvas(W, H);
    const x = cv.getContext('2d');
    const rnd = kit.seeded(9931);
    const base = x.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, '#5a5147');
    base.addColorStop(0.45, '#48433d');
    base.addColorStop(0.75, '#3f3e3c');
    base.addColorStop(1, '#343638');
    x.fillStyle = base;
    x.fillRect(0, 0, W, H);
    // plating blocks
    for (let i = 0; i < 120; i++) {
      const w = 34 + rnd(180), h = 22 + rnd(96);
      const px = rnd(W), py = rnd(H);
      const tone = rnd();
      x.fillStyle = tone < 0.45
        ? 'rgba(8,10,12,' + (0.07 + rnd(0.15)) + ')'
        : tone < 0.75
          ? 'rgba(168,170,164,' + (0.025 + rnd(0.055)) + ')'
          : 'rgba(74,48,30,' + (0.05 + rnd(0.1)) + ')';
      x.fillRect(px, py, w, h);
      x.strokeStyle = 'rgba(6,8,10,' + (0.3 + rnd(0.3)) + ')';
      x.lineWidth = 1 + rnd(1.2);
      x.strokeRect(px, py, w, h);
      // rivets on some panel borders
      if (rnd() < 0.4) {
        x.fillStyle = 'rgba(12,18,24,.5)';
        const ry0 = py + 4;
        const n = Math.max(2, (w / 26) | 0);
        for (let r = 0; r < n; r++) {
          x.beginPath();
          x.arc(px + 5 + r * (w / n), ry0, 1.3, 0, TAU);
          x.fill();
        }
      }
    }
    // long structural seams
    for (let i = 0; i < 22; i++) {
      const py = (i / 22) * H + rnd(8);
      x.strokeStyle = 'rgba(8,14,20,.5)';
      x.lineWidth = 1.4 + rnd(1.4);
      x.beginPath(); x.moveTo(0, py); x.lineTo(W, py); x.stroke();
      x.strokeStyle = 'rgba(190,192,180,.08)';
      x.lineWidth = 1;
      x.beginPath(); x.moveTo(0, py + 1.6); x.lineTo(W, py + 1.6); x.stroke();
    }
    for (let i = 0; i < 15; i++) {
      const px = (i / 15) * W + rnd(20);
      x.strokeStyle = 'rgba(8,14,20,.4)';
      x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H); x.stroke();
    }
    // grime streaks and rust runs
    for (let i = 0; i < 130; i++) {
      const px = rnd(W), py = rnd(H);
      const w = 1 + rnd(4), h = 8 + rnd(74);
      const rust = rnd() < 0.22;
      x.fillStyle = rust
        ? 'rgba(128,66,30,' + (0.08 + rnd(0.16)) + ')'
        : 'rgba(6,8,10,' + (0.07 + rnd(0.13)) + ')';
      x.fillRect(px, py, w, h);
    }
    // scratches
    for (let i = 0; i < 90; i++) {
      const px = rnd(W), py = rnd(H);
      x.strokeStyle = rnd() < 0.55 ? 'rgba(198,196,180,.09)' : 'rgba(6,8,10,.3)';
      x.lineWidth = 0.7 + rnd(1);
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + rnd(40) - 8, py + rnd(18) - 9); x.stroke();
    }
    // faded hazard block
    x.save();
    x.translate(W * 0.06, H * 0.7);
    x.rotate(-0.03);
    for (let i = 0; i < 9; i++) {
      x.fillStyle = i % 2 ? 'rgba(178,104,34,.13)' : 'rgba(6,8,10,.2)';
      x.fillRect(i * 26, 0, 26, 40);
    }
    x.restore();
    // burn blotches
    for (let i = 0; i < 16; i++) {
      const px = rnd(W), py = rnd(H), r = 20 + rnd(90);
      const gr = x.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, 'rgba(4,4,4,.32)');
      gr.addColorStop(0.6, 'rgba(12,10,8,.16)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    // dim stencil stripes (white only as sparse markings)
    x.save();
    x.globalAlpha = 0.22;
    x.fillStyle = '#d8dad2';
    x.fillRect(W * 0.31, H * 0.16, W * 0.10, 7);
    x.fillRect(W * 0.31, H * 0.16 + 13, W * 0.05, 3);
    x.fillRect(W * 0.72, H * 0.82, W * 0.08, 5);
    x.restore();
    const t = kit.canvasTexture(cv, true, true);
    t.anisotropy = 8;
    return t;
  }

  function ensureDerelict(kit) {
    const c = cache(kit);
    if (c.derMat) return c;
    c.derTex = derelictHullTexture(kit);
    c.derMat = new T.MeshPhysicalMaterial({
      color: 0x847a6e,
      map: c.derTex,
      bumpMap: c.derTex,
      bumpScale: 0.55,
      metalness: 0.68,
      roughness: 0.54,
      clearcoat: 0.1,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.9,
      vertexColors: true,
      side: T.DoubleSide,
    });
    c.derBowCfg = {
      x0: 5.0, x1: 20.4, ry0: 4.5, ry1: 2.7, rz0: 6.6, rz1: 3.3,
      theta0: Math.PI * 0.29, thetaLen: Math.PI * 1.2, seed: 21,
      tearStart: true, tearEnd: false, uvX: -22, nX: 22, nV: 38, tearAmp: 2.0,
    };
    c.derAftCfg = {
      x0: -20.4, x1: -5.0, ry0: 5.1, ry1: 5.7, rz0: 7.5, rz1: 7.0,
      theta0: Math.PI * 0.17, thetaLen: Math.PI * 1.24, seed: 67,
      tearStart: false, tearEnd: true, uvX: -22, nX: 22, nV: 38, tearAmp: 2.2,
    };
    c.rustMat = new T.MeshStandardMaterial({
      color: 0x5f3a26, metalness: 0.35, roughness: 0.88, envMapIntensity: 0.5,
    });
    c.emberMat = new T.MeshBasicMaterial({ color: 0xff5a22 });
    return c;
  }

  function addRibs(kit, parent, list, mat) {
    const fullGeo = kit.cached('deb.ribFull', () => {
      const g = new T.TorusGeometry(1, 0.048, 4, 34);
      g.rotateY(Math.PI / 2);
      return g;
    });
    const partGeo = kit.cached('deb.ribPart', () => {
      const g = new T.TorusGeometry(1, 0.05, 4, 24, Math.PI * 1.28);
      g.rotateY(Math.PI / 2);
      return g;
    });
    const full = [], part = [];
    list.forEach((r, i) => {
      const m = new T.Matrix4();
      const q = new T.Quaternion().setFromEuler(new T.Euler(r.tx || 0, 0, r.tz || 0));
      m.compose(new T.Vector3(r.x, r.y || 0, r.z || 0), q, new T.Vector3(1, r.ry, r.rz));
      if (r.broken) part.push(m); else full.push(m);
    });
    [['full', fullGeo, full], ['part', partGeo, part]].forEach(([name, geo, arr]) => {
      if (!arr.length) return;
      const im = new T.InstancedMesh(geo, mat, arr.length);
      arr.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      if (im.computeBoundingSphere) im.computeBoundingSphere();
      parent.add(im);
    });
  }

  // Collapse every static mesh sharing a material into one draw call.
  // Instanced meshes and sprites are left alone. Used for background props.
  function flattenStatic(root) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert();
    const groups = new Map();
    const victims = [];
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSprite) return;
      if (!o.geometry || !o.material || Array.isArray(o.material)) return;
      if (o.material.isSpriteMaterial) return;
      let grp = groups.get(o.material.uuid);
      if (!grp) { grp = { mat: o.material, items: [] }; groups.set(o.material.uuid, grp); }
      grp.items.push({ geo: o.geometry, m: new T.Matrix4().multiplyMatrices(inv, o.matrixWorld) });
      victims.push(o);
    });
    victims.forEach((o) => { if (o.parent) o.parent.remove(o); });
    groups.forEach((grp) => {
      const pos = [], nor = [], uvs = [], cols = [], idx = [];
      const useColor = !!grp.mat.vertexColors;
      let off = 0;
      grp.items.forEach((it) => {
        const g = it.geo.clone();
        g.applyMatrix4(it.m);
        const p = g.attributes.position;
        const n = g.attributes.normal;
        const u = g.attributes.uv;
        const c = g.attributes.color;
        for (let i = 0; i < p.count; i++) {
          pos.push(p.getX(i), p.getY(i), p.getZ(i));
          if (n) nor.push(n.getX(i), n.getY(i), n.getZ(i)); else nor.push(0, 1, 0);
          uvs.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
          if (useColor) {
            cols.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1);
          }
        }
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) idx.push(off + g.index.getX(i));
        } else {
          for (let i = 0; i < p.count; i++) idx.push(off + i);
        }
        off += p.count;
        g.dispose();
      });
      const merged = new T.BufferGeometry();
      merged.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      merged.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      merged.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      if (useColor) merged.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
      merged.setIndex(idx);
      merged.computeBoundingSphere();
      merged.userData.owned = true;
      root.add(new T.Mesh(merged, grp.mat));
    });
  }

  NS.derelict = function (kit, d) {
    const box = kit.box;
    const c = ensureDerelict(kit);
    const rnd = kit.seeded(Math.floor((d.phase || 0) * 1000) + 41);
    const phase = d.phase || 0;
    const g = new T.Group();

    const bowGeo = kit.cached('deb.derBowGeo', () => hullSectionGeo(kit, c.derBowCfg));
    const aftGeo = kit.cached('deb.derAftGeo', () => hullSectionGeo(kit, c.derAftCfg));
    const bowEdge = kit.cached('deb.derBowEdge', () => hullEdgeGeo(kit, c.derBowCfg, true));
    const aftEdge = kit.cached('deb.derAftEdge', () => hullEdgeGeo(kit, c.derAftCfg, false));

    const bowG = new T.Group();
    bowG.add(new T.Mesh(bowGeo, c.derMat));
    const be = new T.Mesh(bowEdge, kit.MAT.steel);
    bowG.add(be);
    g.add(bowG);

    const aftG = new T.Group();
    aftG.position.set(0, -0.85, 1.7);
    aftG.rotation.set(0.02, 0.11, -0.045);
    aftG.add(new T.Mesh(aftGeo, c.derMat));
    const ae = new T.Mesh(aftEdge, kit.MAT.steel);
    aftG.add(ae);
    g.add(aftG);

    /* ---- exposed skeleton in the break -------------------------------- */
    const ribs = [];
    [-18, -14, -10, -6.2, -3.8, -1.3, 1.2, 3.7, 6.2, 10, 14, 17.5].forEach((x, i) => {
      const inGap = x > -5.4 && x < 5.4;
      const t = x < 0 ? clamp01((x + 20.4) / 15.4) : clamp01((x - 5.0) / 15.4);
      const ry = inGap ? 5.35 : (x < 0 ? 5.1 + 0.6 * t : 4.5 - 1.8 * t);
      const rz = inGap ? 7.05 : (x < 0 ? 7.5 - 0.5 * t : 6.6 - 3.3 * t);
      ribs.push({
        x, y: x < -5 ? -0.4 : 0, ry: ry * 0.93, rz: rz * 0.93,
        broken: (i === 1 || i === 4 || i === 8 || i === 9),
        tx: (rnd(0.3) - 0.15), tz: (rnd(0.26) - 0.13),
      });
    });
    addRibs(kit, g, ribs, kit.MAT.hullGun);

    // spine beams emerging from both halves, plus cross braces in the gap
    const keel = box(21.0, 1.5, 2.4, kit.MAT.hullCarbon);
    keel.position.set(-10.2, -2.2, 0.4);
    g.add(keel);
    const keel2 = box(20.6, 1.5, 2.4, kit.MAT.hullCarbon);
    keel2.position.set(11.0, -2.0, 0.2);
    keel2.rotation.z = 0.02;
    g.add(keel2);
    [-1.4, 1.0].forEach((x, i) => {
      const strut = box(0.8, 6.8, 0.8, kit.MAT.steel);
      strut.position.set(x, -0.2 + i * 0.4, (i ? 2.6 : -2.4));
      strut.rotation.x = i ? 0.2 : -0.16;
      g.add(strut);
    });
    // exposed deck layers inside the wound
    [2.8, 0.3, -2.2].forEach((y, i) => {
      const deck = box(9.6, 0.3, 9.2, kit.MAT.hullCarbon);
      deck.position.set(i === 1 ? -0.5 : 0.3, y, 0);
      deck.rotation.z = (i - 1) * 0.045;
      g.add(deck);
    });
    [-4.4, 4.4].forEach((x) => {
      const frame = box(0.42, 6.6, 7.6, kit.MAT.hullGun);
      frame.position.set(x, 0, 0);
      g.add(frame);
    });
    // dim white stencils / identification stripes (the only pale paint left)
    [[12.6, 4.15, 1.8, 3.0], [-12.2, 3.9, -2.6, 2.2], [7.2, 4.3, -2.2, 1.4]].forEach((p) => {
      const st = box(p[3], 0.2, 0.5, kit.MAT.hullPale);
      st.position.set(p[0], p[1], p[2]);
      g.add(st);
    });
    // rusted escape pod still clamped to the flank
    const podBody = new T.Mesh(kit.cached('deb.escBody', () => {
      const q = new T.CylinderGeometry(1.45, 1.45, 3.2, 10, 1, false);
      q.rotateZ(Math.PI / 2);
      return q;
    }), c.rustMat);
    podBody.position.set(-8.2, 2.6, 6.9);
    podBody.rotation.y = 0.22;
    g.add(podBody);
    const podCap = new T.Mesh(kit.cached('deb.escCap', () => new T.SphereGeometry(1.45, 12, 8)), c.rustMat);
    podCap.position.set(-6.75, 2.6, 7.25);
    podCap.scale.set(0.7, 1, 1);
    g.add(podCap);
    const podWin = box(0.9, 0.5, 0.16, kit.MAT.windowDeep);
    podWin.position.set(-7.7, 2.8, 8.32);
    podWin.rotation.y = 0.22;
    g.add(podWin);
    // embers still glowing in the wound
    for (let i = 0; i < 4; i++) {
      const em = box(0.22 + rnd(0.2), 0.12, 0.18, c.emberMat);
      em.position.set(2.6 + rnd(3.4), -0.8 + rnd(3.2), -1.6 + rnd(3.6));
      em.rotation.set(rnd(1.2), rnd(1.2), rnd(1.2));
      g.add(em);
    }

    // copper pipes running through the gap, one bent
    const pipeGeo = kit.cached('deb.pipe', () => {
      const p = new T.CylinderGeometry(1, 1, 1, 7, 1, true);
      p.rotateZ(Math.PI / 2);
      return p;
    });
    const pipes = [
      { x: 0.2, y: 2.9, z: -2.2, len: 7.6, r: 0.32, rot: 0.05 },
      { x: -0.6, y: 2.2, z: 3.4, len: 8.4, r: 0.26, rot: -0.08 },
      { x: 0.5, y: -1.6, z: 2.0, len: 6.8, r: 0.38, rot: 0.12 },
      { x: -0.2, y: -2.6, z: -3.6, len: 7.0, r: 0.24, rot: -0.04 },
    ];
    pipes.forEach((p) => {
      const m = new T.Mesh(pipeGeo, kit.MAT.copper);
      m.position.set(p.x, p.y, p.z);
      m.rotation.z = p.rot;
      m.scale.set(p.len, p.r, p.r);
      g.add(m);
      // severed open end
      const cap = new T.Mesh(pipeGeo, kit.MAT.hullCarbon);
      cap.position.set(p.x + p.len * 0.5, p.y, p.z);
      cap.rotation.z = p.rot;
      cap.scale.set(0.24, p.r * 1.15, p.r * 1.15);
      g.add(cap);
    });
    // bent pipe
    {
      const a = new T.Mesh(pipeGeo, kit.MAT.copper);
      a.position.set(0.9, -2.8, -1.2);
      a.scale.set(3.4, 0.28, 0.28);
      a.rotation.z = 0.5;
      g.add(a);
      const b = new T.Mesh(pipeGeo, kit.MAT.copper);
      b.position.set(2.45, -1.45, -1.2);
      b.scale.set(2.4, 0.28, 0.28);
      b.rotation.z = 1.35;
      g.add(b);
      const joint = new T.Mesh(kit.cached('deb.pipeJoint', () => new T.SphereGeometry(1, 8, 6)), kit.MAT.copper);
      joint.position.set(2.32, -1.25, -1.2);
      joint.scale.setScalar(0.4);
      g.add(joint);
    }

    /* ---- dangling cables --------------------------------------------- */
    const cableMat = kit.MAT.copper;
    [[3.2, 1.6, 4.2, 1.2, -2.4], [-2.6, 1.0, 3.8, -1.1, -3.1], [2.4, -1.9, -3.8, 0.2, -4.4]].forEach((cd, ci) => {
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(cd[0], cd[1], cd[2]),
        new T.Vector3(cd[0] + 0.9, cd[1] - 1.8, cd[2] - 1.0),
        new T.Vector3(cd[3], cd[4], cd[2] - 0.7),
      ]);
      const geo = kit.cached('deb.cable' + ci, () => new T.TubeGeometry(curve, 14, 0.055, 4, false));
      g.add(new T.Mesh(geo, cableMat));
    });

    /* ---- bow: bridge, windows, nose, mast ----------------------------- */
    const bridge = kit.chamfer(7.2, 3.0, 5.4, kit.MAT.hullGun, 0.36);
    bridge.position.set(14.6, 5.6, 0);
    bowG.add(bridge);
    const bridgeBase = kit.chamfer(4.9, 1.1, 3.9, kit.MAT.hullCarbon, 0.2);
    bridgeBase.position.set(14.6, 3.7, 0);
    bowG.add(bridgeBase);
    const win = box(0.14, 0.42, 2.8, kit.MAT.windowDeep);
    win.position.set(18.28, 5.95, 0);
    bowG.add(win);
    const win2 = box(0.14, 0.24, 1.2, kit.MAT.windowWarm);
    win2.position.set(18.29, 5.25, -0.7);
    bowG.add(win2);
    [-1, 1].forEach((s) => {
      const sw = box(3.6, 0.3, 0.13, kit.MAT.windowDeep);
      sw.position.set(15.0, 5.95, s * 2.72);
      bowG.add(sw);
      const pod = kit.chamfer(2.2, 1.5, 1.4, kit.MAT.hullCarbon, 0.18);
      pod.position.set(13.2, 7.15, s * 1.9);
      bowG.add(pod);
    });
    // nose wedge + armour cheeks
    const nose = new T.Mesh(kit.cached('deb.nose', () => {
      const q = new T.CylinderGeometry(0.34, 2.55, 4.8, 8, 1, false);
      q.rotateZ(-Math.PI / 2);
      return q;
    }), kit.MAT.hullGun);
    nose.position.set(22.2, 0, 0);
    nose.scale.z = 1.28;
    bowG.add(nose);
    const noseTip = new T.Mesh(kit.cached('deb.noseTip', () => new T.SphereGeometry(0.52, 10, 8)), kit.MAT.hullGun);
    noseTip.position.set(24.6, 0, 0);
    noseTip.scale.set(1.2, 0.9, 0.9);
    bowG.add(noseTip);
    const dish = new T.Mesh(kit.cached('deb.dish', () => new T.SphereGeometry(1.5, 14, 8, 0, TAU, 0, Math.PI * 0.44)), kit.MAT.hullGun);
    dish.position.set(10.2, 5.2, -1.2);
    dish.rotation.set(1.2, 0.3, -0.5);
    dish.scale.set(1, 0.7, 1);
    bowG.add(dish);
    const dishPost = box(0.22, 1.8, 0.22, kit.MAT.steel);
    dishPost.position.set(10.2, 4.1, -1.1);
    bowG.add(dishPost);
    [-1, 1].forEach((s) => {
      const cheek = kit.chamfer(4.2, 0.7, 2.4, kit.MAT.hullGun, 0.2);
      cheek.position.set(18.4, s * 1.55, s * 3.1);
      cheek.rotation.x = s * 0.22;
      bowG.add(cheek);
      const plate = kit.chamfer(2.8, 0.32, 3.2, c.rustMat, 0.12);
      plate.position.set(9.5 + s * 0.6, 3.9 + s * 0.2, s * 4.6);
      plate.rotation.x = s * 0.4;
      plate.rotation.z = s * 0.1;
      bowG.add(plate);
    });
    // broken mast
    const mast = new T.Mesh(kit.cached('deb.mast', () => new T.CylinderGeometry(0.07, 0.12, 5.4, 5)), kit.MAT.steel);
    mast.position.set(16.4, 8.2, 1.2);
    mast.rotation.z = 0.34;
    mast.rotation.x = -0.18;
    bowG.add(mast);
    const mastTip = new T.Mesh(kit.cached('deb.mastTip', () => new T.SphereGeometry(0.3, 8, 6)), kit.MAT.navRed);
    mastTip.position.set(17.25, 10.7, 1.35);
    bowG.add(mastTip);

    /* ---- aft: dead engine block -------------------------------------- */
    const eng = kit.chamfer(5.4, 9.0, 9.6, kit.MAT.hullGun, 0.5);
    eng.position.set(-21.2, 0.2, 0);
    aftG.add(eng);
    const engFin = kit.chamfer(4.0, 0.6, 7.2, kit.MAT.hullCarbon, 0.14);
    engFin.position.set(-19.6, 4.7, 0);
    aftG.add(engFin);
    const nozzleGeo = kit.cached('deb.nozzle', () => {
      const q = new T.CylinderGeometry(1.45, 2.25, 3.4, 10, 1, true);
      q.rotateZ(Math.PI / 2);
      return q;
    });
    const nozzleIn = kit.cached('deb.nozzleIn', () => {
      const q = new T.CylinderGeometry(1.15, 1.75, 3.1, 10, 1, false);
      q.rotateZ(Math.PI / 2);
      return q;
    });
    [-2.9, 0, 2.9].forEach((z, i) => {
      const n = new T.Mesh(nozzleGeo, kit.MAT.hullGun);
      n.position.set(-24.2, 0.2, z);
      if (i === 2) { n.rotation.z = 0.22; n.rotation.y = 0.2; n.position.y = -0.2; }
      aftG.add(n);
      const inn = new T.Mesh(nozzleIn, kit.MAT.hullCarbon);
      inn.position.copy(n.position);
      inn.rotation.copy(n.rotation);
      inn.position.x += 0.1;
      aftG.add(inn);
      const ring = new T.Mesh(kit.cached('deb.engRing', () => new T.TorusGeometry(1.9, 0.16, 5, 18)), kit.MAT.copper);
      ring.position.set(-26.0, n.position.y, z);
      ring.rotation.y = Math.PI / 2;
      if (i === 2) { ring.rotation.z = 0.22; ring.rotation.y = 0.2 + Math.PI / 2; }
      aftG.add(ring);
    });
    // torn-off engine fragment drifting astern
    const frag = kit.chamfer(2.4, 1.4, 1.4, kit.MAT.hullGun, 0.2);
    frag.position.set(-27.2, -2.4, 5.2);
    frag.rotation.set(0.8, 0.4, 0.9);
    g.add(frag);

    /* ---- torn armour plates hanging at the wound ---------------------- */
    const plateGeo = kit.cached('deb.plate1', () => tornPlateGeo(kit, 31, 6.2, 3.4));
    const plateGeo2 = kit.cached('deb.plate2', () => tornPlateGeo(kit, 91, 4.6, 2.8));
    const torn = [
      { g: plateGeo, x: 3.1, y: 2.3, z: 4.9, rx: 0.4, ry: -0.2, rz: 0.7, mat: c.rustMat },
      { g: plateGeo2, x: 2.3, y: -2.1, z: -4.4, rx: -0.5, ry: 0.4, rz: -0.5, mat: kit.MAT.hullGun },
      { g: plateGeo2, x: -3.4, y: 3.3, z: 4.1, rx: 0.3, ry: 0.6, rz: -0.9, mat: kit.MAT.hullGun },
      { g: plateGeo, x: -6.5, y: -3.6, z: 5.2, rx: -0.3, ry: 0.2, rz: 0.4, mat: c.rustMat },
    ];
    torn.forEach((p) => {
      const m = new T.Mesh(p.g, p.mat);
      m.position.set(p.x, p.y, p.z);
      m.rotation.set(p.rx, p.ry, p.rz);
      g.add(m);
    });

    // scorched plates bolted over the living areas
    [[8.6, 3.5, 4.1, 0.5, 0.3], [12.4, -3.9, 4.9, -0.3, 0.4], [-9.5, 3.9, 4.7, 0.2, -0.2]].forEach((p) => {
      const s = kit.chamfer(3.4, 0.26, 2.2, kit.MAT.hullCarbon, 0.1);
      s.position.set(p[0], p[1], p[2]);
      s.rotation.set(p[3], p[4], 0.2);
      g.add(s);
    });

    /* ---- floating debris --------------------------------------------- */
    const chunkGeo = kit.cached('deb.chunk', () => new T.IcosahedronGeometry(1, 1));
    for (let i = 0; i < 5; i++) {
      const m = new T.Mesh(chunkGeo, i % 2 ? kit.MAT.hullCarbon : kit.MAT.hullGun);
      const ang = rnd(TAU);
      const rad = 11 + rnd(8);
      m.position.set(Math.cos(ang) * rad + (rnd(4) - 2), rnd(3) - 0.5, Math.sin(ang) * rad * 0.55 + (rnd(4) - 2));
      m.rotation.set(rnd(TAU), rnd(TAU), rnd(TAU));
      const sc = 0.55 + rnd(1.0);
      m.scale.set(sc, sc * (0.22 + rnd(0.25)), sc * (0.6 + rnd(0.6)));
      g.add(m);
    }
    for (let i = 0; i < 3; i++) {
      const m = new T.Mesh(plateGeo2, i === 1 ? kit.MAT.hullGun : kit.MAT.hullCarbon);
      m.position.set(rnd(14) - 7, rnd(5) - 1.5, (i % 2 ? 1 : -1) * (7 + rnd(5)));
      m.rotation.set(rnd(TAU), rnd(TAU), rnd(TAU));
      m.scale.setScalar(0.6 + rnd(0.6));
      g.add(m);
    }

    /* ---- emergency lighting ------------------------------------------ */
    // hazard beacon (renderer drives hazardMat.color + glow.opacity)
    const hazardMat = new T.MeshBasicMaterial({ color: 0xffb266 });
    hazardMat.userData.owned = true;
    const hazard = new T.Mesh(kit.cached('deb.hazardBulb', () => new T.SphereGeometry(0.62, 10, 8)), hazardMat);
    hazard.position.set(2.2, 1.2, 3.0);
    g.add(hazard);
    const glow = kit.makeGlowSprite(0xffad5a, 30, 0.4);
    glow.position.copy(hazard.position);
    g.add(glow);

    // independent red emergency lamps; pulse per-instance via onBeforeRender
    const redMat = new T.MeshBasicMaterial({ color: 0xff425c });
    redMat.userData.owned = true;
    const redBulbGeo = kit.cached('deb.redBulb', () => new T.SphereGeometry(0.34, 8, 6));
    const redGlows = [];
    const lamps = [
      { x: 17.4, y: 5.4, z: 2.6, s: 5.4 },
      { x: -15.4, y: 3.4, z: 4.6, s: 6.2 },
      { x: -1.2, y: -3.2, z: -4.2, s: 5.0 },
    ];
    lamps.forEach((l, i) => {
      const bulb = new T.Mesh(redBulbGeo, redMat);
      bulb.position.set(l.x, l.y, l.z);
      g.add(bulb);
      const rg = kit.makeGlowSprite(0xff3a52, l.s, 0.35);
      rg.position.copy(bulb.position);
      g.add(rg);
      redGlows.push(rg);
    });
    const beat = (t) => {
      const a = Math.sin(t * 4.4 + phase * 9);
      const b = Math.sin(t * 2.1 + phase * 3.1 + 1.3);
      return a + b > 0.5 ? 1 : 0;
    };
    g.userData._redPulse = () => {
      const on = beat(kit.time());
      redMat.color.setHex(on ? 0xff425c : 0x17040a);
      redGlows.forEach((sp) => { sp.material.opacity = on ? 0.34 : 0.015; });
    };
    // collapse the static wreck into a handful of draw calls
    flattenStatic(g);
    const redMesh = g.children.find((o) => o.material === redMat);
    if (redMesh) {
      redMesh.onBeforeRender = () => {
        const on = beat(kit.time());
        redMat.color.setHex(on ? 0xff425c : 0x17040a);
        redGlows.forEach((sp) => { sp.material.opacity = on ? 0.32 : 0.012; });
      };
    }

    g.rotation.y = -d.rot;
    g.userData.derelict = { hazardMat, glow };
    return g;
  };

  /* ------------------------------------------------------------------ *
   *  ICE SHARD — 15..25 m tall crystal cluster
   * ------------------------------------------------------------------ */
  function makeIcePillar(kit, seed) {
    const rnd = kit.seeded(seed);
    const sides = 6;
    const levels = [
      { y: 0, r: 0.2 }, { y: 0.2, r: 0.185 }, { y: 0.55, r: 0.13 },
      { y: 0.82, r: 0.075 },
    ];
    const pos = [], idx = [];
    levels.forEach((lv, li) => {
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * TAU + li * 0.21 + rnd(0.1);
        const rr = lv.r * (0.72 + rnd(0.55));
        pos.push(Math.cos(a) * rr, lv.y * (0.94 + rnd(0.12)), Math.sin(a) * rr * (0.8 + rnd(0.3)));
      }
    });
    const tip = pos.length / 3;
    pos.push(rnd(0.03) - 0.015, 1.0 + rnd(0.06), rnd(0.03) - 0.015);
    for (let li = 0; li < levels.length - 1; li++) {
      for (let k = 0; k < sides; k++) {
        const a = li * sides + k, b = li * sides + ((k + 1) % sides);
        const c = (li + 1) * sides + k, d = (li + 1) * sides + ((k + 1) % sides);
        idx.push(a, c, b, b, c, d);
      }
    }
    const last = (levels.length - 1) * sides;
    for (let k = 0; k < sides; k++) idx.push(last + k, tip, last + ((k + 1) % sides));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function ensureShard(kit) {
    const c = cache(kit);
    if (c.iceMat) return c;
    c.iceMat = new T.MeshPhysicalMaterial({
      color: 0xcdf6ff,
      emissive: 0x2fb6dd,
      emissiveIntensity: 0.5,
      metalness: 0.06,
      roughness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    });
    c.iceCoreMat = new T.MeshBasicMaterial({
      color: 0x9ff6ff,
      transparent: true,
      opacity: 0.5,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    c.iceBaseMat = new T.MeshStandardMaterial({
      color: 0x23414d,
      emissive: 0x0a3340,
      emissiveIntensity: 0.5,
      metalness: 0.25,
      roughness: 0.32,
      envMapIntensity: 0.7,
    });
    c.icePillars = [
      makeIcePillar(kit, 613),
      makeIcePillar(kit, 977),
      makeIcePillar(kit, 1301),
    ];
    c.iceChunk = kit.cached('deb.iceChunk', () => new T.IcosahedronGeometry(1, 1));
    return c;
  }

  NS.shard = function (kit, s) {
    const c = ensureShard(kit);
    const rnd = kit.seeded(((s.phase || 0) * 100000) | 0);
    const g = new T.Group();
    const n = 3 + ((rnd(3)) | 0);
    let tallest = 0;
    for (let i = 0; i < n; i++) {
      const h = (i === 0 ? 18 + rnd(5) : 9 + rnd(12));
      tallest = Math.max(tallest, h);
      const ang = (i / n) * TAU + rnd(0.7);
      const rad = i === 0 ? 0.4 : 2.4 + rnd(3.6);
      const w = 7.5 + rnd(4.5);
      const pillar = new T.Mesh(c.icePillars[(i + 1) % 3], c.iceMat);
      pillar.position.set(Math.cos(ang) * rad, -0.2, Math.sin(ang) * rad);
      pillar.scale.set(w, h, w * (0.72 + rnd(0.35)));
      pillar.rotation.set(rnd(0.3) - 0.15, rnd(TAU), rnd(0.34) - 0.17);
      g.add(pillar);
      if (i < 3) {
        const core = new T.Mesh(c.icePillars[(i + 1) % 3], c.iceCoreMat);
        core.position.copy(pillar.position);
        core.scale.copy(pillar.scale).multiplyScalar(0.52);
        core.rotation.copy(pillar.rotation);
        g.add(core);
      }
    }
    // shattered base apron
    for (let i = 0; i < 7; i++) {
      const a = rnd(TAU), d = 1.8 + rnd(5.2);
      const m = new T.Mesh(c.iceChunk, i % 3 === 0 ? kit.MAT.ice : c.iceBaseMat);
      m.position.set(Math.cos(a) * d, -0.2 + rnd(1.0), Math.sin(a) * d);
      m.rotation.set(rnd(TAU), rnd(TAU), rnd(TAU));
      const sc = 0.7 + rnd(1.9);
      m.scale.set(sc, sc * (0.4 + rnd(0.5)), sc * (0.7 + rnd(0.5)));
      g.add(m);
    }
    const glow = kit.makeGlowSprite(0x6fe6ff, 34, 0.18);
    glow.position.set(0, 8, 0);
    g.add(glow);
    const baseGlow = kit.makeGlowSprite(0x9ff6ff, 16, 0.22);
    baseGlow.position.set(0, 1.2, 0);
    g.add(baseGlow);
    return g;
  };

  /* ------------------------------------------------------------------ *
   *  PICKUP — engineering cargo module (ore / fuel / o2)
   * ------------------------------------------------------------------ */
  const KIND = {
    ore: { label: 'ORE', sub: 'RAW SILICATE // 04', color: 0xb48cff },
    fuel: { label: 'FUEL', sub: 'PLASMA CELL // 07', color: 0xffb14d },
    o2: { label: 'O2', sub: 'OXYGEN RESERVE // 03', color: 0x6fe6ff },
  };

  function labelTexture(kit, kind) {
    const k = KIND[kind] || KIND.ore;
    const W = 512, H = 256;
    const cv = kit.makeCanvas(W, H);
    const x = cv.getContext('2d');
    const hex = '#' + k.color.toString(16).padStart(6, '0');
    x.fillStyle = '#0b1116';
    x.fillRect(0, 0, W, H);
    // frame
    x.strokeStyle = hex;
    x.lineWidth = 7;
    x.strokeRect(10, 10, W - 20, H - 20);
    x.strokeStyle = 'rgba(210,225,235,.24)';
    x.lineWidth = 2;
    x.strokeRect(22, 22, W - 44, H - 44);
    // hazard stripes
    x.save();
    x.beginPath(); x.rect(22, H - 62, W - 44, 30); x.clip();
    for (let i = -1; i < 22; i++) {
      x.fillStyle = i % 2 ? hex : '#0b1116';
      x.beginPath();
      x.moveTo(i * 30, H - 62); x.lineTo(i * 30 + 15, H - 62);
      x.lineTo(i * 30 - 3, H - 32); x.lineTo(i * 30 - 18, H - 32);
      x.closePath(); x.fill();
    }
    x.restore();
    // text
    x.fillStyle = '#eaf3f8';
    x.font = 'bold 86px Menlo, Consolas, monospace';
    x.textAlign = 'left';
    x.fillText(k.label, 34, 112);
    x.fillStyle = hex;
    x.font = 'bold 18px Menlo, Consolas, monospace';
    x.fillText(k.sub, 36, 148);
    x.fillStyle = 'rgba(220,234,242,.55)';
    x.font = '15px Menlo, Consolas, monospace';
    x.fillText('SPACESONG // CARGO', 36, 174);
    // corner ticks
    x.strokeStyle = hex; x.lineWidth = 3;
    [[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]].forEach(([px, py], i) => {
      x.beginPath();
      x.moveTo(px + (i % 2 ? -12 : 12), py);
      x.lineTo(px, py);
      x.lineTo(px, py + (i < 2 ? 12 : -12));
      x.stroke();
    });
    return kit.canvasTexture(cv, true, false);
  }

  function ensurePickup(kit) {
    const c = cache(kit);
    if (c.pick) return c;
    const pick = { labelMats: {}, lights: {}, geos: {} };
    pick.geos.body = kit.cached('deb.pkBody', () => new T.CylinderGeometry(5.2, 5.2, 7.4, 8, 1, false));
    pick.geos.capT = kit.cached('deb.pkCapT', () => new T.CylinderGeometry(3.4, 5.2, 1.2, 8, 1, false));
    pick.geos.capB = kit.cached('deb.pkCapB', () => new T.CylinderGeometry(5.2, 3.6, 1.1, 8, 1, false));
    pick.geos.band = kit.cached('deb.pkBand', () => new T.CylinderGeometry(5.45, 5.45, 0.62, 8, 1, true));
    pick.geos.strut = kit.cached('deb.pkStrut', () => new T.BoxGeometry(0.62, 8.6, 0.62));
    pick.geos.plate = kit.cached('deb.pkPlate', () => new T.BoxGeometry(4.5, 2.3, 0.24));
    pick.geos.strip = kit.cached('deb.pkStrip', () => new T.BoxGeometry(0.34, 4.4, 0.16));
    pick.geos.pipe = kit.cached('deb.pkPipe', () => new T.CylinderGeometry(0.3, 0.3, 3.4, 7, 1, false));
    pick.geos.nozzle = kit.cached('deb.pkNozzle', () => new T.CylinderGeometry(0.45, 0.68, 1.1, 8, 1, false));
    pick.geos.valve = kit.cached('deb.pkValve', () => new T.TorusGeometry(1.5, 0.16, 5, 18));
    pick.geos.spoke = kit.cached('deb.pkSpoke', () => new T.BoxGeometry(2.8, 0.16, 0.16));
    pick.geos.pickCrystal = kit.cached('deb.pkCrystal', () => makeOreCluster(kit, 5501, 4));
    Object.keys(KIND).forEach((kind) => {
      pick.labelMats[kind] = new T.MeshStandardMaterial({
        map: labelTexture(kit, kind),
        emissive: 0xffffff,
        emissiveMap: labelTexture(kit, kind),
        emissiveIntensity: 0.22,
        metalness: 0.2,
        roughness: 0.6,
      });
      pick.lights[kind] = new T.MeshStandardMaterial({
        color: 0x05090e,
        emissive: KIND[kind].color,
        emissiveIntensity: 2.8,
        metalness: 0.3,
        roughness: 0.3,
      });
    });
    pick.crystalMat = new T.MeshStandardMaterial({
      color: 0x1c0b38, emissive: 0x7a3dff, emissiveIntensity: 1.8,
      metalness: 0.3, roughness: 0.22, flatShading: true,
    });
    c.pick = pick;
    return c;
  }

  NS.pickup = function (kit, it) {
    const c = ensurePickup(kit);
    const P = c.pick;
    const kind = KIND[it.kind] ? it.kind : 'ore';
    const k = KIND[kind];
    const g = new T.Group();
    const rnd = kit.seeded(kind.charCodeAt(0) * 331 + 7);
    const bodyMat = kind === 'ore' ? kit.MAT.hullGun : kind === 'fuel' ? kit.MAT.hullPale : kit.MAT.ceramic;

    const body = new T.Mesh(P.geos.body, bodyMat);
    g.add(body);
    const capT = new T.Mesh(P.geos.capT, kind === 'fuel' ? kit.MAT.ceramic : kit.MAT.hullGun);
    capT.position.y = 4.3;
    g.add(capT);
    const capB = new T.Mesh(P.geos.capB, kind === 'fuel' ? kit.MAT.ceramic : kit.MAT.hullGun);
    capB.position.y = -4.2;
    g.add(capB);

    // heavy clamp bands
    [2.3, -2.3].forEach((y, i) => {
      const band = new T.Mesh(P.geos.band, kind === 'fuel' ? kit.MAT.copper : kit.MAT.steel);
      band.position.y = y;
      band.rotation.y = i * 0.39;
      g.add(band);
    });
    // corner frame
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * 0.25 + i * Math.PI * 0.5;
      const st = new T.Mesh(P.geos.strut, kit.MAT.hullGun);
      st.position.set(Math.cos(a) * 5.0, 0, Math.sin(a) * 5.0);
      st.rotation.y = -a;
      g.add(st);
      const foot = kit.chamfer(1.4, 0.5, 1.4, kit.MAT.hullDark || kit.MAT.hullGun, 0.12);
      foot.position.set(Math.cos(a) * 4.9, -4.75, Math.sin(a) * 4.9);
      g.add(foot);
    }
    // warning labels front & back
    [0, Math.PI].forEach((ry) => {
      const plate = new T.Mesh(P.geos.plate, P.labelMats[kind]);
      plate.position.set(Math.sin(ry) * 5.28, 0.1, Math.cos(ry) * 5.28);
      plate.rotation.y = ry;
      g.add(plate);
    });
    // glowing seams
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5 + Math.PI * 0.25;
      const strip = new T.Mesh(P.geos.strip, P.lights[kind]);
      strip.position.set(Math.cos(a) * 5.18, 0.2, Math.sin(a) * 5.18);
      strip.rotation.y = -a + Math.PI * 0.5;
      g.add(strip);
    }

    if (kind === 'ore') {
      const hatch = kit.chamfer(4.6, 0.8, 4.6, kit.MAT.hullGun, 0.16);
      hatch.position.y = 5.0;
      g.add(hatch);
      for (let i = 0; i < 3; i++) {
        const cr = new T.Mesh(P.geos.pickCrystal, P.crystalMat);
        const a = (i / 3) * TAU + 0.4;
        cr.position.set(Math.cos(a) * 1.5, 5.2, Math.sin(a) * 1.5);
        cr.scale.setScalar(2.2 + rnd(1.1));
        cr.rotation.y = rnd(TAU);
        g.add(cr);
      }
    } else if (kind === 'fuel') {
      [4.6, -4.5].forEach((y, i) => {
        const dome = new T.Mesh(kit.cached('deb.pkDome', () => new T.SphereGeometry(5.0, 14, 8, 0, TAU, 0, Math.PI * 0.5)), kit.MAT.hullPale);
        dome.position.y = y;
        dome.scale.set(1, i ? -0.4 : 0.4, 1);
        g.add(dome);
      });
      const pipe = new T.Mesh(P.geos.pipe, kit.MAT.copper);
      pipe.position.set(3.4, 0.2, 4.6);
      pipe.rotation.z = 0.12;
      g.add(pipe);
      const valve = new T.Mesh(P.geos.valve, kit.MAT.copper);
      valve.position.set(3.4, 2.1, 4.6);
      valve.rotation.x = Math.PI / 2;
      g.add(valve);
      const gauge = new T.Mesh(kit.cached('deb.pkGauge', () => new T.CylinderGeometry(1.05, 1.05, 0.3, 12)), kit.MAT.hullDark || kit.MAT.hullGun);
      gauge.position.set(-2.4, 0.6, 5.2);
      gauge.rotation.x = Math.PI / 2;
      g.add(gauge);
      const gaugeRing = new T.Mesh(kit.cached('deb.pkGaugeRing', () => new T.TorusGeometry(1.1, 0.09, 4, 16)), kit.MAT.copper);
      gaugeRing.position.copy(gauge.position);
      gaugeRing.rotation.x = Math.PI / 2;
      g.add(gaugeRing);
    } else {
      // O2: valve crown + vents
      const crown = new T.Mesh(kit.cached('deb.pkCrown', () => new T.CylinderGeometry(2.1, 2.6, 1.5, 8)), kit.MAT.hullGun);
      crown.position.y = 5.35;
      g.add(crown);
      const wheel = new T.Mesh(P.geos.valve, kit.MAT.windowWarm || kit.MAT.amberLight);
      wheel.position.y = 6.3;
      wheel.rotation.x = Math.PI / 2;
      g.add(wheel);
      for (let i = 0; i < 3; i++) {
        const sp = new T.Mesh(P.geos.spoke, kit.MAT.copper);
        sp.position.y = 6.3;
        sp.rotation.set(0, (i / 3) * Math.PI, 0);
        g.add(sp);
      }
      [-1, 1].forEach((s) => {
        const noz = new T.Mesh(P.geos.nozzle, kit.MAT.copper);
        noz.position.set(0, 5.0, s * 4.1);
        g.add(noz);
      });
    }

    const glow = kit.makeGlowSprite(k.color, 34, 0.4);
    g.add(glow);
    g.userData.pickup = { glow, spin: it.spin };
    // merge static pieces for draw-call efficiency
    flattenStatic(g);
    g.userData.pickup = { glow, spin: it.spin };
    return g;
  };
})();
