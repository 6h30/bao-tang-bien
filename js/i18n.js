// Hai ngôn ngữ. Tiếng Việt viết sẵn trong index.html và các tệp js, tiếng Anh đặt kèm bên cạnh.
// Chữ cố định trong index.html: gắn data-i18n="khóa" rồi thêm câu tiếng Anh vào bảng PAGE dưới đây.
const KEY = 'bien-lang';
const valid = (l) => l === 'vi' || l === 'en';
const asked = new URLSearchParams(location.search).get('lang');
let saved = null;
try { saved = localStorage.getItem(KEY); } catch { /* chế độ riêng tư */ }

// ưu tiên: link có ?lang= → lần chọn trước → ngôn ngữ của máy
export let lang = valid(asked) ? asked : valid(saved) ? saved
  : (navigator.language || '').toLowerCase().startsWith('vi') ? 'vi' : 'en';
export const tr = (vi, en) => (lang === 'en' ? en : vi);

const listeners = [];
export function onLang(fn) { listeners.push(fn); fn(); }
export function setLang(next) {
  if (!valid(next) || next === lang) return;
  lang = next;
  try { localStorage.setItem(KEY, lang); } catch { /* chế độ riêng tư */ }
  const url = new URL(location.href);
  url.searchParams.set('lang', lang);
  history.replaceState(history.state, '', url);
  listeners.forEach((fn) => fn());
}

const PAGE = {
  title: 'The Sea Tunnel · Museum of Oceanography',
  seaAria: 'A glass tunnel under the sea, with animals swimming around it',
  museum: 'Museum of Oceanography',
  heading: 'The <em>Sea</em> Tunnel',
  sub: 'The sea does not hold still to be looked at. Walk very slowly, look for a long while, and stop beside whatever makes you curious.',
  enter: 'Step into the sea',
  draft: 'Preview version · Facts are awaiting the museum’s review',
  brand: 'The Sea Tunnel',
  openTank: 'Mini tank',
  openCatalog: 'Species',
  passportName: 'Passport',
  roomName: 'Jelly Gallery',
  roomExit: '← Back to the tunnel',
  roomNote: 'A themed exhibit: in the sea these nine do not all live in the same place. Swipe sideways to look around the room.',
  jellyTurn: '✧ Side path to the Jelly Gallery',
  railAria: 'Water zones',
  hintDesk: 'Scroll to move forward · Drag to look around · Click an animal to see it up close',
  hintTouch: 'Swipe up to walk · Swipe sideways to look · Tap to see up close',
  focusDesk: 'Drag to circle · Scroll to zoom · Esc to go back',
  focusTouch: 'Drag to circle · Pinch to zoom',
  dockAria: 'Choose a species to watch',
  backAria: 'Back to the tunnel',
  size: 'Size',
  depth: 'Depth',
  food: 'Diet',
  iucn: 'Status (IUCN)',
  watch: 'Watch for',
  more: 'Did you know',
  another: 'Follow another one',
  prev: '← Previous',
  next: 'Next →',
  catalogTitle: 'Species guide',
  sortAria: 'Sort by',
  byHome: 'By habitat',
  byGroup: 'By animal group',
  byStatus: 'By conservation status',
  catalogClose: 'Close the species guide',
  tankTitle: 'Your mini tank',
  waterAria: 'Water type',
  fresh: 'Freshwater',
  salt: 'Saltwater',
  tankClose: 'Close the tank',
  tankAria: 'A small fish tank you arrange yourself',
  tankHint: 'Tap the water to feed · Tap a fish to meet it · Drag plants and rocks to rearrange',
  oxygen: 'Oxygen',
  room: 'Swim room',
  shelter: 'Hiding spots',
  tankNote: 'This is a simple model to get you started, not a real fishkeeping formula. Freshwater and saltwater fish cannot live together, so each has its own tank.',
  tankReset: 'Reset this tank',
  trayAria: 'Item tray',
  tabFish: 'Add fish',
  tabDecor: 'Plants & rocks',
  tabBack: 'Backdrop',
  ending: 'Past the deepest water,<br>we come home to where the river meets the sea.',
  endingHint: 'Keep scrolling to surface',
  restart: 'Back to the mangroves',
  endingTank: 'Build your own mini tank',
  fallback: 'This page needs a browser with WebGL. Try the latest Chrome, Edge or Safari.',
};

// bản app (iOS, Android) thay vài chữ riêng của nó trước khi trang đọc bảng này
Object.assign(PAGE, globalThis.APP_PAGE);

// bản tiếng Việt lấy thẳng từ trang lúc mới mở, nên không phải chép lại hai lần
const texts = [...document.querySelectorAll('[data-i18n]')].map((el) => ({ el, key: el.dataset.i18n, vi: el.innerHTML }));
const arias = [...document.querySelectorAll('[data-i18n-aria]')].map((el) => ({ el, key: el.dataset.i18nAria, vi: el.getAttribute('aria-label') }));
const viTitle = document.title;

onLang(() => {
  document.documentElement.lang = lang;
  document.title = tr(viTitle, PAGE.title);
  for (const { el, key, vi } of texts) el.innerHTML = tr(vi, PAGE[key]);
  for (const { el, key, vi } of arias) el.setAttribute('aria-label', tr(vi, PAGE[key]));
  for (const b of document.querySelectorAll('[data-lang-toggle]')) b.setAttribute('aria-label', tr('Switch to English', 'Chuyển sang tiếng Việt'));
});

for (const b of document.querySelectorAll('[data-lang-toggle]')) b.addEventListener('click', () => setLang(lang === 'vi' ? 'en' : 'vi'));
