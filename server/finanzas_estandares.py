#!/usr/bin/env python3
"""
Normativa Económica, Contable y Tributaria Dual de NovaGest:
  - Estándar Nacional de Cuba: NCIF (Ministerio de Finanzas y Precios),
    Ley 113 del Sistema Tributario (ONAT) para MIPYME / TCP / CNA / Estatal,
    y Resoluciones de Bancarización del Banco Central de Cuba (BCC).
  - Estándar Internacional: NIIF / IFRS (NIC 1 Situación Financiera y Resultados,
    NIC 2 Inventarios, NIC 7 Flujos de Efectivo directo/indirecto, NIIF 15 Ingresos).
"""
from __future__ import annotations

import datetime as _dt
from decimal import Decimal, ROUND_HALF_UP
from typing import Any


def money(val: Any) -> float:
    """Redondeo contable exacto a 2 decimales (ROUND_HALF_UP) sin deriva binaria IEEE-754."""
    try:
        d = Decimal(str(val or 0))
    except Exception:
        d = Decimal("0")
    return float(d.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


PERFIL_DEFECTO: dict[str, Any] = {
    "marco": "DUAL",  # "CUBA_NCIF" | "NIIF_GLOBAL" | "DUAL"
    "tipo_entidad": "MIPYME_PRIVADA",  # MIPYME_PRIVADA | TCP | CNA | EMPRESA_ESTATAL | SOCIEDAD_MERCANTIL | AUTONOMO_PROFESIONAL
    "pais": "CU",
    "moneda_funcional": "USD",
    "moneda_nacional": "CUP",
    "tasa_oficial": 120.0,
    "tasa_operativa": 320.0,
    "impuesto_ventas_pct": 10.0,       # ONAT Cuba: 10 % ventas minoristas / servicios
    "fuerza_trabajo_pct": 5.0,         # ONAT Cuba: 5 % utilización fuerza de trabajo
    "seguridad_social_pct": 14.0,      # Contribución Especial / Régimen Seguridad Social (12.5 % + 1.5 %)
    "aporte_territorial_pct": 1.0,     # Contribución Territorial para el Desarrollo Local (1 %)
    "utilidades_pct": 35.0,            # Impuesto sobre Utilidades (MIPYME Cuba 35 % / configurable ISR/IS)
    "iva_pct": 16.0,                   # IVA estándar modo internacional NIIF
    "reserva_legal_pct": 5.0,          # Reserva legal societaria / patrimonial
    "bancarizacion_umbral_cup": 5000.0,
}

TIPOS_ENTIDAD_INFO: dict[str, dict[str, str]] = {
    "MIPYME_PRIVADA": {
        "etiqueta": "MIPYME Privada (S.R.L. · Cuba)",
        "marco_sugerido": "CUBA_NCIF",
        "regimen": "NCIF PYME + Ley 113 ONAT (Ventas 10 %, Utilidades 35 %, Fuerza Trabajo 5 %, Seg. Social 14 %, Territorial 1 %)",
    },
    "TCP": {
        "etiqueta": "Trabajador por Cuenta Propia (TCP · Cuba)",
        "marco_sugerido": "CUBA_NCIF",
        "regimen": "NCIF Simplificada + régimen TCP ONAT pendiente de parametrizar por modalidad, actividad y período vigente",
    },
    "CNA": {
        "etiqueta": "Cooperativa No Agropecuaria (CNA · Cuba)",
        "marco_sugerido": "CUBA_NCIF",
        "regimen": "NCIF Cooperativas + ONAT Utilidades y Fondos Cooperativos",
    },
    "EMPRESA_ESTATAL": {
        "etiqueta": "Empresa Estatal Socialista / MIPYME Estatal (Cuba)",
        "marco_sugerido": "CUBA_NCIF",
        "regimen": "NCIF Completa MFP + Rendimiento de la Inversión Estatal + 5 Elementos del Gasto",
    },
    "SOCIEDAD_MERCANTIL": {
        "etiqueta": "Sociedad Mercantil Internacional (S.A. / S.L. / LLC)",
        "marco_sugerido": "NIIF_GLOBAL",
        "regimen": "NIIF para las PYMES / IFRS Full (NIC 1, NIC 2, NIC 7, NIIF 15) + IVA e Impuesto Sociedades",
    },
    "AUTONOMO_PROFESIONAL": {
        "etiqueta": "Profesional Independiente / Autónomo Internacional",
        "marco_sugerido": "NIIF_GLOBAL",
        "regimen": "Contabilidad devengo/flujo NIIF Simplificada + IVA + Retención ISR/IRPF",
    },
}

# Catálogo ampliado compatible con NCIF Cuba (MFP) y NIIF/IFRS Internacional.
# Conserva todos los códigos base (110101, 110102, 110301, 110401, 210101, 410101...)
# y añade cuentas específicas de Bancarización, Tributos ONAT/IVA, Depreciación Acumulada y Reservas.
CUENTAS_ESTANDAR_DUAL = [
    # (codigo, nombre, naturaleza, saldo_normal, padre, corriente, tipo_costo, elemento_ncif, flujo_categoria)
    ("110101", "Efectivo en Caja Central", "ACTIVO", "DEUDOR", "1101", 1, None, None, "EFECTIVO_CAJA"),
    ("110102", "Efectivo en Banco y Pasarelas Digitales (Bancarizado)", "ACTIVO", "DEUDOR", "1101", 1, None, None, "EFECTIVO_BANCO"),
    ("110103", "Cuenta Bancaria Fiscal / Divisas (MLC · USD · EUR)", "ACTIVO", "DEUDOR", "1101", 1, None, None, "EFECTIVO_BANCO"),
    ("110301", "Cuentas y Efectos por Cobrar a Clientes", "ACTIVO", "DEUDOR", "1103", 1, None, None, "OPERACION"),
    ("110401", "Inventarios de Mercancías para la Venta", "ACTIVO", "DEUDOR", "1104", 1, None, None, "OPERACION"),
    ("110402", "Materias Primas, Materiales e Insumos", "ACTIVO", "DEUDOR", "1104", 1, None, None, "OPERACION"),
    ("110501", "Pagos Anticipados e Impuestos Acreditables (IVA Crédito)", "ACTIVO", "DEUDOR", "1105", 1, None, None, "OPERACION"),
    ("120101", "Propiedad, Planta y Equipo (Activos Fijos Tangibles)", "ACTIVO", "DEUDOR", "1201", 0, None, None, "INVERSION"),
    ("120102", "Activos Intangibles y Licencias de Software", "ACTIVO", "DEUDOR", "1201", 0, None, None, "INVERSION"),
    ("120199", "Depreciación Acumulada de Activos Fijos (Contra-Activo)", "ACTIVO", "ACREEDOR", "1201", 0, None, None, "INVERSION"),
    ("210101", "Cuentas por Pagar a Proveedores y Suministradores", "PASIVO", "ACREEDOR", "2101", 1, None, None, "OPERACION"),
    ("210201", "Obligaciones con el Presupuesto del Estado / ONAT / IVA por Pagar", "PASIVO", "ACREEDOR", "2102", 1, None, None, "OPERACION"),
    ("210202", "Nóminas, Retenciones y Seguridad Social por Pagar", "PASIVO", "ACREEDOR", "2102", 1, None, None, "OPERACION"),
    ("210301", "Cobros Anticipados de Clientes", "PASIVO", "ACREEDOR", "2103", 1, None, None, "OPERACION"),
    ("220101", "Préstamos y Financiamientos Bancarios a Largo Plazo", "PASIVO", "ACREEDOR", "2201", 0, None, None, "FINANCIACION"),
    ("310101", "Capital Social / Patrimonio Aportado", "PATRIMONIO", "ACREEDOR", "3101", 0, None, None, "FINANCIACION"),
    ("310201", "Reserva Legal y Estatutaria", "PATRIMONIO", "ACREEDOR", "3102", 0, None, None, "FINANCIACION"),
    ("310301", "Utilidades Retenidas / Resultados Acumulados", "PATRIMONIO", "ACREEDOR", "3103", 0, None, None, "FINANCIACION"),
    ("310401", "Extracciones de Socios / Dividendos Decretados", "PATRIMONIO", "DEUDOR", "3104", 0, None, None, "FINANCIACION"),
    ("410101", "Ingresos por Ventas de Mercancías (NIIF 15 / NCIF)", "INGRESO", "ACREEDOR", "4101", 1, None, None, "OPERACION"),
    ("410102", "Ingresos por Prestación de Servicios", "INGRESO", "ACREEDOR", "4101", 1, None, None, "OPERACION"),
    ("420101", "Otros Ingresos Financieros y Diferencias Cambiarias Favorables", "INGRESO", "ACREEDOR", "4201", 1, None, None, "OPERACION"),
    ("510101", "Costo de Ventas de Mercancías (NIC 2 / NCIF)", "COSTO", "DEUDOR", "5101", 1, "VARIABLE", "MATERIAS_PRIMAS", "OPERACION"),
    ("510102", "Consumo de Materias Primas y Materiales Directos", "COSTO", "DEUDOR", "5101", 1, "VARIABLE", "MATERIAS_PRIMAS", "OPERACION"),
    ("520101", "Gastos de Salarios, Nómina y Fuerza de Trabajo", "GASTO", "DEUDOR", "5201", 1, "FIJO", "SALARIOS", "OPERACION"),
    ("520102", "Arrendamiento de Locales e Infraestructura", "GASTO", "DEUDOR", "5201", 1, "FIJO", "OTROS_MONETARIOS", "OPERACION"),
    ("520103", "Electricidad, Agua, Combustibles y Telecomunicaciones", "GASTO", "DEUDOR", "5201", 1, "FIJO", "COMBUSTIBLE_ENERGIA", "OPERACION"),
    ("520104", "Comisiones de Ventas, Transporte y Distribución", "GASTO", "DEUDOR", "5201", 1, "VARIABLE", "OTROS_MONETARIOS", "OPERACION"),
    ("520105", "Depreciación y Amortización del Período", "GASTO", "DEUDOR", "5201", 1, "FIJO", "DEPRECIACION", "NO_EFECTIVO"),
    ("520106", "Publicidad, Marketing y Gestión Comercial", "GASTO", "DEUDOR", "5201", 1, "VARIABLE", "OTROS_MONETARIOS", "OPERACION"),
    ("520107", "Tributos Operativos (Ventas, Fuerza de Trabajo, Seg. Social, Territorial)", "GASTO", "DEUDOR", "5201", 1, "VARIABLE", "OTROS_MONETARIOS", "OPERACION"),
    ("530101", "Gastos Financieros, Comisiones Bancarias y Diferencial Cambiario", "GASTO", "DEUDOR", "5301", 1, "VARIABLE", "OTROS_MONETARIOS", "OPERACION"),
]

# Plantillas inteligentes («Smart Cards») para registrar operaciones reales sin tocar Excel ni códigos contables.
PLANTILLAS_OPERACION: list[dict[str, Any]] = [
    {
        "id": "venta_contado",
        "icono": "⚡",
        "titulo": "Venta cobrada al instante",
        "subtitulo": "Registra ingreso comercial en Caja o Pasarela Bancaria (Transfermóvil/Zelle/POS)",
        "categoria": "INGRESOS",
        "canal_defecto": "banco",
        "debe_caja": "110101",
        "debe_banco": "110102",
        "debe_credito": "110301",
        "haber": "410101",
    },
    {
        "id": "servicio_prestado",
        "icono": "🛠️",
        "titulo": "Cobro por servicio técnico / profesional",
        "subtitulo": "Reconoce ingresos por servicios (NIIF 15 / NCIF) en banco, caja o a crédito",
        "categoria": "INGRESOS",
        "canal_defecto": "banco",
        "debe_caja": "110101",
        "debe_banco": "110102",
        "debe_credito": "110301",
        "haber": "410102",
    },
    {
        "id": "cobro_cliente",
        "icono": "🤝",
        "titulo": "Cobro de cuenta por cobrar a cliente",
        "subtitulo": "Liquida saldo pendiente de clientes hacia Banco o Caja",
        "categoria": "TESORERIA",
        "canal_defecto": "banco",
        "debe_caja": "110101",
        "debe_banco": "110102",
        "debe_credito": "110102",
        "haber": "110301",
    },
    {
        "id": "compra_inventario",
        "icono": "📦",
        "titulo": "Compra de inventario / mercancías",
        "subtitulo": "Incrementa existencias comerciales pagando por banco, efectivo o crédito proveedor",
        "categoria": "INVENTARIO",
        "canal_defecto": "banco",
        "debe": "110401",
        "haber_caja": "110101",
        "haber_banco": "110102",
        "haber_credito": "210101",
    },
    {
        "id": "pago_nomina",
        "icono": "👥",
        "titulo": "Pago de salarios y nómina",
        "subtitulo": "Registra gasto de fuerza de trabajo (Elemento 3 NCIF / Gasto Operativo NIIF)",
        "categoria": "GASTOS",
        "canal_defecto": "banco",
        "debe": "520101",
        "haber_caja": "110101",
        "haber_banco": "110102",
        "haber_credito": "210202",
    },
    {
        "id": "energia_telecom",
        "icono": "🔌",
        "titulo": "Electricidad, combustible, agua o internet",
        "subtitulo": "Elemento Combustibles y Energía NCIF / Servicios básicos operativos",
        "categoria": "GASTOS",
        "canal_defecto": "banco",
        "debe": "520103",
        "haber_caja": "110101",
        "haber_banco": "110102",
        "haber_credito": "210101",
    },
    {
        "id": "alquiler_local",
        "icono": "🏢",
        "titulo": "Arrendamiento / renta de local",
        "subtitulo": "Gasto fijo de infraestructura comercial o almacén",
        "categoria": "GASTOS",
        "canal_defecto": "banco",
        "debe": "520102",
        "haber_caja": "110101",
        "haber_banco": "110102",
        "haber_credito": "210101",
    },
    {
        "id": "pago_impuestos",
        "icono": "🏛️",
        "titulo": "Pago o devengo de tributos (ONAT / IVA)",
        "subtitulo": "Registra liquidación fiscal bancaria o provisión de obligaciones tributarias",
        "categoria": "FISCAL",
        "canal_defecto": "banco",
        "debe": "520107",
        "haber_caja": "110101",
        "haber_banco": "110102",
        "haber_credito": "210201",
    },
    {
        "id": "compra_activo_fijo",
        "icono": "🏗️",
        "titulo": "Inversión en Activo Fijo / Equipamiento (CAPEX)",
        "subtitulo": "Alta de Propiedad, Planta y Equipo (impacta Flujo de Inversión NIC 7)",
        "categoria": "INVERSION",
        "canal_defecto": "banco",
        "debe": "120101",
        "haber_caja": "110101",
        "haber_banco": "110102",
        "haber_credito": "210101",
    },
    {
        "id": "aporte_capital",
        "icono": "💎",
        "titulo": "Aporte de capital / inversión de socios",
        "subtitulo": "Incrementa liquidez y Patrimonio Neto (Flujo de Financiación)",
        "categoria": "PATRIMONIO",
        "canal_defecto": "banco",
        "debe_caja": "110101",
        "debe_banco": "110102",
        "debe_credito": "110103",
        "haber": "310101",
    },
    {
        "id": "deposito_bancarizacion",
        "icono": "🏦",
        "titulo": "Depósito de Caja a Banco (Bancarización BCC)",
        "subtitulo": "Traslada efectivo físico a cuenta bancaria fiscal mejorando el índice de bancarización",
        "categoria": "TESORERIA",
        "canal_defecto": "banco",
        "debe": "110102",
        "haber_caja": "110101",
        "haber_banco": "110101",
        "haber_credito": "110101",
    },
    {
        "id": "depreciacion_mensual",
        "icono": "📉",
        "titulo": "Depreciación mensual de activos fijos",
        "subtitulo": "Partida no monetaria (separa EBITDA de EBIT en Estado de Resultados)",
        "categoria": "AJUSTES",
        "canal_defecto": "credito",
        "debe": "520105",
        "haber_caja": "120199",
        "haber_banco": "120199",
        "haber_credito": "120199",
    },
]


def clasificar_elemento_ncif(codigo: str, nombre: str, naturaleza: str, elem_db: str | None = None) -> str:
    """Clasifica un costo/gasto en uno de los 5 Elementos del Gasto oficiales de las NCIF de Cuba."""
    if elem_db:
        return elem_db
    nom = (nombre or "").upper()
    cod = str(codigo or "")
    if naturaleza == "COSTO" or "MATERIA" in nom or "COSTO DE VENTA" in nom or cod.startswith("5101"):
        return "MATERIAS_PRIMAS"
    if "SALARIO" in nom or "NOMINA" in nom or "NÓMINA" in nom or "FUERZA DE TRABAJO" in nom or cod == "520101":
        return "SALARIOS"
    if "ELECTRIC" in nom or "COMBUSTIBLE" in nom or "ENERG" in nom or "AGUA" in nom or cod == "520103":
        return "COMBUSTIBLE_ENERGIA"
    if "DEPRECIA" in nom or "AMORTIZA" in nom or cod == "520105":
        return "DEPRECIACION"
    return "OTROS_MONETARIOS"


def regla_tributaria_vigente(
    perfil: dict[str, Any], tipo_entidad: str, hoy: str | None = None,
) -> dict[str, Any] | None:
    """Devuelve los parámetros de una regla tributaria validada y vigente.

    La regla debe existir en `perfil["reglas_tributarias"][tipo]`, tener estado
    `VALIDADO`, una referencia legal explícita y una vigencia que cubra la fecha
    de cálculo. Si falta cualquiera de esos datos se devuelve `None`: el sistema
    no inventa tasas ni modelos.
    """
    reglas = perfil.get("reglas_tributarias")
    if not isinstance(reglas, dict):
        return None
    regla = reglas.get(str(tipo_entidad or "").upper())
    if not isinstance(regla, dict) or str(regla.get("estado") or "").upper() != "VALIDADO":
        return None
    if not str(regla.get("referencia_legal") or "").strip():
        return None
    actual = hoy or _dt.date.today().isoformat()
    desde = str(regla.get("vigente_desde") or "")
    hasta = str(regla.get("vigente_hasta") or "")
    if desde and actual < desde:
        return None
    if hasta and actual > hasta:
        return None
    params = regla.get("parametros")
    return params if isinstance(params, dict) and params else None


def calcular_liquidacion_tributaria(
    perfil: dict[str, Any],
    ingresos_operativos: float,
    gastos_salarios: float,
    utilidad_antes_impuestos: float,
    compras_gravables: float = 0.0,
) -> dict[str, Any]:
    """Calcula obligaciones fiscales estimadas según el marco activo (Cuba ONAT Ley 113 vs Internacional IVA/ISR)."""
    marco = str(perfil.get("marco") or "DUAL").upper()
    tipo = str(perfil.get("tipo_entidad") or "MIPYME_PRIVADA").upper()
    tasa_op = float(perfil.get("tasa_operativa") or 1.0) or 1.0

    # 1. Cálculo Nacional Cuba (Ley 113 ONAT)
    regla = regla_tributaria_vigente(perfil, tipo)
    pct_ventas = float(perfil.get("impuesto_ventas_pct", 10.0))
    pct_ft = float(perfil.get("fuerza_trabajo_pct", 5.0))
    pct_ss = float(perfil.get("seguridad_social_pct", 14.0))
    pct_terr = float(perfil.get("aporte_territorial_pct", 1.0))
    pct_util = float(perfil.get("utilidades_pct", 35.0))
    pct_util_cuba = pct_util
    if regla:
        pct_ventas = float(regla.get("impuesto_ventas_pct", pct_ventas))
        pct_ft = float(regla.get("fuerza_trabajo_pct", pct_ft))
        pct_ss = float(regla.get("seguridad_social_pct", pct_ss))
        pct_terr = float(regla.get("aporte_territorial_pct", pct_terr))
        pct_util_cuba = float(regla.get("utilidades_pct", pct_util_cuba))

    imp_ventas = money(max(0.0, ingresos_operativos) * (pct_ventas / 100.0))
    imp_ft = money(max(0.0, gastos_salarios) * (pct_ft / 100.0))
    contrib_ss = money(max(0.0, gastos_salarios) * (pct_ss / 100.0))
    contrib_terr = money(max(0.0, ingresos_operativos) * (pct_terr / 100.0))
    tributos_operativos_onat = money(imp_ventas + imp_ft + contrib_ss + contrib_terr)

    base_imponible_cuba = money(max(0.0, utilidad_antes_impuestos))
    # El régimen TCP no puede aproximarse con una tasa plana: la declaración depende
    # del régimen/actividad, bases, gastos deducibles, período y modelo vigente. Si
    # no hay una regla validada explícitamente, se devuelve null (sin base), nunca 0.
    tcp_pendiente = tipo == "TCP" and regla is None
    imp_utilidades_cuba = None if tcp_pendiente else money(base_imponible_cuba * (pct_util_cuba / 100.0))

    total_onat_usd = None if tcp_pendiente else money(tributos_operativos_onat + imp_utilidades_cuba)
    total_onat_cup = None if total_onat_usd is None else money(total_onat_usd * tasa_op)

    # 2. Cálculo Internacional (NIIF / IVA + Impuesto Sociedades)
    pct_iva = float(perfil.get("iva_pct", 16.0))
    pct_is = float(regla.get("impuesto_sociedades_pct", pct_util)) if regla else pct_util
    iva_debito = money(max(0.0, ingresos_operativos) * (pct_iva / 100.0))
    iva_credito = money(max(0.0, compras_gravables) * (pct_iva / 100.0))
    iva_neto = money(max(0.0, iva_debito - iva_credito))
    imp_renta_intl = money(max(0.0, utilidad_antes_impuestos) * (pct_is / 100.0))
    total_intl = money(iva_neto + imp_renta_intl)
    estado_cuba = "VALIDADO" if regla else ("PENDIENTE_VALIDACION" if tipo == "TCP" else "ESTIMACION")

    conceptos_cuba = ([{
        "codigo": "PENDIENTE",
        "concepto": "Régimen TCP: modelo, base y tributos por validar",
        "periodicidad": "Sin cálculo hasta configurar actividad, modalidad y período vigentes",
        "monto": None,
        "monto_cup": None,
    }] if tcp_pendiente else [
        {"codigo": "ONAT-0114022", "concepto": f"Impuesto sobre las Ventas / Servicios ({pct_ventas:.1f} %)", "periodicidad": "Mensual (antes del día 20)", "monto": imp_ventas, "monto_cup": money(imp_ventas * tasa_op)},
        {"codigo": "ONAT-0201022", "concepto": f"Contribución Territorial Desarrollo Local ({pct_terr:.1f} %)", "periodicidad": "Mensual (antes del día 20)", "monto": contrib_terr, "monto_cup": money(contrib_terr * tasa_op)},
        {"codigo": "ONAT-0610322", "concepto": "Impuesto por Utilización de Fuerza de Trabajo", "periodicidad": "Revisar régimen y período", "monto": imp_ft, "monto_cup": money(imp_ft * tasa_op)},
        {"codigo": "ONAT-0820132", "concepto": f"Contribución a la Seguridad Social ({pct_ss:.1f} %)", "periodicidad": "Mensual", "monto": contrib_ss, "monto_cup": money(contrib_ss * tasa_op)},
        {"codigo": "ONAT-0111022", "concepto": f"Provisión Impuesto s/ Utilidades o Ingresos ({pct_util:.1f} %)", "periodicidad": "Pago a cuenta trimestral / DJ Anual", "monto": imp_utilidades_cuba, "monto_cup": money(imp_utilidades_cuba * tasa_op)},
    ])

    conceptos_intl = [
        {"codigo": "VAT-OUT", "concepto": f"IVA Trasladado / Débito Fiscal ({pct_iva:.1f} %)", "periodicidad": "Mensual", "monto": iva_debito},
        {"codigo": "VAT-IN", "concepto": f"IVA Acreditable / Crédito Fiscal (−{pct_iva:.1f} %)", "periodicidad": "Mensual", "monto": -iva_credito},
        {"codigo": "VAT-NET", "concepto": "IVA Neto a Liquidar", "periodicidad": "Mensual", "monto": iva_neto},
        {"codigo": "CIT-ISR", "concepto": f"Provisión Impuesto sobre Sociedades / ISR ({pct_is:.1f} %)", "periodicidad": "Trimestral / Anual", "monto": imp_renta_intl},
    ]

    principal = "CUBA_NCIF" if marco in ("CUBA_NCIF", "DUAL") else "NIIF_GLOBAL"
    impuesto_utilidades_activo = imp_utilidades_cuba if principal == "CUBA_NCIF" else imp_renta_intl

    return {
        "marco_activo": marco,
        "tipo_entidad": tipo,
        "impuesto_utilidades_estimado": impuesto_utilidades_activo,
        "tasa_efectiva_pct": None if total_onat_usd is None else (money((total_onat_usd / ingresos_operativos) * 100.0) if ingresos_operativos > 0 else 0.0),
        "cuba_onat": {
            "estado_modelo": estado_cuba,
            "conceptos": conceptos_cuba,
            "tributos_operativos": None if tcp_pendiente else tributos_operativos_onat,
            "impuesto_utilidades": imp_utilidades_cuba,
            "total_usd": total_onat_usd,
            "total_cup": total_onat_cup,
            "tasa_conversion_cup": tasa_op,
        },
        "internacional_niif": {
            "conceptos": conceptos_intl,
            "iva_neto": iva_neto,
            "impuesto_sociedades": imp_renta_intl,
            "total": total_intl,
        },
    }


def interpretar_comando_contable(texto: str) -> dict[str, Any] | None:
    """Interpreta lenguaje expresivo rápido sin hojas de cálculo:
       Ejemplos:
         'venta banco 1500 Kit solar residencial'
         'nomina caja 850 Pago quincena'
         'electricidad banco 180 Factura mes'
         'compra credito 1200 Lote inversores'
         'aporte banco 5000 Capital inicial'
    """
    import re
    raw = (texto or "").strip()
    if not raw:
        return None
    low = raw.lower()
    m_num = re.search(r"(?<![a-zA-Z0-9])(\d+(?:[.,]\d+)?)", raw)
    if not m_num:
        return None
    monto = money(m_num.group(1).replace(",", "."))
    if monto <= 0:
        return None

    canal = "banco"
    if any(w in low for w in ("caja", "efectivo", "cash")):
        canal = "caja"
    elif any(w in low for w in ("credito", "crédito", "por pagar", "por cobrar", "pendiente", "fiado")):
        canal = "credito"

    mapa = [
        (("deposito", "depósito", "bancariza"), "deposito_bancarizacion"),
        (("cobro cliente", "abono cliente", "liquidacion cliente"), "cobro_cliente"),
        (("servicio", "instalacion", "instalación", "mantenimiento", "consultoria"), "servicio_prestado"),
        (("venta", "ingreso", "factura", "cobro"), "venta_contado"),
        (("compra", "inventario", "mercancia", "mercancía", "insumo", "proveedor"), "compra_inventario"),
        (("nomina", "nómina", "salario", "sueldo", "estibador"), "pago_nomina"),
        (("electric", "corriente", "luz", "agua", "internet", "etecsa", "combustible", "diesel"), "energia_telecom"),
        (("alquiler", "renta", "arrendamiento", "local"), "alquiler_local"),
        (("impuesto", "onat", "iva", "tributo", "fisco"), "pago_impuestos"),
        (("activo fijo", "equipo", "maquinaria", "vehiculo", "mobiliario", "capex"), "compra_activo_fijo"),
        (("aporte", "capital", "socio", "inversion socio"), "aporte_capital"),
        (("deprecia", "amortiza"), "depreciacion_mensual"),
    ]
    plantilla_id = "venta_contado"
    for palabras, pid in mapa:
        if any(p in low for p in palabras):
            plantilla_id = pid
            break

    # Limpia la descripción eliminando el monto si queda redundante, pero conservando contexto legible
    desc = re.sub(r"\s+", " ", raw).strip()
    return {
        "plantilla_id": plantilla_id,
        "canal": canal,
        "monto": monto,
        "descripcion": desc[:240],
    }
