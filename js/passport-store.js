// Phần lõi của hộ chiếu: lưu tem, huy hiệu, chuyến đi. Không đụng tới màn hình nên thử được bằng Node.
export const KEY = 'oriziro-passport';
export const VERSION = 1;

export const MISSIONS = [
  { id: 'reef-colours', targets: ['duoi-gai-vang', 'thien-than-hoang-de', 'trang-nguyen'], answer: 'trang-nguyen', go: 'duoi-gai-vang' },
  { id: 'fins', targets: ['nang-hai', 'dau-bua', 'mat-trang'], answer: 'dau-bua', go: 'dau-bua' },
  { id: 'light', targets: ['den-long', 'can-cau', 'ca-mat-ong'], answer: 'can-cau', go: 'ca-mat-ong' },
];
export const JELLIES = ['sua-trang', 'sua-tam-ma', 'sua-den', 'sua-soc-tim', 'sua-bom-su-tu', 'sua-dom-trang', 'sua-up-nguoc', 'sua-pha-le', 'sua-bong-ma'];
// mốc theo số dấu: 50 và 75 là huy hiệu giữa đường, đủ 100 là Ocean Explorer
export const BADGES = [...MISSIONS.map((m) => 'mission-' + m.id), 'jelly-9', 'stamps-50', 'stamps-75', 'ocean-explorer'];

const fresh = () => ({ version: VERSION, collectedIds: [], firstSeenAt: {}, badgeIds: [], missionProgress: {} });
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isValid = (d) => isObject(d) && d.version === VERSION && Array.isArray(d.collectedIds)
  && isObject(d.firstSeenAt) && Array.isArray(d.badgeIds) && isObject(d.missionProgress);

/**
 * storage: localStorage hoặc bản giả khi thử. ids: các loài đang bật (mẫu số của hộ chiếu).
 * onProblem('corrupt' | 'blocked' | 'full'): báo một lần khi phải chuyển sang bộ nhớ tạm.
 */
export function createStore(storage, ids, { onProblem = () => {}, now = () => new Date().toISOString() } = {}) {
  const valid = new Set(ids);
  let data = fresh(), memoryOnly = false, problem = null;

  function fail(kind) {
    memoryOnly = true;
    if (!problem) { problem = kind; onProblem(kind); }
  }

  try {
    const raw = storage.getItem(KEY);
    if (raw !== null && raw !== undefined) {
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch { /* hỏng: giữ nguyên bản gốc, không ghi đè */ }
      if (isValid(parsed)) data = parsed;
      else fail('corrupt');
    }
  } catch {
    fail('blocked');
  }

  function save() {
    if (memoryOnly) return;
    try { storage.setItem(KEY, JSON.stringify(data)); } catch { fail('full'); }
  }

  const has = (id) => data.collectedIds.includes(id);
  // chỉ đếm id đang có trong danh sách; id lạ vẫn được giữ trong dữ liệu
  const count = () => new Set(data.collectedIds.filter((id) => valid.has(id))).size;
  const total = valid.size;

  const mission = (id) => {
    const m = MISSIONS.find((x) => x.id === id);
    const got = m.targets.filter(has).length;
    const answered = data.missionProgress[id]?.answered === true;
    return { ...m, got, answered, done: got === m.targets.length && answered };
  };

  // huy hiệu đã trao thì không bao giờ rút lại, kể cả khi về sau thêm loài
  function award() {
    const due = MISSIONS.filter((m) => mission(m.id).done).map((m) => 'mission-' + m.id);
    if (JELLIES.every((id) => valid.has(id) && has(id))) due.push('jelly-9');
    if (total >= 50 && count() >= 50) due.push('stamps-50');
    if (total >= 75 && count() >= 75) due.push('stamps-75');
    if (total >= 100 && count() === total) due.push('ocean-explorer');
    const added = due.filter((id) => !data.badgeIds.includes(id));
    data.badgeIds.push(...added);
    return added;
  }

  return {
    has, count, total, mission,
    get problem() { return problem; },
    get badges() { return [...data.badgeIds]; },
    firstSeen: (id) => data.firstSeenAt[id],
    /** Nhận một dấu. Trả về null nếu không có gì mới, hoặc { badges } vừa đạt. */
    collect(id) {
      if (!valid.has(id) || has(id)) return null;
      data.collectedIds.push(id);
      data.firstSeenAt[id] = now();
      const badges = award();
      save();
      return { badges };
    },
    /** Trả lời câu hỏi của một chuyến đi. Sai thì được thử lại. */
    answer(missionId, choice) {
      const m = MISSIONS.find((x) => x.id === missionId);
      if (!m || choice !== m.answer) return { correct: false, badges: [] };
      data.missionProgress[missionId] = { ...data.missionProgress[missionId], answered: true };
      const badges = award();
      save();
      return { correct: true, badges };
    },
  };
}
