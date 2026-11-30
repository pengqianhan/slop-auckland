import * as THREE from 'three/webgpu';
import { RESTAURANTS, TIME_LABELS, getRestaurantMenu, isRestaurantOpen } from './restaurants-data.js';
import { createRestaurantInterior } from './restaurant-interior.js';
import { createRestaurantUI } from './restaurant-ui.js';

// Real Auckland restaurants integration:
// - 54 real Auckland venues placed on safe kerbside/footpath coordinates with 3D brand signboards + open/closed lights
// - Opening hours synced to active time of day (midday, golden, twilight, midnight)
// - Enterable 3D interiors (counter ordering, 3D served dishes, seated eating sequence, exit back to street)
// - Food buffs (stamina / armor / speed) & persisted visited/tried foodie checklist
// - Short-range radar blips, full-map status icons + click-to-waypoint, and "Eat Auckland" pause tab

const SIGN_VISIBLE_DIST = 180;
const SIGN_STREAM_INTERVAL = 0.35;
const BUFF_HUD_INTERVAL = 0.2;
const EAT_DURATION = 3.5;

const OPEN_LIGHT_HEX = 0x5cff8d;
const CLOSED_LIGHT_HEX = 0x703030;

function formatHours(hours) {
  if (!Array.isArray(hours) || !hours.length) return 'Closed';
  if (hours.length >= 4) return '24/7';
  return hours.map((h) => TIME_LABELS[h] || h).join(' · ');
}

function createSignboardTexture(restaurant) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 224;
  const ctx = c.getContext('2d');

  const bg = restaurant.primaryColor || '#262b36';
  const accent = restaurant.accentColor || '#ffcb2e';

  // Background panel
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle dark gradient for legibility
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.06)');
  grad.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Accent top & bottom stripes
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, c.width, 14);
  ctx.fillRect(0, c.height - 10, c.width, 10);

  // Inner frame
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 22, c.width - 20, c.height - 40);

  // Restaurant Name (auto-scaled to fit)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;

  const name = restaurant.name || restaurant.brand || 'Restaurant';
  let fontSize = 52;
  ctx.font = `900 ${fontSize}px "Big Shoulders Display", "Barlow Condensed", "Inter", sans-serif`;
  while (fontSize > 26 && ctx.measureText(name).width > c.width - 52) {
    fontSize -= 3;
    ctx.font = `900 ${fontSize}px "Big Shoulders Display", "Barlow Condensed", "Inter", sans-serif`;
  }
  ctx.fillText(name, c.width / 2, 92, c.width - 48);

  // Subtitle: cuisine · suburb
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = accent;
  ctx.font = '700 22px "Barlow Condensed", "Inter", sans-serif';
  const sub = [restaurant.cuisine, restaurant.suburb].filter(Boolean).join('  ·  ').toUpperCase();
  ctx.fillText(sub, c.width / 2, 146, c.width - 56);

  // Bottom hours tag
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  const is24 = Array.isArray(restaurant.hours) && restaurant.hours.length >= 4;
  ctx.fillText(is24 ? 'OPEN 24/7' : formatHours(restaurant.hours).toUpperCase(), c.width / 2, 184, c.width - 60);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function registerRestaurants(game) {
  if (game.sandbox) return null;

  const { scene, controllerManager: cm, cameraSystem, mapSystem } = game.engine;
  const places = game.missions?.places;
  const markers = game.missions?.markers;

  const interior = createRestaurantInterior(scene);
  const ui = createRestaurantUI(game);

  const visitedIds = new Set();
  const triedDishIds = new Set();

  let currentTime = readActiveTime();
  let inInterior = false;
  let transitioning = false;
  let activeRestaurant = null;
  let layout = null;
  let savedOutdoor = null;
  let activeMenuHandle = null;
  let diningState = null; // { items, elapsed, duration, totalCost }
  let lastInteriorPrompt = null;

  function readActiveTime() {
    const t = game.ui?.settings?.time;
    if (t && TIME_LABELS[t]) return t;
    const btn = document.querySelector('.time-btn.active[data-time]');
    if (btn?.dataset?.time && TIME_LABELS[btn.dataset.time]) return btn.dataset.time;
    return 'golden';
  }

  // ---- Shared 3D Signboard Geometries & Materials ----
  const signRoot = new THREE.Group();
  signRoot.name = 'AucklandRestaurantSignboards';
  scene.add(signRoot);

  const postGeo = new THREE.CylinderGeometry(0.055, 0.068, 2.75, 8);
  const frameGeo = new THREE.BoxGeometry(1.76, 0.78, 0.10);
  const faceGeo = new THREE.PlaneGeometry(1.68, 0.70);
  const bulbGeo = new THREE.SphereGeometry(0.085, 10, 10);
  const capGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10);

  const postMat = new THREE.MeshStandardNodeMaterial({ color: 0x1c222b, roughness: 0.45, metalness: 0.72 });
  const frameMat = new THREE.MeshStandardNodeMaterial({ color: 0x12161d, roughness: 0.35, metalness: 0.8 });

  // ---- Build Restaurant Records, Kerb Placements, 3D Signboards & Markers ----
  const records = [];
  const byId = new Map();

  for (const r of RESTAURANTS) {
    const resolved = places
      ? places.kerb(r.x, r.z, 160)
      : { x: r.x, z: r.z, heading: 0 };

    const doorX = resolved.x;
    const doorZ = resolved.z;
    const heading = resolved.heading || 0;
    const doorY = game.world.groundHeight(doorX, doorZ);

    // Offset signboard slightly along the kerb so it frames the doorway without blocking walking into the marker
    const alongX = Math.sin(heading);
    const alongZ = Math.cos(heading);
    const signX = doorX + alongX * 1.95;
    const signZ = doorZ + alongZ * 1.95;
    const signY = game.world.groundHeight(signX, signZ);

    const signGroup = new THREE.Group();
    signGroup.position.set(signX, signY, signZ);
    // Face perpendicular to the street so pedestrians & drivers approaching along the kerb can read both sides
    signGroup.rotation.y = heading;

    const post = new THREE.Mesh(postGeo, postMat);
    post.position.y = 1.375;
    post.castShadow = false;
    post.receiveShadow = true;
    signGroup.add(post);

    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = 2.68;
    signGroup.add(frame);

    const signTex = createSignboardTexture(r);
    const faceMat = new THREE.MeshStandardNodeMaterial({
      map: signTex,
      roughness: 0.45,
      metalness: 0.05,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: signTex,
      emissiveIntensity: 0.42
    });

    const frontFace = new THREE.Mesh(faceGeo, faceMat);
    frontFace.position.set(0, 2.68, 0.053);
    signGroup.add(frontFace);

    const backFace = new THREE.Mesh(faceGeo, faceMat);
    backFace.position.set(0, 2.68, -0.053);
    backFace.rotation.y = Math.PI;
    signGroup.add(backFace);

    const cap = new THREE.Mesh(capGeo, frameMat);
    cap.position.set(0, 3.10, 0);
    signGroup.add(cap);

    const lightMat = new THREE.MeshBasicNodeMaterial({ color: OPEN_LIGHT_HEX });
    const bulb = new THREE.Mesh(bulbGeo, lightMat);
    bulb.position.set(0, 3.20, 0);
    signGroup.add(bulb);

    signGroup.visible = false; // streamed by distance in update()
    signRoot.add(signGroup);

    const rec = {
      ...r,
      doorX,
      doorZ,
      doorY,
      heading,
      signGroup,
      signMat: faceMat,
      lightMat,
      marker: null
    };

    if (markers) {
      rec.marker = markers.add({
        x: doorX,
        z: doorZ,
        radius: 1.85,
        color: 0xff9f43,
        kind: 'restaurant',
        label: r.name,
        short: true,
        when: 'foot',
        maxSpeed: 4.5,
        beaconHeight: 5.5,
        enabled: () => !inInterior,
        prompt: `Enter ${r.name}`,
        onInteract: () => onDoorInteract(rec)
      });
    }

    records.push(rec);
    byId.set(r.id, rec);
  }

  // Engine sets scene.matrixWorldAutoUpdate = false: bake world matrices for all static outdoor signboards once.
  signRoot.updateMatrixWorld(true);

  function blipKindFor(rec) {
    if (!isRestaurantOpen(rec, currentTime)) return 'restaurant-closed';
    return visitedIds.has(rec.id) ? 'restaurant-visited' : 'restaurant';
  }

  function markerColorFor(rec) {
    if (!isRestaurantOpen(rec, currentTime)) return 0x738294;
    return visitedIds.has(rec.id) ? 0x5cf28c : 0xff9f43;
  }

  function syncRecordState(rec) {
    const open = isRestaurantOpen(rec, currentTime);
    const kind = blipKindFor(rec);
    const hex = markerColorFor(rec);
    if (rec.marker) {
      rec.marker.prompt = open
        ? `Enter ${rec.name}`
        : `${rec.name} — Closed (Open ${formatHours(rec.hours)})`;
      rec.marker.color = hex;
      rec.marker.kind = kind;
      rec.marker.blip?.setKind?.(kind);
      rec.marker.beacon?.setColor?.(hex);
    }
    if (rec.lightMat) {
      rec.lightMat.color.setHex(open ? OPEN_LIGHT_HEX : CLOSED_LIGHT_HEX);
    }
    if (rec.signMat) {
      rec.signMat.emissiveIntensity = open ? 0.55 : 0.08;
    }
  }

  function syncAllStates() {
    for (let i = 0; i < records.length; i++) syncRecordState(records[i]);
  }
  syncAllStates();

  // ---- Time of Day Sync ----
  function setTime(timeId) {
    if (!timeId || !TIME_LABELS[timeId] || timeId === currentTime) return;
    currentTime = timeId;
    syncAllStates();
  }

  game.on('settings:changed', (e) => {
    if (e?.key === 'time') setTime(e.value);
  });

  // Also listen to direct clicks on the top-right toolbar time buttons
  const onTimeBtnClick = (e) => {
    const btn = e.target instanceof Element ? e.target.closest('.time-btn[data-time]') : null;
    if (btn?.dataset?.time) setTime(btn.dataset.time);
  };
  document.addEventListener('click', onTimeBtnClick);

  // ---- Hook ControllerManager for Seamless Interior Floor & Wall Collisions ----
  const origGetGroundHeight = cm.getGroundHeight.bind(cm);
  cm.getGroundHeight = function getGroundHeightWithInterior(x, z, mode = 'person', yRef = undefined, deckKinds = 3) {
    if (inInterior && layout && mode === 'person') {
      return layout.bounds.floorY;
    }
    return origGetGroundHeight(x, z, mode, yRef, deckKinds);
  };

  const origResolveHorizontal = cm.resolveHorizontalCollision.bind(cm);
  cm.resolveHorizontalCollision = function resolveHorizontalWithInterior(pos, radius, carEntity = null, entity = carEntity) {
    if (inInterior && layout && (!entity || entity.type === 'person')) {
      interior.constrainPlayer(pos);
      return;
    }
    return origResolveHorizontal(pos, radius, carEntity, entity);
  };

  // ---- Hook Camera Collision for Interior Room Bounds ----
  const origCameraCollide = cameraSystem.collide;
  cameraSystem.collide = function collideWithInterior(pivot, desiredPos) {
    if (inInterior && layout) {
      const b = layout.bounds;
      const minX = b.minX - 0.25;
      const maxX = b.maxX + 0.25;
      const minZ = b.minZ - 0.25;
      const maxZ = b.maxZ + 0.25;
      const minY = b.floorY + 0.4;
      const maxY = b.floorY + 3.45;
      const dx = desiredPos.x - pivot.x;
      const dy = desiredPos.y - pivot.y;
      const dz = desiredPos.z - pivot.z;
      let t = 1;
      if (dx < -1e-5 && desiredPos.x < minX) t = Math.min(t, (minX - pivot.x) / dx);
      if (dx > 1e-5 && desiredPos.x > maxX) t = Math.min(t, (maxX - pivot.x) / dx);
      if (dz < -1e-5 && desiredPos.z < minZ) t = Math.min(t, (minZ - pivot.z) / dz);
      if (dz > 1e-5 && desiredPos.z > maxZ) t = Math.min(t, (maxZ - pivot.z) / dz);
      if (dy < -1e-5 && desiredPos.y < minY) t = Math.min(t, (minY - pivot.y) / dy);
      if (dy > 1e-5 && desiredPos.y > maxY) t = Math.min(t, (maxY - pivot.y) / dy);
      return Math.max(0.15, Math.min(1, t));
    }
    return origCameraCollide ? origCameraCollide(pivot, desiredPos) : 1;
  };
  let savedChaseDistance = null;

  // ---- Full-Map Click-to-Restaurant Waypoint ----
  if (mapSystem && typeof mapSystem.onPick === 'function') {
    const origOnPick = mapSystem.onPick;
    mapSystem.onPick = (x, z, e) => {
      // Debug Shift-click teleport still passes straight through
      if (e?.shiftKey) return origOnPick(x, z, e);
      const hitRadius = Math.max(14, 18 / Math.max(0.05, mapSystem.viewZoom || 0.2));
      let best = null;
      let bestDist = hitRadius;
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        const d = Math.hypot(rec.doorX - x, rec.doorZ - z);
        if (d < bestDist) {
          bestDist = d;
          best = rec;
        }
      }
      if (best) {
        const open = isRestaurantOpen(best, currentTime);
        const label = `${best.name}${open ? '' : ' (Closed)'}`;
        game.ui?.setWaypoint?.(best.doorX, best.doorZ, label);
        game.ui?.toast?.(`GPS set: ${label}`, 2.4);
        return;
      }
      return origOnPick(x, z, e);
    };
  }

  // ---- Doorway Interaction & Interior Transitions ----
  function onDoorInteract(rec) {
    if (transitioning || inInterior) return;
    if (!isRestaurantOpen(rec, currentTime)) {
      const msg = `${rec.name} is closed right now. Open: ${formatHours(rec.hours)}.`;
      markers?.notice?.(msg, 3);
      game.ui?.notify?.({ title: rec.name, text: `Closed · Open ${formatHours(rec.hours)}`, icon: '!' });
      game.audio?.play?.('ui-back');
      return;
    }
    if (game.wanted?.level >= 1) {
      markers?.notice?.('Not with the cops outside, mate.', 2.8);
      game.ui?.notify?.({ title: rec.name, text: 'Not with the cops outside, mate.', icon: '!' });
      game.audio?.play?.('ui-back');
      return;
    }
    enterRestaurant(rec);
  }

  function enterRestaurant(recOrId) {
    const rec = typeof recOrId === 'string' ? byId.get(recOrId) : recOrId;
    if (!rec || transitioning || inInterior || !game.player?.alive) return false;
    if (game.player.vehicle) {
      game.vehicles?.exit?.({ instant: true });
    }
    transitioning = true;
    const person = cm.entities.person;
    savedOutdoor = {
      x: person.position.x,
      y: person.position.y,
      z: person.position.z,
      heading: person.heading
    };
    game.player.outdoorPosition = savedOutdoor;
    game.ui?.fade?.(1, 0.25);

    setTimeout(() => {
      layout = interior.enter(rec);
      inInterior = true;
      activeRestaurant = rec;
      game.player.inInterior = true;

      cm.setMode('person');
      person.position.set(layout.spawnPos.x, layout.spawnPos.y, layout.spawnPos.z);
      person.prevX = layout.spawnPos.x;
      person.prevZ = layout.spawnPos.z;
      person.heading = layout.spawnPos.heading;
      person.velX = 0;
      person.velZ = 0;
      person.speed = 0;
      person.vx = 0;
      person.vz = 0;
      person.verticalVel = 0;
      person.jumping = false;
      person.jumpPrep = 0;
      person.landingSpeed = 0;
      person.overWater = false;
      if (person.rig) person.rig.placed = false;

      if (savedChaseDistance === null && Number.isFinite(person.chaseDistance)) {
        savedChaseDistance = person.chaseDistance;
      }
      person.chaseDistance = 2.8;

      cameraSystem.resetForTeleport?.();
      cameraSystem.lookAlong?.(layout.spawnPos.heading, 0.08);
      markers?.refresh?.();

      game.ui?.fade?.(0, 0.35);
      game.ui?.toast?.(`${rec.name} · ${rec.suburb}`, 2.5);
      game.emit('restaurant:entered', { restaurant: rec });
      transitioning = false;
    }, 260);
    return true;
  }

  function exitRestaurant() {
    if (transitioning || !inInterior) return false;
    transitioning = true;
    if (activeMenuHandle) {
      activeMenuHandle.close();
      activeMenuHandle = null;
    }
    if (diningState) {
      diningState = null;
      ui.hideEatingProgress();
    }
    if (lastInteriorPrompt) {
      lastInteriorPrompt = null;
      game.ui?.prompt?.(null);
    }

    const leaving = activeRestaurant;
    game.ui?.fade?.(1, 0.25);

    setTimeout(() => {
      interior.exit();
      inInterior = false;
      activeRestaurant = null;
      layout = null;
      game.player.inInterior = false;

      const person = cm.entities.person;
      const out = savedOutdoor || {
        x: leaving?.doorX ?? 0,
        y: leaving?.doorY ?? 0,
        z: leaving?.doorZ ?? 0,
        heading: leaving?.heading ?? 0
      };
      savedOutdoor = null;
      game.player.outdoorPosition = null;

      const groundY = origGetGroundHeight(out.x, out.z, 'person');
      person.position.set(out.x, groundY, out.z);
      person.prevX = out.x;
      person.prevZ = out.z;
      person.heading = out.heading;
      person.velX = 0;
      person.velZ = 0;
      person.speed = 0;
      person.verticalVel = 0;
      person.jumping = false;
      person.jumpPrep = 0;
      person.landingSpeed = 0;
      person.overWater = false;
      if (person.rig) person.rig.placed = false;
      if (savedChaseDistance !== null) {
        person.chaseDistance = savedChaseDistance;
        savedChaseDistance = null;
      }

      cameraSystem.resetForTeleport?.();
      cameraSystem.lookAlong?.(out.heading);
      if (game.state === 'cutscene' && !game.letterbox) game.setState('playing');
      markers?.refresh?.();

      game.ui?.fade?.(0, 0.35);
      game.emit('restaurant:exited', { restaurant: leaving });
      transitioning = false;
    }, 260);
    return true;
  }

  // ---- Ordering & Seated Dining Loop ----
  function openRestaurantMenu() {
    if (!inInterior || !activeRestaurant || activeMenuHandle || diningState || transitioning) return null;
    const rec = activeRestaurant;
    const menu = getRestaurantMenu(rec);
    if (!menu) return null;

    if (lastInteriorPrompt) {
      lastInteriorPrompt = null;
      game.ui?.prompt?.(null);
    }

    const held = game.state === 'playing';
    if (held) game.setState('cutscene', { letterbox: false });

    activeMenuHandle = ui.openMenu(rec, menu, {
      money: game.player.money,
      triedDishIds,
      onCheckout: (selectedItems, totalCost) => {
        if (!selectedItems?.length) return false;
        if (game.player.money + 0.001 < totalCost) {
          game.audio?.play?.('ui-back');
          game.ui?.toast?.('Not enough NZ$ for that order.', 2.2);
          return false;
        }
        game.player.addMoney(-totalCost, 'restaurant');
        game.audio?.play?.('ui-select');
        interior.placeOrderedDishes(selectedItems);
        startDining(selectedItems, totalCost);
        return true;
      },
      onClose: ({ paid }) => {
        activeMenuHandle = null;
        if (!paid && held && game.state === 'cutscene' && !game.letterbox) {
          game.setState('playing');
        }
      }
    });
    return activeMenuHandle;
  }

  function startDining(items, totalCost) {
    if (!layout) return;
    const person = cm.entities.person;
    person.position.set(layout.seatPos.x, layout.seatPos.y, layout.seatPos.z);
    person.prevX = layout.seatPos.x;
    person.prevZ = layout.seatPos.z;
    person.heading = layout.seatPos.heading;
    person.velX = 0;
    person.velZ = 0;
    person.speed = 0;
    if (person.rig) person.rig.placed = false;

    // Positive pitch looks downward in cameras.js; frame seated player + 3D dishes on table at a 3/4 dining angle
    cameraSystem.lookAlong?.(layout.seatPos.heading - 0.30, 0.28);

    if (game.state === 'playing') game.setState('cutscene', { letterbox: false });
    diningState = {
      items,
      elapsed: 0,
      duration: EAT_DURATION,
      totalCost
    };
    ui.showEatingProgress(items, 0, () => finishDining());
  }

  function finishDining() {
    if (!diningState || !inInterior || !activeRestaurant) return;
    const { items, totalCost } = diningState;
    diningState = null;
    ui.hideEatingProgress();

    interior.markDishesEaten(items);

    let totalHeal = 0;
    const appliedBuffs = [];
    for (const it of items) {
      if (Number.isFinite(it.heal) && it.heal > 0) totalHeal += it.heal;
      if (it.buff?.type) {
        game.player.addBuff(it.buff);
        appliedBuffs.push(it.buff.type);
      }
      if (it.id) triedDishIds.add(it.id);
    }
    if (totalHeal > 0) {
      game.player.heal(totalHeal);
    }
    game.audio?.play?.('pickup-health');

    const wasNew = !visitedIds.has(activeRestaurant.id);
    visitedIds.add(activeRestaurant.id);
    syncRecordState(activeRestaurant);
    game.save?.save?.();

    const names = items.map((i) => i.name).join(', ');
    const buffStr = appliedBuffs.length ? ` · Buff: ${[...new Set(appliedBuffs)].join(', ')}` : '';
    game.ui?.notify?.({
      title: activeRestaurant.name,
      text: `Enjoyed ${names}${totalHeal > 0 ? ` (+${Math.round(totalHeal)} HP)` : ''}${buffStr}${wasNew ? ' · New spot!' : ''}`,
      icon: '+'
    });

    // Stand player back up beside the table
    if (layout) {
      const person = cm.entities.person;
      person.position.set(layout.seatPos.x - 0.55, layout.seatPos.y, layout.seatPos.z);
      interior.constrainPlayer(person.position);
      person.prevX = person.position.x;
      person.prevZ = person.position.z;
      person.velX = 0;
      person.velZ = 0;
    }

    if (game.state === 'cutscene' && !game.letterbox) {
      game.setState('playing');
    }

    game.emit('restaurant:dined', {
      restaurant: activeRestaurant,
      items,
      totalCost,
      totalHeal,
      visitedCount: visitedIds.size,
      triedDishesCount: triedDishIds.size
    });
  }

  // ---- Save Persistence ----
  game.save.register('restaurants', {
    get: () => ({
      visited: [...visitedIds],
      triedDishes: [...triedDishIds]
    }),
    set: (data) => {
      visitedIds.clear();
      triedDishIds.clear();
      if (Array.isArray(data?.visited)) {
        for (const id of data.visited) if (byId.has(id)) visitedIds.add(id);
      }
      if (Array.isArray(data?.triedDishes)) {
        for (const id of data.triedDishes) triedDishIds.add(id);
      }
      syncAllStates();
    }
  });

  // ---- Per-Frame Update ----
  let streamTimer = 0;
  let buffTimer = 0;

  function update(dt, time, realDt) {
    // 1. Update HUD active buff pills
    if ((buffTimer -= realDt) <= 0) {
      buffTimer = BUFF_HUD_INTERVAL;
      ui.updateBuffs(game.player?.getBuffs?.() || []);
    }

    // 2. Stream outdoor 3D signboards by distance
    if ((streamTimer -= realDt) <= 0) {
      streamTimer = SIGN_STREAM_INTERVAL;
      const p = game.player?.position;
      if (p) {
        const maxSq = SIGN_VISIBLE_DIST * SIGN_VISIBLE_DIST;
        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          if (inInterior) {
            rec.signGroup.visible = false;
            continue;
          }
          const dx = rec.doorX - p.x;
          const dz = rec.doorZ - p.z;
          rec.signGroup.visible = dx * dx + dz * dz <= maxSq;
        }
      }
    }

    // 3. Interior loop
    if (!inInterior || !layout || !activeRestaurant) return;

    interior.update(dt);
    // Clamp active camera inside room bounds as a safety net against any transition overshoot
    const camPos = cameraSystem.camera?.position;
    if (camPos) {
      const b = layout.bounds;
      camPos.x = Math.max(b.minX - 0.25, Math.min(b.maxX + 0.25, camPos.x));
      camPos.z = Math.max(b.minZ - 0.25, Math.min(b.maxZ + 0.25, camPos.z));
      camPos.y = Math.max(b.floorY + 0.4, Math.min(b.floorY + 3.45, camPos.y));
    }
    const person = cm.entities.person;

    // If player died/busted unexpectedly, clean up interior
    if (!game.player.alive) {
      exitRestaurant();
      return;
    }

    if (diningState) {
      person.position.set(layout.seatPos.x, layout.seatPos.y, layout.seatPos.z);
      person.heading = layout.seatPos.heading;
      person.velX = 0;
      person.velZ = 0;
      diningState.elapsed += realDt;
      const p01 = Math.min(1, diningState.elapsed / diningState.duration);
      ui.showEatingProgress(diningState.items, p01, () => finishDining());
      if (diningState.elapsed >= diningState.duration) {
        finishDining();
      }
      return;
    }

    // Keep player safely inside interior room bounds
    interior.constrainPlayer(person.position);

    if (activeMenuHandle || transitioning || game.state !== 'playing') {
      if (lastInteriorPrompt) {
        lastInteriorPrompt = null;
        game.ui?.prompt?.(null);
      }
      return;
    }

    // Proximity prompts: Counter / Table (Order) and Exit Door (Leave)
    const px = person.position.x;
    const pz = person.position.z;
    const distCounter = Math.hypot(px - layout.counterPos.x, pz - layout.counterPos.z);
    const distTable = Math.hypot(px - layout.tableSurface.x, pz - layout.tableSurface.z);
    const distExit = Math.hypot(px - layout.exitPos.x, pz - layout.exitPos.z);

    let nextPrompt = null;
    let action = null;
    if (distExit < 1.65) {
      nextPrompt = `${game.input.label('interact')} — Leave ${activeRestaurant.name}`;
      action = 'exit';
    } else if (distCounter < 2.5 || distTable < 2.0) {
      nextPrompt = `${game.input.label('interact')} — Order at ${activeRestaurant.name}`;
      action = 'order';
    }

    if (nextPrompt !== lastInteriorPrompt) {
      lastInteriorPrompt = nextPrompt;
      game.ui?.prompt?.(nextPrompt);
    }

    if (action && game.input.pressed('interact')) {
      if (action === 'exit') exitRestaurant();
      else if (action === 'order') openRestaurantMenu();
    }
  }

  // ---- Pause Menu "Eat Auckland" Checklist Integration ----
  function renderChecklist(container, { setWaypoint, closePause } = {}) {
    ui.renderFoodiePanel(container, {
      restaurants: records,
      visitedIds,
      triedDishIds,
      currentTimeId: currentTime,
      onNavigate: (r) => {
        const rec = byId.get(r.id) || r;
        const tx = rec.doorX ?? rec.x;
        const tz = rec.doorZ ?? rec.z;
        setWaypoint?.(tx, tz, rec.name);
        closePause?.();
      }
    });
  }

  game.addSystem({
    name: 'restaurants',
    order: 58,
    update,
    dispose() {
      document.removeEventListener('click', onTimeBtnClick);
      interior.dispose();
      ui.dispose();
    }
  });

  const api = {
    list: records,
    get: (id) => byId.get(id) || null,
    isOpen: (r, timeId = currentTime) => isRestaurantOpen(typeof r === 'string' ? byId.get(r) : r, timeId),
    enter: enterRestaurant,
    exit: exitRestaurant,
    openMenu: openRestaurantMenu,
    finishDining,
    renderChecklist,
    get inInterior() {
      return inInterior;
    },
    get activeRestaurant() {
      return activeRestaurant;
    },
    get currentTime() {
      return currentTime;
    },
    get visitedIds() {
      return visitedIds;
    },
    get triedDishIds() {
      return triedDishIds;
    }
  };

  game.restaurants = api;
  return api;
}

export { registerRestaurants };
