// Chất nước và ánh sáng: nước đổi sắc từ trên xuống như hồ kính, tia nắng buông từ mặt nước.
import * as THREE from 'three';
import { R, axisX, seabedY, surfaceY, rng } from './shared.js';

// Sương nước không còn một màu phẳng: nhìn lên thì sáng và trong, nhìn xuống thì sẫm lại.
// Sửa ngay trong thư viện nên mọi vật liệu có fog đều dùng chung, kể cả nền phía xa.
THREE.ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogDir;
#endif`;
THREE.ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogDir = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogDir;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 fogDir = normalize( vFogDir );
  // vùng càng tối thì càng ít nắng lọt xuống
  float fogDay = clamp( dot( fogColor, vec3( 0.2, 0.6, 0.2 ) ) * 2.6, 0.0, 1.0 );
  vec3 haze = fogColor * ( 1.0 - 0.45 * ( 1.0 - smoothstep( -0.55, 0.05, fogDir.y ) ) );
  haze += vec3( 0.05, 0.25, 0.31 ) * smoothstep( -0.02, 0.8, fogDir.y ) * fogDay;
  haze += vec3( 0.16, 0.22, 0.2 ) * pow( max( dot( fogDir, vec3( 0.19, 0.76, -0.62 ) ), 0.0 ), 5.0 ) * fogDay;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, haze, fogFactor );
#endif`;

// vòm nền theo người xem, để khoảng nước trống cũng có chuyển sắc
export function createDome(scene) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(150, 32, 24),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  return (camPos) => {
    dome.position.copy(camPos);
    dome.material.color.copy(scene.background);
  };
}

// một tấm ánh sáng gồm vài dải mảnh dày khác nhau, mờ dần về hai đầu
function rayTexture(seed) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  const r = rng(seed);
  for (let i = 0; i < 7; i++) {
    const w = 6 + r() * 26, left = 8 + r() * (112 - w);
    const h = x.createLinearGradient(left, 0, left + w, 0);
    h.addColorStop(0, 'rgba(255,255,255,0)');
    h.addColorStop(0.5, `rgba(255,255,255,${0.25 + r() * 0.5})`);
    h.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = h;
    x.fillRect(left, 0, w, 256);
  }
  x.globalCompositeOperation = 'destination-in';
  const v = x.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.12, 'rgba(0,0,0,1)');
  v.addColorStop(0.55, 'rgba(0,0,0,.5)');
  v.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = v;
  x.fillRect(0, 0, 128, 256);
  return new THREE.CanvasTexture(c);
}

// tia nắng đi theo người xem, luôn quay mặt về phía mắt nên không bị mỏng dính
export function createRays(scene, { lite = false } = {}) {
  const rand = rng(88);
  const textures = [rayTexture(1), rayTexture(2), rayTexture(3)];
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
  const SPAN = 54;
  const rays = [];
  const count = lite ? 22 : 40;
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: textures[i % 3], color: 0xc4f0ff, transparent: true, opacity: 0, fog: false,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    mesh.rotation.order = 'YXZ';
    const side = i % 2 ? 1 : -1;
    mesh.userData = {
      x: side * (R * 0.6 + rand() * 17), z: -(i / count) * SPAN, wide: 1.8 + rand() * 3.8,
      max: 0.09 + rand() * 0.13, phase: rand() * 6.28, speed: 0.35 + rand() * 0.45,
    };
    rays.push(mesh);
    scene.add(mesh);
  }

  const update = (t, camPos, light) => {
    for (const ray of rays) {
      const u = ray.userData;
      while (u.z > camPos.z + 6) u.z -= SPAN;
      while (u.z < camPos.z + 6 - SPAN) u.z += SPAN;
      const x = axisX(u.z) + u.x + Math.sin(t * 0.17 + u.phase) * 0.8;
      const top = surfaceY(u.z) + 0.6;
      const near = THREE.MathUtils.smoothstep(Math.hypot(x - camPos.x, u.z - camPos.z), 4, 11);
      const far = 1 - THREE.MathUtils.smoothstep(camPos.z - u.z, SPAN * 0.55, SPAN - 7);
      const shimmer = 0.6 + 0.4 * Math.sin(t * u.speed + u.phase);
      ray.material.opacity = u.max * near * far * shimmer * light * light;
      ray.visible = ray.material.opacity > 0.004;
      ray.position.set(x, top, u.z);
      ray.scale.set(u.wide, Math.max(5, top - seabedY(x, u.z)), 1);
      ray.rotation.set(0, Math.atan2(camPos.x - x, camPos.z - u.z), -0.24);
    }
  };
  update.meshes = rays;
  return update;
}
