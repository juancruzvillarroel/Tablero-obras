// Contrapisos desde RICH_ALB_CONTRAPISOS (DXF leído con san/parse.js → dxf.json) → contrapisos.json
// Cada paño es una polilínea en la capa de su tipo (1.1 a 1.4); las plantas están una debajo de la otra, en las mismas
// bandas que el plano de muros. Por ahora se computan solo los m² (pedido del 21/12/2026): el espesor se define después,
// según cada caso. La altura "z" es solo para dibujarlos: la cara de arriba de la losa que tienen debajo.
const fs = require('fs'), path = require('path');
const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'dxf.json'), 'utf8'));
const tab = JSON.parse(fs.readFileSync(path.join(__dirname, '../skp/tablero-datos.json'), 'utf8'));
const TIPOS = { '1.1': 'ctpInterior', '1.2': 'ctpInaccesible', '1.3': 'ctpHumedo', '1.4': 'ctpAccesible' };
// losa: nivel sobre el que apoya; nivel: con qué nivel del tablero se muestra (igual que los muros del piso)
const BANDAS = [
  { y0: 105, pisos: [{ id: 'PB', nombre: 'Planta baja', losa: null, nivel: 'sPB' }] },
  { y0: 90, pisos: [{ id: 'P1', nombre: '1° piso', losa: 'sPB', nivel: 's1' }, { id: 'P2', nombre: '2° piso', losa: 's1', nivel: 's2' }, { id: 'P3', nombre: '3° piso', losa: 's2', nivel: 's3' }] },
  { y0: 75, pisos: [{ id: 'P4', nombre: '4° piso', losa: 's3', nivel: 's4' }] },
  { y0: 60, pisos: [{ id: 'P5', nombre: '5° piso', losa: 's4', nivel: 's5' }] },
  { y0: 45, pisos: [{ id: 'PT', nombre: 'Planta de techos', losa: 'sSM', nivel: 'sSM' }] },
];
const r3 = x => Math.round(x * 1000) / 1000;
const area = p => Math.abs(p.reduce((a, q, i) => { const s = p[(i + 1) % p.length]; return a + q[0] * s[1] - s[0] * q[1]; }, 0)) / 2;
const losas = {};
for (const e of tab.elementos.filter(e => e.t === 'losa')) {
  const lim = k => { let a = 1e9, b = -1e9; for (let i = k; i < e.v.length; i += 3) { a = Math.min(a, e.v[i]); b = Math.max(b, e.v[i]); } return [a / 100, b / 100]; };
  const [x0, x1] = lim(0), [y0, y1] = lim(1), z = lim(2)[1]; (losas[e.l] ||= []).push({ x0, x1, y0, y1, z });
}
// Recorta el paño con un semiplano (eje 0 = x, 1 = y; signo 1: se queda con lo mayor que c)
function cortar(p, eje, c, signo) {
  const out = [], den = q => (q[eje] - c) * signo >= 0;
  p.forEach((q, i) => { const s = p[(i + 1) % p.length]; if (den(q)) out.push(q); if (den(q) !== den(s)) { const t = (c - q[eje]) / (s[eje] - q[eje]); out.push([q[0] + (s[0] - q[0]) * t, q[1] + (s[1] - q[1]) * t]); } });
  return out;
}
// Partes para dibujar: si debajo hay losas a más de 30 cm de diferencia (los dos techos de la sala de máquinas), el paño
// se parte por el borde de la losa más alta.
function partes(p, nivel) {
  if (!nivel) return [{ z: 0, p }];
  const X = p.map(q => q[0]), Y = p.map(q => q[1]), b = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)];
  const solape = l => Math.max(0, Math.min(b[1], l.x1) - Math.max(b[0], l.x0)) * Math.max(0, Math.min(b[3], l.y1) - Math.max(b[2], l.y0));
  const L = (losas[nivel] || []).filter(l => solape(l) > 0.3).sort((a, c) => c.z - a.z);
  if (!L.length) return [{ z: tab.niveles.find(n => n.id === nivel).z, p }];
  const alta = L[0], baja = L.find(l => alta.z - l.z > 0.3);
  if (!baja) return [{ z: alta.z, p }];
  let resto = p; const out = [];
  for (const [eje, c, s] of [[0, alta.x0, 1], [0, alta.x1, -1], [1, alta.y0, 1], [1, alta.y1, -1]]) { const f = cortar(resto, eje, c, -s); if (f.length > 2 && area(f) > 0.001) out.push({ z: baja.z, p: f }); resto = cortar(resto, eje, c, s); }
  return [{ z: alta.z, p: resto }, ...out];
}
const panos = [], avisos = [];
for (const B of BANDAS) {
  const L = [];
  for (const e of d.entities) {
    const tipo = /POLYLINE/.test(e.type) && TIPOS[(e.layer || '').slice(0, 3)]; if (!tipo) continue;
    const v = e.vertices.map(q => [q.x - 41.511, q.y - B.y0 + 25.589]);
    if (!v.every(q => q[0] > 3 && q[0] < 30 && q[1] > 24 && q[1] < 39)) continue;    // otra planta, o dibujos sueltos lejos de las plantas
    if (e.vertices.some(q => q.bulge)) avisos.push(`${B.pisos[0].nombre}: un paño tiene lados curvos y se midió con lados rectos.`);
    const a = v[0], z = v.at(-1); if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 0.01) v.pop();
    else if (!e.shape) avisos.push(`${B.pisos[0].nombre}: un paño de contrapiso no está cerrado en el plano.`);
    if (v.length > 2) L.push({ tipo, v, sup: area(v), cx: Math.min(...v.map(q => q[0])), cy: Math.min(...v.map(q => q[1])) });
  }
  const orden = Object.values(TIPOS); L.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo) || a.cx - b.cx || a.cy - b.cy);
  for (const P of B.pisos) L.forEach((o, i) => { const id = P.id + '-' + String(i + 1).padStart(2, '0');
    panos.push({ id, nombre: 'CP-' + id, piso: P.id, tipo: o.tipo, sup: r3(o.sup), partes: partes(o.v, P.losa).map(q => ({ z: r3(q.z), p: q.p.map(c => c.map(r3)) })) }); });
}
if (!panos.length) throw new Error('El plano de contrapisos no tiene paños en las capas 1.1 a 1.4');
const pisos = Object.fromEntries(BANDAS.flatMap(b => b.pisos).map(p => [p.id, { nombre: p.nombre, nivel: p.nivel }]));
fs.writeFileSync(path.join(__dirname, 'contrapisos.json'), JSON.stringify({ pisos, avisos, panos }));
for (const p of Object.keys(pisos)) console.log(p, Object.values(TIPOS).map(t => t.slice(3) + ' ' + panos.filter(o => o.piso === p && o.tipo === t).reduce((a, o) => a + o.sup, 0).toFixed(2)).join(' · '));
console.log(panos.length, 'paños,', panos.reduce((a, o) => a + o.sup, 0).toFixed(1), 'm²', avisos);
