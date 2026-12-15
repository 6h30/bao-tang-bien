// Đồ họa V1.3: số đo và các đoạn GLSL dùng chung cho đoạn thử rạn san hô.
import * as THREE from 'three';
import { R, LEN, FLOOR, axisX, axisY, CAUSTIC_GLSL } from '../shared.js';

// hai đầu đường hầm và khu rạn san hô (1 đơn vị = 1 m)
export const Z0 = 14;
export const Z1 = -LEN - 22;
export const REEF_NEAR = -136;
export const REEF_FAR = -222;
// đoạn vòm mở rộng để ngắm, giữ đúng chỗ đã duyệt
export const Z_NEAR = -138;
export const Z_FAR = -158;

export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// chỗ mở rộng để ngắm: vòm cao thêm, hai bên nới nhẹ, hai đầu khớp đúng ống cũ
export const bay = (z) => {
  const u = (Z_NEAR - z) / (Z_NEAR - Z_FAR);
  return smooth(0.06, 0.38, u) * (1 - smooth(0.62, 0.94, u));
};
export const radius = (z, a) => R + bay(z) * (0.34 + 0.8 * Math.max(0, Math.sin(a)) ** 2);
export const floorAngle = (z) => Math.asin(FLOOR / (R + 0.34 * bay(z)));
export const floorHalf = (z) => Math.cos(floorAngle(z)) * (R + 0.34 * bay(z));

// một hướng nắng và một dòng chảy cho cả vân nước, tia nắng, cỏ và hạt trôi
export const SUN = new THREE.Vector3(-0.46, 1, -0.2).normalize();
export const CURRENT = new THREE.Vector2(0.22, 0.11);

const num = (v) => v.toFixed(4);

export const AXIS_GLSL = /* glsl */`
float axisX(float z) { return 4.2 * sin(z * 0.03); }
float axisY(float z) { return 1.4 * sin(z * 0.022) + z * 0.014; }
float radialDist(vec3 p) { return length(vec2(p.x - axisX(p.z), p.y - axisY(p.z))); }`;

// mực nước: trong rừng ngập mặn thì thấp, đi tiếp thì dâng kín đầu (khớp surfaceY trong shared.js)
export const WATER_GLSL = /* glsl */`
float waterLine(float z) { return 1.4 * sin(z * 0.022) + z * 0.014 + 3.0 + (1.0 - smoothstep(-76.0, -54.0, z)) * 14.0; }`;

export const SUN_GLSL = /* glsl */`
const vec3 SUN_DIR = vec3(${num(SUN.x)}, ${num(SUN.y)}, ${num(SUN.z)});
// chiếu một điểm ngược theo hướng nắng lên mặt nước: tia nắng và vân nước đọc cùng một chỗ
vec2 sunUV(vec3 w, float t) {
  return w.xz + (12.0 - w.y) * SUN_DIR.xz / SUN_DIR.y + vec2(${num(CURRENT.x)}, ${num(CURRENT.y)}) * t;
}
float beam(vec2 q, float t) {
  float a = sin(q.x * 0.83 + sin(q.y * 0.47 + t * 0.23) * 1.9);
  float b = sin(q.y * 0.71 - t * 0.19 + sin(q.x * 0.39) * 1.6);
  return 0.5 + 0.5 * a * b;
}
${CAUSTIC_GLSL}`;

/**
 * Phủ ánh sáng dưới nước lên vật liệu chuẩn của three.js: vân nắng, nước nuốt màu theo quãng đường,
 * và (tuỳ chọn) lắc lư theo dòng chảy.
 */
export function underwater(mat, uniforms, { caustic = 0.9, absorb = true, sway = 0, ripple = false, rugged = 0, key = '' } = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${sway ? `
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.6;
        #else
          float ph = 0.0;
        #endif
        float h = max(position.y, 0.0);
        transformed.x += (sin(uTime * 1.25 + ph + h * 2.1) * 0.7 + 0.5) * h * h * ${num(sway)};
        transformed.z += sin(uTime * 0.9 + ph * 1.7 + h * 1.6) * h * h * ${num(sway * 0.55)};` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW; uniform float uTime; uniform float uCausticTime; uniform float uLight;
        ${SUN_GLSL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${ripple ? `
        {
          // gợn cát: sóng dài theo một hướng, bẻ cong nhẹ cho khỏi đều tăm tắp
          float warp = sin(vW.x * 0.9 + vW.z * 0.4) * 1.8 + sin(vW.z * 1.7) * 0.7;
          vec2 dir = normalize(vec2(0.92, 0.4));
          float s = cos(dot(vW.xz, dir) * 11.0 + warp);
          vec3 bend = vec3(dir.x, 0.0, dir.y) * s * 0.34;
          normal = normalize(normal + (viewMatrix * vec4(bend, 0.0)).xyz);
        }` : ''}
        ${rugged ? `
        {
          // mặt đá sần: bẻ pháp tuyến bằng vài sóng ngắn lệch pha
          vec3 a = vW * 9.0, b = vW * 23.0;
          vec3 bump = sin(a.yzx + sin(a.zxy * 0.7) * 2.0) + sin(b.zxy + sin(b.yzx * 0.6) * 2.0) * 0.6;
          normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz * ${num(rugged)});
        }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec2 q = sunUV(vW, uCausticTime);
          // hai lớp vân: một lớp thưa chạy chậm, một lớp mịn chạy nhanh, ra mạng sáng như dưới nắng thật
          float c = caustic(q * 0.19, uCausticTime * 0.42) * 0.7 + caustic(q * 0.52 + 3.7, uCausticTime * 0.6 + 5.0) * 0.9;
          float shaft = beam(q * 0.55, uCausticTime);
          totalEmissiveRadiance += (diffuseColor.rgb * 1.7 + 0.08) * vec3(0.7, 1.0, 1.0) * c * (0.55 + shaft) * ${num(caustic)} * uLight * uLight;
        }`)
      .replace('#include <fog_fragment>', `
        ${absorb ? `
        {
          // đỏ mất trước, rồi tới lục: càng xa mắt càng ngả lam
          float path = max(length(vW - cameraPosition) - 4.0, 0.0);
          gl_FragColor.rgb *= exp(-path * vec3(0.03, 0.011, 0.006));
        }` : ''}
        #include <fog_fragment>`);
  };
  mat.customProgramCacheKey = () => 'uw' + key + [caustic, absorb, sway, ripple, rugged].join(',');
  return mat;
}

export { axisX, axisY, R, FLOOR };
