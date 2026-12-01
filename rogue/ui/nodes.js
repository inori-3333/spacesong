/* ============================================================================
   SPACESONG ROGUE · P4 Cards / P5 Merchant Rug / P6 Hearth / P7 Book / P9 End
   ============================================================================ */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  const I = R.Icons;
  const C = R.UIChrome;
  const $ = (id) => document.getElementById(id);

  let eventKeyHandler = null;
  const RARITY_CN = { common: '常规遗物', rare: '稀有遗物', epic: '传奇遗物' };
  const MERCHANT_LINES = [
    '只要你付得出废料，连星门的锁芯我也能当场撬下来卖。',
    '这几件货从风暴边缘的沉船里捞出来的，成色还热乎着呢。',
    '货舱满了？拿矿石或旧模块来折价抵账吧，童叟无欺。',
  ];

  function clearEventKeys() {
    if (eventKeyHandler) {
      window.removeEventListener('keydown', eventKeyHandler);
      eventKeyHandler = null;
    }
  }

  /* ---------- P4 · Trading Card Reward Draft ---------- */
  function showReward(run, cards, onPick, handlers) {
    const root = $('screen-reward');
    if (!root) return;
    U.clear(root);

    const stage = U.el('div', 'reward-stage');
    const head = U.el('div', 'reward-head');
    head.innerHTML =
      `<p class="ark-eyebrow" style="justify-content:center;">战场收获</p>` +
      `<h1 class="serif">战利品三选一</h1>` +
      `<p>选取一件收入货舱或即时补充状态（外挂模块可在整备篝火站装配）</p>`;
    stage.appendChild(head);

    const grid = U.el('div', 'reward-cards');
    for (const c of (cards || [])) {
      const def = c.kind === 'module' && R.Modules ? R.Modules.get(c.id) : null;
      const rarity = def ? (def.rarity || 'common') : (c.kind === 'data' ? 'rare' : 'common');

      const cardBtn = U.el('button', 'sts-card ' + rarity);
      cardBtn.type = 'button';

      const gemVal = def ? (def.power || 0) : '+';
      const gemCls = rarity === 'epic' ? 'amber' : rarity === 'rare' ? 'violet' : '';
      const artHtml = c.kind === 'module'
        ? I.moduleArt(c.id)
        : `<div class="supply-hero-ico">${I.miscIcon(c.kind === 'scrap' ? 'scrap' : c.kind === 'repair' ? 'repair' : c.kind === 'fuel' ? 'fuel' : 'data')}</div>`;

      const typeLabel = def ? `${C && C.slotLabel ? C.slotLabel(def.slot) : def.slot} · ${RARITY_CN[rarity] || '模块'}` : '即时补给';
      let compatHtml = '';
      if (c.kind === 'module' && R.Modules && R.Modules.canInstall) {
        const chk = R.Modules.canInstall(run, c.id);
        compatHtml = chk.ok
          ? `<div class="sts-card-compat ok">当前槽位与电力足够装配</div>`
          : `<div class="sts-card-compat warn">${chk.reason}（可入库或变现）</div>`;
      } else {
        compatHtml = `<div class="sts-card-compat ok">获取后立即生效</div>`;
      }

      cardBtn.innerHTML =
        `<div class="sts-card-top">` +
        `<div class="ark-gem ${gemCls}" title="${def ? '耗电' : '即时'}"><span>${gemVal}</span></div>` +
        `<div class="sts-card-ribbon">${c.name || '补给'}</div>` +
        `</div>` +
        `<div class="sts-card-art">${artHtml}</div>` +
        `<div class="sts-card-type">${typeLabel}</div>` +
        `<div class="sts-card-body">` +
        `<div>${def ? C.formatModEffects(def) : (c.desc || '')}</div>` +
        compatHtml +
        `</div>`;

      cardBtn.addEventListener('click', () => onPick && onPick(c));
      grid.appendChild(cardBtn);
    }
    stage.appendChild(grid);

    const skip = U.el('button', 'tac-btn parchment', '放弃搜刮，直接开启星门 ▸');
    skip.type = 'button';
    skip.addEventListener('click', () => {
      if (handlers && handlers.skipReward) handlers.skipReward();
      else if (onPick) onPick({ kind: 'skip' });
    });
    stage.appendChild(skip);

    root.appendChild(stage);
  }

  /* ---------- P5 · Merchant Velvet Rug Shop ---------- */
  function showShop(run, onLeave, onBuy, handlers) {
    const root = $('screen-shop');
    if (!root) return;
    U.clear(root);

    const layout = U.el('div', 'shop-layout');

    // Left: Caravan Broker & Buyback Tray
    const counter = U.el('aside', 'tac-frame amber shop-counter');
    const banter = MERCHANT_LINES[(run.zone || 0) % MERCHANT_LINES.length];
    counter.innerHTML =
      `<div><p class="ark-eyebrow amber">深空黑市</p><h2 style="margin:6px 0 0;font-family:var(--font-display);font-size:22px;color:var(--gold-bright);">中继行商地摊</h2></div>` +
      `<div class="merchant-booth">${I.merchantArt()}<div class="merchant-speech">“${banter}”</div></div>` +
      `<div class="shop-wallet"><span style="font-size:13px;color:var(--ink-secondary);">随行废料</span><span class="val">${I.miscIcon('scrap')}<span>${run.scrap || 0}</span></span></div>`;

    const stock = run.shopStock || [];
    const oreItem = stock.find((s) => s.type === 'sell');
    if (oreItem && !oreItem.sold && (run.ore || 0) > 0) {
      const oreCard = U.el('div', 'mod-row');
      oreCard.style.borderLeftColor = 'var(--gold)';
      oreCard.innerHTML =
        `<div class="mod-row-icon">${I.miscIcon('ore')}</div>` +
        `<div class="mod-row-main"><div class="mod-row-title">高价收购矿石 ×${run.ore}</div><div class="mod-row-desc">按每份 4 废料即时结算</div></div>`;
      const sellOreBtn = U.el('button', 'tac-btn sm amber', `交割 +${run.ore * 4}`);
      sellOreBtn.type = 'button';
      sellOreBtn.addEventListener('click', () => {
        const res = onBuy && onBuy(oreItem);
        if (res && res.ok) {
          if (R.Audio) R.Audio.blip(740);
          C.toast(res.msg, 'amber');
        }
        showShop(run, onLeave, onBuy, handlers);
      });
      oreCard.appendChild(sellOreBtn);
      counter.appendChild(oreCard);
    }

    const invSec = U.el('div');
    invSec.innerHTML = `<p class="ark-eyebrow" style="margin-bottom:8px;">货舱寄售 (${(run.inventory || []).length})</p>`;
    const invList = U.el('div');
    invList.style.display = 'grid';
    invList.style.gap = '8px';
    if (!(run.inventory || []).length) {
      invList.appendChild(U.el('div', 'mod-row-desc', '货舱内暂无可供拆卖的待装模块。'));
    } else {
      run.inventory.forEach((id, idx) => {
        const def = R.Modules ? R.Modules.get(id) : null;
        if (!def) return;
        const sell = R.Modules && R.Modules.sellPrice ? R.Modules.sellPrice(def) : 10;
        const row = U.el('div', 'mod-row ' + (def.rarity || 'common'));
        row.innerHTML =
          `<div class="mod-row-icon">${I.moduleIcon(def.id)}</div>` +
          `<div class="mod-row-main"><div class="mod-row-title">${def.name}</div><div class="mod-row-desc">原价 ${def.price} · 五折回收</div></div>`;
        const b = U.el('button', 'tac-btn sm amber', `卖出 +${sell}`);
        b.type = 'button';
        b.addEventListener('click', () => {
          if (handlers && handlers.sellModule) {
            handlers.sellModule(id, idx);
            showShop(run, onLeave, onBuy, handlers);
          }
        });
        row.appendChild(b);
        invList.appendChild(row);
      });
    }
    invSec.appendChild(invList);
    counter.appendChild(invSec);

    const cSpacer = U.el('div');
    cSpacer.style.flex = '1 1 auto';
    counter.appendChild(cSpacer);

    const leaveBtn = U.el('button', 'tac-btn primary', '离开集市 · 开启星门 ▸');
    leaveBtn.type = 'button';
    leaveBtn.id = 'btn-shop-leave';
    leaveBtn.addEventListener('click', () => onLeave && onLeave());
    counter.appendChild(leaveBtn);

    // Right: Slay the Spire Patterned Velvet Display Rug + Hanging Parchment Price Tags
    const rug = U.el('div', 'sts-rug');
    rug.innerHTML = '<p class="ark-eyebrow amber" style="position:relative;z-index:2;">天鹅绒货摊 · 珍奇模块与遗物</p>';

    const modGrid = U.el('div', 'shop-mod-grid');
    const modItems = stock.filter((s) => s.type === 'module');
    for (const item of modItems) {
      const def = R.Modules ? R.Modules.get(item.id) : null;
      const rarity = (def && def.rarity) || 'common';
      const canAfford = (run.scrap || 0) >= item.price;

      const slot = U.el('div', 'shop-shelf-slot');
      const card = U.el('div', `sts-card ${rarity} shop-mod-card` + (item.sold ? ' sold' : ''));
      card.style.cursor = 'default';
      card.innerHTML =
        (item.sold ? '<span class="wax-seal sold-stamp">已售罄</span>' : '') +
        `<div class="sts-card-top">` +
        `<div class="ark-gem ${rarity === 'rare' ? 'violet' : ''}"><span>${def ? (def.power || 0) : 0}</span></div>` +
        `<div class="sts-card-ribbon">${item.name}</div>` +
        `</div>` +
        `<div class="sts-card-art">${I.moduleArt(item.id)}</div>` +
        `<div class="sts-card-body"><div>${def ? C.formatModEffects(def) : item.desc}</div></div>`;

      const tagBtn = U.el('button', 'sts-price-tag' + (!item.sold && !canAfford ? ' cant-afford' : ''));
      tagBtn.type = 'button';
      tagBtn.disabled = !!item.sold || !canAfford;
      tagBtn.innerHTML = item.sold ? '<span>已入库</span>' : `${I.miscIcon('scrap')}<span>${item.price}</span>`;
      tagBtn.addEventListener('click', () => {
        const res = onBuy && onBuy(item);
        if (res && res.ok) {
          if (R.Audio) R.Audio.blip(680);
          C.toast(res.msg || '购入成功', 'amber');
        } else if (res && res.msg) C.toast(res.msg, 'rose');
        showShop(run, onLeave, onBuy, handlers);
      });

      slot.append(card, tagBtn);
      modGrid.appendChild(slot);
    }
    rug.appendChild(modGrid);

    const svcHead = U.el('p', 'ark-eyebrow emerald', '随船补给与紧急焊修');
    svcHead.style.position = 'relative';
    svcHead.style.zIndex = '2';
    rug.appendChild(svcHead);

    const svcRow = U.el('div', 'shop-service-row');
    const svcItems = stock.filter((s) => s.type === 'fuel' || s.type === 'repair');
    for (const item of svcItems) {
      const p = run.player || {};
      const atMax = item.type === 'fuel' ? (p.fuel >= p.fuelMax - 0.5) : (p.hull >= p.hullMax - 0.5);
      const canAfford = (run.scrap || 0) >= item.price;
      const card = U.el('div', 'shop-service-card');
      card.innerHTML =
        `<div style="display:flex;align-items:center;gap:10px;">` +
        `<div class="mod-row-icon">${I.miscIcon(item.type)}</div>` +
        `<div><div style="font-family:var(--font-display);font-size:15px;font-weight:700;">${item.name}</div>` +
        `<div style="font-size:12px;color:var(--ink-secondary);">${atMax ? '当前已满值' : item.desc}</div></div>` +
        `</div>`;
      const b = U.el('button', 'sts-price-tag' + (!item.sold && !canAfford ? ' cant-afford' : ''));
      b.type = 'button';
      b.disabled = !!item.sold || !canAfford || atMax;
      b.innerHTML = item.sold ? '已购' : atMax ? '已满' : `${I.miscIcon('scrap')}<span>${item.price}</span>`;
      b.addEventListener('click', () => {
        const res = onBuy && onBuy(item);
        if (res && res.ok) {
          if (R.Audio) R.Audio.blip(620);
          C.toast(res.msg || '补给完成', 'emerald');
        }
        showShop(run, onLeave, onBuy, handlers);
      });
      card.appendChild(b);
      svcRow.appendChild(card);
    }
    rug.appendChild(svcRow);

    layout.append(counter, rug);
    root.appendChild(layout);
    C.updateTopbar(run, 'shop', handlers);
  }

  /* ---------- P6 · Rest Hearth Sanctuary ---------- */
  function showRest(run, onLeave, onAction, handlers) {
    const root = $('screen-rest');
    if (!root) return;
    U.clear(root);

    const p = run.player || {};
    const ship = (R.Modules && R.Modules.compute(run)) || run.ship || {};
    const actions = run.restActions || [];
    const wrap = U.el('div', 'rest-wrap');

    const vitals = U.el('div', 'tac-frame emerald rest-vitals');
    const hullPct = Math.max(0, Math.min(100, ((p.hull || 0) / Math.max(1, p.hullMax || 1)) * 100));
    const fuelPct = Math.max(0, Math.min(100, ((p.fuel || 0) / Math.max(1, p.fuelMax || 1)) * 100));
    vitals.innerHTML =
      `<div class="vital-meter">` +
      `<div class="vital-head"><span>船体完整度</span><b class="num" id="rest-hull-txt">${Math.round(p.hull)} / ${Math.round(p.hullMax)}</b></div>` +
      `<div class="vital-track"><div class="vital-fill" style="width:${hullPct.toFixed(1)}%"></div><div class="vital-preview" id="rest-hull-prev" style="left:${hullPct.toFixed(1)}%;width:0%"></div></div>` +
      `</div>` +
      `<div class="vital-meter">` +
      `<div class="vital-head"><span>燃料余量</span><b class="num" id="rest-fuel-txt">${Math.round(p.fuel)} / ${Math.round(p.fuelMax)}</b></div>` +
      `<div class="vital-track"><div class="vital-fill fuel" style="width:${fuelPct.toFixed(1)}%"></div><div class="vital-preview" id="rest-fuel-prev" style="left:${fuelPct.toFixed(1)}%;width:0%"></div></div>` +
      `</div>`;
    wrap.appendChild(vitals);

    function setPreview(kind, addAmt) {
      if (kind === 'hull') {
        const el = $('rest-hull-prev');
        const tx = $('rest-hull-txt');
        const next = Math.min(p.hullMax, p.hull + addAmt);
        const w = Math.max(0, ((next - p.hull) / Math.max(1, p.hullMax)) * 100);
        if (el) el.style.width = w.toFixed(1) + '%';
        if (tx) tx.innerHTML = `${Math.round(p.hull)} <span style="color:var(--emerald-bright)">→ ${Math.round(next)}</span> / ${Math.round(p.hullMax)}`;
      } else if (kind === 'fuel') {
        const el = $('rest-fuel-prev');
        const tx = $('rest-fuel-txt');
        const next = Math.min(p.fuelMax, p.fuel + addAmt);
        const w = Math.max(0, ((next - p.fuel) / Math.max(1, p.fuelMax)) * 100);
        if (el) el.style.width = w.toFixed(1) + '%';
        if (tx) tx.innerHTML = `${Math.round(p.fuel)} <span style="color:var(--emerald-bright)">→ ${Math.round(next)}</span> / ${Math.round(p.fuelMax)}`;
      }
    }
    function clearPreview() {
      const hp = $('rest-hull-prev'), fp = $('rest-fuel-prev');
      const ht = $('rest-hull-txt'), ft = $('rest-fuel-txt');
      if (hp) hp.style.width = '0%';
      if (fp) fp.style.width = '0%';
      if (ht) ht.textContent = `${Math.round(p.hull)} / ${Math.round(p.hullMax)}`;
      if (ft) ft.textContent = `${Math.round(p.fuel)} / ${Math.round(p.fuelMax)}`;
    }

    const grid = U.el('div', 'rest-grid');

    // Left: Campfire Hearth + Large Action Medallions
    const leftCol = U.el('div', 'tac-frame amber rest-hearth-panel');
    leftCol.innerHTML =
      `<div style="position:relative;z-index:2;width:100%;display:flex;justify-content:space-between;align-items:center;">` +
      `<p class="ark-eyebrow amber">避风港篝火</p>` +
      `<span class="tac-pill amber">整备与喘息</span>` +
      `</div>` +
      `${I.hearthArt()}`;

    const medWrap = U.el('div', 'rest-medallions');
    medWrap.style.position = 'relative';
    medWrap.style.zIndex = '2';
    const ops = actions.filter((a) => a.id.indexOf('install:') !== 0);
    if (!ops.length) {
      medWrap.appendChild(U.el('p', 'mod-row-desc', '船体与燃料已恢复至最佳状态，可在右侧锻造架替换硬点模块，或直接起航。'));
    } else {
      for (const a of ops) {
        const ico = a.id === 'repair' ? I.miscIcon('repair')
          : a.id === 'refuel' ? I.miscIcon('fuel')
          : a.id === 'refine' ? I.moduleIcon('refinery')
          : I.moduleIcon('drone');

        const btn = U.el('button', 'hearth-medallion');
        btn.type = 'button';
        btn.disabled = !!a.disabled;
        btn.innerHTML =
          `<div class="hearth-medallion-badge">${ico}</div>` +
          `<h3>${a.name}</h3>` +
          `<p>${a.desc || ''}</p>`;
        btn.addEventListener('mouseenter', () => {
          if (a.id === 'repair') setPreview('hull', 30);
          else if (a.id === 'drone') setPreview('hull', 15);
          else if (a.id === 'refuel') setPreview('fuel', 40);
          else if (a.id === 'refine') setPreview('fuel', 25);
        });
        btn.addEventListener('mouseleave', clearPreview);
        btn.addEventListener('click', () => onAction && onAction(a));
        medWrap.appendChild(btn);
      }
    }
    leftCol.appendChild(medWrap);

    const lSpacer = U.el('div');
    lSpacer.style.flex = '1 1 auto';
    leftCol.appendChild(lSpacer);

    const leaveBtn = U.el('button', 'tac-btn primary', '整备完毕 · 开启星门离开 ▸');
    leaveBtn.type = 'button';
    leaveBtn.id = 'btn-rest-leave';
    leaveBtn.style.position = 'relative';
    leaveBtn.style.zIndex = '2';
    leaveBtn.addEventListener('click', () => onLeave && onLeave());
    leftCol.appendChild(leaveBtn);

    // Right: Hardpoint Forge Bench
    const rightCol = U.el('div', 'tac-frame rest-rig-col');
    rightCol.innerHTML =
      `<div style="position:relative;z-index:2;display:flex;justify-content:space-between;align-items:center;">` +
      `<p class="ark-eyebrow">硬点锻造台</p>` +
      `<span class="tac-pill cyan">槽位 ${ship.slotsUsed}/${ship.slotsMax} · 电力 ${ship.powerDraw}/${ship.powerCap}</span>` +
      `</div>`;

    const rigBody = U.el('div');
    rigBody.style.position = 'relative';
    rigBody.style.zIndex = '2';
    rigBody.style.display = 'grid';
    rigBody.style.gap = '8px';

    const installActs = actions.filter((a) => a.id.indexOf('install:') === 0);
    const invHead = U.el('div', null, `货舱待装模块 (${installActs.length})`);
    invHead.style.fontSize = '12px';
    invHead.style.fontWeight = '700';
    invHead.style.color = 'var(--gold)';
    rigBody.appendChild(invHead);

    if (!installActs.length) {
      rigBody.appendChild(U.el('div', 'mod-row-desc', '货舱里没有等待安装的模块。'));
    } else {
      for (const a of installActs) {
        const modId = a.id.slice(8);
        const def = R.Modules ? R.Modules.get(modId) : null;
        const row = U.el('div', 'mod-row ' + ((def && def.rarity) || 'common'));
        row.innerHTML =
          `<div class="mod-row-icon">${I.moduleIcon(modId)}</div>` +
          `<div class="mod-row-main"><div class="mod-row-title">${def ? def.name : a.name} <span class="tac-pill violet">节拍校准</span></div>` +
          `<div class="mod-row-desc">${a.desc || ''}</div></div>`;
        const b = U.el('button', 'tac-btn sm ' + (a.disabled ? 'ghost' : 'primary'), a.disabled ? '槽电不足' : '校准安装');
        b.type = 'button';
        b.disabled = !!a.disabled;
        b.addEventListener('click', () => onAction && onAction(a));
        row.appendChild(b);
        rigBody.appendChild(row);
      }
    }

    const curHead = U.el('div', null, `已装配硬点 (${(run.modules || []).length}) · 可拆下腾挪电力与槽位`);
    curHead.style.fontSize = '12px';
    curHead.style.fontWeight = '700';
    curHead.style.color = 'var(--ink-secondary)';
    curHead.style.marginTop = '8px';
    rigBody.appendChild(curHead);

    if (!(run.modules || []).length) {
      rigBody.appendChild(U.el('div', 'mod-row-desc', '当前尚未在船体挂载模块。'));
    } else {
      for (const id of run.modules) {
        const def = R.Modules ? R.Modules.get(id) : null;
        if (!def) continue;
        const row = U.el('div', 'mod-row ' + (def.rarity || 'common'));
        row.innerHTML =
          `<div class="mod-row-icon">${I.moduleIcon(id)}</div>` +
          `<div class="mod-row-main"><div class="mod-row-title">${def.name}</div>` +
          `<div class="mod-row-desc">${C.formatModEffects(def)}</div></div>`;
        const uBtn = U.el('button', 'tac-btn sm ghost', '卸下至货舱');
        uBtn.type = 'button';
        uBtn.addEventListener('click', () => {
          if (handlers && handlers.uninstallModule) {
            handlers.uninstallModule(id);
            showRest(run, onLeave, onAction, handlers);
          }
        });
        row.appendChild(uBtn);
        rigBody.appendChild(row);
      }
    }

    rightCol.appendChild(rigBody);
    grid.append(leftCol, rightCol);
    wrap.appendChild(grid);
    root.appendChild(wrap);
    C.updateTopbar(run, 'rest', handlers);
  }

  /* ---------- P7 · Storybook Event Encounter ---------- */
  function decorateEventDesc(desc) {
    return (desc || '').split('·').map((seg) => {
      const s = seg.trim();
      let cls = '';
      if (/失败|-\d+|熔毁|过载/.test(s)) cls = 'crimson';
      else if (/QTE|节奏|长按|消耗/.test(s)) cls = 'amber';
      else if (/DATA|稀有|蓝本|模块/.test(s)) cls = 'violet';
      else if (/\+/.test(s)) cls = 'emerald';
      return `<span class="tac-pill ${cls}">${s}</span>`;
    }).join('');
  }

  function showEvent(run, event, onChoice, handlers) {
    const root = $('screen-event');
    if (!root) return;
    clearEventKeys();
    U.clear(root);

    const tome = U.el('div', 'tac-frame violet event-tome');

    const artPage = U.el('div', 'event-art-page');
    artPage.style.position = 'relative';
    artPage.style.zIndex = '2';
    artPage.innerHTML =
      `<div>` +
      `<div class="event-art-frame">${I.eventArt(event.title)}</div>` +
      `<div class="event-art-caption">未知遭遇记录 · ${event.title || '残骸信标'}</div>` +
      `</div>` +
      `<div class="ornate-rule">❖</div>`;
    tome.appendChild(artPage);

    const storyPage = U.el('div', 'event-story-page');
    storyPage.style.position = 'relative';
    storyPage.style.zIndex = '2';
    storyPage.innerHTML =
      `<div><p class="ark-eyebrow violet">深空遭遇事件</p><h1>${event.title || '未知信号'}</h1></div>` +
      `<p class="event-text">${event.text || ''}</p>`;

    const list = U.el('div', 'event-choices');
    const choices = event.choices || [];
    choices.forEach((c, idx) => {
      const btn = U.el('button', 'event-choice-btn');
      btn.type = 'button';
      btn.disabled = !!c.disabled;
      btn.innerHTML =
        `<div class="event-choice-head"><kbd class="tac-kbd">${idx + 1}</kbd><span>${c.label}</span></div>` +
        `<div class="event-choice-tags">${decorateEventDesc(c.desc || '')}</div>`;
      btn.addEventListener('click', () => {
        clearEventKeys();
        onChoice && onChoice(c);
      });
      list.appendChild(btn);
    });
    storyPage.appendChild(list);

    eventKeyHandler = (e) => {
      if (!root.classList.contains('active')) return;
      if ($('ship-drawer') && $('ship-drawer').classList.contains('active')) return;
      if ($('system-modal') && $('system-modal').classList.contains('active')) return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= choices.length) {
        const ch = choices[num - 1];
        if (ch && !ch.disabled) {
          e.preventDefault();
          clearEventKeys();
          onChoice && onChoice(ch);
        }
      }
    };
    window.addEventListener('keydown', eventKeyHandler);

    tome.appendChild(storyPage);
    root.appendChild(tome);
    C.updateTopbar(run, 'event', handlers);
  }

  /* ---------- P9 · Dawn Chronicle / Memorial Plaque ---------- */
  function showEnd(run, result, onReturn, handlers) {
    const root = $('screen-end');
    if (!root) return;
    clearEventKeys();
    C.hideTopbar();
    U.clear(root);

    const won = !!(result && result.won);
    const shell = U.el('div', 'tac-frame ' + (won ? 'amber' : 'crimson') + ' end-shell tac-scroll');

    const head = U.el('div', 'end-head');
    head.innerHTML =
      `<div>` +
      `<p class="ark-eyebrow ${won ? 'amber' : 'crimson'}">${won ? '黎明突围纪事' : '沉船残响记录'}</p>` +
      `<h1>${(result && result.title) || (won ? '穿过风暴' : '船体解体')}</h1>` +
      `<p style="margin:8px 0 0;color:var(--ink-secondary);font-size:14px;">${(result && result.msg) || ''}</p>` +
      `</div>` +
      `<div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">` +
      `<span class="wax-seal">${won ? '凯旋生还' : '航路终焉'}</span>` +
      `<span class="tac-pill violet">带回黑匣子资料 +${run ? run.data || 0 : 0}</span>` +
      `</div>`;
    shell.appendChild(head);

    if (run && Array.isArray(run.path) && run.path.length) {
      const rWrap = U.el('div');
      rWrap.style.position = 'relative';
      rWrap.style.zIndex = '2';
      rWrap.innerHTML = '<p class="ark-eyebrow" style="margin-bottom:8px;">航行履历追记</p>';
      const replay = U.el('div', 'end-replay tac-scroll');
      run.path.forEach((n, idx) => {
        const step = U.el('div', 'replay-step');
        const chip = U.el('span', 'replay-node');
        chip.innerHTML = `${I.nodeStamp(n.type)}<span>第${(n.zone || 0) + 1}区${(n.row || 0) + 1}段 · ${n.name}</span>`;
        step.appendChild(chip);
        if (idx < run.path.length - 1) step.appendChild(U.el('span', 'replay-arrow', '→'));
        replay.appendChild(step);
      });
      rWrap.appendChild(replay);
      shell.appendChild(rWrap);
    }

    const grid = U.el('div', 'end-grid');

    const bCol = U.el('div');
    bCol.innerHTML = '<p class="ark-eyebrow" style="margin-bottom:10px;">终局随船武装</p>';
    const bList = U.el('div');
    bList.style.display = 'grid';
    bList.style.gap = '8px';
    const mods = (run && run.modules) || [];
    if (!mods.length) {
      bList.appendChild(U.el('div', 'mod-row-desc', '未挂载任何外挂模块。'));
    } else {
      for (const id of mods) {
        const def = R.Modules ? R.Modules.get(id) : null;
        if (!def) continue;
        const row = U.el('div', 'mod-row ' + (def.rarity || 'common'));
        row.innerHTML =
          `<div class="mod-row-icon">${I.moduleIcon(id)}</div>` +
          `<div class="mod-row-main"><div class="mod-row-title">${def.name}</div><div class="mod-row-desc">${C.formatModEffects(def)}</div></div>`;
        bList.appendChild(row);
      }
    }
    bCol.appendChild(bList);

    const sCol = U.el('div');
    sCol.innerHTML = '<p class="ark-eyebrow" style="margin-bottom:10px;">黑匣子航程统计</p>';
    const sGrid = U.el('div', 'end-stat-grid');
    for (const s of ((result && result.stats) || [])) {
      const k = Array.isArray(s) ? s[0] : s.k;
      const v = Array.isArray(s) ? s[1] : s.v;
      const tile = U.el('div', 'end-stat-tile');
      tile.innerHTML = `<div class="k">${k == null ? '' : k}</div><div class="v">${v == null ? '' : v}</div>`;
      sGrid.appendChild(tile);
    }
    sCol.appendChild(sGrid);

    grid.append(bCol, sCol);
    shell.appendChild(grid);

    const foot = U.el('div');
    foot.style.position = 'relative';
    foot.style.zIndex = '2';
    foot.style.display = 'flex';
    foot.style.gap = '12px';
    foot.style.flexWrap = 'wrap';
    foot.style.marginTop = '6px';

    const backBtn = U.el('button', 'tac-btn primary', '返回干船坞解锁蓝图 ▸');
    backBtn.type = 'button';
    backBtn.id = 'btn-end';
    backBtn.addEventListener('click', () => {
      if (typeof onReturn === 'function') onReturn();
      else if (handlers && handlers.end) handlers.end();
    });
    foot.appendChild(backBtn);

    if (handlers && handlers.restartRun) {
      const againBtn = U.el('button', 'tac-btn ghost', '以同配置再次启航');
      againBtn.type = 'button';
      againBtn.addEventListener('click', () => handlers.restartRun());
      foot.appendChild(againBtn);
    }

    shell.appendChild(foot);
    root.appendChild(shell);
  }

  R.UINodes = { showReward, showShop, showRest, showEvent, showEnd, clearEventKeys };
})();
