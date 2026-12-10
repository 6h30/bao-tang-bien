// Ảnh nền (anh/da) phủ lên cảnh theo toạ độ thế giới, nên khối nào cũng dán được, không cần uv.
// Chưa tải được ảnh thì cảnh giữ nguyên màu trơn như cũ.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();

export function loadImage(name, onLoad) {
  loader.load(new URL(`../anh/da/${name}.webp`, import.meta.url).href, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    onLoad(tex);
  });
}

// màu trung bình (tuyến tính) của từng ảnh: chia cho nó thì chỉ lấy hoa văn, giữ tông màu của cảnh
const MEAN = {
  bun: [0.235, 0.152, 0.097],
  'cat-day': [0.614, 0.593, 0.475],
  'vo-cay': [0.214, 0.159, 0.116],
  'da-ran': [0.343, 0.177, 0.178],
  'san-ho-canh': [0.619, 0.619, 0.619],
  'san-ho-nao': [0.562, 0.562, 0.562],
  'bot-bien': [0.579, 0.579, 0.579],
};

const shared = {};
function slot(name) {
  if (!shared[name]) {
    const u = shared[name] = { tex: { value: null }, on: { value: 0 } };
    loadImage(name, (tex) => { u.tex.value = tex; u.on.value = 1; });
  }
  return shared[name];
}

const num = (v) => v.toFixed(3);
const vec = (a) => `vec3(${a.map(num).join(', ')})`;

/**
 * size   : bề rộng một ô ảnh, tính theo đơn vị của cảnh
 * punch  : độ đậm của hoa văn
 * own    : 0 = giữ màu cảnh, 1 = lấy hẳn màu trong ảnh (nhân với gain)
 * blend  : ảnh thứ hai, trộn theo thuộc tính aBlend của hình khối
 * reef   : màu riêng chỉ hiện trong vùng rạn san hô, nơi khác ngả xám
 */
export function drape(mat, name, { size = 4, punch = 1, own = 0, gain = 1, blend = null, blendSize = 4, blendPunch = 1, reef = false } = {}) {
  const A = slot(name), B = blend ? slot(blend) : null;
  const before = mat.onBeforeCompile;
  const baseKey = mat.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? '' : mat.customProgramCacheKey();

  mat.onBeforeCompile = (sh, renderer) => {
    before.call(mat, sh, renderer);
    Object.assign(sh.uniforms, { uDrape: A.tex, uDrapeOn: A.on });
    if (B) Object.assign(sh.uniforms, { uBlend: B.tex, uBlendOn: B.on });

    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDrapePos; varying vec3 vDrapeN;
        ${B ? 'attribute float aBlend; varying float vBlend;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 dp = vec4(transformed, 1.0);
        vec3 dn = objectNormal;
        #ifdef USE_INSTANCING
          dp = instanceMatrix * dp;
          dn = mat3(instanceMatrix) * dn;
        #endif
        vDrapePos = (modelMatrix * dp).xyz;
        vDrapeN = mat3(modelMatrix) * dn;
        ${B ? 'vBlend = aBlend;' : ''}`);

    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDrapePos; varying vec3 vDrapeN;
        uniform sampler2D uDrape; uniform float uDrapeOn;
        ${B ? 'varying float vBlend; uniform sampler2D uBlend; uniform float uBlendOn;' : ''}
        vec3 drapeSample(sampler2D map, float size) {
          vec3 w = pow(abs(normalize(vDrapeN)), vec3(4.0));
          w /= w.x + w.y + w.z;
          vec3 p = vDrapePos / size;
          return texture2D(map, p.zy).rgb * w.x + texture2D(map, p.xz).rgb * w.y + texture2D(map, p.xy).rgb * w.z;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 drapeTex = drapeSample(uDrape, ${num(size)});
        vec3 drapeDetail = pow(mix(vec3(1.0), drapeTex / ${vec(MEAN[name])}, uDrapeOn), vec3(${num(punch)}));
        float drapeOwn = ${num(own)} * uDrapeOn;
        ${reef ? `
        float inReef = smoothstep(-232.0, -216.0, vDrapePos.z) * (1.0 - smoothstep(-140.0, -122.0, vDrapePos.z));
        drapeDetail = mix(vec3(dot(drapeDetail, vec3(0.333))), drapeDetail, 0.2 + 0.8 * inReef);
        drapeOwn *= inReef;` : ''}
        ${B ? `
        vec3 blendDetail = pow(mix(vec3(1.0), drapeSample(uBlend, ${num(blendSize)}) / ${vec(MEAN[blend])}, uBlendOn), vec3(${num(blendPunch)}));
        drapeDetail = mix(drapeDetail, blendDetail, vBlend);` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb * drapeDetail, drapeTex * ${num(gain)}, drapeOwn);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= drapeDetail;`);
  };
  mat.customProgramCacheKey = () => baseKey + 'drape' + JSON.stringify([name, size, punch, own, gain, blend, blendSize, blendPunch, reef]);
  return mat;
}
