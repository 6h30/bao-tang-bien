// Đáy biển V1.3: cát gợn suốt đường hầm; khu rạn thêm đá nhiều cỡ, san hô theo cụm, cỏ biển,
// bóng tiếp xúc, dáng rạn ở xa; cùng mặt nước, tia nắng, hạt trôi và bọt khí đi theo người xem.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from '../../vendor/BufferGeometryUtils.js';
import { seabedY, surfaceY, mangroveK, rng } from '../shared.js';
import { loadImage, drape } from '../textures.js';
import { sandMaps } from './textures.js';
import { Z0, Z1, REEF_NEAR, REEF_FAR, axisX, axisY, R, SUN_GLSL, AXIS_GLSL, WATER_GLSL, CURRENT, underwater, smooth } from './common.js';

const UP = new THREE.Vector3(0, 1, 0);
const SEGMENTS = 4;
const SPAN = (REEF_NEAR - REEF_FAR) / SEGMENTS;

// ---------------- nhiễu 3 chiều ----------------
function hash(i, j, k) {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(x - i), v = s(y - j), w = s(z - k);
  const mix = (a, b, t) => a + (b - a) * t;
  return mix(
    mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v),
    w,
  );
}
const fbm = (x, y, z) => noise3(x, y, z) * 0.57 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.29 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.14;

// độ cao đáy: như đáy cũ; riêng ngoài xa trong khu rạn có thêm cồn và rãnh (chỗ loài vật đứng thì giữ nguyên)
export function ground(x, z) {
  const fade = smooth(0, 4, REEF_NEAR - z) * smooth(0, 4, z - REEF_FAR);
  if (!fade) return seabedY(x, z);
  const off = Math.abs(x - axisX(z));
  const dune = (fbm(x * 0.17, 0, z * 0.17) - 0.5) * 2.4 + (fbm(x * 0.55, 3, z * 0.55) - 0.5) * 0.5;
  return seabedY(x, z) + dune * fade * smooth(8.5, 13, off);
}

function paint(geo, fn) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const col = new Float32Array(p.count * 3), c = new THREE.Color(), v = new THREE.Vector3(), nv = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    fn(c, v.fromBufferAttribute(p, i), n ? nv.fromBufferAttribute(n, i) : UP);
    c.toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
// khối icosahedron của three rời từng tam giác: hàn đỉnh lại để mặt mịn, không lộ cạnh
const weld = (g) => { g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g); };
const plain = (g) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); return o; };

// ---------------- hình khối ----------------
export function rockGeo(seed, detail = 7) {
  const g = weld(new THREE.IcosahedronGeometry(1, detail));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const big = fbm(v.x * 1.4 + seed, v.y * 1.4, v.z * 1.4);
    const fine = fbm(v.x * 4 + seed, v.y * 4, v.z * 4);
    const ledge = Math.sin(v.y * 9 + big * 6) * 0.04;
    v.multiplyScalar(0.55 + big * 0.82 + (fine - 0.5) * 0.3 + ledge);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const base = new THREE.Color(0x6a6258), dark = new THREE.Color(0x3a3a3a), pink = new THREE.Color(0x9a5a70), green = new THREE.Color(0x57624a), sand = new THREE.Color(0x9c8c6a);
  return paint(g, (c, q, n) => {
    c.copy(dark).lerp(base, fbm(q.x * 2.3 + seed, q.y * 2.3, q.z * 2.3));
    const patch = fbm(q.x * 3.1 - seed, q.y * 3.1, q.z * 3.1);
    if (patch > 0.55) c.lerp(pink, Math.min(1, (patch - 0.55) * 7));
    const moss = fbm(q.x * 1.9 + 9, q.y * 1.9, q.z * 1.9 + seed);
    if (moss > 0.52 && n.y > 0.2) c.lerp(green, Math.min(1, (moss - 0.52) * 8));
    if (n.y > 0.85 && moss < 0.4) c.lerp(sand, 0.5);
    c.multiplyScalar(0.55 + 0.45 * smooth(-0.8, 0.5, q.y));   // gốc đá tối hơn
  });
}

function branchGeo(seed, spread, up) {
  const r = rng(seed), parts = [];
  const grow = (from, dir, len, rad, depth) => {
    const bend = new THREE.Vector3(r() - 0.5, r() * 0.6, r() - 0.5).multiplyScalar(0.45);
    const mid = from.clone().addScaledVector(dir, len * 0.5).addScaledVector(bend, len * 0.3);
    const to = from.clone().addScaledVector(dir, len).addScaledVector(bend, len * 0.35);
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const tube = new THREE.TubeGeometry(curve, 3, 1, 4);
    const p = tube.attributes.position, centre = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= 3; i++) {
      curve.getPointAt(i / 3, centre);
      const k = rad * (1 - (i / 3) * 0.3);
      for (let j = 0; j <= 4; j++) {
        const n = i * 5 + j;
        v.fromBufferAttribute(p, n).sub(centre).multiplyScalar(k).add(centre);
        p.setXYZ(n, v.x, v.y, v.z);
      }
    }
    parts.push(plain(tube));
    if (depth <= 0) {
      const tip = new THREE.SphereGeometry(rad * 0.72, 4, 3);
      tip.translate(to.x, to.y, to.z);
      parts.push(plain(tip));
      return;
    }
    const kids = 2 + (r() > 0.55 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const d = dir.clone().add(new THREE.Vector3((r() - 0.5) * spread, r() * up, (r() - 0.5) * spread)).normalize();
      grow(to, d, len * (0.68 + r() * 0.2), rad * 0.7, depth - 1);
    }
  };
  for (let k = 0; k < 3; k++) grow(new THREE.Vector3(), new THREE.Vector3((r() - 0.5) * 1.1, 0.8, (r() - 0.5) * 1.1).normalize(), 0.34, 0.075, 2);
  const g = mergeGeometries(parts);
  return paint(g, (c, v) => c.setScalar(0.42 + smooth(0.05, 0.85, v.y) * 0.75));
}

function tableGeo(seed) {
  const r = rng(seed);
  const g = new THREE.CylinderGeometry(1, 0.55, 0.11, 46, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), d = Math.hypot(x, z);
    const wob = 1 + Math.sin(a * 5 + seed) * 0.1 + Math.sin(a * 11 - seed) * 0.07;
    p.setXYZ(i, x * wob, p.getY(i) + 0.45 + d * d * 0.09 + (noise3(x * 6, seed, z * 6) - 0.5) * 0.08, z * wob);
  }
  g.computeVertexNormals();
  const stalk = new THREE.CylinderGeometry(0.16, 0.26, 0.46, 10, 1, true);
  stalk.translate(0, 0.22, 0);
  const parts = [plain(g), plain(stalk)];
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.94;
    const nub = new THREE.ConeGeometry(0.028, 0.1 + r() * 0.08, 5);
    nub.translate(Math.cos(a) * d, 0.55 + d * d * 0.09, Math.sin(a) * d);
    parts.push(plain(nub));
  }
  return paint(mergeGeometries(parts), (c, v) => c.setScalar(0.5 + smooth(0.3, 0.68, v.y) * 0.6 + smooth(0.75, 1.0, Math.hypot(v.x, v.z)) * 0.25));
}

function brainGeo(detail) {
  const g = weld(new THREE.IcosahedronGeometry(1, detail));
  const p = g.attributes.position, v = new THREE.Vector3(), depth = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const warp = fbm(v.x * 2.4, v.y * 2.4, v.z * 2.4) * 5.5;
    const groove = Math.abs(Math.sin((v.x + v.y * 0.6) * 6 + warp) * 0.6 + Math.sin((v.z - v.y * 0.4) * 6 + warp * 1.4) * 0.4);
    depth[i] = smooth(0.0, 0.35, groove);
    v.multiplyScalar(1 + (depth[i] - 0.6) * 0.085);
    v.y *= 0.68;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  let i = 0;
  return paint(g, (c) => c.setScalar(0.4 + depth[i++] * 0.7));
}

function spongeGeo(seed) {
  const r = rng(seed), parts = [];
  for (let i = 0; i < 6; i++) {
    const h = 0.35 + r() * 0.75, top = 0.09 + r() * 0.06;
    const pts = [[top * 0.45, 0], [top * 0.75, h * 0.35], [top, h * 0.8], [top * 1.12, h], [top * 0.86, h * 1.01], [top * 0.62, h * 0.8], [0.01, h * 0.55]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, 14);
    g.rotateZ((r() - 0.5) * 0.55);
    g.rotateX((r() - 0.5) * 0.55);
    g.translate((r() - 0.5) * 0.55, 0, (r() - 0.5) * 0.55);
    parts.push(plain(g));
  }
  return paint(mergeGeometries(parts), (c, v) => c.setScalar(0.45 + smooth(0, 1, v.y) * 0.6 + (noise3(v.x * 22, v.y * 22, v.z * 22) - 0.5) * 0.35));
}

function softGeo(seed, arms) {
  const r = rng(seed), parts = [];
  for (let i = 0; i < arms; i++) {
    const a = r() * 6.28, lean = r() * 0.95, len = 0.28 + r() * 0.34;
    const dir = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    const g = new THREE.CylinderGeometry(0.008, 0.028, len, 4, 3, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
    const tip = new THREE.SphereGeometry(0.028, 5, 3);
    tip.translate(dir.x * len, dir.y * len, dir.z * len);
    parts.push(plain(g), plain(tip));
  }
  return paint(mergeGeometries(parts), (c, v) => c.setScalar(0.45 + smooth(0.05, 0.55, v.y) * 0.75));
}

// cỏ biển: ba tấm chéo nhau, mỗi tấm dán một trong sáu ảnh cỏ (ảnh ghép sẵn trong co-bien.webp)
const GRASS_CELL = 352, GRASS_PAD = 5, GRASS_W = GRASS_CELL * 6, GRASS_H = 768, GRASS_IN = 341;
function grassCard(variant) {
  const h = 1.3, w = h * GRASS_IN / GRASS_H, parts = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(w, h, 1, 5).translate(0, h / 2, 0).rotateY(k * Math.PI / 3);
    const uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, (variant * GRASS_CELL + GRASS_PAD + uv.getX(i) * GRASS_IN) / GRASS_W);
      // pháp tuyến hướng lên: cả bụi sáng đều như đón nắng từ mặt nước
      n.setXYZ(i, n.getX(i) * 0.5, 0.85, n.getZ(i) * 0.5);
    }
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// ---------------- chấm mờ cho bóng tiếp xúc ----------------
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const WAVE_GLSL = /* glsl */`
vec2 slope(vec2 p, float t) {
  // bẻ cong toạ độ để gợn sóng không lặp thành ô
  p += vec2(sin(p.y * 0.31 + t * 0.21), sin(p.x * 0.27 - t * 0.17)) * 2.4 + sin(p.yx * 0.83) * 0.7;
  vec2 g = vec2(0.0);
  vec2 d; float f = 0.55, amp = 0.2;
  for (int i = 0; i < 4; i++) {
    float a = 0.5 + float(i) * 1.9;
    d = vec2(cos(a), sin(a));
    g += d * cos(dot(p, d) * f + t * (0.7 + 0.35 * float(i))) * amp;
    f *= 1.85; amp *= 0.68;
  }
  return g;
}
`;

// ---------------- đáy cát suốt đường hầm (riêng rừng ngập mặn là bùn) ----------------
function seabed(uniforms) {
  const width = 180, length = Z0 - Z1 + 40;
  const g = new THREE.PlaneGeometry(width, length, 130, 420).rotateX(-Math.PI / 2);
  const a = g.attributes.position, uv = g.attributes.uv;
  const col = new Float32Array(a.count * 3), mud = new Float32Array(a.count);
  const c = new THREE.Color();
  // sắc độ nhân lên ảnh cát, nên để gần trắng
  const light = new THREE.Color(0xf4f6ee), deep = new THREE.Color(0xb8bfb4), clay = new THREE.Color(0x6b5138);
  for (let i = 0; i < a.count; i++) {
    const z = a.getZ(i) + (Z0 + Z1) / 2;
    const x = a.getX(i) + axisX(z);
    a.setXYZ(i, x, ground(x, z), z);
    uv.setXY(i, x / 6, -z / 6);
    mud[i] = mangroveK(z);
    c.copy(deep).lerp(light, smooth(0.3, 0.72, fbm(x * 0.33, 7, z * 0.33)));
    if (fbm(x * 1.6, 1, z * 1.6) > 0.66) c.multiplyScalar(0.72);   // mảng vỏ sò, sỏi vụn
    c.lerp(clay, mud[i]).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMud', new THREE.BufferAttribute(mud, 1));
  g.computeVertexNormals();

  const mat = underwater(new THREE.MeshStandardMaterial({ ...sandMaps(), vertexColors: true, roughness: 0.96, metalness: 0, side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.9, 0.9) }), uniforms, { caustic: 1.7, key: 'bed' });
  const bun = { value: null }, bunOn = { value: 0 };
  loadImage('bun', (tex) => { bun.value = tex; bunOn.value = 1; });
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    before.call(mat, sh, renderer);
    Object.assign(sh.uniforms, { uBun: bun, uBunOn: bunOn });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMud; varying float vMud;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMud = aMud;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMud; uniform sampler2D uBun; uniform float uBunOn;')
      .replace('#include <map_fragment>', `
        vec3 sand = texture2D(map, vMapUv).rgb;
        vec3 silt = mix(vec3(1.0), texture2D(uBun, vMapUv * 1.2).rgb / vec3(0.235, 0.152, 0.097), uBunOn);
        diffuseColor.rgb *= mix(sand, silt * 0.55, vMud);`);
  };
  return new THREE.Mesh(g, mat);
}

// ---------------- khu rạn: chia bốn khúc, khúc xa thì vẽ thưa, khúc ngoài tầm nhìn thì nghỉ ----------------
// lite: máy điện thoại, dựng khối ít mặt hơn
function reef(uniforms, keep, lite) {
  const group = new THREE.Group();
  const rand = rng(1303);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const free = (x, z, pad) => keep.every((v) => Math.hypot(x - v.x, z - v.y) > pad + 0.9);

  const rockMat = drape(underwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), uniforms, { caustic: 0.7, rugged: 0.3, key: 'rock' }), 'da-ran', { size: 1.7, punch: 1.5, own: 0.35, gain: 0.85 });
  const coral = (key, extra = {}) => underwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, side: THREE.DoubleSide, emissive: 0x060304 }), uniforms, { caustic: 0.6, key, ...extra });
  const fine = lite ? 4 : 5;
  const rockVariants = [rockGeo(1.7, fine), rockGeo(8.3, fine), rockGeo(14.9, fine)], pebbleGeo = rockGeo(23, 1), farGeo = rockGeo(40, 3);
  const kinds = {
    branch: [branchGeo(3, 1.5, 0.55), coral('b'), [0xff6b57, 0xf08a4b, 0xd94f7a, 0xe9b04a], 4],
    antler: [branchGeo(21, 1.9, 0.9), coral('b'), [0x8c6cd0, 0x46a8b4, 0xe8d8a8, 0xc8668f], 3],
    table: [tableGeo(4), coral('t'), [0xb7915e, 0x7fa06c, 0xa97a8c], 1],
    brain: [brainGeo(lite ? 5 : 7), coral('n'), [0xa9ab55, 0xc7854f, 0x6f9c7c], 2],
    sponge: [spongeGeo(31), coral('s'), [0xe4609a, 0xf0b53f, 0x8272e0], 1],
    soft: [softGeo(7, lite ? 18 : 28), coral('f', { sway: 0.22 }), [0xff8fa0, 0xffc08a, 0xb89cf0, 0x8fd8c4], 3],
  };
  const card = (w, h, yaw) => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY(yaw);
  const fanGeo = mergeGeometries([card(1, 1, 0), card(0.7, 0.75, 1.2)]);
  const fanMat = underwater(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: 0.45, alphaToCoverage: true, roughness: 0.8, emissive: 0x333333, color: 0xffffff, visible: false }), uniforms, { caustic: 0.2, sway: 0.03, key: 'fan' });
  loadImage('quat-bien', (tex) => {
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    fanMat.map = fanMat.emissiveMap = tex;
    fanMat.visible = true;
    fanMat.needsUpdate = true;
  });
  const grassGeos = [0, 1, 2, 3, 4, 5].map(grassCard);
  const grassMat = underwater(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, roughness: 0.7, emissive: 0xa8bc98, color: 0xffffff, visible: false }), uniforms, { caustic: 0.5, sway: 0.3, key: 'grass' });
  new THREE.TextureLoader().load(new URL('../../anh/v13/co-bien.webp', import.meta.url).href, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    grassMat.map = grassMat.emissiveMap = tex;
    grassMat.visible = true;
    grassMat.needsUpdate = true;
  });
  const shadeMat = new THREE.MeshBasicMaterial({ color: 0x02121a, alphaMap: blobTexture(), transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const farMat = underwater(new THREE.MeshLambertMaterial({ color: 0x2e86a8 }), uniforms, { caustic: 0.05, key: 'far' });

  const tint = new THREE.Color();
  const palette = (list) => () => tint.set(list[Math.floor(rand() * list.length)]).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.08);
  const segments = [], obstacles = [];

  for (let n = 0; n < SEGMENTS; n++) {
    const near = REEF_NEAR - n * SPAN, far = near - SPAN;
    const box = new THREE.Group();
    group.add(box);
    const counted = [];
    const instanced = (geo, mat, list, colorFn, { cull = true } = {}) => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      // xáo trộn để giảm số lượng vẫn trải đều
      const order = list.map((it) => [rand(), it]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
      order.forEach((it, i) => {
        q.setFromEuler(e.set(it.tx ?? (rand() - 0.5) * 0.3, it.yaw ?? rand() * 6.28, it.tz ?? (rand() - 0.5) * 0.3));
        mesh.setMatrixAt(i, m.compose(p.set(it.x, it.y, it.z), q, s.set(it.sx, it.sy, it.sz)));
        if (colorFn) mesh.setColorAt(i, colorFn(i));
      });
      mesh.computeBoundingSphere();
      box.add(mesh);
      if (cull) counted.push({ mesh, full: order.length });
    };

    const clusters = [];
    for (const side of [-1, 1]) {
      // lớp gần, lớp giữa, lớp xa
      for (const [dist, count, size] of [[6.4, 5, 0.95], [10.5, 5, 1.35], [16.5, 4, 1.95]]) {
        for (let i = 0; i < count; i++) {
          const z = near - 0.8 - (i + rand() * 0.7) * ((SPAN - 1.6) / count);
          const x = axisX(z) + side * (dist + (rand() - 0.5) * 2.2);
          const r = size * (0.7 + rand() * 0.55);
          if (!free(x, z, r)) continue;
          clusters.push({ x, z, r, h: r * (0.55 + rand() * 0.55), side, near: dist < 8 });
        }
      }
    }

    // vách rạn: một dãy đá cao sát bên trái đường hầm, phủ san hô, như vách đá trong ảnh mẫu
    for (let i = 0; i < 7; i++) {
      const z = near - 1 - (i + rand() * 0.6) * ((SPAN - 2) / 7);
      const r = 1.4 + rand() * 0.8;
      const x = axisX(z) - (R + 3.0 + r * 0.5 + rand() * 1.0);
      if (!free(x, z, r * 0.45)) continue;
      clusters.push({ x, z, r, h: r * (1.5 + rand() * 0.8), side: -1, near: true });
    }

    const rocks = [], shadows = [];
    for (const cl of clusters) {
      const y = ground(cl.x, cl.z);
      cl.y = y;
      rocks.push({ x: cl.x, y: y + cl.h * 0.25, z: cl.z, sx: cl.r, sy: cl.h, sz: cl.r * (0.8 + rand() * 0.4) });
      shadows.push({ x: cl.x, z: cl.z, k: cl.r * 3.1 });
      obstacles.push({ c: new THREE.Vector3(cl.x, y + cl.h * 0.6, cl.z), r: cl.r + 0.8 });
      for (let i = 0; i < 4; i++) {
        const a = rand() * 6.28, d = cl.r * (0.85 + rand() * 0.6), k = cl.r * (0.2 + rand() * 0.28);
        const x = cl.x + Math.cos(a) * d, z = cl.z + Math.sin(a) * d;
        if (Math.abs(x - axisX(z)) < R + 0.8 + k || !free(x, z, k)) continue;
        rocks.push({ x, y: ground(x, z) + k * 0.2, z, sx: k, sy: k * (0.6 + rand() * 0.5), sz: k });
        shadows.push({ x, z, k: k * 2.8 });
      }
    }
    rockVariants.forEach((g, v) => instanced(g, rockMat, rocks.filter((_, i) => i % 3 === v), null, { cull: false }));

    const pebbles = [];
    for (let i = 0; i < 420; i++) {
      const z = near - rand() * SPAN, side = rand() > 0.5 ? 1 : -1;
      const x = axisX(z) + side * (R + 0.5 + rand() ** 1.5 * 14), k = 0.035 + rand() ** 2 * 0.17;
      pebbles.push({ x, y: ground(x, z) + k * 0.2, z, sx: k, sy: k * 0.7, sz: k * (0.7 + rand() * 0.6) });
    }
    instanced(pebbleGeo, rockMat, pebbles);

    // san hô mọc trên lưng đá và quanh chân cụm
    const onCluster = (cl, spread = 0.9) => {
      const a = rand() * 6.28, d = Math.sqrt(rand()) * cl.r * spread;
      const x = cl.x + Math.cos(a) * d, z = cl.z + Math.sin(a) * d;
      const inside = Math.max(0, 1 - (d / (cl.r * 0.95)) ** 2);
      return { x, z, y: Math.max(ground(x, z), cl.y + cl.h * 0.25 + cl.h * 0.82 * Math.sqrt(inside)) - 0.06 };
    };
    const sets = Object.fromEntries(Object.keys(kinds).map((k) => [k, []]));
    for (const cl of clusters) {
      // mỗi cụm nghiêng về một hai loại, giống rạn thật mọc thành đám
      const fav = Object.keys(kinds)[Math.floor(rand() * 6)];
      for (const [kind, [, , , many]] of Object.entries(kinds)) {
        // cụm càng to thì càng nhiều san hô phủ trên lưng
        for (let i = 0; i < Math.round((kind === fav ? many + 3 : many) * (0.6 + cl.r * 0.45)); i++) {
          const at = onCluster(cl, kind === 'table' ? 0.6 : 1.15);
          if (Math.abs(at.x - axisX(at.z)) < R + 0.75) continue;
          const k = (0.34 + rand() * 0.55) * (0.75 + cl.r * 0.24);
          const size = kind === 'brain' ? k * 0.5 : kind === 'table' ? k * 0.9 : k;
          sets[kind].push({ ...at, sx: size, sy: size, sz: size, tx: (rand() - 0.5) * 0.35, tz: (rand() - 0.5) * 0.35 });
        }
      }
    }
    for (const [kind, [geo, mat, colors]] of Object.entries(kinds)) instanced(geo, mat, sets[kind], palette(colors));

    // quạt biển: dùng lại ảnh có sẵn, đứng xen ở lớp giữa
    const fans = clusters.filter((c) => !c.near).map((c) => ({ ...onCluster(c, 0.7), sx: 1.6, sy: 1.9, sz: 1.6, tx: 0, tz: 0 }));
    instanced(fanGeo, fanMat, fans, palette([0xffffff, 0xffb8c8, 0xffd98a]));

    // cỏ biển thành từng đám ở chỗ trống, mỗi bụi một trong sáu dáng
    const tufts = grassGeos.map(() => []);
    for (let patch = 0; patch < 34; patch++) {
      const z = near - 1 - rand() * (SPAN - 2), side = rand() > 0.5 ? 1 : -1;
      // một phần đám mọc sát kính để nhìn gần thấy rõ lá
      const x = axisX(z) + side * (R + (patch < 8 ? 0.9 + rand() * 1.8 : 1.0 + rand() * 8));
      for (let i = 0; i < 10; i++) {
        const gx = x + (rand() - 0.5) * 3, gz = z + (rand() - 0.5) * 3, k = 0.85 + rand() * 0.75;
        if (Math.abs(gx - axisX(gz)) < R + 0.8 || !free(gx, gz, 0.2)) continue;
        tufts[Math.floor(rand() * grassGeos.length)].push({ x: gx, z: gz, y: ground(gx, gz) - 0.03, sx: k, sy: k, sz: k, tx: 0, tz: 0 });
      }
    }
    const grassTint = palette([0xffffff, 0xe6ffe0, 0xf4ffd2, 0xd6f2e4]);
    grassGeos.forEach((geo, i) => instanced(geo, grassMat, tufts[i], grassTint));

    // bóng tiếp xúc, nghiêng theo dốc đáy
    const contact = new THREE.InstancedMesh(flat, shadeMat, shadows.length);
    shadows.forEach((b, i) => {
      const dx = (ground(b.x + 0.6, b.z) - ground(b.x - 0.6, b.z)) / 1.2;
      const dz = (ground(b.x, b.z + 0.6) - ground(b.x, b.z - 0.6)) / 1.2;
      q.setFromUnitVectors(UP, p.set(-dx, 1, -dz).normalize());
      contact.setMatrixAt(i, m.compose(p.set(b.x, ground(b.x, b.z) + 0.07, b.z), q, s.set(b.k, 1, b.k)));
    });
    contact.computeBoundingSphere();
    box.add(contact);

    // lớp xa: dáng rạn chìm trong sương nước
    const horizon = [];
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const z = near - rand() * SPAN;
      const x = axisX(z) + side * (24 + rand() * 20);
      const k = 2.2 + rand() * 3.8;
      horizon.push({ x, y: seabedY(x, z) + k * 0.15, z, sx: k, sy: k * (0.7 + rand() * 1.1), sz: k });
    }
    instanced(farGeo, farMat, horizon, null, { cull: false });

    segments.push({ near, far, box, counted, last: -1 });
  }

  let base = 1;
  return {
    group, obstacles,
    setDensity(k) { base = k; for (const seg of segments) seg.last = -1; },
    update(z) {
      for (const seg of segments) {
        const ahead = z - seg.near, behind = seg.far - z;   // dương khi khúc nằm phía trước / đã đi qua
        seg.box.visible = ahead < 56 && behind < 12;
        if (!seg.box.visible) continue;
        const k = base * THREE.MathUtils.clamp(1 - Math.max(0, ahead, behind) / 24, 0.14, 1);
        if (Math.abs(k - seg.last) < 0.012) continue;
        seg.last = k;
        for (const { mesh, full } of seg.counted) mesh.count = Math.ceil(full * k);
      }
    },
  };
}

export function createOcean(uniforms, { keep = [], lite = false } = {}) {
  const group = new THREE.Group();
  const rand = rng(2606);
  const bed = seabed(uniforms);
  const garden = reef(uniforms, keep, lite);
  group.add(bed, garden.group);
  const uDay = uniforms.uLight;

  // ---------- tia nắng theo đúng hướng SUN, đi theo người xem ----------
  const shaftCount = 42;
  const shaftGeo = new THREE.InstancedBufferGeometry();
  shaftGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
  shaftGeo.setIndex([0, 1, 2, 2, 1, 3]);
  const base = new Float32Array(shaftCount * 4);
  for (let i = 0; i < shaftCount; i++) {
    const side = i % 2 ? 1 : -1;
    base.set([side * (3.5 + rand() * 15), 0, -(i / shaftCount) * 56 + rand() * 2, 1.2 + rand() * 2.6], i * 4);
  }
  shaftGeo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4));
  shaftGeo.instanceCount = shaftCount;
  const shafts = new THREE.Mesh(shaftGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCausticTime: uniforms.uCausticTime, uKeep: { value: 1 }, uLinear: uniforms.uLinear },
    vertexShader: /* glsl */`
      attribute vec4 aBase; varying vec3 vW; varying vec2 vP; varying float vEnd;
      ${AXIS_GLSL}
      ${SUN_GLSL}
      void main() {
        // cuộn vòng trong khoảng 56 m trước mặt
        float z = cameraPosition.z + 8.0 - mod(cameraPosition.z + 8.0 - aBase.z, 56.0);
        vec3 root = vec3(axisX(z) + aBase.x, axisY(z) - 4.8, z);
        vEnd = 1.0 - smoothstep(36.0, 48.0, cameraPosition.z - z);
        vec3 along = SUN_DIR * position.y * 21.0;
        vec3 side = normalize(cross(SUN_DIR, cameraPosition - root));
        vW = root + along + side * position.x * aBase.w * (0.6 + position.y * 0.7);
        vP = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uCausticTime, uKeep, uLinear; varying vec3 vW; varying vec2 vP; varying float vEnd;
      ${SUN_GLSL}
      ${AXIS_GLSL}
      void main() {
        vec2 q = sunUV(vW, uCausticTime);
        float b = beam(q * 0.55, uCausticTime);
        float streak = 0.55 + 0.45 * sin(q.x * 4.1 + sin(q.y * 2.3 + uCausticTime * 0.6) * 1.4);
        float a = (1.0 - smoothstep(0.1, 0.5, abs(vP.x))) * smoothstep(0.0, 0.22, vP.y) * (1.0 - smoothstep(0.45, 1.0, vP.y));
        a *= (0.3 + b * b) * streak * 0.34 * uKeep * vEnd;
        a *= smoothstep(${(R + 0.6).toFixed(2)}, ${(R + 2.6).toFixed(2)}, radialDist(vW)) * smoothstep(3.0, 9.0, length(vW - cameraPosition));
        vec3 col = vec3(0.62, 0.92, 0.96);
        gl_FragColor = vec4(mix(col, col * col, uLinear), a);
      }`,
  }));
  shafts.frustumCulled = false;
  group.add(shafts);

  // ---------- mặt nước chuyển động ----------
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(150, 150).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    uniforms: { uCausticTime: uniforms.uCausticTime, uLinear: uniforms.uLinear, uLight: uDay },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uCausticTime, uLinear, uLight; varying vec3 vW;
      ${SUN_GLSL}
      ${WAVE_GLSL}
      void main() {
        vec3 V = normalize(vW - cameraPosition);
        vec2 g = slope(vW.xz * 1.9, uCausticTime) * 0.8;
        vec3 n = normalize(vec3(-g.x, -1.0, -g.y));
        float c = dot(-V, n);
        float window_ = smoothstep(0.5, 0.7, c);                   // cửa sổ Snell
        // sóng nhỏ thì vỡ thành từng mảng sáng, đan thành mạng như mặt nước thật nhìn từ dưới lên
        float net = caustic(vW.xz * 0.33, uCausticTime * 0.55) + caustic(vW.xz * 0.81 + 2.0, uCausticTime * 0.8 + 3.0) * 0.8;
        float tilt = clamp(dot(g, vec2(0.7, 0.3)) * 2.4 + 0.5, 0.0, 1.0);
        vec3 deep = vec3(0.02, 0.17, 0.30) + vec3(0.0, 0.10, 0.12) * tilt;
        vec3 sky = mix(vec3(0.16, 0.58, 0.72), vec3(0.62, 0.94, 0.98), smoothstep(0.6, 1.0, c));
        sky += vec3(0.5, 0.85, 0.9) * net * 0.55;
        vec3 col = mix(deep, sky, window_);
        vec3 bent = normalize(V - n * 0.34);
        float toSun = max(dot(bent, SUN_DIR), 0.0);
        // quầng chói rộng quanh mặt trời và điểm lóe gắt trên các mảng sóng
        col += vec3(1.0, 0.97, 0.86) * (pow(toSun, 9.0) * 0.65 + pow(toSun, 90.0) * 1.6 + pow(toSun, 600.0) * 5.0);
        float fade = 1.0 - smoothstep(30.0, 90.0, length(vW.xz - cameraPosition.xz));
        // xuống sâu thì mặt nước mất dần
        col *= uLight;
        gl_FragColor = vec4(mix(pow(col, vec3(1.0 / 2.2)), col, uLinear), fade * 0.97 * smoothstep(0.04, 0.5, uLight));
      }`,
  }));
  surface.renderOrder = -1;
  group.add(surface);

  // ---------- mặt nước nông trong rừng ngập mặn ----------
  // Bám đúng mực nước dọc đường hầm; gần thì trong để thấy cây, xa thì soi bóng màu nước;
  // sát thân ống thì tan dần, không cắt thành mảng cứng.
  const shallow = new THREE.Mesh(new THREE.PlaneGeometry(150, 170, 1, 170).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    uniforms: { uCausticTime: uniforms.uCausticTime, uLinear: uniforms.uLinear },
    vertexShader: /* glsl */`
      varying vec3 vW;
      ${WATER_GLSL}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        w.y = waterLine(w.z);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uCausticTime, uLinear; varying vec3 vW;
      ${AXIS_GLSL}
      ${SUN_GLSL}
      ${WAVE_GLSL}
      void main() {
        float out_ = radialDist(vW) - ${R.toFixed(2)};
        if (out_ < 0.0) discard;
        vec3 V = normalize(vW - cameraPosition);
        vec2 g = slope(vW.xz * 1.5, uCausticTime);
        g /= 1.0 + 0.07 * length(vW.xz - cameraPosition.xz);
        float c = abs(dot(V, normalize(vec3(-g.x, -1.0, -g.y))));
        float mirror = 1.0 - smoothstep(0.07, 0.34, c);
        float lines = caustic(vW.xz * 0.06, uCausticTime * 0.35);
        float glint = smoothstep(0.08, 0.36, g.x + g.y);
        vec3 col = mix(vec3(0.82, 0.96, 0.93), vec3(0.04, 0.33, 0.33) + vec3(0.14, 0.28, 0.24) * glint, mirror);
        float a = mix(0.015 + lines * 0.2 + glint * 0.07, 0.66, mirror);
        a *= smoothstep(0.0, 2.8, out_) * (1.0 - smoothstep(42.0, 80.0, length(vW.xz - cameraPosition.xz)));
        // cuối rừng mực nước dâng lên; tan hẳn trước đó để khỏi thành một dải sẫm chắn ngang
        a *= smoothstep(-64.0, -36.0, vW.z);
        gl_FragColor = vec4(mix(col, pow(col, vec3(2.2)), uLinear), a);
      }`,
  }));
  shallow.renderOrder = -1;
  shallow.frustumCulled = false;
  group.add(shallow);

  // ---------- hạt trôi, sinh vật phù du ----------
  function motes(count, size, color, opacity, speed) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([rand() * 34, rand() * 14, rand() * 30], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: uniforms.uTime, uCentre: { value: new THREE.Vector3() }, uSize: { value: size }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uScale: uniforms.uPointScale },
      vertexShader: /* glsl */`
        uniform float uTime, uSize, uScale; uniform vec3 uCentre; varying float vA;
        ${AXIS_GLSL}
        ${WATER_GLSL}
        void main() {
          vec3 box = vec3(34.0, 14.0, 30.0);
          vec3 drift = vec3(${CURRENT.x.toFixed(3)}, -0.03, ${CURRENT.y.toFixed(3)}) * uTime * ${speed.toFixed(2)};
          drift.x += sin(uTime * 0.7 + position.y * 3.0) * 0.14;
          drift.y += sin(uTime * 0.5 + position.x * 2.0) * 0.1;
          vec3 w = mod(position + drift - uCentre + box * 0.5, box) - box * 0.5 + uCentre;
          vec4 mv = viewMatrix * vec4(w, 1.0);
          vA = smoothstep(1.0, 3.0, -mv.z) * (1.0 - smoothstep(12.0, 24.0, -mv.z));
          if (radialDist(w) < ${(R + 1.25).toFixed(2)} && w.y > axisY(w.z) - 1.7) vA = 0.0;   // không lọt vào lối đi
          if (w.y > waterLine(w.z)) vA = 0.0;
          gl_PointSize = uSize * uScale / max(-mv.z, 0.5);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform float uOpacity; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = (1.0 - smoothstep(0.18, 0.5, d)) * uOpacity * vA;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uColor, a);
        }`,
    }));
    pts.frustumCulled = false;
    group.add(pts);
    return pts;
  }
  const snow = motes(2200, 0.022, 0xbfe4ee, 0.55, 1);
  const plankton = motes(420, 0.035, 0x7fffd8, 0.7, 1.8);

  // ---------- bọt khí: phun từ các khe đá hai bên, mỗi bọt một cỡ một tốc độ ----------
  const vents = [];
  for (let z = -84, i = 0; z > -332; z -= 17, i++) {
    const x = axisX(z) + (i % 2 ? 1 : -1) * (7 + rand() * 2.5);
    vents.push(new THREE.Vector3(x, ground(x, z) + 0.2, z));
  }
  const BN = 900;
  const bpos = new Float32Array(BN * 3), bdata = new Float32Array(BN * 3);
  for (let i = 0; i < BN; i++) {
    const v = vents[i % vents.length];
    bpos.set([v.x + (rand() - 0.5) * 0.35, v.y, v.z + (rand() - 0.5) * 0.35], i * 3);
    const size = 0.025 + rand() ** 3 * 0.11;
    bdata.set([rand(), 0.55 + size * 7 + rand() * 0.3, size], i * 3);   // pha, tốc độ, cỡ
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  bg.setAttribute('aData', new THREE.BufferAttribute(bdata, 3));
  const bubbles = new THREE.Points(bg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: uniforms.uTime, uScale: uniforms.uPointScale, uLinear: uniforms.uLinear },
    vertexShader: /* glsl */`
      attribute vec3 aData; uniform float uTime, uScale; varying float vA;
      ${AXIS_GLSL}
      ${WATER_GLSL}
      void main() {
        float H = 13.0;
        float h = mod(uTime * aData.y + aData.x * H, H);
        vec3 w = position + vec3(sin(uTime * 2.3 + aData.x * 40.0 + h * 1.7) * 0.09 + h * 0.03, h, cos(uTime * 1.9 + aData.x * 31.0 + h) * 0.08);
        vec4 mv = viewMatrix * vec4(w, 1.0);
        vA = smoothstep(0.0, 0.5, h) * (1.0 - smoothstep(10.0, 13.0, h)) * (1.0 - smoothstep(30.0, 46.0, -mv.z));
        if (radialDist(w) < ${(R + 1.3).toFixed(2)} || w.y > waterLine(w.z)) vA = 0.0;
        gl_PointSize = aData.z * (1.0 + h * 0.035) * uScale / max(-mv.z, 0.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uLinear; varying float vA;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p) * 2.0;
        if (d > 1.0 || vA < 0.003) discard;
        float rim = smoothstep(0.55, 0.92, d) * (1.0 - smoothstep(0.92, 1.0, d));
        float spark = 1.0 - smoothstep(0.0, 0.2, length(p - vec2(-0.15, -0.17)));
        float a = (rim * 0.75 + spark + 0.06) * vA;
        vec3 col = vec3(0.7, 0.93, 1.0) * (1.0 + spark * 1.6 * uLinear);
        gl_FragColor = vec4(col, a * 0.85);
      }`,
  }));
  bubbles.frustumCulled = false;
  group.add(bubbles);

  return {
    group, surface,
    obstacles: garden.obstacles,
    update(camera, keep) {
      const z = camera.position.z, level = surfaceY(z), forest = mangroveK(z);
      garden.update(z);
      // trong rừng ngập mặn dùng mặt nước nông; bầu trời và tia nắng vẫn là của cảnh cũ
      shallow.visible = forest >= 0.02 && camera.position.y < level;
      shallow.position.set(axisX(z), 0, z);
      surface.visible = forest < 0.02 && camera.position.y < level;
      surface.position.set(camera.position.x, level - 0.4, z);
      snow.material.uniforms.uCentre.value.copy(camera.position);
      snow.material.uniforms.uOpacity.value = 0.55 * (0.4 + 0.6 * uDay.value);
      plankton.material.uniforms.uCentre.value.copy(camera.position);
      shafts.material.uniforms.uKeep.value = keep * Math.min(1, uDay.value) ** 1.5 * (1 - forest);
    },
    setQuality(level) {
      garden.setDensity(level === 'low' ? 0.35 : level === 'medium' ? 0.66 : 1);
      shafts.visible = level !== 'low';
      shaftGeo.instanceCount = level === 'medium' ? 24 : shaftCount;
      snow.geometry.setDrawRange(0, level === 'low' ? 500 : level === 'medium' ? 1200 : 2200);
      plankton.visible = level !== 'low';
      bubbles.geometry.setDrawRange(0, level === 'low' ? 220 : level === 'medium' ? 520 : BN);
    },
  };
}
