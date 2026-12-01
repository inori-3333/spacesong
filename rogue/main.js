/* SPACESONG ROGUE — bootstrap, main loop, run flow */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  const QUERY = new URLSearchParams(location.search);

  const hudCanvas = document.getElementById('hud');
  const ctx = hudCanvas.getContext('2d');
  const view = { w: window.innerWidth, h: window.innerHeight, dpr: Math.min(window.devicePixelRatio || 1, 2) };

  const GL = window.SpacesongGL;
  let GL_OK = !!(GL && GL.supported);
  let mode = 'title';
  let run = null;
  let meta = null;
  let menuT = 0;
  let last = performance.now();
  let nodeRnd = Math.random;

  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, seen: false },
    thrustBtn: false,
    fire: false,
    aimMode: 'mouse',
  };

  const GAME_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyF', 'KeyH', 'KeyJ', 'KeyM',
    'Space', 'ShiftLeft', 'ShiftRight',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ]);

  const CFG = {
    thrustAccel: 225,
    thrustDrain: 3.0,
    boostMul: 2.05,
    boostDrain: 10,
    maxSpeed: 335,
    boostSpeed: 520,
    drag: 0.13,
    turnMax: 2.7,
    turnResponse: 13,
  };

  function clamp(v, a, b) { return U.clamp(v, a, b); }
  function toast(text, cls) { if (R.UI) R.UI.toast(text, cls); }

  /* ------------------------------------------------------------------ *
   * canvas / resize
   * ------------------------------------------------------------------ */
  function resize() {
    view.w = window.innerWidth;
    view.h = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    hudCanvas.width = Math.max(1, Math.round(view.w * view.dpr));
    hudCanvas.height = Math.max(1, Math.round(view.h * view.dpr));
    hudCanvas.style.width = view.w + 'px';
    hudCanvas.style.height = view.h + 'px';
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    if (GL_OK && GL.resize) GL.resize();
  }
  window.addEventListener('resize', resize);

  /* ------------------------------------------------------------------ *
   * input
   * ------------------------------------------------------------------ */
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (R.Audio) R.Audio.init();
    if (e.code === 'KeyM') {
      const m = R.Audio ? R.Audio.toggleMute() : false;
      toast(m ? '声音关闭' : '声音开启');
      return;
    }
    if (R.QTE && R.QTE.active && R.QTE.active() && R.QTE.key(e.code)) {
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      if (R.QTE && R.QTE.active && R.QTE.active()) { R.QTE.cancel(); e.preventDefault(); return; }
      if (mode === 'playing') pause();
      else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'playing') return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    input.keys.add(e.code);
    if (e.code === 'KeyF') input.fire = true;
    if (e.code === 'KeyE') doInteract();
    if (e.code === 'KeyQ') doEMP();
    if (e.code === 'KeyH') doHail();
    if (e.code === 'KeyJ') doJettison();
  });

  window.addEventListener('keyup', (e) => {
    if (R.QTE && R.QTE.active && R.QTE.active() && R.QTE.keyUp) R.QTE.keyUp(e.code);
    input.keys.delete(e.code);
    if (e.code === 'KeyF') input.fire = false;
  });

  window.addEventListener('blur', () => {
    input.keys.clear();
    input.thrustBtn = false;
    input.fire = false;
  });

  document.addEventListener('pointermove', (e) => {
    input.mouse.x = e.clientX;
    input.mouse.y = e.clientY;
    input.mouse.seen = true;
  });

  document.addEventListener('pointerdown', (e) => {
    if (R.Audio) R.Audio.init();
    if (R.QTE && R.QTE.active && R.QTE.active() && R.QTE.click()) {
      e.preventDefault();
      return;
    }
    if (mode !== 'playing') return;
    if (e.button === 0) input.thrustBtn = true;
    if (e.button === 2) input.fire = true;
  });

  window.addEventListener('pointerup', (e) => {
    if (e.button === 0) input.thrustBtn = false;
    if (e.button === 2) input.fire = false;
  });

  window.addEventListener('contextmenu', (e) => e.preventDefault());

  function steerFromMouse() {
    if (!input.mouse.seen) return 0;
    const nx = (input.mouse.x - view.w * 0.5) / Math.max(1, view.w * 0.5);
    const dead = 0.08;
    const a = Math.abs(nx);
    if (a <= dead) return 0;
    const t = Math.min(1, (a - dead) / (0.94 - dead));
    return Math.sign(nx) * Math.pow(t, 1.35);
  }

  function recenterSteer() {
    input.mouse.x = view.w / 2;
    input.mouse.y = view.h / 2;
    input.mouse.seen = true;
    input.aimMode = 'mouse';
  }

  /* ------------------------------------------------------------------ *
   * mode / flow
   * ------------------------------------------------------------------ */
  function setMode(m) {
    mode = m;
    if (run && run.g) run.g.mode = m === 'playing' || m === 'qte' ? 'playing' : 'paused';
    if (m !== 'playing' && m !== 'qte') {
      input.keys.clear();
      input.thrustBtn = false;
      input.fire = false;
      if (run && run.player) {
        run.player.thrusting = false;
        run.player.boosting = false;
        run.player.firing = false;
      }
      if (R.Audio) { R.Audio.setEngine(false, false, 0); R.Audio.laser(false); }
    }
  }

  function boot() {
    resize();
    meta = R.Meta && R.Meta.load ? R.Meta.load() : null;
    const uiRoot = document.getElementById('ui');
    if (uiRoot) uiRoot.addEventListener('click', (e) => { if (e.target.closest('button') && R.Audio) R.Audio.ui(); });
    if (R.UI) {
      R.UI.init({
        titleStart: openShipyard,
        title: toTitle,
        resume,
        abandon: () => endRun(false, '放弃航行'),
        end: toShipyard,
        skipReward: () => {
          if (!run || run._rewardPicked) return;
          run._rewardPicked = true;
          advance();
        },
        uninstallModule: (id) => {
          if (!run || !R.Modules || !R.Modules.uninstall) return;
          const out = R.Modules.uninstall(run, id);
          if (out && out.ok) {
            run.player.modules = run.modules;
            run.cargoCap = run.ship.cargoCap;
            if (mode === 'rest') run.restActions = makeRestActions();
            const def = R.Modules.get(id);
            toast(`已卸下 ${def ? def.name : id} 至货舱`, '');
          } else if (out && out.reason) {
            toast(out.reason, 'rose');
          }
        },
        sellModule: (id, idx) => {
          if (!run || !R.Modules || !R.Modules.get) return;
          const def = R.Modules.get(id);
          if (!def) return;
          const inv = run.inventory || [];
          const at = typeof idx === 'number' && inv[idx] === id ? idx : inv.indexOf(id);
          if (at < 0) return;
          inv.splice(at, 1);
          const gain = R.Modules.sellPrice ? R.Modules.sellPrice(def) : 10;
          run.scrap += gain;
          if (R.Audio) R.Audio.blip(740);
          toast(`已回收 ${def.name} +${gain} 废料`, 'amber');
        },
        restartRun: () => {
          if (!meta) return;
          launch({
            hullId: meta.lastHull || 'tug',
            moduleId: meta.lastModule || 'cargo',
            perkId: meta.lastPerk || null,
          });
        },
      });
      if (GL_OK && GL.setMenuStage) GL.setMenuStage('title');
      R.UI.showTitle(meta);
    }
    if (GL_OK) {
      try {
        GL.init({ view, world: 2600 });
      } catch (err) {
        console.error(err);
        GL_OK = false;
      }
    }
    if (!GL_OK) {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:#02040a;color:#cfe6f6;font:14px/1.8 ui-monospace,Menlo,monospace;text-align:center;padding:24px;';
      d.innerHTML = '<div><b style="color:#ffc36b">需要 WebGL2</b><br>这个版本需要最新版 Chrome / Safari / Edge，并开启硬件加速。</div>';
      document.body.appendChild(d);
      return;
    }
    if (QUERY.has('autostart')) {
      const seed = parseInt(QUERY.get('seed'), 10);
      launch({
        hullId: QUERY.get('hull') || 'tug',
        moduleId: QUERY.get('module') || 'cargo',
        perkId: QUERY.get('perk') || null,
        seed: Number.isFinite(seed) ? seed : (Math.random() * 1e9) | 0,
      });
      const test = QUERY.get('test');
      const uiPreview = QUERY.get('ui');
      if (uiPreview) previewUIState(uiPreview);
      else if (test) startTestNode(test);
    }
  }

  function previewUIState(kind) {
    if (!run) return;
    const clearToasts = () => {
      const tl = document.getElementById('toast-layer');
      if (tl) U.clear(tl);
    };
    if (kind === 'shipyard') { openShipyard(); clearToasts(); return; }
    if (kind === 'map') { showMap(); clearToasts(); return; }
    if (kind === 'end') {
      const z0 = run.map && run.map.zones && run.map.zones[0];
      if (z0 && (!run.path || !run.path.length)) {
        run.path = [z0.rows[0][0], z0.rows[1][0], z0.rows[2][0], z0.rows[8][0]].filter(Boolean);
      }
      run.stats.nodes = 5;
      run.stats.kills = 4;
      run.stats.driven = 2;
      run.stats.time = 642;
      run.data += 35;
      run.scrap = 28;
      endRun(true, '穿过风暴');
      clearToasts();
      return;
    }
    if (kind === 'shop' || kind === 'rest' || kind === 'event') {
      startTestNode(kind);
      clearToasts();
      run.scrap = 55;
      run.ore = 3;
      run.player.hull = Math.round(run.player.hullMax * 0.65);
      run.player.fuel = Math.round(run.player.fuelMax * 0.58);
      if (run.inventory.indexOf('laser') < 0) run.inventory.push('laser');
      if (kind === 'event') openEvent();
      else openStation(kind);
      return;
    }
    if (kind === 'reward') {
      startTestNode('combat');
      clearToasts();
      run.scrap = 24;
      run.ore = 2;
      run.nodeState.combat = 'cleared';
      run.nodeState.exitOpen = true;
      finishNode();
    }
  }

  function openShipyard() {
    if (!R.Meta || !R.Meta.HULLS) { toast('船坞数据未加载', 'rose'); return; }
    setMode('shipyard');
    if (GL_OK) {
      if (GL.setMenuStage) GL.setMenuStage('shipyard', { hullId: (meta && meta.lastHull) || 'tug', modules: [(meta && meta.lastModule) || 'cargo'] });
      else if (GL.showMenu) GL.showMenu();
    }
    R.UI.showShipyard(meta, launch);
  }

  function toTitle() {
    run = null;
    setMode('title');
    if (GL_OK) {
      if (GL.setMenuStage) GL.setMenuStage('title');
      else if (GL.showMenu) GL.showMenu();
    }
    R.UI.showTitle(meta);
  }

  function toShipyard() {
    run = null;
    setMode('shipyard');
    if (GL_OK) {
      if (GL.setMenuStage) GL.setMenuStage('shipyard', { hullId: (meta && meta.lastHull) || 'tug', modules: [(meta && meta.lastModule) || 'cargo'] });
      else if (GL.showMenu) GL.showMenu();
    }
    R.UI.showShipyard(meta, launch);
  }

  function launch(opts) {
    if (!R.Meta || !R.Meta.makeRun || !R.Map) { toast('肉鸽数据未加载', 'rose'); return; }
    const o = Object.assign({ seed: (Math.random() * 1e9) | 0 }, opts || {});
    run = R.Meta.makeRun(meta, o);
    run.map = R.Map.generate(run.seed);
    run.zone = 0;
    run.row = 0;
    run.node = null;
    run.path = [];
    run.cargoCap = run.ship.cargoCap;
    run.heat = 0;
    run.overheat = 0;
    run.fleeT = 0;
    run.shopStock = null;
    run.g = null;
    recenterSteer();
    showMap();
  }

  function showMap() {
    if (!run || !run.map) return;
    let choices = run.node ? R.Map.choices(run) : R.Map.entry(run);
    if (!choices || !choices.length) {
      if (R.Map.nextZone(run)) choices = R.Map.entry(run);
      else { endRun(true, '穿过风暴'); return; }
    }
    setMode('map');
    if (run.g) run.g.mode = 'paused';
    if (GL_OK && GL.setMenuStage) GL.setMenuStage('map');
    R.UI.showMap(run, choices, onPickNode);
  }

  function onPickNode(node) {
    if (!run || !node) return;
    const choices = run.node ? R.Map.choices(run) : R.Map.entry(run);
    if (choices.indexOf(node) < 0) return;
    R.Map.enter(run, node);
    enterNode(node);
  }

  function enterNode(node) {
    const seed = (run.seed ^ node.seed ^ (node.row * 7919) ^ (run.zone * 104729)) >>> 0;
    nodeRnd = U.mulberry32(seed);
    run.ship = R.Modules ? R.Modules.compute(run) : run.ship;
    run.cargoCap = run.ship.cargoCap;
    run.player.hullMax = run.ship.hullMax;
    run.player.fuelMax = run.ship.fuelMax;
    run.heat = 0;
    run.overheat = 0;
    run.fleeT = 0;
    run.hudFlash = 0;
    run.shopStock = null;
    run.player.modules = run.modules;
    const g = R.World.build(run, node, nodeRnd);
    run.g = g;
    if (GL_OK) GL.buildWorld(g);
    setMode('playing');
    R.UI.hide();
    recenterSteer();
    run.stats.nodes += 1;
    const labels = {
      combat: '遭遇战。W 推进 / S 减速 / F 开火；打不过就飞向星门按住 E 撤离。',
      elite: '精英目标。打不过就跑。',
      boss: '星区旗舰。没有退路。',
      gather: '打捞点。飞近残骸按 E，完成 QTE。',
      rest: '休整站。飞近空间站按 E。',
      shop: '交易站。飞近空间站按 E。',
      event: '未知信号。飞近残骸按 E。',
    };
    toast(labels[node.type] || node.name, node.type === 'boss' ? 'rose' : '');
  }

  function startTestNode(type) {
    if (!run) return;
    const node = { id: 'test', zone: run.zone, row: 1, col: 1, type, seed: 4242, next: [], prev: [], visited: false, name: type, icon: '?' };
    R.Map.enter(run, node);
    enterNode(node);
  }

  function pause() {
    if (mode !== 'playing') return;
    setMode('paused');
    if (R.UI && R.UI.showPause) R.UI.showPause(run);
  }

  function resume() {
    if (mode !== 'paused') return;
    setMode('playing');
    R.UI.hide();
    recenterSteer();
  }

  /* ------------------------------------------------------------------ *
   * player / world update
   * ------------------------------------------------------------------ */
  function updatePlayer(dt) {
    const p = run.player;
    const A = input.keys.has('KeyA') || input.keys.has('ArrowLeft');
    const D = input.keys.has('KeyD') || input.keys.has('ArrowRight');
    let steer = 0;
    if (A || D) steer = (D ? 1 : 0) - (A ? 1 : 0);
    else steer = steerFromMouse();
    p.steer = steer;
    const targetRate = steer * CFG.turnMax;
    p.yawRate += (targetRate - p.yawRate) * (1 - Math.exp(-CFG.turnResponse * dt));
    p.angle = U.wrapAngle(p.angle + p.yawRate * dt);

    const boostKey = input.keys.has('Space') || input.keys.has('ShiftLeft');
    const forward = input.keys.has('KeyW') || input.keys.has('ArrowUp') || input.thrustBtn;
    const back = input.keys.has('KeyS') || input.keys.has('ArrowDown');
    const boost = boostKey && forward && p.fuel > 0;
    p.thrusting = forward && p.fuel > 0;
    p.boosting = boost;
    p.firing = !!input.fire && !(run.overheat > 0) && run.heat < (run.ship.heatMax || 100) - 0.5;
    if (R.Audio) {
      R.Audio.setEngine(p.thrusting, p.boosting, Math.hypot(p.vx, p.vy));
      if (run._laserOn !== p.firing) { run._laserOn = p.firing; R.Audio.laser(p.firing); }
    }

    const cargoPenalty = 1 - Math.min(0.32, (run.ore || 0) * 0.025);
    const thrustFactor = (run.ship.thrust || 225) / 225;
    if (p.thrusting) {
      const acc = CFG.thrustAccel * (boost ? CFG.boostMul : 1) * thrustFactor * cargoPenalty;
      p.vx += Math.cos(p.angle) * acc * dt;
      p.vy += Math.sin(p.angle) * acc * dt;
      p.fuel = Math.max(0, p.fuel - (boost ? CFG.boostDrain : CFG.thrustDrain) * dt);
      if (Math.random() < (boost ? 0.9 : 0.45)) spawnExhaust(boost);
    } else if (back && p.fuel > 0.5) {
      p.vx -= Math.cos(p.angle) * CFG.thrustAccel * 0.55 * thrustFactor * dt;
      p.vy -= Math.sin(p.angle) * CFG.thrustAccel * 0.55 * thrustFactor * dt;
      p.fuel = Math.max(0, p.fuel - CFG.thrustDrain * 0.55 * dt);
      if (Math.random() < 0.18) spawnExhaust(false, true);
    }

    const damp = Math.exp(-CFG.drag * dt);
    p.vx *= damp;
    p.vy *= damp;
    const sp = Math.hypot(p.vx, p.vy);
    const cap = boost ? CFG.boostSpeed : CFG.maxSpeed;
    if (sp > cap && (p.thrusting || back)) {
      const f = Math.max(cap, sp - 1100 * dt) / sp;
      p.vx *= f;
      p.vy *= f;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const edge = 40;
    if (p.x < edge) { p.x = edge; p.vx = Math.abs(p.vx) * 0.3; }
    if (p.x > 2600 - edge) { p.x = 2600 - edge; p.vx = -Math.abs(p.vx) * 0.3; }
    if (p.y < edge) { p.y = edge; p.vy = Math.abs(p.vy) * 0.3; }
    if (p.y > 2600 - edge) { p.y = 2600 - edge; p.vy = -Math.abs(p.vy) * 0.3; }

  }

  function spawnExhaust(boost, back) {
    const g = run.g, p = run.player;
    if (!g) return;
    const a = p.angle + (back ? 0 : Math.PI);
    for (let i = 0; i < (boost ? 2 : 1); i++) {
      g.parts.push({
        x: p.x + Math.cos(a) * 15 + (Math.random() - 0.5) * 8,
        y: p.y + Math.sin(a) * 15 + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * (40 + Math.random() * 110) + p.vx * 0.18,
        vy: Math.sin(a) * (40 + Math.random() * 110) + p.vy * 0.18,
        life: 0.35 + Math.random() * 0.2, max: 0.55,
        size: 1.2 + Math.random() * (boost ? 3 : 2),
        col: boost ? 'rgba(186,150,255,0.9)' : 'rgba(122,226,255,0.85)',
      });
    }
  }

  function updateAsteroids(dt) {
    const g = run.g, p = run.player;
    for (const a of g.ast) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.spin * dt;
      if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx); }
      if (a.x > 2600 - a.r) { a.x = 2600 - a.r; a.vx = -Math.abs(a.vx); }
      if (a.y < a.r) { a.y = a.r; a.vy = Math.abs(a.vy); }
      if (a.y > 2600 - a.r) { a.y = 2600 - a.r; a.vy = -Math.abs(a.vy); }
      const d = U.dist(a.x, a.y, p.x, p.y);
      const minD = a.r + 15;
      if (d < minD) {
        const nx = (p.x - a.x) / (d || 1);
        const ny = (p.y - a.y) / (d || 1);
        p.x = a.x + nx * minD;
        p.y = a.y + ny * minD;
        const rel = p.vx * nx + p.vy * ny;
        if (rel < 0) {
          p.vx -= rel * nx * 1.7;
          p.vy -= rel * ny * 1.7;
          const impact = -rel;
          if (impact > 65) {
            damagePlayer(Math.max(0, (impact - 75) * 0.09), impact > 190);
            for (let i = 0; i < 5; i++) {
              g.parts.push({
                x: p.x, y: p.y,
                vx: (Math.random() - 0.5) * 240, vy: (Math.random() - 0.5) * 240,
                life: 0.4 + Math.random() * 0.2, max: 0.6,
                size: 1 + Math.random() * 2,
                col: 'rgba(200,220,255,0.8)',
              });
            }
          }
        }
      }
    }
  }

  function updateShards(dt) {
    const g = run.g, p = run.player;
    for (const s of g.shards) {
      if (s.taken) continue;
      if (U.dist(s.x, s.y, p.x, p.y) < 42) {
        s.taken = true;
        p.fuel = Math.min(p.fuelMax, p.fuel + 14);
        g.rings.push({ x: s.x, y: s.y, r0: 6, r1: 90, life: 0.6, max: 0.6, col: 'rgba(140,240,255,0.5)', width: 2 });
        toast('+14 燃料', '');
      }
    }
  }

  function updateFX(dt) {
    const g = run.g;
    for (const q of g.parts) {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const d = Math.exp(-1.8 * dt);
      q.vx *= d;
      q.vy *= d;
    }
    g.parts = g.parts.filter((q) => q.life > 0);
    for (const r of g.rings) r.life -= dt;
    g.rings = g.rings.filter((r) => r.life > 0);
    for (const it of g.pickups) {
      it.life -= dt;
      it.spin += dt * 1.7;
      const d = U.dist(it.x, it.y, run.player.x, run.player.y);
      if (it.noPickup) {
        it.vx *= Math.exp(-1.05 * dt);
        it.vy *= Math.exp(-1.05 * dt);
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        continue;
      }
      if (d < 220) {
        const a = Math.atan2(run.player.y - it.y, run.player.x - it.x);
        it.vx += Math.cos(a) * 420 * dt;
        it.vy += Math.sin(a) * 420 * dt;
      }
      it.vx *= Math.exp(-1.05 * dt);
      it.vy *= Math.exp(-1.05 * dt);
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      if (d < 26) {
        if (it.kind === 'ore') { run.ore = Math.min(run.cargoCap, run.ore + 1); toast('+1 矿石', ''); }
        else { run.player.fuel = Math.min(run.player.fuelMax, run.player.fuel + 10); toast('+10 燃料', ''); }
        it.life = 0;
      }
    }
    g.pickups = g.pickups.filter((it) => it.life > 0);
    g.gate.rot += dt * (g.gate.open ? 0.5 : 0.12);
    g.gate.phase += dt;
    for (const s of g.stations) s.rot += dt * 0.12;
    for (const d of g.derelicts) d.phase += dt;
  }

  function damagePlayer(amount, strong) {
    if (!run || amount <= 0) return;
    const p = run.player;
    p.hull -= amount;
    if (R.Audio) R.Audio.hit();
    run.hudFlash = Math.min(1, (run.hudFlash || 0) + (strong ? 0.55 : 0.2));
    if (strong) toast('船体受损', 'rose');
    if (p.hull <= 0) endRun(false, '船体解体');
  }

  function updatePrompt() {
    const ns = run.nodeState, p = run.player, g = run.g;
    if (!ns || !g) { run.hudPrompt = ''; return; }
    if (g.gate.open && U.dist(p.x, p.y, g.gate.x, g.gate.y) < g.gate.r * 1.0) {
      run.hudPrompt = 'E 进入星门';
      return;
    }
    if (ns.objective === 'gather' && !ns.exitOpen) {
      const t = nearestQteTarget(190);
      run.hudPrompt = t ? 'E 打捞残骸 · 开始 QTE' : '飞近残骸，按 E 打捞';
      return;
    }
    if (ns.objective === 'dock') {
      const st = nearestStation(260);
      run.hudPrompt = st ? 'E 对接空间站' : '飞近空间站，按 E 对接';
      return;
    }
    if (ns.objective === 'event') {
      const d = nearestEvent(200);
      run.hudPrompt = d ? 'E 调查信号' : '飞近残骸，按 E 调查';
      return;
    }
    if (ns.objective === 'kill' || ns.objective === 'boss') {
      const canDrive = run.ship.hasEMP || (run.ship.threat || 0) >= 3;
      if (ns.objective === 'boss') {
        run.hudPrompt = '旗舰封锁航道 · F 开火 · S 减速 · J 抛货';
      } else {
        run.hudPrompt = canDrive
          ? 'F 开火 · S 减速 · Q EMP · H 警告 · J 抛货'
          : '无驱离手段 · 飞向星门按住 E 撤离（损失半数货物）';
      }
      return;
    }
    run.hudPrompt = 'W 推进 · Space 加力';
  }

  function nearestQteTarget(range) {
    const g = run.g, p = run.player;
    let best = null, bd = range;
    for (const d of g.derelicts) {
      if (!d.qte || d.used) continue;
      const dd = U.dist(d.x, d.y, p.x, p.y);
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }

  function nearestEvent(range) {
    const g = run.g, p = run.player;
    for (const d of g.derelicts) {
      if (!d.event || d.used) continue;
      if (U.dist(d.x, d.y, p.x, p.y) < range) return d;
    }
    return null;
  }

  function nearestStation(range) {
    const g = run.g, p = run.player;
    for (const s of g.stations) if (U.dist(s.x, s.y, p.x, p.y) < range) return s;
    return null;
  }

  function update(dt) {
    if (!run || !run.g) return;
    run.g.t += dt;
    run.stats.time += dt;
    run.hudFlash = Math.max(0, (run.hudFlash || 0) - dt * 2.6);
    updatePlayer(dt);
    updateAsteroids(dt);
    updateShards(dt);
    updateFX(dt);
    if (R.Combat) {
      if (R.Combat.update) R.Combat.update(run, run.g, dt, input);
      if (R.Combat.fleeCheck) R.Combat.fleeCheck(run, run.g, dt, input);
    }
    if (run.fled && run.node && run.node.type === 'boss') {
      run.fled = false;
      run.fleeT = 0;
      if (!run.fleeWarnT || run.fleeWarnT <= 0) {
        run.fleeWarnT = 2.4;
        toast('旗舰封锁了航道 · 无法撤离', 'rose');
      }
    }
    if (run.fleeWarnT > 0) run.fleeWarnT -= dt;
    if (R.Audio && run.stats.kills > (run._lastKills || 0)) {
      run._lastKills = run.stats.kills;
      R.Audio.explode();
    }
    checkNodeState();
    if (run.player.hull <= 0) { endRun(false, '船体解体'); return; }
    checkGate();
    updatePrompt();
    input.pressed.clear();
  }

  function checkNodeState() {
    const ns = run.nodeState, g = run.g;
    if (!ns || ns.exitOpen) return;
    if (ns.objective === 'kill' || ns.objective === 'boss') {
      if (!R.Combat || !R.Combat.outcome) return;
      const out = R.Combat.outcome(run);
      if (out === 'cleared' || out === 'driven') {
        ns.combat = out;
        ns.exitOpen = true;
        g.gate.open = true;
        toast(out === 'driven' ? '敌人被驱离 · 星门开启' : '目标清除 · 星门开启', 'amber');
      } else if (out === 'fled') {
        ns.combat = 'fled';
        ns.exitOpen = true;
        g.gate.open = true;
        toast('已脱离战斗', '');
      }
    } else if (ns.objective === 'gather') {
      if (ns.gathered >= ns.total) {
        ns.exitOpen = true;
        g.gate.open = true;
        toast('打捞完成 · 星门开启', 'amber');
      }
    } else if (ns.objective === 'event' && ns.eventDone) {
      ns.exitOpen = true;
      g.gate.open = true;
    }
  }

  function checkGate() {
    const g = run.g, p = run.player;
    if (!g.gate.open) return;
    if (U.dist(p.x, p.y, g.gate.x, g.gate.y) < g.gate.r * 0.62) finishNode();
  }

  /* ------------------------------------------------------------------ *
   * interactions
   * ------------------------------------------------------------------ */
  function doInteract() {
    if (!run || !run.g) return;
    const g = run.g, ns = run.nodeState;
    if (g.gate.open && U.dist(run.player.x, run.player.y, g.gate.x, g.gate.y) < g.gate.r * 1.0) {
      finishNode();
      return;
    }
    if (ns.objective === 'gather' && !ns.exitOpen) {
      const t = nearestQteTarget(190);
      if (t) { startGatherQTE(t); return; }
    }
    if (ns.objective === 'dock') {
      if (nearestStation(260)) { openStation(run.node.type === 'rest' ? 'rest' : 'shop'); return; }
    }
    if (ns.objective === 'event' && !ns.eventDone) {
      if (nearestEvent(200)) { openEvent(); return; }
    }
  }

  function startGatherQTE(target) {
    if (!R.QTE || !R.QTE.start) return;
    const count = run.nodeState.gathered;
    const spec = count === 0
      ? { type: 'timing', beats: 3, title: '谐振锁定', subtitle: '在环进入亮区时按 Space' }
      : count === 1
        ? { type: 'hold', beats: 1, title: '牵引张力', subtitle: '按住 E，在绿区松手' }
        : { type: 'rhythm', beats: 3, title: '切割序列', subtitle: '按顺序按下提示键' };
    const pr = GL_OK && GL.project ? GL.project(target.x, target.y) : null;
    const x = pr && !pr.behind ? pr.x : view.w / 2;
    const y = pr && !pr.behind ? pr.y : view.h / 2;
    const difficulty = 1 + (run.zone * 0.08);
    run.heat = Math.min(run.ship.heatMax, run.heat + 6);
    if (R.Audio) R.Audio.qteStart(spec.type);
    UIHide();
    setMode('qte');
    R.QTE.start({
      type: spec.type, beats: spec.beats, title: spec.title, subtitle: spec.subtitle,
      difficulty, x, y,
      onDone: (res) => {
        setMode('playing');
        const q = res && !res.canceled ? res.quality : 0;
        if (R.Audio) R.Audio.qteResult(q);
        const perkQ = run.perk && run.perk.effect && run.perk.effect.gatherQuality || 0;
        const perkOre = run.perk && run.perk.effect && run.perk.effect.oreBonus || 0;
        const qq = U.clamp(q + perkQ, 0, 1);
        const gain = Math.max(0, Math.round(2 + qq * 4 + perkOre));
        run.ore = Math.min(run.cargoCap, run.ore + gain);
        run.heat = Math.min(run.ship.heatMax, run.heat + (1 - qq) * 12);
        target.used = true;
        target.looted = true;
        run.nodeState.gathered += 1;
        run.stats.mined += gain;
        if (run.g) {
          run.g.rings.push({ x: target.x, y: target.y, r0: 20, r1: 220, life: 0.7, max: 0.7, col: 'rgba(127,230,255,0.55)', width: 3 });
          for (let i = 0; i < 6; i++) {
            run.g.parts.push({
              x: target.x, y: target.y,
              vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 150,
              life: 0.5, max: 0.6, size: 1.5 + Math.random() * 2,
              col: 'rgba(190,170,255,0.85)',
            });
          }
        }
        toast(`打捞 +${gain} 矿石${q > 0.8 ? ' · 完美' : ''}`, q > 0.8 ? 'amber' : '');
        recenterSteer();
      },
      onCancel: () => { setMode('playing'); recenterSteer(); },
    });
  }

  function doEMP() {
    if (!R.Combat || !R.Combat.tryEMP || !run || !run.g) return;
    const res = R.Combat.tryEMP(run, run.g);
    if (res && !res.ok && res.reason) toast(res.reason, 'rose');
    else if (res && res.ok) { toast('EMP 冲击', 'amber'); if (R.Audio) R.Audio.emp(); }
  }

  function doHail() {
    if (!R.Combat || !R.Combat.hail || !run || !run.g) return;
    const res = R.Combat.hail(run, run.g);
    if (res && res.reason) toast(res.reason, res.ok ? 'amber' : 'rose');
    if (R.Audio) R.Audio.hail();
  }

  function doJettison() {
    if (!run) return;
    if (run.ore <= 0) { toast('货舱是空的', ''); return; }
    const n = Math.max(1, Math.ceil(run.ore / 2));
    run.ore -= n;
    if (run.g) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * U.TAU;
        run.g.pickups.push({ kind: 'ore', x: run.player.x + Math.cos(a) * 18, y: run.player.y + Math.sin(a) * 18, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 20, spin: Math.random() * U.TAU, noPickup: true });
      }
    }
    if (R.Audio) R.Audio.jettison();
    toast(`已抛货 ${n} · 质量下降，速度提升`, 'amber');
  }

  /* ------------------------------------------------------------------ *
   * station / event
   * ------------------------------------------------------------------ */
  function openStation(kind) {
    if (!run || !run.node) return;
    const tl = document.getElementById('toast-layer');
    if (tl) U.clear(tl);
    setMode(kind);
    if (GL_OK && GL.setMenuStage) GL.setMenuStage('station', { mood: kind === 'rest' ? 'emerald' : 'amber' });
    if (kind === 'rest') {
      run.restActions = makeRestActions();
      R.UI.showRest(run, () => leaveStation(), onRestAction);
    } else {
      if (!run.shopStock) run.shopStock = makeShopStock();
      R.UI.showShop(run, () => leaveStation(), onBuy);
    }
  }

  function leaveStation() {
    if (!run || !run.g) return;
    setMode('playing');
    if (GL_OK && GL.buildWorld) {
      GL.buildWorld(run.g);
    }
    R.UI.hide();
    run.nodeState.exitOpen = true;
    run.g.gate.open = true;
    recenterSteer();
    toast('星门已开启', 'amber');
  }

  function makeRestActions() {
    const p = run.player;
    const acts = [];
    if (p.hull < p.hullMax) {
      acts.push({
        id: 'repair', name: '船体维修', desc: `+30 船体 · 4 废料 · 当前 ${Math.round(p.hull)}/${Math.round(p.hullMax)}`,
        button: '维修', disabled: run.scrap < 4,
      });
    }
    if (p.fuel < p.fuelMax) {
      acts.push({
        id: 'refuel', name: '燃料加注', desc: `+40 燃料 · 3 废料 · 当前 ${Math.round(p.fuel)}/${Math.round(p.fuelMax)}`,
        button: '加注', disabled: run.scrap < 3,
      });
    }
    const inv = run.inventory || [];
    const seen = new Set();
    for (const id of inv) {
      if (seen.has(id)) continue;
      seen.add(id);
      const def = R.Modules ? R.Modules.get(id) : null;
      if (!def) continue;
      const can = R.Modules.canInstall(run, id);
      acts.push({
        id: 'install:' + id, name: `安装 ${def.name}`,
        desc: can.ok ? `${def.desc} · QTE 安装` : can.reason,
        button: '安装', disabled: !can.ok,
      });
    }
    if (run.modules.indexOf('refinery') >= 0 && run.ore >= 2) {
      acts.push({ id: 'refine', name: '精炼矿石', desc: '2 矿石 → 25 燃料', button: '精炼' });
    }
    if (run.modules.indexOf('drone') >= 0 && !run.nodeState.droneUsed && p.hull < p.hullMax) {
      acts.push({ id: 'drone', name: '维修无人机', desc: '+15 船体 · 本节点一次', button: '派出' });
    }
    return acts;
  }

  function onRestAction(a) {
    if (!a) return;
    const p = run.player;
    if (a.id === 'refuel') {
      if (run.scrap < 3) return toast('废料不足', 'rose');
      run.scrap -= 3;
      p.fuel = Math.min(p.fuelMax, p.fuel + 40);
      toast('+40 燃料', 'amber');
      run.restActions = makeRestActions();
      R.UI.showRest(run, () => leaveStation(), onRestAction);
      return;
    }
    if (a.id === 'refine') {
      if (run.ore < 2) return toast('矿石不足', 'rose');
      run.ore -= 2;
      p.fuel = Math.min(p.fuelMax, p.fuel + 25);
      toast('精炼完成 · +25 燃料', 'amber');
      run.restActions = makeRestActions();
      R.UI.showRest(run, () => leaveStation(), onRestAction);
      return;
    }
    if (a.id === 'drone') {
      p.hull = Math.min(p.hullMax, p.hull + 15);
      run.nodeState.droneUsed = true;
      toast('维修无人机 +15 船体', 'amber');
      run.restActions = makeRestActions();
      R.UI.showRest(run, () => leaveStation(), onRestAction);
      return;
    }
    if (a.id === 'repair') {
      if (run.scrap < 4) return toast('废料不足', 'rose');
      startStationQTE({
        type: 'hold', title: '船体维修', subtitle: '按住 E，在绿区松手',
        difficulty: 1,
      }, (res) => {
        const q = res.canceled ? 0 : res.quality;
        run.scrap -= 4;
        const mul = (run.perk && run.perk.effect && run.perk.effect.repairMul) || 1;
        const heal = Math.round((18 + q * 22) * mul);
        p.hull = Math.min(p.hullMax, p.hull + heal);
        toast(`维修 +${heal} 船体`, q > 0.8 ? 'amber' : '');
      });
      return;
    }
    if (a.id.indexOf('install:') === 0) {
      startInstallQTE(a.id.slice(8));
      return;
    }
  }

  function startStationQTE(spec, onDone) {
    if (!R.QTE || !R.QTE.start) return;
    if (R.Audio) R.Audio.qteStart(spec.type);
    UIHide();
    setMode('qte');
    R.QTE.start(Object.assign({
      x: view.w / 2, y: view.h / 2 - 20,
      onDone: (res) => {
        onDone(res);
        setMode('rest');
        run.restActions = makeRestActions();
        R.UI.showRest(run, () => leaveStation(), onRestAction);
      },
      onCancel: () => {
        setMode('rest');
        run.restActions = makeRestActions();
        R.UI.showRest(run, () => leaveStation(), onRestAction);
      },
    }, spec));
  }

  function startInstallQTE(id) {
    if (!R.Modules) return;
    const def = R.Modules.get(id);
    if (!def) return;
    const can = R.Modules.canInstall(run, id);
    if (!can.ok) { toast(can.reason, 'rose'); return; }
    if (R.Audio) R.Audio.qteStart('rhythm');
    UIHide();
    setMode('qte');
    const zoneBonus = run.perk && run.perk.effect && run.perk.effect.installZone || 0;
    R.QTE.start({
      type: 'rhythm', beats: 3, title: `安装 ${def.name}`,
      subtitle: '按提示键对齐三组接头', difficulty: Math.max(0.75, 1.05 - zoneBonus),
      x: view.w / 2, y: view.h / 2 - 20,
      onDone: (res) => {
        const q = res.canceled ? 0 : res.quality;
        const out = R.Modules.install(run, id);
        if (out.ok) {
          run.player.modules = run.modules;
          run.cargoCap = run.ship.cargoCap;
          if (q >= 0.75) run.player.hull = Math.min(run.player.hullMax, run.player.hull + 8);
          else if (q < 0.35) run.player.hull = Math.max(1, run.player.hull - 6);
          toast(`${def.name} 已安装${q >= 0.75 ? ' · 干净利落' : q < 0.35 ? ' · 接头受损' : ''}`, q >= 0.75 ? 'amber' : '');
        } else toast(out.reason || '安装失败', 'rose');
        setMode('rest');
        run.restActions = makeRestActions();
        R.UI.showRest(run, () => leaveStation(), onRestAction);
      },
      onCancel: () => {
        setMode('rest');
        run.restActions = makeRestActions();
        R.UI.showRest(run, () => leaveStation(), onRestAction);
      },
    });
  }

  function makeShopStock() {
    const rnd = nodeRnd;
    const stock = [];
    const kind = run.node.type === 'shop' ? 'shop' : 'combat';
    const ids = R.Modules.choices(run, rnd, 3, kind);
    for (const id of ids) {
      const def = R.Modules.get(id);
      if (!def) continue;
      stock.push({
        type: 'module', id, name: def.name,
        desc: def.desc || '', price: Math.max(10, Math.round((def.price || 30) * (0.9 + rnd() * 0.25))),
      });
    }
    stock.push({ type: 'fuel', name: '燃料 +40', desc: '注入 40 点燃料', price: 8, amount: 40 });
    stock.push({ type: 'repair', name: '船体 +35', desc: '修补 35 点船体', price: 10, amount: 35 });
    if (run.ore > 0) stock.push({ type: 'sell', name: `出售矿石 ×${run.ore}`, desc: '每单位 4 废料', price: 0 });
    return stock;
  }

  function onBuy(item) {
    if (!item) return { ok: false };
    if (item.type === 'sell') {
      if (run.ore <= 0) return { ok: false, msg: '没有矿石' };
      const gain = run.ore * 4;
      run.scrap += gain;
      run.ore = 0;
      item.sold = true;
      return { ok: true, msg: `出售矿石 +${gain} 废料` };
    }
    if (item.sold) return { ok: false, msg: '已售出' };
    if (run.scrap < item.price) return { ok: false, msg: '废料不足' };
    if (item.type === 'module') {
      run.scrap -= item.price;
      run.inventory.push(item.id);
      item.sold = true;
      return { ok: true, msg: `已购入 ${item.name}，休整时安装` };
    }
    if (item.type === 'fuel') {
      run.scrap -= item.price;
      run.player.fuel = Math.min(run.player.fuelMax, run.player.fuel + item.amount);
      item.sold = true;
      return { ok: true, msg: `+${item.amount} 燃料` };
    }
    if (item.type === 'repair') {
      run.scrap -= item.price;
      run.player.hull = Math.min(run.player.hullMax, run.player.hull + item.amount);
      item.sold = true;
      return { ok: true, msg: `+${item.amount} 船体` };
    }
    return { ok: false };
  }

  function openEvent() {
    if (!run || !run.g) return;
    const tl = document.getElementById('toast-layer');
    if (tl) U.clear(tl);
    setMode('event');
    if (GL_OK && GL.setMenuStage) GL.setMenuStage('event');
    const ev = makeEvent();
    R.UI.showEvent(run, ev, (choice) => {
      if (choice.disabled) return;
      const out = choice.effect ? choice.effect() : null;
      if (out === 'qte') return;
      finishEvent();
    });
  }

  function finishEvent() {
    run.nodeState.eventDone = true;
    run.nodeState.exitOpen = true;
    if (run.g) run.g.gate.open = true;
    setMode('playing');
    if (GL_OK && GL.buildWorld) GL.buildWorld(run.g);
    R.UI.hide();
    recenterSteer();
    toast('星门已开启', 'amber');
  }

  function makeEvent() {
    const rnd = nodeRnd;
    const roll = rnd();
    if (roll < 0.34) {
      return {
        title: '求救信号', kicker: 'Distress beacon',
        text: '一艘货船在残骸里发了三十年的求救信号。它的货舱还完好。',
        choices: [
          {
            label: '回应求救', desc: '消耗 20 燃料 · 获得 1 个模块蓝本与 10 DATA',
            disabled: run.player.fuel < 20,
            effect: () => {
              run.player.fuel -= 20;
              const id = R.Modules.choices(run, rnd, 1, 'combat')[0];
              if (id) run.inventory.push(id);
              run.data += 10;
              toast('获得模块与 DATA', 'amber');
              return 'done';
            },
          },
          { label: '只取货', desc: '+12 废料 · +3 矿石', effect: () => { run.scrap += 12; run.ore = Math.min(run.cargoCap, run.ore + 3); return 'done'; } },
          { label: '离开', desc: '什么也不做', effect: () => 'done' },
        ],
      };
    }
    if (roll < 0.67) {
      return {
        title: '黑匣子', kicker: 'Flight recorder',
        text: '导航黑匣子还在供电。里面有一段被加密的航线，和一段最后的录音。',
        choices: [
          {
            label: '破解', desc: '节奏 QTE · 成功 +15 DATA 与模块；失败船体 -20',
            effect: () => {
              startEventQTE('rhythm', '破解黑匣子', (q) => {
                if (q >= 0.55) {
                  run.data += 15;
                  const id = R.Modules.choices(run, rnd, 1, 'elite')[0];
                  if (id) run.inventory.push(id);
                  toast('破解成功 · DATA +15', 'amber');
                } else {
                  damagePlayer(20, true);
                  toast('黑匣子过载 · 船体 -20', 'rose');
                }
                finishEvent();
              });
              return 'qte';
            },
          },
          { label: '卖给中继站', desc: '+18 废料', effect: () => { run.scrap += 18; return 'done'; } },
        ],
      };
    }
    if (roll < 0.84) {
      return {
        title: '废弃反应堆', kicker: 'Cold reactor',
        text: '残骸深处还有一个半死的反应堆。燃料已经凝固，但核心还在发热。',
        choices: [
          { label: '抽取燃料', desc: '+40 燃料 · 船体 -12', effect: () => { run.player.fuel = Math.min(run.player.fuelMax, run.player.fuel + 40); damagePlayer(12, false); return 'done'; } },
          {
            label: '拆核心', desc: '长按 QTE · 成功获得稀有模块；失败船体 -25',
            effect: () => {
              startEventQTE('hold', '拆解反应堆核心', (q) => {
                if (q >= 0.55) {
                  const id = R.Modules.choices(run, rnd, 1, 'elite')[0];
                  if (id) run.inventory.push(id);
                  toast('获得稀有模块', 'amber');
                } else {
                  damagePlayer(25, true);
                  toast('核心熔毁 · 船体 -25', 'rose');
                }
                finishEvent();
              });
              return 'qte';
            },
          },
          { label: '离开', desc: '不值得冒险', effect: () => 'done' },
        ],
      };
    }
    return {
      title: '漂流货柜', kicker: 'Drifting container',
      text: '一个没有编号的货柜在缓慢自转。它的信标还在闪，但频率不对。',
      choices: [
        { label: '拖走', desc: '+4 矿石 · +10 废料 · 燃料 -10', effect: () => { run.ore = Math.min(run.cargoCap, run.ore + 4); run.scrap += 10; run.player.fuel = Math.max(0, run.player.fuel - 10); return 'done'; } },
        { label: '扫描', desc: '节奏 QTE · 成功 +12 DATA；失败船体 -10', effect: () => { startEventQTE('timing', '扫描货柜', (q) => { if (q >= 0.55) { run.data += 12; toast('DATA +12', 'amber'); } else { damagePlayer(10, false); } finishEvent(); }); return 'qte'; } },
        { label: '离开', desc: '不碰不明货物', effect: () => 'done' },
      ],
    };
  }

  function startEventQTE(type, title, onQuality) {
    if (R.Audio) R.Audio.qteStart(type);
    UIHide();
    setMode('qte');
    R.QTE.start({
      type, title, subtitle: '在判定区内完成操作',
      beats: type === 'hold' ? 1 : 3, difficulty: 1.1,
      x: view.w / 2, y: view.h / 2 - 20,
      onDone: (res) => { setMode('event'); onQuality(res.canceled ? 0 : res.quality); },
      onCancel: () => { setMode('event'); onQuality(0); },
    });
  }

  /* ------------------------------------------------------------------ *
   * rewards / node completion
   * ------------------------------------------------------------------ */
  function cardModule(id, kicker) {
    const def = R.Modules.get(id);
    if (!def) return null;
    return {
      kind: 'module', id, kicker: kicker || (def.rarity || 'common').toUpperCase(),
      name: def.name, desc: def.desc || '',
      foot: `${def.slot} · 质量 ${def.mass || 0} · 电力 ${def.power || 0}`,
    };
  }

  function makeRewardCards(node, outcome) {
    const rnd = nodeRnd;
    const cards = [];
    const kind = node.type === 'boss' ? 'boss' : node.type === 'elite' ? 'elite' : 'combat';
    const ids = R.Modules.choices(run, rnd, 2, kind);
    for (const id of ids) {
      const c = cardModule(id, node.type === 'elite' || node.type === 'boss' ? 'RARE' : 'MODULE');
      if (c) cards.push(c);
    }
    const scrap = Math.round(8 + rnd() * 8 + node.row * 2 + (node.type === 'boss' ? 12 : 0));
    cards.push({ kind: 'scrap', kicker: 'SUPPLY', name: `废料 ×${scrap}`, desc: '通用货币，交易站与休整都要用。', foot: 'SCRAP' });
    if (node.type === 'boss') {
      cards.push({ kind: 'data', amount: 15, kicker: 'DATA', name: '黑匣子数据 ×15', desc: '带出风暴，用于解锁蓝图。', foot: 'META' });
    } else {
      cards.push({ kind: 'repair', amount: 20, kicker: 'SUPPLY', name: '船体维修 +20', desc: '当场焊上装甲板。', foot: 'HULL' });
    }
    while (cards.length < 3) cards.push({ kind: 'fuel', amount: 25, kicker: 'SUPPLY', name: '燃料 +25', desc: '从残骸里抽出来的。', foot: 'FUEL' });
    return cards.slice(0, 3);
  }

  function finishNode() {
    if (!run || mode !== 'playing') return;
    const node = run.node;
    const ns = run.nodeState;
    if (!node || !ns) return;
    if (node.type === 'rest' || node.type === 'shop' || node.type === 'event') {
      advance();
      return;
    }
    if (ns.combat === 'fled') {
      const lost = Math.ceil((run.ore || 0) * 0.5);
      if (lost > 0) {
        run.ore -= lost;
        toast(`紧急撤离 · 损失 ${lost} 矿石`, 'rose');
      }
      advance();
      return;
    }
    const cards = makeRewardCards(node, ns.combat || (node.type === 'gather' ? 'gathered' : 'cleared'));
    if (!cards.length) { advance(); return; }
    run._rewardPicked = false;
    setMode('reward');
    if (run.g) run.g.mode = 'paused';
    R.UI.showReward(run, cards, onReward);
  }

  function onReward(card) {
    if (!card || !run || run._rewardPicked) return;
    run._rewardPicked = true;
    if (card.kind === 'module') {
      run.inventory.push(card.id);
      toast(`${card.name} 已入库 · 休整时安装`, 'amber');
    } else if (card.kind === 'scrap') {
      const m = /×(\d+)/.exec(card.name);
      run.scrap += m ? parseInt(m[1], 10) : 10;
    } else if (card.kind === 'repair') {
      run.player.hull = Math.min(run.player.hullMax, run.player.hull + (card.amount || 20));
    } else if (card.kind === 'fuel') {
      run.player.fuel = Math.min(run.player.fuelMax, run.player.fuel + (card.amount || 25));
    } else if (card.kind === 'data') {
      run.data += card.amount || 10;
    }
    advance();
  }

  function advance() {
    if (!run) return;
    run._rewardPicked = false;
    const node = run.node;
    if (node && node.type === 'boss') {
      run.data += 10;
      if (R.Map.isLastZone(run)) { endRun(true, '穿过风暴'); return; }
      R.Map.nextZone(run);
      run.node = null;
      run.row = 0;
      showMap();
      return;
    }
    showMap();
  }

  function endRun(won, reason) {
    if (!run || mode === 'end') return;
    run.data += won ? 20 : 0;
    setMode('end');
    if (R.Audio) { if (won) R.Audio.chime(); else R.Audio.alarm(); }
    if (run.g) run.g.mode = 'paused';
    if (GL_OK && GL.setMenuStage) GL.setMenuStage('end', { won });
    let record = null;
    try {
      if (R.Meta && R.Meta.recordRun) record = R.Meta.recordRun(meta, run, won ? 'won' : 'lost');
    } catch (err) { console.error(err); }
    if (record && record.meta) meta = record.meta;
    else if (record && record.data != null) meta = record;
    const stats = [
      ['时间', U.fmtTime(run.stats.time)],
      ['节点', String(run.stats.nodes)],
      ['歼灭 / 驱离', `${run.stats.kills} / ${run.stats.driven}`],
      ['逃遁', String(run.stats.fled)],
      ['废料', String(run.scrap)],
      ['DATA', String(run.data)],
      ['船体', `${Math.max(0, Math.round(run.player.hull))} / ${Math.round(run.player.hullMax)}`],
      ['模块', `${run.modules.length} / ${run.ship.slotsMax}`],
    ];
    R.UI.showEnd(run, {
      won,
      kicker: won ? 'Escape velocity' : 'Signal lost',
      title: won ? '穿过风暴' : reason,
      msg: won
        ? '你带着一艘自己拼出来的船穿过了风暴。局外解锁已保存。'
        : reason === '船体解体'
          ? '船体散开，像一段走调的旋律。'
          : '你放弃了这艘船，但 DATA 会留下。',
      stats,
    }, toShipyard);
  }

  /* ------------------------------------------------------------------ *
   * HUD / render
   * ------------------------------------------------------------------ */
  function UIHide() { if (R.UI) R.UI.hide(); }

  function drawHUD() {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    if (!run || !run.g) return;
    if (mode !== 'playing' && mode !== 'qte' && mode !== 'paused') return;
    if (mode === 'qte') run.hudPrompt = '';
    if (R.HUD) R.HUD.draw(ctx, run, run.g, view);
    if (mode === 'qte' && R.QTE && R.QTE.draw) R.QTE.draw(ctx, view.w, view.h);
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.0005, (now - last) / 1000));
    last = now;
    menuT += dt;
    if (mode === 'playing') update(dt);
    else if (mode === 'qte' && R.QTE && R.QTE.update) R.QTE.update(dt);

    if (GL_OK) {
      if (mode === 'playing' || mode === 'qte') {
        GL.renderGame(run && run.g, dt);
      } else if ((mode === 'paused' || mode === 'reward') && run && run.g) {
        GL.renderGame(run.g, 0);
      } else {
        GL.renderMenu(menuT, dt);
      }
    }
    drawHUD();
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ *
   * boot
   * ------------------------------------------------------------------ */
  boot();
  requestAnimationFrame(frame);

  // debug / automation hooks
  window.Rogue.debug = {
    get run() { return run; },
    get g() { return run && run.g; },
    get mode() { return mode; },
    get meta() { return meta; },
    launch,
    enterNode,
    startTestNode,
    showMap,
    endRun,
    input,
  };
  window.__rogue = window.Rogue.debug;
})();
