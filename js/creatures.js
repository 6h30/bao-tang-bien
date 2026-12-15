// Sinh vật: dựng hình bằng mã, tự bơi. Muốn thay bằng mô hình 3D thật (.glb)
// thì giữ nguyên "pos, vel, radius" của mỗi cá thể, chỉ thay "obj".
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { R, axisX, axisY, seabedY, surfaceY, rng } from './shared.js';
import { mudMound, mudShelf, shelfLift, SHELF_SLOPE } from './mangrove.js';
import { SPECIES } from './species.js';
import { drape, loadImage } from './textures.js';

const rand = rng(2026);
const Z = Object.fromEntries(SPECIES.map((s) => [s.id, s.z]));
const clamp = THREE.MathUtils.clamp;
const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(0, 0, 1);

// ---------------- tiện ích ----------------
function curve1d(points) {
  return (t) => {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 0; i < points.length - 1; i++) {
      const [a, va] = points[i], [b, vb] = points[i + 1];
      if (t <= b) {
        const k = (t - a) / (b - a);
        const p0 = points[Math.max(0, i - 1)][1], p3 = points[Math.min(points.length - 1, i + 2)][1];
        const k2 = k * k, k3 = k2 * k;
        return Math.max(0.004, 0.5 * (2 * va + (vb - p0) * k + (2 * p0 - 5 * va + 4 * vb - p3) * k2 + (3 * va - p0 - 3 * vb + p3) * k3));
      }
    }
    return points[points.length - 1][1];
  };
}

function loft(len, top, bot, wid, segs = 40, radial = 20) {
  const ft = curve1d(top), fb = curve1d(bot), fw = curve1d(wid);
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, x = len / 2 - t * len;
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a);
      pos.push(x, c >= 0 ? c * ft(t) : c * fb(t), Math.sin(a) * fw(t));
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  const out = g.toNonIndexed();
  return out;
}

// chia nhỏ tam giác để vây uốn theo thân
function tessellate(geo, maxEdge) {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const a = src.attributes.position.array, out = [];
  const split = (p, q, r, depth) => {
    const d = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    const e = [d(p, q), d(q, r), d(r, p)];
    const m = Math.max(...e);
    if (m <= maxEdge || depth > 7) { out.push(...p, ...q, ...r); return; }
    const mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2];
    const i = e.indexOf(m);
    if (i === 0) { const h = mid(p, q); split(p, h, r, depth + 1); split(h, q, r, depth + 1); }
    else if (i === 1) { const h = mid(q, r); split(p, q, h, depth + 1); split(p, h, r, depth + 1); }
    else { const h = mid(r, p); split(p, q, h, depth + 1); split(h, q, r, depth + 1); }
  };
  for (let i = 0; i < a.length; i += 9) split([a[i], a[i + 1], a[i + 2]], [a[i + 3], a[i + 4], a[i + 5]], [a[i + 6], a[i + 7], a[i + 8]], 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((out.length / 3) * 2), 2));
  return g;
}

function shapeFrom(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p.length === 4) s.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    else s.lineTo(p[0], p[1]);
  }
  return s;
}

function tracePath(x, P, pts) {
  x.beginPath();
  x.moveTo(P.X(pts[0][0]), P.Y(pts[0][1]));
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p.length === 4) x.quadraticCurveTo(P.X(p[0]), P.Y(p[1]), P.X(p[2]), P.Y(p[3]));
    else x.lineTo(P.X(p[0]), P.Y(p[1]));
  }
  x.closePath();
}

function fishKit(spec) {
  const { len, top, bot, wid, fins = [], pectoral, paint } = spec;
  const parts = [loft(len, top, bot, wid, spec.segs, spec.radial)];
  for (const pts of fins) parts.push(tessellate(new THREE.ShapeGeometry(shapeFrom(pts), 8), len * (spec.edge ?? 0.09)));
  if (pectoral) {
    const [px, py] = pectoral.pts[0];
    const t = (len / 2 - px) / len;
    const w = curve1d(wid)(t) * 0.85;
    for (const side of [1, -1]) {
      const g = new THREE.ShapeGeometry(shapeFrom(pectoral.pts), 6);
      g.translate(-px, -py, 0);
      g.rotateX(-side * pectoral.flare);
      g.translate(px, py, side * w);
      parts.push(tessellate(g, len * 0.12));
    }
  }
  const geo = mergeGeometries(parts);

  geo.computeBoundingBox();
  const bb = geo.boundingBox, rx = bb.max.x - bb.min.x, ry = bb.max.y - bb.min.y;
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (bb.max.x - pos.getX(i)) / rx, (pos.getY(i) - bb.min.y) / ry);

  const c = document.createElement('canvas');
  const sharp = spec.skin ? 2 : 1;
  c.width = 512 * sharp; c.height = 256 * sharp;
  const x = c.getContext('2d');
  x.scale(sharp, sharp);
  const P = {
    X: (v) => ((bb.max.x - v) / rx) * 512,
    Y: (v) => (1 - (v - bb.min.y) / ry) * 256,
    sx: 512 / rx, sy: 256 / ry, len,
  };
  paint(x, P, spec);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  // da vẽ riêng (anh/da) khớp đúng khuôn của loài; chưa tải được thì giữ hoa văn vẽ bằng mã
  if (spec.skin) {
    const img = new Image();
    img.onload = () => { x.drawImage(img, 0, 0, 512, 256); map.needsUpdate = true; };
    img.src = new URL(`../anh/da/${spec.skin}.webp`, import.meta.url).href;
  }
  let glow = null;
  if (spec.glow) {
    const gc = document.createElement('canvas');
    gc.width = 512; gc.height = 256;
    const gx = gc.getContext('2d');
    gx.fillStyle = '#000'; gx.fillRect(0, 0, 512, 256);
    spec.glow(gx, P, spec);
    glow = new THREE.CanvasTexture(gc);
    glow.colorSpace = THREE.SRGBColorSpace;
  }
  return { geo, map, glow, spec };
}

function swimMaterial(kit) {
  const { len, wave } = kit.spec;
  const mat = new THREE.MeshStandardMaterial({
    map: kit.map, emissiveMap: kit.glow ?? kit.map, emissive: 0xffffff, emissiveIntensity: kit.spec.emissive ?? 0.26,
    roughness: 0.55, metalness: 0.08, side: THREE.DoubleSide,
  });
  mat.userData.u = {
    uPhase: { value: rand() * 6.28 }, uAmp: { value: wave.amp * len },
    uK: { value: wave.k / len }, uHead: { value: len / 2 }, uLen: { value: len },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uPhase, uAmp, uK, uHead, uLen;
        #ifdef USE_INSTANCING
          attribute float aPhase;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = uPhase;
        #ifdef USE_INSTANCING
          ph += aPhase;
        #endif
        float wv = clamp((uHead - position.x) / uLen - 0.16, 0.0, 1.2);
        transformed.z += sin(position.x * uK + ph) * uAmp * wv * wv * 1.7;`);
  };
  mat.customProgramCacheKey = () => 'swim';
  return mat;
}

const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xe8eef0, roughness: 0.2, emissive: 0x333333 });
const eyeBlack = new THREE.MeshStandardMaterial({ color: 0x05080a, roughness: 0.05, metalness: 0.4 });
const eyeGeo = new THREE.SphereGeometry(1, 14, 10);

function addEyes(group, x, y, z, r, iris = eyeWhite) {
  for (const side of [1, -1]) {
    const w = new THREE.Mesh(eyeGeo, iris);
    w.scale.set(r, r, r * 0.55);
    w.position.set(x, y, side * z);
    const p = new THREE.Mesh(eyeGeo, eyeBlack);
    p.scale.set(r * 0.62, r * 0.62, r * 0.4);
    p.position.set(x + r * 0.12, y, side * (z + r * 0.34));
    w.userData.eye = p.userData.eye = r;
    group.add(w, p);
  }
}

function makeFish(kit) {
  const g = new THREE.Group();
  const mat = swimMaterial(kit);
  g.add(new THREE.Mesh(kit.geo, mat));
  const { len, eye, wid } = kit.spec;
  const w = curve1d(wid)(eye.t);
  addEyes(g, len / 2 - eye.t * len, eye.y, w * (eye.out ?? 0.86), eye.r, eye.iris);
  return { g, u: mat.userData.u };
}

const _f = new THREE.Vector3();
function orient(obj, vel, bank = 0) {
  _f.copy(vel).normalize();
  obj.rotation.set(bank, Math.atan2(-_f.z, _f.x), Math.asin(clamp(_f.y, -1, 1)), 'YZX');
}

// bơi vòng quanh đường hầm: góc 0 là bên phải, PI/2 là ngay trên đầu
function orbit({ zc, th, dth, r, dr = 0.6, dz, w, ph }) {
  return (t, out) => {
    const a = w * t + ph;
    const ang = th + dth * Math.sin(a);
    const rad = r + dr * Math.sin(a * 1.7 + ph);
    const z = zc + dz * Math.cos(a);
    return out.set(axisX(z) + Math.cos(ang) * rad, axisY(z) + Math.sin(ang) * rad, z);
  };
}

const _next = new THREE.Vector3();
function swimmer(obj, path, { radius, beat, u, onUpdate }) {
  const item = { obj, pos: new THREE.Vector3(), vel: new THREE.Vector3(1, 0, 0), radius };
  item.update = (dt, t) => {
    path(t, item.pos);
    path(t + 0.12, _next);
    item.vel.subVectors(_next, item.pos).divideScalar(0.12);
    obj.position.copy(item.pos);
    orient(obj, item.vel);
    if (u) u.uPhase.value += dt * (beat + Math.min(item.vel.length(), 4) * 1.2);
    onUpdate?.(dt, t);
  };
  return item;
}

// ---------------- các loài cá ----------------
const clownSpec = {
  skin: 'khoang-co',
  len: 0.74,
  top: [[0, 0.02], [0.08, 0.11], [0.25, 0.175], [0.48, 0.185], [0.72, 0.13], [0.9, 0.07], [1, 0.06]],
  bot: [[0, 0.02], [0.08, 0.08], [0.25, 0.15], [0.48, 0.165], [0.72, 0.12], [0.9, 0.065], [1, 0.055]],
  wid: [[0, 0.015], [0.1, 0.06], [0.3, 0.095], [0.55, 0.08], [0.85, 0.03], [1, 0.012]],
  wave: { amp: 0.14, k: 6 },
  eye: { t: 0.15, y: 0.045, r: 0.033, iris: new THREE.MeshStandardMaterial({ color: 0xd9871c, emissive: 0x40200a }) },
  fins: [
    [[0.17, 0.14], [0.09, 0.29, 0.0, 0.23], [-0.05, 0.19], [-0.14, 0.3, -0.24, 0.2], [-0.24, 0.1], [0.1, 0.15]],
    [[-0.1, -0.13], [-0.15, -0.3, -0.27, -0.22], [-0.27, -0.08]],
    [[0.06, -0.14], [0.02, -0.31, -0.1, -0.26], [-0.04, -0.15]],
    [[-0.35, 0.055], [-0.52, 0.22, -0.55, 0.0], [-0.52, -0.22, -0.35, -0.055]],
  ],
  pectoral: { pts: [[0.12, -0.03], [0.04, 0.04, -0.07, -0.02], [-0.05, -0.16, 0.08, -0.08]], flare: 0.7 },
  paint(x, P, spec) {
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#e85d05'); g.addColorStop(0.5, '#ff7d12'); g.addColorStop(1, '#ff9a2e');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    const band = (cx, w, bulge) => {
      x.beginPath();
      x.moveTo(P.X(cx + w), 0);
      x.quadraticCurveTo(P.X(cx + w - bulge), 128, P.X(cx + w), 256);
      x.lineTo(P.X(cx - w), 256);
      x.quadraticCurveTo(P.X(cx - w - bulge), 128, P.X(cx - w), 0);
      x.closePath();
      x.fillStyle = '#fbf7ee'; x.fill();
      x.lineWidth = 7; x.strokeStyle = '#17100c'; x.stroke();
    };
    band(0.15, 0.027, 0.02);
    band(-0.04, 0.036, -0.075);
    band(-0.305, 0.024, 0.0);
    x.lineWidth = 9; x.strokeStyle = '#17100c';
    for (const f of [...spec.fins, spec.pectoral.pts]) { tracePath(x, P, f); x.stroke(); }
  },
};

const tangSpec = {
  skin: 'duoi-gai',
  len: 0.95,
  top: [[0, 0.02], [0.08, 0.15], [0.25, 0.26], [0.48, 0.27], [0.74, 0.17], [0.92, 0.05], [1, 0.045]],
  bot: [[0, 0.02], [0.08, 0.1], [0.25, 0.23], [0.48, 0.25], [0.74, 0.16], [0.92, 0.05], [1, 0.045]],
  wid: [[0, 0.012], [0.12, 0.05], [0.35, 0.07], [0.6, 0.055], [0.9, 0.018], [1, 0.012]],
  wave: { amp: 0.08, k: 5 },
  eye: { t: 0.14, y: 0.09, r: 0.032 },
  fins: [
    [[0.22, 0.22], [-0.02, 0.4, -0.33, 0.12], [-0.2, 0.15]],
    [[0.08, -0.22], [-0.1, -0.37, -0.34, -0.11], [-0.2, -0.15]],
    [[-0.45, 0.045], [-0.67, 0.22], [-0.62, 0.0, -0.67, -0.22], [-0.45, -0.045]],
  ],
  pectoral: { pts: [[0.17, -0.02], [0.06, 0.05, -0.08, 0.0], [-0.03, -0.12, 0.13, -0.08]], flare: 0.55 },
  paint(x, P, spec) {
    x.fillStyle = '#1257e0'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#071433';
    tracePath(x, P, [[0.34, 0.1], [0.2, 0.27, -0.1, 0.25], [-0.33, 0.2, -0.47, 0.02], [-0.3, -0.03], [-0.22, 0.1, -0.08, 0.09], [-0.13, -0.07, 0.04, -0.08], [0.16, -0.05, 0.17, 0.06]]);
    x.fill();
    x.fillStyle = '#ffd21f'; tracePath(x, P, spec.fins[2]); x.fill();
    x.lineWidth = 8; x.strokeStyle = '#071433';
    x.beginPath();
    x.moveTo(P.X(-0.46), P.Y(0.05)); x.lineTo(P.X(-0.67), P.Y(0.22));
    x.moveTo(P.X(-0.46), P.Y(-0.05)); x.lineTo(P.X(-0.67), P.Y(-0.22));
    x.stroke();
    x.fillStyle = '#ffd21f'; tracePath(x, P, spec.pectoral.pts.map((p) => p)); x.globalAlpha = 0.5; x.fill(); x.globalAlpha = 1;
  },
};

const napoleonSpec = {
  skin: 'napoleon',
  len: 2.3,
  top: [[0, 0.05], [0.05, 0.3], [0.11, 0.55], [0.18, 0.49], [0.34, 0.55], [0.55, 0.5], [0.76, 0.31], [0.9, 0.2], [1, 0.19]],
  bot: [[0, 0.1], [0.07, 0.24], [0.2, 0.38], [0.45, 0.47], [0.72, 0.31], [0.9, 0.2], [1, 0.18]],
  wid: [[0, 0.07], [0.1, 0.22], [0.3, 0.29], [0.55, 0.24], [0.82, 0.1], [1, 0.045]],
  wave: { amp: 0.055, k: 5 },
  eye: { t: 0.17, y: 0.2, r: 0.065, out: 0.93 },
  fins: [
    [[0.45, 0.5], [0.1, 0.74], [-0.4, 0.68], [-0.8, 0.5, -0.78, 0.22], [-0.4, 0.35]],
    [[-0.1, -0.44], [-0.45, -0.7], [-0.78, -0.48, -0.78, -0.2], [-0.45, -0.34]],
    [[-1.09, 0.18], [-1.52, 0.38], [-1.62, 0.0, -1.52, -0.36], [-1.09, -0.17]],
  ],
  pectoral: { pts: [[0.42, -0.05], [0.15, 0.1, -0.1, -0.05], [-0.1, -0.35, 0.28, -0.28]], flare: 0.7 },
  paint(x, P, spec) {
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#1c6f72'); g.addColorStop(0.55, '#2f9d8c'); g.addColorStop(1, '#7cc4a4');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.strokeStyle = 'rgba(12,52,66,.55)'; x.lineWidth = 2.4;
    for (let i = 70; i < 470; i += 8) {
      x.beginPath();
      for (let y = 0; y <= 256; y += 8) x.lineTo(i + Math.sin(y * 0.14 + i) * 3, y);
      x.stroke();
    }
    x.strokeStyle = '#0f4a7c'; x.lineWidth = 3.5;
    const ex = P.X(0.76), ey = P.Y(0.2);
    for (let k = 0; k < 9; k++) {
      const a = -0.4 + k * 0.72;
      x.beginPath();
      x.moveTo(ex + Math.cos(a) * 14, ey + Math.sin(a) * 14);
      x.quadraticCurveTo(ex + Math.cos(a + 0.35) * 36, ey + Math.sin(a + 0.35) * 36, ex + Math.cos(a) * 58, ey + Math.sin(a) * 58);
      x.stroke();
    }
    x.fillStyle = '#6f8f7a'; x.globalAlpha = 0.6;
    x.beginPath(); x.ellipse(P.X(1.13), P.Y(-0.04), 20, 17, 0, 0, 6.29); x.fill(); x.globalAlpha = 1;
    x.fillStyle = '#c9d65a'; tracePath(x, P, spec.fins[2]); x.globalAlpha = 0.45; x.fill(); x.globalAlpha = 1;
    x.strokeStyle = '#e4ee8a'; x.lineWidth = 5; tracePath(x, P, spec.fins[2]); x.stroke();
  },
};

const sardineSpec = {
  skin: 'ca-trich',
  len: 0.56, segs: 14, radial: 8, edge: 0.3,
  top: [[0, 0.01], [0.1, 0.05], [0.35, 0.075], [0.65, 0.058], [0.9, 0.022], [1, 0.018]],
  bot: [[0, 0.01], [0.1, 0.05], [0.35, 0.08], [0.65, 0.056], [0.9, 0.022], [1, 0.018]],
  wid: [[0, 0.008], [0.15, 0.032], [0.4, 0.042], [0.7, 0.026], [1, 0.008]],
  wave: { amp: 0.13, k: 5 },
  eye: { t: 0.11, y: 0.012, r: 0.019 },
  fins: [
    [[0.04, 0.072], [-0.04, 0.14], [-0.08, 0.065]],
    [[-0.26, 0.018], [-0.39, 0.11], [-0.33, 0.0], [-0.39, -0.11], [-0.26, -0.018]],
  ],
  paint(x) {
    const g = x.createLinearGradient(0, 40, 0, 220);
    g.addColorStop(0, '#2e5f80'); g.addColorStop(0.45, '#8fc3d8'); g.addColorStop(0.55, '#f1fbff'); g.addColorStop(1, '#cfe3ea');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#e7c765'; x.fillRect(0, 118, 400, 9);
  },
};

const sharkFins = [
  [[0.42, 0.28], [0.12, 0.62, -0.22, 0.82], [-0.14, 0.45, -0.34, 0.27], [0.1, 0.25]],
  [[-0.82, 0.14], [-0.95, 0.3], [-1.08, 0.12]],
  [[-0.72, -0.14], [-0.95, -0.34], [-1.0, -0.12]],
  [[-1.4, 0.07], [-1.75, 0.4, -2.18, 0.76], [-1.9, 0.28, -1.84, 0.03], [-1.98, -0.36], [-1.62, -0.14, -1.4, -0.06]],
];
const sharkSpec = {
  skin: 'ca-map',
  len: 3.1,
  top: [[0, 0.025], [0.06, 0.16], [0.2, 0.3], [0.4, 0.34], [0.62, 0.24], [0.82, 0.12], [1, 0.07]],
  bot: [[0, 0.025], [0.06, 0.1], [0.2, 0.24], [0.4, 0.28], [0.62, 0.18], [0.82, 0.09], [1, 0.06]],
  wid: [[0, 0.04], [0.08, 0.2], [0.25, 0.29], [0.45, 0.27], [0.7, 0.15], [0.9, 0.055], [1, 0.035]],
  wave: { amp: 0.085, k: 5.2 },
  eye: { t: 0.1, y: 0.05, r: 0.038, out: 0.96, iris: new THREE.MeshStandardMaterial({ color: 0x9a9a6a }) },
  fins: sharkFins,
  pectoral: { pts: [[0.6, -0.16], [0.28, -0.4, -0.08, -0.82], [0.05, -0.45, 0.14, -0.2]], flare: 0.85 },
  paint(x, P, spec) {
    x.fillStyle = '#8d8a7c'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#eef0ea';
    x.beginPath();
    x.moveTo(0, P.Y(-0.01));
    x.quadraticCurveTo(P.X(0.5), P.Y(-0.12), P.X(-0.2), P.Y(-0.05));
    x.quadraticCurveTo(P.X(-0.9), P.Y(0.0), P.X(-1.4), P.Y(-0.03));
    x.lineTo(P.X(-1.5), 256); x.lineTo(0, 256); x.fill();
    const tip = (tx, ty, rr, color) => {
      x.fillStyle = color; x.beginPath();
      x.ellipse(P.X(tx), P.Y(ty), rr * P.sx, rr * P.sy, 0, 0, 6.29); x.fill();
    };
    tip(-0.17, 0.82, 0.3, '#e9ebe2');
    tip(-0.19, 0.84, 0.22, '#0d0f10');
    tip(-2.18, 0.76, 0.24, '#0d0f10');
    tip(-1.98, -0.36, 0.2, '#0d0f10');
    tip(-0.08, -0.82, 0.24, '#0d0f10');
    tip(-0.95, -0.34, 0.1, '#0d0f10');
    x.strokeStyle = 'rgba(40,40,36,.5)'; x.lineWidth = 2.5;
    for (let k = 0; k < 5; k++) {
      x.beginPath();
      x.moveTo(P.X(0.82 - k * 0.07), P.Y(0.1)); x.quadraticCurveTo(P.X(0.79 - k * 0.07), P.Y(0), P.X(0.82 - k * 0.07), P.Y(-0.1)); x.stroke();
    }
  },
};

const butterSpec = {
  ...tangSpec, len: 0.5, segs: 16, radial: 10, edge: 0.25,
  top: tangSpec.top.map(([t, v]) => [t, v * 0.55]), bot: tangSpec.bot.map(([t, v]) => [t, v * 0.55]),
  wid: tangSpec.wid.map(([t, v]) => [t, v * 0.55]),
  fins: tangSpec.fins.map((f) => f.map((p) => p.map((v) => v * 0.53))),
  pectoral: undefined,
  paint(x, P) {
    x.fillStyle = '#ffd640'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#1b1a17'; x.fillRect(P.X(0.18), 0, 22, 256);
    x.fillStyle = '#fff6d0'; x.fillRect(P.X(0.13), 0, 14, 256);
  },
};

// ---------------- biển sâu ----------------
const lanternDots = (x, P, color, r) => {
  x.fillStyle = color;
  const dot = (px, py, k = 1) => { x.beginPath(); x.ellipse(P.X(px), P.Y(py), r * k * P.sx, r * k * P.sy, 0, 0, 6.29); x.fill(); };
  for (let i = 0; i < 9; i++) dot(0.2 - i * 0.055, -0.062 + Math.abs(i - 3) * 0.004);
  for (let i = 0; i < 4; i++) dot(0.12 - i * 0.1, -0.015, 0.8);
  dot(0.23, -0.02, 1.5);
  dot(-0.27, 0.0, 1.3);
};
const lanternSpec = {
  skin: 'den-long',
  len: 0.62, segs: 24, radial: 14, edge: 0.14, emissive: 1.5,
  top: [[0, 0.03], [0.1, 0.085], [0.3, 0.1], [0.6, 0.072], [0.88, 0.03], [1, 0.026]],
  bot: [[0, 0.03], [0.1, 0.08], [0.3, 0.095], [0.6, 0.065], [0.88, 0.028], [1, 0.024]],
  wid: [[0, 0.015], [0.12, 0.048], [0.35, 0.052], [0.65, 0.032], [1, 0.01]],
  wave: { amp: 0.11, k: 5 },
  eye: { t: 0.13, y: 0.02, r: 0.037, out: 0.8 },
  fins: [
    [[0.06, 0.095], [-0.02, 0.17], [-0.09, 0.078]],
    [[-0.29, 0.026], [-0.43, 0.11], [-0.37, 0.0], [-0.43, -0.11], [-0.29, -0.026]],
  ],
  paint(x, P) {
    const g = x.createLinearGradient(0, 40, 0, 220);
    g.addColorStop(0, '#101c2c'); g.addColorStop(0.55, '#34495e'); g.addColorStop(1, '#223244');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    lanternDots(x, P, '#c9fbff', 0.014);
  },
  glow(x, P) {
    x.fillStyle = '#0a1018'; x.fillRect(0, 0, 512, 256);
    lanternDots(x, P, '#6ff0ff', 0.016);
  },
};

const anglerSpec = {
  skin: 'can-cau',
  len: 1.15, emissive: 0.85,
  top: [[0, 0.1], [0.06, 0.3], [0.22, 0.43], [0.45, 0.38], [0.7, 0.2], [0.9, 0.09], [1, 0.08]],
  bot: [[0, 0.2], [0.08, 0.36], [0.25, 0.43], [0.48, 0.35], [0.72, 0.17], [0.9, 0.08], [1, 0.07]],
  wid: [[0, 0.12], [0.1, 0.27], [0.3, 0.32], [0.55, 0.23], [0.8, 0.09], [1, 0.035]],
  wave: { amp: 0.07, k: 5 },
  eye: { t: 0.17, y: 0.18, r: 0.034, out: 0.97, iris: new THREE.MeshStandardMaterial({ color: 0x7aa0a8, emissive: 0x1a3238 }) },
  fins: [
    [[-0.16, 0.25], [-0.36, 0.42, -0.48, 0.2], [-0.42, 0.11]],
    [[-0.18, -0.22], [-0.38, -0.38, -0.48, -0.18], [-0.42, -0.1]],
    [[-0.54, 0.07], [-0.82, 0.24, -0.84, 0.0], [-0.82, -0.24, -0.54, -0.07]],
  ],
  pectoral: { pts: [[0.05, -0.08], [-0.12, 0.04, -0.2, -0.08], [-0.15, -0.22, 0.01, -0.17]], flare: 0.9 },
  paint(x) {
    x.fillStyle = '#3b2833'; x.fillRect(0, 0, 512, 256);
    const r = rng(8);
    for (let i = 0; i < 260; i++) {
      x.fillStyle = r() > 0.5 ? 'rgba(98,66,80,.5)' : 'rgba(24,14,20,.55)';
      x.beginPath(); x.arc(r() * 512, r() * 256, 2 + r() * 6, 0, 6.29); x.fill();
    }
  },
};

const glowTexture = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(160,245,255,.8)'); g.addColorStop(1, 'rgba(60,180,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

function makeAngler(kit) {
  const f = makeFish(kit);
  // miệng và hàm răng
  const dark = new THREE.MeshStandardMaterial({ color: 0x12070b, roughness: 0.9 });
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), dark);
  mouth.scale.set(0.07, 0.155, 0.14);
  mouth.position.set(0.56, -0.05, 0);
  f.g.add(mouth);
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xdfe8e6, emissive: 0x4a5a5c });
  const toothGeo = new THREE.ConeGeometry(0.012, 1, 5);
  for (let i = 0; i < 9; i++) {
    const z = (i / 8 - 0.5) * 0.25;
    const bulge = 1 - Math.pow(i / 4 - 1, 2);
    for (const [y, dir, long] of [[0.085, -1, 0.1], [-0.19, 1, 0.14]]) {
      const t = new THREE.Mesh(toothGeo, toothMat);
      const h = long * (i % 2 ? 0.65 : 1);
      t.scale.set(1, h, 1);
      t.position.set(0.595 + bulge * 0.045, y + dir * h / 2, z);
      if (dir < 0) t.rotation.x = Math.PI;
      f.g.add(t);
    }
  }
  // cần câu và đốm sáng
  const stalk = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.33, 0.34, 0), new THREE.Vector3(0.45, 0.68, 0), new THREE.Vector3(0.68, 0.74, 0), new THREE.Vector3(0.8, 0.5, 0),
  ]);
  const rod = new THREE.Group();
  rod.add(new THREE.Mesh(new THREE.TubeGeometry(stalk, 30, 0.012, 6), new THREE.MeshStandardMaterial({ color: 0x6a4a58, emissive: 0x1c1016 })));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), new THREE.MeshBasicMaterial({ color: 0xd8fdff, fog: false }));
  bulb.position.copy(stalk.getPoint(1));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0x8feaff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.position.copy(bulb.position);
  rod.add(bulb, halo);
  f.g.add(rod);
  let phase = rand() * 6.28;
  f.glowPulse = (dt) => {
    phase += dt;
    rod.rotation.z = Math.sin(phase * 1.1) * 0.05;
    halo.scale.setScalar(0.42 + Math.sin(phase * 2.7) * 0.08 + Math.sin(phase * 6.1) * 0.04);
  };
  return f;
}

// ---------------- cá ngựa ----------------
function makeSeahorse() {
  const spine = new THREE.CatmullRomCurve3([
    [0.07, 0.4], [-0.03, 0.31], [0.0, 0.18], [0.07, 0.06], [0.04, -0.08], [-0.04, -0.2], [-0.05, -0.34],
    [0.02, -0.45], [0.12, -0.44], [0.13, -0.35], [0.06, -0.33], [0.04, -0.38],
  ].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const radius = curve1d([[0, 0.06], [0.1, 0.052], [0.25, 0.098], [0.36, 0.1], [0.5, 0.055], [0.68, 0.032], [0.85, 0.019], [1, 0.007]]);
  const N = 110, M = 14, pos = [], col = [], uvs = [], idx = [];
  const gold = new THREE.Color(0xc98f2c), dark = new THREE.Color(0x6b4317), c = new THREE.Color();
  const side = new THREE.Vector3(0, 0, 1), normal = new THREE.Vector3(), point = new THREE.Vector3(), tangent = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    spine.getPoint(t, point);
    spine.getTangent(t, tangent);
    normal.crossVectors(side, tangent).normalize();
    const ridge = Math.pow(Math.abs(Math.sin(t * 74)), 0.35);
    const r = radius(t) * (0.86 + ridge * 0.2);
    // thêm một cột trùng ở mép nối để ảnh da không bị kéo giãn
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 2;
      pos.push(point.x + normal.x * Math.cos(a) * r, point.y + normal.y * Math.cos(a) * r, Math.sin(a) * r * 0.72);
      c.copy(dark).lerp(gold, ridge * (0.65 + 0.35 * Math.sin((j % M) * 2.3 + i * 0.7)));
      col.push(c.r, c.g, c.b);
      uvs.push(j / M, t);
    }
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j, b = a + 1, cc = a + M + 1, d = b + M + 1;
      idx.push(a, b, cc, b, d, cc);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  body.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  body.setIndex(idx);
  body.computeVertexNormals();
  // hai cột ở mép nối phải có cùng pháp tuyến thì mới không hằn một đường chỉ
  {
    const nm = body.attributes.normal;
    for (let i = 0; i <= N; i++) {
      const a = i * (M + 1), b = a + M;
      const nx = nm.getX(a) + nm.getX(b), ny = nm.getY(a) + nm.getY(b), nz = nm.getZ(a) + nm.getZ(b), l = Math.hypot(nx, ny, nz) || 1;
      nm.setXYZ(a, nx / l, ny / l, nz / l);
      nm.setXYZ(b, nx / l, ny / l, nz / l);
    }
  }

  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x2c1a06 });
  const plain = new THREE.MeshStandardMaterial({ color: 0xc08a30, roughness: 0.6, emissive: 0x2c1a06 });
  // ảnh da cá ngựa (anh/da): các vòng xương ngang quấn quanh thân
  loadImage('vo-ca-ngua', (t) => {
    const bodyTex = t.clone();
    bodyTex.repeat.set(1, 3.2);
    bodyTex.needsUpdate = true;
    skin.vertexColors = false;
    skin.color.set(0xffffff);
    skin.map = skin.emissiveMap = bodyTex;
    skin.emissive.set(0x333333);
    skin.needsUpdate = true;
    const headTex = t.clone();
    headTex.repeat.set(1.5, 1);
    headTex.needsUpdate = true;
    plain.color.set(0xffffff);
    plain.map = plain.emissiveMap = headTex;
    plain.emissive.set(0x333333);
    plain.needsUpdate = true;
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(body, skin));
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), plain);
  head.scale.set(0.085, 0.072, 0.058);
  head.position.set(0.085, 0.405, 0);
  head.rotation.z = -0.35;
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.17, 10), plain);
  snout.position.set(0.2, 0.355, 0);
  snout.rotation.z = Math.PI / 2 - 0.38;
  const lips = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), plain);
  lips.position.set(0.282, 0.322, 0);
  g.add(head, snout, lips);
  for (let i = 0; i < 4; i++) {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.06, 6), plain);
    crown.position.set(0.075 - i * 0.027, 0.482 - i * 0.012, 0);
    crown.rotation.z = 0.25 + i * 0.25;
    g.add(crown);
  }
  addEyes(g, 0.11, 0.422, 0.052, 0.022);
  const finGeo = new THREE.CircleGeometry(0.11, 18, Math.PI * 0.6, Math.PI * 0.8);
  const fin = new THREE.Mesh(finGeo, new THREE.MeshStandardMaterial({ color: 0xffe3a0, emissive: 0x6a4a14, transparent: true, opacity: 0.65, side: THREE.DoubleSide }));
  fin.position.set(-0.005, 0.07, 0);
  g.add(fin);
  let phase = rand() * 6.28;
  return {
    g,
    flutter(dt) {
      phase += dt * 22;
      fin.rotation.y = Math.sin(phase) * 0.45;
    },
  };
}

// ---------------- cá nạng hải ----------------
function makeManta() {
  const H = 3.3, NS = 90, NU = 40;
  const lead = (s) => 1.25 - 1.55 * Math.pow(s, 1.35);
  const trail = (s) => -1.15 + 0.75 * Math.pow(s, 0.8);
  const navy = new THREE.Color(0x16233b), pale = new THREE.Color(0xc4d0de), white = new THREE.Color(0xeef3f5), dark = new THREE.Color(0x222c3c);
  const spots = [];
  const r = rng(5);
  for (let i = 0; i < 16; i++) spots.push([-0.1 - r() * 0.8, (r() - 0.5) * 1.5, 0.045 + r() * 0.07]);

  const surface = (isTop) => {
    const pos = [], col = [], idx = [];
    const c = new THREE.Color();
    for (let i = 0; i <= NS; i++) {
      const sg = (i / NS) * 2 - 1, s = Math.abs(sg);
      for (let j = 0; j <= NU; j++) {
        const u = j / NU;
        const x = lead(s) + (trail(s) - lead(s)) * u;
        const th = 0.36 * Math.pow(1 - s, 2.2) * Math.sin(Math.PI * Math.pow(u, 0.7)) + 0.012;
        const z = sg * H;
        pos.push(x, isTop ? th : -th * 0.55, z);
        if (isTop) {
          c.copy(navy);
          const d = Math.hypot((s - 0.24) / 0.17, (u - 0.2) / 0.17);
          c.lerp(pale, clamp(1.35 - d * 1.25, 0, 0.92));
        } else {
          c.copy(white);
          c.lerp(dark, clamp((s - 0.68) * 3.2, 0, 1));
          c.lerp(dark, clamp((u - 0.9) * 8, 0, 0.7));
          for (const [sx, sz, sr] of spots) if (Math.hypot(x - sx, z - sz) < sr) c.copy(dark);
        }
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < NS; i++) {
      for (let j = 0; j < NU; j++) {
        const a = i * (NU + 1) + j, b = a + 1, cc = a + NU + 1, d = cc + 1;
        if (isTop) idx.push(a, cc, b, b, cc, d);
        else idx.push(a, b, cc, b, d, cc);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const paintAll = (g, color) => {
    g.deleteAttribute('uv');
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(color);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const parts = [surface(true), surface(false)];
  for (const side of [1, -1]) {
    const horn = new THREE.CylinderGeometry(0.035, 0.13, 0.62, 10, 4);
    horn.rotateZ(-Math.PI / 2);
    horn.scale(1, 1.1, 0.55);
    horn.rotateY(side * 0.12);
    horn.translate(1.38, -0.04, side * 0.4);
    parts.push(paintAll(horn, 0x1b2942));
  }
  const tail = new THREE.CylinderGeometry(0.05, 0.006, 2.1, 6, 10);
  tail.rotateZ(-Math.PI / 2);
  tail.translate(-2.1, 0, 0);
  parts.push(paintAll(tail, 0x16233b));
  const geo = mergeGeometries(parts);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x0a1420 });
  const u = { uPhase: { value: rand() * 6.28 }, uHalf: { value: H } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uPhase, uHalf;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float s = clamp(abs(position.z) / uHalf, 0.0, 1.0);
        transformed.y += sin(uPhase - s * 1.8 + position.x * 0.35) * 0.95 * pow(s, 1.5);
        transformed.y += sin(uPhase - 1.2 + position.x) * 0.045;`);
  };
  mat.customProgramCacheKey = () => 'manta';
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
  addEyes(g, 0.98, 0.02, 0.62, 0.075);
  return { g, u };
}

// ---------------- vích ----------------
function makeTurtle() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d');
  x.scale(2, 2);
  x.fillStyle = '#4c4a28'; x.fillRect(0, 0, 512, 512);
  const r = rng(17);
  const plate = (cx, cy, rx, ry) => {
    const g = x.createRadialGradient(cx - rx * 0.2, cy, 4, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, '#a58a45'); g.addColorStop(0.6, '#6d6a34'); g.addColorStop(1, '#3d3d1f');
    x.fillStyle = g;
    x.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      x.lineTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    }
    x.closePath(); x.fill();
    x.strokeStyle = '#d6c58a'; x.lineWidth = 3; x.stroke();
    x.strokeStyle = 'rgba(40,30,10,.35)'; x.lineWidth = 2;
    for (let k = 0; k < 12; k++) {
      const a = r() * 6.28;
      x.beginPath(); x.moveTo(cx - rx * 0.2, cy);
      x.lineTo(cx + Math.cos(a) * rx * 0.85, cy + Math.sin(a) * ry * 0.85); x.stroke();
    }
  };
  for (let i = 0; i < 5; i++) plate(92 + i * 82, 256, 50, 66);
  for (let i = 0; i < 4; i++) { plate(135 + i * 82, 148, 48, 70); plate(135 + i * 82, 364, 48, 70); }
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    plate(256 + Math.cos(a) * 232, 256 + Math.sin(a) * 232, 32, 32);
  }
  const shellTex = new THREE.CanvasTexture(c);
  shellTex.colorSpace = THREE.SRGBColorSpace;
  loadImage('mai-vich', (tex) => { x.drawImage(tex.image, 0, 0, 512, 512); shellTex.needsUpdate = true; tex.dispose(); });

  const shellGeo = new THREE.SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  shellGeo.scale(1.08, 0.44, 0.86);
  const p = shellGeo.attributes.position, uv = shellGeo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i);
    if (px < 0) p.setZ(i, p.getZ(i) * (1 + px * 0.28));
    uv.setXY(i, (px + 1.08) / 2.16, (p.getZ(i) + 0.86) / 1.72);
  }
  shellGeo.computeVertexNormals();

  const std = (color, emissive = 0x0c0e06) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, side: THREE.DoubleSide, emissive });
  const skin = std(0x77805a), belly = std(0xd9cf9c, 0x1a1708);

  const skinTex = document.createElement('canvas');
  skinTex.width = skinTex.height = 128;
  const sx = skinTex.getContext('2d');
  sx.fillStyle = '#cfc79a'; sx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 90; i++) {
    sx.fillStyle = r() > 0.4 ? '#4a4e2c' : '#6a6636';
    sx.beginPath(); sx.ellipse(r() * 128, r() * 128, 5 + r() * 7, 4 + r() * 5, r() * 3, 0, 6.29); sx.fill();
  }
  const scaleTex = new THREE.CanvasTexture(skinTex);
  scaleTex.colorSpace = THREE.SRGBColorSpace;
  const scaled = new THREE.MeshStandardMaterial({ map: scaleTex, roughness: 0.6, side: THREE.DoubleSide, emissiveMap: scaleTex, emissive: 0x2a2a2a });
  const scaledHead = scaled.clone();
  // vảy thật (anh/da): chân dùng uv theo mét của hình vây, đầu là cầu nên lặp ít hơn
  loadImage('vay-vich', (t) => {
    t.repeat.set(1.6, 1.6);
    const th = t.clone();
    th.repeat.set(1.5, 1);
    th.needsUpdate = true;
    scaled.map = scaled.emissiveMap = t;
    scaledHead.map = scaledHead.emissiveMap = th;
    scaled.needsUpdate = scaledHead.needsUpdate = true;
  });

  const g = new THREE.Group();
  g.add(new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ map: shellTex, emissiveMap: shellTex, emissive: 0x333333, roughness: 0.45 })));
  const under = new THREE.SphereGeometry(1, 32, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  under.scale(1.0, 0.22, 0.78);
  g.add(new THREE.Mesh(under, belly));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.45, 12), skin);
  neck.rotation.z = -Math.PI / 2;
  neck.position.set(1.04, -0.01, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), scaledHead);
  head.scale.set(0.31, 0.21, 0.23);
  head.position.set(1.4, 0.03, 0);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 8), skin);
  tail.rotation.z = Math.PI / 2;
  tail.position.set(-1.14, -0.02, 0);
  g.add(neck, head, tail);
  addEyes(g, 1.52, 0.08, 0.185, 0.05);

  const flipper = (pts, side, px, pz) => {
    const geo = new THREE.ShapeGeometry(shapeFrom(pts), 12);
    geo.rotateX(Math.PI / 2);
    geo.scale(1, 1, side);
    const pivot = new THREE.Group();
    pivot.position.set(px, -0.05, side * pz);
    pivot.add(new THREE.Mesh(geo, scaled));
    g.add(pivot);
    return pivot;
  };
  const frontPts = [[0.2, 0], [0.22, 0.75, -0.2, 1.15], [-0.45, 1.42, -0.72, 1.48], [-0.5, 1.1, -0.38, 0.7], [-0.3, 0.3, -0.24, 0]];
  const rearPts = [[0.14, 0], [0.0, 0.35, -0.32, 0.52], [-0.55, 0.5, -0.46, 0.28], [-0.3, 0.08, -0.14, 0]];
  const fl = [flipper(frontPts, 1, 0.62, 0.52), flipper(frontPts, -1, 0.62, 0.52)];
  const rl = [flipper(rearPts, 1, -0.72, 0.4), flipper(rearPts, -1, -0.72, 0.4)];
  let phase = rand() * 6.28;
  return {
    g,
    flap(dt) {
      phase += dt * 1.9;
      const a = Math.sin(phase) * 0.55, sw = Math.cos(phase) * 0.22;
      fl[0].rotation.set(-a, sw, 0); fl[1].rotation.set(a, -sw, 0);
      rl[0].rotation.set(-a * 0.25, 0, 0); rl[1].rotation.set(a * 0.25, 0, 0);
    },
  };
}

// ---------------- sứa trăng ----------------
const jellyVert = /* glsl */`
  uniform float uPhase; varying vec3 vN; varying vec3 vV; varying float vRim;
  void main() {
    vec3 p = position;
    float beat = sin(uPhase);
    if (p.y >= -0.001) {
      float rim = clamp(1.0 - p.y / 0.31, 0.0, 1.0);
      p.xz *= 1.0 - beat * 0.17 * rim * rim;
      p.y *= 1.0 + beat * 0.14;
      vRim = rim;
    } else {
      float d = -p.y;
      p.x *= 1.0 - beat * 0.17 * max(0.0, 1.0 - d * 2.0);
      p.z *= 1.0 - beat * 0.17 * max(0.0, 1.0 - d * 2.0);
      p.x += sin(uPhase - d * 6.0 + position.z * 9.0) * d * 0.16;
      p.z += cos(uPhase - d * 5.0 + position.x * 9.0) * d * 0.12;
      vRim = d;
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;

function jellyMaterial(u, color, base, edge) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uPhase: u, uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uEdge: { value: edge } },
    vertexShader: jellyVert,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uBase, uEdge; varying vec3 vN; varying vec3 vV; varying float vRim;
      void main() {
        float f = pow(max(1.0 - abs(dot(normalize(vN + 0.0001), normalize(vV))), 0.0), 2.0);
        float far = exp(-dot(vV, vV) * 0.0007);
        gl_FragColor = vec4(uColor, (uBase + f * uEdge) * far);
        #include <colorspace_fragment>
      }`,
  });
}

const bellGeo = new THREE.SphereGeometry(0.5, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1);
const gonadGeo = (() => {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const t = new THREE.TorusGeometry(0.09, 0.014, 6, 24, Math.PI * 1.55);
    t.rotateZ(-Math.PI * 0.775 + Math.PI);
    t.rotateX(-Math.PI / 2);
    t.translate(0.12, 0.22, 0);
    t.rotateY((i * Math.PI) / 2);
    parts.push(t);
  }
  return mergeGeometries(parts);
})();
const strandGeo = (() => {
  const pos = [];
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2;
    for (let k = 0; k < 6; k++) {
      for (const j of [k, k + 1]) pos.push(Math.cos(a) * 0.49, -0.002 - j * 0.045, Math.sin(a) * 0.49);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  return g;
})();
const armGeo = (() => {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.PlaneGeometry(0.09, 0.72, 1, 14);
    g.translate(0.05, -0.365, 0);
    g.rotateY((i * Math.PI) / 2 + 0.78);
    parts.push(g);
  }
  return mergeGeometries(parts);
})();

function makeJelly() {
  const u = { value: rand() * 6.28 };
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(bellGeo, jellyMaterial(u, 0xe6ecff, 0.17, 0.7)),
    new THREE.Mesh(gonadGeo, jellyMaterial(u, 0xf3a6de, 0.55, 0.1)),
    new THREE.LineSegments(strandGeo, jellyMaterial(u, 0xdfe6ff, 0.8, 0)),
    new THREE.Mesh(armGeo, jellyMaterial(u, 0xf0d2ff, 0.36, 0))
  );
  return { g, u };
}

// ---------------- hải quỳ ----------------
// một xúc tu: ống cong thon dần, phình nhẹ gần ngọn (kiểu hải quỳ đầu bóng)
function tentacleGeo(from, out, len, thick, bulb, droop, colors, phase) {
  // các vòng dày dần về ngọn để đầu tua được bo tròn
  const KS = [0, 0.14, 0.28, 0.42, 0.55, 0.66, 0.75, 0.83, 0.9, 0.95, 0.982, 1], SEG = KS.length - 1, SIDES = 7;
  // uốn chữ S nhẹ: hai điểm điều khiển lệch về hai phía
  const side = new THREE.Vector3(-out.z, 0, out.x).normalize().multiplyScalar(len * 0.2 * Math.sin(phase * 3.0));
  const c1 = from.clone().addScaledVector(out, len * 0.38).add(side);
  const c2 = from.clone().addScaledVector(out, len * 0.72).addScaledVector(side, -0.7);
  const tip = from.clone().addScaledVector(out, len);
  tip.y -= droop * len;
  const curve = new THREE.CubicBezierCurve3(from, c1, c2, tip);
  const frames = curve.computeFrenetFrames(SEG, false);
  const pos = [], col = [], sway = [], idx = [];
  const c = new THREE.Color(), v = new THREE.Vector3(), centre = new THREE.Vector3();
  for (let i = 0; i <= SEG; i++) {
    const k = KS[i];
    curve.getPoint(k, centre);
    // gốc to, thân thon, bầu gần ngọn rồi tròn đầu
    const swell = bulb * Math.exp(-(((k - 0.83) / 0.12) ** 2));
    const cap = k > 0.9 ? Math.sqrt(Math.max(0.02, 1 - ((k - 0.9) / 0.1) ** 2)) : 1;
    const r = thick * (1 - 0.34 * k + swell) * cap;
    if (k < 0.55) c.copy(colors.base).lerp(colors.mid, k / 0.55);
    else c.copy(colors.mid).lerp(colors.tip, (k - 0.55) / 0.45);
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2;
      v.copy(centre)
        .addScaledVector(frames.normals[i], Math.cos(a) * r)
        .addScaledVector(frames.binormals[i], Math.sin(a) * r);
      pos.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
      sway.push(k, phase);
    }
  }
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j, b = a + 1, d = a + SIDES + 1, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeAnemone(uTime) {
  const parts = [], r = rng(41);
  const colors = { base: new THREE.Color(0x4a2440), mid: new THREE.Color(0x96527a), tip: new THREE.Color(0xe9a9ae) };
  const own = { base: new THREE.Color(), mid: new THREE.Color(), tip: new THREE.Color() };
  const COUNT = 250, GOLD = 2.39996;
  const from = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) {
    // rải theo xoắn hướng dương trên đĩa miệng: kín đều, giữa chừa một lỗ nhỏ
    const d = Math.sqrt((i + 6) / (COUNT + 6)), a = i * GOLD + (r() - 0.5) * 0.5;
    from.set(Math.cos(a) * d * 0.62, 0.27 - d * d * 0.16, Math.sin(a) * d * 0.62);
    const lean = 0.18 + d * d * 1.15 + (r() - 0.5) * 0.45;
    const turn = a + (r() - 0.5) * 0.9;
    out.set(Math.cos(turn) * Math.sin(lean), Math.cos(lean), Math.sin(turn) * Math.sin(lean)).normalize();
    const shade = (r() - 0.5) * 0.12;
    for (const key of ['base', 'mid', 'tip']) own[key].copy(colors[key]).offsetHSL((r() - 0.5) * 0.02, 0, shade);
    parts.push(tentacleGeo(from, out, 0.3 + r() * 0.34 + d * 0.12, 0.029 + r() * 0.01, 0.2 + r() * 0.45, 0.14 + d * d * 0.62 * r(), own, r() * 6.28));
  }
  // thân và đĩa miệng
  const profile = [[0.02, -0.22], [0.36, -0.2], [0.3, -0.04], [0.42, 0.12], [0.66, 0.11], [0.62, 0.17], [0.34, 0.25], [0.09, 0.27], [0.04, 0.22]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(profile, 36);
  const n = body.attributes.position.count, bc = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = body.attributes.position.getX(i), y = body.attributes.position.getY(i), z = body.attributes.position.getZ(i);
    c.copy(colors.base).offsetHSL(0, 0, Math.sin(Math.atan2(z, x) * 24) * 0.035 + y * 0.1).toArray(bc, i * 3);
  }
  body.setAttribute('color', new THREE.BufferAttribute(bc, 3));
  body.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  body.deleteAttribute('uv');
  parts.push(body);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec2 aSway; varying float vTip;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTip = aSway.x;
        float bend = aSway.x * aSway.x;
        // một nhịp sóng chung của dòng nước, thêm nhịp riêng từng tua
        float tide = sin(uTime * 0.9 + position.x * 2.2 + position.z * 1.7);
        transformed.x += (tide * 0.11 + sin(uTime * 1.9 + aSway.y - aSway.x * 2.6) * 0.055) * bend;
        transformed.z += (cos(uTime * 0.75 + position.z * 2.4) * 0.07 + cos(uTime * 1.6 + aSway.y * 1.3 - aSway.x * 2.2) * 0.05) * bend;
        transformed.y += sin(uTime * 1.4 + aSway.y) * 0.025 * bend;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTip;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // thịt trong mờ: viền và ngọn hửng sáng, gốc chìm trong bóng
          float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);
          totalEmissiveRadiance += diffuseColor.rgb * (0.07 + rim * 0.28 + smoothstep(0.72, 1.0, vTip) * 0.14);
          diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.5, vTip + 0.1);
        }`);
  };
  mat.customProgramCacheKey = () => 'anemone';
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat);
  mesh.geometry.computeBoundingSphere();
  return mesh;
}

// ---------------- rừng ngập mặn ----------------
const mudskipperSpec = {
  skin: 'thoi-loi',
  len: 1.05,
  top: [[0, 0.06], [0.06, 0.14], [0.16, 0.17], [0.35, 0.14], [0.65, 0.1], [0.9, 0.055], [1, 0.05]],
  bot: [[0, 0.05], [0.08, 0.1], [0.25, 0.12], [0.55, 0.1], [0.85, 0.055], [1, 0.045]],
  wid: [[0, 0.07], [0.1, 0.13], [0.25, 0.13], [0.55, 0.08], [0.85, 0.035], [1, 0.018]],
  wave: { amp: 0.1, k: 5 },
  eye: { t: 0.12, y: 0.2, r: 0.05, out: 0.62, iris: new THREE.MeshStandardMaterial({ color: 0xc9b65c, emissive: 0x2a2408 }) },
  fins: [
    [[0.2, 0.13], [0.14, 0.38, -0.02, 0.32], [-0.04, 0.12]],
    [[-0.08, 0.11], [-0.15, 0.23, -0.36, 0.16], [-0.4, 0.07]],
    [[-0.5, 0.045], [-0.72, 0.14, -0.74, 0.0], [-0.72, -0.14, -0.5, -0.04]],
  ],
  pectoral: { pts: [[0.2, -0.04], [0.17, -0.22, 0.12, -0.34], [-0.07, -0.26], [0.04, -0.06]], flare: 1.0 },
  paint(x, P, spec) {
    const g = x.createLinearGradient(0, P.Y(0.17), 0, P.Y(-0.12));
    g.addColorStop(0, '#6a5f38'); g.addColorStop(0.55, '#96844e'); g.addColorStop(1, '#ddd3b0');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    // vây ngực nằm thấp hơn bụng nên tô riêng màu nâu
    x.fillStyle = '#7a6a3e'; x.fillRect(0, P.Y(-0.12), 512, 256 - P.Y(-0.12));
    // sọc đậm chạy từ mắt tới gốc đuôi
    x.fillStyle = '#2b2415';
    tracePath(x, P, [[0.46, 0.09], [0.1, 0.075, -0.5, 0.02], [-0.5, -0.02], [0.1, -0.01, 0.46, 0.04]]);
    x.fill();
    const r = rng(33);
    x.fillStyle = '#bfe3ea';
    for (let i = 0; i < 46; i++) {
      x.beginPath(); x.arc(P.X(0.5 - r() * 0.42), P.Y(-0.1 + r() * 0.2), 1.4 + r() * 2, 0, 6.29); x.fill();
    }
    x.fillStyle = '#4a3f24'; x.globalAlpha = 0.75;
    for (const f of spec.fins) { tracePath(x, P, f); x.fill(); }
    x.globalAlpha = 1;
    x.strokeStyle = '#d9c98a'; x.lineWidth = 4;
    for (const f of spec.fins) { tracePath(x, P, f); x.stroke(); }
  },
};

const archerSpec = {
  skin: 'mang-ro',
  len: 0.92,
  top: [[0, 0.015], [0.1, 0.07], [0.3, 0.16], [0.55, 0.25], [0.72, 0.2], [0.9, 0.07], [1, 0.06]],
  bot: [[0, 0.015], [0.1, 0.1], [0.3, 0.23], [0.55, 0.25], [0.75, 0.15], [0.9, 0.065], [1, 0.055]],
  wid: [[0, 0.01], [0.12, 0.05], [0.35, 0.085], [0.6, 0.065], [0.88, 0.022], [1, 0.012]],
  wave: { amp: 0.09, k: 5 },
  eye: { t: 0.17, y: 0.045, r: 0.05, out: 0.92 },
  fins: [
    [[-0.07, 0.23], [-0.18, 0.4, -0.3, 0.24], [-0.28, 0.13]],
    [[-0.04, -0.23], [-0.15, -0.4, -0.3, -0.23], [-0.28, -0.12]],
    [[-0.43, 0.06], [-0.64, 0.18], [-0.6, 0.0, -0.64, -0.18], [-0.43, -0.055]],
  ],
  pectoral: { pts: [[0.14, -0.06], [0.04, 0.0, -0.07, -0.05], [-0.04, -0.16, 0.1, -0.1]], flare: 0.6 },
  paint(x, P, spec) {
    const g = x.createLinearGradient(0, P.Y(0.25), 0, P.Y(-0.25));
    g.addColorStop(0, '#9fb08a'); g.addColorStop(0.35, '#eef2ea'); g.addColorStop(1, '#dfe8e4');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#e6d36a'; tracePath(x, P, spec.fins[2]); x.fill();
    x.fillStyle = '#15191a';
    // các đốm sọc tam giác trên lưng
    for (const [cx, w, low] of [[0.29, 0.055, 0.0], [0.11, 0.065, -0.07], [-0.1, 0.065, -0.05], [-0.3, 0.045, -0.04]]) {
      x.beginPath();
      x.moveTo(P.X(cx + w), 0);
      x.quadraticCurveTo(P.X(cx + w * 0.3), P.Y(0.08), P.X(cx), P.Y(low));
      x.quadraticCurveTo(P.X(cx - w * 0.5), P.Y(0.08), P.X(cx - w), 0);
      x.fill();
    }
  },
};

function limb(parent, a, b, r1, r2, mat) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, dir.length(), 8), mat);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const joint = new THREE.Mesh(eyeGeo, mat);
  joint.scale.setScalar(r2 * 1.1);
  joint.position.copy(to);
  parent.add(m, joint);
}

// mặt trước của cua là trục +x, cua bò ngang theo trục z
function makeCrab() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#586e3d'; x.fillRect(0, 0, 256, 256);
  const r = rng(77);
  for (let i = 0; i < 420; i++) {
    x.fillStyle = r() > 0.55 ? 'rgba(160,176,98,.45)' : 'rgba(28,40,22,.45)';
    x.beginPath(); x.arc(r() * 256, r() * 256, 1 + r() * 4, 0, 6.29); x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const shell = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x3a3a3a, roughness: 0.45 });
  // ảnh mai cua (anh/da) lặp lại trên mai, càng và chân; chưa tải được thì giữ hình vẽ bằng mã
  loadImage('mai-cua', (t) => { t.repeat.set(3, 2); shell.map = shell.emissiveMap = t; shell.needsUpdate = true; });
  const finger = new THREE.MeshStandardMaterial({ color: 0xc58a46, emissive: 0x241406, roughness: 0.5 });
  const belly = new THREE.MeshStandardMaterial({ color: 0xcdbd8c, emissive: 0x1c180a, roughness: 0.7 });
  const g = new THREE.Group();

  const back = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18), shell);
  back.scale.set(0.43, 0.17, 0.66);
  const under = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), belly);
  under.scale.set(0.38, 0.13, 0.55);
  under.position.y = -0.055;
  g.add(back, under);
  // răng cưa ở mép trước mai
  const toothGeo = new THREE.ConeGeometry(0.036, 0.11, 6);
  for (let i = 0; i < 13; i++) {
    const a = -1.45 + (i / 12) * 2.9;
    const dir = new THREE.Vector3(Math.cos(a) / 0.43, 0, Math.sin(a) / 0.66).normalize();
    const t = new THREE.Mesh(toothGeo, shell);
    t.position.set(Math.cos(a) * 0.43, 0.01, Math.sin(a) * 0.66);
    t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(t);
  }
  for (const side of [1, -1]) {
    limb(g, [0.36, 0.07, side * 0.13], [0.45, 0.19, side * 0.16], 0.032, 0.024, finger);
    const eye = new THREE.Mesh(eyeGeo, eyeBlack);
    eye.scale.setScalar(0.033);
    eye.position.set(0.458, 0.212, side * 0.163);
    eye.userData.eye = 0.033;
    g.add(eye);
  }

  const claws = [1, -1].map((side) => {
    const p = new THREE.Group();
    p.position.set(0.24, -0.02, side * 0.48);
    limb(p, [0, 0, 0], [0.18, 0.03, side * 0.34], 0.075, 0.09, shell);
    limb(p, [0.18, 0.03, side * 0.34], [0.46, 0.05, side * 0.2], 0.085, 0.1, shell);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), shell);
    hand.scale.set(0.2, 0.13, 0.12);
    hand.position.set(0.55, 0.05, side * 0.08);
    hand.rotation.y = side * 0.75;
    p.add(hand);
    limb(p, [0.64, 0.09, side * 0.01], [0.72, 0.03, side * -0.22], 0.058, 0.012, finger);
    limb(p, [0.6, -0.02, side * -0.02], [0.66, 0.0, side * -0.22], 0.045, 0.01, finger);
    g.add(p);
    return p;
  });

  const legs = [];
  for (const side of [1, -1]) {
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Group();
      p.position.set(0.14 - k * 0.15, -0.05, side * (0.55 - k * 0.04));
      const knee = [-k * 0.05, 0.14, side * 0.3];
      const foot = [-k * 0.11, -0.28, side * 0.56];
      limb(p, [0, 0, 0], knee, 0.055, 0.045, shell);
      limb(p, knee, foot, 0.045, k === 3 ? 0.03 : 0.012, shell);
      if (k === 3) {
        const paddle = new THREE.Mesh(eyeGeo, finger);
        paddle.scale.set(0.11, 0.025, 0.075);
        paddle.position.set(...foot);
        p.add(paddle);
      }
      g.add(p);
      legs.push({ p, side, k });
    }
  }

  let step = rand() * 6.28, wave = rand() * 6.28;
  return {
    g,
    animate(dt, moving) {
      step += dt * 9 * moving;
      wave += dt;
      for (const { p, side, k } of legs) p.rotation.x = Math.sin(step + k * 1.7 + (side > 0 ? 0 : 1.6)) * 0.2 * moving;
      claws.forEach((p, i) => {
        const lift = Math.pow(Math.max(0, Math.sin(wave * 0.7 + i * 0.5)), 4) * (1 - moving);
        p.rotation.z = lift * 0.45 + Math.sin(wave * 1.3 + i) * 0.04;
      });
    },
  };
}

const dropTexture = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#d4f4ff'); g.addColorStop(0.75, 'rgba(50,140,180,.55)'); g.addColorStop(1, 'rgba(50,140,180,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

// cá mang rổ: ngắm một con bọ phía trên mặt nước rồi phun tia nước
function addWaterJet(scene, item) {
  const N = 40;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const drops = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.085, map: dropTexture, transparent: true, depthWrite: false, fog: false,
  }));
  drops.frustumCulled = false;
  drops.visible = false;
  const bug = new THREE.Group();
  const bugBody = new THREE.Mesh(eyeGeo, new THREE.MeshStandardMaterial({ color: 0x2a1d10, emissive: 0x1a1008 }));
  bugBody.scale.set(0.07, 0.035, 0.035);
  const wingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
  const wings = [1, -1].map((side) => {
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10).scale(0.6, 1, 1).rotateX(Math.PI / 2).translate(0, 0, side * 0.06), wingMat);
    bug.add(w);
    return w;
  });
  bug.add(bugBody);
  bug.visible = false;
  scene.add(drops, bug);

  const mouth = new THREE.Vector3(), target = new THREE.Vector3(), dir = new THREE.Vector3(), p = new THREE.Vector3();
  const swim = item.update;
  let wait = 1.5 + rand() * 5, shot = -1;
  item.update = (dt, t) => {
    swim(dt, t);
    if (shot < 0) {
      wait -= dt;
      if (wait <= 0) {
        shot = 0;
        dir.set(item.vel.x, 0, item.vel.z).normalize();
        target.copy(item.pos).addScaledVector(dir, 1.1);
        target.y = surfaceY(item.pos.z) + 0.75;
      }
      return;
    }
    shot += dt;
    const aim = Math.min(1, shot / 0.6) * (1 - THREE.MathUtils.smoothstep(shot, 1.7, 2.3));
    item.obj.rotation.z += aim * 0.62;
    dir.set(item.vel.x, 0, item.vel.z).normalize();
    mouth.copy(item.pos).addScaledVector(dir, 0.42);
    mouth.y += aim * 0.28;
    const fire = (shot - 0.7) / 0.55;
    drops.visible = fire > 0 && fire < 1.7;
    const a = geo.attributes.position;
    for (let i = 0; i < N; i++) {
      const k = fire - i * 0.015;
      if (k > 0 && k < 1) {
        p.lerpVectors(mouth, target, k);
        p.y += Math.sin(k * Math.PI) * 0.12;
      } else p.set(0, -999, 0);
      a.setXYZ(i, p.x, p.y, p.z);
    }
    a.needsUpdate = true;
    const fall = Math.max(0, shot - 1.25);
    bug.visible = shot < 2.4;
    bug.position.copy(target);
    bug.position.y += Math.sin(shot * 9) * 0.03 * (fall ? 0 : 1) - fall * fall * 1.4;
    bug.rotation.set(fall * 9, 0, fall * 6);
    wings.forEach((w, i) => { w.rotation.x = Math.sin(shot * 60) * 0.5 * (i ? -1 : 1); });
    if (shot > 2.5) { shot = -1; wait = 3 + rand() * 5; bug.visible = false; drops.visible = false; }
  };
}

// ---------------- đàn cá (nhiều con, chung một khối) ----------------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3();
function makeSchool(scene, kit, count, move, size = 1) {
  const mat = swimMaterial(kit);
  const geo = kit.geo.clone();
  const phases = new Float32Array(count), scales = new Float32Array(count);
  for (let i = 0; i < count; i++) { phases[i] = rand() * 6.28; scales[i] = (0.8 + rand() * 0.4) * size; }
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return (dt, t) => {
    mat.userData.u.uPhase.value += dt * 11;
    for (let i = 0; i < count; i++) {
      move(i, t, _p);
      move(i, t + 0.1, _v).sub(_p).normalize();
      _q.setFromEuler(_e.set(0, Math.atan2(-_v.z, _v.x), Math.asin(clamp(_v.y, -1, 1)), 'YZX'));
      const k = scales[i];
      mesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(k, k, k)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// ---------------- thả mọi loài vào biển ----------------
export function createCreatures(scene, uTime, { lite = false } = {}) {
  const groups = {};
  const extras = [];
  // air: loài sống trên mặt nước, máy quay phải đứng phía trên
  const add = (id, dist, elev, items, { air = false } = {}) => {
    for (const it of items) scene.add(it.obj);
    groups[id] = { id, dist, elev, items, air, z: Z[id] };
  };
  const kits = {
    clown: fishKit(clownSpec), tang: fishKit(tangSpec), napoleon: fishKit(napoleonSpec),
    sardine: fishKit(sardineSpec), shark: fishKit(sharkSpec), butter: fishKit(butterSpec),
    lantern: fishKit(lanternSpec), angler: fishKit(anglerSpec),
    skipper: fishKit(mudskipperSpec), archer: fishKit(archerSpec),
  };

  const mudSkin = { size: 2.4, punch: 1.25 };
  const mud = drape(new THREE.MeshLambertMaterial({ color: 0x6e5638, emissive: 0x160f06, side: THREE.DoubleSide }), 'bun', mudSkin);

  // cá thòi lòi nằm trên bãi bùn nhô khỏi mặt nước
  {
    const rootMat = drape(new THREE.MeshLambertMaterial({ color: 0x7d6650, emissive: 0x1a120a }), 'vo-cay', { size: 1.1, punch: 1.35 });
    const wetMud = drape(new THREE.MeshLambertMaterial({ color: 0x6e5638, emissive: 0x1c1309, side: THREE.DoubleSide }), 'bun', mudSkin);
    const homes = [[1, Z['thoi-loi']], [-1, Z['thoi-loi'] - 4]].map(([side, z], n) => {
      const x = axisX(z) + side * (R + 3.6), y = surfaceY(z) + 0.1;
      scene.add(mudShelf(x, z, y, side, wetMud, rootMat, 2 + n * 3, { near: 1.5, far: 2.9, long: 2.5 }));
      return { x, y, z, side };
    });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x8a7a48, roughness: 0.6, emissive: 0x1c1808 });
    // [bãi nào, lùi ra xa mép nước bao nhiêu, lệch dọc đường hầm]
    const spots = [[0, 0.35, 0.15], [0, 1.0, -0.75], [0, 0.1, 0.9], [1, 0.45, 0.3], [1, 0.15, -0.8]];
    const items = spots.map(([n, dx, dz], i) => {
      const f = makeFish(kits.skipper);
      for (const side of [1, -1]) {
        const bulb = new THREE.Mesh(eyeGeo, bulbMat);
        bulb.scale.set(0.068, 0.07, 0.058);
        bulb.position.set(0.4, 0.17, side * 0.062);
        f.g.add(bulb);
      }
      const k = i === 0 || i === 3 ? 1.35 : 0.9 + rand() * 0.2;
      f.g.scale.setScalar(k);
      const home = homes[n];
      const onMud = (px, pz, out) => out.set(px, home.y + shelfLift(home.side * (px - home.x)) + 0.2 * k, pz);
      const base = onMud(home.x + home.side * dx, home.z + dz, new THREE.Vector3());
      const from = base.clone(), to = base.clone();
      const slope = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(-home.side * SHELF_SLOPE, 1, 0).normalize());
      const turn = new THREE.Quaternion(), nose = new THREE.Quaternion();
      let next = 1 + rand() * 4, hop = 1, yaw = rand() * 6.28, heading = yaw;
      const item = { obj: f.g, pos: base.clone(), vel: new THREE.Vector3(1, 0, 0), radius: 0.55 * k };
      item.update = (dt) => {
        next -= dt;
        if (next <= 0 && hop >= 1) {
          from.copy(to);
          onMud(base.x + (rand() - 0.5) * 0.6, base.z + (rand() - 0.5) * 0.6, to);
          heading = Math.atan2(-(to.z - from.z), to.x - from.x);
          hop = 0;
          next = 3 + rand() * 5;
        }
        hop = Math.min(1, hop + dt / 0.55);
        item.pos.lerpVectors(from, to, hop);
        item.pos.y += Math.sin(hop * Math.PI) * 0.32;
        yaw += Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)) * Math.min(1, dt * 8);
        item.vel.set(Math.cos(yaw), 0, -Math.sin(yaw));
        f.g.position.copy(item.pos);
        turn.setFromAxisAngle(UP, yaw);
        nose.setFromAxisAngle(SIDE, 0.1 + Math.sin(hop * Math.PI) * 0.35);
        f.g.quaternion.copy(slope).multiply(turn).multiply(nose);
        f.u.uPhase.value += dt * (hop < 1 ? 15 : 0.5);
      };
      return item;
    });
    add('thoi-loi', 2.4, 0.34, items, { air: true });
  }

  // cá mang rổ tuần tra sát mặt nước
  {
    const items = [0, 1, 2, 3, 4].map((i) => {
      const f = makeFish(kits.archer);
      f.g.scale.setScalar(i === 0 ? 1.2 : 0.85 + rand() * 0.25);
      const side = i < 3 ? 1 : -1;
      const zc = Z['mang-ro'] + [0, -2.6, 2.4, -1, -4][i];
      const ph = rand() * 6.28, w = 0.16 + rand() * 0.06, depth = 0.45 + (i % 3) * 0.28;
      const path = (t, out) => {
        const a = t * w + ph;
        const z = zc + Math.cos(a) * 2.6;
        return out.set(axisX(z) + side * (5.7 + (i % 3) * 0.5 + Math.sin(a) * 0.7), surfaceY(z) - depth + Math.sin(a * 3) * 0.05, z);
      };
      const it = swimmer(f.g, path, { radius: 0.55, beat: 3, u: f.u });
      addWaterJet(scene, it);
      return it;
    });
    add('mang-ro', 3.1, -0.08, items);
  }

  // cua biển bò trên bãi bùn
  {
    const homes = [[1, Z['cua-bien']], [-1, Z['cua-bien'] - 4]].map(([side, z], n) => {
      const x = axisX(z) + side * (R + 2.4), y = axisY(z) - 1.1;
      scene.add(mudMound(x, z, y, side, mud, 7 + n * 2, { near: 2.9, far: 5, long: 4.5 }));
      return { x, y, z, side };
    });
    const items = [[0, -0.2, 0.85, 1.15], [0, 0.4, -0.95, 0.85], [1, 0, 0, 1.0]].map(([n, dx, dz, k], i) => {
      const home = homes[n];
      const crab = makeCrab();
      crab.g.scale.setScalar(k);
      const face = home.side > 0 ? Math.PI : 0;
      const ph = i * 2.3;
      let a = ph, moving = 0;
      const item = { obj: crab.g, pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, 1), radius: 0.85 * k };
      item.update = (dt, t) => {
        moving += ((Math.sin(t * 0.55 + ph) > 0.1 ? 1 : 0) - moving) * Math.min(1, dt * 5);
        a += dt * moving * 0.9;
        item.pos.set(home.x + dx, home.y + 0.32 * k, home.z + dz + Math.sin(a) * 0.4);
        crab.g.position.copy(item.pos);
        crab.g.rotation.set(0, face + Math.sin(t * 0.14 + ph) * 0.35, 0);
        crab.animate(dt, moving);
      };
      return item;
    });
    add('cua-bien', 3.3, 0.55, items);
  }

  // cá con óng ánh giữa rễ đước: rừng ngập mặn là nơi ương con của biển
  {
    const count = lite ? 90 : 170;
    const seeds = Array.from({ length: count }, (_, i) => {
      const gr = rng(900 + Math.floor(i / 10));
      return {
        z: 4 - gr() * 62, side: gr() > 0.5 ? 1 : -1, r: R + 1.3 + gr() * 5, y: -2.2 + gr() * 4.2, w: 0.25 + gr() * 0.2, ph: gr() * 6.28,
        ox: (rand() - 0.5) * 1.3, oy: (rand() - 0.5) * 0.9, lag: rand() * 1.4,
      };
    });
    extras.push(makeSchool(scene, kits.sardine, count, (i, t, out) => {
      const s = seeds[i], a = (t - s.lag) * s.w + s.ph;
      const z = s.z + Math.cos(a) * 2.6;
      return out.set(axisX(z) + s.side * (s.r + Math.sin(a) * 0.9) + s.ox, axisY(z) + s.y + Math.sin(a * 2) * 0.3 + s.oy, z);
    }, 0.55));
  }

  // cá ngựa bám cỏ biển sát vách kính
  {
    const bladeMat = new THREE.MeshLambertMaterial({ color: 0x3f9a62, emissive: 0x06200f, side: THREE.DoubleSide });
    const rockMat = drape(new THREE.MeshLambertMaterial({ color: 0x7a715c, flatShading: true }), 'da-ran', { size: 2.2, own: 0.6, gain: 0.75, reef: true });
    const zc = Z['ca-ngua'];
    const homes = [[1, zc], [-1, zc - 4]].map(([side, z]) => {
      const x = axisX(z) + side * (R + 1.35), y = axisY(z) - 0.35;
      const floor = seabedY(x, z);
      const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), rockMat);
      mound.scale.set(1.1, Math.max(0.4, (y - floor) * 0.45), 1.4);
      mound.position.set(x, floor + mound.scale.y * 0.4, z);
      scene.add(mound);
      const r = rng(70 + side);
      for (let i = 0; i < 34; i++) {
        const h = y - floor - 0.4 + r() * 0.9;
        const blade = new THREE.PlaneGeometry(0.07, h, 1, 10);
        blade.translate(0, h / 2, 0);
        const p = blade.attributes.position, lean = (r() - 0.5) * 0.7;
        for (let k = 0; k < p.count; k++) p.setX(k, p.getX(k) + Math.pow(p.getY(k) / h, 2) * lean);
        const m = new THREE.Mesh(blade, bladeMat);
        m.position.set(x + (r() - 0.5) * 1.5, floor + 0.35, z + (r() - 0.5) * 2.2);
        m.rotation.y = r() * 6.28;
        scene.add(m);
      }
      return new THREE.Vector3(x, y + 0.45, z);
    });
    const items = [0, 1, 2, 3, 4].map((i) => {
      const home = homes[i < 3 ? 0 : 1];
      const h = makeSeahorse();
      h.g.scale.setScalar(i === 0 || i === 3 ? 1.15 : 0.8 + rand() * 0.2);
      const ph = rand() * 6.28;
      const ox = (rand() - 0.5) * 0.5, oz = ((i % 3) - 1) * 0.75, oy = (rand() - 0.5) * 0.35;
      const item = { obj: h.g, pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, 1), radius: 0.5 };
      item.update = (dt, t) => {
        item.pos.set(home.x + ox + Math.sin(t * 0.3 + ph) * 0.1, home.y + oy + Math.sin(t * 0.8 + ph) * 0.09, home.z + oz);
        const yaw = (i % 2 ? 1.57 : -1.57) + Math.sin(t * 0.17 + ph) * 0.7;
        item.vel.set(Math.cos(yaw), 0, -Math.sin(yaw));
        h.g.position.copy(item.pos);
        h.g.rotation.set(0, yaw, Math.sin(t * 0.8 + ph) * 0.07);
        h.flutter(dt);
      };
      return item;
    });
    add('ca-ngua', 1.9, 0.1, items);
  }

  // cá đèn lồng
  {
    const items = [];
    for (let i = 0; i < (lite ? 16 : 28); i++) {
      const f = makeFish(kits.lantern);
      f.g.scale.setScalar(0.8 + rand() * 0.35);
      const right = i % 3 === 0;
      const lead = orbit({ zc: Z['den-long'] + (right ? -4 : 0), th: right ? 0.6 : 2.2, dth: 0.55, r: 6.6, dz: 6, w: 0.12, ph: right ? 2.2 : 0.3 });
      const lag = rand() * 4, ox = (rand() - 0.5) * 2, oy = (rand() - 0.5) * 2.2, oz = (rand() - 0.5) * 3, ph = rand() * 6.28;
      const path = (t, out) => {
        lead(t - lag, out);
        out.x += ox + Math.sin(t * 0.6 + ph) * 0.2;
        out.y += oy + Math.sin(t * 0.8 + ph) * 0.2;
        out.z += oz;
        return out;
      };
      items.push(swimmer(f.g, path, { radius: 0.4, beat: 4, u: f.u }));
    }
    add('den-long', 1.7, 0.02, items);
  }

  // cá cần câu: gần như đứng yên chờ mồi
  {
    const items = [[0.42, 5.9, 0, 1.15], [2.55, 7.2, -5, 0.85], [1.35, 8.2, 3, 0.7]].map(([th, r, dz, k], i) => {
      const f = makeAngler(kits.angler);
      f.g.scale.setScalar(k);
      const z = Z['can-cau'] + dz;
      const x = axisX(z) + Math.cos(th) * r, y = axisY(z) + Math.sin(th) * r;
      const ph = i * 2.1;
      const item = { obj: f.g, pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, 1), radius: 0.8 * k };
      item.update = (dt, t) => {
        item.pos.set(x + Math.sin(t * 0.13 + ph) * 0.3, y + Math.sin(t * 0.31 + ph) * 0.2, z + Math.cos(t * 0.1 + ph) * 0.5);
        const yaw = -1.57 + (i === 1 ? 3.14 : 0) + Math.sin(t * 0.12 + ph) * 0.6;
        item.vel.set(Math.cos(yaw), 0, -Math.sin(yaw));
        f.g.position.copy(item.pos);
        f.g.rotation.set(0, yaw, Math.sin(t * 0.27 + ph) * 0.07);
        f.u.uPhase.value += dt * 1.3;
        f.glowPulse(dt);
      };
      return item;
    });
    add('can-cau', 2.6, 0.04, items);
  }

  // cá khoang cổ quanh hai bụi hải quỳ sát vách kính
  {
    const rockMat = drape(new THREE.MeshLambertMaterial({ color: 0x5b5560, flatShading: true }), 'da-ran', { size: 2.2, own: 0.6, gain: 0.75, reef: true });
    const homes = [[1, Z['khoang-co']], [-1, Z['khoang-co'] - 5]].map(([side, z]) => {
      const x = axisX(z) + side * (R + 1.55), y = axisY(z) - 0.85;
      const a = makeAnemone(uTime);
      a.position.set(x, y, z);
      a.scale.setScalar(1.15);
      // mỏm đá: vài tảng xếp chồng, thu nhỏ dần lên trên
      const floor = seabedY(x, z);
      const r = rng(60 + side);
      const layers = 5;
      for (let k = 0; k < layers; k++) {
        const h = k / (layers - 1);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), rockMat);
        const w = 1.25 - h * 0.55;
        rock.scale.set(w * (0.85 + r() * 0.3), (y - floor) / layers * 0.95, w * (0.85 + r() * 0.3));
        rock.position.set(x + (r() - 0.5) * 0.35 * (1 - h), floor + (y - 0.35 - floor) * h, z + (r() - 0.5) * 0.35 * (1 - h));
        rock.rotation.y = r() * 6.28;
        scene.add(rock);
      }
      scene.add(a);
      return new THREE.Vector3(x, y + 1.15, z);
    });
    const items = [];
    for (let i = 0; i < 7; i++) {
      const home = homes[i < 4 ? 0 : 1];
      const f = makeFish(kits.clown);
      f.g.scale.setScalar(i === 0 || i === 4 ? 1.12 : 0.72 + rand() * 0.2);
      const ph = rand() * 6.28, w = 0.45 + rand() * 0.3, rr = 0.55 + rand() * 0.4;
      const path = (t, out) => out.set(
        home.x + Math.sin(t * w + ph) * rr * 0.85,
        home.y + Math.sin(t * w * 2.3 + ph) * 0.22 + (i % 4) * 0.09 - 0.1,
        home.z + Math.cos(t * w + ph) * rr * 1.2
      );
      items.push(swimmer(f.g, path, { radius: 0.45, beat: 5, u: f.u }));
    }
    add('khoang-co', 2.1, 0.34, items);
  }

  // cá đuôi gai xanh bơi thành nhóm
  {
    const items = [];
    for (let i = 0; i < (lite ? 12 : 18); i++) {
      const f = makeFish(kits.tang);
      f.g.scale.setScalar(0.8 + rand() * 0.35);
      const left = i % 3 !== 0;
      const lead = orbit({ zc: Z['duoi-gai'] + (left ? 0 : -3), th: left ? 2.45 : 0.55, dth: 0.45, r: 7.2, dz: 7, w: 0.14, ph: left ? 0.4 : 2.6 });
      const lag = rand() * 2.8, ox = (rand() - 0.5) * 1.8, oy = (rand() - 0.5) * 1.8, oz = (rand() - 0.5) * 2.4, ph = rand() * 6.28;
      const path = (t, out) => {
        lead(t - lag, out);
        out.x += ox + Math.sin(t * 0.7 + ph) * 0.25;
        out.y += oy + Math.sin(t * 0.9 + ph) * 0.2;
        out.z += oz;
        return out;
      };
      items.push(swimmer(f.g, path, { radius: 0.5, beat: 4, u: f.u }));
    }
    add('duoi-gai', 2.5, 0.08, items);
  }

  // cá Napoleon
  {
    const items = [[0.28, 7.0, 0.5, 1.05], [2.85, 8.4, 3.4, 0.8]].map(([th, r, ph, k], i) => {
      const f = makeFish(kits.napoleon);
      f.g.scale.setScalar(k);
      return swimmer(f.g, orbit({ zc: Z.napoleon - i * 4, th, dth: 0.28, r, dz: 7, w: 0.085, ph }), { radius: 1.4, beat: 1.6, u: f.u });
    });
    add('napoleon', 4.6, 0.08, items);
  }

  // vích
  {
    const items = [[1.45, 1.15, 6.4, 0.6, 1.05], [0.7, 0.55, 7.4, 2.9, 0.85], [2.5, 0.5, 7.0, 4.6, 0.75]].map(([th, dth, r, ph, k]) => {
      const t = makeTurtle();
      t.g.scale.setScalar(k * 1.1);
      return swimmer(t.g, orbit({ zc: Z.vich, th, dth, r, dz: 8, w: 0.08, ph }), { radius: 1.5, beat: 0, onUpdate: (dt) => t.flap(dt) });
    });
    add('vich', 5.0, 0.42, items);
  }

  // đàn cá trích xoáy tròn
  {
    const count = lite ? 220 : 420;
    const zc = Z['ca-trich'];
    const center = (t, out) => {
      const z = zc + Math.sin(t * 0.06) * 5;
      const ang = 2.05 + Math.sin(t * 0.045) * 0.55;
      return out.set(axisX(z) + Math.cos(ang) * 10, axisY(z) + Math.sin(ang) * 10, z);
    };
    const seeds = Array.from({ length: count }, () => ({
      a: rand() * 6.28, r: 1.1 + rand() * 2.2, h: (rand() - 0.5) * 3.2, w: 0.55 + rand() * 0.25, ph: rand() * 6.28,
    }));
    const c = new THREE.Vector3();
    extras.push(makeSchool(scene, kits.sardine, count, (i, t, out) => {
      const s = seeds[i], a = s.a + t * s.w;
      center(t, c);
      const waist = 1 - Math.abs(s.h) * 0.16;
      return out.set(c.x + Math.cos(a) * s.r * waist, c.y + s.h + Math.sin(a * 2 + s.ph) * 0.25, c.z + Math.sin(a) * s.r * waist);
    }));
    const marker = swimmer(new THREE.Group(), center, { radius: 3.0, beat: 0 });
    add('ca-trich', 7.4, 0.06, [marker]);
  }

  // cá mập vây đen
  {
    const items = [[1.5, 1.35, 6.8, 0.2, 1.1], [1.2, 1.3, 8.4, 2.4, 0.95], [2.2, 0.85, 7.4, 4.1, 0.85], [0.6, 0.7, 9, 5.4, 1.0]].map(([th, dth, r, ph, k], i) => {
      const f = makeFish(kits.shark);
      f.g.scale.setScalar(k);
      return swimmer(f.g, orbit({ zc: Z['ca-map'] - (i % 2) * 5, th, dth, r, dz: 10, w: 0.1, ph }), { radius: 1.8 * k, beat: 2.2, u: f.u });
    });
    add('ca-map', 5.2, 0.12, items);
  }

  // cá nạng hải
  {
    const items = [[1.57, 0.5, 8.0, 1.2, 1.1], [2.45, 0.35, 10.5, 4.0, 0.8]].map(([th, dth, r, ph, k]) => {
      const m = makeManta();
      m.g.scale.setScalar(k);
      const it = swimmer(m.g, orbit({ zc: Z['nang-hai'], th, dth, r, dr: 0.5, dz: 11, w: 0.075, ph }), {
        radius: 2.8 * k, beat: 0, onUpdate: (dt) => { m.u.uPhase.value += dt * 1.5; },
      });
      return it;
    });
    add('nang-hai', 9.5, 0.55, items);
  }

  // sứa trăng
  {
    const items = [];
    for (let i = 0; i < (lite ? 12 : 18); i++) {
      const j = makeJelly();
      const k = i === 0 ? 1.35 : 0.6 + rand() * 0.9;
      j.g.scale.setScalar(k);
      const z = Z['sua-trang'] + (i === 0 ? 0 : (rand() - 0.5) * 14);
      const th = i === 0 ? 0.55 : -0.15 + rand() * 3.45;
      const r = i === 0 ? 5.9 : 5.3 + rand() * 6;
      const ph = rand() * 6.28;
      const x = axisX(z) + Math.cos(th) * r, y = axisY(z) + Math.sin(th) * r;
      const item = { obj: j.g, pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, -1), radius: 0.55 * k };
      item.update = (dt, t) => {
        j.u.value += dt * 2.1;
        item.pos.set(
          x + Math.sin(t * 0.11 + ph) * 0.45,
          y + Math.sin(t * 0.17 + ph) * 0.8 - Math.cos(j.u.value) * 0.07,
          z + Math.cos(t * 0.09 + ph) * 0.6
        );
        j.g.position.copy(item.pos);
        j.g.rotation.set(Math.sin(t * 0.2 + ph) * 0.22, 0, Math.cos(t * 0.16 + ph) * 0.22);
      };
      items.push(item);
    }
    add('sua-trang', 2.4, -0.05, items);
  }

  // cá nhỏ màu vàng rải khắp đường hầm cho nước lúc nào cũng có sự sống
  {
    const count = lite ? 70 : 140;
    const seeds = Array.from({ length: count }, (_, i) => {
      const g = Math.floor(i / 5);
      const gr = rng(300 + g);
      const side = gr() > 0.5 ? 1 : -1;
      return {
        z: g % 4 === 0 ? -76 - gr() * 58 : -138 - gr() * 84, side, r: R + 1.8 + gr() * 6, y: -2 + gr() * 5, w: 0.12 + gr() * 0.18, ph: gr() * 6.28,
        ox: (rand() - 0.5) * 1.4, oy: (rand() - 0.5) * 1.1, lag: rand() * 1.6,
      };
    });
    extras.push(makeSchool(scene, kits.butter, count, (i, t, out) => {
      const s = seeds[i], a = (t - s.lag) * s.w + s.ph;
      const z = s.z + Math.cos(a) * 6;
      return out.set(axisX(z) + s.side * (s.r + Math.sin(a) * 1.4) + s.ox, axisY(z) + s.y + Math.sin(a * 2) * 0.5 + s.oy, z);
    }));
  }

  // mắt là quả cầu rời, mỗi con bốn lệnh vẽ: ở xa chỉ còn một hai điểm ảnh thì giấu đi
  for (const g of Object.values(groups)) {
    for (const it of g.items) {
      it.eyes = [];
      it.obj.traverse((o) => { if (o.userData.eye) it.eyes.push(o); });
    }
  }

  return {
    groups,
    // eyePos: vị trí máy quay; walkZ: chỗ người xem đang đứng. Bỏ trống thì cập nhật hết.
    update(dt, t, eyePos, walkZ) {
      for (const g of Object.values(groups)) {
        const far = walkZ !== undefined && Math.abs(g.z - walkZ) > 110;
        for (const it of g.items) {
          it.obj.visible = !far;
          if (far) continue;
          it.update(dt, t);
          if (!eyePos || !it.eyes.length) continue;
          const d2 = eyePos.distanceToSquared(it.pos);
          for (const e of it.eyes) {
            const reach = Math.max(12, e.userData.eye * 620);
            e.visible = d2 < reach * reach;
          }
        }
      }
      for (const fn of extras) fn(dt, t);
    },
  };
}

// cho tools/xuat-khuon.html: khuôn thân cá để vẽ da bên ngoài
export { fishKit, swimMaterial, makeManta, makeTurtle, makeJelly };
export const SKIN_SPECS = {
  'thoi-loi': mudskipperSpec, 'mang-ro': archerSpec, 'khoang-co': clownSpec, 'duoi-gai': tangSpec,
  napoleon: napoleonSpec, 'ca-map': sharkSpec, 'ca-trich': sardineSpec, 'den-long': lanternSpec, 'can-cau': anglerSpec,
};
