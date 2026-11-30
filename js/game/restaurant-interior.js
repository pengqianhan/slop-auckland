import * as THREE from 'three/webgpu';
import { createDishMesh, createEmptyPlateMesh, disposeMeshGroup } from './restaurant-dishes.js';

// Enterable procedural 3D restaurant interiors for Slop Auckland (Three.js WebGPU).
// Built at an isolated sky-high anchor above central Auckland (0, 400, 0) so (x, z) stays deep inside
// ISLAND_BOUNDS and well inland (shoreDistance > 300 m), while y = 400 clears every city building collider
// (Sky Tower tops out around ~328 m) and stays safely below controllers.js CEILING (520 m).

const INTERIOR_ANCHOR = Object.freeze({ x: 0, y: 400, z: 0 });
const ROOM_W = 12.0; // x in [-6, 6]
const ROOM_D = 10.0; // z in [-5, 5]
const ROOM_H = 3.8;  // y in [0, 3.8]
const WALL_MARGIN = 0.55;
const PLAYER_RADIUS = 0.36;
const TABLE_H = 0.78;

const HOT_DISHES = new Set(['ramen', 'dumplings', 'coffee', 'plate', 'fishchips', 'pizza', 'burger']);

const STYLE_DEFAULTS = {
  fastfood: {
    primary: '#da291c',
    accent: '#ffc72c',
    wall: 0xe0d8cc,
    ceiling: 0xdcd6cc,
    counterTop: 0xd2cbc0,
    tableTop: 0xd6cfc2,
    lightColor: 0xfff0d4,
    hemiSky: 0xfff5e4,
    hemiGround: 0x6e5f52,
    lightIntensity: 4.4
  },
  cafe: {
    primary: '#3d5a45',
    accent: '#d4a359',
    wall: 0xded5c6,
    ceiling: 0xd6cec0,
    counterTop: 0xcab496,
    tableTop: 0xb88f62,
    lightColor: 0xffdca6,
    hemiSky: 0xffecd0,
    hemiGround: 0x5c4a38,
    lightIntensity: 4.0
  },
  bistro: {
    primary: '#6b202b',
    accent: '#cfa352',
    wall: 0x2c282a,
    ceiling: 0x221f22,
    counterTop: 0xc8c2b8,
    tableTop: 0x5a3825,
    lightColor: 0xffcc8c,
    hemiSky: 0xffe0ba,
    hemiGround: 0x3a2b24,
    lightIntensity: 3.8
  },
  asian: {
    primary: '#b8251e',
    accent: '#e8b339',
    wall: 0x3a2e28,
    ceiling: 0x261f1c,
    counterTop: 0x6b472d,
    tableTop: 0x5c3c24,
    lightColor: 0xffcf90,
    hemiSky: 0xffe4be,
    hemiGround: 0x3b2c22,
    lightIntensity: 4.0
  }
};

function parseHexColor(hex, fallback) {
  if (typeof hex === 'number' && Number.isFinite(hex)) return hex;
  if (typeof hex === 'string' && /^#?[0-9a-f]{6}$/i.test(hex.trim())) {
    return parseInt(hex.trim().replace('#', ''), 16);
  }
  return parseInt(String(fallback).replace('#', ''), 16);
}

function hexString(colorNum) {
  return '#' + (colorNum & 0xffffff).toString(16).padStart(6, '0');
}

function stdMat(color, roughness = 0.72, metalness = 0.04, extra = null) {
  return new THREE.MeshStandardNodeMaterial({ color, roughness, metalness, ...(extra || {}) });
}

function basicMat(color, extra = null) {
  return new THREE.MeshBasicNodeMaterial({ color, ...(extra || {}) });
}

function addBox(parent, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, segs, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function createCanvasTexture(width, height, drawFn, repeatX = 1, repeatY = 1) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

function createFloorTexture(style) {
  return createCanvasTexture(256, 256, (ctx, w, h) => {
    if (style === 'fastfood') {
      ctx.fillStyle = '#e7e2d8';
      ctx.fillRect(0, 0, w, h);
      const cell = 64;
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          const alt = ((x / cell) + (y / cell)) % 2 === 0;
          ctx.fillStyle = alt ? '#ebe6dc' : '#d5cfc4';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        }
      }
    } else if (style === 'cafe') {
      ctx.fillStyle = '#9e744c';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#a97d54' : '#966c46';
        ctx.fillRect(0, i * ph + 1, w, ph - 2);
        ctx.fillStyle = 'rgba(65, 40, 20, 0.22)';
        ctx.fillRect(0, i * ph, w, 2);
        const seam = ((i * 89) % 180) + 32;
        ctx.fillRect(seam, i * ph, 2, ph);
      }
    } else if (style === 'bistro') {
      ctx.fillStyle = '#473022';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#523727' : '#422c1f';
        ctx.fillRect(0, i * ph + 1, w, ph - 2);
        ctx.fillStyle = 'rgba(18, 10, 6, 0.35)';
        ctx.fillRect(0, i * ph, w, 2);
      }
    } else {
      // asian dark slate tile
      ctx.fillStyle = '#2d2b2a';
      ctx.fillRect(0, 0, w, h);
      const cell = 128;
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          ctx.fillStyle = ((x + y) / cell) % 2 === 0 ? '#383432' : '#322f2d';
          ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        }
      }
    }
  }, 5, 4);
}

function createMenuBoardTexture(restaurant, style, primaryHex, accentHex) {
  return createCanvasTexture(1024, 384, (ctx, w, h) => {
    const bg = style === 'cafe' ? '#1e2420' : style === 'bistro' ? '#1a1518' : style === 'asian' ? '#241714' : '#181a20';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Top brand header band
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, w, 126);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 122, w, 8);

    // Restaurant name
    const name = (restaurant?.name || 'Auckland Eatery').toUpperCase();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px Inter, system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, w / 2, 54, w - 64);

    // Tagline / cuisine subtitle
    const tagline = restaurant?.tagline || restaurant?.cuisine || 'Fresh Local Flavours · Auckland';
    ctx.fillStyle = '#fff5d6';
    ctx.font = '600 24px Inter, system-ui, Arial, sans-serif';
    ctx.fillText(tagline, w / 2, 98, w - 80);

    // Stylized 3-column menu board lines below header
    const cols = style === 'cafe'
      ? [
          ['ESPRESSO BAR', 'Flat White ··· $5.50', 'Long Black ··· $5.00', 'Iced Oat Latte ··· $6.50'],
          ['CABINET', 'Butter Croissant ··· $6.50', 'Cheese Scone ··· $6.00', 'Berry Danish ··· $7.00'],
          ['ALL DAY', 'Eggs Benedict ··· $24', 'Avo Smash ··· $21', 'Big Brekkie ··· $28']
        ]
      : style === 'asian'
        ? [
            ['SIGNATURE BOWLS', 'House Ramen ··· $21', 'Spicy Dan Dan ··· $19', 'Roast Pork Rice ··· $20'],
            ['SMALL PLATES', 'Pork Dumplings ··· $15', 'Crispy Karaage ··· $16', 'Spring Rolls ··· $12'],
            ['DRINKS', 'Brown Sugar Boba ··· $8', 'Yuzu Soda ··· $7', 'Asahi / Kirin ··· $11']
          ]
        : style === 'bistro'
          ? [
              ['MAINS', 'Scotch Fillet ··· $38', 'Market Fish ··· $34', 'Slow Braised Lamb ··· $36'],
              ['SIDES & SHARE', 'Truffle Fries ··· $12', 'Kumara Mash ··· $10', 'Seasonal Greens ··· $11'],
              ['CELLAR & BAR', 'NZ Craft Pint ··· $13', 'Marlborough Sauv ··· $14', 'House Dessert ··· $16']
            ]
          : [
              ['BURGERS & MAINS', 'House Classic ··· $14', 'Crispy Chicken ··· $15', 'Double Deluxe ··· $18'],
              ['SIDES', 'Golden Fries ··· $6', 'Loaded Kumara ··· $9', 'Crispy Wings ··· $11'],
              ['DRINKS & SWEETS', 'Chilled Soda ··· $5', 'Thickshake ··· $8', 'Sundae Swirl ··· $6']
            ];

    ctx.textAlign = 'left';
    for (let c = 0; c < 3; c++) {
      const x = 44 + c * 324;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x - 14, 152, 304, 206);
      ctx.fillStyle = accentHex;
      ctx.font = '800 22px Inter, system-ui, Arial, sans-serif';
      ctx.fillText(cols[c][0], x, 182, 280);
      ctx.fillStyle = '#ece9e2';
      ctx.font = '500 20px Inter, system-ui, Arial, sans-serif';
      for (let r = 1; r < cols[c].length; r++) {
        ctx.fillText(cols[c][r], x, 186 + r * 46, 280);
      }
    }
  });
}

function createExitSignTexture() {
  return createCanvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0d2b18';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38ff7a';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#5eff95';
    ctx.font = '900 54px Inter, system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', w / 2, h / 2 + 2);
  });
}

// ============================================================================
// ARTICULATED HUMANOID NPC BUILDER (matches pedestrians.js proportions ~1.72 m)
// ============================================================================
const SKIN_TONES = [0xe8be9e, 0xd4a17e, 0xb8815c, 0x8d5b3e, 0xf2cfb6];
const HAIR_COLORS = [0x1b1614, 0x3b281c, 0x6b472a, 0xa8824c, 0x2a272a];
const SHIRT_COLORS = [0x2f5a8a, 0x8c3b3b, 0x3d6e4c, 0xd4a446, 0x5c4a78, 0x343840, 0xc76b3c];
const PANTS_COLORS = [0x252a34, 0x36322e, 0x1e2430, 0x4a433b];

function buildHumanoidNPC({ seed = 1, seated = false, uniformColor = null, apronColor = null, capColor = null } = {}) {
  const pick = (arr, off = 0) => arr[Math.abs(Math.floor(seed * 17 + off * 7)) % arr.length];
  const skinMat = stdMat(pick(SKIN_TONES, 1), 0.72, 0.02);
  const hairMat = stdMat(pick(HAIR_COLORS, 2), 0.85, 0);
  const shirtMat = stdMat(uniformColor ?? pick(SHIRT_COLORS, 3), 0.78, 0.02);
  const pantsMat = stdMat(pick(PANTS_COLORS, 4), 0.82, 0.02);
  const shoeMat = stdMat(0x1b1c20, 0.65, 0.05);
  const eyeMat = basicMat(0x141416);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const hipY = seated ? 0.5 : 0.92;

  // Pelvis / Hips
  addBox(bodyPivot, 0.3, 0.16, 0.19, pantsMat, 0, hipY, 0);

  // Legs
  for (const side of [-1, 1]) {
    const lx = side * 0.095;
    if (seated) {
      // Thigh forward (+Z), shin down to floor
      addCyl(bodyPivot, 0.068, 0.058, 0.42, 10, pantsMat, lx, hipY + 0.01, 0.21, Math.PI / 2);
      addCyl(bodyPivot, 0.055, 0.044, 0.44, 10, pantsMat, lx, hipY - 0.21, 0.41);
      addBox(bodyPivot, 0.095, 0.07, 0.2, shoeMat, lx, 0.035, 0.46);
    } else {
      addCyl(bodyPivot, 0.068, 0.054, 0.44, 10, pantsMat, lx, hipY - 0.24, 0);
      addCyl(bodyPivot, 0.052, 0.042, 0.42, 10, pantsMat, lx, 0.25, 0);
      addBox(bodyPivot, 0.095, 0.075, 0.22, shoeMat, lx, 0.038, 0.04);
    }
  }

  // Torso (animated gently for breathing)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, hipY + 0.08, 0);
  bodyPivot.add(torsoPivot);

  addBox(torsoPivot, 0.34, 0.46, 0.2, shirtMat, 0, 0.23, 0);
  if (apronColor !== null) {
    const apronMat = stdMat(apronColor, 0.78, 0);
    addBox(torsoPivot, 0.28, 0.48, 0.02, apronMat, 0, 0.12, 0.108);
  }

  // Neck + Head pivot (animated for subtle head turns / nods)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.49, 0);
  torsoPivot.add(headPivot);

  addCyl(headPivot, 0.05, 0.055, 0.09, 10, skinMat, 0, 0.03, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12).scale(0.92, 1.08, 0.98), skinMat);
  head.position.set(0, 0.16, 0);
  headPivot.add(head);

  // Hair cap
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58).scale(0.95, 1.06, 1.02), hairMat);
  hair.position.set(0, 0.17, -0.01);
  headPivot.add(hair);

  // Eyes (facing +Z)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), eyeMat);
    eye.position.set(side * 0.038, 0.17, 0.102);
    headPivot.add(eye);
  }

  if (capColor !== null) {
    const capMat = stdMat(capColor, 0.7, 0);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.123, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), capMat);
    crown.position.set(0, 0.2, 0);
    headPivot.add(crown);
    addBox(headPivot, 0.17, 0.015, 0.11, capMat, 0, 0.22, 0.105, 0.12);
  }

  // Articulated Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(0.21, 0.41, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.21, 0.41, 0);
  torsoPivot.add(leftArm, rightArm);

  for (const arm of [leftArm, rightArm]) {
    addCyl(arm, 0.048, 0.04, 0.27, 8, shirtMat, 0, -0.13, 0);
    addCyl(arm, 0.038, 0.032, 0.24, 8, skinMat, 0, -0.35, 0.06, -0.45);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), skinMat);
    hand.position.set(0, -0.46, 0.11);
    arm.add(hand);
  }

  if (seated) {
    leftArm.rotation.x = -0.58;
    rightArm.rotation.x = -0.52;
  } else {
    leftArm.rotation.x = -0.25;
    rightArm.rotation.x = -0.32;
  }

  return {
    root,
    torsoPivot,
    headPivot,
    leftArm,
    rightArm,
    baseTorsoY: torsoPivot.position.y,
    phase: seed * 1.73,
    seated
  };
}

// ============================================================================
// FURNITURE & PROPS HELPERS
// ============================================================================
function buildTableAndChairs(parent, { x, z, w = 1.3, d = 0.85, style, topColor, accentColor, chairSides = ['west', 'east'], withLamp = false, round = false }) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const topMat = stdMat(topColor, style === 'bistro' ? 0.35 : 0.48, 0.06);
  const legMat = stdMat(style === 'cafe' ? 0x26282c : style === 'asian' ? 0x3b2618 : 0x33363c, 0.45, 0.45);

  if (round) {
    const rad = Math.min(w, d) * 0.56;
    addCyl(g, rad, rad, 0.045, 22, topMat, 0, TABLE_H - 0.0225, 0);
    addCyl(g, 0.045, 0.045, TABLE_H - 0.06, 12, legMat, 0, (TABLE_H - 0.06) * 0.5, 0);
    addCyl(g, 0.24, 0.26, 0.03, 16, legMat, 0, 0.015, 0);
  } else {
    addBox(g, w, 0.045, d, topMat, 0, TABLE_H - 0.0225, 0);
    const lx = w * 0.5 - 0.1;
    const lz = d * 0.5 - 0.1;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(g, 0.055, TABLE_H - 0.04, 0.055, legMat, sx * lx, (TABLE_H - 0.04) * 0.5, sz * lz);
      }
    }
  }

  // Style-specific small table centerpiece
  if (withLamp) {
    const brassMat = stdMat(0xcfa352, 0.3, 0.78);
    const shadeMat = basicMat(0xffe1a8);
    addCyl(g, 0.045, 0.055, 0.02, 12, brassMat, 0, TABLE_H + 0.01, -d * 0.28);
    addCyl(g, 0.012, 0.014, 0.18, 8, brassMat, 0, TABLE_H + 0.1, -d * 0.28);
    addCyl(g, 0.05, 0.085, 0.1, 14, shadeMat, 0, TABLE_H + 0.21, -d * 0.28);
  } else if (style === 'asian') {
    const caddyMat = stdMat(0x281e18, 0.55, 0.04);
    const soyCapMat = stdMat(0xc42820, 0.35, 0.05);
    addBox(g, 0.08, 0.1, 0.06, caddyMat, 0, TABLE_H + 0.05, -d * 0.3);
    addCyl(g, 0.018, 0.022, 0.09, 10, caddyMat, 0.08, TABLE_H + 0.045, -d * 0.3);
    addCyl(g, 0.016, 0.018, 0.02, 10, soyCapMat, 0.08, TABLE_H + 0.095, -d * 0.3);
  } else {
    // Small napkin/condiment holder
    const holderMat = stdMat(accentColor, 0.5, 0.08);
    addBox(g, 0.09, 0.07, 0.045, holderMat, 0, TABLE_H + 0.035, -d * 0.32);
  }

  // Chairs
  const seatMat = stdMat(style === 'fastfood' ? accentColor : style === 'bistro' ? 0x6b202b : 0x6e4a2e, 0.65, 0.04);
  const frameMat = stdMat(0x2a2c30, 0.45, 0.5);
  const addChair = (cx, cz, rotY) => {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);
    cg.rotation.y = rotY;
    addBox(cg, 0.42, 0.045, 0.42, seatMat, 0, 0.45, 0);
    addBox(cg, 0.42, 0.42, 0.045, seatMat, 0, 0.68, -0.19);
    for (const sx of [-0.17, 0.17]) {
      for (const sz of [-0.17, 0.17]) {
        addBox(cg, 0.035, 0.44, 0.035, frameMat, sx, 0.22, sz);
      }
    }
    g.add(cg);
  };

  const offX = (round ? Math.min(w, d) * 0.56 : w * 0.5) + 0.34;
  const offZ = (round ? Math.min(w, d) * 0.56 : d * 0.5) + 0.34;
  for (const side of chairSides) {
    if (side === 'west') addChair(-offX, 0, Math.PI / 2);
    else if (side === 'east') addChair(offX, 0, -Math.PI / 2);
    else if (side === 'north') addChair(0, -offZ, 0);
    else if (side === 'south') addChair(0, offZ, Math.PI);
  }

  parent.add(g);
  return g;
}

function buildStyleProps(root, style, primaryColor, accentColor, animTargets) {
  if (style === 'fastfood') {
    // Stacked brand-colored trays on counter right end
    const trayMat = stdMat(primaryColor, 0.52, 0.05);
    for (let i = 0; i < 6; i++) {
      addBox(root, 0.36, 0.016, 0.26, trayMat, 2.55, 1.07 + i * 0.018, -2.72);
    }
    // Stainless steel kitchen prep counter & side vent hood (kept clear of center menu board)
    const steelMat = stdMat(0xb0b8c0, 0.32, 0.78);
    addBox(root, 1.5, 0.42, 0.72, steelMat, -4.15, 3.35, -4.55);
    addBox(root, 3.2, 0.92, 0.62, steelMat, 0, 0.46, -4.58);
    addBox(root, 1.6, 0.05, 0.42, steelMat, -4.15, 1.55, -4.58);
    const heatGlow = stdMat(0xffa43b, 0.4, 0, { emissive: 0xff9830, emissiveIntensity: 0.55 });
    addBox(root, 1.3, 0.04, 0.07, heatGlow, -4.15, 1.51, -4.52);
    // Condiment & bin station on West wall
    const stationMat = stdMat(0x3a3d42, 0.55, 0.15);
    addBox(root, 0.55, 1.05, 1.1, stationMat, -5.65, 0.525, -1.5);
    addBox(root, 0.48, 0.05, 1.04, stdMat(accentColor, 0.45, 0.05), -5.62, 1.07, -1.5);
  } else if (style === 'cafe') {
    // Commercial espresso machine on counter left-center
    const chromeMat = stdMat(0xd6dce2, 0.2, 0.88);
    const darkMat = stdMat(0x222528, 0.45, 0.4);
    const cupMat = stdMat(0xf5f2eb, 0.25, 0.04);
    addBox(root, 0.82, 0.48, 0.46, chromeMat, -1.65, 1.29, -2.8);
    addBox(root, 0.78, 0.16, 0.12, darkMat, -1.65, 1.44, -2.54);
    for (const ox of [-0.2, 0.2]) {
      addCyl(root, 0.032, 0.028, 0.09, 10, chromeMat, -1.65 + ox, 1.32, -2.5);
      addCyl(root, 0.042, 0.036, 0.075, 12, cupMat, -1.65 + ox, 1.56, -2.82);
    }
    // Curved glass pastry display case on counter right
    const glassMat = stdMat(0xe4f1f8, 0.12, 0.08, { transparent: true, opacity: 0.36 });
    addBox(root, 1.25, 0.52, 0.56, glassMat, 1.75, 1.31, -2.75);
    addBox(root, 1.22, 0.025, 0.5, chromeMat, 1.75, 1.28, -2.75);
    const pastryMat = stdMat(0xd48e3c, 0.68, 0);
    for (let i = 0; i < 4; i++) {
      addCyl(root, 0.065, 0.07, 0.045, 10, pastryMat, 1.32 + i * 0.28, 1.32, -2.75);
      addCyl(root, 0.058, 0.065, 0.04, 10, stdMat(0x8a4e26, 0.65, 0), 1.32 + i * 0.28, 1.1, -2.75);
    }
    // Timber slat feature wall on East side
    const slatMat = stdMat(0x9e7144, 0.68, 0);
    for (let i = 0; i < 12; i++) {
      addBox(root, 0.05, 2.8, 0.1, slatMat, 5.92, 1.6, -2.2 + i * 0.42);
    }
    // Potted indoor plants in corners
    const potMat = stdMat(0xb8623d, 0.78, 0);
    const leafMat = stdMat(0x366e3a, 0.65, 0);
    for (const [px, pz] of [[-5.35, -4.35], [5.35, -4.35], [-5.35, 4.3]]) {
      addCyl(root, 0.24, 0.18, 0.38, 12, potMat, px, 0.19, pz);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6).scale(1.1, 1.4, 0.7), leafMat);
        leaf.position.set(px + Math.cos(a) * 0.12, 0.56 + (k % 2) * 0.18, pz + Math.sin(a) * 0.12);
        root.add(leaf);
      }
    }
  } else if (style === 'bistro') {
    // Plush leather/velvet booths along West and East walls
    const boothMat = stdMat(primaryColor, 0.72, 0.02);
    const trimMat = stdMat(accentColor, 0.32, 0.75);
    addBox(root, 0.62, 0.46, 3.2, boothMat, -5.62, 0.23, 1.55);
    addBox(root, 0.14, 1.05, 3.2, boothMat, -5.88, 0.62, 1.55);
    addBox(root, 0.62, 0.46, 2.2, boothMat, 5.62, 0.23, 2.8);
    addBox(root, 0.14, 1.05, 2.2, boothMat, 5.88, 0.62, 2.8);

    // Illuminated back-bar bottle shelves behind cashier
    const shelfMat = stdMat(0x3a261c, 0.5, 0.08);
    const bottleColors = [0x245e32, 0x8a4818, 0x7a1c24, 0xd4a438, 0x26486b];
    for (let row = 0; row < 2; row++) {
      const sy = 1.25 + row * 0.48;
      addBox(root, 3.6, 0.045, 0.32, shelfMat, 0, sy, -4.78);
      for (let b = 0; b < 9; b++) {
        const bx = -1.55 + b * 0.38;
        const bMat = stdMat(bottleColors[(b + row * 2) % bottleColors.length], 0.2, 0.12);
        addCyl(root, 0.034, 0.036, 0.22, 10, bMat, bx, sy + 0.13, -4.76);
        addCyl(root, 0.013, 0.018, 0.1, 8, bMat, bx, sy + 0.28, -4.76);
      }
    }
    // Framed golden-trimmed wall mirrors/art
    for (const sz of [-1.2, 1.8]) {
      addBox(root, 0.04, 1.1, 1.4, trimMat, 5.94, 2.05, sz);
      addBox(root, 0.05, 0.96, 1.26, stdMat(0x1f2228, 0.15, 0.72), 5.93, 2.05, sz);
    }
  } else if (style === 'asian') {
    // Hanging glowing red/amber paper lanterns (gently swaying in update())
    const cordMat = stdMat(0x1a1614, 0.8, 0);
    const capMat = stdMat(0x1f1814, 0.5, 0.2);
    const lanternPositions = [
      [-3.2, -1.2],
      [0.0, -0.6],
      [3.2, -1.2],
      [-2.8, 2.2],
      [2.8, 2.2]
    ];
    for (let i = 0; i < lanternPositions.length; i++) {
      const [lx, lz] = lanternPositions[i];
      const pivot = new THREE.Group();
      pivot.position.set(lx, ROOM_H - 0.05, lz);
      addCyl(pivot, 0.01, 0.01, 0.65, 6, cordMat, 0, -0.325, 0);
      const bulbMat = basicMat(i % 2 === 0 ? 0xff5a36 : 0xffb347);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10).scale(1, 1.22, 1), bulbMat);
      body.position.set(0, -0.82, 0);
      pivot.add(body);
      addCyl(pivot, 0.11, 0.11, 0.04, 12, capMat, 0, -0.56, 0);
      addCyl(pivot, 0.1, 0.1, 0.04, 12, capMat, 0, -1.08, 0);
      addCyl(pivot, 0.015, 0.025, 0.18, 6, stdMat(accentColor, 0.6, 0.1), 0, -1.19, 0);
      root.add(pivot);
      animTargets.lanterns.push({ pivot, phase: i * 1.3 });
    }

    // Wooden kumiko / shoji divider screens along the side walls
    const woodMat = stdMat(0x6b4426, 0.68, 0);
    const paperMat = stdMat(0xf4ead2, 0.85, 0, { emissive: 0x3b2c1a, emissiveIntensity: 0.35 });
    for (const sx of [-5.88, 5.88]) {
      for (const sz of [-1.4, 1.6]) {
        addBox(root, 0.06, 2.3, 1.6, woodMat, sx, 1.35, sz);
        addBox(root, 0.07, 2.08, 1.38, paperMat, sx, 1.35, sz);
        for (let r = -1; r <= 1; r++) {
          addBox(root, 0.08, 0.03, 1.4, woodMat, sx, 1.35 + r * 0.55, sz);
        }
        addBox(root, 0.08, 2.1, 0.03, woodMat, sx, 1.35, sz);
      }
    }

    // Noren curtain valance above back pass-through
    const norenMat = stdMat(primaryColor, 0.82, 0);
    for (let i = 0; i < 4; i++) {
      addBox(root, 0.72, 0.52, 0.03, norenMat, -1.14 + i * 0.76, 2.48, -4.15);
    }

    // Steaming dim-sum / noodle kettle station on counter left
    const steelMat = stdMat(0xb8c0c8, 0.25, 0.85);
    addBox(root, 0.72, 0.26, 0.48, steelMat, -2.1, 1.18, -2.8);
    addCyl(root, 0.16, 0.16, 0.16, 16, stdMat(0xcfa56b, 0.78, 0), -2.1, 1.39, -2.8);
    animTargets.steamSources.push({ x: -2.1, y: 1.5, z: -2.8 });
  }
}

// ============================================================================
// MAIN INTERIOR MANAGER
// ============================================================================
function createRestaurantInterior(scene, { pedestrianBuilder = null } = {}) {
  let activeGroup = null;
  let activeRestaurant = null;
  let activeStyle = 'fastfood';
  let dishesGroup = null;
  let dishSteamGroup = null;
  let activeLayout = null;
  let obstacles = []; // world-space AABBs { minX, maxX, minZ, maxZ }
  let npcs = [];
  let animLights = [];
  let lanterns = [];
  let ambientSteam = [];
  let dishSteam = [];
  let clock = 0;

  const anchor = INTERIOR_ANCHOR;

  function makeSteamWisps(parent, sources, list) {
    for (const src of sources) {
      for (let i = 0; i < 3; i++) {
        const mat = basicMat(0xffffff, { transparent: true, opacity: 0.22, depthWrite: false });
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 6), mat);
        puff.position.set(src.x, src.y, src.z);
        parent.add(puff);
        list.push({
          mesh: puff,
          mat,
          originX: src.x,
          originY: src.y,
          originZ: src.z,
          phase: i * 0.33 + (src.x * 0.7 + src.z * 0.5)
        });
      }
    }
  }

  function clearDishes() {
    if (dishesGroup) {
      if (dishesGroup.parent) dishesGroup.parent.remove(dishesGroup);
      disposeMeshGroup(dishesGroup);
      dishesGroup = null;
    }
    if (dishSteamGroup) {
      if (dishSteamGroup.parent) dishSteamGroup.parent.remove(dishSteamGroup);
      disposeMeshGroup(dishSteamGroup);
      dishSteamGroup = null;
    }
    dishSteam = [];
  }

  function exit() {
    clearDishes();
    if (activeGroup) {
      scene?.remove(activeGroup);
      disposeMeshGroup(activeGroup);
      activeGroup = null;
    }
    activeRestaurant = null;
    activeLayout = null;
    obstacles = [];
    npcs = [];
    animLights = [];
    lanterns = [];
    ambientSteam = [];
  }

  function enter(restaurant = {}) {
    exit();

    const styleKey = STYLE_DEFAULTS[restaurant?.interiorStyle] ? restaurant.interiorStyle : 'fastfood';
    const preset = STYLE_DEFAULTS[styleKey];
    const primaryNum = parseHexColor(restaurant?.primaryColor, preset.primary);
    const accentNum = parseHexColor(restaurant?.accentColor, preset.accent);
    const primaryHex = hexString(primaryNum);
    const accentHex = hexString(accentNum);

    activeRestaurant = restaurant;
    activeStyle = styleKey;
    clock = 0;

    const root = new THREE.Group();
    root.name = `RestaurantInterior_${restaurant?.id || styleKey}`;
    root.position.set(anchor.x, anchor.y, anchor.z);

    // 1. Floor, Walls, Ceiling
    const floorTex = createFloorTexture(styleKey);
    const floorMat = stdMat(0xffffff, styleKey === 'bistro' ? 0.42 : 0.62, 0.05, floorTex ? { map: floorTex } : { color: 0xb8aa96 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D).rotateX(-Math.PI / 2), floorMat);
    floor.position.set(0, 0, 0);
    root.add(floor);

    const wallMat = stdMat(preset.wall, 0.82, 0.02);
    const ceilMat = stdMat(preset.ceiling, 0.88, 0);
    const accentMat = stdMat(primaryNum, 0.55, 0.06);
    const trimMat = stdMat(accentNum, 0.42, 0.22);

    // North, South, West, East walls + Ceiling as single-sided inward-facing planes
    // so a 3rd-person camera near or behind an outer wall sees cleanly into the room.
    const addWallPlane = (w, h, mat, x, y, z, rx = 0, ry = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z);
      if (rx || ry) m.rotation.set(rx, ry, 0);
      root.add(m);
      return m;
    };
    addWallPlane(ROOM_W, ROOM_H, wallMat, 0, ROOM_H / 2, -ROOM_D / 2, 0, 0);            // North (+Z inward)
    addWallPlane(ROOM_W, ROOM_H, wallMat, 0, ROOM_H / 2, ROOM_D / 2, 0, Math.PI);       // South (-Z inward)
    addWallPlane(ROOM_D, ROOM_H, wallMat, -ROOM_W / 2, ROOM_H / 2, 0, 0, Math.PI / 2);  // West (+X inward)
    addWallPlane(ROOM_D, ROOM_H, wallMat, ROOM_W / 2, ROOM_H / 2, 0, 0, -Math.PI / 2);  // East (-X inward)
    addWallPlane(ROOM_W, ROOM_D, ceilMat, 0, ROOM_H, 0, Math.PI / 2, 0);                // Ceiling (-Y inward)

    // Brand-colored accent wainscoting / horizontal trim band around walls
    const bandH = styleKey === 'fastfood' ? 0.95 : 0.22;
    const bandY = styleKey === 'fastfood' ? 0.475 : 1.05;
    addBox(root, ROOM_W - 0.02, bandH, 0.03, accentMat, 0, bandY, -ROOM_D / 2 + 0.015);
    addBox(root, 0.03, bandH, ROOM_D - 0.02, accentMat, -ROOM_W / 2 + 0.015, bandY, 0);
    addBox(root, 0.03, bandH, ROOM_D - 0.02, accentMat, ROOM_W / 2 - 0.015, bandY, 0);
    // Accent stripe above wainscoting
    addBox(root, ROOM_W - 0.02, 0.07, 0.04, trimMat, 0, bandY + bandH * 0.5 + 0.04, -ROOM_D / 2 + 0.02);
    addBox(root, 0.04, 0.07, ROOM_D - 0.02, trimMat, -ROOM_W / 2 + 0.02, bandY + bandH * 0.5 + 0.04, 0);
    addBox(root, 0.04, 0.07, ROOM_D - 0.02, trimMat, ROOM_W / 2 - 0.02, bandY + bandH * 0.5 + 0.04, 0);

    // 2. Back-Wall Canvas-Textured Sign & Menu Board
    const menuTex = createMenuBoardTexture(restaurant, styleKey, primaryHex, accentHex);
    const menuBoardMat = menuTex
      ? basicMat(0xffffff, { map: menuTex })
      : basicMat(primaryNum);
    addBox(root, 5.2, 1.85, 0.1, stdMat(0x16171a, 0.4, 0.35), 0, 2.65, -ROOM_D / 2 + 0.08);
    const boardPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 1.72), menuBoardMat);
    boardPlane.position.set(0, 2.65, -ROOM_D / 2 + 0.135);
    root.add(boardPlane);

    // 3. Order Counter (North side, z = -2.8, spanning x in [-3.2, 3.2])
    const counterBaseMat = stdMat(styleKey === 'fastfood' ? primaryNum : styleKey === 'bistro' ? 0x262124 : 0x4d3422, 0.65, 0.06);
    const counterTopMat = stdMat(preset.counterTop, 0.32, 0.08);
    addBox(root, 6.4, 1.0, 0.88, counterBaseMat, 0, 0.5, -2.8);
    addBox(root, 6.52, 0.07, 0.98, counterTopMat, 0, 1.035, -2.8);
    addBox(root, 6.42, 0.1, 0.04, trimMat, 0, 0.88, -2.35);

    // POS Register & Card Reader on counter
    const posMat = stdMat(0x1e2024, 0.4, 0.3);
    addBox(root, 0.42, 0.12, 0.34, posMat, 0.15, 1.13, -2.75);
    addBox(root, 0.36, 0.24, 0.04, posMat, 0.15, 1.28, -2.86, -0.25);
    addBox(root, 0.32, 0.18, 0.01, basicMat(0x3a9eff), 0.15, 1.28, -2.84, -0.25);
    // EFTPOS terminal facing customer
    addBox(root, 0.11, 0.07, 0.16, posMat, -0.32, 1.1, -2.52, 0.25);
    addBox(root, 0.08, 0.01, 0.06, basicMat(0x52ff88), -0.32, 1.14, -2.53, 0.25);

    // 4. Exit Door (South Wall, z = +5.0) + Glowing Green EXIT Sign
    const doorFrameMat = stdMat(0x282b30, 0.45, 0.35);
    const doorGlassMat = stdMat(0x88b4cc, 0.15, 0.15, { transparent: true, opacity: 0.42 });
    const handleMat = stdMat(0xd4dae0, 0.2, 0.85);
    addBox(root, 2.0, 2.45, 0.12, doorFrameMat, 0, 1.225, ROOM_D / 2 - 0.06);
    addBox(root, 0.82, 2.25, 0.06, doorGlassMat, -0.45, 1.18, ROOM_D / 2 - 0.04);
    addBox(root, 0.82, 2.25, 0.06, doorGlassMat, 0.45, 1.18, ROOM_D / 2 - 0.04);
    addBox(root, 0.05, 0.42, 0.08, handleMat, -0.1, 1.1, ROOM_D / 2 - 0.1);
    addBox(root, 0.05, 0.42, 0.08, handleMat, 0.1, 1.1, ROOM_D / 2 - 0.1);

    const exitTex = createExitSignTexture();
    addBox(root, 0.84, 0.32, 0.1, stdMat(0x141816, 0.5, 0.2), 0, 2.7, ROOM_D / 2 - 0.1);
    const exitFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.27),
      exitTex ? basicMat(0xffffff, { map: exitTex }) : basicMat(0x38ff7a)
    );
    exitFace.position.set(0, 2.7, ROOM_D / 2 - 0.155);
    exitFace.rotation.y = Math.PI;
    root.add(exitFace);

    // 5. Tables & Chairs (4 tables total; Table 1 is the player's reserved table)
    const isRound = styleKey === 'cafe';
    const withLamp = styleKey === 'bistro';
    const tableConfigs = [
      // Player's reserved table (East-Center)
      { x: 2.6, z: 0.6, w: 1.3, d: 0.85, chairs: ['west', 'east'], playerTable: true },
      // Diner Table 2 (West-Center)
      { x: -2.8, z: 0.4, w: 1.3, d: 0.85, chairs: ['west', 'east'] },
      // Diner Table 3 (West-South)
      { x: -3.2, z: 2.7, w: 1.2, d: 0.85, chairs: ['north', 'south'] },
      // Diner Table 4 (East-South)
      { x: 3.1, z: 2.8, w: 1.2, d: 0.85, chairs: ['north', 'south'] }
    ];

    for (const tc of tableConfigs) {
      buildTableAndChairs(root, {
        x: tc.x,
        z: tc.z,
        w: tc.w,
        d: tc.d,
        style: styleKey,
        topColor: preset.tableTop,
        accentColor: accentNum,
        chairSides: tc.chairs,
        withLamp,
        round: isRound
      });
    }

    // 6. Style-specific Props & Ceiling Fixtures
    const animTargets = { lanterns: [], steamSources: [] };
    buildStyleProps(root, styleKey, primaryNum, accentNum, animTargets);
    lanterns = animTargets.lanterns;

    // Ceiling light fixtures (non-Asian styles; Asian uses hanging lanterns)
    if (styleKey !== 'asian') {
      const bulbMat = stdMat(preset.lightColor, 0.45, 0, { emissive: preset.lightColor, emissiveIntensity: 0.45 });
      const shadeMat = stdMat(styleKey === 'bistro' ? accentNum : 0x2a2d32, 0.35, 0.5);
      for (const [lx, lz] of [[-2.6, 0.5], [2.6, 0.5], [0, -2.2]]) {
        if (styleKey === 'fastfood') {
          addBox(root, 1.4, 0.06, 0.45, bulbMat, lx, ROOM_H - 0.04, lz);
        } else {
          addCyl(root, 0.01, 0.01, 0.55, 6, shadeMat, lx, ROOM_H - 0.28, lz);
          addCyl(root, 0.08, 0.22, 0.14, 12, shadeMat, lx, ROOM_H - 0.58, lz);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bulbMat);
          bulb.position.set(lx, ROOM_H - 0.65, lz);
          root.add(bulb);
        }
      }
    }

    // 7. Warm Local Lighting (balanced against scene sun/bloom so surfaces keep rich contrast)
    const hemi = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, 0.36);
    hemi.position.set(0, ROOM_H - 0.2, 0);
    root.add(hemi);

    const counterLight = new THREE.PointLight(preset.lightColor, preset.lightIntensity, 15, 1.5);
    counterLight.position.set(0, 3.15, -2.2);
    root.add(counterLight);

    const diningLight = new THREE.PointLight(preset.lightColor, preset.lightIntensity * 1.05, 16, 1.5);
    diningLight.position.set(0.2, 3.1, 1.2);
    root.add(diningLight);

    const exitGlowLight = new THREE.PointLight(0x4dff88, 1.2, 5.5, 1.6);
    exitGlowLight.position.set(0, 2.65, ROOM_D / 2 - 0.45);
    root.add(exitGlowLight);

    animLights = [
      { light: counterLight, base: preset.lightIntensity, amp: 0.16, speed: 1.8, phase: 0 },
      { light: diningLight, base: preset.lightIntensity * 1.05, amp: 0.2, speed: 1.3, phase: 2.1 }
    ];

    // 8. NPCs: 1 Cashier behind counter + 3 Seated Diners at the other tables
    const spawnNPC = (opts) => {
      if (typeof pedestrianBuilder === 'function') {
        const custom = pedestrianBuilder(opts);
        if (custom && custom.root) return custom;
      }
      return buildHumanoidNPC(opts);
    };

    const seedBase = (restaurant?.id || styleKey).split('').reduce((a, c) => a + c.charCodeAt(0), 0);

    // Cashier behind counter facing +Z (toward customer)
    const cashier = spawnNPC({
      seed: seedBase + 1,
      seated: false,
      uniformColor: primaryNum,
      apronColor: accentNum,
      capColor: styleKey === 'fastfood' ? primaryNum : null
    });
    cashier.root.position.set(0, 0, -3.72);
    cashier.root.rotation.y = 0;
    root.add(cashier.root);
    npcs.push({ ...cashier, role: 'cashier' });

    // Seated diners at Tables 2, 3, 4 (plus ambient food props on their tables!)
    const dinerSpecs = [
      { x: -3.65, z: 0.4, ry: Math.PI / 2, tableX: -2.8, tableZ: 0.4, dish: styleKey === 'asian' ? 'ramen' : styleKey === 'cafe' ? 'coffee' : 'burger' },
      { x: -1.95, z: 0.4, ry: -Math.PI / 2, tableX: -2.8, tableZ: 0.4, dish: styleKey === 'asian' ? 'dumplings' : styleKey === 'cafe' ? 'pastry' : 'drink' },
      { x: -3.2, z: 1.9, ry: 0, tableX: -3.2, tableZ: 2.7, dish: styleKey === 'bistro' ? 'plate' : styleKey === 'asian' ? 'sushi' : 'fries' },
      { x: 3.1, z: 3.58, ry: Math.PI, tableX: 3.1, tableZ: 2.8, dish: styleKey === 'bistro' ? 'beer' : styleKey === 'cafe' ? 'coffee' : 'pizza' }
    ];

    const dinerCount = styleKey === 'bistro' || styleKey === 'asian' ? 4 : 3;
    for (let i = 0; i < dinerCount; i++) {
      const ds = dinerSpecs[i];
      const diner = spawnNPC({ seed: seedBase + 10 + i * 3, seated: true });
      diner.root.position.set(ds.x, 0, ds.z);
      diner.root.rotation.y = ds.ry;
      root.add(diner.root);
      npcs.push({ ...diner, role: 'diner' });

      // Put a real procedural dish in front of the diner so the room feels lively
      const propDish = createDishMesh(ds.dish);
      const dx = Math.sin(ds.ry) * 0.56;
      const dz = Math.cos(ds.ry) * 0.56;
      propDish.position.set(ds.x + dx, TABLE_H, ds.z + dz);
      propDish.rotation.y = ds.ry + 0.3;
      root.add(propDish);
    }

    // Ambient kitchen steam (e.g. Asian steamer station)
    if (animTargets.steamSources.length) {
      makeSteamWisps(root, animTargets.steamSources, ambientSteam);
    }

    // 9. Register World-Space Obstacles (counter + behind-counter zone + all 4 tables)
    obstacles = [
      // Counter & entire behind-counter zone
      { minX: anchor.x - 3.35, maxX: anchor.x + 3.35, minZ: anchor.z - ROOM_D / 2, maxZ: anchor.z - 2.32 }
    ];
    for (const tc of tableConfigs) {
      obstacles.push({
        minX: anchor.x + tc.x - tc.w * 0.5,
        maxX: anchor.x + tc.x + tc.w * 0.5,
        minZ: anchor.z + tc.z - tc.d * 0.5,
        maxZ: anchor.z + tc.z + tc.d * 0.5
      });
    }

    activeGroup = root;
    scene?.add(root);
    // Required because main scene sets matrixWorldAutoUpdate = false
    root.updateMatrixWorld(true);

    activeLayout = {
      spawnPos: { x: anchor.x, y: anchor.y, z: anchor.z + 3.4, heading: Math.PI },
      counterPos: { x: anchor.x, y: anchor.y, z: anchor.z - 1.45 },
      seatPos: { x: anchor.x + 1.56, y: anchor.y, z: anchor.z + 0.6, heading: Math.PI / 2 },
      exitPos: { x: anchor.x, y: anchor.y, z: anchor.z + 4.15 },
      bounds: {
        minX: anchor.x - ROOM_W / 2 + WALL_MARGIN,
        maxX: anchor.x + ROOM_W / 2 - WALL_MARGIN,
        minZ: anchor.z - ROOM_D / 2 + WALL_MARGIN,
        maxZ: anchor.z + ROOM_D / 2 - WALL_MARGIN,
        floorY: anchor.y
      },
      tableSurface: { x: anchor.x + 2.6, y: anchor.y + TABLE_H, z: anchor.z + 0.6 }
    };

    return activeLayout;
  }

  function dishSlotOffsets(count) {
    if (count <= 1) return [[0, 0]];
    if (count === 2) return [[-0.22, -0.06], [0.22, 0.06]];
    if (count === 3) return [[-0.24, -0.14], [0.24, -0.12], [0.0, 0.17]];
    return [[-0.24, -0.16], [0.24, -0.16], [-0.22, 0.16], [0.24, 0.16]];
  }

  function placeOrderedDishes(items = []) {
    if (!activeGroup || !activeLayout) return;
    clearDishes();

    const list = Array.isArray(items) ? items.slice(0, 4) : [];
    if (!list.length) return;

    const group = new THREE.Group();
    group.name = 'PlayerTableDishes';
    const surf = activeLayout.tableSurface;
    group.position.set(surf.x - anchor.x, surf.y - anchor.y, surf.z - anchor.z);

    const offsets = dishSlotOffsets(list.length);
    const hotSources = [];

    for (let i = 0; i < list.length; i++) {
      const modelKey = typeof list[i] === 'string' ? list[i] : list[i]?.dishModel || 'plate';
      const mesh = createDishMesh(modelKey);
      const [ox, oz] = offsets[i];
      mesh.position.set(ox, 0, oz);
      mesh.rotation.y = (i * 0.65 - 0.4) * 0.5;
      group.add(mesh);

      if (HOT_DISHES.has(String(modelKey).toLowerCase())) {
        hotSources.push({ x: ox, y: 0.14, z: oz });
      }
    }

    activeGroup.add(group);
    group.updateMatrixWorld(true);
    dishesGroup = group;

    if (hotSources.length) {
      const steamGrp = new THREE.Group();
      steamGrp.position.copy(group.position);
      makeSteamWisps(steamGrp, hotSources, dishSteam);
      activeGroup.add(steamGrp);
      steamGrp.updateMatrixWorld(true);
      dishSteamGroup = steamGrp;
    }
  }

  function markDishesEaten(items = []) {
    if (!activeGroup || !activeLayout) return;
    clearDishes();

    const list = Array.isArray(items) ? items.slice(0, 4) : [];
    if (!list.length) return;

    const group = new THREE.Group();
    group.name = 'PlayerTableEmptyDishes';
    const surf = activeLayout.tableSurface;
    group.position.set(surf.x - anchor.x, surf.y - anchor.y, surf.z - anchor.z);

    const offsets = dishSlotOffsets(list.length);
    for (let i = 0; i < list.length; i++) {
      const modelKey = typeof list[i] === 'string' ? list[i] : list[i]?.dishModel || 'plate';
      const mesh = createEmptyPlateMesh(modelKey);
      const [ox, oz] = offsets[i];
      mesh.position.set(ox, 0, oz);
      mesh.rotation.y = (i * 0.65 - 0.4) * 0.5;
      group.add(mesh);
    }

    activeGroup.add(group);
    group.updateMatrixWorld(true);
    dishesGroup = group;
  }

  function constrainPlayer(pos) {
    if (!pos || !activeLayout) return pos;
    const b = activeLayout.bounds;

    // 1. Keep inside room walls
    pos.x = Math.max(b.minX, Math.min(b.maxX, pos.x));
    pos.z = Math.max(b.minZ, Math.min(b.maxZ, pos.z));

    // 2. Push out of counter and dining table obstacles (circle vs AABB)
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const cx = Math.max(o.minX, Math.min(o.maxX, pos.x));
      const cz = Math.max(o.minZ, Math.min(o.maxZ, pos.z));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = PLAYER_RADIUS - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside AABB: push out along nearest edge
          const dLeft = pos.x - o.minX;
          const dRight = o.maxX - pos.x;
          const dNorth = pos.z - o.minZ;
          const dSouth = o.maxZ - pos.z;
          const m = Math.min(dLeft, dRight, dNorth, dSouth);
          if (m === dLeft) pos.x = o.minX - PLAYER_RADIUS;
          else if (m === dRight) pos.x = o.maxX + PLAYER_RADIUS;
          else if (m === dNorth) pos.z = o.minZ - PLAYER_RADIUS;
          else pos.z = o.maxZ + PLAYER_RADIUS;
        }
      }
    }

    // Re-clamp walls after obstacle push-out and lock to interior floor height
    pos.x = Math.max(b.minX, Math.min(b.maxX, pos.x));
    pos.z = Math.max(b.minZ, Math.min(b.maxZ, pos.z));
    pos.y = b.floorY;
    return pos;
  }

  function updateSteamList(list) {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const t = (clock * 0.45 + s.phase) % 1;
      s.mesh.position.set(
        s.originX + Math.sin(clock * 2.2 + s.phase * 6) * 0.025 * t,
        s.originY + t * 0.28,
        s.originZ + Math.cos(clock * 1.9 + s.phase * 5) * 0.02 * t
      );
      const sc = 0.65 + t * 1.15;
      s.mesh.scale.set(sc, sc, sc);
      s.mat.opacity = Math.sin(t * Math.PI) * 0.22;
      s.mesh.updateMatrixWorld(true);
    }
  }

  function update(dt) {
    if (!activeGroup || !(dt > 0)) return;
    clock += Math.min(dt, 0.1);

    // Gentle NPC breathing, head-turn, and subtle arm movement
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      const t = clock + n.phase;
      if (n.torsoPivot) {
        n.torsoPivot.position.y = n.baseTorsoY + Math.sin(t * 2.1) * 0.008;
      }
      if (n.headPivot) {
        n.headPivot.rotation.y = Math.sin(t * (n.role === 'cashier' ? 0.65 : 0.48)) * 0.24;
        n.headPivot.rotation.x = Math.sin(t * 1.15) * 0.05;
      }
      if (n.rightArm) {
        if (n.role === 'cashier') {
          n.rightArm.rotation.x = -0.32 + Math.sin(t * 1.4) * 0.08;
        } else {
          n.rightArm.rotation.x = -0.52 + Math.max(0, Math.sin(t * 0.7)) * -0.22;
        }
      }
      if (n.root) n.root.updateMatrixWorld(true);
    }

    // Subtle warm light breathing
    for (let i = 0; i < animLights.length; i++) {
      const al = animLights[i];
      al.light.intensity = al.base + Math.sin(clock * al.speed + al.phase) * al.amp;
    }

    // Asian paper lantern gentle sway
    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      l.pivot.rotation.z = Math.sin(clock * 1.1 + l.phase) * 0.035;
      l.pivot.rotation.x = Math.cos(clock * 0.85 + l.phase) * 0.025;
      l.pivot.updateMatrixWorld(true);
    }

    // Rising steam wisps
    if (ambientSteam.length) updateSteamList(ambientSteam);
    if (dishSteam.length) updateSteamList(dishSteam);
  }

  return {
    enter,
    exit,
    placeOrderedDishes,
    markDishesEaten,
    constrainPlayer,
    update,
    get isInside() {
      return activeGroup !== null;
    },
    get activeRestaurant() {
      return activeRestaurant;
    },
    get activeStyle() {
      return activeStyle;
    },
    dispose() {
      exit();
    }
  };
}

export { createRestaurantInterior, INTERIOR_ANCHOR };
