// Đi trong đường hầm (cuộn chuột), nhìn quanh (kéo), bấm vào một loài để xem gần.
import * as THREE from 'three';
import { LEN, axisX, axisY, seabedY, surfaceY } from './shared.js';
import { SPECIES, ZONES, GROUPS, STATUS, STATUS_GROUPS } from './species.js';
import { createWorld } from './world.js';
import { createCreatures } from './creatures.js';
import { createMangrove } from './mangrove.js';
import { createSound } from './sound.js';
import { createTank } from './ho-nho.js';
import { tr, onLang } from './i18n.js';
import { addSprites, placeLabel, setNight } from './sprites.js';
import { createPassport } from './passport.js';
import { createJellyRoom } from './jelly-room.js';
import { createLab } from './gfx/lab.js';

const $ = (s) => document.querySelector(s);
const clamp = THREE.MathUtils.clamp;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const lite = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#sea'), antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.body.classList.add('no-webgl');
  throw err;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.4 : 1.6));

const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.FogExp2(0x000000, 0.018);
const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 160);

const hemi = new THREE.HemisphereLight(0xd0f3ff, 0x24486a, 2.0);
const sun = new THREE.DirectionalLight(0xfbfdff, 2.0);
sun.position.set(4, 14, 3);
// đèn của người xem: chỉ bật khi xem gần ở vùng tối, như đèn tàu lặn
const lamp = new THREE.PointLight(0xdff4ff, 0, 14, 1.4);
scene.add(hemi, sun, lamp);

const world = createWorld(scene, { lite });
createMangrove(scene, { lite });
const creatures = createCreatures(scene, world.uTime, { lite });
const sound = createSound();
const sprites = addSprites(scene, creatures.groups, { camera, lite, calm });

// màu nước đổi dần theo độ sâu
const WATER = [
  { z: 8, color: 0x13766a, light: 1.0, fog: 0.019 },
  { z: -52, color: 0x0c7580, light: 1.0, fog: 0.018 },
  { z: -86, color: 0x067fae, light: 1.0, fog: 0.016 },
  { z: -146, color: 0x03539f, light: 0.92, fog: 0.016 },
  { z: -231, color: 0x023578, light: 0.6, fog: 0.017 },
  { z: -264, color: 0x031d4c, light: 0.3, fog: 0.021 },
  { z: -298, color: 0x010714, light: 0.03, fog: 0.032 },
].map((k) => ({ ...k, color: new THREE.Color(k.color) }));
const SKY = new THREE.Color(0xa6d3c6);

function water({ y, z }) {
  let i = 0;
  while (i < WATER.length - 2 && z < WATER[i + 1].z) i++;
  const a = WATER[i], b = WATER[i + 1];
  const k = clamp((a.z - z) / (a.z - b.z), 0, 1);
  scene.background.copy(a.color).lerp(b.color, k);
  scene.fog.color.copy(scene.background);
  scene.fog.density = THREE.MathUtils.lerp(a.fog, b.fog, k);
  // ngoi lên khỏi mặt nước thì thấy trời
  if (y > surfaceY(z)) {
    scene.background.copy(SKY);
    scene.fog.color.copy(SKY);
    scene.fog.density = 0.012;
  }
  const light = THREE.MathUtils.lerp(a.light, b.light, k);
  hemi.intensity = 0.75 + light * 1.4;
  sun.intensity = 0.5 + light * 2.1;
  return light;
}

// ---------------- ngày và đêm ----------------
// day: 1 là giữa trưa, 0 là nửa đêm. Ba chế độ: ngày, đêm, tự chạy (một vòng khoảng 5 phút).
const sky = { day: 1, mode: 'day', clock: 0 };
const CYCLE = 300;
{
  const asked = new URLSearchParams(location.search).get('time');
  if (asked === 'night') { sky.mode = 'night'; sky.day = 0; }
  else if (asked === 'auto') sky.mode = 'auto';
  else if (asked && !Number.isNaN(Number(asked))) { sky.mode = 'fixed'; sky.day = clamp(Number(asked), 0, 1); }
}
const smooth01 = (x) => x * x * (3 - 2 * x);
function skyTarget() {
  if (sky.mode === 'night') return 0;
  if (sky.mode === 'auto') {
    // ngày dài, đêm dài, chuyển giao ngắn: 0.5 + 0.5cos rồi nén bằng smoothstep
    const c = 0.5 + 0.5 * Math.cos((sky.clock / CYCLE) * Math.PI * 2);
    return smooth01(clamp((c - 0.2) / 0.6, 0, 1));
  }
  return sky.mode === 'fixed' ? sky.day : 1;
}
const NIGHT_HEMI = new THREE.Color(0x4f7cff), DAY_HEMI = new THREE.Color(0xd0f3ff);
const NIGHT_SUN = new THREE.Color(0x9bb8ff), DAY_SUN = new THREE.Color(0xfbfdff);
const DUSK_SUN = new THREE.Color(0xffa866);
const NIGHT_TINT = new THREE.Color(0.004, 0.03, 0.34), DUSK_TINT = new THREE.Color(0.07, 0.025, 0.0);
const dim = new THREE.Color();
// chạy sau khi nước và đồ họa mới đã chọn màu: làm tối, ngả xanh đêm hoặc cam hoàng hôn
function applyNight(light, dt) {
  const target = skyTarget();
  if (sky.mode === 'auto') sky.clock += dt;
  sky.day += (target - sky.day) * (sky.mode === 'auto' || sky.mode === 'fixed' ? 1 : Math.min(1, dt * 0.9));
  const d = sky.day, n = 1 - d, dusk = 4 * d * n;
  if (n < 0.002 && dusk < 0.002) { setNight(0); lab?.setNight(0); world.setNight(0); return light; }
  // đêm như bể cá bật đèn chiếu từ trên: nước xanh cobalt đậm, vân sáng gợn vẫn chạy trên cao
  const f = 0.42 + 0.58 * smooth01(d);
  scene.background.multiplyScalar(THREE.MathUtils.lerp(0.2, 1, d));
  scene.background.add(dim.copy(NIGHT_TINT).multiplyScalar(n * (0.3 + 0.7 * light))).add(dim.copy(DUSK_TINT).multiplyScalar(dusk * f));
  scene.fog.color.copy(scene.background);
  scene.fog.density *= 1 - n * 0.32;   // đêm có đèn hắt: nước trong hơn, nhìn xa hơn
  hemi.color.copy(DAY_HEMI).lerp(NIGHT_HEMI, n);
  hemi.intensity = 0.75 * (0.4 + 0.6 * d) + light * f * 1.4;
  sun.color.copy(DAY_SUN).lerp(NIGHT_SUN, n).lerp(DUSK_SUN, dusk * 0.7);
  sun.intensity = THREE.MathUtils.lerp(0.5 + light * 1.4, 0.5 + light * 2.1, d);
  setNight(n);
  lab?.setNight(n);
  world.setNight(n);
  return light * f;
}

// ---------------- trạng thái ----------------
const state = {
  entered: false, focus: null, itemIndex: 0,
  walkZ: 4, targetZ: 4,
  yaw: 0, pitch: 0, mx: 0, my: 0, gazeYaw: 0, gazePitch: 0,
  orbitYaw: 0, orbitPitch: 0, zoom: 1,
  blend: 1, focusMix: 0, offX: 0, offY: 0, veil: 0, deep: false, laps: 0,
};
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const fromPos = new THREE.Vector3(), fromLook = new THREE.Vector3();
const wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
const sideDir = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

const scrollMax = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
// Trang cuộn gồm ba đoạn: "lặn" | đi trong đường hầm | "ngoi lên".
// Cuộn hết đoạn ngoi lên thì về đầu đường hầm, cuộn ngược hết đoạn lặn thì xuống cuối biển sâu.
const margin = () => Math.round(innerHeight * 1.4);
const walkSpan = () => Math.max(1, scrollMax() - margin() * 2);
const walkProgress = () => clamp((scrollY - margin()) / walkSpan(), 0, 1);
const diveProgress = () => clamp((margin() - scrollY) / margin(), 0, 1);
const surfaceProgress = () => clamp((scrollY - margin() - walkSpan()) / margin(), 0, 1);
const zFromScroll = () => 4 - walkProgress() * (LEN - 6);
const stationZ = (z) => Math.min(4, z + 9);
const scrollForZ = (z) => margin() + clamp((4 - z) / (LEN - 6), 0, 1) * walkSpan();

function startBlend() {
  fromPos.copy(camPos);
  fromLook.copy(camLook);
  state.blend = calm ? 1 : 0;
}

// ---------------- giao diện ----------------
const dock = $('#dock');
const labelsBox = $('#labels');
const labels = {};
const chips = {};
for (const sp of SPECIES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.dataset.id = sp.id;
  b.innerHTML = `<i style="--c:${sp.dot}"></i><span></span>`;
  b.addEventListener('click', () => openSpecies(sp.id));
  dock.append(b);
  chips[sp.id] = b;

  const l = document.createElement('button');
  l.type = 'button';
  l.className = 'label';
  l.tabIndex = -1;
  l.innerHTML = '<span class="ping"></span><span class="txt"><b></b><small></small></span>';
  l.addEventListener('click', () => openSpecies(sp.id));
  labelsBox.append(l);
  labels[sp.id] = l;
}
const all = document.createElement('button');
all.type = 'button';
all.className = 'chip all';
all.innerHTML = '<span></span>';
all.addEventListener('click', () => openCatalog());
const roomChip = document.createElement('button');
roomChip.type = 'button';
roomChip.className = 'chip all';
roomChip.addEventListener('click', () => enterRoom());
dock.prepend(all, roomChip);

// thanh dưới chỉ hiện các loài của khu đang đứng
let dockZone = null;
function showDockZone(zoneId) {
  if (zoneId === dockZone) return;
  dockZone = zoneId;
  for (const sp of SPECIES) chips[sp.id].hidden = sp.room || sp.home !== zoneId;
  dock.scrollTo({ left: 0 });
}

const zonesBox = $('#zones');
ZONES.forEach((zone) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.addEventListener('click', () => {
    if (state.focus) closeSpecies();
    window.scrollTo({ top: scrollForZ(zone.from === 0 ? 4 : zone.from + 2), behavior: calm ? 'auto' : 'smooth' });
  });
  zonesBox.append(b);
});

// ---------------- hộ chiếu và Phòng sứa ----------------
const room = createJellyRoom({ renderer, camera, lite, calm, onPick: (id) => openSpecies(id) });
const passport = createPassport({
  soundOn: () => soundOn,
  thud: () => sound.thud(),
  onOpen() {
    document.documentElement.classList.add('locked');
    renderer.setAnimationLoop(null);
  },
  onClose() {
    if (!state.focus && !room.active && catalog.hidden) document.documentElement.classList.remove('locked');
    if (!tank.isOpen) renderer.setAnimationLoop(frame);
  },
  onGo(id) {
    if (!state.entered) enter();
    if (state.focus) closeSpecies();
    if (room.active) leaveRoom();
    state.targetZ = state.walkZ = stationZ(creatures.groups[id].z);
    state.yaw = state.pitch = 0;
    window.scrollTo({ top: scrollForZ(state.walkZ), behavior: 'instant' });
  },
});

// lối rẽ vào Phòng sứa: đường hầm giữ nguyên chỗ đang đứng, ra là về đúng nơi đó
function enterRoom(facing) {
  if (!state.entered) enter();
  if (state.focus) closeSpecies();
  if (room.active) return;
  room.enter(facing);
  document.documentElement.classList.add('locked');
  document.body.classList.add('in-room');
  $('#room-bar').hidden = false;
  sound.blip();
}
function leaveRoom() {
  if (!room.active) return;
  if (state.focus) closeSpecies();
  room.exit();
  document.body.classList.remove('in-room');
  $('#room-bar').hidden = true;
  document.documentElement.classList.remove('locked');
  renderer.setViewport(0, 0, innerWidth, innerHeight);
  state.blend = 1;
}

function showInRoom(id) {
  if (state.focus && !room.active) closeSpecies();
  enterRoom(id);
  if (state.focus === id) return;
  state.focus = id;
  room.select(id);
  renderPanel(id);
  document.body.classList.add('focused');
  $('#panel').setAttribute('aria-hidden', 'false');
  $('#panel').inert = false;
  sound.blip();
}

// ---------------- danh mục ----------------
const VIEWS = {
  home: () => ZONES.map((z) => ({ ...z, list: SPECIES.filter((s) => s.home === z.id) })),
  group: () => GROUPS.map((g) => ({ ...g, list: SPECIES.filter((s) => s.group === g.id) })),
  status: () => STATUS_GROUPS.map((g) => ({ ...g, list: SPECIES.filter((s) => g.has.includes(s.status)) })),
};
const catalog = $('#catalog');
const tabs = [...catalog.querySelectorAll('[data-view]')];
let opener = null;

let view = 'home';
function renderCatalog(next = view) {
  view = next;
  tabs.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.view === view)));
  $('#c-list').innerHTML = VIEWS[view]().filter((s) => s.list.length).map((section) => `
    <section>
      <h3>${section.name} <em>${section.list.length}</em></h3>
      <p>${section.note}</p>
      <ul>${section.list.map((sp) => `
        <li><button type="button" data-id="${sp.id}">
          <i style="--c:${sp.dot}"></i>
          <span><b>${sp.name}</b><small>${sp.latin}</small></span>
          <u style="--c:${STATUS[sp.status].color}" title="${STATUS[sp.status].label}">${{ VAR: '—', UNK: '?' }[sp.status] ?? sp.status}</u>
        </button></li>`).join('')}
      </ul>
    </section>`).join('');
  $('#c-list').scrollTop = 0;
}

function openCatalog() {
  if (!state.entered) enter();
  opener = document.activeElement;
  catalog.hidden = false;
  document.documentElement.classList.add('locked');
  $('#c-close').focus();
}
function closeCatalog() {
  if (catalog.hidden) return;
  catalog.hidden = true;
  if (!state.focus) document.documentElement.classList.remove('locked');
  opener?.focus?.();
}
tabs.forEach((t) => t.addEventListener('click', () => renderCatalog(t.dataset.view)));
$('#c-close').addEventListener('click', closeCatalog);
$('#c-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (!b) return;
  closeCatalog();
  openSpecies(b.dataset.id);
});
$('#open-catalog').addEventListener('click', openCatalog);

// ---------------- hồ nhỏ ----------------
const tank = createTank({
  onClose() {
    if (!state.focus) document.documentElement.classList.remove('locked');
    renderer.setAnimationLoop(frame);
  },
});
function openTank() {
  if (!state.entered) enter();
  document.documentElement.classList.add('locked');
  tank.open();
  // đường hầm tạm nghỉ để máy không phải vẽ hai nơi cùng lúc
  renderer.setAnimationLoop(null);
}
$('#open-tank').addEventListener('click', openTank);
$('#ending-tank').addEventListener('click', openTank);

function nearestItem(group, from) {
  let best = 0, bd = Infinity;
  group.items.forEach((it, i) => {
    const d = it.pos.distanceToSquared(from) / (it.radius * it.radius);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

function openSpecies(id, index) {
  const sp = SPECIES.find((s) => s.id === id);
  // chạm vào con vật hay mở hồ sơ là được dấu, kể cả khi phần xem gần còn khóa
  passport.collect(id);
  // bản app đặt APP_GATE để khóa phần xem gần; trang web không có nên mở hết
  if (globalThis.APP_GATE && !globalThis.APP_GATE(sp, () => openSpecies(id, index))) return;
  if (!state.entered) enter();
  if (sp.room || (room.active && id === 'sua-trang')) return showInRoom(id);
  if (room.active) leaveRoom();
  const group = creatures.groups[id];
  const zStation = stationZ(group.z);
  if (index === undefined) {
    index = nearestItem(group, tmp.set(axisX(zStation), axisY(zStation), group.z));
  }
  const wasSame = state.focus === id && state.itemIndex === index;
  if (wasSame) return;
  startBlend();
  state.focus = id;
  state.itemIndex = index;
  state.orbitYaw = 0;
  state.orbitPitch = 0;
  state.zoom = 1;
  sideDir.set(0, 0, 0);

  // đứng sẵn trước khu của loài này để khi đóng lại thì vẫn ở đúng chỗ
  state.targetZ = state.walkZ = zStation;
  state.yaw = state.pitch = 0;
  document.documentElement.classList.remove('locked');
  window.scrollTo({ top: scrollForZ(zStation), behavior: 'auto' });
  document.documentElement.classList.add('locked');

  renderPanel(id);
  document.body.classList.add('focused');
  $('#panel').setAttribute('aria-hidden', 'false');
  $('#panel').inert = false;
  sound.blip();
  showDockZone(sp.home);
  for (const chip of Object.values(chips)) chip.classList.toggle('on', chip.dataset.id === id);
  const chip = chips[id];
  dock.scrollTo({ left: chip.offsetLeft - dock.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' });
}

function closeSpecies() {
  if (!state.focus) return;
  if (room.active) room.unselect();
  else startBlend();
  state.focus = null;
  document.body.classList.remove('focused');
  if (!room.active) document.documentElement.classList.remove('locked');
  $('#panel').setAttribute('aria-hidden', 'true');
  $('#panel').inert = true;
  for (const chip of Object.values(chips)) chip.classList.remove('on');
}

function renderPanel(id) {
  const sp = SPECIES.find((s) => s.id === id);
  const st = STATUS[sp.status];
  const zone = ZONES.find((z) => z.id === sp.home);
  const group = GROUPS.find((g) => g.id === sp.group);
  $('#p-path').textContent = `${room.active ? tr('Phòng sứa', 'Jelly Gallery') : zone.name} · ${group.name}`;
  $('#p-other').textContent = sp.other;
  $('#p-name').textContent = sp.name;
  $('#p-latin').textContent = sp.latin;
  $('#p-lead').textContent = sp.lead;
  $('#p-size').textContent = sp.size;
  $('#p-depth').textContent = sp.depth;
  $('#p-food').textContent = sp.food;
  $('#p-status').textContent = st.label;
  // ô nào chưa tra được thì ẩn đi, không điền bừa
  for (const key of ['size', 'depth', 'food']) $(`#p-${key}`).parentElement.hidden = !sp[key];
  for (const key of ['watch', 'more']) $(`#p-${key}`).hidden = $(`#p-${key}`).previousElementSibling.hidden = !sp[key];
  $('#p-lead').hidden = !sp.lead;
  const stamp = $('#p-stamp');
  stamp.hidden = !passport.store.has(id);
  stamp.innerHTML = `<img src="${passport.stampSrc(id)}" alt=""><span>${tr('Xem dấu trong hộ chiếu', 'See the passport stamp')}</span>`;
  $('#p-status').style.setProperty('--c', st.color);
  $('#p-watch').textContent = sp.watch;
  $('#p-more').textContent = sp.more;
  $('#p-another').hidden = room.active || creatures.groups[id].items.length < 2;
  $('#panel .scroll').scrollTop = 0;
}

function step(dir) {
  const i = SPECIES.findIndex((s) => s.id === state.focus);
  openSpecies(SPECIES[(i + dir + SPECIES.length) % SPECIES.length].id);
}

$('#p-close').addEventListener('click', closeSpecies);
$('#p-stamp').addEventListener('click', () => passport.openPage(state.focus));
$('#room-exit').addEventListener('click', leaveRoom);
$('#room-passport').addEventListener('click', () => passport.openAlbum('stamps'));
$('#jelly-turn').addEventListener('click', () => enterRoom());
$('#c-room').addEventListener('click', () => { closeCatalog(); enterRoom(); });
$('#c-passport').addEventListener('click', () => { closeCatalog(); passport.openAlbum(); });
$('#p-prev').addEventListener('click', () => step(-1));
$('#p-next').addEventListener('click', () => step(1));
$('#p-another').addEventListener('click', () => {
  const n = creatures.groups[state.focus].items.length;
  openSpecies(state.focus, (state.itemIndex + 1) % n);
});

function enter() {
  state.entered = true;
  document.body.classList.add('entered');
  document.documentElement.classList.remove('locked');
  $('#intro').inert = true;
  window.scrollTo({ top: margin(), behavior: 'instant' });
}
$('#enter').addEventListener('click', enter);
// vòng lại: che màn (sáng khi ngoi lên, tối khi lặn xuống), đổi chỗ phía sau rồi để màn tan dần
function wrap(dir) {
  // lặn ngược thì đáp ngay trước loài cuối cùng, để vừa xuống là có thứ để xem
  const z = dir > 0 ? 4 : stationZ(SPECIES[SPECIES.length - 1].z);
  state.veil = 1;
  state.deep = dir < 0;
  state.laps += dir;
  state.targetZ = state.walkZ = z;
  state.yaw = state.pitch = state.gazeYaw = state.gazePitch = 0;
  window.scrollTo({ top: scrollForZ(z), behavior: 'instant' });
}
$('#restart').addEventListener('click', () => wrap(1));

const soundButtons = [...document.querySelectorAll('[data-sound]')];
let soundOn = false;
function paintSound() {
  const label = tr('Âm thanh', 'Sound'), value = soundOn ? tr('bật', 'on') : tr('tắt', 'off');
  for (const x of soundButtons) {
    // thanh đầu trang trên điện thoại chỉ còn nốt nhạc và bật/tắt cho đủ chỗ
    x.innerHTML = `<span class="long">${label}: </span><span class="short" aria-hidden="true">♪ </span>${value}`;
    x.setAttribute('aria-label', `${label}: ${value}`);
    x.setAttribute('aria-pressed', String(soundOn));
  }
}
const timeBtn = $('#time-btn');
const TIME_MODES = ['day', 'night', 'auto'];
function paintTime() {
  const mode = sky.mode === 'fixed' ? (sky.day > 0.85 ? 'day' : sky.day < 0.15 ? 'night' : 'dusk') : sky.mode;
  const [icon, vi, en] = { day: ['☀', 'Ngày', 'Day'], night: ['☾', 'Đêm', 'Night'], auto: ['◐', 'Tự đổi', 'Auto'], dusk: ['◐', 'Hoàng hôn', 'Dusk'] }[mode];
  timeBtn.innerHTML = `<span aria-hidden="true">${icon}</span><span class="long"> ${tr(vi, en)}</span>`;
  timeBtn.setAttribute('aria-label', tr(`Ngày đêm: ${vi}`, `Day and night: ${en}`));
}
timeBtn.addEventListener('click', () => {
  const next = TIME_MODES[(TIME_MODES.indexOf(sky.mode) + 1) % TIME_MODES.length];
  sky.mode = next;
  if (next === 'auto') sky.clock = 0;
  paintTime();
});
soundButtons.forEach((b) => b.addEventListener('click', () => {
  soundOn = sound.toggle();
  paintSound();
}));

// mọi chữ do script dựng ra: viết lại mỗi khi đổi ngôn ngữ
onLang(() => {
  paintTime();
  for (const sp of SPECIES) {
    chips[sp.id].querySelector('span').textContent = sp.name;
    labels[sp.id].querySelector('b').textContent = sp.name;
    labels[sp.id].querySelector('small').textContent = tr('Bấm để xem gần', 'Take a closer look');
  }
  all.firstElementChild.textContent = tr(`Danh mục · ${SPECIES.length} loài`, `All ${SPECIES.length} species`);
  roomChip.textContent = tr('✧ Phòng sứa', '✧ Jelly Gallery');
  room.paintLabels();
  ZONES.forEach((zone, i) => { zonesBox.children[i].textContent = zone.short; });
  renderCatalog();
  if (state.focus) renderPanel(state.focus);
  paintSound();
});

addEventListener('keydown', (e) => {
  if (tank.isOpen) {
    if (e.key === 'Escape') tank.close();
    return;
  }
  if (!catalog.hidden) {
    if (e.key === 'Escape') closeCatalog();
    return;
  }
  if (room.active) {
    if (e.key === 'Escape') { if (state.focus) closeSpecies(); else leaveRoom(); }
    if (e.key === 'ArrowRight') { if (state.focus) step(1); else room.turn(1); }
    if (e.key === 'ArrowLeft') { if (state.focus) step(-1); else room.turn(-1); }
    return;
  }
  if (e.key === 'Escape') closeSpecies();
  // Home và End về hai đầu đường hầm, không rơi vào đoạn vòng lại
  if (state.entered && !state.focus && (e.key === 'Home' || e.key === 'End')) {
    e.preventDefault();
    window.scrollTo({ top: scrollForZ(e.key === 'Home' ? 4 : -LEN), behavior: calm ? 'auto' : 'smooth' });
  }
  if (state.focus && e.key === 'ArrowRight') step(1);
  if (state.focus && e.key === 'ArrowLeft') step(-1);
});

// ---------------- chuột và ngón tay ----------------
const canvas = $('#sea');
const pointers = new Map();
let moved = 0, pinch = 0;

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) moved = 0;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  state.mx = (e.clientX / innerWidth) * 2 - 1;
  state.my = (e.clientY / innerHeight) * 2 - 1;
  const p = pointers.get(e.pointerId);
  if (!p) {
    if (state.entered) canvas.style.cursor = (room.active ? room.pick(e.clientX, e.clientY) : pick(e.clientX, e.clientY)) ? 'pointer' : 'grab';
    return;
  }
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  if (room.active) {
    if (pointers.size === 2 && state.focus) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) room.zoomBy(pinch / d);
      pinch = d;
    } else room.drag(dx, dy);
    return;
  }
  if (pointers.size === 2 && state.focus) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) state.zoom = clamp(state.zoom * (pinch / d), 0.55, 2.4);
    pinch = d;
    return;
  }
  canvas.style.cursor = 'grabbing';
  if (state.focus) {
    state.orbitYaw -= dx * 0.007;
    state.orbitPitch = clamp(state.orbitPitch + dy * 0.005, -1.2, 1.2);
  } else {
    state.yaw = clamp(state.yaw + dx * 0.004, -1.9, 1.9);
    if (e.pointerType === 'mouse') state.pitch = clamp(state.pitch + dy * 0.003, -0.55, 1.2);
  }
});

const release = (e) => {
  const had = pointers.delete(e.pointerId);
  pinch = 0;
  if (had && e.type === 'pointerup' && moved < 8 && state.entered) {
    if (room.active) {
      const id = room.pick(e.clientX, e.clientY);
      if (id) openSpecies(id);
      return;
    }
    const hit = pick(e.clientX, e.clientY);
    if (hit) openSpecies(hit.id, hit.index);
  }
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

addEventListener('wheel', (e) => {
  if (!state.focus || e.target.closest('#panel, #dock')) return;
  e.preventDefault();
  if (room.active) return room.zoomBy(Math.exp(e.deltaY * 0.001));
  state.zoom = clamp(state.zoom * Math.exp(e.deltaY * 0.001), 0.55, 2.4);
}, { passive: false });

addEventListener('scroll', () => {
  if (state.focus || !state.entered || room.active || passport.isOpen) return;
  if (scrollY <= 2) wrap(-1);
  else if (scrollY >= scrollMax() - 2) wrap(1);
  else state.targetZ = zFromScroll();
}, { passive: true });

// tìm con vật nằm dưới con trỏ
function pick(px, py) {
  let best = null, bestScore = Infinity;
  const focal = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  for (const g of Object.values(creatures.groups)) {
    for (let i = 0; i < g.items.length; i++) {
      const it = g.items[i];
      const dist = camera.position.distanceTo(it.pos);
      if (dist > 42) continue;
      tmp.copy(it.pos).project(camera);
      if (tmp.z > 1) continue;
      const sx = (tmp.x + 1) / 2 * innerWidth, sy = (1 - tmp.y) / 2 * innerHeight;
      const rad = Math.max(lite ? 30 : 20, (it.radius * focal) / dist);
      const d = Math.hypot(px - sx, py - sy);
      if (d > rad) continue;
      const score = dist * (0.4 + d / rad);
      if (score < bestScore) { bestScore = score; best = { id: g.id, index: i }; }
    }
  }
  return best;
}

// ---------------- nhãn nổi ----------------
function updateLabels() {
  const found = [];
  for (const g of Object.values(creatures.groups)) {
    const el = labels[g.id];
    const gap = state.walkZ - stationZ(g.z);
    let best = null, bd = Infinity;
    if (state.entered && !state.focus && state.blend >= 1 && gap > -6 && gap < 12) {
      // chọn cá thể đang nằm gần giữa màn hình nhất
      for (const it of g.items) {
        tmp.copy(it.pos).project(camera);
        if (tmp.z > 1 || Math.abs(tmp.x) > 0.82 || tmp.y > 0.68 || tmp.y < -0.62) continue;
        const d = tmp.x * tmp.x + tmp.y * tmp.y + camera.position.distanceTo(it.pos) * 0.01;
        if (el.item === it) { if (d - 0.35 < bd) { bd = d - 0.35; best = it; } }
        else if (d < bd) { bd = d; best = it; }
      }
    }
    el.item = best;
    if (!best) { el.classList.remove('show'); continue; }
    tmp.copy(best.pos).project(camera);
    // nhãn đang hiện được ưu tiên giữ lại để khỏi chớp tắt
    found.push({ el, score: bd - (el.classList.contains('show') ? 0.25 : 0), x: (tmp.x + 1) / 2 * innerWidth, y: (1 - tmp.y) / 2 * innerHeight });
  }
  // nhiều loài ở gần nhau: chỉ giữ vài nhãn gần giữa màn hình, không chồng lên nhau
  const shown = [];
  for (const f of found.sort((a, b) => a.score - b.score)) {
    const fits = shown.length < (lite ? 3 : 4) && shown.every((s) => Math.abs(s.y - f.y) > 52 || Math.abs(s.x - f.x) > (lite ? 170 : 220));
    f.el.classList.toggle('show', fits);
    if (!fits) continue;
    shown.push(f);
    placeLabel(f.el, f.x, f.y);
  }
}

let lastZone = -1;
function updateHud() {
  let zi = 0;
  ZONES.forEach((zone, i) => { if (state.walkZ - 9 <= zone.from) zi = i; });
  if (!state.focus) showDockZone(ZONES[zi].id);
  if (zi !== lastZone) {
    lastZone = zi;
    [...zonesBox.children].forEach((b, i) => b.classList.toggle('on', i === zi));
  }
  const roaming = state.entered && !state.focus;
  const p = state.entered ? walkProgress() : 0;
  const dive = roaming ? diveProgress() : 0;
  const tail = roaming ? surfaceProgress() : 0;
  if (dive > 0.05) state.deep = true;
  else if (tail > 0.05) state.deep = false;
  $('#bar').style.transform = `scaleY(${p})`;
  $('#veil').classList.toggle('deep', state.deep);
  $('#veil').style.opacity = Math.max(state.veil, THREE.MathUtils.smoothstep(Math.max(dive, tail), 0.3, 0.97)).toFixed(3);
  document.body.classList.toggle('at-end', state.entered && !state.focus && p > 0.975 && tail < 0.5);
  document.body.classList.toggle('walked', p > 0.02);
  $('#jelly-turn').hidden = !(roaming && ZONES[zi].id === 'khoi');
}

// ---------------- máy quay ----------------
// màn hình dọc rất hẹp: tự liếc nhẹ về loài đang ở gần để không bỏ sót
function gaze(dt, baseYaw, basePitch) {
  let wantYaw = 0, wantPitch = 0;
  const narrow = innerWidth / innerHeight < 0.9;
  if (narrow && state.entered) {
    const group = Object.values(creatures.groups).find((g) => Math.abs(state.walkZ - stationZ(g.z) + 1) < 10);
    if (group) {
      tmp2.copy(group.items[0].pos).sub(wantPos);
      if (tmp2.z < -2) {
        tmp2.normalize();
        wantYaw = clamp(Math.atan2(tmp2.x, -tmp2.z) - baseYaw, -0.75, 0.75);
        wantPitch = clamp(Math.asin(tmp2.y) - basePitch, -0.3, 0.6) * 0.7;
      }
    }
  }
  const k = damp(1.4, dt);
  state.gazeYaw += (wantYaw - state.gazeYaw) * k;
  state.gazePitch += (wantPitch - state.gazePitch) * k;
}

function walkView(dt) {
  if (!lab?.walk(dt)) state.walkZ += (state.targetZ - state.walkZ) * damp(3.2, dt);
  const z = state.walkZ;
  wantPos.set(axisX(z), axisY(z) + (lab ? lab.eye : 0.15), z);
  tmp.set(axisX(z - 7), axisY(z - 7) + 1.35, z - 7).sub(wantPos).normalize();
  const baseYaw = Math.atan2(tmp.x, -tmp.z), basePitch = Math.asin(tmp.y);
  const px = pointers.size || calm || lite ? 0 : state.mx, py = pointers.size || calm || lite ? 0 : state.my;
  gaze(dt, baseYaw, basePitch);
  const yaw = baseYaw + state.gazeYaw + state.yaw + px * 0.22;
  const pitch = clamp(basePitch + state.gazePitch + state.pitch - py * 0.12, -0.7, 1.35);
  wantLook.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
    .multiplyScalar(8).add(wantPos);
}

function focusView(dt) {
  const group = creatures.groups[state.focus];
  const it = group.items[state.itemIndex];
  // luôn cố nhìn ngang thân cá
  tmp.set(it.vel.x, 0, it.vel.z);
  if (tmp.lengthSq() < 1e-4) tmp.set(0, 0, -1);
  tmp.normalize().cross(UP).normalize();
  tmp2.set(axisX(it.pos.z) - it.pos.x, 0, 0).normalize();
  if (sideDir.lengthSq() === 0) {
    if (tmp.dot(tmp2) < 0) tmp.negate();
    // ban đầu pha thêm hướng nhìn từ phía đường hầm ra
    sideDir.copy(tmp).addScaledVector(tmp2, 0.6).normalize();
  } else {
    if (tmp.dot(sideDir) < 0) tmp.negate();
    sideDir.lerp(tmp, damp(0.7, dt)).normalize();
  }
  const portrait = clamp(0.88 / (innerWidth / innerHeight), 1, 1.9);
  const dist = group.dist * state.zoom * portrait;
  const elev = clamp(group.elev + state.orbitPitch, -1.35, 1.35);
  tmp.copy(sideDir).applyAxisAngle(UP, state.orbitYaw);
  wantPos.copy(it.pos).addScaledVector(tmp, Math.cos(elev) * dist);
  wantPos.y += Math.sin(elev) * dist;
  wantPos.y = Math.max(wantPos.y, seabedY(wantPos.x, wantPos.z) + 0.5);
  const level = surfaceY(wantPos.z);
  wantPos.y = group.air ? Math.max(wantPos.y, level + 0.35) : Math.min(wantPos.y, level - 0.3);
  wantLook.copy(it.pos);
}

// đồ họa V1.3 (js/gfx) là bản mặc định; ?old để xem lại đồ họa cũ
let lab = null;

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', () => {
  resize();
  if (!state.focus && state.entered) state.targetZ = zFromScroll();
});

// ---------------- vòng lặp ----------------
const clock = new THREE.Timer();
clock.connect(document);
let t = 12;

function frame(now) {
  clock.update(now);
  const dt = clamp(clock.getDelta(), 0, 0.05);
  t += dt * (calm ? 0.5 : 1);

  if (room.active) {
    room.frame(dt, t);
    sound.depth(0.6);
    return;
  }

  sprites.stream(state.walkZ);
  creatures.update(dt * (calm ? 0.5 : 1), t, camera.position, state.walkZ);

  if (state.focus) focusView(dt);
  else walkView(dt);

  state.blend = Math.min(1, state.blend + dt / 1.7);
  const k = ease(state.blend);
  camPos.lerpVectors(fromPos, wantPos, k);
  camLook.lerpVectors(fromLook, wantLook, k);
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  state.veil = Math.max(0, state.veil - dt / 1.5);
  state.focusMix += ((state.focus ? 1 : 0) - state.focusMix) * damp(2.6, dt);

  // chừa chỗ cho bảng thông tin: bên phải trên máy tính, bên dưới trên điện thoại
  const narrow = innerWidth < 760;
  const wantX = state.focus && !narrow ? Math.min(420, innerWidth * 0.4) / 2 : 0;
  const wantY = state.focus && narrow ? innerHeight * 0.22 : 0;
  state.offX += (wantX - state.offX) * damp(3, dt);
  state.offY += (wantY - state.offY) * damp(3, dt);
  // đi trong ống dùng góc nhìn của đồ họa mới; xem gần một loài thì giữ đúng khung hình như cũ
  const wide = innerWidth < innerHeight ? 76 : 68;
  const fov = THREE.MathUtils.lerp(lab ? lab.fov() : wide, wide - 18, state.focusMix);
  camera.fov = fov;
  camera.setViewOffset(innerWidth, innerHeight, state.offX, state.offY, innerWidth, innerHeight);

  let light = water(camera.position);
  lab?.beforeWorld(camera.position);
  light = applyNight(light, dt);
  lamp.position.copy(camera.position);
  // đèn của người xem: xem gần ở vùng tối, và luôn le lói khi trời tối để thấy cá bên cạnh
  lamp.intensity = Math.max(state.focusMix * (1 - light) * 9, (1 - sky.day) * 3.4);
  world.update(dt, t, camera.position, light, state.focusMix);
  lab?.afterWorld(dt, t, light);
  sound.depth(clamp(-state.walkZ / LEN, 0, 1));
  if (!lab?.render()) renderer.render(scene, camera);
  updateLabels();
  updateHud();
}

resize();
sprites.stream(state.walkZ);
creatures.update(0.016, t);
// tạo sau khi loài vật đã vào chỗ, để đá và san hô mới chừa chỗ cho chúng
const look = new URLSearchParams(location.search);
if (!look.has('old') || look.has('v13')) lab = createLab({ scene, renderer, camera, world, creatures, state, enter, scrollForZ, calm, lite });
walkView(0.016);
camPos.copy(wantPos);
camLook.copy(wantLook);
fromPos.copy(wantPos);
fromLook.copy(wantLook);
history.scrollRestoration = 'manual';
document.documentElement.classList.add('locked');
$('#panel').inert = true;
renderer.setAnimationLoop(frame);
document.body.classList.add('ready');

// phục vụ việc thử trang: __sea.run(giây) tua nhanh khi cửa sổ bị ẩn
function run(seconds) {
  clock.reset();
  let now = performance.now();
  for (let i = 0; i < seconds * 20; i++) frame((now += 50));
  clock.reset();
}
window.__sea = { sky, lab, passport, room, enterRoom, leaveRoom, scene, state, openSpecies, closeSpecies, enter, creatures, camera, renderer, run, tank, openTank };
