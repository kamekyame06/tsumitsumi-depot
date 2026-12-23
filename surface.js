// 車両の表面に、マス目の絵（塗装・汚れ）を重ねる。面の決め方はサーバーの grid.js と同じ
import { THREE, geometry, cars } from './common.js?v=ac36ca4f';
export const depthOf = g => { const p = g.attributes.position.array; let d = 0; for (let i = 2; i < p.length; i += 3) d = Math.max(d, Math.abs(p[i])); return d * 2; };
export const grid = (nx, ny, srgb) => { const t = new THREE.DataTexture(new Uint8Array(nx * ny * 4), nx, ny); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
/** code: diffuseColor を書きかえる GLSL。sP 位置、sN 向き、sSize 車両の幅・高さ・奥行きが使える */
export async function skin(v, uniforms, code, opt = {}) {
  const g = await geometry(v), c = cars[v], depth = depthOf(g), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.02, ...opt });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, { sSize: { value: new THREE.Vector3(c.w, c.h, depth) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 sP; varying vec3 sN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nsP = position; sN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 sP; varying vec3 sN; uniform vec3 sSize; ${Object.keys(uniforms).map(k => `uniform sampler2D ${k};`).join(' ')}`).replace('#include <color_fragment>', '#include <color_fragment>\n' + code);
  };
  mat.customProgramCacheKey = () => code;
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.userData.depth = depth; return m;
}
const ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), p2 = new THREE.Vector2(), hit = new THREE.Vector3();
/** 画面の点 → 面 f の上の位置（0〜1。車両の外なら範囲外の値）。当たらなければ null */
export function touch(camera, obj, size, f, x, y) {
  p2.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(p2, camera); obj.updateWorldMatrix(true, false);
  const r = ray.ray.clone().applyMatrix4(inv.copy(obj.matrixWorld).invert()), n = f === 2 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, f ? -1 : 1);
  if (!r.intersectPlane(new THREE.Plane(n, -(f === 2 ? size.h : size.d) / 2), hit)) return null;
  return { u: hit.x / size.w + 0.5, w: (f === 2 ? hit.z / size.d : hit.y / size.h) + 0.5 };
}
