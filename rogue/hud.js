/* SPACESONG ROGUE — canvas HUD */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  const C = {
    ink: '#dff1ff', dim: '#7f9bb4', faint: 'rgba(127,230,255,.16)',
    cyan: '#7fe6ff', amber: '#ffc36b', rose: '#ff7c9c', green: '#8ff6b0', violet: '#b48cff',
    panel: 'rgba(4,10,18,.62)', panel2: 'rgba(6,14,24,.84)',
  };

  function rr(ctx, x, y, w, h, r) {
    const k = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.arcTo(x + w, y, x + w, y + h, k);
    ctx.arcTo(x + w, y + h, x, y + h, k);
    ctx.arcTo(x, y + h, x, y, k);
    ctx.arcTo(x, y, x + w, y, k);
    ctx.closePath();
  }

  function panel(ctx, x, y, w, h, r) {
    rr(ctx, x, y, w, h, r || 10);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = C.faint;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function bar(ctx, x, y, w, h, pct, color, bg) {
    ctx.fillStyle = bg || 'rgba(255,255,255,.07)';
    ctx.fillRect(x, y, w, h);
    const p = U.clamp(pct, 0, 1);
    if (p > 0) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, color);
      g.addColorStop(1, color);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w * p, h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function label(ctx, text, x, y, color, size, align) {
    ctx.font = `${size || 10}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = color || C.dim;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function fmt(n) { return String(Math.round(n)); }

  function drawStats(ctx, run, g, view) {
    const p = run.player;
    const x = 20, y = 20, w = 284, h = 98;
    panel(ctx, x, y, w, h, 12);
    const bx = x + 52, bw = w - 52 - 44;
    const rows = [
      ['HULL', p.hull / p.hullMax, p.hull / p.hullMax < 0.3 ? C.rose : C.cyan, `${fmt(p.hull)}`],
      ['FUEL', p.fuel / (p.fuelMax || 100), C.amber, `${fmt(p.fuel)}`],
      ['HEAT', run.heat / (run.ship.heatMax || 100), run.heat > (run.ship.heatMax || 100) * 0.85 ? C.rose : C.cyan, `${fmt(run.heat)}`],
    ];
    for (let i = 0; i < rows.length; i++) {
      const ry = y + 16 + i * 26;
      label(ctx, rows[i][0], x + 14, ry, C.dim, 9);
      bar(ctx, bx, ry - 4, bw, 8, rows[i][1], rows[i][2]);
      label(ctx, rows[i][3], x + w - 12, ry, C.ink, 10, 'right');
    }

    const infoY = y + h + 8;
    panel(ctx, x, infoY, w, 48, 10);
    label(ctx, `CARGO ${run.ore}/${run.cargoCap}`, x + 12, infoY + 15, C.ink, 9);
    label(ctx, `SCRAP ${run.scrap}`, x + 12, infoY + 33, C.amber, 9);
    label(ctx, `DATA ${run.data}`, x + 108, infoY + 15, C.violet, 9);
    label(ctx, `INV ${(run.inventory || []).length}`, x + 196, infoY + 15, C.cyan, 9);
    label(ctx, `ZONE ${run.zone + 1}/3 · NODE ${(run.node ? run.node.row + 1 : 1)}/9`, x + 108, infoY + 33, C.dim, 8);
  }

  function drawObjective(ctx, run, view) {
    const ns = run.nodeState;
    if (!ns) return;
    let text = '';
    let color = C.cyan;
    if (ns.objective === 'kill' || ns.objective === 'boss') {
      const alive = (run.enemies || []).filter((e) => !e.dead && !e.fled).length;
      text = ns.objective === 'boss' ? '摧毁或驱离旗舰' : `摧毁或驱离敌人 · ${alive} 剩余`;
      color = ns.objective === 'boss' ? C.rose : C.cyan;
    } else if (ns.objective === 'gather') {
      text = `打捞残骸 · ${ns.gathered}/${ns.total}`;
      color = C.cyan;
    } else if (ns.objective === 'dock') {
      text = '对接空间站';
      color = C.green;
    } else if (ns.objective === 'event') {
      text = ns.eventDone ? '信号已处理' : '调查未知信号';
      color = C.violet;
    }
    if (ns.exitOpen) {
      text = ns.objective === 'boss' ? '旗舰已让路 · 星门开启' : '星门已开启 · 前往撤离';
      color = C.green;
    }
    const w = 330, h = 30;
    const x = view.w / 2 - w / 2, y = 18;
    panel(ctx, x, y, w, h, 999);
    ctx.textAlign = 'center';
    ctx.font = '10px ui-monospace, Menlo, monospace';
    ctx.fillStyle = color;
    ctx.fillText(text, view.w / 2, y + h / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  function radarPoint(val, origin, size) {
    return origin + (val / 2600) * size;
  }

  function drawRadar(ctx, run, g, view) {
    const size = Math.min(148, view.w * 0.24);
    const x = view.w - 20 - size, y = 20;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, U.TAU);
    ctx.fillStyle = 'rgba(3,9,16,.62)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(127,230,255,.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();
    const sx = (v) => x + (v / 2600) * size;
    const sy = (v) => y + (v / 2600) * size;
    for (const a of (g && g.ast) || []) {
      ctx.fillStyle = 'rgba(127,230,255,.18)';
      ctx.beginPath();
      ctx.arc(sx(a.x), sy(a.y), Math.max(0.7, a.r / 2600 * size), 0, U.TAU);
      ctx.fill();
    }
    if (g && g.gate) {
      ctx.fillStyle = g.gate.open ? C.violet : 'rgba(255,195,107,.5)';
      ctx.beginPath();
      ctx.arc(sx(g.gate.x), sy(g.gate.y), 3.2, 0, U.TAU);
      ctx.fill();
    }
    for (const s of (g && g.stations) || []) {
      ctx.fillStyle = C.green;
      ctx.beginPath();
      ctx.arc(sx(s.x), sy(s.y), 2.4, 0, U.TAU);
      ctx.fill();
    }
    for (const e of run.enemies || []) {
      if (e.dead || e.fled) continue;
      ctx.fillStyle = e.kind === 'monster' ? C.rose : e.kind === 'auto' ? C.amber : '#ff9d6b';
      ctx.beginPath();
      ctx.arc(sx(e.x), sy(e.y), e.kind === 'boss' ? 3.4 : 2.2, 0, U.TAU);
      ctx.fill();
    }
    const p = run.player;
    ctx.save();
    ctx.translate(sx(p.x), sy(p.y));
    ctx.rotate(p.angle);
    ctx.fillStyle = C.cyan;
    ctx.beginPath();
    ctx.moveTo(5, 0); ctx.lineTo(-3, 3); ctx.lineTo(-2, 0); ctx.lineTo(-3, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    label(ctx, 'RADAR', x + 4, y + size + 12, C.dim, 8);
  }

  function drawPrompt(ctx, run, view) {
    const prompt = run.hudPrompt;
    if (!prompt) return;
    const w = Math.min(520, view.w - 200), h = 34;
    const x = 20, y = view.h - 100;
    panel(ctx, x, y, w, h, 10);
    label(ctx, prompt, x + 14, y + h / 2, C.ink, 11);
  }

  function drawModules(ctx, run, view) {
    const mods = run.modules || [];
    if (!mods.length) return;
    const names = [];
    for (const id of mods) {
      const def = R.Modules && R.Modules.get ? R.Modules.get(id) : null;
      names.push(def ? def.name : id);
    }
    const chipW = 92, chipH = 22, gap = 6;
    const total = mods.length * (chipW + gap) - gap;
    let x = view.w / 2 - total / 2;
    const y = view.h - 44;
    for (let i = 0; i < mods.length; i++) {
      panel(ctx, x, y, chipW, chipH, 6);
      ctx.textAlign = 'center';
      ctx.font = '9px ui-monospace, Menlo, monospace';
      ctx.fillStyle = i < (run.ship.slotsUsed || 0) ? C.cyan : C.dim;
      ctx.fillText(names[i], x + chipW / 2, y + chipH / 2 + 0.5);
      ctx.textAlign = 'left';
      x += chipW + gap;
    }
    label(ctx, `SLOTS ${run.ship.slotsUsed}/${run.ship.slotsMax}`, view.w / 2, y - 8, C.dim, 8, 'center');
  }

  function drawAlerts(ctx, run, view) {
    const p = run.player;
    const alerts = [];
    if (run.heat >= run.ship.heatMax - 0.5 || (run.overheat || 0) > 0) alerts.push(['过热 · 武器与采集离线', C.rose]);
    if (p.hull / p.hullMax < 0.3) alerts.push(['船体危急', C.rose]);
    if (run.nodeState && run.nodeState.exitOpen && !run.nodeState.combat) alerts.push(['星门已开启', C.green]);
    if (run.fleeT > 0) alerts.push([`撤离中 ${Math.min(2, run.fleeT).toFixed(1)} / 2.0s`, C.amber]);
    if (!alerts.length) return;
    let y = view.h * 0.30;
    for (const [text, color] of alerts) {
      ctx.textAlign = 'center';
      ctx.font = '600 12px ui-monospace, Menlo, monospace';
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.fillText(text, view.w / 2, y);
      ctx.shadowBlur = 0;
      ctx.textAlign = 'left';
      y += 24;
    }
  }

  function drawPlayerBeam(ctx, run, view) {
    const p = run.player;
    if (!p || !p.firing) return;
    const GL = window.SpacesongGL;
    if (!GL || !GL.project) return;
    const range = Math.min(620, (run.ship.weaponRange || 480));
    const a = GL.project(p.x + Math.cos(p.angle) * 30, p.y + Math.sin(p.angle) * 30);
    const b = GL.project(p.x + Math.cos(p.angle) * range, p.y + Math.sin(p.angle) * range);
    if (!a || !b || !a.visible) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len, ny = dx / len;
    const w = 5.5;
    const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    grad.addColorStop(0, 'rgba(180,250,255,0.92)');
    grad.addColorStop(0.55, 'rgba(127,230,255,0.55)');
    grad.addColorStop(1, 'rgba(127,230,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * w, a.y + ny * w);
    ctx.lineTo(b.x + nx * 0.4, b.y + ny * 0.4);
    ctx.lineTo(b.x - nx * 0.4, b.y - ny * 0.4);
    ctx.lineTo(a.x - nx * w, a.y - ny * w);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(235,255,255,0.95)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    const mg = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, 26);
    mg.addColorStop(0, 'rgba(220,255,255,0.9)');
    mg.addColorStop(0.4, 'rgba(127,230,255,0.3)');
    mg.addColorStop(1, 'rgba(127,230,255,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(a.x, a.y, 26, 0, U.TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawReticle(ctx, run, view) {
    const p = run.player;
    const x = view.w / 2, y = view.h / 2;
    ctx.save();
    ctx.strokeStyle = run.heat >= run.ship.heatMax - 0.5 ? 'rgba(255,124,156,.7)' : 'rgba(170,230,255,.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, U.TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8);
      ctx.lineTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12);
      ctx.stroke();
    }
    const steer = U.clamp(p.steer || 0, -1, 1);
    if (Math.abs(steer) > 0.02) {
      const dir = steer > 0 ? 0 : Math.PI;
      const s = Math.abs(steer);
      ctx.strokeStyle = `rgba(127,230,255,${0.14 + s * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 22, dir - 0.3 - s * 0.14, dir + 0.3 + s * 0.14);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDamage(ctx, run, view) {
    const flash = run.hudFlash || 0;
    if (flash > 0.01) {
      const g = ctx.createRadialGradient(view.w / 2, view.h / 2, 0, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.7);
      g.addColorStop(0, 'rgba(255,60,100,0)');
      g.addColorStop(1, `rgba(255,60,100,${0.35 * flash})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  function draw(ctx, run, g, view) {
    if (!run || !view) return;
    ctx.save();
    drawDamage(ctx, run, view);
    drawStats(ctx, run, g, view);
    drawRadar(ctx, run, g, view);
    drawObjective(ctx, run, view);
    drawModules(ctx, run, view);
    drawPrompt(ctx, run, view);
    drawAlerts(ctx, run, view);
    drawReticle(ctx, run, view);
    drawPlayerBeam(ctx, run, view);
    if (R.Combat && R.Combat.drawUI) {
      try { R.Combat.drawUI(ctx, run, g); } catch (err) { /* keep HUD alive */ }
    }
    ctx.restore();
  }

  R.HUD = { draw };
})();
