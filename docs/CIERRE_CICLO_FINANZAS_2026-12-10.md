# Cierre de ciclo — Finanzas, integridad y contrato de API

**Fecha:** 2026-12-10 · **Alcance:** servidor Python, libro contable, períodos, conciliación POS, documentación y CI.
**Naturaleza:** verificación local con datos sintéticos. No sustituye una auditoría externa ni una prueba en producción.

## 1. Qué se corrigió en este cierre

| Área | Cambio | Verificación |
|---|---|---|
| Cuadre contable | Se sustituyó la comparación flotante `abs(debe-haber) >= 0.01` por igualdad exacta al céntimo (`cuadra_cents`). Evita aceptar o rechazar por error diferencias de exactamente 1 céntimo. | `tools/test_fin_asientos_fuzz.py` |
| Cierre de período | El asiento de cierre usa la misma igualdad exacta antes de añadir la línea a `310301`. | `test_finanzas_ncif_niif.py` (cierre/bloqueo/reapertura) |
| Fuzz contable | Suite determinista de 80 asientos válidos + 6 rechazos + reversión única + borrado bloqueado + cadena de hash + balance cuadrado. | `python tools/test_fin_asientos_fuzz.py` → OK |
| CI | La suite de fuzz se ejecuta en cada push/PR junto a las pruebas financieras. | `.github/workflows/ci.yml` |
| Contrato de API | Documentados períodos, conciliación POS, verificación de dossier, OpenAPI y moneda funcional; se corrigió la afirmación de "eliminación transaccional" (el libro es inmutable). | `docs/API.md` |

## 2. Evidencia ejecutada

```
python -m py_compile server/novagest_server.py server/financiero.py      OK
python tools/test_finanzas_ncif_niif.py                                  OK
python tools/test_financial_planning.py                                  OK
python tools/test_financial_restore.py                                   OK
python tools/test_fin_asientos_fuzz.py                                   OK (80 válidos, 6 rechazos)
node tools/test_financiero.mjs                                           13/13
```

`tools/test_authorization_matrix.py` completa su lógica pero en Windows falla al borrar la base temporal (`WinError 32`), un límite del entorno ya conocido; no es un fallo de autorización.

## 3. Garantías financieras vigentes

- Libro inmutable: borrado de asientos responde `409`; la corrección es por reversión única.
- Cadena `hash_prev`/`hash_libro` y endpoint `GET /api/fin/libro/verificar`.
- Períodos `ABIERTO/CERRANDO/CERRADO/REABIERTO/BLOQUEADO`, cierre con asiento y reapertura solo Administrador.
- Moneda funcional única; mezcla de monedas exige tasa explícita y no se inventan tasas.
- Conciliación POS↔libro↔tesorería por día.
- Dossier con sello ECDSA verificable públicamente.
- OpenAPI 3.0.3 generado desde las rutas reales.

## 4. Pendiente de decisión del titular

| Tema | Motivo | Decisión necesaria |
|---|---|---|
| Purga del historial Git de secretos | Las claves/DB ya no están en el índice y hay guardia de CI, pero el historial remoto aún puede contenerlas. Falta `git-filter-repo` y coordinar force-push. | Autorizar ventana de reescritura y rotación de credenciales afectadas. |
| Reglas tributarias FIN-15 | No hay modelos oficiales validados para el régimen aplicable. | Aportar normativa/modelos o validar los parámetros con asesor fiscal. |
| Android (Room, POS atómico, tombstones, paridad) | Sin SDK/emulador ni esquemas históricos Room en este entorno. | Ejecutar en una máquina con Android Studio/emulador y acceso a los esquemas. |
| Auditoría externa / pentest | Requiere tercero independiente, autorización y staging. | Contratar y definir alcance, ventana y reglas de no destrucción. |
| Firma y publicación en Play | Requiere AAB firmado, secretos de release y Play Console. | Ejecutar el workflow protegido y verificar firma/attestation. |
| Legal y privacidad | Data safety, retención y contacto dependen del modelo de negocio real. | Revisión legal y completar metadatos de la ficha. |

## 5. Bloqueado por entorno (no por diseño)

- Compilación Android, pruebas instrumentadas y emulador.
- Despliegue real, DNS/TLS público, firewall y renovación de certificados.
- Pruebas de carga representativas de producción.
- Purga del historial Git remoto.

## 6. Próximos pasos recomendados, en orden

1. Revisar y firmar la autorización de purga de historial y rotar credenciales.
2. Validar reglas tributarias con asesoría y activar FIN-15 sin inventar tasas.
3. Ejecutar la matriz de autorización por objeto/almacén/tenant en un entorno sin bloqueo de archivos.
4. Completar la paridad Android en una máquina con SDK/emulador.
5. Programar auditoría externa y prueba de release en staging.

> Regla mantenida: nada se declara "hecho" sin una prueba en verde; lo no ejecutado se marca como bloqueado o pendiente de decisión.
