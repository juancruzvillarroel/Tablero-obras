// Revestimientos desde RICH_REV_SOLADOS (solados a la izquierda, zócalos a la derecha) y RICH_REV_PAREDES → revestimientos.json
// Los DXF se leen con san/parse.js (sol/dxf.json y par/dxf.json). Cada polilínea es un paño, en la capa de su tipo.
//   Solados: m² de la polilínea.
//   Zócalos: metros lineales de la polilínea.
//   Colocaciones de paredes: m² = largo × alto; baños 2,30 m, cocinas 0,60 m (pedido del 23/12/2026). El contorno de los
//   baños está dibujado de corrido: donde cruza una puerta se cuenta solo lo que queda por encima del dintel (de 2,05 a 2,30).
// En "sup" va siempre la cantidad en la unidad del subrubro (m² o ml). Las alturas "z" son solo para dibujar.
const fs = require('fs'), path = require('path');
const leer = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const alb = leer('../alb/albanileria.json'), ctp = leer('../alb/contrapisos.json'), tab = leer('../skp/tablero-datos.json');
const Z = Object.fromEntries(tab.niveles.map(n => [n.id, n.z]));
const PISOS = { PB: { nombre: 'Planta baja', nivel: 'sPB', z: 0 }, P1: { nombre: '1° piso', nivel: 's1', z: Z.sPB }, P2: { nombre: '2° piso', nivel: 's2', z: Z.s1 }, P3: { nombre: '3° piso', nivel: 's3', z: Z.s2 }, P4: { nombre: '4° piso', nivel: 's4', z: Z.s3 }, P5: { nombre: '5° piso', nivel: 's5', z: Z.s4 } };
// Cada planta está en una banda del dibujo: dx y dy la llevan a las coordenadas del modelo; vale para los pisos indicados
const PLANOS = {
  sol: { f: 'sol/dxf.json', dx: 11.647, x: [4, 40], capas: { '01': 'solInterior', '02': 'solHumedo', '03': 'solBalcon', '04': 'solEstacionamiento' }, plantas: [[60.06, ['PB']], [45.063, ['P1', 'P2', 'P3']], [15.06, ['P4']], [0.063, ['P5']]] },
  zoc: { f: 'sol/dxf.json', dx: 41.647, x: [40, 80], capas: { '01': 'zocInterior', '03': 'zocExterior' }, plantas: [[60.06, ['PB']], [45.063, ['P1']], [30.063, ['P2', 'P3']], [15.06, ['P4']], [0.063, ['P5']]] },
  col: { f: 'par/dxf.json', dx: 40.557, x: [40, 80], capas: { '02': 'colBanos', '05': 'colCocinas' }, plantas: [[76.41, ['P1', 'P2', 'P3']], [61.41, ['P4']], [46.41, ['P5']]] },
};
const ALTO = { colBanos: [0, 2.3], colCocinas: [0.9, 1.5] };   // la cocina se dibuja sobre la mesada
const PREF = { sol: 'SO', zoc: 'ZO', col: 'CO' };
const r3 = x => Math.round(x * 1000) / 1000, PASO = 0.05, LADO = [0.03, 0.08, 0.13];
const adentro = (p, x, y) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
// piso terminado: cara de arriba de la losa sobre la que apoya el contrapiso de ese lugar
function zEn(piso, x, y) { for (const c of ctp.panos) if (c.piso === piso) for (const q of c.partes) if (adentro(q.p, x, y)) return q.z; return null; }
function zPano(piso, p) { const X = p.map(q => q[0]), Y = p.map(q => q[1]), n = {}; for (let x = Math.min(...X); x <= Math.max(...X); x += 0.2) for (let y = Math.min(...Y); y <= Math.max(...Y); y += 0.2) if (adentro(p, x, y)) { const z = zEn(piso, x, y); if (z != null) n[z] = (n[z] || 0) + 1; } const L = Object.entries(n).sort((a, b) => b[1] - a[1]); return L.length ? +L[0][0] : PISOS[piso].z; }
const en = (c, x, y, h = 0.005) => x >= c[0] - h && x <= c[2] + h && y >= c[1] - h && y <= c[3] + h;
const salida = { pisos: Object.fromEntries(Object.entries(PISOS).map(([k, p]) => [k, { nombre: p.nombre, nivel: p.nivel }])), altos: { colBanos: 2.3, colCocinas: 0.6 } };
for (const [k, P] of Object.entries(PLANOS)) {
  const ents = leer(P.f).entities.filter(e => /POLYLINE/.test(e.type) && P.capas[(e.layer || '').slice(0, 2)] && e.vertices.every(q => q.x >= P.x[0] && q.x < P.x[1])), panos = [];
  if (!ents.length) throw new Error('El plano no tiene líneas en las capas esperadas (' + k + ')');
  for (const [dy, pisos] of P.plantas) for (const piso of pisos) {
    const L = [];
    for (const e of ents) {
      if (e.vertices.some(q => q.bulge)) throw new Error('Hay una polilínea con arcos en ' + e.layer + ': no está contemplado');
      const p = e.vertices.map(q => [q.x - P.dx, q.y - dy]); if (!p.every(q => q[1] > 27 && q[1] < 39)) continue;   // por debajo de 27 están la tabla y su leyenda
      const tipo = P.capas[e.layer.slice(0, 2)], c = { tipo, cx: Math.min(...p.map(q => q[0])), cy: Math.min(...p.map(q => q[1])) };
      if (k === 'sol') {
        c.sup = Math.abs(p.reduce((a, q, i) => { const s = p[(i + 1) % p.length]; return a + q[0] * s[1] - s[0] * q[1]; }, 0)) / 2;
        const u = p.at(-1), q0 = p[0]; if (Math.hypot(u[0] - q0[0], u[1] - q0[1]) < 0.002) p.pop();
        c.partes = [{ z: r3(zPano(piso, p)), p: p.map(q => q.map(r3)) }];
      } else {
        if (e.shape) p.push(p[0].slice());
        const [h0, h1] = ALTO[tipo] || [0, 0.1], z = PISOS[piso].z, T = [];
        const dint = tipo === 'colBanos' ? alb.muros.filter(m => m.piso === piso && m.dintel) : [];
        for (let i = 1; i < p.length; i++) {
          const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.002) continue;
          const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = Math.max(1, Math.round(l / PASO));
          for (let j = 0; j < n; j++) {
            const s = (j + 0.5) / n * l, x = a[0] + u[0] * s, y = a[1] + u[1] * s, pr = LADO.flatMap(o => [[x - u[1] * o, y + u[0] * o], [x + u[1] * o, y - u[0] * o]]);
            const d = dint.find(m => m.cajas.some(q => pr.some(w => en(q, ...w)))), z0 = d ? d.z0 : z + h0, t = T.at(-1), fin = [a[0] + u[0] * (j + 1) / n * l, a[1] + u[1] * (j + 1) / n * l];
            if (t && t.i === i && t.z0 === z0) t.b = fin; else T.push({ i, z0, vano: !!d, a: [a[0] + u[0] * j / n * l, a[1] + u[1] * j / n * l], b: fin });
          }
        }
        const lg = t => Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]);
        c.largo = r3(T.reduce((s, t) => s + lg(t), 0)); c.sup = k === 'zoc' ? c.largo : T.reduce((s, t) => s + lg(t) * (z + h1 - t.z0), 0);
        const v = T.filter(t => t.vano).reduce((s, t) => s + lg(t), 0); if (v) c.vanos = r3(v);
        c.tramos = T.map(t => ({ p: [...t.a, ...t.b].map(r3), z0: r3(t.z0), z1: r3(z + h1) }));
      }
      c.sup = r3(c.sup); L.push(c);
    }
    const orden = Object.values(P.capas); L.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo) || a.cx - b.cx || a.cy - b.cy);
    L.forEach(({ cx, cy, ...c }, i) => { const id = piso + '-' + String(i + 1).padStart(2, '0'); panos.push({ id, nombre: PREF[k] + '-' + id, piso, ...c }); });
  }
  salida[k] = panos;
}
fs.writeFileSync(path.join(__dirname, 'revestimientos.json'), JSON.stringify(salida));
for (const k of Object.keys(PLANOS)) { const T = {}; for (const c of salida[k]) { (T[c.tipo] ||= {})[c.piso] = (T[c.tipo][c.piso] || 0) + c.sup; } for (const [t, o] of Object.entries(T)) console.log(t.padEnd(20), Object.entries(o).map(([p, v]) => p + ' ' + v.toFixed(2)).join('  '), ' total', Object.values(o).reduce((a, b) => a + b, 0).toFixed(1), k === 'zoc' ? 'ml' : 'm²'); }
