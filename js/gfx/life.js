// Đàn cá bơi theo luật boids, cá mập voi lướt qua đỉnh đầu, và bóng đổ của loài lớn.
import * as THREE from 'three';
import { fishKit, swimMaterial, makeManta, makeTurtle, SKIN_SPECS } from '../creatures.js';
import { rng } from '../shared.js';
import { axisX, axisY, R, SUN } from './common.js';
import { ground } from './ocean.js';

const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

function school(group, kit, { count, side, tint, size, seed, obstacles, centre }) {
  const rand = rng(seed);
  const mat = swimMaterial(kit);
  mat.color.set(tint);
  const geo = kit.geo.clone();
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) phase[i] = rand() * 6.28;
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  group.add(mesh);

  const home = (t, out) => {
    const z = centre.z + Math.sin(t * 0.11 + seed) * 7.5;
    return out.set(axisX(z) + side * (8.2 + Math.sin(t * 0.17 + seed) * 2.2), axisY(z) + 1.4 + Math.sin(t * 0.13 + seed * 2) * 2.2, z);
  };
  const goal = new THREE.Vector3();
  home(0, goal);
  const fish = Array.from({ length: count }, () => ({
    p: goal.clone().add(new THREE.Vector3((rand() - 0.5) * 3, (rand() - 0.5) * 2, (rand() - 0.5) * 4)),
    v: new THREE.Vector3((rand() - 0.5), 0, (rand() - 0.5)).normalize(),
    k: size * (0.8 + rand() * 0.45), cruise: 0.9 + rand() * 0.55,
  }));
  const acc = new THREE.Vector3(), sep = new THREE.Vector3(), ali = new THREE.Vector3(), coh = new THREE.Vector3(), d = new THREE.Vector3();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();

  return {
    mesh, fish, full: count,
    update(dt, t) {
      home(t, goal);
      mat.userData.u.uPhase.value += dt * 10;
      const n = mesh.count;
      // người xem nhảy tới chỗ khác trong rạn thì cả đàn dời theo, không bơi đuổi cả chục mét
      const gap = goal.z - fish[0].p.z;
      if (Math.abs(gap) > 30) for (const f of fish) { f.p.z += gap; f.p.x += axisX(f.p.z) - axisX(f.p.z - gap); f.p.y += axisY(f.p.z) - axisY(f.p.z - gap); }
      const rocks = obstacles.filter((ob) => Math.abs(ob.c.z - goal.z) < 24);
      for (let i = 0; i < n; i++) {
        const f = fish[i];
        sep.set(0, 0, 0); ali.set(0, 0, 0); coh.set(0, 0, 0);
        let near = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const o = fish[j];
          const dx = f.p.x - o.p.x, dy = f.p.y - o.p.y, dz = f.p.z - o.p.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > 2.6) continue;
          near++;
          ali.add(o.v); coh.add(o.p);
          if (d2 < 0.36) { const w = (0.36 - d2) / (0.36 * Math.sqrt(d2) + 1e-4); sep.x += dx * w; sep.y += dy * w; sep.z += dz * w; }
        }
        acc.copy(sep).multiplyScalar(2.4);
        if (near) {
          acc.addScaledVector(ali.divideScalar(near).sub(f.v), 1.1);
          acc.addScaledVector(coh.divideScalar(near).sub(f.p), 0.5);
        }
        acc.addScaledVector(d.subVectors(goal, f.p), 0.16);
        // tránh kính: đẩy ra khỏi trục đường hầm
        const rx = f.p.x - axisX(f.p.z), ry = f.p.y - axisY(f.p.z), rr = Math.hypot(rx, ry);
        const glass = R + 2.1;
        if (rr < glass) { const w = (glass - rr) * 4.5 / (rr + 1e-4); acc.x += rx * w; acc.y += ry * w; }
        // tránh đá và đáy
        for (const ob of rocks) {
          d.subVectors(f.p, ob.c);
          const l = d.length();
          if (l < ob.r + 0.6) acc.addScaledVector(d, (ob.r + 0.6 - l) * 3.5 / (l + 1e-4));
        }
        const floor = ground(f.p.x, f.p.z) + 1.1;
        if (f.p.y < floor) acc.y += (floor - f.p.y) * 4;
        acc.y -= f.v.y * 0.6;                       // cá thích bơi ngang
        const a = acc.length();
        if (a > 3.2) acc.multiplyScalar(3.2 / a);   // tăng tốc có giới hạn
        f.v.addScaledVector(acc, dt);
        const sp = f.v.length();
        f.v.multiplyScalar(clamp(sp, f.cruise * 0.55, f.cruise * 1.8) / (sp + 1e-4));
      }
      for (let i = 0; i < n; i++) {
        const f = fish[i];
        f.p.addScaledVector(f.v, dt);
        const len = f.v.length() || 1;
        q.setFromEuler(e.set(0, Math.atan2(-f.v.z, f.v.x), Math.asin(clamp(f.v.y / len, -1, 1)), 'YZX'));
        mesh.setMatrixAt(i, m.compose(f.p, q, s.setScalar(f.k)));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// cá mập voi dựng bằng mã (chờ mô hình có khung xương thì thay)
const whaleSpec = {
  len: 9, segs: 56, radial: 26, edge: 0.07,
  top: [[0, 0.16], [0.04, 0.38], [0.12, 0.6], [0.28, 0.82], [0.45, 0.78], [0.65, 0.48], [0.82, 0.24], [1, 0.12]],
  bot: [[0, 0.1], [0.04, 0.26], [0.12, 0.42], [0.3, 0.68], [0.48, 0.64], [0.68, 0.36], [0.85, 0.17], [1, 0.1]],
  wid: [[0, 0.62], [0.05, 0.86], [0.14, 0.9], [0.32, 0.82], [0.52, 0.6], [0.72, 0.3], [0.88, 0.14], [1, 0.06]],
  wave: { amp: 0.05, k: 4.2 },
  eye: { t: 0.055, y: 0.02, r: 0.07, out: 1.0 },
  fins: [
    [[0.0, 0.74], [-0.75, 1.55, -1.45, 1.78], [-1.25, 1.05, -1.6, 0.62], [-0.6, 0.62]],
    [[-2.55, 0.3], [-2.95, 0.62], [-3.2, 0.25]],
    [[-4.3, 0.1], [-5.0, 0.8, -5.9, 2.0], [-5.35, 0.7, -5.2, 0.05], [-5.45, -0.55], [-5.0, -1.0, -4.75, -0.85], [-4.3, -0.12]],
  ],
  pectoral: { pts: [[2.0, -0.3], [1.1, -0.55, -0.15, -2.05], [0.45, -1.05, 0.75, -0.45]], flare: 1.12 },
  paint(x, P, spec) {
    x.fillStyle = '#33475a'; x.fillRect(0, 0, 512, 256);
    const g = x.createLinearGradient(0, P.Y(-0.05), 0, P.Y(-0.6));
    g.addColorStop(0, 'rgba(214,224,226,0)'); g.addColorStop(1, '#d6e0e2');
    x.fillStyle = g; x.fillRect(0, P.Y(-0.05), P.X(-2.2), 256 - P.Y(-0.05));
    // hàng đốm và vạch trắng đặc trưng
    const r = rng(64);
    x.fillStyle = 'rgba(224,236,240,.92)';
    for (let col = 0; col < 34; col++) {
      const px = 4.3 - col * 0.27;
      for (let row = 0; row < 9; row++) {
        const py = 0.82 - row * 0.13 + (r() - 0.5) * 0.05;
        if (py < -0.12) continue;
        x.beginPath();
        x.ellipse(P.X(px + (r() - 0.5) * 0.08), P.Y(py), (0.028 + r() * 0.022) * P.sx, (0.028 + r() * 0.018) * P.sy, 0, 0, 6.29);
        x.fill();
      }
      if (col % 3 === 0) { x.globalAlpha = 0.4; x.fillRect(P.X(px - 0.13), P.Y(0.86), 1.5, P.Y(-0.05) - P.Y(0.86)); x.globalAlpha = 1; }
    }
    x.strokeStyle = 'rgba(12,22,30,.7)'; x.lineWidth = 2;
    for (let k = 0; k < 5; k++) {
      x.beginPath();
      x.moveTo(P.X(2.7 - k * 0.17), P.Y(0.22)); x.quadraticCurveTo(P.X(2.6 - k * 0.17), P.Y(-0.05), P.X(2.72 - k * 0.17), P.Y(-0.32));
      x.stroke();
    }
  },
};

function makeWhale(group, centre) {
  const kit = fishKit(whaleSpec);
  const mat = swimMaterial(kit);
  mat.emissiveIntensity = 0.24;
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(kit.geo, mat));
  const eye = new THREE.MeshStandardMaterial({ color: 0x05080a, roughness: 0.1 });
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), eye);
    m.position.set(4.5 - 0.055 * 9, 0.02, side * 0.86);
    obj.add(m);
  }
  group.add(obj);
  const pos = new THREE.Vector3(), LOOP = 44;
  let offset = 11, now = 12;
  return {
    obj, pos, size: 7.5,
    // cho cá quay lại ngay trên đầu (phòng thử)
    call(at = 0.52) { offset = ((at * LOOP - now) % LOOP + LOOP) % LOOP; },
    update(dt, t) {
      // bơi ngược chiều người đi, ngang qua đỉnh đầu; xong một vòng thì quay lại từ xa
      now = t;
      const k = ((t + offset) % LOOP) / LOOP;
      const z = centre.z - 44 + k * 74;
      pos.set(axisX(z) + 3.4 * Math.sin(k * 5.2), axisY(z) + 8.1 + Math.sin(k * 7) * 0.6, z);
      const dx = 3.4 * 5.2 * Math.cos(k * 5.2) + 74 * 0.03 * 4.2 * Math.cos(z * 0.03), dz = 74;
      obj.position.copy(pos);
      obj.rotation.set(Math.sin(k * 9) * 0.05, Math.atan2(-dz, dx), 0, 'YZX');
      mat.userData.u.uPhase.value += dt * 2.0;
    },
  };
}

// khách ghé ngang: manta lượn trên vòm, vích lướt sát kính (dùng đúng mô hình của bảo tàng)
function visitor(group, model, { scale, loop, start, path, tick }) {
  const obj = new THREE.Group();
  model.scale.setScalar(scale);
  obj.add(model);
  group.add(obj);
  const pos = new THREE.Vector3(), next = new THREE.Vector3(), vel = new THREE.Vector3(1, 0, 0);
  let offset = start, now = 0;
  return {
    obj, pos, vel,
    call(at) { offset = ((at * loop - now) % loop + loop) % loop; },
    update(dt, t) {
      now = t;
      const k = ((t + offset) % loop) / loop;
      path(k, pos);
      path(k + 0.002, next);
      vel.subVectors(next, pos).normalize();
      obj.position.copy(pos);
      obj.rotation.set(0, Math.atan2(-vel.z, vel.x), Math.asin(clamp(vel.y, -1, 1)), 'YZX');
      tick(dt);
    },
  };
}

export function createLife(obstacles) {
  const group = new THREE.Group();
  const centre = { z: -148 };   // giữa đoạn rạn người xem đang đứng
  const sardine = fishKit(SKIN_SPECS['ca-trich']), tang = fishKit(SKIN_SPECS['duoi-gai']);
  const schools = [
    school(group, sardine, { count: 130, side: -1, tint: 0xdff4ff, size: 0.62, seed: 11, obstacles, centre }),
    school(group, sardine, { count: 90, side: 1, tint: 0xffe6a8, size: 0.55, seed: 47, obstacles, centre }),
    school(group, tang, { count: 16, side: 1, tint: 0xffffff, size: 0.5, seed: 83, obstacles, centre }),
  ];
  const whale = makeWhale(group, centre);
  const ray = makeManta();
  // nhìn từ dưới lên bụng manta gần như đen: cho màu da tự sáng thêm (bản manta của bảo tàng giữ nguyên)
  const skin = ray.g.children[0].material, base = skin.onBeforeCompile;
  skin.onBeforeCompile = (sh) => {
    base(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * 0.85 + vec3(0.06, 0.09, 0.1);');
  };
  skin.customProgramCacheKey = () => 'manta-v13';
  const manta = visitor(group, ray.g, {
    scale: 1.15, loop: 36, start: 27,
    path: (k, out) => {
      const z = centre.z - 36 + k * 62;
      return out.set(axisX(z) - 1.6 + Math.sin(k * 8) * 1.8, axisY(z) + 6.1 + Math.sin(k * 11) * 0.6, z);
    },
    tick: (dt) => { ray.u.uPhase.value += dt * 1.5; },
  });
  const sea = makeTurtle();
  const turtle = visitor(group, sea.g, {
    scale: 1.05, loop: 52, start: 22,
    path: (k, out) => {
      const z = centre.z + 24 - k * 50;
      return out.set(axisX(z) + 7.4 + Math.sin(k * 9) * 0.8, axisY(z) + 1.7 + Math.sin(k * 13) * 0.9, z);
    },
    tick: (dt) => sea.flap(dt),
  });

  // ---------- bóng gần đúng: chiếu theo hướng nắng xuống đáy ----------
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, '#fff'); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const blob = new THREE.CanvasTexture(c);
  const shade = () => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x010c14, alphaMap: blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    group.add(m);
    return m;
  };
  const whaleShade = shade(), mantaShade = shade();
  const others = [shade(), shade(), shade(), shade()];
  let big = [];

  function cast(mesh, p, w, d, yaw, strength) {
    // lần theo tia nắng từ con vật xuống tới đáy (hai lần lặp là đủ)
    let gx = p.x, gz = p.z, gy = ground(gx, gz);
    for (let i = 0; i < 2; i++) {
      const k = (p.y - gy) / SUN.y;
      gx = p.x - SUN.x * k; gz = p.z - SUN.z * k; gy = ground(gx, gz);
    }
    const height = p.y - gy;
    mesh.position.set(gx, gy + 0.28, gz);
    mesh.scale.set(w * (1 + height * 0.02), 1, d * (1 + height * 0.02));
    mesh.rotation.y = yaw;
    mesh.material.opacity = strength * clamp(1 - height / 24, 0.15, 1);
  }

  return {
    group, whale, manta, turtle, centre,
    watch(items) { big = items.slice(0, others.length); },
    update(dt, t, shadows) {
      for (const sc of schools) sc.update(dt, t);
      whale.update(dt, t);
      manta.update(dt, t);
      turtle.update(dt, t);
      whaleShade.visible = mantaShade.visible = shadows;
      others.forEach((m, i) => { m.visible = shadows && !!big[i]; });
      if (!shadows) return;
      cast(whaleShade, whale.pos, 10, 3.6, whale.obj.rotation.y, 0.6);
      cast(mantaShade, manta.pos, 3.4, 5.4, manta.obj.rotation.y, 0.55);
      big.forEach((it, i) => cast(others[i], it.pos, it.radius * 1.9, it.radius * 1.1, Math.atan2(-it.vel.z, it.vel.x), 0.45));
    },
    setQuality(level) {
      const k = level === 'low' ? 0.35 : level === 'medium' ? 0.65 : 1;
      for (const sc of schools) sc.mesh.count = Math.ceil(sc.full * k);
    },
  };
}
