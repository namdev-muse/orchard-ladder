// The Orchard Ladder v0.5.0 — 3D orchard harvest puzzle.
// Late-afternoon orchard: authored trees with ripening apples,
// mown grass rows, wooden cart, ladder, stone wall and hills.
// The pure sim lives in physics.js; this file renders + animates.
import * as THREE from 'three';
import {
  VERSION, LEVELS, STAGES, levelByN, createState, applyAction,
  stageAt, adjacent, pickTarget, waspAt,
} from './physics.js?v=0.5.0';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const unlockAll = params.get('unlock') === '1';

// ---------- settings + progress ----------
const settings = Object.assign(
  { sound: true, volume: 80, reduceShake: false, reduceFlash: false },
  JSON.parse(localStorage.getItem('orchard-ladder-settings') || '{}'));
let ranks = JSON.parse(localStorage.getItem('orchard-ladder-ranks') || '{}');
function saveSettings() { localStorage.setItem('orchard-ladder-settings', JSON.stringify(settings)); }
function saveRanks() { localStorage.setItem('orchard-ladder-ranks', JSON.stringify(ranks)); }

// ---------- audio (Web Audio, all synthesized) ----------
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
  if (!settings.sound || !audioCtx) return;
  const t0 = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain * (settings.volume / 100), t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
const sfx = {
  step: () => tone(150, 0.07, 'triangle', 0.05, 110),
  pickRipe: () => { tone(620, 0.1, 'sine', 0.18, 940); tone(1240, 0.14, 'sine', 0.08, null, 0.05); },
  pickBruise: () => tone(240, 0.16, 'triangle', 0.14, 150),
  thunk: () => { tone(95, 0.16, 'sine', 0.3, 60); tone(420, 0.08, 'triangle', 0.07, 300, 0.03); },
  denial: () => tone(130, 0.14, 'square', 0.06, 105),
  tick: () => tone(880, 0.04, 'sine', 0.05),
  gust: () => tone(320, 0.5, 'triangle', 0.1, 140),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.16, null, i * 0.11)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.13, null, i * 0.14)),
};

// ---------- renderer / scene ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 220);
let contextLost = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; });
canvas.addEventListener('webglcontextrestored', () => { contextLost = false; });

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x6a7a44, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffdf9e, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
sun.shadow.camera.far = 60; sun.shadow.bias = -0.0006;
scene.add(sun);
const fill = new THREE.DirectionalLight(0xbcd4f0, 0.5);
fill.position.set(-10, 8, -8);
scene.add(fill);

// Sky dome with a painted gradient (canvas texture).
function skyTexture(top, horizon) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  grad.addColorStop(0, hex(top)); grad.addColorStop(0.55, hex(horizon));
  grad.addColorStop(1, hex(horizon));
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(110, 24, 14),
  new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }));
scene.add(skyDome);

// ---------- materials ----------
const M = {
  trunk: new THREE.MeshStandardMaterial({ color: 0x6e4a2c, roughness: 0.95 }),
  trunkDark: new THREE.MeshStandardMaterial({ color: 0x573a22, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a6136, roughness: 0.85 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x6d4a26, roughness: 0.9 }),
  woodPale: new THREE.MeshStandardMaterial({ color: 0xb08a54, roughness: 0.85 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x9a958a, roughness: 1, flatShading: true }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x7d786d, roughness: 1, flatShading: true }),
  iron: new THREE.MeshStandardMaterial({ color: 0x3d3a36, roughness: 0.55, metalness: 0.6 }),
  straw: new THREE.MeshStandardMaterial({ color: 0xe3c878, roughness: 0.9 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xd9a077, roughness: 0.75 }),
  shirt: new THREE.MeshStandardMaterial({ color: 0xf0e2c4, roughness: 0.9 }),
  apron: new THREE.MeshStandardMaterial({ color: 0x476b2c, roughness: 0.9 }),
  trousers: new THREE.MeshStandardMaterial({ color: 0x5d4a33, roughness: 0.95 }),
  boots: new THREE.MeshStandardMaterial({ color: 0x3e2a18, roughness: 0.9 }),
  hill: new THREE.MeshStandardMaterial({ color: 0x6d9455, roughness: 1, flatShading: true }),
  hillFar: new THREE.MeshStandardMaterial({ color: 0x87a96e, roughness: 1, flatShading: true }),
};
const foliageMats = [0x4a7a34, 0x568a3a, 0x3f6d2e, 0x639644, 0x527f36].map((c) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }));
const APPLE_COLORS = [0x5f9e3e, 0xe56b8c, 0xffb400, 0x6e4020]; // green blush-pink gold overripe-brown
const appleMats = APPLE_COLORS.map((c, i) =>
  new THREE.MeshStandardMaterial({
    color: c, roughness: 0.32,
    emissive: i === 2 ? 0x8a5500 : 0x000000, emissiveIntensity: i === 2 ? 0.9 : 0,
  }));

// Deterministic visual jitter (never touches the sim).
function jitter(seed) {
  let s = seed * 2654435761 % 4294967296;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

// ---------- world building ----------
const CELL = 1.7;
let level = LEVELS[0];
let state = createState(1);
let screen = 'menu'; // menu | play | win | lost
let paused = false;
let worldGroup = null;
let appleMeshes = new Map(); // "ti:idx" -> mesh
let foliageGroups = [];
let keeper = null; let keeperCrateApples = null;
let cartApples = null;
let pickArrow = null;
let pickRing = null;
let stepMarkers = [];
let waspMeshes = [];
let waspRings = [];
let waspNextRings = [];
let waspGhosts = [];
let clouds = [];
let birds = [];
let motes = null;
let keeperRing = null;
let cartRing = null;
let camAngle = 0.0; let camAngleTarget = 0.0;
let trauma = 0;
const cellToWorld = (x, y) => new THREE.Vector3(
  (x - (level.w - 1) / 2) * CELL, 0, (y - (level.h - 1) / 2) * CELL);

function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  g.fillStyle = hex(level.ground); g.fillRect(0, 0, 512, 512);
  // Mown stripes along the rows.
  for (let i = 0; i < 8; i++) {
    if (i % 2) continue;
    g.fillStyle = 'rgba(255,246,200,0.10)';
    g.fillRect(0, i * 64, 512, 64);
  }
  const rnd = jitter(1234 + level.n);
  for (let i = 0; i < 2600; i++) { // grass flecks
    g.fillStyle = rnd() > 0.5 ? 'rgba(40,70,26,0.25)' : 'rgba(190,220,130,0.20)';
    g.fillRect(rnd() * 512, rnd() * 512, 2.5, 4.5);
  }
  for (let i = 0; i < 130; i++) { // fallen leaves
    g.fillStyle = ['rgba(200,140,50,0.5)', 'rgba(170,90,40,0.5)', 'rgba(220,180,80,0.45)'][i % 3];
    g.beginPath();
    g.ellipse(rnd() * 512, rnd() * 512, 3.4, 1.8, rnd() * 3.2, 0, 6.3);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 4;
  return tex;
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, mat, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function ball(r, mat, seg = 14) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function buildTree(ti, tree) {
  const g = new THREE.Group();
  const rnd = jitter(700 + level.n * 37 + ti * 131);
  const trunkH = 1.5 + rnd() * 0.35;
  const trunk = cyl(0.13, 0.24, trunkH, M.trunk, 9);
  trunk.position.y = trunkH / 2;
  trunk.rotation.z = (rnd() - 0.5) * 0.09;
  g.add(trunk);
  const root = cyl(0.3, 0.42, 0.22, M.trunkDark, 9);
  root.position.y = 0.1; g.add(root);
  // Branches reaching into the canopy.
  for (let i = 0; i < 4; i++) {
    const br = cyl(0.045, 0.09, 1.05, M.trunkDark, 7);
    const a = (i / 4) * Math.PI * 2 + rnd();
    br.position.set(Math.cos(a) * 0.34, trunkH + 0.28, Math.sin(a) * 0.34);
    br.rotation.z = Math.cos(a) * 0.75;
    br.rotation.x = -Math.sin(a) * 0.75;
    g.add(br);
  }
  // Layered foliage: authored cluster, varied greens.
  const canopy = new THREE.Group();
  const blobs = [
    [0, 0.55, 0, 0.92], [-0.62, 0.28, 0.18, 0.66], [0.62, 0.3, -0.14, 0.7],
    [0.14, 0.24, 0.62, 0.62], [-0.2, 0.3, -0.6, 0.6], [0, 1.02, 0.05, 0.64],
    [0.45, 0.72, 0.42, 0.5], [-0.5, 0.78, -0.35, 0.44], [0.55, 0.15, 0.45, 0.42],
    [-0.72, 0.05, -0.2, 0.4],
  ];
  const tint = [0xffffff, 0xf2e6b8, 0xd8ecc0, 0xf6d9a8][ti % 4];
  const treeMats = foliageMats.map((m) => {
    const c = m.clone(); c.transparent = true; c.color.multiply(new THREE.Color(tint)); return c;
  });
  blobs.forEach(([x, y, z, r], i) => {
    const b = ball(r, treeMats[(ti + i) % treeMats.length], 11);
    b.position.set(x, y, z);
    b.scale.y = 0.86;
    canopy.add(b);
  });
  canopy.position.y = trunkH + 0.35;
  g.add(canopy);
  foliageGroups.push({ group: canopy, phase: rnd() * 6.3, mats: treeMats, tree });
  // Apples hang on the canopy rim; high fruit sits near the crown.
  tree.apples.forEach((apple, idx) => {
    // Hang on the camera-side rim (south arc) so ripeness is
    // always readable, never hidden behind the canopy (M2
    // playtest NO-GO fix).
    const a = Math.PI * (0.12 + rnd() * 0.76);
    const high = apple.height === 'high';
    const r = high ? 0.62 : 1.08;
    const y = trunkH + (high ? 1.6 : 0.55) + rnd() * 0.3;
    const mesh = ball(0.29, appleMats[0], 13);
    mesh.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const stem = cyl(0.016, 0.016, 0.12, M.trunkDark, 5);
    stem.position.set(mesh.position.x, y + 0.17, mesh.position.z);
    stem.rotation.z = 0.3;
    const leaf = ball(0.07, foliageMats[1], 7);
    leaf.scale.set(1.5, 0.35, 0.8);
    leaf.position.set(mesh.position.x + 0.09, y + 0.2, mesh.position.z);
    const holder = new THREE.Group();
    holder.add(mesh, stem, leaf);
    if (high) { // pale halo: high fruit reads at a glance (M4)
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.022, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xf6e2a8, transparent: true, opacity: 0.6 }));
      halo.position.copy(mesh.position);
      halo.rotation.x = Math.PI / 2.4;
      holder.add(halo);
    }
    holder.userData = { tree: ti, appleIdx: idx, baseY: y };
    g.add(holder);
    appleMeshes.set(`${ti}:${idx}`, { holder, mesh, apple });
  });
  const p = cellToWorld(tree.x, tree.y);
  g.position.copy(p);
  g.userData.tree = ti;
  return g;
}

function buildCart() {
  const g = new THREE.Group();
  const bed = box(1.5, 0.12, 1.05, M.wood, 0, 0.72, 0);
  g.add(bed);
  for (let i = 0; i < 4; i++) { // bed planks
    g.add(box(1.5, 0.035, 0.2, i % 2 ? M.woodPale : M.woodDark, 0, 0.8, -0.4 + i * 0.27));
  }
  // Side rails: posts + slats.
  for (const sz of [-0.5, 0.5]) {
    for (const px of [-0.68, 0, 0.68]) g.add(box(0.08, 0.52, 0.08, M.woodDark, px, 1.0, sz));
    g.add(box(1.5, 0.09, 0.06, M.wood, 0, 1.22, sz));
    g.add(box(1.5, 0.07, 0.05, M.woodPale, 0, 1.0, sz));
  }
  for (const sx of [-0.72, 0.72]) g.add(box(0.06, 0.4, 1.0, M.wood, sx, 0.98, 0));
  // Spoked wheels.
  for (const sz of [-0.62, 0.62]) {
    const wheel = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 9, 22), M.woodDark);
    rim.castShadow = true;
    wheel.add(rim);
    for (let i = 0; i < 6; i++) {
      const spoke = cyl(0.028, 0.028, 0.8, M.woodPale, 6);
      spoke.rotation.z = (i / 6) * Math.PI;
      wheel.add(spoke);
    }
    const hub = cyl(0.11, 0.11, 0.12, M.iron, 10);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);
    wheel.position.set(-0.1, 0.46, sz);
    g.add(wheel);
  }
  // Handles + support leg.
  for (const sz of [-0.34, 0.34]) {
    const handle = cyl(0.04, 0.04, 1.15, M.woodDark, 7);
    handle.position.set(1.05, 0.55, sz);
    handle.rotation.z = 1.15;
    g.add(handle);
  }
  g.add(box(0.09, 0.62, 0.09, M.woodDark, 0.6, 0.32, 0));
  // Crates aboard; delivered apples appear inside.
  cartApples = new THREE.Group();
  for (const cx of [-0.38, 0.38]) {
    const crate = new THREE.Group();
    crate.add(box(0.62, 0.06, 0.62, M.woodPale, 0, 0, 0));
    for (const sz of [-0.29, 0.29]) crate.add(box(0.62, 0.3, 0.05, M.wood, 0, 0.16, sz));
    for (const sx of [-0.29, 0.29]) crate.add(box(0.05, 0.3, 0.62, M.woodDark, sx, 0.16, 0));
    crate.position.set(cx, 0.86, 0);
    g.add(crate);
  }
  cartApples.position.set(0, 1.06, 0);
  g.add(cartApples);
  // Lantern post: the cart glows warmer as dusk deepens (M5).
  g.add(box(0.07, 1.5, 0.07, M.woodDark, -0.78, 1.35, -0.45));
  g.add(box(0.5, 0.06, 0.06, M.woodDark, -0.58, 2.08, -0.45));
  const lampGlass = ball(0.13, new THREE.MeshStandardMaterial({
    color: 0xffc860, emissive: 0xff9a20, emissiveIntensity: 2.2, roughness: 0.3 }), 12);
  lampGlass.position.set(-0.38, 1.88, -0.45); g.add(lampGlass);
  const lampCap = cyl(0.03, 0.18, 0.13, M.iron, 10);
  lampCap.position.set(-0.38, 2.04, -0.45); g.add(lampCap);
  const lamp = new THREE.PointLight(0xffb050, 6 + level.n * 2.2, 11, 1.8);
  lamp.position.set(-0.38, 1.9, -0.45); g.add(lamp);
  const p = cellToWorld(level.cart.x, level.cart.y);
  g.position.copy(p);
  g.rotation.y = 0.5;
  g.scale.setScalar(1.14);
  g.userData.cart = true;
  return g;
}

function buildLadder(tree) {
  const g = new THREE.Group();
  for (const sx of [-0.24, 0.24]) g.add(box(0.07, 2.7, 0.05, M.woodPale, sx, 1.35, 0));
  for (let i = 0; i < 7; i++) {
    const rung = cyl(0.03, 0.03, 0.48, M.wood, 7);
    rung.rotation.z = Math.PI / 2;
    rung.position.y = 0.3 + i * 0.36;
    g.add(rung);
  }
  const p = cellToWorld(tree.x, tree.y);
  g.position.set(p.x + 0.55, 0, p.z + 0.75);
  g.rotation.set(-0.34, 0.6, 0);
  return g;
}

function buildKeeper() {
  const g = new THREE.Group();
  for (const sx of [-0.13, 0.13]) {
    const leg = cyl(0.085, 0.1, 0.52, M.trousers, 8);
    leg.position.set(sx, 0.3, 0); g.add(leg);
    g.add(box(0.15, 0.09, 0.27, M.boots, sx, 0.045, 0.05));
  }
  const torso = cyl(0.23, 0.3, 0.62, M.apron, 11);
  torso.position.y = 0.88; g.add(torso);
  const apron = box(0.42, 0.58, 0.07, M.shirt, 0, 0.82, 0.25);
  apron.rotation.x = 0.06; g.add(apron);
  g.add(box(0.42, 0.09, 0.4, M.apron, 0, 1.14, 0)); // apron bib band
  for (const sx of [-0.32, 0.32]) {
    const arm = cyl(0.065, 0.075, 0.55, M.apron, 8);
    arm.position.set(sx, 0.92, 0.02);
    arm.rotation.z = sx > 0 ? -0.28 : 0.28;
    g.add(arm);
    const hand = ball(0.075, M.skin, 9);
    hand.position.set(sx * 1.22, 0.64, 0.05); g.add(hand);
  }
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 8, 18),
    new THREE.MeshStandardMaterial({ color: 0xc8452c, roughness: 0.85 }));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.26; scarf.castShadow = true; g.add(scarf);
  g.add(box(0.11, 0.3, 0.04, scarf.material, 0.14, 1.06, 0.27)); // scarf tail
  const belt = cyl(0.31, 0.32, 0.09, M.boots, 11); belt.position.y = 0.62; g.add(belt);
  const head = ball(0.21, M.skin, 14);
  head.position.y = 1.44; g.add(head);
  const nose = ball(0.045, M.skin, 8);
  nose.position.set(0, 1.42, 0.2); g.add(nose);
  // Straw hat: wide brim + crown, red band.
  const brim = cyl(0.4, 0.42, 0.045, M.straw, 18);
  brim.position.y = 1.6; g.add(brim);
  const crown = cyl(0.19, 0.23, 0.2, M.straw, 14);
  crown.position.y = 1.71; g.add(crown);
  const band = cyl(0.235, 0.24, 0.07,
    new THREE.MeshStandardMaterial({ color: 0xc8452c, roughness: 0.8 }), 14);
  band.position.y = 1.64; g.add(band);
  // Back crate that fills visibly with picked apples.
  const crate = new THREE.Group();
  crate.add(box(0.5, 0.05, 0.36, M.woodPale, 0, 0, 0));
  for (const sz of [-0.17, 0.17]) crate.add(box(0.5, 0.34, 0.045, M.wood, 0, 0.18, sz));
  for (const sx of [-0.24, 0.24]) crate.add(box(0.045, 0.34, 0.36, M.woodDark, sx, 0.18, 0));
  crate.position.set(0, 0.78, -0.34);
  g.add(crate);
  keeperCrateApples = new THREE.Group();
  keeperCrateApples.position.set(0, 1.14, -0.34);
  g.add(keeperCrateApples);
  return g;
}

function buildWasp() {
  const g = new THREE.Group();
  const body = ball(0.17, new THREE.MeshStandardMaterial({ color: 0xe8b81c, roughness: 0.5 }), 10);
  body.scale.set(1.5, 1, 1);
  g.add(body);
  const stripe = ball(0.175, M.iron, 10);
  stripe.scale.set(0.45, 1.02, 1.02); stripe.position.x = -0.03;
  g.add(stripe);
  const stripe2 = ball(0.16, M.iron, 10);
  stripe2.scale.set(0.4, 1.02, 1.02); stripe2.position.x = 0.14;
  g.add(stripe2);
  const sting = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), M.iron);
  sting.rotation.z = Math.PI / 2; sting.position.x = -0.34;
  g.add(sting);
  g.scale.setScalar(1.85);
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, transparent: true, opacity: 0.45, roughness: 0.2 });
  for (const sz of [-0.17, 0.17]) {
    const wing = ball(0.17, wingMat, 8);
    wing.scale.set(1.3, 0.15, 0.6);
    wing.position.set(0, 0.1, sz);
    wing.rotation.x = sz > 0 ? 0.5 : -0.5;
    g.add(wing);
  }
  return g;
}

function buildWorld() {
  if (worldGroup) {
    scene.remove(worldGroup);
    worldGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
  worldGroup = new THREE.Group();
  appleMeshes = new Map();
  foliageGroups = [];
  waspMeshes = [];
  waspRings = [];
  waspNextRings = [];
  waspGhosts = [];
  skyDome.material.map = skyTexture(level.sky[0], level.sky[1]);
  skyDome.material.needsUpdate = true;
  scene.fog = new THREE.Fog(level.fog, 34, 95);
  sun.color.set(level.sun);
  sun.position.set(level.sunAt[0], level.sunAt[1], 7);
  // Rows relight toward evening as orchards deepen (M2).
  hemi.intensity = level.ambient ?? 0.85;
  fill.intensity = 0.5 * ((level.ambient ?? 0.85) / 0.85);
  renderer.toneMappingExposure = level.exposure ?? 1.12;

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(46, 40),
    new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);
  // Orchard plot: lighter mown rectangle under the grid.
  const plot = new THREE.Mesh(
    new THREE.BoxGeometry(level.w * CELL + 1.2, 0.07, level.h * CELL + 1.2),
    new THREE.MeshStandardMaterial({ map: groundTexture(), color: 0xd8e8b8, roughness: 1 }));
  plot.position.y = 0.015;
  plot.receiveShadow = true;
  worldGroup.add(plot);
  // Cell inlay discs so the grid reads at a glance.
  const discMat = new THREE.MeshStandardMaterial({ color: level.disc ?? 0x9cc46e, roughness: 1 });
  for (let x = 0; x < level.w; x++) for (let y = 0; y < level.h; y++) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.52, 20), discMat);
    d.rotation.x = -Math.PI / 2;
    const p = cellToWorld(x, y);
    d.position.set(p.x, 0.06, p.z);
    d.receiveShadow = true;
    d.userData.cell = { x, y };
    worldGroup.add(d);
  }
  // Layered ridges + far tree line (M5: no lollipop row —
  // two tree rows varied in scale, tint and spacing, a pale
  // far ridge behind the near hills, sun disc and clouds).
  const rnd = jitter(99 + level.n);
  [[-38, -58, 26, 10], [6, -64, 34, 13], [44, -56, 24, 9]].forEach(([x, z, r, h]) => {
    const ridge = ball(r, M.hillFar, 12);
    ridge.scale.y = h / r; ridge.position.set(x, -1.5, z); ridge.castShadow = false;
    worldGroup.add(ridge);
  });
  [[-30, -42, 17, 6.5], [2, -48, 23, 9], [32, -40, 16, 6], [-42, -14, 14, 5], [42, -12, 15, 5.5]]
    .forEach(([x, z, r, h], i) => {
      const hill = ball(r, i % 2 ? M.hillFar : M.hill, 12);
      hill.scale.y = h / r;
      hill.position.set(x, 0, z);
      hill.castShadow = false;
      worldGroup.add(hill);
    });
  const bgTints = [0x466e30, 0x527c34, 0x5d7a36, 0x7a6e34, 0x3a602c, 0x5d843c];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 15; i++) {
      const x = -36 + i * 5 + rnd() * 3.2 + row * 2.4;
      const s = (row ? 1.15 : 0.8) * (0.7 + rnd() * 0.55);
      const t = new THREE.Group();
      const tr = cyl(0.14, 0.26, 2.0, M.trunkDark, 7); tr.position.y = 1.0; t.add(tr);
      const mat = new THREE.MeshStandardMaterial({
        color: bgTints[Math.floor(rnd() * bgTints.length)], roughness: 1, flatShading: true });
      const blobs = 2 + Math.floor(rnd() * 3);
      for (let b = 0; b < blobs; b++) {
        const c = ball(1.05 + rnd() * 0.75, mat, 9);
        c.position.set((rnd() - 0.5) * 1.5, 2.6 + rnd() * 0.9, (rnd() - 0.5) * 1.1);
        c.scale.y = 0.82; t.add(c);
      }
      t.scale.setScalar(s);
      t.rotation.y = rnd() * 6.3;
      t.position.set(x, 0, row ? -31 - rnd() * 7 : -22 - rnd() * 5);
      worldGroup.add(t);
    }
  }
  // Low sun disc + halo, placed toward the level's sun.
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 28),
    new THREE.MeshBasicMaterial({ color: 0xffeec2, fog: false, transparent: true, opacity: 0.95 }));
  sunDisc.position.set(level.sunAt[0] * 4.6, 6.5 + level.sunAt[1] * 0.9, -72);
  worldGroup.add(sunDisc);
  const sunHalo = new THREE.Mesh(new THREE.CircleGeometry(6.4, 28),
    new THREE.MeshBasicMaterial({ color: level.sun, fog: false, transparent: true, opacity: 0.22 }));
  sunHalo.position.copy(sunDisc.position); sunHalo.position.z -= 0.5;
  worldGroup.add(sunHalo);
  // Drifting cream clouds + distant birds (ambient motion).
  clouds = []; birds = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfdf0d8, roughness: 1, flatShading: true, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 6; i++) {
    const cl = new THREE.Group();
    const n = 3 + Math.floor(rnd() * 3);
    for (let b = 0; b < n; b++) {
      const puff = ball(1.6 + rnd() * 1.7, cloudMat, 9);
      puff.position.set(b * 1.9 - n, rnd() * 0.7, (rnd() - 0.5) * 1.6);
      puff.scale.y = 0.42; puff.castShadow = false;
      cl.add(puff);
    }
    cl.position.set(-52 + rnd() * 104, 11.5 + rnd() * 5, -46 - rnd() * 18);
    cl.userData.speed = 0.35 + rnd() * 0.5;
    clouds.push(cl); worldGroup.add(cl);
  }
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x33402a, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const bird = new THREE.Group();
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.2), birdMat);
      wing.position.x = sx * 0.42; wing.rotation.z = sx * 0.5;
      bird.add(wing);
    }
    bird.position.set(-40 + rnd() * 80, 9.5 + rnd() * 4, -38 - rnd() * 12);
    bird.userData = { speed: 1.1 + rnd() * 0.9, phase: rnd() * 6.3 };
    birds.push(bird); worldGroup.add(bird);
  }
  // Pollen / firefly motes drifting over the rows.
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(150 * 3);
  for (let i = 0; i < 150; i++) {
    motePos[i * 3] = (rnd() - 0.5) * (level.w * CELL + 8);
    motePos[i * 3 + 1] = 0.4 + rnd() * 3.2;
    motePos[i * 3 + 2] = (rnd() - 0.5) * (level.h * CELL + 8);
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    color: 0xffe9a8, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false }));
  worldGroup.add(motes);
  // Grass tufts + wildflowers around the plot edge.
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0x5d8a38, roughness: 1, flatShading: true });
  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.13, 0.3, 6), tuftMat, 180);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 180; i++) {
    let tx = (rnd() - 0.5) * (level.w * CELL + 13);
    let tz = (rnd() - 0.5) * (level.h * CELL + 13);
    if (Math.abs(tx) < level.w * CELL / 2 + 0.8 && Math.abs(tz) < level.h * CELL / 2 + 0.8) tx += Math.sign(tx || 1) * (level.w * CELL / 2 + 2);
    dummy.position.set(tx, 0.12, tz);
    dummy.rotation.set((rnd() - 0.5) * 0.35, rnd() * 6.3, (rnd() - 0.5) * 0.35);
    dummy.scale.set(0.8 + rnd() * 0.9, 0.55 + rnd() * 0.7, 0.8 + rnd() * 0.9);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
  }
  worldGroup.add(tufts);
  const flowerMats = [0xf2e6f8, 0xf6c8d8, 0xffe08a].map((c) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  for (let i = 0; i < 42; i++) {
    const f = ball(0.07, flowerMats[i % 3], 7);
    f.position.set((rnd() - 0.5) * (level.w * CELL + 11), 0.16,
      (rnd() - 0.5) * (level.h * CELL + 11));
    f.castShadow = false;
    worldGroup.add(f);
  }
  // Stone wall along the back and sides of the plot.
  const wallRun = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.floor(len / 0.62);
    for (let i = 0; i <= n; i++) {
      for (let row = 0; row < 2; row++) {
        const s = box(0.58, 0.3, 0.4, (i + row) % 2 ? M.stone : M.stoneDark,
          x0 + (x1 - x0) * (i / n) + (row ? 0.18 : 0), 0.16 + row * 0.3,
          z0 + (z1 - z0) * (i / n));
        s.rotation.y = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2 + (rnd() - 0.5) * 0.08;
        worldGroup.add(s);
      }
    }
  };
  const hw = (level.w * CELL) / 2 + 1.1, hh = (level.h * CELL) / 2 + 1.1;
  wallRun(-hw, -hh, hw, -hh);
  wallRun(-hw, -hh, -hw, hh * 0.4);
  wallRun(hw, -hh, hw, hh * 0.4);
  // Scattered fallen apples + leaf piles + fence posts foreground.
  for (let i = 0; i < 26; i++) {
    const a = ball(0.11, appleMats[i % 3], 9);
    a.position.set((rnd() - 0.5) * (level.w * CELL + 6), 0.1,
      (rnd() - 0.5) * (level.h * CELL + 6));
    worldGroup.add(a);
  }
  for (const fx of [-hw - 0.6, hw + 0.6]) {
    for (let i = 0; i < 3; i++) {
      worldGroup.add(box(0.13, 1.05, 0.13, M.woodDark, fx, 0.5, hh - i * 1.7));
    }
    for (const ry of [0.42, 0.82]) {
      worldGroup.add(box(0.07, 0.09, 3.5, M.wood, fx, ry, hh - 1.7));
    }
  }

  level.trees.forEach((tree, ti) => worldGroup.add(buildTree(ti, tree)));
  worldGroup.add(buildLadder(level.trees[0]));
  worldGroup.add(buildCart());
  keeper = buildKeeper();
  const kp = cellToWorld(state.pos.x, state.pos.y);
  keeper.position.copy(kp);
  keeper.rotation.y = Math.PI / 2;
  keeper.scale.setScalar(1.3);
  worldGroup.add(keeper);
  level.wasps.forEach(() => {
    const w = buildWasp();
    // Wasps only appear where their rule binds (VIII, X-XII):
    // an ambient wasp elsewhere would teach the wrong lesson.
    w.visible = !!(level.rules && level.rules.wasp);
    waspMeshes.push(w);
    worldGroup.add(w);
    // Danger ring on the wasp's cell + faint ghost on its next
    // cell, only where the wasp rule binds (M4 legibility).
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xd83a22, depthTest: false, transparent: true, opacity: 0.9 }));
    ring.rotation.x = Math.PI / 2; ring.renderOrder = 6;
    ring.visible = !!(level.rules && level.rules.wasp);
    waspRings.push(ring); worldGroup.add(ring);
    const ghost = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.07, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xff7a1a, depthTest: false, transparent: true, opacity: 0.95 }));
    ghost.rotation.x = Math.PI / 2; ghost.renderOrder = 7;
    ghost.visible = ring.visible;
    waspNextRings.push(ghost); worldGroup.add(ghost);
    // Translucent ghost wasp hovering the next cell, so the
    // patrol step reads even under a canopy (M4 NO-GO fix).
    const gw = new THREE.Group();
    const gbody = ball(0.2, new THREE.MeshBasicMaterial({
      color: 0xff7a1a, transparent: true, opacity: 0.5, depthTest: false }), 10);
    gbody.scale.set(1.5, 1, 1); gbody.renderOrder = 7;
    gw.add(gbody);
    const gcone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 10),
      new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.85, depthTest: false }));
    gcone.rotation.x = Math.PI; gcone.position.y = 0.62; gcone.renderOrder = 7;
    gw.add(gcone);
    gw.visible = ring.visible;
    waspGhosts.push(gw); worldGroup.add(gw);
  });
  // Bobbing gold arrow over the tree Space would pick from,
  // so the pick target reads beside two trees (M1/M2 watch).
  pickArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.8, 10),
    new THREE.MeshBasicMaterial({ color: 0xf2b01e, depthTest: false, transparent: true, opacity: 0.95 }));
  pickArrow.rotation.x = Math.PI;
  pickArrow.renderOrder = 6;
  pickArrow.visible = false;
  worldGroup.add(pickArrow);
  // Gold ring at the target trunk + cream step markers on the
  // keeper's four orthogonal cells, so "beside" reads at a
  // glance (M3 playtest NO-GO fix).
  pickRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.055, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xf2b01e, depthTest: false, transparent: true, opacity: 0.95 }));
  pickRing.rotation.x = Math.PI / 2;
  pickRing.renderOrder = 6;
  pickRing.visible = false;
  worldGroup.add(pickRing);
  stepMarkers = [];
  for (let i = 0; i < 4; i++) {
    // Filled cream pads, drawn through canopies: the four cells
    // a step can reach; diagonals are not beside (M4 fix for
    // the M3 NO-GO, where thin rings hid under the leaves).
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff6da, depthTest: false, transparent: true, opacity: 0.6 }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 5;
    m.visible = false;
    stepMarkers.push(m);
    worldGroup.add(m);
  }
  keeperRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.085, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.95 }));
  keeperRing.rotation.x = Math.PI / 2; keeperRing.renderOrder = 6;
  worldGroup.add(keeperRing);
  cartRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.07, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x7dd84a, depthTest: false, transparent: true, opacity: 0.95 }));
  cartRing.rotation.x = Math.PI / 2; cartRing.renderOrder = 6;
  cartRing.visible = false;
  worldGroup.add(cartRing);
  scene.add(worldGroup);
  refreshApples();
  refreshCrate();
  refreshCart();
  refreshPickRing();
}

// ---------- dynamic refresh ----------
function refreshApples() {
  for (const [key, entry] of appleMeshes) {
    const [ti, idx] = key.split(':').map(Number);
    const present = state.trees[ti].includes(idx);
    entry.holder.visible = present;
    if (present) {
      const stage = stageAt(entry.apple, state.moves);
      entry.mesh.material = appleMats[stage];
      const s = stage === 2 ? 1.3 : stage === 0 ? 0.82 : 1.05;
      entry.mesh.scale.setScalar(s);
    }
  }
}
function fillApples(group, items, spread = 0.16) {
  while (group.children.length) group.remove(group.children[0]);
  items.forEach((stage, i) => {
    const a = ball(0.13, appleMats[stage], 11);
    a.position.set((i % 3 - 1) * spread, Math.floor(i / 3) * 0.2, ((i + 1) % 2 - 0.5) * spread);
    group.add(a);
  });
}
// The tree Space picks from: adjacent trees ranked by what the
// pick would take (gold first, then blush, overripe, green);
// Tab cycles through them when two are in reach, so the choice
// is the player's, never opaque (M4 playtest fix).
function adjacentTargets() {
  const list = [];
  level.trees.forEach((tree, ti) => {
    if (!adjacent(state.pos, tree)) return;
    const target = pickTarget(state, ti);
    const score = target ? [0, 2, 3, 1][target.stage] : -1;
    list.push({ ti, score });
  });
  return list.sort((a, b) => b.score - a.score).map((e) => e.ti);
}
function pickNearestTarget() {
  const list = adjacentTargets();
  if (!list.length) return null;
  return list[((pickCycle % list.length) + list.length) % list.length];
}
function refreshPickRing() {
  const ti = screen === 'play' ? pickNearestTarget() : null;
  if (pickArrow) pickArrow.visible = ti !== null;
  if (pickRing) pickRing.visible = ti !== null;
  if (ti !== null && pickArrow) {
    const p = cellToWorld(level.trees[ti].x, level.trees[ti].y);
    pickArrow.position.set(p.x, 3.95, p.z);
    if (pickRing) pickRing.position.set(p.x, 0.09, p.z);
  }
  // Keeper ring: your own patch, always visible through leaves.
  if (keeperRing) {
    const p = cellToWorld(state.pos.x, state.pos.y);
    keeperRing.position.set(p.x, 0.09, p.z);
    keeperRing.visible = screen === 'play';
  }
  // Cart ring: green only when Enter will really unload.
  const besideCart = adjacent(state.pos, level.cart);
  if (cartRing) {
    const p = cellToWorld(level.cart.x, level.cart.y);
    cartRing.position.set(p.x, 0.09, p.z);
    cartRing.visible = screen === 'play';
    cartRing.material.opacity = besideCart ? 0.95 : 0.4;
    cartRing.scale.setScalar(besideCart ? 1 : 0.82);
  }
  // Step pads: the four cells a step can reach (diagonals
  // do not count as beside a tree).
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  stepMarkers.forEach((m, i) => {
    const nx = state.pos.x + dirs[i][0], ny = state.pos.y + dirs[i][1];
    const ok = screen === 'play' && nx >= 0 && ny >= 0 && nx < level.w && ny < level.h &&
      !level.trees.some((t) => t.x === nx && t.y === ny) &&
      !(level.cart.x === nx && level.cart.y === ny);
    m.visible = ok;
    if (ok) { const p = cellToWorld(nx, ny); m.position.set(p.x, 0.07, p.z); }
  });
  // Name what Space/Enter would do, so nothing is a surprise.
  const el = $('pick-readout');
  if (el) {
    if (screen !== 'play') el.textContent = '';
    else {
      const rules = level.rules || {};
      const parts = [];
      if (besideCart) {
        parts.push(state.crate.length
          ? 'Beside the cart (green ring) — Enter unloads.'
          : 'Beside the cart (green ring) — crate is empty.');
      } else if (state.crate.length) {
        const dx = level.cart.x - state.pos.x, dy = level.cart.y - state.pos.y;
        const dir = Math.abs(dx) >= Math.abs(dy)
          ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
        parts.push(`Cart is ${dir} — stand on its green ring to unload.`);
      }
      if (ti === null) {
        const diagonal = level.trees.some((t) =>
          Math.abs(t.x - state.pos.x) === 1 && Math.abs(t.y - state.pos.y) === 1);
        parts.push(diagonal
          ? 'Diagonal to a tree does not count — step onto a cream pad beside it to pick.'
          : 'Stand beside a tree (on a cream pad) to pick.');
      } else {
        const tree = level.trees[ti];
        const dir = tree.x > state.pos.x ? 'east' : tree.x < state.pos.x ? 'west'
          : tree.y > state.pos.y ? 'south' : 'north';
        const target = pickTarget(state, ti);
        if (!target) parts.push(`The ${dir} tree is bare.`);
        else {
          const high = target.apple.height === 'high';
          let line = target.stage === 2
            ? `Space picks GOLD (${high ? 'high' : 'low'}) from the ${dir} tree.`
            : `Space would pick ${STAGES[target.stage]} (${high ? 'high' : 'low'}) from the ${dir} tree — it would bruise.`;
          if (rules.crateWeight && high && state.crate.length >= level.crateCap - 1) {
            line += ' Crate too heavy to climb — unload first.';
          }
          if (adjacentTargets().length > 1) line += ' Tab chooses the other tree.';
          if (rules.wasp && level.wasps.some((w) => {
            const c = waspAt(level, w, state.moves);
            return Math.abs(c.x - state.pos.x) + Math.abs(c.y - state.pos.y) <= 1;
          })) line += ' A wasp is on your patch — picking is refused this move.';
          parts.push(line);
        }
      }
      if (rules.wind) {
        const gustIn = level.gustEvery - (state.moves % level.gustEvery);
        parts.push(gustIn === 1
          ? 'Gust next move — hanging gold will shake down!'
          : `Gust in ${gustIn} moves.`);
      }
      el.textContent = parts.join(' ');
    }
  }
}
function refreshCrate() {
  if (keeperCrateApples) fillApples(keeperCrateApples, state.crate.map((c) => c.stage), 0.15);
}
const CART_SLOTS = [
  [-0.5, 0, -0.18], [-0.26, 0, 0.16], [-0.38, 0.2, -0.02],
  [0.26, 0, -0.16], [0.5, 0, 0.18], [0.38, 0.2, 0.02],
  [-0.38, 0.42, 0], [0.38, 0.42, 0], [0, 0.56, 0],
];
function refreshCart() {
  if (!cartApples) return;
  const items = [
    ...Array(state.deliveredRipe).fill(2),
    ...Array(state.deliveredBruised).fill(3),
  ];
  // Delivered fruit piles crate by crate, then heaps (M2):
  // progression you can see from across the rows.
  while (cartApples.children.length) cartApples.remove(cartApples.children[0]);
  items.forEach((stage, i) => {
    const a = ball(0.14, appleMats[stage], 11);
    const [x, y, z] = CART_SLOTS[i % CART_SLOTS.length];
    a.position.set(x, y + Math.floor(i / CART_SLOTS.length) * 0.24, z);
    cartApples.add(a);
  });
}

// ---------- leaf particles + flying apples ----------
const particles = [];
const leafGeo = new THREE.PlaneGeometry(0.13, 0.09);
const leafMats = [0x639644, 0xe8a51c, 0xc86a30].map((c) =>
  new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
function burst(pos, count = 14) {
  if (settings.reduceFlash) count = Math.ceil(count / 3);
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(leafGeo, leafMats[i % 3]);
    m.position.copy(pos);
    const a = Math.random() * Math.PI * 2;
    particles.push({
      mesh: m, life: 0, ttl: 0.7 + Math.random() * 0.5,
      vel: new THREE.Vector3(Math.cos(a) * (0.6 + Math.random()),
        1.4 + Math.random() * 1.4, Math.sin(a) * (0.6 + Math.random())),
      spin: (Math.random() - 0.5) * 9,
    });
    scene.add(m);
  }
}
const flyers = [];
function flyApple(from, to, stage) {
  const m = ball(0.15, appleMats[stage], 12);
  m.position.copy(from);
  scene.add(m);
  flyers.push({ mesh: m, from: from.clone(), to: to.clone(), t: 0 });
}

// ---------- HUD ----------
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
function setReadout(text, denied = false) {
  const r = $('readout');
  r.textContent = text;
  r.classList.toggle('denied', denied);
}
let bannerTimer = null;
function showBanner(text) {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('hidden');
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.add('hidden'), 1500);
}
function refreshHUD() {
  $('orchard-name').textContent = level.name;
  $('orchard-sub').textContent = `${level.place} · Orchard ${ROMAN[level.n - 1]}`;
  $('moves-count').textContent = state.moves;
  $('moves-sub').textContent = `par ${level.par} · dusk ${level.budget}`;
  $('hint').textContent = level.hint;
  const qp = $('quota-pips'); qp.innerHTML = '';
  for (let i = 0; i < level.quota; i++) {
    const p = document.createElement('span');
    p.className = 'pip' + (i < state.deliveredRipe ? ' ripe' : '');
    qp.appendChild(p);
  }
  if (state.deliveredBruised) {
    const p = document.createElement('span');
    p.className = 'pip bruised';
    p.title = `${state.deliveredBruised} bruised delivered`;
    qp.appendChild(p);
  }
  // Live rule chips: binding rules named, the rest sealed.
  const rules = level.rules || {};
  const gustIn = level.gustEvery - (state.moves % level.gustEvery);
  $('rule-chips').innerHTML =
    `<span class="chip${rules.crateWeight ? ' live' : ' sealed'}">Crate weight${rules.crateWeight ? ` · ${state.crate.length}/${level.crateCap}${state.crate.length >= level.crateCap - 1 ? ' heavy' : ''}` : ' · VII'}</span>` +
    `<span class="chip${rules.wasp ? ' live' : ' sealed'}">Wasp patrol${rules.wasp ? ' · red ring' : ' · VIII'}</span>` +
    `<span class="chip${rules.wind ? ' live' : ' sealed'}">Wind gusts${rules.wind ? ` · in ${gustIn}` : ' · IX'}</span>`;
  const cp = $('crate-pips'); cp.innerHTML = '';
  for (let i = 0; i < level.crateCap; i++) {
    const p = document.createElement('span');
    const item = state.crate[i];
    p.className = 'pip' + (item ? (item.ripe ? ' ripe' : ' bruised') : '');
    cp.appendChild(p);
  }
}
function buildCards() {
  const wrap = $('orchard-cards');
  wrap.innerHTML = '';
  LEVELS.forEach((l) => {
    const unlocked = unlockAll || l.n === 1 || ranks[l.n - 1];
    const btn = document.createElement('button');
    btn.className = 'orchard-card';
    btn.disabled = !unlocked;
    btn.innerHTML =
      `<span class="num">Orchard ${ROMAN[l.n - 1]}</span>` +
      `<span class="name">${l.name}</span>` +
      `<span class="meta">quota ${l.quota} gold · par ${l.par} · dusk ${l.budget}</span>` +
      (ranks[l.n] ? `<span class="stamp">${ranks[l.n]}</span>` : '') +
      (unlocked ? '' : '<span class="meta">sealed rows</span>');
    btn.addEventListener('click', () => { ensureAudio(); sfx.tick(); startLevel(l.n); });
    wrap.appendChild(btn);
  });
}

// ---------- screens ----------
function show(id) {
  for (const s of ['menu', 'how', 'settings', 'pause', 'win', 'lost']) {
    $(s).classList.toggle('hidden', s !== id);
  }
  $('hud').classList.toggle('hidden', !(screen === 'play' || screen === 'win' || screen === 'lost'));
}
function toMenu() {
  screen = 'menu'; paused = false;
  buildCards();
  show('menu');
}
function startLevel(n) {
  level = levelByN(n);
  state = createState(n);
  screen = 'play'; paused = false;
  camAngleTarget = 0;
  buildWorld();
  refreshHUD();
  setReadout(`Orchard ${ROMAN[level.n - 1]}: cart ${level.quota} gold apples before dusk (${level.budget} moves).`);
  show(null);
  refreshPickRing();
}

// ---------- actions ----------
let keeperFrom = null; let keeperTo = null; let keeperT = 1;
let pickCycle = 0; // Tab cycles the Space target among adjacent trees
let busyUntil = 0;
function act(action) {
  if (screen !== 'play' || paused) return { ok: false };
  ensureAudio();
  const before = state;
  const res = applyAction(state, action);
  if (!res.ok) {
    setReadout(res.denial, true);
    sfx.denial();
    if (!settings.reduceShake) trauma = Math.min(1, trauma + 0.14);
    return res;
  }
  state = res.state;
  pickCycle = 0;
  const ev = res.event;
  if (ev.type === 'move') {
    keeperFrom = keeper.position.clone();
    keeperTo = cellToWorld(state.pos.x, state.pos.y);
    keeperT = 0;
    keeper.rotation.y = Math.atan2(action.dx, action.dy);
    sfx.step();
    setReadout('The rows shift underfoot; every apple ripens a step.');
  } else if (ev.type === 'wait') {
    setReadout('You wait, watching blush deepen toward gold.');
    sfx.tick();
  } else if (ev.type === 'pick') {
    const entry = appleMeshes.get(`${ev.tree}:${ev.appleIdx}`);
    const treePos = cellToWorld(level.trees[ev.tree].x, level.trees[ev.tree].y);
    if (entry) {
      const from = entry.holder.position.clone().add(treePos);
      from.y = entry.holder.userData.baseY;
      const to = keeper.position.clone(); to.y = 1.25; to.z -= 0.3;
      flyApple(from, to, ev.stage);
      burst(from, ev.ripe ? 16 : 8);
    }
    if (ev.ripe) {
      sfx.pickRipe();
      showBanner('Ripe gold!');
      setReadout(`Gold apple picked. Crate ${state.crate.length}/${level.crateCap}.`);
    } else {
      sfx.pickBruise();
      showBanner(ev.stage === 3 ? 'Overripe — bruised' : 'Too soon — bruised');
      setReadout(`That one is ${STAGES[ev.stage]} and bruises in the crate. ` +
        `The cart forgives ${level.maxBruised} bruised.`);
    }
    if (!settings.reduceShake) trauma = Math.min(1, trauma + 0.1);
  } else if (ev.type === 'unload') {
    sfx.thunk();
    const cartPos = cellToWorld(level.cart.x, level.cart.y); cartPos.y = 1.3;
    burst(cartPos, 12);
    setReadout(`Unloaded ${ev.ripe} gold${ev.bruised ? ` and ${ev.bruised} bruised` : ''}. ` +
      `Cart ${state.deliveredRipe}/${level.quota}.`);
    if (state.status === 'playing') showBanner(`${state.deliveredRipe} of ${level.quota} carted`);
  }
  const gust = (res.events || []).find((e) => e.type === 'gust');
  if (gust) {
    sfx.gust();
    showBanner(gust.fallen ? `Gust! ${gust.fallen} shaken down` : 'A gust rolls through');
    level.trees.forEach((t) => {
      const p = cellToWorld(t.x, t.y); p.y = 2.2; burst(p, 5);
    });
    if (gust.fallen) {
      setReadout(`The gust shook ${gust.fallen} hanging apple${gust.fallen > 1 ? 's' : ''} down. Fresh gold holds; hanging gold falls.`);
    }
  }
  refreshApples(); refreshCrate(); refreshCart(); refreshHUD(); refreshPickRing();
  if (state.status === 'won') {
    screen = 'win';
    const prev = ranks[level.n];
    if (!prev || state.rank < prev) { ranks[level.n] = state.rank; saveRanks(); }
    sfx.win();
    burst(keeper.position.clone().setY(1.8), 30);
    $('win-stamp').textContent = state.rank;
    $('win-title').textContent = 'The cart is full';
    $('win-line').textContent =
      `${level.name} harvested in ${state.moves} moves (par ${level.par})` +
      (state.deliveredBruised ? `, ${state.deliveredBruised} bruised forgiven` : ', not a bruise on the load') +
      `. Rank ${state.rank}.`;
    $('next-btn').textContent = level.n < LEVELS.length ? 'Next orchard' : 'Back to the sign-board';
    setTimeout(() => { if (screen === 'win') show('win'); }, 650);
  } else if (state.status === 'lost') {
    screen = 'lost';
    sfx.lose();
    const lines = {
      dusk: [`Dusk takes the rows`, `Dusk fell after ${level.budget} moves with ${state.deliveredRipe} of ${level.quota} gold carted. The fruit will keep till morning — the rank will not.`],
      bruised: ['The cart refuses the load', `Too much bruised fruit: ${state.deliveredBruised} delivered, ${level.maxBruised} forgiven. Pick gold, or not at all.`],
      bare: ['The rows are bare', 'No ripe fruit remains that can meet the quota. Watch the blush — gold lasts only three moves.'],
    };
    const [title, line] = lines[state.lostReason] || lines.dusk;
    $('lost-title').textContent = title;
    $('lost-line').textContent = line;
    setTimeout(() => { if (screen === 'lost') show('lost'); }, 650);
  }
  void before;
  return res;
}

function pickNearest() {
  const ti = pickNearestTarget();
  if (ti === null) {
    // Route through the sim for a named denial.
    return act({ type: 'pick', tree: 0 });
  }
  return act({ type: 'pick', tree: ti });
}

// One BFS step toward a goal cell (for click-to-walk).
function stepToward(goal) {
  const key = (x, y) => `${x},${y}`;
  const blocked = (x, y) =>
    x < 0 || y < 0 || x >= level.w || y >= level.h ||
    level.trees.some((t) => t.x === x && t.y === y) ||
    (level.cart.x === x && level.cart.y === y);
  const queue = [{ x: state.pos.x, y: state.pos.y, first: null }];
  const seen = new Set([key(state.pos.x, state.pos.y)]);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === goal.x && cur.y === goal.y) return cur.first;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (blocked(nx, ny) || seen.has(key(nx, ny))) continue;
      seen.add(key(nx, ny));
      queue.push({ x: nx, y: ny, first: cur.first || { type: 'move', dx, dy } });
    }
  }
  return null;
}

// ---------- input ----------
const KEY_DIRS = {
  w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1],
  a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};
function rotatedDir(dx, dy) {
  // Keep WASD screen-relative as the camera turns in quarter steps.
  const q = ((Math.round(camAngleTarget / (Math.PI / 2)) % 4) + 4) % 4;
  let [x, y] = [dx, dy];
  for (let i = 0; i < q; i++) [x, y] = [y, -x];
  return [x, y];
}
document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMute(); return; }
  if (screen === 'menu') {
    if (k === 'enter' || k === ' ') { ensureAudio(); startLevel(firstUnfinished()); }
    return;
  }
  if (k === 'escape') {
    if (!$('how').classList.contains('hidden') || !$('settings').classList.contains('hidden')) {
      show(screen === 'menu' ? 'menu' : null);
    } else if (screen === 'play') toMenu();
    return;
  }
  if (screen === 'lost' && (k === 'r' || k === 'enter')) { startLevel(level.n); return; }
  if (screen === 'win' && k === 'r') { startLevel(level.n); return; }
  if (screen === 'win' && k === 'enter') {
    if (level.n < LEVELS.length) startLevel(level.n + 1); else toMenu();
    return;
  }
  if (screen !== 'play') return;
  if (k === 'tab') {
    e.preventDefault();
    const targets = adjacentTargets();
    if (targets.length > 1) {
      pickCycle++;
      refreshPickRing();
      const tree = level.trees[pickNearestTarget()];
      const dir = tree.x > state.pos.x ? 'east' : tree.x < state.pos.x ? 'west'
        : tree.y > state.pos.y ? 'south' : 'north';
      setReadout(`Pick target: the ${dir} tree. Space picks from it.`);
    } else {
      setReadout(targets.length
        ? 'Only one tree is in reach — Tab has nothing to choose between.'
        : 'No tree in reach — stand beside one (cream pad) first.');
    }
    sfx.tick();
    return;
  }
  if (k === 'p') { togglePause(); return; }
  if (paused) return;
  if (KEY_DIRS[k]) {
    e.preventDefault();
    const [dx, dy] = rotatedDir(...KEY_DIRS[k]);
    act({ type: 'move', dx, dy });
  } else if (k === ' ') { e.preventDefault(); pickNearest(); }
  else if (k === 'enter' || k === 'u') act({ type: 'unload' });
  else if (k === '.') act({ type: 'wait' });
  else if (k === 'r') startLevel(level.n);
  else if (k === 'q') { camAngleTarget += Math.PI / 4; sfx.tick(); }
  else if (k === 'e') { camAngleTarget -= Math.PI / 4; sfx.tick(); }
});
function firstUnfinished() {
  const next = LEVELS.find((l) => !ranks[l.n]);
  return next ? next.n : 1;
}
function togglePause() {
  if (screen !== 'play') return;
  paused = !paused;
  show(paused ? 'pause' : null);
}
function toggleMute() {
  settings.sound = !settings.sound;
  $('set-sound').checked = settings.sound;
  saveSettings();
  setReadout(settings.sound ? 'Sound on — leaves, pops and crate-thunks.' : 'Muted. The rows go quiet.');
}

const raycaster = new THREE.Raycaster();
canvas.addEventListener('pointerdown', (e) => {
  if (screen !== 'play' || paused) return;
  ensureAudio();
  const ndc = new THREE.Vector2(
    (e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(worldGroup.children, true);
  for (const hit of hits) {
    let obj = hit.object;
    while (obj && obj !== worldGroup) {
      if (obj.userData.tree !== undefined) {
        const ti = obj.userData.tree;
        if (adjacent(state.pos, level.trees[ti])) act({ type: 'pick', tree: ti });
        else {
          // Step toward the nearest cell beside the tree.
          const t = level.trees[ti];
          const goals = [[1, 0], [-1, 0], [0, 1], [0, -1]]
            .map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy }))
            .filter((g) => g.x >= 0 && g.y >= 0 && g.x < level.w && g.y < level.h &&
              !level.trees.some((o) => o.x === g.x && o.y === g.y) &&
              !(level.cart.x === g.x && level.cart.y === g.y))
            .sort((a, b) => (Math.abs(a.x - state.pos.x) + Math.abs(a.y - state.pos.y)) -
              (Math.abs(b.x - state.pos.x) + Math.abs(b.y - state.pos.y)));
          const step = goals.length && stepToward(goals[0]);
          if (step) act(step);
        }
        return;
      }
      if (obj.userData.cart) {
        if (adjacent(state.pos, level.cart)) act({ type: 'unload' });
        else {
          const c = level.cart;
          const goals = [[1, 0], [-1, 0], [0, 1], [0, -1]]
            .map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }))
            .filter((g) => g.x >= 0 && g.y >= 0 && g.x < level.w && g.y < level.h &&
              !level.trees.some((o) => o.x === g.x && o.y === g.y));
          const step = goals.length && stepToward(goals[0]);
          if (step) act(step);
        }
        return;
      }
      if (obj.userData.cell) {
        const cell = obj.userData.cell;
        if (cell.x === state.pos.x && cell.y === state.pos.y) return;
        const step = stepToward(cell);
        if (step) act(step);
        return;
      }
      obj = obj.parent;
    }
  }
});

// ---------- buttons ----------
$('play-btn').addEventListener('click', () => { ensureAudio(); sfx.tick(); startLevel(firstUnfinished()); });
$('how-btn').addEventListener('click', () => { ensureAudio(); sfx.tick(); show('how'); });
$('settings-btn').addEventListener('click', () => { ensureAudio(); sfx.tick(); show('settings'); });
document.querySelectorAll('.close-btn').forEach((b) =>
  b.addEventListener('click', () => { sfx.tick(); show(screen === 'menu' ? 'menu' : null); }));
$('pick-btn').addEventListener('click', () => pickNearest());
$('unload-btn').addEventListener('click', () => act({ type: 'unload' }));
$('wait-btn').addEventListener('click', () => act({ type: 'wait' }));
$('restart-btn').addEventListener('click', () => { if (screen === 'play') startLevel(level.n); });
$('pause-btn').addEventListener('click', togglePause);
$('mute-btn').addEventListener('click', toggleMute);
$('menu-btn').addEventListener('click', toMenu);
$('resume-btn').addEventListener('click', togglePause);
$('pause-menu-btn').addEventListener('click', toMenu);
$('win-menu-btn').addEventListener('click', toMenu);
$('lost-menu-btn').addEventListener('click', toMenu);
$('retry-btn').addEventListener('click', () => startLevel(level.n));
$('next-btn').addEventListener('click', () => {
  if (level.n < LEVELS.length) startLevel(level.n + 1); else toMenu();
});
document.querySelectorAll('button').forEach((b) =>
  b.addEventListener('mouseenter', () => { if (audioCtx) sfx.tick(); }));

// Settings wiring.
$('set-sound').checked = settings.sound;
$('set-volume').value = settings.volume;
$('set-shake').checked = settings.reduceShake;
$('set-flash').checked = settings.reduceFlash;
$('set-sound').addEventListener('change', (e) => { settings.sound = e.target.checked; saveSettings(); });
$('set-volume').addEventListener('input', (e) => { settings.volume = Number(e.target.value); saveSettings(); });
$('set-shake').addEventListener('change', (e) => { settings.reduceShake = e.target.checked; saveSettings(); });
$('set-flash').addEventListener('change', (e) => { settings.reduceFlash = e.target.checked; saveSettings(); });

// ---------- resize + main loop ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let lastT = performance.now();
let elapsed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (contextLost) return;
  if (!paused) elapsed += dt;
  // Camera: gentle menu sway, Q/E quarter-turns in play.
  camAngle += (camAngleTarget - camAngle) * Math.min(1, dt * 5);
  const sway = screen === 'menu' ? Math.sin(elapsed * 0.16) * 0.14 : 0;
  const ang = camAngle + sway;
  const span = Math.max(level.w, level.h) * CELL;
  const aspect = innerWidth / innerHeight;
  // Portrait: pull back with grid width so wide orchards
  // (VI is 9 across) never clip east/west (M2 size sweep).
  const dist = (screen === 'menu' ? Math.max(span, 14.5) : span) * (aspect < 0.8
    ? 1.8 * Math.max(1, level.w / 7)
    : aspect < 1.3 ? 1.45 : 1.2);
  const height = dist * (aspect < 0.8 ? 0.72 : 0.52);
  trauma = Math.max(0, trauma - dt * 1.8);
  const shake = settings.reduceShake ? 0 : trauma * trauma * 0.22;
  camera.position.set(
    Math.sin(ang) * dist + (Math.random() - 0.5) * shake,
    height + (Math.random() - 0.5) * shake,
    Math.cos(ang) * dist);
  // Frame the rows right of the harvest card and low in the
  // shot, so sky, hills and sun read above them (M5); the
  // offset rotates with Q/E so turning keeps the framing.
  const off = screen === 'menu' ? [-3.2, -1.0] : [-1.15, -1.05];
  const ox = off[0] * Math.cos(ang) + off[1] * Math.sin(ang);
  const oz = -off[0] * Math.sin(ang) + off[1] * Math.cos(ang);
  camera.lookAt(ox, 0.75, oz);
  // Keeper step tween + idle bob.
  if (keeper) {
    if (keeperT < 1 && keeperFrom && keeperTo) {
      keeperT = Math.min(1, keeperT + dt * 4.2);
      const e = 1 - Math.pow(1 - keeperT, 3);
      keeper.position.lerpVectors(keeperFrom, keeperTo, e);
      keeper.position.y = Math.sin(keeperT * Math.PI) * 0.09;
    } else {
      keeper.position.y = Math.sin(elapsed * 2.1) * 0.02;
    }
  }
  // Foliage sway + ripe apple pulse.
  for (const f of foliageGroups) {
    f.group.rotation.z = Math.sin(elapsed * 0.9 + f.phase) * 0.022;
    f.group.rotation.x = Math.cos(elapsed * 0.7 + f.phase) * 0.016;
    // Fade the canopy when the keeper stands behind it (north
    // or beside), so he never vanishes into the leaves.
    const behind = f.tree && Math.abs(state.pos.x - f.tree.x) <= 1 &&
      state.pos.y <= f.tree.y && !(state.pos.x === f.tree.x && state.pos.y === f.tree.y);
    const target = behind ? 0.45 : 1;
    for (const m of f.mats || []) m.opacity += (target - m.opacity) * Math.min(1, dt * 8);
  }
  if (pickArrow && pickArrow.visible) {
    pickArrow.position.y = 3.6 + Math.sin(elapsed * 4) * 0.12;
  }
  for (const entry of appleMeshes.values()) {
    if (!entry.holder.visible) continue;
    const stage = stageAt(entry.apple, state.moves);
    if (stage === 2 && !settings.reduceFlash) {
      const s = 1.3 + Math.sin(elapsed * 5) * 0.08;
      entry.mesh.scale.setScalar(s);
    }
  }
  // Wasps hover their patrol cells; where the rule binds, a
  // red danger ring marks the cell and a ghost the next one.
  waspMeshes.forEach((mesh, i) => {
    const cell = waspAt(level, level.wasps[i], state.moves);
    const p = cellToWorld(cell.x, cell.y);
    mesh.position.lerp(new THREE.Vector3(
      p.x, 1.12 + Math.sin(elapsed * 6.3 + i * 2) * 0.06, p.z), Math.min(1, dt * 9));
    mesh.rotation.y = elapsed * 2.2 + i;
    if (waspRings[i]) {
      waspRings[i].position.set(p.x, 0.09, p.z);
      const pulse = 1 + Math.sin(elapsed * 5 + i) * 0.07;
      waspRings[i].scale.setScalar(pulse);
    }
    if (waspNextRings[i]) {
      const next = waspAt(level, level.wasps[i], state.moves + 1);
      const np = cellToWorld(next.x, next.y);
      waspNextRings[i].position.set(np.x, 0.09, np.z);
      waspNextRings[i].scale.setScalar(1 + Math.sin(elapsed * 5 + i) * 0.1);
      if (waspGhosts[i]) {
        waspGhosts[i].position.set(np.x, 1.12 + Math.sin(elapsed * 6.3 + i * 2) * 0.06, np.z);
        waspGhosts[i].rotation.y = elapsed * 2.2 + i;
      }
    }
  });
  for (const cl of clouds) {
    cl.position.x += cl.userData.speed * dt;
    if (cl.position.x > 62) cl.position.x = -62;
  }
  for (const bird of birds) {
    bird.position.x += bird.userData.speed * dt;
    bird.position.y += Math.sin(elapsed * 7 + bird.userData.phase) * dt * 0.35;
    bird.children.forEach((w, wi) => {
      w.rotation.z = (wi ? 1 : -1) * (0.25 + Math.sin(elapsed * 9 + bird.userData.phase) * 0.45);
    });
    if (bird.position.x > 55) bird.position.x = -55;
  }
  if (motes) {
    motes.rotation.y = elapsed * 0.016;
    motes.position.y = Math.sin(elapsed * 0.6) * 0.14;
  }
  // Particles.
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    p.vel.y -= 3.4 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.x += p.spin * dt;
    p.mesh.rotation.z += p.spin * 0.7 * dt;
    if (p.life > p.ttl) { scene.remove(p.mesh); particles.splice(i, 1); }
  }
  // Flying apples arc into the crate.
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    f.t = Math.min(1, f.t + dt * 2.6);
    f.mesh.position.lerpVectors(f.from, f.to, f.t);
    f.mesh.position.y += Math.sin(f.t * Math.PI) * 0.85;
    if (f.t >= 1) { scene.remove(f.mesh); flyers.splice(i, 1); refreshCrate(); }
  }
  renderer.render(scene, camera);
}

// ---------- boot + test hook ----------
buildWorld();
buildCards();
refreshHUD();
const deepLevel = Number(params.get('level'));
if (deepLevel >= 1 && deepLevel <= LEVELS.length) startLevel(deepLevel);
else show('menu');
requestAnimationFrame(frame);

window.__orchard = {
  version: VERSION,
  act: (action) => act(action),
  start: (n) => startLevel(n),
  state: () => ({
    version: VERSION,
    screen,
    level: level.n,
    moves: state.moves,
    par: level.par,
    budget: level.budget,
    quota: level.quota,
    pos: { ...state.pos },
    crate: state.crate.length,
    crateRipe: state.crate.filter((c) => c.ripe).length,
    deliveredRipe: state.deliveredRipe,
    deliveredBruised: state.deliveredBruised,
    status: state.status,
    lostReason: state.lostReason,
    rank: state.rank,
    readout: $('readout').textContent,
    sealedChips: document.querySelectorAll('#rule-chips .chip.sealed').length,
    liveChips: document.querySelectorAll('#rule-chips .chip.live').length,
    besideCart: adjacent(state.pos, level.cart),
    gustIn: level.rules && level.rules.wind
      ? level.gustEvery - (state.moves % level.gustEvery) : null,
    pickReadout: $('pick-readout').textContent,
    pickTarget: pickNearestTarget(),
    cartPile: cartApples ? cartApples.children.length : 0,
  }),
};
void busyUntil;
