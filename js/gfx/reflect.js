// Phản chiếu thật trên sàn đá: vẽ lại cảnh từ một máy quay ảo đặt đối xứng qua mặt sàn,
// rồi sàn đọc ảnh đó (nhòe dần theo khoảng cách, mạnh lên khi nhìn xiên).
import * as THREE from 'three';
import { FLOOR, axisX, axisY } from './common.js';

const dAxisY = (z) => 1.4 * 0.022 * Math.cos(z * 0.022) + 0.014;

export function createReflection(renderer, { scale = 0.42 } = {}) {
  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  });
  const matrix = new THREE.Matrix4();
  const virtual = new THREE.PerspectiveCamera();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  const P = new THREE.Vector3(), N = new THREE.Vector3(), cam = new THREE.Vector3(), view = new THREE.Vector3();
  const look = new THREE.Vector3(), tgt = new THREE.Vector3(), rot = new THREE.Matrix4();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const size = new THREE.Vector2();

  return {
    texture: target.texture,
    matrix,
    // vẽ một lần cho khung hình; trả về true nếu có vẽ
    render(scene, camera, hide) {
      const z = camera.position.z;
      cam.copy(camera.position);
      P.set(axisX(z), axisY(z) + FLOOR, z);
      N.set(0, 1, -dAxisY(z)).normalize();

      // chỉ khi người xem đứng trong ống, phía trên sàn
      view.subVectors(P, cam);
      if (view.dot(N) > -0.25 || Math.abs(cam.x - P.x) > 5.5 || cam.y - P.y > 5.5) return false;

      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, Math.round(size.x * scale)), h = Math.max(2, Math.round(size.y * scale));
      if (target.width !== w || target.height !== h) target.setSize(w, h);

      // máy quay ảo: vị trí, hướng nhìn và hướng "lên" đều đối xứng qua mặt sàn
      view.reflect(N).negate().add(P);
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(cam);
      tgt.subVectors(P, look).reflect(N).negate().add(P);
      virtual.position.copy(view);
      virtual.up.set(0, 1, 0).applyMatrix4(rot).reflect(N);
      virtual.lookAt(tgt);
      virtual.far = camera.far;
      virtual.updateMatrixWorld();
      virtual.projectionMatrix.copy(camera.projectionMatrix);

      matrix.copy(bias).multiply(virtual.projectionMatrix).multiply(virtual.matrixWorldInverse);

      // mặt cắt xiên: bỏ hết những gì nằm dưới sàn
      plane.setFromNormalAndCoplanarPoint(N, P).applyMatrix4(virtual.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = virtual.projectionMatrix.elements;
      q.x = (Math.sign(clip.x) + e[8]) / e[0];
      q.y = (Math.sign(clip.y) + e[9]) / e[5];
      q.z = -1;
      q.w = (1 + e[10]) / e[14];
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;

      for (const o of hide) o.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, virtual);
      for (const o of hide) o.visible = true;
      return true;
    },
  };
}
