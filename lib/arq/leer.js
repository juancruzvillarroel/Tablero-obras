// Libertador 3174: artefactos sanitarios de la planta de arquitectura (LIB 3174_ARQ.dwg → dxf.json con
// ../../san/parse.js). Sale artefactos.json: cada inodoro, bidet, bacha y pileta con su centro en coordenadas del
// modelo, su piso y hacia dónde mira. lib/san/armar.js los usa en lugar de ubicarlos por los rótulos del plano
// sanitario: la arquitectura manda.
// - La hoja que se imprime es la columna de x entre 215 y 300, con las plantas apiladas cada 35 m igual que en el
//   plano sanitario (mismas coordenadas: el sanitario se dibuja sobre esta arquitectura). Por eso se pasa al
//   modelo con el mismo corrimiento que lib/san/armar.js: x − 128,125; y + 114,16 − 35 por cada hoja hacia arriba.
//   Las otras columnas del dibujo son copias de trabajo.
// - Bloques: "Inodoro" y "Bidet"; "Bacha" y "BACHA2" son las bachas de baños y toilettes; "EGRE" son las piletas
//   de cocina y de lavadero. Las duchas no tienen bloque (están dibujadas con líneas): salen del plano sanitario.
// - Algunos bloques tienen el dibujo lejos de su punto de inserción: el centro se calcula con la caja del dibujo
//   del bloque, pasada por la escala, la rotación y la inserción.
// - Frente: inodoro y bidet, según el bloque (la taza mira a −y del bloque). Bachas y piletas, el lado opuesto a
//   la pared más cercana (líneas sueltas del plano; los bloques de muebles no cuentan).
const fs = require('fs');
const d = JSON.parse(fs.readFileSync('dxf.json', 'utf8'));
const BLOQUES = { Inodoro: 'inodoro', Bidet: 'bidet', Bacha: 'bacha', BACHA2: 'bacha', EGRE: 'pileta' };
const PISOS = [['PB', 1], ['P1', 2], ['P2', 3], ['P3', 4], ['AZ', 5], ['TSM', 6]];
const aSKP = (x, y, k) => [x - 128.125, y + 114.16 - 35 * k];
const COL = [215, 300];
const r3 = v => Math.round(v * 1000) / 1000;

// Caja del dibujo de cada bloque, respecto de su punto base
const cajas = {};
function cajaBloque(n) {
  if (cajas[n]) return cajas[n];
  const b = d.blocks[n], bp = b.position || { x: 0, y: 0 };
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const sumar = p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); };
  for (const e of b.entities || []) {
    if (e.vertices) e.vertices.forEach(sumar);
    else if (e.center && e.radius) { sumar({ x: e.center.x - e.radius, y: e.center.y - e.radius }); sumar({ x: e.center.x + e.radius, y: e.center.y + e.radius }); }
  }
  return (cajas[n] = { cx: (x0 + x1) / 2 - bp.x, cy: (y0 + y1) / 2 - bp.y });
}
// Líneas sueltas del plano (paredes, mesadas, carpinterías): para saber contra qué pared va cada artefacto
const segs = [];
for (const e of d.entities) {
  if (e.type === 'LINE') segs.push([e.vertices[0], e.vertices[1]]);
  else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && e.vertices) { const v = e.vertices; for (let i = 0; i < v.length - 1 + (e.shape ? 1 : 0); i++) segs.push([v[i], v[(i + 1) % v.length]]); }
}
function rayo(x, y, dx, dy, max = 0.8) {
  let best = max;
  for (const [a, b] of segs) {
    if (Math.max(a.x, b.x) < x - max || Math.min(a.x, b.x) > x + max || Math.max(a.y, b.y) < y - max || Math.min(a.y, b.y) > y + max) continue;
    const ex = b.x - a.x, ey = b.y - a.y, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - x) * ey - (a.y - y) * ex) / den, u = ((a.x - x) * dy - (a.y - y) * dx) / den;
    if (t > 0.01 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best;
}
const frentePared = (x, y) => { const p = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ dx, dy, t: rayo(x, y, dx, dy) })).sort((a, b) => a.t - b.t)[0]; return [-p.dx || 0, -p.dy || 0]; };

const out = [], resumen = {};
for (const e of d.entities) {
  const tipo = BLOQUES[e.name]; if (e.type !== 'INSERT' || !tipo || !d.blocks[e.name]) continue;
  const sx = e.xScale ?? 1, sy = e.yScale ?? 1; if (Math.abs(sx) < 0.01 || Math.abs(sy) < 0.01) continue;   // copias sin escala
  const c = cajaBloque(e.name), r = (e.rotation || 0) * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
  const lx = c.cx * sx, ly = c.cy * sy, x = e.position.x + lx * cos - ly * sin, y = e.position.y + lx * sin + ly * cos;
  if (x < COL[0] || x > COL[1]) continue;
  const hoja = PISOS.find(([, k]) => Math.abs(y - (-95 + 35 * k)) < 17.5); if (!hoja) continue;
  let frente;
  if (tipo === 'inodoro' || tipo === 'bidet') { const fy = -Math.sign(sy); frente = [Math.round(-fy * sin), Math.round(fy * cos)]; }
  else frente = frentePared(x, y);
  const [X, Y] = aSKP(x, y, hoja[1]);
  out.push({ tipo, piso: hoja[0], x: r3(X), y: r3(Y), frente, bloque: e.name });
  resumen[hoja[0]] = resumen[hoja[0]] || {}; resumen[hoja[0]][tipo] = (resumen[hoja[0]][tipo] || 0) + 1;
}
fs.writeFileSync('artefactos.json', JSON.stringify({ fuente: 'LIB 3174_ARQ.dwg', artefactos: out }, null, 1) + '\n');
console.log(out.length, 'artefactos de arquitectura:', Object.entries(resumen).map(([p, c]) => p + ' ' + Object.entries(c).map(([t, n]) => n + ' ' + t).join(', ')).join(' | '));
