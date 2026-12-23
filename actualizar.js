// Vuelve a cargar al tablero un archivo de una obra (el SketchUp o un CAD) y rearma todo lo que depende de él.
// uso: node actualizar.js <proyecto> <índice del archivo en proyectos.json>   (también lo usa servidor-tablero.js)
//
// Pasos: 1) copia el archivo de la carpeta de la obra (OneDrive) a la carpeta de trabajo; 2) lo convierte:
// el SketchUp se abre con SketchUp 2023 y exportar.rb vuelca sus piezas a skp.json; los DWG se pasan a DXF con
// AutoCAD (accoreconsole) y se leen con dxf-parser; 3) corre la cadena de la obra (extracción, superposiciones,
// instalación, muros); 4) arma el tablero y lo prueba (smoke.js). Antes de empezar guarda un respaldo de todo
// lo que se va a pisar: si algún paso falla, vuelve todo como estaba y el tablero queda con la versión anterior.
const fs = require('fs'), path = require('path'), os = require('os'), { execFile } = require('child_process');
const RAIZ = __dirname;
const { leerObras, escribirObras } = require('./obras.js');
// SketchUp y AutoCAD: en cada compu se usa la versión más nueva instalada (los compañeros pueden tener otras que
// las de esta compu). Se pueden forzar con las variables TABLERO_SKETCHUP y TABLERO_ACCORE.
function programa(env, base, patron, exe) {
  if (process.env[env] && fs.existsSync(process.env[env])) return process.env[env];
  for (const raiz of [process.env.ProgramFiles || 'C:/Program Files', 'C:/Program Files']) {
    let dirs = []; try { dirs = fs.readdirSync(path.join(raiz, base)).filter(d => patron.test(d)); } catch (e) { continue; }
    dirs.sort((a, b) => (+(b.match(/\d{4}/) || [0])[0]) - (+(a.match(/\d{4}/) || [0])[0]));
    for (const d of dirs) { const f = path.join(raiz, base, d, exe); if (fs.existsSync(f)) return f; }
  }
  return null;
}
const SKETCHUP = programa('TABLERO_SKETCHUP', 'SketchUp', /^SketchUp \d{4}$/, 'SketchUp.exe');
const ACCORE = programa('TABLERO_ACCORE', 'Autodesk', /^AutoCAD( LT)? \d{4}$/, 'accoreconsole.exe');

// Cómo se convierte cada archivo (según su "proceso" en proyectos.json) y qué cadena se corre después.
const OBRAS = {
  argerich: {
    procesos: {
      skp: { tipo: 'skp', carpeta: 'skp', copia: 'skp/modelo.skp' },
      es: { tipo: 'dwg', copia: 'rich_es.dwg', dxf: 'rich_es.dxf', leer: [['.', 'parse.js', 'rich_es.dxf'], ['.', 'extract.js']], hecho: ['dxf.json'] },
      san: { tipo: 'dwg', copia: 'san/ins.dwg', dxf: 'san/ins.dxf', leer: [['san', 'parse.js', 'ins.dxf']], hecho: ['san/dxf.json'] },
      alb: { tipo: 'dwg', copia: 'alb/muros.dwg', dxf: 'alb/muros.dxf', leer: [['alb', 'inspeccion.js']], hecho: ['alb/muros.json'] },
      ctp: { tipo: 'dwg', copia: 'alb/contrapisos.dwg', dxf: 'alb/contrapisos.dxf', leer: [['alb', '../san/parse.js', 'contrapisos.dxf']], hecho: ['alb/dxf.json'] },
      rev: { tipo: 'dwg', copia: 'alb/rev/revoques.dwg', dxf: 'alb/rev/revoques.dxf', leer: [['alb/rev', '../../san/parse.js', 'revoques.dxf']], hecho: ['alb/rev/dxf.json'] },
      sol: { tipo: 'dwg', copia: 'rvt/sol/solados.dwg', dxf: 'rvt/sol/solados.dxf', leer: [['rvt/sol', '../../san/parse.js', 'solados.dxf']], hecho: ['rvt/sol/dxf.json'] },
      par: { tipo: 'dwg', copia: 'rvt/par/paredes.dwg', dxf: 'rvt/par/paredes.dxf', leer: [['rvt/par', '../../san/parse.js', 'paredes.dxf']], hecho: ['rvt/par/dxf.json'] },
      clr: { tipo: 'dwg', copia: 'yes/clr/cielorrasos.dwg', dxf: 'yes/clr/cielorrasos.dxf', leer: [['yes/clr', '../../san/parse.js', 'cielorrasos.dxf']], hecho: ['yes/clr/dxf.json'] },
    },
    cadena: [['skp', 'extraer-skp.js'], ['skp', 'datos-tablero.js'], ['san', 'pases.js'], ['san', 'armar.js'], ['san', 'arquitectura.js'], ['alb', 'armar-muros2.js'], ['alb', 'separar.js'], ['alb', 'dinteles.js'], ['alb', 'contrapisos.js'], ['alb', 'revoques.js'], ['rvt', 'revestimientos.js'], ['yes', 'cielorrasos.js']],
    salidas: ['skp/skp.json', 'skp/modelo-skp.json', 'skp/tablero-datos.json', 'skp/modelo.skp', 'dxf.json', 'modelo.json', 'san/dxf.json', 'san/pases.json', 'san/sanitaria.json', 'alb/muros.dxf', 'alb/muros.json', 'alb/albanileria.json', 'alb/contrapisos.dxf', 'alb/dxf.json', 'alb/contrapisos.json', 'alb/rev/revoques.dxf', 'alb/rev/dxf.json', 'alb/revoques.json', 'rvt/sol/solados.dxf', 'rvt/sol/dxf.json', 'rvt/par/paredes.dxf', 'rvt/par/dxf.json', 'rvt/revestimientos.json', 'yes/clr/cielorrasos.dxf', 'yes/clr/dxf.json', 'yes/cielorrasos.json'],
  },
  habana: {
    procesos: {
      skp: { tipo: 'skp', carpeta: 'hab', copia: 'hab/modelo.skp' },
      es: { tipo: 'dwg', copia: 'hab/HAB_ES.dwg', dxf: 'hab/HAB_ES.dxf', leer: [['hab', '../parse.js', 'HAB_ES.dxf']], hecho: ['hab/dxf.json'] },
    },
    cadena: [['hab', 'extraer.js'], ['hab', 'pases.js']],
    salidas: ['hab/skp.json', 'hab/tablero-datos.json', 'hab/modelo.skp', 'hab/HAB_ES.dwg', 'hab/HAB_ES.dxf', 'hab/dxf.json', 'hab/sanitaria.json'],
  },  // Libertador 3174: SketchUp de estructura (los pases de losa vienen dibujados en el modelo), CAD de albañilería,
  // donde cada polilínea es un muro (lib/alb/armar-muros.js; los muros toman la altura de la estructura), y CAD de
  // instalación sanitaria cloacal (lib/san/armar.js la alinea con el modelo, la arma en 3D y compara las bajadas con
  // los pases del SketchUp).
  libertador: {
    procesos: {
      skp: { tipo: 'skp', carpeta: 'lib', copia: 'lib/modelo.skp' },
      alb: { tipo: 'dwg', copia: 'lib/alb/muros.dwg', dxf: 'lib/alb/muros.dxf', leer: [['lib/alb', 'inspeccion.js']], hecho: ['lib/alb/muros.json'] },
      san: { tipo: 'dwg', copia: 'lib/san/ins.dwg', dxf: 'lib/san/ins.dxf', leer: [['lib/san', '../../san/parse.js', 'ins.dxf']], hecho: ['lib/san/dxf.json'] },
      // Planta de arquitectura: de ahí salen los artefactos sanitarios (lib/arq/leer.js → artefactos.json, que usa
      // lib/san/armar.js)
      arq: { tipo: 'dwg', copia: 'lib/arq/arq.dwg', dxf: 'lib/arq/arq.dxf', leer: [['lib/arq', '../../san/parse.js', 'arq.dxf'], ['lib/arq', 'leer.js']], hecho: ['lib/arq/dxf.json'] },
    },
    cadena: [['lib', 'extraer.js'], ['lib/alb', 'armar-muros.js'], ['lib/san', 'armar.js']],
    salidas: ['lib/skp.json', 'lib/tablero-datos.json', 'lib/modelo.skp', 'lib/alb/muros.dwg', 'lib/alb/muros.dxf', 'lib/alb/muros.json', 'lib/alb/albanileria.json', 'lib/san/ins.dwg', 'lib/san/ins.dxf', 'lib/san/dxf.json', 'lib/san/sanitaria.json', 'lib/arq/arq.dwg', 'lib/arq/arq.dxf', 'lib/arq/dxf.json', 'lib/arq/artefactos.json'],
  },  // Condarco 3187: SketchUp de estructura, CAD de instalación sanitaria cloacal (cdc/san/armar.js la alinea con
  // el modelo y la arma en 3D) y plano de estructura, del que se leen los pases en losa (cdc/es/pases.js) para
  // compararlos con la sanitaria.
  condarco: {
    procesos: {
      skp: { tipo: 'skp', carpeta: 'cdc', copia: 'cdc/modelo.skp' },
      san: { tipo: 'dwg', copia: 'cdc/san/ins.dwg', dxf: 'cdc/san/ins.dxf', leer: [['cdc/san', '../../san/parse.js', 'ins.dxf']], hecho: ['cdc/san/dxf.json'] },
      es: { tipo: 'dwg', copia: 'cdc/es/es.dwg', dxf: 'cdc/es/es.dxf', leer: [['cdc/es', 'pases.js', 'es.dxf']], hecho: ['cdc/es/pases.json'] },
    },
    cadena: [['cdc', 'extraer.js'], ['cdc/san', 'armar.js']],
    salidas: ['cdc/skp.json', 'cdc/tablero-datos.json', 'cdc/modelo.skp', 'cdc/san/dxf.json', 'cdc/san/sanitaria.json', 'cdc/es/pases.json'],
  },
};

// Si un paso falla, el mensaje es la línea que dice qué pasó (la del error), no la cola del volcado de Node
const mensajeDe = txt => { const L = String(txt).trim().split('\n').map(l => l.trim()).filter(Boolean); return L.find(l => /^(\w*Error|ERROR)\b/.test(l)) || L.slice(-3).join(' '); };
// Lo que deja cada conversión (no va al repositorio: es pesado y se rehace). Si falta en esta compu, ese archivo
// de la obra nunca se convirtió acá (una compu recién instalada) y el armado de la obra no puede usarlo.
const convertido = proc => proc.hecho || (proc.tipo === 'skp' ? [path.join(proc.carpeta, 'skp.json')] : [proc.dxf]);
const correr = (exe, args, cwd, ms = 300000) => new Promise((ok, mal) => {
  execFile(exe, args, { cwd, timeout: ms, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (err, so, se) => err ? mal(new Error(mensajeDe(se || so || err.message))) : ok(so.toString()));
});
const nodo = (dir, script, ...args) => correr(process.execPath, [script, ...args], path.join(RAIZ, dir));

// Publicar: si la carpeta tiene un repositorio con GitHub configurado, después de cada cambio se suben los datos y
// la página nueva (docs/index.html, que GitHub Pages publica sola en un minuto). Si no se puede subir, el cambio
// queda hecho igual en la compu y se avisa por qué no se subió.
// Varias compus publican al mismo repositorio (la de cada compañero que sube archivos): antes de cambiar algo se trae
// lo último (sincronizar) y, si al subir otra compu ya publicó algo en el medio, se trae eso y se vuelve a intentar.
// TABLERO_SIN_PUBLICAR=1: no trae ni publica nada (para probar sin tocar GitHub)
//
// Choques entre compus: si dos compus cargan la misma obra a la vez (por ejemplo, las dos con la actualización
// automática prendida), los dos commits tocan proyectos.json, docs/index.html y los datos de la obra, y git no
// puede juntarlos. Antes eso dejaba en la compu un commit sin publicar que hacía fallar todos los "traer lo último"
// siguientes: Actualizar dejaba de andar en esa compu. Ahora, si lo que esta compu no pudo publicar son solo
// archivos que el tablero genera (ver GENERADO), se descarta y la compu queda igual a GitHub: la carga se puede
// rehacer encima de lo que publicó la otra (actualizar() lo hace sola si el archivo sigue con cambios). Si hay
// cambios de código sin publicar (alguien programando en esa compu), no se toca nada y se avisa.
const hayGitHub = async () => { if (process.env.TABLERO_SIN_PUBLICAR) return false; try { return !!(await correr('git', ['remote'], RAIZ)).trim(); } catch (e) { return false; } };
const LOG = path.join(RAIZ, 'respaldo', 'servidor.log');
const anotar = (...a) => { try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch (e) { /* sin registro */ } };
// Lo que arma el tablero (se rehace con una carga): la lista de obras, la página y los datos de cada obra
const SALIDAS = new Set(Object.values(OBRAS).flatMap(o => o.salidas));
const GENERADO = f => f === 'proyectos.json' || f === 'modelo.json' || f.startsWith('docs/') || SALIDAS.has(f) || /(^|\/)(tablero-datos(\.previo)?|sanitaria|albanileria|pases|modelo-skp)\.json$/.test(f);
const RAMA = async () => (await correr('git', ['rev-parse', '--abbrev-ref', '@{u}'], RAIZ)).trim();
// Commits de esta compu que no están en GitHub y los archivos que tocan
async function sinPublicar() {
  const u = await RAMA();
  const commits = (await correr('git', ['rev-list', u + '..HEAD'], RAIZ)).trim().split('\n').filter(Boolean);
  const archivos = commits.length ? (await correr('git', ['diff', '--name-only', u + '...HEAD'], RAIZ)).trim().split('\n').filter(Boolean) : [];
  return { u, commits, archivos };
}
// Si lo que no se pudo publicar es solo lo generado por el tablero, se descarta y se queda igual a GitHub.
// Devuelve true si descartó algo. Los cambios sin commit que no se pisan con GitHub se conservan (reset --keep).
async function descartarGenerados(motivo) {
  const s = await sinPublicar();
  if (!s.commits.length || !s.archivos.every(GENERADO)) return false;
  const msj = (await correr('git', ['log', '--format=%s', s.u + '..HEAD'], RAIZ)).trim().split('\n').join(' | ');
  await correr('git', ['reset', '--keep', s.u], RAIZ);
  anotar('choque con GitHub (' + motivo + '): se descartan ' + s.commits.length + ' commit(s) sin publicar de esta compu, solo de datos generados [' + msj + '] ' + s.commits.map(c => c.slice(0, 7)).join(' '));
  return true;
}
async function sincronizar(avisar = () => {}) {
  if (!(await hayGitHub())) return;
  avisar('Trayendo lo último que publicaron los demás');
  try {
    await correr('git', ['fetch'], RAIZ, 180000);
    // Un commit trabado de un choque anterior: se descarta antes de traer (si no, el pull choca otra vez)
    const s = await sinPublicar();
    if (s.commits.length && (await correr('git', ['rev-list', 'HEAD..' + s.u], RAIZ)).trim()) await descartarGenerados('al traer lo último');
    await correr('git', ['pull', '--rebase', '--autostash'], RAIZ, 180000);
  } catch (e) {
    try { await correr('git', ['rebase', '--abort'], RAIZ); } catch (x) { /* no había rebase */ }
    anotar('no se pudo traer lo último de GitHub:', e.message);
    throw new Error('No se pudo traer lo último de GitHub (' + e.message + '). Revisá la conexión e intentá de nuevo');
  }
}
async function publicar(mensaje) {
  try {
    if (process.env.TABLERO_SIN_PUBLICAR) return { publicado: false, motivo: 'no se publica: prueba con TABLERO_SIN_PUBLICAR' };
    if (!(await hayGitHub())) return { publicado: false, motivo: 'el repositorio no tiene GitHub configurado' };
    // Solo se suben los archivos que arma el tablero (datos de las obras, lista de archivos, página). Si en esta compu
    // hay código a medio hacer (alguien programando), una carga no lo publica: antes "git add -A" lo subía mezclado
    // con la carga (pasó el 11/12 con la actualización automática).
    const cambiados = (await correr('git', ['-c', 'core.quotepath=false', 'status', '--porcelain', '-z', '-uall'], RAIZ)).split('\0').filter(Boolean)
      .filter(l => /^[ MADRCU?!]{2} /.test(l)).map(l => l.slice(3)).filter(GENERADO);
    if (!cambiados.length) return { publicado: true };
    for (let i = 0; i < cambiados.length; i += 50) await correr('git', ['add', '-A', '--', ...cambiados.slice(i, i + 50)], RAIZ);
    if (!(await correr('git', ['diff', '--cached', '--name-only'], RAIZ)).trim()) return { publicado: true };
    await correr('git', ['commit', '-m', mensaje + '\n\nCargado desde ' + os.hostname()], RAIZ);
    for (let intento = 0; ; intento++) {
      try { await correr('git', ['push'], RAIZ, 180000); return { publicado: true }; }
      catch (e) {
        if (intento >= 2) throw e;
        // Otra compu publicó en el medio: se trae y se reintenta. Si no se puede juntar, ver "Choques entre compus".
        try { await correr('git', ['pull', '--rebase'], RAIZ, 180000); }
        catch (x) {
          try { await correr('git', ['rebase', '--abort'], RAIZ); } catch (y) { /* nada */ }
          if (await descartarGenerados('al publicar "' + mensaje + '"')) return { publicado: false, choque: true, motivo: 'otra compu publicó cambios de la misma obra al mismo tiempo. Esta compu quedó igual a la página online y este cambio no se guardó: volvé a hacerlo' };
          anotar('no se pudo publicar "' + mensaje + '": hay cambios de código sin publicar que chocan con GitHub');
          return { publicado: false, motivo: 'otra compu publicó cambios que chocan con cambios de código de esta compu. Hay que juntarlos a mano (git pull)' };
        }
      }
    }
  } catch (e) { return { publicado: false, motivo: e.message }; }
}

// Resumen para comparar antes y después
function resumen(id) {
  const P = leerObras().find(p => p.id === id);
  const leerJ = f => { try { return f ? JSON.parse(fs.readFileSync(path.join(RAIZ, f), 'utf8')) : null; } catch (e) { return null; } };
  const D = leerJ(P.datos), S = leerJ(P.san), A = leerJ(P.alb), C = leerJ(P.ctp);
  return {
    elementos: D ? D.elementos.length : 0, hormigon: D ? D.elementos.reduce((a, e) => a + e.vol, 0) : 0,
    pases: S ? (S.pasesIng || []).length : 0, tramos: S ? (S.tramos || []).length : 0,
    muros: A ? A.muros.length : 0, superficie: A ? A.muros.reduce((a, m) => a + m.sup, 0) : 0,
    contrapisos: C ? C.panos.reduce((a, p) => a + p.sup, 0) : 0,
    // lo que el lector del modelo no pudo usar (grupos que no conoce): se muestra en el resultado
    avisos: (D && D.avisos) || [],
    sinM3: D ? D.elementos.filter(e => !(e.vol > 0.0005)).length : 0,
    // piezas por nivel: para ver si un piso entero desaparece aunque el total cambie poco
    porNivel: D ? D.elementos.reduce((o, e) => (o[e.l] = (o[e.l] || 0) + 1, o), {}) : {},
    nombresNivel: D && D.niveles ? Object.fromEntries(D.niveles.map(n => [n.id, n.nombre || n.id])) : {},
  };
}
// ---------- Prueba antes de publicar ----------
// Después de armar todo en la compu, se compara con lo que había. Si algo cambió de una forma rara (por ejemplo, un
// plano nuevo que el lector no entiende y deja la instalación casi vacía), no se publica solo: queda armado en esta
// compu, el menú Archivos muestra qué llamó la atención y se elige publicar igual o descartar (vuelve como estaba).
function rarezas(a, d) {
  const R = [], pct = (x, y) => x ? Math.abs(y - x) / x * 100 : 0, f = (n, k = 0) => n.toLocaleString('es-AR', { maximumFractionDigits: k });
  if (a.elementos >= 10 && d.elementos < a.elementos * 0.9) R.push(`La estructura tiene ${f(a.elementos - d.elementos)} piezas menos (${f(a.elementos)} → ${f(d.elementos)}).`);
  if (a.hormigon >= 5 && pct(a.hormigon, d.hormigon) > 10) R.push(`El hormigón cambia ${f(pct(a.hormigon, d.hormigon))}% (${f(a.hormigon, 1)} → ${f(d.hormigon, 1)} m³).`);
  if (a.tramos >= 20 && d.tramos < a.tramos * 0.7) R.push(`La instalación sanitaria tiene muchos menos caños (${f(a.tramos)} → ${f(d.tramos)}): ¿el plano cambió de organización?`);
  if (a.muros >= 10 && d.muros < a.muros * 0.9) R.push(`La albañilería tiene ${f(a.muros - d.muros)} muros menos (${f(a.muros)} → ${f(d.muros)}).`);
  if (a.superficie >= 50 && pct(a.superficie, d.superficie) > 15) R.push(`La superficie de muros cambia ${f(pct(a.superficie, d.superficie))}% (${f(a.superficie)} → ${f(d.superficie)} m²).`);
  if (a.contrapisos >= 50 && pct(a.contrapisos, d.contrapisos) > 15) R.push(`La superficie de contrapisos cambia ${f(pct(a.contrapisos, d.contrapisos))}% (${f(a.contrapisos)} → ${f(d.contrapisos)} m²).`);
  // Un nivel que pierde más de la mitad de sus piezas (el 16/12 el 1° piso de Condarco quedó vacío y el total solo
  // bajaba 7 %: no saltaba)
  for (const [niv, n] of Object.entries(a.porNivel || {})) { const m = (d.porNivel || {})[niv] || 0; if (n >= 5 && m < n / 2) R.push(`${(d.nombresNivel || a.nombresNivel || {})[niv] || niv} queda con ${f(m)} piezas (antes ${f(n)}).`); }
  if ((d.sinM3 || 0) > (a.sinM3 || 0)) R.push(`Aparecen ${f(d.sinM3 - (a.sinM3 || 0))} pieza${d.sinM3 - (a.sinM3 || 0) === 1 ? '' : 's'} que no suman m³.`);
  for (const x of d.avisos || []) if (!(a.avisos || []).includes(x) && !/dibujo importado|.dwg/i.test(x)) R.push('El lector avisa: ' + x);
  return R;
}
// La carga que espera que se elija publicar o descartar (una por vez, en la memoria del servidor)
let enEspera = null;
async function confirmar(publicarla, avisar = () => {}) {
  const e = enEspera; if (!e) throw new Error('No hay ninguna carga esperando');
  enEspera = null;
  if (!publicarla) {
    avisar('Descartando: vuelve todo como estaba'); e.volver(); for (const f of e.alDescartar) f();
    try { await nodo('.', 'armar-tablero.js'); } catch (x) { /* se arma en la próxima */ }
    return { ok: true, descartado: true, archivo: e.archivo };
  }
  avisar('Subiendo la página online');
  const pub = await publicar(e.mensaje);
  if (pub.choque) { try { await nodo('.', 'armar-tablero.js'); } catch (x) {} return { ok: true, archivo: e.archivo, antes: e.antes, despues: resumen(e.id), publicado: false, motivo: 'otra compu publicó cambios de la misma obra mientras tanto. Volvé a tocar Actualizar' }; }
  return { ok: true, archivo: e.archivo, antes: e.antes, despues: e.despues, ...pub };
}

// Copia el archivo de la carpeta de la obra a la de trabajo y lo convierte (SketchUp → skp.json; DWG → DXF y lectura)
// Qué versión de cada archivo se convirtió en esta compu (convertidos.local.json, no se sube): { "obra/proceso":
// { ruta, mtime, tam } }. Sirve para no volver a abrir SketchUp o AutoCAD con el mismo archivo (al rehacer una carga
// después de un choque) y para saber si la conversión de esta compu quedó vieja porque otra compu cargó una versión
// más nueva de ese archivo.
const CONV = path.join(RAIZ, 'convertidos.local.json');
const leerConv = () => { try { return JSON.parse(fs.readFileSync(CONV, 'utf8')); } catch (e) { return {}; } };
const anotarConv = (id, a, st) => { const c = leerConv(); c[id + '/' + a.proceso] = { ruta: a.ruta, mtime: st.mtime.toISOString(), tam: st.size }; try { fs.writeFileSync(CONV, JSON.stringify(c, null, 2) + '\n'); } catch (e) { /* se vuelve a convertir la próxima */ } };
const mismaVersion = (r, ruta, mtime, tam) => !!r && r.ruta === ruta && Math.abs(Date.parse(r.mtime) - Date.parse(mtime)) < 1000 && (tam == null || r.tam === tam);
async function convertir(P, a, proc, avisar) {
  const origen = path.join(P.raiz, a.ruta);
  if (!fs.existsSync(origen)) throw new Error('No encuentro ' + path.basename(a.ruta) + ' en la carpeta de la obra');
  const st0 = fs.statSync(origen);
  if (mismaVersion(leerConv()[P.id + '/' + a.proceso], a.ruta, st0.mtime.toISOString(), st0.size) && convertido(proc).every(f => fs.existsSync(path.join(RAIZ, f))) && fs.existsSync(path.join(RAIZ, proc.copia))) {
    avisar(path.basename(a.ruta) + ' ya está convertido en esta compu (misma versión): no hace falta abrirlo de nuevo');
    return st0;
  }
  avisar('Copiando ' + path.basename(a.ruta));
  const copia = path.join(RAIZ, proc.copia); fs.mkdirSync(path.dirname(copia), { recursive: true }); fs.copyFileSync(origen, copia);
  if (proc.tipo === 'skp' && !SKETCHUP) throw new Error('No encuentro SketchUp instalado en esta compu');
  if (proc.tipo !== 'skp' && !ACCORE) throw new Error('No encuentro AutoCAD instalado en esta compu (hace falta para leer los DWG)');
  if (proc.tipo === 'skp') {
    avisar('Abriendo ' + path.basename(a.ruta) + ' en SketchUp y exportando sus piezas (puede tardar un minuto)');
    const dir = path.join(RAIZ, proc.carpeta), log = path.join(dir, 'log.txt'), salida = path.join(dir, 'skp.json');
    try { fs.unlinkSync(log); } catch (e) { /* no había */ }
    const t0 = Date.now();
    await correr(SKETCHUP, ['-RubyStartup', path.join(dir, 'exportar.rb'), copia], dir, 600000).catch(() => {});   // SketchUp sale solo al terminar
    const l = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
    if (!l.startsWith('ok') || !fs.existsSync(salida) || fs.statSync(salida).mtimeMs < t0) throw new Error('SketchUp no pudo exportar el modelo' + (l ? ': ' + l.trim().split('\n')[0] : ''));
    avisar('SketchUp: ' + l.trim().split('\n')[0].replace(/^ok /, ''));
  } else {
    avisar('Pasando ' + path.basename(a.ruta) + ' a DXF con AutoCAD');
    const dxf = path.join(RAIZ, proc.dxf), scr = path.join(path.dirname(dxf), 'a-dxf-auto.scr');
    try { fs.unlinkSync(dxf); } catch (e) { /* no había */ }
    fs.writeFileSync(scr, ['FILEDIA', '0', '_.DXFOUT', '"' + dxf.split('/').join('\\') + '"', '16', '_.QUIT', 'Y', ''].join('\r\n'));
    await correr(ACCORE, ['/i', copia, '/s', scr], path.dirname(dxf), 300000).catch(() => {});
    if (!fs.existsSync(dxf) || fs.statSync(dxf).size < 1000) throw new Error('AutoCAD no pudo pasar ' + path.basename(a.ruta) + ' a DXF');
    for (const [dir, script, ...args] of proc.leer) { avisar('Leyendo el DXF (' + script + ')'); await nodo(dir, script, ...args); }
  }
  // la versión que se copió al empezar (si se guardó de nuevo mientras se convertía, cuenta como otro cambio)
  anotarConv(P.id, a, st0);
  return st0;
}
// El archivo en la carpeta de la obra es la versión que ya está cargada en el tablero (misma fecha de modificación)
function sigueIgual(P, a) {
  let st; try { st = fs.statSync(path.join(P.raiz, a.ruta)); } catch (e) { return false; }
  const ref = a.mtime ? Date.parse(a.mtime) + 1000 : Date.parse(a.cargado) + 60e3;
  return st.mtime.getTime() <= ref;
}
// op.soloSiCambio: la actualización automática. Después de traer lo último se vuelve a mirar si el archivo sigue con
// cambios: si otra compu ya cargó esa misma versión, no se hace nada (así dos compus con la actualización automática
// no cargan las dos lo mismo). op.reintento: la carga se rehace una sola vez después de un choque.
async function actualizar(id, indice, avisar = () => {}, op = {}) {
  const r = await cargarUnaVez(id, indice, avisar, op);
  if (r.rehacer == null) return r;
  avisar('Otra compu publicó al mismo tiempo: rehago la carga encima de lo suyo');
  return cargarUnaVez(id, r.rehacer, avisar, { ...op, reintento: true, soloSiCambio: false });
}
async function cargarUnaVez(id, indice, avisar, op) {
  const obra = OBRAS[id]; if (!obra) throw new Error('Obra desconocida: ' + id);
  const lista = leerObras();
  const P = lista.find(p => p.id === id), a = P.archivos[indice];
  if (!a) throw new Error('No existe ese archivo en la obra');
  if (op.soloSiCambio && sigueIgual(P, a)) { avisar('Otra compu ya cargó esta versión de ' + path.basename(a.ruta)); return { ok: true, archivo: path.basename(a.ruta), sinCambios: true, publicado: true }; }
  const proc = obra.procesos[a.proceso]; if (!proc) throw new Error('No sé cómo cargar ' + path.basename(a.ruta));
  const origen = path.join(P.raiz, a.ruta);
  if (!fs.existsSync(origen)) throw new Error('No encuentro ' + path.basename(a.ruta) + ' en la carpeta de la obra');
  const antes = resumen(id);

  // respaldo
  const sello = new Date().toISOString().replace(/[:.]/g, '-'), resp = path.join(RAIZ, 'respaldo', id + '-' + sello);
  const guardados = [];
  for (const f of obra.salidas) { const src = path.join(RAIZ, f); if (fs.existsSync(src)) { const dst = path.join(resp, f); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); guardados.push(f); } }
  fs.mkdirSync(resp, { recursive: true }); fs.copyFileSync(path.join(RAIZ, 'proyectos.json'), path.join(resp, 'proyectos.json'));
  // El registro de conversiones (convertidos.local.json) también vuelve atrás: si no, una carga fallida o descartada
  // dejaba anotada como convertida una versión cuyos datos se acaban de restaurar, y la carga siguiente se salteaba la
  // conversión y armaba con el modelo viejo (pasó con Habana el 14/12).
  const convAntes = JSON.stringify(leerConv());
  const volver = () => { for (const f of guardados) fs.copyFileSync(path.join(resp, f), path.join(RAIZ, f)); fs.copyFileSync(path.join(resp, 'proyectos.json'), path.join(RAIZ, 'proyectos.json')); try { fs.writeFileSync(CONV, JSON.stringify(JSON.parse(convAntes), null, 2) + '\n'); } catch (e) { /* se reconvierte la próxima */ } };

  try {
    const st = await convertir(P, a, proc, avisar);
    // En una compu recién instalada los otros archivos de la obra nunca se convirtieron acá: el armado los necesita
    // (por ejemplo, los muros de Libertador toman la altura de la estructura). Se convierten primero, con la versión
    // que hay hoy en la carpeta de la obra.
    for (const [j, otro] of P.archivos.entries()) {
      const op = j !== indice && !otro.pendiente && otro.proceso && obra.procesos[otro.proceso];
      // Se convierte si en esta compu nunca se convirtió, o si se convirtió una versión distinta de la que está cargada
      // en el tablero (otra compu cargó una más nueva): si no, el armado mezclaría versiones.
      const reg = leerConv()[id + '/' + otro.proceso];
      const viejo = reg && otro.mtime && !mismaVersion(reg, otro.ruta, otro.mtime);
      if (!op || (!viejo && convertido(op).every(f => fs.existsSync(path.join(RAIZ, f))))) continue;
      avisar(viejo ? 'En esta compu ' + path.basename(otro.ruta) + ' está convertido en otra versión: lo convierto de nuevo' : 'En esta compu falta convertir ' + path.basename(otro.ruta) + ': lo convierto primero');
      const so = await convertir(P, otro, op, avisar); otro.cargado = new Date().toISOString(); otro.tam = so.size; otro.mtime = so.mtime.toISOString();
    }

    for (const [dir, script] of obra.cadena) { avisar('Rearmando: ' + dir + '/' + script); await nodo(dir, script); }

    // queda registrado qué versión se cargó
    // la fecha de modificación del archivo que se cargó: cualquier guardado posterior cuenta como cambio
    a.cargado = new Date().toISOString(); a.tam = st.size; a.mtime = st.mtime.toISOString();
    escribirObras(lista);
    avisar('Armando el tablero y probándolo');
    await nodo('.', 'armar-tablero.js');
    const prueba = await nodo('.', 'smoke.js');
    if (!/errores: ninguno/.test(prueba)) throw new Error('El tablero nuevo tiene errores: ' + prueba.trim().split('\n').slice(-2).join(' '));
    const despues = resumen(id);
    const raro = rarezas(antes, despues);
    if (raro.length && !op.confirmado) {
      avisar('Algo cambió de una forma rara: no se publica sin revisar');
      enEspera = { id, archivo: path.basename(a.ruta), mensaje: `${P.nombre}: cargar ${path.basename(a.ruta)}`, volver, alDescartar: [], antes, despues };
      return { ok: true, esperando: true, rarezas: raro, archivo: path.basename(a.ruta), antes, despues, respaldo: path.relative(RAIZ, resp) };
    }
    avisar('Subiendo la página online');
    const pub = await publicar(`${P.nombre}: cargar ${path.basename(a.ruta)}`);
    if (pub.choque) {
      // Esta compu quedó igual a GitHub (con lo que publicó la otra). Si la otra ya cargó esta misma versión del
      // archivo, está listo; si no, se rehace la carga encima (una vez; la conversión ya está hecha).
      try { await nodo('.', 'armar-tablero.js'); } catch (e) { /* se arma en la próxima carga */ }
      const L2 = leerObras(), P2 = L2.find(p => p.id === id), i2 = P2 ? P2.archivos.findIndex(o => o.ruta === a.ruta) : -1;
      if (i2 < 0) return { ok: true, archivo: path.basename(a.ruta), antes, despues: resumen(id), publicado: false, motivo: 'otra compu cambió los archivos de la obra al mismo tiempo y este ya no está en la lista' };
      if (sigueIgual(P2, P2.archivos[i2])) return { ok: true, archivo: path.basename(a.ruta), antes, despues: resumen(id), publicado: true, motivo: null, nota: 'otra compu cargó esta misma versión al mismo tiempo: quedó la suya' };
      if (op.reintento) return { ok: true, archivo: path.basename(a.ruta), antes, despues: resumen(id), publicado: false, motivo: 'otra compu publicó al mismo tiempo dos veces seguidas. Volvé a tocar Actualizar' };
      return { rehacer: i2 };   // fuera de este try: si falla, no tiene que volver al respaldo de antes del choque
    }
    return { ok: true, archivo: path.basename(a.ruta), antes, despues, respaldo: path.relative(RAIZ, resp), ...pub };
  } catch (err) {
    avisar('Falló: ' + err.message + '. Vuelvo a la versión anterior');
    volver();
    try { await nodo('.', 'armar-tablero.js'); } catch (e) {}
    throw err;
  }
}

// ---------- Quitar y agregar archivos ----------
// Quitar saca el archivo de la obra en el tablero (lo que mostraba deja de verse); el archivo en OneDrive no se toca.
// Solo se pueden quitar los que alimentan una parte suelta (muros, instalación): el SketchUp es la base de la obra
// y el plano del ingeniero de Argerich lo usan la estructura y la instalación, así que esos se reemplazan agregando
// otro del mismo tipo. Agregar toma un archivo de la carpeta de la obra: si es de un tipo que la obra ya sabe leer,
// lo carga (y reemplaza al anterior de ese tipo); si no, queda en la lista como pendiente de procesar.
const ROLES = id => ({ arq: 'Planta de arquitectura', skp: 'Modelo de estructura', es: id === 'habana' || id === 'condarco' ? 'Plano de estructura y pases en losa' : 'Plano de estructura del ingeniero', san: 'Instalación sanitaria', alb: 'Albañilería', ctp: 'Contrapisos', rev: 'Revoques', sol: 'Solados y zócalos', par: 'Colocaciones de paredes', clr: 'Cielorrasos' });
// Qué dato de la obra sale de cada archivo (se apaga al quitarlo y se vuelve a prender al agregarlo)
const DATOS = { argerich: { san: ['san', 'san/sanitaria.json'], alb: ['alb', 'alb/albanileria.json'], ctp: ['ctp', 'alb/contrapisos.json'], rev: ['rev', 'alb/revoques.json'], sol: ['rvt', 'rvt/revestimientos.json'], par: ['rvt', 'rvt/revestimientos.json'], clr: ['yes', 'yes/cielorrasos.json'] }, habana: { es: ['san', 'hab/sanitaria.json'] }, libertador: { alb: ['alb', 'lib/alb/albanileria.json'], san: ['san', 'lib/san/sanitaria.json'] }, condarco: { san: ['san', 'cdc/san/sanitaria.json'] } };
function motivoNoQuitar(id, a) {
  if (a.pendiente) return null;
  if (a.proceso === 'skp') return 'Es el modelo base de la obra. Para cambiarlo, agregá otro SketchUp como "Modelo de estructura" y reemplaza a este.';
  if (DATOS[id] && DATOS[id][a.proceso]) return null;
  return 'La estructura y la instalación usan este plano. Para cambiarlo, agregá el plano nuevo como "' + a.rol + '" y reemplaza a este.';
}
function opciones(id) {
  const o = OBRAS[id]; if (!o) return [];
  return Object.entries(o.procesos).map(([k, p]) => ({ proceso: k, rol: ROLES(id)[k], ext: p.tipo === 'skp' ? '.skp' : '.dwg' }));
}
const leerLista = leerObras, escribirLista = escribirObras;
async function rearmar(copia) {
  try {
    await nodo('.', 'armar-tablero.js');
    const prueba = await nodo('.', 'smoke.js');
    if (!/errores: ninguno/.test(prueba)) throw new Error('El tablero nuevo tiene errores: ' + prueba.trim().split('\n').slice(-2).join(' '));
  } catch (e) { escribirLista(copia); try { await nodo('.', 'armar-tablero.js'); } catch (x) {} throw e; }
}
async function quitar(id, indice) {
  const lista = leerLista(), copia = JSON.parse(JSON.stringify(lista)), P = lista.find(p => p.id === id), a = P && P.archivos[indice];
  if (!a) throw new Error('No existe ese archivo en la obra');
  const motivo = motivoNoQuitar(id, a); if (motivo) throw new Error(motivo);
  P.archivos.splice(indice, 1);
  const d = DATOS[id] && DATOS[id][a.proceso]; if (d) P[d[0]] = null;
  fs.mkdirSync(path.join(RAIZ, 'respaldo'), { recursive: true });
  fs.writeFileSync(path.join(RAIZ, 'respaldo', 'proyectos-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'), JSON.stringify(copia, null, 2));
  escribirLista(lista); await rearmar(copia);
  return { ok: true, archivo: path.basename(a.ruta), ...(await publicar(`${P.nombre}: quitar ${path.basename(a.ruta)}`)) };
}
// Archivos de la carpeta de la obra que se pueden agregar (los más nuevos primero)
const EXT = ['.skp', '.dwg', '.dxf', '.pdf'];
function carpeta(id) {
  const P = leerLista().find(p => p.id === id); if (!P || !P.raiz) return [];
  const usados = new Set(P.archivos.map(a => path.normalize(a.ruta).toLowerCase())), out = [];
  (function recorrer(dir, rel, prof) {
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      if (out.length > 3000 || e.name.startsWith('~') || e.name.startsWith('.')) continue;
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { if (prof < 8) recorrer(path.join(dir, e.name), r, prof + 1); continue; }
      if (!EXT.includes(path.extname(e.name).toLowerCase()) || usados.has(path.normalize(r).toLowerCase())) continue;
      try { const st = fs.statSync(path.join(dir, e.name)); out.push({ ruta: r, nombre: e.name, carpeta: rel.split('/').join(' / '), modificado: st.mtime.toISOString(), tam: st.size }); } catch (x) {}
    }
  })(P.raiz, '', 0);
  return out.sort((a, b) => b.modificado.localeCompare(a.modificado));
}
async function agregar(id, ruta, proceso, rolOtro, avisar = () => {}) {
  const lista = leerLista(), copia = JSON.parse(JSON.stringify(lista)), P = lista.find(p => p.id === id);
  if (!P || !P.raiz) throw new Error('Obra desconocida');
  const abs = path.resolve(P.raiz, ruta);
  if (!abs.toLowerCase().startsWith(path.resolve(P.raiz).toLowerCase() + path.sep) || !fs.existsSync(abs)) throw new Error('El archivo no está en la carpeta de la obra');
  const rel = path.relative(P.raiz, abs).split(path.sep).join('/'), ext = path.extname(abs).toLowerCase();
  const proc = proceso && OBRAS[id] && OBRAS[id].procesos[proceso];
  if (!proc) {
    // tipo que la obra todavía no sabe leer: queda registrado para procesarlo después
    P.archivos.push({ rol: (rolOtro || '').trim() || 'Otro archivo', ruta: rel, pendiente: true, cargado: new Date().toISOString() });
    escribirLista(lista); avisar('Armando el tablero'); await rearmar(copia);
    return { ok: true, pendiente: true, archivo: path.basename(abs), ...(await publicar(`${P.nombre}: agregar ${path.basename(abs)}`)) };
  }
  const quiere = proc.tipo === 'skp' ? '.skp' : '.dwg';
  if (ext !== quiere) throw new Error('Para "' + ROLES(id)[proceso] + '" hace falta un archivo ' + quiere);
  const i = P.archivos.findIndex(a => a.proceso === proceso), previo = i >= 0 ? P.archivos[i] : null;
  const nuevo = { rol: ROLES(id)[proceso], ruta: rel, proceso, cargado: '1970-01-01T00:00:00.000Z' };
  if (previo && previo.leido) delete nuevo.leido;
  const indice = i >= 0 ? i : P.archivos.length;
  if (i >= 0) P.archivos[i] = nuevo; else P.archivos.push(nuevo);
  const d = DATOS[id] && DATOS[id][proceso]; if (d) P[d[0]] = d[1];
  escribirLista(lista);
  try {
    const r = await actualizar(id, indice, avisar);
    if (r.esperando && enEspera) enEspera.alDescartar.push(() => escribirLista(copia));
    return { ...r, reemplaza: previo ? path.basename(previo.ruta) : null };
  } catch (e) { escribirLista(copia); try { await nodo('.', 'armar-tablero.js'); } catch (x) {} throw e; }
}
// Subir un archivo desde la compu (el + del menú Archivos): se guarda en la carpeta TABLERO de la obra en OneDrive
// (así queda junto a los demás archivos de la obra y lo ven las otras compus) y se agrega como cualquier otro.
// Si ya hay uno con ese nombre, se reemplaza: es la versión nueva.
async function subir(id, nombre, datos, proceso, rolOtro, avisar = () => {}) {
  const P = leerLista().find(p => p.id === id);
  if (!P) throw new Error('Obra desconocida');
  if (!P.raiz) throw new Error('No encuentro la carpeta de ' + P.nombre + ' en el OneDrive de esta compu');
  const limpio = path.basename(String(nombre || '')).split('').map(c => c.charCodeAt(0) < 32 || '<>:"/\|?*'.includes(c) ? '_' : c).join('').trim();
  if (!limpio || !EXT.includes(path.extname(limpio).toLowerCase())) throw new Error('Solo se pueden subir archivos ' + EXT.join(', '));
  const dir = path.join(P.raiz, 'TABLERO'); fs.mkdirSync(dir, { recursive: true });
  avisar('Guardando ' + limpio + ' en la carpeta TABLERO de la obra');
  fs.writeFileSync(path.join(dir, limpio), datos);
  return agregar(id, 'TABLERO/' + limpio, proceso, rolOtro, avisar, true);
}
// ---------- Revincular ----------
// Si un archivo se movió de carpeta (o se renombró) dentro de la obra, el tablero lo marca "No está en la carpeta".
// Revincular apunta el registro a su nueva ubicación sin volver a convertirlo: los datos del modelo no cambian. Si el
// archivo además se modificó después de cargarlo, queda marcado como cambiado y se carga con Actualizar.
// Dónde puede estar: archivos de la carpeta de la obra con la misma extensión; primero los del mismo nombre.
function buscarMovido(id, indice) {
  const P = leerLista().find(p => p.id === id), a = P && P.archivos[indice];
  if (!a) return [];
  const nombre = path.basename(a.ruta).toLowerCase(), ext = path.extname(nombre);
  return carpeta(id).filter(f => path.extname(f.nombre).toLowerCase() === ext)
    .map(f => ({ ...f, mismoNombre: f.nombre.toLowerCase() === nombre, mismaFecha: !!a.mtime && Math.abs(Date.parse(f.modificado) - Date.parse(a.mtime)) < 2000 }))
    .sort((x, y) => (y.mismoNombre - x.mismoNombre) || (y.mismaFecha - x.mismaFecha) || y.modificado.localeCompare(x.modificado));
}
async function revincular(id, indice, ruta) {
  const lista = leerLista(), copia = JSON.parse(JSON.stringify(lista)), P = lista.find(p => p.id === id), a = P && P.archivos[indice];
  if (!a) throw new Error('No existe ese archivo en la obra');
  if (!P.raiz) throw new Error('No encuentro la carpeta de ' + P.nombre + ' en el OneDrive de esta compu');
  const abs = path.resolve(P.raiz, String(ruta || ''));
  if (!abs.toLowerCase().startsWith(path.resolve(P.raiz).toLowerCase() + path.sep) || !fs.existsSync(abs)) throw new Error('El archivo no está en la carpeta de la obra');
  if (path.extname(abs).toLowerCase() !== path.extname(a.ruta).toLowerCase()) throw new Error('Tiene que ser un archivo ' + path.extname(a.ruta).toLowerCase() + ', como el original');
  const rel = path.relative(P.raiz, abs).split(path.sep).join('/');
  if (P.archivos.some((o, j) => j !== indice && path.normalize(o.ruta).toLowerCase() === path.normalize(rel).toLowerCase())) throw new Error('Ese archivo ya está en la lista de la obra');
  const antes = a.ruta; a.ruta = rel;
  escribirLista(lista); await rearmar(copia);
  const st = fs.statSync(abs), cambio = a.mtime ? st.mtimeMs > Date.parse(a.mtime) + 1000 : false;
  return { ok: true, archivo: path.basename(rel), antes, ahora: rel, cambio, ...(await publicar(`${P.nombre}: revincular ${path.basename(rel)} (${path.dirname(rel)})`)) };
}

// Lo que se llama desde afuera trae primero lo último de GitHub (otra compu puede haber cargado algo)
const conSync = f => async (...a) => { const avisar = a.find(x => typeof x === 'function') || (() => {}); await sincronizar(avisar); return f(...a); };
module.exports = { confirmar, hayEnEspera: () => !!enEspera, _git: { sincronizar, publicar, GENERADO, correr, hayGitHub, anotar }, actualizar: conSync(actualizar), quitar: conSync(quitar), agregar: conSync(agregar), subir: conSync(subir), revincular: conSync(revincular), buscarMovido, carpeta, opciones, motivoNoQuitar, programas: () => ({ sketchup: SKETCHUP, autocad: ACCORE }) };

if (require.main === module) {
  const [id, i] = process.argv.slice(2);
  actualizar(id, +i, m => console.log('·', m)).then(r => console.log(JSON.stringify(r, null, 1)), e => { console.error('ERROR:', e.message); process.exit(1); });
}
