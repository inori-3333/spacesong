/* SPACESONG ROGUE — combat: enemies, AI, projectiles, three outcomes */
(function () {
  'use strict';

  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  const clamp = U.clamp;
  const lerp = U.lerp;
  const dist = U.dist;
  const wrapAngle = U.wrapAngle;
  const TAU = U.TAU;

  /* ------------------------------------------------------------------ *
   * constants
   * ------------------------------------------------------------------ */
  const PLAYER_R = 16;
  const CONE_RANGE = 480;
  const CONE_HALF = 0.22;       // ~12.6 degrees each side
  const EMP_RANGE = 500;
  const EMP_FUEL = 8;
  const FLEE_RANGE = 170;
  const FLEE_TIME = 2;
  const ENEMY_FLEE_TIME = 3;
  const DEFAULT_HEAT_MAX = 100;
  const DEFAULT_HEAT_COOL = 14;
  const DEFAULT_WEAPON_DMG = 10;
  const DEFAULT_WEAPON_HEAT = 8;
  const ARENA = 2600;
  const MARGIN = 70;

  /* ------------------------------------------------------------------ *
   * enemy catalogue
   * ------------------------------------------------------------------ */
  const ENEMIES = {
    raider: {
      id: 'raider', name: '掠夺者', kind: 'rival', mesh: 'raider',
      hp: 60, morale: 100, speed: 260, r: 22,
      damage: 5, fireCd: 1.8, driveable: true, courage: 3,
      reward: { scrap: 12 }, scrap: 12,
      projectileSpeed: 340, color: '#ffa36b',
    },
    drone: {
      id: 'drone', name: '无人机', kind: 'auto', mesh: 'drone',
      hp: 35, morale: 80, speed: 180, r: 14,
      damage: 3, fireCd: 1.4, driveable: true, courage: 0,
      reward: { scrap: 6 }, scrap: 6,
      projectileSpeed: 320, color: '#ffc36b',
    },
    jelly: {
      id: 'jelly', name: '虚空水母', kind: 'monster', mesh: 'jelly',
      hp: 90, morale: 0, speed: 120, r: 26,
      damage: 5, fireCd: 0, driveable: false, courage: 99,
      contact: true,
      reward: { scrap: 8 }, scrap: 8,
      projectileSpeed: 0, color: '#ff7c9c',
    },
    elite: {
      id: 'elite', name: '精英掠夺者', kind: 'rival', mesh: 'raider',
      hp: 160, morale: 160, speed: 240, r: 30,
      damage: 8, fireCd: 1.6, driveable: true, courage: 6,
      reward: { scrap: 26 }, scrap: 26,
      projectileSpeed: 360, color: '#ffb36b',
    },
    boss: {
      id: 'boss', name: '旗舰·挽歌', kind: 'boss', mesh: 'boss',
      hp: 600, morale: 260, speed: 150, r: 60,
      damage: 12, fireCd: 1.4, driveable: true, courage: 99,
      reward: { scrap: 120 }, scrap: 120,
      projectileSpeed: 310, color: '#ff5a6e',
      phase2: { hpFrac: 0.5, speedMul: 1.4, fireCdMul: 0.7, spawn: 'drone', count: 2 },
    },
  };

  /* ------------------------------------------------------------------ *
   * module state
   * ------------------------------------------------------------------ */
  let seq = 0;
  let lastInput = null;
  let lastDt = 1 / 60;

  /* ------------------------------------------------------------------ *
   * small helpers
   * ------------------------------------------------------------------ */
  function playerAlive(run) {
    const p = run && run.player;
    if (!p) return false;
    if (p.alive === false || p.dead) return false;
    const hull = p.hull == null ? 1 : p.hull;
    return hull > 0;
  }

  function ensureRun(run) {
    if (!Array.isArray(run.enemies)) run.enemies = [];
    if (!Array.isArray(run.projectiles)) run.projectiles = [];
    if (!run.nodeState || typeof run.nodeState !== 'object') run.nodeState = { combat: null };
    if (typeof run.heat !== 'number' || !isFinite(run.heat)) run.heat = 0;
    if (typeof run.overheat !== 'number' || !isFinite(run.overheat)) run.overheat = 0;
    if (typeof run.empCd !== 'number' || !isFinite(run.empCd)) run.empCd = 0;
    if (typeof run.fleeT !== 'number' || !isFinite(run.fleeT)) run.fleeT = 0;
    if (typeof run.hitFlash !== 'number' || !isFinite(run.hitFlash)) run.hitFlash = 0;
    if (typeof run.hudFlash !== 'number' || !isFinite(run.hudFlash)) run.hudFlash = 0;
  }

  function heatMaxOf(run) {
    const ship = run.ship || {};
    return Math.max(1, ship.heatMax != null ? ship.heatMax : DEFAULT_HEAT_MAX);
  }

  function isOverheated(run) {
    return (run.overheat || 0) > 0 || (run.heat || 0) >= heatMaxOf(run) - 1e-6;
  }

  function startOverheat(run) {
    const max = heatMaxOf(run);
    run.heat = clamp(run.heat || 0, 0, max);
    run.overheat = Math.max(run.overheat || 0, 3);
    run.overheatT = run.overheat;
  }

  function inputDown(input, code) {
    if (!input) return false;
    const keys = input.keys;
    if (keys) {
      if (typeof keys.has === 'function') return keys.has(code);
      if (Array.isArray(keys)) return keys.indexOf(code) !== -1;
      if (typeof keys === 'object') {
        if (keys[code] != null) return !!keys[code];
        if (code.indexOf('Key') === 0) {
          const lower = code.slice(3).toLowerCase();
          if (keys[lower] != null) return !!keys[lower];
        }
      }
    }
    if (Array.isArray(input.keysDown)) return input.keysDown.indexOf(code) !== -1;
    if (input.key === code) return true;
    return false;
  }

  function addSpark(g, x, y, col, size, count) {
    if (!g || !Array.isArray(g.parts)) return;
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * TAU + (x * 0.013 + y * 0.017);
      g.parts.push({
        x: x, y: y,
        vx: Math.cos(a) * 46, vy: Math.sin(a) * 46,
        life: 0.35, max: 0.35,
        size: size, col: col,
      });
    }
    while (g.parts.length > 520) g.parts.shift();
  }

  /* ------------------------------------------------------------------ *
   * enemy construction / placement
   * ------------------------------------------------------------------ */
  function makeEnemy(type, x, y, rnd) {
    const def = ENEMIES[type] || ENEMIES.raider;
    const r1 = typeof rnd === 'function' ? rnd() : 0.5;
    const r2 = typeof rnd === 'function' ? rnd() : 0.5;
    const r3 = typeof rnd === 'function' ? rnd() : 0.5;
    const e = {
      id: 'enemy-' + (++seq),
      type: def.id,
      kind: def.kind,
      x: x, y: y, vx: 0, vy: 0,
      angle: 0,
      r: def.r,
      hp: def.hp, maxHp: def.hp,
      morale: def.morale, maxMorale: def.morale,
      speed: def.speed, baseSpeed: def.speed,
      damage: def.damage,
      fireCd: def.fireCd, baseFireCd: def.fireCd,
      state: 'fight',
      driveable: def.driveable,
      courage: def.courage,
      name: def.name,
      mesh: def.mesh,
      color: def.color,
      dead: false,
      fled: false,
      hover: def.kind === 'boss' ? 16 : (def.kind === 'monster' ? 12 : 9),
      phase: r1 * TAU,
      // runtime
      target: 'player',
      angry: false,
      fireT: 0.45 + r2 * Math.max(0.25, def.fireCd || 0.6),
      orbitDir: r3 < 0.5 ? -1 : 1,
      orbitR: def.kind === 'auto' ? 250 : (def.kind === 'rival' ? 350 + r2 * 150 : 400),
      downT: 0,
      fleeT: 0,
      contactT: 0,
      hitFlash: 0,
      aiming: false,
      warn: 0,
      burstLeft: 0,
      burstT: 0,
      bossPhase: 1,
      phase2: false,
      phase2Spawned: false,
      deadBy: null,
      contact: !!def.contact,
      reward: def.reward,
      scrap: def.scrap,
      projectileSpeed: def.projectileSpeed,
    };
    if (def.kind === 'monster') e.contact = true;
    return e;
  }

  function pushEnemy(run, g, e) {
    if (!Array.isArray(run.enemies)) run.enemies = [];
    run.enemies.push(e);
    if (g) {
      if (!Array.isArray(g.enemies)) g.enemies = run.enemies;
      else if (g.enemies !== run.enemies) g.enemies.push(e);
    }
    return e;
  }

  function freeSpot(run, g, rnd, radius, placed, prefer) {
    const p = (run && run.player) || { x: 1300, y: 2180 };
    const gate = g && g.gate;
    const valid = (x, y) => {
      if (x < MARGIN + radius || x > ARENA - MARGIN - radius) return false;
      if (y < MARGIN + radius || y > ARENA - MARGIN - radius) return false;
      if (dist(x, y, p.x, p.y) < 300 + radius) return false;
      if (gate && dist(x, y, gate.x, gate.y) < 230 + radius) return false;
      for (let i = 0; i < placed.length; i++) {
        if (dist(x, y, placed[i].x, placed[i].y) < radius + placed[i].r + 64) return false;
      }
      return true;
    };
    if (prefer && valid(prefer.x, prefer.y)) {
      placed.push({ x: prefer.x, y: prefer.y, r: radius });
      return { x: prefer.x, y: prefer.y };
    }
    for (let i = 0; i < 90; i++) {
      const x = 900 + rnd() * 800;
      const y = 900 + rnd() * 600;
      if (!valid(x, y)) continue;
      placed.push({ x: x, y: y, r: radius });
      return { x: x, y: y };
    }
    // deterministic fallback
    for (let i = 0; i < 20; i++) {
      const x = 980 + (i % 5) * 160;
      const y = 1040 + Math.floor(i / 5) * 120;
      if (valid(x, y)) {
        placed.push({ x: x, y: y, r: radius });
        return { x: x, y: y };
      }
    }
    placed.push({ x: 1300, y: 1250, r: radius });
    return { x: 1300, y: 1250 };
  }

  /* ------------------------------------------------------------------ *
   * populate
   * ------------------------------------------------------------------ */
  function populate(run, g, node, rnd) {
    if (!run) return [];
    const nodeType = node && node.type;
    const random = typeof rnd === 'function'
      ? rnd
      : U.mulberry32(((node && node.seed) || run.seed || 1) >>> 0);

    ensureRun(run);
    run.enemies.length = 0;
    run.projectiles.length = 0;
    seq = 0;
    lastInput = null;
    lastDt = 1 / 60;

    // per-combat state reset
    run.overheat = 0;
    run.overheatT = 0;
    run.empCd = 0;
    run.empCooldown = 0;
    run.fleeT = 0;
    run.fled = false;
    run.hitFlash = 0;
    run.hudFlash = 0;
    run.empFx = null;
    run.lastHit = null;

    if (g) {
      g.enemies = run.enemies;
      g.projectiles = run.projectiles;
      g.empFx = null;
      g.shake = 0;
    }
    if (run.nodeState) run.nodeState.combat = null;

    const p = run.player || { x: 1300, y: 2180 };
    const placed = [];
    const add = (type, prefer) => {
      const def = ENEMIES[type] || ENEMIES.raider;
      const pos = freeSpot(run, g, random, def.r, placed, prefer);
      return pushEnemy(run, g, makeEnemy(type, pos.x, pos.y, random));
    };

    if (nodeType === 'combat') {
      const count = 2 + Math.floor(random() * 2); // 2..3
      for (let i = 0; i < count; i++) {
        const type = U.weighted(random, [
          { v: 'raider', w: 6 },
          { v: 'drone', w: 4 },
          { v: 'jelly', w: 3 },
        ]);
        add(type, i === 0 ? { x: 1150 + random() * 300, y: 1000 + random() * 300 } : null);
      }
    } else if (nodeType === 'elite') {
      add('elite', { x: 1300, y: 1080 });
      add(random() < 0.6 ? 'raider' : 'drone', null);
    } else if (nodeType === 'boss') {
      add('boss', { x: 1300, y: 910 });
      add('raider', { x: 1060, y: 1080 });
      add('raider', { x: 1540, y: 1080 });
    }
    // gather / rest / shop / event: no enemies

    for (let i = 0; i < run.enemies.length; i++) {
      const e = run.enemies[i];
      e.angle = Math.atan2(p.y - e.y, p.x - e.x);
      e.morale = Math.min(e.morale, e.maxMorale);
      // 开局给玩家 1.8 秒观望时间，之后才进入射击循环
      e.fireT = Math.max(e.fireT || 0, 2.4);
    }

    // 星区递进：更深处的敌人更硬、更疼
    const zone = Math.max(0, run.zone | 0);
    const hpMul = 1 + zone * 0.22;
    const moraleMul = 1 + zone * 0.18;
    const dmgMul = 1 + zone * 0.14;
    for (let i = 0; i < run.enemies.length; i++) {
      const e = run.enemies[i];
      e.maxHp = Math.max(1, Math.round(e.maxHp * hpMul));
      e.hp = e.maxHp;
      if (e.maxMorale > 0) {
        e.maxMorale = Math.max(1, Math.round(e.maxMorale * moraleMul));
        e.morale = e.maxMorale;
      }
      e.damage = Math.round(e.damage * dmgMul * 10) / 10;
      e.speed *= 1 + zone * 0.03;
    }
    if (run.nodeState) {
      run.nodeState.combat = run.enemies.length ? 'fighting' : null;
    }
    return run.enemies;
  }

  /* ------------------------------------------------------------------ *
   * projectiles
   * ------------------------------------------------------------------ */
  function addProjectile(run, g, x, y, vx, vy, dmg, owner, opts) {
    if (!run) return null;
    ensureRun(run);
    const o = opts || {};
    const proj = {
      x: x, y: y, vx: vx, vy: vy,
      life: o.life != null ? o.life : 3.2,
      dmg: dmg || 0,
      owner: owner || 'enemy',
      r: o.r != null ? o.r : 3,
      color: o.color || '#ffc36b',
      enemy: o.enemy !== false,
    };
    run.projectiles.push(proj);
    if (g) {
      if (!Array.isArray(g.projectiles)) g.projectiles = run.projectiles;
      else if (g.projectiles !== run.projectiles) g.projectiles.push(proj);
    }
    return proj;
  }

  function damagePlayer(run, g, amount, sx, sy) {
    const p = run && run.player;
    if (!p || !playerAlive(run)) return 0;
    if ((run._hitCd || 0) > 0) return 0;
    run._hitCd = 0.14;
    const before = p.hull == null ? 0 : p.hull;
    p.hull = Math.max(0, before - (amount || 0));
    const dealt = before - p.hull;
    run.hitFlash = 1;
    run.hudFlash = Math.max(run.hudFlash || 0, 1);
    run.lastHit = { x: sx, y: sy, t: 0.35 };
    if (g) {
      g.hitFlash = 1;
      addSpark(g, sx, sy, 'rgba(255,110,120,0.9)', 3.2, 7);
    }
    if (p.hull <= 0) {
      p.hull = 0;
      p.alive = false;
      p.dead = true;
      run.dead = true;
    }
    return dealt;
  }

  function updateProjectiles(run, g, dt) {
    const list = run.projectiles;
    const p = run.player;
    for (let i = list.length - 1; i >= 0; i--) {
      const q = list[i];
      if (!q) continue;
      q.x += (q.vx || 0) * dt;
      q.y += (q.vy || 0) * dt;
      q.life -= dt;
      if (q.life <= 0 || q.x < -220 || q.y < -220 || q.x > ARENA + 220 || q.y > ARENA + 220) {
        list.splice(i, 1);
        continue;
      }
      if (!p || q.owner === 'player' || q.enemy === false) continue;
      if (!playerAlive(run)) continue;
      if (dist(q.x, q.y, p.x, p.y) <= PLAYER_R) {
        damagePlayer(run, g, q.dmg, q.x, q.y);
        list.splice(i, 1);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * player weapon
   * ------------------------------------------------------------------ */
  function damageEnemy(run, g, e, amount) {
    if (!e || e.dead || e.fled) return 0;
    const before = e.hp;
    e.hp = Math.max(0, e.hp - amount);
    const dealt = before - e.hp;
    if (dealt <= 0) return 0;
    const wasHit = e.hitFlash > 0;
    e.hitFlash = 0.12;
    if (run.stats) run.stats.damage = (run.stats.damage || 0) + dealt;
    if (e.hp <= 0) {
      e.hp = 0;
      e.dead = true;
      e.deadBy = 'hp';
      e.aiming = false;
      e.vx = 0;
      e.vy = 0;
      if (run.stats) run.stats.kills = (run.stats.kills || 0) + 1;
      if (g) addSpark(g, e.x, e.y, 'rgba(255,170,110,0.95)', 4, 12);
    } else if (g && !wasHit && dealt > 0.5) {
      addSpark(g, e.x, e.y, 'rgba(255,210,140,0.8)', 2.1, 2);
    }
    return dealt;
  }

  function fire(run, g, input, dt) {
    if (!run || !run.player) return { ok: false, fired: false, reason: '飞船失控' };
    ensureRun(run);
    const p = run.player;
    const ship = run.ship || {};
    const step = dt != null && isFinite(dt) ? dt : (lastDt || 1 / 60);
    if (!playerAlive(run)) return { ok: false, fired: false, reason: '飞船失控' };
    if (isOverheated(run)) {
      if ((run.overheat || 0) <= 0) startOverheat(run);
      return { ok: false, fired: false, reason: '过热' };
    }
    if (!input || !input.fire) return { ok: false, fired: false, reason: '未开火' };

    const range = ship.weaponRange != null ? ship.weaponRange : CONE_RANGE;
    const dps = ship.weaponDmg != null ? ship.weaponDmg : DEFAULT_WEAPON_DMG;
    const facing = p.angle || 0;
    let hits = 0;
    let total = 0;

    const list = run.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.dead || e.fled || e.state === 'flee') continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d <= 0.001 || d > range) continue;
      const angle = Math.atan2(dy, dx);
      if (Math.abs(wrapAngle(angle - facing)) > CONE_HALF) continue;
      const dealt = damageEnemy(run, g, e, dps * step);
      if (dealt > 0) {
        hits++;
        total += dealt;
      }
    }

    const heatRate = ship.weaponHeat != null ? ship.weaponHeat : DEFAULT_WEAPON_HEAT;
    const max = heatMaxOf(run);
    run.heat = clamp((run.heat || 0) + heatRate * step, 0, max);
    if (run.heat >= max - 1e-6) {
      run.heat = max;
      startOverheat(run);
    }
    return { ok: true, fired: true, hits: hits, damage: total, heat: run.heat };
  }

  /* ------------------------------------------------------------------ *
   * enemy steering / attacks
   * ------------------------------------------------------------------ */
  function faceTowards(e, tx, ty, dt, rate) {
    const want = Math.atan2(ty - e.y, tx - e.x);
    const k = clamp((rate || 7) * dt, 0, 1);
    e.angle += wrapAngle(want - e.angle) * k;
  }

  function enemyShoot(run, g, e, p, spread) {
    if (!playerAlive(run)) return;
    const speed = e.projectileSpeed || (e.kind === 'boss' ? 340 : 380);
    const d = Math.max(1, dist(e.x, e.y, p.x, p.y));
    const lead = clamp(d / speed, 0, 0.6);
    const tx = p.x + (p.vx || 0) * lead - e.x;
    const ty = p.y + (p.vy || 0) * lead - e.y;
    let a = Math.atan2(ty, tx);
    a += Math.sin(e.phase * 5.7 + (e.fireT || 0) * 4.3) * (spread == null ? 0.09 : spread);
    const mx = e.x + Math.cos(a) * (e.r * 0.78);
    const my = e.y + Math.sin(a) * (e.r * 0.78);
    addProjectile(run, g, mx, my, Math.cos(a) * speed, Math.sin(a) * speed,
      e.damage, e, { life: 3.1, color: e.kind === 'boss' ? '#ff6b7d' : '#ffc36b', r: e.kind === 'boss' ? 4.5 : 3 });
  }

  function startFlee(e, cause, run) {
    if (!e || !e.driveable || e.dead || e.state === 'flee' || e.fled) return false;
    if (run && run.stats) run.stats.driven = (run.stats.driven || 0) + 1;
    e.state = 'flee';
    e.fleeT = 0;
    e.fled = false;
    e.fleeCause = cause || 'morale';
    e.downT = 0;
    e.aiming = false;
    e.burstLeft = 0;
    return true;
  }

  function applyMorale(e, amount) {
    if (!e || !e.driveable || e.kind === 'monster' || e.dead || e.fled) return false;
    const maxM = e.maxMorale > 0 ? e.maxMorale : Math.max(1, e.morale);
    e.morale = clamp((e.morale || 0) + amount, 0, maxM);
    return e.morale <= 0;
  }

  function updateFleeState(e, p, dt) {
    e.fleeT += dt;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const spd = e.speed * 1.15;
    const k = clamp(dt * 3, 0, 1);
    e.vx = lerp(e.vx, (dx / d) * spd, k);
    e.vy = lerp(e.vy, (dy / d) * spd, k);
    e.x = clamp(e.x + e.vx * dt, MARGIN, ARENA - MARGIN);
    e.y = clamp(e.y + e.vy * dt, MARGIN, ARENA - MARGIN);
    e.angle += wrapAngle(Math.atan2(e.vy, e.vx) - e.angle) * clamp(dt * 7, 0, 1);
    if (e.fleeT >= ENEMY_FLEE_TIME) {
      e.fled = true;
      e.fleeT = ENEMY_FLEE_TIME;
      e.vx = 0;
      e.vy = 0;
    }
  }

  function triggerBossPhase2(run, g, e) {
    e.phase2 = true;
    e.bossPhase = 2;
    e.speed = e.baseSpeed * 1.4;
    e.fireCd = e.baseFireCd * 0.7;
    e.fireT = Math.min(e.fireT || 0.5, 0.45);
    if (e.phase2Spawned) return;
    e.phase2Spawned = true;
    const p = run.player || { x: 1300, y: 2180 };
    const offsets = [{ x: -150, y: 80 }, { x: 150, y: 80 }];
    for (let i = 0; i < offsets.length; i++) {
      let x = clamp(e.x + offsets[i].x, MARGIN + 30, ARENA - MARGIN - 30);
      let y = clamp(e.y + offsets[i].y, MARGIN + 30, ARENA - MARGIN - 30);
      if (dist(x, y, p.x, p.y) < 260) {
        x = clamp(e.x + (i === 0 ? -220 : 220), MARGIN + 30, ARENA - MARGIN - 30);
        y = clamp(e.y + 150, MARGIN + 30, ARENA - MARGIN - 30);
      }
      const d = makeEnemy('drone', x, y, null);
      d.fireT = 0.4 + i * 0.25;
      d.angle = Math.atan2(p.y - y, p.x - x);
      d.spawnedBy = e.id;
      pushEnemy(run, g, d);
    }
    if (g) {
      g.shake = Math.max(g.shake || 0, 4);
      addSpark(g, e.x, e.y, 'rgba(255,110,110,0.95)', 5, 18);
    }
    if (run.nodeState) run.nodeState.bossPhase = 2;
  }

  function applySeparation(list, e, desired) {
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!o || o === e || o.dead || o.fled) continue;
      const ox = e.x - o.x;
      const oy = e.y - o.y;
      const od = Math.hypot(ox, oy);
      const min = e.r + o.r + 24;
      if (od > 0.001 && od < min) {
        const f = ((min - od) / min) * e.speed * 1.15;
        desired.x += (ox / od) * f;
        desired.y += (oy / od) * f;
      }
    }
  }

  function updateEnemyFight(run, g, e, p, dt) {
    const list = run.enemies;
    const dxP = p.x - e.x;
    const dyP = p.y - e.y;
    const d = Math.max(0.001, Math.hypot(dxP, dyP));
    const nx = dxP / d;
    const ny = dyP / d;
    const desired = { x: 0, y: 0 };

    if (e.kind === 'monster') {
      const sway = Math.sin((g && g.t ? g.t : 0) * 1.7 + e.phase) * 0.45;
      const ca = Math.cos(sway);
      const sa = Math.sin(sway);
      desired.x = (nx * ca - ny * sa) * e.speed;
      desired.y = (ny * ca + nx * sa) * e.speed;
    } else if (e.kind === 'boss') {
      const keep = e.phase2 ? 330 : 430;
      if (d > keep + 100) {
        desired.x = nx * e.speed;
        desired.y = ny * e.speed;
      } else if (d < keep - 100) {
        desired.x = -nx * e.speed * 0.75;
        desired.y = -ny * e.speed * 0.75;
      } else {
        const radial = clamp((d - keep) * 1.1, -e.speed * 0.7, e.speed * 0.7);
        const tangent = e.speed * 0.55 * e.orbitDir;
        desired.x = nx * radial - ny * tangent;
        desired.y = ny * radial + nx * tangent;
      }
    } else {
      // rival / auto: orbit at a preferred radius
      let radius = e.kind === 'auto' ? 250 : (e.orbitR || 420);
      if (e.kind === 'rival' && e.maxMorale > 0 && e.morale < e.maxMorale * 0.3) radius += 90;
      if (d > 760) {
        desired.x = nx * e.speed;
        desired.y = ny * e.speed;
      } else {
        const radial = clamp((d - radius) * 1.5, -e.speed, e.speed);
        const tangent = e.speed * (e.kind === 'auto' ? 0.6 : 0.82) * e.orbitDir;
        desired.x = nx * radial - ny * tangent;
        desired.y = ny * radial + nx * tangent;
      }
    }

    // separation from other enemies
    applySeparation(list, e, desired);

    // do not park inside the player
    if (e.kind !== 'monster' && d < e.r + PLAYER_R + 22) {
      desired.x -= nx * e.speed * 0.9;
      desired.y -= ny * e.speed * 0.9;
    }

    const dl = Math.hypot(desired.x, desired.y);
    const cap = e.speed * 1.12;
    if (dl > cap && dl > 0.001) {
      desired.x = (desired.x / dl) * cap;
      desired.y = (desired.y / dl) * cap;
    }

    const steer = clamp(dt * 3.2, 0, 1);
    e.vx = lerp(e.vx, desired.x, steer);
    e.vy = lerp(e.vy, desired.y, steer);
    e.x = clamp(e.x + e.vx * dt, MARGIN, ARENA - MARGIN);
    e.y = clamp(e.y + e.vy * dt, MARGIN, ARENA - MARGIN);
    faceTowards(e, p.x, p.y, dt, e.kind === 'boss' ? 3.4 : 6.5);

    e.aiming = false;
    e.warn = 0;

    if (e.kind === 'monster') {
      if (d < e.r + PLAYER_R && e.contactT <= 0 && playerAlive(run)) {
        damagePlayer(run, g, e.damage, e.x, e.y);
        e.contactT = 1.0;
        e.vx -= nx * 60;
        e.vy -= ny * 60;
      }
      return;
    }

    if (!playerAlive(run)) return;

    if (e.kind === 'auto') {
      if (e.burstLeft > 0) {
        e.burstT -= dt;
        e.aiming = true;
        if (e.burstT <= 0) {
          enemyShoot(run, g, e, p, 0.10);
          e.burstLeft--;
          e.burstT = 0.085;
        }
      } else if (e.fireT <= 0 && d < 620) {
        e.burstLeft = 3;
        e.burstT = 0;
        e.fireT = e.fireCd;
      } else if (e.fireT > 0 && e.fireT < 0.35 && d < 700) {
        e.aiming = true;
        e.warn = 1;
      }
      return;
    }

    // rival / boss salvos
    const fireRange = e.kind === 'boss' ? 920 : 720;
    if (e.fireT > 0 && e.fireT < 0.32 && d < fireRange) {
      e.aiming = true;
      e.warn = 1;
    }
    if (e.fireT <= 0 && d < fireRange) {
      enemyShoot(run, g, e, p, e.kind === 'boss' ? 0.025 : 0.045);
      e.fireT = Math.max(0.2, (e.fireCd || 1) * (0.92 + 0.16 * Math.abs(Math.sin(e.phase))));
    } else if (e.fireT <= 0) {
      e.fireT = 0.2;
    }
  }

  function updateEnemies(run, g, dt) {
    const p = run.player;
    if (!p) return;
    const list = run.enemies;
    const snapshot = list.slice();
    for (let i = 0; i < snapshot.length; i++) {
      const e = snapshot[i];
      if (!e || e.dead || e.fled) continue;
      if (!isFinite(e.x) || !isFinite(e.y)) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.kind === 'boss' && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
        triggerBossPhase2(run, g, e);
      }

      if (e.state === 'down') {
        e.downT = Math.max(0, (e.downT || 0) - dt);
        e.vx *= Math.max(0, 1 - dt * 6);
        e.vy *= Math.max(0, 1 - dt * 6);
        e.x = clamp(e.x + e.vx * dt, MARGIN, ARENA - MARGIN);
        e.y = clamp(e.y + e.vy * dt, MARGIN, ARENA - MARGIN);
        e.aiming = false;
        e.warn = 0;
        if (e.downT <= 0) {
          e.state = 'fight';
          e.fireT = Math.max(e.fireT || 0, 0.35);
        }
        continue;
      }

      if (e.state === 'flee') {
        updateFleeState(e, p, dt);
        continue;
      }

      if (e.fireT > 0) e.fireT -= dt;
      if (e.contactT > 0) e.contactT -= dt;
      updateEnemyFight(run, g, e, p, dt);
    }
  }

  /* ------------------------------------------------------------------ *
   * public combat actions
   * ------------------------------------------------------------------ */
  function tryEMP(run, g) {
    if (!run || !run.player) return { ok: false, reason: '飞船失控' };
    ensureRun(run);
    const ship = run.ship || {};
    const p = run.player;
    if (!ship.hasEMP) return { ok: false, reason: '没有 EMP 发射器' };
    if (!playerAlive(run)) return { ok: false, reason: '飞船失控' };
    if (isOverheated(run)) return { ok: false, reason: '武器过热' };
    if ((run.empCd || 0) > 0) {
      return { ok: false, reason: 'EMP 冷却中 ' + (run.empCd || 0).toFixed(1) + 's' };
    }
    if ((p.fuel || 0) < EMP_FUEL) return { ok: false, reason: '燃料不足（需要 8）' };

    p.fuel = Math.max(0, (p.fuel || 0) - EMP_FUEL);
    const cd = ship.empCd > 0 ? ship.empCd : 8;
    run.empCd = cd;
    run.empCooldown = cd;
    run.empCdMax = cd;

    const power = ship.breakPower > 0 ? ship.breakPower : 45;
    let affected = 0;
    let driven = 0;
    const list = run.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.dead || e.fled || e.state === 'flee') continue;
      if (dist(e.x, e.y, p.x, p.y) > EMP_RANGE) continue;
      affected++;
      if (e.driveable && e.kind !== 'monster') {
        const broke = applyMorale(e, -power);
        if (broke) {
          if (startFlee(e, 'emp', run)) driven++;
        } else if (e.kind === 'auto') {
          e.state = 'down';
          e.downT = 3;
          e.aiming = false;
          e.burstLeft = 0;
          e.vx *= 0.15;
          e.vy *= 0.15;
        }
      }
    }

    run.empFx = { x: p.x, y: p.y, t: 0.55, max: 0.55, r: EMP_RANGE };
    if (g) {
      g.empFx = run.empFx;
      g.shake = Math.max(g.shake || 0, 3.5);
      addSpark(g, p.x, p.y, 'rgba(120,230,255,0.9)', 4.5, 16);
    }
    return {
      ok: true,
      affected: affected,
      driven: driven,
      reason: affected ? ('EMP 脉冲命中 ' + affected + ' 个目标') : 'EMP 脉冲未命中目标',
    };
  }

  function hail(run, g) {
    if (!run || !run.player) return { ok: false, reason: '没有目标' };
    ensureRun(run);
    const p = run.player;
    const list = run.enemies;
    let target = null;
    let best = 900;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.dead || e.fled || e.state === 'flee' || !e.driveable) continue;
      const d = dist(e.x, e.y, p.x, p.y);
      if (d <= 900 && d < best) {
        best = d;
        target = e;
      }
    }
    if (!target) {
      let any = false;
      for (let i = 0; i < list.length; i++) if (list[i] && !list[i].dead && !list[i].fled) any = true;
      return { ok: false, reason: any ? '目标免疫警告' : '没有目标' };
    }

    const threat = (run.ship && run.ship.threat) || 0;
    const courage = target.courage == null ? 0 : target.courage;
    if (threat >= courage) {
      const broke = applyMorale(target, -50);
      if (broke) startFlee(target, 'hail', run);
      if (g) addSpark(g, target.x, target.y, 'rgba(255,195,107,0.85)', 3, 8);
      return {
        ok: true,
        enemy: target,
        intimidated: true,
        broke: broke,
        reason: broke ? '目标士气崩溃，正在撤离' : '警告生效，目标士气受挫',
      };
    }

    const maxM = target.maxMorale > 0 ? target.maxMorale : Math.max(1, target.morale);
    target.morale = clamp((target.morale || 0) + 10, 0, maxM);
    target.angry = true;
    target.target = 'player';
    target.fireT = Math.min(target.fireT || 0.5, 0.35);
    return {
      ok: false,
      enemy: target,
      intimidated: false,
      reason: '威慑不足，目标被激怒',
    };
  }

  function fleeCheck(run, g, dt, input) {
    if (!run || !g || !g.gate || !run.player) return false;
    ensureRun(run);
    if (run.fled) return true;
    const step = dt != null && isFinite(dt) ? clamp(dt, 0, 0.5) : 1 / 60;
    const p = run.player;
    const inp = input || lastInput || run.input || (g && g.input) || null;
    const near = dist(p.x, p.y, g.gate.x, g.gate.y) <= FLEE_RANGE;
    const held = inputDown(inp, 'KeyE');
    if (near && held && playerAlive(run)) {
      run.fleeT = (run.fleeT || 0) + step;
    } else {
      run.fleeT = Math.max(0, (run.fleeT || 0) - step * (held ? 1.2 : 2));
    }
    if (run.fleeT >= FLEE_TIME) {
      run.fleeT = FLEE_TIME;
      if (!run.fled && run.stats) run.stats.fled = (run.stats.fled || 0) + 1;
      run.fled = true;
      return true;
    }
    return false;
  }

  function outcome(run) {
    if (!run) return 'fighting';
    let res;
    if (run.fled) {
      res = 'fled';
    } else {
      const list = Array.isArray(run.enemies) ? run.enemies : [];
      let alive = 0;
      let anyFled = false;
      let anyMoraleDown = false;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e) continue;
        if (e.fled) anyFled = true;
        if (e.deadBy === 'morale') anyMoraleDown = true;
        if (!e.dead && !e.fled) alive++;
      }
      if (alive > 0) res = 'fighting';
      else if (anyFled || anyMoraleDown) res = 'driven';
      else res = 'cleared';
    }
    if (run.nodeState) run.nodeState.combat = res;
    return res;
  }

  /* ------------------------------------------------------------------ *
   * per-frame update
   * ------------------------------------------------------------------ */
  function update(run, g, dt, input) {
    if (!run || !run.player) return;
    ensureRun(run);
    const step = dt != null && isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
    lastInput = input || lastInput;
    lastDt = step > 0 ? step : (lastDt || 1 / 60);
    if (step <= 0) return;

    if (!Array.isArray(run.enemies)) run.enemies = [];
    if (!Array.isArray(run.projectiles)) run.projectiles = [];
    if (g) {
      g.enemies = run.enemies;
      g.projectiles = run.projectiles;
    }

    const ship = run.ship || {};
    const max = heatMaxOf(run);
    const cool = ship.heatCool != null ? ship.heatCool : DEFAULT_HEAT_COOL;
    // Contract: cooling applies every frame, even while firing or overheated.
    // (Baseline weaponHeat 8 < heatCool 14, so heat only builds with hotter weapons.)
    run.heat = clamp((run.heat || 0) - cool * step, 0, max);

    if ((run.overheat || 0) > 0) {
      run.overheat = Math.max(0, run.overheat - step);
    }
    run.overheatT = run.overheat || 0;

    if ((run.empCd || 0) > 0) run.empCd = Math.max(0, run.empCd - step);
    run.empCooldown = run.empCd || 0;

    if ((run.hitFlash || 0) > 0) run.hitFlash = Math.max(0, run.hitFlash - step * 3);
    if ((run._hitCd || 0) > 0) run._hitCd = Math.max(0, run._hitCd - step);
    if ((run.hudFlash || 0) > 0) run.hudFlash = Math.max(0, run.hudFlash - step * 2.2);
    if (run.lastHit) {
      run.lastHit.t -= step;
      if (run.lastHit.t <= 0) run.lastHit = null;
    }
    if (g && (g.shake || 0) > 0) g.shake = Math.max(0, g.shake - step * 18);
    if (run.empFx) {
      run.empFx.t -= step;
      if (run.empFx.t <= 0) {
        run.empFx = null;
        if (g) g.empFx = null;
      } else if (g) {
        g.empFx = run.empFx;
      }
    }

    updateProjectiles(run, g, step);
    fire(run, g, input, step);
    updateEnemies(run, g, step);
    const ns = run.nodeState;
    if (ns && (ns.objective === 'kill' || ns.objective === 'boss')) outcome(run);
  }

  /* ------------------------------------------------------------------ *
   * 2D overlay
   * ------------------------------------------------------------------ */
  function hasDriveTool(run, e) {
    const ship = run.ship || {};
    if (ship.hasEMP) return true;
    return ((ship.threat || 0) >= (e.courage || 0));
  }

  function drawUI(ctx, run, g) {
    if (!ctx || !run) return;
    const GL = window.SpacesongGL;
    if (!GL || typeof GL.project !== 'function') return;

    const canvas = ctx.canvas || {};
    const W = canvas.clientWidth || canvas.width || 1280;
    const H = canvas.clientHeight || canvas.height || 720;
    const p = run.player;
    const ship = run.ship || {};
    const list = Array.isArray(run.enemies) ? run.enemies : [];
    const projs = Array.isArray(run.projectiles) ? run.projectiles : [];
    const project = (x, y) => {
      try { return GL.project(x, y); } catch (e) { return null; }
    };

    ctx.save();
    ctx.textBaseline = 'middle';

    // ---- enemy bars -------------------------------------------------
    const placed = [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.dead || e.fled) continue;
      const sp = project(e.x, e.y);
      if (!sp || !sp.visible) continue;
      if (sp.x < 54 || sp.x > W - 54) continue;

      const isBoss = e.kind === 'boss';
      const bw = clamp(30 + (e.r || 16) * 0.95, 38, isBoss ? 118 : 82);
      let by = sp.y - (isBoss ? 64 : 36) - (e.r || 16) * 0.15;
      const alpha = e.state === 'flee' ? 0.72 : 1;
      const name = String(e.name || e.type || '敌人');
      ctx.font = '600 10px ui-monospace, Menlo, monospace';
      const nameW = Math.min(124, ctx.measureText(name).width + 10);
      const labelW = Math.max(bw, nameW);

      // 防重叠：同一片屏幕区域里的敌人标签向上错开
      for (let k = 0; k < 8; k++) {
        const hit = placed.some((r) => Math.abs(r.x - sp.x) < (r.w + labelW) * 0.5 && Math.abs(r.y - by) < 26);
        if (!hit) break;
        by -= 22;
      }
      by = Math.max(30, by);
      placed.push({ x: sp.x, y: by, w: labelW });

      const bx = sp.x - bw / 2;

      // name
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(4,10,16,0.72)';
      ctx.fillRect(sp.x - nameW / 2, by - 16, nameW, 13);
      ctx.fillStyle = e.kind === 'monster' ? '#ff9db5' : '#d8eefb';
      ctx.fillText(name, sp.x, by - 9.5);

      // hp bar
      ctx.fillStyle = 'rgba(3,9,15,0.78)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
      const hpPct = clamp((e.hp || 0) / Math.max(1, e.maxHp || 1), 0, 1);
      ctx.fillStyle = hpPct < 0.28 ? '#ff5470' : '#ff7c8e';
      ctx.fillRect(bx, by, bw * hpPct, 5);
      if (e.hitFlash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(bx, by, bw, 5);
      }

      // morale bar (driveable enemies only)
      if (e.maxMorale > 0) {
        const mPct = clamp((e.morale || 0) / e.maxMorale, 0, 1);
        ctx.fillStyle = 'rgba(3,9,15,0.78)';
        ctx.fillRect(bx, by + 6, bw, 3.5);
        ctx.fillStyle = '#ffb347';
        ctx.fillRect(bx, by + 6, bw * mPct, 3.5);
      }

      // status
      let status;
      let color;
      if (e.state === 'down') {
        status = '瘫痪 ' + Math.max(0, e.downT || 0).toFixed(1) + 's';
        color = '#ffcf6b';
      } else if (e.state === 'flee') {
        status = '撤离中';
        color = '#ffcf6b';
      } else if (!e.driveable) {
        status = '免疫';
        color = '#ff7c9c';
      } else if (hasDriveTool(run, e)) {
        status = '可驱离';
        color = '#8ff6b0';
      } else {
        status = '无手段';
        color = '#7f9bb4';
      }
      ctx.font = '9px ui-monospace, Menlo, monospace';
      ctx.fillStyle = color;
      ctx.fillText(status, sp.x, by + (e.maxMorale > 0 ? 16 : 12));
      ctx.globalAlpha = 1;
    }

    // ---- projectiles ------------------------------------------------
    ctx.lineWidth = 1.6;
    ctx.shadowBlur = 5;
    for (let i = 0; i < projs.length; i++) {
      const q = projs[i];
      if (!q || !isFinite(q.x) || !isFinite(q.y)) continue;
      const sp = project(q.x, q.y);
      if (!sp || !sp.visible) continue;
      const tail = project(q.x - (q.vx || 0) * 0.035, q.y - (q.vy || 0) * 0.035);
      const col = q.color || '#ffc36b';
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.beginPath();
      if (tail && tail.visible) {
        ctx.moveTo(tail.x, tail.y);
      } else {
        ctx.moveTo(sp.x - 2, sp.y);
      }
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // ---- EMP pulse --------------------------------------------------
    if (g && g.empFx && g.empFx.t > 0) {
      const c = project(g.empFx.x, g.empFx.y);
      const edge = project(g.empFx.x + g.empFx.r, g.empFx.y);
      if (c && c.visible && edge) {
        const k = 1 - clamp(g.empFx.t / (g.empFx.max || 0.55), 0, 1);
        ctx.globalAlpha = (1 - k) * 0.75;
        ctx.strokeStyle = '#7fe6ff';
        ctx.shadowColor = '#7fe6ff';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(2, Math.abs(edge.x - c.x) * (0.2 + k * 0.8)), 0, TAU);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }
    }

    // ---- lock warning ----------------------------------------------
    let locked = false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e && !e.dead && !e.fled && e.state === 'fight' && e.aiming) {
        locked = true;
        break;
      }
    }
    if (!locked && p) {
      for (let i = 0; i < projs.length; i++) {
        const q = projs[i];
        if (!q) continue;
        if (dist(q.x, q.y, p.x, p.y) > 340) continue;
        const toward = (p.x - q.x) * (q.vx || 0) + (p.y - q.y) * (q.vy || 0);
        if (toward > 0) { locked = true; break; }
      }
    }
    if (locked && p) {
      const pp = project(p.x, p.y);
      if (pp && pp.visible) {
        ctx.textAlign = 'center';
        ctx.font = '700 11px ui-monospace, Menlo, monospace';
        ctx.fillStyle = 'rgba(255,124,140,0.92)';
        ctx.shadowColor = 'rgba(255,90,110,0.8)';
        ctx.shadowBlur = 8;
        ctx.fillText('⚠ 敌方锁定', pp.x, pp.y - 74);
        ctx.shadowBlur = 0;
      }
    }

    // ---- overheat ---------------------------------------------------
    if ((run.overheat || 0) > 0) {
      ctx.textAlign = 'center';
      ctx.font = '600 11px ui-monospace, Menlo, monospace';
      ctx.fillStyle = 'rgba(255,124,156,0.9)';
      ctx.fillText('武器过热 ' + (run.overheat || 0).toFixed(1) + 's', W / 2, 64);
    }

    // ---- flee progress ---------------------------------------------
    if ((run.fleeT || 0) > 0) {
      const gate = g && g.gate;
      let gp = gate ? project(gate.x, gate.y) : null;
      const bx = gp && gp.visible ? clamp(gp.x, 90, W - 90) : W / 2;
      const by = gp && gp.visible ? clamp(gp.y - 92, 80, H - 100) : H - 96;
      const bwd = 148;
      const t = clamp(run.fleeT / FLEE_TIME, 0, 1);
      ctx.textAlign = 'center';
      ctx.font = '600 10px ui-monospace, Menlo, monospace';
      ctx.fillStyle = 'rgba(127,230,255,0.95)';
      ctx.fillText('撤离 ' + Math.min(FLEE_TIME, run.fleeT).toFixed(1) + 's / 2.0s', bx, by - 8);
      ctx.fillStyle = 'rgba(3,9,15,0.8)';
      ctx.fillRect(bx - bwd / 2, by, bwd, 7);
      ctx.fillStyle = '#7fe6ff';
      ctx.fillRect(bx - bwd / 2 + 1, by + 1, (bwd - 2) * t, 5);
      ctx.strokeStyle = 'rgba(127,230,255,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - bwd / 2 + 0.5, by + 0.5, bwd - 1, 6);
    }

    // ---- no drive-off tool hint ------------------------------------
    let toolEnemies = 0;
    let allTooBrave = true;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.dead || e.fled || !e.driveable) continue;
      toolEnemies++;
      if ((ship.threat || 0) >= (e.courage || 0)) allTooBrave = false;
    }
    if (!ship.hasEMP && toolEnemies > 0 && allTooBrave) {
      ctx.textAlign = 'right';
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.fillStyle = 'rgba(255,195,107,0.8)';
      ctx.fillText('无驱离手段', W - 24, H - 22);
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------ *
   * export
   * ------------------------------------------------------------------ */
  R.Combat = {
    populate: populate,
    update: update,
    fire: fire,
    tryEMP: tryEMP,
    hail: hail,
    fleeCheck: fleeCheck,
    outcome: outcome,
    drawUI: drawUI,
    ENEMIES: ENEMIES,
    addProjectile: addProjectile,
  };
})();
