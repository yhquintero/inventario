package com.novagest.inventario.ui.finance

import android.content.Context
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.AutoGraph
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.outlined.CurrencyExchange
import androidx.compose.material.icons.outlined.Gavel
import androidx.compose.material.icons.outlined.PointOfSale
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.novagest.inventario.data.backup.TransfermovilImport
import com.novagest.inventario.data.repository.CuadreRepository
import com.novagest.inventario.data.repository.ExchangeRepository
import com.novagest.inventario.data.repository.MovementRepository
import com.novagest.inventario.data.sync.SyncManager
import com.novagest.inventario.domain.model.MovementType
import com.novagest.inventario.domain.model.Permission
import com.novagest.inventario.domain.model.RolePermissions
import com.novagest.inventario.domain.model.SaleCenter
import com.novagest.inventario.domain.model.UserAccount
import com.novagest.inventario.domain.usecase.CuadreCalculator
import com.novagest.inventario.ui.components.KpiCard
import com.novagest.inventario.ui.components.SectionTitle
import com.novagest.inventario.ui.components.Sparkline
import com.novagest.inventario.ui.theme.NovaPalette
import com.novagest.inventario.util.Dates
import com.novagest.inventario.util.Money
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import javax.inject.Inject
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

data class FinPaletteSpec(
    val bgTop: Color,
    val bgBottom: Color,
    val surface: Color,
    val border: Color,
    val cyan: Color,
    val emerald: Color,
    val amber: Color,
    val rose: Color,
    val textPrimary: Color,
    val textSecondary: Color
)

data class BankReferenceLine(
    val id: String,
    val title: String,
    val maskedAccount: String,
    val detail: String,
    val accountNumber: String = ""
)

data class BankReferencesSnapshot(
    val ownAccounts: List<BankReferenceLine> = emptyList(),
    val beneficiaries: List<BankReferenceLine> = emptyList(),
    val feedback: String? = null,
    val loading: Boolean = false
)

data class RemoteFinSnapshot(
    val loaded: Boolean = false,
    val marco: String = "DUAL",
    val entidad: String = "MIPYME / Sociedad Comercial",
    val tasaOperativa: Double = 320.0,
    val ingresos: Double = 0.0,
    val costos: Double = 0.0,
    val gastosCaja: Double = 0.0,
    val ebitda: Double = 0.0,
    val utilidadAntesImp: Double = 0.0,
    val impuestoEstimado: Double? = null,
    val utilidadLibre: Double? = null,
    val totalActivos: Double = 0.0,
    val totalPasivos: Double = 0.0,
    val totalPatrimonio: Double = 0.0,
    val efectivoFinal: Double = 0.0,
    val bancarizacionPct: Double = 0.0,
    val onatTotalCup: Double? = null,
    val taxModelPending: Boolean = false,
    val niifTotalUsd: Double = 0.0,
    val selloAlg: String = "",
    val selloHash: String = "",
    val feedback: String? = null
)

private fun readBoundedTransferFile(context: Context, uri: Uri): ByteArray {
    val stream = context.contentResolver.openInputStream(uri) ?: throw IllegalArgumentException("No se pudo abrir el archivo seleccionado.")
    stream.use { input ->
        val output = java.io.ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        var total = 0
        while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            total += count
            require(total <= 5 * 1024 * 1024) { "El archivo supera el límite de 5 MB." }
            output.write(buffer, 0, count)
        }
        return output.toByteArray()
    }
}

@HiltViewModel
class FinanceViewModel @Inject constructor(
    movements: MovementRepository,
    cuadre: CuadreRepository,
    val exchange: ExchangeRepository,
    private val sync: SyncManager
) : ViewModel() {
    val movs = movements.observe().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val rates = exchange.observe().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val cuadres = cuadre.observe().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _remote = MutableStateFlow(RemoteFinSnapshot())
    val remote: StateFlow<RemoteFinSnapshot> = _remote
    private val _bankReferences = MutableStateFlow(BankReferencesSnapshot())
    val bankReferences: StateFlow<BankReferencesSnapshot> = _bankReferences
    private var bankRevealGeneration = 0

    fun bankDirectoryConnected(): Boolean = sync.isConnected()

    suspend fun revealBankReference(id: String): String? {
        if (!sync.isConnected() || id.isBlank()) return null
        val generation = bankRevealGeneration
        _bankReferences.value = _bankReferences.value.copy(loading = true, feedback = null)
        val response = sync.apiCall("/fin/bank-references/${Uri.encode(id)}/reveal")
        if (generation != bankRevealGeneration) return null
        if (!response.ok) {
            _bankReferences.value = _bankReferences.value.copy(loading = false, feedback = response.error)
            return null
        }
        val account = response.body.optString("account_number")
        if (!account.matches(Regex("\\d{8,20}"))) {
            _bankReferences.value = _bankReferences.value.copy(loading = false, feedback = "El número devuelto no pasó la validación y no se mostrará.")
            return null
        }
        fun reveal(rows: List<BankReferenceLine>) = rows.map { if (it.id == id) it.copy(accountNumber = account) else it }
        _bankReferences.value = _bankReferences.value.copy(
            ownAccounts = reveal(_bankReferences.value.ownAccounts),
            beneficiaries = reveal(_bankReferences.value.beneficiaries),
            feedback = "Número revelado. Ocúltalo al terminar.",
            loading = false,
        )
        return account
    }

    fun hideBankReference(id: String) {
        bankRevealGeneration++
        fun hide(rows: List<BankReferenceLine>) = rows.map { if (it.id == id) it.copy(accountNumber = "") else it }
        _bankReferences.value = _bankReferences.value.copy(
            ownAccounts = hide(_bankReferences.value.ownAccounts),
            beneficiaries = hide(_bankReferences.value.beneficiaries),
            feedback = "Número oculto.",
        )
    }

    fun hideAllBankNumbers() {
        bankRevealGeneration++
        _bankReferences.value = _bankReferences.value.copy(
            ownAccounts = _bankReferences.value.ownAccounts.map { it.copy(accountNumber = "") },
            beneficiaries = _bankReferences.value.beneficiaries.map { it.copy(accountNumber = "") },
        )
    }

    fun refreshBankReferences(successMessage: String? = null) {
        hideAllBankNumbers()
        if (!sync.isConnected()) {
            _bankReferences.value = BankReferencesSnapshot(feedback = "Conéctate al servidor NovaGest para importar o exportar datos.")
            return
        }
        viewModelScope.launch {
            _bankReferences.value = _bankReferences.value.copy(loading = true, feedback = null)
            val response = sync.apiCall("/fin/bank-references")
            if (!response.ok) {
                _bankReferences.value = _bankReferences.value.copy(loading = false, feedback = response.error)
                return@launch
            }
            fun lines(key: String, own: Boolean): List<BankReferenceLine> {
                val array = response.body.optJSONArray(key) ?: JSONArray()
                return (0 until array.length()).mapNotNull { i ->
                    val row = array.optJSONObject(i) ?: return@mapNotNull null
                    val account = row.optString("account_number")
                    BankReferenceLine(
                        id = row.optString("id"),
                        title = row.optString(if (own) "alias" else "display_name").ifBlank { if (own) "Cuenta propia" else "Beneficiario" },
                        maskedAccount = row.optString("masked_account").ifBlank { "•••• " + row.optString("last4", account.takeLast(4)) },
                        detail = if (own) row.optString("currency").ifBlank { "Moneda no indicada" } else "Beneficiario"
                    )
                }
            }
            _bankReferences.value = BankReferencesSnapshot(
                ownAccounts = lines("own_accounts", true),
                beneficiaries = lines("beneficiaries", false),
                feedback = successMessage,
                loading = false
            )
        }
    }

    fun importTransfermovil(data: TransfermovilImport) {
        if (!sync.isConnected()) {
            _bankReferences.value = _bankReferences.value.copy(feedback = "Conéctate al servidor NovaGest para guardar la importación.")
            return
        }
        viewModelScope.launch {
            _bankReferences.value = _bankReferences.value.copy(loading = true, feedback = null)
            val response = sync.apiCall("/fin/bank-references/import", "POST", data.toJson())
            if (!response.ok) {
                _bankReferences.value = _bankReferences.value.copy(loading = false, feedback = response.error)
                return@launch
            }
            val inserted = response.body.optJSONObject("inserted") ?: JSONObject()
            val duplicates = response.body.optJSONObject("duplicates") ?: JSONObject()
            val newCount = inserted.optInt("own_card") + inserted.optInt("beneficiary")
            val duplicateCount = duplicates.optInt("own_card") + duplicates.optInt("beneficiary")
            refreshBankReferences("Importación: $newCount nuevo(s), $duplicateCount duplicado(s), ${response.body.optInt("unreadable")} fila(s) ilegible(s).")
        }
    }

    suspend fun exportBankReferences(): String? {
        if (!sync.isConnected()) {
            _bankReferences.value = _bankReferences.value.copy(feedback = "Conéctate al servidor NovaGest para exportar.")
            return null
        }
        val response = sync.apiCall("/fin/bank-references/export")
        if (!response.ok) {
            _bankReferences.value = _bankReferences.value.copy(feedback = response.error)
            return null
        }
        val ownIn = response.body.optJSONArray("own_accounts") ?: JSONArray()
        val beneficiariesIn = response.body.optJSONArray("beneficiaries") ?: JSONArray()
        val own = JSONArray()
        for (i in 0 until ownIn.length()) {
            val row = ownIn.optJSONObject(i) ?: continue
            own.put(JSONObject().put("alias", row.optString("alias")).put("account_number", row.optString("account_number"))
                .put("currency", row.optString("currency")).put("branch", row.optString("branch"))
                .put("notification_mobile", row.optString("notification_mobile")))
        }
        val beneficiaries = JSONArray()
        for (i in 0 until beneficiariesIn.length()) {
            val row = beneficiariesIn.optJSONObject(i) ?: continue
            beneficiaries.put(JSONObject().put("display_name", row.optString("display_name"))
                .put("account_number", row.optString("account_number")).put("mobile", row.optString("mobile")))
        }
        return JSONObject().put("schema", "novagest.transfermovil-import.v1").put("source", "NovaGest")
            .put("own_accounts", own).put("beneficiaries", beneficiaries).toString(2)
    }

    fun refreshRemoteDossier() {
        if (!sync.isConnected()) return
        viewModelScope.launch {
            val res = sync.apiCall("/fin/estados-completos")
            if (!res.ok) return@launch
            val b = res.body
            val perfil = b.optJSONObject("perfil") ?: JSONObject()
            val er = b.optJSONObject("resultados") ?: JSONObject()
            val bg = b.optJSONObject("balance") ?: JSONObject()
            val fe = b.optJSONObject("flujo_efectivo") ?: JSONObject()
            val imp = b.optJSONObject("impuestos") ?: JSONObject()
            val onat = imp.optJSONObject("cuba_onat") ?: JSONObject()
            val niif = imp.optJSONObject("internacional_niif") ?: JSONObject()
            val sello = b.optJSONObject("sello_ecc") ?: JSONObject()
            _remote.value = RemoteFinSnapshot(
                loaded = true,
                marco = perfil.optString("marco", "DUAL"),
                entidad = perfil.optJSONObject("entidad_info")?.optString("etiqueta") ?: "MIPYME / Sociedad",
                tasaOperativa = perfil.optDouble("tasa_operativa", 320.0),
                ingresos = er.optDouble("ingresos", 0.0),
                costos = er.optDouble("costos", 0.0),
                gastosCaja = er.optDouble("gastos_operativos_caja", 0.0),
                ebitda = er.optDouble("ebitda", 0.0),
                utilidadAntesImp = er.optDouble("utilidad", 0.0),
                impuestoEstimado = if (er.isNull("impuesto_utilidades_estimado")) null else er.optDouble("impuesto_utilidades_estimado").takeIf { it.isFinite() },
                utilidadLibre = if (er.isNull("utilidad_despues_impuestos")) null else er.optDouble("utilidad_despues_impuestos").takeIf { it.isFinite() },
                totalActivos = bg.optDouble("total_activos", 0.0),
                totalPasivos = bg.optDouble("total_pasivos", 0.0),
                totalPatrimonio = bg.optDouble("total_patrimonio", 0.0),
                efectivoFinal = fe.optDouble("efectivo_final", 0.0),
                bancarizacionPct = fe.optDouble("indice_bancarizacion_pct", 0.0),
                onatTotalCup = if (onat.isNull("total_cup")) null else onat.optDouble("total_cup").takeIf { it.isFinite() },
                taxModelPending = onat.optString("estado_modelo") == "PENDIENTE_VALIDACION",
                niifTotalUsd = niif.optDouble("total", 0.0),
                selloAlg = sello.optString("algoritmo", "ECDSA-P256-SHA256"),
                selloHash = sello.optString("sha256", "")
            )
        }
    }

    fun syncPosToAccounting() {
        viewModelScope.launch {
            val r = sync.apiCall("/fin/sincronizar-operaciones", "POST", JSONObject())
            val msg = if (r.ok) {
                "✔ Sincronizados ${r.body.optInt("asientos_creados")} día(s) operativos en contabilidad."
            } else {
                r.error
            }
            refreshRemoteDossier()
            _remote.value = _remote.value.copy(feedback = msg)
        }
    }

    fun recordGuidedOperation(plantillaId: String, monto: Double, canal: String, nota: String) {
        if (monto <= 0.0) return
        viewModelScope.launch {
            val payload = JSONObject()
                .put("plantilla_id", plantillaId)
                .put("monto", monto)
                .put("moneda", "USD")
                .put("canal", canal)
                .put("descripcion", nota)
            val r = sync.apiCall("/fin/operacion-guiada", "POST", payload)
            val msg = if (r.ok) "✔ Asiento #${r.body.optInt("id")} contabilizado automáticamente." else r.error
            refreshRemoteDossier()
            _remote.value = _remote.value.copy(feedback = msg)
        }
    }

    fun addRate(pair: String, rate: Double, actor: UserAccount) {
        viewModelScope.launch { exchange.add(pair, rate, actor) }
    }
}

@Composable
fun FinanceScreen(user: UserAccount, paletteId: String, vm: FinanceViewModel = hiltViewModel()) {
    val movs by vm.movs.collectAsState()
    val rates by vm.rates.collectAsState()
    val cuadres by vm.cuadres.collectAsState()
    val remote by vm.remote.collectAsState()
    val bank by vm.bankReferences.collectAsState()

    LaunchedEffect(Unit) {
        vm.refreshRemoteDossier()
        if (RolePermissions.can(user.role, Permission.FINANCE_EDIT)) vm.refreshBankReferences()
    }
    DisposableEffect(Unit) {
        onDispose { vm.hideAllBankNumbers() }
    }

    val canFinanceEdit = RolePermissions.can(user.role, Permission.FINANCE_EDIT)
    val canRateEdit = RolePermissions.can(user.role, Permission.EXCHANGE_EDIT)

    val colors = MaterialTheme.colorScheme
    val pal = FinPaletteSpec(
        bgTop = colors.background,
        bgBottom = colors.surfaceVariant,
        surface = colors.surface,
        border = colors.outlineVariant,
        cyan = colors.primary,
        emerald = colors.tertiary,
        amber = colors.secondary,
        rose = colors.error,
        textPrimary = colors.onSurface,
        textSecondary = colors.onSurfaceVariant
    )
    var activeTab by remember { mutableStateOf("cockpit") }
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    var invoiceReference by remember { mutableStateOf("") }
    var transferPreview by remember { mutableStateOf<TransfermovilImport?>(null) }
    var transferError by remember { mutableStateOf<String?>(null) }
    var showExportWarning by remember { mutableStateOf(false) }
    var pendingExport by remember { mutableStateOf<String?>(null) }
    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            try {
                transferPreview = withContext(Dispatchers.IO) {
                    TransfermovilImport.parse(readBoundedTransferFile(context, uri))
                }
                transferError = null
            } catch (error: Exception) {
                transferError = error.message?.take(180) ?: "No se pudo leer el respaldo."
                transferPreview = null
            }
        }
    }
    val exportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val payload = pendingExport
        pendingExport = null
        if (uri != null && payload != null) scope.launch {
            try {
                context.contentResolver.openOutputStream(uri)?.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
                    ?: throw IllegalStateException("No se pudo crear el archivo de exportación.")
                transferError = "JSON exportado. Contiene números bancarios completos; guárdalo en privado."
            } catch (error: Exception) {
                transferError = error.message?.take(180) ?: "No se pudo escribir el archivo."
            }
        }
    }

    // Cálculos locales en tiempo real cuando está sin conexión
    val ventasLocales = movs.filter { it.type == MovementType.VENTA }
    val ingresosLocal = ventasLocales.sumOf { it.importeUsd }
    val costoLocal = ventasLocales.sumOf { it.quantity * it.unitCostUsd }
    val comisionesCup = movs.filter { it.center == SaleCenter.GESTOR }.sumOf { it.comisionCup }
    val tasaActual = rates.firstOrNull()?.rate ?: remote.tasaOperativa
    val gastosLocal = if (tasaActual > 0) comisionesCup / tasaActual else 0.0

    val ing = if (remote.loaded) remote.ingresos else ingresosLocal
    val cos = if (remote.loaded) remote.costos else costoLocal
    val gas = if (remote.loaded) remote.gastosCaja else gastosLocal
    val ebitda = if (remote.loaded) remote.ebitda else (ing - cos - gas)
    // Sin un modelo tributario validado, no convertir el impuesto desconocido en cero ni inventar una tasa.
    val trib = if (remote.loaded) remote.impuestoEstimado else null
    val neta = if (remote.loaded) remote.utilidadLibre else null

    var simVolPct by remember { mutableFloatStateOf(0f) }
    var pair by remember { mutableStateOf("CUP/USD") }
    var rateText by remember { mutableStateOf("") }

    // Estado captura guiada
    var smartTemplate by remember { mutableStateOf("venta_contado") }
    var smartChannel by remember { mutableStateOf("banco") }
    var smartAmount by remember { mutableStateOf("") }
    var smartDesc by remember { mutableStateOf("") }

    if (showExportWarning) {
        AlertDialog(
            onDismissRequest = { showExportWarning = false },
            title = { Text("Exportar datos financieros") },
            text = { Text("El archivo incluirá números completos de cuentas y beneficiarios. Se guardará donde elijas; mantenlo privado y no lo envíes a terceros. ¿Continuar?") },
            confirmButton = {
                TextButton(onClick = {
                    showExportWarning = false
                    scope.launch {
                        val payload = vm.exportBankReferences()
                        if (payload != null) {
                            pendingExport = payload
                            exportLauncher.launch("novagest-transfermovil-export.json")
                        }
                    }
                }) { Text("Continuar") }
            },
            dismissButton = { TextButton(onClick = { showExportWarning = false }) { Text("Cancelar") } }
        )
    }

    transferPreview?.let { data ->
        AlertDialog(
            onDismissRequest = { transferPreview = null },
            title = { Text("Revisar importación Transfermóvil") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${data.ownAccounts.size} cuenta(s) propia(s) · ${data.beneficiaries.size} beneficiario(s) · ${data.unreadable} fila(s) ilegible(s).")
                    Text("No se muestran números completos en la vista previa. Solo se guardarán los campos admitidos; SMS, PIN, OTP y otros secretos se descartan.")
                    data.ownAccounts.take(3).forEach { Text("Cuenta: ${it.alias.ifBlank { "Cuenta propia" }} · •••• ${it.accountNumber.takeLast(4)} · ${it.currency}") }
                    data.beneficiaries.take(3).forEach { Text("Beneficiario: ${it.displayName.ifBlank { "Sin nombre" }} · •••• ${it.accountNumber.takeLast(4)}") }
                    if (data.ownAccounts.size + data.beneficiaries.size > 6) Text("Vista previa limitada; se procesarán todos los registros válidos.")
                }
            },
            confirmButton = {
                TextButton(enabled = !bank.loading, onClick = {
                    transferPreview = null
                    vm.importTransfermovil(data)
                }) { Text("Confirmar importación") }
            },
            dismissButton = { TextButton(onClick = { transferPreview = null }) { Text("Cancelar") } }
        )
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(pal.bgTop, pal.bgBottom)))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Cabecera futurista Nebula Quantum Cockpit
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(pal.surface)
                    .border(1.dp, pal.border, RoundedCornerShape(20.dp))
                    .padding(16.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "⚡ DIRECCIÓN ECONÓMICA · ${NovaPalette.from(paletteId).icon} ${NovaPalette.from(paletteId).label} · ${remote.marco}",
                            color = pal.cyan,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Icon(
                            imageVector = Icons.Outlined.Refresh,
                            contentDescription = "Actualizar telemetría financiera",
                            tint = pal.cyan,
                            modifier = Modifier
                                .size(22.dp)
                                .clickable { vm.refreshRemoteDossier() }
                        )
                    }
                    Text(
                        "Dirección Económica NCIF Cuba + NIIF",
                        color = pal.textPrimary,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        if (remote.loaded) "${remote.entidad} · Conectado con Sello ECC P-256"
                        else "Modo autónomo offline · Sincronizará al conectar con el servidor",
                        color = pal.textSecondary,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }

        remote.feedback?.let { msg ->
            item {
                Card(colors = CardDefaults.cardColors(containerColor = pal.surface)) {
                    Text(msg, color = pal.emerald, modifier = Modifier.padding(12.dp), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }

        // Navegación por pestañas
        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(
                    "cockpit" to "🚀 Cockpit",
                    "captura" to "⚡ Captura Sin Excel",
                    "tributos" to "🏛️ ONAT & NIIF",
                    "divisas" to "💱 Divisas"
                ).forEach { (id, label) ->
                    FilterChip(
                        selected = activeTab == id,
                        onClick = { activeTab = id },
                        label = { Text(label) }
                    )
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = pal.surface)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("🏦 Cuentas Transfermóvil · Importar / Exportar", color = pal.textPrimary, fontWeight = FontWeight.Bold)
                    if (canFinanceEdit) {
                        Text("${bank.ownAccounts.size} cuenta(s) propia(s) · ${bank.beneficiaries.size} beneficiario(s). Números ocultos por defecto; cada revelado se audita.", color = pal.textSecondary, style = MaterialTheme.typography.bodySmall)
                        Text("Se procesa localmente el archivo. No se importan SMS, PIN, OTP ni claves. La importación se combina sin sobrescribir duplicados.", color = pal.textSecondary, style = MaterialTheme.typography.bodySmall)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(enabled = vm.bankDirectoryConnected() && !bank.loading, onClick = { importLauncher.launch(arrayOf("*/*")) }) {
                                Text("Importar .TRM / JSON")
                            }
                            OutlinedButton(enabled = vm.bankDirectoryConnected() && !bank.loading, onClick = { showExportWarning = true }) {
                                Text("Exportar JSON")
                            }
                            if (bank.loading) Text("Procesando…", color = pal.textSecondary, modifier = Modifier.align(Alignment.CenterVertically))
                        }
                        if (!vm.bankDirectoryConnected()) Text("Conecta la App al servidor NovaGest para habilitar la importación y exportación.", color = pal.amber, style = MaterialTheme.typography.bodySmall)
                        bank.feedback?.let { Text(it, color = if (bank.loading) pal.textSecondary else pal.cyan, style = MaterialTheme.typography.bodySmall) }
                        if (transferError != null) Text(transferError!!, color = pal.amber, style = MaterialTheme.typography.bodySmall)
                        if (bank.ownAccounts.isNotEmpty()) {
                            OutlinedTextField(
                                value = invoiceReference,
                                onValueChange = { invoiceReference = it.take(80) },
                                label = { Text("Referencia de factura (opcional)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Text("En una cuenta propia, copia el bloque de pago listo para pegar en la factura. NovaGest no emite ni certifica facturas fiscales.", color = pal.textSecondary, style = MaterialTheme.typography.bodySmall)
                        }
                        bank.ownAccounts.forEach { line ->
                            Column(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                                Text("${line.title} · ${line.accountNumber.ifBlank { line.maskedAccount }} · ${line.detail}", color = pal.textPrimary, style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(enabled = !bank.loading, onClick = {
                                        if (line.accountNumber.isNotBlank()) vm.hideBankReference(line.id)
                                        else scope.launch { vm.revealBankReference(line.id) }
                                    }) { Text(if (line.accountNumber.isNotBlank()) "Ocultar" else "Mostrar número") }
                                    OutlinedButton(enabled = !bank.loading, onClick = {
                                        scope.launch {
                                            val number = line.accountNumber.ifBlank { vm.revealBankReference(line.id).orEmpty() }
                                            if (number.isNotBlank()) {
                                                val ref = invoiceReference.replace(Regex("[\\r\\n\\t]+"), " ").trim().take(80)
                                                val details = listOf("Datos para pago por transferencia", "Titular: ${line.title}", "Cuenta: $number", "Moneda: ${line.detail}", ref.takeIf { it.isNotBlank() }?.let { "Referencia: $it" }).filterNotNull().joinToString("\n")
                                                clipboard.setText(AnnotatedString(details))
                                                transferError = "Bloque de pago copiado. Contiene el número completo; pégalo solo en la factura prevista."
                                            }
                                        }
                                    }) { Text("Copiar para factura") }
                                }
                            }
                        }
                        bank.beneficiaries.forEach { line ->
                            Column(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                                Text("${line.title} · ${line.accountNumber.ifBlank { line.maskedAccount }}", color = pal.textPrimary, style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(enabled = !bank.loading, onClick = {
                                        if (line.accountNumber.isNotBlank()) vm.hideBankReference(line.id)
                                        else scope.launch { vm.revealBankReference(line.id) }
                                    }) { Text(if (line.accountNumber.isNotBlank()) "Ocultar" else "Mostrar número") }
                                    OutlinedButton(enabled = !bank.loading, onClick = {
                                        scope.launch {
                                            val number = line.accountNumber.ifBlank { vm.revealBankReference(line.id).orEmpty() }
                                            if (number.isNotBlank()) {
                                                clipboard.setText(AnnotatedString(number))
                                                transferError = "Número del beneficiario copiado; el portapapeles contiene datos sensibles."
                                            }
                                        }
                                    }) { Text("Copiar número") }
                                }
                            }
                        }
                    } else {
                        Text("Este módulo está disponible en Finanzas. Para importar o exportar, solicita el permiso de edición financiera al Administrador.", color = pal.textSecondary, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }

        if (activeTab == "cockpit") {
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiCard("Ingresos", Money.usd(ing), "NIIF 15 · NCIF", Modifier.weight(1f), tone = pal.cyan, icon = Icons.Outlined.PointOfSale)
                    KpiCard("EBITDA", Money.usd(ebitda), if (ing > 0) "${String.format("%.1f", (ebitda / ing) * 100)}%" else "—", Modifier.weight(1f), tone = pal.emerald, icon = Icons.Outlined.AutoGraph)
                }
            }
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiCard(
                        if (neta == null) "Resultado antes de tributos" else "Utilidad Libre",
                        neta?.let { Money.usd(it) } ?: Money.usd(if (remote.loaded) remote.utilidadAntesImp else ebitda),
                        if (remote.taxModelPending) "Modelo TCP pendiente; neta sin base" else if (neta == null) "Neta no calculada" else "Después de tributos",
                        Modifier.weight(1f),
                        tone = if (neta == null) pal.amber else if (neta >= 0) pal.emerald else pal.rose,
                        icon = Icons.Outlined.AccountBalance
                    )
                    KpiCard("Bancarización", "${String.format("%.1f", remote.bancarizacionPct)}%", "Tesorería: ${Money.usd(remote.efectivoFinal)}", Modifier.weight(1f), tone = pal.amber, icon = Icons.Outlined.VerifiedUser)
                }
            }

            // Cascada P&L en Canvas nativo de Compose
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(pal.surface)
                        .border(1.dp, pal.border, RoundedCornerShape(18.dp))
                        .padding(14.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Cascada de Resultados (P&L Waterfall)", color = pal.textPrimary, fontWeight = FontWeight.Bold)
                        WaterfallComposeChart(
                            ingresos = ing.toFloat(),
                            costos = cos.toFloat(),
                            gastos = gas.toFloat(),
                            ebitda = ebitda.toFloat(),
                            tributos = trib?.toFloat(),
                            neta = neta?.toFloat(),
                            pal = pal
                        )
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            (listOf("Ingresos", "-Costos", "-Gastos", "EBITDA") + if (neta == null) listOf("Trib. —", "Neta —") else listOf("-Trib.", "Neta")).forEach { lbl ->
                                Text(lbl, color = pal.textSecondary, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
            }

            // Simulador What-If táctil
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(pal.surface)
                        .border(1.dp, pal.border, RoundedCornerShape(18.dp))
                        .padding(14.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("🎛️ Simulador Estratégico What-If (${if (simVolPct >= 0) "+" else ""}${simVolPct.toInt()}% Volumen)", color = pal.textPrimary, fontWeight = FontWeight.Bold)
                        Slider(value = simVolPct, onValueChange = { simVolPct = it }, valueRange = -40f..80f)
                        Text(
                            "Utilidad neta proyectada: Sin base tributaria validada",
                            color = pal.amber,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            if (remote.selloHash.isNotBlank()) {
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(pal.surface)
                            .border(1.dp, pal.emerald.copy(alpha = 0.5f), RoundedCornerShape(14.dp))
                            .padding(12.dp)
                    ) {
                        Column {
                            Text("🔐 Dossier Firmado ${remote.selloAlg}", color = pal.emerald, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge)
                            Text("SHA-256: ${remote.selloHash.take(32)}…", color = pal.textSecondary, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }

        if (activeTab == "captura") {
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(pal.surface)
                        .border(1.dp, pal.border, RoundedCornerShape(18.dp))
                        .padding(16.dp)
                ) {
                    if (!canFinanceEdit) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Modo Auditoría de Solo Lectura", color = pal.textPrimary, fontWeight = FontWeight.Bold)
                            Text("Su rol (${user.role.label}) permite auditar estados y tributos sin modificar asientos.", color = pal.textSecondary)
                        }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("⚡ Captura Guiada por Tarjetas (Cero Excel)", color = pal.textPrimary, fontWeight = FontWeight.Bold)
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf(
                                    "venta_contado" to "🛒 Venta cobrada",
                                    "gasto_servicios" to "⚡ Servicios",
                                    "nomina" to "👥 Nómina",
                                    "compra_inventario" to "📦 Compra stock",
                                    "pago_impuestos" to "🏛️ Pago ONAT",
                                    "aporte_capital" to "💎 Capital"
                                ).forEach { (id, lbl) ->
                                    FilterChip(selected = smartTemplate == id, onClick = { smartTemplate = id }, label = { Text(lbl) })
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf("banco" to "🏦 Banco Digital", "caja" to "💵 Caja", "credito" to "📋 Crédito").forEach { (id, lbl) ->
                                    FilterChip(selected = smartChannel == id, onClick = { smartChannel = id }, label = { Text(lbl) })
                                }
                            }
                            OutlinedTextField(
                                value = smartAmount,
                                onValueChange = { smartAmount = it },
                                label = { Text("Importe (USD)") },
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = smartDesc,
                                onValueChange = { smartDesc = it },
                                label = { Text("Concepto / Comprobante") },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = {
                                        val amt = smartAmount.toDoubleOrNull() ?: 0.0
                                        if (amt > 0) {
                                            vm.recordGuidedOperation(smartTemplate, amt, smartChannel, smartDesc)
                                            smartAmount = ""
                                            smartDesc = ""
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = pal.emerald, contentColor = Color.Black)
                                ) {
                                    Icon(Icons.Outlined.Bolt, contentDescription = null)
                                    Text(" Contabilizar")
                                }
                                OutlinedButton(onClick = { vm.syncPosToAccounting() }) {
                                    Text("🔄 Sincronizar POS")
                                }
                            }
                        }
                    }
                }
            }
        }

        if (activeTab == "tributos") {
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(pal.surface)
                        .border(1.dp, pal.border, RoundedCornerShape(18.dp))
                        .padding(16.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Outlined.Gavel, contentDescription = null, tint = pal.amber)
                            Text("Liquidación Dual: Ley 113 ONAT Cuba & NIIF Internacional", color = pal.textPrimary, fontWeight = FontWeight.Bold)
                        }
                        Text("• Total ONAT (CUP): ${remote.onatTotalCup?.let { Money.cup(it) } ?: "Sin base"}", color = pal.textPrimary, fontFamily = FontFamily.Monospace)
                        if (remote.taxModelPending) {
                            Text("TCP: modelo pendiente de validar por modalidad, actividad y período. No usar esta vista para declarar o pagar.", color = pal.amber, style = MaterialTheme.typography.bodySmall)
                        }
                        Text("• Total comparativo NIIF / IVA (USD): ${Money.usd(remote.niifTotalUsd)}", color = pal.textPrimary, fontFamily = FontFamily.Monospace)
                        Text("• Activos: ${Money.usd(remote.totalActivos)} · Pasivos: ${Money.usd(remote.totalPasivos)} · Patrimonio: ${Money.usd(remote.totalPatrimonio)}", color = pal.textSecondary, style = MaterialTheme.typography.bodySmall)
                        val totExtr = cuadres.fold(0.0) { acc, c -> acc + CuadreCalculator.totals(c, movs.filter { it.dateEpoch == c.dateEpoch }).extraccionTotalUsd }
                        Text("• Extracciones operativas acumuladas en caja: ${Money.usd(totExtr)}", color = pal.textSecondary, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }

        if (activeTab == "divisas") {
            item {
                val pairNow = rates.firstOrNull()?.pair
                val series = remember(rates) {
                    rates.filter { it.pair == pairNow }.sortedBy { it.dateEpoch }.takeLast(20).map { it.rate.toFloat() }
                }
                if (pairNow != null && series.size >= 2) {
                    val first = series.first()
                    val last = series.last()
                    val pct = if (first != 0f) ((last - first) / first) * 100f else 0f
                    Card(colors = CardDefaults.cardColors(containerColor = pal.surface)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Tendencia · $pairNow", color = pal.textPrimary, style = MaterialTheme.typography.titleMedium)
                                Text(
                                    (if (pct >= 0f) "▲ " else "▼ ") + String.format("%.2f", abs(pct)) + " %",
                                    color = if (pct >= 0f) pal.emerald else pal.rose,
                                    style = MaterialTheme.typography.labelLarge
                                )
                            }
                            Sparkline(series, Modifier.fillMaxWidth())
                        }
                    }
                }
            }
            item { SectionTitle("Gestión de Tasas de Cambio (BCC / Operativa)") }
            if (canRateEdit) {
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = pal.surface)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedTextField(pair, { pair = it }, label = { Text("Par (ej. CUP/USD)") }, modifier = Modifier.weight(1f))
                                OutlinedTextField(rateText, { rateText = it }, label = { Text("Tasa") }, modifier = Modifier.weight(1f))
                            }
                            Button(onClick = {
                                val rVal = rateText.toDoubleOrNull() ?: 0.0
                                if (rVal > 0) {
                                    vm.addRate(pair, rVal, user)
                                    rateText = ""
                                }
                            }) {
                                Icon(Icons.Outlined.CurrencyExchange, contentDescription = null)
                                Text(" Registrar tasa")
                            }
                        }
                    }
                }
            }
            items(rates, key = { it.id }) { r ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(pal.surface)
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("${r.pair} = ${r.rate}", color = pal.textPrimary, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                    Text("${Dates.format(r.dateEpoch)} · ${r.note}", color = pal.textSecondary, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        item { Spacer(Modifier.height(20.dp)) }
    }
}

@Composable
private fun WaterfallComposeChart(
    ingresos: Float,
    costos: Float,
    gastos: Float,
    ebitda: Float,
    tributos: Float?,
    neta: Float?,
    pal: FinPaletteSpec
) {
    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(150.dp)
    ) {
        val steps = mutableListOf(
            Triple(0f, ingresos, pal.cyan),
            Triple(ingresos, ingresos - costos, pal.amber),
            Triple(ingresos - costos, ebitda, pal.amber),
            Triple(0f, ebitda, pal.emerald)
        )
        if (tributos != null && neta != null) {
            steps += Triple(ebitda, ebitda - tributos, pal.rose)
            steps += Triple(0f, neta, if (neta >= 0f) pal.emerald else pal.rose)
        }
        val all = steps.flatMap { listOf(it.first, it.second, 0f) }
        val minV = all.minOrNull() ?: 0f
        val maxV = max(1f, all.maxOrNull() ?: 1f)
        val span = max(1f, maxV - minV)

        fun yOf(v: Float): Float = size.height - ((v - minV) / span) * (size.height - 12f) - 6f

        val colW = size.width / steps.size
        val barW = min(colW * 0.58f, 72f)
        steps.forEachIndexed { i, (a, b, col) ->
            val top = min(yOf(a), yOf(b))
            val bot = max(yOf(a), yOf(b))
            val x = i * colW + (colW - barW) / 2f
            drawRoundRect(
                color = col,
                topLeft = Offset(x, top),
                size = Size(barW, max(6f, bot - top)),
                cornerRadius = CornerRadius(10f, 10f)
            )
        }
        // Arco sutil decorativo de referencia cero
        val yZero = yOf(0f)
        drawLine(
            color = pal.border,
            start = Offset(0f, yZero),
            end = Offset(size.width, yZero),
            strokeWidth = 2f,
            cap = StrokeCap.Round
        )
    }
}
