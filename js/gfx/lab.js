// Đồ họa V1.3 cho cả đường hầm. Mặc định bật; ?old trở về đồ họa cũ.
// Thêm ?v13 thì hiện bảng thử: đổi Cũ/Mới cùng một góc máy, ba mức chất lượng, tự tham quan, đo khung hình.
import * as THREE from 'three';
import { mangroveK } from '../shared.js';
import { Z_NEAR, REEF_NEAR, REEF_FAR, axisX, smooth } from './common.js';
import { createTunnel } from './tunnel.js';
import { createOcean } from './ocean.js';
import { createLife } from './life.js';
import { createPost } from './post.js';
import { createUplights } from './uplights.js';
import { createReflection } from './reflect.js';
import { createDarkRocks } from './dark-rocks.js';

const LEVELS = ['low', 'medium', 'high'];
const NAMES = { low: 'Thấp', medium: 'Vừa', high: 'Cao' };

export function createLab({ scene, renderer, camera, world, creatures, state, enter, scrollForZ, calm, lite }) {
  const params = new URLSearchParams(location.search);
  const panel = params.has('v13');
  const reflection = createReflection(renderer, { scale: lite ? 0.3 : 0.42 });
  const uniforms = {
    uTime: world.uTime, uCausticTime: { value: 0 }, uPointScale: { value: 600 }, uLinear: { value: 1 }, uLight: { value: 1 },
    uReflMap: { value: reflection.texture }, uReflMat: { value: reflection.matrix }, uReflAmt: { value: 0 },
  };

  // chỗ có loài vật đứng ở đáy: đá và san hô mới phải chừa ra
  const keep = [];
  for (const g of Object.values(creatures.groups)) {
    for (const it of g.items) {
      if (it.pos.z < REEF_NEAR + 3 && it.pos.z > REEF_FAR - 3 && Math.abs(it.pos.x - axisX(it.pos.z)) < 10) keep.push(new THREE.Vector2(it.pos.x, it.pos.z));
    }
  }

  const tunnel = createTunnel(uniforms);
  const ocean = createOcean(uniforms, { keep, lite });
  const life = createLife(ocean.obstacles);
  life.watch([...creatures.groups.napoleon.items, ...creatures.groups.vich.items.slice(0, 2)]);
  const uplights = createUplights(uniforms);
  const darkRocks = createDarkRocks(uniforms, { creatures, lite });
  const root = new THREE.Group();
  root.add(tunnel.group, ocean.group, life.group, uplights.group, darkRocks.group);
  scene.add(root);
  const post = createPost(renderer);
  const P = world.parts;

  // đá, san hô, cỏ rải cũ nằm trong khu rạn thì ẩn (nhớ ma trận gốc để trả lại)
  const hidden = [];
  const m = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const mesh of P.scattered) {
    const list = [];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      if (m.elements[14] < REEF_NEAR && m.elements[14] > REEF_FAR) list.push([i, m.clone()]);
    }
    if (list.length) hidden.push({ mesh, list });
  }

  let mode = panel && params.has('old') ? 'old' : 'new';
  const asked = LEVELS.includes(params.get('q')) ? params.get('q') : null;
  let quality = asked ?? (lite ? 'medium' : 'high');
  let tour = false, velocity = 0, info = { calls: 0, triangles: 0 };

  function applyMode() {
    const on = mode === 'new';
    root.visible = on;
    for (const o of P.old) o.visible = !on;
    for (const { mesh, list } of hidden) {
      for (const [i, orig] of list) mesh.setMatrixAt(i, on ? zero : orig);
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (!on) {
      for (const o of P.ambient) o.visible = true;
      P.surface.visible = true;
    }
    applyQuality();
  }

  // tự giữ mượt: khung hình tụt lâu thì bớt độ nét, hết nét để bớt thì hạ một mức; dư sức lâu thì trả lại nét
  let sharp = 1, ceiling = 1, slow = 0, fast = 0, drops = 0;
  let since = performance.now(), born = since, frames = 0;
  function resolution() {
    const cap = quality === 'low' ? 1 : quality === 'medium' ? 1.25 : 1.5;
    const base = mode === 'new' ? Math.min(devicePixelRatio, cap) : Math.min(devicePixelRatio, lite ? 1.4 : 1.6);
    renderer.setPixelRatio(base * sharp);
    renderer.setSize(innerWidth, innerHeight, false);
  }
  function keepSmooth(fps) {
    // tab bị ẩn thì trình duyệt tự ghìm khung hình, đừng tính
    if (document.hidden || fps < 8 || performance.now() - born < 4000) { slow = fast = 0; return; }
    slow = fps < 45 ? slow + 1 : 0;
    fast = fps > 57 ? fast + 1 : 0;
    if (slow >= 3 && sharp > 0.64) {
      sharp = Math.max(0.64, sharp - 0.12);
      if (++drops >= 2) ceiling = sharp;   // tụt hai lần rồi thì không leo lại nữa
      slow = 0;
      resolution();
    } else if (slow >= 6 && !asked && quality !== 'low') {
      quality = LEVELS[LEVELS.indexOf(quality) - 1];
      applyQuality();
    } else if (fast >= 12 && sharp < ceiling) {
      sharp = Math.min(ceiling, sharp + 0.12);
      fast = 0;
      resolution();
    }
  }

  function applyQuality() {
    sharp = ceiling = 1;
    slow = fast = drops = 0;
    born = performance.now();
    resolution();
    ocean.setQuality(quality);
    life.setQuality(quality);
    tunnel.glassUniforms.uDetail.value = quality === 'low' ? 0 : 1;
    paint();
  }

  // ---------------- bảng thử (chỉ khi có ?v13) ----------------
  const box = document.createElement('div');
  box.id = 'v13';
  box.style.cssText = 'position:fixed;left:10px;top:64px;z-index:60;display:flex;flex-direction:column;gap:6px;font:12px Mulish,system-ui,sans-serif;color:#eaf8fb;pointer-events:auto';
  const row = () => { const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap'; box.append(r); return r; };
  const button = (parent, text, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.style.cssText = 'font:inherit;color:inherit;background:rgba(3,24,36,.72);border:1px solid rgba(190,235,245,.35);border-radius:999px;padding:6px 11px;cursor:pointer';
    b.addEventListener('click', fn);
    parent.append(b);
    return b;
  };
  const r1 = row(), r2 = row(), r3 = row();
  const bOld = button(r1, 'Đồ họa cũ', () => { mode = 'old'; applyMode(); });
  const bNew = button(r1, 'V1.3', () => { mode = 'new'; applyMode(); });
  const bQ = Object.fromEntries(LEVELS.map((q) => [q, button(r2, NAMES[q], () => { quality = q; applyQuality(); })]));
  button(r3, 'Đến đoạn thử', () => goTo(Z_NEAR + 2));
  button(r3, 'Gọi cá lớn', () => callBig(0.46));
  const bTour = button(r3, 'Tự tham quan', () => {
    tour = !tour;
    if (tour && !state.entered) goTo(4);
    paint();
  });
  const meter = document.createElement('div');
  meter.style.cssText = 'background:rgba(3,24,36,.62);border-radius:8px;padding:4px 9px;width:max-content;font-variant-numeric:tabular-nums';
  box.append(meter);
  if (panel) document.body.append(box);

  function paint() {
    const on = (b, yes) => { b.style.background = yes ? '#8fe3ef' : 'rgba(3,24,36,.72)'; b.style.color = yes ? '#04202c' : '#eaf8fb'; b.setAttribute('aria-pressed', String(yes)); };
    on(bOld, mode === 'old');
    on(bNew, mode === 'new');
    for (const q of LEVELS) on(bQ[q], q === quality);
    on(bTour, tour);
  }

  // đưa cá mập voi, manta và vích về ngay trước mặt
  function callBig(at = 0.5) {
    life.whale.call(at);
    life.manta.call(at + 0.02);
    life.turtle.call(0.46);
  }

  function goTo(z) {
    if (!state.entered) enter();
    window.scrollTo({ top: scrollForZ(z), behavior: 'instant' });
    state.targetZ = state.walkZ = z;
    state.yaw = state.pitch = 0;
    velocity = 0;
  }

  if (panel) {
    addEventListener('keydown', (e) => {
      if (e.key === 'g' || e.key === 'G') { mode = mode === 'new' ? 'old' : 'new'; applyMode(); }
    });
    for (const type of ['wheel', 'touchstart', 'pointerdown']) {
      addEventListener(type, (e) => { if (tour && !box.contains(e.target)) { tour = false; paint(); } }, { passive: true });
    }
  }

  const reflectOff = params.has('noreflect');
  const reefFog = new THREE.Color(0x1a96b4);
  applyMode();
  if (params.get('at') !== null) setTimeout(() => goTo(Number(params.get('at')) || Z_NEAR + 2), 50);

  return {
    get mode() { return mode; }, get quality() { return quality; }, get info() { return info; },
    set(m2, q2) { if (m2) mode = m2; if (q2) quality = q2; applyMode(); },
    goTo,
    callBig,
    setNight(n) { tunnel.setNight(n); uplights.setNight(n); },
    // đi có gia tốc và giảm tốc mềm (lò xo tắt dần tới hạn)
    walk(dt) {
      if (tour && state.entered && !state.focus) {
        const z = state.targetZ - dt * (calm ? 0.45 : 0.85);
        window.scrollTo({ top: scrollForZ(z), behavior: 'instant' });
        state.targetZ = z;
        if (z < -320) { tour = false; paint(); }
      }
      const w = calm ? 5 : 2.6;
      velocity += ((state.targetZ - state.walkZ) * w * w - 2 * w * velocity) * dt;
      velocity = THREE.MathUtils.clamp(velocity, -16, 16);
      if (Math.abs(state.targetZ - state.walkZ) > 40) { state.walkZ = state.targetZ; velocity = 0; }
      state.walkZ += velocity * dt;
      return true;
    },
    // cùng một máy quay cho cả hai bản để so sánh: mắt cao 1,6 m, góc nhìn 62 (ngang) / 68 (dọc)
    eye: 0.1,
    fov: () => (innerWidth < innerHeight ? 68 : 62),
    beforeWorld(camPos) {
      if (mode !== 'new') return;
      // sắc nước đã duyệt cho khu rạn, chuyển dần ở hai đầu khu
      const k = smooth(REEF_FAR - 8, REEF_FAR + 14, camPos.z) * (1 - smooth(REEF_NEAR - 6, REEF_NEAR + 16, camPos.z));
      if (!k) return;
      scene.background.lerp(reefFog, k);
      scene.fog.color.copy(scene.background);
      scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, 0.0145, k);
    },
    afterWorld(dt, t, light) {
      const on = mode === 'new';
      P.uLinear.value = on && quality !== 'low' ? 1 : 0;
      if (!on) return;
      const z = camera.position.z;
      const forest = mangroveK(z);
      const fade = 1 - state.focusMix * 0.93;
      // cảnh cũ tự bật tắt mỗi khung, nên ghi đè lại ở đây
      for (const o of P.ambient) o.visible = false;
      if (forest < 0.5) for (const ray of P.rays) ray.visible = false;
      P.surface.visible = false;
      if (forest < 0.02) P.sky.visible = false;

      const linear = quality === 'low' ? 0 : 1;
      uniforms.uLinear.value = linear;
      tunnel.glassUniforms.uLinear.value = linear;
      uniforms.uLight.value = light;
      // mức Thấp: vân nắng đứng yên như ánh sáng nướng sẵn
      uniforms.uCausticTime.value = quality === 'low' ? 17 : t;
      uniforms.uPointScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      tunnel.setFade(fade);
      uplights.update(camera, dt);
      ocean.update(camera, fade);
      // đàn cá, cá mập voi, manta, vích ghé ngang: chỉ có ở khu rạn
      life.group.visible = z < REEF_NEAR + 22 && z > REEF_FAR - 8;
      if (life.group.visible) {
        life.centre.z = THREE.MathUtils.clamp(z - 8, REEF_FAR + 14, REEF_NEAR - 8);
        life.update(dt * (calm ? 0.5 : 1), t, quality === 'high');
      }
    },
    render() {
      const usePost = mode === 'new' && quality !== 'low';
      // sàn phản chiếu thật: vẽ trước cảnh chính, tắt khi xem gần một loài hoặc ở mức Thấp
      let mirrored = false;
      if (usePost && state.focusMix < 0.5 && !reflectOff) mirrored = reflection.render(scene, camera, [tunnel.floor]);
      uniforms.uReflAmt.value = mirrored ? 1 - state.focusMix * 2 : 0;
      if (usePost) {
        info = post.render(scene, camera, {
          bloom: quality === 'high',
          offsetScene: quality === 'high' && !state.focus ? tunnel.offsetScene : null,
        });
      } else {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        info = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      }
      frames++;
      const now = performance.now();
      if (now - since > 600) {
        const fps = frames * 1000 / (now - since);
        if (panel) meter.textContent = `${Math.round(fps)} khung/giây · ${info.calls} lệnh vẽ · ${Math.round(info.triangles / 1000)}k tam giác · nét ${Math.round(sharp * 100)}%`;
        keepSmooth(fps);
        frames = 0; since = now;
      }
      return true;
    },
  };
}
