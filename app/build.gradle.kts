import java.io.FileInputStream
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.hilt.android)
    alias(libs.plugins.ksp)
}

// Exporta los esquemas Room en cada compilación para poder versionarlos y probar upgrades.
ksp {
    arg("room.schemaLocation", "$projectDir/schemas")
}

// Firma release: variables de entorno (CI/secret store) tienen prioridad; para
// desarrollo local se acepta keystore.properties, que está excluido de Git.
// Una configuración parcial falla; el modo Play puede exigir firma incluso cuando falten secretos.
val keystorePropsFile = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) FileInputStream(keystorePropsFile).use { load(it) }
}
val uploadEnvNames = listOf(
    "NOVAGEST_UPLOAD_STORE_FILE",
    "NOVAGEST_UPLOAD_STORE_PASSWORD",
    "NOVAGEST_UPLOAD_KEY_ALIAS",
    "NOVAGEST_UPLOAD_KEY_PASSWORD"
)
val signingEnvironmentSelected = uploadEnvNames.any { !System.getenv(it).isNullOrBlank() }
fun uploadSigningValue(envName: String, propertyName: String): String? = if (signingEnvironmentSelected) {
    System.getenv(envName)?.takeIf { it.isNotBlank() }
} else {
    keystoreProps.getProperty(propertyName)?.takeIf { it.isNotBlank() }
}

val uploadStoreFile = uploadSigningValue("NOVAGEST_UPLOAD_STORE_FILE", "storeFile")
val uploadStorePassword = uploadSigningValue("NOVAGEST_UPLOAD_STORE_PASSWORD", "storePassword")
val uploadKeyAlias = uploadSigningValue("NOVAGEST_UPLOAD_KEY_ALIAS", "keyAlias")
val uploadKeyPassword = uploadSigningValue("NOVAGEST_UPLOAD_KEY_PASSWORD", "keyPassword")
val uploadStoreType = uploadSigningValue("NOVAGEST_UPLOAD_STORE_TYPE", "storeType") ?: "PKCS12"
val uploadSigningValues = listOf(uploadStoreFile, uploadStorePassword, uploadKeyAlias, uploadKeyPassword)
val uploadSigningConfigured = uploadSigningValues.any { !it.isNullOrBlank() }
require(!uploadSigningConfigured || uploadSigningValues.all { !it.isNullOrBlank() }) {
    "Firma release incompleta: configura el keystore y las cuatro variables NOVAGEST_UPLOAD_* requeridas."
}
val requireSignedRelease = System.getenv("NOVAGEST_REQUIRE_RELEASE_SIGNING") == "1"
require(!requireSignedRelease || uploadSigningConfigured) {
    "Este build exige firma release: falta la configuración NOVAGEST_UPLOAD_* del keystore."
}

android {
    namespace = "com.novagest.inventario"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.novagest.inventario"
        minSdk = 26
        targetSdk = 36
        versionCode = 7
        versionName = "1.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables.useSupportLibrary = true
    }

    signingConfigs {
        if (uploadSigningConfigured) {
            create("release") {
                val configuredStore = file(uploadStoreFile!!)
                require(configuredStore.isFile) { "No se encontró el keystore de release en la ruta configurada." }
                storeFile = configuredStore
                storeType = uploadStoreType
                storePassword = uploadStorePassword
                keyAlias = uploadKeyAlias
                keyPassword = uploadKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    packaging { resources { excludes += "/META-INF/{AL2.0,LGPL2.1}" } }
    lint {
        disable += "NullSafeMutableLiveData"
        abortOnError = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    val composeBom = platform(libs.androidx.compose.bom)
    implementation(composeBom)
    androidTestImplementation(composeBom)

    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.fragment.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)

    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.compose.foundation)
    debugImplementation(libs.androidx.compose.ui.tooling)

    implementation(libs.androidx.navigation.compose)
    // A-20 · la cámara del teléfono para el conteo físico (todo se decodifica en el equipo).
    implementation(libs.androidx.camera.core)
    implementation(libs.androidx.camera.camera2)
    implementation(libs.androidx.camera.lifecycle)
    implementation(libs.androidx.camera.view)
    implementation(libs.zxing.core)

    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.androidx.hilt.navigation.compose)
    implementation(libs.androidx.hilt.work)
    ksp(libs.androidx.hilt.compiler)

    implementation(libs.room.runtime)
    implementation(libs.sqlcipher)          // H4: BD local cifrada (SQLCipher)
    implementation(libs.sqlite.framework)   // framework SQLite (Room/androidx.sqlite)
    implementation(libs.room.ktx)
    ksp(libs.room.compiler)

    implementation(libs.androidx.datastore.preferences)
    implementation(libs.androidx.security.crypto)
    implementation(libs.androidx.biometric)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.material)

    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.truth)
    // A-16 · pruebas de interfaz que corren en un emulador (connectedDebugAndroidTest).
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.androidx.test.core)
    androidTestImplementation(libs.androidx.test.rules)
    androidTestImplementation(libs.room.testing)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
}
