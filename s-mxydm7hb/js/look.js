/* Общие реестры материалов для смены времени суток и погоды:
   GLOW — что светится в темноте, SNOW — что заносит снегом, WET — что мокнет под дождём. */
export const GLOW = [];      // [материал, яркость днём, яркость ночью]
export const SNOW = [];      // { m, mode: 'ground' | 'roof' | 'tree', base }
export const WET = [];       // { m, rough, color }

export function glow(m, day, night) { GLOW.push([m, day, night]); m.emissiveIntensity = day; return m; }
export function snowable(m, mode) { SNOW.push({ m, mode, map: m.map, color: m.color.clone(), emissive: m.emissive ? m.emissive.clone() : null }); return m; }
// материал поменяли после регистрации (фото-текстура, новый цвет) — запомнить новое «сухое, без снега» состояние
export function rebase(m) {
  SNOW.forEach(o => { if (o.m === m) { o.map = m.map; o.color = m.color.clone(); } });
  WET.forEach(o => { if (o.m === m) { o.rough = m.roughness; o.color = m.color.clone(); } });
}
export function wettable(m) { WET.push({ m, rough: m.roughness, color: m.color.clone() }); return m; }
