// js/game/restaurant-ui.js: Custom restaurant ordering & receipt UI, dining progress overlay,
// active food buff HUD pills, and "Eat Auckland" foodie checklist panel.
// Styled by css/restaurants.css, matching Slop Auckland's "City of Steals" aesthetic.

const MAX_TRAY_ITEMS = 4;

const CATEGORIES = [
  ['all', 'All'],
  ['mains', 'Mains'],
  ['sides', 'Sides'],
  ['drinks', 'Drinks'],
  ['desserts', 'Desserts']
];

const TIME_ORDER = ['midday', 'golden', 'twilight', 'midnight'];
const TIME_NAMES = {
  midday: 'Midday',
  golden: 'Golden',
  twilight: 'Twilight',
  midnight: 'Midnight'
};

const BUFF_META = {
  stamina: { icon: '⚡', hudIcon: '☕', label: 'Stamina' },
  armor: { icon: '🛡', hudIcon: '🛡', label: 'Armour' },
  speed: { icon: '🏃', hudIcon: '🏃', label: 'Speed' }
};

function el(tag, cls, parent, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

function formatNZD(amount) {
  const n = Number(amount) || 0;
  if (Math.abs(n - Math.round(n)) < 0.005) {
    return `NZ$${Math.round(n).toLocaleString('en-NZ')}`;
  }
  return `NZ$${n.toLocaleString('en-NZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function toIdSet(collection) {
  if (!collection) return new Set();
  if (collection instanceof Set) return collection;
  if (Array.isArray(collection)) return new Set(collection);
  if (typeof collection === 'object') return new Set(Object.keys(collection).filter((k) => collection[k]));
  return new Set();
}

function formatHours(hours) {
  if (!Array.isArray(hours) || !hours.length) return 'Open Daily';
  const set = new Set(hours);
  if (TIME_ORDER.every((t) => set.has(t))) return 'Open 24 Hours';
  if (set.size === 2 && set.has('midday') && set.has('golden')) return 'Midday – Golden';
  if (set.size === 3 && set.has('midday') && set.has('golden') && set.has('twilight')) return 'Midday – Twilight';
  if (set.size === 3 && set.has('golden') && set.has('twilight') && set.has('midnight')) return 'Golden – Midnight';
  return TIME_ORDER.filter((t) => set.has(t))
    .map((t) => TIME_NAMES[t] || t)
    .join(' · ');
}

function formatBuffPercent(val) {
  const n = Number(val) || 0;
  if (n > 1 && n < 2) return Math.round((n - 1) * 100);
  if (n > 0 && n <= 1) return Math.round(n * 100);
  return Math.round(n);
}

function formatBuffPill(buff) {
  if (!buff || !buff.type) return null;
  const meta = BUFF_META[buff.type] || { icon: '✦', label: buff.type };
  const dur = Number(buff.duration) > 0 ? ` · ${Math.round(buff.duration)}s` : '';
  if (buff.type === 'armor') {
    return {
      cls: 'rest-pill-armor',
      text: `${meta.icon} +${Math.round(Number(buff.value) || 0)} ${meta.label}${dur}`
    };
  }
  const pct = formatBuffPercent(buff.value);
  return {
    cls: buff.type === 'speed' ? 'rest-pill-speed' : 'rest-pill-stamina',
    text: `${meta.icon} ${meta.label} +${pct}%${dur}`
  };
}

function contrastInk(hex) {
  if (typeof hex !== 'string') return '#05080f';
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return '#05080f';
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.48 ? '#05080f' : '#ffffff';
}

function detectCurrentTimeId(game) {
  if (game?.ui?.settings?.time) return game.ui.settings.time;
  const active = document.querySelector('[data-time].active');
  if (active?.dataset?.time) return active.dataset.time;
  return 'golden';
}

function createRestaurantUI(game) {
  let disposed = false;
  let activeMenu = null;
  let prevInputBlocked = null;

  const navSound = (action) => {
    try {
      game?.emit?.('ui:navigate', { action });
    } catch { /* audio optional */ }
  };

  // --------------------------------------------------------------------------
  // 1. Eating Progress Overlay (bottom-center)
  // --------------------------------------------------------------------------
  const eatingHost = document.getElementById('game-ui') || document.body;
  const eatingEl = el('div', 'rest-eating', eatingHost);
  eatingEl.hidden = true;
  eatingEl.setAttribute('role', 'status');
  eatingEl.setAttribute('aria-live', 'polite');

  const eatingTop = el('div', 'rest-eating-top', eatingEl);
  const eatingLabel = el('span', 'rest-eating-label', eatingTop);
  const eatingSkipBtn = el('button', 'rest-eating-skip', eatingTop);
  eatingSkipBtn.type = 'button';
  eatingSkipBtn.hidden = true;
  el('span', 'rest-kbd', eatingSkipBtn, 'Space');
  el('span', '', eatingSkipBtn, 'Finish');

  const eatingTrack = el('div', 'rest-eating-track', eatingEl);
  const eatingFill = el('div', 'rest-eating-fill', eatingTrack);

  let currentSkipFn = null;
  let eatingVisible = false;

  eatingSkipBtn.addEventListener('click', () => {
    if (!eatingVisible || !currentSkipFn) return;
    navSound('select');
    const fn = currentSkipFn;
    currentSkipFn = null;
    fn();
  });

  function onEatingKeyDown(e) {
    if (!eatingVisible || !currentSkipFn || e.repeat) return;
    if (e.code === 'Space') {
      e.preventDefault();
      e.stopImmediatePropagation();
      navSound('select');
      const fn = currentSkipFn;
      currentSkipFn = null;
      fn();
    }
  }
  window.addEventListener('keydown', onEatingKeyDown, { capture: true });

  function formatEatingNames(items) {
    if (!Array.isArray(items) || !items.length) return 'Enjoying your meal…';
    const names = [];
    const seen = new Set();
    for (const it of items) {
      const name = typeof it === 'string' ? it : it?.name;
      if (name && !seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
    }
    if (!names.length) return 'Enjoying your meal…';
    if (names.length <= 3) return `Eating ${names.join(', ')}…`;
    return `Eating ${names.slice(0, 2).join(', ')} +${names.length - 2} more…`;
  }

  function showEatingProgress(items, progress01, onSkip) {
    if (disposed) return;
    const p = Math.max(0, Math.min(1, Number(progress01) || 0));
    eatingLabel.textContent = formatEatingNames(items);
    eatingFill.style.transform = `scaleX(${p.toFixed(4)})`;
    currentSkipFn = typeof onSkip === 'function' ? onSkip : null;
    eatingSkipBtn.hidden = !currentSkipFn;
    if (!eatingVisible) {
      eatingVisible = true;
      eatingEl.hidden = false;
    }
  }

  function hideEatingProgress() {
    eatingVisible = false;
    currentSkipFn = null;
    eatingEl.hidden = true;
    eatingFill.style.transform = 'scaleX(0)';
  }

  // --------------------------------------------------------------------------
  // 2. Active Food Buffs HUD Pills
  // --------------------------------------------------------------------------
  const buffsHost = document.querySelector('#game-ui .g-hud') || document.getElementById('game-ui') || document.body;
  const buffsEl = el('div', 'rest-buffs', buffsHost);
  buffsEl.hidden = true;
  buffsEl.setAttribute('aria-label', 'Active food buffs');
  let lastBuffKey = '';

  function normalizeBuffs(activeBuffs) {
    if (!activeBuffs) return [];
    const list = Array.isArray(activeBuffs)
      ? activeBuffs
      : activeBuffs instanceof Map
        ? [...activeBuffs.values()]
        : typeof activeBuffs === 'object'
          ? Object.values(activeBuffs)
          : [];
    return list.filter((b) => b && (Number(b.remaining) > 0 || Number(b.seconds) > 0));
  }

  function updateBuffs(activeBuffs) {
    if (disposed) return;
    const list = normalizeBuffs(activeBuffs);
    if (!list.length) {
      if (lastBuffKey !== '') {
        lastBuffKey = '';
        buffsEl.replaceChildren();
        buffsEl.hidden = true;
      }
      return;
    }

    const key = list
      .map((b) => {
        const rem = Math.ceil(Number(b.remaining ?? b.seconds ?? 0));
        return `${b.type || ''}:${b.label || ''}:${rem}`;
      })
      .join('|');

    if (key !== lastBuffKey) {
      lastBuffKey = key;
      buffsEl.replaceChildren();
      for (const b of list) {
        const type = b.type || 'stamina';
        const meta = BUFF_META[type] || { hudIcon: '✦', label: type };
        const rem = Math.max(0, Number(b.remaining ?? b.seconds ?? 0));
        const dur = Number(b.duration) > 0 ? Number(b.duration) : 0;
        const frac = dur > 0 ? Math.max(0, Math.min(1, rem / dur)) : 1;

        const pill = el('div', 'rest-buff-pill', buffsEl);
        pill.dataset.type = type;
        el('span', 'rest-buff-icon', pill, b.icon || meta.hudIcon);
        el('span', 'rest-buff-name', pill, b.label || meta.label);
        el('span', 'rest-buff-time', pill, `${Math.ceil(rem)}s`);

        const bar = el('div', 'rest-buff-bar', pill);
        const fill = el('span', '', bar);
        fill.style.transform = `scaleX(${frac.toFixed(3)})`;
      }
      buffsEl.hidden = false;
    } else {
      // Update progress bars smoothly without rebuilding DOM nodes
      const bars = buffsEl.querySelectorAll('.rest-buff-bar > span');
      for (let i = 0; i < list.length && i < bars.length; i++) {
        const b = list[i];
        const rem = Math.max(0, Number(b.remaining ?? b.seconds ?? 0));
        const dur = Number(b.duration) > 0 ? Number(b.duration) : 0;
        const frac = dur > 0 ? Math.max(0, Math.min(1, rem / dur)) : 1;
        bars[i].style.transform = `scaleX(${frac.toFixed(3)})`;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3. Ordering & Receipt Menu Modal
  // --------------------------------------------------------------------------
  const overlayEl = el('div', 'rest-overlay', document.body);
  overlayEl.hidden = true;
  overlayEl.setAttribute('role', 'dialog');
  overlayEl.setAttribute('aria-modal', 'true');

  function onMenuKeyDown(e) {
    if (!activeMenu) return;
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      navSound('back');
      activeMenu.close();
    }
  }
  window.addEventListener('keydown', onMenuKeyDown, { capture: true });

  overlayEl.addEventListener('click', (e) => {
    if (e.target === overlayEl && activeMenu) {
      navSound('back');
      activeMenu.close();
    }
  });

  function openMenu(restaurant, menu, opts = {}) {
    if (disposed) return { close() {}, updateMoney() {}, open: false };
    if (activeMenu) activeMenu.close();

    const items = Array.isArray(menu?.items) ? menu.items : [];
    const triedSet = toIdSet(opts.triedDishIds);
    let currentMoney = Number.isFinite(opts.money) ? opts.money : (game?.player?.money ?? 0);
    let selectedCategory = 'all';
    const tray = []; // array of item objects, max MAX_TRAY_ITEMS
    let isOpen = true;
    let closedCalled = false;

    const primary = restaurant?.primaryColor || '#ffcb2e';
    const accent = restaurant?.accentColor || '#2de2d0';
    overlayEl.style.setProperty('--rest-primary', primary);
    overlayEl.style.setProperty('--rest-accent', accent);
    overlayEl.style.setProperty('--rest-primary-fg', contrastInk(primary));
    overlayEl.setAttribute('aria-label', `${restaurant?.name || 'Restaurant'} Menu`);

    overlayEl.replaceChildren();
    const modal = el('div', 'rest-modal', overlayEl);

    // ---- Header ----
    const header = el('header', 'rest-header', modal);
    const brandInfo = el('div', 'rest-brand-info', header);
    const titleRow = el('div', 'rest-title-row', brandInfo);
    el('h2', 'rest-title', titleRow, restaurant?.name || menu?.title || 'Restaurant');
    if (restaurant?.cuisine) {
      el('span', 'rest-badge rest-badge-cuisine', titleRow, restaurant.cuisine);
    }
    el('span', 'rest-badge rest-badge-hours', titleRow, formatHours(restaurant?.hours));

    const addrParts = [restaurant?.address, restaurant?.suburb].filter(Boolean);
    const addrEl = el('p', 'rest-address', brandInfo);
    addrEl.textContent = addrParts.join(' · ') || 'Auckland';
    const subText = restaurant?.tagline || menu?.subtitle;
    if (subText) {
      el('span', 'rest-tagline', addrEl, `  —  ${subText}`);
    }

    const headerRight = el('div', 'rest-header-right', header);
    const wallet = el('div', 'rest-wallet', headerRight);
    el('span', 'rest-wallet-label', wallet, 'Your Cash');
    const walletAmt = el('span', 'rest-wallet-amt', wallet, formatNZD(currentMoney));

    const closeBtn = el('button', 'rest-close', headerRight);
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close menu');
    closeBtn.addEventListener('click', () => {
      navSound('back');
      handle.close();
    });

    // ---- Body ----
    const body = el('div', 'rest-body', modal);
    const catalog = el('div', 'rest-catalog', body);
    const catsBar = el('div', 'rest-cats', catalog);
    catsBar.setAttribute('role', 'tablist');
    const dishesGrid = el('div', 'rest-dishes', catalog);

    // ---- Order Tray / Receipt ----
    const trayCol = el('aside', 'rest-tray', body);
    const trayHead = el('div', 'rest-tray-head', trayCol);
    const trayTitleRow = el('div', 'rest-tray-title-row', trayHead);
    el('h3', 'rest-tray-title', trayTitleRow, 'Order Tray');
    const traySlotsText = el('span', 'rest-tray-slots-text', trayTitleRow, `0 / ${MAX_TRAY_ITEMS} items on table`);
    const trayPipsWrap = el('div', 'rest-tray-pips', trayHead);
    const trayPips = [];
    for (let i = 0; i < MAX_TRAY_ITEMS; i++) trayPips.push(el('span', '', trayPipsWrap));

    const trayList = el('div', 'rest-tray-list', trayCol);
    const trayFoot = el('div', 'rest-tray-foot', trayCol);
    const traySummary = el('div', 'rest-tray-summary', trayFoot);
    const totalRow = el('div', 'rest-tray-total-row', trayFoot);
    el('span', 'rest-tray-total-label', totalRow, 'Total');
    const totalAmt = el('span', 'rest-tray-total-amt', totalRow, formatNZD(0));
    const warnEl = el('p', 'rest-tray-warn', trayFoot);
    warnEl.hidden = true;

    const payBtn = el('button', 'rest-pay-btn', trayFoot, 'Pay & Dine');
    payBtn.type = 'button';
    payBtn.disabled = true;
    el('div', 'rest-tray-hint', trayFoot, 'Esc to close · Max 4 dishes per order');

    payBtn.addEventListener('click', () => {
      if (!isOpen || !tray.length) return;
      const totalCost = tray.reduce((sum, it) => sum + (Number(it.price) || 0), 0);
      if (totalCost > currentMoney) {
        navSound('back');
        return;
      }
      navSound('select');
      let ok = false;
      try {
        ok = !!opts.onCheckout?.(tray.slice(), totalCost);
      } catch (err) {
        console.error('[restaurant-ui] onCheckout threw:', err);
      }
      if (ok) handle.close(true);
    });

    // ---- Rendering helpers ----
    const availableCats = CATEGORIES.filter(([id]) => {
      if (id === 'all') return true;
      return items.some((it) => it.category === id);
    });

    function renderCats() {
      catsBar.replaceChildren();
      for (const [id, label] of availableCats) {
        const count = id === 'all' ? items.length : items.filter((it) => it.category === id).length;
        const btn = el('button', 'rest-cat-btn', catsBar);
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(selectedCategory === id));
        el('span', '', btn, label);
        el('span', 'rest-cat-count', btn, String(count));
        btn.addEventListener('click', () => {
          if (selectedCategory === id) return;
          selectedCategory = id;
          navSound('move');
          renderCats();
          renderDishes();
        });
      }
    }

    function countInTray(itemId) {
      let c = 0;
      for (const t of tray) if (t.id === itemId) c++;
      return c;
    }

    function renderDishes() {
      dishesGrid.replaceChildren();
      const filtered = selectedCategory === 'all'
        ? items
        : items.filter((it) => it.category === selectedCategory);
      const trayFull = tray.length >= MAX_TRAY_ITEMS;

      for (const item of filtered) {
        const qty = countInTray(item.id);
        const card = el('article', 'rest-dish', dishesGrid);
        if (qty > 0) card.classList.add('is-in-tray');

        const top = el('div', 'rest-dish-top', card);
        el('h4', 'rest-dish-name', top, item.name);
        if (triedSet.has(item.id)) {
          el('span', 'rest-tried-badge', top, 'Tried ✓');
        }

        if (item.desc) {
          el('p', 'rest-dish-desc', card, item.desc);
        }

        const effects = el('div', 'rest-dish-effects', card);
        if (Number(item.heal) > 0) {
          el('span', 'rest-pill rest-pill-heal', effects, `+${Math.round(item.heal)} HP`);
        }
        const buffInfo = formatBuffPill(item.buff);
        if (buffInfo) {
          el('span', `rest-pill ${buffInfo.cls}`, effects, buffInfo.text);
        }

        const foot = el('div', 'rest-dish-foot', card);
        const priceEl = el('span', 'rest-dish-price', foot, formatNZD(item.price));
        if ((Number(item.price) || 0) > currentMoney) priceEl.classList.add('is-dear');

        const addBtn = el('button', 'rest-add-btn', foot);
        addBtn.type = 'button';
        addBtn.disabled = trayFull;
        if (trayFull) addBtn.title = `Maximum ${MAX_TRAY_ITEMS} dishes per order`;
        el('span', '', addBtn, trayFull ? 'Tray Full' : '+ Add');
        if (qty > 0) {
          el('span', 'rest-add-qty', addBtn, `×${qty}`);
        }
        addBtn.addEventListener('click', () => {
          if (tray.length >= MAX_TRAY_ITEMS) {
            navSound('back');
            return;
          }
          tray.push(item);
          navSound('select');
          renderDishes();
          renderTray();
        });
      }
    }

    function renderTray() {
      traySlotsText.textContent = `${tray.length} / ${MAX_TRAY_ITEMS} items on table`;
      for (let i = 0; i < MAX_TRAY_ITEMS; i++) {
        trayPips[i].classList.toggle('is-filled', i < tray.length);
      }

      trayList.replaceChildren();
      if (!tray.length) {
        el('p', 'rest-tray-empty', trayList, `Add up to ${MAX_TRAY_ITEMS} dishes from the menu to dine at your table.`);
      } else {
        tray.forEach((item, idx) => {
          const row = el('div', 'rest-tray-item', trayList);
          el('span', 'rest-tray-item-name', row, item.name);
          el('span', 'rest-tray-item-price', row, formatNZD(item.price));
          const rm = el('button', 'rest-remove-btn', row, '−');
          rm.type = 'button';
          rm.setAttribute('aria-label', `Remove ${item.name}`);
          rm.addEventListener('click', () => {
            tray.splice(idx, 1);
            navSound('back');
            renderDishes();
            renderTray();
          });
        });
      }

      const totalCost = tray.reduce((sum, it) => sum + (Number(it.price) || 0), 0);
      const totalHeal = tray.reduce((sum, it) => sum + (Number(it.heal) || 0), 0);
      const canAfford = totalCost <= currentMoney;

      traySummary.replaceChildren();
      if (totalHeal > 0) {
        el('span', 'rest-pill rest-pill-heal', traySummary, `Total +${Math.round(totalHeal)} HP`);
      }
      const seenBuffs = new Set();
      for (const it of tray) {
        if (it.buff?.type && !seenBuffs.has(it.buff.type)) {
          seenBuffs.add(it.buff.type);
          const info = formatBuffPill(it.buff);
          if (info) el('span', `rest-pill ${info.cls}`, traySummary, info.text);
        }
      }

      totalAmt.textContent = formatNZD(totalCost);
      totalAmt.classList.toggle('is-dear', tray.length > 0 && !canAfford);

      if (tray.length > 0 && !canAfford) {
        const diff = totalCost - currentMoney;
        warnEl.textContent = `Not enough cash — need ${formatNZD(diff)} more.`;
        warnEl.hidden = false;
      } else {
        warnEl.hidden = true;
      }

      payBtn.disabled = !tray.length || !canAfford;
      payBtn.textContent = tray.length ? `Pay ${formatNZD(totalCost)} & Dine` : 'Pay & Dine';
    }

    const handle = {
      get open() {
        return isOpen;
      },
      updateMoney(n) {
        if (!isOpen) return;
        currentMoney = Number(n) || 0;
        walletAmt.textContent = formatNZD(currentMoney);
        renderDishes();
        renderTray();
      },
      close(paid = false) {
        if (!isOpen) return;
        isOpen = false;
        if (activeMenu === handle) activeMenu = null;
        overlayEl.hidden = true;
        overlayEl.replaceChildren();
        if (game?.input && prevInputBlocked !== null) {
          game.input.blocked = prevInputBlocked;
          prevInputBlocked = null;
        }
        if (!closedCalled) {
          closedCalled = true;
          try {
            opts.onClose?.({ paid: !!paid });
          } catch (err) {
            console.error('[restaurant-ui] onClose threw:', err);
          }
        }
      }
    };

    activeMenu = handle;
    if (game?.input) {
      prevInputBlocked = !!game.input.blocked;
      game.input.blocked = true;
      game.input.exitPointerLock?.();
    }

    renderCats();
    renderDishes();
    renderTray();
    overlayEl.hidden = false;

    return handle;
  }

  // --------------------------------------------------------------------------
  // 4. "Eat Auckland" Foodie Checklist Panel
  // --------------------------------------------------------------------------
  function renderFoodiePanel(container, opts = {}) {
    if (!container) return;
    const restaurants = Array.isArray(opts.restaurants) ? opts.restaurants : [];
    const visitedSet = toIdSet(opts.visitedIds);
    const triedSet = toIdSet(opts.triedDishIds);
    const onNavigate = opts.onNavigate;
    const currentTimeId = opts.currentTimeId || detectCurrentTimeId(game);

    const isOpenNow = (r) => {
      if (typeof r.isOpen === 'boolean') return r.isOpen;
      if (!Array.isArray(r.hours) || !r.hours.length) return true;
      return r.hours.includes(currentTimeId);
    };

    let activeFilter = 'all';
    const visitedCount = restaurants.reduce((n, r) => n + (visitedSet.has(r.id) ? 1 : 0), 0);
    const totalCount = restaurants.length;
    const pct = totalCount > 0 ? Math.round((visitedCount / totalCount) * 100) : 0;

    container.replaceChildren();
    const wrap = el('div', 'rest-foodie', container);

    // Hero summary
    const hero = el('div', 'rest-foodie-hero', wrap);
    const heroText = el('div', '', hero);
    el('span', 'rest-foodie-kicker', heroText, 'Auckland Culinary Tour');
    el('h2', 'rest-foodie-title', heroText, 'Eat Auckland');

    const stats = el('div', 'rest-foodie-stats', hero);
    const statVisited = el('div', 'rest-foodie-stat is-gold', stats);
    el('span', 'rest-foodie-stat-val', statVisited, `${visitedCount} / ${totalCount}`);
    el('span', 'rest-foodie-stat-lbl', statVisited, `Venues Visited (${pct}%)`);
    const prog = el('div', 'rest-foodie-progress', statVisited);
    const progFill = el('span', '', prog);
    progFill.style.width = `${pct}%`;

    const statDishes = el('div', 'rest-foodie-stat', stats);
    el('span', 'rest-foodie-stat-val', statDishes, String(triedSet.size));
    el('span', 'rest-foodie-stat-lbl', statDishes, 'Dishes Tried');

    // Filter bar
    const filterBar = el('div', 'rest-foodie-filters', wrap);
    filterBar.dataset.row = '';
    const filterDefs = [
      ['all', `All (${totalCount})`],
      ['visited', `Visited (${visitedCount})`],
      ['unvisited', `Unvisited (${totalCount - visitedCount})`],
      ['open', `Open Now (${restaurants.filter(isOpenNow).length})`]
    ];
    const filterBtns = [];
    const grid = el('div', 'rest-foodie-grid', wrap);

    function renderGrid() {
      grid.replaceChildren();
      const filtered = restaurants.filter((r) => {
        if (activeFilter === 'visited') return visitedSet.has(r.id);
        if (activeFilter === 'unvisited') return !visitedSet.has(r.id);
        if (activeFilter === 'open') return isOpenNow(r);
        return true;
      });

      if (!filtered.length) {
        el('p', 'rest-foodie-empty', grid, 'No restaurants match this filter.');
        return;
      }

      for (const r of filtered) {
        const visited = visitedSet.has(r.id);
        const openNow = isOpenNow(r);
        const card = el('button', 'rest-foodie-card', grid);
        card.type = 'button';
        card.dataset.nav = '';
        if (visited) card.classList.add('is-visited');
        if (r.primaryColor) card.style.setProperty('--card-brand', r.primaryColor);

        const top = el('div', 'rest-foodie-card-top', card);
        el('span', 'rest-foodie-name', top, r.name);
        const tags = el('div', 'rest-foodie-tags', top);
        if (visited) el('span', 'rest-foodie-check', tags, '✓ Visited');
        const status = el('span', `rest-foodie-status ${openNow ? 'is-open' : 'is-closed'}`, tags, openNow ? 'Open' : 'Closed');
        void status;

        const metaParts = [r.cuisine, r.suburb, r.address].filter(Boolean);
        el('div', 'rest-foodie-meta', card, metaParts.join(' · '));

        const foot = el('div', 'rest-foodie-foot', card);
        el('span', '', foot, formatHours(r.hours));
        el('span', 'rest-foodie-gps', foot, 'Set GPS →');

        card.addEventListener('click', () => {
          navSound('select');
          onNavigate?.(r);
        });
      }
    }

    for (const [id, label] of filterDefs) {
      const btn = el('button', 'rest-foodie-filter', filterBar, label);
      btn.type = 'button';
      btn.dataset.nav = '';
      btn.setAttribute('aria-pressed', String(id === activeFilter));
      btn.addEventListener('click', () => {
        activeFilter = id;
        navSound('move');
        for (const [fid, b] of filterBtns) b.setAttribute('aria-pressed', String(fid === id));
        renderGrid();
      });
      filterBtns.push([id, btn]);
    }

    el('span', 'rest-foodie-hint', filterBar, 'Click any venue to set a GPS waypoint');
    renderGrid();
  }

  // --------------------------------------------------------------------------
  // 5. Cleanup
  // --------------------------------------------------------------------------
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (activeMenu) activeMenu.close();
    hideEatingProgress();
    window.removeEventListener('keydown', onMenuKeyDown, { capture: true });
    window.removeEventListener('keydown', onEatingKeyDown, { capture: true });
    overlayEl.remove();
    eatingEl.remove();
    buffsEl.remove();
  }

  return {
    openMenu,
    showEatingProgress,
    hideEatingProgress,
    updateBuffs,
    renderFoodiePanel,
    dispose
  };
}

export { createRestaurantUI };
