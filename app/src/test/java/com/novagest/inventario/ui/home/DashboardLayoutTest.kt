package com.novagest.inventario.ui.home

import org.junit.Assert.assertEquals
import org.junit.Test

class DashboardLayoutTest {
    @Test fun respectsPhonesTabletsAndLargeType() {
        assertEquals(1, dashboardColumns(320f, 1f))
        assertEquals(2, dashboardColumns(390f, 1f))
        assertEquals(4, dashboardColumns(800f, 1f))
        assertEquals(1, dashboardColumns(800f, 1.3f))
        assertEquals(1, dashboardColumns(Float.NaN, 1f))
    }
}
