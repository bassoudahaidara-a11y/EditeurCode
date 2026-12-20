package com.bassouda.editeur

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class MainActivity : Activity() {

    private lateinit var web: WebView

    private val mimes = mapOf(
        "html" to "text/html",
        "js" to "text/javascript",
        "mjs" to "text/javascript",
        "css" to "text/css",
        "wasm" to "application/wasm",
        "json" to "application/json",
        "zip" to "application/zip",
        "py" to "text/plain",
        "svg" to "image/svg+xml",
        "png" to "image/png"
    )

    // Sert les fichiers du dossier assets/www avec les bons types (le .wasm doit avoir son type).
    private inner class AppHandler : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse? {
            return try {
                val clean = path.trimStart('/').ifEmpty { "index.html" }
                val stream = assets.open("www/$clean")
                val ext = clean.substringAfterLast('.', "")
                val mime = mimes[ext] ?: "application/octet-stream"
                val enc = if (mime.startsWith("text/") || mime == "application/json") "utf-8" else null
                WebResourceResponse(mime, enc, stream)
            } catch (e: Exception) {
                null
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        web = WebView(this)
        setContentView(web)

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/app/", AppHandler())
            .build()

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
            textZoom = 100
        }

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val url = request?.url ?: return null
                return loader.shouldInterceptRequest(url)
            }
        }

        // input() de Python : une petite fenêtre demande la réponse.
        web.webChromeClient = object : WebChromeClient() {
            override fun onJsPrompt(
                view: WebView?,
                url: String?,
                message: String?,
                defaultValue: String?,
                result: JsPromptResult
            ): Boolean {
                val champ = EditText(this@MainActivity)
                champ.setSingleLine()
                champ.setText(defaultValue ?: "")
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Ton programme demande")
                    .setMessage(if (message.isNullOrBlank()) "Écris ta réponse" else message)
                    .setView(champ)
                    .setCancelable(false)
                    .setPositiveButton("OK") { _, _ -> result.confirm(champ.text.toString()) }
                    .setNegativeButton("Annuler") { _, _ -> result.cancel() }
                    .show()
                return true
            }
        }

        web.addJavascriptInterface(Bridge(), "Android")
        web.loadUrl("https://appassets.androidplatform.net/app/index.html")
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
        web.evaluateJavascript("(window.bhBack ? window.bhBack() : false)") { r ->
            if (r != "true") finish()
        }
    }

    // Pont entre la page et le stockage du téléphone : de vrais dossiers et de vrais fichiers.
    private inner class Bridge {
        private val root = File(filesDir, "projets")
        private val nomValide = Regex("^[A-Za-z0-9_][A-Za-z0-9_.\\-]{0,59}$")

        init {
            if (!root.exists()) {
                root.mkdirs()
                val ex = File(root, "mes-exercices")
                ex.mkdirs()
                File(ex, "main.py").writeText(
                    "# Mon premier programme\n" +
                        "nom = input(\"Ton nom : \")\n" +
                        "print(\"Bonjour\", nom)\n" +
                        "\n" +
                        "for i in range(3):\n" +
                        "    print(\"Ligne\", i + 1)\n"
                )
                File(ex, "test.py").writeText(
                    "nom = \"Bassouda\"\n" +
                        "if nom == \"Bassouda\"\n" +
                        "    print(\"Bienvenue)\n"
                )
            }
        }

        private fun dossierDe(nom: String): File? =
            if (nomValide.matches(nom)) File(root, nom) else null

        private fun fichier(dossier: String, nom: String): File? {
            val d = dossierDe(dossier) ?: return null
            return if (nomValide.matches(nom)) File(d, nom) else null
        }

        @JavascriptInterface
        fun folders(): String {
            val a = JSONArray()
            root.listFiles()?.filter { it.isDirectory }?.sortedBy { it.name }?.forEach {
                val o = JSONObject()
                o.put("name", it.name)
                o.put("n", it.listFiles()?.count { f -> f.isFile } ?: 0)
                a.put(o)
            }
            return a.toString()
        }

        @JavascriptInterface
        fun createFolder(nom: String): Boolean {
            val d = dossierDe(nom) ?: return false
            return d.exists() || d.mkdirs()
        }

        @JavascriptInterface
        fun deleteFolder(nom: String): Boolean {
            val d = dossierDe(nom) ?: return false
            return d.deleteRecursively()
        }

        @JavascriptInterface
        fun files(nom: String): String {
            val a = JSONArray()
            dossierDe(nom)?.listFiles()?.filter { it.isFile }?.sortedBy { it.name }?.forEach { a.put(it.name) }
            return a.toString()
        }

        @JavascriptInterface
        fun read(dossier: String, nom: String): String {
            val f = fichier(dossier, nom) ?: return ""
            return if (f.exists()) f.readText() else ""
        }

        @JavascriptInterface
        fun write(dossier: String, nom: String, contenu: String): Boolean {
            val f = fichier(dossier, nom) ?: return false
            f.parentFile?.mkdirs()
            f.writeText(contenu)
            return true
        }

        @JavascriptInterface
        fun deleteFile(dossier: String, nom: String): Boolean {
            val f = fichier(dossier, nom) ?: return false
            return f.delete()
        }

        @JavascriptInterface
        fun share(dossier: String, nom: String) {
            val texte = read(dossier, nom)
            runOnUiThread {
                val i = Intent(Intent.ACTION_SEND)
                i.type = "text/plain"
                i.putExtra(Intent.EXTRA_SUBJECT, nom)
                i.putExtra(Intent.EXTRA_TEXT, texte)
                startActivity(Intent.createChooser(i, "Partager $nom"))
            }
        }

        @JavascriptInterface
        fun setTheme(clair: Boolean) {
            runOnUiThread {
                val c = if (clair) Color.parseColor("#F3F5F8") else Color.parseColor("#0F1419")
                window.statusBarColor = c
                window.navigationBarColor = c
                var f = window.decorView.systemUiVisibility
                val flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                f = if (clair) f or flags else f and flags.inv()
                window.decorView.systemUiVisibility = f
            }
        }
    }
}
