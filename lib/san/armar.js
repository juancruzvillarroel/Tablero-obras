// Libertador 3174: arma la instalación sanitaria cloacal en 3D a partir de LIB_IS_CL.dxf y la cruza con las vigas
// del modelo de estructura (SketchUp). Es el armado de Condarco (cdc/san/armar.js) adaptado a este plano:
// - El dibujo tiene tres columnas de hojas casi iguales; la que se imprime (la que muestran las ventanas del layout
//   "INSTALACIÓN SANITARIA CLOACAL") es la de la izquierda, x entre 235 y 285. Las otras dos son copias de trabajo.
// - En esa columna las plantas están apiladas cada 35 m, de abajo hacia arriba: fundaciones (y ≈ −95), PB, 1°, 2°, 3°,
//   azotea con la sala de máquinas y techo de la sala de máquinas (y ≈ +115). El layout imprime "1° - 2°" con la
//   hoja del 1°; la del 2° está dibujada aparte (es igual salvo una PPA y un caño) y es la que se usa para el 2°.
// - Alineación con el SketchUp: las 20 bases de la hoja de fundaciones coinciden con las del modelo corriéndolas
//   x −128,705; y +113,82, pero las plantas no están exactamente 35 m arriba de esa hoja: con ese corrimiento las
//   bajadas quedaban ~60 cm al costado de los pases del modelo. Corriendo las plantas x −128,125; y +114,16 (y 35 m
//   menos por cada hoja hacia arriba), 121 de las 171 bajadas de los pisos caen adentro de un pase del SketchUp.
// - No hay subsuelo: en PB los caños van enterrados bajo la losa sobre terreno (−0,07), como en Argerich.
// - Los bloques de desagüe y las PPA que quedan fuera del edificio son la leyenda del plano y copias sueltas: no se
//   leen. Las cámaras de inspección (60×60) sí, aunque estén en el retiro del frente.
// - Pases del ingeniero: los del grupo "Pases" del SketchUp (cada uno con su nombre y medida), por losa.
const fs = require('fs');
const san = JSON.parse(fs.readFileSync('dxf.json'));
// Posición real de los bloques (la PPA y otros tienen el dibujo a más de 100 m de su punto de inserción): san/bloques.js
const posBloque = require('../../san/bloques.js')(san);
const tab = JSON.parse(fs.readFileSync('../tablero-datos.json'));

// ---------- Pisos: hoja de la sanitaria, losa de piso (por donde bajan) y losa de techo ----------
const Z = Object.fromEntries(tab.niveles.map(n => [n.id, n.z]));
Z.terreno = -0.07;   // losa sobre terreno de PB (está en el modelo con la fundación)
// k: número de hoja desde la de fundaciones (cada una 35 m más arriba en el dibujo)
const PISOS = [
  { id: 'PB', nombre: 'Planta baja', k: 1, piso: 'terreno', techo: 'sPB', enterrado: true },
  { id: 'P1', nombre: '1° piso', k: 2, piso: 'sPB', techo: 's1' },
  { id: 'P2', nombre: '2° piso', k: 3, piso: 's1', techo: 's2' },
  { id: 'P3', nombre: '3° piso', k: 4, piso: 's2', techo: 's3' },
  // Azotea: la sala de máquinas tiene losa arriba (techo S.M.); el resto es terraza abierta
  { id: 'AZ', nombre: 'Azotea y sala de máquinas', k: 5, piso: 's3', techo: 'sSM', sm: true },
  // Techo de la sala de máquinas: lo que llega acá son las ventilaciones que salen al exterior
  { id: 'TSM', nombre: 'Techo de sala de máquinas', k: 6, piso: 'sSM', techo: null, azotea: true },
];
// y0: centro de la hoja en el dibujo (identifica la hoja)
PISOS.forEach(p => { p.y0 = -95 + 35 * p.k; });
const aSKP = (x, y, P) => [x - 128.125, y + 114.16 - 35 * P.k];

// ---------- Pases del ingeniero: grupo "Pases" del SketchUp, por losa (según la cota de su cara de arriba) ----------
const PASES = {};
if (fs.existsSync('../skp.json')) {
  const losas = ['terreno', 'sPB', 's1', 's2', 's3', 'sSM'];
  for (const m of JSON.parse(fs.readFileSync('../skp.json')).mallas) {
    if (m.ruta[1] !== 'Pases' || !m.tris.length) continue;
    const b = [[1e9, -1e9], [1e9, -1e9], [1e9, -1e9]];
    m.tris.forEach(t => t.forEach(p => p.forEach((v, i) => { b[i][0] = Math.min(b[i][0], v); b[i][1] = Math.max(b[i][1], v); })));
    const losa = losas.slice().sort((a, c) => Math.abs(Z[a] - b[2][1]) - Math.abs(Z[c] - b[2][1]))[0];
    if (Math.abs(Z[losa] - b[2][1]) > 0.1) continue;
    const r = { n: (m.ruta[2] || '').trim(), x0: b[0][0], y0: b[1][0], x1: b[0][1], y1: b[1][1] };
    const L = PASES[losa] ||= [];
    // el mismo pase repetido en el modelo (copias superpuestas) va una vez
    if (!L.some(o => Math.abs(o.x0 - r.x0) < 0.01 && Math.abs(o.y0 - r.y0) < 0.01 && Math.abs(o.x1 - r.x1) < 0.01 && Math.abs(o.y1 - r.y1) < 0.01)) L.push(r);
  }
}
// Pases de cada piso: los de su losa de piso (por donde bajan sus caños)
PISOS.forEach(p => { p.zPiso = Z[p.piso]; p.zTecho = p.techo ? Z[p.techo] : null; p.pases = PASES[p.piso] ? p.piso : null; });

// ---------- Estructura: losas y vigas por nivel (cajas en planta + cotas) ----------
const cajaDe = v => { const b = [[1e9, -1e9], [1e9, -1e9], [1e9, -1e9]]; for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) { const c = v[i + k] / 100; b[k][0] = Math.min(b[k][0], c); b[k][1] = Math.max(b[k][1], c); } return b; };
const EST = tab.elementos.map(e => ({ id: e.id, n: e.n, t: e.t, l: e.l, b: cajaDe(e.v) }));
const losaEn = (nivel, x, y) => EST.find(e => e.l === nivel && e.t === 'losa' && x >= e.b[0][0] && x <= e.b[0][1] && y >= e.b[1][0] && y <= e.b[1][1]);
// Fondo de losa en un punto: si no hay losa (vacío, escalera), se toma 15 cm bajo la cota.
const fondoLosa = (nivel, x, y) => { const l = losaEn(nivel, x, y); return l ? l.b[2][0] : Z[nivel] - 0.15; };

// ---------- Lectura del DXF ----------
const limpiar = s => (s || '').replace(/\\P/g, ' ').replace(/\{|\}|\\[A-Za-z][^;]*;/g, '').replace(/%%C/gi, 'Ø').trim();
// En la hoja del piso y dentro del edificio (con el retiro del frente en PB, donde están las cámaras)
const enHoja = (p, P) => {
  if (!p || p.x < 235 || p.x > 285 || Math.abs(p.y - P.y0) >= 17.5) return false;
  const [x, y] = aSKP(p.x, p.y, P);
  return x > 115.5 && x < 141 && y > (P.enterrado ? 8.5 : 10.5) && y < 28.5;
};
const dSeg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; let t = L ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
const dPoli = (p, v) => Math.min(...v.slice(1).map((q, i) => dSeg(p, v[i], q)));
const SISTEMA = l => ({ 'CL_PRIMARIA': 'primaria', 'CL_SECUNDARIA': 'secundaria', 'CLOACA SECUNDARIA': 'secundaria', 'VENTILACIÓN': 'ventilacion' }[l]);
// Diámetro según el espesor de la polilínea (la ventilación de Ø63 está dibujada con 6 cm)
const DIAM = w => w >= 0.1 ? 0.11 : w >= 0.055 ? 0.063 : 0.04;
// Extractores de los baños: el conducto que sale de ellos es extracción, no ventilación de la cloaca
const EXTRACTOR = n => /09145517$/.test(n);

const caños = [], verticales = [], avisos = [], notasUsadas = [], piezas = [], ppaTextos = [], artTextos = [];
const TIPO_ART = [[/INODORO/i, 'inodoro'], [/BIDET/i, 'bidet'], [/BACHA|LAVATORIO/i, 'bacha'], [/DUCHA/i, 'ducha'], [/^P\.?C\.?$|PILETA/i, 'pileta'], [/LAVARROPAS/i, 'lavarropas'], [/LAVA?VAJILLAS|LAVAJILLAS/i, 'lavajillas']];
// "Desvío por CR de 7° piso" / "por cielorraso del 8°": la losa bajo la que corre (cielorraso del piso N = losa s/ N).
// "Desvío por CR" sin piso: el cielorraso de abajo del propio piso (lo normal). Los % de las notas no son pisos.
const losaDeNota = t => { const m = t.match(/(?:cielorraso|\bCR)\.?\s*(?:de |del )?(planta baja|\d+)\s*°/i); return m ? (/planta/i.test(m[1]) ? 'sPB' : 's' + m[1]) : null; };
for (const P of PISOS) {
  const ents = san.entities.filter(e => enHoja(e.type === 'INSERT' ? posBloque(e) : (e.vertices && e.vertices[0]) || e.position || e.startPoint || e.center, P));
  const textos = ents.filter(e => e.type === 'MTEXT' || e.type === 'TEXT').map(e => ({ p: e.position || e.startPoint, t: limpiar(e.text) }));
  const notas = textos.filter(t => /contrapiso|por pared|hasta pared|cielorraso|\bCR\b|abajo de la viga|camara|c[aá]mara|embutid/i.test(t.t));
  const aa = textos.filter(t => /AIRE ACONDICIONADO/i.test(t.t));
  for (const t of textos) { const m = TIPO_ART.find(([re]) => re.test(t.t)); if (m) artTextos.push({ piso: P, tipo: m[1], p: aSKP(t.p.x, t.p.y, P) }); }
  textos.filter(t => /(^|[^A-Z])P.?P.?A.?([^A-Z]|$)/.test(t.t)).forEach(t => ppaTextos.push({ piso: P, p: aSKP(t.p.x, t.p.y, P) }));
  const ins = ents.filter(e => e.type === 'INSERT').map(e => ({ n: e.name.replace('ART_IS 1$0$ART_IS-Cloacal$0$', ''), l: e.layer, p: posBloque(e) }));
  const sumideros = ins.filter(i => (i.n === 'IS_110-Corte' || i.n === 'PPA' || /bacc/.test(i.n)));
  const locales = [], usadas = new Set();
  // --- tramos horizontales: polilíneas con espesor de caño ---
  for (const e of ents.filter(e => (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE'))) {
    let sis = SISTEMA(e.layer); if (!sis) continue;
    const w = +(e.width || e.vertices[0].startWidth || 0).toFixed(3);
    if (w < 0.035 || (e.shape && e.vertices.some(v => v.bulge))) continue; // símbolos, flechas y cámaras (2 y 3 cm)
    const v = e.vertices.filter((p, i, a) => !i || Math.hypot(p.x - a[i - 1].x, p.y - a[i - 1].y) > 0.002);
    if (v.length < 2) continue;
    let L = 0; for (let i = 1; i < v.length; i++) L += Math.hypot(v[i].x - v[i - 1].x, v[i].y - v[i - 1].y);
    if (L < 0.04) continue;
    // Flechas de sentido de escurrimiento: una "V" corta con los extremos juntos.
    if (L < 0.3 && Math.hypot(v[0].x - v[v.length - 1].x, v[0].y - v[v.length - 1].y) < 0.2) continue;
    if (sis === 'secundaria' && aa.some(t => dPoli(t.p, v) < 0.6) && w <= 0.032) sis = 'aire';
    const d = DIAM(w);
    // Nota que aplica: la más cercana a menos de 40 cm (55 cm las de desvío por cielorraso, que se escriben más lejos)
    const cerca = notas.map(t => ({ ...t, d: dPoli(t.p, v), nota0: t })).filter(t => t.d < (/cielorraso|\bCR\b|hasta pared/i.test(t.t) ? 0.6 : 0.4)).sort((a, b) => a.d - b.d);
    // En los techos lo que corre va sobre la losa (salidas de ventilación); en PB, enterrado bajo la losa sobre terreno
    let modo = P.azotea ? 'contrapiso' : P.enterrado ? 'enterrado' : 'cielorraso', nota = null, nivelCielo = P.piso;
    // El desagüe de aire acondicionado va embutido en muro; el ducto del extractor, en el cielorraso del propio baño.
    if (sis === 'aire') modo = 'muro';
    // El conducto que sale del extractor de un baño (bloque 09145517) es extracción: va siempre por el cielorraso del
    // mismo piso donde está el extractor (bajo la losa de techo), y no toma las notas de desvío de las montantes
    // (criterio de Juan en Condarco).
    if (sis === 'ventilacion' && [v[0], v[v.length - 1]].some(p => ins.some(i => EXTRACTOR(i.n) && Math.hypot(i.p.x - p.x, i.p.y - p.y) < 0.2))) { sis = 'extraccion'; modo = 'cielorraso'; nivelCielo = P.techo; }
    cerca.forEach(t => usadas.add(t.nota0));
    for (const t of (modo === 'muro' || sis === 'extraccion' || P.azotea ? [] : cerca)) {
      if (/contrapiso/i.test(t.t)) { modo = 'contrapiso'; nota = t.t; break; }
      if (/por pared/i.test(t.t)) { modo = 'pared'; nota = t.t; break; }
      // Cocina: va colgado por debajo de la mesada hasta la pared y ahí baja (confirmado por Juan).
      if (/hasta pared/i.test(t.t)) { modo = 'mesada'; nota = t.t; break; }
      if (/abajo de la viga/i.test(t.t)) { modo = 'bajo_viga'; nota = t.t; break; }
      if (/cielorraso|\bCR\b/i.test(t.t)) {
        const n = losaDeNota(t.t);
        modo = 'cielorraso'; nivelCielo = n && Z[n] !== undefined ? n : P.enterrado ? P.techo : P.piso; nota = t.t; break;
      }
    }
    // Sentido de escurrimiento: termina en el extremo más cercano a una bajada, PPA o boca de acceso.
    const dS = p => Math.min(...sumideros.map(s => Math.hypot(s.p.x - p.x, s.p.y - p.y)), 99);
    let pts = dS(v[0]) < dS(v[v.length - 1]) ? v.slice().reverse() : v.slice();
    // Cocina: el Ø40 que une la pileta (rótulo P.C.) con la boca de acceso (rótulo B.A.) no va colgado: sale de la
    // pileta bajo la mesada hasta la pared, baja por la pared y por contrapiso llega a la B.A. (criterio del estudio).
    if (sis === 'secundaria' && modo === 'cielorraso' && !nota) {
      const rot = (re, p) => textos.some(t => re.test(t.t) && Math.hypot(t.p.x - p.x, t.p.y - p.y) < 0.3);
      const PC = /^P\.?\s*C\.?$/i, BA = /^B\.?\s*A\.?$/i, a = v[0], b = v[v.length - 1];
      if (rot(PC, a) && rot(BA, b)) { modo = 'cocina'; pts = v.slice(); }
      else if (rot(PC, b) && rot(BA, a)) { modo = 'cocina'; pts = v.slice().reverse(); }
    }
    locales.push({ piso: P, sis, d, modo, nota, nivelCielo, v, pts: pts.map(p => aSKP(p.x, p.y, P)), L });
  }
  // Notas de "por contrapiso" / "baja por pared" sin flecha y sin caño al lado: no se adivina a qué tramo van (se avisa
  // una vez por hoja, no en cada piso de la planta tipo).
  if (PISOS.find(q => q.y0 === P.y0) === P) for (const t of notas.filter(t => /contrapiso|por pared/i.test(t.t) && !usadas.has(t)))
    avisos.push(`${P.nombre}: la nota "${t.t}" no está junto a ningún caño; esos tramos quedaron por cielorraso.`);
  // Las montantes se desvían juntas (cloacal, ventilación y pluvial) aunque la nota esté junto a una sola:
  // la nota de desvío pasa a los Ø110 que corren a menos de 30 cm del tramo anotado.
  for (const a of locales.filter(c => c.nota && /cielorraso/i.test(c.nota))) {
    for (const b of locales) {
      if (b === a || b.nota || b.d < 0.1 || b.sis === 'extraccion' || b.modo !== a.modo && b.modo !== 'cielorraso' && b.modo !== 'enterrado') continue;
      // Corre al lado en todo su largo (no alcanza con que toque el tramo anotado en un extremo).
      const dmax = Math.max(...b.v.map(p => dPoli(p, a.v)));
      if (dmax < 0.45) { b.modo = 'cielorraso'; b.nivelCielo = a.nivelCielo; b.nota = a.nota; }
    }
  }
  for (const c of locales) {
    // "Desvío por cielorraso de 3ro" en la hoja que se repite para 2° y 3°: va una sola vez.
    if (c.nivelCielo !== P.piso && c.modo === 'cielorraso' && P.id !== 'PB' && c.sis !== 'extraccion' && Z[c.nivelCielo] !== P.zTecho) continue;
    delete c.v; caños.push(c);
    if (c.nota) notasUsadas.push(`${P.nombre}: "${c.nota}"`);
  }
  // --- verticales ---
  for (const i of ins) {
    const [x, y] = aSKP(i.p.x, i.p.y, P);
    const sis = SISTEMA(i.l);
    // 09145517 es el extractor del baño (va en el cielorraso, no baja): no se modela como vertical.
    // Un "IS_110-Corte" pluvial junto al texto "Embudo de lluvia" es el embudo del balcón: baja solo hasta el cielorraso.
    const embudo = (sis === 'pluvial') && textos.some(t => /embudo/i.test(t.t) && Math.hypot(t.p.x - i.p.x, t.p.y - i.p.y) < 0.8)
      && caños.some(c => c.piso === P && c.sis === 'pluvial' && [c.pts[0], c.pts[c.pts.length - 1]].some(p => Math.hypot(p[0] - x, p[1] - y) < 0.15));
    if (i.n === 'IS_110-Corte' && embudo) {
      verticales.push({ piso: P, tipo: 'embudo', sis: 'pluvial', d: 0.110, x, y }); piezas.push({ tipo: 'embudo', piso: P.id, x, y, z: P.zPiso });
      // El caño del embudo arranca en el embudo: ese extremo es aguas arriba.
      const c = caños.find(c => c.piso === P && c.sis === 'pluvial' && Math.hypot(c.pts[c.pts.length - 1][0] - x, c.pts[c.pts.length - 1][1] - y) < 0.15);
      if (c) c.pts.reverse();
    }
    else if (i.n === 'IS_110-Corte') verticales.push({ piso: P, tipo: 'montante', sis: sis || 'primaria', d: 0.110, x, y });
    else if (/bacc/.test(i.n)) piezas.push({ tipo: 'ba', piso: P.id, x, y, z: P.zPiso });
    // En este plano el Ø63 de la capa de ventilaciones es la montante CV Ø63 que acompaña a cada CDV Ø110
    else if (i.n === 'IS_CL-63' && sis === 'ventilacion') verticales.push({ piso: P, tipo: 'montante', sis, d: 0.063, x, y });
    else if (i.n === 'IS_CL-63') verticales.push({ piso: P, tipo: 'artefacto', sis: sis || 'secundaria', d: 0.063, x, y });
    else if (i.n === 'PPA') { verticales.push({ piso: P, tipo: 'PPA', sis: 'secundaria', d: 0.110, x, y }); piezas.push({ tipo: 'ppa', piso: P.id, x, y, z: P.zPiso }); }
    else if (/^ca_ba_wc/.test(i.n) && P.id !== 'PB') {
      // Inodoro: la descarga es el extremo del caño de Ø110 más cercano al artefacto.
      const c = caños.filter(c => c.piso === P && c.sis === 'primaria').flatMap(c => [c.pts[0]]).map(p => ({ p, d: Math.hypot(p[0] - x, p[1] - y) })).sort((a, b) => a.d - b.d)[0];
      if (c && c.d < 0.9) verticales.push({ piso: P, tipo: 'inodoro', sis: 'primaria', d: 0.110, x: c.p[0], y: c.p[1] });
    }
  }
  // --- números de bajada: círculo de referencia + número; cada hoja numera las suyas ---
  const SIS_MARCA = { CL_PRIMARIA: 'primaria', 'VENTILACIÓN': 'ventilacion' };
  const marcas = ents.filter(e => e.type === 'LWPOLYLINE' && e.shape && e.vertices.some(v => v.bulge) && SIS_MARCA[e.layer]).map(e => {
    const c = { x: (e.vertices[0].x + e.vertices[1].x) / 2, y: (e.vertices[0].y + e.vertices[1].y) / 2 };
    const n = textos.filter(t => /^\d+$/.test(t.t)).map(t => ({ t: t.t, d: Math.hypot(t.p.x - c.x, t.p.y - c.y) })).sort((a, b) => a.d - b.d)[0];
    return n && n.d < 0.5 ? { sis: SIS_MARCA[e.layer], num: n.t, p: aSKP(c.x, c.y, P) } : null;
  }).filter(Boolean)
    // En algunas hojas la referencia está dibujada dos veces, una encima de la otra: va una sola vez
    .filter((m, i, L) => L.findIndex(o => o.sis === m.sis && o.num === m.num && Math.hypot(o.p[0] - m.p[0], o.p[1] - m.p[1]) < 0.05) === i);
  // Se asigna cada referencia a la montante más cercana de su sistema (la referencia se dibuja al costado).
  const libres = verticales.filter(v => v.piso === P && v.tipo === 'montante');
  for (const m of marcas.map(m => ({ ...m, cand: libres.filter(v => v.sis === m.sis).map(v => ({ v, d: Math.hypot(v.x - m.p[0], v.y - m.p[1]) })).sort((a, b) => a.d - b.d) })).sort((a, b) => (a.cand[0]?.d ?? 99) - (b.cand[0]?.d ?? 99))) {
    const c = m.cand.find(c => !c.v.num && c.d < 3.2); if (c) c.v.num = m.num; else avisos.push(`${P.nombre}: la referencia ${m.sis} ${m.num} no tiene montante cerca.`);
  }
}
// Hoja 2y3: los caños por defecto se repiten en 2° y 3° (ya están: la hoja se recorre una vez por piso).

// ---------- Desvíos de montantes por cielorraso ----------
// Un desvío por cielorraso del piso P recibe la montante que baja del piso de arriba y la corre hasta donde sigue
// bajando. Aguas arriba es el extremo donde la hoja de arriba tiene una montante. En la hoja de P, la montante
// dibujada en ese extremo no baja por el piso P: se saca.
const hojaArriba = P => PISOS.find((q, i) => i > PISOS.indexOf(P) && q.y0 !== P.y0);
const desvios = caños.filter(c => c.modo === 'cielorraso' && c.nivelCielo !== c.piso.piso && c.nota && /cielorraso/i.test(c.nota));
for (const c of desvios) {
  const A = hojaArriba(c.piso); if (!A) continue;
  const montA = verticales.filter(v => v.piso === A && v.tipo === 'montante');
  const dA = p => Math.min(...montA.map(v => Math.hypot(v.x - p[0], v.y - p[1])), 99);
  if (dA(c.pts[c.pts.length - 1]) < dA(c.pts[0])) { c.pts.reverse(); }
  const [ux, uy] = c.pts[0];
  for (let i = verticales.length - 1; i >= 0; i--) {
    const v = verticales[i];
    if (v.tipo === 'montante' && v.piso.y0 === c.piso.y0 && Math.hypot(v.x - ux, v.y - uy) < 0.25) verticales.splice(i, 1);
  }
}

// ---------- Cotas de cada tramo ----------
const CONTRAPISO = 0.10, CIELO_EXTRACCION = 2.30;   // m: piso terminado sobre la losa; cielorraso de los baños
const pend = d => d >= 0.1 ? 1 / 60 : 0.02;
const R = c => c.d / 2;
const vigasDe = nivel => EST.filter(e => e.l === nivel && e.t === 'viga');
function cruzaRect(a, b, r) { // Liang-Barsky en planta
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - r.b[0][0]], [dx, r.b[0][1] - a[0]], [-dy, a[1] - r.b[1][0]], [dy, r.b[1][1] - a[1]]]) {
    if (p === 0) { if (q < 0) return null; } else { const t = q / p; if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; } }
  }
  return t1 - t0 > 1e-4 ? [t0, t1] : null;
}
for (const c of caños) {
  const P = c.piso; let z0;
  const [x0, y0] = c.pts[0];
  if (c.modo === 'enterrado') z0 = P.zPiso - 0.30 - R(c);
  else if (c.modo === 'contrapiso') z0 = P.zPiso + 0.01 + R(c);
  else if (c.modo === 'pared') z0 = P.zPiso + 0.25;
  else if (c.modo === 'muro') z0 = P.zPiso + 0.30;
  else if (c.modo === 'mesada' || c.modo === 'cocina') z0 = P.zPiso + 0.45;
  else if (c.modo === 'cielorraso' || c.modo === 'bajo_viga') {
    const niv = c.nivelCielo || P.techo;
    z0 = fondoLosa(niv, x0, y0) - 0.03 - R(c);
    if (c.modo === 'bajo_viga') {
      let fondo = Infinity;
      for (let i = 1; i < c.pts.length; i++) for (const vg of vigasDe(niv)) if (cruzaRect(c.pts[i - 1], c.pts[i], vg)) fondo = Math.min(fondo, vg.b[2][0]);
      if (fondo < Infinity) z0 = fondo - 0.03 - R(c);
    }
  }
  // Ductos de los extractores de baño: siempre por el cielorraso, a 2,30 m del nivel de piso terminado (criterio de
  // Juan). El ducto va apoyado arriba del cielorraso. Piso terminado = losa + contrapiso, carpeta y solado (0,10 m).
  if (c.sis === 'extraccion') z0 = P.zPiso + CONTRAPISO + CIELO_EXTRACCION + R(c);
  // Pendiente escrita en la nota ("desvío por cielorraso de 2.5%", "1,5% de pendiente")
  const mp = c.nota && c.nota.match(/(\d+(?:[.,]\d+)?)\s*%/); if (mp) c.pend = +mp[1].replace(',', '.') / 100;
  const s = c.sis === 'ventilacion' || c.sis === 'extraccion' ? 0 : c.pend ?? (c.modo === 'contrapiso' || c.sis === 'aire' ? 0.01 : pend(c.d));
  let acc = 0; c.p3 = [[x0, y0, z0]];
  for (let i = 1; i < c.pts.length; i++) { acc += Math.hypot(c.pts[i][0] - c.pts[i - 1][0], c.pts[i][1] - c.pts[i - 1][1]); c.p3.push([...c.pts[i], z0 - s * acc]); }
  // Cocina: bajo mesada hasta la pared (2° punto), baja por la pared y sigue por contrapiso hasta la B.A.
  if (c.modo === 'cocina' && c.pts.length >= 3) {
    const zc = P.zPiso + 0.01 + R(c), pared = c.p3[1];
    c.p3 = [c.p3[0], pared, [pared[0], pared[1], zc]];
    let a = 0; for (let i = 2; i < c.pts.length; i++) { a += Math.hypot(c.pts[i][0] - c.pts[i - 1][0], c.pts[i][1] - c.pts[i - 1][1]); c.p3.push([...c.pts[i], zc - 0.01 * a]); }
  }
}
// La B.A. de la cocina está donde arranca el caño que baja (Ø63 primaria): el Ø40 termina ahí.
for (const c of caños.filter(c => c.modo === 'cocina')) {
  const fin = c.p3[c.p3.length - 1];
  const o = caños.find(o => o.piso === c.piso && o.sis === 'primaria' && Math.hypot(o.p3[0][0] - fin[0], o.p3[0][1] - fin[1]) < 0.25);
  if (o) { fin[0] = o.p3[0][0]; fin[1] = o.p3[0][1]; }
  piezas.push({ tipo: 'ba', piso: c.piso.id, x: fin[0], y: fin[1], z: c.piso.zPiso });
}
// Cocina: el caño va bajo la mesada hasta la pared y ahí baja. La pared es el extremo con un pase del ingeniero
// más cerca; en ese extremo se agrega la bajada hasta el cielorraso de abajo.
const rectsIng = P => (PASES[P.pases] || []).map(r => ({ ...r }));
const dRect = (x, y, r) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
for (const c of caños.filter(c => c.modo === 'mesada')) {
  const rs = rectsIng(c.piso), dp = p => Math.min(...rs.map(r => dRect(p[0], p[1], r)), 99);
  if (dp(c.p3[0]) < dp(c.p3[c.p3.length - 1])) { c.p3.reverse(); c.pts.reverse(); }
  const [x, y, z] = c.p3[c.p3.length - 1];
  verticales.push({ piso: c.piso, tipo: 'mesada', sis: c.sis, d: c.d, x, y, z1: z, fija: true });
}
const salidaDe = (c, fin) => { const n = c.p3.length, [a, b] = fin ? [c.p3[n - 1], c.p3[n - 2]] : [c.p3[0], c.p3[1]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l].map(v => Math.round(v * 1000) / 1000); };
// PPA: el plano la rotula con texto; va en el nudo (extremos de caños) más poblado a menos de 70 cm del rótulo.
for (const t of ppaTextos) {
  const P = t.piso, ext = [];
  // el rótulo es de un bloque PPA que ya está a menos de 80 cm: no se agrega otra
  if (verticales.some(v => v.piso === P && v.tipo === 'PPA' && !v.fija && Math.hypot(v.x - t.p[0], v.y - t.p[1]) < 0.8)) continue;
  for (const c of caños.filter(c => c.piso === P && (c.sis === 'secundaria' || c.sis === 'primaria') && c.nivelCielo === P.piso)) for (const f of [0, 1]) ext.push({ c, f, e: c.p3[f ? c.p3.length - 1 : 0] });
  let mejor = null;
  for (const a of ext) {
    if (Math.hypot(a.e[0] - t.p[0], a.e[1] - t.p[1]) > 0.7) continue;
    const grupo = ext.filter(b => Math.hypot(b.e[0] - a.e[0], b.e[1] - a.e[1]) < 0.1);
    const puntaje = grupo.length * 10 - Math.hypot(a.e[0] - t.p[0], a.e[1] - t.p[1]);
    if (!mejor || puntaje > mejor.puntaje) mejor = { puntaje, a, grupo };
  }
  if (!mejor || mejor.grupo.length < 2) {
    if (verticales.some(v => v.piso === P && v.tipo === 'PPA' && Math.hypot(v.x - t.p[0], v.y - t.p[1]) < 0.8)) continue;
    avisos.push(`${P.nombre}: no ubiqué la PPA rotulada cerca de (${t.p[0].toFixed(2)}, ${t.p[1].toFixed(2)}).`); continue; }
  const [x, y] = mejor.a.e, z = Math.min(...mejor.grupo.map(g => g.e[2]));
  for (const g of mejor.grupo) { g.e[0] = x; g.e[1] = y; g.c.ppa = (g.c.ppa || []).concat(g.f); }
  if (verticales.some(v => v.tipo === 'PPA' && v.piso === P && Math.hypot(v.x - x, v.y - y) < 0.1)) continue;
  verticales.push({ piso: P, tipo: 'PPA', sis: 'secundaria', d: 0.110, x, y, z1: P.zPiso, fija: true, zFija: z - 0.06 });
  piezas.push({ tipo: 'ppa', piso: P.id, x, y, z: P.zPiso, zFondo: z - 0.06, entradas: mejor.grupo.map(g => salidaDe(g.c, g.f)) });
}
// Verticales: montantes atraviesan el piso entero; caídas de artefactos van del artefacto al cielorraso de abajo.
for (const v of verticales) {
  if (v.fija) { v.z0 = v.zFija ?? (v.piso.piso ? fondoLosa(v.piso.piso, v.x, v.y) - 0.1 : -0.40); continue; }
  const P = v.piso;
  const bajo = P.piso ? fondoLosa(P.piso, v.x, v.y) - 0.1 : -0.40;
  if (v.tipo === 'montante') {
    v.z0 = bajo;
    // Techos: la ventilación atraviesa la losa y sale 60 cm. Sala de máquinas: donde no hay losa arriba es la
    // terraza del 10°, y la ventilación sale ahí mismo.
    if (P.azotea) v.z1 = P.zPiso + 0.6;
    else if (P.sm && !losaEn(P.techo, v.x, v.y)) v.z1 = P.zPiso + (v.sis === 'ventilacion' ? 0.6 : 0.1);
    else v.z1 = fondoLosa(P.techo, v.x, v.y) - 0.1;
  }
  else { v.z1 = P.zPiso + (v.tipo === 'artefacto' ? 0.45 : v.tipo === 'inodoro' ? 0.02 : 0.0); v.z0 = bajo; }
  // Artefacto que descarga en un caño que va por pared o contrapiso: no atraviesa la losa ahí.
  const arriba = caños.find(c => c.piso === P && (c.modo === 'pared' || c.modo === 'contrapiso' || c.modo === 'mesada') && c.p3.some(p => Math.hypot(p[0] - v.x, p[1] - v.y) < 0.12));
  if (v.tipo !== 'montante' && arriba) v.z0 = Math.min(...arriba.p3.map(p => p[2]));
}
// Extremos libres de aguas arriba de los caños colgados: ahí sube la descarga del artefacto atravesando la losa.
const cerca = (P, x, y, salvo) => caños.some(c => c !== salvo && c.piso === P && c.pts.some((q, i) => i && dSeg({ x, y }, { x: c.pts[i - 1][0], y: c.pts[i - 1][1] }, { x: q[0], y: q[1] }) < 0.06));
for (const c of caños.filter(c => ((c.modo === 'cielorraso' || c.modo === 'bajo_viga') && c.nivelCielo === c.piso.piso || c.modo === 'enterrado') && c.sis !== 'extraccion')) {
  const [x, y, z] = c.p3[0];
  if (cerca(c.piso, x, y, c) || verticales.some(v => v.piso === c.piso && Math.hypot(v.x - x, v.y - y) < 0.12)) continue;
  verticales.push({ piso: c.piso, tipo: 'artefacto', sis: c.sis, d: c.d, x, y, z0: z, z1: c.piso.zPiso + 0.02 });
}

// ---------- Uniones entre caños (piezas de unión) ----------
// codo: cambio de dirección entre una vertical y un tramo; ramal: un caño acomete a otro que sigue;
// cupla: dos tramos alineados que se empalman. Las cotas se ajustan para que las piezas cierren.
const uniones = [];
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };
const r3 = x => Math.round(x * 1000) / 1000;
function proyectar(c, x, y) {
  let best = null;
  for (let i = 1; i < c.p3.length; i++) {
    const a = c.p3[i - 1], b = c.p3[i], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    let t = L ? ((x - a[0]) * dx + (y - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y);
    if (!best || d < best.d) best = { d, i, t, z: a[2] + (b[2] - a[2]) * t, dir: norm([dx, dy, b[2] - a[2]]), x: a[0] + t * dx, y: a[1] + t * dy };
  }
  return best;
}
// Dirección del tramo saliendo desde un extremo (0 = inicio, 1 = fin)
const salida = (c, fin) => { const n = c.p3.length; const [a, b] = fin ? [c.p3[n - 1], c.p3[n - 2]] : [c.p3[0], c.p3[1]]; return norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); };
const extremo = (c, fin) => c.p3[fin ? c.p3.length - 1 : 0];
const colgados = c => ['cielorraso', 'bajo_viga', 'enterrado'].includes(c.modo) && c.sis !== 'extraccion';
// 1) Caídas de artefactos, PPA, embudos e inodoros: abajo empalman con el tramo colgado del piso.
for (const v of verticales.filter(v => ['artefacto', 'inodoro', 'embudo'].includes(v.tipo) && v.z0 < v.piso.zPiso)) {
  let mejor = null;
  for (const c of caños.filter(c => c.piso === v.piso && colgados(c) && (c.nivelCielo === v.piso.piso || c.modo === 'enterrado'))) {
    const p = proyectar(c, v.x, v.y); if (p.d < 0.15 && (!mejor || p.d < mejor.p.d)) mejor = { c, p };
  }
  if (!mejor) continue;
  const { c, p } = mejor;
  const fin = [0, 1].find(f => { const e = extremo(c, f); return Math.hypot(e[0] - v.x, e[1] - v.y) < 0.12; });
  if (fin !== undefined) {
    const e = extremo(c, fin); e[0] = v.x; e[1] = v.y; v.z0 = e[2];
    uniones.push({ tipo: 'codo', sis: c.sis, d: Math.max(c.d, v.d), p: [v.x, v.y, e[2]], a: [0, 0, 1], b: salida(c, fin) });
  } else {
    v.x = p.x; v.y = p.y; v.z0 = p.z;
    uniones.push({ tipo: 'ramal', sis: c.sis, d: c.d, dr: v.d, p: [p.x, p.y, p.z], a: p.dir, b: [0, 0, 1] });
  }
}
// 2) Extremos de tramos contra montantes: ramal en la montante (o codo si es el arranque o la llegada de la montante).
const usados = new Set();
for (const c of caños.filter(colgados)) for (const fin of [0, 1]) {
  if ((c.ppa || []).includes(fin)) continue;
  const e = extremo(c, fin);
  const m = verticales.filter(v => v.tipo === 'montante' && Math.hypot(v.x - e[0], v.y - e[1]) < 0.2 && e[2] > v.z0 - 0.4 && e[2] < v.z1 + 0.4)
    .sort((a, b) => Math.hypot(a.x - e[0], a.y - e[1]) - Math.hypot(b.x - e[0], b.y - e[1]))[0];
  if (!m) continue;
  e[0] = m.x; e[1] = m.y; usados.add(c.p3 + fin);
  const out = salida(c, fin);
  if (Math.abs(e[2] - m.z1) < 0.25) { m.z1 = e[2]; uniones.push({ tipo: 'codo', sis: c.sis, d: Math.max(c.d, m.d), p: [...e], a: [0, 0, -1], b: out }); }
  else if (Math.abs(e[2] - m.z0) < 0.25 && fin === 1) { m.z0 = e[2]; uniones.push({ tipo: 'codo', sis: c.sis, d: Math.max(c.d, m.d), p: [...e], a: [0, 0, 1], b: out }); }
  else { m.z0 = Math.min(m.z0, e[2] - 0.05); m.z1 = Math.max(m.z1, e[2] + 0.05); uniones.push({ tipo: 'ramal', sis: m.sis, d: m.d, dr: c.d, p: [...e], a: [0, 0, 1], b: out }); }
}
// 3) Extremos de tramos contra otros tramos del mismo piso y misma cota aproximada.
for (const c of caños.filter(colgados)) for (const fin of [0, 1]) {
  if (usados.has(c.p3 + fin) || (c.ppa || []).includes(fin)) continue;
  const e = extremo(c, fin);
  let mejor = null;
  for (const o of caños.filter(o => o !== c && o.piso === c.piso && colgados(o) && o.nivelCielo === c.nivelCielo)) {
    const p = proyectar(o, e[0], e[1]); if (p.d < 0.08 && Math.abs(p.z - e[2]) < 0.35 && (!mejor || p.d < mejor.p.d)) mejor = { o, p };
  }
  if (!mejor) continue;
  const { o, p } = mejor;
  // El tramo que acomete se corre en altura para llegar justo a la cota del otro (mantiene su pendiente).
  const dz = p.z - e[2]; if (Math.abs(dz) > 1e-4) c.p3.forEach(q => q[2] += dz);
  e[0] = p.x; e[1] = p.y; usados.add(c.p3 + fin);
  const enExtremo = (p.i === 1 && p.t < 0.02) || (p.i === o.p3.length - 1 && p.t > 0.98);
  const out = salida(c, fin);
  if (enExtremo) {
    const finO = p.i === 1 && p.t < 0.02 ? 0 : 1; usados.add(o.p3 + finO);
    const outO = salida(o, finO), ang = Math.acos(Math.max(-1, Math.min(1, -(out[0] * outO[0] + out[1] * outO[1] + out[2] * outO[2]))));
    uniones.push({ tipo: ang > 0.26 ? 'codo' : 'cupla', sis: c.sis, d: Math.max(c.d, o.d), p: [p.x, p.y, p.z], a: outO, b: out });
  } else uniones.push({ tipo: 'ramal', sis: o.sis, d: o.d, dr: c.d, p: [p.x, p.y, p.z], a: p.dir, b: out });
}
// ---------- Artefactos: cada rótulo se ubica en la descarga compatible más cercana ----------
// Inodoro: descarga de Ø110. Pileta de cocina: arranque del caño bajo mesada. El resto: descargas de Ø40/Ø63.
// El frente del artefacto mira hacia donde está escrito el rótulo (el plano no trae los bloques de artefactos).
const artefactos = [];
for (const P of PISOS) {
  const cand = [];
  for (const v of verticales.filter(v => v.piso === P && (v.tipo === 'artefacto' || v.tipo === 'inodoro'))) cand.push({ x: v.x, y: v.y, d: v.d, sis: v.sis });
  for (const c of caños.filter(c => c.piso === P && ['mesada', 'cocina', 'pared', 'contrapiso'].includes(c.modo))) cand.push({ x: c.p3[0][0], y: c.p3[0][1], d: c.d, sis: c.sis, mesada: c.modo === 'mesada' || c.modo === 'cocina' });
  const labels = artTextos.filter(t => t.piso === P);
  const pares = [];
  for (const [i, t] of labels.entries()) for (const [j, c] of cand.entries()) {
    const dist = Math.hypot(c.x - t.p[0], c.y - t.p[1]);
    // Las puntas de los caños de ventilación no son descargas (un Ø110 de ventilación se confundía con un inodoro).
    const ok = c.sis !== 'ventilacion' && (t.tipo === 'inodoro' ? c.d >= 0.1 : c.d < 0.1);
    if (!ok || dist > 1.4) continue;
    pares.push({ i, j, puntaje: dist - (t.tipo === 'pileta' && c.mesada ? 0.6 : 0) });
  }
  pares.sort((a, b) => a.puntaje - b.puntaje);
  const usadoL = new Set(), usadoC = new Set();
  for (const p of pares) {
    if (usadoL.has(p.i) || usadoC.has(p.j)) continue;
    usadoL.add(p.i); usadoC.add(p.j);
    const t = labels[p.i], c = cand[p.j];
    let fx = t.p[0] - c.x, fy = t.p[1] - c.y; const L = Math.hypot(fx, fy);
    if (L < 0.15) { fx = 1; fy = 0; } else { fx /= L; fy /= L; }
    // Se redondea a la dirección ortogonal más cercana: los artefactos van contra paredes.
    if (Math.abs(fx) > Math.abs(fy)) { fx = Math.sign(fx); fy = 0; } else { fy = Math.sign(fy); fx = 0; }
    artefactos.push({ tipo: t.tipo, piso: P.id, x: r3(c.x), y: r3(c.y), z: P.zPiso, frente: [fx, fy], d: c.d, sis: c.sis });
  }
  // Inodoros cuya caída empalma a mitad de un caño de Ø110: se busca el caño más cercano y se agrega la caída.
  labels.forEach((t, i) => {
    if (usadoL.has(i) || t.tipo !== 'inodoro') return;
    let mejor = null;
    for (const c of caños.filter(c => c.piso === P && c.d >= 0.1 && c.sis === 'primaria' && colgados(c) && c.nivelCielo === P.piso)) {
      const p = proyectar(c, t.p[0], t.p[1]); if (p.d < 1.2 && (!mejor || p.d < mejor.p.d)) mejor = { c, p };
    }
    if (!mejor) return;
    const { c, p } = mejor; usadoL.add(i);
    const ini = c.p3[0], fin = c.p3[c.p3.length - 1];
    const extremoCerca = [[ini, 0], [fin, 1]].find(([e]) => Math.hypot(e[0] - p.x, e[1] - p.y) < 0.45);
    let x = p.x, y = p.y, z = p.z;
    if (extremoCerca) { [x, y, z] = extremoCerca[0]; uniones.push({ tipo: 'codo', sis: 'primaria', d: 0.11, p: [x, y, z], a: [0, 0, 1], b: salida(c, extremoCerca[1]) }); }
    else uniones.push({ tipo: 'ramal', sis: 'primaria', d: c.d, dr: 0.11, p: [x, y, z], a: p.dir, b: [0, 0, 1] });
    verticales.push({ piso: P, tipo: 'inodoro', sis: 'primaria', d: 0.11, x, y, z0: z, z1: P.zPiso + 0.02 });
    let fx = t.p[0] - x, fy = t.p[1] - y; if (Math.abs(fx) > Math.abs(fy)) { fx = Math.sign(fx) || 1; fy = 0; } else { fy = Math.sign(fy) || 1; fx = 0; }
    artefactos.push({ tipo: 'inodoro', piso: P.id, x: r3(x), y: r3(y), z: P.zPiso, frente: [fx, fy], d: 0.11, sis: 'primaria' });
  });
  labels.forEach((t, i) => { if (!usadoL.has(i)) { artefactos.push({ tipo: t.tipo, piso: P.id, x: r3(t.p[0]), y: r3(t.p[1]), z: P.zPiso, frente: [1, 0], sinDescarga: true }); } });
}
// ---------- Artefactos de la planta de arquitectura (lib/arq/artefactos.json) ----------
// La arquitectura manda: cada inodoro, bidet, bacha y pileta va donde está en la planta de arquitectura, mirando
// hacia donde mira ahí. Toma la descarga (diámetro, sistema y dónde está) del artefacto que se ubicó arriba por los
// rótulos del plano sanitario: el más cercano compatible del mismo piso, a menos de 1,5 m (el plano sanitario
// llama "bacha" también a las piletas). Los que el plano sanitario tiene y la arquitectura no (por ejemplo, una
// bacha dibujada con líneas y no con bloque) quedan como estaban y se avisa. Las duchas, lavarropas y lavavajillas
// no tienen bloque en la arquitectura: siguen saliendo del plano sanitario.
const avisosArq = [];
if (fs.existsSync('../arq/artefactos.json')) {
  const ARQ = JSON.parse(fs.readFileSync('../arq/artefactos.json', 'utf8')).artefactos;
  const compat = (a, b) => a === b || (['bacha', 'pileta'].includes(a) && ['bacha', 'pileta'].includes(b));
  const usados = new Set(), nuevos = [];
  for (const P of PISOS) {
    for (const q of ARQ.filter(q => q.piso === P.id)) {
      // primero los que tienen descarga; uno sin descarga igual se toma (es el mismo artefacto: si no, quedaría doble)
      const cerca = (a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y);
      const libres = artefactos.filter(a => a.piso === P.id && !usados.has(a) && compat(a.tipo, q.tipo));
      const conD = libres.filter(a => !a.sinDescarga).sort(cerca)[0];
      const v = conD && Math.hypot(conD.x - q.x, conD.y - q.y) < 1.5 ? conD : libres.sort(cerca)[0];
      const con = v && Math.hypot(v.x - q.x, v.y - q.y) < 1.5 ? v : null;
      if (con) usados.add(con);
      nuevos.push({ tipo: q.tipo, piso: P.id, x: q.x, y: q.y, z: P.zPiso, frente: q.frente, centrado: true, fuente: 'arquitectura',
        ...(con && !con.sinDescarga ? { d: con.d, sis: con.sis, desc: [con.x, con.y] } : { sinDescarga: true }) });
      if (!con || con.sinDescarga) avisosArq.push(`${P.nombre}: ${q.tipo} de la arquitectura sin descarga en el plano sanitario`);
    }
  }
  const tiposArq = new Set(['inodoro', 'bidet', 'bacha', 'pileta']);
  for (const a of artefactos) {
    if (usados.has(a)) continue;
    if (!tiposArq.has(a.tipo)) { nuevos.push(a); continue; }
    const P = PISOS.find(p => p.id === a.piso);
    // Del plano sanitario, sin par en la arquitectura: queda donde estaba y se avisa
    nuevos.push(a); avisosArq.push(`${P ? P.nombre : a.piso}: ${a.tipo} del plano sanitario que no está en la planta de arquitectura`);
  }
  artefactos.length = 0; artefactos.push(...nuevos);
}
// Cámaras de inspección de PB: cuadrados de 60x60 (polilínea cerrada de 2 cm) en la capa de primaria, rotulados
// "C.I. 60x60". Tres están en el retiro del frente y una adentro.
for (const e of san.entities.filter(e => e.layer === 'CL_PRIMARIA' && e.type === 'LWPOLYLINE' && e.vertices.length >= 4)) {
  const xs = e.vertices.map(v => v.x), ys = e.vertices.map(v => v.y);
  const cerrada = e.shape || Math.hypot(xs[0] - xs[xs.length - 1], ys[0] - ys[ys.length - 1]) < 0.01;
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const c = { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 };
  if (cerrada && Math.abs(w - 0.6) < 0.05 && Math.abs(h - 0.6) < 0.05 && enHoja(c, PISOS[0])) {
    const [x, y] = aSKP(c.x, c.y, PISOS[0]);
    piezas.push({ tipo: 'camara', piso: 'PB', x, y, z: PISOS[0].zPiso });
  }
}

// ---------- Pases requeridos vs pases del ingeniero ----------
const pasesReq = [];
for (const v of verticales) { const P = v.piso; if (!P.pases) continue; if (v.z0 < P.zPiso && v.z1 > P.zPiso - 0.05) pasesReq.push({ piso: P, x: v.x, y: v.y, d: v.d, sis: v.sis, origen: v.tipo }); }
// Tramos "por pared, baja en pase": el extremo de aguas abajo baja en un pase.
for (const c of caños.filter(c => c.modo === 'pared' || c.modo === 'contrapiso')) {
  const [x, y] = c.pts[c.pts.length - 1]; if (c.piso.pases) pasesReq.push({ piso: c.piso, x, y, d: c.d, sis: c.sis, origen: c.modo });
}
const pasesIng = [];
for (const P of PISOS.filter(p => p.pases)) for (const r of PASES[P.pases] || []) pasesIng.push({ piso: P, ...r, usado: false });
for (const q of pasesReq) {
  // "Baja en pase" no dice exactamente dónde: se acepta un pase a menos de 50 cm del extremo.
  const tol = (q.origen === 'pared' || q.origen === 'contrapiso' || q.origen === 'mesada' ? 0.5 : 0.10) + q.d / 2;
  const p = pasesIng.find(p => p.piso === q.piso && q.x >= p.x0 - tol && q.x <= p.x1 + tol && q.y >= p.y0 - tol && q.y <= p.y1 + tol);
  q.ok = !!p; if (p) p.usado = true;
}
// Un pase del ingeniero que cae sobre la traza de un caño colgado es la caída de un artefacto que empalma ahí.
for (const p of pasesIng.filter(p => !p.usado)) {
  const c = { x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2 }, r = Math.max(p.x1 - p.x0, p.y1 - p.y0) / 2;
  p.usado = caños.some(k => k.piso === p.piso && (k.modo === 'cielorraso' || k.modo === 'bajo_viga') && k.nivelCielo === p.piso.piso &&
    k.pts.some((q, i) => i && dSeg(c, { x: k.pts[i - 1][0], y: k.pts[i - 1][1] }, { x: q[0], y: q[1] }) < r + 0.05));
  if (p.usado) p.artefacto = true;
}
// Pases del ingeniero que no usa la sanitaria (pueden ser de otras instalaciones).
// Se deduplican los requeridos muy cercanos (mismo pase).
const dedup = []; for (const q of pasesReq) { if (!dedup.some(o => o.piso === q.piso && Math.hypot(o.x - q.x, o.y - q.y) < 0.06)) dedup.push(q); else { const o = dedup.find(o => o.piso === q.piso && Math.hypot(o.x - q.x, o.y - q.y) < 0.06); o.ok = o.ok || q.ok; o.d = Math.max(o.d, q.d); } }

// ---------- Cruces de caños con vigas y columnas ----------
const cruces = [];
for (const c of caños.filter(c => c.modo === 'cielorraso' || c.modo === 'bajo_viga')) {
  const niv = c.nivelCielo || c.piso.techo;
  for (let i = 1; i < c.p3.length; i++) {
    for (const vg of vigasDe(niv)) {
      const t = cruzaRect(c.p3[i - 1], c.p3[i], vg); if (!t) continue;
      const zTop = c.p3[i - 1][2] + R(c);
      if (zTop > vg.b[2][0] + 0.005 && c.p3[i - 1][2] - R(c) < vg.b[2][1]) {
        const tm = (t[0] + t[1]) / 2, x = c.p3[i - 1][0] + (c.p3[i][0] - c.p3[i - 1][0]) * tm, y = c.p3[i - 1][1] + (c.p3[i][1] - c.p3[i - 1][1]) * tm;
        if (!cruces.some(k => k.viga === vg.n && k.nivel === niv && Math.hypot(k.x - x, k.y - y) < 0.3))
          cruces.push({ piso: c.piso.nombre, nivel: niv, viga: vg.n, vigaId: vg.id, sis: c.sis, d: c.d, x, y, z: c.p3[i - 1][2], alto: +(vg.b[2][1] - vg.b[2][0]).toFixed(2) });
      }
    }
  }
}

// ---------- Salida ----------
const r2 = x => Math.round(x * 100) / 100;
const NOMSIS = { primaria: 'Cloacal primaria', secundaria: 'Cloacal secundaria', pluvial: 'Pluvial', ventilacion: 'Ventilación', extraccion: 'Extracción baños', aire: 'Desagüe aire acond.' };
// En el tablero la losa sobre terreno de PB va con la fundación (nivel "base"): así se la nombra en la salida
const LOSA = id => id === 'terreno' ? 'base' : id;
// Avisos de la arquitectura, agrupados ("1° piso: 2 bacha del plano sanitario que no está en la planta de arquitectura")
{ const c = {}; for (const x of avisosArq) c[x] = (c[x] || 0) + 1; for (const [x, n] of Object.entries(c)) { const [p, r] = x.split(": "); avisos.push(p + ": " + n + " " + r + "."); } }
const out = { tramos: [], pases: [], pasesSinUso: [], cruces: [], notas: [...new Set(notasUsadas)], avisos };
let n = 0;
for (const c of caños) out.tramos.push({ id: 'T' + (++n), piso: c.piso.id, sis: c.sis, d: c.d, modo: c.modo, nota: c.nota, largo: r2(c.p3.reduce((a, p, i) => i ? a + Math.hypot(p[0] - c.p3[i - 1][0], p[1] - c.p3[i - 1][1], p[2] - c.p3[i - 1][2]) : 0, 0)), p: c.p3.flat().map(v => Math.round(v * 100)) });
for (const v of verticales) out.tramos.push({ id: 'T' + (++n), piso: v.piso.id, sis: v.sis, d: v.d, modo: v.tipo === 'montante' ? 'montante' : 'caida', tipoV: v.tipo, num: v.num, nota: null, largo: r2(v.z1 - v.z0), p: [v.x, v.y, v.z0, v.x, v.y, v.z1].map(q => Math.round(q * 100)) });
out.pases = dedup.map((q, i) => ({ id: 'P' + (i + 1), piso: q.piso.id, losa: LOSA(q.piso.piso), x: r2(q.x), y: r2(q.y), z: q.piso.zPiso, d: q.d, sis: q.sis, origen: q.origen, ok: q.ok }));
out.pasesSinUso = pasesIng.filter(p => !p.usado).map(p => ({ piso: p.piso.id, losa: LOSA(p.piso.piso), x0: r2(p.x0), y0: r2(p.y0), x1: r2(p.x1), y1: r2(p.y1), z: p.piso.zPiso }));
out.pasesIng = pasesIng.map(p => ({ piso: p.piso.id, losa: LOSA(p.piso.piso), n: p.n, x0: r2(p.x0), y0: r2(p.y0), x1: r2(p.x1), y1: r2(p.y1), z: p.piso.zPiso, usado: p.usado }));
out.cruces = cruces.map((k, i) => ({ id: 'X' + (i + 1), ...k, x: r2(k.x), y: r2(k.y), z: r2(k.z) }));
out.artefactos = artefactos;
out.piezas = piezas.map(p => ({ ...p, x: r3(p.x), y: r3(p.y) }));
out.uniones = uniones.map(u => ({ ...u, p: u.p.map(r3), a: u.a.map(r3), b: u.b.map(r3) }));
// nivel: la losa con la que se muestra cada piso en el tablero (la de su techo; los techos, con la de la sala de máquinas)
out.pisos = PISOS.map(p => ({ id: p.id, nombre: p.nombre, z: p.zPiso, nivel: p.techo || p.piso }));
out.sistemas = NOMSIS;
// PPA y embudos apoyados en la losa que tienen realmente debajo; los que caen fuera del edificio no van (san/apoyar.js)
{ const r = require('../../san/apoyar.js')(out, tab.elementos, id => (PISOS.find(p => p.id === id) || {}).nombre || id); out.avisos.push(...r.avisos); }
fs.writeFileSync('sanitaria.json', JSON.stringify(out));

// Resumen
const met = {}; out.tramos.forEach(t => { const k = `${NOMSIS[t.sis]} Ø${Math.round(t.d * 1000)}`; met[k] = (met[k] || 0) + t.largo; });
console.log('tramos', out.tramos.length, '| metros:'); Object.entries(met).sort().forEach(([k, v]) => console.log('  ', k.padEnd(30), v.toFixed(1)));
console.log('pases requeridos', out.pases.length, 'con pase del ingeniero', out.pases.filter(p => p.ok).length);
PISOS.forEach(P => { const l = out.pases.filter(p => p.piso === P.id); if (l.length) console.log('  ', P.nombre, l.length, 'req,', l.filter(p => !p.ok).length, 'sin pase |', out.pasesSinUso.filter(p => p.piso === P.id).length, 'pases ing. sin caño'); });
console.log('cruces con vigas', out.cruces.length); out.cruces.forEach(k => console.log('  ', k.piso, '| bajo', k.nivel, '|', k.viga, '(alto', k.alto + ')', '|', NOMSIS[k.sis], 'Ø' + Math.round(k.d * 1000)));
console.log('modos', JSON.stringify(caños.reduce((a, c) => (a[c.modo] = (a[c.modo] || 0) + 1, a), {})));
console.log(out.notas.join('\n'));
