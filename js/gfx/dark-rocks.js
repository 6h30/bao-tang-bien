// Đá sẫm màu rải khắp đáy biển: cát vàng nhạt nên cần vài mảng tối để mắt thấy được độ trong của nước
// (vật càng xa càng nhạt dần vào màu nước, nhờ vậy đọc ra được chiều sâu).
import * as THREE from 'three';
import { seabedY, mangroveK, rng } from '../shared.js';
import { drape } from '../textures.js';
import { Z1, axisX, underwater } from './common.js';
import { rockGeo, ground } from './ocean.js';

const START = -82;

export function createDarkRocks(uniforms, { creatures, lite = false } = {}) {
  const group = new THREE.Group();
  const rand = rng(7741);
  const detail = lite ? 3 : 4;
  const variants = [rockGeo(2.9, detail), rockGeo(11.3, detail), rockGeo(19.7, detail), rockGeo(31.1, detail)];

  const mat = drape(
    underwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }), uniforms, { caustic: 0.55, rugged: 0.35, key: 'dark' }),
    'da-ran', { size: 1.9, punch: 1.4, own: 0.3, gain: 0.55 });

  // chỗ loài vật đứng trên đáy: chừa ra
  const keep = [];
  for (const g of Object.values(creatures.groups)) {
    for (const it of g.items) keep.push(new THREE.Vector2(it.pos.x, it.pos.z));
  }
  const free = (x, z, pad) => keep.every((v) => Math.hypot(x - v.x, z - v.y) > pad + 1.2);

  // [cách tim ống, cỡ, bước theo z, cao/rộng]: lớp gần nhỏ, lớp giữa vừa, lớp xa là những gò lớn
  const layers = [
    { dist: 9.4, jitter: 1.6, size: 0.95, step: 12, tall: 0.8 },
    { dist: 14.5, jitter: 2.4, size: 1.8, step: 15, tall: 1.0 },
    { dist: 23, jitter: 4, size: 3.4, step: 24, tall: 1.2 },
    { dist: 36, jitter: 6, size: 6.5, step: 38, tall: 1.0 },
  ];

  const list = [];
  for (const L of layers) {
    for (const side of [-1, 1]) {
      for (let z = START - rand() * L.step; z > Z1 + 10; z -= L.step * (0.75 + rand() * 0.5)) {
        if (mangroveK(z) > 0.02 || rand() < 0.28) continue;
        const r = L.size * (0.75 + rand() * 0.6);
        const x = axisX(z) + side * (L.dist + (rand() - 0.5) * 2 * L.jitter);
        if (!free(x, z, r)) continue;
        const h = r * L.tall * (0.7 + rand() * 0.9);
        list.push({ x, z, r, h });
        // two or three smaller stones leaning on the big one
        const n = 1 + Math.floor(rand() * 3);
        for (let i = 0; i < n; i++) {
          const a = rand() * 6.28, d = r * (0.9 + rand() * 0.5), k = r * (0.25 + rand() * 0.3);
          const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
          if (Math.abs(px - axisX(pz)) < 8 || !free(px, pz, k)) continue;
          list.push({ x: px, z: pz, r: k, h: k * (0.6 + rand() * 0.6) });
        }
      }
    }
  }

  // chia theo bốn dáng đá; màu hơi lệch giữa xám than, nâu đen và xanh đá phiến
  const tones = [0x5a5d60, 0x56504a, 0x4a5860, 0x625a55].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), tint = new THREE.Color();
  variants.forEach((geo, vi) => {
    const mine = list.filter((_, i) => i % variants.length === vi);
    if (!mine.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, mine.length);
    mine.forEach((it, i) => {
      const y = ground(it.x, it.z) + it.h * 0.18;
      mesh.setMatrixAt(i, m.compose(p.set(it.x, y, it.z), q.setFromEuler(e.set((rand() - 0.5) * 0.25, rand() * 6.28, (rand() - 0.5) * 0.25)), s.set(it.r, it.h, it.r * (0.8 + rand() * 0.4))));
      mesh.setColorAt(i, tint.copy(tones[Math.floor(rand() * tones.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.06));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  });

  return { group, count: list.length };
}
