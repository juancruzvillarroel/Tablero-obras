// Apoya las piletas de patio abiertas (PPA) y los embudos pluviales sobre la losa que tienen realmente debajo.
// Lo usan los armados de la sanitaria de todas las obras (san/armar.js, lib/san/armar.js, cdc/san/armar.js).
// - Los planos ubican cada pieza en el nivel del piso, pero en balcones y terrazas la losa suele estar rebajada: la
//   pieza quedaba volando unos centímetros (35 cm algunos embudos de Argerich). Se baja a la cara de arriba de la
//   losa que está debajo, mirada con los triángulos de la estructura (no con la caja, que en losas con forma de L o
//   con agujeros miente). Justo encima del pase de la pieza no hay losa: se busca en un anillo alrededor.
// - El caño que baja de la pieza (su caída) se acorta para que empiece en la pieza bajada; el fondo de la PPA queda
//   donde estaba, así sigue empalmando con los caños.
// - Una pieza sin losa debajo en 50 cm a la redonda está fuera del edificio (una copia suelta o la leyenda del
//   plano): no se dibuja y se avisa.
const SUBIR_MAX = 0.05, BAJAR_MAX = 0.6, RADIO = [0, 0.15, 0.3, 0.5];

// Cara de arriba de las losas (y bases y vigas de fundación, para PB): triángulos casi horizontales que miran arriba
function carasDeArriba(elementos) {
  const T = [];
  for (const e of elementos) {
    if (!['losa', 'base', 'viga_fundacion'].includes(e.t)) continue;
    const v = e.v;
    for (let i = 0; i + 8 < v.length; i += 9) {
      const a = [v[i] / 100, v[i + 1] / 100, v[i + 2] / 100], b = [v[i + 3] / 100, v[i + 4] / 100, v[i + 5] / 100], c = [v[i + 6] / 100, v[i + 7] / 100, v[i + 8] / 100];
      const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(nz) < 1e-6 || Math.abs(a[2] - b[2]) > 0.01 || Math.abs(a[2] - c[2]) > 0.01) continue;   // no horizontal
      T.push({ a, b, c, z: (a[2] + b[2] + c[2]) / 3, n: e.n, x0: Math.min(a[0], b[0], c[0]), x1: Math.max(a[0], b[0], c[0]), y0: Math.min(a[1], b[1], c[1]), y1: Math.max(a[1], b[1], c[1]) });
    }
  }
  return T;
}
const adentro = (t, x, y) => {
  if (x < t.x0 || x > t.x1 || y < t.y0 || y > t.y1) return false;
  const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const d1 = s(t.a, t.b), d2 = s(t.b, t.c), d3 = s(t.c, t.a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};
// La cara de losa más alta debajo de (x, y) que no esté más de SUBIR_MAX por encima de z ni más de BAJAR_MAX abajo
function losaBajo(T, x, y, z) {
  for (const r of RADIO) {
    const puntos = r ? Array.from({ length: 8 }, (_, k) => [x + r * Math.cos(k * Math.PI / 4), y + r * Math.sin(k * Math.PI / 4)]) : [[x, y]];
    let mejor = null;
    for (const [px, py] of puntos) for (const t of T) if (t.z <= z + SUBIR_MAX && t.z >= z - BAJAR_MAX && adentro(t, px, py) && (!mejor || t.z > mejor.z)) mejor = t;
    if (mejor) return mejor;
  }
  return null;
}

// out: la salida de la sanitaria (piezas y tramos en el formato de sanitaria.json); nombre: id de piso → nombre
module.exports = function apoyar(out, elementos, nombre = id => id) {
  const T = carasDeArriba(elementos), avisos = [], quedan = [];
  let bajadas = 0;
  for (const p of out.piezas) {
    if (p.tipo !== 'ppa' && p.tipo !== 'embudo') { quedan.push(p); continue; }
    const t = losaBajo(T, p.x, p.y, p.z);
    if (!t) { avisos.push(`${nombre(p.piso)}: ${p.tipo === 'ppa' ? 'PPA' : 'embudo'} fuera del edificio (sin losa debajo) en (${p.x.toFixed(2)}, ${p.y.toFixed(2)}): no se dibuja.`); continue; }
    const nuevo = Math.round(t.z * 1000) / 1000, antes = p.z;
    if (Math.abs(nuevo - antes) > 0.005) {
      if (p.tipo === 'ppa') { const fondo = p.zFondo ?? antes - 0.3; p.zFondo = Math.min(fondo, nuevo - 0.12); }
      p.z = nuevo; bajadas++;
      // la caída (y cualquier punta de caño que llegaba a la rejilla) empieza en la pieza bajada
      for (const tr of out.tramos) {
        let cambio = false;
        for (let i = 0; i < tr.p.length; i += 3) {
          const x = tr.p[i] / 100, y = tr.p[i + 1] / 100, z = tr.p[i + 2] / 100;
          if (Math.hypot(x - p.x, y - p.y) < 0.12 && z > nuevo - 0.02 && z <= antes + 0.05) { tr.p[i + 2] = Math.round((nuevo - (p.tipo === 'embudo' ? 0.14 : 0.01)) * 100); cambio = true; }
        }
        if (cambio) { let L = 0; for (let i = 3; i < tr.p.length; i += 3) L += Math.hypot(tr.p[i] - tr.p[i - 3], tr.p[i + 1] - tr.p[i - 2], tr.p[i + 2] - tr.p[i - 1]) / 100; tr.largo = Math.round(L * 100) / 100; }
      }
    }
    quedan.push(p);
  }
  out.piezas = quedan;
  return { avisos, bajadas };
};
