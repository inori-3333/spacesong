/* ============================================================================
   SPACESONG ROGUE · UI Facade (backwards-compatible Rogue.UI contract)
   ============================================================================ */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const C = R.UIChrome;
  const $ = (id) => document.getElementById(id);

  const SCREENS = ['title', 'shipyard', 'map', 'reward', 'shop', 'rest', 'event', 'pause', 'end'];
  let handlers = {};
  let keyHookInstalled = false;

  function showOnly(name) {
    if (R.UINodes && R.UINodes.clearEventKeys && name !== 'event') R.UINodes.clearEventKeys();
    for (const s of SCREENS) {
      const el = $('screen-' + s);
      if (el) el.classList.toggle('active', s === name);
    }
  }

  function hide() {
    if (R.UINodes && R.UINodes.clearEventKeys) R.UINodes.clearEventKeys();
    for (const s of SCREENS) {
      const el = $('screen-' + s);
      if (el) el.classList.remove('active');
    }
    if (C) C.hideTopbar();
  }

  function toast(text, cls) {
    if (C) C.toast(text, cls);
  }

  function init(h) {
    handlers = h || {};
    if (C && C.init) C.init();
    if (!keyHookInstalled) {
      keyHookInstalled = true;
      window.addEventListener('keydown', (e) => {
        if (C && C.handleGlobalKey && C.handleGlobalKey(e)) {
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      }, true);
    }
  }

  function showTitle(meta) {
    if (C) C.hideTopbar();
    showOnly('title');
    if (R.UITitle) R.UITitle.renderTitle(meta, handlers);
  }

  function showShipyard(meta, onLaunch) {
    if (C) C.hideTopbar();
    showOnly('shipyard');
    if (R.UIShipyard) R.UIShipyard.renderShipyard(meta, onLaunch, handlers);
  }

  function showMap(run, choices, onPick) {
    showOnly('map');
    if (C) C.updateTopbar(run, 'map', handlers);
    if (R.UIMap) R.UIMap.showMap(run, choices, onPick, handlers);
  }

  function showReward(run, cards, onPick) {
    showOnly('reward');
    if (C) C.updateTopbar(run, 'reward', handlers);
    if (R.UINodes) R.UINodes.showReward(run, cards, onPick, handlers);
  }

  function showShop(run, onLeave, onBuy) {
    showOnly('shop');
    if (R.UINodes) R.UINodes.showShop(run, onLeave, onBuy, handlers);
  }

  function showRest(run, onLeave, onAction) {
    showOnly('rest');
    if (R.UINodes) R.UINodes.showRest(run, onLeave, onAction, handlers);
  }

  function showEvent(run, event, onChoice) {
    showOnly('event');
    if (R.UINodes) R.UINodes.showEvent(run, event, onChoice, handlers);
  }

  function showPause(run) {
    showOnly('pause');
    if (run && C) C.updateTopbar(run, 'pause', handlers);
    if (R.UITitle) R.UITitle.renderPause(run, handlers);
  }

  function showEnd(run, result, onReturn) {
    showOnly('end');
    if (R.UINodes) R.UINodes.showEnd(run, result, onReturn, handlers);
  }

  R.UI = {
    init,
    showTitle,
    showShipyard,
    showMap,
    showReward,
    showShop,
    showRest,
    showEvent,
    showEnd,
    showPause,
    hide,
    toast,
  };
})();
