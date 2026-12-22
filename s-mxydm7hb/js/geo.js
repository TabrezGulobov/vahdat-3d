/* Общие геометрические помощники для сцены и интерьера. */
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';

export const Y = new THREE.Vector3(0, 1, 0);
export const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// плоский многоугольник (x, z) на высоте y; UV — мировые координаты (метры)
export function flat(poly, y, down = false) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z))));
  g.rotateX(-Math.PI / 2);
  if (down) {
    const idx = g.index.array, nn = g.attributes.normal;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    for (let i = 0; i < nn.count; i++) nn.setY(i, -nn.getY(i));
  }
  g.translate(0, y, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
  return g;
}

export function boxAt(w, h, d, x, y, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
}

// стена-отрезок (ось на полу), с мировыми UV по длине и высотеч
// if byer want to make the wall a bit thicker than the segment, use th > 0

export function wallSeg(list, x1, z1, x2, z2, y0, h, th, over = 0.8) {
  const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
  if (L < 0.02 || h < 0.01) return;
  const g = new THREE.BoxGeometry(L + th * over, h, th);
  g.rotateY(-Math.atan2(dz, dx));
  g.translate((x1 + x2) / 2, y0 + h / 2, (z1 + z2) / 2);
  list.push(g);
}

// Склейка геометрий по материалам: один меш на материал
export class Bucket {
  constructor() { this.m = new Map(); }
  add(material, g) {
    if (!g.index) indexify(g);
    if (!this.m.has(material)) this.m.set(material, []);
    this.m.get(material).push(g);
  }
  build(parent, { cast = true, receive = true } = {}) {
    const meshes = [];
    for (const [material, list] of this.m) {
      const merged = mergeGeometries(list, false);
      list.forEach(g => g.dispose());
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = cast && !material.transparent && !material.userData.noShadow;
      mesh.receiveShadow = receive;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.m.clear();
    return meshes;
  }
}
function indexify(g) {
  const n = g.attributes.position.count, idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

export function canvasTex(w, h, draw, aniso = 8, repeat = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
