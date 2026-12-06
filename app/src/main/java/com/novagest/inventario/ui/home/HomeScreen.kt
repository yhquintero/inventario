package com.novagest.inventario.ui.home

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.novagest.inventario.data.printer.BluetoothPrinter
import com.novagest.inventario.data.printer.EscPos
import com.novagest.inventario.data.repository.CuadreRepository
import com.novagest.inventario.data.repository.MovementRepository
import com.novagest.inventario.data.repository.ProductRepository
import com.novagest.inventario.domain.model.MovementType
import com.novagest.inventario.domain.model.Permission
import com.novagest.inventario.domain.model.RolePermissions
import com.novagest.inventario.domain.model.UserAccount
import com.novagest.inventario.domain.usecase.CuadreCalculator
import com.novagest.inventario.ui.components.GradientLinearProgress
import com.novagest.inventario.ui.components.KpiCard
import com.novagest.inventario.ui.components.SalesLineChart
import com.novagest.inventario.ui.components.ScrollToTopFab
import com.novagest.inventario.ui.theme.NovaPalette
import com.novagest.inventario.ui.components.SectionTitle
import com.novagest.inventario.util.Dates
import com.novagest.inventario.util.Money
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import javax.inject.Inject
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.PointOfSale
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.WarningAmber

@HiltViewModel
class HomeViewModel @Inject constructor(
    products: ProductRepository,
    movements: MovementRepository,
    private val cuadreRepo: CuadreRepository,
    private val printer: BluetoothPrinter
) : ViewModel() {

    /** Respuesta de la reimpresión para mostrarla en la pantalla (A-15). */
    var printMessage by mutableStateOf<String?>(null)
        private set

    /** ¿Hay un ticket guardado del que sacar otra copia? */
    fun hasLastTicket(): Boolean = printer.lastTicket() != null

    /** Reimprime el último ticket con la impresora y el ancho de Ajustes. */
    fun reprintLast() {
        val ticket = printer.lastTicket() ?: run {
            printMessage = "Todavía no se ha impreso ningún ticket en este teléfono."
            return
        }
        viewModelScope.launch {
            printMessage = printer.print(printer.savedAddress, EscPos.build(ticket))
                ?: "🖨 Ticket reenviado a la impresora (${ticket.width.label})"
        }
    }

    val products = products.observe().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val low = products.observeLowStock().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val movements = movements.observe().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
}

@Composable
fun HomeScreen(
    user: UserAccount,
    paletteId: String = "nebula",
    themeMode: String = "system",
    onOpenFinance: () -> Unit = {},
    vm: HomeViewModel = hiltViewModel()
) {
    val products by vm.products.collectAsState()
    val low by vm.low.collectAsState()
    val movs by vm.movements.collectAsState()
    val today = Dates.startOfDay(LocalDate.now())
    val todayMovs = movs.filter { it.dateEpoch == today }
    val ventas = todayMovs.filter { it.type == MovementType.VENTA }.sumOf { it.importeUsd }
    val unidades = todayMovs.filter { it.type == MovementType.VENTA }.sumOf { it.quantity }
    val valorInventario = products.sumOf { it.stockActual * it.precioVentaUsd }
    // A-15: reimprimir exige el mismo permiso de Bluetooth que imprimir.
    val context = LocalContext.current
    val blePermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) vm.reprintLast()
    }
    val doReprint: () -> Unit = {
        val needs = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
        if (needs) blePermission.launch(Manifest.permission.BLUETOOTH_CONNECT) else vm.reprintLast()
    }
    val saludo = when (java.time.LocalTime.now().hour) {
        in 5..11 -> "Buenos días"
        in 12..18 -> "Buenas tardes"
        else -> "Buenas noches"
    }

    val listState = rememberLazyListState()

    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                val bannerShape = RoundedCornerShape(20.dp)
                Box(
                    Modifier
                        .fillMaxWidth()
                        .clip(bannerShape)
                        .background(
                            Brush.linearGradient(
                                listOf(
                                    MaterialTheme.colorScheme.primary.copy(alpha = 0.16f),
                                    MaterialTheme.colorScheme.secondary.copy(alpha = 0.12f)
                                )
                            )
                        )
                        .border(
                            1.dp,
                            Brush.linearGradient(
                                listOf(
                                    MaterialTheme.colorScheme.primary.copy(alpha = 0.45f),
                                    MaterialTheme.colorScheme.secondary.copy(alpha = 0.25f)
                                )
                            ),
                            bannerShape
                        )
                        .padding(16.dp)
                ) {
                    Column {
                        Text(
                            "NOVAGEST · ${NovaPalette.from(paletteId).icon} ${NovaPalette.from(paletteId).label}",
                            color = MaterialTheme.colorScheme.secondary,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(Modifier.height(4.dp))
                        Text("$saludo, ${user.displayName.split(" ").first()}", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                        Text("Hoy es ${Dates.formatLong(today)}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "Paleta ${NovaPalette.from(paletteId).label} · Modo ${when (themeMode) { "light" -> "Claro"; "dark" -> "Oscuro"; else -> "Automático" }}",
                            color = MaterialTheme.colorScheme.tertiary,
                            style = MaterialTheme.typography.labelLarge
                        )
                    }
                }
            }
        if (RolePermissions.can(user.role, Permission.REPORTS_FINANCIAL)) {
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
                ) {
                    Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                        Text("🏦 Importador Transfermóvil", color = MaterialTheme.colorScheme.onPrimaryContainer, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(
                            "En Finanzas encontrarás «Cuentas Transfermóvil · Importar / Exportar». Requiere permiso de edición financiera y conexión al servidor.",
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            style = MaterialTheme.typography.bodySmall
                        )
                        Button(
                            onClick = onOpenFinance,
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary)
                        ) { Text("Abrir Finanzas") }
                    }
                }
            }
        }
        item {
            OverviewKpis(ventas, unidades, valorInventario, products.size, todayMovs.size, low.size)
        }
        item {
            // A-15: segunda copia del último ticket sin volver a Venta rápida.
            if (vm.hasLastTicket()) {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Último ticket", style = MaterialTheme.typography.titleMedium)
                        Text(
                            "Se estropeó el papel o el cliente lo quiere otra vez: sale una copia con la misma impresora.",
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodySmall
                        )
                        Button(onClick = doReprint, modifier = Modifier.fillMaxWidth()) {
                            Text("🧾 Reimprimir último ticket")
                        }
                        vm.printMessage?.let { Text(it, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall) }
                    }
                }
            }
        }
        item {
            SectionTitle("Ventas · últimos 30 días")
            val hoy = LocalDate.now()
            val days = remember(movs) { (29 downTo 0).map { hoy.minusDays(it.toLong()) } }
            val series = remember(movs) {
                val byDay = movs.filter { it.type == MovementType.VENTA }
                    .groupBy { Dates.toLocalDate(it.dateEpoch) }
                    .mapValues { (_, list) -> list.sumOf { m -> m.importeUsd } }
                days.map { (byDay[it] ?: 0.0).toFloat() }
            }
            val labels = remember(movs) { days.map { it.format(DateTimeFormatter.ofPattern("dd/MM")) } }
            if (series.all { it <= 0f }) {
                Text("Aún no hay ventas en el último mes: la curva se dibujará sola con el primer cobro.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                SalesLineChart(series, labels, Modifier.fillMaxWidth())
            }
        }
        item { SectionTitle("Alertas de stock") }
        if (low.isEmpty()) item { Text("Todo el inventario está por encima del mínimo.") }
        items(low.take(12), key = { it.id }) { p ->
            Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                Text(p.name, style = MaterialTheme.typography.titleMedium)
                Text("Stock ${Money.qty(p.stockActual)} · mínimo ${Money.qty(p.minStock)}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                val frac = if (p.minStock <= 0) 1f else (p.stockActual / (p.minStock * 3)).toFloat().coerceIn(0f, 1f)
                GradientLinearProgress(
                    progress = frac,
                    modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                    start = if (p.stockActual <= 0) MaterialTheme.colorScheme.error else if (frac < 0.5f) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.tertiary,
                    end = if (p.stockActual <= 0) MaterialTheme.colorScheme.error else if (frac < 0.5f) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.secondary
                )
            }
        }
        item { SectionTitle("Últimos movimientos") }
        items(movs.take(10), key = { it.id }) { m ->
            val typeColor = when (m.type) {
                MovementType.VENTA -> MaterialTheme.colorScheme.primary
                MovementType.ENTRADA -> MaterialTheme.colorScheme.tertiary
                else -> MaterialTheme.colorScheme.error
            }
            Column(Modifier.padding(vertical = 4.dp)) {
                Text("${m.type.name} · ${m.productName}", style = MaterialTheme.typography.titleMedium, color = typeColor)
                Text("${Money.qty(m.quantity)} · ${Money.usd(m.importeUsd)} · ${m.center.name} · ${Dates.format(m.dateEpoch)}", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
        ScrollToTopFab(
            listState = listState,
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp)
        )
    }
}


private data class OverviewMetric(
    val title: String, val value: String, val detail: String,
    val tone: Color, val icon: ImageVector
)

/** Adaptive cards: one column for narrow/large-type phones, four for tablets. */
@Composable
private fun OverviewKpis(sales: Double, units: Double, inventory: Double, products: Int, movements: Int, lowStock: Int) {
    val colors = MaterialTheme.colorScheme
    val metrics = listOf(
        OverviewMetric("Ventas de hoy", Money.usd(sales), "${Money.qty(units)} uds.", colors.tertiary, Icons.Outlined.PointOfSale),
        OverviewMetric("Inventario", Money.usd(inventory), "$products productos · valor a precio de venta", colors.primary, Icons.Outlined.Inventory2),
        OverviewMetric("Movimientos hoy", movements.toString(), "Venta / entrada / salida", colors.secondary, Icons.Outlined.SwapHoriz),
        OverviewMetric("Stock bajo", lowStock.toString(), if (lowStock == 0) "Todo cubierto" else "Requieren reposición", if (lowStock == 0) colors.tertiary else colors.error, if (lowStock == 0) Icons.Outlined.CheckCircle else Icons.Outlined.WarningAmber)
    )
    val fontScale = LocalDensity.current.fontScale
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = dashboardColumns(maxWidth.value, fontScale)
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            metrics.chunked(columns).forEach { group ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    group.forEach { metric ->
                        KpiCard(metric.title, metric.value, metric.detail, Modifier.weight(1f), metric.tone, icon = metric.icon)
                    }
                }
            }
        }
    }
}
