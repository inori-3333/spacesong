/* ============================================================================
   SPACESONG · 太空挽歌 — real-time 3D renderer
   Requires three.js r149 (vendor/three.min.js)
   World mapping: game (x, y)  ->  three (x, 0, y)
   ========================================================================== */
(function () {
  'use strict';

  const T = window.THREE;
  const api = {
    supported: false,
    ready: false,
    error: '',
    init: null,
    resize: null,
    buildWorld: null,
    showMenu: null,
    renderGame: null,
    renderMenu: null,
    project: null,
    screenRadius: null,
    groundAt: null,
  };
  window.SpacesongGL = api;
  if (!T) { api.error = 'three.js 未加载'; return; }

  let webgl2 = false;
  try {
    const probe = document.createElement('canvas');
    webgl2 = !!(probe.getContext('webgl2'));
  } catch (e) { webgl2 = false; }
  if (!webgl2) { api.error = '浏览器不支持 WebGL2'; return; }

  if (T.ColorManagement) {
    T.ColorManagement.legacyMode = false;
    try { T.ColorManagement.enabled = true; } catch (e) { /* r149 */ }
  }

  /* ------------------------------------------------------------------ *
   *  palette / constants
   * ------------------------------------------------------------------ */
  const COL = {
    cyan: 0x7fe6ff,
    cyanDeep: 0x1b6f8a,
    amber: 0xffc36b,
    rose: 0xff7c9c,
    violet: 0xb48cff,
    hull: 0x93a8ba,
    hullDark: 0x1b2a38,
    steel: 0x60788c,
    rock: 0x6d665c,
    ice: 0xa8f4ff,
  };
  const V = {
    w: 1, h: 1, dpr: 1, aspect: 1,
    fov: 38,
    camDist: 1280,
    camTilt: 0.33,     // radians away from straight down
    pixelScale: 1,
  };
  const S = {
    view: null,
    world: 7200,
    time: 0,
    mode: 'menu',
    quality: 1,
  };

  const tmpV = new T.Vector3();
  const tmpV2 = new T.Vector3();
  const raycaster = new T.Raycaster();
  const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);

  /* ------------------------------------------------------------------ *
   *  tiny math / rng
   * ------------------------------------------------------------------ */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seeded(seed) {
    const raw = mulberry32(seed);
    return (a = 1, b = 0) => b + raw() * (a - b);
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function hash3(x, y, z) {
    let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const c000 = hash3(xi, yi, zi), c100 = hash3(xi + 1, yi, zi);
    const c010 = hash3(xi, yi + 1, zi), c110 = hash3(xi + 1, yi + 1, zi);
    const c001 = hash3(xi, yi, zi + 1), c101 = hash3(xi + 1, yi, zi + 1);
    const c011 = hash3(xi, yi + 1, zi + 1), c111 = hash3(xi + 1, yi + 1, zi + 1);
    const x00 = lerp(c000, c100, u), x10 = lerp(c010, c110, u);
    const x01 = lerp(c001, c101, u), x11 = lerp(c011, c111, u);
    return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
  }
  function fbm3(x, y, z, oct) {
    let amp = 0.5, f = 1, sum = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * noise3(x * f, y * f, z * f);
      f *= 2.03; amp *= 0.5;
    }
    return sum;
  }

  /* ------------------------------------------------------------------ *
   *  procedural textures
   * ------------------------------------------------------------------ */
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function canvasTexture(c, srgb, repeat) {
    const t = new T.CanvasTexture(c);
    if (srgb) t.encoding = T.sRGBEncoding;
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
    t.needsUpdate = true;
    return t;
  }

  function glowTexture() {
    const S0 = 128;
    const c = makeCanvas(S0, S0);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(S0 / 2, S0 / 2, 0, S0 / 2, S0 / 2, S0 / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,.72)');
    g.addColorStop(0.45, 'rgba(255,255,255,.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S0, S0);
    return canvasTexture(c, false);
  }

  function nebulaTexture(seed, hueA, hueB) {
    const S0 = 1024;
    const c = makeCanvas(S0, S0);
    const x = c.getContext('2d');
    const rnd = seeded(seed);
    x.fillStyle = 'rgba(0,0,0,1)';
    x.fillRect(0, 0, S0, S0);
    x.globalCompositeOperation = 'lighter';
    const blobs = 16;
    for (let i = 0; i < blobs; i++) {
      const bx = S0 * (0.18 + rnd(0.64));
      const by = S0 * (0.18 + rnd(0.64));
      const r = S0 * (0.10 + rnd(0.26));
      const col = i % 2 ? hueA : hueB;
      const g = x.createRadialGradient(bx, by, 0, bx, by, r);
      g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${0.045 + rnd(0.04)})`);
      g.addColorStop(0.45, `rgba(${col[0]},${col[1]},${col[2]},${0.012 + rnd(0.014)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(bx - r, by - r, r * 2, r * 2);
    }
    // dark dust lanes
    x.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 9; i++) {
      const bx = S0 * rnd(1), by = S0 * rnd(1);
      const r = S0 * (0.12 + rnd(0.3));
      const g = x.createRadialGradient(bx, by, 0, bx, by, r);
      g.addColorStop(0, 'rgba(3,4,10,.34)');
      g.addColorStop(1, 'rgba(3,4,10,0)');
      x.fillStyle = g;
      x.fillRect(bx - r, by - r, r * 2, r * 2);
    }
    // fine grain
    const img = x.getImageData(0, 0, S0, S0);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * 2.5;
      d[i] = clamp(d[i] + n, 0, 255);
      d[i + 1] = clamp(d[i + 1] + n, 0, 255);
      d[i + 2] = clamp(d[i + 2] + n, 0, 255);
    }
    for (let i = 0; i < d.length; i += 4) {
      d[i] *= 0.62; d[i + 1] *= 0.62; d[i + 2] *= 0.62;
    }
    x.putImageData(img, 0, 0);
    const t = canvasTexture(c, false, false);
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    return t;
  }

  function starTexture(seed, count, bright) {
    const W = 2048, H = 1024;
    const c = makeCanvas(W, H);
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, W, H);
    const rnd = seeded(seed);
    for (let i = 0; i < count; i++) {
      const px = rnd(W), py = rnd(H);
      const kind = rnd();
      const r = kind < 0.82 ? 0.45 + rnd(0.45) : kind < 0.965 ? 0.9 + rnd(0.7) : 1.6 + rnd(1.1);
      const a = 0.28 + rnd(0.72);
      const warm = rnd() < 0.15;
      const col = warm ? '255,214,186' : (rnd() < 0.2 ? '186,214,255' : '224,240,255');
      const g = x.createRadialGradient(px, py, 0, px, py, r * 2.6);
      g.addColorStop(0, `rgba(${col},${a})`);
      g.addColorStop(0.32, `rgba(${col},${a * 0.30})`);
      g.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r * 2.6, 0, Math.PI * 2); x.fill();
      if (kind > 0.965 && bright) {
        x.strokeStyle = `rgba(${col},${a * 0.42})`;
        x.lineWidth = 0.7;
        x.beginPath();
        x.moveTo(px - r * 5.5, py); x.lineTo(px + r * 5.5, py);
        x.moveTo(px, py - r * 5.5); x.lineTo(px, py + r * 5.5);
        x.stroke();
      }
    }
    return canvasTexture(c, false, true);
  }

  function rockTexture(seed) {
    const S0 = 512;
    const c = makeCanvas(S0, S0);
    const x = c.getContext('2d');
    const rnd = seeded(seed);
    x.fillStyle = '#7c7c78';
    x.fillRect(0, 0, S0, S0);
    for (let i = 0; i < 2200; i++) {
      const px = rnd(S0), py = rnd(S0), r = 0.6 + rnd(2.6);
      const g = rnd();
      x.fillStyle = g < 0.5 ? `rgba(40,36,32,${0.06 + rnd(0.16)})` : `rgba(190,184,170,${0.04 + rnd(0.12)})`;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    // pits
    for (let i = 0; i < 90; i++) {
      const px = rnd(S0), py = rnd(S0), r = 3 + rnd(12);
      const g = x.createRadialGradient(px, py, r * 0.2, px, py, r);
      g.addColorStop(0, 'rgba(24,20,18,.5)');
      g.addColorStop(0.75, 'rgba(60,54,48,.18)');
      g.addColorStop(1, 'rgba(210,200,185,.08)');
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    return canvasTexture(c, true, true);
  }

  function panelTexture() {
    const S0 = 1024;
    const c = makeCanvas(S0, S0);
    const x = c.getContext('2d');
    x.fillStyle = '#a9bccd';
    x.fillRect(0, 0, S0, S0);
    const rnd = seeded(9173);
    // horizontal plating
    for (let i = 0; i < 26; i++) {
      const y = (i / 26) * S0 + rnd(10);
      x.strokeStyle = `rgba(20,30,42,${0.18 + rnd(0.24)})`;
      x.lineWidth = 1 + rnd(1.4);
      x.beginPath(); x.moveTo(0, y); x.lineTo(S0, y); x.stroke();
    }
    for (let i = 0; i < 42; i++) {
      const px = rnd(S0), py = rnd(S0);
      const w = 30 + rnd(180), h = 14 + rnd(70);
      x.strokeStyle = 'rgba(18,28,40,.16)';
      x.lineWidth = 1;
      x.strokeRect(px, py, w, h);
      if (rnd() < 0.3) {
        x.fillStyle = 'rgba(30,44,60,.06)';
        x.fillRect(px, py, w, h);
      }
    }
    for (let i = 0; i < 420; i++) {
      x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)';
      x.fillRect(rnd(S0), rnd(S0), 1 + rnd(4), 1 + rnd(2));
    }
    return canvasTexture(c, true, true);
  }

  function solarTexture() {
    const S0 = 512;
    const c = makeCanvas(S0, S0);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, S0, S0);
    g.addColorStop(0, '#0a1b34');
    g.addColorStop(1, '#06101f');
    x.fillStyle = g; x.fillRect(0, 0, S0, S0);
    x.strokeStyle = 'rgba(110,190,255,.22)';
    x.lineWidth = 1;
    for (let i = 0; i <= 16; i++) {
      const q = (i / 16) * S0;
      x.beginPath(); x.moveTo(q, 0); x.lineTo(q, S0); x.stroke();
      x.beginPath(); x.moveTo(0, q); x.lineTo(S0, q); x.stroke();
    }
    x.strokeStyle = 'rgba(140,220,255,.34)';
    x.lineWidth = 3;
    x.strokeRect(3, 3, S0 - 6, S0 - 6);
    return canvasTexture(c, true, true);
  }

  function planetTexture(seed) {
    const W = 1536, H = 768;
    const c = makeCanvas(W, H);
    const x = c.getContext('2d');
    const rnd = seeded(seed);
    const base = x.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#4b7596');
    base.addColorStop(0.28, '#335a78');
    base.addColorStop(0.55, '#22435e');
    base.addColorStop(0.8, '#142c42');
    base.addColorStop(1, '#0a1725');
    x.fillStyle = base; x.fillRect(0, 0, W, H);

    // broad banding
    for (let i = 0; i < 34; i++) {
      const y = rnd(H);
      const h = 8 + rnd(46);
      x.fillStyle = rnd() < 0.52
        ? `rgba(120,170,196,${0.05 + rnd(0.10)})`
        : `rgba(8,22,36,${0.07 + rnd(0.13)})`;
      x.beginPath();
      x.ellipse(W / 2, y, W * 0.62, h, 0, 0, Math.PI * 2);
      x.fill();
    }

    // turbulent swirls
    for (let i = 0; i < 46; i++) {
      const px = rnd(W), py = rnd(H);
      const rx = 40 + rnd(160), ry = 6 + rnd(22);
      x.fillStyle = rnd() < 0.5 ? `rgba(150,200,220,${0.03 + rnd(0.07)})` : `rgba(5,16,26,${0.05 + rnd(0.09)})`;
      x.beginPath();
      x.ellipse(px, py, rx, ry, rnd(0.4) - 0.2, 0, Math.PI * 2);
      x.fill();
    }

    // landmasses / darker continents
    for (let i = 0; i < 9; i++) {
      const px = rnd(W), py = H * (0.2 + rnd(0.6));
      const rx = 40 + rnd(110), ry = 18 + rnd(60);
      x.fillStyle = `rgba(16,54,58,${0.18 + rnd(0.20)})`;
      for (let k = 0; k < 4; k++) {
        x.beginPath();
        x.ellipse(px + rnd(60, -60), py + rnd(40, -40), rx * (0.5 + rnd(0.6)), ry * (0.5 + rnd(0.6)), rnd(1), 0, Math.PI * 2);
        x.fill();
      }
      x.strokeStyle = `rgba(120,190,190,${0.05 + rnd(0.08)})`;
      x.lineWidth = 2;
      x.beginPath();
      x.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      x.stroke();
    }

    // wispy clouds
    for (let i = 0; i < 55; i++) {
      const px = rnd(W), py = rnd(H);
      const rx = 30 + rnd(140), ry = 5 + rnd(18);
      x.fillStyle = `rgba(230,244,255,${0.025 + rnd(0.06)})`;
      x.beginPath();
      x.ellipse(px, py, rx, ry, rnd(0.35) - 0.17, 0, Math.PI * 2);
      x.fill();
    }

    // warm storm spot
    const sx = W * 0.62, sy = H * 0.44;
    const sg = x.createRadialGradient(sx, sy, 0, sx, sy, 110);
    sg.addColorStop(0, 'rgba(236,160,110,.42)');
    sg.addColorStop(0.5, 'rgba(170,100,80,.20)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = sg;
    x.beginPath(); x.ellipse(sx, sy, 170, 64, 0.15, 0, Math.PI * 2); x.fill();

    // polar haze
    const pole = x.createLinearGradient(0, 0, 0, H * 0.22);
    pole.addColorStop(0, 'rgba(210,235,255,.16)');
    pole.addColorStop(1, 'rgba(210,235,255,0)');
    x.fillStyle = pole; x.fillRect(0, 0, W, H * 0.22);
    const pole2 = x.createLinearGradient(0, H, 0, H * 0.8);
    pole2.addColorStop(0, 'rgba(210,235,255,.12)');
    pole2.addColorStop(1, 'rgba(210,235,255,0)');
    x.fillStyle = pole2; x.fillRect(0, H * 0.8, W, H * 0.2);

    // fine grain
    for (let i = 0; i < 1200; i++) {
      x.fillStyle = `rgba(220,240,255,${0.015 + rnd(0.03)})`;
      x.fillRect(rnd(W), rnd(H), 1 + rnd(2), 1 + rnd(2));
    }
    return canvasTexture(c, true);
  }

  /* ------------------------------------------------------------------ *
   *  materials
   * ------------------------------------------------------------------ */
  let TEX = null;
  let MAT = null;

  function buildMaterials() {
    const glow = glowTexture();
    TEX = {
      glow,
      nebA: nebulaTexture(4211, [104, 84, 214], [40, 150, 196]),
      nebB: nebulaTexture(881, [178, 66, 152], [46, 176, 164]),
      starsA: starTexture(771, 620, false),
      starsB: starTexture(551, 110, true),
      rock: rockTexture(37),
      hull: panelTexture(),
      solar: solarTexture(),
    };

    const hullMap = TEX.hull;
    MAT = {
      hull: new T.MeshPhysicalMaterial({
        color: 0x51687c, map: hullMap, metalness: 0.58, roughness: 0.37,
        clearcoat: 0.55, clearcoatRoughness: 0.2, envMapIntensity: 1.15,
      }),
      hullLight: new T.MeshStandardMaterial({
        color: 0x7c93a4, map: hullMap, metalness: 0.62, roughness: 0.38,
        envMapIntensity: 1.15,
      }),
      hullDark: new T.MeshStandardMaterial({
        color: 0x1d2833, map: hullMap, metalness: 0.78, roughness: 0.48,
        envMapIntensity: 0.9,
      }),
      steel: new T.MeshStandardMaterial({
        color: 0x8fa5b6, metalness: 0.96, roughness: 0.24, envMapIntensity: 1.5,
      }),
      accent: new T.MeshStandardMaterial({
        color: 0x07121c, emissive: COL.cyan, emissiveIntensity: 2.6,
        metalness: 0.5, roughness: 0.3,
      }),
      shipAccent: new T.MeshStandardMaterial({
        color: 0x03101a, emissive: 0x40ccff, emissiveIntensity: 1.15,
        metalness: 0.5, roughness: 0.28,
      }),
      wing: new T.MeshPhysicalMaterial({
        color: 0x40586c, metalness: 0.52, roughness: 0.38, envMapIntensity: 1.2,
        clearcoat: 0.5, clearcoatRoughness: 0.22,
      }),
      wingLight: new T.MeshStandardMaterial({
        color: 0x3d5062, metalness: 0.7, roughness: 0.4, envMapIntensity: 1.05,
      }),
      accentViolet: new T.MeshStandardMaterial({
        color: 0x0c0818, emissive: COL.violet, emissiveIntensity: 2.4,
        metalness: 0.4, roughness: 0.35,
      }),
      glass: new T.MeshPhysicalMaterial({
        color: 0x0a2336, metalness: 0.35, roughness: 0.08, clearcoat: 1,
        clearcoatRoughness: 0.06, transparent: true, opacity: 0.92,
        envMapIntensity: 1.6,
      }),
      rock: new T.MeshStandardMaterial({
        color: 0xa8aaa8, map: TEX.rock, bumpMap: TEX.rock, bumpScale: 1.1,
        metalness: 0.0, roughness: 1.0, vertexColors: true,
        envMapIntensity: 0.22,
      }),
      ore: new T.MeshStandardMaterial({
        color: 0x4a2a9e, emissive: 0x6a3aff, emissiveIntensity: 1.25,
        metalness: 0.2, roughness: 0.35,
      }),
      ice: new T.MeshPhysicalMaterial({
        color: 0xbfefff, emissive: 0x4fd8ff, emissiveIntensity: 0.7,
        metalness: 0.15, roughness: 0.1, transparent: true, opacity: 0.82,
        envMapIntensity: 1.4,
      }),
      solar: new T.MeshStandardMaterial({
        color: 0xffffff, map: TEX.solar, metalness: 0.55, roughness: 0.32,
        emissive: 0x4aa8d8, emissiveMap: TEX.solar, emissiveIntensity: 1.15,
      }),
      amberLight: new T.MeshStandardMaterial({
        color: 0x1a1004, emissive: COL.amber, emissiveIntensity: 3.2,
        metalness: 0.2, roughness: 0.4,
      }),
      cyanLight: new T.MeshStandardMaterial({
        color: 0x06141b, emissive: COL.cyan, emissiveIntensity: 3.4,
        metalness: 0.2, roughness: 0.3,
      }),
      roseLight: new T.MeshStandardMaterial({
        color: 0x170610, emissive: COL.rose, emissiveIntensity: 2.8,
        metalness: 0.2, roughness: 0.35,
      }),
      navRed: new T.MeshBasicMaterial({ color: 0xff5470 }),
      navGreen: new T.MeshBasicMaterial({ color: 0x6dffb0 }),
    };
  }

  /* ------------------------------------------------------------------ *
   *  renderer / camera / post
   * ------------------------------------------------------------------ */
  let renderer, scene, camera, bgScene, bgCam, bgMat;
  let sceneRT, bloomA, bloomB;
  let quadScene, quadCam, quadMesh;
  let brightMat, blurMat, compMat;
  let worldGroup, menuGroup, lightRig, keyLight, rimLight, fillLight, hemiLight;
  let shipLight, stationLight, menuFill;
  let ready = false;

  function init(opts) {
    api.coarse = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    S.view = opts.view;
    S.world = opts.world || 7200;
    S.view && (V.w = S.view.w, V.h = S.view.h);

    renderer = new T.WebGLRenderer({
      canvas: document.getElementById('gl'),
      antialias: false,
      alpha: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
    });
    renderer.outputEncoding = T.LinearEncoding;
    renderer.toneMapping = T.NoToneMapping;
    renderer.autoClear = false;
    renderer.setClearColor(0x02040a, 1);
    renderer.debug.checkShaderErrors = true;

    camera = new T.PerspectiveCamera(V.fov, 1, 5, 20000);

    scene = new T.Scene();
    scene.fog = new T.FogExp2(0x03060d, 0.00019);

    buildMaterials();
    buildEnvironment();

    worldGroup = new T.Group();
    menuGroup = new T.Group();
    scene.add(worldGroup, menuGroup);

    lightRig = new T.Group();
    scene.add(lightRig);
    hemiLight = new T.HemisphereLight(0x9cc8ff, 0x05060c, 0.68);
    keyLight = new T.DirectionalLight(0xffe2c4, 2.9);
    keyLight.position.set(-560, 880, 560);
    rimLight = new T.DirectionalLight(0x7fe6ff, 1.35);
    rimLight.position.set(620, 320, -620);
    fillLight = new T.DirectionalLight(0x5a7bff, 0.55);
    fillLight.position.set(420, -180, 520);
    lightRig.add(hemiLight, keyLight, keyLight.target, rimLight, rimLight.target, fillLight, fillLight.target);

    shipLight = new T.PointLight(0x66ddff, 2.4, 260, 2);
    stationLight = new T.PointLight(0x7fe6ff, 0, 700, 2);
    menuFill = new T.DirectionalLight(0xbfe6ff, 0);
    menuFill.position.set(-120, 380, 900);
    menuFill.target.position.set(-120, 0, 0);
    scene.add(shipLight, stationLight, menuFill, menuFill.target);

    buildBackground();
    buildPost();
    buildSharedModels();
    buildMenu();

    resize();
    api.ready = true;
    ready = true;
    api._debug = {
      renderer, scene, camera, bgMat, compMat, sceneRT, bloomA, V, menuPlanetMat, menuGroup,
      worldGroup, menuGroup, MAT, TEX,
      setBg(on) { bgMat.uniforms.uNebA.value = on ? TEX.nebA : null; },
    };
    return true;
  }
  api.init = init;

  function buildEnvironment() {
    // equirectangular gradient + two soft light blobs for metal reflections
    const W = 1024, H = 512;
    const c = makeCanvas(W, H);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#16283f');
    g.addColorStop(0.42, '#0a1220');
    g.addColorStop(0.62, '#04070d');
    g.addColorStop(1, '#010204');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const blob = (px, py, r, col) => {
      const gg = x.createRadialGradient(px, py, 0, px, py, r);
      gg.addColorStop(0, col);
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gg;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    };
    x.globalCompositeOperation = 'lighter';
    blob(W * 0.18, H * 0.28, 160, 'rgba(255,240,225,1)');
    blob(W * 0.72, H * 0.38, 150, 'rgba(110,200,255,.55)');
    blob(W * 0.46, H * 0.66, 240, 'rgba(255,170,120,.35)');
    x.globalCompositeOperation = 'source-over';
    const tex = canvasTexture(c, true);
    tex.mapping = T.EquirectangularReflectionMapping;
    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const env = pmrem.fromEquirectangular(tex);
    scene.environment = env.texture;
    tex.dispose();
    pmrem.dispose();
  }

  function buildBackground() {
    bgScene = new T.Scene();
    bgCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    bgMat = new T.ShaderMaterial({
      uniforms: {
        uNebA: { value: TEX.nebA },
        uNebB: { value: TEX.nebB },
        uStars: { value: TEX.starsA },
        uStarsB: { value: TEX.starsB },
        uCam: { value: new T.Vector2(0, 0) },
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uBg: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uNebA, uNebB, uStars, uStarsB;
        uniform vec2 uCam;
        uniform float uTime, uAspect, uBg;
        varying vec2 vUv;

        vec3 s2l(vec3 c){ return pow(max(c, vec3(0.0)), vec3(2.2)); }
        void main(){
          vec2 p = vUv - .5;
          p.x *= uAspect;
          vec3 col = vec3(0.0035, 0.006, 0.013);
          float radial = length(p);
          col += vec3(0.012, 0.022, 0.05) * smoothstep(0.95, 0.05, radial);

          vec2 uvA = vec2(0.06 + vUv.x * 0.88, 0.06 + vUv.y * 0.88) + uCam * 0.020 + vec2(uTime*0.0011, uTime*0.0006);
          vec2 uvB = vUv * 0.96 + vec2(0.02) - uCam * 0.035 + vec2(-uTime*0.0016, uTime*0.0009);
          col += s2l(texture2D(uNebA, uvA).rgb) * 1.25;
          col += s2l(texture2D(uNebB, uvB).rgb) * 0.9;

          vec2 suv = vUv * 1.45 + uCam * 0.06 + vec2(uTime*0.0007, 0.0);
          vec2 suvB = vUv * 0.92 - uCam * 0.035;
          float tw = 0.82 + 0.18 * sin(uTime * 1.7 + vUv.x * 37.0 + vUv.y * 21.0);
          col += s2l(texture2D(uStars, suv).rgb) * 1.15 * tw;
          col += s2l(texture2D(uStarsB, suvB).rgb) * 1.75;


          float vig = smoothstep(1.18, 0.25, radial);
          col *= mix(0.42, 1.0, vig);
          gl_FragColor = vec4(col * uBg, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), bgMat);
    mesh.frustumCulled = false;
    bgScene.add(mesh);
  }

  function buildPost() {
    quadScene = new T.Scene();
    quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quadMesh = new T.Mesh(new T.PlaneGeometry(2, 2), null);
    quadMesh.frustumCulled = false;
    quadScene.add(quadMesh);

    const rtOpt = {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: T.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
    };
    sceneRT = new T.WebGLRenderTarget(2, 2, Object.assign({}, rtOpt, { samples: 4 }));
    bloomA = new T.WebGLRenderTarget(2, 2, Object.assign({}, rtOpt, { depthBuffer: false }));
    bloomB = new T.WebGLRenderTarget(2, 2, Object.assign({}, rtOpt, { depthBuffer: false }));

    const quadVert = `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `;
    brightMat = new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uThreshold: { value: 1.0 }, uKnee: { value: 0.55 } },
      vertexShader: quadVert,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tDiffuse;
        uniform float uThreshold, uKnee;
        varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float l = max(c.r, max(c.g, c.b));
          float f = smoothstep(uThreshold, uThreshold + uKnee, l);
          gl_FragColor = vec4(c * f, 1.0);
        }
      `,
      depthTest: false, depthWrite: false,
    });
    blurMat = new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uDir: { value: new T.Vector2(1, 0) } },
      vertexShader: quadVert,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tDiffuse;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main(){
          vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027;
          s += texture2D(tDiffuse, vUv + uDir * 1.3846).rgb * 0.316216;
          s += texture2D(tDiffuse, vUv - uDir * 1.3846).rgb * 0.316216;
          s += texture2D(tDiffuse, vUv + uDir * 3.2307).rgb * 0.070270;
          s += texture2D(tDiffuse, vUv - uDir * 3.2307).rgb * 0.070270;
          gl_FragColor = vec4(s, 1.0);
        }
      `,
      depthTest: false, depthWrite: false,
    });
    compMat = new T.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uExposure: { value: 1.02 },
        uBloom: { value: 0.85 },
        uTime: { value: 0 },
        uRes: { value: new T.Vector2(1, 1) },
      },
      vertexShader: quadVert,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tScene, tBloom;
        uniform float uExposure, uBloom, uTime;
        uniform vec2 uRes;
        varying vec2 vUv;
        vec3 aces(vec3 x){
          return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0);
        }
        float hash21(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
        void main(){
          vec3 col = texture2D(tScene, vUv).rgb;
          vec3 bloom = texture2D(tBloom, vUv).rgb;
          col += bloom * uBloom;
          col *= uExposure;
          col = aces(col);
          col = pow(col, vec3(0.454545));
          vec2 q = vUv - .5;
          float vig = smoothstep(0.94, 0.22, length(q*vec2(1.05,1.0)));
          col *= mix(0.52, 1.0, vig);
          col += (hash21(vUv*uRes + uTime) - .5) * 0.012;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false, depthWrite: false,
    });
  }

  function resize() {
    if (!renderer) return;
    const v = S.view;
    V.w = v.w; V.h = v.h;
    V.dpr = Math.min(window.devicePixelRatio || 1, api.coarse ? 1.4 : 1.75);
    V.aspect = v.w / v.h;
    renderer.setPixelRatio(V.dpr);
    renderer.setSize(v.w, v.h, false);
    camera.aspect = V.aspect;
    camera.fov = V.fov;
    camera.updateProjectionMatrix();

    // match the 2D framing: visible world height = h / view.zoom
    const worldH = v.h / v.zoom;
    V.camDist = (worldH * 0.5) / Math.tan((V.fov * Math.PI / 180) / 2) * 0.8;
    V.pixelScale = (v.h * V.dpr) / (2 * Math.tan((V.fov * Math.PI / 180) / 2));

    const size = renderer.getDrawingBufferSize(new T.Vector2());
    if (sceneRT) {
      sceneRT.setSize(size.x, size.y);
      const bw = Math.max(2, Math.floor(size.x / 4));
      const bh = Math.max(2, Math.floor(size.y / 4));
      bloomA.setSize(bw, bh);
      bloomB.setSize(bw, bh);
      compMat.uniforms.uRes.value.set(size.x, size.y);
    }
    if (bgMat) bgMat.uniforms.uAspect.value = V.aspect;
  }
  api.resize = resize;

  /* ------------------------------------------------------------------ *
   *  helpers
   * ------------------------------------------------------------------ */
  const _geoCache = new Map();
  function cached(key, make) {
    if (!_geoCache.has(key)) _geoCache.set(key, make());
    return _geoCache.get(key);
  }

  function makeGlowSprite(color, scale, opacity) {
    const mat = new T.SpriteMaterial({
      map: TEX.glow,
      color: new T.Color(color),
      transparent: true,
      opacity: opacity == null ? 1 : opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    const sp = new T.Sprite(mat);
    sp.scale.set(scale, scale, 1);
    return sp;
  }

  function box(w, h, d, mat) {
    const m = new T.Mesh(cached(`box:${w}:${h}:${d}`, () => new T.BoxGeometry(w, h, d)), mat);
    return m;
  }

  function addBeam(parent, x1, z1, x2, z2, y, width, mat) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const m = box(len, width, width, mat);
    m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(dz, dx);
    parent.add(m);
    return m;
  }

  function project(x, z) {
    tmpV.set(x, 2, z).project(camera);
    const visible = tmpV.z < 1 && tmpV.z > -1;
    return {
      x: (tmpV.x * 0.5 + 0.5) * V.w,
      y: (-tmpV.y * 0.5 + 0.5) * V.h,
      visible: visible && tmpV.x > -1.35 && tmpV.x < 1.35 && tmpV.y > -1.35 && tmpV.y < 1.35,
    };
  }
  api.project = project;

  function screenRadius(x, z, r) {
    const a = project(x, z);
    const b = project(x + r, z);
    return Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
  }
  api.screenRadius = screenRadius;

  function groundAt(clientX, clientY) {
    if (!camera) return null;
    const nx = (clientX / V.w) * 2 - 1;
    const ny = -(clientY / V.h) * 2 + 1;
    raycaster.setFromCamera({ x: nx, y: ny }, camera);
    const hit = new T.Vector3();
    const ok = raycaster.ray.intersectPlane(groundPlane, hit);
    if (!ok) return null;
    return { x: hit.x, y: hit.z };
  }
  api.groundAt = groundAt;

  /* ------------------------------------------------------------------ *
   *  ship model — "songline" interceptor
   * ------------------------------------------------------------------ */
  function loftHull(profiles, radial) {
    const pos = [], uv = [], idx = [];
    const n = profiles.length;
    for (let i = 0; i < n; i++) {
      const pr = profiles[i];
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const y = (pr.y || 0) + Math.cos(a) * pr.ry;
        const z = Math.sin(a) * pr.rz;
        pos.push(pr.x, y, z);
        uv.push(i / (n - 1), j / radial);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * radial + j;
        const b = i * radial + ((j + 1) % radial);
        const c = (i + 1) * radial + j;
        const d = (i + 1) * radial + ((j + 1) % radial);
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

  function wingGeometry() {
    const pts = [
      [-11.5, 3.0], [8.5, 3.4], [17.4, 15.6], [8.0, 18.4], [-2.2, 18.0], [-13.4, 15.2], [-16.8, 6.4],
    ];
    const shape = new T.Shape();
    pts.forEach(([x, z], i) => { if (i) shape.lineTo(x, z); else shape.moveTo(x, z); });
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, {
      depth: 1.15,
      bevelEnabled: true,
      bevelThickness: 0.32,
      bevelSize: 0.42,
      bevelSegments: 2,
      curveSegments: 1,
    });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 1.05, 0);
    return geo;
  }

  function buildShipModel(opts) {
    opts = opts || {};
    const root = new T.Group();
    const bank = new T.Group();
    root.add(bank);

    // ---- fuselage: a sharp, layered dart
    const body = new T.Mesh(loftHull([
      { x: -25.0, ry: 2.3, rz: 2.1 },
      { x: -21, ry: 3.8, rz: 3.3, y: 0.1 },
      { x: -13, ry: 4.8, rz: 4.0 },
      { x: -4, ry: 5.0, rz: 4.3 },
      { x: 5.5, ry: 4.6, rz: 4.1 },
      { x: 13.5, ry: 3.6, rz: 3.3 },
      { x: 20.5, ry: 2.1, rz: 2.0 },
      { x: 25.2, ry: 0.55, rz: 0.55, y: -0.15 },
    ], 22), MAT.hull);
    bank.add(body);

    // top armour plate + spine
    const plate = new T.Mesh(loftHull([
      { x: -19, ry: 1.0, rz: 2.7, y: 4.0 },
      { x: -8, ry: 1.2, rz: 3.0, y: 4.15 },
      { x: 2.0, ry: 0.7, rz: 2.2, y: 4.0 },
    ], 10), MAT.hullLight);
    bank.add(plate);
    const spine = box(24, 0.55, 1.5, MAT.hullDark);
    spine.position.set(-3.5, 5.05, 0);
    bank.add(spine);
    const spineLine = box(21, 0.16, 0.34, MAT.shipAccent);
    spineLine.position.set(-3.5, 5.36, 0);
    bank.add(spineLine);

    // ---- cockpit
    const canopy = new T.Mesh(new T.SphereGeometry(1, 30, 20, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT.glass);
    canopy.scale.set(4.0, 3.0, 2.15);
    canopy.position.set(9.6, 5.05, 0);
    bank.add(canopy);
    const canopyRim = new T.Mesh(new T.TorusGeometry(3.82, 0.18, 6, 36, Math.PI), MAT.shipAccent);
    canopyRim.rotation.x = Math.PI / 2;
    canopyRim.rotation.z = -Math.PI / 2;
    canopyRim.position.set(9.6, 5.08, 0);
    bank.add(canopyRim);
    const innerMat = new T.MeshBasicMaterial({ color: 0x0a2c3c, transparent: true, opacity: 0.55 });
    innerMat.userData.owned = true;
    const canopyInner = new T.Mesh(new T.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), innerMat);
    canopyInner.scale.set(3.0, 2.0, 1.6);
    canopyInner.position.set(9.9, 5.05, 0);
    bank.add(canopyInner);
    const canopySpec = makeGlowSprite(0xd8f6ff, 2.6, 0.5);
    canopySpec.position.set(10.6, 6.4, 0.9);
    bank.add(canopySpec);
    const glare = box(3.6, 0.16, 4.6, MAT.hullDark);
    glare.position.set(15.4, 4.15, 0);
    glare.rotation.x = 0.08;
    bank.add(glare);
    const cockpitGlow = makeGlowSprite(0x9ff0ff, 6.0, 0.22);
    cockpitGlow.position.set(8.7, 5.6, 0);
    bank.add(cockpitGlow);

    // ---- main wings (swept delta, slight dihedral)
    const wingPts = [
      [10.0, 3.0], [-2.0, 16.6], [-9.5, 17.6], [-17.0, 8.6], [-15.0, 4.0],
    ];
    function makeWing(points) {
      const shape = new T.Shape();
      points.forEach(([x, z], i) => { if (i) shape.lineTo(x, z); else shape.moveTo(x, z); });
      shape.closePath();
      const geo = new T.ExtrudeGeometry(shape, {
        depth: 1.0, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.38, bevelSegments: 2, curveSegments: 1,
      });
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 1.0, 0);
      return geo;
    }
    const wingGeo = makeWing(wingPts);
    const wingR = new T.Mesh(wingGeo, MAT.wing);
    wingR.rotation.x = 0.035;
    bank.add(wingR);
    const wingL = new T.Mesh(wingGeo, MAT.wing);
    wingL.scale.z = -1;
    wingL.rotation.x = -0.035;
    bank.add(wingL);

    // thin cyan leading edges
    addBeam(bank, 10.0, 3.0, -2.0, 16.6, 1.42, 0.28, MAT.shipAccent);
    addBeam(bank, 10.0, -3.0, -2.0, -16.6, 1.42, 0.28, MAT.shipAccent);
    addBeam(bank, -9.5, 17.6, -17.0, 8.6, 1.25, 0.3, MAT.hullDark);
    addBeam(bank, -9.5, -17.6, -17.0, -8.6, 1.25, 0.3, MAT.hullDark);

    // panel seams following the wing chord
    [0.56, 0.34, 0.12].forEach((f, i) => {
      [1, -1].forEach((sgn) => {
        const x1 = 7.2 - i * 3.0;
        const z1 = 4.6 + i * 2.1;
        const x2 = -6.8 - i * 1.8;
        const z2 = 15.0 - i * 1.8;
        addBeam(bank, x1, z1 * sgn, x2, z2 * sgn, 1.04, 0.16, MAT.hullDark);
      });
    });

    // wing-root cyan strip + intake
    addBeam(bank, 9.2, 3.4, -13.8, 4.4, 1.32, 0.34, MAT.shipAccent);
    addBeam(bank, 9.2, -3.4, -13.8, -4.4, 1.32, 0.34, MAT.shipAccent);
    [1, -1].forEach((sgn) => {
      const intake = box(3.4, 0.55, 1.2, MAT.hullDark);
      intake.position.set(4.8, 3.2, sgn * 4.9);
      intake.rotation.y = sgn * 0.55;
      bank.add(intake);
      const slit = box(2.6, 0.16, 0.2, MAT.shipAccent);
      slit.position.set(4.8, 3.5, sgn * 5.3);
      slit.rotation.y = sgn * 0.55;
      bank.add(slit);
    });

    // fuselage panel seams
    [-10, -1, 8].forEach((px) => {
      const seam = box(0.5, 0.12, 6.0, MAT.hullDark);
      seam.position.set(px, 5.05, 0);
      bank.add(seam);
    });

    // ---- canted tail fins
    const finShape = new T.Shape();
    finShape.moveTo(-22.5, 3.2); finShape.lineTo(-9.5, 3.2); finShape.lineTo(-16.4, 9.4);
    finShape.closePath();
    const finGeo = new T.ExtrudeGeometry(finShape, { depth: 0.55, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.18, bevelSegments: 1 });
    finGeo.translate(0, 0, -0.275);
    [-1, 1].forEach((sgn) => {
      const fin = new T.Mesh(finGeo, MAT.hullDark);
      fin.position.set(0, 3.4, sgn * 2.4);
      fin.rotation.x = sgn * 0.28;
      bank.add(fin);
      const tip = box(2.4, 0.18, 0.55, MAT.shipAccent);
      tip.position.set(-16.8, 9.0, sgn * 4.4);
      tip.rotation.z = -0.62;
      bank.add(tip);
    });

    // ---- wingtip pods + nav lights
    [-1, 1].forEach((sgn) => {
      const pod = new T.Mesh(cached('tipPod', () => {
        const g = new T.CylinderGeometry(1.35, 1.0, 8.2, 10);
        g.rotateZ(Math.PI / 2);
        return g;
      }), MAT.hullDark);
      pod.position.set(-5.2, 1.35, sgn * 15.0);
      pod.rotation.y = sgn * 0.12;
      bank.add(pod);
      const cap = new T.Mesh(new T.SphereGeometry(0.8, 8, 6), sgn > 0 ? MAT.navRed : MAT.navGreen);
      cap.position.set(-9.2, 1.35, sgn * 15.3);
      bank.add(cap);
      const finLight = box(3.0, 0.12, 0.3, MAT.shipAccent);
      finLight.position.set(-5.2, 2.1, sgn * 15.0);
      bank.add(finLight);
    });

    // ---- engine nacelles
    const nacelle = cached('nacelle', () => {
      const g = new T.CylinderGeometry(2.9, 3.25, 11.5, 20, 1, false);
      g.rotateZ(Math.PI / 2);
      return g;
    });
    const ringGeo = cached('engRing', () => new T.TorusGeometry(3.0, 0.36, 6, 24));
    const intakeRing = cached('engIntake', () => new T.TorusGeometry(2.35, 0.28, 6, 20));
    const flames = [];
    const glows = [];
    [-1, 1].forEach((sgn) => {
      const z = sgn * 6.1;
      const n = new T.Mesh(nacelle, MAT.hullDark);
      n.position.set(-19.8, 0.1, z);
      bank.add(n);
      const ring = new T.Mesh(ringGeo, MAT.steel);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-14.0, 0.1, z);
      bank.add(ring);
      const ring2 = new T.Mesh(ringGeo, MAT.shipAccent);
      ring2.rotation.y = Math.PI / 2;
      ring2.scale.setScalar(0.86);
      ring2.position.set(-25.2, 0.1, z);
      bank.add(ring2);
      const intake = new T.Mesh(intakeRing, MAT.hull);
      intake.rotation.y = Math.PI / 2;
      intake.position.set(-14.2, 0.1, z);
      bank.add(intake);

      const disc = new T.Mesh(new T.CircleGeometry(2.25, 24), MAT.shipAccent);
      disc.rotation.y = -Math.PI / 2;
      disc.position.set(-25.3, 0.1, z);
      bank.add(disc);

      const flameMat = new T.MeshBasicMaterial({
        color: 0x6fe8ff, transparent: true, opacity: 0.0, blending: T.AdditiveBlending,
        depthWrite: false, side: T.DoubleSide,
      });
      flameMat.userData.owned = true;
      const flame = new T.Mesh(new T.ConeGeometry(1.75, 1, 18, 1, true), flameMat);
      flame.geometry.rotateZ(Math.PI / 2);
      flame.position.set(-25.8, 0.1, z);
      bank.add(flame);
      flames.push(flame);

      const glow = makeGlowSprite(0x7fe6ff, 17, 0.55);
      glow.position.set(-27.0, 0.2, z);
      bank.add(glow);
      glows.push(glow);
      const core = makeGlowSprite(0xffd7a1, 7.5, 0.5);
      core.position.set(-26.2, 0.2, z);
      bank.add(core);
      glows.push(core);
    });

    // ---- hull details: intakes, vents, greebles, running lights
    [-1, 1].forEach((sgn) => {
      const intake = box(5.8, 1.25, 0.8, MAT.hullDark);
      intake.position.set(3.0, 1.9, sgn * 4.35);
      intake.rotation.y = sgn * 0.14;
      bank.add(intake);
      const slot = box(4.4, 0.2, 0.34, MAT.shipAccent);
      slot.position.set(3.0, 2.05, sgn * 4.62);
      bank.add(slot);
      const vent = box(3.2, 0.3, 0.6, MAT.hullDark);
      vent.position.set(-9.5, 3.7, sgn * 2.7);
      bank.add(vent);
    });

    const rnd = seeded(77);
    for (let i = 0; i < 9; i++) {
      const g = box(0.6 + rnd(2.2), 0.2 + rnd(0.42), 0.4 + rnd(1.0), MAT.hullDark);
      const side = rnd() < 0.5 ? 1 : -1;
      g.position.set(-14 + rnd(24), 4.35 + rnd(0.5), side * (1.0 + rnd(1.6)));
      g.rotation.y = rnd(0.5) - 0.25;
      bank.add(g);
    }

    const topLight = new T.Mesh(new T.SphereGeometry(0.3, 8, 6), MAT.cyanLight);
    topLight.position.set(-2, 5.55, 0);
    bank.add(topLight);
    const noseSensor = new T.Mesh(new T.SphereGeometry(0.42, 10, 8), MAT.amberLight);
    noseSensor.position.set(24.4, 0.1, 0);
    bank.add(noseSensor);

    const glowCore = makeGlowSprite(0x7fe6ff, 54, 0.05);
    root.add(glowCore);

    // antenna
    const ant = new T.Mesh(cached('shipAnt', () => new T.CylinderGeometry(0.06, 0.1, 4.6, 5)), MAT.steel);
    ant.position.set(16.4, 2.6, 0);
    ant.rotation.z = 0.26;
    bank.add(ant);

    root.scale.setScalar(1.3);
    root.userData.ship = {
      bank, flames, glows,
      accentMat: MAT.shipAccent,
      canopy,
      glowCore,
    };
    return root;
  }

  /* ------------------------------------------------------------------ *
   *  asteroids
   * ------------------------------------------------------------------ */
  function makeAsteroidVariant(seed) {
    const rnd = seeded(seed);
    const geo = new T.SphereGeometry(1, 48, 32);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const craters = [];
    for (let i = 0; i < 5; i++) {
      const th = rnd(Math.PI * 2), ph = Math.acos(2 * rnd() - 1);
      craters.push({
        x: Math.sin(ph) * Math.cos(th),
        y: Math.cos(ph),
        z: Math.sin(ph) * Math.sin(th),
        r: 0.22 + rnd(0.4),
        d: 0.09 + rnd(0.17),
      });
    }
    const sx = 0.82 + rnd(0.4), sy = 0.72 + rnd(0.45), sz = 0.82 + rnd(0.4);
    const v = new T.Vector3();
    const n = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const base = 1
        + (fbm3(v.x * 2.1 + seed, v.y * 2.1, v.z * 2.1, 4) - 0.5) * 0.42
        + (fbm3(v.x * 6.0, v.y * 6.0 + seed, v.z * 6.0, 3) - 0.5) * 0.10;
      let dent = 0;
      for (let c = 0; c < craters.length; c++) {
        const cr = craters[c];
        const ang = Math.acos(clamp(v.x * cr.x + v.y * cr.y + v.z * cr.z, -1, 1));
        if (ang < cr.r) {
          const t = ang / cr.r;
          dent -= cr.d * Math.pow(Math.cos(t * Math.PI * 0.5), 2);
          dent += cr.d * 0.30 * Math.pow(t, 5);
        }
      }
      const rr = base * (1 + dent);
      pos.setXYZ(i, v.x * rr * sx, v.y * rr * sy, v.z * rr * sz);
      const shade = 0.52 + 0.48 * fbm3(v.x * 4 + 3, v.y * 4, v.z * 4, 3) + dent * 0.9;
      const s0 = clamp(shade, 0.24, 1.05);
      colors[i * 3] = s0 * 0.40;
      colors[i * 3 + 1] = s0 * 0.375;
      colors[i * 3 + 2] = s0 * 0.345;
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  let AST_VARIANTS = null;
  const ORE_GEO = new T.OctahedronGeometry(1, 0);

  function buildAsteroid(a, index) {
    if (!AST_VARIANTS) {
      AST_VARIANTS = [];
      for (let i = 0; i < 8; i++) AST_VARIANTS.push(makeAsteroidVariant(11 + i * 97));
    }
    const group = new T.Group();
    const geo = AST_VARIANTS[index % AST_VARIANTS.length];
    const mesh = new T.Mesh(geo, MAT.rock);
    group.add(mesh);
    const crystals = [];
    if (a.ore > 0) {
      const rnd = seeded((index + 1) * 7919);
      for (let i = 0; i < 4; i++) {
        const th = rnd(Math.PI * 2), ph = Math.acos(2 * rnd() - 1);
        const nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th);
        const c = new T.Mesh(ORE_GEO, MAT.ore);
        const s = 0.085 + rnd(0.055);
        c.scale.set(s, s * (1.4 + rnd(0.9)), s);
        c.position.set(nx * 1.12, ny * 1.12, nz * 1.12);
        c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(nx, ny, nz).normalize());
        group.add(c);
        crystals.push(c);
      }
    }
    group.scale.setScalar(a.r * 1.02);
    group.rotation.set(a.rot * 0.6 + index, -a.rot, a.rot * 0.3);
    group.userData.ast = { mesh, crystals, tiltX: a.rot * 0.6 + index * 0.37, tiltZ: a.rot * 0.3 };
    return group;
  }

  /* ------------------------------------------------------------------ *
   *  station
   * ------------------------------------------------------------------ */
  function buildStation(s) {
    const g = new T.Group();
    const ringG = new T.Group();
    g.add(ringG);

    const hub = new T.Mesh(cached('stHub', () => new T.CylinderGeometry(23, 27, 17, 14)), MAT.hull);
    hub.position.y = 8;
    g.add(hub);
    const hubTop = new T.Mesh(cached('stDome', () => new T.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)), MAT.steel);
    hubTop.scale.set(22, 12, 22);
    hubTop.position.y = 16.5;
    g.add(hubTop);
    const hubBase = new T.Mesh(cached('stBase', () => new T.CylinderGeometry(28, 20, 5, 14)), MAT.hullDark);
    hubBase.position.y = -1;
    g.add(hubBase);

    // windows around hub
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const w = box(1.0, 2.0, 3.2, MAT.cyanLight);
      w.position.set(Math.cos(a) * 25.4, 10.5, Math.sin(a) * 25.4);
      w.rotation.y = -a + Math.PI / 2;
      g.add(w);
    }

    const ring = new T.Mesh(cached('stRing', () => {
      const geo = new T.TorusGeometry(59, 3.1, 10, 96);
      geo.rotateX(Math.PI / 2);
      return geo;
    }), MAT.hull);
    ring.position.y = 4;
    ringG.add(ring);
    const ring2 = new T.Mesh(cached('stRing2', () => {
      const geo = new T.TorusGeometry(45, 1.5, 8, 80);
      geo.rotateX(Math.PI / 2);
      return geo;
    }), MAT.steel);
    ring2.position.y = 5.6;
    ringG.add(ring2);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const spoke = box(42, 1.8, 3.4, MAT.hullDark);
      spoke.position.set(Math.cos(a) * 27, 5.2, Math.sin(a) * 27);
      spoke.rotation.y = -a;
      ringG.add(spoke);
    }

    // solar arrays
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const arm = box(30, 1.0, 2.0, MAT.steel);
      arm.position.set(Math.cos(a) * 74, 5, Math.sin(a) * 74);
      arm.rotation.y = -a;
      ringG.add(arm);
      const solar = new T.Mesh(cached('stPanel', () => new T.BoxGeometry(38, 0.8, 21)), MAT.solar);
      solar.position.set(Math.cos(a) * 98, 5, Math.sin(a) * 98);
      solar.rotation.y = -a;
      ringG.add(solar);
      const trim = box(38, 0.16, 0.5, MAT.cyanLight);
      trim.position.set(Math.cos(a) * 98, 5.6, Math.sin(a) * 98);
      trim.rotation.y = -a;
      ringG.add(trim);
    }

    // docking lights on the ring
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const l = new T.Mesh(cached('stLight', () => new T.SphereGeometry(0.9, 8, 6)), i % 2 ? MAT.cyanLight : MAT.amberLight);
      l.position.set(Math.cos(a) * 59, 7.2, Math.sin(a) * 59);
      ringG.add(l);
    }

    const mast = new T.Mesh(cached('stMast', () => new T.CylinderGeometry(0.35, 0.8, 60, 6)), MAT.steel);
    mast.position.set(-14, 45, -8);
    g.add(mast);
    const mastTip = new T.Mesh(cached('stTip', () => new T.SphereGeometry(1.0, 8, 6)), MAT.roseLight);
    mastTip.position.set(-14, 75, -8);
    g.add(mastTip);

    const glow = makeGlowSprite(0x6fdcff, 190, 0.20);
    glow.position.y = 10;
    g.add(glow);

    g.userData.station = { ringG, glow, mastTip };
    return g;
  }

  /* ------------------------------------------------------------------ *
   *  beacon
   * ------------------------------------------------------------------ */
  function buildBeacon(b, index) {
    const g = new T.Group();
    const base = new T.Mesh(cached('bcBase', () => new T.CylinderGeometry(17, 22, 3.2, 6)), MAT.hullDark);
    base.position.y = 1.6;
    g.add(base);
    const baseRing = new T.Mesh(cached('bcBaseRing', () => {
      const q = new T.TorusGeometry(26, 0.7, 6, 64); q.rotateX(Math.PI / 2); return q;
    }), MAT.steel);
    baseRing.position.y = 3.4;
    g.add(baseRing);

    // pylons
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const py = new T.Mesh(cached('bcPylon', () => new T.CylinderGeometry(0.9, 2.4, 34, 5)), MAT.hull);
      py.position.set(Math.cos(a) * 15, 18, Math.sin(a) * 15);
      py.rotation.z = Math.cos(a) * 0.16;
      py.rotation.x = -Math.sin(a) * 0.16;
      g.add(py);
    }

    const crystalMat = new T.MeshStandardMaterial({
      color: 0x0b2028, emissive: 0x2c8ea0, emissiveIntensity: 0.45,
      metalness: 0.5, roughness: 0.18, envMapIntensity: 1.4,
    });
    crystalMat.userData.owned = true;
    const crystal = new T.Mesh(new T.OctahedronGeometry(1, 0), crystalMat);
    crystal.scale.set(4.6, 13.5, 4.6);
    crystal.position.y = 44;
    g.add(crystal);
    const coreMat = new T.MeshBasicMaterial({ color: 0x9ff4ff, transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false });
    coreMat.userData.owned = true;
    const core = new T.Mesh(new T.OctahedronGeometry(1, 0), coreMat);
    core.scale.set(2.2, 8, 2.2);
    core.position.y = 44;
    g.add(core);

    const cage = [];
    for (let i = 0; i < 3; i++) {
      const r = new T.Mesh(cached('bcRing' + i, () => {
        const q = new T.TorusGeometry(17 + i * 3.2, 0.45, 6, 48);
        q.rotateX(Math.PI / 2);
        return q;
      }), MAT.accent);
      r.position.y = 30 + i * 8;
      r.rotation.z = 0.12 * i;
      g.add(r);
      cage.push(r);
    }

    const beamMat = new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(0x7fe6ff) }, uOpacity: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vView;
        void main(){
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
        void main(){
          float edge = pow(max(dot(normalize(vN), normalize(vView)), 0.0), 1.5);
          float vert = (1.0 - smoothstep(0.0, 1.0, vUv.y)) * smoothstep(0.0, 0.08, vUv.y);
          float a = edge * vert * uOpacity;
          gl_FragColor = vec4(uColor * a * 1.6, 1.0);
        }
      `,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    beamMat.userData.owned = true;
    const beam = new T.Mesh(cached('bcBeam', () => new T.CylinderGeometry(2.5, 24, 280, 20, 1, true)), beamMat);
    beam.position.y = 160;
    g.add(beam);

    const glow = makeGlowSprite(0x7fe6ff, 150, 0.12);
    glow.position.y = 44;
    g.add(glow);

    g.userData.beacon = { crystalMat, coreMat, beamMat, glow, cage, lit: false, pulse: b.phase };
    g.scale.setScalar(1.45);
    return g;
  }

  /* ------------------------------------------------------------------ *
   *  gate
   * ------------------------------------------------------------------ */
  function buildGate(gt) {
    const g = new T.Group();
    const ringMat = new T.MeshStandardMaterial({
      color: 0x160f08, emissive: 0xffa14f, emissiveIntensity: 0.55,
      metalness: 0.85, roughness: 0.32, envMapIntensity: 1.0,
    });
    ringMat.userData.owned = true;

    const rings = [];
    [152, 132, 112].forEach((r, i) => {
      const geo = cached('gateRing' + i, () => {
        const q = new T.TorusGeometry(r, i === 0 ? 4.2 : 2.4, 8, 128);
        q.rotateX(Math.PI / 2);
        return q;
      });
      const m = new T.Mesh(geo, ringMat);
      m.position.y = 2 + i * 1.6;
      g.add(m);
      rings.push(m);
    });

    const teethMat = new T.MeshBasicMaterial({ color: 0xffb266, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false });
    teethMat.userData.owned = true;
    const teeth = new T.Group();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const m = box(20, 1.2, 2.6, teethMat);
      m.position.set(Math.cos(a) * 168, 4.4, Math.sin(a) * 168);
      m.rotation.y = -a;
      teeth.add(m);
    }
    g.add(teeth);

    // standing pylons at four corners
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pyl = new T.Mesh(cached('gatePylon', () => new T.CylinderGeometry(1.6, 5.5, 78, 6)), MAT.hullDark);
      pyl.position.set(Math.cos(a) * 186, 36, Math.sin(a) * 186);
      g.add(pyl);
      const tip = new T.Mesh(cached('gateTip', () => new T.SphereGeometry(1.4, 8, 6)), MAT.accentViolet);
      tip.position.set(Math.cos(a) * 186, 76, Math.sin(a) * 186);
      g.add(tip);
    }

    const portalMat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        precision highp float;
        uniform float uTime, uOpen;
        varying vec2 vUv;
        void main(){
          vec2 p = vUv - .5;
          float r = length(p) * 2.0;
          float a = atan(p.y, p.x);
          float swirl = .5 + .5 * sin(a * 3.0 + 6.0 / (r + .22) - uTime * 2.1);
          float filament = pow(swirl, 6.0) * smoothstep(.08, .30, r) * (1.0 - smoothstep(.60, .95, r));
          float rim = smoothstep(.86, .93, r) * (1.0 - smoothstep(.94, .995, r));
          float alpha = uOpen * (filament * .20 + rim * .55) * smoothstep(.0, .25, r);
          vec3 col = mix(vec3(.10, .02, .40), vec3(.28, .82, 1.0), clamp(swirl * .35 + rim * .9, 0.0, 1.0));
          gl_FragColor = vec4(col * alpha * 1.5, 1.0);
        }
      `,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    portalMat.userData.owned = true;
    const portal = new T.Mesh(cached('gatePortal', () => new T.CircleGeometry(146, 96)), portalMat);
    portal.rotation.x = -Math.PI / 2;
    portal.position.y = 2.3;
    g.add(portal);

    const glow = makeGlowSprite(0xb48cff, 360, 0.10);
    glow.position.y = 8;
    g.add(glow);

    const light = new T.PointLight(0xb48cff, 0, 900, 2);
    light.position.y = 30;
    g.add(light);

    g.userData.gate = { ringMat, teethMat, portalMat, portal, glow, light, rings, teeth, open: gt.open, uOpen: gt.open ? 1 : 0 };
    return g;
  }

  /* ------------------------------------------------------------------ *
   *  wraith (食声者)
   * ------------------------------------------------------------------ */
  const WRAITH_VERT = `
    uniform float uTime;
    varying vec3 vN;
    varying vec3 vView;
    varying vec3 vPos;
    void main(){
      float d = sin(position.x * 0.9 + uTime * 2.1) * 0.5
              + sin(position.y * 1.3 - uTime * 1.7) * 0.5
              + sin(position.z * 1.1 + uTime * 1.3) * 0.5;
      vec3 p = position * (1.0 + d * 0.055);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vView = -mv.xyz;
      vPos = p;
      vN = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * mv;
    }
  `;
  const WRAITH_FRAG = `
    precision highp float;
    uniform float uTime;
    uniform float uAggro;
    varying vec3 vN;
    varying vec3 vView;
    varying vec3 vPos;
    void main(){
      vec3 N = normalize(vN);
      vec3 V = normalize(vView);
      float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.3);
      float veins = .5 + .5 * sin(vPos.x * 1.7 + sin(vPos.y * 2.3 + uTime * 1.8) * 1.7 + uTime * 0.9);
      veins = pow(veins, 5.0);
      vec3 col = mix(vec3(0.006, 0.002, 0.014), vec3(0.95, 0.12, 0.62), fres * 0.95);
      col += vec3(0.55, 0.06, 0.95) * veins * (0.45 + uAggro * 1.5);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function buildWraith(w) {
    const g = new T.Group();
    const mat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAggro: { value: 0 } },
      vertexShader: WRAITH_VERT,
      fragmentShader: WRAITH_FRAG,
    });
    mat.userData.owned = true;
    const body = new T.Mesh(cached('wraithBody', () => new T.SphereGeometry(1, 36, 26)), mat);
    body.scale.set(12.5, 8.5, 11.5);
    g.add(body);

    const glow = makeGlowSprite(0xff5ac8, 56, 0.42);
    g.add(glow);

    const stunMat = new T.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false });
    stunMat.userData.owned = true;
    const stun = new T.Mesh(cached('wraithStun', () => {
      const q = new T.TorusGeometry(17, 0.5, 6, 40); q.rotateX(Math.PI / 2); return q;
    }), stunMat);
    stun.visible = false;
    g.add(stun);

    const STRANDS = 5, SEGS = 22;
    const vcount = STRANDS * SEGS * 2;
    const tpos = new Float32Array(vcount * 3);
    const tcol = new Float32Array(vcount * 3);
    const idx = [];
    for (let s = 0; s < STRANDS; s++) {
      const base = s * SEGS * 2;
      for (let i = 0; i < SEGS - 1; i++) {
        const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
    }
    const tgeo = new T.BufferGeometry();
    tgeo.setIndex(idx);
    tgeo.setAttribute('position', new T.BufferAttribute(tpos, 3).setUsage(T.DynamicDrawUsage));
    tgeo.setAttribute('color', new T.BufferAttribute(tcol, 3).setUsage(T.DynamicDrawUsage));
    tgeo.userData.owned = true;
    const tmat = new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: T.AdditiveBlending,
      depthWrite: false, side: T.DoubleSide,
    });
    tmat.userData.owned = true;
    const tendrils = new T.Mesh(tgeo, tmat);
    tendrils.frustumCulled = false;
    g.add(tendrils);

    g.userData.wraith = { mat, glow, stun, stunMat, tgeo, tpos, tcol, STRANDS, SEGS, phase: w.phase };
    return g;
  }

  function updateTendrils(node, w, time) {
    const ud = node.userData.wraith;
    const { tpos, tcol, STRANDS, SEGS } = ud;
    for (let s = 0; s < STRANDS; s++) {
      for (let i = 0; i < SEGS; i++) {
        const t = i / (SEGS - 1);
        const wob = Math.sin(t * 5.4 - time * 2.6 + s * 1.9 + w.phase) * (2.5 + 7.5 * t);
        const wob2 = Math.cos(t * 3.6 + time * 1.7 + s * 2.4) * (1.5 + 4.0 * t);
        const x = -t * (56 + (s % 2) * 8);
        const y = 1 + Math.sin(t * 4.2 - time * 2.0 + s * 1.4) * (1.5 + 4.0 * t) + wob2;
        const z = (s - (STRANDS - 1) / 2) * 7.5 * (1 - t * 0.35) + wob;
        const wid = (2.4 * Math.pow(1 - t, 0.7) + 0.15) * (0.75 + 0.25 * Math.sin(time * 5 + s));
        const k = (s * SEGS + i) * 2;
        const o = k * 3;
        tpos[o] = x; tpos[o + 1] = y - wid; tpos[o + 2] = z;
        tpos[o + 3] = x; tpos[o + 4] = y + wid; tpos[o + 5] = z;
        const fade = Math.pow(1 - t, 1.6) * 0.95;
        tcol[o] = 1.0 * fade; tcol[o + 1] = 0.16 * fade; tcol[o + 2] = 0.72 * fade;
        tcol[o + 3] = 0.55 * fade; tcol[o + 4] = 0.05 * fade; tcol[o + 5] = 0.95 * fade;
      }
    }
    ud.tgeo.attributes.position.needsUpdate = true;
    ud.tgeo.attributes.color.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ *
   *  derelict / shard / pickups
   * ------------------------------------------------------------------ */
  function buildDerelict(d) {
    const g = new T.Group();
    const hull = new T.Mesh(cached('derHull', () => {
      const q = new T.CylinderGeometry(15, 11, 42, 10, 1, true, 0, Math.PI * 1.25);
      q.rotateZ(Math.PI / 2);
      return q;
    }), MAT.hullDark);
    g.add(hull);
    const spine = box(34, 2.0, 2.0, MAT.steel);
    g.add(spine);
    for (let i = 0; i < 4; i++) {
      const rib = new T.Mesh(cached('derRib' + i, () => {
        const q = new T.TorusGeometry(13.5, 0.7, 5, 22, Math.PI * 1.1);
        q.rotateY(Math.PI / 2);
        return q;
      }), MAT.steel);
      rib.position.x = -15 + i * 9;
      g.add(rib);
    }
    const rnd = seeded(551);
    for (let i = 0; i < 8; i++) {
      const junk = box(2 + rnd(5), 1.4 + rnd(2.4), 2 + rnd(4), MAT.hullDark);
      junk.position.set(-26 + rnd(52), rnd(10, -6), rnd(22, -22));
      junk.rotation.set(rnd(1.5), rnd(3), rnd(1.5));
      g.add(junk);
    }
    const hazardMat = new T.MeshBasicMaterial({ color: 0xffb266 });
    hazardMat.userData.owned = true;
    const hazard = new T.Mesh(cached('derLight', () => new T.SphereGeometry(1.0, 8, 6)), hazardMat);
    hazard.position.set(18, 4.5, 0);
    g.add(hazard);
    const glow = makeGlowSprite(0xffad5a, 50, 0.4);
    glow.position.copy(hazard.position);
    g.add(glow);
    g.rotation.y = -d.rot;
    g.userData.derelict = { hazardMat, glow };
    return g;
  }

  function buildShard(s) {
    const g = new T.Group();
    const geo = cached('iceCrystal', () => new T.OctahedronGeometry(1, 0));
    const rnd = seeded((s.phase * 1000) | 0);
    for (let i = 0; i < 3; i++) {
      const m = new T.Mesh(geo, MAT.ice);
      const sc = 7 + i * 3 + rnd(4);
      m.scale.set(sc * 0.45, sc, sc * 0.45);
      m.position.set(rnd(8, -8), rnd(10, 2), rnd(8, -8));
      m.rotation.set(rnd(0.5), rnd(3), rnd(0.5));
      g.add(m);
    }
    g.rotation.y = s.phase;
    return g;
  }

  const pickupGeo = {
    ore: new T.OctahedronGeometry(1, 0),
    fuel: new T.CylinderGeometry(1, 1, 1, 10),
    o2: new T.SphereGeometry(1, 14, 10),
  };
  const pickupMat = {};
  function initPickupMaterials() {
    if (pickupMat.fuel) return;
    pickupMat.ore = MAT.ore;
    pickupMat.fuel = new T.MeshStandardMaterial({ color: 0x2a1a08, emissive: 0xffa64d, emissiveIntensity: 2.4, metalness: 0.4, roughness: 0.3 });
    pickupMat.o2 = new T.MeshStandardMaterial({ color: 0x082430, emissive: 0x4fd8ff, emissiveIntensity: 2.6, metalness: 0.3, roughness: 0.25 });
  }

  function buildPickup(it) {
    initPickupMaterials();
    const g = new T.Group();
    if (it.kind === 'ore') {
      const m = new T.Mesh(pickupGeo.ore, pickupMat.ore);
      m.scale.set(4.4, 8.2, 4.4);
      g.add(m);
    } else if (it.kind === 'fuel') {
      const m = new T.Mesh(pickupGeo.fuel, pickupMat.fuel);
      m.scale.set(4.0, 9.0, 4.0);
      m.rotation.z = Math.PI / 2;
      g.add(m);
      const band = new T.Mesh(cached('fuelBand', () => new T.TorusGeometry(4.15, 0.55, 6, 18)), MAT.amberLight);
      band.rotation.y = Math.PI / 2;
      g.add(band);
    } else {
      const m = new T.Mesh(pickupGeo.o2, pickupMat.o2);
      m.scale.setScalar(5.2);
      g.add(m);
      const ring = new T.Mesh(cached('o2ring', () => new T.TorusGeometry(6.6, 0.42, 6, 28)), MAT.cyanLight);
      g.add(ring);
    }
    const glow = makeGlowSprite(it.kind === 'ore' ? 0xb48cff : it.kind === 'fuel' ? 0xffb14d : 0x6fe6ff, 34, 0.42);
    g.add(glow);
    g.userData.pickup = { glow, spin: it.spin };
    return g;
  }

  /* ------------------------------------------------------------------ *
   *  particle field + rings (shared across worlds)
   * ------------------------------------------------------------------ */
  const MAX_PARTS = 820;
  let partPoints, partPos, partCol, partSize, partAlpha, partGeo, partMat;
  const colorCache = new Map();

  function parseParticleColor(str) {
    let c = colorCache.get(str);
    if (c) return c;
    const m = str.match(/rgba?\(([^)]+)\)/);
    let a = 1;
    let rgb = 'rgba(255,255,255,1)';
    if (m) {
      const p = m[1].split(',').map((s) => parseFloat(s));
      a = p.length > 3 ? p[3] : 1;
      rgb = `rgb(${p[0]},${p[1]},${p[2]})`;
    }
    const col = new T.Color();
    col.setStyle(rgb);
    c = [col.r, col.g, col.b, a];
    colorCache.set(str, c);
    return c;
  }

  function buildParticles() {
    partGeo = new T.BufferGeometry();
    partPos = new Float32Array(MAX_PARTS * 3);
    partCol = new Float32Array(MAX_PARTS * 3);
    partSize = new Float32Array(MAX_PARTS);
    partAlpha = new Float32Array(MAX_PARTS);
    partGeo.setAttribute('position', new T.BufferAttribute(partPos, 3).setUsage(T.DynamicDrawUsage));
    partGeo.setAttribute('aColor', new T.BufferAttribute(partCol, 3).setUsage(T.DynamicDrawUsage));
    partGeo.setAttribute('aSize', new T.BufferAttribute(partSize, 1).setUsage(T.DynamicDrawUsage));
    partGeo.setAttribute('aAlpha', new T.BufferAttribute(partAlpha, 1).setUsage(T.DynamicDrawUsage));
    partGeo.setDrawRange(0, 0);
    partMat = new T.ShaderMaterial({
      uniforms: { uScale: { value: 900 } },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        uniform float uScale;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 1.0, 42.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          float d = length(gl_PointCoord - .5);
          float a = smoothstep(.5, .02, d);
          gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
        }
      `,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: true,
    });
    partPoints = new T.Points(partGeo, partMat);
    partPoints.frustumCulled = false;
    partPoints.renderOrder = 5;
    scene.add(partPoints);
  }

  const ringPool = [];
  function buildRingPool() {
    const geo = new T.RingGeometry(0.88, 1, 96);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 20; i++) {
      const mat = new T.MeshBasicMaterial({
        color: 0x7fe6ff, transparent: true, opacity: 0,
        blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
      });
      const m = new T.Mesh(geo, mat);
      m.visible = false;
      m.renderOrder = 4;
      scene.add(m);
      ringPool.push(m);
    }
  }

  function buildSharedModels() {
    buildParticles();
    buildRingPool();
  }

  /* ------------------------------------------------------------------ *
   *  menu scene
   * ------------------------------------------------------------------ */
  let menuPlanet, menuPlanetMat, menuShip, menuRocks = [];

  function cloudTexture(seed) {
    const W = 1024, H = 512;
    const c = makeCanvas(W, H);
    const x = c.getContext('2d');
    const rnd = seeded(seed);
    x.clearRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) {
      const px = rnd(W), py = rnd(H);
      const rx = 30 + rnd(120), ry = 8 + rnd(34);
      const a = 0.02 + rnd(0.06);
      const g = x.createRadialGradient(px, py, 0, px, py, Math.max(rx, ry));
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.beginPath(); x.ellipse(px, py, rx, ry, rnd(0.5) - 0.25, 0, Math.PI * 2); x.fill();
    }
    return canvasTexture(c, false, false);
  }

  function buildMenu() {
    const pTex = planetTexture(313);
    menuPlanetMat = new T.ShaderMaterial({
      uniforms: { uMap: { value: pTex }, uClouds: { value: cloudTexture(8812) }, uTime: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vWP;
        void main(){
          vUv = uv;
          vN = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWP = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uMap, uClouds;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vWP;
        float hash21(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
        void main(){
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vWP);
          vec3 L = normalize(vec3(0.35, 0.30, 0.89));
          float d = dot(N, L);
          float lit = smoothstep(-0.30, 0.85, d);
          vec3 base = texture2D(uMap, vUv).rgb;
          vec3 col = base * (0.34 + lit * 1.05);
          float clouds = texture2D(uClouds, vUv + vec2(uTime * 0.003, 0.0)).a;
          col += vec3(0.55, 0.70, 0.86) * clouds * lit * 0.30;
          col += vec3(1.0, 0.60, 0.34) * pow(max(d, 0.0), 4.0) * 0.16;
          float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2);
          col += vec3(0.16, 0.46, 1.0) * rim * 1.1;
          float night = smoothstep(0.2, -0.4, d);
          vec2 cityGrid = floor(vUv * vec2(320.0, 160.0));
          float city = smoothstep(0.996, 1.0, hash21(cityGrid));
          col += vec3(1.0, 0.62, 0.28) * city * night * 0.9;
          col += vec3(0.20, 0.10, 0.03) * night * 0.15;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    menuPlanet = new T.Mesh(new T.SphereGeometry(1, 72, 48), menuPlanetMat);
    menuPlanet.scale.setScalar(620);
    menuPlanet.position.set(-980, -620, -2100);
    menuGroup.add(menuPlanet);

    // Saturn-like dust ring
    const ringGeo = new T.RingGeometry(1.34, 1.62, 180, 1);
    const ringMat = new T.ShaderMaterial({
      uniforms: {},
      vertexShader: `
        varying vec3 vPos;
        void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vPos;
        void main(){
          float r = length(vPos.xy);
          float band = 0.55 + 0.45 * sin(r * 26.0 + 1.7) * sin(r * 63.0 + 0.4);
          float a = smoothstep(1.68, 1.60, r) * smoothstep(1.32, 1.38, r);
          a *= 0.18 + 0.82 * smoothstep(0.25, 0.9, band);
          vec3 col = mix(vec3(0.34, 0.40, 0.52), vec3(0.72, 0.63, 0.50), band);
          gl_FragColor = vec4(col * 0.62, a * 0.18);
        }
      `,
      transparent: true, depthWrite: false, side: T.DoubleSide,
    });
    const ringMesh = new T.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2 + 0.42;
    ringMesh.rotation.z = 0.18;
    menuPlanet.add(ringMesh);

    menuShip = buildShipModel();
    menuShip.position.set(-142, 2, 26);
    menuShip.rotation.y = 0.30;
    menuShip.scale.setScalar(1.45);
    menuGroup.add(menuShip);

    const rocks = [
      { r: 42, rot: 1.2, ore: 0, x: 240, z: -160 },
      { r: 26, rot: 2.8, ore: 0, x: 350, z: 40 },
      { r: 54, rot: 0.4, ore: 0, x: -330, z: -300 },
      { r: 18, rot: 4.1, ore: 0, x: 170, z: 190 },
    ];
    rocks.forEach((r, i) => {
      const a = buildAsteroid({ r: r.r, rot: r.rot, ore: 0 }, i + 2);
      a.position.set(r.x, -10, r.z);
      a.rotation.y = r.rot;
      menuGroup.add(a);
      menuRocks.push(a);
    });
  }

  /* ------------------------------------------------------------------ *
   *  world build / sync
   * ------------------------------------------------------------------ */
  let shipNode = null;
  let gateNode = null;
  const astNodes = new Map();
  const stationNodes = new Map();
  const beaconNodes = new Map();
  const derelictNodes = new Map();
  const shardNodes = new Map();
  const wraithNodes = new Map();
  const pickupNodes = new Map();

  function clearWorld() {
    worldGroup.traverse((o) => {
      if (o.geometry && o.geometry.userData && o.geometry.userData.owned) o.geometry.dispose();
      if (o.material && o.material.userData && o.material.userData.owned) o.material.dispose();
      if (o.material && o.material.isSpriteMaterial) o.material.dispose();
      if (o.geometry && o.geometry.type === 'EdgesGeometry') o.geometry.dispose();
    });
    wraithNodes.forEach((n) => disposeWraith(n));
    pickupNodes.forEach((n) => disposePickup(n));
    worldGroup.clear();
    wraithNodes.clear();
    pickupNodes.clear();
    astNodes.clear();
    stationNodes.clear();
    beaconNodes.clear();
    derelictNodes.clear();
    shardNodes.clear();
  }

  function disposeWraith(node) {
    node.traverse((o) => {
      if (o.geometry && o.geometry.userData.owned) o.geometry.dispose();
      if (o.material && (o.material.userData.owned || o.material.isSpriteMaterial)) o.material.dispose();
    });
  }
  function disposePickup(node) {
    // geometries/materials shared; only sprites are per-instance
    node.traverse((o) => {
      if (o.material && o.material.isSpriteMaterial) o.material.dispose();
    });
  }

  function buildWorld(g) {
    if (!ready) return;
    clearWorld();
    S.mode = 'game';
    menuGroup.visible = false;
    worldGroup.visible = true;
    partPoints.visible = true;

    const bound = new T.LineSegments(
      new T.EdgesGeometry(new T.BoxGeometry(S.world - 40, 1, S.world - 40)),
      new T.LineDashedMaterial({ color: 0xff5a78, transparent: true, opacity: 0.14, dashSize: 30, gapSize: 40 })
    );
    bound.position.set(S.world / 2, 1, S.world / 2);
    bound.computeLineDistances();
    worldGroup.add(bound);

    shipNode = buildShipModel();
    worldGroup.add(shipNode);

    g.ast.forEach((a, i) => {
      const node = buildAsteroid(a, i);
      worldGroup.add(node);
      astNodes.set(a, node);
    });
    g.stations.forEach((s) => {
      const node = buildStation(s);
      node.position.set(s.x, 0, s.y);
      worldGroup.add(node);
      stationNodes.set(s, node);
    });
    g.beacons.forEach((b, i) => {
      const node = buildBeacon(b, i);
      node.position.set(b.x, 0, b.y);
      worldGroup.add(node);
      beaconNodes.set(b, node);
    });
    if (g.gate) {
      gateNode = buildGate(g.gate);
      gateNode.position.set(g.gate.x, 0, g.gate.y);
      worldGroup.add(gateNode);
    }
    g.derelicts.forEach((d) => {
      const node = buildDerelict(d);
      node.position.set(d.x, 0, d.y);
      worldGroup.add(node);
      derelictNodes.set(d, node);
    });
    g.shards.forEach((s) => {
      const node = buildShard(s);
      node.position.set(s.x, 0, s.y);
      worldGroup.add(node);
      shardNodes.set(s, node);
    });

    camera.position.set(g.cam.x, V.camDist, g.cam.y + V.camDist * Math.sin(V.camTilt));
    camera.lookAt(g.cam.x, 0, g.cam.y);
    camera.updateMatrixWorld();

    syncGame(g, 0);
  }
  api.buildWorld = buildWorld;

  function updateCamera(g) {
    const shake = g.shake || 0;
    const ox = shake ? (Math.random() * 2 - 1) * shake * 0.55 : 0;
    const oz = shake ? (Math.random() * 2 - 1) * shake * 0.55 : 0;
    const camY = V.camDist * Math.cos(V.camTilt);
    const camZ = V.camDist * Math.sin(V.camTilt);
    camera.position.set(g.cam.x + ox, camY, g.cam.y + camZ + oz);
    camera.lookAt(g.cam.x + ox * 0.4, 0, g.cam.y + oz * 0.35);
    camera.updateMatrixWorld();
    lightRig.position.set(g.cam.x, 0, g.cam.y);
    bgMat.uniforms.uCam.value.set(g.cam.x / S.world, g.cam.y / S.world);
  }

  function syncGame(g, dt) {
    if (!shipNode) return;
    updateCamera(g);
    const p = g.player;
    const t = g.t;

    // ship
    const roll = clamp(-(p.angle - (shipNode.userData.prevAngle == null ? p.angle : shipNode.userData.prevAngle)) * 2.2, -0.5, 0.5);
    shipNode.userData.prevAngle = p.angle;
    const bank = shipNode.userData.ship.bank;
    bank.rotation.x = lerp(bank.rotation.x, roll, 0.12);
    const speed = Math.hypot(p.vx, p.vy);
    bank.rotation.z = lerp(bank.rotation.z, clamp(speed / 520 * 0.06, 0, 0.06), 0.08);
    shipNode.position.set(p.x, 2.1 + Math.sin(t * 1.7) * 0.25, p.y);
    shipNode.rotation.y = -p.angle;

    const lowHull = p.hull / p.hullMax < 0.3;
    const shipAccent = shipNode.userData.ship.accentMat;
    shipAccent.emissive.setHex(lowHull ? 0xff3050 : COL.cyan);
    shipAccent.emissiveIntensity = lowHull ? 2.2 + Math.sin(t * 9) * 1.2 : 2.8;

    const active = g.mode === 'playing' && p.thrusting;
    const boost = p.boosting;
    const flicker = 0.82 + Math.sin(t * 47) * 0.12 + Math.sin(t * 23) * 0.06;
    shipNode.userData.ship.flames.forEach((f) => {
      const len = active ? (boost ? 26 : 14) * flicker : 0.001;
      f.scale.x = len;
      f.position.x = -25.4 - len / 2;
      f.material.opacity = active ? (boost ? 0.9 : 0.7) : 0;
      f.material.color.setHex(boost ? 0xb896ff : 0x6fe8ff);
    });
    shipNode.userData.ship.glows.forEach((s, i) => {
      const base = active ? (boost ? 26 : 17) : 7;
      const sc = base * (0.85 + Math.sin(t * 31 + i) * 0.15);
      s.scale.set(sc, sc, 1);
      s.material.opacity = active ? (boost ? 0.8 : 0.55) : 0.18;
      s.material.color.setHex(boost ? 0xc0a2ff : 0x7fe6ff);
    });
    shipLight.position.set(p.x, 6, p.y);
    shipLight.intensity = active ? (boost ? 9.5 : 5.4) : 4.6;
    shipLight.color.setHex(boost ? 0xb896ff : 0x66ddff);

    // asteroids
    for (const a of g.ast) {
      const node = astNodes.get(a);
      if (!node) continue;
      const ud = node.userData.ast;
      node.position.set(a.x, 0, a.y);
      node.rotation.set(ud.tiltX, -a.rot, ud.tiltZ);
      for (let i = 0; i < ud.crystals.length; i++) ud.crystals[i].visible = i < a.ore;
    }

    // station
    for (const s of g.stations) {
      const node = stationNodes.get(s);
      if (node) {
        node.userData.station.ringG.rotation.y = -s.rot * 1.6;
        const tip = node.userData.station.mastTip;
        tip.material = Math.sin(t * 3) > 0.2 ? MAT.roseLight : MAT.hullDark;
        stationLight.position.set(s.x, 14, s.y);
        stationLight.intensity = 5.5;
      }
    }

    // beacons
    for (const b of g.beacons) {
      const node = beaconNodes.get(b);
      if (!node) continue;
      const ud = node.userData.beacon;
      ud.lit = b.lit;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + b.phase);
      if (b.lit) {
        ud.crystalMat.emissive.setHex(0x7ff4ff);
        ud.crystalMat.emissiveIntensity = 2.4 + pulse * 1.4;
        ud.coreMat.opacity = 0.55 + pulse * 0.45;
        ud.beamMat.uniforms.uOpacity.value = 0.055 + pulse * 0.04;
        ud.glow.material.opacity = 0.30 + pulse * 0.16;
        ud.cage.forEach((r, i) => { r.rotation.z = 0.12 * i + t * (0.5 + i * 0.18); });
      } else {
        ud.crystalMat.emissive.setHex(0x2c8ea0);
        ud.crystalMat.emissiveIntensity = 0.35 + pulse * 0.2;
        ud.coreMat.opacity = 0;
        ud.beamMat.uniforms.uOpacity.value = 0;
        ud.glow.material.opacity = 0.09 + pulse * 0.05;
        ud.cage.forEach((r, i) => { r.rotation.z = 0.12 * i + t * 0.12; });
      }
    }

    // gate
    if (gateNode && g.gate) {
      const ud = gateNode.userData.gate;
      const open = g.gate.open ? 1 : 0;
      ud.uOpen += (open - ud.uOpen) * 0.05;
      ud.portalMat.uniforms.uOpen.value = ud.uOpen;
      ud.portalMat.uniforms.uTime.value = t;
      ud.ringMat.emissive.setHex(open ? 0x7a4fff : 0xffa14f);
      ud.ringMat.emissiveIntensity = open ? 0.85 + Math.sin(t * 3) * 0.25 : 0.45 + Math.sin(t * 1.4) * 0.15;
      ud.teethMat.color.setHex(open ? 0xb48cff : 0xffb266);
      ud.teethMat.opacity = open ? 0.85 : 0.32;
      ud.glow.material.opacity = open ? 0.2 : 0.06;
      ud.light.intensity = open ? 12 : 0;
      ud.rings.forEach((r, i) => { r.rotation.y = t * (open ? 0.55 : 0.1) * (i % 2 ? -1 : 1); });
      ud.teeth.rotation.y = -g.gate.rot;
      gateNode.rotation.y = 0;
    }

    // derelicts
    for (const d of g.derelicts) {
      const node = derelictNodes.get(d);
      if (!node) continue;
      node.rotation.y = -d.rot;
      const ud = node.userData.derelict;
      const on = !d.looted && Math.sin(d.phase * 2.4) > 0;
      ud.hazardMat.color.setHex(on ? 0xffb266 : 0x3a2a18);
      ud.glow.material.opacity = on ? 0.4 : 0;
    }

    // shards
    for (const s of g.shards) {
      const node = shardNodes.get(s);
      if (!node) continue;
      node.visible = !s.taken;
      const bob = Math.sin(t * 1.6 + s.phase) * 3;
      node.position.set(s.x, bob, s.y);
      node.rotation.y = s.phase + t * 0.6;
    }

    // wraiths
    const seenW = new Set();
    for (const w of g.wraiths) {
      seenW.add(w);
      let node = wraithNodes.get(w);
      if (!node) {
        node = buildWraith(w);
        worldGroup.add(node);
        wraithNodes.set(w, node);
      }
      const head = Math.atan2(w.vy, w.vx);
      node.position.set(w.x, 9 + Math.sin(t * 2 + w.phase) * 2, w.y);
      if (Math.hypot(w.vx, w.vy) > 8) node.rotation.y = -head;
      const ud = node.userData.wraith;
      ud.mat.uniforms.uTime.value = t;
      ud.mat.uniforms.uAggro.value = w.aggro;
      const puls = 0.5 + 0.5 * Math.sin(t * 4 + w.phase);
      ud.glow.material.opacity = 0.28 + puls * 0.28;
      ud.stun.visible = w.stun > 0;
      ud.stunMat.opacity = 0.3 + 0.3 * Math.sin(t * 10);
      updateTendrils(node, w, t);
    }
    for (const [w, node] of wraithNodes) {
      if (!seenW.has(w)) {
        worldGroup.remove(node);
        disposeWraith(node);
        wraithNodes.delete(w);
      }
    }

    // pickups
    const seenP = new Set();
    for (const it of g.pickups) {
      seenP.add(it);
      let node = pickupNodes.get(it);
      if (!node) {
        node = buildPickup(it);
        worldGroup.add(node);
        pickupNodes.set(it, node);
      }
      const bob = Math.sin(t * 2.2 + it.spin) * 3;
      node.position.set(it.x, 6 + bob, it.y);
      node.rotation.y = it.spin;
      node.visible = it.life > 4 || Math.sin(it.life * 8) > -0.35;
      node.scale.setScalar(it.life < 3 ? clamp(it.life / 3, 0.2, 1) : 1);
      node.userData.pickup.glow.material.opacity = 0.34 + Math.sin(t * 5 + it.spin) * 0.12;
    }
    for (const [it, node] of pickupNodes) {
      if (!seenP.has(it)) {
        worldGroup.remove(node);
        disposePickup(node);
        pickupNodes.delete(it);
      }
    }

    // particles
    const parts = g.parts;
    const n = Math.min(parts.length, MAX_PARTS);
    for (let i = 0; i < n; i++) {
      const q = parts[i];
      const k = i * 3;
      const a = clamp(q.life / q.max, 0, 1);
      partPos[k] = q.x;
      partPos[k + 1] = 2.4 + (i % 5) * 0.5;
      partPos[k + 2] = q.y;
      const c = parseParticleColor(q.col);
      partCol[k] = c[0];
      partCol[k + 1] = c[1];
      partCol[k + 2] = c[2];
      partSize[i] = q.size * (0.4 + a * 0.9);
      partAlpha[i] = a * 0.9 * c[3];
    }
    partGeo.setDrawRange(0, n);
    partGeo.attributes.position.needsUpdate = true;
    partGeo.attributes.aColor.needsUpdate = true;
    partGeo.attributes.aSize.needsUpdate = true;
    partGeo.attributes.aAlpha.needsUpdate = true;
    partMat.uniforms.uScale.value = V.pixelScale * 1.15;

    // rings
    for (let i = 0; i < ringPool.length; i++) {
      const m = ringPool[i];
      const r = g.rings[i];
      if (!r) { m.visible = false; continue; }
      const k = 1 - r.life / r.max;
      const rad = lerp(r.r0, r.r1, 1 - Math.pow(1 - k, 2));
      const c = parseParticleColor(r.col);
      m.visible = true;
      m.position.set(r.x, 2.6, r.y);
      m.scale.set(rad, 1, rad);
      m.material.color.setRGB(c[0], c[1], c[2]);
      m.material.opacity = Math.max(0, 1 - k) * 0.9 * c[3];
    }
    bgMat.uniforms.uCam.value.set(g.cam.x / S.world, g.cam.y / S.world);
  }

  function renderFrame() {
    bgMat.uniforms.uTime.value = S.time;
    renderer.setRenderTarget(sceneRT);
    renderer.clear(true, true, true);
    renderer.render(bgScene, bgCam);
    renderer.clearDepth();
    renderer.render(scene, camera);

    // bright pass
    quadMesh.material = brightMat;
    brightMat.uniforms.tDiffuse.value = sceneRT.texture;
    renderer.setRenderTarget(bloomA);
    renderer.render(quadScene, quadCam);
    // blur
    blurMat.uniforms.tDiffuse.value = bloomA.texture;
    blurMat.uniforms.uDir.value.set(1.1 / bloomA.width, 0);
    renderer.setRenderTarget(bloomB);
    renderer.render(quadScene, quadCam);
    blurMat.uniforms.tDiffuse.value = bloomB.texture;
    blurMat.uniforms.uDir.value.set(0, 1.1 / bloomA.height);
    renderer.setRenderTarget(bloomA);
    renderer.render(quadScene, quadCam);

    // composite
    quadMesh.material = compMat;
    compMat.uniforms.tScene.value = sceneRT.texture;
    compMat.uniforms.tBloom.value = bloomA.texture;
    compMat.uniforms.uTime.value = S.time;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, quadCam);
  }

  function renderGame(g, dt) {
    if (menuFill) menuFill.intensity = 0;
    S.time += dt;
    if (g) syncGame(g, dt);
    renderFrame();
  }
  api.renderGame = renderGame;

  function renderMenu(t, dt) {
    S.time = t;
    menuGroup.visible = true;
    worldGroup.visible = false;
    const orbit = Math.sin(t * 0.11) * 0.22;
    camera.position.set(Math.sin(orbit) * 46, 74 + Math.sin(t * 0.17) * 5, 316 + Math.cos(orbit) * 16);
    camera.lookAt(-70 + Math.sin(t * 0.09) * 8, 3, 0);
    camera.updateMatrixWorld();
    lightRig.position.set(0, 0, 0);
    if (menuFill) menuFill.intensity = 1.25;
    bgMat.uniforms.uCam.value.set(Math.sin(t * 0.05) * 0.2, Math.cos(t * 0.04) * 0.12);
    if (menuPlanetMat) menuPlanetMat.uniforms.uTime.value = t;
    if (menuShip) {
      const su = menuShip.userData.ship;
      menuShip.position.y = 2 + Math.sin(t * 0.8) * 1.6;
      menuShip.rotation.y = 0.30 + Math.sin(t * 0.23) * 0.14;
      su.bank.rotation.x = 0.22 + Math.sin(t * 0.31) * 0.06;
      su.flames.forEach((f) => {
        const len = 7.5 + Math.sin(t * 9) * 1.2;
        f.scale.x = len;
        f.position.x = -25.4 - len / 2;
        f.material.opacity = 0.26;
      });
      su.glows.forEach((s, i) => {
        const sc = (i % 2 ? 5.5 : 13) + Math.sin(t * 3 + i) * 1.4;
        s.scale.set(sc, sc, 1);
        s.material.opacity = i % 2 ? 0.6 : 0.4;
      });
    }
    menuRocks.forEach((r, i) => { r.rotation.y += dt * 0.04 * (i % 2 ? -1 : 1); });
    renderFrame();
  }
  api.renderMenu = renderMenu;

  function showMenu() {
    S.mode = 'menu';
    worldGroup.visible = false;
    menuGroup.visible = true;
    partPoints.visible = false;
    ringPool.forEach((m) => (m.visible = false));
  }
  api.showMenu = showMenu;

  api.supported = true;
})();
