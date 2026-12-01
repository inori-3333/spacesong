/* models/wraith.js — 食声者 / the song-eater.
 *
 * A deep-space leviathan: a whale-eel body, a spiral maw of bone fangs and
 * glowing membrane, bioluminescent veins and gill slits, two huge translucent
 * pectoral membranes, a dorsal veil, and nine long sonar-tendrils dragging
 * behind it toward -X.  It listens; it sings.
 *
 * Contract: window.SpacesongModels.wraith(kit, w) -> THREE.Group
 *   group.userData.wraith = { mat, glow, stun, stunMat, update(node, w, time) }
 *
 * Local space: mouth faces +X, tendrils trail to -X, body centred near y=0.
 * Outer layer places the group at y ~= 9.
 */
(function () {
  'use strict';

  window.SpacesongModels = window.SpacesongModels || {};

  window.SpacesongModels.wraith = function (kit, arg) {
    const T = kit.T;
    const cached = kit.cached;
    const clamp = kit.clamp;
    const w = arg || {};
    const phase = w.phase || 0;

    const group = new T.Group();

    /* ------------------------------------------------------------------ *
     *  body profile — x, vertical radius, lateral radius, y offset
     * ------------------------------------------------------------------ */
    const PROF = [
      { x: -38.0, ry: 0.34, rz: 0.32, y: 0.80 },
      { x: -34.0, ry: 1.40, rz: 1.25, y: 0.70 },
      { x: -29.0, ry: 3.00, rz: 2.70, y: 0.55 },
      { x: -23.0, ry: 4.70, rz: 4.30, y: 0.35 },
      { x: -17.0, ry: 6.40, rz: 5.70, y: 0.15 },
      { x: -11.0, ry: 7.90, rz: 6.90, y: 0.05 },
      { x: -5.0, ry: 9.30, rz: 7.90, y: 0.00 },
      { x: 1.0, ry: 10.60, rz: 8.80, y: 0.00 },
      { x: 7.0, ry: 11.80, rz: 9.70, y: -0.20 },
      { x: 13.0, ry: 12.70, rz: 10.50, y: -0.55 },
      { x: 18.5, ry: 13.10, rz: 10.90, y: -0.95 },
      { x: 23.0, ry: 12.30, rz: 10.10, y: -1.45 },
      { x: 26.5, ry: 11.10, rz: 8.90, y: -2.00 },
      { x: 29.5, ry: 9.90, rz: 7.70, y: -2.55 },
      { x: 31.0, ry: 8.40, rz: 6.50, y: -2.85 },
      { x: 31.5, ry: 7.00, rz: 5.30, y: -2.95 },
      { x: 30.9, ry: 6.10, rz: 4.60, y: -2.80 },
    ];
    const MOUTH_Y = -2.75;

    const _pro = { y: 0, ry: 0, rz: 0, x: 0 };
    function profAt(x, out) {
      out = out || _pro;
      if (x <= PROF[0].x) {
        const p = PROF[0];
        out.y = p.y; out.ry = p.ry; out.rz = p.rz; out.x = p.x;
        return out;
      }
      const last = PROF[PROF.length - 1];
      if (x >= last.x) {
        out.y = last.y; out.ry = last.ry; out.rz = last.rz; out.x = last.x;
        return out;
      }
      for (let i = 0; i < PROF.length - 1; i++) {
        const a = PROF[i], b = PROF[i + 1];
        if (x >= a.x && x <= b.x) {
          const t = (x - a.x) / (b.x - a.x);
          out.y = a.y + (b.y - a.y) * t;
          out.ry = a.ry + (b.ry - a.ry) * t;
          out.rz = a.rz + (b.rz - a.rz) * t;
          out.x = x;
          return out;
        }
      }
      out.y = 0; out.ry = 1; out.rz = 1; out.x = x;
      return out;
    }

    function surfacePoint(x, ang, off, out) {
      const pr = profAt(x, _pro);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      out.x = x;
      out.y = pr.y + ca * (pr.ry + off);
      out.z = sa * (pr.rz + off);
      return out;
    }

    /* ------------------------------------------------------------------ *
     *  body shader — dark hide, key-light volume, bioluminescent network
     * ------------------------------------------------------------------ */
    const BODY_V = `
      uniform float uTime;
      uniform float uAggro;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vPos;
      varying float vAng;
      void main(){
        float ang = atan(position.z, position.y);
        float rip = sin(position.x * 0.21 - uTime * 1.30) * 0.55
                  + sin(position.x * 0.63 - uTime * 2.20 + ang * 2.0) * 0.20
                  + sin(ang * 5.0 + uTime * 0.75) * 0.14;
        vec3 n = normalize(normal);
        vec3 p = position + n * rip * (0.16 + uAggro * 0.22);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vV = -mv.xyz;
        vPos = p;
        vN = normalize(normalMatrix * n);
        vAng = ang;
        gl_Position = projectionMatrix * mv;
      }
    `;

    const BODY_F = `
      uniform float uTime;
      uniform float uAggro;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vPos;
      varying float vAng;
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(vV);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 3.4);
        float a = vAng;
        float x = vPos.x;

        // fake key light so the hide reads as volume, not a wireframe
        vec3 L = normalize(vec3(0.42, 0.78, 0.46));
        float lam = max(dot(N, L), 0.0);
        float wrap = 0.5 + 0.5 * dot(N, L);

        vec3 col = vec3(0.0055, 0.0070, 0.0170) * (0.40 + 1.15 * wrap);
        col += vec3(0.020, 0.030, 0.062) * pow(lam, 3.0) * 0.85;

        // bioluminescent veins
        float v1 = sin(a * 12.0 + sin(x * 0.40) * 1.6);
        float v2 = sin(a * 21.0 - x * 0.30 + 2.2);
        float vein = pow(max(v1, 0.0), 30.0) + 0.45 * pow(max(v2, 0.0), 40.0);
        float flow = 0.5 + 0.5 * sin(x * 1.05 - uTime * 2.7 + a * 1.6);
        vein *= 0.25 + 0.85 * flow;

        // segmentation grooves (dark grooves, faint hot edge)
        float seg = fract((x + 3.0) / 5.4);
        float nearEdge = min(seg, 1.0 - seg);
        float groove = 1.0 - smoothstep(0.0, 0.17, nearEdge);
        float edge = 1.0 - smoothstep(0.0, 0.05, nearEdge);

        // gill slits on the neck flanks
        float gill = 0.0;
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          float gx = 5.4 + fi * 2.15;
          float sx = exp(-pow((x - gx) / 0.80, 2.0));
          float aa = 1.98 + fi * 0.14;
          float sy = exp(-pow((abs(a) - aa) / 0.125, 2.0));
          gill += sx * sy;
        }
        gill *= 0.55 + 0.45 * sin(uTime * 1.5 + x * 0.30);

        // travelling song wave, head -> tail
        float wave = pow(max(sin(x * 0.30 - uTime * 2.0), 0.0), 10.0);

        vec3 veinCol = mix(vec3(0.42, 0.07, 0.95), vec3(1.0, 0.10, 0.14), uAggro);
        vec3 rimCol = mix(vec3(0.18, 0.44, 1.0), vec3(0.58, 0.16, 1.0),
                          0.5 + 0.5 * sin(a * 2.0 + x * 0.18));

        col *= 1.0 - 0.35 * groove;
        col += veinCol * vein * (0.30 + 1.0 * uAggro);
        col += mix(vec3(0.40, 0.14, 0.95), vec3(1.0, 0.20, 0.24), uAggro) * edge * 0.12;
        col += vec3(0.34, 0.14, 0.95) * gill * (0.30 + 0.45 * uAggro);
        col += veinCol * wave * 0.07;
        col += rimCol * fres * (0.45 + 0.40 * uAggro);
        col += vec3(0.45, 0.12, 0.95) * smoothstep(24.0, 31.0, x) * (0.05 + 0.25 * uAggro);

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    /* throat funnel */
    const THROAT_V = `
      varying vec3 vPos;
      varying vec3 vN;
      varying vec3 vV;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = -mv.xyz;
        vPos = position;
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `;
    const THROAT_F = `
      uniform float uTime;
      uniform float uAggro;
      varying vec3 vPos;
      varying vec3 vN;
      varying vec3 vV;
      void main(){
        float r = length(vec2(vPos.y + 2.4, vPos.z));
        float deep = smoothstep(30.0, 6.0, vPos.x);
        float glow = exp(-r * 0.34) * (0.10 + 1.15 * deep);
        float rings = 0.5 + 0.5 * sin(vPos.x * 1.75 - uTime * 2.2 - r * 0.55);
        vec3 col = vec3(0.018, 0.004, 0.042);
        col += vec3(0.46, 0.08, 1.0) * glow * (0.50 + 0.85 * rings);
        col += vec3(1.0, 0.10, 0.30) * uAggro * glow * 0.50;
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        col += vec3(0.26, 0.52, 1.0) * fres * 0.22;
        gl_FragColor = vec4(col, 1.0);
      }
    `;

    /* membrane between the tooth rings (additive filaments) */
    const MEMB_V = `
      varying vec3 vPos;
      void main(){
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const MEMB_F = `
      uniform float uTime;
      uniform float uAggro;
      varying vec3 vPos;
      void main(){
        float ang = atan(vPos.z, vPos.y + 2.75);
        float fil = pow(max(sin(ang * 15.0 + vPos.x * 0.15), 0.0), 4.0);
        float pulse = 0.5 + 0.5 * sin(uTime * 2.0 + vPos.x * 0.7);
        vec3 col = mix(vec3(0.34, 0.04, 0.85), vec3(0.78, 0.14, 1.0), pulse)
                 * (0.03 + fil * 0.42);
        col *= 0.40 + uAggro * 0.8;
        float alpha = 0.10 + fil * 0.34;
        gl_FragColor = vec4(col, alpha);
      }
    `;

    /* crest blades / fins: dark tissue, glowing edge */
    const CREST_V = `
      uniform float uTime;
      uniform float uAggro;
      attribute float aFlex;
      varying float vFlex;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vPos;
      void main(){
        vec3 p = position;
        float f2 = aFlex * aFlex;
        p.z += sin(uTime * 1.6 + p.x * 0.24 + p.y * 0.3) * 1.5 * f2;
        p.y += cos(uTime * 1.3 + p.x * 0.2) * 0.6 * f2;
        p.x += sin(uTime * 1.0 + p.y * 0.25) * 0.4 * f2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vV = -mv.xyz;
        vPos = p;
        vN = normalize(normalMatrix * normal);
        vFlex = aFlex;
        gl_Position = projectionMatrix * mv;
      }
    `;
    const CREST_F = `
      uniform float uAggro;
      varying float vFlex;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vPos;
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(vV);
        float fres = pow(1.0 - abs(dot(N, V)), 2.4);
        vec3 edgeCol = mix(vec3(0.20, 0.60, 1.0), vec3(0.55, 0.16, 1.0),
                           0.5 + 0.5 * sin(vPos.x * 0.22 + vPos.y * 0.35));
        vec3 col = vec3(0.012, 0.010, 0.030);
        col += edgeCol * (fres * 0.55 + vFlex * vFlex * 0.30);
        col += mix(vec3(0.55, 0.12, 1.0), vec3(1.0, 0.14, 0.22), uAggro)
             * vFlex * vFlex * 0.35;
        float alpha = 0.55 + fres * 0.40;
        gl_FragColor = vec4(col, alpha);
      }
    `;

    /* veins / rings / gill filaments lying on the skin */
    const VEIN_V = `
      attribute float aFlow;
      varying float vFlow;
      varying vec3 vPos;
      void main(){
        vFlow = aFlow;
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const VEIN_F = `
      uniform float uTime;
      uniform float uAggro;
      varying float vFlow;
      varying vec3 vPos;
      void main(){
        float pulse = 0.55 + 0.45 * sin(vPos.x * 0.85 - uTime * 3.2 + vFlow * 5.0);
        float heat = mix(0.30, 0.85, clamp(vFlow, 0.0, 1.0));
        vec3 col = mix(vec3(0.45, 0.08, 1.0), vec3(0.16, 0.72, 1.0),
                       smoothstep(-18.0, 18.0, vPos.x));
        col = mix(col, vec3(1.0, 0.12, 0.14), uAggro * 0.8);
        col *= (0.35 + 1.15 * heat) * pulse * (0.7 + uAggro * 0.9);
        gl_FragColor = vec4(col, 0.30 + 0.42 * heat);
      }
    `;

    /* translucent membranes: fresnel + noise + gradient, waving in the vertex shader */
    const WING_V = `
      uniform float uTime;
      uniform float uAggro;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vView;
      varying vec3 vPos;
      void main(){
        vec3 p = position;
        float amp = 0.5 + 1.8 * uv.x + uv.y * 0.8;
        float wv = sin(uv.x * 6.6 - uTime * 2.0 + uv.y * 3.1)
                 + 0.5 * sin(uv.x * 13.0 + uTime * 1.2 - uv.y * 5.0);
        p += normal * wv * amp * (0.55 + uAggro * 0.9);
        p.y += sin(uTime * 1.1 + uv.x * 2.0) * 0.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vUv = uv;
        vView = -mv.xyz;
        vPos = p;
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `;
    const WING_F = `
      uniform float uTime;
      uniform float uAggro;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vView;
      varying vec3 vPos;
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(vView);
        float fres = pow(1.0 - abs(dot(N, V)), 2.6);
        float n = sin(vPos.x * 0.42 + uTime * 0.7) * sin(vPos.z * 0.35 - uTime * 0.55)
                * sin(vPos.y * 0.5 + uTime * 0.9);
        float ray = pow(max(sin(vUv.x * 22.0 + vUv.y * 4.0 + n * 2.4), 0.0), 6.0);
        float edge = smoothstep(1.0, 0.66, vUv.x) * smoothstep(1.0, 0.74, vUv.y);
        vec3 col = mix(vec3(0.15, 0.03, 0.52), vec3(0.04, 0.28, 0.62),
                       clamp(vUv.x * 0.9 + fres * 0.30, 0.0, 1.0));
        col = mix(col, vec3(0.62, 0.07, 0.16), uAggro * 0.40);
        float a = (0.006 + fres * 0.17 + ray * 0.20 + n * 0.010) * (0.20 + 0.80 * edge);
        a *= 0.65 + uAggro * 0.5;
        gl_FragColor = vec4(col, a);
      }
    `;

    /* drifting notes / spores */
    const SPORE_V = `
      uniform float uTime;
      uniform float uAggro;
      attribute float aPhase;
      attribute float aSize;
      attribute float aSpeed;
      varying float vA;
      varying float vHue;
      void main(){
        float ang = aPhase + uTime * aSpeed * (1.0 + uAggro * 0.8);
        vec3 p = position;
        vec2 xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p.xz;
        p.x = xz.x + sin(uTime * 0.5 + aPhase * 2.0) * 2.0;
        p.z = xz.y;
        p.y += sin(uTime * aSpeed * 1.7 + aPhase) * 2.8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * (240.0 / max(1.0, -mv.z)) * (0.85 + 0.3 * sin(uTime * 2.0 + aPhase * 3.0));
        vA = 0.18 + 0.42 * (0.5 + 0.5 * sin(uTime * 1.9 + aPhase * 4.0));
        vHue = aPhase;
        gl_Position = projectionMatrix * mv;
      }
    `;
    const SPORE_F = `
      varying float vA;
      varying float vHue;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q);
        float core = smoothstep(0.5, 0.0, d);
        float halo = smoothstep(0.5, 0.10, d);
        vec3 col = mix(vec3(0.32, 0.10, 0.90), vec3(0.20, 0.72, 1.0),
                       clamp(sin(vHue * 2.3) * 0.5 + 0.5, 0.0, 1.0));
        gl_FragColor = vec4(col * (core * 0.85 + halo * 0.22), (core + halo * 0.4) * vA);
      }
    `;

    const TIP_V = `
      uniform float uTime;
      uniform float uAggro;
      attribute float aPhase;
      attribute float aSize;
      varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (260.0 / max(1.0, -mv.z))
                     * (0.8 + 0.3 * sin(uTime * 4.0 + aPhase));
        vA = 0.45 + 0.3 * sin(uTime * 3.0 + aPhase * 2.0);
        gl_Position = projectionMatrix * mv;
      }
    `;
    const TIP_F = `
      uniform float uAggro;
      varying float vA;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q);
        float core = smoothstep(0.5, 0.0, d);
        vec3 col = mix(vec3(0.40, 0.20, 1.0), vec3(0.35, 0.90, 1.0), 0.7);
        col = mix(col, vec3(1.0, 0.26, 0.30), uAggro * 0.55);
        gl_FragColor = vec4(col * (0.18 + core * 0.62), (core * 0.7 + 0.05) * vA);
      }
    `;

    function smat(opts) {
      const m = new T.ShaderMaterial(opts);
      m.userData.owned = true;
      return m;
    }

    const mat = smat({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0.2 } },
      vertexShader: BODY_V,
      fragmentShader: BODY_F,
    });

    /* ------------------------------------------------------------------ *
     *  body
     * ------------------------------------------------------------------ */
    const bodyG = new T.Group();
    group.add(bodyG);

    const hull = new T.Mesh(cached('wrHull1', () => kit.loftHull(PROF, 44)), mat);
    bodyG.add(hull);

    const THROAT_PROF = [
      { x: 30.6, ry: 6.00, rz: 4.50, y: -2.80 },
      { x: 26.0, ry: 5.50, rz: 4.20, y: -2.60 },
      { x: 20.0, ry: 4.60, rz: 3.60, y: -2.20 },
      { x: 14.0, ry: 3.60, rz: 2.90, y: -1.80 },
      { x: 9.0, ry: 2.40, rz: 2.00, y: -1.20 },
      { x: 5.0, ry: 1.20, rz: 1.00, y: -0.80 },
      { x: 2.0, ry: 0.40, rz: 0.35, y: -0.60 },
    ];
    const throatMat = smat({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0.2 } },
      vertexShader: THROAT_V,
      fragmentShader: THROAT_F,
      side: T.DoubleSide,
    });
    bodyG.add(new T.Mesh(cached('wrThroat1', () => kit.loftHull(THROAT_PROF, 32)), throatMat));

    /* ---------------- maw: merged bone fangs, baked vertex shading ----- */
    const CONE = cached('wrCone1', () => {
      const c = new T.ConeGeometry(1, 1, 6, 1, true);
      c.translate(0, 0.5, 0);
      return c.toNonIndexed();
    });
    const CONE_TIP = (function () {
      const p = CONE.attributes.position.array;
      const a = new Float32Array(p.length / 3);
      for (let i = 0; i < a.length; i++) a[i] = clamp(p[i * 3 + 1], 0, 1);
      return a;
    })();

    function teethGeo(rings) {
      const pos = [], nor = [], col = [];
      const m = new T.Matrix4();
      const q = new T.Quaternion();
      const bp = new T.Vector3();
      const sc = new T.Vector3();
      const dir = new T.Vector3();
      const up = new T.Vector3(0, 1, 0);
      for (const r of rings) {
        for (let i = 0; i < r.count; i++) {
          const a = (i / r.count) * Math.PI * 2 + (r.sk || 0);
          const ca = Math.cos(a), sa = Math.sin(a);
          const bx = r.x;
          const by = r.cy + ca * r.r;
          const bz = sa * r.r * 0.72;
          const inward = r.out ? 1.7 : 0.22;
          const tx = r.x + r.len * (r.out ? 0.62 : 0.45);
          const ty = r.cy + ca * r.r * inward;
          const tz = sa * r.r * inward * 0.72;
          dir.set(tx - bx, ty - by, tz - bz).normalize();
          q.setFromUnitVectors(up, dir);
          bp.set(bx, by, bz);
          sc.set(r.br, r.len, r.br);
          m.compose(bp, q, sc);
          const g = CONE.clone();
          g.applyMatrix4(m);
          const p = g.attributes.position.array;
          const n = g.attributes.normal.array;
          for (let k = 0; k < p.length; k += 3) {
            pos.push(p[k], p[k + 1], p[k + 2]);
            nor.push(n[k], n[k + 1], n[k + 2]);
            const nx = n[k], ny = n[k + 1], nz = n[k + 2];
            const lam = Math.max(0, nx * 0.42 + ny * 0.78 + nz * 0.46);
            const shade = 0.26 + 0.90 * lam;
            const tip = CONE_TIP[k / 3];
            const glow = Math.pow(tip, 2.6);
            col.push(
              0.52 * shade + 0.95 * glow,
              0.46 * shade + 0.28 * glow,
              0.60 * shade + 1.15 * glow
            );
          }
          g.dispose();
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      return geo;
    }

    const teethMat = new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    });
    teethMat.userData.owned = true;
    const mawG = new T.Group();
    mawG.position.y = MOUTH_Y;
    bodyG.add(mawG);

    const teeth = new T.Mesh(cached('wrTeeth2', () => teethGeo([
      // four fang rings spiralling into the throat
      { x: 29.8, r: 6.9, cy: MOUTH_Y, count: 16, len: 3.0, br: 0.30, sk: 0.00 },
      { x: 27.6, r: 5.9, cy: MOUTH_Y, count: 14, len: 2.7, br: 0.26, sk: 0.22 },
      { x: 25.4, r: 4.9, cy: MOUTH_Y, count: 12, len: 2.3, br: 0.22, sk: 0.44 },
      { x: 23.2, r: 3.9, cy: MOUTH_Y, count: 10, len: 1.9, br: 0.18, sk: 0.66 },
      // short jaw hooks on the lip, swept forward
      { x: 30.4, r: 8.2, cy: MOUTH_Y, count: 6, len: 3.4, br: 0.44, out: true, sk: 0.4 },
    ])), teethMat);
    teeth.position.y = -MOUTH_Y;
    mawG.add(teeth);

    /* membrane sheets strung between the fang rings */
    function membGeo(gaps) {
      const pos = [], idx = [];
      const ROWS = 4, COLS = 30;
      let vbase = 0;
      for (let gi = 0; gi < gaps.length; gi++) {
        const g = gaps[gi];
        for (let j = 0; j <= ROWS; j++) {
          const tt = j / ROWS;
          const x = g.x0 + (g.x1 - g.x0) * tt - 0.45 * Math.sin(tt * Math.PI);
          const cy = g.y0 + (g.y1 - g.y0) * tt;
          const rr = (g.r0 + (g.r1 - g.r0) * tt) * (1.0 - 0.10 * Math.sin(tt * Math.PI));
          for (let i = 0; i <= COLS; i++) {
            const a = (i / COLS) * Math.PI * 2;
            const scallop = 1.0 + 0.075 * Math.sin(a * 7.0 + gi * 0.9);
            pos.push(x, cy + Math.cos(a) * rr * scallop, Math.sin(a) * rr * 0.72 * scallop);
          }
        }
        for (let j = 0; j < ROWS; j++) {
          for (let i = 0; i < COLS; i++) {
            const a = vbase + j * (COLS + 1) + i;
            const b = a + 1;
            const c = a + COLS + 1;
            const d = c + 1;
            idx.push(a, c, b, b, c, d);
          }
        }
        vbase += (ROWS + 1) * (COLS + 1);
      }
      const geo = new T.BufferGeometry();
      geo.setIndex(idx);
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      return geo;
    }

    const membMat = smat({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0.2 } },
      vertexShader: MEMB_V,
      fragmentShader: MEMB_F,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const memb = new T.Mesh(cached('wrMemb2', () => membGeo([
      { x0: 30.2, x1: 27.8, y0: MOUTH_Y, y1: MOUTH_Y, r0: 7.6, r1: 6.3 },
      { x0: 27.4, x1: 25.0, y0: MOUTH_Y, y1: MOUTH_Y, r0: 6.0, r1: 4.9 },
      { x0: 24.6, x1: 22.2, y0: MOUTH_Y, y1: MOUTH_Y, r0: 4.6, r1: 3.7 },
      { x0: 21.8, x1: 19.6, y0: MOUTH_Y, y1: MOUTH_Y, r0: 3.4, r1: 2.7 },
    ])), membMat);
    memb.position.y = -MOUTH_Y;
    mawG.add(memb);

    /* ---------------- crest blades + lateral fins ---------------------- */
    function crestGeo() {
      const pos = [], nor = [], flex = [], idx = [];
      const tmpA = new T.Vector3(), tmpB = new T.Vector3(), tmpC = new T.Vector3();
      function blade(p0, p1, p2) {
        const b = pos.length / 3;
        pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
        flex.push(0, 0, 1);
        tmpA.copy(p1).sub(p0);
        tmpB.copy(p2).sub(p0);
        tmpC.crossVectors(tmpA, tmpB);
        if (tmpC.lengthSq() < 1e-8) tmpC.set(0, 1, 0);
        tmpC.normalize();
        for (let i = 0; i < 3; i++) nor.push(tmpC.x, tmpC.y, tmpC.z);
        idx.push(b, b + 1, b + 2);
      }
      const tmpP = { x: 0, y: 0, z: 0 };
      // dorsal crest, tall over the shoulders, low at the tail
      for (let i = 0; i < 10; i++) {
        const x = 11.0 - i * 4.8;
        const pr = profAt(x, _pro);
        const top = pr.y + pr.ry;
        const baseA = { x: x + 1.0, y: top - 0.6, z: 0 };
        const baseB = { x: x - 1.0, y: top - 0.6, z: 0 };
        const h = (4.6 + 2.6 * Math.sin(i * 0.85)) * (1.0 - Math.max(0, (i - 6) * 0.12));
        const tip = { x: x - 3.4 - i * 0.12, y: top + h, z: Math.sin(i * 1.3) * 0.5 };
        blade(baseA, baseB, tip);
      }
      // lateral fin blades, two rows each side
      for (let side = -1; side <= 1; side += 2) {
        for (let i = 0; i < 4; i++) {
          const x = 2.0 - i * 5.2;
          const ang = side * (1.25 + i * 0.13);
          surfacePoint(x + 1.4, ang, 0.1, tmpP);
          const baseA = { x: tmpP.x, y: tmpP.y, z: tmpP.z };
          surfacePoint(x - 1.6, ang - side * 0.18, 0.1, tmpP);
          const baseB = { x: tmpP.x, y: tmpP.y, z: tmpP.z };
          const len = 6.5 + 2.5 * Math.sin(i * 1.4 + side);
          const tip = {
            x: x - 6.0 - i * 0.8,
            y: tmpP.y * 0.55 + 1.2 + 1.8 * Math.cos(i),
            z: tmpP.z + side * len,
          };
          blade(baseA, baseB, tip);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setIndex(idx);
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('aFlex', new T.Float32BufferAttribute(flex, 1));
      return geo;
    }
    const crestMat = smat({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0.2 } },
      vertexShader: CREST_V,
      fragmentShader: CREST_F,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
    bodyG.add(new T.Mesh(cached('wrCrest2', crestGeo), crestMat));

    /* ---------------- bioluminescent veins + segment rings -------------- */
    function veinGeo() {
      const pos = [], flow = [], idx = [];
      const tmpP = { x: 0, y: 0, z: 0 };
      const tmpQ = { x: 0, y: 0, z: 0 };

      const RINGS = [13.0, 5.0, -3.0, -11.0, -19.0];
      const RS = 60;
      for (let k = 0; k < RINGS.length; k++) {
        const xc = RINGS[k];
        const base = pos.length / 3;
        for (let j = 0; j <= RS; j++) {
          const a = (j / RS) * Math.PI * 2;
          for (let d = 0; d < 2; d++) {
            const x = xc + (d ? 0.42 : -0.42);
            surfacePoint(x, a, 0.26, tmpP);
            pos.push(tmpP.x, tmpP.y, tmpP.z);
            flow.push(0.35 + 0.35 * Math.sin(xc * 0.5 + a * 1.4));
          }
        }
        for (let j = 0; j < RS; j++) {
          const a = base + j * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, c, b, b, c, d);
        }
      }

      const ANGLES = [-0.30, 0.30, -0.80, 0.80, -1.30, 1.30, -1.80, 1.80];
      const NS = 30;
      for (let li = 0; li < ANGLES.length; li++) {
        const a0 = ANGLES[li];
        const base = pos.length / 3;
        for (let k = 0; k <= NS; k++) {
          const x = -26 + (k / NS) * 50;
          const a = a0 + 0.22 * Math.sin(x * 0.16 + li * 1.7);
          const wid = 0.10 + 0.055 * Math.sin(x * 0.45 + li);
          surfacePoint(x, a - 0.012, 0.30, tmpP);
          surfacePoint(x, a + 0.012, 0.30, tmpQ);
          const dx = tmpQ.x - tmpP.x, dy = tmpQ.y - tmpP.y, dz = tmpQ.z - tmpP.z;
          const dl = Math.hypot(dx, dy, dz) || 1;
          const ww = wid / dl;
          pos.push(tmpP.x + dx * ww, tmpP.y + dy * ww, tmpP.z + dz * ww);
          pos.push(tmpP.x - dx * ww, tmpP.y - dy * ww, tmpP.z - dz * ww);
          flow.push(0.30 + 0.60 * (0.5 + 0.5 * Math.sin(x * 0.22 + li * 2.2)));
        }
        for (let k = 0; k < NS; k++) {
          const a = base + k * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, c, b, b, c, d);
        }
      }

      const geo = new T.BufferGeometry();
      geo.setIndex(idx);
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('aFlow', new T.Float32BufferAttribute(flow, 1));
      return geo;
    }
    const veinMat = smat({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0.2 } },
      vertexShader: VEIN_V,
      fragmentShader: VEIN_F,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    });
    bodyG.add(new T.Mesh(cached('wrVeins2', veinGeo), veinMat));

    /* ------------------------------------------------------------------ *
     *  membranes: pectoral wings + dorsal veil
     * ------------------------------------------------------------------ */
    const wingMat = smat({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0.2 } },
      vertexShader: WING_V,
      fragmentShader: WING_F,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    });

    function wingGeo(sign) {
      return cached('wrWing' + sign, () => {
        const uSeg = 22, vSeg = 12;
        const pos = [], uv = [], idx = [];
        for (let i = 0; i <= uSeg; i++) {
          const u = i / uSeg;
          for (let j = 0; j <= vSeg; j++) {
            const v = j / vSeg;
            const rx = 8.5 - 31.0 * v;
            const ry = 1.8 + Math.sin(v * Math.PI) * 3.6 - 2.6 * v;
            const rz = 8.4 + Math.sin(v * Math.PI) * 1.6;
            const tx = -25.0 - 11.0 * v;
            const ty = -2.0 - 8.0 * v;
            const tz = 33.0 + 8.0 * v;
            const s = Math.pow(u, 1.18);
            let x = rx + (tx - rx) * s;
            let y = ry + (ty - ry) * s;
            let z = (rz + (tz - rz) * s) * sign;
            y += Math.sin(u * Math.PI) * (2.4 * (1 - v) - 3.4 * v);
            y += Math.sin(v * Math.PI) * 1.3 * (1 - u);
            x -= Math.sin(u * Math.PI) * 3.2 * v;
            pos.push(x, y, z);
            uv.push(u, v);
          }
        }
        for (let i = 0; i < uSeg; i++) {
          for (let j = 0; j < vSeg; j++) {
            const a = i * (vSeg + 1) + j, b = a + 1, c = a + vSeg + 1, d = c + 1;
            if (sign > 0) idx.push(a, c, b, b, c, d);
            else idx.push(a, b, c, b, d, c);
          }
        }
        const geo = new T.BufferGeometry();
        geo.setIndex(idx);
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        geo.computeVertexNormals();
        return geo;
      });
    }
    const wingL = new T.Mesh(wingGeo(1), wingMat);
    const wingR = new T.Mesh(wingGeo(-1), wingMat);
    group.add(wingL, wingR);

    function veilGeo() {
      const uSeg = 24, vSeg = 8;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= uSeg; i++) {
        const u = i / uSeg;
        const x = 9.5 - 39.0 * u;
        const pr = profAt(x, _pro);
        const hgt = (4.0 + 9.0 * Math.pow(Math.sin(u * Math.PI), 0.7)) * (1.0 - 0.35 * u);
        for (let j = 0; j <= vSeg; j++) {
          const v = j / vSeg;
          const y = pr.y + pr.ry * 0.92 + v * hgt;
          const z = Math.sin(u * 9.0) * 1.9 * v + Math.sin(u * 3.0) * 0.6 * v;
          pos.push(x - 1.8 * v * v, y, z);
          uv.push(u, v);
        }
      }
      for (let i = 0; i < uSeg; i++) {
        for (let j = 0; j < vSeg; j++) {
          const a = i * (vSeg + 1) + j, b = a + 1, c = a + vSeg + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setIndex(idx);
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      return geo;
    }
    const veil = new T.Mesh(cached('wrVeil2', veilGeo), wingMat);
    group.add(veil);

    /* ------------------------------------------------------------------ *
     *  tendrils — 9 strands, each 4 ribbons (two crossed + two forks)
     * ------------------------------------------------------------------ */
    const STRANDS = 9;
    const SEG = 32;
    const RIBBONS = 4;
    const ROWS = SEG + 1;

    const STR = [];
    for (let s = 0; s < STRANDS; s++) {
      const ang = (s / STRANDS) * Math.PI * 2 + 0.35;
      STR.push({
        seed: s * 2.13 + 0.7,
        bx: -14.0 - (s % 3) * 3.4 - Math.cos(s * 1.7) * 1.8,
        by: Math.sin(ang) * 3.2 + 0.5,
        bz: Math.cos(ang) * 3.8,
        len: 34 + (s % 4) * 3.6 + Math.sin(s * 2.3) * 2.6,
        drop: -1.2 - (s % 3) * 1.0,
        fan: Math.cos(ang) * 2.2 + Math.sin(s * 1.9) * 1.1,
      });
    }

    const tCount = STRANDS * RIBBONS * ROWS * 2;
    const tpos = new Float32Array(tCount * 3);
    const tcol = new Float32Array(tCount * 3);
    const tgeo = new T.BufferGeometry();
    {
      const idx = [];
      let vbase = 0;
      for (let s = 0; s < STRANDS; s++) {
        for (let r = 0; r < RIBBONS; r++) {
          for (let i = 0; i < SEG; i++) {
            const a = vbase + i * 2;
            const b = a + 1;
            const c = a + 2;
            const d = a + 3;
            idx.push(a, c, b, b, c, d);
          }
          vbase += ROWS * 2;
        }
      }
      tgeo.setIndex(idx);
    }
    tgeo.setAttribute('position', new T.BufferAttribute(tpos, 3).setUsage(T.DynamicDrawUsage));
    tgeo.setAttribute('color', new T.BufferAttribute(tcol, 3).setUsage(T.DynamicDrawUsage));
    tgeo.userData.owned = true;
    const tmat = new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    });
    tmat.userData.owned = true;
    const tendrils = new T.Mesh(tgeo, tmat);
    tendrils.frustumCulled = false;
    group.add(tendrils);

    /* ------------------------------------------------------------------ *
     *  note / spore particles, glowing tendril tips
     * ------------------------------------------------------------------ */
    const sporeGeo = new T.BufferGeometry();
    {
      const N = 56;
      const p = new Float32Array(N * 3);
      const ph = new Float32Array(N);
      const sz = new Float32Array(N);
      const sp = new Float32Array(N);
      const rnd = kit.seeded(9137);
      for (let i = 0; i < N; i++) {
        const a = rnd(0, Math.PI * 2);
        const rad = 15 + Math.pow(rnd(0, 1), 0.7) * 22;
        p[i * 3] = Math.cos(a) * rad * 0.9 - 4;
        p[i * 3 + 1] = Math.sin(a) * rad * 0.55 + Math.sin(a * 3.0) * 3;
        p[i * 3 + 2] = Math.sin(a) * rad;
        ph[i] = a + rnd(0, 1.2);
        sz[i] = 1.4 + rnd(0, 1) * 2.2;
        sp[i] = 0.08 + rnd(0, 1) * 0.20;
      }
      sporeGeo.setAttribute('position', new T.BufferAttribute(p, 3));
      sporeGeo.setAttribute('aPhase', new T.BufferAttribute(ph, 1));
      sporeGeo.setAttribute('aSize', new T.BufferAttribute(sz, 1));
      sporeGeo.setAttribute('aSpeed', new T.BufferAttribute(sp, 1));
      sporeGeo.userData.owned = true;
    }
    const sporeMat = smat({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0.2 } },
      vertexShader: SPORE_V,
      fragmentShader: SPORE_F,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const spores = new T.Points(sporeGeo, sporeMat);
    spores.frustumCulled = false;
    group.add(spores);

    const TIP_N = STRANDS * 3;
    const tipGeo = new T.BufferGeometry();
    const tipPos = new Float32Array(TIP_N * 3);
    const tipPhase = new Float32Array(TIP_N);
    const tipSize = new Float32Array(TIP_N);
    for (let i = 0; i < TIP_N; i++) {
      tipPhase[i] = i * 1.7;
      tipSize[i] = 2.6 + (i % 3) * 1.1;
    }
    tipGeo.setAttribute('position', new T.BufferAttribute(tipPos, 3).setUsage(T.DynamicDrawUsage));
    tipGeo.setAttribute('aPhase', new T.BufferAttribute(tipPhase, 1));
    tipGeo.setAttribute('aSize', new T.BufferAttribute(tipSize, 1));
    tipGeo.userData.owned = true;
    const tipMat = smat({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0.2 } },
      vertexShader: TIP_V,
      fragmentShader: TIP_F,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const tips = new T.Points(tipGeo, tipMat);
    tips.frustumCulled = false;
    group.add(tips);

    /* ------------------------------------------------------------------ *
     *  halos / stun
     * ------------------------------------------------------------------ */
    const glow = kit.makeGlowSprite(0xa855ff, 58, 0.30);
    glow.position.set(-2, 1, 0);
    group.add(glow);

    const mawGlow = kit.makeGlowSprite(0xc06bff, 30, 0.36);
    mawGlow.position.set(31.5, MOUTH_Y, 0);
    group.add(mawGlow);
    mawGlow.material.userData.owned = true;

    const tailGlow = kit.makeGlowSprite(0x54e8ff, 38, 0.12);
    tailGlow.position.set(-32, 1, 0);
    group.add(tailGlow);
    tailGlow.material.userData.owned = true;

    const stunMat = new T.MeshBasicMaterial({
      color: 0x9df3ff,
      transparent: true,
      opacity: 0.5,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    stunMat.userData.owned = true;
    const stun = new T.Group();
    {
      const r1 = new T.Mesh(cached('wrStun1', () => {
        const q = new T.TorusGeometry(17, 0.42, 5, 48);
        q.rotateX(Math.PI / 2);
        return q;
      }), stunMat);
      const r2 = new T.Mesh(cached('wrStun2', () => {
        const q = new T.TorusGeometry(19, 0.22, 4, 44);
        q.rotateX(Math.PI / 2);
        q.rotateZ(0.35);
        return q;
      }), stunMat);
      stun.add(r1, r2);
    }
    stun.visible = false;
    group.add(stun);

    /* ------------------------------------------------------------------ *
     *  per-frame tendril drawing
     * ------------------------------------------------------------------ */
    const P = [];
    for (let s = 0; s < STRANDS; s++) {
      P.push({
        pts: new Float32Array((SEG + 1) * 3),
        tan: new Float32Array((SEG + 1) * 3),
        side: new Float32Array((SEG + 1) * 3),
        bin: new Float32Array((SEG + 1) * 3),
      });
    }
    const _a = new T.Vector3();
    const _b = new T.Vector3();
    const _c = new T.Vector3();
    const UP = new T.Vector3(0, 1, 0);

    function strandPos(st, t, time, aggro, out) {
      const sp = 1.0 + aggro * 0.5;
      const a1 = st.seed + t * 2.3 - time * 1.25 * sp;
      const a2 = st.seed * 1.7 + t * 3.1 - time * 1.75 * sp;
      const drag = t * t;
      out.x = st.bx - t * st.len * (1.0 + 0.04 * Math.sin(a1 * 0.6));
      out.y = st.by + Math.sin(a1) * (0.7 + 4.4 * drag)
            + Math.sin(a2 * 1.27) * (0.4 + 1.7 * drag)
            + st.drop * drag;
      out.z = st.bz + Math.sin(a2) * (0.7 + 3.0 * drag) + st.fan * drag;
      return out;
    }

    function buildTendrils(time, aggro) {
      for (let s = 0; s < STRANDS; s++) {
        const st = STR[s];
        const buf = P[s];
        for (let i = 0; i <= SEG; i++) {
          const p = strandPos(st, i / SEG, time, aggro, _a);
          buf.pts[i * 3] = p.x;
          buf.pts[i * 3 + 1] = p.y;
          buf.pts[i * 3 + 2] = p.z;
        }
        for (let i = 0; i <= SEG; i++) {
          const i0 = i > 0 ? i - 1 : 0;
          const i1 = i < SEG ? i + 1 : SEG;
          _a.set(
            buf.pts[i1 * 3] - buf.pts[i0 * 3],
            buf.pts[i1 * 3 + 1] - buf.pts[i0 * 3 + 1],
            buf.pts[i1 * 3 + 2] - buf.pts[i0 * 3 + 2]
          );
          if (_a.lengthSq() < 1e-6) _a.set(-1, 0, 0);
          _a.normalize();
          _b.crossVectors(_a, UP);
          if (_b.lengthSq() < 1e-5) _b.set(0, 0, 1);
          _b.normalize();
          _c.crossVectors(_a, _b).normalize();
          buf.tan[i * 3] = _a.x; buf.tan[i * 3 + 1] = _a.y; buf.tan[i * 3 + 2] = _a.z;
          buf.side[i * 3] = _b.x; buf.side[i * 3 + 1] = _b.y; buf.side[i * 3 + 2] = _b.z;
          buf.bin[i * 3] = _c.x; buf.bin[i * 3 + 1] = _c.y; buf.bin[i * 3 + 2] = _c.z;
        }

        for (let r = 0; r < RIBBONS; r++) {
          const fork = r >= 2;
          const sgn = r === 3 ? -1 : 1;
          for (let i = 0; i <= SEG; i++) {
            const t = i / SEG;
            let bx, by, bz, sx, sy, sz, wMul = 1, f = 0;
            const px = buf.pts[i * 3], py = buf.pts[i * 3 + 1], pz = buf.pts[i * 3 + 2];
            let nx = buf.side[i * 3], ny = buf.side[i * 3 + 1], nz = buf.side[i * 3 + 2];
            let mx = buf.bin[i * 3], my = buf.bin[i * 3 + 1], mz = buf.bin[i * 3 + 2];
            // twist the ribbon around the tangent as it trails away
            const tw = t * 3.4 - time * 0.55 + st.seed;
            const cw = Math.cos(tw), sw = Math.sin(tw);
            const tx2 = nx * cw + mx * sw;
            const ty2 = ny * cw + my * sw;
            const tz2 = nz * cw + mz * sw;
            const bx2 = mx * cw - nx * sw;
            const by2 = my * cw - ny * sw;
            const bz2 = mz * cw - nz * sw;
            nx = tx2; ny = ty2; nz = tz2;
            mx = bx2; my = by2; mz = bz2;

            if (!fork) {
              bx = px; by = py; bz = pz;
              if (r === 0) { sx = nx; sy = ny; sz = nz; }
              else { sx = mx * 0.8; sy = my * 0.8; sz = mz * 0.8; }
            } else {
              f = clamp((t - 0.60) / 0.42, 0, 1);
              const off = sgn * 8.5 * f * f;
              bx = px + mx * off + nx * sgn * f * 1.6;
              by = py + my * off + ny * sgn * f * 1.6 + f * 1.2;
              bz = pz + mz * off + nz * sgn * f * 1.6;
              sx = nx * (1.0 - f * 0.45) + mx * 0.35;
              sy = ny * (1.0 - f * 0.45) + my * 0.35;
              sz = nz * (1.0 - f * 0.45) + mz * 0.35;
              wMul = 0.5 * (1.0 - f * 0.25);
            }
            const sl = Math.hypot(sx, sy, sz) || 1;
            sx /= sl; sy /= sl; sz /= sl;
            const base = fork ? (0.36 * Math.pow(1.0 - f, 0.5) + 0.022)
                              : (0.62 * Math.pow(1.0 - t, 0.95) + 0.035);
            const pulseW = 0.82 + 0.18 * Math.sin(time * 4.2 + s * 1.7 + t * 5.0);
            const wd = base * wMul * pulseW;
            const vi = (s * RIBBONS * ROWS + r * ROWS + i) * 2;
            const o0 = vi * 3;
            tpos[o0] = bx + sx * wd;
            tpos[o0 + 1] = by + sy * wd;
            tpos[o0 + 2] = bz + sz * wd;
            tpos[o0 + 3] = bx - sx * wd;
            tpos[o0 + 4] = by - sy * wd;
            tpos[o0 + 5] = bz - sz * wd;

            // violet root -> cyan tip, dim base, soft hot tip
            const tt = fork ? 0.55 + 0.45 * f : t;
            const fadeIn = Math.min(1, t * 4.0);
            const glowT = (0.10 + 0.62 * tt * tt) * fadeIn;
            const pulse = 0.70 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(t * 6.6 - time * 4.0 + s * 1.7), 3.0);
            const bright = glowT * pulse * (0.34 + aggro * 0.34) * (0.20 + 0.95 * tt);
            const cr = (0.58 - 0.30 * tt + aggro * 0.45 * tt) * bright;
            const cg = (0.08 + 0.62 * tt) * bright;
            const cb = (0.95 - 0.05 * tt) * bright;
            const dim = r === 1 ? 0.55 : (fork ? 0.62 : 1.0);
            tcol[o0] = cr * dim; tcol[o0 + 1] = cg * dim; tcol[o0 + 2] = cb * dim;
            tcol[o0 + 3] = cr * dim * 0.82;
            tcol[o0 + 4] = cg * dim * 0.82;
            tcol[o0 + 5] = cb * dim * 0.82;
          }
        }
      }
      tgeo.attributes.position.needsUpdate = true;
      tgeo.attributes.color.needsUpdate = true;

      let ti = 0;
      for (let s = 0; s < STRANDS; s++) {
        const buf = P[s];
        const idx = SEG;
        for (let k = 0; k < 3; k++) {
          let x = buf.pts[idx * 3], y = buf.pts[idx * 3 + 1], z = buf.pts[idx * 3 + 2];
          if (k > 0) {
            const sgn = k === 1 ? 1 : -1;
            const f = clamp((1.0 - 0.60) / 0.42, 0, 1);
            const off = sgn * 8.5 * f * f;
            x += buf.bin[idx * 3] * off + buf.side[idx * 3] * sgn * f * 1.6;
            y += buf.bin[idx * 3 + 1] * off + buf.side[idx * 3 + 1] * sgn * f * 1.6 + f * 1.2;
            z += buf.bin[idx * 3 + 2] * off + buf.side[idx * 3 + 2] * sgn * f * 1.6;
          }
          tipPos[ti * 3] = x;
          tipPos[ti * 3 + 1] = y;
          tipPos[ti * 3 + 2] = z;
          ti++;
        }
      }
      tipGeo.attributes.position.needsUpdate = true;
    }

    /* ------------------------------------------------------------------ *
     *  userData contract + update
     * ------------------------------------------------------------------ */
    const ud = {
      mat,
      glow,
      stun,
      stunMat,
      update,
    };
    group.userData.wraith = ud;

    function update(node, ww, time) {
      const t = time || 0;
      const aggro = clamp(mat.uniforms.uAggro.value || 0, 0, 1);

      mat.uniforms.uTime.value = t;
      throatMat.uniforms.uTime.value = t;
      membMat.uniforms.uTime.value = t;
      crestMat.uniforms.uTime.value = t;
      veinMat.uniforms.uTime.value = t;
      wingMat.uniforms.uTime.value = t;
      sporeMat.uniforms.uTime.value = t;
      tipMat.uniforms.uTime.value = t;

      throatMat.uniforms.uAggro.value = aggro;
      membMat.uniforms.uAggro.value = aggro;
      crestMat.uniforms.uAggro.value = aggro;
      veinMat.uniforms.uAggro.value = aggro;
      wingMat.uniforms.uAggro.value = aggro;
      sporeMat.uniforms.uAggro.value = aggro;
      tipMat.uniforms.uAggro.value = aggro;

      // body contracts and shivers as it gets hungry
      const breath = 1 + Math.sin(t * 1.05 + phase) * 0.012 - aggro * 0.055;
      bodyG.scale.set(1 - aggro * 0.018, breath, breath);
      bodyG.rotation.z = Math.sin(t * 6.6) * 0.006 * aggro;

      // the maw winds slowly
      mawG.rotation.x = t * (0.16 + aggro * 0.22);

      // membranes flex at the root
      const flap = Math.sin(t * 0.9 + phase) * 0.05 + aggro * 0.05;
      wingL.rotation.x = flap;
      wingR.rotation.x = -flap;
      veil.rotation.x = Math.sin(t * 0.7) * 0.03;

      // halo breathing
      const gs = 54 + Math.sin(t * 0.85) * 6 + aggro * 12;
      glow.scale.set(gs, gs, 1);
      mawGlow.material.opacity = 0.14 + 0.08 * Math.sin(t * 2.4) + aggro * 0.16;
      mawGlow.scale.setScalar(20 + 4 * Math.sin(t * 2.4) + aggro * 6);
      tailGlow.material.opacity = 0.07 + 0.04 * Math.sin(t * 1.7 + 1.2);

      stun.rotation.x = t * 1.1;
      stun.rotation.z = t * 0.63;
      stun.scale.setScalar(1 + Math.sin(t * 6.0) * 0.03);

      buildTendrils(t, aggro);
    }

    // initial pose so the first frame is already correct
    buildTendrils(0, 0.2);

    return group;
  };
})();
