// Nội dung và cách phân loại. Đây là chỗ sửa chữ, đổi loài, đổi vị trí dọc đường hầm.
//
// Cách xếp: một trục đi và hai lớp lọc.
//   - Trục đi (home)   : NƠI SỐNG, từ bờ ra vực sâu. Quyết định thứ tự trong đường hầm.
//   - Lớp lọc (group)  : NHÓM SINH VẬT, theo phân loại sinh học.
//   - Lớp lọc (status) : MỨC BẢO TỒN theo Sách Đỏ IUCN.
// Mỗi loài chỉ có MỘT nơi sống chính, kể cả khi ngoài đời nó đi qua nhiều nơi.
//
// z: vị trí trong đường hầm (số càng âm càng sâu vào trong).
// Số liệu là bản nháp, cần người của bảo tàng duyệt lại trước khi công bố.

import { lang, onLang } from './i18n.js';
import { EN } from './species-en.js';
import { MORE } from './species-more.js';

export const ZONES = [
  { id: 'ngap-man', name: 'Rừng ngập mặn', short: 'Ngập mặn', from: 0, note: 'Cửa sông nước lợ, rễ cây đan nhau làm nơi ương con cho biển.' },
  { id: 'ven-bo', name: 'Ven bờ & cỏ biển', short: 'Ven bờ', from: -70, note: 'Nước nông, nhiều nắng, cỏ biển mọc thành thảm.' },
  { id: 'ran', name: 'Rạn san hô', short: 'San hô', from: -136, note: 'Khu phố đông đúc và nhiều màu sắc nhất của biển.' },
  { id: 'khoi', name: 'Biển khơi', short: 'Biển khơi', from: -222, note: 'Nước mênh mông, không có đáy để trốn.' },
  { id: 'sau', name: 'Biển sâu', short: 'Biển sâu', from: -274, note: 'Từ 200 m trở xuống, ánh nắng gần như không tới.' },
];

export const GROUPS = [
  { id: 'xuong', name: 'Cá xương', note: 'Bộ xương cứng, thở bằng mang có nắp che.' },
  { id: 'sun', name: 'Cá sụn', note: 'Cá mập và cá đuối, bộ xương bằng sụn.' },
  { id: 'bo-sat', name: 'Bò sát biển', note: 'Thở bằng phổi nên phải ngoi lên lấy hơi.' },
  { id: 'giap-xac', name: 'Giáp xác', note: 'Vỏ cứng bọc ngoài, chân phân đốt.' },
  { id: 'sua', name: 'Sứa', note: 'Không xương sống, thân trong và mềm.' },
  { id: 'than-mem', name: 'Thân mềm', note: 'Mực, bạch tuộc, ốc và trai, cơ thể mềm, nhiều loài mang vỏ cứng.' },
  { id: 'da-gai', name: 'Da gai', note: 'Sao biển và họ hàng, cơ thể tỏa đều từ tâm.' },
  { id: 'thu', name: 'Thú biển', note: 'Thở bằng phổi và nuôi con bằng sữa.' },
  { id: 'san-ho', name: 'San hô & hải quỳ', note: 'Những con vật nhỏ xíu sống thành tập đoàn, nhiều loài dựng nên cả một rạn.' },
  { id: 'bam', name: 'Sinh vật bám đáy', note: 'Bọt biển, giun ống và tảo bẹ: bám yên một chỗ, đợi dòng nước mang thức ăn tới.' },
];

export const STATUS = {
  EN: { label: 'Nguy cấp (EN)', color: '#ff8f7a' },
  VU: { label: 'Sẽ nguy cấp (VU)', color: '#f3c969' },
  LC: { label: 'Ít quan ngại (LC)', color: '#6fd6a0' },
  CR: { label: 'Cực kỳ nguy cấp (CR)', color: '#ff6f61' },
  NT: { label: 'Sắp bị đe dọa (NT)', color: '#c9dc7a' },
  DD: { label: 'Thiếu dữ liệu (DD)', color: '#a9c1d6' },
  NE: { label: 'Chưa được đánh giá (NE)', color: '#a9c1d6' },
  VAR: { label: 'Khác nhau tùy loài', color: '#a9c1d6' },
  UNK: { label: 'Chưa rõ, cần tra lại', color: '#a9c1d6' },
};

export const STATUS_GROUPS = [
  { id: 'can', name: 'Cần được bảo vệ', note: 'Nguy cấp và sẽ nguy cấp.', has: ['CR', 'EN', 'VU'] },
  { id: 'it', name: 'Hiện ít đáng lo', note: 'Vẫn cần giữ gìn nơi sống.', has: ['NT', 'LC'] },
  { id: 'chua', name: 'Chưa đủ thông tin chung', note: 'Chưa được đánh giá, chưa tra được, hoặc là cả một họ nhiều loài.', has: ['DD', 'NE', 'VAR', 'UNK'] },
];

// Thứ tự trong mảng này chính là thứ tự đi trong đường hầm.
export const SPECIES = [
  // ---------- rừng ngập mặn ----------
  {
    id: 'thoi-loi', home: 'ngap-man', group: 'xuong', z: -20, dot: '#b8a05a',
    name: 'Cá thòi lòi', other: 'Giant mudskipper', latin: 'Periophthalmodon schlosseri',
    lead: 'Loài cá thích ở trên cạn: chúng chống đôi vây ngực mà trườn trên bãi bùn, đôi mắt lồi nằm cao trên đỉnh đầu.',
    size: 'Dài tối đa khoảng 27 cm', depth: 'Bãi bùn và mép nước', food: 'Cua nhỏ, côn trùng và giun', status: 'LC',
    watch: 'Thỉnh thoảng cá bật nhảy một cái, rồi lại nằm yên ngó nghiêng chung quanh.',
    more: 'Cá đào hang trong bùn và ngậm từng ngụm không khí mang xuống hang cho trứng được thở.',
  },
  {
    id: 'mang-ro', home: 'ngap-man', group: 'xuong', z: -38, dot: '#e6eee6',
    name: 'Cá mang rổ', other: 'Cá cung thủ · Banded archerfish', latin: 'Toxotes jaculatrix',
    lead: 'Tay thiện xạ của rừng ngập mặn: cá phun một tia nước lên khỏi mặt sông, bắn rơi côn trùng đang đậu trên lá.',
    size: 'Dài tối đa khoảng 30 cm', depth: 'Sát mặt nước', food: 'Côn trùng và sinh vật nhỏ', status: 'LC',
    watch: 'Đợi một lát, bạn sẽ thấy tia nước bắn lên khỏi mặt nước.',
    more: 'Cá ép lưỡi lên vòm miệng thành một cái ống, rồi khép nắp mang thật nhanh để đẩy nước đi.',
  },
  {
    id: 'cua-bien', home: 'ngap-man', group: 'giap-xac', z: -54, dot: '#7fa35a',
    name: 'Cua biển', other: 'Cua bùn xanh · Green mud crab', latin: 'Scylla paramamosain',
    lead: 'Con cua quen thuộc trên mâm cơm miền biển, sống giữa bùn và rễ cây, mang đôi càng to khỏe.',
    size: 'Mai rộng thường 15 – 18 cm', depth: 'Vùng triều và nước nông', food: 'Ốc, hến và giáp xác nhỏ', status: 'UNK',
    watch: 'Cua bò ngang từng đoạn, dừng lại, rồi lại nhấc càng lên.',
    more: 'Nghiên cứu ở đồng bằng sông Cửu Long cho thấy cua con định cư ở bìa rừng phía biển và phần lớn ở lại quanh khoảng rừng đó.',
  },
  // ---------- ven bờ & cỏ biển ----------
  {
    id: 'ca-ngua', home: 'ven-bo', group: 'xuong', z: -86, dot: '#d9a441',
    name: 'Cá ngựa đen', other: 'Spotted seahorse', latin: 'Hippocampus kuda',
    lead: 'Chú cá có chiếc đầu giống đầu ngựa, bơi đứng và hay quấn đuôi vào ngọn cỏ để khỏi bị nước cuốn đi.',
    size: 'Dài tối đa khoảng 30 cm', depth: 'Thường 0 – 8 m', food: 'Giáp xác tí hon', status: 'VU',
    watch: 'Chiếc vây nhỏ trên lưng rung liên tục, còn thân gần như đứng yên.',
    more: 'Ở cá ngựa, con đực mới là bên mang trứng trong chiếc túi dưới bụng đuôi.',
  },
  {
    id: 'vich', home: 'ven-bo', group: 'bo-sat', z: -106, dot: '#8fb06a',
    name: 'Vích', other: 'Rùa xanh · Green turtle', latin: 'Chelonia mydas',
    lead: 'Loài rùa biển hiền lành, khi trưởng thành chủ yếu ăn cỏ biển và tảo. Ở Việt Nam, Côn Đảo là nơi vích lên bãi đẻ trứng nhiều nhất.',
    size: 'Mai dài khoảng 1 m', depth: 'Thường ở vùng ven bờ nông', food: 'Cỏ biển và tảo', status: 'LC',
    watch: 'Hai chân trước quạt chậm rãi như đôi cánh, trông như đang bay trong nước.',
    more: 'Năm 2025, IUCN chuyển vích từ "Nguy cấp" sang "Ít quan ngại" nhờ nhiều thập kỷ bảo vệ. Một số quần thể trong từng vùng vẫn đang bị đe dọa.',
  },
  {
    id: 'sua-trang', home: 'ven-bo', group: 'sua', z: -124, dot: '#d9b8ff',
    name: 'Sứa trăng', other: 'Moon jellyfish', latin: 'Aurelia aurita',
    lead: 'Chúng không có não, tim hay xương, cơ thể gần như toàn là nước, vậy mà đã trôi trong đại dương từ rất lâu đời.',
    size: 'Đường kính 25 – 40 cm', depth: 'Chủ yếu ven bờ', food: 'Sinh vật phù du', status: 'NE',
    watch: 'Chiếc dù co bóp nhịp nhàng để đẩy cơ thể đi từng đoạn ngắn.',
    more: 'Bốn vòng tròn hình móng ngựa nhìn thấy giữa thân là cơ quan sinh sản của sứa.',
  },
  // ---------- rạn san hô ----------
  {
    id: 'khoang-co', home: 'ran', group: 'xuong', z: -148, dot: '#ff7a1f',
    name: 'Cá khoang cổ', other: 'Cá hề · Ocellaris clownfish', latin: 'Amphiprion ocellaris',
    lead: 'Chú cá nhỏ nhắn này sống ngay giữa những xúc tu của hải quỳ. Lớp nhầy trên da giúp chúng không bị chích, còn hải quỳ thì có thêm người dọn dẹp và canh giữ.',
    size: 'Dài khoảng 11 cm', depth: '1 – 15 m', food: 'Sinh vật phù du và tảo', status: 'LC',
    watch: 'Chúng bơi lắc lư và hiếm khi rời xa ngôi nhà hải quỳ của mình.',
    more: 'Cả đàn con lúc đầu đều là cá đực. Khi cá cái đầu đàn mất đi, con đực lớn nhất sẽ chuyển thành cá cái.',
  },
  {
    id: 'duoi-gai', home: 'ran', group: 'xuong', z: -168, dot: '#1f6bff',
    name: 'Cá đuôi gai xanh', other: 'Blue tang', latin: 'Paracanthurus hepatus',
    lead: 'Thân cá xanh thẫm, có một mảng đen uốn cong như bảng pha màu và chiếc đuôi vàng rực rỡ.',
    size: 'Dài tối đa khoảng 30 cm', depth: '2 – 40 m', food: 'Sinh vật phù du và tảo', status: 'LC',
    watch: 'Cả nhóm đổi hướng gần như cùng một lúc khi lượn quanh rạn.',
    more: 'Sát gốc đuôi có một chiếc gai sắc bén. Bình thường gai nằm gọn, khi bị đe dọa cá mới giương nó ra.',
  },
  {
    id: 'napoleon', home: 'ran', group: 'xuong', z: -188, dot: '#2fbfa5',
    name: 'Cá bàng chài vân sóng', other: 'Cá Napoleon · Humphead wrasse', latin: 'Cheilinus undulatus',
    lead: 'Một trong những loài cá lớn nhất trên rạn san hô, dễ nhận ra nhờ đôi môi dày và chiếc bướu trên trán.',
    size: 'Có thể dài tới 2 m', depth: 'Chủ yếu 2 – 60 m', food: 'Ốc, cua, cầu gai và sao biển', status: 'EN',
    watch: 'Chúng bơi thong thả, chủ yếu chèo bằng đôi vây ngực.',
    more: 'Cá càng lớn tuổi thì bướu trán càng rõ. Một số con cái về sau chuyển thành con đực.',
  },
  {
    id: 'ca-map', home: 'ran', group: 'sun', z: -210, dot: '#9aa7ad',
    name: 'Cá mập vây đen', other: 'Blacktip reef shark', latin: 'Carcharhinus melanopterus',
    lead: 'Loài cá mập rạn có chóp vây đen nổi bật. Chúng khá nhút nhát và thường tránh xa con người.',
    size: 'Dài khoảng 1,6 m', depth: 'Thường ở vùng nước rất nông', food: 'Cá nhỏ, mực và giáp xác', status: 'VU',
    watch: 'Chiếc đuôi quẫy đều đặn, thân gần như không lúc nào dừng lại.',
    more: 'Lưng sẫm và bụng trắng giúp cá khó bị phát hiện khi nhìn từ trên xuống cũng như từ dưới lên.',
  },
  // ---------- biển khơi ----------
  {
    id: 'ca-trich', home: 'khoi', group: 'xuong', z: -234, dot: '#cfe6f2',
    name: 'Cá trích xương', other: 'Goldstripe sardinella', latin: 'Sardinella gibbosa',
    lead: 'Từng con thì nhỏ bé, nhưng hàng trăm con xoay thành một khối lấp lánh khiến kẻ săn mồi khó chọn được mục tiêu.',
    size: 'Dài khoảng 15 cm', depth: '10 – 70 m', food: 'Sinh vật phù du', status: 'LC',
    watch: 'Cả đàn xoay tròn như một cơ thể lớn mà không con nào va vào con nào.',
    more: 'Dọc hai bên thân cá có "đường bên", giúp chúng cảm nhận chuyển động của nước và của những con bơi cạnh mình.',
  },
  {
    id: 'nang-hai', home: 'khoi', group: 'sun', z: -258, dot: '#5c78c9',
    name: 'Cá nạng hải', other: 'Cá đuối manta · Oceanic manta ray', latin: 'Mobula birostris',
    lead: 'Loài cá đuối khổng lồ của biển khơi, lướt đi nhẹ nhàng bằng đôi cánh rộng hơn cả một căn phòng.',
    size: 'Sải cánh tới khoảng 7 m', depth: 'Từ mặt nước tới khoảng 1.000 m', food: 'Động vật phù du, lọc qua khe mang', status: 'EN',
    watch: 'Hãy xoay góc nhìn xuống dưới bụng: những đốm đen trên nền trắng nằm ở đó.',
    more: 'Mỗi con có một bộ đốm bụng riêng biệt, các nhà nghiên cứu dùng nó để nhận mặt từng cá thể.',
  },
  // ---------- biển sâu ----------
  {
    id: 'den-long', home: 'sau', group: 'xuong', z: -288, dot: '#57e6ff',
    name: 'Cá đèn lồng', other: 'Lanternfish · khoảng 250 loài', latin: 'Họ Myctophidae',
    lead: 'Những chú cá bé nhỏ mang theo hàng đốm sáng dọc bụng và hai bên thân, lấp lánh giữa vùng nước tối.',
    size: 'Phần lớn dưới 20 cm', depth: 'Ban ngày 300 – 1.500 m', food: 'Động vật phù du', status: 'VAR',
    watch: 'Hàng đốm sáng dưới bụng giúp cá xóa bóng mình khi bị nhìn từ bên dưới lên.',
    more: 'Đêm xuống, nhiều loài bơi ngược lên gần mặt nước để kiếm ăn rồi lại lặn sâu trước khi trời sáng.',
  },
  {
    id: 'can-cau', home: 'sau', group: 'xuong', z: -311, dot: '#b07a8c',
    name: 'Cá cần câu biển sâu', other: 'Humpback anglerfish', latin: 'Melanocetus johnsonii',
    lead: 'Cá cái mang trên trán một chiếc "cần câu" có đầu phát sáng, đung đưa để dụ con mồi tới gần cái miệng rộng.',
    size: 'Con cái khoảng 18 cm, con đực khoảng 3 cm', depth: 'Thường 100 – 1.500 m', food: 'Cá và giáp xác', status: 'LC',
    watch: 'Cá gần như đứng yên chờ đợi, chỉ có đốm sáng trên đầu cần chập chờn.',
    more: 'Chiếc cần thật ra là một tia vây lưng đã biến đổi hình dạng.',
  },
];

// loài 15–100: số liệu và hai thứ tiếng nằm trong species-more.js, chen vào đúng thứ tự đi trong đường hầm
for (const { en, ...sp } of MORE) { SPECIES.push(sp); EN.species[sp.id] = en; }
SPECIES.sort((a, b) => b.z - a.z);

// đổi ngôn ngữ thì thay chữ ngay trên các mảng ở trên, nơi nào đang dùng cũng thấy theo
const TABLES = [[ZONES, EN.zones], [GROUPS, EN.groups], [STATUS_GROUPS, EN.statusGroups], [SPECIES, EN.species],
  [Object.entries(STATUS).map(([id, st]) => Object.assign(st, { id })), Object.fromEntries(Object.entries(EN.status).map(([id, label]) => [id, { label }]))]];
const SWAPS = TABLES.flatMap(([list, en]) => list.map((item) => ({
  item, en: en[item.id], vi: Object.fromEntries(Object.keys(en[item.id]).map((k) => [k, item[k]])),
})));
onLang(() => { for (const { item, en, vi } of SWAPS) Object.assign(item, lang === 'en' ? en : vi); });
