// Phồng khối từ tranh: lấy chính hình vẽ của loài làm da, đo khoảng cách từ mỗi điểm tới mép hình,
// điểm càng xa mép thì thân càng dày. Thân tròn đầy, vây mỏng dính, mà vẫn giữ nguyên nét vẽ.
// Quy ước khung: x, y trong [-0.5, 0.5] đúng như tấm hình phẳng, z là bề dày tính theo chiều rộng hình.
import * as THREE from 'three';

/**
 * Cấu hình từng loài.
 *   thick: nửa bề dày so với bán kính lớn nhất của thân (1 = tròn như ống, 0.3 = dẹp như cá thiên thần)
 *   pw   : độ tròn của mép (nhỏ = tròn đầy, lớn = vát mỏng)
 *   pose : 'side' nhìn ngang thân; 'top' nhìn từ trên xuống (cá đuối, rùa) nên nằm ngang khi bơi
 *   wave : đổi kiểu uốn so với bảng bố trí (cá đuối và rùa vỗ cánh theo chiều dày)
 */
export const SOLID = {
  // cá xương
  'chinh-vuon': { thick: 0.9, pw: 0.5 },
  'ca-mat-ong': { thick: 0.75 },
  'duoi-gai-vang': { thick: 0.34 },
  'thien-than-hoang-de': { thick: 0.3 },
  'buom-mo-dai': { thick: 0.3 },
  'thu-lu': { thick: 0.26 },
  'trang-nguyen': { thick: 0.7 },
  'mao-tien': { thick: 0.55 },
  'mat-trang': { thick: 0.42, pw: 0.7 },
  'ngu-vay-vang': { thick: 0.85, pw: 0.55 },
  'co-buom': { thick: 0.9, pw: 0.55 },
  'rang-nanh': { thick: 0.72 },
  'riu-bac': { thick: 0.28 },
  'ca-bong-sao': { thick: 0.8 },
  'ca-ngua-gai': { thick: 0.7, pw: 0.6 },
  'ca-ngua-ba-cham': { thick: 0.7, pw: 0.6 },
  'ca-chia-voi-ca-sau': { thick: 1, pw: 0.5 },
  'ca-buom-vay-soi': { thick: 0.3 },
  'ca-mo-dau-gu': { thick: 0.75 },
  'ca-chinh-to-ong': { thick: 0.9, pw: 0.5 },
  'ca-chinh-ruy-bang': { thick: 0.5, pw: 0.6 },
  'ca-da-ran': { thick: 0.85 },
  'ca-ech-khong-lo': { thick: 0.9 },
  'ca-bong-cong-sinh-soc-cam': { thick: 0.8 },
  'ca-garibaldi': { thick: 0.42 },
  'ca-dau-cuu-california': { thick: 0.6 },
  'ca-rong-den-thai-binh-duong': { thick: 0.8 },
  // cá sụn
  'ca-map-voi': { thick: 0.85 },
  'dau-bua': { thick: 0.8 },
  'ca-map-bao-california': { thick: 0.8 },
  'ca-map-xanh': { thick: 0.8 },
  'duoi-dom-xanh': { thick: 0.18, pw: 0.7, pose: 'top', wave: 'flap' },
  // bò sát biển
  'rua-da': { thick: 0.34, pw: 0.7, pose: 'top', wave: 'flap' },
};

const cache = new Map();

function readMask(img, cells) {
  const k = cells / Math.max(img.width, img.height);
  const gw = Math.max(8, Math.round(img.width * k)), gh = Math.max(8, Math.round(img.height * k));
  const c = document.createElement('canvas');
  c.width = gw; c.height = gh;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, gw, gh);
  const data = x.getImageData(0, 0, gw, gh).data;
  const mask = new Uint8Array(gw * gh);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 110 ? 1 : 0;
  return { gw, gh, mask };
}

// khoảng cách tới ô trống gần nhất, tính hai lượt quét (3-4 chamfer) rồi làm mượt
function distance({ gw, gh, mask }) {
  const d = new Float32Array(gw * gh), BIG = 1e6, A = 1, B = 1.414;
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? BIG : 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= gw || y >= gh ? 0 : d[y * gw + x]);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const i = y * gw + x;
    if (!mask[i]) continue;
    d[i] = Math.min(d[i], at(x - 1, y) + A, at(x, y - 1) + A, at(x - 1, y - 1) + B, at(x + 1, y - 1) + B);
  }
  for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) {
    const i = y * gw + x;
    if (!mask[i]) continue;
    d[i] = Math.min(d[i], at(x + 1, y) + A, at(x, y + 1) + A, at(x + 1, y + 1) + B, at(x - 1, y + 1) + B);
  }
  // làm mượt hai lượt để mặt phồng không bị bậc thang
  const tmp = new Float32Array(d.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let s = 0, n = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { s += at(x + ox, y + oy); n++; }
      tmp[y * gw + x] = mask[y * gw + x] ? s / n : 0;
    }
    d.set(tmp);
  }
  // trừ một ô sát mép: dải ngoài cùng dày bằng 0, hai mặt trước sau gặp nhau đúng ở đường viền, không hở
  let max = 0;
  for (let i = 0; i < d.length; i++) { d[i] = Math.max(0, d[i] - 1.1); if (d[i] > max) max = d[i]; }
  return { d, max };
}

/** Dựng khối từ hình đã tải. Cùng một hình chỉ tính một lần. */
export function inflate(key, img, { thick = 0.6, pw = 0.75, cells = 100 } = {}) {
  if (cache.has(key)) return cache.get(key);
  const m = readMask(img, cells);
  const { gw, gh } = m;
  const { d, max } = distance(m);
  const R = Math.max(max, 1);
  const pos = [], uv = [], idx = [];
  const sides = [1, -1];
  for (const side of sides) {
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const dd = d[y * gw + x];
      const f = Math.pow(Math.min(1, dd / R), pw);
      const z = side * thick * R * f / gw; // đổi từ ô sang đơn vị chiều rộng hình
      pos.push((x + 0.5) / gw - 0.5, 0.5 - (y + 0.5) / gh, z);
      uv.push((x + 0.5) / gw, 1 - (y + 0.5) / gh);
    }
  }
  const per = gw * gh;
  const has = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && m.mask[y * gw + x];
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) {
    // ô nào chạm vào thân thì giữ, mép hình sẽ được cắt gọn bằng kênh trong suốt của tranh
    if (!(has(x, y) || has(x + 1, y) || has(x, y + 1) || has(x + 1, y + 1))) continue;
    const a = y * gw + x, b = a + 1, c = a + gw, e = c + 1;
    idx.push(a, c, b, b, c, e);
    idx.push(per + a, per + b, per + c, per + b, per + e, per + c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  cache.set(key, geo);
  return geo;
}
