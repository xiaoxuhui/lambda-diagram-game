package com.xiaoxuhui.lambda

import org.junit.Assert.*
import org.junit.Test

class AssetNavigationTest {
    @Test fun onlyBundledPagesStayInTheWebView() {
        val domain = "appassets.androidplatform.net"
        val routes = AssetNavigation(domain, "lambda-lab.html", listOf("0.5.1.html", "0.7.2.html", "notes.html"))
        assertTrue(routes.accepts("https", domain, "/assets/lambda-lab.html"))
        assertTrue(routes.accepts("https", domain, "/assets/versions/0.5.1.html"))
        assertTrue(routes.accepts("https", domain, "/assets/versions/0.7.2.html"))
        assertFalse(routes.accepts("https", domain, "/assets/versions/0.5.2.html"))
        assertFalse(routes.accepts("https", domain, "/assets/versions/notes.html"))
        assertFalse(routes.accepts("http", domain, "/assets/lambda-lab.html"))
        assertFalse(routes.accepts("https", "other.example", "/assets/versions/0.5.1.html"))
    }
}
