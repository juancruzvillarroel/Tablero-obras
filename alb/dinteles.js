// Dinteles de Argerich: la mampostería que va sobre cada puerta, desde 2,05 m sobre el piso hasta la losa o la viga.
// Corre después de separar.js (muros ya en tramos rectos) y suma los dinteles a albanileria.json. Misma regla que
// Libertador (lib/alb/armar-muros.js): las cotas del CAD marcan la línea entera de cada muro y pasan por encima de las
// puertas; dentro de cada cota, lo que no tiene muro ni estructura y mide entre 0,50 y 1,60 m es una puerta.
// Las puertas que el CAD no acota se cargan a mano en PUERTAS. También suma los ladrillos que van sobre la viga de
// descanso de la escalera (ver el final).
// Cada dintel es un muro aparte (D-PB-01…), del tipo de la capa de la cota y del ancho del muro donde está.
const fs = require('fs');
const d = require('./muros.json');
const tab = JSON.parse(fs.readFileSync('../skp/tablero-datos.json'));
const A = JSON.parse(fs.readFileSync('albanileria.json'));
const muros = A.muros.filter(m => !m.dintel && !m.sobreViga && !m.completa);
const PASO_LIBRE = 2.05, ANCHO = [0.5, 1.6];
const Z = Object.fromEntries(tab.niveles.map(n => [n.id, n.z]));
// Plantas del CAD (franjas de 15 m) y origen del modelo: los mismos que armar-muros2.js
// fijo: alto supuesto de todo el piso (ver armar-muros2.js)
const BANDAS = [
  { y0: 105, pisos: [{ id: 'PB', z: 0, techo: 'sPB' }] },
  { y0: 90, pisos: [{ id: 'P1', z: Z.sPB, techo: 's1' }, { id: 'P2', z: Z.s1, techo: 's2' }, { id: 'P3', z: Z.s2, techo: 's3' }] },
  { y0: 75, pisos: [{ id: 'P4', z: Z.s3, techo: 's4' }] },
  { y0: 60, pisos: [{ id: 'P5', z: Z.s4, techo: 's5', fijo: 2.6 }] },
  { y0: 45, pisos: [{ id: 'SM', z: Z.s5, techo: 'sSM' }] },
];
const TIPOS = { '1.3 LAD 12 PORTANTE': { tipo: 'portante12', nombre: 'Ladrillo portante 12', esp: 0.15 }, '1.2 LAD 12': { tipo: 'hueco12', nombre: 'Ladrillo hueco 12', esp: 0.15 }, '1.1 LAD 8': { tipo: 'hueco8', nombre: 'Ladrillo hueco 8', esp: 0.10 } };
// Puertas que las cotas del CAD de muros no marcan bien, ubicadas con la planta de arquitectura (RICH 2984_ARQ).
// r: el vano en planta, en metros del modelo. Tienen prioridad sobre lo que salga de una cota en el mismo lugar.
const PUERTAS = [
  { y0: 90, capa: '1.1 LAD 8', r: [13.189, 30.819, 13.269, 31.739] },   // pisos 1 a 3: de la cocina a las habitaciones, sin cota
  { y0: 75, capa: '1.1 LAD 8', r: [15.939, 30.149, 16.019, 31.039] },   // 4° piso: dormitorio; su cota está corrida 20 cm del muro
];
// Vanos abiertos hasta arriba: las cotas los marcan como una puerta, pero no llevan dintel. p: un punto del vano.
const ABIERTOS = [
  { y0: 90, p: [16.04, 34.5] },   // pisos 1 a 3: paso al vestidor
  { y0: 60, p: [19.55, 33.65] },   // 5° piso: paso al vestidor
];
const aM = (p, y0) => [p.x - 41.511, p.y - y0 + 25.589];

// Fondo de losa, viga o escalera sobre un punto
const TRI = {};
function triangulos(e) { const T = []; for (let i = 0; i < e.v.length; i += 9) T.push([0, 3, 6].map(o => [0, 1, 2].map(k => e.v[i + o + k] / 100))); return T; }
for (const e of tab.elementos.filter(e => ['losa', 'viga', 'escalera'].includes(e.t))) (TRI[e.l] ||= []).push(...triangulos(e));
const fondoEn = (nivel, x, y) => fondoTri(TRI[nivel] || [], x, y);
const fondoDe = (els, x, y) => fondoTri(els.flatMap(triangulos), x, y);
function fondoTri(T, x, y) {
  let z = Infinity;
  for (const [a, b, c] of T) {
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-12) continue;
    const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, l3 = 1 - l1 - l2;
    if (Math.min(l1, l2, l3) >= -1e-6) z = Math.min(z, l1 * a[2] + l2 * b[2] + l3 * c[2]);
  }
  return z;
}
const caja = m => [Math.min(...m.cajas.map(r => r[0])), Math.min(...m.cajas.map(r => r[1])), Math.max(...m.cajas.map(r => r[2])), Math.max(...m.cajas.map(r => r[3]))];
// Columnas y tabiques: recintos de la capa de estructura del mismo CAD
const estructura = y0 => d.entities.filter(e => e.type === 'LWPOLYLINE' && e.layer === '1.4 ESTRUCTURA' && e.vertices[0].y >= y0 && e.vertices[0].y < y0 + 15).map(e => e.vertices.map(v => aM(v, y0)));
const dentro = (P, x, y) => { let s = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) s = !s; return s; };

const dinteles = [], sinTecho = [];
for (const B of BANDAS) {
  const EST = estructura(B.y0), vistos = [];
  // Suma el dintel del vano r (ax: 0 si la puerta corre en x, 1 si corre en y) en cada piso de la planta
  const sumar = (r, ax, T, junto) => {
    const h0 = r[ax], ancho = r[ax + 2] - r[ax], t0 = r[1 - ax], t1 = r[3 - ax], med = (t0 + t1) / 2;
    for (const P of B.pisos) {
      // techo: el fondo de losa o viga más repetido sobre el vano
      const tops = {}; for (let s = 0.05; s < ancho; s += 0.05) { const z = ax ? fondoEn(P.techo, med, h0 + s) : fondoEn(P.techo, h0 + s, med); if (isFinite(z) && z > P.z + 0.3 && z <= P.z + 4) { const k = Math.round(z * 100); tops[k] = (tops[k] || 0) + 1; } }
      // Sin estructura justo encima (un hueco en la losa): hasta donde llegan los muros de al lado. Si esos muros tampoco
      // tienen techo (sinLosa: su alto es supuesto), no se sabe hasta dónde va: no se agrega y se avisa.
      let top = P.fijo ? P.z + P.fijo : Object.keys(tops).length ? +Object.entries(tops).sort((p, q) => q[1] - p[1])[0][0] / 100 : null;
      if (top == null) { const v = muros.filter(m => m.piso === P.id && !m.sinLosa).map(m => ({ m, q: caja(m) })).filter(({ q }) => q[0] < r[2] + 0.1 && q[2] > r[0] - 0.1 && q[1] < r[3] + 0.1 && q[3] > r[1] - 0.1); if (v.length) top = Math.min(...v.map(({ m }) => m.z1)); }
      if (top == null) { sinTecho.push(`${P.id} ${r.join(' ')}`); continue; }
      const z0 = +(P.z + PASO_LIBRE).toFixed(3), alto = +(top - z0).toFixed(3); if (alto < 0.05) continue;
      const esp = t1 - t0;
      dinteles.push({ piso: P.id, tipo: T.tipo, nombreTipo: T.nombre, esp: T.esp, espDib: +esp.toFixed(3), cajas: [r], z0, z1: +top.toFixed(3), alto, planta: +(ancho * esp).toFixed(4), largo: +ancho.toFixed(2),
        sup: +(ancho * alto).toFixed(2), vol: +(ancho * esp * alto).toFixed(3), sinLosa: !!P.fijo, dintel: true, vano: +ancho.toFixed(2), sobre: junto.map(s => 'M-' + P.id + s) });
    }
  };
  const aMano = PUERTAS.filter(p => p.y0 === B.y0).map(p => ({ ...p, ax: p.r[2] - p.r[0] >= p.r[3] - p.r[1] ? 0 : 1 }));
  for (const p of aMano) sumar(p.r, p.ax, TIPOS[p.capa], muros.filter(m => m.piso === B.pisos[0].id).filter(m => { const q = caja(m); return q[0] < p.r[2] + 0.03 && q[2] > p.r[0] - 0.03 && q[1] < p.r[3] + 0.03 && q[3] > p.r[1] - 0.03; }).map(m => m.id.slice(B.pisos[0].id.length)));
  for (const e of d.entities) {
    const T = e.type === 'DIMENSION' && TIPOS[e.layer]; if (!T || !e.linearOrAngularPoint1 || !(e.linearOrAngularPoint1.y >= B.y0 && e.linearOrAngularPoint1.y < B.y0 + 15)) continue;
    const a = aM(e.linearOrAngularPoint1, B.y0), b = aM(e.linearOrAngularPoint2, B.y0);
    const ax = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 0 : 1, pe = 1 - ax, lo = Math.min(a[ax], b[ax]), hi = Math.max(a[ax], b[ax]);
    if (Math.abs(a[pe] - b[pe]) > 0.2) continue;   // cota en diagonal: no sigue la línea de un muro
    const p0 = (a[pe] + b[pe]) / 2, piso0 = B.pisos[0].id;
    // muros de ese tipo que están sobre la línea de la cota (también los trocitos que son mochetas)
    const W = muros.filter(m => m.piso === piso0 && m.tipo === T.tipo).map(m => ({ m, r: caja(m) }))
      .filter(({ r }) => r[pe + 2] - r[pe] <= T.esp + 0.03 && [a[pe], b[pe]].some(p => p >= r[pe] - 0.03 && p <= r[pe + 2] + 0.03) && r[ax + 2] > lo - 0.02 && r[ax] < hi + 0.02);
    // Faja del muro: la de sus tramos; sin tramos (vano entre muros de otro tipo), desde la cota hacia los muros vecinos
    let t0, t1;
    if (W.length) { const g = [...W].sort((p, q) => (q.r[ax + 2] - q.r[ax]) - (p.r[ax + 2] - p.r[ax]))[0]; [t0, t1] = [g.r[pe], g.r[pe + 2]]; }
    else {
      const ext = muros.filter(m => m.piso === piso0).map(caja).filter(r => r[pe] <= p0 + 0.2 && r[pe + 2] >= p0 - 0.2 && [lo, hi].some(v => r[ax] <= v + 0.03 && r[ax + 2] >= v - 0.03));
      const c = ext.length ? ext.reduce((s, r) => s + (r[pe] + r[pe + 2]) / 2, 0) / ext.length : p0 + 1;
      [t0, t1] = c >= p0 ? [p0, p0 + T.esp] : [p0 - T.esp, p0];
    }
    // Vanos: lo que queda de la cota sin muro (de cualquier tipo) ni estructura en la faja, de a 1 cm
    const med = (t0 + t1) / 2, todos = muros.filter(m => m.piso === piso0).flatMap(m => m.cajas), n = Math.round((hi - lo) / 0.01);
    const lleno = v => { const [x, y] = ax ? [med, v] : [v, med]; return todos.some(r => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) || EST.some(P => dentro(P, x, y)); };
    for (let i = 0; i < n;) {
      if (lleno(lo + (i + 0.5) * 0.01)) { i++; continue; }
      let j = i; while (j < n && !lleno(lo + (j + 0.5) * 0.01)) j++;
      const h0 = lo + i * 0.01, h1 = lo + j * 0.01, ancho = h1 - h0; i = j;
      if (ancho < ANCHO[0] || ancho > ANCHO[1]) continue;
      const r = (ax ? [t0, h0, t1, h1] : [h0, t0, h1, t1]).map(v => +v.toFixed(3));
      if (vistos.some(q => Math.min(q[2], r[2]) - Math.max(q[0], r[0]) > 0.02 && Math.min(q[3], r[3]) - Math.max(q[1], r[1]) > 0.02)) continue;   // la misma puerta, por otra cota
      if (ABIERTOS.some(v => v.y0 === B.y0 && v.p[0] > r[0] - 0.05 && v.p[0] < r[2] + 0.05 && v.p[1] > r[1] - 0.05 && v.p[1] < r[3] + 0.05)) continue;
      if (aMano.some(p => p.ax === ax && Math.abs((p.r[pe] + p.r[pe + 2]) / 2 - med) < 0.3 && Math.min(p.r[ax + 2], h1) - Math.max(p.r[ax], h0) > 0.3)) continue;   // ya está en PUERTAS
      vistos.push(r);
      const junto = W.filter(({ r: q }) => Math.abs(q[ax + 2] - h0) < 0.05 || Math.abs(q[ax] - h1) < 0.05).map(({ m }) => m.id.slice(piso0.length));
      sumar(r, ax, T, junto);
    }
  }
}
const cuenta = {};
for (const m of dinteles.sort((a, b) => a.piso.localeCompare(b.piso) || a.cajas[0][0] - b.cajas[0][0] || a.cajas[0][1] - b.cajas[0][1])) { const n = String(cuenta[m.piso] = (cuenta[m.piso] || 0) + 1).padStart(2, '0'); m.id = `${m.piso}-D${n}`; m.nombre = `D-${m.piso}-${n}`; }

// --- Ladrillos sobre la viga de descanso de la escalera ---
// El muro que cierra la escalera termina abajo de la viga de descanso (V-desc, a media altura del piso). Entre esa viga
// y la del piso de arriba queda un vano que también se cierra con ladrillo: un muro aparte, del mismo tipo, largo y
// espesor, desde la cara de arriba de la viga de descanso hasta la viga o losa que tiene encima.
const sobreVigas = [];
const PISO = Object.fromEntries(BANDAS.flatMap(B => B.pisos).map(p => [p.id, p]));
for (const m of muros) {
  const P = PISO[m.piso], q = caja(m); if (m.cajas.length > 1 || m.sinLosa) continue;
  const V = tab.elementos.filter(e => e.l === P.techo && e.t === 'viga' && /desc/i.test(e.n)).map(e => { const c = k => { const L = []; for (let i = k; i < e.v.length; i += 3) L.push(e.v[i] / 100); return [Math.min(...L), Math.max(...L)]; }; return { e, x: c(0), y: c(1), z: c(2) }; })
    .find(v => Math.abs(v.z[0] - m.z1) < 0.03 && v.x[0] < q[2] - 0.02 && v.x[1] > q[0] + 0.02 && v.y[0] < q[3] - 0.02 && v.y[1] > q[1] + 0.02);
  if (!V) continue;
  // fondo de la estructura que sigue para arriba: el más repetido a lo largo del muro
  const otras = tab.elementos.filter(e => e.l === P.techo && e !== V.e && ['losa', 'viga'].includes(e.t)), tops = {}, ax = q[2] - q[0] >= q[3] - q[1] ? 0 : 1, med = (q[1 - ax] + q[3 - ax]) / 2;
  for (let s = q[ax] + 0.05; s < q[ax + 2]; s += 0.1) { const z = fondoDe(otras, ...(ax ? [med, s] : [s, med])); if (isFinite(z) && z > V.z[1] + 0.05) { const k = Math.round(z * 100); tops[k] = (tops[k] || 0) + 1; } }
  if (!Object.keys(tops).length) continue;
  const top = +Object.entries(tops).sort((a, b) => b[1] - a[1])[0][0] / 100, z0 = +V.z[1].toFixed(3), alto = +(top - z0).toFixed(3);
  sobreVigas.push({ ...m, id: m.id + 's', nombre: m.nombre + 's', z0, z1: top, alto, sup: +(m.largo * alto).toFixed(2), vol: +(m.planta * alto).toFixed(3), sobreViga: V.e.n });
}

// --- Sala de máquinas: ladrillo hasta la estructura en todo el perímetro ---
// armar-muros2.js le da a cada muro una sola altura, la de las vigas bajas, pero una parte del techo está más arriba
// (losa L3). En cada tramo donde arriba del muro queda un vano se suma un muro aparte (M-SM-…s) hasta la losa o viga
// que tiene encima. Se rellena todo el perímetro, también donde pasa una columna o un tabique del 5° (pedido del
// 21/12/2026: con solo este nivel a la vista se veían huecos); el tablero descuenta del cómputo lo que se pisa con la
// estructura. Solo queda sin ladrillo donde ya hay viga o losa apoyada en el muro.
const completan = [];
const ESTR = tab.elementos.filter(e => ['s5', 'sSM'].includes(e.l) && ['losa', 'viga'].includes(e.t)).map(triangulos);
// de dónde a dónde ocupa cada pieza de estructura la vertical de un punto
const ocupa = (x, y) => ESTR.map(T => [fondoTri(T, x, y), -fondoTri(T.map(t => t.map(p => [p[0], p[1], -p[2]])), x, y)]).filter(q => isFinite(q[0]));
for (const m of muros.filter(m => m.piso === 'SM' && m.cajas.length === 1)) {
  const q = m.cajas[0], ax = q[2] - q[0] >= q[3] - q[1] ? 0 : 1, med = (q[1 - ax] + q[3 - ax]) / 2, tramos = [];
  for (let i = 0, n = Math.round((q[ax + 2] - q[ax]) / 0.01); i < n; i++) {
    const s = q[ax] + (i + 0.5) * 0.01, V = ocupa(...(ax ? [med, s] : [s, med]));
    const fondo = L => { const z = L.map(v => v[0]).filter(z => z > m.z1 + 0.05); return z.length ? +Math.min(...z).toFixed(2) : null; };
    // sin viga ni losa justo encima (sobre una columna): hasta la losa de al lado, del lado de adentro
    const lado = (q[3 - ax] - q[1 - ax]) / 2 + 0.1, apoyada = V.some(v => v[0] <= m.z1 + 0.05 && v[1] > m.z1 + 0.05);
    const top = apoyada ? null : fondo(V) ?? fondo([-lado, lado].flatMap(o => ocupa(...(ax ? [med + o, s] : [s, med + o])))) ?? 0, u = tramos.at(-1);
    if (u && u.top === top) u.b = i + 1; else tramos.push({ a: i, b: i + 1, top });
  }
  // top 0: nada cerca; toma la altura del tramo de al lado, y se juntan los que quedan iguales
  tramos.forEach((t, i) => { if (t.top === 0) t.top = (tramos[i - 1] || {}).top || (tramos[i + 1] || {}).top || null; });
  const L = tramos.reduce((o, t) => { const u = o.at(-1); if (u && u.b === t.a && u.top === t.top) u.b = t.b; else o.push({ ...t }); return o; }, []).filter(t => t.top && t.b - t.a >= 3);
  L.forEach((t, k) => {
    const c = [...q]; c[ax] = +(q[ax] + t.a * 0.01).toFixed(3); c[ax + 2] = +(q[ax] + t.b * 0.01).toFixed(3);
    const largo = c[ax + 2] - c[ax], planta = (c[2] - c[0]) * (c[3] - c[1]), alto = +(t.top - m.z1).toFixed(3), sufijo = 's' + (L.length > 1 ? k + 1 : '');
    completan.push({ ...m, id: m.id + sufijo, nombre: m.nombre + sufijo, cajas: [c], z0: m.z1, z1: t.top, alto, planta: +planta.toFixed(4), largo: +largo.toFixed(2), sup: +(largo * alto).toFixed(2), vol: +(planta * alto).toFixed(3), sinLosa: false, completa: true });
  });
}
A.muros = [...muros, ...sobreVigas, ...completan, ...dinteles];
fs.writeFileSync('albanileria.json', JSON.stringify(A));
for (const m of dinteles) console.log(m.nombre, m.tipo, 'vano', m.vano, 'alto', m.alto, 'z1', m.z1, 'm²', m.sup, m.cajas[0].join(' '), m.sobre.join(','));
console.log('dinteles:', dinteles.length, JSON.stringify(cuenta), dinteles.reduce((a, m) => a + m.sup, 0).toFixed(1), 'm²', sinTecho.length ? '| puertas sin losa ni viga encima (sin dintel): ' + sinTecho.join(' · ') : '');
for (const m of sobreVigas) console.log(m.nombre, 'sobre', m.sobreViga, 'de', m.z0, 'a', m.z1, 'alto', m.alto, 'm²', m.sup);
console.log('sobre vigas de escalera:', sobreVigas.length, '·', sobreVigas.reduce((a, m) => a + m.sup, 0).toFixed(2), 'm²');
for (const m of completan) console.log(m.nombre, 'de', m.z0, 'a', m.z1, 'largo', m.largo, 'm²', m.sup, m.cajas[0].join(' '));
