// Cảnh nền: đường hầm kính, đáy biển, san hô, mặt nước, tia nắng, hạt trôi và bọt khí.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { R, LEN, FLOOR, axisX, axisY, seabedY, surfaceY, mangroveK, rng, CAUSTIC_GLSL } from './shared.js';
import { drape, loadImage } from './textures.js';
import { createDome, createRays } from './water.js';

const Z0 = 14;
const Z1 = -LEN - 22;

const SURFACE_GLSL = /* glsl */`
float tunnelX(float z) { return 4.2 * sin(z * 0.03); }
float tunnelY(float z) { return 1.4 * sin(z * 0.022) + z * 0.014; }
float waterLine(float z) { return tunnelY(z) + 3.0 + (1.0 - smoothstep(-76.0, -54.0, z)) * 14.0; }
bool inTunnel(vec3 p) { return length(vec2(p.x - tunnelX(p.z), p.y - tunnelY(p.z))) < ${R.toFixed(2)}; }`;

export function createWorld(scene, { lite = false } = {}) {
  const uTime = { value: 0 };
  const uCaustic = { value: 1 };
  const uLinear = { value: 0 };   // 1 khi đồ họa mới vẽ qua hậu kỳ
  const tunnelMats = [];
  const rand = rng(7);

  const track = (mat, base = 1) => {
    mat.transparent = true;
    mat.userData.base = base;
    mat.opacity = base;
    tunnelMats.push(mat);
    return mat;
  };

  // ---------- đường hầm ----------
  const a0 = Math.asin(FLOOR / R);
  const a1 = Math.PI - a0;

  function sweep(profile, steps, uvScaleZ = 1) {
    const pos = [], uv = [], idx = [];
    const n = profile.length;
    for (let i = 0; i <= steps; i++) {
      const z = Z0 + (Z1 - Z0) * (i / steps);
      profile.forEach(([x, y], j) => {
        pos.push(axisX(z) + x, axisY(z) + y, z);
        uv.push(j / (n - 1), z * uvScaleZ);
      });
    }
    for (let i = 0; i < steps; i++) {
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

  const arc = [];
  for (let i = 0; i <= 40; i++) {
    const a = a0 + (a1 - a0) * (i / 40);
    arc.push([Math.cos(a) * R, Math.sin(a) * R]);
  }

  const glassUniforms = { uTime, uOpacity: { value: 1 } };
  const glass = new THREE.Mesh(
    sweep(arc, 520, 0.1),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: glassUniforms,
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vView; varying vec3 vW;
        void main() {
          vUv = uv;
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vView = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uOpacity; uniform float uTime;
        varying vec2 vUv; varying vec3 vN; varying vec3 vView; varying vec3 vW;
        ${SURFACE_GLSL}
        void main() {
          float f = pow(max(1.0 - abs(dot(normalize(vN), normalize(vView))), 0.0), 3.0);
          float streak = smoothstep(0.985, 1.0, sin(vUv.x * 21.0 + sin(vUv.y * 3.0)));
          float dist = length(vView);
          float fade = 1.0 - smoothstep(18.0, 55.0, dist);
          float alpha = (0.003 + f * 0.085 + streak * 0.022) * fade * uOpacity;
          float edge = abs(vW.y - waterLine(vW.z) - sin(vW.z * 2.3 + uTime * 2.0) * 0.03);
          alpha += (1.0 - smoothstep(0.015, 0.09, edge)) * 0.55 * fade * uOpacity;
          gl_FragColor = vec4(vec3(0.62, 0.9, 1.0), alpha);
        }`,
    })
  );
  glass.renderOrder = 5;
  scene.add(glass);

  // gọng vòm
  const ribMat = track(new THREE.MeshStandardMaterial({ color: 0x18313f, metalness: 0.7, roughness: 0.4, emissive: 0x04121a }));
  const ribGeo = new THREE.TorusGeometry(R + 0.03, 0.065, 8, 56, a1 - a0);
  ribGeo.rotateZ(a0);
  const ribCount = Math.floor((Z0 - Z1) / 8);
  const ribs = new THREE.InstancedMesh(ribGeo, ribMat, ribCount);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), e = new THREE.Euler();
  for (let i = 0; i < ribCount; i++) {
    const z = Z0 - 6 - i * 8;
    ribs.setMatrixAt(i, m.compose(p.set(axisX(z), axisY(z), z), q.identity(), s));
  }
  scene.add(ribs);

  // sàn và đèn chân tường
  const half = Math.cos(a0) * R;
  // sàn lát tấm, có vân nắng hắt xuống
  const tile = (() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#c9dbe4'; x.fillRect(0, 0, 512, 128);
    x.fillStyle = '#7e98a8'; x.fillRect(0, 0, 512, 5);
    for (let i = 0; i <= 4; i++) x.fillRect(i * 128 - 2, 0, 4, 128);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  })();
  const firstDeck = scene.children.length;
  const floorMat = track(new THREE.MeshStandardMaterial({ color: 0x2b4a5c, map: tile, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide }));
  floorMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.uniforms.uCaustic = uCaustic;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld; uniform float uTime; uniform float uCaustic;\n${CAUSTIC_GLSL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.45, 0.85, 0.95) * caustic(vWorld.xz * 0.15, uTime * 0.4) * 0.17 * uCaustic;`);
  };
  scene.add(new THREE.Mesh(sweep([[-half, FLOOR], [-half * 0.5, FLOOR], [0, FLOOR], [half * 0.5, FLOOR], [half, FLOOR]], 420, 0.45), floorMat));
  const lampMat = track(new THREE.MeshBasicMaterial({ color: 0x59d8ff, side: THREE.DoubleSide }), 0.85);
  for (const x of [-half + 0.18, half - 0.18]) {
    scene.add(new THREE.Mesh(sweep([[x - 0.035, FLOOR + 0.02], [x + 0.035, FLOOR + 0.02]], 420), lampMat));
  }
  // tay vịn
  const railMat = track(new THREE.MeshStandardMaterial({ color: 0x9fc4d4, metalness: 0.9, roughness: 0.25 }));
  for (const side of [-1, 1]) {
    const pts = [];
    for (let z = Z0; z >= Z1; z -= 4) pts.push(new THREE.Vector3(axisX(z) + side * (half - 0.45), axisY(z) + FLOOR + 0.95, z));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 300, 0.035, 6), railMat));
    const postCount = Math.floor((Z0 - Z1) / 4);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), railMat, postCount);
    for (let i = 0; i < postCount; i++) {
      const z = Z0 - 2 - i * 4;
      posts.setMatrixAt(i, m.compose(p.set(axisX(z) + side * (half - 0.45), axisY(z) + FLOOR + 0.47, z), q.identity(), s));
    }
    scene.add(posts);
  }

  const deck = scene.children.slice(firstDeck);   // sàn, đèn, tay vịn, cột

  // ---------- đáy biển có vân nắng ----------
  let bedMesh = null;
  function withCaustics(mat, strength) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.uniforms.uCaustic = uCaustic;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          vWorld = (modelMatrix * wp).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWorld; uniform float uTime; uniform float uCaustic;\n${CAUSTIC_GLSL}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(0.78, 0.97, 1.0) * caustic(vWorld.xz * 0.14 + vWorld.y * 0.03, uTime * 0.45) * ${strength.toFixed(2)} * uCaustic * uCaustic;`);
    };
    mat.customProgramCacheKey = () => 'caustic' + strength;
    return mat;
  }

  {
    const w = 180, l = Z0 - Z1 + 40;
    const g = new THREE.PlaneGeometry(w, l, 130, 420);
    g.rotateX(-Math.PI / 2);
    const a = g.attributes.position;
    const colors = new Float32Array(a.count * 3), muddy = new Float32Array(a.count);
    const c = new THREE.Color();
    for (let i = 0; i < a.count; i++) {
      const z = a.getZ(i) + (Z0 + Z1) / 2;
      const x = a.getX(i) + axisX(z);
      a.setXYZ(i, x, seabedY(x, z), z);
      const mud = mangroveK(z);
      muddy[i] = mud;
      c.setHSL(0.11 + rand() * 0.02 - mud * 0.02, 0.22 + mud * 0.14, 0.34 + rand() * 0.08 - mud * 0.15);
      c.toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('aBlend', new THREE.BufferAttribute(muddy, 1));
    g.computeVertexNormals();
    const bed = withCaustics(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.9);
    bedMesh = new THREE.Mesh(g, drape(bed, 'cat-day', { size: 6, punch: 1.8, blend: 'bun', blendSize: 5, blendPunch: 1.1 }));
    scene.add(bedMesh);
  }

  // ---------- san hô, đá, cỏ biển ----------
  function branchCoral(seed) {
    const r = rng(seed), parts = [];
    const up = new THREE.Vector3(0, 1, 0);
    const grow = (from, dir, len, rad, depth) => {
      const to = from.clone().addScaledVector(dir, len);
      const g = new THREE.CylinderGeometry(rad * 0.65, rad, len, 5, 1, true);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
      g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      parts.push(g);
      if (depth <= 0) {
        const tip = new THREE.SphereGeometry(rad * 0.75, 5, 4);
        tip.translate(to.x, to.y, to.z);
        parts.push(tip);
        return;
      }
      const kids = 2 + (r() > 0.6 ? 1 : 0);
      for (let k = 0; k < kids; k++) {
        const d = dir.clone().add(new THREE.Vector3(r() - 0.5, r() * 0.35, r() - 0.5).multiplyScalar(1.5)).normalize();
        grow(to, d, len * (0.72 + r() * 0.15), rad * 0.68, depth - 1);
      }
    };
    grow(new THREE.Vector3(), up.clone(), 0.55, 0.13, 3);
    return mergeGeometries(parts);
  }

  function lump(radius, detail, amp, freq, squash) {
    const g = new THREE.IcosahedronGeometry(radius, detail);
    const a = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i);
      const n = Math.sin(v.x * freq + Math.sin(v.y * freq * 1.3)) * Math.cos(v.z * freq + v.y * 2.0);
      v.multiplyScalar(1 + n * amp);
      v.y *= squash;
      a.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }

  function tubes() {
    const parts = [], r = rng(31);
    for (let i = 0; i < 6; i++) {
      const h = 0.5 + r() * 0.9;
      const g = new THREE.CylinderGeometry(0.15, 0.1, h, 10, 1, true);
      g.translate(0, h / 2, 0);
      g.rotateZ((r() - 0.5) * 0.6);
      g.rotateX((r() - 0.5) * 0.6);
      g.translate((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6);
      parts.push(g);
    }
    return mergeGeometries(parts);
  }

  // mật độ theo nơi sống: [rừng ngập mặn, ven bờ, rạn san hô, biển khơi, biển sâu]
  const zoneOf = (z) => (z > -70 ? 0 : z > -136 ? 1 : z > -222 ? 2 : z > -274 ? 3 : 4);
  const CORAL = [0, 0.1, 1, 0.06, 0.04];
  const ROCK = [0.04, 0.35, 1, 0.3, 0.55];
  const GRASS = [0.1, 1, 0.18, 0.03, 0];

  const scattered = [];
  // chia theo từng khúc 40 đơn vị: khúc ngoài tầm nhìn (đã chìm trong sương nước) thì khỏi vẽ
  const CHUNK = 40, chunks = new Map();
  const chunk = (k) => {
    let g = chunks.get(k);
    if (!g) {
      g = new THREE.Group();
      g.userData.z = (k + 0.5) * CHUNK;
      scene.add(g);
      chunks.set(k, g);
    }
    return g;
  };
  function split(mesh, geo, mat) {
    const at = new THREE.Matrix4(), c = new THREE.Color(), byZ = new Map();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, at);
      const k = Math.floor(at.elements[14] / CHUNK);
      if (!byZ.has(k)) byZ.set(k, []);
      byZ.get(k).push(i);
    }
    return [...byZ].map(([k, list]) => {
      const part = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((i, n) => {
        mesh.getMatrixAt(i, at); part.setMatrixAt(n, at);
        mesh.getColorAt(i, c); part.setColorAt(n, c);
      });
      part.computeBoundingSphere();
      chunk(k).add(part);
      scattered.push(part);
      return part;
    });
  }
  function scatter(geo, mat, count, colors, { scale = [0.7, 1.7], near = 5.6, spread = 17, sink = 0.1, density = CORAL } = {}) {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const c = new THREE.Color();
    let i = 0, guard = 0;
    while (i < count && guard++ < count * 30) {
      const z = Z0 - rand() * (Z0 - Z1);
      if (rand() > density[zoneOf(z)]) continue;
      const side = rand() > 0.5 ? 1 : -1;
      const x = axisX(z) + side * (near + Math.pow(rand(), 1.4) * spread);
      const k = scale[0] + rand() * (scale[1] - scale[0]);
      q.setFromEuler(e.set((rand() - 0.5) * 0.25, rand() * 6.28, (rand() - 0.5) * 0.25));
      mesh.setMatrixAt(i, m.compose(p.set(x, seabedY(x, z) - sink, z), q, s.set(k, k, k)));
      mesh.setColorAt(i, c.set(colors[Math.floor(rand() * colors.length)]));
      i++;
    }
    mesh.count = i;
    s.set(1, 1, 1);
    return split(mesh, geo, mat);
  }

  const coralMat = (name, skin) => drape(withCaustics(new THREE.MeshLambertMaterial({ emissive: 0x120a10, side: THREE.DoubleSide }), 0.28), name, skin);
  const n = lite ? 0.62 : 1.15;
  const polyp = { size: 1.2, punch: 1.5 };
  scatter(branchCoral(3), coralMat('san-ho-canh', polyp), Math.round(150 * n), [0xff6f61, 0xff9f68, 0xe0527a, 0xf2c14e], { scale: [0.8, 2.0] });
  scatter(branchCoral(11), coralMat('san-ho-canh', polyp), Math.round(120 * n), [0x9b6bd3, 0x4fb6c9, 0xd96fb4, 0xf0e3b0], { scale: [0.6, 1.6] });
  scatter(lump(0.7, 8, 0.07, 11, 0.7), coralMat('san-ho-nao', { size: 1.8, punch: 1.7 }), Math.round(90 * n), [0xa8b05a, 0xc99a5b, 0x7fa37a, 0xb5677c]);
  scatter(tubes(), coralMat('bot-bien', { size: 1.2, punch: 1.5 }), Math.round(90 * n), [0xf26ca7, 0xffc857, 0x7ad3c0, 0x8e7dff], { scale: [0.6, 1.5] });
  scatter(lump(1.2, 3, 0.28, 3.1, 0.62), drape(withCaustics(new THREE.MeshLambertMaterial({ flatShading: true }), 0.4), 'da-ran', { size: 2.8, own: 0.6, gain: 0.7, reef: true }), Math.round(170 * n), [0x46545a, 0x5a5f5c, 0x3d4a55], { scale: [0.5, 2.4], near: 6.4, spread: 24, sink: 0.35, density: ROCK });

  // quạt biển: hai tấm ảnh trong suốt cắt chéo nhau, đứng xen giữa san hô
  {
    const card = (w, h, yaw) => {
      const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
      g.rotateY(yaw);
      return g;
    };
    const mat = withCaustics(new THREE.MeshLambertMaterial({
      side: THREE.DoubleSide, alphaTest: 0.45, alphaToCoverage: true, emissive: 0x4a4a4a,
    }), 0.2);
    const fans = scatter(mergeGeometries([card(1, 1, 0), card(0.8, 0.8, 1.15)]), mat, Math.round(95 * n),
      [0xffffff, 0xffb8c8, 0xffe08a, 0xff9a8a], { scale: [1.3, 2.6], sink: 0.05 });
    for (const f of fans) f.visible = false;
    loadImage('quat-bien', (tex) => {
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      mat.map = mat.emissiveMap = tex;
      mat.needsUpdate = true;
      for (const f of fans) f.visible = true;
    });
  }

  // cỏ biển đung đưa
  {
    const blade = new THREE.PlaneGeometry(0.11, 1.7, 1, 8);
    blade.translate(0, 0.85, 0);
    const parts = [], r = rng(99);
    for (let i = 0; i < 9; i++) {
      const g = blade.clone();
      g.scale(1, 0.55 + r() * 0.7, 1);
      g.rotateY(r() * 6.28);
      g.translate((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8);
      parts.push(g);
    }
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0x04170c });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
          transformed.x += sin(uTime * 1.3 + ph + position.y * 1.7) * position.y * position.y * 0.12;`);
    };
    const grass = scatter(mergeGeometries(parts), mat, Math.round(420 * n), [0xffffff, 0xeaffd8, 0xd2f0c4], { near: 5.0, spread: 17, density: GRASS });
    // ảnh bụi cỏ tải xong thì thay những lá phẳng bằng ba tấm ảnh xếp toả ra
    loadImage('co-bien', (tex) => {
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const H = 1.4, W = H * 0.6562, cards = [];
      for (let i = 0; i < 3; i++) {
        const g = new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0);
        g.rotateY(i * Math.PI / 3 + 0.3);
        cards.push(g);
      }
      const skin = new THREE.MeshLambertMaterial({
        map: tex, emissiveMap: tex, emissive: 0x3c3c3c, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true,
      });
      skin.onBeforeCompile = mat.onBeforeCompile;
      const tufts = mergeGeometries(cards);
      for (const part of grass) {
        part.geometry = tufts;
        part.material = skin;
        part.computeBoundingSphere();
      }
    });
  }

  // ---------- mặt nước phía trên ----------
  const surfUniforms = { uTime, uLinear, uOpacity: { value: 1 }, uForest: { value: 1 } };
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: surfUniforms,
      vertexShader: /* glsl */`
        varying vec3 vW;
        void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uOpacity; uniform float uForest; uniform float uLinear; varying vec3 vW;
        ${CAUSTIC_GLSL}
        ${SURFACE_GLSL}
        void main() {
          if (inTunnel(vW)) discard;
          float c = caustic(vW.xz * 0.045, uTime * 0.35);
          float d = length(vW.xz - cameraPosition.xz);
          float sunPatch = 1.0 - smoothstep(0.0, 24.0, length(vW.xz - cameraPosition.xz - vec2(4.0, -15.0)));
          float a = (c * (0.68 + sunPatch * 0.5) + 0.04 + uForest * 0.07 + sunPatch * sunPatch * 0.3) * (1.0 - smoothstep(16.0, 84.0, d)) * uOpacity;
          vec3 col = mix(vec3(0.55, 0.92, 1.0), vec3(0.92, 1.0, 0.97), sunPatch);
          gl_FragColor = vec4(mix(col, pow(col, vec3(2.2)), uLinear), a);
        }`,
    })
  );
  surface.rotation.x = Math.PI / 2;
  scene.add(surface);

  const skyUniforms = { uForest: { value: 1 }, uNight: { value: 0 }, uLinear };
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 340),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: skyUniforms,
      vertexShader: /* glsl */`
        varying vec3 vW;
        void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`
        uniform float uForest; uniform float uNight; uniform float uLinear; varying vec3 vW;
        void main() {
          float d = length(vW.xz - cameraPosition.xz);
          vec2 q = vW.xz * 0.11;
          float n = sin(q.x + sin(q.y * 0.7) * 1.8) * sin(q.y * 0.8 + sin(q.x * 1.3)) + 0.5 * sin(q.x * 2.3 + q.y * 1.7) * sin(q.y * 2.9 - q.x);
          vec3 col = mix(vec3(0.5, 0.74, 0.9), vec3(0.95, 0.98, 0.97), smoothstep(-0.1, 0.95, n));
          col = mix(col, vec3(0.8, 0.92, 0.86), smoothstep(10.0, 90.0, d));
          // đêm: trời xanh đen, mây hắt ánh trăng, và sao rải đều
          vec3 night = mix(vec3(0.008, 0.016, 0.05), vec3(0.06, 0.09, 0.19), smoothstep(-0.1, 0.95, n) * 0.8);
          vec2 g = vW.xz * 0.5; vec2 id = floor(g);
          float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
          float star = step(0.975, h) * smoothstep(0.34, 0.0, length(fract(g) - 0.5));
          night += vec3(0.85, 0.9, 1.0) * star * (1.0 - smoothstep(0.35, 0.75, n)) * 1.4;
          col = mix(col, night, uNight);
          gl_FragColor = vec4(mix(col, pow(col, vec3(2.2)), uLinear), uForest * (1.0 - smoothstep(80.0, 165.0, d)) * 0.88);
        }`,
    })
  );
  sky.rotation.x = Math.PI / 2;
  sky.renderOrder = -2;
  scene.add(sky);

  const pond = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime, uLinear },
      vertexShader: /* glsl */`
        varying vec3 vW;
        void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uLinear; varying vec3 vW;
        ${CAUSTIC_GLSL}
        ${SURFACE_GLSL}
        void main() {
          if (inTunnel(vW)) discard;
          float c = caustic(vW.xz * 0.09, uTime * 0.3);
          float d = length(vW.xz - cameraPosition.xz);
          vec3 col = mix(vec3(0.12, 0.36, 0.30), vec3(0.72, 0.88, 0.82), c * 0.6 + smoothstep(8.0, 60.0, d) * 0.8);
          gl_FragColor = vec4(mix(col, pow(col, vec3(2.2)), uLinear), 0.74);
        }`,
    })
  );
  pond.rotation.x = -Math.PI / 2;
  scene.add(pond);

  // ---------- tia nắng và nền nước ----------
  const updateRays = createRays(scene, { lite });
  const updateDome = createDome(scene);

  // ---------- hạt trôi và bọt khí ----------
  const dotTex = (ring) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    if (ring) {
      x.strokeStyle = 'rgba(220,250,255,.95)'; x.lineWidth = 4;
      x.beginPath(); x.arc(32, 32, 25, 0, 6.29); x.stroke();
      x.fillStyle = 'rgba(255,255,255,.9)';
      x.beginPath(); x.arc(23, 22, 6, 0, 6.29); x.fill();
    } else {
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(c);
  };

  function cloud(count, size, ring, opacity) {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const side = rand() > 0.5 ? 1 : -1;
      arr[i * 3] = side * (R + 0.4 + rand() * 16);
      arr[i * 3 + 1] = rand() * 18 - 5;
      arr[i * 3 + 2] = rand() * 60;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size, map: dotTex(ring), transparent: true, opacity, depthWrite: false, color: 0xbfeaff }));
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }
  const snow = cloud(lite ? 300 : 650, 0.055, false, 0.38);
  const bubbles = cloud(lite ? 80 : 180, 0.16, true, 0.5);

  function wrapAround(pts, camZ, dt, rise, sway, limit) {
    const a = pts.geometry.attributes.position;
    const arr = a.array;
    for (let i = 0; i < a.count; i++) {
      let z = arr[i * 3 + 2];
      if (z > camZ + 10) z -= 60;
      if (z < camZ - 50) z += 60;
      arr[i * 3 + 2] = z;
      arr[i * 3 + 1] += rise * dt * (0.6 + (i % 7) * 0.12);
      arr[i * 3] += Math.sin(uTime.value * 1.4 + i) * sway * dt;
      if (arr[i * 3 + 1] > limit) arr[i * 3 + 1] = -5 + (i % 11) * 0.3;
    }
    a.needsUpdate = true;
  }

  return {
    uTime,
    // cho đồ họa mới (js/gfx) thay từng phần
    parts: {
      old: [glass, bedMesh, ribs, ...deck],   // ống kính, đáy, gọng, sàn, đèn, tay vịn
      scattered,                              // san hô, đá, cỏ rải theo khúc
      ambient: [snow, bubbles],
      surface, sky, rays: updateRays.meshes, uLinear,
    },
    setNight(n) { skyUniforms.uNight.value = n; },
    update(dt, t, camPos, light, focusMix) {
      uTime.value = t;
      uCaustic.value = light;
      for (const g of chunks.values()) g.visible = Math.abs(g.userData.z - camPos.z) < 125;
      const level = surfaceY(camPos.z), forest = mangroveK(camPos.z);
      surface.position.set(camPos.x, level, camPos.z);
      surfUniforms.uOpacity.value = light;
      surfUniforms.uForest.value = forest;
      sky.position.set(camPos.x, level + 19, camPos.z);
      sky.visible = forest > 0.01;
      skyUniforms.uForest.value = forest;
      pond.position.set(camPos.x, level - 0.02, camPos.z);
      pond.visible = camPos.y > level;
      updateRays(t, camPos, light);
      updateDome(camPos);
      const limit = Math.min(14, level - 0.2);
      wrapAround(snow, camPos.z, dt, 0.04, 0.08, limit);
      wrapAround(bubbles, camPos.z, dt, 0.9, 0.22, limit);
      const keep = 1 - focusMix * 0.93;
      glassUniforms.uOpacity.value = keep;
      for (const mat of tunnelMats) {
        mat.opacity = mat.userData.base * keep;
        mat.depthWrite = mat.opacity > 0.9;
      }
    },
  };
}
