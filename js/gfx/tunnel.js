// Ống acrylic V1.3 suốt đường hầm: vòm mở rộng, sàn đá PBR, đèn hắt 3000K, khe nối, mép kính và khung cổng.
import * as THREE from 'three';
import {
  Z0, Z1, Z_NEAR, Z_FAR, axisX, axisY, FLOOR, radius, floorAngle, floorHalf, AXIS_GLSL, SUN_GLSL, WATER_GLSL,
} from './common.js';
import { stoneMaps } from './textures.js';

const LENGTH = Z0 - Z1;
const STEPS = Math.round(LENGTH * 2);
// khe nối cách nhau 7,2 m; lệch pha để đoạn vòm mở rộng có hai khe đúng chỗ đã duyệt
const JOINT_GLSL = 'float jd = abs(mod(along - 2.6, 7.2) - 3.6);';

// quét một mặt cắt thay đổi dọc đường hầm; point(z, k) trả về [x, y] so với tim ống
function sweep(n, point, uvOf) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= STEPS; i++) {
    const z = Z0 - LENGTH * (i / STEPS);
    for (let j = 0; j < n; j++) {
      const k = j / (n - 1);
      const [x, y] = point(z, k, j);
      pos.push(axisX(z) + x, axisY(z) + y, z);
      uv.push(...(uvOf ? uvOf(z, k, x) : [k, Z_NEAR - z]));
    }
  }
  for (let i = 0; i < STEPS; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const GLASS_VERT = /* glsl */`
  varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  void main() {
    vUv = uv;
    vW = (modelMatrix * vec4(position, 1.0)).xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;

const glassFrag = /* glsl */`
  uniform float uTime, uOpacity, uDetail, uLinear;
  varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  ${AXIS_GLSL}
  ${WATER_GLSL}
  ${SUN_GLSL}
  const vec3 WARM = vec3(1.0, 0.45, 0.16);

  // đèn chân tường soi trong kính: tìm chỗ tia phản xạ đi sát dải đèn nhất
  float strip(vec2 p, vec2 dir, vec2 lamp) {
    float t = dot(lamp - p, dir) / max(dot(dir, dir), 1e-4);
    float d = length(p + dir * max(t, 0.0) - lamp);
    return exp(-d * d * 22.0) * smoothstep(0.8, 2.6, t);
  }

  void main() {
    vec3 V = normalize(vW - cameraPosition);
    vec3 N = normalize(vN);
    if (dot(N, V) > 0.0) N = -N;                    // pháp tuyến quay vào trong lối đi
    float cosi = clamp(-dot(N, V), 0.0, 1.0);
    float F = 0.04 + 0.96 * pow(1.0 - cosi, 5.0);   // Fresnel (Schlick)
    float along = vUv.y;

    // khe nối silicon và mép kính sáng lên
    ${JOINT_GLSL}
    float seam = 1.0 - smoothstep(0.012, 0.022, jd);
    float jl = (jd - 0.05) / 0.014;
    float lip = exp(-jl * jl);
    float foot = min(vUv.x, 1.0 - vUv.x);          // gần hai chân kính

    float dist = length(vW - cameraPosition);
    float near = 1.0 - smoothstep(16.0, 34.0, dist);

    vec3 col = vec3(0.0);
    float a = F * 0.16;

    if (uDetail > 0.5) {
      vec3 refl = reflect(V, N);
      // môi trường phản chiếu: phía trên là nước sẫm, phía dưới là sàn ấm
      vec3 env = mix(vec3(0.05, 0.035, 0.026), vec3(0.02, 0.09, 0.14), smoothstep(-0.25, 0.35, refl.y));
      vec2 p = vec2(vW.x - axisX(vW.z), vW.y - axisY(vW.z));
      float half_ = 4.0;
      float lamps = strip(p, refl.xy, vec2(-half_ + 0.16, ${(FLOOR + 0.04).toFixed(2)}))
                  + strip(p, refl.xy, vec2( half_ - 0.16, ${(FLOOR + 0.04).toFixed(2)}));
      lamps *= 1.0 - smoothstep(0.0, 2.2, p.y);    // chỉ còn thấy ở phần kính thấp
      col = env * F * 1.4 + WARM * lamps * (0.008 + F * 0.3);
      a = F * 0.14 + lamps * (0.004 + F * 0.08);
      // gợn rất mờ trên acrylic, chỉ thấy khi nhìn xiên
      float wave = sin(along * 2.1 + sin(vUv.x * 9.0)) * sin(vUv.x * 17.0 - along * 0.6);
      a += max(wave, 0.0) * F * 0.05;
    } else {
      col = vec3(0.02, 0.08, 0.12) * F * 2.0;
    }

    // ánh đèn ấm hắt lên chân kính
    float wash = exp(-foot * 34.0);
    col += WARM * wash * 0.17;
    a += wash * 0.09;

    vec3 edge = vec3(0.5, 0.86, 0.92);
    col += edge * lip * 0.2;
    a += lip * 0.15 + seam * 0.34;
    col = mix(col, vec3(0.012, 0.028, 0.034), seam * 0.85);

    // vạch mực nước, chỉ gặp ở khúc nước nông
    float wl = 1.0 - smoothstep(0.008, 0.05, abs(vW.y - waterLine(vW.z) - sin(vW.z * 2.3 + uTime * 2.0) * 0.03));
    col += vec3(0.35, 0.78, 0.95) * wl * 0.16;
    a += wl * 0.16;

    a = clamp(a * near * uOpacity, 0.0, 0.9);
    col *= near * uOpacity;
    // màu đã nhân sẵn độ trong; uLinear = 0 khi vẽ thẳng ra màn hình
    vec3 outc = mix(pow(max(col, 0.0), vec3(1.0 / 2.2)), col, uLinear);
    gl_FragColor = vec4(outc, a);
  }`;

// bản đồ lệch hình cho khúc xạ nhẹ (chỉ mức Cao)
const offsetFrag = /* glsl */`
  varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  void main() {
    float along = vUv.y;
    ${JOINT_GLSL}
    float joint = (1.0 - smoothstep(0.02, 0.14, jd)) * sign(sin(along * 40.0));
    float w1 = sin(along * 1.7 + vUv.x * 11.0) * 0.5 + sin(vUv.x * 23.0 - along * 0.9) * 0.5;
    float dist = length(vW - cameraPosition);
    float near = 1.0 - smoothstep(5.0, 22.0, dist);
    gl_FragColor = vec4(vec2(joint * 0.0035 + w1 * 0.0009, w1 * 0.0007) * near, 0.0, 1.0);
  }`;

export function createTunnel(uniforms) {
  const group = new THREE.Group();

  // ---------- kính ----------
  const glassGeo = sweep(65, (z, k) => {
    const a0 = floorAngle(z), a = a0 + (Math.PI - 2 * a0) * k;
    const r = radius(z, a);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const glassUniforms = { uTime: uniforms.uTime, uOpacity: { value: 1 }, uDetail: { value: 1 }, uLinear: { value: 1 } };
  const glass = new THREE.Mesh(glassGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: glassUniforms, vertexShader: GLASS_VERT, fragmentShader: glassFrag,
  }));
  glass.renderOrder = 5;
  group.add(glass);

  const offsetScene = new THREE.Scene();
  offsetScene.add(new THREE.Mesh(glassGeo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, vertexShader: GLASS_VERT, fragmentShader: offsetFrag,
  })));

  // ---------- sàn đá ----------
  const fade = [];   // vật liệu mờ đi khi xem gần một loài
  const solid = (mat) => { mat.transparent = true; mat.side = THREE.DoubleSide; fade.push(mat); return mat; };
  const maps = stoneMaps();
  const floorMat = solid(new THREE.MeshStandardMaterial({ ...maps, color: 0xe4e6ea, metalness: 0.05, roughness: 0.92, normalScale: new THREE.Vector2(0.8, 0.8) }));
  floorMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEdge; varying float vEdge; varying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvEdge = aEdge; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vEdge; varying vec3 vW; uniform float uTime; uniform float uCausticTime; uniform float uLight;
        uniform sampler2D uReflMap; uniform mat4 uReflMat; uniform float uReflAmt;
        ${SUN_GLSL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // ánh hắt nướng sẵn: sáng ấm sát tường, loang dần ra giữa
          float e = max(vEdge - 0.2, 0.0);
          float spill = exp(-e * 2.6) * 0.9 + exp(-e * 0.85) * 0.2;
          totalEmissiveRadiance += vec3(1.0, 0.44, 0.15) * spill * (0.13 + diffuseColor.rgb * 3.2);
          vec2 q = sunUV(vW, uCausticTime);
          float cc = caustic(q * 0.19, uCausticTime * 0.42) * 0.7 + caustic(q * 0.52 + 3.7, uCausticTime * 0.6 + 5.0) * 0.9;
          totalEmissiveRadiance += vec3(0.55, 0.95, 1.0) * cc * (0.4 + beam(q * 0.55, uCausticTime)) * (0.12 + diffuseColor.rgb * 1.5) * 1.5 * uLight * uLight;
          // phản chiếu thật: ảnh vẽ từ máy quay ảo dưới sàn, nhòe dần theo khoảng cách
          if (uReflAmt > 0.002) {
            vec4 rc = uReflMat * vec4(vW, 1.0);
            vec2 ruv = rc.xy / rc.w + (normal - nonPerturbedNormal).xy * 0.05;
            float dist = length(vW - cameraPosition);
            float lod = 1.6 + dist * 0.06;
            vec3 rf = textureLod(uReflMap, ruv, lod).rgb;
            float cosv = clamp(normalize(cameraPosition - vW).y, 0.0, 1.0);
            float F = 0.05 + 0.95 * pow(1.0 - cosv, 4.0);
            float inside = smoothstep(0.0, 0.1, ruv.x) * smoothstep(1.0, 0.9, ruv.x) * smoothstep(0.0, 0.1, ruv.y) * smoothstep(1.0, 0.9, ruv.y);
            totalEmissiveRadiance += min(rf, vec3(6.0)) * (F * 0.8 + 0.035) * inside * uReflAmt;
          }
        }`);
  };
  floorMat.customProgramCacheKey = () => 'v13floor';
  const FN = 17;
  const floorGeo = sweep(FN, (z, k) => [(k * 2 - 1) * floorHalf(z), FLOOR], (z, k, x) => [x / 2.4, (Z_NEAR - z) / 2.4]);
  const edge = [];
  for (let i = 0; i <= STEPS; i++) {
    const h = floorHalf(Z0 - LENGTH * (i / STEPS));
    for (let j = 0; j < FN; j++) edge.push(h - Math.abs((j / (FN - 1)) * 2 - 1) * h);
  }
  floorGeo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  group.add(floorMesh);

  // ---------- gờ che đèn, dải đèn, máng chân kính ----------
  const bronze = solid(new THREE.MeshStandardMaterial({ color: 0xa97a58, metalness: 0.5, roughness: 0.35, emissive: 0x4a2a16 }));
  const steel = solid(new THREE.MeshStandardMaterial({ color: 0x8b8f93, metalness: 0.85, roughness: 0.3 }));
  const ledBase = new THREE.Color(1.0, 0.48, 0.17).multiplyScalar(1.8);
  const led = solid(new THREE.MeshBasicMaterial({ color: ledBase.clone(), toneMapped: true }));
  for (const side of [-1, 1]) {
    // [cách mép sàn, cao so với sàn]
    const bar = (pts, mat) => group.add(new THREE.Mesh(sweep(pts.length, (z, k, j) => [side * (floorHalf(z) - pts[j][0]), FLOOR + pts[j][1]]), mat));
    bar([[0.19, 0.0], [0.19, 0.03], [0.14, 0.03], [0.14, 0.006]], bronze);
    bar([[0.135, 0.007], [0.075, 0.012]], led);
    bar([[0.07, 0.014], [0.055, 0.075]], led);     // mặt đứng: thấy được vệt sáng ấm
    bar([[0.055, 0.078], [-0.02, 0.095]], steel);
  }

  // ---------- tay vịn ----------
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  for (const side of [-1, 1]) {
    const at = (z, y) => new THREE.Vector3(axisX(z) + side * (floorHalf(z) - 0.5), axisY(z) + FLOOR + y, z);
    const pts = [];
    for (let z = Z0; z >= Z1; z -= 2) pts.push(at(z, 0.95));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), STEPS, 0.028, 8), steel));
    const count = Math.floor(LENGTH / 3);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 8), steel, count);
    for (let i = 0; i < count; i++) posts.setMatrixAt(i, m.compose(p.copy(at(Z0 - 1 - i * 3, 0.475)), q, one));
    group.add(posts);
  }

  // ---------- khung cổng ở hai đầu đoạn mở rộng ----------
  const ribs = [Z_NEAR - 0.12, Z_NEAR - 4.5, Z_NEAR - 8.9, Z_NEAR - 13.3, Z_NEAR - 17.7, Z_FAR + 0.12];
  for (const z of ribs) {
    const pts = [];
    const a0 = floorAngle(z);
    for (let i = 0; i <= 48; i++) {
      const a = a0 + (Math.PI - 2 * a0) * (i / 48);
      const r = radius(z, a) - 0.02;
      pts.push(new THREE.Vector3(axisX(z) + Math.cos(a) * r, axisY(z) + Math.sin(a) * r, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, z === ribs[0] || z === ribs[5] ? 0.08 : 0.05, 10), bronze));
    if (z !== ribs[0] && z !== ribs[5]) continue;
    const inner = pts.map((v) => new THREE.Vector3(v.x, v.y, v.z + (z > (Z_NEAR + Z_FAR) / 2 ? -0.125 : 0.125)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(inner), 96, 0.014, 6), led));
  }

  group.children.forEach((o) => { o.matrixAutoUpdate = false; });

  return {
    group, offsetScene, glassUniforms, floor: floorMesh,
    // ban đêm đèn dọc vòm sáng rực lên, đồng bọc cũng ánh lên màu ấm
    setNight(n) {
      led.color.copy(ledBase).multiplyScalar(1 + n * 2.4);
      bronze.emissive.setHex(0x4a2a16).multiplyScalar(1 + n * 1.6);
    },
    setFade(keep) {
      glassUniforms.uOpacity.value = keep;
      for (const mat of fade) { mat.opacity = keep; mat.depthWrite = keep > 0.9; }
    },
  };
}
