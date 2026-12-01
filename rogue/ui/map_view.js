/* ============================================================================
   SPACESONG ROGUE · P3 Aged Parchment Scroll Map (#screen-map)
   ============================================================================ */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  const I = R.Icons;
  const C = R.UIChrome;
  const $ = (id) => document.getElementById(id);

  let selectedNode = null;
  let lastBannerKey = '';
  const ZONE_CN = ['一', '二', '三'];

  function nodeCoords(n) {
    const h1 = ((n.seed || 17) * 2654435761) >>> 0;
    const h2 = ((n.seed || 31) * 1597334677) >>> 0;
    const jx = (n.row === 8) ? 0 : ((h1 % 57) - 28);
    const jy = (n.row === 0 || n.row === 8) ? 0 : ((h2 % 25) - 12);
    const colBase = (n.row === 8) ? 410 : (170 + n.col * 240);
    return {
      x: colBase + jx,
      y: 950 - n.row * 102 + jy,
    };
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function buildSVG(run, choices, opts) {
    const zone = run.map.zones[run.zone];
    const W = 820, H = 1040;
    const chosen = new Set(choices || []);
    const pathSet = new Set(run.path || []);
    const readonly = !!(opts && opts.readonly);
    const onHover = opts && opts.onHover;
    const onClickNode = opts && opts.onClickNode;

    const svg = svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`,
      class: 'map-svg',
      role: 'img',
      'aria-label': '羊皮纸星区纵卷海图',
    });

    const bgLayer = svgEl('g');
    const edgeLayer = svgEl('g');
    const nodeLayer = svgEl('g');
    svg.append(bgLayer, edgeLayer, nodeLayer);

    // Parchment Compass Rose & faint astrolabe rings in sepia ink
    const compass = svgEl('g', {
      transform: 'translate(665, 860)',
      opacity: '0.16',
      stroke: '#4e371f',
      fill: 'none',
    });
    compass.appendChild(svgEl('circle', { r: 62, 'stroke-width': 1.6 }));
    compass.appendChild(svgEl('circle', { r: 44, 'stroke-width': 1, 'stroke-dasharray': '4 4' }));
    compass.appendChild(svgEl('path', { d: 'M0 -72V72M-72 0H72M-46 -46L46 46M-46 46L46 -46', 'stroke-width': 1.2 }));
    bgLayer.appendChild(compass);

    // Subtle sepia row rulings
    for (let r = 0; r < 9; r++) {
      const y = 950 - r * 102;
      bgLayer.appendChild(svgEl('line', {
        x1: 72, y1: y, x2: W - 46, y2: y,
        stroke: 'rgba(84, 58, 30, 0.16)', 'stroke-dasharray': '4 8',
      }));
      const lbl = svgEl('text', { x: 60, y: y + 4, class: 'node-row-tag' });
      lbl.textContent = r === 8 ? '终局' : `第${r + 1}段`;
      bgLayer.appendChild(lbl);
    }

    const all = [];
    for (const row of zone.rows) for (const n of row) all.push(n);

    const futureSet = new Set();
    const queue = (choices || []).slice();
    while (queue.length) {
      const cur = queue.shift();
      if (futureSet.has(cur)) continue;
      futureSet.add(cur);
      for (const nxt of cur.next || []) queue.push(nxt);
    }

    // Inked Bezier Trails
    for (const n of all) {
      const p1 = nodeCoords(n);
      for (const m of n.next) {
        const p2 = nodeCoords(m);
        const mx = (p1.x + p2.x) * 0.5 + ((m.col - n.col) * 20);
        const my = (p1.y + p2.y) * 0.5;
        const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;

        const live = ((run.node === n || (!run.node && n.row === -1)) && chosen.has(m)) || (run.node === n && chosen.has(m));
        const done = pathSet.has(n) && pathSet.has(m) && Math.abs(run.path.indexOf(n) - run.path.indexOf(m)) === 1;
        const dead = !done && !live && !readonly && choices && choices.length > 0 && !futureSet.has(m);

        edgeLayer.appendChild(svgEl('path', {
          d,
          class: 'map-edge' + (done ? ' done' : live ? ' live' : dead ? ' dead' : ''),
        }));
      }
    }

    // Hand-inked Node Stamps
    for (const n of all) {
      const pos = nodeCoords(n);
      const reachable = !readonly && chosen.has(n);
      const isDead = !readonly && !n.visited && !reachable && choices && choices.length > 0 && !futureSet.has(n) && n !== run.node;
      const cls = ['map-node'];
      if (n === run.node) cls.push('current');
      if (reachable) cls.push('reachable');
      if (n.visited) cls.push('visited');
      if (selectedNode === n) cls.push('selected');
      if (isDead) cls.push('dead');

      const g = svgEl('g', {
        class: cls.join(' '),
        transform: `translate(${pos.x.toFixed(1)},${pos.y.toFixed(1)})`,
      });

      const isBoss = n.type === 'boss';
      const rad = isBoss ? 38 : 24;

      if (reachable) {
        g.setAttribute('role', 'button');
        g.setAttribute('tabindex', '0');
        g.appendChild(svgEl('circle', { r: rad + 6, class: 'node-pulse' }));
        g.addEventListener('click', (e) => {
          e.stopPropagation();
          onClickNode && onClickNode(n, pos);
        });
        g.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClickNode && onClickNode(n, pos);
          }
        });
      }
      if (onHover) {
        g.addEventListener('mouseenter', () => onHover(n));
        g.addEventListener('focus', () => onHover(n));
      }

      const stampWrap = svgEl('g', { class: 'stamp-wrap' });
      stampWrap.appendChild(svgEl('circle', { r: rad, class: 'node-ink-bg' }));

      const size = isBoss ? 66 : 42;
      const iconBox = svgEl('g', { transform: `translate(${-size / 2},${-size / 2})` });
      iconBox.innerHTML = I.nodeStamp(n.type);
      const innerSvg = iconBox.firstElementChild;
      if (innerSvg) {
        innerSvg.setAttribute('width', String(size));
        innerSvg.setAttribute('height', String(size));
      }
      stampWrap.appendChild(iconBox);
      g.appendChild(stampWrap);

      // Slay the Spire hand-drawn Crimson Ink Ring around visited nodes
      if (n.visited) {
        const kr = rad + 3;
        g.appendChild(svgEl('path', {
          class: 'node-visited-ring',
          d: `M ${-kr},${-4} C ${-kr - 2},${-kr * 0.9} ${kr * 0.5},${-kr - 3} ${kr * 0.9},${-kr * 0.65} C ${kr + 4},${-kr * 0.15} ${kr * 0.9},${kr * 0.85} 2,${kr + 2} C ${-kr * 0.8},${kr + 2} ${-kr - 4},${kr * 0.45} ${-kr + 2},${-7}`,
        }));
      }

      if (n === run.node) {
        g.appendChild(svgEl('circle', {
          r: rad + 9,
          fill: 'none',
          stroke: '#9e242f',
          'stroke-width': 2.2,
          'stroke-dasharray': '5 3',
        }));
      }

      const lbl = svgEl('text', { class: 'node-lbl', y: rad + 16 });
      lbl.textContent = isBoss ? '旗舰 · 星区守门者' : (n.name || '');
      g.appendChild(lbl);

      const title = svgEl('title');
      title.textContent = `${n.name} · 第 ${n.row + 1} 航段`;
      g.appendChild(title);

      nodeLayer.appendChild(g);
    }

    return svg;
  }

  function renderSidebar(side, run, choices, previewNode, onPick, handlers) {
    U.clear(side);
    const zone = run.map.zones[run.zone];
    const n = previewNode || selectedNode || (choices && choices.length === 1 ? choices[0] : null);

    const head = U.el('div');
    head.innerHTML = `<p class="ark-eyebrow">航海日志</p><h2 style="margin:6px 0 0;font-family:var(--font-display);font-size:20px;color:var(--gold-bright);">第${ZONE_CN[run.zone] || (run.zone + 1)}星区 · ${zone.name}</h2>`;
    side.appendChild(head);

    const card = U.el('div', 'vellum-sheet');
    card.style.padding = '14px 16px';
    if (!n) {
      card.innerHTML =
        `<div style="font-family:var(--font-display);font-size:16px;font-weight:700;">择路启航</div>` +
        `<p style="margin:8px 0 0;font-size:13px;line-height:1.65;color:var(--ink-sepia-soft);">朱砂虚环标记着下一段可跃迁的航点。悬停可检视前路情报，单击两次或按确认键即可起航。</p>`;
    } else {
      const info = (R.Map && R.Map.INFO && R.Map.INFO[n.type]) || {};
      const isReachable = choices && choices.indexOf(n) >= 0;
      const risk = n.type === 'boss' ? '极高危 · 死斗禁逃' : n.type === 'elite' ? '高危 · 必落稀有蓝图' : n.type === 'combat' ? '敌舰遭遇' : n.type === 'gather' ? '低危采矿' : '安全停泊区';
      const riskCls = (n.type === 'boss' || n.type === 'elite') ? 'crimson' : n.type === 'combat' ? 'amber' : 'emerald';
      card.innerHTML =
        `<div style="display:flex;align-items:center;gap:10px;">` +
        `<span style="display:inline-flex;width:28px;height:28px;">${I.nodeStamp(n.type)}</span>` +
        `<strong style="font-family:var(--font-display);font-size:17px;">${n.name}</strong>` +
        `<span class="tac-pill ${riskCls}" style="margin-left:auto;">第 ${n.row + 1}/9 段</span>` +
        `</div>` +
        `<p style="margin:10px 0;font-size:13px;line-height:1.65;color:var(--ink-sepia-soft);">${info.desc || ''}</p>` +
        `<div class="tac-pill ${riskCls}">${risk}</div>`;

      if (isReachable) {
        const go = U.el('button', 'tac-btn primary', '跃迁进入此航点 ▸');
        go.type = 'button';
        go.style.width = '100%';
        go.style.marginTop = '12px';
        go.addEventListener('click', () => {
          if (R.Audio && R.Audio.warp) R.Audio.warp();
          onPick && onPick(n);
        });
        card.appendChild(go);
      }
    }
    side.appendChild(card);

    const legWrap = U.el('div');
    legWrap.innerHTML = '<p class="ark-eyebrow" style="margin-bottom:8px;">海图印记图例</p>';
    const leg = U.el('div', 'map-legend-grid');
    for (const type of ['combat', 'gather', 'rest', 'shop', 'event', 'elite', 'boss']) {
      const info = R.Map.INFO[type];
      const item = U.el('div', 'map-legend-item');
      item.innerHTML = I.nodeStamp(type) + `<span>${info.name}</span>`;
      leg.appendChild(item);
    }
    legWrap.appendChild(leg);
    side.appendChild(legWrap);

    const spacer = U.el('div');
    spacer.style.flex = '1 1 auto';
    side.appendChild(spacer);

    const quitBtn = U.el('button', 'tac-btn sm danger', '放弃本次远征');
    quitBtn.type = 'button';
    quitBtn.id = 'btn-map-quit';
    quitBtn.addEventListener('click', () => {
      C.confirm({
        kicker: '终止远征',
        title: '确认放弃当前远征？',
        body: `本局已带回的 ${run.data || 0} 黑匣子资料会保留，其余船体与航道记录将清空。`,
        confirmText: '确认放弃',
        danger: true,
        onConfirm: () => handlers && handlers.abandon && handlers.abandon(),
      });
    });
    side.appendChild(quitBtn);
  }

  function showMap(run, choices, onPick, handlers) {
    const root = $('screen-map');
    if (!root || !run || !run.map) return;
    selectedNode = null;
    U.clear(root);

    const zone = run.map.zones[run.zone];
    const shell = U.el('div', 'map-shell');

    const wrap = U.el('div', 'map-chart-wrap');
    const bar = U.el('div', 'map-banner-bar');
    bar.innerHTML =
      `<div><p class="ark-eyebrow">第${ZONE_CN[run.zone] || (run.zone + 1)}星区 · 星图卷轴</p><h1>${zone.name}</h1></div>` +
      `<span class="tac-pill amber">已航行 ${(run.path || []).length} 站 · 可上下卷动海图</span>`;
    wrap.appendChild(bar);

    const assembly = U.el('div', 'map-scroll-assembly');
    assembly.appendChild(U.el('div', 'scroll-roller'));
    const scroll = U.el('div', 'map-scroll');
    const svgBox = U.el('div', 'map-svg-box');
    const popover = U.el('div', 'map-jump-popover');
    popover.style.display = 'none';

    const side = U.el('aside', 'tac-frame map-sidebar');

    function hidePopover() {
      popover.style.display = 'none';
      U.clear(popover);
    }

    function showPopover(n, pos) {
      U.clear(popover);
      popover.style.left = ((pos.x / 820) * 100).toFixed(2) + '%';
      popover.style.top = ((pos.y / 1040) * 100).toFixed(2) + '%';
      const lbl = U.el('span', 'serif', `${n.name} · 第${n.row + 1}段`);
      lbl.style.fontSize = '12.5px';
      const go = U.el('button', 'tac-btn sm primary', '起航 ▸');
      go.type = 'button';
      go.addEventListener('click', (e) => {
        e.stopPropagation();
        if (R.Audio && R.Audio.warp) R.Audio.warp();
        onPick && onPick(n);
      });
      popover.append(lbl, go);
      popover.style.display = 'flex';
    }

    function redrawSVG() {
      const old = svgBox.querySelector('svg');
      const next = buildSVG(run, choices, {
        readonly: false,
        onHover: (n) => renderSidebar(side, run, choices, n, onPick, handlers),
        onClickNode: (n, pos) => {
          if (selectedNode === n) {
            if (R.Audio && R.Audio.warp) R.Audio.warp();
            onPick && onPick(n);
            return;
          }
          selectedNode = n;
          redrawSVG();
          showPopover(n, pos);
          renderSidebar(side, run, choices, n, onPick, handlers);
        },
      });
      if (old) svgBox.replaceChild(next, old);
      else svgBox.insertBefore(next, popover);
    }

    svgBox.addEventListener('click', () => {
      selectedNode = null;
      hidePopover();
      redrawSVG();
      renderSidebar(side, run, choices, null, onPick, handlers);
    });

    svgBox.appendChild(popover);
    redrawSVG();
    scroll.appendChild(svgBox);
    assembly.appendChild(scroll);
    assembly.appendChild(U.el('div', 'scroll-roller'));
    wrap.appendChild(assembly);
    shell.appendChild(wrap);

    renderSidebar(side, run, choices, null, onPick, handlers);
    shell.appendChild(side);
    root.appendChild(shell);

    const bKey = `${run.seed}:${run.zone}`;
    if (lastBannerKey !== bKey) {
      lastBannerKey = bKey;
      if (run.zone > 0) {
        const banner = U.el('div', 'tac-frame amber map-sector-banner');
        banner.innerHTML =
          `<p class="ark-eyebrow amber" style="justify-content:center;">抵达第${ZONE_CN[run.zone] || (run.zone + 1)}星区</p>` +
          `<div class="serif" style="font-size:26px;letter-spacing:0.18em;margin-top:6px;color:var(--gold-bright);">${zone.name}</div>`;
        root.appendChild(banner);
        setTimeout(() => { if (banner.parentNode) banner.parentNode.removeChild(banner); }, 1350);
      }
    }

    requestAnimationFrame(() => {
      const target = svgBox.querySelector('.map-node.current') || svgBox.querySelector('.map-node.reachable');
      if (target && target.scrollIntoView) {
        target.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
    });
  }

  R.UIMap = { showMap, buildSVG };
})();
