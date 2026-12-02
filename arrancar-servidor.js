// Prende el servidor del tablero sin ventana y lo mantiene andando. Lo usan el inicio de Windows (valor "Tablero de
// obras" en HKCU\...\Run, que pone el servidor al arrancar) y abrir-tablero.cmd: así el tablero de la compu está
// siempre andando y el menú Archivos puede subir y actualizar sin abrir nada a mano.
// - Si ya está andando, no prende otro.
// - Se separa de la ventana que lo abrió (cerrarla no apaga el tablero) y, si el servidor se corta, lo vuelve a
//   prender a los pocos segundos.
// Antes esto era arrancar-servidor.vbs, pero hay antivirus (AVG/McAfee) que borran y bloquean ese .vbs, y en algunas
// compus PowerShell no anda: por eso es todo Node. Lo que escribe el servidor queda en respaldo\servidor-salida.log.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http');
const DIR = __dirname, PUERTO = 5180;
const SALIDA = path.join(DIR, 'respaldo', 'servidor-salida.log');
const espera = ms => new Promise(r => setTimeout(r, ms));
const anda = () => new Promise(ok => {
  const r = http.get({ host: '127.0.0.1', port: PUERTO, path: '/api/estado', timeout: 2000 }, res => { res.resume(); ok(res.statusCode === 200); });
  r.on('error', () => ok(false)); r.on('timeout', () => { r.destroy(); ok(false); });
});

async function vigilar() {
  fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
  let seguidos = 0;
  for (;;) {
    if (await anda()) return;   // otro ya lo prendió
    const inicio = Date.now(), log = fs.openSync(SALIDA, 'a');
    // Espera a que el servidor termine (no debería: solo si se corta o lo cierran)
    await new Promise(fin => spawn(process.execPath, ['servidor-tablero.js'], { cwd: DIR, windowsHide: true, stdio: ['ignore', log, log] })
      .on('exit', fin).on('error', fin));
    fs.closeSync(log);
    await espera(3000);
    // Si se corta enseguida varias veces seguidas, espera más para no insistir sin parar
    seguidos = Date.now() - inicio < 30e3 ? seguidos + 1 : 0;
    if (seguidos >= 5) { seguidos = 0; await espera(300e3); } else await espera(2000);
  }
}

(async () => {
  if (process.argv.includes('--vigilar')) return vigilar();
  if (await anda()) return;
  // Se separa de quien lo abrió y sigue sin ventana
  spawn(process.execPath, [__filename, '--vigilar'], { cwd: DIR, detached: true, windowsHide: true, stdio: 'ignore' }).unref();
})();
