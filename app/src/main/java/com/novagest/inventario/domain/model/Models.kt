package com.novagest.inventario.domain.model

/**
 * Modelos de dominio de NovaGest v1.1.0.
 * Inventario multialmacén, punto de venta, cuadre diario y Cockpit Financiero Dual NCIF/NIIF.
 */
enum class Role(val label: String, val rank: Int, val description: String) {
    ADMINISTRADOR("Administrador", 8, "Administración completa, usuarios/licencias y acciones críticas."),
    JEFE("Jefe", 7, "Supervisión y gestión de usuarios; sin acciones reservadas al Administrador."),
    SUPERVISOR("Supervisor", 6, "Operación, cierres, finanzas y auditoría; no administra usuarios ni ajustes."),
    ECONOMICO("Económico", 5, "Cuadres y cierres, tasas, informes, clientes, auditoría y fichas IPV."),
    CONTADOR("Contador", 4, "Informes y finanzas, tasas y cuadre editable; no registra ventas ni cierra días."),
    AUDITOR("Auditor", 3, "Consulta de inventario, informes, auditoría e IPV; sin edición de operaciones."),
    ALMACENERO("Almacenero", 2, "Catálogo, existencias, almacenes, movimientos y clientes."),
    VENDEDOR("Vendedor", 1, "Ventas, consulta de stock, clientes/fiados e impresión de comprobantes.");

    companion object {
        fun from(raw: String): Role =
            entries.firstOrNull { it.name.equals(raw.trim(), true) || it.label.equals(raw.trim(), true) }
                ?: AUDITOR
    }
}

enum class MovementType(val label: String) {
    VENTA("VENTA"),
    SALIDA("SALIDA"),
    ENTRADA("ENTRADA");

    companion object {
        fun from(raw: String): MovementType {
            val n = raw.trim().uppercase()
            return entries.firstOrNull { it.name == n }
                ?: when (n) {
                    "VENTA", "VENTAS" -> VENTA
                    "SALIDA", "SALIDAS" -> SALIDA
                    "ENTRADA", "ENTRADAS" -> ENTRADA
                    else -> error("Movimiento desconocido: $raw")
                }
        }
    }
}

/** Columna G del cuadre diario: TIENDA | GESTOR | MOV */
enum class SaleCenter(val label: String) {
    TIENDA("TIENDA"),
    GESTOR("GESTOR"),
    MOV("MOV");

    companion object {
        fun from(raw: String): SaleCenter {
            val n = raw.trim().uppercase()
            return entries.firstOrNull { it.name == n } ?: MOV
        }
    }
}

/**
 * Permisos de NovaGest. **Mismo vocabulario y mismo reparto que `web/js/calc.js`**:
 * `tools/test_permisos.mjs` compara esta lista con la de la Web y con `WRITE`/
 * `roles=` del servidor para que los tres no se descuadren.
 *
 * Hay tres niveles: ADMINISTRADOR y JEFE tienen todo; [PERMS_SOLO_ADMINISTRADOR]
 * es lo que el servidor limita a un solo rol (JEFE no lo tiene); el resto se
 * declara rol por rol en [RolePermissions.of].
 */
enum class Permission {
    INVENTORY_VIEW, INVENTORY_EDIT, INVENTORY_DELETE, INVENTORY_PURGE,
    MOVEMENT_VIEW, MOVEMENT_CREATE, MOVEMENT_NON_SALE_CREATE, MOVEMENT_EDIT, MOVEMENT_DELETE, MOVEMENT_PURGE,
    CUADRE_VIEW, CUADRE_EDIT, DAY_CLOSE, DAY_REOPEN,
    REPORTS_VIEW, REPORTS_EXPORT, REPORTS_FINANCIAL, FINANCE_EDIT,
    USERS_VIEW, USERS_EDIT,
    CUSTOMER_VIEW, CUSTOMER_EDIT,
    AUDIT_VIEW, AUDIT_ANCHOR_CREATE, AUDIT_ANCHOR_DELETE, SECURITY_LOG_VIEW, PRINTS_VIEW, HEALTH_VIEW,
    SEED_BASE,
    BACKUP_MANAGE, BACKUP_RESTORE,
    SETTINGS_EDIT,
    LICENSE_MANAGE, LICENSE_DELETE,
    EXCHANGE_EDIT,
    IPV_VIEW, IPV_EDIT,
    INTEGRITY_VIEW,
    WAREHOUSE_VIEW, WAREHOUSE_EDIT, WAREHOUSE_CLEAR, VALUES_IMPORT,
    HISTORY_VIEW, TRASH_VIEW,
    WEEKLY_VIEW, WEEKLY_EDIT
}

/** Lo mismo que `PERMS_SOLO_ADMINISTRADOR` de `web/js/calc.js`. */
val PERMS_SOLO_ADMINISTRADOR = setOf(
    Permission.BACKUP_RESTORE, Permission.LICENSE_DELETE,
    Permission.DAY_REOPEN, Permission.WAREHOUSE_CLEAR
)

/**
 * Reparto de permisos por rol. **Idéntico a `PERMS` de `web/js/calc.js`** para los
 * permisos que declara [Permission]; `tools/test_permisos.mjs` lo comprueba.
 */
object RolePermissions {
    private val all = Permission.entries.toSet()

    fun of(role: Role): Set<Permission> = when (role) {
        Role.ADMINISTRADOR -> all
        // JEFE: todo salvo lo que el servidor limita a un solo rol.
        Role.JEFE -> all - PERMS_SOLO_ADMINISTRADOR
        Role.SUPERVISOR -> setOf(
            Permission.INVENTORY_VIEW, Permission.INVENTORY_EDIT, Permission.INVENTORY_DELETE,
            Permission.MOVEMENT_VIEW, Permission.MOVEMENT_CREATE, Permission.MOVEMENT_NON_SALE_CREATE, Permission.MOVEMENT_EDIT, Permission.MOVEMENT_DELETE,
            Permission.CUADRE_VIEW, Permission.CUADRE_EDIT, Permission.DAY_CLOSE,
            Permission.REPORTS_VIEW, Permission.REPORTS_EXPORT, Permission.REPORTS_FINANCIAL, Permission.EXCHANGE_EDIT,
            Permission.AUDIT_VIEW, Permission.SECURITY_LOG_VIEW, Permission.AUDIT_ANCHOR_CREATE, Permission.PRINTS_VIEW, Permission.HEALTH_VIEW,
            Permission.HISTORY_VIEW, Permission.WEEKLY_VIEW, Permission.WEEKLY_EDIT,
            Permission.WAREHOUSE_VIEW, Permission.WAREHOUSE_EDIT, Permission.VALUES_IMPORT,
            Permission.CUSTOMER_VIEW, Permission.CUSTOMER_EDIT, Permission.IPV_VIEW, Permission.IPV_EDIT, Permission.TRASH_VIEW
        )
        Role.ECONOMICO -> setOf(
            Permission.INVENTORY_VIEW, Permission.MOVEMENT_VIEW,
            Permission.CUADRE_VIEW, Permission.CUADRE_EDIT, Permission.DAY_CLOSE,
            Permission.REPORTS_VIEW, Permission.REPORTS_EXPORT, Permission.REPORTS_FINANCIAL, Permission.FINANCE_EDIT,
            Permission.EXCHANGE_EDIT,
            Permission.AUDIT_VIEW, Permission.SECURITY_LOG_VIEW, Permission.AUDIT_ANCHOR_CREATE, Permission.PRINTS_VIEW,
            Permission.HEALTH_VIEW,
            Permission.HISTORY_VIEW, Permission.WEEKLY_VIEW, Permission.WEEKLY_EDIT,
            Permission.WAREHOUSE_VIEW,
            Permission.CUSTOMER_VIEW, Permission.CUSTOMER_EDIT,
            Permission.IPV_VIEW, Permission.IPV_EDIT
        )
        Role.CONTADOR -> setOf(
            Permission.INVENTORY_VIEW, Permission.MOVEMENT_VIEW, Permission.CUADRE_VIEW, Permission.CUADRE_EDIT,
            Permission.REPORTS_VIEW, Permission.REPORTS_EXPORT, Permission.REPORTS_FINANCIAL, Permission.FINANCE_EDIT, Permission.EXCHANGE_EDIT,
            Permission.AUDIT_VIEW, Permission.SECURITY_LOG_VIEW, Permission.AUDIT_ANCHOR_CREATE, Permission.PRINTS_VIEW, Permission.HEALTH_VIEW,
            Permission.HISTORY_VIEW, Permission.WEEKLY_VIEW, Permission.WAREHOUSE_VIEW, Permission.IPV_VIEW, Permission.IPV_EDIT
        )
        Role.AUDITOR -> setOf(
            Permission.INVENTORY_VIEW, Permission.MOVEMENT_VIEW, Permission.CUADRE_VIEW,
            Permission.REPORTS_VIEW, Permission.REPORTS_EXPORT, Permission.REPORTS_FINANCIAL,
            Permission.AUDIT_VIEW, Permission.SECURITY_LOG_VIEW, Permission.PRINTS_VIEW, Permission.HEALTH_VIEW,
            Permission.HISTORY_VIEW, Permission.WEEKLY_VIEW, Permission.WAREHOUSE_VIEW, Permission.IPV_VIEW,
            Permission.INTEGRITY_VIEW
        )
        Role.ALMACENERO -> setOf(
            Permission.INVENTORY_VIEW, Permission.INVENTORY_EDIT, Permission.INVENTORY_DELETE,
            Permission.MOVEMENT_VIEW, Permission.MOVEMENT_CREATE, Permission.MOVEMENT_NON_SALE_CREATE, Permission.MOVEMENT_EDIT,
            Permission.MOVEMENT_DELETE,
            Permission.CUADRE_VIEW, Permission.TRASH_VIEW, Permission.HISTORY_VIEW,
            Permission.WAREHOUSE_VIEW, Permission.WAREHOUSE_EDIT, Permission.VALUES_IMPORT,
            Permission.CUSTOMER_VIEW, Permission.CUSTOMER_EDIT,
            Permission.IPV_VIEW
        )
        Role.VENDEDOR -> setOf(
            Permission.INVENTORY_VIEW, Permission.MOVEMENT_VIEW, Permission.MOVEMENT_CREATE,
            Permission.WAREHOUSE_VIEW, Permission.CUSTOMER_VIEW, Permission.CUSTOMER_EDIT
        )
    }

    fun can(role: Role, permission: Permission): Boolean = permission in of(role)

    /** Cerrar el día: lo mismo que `CLOSE_DAY` del servidor y `DAY_CLOSE` de la Web. */
    fun canCloseDay(role: Role): Boolean = can(role, Permission.DAY_CLOSE)

    /** Reabrir un día cerrado: solo ADMINISTRADOR (`/api/state/reopen`). */
    fun canReopenDay(role: Role): Boolean = can(role, Permission.DAY_REOPEN)
}

data class Product(
    val id: Long = 0,
    val name: String,
    val stockInicial: Double,
    val stockActual: Double,
    val precioVentaUsd: Double,
    val comisionCup: Double,
    val minStock: Double = 1.0,
    val active: Boolean = true,
    val category: String = "General",
    val notes: String = "",
    val precioCostoUsd: Double = 0.0,
    val precioVenta2Usd: Double = 0.0,
    val observaciones: String = "",
    /** Código de barras único (EAN/UPC/Code 128); vacío = sin código. */
    val barcode: String = ""
)

data class Movement(
    val id: Long = 0,
    val dateEpoch: Long,
    val weekday: String,
    val productId: Long,
    val productName: String = "",
    val type: MovementType,
    val quantity: Double,
    val unitPriceUsd: Double,
    val importeUsd: Double,
    val center: SaleCenter,
    val comisionCup: Double,
    val stockInicial: Double,
    val stockFinal: Double,
    val userId: Long,
    val userName: String = "",
    val notes: String = "",
    val unitCostUsd: Double = 0.0
)

data class DailyCuadre(
    val id: Long = 0,
    val dateEpoch: Long,
    val weekday: String,
    val cupUsd: Double = 540.0,
    val mxnUsd: Double = 20.0,
    val cobroUsd: Double = 0.0,
    val cobroZelle: Double = 0.0,
    val cobroMxn: Double = 0.0,
    val cobroCupEfectivo: Double = 0.0,
    val cobroCupTransf: Double = 0.0,
    val cobroEuropa: Double = 0.0,
    val entradaCup: Double = 0.0,
    val entradaUsd: Double = 0.0,
    val extraccionCup: Double = 0.0,
    val extraccionUsd: Double = 0.0,
    val fondoInicialCup: Double = 0.0,
    val fondoInicialUsd: Double = 0.0,
    val cambioCup: Double = 0.0,
    val cambioUsd: Double = 0.0,
    val domicilioCup: Double = 0.0,
    val domicilioUsd: Double = 0.0,
    val otrosGastosCup: Double = 0.0,
    val otrosGastosUsd: Double = 0.0,
    val otrosGastosObs: String = "",
    val comisionesCup: Double = 0.0,
    val comisionesUsd: Double = 0.0,
    val closed: Boolean = false,
    val userId: Long = 0
)

data class CuadreTotals(
    val ventaTotal: Double,
    val cobrosUsd: Double,
    val entradaDineroUsd: Double,
    val extraccionTotalUsd: Double,
    val totalGeneral: Double,
    val diferenciaUsd: Double,
    val diferenciaMn: Double,
    val fondoFinalCup: Double,
    val fondoFinalUsd: Double,
    val comisionesMovimientos: Double
)

data class UserAccount(
    val id: Long = 0,
    val username: String,
    val displayName: String,
    val email: String,
    val role: Role,
    val active: Boolean = true,
    val biometricEnabled: Boolean = false,
    val securityQuestion: String = "",
    val createdAt: Long = 0,
    val lastLoginAt: Long? = null
)

data class AuditEntry(
    val id: Long = 0,
    val userId: Long,
    val userName: String,
    val action: String,
    val entity: String,
    val entityId: Long?,
    val details: String,
    val timestamp: Long
)

data class ExchangeRate(
    val id: Long = 0,
    val pair: String,
    val rate: Double,
    val dateEpoch: Long,
    val userId: Long,
    val note: String = ""
)

data class ComprobacionRow(
    val productId: Long,
    val product: String,
    val stockInicial: Double,
    val ventas: Double,
    val entradas: Double,
    val salidas: Double,
    val stockCalculado: Double,
    val stockFinal: Double,
    val precioVenta: Double,
    val importeOriginal: Double,
    val importeReal: Double,
    val diferenciaImporte: Double,
    val costoVentas: Double = 0.0,
    val utilidadBruta: Double = 0.0,
    val comisionesCup: Double = 0.0
)

data class ReportFilter(
    val fromEpoch: Long,
    val toEpoch: Long,
    val productId: Long? = null,
    val type: MovementType? = null,
    val center: SaleCenter? = null,
    val userId: Long? = null
)

sealed class AppResult<out T> {
    data class Ok<T>(val value: T) : AppResult<T>()
    data class Err(val message: String) : AppResult<Nothing>()
}

/** Cliente del libro de fiados (colección `customers` del estado compartido). */
data class Customer(
    val id: String,
    val name: String,
    val phone: String = "",
    val email: String = "",
    val address: String = "",
    val notes: String = "",
    val creditLimitUsd: Double = 0.0
)

/** Línea de una Ficha de Costo: insumo del inventario o línea libre (colección `fichas`). */
data class FichaItem(
    val materialId: String? = null,
    val description: String = "",
    val quantity: Double = 0.0,
    val unit: String = "unidad",
    val unitCost: Double = 0.0
) {
    val subtotal: Double get() = kotlin.math.round(quantity * unitCost * 100.0) / 100.0
}

/**
 * Ficha de Costo versionada de un producto/servicio (colección `fichas` del
 * estado compartido). Adaptado de yhquintero/IPV_Fichas-Costos: solo se edita
 * en «Borrador»; aprobada queda fija y los cambios van a una nueva versión.
 */
data class FichaCosto(
    val id: String,
    val productId: String,
    val productName: String,
    val version: Int = 1,
    val status: String = "Borrador",
    val currency: String = "USD",
    val yieldQty: Double = 1.0,
    val yieldUnit: String = "unidad",
    val validFrom: String = "",
    val observations: String = "",
    val items: List<FichaItem> = emptyList(),
    val totalCost: Double = 0.0
) {
    val costPerServing: Double
        get() = kotlin.math.round((totalCost / (if (yieldQty > 0) yieldQty else 1.0)) * 100.0) / 100.0
}

/** Control IPV por período: foto de la ficha al crearse (colección `ipvControls`). */
data class IpvControl(
    val id: String,
    val code: String,
    val fichaId: String,
    val fichaVersion: Int = 1,
    val productName: String,
    val currency: String = "USD",
    val period: String = "",
    val status: String = "Pendiente",
    val snapshotTotal: Double = 0.0,
    val checkedTotal: Double = 0.0,
    val items: List<FichaItem> = emptyList()
)

/** Fiado / cuenta por cobrar (colección `credits` del estado compartido). */
data class Credit(
    val id: String,
    val customerId: String,
    val customerName: String,
    val date: String = "",
    val dueDate: String = "",
    val totalUsd: Double = 0.0,
    val paidUsd: Double = 0.0,
    val origin: String = "MANUAL",
    val concept: String = "",
    val payments: Int = 0
) {
    val pending: Double get() = kotlin.math.max(0.0, Math.round((totalUsd - paidUsd) * 100.0) / 100.0)
    val status: String get() = when {
        pending <= 0.0 -> "PAGADO"
        dueDate.isNotBlank() && dueDate < java.time.LocalDate.now().toString() -> "VENCIDO"
        paidUsd > 0.0 -> "PARCIAL"
        else -> "PENDIENTE"
    }
}
