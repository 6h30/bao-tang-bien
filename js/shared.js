// Hình dáng đường hầm và đáy biển. Mọi thứ khác bám theo các hàm này.
export const R = 4.3;          // bán kính vòm kính
export const LEN = 328;        // chiều dài đoạn đi bộ
export const FLOOR = -1.5;     // sàn, tính từ tim đường hầm
export const SEABED = -4.8;    // đáy biển, tính từ tim đường hầm

export const axisX = (z) => 4.2 * Math.sin(z * 0.03);
export const axisY = (z) => 1.4 * Math.sin(z * 0.022) + z * 0.014;

// 1 trong rừng ngập mặn, giảm dần về 0 khi ra khỏi rừng
export const MANGROVE_END = -68;
export function mangroveK(z) {
  const t = Math.min(1, Math.max(0, (z + 76) / 22));
  return t * t * (3 - 2 * t);
}
// mặt nước: trong rừng nước nông nên nóc ống nhô lên, đi tiếp thì nước dâng kín đầu.
// Công thức này được chép lại trong shader ở world.js (SURFACE_GLSL).
export const surfaceY = (z) => axisY(z) + 3.0 + (1 - mangroveK(z)) * 14;

export function seabedY(x, z) {
  const dx = x - axisX(z);
  const far = Math.max(0, Math.abs(dx) - 9);
  const mud = mangroveK(z);
  return axisY(z) + SEABED + mud * 1.7
    + (Math.sin(x * 0.31 + z * 0.12) * 0.55 + Math.sin(x * 0.11 - z * 0.23) * 0.7) * (1 - mud * 0.75)
    + Math.min(far, 34) ** 2 * 0.0022 * (1 - mud);
}

// Số ngẫu nhiên có hạt giống, để mỗi lần mở trang san hô nằm đúng chỗ cũ.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CAUSTIC_GLSL = /* glsl */`
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
  vec2 i = p;
  float c = 1.0;
  const float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}`;
