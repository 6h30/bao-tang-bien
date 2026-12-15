// Hậu kỳ: khúc xạ nhẹ qua acrylic, bloom chọn lọc theo độ chói, tone mapping ACES Filmic.
import * as THREE from 'three';

const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function pass(fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
}

export function createPost(renderer) {
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(tri);
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const opts = { type: THREE.HalfFloatType, depthBuffer: false };
  const main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
  const offset = new THREE.WebGLRenderTarget(1, 1, opts);
  const small = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(1, 1, opts));

  const bright = pass(/* glsl */`
    uniform sampler2D uMap; uniform vec2 uTexel; varying vec2 vUv;
    void main() {
      vec3 c = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        vec2 o = vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) < 0.5 ? -1.0 : 1.0);
        c += texture2D(uMap, vUv + o * uTexel).rgb;
      }
      c = min(max(c * 0.25, 0.0), 40.0);   // chặn điểm ảnh hỏng, không cho loang khi làm mờ
      float l = max(c.r, max(c.g, c.b));
      // chỉ những gì thật chói (đèn, tia lóe, bọt) mới tỏa
      gl_FragColor = vec4(c * smoothstep(0.85, 1.7, l), 1.0);
    }`, { uMap: { value: null }, uTexel: { value: new THREE.Vector2() } });

  const blur = pass(/* glsl */`
    uniform sampler2D uMap; uniform vec2 uStep; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(uMap, vUv).rgb * 0.227;
      c += (texture2D(uMap, vUv + uStep * 1.385).rgb + texture2D(uMap, vUv - uStep * 1.385).rgb) * 0.316;
      c += (texture2D(uMap, vUv + uStep * 3.231).rgb + texture2D(uMap, vUv - uStep * 3.231).rgb) * 0.070;
      gl_FragColor = vec4(c, 1.0);
    }`, { uMap: { value: null }, uStep: { value: new THREE.Vector2() } });

  const final = pass(/* glsl */`
    uniform sampler2D uMap, uOff, uBloomA, uBloomB; uniform float uBloom, uRefract; varying vec2 vUv;
    vec3 aces(vec3 v) {
      // đường cong ACES Filmic (khớp gần đúng RRT + ODT)
      mat3 inM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      v = inM * v;
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return clamp(outM * (a / b), 0.0, 1.0);
    }
    void main() {
      vec2 uv = vUv + texture2D(uOff, vUv).rg * uRefract;
      vec3 c = texture2D(uMap, uv).rgb;
      c = max(c, 0.0);
      if (uBloom > 0.5) c += texture2D(uBloomA, vUv).rgb * 0.55 + texture2D(uBloomB, vUv).rgb * 0.7;
      c = aces(c * 1.58);
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * 0.3;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`, { uMap: { value: null }, uOff: { value: null }, uBloomA: { value: null }, uBloomB: { value: null }, uBloom: { value: 1 }, uRefract: { value: 1 } });

  const size = new THREE.Vector2();
  let w = 0, h = 0;
  function fit() {
    renderer.getDrawingBufferSize(size);
    if (size.x === w && size.y === h) return;
    w = size.x; h = size.y;
    main.setSize(w, h);
    offset.setSize(w >> 1, h >> 1);
    small[0].setSize(w >> 2, h >> 2); small[1].setSize(w >> 2, h >> 2);
    small[2].setSize(w >> 3, h >> 3); small[3].setSize(w >> 3, h >> 3);
  }
  function draw(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(stage, flat);
  }
  function blurInto(src, tmp, out) {
    blur.uniforms.uMap.value = src.texture;
    blur.uniforms.uStep.value.set(1 / tmp.width, 0);
    draw(blur, tmp);
    blur.uniforms.uMap.value = tmp.texture;
    blur.uniforms.uStep.value.set(0, 1 / tmp.height);
    draw(blur, out);
  }

  return {
    render(scene, camera, { bloom, offsetScene }) {
      fit();
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
      const info = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };

      renderer.setRenderTarget(offset);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      if (offsetScene) renderer.render(offsetScene, camera);

      if (bloom) {
        bright.uniforms.uMap.value = main.texture;
        bright.uniforms.uTexel.value.set(1 / w, 1 / h);
        draw(bright, small[0]);
        blurInto(small[0], small[1], small[0]);
        blurInto(small[0], small[3], small[2]);
      }
      final.uniforms.uMap.value = main.texture;
      final.uniforms.uOff.value = offset.texture;
      final.uniforms.uBloomA.value = small[0].texture;
      final.uniforms.uBloomB.value = small[2].texture;
      final.uniforms.uBloom.value = bloom ? 1 : 0;
      draw(final, null);
      return info;
    },
  };
}
