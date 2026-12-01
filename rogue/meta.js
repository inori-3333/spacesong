/* SPACESONG ROGUE — 局外成长：船体、专长、解锁、存档、开局
 *
 * 暴露 window.Rogue.Meta：
 *   load(), save(meta), defaults(), HULLS, PERKS,
 *   makeRun(meta, opts), unlock(meta, kind, id), recordRun(meta, run, result)
 *
 * 纯浏览器脚本（无 import/export）；Node 下通过 module.exports 暴露同一个对象。
 * localStorage 全部包在 try/catch 里，并在不可用时静默退化。
 */
(function () {
  'use strict';

  const G = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis) || {};
  const R = (G.Rogue = G.Rogue || {});

  const KEY = 'spacesong.rogue.meta.v1';
  const VERSION = 1;
  const START_MODULE = 'cargo';
  const START_MODULES = ['cargo', 'armor', 'laser', 'engine'];

  /* ------------------------------------------------------------------ *
   * 船体
   *
   * base 是绝对基线（拖船 = 契约基线），Modules.compute 通过
   * hull.base - Modules.BASE 的差值应用覆盖。slots 是绝对槽位数。
   * ------------------------------------------------------------------ */
  const HULLS = [
    {
      id: 'tug',
      name: '拖船',
      desc: '均衡的起点：6 槽位，没有短板。',
      slots: 6,
      unlockCost: 0,
      tags: ['balanced'],
      base: {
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
      },
    },
    {
      id: 'courier',
      name: '快船',
      desc: '推力 +40，船体 -20，货舱 -1；只有 4 个槽位。',
      slots: 4,
      unlockCost: 100,
      tags: ['fast'],
      base: {
        hullMax: 100,
        fuelMax: 100,
        cargoCap: 3,
        thrust: 265,
        turnMax: 2.7,
        heatMax: 100,
        heatCool: 6,
        powerCap: 6,
        mass: 40,
        weaponDmg: 14,
        weaponRange: 480,
        weaponHeat: 12,
      },
    },
    {
      id: 'hauler',
      name: '货船',
      desc: '货舱 +4，船体 +30，推力 -30；8 个槽位，适合跑商。',
      slots: 8,
      unlockCost: 140,
      tags: ['cargo'],
      base: {
        hullMax: 150,
        fuelMax: 100,
        cargoCap: 8,
        thrust: 195,
        turnMax: 2.7,
        heatMax: 100,
        heatCool: 6,
        powerCap: 6,
        mass: 40,
        weaponDmg: 14,
        weaponRange: 480,
        weaponHeat: 12,
      },
    },
  ];

  /* ------------------------------------------------------------------ *
   * 专长
   * ------------------------------------------------------------------ */
  const PERKS = [
    {
      id: 'salvager',
      name: '打捞专家',
      desc: '采集品质 +0.1，每次采集额外 +1 矿石。',
      unlockCost: 80,
      effect: { gatherQuality: 0.1, oreBonus: 1 },
    },
    {
      id: 'engineer',
      name: '工程师',
      desc: '维修量 +50%，安装 QTE 判定区 +20%。',
      unlockCost: 120,
      effect: { repairMul: 1.5, installZone: 0.2 },
    },
  ];

  const BASE_KEYS = [
    'hullMax',
    'fuelMax',
    'cargoCap',
    'thrust',
    'turnMax',
    'heatMax',
    'heatCool',
    'powerCap',
    'mass',
    'weaponDmg',
    'weaponRange',
    'weaponHeat',
  ];

  /* ------------------------------------------------------------------ *
   * 小工具
   * ------------------------------------------------------------------ */
  function n(v) {
    return typeof v === 'number' && isFinite(v) ? v : 0;
  }
  function int(v, dv) {
    const x = typeof v === 'number' && isFinite(v) ? v : dv;
    return Math.max(0, Math.floor(x));
  }
  function uniq(arr) {
    const out = [];
    for (let i = 0; i < arr.length; i++) if (out.indexOf(arr[i]) < 0) out.push(arr[i]);
    return out;
  }
  function hullById(id) {
    for (let i = 0; i < HULLS.length; i++) if (HULLS[i].id === id) return HULLS[i];
    return null;
  }
  function perkById(id) {
    for (let i = 0; i < PERKS.length; i++) if (PERKS[i].id === id) return PERKS[i];
    return null;
  }
  function modulesApi() {
    return R.Modules || null;
  }

  function storage() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
        return localStorage;
      }
    } catch (e) {
      /* 隐私模式 / 沙箱：忽略 */
    }
    try {
      const s = G.localStorage;
      if (s && typeof s.getItem === 'function') return s;
    } catch (e) {
      /* ignore */
    }
    return null;
  }

  /* ------------------------------------------------------------------ *
   * 默认存档
   * ------------------------------------------------------------------ */
  function defaults() {
    return {
      version: VERSION,
      data: 0,
      unlocked: {
        modules: START_MODULES.slice(),
        hulls: ['tug'],
        perks: [],
      },
      runs: 0,
      wins: 0,
      best: 0,
      lastHull: 'tug',
      lastModule: START_MODULE,
      lastPerk: null,
    };
  }

  /* 将任意来源的存档整理成合法 meta（缺字段补默认，坏字段丢弃） */
  function normalize(raw) {
    const out = defaults();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;

    out.version = VERSION;
    out.data = int(raw.data, 0);
    out.runs = int(raw.runs, 0);
    out.wins = Math.min(out.runs, int(raw.wins, 0));
    out.best = Math.max(0, n(raw.best));

    const u = raw.unlocked && typeof raw.unlocked === 'object' ? raw.unlocked : {};
    const M = modulesApi();
    const knownModules = M && M.DEFS ? M.DEFS : null;

    let mods = Array.isArray(u.modules) ? u.modules : [];
    mods = mods.filter(function (id) {
      return typeof id === 'string' && (!knownModules || !!knownModules[id]);
    });
    mods = uniq(mods);
    for (let i = 0; i < START_MODULES.length; i++) {
      if (mods.indexOf(START_MODULES[i]) < 0) mods.push(START_MODULES[i]);
    }
    out.unlocked.modules = mods;

    let hulls = Array.isArray(u.hulls) ? u.hulls.filter(function (id) {
      return !!hullById(id);
    }) : [];
    hulls = uniq(hulls);
    if (hulls.indexOf('tug') < 0) hulls.unshift('tug');
    out.unlocked.hulls = hulls;

    let perks = Array.isArray(u.perks) ? u.perks.filter(function (id) {
      return !!perkById(id);
    }) : [];
    out.unlocked.perks = uniq(perks);

    const lastHull = typeof raw.lastHull === 'string' ? raw.lastHull : '';
    out.lastHull = hullById(lastHull) && out.unlocked.hulls.indexOf(lastHull) >= 0 ? lastHull : 'tug';

    const lastModule = typeof raw.lastModule === 'string' ? raw.lastModule : '';
    out.lastModule = out.unlocked.modules.indexOf(lastModule) >= 0 ? lastModule : START_MODULE;

    const lastPerk = typeof raw.lastPerk === 'string' ? raw.lastPerk : null;
    out.lastPerk = lastPerk && perkById(lastPerk) && out.unlocked.perks.indexOf(lastPerk) >= 0 ? lastPerk : null;

    return out;
  }

  /* ------------------------------------------------------------------ *
   * 存档
   * ------------------------------------------------------------------ */
  function load() {
    const s = storage();
    if (!s) return defaults();
    try {
      const raw = s.getItem(KEY);
      if (!raw) return defaults();
      return normalize(JSON.parse(raw));
    } catch (e) {
      return defaults();
    }
  }

  function save(meta) {
    if (!meta || typeof meta !== 'object') return false;
    const s = storage();
    if (!s) return false;
    try {
      if (meta.version == null) meta.version = VERSION;
      s.setItem(KEY, JSON.stringify(meta));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------------ *
   * 解锁
   * kind: 'module'|'hull'|'perk'（也接受复数形式）。成功扣 data 并持久化。
   * ------------------------------------------------------------------ */
  const UNLOCK_KIND = {
    module: 'modules',
    modules: 'modules',
    hull: 'hulls',
    hulls: 'hulls',
    perk: 'perks',
    perks: 'perks',
  };

  function unlock(meta, kind, id) {
    if (!meta || typeof meta !== 'object') return false;
    const key = UNLOCK_KIND[kind] || kind;
    if (!meta.unlocked || typeof meta.unlocked !== 'object') meta.unlocked = defaults().unlocked;
    const arr = meta.unlocked[key];
    if (!Array.isArray(arr)) return false;

    let def = null;
    if (key === 'modules') {
      const M = modulesApi();
      def = M && M.DEFS ? M.DEFS[id] : null;
    } else if (key === 'hulls') {
      def = hullById(id);
    } else if (key === 'perks') {
      def = perkById(id);
    }
    if (!def) return false;
    if (arr.indexOf(id) >= 0) return false;

    const cost = Math.max(0, Math.floor(n(def.unlockCost)));
    const data = Math.max(0, Math.floor(n(meta.data)));
    if (data < cost) return false;

    meta.data = data - cost;
    arr.push(id);
    save(meta);
    return true;
  }

  /* ------------------------------------------------------------------ *
   * 开局
   * ------------------------------------------------------------------ */
  function hullMods(hull) {
    const mods = { slotsMax: hull.slots };
    const M = modulesApi();
    const base = (M && M.BASE) || null;
    const hb = (hull && hull.base) || {};
    for (let i = 0; i < BASE_KEYS.length; i++) {
      const k = BASE_KEYS[i];
      const target = hb[k];
      const has = typeof target === 'number' && isFinite(target);
      const baseline = base ? n(base[k]) : 0;
      mods[k] = has ? target - baseline : 0;
    }
    return mods;
  }

  function perkModsFor(perk) {
    const e = (perk && perk.effect) || {};
    const repairMul = n(e.repairMul);
    return {
      repairMult: repairMul > 0 ? repairMul : 1,
      qteWindow: 1 + n(e.installZone),
      salvageQuality: n(e.gatherQuality),
      gatherQuality: n(e.gatherQuality),
      oreBonus: n(e.oreBonus),
    };
  }

  function pickStartModule(meta, requested) {
    const M = modulesApi();
    const unlocked = meta.unlocked && Array.isArray(meta.unlocked.modules) ? meta.unlocked.modules : [];
    const usable = function (id) {
      return !!id && !!M && !!M.DEFS[id] && unlocked.indexOf(id) >= 0;
    };
    if (usable(requested)) return requested;
    if (usable(START_MODULE)) return START_MODULE;
    for (let i = 0; i < unlocked.length; i++) if (usable(unlocked[i])) return unlocked[i];
    return null;
  }

  function pickHull(meta, requested) {
    const unlocked = meta.unlocked && Array.isArray(meta.unlocked.hulls) ? meta.unlocked.hulls : ['tug'];
    const usable = function (id) {
      return !!hullById(id) && (id === 'tug' || unlocked.indexOf(id) >= 0);
    };
    if (requested != null) {
      // 明确指定了船体：无效/未解锁一律回退拖船
      return usable(requested) ? hullById(requested) : HULLS[0];
    }
    // 未指定：优先沿用上次船体
    if (usable(meta.lastHull)) return hullById(meta.lastHull);
    return HULLS[0];
  }

  function pickPerk(meta, requested) {
    const unlocked = meta.unlocked && Array.isArray(meta.unlocked.perks) ? meta.unlocked.perks : [];
    const usable = function (id) {
      return !!perkById(id) && unlocked.indexOf(id) >= 0;
    };
    if (requested && usable(requested)) return perkById(requested);
    if (meta.lastPerk && usable(meta.lastPerk)) return perkById(meta.lastPerk);
    return null;
  }

  function makeRun(meta, opts) {
    opts = opts || {};
    const M = modulesApi();
    if (!M || typeof M.compute !== 'function' || typeof M.install !== 'function') {
      throw new Error('Rogue.Modules 未加载，无法创建 run');
    }

    meta = meta && typeof meta === 'object' ? meta : defaults();
    if (!meta.unlocked || typeof meta.unlocked !== 'object') meta.unlocked = defaults().unlocked;

    const hull = pickHull(meta, opts.hullId);
    const perk = pickPerk(meta, opts.perkId);
    const startId = pickStartModule(meta, opts.moduleId);

    const seed =
      typeof opts.seed === 'number' && isFinite(opts.seed)
        ? Math.floor(opts.seed) >>> 0
        : (Math.floor(Math.random() * 0x100000000) >>> 0);

    const run = {
      seed: seed,
      meta: meta,
      zone: 0,
      row: 0,
      map: null,
      node: null,
      path: [],
      player: {
        x: 1300,
        y: 2180,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        yawRate: 0,
        thrusting: false,
        boosting: false,
        hull: 0,
        hullMax: 0,
        fuel: 0,
        fuelMax: 0,
      },
      ship: null,
      heat: 0,
      ore: 0,
      scrap: 0,
      data: 0,
      modules: [],
      inventory: [],
      enemies: [],
      projectiles: [],
      nodeState: {
        objective: 'kill',
        progress: 0,
        total: 0,
        exitOpen: false,
        combat: null,
        gathered: 0,
        qteTargets: [],
      },
      stats: { kills: 0, driven: 0, fled: 0, mined: 0, nodes: 0, time: 0, damage: 0 },
      g: null,

      // 额外字段：船体/专长选择（UI 只显示 name/desc）
      hullId: hull.id,
      hullBase: Object.assign({}, hull.base),
      hullMods: hullMods(hull),
      perkId: perk ? perk.id : null,
      perk: perk
        ? {
            id: perk.id,
            name: perk.name,
            desc: perk.desc,
            effect: Object.assign({}, perk.effect),
          }
        : null,
      perkMods: perkModsFor(perk),
      startModule: null,
    };

    // 先按船体基线算出上限，再装初始模块
    M.apply(run);

    let installed = null;
    if (startId) {
      const res = M.install(run, startId);
      if (res && res.ok) installed = startId;
    }
    run.startModule = installed;
    M.apply(run);

    // 新船满状态出港
    run.player.hull = run.ship.hullMax;
    run.player.fuel = run.ship.fuelMax;
    run.heat = 0;

    return run;
  }

  /* ------------------------------------------------------------------ *
   * 结算入账
   * ------------------------------------------------------------------ */
  function recordRun(meta, run, result) {
    if (!meta || typeof meta !== 'object') return meta;
    if (!run || typeof run !== 'object') run = {};

    const won = result === 'won';
    const gained = Math.max(0, Math.floor(n(run.data)));

    meta.runs = int(meta.runs, 0) + 1;
    if (won) meta.wins = int(meta.wins, 0) + 1;
    meta.data = int(meta.data, 0) + gained;

    const t = Math.max(0, Math.round(n(run.stats && run.stats.time)));
    if (won && (n(meta.best) <= 0 || t < n(meta.best))) meta.best = t;

    if (run.hullId && hullById(run.hullId)) meta.lastHull = run.hullId;
    const lastModule =
      run.startModule ||
      (Array.isArray(run.modules) && run.modules.length ? run.modules[0] : null) ||
      meta.lastModule;
    if (lastModule) meta.lastModule = lastModule;
    meta.lastPerk = run.perkId || null;

    save(meta);
    return meta;
  }

  /* ------------------------------------------------------------------ *
   * 导出
   * ------------------------------------------------------------------ */
  const api = {
    KEY: KEY,
    VERSION: VERSION,
    START_MODULE: START_MODULE,
    START_MODULES: START_MODULES,
    HULLS: HULLS,
    PERKS: PERKS,
    hull: hullById,
    perk: perkById,
    defaults: defaults,
    load: load,
    save: save,
    makeRun: makeRun,
    unlock: unlock,
    recordRun: recordRun,
  };

  R.Meta = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
