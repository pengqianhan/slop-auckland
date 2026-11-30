import * as THREE from 'three/webgpu';

// Procedural 3D dish models for Slop Auckland's enterable restaurants (Three.js WebGPU).
// Every dish group sits cleanly at local y = 0 and spans roughly 0.22–0.38 m so up to four dishes fit
// naturally on a restaurant dining table.

function stdMat(color, roughness = 0.65, metalness = 0.02, extra = null) {
  return new THREE.MeshStandardNodeMaterial({ color, roughness, metalness, ...(extra || {}) });
}

function addPart(group, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  group.add(m);
  return m;
}

// Reusable ceramic plate base (sits at y = 0, top surface around y = 0.018)
function addCeramicPlate(group, radius = 0.145, color = 0xf4f1ea, rimColor = null) {
  const mat = stdMat(color, 0.28, 0.04);
  addPart(group, new THREE.CylinderGeometry(radius, radius * 0.78, 0.016, 22), mat, 0, 0.008, 0);
  const rimMat = rimColor ? stdMat(rimColor, 0.3, 0.05) : mat;
  addPart(group, new THREE.TorusGeometry(radius * 0.96, 0.008, 8, 24), rimMat, 0, 0.016, 0, Math.PI / 2);
  return 0.017;
}

// Fast-food tray base (sits at y = 0, surface at y = 0.012)
function addFoodTray(group, w = 0.32, d = 0.24, color = 0xc82820) {
  const trayMat = stdMat(color, 0.55, 0.04);
  addPart(group, new THREE.BoxGeometry(w, 0.01, d), trayMat, 0, 0.005, 0);
  const rimH = 0.014;
  addPart(group, new THREE.BoxGeometry(w, rimH, 0.012), trayMat, 0, rimH * 0.5, d * 0.5 - 0.006);
  addPart(group, new THREE.BoxGeometry(w, rimH, 0.012), trayMat, 0, rimH * 0.5, -d * 0.5 + 0.006);
  addPart(group, new THREE.BoxGeometry(0.012, rimH, d), trayMat, w * 0.5 - 0.006, rimH * 0.5, 0);
  addPart(group, new THREE.BoxGeometry(0.012, rimH, d), trayMat, -w * 0.5 + 0.006, rimH * 0.5, 0);
  const paperMat = stdMat(0xf7f2e4, 0.9, 0);
  addPart(group, new THREE.BoxGeometry(w - 0.032, 0.002, d - 0.032), paperMat, 0, 0.011, 0);
  return 0.012;
}

function buildBurger() {
  const g = new THREE.Group();
  const base = addCeramicPlate(g, 0.135, 0xf2eee6);

  const bunMat = stdMat(0xd49244, 0.72, 0);
  const bunBottomMat = stdMat(0xc58237, 0.78, 0);
  const pattyMat = stdMat(0x4b2616, 0.85, 0.02);
  const cheeseMat = stdMat(0xf4b626, 0.42, 0.02);
  const lettuceMat = stdMat(0x4ba832, 0.72, 0);
  const tomatoMat = stdMat(0xd63224, 0.38, 0.02);
  const seedMat = stdMat(0xf7ecd2, 0.65, 0);

  // Bottom bun
  addPart(g, new THREE.CylinderGeometry(0.072, 0.068, 0.022, 18), bunBottomMat, 0, base + 0.011, 0);
  // Crisp lettuce ruffle
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addPart(g, new THREE.SphereGeometry(0.034, 8, 6).scale(1.2, 0.25, 1.0), lettuceMat, Math.cos(a) * 0.048, base + 0.026, Math.sin(a) * 0.048, 0, a);
  }
  // Juicy seared beef patty
  addPart(g, new THREE.CylinderGeometry(0.074, 0.075, 0.024, 18), pattyMat, 0, base + 0.04, 0);
  // Melted cheddar slice (rotated square overhanging slightly)
  addPart(g, new THREE.BoxGeometry(0.118, 0.006, 0.118), cheeseMat, 0, base + 0.055, 0, 0, 0.42, 0);
  // Tomato slices
  addPart(g, new THREE.CylinderGeometry(0.045, 0.045, 0.008, 14), tomatoMat, -0.02, base + 0.062, 0.015);
  addPart(g, new THREE.CylinderGeometry(0.042, 0.042, 0.008, 14), tomatoMat, 0.022, base + 0.063, -0.012);
  // Domed top bun
  const topBun = new THREE.SphereGeometry(0.074, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54);
  topBun.scale(1, 0.66, 1);
  addPart(g, topBun, bunMat, 0, base + 0.065, 0);
  // Sesame seeds
  for (let i = 0; i < 12; i++) {
    const ring = i < 4 ? 0.024 : 0.048;
    const a = i * 2.39996;
    const yOff = i < 4 ? 0.045 : 0.034;
    addPart(g, new THREE.SphereGeometry(0.0045, 6, 4).scale(1.5, 0.5, 0.8), seedMat, Math.cos(a) * ring, base + 0.066 + yOff, Math.sin(a) * ring, 0, -a);
  }
  return g;
}

function buildFries() {
  const g = new THREE.Group();
  const cartonMat = stdMat(0xd6241c, 0.58, 0.02);
  const accentMat = stdMat(0xf7c325, 0.45, 0.05);
  const fryMat = stdMat(0xf0bd3e, 0.72, 0);
  const fryCrispMat = stdMat(0xd99e28, 0.76, 0);

  // Tapered fries box
  addPart(g, new THREE.CylinderGeometry(0.062, 0.046, 0.115, 4).rotateY(Math.PI / 4).scale(1.15, 1, 0.72), cartonMat, 0, 0.0575, 0);
  // Golden front arch stripe
  addPart(g, new THREE.BoxGeometry(0.068, 0.014, 0.006), accentMat, 0, 0.058, 0.042);

  // Golden fries sticking out at varied heights & tilts
  for (let i = 0; i < 16; i++) {
    const col = (i % 5) - 2;
    const row = Math.floor(i / 5) - 1;
    const h = 0.08 + ((i * 37) % 10) * 0.007;
    const x = col * 0.018 + ((i % 3) - 1) * 0.004;
    const z = row * 0.015 + (((i * 7) % 3) - 1) * 0.004;
    const rx = (((i * 13) % 7) - 3) * 0.06;
    const rz = -col * 0.07 + (((i * 11) % 5) - 2) * 0.03;
    addPart(g, new THREE.BoxGeometry(0.011, h, 0.011), i % 3 === 0 ? fryCrispMat : fryMat, x, 0.095 + h * 0.35, z, rx, (i * 0.5) % 1, rz);
  }

  // Little ketchup dip tub beside the carton
  const tubMat = stdMat(0xf2f0eb, 0.5, 0);
  const ketchupMat = stdMat(0xb81d13, 0.25, 0.04);
  addPart(g, new THREE.CylinderGeometry(0.026, 0.02, 0.024, 14), tubMat, 0.092, 0.012, 0.025);
  addPart(g, new THREE.CylinderGeometry(0.023, 0.023, 0.004, 14), ketchupMat, 0.092, 0.023, 0.025);
  return g;
}

function buildDrink() {
  const g = new THREE.Group();
  const cupMat = stdMat(0xe8eef5, 0.42, 0.04);
  const stripeMat = stdMat(0xd6241c, 0.45, 0.04);
  const lidMat = stdMat(0xf4f6f8, 0.32, 0.02, { transparent: true, opacity: 0.88 });
  const strawMat = stdMat(0xf02e2e, 0.35, 0.02);

  // Tapered soda cup
  addPart(g, new THREE.CylinderGeometry(0.052, 0.038, 0.165, 20), cupMat, 0, 0.0825, 0);
  // Decorative middle band
  addPart(g, new THREE.CylinderGeometry(0.049, 0.045, 0.045, 20), stripeMat, 0, 0.095, 0);
  // Lid rim & flat top
  addPart(g, new THREE.CylinderGeometry(0.055, 0.054, 0.014, 20), lidMat, 0, 0.17, 0);
  // Angled straw
  addPart(g, new THREE.CylinderGeometry(0.0045, 0.0045, 0.105, 8), strawMat, 0.01, 0.21, 0, 0, 0, -0.18);
  return g;
}

function buildCoffee() {
  const g = new THREE.Group();
  const ceramicMat = stdMat(0xf5f2eb, 0.22, 0.04);
  const cremaMat = stdMat(0x8a5228, 0.35, 0.02);
  const foamMat = stdMat(0xf7eee0, 0.55, 0);
  const biscottiMat = stdMat(0xc48b48, 0.82, 0);

  // Saucer
  addPart(g, new THREE.CylinderGeometry(0.088, 0.062, 0.012, 22), ceramicMat, 0, 0.006, 0);
  addPart(g, new THREE.TorusGeometry(0.086, 0.005, 8, 22), ceramicMat, 0, 0.012, 0, Math.PI / 2);

  // Mug body (NZ flat white cup)
  addPart(g, new THREE.CylinderGeometry(0.048, 0.038, 0.082, 20), ceramicMat, 0, 0.051, 0);
  // Mug handle
  addPart(g, new THREE.TorusGeometry(0.024, 0.0065, 8, 16, Math.PI * 1.2), ceramicMat, 0.046, 0.054, 0, 0, 0, -Math.PI * 0.6);
  // Espresso crema & latte art rosette
  addPart(g, new THREE.CylinderGeometry(0.043, 0.043, 0.004, 20), cremaMat, 0, 0.089, 0);
  addPart(g, new THREE.CircleGeometry(0.018, 14), foamMat, 0, 0.092, 0, -Math.PI / 2);
  addPart(g, new THREE.CircleGeometry(0.01, 12), foamMat, 0, 0.0925, 0.014, -Math.PI / 2);
  // Small biscotti resting on the saucer edge
  addPart(g, new THREE.BoxGeometry(0.052, 0.012, 0.018), biscottiMat, -0.052, 0.018, 0.038, 0, 0.55, 0.08);
  return g;
}

function buildPastry() {
  const g = new THREE.Group();
  const base = addCeramicPlate(g, 0.12, 0xf7f4ee, 0xd8c9a8);

  const crustMat = stdMat(0xd48e3c, 0.65, 0);
  const darkCrustMat = stdMat(0xb56d24, 0.6, 0);
  const glazeMat = stdMat(0xfff5e6, 0.35, 0.02);
  const berryMat = stdMat(0xa81c36, 0.3, 0.04);

  // Curved golden croissant built from tapered overlapping segments
  const segs = [
    [-0.062, 0.018, 0.025, 0.018, 0.016, 0.5],
    [-0.036, 0.028, 0.006, 0.027, 0.024, 0.28],
    [0.0, 0.033, -0.004, 0.034, 0.029, 0],
    [0.036, 0.028, 0.006, 0.027, 0.024, -0.28],
    [0.062, 0.018, 0.025, 0.018, 0.016, -0.5]
  ];
  for (let i = 0; i < segs.length; i++) {
    const [x, y, z, rx, ry, rotY] = segs[i];
    addPart(g, new THREE.SphereGeometry(1, 12, 8).scale(rx, ry, rx * 0.85), i % 2 === 0 ? crustMat : darkCrustMat, x, base + y, z - 0.018, 0, rotY);
  }

  // Mini berry danish beside the croissant
  addPart(g, new THREE.CylinderGeometry(0.034, 0.038, 0.024, 14), crustMat, 0.022, base + 0.012, 0.048);
  addPart(g, new THREE.CylinderGeometry(0.022, 0.022, 0.006, 14), glazeMat, 0.022, base + 0.025, 0.048);
  addPart(g, new THREE.SphereGeometry(0.012, 10, 8).scale(1, 0.65, 1), berryMat, 0.022, base + 0.03, 0.048);
  return g;
}

function buildRamen() {
  const g = new THREE.Group();
  const bowlMat = stdMat(0x1f2024, 0.3, 0.08);
  const bowlRimMat = stdMat(0xb83024, 0.35, 0.06);
  const brothMat = stdMat(0xd6963a, 0.18, 0.04);
  const noodleMat = stdMat(0xf0d67e, 0.7, 0);
  const chashuMat = stdMat(0x9a543e, 0.65, 0.02);
  const chashuFatMat = stdMat(0xe8c7a8, 0.55, 0);
  const eggWhiteMat = stdMat(0xf8f6f0, 0.35, 0);
  const yolkMat = stdMat(0xf28c18, 0.25, 0.02);
  const noriMat = stdMat(0x18261a, 0.85, 0);
  const onionMat = stdMat(0x4ea832, 0.6, 0);
  const stickMat = stdMat(0xc4955a, 0.65, 0);

  // Bowl foot & flared body
  addPart(g, new THREE.CylinderGeometry(0.056, 0.052, 0.016, 20), bowlMat, 0, 0.008, 0);
  addPart(g, new THREE.CylinderGeometry(0.118, 0.06, 0.088, 24), bowlMat, 0, 0.058, 0);
  addPart(g, new THREE.TorusGeometry(0.116, 0.007, 8, 24), bowlRimMat, 0, 0.102, 0, Math.PI / 2);

  // Rich broth surface
  addPart(g, new THREE.CylinderGeometry(0.108, 0.108, 0.006, 22), brothMat, 0, 0.088, 0);
  // Noodle mound peeking out of broth
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addPart(g, new THREE.TorusGeometry(0.036, 0.007, 6, 12, Math.PI * 1.4), noodleMat, Math.cos(a) * 0.022, 0.092, Math.sin(a) * 0.022, Math.PI / 2 + 0.12, 0, a);
  }
  // Chashu pork slice
  addPart(g, new THREE.CylinderGeometry(0.034, 0.034, 0.008, 14), chashuMat, -0.042, 0.096, 0.028, 0.12, 0, -0.1);
  addPart(g, new THREE.TorusGeometry(0.028, 0.004, 6, 14), chashuFatMat, -0.042, 0.1, 0.028, Math.PI / 2 + 0.12, 0, -0.1);
  // Half ajitama egg
  addPart(g, new THREE.SphereGeometry(0.026, 12, 8).scale(1.15, 0.45, 0.85), eggWhiteMat, 0.045, 0.096, 0.026);
  addPart(g, new THREE.SphereGeometry(0.015, 10, 8).scale(1, 0.5, 1), yolkMat, 0.045, 0.104, 0.026);
  // Nori seaweed sheets tucked into back rim
  addPart(g, new THREE.BoxGeometry(0.048, 0.056, 0.003), noriMat, -0.018, 0.118, -0.072, -0.35, 0.18, 0);
  addPart(g, new THREE.BoxGeometry(0.044, 0.052, 0.003), noriMat, 0.024, 0.115, -0.074, -0.38, -0.14, 0);
  // Chopped spring onions
  for (let i = 0; i < 8; i++) {
    const a = i * 1.9;
    const r = 0.012 + (i % 3) * 0.014;
    addPart(g, new THREE.TorusGeometry(0.006, 0.0022, 6, 8), onionMat, Math.cos(a) * r, 0.098, Math.sin(a) * r - 0.01, Math.PI / 2);
  }
  // Wooden chopsticks resting across rim
  addPart(g, new THREE.CylinderGeometry(0.003, 0.0045, 0.25, 6), stickMat, 0.005, 0.112, 0.068, 0, 0.16, Math.PI / 2);
  addPart(g, new THREE.CylinderGeometry(0.003, 0.0045, 0.25, 6), stickMat, 0.005, 0.112, 0.084, 0, 0.1, Math.PI / 2);
  return g;
}

function buildSushi() {
  const g = new THREE.Group();
  const boardMat = stdMat(0x523722, 0.65, 0.02);
  const riceMat = stdMat(0xf7f6f0, 0.78, 0);
  const salmonMat = stdMat(0xf07846, 0.35, 0.02);
  const tunaMat = stdMat(0xc42828, 0.32, 0.02);
  const tamagoMat = stdMat(0xf2c946, 0.55, 0);
  const avoMat = stdMat(0x6db83e, 0.5, 0);
  const noriMat = stdMat(0x162218, 0.85, 0);
  const wasabiMat = stdMat(0x78b836, 0.75, 0);
  const gingerMat = stdMat(0xf0a6a8, 0.55, 0);
  const soyDishMat = stdMat(0x1c1d22, 0.28, 0.06);
  const soyMat = stdMat(0x1a0c06, 0.12, 0.05);

  // Wooden geta sushi board with 2 feet
  addPart(g, new THREE.BoxGeometry(0.28, 0.014, 0.165), boardMat, 0, 0.022, 0);
  addPart(g, new THREE.BoxGeometry(0.024, 0.015, 0.14), boardMat, -0.095, 0.0075, 0);
  addPart(g, new THREE.BoxGeometry(0.024, 0.015, 0.14), boardMat, 0.095, 0.0075, 0);

  // 4 nigiri pieces (salmon, tuna, tamago, salmon)
  const toppings = [salmonMat, tunaMat, tamagoMat, salmonMat];
  for (let i = 0; i < 4; i++) {
    const x = -0.09 + i * 0.056;
    const z = -0.028;
    addPart(g, new THREE.BoxGeometry(0.036, 0.018, 0.052), riceMat, x, 0.038, z);
    addPart(g, new THREE.BoxGeometry(0.038, 0.009, 0.06), toppings[i], x, 0.051, z);
    if (i === 2) {
      addPart(g, new THREE.BoxGeometry(0.04, 0.029, 0.014), noriMat, x, 0.044, z);
    }
  }
  // 2 maki rolls
  for (let i = 0; i < 2; i++) {
    const x = -0.075 + i * 0.052;
    const z = 0.042;
    addPart(g, new THREE.CylinderGeometry(0.021, 0.021, 0.026, 14), noriMat, x, 0.042, z);
    addPart(g, new THREE.CylinderGeometry(0.018, 0.018, 0.027, 14), riceMat, x, 0.0425, z);
    addPart(g, new THREE.CylinderGeometry(0.008, 0.008, 0.028, 10), i === 0 ? salmonMat : avoMat, x, 0.043, z);
  }
  // Wasabi & ginger dollops
  addPart(g, new THREE.SphereGeometry(0.011, 8, 6).scale(1, 0.7, 1), wasabiMat, 0.035, 0.036, 0.042);
  addPart(g, new THREE.SphereGeometry(0.014, 8, 6).scale(1.2, 0.45, 0.9), gingerMat, 0.075, 0.034, 0.042);

  // Small soy sauce dish beside the board
  addPart(g, new THREE.CylinderGeometry(0.032, 0.024, 0.014, 14), soyDishMat, 0.14, 0.007, 0.045);
  addPart(g, new THREE.CylinderGeometry(0.027, 0.027, 0.003, 14), soyMat, 0.14, 0.014, 0.045);
  return g;
}

function buildPizza() {
  const g = new THREE.Group();
  const boardMat = stdMat(0xa67848, 0.72, 0);
  const crustMat = stdMat(0xd69a4c, 0.78, 0);
  const sauceMat = stdMat(0xb8261a, 0.55, 0);
  const cheeseMat = stdMat(0xf5d46e, 0.45, 0);
  const pepMat = stdMat(0x9e1f18, 0.48, 0.02);
  const basilMat = stdMat(0x2f8528, 0.65, 0);

  // Wooden pizza paddle/board
  addPart(g, new THREE.CylinderGeometry(0.165, 0.165, 0.012, 24), boardMat, 0, 0.006, 0);
  addPart(g, new THREE.BoxGeometry(0.042, 0.012, 0.085), boardMat, 0, 0.006, 0.18);

  // Pizza base, sauce, melted cheese & puffy crust rim
  addPart(g, new THREE.CylinderGeometry(0.148, 0.15, 0.01, 24), crustMat, 0, 0.017, 0);
  addPart(g, new THREE.TorusGeometry(0.142, 0.013, 8, 24), crustMat, 0, 0.024, 0, Math.PI / 2);
  addPart(g, new THREE.CylinderGeometry(0.132, 0.132, 0.004, 24), sauceMat, 0, 0.023, 0);
  addPart(g, new THREE.CylinderGeometry(0.126, 0.126, 0.004, 24), cheeseMat, 0, 0.026, 0);

  // Pepperoni discs
  const peps = [
    [0, 0],
    [0.068, 0.018],
    [-0.065, 0.028],
    [0.022, -0.072],
    [-0.052, -0.058],
    [0.058, -0.052],
    [-0.015, 0.075],
    [0.078, 0.072]
  ];
  for (const [px, pz] of peps) {
    if (Math.hypot(px, pz) > 0.115) continue;
    addPart(g, new THREE.CylinderGeometry(0.022, 0.022, 0.004, 12), pepMat, px, 0.0295, pz);
  }
  // Fresh basil leaves
  for (let i = 0; i < 4; i++) {
    const a = i * 1.55 + 0.4;
    addPart(g, new THREE.SphereGeometry(0.013, 6, 4).scale(1.4, 0.2, 0.7), basilMat, Math.cos(a) * 0.048, 0.031, Math.sin(a) * 0.048, 0, a);
  }
  return g;
}

function buildPlate() {
  const g = new THREE.Group();
  const base = addCeramicPlate(g, 0.155, 0xf7f5f0, 0xd4c9b8);

  const steakMat = stdMat(0x5c2e1c, 0.65, 0.04);
  const searMat = stdMat(0x2a120a, 0.8, 0);
  const mashMat = stdMat(0xf4e3b2, 0.72, 0);
  const greenMat = stdMat(0x3a8c32, 0.68, 0);
  const jusMat = stdMat(0x3a180d, 0.18, 0.05);

  // Seared bistro steak / main protein
  addPart(g, new THREE.SphereGeometry(0.062, 14, 10).scale(1.35, 0.34, 0.92), steakMat, -0.022, base + 0.02, 0.022, 0, 0.25);
  // Grill sear marks
  for (let i = -1; i <= 1; i++) {
    addPart(g, new THREE.BoxGeometry(0.075, 0.003, 0.007), searMat, -0.022, base + 0.04, 0.022 + i * 0.022, 0, 0.65);
  }
  // Glossy jus sauce pool
  addPart(g, new THREE.CylinderGeometry(0.052, 0.055, 0.003, 14), jusMat, -0.025, base + 0.003, 0.028);

  // Creamy mash / kumara mound
  addPart(g, new THREE.SphereGeometry(0.044, 12, 8).scale(1.1, 0.68, 1.05), mashMat, 0.064, base + 0.024, -0.015);
  // Roasted broccoli / seasonal greens
  const greens = [
    [-0.04, -0.065],
    [0.002, -0.072],
    [0.036, -0.064]
  ];
  for (const [gx, gz] of greens) {
    addPart(g, new THREE.SphereGeometry(0.02, 8, 6).scale(1.1, 0.8, 1), greenMat, gx, base + 0.018, gz);
  }
  return g;
}

function buildDumplings() {
  const g = new THREE.Group();
  const bambooMat = stdMat(0xcfa56b, 0.78, 0);
  const bambooRimMat = stdMat(0xb6884c, 0.76, 0);
  const linerMat = stdMat(0xf4ecd6, 0.9, 0);
  const doughMat = stdMat(0xf2e4c4, 0.68, 0);
  const searMat = stdMat(0xc48238, 0.72, 0);
  const soyDishMat = stdMat(0x222024, 0.28, 0.05);
  const soyMat = stdMat(0x1f0d06, 0.14, 0.04);

  // Round bamboo steamer basket
  addPart(g, new THREE.CylinderGeometry(0.112, 0.112, 0.052, 24), bambooMat, 0, 0.026, 0);
  addPart(g, new THREE.TorusGeometry(0.111, 0.008, 8, 24), bambooRimMat, 0, 0.052, 0, Math.PI / 2);
  // Parchment liner inside
  addPart(g, new THREE.CylinderGeometry(0.102, 0.102, 0.004, 20), linerMat, 0, 0.044, 0);

  // 5 pleated dumplings arranged in a ring + 1 center
  const spots = [
    [0, 0],
    [0.052, 0],
    [-0.052, 0.015],
    [0.015, 0.054],
    [-0.028, -0.048],
    [0.038, -0.042]
  ];
  for (let i = 0; i < spots.length; i++) {
    const [dx, dz] = spots[i];
    const rot = i * 1.1;
    addPart(g, new THREE.SphereGeometry(0.024, 10, 8).scale(1.15, 0.78, 0.85), doughMat, dx, 0.058, dz, 0, rot);
    addPart(g, new THREE.SphereGeometry(0.012, 8, 6).scale(1.2, 0.45, 0.4), searMat, dx, 0.074, dz, 0, rot);
  }

  // Dipping sauce dish beside steamer
  addPart(g, new THREE.CylinderGeometry(0.03, 0.024, 0.016, 14), soyDishMat, 0.142, 0.008, 0.042);
  addPart(g, new THREE.CylinderGeometry(0.025, 0.025, 0.003, 14), soyMat, 0.142, 0.016, 0.042);
  return g;
}

function buildBoba() {
  const g = new THREE.Group();
  const cupMat = stdMat(0xf5f8fa, 0.22, 0.04, { transparent: true, opacity: 0.42 });
  const teaMat = stdMat(0xd4a472, 0.35, 0.02);
  const pearlMat = stdMat(0x1a1210, 0.22, 0.06);
  const sealMat = stdMat(0xf7e6c4, 0.4, 0);
  const strawMat = stdMat(0x22262e, 0.35, 0.04);

  // Milk tea liquid
  addPart(g, new THREE.CylinderGeometry(0.046, 0.035, 0.155, 20), teaMat, 0, 0.082, 0);
  // Tapioca pearls clustered at the bottom
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.028 : 0.018;
    const y = 0.015 + (i % 3) * 0.011;
    addPart(g, new THREE.SphereGeometry(0.0075, 8, 6), pearlMat, Math.cos(a) * r, y, Math.sin(a) * r);
  }
  // Translucent outer cup
  addPart(g, new THREE.CylinderGeometry(0.05, 0.038, 0.172, 20), cupMat, 0, 0.086, 0);
  // Sealed flat top rim
  addPart(g, new THREE.CylinderGeometry(0.052, 0.052, 0.008, 20), sealMat, 0, 0.174, 0);
  // Wide chunky boba straw
  addPart(g, new THREE.CylinderGeometry(0.0085, 0.0085, 0.12, 10), strawMat, 0.008, 0.215, 0, 0, 0, -0.16);
  return g;
}

function buildIceCream() {
  const g = new THREE.Group();
  const glassMat = stdMat(0xdcebf7, 0.18, 0.08, { transparent: true, opacity: 0.65 });
  const coneMat = stdMat(0xcf9448, 0.78, 0);
  const hokeyMat = stdMat(0xf2ca68, 0.58, 0);
  const berryMat = stdMat(0xe87a96, 0.58, 0);
  const chocMat = stdMat(0x4a2614, 0.35, 0.02);
  const waferMat = stdMat(0xd9a864, 0.72, 0);

  // Sundae glass dish so it sits stably on the table at y = 0
  addPart(g, new THREE.CylinderGeometry(0.044, 0.048, 0.012, 18), glassMat, 0, 0.006, 0);
  addPart(g, new THREE.CylinderGeometry(0.016, 0.018, 0.038, 14), glassMat, 0, 0.03, 0);
  addPart(g, new THREE.CylinderGeometry(0.068, 0.024, 0.056, 18), glassMat, 0, 0.076, 0);

  // Waffle cone rim & scoops (hokey pokey + berry + chocolate drizzle)
  addPart(g, new THREE.CylinderGeometry(0.056, 0.02, 0.048, 16), coneMat, 0, 0.082, 0);
  addPart(g, new THREE.SphereGeometry(0.044, 14, 12), hokeyMat, -0.016, 0.118, 0.008);
  addPart(g, new THREE.SphereGeometry(0.04, 14, 12), berryMat, 0.022, 0.122, -0.01);
  addPart(g, new THREE.SphereGeometry(0.028, 12, 10), chocMat, 0.002, 0.155, 0.0);
  // Wafer stick tucked in at an angle
  addPart(g, new THREE.CylinderGeometry(0.0055, 0.0055, 0.09, 8), waferMat, 0.038, 0.165, 0.018, 0.15, 0, -0.45);
  return g;
}

function buildBeer() {
  const g = new THREE.Group();
  const coasterMat = stdMat(0xe8dec6, 0.88, 0);
  const glassMat = stdMat(0xeef6fc, 0.14, 0.08, { transparent: true, opacity: 0.42 });
  const beerMat = stdMat(0xd88818, 0.18, 0.04, { transparent: true, opacity: 0.86 });
  const foamMat = stdMat(0xfaf6ec, 0.72, 0);

  // Pub cardboard coaster
  addPart(g, new THREE.CylinderGeometry(0.058, 0.058, 0.005, 18), coasterMat, 0, 0.0025, 0);
  // Amber pint liquid
  addPart(g, new THREE.CylinderGeometry(0.044, 0.032, 0.142, 20), beerMat, 0, 0.082, 0);
  // Creamy white foam head
  addPart(g, new THREE.CylinderGeometry(0.046, 0.044, 0.028, 20), foamMat, 0, 0.165, 0);
  // Outer pint glass
  addPart(g, new THREE.CylinderGeometry(0.048, 0.035, 0.18, 20), glassMat, 0, 0.095, 0);
  return g;
}

function buildFishChips() {
  const g = new THREE.Group();
  const paperMat = stdMat(0xf0ead8, 0.9, 0);
  const batterMat = stdMat(0xd48e2e, 0.74, 0);
  const chipMat = stdMat(0xebbc42, 0.74, 0);
  const lemonMat = stdMat(0xf5dc2e, 0.45, 0);
  const tartarMat = stdMat(0xf5f2e4, 0.55, 0);
  const tubMat = stdMat(0xeceae2, 0.45, 0);

  // Classic Kiwi open butcher's paper wrap
  addPart(g, new THREE.BoxGeometry(0.28, 0.008, 0.22), paperMat, 0, 0.004, 0);
  addPart(g, new THREE.BoxGeometry(0.26, 0.018, 0.012), paperMat, 0, 0.012, -0.104, 0.35);
  addPart(g, new THREE.BoxGeometry(0.26, 0.018, 0.012), paperMat, 0, 0.012, 0.104, -0.35);

  // Crispy golden battered fish fillet
  addPart(g, new THREE.SphereGeometry(0.048, 12, 8).scale(2.1, 0.46, 0.85), batterMat, -0.018, 0.028, -0.025, 0, 0.18);
  // Pile of thick-cut Kiwi chips
  for (let i = 0; i < 14; i++) {
    const x = -0.065 + (i % 5) * 0.032 + ((i * 7) % 3 - 1) * 0.008;
    const z = 0.028 + Math.floor(i / 5) * 0.022;
    const y = 0.016 + (i % 3) * 0.01;
    addPart(g, new THREE.BoxGeometry(0.062, 0.013, 0.015), chipMat, x, y, z, (i % 3) * 0.12, i * 0.65, ((i % 4) - 1.5) * 0.12);
  }
  // Lemon wedge
  addPart(g, new THREE.CylinderGeometry(0.026, 0.026, 0.014, 10, 1, false, 0, Math.PI), lemonMat, 0.095, 0.02, -0.045, Math.PI / 2, 0.4, 0);
  // Tartar sauce tub
  addPart(g, new THREE.CylinderGeometry(0.026, 0.021, 0.022, 14), tubMat, 0.095, 0.019, 0.045);
  addPart(g, new THREE.CylinderGeometry(0.023, 0.023, 0.004, 14), tartarMat, 0.095, 0.03, 0.045);
  return g;
}

const DISH_BUILDERS = {
  burger: buildBurger,
  fries: buildFries,
  drink: buildDrink,
  coffee: buildCoffee,
  pastry: buildPastry,
  ramen: buildRamen,
  sushi: buildSushi,
  pizza: buildPizza,
  plate: buildPlate,
  dumplings: buildDumplings,
  boba: buildBoba,
  icecream: buildIceCream,
  beer: buildBeer,
  fishchips: buildFishChips
};

/**
 * Create a procedural 3D dish mesh group sitting cleanly at local y = 0.
 * Supports all 14 dish types: 'burger', 'fries', 'drink', 'coffee', 'pastry', 'ramen',
 * 'sushi', 'pizza', 'plate', 'dumplings', 'boba', 'icecream', 'beer', 'fishchips'.
 */
function createDishMesh(dishModel) {
  const key = typeof dishModel === 'string' ? dishModel.toLowerCase() : 'plate';
  const builder = DISH_BUILDERS[key] || DISH_BUILDERS.plate;
  const group = builder();
  group.name = `Dish_${key}`;
  group.userData.dishModel = key;
  return group;
}

/**
 * Create a clean empty plate, wrapper, bowl, or glass representing a finished dish.
 */
function createEmptyPlateMesh(dishModel) {
  const key = typeof dishModel === 'string' ? dishModel.toLowerCase() : 'plate';
  const g = new THREE.Group();
  g.name = `EmptyDish_${key}`;
  g.userData.dishModel = key;
  g.userData.empty = true;

  if (key === 'burger' || key === 'fishchips') {
    const base = key === 'burger' ? addCeramicPlate(g, 0.135, 0xf2eee6) : 0.002;
    const paperMat = stdMat(0xf0ead8, 0.9, 0);
    const crumbMat = stdMat(0xc48b44, 0.85, 0);
    // Folded/crumpled paper wrapper
    addPart(g, new THREE.BoxGeometry(0.14, 0.012, 0.11), paperMat, 0, base + 0.006, 0, 0.05, 0.35, -0.06);
    addPart(g, new THREE.BoxGeometry(0.08, 0.018, 0.07), paperMat, 0.015, base + 0.015, -0.01, -0.18, 0.9, 0.12);
    for (let i = 0; i < 4; i++) {
      addPart(g, new THREE.SphereGeometry(0.004, 5, 4), crumbMat, -0.05 + i * 0.03, base + 0.004, 0.04 - (i % 2) * 0.02);
    }
    return g;
  }

  if (key === 'fries') {
    const cartonMat = stdMat(0xd6241c, 0.58, 0.02);
    const accentMat = stdMat(0xf7c325, 0.45, 0.05);
    addPart(g, new THREE.CylinderGeometry(0.058, 0.044, 0.11, 4).rotateY(Math.PI / 4).scale(1.1, 1, 0.7), cartonMat, 0, 0.036, 0, Math.PI / 2 - 0.1, 0.4, 0.15);
    addPart(g, new THREE.BoxGeometry(0.06, 0.006, 0.012), accentMat, 0, 0.065, 0.01, 0, 0.4, 0);
    return g;
  }

  if (key === 'drink' || key === 'boba') {
    const cupMat = stdMat(0xf0f4f8, 0.25, 0.04, { transparent: true, opacity: 0.45 });
    const lidMat = stdMat(0xf4f6f8, 0.35, 0.02, { transparent: true, opacity: 0.85 });
    const strawMat = stdMat(key === 'boba' ? 0x22262e : 0xf02e2e, 0.35, 0.02);
    addPart(g, new THREE.CylinderGeometry(0.05, 0.037, 0.165, 18), cupMat, 0, 0.0825, 0);
    addPart(g, new THREE.CylinderGeometry(0.053, 0.052, 0.01, 18), lidMat, 0, 0.168, 0);
    addPart(g, new THREE.CylinderGeometry(key === 'boba' ? 0.008 : 0.0045, key === 'boba' ? 0.008 : 0.0045, 0.11, 8), strawMat, 0.01, 0.21, 0, 0, 0, -0.2);
    return g;
  }

  if (key === 'coffee') {
    const ceramicMat = stdMat(0xf5f2eb, 0.22, 0.04);
    const stainMat = stdMat(0x7c4a26, 0.65, 0);
    addPart(g, new THREE.CylinderGeometry(0.088, 0.062, 0.012, 20), ceramicMat, 0, 0.006, 0);
    addPart(g, new THREE.CylinderGeometry(0.048, 0.038, 0.082, 18), ceramicMat, 0, 0.051, 0);
    addPart(g, new THREE.TorusGeometry(0.024, 0.006, 8, 14, Math.PI * 1.2), ceramicMat, 0.046, 0.054, 0, 0, 0, -Math.PI * 0.6);
    addPart(g, new THREE.TorusGeometry(0.034, 0.003, 6, 16), stainMat, 0, 0.082, 0, Math.PI / 2);
    return g;
  }

  if (key === 'beer') {
    const coasterMat = stdMat(0xe8dec6, 0.88, 0);
    const glassMat = stdMat(0xeef6fc, 0.16, 0.08, { transparent: true, opacity: 0.42 });
    const foamMat = stdMat(0xfaf6ec, 0.72, 0, { transparent: true, opacity: 0.55 });
    addPart(g, new THREE.CylinderGeometry(0.058, 0.058, 0.005, 16), coasterMat, 0, 0.0025, 0);
    addPart(g, new THREE.CylinderGeometry(0.048, 0.035, 0.18, 18), glassMat, 0, 0.095, 0);
    addPart(g, new THREE.TorusGeometry(0.038, 0.004, 6, 16), foamMat, 0, 0.028, 0, Math.PI / 2);
    return g;
  }

  if (key === 'ramen') {
    const bowlMat = stdMat(0x1f2024, 0.3, 0.08);
    const bowlRimMat = stdMat(0xb83024, 0.35, 0.06);
    const stickMat = stdMat(0xc4955a, 0.65, 0);
    addPart(g, new THREE.CylinderGeometry(0.056, 0.052, 0.016, 18), bowlMat, 0, 0.008, 0);
    addPart(g, new THREE.CylinderGeometry(0.118, 0.06, 0.088, 22), bowlMat, 0, 0.058, 0);
    addPart(g, new THREE.TorusGeometry(0.116, 0.007, 8, 22), bowlRimMat, 0, 0.102, 0, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.003, 0.0045, 0.25, 6), stickMat, 0, 0.111, 0.01, 0, 0.12, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.003, 0.0045, 0.25, 6), stickMat, 0, 0.111, -0.01, 0, 0.08, Math.PI / 2);
    return g;
  }

  if (key === 'sushi') {
    const boardMat = stdMat(0x523722, 0.65, 0.02);
    const soyDishMat = stdMat(0x1c1d22, 0.28, 0.06);
    addPart(g, new THREE.BoxGeometry(0.28, 0.014, 0.165), boardMat, 0, 0.022, 0);
    addPart(g, new THREE.BoxGeometry(0.024, 0.015, 0.14), boardMat, -0.095, 0.0075, 0);
    addPart(g, new THREE.BoxGeometry(0.024, 0.015, 0.14), boardMat, 0.095, 0.0075, 0);
    addPart(g, new THREE.CylinderGeometry(0.032, 0.024, 0.014, 14), soyDishMat, 0.14, 0.007, 0.045);
    return g;
  }

  if (key === 'dumplings') {
    const bambooMat = stdMat(0xcfa56b, 0.78, 0);
    const bambooRimMat = stdMat(0xb6884c, 0.76, 0);
    const linerMat = stdMat(0xf4ecd6, 0.9, 0);
    addPart(g, new THREE.CylinderGeometry(0.112, 0.112, 0.052, 22), bambooMat, 0, 0.026, 0);
    addPart(g, new THREE.TorusGeometry(0.111, 0.008, 8, 22), bambooRimMat, 0, 0.052, 0, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.102, 0.102, 0.004, 18), linerMat, 0, 0.044, 0);
    return g;
  }

  if (key === 'pizza') {
    const boardMat = stdMat(0xa67848, 0.72, 0);
    const crumbMat = stdMat(0xd69a4c, 0.8, 0);
    addPart(g, new THREE.CylinderGeometry(0.165, 0.165, 0.012, 22), boardMat, 0, 0.006, 0);
    addPart(g, new THREE.BoxGeometry(0.042, 0.012, 0.085), boardMat, 0, 0.006, 0.18);
    for (let i = 0; i < 5; i++) {
      addPart(g, new THREE.SphereGeometry(0.005, 5, 4), crumbMat, -0.06 + i * 0.03, 0.015, ((i % 3) - 1) * 0.035);
    }
    return g;
  }

  if (key === 'icecream') {
    const glassMat = stdMat(0xdcebf7, 0.18, 0.08, { transparent: true, opacity: 0.65 });
    const spoonMat = stdMat(0xd8dde4, 0.25, 0.85);
    addPart(g, new THREE.CylinderGeometry(0.044, 0.048, 0.012, 16), glassMat, 0, 0.006, 0);
    addPart(g, new THREE.CylinderGeometry(0.016, 0.018, 0.038, 12), glassMat, 0, 0.03, 0);
    addPart(g, new THREE.CylinderGeometry(0.068, 0.024, 0.056, 16), glassMat, 0, 0.076, 0);
    addPart(g, new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), spoonMat, 0.03, 0.11, 0, 0, 0, -0.45);
    return g;
  }

  // Default ('plate', 'pastry', unknown): clean ceramic plate with resting cutlery
  const base = addCeramicPlate(g, key === 'pastry' ? 0.12 : 0.15, 0xf7f5f0, 0xd4c9b8);
  const cutleryMat = stdMat(0xd8dde4, 0.24, 0.85);
  addPart(g, new THREE.BoxGeometry(0.01, 0.004, 0.16), cutleryMat, 0.028, base + 0.004, 0, 0, 0.28);
  addPart(g, new THREE.BoxGeometry(0.012, 0.004, 0.155), cutleryMat, -0.005, base + 0.004, 0.006, 0, 0.28);
  return g;
}

/**
 * Recursively dispose all non-shared geometries, materials, and owned textures in a mesh group.
 */
function disposeMeshGroup(group) {
  if (!group) return;
  const seenGeo = new Set();
  const seenMat = new Set();
  const seenTex = new Set();

  const disposeMat = (mat) => {
    if (!mat || seenMat.has(mat) || mat.userData?.shared) return;
    seenMat.add(mat);
    for (const key of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'alphaMap']) {
      const tex = mat[key];
      if (tex && !seenTex.has(tex) && !tex.userData?.shared && typeof tex.dispose === 'function') {
        seenTex.add(tex);
        tex.dispose();
      }
    }
    if (typeof mat.dispose === 'function') mat.dispose();
  };

  group.traverse((obj) => {
    if (obj.geometry && !seenGeo.has(obj.geometry) && !obj.geometry.userData?.shared) {
      seenGeo.add(obj.geometry);
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) disposeMat(m);
      } else {
        disposeMat(obj.material);
      }
    }
  });
}

export { createDishMesh, createEmptyPlateMesh, disposeMeshGroup };
