// Chỗ đứng và kích thước hiển thị của 36 loài thêm vào. Kích thước là cỡ vẽ trong cảnh, không phải cỡ thật.
// z: dọc đường hầm · side: phải 1, trái -1 · r: cách tim đường hầm theo phương ngang · y: cao hơn tim
// move: swim, school, hover, glide, surface (gần mặt nước), stand (đứng trên mỏm đá, cát, bùn)
// wave: kiểu uốn hình (xem sprites.js)
export const LAYOUT = {
  'chinh-vuon': { group: 'xuong', dot: '#e8e2c4', z: -140, side: -1, r: 6.4, move: 'stand', base: 'sand', size: 1.9, count: 2, wave: 'sway' },
  'bach-tuoc-dua': { group: 'than-mem', dot: '#d9804a', z: -153, side: 1, r: 5.9, move: 'stand', base: 'sand', size: 1.3, count: 1, wave: 'arms' },
  'bo-bien': { group: 'thu', dot: '#b9b4a8', z: -76, side: 1, r: 8.4, y: -0.4, move: 'swim', size: 3.4, count: 2, speed: 0.08, wave: 'fluke' },
  'ca-map-voi': { group: 'sun', dot: '#6f93c4', z: -226, side: -1, r: 10.5, y: 1.2, move: 'swim', size: 7, count: 1, speed: 0.07, wave: 'fish' },
  'ca-mat-ong': { group: 'xuong', dot: '#7fe0a0', z: -278, side: 1, r: 6.3, y: 0.3, move: 'hover', size: 1.3, count: 2, wave: 'fish' },
  'muc-ma-ca-rong': { group: 'than-mem', dot: '#d0627a', z: -283, side: -1, r: 6.3, y: 0.7, move: 'hover', size: 1.4, count: 2, wave: 'arms' },
  'duoi-gai-vang': { group: 'xuong', dot: '#ffd531', z: -197, side: 1, r: 6.6, y: 1.4, move: 'school', size: 0.75, count: 6, wave: 'fish' },
  'thien-than-hoang-de': { group: 'xuong', dot: '#5aa7ff', z: -157, side: -1, r: 6.4, y: 0.6, move: 'swim', size: 1.2, count: 2, wave: 'fish' },
  'buom-mo-dai': { group: 'xuong', dot: '#ffe14d', z: -163, side: 1, r: 6.3, y: 1.7, move: 'swim', size: 0.95, count: 3, wave: 'fish' },
  'thu-lu': { group: 'xuong', dot: '#f2e27a', z: -182, side: 1, r: 6.4, y: 0, move: 'swim', size: 1.05, count: 3, wave: 'fish' },
  'trang-nguyen': { group: 'xuong', dot: '#ff8a3c', z: -177, side: -1, r: 5.8, y: -0.4, move: 'hover', size: 0.85, count: 2, wave: 'fish' },
  'mao-tien': { group: 'xuong', dot: '#e8604a', z: -193, side: -1, r: 6.2, y: 0.2, move: 'hover', size: 1.3, count: 2, wave: 'fish' },
  'dau-bua': { group: 'sun', dot: '#9fb6c9', z: -230, side: 1, r: 8.8, y: 0.2, move: 'swim', size: 4, count: 2, speed: 0.11, wave: 'fish' },
  'mat-trang': { group: 'xuong', dot: '#b8d0e4', z: -252, side: 1, r: 8, y: -0.2, move: 'hover', size: 2.5, count: 1, wave: 'glide' },
  'heo-mui-chai': { group: 'thu', dot: '#9cc4dc', z: -238, side: -1, r: 7.6, y: 5.6, move: 'surface', size: 2.8, count: 3, speed: 0.2, wave: 'fluke' },
  'voi-lung-gu': { group: 'thu', dot: '#8fa8c8', z: -248, side: -1, r: 11.5, y: 5.2, move: 'surface', size: 8, count: 1, speed: 0.06, wave: 'fluke' },
  'ngu-vay-vang': { group: 'xuong', dot: '#f7d046', z: -243, side: 1, r: 7.6, y: 1.8, move: 'school', size: 1.7, count: 5, speed: 0.3, wave: 'fish' },
  'co-buom': { group: 'xuong', dot: '#4f8dff', z: -262, side: 1, r: 8.2, y: 2.6, move: 'swim', size: 3.2, count: 2, speed: 0.2, wave: 'fish' },
  'cong-do': { group: 'giap-xac', dot: '#ff6a4c', z: -46, side: -1, r: 5.7, move: 'stand', base: 'mud', size: 1.3, count: 2, wave: 'claw', walk: 0.45 },
  'sao-socola': { group: 'da-gai', dot: '#ff9d45', z: -116, side: -1, r: 5.8, move: 'stand', base: 'sand', size: 1.05, count: 2, wave: 'still', walk: 0.12 },
  'trai-tai-tuong': { group: 'than-mem', dot: '#35c9b4', z: -173, side: 1, r: 6.3, move: 'stand', base: 'rock', size: 1.9, count: 1, wave: 'mantle' },
  'duoi-dom-xanh': { group: 'sun', dot: '#6cc3ff', z: -201, side: -1, r: 7, y: -0.8, move: 'glide', size: 1.9, count: 2, wave: 'glide' },
  'oc-anh-vu': { group: 'than-mem', dot: '#e8a06a', z: -205, side: 1, r: 6.2, y: 0.4, move: 'hover', size: 1.1, count: 2, wave: 'still' },
  'bach-tuoc-dom-xanh': { group: 'than-mem', dot: '#ffd23c', z: -214, side: -1, r: 5.8, move: 'stand', base: 'rock', size: 1.2, count: 1, wave: 'arms', walk: 0.2 },
  'rang-nanh': { group: 'xuong', dot: '#c98a5a', z: -294, side: 1, r: 6, y: 0.6, move: 'hover', size: 1.05, count: 3, wave: 'fish' },
  'riu-bac': { group: 'xuong', dot: '#cfd8ff', z: -300, side: -1, r: 6.2, y: 0.9, move: 'school', size: 0.7, count: 6, wave: 'fish' },
  'bo-bien-khong-lo': { group: 'giap-xac', dot: '#d2b8e0', z: -306, side: 1, r: 5.9, move: 'stand', base: 'rock', size: 1.5, count: 2, wave: 'still', walk: 0.25 },
  'rua-da': { group: 'bo-sat', dot: '#9db4c8', z: -268, side: -1, r: 7.6, y: 1.2, move: 'glide', size: 2.9, count: 1, speed: 0.08, wave: 'glide' },

  // Phòng sứa: không đứng trong đường hầm, z chỉ để xếp thứ tự "loài trước, loài sau"
  'sua-tam-ma': { group: 'sua', dot: '#ffab4c', z: -255.1, room: true, wave: 'pulse' },
  'sua-den': { group: 'sua', dot: '#d5689c', z: -255.2, room: true, wave: 'pulse' },
  'sua-soc-tim': { group: 'sua', dot: '#c79be8', z: -255.3, room: true, wave: 'pulse' },
  'sua-bom-su-tu': { group: 'sua', dot: '#ff6b3d', z: -255.4, room: true, wave: 'pulse' },
  'sua-dom-trang': { group: 'sua', dot: '#8fc2ff', z: -255.5, room: true, wave: 'pulse' },
  'sua-up-nguoc': { group: 'sua', dot: '#c9c35a', z: -255.6, room: true, wave: 'bottom' },
  'sua-pha-le': { group: 'sua', dot: '#9ff0f0', z: -255.7, room: true, wave: 'pulse' },
  'sua-bong-ma': { group: 'sua', dot: '#c4414f', z: -255.8, room: true, wave: 'ribbon' },
};
