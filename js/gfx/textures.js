// Đá sàn than xám vẽ bằng mã: màu, normal map và roughness map lặp liền mạch.
import * as THREE from 'three';
import { rng } from '../shared.js';

// nhiễu giá trị lặp theo chu kỳ, để mép ảnh khớp nhau
function noise(seed, period) {
  const r = rng(seed), g = Array.from({ length: period * period }, () => r());
  const at = (x, y) => g[((y % period + period) % period) * period + ((x % period + period) % period)];
  return (u, v) => {
    const x = u * period, y = v * period, i = Math.floor(x), j = Math.floor(y);
    const fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

export function stoneMaps(size = 512) {
  const n1 = noise(5, 8), n2 = noise(9, 32), n3 = noise(13, 128), n4 = noise(17, 4);
  const height = new Float32Array(size * size);
  const colour = new ImageData(size, size), rough = new ImageData(size, size), normal = new ImageData(size, size);
  const rows = 2, cols = 2, joint = 3 / size;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const row = Math.floor(v * rows);
      const uu = (u + (row % 2) * 0.25) % 1;
      const du = Math.min((uu * cols) % 1, 1 - ((uu * cols) % 1)) / cols;
      const dv = Math.min((v * rows) % 1, 1 - ((v * rows) % 1)) / rows;
      const grout = Math.min(du, dv) < joint ? 1 : 0;
      const slab = (Math.floor(uu * cols) + row * 3) % 4;
      const grain = n2(u, v) * 0.55 + n3(u, v) * 0.45;
      const cloud = n1(u, v) * 0.6 + n4(u, v) * 0.4;
      const vein = Math.max(0, 1 - Math.abs(n1(u + 0.37, v + 0.11) - 0.5) * 22) * n2(u, v);
      let lum = 82 + (cloud - 0.5) * 30 + (grain - 0.5) * 38 + vein * 34 + [0, -5, 4, -2][slab];
      if (grout) lum = 24;
      const i = (y * size + x) * 4;
      colour.data.set([lum * 0.97, lum, lum * 1.05, 255], i);
      const rv = grout ? 235 : 105 + (cloud - 0.5) * 90 + (grain - 0.5) * 50;
      rough.data.set([rv, rv, rv, 255], i);
      height[y * size + x] = grout ? -0.9 : (grain - 0.5) * 0.35 + (cloud - 0.5) * 0.25;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = (i, j) => height[((j + size) % size) * size + ((i + size) % size)];
      const nx = (h(x - 1, y) - h(x + 1, y)) * 1.4, ny = (h(x, y + 1) - h(x, y - 1)) * 1.4;
      const l = Math.hypot(nx, ny, 1);
      normal.data.set([(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
    }
  }
  const make = (data, srgb) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d').putImageData(data, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const maps = { map: make(colour, true), roughnessMap: make(rough), normalMap: make(normal) };

  // phủ vật liệu đá phiến của bộ art lên trên, giữ nguyên mạch gạch đã vẽ
  const lay = (name, tex, alpha, blend) => {
    const img = new Image();
    img.onload = () => {
      const x = tex.image.getContext('2d');
      x.globalCompositeOperation = blend;
      x.globalAlpha = alpha;
      x.drawImage(img, 0, 0, size, size);
      tex.needsUpdate = true;
    };
    img.src = `anh/v13/${name}.webp`;
  };
  lay('slate-base', maps.map, 0.4, 'soft-light');
  lay('slate-normal', maps.normalMap, 0.6, 'overlay');
  lay('slate-orm', maps.roughnessMap, 0.35, 'source-over');
  return maps;
}

// bộ cát gợn (màu + normal) từ art
export function sandMaps() {
  const load = (name, srgb) => {
    const t = new THREE.TextureLoader().load(`anh/v13/${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: load('sand-base', true), normalMap: load('sand-normal') };
}
