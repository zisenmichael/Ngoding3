import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = id => document.getElementById(id), V = THREE.Vector3;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.FogExp2(0, 0.018);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 200);
camera.rotation.order = 'YXZ';
scene.add(camera);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.4, 0.85));
composer.addPass(new OutputPass());
const resize = () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
};
addEventListener('resize', resize); resize();

const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x3a2f22, 1);
const sun = new THREE.DirectionalLight(0xffe2b8, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, far: 150 });
sun.shadow.bias = -0.0005;
const torch = new THREE.SpotLight(0xfff1d6, 0, 35, 0.5, 0.5, 1);
torch.target.position.set(0, 0, -1);
camera.add(torch, torch.target);
scene.add(hemi, sun);

function texture(base, repeat, bricks) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() < 0.5 ? '#0003' : '#fff2';
    g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 4, 1 + Math.random() * 4);
  }
  if (bricks) { g.fillStyle = '#0008';
    for (let y = 0; y < 512; y += 64) { g.fillRect(0, y, 512, 5); for (let x = (y / 64 % 2) * 64; x < 512; x += 128) g.fillRect(x, y, 5, 64); } }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
function mesh(geo, m, x = 0, y = 0, z = 0, parent = scene) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true; parent.add(o); return o;
}
const soil = texture('#4a4a35', 30), brick = texture('#8a7568', 2, true);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d')); return new THREE.CanvasTexture(c);
}
const puddles = canvasTex(512, g => {
  g.fillStyle = '#aaa'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#080808'; g.filter = 'blur(6px)';
  for (let i = 0; i < 45; i++) { g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 8 + Math.random() * 30, 5 + Math.random() * 18, Math.random() * 3, 0, 7); g.fill(); }
});
puddles.wrapS = puddles.wrapT = THREE.RepeatWrapping; puddles.repeat.set(5, 5);
const wet = mat(0x8a8a80, { map: soil, bumpMap: soil, bumpScale: 2, roughness: 1, roughnessMap: puddles, metalness: 0.25, envMap: env });
mesh(new THREE.PlaneGeometry(220, 220), wet).rotation.x = -Math.PI / 2;

const orb = (inner, outer) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, depthWrite: false, map: canvasTex(256, g => {
    const r = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    r.addColorStop(0, '#fff'); r.addColorStop(0.3, inner); r.addColorStop(0.42, outer); r.addColorStop(1, '#0000');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) { const a = Math.random() * 7, d = Math.random() * 34; g.fillStyle = '#c8741030'; g.beginPath(); g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + Math.random() * 6, 0, 7); g.fill(); }
  }) }));
  s.scale.set(40, 40, 1); scene.add(s); return s;
};
const sunOrb = orb('#ffe38a', '#ff9a2e99'), moonOrb = orb('#dfe8ff', '#6f86c455');

const rainPos = new Float32Array(1500 * 6);
for (let i = 0; i < rainPos.length; i += 6) {
  const x = Math.random() * 40 - 20, y = Math.random() * 15, z = Math.random() * 40 - 20;
  rainPos.set([x, y, z, x, y + 0.45, z], i);
}
const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(rainPos, 3)),
  new THREE.LineBasicMaterial({ color: 0x9fb8d8, transparent: true, opacity: 0.35 }));
rain.frustumCulled = false; scene.add(rain);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const solids = [];
let walls = [], built = false;
const trunks = [];
const windows = lit => {
  const t = canvasTex(256, g => {
    g.fillStyle = lit ? '#000' : '#8d8a86'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = lit ? ((x * 3 + y * 5) % 7 < 2 ? '#ffc66b' : '#000') : '#1d2b3a';
      g.fillRect(x * 64 + 14, y * 64 + 12, 36, 42);
    }
  });
  t.colorSpace = THREE.SRGBColorSpace; return t;
};
const facade = [0x9a6a55, 0x8b939c, 0xb0a184].map(c => mat(c, { map: windows(), emissive: 0xffffff, emissiveMap: windows(true), roughness: 0.5, envMap: env, envMapIntensity: 0.3 }));
function building(x, z, w, d, h, i) {
  const o = mesh(box(w, h, d), facade[i % 3], x, h / 2, z);
  mesh(box(w + 0.4, 0.4, d + 0.4), mat(0x33302d), x, h + 0.2, z);
  mesh(box(1.3, 2.2, 0.1), mat(0x2b1d14), x, 1.1, z + d / 2 + 0.05);
  return o;
}
function build() {
  built = true;
  walls.forEach(([x, z, w, d, h], i) => solids.push(building(x, z, w, d, h * 1.5, i)));
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; building(Math.cos(a) * 75, Math.sin(a) * 75, 8, 8, 10 + i * 7 % 17, i); }
  const n = 220, m = new THREE.Object3D();
  const set = (geo, material, count) => { const o = new THREE.InstancedMesh(geo, material, count); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
  const trunk = set(new THREE.CylinderGeometry(0.18, 0.3, 3, 8), mat(0x4a3424), n);
  const leaves = set(new THREE.IcosahedronGeometry(1.3, 1), mat(0xffffff, { flatShading: true }), n * 3);
  const free = (x, z) => Math.hypot(x, z) > 14 && !walls.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + 2 && Math.abs(z - b) < d / 2 + 2);
  for (let i = 0; i < n;) {
    const x = Math.random() * 130 - 65, z = Math.random() * 130 - 65, k = 0.7 + Math.random() * 0.8;
    if (!free(x, z)) continue;
    m.position.set(x, 1.5 * k, z); m.scale.setScalar(k); m.updateMatrix(); trunk.setMatrixAt(i, m.matrix);
    for (let j = 0; j < 3; j++) {
      m.position.set(x + (j - 1) * 0.5 * k, (3.3 + j % 2 * 0.9) * k, z + Math.random() - 0.5); m.updateMatrix();
      leaves.setMatrixAt(i * 3 + j, m.matrix); leaves.setColorAt(i * 3 + j, new THREE.Color().setHSL(0.25 + Math.random() * 0.1, 0.45, 0.2 + Math.random() * 0.1));
    }
    trunks.push([x, z]); i++;
  }
  solids.push(trunk);
  const grass = set(new THREE.ConeGeometry(0.06, 0.45, 3), mat(0x5f7f35), 4000); grass.castShadow = false;
  for (let i = 0; i < 4000; i++) { m.position.set(Math.random() * 110 - 55, 0.2, Math.random() * 110 - 55); m.scale.setScalar(0.5 + Math.random()); m.updateMatrix(); grass.setMatrixAt(i, m.matrix); }
}

const dustPos = new Float32Array(900).map((_, i) => i % 3 === 1 ? Math.random() * 6 : (Math.random() - 0.5) * 50);
const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dustPos, 3)),
  new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.04, transparent: true, opacity: 0.6 }));
scene.add(dust);
const sparks = [];
function burst(at, color) {
  for (let i = 0; i < 12; i++) {
    const s = mesh(box(0.06, 0.06, 0.06), new THREE.MeshBasicMaterial({ color }), at.x, at.y, at.z);
    s.userData = { v: new V().randomDirection().multiplyScalar(3), life: 0.4 };
    sparks.push(s);
  }
}

const gun = new THREE.Group(), metal = mat(0x2a2d31, { metalness: 0.8, roughness: 0.35 });
mesh(box(0.09, 0.11, 0.5), metal, 0, 0, 0, gun);
mesh(box(0.07, 0.2, 0.1), metal, 0, -0.13, 0.15, gun);
const flash = mesh(new THREE.SphereGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0xffc36b }), 0, 0.01, -0.3, gun);
const flashLight = new THREE.PointLight(0xffaa33, 0, 12);
flash.add(flashLight); flash.visible = false;
camera.add(gun);

let audio;
function beep(freq, dur, type = 'square', vol = 0.08) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq / 4, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
}

const pick = a => a[Math.random() * a.length | 0];
const ball = r => new THREE.SphereGeometry(r, 12, 10);
function humanoid(skin, shirt, zombie) {
  const g = new THREE.Group(), s = mat(skin, { roughness: 0.6 }), c = mat(shirt), dark = mat(0x1b1714);
  const hair = mat(pick([0x120d0a, 0x5a3418, 0xc99a4b, 0x8b1e1e, 0x9a9a9a]));
  const add = (geo, m, x, y, z, parent = g) => mesh(geo, m, x, y, z, parent);
  add(new THREE.CapsuleGeometry(0.28, 0.4, 6, 12), c, 0, 1.15, 0);
  add(box(0.58, 0.1, 0.42), dark, 0, 0.85, 0);
  add(ball(0.22), s, 0, 1.73, 0);
  const eye = new THREE.MeshBasicMaterial({ color: zombie ? 0xff5522 : 0x101820 });
  for (const x of [-0.08, 0.08]) {
    add(ball(0.035), eye, x, 1.76, 0.2);
    add(box(0.09, 0.022, 0.03), hair, x, 1.82, 0.2).rotation.z = zombie ? x * 4 : -x;
  }
  add(ball(0.035), s, 0, 1.71, 0.22);
  add(box(0.11, zombie ? 0.07 : 0.025, 0.03), mat(0x4a1010), 0, 1.63, 0.19);
  const style = pick(['short', 'long', 'cap', 'mohawk']);
  if (style === 'mohawk') add(box(0.07, 0.14, 0.34), hair, 0, 1.95, 0);
  else add(new THREE.SphereGeometry(0.235, 16, 8, 0, 7, 0, 1.2), style === 'cap' ? c : hair, 0, 1.75, -0.01);
  if (style === 'long') add(box(0.4, 0.38, 0.12), hair, 0, 1.64, -0.17);
  if (style === 'cap') add(box(0.24, 0.03, 0.18), c, 0, 1.85, 0.24);
  if (!zombie) {
    add(box(0.46, 0.42, 0.62), mat(pick([0x2f3b2a, 0x3a2f26, 0x202a3a])), 0, 1.18, 0);
    add(box(0.36, 0.45, 0.2), mat(pick([0x6b4f2a, 0x333a40])), 0, 1.2, -0.36);
  }
  const limb = (x, y, arm) => {
    const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p);
    add(new THREE.CapsuleGeometry(arm ? 0.085 : 0.11, 0.55, 4, 8), arm ? c : dark, 0, -0.33, 0, p);
    if (arm) { add(ball(0.09), s, 0, -0.72, 0, p); add(box(0.04, 0.1, 0.04), s, x < 0 ? 0.08 : -0.08, -0.7, 0.04, p); }
    else add(box(0.2, 0.14, 0.32), mat(0x2a1c12), 0, -0.73, 0.06, p);
    return p;
  };
  g.userData.limbs = [limb(-0.15, 0.8), limb(0.15, 0.8), limb(-0.4, 1.45, true), limb(0.4, 1.45, true)];
  g.scale.setScalar(0.92 + Math.random() * 0.18);
  scene.add(g); return g;
}

const WEAPONS = [
  { id: 'pistol', name: 'Pistol', mag: 12, rate: 0.25, reload: 1, pellets: 1, spread: 0, len: 0.7, dmg: 25 },
  { id: 'shotgun', name: 'Shotgun', mag: 6, rate: 0.8, reload: 1.8, pellets: 7, spread: 0.07, len: 1.3, dmg: 18 },
  { id: 'rifle', name: 'Senapan serbu', mag: 30, rate: 0.11, reload: 1.6, pellets: 1, spread: 0.02, len: 1.25, auto: true, dmg: 28 },
  { id: 'sniper', name: 'Sniper', mag: 5, rate: 1.2, reload: 2.2, pellets: 1, spread: 0, len: 1.8, dmg: 120 }
];
const BUILDS = [['barricade', 'Barikade', 3, 0.6, 1.1, 3], ['wall', 'Tembok', 4, 0.8, 2.6, 6], ['turret', 'Menara tembak', 1, 1, 1.4, 12]];
let weapon = 0, ammos = [], building_ = false, kind = 0, rot = 0, firing = false;
const builds = new Map();
const ghost = mesh(box(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x66ff99, transparent: true, opacity: 0.35 }));
ghost.visible = ghost.castShadow = false;
const skinMat = mat(0xd9a47c);
mesh(ball(0.06), skinMat, 0, -0.14, 0.17, gun); mesh(ball(0.055), skinMat, -0.03, -0.08, -0.12, gun);
const scope = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), metal, 0, 0.1, 0, gun); scope.rotation.x = Math.PI / 2;
const others = new Map(), bots = new Map(), zombies = new Map(), loot = new Map();
const COLORS = { Medkit: 0xef4444, WaterBottle: 0x22c5e8, Food: 0x84cc16, Backpack: 0xf59e0b };
const NAMES = { Medkit: 'Kotak P3K', WaterBottle: 'Botol air', Food: 'Makanan', Backpack: 'Tas ransel' };

function sync(map, list, make, set) {
  const ids = new Set(list.map(e => e.id));
  for (const [id, o] of map) if (!ids.has(id)) { if (map === zombies) burst(o.position.clone().setY(1), 0x8b1010); scene.remove(o); map.delete(id); }
  for (const e of list) {
    if (!map.has(e.id)) { const o = make(e); o.position.set(e.x, o.position.y, e.z); map.set(e.id, o); }
    set?.(map.get(e.id), e);
  }
}

const player = { pos: new V(0, 1.7, 0), yaw: 0, pitch: 0 };
let session, me, events = [], need, reload = 0, cool = 0, kick = 0, step = 0, time = 8, starve = 0;
const keys = {};

// ==========================================
// SERVER P2P (PEERJS) PENGGANTI PHP
// ==========================================
let peer = null, hostConn = null, guestConns = new Map();
let isHost = false, gameState = null, nextWaveAt = 0, idCounter = 1;
const uid = (p) => `${p}${idCounter++}`;
const PEER_PREFIX = 'malam-terakhir-room-';

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = ''; for (let i = 0; i < 5; i++) s += chars[Math.random() * chars.length | 0];
  return s;
}

function makeWalls() {
  const w = [];
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
    const dist = 22 + Math.random() * 24;
    w.push([Math.cos(a) * dist, Math.sin(a) * dist, 5 + Math.random() * 4, 5 + Math.random() * 4, 3 + Math.random() * 4]);
  }
  return w;
}

function spawnLoot(n = 6) {
  const types = ['Medkit', 'WaterBottle', 'Food', 'Backpack'];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = 8 + Math.random() * 26;
    gameState.loot.push({ id: uid('l'), type: pick(types), x: Math.cos(a) * d, z: Math.sin(a) * d });
  }
}

function spawnWave() {
  gameState.wave++;
  const count = 4 + gameState.wave * 2;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, d = 32 + Math.random() * 14;
    gameState.zombies.push({
      id: uid('z'), x: Math.cos(a) * d, z: Math.sin(a) * d,
      hp: 50 + gameState.wave * 15, spd: 2.2 + Math.min(2.2, gameState.wave * 0.15), hitAt: 0
    });
  }
  spawnLoot(4);
}

function makePlayer(name) {
  return { name: (name || 'Pemain').slice(0, 14), x: 0, z: 0, yaw: 0, hp: 100, score: 0, wood: 20, max: 6, inv: ['Medkit', 'WaterBottle', 'Food'], shot: 0 };
}

function initHostState(room, hostName) {
  gameState = {
    room, time: 8, wave: 0, walls: makeWalls(),
    players: { host: makePlayer(hostName) },
    zombies: [],
    bots: [
      { id: 'b1', x: 3, z: 3, yaw: 0, shot: 0, cd: 0 },
      { id: 'b2', x: -3, z: 3, yaw: 0, shot: 0, cd: 0 }
    ],
    builds: [], loot: []
  };
  spawnLoot(8);
  nextWaveAt = performance.now() + 2000;
}

function processEvents(pid, evts) {
  const p = gameState.players[pid];
  if (!p || !evts?.length) return [];
  const used = [];
  for (const ev of evts) {
    if (ev.t === 'pick') {
      const idx = gameState.loot.findIndex(l => l.id === ev.id);
      if (idx >= 0) {
        const l = gameState.loot[idx];
        if (l.type === 'Backpack') { p.max += 4; gameState.loot.splice(idx, 1); }
        else if (p.inv.length < p.max) { p.inv.push(l.type); gameState.loot.splice(idx, 1); }
      }
    } else if (ev.t === 'use') {
      const i = p.inv.indexOf(ev.id);
      if (i >= 0) {
        p.inv.splice(i, 1);
        if (ev.id === 'Medkit') p.hp = Math.min(100, p.hp + 50);
        used.push(ev.id);
      }
    } else if (ev.t === 'starve') {
      p.hp = Math.max(0, p.hp - 3);
    } else if (ev.t === 'shot') {
      p.shot++;
      const w = WEAPONS.find(x => x.id === ev.w) || WEAPONS[0];
      for (const zid of ev.hits || []) {
        const z = gameState.zombies.find(x => x.id === zid);
        if (z) {
          z.hp -= w.dmg;
          if (z.hp <= 0) { p.score += 10; p.wood += 2; }
        }
      }
      gameState.zombies = gameState.zombies.filter(z => z.hp > 0);
    } else if (ev.t === 'build') {
      const b = BUILDS.find(x => x[0] === ev.k);
      if (b && p.wood >= b[5]) {
        p.wood -= b[5];
        const w = ev.r ? b[3] : b[2], d = ev.r ? b[2] : b[3];
        gameState.builds.push({ id: uid('bd'), k: ev.k, x: ev.x, z: ev.z, box: [ev.x, ev.z, w, d], a: 0, shot: 0, cd: 0 });
      }
    }
  }
  return used;
}

function tickHost(dtSec, nowMs) {
  if (!gameState) return;
  gameState.time = (gameState.time + dtSec * 0.12) % 24;
  if (!gameState.zombies.length) {
    if (!nextWaveAt) nextWaveAt = nowMs + 4000;
    else if (nowMs >= nextWaveAt) { nextWaveAt = 0; spawnWave(); }
  }
  const alivePlayers = Object.values(gameState.players).filter(p => p.hp > 0);
  // Zombie AI
  for (const z of gameState.zombies) {
    let target = null, best = Infinity;
    for (const p of alivePlayers) {
      const d = Math.hypot(p.x - z.x, p.z - z.z);
      if (d < best) { best = d; target = p; }
    }
    if (!target) continue;
    const dx = target.x - z.x, dz = target.z - z.z, d = Math.hypot(dx, dz) || 1;
    if (d > 1.2) { z.x += (dx / d) * z.spd * dtSec; z.z += (dz / d) * z.spd * dtSec; }
    else if (nowMs - z.hitAt > 1100) { z.hitAt = nowMs; target.hp = Math.max(0, target.hp - 10); }
  }
  // Bot AI
  for (const b of gameState.bots) {
    let target = null, best = 24;
    for (const z of gameState.zombies) {
      const d = Math.hypot(z.x - b.x, z.z - b.z);
      if (d < best) { best = d; target = z; }
    }
    if (target) {
      b.yaw = Math.atan2(target.x - b.x, target.z - b.z) + Math.PI;
      b.cd -= dtSec;
      if (b.cd <= 0) {
        b.cd = 0.85; b.shot++; target.hp -= 20;
        if (target.hp <= 0) gameState.zombies = gameState.zombies.filter(x => x.id !== target.id);
      }
    }
  }
  // Turret AI
  for (const bd of gameState.builds) {
    if (bd.k !== 'turret') continue;
    let target = null, best = 20;
    for (const z of gameState.zombies) {
      const d = Math.hypot(z.x - bd.x, z.z - bd.z);
      if (d < best) { best = d; target = z; }
    }
    if (target) {
      bd.a = Math.atan2(target.x - bd.x, target.z - bd.z);
      bd.cd -= dtSec;
      if (bd.cd <= 0) {
        bd.cd = 0.45; bd.shot++; target.hp -= 22;
        if (target.hp <= 0) gameState.zombies = gameState.zombies.filter(x => x.id !== target.id);
      }
    }
  }
}

function apply(s) {
  const prev = me;
  me = s.players[session.pid]; if (!me) return;
  time = s.time;
  if (prev && me.hp < prev.hp) { $('hurt').style.opacity = 1; setTimeout(() => $('hurt').style.opacity = 0, 200); }
  s.used?.forEach(t => { if (t === 'WaterBottle') need.thirst = Math.min(100, need.thirst + 40); if (t === 'Food') need.hunger = Math.min(100, need.hunger + 40); beep(600, 0.2, 'sine'); });
  sync(zombies, s.zombies, () => humanoid(pick([0x7d9c6a, 0x8a8f7a, 0x6b8c80]), pick([0x3d332d, 0x4b2f33, 0x2f3a3d]), true), (o, e) => o.userData.to = e);
  sync(others, Object.entries(s.players).filter(([id, p]) => id !== session.pid && p.hp > 0).map(([id, p]) => ({ id, ...p })),
    p => {
      const o = humanoid(0xd9a47c, 0x2f6fb5), c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const g = c.getContext('2d'); g.font = 'bold 32px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(p.name, 128, 40);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
      label.position.y = 2.2; label.scale.set(1.6, 0.4, 1); o.add(label); return o;
    },
    (o, e) => { o.userData.to = e; if (o.userData.shot < e.shot) beep(150, 0.1, 'square', 0.03); o.userData.shot = e.shot; });
  sync(bots, s.bots, () => {
    const o = humanoid(pick([0xd9a47c, 0x8d5a3a, 0xf0c4a0]), pick([0x4d6b3a, 0x7a3b3b, 0x3b5a7a]));
    mesh(box(0.1, 0.12, 0.7), metal, 0.25, 1.2, 0.4, o); return o;
  }, (o, e) => {
    o.userData.to = e;
    if (o.userData.shot < e.shot) { beep(180, 0.08, 'square', 0.03); burst(o.localToWorld(new V(0.25, 1.2, 0.8)), 0xffc36b); }
    o.userData.shot = e.shot;
  });
  sync(builds, s.builds, e => {
    const b = BUILDS.find(b => b[0] === e.k), [, , w, d] = e.box, o = new THREE.Group();
    const wood = mat(e.k === 'wall' ? 0x777a80 : 0x8a5a2b, { map: brick });
    if (e.k === 'turret') {
      mesh(new THREE.CylinderGeometry(0.35, 0.55, 1, 10), wood, 0, 0.5, 0, o);
      const head = new THREE.Group(); head.position.y = 1.2; o.add(head);
      mesh(box(0.5, 0.35, 0.5), metal, 0, 0, 0, head); mesh(box(0.1, 0.1, 0.8), metal, 0, 0, 0.55, head);
      o.userData.head = head;
    } else mesh(box(w, b[4], d), wood, 0, b[4] / 2, 0, o);
    o.userData.box = e.box; scene.add(o); return o;
  }, (o, e) => {
    const u = o.userData; if (!u.head) return;
    u.head.rotation.y = e.a;
    if (u.shot < e.shot) { beep(300, 0.07, 'square', 0.03); burst(o.localToWorld(new V(Math.sin(e.a), 1.2, Math.cos(e.a))), 0xffc36b); }
    u.shot = e.shot;
  });
  sync(loot, s.loot, e => {
    const o = mesh(box(0.55, 0.45, 0.55), mat(COLORS[e.type], { emissive: COLORS[e.type], emissiveIntensity: 0.6 }), 0, 0.5, 0);
    o.userData = e; return o;
  });
  $('top').textContent = s.zombies.length ? `Gelombang ${s.wave}, sisa ${s.zombies.length} zombie` : 'Bersiap, gelombang berikutnya datang';
  $('team').textContent = `Room ${session.room}\n` + Object.values(s.players).sort((a, b) => b.score - a.score)
    .map(p => `${p.name}  ${p.score}${p.hp > 0 ? '' : ' (tumbang)'}`).join('\n');
  if (me.hp <= 0) end(`Kamu tumbang di gelombang ${s.wave} dengan skor ${me.score}. Masuk lagi dengan kode ${session.room}.`);
}

function startSession(room, pid, initialState) {
  walls = initialState.walls;
  if (!built) build();
  session = { room, pid };
  $('code').value = room;
  player.pos.set(0, 1.7, 0); me = null; events = []; ammos = WEAPONS.map(w => w.mag); weapon = 0; reload = 0; building_ = firing = false;
  need = { hunger: 100, thirst: 100, stamina: 100 };
  apply(initialState);
  $('hud').hidden = false; menu(true); lock();
  loop(session);
}

let lastTick = performance.now();
function loop(s) {
  if (session !== s) return;
  const now = performance.now(), dt = Math.min((now - lastTick) / 1000, 0.25); lastTick = now;
  const sent = events.splice(0, 12);

  if (isHost && gameState) {
    const hp = gameState.players.host;
    if (hp) { hp.x = player.pos.x; hp.z = player.pos.z; hp.yaw = player.yaw; }
    const used = processEvents('host', sent);
    tickHost(dt, now);
    apply({ ...gameState, used });
    for (const [cid, conn] of guestConns) {
      if (conn.open) conn.send({ t: 'state', state: { ...gameState, used: conn._used || [] } });
      conn._used = [];
    }
  } else if (hostConn && hostConn.open) {
    hostConn.send({ t: 'sync', pid: session.pid, x: player.pos.x, z: player.pos.z, yaw: player.yaw, events: sent });
  }
  setTimeout(() => loop(s), 100);
}

function enter(a) {
  audio ||= new AudioContext();
  const name = $('name').value.trim() || 'Pemain';
  if (peer) { peer.destroy(); peer = null; }
  guestConns.clear(); hostConn = null;

  if (a === 'create') {
    const room = makeRoomCode();
    isHost = true;
    $('msg').textContent = 'Membuat room...';
    peer = new Peer(PEER_PREFIX + room);
    peer.on('open', () => {
      initHostState(room, name);
      startSession(room, 'host', gameState);
    });
    peer.on('connection', conn => {
      const pid = uid('p');
      conn.on('data', msg => {
        if (msg.t === 'join') {
          gameState.players[pid] = makePlayer(msg.name);
          guestConns.set(pid, conn);
          conn.send({ t: 'init', room, pid, state: gameState });
        } else if (msg.t === 'sync' && gameState.players[msg.pid]) {
          const p = gameState.players[msg.pid];
          p.x = msg.x; p.z = msg.z; p.yaw = msg.yaw;
          conn._used = [...(conn._used || []), ...processEvents(msg.pid, msg.events)];
        } else if (msg.t === 'leave') {
          delete gameState.players[msg.pid]; guestConns.delete(msg.pid);
        }
      });
      conn.on('close', () => { delete gameState.players[pid]; guestConns.delete(pid); });
    });
    peer.on('error', e => $('msg').textContent = 'Gagal membuat room: ' + e.type);
  } else {
    const room = $('code').value.trim().toUpperCase();
    if (!room) { $('msg').textContent = 'Masukkan kode room terlebih dahulu.'; return; }
    isHost = false;
    $('msg').textContent = `Menghubungkan ke room ${room}...`;
    peer = new Peer();
    peer.on('open', () => {
      hostConn = peer.connect(PEER_PREFIX + room);
      hostConn.on('open', () => hostConn.send({ t: 'join', name }));
      hostConn.on('data', msg => {
        if (msg.t === 'init') startSession(msg.room, msg.pid, msg.state);
        else if (msg.t === 'state' && session) apply(msg.state);
      });
      hostConn.on('close', () => { if (session) end('Host keluar dari room.'); });
    });
    peer.on('error', () => $('msg').textContent = `Room ${room} tidak ditemukan atau host offline.`);
  }
}

function menu(inGame) {
  $('resume').hidden = $('leave').hidden = !inGame;
  for (const id of ['name', 'create']) $(id).hidden = inGame;
  document.querySelector('.row').hidden = inGame;
}
function end(message) {
  session = null; document.exitPointerLock();
  if (peer) { peer.destroy(); peer = null; }
  guestConns.clear(); hostConn = null; gameState = null; isHost = false;
  $('menu').hidden = false; $('hud').hidden = true; menu(false);
  if (message) $('msg').textContent = message;
}
const lock = () => renderer.domElement.requestPointerLock()?.catch?.(() => {});
$('create').onclick = () => enter('create');
$('join').onclick = () => enter('join');
$('resume').onclick = lock;
$('leave').onclick = () => {
  if (!isHost && hostConn?.open) hostConn.send({ t: 'leave', pid: session.pid });
  end('Kamu keluar dari room.');
};

const locked = () => document.pointerLockElement === renderer.domElement;
document.addEventListener('pointerlockchange', () => {
  for (const k in keys) keys[k] = false;
  if (session) { $('menu').hidden = locked(); menu(true); $('msg').textContent = `Room ${session.room}. Bagikan kode ini ke teman.`; }
});
addEventListener('mousemove', e => {
  if (!locked()) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0022, -1.2, 1.2);
});
addEventListener('keyup', e => keys[e.code] = false);
let near;
addEventListener('keydown', e => {
  if (!locked() || e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyE' && near) events.push({ t: 'pick', id: near.id });
  const item = { Digit1: 'Medkit', Digit2: 'WaterBottle', Digit3: 'Food' }[e.code];
  if (item) events.push({ t: 'use', id: item });
  if (e.code === 'KeyR' && ammos[weapon] < WEAPONS[weapon].mag) reload ||= WEAPONS[weapon].reload;
  const n = ['Digit4', 'Digit5', 'Digit6', 'Digit7'].indexOf(e.code);
  if (n >= 0) { weapon = n; reload = 0; building_ = false; }
  if (e.code === 'KeyB') building_ = !building_;
  if (e.code === 'KeyQ') kind = (kind + 1) % BUILDS.length;
  if (e.code === 'KeyT') rot ^= 1;
});
const ray = new THREE.Raycaster();
function shoot() {
  const w = WEAPONS[weapon];
  if (!locked() || cool > 0 || reload) return;
  if (!ammos[weapon]) { reload = w.reload; return; }
  ammos[weapon]--; cool = w.rate; kick = 1; beep(w.id === 'sniper' ? 120 : 220, w.id === 'shotgun' ? 0.3 : 0.14, 'sawtooth', 0.14);
  scene.updateMatrixWorld();
  const targets = [...solids, ...builds.values(), ...zombies.values()], hits = [];
  for (let i = 0; i < w.pellets; i++) {
    ray.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * w.spread, (Math.random() - 0.5) * w.spread), camera);
    const hit = ray.intersectObjects(targets, true)[0];
    if (!hit) continue;
    let id = '';
    for (const [zid, o] of zombies) if (o === hit.object.parent || o === hit.object.parent.parent) id = zid;
    if (id) hits.push(id);
    burst(hit.point, id ? 0x9b1515 : 0xffc36b);
  }
  events.push({ t: 'shot', w: w.id, hits });
}
addEventListener('mousedown', e => {
  if (!locked() || e.button) return;
  if (building_) events.push({ t: 'build', k: BUILDS[kind][0], x: ghost.position.x, z: ghost.position.z, r: rot });
  else { firing = true; shoot(); }
});
addEventListener('mouseup', () => firing = false);

let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (session && me) {
    const crouch = keys.KeyC, f = !!keys.KeyW - !!keys.KeyS, r = !!keys.KeyD - !!keys.KeyA;
    const sprint = keys.ShiftLeft && !crouch && (f || r) && need.stamina > 2;
    const move = new V(r, 0, -f).normalize().applyAxisAngle(new V(0, 1, 0), player.yaw);
    player.pos.addScaledVector(move, (crouch ? 2.4 : sprint ? 8 : 4.8) * dt);
    for (const [wx, wz, w, d] of [...walls, ...[...builds.values()].map(o => o.userData.box)]) {
      const dx = player.pos.x - wx, dz = player.pos.z - wz, ox = w / 2 + 0.4 - Math.abs(dx), oz = d / 2 + 0.4 - Math.abs(dz);
      if (ox > 0 && oz > 0) ox < oz ? player.pos.x += Math.sign(dx) * ox : player.pos.z += Math.sign(dz) * oz;
    }
    for (const [x, z] of trunks) {
      const dx = player.pos.x - x, dz = player.pos.z - z, d = Math.hypot(dx, dz);
      if (d < 0.7 && d > 0) { player.pos.x = x + dx / d * 0.7; player.pos.z = z + dz / d * 0.7; }
    }
    player.pos.clampScalar(-60, 60);
    if (f || r) step += dt * (sprint ? 13 : 9);
    player.pos.y += ((crouch ? 1.1 : 1.7) - player.pos.y) * dt * 10;
    need.hunger = Math.max(0, need.hunger - 0.25 * dt);
    need.thirst = Math.max(0, need.thirst - 0.4 * dt);
    need.stamina = THREE.MathUtils.clamp(need.stamina + (sprint ? -18 : 12) * dt, 0, 100);
    if ((!need.hunger || !need.thirst) && (starve += dt) > 1) { starve = 0; events.push({ t: 'starve' }); }
    if (reload && (reload -= dt) <= 0) { reload = 0; ammos[weapon] = WEAPONS[weapon].mag; beep(900, 0.08); }
    cool -= dt;
    if (firing && locked() && !building_ && WEAPONS[weapon].auto) shoot();
    $('stats').innerHTML = [['Nyawa', me.hp, '#e5484d'], ['Stamina', need.stamina, '#e8a33d'], ['Lapar', need.hunger, '#84cc16'], ['Haus', need.thirst, '#22c5e8']]
      .map(([n, v, c]) => `${n} ${Math.ceil(v)}<div class="bar"><i style="width:${v}%;background:${c}"></i></div>`).join('')
      + `${WEAPONS[weapon].name}: ${reload ? 'diisi…' : ammos[weapon] + '/' + WEAPONS[weapon].mag}`;
    const count = t => me.inv.filter(i => i === t).length;
    $('inv').textContent = `Tas ${me.inv.length}/${me.max}\n[1] P3K ${count('Medkit')}\n[2] Air ${count('WaterBottle')}\n[3] Makanan ${count('Food')}\n\nKayu ${me.wood}\n[4-7] ganti senjata\n[B] ${building_ ? `rakit ${BUILDS[kind][1]} (${BUILDS[kind][5]} kayu)\n[Q] jenis, [T] putar` : 'rakit base'}`;
    near = null;
    for (const o of loot.values()) if (Math.hypot(o.position.x - player.pos.x, o.position.z - player.pos.z) < 3) near = o.userData;
    $('prompt').textContent = near ? `Tekan E untuk mengambil ${NAMES[near.type]}` : '';
  }
  camera.position.set(player.pos.x, player.pos.y + Math.sin(step) * 0.04, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  kick = Math.max(0, kick - dt * 7);
  gun.position.set(0.24, -0.22 + Math.sin(step) * 0.008 - (reload ? 0.15 : 0), -0.5 + kick * 0.08);
  gun.rotation.x = kick * 0.15;
  gun.scale.z = WEAPONS[weapon].len; scope.visible = weapon === 3; gun.visible = !building_;
  ghost.visible = building_ && !!session;
  if (ghost.visible) {
    const [, , w, d, h] = BUILDS[kind];
    ghost.scale.set(rot ? d : w, h, rot ? w : d);
    ghost.position.set(player.pos.x - Math.sin(player.yaw) * 4, h / 2, player.pos.z - Math.cos(player.yaw) * 4);
  }
  flash.visible = kick > 0.6; flashLight.intensity = flash.visible ? 8 : 0;

  for (const o of [...zombies.values(), ...others.values(), ...bots.values()]) {
    const t = o.userData.to; if (!t) continue;
    const dx = t.x - o.position.x, dz = t.z - o.position.z, k = Math.min(1, dt * 10);
    o.position.x += dx * k; o.position.z += dz * k;
    const isZombie = t.yaw === undefined;
    o.rotation.y = isZombie ? Math.atan2(player.pos.x - o.position.x, player.pos.z - o.position.z) : t.yaw + Math.PI;
    const swing = Math.hypot(dx, dz) > 0.05 ? Math.sin(now * 0.008) * 0.6 : 0;
    o.userData.limbs.forEach((l, i) => l.rotation.x = isZombie && i > 1 ? -1.4 + swing * 0.2 : (i % 3 ? -swing : swing));
  }
  for (const o of loot.values()) { o.rotation.y += dt; o.position.y = 0.5 + Math.sin(now * 0.003 + o.position.x) * 0.1; }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i], u = s.userData; u.v.y -= 9 * dt; s.position.addScaledVector(u.v, dt);
    if ((u.life -= dt) <= 0) { scene.remove(s); s.geometry.dispose(); s.material.dispose(); sparks.splice(i, 1); }
  }
  dust.position.set(player.pos.x, Math.sin(now * 0.0003), player.pos.z);

  const a = time / 24 * Math.PI * 2 - Math.PI / 2, day = Math.max(0, Math.sin(a));
  sun.position.set(Math.cos(a) * 60, Math.max(12, Math.sin(a) * 60), 25);
  sun.intensity = 0.35 + day * 2.4; sun.color.setHex(day > 0.4 ? 0xffe8c4 : day > 0 ? 0xff9a55 : 0x7f9dff);
  hemi.intensity = 0.35 + day * 0.9; torch.intensity = day < 0.25 ? 25 : 0;
  scene.background.set(0x0a1122).lerp(new THREE.Color(0x9fbdd6), day);
  scene.fog.color.copy(scene.background);
  sunOrb.position.set(player.pos.x + Math.cos(a) * 140, Math.sin(a) * 90, player.pos.z - 60);
  moonOrb.position.set(player.pos.x - Math.cos(a) * 140, -Math.sin(a) * 90, player.pos.z - 60);
  wet.envMapIntensity = 0.15 + day * 0.6;
  facade.forEach(f => f.emissiveIntensity = day < 0.25 ? 1.2 : 0);
  for (let i = 1; i < rainPos.length; i += 6) {
    let y = rainPos[i] - 18 * dt; if (y < 0) y += 15;
    rainPos[i] = y; rainPos[i + 3] = y + 0.45;
  }
  rain.geometry.attributes.position.needsUpdate = true;
  rain.position.set(player.pos.x, 0, player.pos.z);
  composer.render();
});