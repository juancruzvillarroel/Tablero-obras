@echo off
rem Abre el tablero local de obras. Si el servidor no esta andando, lo prende sin ventana (arrancar-servidor.js: se
rem queda andando aunque se cierre esta ventana o el navegador, y se vuelve a prender si se corta; al arrancar deja
rem puesto el arranque con Windows para los dias siguientes) y despues abre el navegador en http://localhost:5180.
rem Sin PowerShell ni .vbs a proposito: en algunas compus no andan o el antivirus los bloquea.
cd /d "%~dp0"
node arrancar-servidor.js
rem espera hasta 20 segundos a que responda (curl viene con Windows 10 y 11)
for /l %%i in (1,1,20) do (
  curl.exe -sf -m 1 -o nul http://127.0.0.1:5180/api/estado && goto listo
  timeout /t 1 /nobreak >nul
)
echo No arranco el servidor del tablero. Mira respaldo\servidor-salida.log y respaldo\servidor.log.
pause
:listo
start "" http://localhost:5180
