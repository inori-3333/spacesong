/* ============================================================================
   SPACESONG ROGUE · P2 3D Drydock Shipyard (#screen-shipyard)
   ============================================================================ */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  const I = R.Icons;
  const C = R.UIChrome;
  const $ = (id) => document.getElementById(id);

  let activeTab = 'hull'; // 'hull' | 'module' | 'perk' | 'blueprint'
  let sel = { hullId: 'tug', moduleId: 'cargo', perkId: null, seed: '' };
  let hoverPreview = null;
  let drag = { down: false, x: 0, y: 0 };

  const RARITY_CN = { common: '常规', rare: '稀有', epic: '传奇' };
  const slotName = (s) => (C && C.slotLabel ? C.slotLabel(s) : s);

  function computePreview(meta, override) {
    if (!R.Meta || !R.Meta.makeRun) return null;
    const o = Object.assign({
      hullId: sel.hullId,
      moduleId: sel.moduleId,
      perkId: sel.perkId,
      seed: 1,
    }, override || {});
    try {
      return R.Meta.makeRun(meta, o);
    } catch (e) {
      return null;
    }
  }

  function sync3DStage(meta, override) {
    const GL = window.SpacesongGL;
    if (!GL || !GL.setShipyardView) return;
    const o = Object.assign({}, sel, override || {});
    const hull = R.Meta && R.Meta.hull ? R.Meta.hull(o.hullId) : null;
    GL.setShipyardView({
      hullId: o.hullId,
      slotsMax: hull ? hull.slots : 6,
      modules: o.moduleId ? [o.moduleId] : [],
    });
  }

  function renderTelemetry(meta) {
    const box = $('yard-telemetry');
    if (!box) return;
    U.clear(box);
    const baseRun = computePreview(meta);
    if (!baseRun) return;
    const st = baseRun.ship;
    const hovRun = hoverPreview ? computePreview(meta, hoverPreview) : null;
    const hst = hovRun ? hovRun.ship : null;

    const specs = [
      ['船体', st.hullMax, hst && hst.hullMax, true],
      ['燃料', st.fuelMax, hst && hst.fuelMax, true],
      ['货舱', st.cargoCap, hst && hst.cargoCap, true],
      ['推力', st.thrust, hst && hst.thrust, true],
      ['质量', st.mass, hst && hst.mass, false],
      ['槽位', st.slotsMax, hst && hst.slotsMax, true],
      ['电力', `${st.powerDraw}/${st.powerCap}`, null, true],
      ['威慑', st.threat, hst && hst.threat, true],
      ['EMP', st.hasEMP ? `${Math.round(st.breakPower)}` : '未装配', null, true],
    ];

    for (const [k, val, hVal, higherBetter] of specs) {
      const item = U.el('div', 'yt-item');
      item.appendChild(U.el('span', null, k));
      item.appendChild(U.el('b', null, typeof val === 'number' ? String(Math.round(val)) : String(val)));
      if (typeof val === 'number' && typeof hVal === 'number' && Math.round(hVal) !== Math.round(val)) {
        const diff = Math.round(hVal) - Math.round(val);
        const good = higherBetter ? diff > 0 : diff < 0;
        item.appendChild(U.el('span', good ? 'diff-up' : 'diff-down', `${diff > 0 ? '+' : ''}${diff}`));
      }
      if (k === '推力' && st.thrustPenalty > 0) {
        item.appendChild(U.el('span', 'diff-warn', `(-${Math.round(st.thrustPenalty * 100)}%负重)`));
      }
      box.appendChild(item);
    }
  }

  function renderShipyard(meta, onLaunch, handlers) {
    const root = $('screen-shipyard');
    if (!root || !meta) return;
    U.clear(root);

    const Hulls = (R.Meta && R.Meta.HULLS) || [];
    const Perks = (R.Meta && R.Meta.PERKS) || [];
    const Mods = (R.Modules && R.Modules.list) ? R.Modules.list() : [];
    const unlockedHulls = new Set(meta.unlocked.hulls || ['tug']);
    const unlockedMods = new Set(meta.unlocked.modules || []);
    const unlockedPerks = new Set(meta.unlocked.perks || []);

    if (!sel.hullId || !unlockedHulls.has(sel.hullId)) sel.hullId = meta.lastHull && unlockedHulls.has(meta.lastHull) ? meta.lastHull : 'tug';
    if (!sel.moduleId || !unlockedMods.has(sel.moduleId)) {
      sel.moduleId = meta.lastModule && unlockedMods.has(meta.lastModule)
        ? meta.lastModule
        : ((Mods.find((m) => unlockedMods.has(m.id)) || {}).id || null);
    }
    if (sel.perkId && !unlockedPerks.has(sel.perkId)) sel.perkId = null;

    // Header
    const header = U.el('div', 'yard-header');
    const hLeft = U.el('div', 'yard-header-left');
    const backBtn = U.el('button', 'tac-btn sm ghost', '◀ 返回主菜单');
    backBtn.type = 'button';
    backBtn.id = 'btn-yard-back';
    backBtn.addEventListener('click', () => handlers && handlers.title && handlers.title());
    const hTitle = U.el('div', 'yard-header-title');
    hTitle.innerHTML = '<p class="ark-eyebrow">干船坞泊位</p><h1>船坞整备室</h1>';
    hLeft.append(backBtn, hTitle);

    const hRight = U.el('div', 'yard-header-right');
    hRight.innerHTML =
      `<span class="tac-pill violet">${I.miscIcon('data')} 资料 ${meta.data || 0}</span>` +
      `<span class="tac-pill">远征 ${meta.runs || 0} 局 · 通关 ${meta.wins || 0} 次</span>`;
    const manualBtn = U.el('button', 'tac-btn sm ghost', '? 手册');
    manualBtn.type = 'button';
    manualBtn.addEventListener('click', () => {
      if (R.UITitle) R.UITitle.openSystemModal('manual', { inRun: false, meta, handlers });
    });
    hRight.appendChild(manualBtn);
    header.append(hLeft, hRight);
    root.appendChild(header);

    // Main Split: 3D Ship Observation + Expedition Prep Ledger
    const main = U.el('div', 'yard-main');

    const curHull = Hulls.find((h) => h.id === sel.hullId) || Hulls[0];
    const curMod = Mods.find((m) => m.id === sel.moduleId);
    const stagePane = U.el('div', 'yard-stage-pane');
    const sTop = U.el('div', 'yard-stage-top');
    const callout = U.el('div', 'yard-hull-callout');
    callout.innerHTML =
      `<div class="name">${curHull ? curHull.name : '拖船'}</div>` +
      `<div class="sub">初始硬点：${curMod ? curMod.name : '未选'} · 专长：${sel.perkId ? (Perks.find((p) => p.id === sel.perkId) || {}).name : '未启用'}</div>`;
    sTop.appendChild(callout);
    sTop.innerHTML += `<span class="tac-pill amber">${curHull ? curHull.slots : 6} 硬点槽位</span>`;
    stagePane.appendChild(sTop);

    const sBot = U.el('div', 'yard-stage-bottom');
    const camGrp = U.el('div', 'yard-cam-group');
    for (const [preset, label] of [['quarter', '3/4 巡航'], ['top', '俯视硬点'], ['rear', '尾喷推进']]) {
      const b = U.el('button', 'tac-btn sm ghost', label);
      b.type = 'button';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window.SpacesongGL && window.SpacesongGL.setShipyardView) window.SpacesongGL.setShipyardView({ preset });
      });
      camGrp.appendChild(b);
    }
    sBot.appendChild(camGrp);
    sBot.appendChild(U.el('span', 'yard-drag-hint', '按住拖动可 360° 检视船体'));
    stagePane.appendChild(sBot);

    stagePane.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      drag.down = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      stagePane.setPointerCapture && stagePane.setPointerCapture(e.pointerId);
    });
    stagePane.addEventListener('pointermove', (e) => {
      if (!drag.down) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (window.SpacesongGL && window.SpacesongGL.setShipyardView) {
        window.SpacesongGL.setShipyardView({ yawDelta: dx * 0.0085, elevDelta: dy * 0.006 });
      }
    });
    const endDrag = () => { drag.down = false; };
    stagePane.addEventListener('pointerup', endDrag);
    stagePane.addEventListener('pointercancel', endDrag);
    main.appendChild(stagePane);

    // Right Prep Ledger
    const cfgPane = U.el('div', 'tac-frame yard-config-pane');
    const tabs = U.el('div', 'yard-tabs');
    const lockedMods = Mods.filter((m) => !unlockedMods.has(m.id));
    const affordableLocked = lockedMods.filter((m) => (meta.data || 0) >= (m.unlockCost || 0)).length;

    const tabDefs = [
      { id: 'hull', label: '船体' },
      { id: 'module', label: '起始模块' },
      { id: 'perk', label: '专长' },
      { id: 'blueprint', label: '蓝图库', badge: lockedMods.length ? (affordableLocked ? `可解锁 ${affordableLocked}` : String(lockedMods.length)) : '' },
    ];
    const tabContent = U.el('div', 'yard-tab-content tac-scroll');

    function redrawTab() {
      hoverPreview = null;
      renderTelemetry(meta);
      U.clear(tabContent);
      for (const b of tabs.querySelectorAll('.yard-tab-btn')) {
        b.classList.toggle('active', b.dataset.tab === activeTab);
      }

      if (activeTab === 'hull') {
        for (const h of Hulls) {
          const unlocked = unlockedHulls.has(h.id) || !h.unlockCost;
          const card = U.el('div', 'sel-card' + (sel.hullId === h.id ? ' selected' : '') + (unlocked ? '' : ' locked'));
          const b = h.base || {};
          card.innerHTML =
            `<div class="sel-card-top">` +
            `<div class="sel-card-icon">${I.hullIcon(h.id)}</div>` +
            `<span class="sel-card-name">${h.name}</span>` +
            `<span class="sel-card-meta">${unlocked ? (sel.hullId === h.id ? '已选定' : `${h.slots} 槽位`) : `需 ${h.unlockCost} 资料`}</span>` +
            `</div>` +
            `<div class="sel-card-desc">${h.desc || ''}</div>` +
            `<div class="sel-card-stats"><span>船体 <b>${Math.round(b.hullMax || 120)}</b></span><span>货舱 <b>${Math.round(b.cargoCap || 4)}</b></span><span>推力 <b>${Math.round(b.thrust || 225)}</b></span><span>槽位 <b>${h.slots}</b></span></div>`;

          if (!unlocked) {
            const need = Math.max(0, (h.unlockCost || 0) - (meta.data || 0));
            const btn = U.el('button', 'tac-btn sm amber', need === 0 ? `解锁船体 · ${h.unlockCost} 资料` : `资料不足（还差 ${need}）`);
            btn.type = 'button';
            btn.disabled = need > 0;
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (R.Meta && R.Meta.unlock(meta, 'hulls', h.id)) {
                sel.hullId = h.id;
                if (R.Audio) R.Audio.chime();
                C.toast(`已解锁船体：${h.name}`, 'amber');
                renderShipyard(meta, onLaunch, handlers);
              }
            });
            card.appendChild(btn);
          } else {
            card.addEventListener('mouseenter', () => { hoverPreview = { hullId: h.id }; renderTelemetry(meta); });
            card.addEventListener('mouseleave', () => { hoverPreview = null; renderTelemetry(meta); });
            card.addEventListener('click', () => {
              sel.hullId = h.id;
              renderShipyard(meta, onLaunch, handlers);
            });
          }
          tabContent.appendChild(card);
        }
      } else if (activeTab === 'module') {
        for (const def of Mods) {
          if (!unlockedMods.has(def.id)) continue;
          const card = U.el('div', 'sel-card ' + (def.rarity || 'common') + (sel.moduleId === def.id ? ' selected' : ''));
          const pwr = def.power || 0;
          card.innerHTML =
            `<div class="sel-card-top">` +
            `<div class="sel-card-icon">${I.moduleIcon(def.id)}</div>` +
            `<span class="sel-card-name">${def.name}</span>` +
            `<span class="ark-gem ${def.rarity === 'rare' ? 'violet' : ''}" title="电力消耗"><span>${pwr}</span></span>` +
            `<span class="sel-card-meta">${sel.moduleId === def.id ? '已挂载' : slotName(def.slot)}</span>` +
            `</div>` +
            `<div class="sel-card-desc">${C.formatModEffects(def)}</div>` +
            `<div class="sel-card-stats"><span>质量 <b>${def.mass || 0} 吨</b></span><span>电耗 <b>${pwr}</b></span><span>品阶 <b>${RARITY_CN[def.rarity] || '常规'}</b></span></div>`;

          card.addEventListener('mouseenter', () => {
            hoverPreview = { moduleId: def.id };
            renderTelemetry(meta);
            sync3DStage(meta, { moduleId: def.id });
          });
          card.addEventListener('mouseleave', () => {
            hoverPreview = null;
            renderTelemetry(meta);
            sync3DStage(meta);
          });
          card.addEventListener('click', () => {
            sel.moduleId = def.id;
            renderShipyard(meta, onLaunch, handlers);
          });
          tabContent.appendChild(card);
        }
      } else if (activeTab === 'perk') {
        for (const p of Perks) {
          const unlocked = unlockedPerks.has(p.id) || !p.unlockCost;
          const card = U.el('div', 'sel-card violet' + (sel.perkId === p.id ? ' selected' : '') + (unlocked ? '' : ' locked'));
          card.innerHTML =
            `<div class="sel-card-top">` +
            `<span class="sel-card-name">${p.name}</span>` +
            `<span class="sel-card-meta">${unlocked ? (sel.perkId === p.id ? '已启用（点击卸下）' : '点击启用') : `需 ${p.unlockCost} 资料`}</span>` +
            `</div>` +
            `<div class="sel-card-desc">${p.desc || ''}</div>`;
          if (!unlocked) {
            const need = Math.max(0, (p.unlockCost || 0) - (meta.data || 0));
            const btn = U.el('button', 'tac-btn sm amber', need === 0 ? `解锁专长 · ${p.unlockCost} 资料` : `资料不足（还差 ${need}）`);
            btn.type = 'button';
            btn.disabled = need > 0;
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (R.Meta && R.Meta.unlock(meta, 'perks', p.id)) {
                sel.perkId = p.id;
                if (R.Audio) R.Audio.chime();
                C.toast(`已解锁专长：${p.name}`, 'amber');
                renderShipyard(meta, onLaunch, handlers);
              }
            });
            card.appendChild(btn);
          } else {
            card.addEventListener('click', () => {
              sel.perkId = sel.perkId === p.id ? null : p.id;
              renderShipyard(meta, onLaunch, handlers);
            });
          }
          tabContent.appendChild(card);
        }
      } else if (activeTab === 'blueprint') {
        if (!lockedMods.length) {
          tabContent.appendChild(U.el('p', 'mod-row-desc', '全部模块蓝图均已收录，请在“起始模块”标签中选择配备。'));
        } else {
          for (const def of lockedMods) {
            const need = Math.max(0, (def.unlockCost || 0) - (meta.data || 0));
            const card = U.el('div', 'sel-card ' + (def.rarity || 'common') + ' locked');
            card.innerHTML =
              `<div class="sel-card-top">` +
              `<div class="sel-card-icon">${I.moduleIcon(def.id)}</div>` +
              `<span class="sel-card-name">${def.name}</span>` +
              `<span class="sel-card-meta">${RARITY_CN[def.rarity] || '常规'} · ${def.unlockCost} 资料</span>` +
              `</div>` +
              `<div class="sel-card-desc">${C.formatModEffects(def)}</div>` +
              `<div class="sel-card-stats"><span>槽位 <b>${slotName(def.slot)}</b></span><span>质量 <b>${def.mass || 0} 吨</b></span><span>电耗 <b>${def.power || 0}</b></span></div>`;
            const btn = U.el('button', 'tac-btn sm amber', need === 0 ? `解锁蓝图 · ${def.unlockCost} 资料` : `资料不足（还差 ${need}）`);
            btn.type = 'button';
            btn.disabled = need > 0;
            btn.addEventListener('click', () => {
              if (R.Meta && R.Meta.unlock(meta, 'modules', def.id)) {
                if (R.Audio) R.Audio.chime();
                C.toast(`蓝图已解锁：${def.name}`, 'amber');
                renderShipyard(meta, onLaunch, handlers);
              }
            });
            card.appendChild(btn);
            tabContent.appendChild(card);
          }
        }
      }
    }

    for (const td of tabDefs) {
      const b = U.el('button', 'yard-tab-btn');
      b.type = 'button';
      b.dataset.tab = td.id;
      b.innerHTML = td.label + (td.badge ? `<span class="yard-tab-badge">${td.badge}</span>` : '');
      b.addEventListener('click', () => { activeTab = td.id; redrawTab(); });
      tabs.appendChild(b);
    }

    cfgPane.append(tabs, tabContent);
    main.appendChild(cfgPane);
    root.appendChild(main);

    const footer = U.el('div', 'tac-frame yard-footer');
    const tele = U.el('div', 'yard-telemetry');
    tele.id = 'yard-telemetry';
    footer.appendChild(tele);

    const launchBox = U.el('div', 'yard-launch-box');
    const seedWrap = U.el('label', 'seed-box');
    seedWrap.innerHTML = '<span>航道编号</span>';
    const seedInp = document.createElement('input');
    seedInp.type = 'text';
    seedInp.placeholder = '随机生成';
    seedInp.value = sel.seed;
    seedInp.addEventListener('input', () => { sel.seed = seedInp.value; });
    seedWrap.appendChild(seedInp);
    launchBox.appendChild(seedWrap);

    const launchBtn = U.el('button', 'tac-btn primary', '点火出航 · 驶入星区 ▸');
    launchBtn.type = 'button';
    launchBtn.id = 'btn-launch';
    launchBtn.disabled = !sel.moduleId;
    launchBtn.addEventListener('click', () => {
      if (!onLaunch) return;
      const parsed = parseInt(sel.seed, 10);
      const opts = { hullId: sel.hullId, moduleId: sel.moduleId, perkId: sel.perkId };
      if (Number.isFinite(parsed) && parsed > 0) opts.seed = parsed;
      onLaunch(opts);
    });
    launchBox.appendChild(launchBtn);
    footer.appendChild(launchBox);
    root.appendChild(footer);

    redrawTab();
    sync3DStage(meta);
  }

  R.UIShipyard = { renderShipyard };
})();
