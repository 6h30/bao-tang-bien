// Phòng sứa: một gian trưng bày riêng, đứng giữa phòng và xoay người ngắm chín loài.
// Đây là phòng theo chủ đề, ngoài đời các loài này không sống chung một chỗ.
import * as THREE from 'three';
import { rng } from './shared.js';
import { SPECIES } from './species.js';
import { LAYOUT } from './layout-more.js';
import { JELLIES } from './passport-store.js';
import { makeJelly } from './creatures.js';
import { createCard, faceCamera, placeLabel } from './sprites.js';
import { tr } from './i18n.js';

// xếp theo màu: cam đỏ, tím hồng, trong xanh, rồi loài nằm đáy
const RING = [
  { id: 'sua-tam-ma', y: 0.3, size: 3.2 },
  { id: 'sua-bom-su-tu', y: 0.9, size: 3.4 },
  { id: 'sua-bong-ma', y: -0.2, size: 4.6, r: 10.5 },
  { id: 'sua-den', y: 0.8, size: 3.1 },
  { id: 'sua-soc-tim', y: -0.3, size: 3 },
  { id: 'sua-trang', y: 0.4, size: 1.6 },
  { id: 'sua-pha-le', y: 0.9, size: 2.4, r: 7.5 },
  { id: 'sua-dom-trang', y: 0, size: 2.8 },
  { id: 'sua-up-nguoc', y: -2.1, size: 2.8, r: 7.5 },
];
const NIGHT = 0x100a34;

export function createJellyRoom({ renderer, camera: seaCamera, onPick, lite = false, calm = false }) {
  if (RING.length !== JELLIES.length) throw new Error('Phòng sứa phải đủ chín loài');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NIGHT);
  scene.fog = new THREE.FogExp2(NIGHT, 0.028);
  const camera = new THREE.PerspectiveCamera(seaCamera.fov, 1, 0.1, 80);
  const labelsBox = document.createElement('div');
  labelsBox.id = 'room-labels';
  labelsBox.hidden = true;
  document.body.append(labelsBox);

  const rand = rng(77);
  const items = [];

  // quầng sáng mềm sau lưng mỗi con, đứng yên, không nhấp nháy
  const dot = document.createElement('canvas');
  dot.width = dot.height = 128;
  const ctx = dot.getContext('2d');
  const fade = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,255,255,.85)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);
  const glowMap = new THREE.CanvasTexture(dot);

  RING.forEach((spot, i) => {
    const th = (i / RING.length) * Math.PI * 2;
    const r = spot.r ?? 8.5;
    const home = new THREE.Vector3(Math.sin(th) * r, spot.y, -Math.cos(th) * r);
    const color = new THREE.Color(SPECIES.find((s) => s.id === spot.id).dot);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.copy(home).multiplyScalar(1.12);
    glow.scale.setScalar(spot.size * 2);
    scene.add(glow);

    const item = { id: spot.id, th, home, pos: home.clone(), size: spot.size, ph: rand() * 6.28, cards: [], jellies: [] };
    const floorDweller = spot.id === 'sua-up-nguoc';
    const friends = lite ? 1 : 2;
    for (let k = 0; k <= friends; k++) {
      const far = k > 0;
      const at = home.clone();
      if (far) {
        const side = k === 1 ? 1 : -1;
        const a = th + side * (0.13 + rand() * 0.12), rr = r + 4 + rand() * 4;
        at.set(Math.sin(a) * rr, floorDweller ? spot.y - 0.6 : spot.y + (rand() - 0.4) * 4, -Math.cos(a) * rr);
      }
      const scale = far ? 0.4 + rand() * 0.2 : 1;
      if (spot.id === 'sua-trang') {
        const j = makeJelly();
        j.g.scale.setScalar(spot.size * scale);
        j.g.position.copy(at);
        scene.add(j.g);
        item.jellies.push({ j, at, ph: rand() * 6.28 });
      } else {
        const sp = SPECIES.find((s) => s.id === spot.id);
        const card = createCard(sp.sprite, LAYOUT[spot.id].wave, { soft: true });
        card.size = spot.size * scale;
        card.u.value = rand() * 6.28;
        card.mesh.position.copy(at);
        card.mesh.onBeforeRender = (_r, _s, cam) => faceCamera(card, cam, null, null, true);
        if (far) card.mat.opacity = 0.75;
        scene.add(card.mesh);
        item.cards.push({ card, at, ph: rand() * 6.28 });
      }
    }
    if (floorDweller) {
      const sand = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x4b3f72, flatShading: true }));
      sand.scale.set(2.2, 0.5, 2.2);
      sand.position.set(home.x, home.y - 1.55, home.z);
      scene.add(sand);
    }

    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'label';
    label.tabIndex = -1;
    label.innerHTML = '<span class="ping"></span><span class="txt"><b></b><small></small></span>';
    label.addEventListener('click', () => onPick(item.id));
    labelsBox.append(label);
    item.label = label;
    items.push(item);
  });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshLambertMaterial({ color: 0x17104a }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -4.2;
  scene.add(floor, new THREE.HemisphereLight(0xb9a8ff, 0x1a0f4a, 2.4));

  const specks = new Float32Array((lite ? 250 : 500) * 3);
  for (let i = 0; i < specks.length; i += 3) specks.set([(rand() - 0.5) * 34, -4 + rand() * 12, (rand() - 0.5) * 34], i);
  const dust = new THREE.BufferGeometry();
  dust.setAttribute('position', new THREE.BufferAttribute(specks, 3));
  const motes = new THREE.Points(dust, new THREE.PointsMaterial({ size: 0.07, map: glowMap, color: 0xb9c6ff, transparent: true, opacity: 0.6, depthWrite: false }));
  scene.add(motes);

  const view = { yaw: 0, pitch: 0, zoom: 1, orbit: 0, focus: null, active: false, offX: 0, offY: 0, mix: 0 };
  const pos = new THREE.Vector3(), look = new THREE.Vector3(0, 0, -8), want = new THREE.Vector3(), aim = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const byId = (id) => items.find((x) => x.id === id);

  function paintLabels() {
    for (const it of items) {
      it.label.querySelector('b').textContent = SPECIES.find((s) => s.id === it.id).name;
      it.label.querySelector('small').textContent = tr('Bấm để xem gần', 'Take a closer look');
    }
  }

  function step(dt, t) {
    const slow = calm ? 0.4 : 1;
    for (const it of items) {
      for (const c of it.cards) {
        c.card.u.value += dt * 1.5 * slow;
        c.card.mesh.position.set(c.at.x, c.at.y + (it.id === 'sua-up-nguoc' ? 0 : Math.sin(t * 0.25 + c.ph) * 0.35), c.at.z);
      }
      for (const c of it.jellies) {
        c.j.u.value += dt * 2.1 * slow;
        c.j.g.position.set(c.at.x, c.at.y + Math.sin(t * 0.22 + c.ph) * 0.45, c.at.z);
      }
      const lead = it.cards[0]?.card.mesh ?? it.jellies[0].j.g;
      it.pos.copy(lead.position);
    }
    motes.rotation.y += dt * 0.008 * slow;
  }

  return {
    get active() { return view.active; },
    get focus() { return view.focus; },
    items, view, scene, camera,
    paintLabels,
    enter(facing) {
      view.active = true;
      view.focus = null;
      view.pitch = 0;
      view.zoom = 1;
      view.offX = view.offY = view.mix = 0;
      if (facing) view.yaw = byId(facing)?.th ?? view.yaw;
      pos.set(0, 0, 0);
      look.set(Math.sin(view.yaw) * 8, 0, -Math.cos(view.yaw) * 8);
      items.forEach((it) => it.cards.forEach((c) => c.card.load()));
      labelsBox.hidden = false;
      paintLabels();
    },
    exit() {
      view.active = false;
      view.focus = null;
      items.forEach((it) => it.cards.forEach((c) => c.card.unload()));
      labelsBox.hidden = true;
    },
    select(id) {
      view.focus = id;
      view.zoom = 1;
      view.orbit = 0;
    },
    unselect() {
      if (view.focus) view.yaw = byId(view.focus).th;
      view.focus = null;
    },
    drag(dx, dy) {
      if (view.focus) view.orbit = THREE.MathUtils.clamp(view.orbit - dx * 0.006, -1.1, 1.1);
      else {
        view.yaw += dx * 0.004;
        view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.003, -0.45, 0.4);
      }
    },
    zoomBy(k) { view.zoom = THREE.MathUtils.clamp(view.zoom * k, 0.6, 1.8); },
    turn(dir) { view.yaw += dir * (Math.PI * 2 / RING.length); },
    pick(px, py) {
      let best = null, bd = Infinity;
      const focal = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      for (const it of items) {
        const dist = camera.position.distanceTo(it.pos);
        tmp.copy(it.pos).project(camera);
        if (tmp.z > 1) continue;
        const d = Math.hypot(px - (tmp.x + 1) / 2 * innerWidth, py - (1 - tmp.y) / 2 * innerHeight);
        const rad = Math.max(30, (it.size * 0.45 * focal) / dist);
        if (d < rad && d / rad < bd) { bd = d / rad; best = it.id; }
      }
      return best;
    },
    frame(dt, t) {
      step(dt, t);
      const k = calm ? 1 : 1 - Math.exp(-3.2 * dt);
      const narrow = innerWidth < 760;
      const portrait = THREE.MathUtils.clamp(0.88 / (innerWidth / innerHeight), 1, 1.9);
      if (view.focus) {
        const it = byId(view.focus);
        const dist = (it.size * 0.95 + 0.9) * view.zoom * portrait;
        tmp.copy(it.home).negate().setY(0).normalize().applyAxisAngle(camera.up, view.orbit);
        want.copy(it.pos).addScaledVector(tmp, dist);
        aim.copy(it.pos);
      } else {
        want.set(0, 0, 0);
        aim.set(Math.sin(view.yaw) * Math.cos(view.pitch), Math.sin(view.pitch), -Math.cos(view.yaw) * Math.cos(view.pitch)).multiplyScalar(8);
      }
      pos.lerp(want, k);
      look.lerp(aim, k);
      camera.position.copy(pos);
      camera.lookAt(look);
      view.offX += ((view.focus && !narrow ? Math.min(420, innerWidth * 0.4) / 2 : 0) - view.offX) * k;
      view.offY += ((view.focus && narrow ? innerHeight * 0.22 : 0) - view.offY) * k;
      view.mix += ((view.focus ? 1 : 0) - view.mix) * k;
      camera.aspect = innerWidth / innerHeight;
      camera.fov = (innerWidth < innerHeight ? 76 : 68) - view.mix * 18;
      camera.setViewOffset(innerWidth, innerHeight, view.offX, view.offY, innerWidth, innerHeight);
      renderer.render(scene, camera);

      for (const it of items) {
        tmp.copy(it.pos);
        tmp.y -= it.size * 0.15;
        tmp.project(camera);
        const show = !view.focus && tmp.z < 1 && Math.abs(tmp.x) < 0.8 && tmp.y < 0.6 && tmp.y > -0.75;
        it.label.classList.toggle('show', show);
        if (!show) continue;
        placeLabel(it.label, (tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight);
      }
    },
  };
}
