/* ============================================================================
   SPACESONG ROGUE · P1 Title Screen & Archivist Tome Modals (Manual/Codex/Set)
   ============================================================================ */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  const I = R.Icons;
  const C = R.UIChrome;
  const $ = (id) => document.getElementById(id);

  const REDUCED_KEY = 'spacesong.rogue.reducedMotion';
  const HQ_KEY = 'spacesong.rogue.hq';

  function applySavedPrefs() {
    try {
      if (localStorage.getItem(REDUCED_KEY) === '1') document.body.classList.add('reduced-motion');
      const hq = localStorage.getItem(HQ_KEY);
      if (hq === '1' && window.SpacesongGL && window.SpacesongGL.setQualityMode) {
        window.SpacesongGL.setQualityMode(true);
      }
    } catch (e) { /* ignore */ }
  }

  function renderTitle(meta, handlers) {
    const root = $('screen-title');
    if (!root) return;
    U.clear(root);

    const top = U.el('div', 'title-top');
    top.innerHTML =
      `<span class="title-chapter-tag">第九星区 · 深空巡航纪事</span>` +
      `<a class="tac-btn sm ghost" href="index.html" style="text-decoration:none;">经典信标模式 ↗</a>`;
    root.appendChild(top);

    const body = U.el('div', 'title-body');
    body.innerHTML =
      `<div class="title-crest-wrap">${I.titleCrestArt()}</div>` +
      `<h1 class="title-logo">SPACESONG</h1>` +
      `<p class="title-cn">太 空 挽 歌</p>` +
      `<div class="ornate-rule">❖</div>` +
      `<p class="title-lead">第九星区已被时空风暴吞噬。<br />你只有一艘旧船、一间货舱，与一条纵贯三幕、九道航标的孤旅航道。</p>`;

    const nav = U.el('nav', 'title-nav');
    nav.setAttribute('aria-label', '主菜单');

    const items = [
      {
        id: 'btn-start',
        cls: 'spire-menu-item primary',
        label: '开始远征',
        tag: '前往干船坞整备',
        onClick: () => handlers.titleStart && handlers.titleStart(),
      },
      {
        cls: 'spire-menu-item',
        label: '蓝图与敌情图鉴',
        tag: '模块 · 敌舰档案',
        onClick: () => openSystemModal('codex', { inRun: false, meta, handlers }),
      },
      {
        id: 'btn-howto',
        cls: 'spire-menu-item',
        label: '航行手册与键位',
        tag: '操作与校准协议',
        onClick: () => openSystemModal('manual', { inRun: false, meta, handlers }),
      },
      {
        cls: 'spire-menu-item',
        label: '音频与画面设置',
        tag: '音轨 · 渲染策略',
        onClick: () => openSystemModal('settings', { inRun: false, meta, handlers }),
      },
    ];

    for (const it of items) {
      const btn = U.el('button', it.cls);
      btn.type = 'button';
      if (it.id) btn.id = it.id;
      btn.innerHTML = `<span>${it.label}</span><span class="si-tag">${it.tag}</span>`;
      btn.addEventListener('mouseenter', () => { if (R.Audio && R.Audio.hover) R.Audio.hover(); });
      btn.addEventListener('click', it.onClick);
      nav.appendChild(btn);
    }

    body.appendChild(nav);
    root.appendChild(body);

    const m = meta || { data: 0, runs: 0, wins: 0, best: 0 };
    const foot = U.el('div', 'title-foot');
    foot.innerHTML =
      `<span>三大星区 × 九道航段 · 约半小时一次完整远征</span>` +
      `<div style="display:flex;gap:18px;flex-wrap:wrap;">` +
      `<span class="data">黑匣子资料 <b>${m.data || 0}</b></span>` +
      `<span>出航次数 <b>${m.runs || 0}</b></span>` +
      `<span>生还通关 <b>${m.wins || 0}</b></span>` +
      `<span>最快纪录 <b>${m.best > 0 ? U.fmtTime(m.best) : '--:--'}</b></span>` +
      `</div>`;
    root.appendChild(foot);
  }

  /* ---------- System / Pause / Manual / Codex / Settings ---------- */
  function buildManualContent() {
    const grid = U.el('div', 'manual-grid');

    const c1 = U.el('div', 'manual-card');
    c1.innerHTML =
      `<h3>飞行与战斗操作</h3>` +
      `<ul class="manual-list">` +
      `<li><kbd class="tac-kbd">鼠标</kbd><span>左右偏离准星转向（回中心即直飞）· 左键按住推进</span></li>` +
      `<li><kbd class="tac-kbd">W</kbd><kbd class="tac-kbd">A</kbd><kbd class="tac-kbd">S</kbd><kbd class="tac-kbd">D</kbd><span>推进 / 左转 / 反推减速 / 右转</span></li>` +
      `<li><kbd class="tac-kbd">Space</kbd><span>加力冲刺（高速脱离，需消耗燃料）</span></li>` +
      `<li><kbd class="tac-kbd">F</kbd><kbd class="tac-kbd">右键</kbd><span>激光齐射（留意武器热量条，过热将锁定 3 秒）</span></li>` +
      `<li><kbd class="tac-kbd">E</kbd><span>打捞残骸 / 停靠空间站 / 调查信标 / 长按 2 秒撤离</span></li>` +
      `<li><kbd class="tac-kbd">J</kbd><span>紧急抛货：丢弃半数矿石以减轻质量、提高逃逸推力</span></li>` +
      `</ul>`;

    const c2 = U.el('div', 'manual-card');
    c2.innerHTML =
      `<h3>战斗结算与驱离手段</h3>` +
      `<ul class="manual-list">` +
      `<li><span class="tac-pill crimson">歼灭</span><span>激光摧毁敌舰船体 → 全额缴获废料与蓝图奖励</span></li>` +
      `<li><span class="tac-pill cyan">脉冲 [Q]</span><span>需装配 EMP 发生器，耗 8 燃料削减敌军士气并瘫痪无人机</span></li>` +
      `<li><span class="tac-pill amber">威慑 [H]</span><span>己方威慑值 ≥ 敌舰胆量时削减 50 士气；不足则会激怒敌人</span></li>` +
      `<li><span class="tac-pill">撤离 [E]</span><span>靠近星门长按 E 两秒强行突围（损失半数矿石，旗舰战禁止逃跑）</span></li>` +
      `</ul>`;

    const c3 = U.el('div', 'manual-card');
    c3.innerHTML =
      `<h3>三大校准仪 QTE 协议</h3>` +
      `<ul class="manual-list">` +
      `<li><span class="tac-pill cyan">谐振锁定</span><span>收缩光环落入金色亮区时按 Space 或点击完成采集</span></li>` +
      `<li><span class="tac-pill emerald">牵引焊接</span><span>按住 E 蓄力，游标停入绿区时松手（超载过久将崩断）</span></li>` +
      `<li><span class="tac-pill violet">节拍校准</span><span>依序敲击提示的 A / D / Space 对齐机械硬点接头</span></li>` +
      `</ul>`;

    const c4 = U.el('div', 'manual-card');
    c4.innerHTML =
      `<h3>常用航行捷径</h3>` +
      `<ul class="manual-list">` +
      `<li><kbd class="tac-kbd">Tab</kbd><span>随时翻开 / 收起舰船手账与货舱详情抽屉</span></li>` +
      `<li><kbd class="tac-kbd">Esc</kbd><span>暂停航行 / 取消当前校准 / 关闭浮窗</span></li>` +
      `<li><kbd class="tac-kbd">M</kbd><span>静音开关切换</span></li>` +
      `</ul>`;

    grid.append(c1, c2, c3, c4);
    return grid;
  }

  function buildCodexContent(meta) {
    const wrap = U.el('div');
    wrap.style.display = 'grid';
    wrap.style.gap = '18px';
    const unlockedMods = new Set((meta && meta.unlocked && meta.unlocked.modules) || []);

    const mSec = U.el('div');
    mSec.innerHTML = '<p class="ark-eyebrow" style="margin-bottom:10px;">外挂模块与遗物蓝图 (10)</p>';
    const mGrid = U.el('div', 'manual-grid');
    const mods = (R.Modules && R.Modules.list) ? R.Modules.list() : [];
    const rarityLabel = { common: '常规', rare: '稀有', epic: '传奇' };
    for (const def of mods) {
      const unlocked = unlockedMods.has(def.id);
      const card = U.el('div', 'mod-row ' + (def.rarity || 'common'));
      card.innerHTML =
        `<div class="mod-row-icon">${I.moduleIcon(def.id)}</div>` +
        `<div class="mod-row-main">` +
        `<div class="mod-row-title">${def.name} <span class="tac-pill ${def.rarity === 'rare' ? 'violet' : ''}">${rarityLabel[def.rarity] || '常规'}</span>` +
        `<span class="tac-pill ${unlocked ? 'emerald' : 'amber'}">${unlocked ? '已收录' : `${def.unlockCost} 资料解锁`}</span></div>` +
        `<div class="mod-row-desc">${C.formatModEffects(def)}</div>` +
        `<div class="mod-row-meta">槽位 ${C && C.slotLabel ? C.slotLabel(def.slot) : def.slot} · 质量 ${def.mass} 吨 · 耗电 ${def.power} · 基价 ${def.price} 废料</div>` +
        `</div>`;
      mGrid.appendChild(card);
    }
    mSec.appendChild(mGrid);
    wrap.appendChild(mSec);

    const eSec = U.el('div');
    eSec.innerHTML = '<p class="ark-eyebrow crimson" style="margin-bottom:10px;">已知深空敌对目标</p>';
    const eGrid = U.el('div', 'manual-grid');
    const enemies = (R.Combat && R.Combat.ENEMIES) ? Object.values(R.Combat.ENEMIES) : [];
    for (const e of enemies) {
      const card = U.el('div', 'mod-row');
      card.style.borderLeftColor = e.color || 'var(--crimson)';
      card.innerHTML =
        `<div class="mod-row-main">` +
        `<div class="mod-row-title">${e.name} <span class="tac-pill">${e.kind}</span></div>` +
        `<div class="mod-row-desc">基础船体 ${e.hp} · 士气 ${e.morale || '免疫驱离'} · ${e.driveable ? `胆量 ${e.courage}` : '死斗不退'}</div>` +
        `</div>`;
      eGrid.appendChild(card);
    }
    eSec.appendChild(eGrid);
    wrap.appendChild(eSec);
    return wrap;
  }

  function buildSettingsContent() {
    const list = U.el('div');
    list.style.display = 'grid';
    list.style.gap = '10px';
    const settings = (R.Audio && R.Audio.getSettings) ? R.Audio.getSettings() : { muted: false, bgm: 0.16, sfx: 0.62 };

    const rMute = U.el('div', 'setting-row');
    rMute.innerHTML = '<div><strong>主音频开关</strong><div class="mod-row-desc">航行中可随时按 M 键静音</div></div>';
    const bMute = U.el('button', 'tac-btn sm ' + (settings.muted ? 'danger' : 'primary'), settings.muted ? '已静音（点击恢复）' : '音频开启中');
    bMute.type = 'button';
    bMute.addEventListener('click', () => {
      if (!R.Audio) return;
      const m = R.Audio.toggleMute();
      bMute.textContent = m ? '已静音（点击恢复）' : '音频开启中';
      bMute.className = 'tac-btn sm ' + (m ? 'danger' : 'primary');
    });
    rMute.appendChild(bMute);
    list.appendChild(rMute);

    const rBgm = U.el('div', 'setting-row');
    const bgmPct = Math.round((settings.bgm || 0) * 100);
    rBgm.innerHTML = `<div><strong>深空氛围音乐音量</strong><div class="mod-row-desc num" id="set-bgm-val">${bgmPct}%</div></div>`;
    const sBgm = document.createElement('input');
    sBgm.type = 'range'; sBgm.min = '0'; sBgm.max = '100'; sBgm.value = String(bgmPct);
    sBgm.addEventListener('input', () => {
      const v = Number(sBgm.value) / 100;
      if (R.Audio && R.Audio.setBgmVolume) R.Audio.setBgmVolume(v);
      const val = $('set-bgm-val');
      if (val) val.textContent = sBgm.value + '%';
    });
    rBgm.appendChild(sBgm);
    list.appendChild(rBgm);

    const rSfx = U.el('div', 'setting-row');
    const sfxPct = Math.round((settings.sfx || 0) * 100);
    rSfx.innerHTML = `<div><strong>武器 / 引擎 / 交互音效</strong><div class="mod-row-desc num" id="set-sfx-val">${sfxPct}%</div></div>`;
    const sSfx = document.createElement('input');
    sSfx.type = 'range'; sSfx.min = '0'; sSfx.max = '100'; sSfx.value = String(sfxPct);
    sSfx.addEventListener('input', () => {
      const v = Number(sSfx.value) / 100;
      if (R.Audio && R.Audio.setSfxVolume) R.Audio.setSfxVolume(v);
      const val = $('set-sfx-val');
      if (val) val.textContent = sSfx.value + '%';
    });
    rSfx.appendChild(sSfx);
    list.appendChild(rSfx);

    const GL = window.SpacesongGL;
    const isHQ = GL && GL.getQualityMode ? GL.getQualityMode() : false;
    const rGfx = U.el('div', 'setting-row');
    rGfx.innerHTML = '<div><strong>3D 景深与星域分辨率策略</strong><div class="mod-row-desc">动态模式会在复杂战斗时自动调节渲染尺度以维持流畅帧率</div></div>';
    const bGfx = U.el('button', 'tac-btn sm ' + (isHQ ? 'amber' : 'primary'), isHQ ? '固定高画质' : '动态 60fps 优先');
    bGfx.type = 'button';
    bGfx.addEventListener('click', () => {
      if (!GL || !GL.setQualityMode) return;
      const next = !GL.getQualityMode();
      GL.setQualityMode(next);
      try { localStorage.setItem(HQ_KEY, next ? '1' : '0'); } catch (e) { /* ignore */ }
      bGfx.textContent = next ? '固定高画质' : '动态 60fps 优先';
      bGfx.className = 'tac-btn sm ' + (next ? 'amber' : 'primary');
    });
    rGfx.appendChild(bGfx);
    list.appendChild(rGfx);

    const isRed = document.body.classList.contains('reduced-motion');
    const rMot = U.el('div', 'setting-row');
    rMot.innerHTML = '<div><strong>简化界面动效</strong><div class="mod-row-desc">关闭海图轨迹流动与火焰火星动画</div></div>';
    const bMot = U.el('button', 'tac-btn sm ' + (isRed ? 'amber' : 'ghost'), isRed ? '已简化动效' : '完整动效');
    bMot.type = 'button';
    bMot.addEventListener('click', () => {
      const next = !document.body.classList.contains('reduced-motion');
      document.body.classList.toggle('reduced-motion', next);
      try { localStorage.setItem(REDUCED_KEY, next ? '1' : '0'); } catch (e) { /* ignore */ }
      bMot.textContent = next ? '已简化动效' : '完整动效';
      bMot.className = 'tac-btn sm ' + (next ? 'amber' : 'ghost');
    });
    rMot.appendChild(bMot);
    list.appendChild(rMot);

    return list;
  }

  function renderSystemTabs(container, defaultTab, opts) {
    U.clear(container);
    const { inRun, run, meta, handlers, onClose } = opts;
    const box = U.el('div', 'tac-frame tac-modal-box');

    const head = U.el('div', 'tac-modal-head');
    const tabs = U.el('div', 'tac-modal-tabs');
    const body = U.el('div', 'tac-modal-body tac-scroll');

    const defs = [];
    if (inRun) defs.push({ id: 'pause', label: '航行控制' });
    defs.push({ id: 'manual', label: '航行手册' });
    defs.push({ id: 'codex', label: '蓝图与敌情' });
    defs.push({ id: 'settings', label: '系统设置' });

    let active = defs.some((d) => d.id === defaultTab) ? defaultTab : defs[0].id;

    function drawBody() {
      U.clear(body);
      for (const btn of tabs.querySelectorAll('.tac-tab')) {
        btn.classList.toggle('active', btn.dataset.tab === active);
      }
      if (active === 'pause') {
        const wrap = U.el('div');
        wrap.style.display = 'grid';
        wrap.style.gap = '16px';
        wrap.innerHTML =
          `<p class="ark-eyebrow">航行暂歇</p>` +
          `<h2 style="margin:0;font-family:var(--font-display);font-size:26px;color:var(--gold-bright);">引擎怠速停泊中</h2>` +
          `<p style="margin:0;color:var(--ink-secondary);line-height:1.8;">风暴就在星门之外。随时按 <kbd class="tac-kbd">Esc</kbd> 可立即恢复航行，或切换上方页签查阅攻略与设置。</p>`;

        const row = U.el('div');
        row.style.display = 'flex';
        row.style.gap = '10px';
        row.style.flexWrap = 'wrap';

        const bRes = U.el('button', 'tac-btn primary', '继续航行 [Esc]');
        bRes.type = 'button';
        bRes.addEventListener('click', () => {
          if (onClose) onClose();
          if (handlers && handlers.resume) handlers.resume();
        });
        row.appendChild(bRes);

        const bAbandon = U.el('button', 'tac-btn danger', '放弃本次远征');
        bAbandon.type = 'button';
        bAbandon.addEventListener('click', () => {
          C.confirm({
            kicker: '自毁警报',
            title: '确定要放弃当前远征吗？',
            body: `本局已带回的 ${run ? run.data : 0} 黑匣子资料将保留至船坞，当前飞船与模块进度会清空。`,
            confirmText: '确认放弃本局',
            danger: true,
            onConfirm: () => {
              if (onClose) onClose();
              if (handlers && handlers.abandon) handlers.abandon();
            },
          });
        });
        row.appendChild(bAbandon);
        wrap.appendChild(row);
        body.appendChild(wrap);
      } else if (active === 'manual') {
        body.appendChild(buildManualContent());
      } else if (active === 'codex') {
        body.appendChild(buildCodexContent(meta || (run && run.meta)));
      } else if (active === 'settings') {
        body.appendChild(buildSettingsContent());
      }
    }

    for (const d of defs) {
      const b = U.el('button', 'tac-tab', d.label);
      b.type = 'button';
      b.dataset.tab = d.id;
      b.addEventListener('click', () => { active = d.id; drawBody(); });
      tabs.appendChild(b);
    }

    const closeBtn = U.el('button', 'tac-btn sm ghost');
    closeBtn.type = 'button';
    closeBtn.innerHTML = I.miscIcon('close') + '<span>关闭</span>';
    closeBtn.addEventListener('click', () => {
      if (onClose) onClose();
      if (inRun && handlers && handlers.resume) handlers.resume();
    });

    head.append(tabs, closeBtn);
    box.append(head, body);
    container.appendChild(box);
    drawBody();
  }

  function openSystemModal(tab, opts) {
    const modal = $('system-modal');
    if (!modal) return;
    renderSystemTabs(modal, tab || 'manual', Object.assign({}, opts, {
      onClose: () => modal.classList.remove('active'),
    }));
    modal.classList.add('active');
  }

  function renderPause(run, handlers) {
    const root = $('screen-pause');
    if (!root) return;
    renderSystemTabs(root, 'pause', {
      inRun: true,
      run,
      meta: run && run.meta,
      handlers,
      onClose: null,
    });
  }

  applySavedPrefs();
  R.UITitle = { renderTitle, openSystemModal, renderPause, buildManualContent, buildCodexContent, buildSettingsContent };
})();
