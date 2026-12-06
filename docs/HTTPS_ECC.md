# HTTPS ECC: política de despliegue y mantenimiento

Fecha: 2026-12-04. Alcance: Web servida por NovaGest y License Studio (Keygen Web).

## Qué significa «curva elíptica»

- **Certificado HTTPS:** contiene la clave pública del servidor. El servidor conserva la privada para demostrar su identidad. La política de HTTPS directo acepta ECDSA P-256 o P-384; el Caddyfile solicita P-256.
- **Intercambio de claves:** ECDHE establece secretos efímeros. No es lo mismo que la clave del certificado.
- **Cifrado de sesión:** AES-GCM o ChaCha20-Poly1305. TLS 1.3 es preferible; TLS 1.2 AEAD permanece para compatibilidad.
- **Firma de licencias:** NG2 usa ECDSA P-256 con un par distinto al de HTTPS. La clave de firma no debe distribuirse a verificadores. Las licencias antiguas HMAC continúan siendo compatibles: esta entrega no migra silenciosamente licencias ni cambia su raíz de confianza.

No existe un certificado «seguro para siempre». ECC no garantiza seguridad poscuántica. Una CA puede firmar un certificado cuyo sujeto tiene clave EC usando una clave de CA de otro algoritmo; eso no convierte la clave pública del servidor en RSA.

### Distinguir la CA local del certificado HTTPS del servidor

Si el visor muestra `O=mkcert development certificate`, está mostrando la **autoridad raíz local de desarrollo** de mkcert, no necesariamente el certificado hoja que presenta el servidor. El `OU` derivado de la cuenta de Windows puede mostrar caracteres acentuados escapados como bytes UTF-8 (por ejemplo `\C3\A1`); no significa por sí mismo que TLS esté roto. La CA raíz es el ancla de confianza: reemplazarla obliga a distribuir e instalar la nueva raíz en cada dispositivo y a reemitir los certificados hoja. No se debe rotar solo por estética.

Para la conexión HTTPS, la identidad que importa es el nombre/IP de la URL, incluido en `subjectAltName` (SAN). Poner el nombre de una persona como `CN` no hace válido `https://<IP>` ni `https://<dominio>`; el nombre del titular puede ser metadata del certificado, pero nunca sustituye el SAN. mkcert sirve para desarrollo local y no equivale a un certificado públicamente confiable. En producción se debe usar un dominio controlado por el titular y una CA pública, por ejemplo ACME.

## Cambios aplicados

`server/tls_ecc.py:create_ecc_ssl_context`, usado por servidor y License Studio:

1. Rechaza certificados con clave RSA o curvas distintas de P-256/P-384.
2. Rechaza certificados caducados o todavía no válidos al arrancar.
3. Exige `cryptography` y no oculta fallos al configurar suites AEAD.
4. Mantiene TLS mínimo 1.2 y deja negociar TLS 1.3.
5. OpenSSL verifica que la clave privada corresponda al certificado al cargar el par.

**Cambio de compatibilidad:** si el HTTPS directo existente usa RSA, hay que instalar un par EC válido antes del próximo arranque. No se sustituuyen certificados en uso ni se cambian pins automáticamente. Un proceso que ya está ejecutándose no recarga su certificado por este cambio.

`deploy/Caddyfile`: P-256, TLS 1.2/1.3 y suites ECDHE-ECDSA; se retira `ocsp_stapling on` del bloque `tls` (no es un subcomando válido allí). Caddy gestiona stapling cuando el emisor lo ofrece. Validar el archivo con la versión de Caddy desplegada antes de reiniciar.

## Producción: lista de aceptación

- Dominio bajo control del operador, DNS correcto y ACME funcionando; certificados de una CA reconocida. Una CA local exige distribución explícita de confianza y **no** equivale a confianza pública.
- Ejecutar `caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile` en el entorno real, con `DOMINIO` definido.
- Comprobar el certificado **desde fuera** del proxy con SNI. No basta inspeccionar el archivo del backend.
- Verificar cadena completa, SAN del dominio, período de validez, clave EC y negociación TLS 1.2/1.3. Probar rechazo de protocolos antiguos.
- Monitorizar renovación y caducidad con alertas a 30, 14 y 7 días; ensayar renovación, recarga y rollback. Estos monitores no se implementan en esta entrega.
- El backend HTTP solo puede ser accesible por la red privada del proxy. No publicar su puerto en Internet.
- Privadas con permisos mínimos, fuera del repositorio y de los artefactos públicos; respaldo cifrado y acceso auditado.
- Keygen: restringir a operadores autorizados, idealmente red privada/VPN, y proteger las claves de emisión. HTTPS no sustituye autenticación ni autorización.
- HSTS incluye subdominios y `preload` en la configuración existente: confirmar HTTPS en **todos** los subdominios antes de desplegar. La cabecera no inscribe automáticamente el dominio en una lista preload.
- Pins Android: preparar pin actual y de respaldo antes de rotar. No desactivar validación de hostname/cadena para resolver errores.

## Límites de control

`github.com/yhquintero/inventario` es la ficha del repositorio: GitHub controla TLS. En GitHub Pages también lo controla el proveedor. El SVG, README y HTML no pueden imponer una clave EC al certificado del proveedor. Para imponerla se necesita dominio y terminación TLS propios.

El módulo Android `keygen/` no es un servidor HTTPS: debe distinguirse del Keygen Web (`tools/license_studio.py`). Una aplicación que emite licencias requiere acceso a una clave privada; una que solo verifica necesita únicamente la pública.

## Verificación reproducible

```sh
python3 tools/test_tls_ecc.py
node tools/test_coach.mjs
node tools/test_sw_precache.mjs
```

La suite ECC comprueba handshake real, P-256/P-384, pins, firmas y rechazo de RSA/P-521/certificados fuera de fecha. No constituye auditoría externa, prueba de renovación ACME ni evaluación del dominio desplegado.
