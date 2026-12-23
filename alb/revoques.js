// Revoques desde RICH_ALB_REVOQUES (DXF leído con san/parse.js → rev/dxf.json) → revoques.json
// Cada polilínea es un paño: corre por la cara de los muros, en la capa de su tipo (1.1 a 1.4), en las mismas bandas que el
// plano de muros. m² = largo dibujado × alto. El alto va de losa a losa y cubre la cara de las vigas (pedido del 23/12/2026):
// adentro, hasta el fondo de la losa de arriba del lado del ambiente; afuera, corrido hasta el piso siguiente. Donde no hay
// losa ni viga arriba (muros sueltos del patio) queda el alto del muro. El 5° sigue en 2,60 m hasta que esté su estructura.
// Los tramos sin muro ni columna detrás se marcan ("sin": true).
// Donde la línea cruza una puerta sin cortarse se cuenta solo el dintel; donde está cortada en el vano, el revoque del
// dintel no está dibujado y no se incluye. Tampoco el recuadro de la escalera.
// En las aberturas del contrafrente se revoca solo la viga invertida, hasta su tope; el resto es carpintería. Donde no hay
// viga invertida (1° piso) esa parte de la línea no se cuenta (pedido del 22/12/2026).
// En el 4° y el 5° piso, donde no hay muro ni columna detrás va estructura que falta cargar en el modelo: no se marca como
// error sino como "est" (pedido del 22/12/2026). Al cargar esa estructura, el tramo toma la columna solo.
// La medianera no se revoca en planta baja, 1° y 2° piso: hay vecinos (pedido del 22/12/2026). La planta de 1° a 3° es una
// sola: lo que se dibuje ahí en la capa 1.4 vale solo para el 3°.
const fs = require('fs'), path = require('path');
const leer = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const d = leer('rev/dxf.json'), tab = leer('../skp/tablero-datos.json'), alb = leer('albanileria.json');
const TIPOS = { '1.1': 'revInterior', '1.2': 'revHumedo', '1.3': 'revExterior', '1.4': 'revMedianera' };
const Z = Object.fromEntries(tab.niveles.map(n => [n.id, n.z]));
// z: piso; hasta: piso de arriba (tope si no hay losa ni viga); fijo: el 5° va a 2,60 m igual que sus muros (ver armar-muros2.js)
const BANDAS = [
  { y0: 105, pisos: [{ id: 'PB', nombre: 'Planta baja', nivel: 'sPB', z: 0, hasta: Z.sPB }] },
  { y0: 90, pisos: [{ id: 'P1', nombre: '1° piso', nivel: 's1', z: Z.sPB, hasta: Z.s1 }, { id: 'P2', nombre: '2° piso', nivel: 's2', z: Z.s1, hasta: Z.s2 }, { id: 'P3', nombre: '3° piso', nivel: 's3', z: Z.s2, hasta: Z.s3 }] },
  { y0: 75, pisos: [{ id: 'P4', nombre: '4° piso', nivel: 's4', z: Z.s3, hasta: Z.s4, estructura: true }] },
  { y0: 60, pisos: [{ id: 'P5', nombre: '5° piso', nivel: 's5', z: Z.s4, hasta: Z.s4 + 2.6, fijo: 2.6, estructura: true }] },
  { y0: 45, pisos: [{ id: 'SM', nombre: 'Sala de máquinas', nivel: 'sSM', z: Z.s5, hasta: Z.sSM }] },
];
const AFUERA = ['revExterior', 'revMedianera'];
const SIN_MEDIANERA = ['PB', 'P1', 'P2'];
const r3 = x => Math.round(x * 1000) / 1000, PASO = 0.05, LADO = [0.03, 0.08, 0.13];
const caja = e => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; e.v.forEach((q, i) => { const k = i % 3; b[k] = Math.min(b[k], q / 100); b[k + 3] = Math.max(b[k + 3], q / 100); }); return b; };
const TRI = tab.elementos.filter(e => ['losa', 'viga'].includes(e.t)).flatMap(e => { const L = []; for (let i = 0; i < e.v.length; i += 9) L.push([0, 3, 6].map(o => [e.v[i + o] / 100, e.v[i + o + 1] / 100, e.v[i + o + 2] / 100])); return L; });
const COL = tab.elementos.filter(e => ['columna', 'tabique'].includes(e.t)).map(caja);
// fondo de losa o viga sobre un punto, por encima de z
function fondo(x, y, z) {
  let m = Infinity;
  for (const [a, b, c] of TRI) { const D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(D) < 1e-9) continue; const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; const h = u * a[2] + v * b[2] + w * c[2]; if (h > z && h < m) m = h; }
  return m;
}
// tope de la viga invertida que hay en un punto: la que sube entre 0,30 y 1,50 m sobre el piso z
const CONTRAFRENTE = 20.6, VIG = tab.elementos.filter(e => e.t === 'viga').flatMap(e => { const L = []; for (let i = 0; i < e.v.length; i += 9) L.push([0, 3, 6].map(o => [e.v[i + o] / 100, e.v[i + o + 1] / 100, e.v[i + o + 2] / 100])); return L; });
function invertida(x, y, z) {
  let m = null;
  for (const [a, b, c] of VIG) { const D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(D) < 1e-9) continue; const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue; const h = u * a[2] + v * b[2] + w * c[2]; if (h > z + 0.3 && h < z + 1.5 && (m == null || h > m)) m = h; }
  return m;
}
// fondo de losa o viga (o solo de losa) sobre un punto, entre dos alturas
const PIEZAS = tab.elementos.filter(e => ['losa', 'viga', 'columna', 'tabique'].includes(e.t)).map(e => { const L = []; for (let i = 0; i < e.v.length; i += 9) L.push([0, 3, 6].map(o => [e.v[i + o] / 100, e.v[i + o + 1] / 100, e.v[i + o + 2] / 100])); return { t: e.t, c: caja(e), L }; });
function alturas({ c: q, L }, x, y) { const H = []; if (x < q[0] || x > q[3] || y < q[1] || y > q[4]) return H; for (const [a, b, c] of L) { const D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(D) < 1e-9) continue; const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D, w = 1 - u - v; if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) H.push(u * a[2] + v * b[2] + w * c[2]); } return H; }
function techo(x, y, z0, z1, tipos) { let m = Infinity; for (const g of PIEZAS) { if (!tipos.includes(g.t) || g.c[5] <= z0 || g.c[2] >= z1) continue; const H = alturas(g, x, y).filter(h => h > z0 && h < z1); if (H.length) m = Math.min(m, ...H); } return m; }
// tope de la estructura que sigue hacia arriba desde z sobre alguno de los puntos (sala de máquinas)
function topeEstructura(pr, z) { for (let antes = -1; antes !== z;) { antes = z; for (const g of PIEZAS) { if (g.c[2] > z + 0.05 || g.c[5] <= z) continue; for (const [x, y] of pr) { const H = alturas(g, x, y); if (H.length && Math.min(...H) <= z + 0.05) z = Math.max(z, ...H); } } } return z; }
// cara interior de esa viga (el filo dibujado cae adentro del hormigón y la lámina no se vería)
const cara = (x, y, z) => { for (let q = x - 0.2; q < x; q += 0.005) if (invertida(q, y, z) != null) return q; return x; };
// Medianera del 3°: mientras no esté dibujada en la planta de 1° a 3°, se toma la del 4°, que coincide (pedido del 22/12/2026)
const medianera = y0 => d.entities.filter(e => /POLYLINE/.test(e.type) && (e.layer || '').startsWith('1.4') && e.vertices.every(q => q.y - y0 + 25.589 > 27 && q.y - y0 + 25.589 < 39));
if (!medianera(90).length) d.entities.push(...medianera(75).map(e => ({ ...e, vertices: e.vertices.map(q => ({ ...q, y: q.y + 15 })) })));
const paños = [], usados = new Set();
// El 5° va fijo a 2,60 m y pasa el nivel donde arranca la sala de máquinas: ahí el revoque ya está contado en el 5°, así que
// el de la sala empieza recién donde termina el del 5° (igual que los muros, que descuentan ese cruce)
const repetido = (x, y, h, z0) => { let m = z0; for (const p of paños) if (p.piso === 'P5') for (const t of p.tramos) { const [a, b, c, e] = t.p; if ((Math.abs(c - a) > Math.abs(e - b)) !== h || t.z0 > z0 || t.z1 <= m) continue; const l = Math.hypot(c - a, e - b); if (l < 0.005) continue; const s = ((x - a) * (c - a) + (y - b) * (e - b)) / l, q = Math.abs((x - a) * (e - b) - (y - b) * (c - a)) / l; if (s >= -0.005 && s <= l + 0.005 && q < 0.05) m = t.z1; } return m; };
for (const B of BANDAS) for (const P of B.pisos) {
  const muros = alb.muros.filter(m => m.piso === P.id && !m.dintel && !m.sobreViga && !m.completa), L = [];
  const dinteles = alb.muros.filter(m => m.piso === P.id && m.dintel);
  // en la sala de máquinas los muros llegan más arriba con las piezas que los completan
  const arriba = alb.muros.filter(m => m.piso === P.id && m.completa);
  const en = (c, x, y, h = 0.005) => x >= c[0] - h && x <= c[2] + h && y >= c[1] - h && y <= c[3] + h;
  for (const e of d.entities) {
    const tipo = /POLYLINE/.test(e.type) && TIPOS[(e.layer || '').slice(0, 3)]; if (!tipo || (tipo === 'revMedianera' && SIN_MEDIANERA.includes(P.id))) continue;
    const v = e.vertices.map(q => [q.x - 41.511, q.y - B.y0 + 25.589]); if (!v.every(q => q[1] > 27 && q[1] < 39)) continue;   // por debajo de 27 están la tabla de m² y su leyenda
    if (e.shape) v.push(v[0].slice());
    const tramos = [];
    for (let i = 1; i < v.length; i++) {
      const [a, b] = [v[i - 1], v[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.005) continue;
      const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = Math.max(1, Math.round(l / PASO));
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) / n * l, x = a[0] + u[0] * s, y = a[1] + u[1] * s, pr = LADO.flatMap(o => [[x - u[1] * o, y + u[0] * o], [x + u[1] * o, y - u[0] * o]]);
        let z1 = null, sin = false, z0 = P.z; const m = pr.map(q => muros.find(m => m.cajas.some(c => en(c, ...q)))).find(Boolean);
        if (m) { usados.add(m.id); z1 = Math.max(m.z1, ...arriba.filter(o => pr.some(q => en(o.cajas[0], ...q))).map(o => o.z1)); z0 = m.z0; }
        // la línea cruza una puerta sin cortarse (baños): solo se revoca el dintel
        const dt = !m && pr.map(q => dinteles.find(o => o.cajas.some(c => en(c, ...q)))).find(Boolean);
        if (dt) { z0 = dt.z0; z1 = dt.z1; }
        else if (!m) sin = !COL.some(c => c[2] < P.z + 1 && c[5] > P.z + 1 && pr.some(q => en([c[0], c[1], c[3], c[4]], ...q)));
        // abertura del contrafrente: solo la viga invertida
        let viga = false;
        if (sin && Math.abs(x - CONTRAFRENTE) < 0.05 && Math.abs(u[0]) < 0.1) { const h = invertida(x, y, P.z); if (h == null) continue; sin = false; viga = true; z1 = h; }
        const est = sin && !!P.estructura; if (est) sin = false;
        if (z1 == null) { const f = Math.min(...pr.slice(-2).map(q => fondo(...q, P.z + 1.2))); z1 = P.fijo ? P.z + P.fijo : Math.min(f, P.hasta); }
        // de losa a losa: del lado del ambiente (el que no tiene muro ni columna) se busca la losa de arriba
        if (!P.fijo && !viga) {
          const solido = k => LADO.some(o => { const q = [x - u[1] * o * k, y + u[0] * o * k]; return [...muros, ...dinteles].some(m => m.cajas.some(c => en(c, ...q))) || COL.some(c => c[2] < P.z + 1 && c[5] > P.z + 1 && en([c[0], c[1], c[3], c[4]], ...q)); });
          const lados = [1, -1].filter(k => !solido(k)), D = [0.15, 0.3, 0.5, 0.7], pto = (o, k) => [x - u[1] * o * k, y + u[0] * o * k], hay = lados.length ? lados : [1, -1];
          // si justo ahí cruza una viga, vale la losa que está al lado (hasta 60 cm a lo largo de la línea)
          let losa = Infinity;
          for (const c of [0, 0.3, -0.3, 0.6, -0.6]) { if (isFinite(losa)) break; losa = Math.min(...hay.flatMap(k => D.map(o => { const [qx, qy] = pto(o, k); return techo(qx + u[0] * c, qy + u[1] * c, P.z + 1.2, P.hasta + 0.3, ['losa']); }).filter(isFinite).slice(0, 1))); }
          const abierto = AFUERA.includes(tipo) && hay.some(k => D.every(o => !isFinite(techo(...pto(o, k), P.z + 1.2, P.hasta + 1.3, ['losa', 'viga']))));
          // caja de escalera: sin losa al lado, el revoque sigue hasta el piso de arriba si sobre el muro hay viga o más ladrillo
          const sigue = () => pr.some(q => isFinite(techo(...q, z1 - 0.05, P.hasta + 0.05, ['losa', 'viga']))) || alb.muros.some(m => m.piso === P.id && m.sobreViga && m.z0 > z1 - 0.05 && pr.some(q => m.cajas.some(c => en(c, ...q))));
          if (tipo === 'revMedianera' && P.id !== 'SM') z1 = P.hasta;
          else if (abierto) { const t = topeEstructura(pr, z1); z1 = P.id === 'SM' ? t : Math.max(z1, Math.min(P.hasta, t)); }
          else if (isFinite(losa)) z1 = P.id === 'SM' ? Math.max(z1, losa) : Math.max(z1, Math.min(P.hasta, losa));
          else if (!AFUERA.includes(tipo) && sigue()) z1 = P.hasta;
        }
        if (P.id === 'SM') { z0 = repetido(x, y, Math.abs(u[0]) > Math.abs(u[1]), z0); if (z1 - z0 < 0.005) continue; }
        const t = tramos.at(-1), p0 = [a[0] + u[0] * k / n * l, a[1] + u[1] * k / n * l], p1 = [a[0] + u[0] * (k + 1) / n * l, a[1] + u[1] * (k + 1) / n * l];
        if (t && t.i === i && t.k === k - 1 && t.sin === sin && t.viga === viga && t.est === est && Math.abs(t.z1 - z1) < 0.005 && Math.abs(t.z0 - z0) < 0.005) { t.b = p1; t.k = k; } else tramos.push({ i, k, a: p0, b: p1, z0, z1, sin, viga, est });
      }
    }
    for (const t of tramos) if (t.viga) for (const k of ['a', 'b']) { const o = t[k === 'a' ? 'b' : 'a'], s = Math.sign(o[1] - t[k][1]) * 0.03; t[k] = [cara(t[k][0], t[k][1] + s, P.z), t[k][1]]; }
    const lg = t => Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]);
    L.push({ est: tramos.filter(t => t.est).reduce((s, t) => s + lg(t) * (t.z1 - t.z0), 0), tipo, tramos, largo: tramos.reduce((s, t) => s + lg(t), 0), sup: tramos.reduce((s, t) => s + lg(t) * (t.z1 - t.z0), 0), sin: tramos.filter(t => t.sin).reduce((s, t) => s + lg(t) * (t.z1 - t.z0), 0), cx: Math.min(...v.map(q => q[0])), cy: Math.min(...v.map(q => q[1])) });
  }
  const orden = Object.values(TIPOS); L.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo) || a.cx - b.cx || a.cy - b.cy);
  L.forEach((o, i) => { const id = P.id + '-' + String(i + 1).padStart(2, '0'); paños.push({ id, nombre: 'RV-' + id, piso: P.id, tipo: o.tipo, largo: r3(o.largo), sup: r3(o.sup), sin: r3(o.sin), ...(o.est > 0.005 ? { est: r3(o.est) } : {}), tramos: o.tramos.map(t => ({ p: [...t.a, ...t.b].map(r3), z0: r3(t.z0), z1: r3(t.z1), ...(t.sin ? { sin: true } : {}), ...(t.est ? { est: true } : {}) })) }); });
}
if (!paños.length) throw new Error('El plano de revoques no tiene líneas en las capas 1.1 a 1.4');
// muros de hoy (de más de 30 cm) que el plano de revoques no toca por ninguna cara
const pelados = alb.muros.filter(m => !m.dintel && !m.sobreViga && !m.completa && m.largo > 0.3 && !usados.has(m.id)).map(m => m.nombre);
const pisos = Object.fromEntries(BANDAS.flatMap(b => b.pisos).map(p => [p.id, { nombre: p.nombre, nivel: p.nivel }]));
fs.writeFileSync(path.join(__dirname, 'revoques.json'), JSON.stringify({ pisos, sinRevoque: pelados, panos: paños }));
for (const p of Object.keys(pisos)) { const Q = paños.filter(o => o.piso === p); console.log(p, Object.values(TIPOS).map(t => { const q = Q.filter(o => o.tipo === t), s = k => q.reduce((a, o) => a + o[k], 0).toFixed(1); return `${t.slice(3)} ${s('largo')}m ${s('sup')}m² (sin ${s('sin')})`; }).join(' · ')); }
const T = k => paños.reduce((a, o) => a + o[k], 0).toFixed(1); console.log(paños.length, 'paños', T('sup'), 'm², sin muro detrás', T('sin')); console.log('muros sin revoque:', pelados.length, pelados.join(' '));
