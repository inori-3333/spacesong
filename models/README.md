# 外置 3D 模型模块 · 契约与美术方向

`gl3d.js` 负责渲染管线、光照、后期与游戏状态同步。**模型本身**允许由 `models/*.js` 覆盖：

- `models/ship.js` → 玩家飞船（**宇宙飞船**，不是战斗机）
- `models/structures.js` → 空间站 / 信标 / 星门
- `models/debris.js` → 陨石 / 冰晶 / 残骸 / 拾取物
- `models/wraith.js` → 食声者与触须
- `models/sky.js` → 天穹着色器 + IBL 环境贴图 + 菜单行星

每个文件只能改自己；**不要修改 `gl3d.js`、`index.html`、`gallery.html`**。如果内置模型有问题，不要回退删除，报告给 lead。

## 加载方式

`index.html` / `gallery.html` 在 `gl3d.js` 之后依次加载这些文件。文件里向全局注册：

```js
window.SpacesongModels = window.SpacesongModels || {};
window.SpacesongModels.ship = function (kit, opts) { /* -> THREE.Group */ };
```

模块缺失 / 抛异常时，`gl3d.js` 会自动回退到旧内置模型并在控制台打印错误，所以随时可以安全保存中间版本。

## kit（由 gl3d.js 传入）

```js
kit = {
  T, COL, V, MAT, TEX,              // three.js、色板、共享材质、共享贴图
  box(w,h,d,mat),                    // 共享 BoxGeometry 的 Mesh
  chamfer(w,h,d,mat,r),              // 倒角方块 Mesh（硬表面主力，强烈推荐）
  chamferBoxGeo(w,h,d,r),            // 倒角方块几何（可重复使用）
  addBeam(parent,x1,z1,x2,z2,y,w,mat),// 地面平面上的细条/面板线
  makeGlowSprite(color,scale,opacity),// 加法混合辉光 sprite
  cached(key, makeFn),               // 几何缓存（同 key 只建一次）
  loftHull(profiles, radial),        // 沿 X 轴的椭圆截面放样，用于船体
  seeded(seed), clamp, lerp, wrapAngle, noise3, fbm3,
  makeCanvas(w,h), canvasTexture(canvas,srgb,repeat), glowTexture(),
  roundedRectShape(w,h,r), emissiveMat(color,intensity,opts),
  renderer, scene, camera, shipLight, stationLight,
  time(),                            // 当前动画时间
}
```

`MAT` 里可直接复用的材质：`hull, hullLight, hullDark, hullPale, hullGun, hullCarbon, hullBone,
steel, copper, ceramic, glass, wing, accent, shipAccent, accentViolet, cyanLight, amberLight,
roseLight, windowWarm, windowCool, windowDeep, navRed, navGreen, navWhite, rock, ore, ice, solar`。

**资源所有权**：每个实例独有的材质/几何必须设 `mat.userData.owned = true` / `geo.userData.owned = true`，
否则重开一局会泄漏（`clearWorld` 只 dispose 带 owned 的）。共享 `cached()` 几何与 `MAT` 材质**不要**设 owned。

## 坐标与朝向约定（必须遵守）

- 游戏世界 `(x,y)` → three `(x, 0, y)`。所有模型站在 **y=0 平面**上，向上为 **+Y**。
- 飞行方向是 **+X**；飞船机头朝 +X，尾部朝 -X。
- 尺度（单位≈米，游戏里飞船长度约 50）：
  - 飞船总长 **46–58**，宽 20–30，高 12–20；相机在船后上方 132 处，主要看到 **顶部与尾部**。
  - 陨石半径 18–110；空间站环半径约 60–100；信标高约 80；星门半径约 150。
- 性能预算：单个模型 20k–90k 三角形、< 220 draw calls 为宜。细节用 `InstancedMesh` 或共享几何。

## 各模型 userData 契约（渲染层每帧读取，字段必须存在）

### ship(kit, opts) → Group
```js
group.userData.ship = {
  bank,        // Group：所有船体挂在它下面，用于横滚/俯仰
  flames,      // Array<Mesh>：主引擎焰，每帧改 scale.x / position.x / material.opacity/color
  glows,       // Array<Sprite>：引擎辉光，每帧改 scale / material.opacity/color
  accentMat,   // 共享自发光材质：受伤时会改成红色，请把船身装饰灯都用它
  glowCore,    // 可选 Sprite：整体氛围光
  canopy,      // 可选
};
return group; // 外层 Group 由渲染层定位/旋转，不要自己动 position
```
引擎焰约定：焰锥体沿 **-X** 方向伸出，几何 `ConeGeometry` 旋转后长度沿 X；`flames[i].position.x` 与
`scale.x` 由外层每帧写成 `-25.4 - len/2` 与 `len`，所以**尾喷口中心请放在 x ≈ -25**。

### asteroid(kit, a, index) → Group
`a = { r, rot, ore }`；整个 Group 会被 `scale = a.r*1.02`，所以**几何半径按 1 建**。
```js
group.userData.ast = { crystals /* Array<Mesh>，前 a.ore 个可见 */, tiltX, tiltZ };
```
需要共享几何缓存（8 个变体即可），四元数/位置自定。`mesh` 字段可选。

### station(kit, s) → Group
```js
group.userData.station = { ringG /* 会自转的 Group */, mastTip /* 闪烁航标 Mesh */, glow /* 氛围 Sprite */ };
```
`glow` 会被改 opacity，`mastTip.material` 会被替换成 `MAT.roseLight` / `MAT.hullDark`（尺寸建议 ≤3）。

### beacon(kit, b, index) → Group
`b = { phase }`；整个 Group 会被 `scale = 1.45`，所以**按高度 ~55 建模**即可。
```js
group.userData.beacon = {
  crystalMat,  // MeshStandardMaterial：亮起时改 emissive/emissiveIntensity
  coreMat,     // 加法混合材质：亮起时改 opacity
  beamMat,     // ShaderMaterial：必须有 uniforms.uOpacity
  glow,        // Sprite
  cage,        // Array<Object3D>：每帧改 rotation.z
  lit, pulse,
};
```

### gate(kit, gt) → Group
`gt = { rot, open }`；环半径约 150，中心 y=0。
```js
group.userData.gate = {
  ringMat,    // 环体材质：改 emissive
  teethMat,   // 齿状灯材质：改 color/opacity
  portalMat,  // ShaderMaterial：uniforms.uTime / uOpen
  portal, glow, light /* PointLight */, rings /* Array 自转 */, teeth /* Group */,
  uOpen, open,
};
```

### wraith(kit, w) → Group
`w = { phase }`；几何半径约 14，中心略高于 9（外层会定位）。
```js
group.userData.wraith = {
  mat,      // ShaderMaterial：uniforms.uTime/uAggro
  glow,     // Sprite
  stun,     // Object3D：眩晕时 visible = true
  stunMat,  // 眩晕环材质：改 opacity
  update,   // 可选 function(node, w, time)：自己绘制触须
};
```
若不实现 `update`，需保留内置字段：`tgeo, tpos, tcol, STRANDS, SEGS`（双三角带触须）。

### derelict(kit, d) → Group
`d = { rot, phase, looted }`；长度约 42。
```js
group.userData.derelict = { hazardMat /* 改 color */, glow /* Sprite */ };
```

### shard(kit, s) → Group
`s = { phase }`；冰晶簇，半径约 15。外层会浮动与自转，无需 userData。

### pickup(kit, it) → Group
`it = { kind: 'ore'|'fuel'|'o2', spin, life }`；直径约 10–14。
```js
group.userData.pickup = { glow /* Sprite */, spin };
```

### sky(kit) → { material, env? }
在 `buildEnvironment()` 里调用一次，返回值缓存。
- `material`：必须能直接当全屏背景 ShaderMaterial 用，uniforms **至少**包含
  `uTime, uCam (Vector2), uYaw (float), uAspect (float), uBg (float)`。全屏 quad 会传入 `vUv`。
- `env`：可选 equirectangular 贴图（`T.CanvasTexture`），用于 PBR 反射/IBL；不给就用旧的环境贴图。
- 背景整体亮度受 `uBg` 控制（游戏=1，gallery≈0.28），请把最终颜色乘上它。

### planet(kit) → { mesh, material?, update? }
菜单行星，位于 `(-980,-620,-2100)`，半径 620，请自行包含大气/云/环。
`update(t)` 每帧调用；`material` 可选（若提供且含 `uniforms.uTime` 会被更新）。

## 美术方向（重要）

整体气质：**深空工业挽歌**——巨大、沉默、带着使用痕迹的机器，冷色环境里少量暖色人工光。
不要塑料玩具感，不要霓虹赛博朋克堆砌。

- **形式**：大体块先立住剪影，再叠层级（主装甲 → 次装甲 → 机械层 → 管线/天线）。
  每个面转折都要有倒角或镶边；避免裸露的单薄 Box。
- **表面**：用 `MAT.hullPale / hullGun / hullCarbon / copper / ceramic` 做材质对比；
  大面积深色 + 少量亮色装甲；窗光成组出现（暖白/冷青），间距有节奏。
- **细节**：面板缝、检修口、散热鳍、管线、天线、航行灯、编号涂装。近距离相机主要看**顶面与尾部**，
  所以顶部细节密度要高于腹部。
- **光照**：材质偏 PBR 金属/清漆，环境反射很强；高光要锐利、暗部不要死黑。
  自发光强度控制在 1.5–4，靠 Bloom 出光晕。
- **配色**：船体冷灰蓝 + 骨白装甲 + 铜色管线；引擎青蓝；警示橙/红作点缀。与现有 HUD 色板一致。

## 自检流程（必须做）

```bash
# 本地服务器只需起一次
cd /Users/inori333/code_/spacesong && python3 -m http.server 8123 &

# 单独看模型（yaw/elev/dist/spin 可选；kind 用于 pickup）
tools/shot.sh <你的 session 名> "http://127.0.0.1:8123/gallery.html?model=ship&yaw=0.9&spin=0" /tmp/<名字>.png 4

# 看游戏内效果
tools/shot.sh <你的 session 名> "http://127.0.0.1:8123/index.html?autostart=1&seed=7" /tmp/<名字>-game.png 6
```
每个 session 名互不相同（如 `ship`、`struct`、`debris`、`wraith`、`sky`）。
截图里如果模型是旧的/黑的/报错，检查 `/tmp` 截图与 `gallery.html` 左下角的红色错误信息，
用 `playwright-cli -s=<session> eval "window.__ssErrors"` 读取错误。

最后交付前至少给出：**3/4 视角、尾部视角、游戏内追尾视角**三张自检截图，并确认三角形数与 draw calls 在预算内。
