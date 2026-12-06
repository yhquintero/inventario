@file:OptIn(ExperimentalMaterial3Api::class)

package com.novagest.inventario.ui.navigation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Assessment
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material3.Badge
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Badge
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItemdBox
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Surface
import androidx.compose.material3.TextButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDrawerState
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.IconButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material.icons.outlined.CloudDone
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.PointOfSale
import androidx.compose.material.icons.outlined.Timeline
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.CloudSync
import androidx.compose.runtime.collectAsState
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material.icons.outlined.Brightness6
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Backup
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.runtime.Composable
import com.novagest.inventario.ui.components.SyncHint
import com.novagest.inventario.ui.theme.CyanNeon
import com.novagest.inventario.ui.theme.VioletDeep
import com.novagest.inventario.ui.theme.nebulaBrandBrush
import com.novagest.inventario.ui.theme.nebulaIsDark
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.novagest.inventario.domain.model.Permission
import com.novagest.inventario.domain.model.Role
import com.novagest.inventario.domain.model.RolePermissions
import com.novagest.inventario.domain.model.UserAccount
import com.novagest.inventario.ui.audit.AuditScreen
import com.novagest.inventario.ui.backup.BackupScreen
import com.novagest.inventario.ui.cuadre.CuadreScreen
import com.novagest.inventario.ui.finance.FinanceScreen
import com.novagest.inventario.ui.home.HomeScreen
import com.novagest.inventario.ui.inventory.InventoryScreen
import com.novagest.inventario.ui.movements.MovementsScreen
import com.novagest.inventario.ui.reports.ReportsScreen
import com.novagest.inventario.ui.settings.SettingsScreen
import com.novagest.inventario.ui.users.UsersScreen
import kotlinx.coroutines.launch
import androidx.compose.material.icons.outlined.Check
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue

sealed class Dest(val route: String, val label: String, val icon: ImageVector, val permission: Permission? = null) {
    data object Home : Dest("home", "Inicio", Icons.Outlined.Home)
    data object Inventory : Dest("inventory", "Inventario", Icons.Outlined.Inventory2, Permission.INVENTORY_VIEW)
    data object Movements : Dest("movements", "Movimientos", Icons.Outlined.SwapHoriz, Permission.MOVEMENT_VIEW)
    data object Reports : Dest("reports", "Reportes", Icons.Outlined.Assessment, Permission.REPORTS_VIEW)
    data object Cuadre : Dest("cuadre", "Cuadre", Icons.Outlined.ReceiptLong, Permission.CUADRE_VIEW)
    data object Finance : Dest("finance", "Finanzas", Icons.Outlined.AccountBalance, Permission.REPORTS_FINANCIAL)
    data object Users : Dest("users", "Usuarios", Icons.Outlined.People, Permission.USERS_VIEW)
    data object Audit : Dest("audit", "Auditoría", Icons.Outlined.History, Permission.AUDIT_VIEW)
    data object Backup : Dest("backup", "Copias", Icons.Outlined.Backup, Permission.BACKUP_MANAGE)
    data object Settings : Dest("settings", "Ajustes", Icons.Outlined.Settings)
    data object Pos : Dest("pos", "Vender", Icons.Outlined.PointOfSale, Permission.MOVEMENT_CREATE)
    data object Trash : Dest("trash", "Papelera", Icons.Outlined.DeleteOutline, Permission.TRASH_VIEW)
    data object History : Dest("history", "Historial precios", Icons.Outlined.Timeline, Permission.HISTORY_VIEW)
    data object Customers : Dest("customers", "Clientes y fiados", Icons.Outlined.People, Permission.CUSTOMER_VIEW)
    data object Ipv : Dest("ipv", "Fichas · IPV", Icons.Outlined.Assessment, Permission.IPV_VIEW)
    data object Conteo : Dest("conteo", "Conteo físico", Icons.Outlined.Inventory2, Permission.INVENTORY_EDIT)
}

private val bottom = listOf(Dest.Home, Dest.Pos, Dest.Inventory, Dest.Movements)
private val drawer = listOf(Dest.Conteo, Dest.Reports, Dest.History, Dest.Trash, Dest.Cuadre, Dest.Finance, Dest.Customers, Dest.Users, Dest.Audit, Dest.Backup, Dest.Settings)

@OptIn(ExperimentalMaterial3Api::class)
@dagger.hilt.android.lifecycle.HiltViewModel
class SyncStatusViewModel @javax.inject.Inject constructor(val sync: com.novagest.inventario.data.sync.SyncManager) : androidx.lifecycle.ViewModel()

@Composable
fun AppShell(
    user: UserAccount,
    themeMode: String,
    onToggleTheme: () -> Unit,
    onLogout: () -> Unit,
    /** V-07: paleta de la casa elegida (nebula, quantum, aurora, obsidian, crystal). */
    palette: String = "nebula",
    onPickPalette: (String) -> Unit = {}
) {
    var paletteMenu by remember { mutableStateOf(false) }
    val nav = rememberNavController()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val back by nav.currentBackStackEntryAsState()
    val current = back?.destination?.route

    // Barra inferior y encabezado aclopados al tema Nebula (claro/oscuro).
    val dark = nebulaIsDark()
    val barContainer = if (dark) Color(0xFF0D1230) else Color(0xFFFBFBFF)
    val drawerAccent = if (dark) CyanNeon else VioletDeep
    val itemIndicator = if (dark) Color(0x2E22D3EE) else Color(0xFFE7E6FF)
    val itemMuted = if (dark) Color(0xFF8A93BC) else Color(0xFF5D6B8A)
    val drawerHeader = if (dark)
        Brush.linearGradient(listOf(Color(0xFF171038), Color(0xFF101E42)))
    else
        Brush.linearGradient(listOf(Color(0xFFEFEEFF), Color(0xFFE3F6FF)))

    fun allowed(d: Dest) = d.permission == null || RolePermissions.can(user.role, d.permission)
    val syncVm: SyncStatusViewModel = androidx.hilt.navigation.compose.hiltViewModel()
    val sync by syncVm.sync.status.collectAsState()
    val snackbar = androidx.compose.runtime.remember { androidx.compose.material3.SnackbarHostState() }
    androidx.compose.runtime.LaunchedEffect(sync.message) {
        sync.message?.takeIf { !it.startsWith("Datos al día") && !it.startsWith("Guardado") }?.let { snackbar.showSnackbar(it) }
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            // El menú tiene 15 entradas: en un teléfono no caben en una sola pantalla.
            // Sin desplazamiento, Ajustes y «Cerrar sesión» quedaban fuera de alcance.
            ModalDrawerSheet(Modifier.verticalScroll(rememberScrollState())) {
                // Cabecera Nebula: degradado índigo → cian, monograma y lema.
                androidx.compose.foundation.layout.Box(
                    Modifier
                        .fillMaxWidth()
                        .background(drawerHeader)
                        .padding(horizontal = 24.dp, vertical = 22.dp)
                ) {
                    androidx.compose.foundation.layout.Column {
                        androidx.compose.material3.Text(
                            "NovaGest",
                            style = androidx.compose.material3.MaterialTheme.typography.titleLarge.copy(
                                brush = nebulaBrandBrush(),
                                fontWeight = FontWeight.Bold,
                                letterSpacing = 3.sp
                            )
                        )
                        androidx.compose.material3.Text(
                            "GESTIONA · CRECE · AVANZA",
                            color = drawerAccent,
                            style = androidx.compose.material3.MaterialTheme.typography.labelSmall
                        )
                        androidx.compose.foundation.layout.Spacer(Modifier.padding(6.dp))
                        androidx.compose.material3.Text(
                            "${user.displayName} · ${user.role.label}",
                            color = androidx.compose.material3.MaterialTheme.colorScheme.onSurfaceVariant,
                            style = androidx.compose.material3.MaterialTheme.typography.labelLarge
                        )
                    }
                }
                androidx.compose.foundation.layout.Spacer(Modifier.padding(4.dp))
                (bottom + drawer).filter(::allowed).forEach { d ->
                    NavigationDrawerItem(
                        label = { Text(d.label) },
                        selected = current == d.route,
                        icon = { Icon(d.icon, d.label) },
                        colors = NavigationDrawerItemDefaults.colors(
                            selectedContainerColor = itemIndicator,
                            selectedIconColor = drawerAccent,
                            selectedTextColor = drawerAccent,
                            unselectedIconColor = itemMuted,
                            unselectedTextColor = androidx.compose.material3.MaterialTheme.colorScheme.onSurface
                        ),
                        onClick = {
                            nav.navigate(d.route) {
                                popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                            scope.launch { drawerState.close() }
                        }
                    )
                }
                NavigationDrawerItem(
                    label = { Text("Cerrar sesión") },
                    selected = false,
                    icon = { Icon(Icons.Outlined.Logout, null) },
                    onClick = onLogout
                )
            }
        }
    ) {
        Scaffold(
            snackbarHost = { androidx.compose.material3.SnackbarHost(snackbar) },
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = barContainer),
                    title = {
                        Text(
                            "NovaGest",
                            style = androidx.compose.material3.MaterialTheme.typography.titleLarge.copy(
                                brush = nebulaBrandBrush(),
                                fontWeight = FontWeight.Bold,
                                letterSpacing = 2.6.sp
                            )
                        )
                    },
                    navigationIcon = {
                        IconButton(onClick = { scope.launch { drawerState.open() } }) {
                            Icon(Icons.Outlined.Menu, "Menú")
                        }
                    },
                    actions = {
                        if (syncVm.sync.server().isNotBlank()) {
                            // A-17: la nube lleva una insignia con los cambios sin subir.
                            val pendingBadge = SyncHint.badge(sync.pending, sync.connected, sync.busy)
                            IconButton(onClick = { syncVm.sync.syncNow() }) {
                                BadgedBox(
                                    badge = {
                                        if (pendingBadge > 0) {
                                            Badge { Text(pendingBadge.coerceAtMost(99).toString()) }
                                        }
                                    }
                                ) {
                                    Icon(
                                        when {
                                            !sync.connected -> Icons.Outlined.CloudOff
                                            sync.busy -> Icons.Outlined.CloudSync
                                            else -> Icons.Outlined.CloudDone
                                        },
                                        SyncHint.iconLabel(sync.connected, sync.busy, sync.pending)
                                    )
                                }
                            }
                        }
                        IconButton(onClick = onToggleTheme) { Icon(Icons.Outlined.Brightness6, "Tema") }
                        // V-07: el icono de la paleta abre la lista de las cinco con sus colores.
                        Box {
                            IconButton(onClick = { paletteMenu = true }) {
                                Text(com.novagest.inventario.ui.theme.NovaPalette.from(palette).icon, fontSize = 18.sp)
                            }
                            DropdownMenu(expanded = paletteMenu, onDismissRequest = { paletteMenu = false }) {
                                com.novagest.inventario.ui.theme.NovaPalette.entries.forEach { opcion ->
                                    DropdownMenuItem(
                                        text = { Text("${opcion.icon}  ${opcion.label}") },
                                        trailingIcon = {
                                            if (com.novagest.inventario.ui.theme.NovaPalette.from(palette) == opcion) {
                                                Icon(Icons.Outlined.Check, "Elegida")
                                            }
                                        },
                                        onClick = {
                                            onPickPalette(opcion.id)
                                            paletteMenu = false
                                        }
                                    )
                                }
                            }
                        }
                    }
                )
            },
            bottomBar = {
                NavigationBar(containerColor = barContainer, tonalElevation = 0.dp) {
                    bottom.filter(::allowed).forEach { d ->
                        NavigationBarItem(
                            selected = current == d.route,
                            colors = androidx.compose.material3.NavigationBarItemDefaults.colors(
                                selectedIconColor = drawerAccent,
                                selectedTextColor = drawerAccent,
                                unselectedIconColor = itemMuted,
                                unselectedTextColor = itemMuted,
                                indicatorColor = itemIndicator
                            ),
                            onClick = {
                                nav.navigate(d.route) {
                                    popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = { Icon(d.icon, d.label) },
                            label = {
                                // «Movimientos» no cabe en un cuarto de pantalla con la fuente
                                // del sistema al 130 %: se abrevia y no se parte en dos líneas.
                                Text(
                                    if (d == Dest.Movements) "Movs." else d.label,
                                    maxLines = 1,
                                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
                                )
                            }
                        )
                    }
                }
            }
        ) { padding ->
            // consumeWindowInsets: las pantallas que traen su propio Scaffold (Inventario,
            // Movimientos, Usuarios…) no deben volver a reservar las barras del sistema.
            // Ya las aplicó este Scaffold y, sin esto, dejaban una franja vacía arriba.
            Column(Modifier.padding(padding).consumeWindowInsets(padding)) {
                // Aviso persistente: un snackbar desaparece y el usuario sigue sin guardar.
                if ((sync.offline || sync.pending > 0) && syncVm.sync.server().isNotBlank()) {
                    OfflineBanner(sync.pending, sync.retryIn, onRetry = { syncVm.sync.syncNow() })
                }
                NavHost(
                    nav,
                    startDestination = Dest.Home.route,
                    modifier = Modifier.weight(1f)
                ) {
                    composable(Dest.Home.route) { HomeScreen(user) }
                    composable(Dest.Inventory.route) { InventoryScreen(user) }
                    composable(Dest.Movements.route) { MovementsScreen(user) }
                    composable(Dest.Reports.route) { ReportsScreen(user) }
                    composable(Dest.Cuadre.route) { CuadreScreen(user) }
                    composable(Dest.Finance.route) { FinanceScreen(user) }
                    composable(Dest.Users.route) { UsersScreen(user) }
                    composable(Dest.Audit.route) { AuditScreen() }
                    composable(Dest.Backup.route) { BackupScreen(user) }
                    composable(Dest.Settings.route) { SettingsScreen(user, themeMode) }
                    composable(Dest.Pos.route) { com.novagest.inventario.ui.pos.PosScreen(user) }
                    composable(Dest.Trash.route) { com.novagest.inventario.ui.trash.TrashScreen(user) }
                    composable(Dest.History.route) { com.novagest.inventario.ui.history.PriceHistoryScreen() }
                    composable(Dest.Customers.route) { com.novagest.inventario.ui.customers.CustomersScreen(user) }
                    composable(Dest.Ipv.route) { com.novagest.inventario.ui.ipv.IpvScreen(user) }
                    composable(Dest.Conteo.route) { com.novagest.inventario.ui.count.ConteoScreen(user) }
                }
            }
        }
    }
}

/** Franja de «sin conexión» con reintento manual, visible mientras la última llamada falle. */
@Composable
private fun OfflineBanner(pending: Int = 0, retryIn: Long = 0, onRetry: () -> Unit) {
    Surface(
        color = MaterialTheme.colorScheme.errorContainer,
        contentColor = MaterialTheme.colorScheme.onErrorContainer
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                SyncHint.banner(pending, retryIn, offline = true),
                modifier = Modifier.weight(1f),
                style = MaterialTheme.typography.bodySmall
            )
            TextButton(onClick = onRetry) {
                Text(SyncHint.actionLabel(pending), style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}
