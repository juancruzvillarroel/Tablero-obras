# Tablero de obras · Estudio JES

Modelo 3D interactivo de cada obra (estructura, instalación sanitaria y albañilería) con sus cómputos y avance.
La página publicada es `docs/index.html` (GitHub Pages). Se arma a partir de los archivos de cada obra en OneDrive:
el SketchUp de estructura y los CAD de estructura, instalaciones y albañilería.

## Subir, actualizar y quitar archivos (cualquier compu del estudio)

Cualquiera que tenga el tablero instalado en su compu, con SketchUp y AutoCAD, puede subir archivos (el **+** del
menú **Archivos**), actualizarlos y quitarlos (el tacho). Sirve tanto el tablero de la compu (http://localhost:5180)
como la página online: si en la compu está andando el tablero, la página online la usa para hacer el trabajo.
Cada cambio convierte el archivo en esa compu, rearma el tablero y lo publica (la página online se actualiza en uno
o dos minutos). Antes de cambiar algo se trae lo último que publicaron los demás.

**Una sola forma de cargar (desde el 14/12/2026):** siempre con el botón **Actualizar** (o el **+**) del menú
Archivos. No hay actualización automática: cuando alguien guarda un archivo en OneDrive, el menú avisa "Cambió
después de cargarlo" y se carga con el botón. Pueden cargar las compus de Juan y de Aldana.

**Prueba antes de publicar:** después de armar todo, el tablero compara con lo que había. Si algo cambió de una forma
rara (piezas o muros que desaparecen, el hormigón que cambia más de 10 %, la instalación con muchos menos caños,
piezas nuevas sin m³ o avisos nuevos del lector), no publica: el menú muestra qué llamó la atención y se elige
**Publicar igual** o **Descartar** (vuelve todo como estaba). Lo normal se publica directo.

Una carga solo sube los archivos que arma el tablero (datos, lista de archivos, página): nunca código a medio hacer.

Para instalarlo en una compu nueva:

1. Instalar [Git](https://git-scm.com) y [Node.js](https://nodejs.org).
2. Tener sincronizada en OneDrive la carpeta del estudio con las obras (`01_PROYECTOS/ARGERICH 2984`, …): el
   tablero la encuentra solo.
3. Descargar `instalar-tablero.cmd` (está en el menú Archivos de la página online) y abrirlo con doble clic: baja el
   tablero a `%USERPROFILE%\TABLERO`, instala lo que necesita y deja un acceso directo "Tablero de obras" en el
   escritorio.
4. Para publicar, el usuario de GitHub tiene que tener permiso de escritura en este repositorio; la primera vez Git
   pide entrar a GitHub.

Los archivos subidos desde la compu se guardan en la carpeta `TABLERO` de cada obra en OneDrive.

Si dos compus cargan la misma obra a la vez, la que publica segunda toma lo de la otra: si la otra ya cargó la misma versión del archivo, queda la suya; si no, rehace la carga
encima (sin volver a abrir SketchUp o AutoCAD). Nunca queda trabada una carga sin publicar. Si lo que choca son
cambios de código, no se toca nada y se avisa. Lo que pasó queda en `respaldo/servidor.log`.

**Avance de obra:** lo hecho se marca en Elementos, en la ficha de cada pieza o por piso en la pestaña Avance, y es
compartido: queda en `docs/avance.json` con la fecha y la compu, y se publica solo (avance.js). Para marcar hace falta
el tablero andando en la compu; para verlo, cualquier navegador.

Si un archivo se movió de carpeta o se renombró dentro de la obra, el menú lo marca "No está donde se cargó".
**Revincular** lo apunta a donde está ahora (si el tablero encuentra uno con el mismo nombre, lo sugiere; con
**Otro…** se elige de la carpeta de la obra). No se vuelve a convertir: el modelo queda igual; si además cambió,
después se carga con Actualizar.

## Cómo se usa

- `abrir-tablero.cmd` levanta el servidor (`node servidor-tablero.js`) y abre http://localhost:5180.
- `arrancar-servidor.js` prende el servidor sin ventana si no está andando y lo vuelve a prender si se corta. El
  servidor, cada vez que arranca, lo deja registrado en el inicio de Windows ("Tablero de obras" en
  `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`), así el tablero de cada compu arranca solo al entrar. Sin .vbs ni PowerShell: en algunas compus
  el antivirus bloquea el .vbs o PowerShell no anda.
- `node armar-tablero.js` arma la página (`argerich-estructura.html` y `docs/index.html`) con los datos actuales.
- `node smoke.js` prueba que la página cargue sin errores.

## Cómo está organizado

| Carpeta / archivo | Qué hay |
| --- | --- |
| `skp/tablero.template.html` | La página del tablero (HTML, estilos y código). `armar-tablero.js` le inyecta los datos. |
| `proyectos.json` | Las obras, sus datos y los archivos con los que se armaron. |
| `carpetas.local.json` | Dónde está cada obra en esta compu (no se sube; se arma solo buscando en OneDrive). |
| `actualizar.js` | Sube, vuelve a cargar, agrega o quita un archivo y rearma lo que depende de él, con respaldo. |
| `servidor-tablero.js` | Servidor local: sirve el tablero y atiende el menú Archivos (también desde la página online). |
| `skp/`, `hab/`, `lib/`, `cdc/` | Estructura de Argerich 2984, Habana 3329, Libertador 3174 y Condarco 3187 desde SketchUp (`exportar.rb` + extracción). |
| `san/` | Instalación sanitaria de Argerich desde el CAD. |
| `rvt/` | Revestimientos de Argerich (solados, zócalos y colocaciones de paredes) desde el CAD. |
| `yes/` | Yesería y Durlock de Argerich: cielorrasos desde el CAD (los tabiques esperan su plano). |
| `alb/`, `lib/alb/` | Muros de Argerich y de Libertador desde el CAD de albañilería. |
| `superposiciones.js` | Descuenta el hormigón compartido entre piezas que se superponen. |

Necesita Node.js; para convertir archivos, SketchUp y AutoCAD (accoreconsole) instalados: se usa la versión más
nueva de cada uno que haya en la compu.
