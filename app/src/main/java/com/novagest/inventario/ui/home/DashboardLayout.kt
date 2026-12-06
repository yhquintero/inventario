package com.novagest.inventario.ui.home

/** Width is the usable content width, not the physical screen width. */
internal fun dashboardColumns(widthDp: Float, fontScale: Float): Int = when {
    !widthDp.isFinite() || !fontScale.isFinite() || widthDp < 360f || fontScale >= 1.3f -> 1
    widthDp >= 720f -> 4
    else -> 2
}
