package com.novagest.inventario.ui.finance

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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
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
import com.novagest.inventario.util.Dates
import com.novagest.inventario.util.Money
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import org.json.JSONObject
import javax.inject.Inject
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

data class FinPaletteSpec(
    val id: String,
    val label: String,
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

private val FIN_PALETTES = listOf(
    FinPaletteSpec("quantum", "Quantum", Color(0xFF070B1E), Color(0xFF0E1634), Color(0xFF121C3E), Color(0xFF2B4378), Color(0xFF00F0FF), Color(0xFF00FFA3), Color(0xFFFBBF24), Color(0xFFFF2E93), Color(0xFFF1F5FF), Color(0xFF98A8D4)),
    FinPaletteSpec("aurora", "Aurora", Color(0xFF041418), Color(0xFF09252B), Color(0xFF0E3038), Color(0xFF1F6F66), Color(0xFF2DD4BF), Color(0xFF10F5A0), Color(0xFFFACC15), Color(0xFFFB7185), Color(0xFFECFEFF), Color(0xFF99D6CE)),
    FinPaletteSpec("obsidian", "Obsidian", Color(0xFF0E0D12), Color(0xFF17141F), Color(0xFF1F1B29), Color(0xFF6B5326), Color(0xFFF5C451), Color(0xFF34D399), Color(0xFFF59E0B), Color(0xFFF43F5E), Color(0xFFFAF7F0), Color(0xFFBDB5A6)),
    FinPaletteSpec("crystal", "Crystal", Color(0xFFF3F7FD), Color(0xFFE6EEF9), Color(0xFFFFFFFF), Color(0xFFCBD8EE), Color(0xFF0284C7), Color(0xFF059669), Color(0xFFD97706), Color(0xFFE11D48), Color(0xFF0F172A), Color(0xFF475569))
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
    val impuestoEstimado: Double = 0.0,
    val utilidadLibre: Double = 0.0,
    val totalActivos: Double = 0.0,
    val totalPasivos: Double = 0.0,
    val totalPatrimonio: Double = 0.0,
    val efectivoFinal: Double = 0.0,
    val bancarizacionPct: Double = 0.0,
    val onatTotalCup: Double = 0.0,
    val niifTotalUsd: Double = 0.0,
    val selloAlg: String = "",
    val selloHash: String = "",
    val feedback: String? = null
)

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
                impuestoEstimado = er.optDouble("impuesto_utilidades_estimado", 0.0),
                utilidadLibre = er.optDouble("utilidad_despues_impuestos", 0.0),
                totalActivos = bg.optDouble("total_activos", 0.0),
                totalPasivos = bg.optDouble("total_pasivos", 0.0),
                totalPatrimonio = bg.optDouble("total_patrimonio", 0.0),
                efectivoFinal = fe.optDouble("efectivo_final", 0.0),
                bancarizacionPct = fe.optDouble("indice_bancarizacion_pct", 0.0),
                onatTotalCup = onat.optDouble("total_cup", 0.0),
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
fun FinanceScreen(user: UserAccount, vm: FinanceViewModel = hiltViewModel()) {
    val movs by vm.movs.collectAsState()
    val rates by vm.rates.collectAsState()
    val cuadres by vm.cuadres.collectAsState()
    val remote by vm.remote.collectAsState()

    LaunchedEffect(Unit) { vm.refreshRemoteDossier() }

    val canFinanceEdit = RolePermissions.can(user.role, Permission.FINANCE_EDIT)
    val canRateEdit = RolePermissions.can(user.role, Permission.EXCHANGE_EDIT)

    var paletteId by remember { mutableStateOf("quantum") }
    val pal = FIN_PALETTES.firstOrNull { it.id == paletteId } ?: FIN_PALETTES.first()
    var activeTab by remember { mutableStateOf("cockpit") }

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
    val trib = if (remote.loaded) remote.impuestoEstimado else max(0.0, ebitda * 0.35)
    val neta = if (remote.loaded) remote.utilidadLibre else (ebitda - trib)

    var simVolPct by remember { mutableFloatStateOf(0f) }
    var pair by remember { mutableStateOf("CUP/USD") }
    var rateText by remember { mutableStateOf("") }

    // Estado captura guiada
    var smartTemplate by remember { mutableStateOf("venta_contado") }
    var smartChannel by remember { mutableStateOf("banco") }
    var smartAmount by remember { mutableStateOf("") }
    var smartDesc by remember { mutableStateOf("") }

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
                            "⚡ NEBULA QUANTUM COCKPIT · ${remote.marco}",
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
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        FIN_PALETTES.forEach { p ->
                            FilterChip(
                                selected = p.id == pal.id,
                                onClick = { paletteId = p.id },
                                label = { Text(p.label) }
                            )
                        }
                    }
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

        if (activeTab == "cockpit") {
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiCard("Ingresos", Money.usd(ing), "NIIF 15 · NCIF", Modifier.weight(1f), tone = pal.cyan, icon = Icons.Outlined.PointOfSale)
                    KpiCard("EBITDA", Money.usd(ebitda), if (ing > 0) "${String.format("%.1f", (ebitda / ing) * 100)}%" else "—", Modifier.weight(1f), tone = pal.emerald, icon = Icons.Outlined.AutoGraph)
                }
            }
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiCard("Utilidad Libre", Money.usd(neta), "Después de tributos", Modifier.weight(1f), tone = if (neta >= 0) pal.emerald else pal.rose, icon = Icons.Outlined.AccountBalance)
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
                            tributos = trib.toFloat(),
                            neta = neta.toFloat(),
                            pal = pal
                        )
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            listOf("Ingresos", "-Costos", "-Gastos", "EBITDA", "-Trib.", "Neta").forEach { lbl ->
                                Text(lbl, color = pal.textSecondary, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
            }

            // Simulador What-If táctil
            item {
                val factor = 1.0 + (simVolPct / 100.0)
                val simNeta = (ing * factor) - (cos * factor) - gas - max(0.0, ((ing - cos) * factor - gas) * 0.35)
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
                            "Utilidad Libre Proyectada: ${Money.usd(simNeta)} (${Money.cup(simNeta * tasaActual)})",
                            color = if (simNeta >= 0) pal.emerald else pal.rose,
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
                        Text("• Total Estimado ONAT (CUP): ${Money.cup(remote.onatTotalCup)}", color = pal.textPrimary, fontFamily = FontFamily.Monospace)
                        Text("• Total Compromiso NIIF / IVA (USD): ${Money.usd(remote.niifTotalUsd)}", color = pal.textPrimary, fontFamily = FontFamily.Monospace)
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
    tributos: Float,
    neta: Float,
    pal: FinPaletteSpec
) {
    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(150.dp)
    ) {
        val steps = listOf(
            Triple(0f, ingresos, pal.cyan),
            Triple(ingresos, ingresos - costos, pal.amber),
            Triple(ingresos - costos, ebitda, pal.amber),
            Triple(0f, ebitda, pal.emerald),
            Triple(ebitda, neta, pal.rose),
            Triple(0f, neta, if (neta >= 0f) pal.emerald else pal.rose)
        )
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
