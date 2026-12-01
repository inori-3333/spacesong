# SPACESONG · 太空挽歌

玩法与数值保持原样，渲染层从 2D Canvas 矢量多边形重制为 **three.js 实时 3D**，并采用近距离第三人称追尾（TPS）视角。本轮重制把全部程序化模型拆成可独立迭代的外置模块，并重做了飞船造型、天空、光照与后期。

![标题画面](preview-title.png)
![游戏画面](preview-game.png)
![飞船模型](preview-ship.png)

## 肉鸽模式（新）

独立入口 **`rogue.html`**：3 个星区 × 每区 9 节点、交叉航道、约 30 分钟一局。
包含 QTE 打捞/改装/维修、10 个外挂模块、歼灭/驱离/逃跑三结局、抛货脱身与局外解锁。
旧的 3D 追尾玩法仍保留在 `index.html`。

![标题画面](preview-rogue-title.png)
![航道](preview-rogue-map.png)
![Boss 战](preview-rogue-combat.png)

船坞、QTE 与模块细节见 [rogue/README.md](rogue/README.md)；接口契约见 [rogue/CONTRACT.md](rogue/CONTRACT.md)。


## 运行

双击 `index.html` 即可（Chrome / Edge / Safari，需要 WebGL2 与硬件加速）。

肉鸽模式请打开 **`rogue.html`**（建议用下面的本地服务器方式，避免 `file://` 限制）。

如果浏览器限制了 `file://` 本地脚本，在目录中起一个本地服务器：

```bash
python3 -m http.server 8000
# 打开 http://localhost:8000
```

模型画廊（单独查看某个模型，带三角形 / draw call / FPS 统计）：

```bash
python3 -m http.server 8123
# http://localhost:8123/gallery.html?model=ship
# model = ship | asteroid | station | beacon | gate | wraith | derelict | shard | pickup
# 肉鸽模型：model=enemy&type=raider|drone|jelly|elite|boss；model=module&id=cargo|armor|emp|laser|engine|radiator|intimidate|refinery|drone|decoy
# 可选 &kind=fuel（pickup）、&yaw=0.9 &elev=0.26 &dist=1 &spin=0
```

## 文件

| 文件 | 作用 |
| --- | --- |
| `index.html` | 游戏流程、输入、战斗/补给逻辑、2D HUD、DOM 菜单 |
| `gl3d.js` | 渲染管线：追尾相机、光照、后期、粒子、模型装配与降级 |
| `models/ship.js` | 玩家飞船“深空远洋舰”（非战斗机形态） |
| `models/structures.js` | 空间站 / 信标 / 星门 |
| `models/debris.js` | 陨石 / 冰晶 / 残骸 / 拾取物 |
| `models/wraith.js` | 食声者（含触须、膜、口器动画） |
| `models/sky.js` | 天穹星云 / IBL 环境贴图 / 标题行星 |
| `models/README.md` | 模型模块契约、坐标约定、资源所有权与自检流程 |
| `gallery.html` | 模型画廊（旋转 / 固定机位 / 实时三角面统计） |
| `tools/shot.sh` · `tools/capture-all.sh` | 无头浏览器截图 / 全量验收截图 |
| `vendor/three.min.js` | three.js r149（MIT），本地加载，无需联网 |
| `preview-*.png` | 实际运行截图 |
| `preview-ambient.mp3` | 40 秒氛围音乐试听（离线渲染，不含引擎与音效） |

## 操作

- 鼠标左右移动转向：指针离中央准星越远，转向越快；回到中央即直飞。按住左键推进
- `A` / `D` 也能转向；`W` 推进 · `S` 反推 · `Space` 加力
- `E` 交互（开采 / 搜刮 / 点亮信标 / 对接）· `Q` 共振脉冲
- `Esc` / `M` 暂停 · 静音
- 触屏：按住拖动转向与推进（左右拖动改变航向），右下角 `E` / `Q`

目标：点亮 4 座信标，穿过星门。引擎噪音会吸引食声者；滑翔更安静。

截图 / 调试用 URL 参数：

- `index.html?autostart=1&seed=7&drive=1`：跳过标题自动开局并推进（`drive=boost` 加力），用于可复现截图
- `?hq=1`：锁定像素比，不触发动态分辨率降级
- `gallery.html?model=ship&spin=0&yaw=0.9`：固定机位的模型验收图

## 3D 实现要点

- **模型模块化**：`models/*.js` 通过 `window.SpacesongModels.<name>` 注册构建函数，`gl3d.js` 只负责装配、光照与逐帧驱动；模块缺失或抛错会自动回退到内置模型。坐标、userData 契约、资源所有权见 `models/README.md`。
- **飞船重制**：长 57.5 的远洋舰——钝头装甲艏 + 多层舰桥塔 + 货甲板/外挂吊舱/散热鳍 + 尾部三喷口引擎组；不再是三角翼战斗机。约 **86k 三角形 / 43 draw calls**，舰桥、货舱、舷窗、桅杆、引擎均有独立细节；静态件按材质合并，重复件走几何缓存与 InstancedMesh。
- **场景资产**：空间站 70.9k / 43、星门 82.4k / 60、信标 20.0k / 32、陨石 20.8k × 8 变体（每实例约 10 calls）、残骸 13.2k / 24、食声者 14.1k / 27、冰晶 0.9k、拾取物 1.8k。
- **天穹**：启动时一次性离屏生成星云与星点纹理，运行时全屏着色器做星云视差、银河带、三层星点与暗尘埃；额外的 equirect 环境贴图供 PBR 金属反射（暖色太阳核 + 青紫星云）。
- **光照**：暖色主光 + 冷色轮廓光 + 底部反光 + 近船点光；远处恒星有实体辉光与横向光晕，随航向入画。
- **后期**：HDR 半浮点 RT（4×MSAA）→ 亮度提取 → 双向高斯模糊（1/4 分辨率）→ 7 tap 宽银幕拉丝合成 → ACES 色调映射 → 冷暗部/暖高光分级 → 径向色差、高速径向拉伸、暗角与胶片颗粒。
- **追尾相机**：镜头在船后上方（距离 114 / 高度 44 / FOV 55°），转向时相机略滞后并侧倾；速度越快镜头拉得越远、FOV 略微张开，加力时进一步后拉。相机被陨石或空间站挡住时沿视线拉近，避免穿进岩体。
- **速度感**：900 点空间尘埃围绕相机平铺 + 3 个喷口锚点驱动的引擎尾迹粒子（按帧航迹补间，避免串珠），加力时转紫。
- **动态分辨率**：帧时间持续超过约 33ms 时自动降低像素比，恢复后缓慢升回；`?hq=1` 可锁定。
- **兼容原玩法**：物理、碰撞、触发范围仍在 2D 平面（three 的 XZ 平面）计算；鼠标只控制转向速率，HUD / 小地图 / 战争迷雾保持 2D。
- **可重启**：每次开局重建世界并释放上一局的 GPU 资源。

> 需要 WebGL2；若浏览器不支持，会显示提示而不是进入空白游戏。
