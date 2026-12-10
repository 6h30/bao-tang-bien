// Hồ nhỏ: khách tự thả cá, trồng cây, xếp đá rồi xem hồ có cân bằng không.
// Hình và thói quen bơi lấy từ app Focus Aquarium của chủ trang (chép vào anh/ho-nho/).

import { tr } from './i18n.js';

// tên tiếng Anh của cá, cây đá và nền hồ
const EN = {
  neon_tetra: 'Neon tetra',
  cardinal_tetra: 'Cardinal tetra',
  ember_tetra: 'Ember tetra',
  cherry_barb: 'Cherry barb',
  harlequin_rasbora: 'Harlequin rasbora',
  silver_hatchet: 'Silver hatchetfish',
  fancy_guppy: 'Fancy guppy',
  zebra_danio: 'Zebra danio',
  panda_cory: 'Panda cory',
  red_swordtail: 'Red swordtail',
  kuhli_loach: 'Kuhli loach',
  pearl_gourami: 'Pearl gourami',
  boesemani_rainbowfish: 'Boesemani rainbowfish',
  blue_betta: 'Blue betta',
  angelfish: 'Angelfish',
  discus: 'Discus',
  kohaku_koi: 'Kohaku koi',
  golden_arowana: 'Golden arowana',
  ocellaris_clownfish: 'Ocellaris clownfish',
  yellow_tang: 'Yellow tang',
  regal_blue_tang: 'Regal blue tang',
  royal_gramma: 'Royal gramma',
  fire_goby: 'Firefish goby',
  pajama_cardinalfish: 'Pajama cardinalfish',
  banggai_cardinalfish: 'Banggai cardinalfish',
  longnose_butterflyfish: 'Longnose butterflyfish',
  mandarin_dragonet: 'Mandarin dragonet',
  moorish_idol: 'Moorish idol',
  emperor_angelfish: 'Emperor angelfish',
  lionfish: 'Lionfish',
  marimo: 'Marimo moss ball',
  java_moss: 'Java moss mat',
  christmas_moss: 'Christmas moss',
  flame_moss: 'Flame moss',
  pellia_cushion: 'Pellia cushion',
  sea_lettuce: 'Sea lettuce',
  halimeda: 'Halimeda',
  gracilaria: 'Red gracilaria',
  red_sea_grapes: 'Red sea grapes',
  feather_caulerpa: 'Feather caulerpa',
  driftwood_root: 'Driftwood root',
  seiryu_stone: 'Seiryu stone',
  dragon_stone: 'Dragon stone',
  terracotta_tubes: 'Clay tubes',
  celadon_lantern: 'Celadon lantern',
  river_pebbles: 'River pebbles',
  limestone_arch: 'Limestone arch',
  diving_helmet: 'Old diving helmet',
  conch_shell: 'Conch shell',
  black_lava_stone: 'Lava rock',
  slate_shelf: 'Slate ledge',
  terracotta_jar: 'Clay jar cave',
  clay_arch: 'Clay arch',
  shipwreck_hull: 'Wooden shipwreck',
  rung: 'Amazon forest',
  sacmau: 'Color garden',
  ran_tu_tinh: 'Purple reef',
  trong: 'Bare sand',
};
const named = (id, vi, rest) => Object.defineProperty({ id, ...rest }, 'name', { get: () => tr(vi, EN[id]), enumerable: true });

const ROOT = 'anh/ho-nho/';
const W = 800, H = 600;
const KEY = 'ho-nho-v1';
const MAX_FISH = 24, MAX_DECOR = 12, ROOM = 40;

// [tệp ảnh, tên, bề rộng, nước, tầng từ, tầng đến (0 = sát mặt, 1 = sát đáy), tốc độ, độ uốn, kiểu bơi, đi đàn]
const FISH = [
  ['neon_tetra', 'Cá neon', 68, 'ngot', 0.15, 0.7, 1, 1, 'cruise', 1],
  ['cardinal_tetra', 'Cá cardinal', 68, 'ngot', 0.15, 0.7, 1, 1, 'cruise', 1],
  ['ember_tetra', 'Cá ember cam', 60, 'ngot', 0.2, 0.75, 0.9, 1, 'cruise', 1],
  ['cherry_barb', 'Cá cherry barb', 75, 'ngot', 0.3, 0.85, 0.8, 1, 'cruise', 1],
  ['harlequin_rasbora', 'Cá harlequin', 72, 'ngot', 0.1, 0.65, 1, 1, 'cruise', 1],
  ['silver_hatchet', 'Cá bạc hatchet', 78, 'ngot', 0, 0.18, 0.9, 0.5, 'hover', 1],
  ['fancy_guppy', 'Cá bảy màu đuôi quạt', 81, 'ngot', 0.1, 0.6, 1, 1.1, 'cruise', 0],
  ['zebra_danio', 'Cá sọc ngựa', 75, 'ngot', 0.05, 0.55, 1.4, 1.2, 'cruise', 1],
  ['panda_cory', 'Cá chuột panda', 80, 'ngot', 0.84, 1, 0.9, 0.7, 'burst', 1],
  ['red_swordtail', 'Cá kiếm đỏ', 110, 'ngot', 0.1, 0.6, 1.1, 0.9, 'cruise', 0],
  ['kuhli_loach', 'Cá chạch kuhli', 122, 'ngot', 0.9, 1, 0.6, 1.8, 'glide', 0],
  ['pearl_gourami', 'Cá sặc trân châu', 106, 'ngot', 0.1, 0.55, 0.6, 0.7, 'glide', 0],
  ['boesemani_rainbowfish', 'Cá cầu vồng Boesemani', 102, 'ngot', 0.25, 0.7, 0.95, 1, 'cruise', 1],
  ['blue_betta', 'Cá betta xanh', 135, 'ngot', 0.1, 0.6, 0.7, 0.9, 'hover', 0],
  ['angelfish', 'Cá thần tiên', 115, 'ngot', 0.1, 0.7, 0.5, 0.4, 'glide', 0],
  ['discus', 'Cá đĩa', 125, 'ngot', 0.35, 0.8, 0.45, 0.4, 'glide', 0],
  ['kohaku_koi', 'Cá koi Kohaku', 165, 'ngot', 0.25, 0.75, 0.55, 1.2, 'glide', 0],
  ['golden_arowana', 'Cá rồng vàng', 190, 'ngot', 0, 0.3, 0.7, 0.8, 'glide', 0],
  ['ocellaris_clownfish', 'Cá hề cam trắng', 106, 'bien', 0.55, 0.92, 0.8, 0.9, 'burst', 0],
  ['yellow_tang', 'Cá đuôi gai vàng', 112, 'bien', 0.25, 0.8, 1, 0.45, 'cruise', 0],
  ['regal_blue_tang', 'Cá đuôi gai xanh', 119, 'bien', 0.3, 0.85, 0.95, 0.45, 'cruise', 0],
  ['royal_gramma', 'Cá gramma hoàng gia', 95, 'bien', 0.45, 0.85, 0.65, 0.5, 'hover', 0],
  ['fire_goby', 'Cá bống lửa', 95, 'bien', 0.6, 0.95, 0.8, 0.8, 'burst', 0],
  ['pajama_cardinalfish', 'Cá hồng y pyjama', 98, 'bien', 0.5, 0.85, 0.55, 0.5, 'hover', 0],
  ['banggai_cardinalfish', 'Cá hồng y Banggai', 106, 'bien', 0.5, 0.9, 0.5, 0.5, 'hover', 0],
  ['longnose_butterflyfish', 'Cá bướm mõm dài', 129, 'bien', 0.4, 0.9, 0.7, 0.45, 'hover', 0],
  ['mandarin_dragonet', 'Cá trạng nguyên', 100, 'bien', 0.88, 1, 0.5, 0.8, 'glide', 0],
  ['moorish_idol', 'Cá thù lù cờ dài', 140, 'bien', 0.15, 0.65, 0.6, 0.4, 'glide', 0],
  ['emperor_angelfish', 'Cá thiên thần hoàng đế', 144, 'bien', 0.3, 0.75, 0.55, 0.4, 'glide', 0],
  ['lionfish', 'Cá sư tử', 140, 'bien', 0.4, 0.85, 0.5, 0.4, 'hover', 0],
];
// loài săn cá nhỏ
const HUNTERS = ['golden_arowana', 'lionfish'];

// [tệp ảnh, tên, bề rộng, lớp, nước ('' = cả hai), loại]
const DECOR = [
  ['marimo', 'Tảo cầu Marimo', 65, 'front', 'ngot', 'plant'],
  ['java_moss', 'Thảm rêu Java', 135, 'front', 'ngot', 'plant'],
  ['christmas_moss', 'Bụi rêu Christmas', 110, 'front', 'ngot', 'plant'],
  ['flame_moss', 'Rêu lửa', 92, 'front', 'ngot', 'plant'],
  ['pellia_cushion', 'Thảm rêu Pellia', 115, 'front', 'ngot', 'plant'],
  ['sea_lettuce', 'Rong xà lách biển', 105, 'front', 'bien', 'plant'],
  ['halimeda', 'Rong đồng tiền', 100, 'front', 'bien', 'plant'],
  ['gracilaria', 'Rong đỏ Gracilaria', 115, 'front', 'bien', 'plant'],
  ['red_sea_grapes', 'Rong nho đỏ', 96, 'front', 'bien', 'plant'],
  ['feather_caulerpa', 'Rong lông chim', 96, 'front', 'bien', 'plant'],
  ['driftwood_root', 'Rễ lũa', 185, 'back', 'ngot', 'shelter'],
  ['seiryu_stone', 'Đá Seiryu', 145, 'back', 'ngot', 'shelter'],
  ['dragon_stone', 'Đá rồng', 145, 'back', 'ngot', 'shelter'],
  ['terracotta_tubes', 'Ống gốm', 114, 'back', 'ngot', 'shelter'],
  ['celadon_lantern', 'Đèn gốm men ngọc', 92, 'back', 'ngot', 'shelter'],
  ['river_pebbles', 'Sỏi suối', 108, 'back', 'ngot', 'ornament'],
  ['limestone_arch', 'Vòm đá vôi', 142, 'back', 'bien', 'shelter'],
  ['diving_helmet', 'Mũ lặn cổ', 95, 'back', 'bien', 'shelter'],
  ['conch_shell', 'Vỏ ốc biển', 75, 'front', 'bien', 'ornament'],
  ['black_lava_stone', 'Đá nham thạch', 117, 'back', '', 'shelter'],
  ['slate_shelf', 'Gờ đá phiến', 147, 'back', '', 'shelter'],
  ['terracotta_jar', 'Hang chum đất nung', 105, 'front', '', 'shelter'],
  ['clay_arch', 'Vòm gốm', 155, 'front', '', 'shelter'],
  ['shipwreck_hull', 'Xác thuyền gỗ', 170, 'back', '', 'shelter'],
];

// plants / shelters: nền hồ có sẵn bao nhiêu cây và chỗ núp
const BACKS = {
  rung: { name: 'Rừng Amazon', water: ['ngot'], overlay: 'rung_cay', plants: 3, shelters: 2 },
  sacmau: { name: 'Vườn sắc màu', water: ['ngot'], overlay: 'sacmau_cay', plants: 3, shelters: 1 },
  ran_tu_tinh: { name: 'Rạn tím', water: ['bien'], overlay: '', plants: 0, shelters: 3 },
  trong: { name: 'Cát trống', water: ['ngot', 'bien'], overlay: '', plants: 0, shelters: 0 },
};

const fishById = Object.fromEntries(FISH.map(([id, name, w, water, z0, z1, spd, wave, style, school]) =>
  [id, named(id, name, { w, water, zone: [z0, z1], spd, wave, style, school: !!school })]));
const decorById = Object.fromEntries(DECOR.map(([id, name, w, layer, water, kind]) => [id, named(id, name, { w, layer, water, kind })]));

const many = (id, n) => Array(n).fill(id);
const STARTER = {
  ngot: { back: 'rung', fish: [...many('neon_tetra', 6), ...many('panda_cory', 6), 'fancy_guppy'], decor: [['java_moss', 320], ['driftwood_root', 540], ['dragon_stone', 210]] },
  bien: { back: 'ran_tu_tinh', fish: [...many('ocellaris_clownfish', 2), 'yellow_tang', 'regal_blue_tang', 'royal_gramma'], decor: [['limestone_arch', 420], ['gracilaria', 300], ['sea_lettuce', 540]] },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const yOfZone = (z) => 70 + z * 435;
const sizeOf = (t) => (t.w >= 160 ? 6 : t.w >= 120 ? 3 : t.w >= 95 ? 2 : 1);

function load() {
  const fresh = () => ({ water: 'ngot', tanks: structuredClone(STARTER) });
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    for (const water of ['ngot', 'bien']) {
      const t = s.tanks[water];
      t.fish = t.fish.filter((id) => fishById[id]);
      t.decor = t.decor.filter(([id]) => decorById[id]);
      if (!BACKS[t.back]) return fresh();
    }
    return s.tanks[s.water] ? s : fresh();
  } catch {
    return fresh();
  }
}

export function createTank({ onClose }) {
  const $ = (s) => document.querySelector(s);
  const root = $('#tank');
  const canvas = $('#t-canvas');
  const ctx = canvas.getContext('2d');
  const card = $('#t-card');
  const items = $('#t-items');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = load();
  const tank = () => state.tanks[state.water];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* chế độ riêng tư */ } };

  const images = {};
  const img = (path) => {
    if (!images[path]) { images[path] = new Image(); images[path].src = `${ROOT}${path}.webp`; }
    return images[path];
  };
  const ready = (i) => i.complete && i.naturalWidth > 0;

  let swimmers = [], food = [], t = 0, raf = 0, last = 0, tab = 'fish', selected = null, drag = null;
  const bubbles = Array.from({ length: 16 }, () => ({ x: rand(40, 760), y: rand(0, H), r: rand(1.2, 3.4), v: rand(18, 42) }));

  // ---------------- cá ----------------
  function makeSwimmer(id, fromTop = false) {
    const type = fishById[id];
    const ty = yOfZone(rand(...type.zone));
    const dir = Math.random() < 0.5 ? 1 : -1;
    return {
      type, x: rand(130, 670), y: fromTop ? 30 : ty, ty, dir, face: dir,
      k: rand(0.9, 1.08), phase: rand(0, 6.28), timer: rand(2, 6), moving: true, offset: rand(36, 170), lift: rand(-62, 62),
    };
  }
  const rebuild = () => { swimmers = tank().fish.map((id) => makeSwimmer(id)); food = []; };

  function updateFish(f, dt, leader) {
    const T = f.type;
    const halfW = (T.w * f.k) / 2;
    let speed = 42 * T.spd;
    let target = null, best = 270;
    for (const p of food) {
      const d = Math.hypot(p.x - f.x, p.y - f.y);
      if (d < best) { best = d; target = p; }
    }

    f.timer -= dt;
    if (target) {
      if (Math.abs(target.x - f.x) > halfW * 0.4) f.dir = Math.sign(target.x - f.x);
      speed *= 2.1;
      if (Math.hypot(target.x - (f.x + f.dir * halfW * 0.8), target.y - f.y) < 20) target.life = 0;
    } else if (leader) {
      // đi theo con đầu đàn, lùi sau một chút
      const want = leader.x - leader.dir * f.offset;
      const gap = want - f.x;
      f.dir = Math.abs(gap) > 90 ? Math.sign(gap) : leader.dir;
      speed *= clamp(1 + (gap * leader.dir) / 90, 0.35, 1.9);
      f.ty = leader.ty + f.lift;
    } else {
      if (f.timer <= 0) {
        f.moving = !f.moving;
        f.timer = f.moving ? rand(2.5, 6) : rand(0.7, 2.4);
        if (f.moving) {
          f.ty = yOfZone(rand(...T.zone));
          if (Math.random() < 0.3) f.dir = -f.dir;
        }
      }
      if (T.style === 'hover' && !f.moving) speed *= 0.12;
      if (T.style === 'burst') speed *= f.moving ? 1.35 : 0.08;
      if (T.style === 'glide') speed *= 0.75 + Math.sin(t * 0.7 + f.phase) * 0.25;
    }

    const margin = halfW + 18;
    if (f.x > W - margin) f.dir = -1;
    if (f.x < margin) f.dir = 1;
    f.face += (f.dir - f.face) * Math.min(1, dt * 4.5);
    f.x += speed * f.face * dt;
    const goal = target ? target.y : clamp(f.ty, yOfZone(0), yOfZone(1));
    f.vy = clamp((goal - f.y) * (target ? 2.2 : 0.7), -70, 70);
    f.y += f.vy * dt;
    f.phase += dt * (3 + speed * 0.09);
  }

  function drawFish(f) {
    const picture = img(`ca/${f.type.id}`);
    if (!ready(picture)) return;
    const w = f.type.w * f.k, h = (w * picture.naturalHeight) / picture.naturalWidth;
    const turn = Math.sign(f.face || 1) * Math.max(0.16, Math.abs(f.face));
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(clamp((f.vy || 0) / 260, -0.22, 0.22) * Math.sign(turn));
    ctx.scale(turn, 1);
    // cắt ảnh thành lát dọc, lát càng gần đuôi càng uốn nhiều
    const n = 14, sw = picture.naturalWidth / n, dw = w / n;
    for (let i = 0; i < n; i++) {
      const tail = 1 - i / (n - 1);
      const dy = Math.sin(f.phase + i * 0.45) * h * 0.075 * f.type.wave * tail * tail;
      ctx.drawImage(picture, i * sw, 0, Math.min(sw + 1, picture.naturalWidth - i * sw), picture.naturalHeight,
        -w / 2 + i * dw, -h / 2 + dy, dw + 0.8, h);
    }
    ctx.restore();
    f.h = h;
  }

  // ---------------- cây, đá ----------------
  function decorBox([id, x]) {
    const type = decorById[id];
    const picture = img(`decor/${id}`);
    const w = type.w * 1.12;
    const h = ready(picture) ? (w * picture.naturalHeight) / picture.naturalWidth : w * 0.7;
    const base = type.layer === 'back' ? 548 : 576;
    return { type, picture, x: x - w / 2, y: base - h, w, h };
  }
  function drawDecor(layer) {
    tank().decor.forEach((d, i) => {
      const b = decorBox(d);
      if (b.type.layer !== layer || !ready(b.picture)) return;
      ctx.save();
      ctx.translate(b.x + b.w / 2, b.y + b.h);
      if (b.type.kind === 'plant' && !calm) ctx.transform(1, 0, Math.sin(t * 0.9 + i) * 0.035, 1, 0, 0);
      ctx.drawImage(b.picture, -b.w / 2, -b.h, b.w, b.h);
      ctx.restore();
    });
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const back = BACKS[tank().back];
    const bg = img(`nen/${tank().back}`);
    if (ready(bg)) ctx.drawImage(bg, 0, 0, W, H);
    drawDecor('back');
    for (const f of swimmers) drawFish(f);
    ctx.fillStyle = '#c98a3c';
    for (const p of food) { ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, 6.29); ctx.fill(); }
    drawDecor('front');
    if (back.overlay) {
      const o = img(`nen/${back.overlay}`);
      if (ready(o)) ctx.drawImage(o, 0, 0, W, H);
    }
    ctx.strokeStyle = 'rgba(230,252,255,.55)';
    ctx.lineWidth = 1;
    for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x + Math.sin(t * 2 + b.r * 5) * 3, b.y, b.r, 0, 6.29); ctx.stroke(); }
    const glass = img('nen/kinh');
    if (ready(glass)) ctx.drawImage(glass, 0, 0, W, H);
  }

  function update(dt) {
    t += dt;
    const leaders = {};
    for (const f of swimmers) {
      const leader = f.type.school ? leaders[f.type.id] : null;
      if (f.type.school && !leader) leaders[f.type.id] = f;
      updateFish(f, dt, leader);
    }
    for (const p of food) {
      if (p.y < 540) p.y += 24 * dt;
      p.life -= dt;
    }
    food = food.filter((p) => p.life > 0);
    for (const b of bubbles) {
      b.y -= b.v * dt;
      if (b.y < 20) { b.y = H - 30; b.x = rand(40, 760); }
    }
  }

  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    update(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  // ---------------- cân bằng ----------------
  function assess() {
    const { fish, decor, back } = tank();
    const B = BACKS[back];
    const types = fish.map((id) => fishById[id]);
    const loadSum = types.reduce((sum, f) => sum + sizeOf(f), 0);
    const plants = B.plants + decor.filter(([id]) => decorById[id].kind === 'plant').length;
    const shelters = B.shelters + decor.filter(([id]) => decorById[id].kind === 'shelter').length;
    const oxygen = 12 + plants * 4;
    const need = Math.ceil(fish.length / 4);
    const tips = [];
    if (!fish.length) tips.push(tr('Hồ còn vắng quá, bạn thả vài chú cá vào nhé.', 'The tank is very quiet. Drop in a few fish.'));
    const hunter = types.find((f) => HUNTERS.includes(f.id) && types.some((o) => o.w <= 100));
    if (hunter) tips.push(tr(`${hunter.name} săn cá nhỏ, nên đừng thả chung với đàn cá bé.`, `${hunter.name} hunts small fish, so keep it away from the little ones.`));
    if (loadSum > ROOM) tips.push(tr('Hồ chật quá rồi. Cá cần chỗ bơi, hãy vớt bớt.', 'The tank is crowded. Fish need room to swim, so take a few out.'));
    if (loadSum > oxygen) tips.push(tr('Cá đông mà cây ít, dưỡng khí đang thiếu. Hãy trồng thêm cây.', 'Many fish, few plants: oxygen is running short. Add more plants.'));
    if (shelters < need) tips.push(tr('Cá cần thêm chỗ núp: đá, hốc gốm hay khúc lũa đều được.', 'Fish need more places to hide: rocks, clay caves or driftwood all work.'));
    for (const type of new Set(types.filter((f) => f.school))) {
      const n = types.filter((f) => f === type).length;
      if (n < 6) tips.push(tr(`${type.name} thích đi theo đàn, thả cho đủ 6 con thì chúng mới yên tâm.`, `${type.name} likes company. Keep at least 6 so they feel safe.`));
    }
    return {
      tips,
      oxygen: loadSum ? clamp(oxygen / loadSum, 0, 1) : 1,
      room: clamp(1 - Math.max(0, loadSum - ROOM * 0.5) / (ROOM * 0.75), 0, 1),
      shelter: need ? clamp(shelters / need, 0, 1) : 1,
    };
  }

  function renderEco() {
    const eco = assess();
    $('#t-state').textContent = eco.tips.length ? tr('Hồ cần chỉnh một chút', 'The tank needs a little work') : tr('Hồ đang cân bằng', 'The tank is balanced');
    $('#t-state').classList.toggle('good', !eco.tips.length);
    for (const key of ['oxygen', 'room', 'shelter']) {
      const bar = root.querySelector(`[data-meter="${key}"] b`);
      bar.style.width = `${Math.round(eco[key] * 100)}%`;
      bar.classList.toggle('low', eco[key] < 0.99 && (key !== 'room' || eco[key] < 0.6));
    }
    const list = eco.tips.length ? eco.tips.slice(0, 3) : [tr('Cá có đủ chỗ bơi, chỗ núp và dưỡng khí. Giờ thì ngồi ngắm thôi!', 'The fish have room, shelter and oxygen. Now just sit back and watch!')];
    $('#t-tips').innerHTML = list.map((s) => `<li>${s}</li>`).join('');
  }

  // ---------------- khay đồ ----------------
  const fits = (water) => !water || water === state.water;
  function renderTray() {
    const { fish, decor, back } = tank();
    let html = '';
    if (tab === 'fish') {
      html = Object.values(fishById).filter((f) => f.water === state.water).map((f) => {
        const n = fish.filter((id) => id === f.id).length;
        return `<button type="button" data-fish="${f.id}"><img src="${ROOT}ca/${f.id}.webp" alt="" loading="lazy"><span>${f.name}</span>${n ? `<em>${n}</em>` : ''}</button>`;
      }).join('');
    } else if (tab === 'decor') {
      html = Object.values(decorById).filter((d) => fits(d.water)).map((d) => {
        const n = decor.filter(([id]) => id === d.id).length;
        return `<button type="button" data-decor="${d.id}"><img src="${ROOT}decor/${d.id}.webp" alt="" loading="lazy"><span>${d.name}</span>${n ? `<em>${n}</em>` : ''}</button>`;
      }).join('');
    } else {
      html = Object.entries(BACKS).filter(([, b]) => b.water.includes(state.water)).map(([id, b]) =>
        `<button type="button" data-back="${id}" class="wide" aria-pressed="${id === back}"><img src="${ROOT}nen/${id}.webp" alt="" loading="lazy"><span>${tr(b.name, EN[id])}</span></button>`).join('');
    }
    const scroll = items.scrollLeft;
    items.innerHTML = html;
    items.scrollLeft = scroll;
    root.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    root.querySelectorAll('[data-water]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.water === state.water)));
  }

  let toastTimer = 0;
  function say(text) {
    const el = $('#t-toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function changed() { save(); renderEco(); renderTray(); }
  function hideCard() { selected = null; card.hidden = true; }

  items.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { fish, decor } = tank();
    if (b.dataset.fish) {
      if (fish.length >= MAX_FISH) return say(tr(`Hồ chỉ chứa được ${MAX_FISH} con thôi.`, `This tank holds ${MAX_FISH} fish at most.`));
      fish.push(b.dataset.fish);
      swimmers.push(makeSwimmer(b.dataset.fish, true));
    } else if (b.dataset.decor) {
      if (decor.length >= MAX_DECOR) return say(tr(`Đáy hồ đã kín, tối đa ${MAX_DECOR} món.`, `The floor is full: ${MAX_DECOR} items at most.`));
      // đặt vào chỗ còn trống nhất
      const spots = [150, 650, 400, 270, 530, 90, 710, 210, 590, 340, 460];
      const gap = (x) => Math.min(999, ...decor.map(([, dx]) => Math.abs(dx - x)));
      decor.push([b.dataset.decor, spots.reduce((a, x) => (gap(x) > gap(a) ? x : a))]);
    } else if (b.dataset.back) {
      tank().back = b.dataset.back;
    }
    hideCard();
    changed();
  });

  root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    items.scrollLeft = 0;
    renderTray();
  }));
  root.querySelectorAll('[data-water]').forEach((b) => b.addEventListener('click', () => {
    if (state.water === b.dataset.water) return;
    state.water = b.dataset.water;
    hideCard();
    rebuild();
    items.scrollLeft = 0;
    changed();
  }));
  $('#t-reset').addEventListener('click', () => {
    state.tanks[state.water] = structuredClone(STARTER[state.water]);
    hideCard();
    rebuild();
    changed();
  });

  // ---------------- chạm vào hồ ----------------
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const fishAt = ({ x, y }) => [...swimmers].reverse().find((f) =>
    Math.abs(x - f.x) < (f.type.w * f.k) / 2 && Math.abs(y - f.y) < Math.max(18, (f.h || 40) / 2));
  function decorAt({ x, y }) {
    const order = tank().decor.map((d, i) => ({ i, ...decorBox(d) }))
      .sort((a, b) => (a.type.layer === 'front') - (b.type.layer === 'front'));
    return order.reverse().find((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h);
  }

  function showCard(title, text, action, run, at) {
    card.querySelector('b').textContent = title;
    card.querySelector('small').textContent = text;
    const button = card.querySelector('button');
    button.textContent = action;
    button.onclick = () => { run(); hideCard(); changed(); };
    card.hidden = false;
    card.style.left = `${clamp((at.x / W) * 100, 22, 78)}%`;
    card.style.top = `${clamp((at.y / H) * 100, 4, 62)}%`;
  }

  function describe(type) {
    const mid = (type.zone[0] + type.zone[1]) / 2;
    const layer = mid > 0.75 ? tr('sát đáy', 'near the bottom') : mid < 0.3 ? tr('gần mặt nước', 'near the surface') : tr('tầng giữa', 'in mid-water');
    return `${type.water === 'ngot' ? tr('Cá nước ngọt', 'Freshwater') : tr('Cá biển', 'Saltwater')} · ${tr('bơi', 'swims')} ${layer}${type.school ? tr(' · sống theo đàn', ' · schooling') : ''}`;
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = point(e);
    const fish = fishAt(p);
    const decor = fish ? null : decorAt(p);
    drag = { start: p, fish, decor, moved: 0 };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = point(e);
    drag.moved = Math.max(drag.moved, Math.hypot(p.x - drag.start.x, p.y - drag.start.y));
    if (drag.decor && drag.moved > 8) {
      hideCard();
      tank().decor[drag.decor.i][1] = Math.round(clamp(p.x, 40, W - 40));
    }
  });
  const release = (e) => {
    if (!drag) return;
    const { fish, decor, moved, start } = drag;
    drag = null;
    if (moved > 8) return save();
    if (e.type === 'pointercancel') return;
    if (fish) {
      showCard(fish.type.name, describe(fish.type), tr('Vớt ra', 'Take out'), () => {
        const i = swimmers.indexOf(fish);
        if (i >= 0) { swimmers.splice(i, 1); tank().fish.splice(tank().fish.indexOf(fish.type.id), 1); }
      }, start);
    } else if (decor) {
      const text = decor.type.kind === 'plant' ? tr('Nhả dưỡng khí cho hồ', 'Gives the tank oxygen') : decor.type.kind === 'shelter' ? tr('Chỗ núp cho cá', 'A place for fish to hide') : tr('Trang trí đáy hồ', 'Decorates the floor');
      showCard(decor.type.name, text, tr('Cất đi', 'Put away'), () => tank().decor.splice(decor.i, 1), start);
    } else if (!card.hidden) {
      hideCard();
    } else {
      for (let i = 0; i < 5; i++) food.push({ x: clamp(start.x + rand(-26, 26), 20, W - 20), y: Math.max(40, start.y + rand(-10, 10)), life: rand(6, 9) });
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // ---------------- mở, đóng ----------------
  let opener = null;
  function open() {
    opener = document.activeElement;
    root.hidden = false;
    rebuild();
    changed();
    last = performance.now();
    raf = requestAnimationFrame(frame);
    $('#t-close').focus();
  }
  function close() {
    if (root.hidden) return;
    root.hidden = true;
    cancelAnimationFrame(raf);
    hideCard();
    save();
    onClose();
    opener?.focus?.();
  }
  $('#t-close').addEventListener('click', close);

  return {
    open,
    close,
    get isOpen() { return !root.hidden; },
    // phục vụ việc thử trang khi cửa sổ bị ẩn
    run(seconds) { for (let i = 0; i < seconds * 20; i++) update(0.05); draw(); },
    get fish() { return swimmers; },
  };
}
