#!/usr/bin/env python3
"""Pruebas funcionales de autorización y filtrado de estado por rol."""
import copy
import os
import sys
import tempfile

os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="novagest-roles-")
os.environ["NOVAGEST_DEMO_USERS"] = "0"
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "server"))
import novagest_server as server  # noqa: E402


def check(condition, message):
    if not condition:
        raise AssertionError(message)
    print(f"  ok  {message}")


check(len(server.ROLES) == 8 and {"SUPERVISOR", "CONTADOR", "AUDITOR", "VENDEDOR"}.issubset(server.ROLES),
      "el servidor reconoce los ocho perfiles")

estado = {
    "products": [], "services": [], "serviceJobs": [], "movements": [], "cuadres": [], "audit": [], "rates": [], "priceHistory": [],
    "weekly": [], "settings": {}, "warehouses": [], "warehouseEntries": [],
    "customers": [], "credits": [], "fichas": [], "ipvControls": [], "surveys": [],
}
auditor = server.state_for_role(estado, "AUDITOR")
check("products" in auditor and "services" in auditor and "fichas" in auditor and "audit" in auditor,
      "AUDITOR recibe inventario, catálogo de servicios, fichas e información de auditoría")
check("customers" not in auditor and "serviceJobs" not in auditor and "settings" not in auditor and "rates" not in auditor,
      "AUDITOR no recibe clientes, ajustes ni tasas")
check(set(server.readable_state_sections(None, "ADMINISTRADOR")) == set(server.WRITE),
      "un servidor vacío informa al Administrador de todas las secciones para inicializar el estado")
check(set(server.readable_state_sections(None, "AUDITOR")) == {"products", "services", "movements", "cuadres", "audit", "priceHistory", "weekly", "warehouses", "warehouseEntries", "fichas", "ipvControls", "surveys"},
      "antes del seed, la lista de secciones visibles ya respeta READ para AUDITOR")
vendedor = server.state_for_role(estado, "VENDEDOR")
check("customers" in vendedor and "movements" in vendedor and "cuadres" not in vendedor,
      "VENDEDOR recibe ventas y clientes, pero no cuadres")

base = {section: [] for section in server.WRITE}
base["settings"] = {}
venta = {"id": "venta-1", "type": "VENTA", "date": "2026-01-01", "quantity": 1}
con_venta = copy.deepcopy(base)
con_venta["movements"] = [venta]
check(server.validate_change(base, con_venta, "VENDEDOR", set()) is None,
      "VENDEDOR puede registrar una venta nueva")

con_servicio = copy.deepcopy(base)
con_servicio["services"] = [{"id": "srv-1", "name": "Diagnóstico", "status": "DRAFT"}]
check(server.validate_change(base, con_servicio, "ADMINISTRADOR", set()) is None,
      "ADMINISTRADOR puede guardar un catálogo de servicios separado del stock")
check(server.validate_change(base, con_servicio, "VENDEDOR", set())[0] == 403,
      "VENDEDOR no puede agregar servicios por API directa")
check(server.validate_change(base, con_servicio, "ALMACENERO", set()) is None,
      "ALMACENERO conserva el permiso de edición de inventario para servicios")

con_job = copy.deepcopy(base)
con_job["serviceJobs"] = [{"id": "sj-1", "serviceId": "srv-1", "customerId": "cust-1", "hours": 2.5, "status": "PLANNED"}]
check(server.validate_change(base, con_job, "ADMINISTRADOR", set()) is None,
      "ADMINISTRADOR puede guardar trabajos enlazados a clientes")
check(server.validate_change(base, con_job, "VENDEDOR", set())[0] == 403,
      "VENDEDOR no puede modificar el registro de trabajos de servicios")

# Factura comercial vinculada: importes recalculados y documento emitido inmutable en el servidor.
invoice = {"documentType": "COMMERCIAL_INVOICE_NOT_TAX", "number": "COM-20261206-ABCDEF123456",
           "issueDate": "2026-12-06", "dueDate": "2026-12-20", "currency": "USD",
           "description": "Trabajo de soporte", "quantity": 2, "unitPrice": 50, "subtotal": 100,
           "discount": 10, "taxableAmount": 90, "taxRate": 0, "taxAmount": 0, "total": 90,
           "prepaid": 0, "amountDue": 90, "paymentAccountId": None,
           "paymentAccountLabel": "", "notes": "Comercial", "issuedAt": 1796515200000, "issuedBy": "Prueba"}
con_factura = copy.deepcopy(con_job)
con_factura["serviceJobs"][0]["invoice"] = copy.deepcopy(invoice)
check(server.validate_change(con_job, con_factura, "ADMINISTRADOR", set()) is None,
      "ADMINISTRADOR puede emitir una factura comercial con totales consistentes")
factura_fiscal_no_autorizada = copy.deepcopy(con_job)
factura_fiscal_no_autorizada["serviceJobs"][0]["invoice"] = copy.deepcopy(invoice)
factura_fiscal_no_autorizada["serviceJobs"][0]["invoice"].update({"taxRate": 10, "taxAmount": 9, "total": 99, "amountDue": 79})
check(server.validate_change(con_job, factura_fiscal_no_autorizada, "ADMINISTRADOR", set())[0] == 400,
      "el servidor no permite cálculos fiscales nuevos sin jurisdicción confirmada")
anticipo_no_conciliado = copy.deepcopy(con_job)
anticipo_no_conciliado["serviceJobs"][0]["invoice"] = copy.deepcopy(invoice)
anticipo_no_conciliado["serviceJobs"][0]["invoice"].update({"prepaid": 20, "amountDue": 70})
check(server.validate_change(con_job, anticipo_no_conciliado, "ADMINISTRADOR", set())[0] == 400,
      "el servidor exige registrar cualquier anticipo como pago conciliado separado")
cuenta_falsa = copy.deepcopy(con_factura)
cuenta_falsa["serviceJobs"][0]["invoice"]["paymentAccountId"] = "a" * 32
query_real = server.q
server.q = lambda *args, **kwargs: None
try:
    check(server.validate_change(con_job, cuenta_falsa, "ADMINISTRADOR", set())[0] == 400,
          "el servidor exige una cuenta Transfermóvil propia existente")
finally:
    server.q = query_real
mal_factura = copy.deepcopy(con_factura)
mal_factura["serviceJobs"][0]["invoice"]["total"] = 999
check(server.validate_change(con_job, mal_factura, "ADMINISTRADOR", set())[0] == 400,
      "el servidor rechaza una factura inicial con totales manipulados")
edit_factura = copy.deepcopy(con_factura)
edit_factura["serviceJobs"][0]["invoice"]["description"] = "Alterada"
check(server.validate_change(con_factura, edit_factura, "ADMINISTRADOR", set())[0] == 409,
      "el servidor bloquea cambios a una factura comercial ya emitida")
remove_factura = copy.deepcopy(con_job)
check(server.validate_change(con_factura, remove_factura, "ADMINISTRADOR", set())[0] == 409,
      "el servidor bloquea la eliminación de la factura emitida")

# Líneas múltiples y registros de pago/notas: el documento original permanece inmutable.
lineas = copy.deepcopy(con_job)
lineas["serviceJobs"][0]["invoice"] = copy.deepcopy(invoice)
lineas["serviceJobs"][0]["invoice"].update({
    "description": "Diagnóstico · Configuración", "lines": [
        {"description": "Diagnóstico", "quantity": 1, "unitPrice": 50},
        {"description": "Configuración", "quantity": 1, "unitPrice": 50},
    ], "quantity": 1, "unitPrice": 100,
})
check(server.validate_change(con_job, lineas, "ADMINISTRADOR", set()) is None,
      "el servidor acepta factura con varias líneas y subtotal recalculado")
mal_lineas = copy.deepcopy(lineas)
mal_lineas["serviceJobs"][0]["invoice"]["lines"][1]["unitPrice"] = 99
check(server.validate_change(con_job, mal_lineas, "ADMINISTRADOR", set())[0] == 400,
      "el servidor rechaza líneas de factura cuyo subtotal no coincide")
con_pago = copy.deepcopy(con_factura)
con_pago["serviceJobs"][0]["invoicePayments"] = [{"id": "pay-1", "amount": 30, "date": "2026-12-06", "reference": "REC-1", "at": 1796515200000, "by": "Prueba"}]
check(server.validate_change(con_factura, con_pago, "ADMINISTRADOR", set()) is None,
      "el servidor acepta un pago parcial explícito y fechado")
pago_alterado = copy.deepcopy(con_pago)
pago_alterado["serviceJobs"][0]["invoicePayments"][0]["amount"] = 31
check(server.validate_change(con_pago, pago_alterado, "ADMINISTRADOR", set())[0] == 409,
      "el servidor impide editar un pago ya conciliado")
con_nota = copy.deepcopy(con_pago)
con_nota["serviceJobs"][0]["invoiceCredits"] = [{"id": "credit-1", "number": "NC-TEST-20261206", "amount": 10,
    "reason": "Ajuste acordado", "at": 1796515200000, "by": "Prueba"}]
check(server.validate_change(con_pago, con_nota, "ADMINISTRADOR", set()) is None,
      "el servidor acepta nota de crédito con motivo y referencia")
con_anulacion = copy.deepcopy(con_factura)
con_anulacion["serviceJobs"][0]["invoiceCredits"] = [{"id": "void-1", "number": "NC-VOID-20261206", "amount": 90,
    "reason": "Factura emitida por error", "void": True, "at": 1796515200000, "by": "Prueba"}]
check(server.validate_change(con_factura, con_anulacion, "ADMINISTRADOR", set()) is None,
      "el servidor acepta anulación comercial completa como ajuste append-only")
anulacion_con_pago = copy.deepcopy(con_pago)
anulacion_con_pago["serviceJobs"][0]["invoiceCredits"] = copy.deepcopy(con_anulacion["serviceJobs"][0]["invoiceCredits"])
check(server.validate_change(con_pago, anulacion_con_pago, "ADMINISTRADOR", set())[0] == 400,
      "el servidor no permite anular una factura con pagos ya registrados")
nota_alterada = copy.deepcopy(con_nota)
nota_alterada["serviceJobs"][0]["invoiceCredits"].pop()
check(server.validate_change(con_nota, nota_alterada, "ADMINISTRADOR", set())[0] == 409,
      "el servidor impide borrar una nota de crédito del historial")

cancelado = copy.deepcopy(con_job)
cancelado["serviceJobs"][0].update({"status": "CANCELLED", "cancelReason": "Cliente cambió de alcance",
    "cancelledAt": 1796515200000, "cancelledBy": "Prueba", "history": [{"id": "cancel-1", "type": "CANCELLED",
    "reason": "Cliente cambió de alcance", "at": 1796515200000, "by": "Prueba"}]})
check(server.validate_change(con_job, cancelado, "ADMINISTRADOR", set()) is None,
      "el servidor acepta cancelación con motivo e historial auditable")
reabierto = copy.deepcopy(cancelado)
reabierto["serviceJobs"][0]["status"] = "PLANNED"
check(server.validate_change(cancelado, reabierto, "ADMINISTRADOR", set())[0] in {400, 409},
      "el servidor impide reabrir una cancelación sobrescribiendo su historial")
full_account = copy.deepcopy(con_job)
full_account["serviceJobs"][0]["invoice"] = copy.deepcopy(invoice)
full_account["serviceJobs"][0]["invoice"]["accountNumber"] = "1234567890123456"
check(server.validate_change(con_job, full_account, "ADMINISTRADOR", set())[0] == 400,
      "el servidor rechaza números bancarios completos en la factura")

previo = copy.deepcopy(con_venta)
editado = copy.deepcopy(previo)
editado["movements"][0]["quantity"] = 2
check(server.validate_change(previo, editado, "VENDEDOR", set())[0] == 403,
      "VENDEDOR no puede editar ventas existentes")
borrado = copy.deepcopy(base)
check(server.validate_change(previo, borrado, "VENDEDOR", set())[0] == 403,
      "VENDEDOR no puede borrar movimientos existentes")
otro_tipo = copy.deepcopy(base)
otro_tipo["movements"] = [{"id": "salida-1", "type": "SALIDA", "date": "2026-01-01", "quantity": 1}]
check(server.validate_change(base, otro_tipo, "VENDEDOR", set())[0] == 403,
      "VENDEDOR no puede registrar salidas o entradas manuales")

producto = copy.deepcopy(base)
producto["products"] = [{"id": "prod-1", "name": "Prueba"}]
check(server.validate_change(base, producto, "AUDITOR", set())[0] == 403,
      "AUDITOR no puede modificar inventario aunque pueda consultarlo")
check(server.validate_change(base, producto, "SUPERVISOR", set()) is None,
      "SUPERVISOR puede modificar inventario según su perfil")
cuadre = copy.deepcopy(base)
cuadre["cuadres"] = [{"date": "2026-01-01", "venta": 10}]
check(server.validate_change(base, cuadre, "CONTADOR", set()) is None,
      "CONTADOR puede editar cuadres sin permiso para cerrar el día")
weekly = copy.deepcopy(base)
weekly["weekly"] = {"2026-08-31": {"salarioAlmaceneros": 95}}
check(server.validate_change(base, weekly, "AUDITOR", set())[0] == 403,
      "AUDITOR puede consultar el informe semanal, pero no guardar sus gastos")
check(server.validate_change(base, weekly, "ECONOMICO", set()) is None,
      "ECONOMICO puede editar los gastos semanales con WEEKLY_EDIT")

print("OK — autorización funcional de roles")
