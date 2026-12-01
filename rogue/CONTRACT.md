# SPACESONG ROGUE · 实现契约

本文件是肉鸽模式的唯一接口约定。所有并行开发以本文件为准；不要改别人的文件。

## 目标

一局 30 分钟：3 个星区 × 9 个节点（含 Boss），3 条纵向路线交叉，玩家逐行选路。
节点类型：战斗 / 采集 / 休息 / 商店 / 事件 / 精英 / Boss。
核心是 **成长与构筑**：模块改变飞船能力、外观和战斗结局；局外解锁横向变多。

## 文件所有权

| 文件 | 负责人 | 说明 |
| --- | --- | --- |
| `rogue/CONTRACT.md` | lead | 本文件 |
| `rogue/util.js` | lead | 数学 / RNG / DOM 小工具 |
| `rogue/main.js` | lead | 启动、主循环、输入、模式状态机、集成 |
| `rogue/map.js` | lead | 地图生成与路由 |
| `rogue/world.js` | lead | 每个节点的世界生成 |
| `rogue/hud.js` | lead | 2D Canvas HUD |
| `rogue/ui.js` | lead | DOM 界面（标题/船坞/地图/奖励/商店/休息/事件/结算） |
| `rogue/qte.js` | **qte agent** | QTE 状态机与绘制 |
| `rogue/modules.js` | **modules agent** | 模块数据、属性计算、安装 |
| `rogue/meta.js` | **modules agent** | 局外成长、船体、解锁、存档 |
| `rogue/combat.js` | **combat agent** | 敌人、AI、弹道、三种结局 |
| `models/enemies.js` | **models agent** | 敌机 3D 模型 |
| `models/modules.js` | **models agent** | 模块 3D 模型 |
| `rogue.html` / `rogue.css` | lead | 入口与样式 |
| `gl3d.js` | lead | 只加敌机/模块钩子，不改旧玩法 |

禁止修改 `index.html`、`models/ship.js`、`models/structures.js`、`models/debris.js`、`models/wraith.js`、`models/sky.js`。

## 全局命名空间

```js
window.Rogue = window.Rogue || {};
Rogue.util, Rogue.QTE, Rogue.Modules, Rogue.Meta,
Rogue.Combat, Rogue.Map, Rogue.World, Rogue.HUD, Rogue.UI
```

所有脚本按顺序加载：three → gl3d → models/* → rogue/util → rogue/qte → rogue/modules → rogue/meta → rogue/combat → rogue/map → rogue/world → rogue/hud → rogue/ui → rogue/main。

## run 数据模型

```js
run = {
  seed: number,
  meta: MetaState,
  zone: 0..2,
  row: 0..8,
  map: MapState,            // Rogue.Map.generate(seed)
  node: Node|null,          // 当前节点
  path: [Node],
  player: {
    x, y, vx, vy, angle, yawRate,
    thrusting, boosting,
    hull, hullMax, fuel, fuelMax,
  },
  ship: ShipStats,          // Rogue.Modules.compute(run)
  heat: 0..heatMax,
  ore: number,              // 货物，占 cargoCap，可在商店换 scrap
  scrap: number,            // 货币
  data: number,             // 本局获得的局外货币
  modules: [moduleId],      // 已安装
  inventory: [moduleId],    // 未安装
  enemies: [],
  projectiles: [],
  nodeState: {
    objective: 'kill'|'gather'|'dock'|'boss',
    progress: 0,
    total: 0,
    exitOpen: false,
    combat: 'fighting'|'cleared'|'driven'|'fled'|null,
    gathered: 0,
    qteTargets: [],
  },
  stats: { kills, driven, fled, mined, nodes, time, damage },
  g: null,                  // 当前渲染世界
}
```

`run.player` 同时作为 `g.player` 传给渲染器。

## 共享工具 `Rogue.util`

```js
TAU, clamp(v,a,b), lerp(a,b,t), dist(x1,y1,x2,y2), wrapAngle(a)
mulberry32(seed) -> rnd()
pick(rnd, arr), weighted(rnd, [{v,w}]), shuffle(rnd, arr)
fmtTime(sec), fmtInt(n)
el(tag, cls, text) -> HTMLElement
clear(node)
```

## 地图 `Rogue.Map`

```js
Rogue.Map.generate(seed) -> MapState
MapState = { zones: [Zone], nodes: {id: Node} }
Zone = { index, rows: [ [Node,...] x9 ] }   // row 8 是 Boss
Node = {
  id, zone, row, col (0..2), type,
  next: [Node], prev: [Node],
  seed, visited: false,
  name, icon
}
```

规则：

- 每区 9 行；第 0 行 2 个入口（战斗/采集），第 8 行 1 个 Boss，其余每行 2–3 个节点。
- 相邻行之间按列差 ≤ 1 连边，必须有交叉/汇合；每个节点至少 1 条出边和 1 条入边。
- 每区至少：2 战斗、2 采集、1 休息、1 商店、1 精英、1 事件。
- `Rogue.Map.entry(run)` 返回当前区第 0 行可选节点。
- `Rogue.Map.choices(run)` 返回当前节点 `next`；若 `run.node` 为空则返回第 0 行。
- `Rogue.Map.enter(run, node)` 设置 `run.node`、`run.row`、`node.visited=true`，push 到 `run.path`。
- `Rogue.Map.nextZone(run)` 进入下一区，重置 row/node。
- `Rogue.Map.isBoss(node)`。

节点名/图标：

| type | 名称 | 图标 |
| --- | --- | --- |
| combat | 遭遇 | ⚔ |
| gather | 打捞 | ◈ |
| rest | 休整 | ✚ |
| shop | 交易 | ¤ |
| event | 信号 | ? |
| elite | 精英 | ✦ |
| boss | 旗舰 | ☠ |

## 世界 `Rogue.World`

```js
Rogue.World.build(run, node, rnd) -> g
```

返回一个渲染器兼容对象：

```js
g = {
  mode: 'playing', t: 0, arena: 2600,
  player: run.player,
  ast: [], stations: [], beacons: [], shards: [],
  gate: { x, y, r: 152, open: false, rot, phase, prog: 0 },
  derelicts: [], pickups: [], parts: [], rings: [],
  enemies: run.enemies, projectiles: run.projectiles,
  node, nodeType: node.type,
  exit: g.gate,
}
```

布局基线（世界 2600×2600）：

- 玩家出生 (1300, 2180)，朝向 -π/2。
- 出口星门 (1300, 360)，半径 152。
- 战斗：2–4 个敌人分布在 (900–1700, 900–1500)。
- 采集：4–6 块陨石 + 1 具残骸，中心区域；无敌人。
- 休息/商店：空间站 (1300, 980)。
- 事件：残骸 (1300, 1000)。
- 精英：1 精英 + 2 随从。
- Boss：Boss (1300, 880) + 2 随从。
- 所有节点都放 3–5 个冰晶（燃料）和 8–14 块陨石做掩体，避开出生点和星门。

`Rogue.World.build` 必须调用 `Rogue.Combat.populate(run, g, node, rnd)` 生成敌人。
节点完成时主循环把 `g.gate.open = true`。

## QTE `Rogue.QTE`

```js
Rogue.QTE.start(spec)
Rogue.QTE.active() -> boolean
Rogue.QTE.update(dt)
Rogue.QTE.key(code) -> boolean   // true 表示消费了这次按键
Rogue.QTE.click() -> boolean
Rogue.QTE.cancel()
Rogue.QTE.draw(ctx, w, h)
```

spec：

```js
{
  type: 'timing' | 'hold' | 'rhythm',
  title: '矿石谐振',
  subtitle: '在环进入亮区时按下',
  beats: 3,                 // timing/rhythm
  difficulty: 1,            // 0.8 简单 .. 1.4 难
  x, y,                     // 屏幕坐标；省略则居中
  onDone(result), onCancel(),
}
```

result：`{ quality: 0..1, perfects, goods, misses, canceled }`。

要求：

- `timing`：收缩环 + 判定区；`Space` 或点击。perfect 窗口约 70ms，good 约 180ms。
- `hold`：按住 `E`，张力条来回；在绿区松手。松太晚崩断，太早乏力。
- `rhythm`：3 个提示键（`A`/`D`/`Space`）依次出现；按对加 quality，按错记 miss。
- 绘制风格：冷青/琥珀，环形，等宽小字；不依赖 DOM。
- 失败只影响 quality，不直接判死；`QTE.key` 必须只消费属于自己的键。

## 模块 `Rogue.Modules`

```js
Rogue.Modules.DEFS        // id -> def
Rogue.Modules.get(id) -> def
Rogue.Modules.list() -> [def]
Rogue.Modules.compute(run) -> ShipStats
Rogue.Modules.apply(run)  // 重算并同步 player.hullMax/fuelMax，限制当前值
Rogue.Modules.canInstall(run, id) -> { ok, reason }
Rogue.Modules.install(run, id) -> { ok, reason }
Rogue.Modules.uninstall(run, id) -> { ok, reason }
Rogue.Modules.choices(run, rnd, n, kind) -> [id]
Rogue.Modules.sellPrice(def) -> number
```

模块定义：

```js
{
  id, name, slot: 'utility'|'weapon'|'engine'|'hull',
  rarity: 'common'|'rare'|'epic',
  desc, mass, power, heat, threat, price, unlockCost,
  effects: { hullMax, fuelMax, cargoCap, thrust, heatMax, heatCool,
             powerCap, weaponDmg, mining, breakPower, empCd,
             repair, scan, threat, evasion },
  tags: ['cargo'|'driveoff'|'weapon'|'engine'|'defense'|'utility'],
  mesh: 'cargo'|'armor'|'emp'|'laser'|'engine'|'radiator'|'intimidate'|'refinery'|'drone'|'decoy'
}
```

ShipStats：

```js
{
  hullMax, fuelMax, cargoCap, thrust, turnMax, heatMax, heatCool,
  powerCap, powerDraw, mass, threat,
  hasEMP, breakPower, empCd,
  weaponDmg, weaponRange, weaponHeat,
  mining, repair, scan, evasion,
  slotsUsed, slotsMax,
}
```

基线（拖船）：hull 120 / fuel 100 / cargo 4 / thrust 225 / turnMax 2.7 / heatMax 100 /
heatCool 6 / powerCap 6 / mass 40 / weaponDmg 14 / weaponRange 480 / weaponHeat 12 / slotsMax 6。

安装规则：

- `slotsUsed >= slotsMax` 拒绝。
- `powerDraw + def.power > powerCap` 拒绝。
- 同 id 只能装一个（可重复的模块用 `stackable`，本版不做）。
- 质量影响 thrust：`thrust *= 1 - clamp((mass - 40) / 140, 0, 0.45)`。
- 安装/卸载后 `apply(run)`。

模块池（至少实现这些）：

| id | 名称 | 效果 | 价格 | 稀有 |
| --- | --- | --- | --- | --- |
| cargo | 货舱扩容 | cargo +4，mass +8 | 26 | common |
| armor | 装甲板 | hull +35，mass +14，threat +2 | 32 | common |
| emp | EMP 发射器 | 解锁驱离；break 45，cd 8，power 2 | 40 | common |
| laser | 激光增效 | weaponDmg +10，mining +0.35，heat +8 | 34 | common |
| engine | 推进器 | thrust +45，fuel +10，power 2 | 30 | common |
| radiator | 散热阵列 | heatMax +50，heatCool +8 | 28 | common |
| intimidate | 威慑阵列 | threat +6，power 1 | 44 | rare |
| refinery | 精炼炉 | 休息节点可 2 ore -> 25 fuel；power 2 | 38 | rare |
| drone | 维修无人机 | 每个休息节点自动修 15；power 1 | 36 | rare |
| decoy | 诱饵浮标 | evasion +1，逃跑时可用 | 30 | common |

## 战斗 `Rogue.Combat`

```js
Rogue.Combat.populate(run, g, node, rnd)
Rogue.Combat.update(run, g, dt, input)
Rogue.Combat.fire(run, g, input)
Rogue.Combat.tryEMP(run, g)
Rogue.Combat.hail(run, g)             // H 警告；threat >= enemy.courage 时驱离
Rogue.Combat.fleeCheck(run, g, dt)    // 在星门按住 E 2s 逃跑
Rogue.Combat.outcome(run) -> 'fighting'|'cleared'|'driven'|'fled'
Rogue.Combat.drawUI(ctx, run, g)      // 敌人血条/士气条/弹道/警告
Rogue.Combat.ENEMIES                  // id -> def
Rogue.Combat.addProjectile(...)
```

敌机对象：

```js
{
  id, type, kind: 'rival'|'monster'|'auto'|'boss',
  x, y, vx, vy, angle, r,
  hp, maxHp, morale, maxMorale,
  speed, damage, fireCd, state: 'fight'|'flee'|'down',
  driveable, courage, name, mesh,
  dead: false, fled: false, hover
}
```

规则：

- **歼灭**：hp <= 0；奖励全额（废料 + 模块三选一）。
- **驱离**：morale <= 0；只对 `driveable` 敌人有效；怪物 morale 0 且不可驱离；Boss 可驱离但 morale 很高。
  - EMP：范围 500，break = ship.breakPower，cd = ship.empCd，消耗 8 燃料。
  - 警告（H）：若 `ship.threat >= enemy.courage`，morale -50；否则 morale +10 并激怒。
  - 没有 EMP 且 threat 不够时，HUD 显示“无驱离手段”。
- **逃跑**：玩家飞到星门 160 内按住 E 2 秒；期间可抛货加速。逃跑无奖励。
- 敌人攻击：弹道 `{x,y,vx,vy,life,dmg,owner}`；玩家碰撞半径 16。
- 敌人 AI：
  - rival：围绕玩家 350–500 游走，1.2s 一发，morale 低时后撤。
  - auto：围绕 250，0.8s 连发；EMP 会瘫痪 3s。
  - monster：缓慢逼近，接触伤害，免疫驱离。
  - boss：两阶段，血量 50% 时加速/召唤。
- 玩家开火：前向锥形，range 480，dps = weaponDmg，heat +weaponHeat/s；过热 3 秒不能开火/采矿。
- 伤害数字/火花用 `run.g.parts` 或 HUD，不强制。

## 局外成长 `Rogue.Meta`

```js
Rogue.Meta.load() -> meta
Rogue.Meta.save(meta)
Rogue.Meta.defaults() -> meta
Rogue.Meta.HULLS -> [hullDef]
Rogue.Meta.PERKS -> [perkDef]
Rogue.Meta.makeRun(meta, opts) -> run   // opts: {hullId, moduleId, perkId, seed}
Rogue.Meta.unlock(meta, kind, id) -> bool
Rogue.Meta.recordRun(meta, run, result) // result: 'won'|'lost'
```

meta：

```js
{
  version: 1,
  data: 0,
  unlocked: { modules: ['cargo','laser',...], hulls: ['tug'], perks: [] },
  runs: 0, wins: 0, best: 0,
  lastHull: 'tug', lastModule: 'cargo', lastPerk: null
}
```

船体：

| id | 名称 | 特点 | 槽位 | 解锁 |
| --- | --- | --- | --- | --- |
| tug | 拖船 | 均衡 | 6 | 初始 |
| courier | 快船 | thrust +40，hull -20，cargo -1 | 4 | 100 data |
| hauler | 货船 | cargo +4，hull +20，thrust -30 | 8 | 140 data |

专长（至少 2 个）：

| id | 名称 | 效果 |
| --- | --- | --- |
| salvager | 打捞专家 | 采集 quality +0.1，ore +1 |
| engineer | 工程师 | 维修 +50%，安装 QTE 判定区 +20% |

`makeRun` 负责初始 player/modules/stats；`main` 再补 `map`、`zone`、`node`。

## HUD `Rogue.HUD`

`Rogue.HUD.draw(ctx, run, g, view)`；`Rogue.HUD.toast(text, color)`。

必须画：船体/燃料/热量条、货舱/废料/数据、区域/节点、雷达、准星、
敌人血条+士气条、QTE 提示、交互提示、模块槽、警报（无驱离手段/过热/可撤离）。

## UI `Rogue.UI`

DOM 界面，全部用 `rogue.css` 的类；`Rogue.UI` 负责显示/隐藏：

```js
Rogue.UI.init(handlers)
Rogue.UI.showTitle(meta)
Rogue.UI.showShipyard(meta, onLaunch)
Rogue.UI.showMap(run, choices, onPick)
Rogue.UI.showReward(run, cards, onPick)
Rogue.UI.showShop(run, onLeave)
Rogue.UI.showRest(run, onLeave)
Rogue.UI.showEvent(run, event, onChoice)
Rogue.UI.showEnd(run, result, onReturn)
Rogue.UI.hide()
Rogue.UI.toast(text)
```

## 渲染钩子（gl3d.js，lead 负责）

- `syncGame` 增加 `syncEnemies(g,t,dt)` 与 `syncShipModules(p)`。
- 敌机模型：`window.SpacesongModels.enemy(kit, e)`；返回 Group，+X 朝前，中心在原点。
  `group.userData.enemy = { type, core?, glow?, update?(node,e,time) }`。
- 模块模型：`window.SpacesongModels.module(kit, def)`；返回 Group，+X 朝前，中心在原点，尺寸约 6–10。
- 模块挂在 `shipNode.userData.ship.bank` 的硬点上；`p.modules` 是 module id 数组。
- 模型缺失时渲染层回退到几何体，不允许报错中断。

## 验收

1. `rogue.html` 能开局，3 区地图每区 9 行、3 列交叉。
2. 战斗节点能歼灭/驱离/逃跑；没有 EMP/威慑时无法驱离。
3. 采集/安装/维修各有 QTE，且输入不只是 Space。
4. 至少 8 个模块可装，装上后 HUD 数值与 3D 外观都变化。
5. 抛货能减质量并增加速度。
6. 局外 data 能解锁船体/模块，重开后保留。
7. 60fps 优先；模型/模块的独有材质几何必须标 `owned`。
