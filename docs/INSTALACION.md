# Instalación y despliegue — NovaGest

Guía completa para poner en marcha NovaGest: servidor y aplicación Web, Windows con HTTPS y
**Panel de Control Visual**, Docker con dominio propio y aplicación Android. El resumen está en el
[README](../README.md#-inicio-rápido).

- [Instalador de Windows (S-04)](#instalador-de-windows-s-04)
- [Servidor y aplicación Web](#servidor-y-aplicación-web)
- [Primera activación](#primera-activación)
- [Despliegue con HTTPS](#despliegue-con-https)
  - [Windows (una laptop, con mkcert)](#windows-una-laptop-con-mkcert)
  - [Panel de Control Visual (icono en la bandeja + menú)](#panel-de-control-visual-icono-en-la-bandeja--menú)
  - [Docker con dominio propio](#docker-con-dominio-propio)
- [Android](#android)
- [Producción](#producción)

## Instalador de Windows (S-04)

En un equipo limpio (sin Python, sin nada instalado) basta **doble clic en `deploy\instalar.bat`**:

1. **Doble clic en `deploy\instalar.bat`** — abre PowerShell con permisos de usuario (no pide
   administrador: todo se instala para el usuario actual).
2. **Espera a los cinco pasos** — el instalador avanza por consola y termina con
   `Instalación terminada.`
3. **Se abre el navegador** en `http://localhost:8080` con NovaGest en marcha.

Si el equipo bloquea scripts firmados, también se puede lanzar desde una ventana abierta con
clic derecho → *Abrir aquí*:

```powershell
powershell -ExecutionPolicy Bypass -File deploy\instalar-novagest.ps1
```

**Qué hace cada paso**

| Paso | Qué comprueba o crea |
|---|---|
| 1 · Python | Busca Python 3.10+ en el `PATH` y en las carpetas habituales de Windows. Si no lo hay, instala el oficial de python.org para el usuario actual. El SHA-256 se contrasta con [`deploy/python-hashes.txt`](../deploy/python-hashes.txt); sin entrada, se calcula y se imprime en consola. |
| 2 · Entorno | Crea `venv\` e instala `requirements.txt` dentro (aíslo del Python del sistema). |
| 3 · Accesos directos | Escritorio → **NovaGest**; Menú Inicio → **NovaGest**, **NovaGest (consola)** y **Desinstalar NovaGest**. |
| 4 · Arranque | Registra NovaGest en la carpeta **Inicio** de Windows, para que al entrar en la sesión esté sirviendo. |
| 5 · Arranque | Lanza el servidor en segundo plano, espera a que escuche (máx. 60 s) y abre el navegador. |

**Parámetros útiles**

```powershell
# Puerto distinto de 8080, sin abrir el navegador
powershell -ExecutionPolicy Bypass -File deploy\instalar-novagest.ps1 -Puerto 9090 -SinNavegador

# Solo crear el entorno y las dependencias (para preparar una carpeta)
powershell -ExecutionPolicy Bypass -File deploy\instalar-novagest.ps1 -SoloDependencias

# No registrar el arranque al iniciar la sesión
powershell -ExecutionPolicy Bypass -File deploy\instalar-novagest.ps1 -SinArranque

# Desinstalar (quita accesos, arranque y venv; NO toca data\)
powershell -ExecutionPolicy Bypass -File deploy\instalar-novagest.ps1 -Desinstalar
```

**Archivos de `deploy/`**

| Archivo | Para qué sirve |
|---|---|
| `instalar.bat` | Instalador de doble clic (empaqueta el paso anterior). |
| `instalar-novagest.ps1` | Instalador y desinstalador con parámetros. |
| `arrancar-novagest.ps1` | Lanzador que usan los accesos directos y el arranque de sesión. |
| `iniciar-servidor.ps1` | Arranque en consola visible (desarrollo y diagnóstico). |
| `python-hashes.txt` | SHA-256 esperados de los instaladores de Python (verificación de la descarga). |

El instalador es **idempotente**: volver a ejecutarlo solo actualiza dependencias y accesos
directos. Nunca borra `data\` (datos, copias, licencia). Si el puerto 8080 ya lo ocupa otro
programa, el lanzador no lo detiene: cambia de puerto con `-Puerto`.

> **Comprobación automática:** `python3 tools/test_instalador.py` revisa los guiones, el BOM
> UTF-8, los marcadores de instalación y este manual; `tools/test_panel_control.ps1` añade, en
> el CI, el analizador de sintaxis de PowerShell sobre los mismos guiones.

## Servidor y aplicación Web

Requisitos: Python 3.10 o posterior y los paquetes `cryptography` (servidor) y `openpyxl` (regenerar las semillas desde los Excel).

```bash
python3 -m pip install -r requirements.txt
# Primera ejecución: una clave propia; sin ella el servidor no crea cuentas demo.
NOVAGEST_DEMO_USERS=0 NOVAGEST_ADMIN_PASSWORD='CAMBIA_POR_UNA_CLAVE_PROPIA1' python3 server/novagest_server.py
```

Para reconstruir `web/js/seed-data.js` y `app/src/main/assets/seed.json` desde todas las hojas fechadas de `xlsx/NovaGest SEPT.xlsx`, ejecuta `python3 tools/import_excel.py`. El generador conserva ventas, costos y comisiones por movimiento y anota los ajustes de apertura/cierre.

El servidor escucha en `0.0.0.0:8080` por defecto (todas las interfaces de red) y sirve la interfaz Web junto con la API. En la misma computadora se abre `http://localhost:8080`. Para cambiar el puerto: `PORT=9090 python3 server/novagest_server.py`.

> **Seguridad:** el HTTP directo es útil para desarrollo local; no lo expongas a Wi-Fi compartida ni a Internet. Para Web instalable, cámara, sesiones protegidas y Android, usa HTTPS. En Windows, `server\\iniciar-https.ps1` configura HTTPS en el puerto 8443 y muestra las URL IP válidas.

La aplicación Web no requiere un proceso de compilación de frontend: el servidor sirve los archivos de `web/` directamente. La PWA descarga el shell al instalarse y lo conserva para abrir la interfaz sin Internet; el servidor/API y los datos compartidos sí deben estar accesibles para sincronizar.

## Acceso en red local y trabajo sin Internet

NovaGest admite dos escenarios relacionados, pero no equivalentes:

1. **Red local (LAN):** un PC ejecuta el servidor y Web; los otros equipos y móviles acceden a la misma instancia y comparten datos, incluso si el router sigue encendido pero se cae Internet.
2. **Trabajo offline por dispositivo:** la PWA ya instalada conserva su interfaz y cola local; Android conserva Room y los cambios pendientes. Sin servidor, cada equipo mantiene sus cambios localmente y no se comparten entre dispositivos hasta recuperar conexión y sincronizar.

### Windows: servidor local con HTTPS

1. Conecta la laptop/PC y los teléfonos a la misma Wi-Fi o hotspot. Ejecuta `powershell -ExecutionPolicy Bypass -File .\\server\\iniciar-https.ps1`.
2. El script abre el puerto 8443 en el Firewall, crea certificado HTTPS con los nombres/IP disponibles y muestra las URL del equipo. Desde otro equipo **usa la URL HTTPS con IP que imprime**, por ejemplo `https://192.168.1.20:8443`; no uses `localhost` (en el teléfono, `localhost` significa el propio teléfono).
3. El script indica la ubicación de la CA raíz pública de mkcert. Para desarrollo Android instala **solo el certificado público de CA** y usa una compilación `debug`; esa variante acepta la CA de usuario y HTTP de laboratorio. **Nunca copies ni compartas `rootCA-key.pem`**. La compilación `release` solo confía en CA del sistema y bloquea HTTP: para distribuirla, usa un certificado TLS de una CA reconocida, no una CA local instalada por el usuario.
4. Abre `https://<IP-impresa>:8443/api/health` desde el móvil. Debe responder el estado de NovaGest; luego abre la raíz de esa misma IP e inicia sesión con tu usuario.
5. En Android, escribe exactamente esa URL HTTPS en **Servidor**. La app bloquea HTTP en `release`; la Web PWA debe abrirse al menos una vez desde esa URL para instalarse/guardar su shell offline.

Si la IP cambia por DHCP, vuelve a ejecutar el script y usa la URL/certificado actualizados. Para servidor Linux/macOS, usa un reverse proxy HTTPS confiable (por ejemplo, Caddy con DNS/certificado apropiados para la red); no publiques el puerto HTTP 8080 como sustituto de HTTPS.

### Qué sigue funcionando cuando se corta Internet

- **Con router/Wi-Fi operativo:** los dispositivos continúan conectándose al servidor local por HTTPS; la operación compartida sigue disponible. Funciones que consultan servicios externos sí pueden quedar temporalmente indisponibles.
- **Sin conexión entre equipos:** la PWA abre su shell cacheado; Android mantiene su base Room. Los cambios permanecen en colas locales hasta volver a conectar. Revisa el indicador **cambios pendientes** y no borres almacenamiento/caché de la aplicación para intentar recuperar datos.
- **No confundir “offline” con “compartido”:** sin el servidor accesible, el modo local de Android es propio de ese teléfono; no replica datos a la Web ni a otro móvil durante el corte.

### Tipografía local y descarga

La Web sirve Inter Variable desde `web/public/fonts/`, sin Google Fonts ni CDN. El shell PWA precarga los archivos WOFF2 y la licencia, por lo que la tipografía y el fallback del sistema están disponibles sin Internet después de instalar/abrir la PWA una vez. También puedes descargarlos directamente desde el servidor:

- [Inter Variable · Latin WOFF2](../web/public/fonts/inter-latin-wght-normal.woff2)
- [Inter Variable · Latin Extended WOFF2](../web/public/fonts/inter-latin-ext-wght-normal.woff2)
- [Licencia SIL Open Font License 1.1](../web/public/fonts/OFL.txt)

Android utiliza la familia Sans Serif/Roboto instalada en el sistema; no depende de una descarga tipográfica ni de red para dibujar la UI. La fuente Inter de la Web se distribuye bajo SIL OFL 1.1.

## Primera activación

El servidor comprueba la licencia antes de permitir el acceso y **no** crea ni activa licencias automáticamente: una instalación nueva queda bloqueada hasta introducir una clave válida en la pantalla **Licencia de Uso** (o con `POST /api/license/activate`). Para dejar lista una instalación propia desde la terminal:

```bash
# Usa el mismo LICENSE_SECRET o data/license.key compartido con el servidor.
python3 tools/generate_license.py --client "Mi Tienda" --term MES
```

No generes claves con un secreto local distinto: si el servidor no tiene todavía `data/license.key`,
configura `LICENSE_SECRET` idéntico para el emisor y el servidor antes de emitir la primera licencia.

Pega la clave completa (incluido el punto del medio) en la pantalla de activación. Cada instalación firma con su propio secreto, así que la clave debe generarse con la misma carpeta `data` (o el mismo `LICENSE_SECRET`) que usa el servidor. Todo el sistema de licencias de uso se explica en [LICENCIAS.md](LICENCIAS.md).

## Despliegue con HTTPS

### Windows (una laptop, con mkcert)

`server\iniciar-https.ps1` crea el certificado con mkcert para todas las IPs de la máquina (incluida `192.168.137.1` si está activa la Zona con cobertura inalámbrica móvil), abre la regla de Firewall del puerto 8443 (UAC la primera vez), imprime las URLs de cada red y **abre el Panel de Control Visual** (`server\panel-control.ps1`) con un **icono en la bandeja del sistema**, junto al reloj. Ese panel arranca solo, en segundo plano, el servidor (`https://0.0.0.0:8443`, registro en `data\logs\servidor_AAAA-MM-DD.log`) y el generador de licencias HTTPS (`tools\iniciar-generador-https.ps1`, puerto 8444, `data\logs\generador_AAAA-MM-DD.log`), y abre la Web en el navegador (`https://localhost:8443`) en cuanto el servidor escucha. Si la interfaz gráfica no pudiera cargarse, el lanzador continúa en modo consola para no dejar la Web sin servicio.

```powershell
powershell -ExecutionPolicy Bypass -File .\server\iniciar-https.ps1
```

### Panel de Control Visual (icono en la bandeja + menú)

La ventana muestra una tarjeta por servicio con su estado (en ejecución, arrancando, detenido, sin respuesta) y los botones **▶ Iniciar**, **■ Detener**, **↻ Reiniciar**, **Abrir en el navegador** y **Ver registro** (últimas líneas de `data\logs\…`), más las acciones globales **Iniciar todo**, **Detener los servicios web**, **Reiniciar todo** y las casillas *Abrir la Web al iniciar los servicios*, *Reiniciar automáticamente si un servicio se cae* y *Al salir, detener los servicios*.

El **icono de la bandeja** (junto al reloj) tiene menú con el **botón derecho**:

| Opción del menú | Qué hace |
| --- | --- |
| **Mostrar el Panel de Control Visual** | Abre la ventana (también con doble clic izquierdo en el icono) |
| **Abrir la Web / Abrir el generador** | Abre `https://localhost:8443` o `https://localhost:8444` en el navegador |
| **▶ Iniciar todos los servicios** | Arranca el servidor principal y el generador |
| **■ Detener los servicios web** | Detiene **todo** (servidor + generador) y libera los puertos |
| **■ Detener el servidor principal (Web + API)** | Detiene solo el servidor de la Web y la API |
| **■ Detener el generador (iniciar-generador-https.ps1)** | Detiene solo la herramienta de licencias |
| **↻ Reiniciar todos los servicios** | Detiene y vuelve a arrancar ambos |
| **Abrir la carpeta de registros** | Abre `data\logs` en el Explorador |
| **Salir (detener los servicios y cerrar)** | Pregunta si detener los servicios y cierra el panel |

Cerrar la ventana con la **X** no cierra el programa: lo **oculta en la bandeja** y los servicios siguen en segundo plano (solo «Salir» termina el panel). El panel también reconoce los servicios arrancados **fuera** de él (por ejemplo, una consola de `iniciar-https.ps1 -SinPanel` o de `iniciar-generador-https.ps1`) y puede detenerlos, comprobando antes que el proceso del puerto sea de NovaGest: si el puerto lo ocupa otro programa, avisa y **no** lo toca. Los procesos hijos se lanzan con la ventana oculta y su salida queda en `data\logs\consola-servidor.log`, `data\logs\consola-generador.log`, `data\logs\consola-panel.log` y el registro diario `data\logs\panel_AAAA-MM-DD.log`.

Opciones del panel: `-Minimizado` (arranca solo en la bandeja), `-SinAutoInicio` (no arranca los servicios solo), `-SinGenerador`, `-SinServidor`, `-Puerto`, `-PuertoGenerador`, `-Datos` y `-SinNavegador` (o `-AbrirNavegador $false`, que es equivalente cuando ejecutas el script desde PowerShell). Para el arranque clásico en consola (servidor en primer plano): `server\iniciar-https.ps1 -SinPanel`. Pruebas del panel: `pwsh -NoProfile -File tools\test_panel_control.ps1`.

### Docker con dominio propio

Con un dominio apuntado al servidor y Docker instalado:

```bash
DOMINIO=tienda.ejemplo.com docker compose -f deploy/docker-compose.yml up -d
```

El despliegue usa Caddy para HTTPS y conserva los datos en el volumen Docker. Revisa `deploy/docker-compose.yml` y `deploy/Caddyfile` antes de publicar. Conserva fuera del servidor la clave utilizada para cifrar las copias de seguridad.

## Android

1. Abre la raíz del proyecto en Android Studio.
2. Usa JDK 17 y el wrapper de Gradle del proyecto (9.6.0); sincroniza y ejecuta la configuración `app` en un emulador o dispositivo.
3. Para sincronizar Web y Android, configura en el acceso de la aplicación la dirección HTTPS del servidor.

> 📱 El identificador de la app es `com.novagest.inventario`. Si vienes de la versión anterior
> (`com.cuadrepinar.inventario`), Android la instalará como **aplicación nueva**: pasa tus datos
> con una copia de seguridad (Copias → restaurar) o con la sincronización al servidor, y luego
> desinstala la antigua.

La aplicación Android utiliza Kotlin, Jetpack Compose, Room, Hilt y Navigation Compose.

## Comprobar que el servidor está bien (S-09)

El servidor publica `/api/health`, que responde **sin iniciar sesión** y en una sola llamada:

```bash
curl -s http://127.0.0.1:8080/api/health | python -m json.tool
```

La respuesta pública mínima incluye versión, ID efímero del proceso, hora, uptime y latencia. El ID no identifica al cliente: permite correlacionar una respuesta con los registros y detectar un reinicio. Los detalles de licencia, avisos, almacenamiento, copias, días cerrados y sesiones solo se devuelven a Administrador/Jefe autenticados. Ninguna vista devuelve el contenido de la base ni datos de personas.

| Aviso | Qué significa | Qué hacer |
|---|---|---|
| `licencia` | No hay licencia activa | Activar la clave en la pantalla de licencia |
| `sin-copias` | No hay ninguna copia cifrada | Revisar `BACKUP_KEY` y el programador de copias |
| `copias-viejas` | La última copia tiene más de 48 h | Arrancar el servidor (las copias son diarias) o crear una a mano |
| `disco-bajo` | Queda menos del 10 % o menos de 500 MB libres donde vive la base | Liberar espacio o mover `DATA_DIR` a un disco mayor |
| `licencia-vence` | La licencia caduca en 15 días o menos | Renovar la clave con tiempo |
| `copia-externa` | La última réplica a la carpeta de red o al WebDAV falló en algún destino | Revisar la ruta o las credenciales y usar **Copias → Probar ahora** |

Es la misma llamada que usa el Panel de Control y cualquier monitor externo (Uptime Kuma,
Healthchecks…) para avisar si el servidor se cae.

## Copia externa: carpeta de red o WebDAV (S-14)

La copia diaria se guarda cifrada dentro de `DATA_DIR`. Para que un disco roto no se lleve
también las copias, el servidor puede replicarlas **fuera del equipo** y comprobar que se
pueden abrir:

```bash
# Carpeta de red (una o varias, separadas por ;)
BACKUP_MIRROR_DIRS="E:\\Copias;/mnt/nas/novagest"

# WebDAV (Nextcloud, OwnCloud, Synology…)
BACKUP_WEBDAV_URL="https://nube.midominio.cu/remote.php/dav/files/ana/novagest"
BACKUP_WEBDAV_USER="ana"
BACKUP_WEBDAV_PASSWORD="••••••"
# Varias carpetas WebDAV a la vez (opcional)
BACKUP_WEBDAV_URLS="https://nube1/x;https://nube2/y"
```

- **Carpeta:** se escribe la copia, se **vuelve a leer** y se compara el **SHA-256**.
- **WebDAV:** `PUT` con autenticación básica y luego `HEAD` para confirmar tamaño.
- **Verificación de la copia local:** cada copia se descifra al crearse (`BACKUP_VERIFIED` en la
  auditoría); si no abre, se anota como `BACKUP_UNREADABLE`.
- **Un destino caído no interrumpe nada:** la copia local y los demás destinos siguen; el fallo
  queda en la auditoría (`BACKUP_EXTERNAL_FAILED`) y en el aviso `copia-externa` de `/api/health`.
- **Credenciales:** no salen nunca del servidor; la pantalla de Copias muestra el destino y el
  usuario, jamás la contraseña.

| Endpoint | Quién | Para qué |
|---|---|---|
| `GET /api/backups/external` | Administrador y Jefe | Destinos configurados y resultado de la última réplica |
| `POST /api/backups/external` | Administrador y Jefe | Reenviar la copia más reciente (`{"name": "…"}` para elegir otra) |

La pantalla **Copias → 🗄 Copia externa** enseña el estado y el botón **Probar ahora**.

## Sincronización incremental y paginación (S-03)

El servidor sabe qué registros cambiaron en cada versión del estado y lo ofrece por la API:

```bash
# Todo el estado (lo que piden la primera vez la Web y el Android)
GET /api/state

# Solo lo que cambió desde la versión N
GET /api/state?since=128
```

La respuesta incremental incluye `"delta": true`, `state` con **solo las secciones y registros
modificados** y `deleted` con los identificadores que desaparecieron. Se calcula a partir de la
tabla `state_records`, que se rellena en cada guardado.

| Caso | Respuesta |
|---|---|
| `since` es la versión actual | `unchanged: true`, sin estado (nada que hacer) |
| `since` reciente | Delta: cambios y borrados desde esa versión |
| `since` más antiguo que `DELTA_KEEP_VERSIONS` (400 por defecto) | Estado completo, con `note` explicándolo |
| `since` mayor que la versión del servidor | Estado completo (el cliente va por delante) |
| `?full=1` | Estado completo, siempre |

La Web lo usa sola: al detectar una versión nueva pide `?since=` y aplica los cambios por `id`,
así que en un día normal cada refresco mueve **kilobytes en lugar de megabytes**. El Android
sigue pidiendo el estado completo; el modo incremental es opcional y compatible.

**Registro de seguridad paginado.** `GET /api/security-log` acepta `limit` (1-500, por defecto
200), `page` (desde 1), `offset` y `q` (texto libre en la acción, el usuario o el detalle), y
devuelve `total`, `pages` y `hasMore`. La pestaña *Auditoría → Seguridad* carga de 200 en 200
con el botón **Ver más eventos**.

## Compresión y tamaño de las peticiones (S-11)

El servidor **comprime con gzip** las respuestas de más de 1 KB (el estado del negocio, los
módulos JavaScript, el CSS y los informes) cuando el navegador lo admite, y anuncia
`Vary: Accept-Encoding` para que ningún proxy entregue contenido comprimido a un cliente que no
lo entiende. En una instalación típica, `/api/state` pasa de ~1 MB a ~120 KB: en una red local
modesta la app abre y sincroniza varias veces más rápido, y el servidor gasta menos datos.

Los dos límites de tamaño se ajustan sin tocar el código:

| Variable | Por defecto | Para qué |
|---|---|---|
| `MAX_STATE_MB` | `32` | Tamaño máximo del cuerpo que se acepta al guardar el estado (`PUT /api/state`) |
| `MAX_BODY_MB` | `48` | Tope general del resto de peticiones |
| `REQUEST_TIMEOUT_SECONDS` | `60` | Segundos máximos sin actividad en una conexión HTTP (acotado entre 5 y 300) |
| `MAX_CONCURRENT_REQUESTS` | `64` | Solicitudes/conexiones atendidas en paralelo por proceso (acotado entre 8 y 512); el exceso recibe HTTP 503 con `Retry-After` |
| `ENTRIES_BUDGET_MB` | `2` | Presupuesto del historial de entradas (Entradas) que se guarda en el estado |

```bash
# Ejemplo: servidor con muchos años de historial y fotos de productos
MAX_STATE_MB=64 MAX_BODY_MB=80 ENTRIES_BUDGET_MB=4 python3 server/novagest_server.py
```

Si una petición se pasa del tope, el servidor responde **413** con un mensaje que dice el
máximo permitido; la app no se queda «colgada» esperando. El timeout limita el tiempo de
inactividad de cada conexión para evitar hilos retenidos por clientes lentos. El cupo de
concurrencia limita los hilos por proceso y devuelve **503 + `Retry-After: 5`** cuando se llena;
los clientes deben reintentar con espera exponencial. Ajusta ambos según los recursos reales del
servidor y el tamaño de la instalación; detrás de un proxy inverso, aplica límites equivalentes
en el proxy y conserva `TRUST_PROXY=0` salvo que este sea el único acceso de red.

### El estado se recorta solo

El estado que guarda la app (productos con la existencia de cada almacén + el historial de
entradas con el detalle de cada cambio) crece con el uso. Para que nunca vuelva a pasar del
tope y a perder cambios, **antes de enviarse se recorta**:

- se quitan de los productos las existencias de almacenes ya borrados;
- el historial de entradas reparte su presupuesto: primero los registros (qué pasó y
  cuándo) y, con lo que quede, el detalle de las entradas más recientes (lo que permite
  deshacer). El detalle de las entradas que una limpieza ya invalidó se recorta siempre,
  porque no se pueden deshacer.

Cuando se recorta, la entrada queda marcada con **DETALLE RECORTADO** en la pantalla de
Entradas: se conserva el registro de qué pasó, pero no el detalle fino de cada cambio.

Subir el límite es la última opción: antes conviene vaciar la papelera, archivar años
anteriores o mover las fotos a un almacén externo.

## Producción

En la primera ejecución configura `NOVAGEST_DEMO_USERS=0` y `NOVAGEST_ADMIN_PASSWORD` con una contraseña propia (mínimo 10 caracteres); el servidor no crea cuentas demo por defecto. Para pruebas locales, habilita las cuentas conocidas solo de forma explícita con `NOVAGEST_DEMO_USERS=1`. Antes de usar datos reales, sigue la lista de endurecimiento de [SECURITY.md](../SECURITY.md#-recomendaciones-para-producción): verificación en dos pasos para el Administrador, solo HTTPS, claves de cifrado fuera del servidor y copias replicadas fuera del equipo.

Antes de producción, ejecuta el pre-vuelo **local y de solo lectura**:

```bash
python3 tools/preflight_produccion.py --data-dir "${DATA_DIR:-data}"
# Si TLS termina en un proxy inverso, valida además su CIDR de confianza:
python3 tools/preflight_produccion.py --data-dir "${DATA_DIR:-data}" --behind-proxy
```

El comando no modifica la base ni imprime los secretos. Un resultado exitoso no certifica el TLS público, firewall/WAF, permisos del sistema operativo fuera de `DATA_DIR` ni configuración del proveedor; esos puntos requieren verificación operativa aparte.
