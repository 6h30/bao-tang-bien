// Sinh vật vẽ bằng tranh (loài 15–100): tấm hình luôn quay mặt về người xem, uốn nhẹ đúng kiểu bơi.
// Hình chỉ tải khi người xem tới gần, đi xa thì giải phóng.
import * as THREE from 'three';
import { axisX, axisY, seabedY, rng } from './shared.js';
import { SPECIES } from './species.js';
import { LAYOUT } from './layout-more.js';
import { drape } from './textures.js';
import { SOLID, inflate } from './solid.js';

const WAVES = ['still', 'fish', 'fluke', 'pulse', 'bottom', 'ribbon', 'sway', 'arms', 'claw', 'mantle', 'glide', 'flap'];
const plane = new THREE.PlaneGeometry(1, 1, 18, 18);
const loader = new THREE.TextureLoader();
const textures = new Map(); // url -> { tex, users }

function acquire(url, ready) {
  let entry = textures.get(url);
  if (!entry) {
    entry = { users: 0, waiting: [] };
    textures.set(url, entry);
    entry.tex = loader.load(url, (tex) => {
      entry.loaded = true;
      entry.waiting.splice(0).forEach((fn) => fn(tex));
    }, undefined, () => { textures.delete(url); });
    entry.tex.colorSpace = THREE.SRGBColorSpace;
    entry.tex.anisotropy = 4;
  }
  entry.users++;
  if (entry.loaded) ready(entry.tex);
  else entry.waiting.push(ready);
}
function release(url) {
  const entry = textures.get(url);
  if (!entry || --entry.users > 0) return;
  entry.tex.dispose();
  textures.delete(url);
}

/** Một tấm tranh biết uốn. soft: viền mờ, không ghi chiều sâu (cho tua sứa). */
export function createCard(url, wave, { soft = false, solid = null } = {}) {
  const u = { uPhase: { value: 0 }, uWave: { value: WAVES.indexOf(wave) } };
  // loài đã phồng khối thì dùng vật liệu ăn sáng, có bóng đổ trên thân; còn lại vẫn là tấm tranh phẳng
  const mat = solid
    ? new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide, alphaTest: 0.55, alphaToCoverage: true, roughness: 0.62, metalness: 0,
      emissive: 0xffffff, emissiveIntensity: 0.36,
    })
    : new THREE.MeshBasicMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: !soft, alphaTest: soft ? 0.02 : 0.35,
    });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = 'uniform float uPhase; uniform int uWave;\n' + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      vec3 transformed = vec3(position);
      vec2 q = uv;
      float tail = (1.0 - q.x) * (1.0 - q.x);
      float beat = sin(uPhase);
      if (uWave == 1) { float w = sin(uPhase - (1.0 - q.x) * 4.0) * tail; transformed.z += w * 0.12; transformed.x += w * 0.014; }
      if (uWave == 2) { transformed.y += sin(uPhase - (1.0 - q.x) * 3.0) * tail * 0.075; }
      if (uWave == 3) {
        transformed.x *= 1.0 - 0.075 * beat * smoothstep(0.4, 0.8, q.y);
        transformed.x += sin(uPhase - (1.0 - q.y) * 5.0) * 0.045 * (1.0 - smoothstep(0.25, 0.65, q.y));
      }
      if (uWave == 4) {
        transformed.x *= 1.0 - 0.07 * beat * (1.0 - smoothstep(0.18, 0.5, q.y));
        transformed.x += sin(uPhase * 0.7 + q.x * 7.0) * 0.018 * smoothstep(0.4, 0.95, q.y);
      }
      if (uWave == 5) { transformed.x += sin(uPhase * 0.7 - (1.0 - q.y) * 4.5) * 0.08 * (1.0 - q.y); transformed.y += sin(uPhase * 0.7) * 0.012 * q.y; }
      if (uWave == 6) { transformed.x += sin(uPhase * 0.5 + q.x * 9.0) * 0.035 * q.y * q.y; }
      if (uWave == 7) { float low = 1.0 - smoothstep(0.1, 0.55, q.y); transformed.x += sin(uPhase * 0.6 + q.y * 9.0) * 0.022 * low; transformed.y += sin(uPhase * 0.6 + q.x * 8.0) * 0.02 * low; }
      if (uWave == 8) { transformed.y += max(0.0, sin(uPhase * 0.8)) * 0.09 * smoothstep(0.6, 0.95, q.x); }
      if (uWave == 9) { transformed.y += sin(uPhase * 0.35) * 0.02 * smoothstep(0.55, 0.85, q.y); }
      if (uWave == 10) { transformed.y += sin(uPhase * 0.6 - q.x * 2.5) * 0.07 * abs(q.y - 0.5); }
      if (uWave == 11) { transformed.z += sin(uPhase * 0.9 - q.x * 2.2) * 0.075 * smoothstep(0.0, 0.5, abs(q.y - 0.5)); }
    `);
  };
  mat.customProgramCacheKey = () => (solid ? 'card-solid' : 'card');
  const mesh = new THREE.Mesh(plane, mat);
  if (solid?.pose === 'top') mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  let loaded = false, wanted = false;
  const card = {
    mesh, u: u.uPhase, mat,
    size: 1, face: 1, turn: 1, tilt: 0, mirror: 1,
    fit() {
      const img = mat.map?.image;
      if (!img) return;
      // size là chiều dài nhất của hình
      const k = card.size / Math.max(img.width, img.height);
      card.w = img.width * k;
      card.h = img.height * k;
      mesh.scale.set(card.w * (solid ? card.mirror : card.turn), card.h, card.w);
    },
    load() {
      if (wanted) return;
      wanted = true;
      acquire(url, (tex) => {
        if (!wanted) return;
        loaded = true;
        mat.map = tex;
        if (solid) { mat.emissiveMap = tex; mesh.geometry = inflate(url, tex.image, solid); }
        mat.needsUpdate = true;
        mesh.visible = true;
        card.fit();
      });
    },
    unload() {
      if (!wanted) return;
      wanted = loaded = false;
      mat.map = null;
      mat.emissiveMap = null;
      mat.needsUpdate = true;
      mesh.visible = false;
      release(url);
    },
    get ready() { return loaded; },
  };
  return card;
}

// quay tấm hình quanh trục đứng về phía máy quay, lật trái phải theo hướng đang bơi
// ban đêm: tranh phẳng (không ăn ánh sáng) phải tự tối đi, lệch sang xanh
export const night = { rgb: [1, 1, 1], emissive: 1 };
export function setNight(n) {
  night.rgb = [1 - 0.68 * n, 1 - 0.58 * n, 1 - 0.38 * n];
  night.emissive = 1 - 0.68 * n;
}
const right = new THREE.Vector3(), here = new THREE.Vector3();
export function faceCamera(card, camera, vel, tint, keepDay = false) {
  const { mesh } = card;
  here.setFromMatrixPosition(mesh.matrixWorld);
  mesh.rotation.set(0, Math.atan2(camera.position.x - here.x, camera.position.z - here.z), card.tilt * card.face);
  if (vel) {
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    const d = vel.dot(right) / (vel.length() || 1);
    if (d > 0.25) card.face = 1;
    else if (d < -0.25) card.face = -1;
  }
  if (card.w) mesh.scale.x = card.w * (Math.abs(card.turn) < 0.04 ? 0.04 * card.face : card.turn) * card.mirror;
  // vùng tối thì tranh tối theo, lại gần mới sáng rõ như có đèn rọi
  const k = tint ? THREE.MathUtils.smoothstep(camera.position.distanceTo(here), 3, 14) : 0;
  const t = tint ?? [1, 1, 1];
  const nr = keepDay ? [1, 1, 1] : night.rgb;
  card.mat.color.setRGB((1 + (t[0] - 1) * k) * nr[0], (1 + (t[1] - 1) * k) * nr[1], (1 + (t[2] - 1) * k) * nr[2]);
  mesh.updateMatrixWorld();
}

// loài phồng khối: đầu luôn hướng về phía đang bơi, quay đầu từ từ chứ không lật tấm hình
const tmpV = new THREE.Vector3();
function steer(obj, vel, solid, sideways, state, dt) {
  const vx = vel.x * sideways, vz = vel.z;
  const target = vx * vx + vz * vz > 1e-6 ? Math.atan2(-vz, vx) : (state.yaw ?? 0);
  if (state.yaw === null) state.yaw = target;
  let d = target - state.yaw;
  d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  state.yaw += d * Math.min(1, dt * 3.5);
  const len = vel.length() || 1;
  const pitch = solid.pose === 'top' ? 0 : THREE.MathUtils.clamp(vel.y / len, -0.4, 0.4) * 0.7;
  obj.rotation.set(0, state.yaw, pitch, 'YZX');
}

// vùng tối thì thân tối theo, lại gần mới sáng rõ (giống cách tranh phẳng đang làm)
function lightTint(card, camera, at, tint) {
  const k = tint ? THREE.MathUtils.smoothstep(camera.position.distanceTo(at), 3, 14) : 0;
  const t = tint ?? [1, 1, 1];
  card.mat.color.setRGB(1 + (t[0] - 1) * k, 1 + (t[1] - 1) * k, 1 + (t[2] - 1) * k);
  card.mat.emissiveIntensity = 0.36 * night.emissive;
}

// đặt nhãn cạnh con vật sao cho chữ không tràn khỏi màn hình: phải, trái, hoặc nằm dưới
export function placeLabel(el, x, y) {
  const w = el.lastElementChild.offsetWidth;
  const right = x + 28 + w < innerWidth, left = x - 28 - w > 0;
  el.style.transform = `translate(${x}px, ${y}px)`;
  el.classList.toggle('flip', !right && left);
  el.classList.toggle('under', !right && !left);
  if (!right && !left) el.style.setProperty('--shift', `${Math.min(0, innerWidth - 8 - x - w / 2) + Math.max(0, 8 - x + w / 2)}px`);
}

const TINT = { sau: [0.55, 0.66, 0.84], khoi: [0.8, 0.9, 1] };
// cùng bộ vân đá, cát, bùn với phần còn lại của đáy biển
const lambert = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const BASE = {
  rock: drape(lambert(0x5b5560), 'da-ran', { size: 2.2, own: 0.6, gain: 0.75, reef: true }),
  sand: drape(new THREE.MeshLambertMaterial({ color: 0xcdbf98 }), 'cat-day', { size: 4, punch: 1.8 }),
  mud: drape(lambert(0x6e5638), 'bun', { size: 2.4, punch: 1.25 }),
};
const stone = new THREE.DodecahedronGeometry(1, 2);
// nửa hình cầu bóp đỉnh cho phẳng: đỉnh đụn đúng bằng chiều cao yêu cầu
const mound = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
{
  const p = mound.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.min(1, p.getY(i) * 1.25));
  mound.computeVertexNormals();
}

// mỏm đá chồng từ đáy lên, mặt trên phẳng để con vật đứng
function pedestal(scene, x, z, top, kind, wide, seed) {
  const r = rng(seed);
  const floor = seabedY(x, z);
  const height = Math.max(1, top - floor);
  if (kind === 'sand' || kind === 'mud') {
    // cát và bùn thì vun thành đụn thoải, không chồng tảng như đá
    const dune = new THREE.Mesh(mound, BASE[kind]);
    dune.scale.set(wide * 2.4, height, wide * 2.4);
    dune.position.set(x, floor, z);
    scene.add(dune);
    return;
  }
  const layers = 4;
  for (let k = 0; k < layers; k++) {
    const h = (k + 0.5) / layers;
    const rock = new THREE.Mesh(stone, BASE[kind]);
    const w = wide * (1.45 - h * 0.55);
    rock.scale.set(w * (0.85 + r() * 0.3), (height / layers) * 0.85, w * (0.85 + r() * 0.3));
    rock.position.set(x + (r() - 0.5) * 0.3, floor + height * h, z + (r() - 0.5) * 0.3);
    rock.rotation.y = r() * 6.28;
    scene.add(rock);
  }
  const cap = new THREE.Mesh(stone, BASE[kind]);
  cap.scale.set(wide * 0.9, 0.2, wide * 0.9);
  cap.position.set(x, top - 0.16, z);
  scene.add(cap);
}

/** Thêm các loài tranh vào cùng danh sách groups với những loài dựng khối. */
export function addSprites(scene, groups, { camera, lite = false, calm = false }) {
  const mine = [];
  const rand = rng(5150);
  for (const sp of SPECIES) {
    const at = LAYOUT[sp.id];
    if (!at || at.room) continue;
    const count = lite ? Math.max(1, Math.ceil(at.count * 0.6)) : at.count;
    const speed = (at.speed ?? (at.move === 'school' ? 0.22 : 0.13)) * (calm ? 0.6 : 1);
    const cards = [];
    const items = Array.from({ length: count }, (_, i) => {
      const solid = SOLID[sp.id] ?? null;
      const card = createCard(sp.sprite, solid?.wave ?? at.wave, { solid });
      card.mirror = at.flip ? -1 : 1; // hình gốc quay mặt sang trái
      cards.push(card);
      const k = i === 0 ? 1 : 0.72 + rand() * 0.2;
      card.size = at.size * k;
      const obj = new THREE.Group();
      obj.add(card.mesh);
      scene.add(obj);
      const item = { obj, pos: new THREE.Vector3(), vel: new THREE.Vector3(1, 0, 0), radius: at.size * k * 0.4, eyes: [], card };
      const tint = TINT[sp.home];
      if (solid) card.solid = solid;
      else card.mesh.onBeforeRender = (_r, _s, cam) => faceCamera(card, cam, at.move === 'stand' ? null : item.vel, tint);
      const turnState = { yaw: null };
      const ph = rand() * 6.28;
      const wag = 1.6 + rand() * 0.8;
      let move;
      if (at.move === 'stand') {
        const spread = count > 1 ? (i - (count - 1) / 2) * at.size * 0.95 : 0;
        const z = at.z + spread;
        const x = axisX(z) + at.side * (at.r + (i % 2) * 0.5);
        const top = axisY(z) - 1.05;
        pedestal(scene, x, z, top, at.base, at.size * k * 0.5, 800 + Math.round(at.z) + i);
        move = (t) => {
          const walk = at.walk ? Math.sin(t * 0.22 + ph) * at.walk : 0;
          item.pos.set(x, top + (card.h || at.size * 0.7) * 0.46, z + walk);
        };
      } else {
        const school = at.move === 'school';
        const lag = i * (school ? 1.1 : 6.28 / count);
        const ox = i ? (rand() - 0.5) * at.size * (school ? 2.2 : 0.8) : 0;
        const oy = i ? (rand() - 0.5) * at.size * (school ? 2.4 : 0.9) : 0;
        const oz = i ? (rand() - 0.5) * at.size * (school ? 3 : 1.4) : 0;
        const [ax, ay, az] = { swim: [0.9, 0.25, 2.6], school: [1, 0.3, 3], hover: [0.35, 0.18, 0.55], glide: [1.1, 0.4, 3], surface: [1, 0.9, 3.4], drift: [0.6, 0.35, 1.4] }[at.move];
        move = (t, out = item.pos) => {
          const a = t * speed * (at.move === 'hover' ? 2.4 : 1) * 2 + ph * (school ? 0.2 : 1) - (school ? lag * 0.3 : -lag);
          const z = at.z + oz + Math.cos(a) * az;
          return out.set(
            axisX(z) + at.side * at.r + ox + Math.sin(a) * ax,
            axisY(z) + (at.y ?? 0) + oy + Math.sin(a * 2 + ph) * ay,
            z,
          );
        };
      }
      const next = new THREE.Vector3();
      item.update = (dt, t) => {
        if (at.move !== 'stand') {
          move(t);
          move(t + 0.15, next);
          item.vel.subVectors(next, item.pos);
          card.tilt = THREE.MathUtils.clamp(item.vel.y / (item.vel.length() || 1), -0.35, 0.35) * 0.6;
          if (solid) steer(obj, item.vel, solid, at.move === 'hover' ? 0.18 : 1, turnState, dt);
        } else {
          move(t);
          item.vel.set(0, 0, 1);
          // đứng yên thì quay sườn về phía lòng đường hầm
          if (solid) steer(obj, tmpV.set(0, 0, at.side), solid, 1, turnState, 1);
        }
        obj.position.copy(item.pos);
        if (solid) lightTint(card, camera, obj.position, tint);
        else card.turn += (card.face - card.turn) * Math.min(1, dt * 7);
        card.u.value += dt * wag * (calm ? 0.5 : 1) * (at.wave === 'fish' ? 2.4 : 1.2);
      };
      return item;
    });
    const group = { id: sp.id, dist: at.size * 1.05 + 1.1, elev: SOLID[sp.id]?.pose === 'top' ? 0.95 : 0.04, items, air: false, z: at.z };
    groups[sp.id] = group;
    mine.push({ z: at.z, cards });
  }

  return {
    stream(z) {
      for (const g of mine) {
        const d = Math.abs(g.z - z);
        if (d < 75) g.cards.forEach((c) => c.load());
        else if (d > 120) g.cards.forEach((c) => c.unload());
      }
    },
  };
}
