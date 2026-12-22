/* Чертежи: план этажа блока (тёмный «блюпринт») и план квартиры / помещения для карточки.
   Рисуются из той же раскладки, что и 3D: прямоугольники помещений + стены с проёмами. */
(function () {
  'use strict';
  const R = window.RES;
  const dec = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const f1 = v => v.toFixed(1);
  const bigRect = rs => rs.reduce((m, q) => ((q[2] - q[0]) * (q[3] - q[1]) > (m[2] - m[0]) * (m[3] - m[1]) ? q : m), rs[0]);
  const mid = q => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2];

  // стены одного сегмента: сплошные куски, окна, двери
  function wallSvg(s, X, Z, S, o) {
    const along = (a, b) => (s.dir === 'h' ? [X(a), Z(s.at), X(b), Z(s.at)] : [X(s.at), Z(a), X(s.at), Z(b)]);
    const th = Math.max(1.4, s.th * S * o.k);
    let out = '', cur = s.s0 - (s.dir ? 0 : 0);
    const solid = (a, b) => { if (b - a < 0.01) return; const [x1, y1, x2, y2] = along(a - s.th / 2 * (a === s.s0), b + s.th / 2 * (b === s.s1)); out += `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${o.ink}" stroke-width="${f1(th)}"/>`; };
    s.ops.forEach(op => {
      if (op.type === 'lift') return;
      solid(cur, op.s0);
      const [x1, y1, x2, y2] = along(op.s0, op.s1);
      if (op.type === 'win') {
        out += `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${o.glass}" stroke-width="${f1(th)}"/>`;
        out += `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${o.ink}" stroke-width="${f1(Math.max(0.8, th * 0.18))}"/>`;
      } else if (op.type === 'door' || op.type === 'glass') {
        const w = (op.s1 - op.s0) * S, sw = op.swing;
        const [hx, hy, ex, ey] = op.end ? [x2, y2, x1, y1] : [x1, y1, x2, y2];      // петля — в начале или в конце проёма
        const lx = hx + sw[0] * w, ly = hy + sw[1] * w;          // открытое полотно
        out += `<path d="M${f1(hx)} ${f1(hy)}L${f1(lx)} ${f1(ly)}A${f1(w)} ${f1(w)} 0 0 ${op.end ? 1 - sweep(s, sw) : sweep(s, sw)} ${f1(ex)} ${f1(ey)}" fill="none" stroke="${o.door}" stroke-width="${o.k > 0.9 ? 1.1 : 0.8}"/>`;
      }
      cur = op.s1;
    });
    solid(cur, s.s1);
    return out;
  }
  // сантехника: ванны, раковины, унитазы
  const marksSvg = (L, X, Z, S, ink, idx) => (L.marks || []).filter(m => idx == null || m[5] === idx).map(([t, x0, z0, x1, z1]) => (t === 'r'
    ? `<rect x="${f1(X(x0))}" y="${f1(Z(z0))}" width="${f1((x1 - x0) * S)}" height="${f1((z1 - z0) * S)}" fill="none" stroke="${ink}" stroke-width=".7"/>`
    : `<rect x="${f1(X(x0))}" y="${f1(Z(z0))}" width="${f1((x1 - x0) * S)}" height="${f1((z1 - z0) * S)}" rx="${f1(Math.min(x1 - x0, z1 - z0) * S / 2)}" fill="none" stroke="${ink}" stroke-width=".7"/>`)).join('');
  // направление дуги двери в SVG (ось Y вниз)
  function sweep(s, sw) {
    const t = s.dir === 'h' ? [1, 0] : [0, 1];
    return t[0] * sw[1] - t[1] * sw[0] > 0 ? 0 : 1;
  }

  /* ---------- План этажа ---------- */
  function floorPlan(tid, floor, opts = {}) {
    const t = R.tower(tid), L = R.getLayout(tid, floor), S = 20, M = 4.6;
    const [bx0, bz0, bx1, bz1] = t.box;
    const vx0 = bx0 - M, vz0 = bz0 - M, W = (bx1 - bx0 + 2 * M) * S, H = (bz1 - bz0 + 2 * M) * S;
    const X = x => (x - vx0) * S, Z = z => (z - vz0) * S;
    const ink = '#e9eef0', dim = '#e0b75a', sel = opts.selectedId;
    const units = R.byFloor(tid, floor);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="fp" font-family="Manrope, sans-serif">`;
    // общие зоны
    L.cells.forEach(c => {
      if (c.unit !== 'c') return;
      const [x0, z0, x1, z1] = c.r;
      const fill = c.type === 'stair' || c.type === 'lift' || c.type === 'shaft' ? 'rgba(255,255,255,.05)' : c.type === 'aisle' ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.025)';
      s += `<rect x="${f1(X(x0))}" y="${f1(Z(z0))}" width="${f1((x1 - x0) * S)}" height="${f1((z1 - z0) * S)}" fill="${fill}"/>`;
      if (c.type === 'stair') for (let z = z0 + 0.6; z < z1 - 0.6; z += 0.3) s += `<line x1="${f1(X(x0 + 0.2))}" y1="${f1(Z(z))}" x2="${f1(X(x1 - 0.2))}" y2="${f1(Z(z))}" stroke="${ink}" stroke-width=".5" opacity=".45"/>`;
      if (c.type === 'lift') {
        const n = 2, h = (z1 - z0) / n;
        for (let i = 0; i < n; i++) { const a = z0 + i * h + 0.15, b = z0 + (i + 1) * h - 0.15; s += `<path d="M${f1(X(x0 + 0.2))} ${f1(Z(a))}L${f1(X(x1 - 0.2))} ${f1(Z(b))}M${f1(X(x1 - 0.2))} ${f1(Z(a))}L${f1(X(x0 + 0.2))} ${f1(Z(b))}" stroke="${ink}" stroke-width=".6" opacity=".45"/>`; }
      }
      if (c.type === 'aisle') s += `<path d="M${f1(X(x0 + 2))} ${f1(Z((z0 + z1) / 2))}H${f1(X(x1 - 2))}" stroke="${dim}" stroke-width="1.2" stroke-dasharray="10 8" opacity=".6"/>`;
    });
    // помещения
    units.forEach(a => {
      const isSel = a.id === sel;
      s += `<g class="fp-apt ${a.status}${isSel ? ' sel' : ''}" data-id="${a.id}">`;
      a.rects.forEach(([x0, z0, x1, z1]) => { s += `<rect x="${f1(X(x0))}" y="${f1(Z(z0))}" width="${f1((x1 - x0) * S)}" height="${f1((z1 - z0) * S)}" class="fp-hit"/>`; });
      if (a.kind === 'park') {
        const [x0, z0, x1, z1] = a.rects[0];
        s += `<rect x="${f1(X(x0) + 2)}" y="${f1(Z(z0) + 2)}" width="${f1((x1 - x0) * S - 4)}" height="${f1((z1 - z0) * S - 4)}" fill="none" stroke="${ink}" stroke-width="1" opacity=".55"/>`;
        const [cx, cz] = mid(a.rects[0]);
        s += `<text x="${f1(X(cx))}" y="${f1(Z(cz) + 4)}" class="fp-num">${a.idx + 1}</text>`;
      } else if (isSel && a.kind === 'apt') a.roomList.forEach(r => {
        if (r.area < 2.3) return;
        const [cx, cz] = mid(bigRect(r.rects));
        s += `<text x="${f1(X(cx))}" y="${f1(Z(cz) - 3)}" class="fp-room">${r.name}</text><text x="${f1(X(cx))}" y="${f1(Z(cz) + 10)}" class="fp-area">${dec(r.area, 2)} м²</text>`;
      });
      else {
        const [cx, cz] = mid(bigRect(a.rects));
        if (a.kind === 'apt') s += `<text x="${f1(X(cx))}" y="${f1(Z(cz) - 2)}" class="fp-num">${a.type}</text><text x="${f1(X(cx))}" y="${f1(Z(cz) + 12)}" class="fp-area">${dec(a.area, 2)} м²</text>`;
        else s += `<text x="${f1(X(cx))}" y="${f1(Z(cz) - 2)}" class="fp-room">${a.use}</text><text x="${f1(X(cx))}" y="${f1(Z(cz) + 12)}" class="fp-area">${dec(a.area)} м²</text>`;
      }
      s += '</g>';
    });
    // стены
    const o = { ink, glass: '#5aa9d6', door: 'rgba(233,238,240,.6)', k: 1 };
    s += '<g class="fp-walls">';
    L.segs.forEach(q => { s += wallSvg(q, X, Z, S, o); });
    s += marksSvg(L, X, Z, S, 'rgba(233,238,240,.55)') + '</g>';
    // габариты
    const yd = bz1 + 1.6, xd = bx0 - 1.6;
    s += `<g stroke="${dim}" stroke-width="1.2"><line x1="${X(bx0)}" y1="${Z(yd)}" x2="${X(bx1)}" y2="${Z(yd)}"/><line x1="${X(bx0)}" y1="${Z(yd) - 7}" x2="${X(bx0)}" y2="${Z(yd) + 7}"/><line x1="${X(bx1)}" y1="${Z(yd) - 7}" x2="${X(bx1)}" y2="${Z(yd) + 7}"/>`;
    s += `<line x1="${X(xd)}" y1="${Z(bz0)}" x2="${X(xd)}" y2="${Z(bz1)}"/><line x1="${X(xd) - 7}" y1="${Z(bz0)}" x2="${X(xd) + 7}" y2="${Z(bz0)}"/><line x1="${X(xd) - 7}" y1="${Z(bz1)}" x2="${X(xd) + 7}" y2="${Z(bz1)}"/></g>`;
    s += `<text x="${X((bx0 + bx1) / 2)}" y="${Z(yd) + 22}" class="fp-dim">${dec(bx1 - bx0 + 0.3)} м</text>`;
    const zm = (bz0 + bz1) / 2;
    s += `<text x="${X(xd) - 12}" y="${Z(zm)}" class="fp-dim" transform="rotate(-90 ${X(xd) - 12} ${Z(zm)})">${dec(bz1 - bz0 + 0.3)} м</text>`;
    s += `<text x="${X((bx0 + bx1) / 2)}" y="${Z(bz0) - 16}" class="fp-side">двор · подъезд</text><text x="${X((bx0 + bx1) / 2)}" y="${Z(yd) + 48}" class="fp-side">улица · витрины</text>`;
    s += `<g transform="translate(${W - 34} 34)"><circle r="16" fill="none" stroke="${ink}" opacity=".5"/><path d="M0 -12L6 8L0 3L-6 8Z" fill="${ink}"/><text y="-21" class="fp-dim">С</text></g>`;
    return s + '</svg>';
  }

  /* ---------- План квартиры / помещения (карточка) ---------- */
  function aptPlan(a) {
    const L = R.getLayout(a.tower, a.floor), mine = c => L.cells[c] && L.cells[c].unit === a.idx;
    const [bx0, bz0, bx1, bz1] = a.box, pad = 0.6;
    const S = 300 / Math.max(bx1 - bx0 + pad * 2, (bz1 - bz0 + pad * 2) * 1.15);
    const W = (bx1 - bx0 + pad * 2) * S, H = (bz1 - bz0 + pad * 2) * S;
    const X = x => (x - bx0 + pad) * S, Z = z => (z - bz0 + pad) * S;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="ap" font-family="Manrope, sans-serif">`;
    a.roomList.forEach((r, i) => r.rects.forEach(([x0, z0, x1, z1]) => {
      s += `<rect x="${f1(X(x0))}" y="${f1(Z(z0))}" width="${f1((x1 - x0) * S)}" height="${f1((z1 - z0) * S)}" class="ap-room ap-${r.type}" data-room="${i}"/>`;
    }));
    const o = { ink: '#1b1f23', glass: '#8ec7e6', door: '#8b9196', k: 0.75 };
    s += marksSvg(L, X, Z, S, '#9aa3a8', a.idx);
    L.segs.forEach(q => { if (mine(q.a) || mine(q.b)) s += wallSvg(q, X, Z, S, o); });
    a.roomList.forEach(r => {
      const [cx, cz] = mid(bigRect(r.rects)), x = X(cx), y = Z(cz);
      if (a.kind === 'apt' && r.area < 2.3) { s += `<text x="${f1(x)}" y="${f1(y + 3)}" class="ap-area">${dec(r.area, 2)}</text>`; return; }
      if (a.kind === 'apt' && r.area < 5) { s += `<text x="${f1(x)}" y="${f1(y - 2)}" class="ap-area"><tspan x="${f1(x)}">${r.name}</tspan><tspan x="${f1(x)}" dy="10">${dec(r.area, 2)}</tspan></text>`; return; }
      const q = bigRect(r.rects), fs = Math.max(6.5, Math.min(r.name.length > 12 ? 8 : 10.5, ((q[2] - q[0]) * S - 4) / ((a.kind === 'shop' ? 6 : r.name.length) * 0.62))), tall = (q[2] - q[0]) < 1.6 && (q[3] - q[1]) > 2.4;
      s += `<g${tall ? ` transform="rotate(-90 ${f1(x)} ${f1(y)})"` : ''}><text x="${f1(x)}" y="${f1(y - 3)}" class="ap-name"${fs < 10.5 ? ` style="font-size:${fs.toFixed(1)}px"` : ''}>${a.kind === 'shop' ? a.use : r.name}</text><text x="${f1(x)}" y="${f1(y + 11)}" class="ap-area">${dec(r.area, a.kind === 'apt' ? 2 : 1)} м²</text></g>`;
    });
    return s + '</svg>';
  }

  window.PLAN = { floorPlan, aptPlan };
})();
