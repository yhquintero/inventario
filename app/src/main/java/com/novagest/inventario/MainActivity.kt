package com.novagest.inventario

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.fragment.app.FragmentActivity
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.lifecycleScope
import com.novagest.inventario.data.repository.SettingsRepository
import com.novagest.inventario.ui.auth.AuthViewModel
import com.novagest.inventario.ui.auth.LoginScreen
import com.novagest.inventario.ui.license.LicenseScreen
import com.novagest.inventario.ui.license.LicenseViewModel
import com.novagest.inventario.ui.navigation.AppShell
import com.novagest.inventario.ui.theme.NovaGestTheme
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : FragmentActivity() {

    @Inject
    lateinit var settingsRepository: SettingsRepository

    @Inject
    lateinit var appLock: com.novagest.inventario.security.AppLock

    /** A-04: deja preparado el resumen del widget de inicio al abrir la app. */
    @Inject
    lateinit var widgetUpdater: com.novagest.inventario.widget.WidgetUpdater

    override fun onCreate(savedInstanceState: Bundle?) {
        // Pantalla de arranque Nebula (Android 12+): fondo noche + monograma.
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // H5 (auditoría 2026): aviso si el dispositivo está rooteado (datos locales en riesgo).
        if (com.novagest.inventario.security.RootDetection.esDispositivoComprometido(packageManager)) {
            android.util.Log.w("SEGURIDAD", "Dispositivo rooteado detectado: los datos locales pueden ser legibles por terceros.")
        }
        // A-04: el widget no puede consultar la base de datos al dibujarse; la app le deja
        // el resumen listo en segundo plano (no bloquea la pantalla de entrada).
        lifecycleScope.launch { widgetUpdater.actualizar() }
        val onboardingPrefs = getSharedPreferences("novagest_onboarding", MODE_PRIVATE) // nosec: bandera de UI, sin datos
        setContent {
            AskNotificationPermissionOnce()
            val auth: AuthViewModel = hiltViewModel()
            val licenseVm: LicenseViewModel = hiltViewModel()
            val authState by auth.state.collectAsState()
            val licenseState by licenseVm.state.collectAsState()
            var theme by remember { mutableStateOf("system") }
            // V-07: la paleta es una preferencia de interfaz y se guarda en este equipo
            // (SharedPreferences), igual que la bandera del onboarding: sin migración de
            // esquema y disponible antes de que exista la base de datos.
            val palettePrefs = remember { getSharedPreferences("novagest_paleta", MODE_PRIVATE) } // nosec: preferencia de color, sin datos
            var palette by remember { mutableStateOf(palettePrefs.getString("id", "nebula") ?: "nebula") }
            var licenseOk by remember { mutableStateOf(false) }
            var onboardingDone by remember { mutableStateOf(onboardingPrefs.getBoolean("done", false)) }
            // Bloqueo al abrir: si está activo, la sesión restaurada pide huella antes de entrar.
            var unlocked by remember { mutableStateOf(!appLock.enabled) }

            // El tema elegido se guarda en los ajustes y sobrevive al reinicio de la app:
            // se lee de la base de datos al abrir y se aplica al instante si cambia.
            LaunchedEffect(Unit) {
                settingsRepository.observe().collect { settings ->
                    if (settings != null) theme = settings.theme
                }
            }

            val applyTheme: (String) -> Unit = { next ->
                theme = next
                lifecycleScope.launch {
                    settingsRepository.save(settingsRepository.get().copy(theme = next))
                }
            }

            // Si hay licencia válida en caché y es permanente o no expiró, permite pasar rápido
            // Pero siempre se verifica contra servidor en el ViewModel

            // Cambiar la paleta sin tocar el modo (y viceversa): cada eje se guarda aparte.
            val applyPalette: (String) -> Unit = { next ->
                val limpia = next.lowercase()
                if (limpia in listOf("nebula", "quantum", "aurora", "obsidian", "crystal")) {
                    palette = limpia
                    palettePrefs.edit().putString("id", limpia).apply()
                }
            }

            NovaGestTheme(theme, palette) {
                if (!onboardingDone) {
                    // Bienvenida Nebula: se muestra una sola vez por instalación.
                    com.novagest.inventario.ui.onboarding.OnboardingScreen(onDone = {
                        onboardingPrefs.edit().putBoolean("done", true).apply()
                        onboardingDone = true
                    })
                } else if (!licenseOk && licenseState.status?.valid != true) {
                    LicenseScreen(licenseVm) {
                        licenseOk = true
                    }
                } else {
                    val user = authState.user
                    if (user == null) {
                        // Al entrar con usuario y contraseña ya está autenticado: no se le
                        // vuelve a pedir la huella en la misma sesión.
                        LoginScreen(auth) { unlocked = true }
                    } else if (licenseState.status?.valid == false) {
                        licenseOk = false
                    } else if (!unlocked) {
                        com.novagest.inventario.ui.auth.LockScreen(
                            onUnlocked = { unlocked = true },
                            onUsePassword = {
                                unlocked = true
                                auth.logout()
                            }
                        )
                    } else {
                        AppShell(
                            user = user,
                            themeMode = theme,
                            palette = palette,
                            onPickPalette = applyPalette,
                            onToggleTheme = {
                                applyTheme(
                                    when (theme) {
                                        "light" -> "dark"
                                        "dark" -> "system"
                                        else -> "light"
                                    }
                                )
                            },
                            onLogout = { auth.logout() }
                        )
                    }
                }
            }
        }
    }
}

/**
 * Android 13+ exige pedir el permiso de notificaciones en ejecución. Sin esto la app
 * declaraba POST_NOTIFICATIONS pero nunca lo solicitaba, así que el aviso de la copia
 * de seguridad diaria no llegaba a mostrarse nunca.
 */
@androidx.compose.runtime.Composable
private fun AskNotificationPermissionOnce() {
    if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.TIRAMISU) return
    val context = androidx.compose.ui.platform.LocalContext.current
    val launcher = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.RequestPermission()
    ) { /* si lo deniega, la app sigue funcionando; se puede cambiar en Ajustes del sistema */ }
    LaunchedEffect(Unit) {
        val granted = androidx.core.content.ContextCompat.checkSelfPermission(
            context, android.Manifest.permission.POST_NOTIFICATIONS
        ) == android.content.pm.PackageManager.PERMISSION_GRANTED
        if (!granted) launcher.launch(android.Manifest.permission.POST_NOTIFICATIONS)
    }
}
