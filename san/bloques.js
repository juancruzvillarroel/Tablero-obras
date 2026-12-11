// Dónde está de verdad un bloque del plano. En los planos del estudio algunos bloques (PPA, desagües de ducha y
// secundarios, piletas de cocina…) tienen el dibujo a más de 100 m de su punto base: el punto de inserción del
// bloque cae lejísimo de donde se ve el símbolo. Antes se usaba el punto de inserción y las PPA aparecían en
// cualquier lugar (donde por casualidad caía ese punto). Para esos bloques se usa el centro del dibujo, pasado por la
// escala (también espejada), la rotación y la inserción. Los bloques con el dibujo sobre su punto base (bajadas,
// extractores, bocas de acceso) quedan con su punto de inserción, que es el centro del caño.
// uso: const posBloque = require('…/san/bloques.js')(dxf); posBloque(entidadINSERT) → { x, y }
module.exports = function (dxf) {
  const centros = {};
  function centro(nombre) {
    if (nombre in centros) return centros[nombre];
    const b = dxf.blocks && dxf.blocks[nombre];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const sumar = p => { if (!p) return; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); };
    for (const e of (b && b.entities) || []) {
      if (e.vertices) e.vertices.forEach(sumar);
      else if (e.center) { const r = e.radius || 0; sumar({ x: e.center.x - r, y: e.center.y - r }); sumar({ x: e.center.x + r, y: e.center.y + r }); }
    }
    if (!isFinite(x0)) return (centros[nombre] = null);
    const bp = (b && b.position) || { x: 0, y: 0 }, c = { x: (x0 + x1) / 2 - bp.x, y: (y0 + y1) / 2 - bp.y };
    return (centros[nombre] = Math.hypot(c.x, c.y) > 1 ? c : null);   // dibujo sobre su punto base: va la inserción
  }
  return function posBloque(e) {
    const c = centro(e.name); if (!c) return e.position;
    const sx = e.xScale ?? 1, sy = e.yScale ?? 1, r = (e.rotation || 0) * Math.PI / 180, lx = c.x * sx, ly = c.y * sy;
    return { x: e.position.x + lx * Math.cos(r) - ly * Math.sin(r), y: e.position.y + lx * Math.sin(r) + ly * Math.cos(r) };
  };
};
