package com.xiaoxuhui.lambda

/** Use the packaged file names so adding a version needs no Kotlin changes. */
internal class AssetNavigation(
    private val domain: String,
    entry: String,
    versions: List<String>
) {
    private val pages = buildSet {
        add("/assets/$entry")
        val versionPage = Regex("""[0-9]+[.][0-9]+[.][0-9]+[.]html""")
        versions.filter(versionPage::matches).forEach { add("/assets/versions/$it") }
    }

    fun accepts(scheme: String?, authority: String?, path: String?): Boolean =
        scheme == "https" && authority == domain && path in pages
}
