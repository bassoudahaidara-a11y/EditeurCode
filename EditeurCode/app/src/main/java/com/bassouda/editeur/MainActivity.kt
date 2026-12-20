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
import androidx.core.content.FileProvider
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

class MainActivity : Activity() {

    private lateinit var web: WebView
    private lateinit var python: com.chaquo.python.PyObject
    private var pendingImportName: String? = null
    private val importRequestCode = 4107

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

        if (!Python.isStarted()) {
            Python.start(AndroidPlatform(this))
        }
        python = Python.getInstance().getModule("bh")
        python.callAttr("set_storage_root", filesDir.absolutePath)
        python.callAttr("set_input_provider", PythonInputProvider(this))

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

    @Deprecated("Deprecated in Android API; retained for the document picker result")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != importRequestCode) return
        val name = pendingImportName
        pendingImportName = null
        if (resultCode != RESULT_OK || data?.data == null || name == null) return
        val target = File(filesDir, "projets/$name")
        Thread {
            try {
                if (target.exists()) throw IllegalStateException("Ce nom de projet existe déjà.")
                if (!target.mkdirs()) throw IllegalStateException("Impossible de créer le dossier du projet.")
                var totalBytes = 0L
                var entries = 0
                contentResolver.openInputStream(data.data!!)?.use { raw ->
                    ZipInputStream(raw.buffered()).use { zip ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            val entry = zip.nextEntry ?: break
                            entries++
                            if (entries > 5000) throw IllegalArgumentException("Archive contenant trop de fichiers.")
                            val safeName = entry.name.replace('\\', '/')
                            val parts = safeName.split('/')
                            if (safeName.startsWith("/") || parts.any { it == ".." || it == "." } ||
                                safeName.contains('\u0000')) {
                                throw IllegalArgumentException("Chemin dangereux dans l'archive.")
                            }
                            val out = File(target, safeName).canonicalFile
                            val base = target.canonicalFile
                            if (out.path != base.path && !out.path.startsWith(base.path + File.separator)) {
                                throw IllegalArgumentException("Chemin hors du projet.")
                            }
                            if (entry.isDirectory) {
                                out.mkdirs()
                            } else {
                                out.parentFile?.mkdirs()
                                FileOutputStream(out).use { stream ->
                                    while (true) {
                                        val count = zip.read(buffer)
                                        if (count < 0) break
                                        totalBytes += count
                                        if (totalBytes > 50L * 1024L * 1024L) {
                                            throw IllegalArgumentException("Archive trop volumineuse (limite 50 Mo).")
                                        }
                                        stream.write(buffer, 0, count)
                                    }
                                }
                            }
                            zip.closeEntry()
                        }
                    }
                } ?: throw IllegalStateException("Impossible de lire cette archive.")
                runOnUiThread {
                    android.widget.Toast.makeText(this, "Projet importé : $name", android.widget.Toast.LENGTH_LONG).show()
                    if (::web.isInitialized) web.evaluateJavascript("window.bhRefreshProjects && window.bhRefreshProjects()", null)
                }
            } catch (e: Exception) {
                target.deleteRecursively()
                runOnUiThread {
                    android.widget.Toast.makeText(this, "Import impossible : ${e.message}", android.widget.Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    override fun onPause() {
        try {
            if (::web.isInitialized) {
                web.evaluateJavascript("window.bhSaveNow && window.bhSaveNow()", null)
            }
        } catch (_: Exception) {}
        super.onPause()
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
        private val shellDirs = mutableMapOf<String, File>()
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
                    "def carre(n):\n" +
                        "    return n * n\n\n" +
                        "for n in range(1, 6):\n" +
                        "    print(n, \"au carré =\", carre(n))\n"
                )
            }
        }

        private fun dossierDe(nom: String): File? =
            if (nomValide.matches(nom)) File(root, nom) else null

        private fun fichier(dossier: String, nom: String): File? {
            val d = dossierDe(dossier) ?: return null
            if (nom.isBlank() || nom.length > 240 || nom.contains('\u0000')) return null
            return try {
                val candidate = File(d, nom).canonicalFile
                val base = d.canonicalFile
                if (candidate.path.startsWith(base.path + File.separator)) candidate else null
            } catch (_: Exception) { null }
        }

        @JavascriptInterface
        fun folders(): String {
            val a = JSONArray()
            root.listFiles()?.filter { it.isDirectory }?.sortedBy { it.name }?.forEach {
                val o = JSONObject()
                o.put("name", it.name)
                o.put("n", it.walkTopDown().count { f -> f.isFile })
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
            try { python.callAttr("reset_session", d.absolutePath) } catch (_: Exception) {}
            shellDirs.remove(nom)
            return d.deleteRecursively()
        }

        @JavascriptInterface
        fun files(nom: String): String {
            val a = JSONArray()
            val d = dossierDe(nom) ?: return a.toString()
            d.walkTopDown().filter { it.isFile }.map {
                it.relativeTo(d).invariantSeparatorsPath
            }.sorted().forEach { a.put(it) }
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
            if (contenu.length > 2_000_000) return false
            f.parentFile?.mkdirs()
            f.writeText(contenu)
            return true
        }

        @JavascriptInterface
        fun deleteFile(dossier: String, nom: String): Boolean {
            val f = fichier(dossier, nom) ?: return false
            return if (f.isDirectory) f.deleteRecursively() else f.delete()
        }

        @JavascriptInterface
        fun renameFile(dossier: String, ancien: String, nouveau: String): Boolean {
            val source = fichier(dossier, ancien) ?: return false
            val cible = fichier(dossier, nouveau) ?: return false
            if (!source.exists() || cible.exists()) return false
            cible.parentFile?.mkdirs()
            return source.renameTo(cible)
        }

        @JavascriptInterface
        fun importProject(nom: String) {
            if (!nomValide.matches(nom)) return
            runOnUiThread {
                if (File(root, nom).exists()) {
                    android.widget.Toast.makeText(this@MainActivity, "Ce projet existe déjà.", android.widget.Toast.LENGTH_SHORT).show()
                    return@runOnUiThread
                }
                pendingImportName = nom
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf(
                        "application/zip", "application/x-zip-compressed", "application/octet-stream"
                    ))
                }
                startActivityForResult(intent, importRequestCode)
            }
        }

        @JavascriptInterface
        fun shareProject(dossier: String) {
            val d = dossierDe(dossier) ?: return
            if (!d.isDirectory) return
            Thread {
                try {
                    val archive = File(cacheDir, "projet_$dossier.zip")
                    ZipOutputStream(archive.outputStream().buffered()).use { zip ->
                        fun addFiles(folder: File, prefix: String) {
                            folder.listFiles()?.sortedBy { it.name }?.forEach { child ->
                                if (child.isDirectory) {
                                    addFiles(child, prefix + child.name + "/")
                                } else if (child.isFile) {
                                    zip.putNextEntry(ZipEntry(prefix + child.name))
                                    child.inputStream().buffered().use { input -> input.copyTo(zip) }
                                    zip.closeEntry()
                                }
                            }
                        }
                        addFiles(d, "")
                    }
                    val uri = FileProvider.getUriForFile(
                        this@MainActivity, "$packageName.fileprovider", archive
                    )
                    runOnUiThread {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "application/zip"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            putExtra(Intent.EXTRA_SUBJECT, "Projet EditeurCode : $dossier")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(intent, "Exporter le projet"))
                    }
                } catch (e: Exception) {
                    runOnUiThread {
                        android.widget.Toast.makeText(
                            this@MainActivity, "Export impossible : ${e.message}", android.widget.Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }.start()
        }

        @JavascriptInterface
        @Synchronized
        fun shell(command: String, dossier: String): String {
            val d = dossierDe(dossier) ?: return JSONObject().put("exitCode", 2).put("output", "Dossier invalide").toString()
            if (command.isBlank() || command.length > 1000 || command.contains('\u0000')) {
                return JSONObject().put("exitCode", 2).put("output", "Commande vide ou trop longue").toString()
            }
            val current = shellDirs[dossier]?.takeIf { it.isDirectory } ?: d
            val trimmed = command.trim()
            if (trimmed == "cd" || trimmed.startsWith("cd ")) {
                val targetName = trimmed.removePrefix("cd").trim().trim('"', '\'').ifEmpty { "." }
                return try {
                    val target = File(current, targetName).canonicalFile
                    val base = d.canonicalFile
                    val allowed = target.path == base.path || target.path.startsWith(base.path + File.separator)
                    if (!allowed || !target.isDirectory) {
                        JSONObject().put("exitCode", 1).put("output", "Dossier introuvable ou hors du projet.").toString()
                    } else {
                        shellDirs[dossier] = target
                        JSONObject().put("exitCode", 0).put("output", target.path).toString()
                    }
                } catch (e: Exception) {
                    JSONObject().put("exitCode", 1).put("output", e.message ?: "Chemin invalide").toString()
                }
            }
            val output = File(cacheDir, "terminal_${System.nanoTime()}.txt")
            return try {
                val process = ProcessBuilder("/system/bin/sh", "-c", command)
                    .directory(current)
                    .redirectErrorStream(true)
                    .redirectOutput(output)
                    .start()
                val finished = process.waitFor(12, TimeUnit.SECONDS)
                if (!finished) {
                    process.destroyForcibly()
                    JSONObject().put("exitCode", 124).put("timedOut", true)
                        .put("output", "Commande interrompue après 12 secondes.").toString()
                } else {
                    JSONObject().put("exitCode", process.exitValue())
                        .put("output", if (output.exists()) output.readText() else "").toString()
                }
            } catch (e: Exception) {
                JSONObject().put("exitCode", 127)
                    .put("output", e.message ?: "Commande non disponible sur Android").toString()
            } finally {
                output.delete()
            }
        }

        @JavascriptInterface
        @Synchronized
        fun pythonRun(dossier: String, nom: String, source: String): String {
            val d = dossierDe(dossier) ?: return "{\"ok\":false,\"error\":{\"type\":\"FileError\",\"message\":\"Dossier invalide\"}}"
            val f = fichier(dossier, nom) ?: return "{\"ok\":false,\"error\":{\"type\":\"FileError\",\"message\":\"Nom de fichier invalide\"}}"
            if (source.length > 2_000_000) {
                return JSONObject().put("ok", false).put("error",
                    JSONObject().put("type", "FileError").put("message", "Le script dépasse la limite de 2 Mo.")).toString()
            }
            return try {
                d.mkdirs()
                f.writeText(source)
                python.callAttr("run_source", source, nom, d.absolutePath).toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", JSONObject().put("type", "RuntimeError").put("message", e.message ?: "Erreur Python")).toString()
            }
        }

        @JavascriptInterface
        @Synchronized
        fun pythonRepl(dossier: String, ligne: String): String {
            val d = dossierDe(dossier) ?: return "{\"ok\":false,\"error\":{\"type\":\"FileError\",\"message\":\"Dossier invalide\"}}"
            return try {
                d.mkdirs()
                python.callAttr("repl", ligne, d.absolutePath).toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", JSONObject().put("type", "RuntimeError").put("message", e.message ?: "Erreur Python")).toString()
            }
        }

        @JavascriptInterface
        @Synchronized
        fun pythonCode(dossier: String, source: String): String {
            val d = dossierDe(dossier) ?: return "{\"ok\":false,\"error\":{\"type\":\"FileError\",\"message\":\"Dossier invalide\"}}"
            return try {
                d.mkdirs()
                python.callAttr("run_source", source, "<commande>", d.absolutePath).toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false)
                    .put("error", JSONObject().put("type", "RuntimeError")
                        .put("message", e.message ?: "Erreur Python")).toString()
            }
        }

        @JavascriptInterface
        fun pythonCheck(source: String, nom: String): String {
            return try { python.callAttr("check_syntax", source, nom).toString() }
            catch (e: Exception) { "{\"ok\":true}" }
        }

        @JavascriptInterface
        fun pythonInfo(): String {
            return try { python.callAttr("runtime_info").toString() }
            catch (e: Exception) { "{}" }
        }

        @JavascriptInterface
        fun pythonPackages(): String {
            return try { python.callAttr("installed_packages", filesDir.absolutePath).toString() }
            catch (e: Exception) { "[]" }
        }

        @JavascriptInterface
        @Synchronized
        fun pythonInstallPackage(name: String): String {
            return try { python.callAttr("install_package", name, filesDir.absolutePath).toString() }
            catch (e: Exception) {
                JSONObject().put("ok", false)
                    .put("message", e.message ?: "Installation impossible").toString()
            }
        }

        @JavascriptInterface
        @Synchronized
        fun pythonUninstallPackage(name: String): String {
            return try { python.callAttr("uninstall_package", name, filesDir.absolutePath).toString() }
            catch (e: Exception) {
                JSONObject().put("ok", false)
                    .put("message", e.message ?: "Suppression impossible").toString()
            }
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


/** Dialog bridge used by Python's built-in input() function. */
class PythonInputProvider(private val activity: Activity) {
    fun readInput(prompt: String): String? {
        val answer = AtomicReference<String?>(null)
        val latch = CountDownLatch(1)
        activity.runOnUiThread {
            val field = EditText(activity)
            field.setSingleLine()
            val dialog = AlertDialog.Builder(activity)
                .setTitle("Saisie Python")
                .setMessage(prompt.ifBlank { "Ton programme demande une valeur :" })
                .setView(field)
                .setPositiveButton("Valider") { _, _ ->
                    answer.set(field.text.toString())
                    latch.countDown()
                }
                .setNegativeButton("Annuler") { _, _ ->
                    latch.countDown()
                }
                .create()
            dialog.setOnCancelListener { latch.countDown() }
            dialog.show()
            field.requestFocus()
        }
        latch.await()
        return answer.get()
    }
}
