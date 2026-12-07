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
    if route_fn is None and ident:
        parts = base_path.split("/")
        for idx, seg in enumerate(parts):
            if seg == ident:
                cand = "/".join(parts[:idx] + [":id"] + parts[idx + 1:])
                route_fn = server.ROUTES.get((method, cand))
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

    st_trib, trib = call("GET", f"/api/fin/impuestos?{qs}", role="AUDITOR")
    assert st_trib == 200, trib

    st_full, full = call("GET", f"/api/fin/estados-completos?{qs}", role="AUDITOR")
    assert st_full == 200, full

    # 6. Reversión auditable (contrapartida NCIF)
    asientos = server.q("SELECT id FROM fin_asientos ORDER BY id DESC LIMIT 1")
    aid_to_rev = asientos[0]["id"]
    st_rev, rev = call("POST", f"/api/fin/asientos/{aid_to_rev}/reversar", {"motivo": "Ajuste de cierre"}, role="CONTADOR", ident=str(aid_to_rev))
    assert st_rev in (200, 201), rev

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
    assert st_rest == 200 and rest["ok"] is True
    restored_refs, restored_data = call("GET", "/api/fin/bank-references", role="ECONOMICO")
    assert restored_refs == 200 and len(restored_data["own_accounts"]) == 1 and len(restored_data["beneficiaries"]) == 1

    print("OK — Suite Dual NCIF Cuba + NIIF/IFRS + QR ECDSA + Transfermóvil cifrado/CRUD/merge/borrado/backup + RBAC")


if __name__ == "__main__":
    main()
