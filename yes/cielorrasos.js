// Yesería y Durlock: cielorrasos desde RICH_YES_CLR → cielorrasos.json
// El DXF se lee con san/parse.js (clr/dxf.json). Cada polilínea es un paño, en la capa de su tipo: m² = su superficie y
// "per" = su contorno en metros, del que salen las soleras.
// La altura no está en el plano: se dibuja a ALTO del piso (provisorio, no cambia los m²) y, donde la losa de arriba está
// más baja que eso (balcones), pegado a la losa.
const fs = require('fs'), path = require('path');
const leer = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const tab = leer('../skp/tablero-datos.json'), Z = Object.fromEntries(tab.niveles.map(n => [n.id, n.z])), ALTO = 2.6;
const PISOS = { PB: { nombre: 'Planta baja', nivel: 'sPB', z: 0 }, P1: { nombre: '1° piso', nivel: 's1', z: Z.sPB }, P2: { nombre: '2° piso', nivel: 's2', z: Z.s1 }, P3: { nombre: '3° piso', nivel: 's3', z: Z.s2 }, P4: { nombre: '4° piso', nivel: 's4', z: Z.s3 }, P5: { nombre: '5° piso', nivel: 's5', z: Z.s4 } };
// Interiores y exteriores están en dos columnas del dibujo; cada planta, en una banda. dx y dy llevan a las coordenadas del modelo
const CAPAS = { '00_CR INTERIOR': { tipo: 'clrInterior', dx: 41.523 }, '00_CR EXTERIOR': { tipo: 'clrExterior', dx: -38.42 } };
const PLANTAS = [[79.406, ['PB']], [64.405, ['P1', 'P2', 'P3']], [49.406, ['P4']], [34.405, ['P5']]];
const r3 = x => Math.round(x * 1000) / 1000;
const adentro = (p, x, y) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
const losas = tab.elementos.filter(e => e.t === 'losa').map(e => { const C = [[], [], []]; e.v.forEach((q, i) => C[i % 3].push(q / 100)); return { l: e.l, c: C.map(a => [Math.min(...a), Math.max(...a)]) }; });
function altura(piso, p) {
  const P = PISOS[piso], X = p.map(q => q[0]), Y = p.map(q => q[1]); let z = P.z + ALTO;
  for (let x = Math.min(...X) + 0.05; x < Math.max(...X); x += 0.1) for (let y = Math.min(...Y) + 0.05; y < Math.max(...Y); y += 0.1) if (adentro(p, x, y))
    for (const { l, c } of losas) if (l === P.nivel && x > c[0][0] && x < c[0][1] && y > c[1][0] && y < c[1][1]) z = Math.min(z, c[2][0] - 0.03);
  return r3(z);
}
const ents = leer('clr/dxf.json').entities.filter(e => /POLYLINE/.test(e.type) && CAPAS[e.layer]), panos = [], usadas = new Set();
if (!ents.length) throw new Error('El plano no tiene líneas en las capas esperadas (cielorrasos)');
for (const [dy, pisos] of PLANTAS) for (const piso of pisos) {
  const L = [];
  for (const e of ents) {
    const { tipo, dx } = CAPAS[e.layer], p = e.vertices.map(q => [q.x - dx, q.y - dy]);
    if (!p.every(q => q[1] > 28 && q[1] < 37)) continue;   // las plantas van de 28,6 a 36,4: afuera quedan las otras y la planilla
    usadas.add(e);
    if (e.vertices.some(q => q.bulge)) throw new Error('Hay una polilínea con arcos en ' + e.layer + ': no está contemplado');
    const u = p.at(-1), q0 = p[0]; if (Math.hypot(u[0] - q0[0], u[1] - q0[1]) < 0.002) p.pop();
    const sup = Math.abs(p.reduce((a, q, i) => { const s = p[(i + 1) % p.length]; return a + q[0] * s[1] - s[0] * q[1]; }, 0)) / 2, z = altura(piso, p);
    const per = p.reduce((a, q, i) => { const s = p[(i + 1) % p.length]; return a + Math.hypot(s[0] - q[0], s[1] - q[1]); }, 0);
    L.push({ tipo, sup: r3(sup), per: r3(per), alto: r3(z - PISOS[piso].z), partes: [{ z, p: p.map(q => q.map(r3)) }], cx: Math.min(...p.map(q => q[0])), cy: Math.min(...p.map(q => q[1])) });
  }
  if (!L.length) throw new Error('No hay cielorrasos dibujados en la planta de ' + PISOS[piso].nombre + ': ¿se movió la planta en el plano?');
  L.sort((a, b) => (a.tipo === 'clrExterior') - (b.tipo === 'clrExterior') || a.cx - b.cx || a.cy - b.cy);
  L.forEach(({ cx, cy, ...c }, i) => { const id = piso + '-' + String(i + 1).padStart(2, '0'); panos.push({ id, nombre: 'CR-' + id, piso, ...c }); });
}
// La muestra de color de la planilla mide menos de 0,1 m²: cualquier otra cosa fuera de las plantas es un paño que se perdería
const area = e => Math.abs(e.vertices.reduce((a, q, i) => { const s = e.vertices[(i + 1) % e.vertices.length]; return a + q.x * s.y - s.x * q.y; }, 0)) / 2;
const sueltas = ents.filter(e => !usadas.has(e) && area(e) > 0.1);
if (sueltas.length) throw new Error(sueltas.length + ' cielorraso(s) quedaron fuera de las plantas conocidas del plano');
fs.writeFileSync(path.join(__dirname, 'cielorrasos.json'), JSON.stringify({ pisos: Object.fromEntries(Object.entries(PISOS).map(([k, p]) => [k, { nombre: p.nombre, nivel: p.nivel }])), alto: ALTO, clr: panos, dur: [] }));
const T = {}; for (const c of panos) (T[c.tipo] ||= {})[c.piso] = (T[c.tipo][c.piso] || 0) + c.sup;
for (const [t, o] of Object.entries(T)) console.log(t.padEnd(14), Object.entries(o).map(([p, v]) => p + ' ' + v.toFixed(2)).join('  '), ' total', Object.values(o).reduce((a, b) => a + b, 0).toFixed(2), 'm²');
