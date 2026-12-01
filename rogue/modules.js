/* SPACESONG ROGUE — 模块数据、飞船属性计算、安装规则
 *
 * 暴露 window.Rogue.Modules：
 *   DEFS, get(id), list(), compute(run), apply(run),
 *   canInstall(run,id), install(run,id), uninstall(run,id),
 *   choices(run,rnd,n,kind), sellPrice(def)
 *
 * 纯浏览器脚本（无 import/export）；Node 下通过 module.exports 暴露同一个对象。
 * 不在顶层引用 document；window 仅通过 typeof 守卫访问。
 */
(function () {
  'use strict';

  const G = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis) || {};
  const R = (G.Rogue = G.Rogue || {});

  /* ------------------------------------------------------------------ *
   * 基线（拖船）
   * ------------------------------------------------------------------ */
  const BASE = {
    hullMax: 120,
    fuelMax: 100,
    cargoCap: 4,
    thrust: 225,
    turnMax: 2.7,
    heatMax: 100,
    heatCool: 6,
    powerCap: 6,
    mass: 40,
    weaponDmg: 14,
    weaponRange: 480,
    weaponHeat: 12,
    mining: 1, // 采矿产出倍率（1 = 无加成）
    repair: 0, // 每个休息节点的维修量（维修无人机）
    scan: 0,
    evasion: 0,
    threat: 0,
    slotsMax: 6,
  };

  const MASS_REF = 40;
  const MASS_SPAN = 140;
  const MASS_PENALTY_CAP = 0.45;

  const ORDER = ['cargo', 'armor', 'emp', 'laser', 'engine', 'radiator', 'intimidate', 'refinery', 'drone', 'decoy'];

  /* ------------------------------------------------------------------ *
   * 模块定义
   *
   * 契约表里的数值全部落在这里：
   *   cargo      cargo +4, mass +8,             26, common
   *   armor      hull +30, mass +14, threat +2, 32, common
   *   emp        break 45, cd 8, power 2,       40, common
   *   laser      weaponDmg +10, mining +0.35,
   *              heat +8 (-> weaponHeat),       34, common
   *   engine     thrust +45, fuel +10, power 2, 30, common
   *   radiator   heatMax +50, heatCool +8,      28, common
   *   intimidate threat +6, power 1,            44, rare
   *   refinery   休息 2 ore -> 25 fuel, power 2, 38, rare
   *   drone      休息维修 15, power 1,           36, rare
   *   decoy      evasion +1,                    30, common
   *
   * mass/power/heat/threat 是“平衡后”的模块自身负载：
   *  - heat 只有武器类模块有（会加到 weaponHeat，即持续射击发热）。
   *  - threat 是模块的威慑信号，compute 时求和（武器/装甲/威慑阵列）。
   * ------------------------------------------------------------------ */
  const DEFS = {
    cargo: {
      id: 'cargo',
      name: '货舱扩容',
      slot: 'utility',
      rarity: 'common',
      desc: '货舱容量 +4，代价是质量 +8（推力略降）。',
      mass: 8,
      power: 0,
      heat: 0,
      threat: 0,
      price: 26,
      unlockCost: 20,
      effects: { cargoCap: 4 },
      tags: ['cargo'],
      mesh: 'cargo',
    },
    armor: {
      id: 'armor',
      name: '装甲板',
      slot: 'hull',
      rarity: 'common',
      desc: '船体上限 +35，威胁 +2；质量 +14，会拖慢推力。',
      mass: 14,
      power: 0,
      heat: 0,
      threat: 2,
      price: 32,
      unlockCost: 24,
      effects: { hullMax: 35 },
      tags: ['defense'],
      mesh: 'armor',
    },
    emp: {
      id: 'emp',
      name: 'EMP 发射器',
      slot: 'weapon',
      rarity: 'common',
      desc: '解锁驱离手段：范围 500，破防 45，冷却 8 秒，每次消耗 8 燃料。',
      mass: 6,
      power: 2,
      heat: 0,
      threat: 1,
      price: 40,
      unlockCost: 45,
      effects: { breakPower: 45, empCd: 8 },
      tags: ['driveoff', 'weapon'],
      mesh: 'emp',
    },
    laser: {
      id: 'laser',
      name: '激光增效',
      slot: 'weapon',
      rarity: 'common',
      desc: '武器伤害 +10，采矿效率 +0.35；持续射击发热 +8。',
      mass: 5,
      power: 1,
      heat: 8,
      threat: 1,
      price: 34,
      unlockCost: 26,
      effects: { weaponDmg: 10, mining: 0.35 },
      tags: ['weapon'],
      mesh: 'laser',
    },
    engine: {
      id: 'engine',
      name: '推进器',
      slot: 'engine',
      rarity: 'common',
      desc: '推力 +45，燃料上限 +10；耗电 2。',
      mass: 6,
      power: 2,
      heat: 0,
      threat: 0,
      price: 30,
      unlockCost: 22,
      effects: { thrust: 45, fuelMax: 10 },
      tags: ['engine'],
      mesh: 'engine',
    },
    radiator: {
      id: 'radiator',
      name: '散热阵列',
      slot: 'hull',
      rarity: 'common',
      desc: '热量上限 +50，散热速度 +8。',
      mass: 6,
      power: 0,
      heat: 0,
      threat: 0,
      price: 28,
      unlockCost: 24,
      effects: { heatMax: 50, heatCool: 8 },
      tags: ['defense'],
      mesh: 'radiator',
    },
    intimidate: {
      id: 'intimidate',
      name: '威慑阵列',
      slot: 'utility',
      rarity: 'rare',
      desc: '威胁 +6，耗电 1；配合警告（H）可驱离更强硬的对手。',
      mass: 4,
      power: 1,
      heat: 0,
      threat: 6,
      price: 44,
      unlockCost: 60,
      effects: {},
      tags: ['driveoff', 'utility'],
      mesh: 'intimidate',
    },
    refinery: {
      id: 'refinery',
      name: '精炼炉',
      slot: 'utility',
      rarity: 'rare',
      desc: '休息节点可把 2 矿石精炼成 25 燃料；耗电 2。',
      mass: 9,
      power: 2,
      heat: 0,
      threat: 0,
      price: 38,
      unlockCost: 50,
      effects: {},
      rest: { ore: 2, fuel: 25 },
      tags: ['utility'],
      mesh: 'refinery',
    },
    drone: {
      id: 'drone',
      name: '维修无人机',
      slot: 'utility',
      rarity: 'rare',
      desc: '每个休息节点自动修复 15 船体；耗电 1。',
      mass: 5,
      power: 1,
      heat: 0,
      threat: 0,
      price: 36,
      unlockCost: 48,
      effects: { repair: 15 },
      tags: ['utility'],
      mesh: 'drone',
    },
    decoy: {
      id: 'decoy',
      name: '诱饵浮标',
      slot: 'utility',
      rarity: 'common',
      desc: '闪避 +1；被追击时可在星门附近抛出来争取逃跑时间。',
      mass: 3,
      power: 0,
      heat: 0,
      threat: 0,
      price: 30,
      unlockCost: 26,
      effects: { evasion: 1 },
      tags: ['driveoff', 'utility'],
      mesh: 'decoy',
    },
  };

  /* 稀有度权重（choices 的基础权重） */
  const RARITY_WEIGHT = { common: 10, rare: 4, epic: 1 };

  /* kind 偏置：combat 偏武器/引擎，elite 偏稀有，shop 不偏科 */
  const KIND_BIAS = {
    combat: {
      rarity: { common: 1, rare: 1.15, epic: 1.3 },
      tag: { weapon: 2.5, engine: 1.8, driveoff: 1.4 },
    },
    elite: {
      rarity: { common: 0.45, rare: 3, epic: 4.5 },
      tag: { weapon: 1.3, defense: 1.1 },
    },
    boss: {
      rarity: { common: 0.4, rare: 2.6, epic: 5 },
      tag: { weapon: 1.4, defense: 1.15 },
    },
    shop: {
      rarity: { common: 1, rare: 1, epic: 1 },
      tag: {},
    },
  };

  /* ------------------------------------------------------------------ *
   * 小工具
   * ------------------------------------------------------------------ */
  function n(v) {
    return typeof v === 'number' && isFinite(v) ? v : 0;
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function r2(v) {
    return Math.round(v * 100) / 100;
  }

  function get(id) {
    return Object.prototype.hasOwnProperty.call(DEFS, id) ? DEFS[id] : null;
  }

  function list() {
    const out = [];
    for (let i = 0; i < ORDER.length; i++) out.push(DEFS[ORDER[i]]);
    return out;
  }

  /* ------------------------------------------------------------------ *
   * compute(run) -> ShipStats
   *
   * run.hullMods 由 Meta.makeRun 写入（船体差异，绝对槽位 + 增量属性）。
   * run.perkMods 由 Meta.makeRun 写入（专长修正）。
   * 两者都缺失时按拖船基线计算，方便单测与其他模块直接调用。
   * ------------------------------------------------------------------ */
  function compute(run) {
    const hullMods = (run && run.hullMods) || {};
    const ids = (run && Array.isArray(run.modules) ? run.modules : []).filter(function (id) {
      return !!DEFS[id];
    });

    const ship = {
      hullMax: BASE.hullMax + n(hullMods.hullMax),
      fuelMax: BASE.fuelMax + n(hullMods.fuelMax),
      cargoCap: BASE.cargoCap + n(hullMods.cargoCap),
      thrust: BASE.thrust + n(hullMods.thrust),
      turnMax: BASE.turnMax + n(hullMods.turnMax),
      heatMax: BASE.heatMax + n(hullMods.heatMax),
      heatCool: BASE.heatCool + n(hullMods.heatCool),
      powerCap: BASE.powerCap + n(hullMods.powerCap),
      powerDraw: 0,
      mass: BASE.mass + n(hullMods.mass),
      threat: BASE.threat,
      hasEMP: false,
      breakPower: 0,
      empCd: 0,
      weaponDmg: BASE.weaponDmg + n(hullMods.weaponDmg),
      weaponRange: BASE.weaponRange + n(hullMods.weaponRange),
      weaponHeat: BASE.weaponHeat + n(hullMods.weaponHeat),
      mining: BASE.mining,
      repair: BASE.repair,
      scan: BASE.scan,
      evasion: BASE.evasion,
      slotsUsed: 0,
      slotsMax: n(hullMods.slotsMax) > 0 ? n(hullMods.slotsMax) : BASE.slotsMax,
      slotsFree: 0,
      powerFree: 0,
      // 以下为附加信息，UI/战斗可选使用
      oreBonus: 0,
      salvageQuality: 0,
      gatherQuality: 0,
      qteWindow: 1,
      canRefine: false,
      refinery: null,
      refineOre: 0,
      refineFuel: 0,
      thrustPenalty: 0,
    };

    let refineOre = 0;
    let refineFuel = 0;

    for (let i = 0; i < ids.length; i++) {
      const d = DEFS[ids[i]];
      const e = d.effects || {};

      ship.hullMax += n(e.hullMax);
      ship.fuelMax += n(e.fuelMax);
      ship.cargoCap += n(e.cargoCap);
      ship.thrust += n(e.thrust);
      ship.turnMax += n(e.turnMax);
      ship.heatMax += n(e.heatMax);
      ship.heatCool += n(e.heatCool);
      ship.powerCap += n(e.powerCap);
      ship.weaponDmg += n(e.weaponDmg);
      ship.weaponRange += n(e.weaponRange);
      ship.mining += n(e.mining);
      ship.repair += n(e.repair);
      ship.scan += n(e.scan);
      ship.evasion += n(e.evasion);

      // 模块自身负载
      ship.mass += n(d.mass);
      ship.powerDraw += n(d.power);
      ship.weaponHeat += n(d.heat); // 只有武器模块有 heat；契约里 laser 的 heat +8
      ship.threat += n(d.threat) + n(e.threat);

      // EMP：hasEMP / 破防 / 冷却都由模块推导
      if (n(e.breakPower) > 0) {
        ship.hasEMP = true;
        if (n(e.breakPower) > ship.breakPower) ship.breakPower = n(e.breakPower);
      }
      if (n(e.empCd) > 0) {
        ship.empCd = ship.empCd > 0 ? Math.min(ship.empCd, n(e.empCd)) : n(e.empCd);
      }

      // 精炼炉
      if (d.rest && n(d.rest.ore) > 0 && n(d.rest.fuel) > 0) {
        refineOre += n(d.rest.ore);
        refineFuel += n(d.rest.fuel);
      }

      ship.slotsUsed++;
    }

    // 专长修正
    const perkMods = (run && run.perkMods) || {};
    if (n(perkMods.repairMult) > 0) ship.repair *= n(perkMods.repairMult);
    ship.oreBonus = n(perkMods.oreBonus);
    ship.salvageQuality = n(perkMods.salvageQuality);
    ship.gatherQuality = n(perkMods.gatherQuality) || ship.salvageQuality;
    ship.qteWindow = n(perkMods.qteWindow) > 0 ? n(perkMods.qteWindow) : 1;

    if (refineOre > 0 && refineFuel > 0) {
      ship.canRefine = true;
      ship.refinery = { ore: refineOre, fuel: refineFuel };
      ship.refineOre = refineOre;
      ship.refineFuel = refineFuel;
    }

    // 质量惩罚：thrust *= 1 - clamp((mass - 40) / 140, 0, 0.45)
    const penalty = clamp((ship.mass - MASS_REF) / MASS_SPAN, 0, MASS_PENALTY_CAP);
    ship.thrustPenalty = r2(penalty);
    ship.thrust = r2(ship.thrust * (1 - penalty));

    // 清理与钳制
    ship.hullMax = r2(Math.max(1, ship.hullMax));
    ship.fuelMax = r2(Math.max(0, ship.fuelMax));
    ship.cargoCap = r2(Math.max(0, ship.cargoCap));
    ship.heatMax = r2(Math.max(1, ship.heatMax));
    ship.heatCool = r2(Math.max(0, ship.heatCool));
    ship.powerCap = r2(Math.max(0, ship.powerCap));
    ship.weaponDmg = r2(Math.max(0, ship.weaponDmg));
    ship.weaponRange = r2(Math.max(0, ship.weaponRange));
    ship.weaponHeat = r2(Math.max(0, ship.weaponHeat));
    ship.mining = r2(Math.max(0, ship.mining));
    ship.repair = r2(Math.max(0, ship.repair));
    ship.scan = r2(Math.max(0, ship.scan));
    ship.evasion = r2(Math.max(0, ship.evasion));
    ship.threat = r2(Math.max(0, ship.threat));
    ship.turnMax = r2(ship.turnMax);
    ship.mass = r2(ship.mass);
    ship.powerDraw = r2(ship.powerDraw);
    ship.breakPower = r2(ship.breakPower);
    ship.empCd = r2(ship.empCd);
    ship.slotsMax = Math.max(0, Math.round(ship.slotsMax));
    ship.slotsUsed = ids.length;
    ship.slotsFree = Math.max(0, ship.slotsMax - ship.slotsUsed);
    ship.powerFree = r2(Math.max(0, ship.powerCap - ship.powerDraw));

    return ship;
  }

  /* ------------------------------------------------------------------ *
   * apply(run)：重算并同步 player 的上限，钳制当前值
   * ------------------------------------------------------------------ */
  function apply(run) {
    if (!run || typeof run !== 'object') return null;
    const ship = compute(run);
    run.ship = ship;

    const p = run.player && typeof run.player === 'object' ? run.player : (run.player = {});
    p.hullMax = ship.hullMax;
    p.fuelMax = ship.fuelMax;
    p.cargoCap = ship.cargoCap;
    p.hull = clamp(p.hull == null ? ship.hullMax : n(p.hull), 0, ship.hullMax);
    p.fuel = clamp(p.fuel == null ? ship.fuelMax : n(p.fuel), 0, ship.fuelMax);

    // 货舱 / 热量同样不能超上限
    run.ore = clamp(n(run.ore), 0, ship.cargoCap);
    run.heat = clamp(n(run.heat), 0, ship.heatMax);

    return ship;
  }

  /* ------------------------------------------------------------------ *
   * 安装规则
   * ------------------------------------------------------------------ */
  function canInstall(run, id) {
    if (!run || typeof run !== 'object') return { ok: false, reason: '无效的飞船状态' };
    const def = get(id);
    if (!def) return { ok: false, reason: '未知模块' };

    const mods = Array.isArray(run.modules) ? run.modules : [];
    if (mods.indexOf(id) >= 0) return { ok: false, reason: '同型号模块已安装' };

    const ship = compute(run);
    if (ship.slotsUsed >= ship.slotsMax) {
      return { ok: false, reason: '模块槽已满（' + ship.slotsUsed + '/' + ship.slotsMax + '）' };
    }
    const draw = ship.powerDraw + n(def.power);
    if (draw > ship.powerCap + 1e-9) {
      return { ok: false, reason: '电力不足（需 ' + r2(draw) + '/' + ship.powerCap + '）' };
    }
    return { ok: true, reason: '' };
  }

  function install(run, id) {
    const check = canInstall(run, id);
    if (!check.ok) return check;

    if (!Array.isArray(run.modules)) run.modules = [];
    run.modules.push(id);

    // 从货舱（未安装列表）里取出来
    if (Array.isArray(run.inventory)) {
      const idx = run.inventory.indexOf(id);
      if (idx >= 0) run.inventory.splice(idx, 1);
    }

    apply(run);
    return { ok: true, reason: '' };
  }

  function uninstall(run, id) {
    if (!run || typeof run !== 'object') return { ok: false, reason: '无效的飞船状态' };
    if (!Array.isArray(run.modules)) return { ok: false, reason: '未安装该模块' };
    const idx = run.modules.indexOf(id);
    if (idx < 0) return { ok: false, reason: '未安装该模块' };

    run.modules.splice(idx, 1);
    if (!Array.isArray(run.inventory)) run.inventory = [];
    run.inventory.push(id); // 卸下后回到货舱，可再装或卖

    apply(run);
    return { ok: true, reason: '' };
  }

  /* ------------------------------------------------------------------ *
   * choices(run, rnd, n, kind)
   *
   * - 只在 meta.unlocked.modules 池里抽（池为空时退化为全部模块，方便测试）
   * - 排除 run.modules + run.inventory 中已拥有的（本版模块不可堆叠）
   * - 按稀有度加权；kind 偏置：combat 武器/引擎，elite 稀有，shop 不偏科
   * - 池子小于 n 时返回更少的唯一 id，绝不返回重复项
   * ------------------------------------------------------------------ */
  function unlockedPool(run) {
    const meta = run && run.meta;
    const unlocked = meta && meta.unlocked && meta.unlocked.modules;
    let ids = null;
    if (Array.isArray(unlocked) && unlocked.length) {
      ids = unlocked.filter(function (id) {
        return !!DEFS[id];
      });
    }
    if (!ids || !ids.length) ids = ORDER.slice();

    const owned = {};
    if (run && Array.isArray(run.modules)) {
      for (let i = 0; i < run.modules.length; i++) owned[run.modules[i]] = true;
    }
    if (run && Array.isArray(run.inventory)) {
      for (let i = 0; i < run.inventory.length; i++) owned[run.inventory[i]] = true;
    }
    return ids.filter(function (id) {
      return !owned[id];
    });
  }

  function weightOf(def, bias) {
    const rarityWeights = (bias && bias.rarity) || RARITY_WEIGHT;
    let w = n(rarityWeights[def.rarity]) || 1;
    if (bias && bias.tag && Array.isArray(def.tags)) {
      let boost = 1;
      for (let i = 0; i < def.tags.length; i++) {
        const b = n(bias.tag[def.tags[i]]);
        if (b > boost) boost = b;
      }
      w *= boost;
    }
    return w > 0 ? w : 0.01;
  }

  function choices(run, rnd, count, kind) {
    const rand = typeof rnd === 'function' ? rnd : Math.random;
    const want = count == null ? 3 : Math.max(0, Math.floor(n(count)));
    const bias = KIND_BIAS[kind] || null;

    const candidates = unlockedPool(run).map(function (id) {
      return { id: id, w: weightOf(DEFS[id], bias) };
    });

    const out = [];
    while (out.length < want && candidates.length) {
      let total = 0;
      for (let i = 0; i < candidates.length; i++) total += candidates[i].w;
      let roll = rand() * total;
      let idx = candidates.length - 1;
      for (let i = 0; i < candidates.length; i++) {
        roll -= candidates[i].w;
        if (roll <= 0) {
          idx = i;
          break;
        }
      }
      out.push(candidates[idx].id);
      candidates.splice(idx, 1);
    }
    return out;
  }

  /* 出售价：商店回收价约五折，至少 1 scrap */
  function sellPrice(def) {
    if (!def) return 0;
    return Math.max(1, Math.round(n(def.price) * 0.5));
  }

  /* ------------------------------------------------------------------ *
   * 导出
   * ------------------------------------------------------------------ */
  const api = {
    BASE: BASE,
    DEFS: DEFS,
    ORDER: ORDER,
    RARITY_WEIGHT: RARITY_WEIGHT,
    get: get,
    list: list,
    compute: compute,
    apply: apply,
    canInstall: canInstall,
    install: install,
    uninstall: uninstall,
    choices: choices,
    sellPrice: sellPrice,
  };

  R.Modules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
