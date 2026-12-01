/* models/sky.js — 天穹着色器 · IBL 环境贴图 · 标题画面巨行星
 *
 * 契约见 models/README.md:
 *   sky(kit)    -> { material, env? }
 *   planet(kit) -> { mesh, material?, update? }
 *
 * 设计:
 *   - 星云 / 细节噪声用一次性离屏渲染生成（GPU），运行期只做贴图采样。
 *   - 星点完全程序化（cell hash），可随航向旋转、按星闪烁，无贴图接缝。
 *   - 一切最终颜色乘 uBg（游戏 1 / gallery 0.28）。
 */
(function () {
  'use strict';

  const T = window.THREE;
  if (!T) return;
  window.SpacesongModels = window.SpacesongModels || {};

  const QUAD_VS = `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  /* ---------------------------------------------------------------- *
   *  GPU 侧可平铺噪声：周期性 value noise，用于星云/细节两张纹理
   * ---------------------------------------------------------------- */
  const NOISE_GLSL = `
    float hash12(vec2 p){
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }
    float vnoise(vec2 p, float period){
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash12(mod(i, period));
      float b = hash12(mod(i + vec2(1.0, 0.0), period));
      float c = hash12(mod(i + vec2(0.0, 1.0), period));
      float d = hash12(mod(i + vec2(1.0, 1.0), period));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }
    float pfbm(vec2 p, float period, int oct){
      float s = 0.0, amp = 1.0, norm = 0.0, per = period;
      for (int i = 0; i < 7; i++){
        if (i >= oct) break;
        s += vnoise(p, per) * amp;
        norm += amp;
        p *= 2.0; per *= 2.0; amp *= 0.5;
      }
      return (s / norm) * 2.0 - 1.0;
    }
  `;

  const CACHE = {};

  function renderField(kit, size, frag, uniforms, wrap) {
    const renderer = kit.renderer;
    const rt = new T.WebGLRenderTarget(size, size, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: T.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
      wrapS: wrap || T.RepeatWrapping,
      wrapT: wrap || T.RepeatWrapping,
    });
    const mat = new T.ShaderMaterial({
      uniforms: uniforms || {},
      vertexShader: QUAD_VS,
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
    });
    const scene = new T.Scene();
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    scene.add(quad);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(prev);
    mat.dispose();
    quad.geometry.dispose();
    // 保住 render target（贴图本身挂在它上面）
    rt.texture.userData.rt = rt;
    return rt.texture;
  }

  // R: 平滑云团  G: 域扭曲丝状  B: 高频颗粒  A: 大尺度团块
  function detailTexture(kit) {
    if (CACHE.detail) return CACHE.detail;
    const frag = `
      precision highp float;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main(){
        vec2 uv = vUv;
        vec2 w = vec2(
          pfbm(uv * 3.0 + vec2(1.3, 7.7), 3.0, 4),
          pfbm(uv * 3.0 + vec2(9.1, 2.4), 3.0, 4)
        );
        float r = pfbm(uv * 4.0, 4.0, 6) * 0.5 + 0.5;
        float g = pfbm(uv * 6.0 + w * 0.60, 6.0, 5) * 0.5 + 0.5;
        float b = pfbm(uv * 20.0 + w * 0.30, 20.0, 4) * 0.5 + 0.5;
        float a = pfbm(uv * 2.0 + 5.0, 2.0, 5) * 0.5 + 0.5;
        gl_FragColor = vec4(r, g, b, a);
      }
    `;
    CACHE.detail = renderField(kit, 512, frag, {});
    return CACHE.detail;
  }

  // 星云底图：青蓝 / 紫 / 少量暖橙，暗尘埃带吃掉亮度。线性空间，供加法叠加
  function nebulaTexture(kit) {
    if (CACHE.nebula) return CACHE.nebula;
    const frag = `
      precision highp float;
      varying vec2 vUv;
      ${NOISE_GLSL}

      float ribbon(vec2 p, vec2 a, vec2 b, float w){
        vec2 ab = b - a;
        float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
        vec2 q = p - (a + ab * t);
        return exp(-dot(q, q) / (w * w));
      }

      void main(){
        vec2 uv = vUv;
        vec2 w = vec2(
          pfbm(uv * 2.0 + vec2(3.1, 7.7), 2.0, 4),
          pfbm(uv * 2.0 + vec2(9.1, 2.4), 2.0, 4)
        );
        vec2 q = uv + w * 0.22;

        float n1 = pfbm(q * 4.0, 4.0, 5) * 0.5 + 0.5;
        float n2 = pfbm(q * 9.0 + w * 0.4, 9.0, 4) * 0.5 + 0.5;
        float n3 = pfbm(q * 22.0, 22.0, 3) * 0.5 + 0.5;
        float dust = pfbm(q * 6.0 + 17.0, 6.0, 4) * 0.5 + 0.5;
        float hue = pfbm(q * 3.0 + 31.0, 3.0, 3) * 0.5 + 0.5;

        // 三条有辨识度的星云带，其余保持真黑
        // 贴图 v 经屏幕中心映射：上半个屏幕对应 v > 0.5
        float mask = ribbon(uv, vec2(0.09, 0.72), vec2(0.54, 0.60), 0.090)
                   + ribbon(uv, vec2(0.62, 0.44), vec2(0.82, 0.68), 0.060) * 0.85
                   + ribbon(uv, vec2(0.26, 0.56), vec2(0.46, 0.38), 0.052) * 0.62;
        mask = smoothstep(0.10, 0.76, mask);

        float dens = mask * smoothstep(0.30, 0.68, n1 * 0.55 + n2 * 0.45);
        dens *= 0.35 + 0.90 * smoothstep(0.15, 0.85, n3);
        dens *= 1.0 - 0.85 * smoothstep(0.50, 0.80, dust);
        dens = pow(max(dens, 0.0), 1.35);

        vec3 cool   = vec3(0.06, 0.26, 0.58);
        vec3 teal   = vec3(0.05, 0.42, 0.42);
        vec3 violet = vec3(0.26, 0.12, 0.52);
        vec3 warm   = vec3(0.85, 0.42, 0.18);
        vec3 col = mix(cool, violet, smoothstep(0.35, 0.80, hue));
        col = mix(col, teal, smoothstep(0.40, 0.70, n2) * 0.28);
        col = mix(col, warm, smoothstep(0.80, 0.98, n3) * 0.30);
        col *= 0.45 + 1.2 * n3;
        col = mix(vec3(dot(col, vec3(0.30, 0.50, 0.20))), col, 0.64);

        gl_FragColor = vec4(col * dens * 0.24, dens);
      }
    `;
    CACHE.nebula = renderField(kit, 1024, frag, {}, T.ClampToEdgeWrapping);
    return CACHE.nebula;
  }

  /* ---------------------------------------------------------------- *
   *  equirect 环境贴图（PBR 金属反射用）
   * ---------------------------------------------------------------- */
  function envTexture(kit) {
    const W = 1024, H = 512;
    const c = kit.makeCanvas(W, H);
    const x = c.getContext('2d');

    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0.00, '#243352');
    bg.addColorStop(0.20, '#15243c');
    bg.addColorStop(0.40, '#0b1626');
    bg.addColorStop(0.53, '#060c16');
    bg.addColorStop(0.70, '#02040a');
    bg.addColorStop(1.00, '#000102');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);

    const blob = (px, py, r, col) => {
      const gg = x.createRadialGradient(px, py, 0, px, py, r);
      gg.addColorStop(0, col);
      gg.addColorStop(0.45, col.replace(/[\d.]+\)$/, (m) => (parseFloat(m) * 0.35).toFixed(3) + ')'));
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gg;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    };

    x.globalCompositeOperation = 'lighter';
    // 冷色星云反光
    blob(W * 0.63, H * 0.26, 230, 'rgba(58,132,214,0.34)');
    blob(W * 0.81, H * 0.22, 160, 'rgba(124,86,208,0.26)');
    blob(W * 0.40, H * 0.32, 190, 'rgba(64,150,190,0.17)');
    blob(W * 0.12, H * 0.16, 150, 'rgba(88,110,190,0.16)');
    // 银河带（一道斜向冷光，给金属拉出长条反射）
    x.save();
    x.translate(W * 0.52, H * 0.31);
    x.rotate(-0.16);
    const band = x.createLinearGradient(0, -46, 0, 46);
    band.addColorStop(0, 'rgba(0,0,0,0)');
    band.addColorStop(0.5, 'rgba(150,178,225,0.20)');
    band.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = band;
    x.fillRect(-W * 0.55, -46, W * 1.1, 92);
    x.restore();
    // 暖色太阳：小核心 + 大光晕
    blob(W * 0.205, H * 0.265, 168, 'rgba(255,166,96,0.34)');
    blob(W * 0.205, H * 0.265, 46, 'rgba(255,224,188,0.92)');
    blob(W * 0.205, H * 0.265, 15, 'rgba(255,252,244,1.0)');
    // 稀疏星点高光
    for (let i = 0; i < 26; i++) {
      const px = (i * 397) % W;
      const py = H * 0.06 + ((i * 233) % Math.floor(H * 0.44));
      blob(px, py, 2.2 + (i % 3), i % 4 === 0 ? 'rgba(255,214,170,0.55)' : 'rgba(200,225,255,0.42)');
    }
    x.globalCompositeOperation = 'source-over';

    // 下半球压到近黑
    const dk = x.createLinearGradient(0, H * 0.50, 0, H);
    dk.addColorStop(0, 'rgba(0,2,6,0)');
    dk.addColorStop(0.42, 'rgba(0,2,6,0.74)');
    dk.addColorStop(1, 'rgba(0,0,0,0.96)');
    x.fillStyle = dk;
    x.fillRect(0, Math.floor(H * 0.5), W, Math.ceil(H * 0.5));

    return kit.canvasTexture(c, true);
  }

  /* ---------------------------------------------------------------- *
   *  天穹
   * ---------------------------------------------------------------- */
  const SKY_FS = `
    precision highp float;
    uniform sampler2D uNeb, uDet;
    uniform vec2 uCam;
    uniform float uTime, uAspect, uYaw, uBg;
    varying vec2 vUv;

    vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * p; }
    float hash21(vec2 p){
      p = fract(p * vec2(123.34, 345.45));
      p += dot(p, p + 34.345);
      return fract(p.x * p.y);
    }
    vec2 hash22(vec2 p){
      vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.xx + p3.yz) * p3.zy);
    }

    // 三层程序化星点：不用贴图，随 uYaw 整体旋转，按 cell hash 独立闪烁
    vec3 starLayer(vec2 p, float cells, float dens, float size, float gain, float seed, float twk){
      vec2 g = p * cells;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float rh = hash21(id + seed);
      float on = step(rh, dens);
      vec2 o = (hash22(id + seed * 7.13) - 0.5) * 0.55;
      float d = length(f - o);
      float core = max(0.0, 1.0 - d / size);
      core *= core;
      float mag = pow(hash21(id + seed * 3.77), 2.4);
      float tw = mix(1.0, 0.58 + 0.42 * sin(uTime * (0.8 + 2.6 * rh) + rh * 61.0), twk);
      vec3 tint = mix(vec3(0.62, 0.76, 1.0), vec3(1.0, 0.85, 0.68), hash21(id + seed * 11.3));
      return tint * (core * mag * gain * on * tw);
    }

    // 少量亮星 + 十字星芒
    vec3 brightLayer(vec2 p, float cells, float dens, float seed){
      vec2 g = p * cells;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float rh = hash21(id + seed);
      vec2 o = (hash22(id + seed * 3.1) - 0.5) * 0.50;
      vec2 v = abs(f - o);
      float d = length(f - o);
      float core = max(0.0, 1.0 - d / 0.048);
      core = core * core * core;
      float halo = exp(-d * d * 90.0) * 0.15;
      float armX = exp(-v.y * v.y * 1800.0) * exp(-v.x * 12.0);
      float armY = exp(-v.x * v.x * 1800.0) * exp(-v.y * 12.0);
      float tw = 0.72 + 0.28 * sin(uTime * (0.6 + 1.8 * rh) + rh * 29.0);
      vec3 tint = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.90, 0.76), hash21(id + seed * 4.7));
      return tint * (core * 0.95 + halo + (armX + armY) * 0.16) * step(rh, dens) * tw;
    }

    void main(){
      vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
      float r = length(p);
      float t = uTime;

      // 底色：深蓝黑，中心略亮
      vec3 col = vec3(0.0036, 0.0064, 0.0128);
      col += vec3(0.0075, 0.0130, 0.0260) * (1.0 - smoothstep(0.0, 0.92, r));

      // ---- 星云（单张贴图 + 两层细节调制，轻微流动） ----
      vec2 nebUv = rot2(vUv - 0.5, uYaw * 0.60) * 0.62 + 0.5;
      nebUv += uCam * vec2(0.034, 0.022);
      nebUv += vec2(t * 0.0016, t * 0.0007);

      float d1 = texture2D(uDet, p * 2.35 + vec2(t * 0.0035, -t * 0.0018) + vec2(0.13, 0.57)).r;
      float d2 = texture2D(uDet, rot2(p, 1.9) * 3.6 + vec2(0.61, 0.29) + vec2(-t * 0.005, t * 0.0026)).g;
      vec4 neb = texture2D(uNeb, nebUv);
      float wisp = mix(0.35, 1.55, smoothstep(0.18, 0.80, d1));
      float fibre = mix(0.62, 1.30, smoothstep(0.18, 0.82, d2));
      vec3 nebCol = neb.rgb * (wisp * fibre * 0.92 + 0.10);
      nebCol *= 1.0 - 0.72 * smoothstep(0.42, 0.84, d2);
      // 尘埃带：斜向冷暗遮挡
      float dustLane = smoothstep(0.48, 0.90, texture2D(uDet, rot2(p, 2.1) * vec2(1.1, 2.8) + vec2(0.33, 0.71) + vec2(-t * 0.0022, 0.0)).b);
      nebCol *= 1.0 - 0.48 * dustLane;
      col += nebCol;

      // ---- 银河带：斜向密集微光 + 颗粒 + 暗裂缝 ----
      vec2 gp = rot2(p, -0.55 + uYaw);
      float gCore = exp(-gp.y * gp.y * 42.0);
      float gWide = exp(-gp.y * gp.y * 11.0);
      float gm = gCore * 0.70 + gWide * 0.30;
      vec2 gTexUv = vec2(gp.x * 1.35, gp.y * 4.2) + vec2(0.37, 0.11) + vec2(t * 0.0016, -t * 0.0008);
      float gTex = texture2D(uDet, gTexUv).g;
      float gTex2 = texture2D(uDet, gTexUv * 2.7 + 0.5).b;
      float grain = 0.52 + 0.85 * gTex;
      vec3 galCol = mix(vec3(0.30, 0.42, 0.68), vec3(0.62, 0.54, 0.42), smoothstep(0.55, 0.95, gTex) * 0.35);
      col += galCol * gm * grain * (0.55 + 0.6 * gTex2) * 0.018;

      float rift = exp(-pow((gp.y + 0.030 + 0.012 * sin(gp.x * 6.0)) * 55.0, 2.0));
      col *= 1.0 - rift * 0.20 * smoothstep(0.30, 0.70, gTex);

      // ---- 星点 ----
      vec2 sp = rot2(p, uYaw) + uCam * vec2(0.10, 0.035);
      float gmStar = 0.55 + 1.35 * smoothstep(0.10, 0.95, gm);

      vec3 sFar = starLayer(sp, 220.0, 0.078, 0.145, 0.34, 7.0, 0.55) * gmStar;
      vec3 sMid = starLayer(sp * 1.07 + 0.31, 100.0, 0.052, 0.125, 0.80, 23.0, 1.0)
                * (0.78 + 0.45 * gmStar);
      // 亮星统一采样（不做 RGB 分离，避免伪色斑）
      vec3 sHi = brightLayer(sp * 1.02, 26.0, 0.020, 51.0);

      col += sFar * 0.68 + sMid * 0.92 + sHi * 1.02;

      // ---- 收尾：极淡暗角 + 边缘冷色偏移 ----
      col *= mix(0.86, 1.0, smoothstep(1.25, 0.25, r));
      col *= 1.0 + vec3(-0.03, 0.005, 0.07) * smoothstep(0.40, 1.15, r);

      gl_FragColor = vec4(max(col, vec3(0.0)) * uBg, 1.0);
    }
  `;

  function sky(kit) {
    const det = detailTexture(kit);
    const neb = nebulaTexture(kit);
    const env = envTexture(kit);

    const material = new T.ShaderMaterial({
      uniforms: {
        uNeb: { value: neb },
        uDet: { value: det },
        uCam: { value: new T.Vector2(0, 0) },
        uYaw: { value: 0 },
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uBg: { value: 1 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: SKY_FS,
      depthTest: false,
      depthWrite: false,
    });

    return { material: material, env: env };
  }

  /* ---------------------------------------------------------------- *
   *  标题画面巨行星
   * ---------------------------------------------------------------- */
  const PLANET_LIGHT = new T.Vector3(-0.72, 0.34, 0.60).normalize();
  const RING_TILT = 0.60;
  const RING_NORMAL = new T.Vector3(0, Math.cos(RING_TILT), Math.sin(RING_TILT)).normalize();
  const RING_INNER = 1.22;
  const RING_OUTER = 1.88;
  const RING_QUAT = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), RING_NORMAL);

  // 行星与环共用的径向密度（r 以行星半径为单位）
  const RING_DENSITY_GLSL = `
    float ringDensity(float r){
      if (r < 1.22 || r > 1.88) return 0.0;
      float env = smoothstep(1.22, 1.265, r) * (1.0 - smoothstep(1.80, 1.88, r));
      float bands = 0.62 + 0.38 * sin(r * 88.0 + 1.2) * sin(r * 37.0 - 0.6);
      float g = 1.0;
      g *= 1.0 - 0.88 * (1.0 - smoothstep(0.0, 0.019, abs(r - 1.418)));
      g *= 1.0 - 0.76 * (1.0 - smoothstep(0.0, 0.015, abs(r - 1.552)));
      g *= 1.0 - 0.94 * (1.0 - smoothstep(0.0, 0.012, abs(r - 1.668)));
      g *= 1.0 - 0.84 * (1.0 - smoothstep(0.0, 0.010, abs(r - 1.790)));
      return env * bands * g;
    }
  `;

  const PLANET_VS = `
    varying vec2 vUv;
    varying vec3 vN;
    varying vec3 vWP;
    varying vec3 vObj;
    void main(){
      vUv = uv;
      vObj = normalize(position);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWP = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const PLANET_FS = `
    precision highp float;
    uniform sampler2D uDet;
    uniform vec3 uLight, uRingN;
    uniform float uTime, uSpin, uRingIn, uRingOut;
    varying vec2 vUv;
    varying vec3 vN;
    varying vec3 vWP;
    varying vec3 vObj;
    ${RING_DENSITY_GLSL}

    void main(){
      vec3 N = normalize(vN);
      vec3 V = normalize(cameraPosition - vWP);
      vec3 L = normalize(uLight);
      vec3 P = normalize(vObj);

      float lat = P.y;
      float lon = atan(P.z, P.x) * 0.15915494 + uSpin;
      float ndl = dot(N, L);
      float ndv = clamp(dot(N, V), 0.0, 1.0);

      // --- 湍流条带：两个尺度的噪声扭曲纬向条纹（经度倍数取整保证接缝无痕）
      float wa = texture2D(uDet, vec2(lon * 2.0 + uSpin * 0.30, lat * 1.30 + 0.17)).g;
      float wb = texture2D(uDet, vec2(lon * 4.0 + uSpin * 0.50, lat * 2.70 + 0.43)).r;
      float warp = (wa - 0.5) * 1.15 + (wb - 0.5) * 0.55;
      float bc = lat * 8.4 + warp * 2.6;
      float b1 = sin(bc);
      float b2 = sin(bc * 2.17 + 1.4 + warp * 2.0);
      float b3 = sin(bc * 4.31 + 2.7);
      float streak = texture2D(uDet, vec2(lon * 7.0 + uSpin * 0.9, lat * 38.0)).b;
      float streak2 = texture2D(uDet, vec2(lon * 13.0 - uSpin * 1.2, lat * 74.0 + 0.5)).b;

      vec3 cDeep  = vec3(0.030, 0.052, 0.076);
      vec3 cSteel = vec3(0.090, 0.130, 0.160);
      vec3 cBone  = vec3(0.275, 0.248, 0.198);
      vec3 cRust  = vec3(0.300, 0.140, 0.070);
      vec3 base = mix(cDeep, cSteel, smoothstep(-0.85, 0.85, b1));
      base = mix(base, cBone, smoothstep(0.58, 1.0, b2) * 0.62);
      base = mix(base, cRust, smoothstep(0.68, 1.0, b3) * 0.24);
      base *= 0.48 + 1.05 * streak;
      base *= 0.72 + 0.55 * streak2;
      base *= mix(1.0, 0.52, smoothstep(0.55, 0.96, abs(lat)));

      // --- 风暴 1：暖色大漩涡
      vec2 sd = vec2(lon - 0.32, (lat + 0.20) * 1.9);
      sd.x -= floor(sd.x + 0.5);
      float sr = length(sd);
      float sa = atan(sd.y, sd.x);
      float spiral = sin(sa * 2.0 - sr * 46.0 + uTime * 0.16);
      base = mix(base, vec3(0.400, 0.255, 0.150), smoothstep(0.080, 0.0, sr) * 0.55);
      base *= 1.0 + (1.0 - smoothstep(0.055, 0.145, sr)) * smoothstep(0.030, 0.090, sr) * 0.30 * spiral;

      // --- 风暴 2：冷色小漩涡
      vec2 sd2 = vec2(lon - 0.72, (lat - 0.28) * 1.7);
      sd2.x -= floor(sd2.x + 0.5);
      float sr2 = length(sd2);
      float sa2 = atan(sd2.y, sd2.x);
      base = mix(base, vec3(0.095, 0.195, 0.255), smoothstep(0.062, 0.0, sr2) * 0.50);
      base *= 1.0 + (1.0 - smoothstep(0.040, 0.110, sr2)) * smoothstep(0.020, 0.070, sr2)
                   * 0.22 * sin(sa2 * 3.0 - sr2 * 60.0 - uTime * 0.20);

      // --- 风暴 3：南半球小白斑
      vec2 sd3 = vec2(lon - 0.08, (lat + 0.52) * 2.4);
      sd3.x -= floor(sd3.x + 0.5);
      float sr3 = length(sd3);
      base = mix(base, vec3(0.42, 0.40, 0.35), smoothstep(0.048, 0.0, sr3) * 0.42);

      // --- 光照：硬边缘昼夜终止线 + 冷色环境
      float day = smoothstep(-0.10, 0.62, ndl);
      vec3 sun = vec3(1.0, 0.94, 0.86);
      vec3 amb = vec3(0.016, 0.026, 0.044);
      vec3 col = base * (amb * 1.10 + sun * day * 1.16);

      // 云影（同一套细节纹理，偏移一点）
      float csh = texture2D(uDet, vec2(lon * 5.0 + uSpin * 0.9, lat * 9.0 + 0.31)).g;
      col *= 1.0 - smoothstep(0.50, 0.82, csh) * 0.26 * day;

      // --- 环在行星上的投影
      float rs = 1.0;
      float denom = dot(L, uRingN);
      if (denom > 0.0005){
        float th = -dot(P, uRingN) / denom;
        if (th > 0.0){
          float hr = length(P + L * th);
          rs = 1.0 - ringDensity(hr) * 0.55;
        }
      }
      col *= rs;

      // --- 大气边缘散射 + 晨昏线暖色
      float rim = pow(1.0 - ndv, 3.4);
      col += vec3(0.20, 0.44, 0.86) * rim * (0.18 + 0.80 * smoothstep(-0.55, 0.80, ndl)) * 0.80;
      col += vec3(1.00, 0.62, 0.34) * rim * pow(1.0 - abs(ndl), 3.0) * 0.40;
      col += vec3(0.008, 0.013, 0.024) * (0.4 + 0.6 * ndv) * (1.0 - day * 0.60);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const CLOUD_FS = `
    precision highp float;
    uniform sampler2D uDet;
    uniform vec3 uLight;
    uniform float uTime;
    varying vec2 vUv;
    varying vec3 vN;
    varying vec3 vWP;
    varying vec3 vObj;

    void main(){
      vec3 N = normalize(vN);
      vec3 P = normalize(vObj);
      vec3 L = normalize(uLight);
      float lat = P.y;
      float lon = atan(P.z, P.x) * 0.15915494;
      float t = uTime;

      float n1 = texture2D(uDet, vec2(lon * 3.0 + t * 0.0035, lat * 19.0 + 0.21)).g;
      float n2 = texture2D(uDet, vec2(lon * 6.0 - t * 0.0050, lat * 34.0 + 0.62)).r;
      float cloud = smoothstep(0.52, 0.76, n1 * 0.60 + n2 * 0.48);
      cloud *= 0.45 + 0.55 * sin(lat * 21.0 + (n1 - 0.5) * 4.0);

      float ndl = dot(N, L);
      float lit = smoothstep(-0.10, 0.62, ndl);
      vec3 c = mix(vec3(0.026, 0.040, 0.060), vec3(0.72, 0.71, 0.66), lit);
      float a = clamp(cloud, 0.0, 1.0) * (0.03 + 0.27 * lit);
      gl_FragColor = vec4(c, a);
    }
  `;

  const ATMO_FS = `
    precision highp float;
    uniform vec3 uLight;
    varying vec3 vN;
    varying vec3 vWP;
    varying vec3 vObj;
    void main(){
      vec3 N = normalize(vN);
      vec3 V = normalize(cameraPosition - vWP);
      vec3 L = normalize(uLight);
      float ndl = dot(N, L);
      float ndv = abs(dot(N, V));
      float rim = pow(1.0 - ndv, 3.0);
      vec3 c = vec3(0.18, 0.42, 0.86) * rim * (0.12 + 0.64 * smoothstep(-0.45, 0.75, ndl));
      c += vec3(0.95, 0.58, 0.32) * pow(rim, 2.0) * smoothstep(-0.25, 0.20, ndl)
           * (1.0 - smoothstep(0.30, 0.62, ndl)) * 0.55;
      gl_FragColor = vec4(c, 1.0);
    }
  `;

  const RING_FS = `
    precision highp float;
    uniform sampler2D uDet;
    uniform vec3 uLightRing;
    uniform float uTime;
    varying vec3 vPos;
    varying vec2 vUv;
    ${RING_DENSITY_GLSL}

    void main(){
      float r = length(vPos.xy);
      float d = ringDensity(r);
      if (d < 0.004) discard;

      float g1 = texture2D(uDet, vPos.xy * 1.55 + 0.23).b;
      float g2 = texture2D(uDet, vPos.xy * 5.20 + 0.71).r;
      float grain = 0.32 + 0.95 * g1;

      vec3 warm = vec3(0.54, 0.48, 0.40);
      vec3 cool = vec3(0.34, 0.39, 0.47);
      vec3 col = mix(cool, warm, smoothstep(0.32, 0.78, g2));
      col *= 0.70 + 0.55 * smoothstep(1.30, 1.95, r);

      // 太阳方向上的明暗相位
      vec3 p = vec3(vPos.xy, 0.0);
      float phase = 0.5 + 0.5 * dot(normalize(p + vec3(0.0001, 0.0, 0.0)), normalize(uLightRing));
      col *= 0.72 + 0.45 * phase;

      // 行星在环上的投影（环自身局部空间：行星在原点，半径 1）
      float s = -dot(p, uLightRing);
      vec3 q = p - uLightRing * dot(p, uLightRing);
      float occl = (1.0 - smoothstep(0.90, 1.06, length(q))) * step(0.0, s);
      col *= 1.0 - 0.80 * occl;

      float alpha = d * (0.26 + 0.40 * grain) * (0.52 + 0.48 * g2) * 0.38 * (1.0 - 0.58 * smoothstep(1.55, 1.88, r));
      gl_FragColor = vec4(col, alpha);
    }
  `;

  function planet(kit) {
    const det = detailTexture(kit);
    const group = new T.Group();

    const bodyMat = new T.ShaderMaterial({
      uniforms: {
        uDet: { value: det },
        uLight: { value: PLANET_LIGHT.clone() },
        uRingN: { value: RING_NORMAL.clone() },
        uRingIn: { value: RING_INNER },
        uRingOut: { value: RING_OUTER },
        uTime: { value: 0 },
        uSpin: { value: 0 },
      },
      vertexShader: PLANET_VS,
      fragmentShader: PLANET_FS,
    });
    bodyMat.userData.owned = true;

    const bodyGeo = new T.SphereGeometry(1, 128, 96);
    bodyGeo.userData.owned = true;
    const body = new T.Mesh(bodyGeo, bodyMat);
    group.add(body);

    const cloudMat = new T.ShaderMaterial({
      uniforms: {
        uDet: { value: det },
        uLight: { value: PLANET_LIGHT.clone() },
        uTime: { value: 0 },
      },
      vertexShader: PLANET_VS,
      fragmentShader: CLOUD_FS,
      transparent: true,
      depthWrite: false,
    });
    cloudMat.userData.owned = true;
    const cloudGeo = new T.SphereGeometry(1.006, 96, 64);
    cloudGeo.userData.owned = true;
    const clouds = new T.Mesh(cloudGeo, cloudMat);
    group.add(clouds);

    // 外圈大气辉光（加法、只取背面的边缘）
    const atmoMat = new T.ShaderMaterial({
      uniforms: { uLight: { value: PLANET_LIGHT.clone() } },
      vertexShader: PLANET_VS,
      fragmentShader: ATMO_FS,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.BackSide,
    });
    atmoMat.userData.owned = true;
    const atmoGeo = new T.SphereGeometry(1.035, 64, 48);
    atmoGeo.userData.owned = true;
    const atmo = new T.Mesh(atmoGeo, atmoMat);
    group.add(atmo);

    // 柔和外晕（被行星本体遮挡，只留出外围光晕）
    const halo = kit.makeGlowSprite(0x2f6fbf, 2.75, 0.15);
    group.add(halo);

    // 环系统
    const ringGeo = new T.RingGeometry(RING_INNER, RING_OUTER, 320, 1);
    ringGeo.userData.owned = true;
    const ringMat = new T.ShaderMaterial({
      uniforms: {
        uDet: { value: det },
        uLightRing: { value: PLANET_LIGHT.clone().applyQuaternion(RING_QUAT.clone().invert()) },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vPos;
        varying vec2 vUv;
        void main(){
          vPos = position;
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: RING_FS,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
    ringMat.userData.owned = true;
    const ring = new T.Mesh(ringGeo, ringMat);
    ring.quaternion.copy(RING_QUAT);
    ring.renderOrder = 2;
    group.add(ring);

    group.position.set(-980, -620, -2100);
    group.scale.setScalar(620);

    function update(t) {
      bodyMat.uniforms.uTime.value = t;
      bodyMat.uniforms.uSpin.value = t * 0.0085;
      cloudMat.uniforms.uTime.value = t;
      ringMat.uniforms.uTime.value = t;
      halo.material.opacity = 0.14 + Math.sin(t * 0.21) * 0.015;
    }

    return { mesh: group, material: bodyMat, update: update };
  }

  window.SpacesongModels.sky = sky;
  window.SpacesongModels.planet = planet;
})();
