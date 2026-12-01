/* SPACESONG ROGUE — per-node world generation */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;

  const ARENA = 2600;
  const START = { x: 1300, y: 2180 };
  const EXIT = { x: 1300, y: 360 };
  const STATION = { x: 1300, y: 980 };

  function makeAst(rnd, x, y, r) {
    const n = 8 + ((rnd() * 5) | 0);
    const pts = [];
    for (let i = 0; i < n; i++) {
      pts.push({ a: (i / n) * U.TAU + (rnd() - 0.5) * 0.32, r: r * (0.72 + rnd() * 0.5) });
    }
    return {
      x, y, r, pts,
      rot: rnd() * U.TAU,
      spin: (rnd() - 0.5) * 0.44,
      vx: (rnd() - 0.5) * 18,
      vy: (rnd() - 0.5) * 18,
      ore: (rnd() * 4) | 0,
      prog: 0,
    };
  }

  function build(run, node, rnd) {
    const p = run.player;
    const stars = run.ship || {};
    p.x = START.x;
    p.y = START.y;
    p.vx = 0;
    p.vy = 0;
    p.angle = -Math.PI / 2;
    p.yawRate = 0;
    p.thrusting = false;
    p.boosting = false;
    p.hullMax = stars.hullMax || p.hullMax || 100;
    p.fuelMax = stars.fuelMax || p.fuelMax || 100;
    p.hull = Math.min(p.hull, p.hullMax);
    p.fuel = Math.max(p.fuel, Math.min(p.fuelMax, 15));

    const g = {
      mode: 'playing',
      t: 0,
      arena: ARENA,
      player: p,
      ast: [],
      stations: [],
      beacons: [],
      wraiths: [],
      shards: [],
      gate: { x: EXIT.x, y: EXIT.y, r: 152, open: false, rot: rnd() * U.TAU, phase: rnd() * U.TAU, prog: 0, simple: node.type !== 'boss' },
      derelicts: [],
      pickups: [],
      parts: [],
      rings: [],
      enemies: run.enemies,
      projectiles: run.projectiles,
      node,
      nodeType: node.type,
    };
    g.exit = g.gate;
    run.g = g;
    run.enemies.length = 0;
    run.projectiles.length = 0;

    const station = node.type === 'rest' || node.type === 'shop' ? STATION : null;

    const far = (x, y, r) => {
      if (U.dist(x, y, START.x, START.y) < 330 + r) return false;
      if (U.dist(x, y, EXIT.x, EXIT.y) < 280 + r) return false;
      if (station && U.dist(x, y, station.x, station.y) < 280 + r) return false;
      for (const a of g.ast) if (U.dist(x, y, a.x, a.y) < a.r + r + 24) return false;
      return true;
    };

    const astCount = node.type === 'gather' ? 5 : node.type === 'boss' ? 5 : node.type === 'rest' || node.type === 'shop' ? 4 : 6;
    for (let i = 0; i < astCount; i++) {
      let x = 0, y = 0, r = 26 + rnd() * 54;
      let ok = false;
      for (let k = 0; k < 80; k++) {
        x = 220 + rnd() * (ARENA - 440);
        y = 240 + rnd() * (ARENA - 480);
        if (far(x, y, r)) { ok = true; break; }
      }
      if (!ok) continue;
      g.ast.push(makeAst(rnd, x, y, r));
    }

    // 冰晶 = 节点燃料补给
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 40; k++) {
        const x = 220 + rnd() * (ARENA - 440);
        const y = 220 + rnd() * (ARENA - 440);
        if (!far(x, y, 30)) continue;
        g.shards.push({ x, y, phase: rnd() * U.TAU, taken: false });
        break;
      }
    }

    if (station) {
      g.stations.push({ x: station.x, y: station.y, r: 74, rot: rnd() * U.TAU, name: 'RELAY-9' });
    }

    if (node.type === 'gather') {
      const spots = [
        { x: 850, y: 1420 }, { x: 1720, y: 1460 }, { x: 1300, y: 960 },
      ];
      for (const s of spots) {
        g.derelicts.push({ x: s.x, y: s.y, rot: rnd() * U.TAU, looted: false, phase: rnd() * U.TAU, qte: true, used: false });
      }
    } else if (node.type === 'event') {
      g.derelicts.push({ x: 1300, y: 1040, rot: rnd() * U.TAU, looted: false, phase: rnd() * U.TAU, event: true, used: false });
    } else if (node.type === 'combat' || node.type === 'elite' || node.type === 'boss') {
      g.derelicts.push({ x: 700 + rnd() * 500, y: 1300 + rnd() * 300, rot: rnd() * U.TAU, looted: false, phase: rnd() * U.TAU });
    }

    const objective =
      node.type === 'combat' || node.type === 'elite' ? 'kill'
        : node.type === 'boss' ? 'boss'
          : node.type === 'gather' ? 'gather'
            : node.type === 'event' ? 'event'
              : 'dock';

    run.nodeState = {
      objective,
      progress: 0,
      total: node.type === 'gather' ? 3 : 1,
      exitOpen: node.type === 'rest' || node.type === 'shop',
      combat: null,
      gathered: 0,
      qteTargets: g.derelicts.filter((d) => d.qte),
      eventDone: false,
      docked: false,
    };

    if (R.Combat && R.Combat.populate) {
      try {
        R.Combat.populate(run, g, node, rnd);
        if (run.nodeState.objective === 'kill' || run.nodeState.objective === 'boss') {
          run.nodeState.total = Math.max(1, run.enemies.length);
        }
      } catch (err) {
        console.error('[rogue] combat populate failed', err);
      }
    }
    return g;
  }

  R.World = { build, ARENA, START, EXIT, STATION };
})();
