// Rừng ngập mặn: rễ chống của cây đước, rễ thở của cây mắm, tán lá nhô trên mặt nước.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { R, MANGROVE_END, axisX, axisY, seabedY, rng } from './shared.js';
import { SPECIES } from './species.js';
import { drape, loadImage } from './textures.js';

const speciesZ = SPECIES.filter((s) => s.home === 'ngap-man').map((s) => s.z);

// gò bùn: đỉnh bằng, phía đường hầm dốc, phía rừng thoải dần như một cồn đất
export function mudMound(x, z, topY, side, mat, seed = 1, { near = 2.4, far = 5.5, long = 5 } = {}) {
  const floor = seabedY(x, z) - 0.45;
  const h = topY - floor;
  const point = (u, a, out) => {
    const c = Math.cos(a), s = Math.sin(a);
    const wob = 1 + (Math.sin(a * 3 + seed) * 0.16 + Math.sin(a * 5 - seed) * 0.1) * u;
    const dx = u * c * (c > 0 ? far : near) * wob;
    const dz = u * s * long * wob;
    const lump = (Math.sin(dx * 3.1 + seed) * Math.sin(dz * 2.3) * 0.26 + Math.sin(dx * 7 + dz * 5) * 0.06) * THREE.MathUtils.smoothstep(u, 0.2, 0.55);
    return out.set(x + side * dx, floor + h * (1 - THREE.MathUtils.smoothstep(u, 0.24, 1)) + lump, z + dz);
  };
  const rings = 18, around = 44, pos = [], idx = [], v = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j <= around; j++) {
      point(i / rings, (j / around) * Math.PI * 2, v);
      pos.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j, b = a + 1, c = a + around + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mound = new THREE.Group();
  mound.add(new THREE.Mesh(g, mat));

  const r = rng(500 + seed), count = 150;
  const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.045, 1, 5).translate(0, 0.5, 0), mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), scale = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    point(0.42 + r() * 0.52, r() * Math.PI * 2, v);
    v.y -= 0.06;
    q.setFromEuler(e.set((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35));
    spikes.setMatrixAt(i, m.compose(v, q, scale.set(1, 0.25 + r() * 0.6, 1)));
  }
  mound.add(spikes);
  return mound;
}

function tube(points, from, to, segments) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, segments, 1, 6);
  // thu nhỏ dần từ gốc tới ngọn
  const p = g.attributes.position, centre = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, centre);
    const r = from + (to - from) * (i / segments);
    for (let j = 0; j <= 6; j++) {
      const k = i * 7 + j;
      v.fromBufferAttribute(p, k).sub(centre).multiplyScalar(r).add(centre);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}

// bãi bùn dốc lên khỏi mặt nước, nghiêng mặt về phía đường hầm để đứng trong ống vẫn thấy cá nằm trên đó
export const SHELF_SLOPE = 0.58;
export const shelfLift = (outward) => SHELF_SLOPE * Math.min(1.5, outward);

export function mudShelf(x, z, topY, side, mat, rootMat, seed = 1, { near = 2.2, far = 3.8, long = 3.6 } = {}) {
  const lift = (px) => shelfLift(side * (px - x));
  const rings = 12, around = 40, pos = [], idx = [];
  const edge = (u, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const wob = 1 + (Math.sin(a * 3 + seed) * 0.14 + Math.sin(a * 7 - seed) * 0.07) * u;
    return [x + side * u * c * (c > 0 ? far : near) * wob, z + u * s * long * wob];
  };
  for (const top of [true, false]) {
    const start = pos.length / 3;
    for (let i = 0; i <= rings; i++) {
      const u = i / rings;
      const drop = 0.3 * THREE.MathUtils.smoothstep(u, 0.35, 1);
      for (let j = 0; j <= around; j++) {
        const [px, pz] = edge(u, (j / around) * Math.PI * 2);
        const lump = Math.sin(px * 4 + seed) * Math.sin(pz * 3) * 0.07 * THREE.MathUtils.smoothstep(u, 0.4, 0.8) * (1 - u);
        pos.push(px, lift(px) + (top ? topY - drop + lump : topY - 0.3 - 0.55 * (1 - u * u)), pz);
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < around; j++) {
        const a = start + i * (around + 1) + j, b = a + 1, c = a + around + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const shelf = new THREE.Group();
  shelf.add(new THREE.Mesh(g, mat));

  const r = rng(700 + seed), roots = [];
  const floor = seabedY(x, z) - 0.3;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + r() * 0.3;
    const [sx, sz] = edge(0.3 + r() * 0.35, a);
    const [ex, ez] = edge(0.62 + r() * 0.35, a);
    const y0 = topY + lift(sx) - 0.55;
    roots.push(tube([
      new THREE.Vector3(sx, y0, sz),
      new THREE.Vector3((sx + ex) / 2, y0 - 0.3, (sz + ez) / 2),
      new THREE.Vector3(ex, (y0 + floor) / 2, ez),
      new THREE.Vector3(ex + (r() - 0.5) * 0.3, floor, ez + (r() - 0.5) * 0.3),
    ], 0.12, 0.06, 14));
  }
  shelf.add(new THREE.Mesh(mergeGeometries(roots), rootMat));
  return shelf;
}

function mangroveTree(seed) {
  const r = rng(seed), parts = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const lean = V((r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2);
  const top = V(lean.x, 8.6, lean.z);
  parts.push(tube([V(0, 1.6, 0), V(lean.x * 0.2, 3.8, lean.z * 0.2), V(lean.x * 0.7, 6.2, lean.z * 0.7), top], 0.24, 0.1, 18));
  // rễ chống uốn vòng cung cắm xuống bùn
  const roots = 11;
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * Math.PI * 2 + r() * 0.6;
    const reach = 1.0 + r() * 1.4, start = 1.5 + r() * 2.4;
    const c = Math.cos(a), s = Math.sin(a);
    parts.push(tube([
      V(0, start, 0), V(c * reach * 0.45, start + 0.15, s * reach * 0.45),
      V(c * reach * 0.85, start * 0.55, s * reach * 0.85), V(c * reach, -0.4, s * reach),
    ], 0.1, 0.055, 14));
  }
  for (let i = 0; i < 3; i++) {
    const a = r() * 6.28;
    parts.push(tube([V(lean.x * 0.6, 5.6 + i * 0.7, lean.z * 0.6), V(lean.x + Math.cos(a) * 1.2, 7.8 + i * 0.4, lean.z + Math.sin(a) * 1.2)], 0.09, 0.03, 6));
  }
  return mergeGeometries(parts);
}

function leafCluster() {
  const r = rng(52), parts = [];
  const leaf = new THREE.CircleGeometry(0.22, 6).scale(1.5, 0.75, 1);
  for (let i = 0; i < 90; i++) {
    const g = leaf.clone();
    g.rotateX(-Math.PI / 2 + (r() - 0.5) * 1.3);
    g.rotateY(r() * 6.28);
    const a = r() * 6.28, d = Math.sqrt(r()) * 1.7;
    g.translate(Math.cos(a) * d, (r() - 0.5) * 1.0 * (1 - d / 2.2), Math.sin(a) * d);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// tán lá thật: vài tấm ảnh lá đước nghiêng nhiều hướng ghép thành một cụm
function leafCards() {
  const r = rng(53), parts = [], ring = 11;
  for (let i = 0; i <= ring; i++) {
    const g = new THREE.PlaneGeometry(1.9, 1.9);
    g.rotateZ(r() * 6.28);
    g.rotateX(-Math.PI / 2 + (r() - 0.5) * 2.1);
    g.rotateY(r() * 6.28);
    const a = (i / ring) * Math.PI * 2 + r() * 0.5, d = i === ring ? 0 : 0.6 + r() * 0.9;
    g.translate(Math.cos(a) * d, (r() - 0.5) * 1.0, Math.sin(a) * d);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

export function createMangrove(scene, { lite = false } = {}) {
  const rand = rng(91);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const bark = drape(new THREE.MeshLambertMaterial({ color: 0x7d6650, emissive: 0x1a120a }), 'vo-cay', { size: 1.1, punch: 1.35 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x4f8f3a, emissive: 0x14300c, side: THREE.DoubleSide });

  const trees = [];
  const keepClear = (z) => speciesZ.some((sz) => Math.abs(z - sz) < 6);
  const count = lite ? 34 : 54;
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const z = 12 - ((i / count) * (12 - MANGROVE_END)) - rand() * 3;
    const close = i % 3 === 0 && !keepClear(z);
    const off = close ? R + 2.5 + rand() * 0.8 : R + (keepClear(z) ? 5 : 4) + rand() * 8;
    trees.push({ x: axisX(z) + side * off, z, k: 0.85 + rand() * 0.3, yaw: rand() * 6.28 });
  }
  const variants = [mangroveTree(3), mangroveTree(14), mangroveTree(27)];
  variants.forEach((geo, v) => {
    const mine = trees.filter((_, i) => i % 3 === v);
    const mesh = new THREE.InstancedMesh(geo, bark, mine.length);
    mine.forEach((t, i) => {
      q.setFromEuler(e.set(0, t.yaw, 0));
      mesh.setMatrixAt(i, m.compose(p.set(t.x, seabedY(t.x, t.z) - 0.2, t.z), q, s.setScalar(t.k)));
    });
    scene.add(mesh);
  });

  const overhead = 46;
  const crowns = new THREE.InstancedMesh(leafCluster(), leafMat, trees.length * 3 + overhead);
  let n = 0;
  // vài cành lá vươn qua nóc ống, nhìn lên thấy mình đang đi dưới tán rừng
  for (let i = 0; i < overhead; i++) {
    const z = 10 - (i / overhead) * 66 - rand() * 2;
    const x = axisX(z) + (rand() - 0.5) * 11;
    q.setFromEuler(e.set((rand() - 0.5) * 0.3, rand() * 6.28, 0));
    crowns.setMatrixAt(n++, m.compose(p.set(x, axisY(z) + 6.4 + rand() * 2.4, z), q, s.setScalar(0.55 + rand() * 0.6)));
  }
  for (const t of trees) {
    const base = seabedY(t.x, t.z) - 0.2;
    for (let i = 0; i < 3; i++) {
      q.setFromEuler(e.set(0, rand() * 6.28, 0));
      p.set(t.x + (rand() - 0.5) * 2.6, base + t.k * (8.2 + rand() * 1.4), t.z + (rand() - 0.5) * 2.6);
      crowns.setMatrixAt(n++, m.compose(p, q, s.setScalar(t.k * (0.8 + rand() * 0.5))));
    }
  }
  const tint = new THREE.Color(), shade = rng(7);
  for (let i = 0; i < n; i++) crowns.setColorAt(i, tint.setScalar(0.72 + shade() * 0.28));
  scene.add(crowns);
  // ảnh tải xong mới đổi, tải hỏng thì vẫn còn tán lá vẽ bằng mã
  loadImage('la-duoc', (tex) => {
    crowns.geometry.dispose();
    crowns.geometry = leafCards();
    crowns.material = new THREE.MeshLambertMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.22,
      alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide,
    });
    crowns.boundingSphere = null;
  });

  // rễ thở mọc tua tủa trên mặt bùn
  const spikes = new THREE.ConeGeometry(0.05, 1, 5).translate(0, 0.5, 0);
  const total = lite ? 450 : 900;
  const forest = new THREE.InstancedMesh(spikes, bark, total);
  for (let i = 0; i < total; i++) {
    const z = 13 - rand() * (13 - MANGROVE_END);
    const x = axisX(z) + (rand() > 0.5 ? 1 : -1) * (R + 0.4 + Math.pow(rand(), 1.3) * 11);
    q.setFromEuler(e.set((rand() - 0.5) * 0.25, 0, (rand() - 0.5) * 0.25));
    forest.setMatrixAt(i, m.compose(p.set(x, seabedY(x, z) - 0.05, z), q, s.set(1, 0.3 + rand() * 0.75, 1)));
  }
  scene.add(forest);
}
