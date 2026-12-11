#!/usr/bin/env python3
"""
Suite de pruebas automatizadas del Módulo Económico-Financiero Dual
(NCIF Cuba + Ley 113 ONAT + Bancarización BCC + NIIF/IFRS Internacional + Smart Cards + QR ECDSA P-256).
"""
from __future__ import annotations

import importlib.util
import json
import os
import tempfile
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parent.parent
os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="ng-fin-dual-")
os.environ["NOVAGEST_DEMO_USERS"] = "1"
os.environ["LICENSE_SECRET"] = "test-dual-finance-secret-32bytes!!"
os.environ["REQUIRE_ADMIN_TOTP"] = "0"

spec = importlib.util.spec_from_file_location("ng_fin_dual_srv", ROOT / "server" / "novagest_server.py")
server = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(server)
server.init_db()


class MockHandler:
    def __init__(self, method: str = "GET", path: str = "/api/fin/estados-completos", payload=None, role: str = "ECONOMICO"):
        self.command = method
        self.path = path
        self.headers = {"X-CP": "1", "Host": "localhost:8765"}
        self.payload = payload if payload is not None else {}
        self.role = role
        self.status = None
        self.result = None

    def auth(self):
        return {
            "id": 10,
            "user_id": 10,
            "role": self.role,
            "username": self.role.lower(),
            "display_name": self.role.title(),
            "totp_enabled": 1,
        }

    def body(self, **_):
        return self.payload

    def err(self, status, message):
        self.status, self.result = status, {"error": message}
        return self.result

    def send_json(self, status, result, **_):
        self.status, self.result = status, result
        return result

    def ip(self):
        return "127.0.0.1"


def call(method: str, path: str, payload=None, role: str = "ECONOMICO", ident: str = "") -> tuple[int, dict]:
    base_path = path.split("?", 1)[0]
    route_fn = server.ROUTES.get((method, base_path))
    if route_fn is None:
        parts = base_path.split("/")
        for idx, seg in enumerate(parts):
            if not seg:
                continue
            for param in (":id", ":periodo", ":tipo"):
                cand = "/".join(parts[:idx] + [param] + parts[idx + 1:])
                found = server.ROUTES.get((method, cand))
                if found is not None:
                    route_fn = found
                    if not ident:
                        ident = seg
                    break
            if route_fn is not None:
                break
    assert route_fn is not None, f"Ruta no registrada: {method} {base_path}"
    h = MockHandler(method=method, path=path, payload=payload, role=role)
    route_fn(h, ident)
    assert h.status is not None
    return h.status, h.result


def main() -> None:
    # 1. Separación RBAC: AUDITOR y SUPERVISOR leen, pero NO pueden contabilizar ni mutar perfil
    st_aud_get, res_est = call("GET", "/api/fin/plantillas-operacion", role="AUDITOR")
    assert st_aud_get == 200 and len(res_est["plantillas"]) >= 8
    st_sup_get, _ = call("GET", "/api/fin/plantillas-operacion", role="SUPERVISOR")
    assert st_sup_get == 200

    for rol_sin_edicion in ("AUDITOR", "SUPERVISOR"):
        st_post, _ = call("POST", "/api/fin/operacion-guiada", {"plantilla": "VENTA_TRANSFERENCIA", "monto": 100}, role=rol_sin_edicion)
        assert st_post == 403, f"{rol_sin_edicion} no debe tener FINANCE_EDIT (recibió {st_post})"

    # VENDEDOR no tiene acceso de lectura ni escritura al cockpit financiero
    st_vend, _ = call("GET", "/api/fin/estados-completos", role="VENDEDOR")
    assert st_vend == 403

    # 2. Perfil contable-fiscal Dual (NCIF Cuba + NIIF Internacional)
    st_prof, prof = call("PUT", "/api/fin/perfil", {
        "marco": "DUAL",
        "tipo_entidad": "MIPYME_PRIVADA",
        "moneda_funcional": "USD",
        "moneda_local": "CUP",
        "tasa_cup_usd": 320,
        "bancarizacion_limite_efectivo_cup": 5000,
    }, role="ECONOMICO")
    assert st_prof == 200 and prof["perfil"]["tipo_entidad"] == "MIPYME_PRIVADA"

    # El régimen TCP no usa una tasa plana inventada si faltan modalidad/modelo oficial.
    tcp_liq = server.financiero.calcular_liquidacion_tributaria(
        {**server.financiero.PERFIL_DEFECTO, "tipo_entidad": "TCP"},
        ingresos_operativos=10000, gastos_salarios=0, utilidad_antes_impuestos=5000,
    )
    assert tcp_liq["cuba_onat"]["estado_modelo"] == "PENDIENTE_VALIDACION"
    assert tcp_liq["cuba_onat"]["total_usd"] is None
    assert tcp_liq["cuba_onat"]["total_cup"] is None
    assert tcp_liq["cuba_onat"]["conceptos"][0]["monto"] is None

    # FIN-15: una regla tributaria solo se calcula si el titular la valida con
    # referencia legal, vigencia y parámetros explícitos. La prueba usa datos
    # sintéticos: no acredita ninguna tasa oficial.
    st_reglas, reglas = call("GET", "/api/fin/tributos/reglas", role="AUDITOR")
    assert st_reglas == 200 and "TCP" in reglas["tipos_entidad"] and reglas["campos"], reglas
    st_deny_regla, _ = call("PUT", "/api/fin/tributos/reglas/TCP", {
        "estado": "VALIDADO", "referencia_legal": "Referencia sintética de prueba",
        "vigente_desde": "2026-01-01", "parametros": {"utilidades_pct": 10},
    }, role="CONTADOR")
    assert st_deny_regla == 403
    st_sin_ref, _ = call("PUT", "/api/fin/tributos/reglas/TCP", {
        "estado": "VALIDADO", "vigente_desde": "2026-01-01", "parametros": {"utilidades_pct": 10},
    }, role="ADMINISTRADOR")
    assert st_sin_ref == 400
    st_mal_rango, _ = call("PUT", "/api/fin/tributos/reglas/TCP", {
        "estado": "VALIDADO", "referencia_legal": "Referencia sintética de prueba",
        "vigente_desde": "2026-06-01", "vigente_hasta": "2026-01-01",
        "parametros": {"utilidades_pct": 10},
    }, role="ADMINISTRADOR")
    assert st_mal_rango == 400
    st_mal_param, _ = call("PUT", "/api/fin/tributos/reglas/TCP", {
        "estado": "VALIDADO", "referencia_legal": "Referencia sintética de prueba",
        "vigente_desde": "2026-01-01", "parametros": {"tasa_inventada": 1},
    }, role="ADMINISTRADOR")
    assert st_mal_param == 400
    st_val, val = call("PUT", "/api/fin/tributos/reglas/TCP", {
        "estado": "VALIDADO", "referencia_legal": "Referencia sintética de prueba, no normativa",
        "vigente_desde": "2026-01-01", "vigente_hasta": "",
        "parametros": {"impuesto_ventas_pct": 10, "utilidades_pct": 10},
    }, role="ADMINISTRADOR")
    assert st_val == 200 and val["regla"]["estado"] == "VALIDADO", val
    perfil_tcp_validado = {
        **server.financiero.PERFIL_DEFECTO,
        "tipo_entidad": "TCP",
        "reglas_tributarias": {"TCP": val["regla"]},
    }
    liq_val = server.financiero.calcular_liquidacion_tributaria(
        perfil_tcp_validado, ingresos_operativos=10000, gastos_salarios=0,
        utilidad_antes_impuestos=5000,
    )
    assert liq_val["cuba_onat"]["estado_modelo"] == "VALIDADO", liq_val
    assert liq_val["cuba_onat"]["total_usd"] is not None, liq_val
    assert liq_val["cuba_onat"]["impuesto_utilidades"] is not None, liq_val
    st_pend, pend = call("PUT", "/api/fin/tributos/reglas/TCP", {"estado": "PENDIENTE"}, role="ADMINISTRADOR")
    assert st_pend == 200 and pend["regla"]["estado"] == "PENDIENTE", pend
    liq_pend = server.financiero.calcular_liquidacion_tributaria(
        {**server.financiero.PERFIL_DEFECTO, "tipo_entidad": "TCP",
         "reglas_tributarias": {"TCP": pend["regla"]}},
        ingresos_operativos=10000, gastos_salarios=0, utilidad_antes_impuestos=5000,
    )
    assert liq_pend["cuba_onat"]["total_usd"] is None, liq_pend

    # 3. Tarjetas Inteligentes sin tecnicismos (`/api/fin/operacion-guiada`)
    st_op1, op1 = call("POST", "/api/fin/operacion-guiada", {
        "plantilla_id": "aporte_capital",
        "fecha": "2026-11-02",
        "monto": 5000,
        "canal": "banco",
        "descripcion": "Capital semilla MiPYME",
    }, role="CONTADOR")
    assert st_op1 == 201, op1

    st_op2, op2 = call("POST", "/api/fin/operacion-guiada", {
        "plantilla_id": "venta_contado",
        "fecha": "2026-11-10",
        "monto": 2400,
        "canal": "banco",
        "descripcion": "Venta corporativa transferencia",
    }, role="ECONOMICO")
    assert st_op2 == 201, op2

    st_op3, op3 = call("POST", "/api/fin/operacion-guiada", {
        "plantilla_id": "venta_contado",
        "fecha": "2026-11-12",
        "monto": 100,
        "canal": "caja",
        "descripcion": "Cobro en caja física",
    }, role="ECONOMICO")
    assert st_op3 == 201, op3

    # 4. Intérprete de lenguaje natural (`/api/fin/comando-rapido`)
    st_cmd_prev, cmd_prev = call("POST", "/api/fin/comando-rapido", {
        "comando": "nomina banco 180",
        "fecha": "2026-11-15",
        "preview": True,
    })
    assert st_cmd_prev == 200 and cmd_prev.get("preview") is True, cmd_prev

    st_cmd_exec, cmd_exec = call("POST", "/api/fin/comando-rapido", {
        "comando": "nomina banco 180",
        "fecha": "2026-11-15",
    })
    assert st_cmd_exec == 201, cmd_exec

    # 5. Estados Financieros NIIF/NCIF, Flujo de Efectivo, Tributos ONAT + BCC y Sello ECDSA P-256
    qs = urlencode({"desde": "2026-11-01", "hasta": "2026-11-30"})
    st_er, er = call("GET", f"/api/fin/estado-resultados?{qs}", role="AUDITOR")
    assert st_er == 200, er
    total_ing = er["ingresos"]["total"] if isinstance(er.get("ingresos"), dict) else er["ingresos"]
    assert total_ing >= 2500.0, er

    st_bg, bg = call("GET", "/api/fin/balance-general?hasta=2026-11-30", role="AUDITOR")
    assert st_bg == 200 and bg["cuadra"] is True, bg

    st_fe, fe = call("GET", f"/api/fin/flujo-efectivo?{qs}", role="AUDITOR")
    assert st_fe == 200, fe

    # Punto de equilibrio: sin precio no se inventa 1.0 ni unidades sin significado.
    st_pe, pe = call("GET", f"/api/fin/punto-equilibrio?{qs}", role="AUDITOR")
    assert st_pe == 200, pe
    assert pe["precio_unitario"] is None and pe["peb_unidades"] is None, pe

    # Resultado neto: solo se publica si descuenta impuesto s/ utilidades y otros tributos.
    if er.get("impuesto_utilidades_estimado") is not None:
        assert abs(er["utilidad_despues_impuestos"] - (er["utilidad"] - er["impuesto_utilidades_estimado"])) < 0.01, er
        if er.get("otros_tributos_estimados") is not None:
            assert abs(er["utilidad_neta"] - (er["utilidad"] - er["impuesto_utilidades_estimado"] - er["otros_tributos_estimados"])) < 0.01, er

    st_trib, trib = call("GET", f"/api/fin/impuestos?{qs}", role="AUDITOR")
    assert st_trib == 200, trib

    # Balanza de comprobación: totales de apertura/cierre y ecuación A = P + PN.
    st_bc, bc = call("GET", f"/api/fin/balance-comprobacion?{qs}", role="AUDITOR")
    assert st_bc == 200, bc
    assert bc["cuadre"]["cuadra"] is True and bc["saldos_cuadran"] is True, bc.get("totales")
    assert abs(bc["totales"]["debe"] - bc["totales"]["haber"]) < 0.01, bc["totales"]

    # Libro: la lista con rango de fechas y filtros debe responder (antes usaba a.fecha sin alias).
    st_lst, lst = call("GET", f"/api/fin/asientos?{qs}&limit=10", role="AUDITOR")
    assert st_lst == 200 and lst["asientos"], lst
    st_txt, txt = call("GET", "/api/fin/asientos?texto=Capital&limit=5", role="AUDITOR")
    assert st_txt == 200, txt

    st_full, full = call("GET", f"/api/fin/estados-completos?{qs}", role="AUDITOR")
    assert st_full == 200, full

    # 6. Reversión auditable (contrapartida NCIF)
    asientos = server.q("SELECT id FROM fin_asientos ORDER BY id DESC LIMIT 1")
    aid_to_rev = asientos[0]["id"]
    st_rev, rev = call("POST", f"/api/fin/asientos/{aid_to_rev}/reversar", {"motivo": "Ajuste de cierre"}, role="CONTADOR", ident=str(aid_to_rev))
    assert st_rev in (200, 201), rev

    # 6b. Regresión FIN-01: un asiento de caja POSTERIOR al corte no altera el flujo del período.
    caja = server.q("SELECT id FROM fin_cuentas WHERE codigo='110101'", one=True)
    ingreso = server.q("SELECT id FROM fin_cuentas WHERE naturaleza='INGRESO' AND activa=1 ORDER BY codigo LIMIT 1", one=True)
    st_fut, fut = call("POST", "/api/fin/asientos", {
        "fecha": "2026-12-20", "descripcion": "Caja futura (regresión flujo)",
        "lineas": [
            {"cuenta_id": caja["id"], "debe": 700, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 700},
        ],
    }, role="CONTADOR")
    assert st_fut == 201, fut
    st_fe2, fe2 = call("GET", f"/api/fin/flujo-efectivo?{qs}", role="AUDITOR")
    assert st_fe2 == 200, fe2
    assert abs((fe2["efectivo_final"] - fe2["efectivo_inicial"]) - fe2["variacion_neta"]) < 0.01, fe2

    # 6c. Regresión FIN-05: un asiento contabilizado no se borra; solo se revierte.
    st_del, del_res = call("DELETE", f"/api/fin/asientos/{aid_to_rev}", role="CONTADOR", ident=str(aid_to_rev))
    assert st_del == 409, del_res
    assert server.q("SELECT 1 FROM fin_asientos WHERE id=?", (aid_to_rev,), one=True)

    # 6d. Día cerrado: bloquea asientos hasta reabrirlo con motivo.
    st_close, close_res = call("POST", "/api/days/close", {"date": "2026-11-25", "note": "Cierre de prueba"}, role="ADMINISTRADOR")
    assert st_close == 200, close_res
    st_block, block_res = call("POST", "/api/fin/asientos", {
        "fecha": "2026-11-25", "descripcion": "No debe entrar en día cerrado",
        "lineas": [
            {"cuenta_id": caja["id"], "debe": 10, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 10},
        ],
    }, role="CONTADOR")
    assert st_block == 423, block_res
    st_reopen, reopen_res = call("POST", "/api/days/reopen", {"date": "2026-11-25", "reason": "Prueba automatizada"}, role="ADMINISTRADOR")
    assert st_reopen == 200, reopen_res

    # 6e. Cadena de integridad del libro: verificable, detecta manipulación y bloquea borrados.
    st_ver, ver = call("GET", "/api/fin/libro/verificar", role="AUDITOR")
    assert st_ver == 200 and ver["ok"] is True, ver
    linea = server.q("SELECT id, debe FROM fin_lineas WHERE asiento_id=? ORDER BY id LIMIT 1", (aid_to_rev,), one=True)
    server.q("UPDATE fin_restaura SET permitir=1 WHERE id=1")
    server.q("UPDATE fin_lineas SET debe=debe+1 WHERE id=?", (linea["id"],))
    server.q("UPDATE fin_restaura SET permitir=0 WHERE id=1")
    st_ver2, ver2 = call("GET", "/api/fin/libro/verificar", role="AUDITOR")
    assert st_ver2 == 200 and ver2["ok"] is False and any(x["asiento_id"] == aid_to_rev for x in ver2["roturas"]), ver2
    server.q("UPDATE fin_restaura SET permitir=1 WHERE id=1")
    server.q("UPDATE fin_lineas SET debe=? WHERE id=?", (linea["debe"], linea["id"]))
    server.q("UPDATE fin_restaura SET permitir=0 WHERE id=1")
    assert call("GET", "/api/fin/libro/verificar", role="AUDITOR")[1]["ok"] is True
    try:
        server.q("DELETE FROM fin_asientos WHERE id=?", (aid_to_rev,))
        raise AssertionError("El trigger debía impedir el borrado directo del asiento")
    except server.sqlite3.IntegrityError:
        server.db().rollback()

    # 6f. Períodos contables (FIN-06/CON-04): cierre con asiento a resultados, bloqueo de
    # asientos, reapertura solo ADMIN con reversión y nuevo cierre sin duplicar el anterior.
    st_per, per = call("GET", "/api/fin/periodos", role="AUDITOR")
    assert st_per == 200 and any(p["periodo"] == "2026-11" for p in per["periodos"]), per
    st_pc, pc = call("POST", "/api/fin/periodos/2026-11/cerrar", {"motivo": "Cierre de prueba automatizada"}, role="CONTADOR", ident="2026-11")
    assert st_pc == 201 and pc["asiento_cierre"], pc
    primer_cierre = pc["asiento_cierre"]
    st_pb, pb = call("POST", "/api/fin/asientos", {
        "fecha": "2026-11-28", "descripcion": "No debe entrar en período cerrado",
        "lineas": [
            {"cuenta_id": caja["id"], "debe": 5, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 5},
        ],
    }, role="CONTADOR")
    assert st_pb == 423, pb
    st_pc2, pc2 = call("POST", "/api/fin/periodos/2026-11/cerrar", {}, role="CONTADOR", ident="2026-11")
    assert st_pc2 == 409, pc2
    st_pr403, pr403 = call("POST", "/api/fin/periodos/2026-11/reabrir", {"motivo": "Sin permiso"}, role="CONTADOR", ident="2026-11")
    assert st_pr403 == 403, pr403
    st_pr, pr = call("POST", "/api/fin/periodos/2026-11/reabrir", {"motivo": "Reapertura de prueba"}, role="ADMINISTRADOR", ident="2026-11")
    assert st_pr == 200 and pr["reversion"], pr
    st_ab, ab = call("POST", "/api/fin/asientos", {
        "fecha": "2026-11-28", "descripcion": "Asiento válido tras reapertura",
        "lineas": [
            {"cuenta_id": caja["id"], "debe": 25, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 25},
        ],
    }, role="CONTADOR")
    assert st_ab == 201, ab
    st_pc3, pc3 = call("POST", "/api/fin/periodos/2026-11/cerrar", {"motivo": "Segundo cierre"}, role="CONTADOR", ident="2026-11")
    assert st_pc3 == 201 and pc3["asiento_cierre"] and pc3["asiento_cierre"] != primer_cierre, pc3
    assert call("GET", "/api/fin/libro/verificar", role="AUDITOR")[1]["ok"] is True
    st_pl, pl = call("POST", "/api/fin/periodos/2026-11/bloquear", {"motivo": "Cierre definitivo de prueba"}, role="ADMINISTRADOR", ident="2026-11")
    assert st_pl == 200 and pl["estado"] == "BLOQUEADO", pl
    st_pl2, pl2 = call("POST", "/api/fin/periodos/2026-11/reabrir", {"motivo": "No permitido"}, role="ADMINISTRADOR", ident="2026-11")
    assert st_pl2 == 409, pl2

    # 6g. FIN-02: una sola moneda funcional en el libro. No se admite mezclar
    # monedas sin tasa explícita ni cambiar la moneda funcional con asientos vivos.
    st_mix, mix = call("POST", "/api/fin/asientos", {
        "fecha": "2026-12-21", "moneda": "CUP", "descripcion": "Mezcla sin tasa (debe fallar)",
        "lineas": [
            {"cuenta_id": caja["id"], "debe": 10, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 10},
        ],
    }, role="CONTADOR")
    assert st_mix == 400, mix
    st_conv, conv = call("POST", "/api/fin/asientos", {
        "fecha": "2026-12-21", "moneda": "CUP", "tasa_cambio": 320, "descripcion": "Conversión explícita",
        "lineas": [
            {"cuenta_id": caja["id"], "debe": 10, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 10},
        ],
    }, role="CONTADOR")
    assert st_conv == 201, conv
    guardado = server.q("SELECT moneda, tasa_cambio FROM fin_asientos WHERE id=?", (conv["id"],), one=True)
    assert guardado["moneda"] == "CUP" and abs(guardado["tasa_cambio"] - 320) < 1e-9, dict(guardado)
    st_cur, cur = call("PUT", "/api/fin/perfil", {"moneda_funcional": "CUP"}, role="CONTADOR")
    assert st_cur == 409, cur

    # 6h. Conciliación POS ↔ libro ↔ tesorería: una venta POS debe generar su asiento
    # y coincidir en venta, banco y caja sin diferencias.
    estado_row = server.q("SELECT data FROM app_state WHERE id=1", one=True)
    estado = json.loads(estado_row["data"] or "{}") if estado_row else {}
    estado.setdefault("movements", []).append({
        "id": "mov_conc_1", "type": "VENTA", "date": "2026-12-22", "quantity": 1,
        "unitPriceUsd": 120, "importeUsd": 120, "costoUsd": 0,
    })
    estado.setdefault("cuadres", []).append({"id": "cuadre_conc_1", "date": "2026-12-22", "venta": 120, "zelle": 120})
    server.q("UPDATE app_state SET data=? WHERE id=1", (json.dumps(estado, ensure_ascii=False),))
    st_sync, sync = call("POST", "/api/fin/sincronizar-operaciones", {"desde": "2026-12-22", "hasta": "2026-12-22"}, role="CONTADOR")
    assert st_sync == 200 and sync["asientos_creados"] == 1, sync
    st_rec, rec = call("GET", "/api/fin/conciliacion-pos?desde=2026-12-22&hasta=2026-12-22", role="AUDITOR")
    assert st_rec == 200 and len(rec["dias"]) == 1 and rec["cuadra"] is True, rec
    dia_rec = rec["dias"][0]
    assert dia_rec["estado"] == "cuadra" and abs(dia_rec["pos_venta"] - 120) < 0.01, dia_rec
    assert abs(dia_rec["libro_banco"] - 120) < 0.01 and abs(dia_rec["libro_caja"]) < 0.01, dia_rec

    # 6i. Sello del dossier: verificable y sensible a la manipulación del hash.
    st_dos, dos = call("GET", f"/api/fin/estados-completos?{qs}", role="AUDITOR")
    assert st_dos == 200 and dos["sello_ecc"]["token"], dos.get("sello_ecc")
    sello = dos["sello_ecc"]
    st_dv, dv = call("GET", f"/api/fin/dossier/verificar?{urlencode({'t': sello['token'], 'sha256': sello['sha256']})}", role="AUDITOR")
    assert st_dv == 200 and dv["verificado"] is True and dv["datos"]["sha256"] == sello["sha256"], dv
    st_dv2, dv2 = call("GET", f"/api/fin/dossier/verificar?{urlencode({'t': sello['token'], 'sha256': '0' * 64})}", role="AUDITOR")
    assert st_dv2 == 200 and dv2["verificado"] is False, dv2

    # 6j. Documento OpenAPI generado desde las rutas reales (parámetros y roles incluidos).
    st_oa, oa = call("GET", "/api/openapi.json", role="AUDITOR")
    assert st_oa == 200 and oa["openapi"] == "3.0.3", oa
    cierre_oa = oa["paths"].get("/api/fin/periodos/{periodo}/cerrar")
    assert cierre_oa and "post" in cierre_oa and any(p["name"] == "periodo" for p in cierre_oa["post"]["parameters"]), cierre_oa
    assert any(p["name"] == "X-CP" for p in cierre_oa["post"]["parameters"])

    # 7. Importación bancaria: solo roles FINANCE_EDIT; cifrado en reposo; merge idempotente.
    intercambio = {
        "schema": "novagest.transfermovil-import.v1",
        "own_accounts": [{"type": "own_card", "alias": "Cuenta fixture", "account_number": "1234567890123456",
                          "currency": "CUP", "branch": "01", "notification_mobile": "5551111"}],
        "beneficiaries": [{"type": "beneficiary", "display_name": "Proveedor fixture",
                            "account_number": "987654321098", "mobile": "5552222"}],
        "unreadable": 0,
    }
    for role in ("AUDITOR", "SUPERVISOR", "VENDEDOR"):
        denied, _ = call("GET", "/api/fin/bank-references", role=role)
        denied_export, _ = call("GET", "/api/fin/bank-references/export", role=role)
        denied_reveal, _ = call("GET", "/api/fin/bank-references/00000000000000000000000000000000/reveal", role=role, ident="00000000000000000000000000000000")
        denied_create, _ = call("POST", "/api/fin/bank-references", {"kind": "beneficiary", "account_number": "777777777777"}, role=role)
        denied_update, _ = call("PUT", "/api/fin/bank-references/00000000000000000000000000000000", {"kind": "beneficiary", "account_number": "777777777777"}, role=role, ident="00000000000000000000000000000000")
        denied_delete, _ = call("DELETE", "/api/fin/bank-references/00000000000000000000000000000000", role=role, ident="00000000000000000000000000000000")
        denied_delete_all, _ = call("DELETE", "/api/fin/bank-references", role=role)
        assert denied == denied_export == denied_reveal == denied_create == denied_update == denied_delete == denied_delete_all == 403, (role, denied, denied_export, denied_reveal, denied_create, denied_update, denied_delete, denied_delete_all)
    imported_status, imported = call("POST", "/api/fin/bank-references/import", intercambio, role="ECONOMICO")
    assert imported_status == 200 and imported["inserted"] == {"own_card": 1, "beneficiary": 1}, imported
    encrypted_rows = server.q("SELECT payload FROM fin_bank_refs")
    assert len(encrypted_rows) == 2
    assert all(b"1234567890123456" not in bytes(r["payload"]) and b"987654321098" not in bytes(r["payload"]) for r in encrypted_rows)
    repeated_status, repeated = call("POST", "/api/fin/bank-references/import", intercambio, role="CONTADOR")
    assert repeated_status == 200 and sum(repeated["duplicates"].values()) == 2 and sum(repeated["inserted"].values()) == 0
    listed_status, listed = call("GET", "/api/fin/bank-references", role="ECONOMICO")
    assert listed_status == 200 and listed["own_accounts"][0]["masked_account"] == "•••• 3456"
    assert "account_number" not in listed["own_accounts"][0] and "notification_mobile" not in listed["own_accounts"][0]
    assert "account_number" not in listed["beneficiaries"][0] and "mobile" not in listed["beneficiaries"][0]
    safe_list_status, safe_list = call("GET", "/api/fin/bank-references", role="ALMACENERO")
    assert safe_list_status == 200 and "1234567890123456" not in json.dumps(safe_list)
    assert safe_list["own_accounts"][0]["masked_account"] == "•••• 3456"
    assert call("GET", "/api/fin/bank-references/export", role="ALMACENERO")[0] == 403
    ref_id = listed["own_accounts"][0]["id"]
    revealed_status, revealed = call("GET", f"/api/fin/bank-references/{ref_id}/reveal", role="ECONOMICO", ident=ref_id)
    assert revealed_status == 200 and revealed["account_number"] == "1234567890123456"
    reveal_audit = server.q("SELECT details FROM audit WHERE action='fin_banco_revelar' ORDER BY id DESC LIMIT 1", one=True)
    assert reveal_audit and ref_id in reveal_audit["details"] and "1234567890123456" not in reveal_audit["details"]
    exported_status, exported = call("GET", "/api/fin/bank-references/export", role="ECONOMICO")
    assert exported_status == 200 and exported["own_accounts"][0]["account_number"] == "1234567890123456"
    assert exported["beneficiaries"][0]["account_number"] == "987654321098"
    export_audit = server.q("SELECT details FROM audit WHERE action='fin_bancos_exportar' ORDER BY id DESC LIMIT 1", one=True)
    assert export_audit and "1234567890123456" not in export_audit["details"] and "987654321098" not in export_audit["details"]
    bad_payload = {**intercambio, "own_accounts": [{"account_number": "not-an-account"}]}
    bad_status, _ = call("POST", "/api/fin/bank-references/import", bad_payload, role="ECONOMICO")
    assert bad_status == 400 and server.q("SELECT COUNT(*) AS n FROM fin_bank_refs", one=True)["n"] == 2

    # CRUD individual: creación/duplicado/actualización/eliminación, todo cifrado y auditado.
    manual = {"kind": "beneficiary", "display_name": "Alta manual", "account_number": "777777777777", "mobile": "5553333"}
    created_status, created = call("POST", "/api/fin/bank-references", manual, role="ECONOMICO")
    assert created_status == 201 and len(created["id"]) == 32, created
    duplicate_status, _ = call("POST", "/api/fin/bank-references", manual, role="CONTADOR")
    assert duplicate_status == 409
    updated_body = {**manual, "display_name": "Proveedor actualizado", "account_number": "888888888888", "mobile": "5554444"}
    updated_status, updated = call("PUT", f"/api/fin/bank-references/{created['id']}", updated_body, role="ECONOMICO", ident=created["id"])
    assert updated_status == 200 and updated["id"] == created["id"], updated
    updated_reveal_status, updated_reveal = call("GET", f"/api/fin/bank-references/{created['id']}/reveal", role="ECONOMICO", ident=created["id"])
    assert updated_reveal_status == 200 and updated_reveal["account_number"] == "888888888888" and updated_reveal["display_name"] == "Proveedor actualizado"
    update_audit = server.q("SELECT details FROM audit WHERE action='fin_banco_actualizar' ORDER BY id DESC LIMIT 1", one=True)
    assert update_audit and created["id"] in update_audit["details"] and "888888888888" not in update_audit["details"]
    deleted_one_status, deleted_one = call("DELETE", f"/api/fin/bank-references/{created['id']}", role="ECONOMICO", ident=created["id"])
    assert deleted_one_status == 200 and deleted_one["id"] == created["id"]
    assert server.q("SELECT COUNT(*) AS n FROM fin_bank_refs", one=True)["n"] == 2

    # Borrado total es atómico/auditado; la importación posterior vuelve a llenar el fixture.
    deleted_all_status, deleted_all = call("DELETE", "/api/fin/bank-references", role="ECONOMICO")
    assert deleted_all_status == 200 and deleted_all["deleted"] == 2
    assert server.q("SELECT COUNT(*) AS n FROM fin_bank_refs", one=True)["n"] == 0
    delete_all_audit = server.q("SELECT details FROM audit WHERE action='fin_bancos_eliminar_todos' ORDER BY id DESC LIMIT 1", one=True)
    assert delete_all_audit and "registros=2" == delete_all_audit["details"]
    restored_fixture_status, restored_fixture = call("POST", "/api/fin/bank-references/import", intercambio, role="ECONOMICO")
    assert restored_fixture_status == 200 and restored_fixture["inserted"] == {"own_card": 1, "beneficiary": 1}

    # 8. QR autenticado con ECDSA P-256 + verificación pública anti-phishing
    call("PUT", "/api/fin/qr", {
        "titular": "NovaGest MiPYME SURL",
        "banco": "BPA",
        "cuenta": "9204-1234-5678-9012",
        "moneda": "CUP",
        "referencia": "CAJA-01",
    }, role="ADMINISTRADOR")
    st_qr, qr = call("GET", "/api/fin/qr/pago?monto=1500&concepto=Factura104", role="ECONOMICO")
    assert st_qr == 200 and qr["token"] and qr["publicKeyJwk"]["crv"] == "P-256", qr
    for query in ("monto=-1", "monto=0", "monto=NaN", "monto=10.999", "moneda=XYZ"):
        st_invalid, invalid = call("GET", f"/api/fin/qr/pago?{query}", role="ECONOMICO")
        assert st_invalid == 400 and "token" not in invalid, (query, invalid)

    st_vqr, vqr = call("GET", f"/api/fin/qr/verificar?{urlencode({'t': qr['token']})}", role="VENDEDOR")
    assert st_vqr == 200 and vqr["verificado"] is True and vqr["datos"]["monto"] == "1500", vqr

    # Manipular el token QR debe ser rechazado
    partes = qr["token"].split(".")
    bad_tok = f"{partes[0]}.{'A' if partes[1][0] != 'A' else 'B'}{partes[1][1:]}"
    st_bad, vbad = call("GET", f"/api/fin/qr/verificar?{urlencode({'t': bad_tok})}", role="VENDEDOR")
    assert st_bad == 200 and vbad["verificado"] is False, vbad

    # Sin clave privada, el servidor debe fallar cerrado: nunca emitir QR sin firma
    # ni devolver cuenta/datos sensibles como parámetros de una URL.
    financial = server.financiero
    sign_loader = financial.ensure_ecc_signing_keypair
    _, verify_key = sign_loader(server.DATA, prefix="novagest-fin-ecc")
    try:
        financial.ensure_ecc_signing_keypair = lambda *_args, **_kwargs: (None, verify_key)
        financial.registrar(
            server.route, server.q, server.audit, server.now,
            server.ROLES_FIN_READ, server.financial_transaction,
            roles_write=server.ROLES_FIN_WRITE, data_dir=server.DATA,
            encrypt_bank_data=server.cifrar_dato_bancario, decrypt_bank_data=server.descifrar_dato_bancario,
        )
        st_no_signer, no_signer = call("GET", "/api/fin/qr/pago?monto=1500&concepto=Factura104", role="ECONOMICO")
        assert st_no_signer == 503 and "token" not in no_signer and "cuenta" not in no_signer, no_signer
    finally:
        financial.ensure_ecc_signing_keypair = sign_loader
        financial.registrar(
            server.route, server.q, server.audit, server.now,
            server.ROLES_FIN_READ, server.financial_transaction,
            roles_write=server.ROLES_FIN_WRITE, data_dir=server.DATA,
            encrypt_bank_data=server.cifrar_dato_bancario, decrypt_bank_data=server.descifrar_dato_bancario,
        )

    ui_fin = (ROOT / "web" / "js" / "financiero.js").read_text(encoding="utf-8")
    assert "Pasarela Digital (Transfermóvil" not in ui_fin
    assert "registro manual; NovaGest no inicia ni confirma el pago" in ui_fin

    # 8. Respaldo y restauración completa incluyendo `fin_perfil` y columnas NCIF/NIIF
    bak_name = server.make_backup("test-fin", "admin")
    server.q("INSERT INTO users(username,display_name,role,active) VALUES('dual-approver','Second admin','ADMINISTRADOR',1)")
    server.q("INSERT INTO critical_requests(id,kind,target,label,requester,approver,expires) VALUES(?,?,?,?,?,?,?)", ('dual-restore','restore',server.backup_digest(server.read_backup(bak_name)),bak_name,'administrador','dual-approver',server.now()+1800))
    st_rest, rest = call("POST", f"/api/backups/{bak_name}", {"approvalId":"dual-restore"}, role="ADMINISTRADOR", ident=bak_name)
    assert st_rest == 200 and rest["ok"] is True, rest
    restored_refs, restored_data = call("GET", "/api/fin/bank-references", role="ECONOMICO")
    assert restored_refs == 200 and len(restored_data["own_accounts"]) == 1 and len(restored_data["beneficiaries"]) == 1

    print("OK — Suite Dual NCIF Cuba + NIIF/IFRS + QR ECDSA + Transfermóvil cifrado/CRUD/merge/borrado/backup + RBAC")


if __name__ == "__main__":
    main()
