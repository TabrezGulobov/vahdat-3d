/* Мягкие тени в углах (ambient occlusion): без них белый дом и белые стены выглядят плоско.
   На телефонах выключено. Если компьютер не успевает — тени в углах рисуются, только когда картинка стоит, потом снижается чёткость в движении. */
import * as THREE from '../vendor/three/three.module.min.js';
import { EffectComposer } from '../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from '../vendor/three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from '../vendor/three/addons/postprocessing/OutputPass.js';

// без обработки кадра туман ложится поверх готовой картинки, поэтому его цвет сразу переводим так же, как всю картинку (ACES)
const keep = new THREE.Color(), fit = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081), sat = v => Math.min(1, Math.max(0, v));
function film(c, e) {
  const r = c.r * e / 0.6, g = c.g * e / 0.6, b = c.b * e / 0.6;
  const x = fit(0.59719 * r + 0.35458 * g + 0.04823 * b), y = fit(0.076 * r + 0.90834 * g + 0.01566 * b), z = fit(0.0284 * r + 0.13383 * g + 0.83777 * b);
  c.setRGB(sat(1.60475 * x - 0.53108 * y - 0.07367 * z), sat(-0.10208 * x + 1.10813 * y - 0.00605 * z), sat(-0.00327 * x - 0.07276 * y + 1.07602 * z));
}

export function makePost(renderer, scene, camera, coarse) {
  let composer = null, ao = null, on = !coarse, W = 1, H = 1;
  if (on) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera));
    ao = new GTAOPass(scene, camera, 4, 4); ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.85;
    // в расчёт углов не берём стекло, подсветку, небо и сам дом, когда он срезан
    const vis = ao.overrideVisibility.bind(ao); ao.overrideVisibility = () => { vis(); scene.traverse(o => { if (o.isMesh && o.visible && (o.material.transparent || o.material.isShaderMaterial && !o.isInstancedMesh || o.userData.noAO)) o.visible = false; }); if (mode !== 'house') scene.traverse(o => { if (o.isInstancedMesh) o.visible = false; }); };
    composer.addPass(ao); composer.addPass(new OutputPass());
  }
  const SET = { house: { radius: 2.2, scale: 1.1 }, floor: { radius: 0.7, scale: 1.1 }, unit: { radius: 0.6, scale: 1.1 }, walk: { radius: 0.45, scale: 1.15 } };
  let mode = '';
  // уровень: 0 — всегда, 1 — только на неподвижной картинке, 2 — ещё и меньше точек экрана
  let level = 0, sum = 0, n = 0; const full = renderer.getPixelRatio();
  return {
    get on() { return on; }, set on(v) { on = v && !!composer; }, get level() { return level; },
    size(w, h) { W = w; H = h; if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); } },
    // время между соседними кадрами в движении: медленно — упрощаем
    pace(dt) {
      if (dt <= 0 || dt > 0.3) { sum = n = 0; return; }
      sum += dt; if (++n < 24) return;
      const avg = sum / n; sum = n = 0;
      if (avg > 0.034 && level < 2) { level = !composer ? 2 : level + 1; if (level === 2) { renderer.setPixelRatio(Math.min(full, 1.1)); renderer.setSize(W, H); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, H); } } }
    },
    render(m, still = true) {
      if (!on || (level > 0 && !still)) { const f = scene.fog && scene.fog.color; if (f) { keep.copy(f); film(f, renderer.toneMappingExposure); } renderer.render(scene, camera); if (f) f.copy(keep); return; }
      if (m !== mode) { mode = m; const s = SET[m] || SET.unit; ao.updateGtaoMaterial({ radius: s.radius, distanceExponent: 1, thickness: s.radius, scale: s.scale, samples: 16, screenSpaceRadius: false }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 }); }
      composer.render();
    },
  };
}
