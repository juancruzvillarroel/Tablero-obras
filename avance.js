// Avance de obra compartido: qué elementos están hechos en cada obra, con fecha y desde qué compu se marcó.
// Está en docs/avance.json, que se publica con la página: la página online lo lee directo de GitHub Pages (no hace
// falta rearmar la página para ver lo último) y el tablero de cada compu lo lee de su copia.
//   { "<obra>": { "<id del elemento>": { "h": true|false, "f": "fecha ISO", "por": "compu" } } }
// Se guarda también lo desmarcado (h: false): así, si dos compus marcan a la vez, en cada elemento gana lo último.
//
// Marcar desde el tablero (servidor-tablero.js, POST /api/avance) anota el cambio en esta compu enseguida y lo deja
// en respaldo/avance-pendiente.json hasta que se publica. La publicación espera unos segundos sin cambios (tildar
// varias cosas seguidas sale en un solo commit), trae lo último de GitHub, junta lo pendiente encima, por elemento
// gana la marca más nueva, y sube solo docs/avance.json. Si otra compu publicó en el medio, vuelve a juntar y a
// probar: nunca choca, porque se junta elemento por elemento. TABLERO_SIN_PUBLICAR=1: no publica (para probar).
const fs = require('fs'), path = require('path'), os = require('os');
const RAIZ = __dirname, REL = 'docs/avance.json', ARCH = path.join(RAIZ, REL), PEND = path.join(RAIZ, 'respaldo', 'avance-pendiente.json');
const leerJ = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return def; } };
const escribirJ = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };

// Junta cambios sobre una base: en cada elemento queda la marca más nueva
function juntar(base, cambios) {
  const out = JSON.parse(JSON.stringify(base || {}));
  for (const c of cambios) {
    const o = out[c.obra] ||= {};
    for (const id of c.ids) { const ya = o[id]; if (!ya || ya.f <= c.f) o[id] = { h: !!c.hecho, f: c.f, por: c.por }; }
  }
  return out;
}
const pendientes = () => leerJ(PEND, []);
// Lo que se ve en esta compu: lo publicado (la copia local) más lo que falta publicar
const actual = () => juntar(leerJ(ARCH, {}), pendientes());

let espera = null, publicando = false, ultimo = null;   // ultimo: { ok, fecha, motivo }
function marcar(obra, ids, hecho) {
  if (!obra || !Array.isArray(ids) || !ids.length) throw new Error('Faltan los elementos');
  if (ids.length > 5000 || ids.some(id => typeof id !== 'string' || id.length > 200)) throw new Error('Pedido no válido');
  const c = { obra: String(obra), ids, hecho: !!hecho, f: new Date().toISOString(), por: os.hostname() };
  const P = pendientes(); P.push(c); escribirJ(PEND, P);
  programar();
  return actual()[obra] || {};
}
function programar(ms = 15000) { clearTimeout(espera); espera = setTimeout(() => publicar().catch(() => {}), ms); }

// Publicar lo pendiente. ocupado(): true si hay una carga de archivos en curso (usa git): se espera a que termine.
let ocupado = () => false;
async function publicar() {
  const P = pendientes(); if (!P.length) return { publicado: true };
  if (publicando || ocupado()) { programar(20000); return { publicado: false, motivo: 'esperando' }; }
  publicando = true;
  const { correr, hayGitHub, anotar, sincronizar } = require('./actualizar.js')._git;
  try {
    if (!(await hayGitHub())) { ultimo = { ok: false, fecha: new Date().toISOString(), motivo: process.env.TABLERO_SIN_PUBLICAR ? 'no se publica (prueba)' : 'sin GitHub' }; escribirJ(ARCH, juntar(leerJ(ARCH, {}), P)); return ultimo; }
    for (let intento = 0; intento < 4; intento++) {
      // la copia local vuelve a la del repositorio antes de traer lo último (así no choca al traer)
      // (si todavía no está en el repositorio, se borra: lo marcado está en la lista de pendientes y se vuelve a escribir)
      try { await correr('git', ['checkout', '--', REL], RAIZ); } catch (e) { try { fs.unlinkSync(ARCH); } catch (x) { /* no estaba */ } }
      await sincronizar();
      const juntado = juntar(leerJ(ARCH, {}), P);
      escribirJ(ARCH, juntado);
      await correr('git', ['add', '--', REL], RAIZ);
      if (!(await correr('git', ['diff', '--cached', '--name-only', '--', REL], RAIZ)).trim()) { escribirJ(PEND, pendientes().slice(P.length)); ultimo = { ok: true, fecha: new Date().toISOString() }; return ultimo; }
      const n = new Set(P.flatMap(c => c.ids.map(id => c.obra + '/' + id))).size, obras = [...new Set(P.map(c => c.obra))].join(', ');
      await correr('git', ['commit', '-m', `Avance de obra: ${n} elemento${n === 1 ? '' : 's'} (${obras})\n\nMarcado desde ${os.hostname()}`, '--', REL], RAIZ);
      try {
        await correr('git', ['push'], RAIZ, 180000);
        escribirJ(PEND, pendientes().slice(P.length));   // lo que se marcó mientras se publicaba queda para la próxima
        ultimo = { ok: true, fecha: new Date().toISOString() };
        anotar('avance publicado:', n, 'elementos', obras);
        if (pendientes().length) programar(5000);
        return ultimo;
      } catch (e) {
        // otra compu publicó en el medio: se deshace el commit (el archivo queda) y se vuelve a juntar
        await correr('git', ['reset', '--soft', 'HEAD~1'], RAIZ);
        await correr('git', ['reset', '-q', '--', REL], RAIZ);
      }
    }
    throw new Error('no se pudo publicar después de varios intentos');
  } catch (e) {
    ultimo = { ok: false, fecha: new Date().toISOString(), motivo: e.message };
    try { require('./actualizar.js')._git.anotar('avance sin publicar:', e.message); } catch (x) { /* sin registro */ }
    escribirJ(ARCH, juntar(leerJ(ARCH, {}), P));   // en esta compu se sigue viendo lo marcado
    programar(120000);                              // se reintenta en dos minutos
    return ultimo;
  } finally { publicando = false; }
}
const estado = () => ({ avance: actual(), pendientes: pendientes().length, ultimo });
// arrancar(): lo llama el servidor al prender. Si quedó algo sin publicar (se apagó la compu), se publica.
// (armar-tablero.js también carga este módulo, solo para leer el avance: ahí no se programa nada)
const arrancar = () => { if (pendientes().length) programar(30000); };
module.exports = { marcar, publicar, estado, actual, juntar, arrancar, ponerOcupado: f => { ocupado = f; } };
