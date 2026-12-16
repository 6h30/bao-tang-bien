// Đèn hắt dưới đáy biển, chỉ sáng về đêm: hai hàng đèn chìm trong cát dọc hai bên đường hầm.
// Mỗi đèn gồm: thân đèn nhỏ, vệt sáng loang trên cát có vân nước, chùm sáng xòe lên (cộng sáng),
// còn hai ngọn đèn thật (PointLight) chạy theo người xem để rọi lên cá và san hô gần đó.
import * as THREE from 'three';
import { seabedY, mangroveK, CAUSTIC_GLSL } from '../shared.js';
import { axisX, Z1 } from './common.js';

const GAP = 9;            // khoảng cách giữa hai đèn cùng phía (m)
const OFF = 7.1;          // cách tim đường hầm (ngoài mép kính)
const BEAM_H = 6.5;       // chiều cao chùm sáng
const START = -80;        // trong rừng ngập mặn nước nông nên không đặt đèn

const BEAM_VERT = /* glsl */`
  uniform float uH;
  varying vec3 vW; varying vec3 vN; varying float vH; varying float vPh; varying float vK;
  void main() {
    vec4 wp = instanceMatrix * vec4(position, 1.0);
    vW = (modelMatrix * wp).xyz;
    vK = length(instanceMatrix[0].xyz);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vH = position.y / uH;
    vPh = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;

const BEAM_FRAG = /* glsl */`
  uniform float uGlow, uTime, uLinear;
  varying vec3 vW; varying vec3 vN; varying float vH; varying float vPh; varying float vK;
  void main() {
    vec3 V = normalize(cameraPosition - vW);
    float rim = abs(dot(normalize(vN), V));
    float soft = pow(rim, 3.0);                          // mép chùm sáng tan dần
    float rise = pow(max(1.0 - vH, 0.0), 1.7) * smoothstep(0.0, 0.05, vH);
    float shimmer = 0.78 + 0.22 * sin(vH * 11.0 - uTime * 0.9 + vPh * 6.2832) * sin(vH * 4.0 + uTime * 0.37 + vPh * 9.0);
    float d = length(vW - cameraPosition);
    float far = exp(-d * 0.03) * smoothstep(3.0, 10.0, d);
    float core = 1.0 + (1.0 - vK) * 2.4;            // lõi hẹp sáng hơn, tạo cảm giác đèn rọi
    float a = soft * rise * shimmer * far * uGlow * core;
    vec3 tint = mix(vec3(0.42, 0.93, 1.0), vec3(0.78, 1.0, 0.96), step(0.5, vPh));
    vec3 col = tint * a * 0.45;
    vec3 outc = mix(pow(max(col, 0.0), vec3(1.0 / 2.2)), col, uLinear);
    gl_FragColor = vec4(outc, 1.0);
  }`;

const POOL_VERT = /* glsl */`
  varying vec3 vW; varying vec2 vL; varying float vPh;
  void main() {
    vec4 wp = instanceMatrix * vec4(position, 1.0);
    vW = (modelMatrix * wp).xyz;
    vL = position.xz;
    vPh = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;

const POOL_FRAG = /* glsl */`
  uniform float uGlow, uTime, uLinear;
  varying vec3 vW; varying vec2 vL; varying float vPh;
  ${CAUSTIC_GLSL}
  void main() {
    float r = length(vL);
    float fall = exp(-r * r * 3.4) * (1.0 - smoothstep(0.78, 1.0, r));
    // vân sáng lăn tăn như đèn chiếu qua nước
    float c = caustic(vW.xz * 0.34, uTime * 0.5 + vPh * 20.0) * 0.8 + caustic(vW.xz * 0.9 + 4.1, uTime * 0.7) * 0.5;
    float a = fall * (0.55 + c * 0.9) * uGlow;
    float d = length(vW - cameraPosition);
    a *= exp(-d * 0.026);
    vec3 tint = mix(vec3(0.42, 0.93, 1.0), vec3(0.78, 1.0, 0.96), step(0.5, vPh));
    vec3 col = tint * a * 1.7;
    vec3 outc = mix(pow(max(col, 0.0), vec3(1.0 / 2.2)), col, uLinear);
    gl_FragColor = vec4(outc, 1.0);
  }`;

export function createUplights(uniforms) {
  const group = new THREE.Group();

  // ---- vị trí các đèn ----
  const spots = [];
  for (let z = START; z > Z1 + 12; z -= GAP) {
    for (const side of [-1, 1]) {
      // nhích nhẹ theo z hai phía lệch nhau nửa nhịp cho đỡ đều tăm tắp
      const zz = z - (side > 0 ? GAP * 0.5 : 0);
      if (mangroveK(zz) > 0.05 || zz < Z1 + 12) continue;
      const x = axisX(zz) + side * OFF;
      spots.push({ x, y: seabedY(x, zz), z: zz, side });
    }
  }
  const count = spots.length;

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const lean = (side) => e.set(0, 0, side * 0.2);

  const shared = { uGlow: { value: 0 }, uTime: uniforms.uTime, uLinear: uniforms.uLinear };
  const additive = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

  // ---- chùm sáng: hình nón hở, xòe dần lên trên ----
  const coneGeo = new THREE.CylinderGeometry(1.0, 0.16, BEAM_H, 32, 1, true);
  coneGeo.translate(0, BEAM_H / 2, 0);
  const beams = new THREE.InstancedMesh(coneGeo, new THREE.ShaderMaterial({
    ...additive, side: THREE.DoubleSide,
    uniforms: { ...shared, uH: { value: BEAM_H } }, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
  }), count);
  beams.renderOrder = 4;
  const cores = new THREE.InstancedMesh(coneGeo, beams.material, count);
  cores.renderOrder = 4;

  // ---- vệt sáng loang trên cát ----
  const poolGeo = new THREE.CircleGeometry(1, 32);
  poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, new THREE.ShaderMaterial({
    ...additive, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: shared, vertexShader: POOL_VERT, fragmentShader: POOL_FRAG,
  }), count);
  pools.renderOrder = 3;

  // ---- thân đèn ----
  const housing = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.2, 0.3, 0.16, 16),
    new THREE.MeshBasicMaterial({ color: 0x2c3438 }), count);
  const lensColor = new THREE.Color(0xbdf3ff);
  const lens = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.03, 16),
    new THREE.MeshBasicMaterial({ color: 0x20282b, toneMapped: true }), count);

  spots.forEach((sp, i) => {
    q.setFromEuler(lean(sp.side));
    beams.setMatrixAt(i, m.compose(p.set(sp.x, sp.y + 0.12, sp.z), q, s.set(1, 1, 1)));
    cores.setMatrixAt(i, m.compose(p.set(sp.x, sp.y + 0.12, sp.z), q, s.set(0.38, 1, 0.38)));
    pools.setMatrixAt(i, m.compose(p.set(sp.x, sp.y + 0.14, sp.z), q.identity(), s.set(3.0, 1, 3.0)));
    housing.setMatrixAt(i, m.compose(p.set(sp.x, sp.y + 0.04, sp.z), q.identity(), s.set(1, 1, 1)));
    lens.setMatrixAt(i, m.compose(p.set(sp.x, sp.y + 0.13, sp.z), q.identity(), s.set(1, 1, 1)));
  });
  for (const o of [beams, cores, pools, housing, lens]) {
    o.instanceMatrix.needsUpdate = true;
    o.frustumCulled = false;
    group.add(o);
  }

  // ---- hai ngọn đèn thật chạy theo người xem ----
  const rigs = [-1, 1].map(() => {
    const light = new THREE.PointLight(0x9be9ff, 0, 17, 1.5);
    group.add(light);
    return light;
  });
  const pick = [null, null];
  const target = new THREE.Vector3();

  function nearest(z, side) {
    let best = null, bd = 1e9;
    for (const sp of spots) {
      if (sp.side !== side) continue;
      const d = Math.abs(sp.z - z);
      if (d < bd) { bd = d; best = sp; }
    }
    return best;
  }

  let glow = 0;
  return {
    group,
    setNight(n) {
      // tối hẳn mới sáng hết cỡ; hoàng hôn le lói
      glow = n * n * (3 - 2 * n);
      shared.uGlow.value = glow;
      beams.visible = cores.visible = pools.visible = glow > 0.004;
      lensColor.set(0x20282b).lerp(new THREE.Color(0xd6fbff).multiplyScalar(2.6), Math.min(1, glow * 1.2));
      lens.material.color.copy(lensColor);
    },
    update(camera, dt) {
      const k = Math.min(1, dt * 3);
      rigs.forEach((light, i) => {
        const side = i === 0 ? -1 : 1;
        // đèn gần nhất phía trước tầm mắt một chút
        const z = camera.position.z - 3;
        const sp = nearest(z, side);
        if (!sp) { light.intensity = 0; return; }
        target.set(sp.x, sp.y + 1.4, sp.z);
        if (!pick[i]) { pick[i] = target.clone(); light.position.copy(target); }
        pick[i].copy(target);
        light.position.lerp(target, k);
        light.intensity = glow * 26;
      });
    },
  };
}
