/* ============================================================================
   SPACESONG ROGUE · Persistent Spire Topbar, Ship Drawer, Map Peek & Toast
   ============================================================================ */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  const I = R.Icons;
  const $ = (id) => document.getElementById(id);

  let currentRun = null;
  let currentContext = 'map';
  let currentHandlers = {};
  let confirmCallback = null;

  const ZONE_CN = ['一', '二', '三'];
  const SLOT_CN = { cargo: '货舱', hull: '舰体', weapon: '武装', engine: '推进', utility: '辅助', special: '特殊' };
  function slotLabel(slot) { return SLOT_CN[slot] || slot || '通用'; }

  function toast(text, cls) {
    const layer = $('toast-layer');
    if (!layer) return;
    const n = U.el('div', 'toast' + (cls ? ' ' + cls : ''), text);
    layer.appendChild(n);
    while (layer.children.length > 4) layer.removeChild(layer.firstChild);
    setTimeout(() => { if (n.parentNode) n.parentNode.removeChild(n); }, 2800);
  }

  function formatModEffects(def) {
    if (!def) return '';
    const e = def.effects || {};
    const parts = [];
    if (e.cargoCap) parts.push(`货舱容量 +${e.cargoCap}`);
    if (e.hullMax) parts.push(`船体上限 +${e.hullMax}`);
    if (e.fuelMax) parts.push(`燃料上限 +${e.fuelMax}`);
    if (e.thrust) parts.push(`引擎推力 +${e.thrust}`);
    if (e.breakPower) parts.push(`破防 ${e.breakPower}（冷却 ${e.empCd || 8} 秒）`);
    if (e.weaponDmg) parts.push(`激光火力 +${e.weaponDmg}`);
    if (e.mining) parts.push(`采矿效率 +${Math.round(e.mining * 100)}%`);
    if (e.heatMax) parts.push(`热容上限 +${e.heatMax}`);
    if (e.heatCool) parts.push(`散热速度 +${e.heatCool}/秒`);
    if (e.repair) parts.push(`整备站自修 +${e.repair}`);
    if (e.evasion) parts.push(`机动闪避 +${e.evasion}`);
    if (def.threat) parts.push(`航行威慑 +${def.threat}`);
    if (def.rest) parts.push(`精炼 ${def.rest.ore} 矿石 → ${def.rest.fuel} 燃料`);
    return parts.join(' · ') || (def.desc || '');
  }

  function updateTopbar(run, context, handlers) {
    currentRun = run || null;
    currentContext = context || 'map';
    if (handlers) currentHandlers = handlers;
    const bar = $('run-topbar');
    if (!bar) return;
    if (!run) {
      hideTopbar();
      return;
    }

    document.body.classList.add('has-topbar');
    bar.classList.add('active');
    U.clear(bar);

    const p = run.player || {};
    const ship = run.ship || (R.Modules && R.Modules.compute(run)) || {};
    const hullDef = R.Meta && R.Meta.hull ? R.Meta.hull(run.hullId) : null;
    const hullName = (hullDef && hullDef.name) || '拖船';
    const zone = run.map && run.map.zones ? run.map.zones[run.zone] : null;

    // Left: Hull Crest + Hull/Fuel Gauges + Scrap/Ore/Data Coins
    const left = U.el('div', 'tb-ship');
    const badge = U.el('div', 'tb-hull-badge');
    badge.innerHTML = I.hullIcon(run.hullId || 'tug') + `<span>${hullName}</span>`;
    left.appendChild(badge);

    const meters = U.el('div', 'tb-meters');
    const hullPct = Math.max(0, Math.min(100, ((p.hull || 0) / Math.max(1, p.hullMax || 1)) * 100));
    const fuelPct = Math.max(0, Math.min(100, ((p.fuel || 0) / Math.max(1, p.fuelMax || 1)) * 100));

    const mHull = U.el('div', 'tb-meter' + (hullPct < 30 ? ' crit' : ''));
    mHull.innerHTML =
      `<div class="tb-meter-head"><span class="lbl">${I.miscIcon('hull')}船体</span><b>${Math.round(p.hull || 0)}/${Math.round(p.hullMax || 0)}</b></div>` +
      `<div class="tb-bar"><i style="width:${hullPct.toFixed(1)}%"></i></div>`;
    meters.appendChild(mHull);

    const mFuel = U.el('div', 'tb-meter fuel' + (fuelPct < 20 ? ' crit' : ''));
    mFuel.innerHTML =
      `<div class="tb-meter-head"><span class="lbl">${I.miscIcon('fuel')}燃料</span><b>${Math.round(p.fuel || 0)}/${Math.round(p.fuelMax || 0)}</b></div>` +
      `<div class="tb-bar"><i style="width:${fuelPct.toFixed(1)}%"></i></div>`;
    meters.appendChild(mFuel);
    left.appendChild(meters);

    const res = U.el('div', 'tb-res');
    res.innerHTML =
      `<span class="tb-res-item scrap" title="废料货币">${I.miscIcon('scrap')}<b>${run.scrap || 0}</b></span>` +
      `<span class="tb-res-item" title="货舱矿石">${I.miscIcon('ore')}<b>${run.ore || 0}/${Math.round(run.cargoCap || ship.cargoCap || 4)}</b></span>` +
      `<span class="tb-res-item data" title="黑匣子档案 DATA">${I.miscIcon('data')}<b>${run.data || 0}</b></span>`;
    left.appendChild(res);
    bar.appendChild(left);

    // Center: Sector Stage + Pinned Relic Medallions
    const mid = U.el('div', 'tb-mid');
    const rowNum = run.node ? run.node.row + 1 : 1;
    const zEl = U.el('div', 'tb-zone');
    zEl.innerHTML = `<strong>${ZONE_CN[run.zone] || (run.zone + 1)}区 · ${(zone && zone.name) || '星区'}</strong> (${rowNum}/9)`;
    mid.appendChild(zEl);

    const slotsBtn = U.el('button', 'tb-slots');
    slotsBtn.type = 'button';
    slotsBtn.title = '点击或按 Tab 打开飞船手账与货舱';
    const slotsMax = ship.slotsMax || 6;
    const mods = run.modules || [];
    for (let i = 0; i < slotsMax; i++) {
      const id = mods[i];
      const def = id && R.Modules ? R.Modules.get(id) : null;
      const pip = U.el('span', 'tb-slot-pip ' + (def ? (def.rarity || 'common') : 'empty'));
      pip.innerHTML = def ? I.moduleIcon(def.id) : '·';
      pip.title = def ? `${def.name}：${formatModEffects(def)}` : '空硬点槽位';
      slotsBtn.appendChild(pip);
    }
    const invCount = (run.inventory || []).length;
    if (invCount > 0) {
      slotsBtn.appendChild(U.el('span', 'tb-inv-badge', `库存 +${invCount}`));
    }
    slotsBtn.addEventListener('click', () => toggleShipDrawer());
    mid.appendChild(slotsBtn);
    bar.appendChild(mid);

    // Right: Parchment Map Peek, Rig Drawer, System Tome
    const acts = U.el('div', 'tb-actions');
    if (context !== 'map') {
      const mapBtn = U.el('button', 'tac-btn sm ghost');
      mapBtn.type = 'button';
      mapBtn.innerHTML = I.miscIcon('map') + '<span>海图</span>';
      mapBtn.addEventListener('click', () => openMapPeek(run));
      acts.appendChild(mapBtn);
    }

    const cfgBtn = U.el('button', 'tac-btn sm ghost');
    cfgBtn.type = 'button';
    cfgBtn.innerHTML = I.miscIcon('ship') + '<span>舰舱 [Tab]</span>';
    cfgBtn.addEventListener('click', () => toggleShipDrawer());
    acts.appendChild(cfgBtn);

    const sysBtn = U.el('button', 'tac-btn sm ghost icon-only');
    sysBtn.type = 'button';
    sysBtn.title = '暂停 / 手册 / 设置 (Esc)';
    sysBtn.setAttribute('aria-label', '系统设置与暂停');
    sysBtn.innerHTML = I.miscIcon('gear');
    sysBtn.addEventListener('click', () => {
      if (R.UITitle && R.UITitle.openSystemModal) {
        R.UITitle.openSystemModal('pause', { inRun: true, run: currentRun, meta: run.meta, handlers: currentHandlers });
      }
    });
    acts.appendChild(sysBtn);
    bar.appendChild(acts);
  }

  function hideTopbar() {
    const bar = $('run-topbar');
    if (bar) bar.classList.remove('active');
    document.body.classList.remove('has-topbar');
    closeShipDrawer();
    closeMapPeek();
  }

  /* ---------- Ship & Cargo Drawer ---------- */
  function toggleShipDrawer() {
    const d = $('ship-drawer');
    if (!d) return;
    if (d.classList.contains('active')) closeShipDrawer();
    else openShipDrawer(currentRun, currentContext, currentHandlers);
  }

  function openShipDrawer(run, context, handlers) {
    if (!run) return;
    currentRun = run;
    if (context) currentContext = context;
    if (handlers) currentHandlers = handlers;
    const d = $('ship-drawer');
    const bd = $('ship-drawer-backdrop');
    if (!d || !bd) return;
    renderShipDrawer();
    bd.classList.add('active');
    d.classList.add('active');
  }

  function closeShipDrawer() {
    const d = $('ship-drawer');
    const bd = $('ship-drawer-backdrop');
    if (d) d.classList.remove('active');
    if (bd) bd.classList.remove('active');
  }

  function renderShipDrawer() {
    const body = $('ship-drawer-body');
    const run = currentRun;
    if (!body || !run) return;
    U.clear(body);

    const ship = (R.Modules && R.Modules.compute(run)) || run.ship || {};
    const p = run.player || {};

    const tSec = U.el('div');
    tSec.innerHTML = '<p class="ark-eyebrow" style="margin-bottom:10px;">船体与航电指标</p>';
    const grid = U.el('div', 'spec-grid');
    const penPct = Math.round((ship.thrustPenalty || 0) * 100);
    const netHeat = Math.round((ship.weaponHeat || 12) - (ship.heatCool || 6));
    const cells = [
      ['船体结构', `${Math.round(p.hull || 0)} / ${Math.round(ship.hullMax || 0)}`, (p.hull / (ship.hullMax || 1)) < 0.3 ? 'bad' : ''],
      ['燃料储备', `${Math.round(p.fuel || 0)} / ${Math.round(ship.fuelMax || 0)}`, (p.fuel / (ship.fuelMax || 1)) < 0.2 ? 'warn' : ''],
      ['推进推力', `${Math.round(ship.thrust || 0)}${penPct > 0 ? ` (-${penPct}%)` : ''}`, penPct > 15 ? 'warn' : ''],
      ['全船质量', `${Math.round(ship.mass || 40)} 吨`, ''],
      ['反应堆电力', `${ship.powerDraw || 0} / ${ship.powerCap || 6}`, (ship.powerFree || 0) <= 0 ? 'warn' : 'good'],
      ['硬点槽位', `${ship.slotsUsed || 0} / ${ship.slotsMax || 6}`, (ship.slotsFree || 0) === 0 ? 'warn' : ''],
      ['火力 / 净热', `${Math.round(ship.weaponDmg || 14)} · ${netHeat > 0 ? '+' : ''}${netHeat}/秒`, netHeat > 8 ? 'warn' : ''],
      ['热容 / 散热', `${Math.round(ship.heatMax || 100)} / ${Math.round(ship.heatCool || 6)}/秒`, ''],
      ['威慑指数', `${Math.round(ship.threat || 0)}`, (ship.threat || 0) >= 6 ? 'good' : ''],
      ['EMP 破防', ship.hasEMP ? `${Math.round(ship.breakPower)} (${ship.empCd || 8}s)` : '未装配', ship.hasEMP ? 'good' : 'warn'],
      ['采矿倍率', `×${(ship.mining || 1).toFixed(2)}`, ''],
      ['规避机动', `${Math.round(ship.evasion || 0)}`, ''],
    ];
    for (const [k, v, cls] of cells) {
      const c = U.el('div', 'spec-cell');
      c.appendChild(U.el('span', null, k));
      c.appendChild(U.el('b', cls, v));
      grid.appendChild(c);
    }
    tSec.appendChild(grid);
    if (run.perk) {
      const pk = U.el('div', 'mod-row', '');
      pk.style.marginTop = '10px';
      pk.innerHTML = `<div class="mod-row-main"><div class="mod-row-title"><span class="tac-pill violet">随行专长</span> ${run.perk.name}</div><div class="mod-row-desc">${run.perk.desc}</div></div>`;
      tSec.appendChild(pk);
    }
    body.appendChild(tSec);

    const iSec = U.el('div');
    iSec.innerHTML = `<p class="ark-eyebrow" style="margin-bottom:10px;">已安装遗物与模块 (${(run.modules || []).length}/${ship.slotsMax || 6})</p>`;
    const iList = U.el('div');
    iList.style.display = 'grid';
    iList.style.gap = '8px';
    if (!(run.modules || []).length) {
      iList.appendChild(U.el('p', 'mod-row-desc', '当前尚未挂载任何外挂模块。'));
    } else {
      for (const id of run.modules) {
        const def = R.Modules ? R.Modules.get(id) : null;
        if (!def) continue;
        const row = U.el('div', 'mod-row ' + (def.rarity || 'common'));
        row.innerHTML =
          `<div class="mod-row-icon">${I.moduleIcon(def.id)}</div>` +
          `<div class="mod-row-main">` +
          `<div class="mod-row-title">${def.name} <span class="tac-pill">${slotLabel(def.slot)}</span></div>` +
          `<div class="mod-row-desc">${formatModEffects(def)}</div>` +
          `<div class="mod-row-meta">质量 ${def.mass || 0} 吨 · 耗电 ${def.power || 0}</div>` +
          `</div>`;
        if (currentContext === 'rest' && currentHandlers.uninstallModule) {
          const btn = U.el('button', 'tac-btn sm ghost', '卸下');
          btn.type = 'button';
          btn.addEventListener('click', () => {
            currentHandlers.uninstallModule(id);
            renderShipDrawer();
          });
          row.appendChild(btn);
        }
        iList.appendChild(row);
      }
    }
    iSec.appendChild(iList);
    body.appendChild(iSec);

    const cSec = U.el('div');
    cSec.innerHTML = `<p class="ark-eyebrow amber" style="margin-bottom:10px;">货舱备件与矿石 (${(run.inventory || []).length} 件 · 矿石 ${run.ore || 0}/${Math.round(run.cargoCap || 4)})</p>`;
    const cList = U.el('div');
    cList.style.display = 'grid';
    cList.style.gap = '8px';
    if (!(run.inventory || []).length) {
      cList.appendChild(U.el('div', 'mod-row-desc', '货舱内没有待安装备件。打捞或买下的模块会暂存于此。'));
    } else {
      run.inventory.forEach((id, idx) => {
        const def = R.Modules ? R.Modules.get(id) : null;
        if (!def) return;
        const row = U.el('div', 'mod-row ' + (def.rarity || 'common'));
        const sell = R.Modules && R.Modules.sellPrice ? R.Modules.sellPrice(def) : 10;
        row.innerHTML =
          `<div class="mod-row-icon">${I.moduleIcon(def.id)}</div>` +
          `<div class="mod-row-main">` +
          `<div class="mod-row-title">${def.name} <span class="tac-pill amber">库存待装</span></div>` +
          `<div class="mod-row-desc">${formatModEffects(def)}</div>` +
          `<div class="mod-row-meta">可在篝火整备站安装 · 集市回收价 ${sell} 废料</div>` +
          `</div>`;
        if (currentContext === 'shop' && currentHandlers.sellModule) {
          const btn = U.el('button', 'tac-btn sm amber', `出售 +${sell}`);
          btn.type = 'button';
          btn.addEventListener('click', () => {
            currentHandlers.sellModule(id, idx);
            renderShipDrawer();
          });
          row.appendChild(btn);
        }
        cList.appendChild(row);
      });
    }
    cSec.appendChild(cList);
    body.appendChild(cSec);
  }

  /* ---------- Read-only Parchment Map Peek ---------- */
  function openMapPeek(run) {
    const modal = $('map-peek-modal');
    const body = $('map-peek-body');
    if (!modal || !body || !run || !run.map) return;
    U.clear(body);
    const zone = run.map.zones[run.zone];
    const hdr = $('map-peek-title');
    if (hdr && zone) hdr.textContent = `第${ZONE_CN[run.zone] || (run.zone + 1)}星区 · ${zone.name}（海图侦察）`;
    if (R.UIMap && R.UIMap.buildSVG) {
      const scroll = U.el('div', 'map-scroll');
      scroll.style.maxHeight = '64vh';
      const svgBox = U.el('div', 'map-svg-box');
      svgBox.appendChild(R.UIMap.buildSVG(run, [], { readonly: true }));
      scroll.appendChild(svgBox);
      body.appendChild(scroll);
      modal.classList.add('active');
      requestAnimationFrame(() => {
        const cur = svgBox.querySelector('.map-node.current');
        if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'center', behavior: 'auto' });
      });
    } else {
      modal.classList.add('active');
    }
  }

  function closeMapPeek() {
    const modal = $('map-peek-modal');
    if (modal) modal.classList.remove('active');
  }

  function confirmDialog(opts) {
    const m = $('confirm-modal');
    if (!m) {
      if (opts && opts.onConfirm) opts.onConfirm();
      return;
    }
    $('confirm-kicker').textContent = (opts && opts.kicker) || '确认抉择';
    $('confirm-title').textContent = (opts && opts.title) || '确认操作';
    $('confirm-body').textContent = (opts && opts.body) || '';
    const okBtn = $('confirm-ok');
    okBtn.textContent = (opts && opts.confirmText) || '确认';
    okBtn.className = 'tac-btn ' + (opts && opts.danger ? 'danger' : 'primary');
    confirmCallback = (opts && opts.onConfirm) || null;
    m.classList.add('active');
    okBtn.focus();
  }

  function closeConfirm() {
    const m = $('confirm-modal');
    if (m) m.classList.remove('active');
    confirmCallback = null;
  }

  function initChrome() {
    const dClose = $('ship-drawer-close');
    const dBd = $('ship-drawer-backdrop');
    if (dClose) dClose.addEventListener('click', closeShipDrawer);
    if (dBd) dBd.addEventListener('click', closeShipDrawer);

    const mpClose = $('map-peek-close');
    if (mpClose) mpClose.addEventListener('click', closeMapPeek);
    const mpModal = $('map-peek-modal');
    if (mpModal) mpModal.addEventListener('click', (e) => { if (e.target === mpModal) closeMapPeek(); });

    const cCancel = $('confirm-cancel');
    const cOk = $('confirm-ok');
    const cModal = $('confirm-modal');
    if (cCancel) cCancel.addEventListener('click', closeConfirm);
    if (cOk) cOk.addEventListener('click', () => {
      const fn = confirmCallback;
      closeConfirm();
      if (fn) fn();
    });
    if (cModal) cModal.addEventListener('click', (e) => { if (e.target === cModal) closeConfirm(); });
  }

  function handleGlobalKey(e) {
    if (e.code === 'Tab' && currentRun && $('run-topbar') && $('run-topbar').classList.contains('active')) {
      e.preventDefault();
      toggleShipDrawer();
      return true;
    }
    if (e.code === 'Escape') {
      if ($('confirm-modal') && $('confirm-modal').classList.contains('active')) {
        closeConfirm();
        return true;
      }
      if ($('map-peek-modal') && $('map-peek-modal').classList.contains('active')) {
        closeMapPeek();
        return true;
      }
      if ($('ship-drawer') && $('ship-drawer').classList.contains('active')) {
        closeShipDrawer();
        return true;
      }
      if ($('system-modal') && $('system-modal').classList.contains('active')) {
        $('system-modal').classList.remove('active');
        return true;
      }
    }
    return false;
  }

  R.UIChrome = {
    init: initChrome,
    toast,
    formatModEffects,
    slotLabel,
    updateTopbar,
    hideTopbar,
    openShipDrawer,
    closeShipDrawer,
    toggleShipDrawer,
    renderShipDrawer,
    openMapPeek,
    closeMapPeek,
    confirm: confirmDialog,
    closeConfirm,
    handleGlobalKey,
  };
})();
