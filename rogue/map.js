/* SPACESONG ROGUE — map generation & routing */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;

  const ZONE_NAMES = ['第九星区', '静默碎片带', '风暴眼'];
  const ZONE_SUB = ['SECTOR 09', 'DEBRIS DRIFT', 'STORM EYE'];

  const INFO = {
    combat: { name: '遭遇', icon: '⚔', color: '#ff9d6b', desc: '击退或歼灭掠夺者' },
    gather: { name: '打捞', icon: '◈', color: '#7fe6ff', desc: '切割残骸 / 开采矿脉' },
    rest: { name: '休整', icon: '✚', color: '#8ff6b0', desc: '维修 / 安装模块 / 加注' },
    shop: { name: '交易', icon: '¤', color: '#ffc36b', desc: '用废料换模块与补给' },
    event: { name: '信号', icon: '?', color: '#b48cff', desc: '未知信号与选择' },
    elite: { name: '精英', icon: '✦', color: '#ff7c9c', desc: '强敌，稀有模块' },
    boss: { name: '旗舰', icon: '☠', color: '#ff5a78', desc: '星区守门者' },
  };

  const WEIGHT = [
    { v: 'combat', w: 30 },
    { v: 'gather', w: 30 },
    { v: 'event', w: 16 },
    { v: 'rest', w: 10 },
    { v: 'shop', w: 8 },
    { v: 'elite', w: 8 },
  ];

  function pickCols(rnd, count) {
    if (count >= 3) return [0, 1, 2];
    if (count === 1) return [1];
    return U.pick(rnd, [[0, 1], [0, 2], [1, 2]]);
  }

  function connect(a, b) {
    if (a.next.indexOf(b) < 0) a.next.push(b);
    if (b.prev.indexOf(a) < 0) b.prev.push(a);
  }

  function generate(seed) {
    const rnd = U.mulberry32(seed >>> 0);
    const map = { seed, zones: [], nodes: {} };

    for (let z = 0; z < 3; z++) {
      const zone = { index: z, name: ZONE_NAMES[z], sub: ZONE_SUB[z], rows: [] };

      for (let r = 0; r < 9; r++) {
        const count = r === 0 ? 2 : r === 8 ? 1 : rnd() < 0.58 ? 2 : 3;
        const cols = pickCols(rnd, count);
        const row = [];
        for (let i = 0; i < cols.length; i++) {
          const col = cols[i];
          const type = r === 0 ? (i === 0 ? 'combat' : 'gather') : r === 8 ? 'boss' : null;
          const n = {
            id: `z${z}r${r}c${col}`,
            zone: z,
            row: r,
            col,
            type,
            seed: (rnd() * 1e9) | 0,
            next: [],
            prev: [],
            visited: false,
          };
          row.push(n);
          map.nodes[n.id] = n;
        }
        zone.rows.push(row);
      }

      // 保证每区配额：先把必需的节点塞进 1–7 行，再按权重补满
      const slots = [];
      for (let r = 1; r <= 7; r++) for (const n of zone.rows[r]) slots.push(n);
      const required = U.shuffle(rnd, ['combat', 'gather', 'rest', 'shop', 'elite', 'event']);
      for (const type of required) {
        const pool = slots.filter((n) => {
          if (n.type) return false;
          if (type === 'elite' && n.row < 3) return false;
          if ((type === 'rest' || type === 'shop') && n.row < 2) return false;
          return true;
        });
        if (!pool.length) continue;
        const n = U.pick(rnd, pool);
        n.type = type;
      }
      for (const n of slots) if (!n.type) n.type = U.weighted(rnd, WEIGHT);

      // 逐行连边：列差 ≤ 1，允许交叉与汇合
      for (let r = 0; r < 8; r++) {
        const a = zone.rows[r];
        const b = zone.rows[r + 1];
        for (const n of a) {
          const cand = b.filter((m) => Math.abs(m.col - n.col) <= 1);
          const pool = cand.length ? cand : b;
          const k = pool.length >= 2 && rnd() < 0.55 ? 2 : 1;
          const chosen = U.shuffle(rnd, pool).slice(0, k);
          for (const m of chosen) connect(n, m);
        }
        for (const m of b) {
          if (m.prev.length) continue;
          const cand = a.filter((n) => Math.abs(m.col - n.col) <= 1);
          const n = cand.length ? U.pick(rnd, cand) : U.pick(rnd, a);
          connect(n, m);
        }
      }

      for (const row of zone.rows) {
        for (const n of row) {
          const info = INFO[n.type] || INFO.event;
          n.name = info.name;
          n.icon = info.icon;
          n.color = info.color;
        }
      }
      map.zones.push(zone);
    }
    return map;
  }

  function zoneOf(run) {
    return run && run.map ? run.map.zones[run.zone] : null;
  }

  function entry(run) {
    const z = zoneOf(run);
    return z ? z.rows[0] : [];
  }

  function choices(run) {
    if (!run || !run.map) return [];
    if (!run.node) return entry(run);
    return run.node.next || [];
  }

  function enter(run, node) {
    if (!node) return false;
    run.node = node;
    run.row = node.row;
    node.visited = true;
    if (run.path.indexOf(node) < 0) run.path.push(node);
    return true;
  }

  function nextZone(run) {
    if (!run || !run.map) return false;
    if (run.zone >= run.map.zones.length - 1) return false;
    run.zone += 1;
    run.row = 0;
    run.node = null;
    return true;
  }

  function isBoss(node) {
    return !!node && node.type === 'boss';
  }

  function isLastZone(run) {
    return run && run.map ? run.zone >= run.map.zones.length - 1 : false;
  }

  R.Map = { generate, entry, choices, enter, nextZone, isBoss, isLastZone, zoneOf, INFO, ZONE_NAMES };
})();
