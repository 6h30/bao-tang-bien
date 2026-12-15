// Hộ chiếu Đại Dương: nút đếm, thông báo dấu mới, trang nhận dấu, album và ba chuyến đi.
import { SPECIES, ZONES } from './species.js';
import { createStore, MISSIONS, BADGES, JELLIES } from './passport-store.js';
import { tr, onLang } from './i18n.js';

const NUM = Object.fromEntries([
  'thoi-loi', 'mang-ro', 'cua-bien', 'ca-ngua', 'vich', 'sua-trang', 'khoang-co', 'duoi-gai', 'napoleon', 'ca-map', 'ca-trich', 'nang-hai', 'den-long', 'can-cau',
].map((id, i) => [id, i + 1]));
for (const sp of SPECIES) if (sp.n) NUM[sp.id] = sp.n;
const stampSrc = (id) => `anh/hc/stamps/${String(NUM[id]).padStart(2, '0')}-${id}.webp`;

const TEXT = {
  missions: {
    'reef-colours': { vi: ['Bảng màu của rạn', 'Con nào có những đường xanh uốn lượn trên nền cam?'], en: ['Reef colours', 'Which one has wavy blue lines on an orange body?'] },
    fins: { vi: ['Những chiếc vây', 'Con nào có đầu bè ngang như chiếc búa?'], en: ['Fins at sea', 'Which one has a wide head shaped like a hammer?'] },
    light: { vi: ['Tìm ánh sáng', 'Con nào mang mồi sáng trước miệng?'], en: ['Find the light', 'Which one carries a glowing lure in front of its mouth?'] },
  },
  badges: {
    'mission-reef-colours': ['Bảng màu của rạn', 'Reef colours'],
    'mission-fins': ['Những chiếc vây', 'Fins at sea'],
    'mission-light': ['Tìm ánh sáng', 'Find the light'],
    'jelly-9': ['Chín loài sứa', 'Nine jellies'],
    'stamps-50': ['Năm mươi dấu', 'Fifty stamps'],
    'stamps-75': ['Bảy mươi lăm dấu', 'Seventy-five stamps'],
    'ocean-explorer': ['Ocean Explorer', 'Ocean Explorer'],
  },
  problem: {
    corrupt: ['Hộ chiếu đã lưu bị lỗi nên lần này tiến độ chỉ giữ tạm. Bản cũ vẫn còn nguyên.', 'Your saved passport could not be read, so progress is only kept for this visit. The old data is left untouched.'],
    blocked: ['Trình duyệt không cho lưu nên tiến độ chỉ giữ tạm.', 'This browser will not allow saving, so progress is only kept for this visit.'],
    full: ['Máy hết chỗ lưu nên tiến độ chỉ giữ tạm.', 'Storage is full, so progress is only kept for this visit.'],
  },
};
const pick = (pair) => tr(pair[0], pair[1]);
const byId = (id) => SPECIES.find((s) => s.id === id);
const zoneName = (sp) => ZONES.find((z) => z.id === sp.home).name;
const where = (sp) => (sp.room ? tr('Phòng sứa', 'Jelly Gallery') : zoneName(sp));
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

/**
 * onGo(id): đưa người xem tới khu của loài. onOpen/onClose: khóa và mở cuộn trang.
 * soundOn(): có đang bật âm thanh không. thud(): tiếng đóng dấu.
 */
export function createPassport({ onGo, onOpen, onClose, soundOn, thud }) {
  let storage;
  try { storage = window.localStorage; } catch { storage = { getItem() { throw new Error('blocked'); }, setItem() {} }; }

  const pill = h('<button id="pp-pill" type="button"><i aria-hidden="true"></i><span></span></button>');
  const toast = h('<div id="pp-toast" role="status" hidden><img alt=""><p></p><button type="button"></button></div>');
  const page = h('<div id="pp-page" class="pp-layer" role="dialog" aria-modal="true" aria-labelledby="pp-title" hidden></div>');
  const album = h('<div id="pp-album" class="pp-layer" role="dialog" aria-modal="true" aria-labelledby="pp-a-title" hidden></div>');
  document.body.append(pill, toast, page, album);

  const note = (text) => { toast.querySelector('img').hidden = true; toast.querySelector('p').textContent = text; toast.querySelector('button').hidden = true; show(9000); };
  let pending = null;
  const store = createStore(storage, SPECIES.map((s) => s.id), { onProblem: (k) => { pending = k; } });

  let timer = 0, latest = null, newBadges = [];
  function show(ms) {
    toast.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { toast.hidden = true; }, ms);
  }
  function paintToast() {
    if (!latest) return;
    const sp = byId(latest);
    const img = toast.querySelector('img'), button = toast.querySelector('button');
    img.hidden = button.hidden = false;
    img.src = stampSrc(latest);
    toast.querySelector('p').textContent = `${tr('Dấu mới', 'New stamp')}: ${sp.name}`;
    button.textContent = tr('Xem dấu', 'See stamp');
  }
  toast.querySelector('button').addEventListener('click', () => { toast.hidden = true; openPage(latest, { fresh: true }); });

  // ---------------- lớp phủ: nhớ nơi đang đứng và trả tiêu điểm ----------------
  const layers = [];
  function openLayer(el) {
    const at = layers.indexOf(el);
    if (at >= 0) layers.splice(at, 1);
    else el.returnTo = document.activeElement;
    if (!layers.length) onOpen();
    layers.push(el);
    el.hidden = false;
    el.style.zIndex = String(60 + layers.length);
  }
  function closeLayer() {
    const el = layers.pop();
    if (!el) return false;
    el.hidden = true;
    if (!layers.length) onClose();
    el.returnTo?.focus?.({ preventScroll: true });
    return true;
  }
  // phím tắt của đường hầm phải nằm yên khi đang mở hộ chiếu
  addEventListener('keydown', (e) => {
    if (!layers.length) return;
    if (e.key === 'Escape') closeLayer();
    if (e.key === 'Tab') {
      const list = [...layers[layers.length - 1].querySelectorAll('button:not([disabled])')];
      const i = list.indexOf(document.activeElement);
      list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length]?.focus();
      e.preventDefault();
    }
    e.stopImmediatePropagation();
  }, true);

  // ---------------- trang nhận dấu ----------------
  let pageId = null, pageFresh = false;
  function paintPage() {
    if (!pageId) return;
    const sp = byId(pageId);
    const n = store.count(), total = store.total, done = n >= total;
    const badges = pageFresh ? newBadges : [];
    page.innerHTML = `
      <div class="pp-sheet">
        <p class="pp-logo">ORIZIRO</p>
        <h2 id="pp-title">${tr('Hộ chiếu Đại Dương', 'Ocean Passport')}</h2>
        <div class="pp-paper">
          <p class="pp-kicker">${done ? tr('Hoàn thành', 'Complete') : pageFresh ? tr('Dấu mới', 'New stamp') : tr('Dấu đã nhận', 'Collected stamp')}</p>
          <div class="pp-stamp${pageFresh ? ' press' : ''}"><img src="${stampSrc(pageId)}" alt="${tr('Con dấu', 'Stamp')} ${sp.name}"><b aria-hidden="true">✓</b></div>
          <h3>${sp.name}</h3>
          <p class="pp-latin">${sp.latin}</p>
          <p class="pp-zone">${where(sp)}</p>
          <div class="pp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${n}"><i style="width:${(n / total) * 100}%"></i></div>
          <p class="pp-count">${n}/${total} ${tr('dấu', 'stamps')}</p>
          ${badges.map((b) => `<p class="pp-badge">★ ${tr('Huy hiệu mới', 'New badge')}: ${pick(TEXT.badges[b])}</p>`).join('')}
        </div>
        <button type="button" class="pp-main" data-do="close">${tr('Tiếp tục khám phá', 'Continue exploring')} →</button>
        <button type="button" class="pp-link" data-do="album">${tr('Mở album', 'Open the album')}</button>
      </div>`;
  }
  function openPage(id, { fresh = false } = {}) {
    pageId = id;
    pageFresh = fresh;
    paintPage();
    openLayer(page);
    page.querySelector('.pp-main').focus({ preventScroll: true });
    if (fresh && soundOn()) setTimeout(thud, 190);
    pageFresh = fresh;
  }
  page.addEventListener('click', (e) => {
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (act === 'close') closeLayer();
    if (act === 'album') { closeLayer(); openAlbum(); }
  });

  // ---------------- album và chuyến đi ----------------
  let tab = 'stamps', zone = 'all', got = 'all';
  const wrong = new Set();
  const chip = (group, value, label, on) => `<button type="button" data-${group}="${value}" aria-pressed="${on}">${label}</button>`;

  function stampsView() {
    const list = SPECIES.filter((s) => (zone === 'all' || (zone === 'room' ? JELLIES.includes(s.id) : s.home === zone)) && (got === 'all' || store.has(s.id) === (got === 'yes')))
      .sort((a, b) => NUM[a.id] - NUM[b.id]);
    return `
      <div class="pp-filters" role="group" aria-label="${tr('Lọc theo sinh cảnh', 'Filter by habitat')}">
        ${chip('zone', 'all', tr('Mọi khu', 'All areas'), zone === 'all')}
        ${ZONES.map((z) => chip('zone', z.id, z.short, zone === z.id)).join('')}
        ${chip('zone', 'room', tr('Phòng sứa', 'Jelly Gallery'), zone === 'room')}
      </div>
      <div class="pp-filters" role="group" aria-label="${tr('Lọc theo dấu', 'Filter by stamp')}">
        ${chip('got', 'all', tr('Tất cả', 'All'), got === 'all')}
        ${chip('got', 'yes', tr('Đã nhận', 'Collected'), got === 'yes')}
        ${chip('got', 'no', tr('Chưa nhận', 'Missing'), got === 'no')}
      </div>
      <ul class="pp-grid">${list.map((s) => (store.has(s.id)
        ? `<li><button type="button" data-stamp="${s.id}"><img loading="lazy" src="${stampSrc(s.id)}" alt=""><span>${s.name}</span></button></li>`
        : `<li class="empty"><div><i aria-hidden="true">?</i><span>${tr('Chưa có dấu. Tìm ở', 'Not collected. Look in')}: ${where(s)}</span></div></li>`)).join('')}
      </ul>
      ${list.length ? '' : `<p class="pp-none">${tr('Không có dấu nào khớp bộ lọc này.', 'No stamps match this filter.')}</p>`}`;
  }

  function missionsView() {
    return `
      <p class="pp-intro">${tr('Bạn cứ đi tự do. Ba chuyến đi ngắn này là gợi ý thêm: nhận đủ ba dấu và trả lời đúng một câu.', 'Wander as you like. These three short trips are extra ideas: collect three stamps and answer one question.')}</p>
      ${MISSIONS.map((m) => {
        const s = store.mission(m.id);
        const [title, question] = TEXT.missions[m.id][tr('vi', 'en')];
        return `<section class="pp-mission${s.done ? ' done' : ''}">
          <h3>${title}${s.done ? ' <em>★</em>' : ''}</h3>
          <p class="pp-progress">${s.got}/3 ${tr('dấu', 'stamps')}</p>
          <ul>${m.targets.map((id) => `<li class="${store.has(id) ? 'on' : ''}">${store.has(id) ? '✓' : '○'} ${byId(id).name}</li>`).join('')}</ul>
          <button type="button" class="pp-go" data-go="${m.go}">${tr('Đi đến khu', 'Go to the area')}: ${zoneName(byId(m.go))} →</button>
          <p class="pp-q">${question}</p>
          <div class="pp-choices">${m.targets.map((id) => `<button type="button" data-mission="${m.id}" data-choice="${id}" ${s.answered ? 'disabled' : ''} aria-pressed="${s.answered && id === m.answer}">${byId(id).name}</button>`).join('')}</div>
          <p class="pp-answer" role="status">${s.answered
            ? (s.done ? tr('Đúng rồi! Bạn đã hoàn thành chuyến này.', 'Correct! You have finished this trip.') : tr('Đúng rồi! Còn thiếu dấu nữa là xong chuyến.', 'Correct! Collect the remaining stamps to finish.'))
            : wrong.has(m.id) ? tr('Chưa đúng, bạn thử lại nhé.', 'Not quite, try again.') : ''}</p>
        </section>`;
      }).join('')}`;
  }

  function badgesView() {
    const have = new Set(store.badges);
    return `<ul class="pp-badges">${BADGES.map((b) => `<li class="${have.has(b) ? 'on' : ''}"><i aria-hidden="true">★</i><span>${pick(TEXT.badges[b])}</span><small>${have.has(b) ? tr('Đã nhận', 'Earned') : tr('Chưa nhận', 'Not yet')}</small></li>`).join('')}</ul>`;
  }

  function paintAlbum() {
    const n = store.count(), total = store.total;
    const top = album.querySelector('.pp-scroll')?.scrollTop || 0;
    album.innerHTML = `
      <div class="pp-head">
        <div><h2 id="pp-a-title">${tr('Hộ chiếu Đại Dương', 'Ocean Passport')}</h2><p>${n >= total ? tr('Hoàn thành', 'Complete') + ' · ' : ''}${n}/${total} ${tr('dấu', 'stamps')}</p></div>
        <div class="pp-tabs" role="group">
          ${chip('tab', 'stamps', tr('Dấu', 'Stamps'), tab === 'stamps')}
          ${chip('tab', 'missions', tr('Chuyến đi', 'Trips'), tab === 'missions')}
          ${chip('tab', 'badges', tr('Huy hiệu', 'Badges'), tab === 'badges')}
        </div>
        <button type="button" class="pp-x" data-do="close" aria-label="${tr('Đóng hộ chiếu', 'Close the passport')}">✕</button>
      </div>
      <div class="pp-scroll">${tab === 'stamps' ? stampsView() : tab === 'missions' ? missionsView() : badgesView()}</div>`;
    album.querySelector('.pp-scroll').scrollTop = top;
  }
  function openAlbum(next) {
    if (next) tab = next;
    toast.hidden = true;
    paintAlbum();
    openLayer(album);
    album.querySelector('.pp-x').focus({ preventScroll: true });
  }
  album.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.do === 'close') return closeLayer();
    if (d.stamp) return openPage(d.stamp);
    if (d.go) { while (closeLayer()); return onGo(d.go); }
    let again = null;
    if (d.tab) { tab = d.tab; again = `[data-tab="${tab}"]`; album.querySelector('.pp-scroll').scrollTop = 0; }
    else if (d.zone) { zone = d.zone; again = `[data-zone="${zone}"]`; }
    else if (d.got) { got = d.got; again = `[data-got="${got}"]`; }
    else if (d.mission) {
      const result = store.answer(d.mission, d.choice);
      if (result.correct) wrong.delete(d.mission); else wrong.add(d.mission);
      again = `[data-mission="${d.mission}"][data-choice="${d.choice}"]`;
    } else return;
    paintAlbum();
    paintPill();
    album.querySelector(again)?.focus({ preventScroll: true });
  });

  // ---------------- nút đếm ----------------
  function paintPill() {
    const n = store.count(), total = store.total;
    pill.querySelector('span').textContent = `${tr('Hộ chiếu', 'Passport')} ${n}/${total}`;
    pill.setAttribute('aria-label', tr(`Mở hộ chiếu, đã có ${n} trên ${total} dấu`, `Open the passport, ${n} of ${total} stamps`));
  }
  pill.addEventListener('click', () => openAlbum());

  onLang(() => {
    paintPill();
    if (!toast.hidden) paintToast();
    if (!page.hidden) paintPage();
    if (!album.hidden) paintAlbum();
  });
  if (pending) note(pick(TEXT.problem[pending]));

  return {
    store,
    get isOpen() { return layers.length > 0; },
    openAlbum, openPage,
    /** Người xem chủ động chạm một con hoặc mở hồ sơ của nó. */
    collect(id) {
      const result = store.collect(id);
      if (!result) return false;
      latest = id;
      newBadges = result.badges;
      paintPill();
      paintToast();
      show(7000);
      if (pending) { setTimeout(() => note(pick(TEXT.problem[pending])), 7200); }
      return true;
    },
    stampSrc,
  };
}
