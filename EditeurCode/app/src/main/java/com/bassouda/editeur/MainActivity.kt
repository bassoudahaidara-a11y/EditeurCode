package com.bassouda.editeur

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.content.FileProvider
import androidx.documentfile.provider.DocumentFile
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

class MainActivity : Activity() {
    private lateinit var web: WebView
    private val importRequestCode = 4107
    private val exportRequestCode = 4108
    private val importZipRequestCode = 4109
    private val sharedFolderRequestCode = 4110
    private var importProjectName: String? = null
    private var importZipProjectName: String? = null
    private var exportText: String? = null
    private var exportName: String? = null

    private val mimes = mapOf("html" to "text/html", "js" to "text/javascript",
        "css" to "text/css", "json" to "application/json", "py" to "text/plain",
        "svg" to "image/svg+xml", "png" to "image/png")

    private inner class AppHandler : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse? = try {
            val clean = path.trimStart('/').ifEmpty { "index.html" }
            val stream = assets.open("www/$clean")
            val mime = mimes[clean.substringAfterLast('.', "")] ?: "application/octet-stream"
            val encoding = if (mime.startsWith("text/") || mime == "application/json") "utf-8" else null
            WebResourceResponse(mime, encoding, stream)
        } catch (_: Exception) { null }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        setContentView(web)
        val loader = WebViewAssetLoader.Builder().addPathHandler("/app/", AppHandler()).build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
            textZoom = 100
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val url = request?.url ?: return null
                return loader.shouldInterceptRequest(url)
            }
        }
        web.addJavascriptInterface(Bridge(), "Android")
        web.loadUrl("https://appassets.androidplatform.net/app/index.html")
    }

    @Deprecated("Deprecated Android document picker callback")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (resultCode != RESULT_OK || data?.data == null) return
        val uri = data.data!!
        if (requestCode == sharedFolderRequestCode) {
            try {
                val flags = data.flags and (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                contentResolver.takePersistableUriPermission(uri, flags)
                getSharedPreferences("workspace", MODE_PRIVATE).edit().putString("tree_uri", uri.toString()).apply()
                val ok = syncAllProjectsToShared()
                web.evaluateJavascript("window.bhSharedFolderChanged && window.bhSharedFolderChanged()", null)
                toast(if (ok) "Dossier partagé configuré. Les projets sont visibles dans Mes fichiers/EditeurCode." else "Dossier choisi, mais certains projets n'ont pas pu être copiés.")
            } catch (e: Exception) { toast("Accès au dossier impossible : ${e.message}") }
        } else if (requestCode == importRequestCode) {
            val projectName = importProjectName ?: return
            importProjectName = null
            try {
                var name = (displayName(uri) ?: "import.py").substringAfterLast('/')
                    .replace(Regex("[^A-Za-z0-9_.-]"), "_")
                if (!name.endsWith(".py", true)) name += ".py"
                val folder = File(filesDir, "projets/$projectName")
                folder.mkdirs()
                val base = name.removeSuffix(".py")
                var target = File(folder, name)
                var index = 2
                while (target.exists()) { target = File(folder, "${base}_$index.py"); index++ }
                contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use {
                    target.writeText(it.readText())
                } ?: throw IllegalStateException("Impossible de lire le fichier.")
                syncProjectToShared(projectName)
                web.evaluateJavascript("window.bhImportedFile && window.bhImportedFile(${JSONObject.quote(target.name)})", null)
                toast("Fichier importé : ${target.name}")
            } catch (e: Exception) { toast("Import impossible : ${e.message}") }
        } else if (requestCode == importZipRequestCode) {
            val projectName = importZipProjectName ?: return
            importZipProjectName = null
            val target = File(filesDir, "projets/$projectName")
            Thread {
                try {
                    if (target.exists()) throw IllegalStateException("Ce projet existe déjà.")
                    if (!target.mkdirs()) throw IllegalStateException("Impossible de créer le dossier.")
                    var totalBytes = 0L
                    var entries = 0
                    contentResolver.openInputStream(uri)?.use { raw ->
                        ZipInputStream(raw.buffered()).use { zip ->
                            val buffer = ByteArray(16 * 1024)
                            while (true) {
                                val entry = zip.nextEntry ?: break
                                entries++
                                if (entries > 5000) throw IllegalArgumentException("Archive contenant trop d'éléments.")
                                val normalized = entry.name.replace('\\', '/')
                                val parts = normalized.split('/').filter { it.isNotEmpty() }
                                if (normalized.startsWith("/") || parts.any {
                                    it == "." || it == ".." || !Regex("^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$").matches(it)
                                }) throw IllegalArgumentException("Chemin dangereux dans l'archive.")
                                val out = File(target, normalized).canonicalFile
                                val base = target.canonicalFile
                                if (out.path != base.path && !out.path.startsWith(base.path + File.separator)) {
                                    throw IllegalArgumentException("Fichier hors du projet.")
                                }
                                if (entry.isDirectory) {
                                    out.mkdirs()
                                } else {
                                    val keep = out.extension.equals("py", true)
                                    if (keep) out.parentFile?.mkdirs()
                                    val output = if (keep) out.outputStream().buffered() else null
                                    try {
                                        while (true) {
                                            val count = zip.read(buffer)
                                            if (count < 0) break
                                            totalBytes += count
                                            if (totalBytes > 50L * 1024L * 1024L) {
                                                throw IllegalArgumentException("Archive trop volumineuse (limite 50 Mo).")
                                            }
                                            output?.write(buffer, 0, count)
                                        }
                                    } finally { output?.close() }
                                }
                                zip.closeEntry()
                            }
                        }
                    } ?: throw IllegalStateException("Impossible de lire l'archive.")
                    syncProjectToShared(projectName)
                    runOnUiThread {
                        web.evaluateJavascript("window.bhImportedProject && window.bhImportedProject(${JSONObject.quote(projectName)})", null)
                        toast("Projet importé : $projectName")
                    }
                } catch (e: Exception) {
                    target.deleteRecursively()
                    toast("Import ZIP impossible : ${e.message}")
                }
            }.start()
        } else if (requestCode == exportRequestCode) {
            val text = exportText ?: return
            exportText = null
            try {
                contentResolver.openOutputStream(uri, "wt")?.bufferedWriter(Charsets.UTF_8)?.use { it.write(text) }
                    ?: throw IllegalStateException("Impossible d'écrire le fichier.")
                toast("Fichier enregistré.")
            } catch (e: Exception) { toast("Enregistrement impossible : ${e.message}") }
        }
    }

    private fun sharedTree(): DocumentFile? {
        val raw = getSharedPreferences("workspace", MODE_PRIVATE).getString("tree_uri", null) ?: return null
        return try { DocumentFile.fromTreeUri(this, Uri.parse(raw)) } catch (_: Exception) { null }
    }

    private fun appSharedRoot(): DocumentFile? {
        val tree = sharedTree() ?: return null
        return tree.findFile("EditeurCode") ?: tree.createDirectory("EditeurCode")
    }

    private fun syncSingleFileToShared(name: String, relative: String): Boolean {
        val source = File(filesDir, "projets/$name/$relative")
        if (!source.isFile || !source.extension.equals("py", true)) return false
        val sharedRoot = appSharedRoot()
            ?: return getSharedPreferences("workspace", MODE_PRIVATE).getString("tree_uri", null) == null
        var directory = sharedRoot.findFile(name)?.takeIf { it.isDirectory } ?: sharedRoot.createDirectory(name) ?: return false
        val parts = relative.split("/")
        for (part in parts.dropLast(1)) {
            directory = directory.findFile(part)?.takeIf { it.isDirectory } ?: directory.createDirectory(part) ?: return false
        }
        val output = directory.findFile(source.name) ?: directory.createFile("text/x-python", source.name) ?: return false
        return try {
            contentResolver.openOutputStream(output.uri, "wt")?.use { stream ->
                source.inputStream().use { it.copyTo(stream) }
            } ?: return false
            true
        } catch (_: Exception) { false }
    }

    private fun syncAllProjectsToShared(): Boolean {
        val root = File(filesDir, "projets")
        var ok = true
        root.listFiles()?.filter { it.isDirectory }?.forEach { if (!syncProjectToShared(it.name)) ok = false }
        return ok
    }

    private fun syncProjectToShared(name: String): Boolean {
        val source = File(filesDir, "projets/$name")
        if (!source.isDirectory) return false
        val shared = appSharedRoot() ?: return getSharedPreferences("workspace", MODE_PRIVATE).getString("tree_uri", null) == null
        val target = shared.findFile(name)?.takeIf { it.isDirectory } ?: shared.createDirectory(name) ?: return false
        target.listFiles().forEach { it.delete() }
        return try {
            fun copyDirectory(from: File, to: DocumentFile): Boolean {
                var success = true
                from.listFiles()?.forEach { item ->
                    if (item.isDirectory) {
                        val child = to.findFile(item.name)?.takeIf { it.isDirectory } ?: to.createDirectory(item.name)
                        if (child == null || !copyDirectory(item, child)) success = false
                    } else if (item.extension.equals("py", true)) {
                        val out = to.createFile("text/x-python", item.name)
                        if (out == null) success = false
                        else try {
                            contentResolver.openOutputStream(out.uri, "wt")?.use { stream -> item.inputStream().use { it.copyTo(stream) } }
                                ?: run { success = false }
                        } catch (_: Exception) { success = false }
                    }
                }
                return success
            }
            copyDirectory(source, target)
        } catch (_: Exception) { false }
    }

    private fun displayName(uri: Uri): String? {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (index >= 0) return cursor.getString(index)
            }
        }
        return null
    }

    private fun toast(message: String) {
        runOnUiThread { android.widget.Toast.makeText(this, message, android.widget.Toast.LENGTH_LONG).show() }
    }

    override fun onPause() {
        try { if (::web.isInitialized) web.evaluateJavascript("window.bhSaveNow && window.bhSaveNow()", null) }
        catch (_: Exception) {}
        super.onPause()
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
        web.evaluateJavascript("(window.bhBack ? window.bhBack() : false)") { result ->
            if (result != "true") finish()
        }
    }

    private inner class Bridge {
        private val root = File(filesDir, "projets")
        private val validPart = Regex("^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$")
        init { root.mkdirs() }

        private fun project(name: String): File? = if (validPart.matches(name)) File(root, name) else null

        private fun safePath(projectName: String, relative: String): File? {
            val folder = project(projectName) ?: return null
            if (relative.isBlank() || relative.length > 240 || relative.startsWith("/") || relative.contains('\\')) return null
            val parts = relative.split("/")
            if (parts.any { it.isBlank() || it == "." || it == ".." || !validPart.matches(it) }) return null
            return try {
                val target = File(folder, relative).canonicalFile
                val base = folder.canonicalFile
                if (target.path.startsWith(base.path + File.separator)) target else null
            } catch (_: Exception) { null }
        }

        @JavascriptInterface fun pickSharedFolder() {
            runOnUiThread {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                }
                startActivityForResult(intent, sharedFolderRequestCode)
            }
        }

        @JavascriptInterface fun sharedFolderStatus(): String {
            val tree = sharedTree()
            return if (tree == null) "Choisis un dossier dans Mes fichiers" else "Emplacement : ${tree.name ?: "Dossier"}/EditeurCode"
        }

        @JavascriptInterface fun exportTextFile(name: String, relative: String) {
            val file = safePath(name, relative) ?: return
            if (!file.isFile || !file.extension.equals("py", true)) return
            try {
                exportText = file.readText(Charsets.UTF_8)
                exportName = file.nameWithoutExtension + ".txt"
                runOnUiThread {
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TITLE, exportName ?: "code.txt")
                    }
                    startActivityForResult(intent, exportRequestCode)
                }
            } catch (e: Exception) { toast("Export texte impossible : ${e.message}") }
        }

        @JavascriptInterface fun folders(): String {
            val array = JSONArray()
            root.listFiles()?.filter { it.isDirectory }?.sortedBy { it.name }?.forEach { folder ->
                val count = folder.walkTopDown().count { it.isFile && it.extension.equals("py", true) }
                array.put(JSONObject().put("name", folder.name).put("n", count))
            }
            return array.toString()
        }

        @JavascriptInterface fun createFolder(name: String): Boolean {
            val folder = project(name) ?: return false
            val created = !folder.exists() && folder.mkdirs()
            return created && syncProjectToShared(name)
        }

        @JavascriptInterface fun deleteFolder(name: String): Boolean {
            val folder = project(name) ?: return false
            val removed = folder.deleteRecursively()
            appSharedRoot()?.findFile(name)?.delete()
            return removed
        }

        @JavascriptInterface fun files(name: String): String {
            val array = JSONArray()
            val folder = project(name) ?: return array.toString()
            folder.walkTopDown().filter { it.isFile && it.extension.equals("py", true) }
                .map { it.relativeTo(folder).invariantSeparatorsPath }.sorted().forEach { array.put(it) }
            return array.toString()
        }

        @JavascriptInterface fun entries(name: String): String {
            val array = JSONArray()
            val folder = project(name) ?: return array.toString()
            folder.walkTopDown().forEach { item ->
                if (item == folder) return@forEach
                val relative = item.relativeTo(folder).invariantSeparatorsPath
                if (item.isDirectory || (item.isFile && item.extension.equals("py", true))) {
                    array.put(JSONObject().put("path", relative).put("dir", item.isDirectory))
                }
            }
            return array.toString()
        }

        @JavascriptInterface fun renameFolder(oldName: String, newName: String): Boolean {
            val source = project(oldName) ?: return false
            val target = project(newName) ?: return false
            if (!source.isDirectory || target.exists()) return false
            val renamed = source.renameTo(target)
            if (renamed) { appSharedRoot()?.findFile(oldName)?.delete(); syncProjectToShared(newName) }
            return renamed
        }

        @JavascriptInterface fun createDir(name: String, relative: String): Boolean {
            val target = safePath(name, relative) ?: return false
            val created = !target.exists() && target.mkdirs()
            return created && syncProjectToShared(name)
        }

        @JavascriptInterface fun read(name: String, relative: String): String {
            val file = safePath(name, relative) ?: return ""
            if (!file.isFile || !file.extension.equals("py", true)) return ""
            return try { file.readText(Charsets.UTF_8) } catch (_: Exception) { "" }
        }

        @JavascriptInterface fun write(name: String, relative: String, content: String): Boolean {
            val file = safePath(name, relative) ?: return false
            if (!file.extension.equals("py", true) || content.length > 2_000_000) return false
            return try { file.parentFile?.mkdirs(); file.writeText(content, Charsets.UTF_8); syncSingleFileToShared(name, relative) }
            catch (_: Exception) { false }
        }

        @JavascriptInterface fun deleteFile(name: String, relative: String): Boolean {
            val file = safePath(name, relative) ?: return false
            val removed = if (file.isDirectory) file.deleteRecursively() else file.delete()
            if (removed) syncProjectToShared(name)
            return removed
        }

        @JavascriptInterface fun renameFile(name: String, oldName: String, newName: String): Boolean {
            val source = safePath(name, oldName) ?: return false
            val target = safePath(name, newName) ?: return false
            if (!source.exists() || target.exists()) return false
            return try { target.parentFile?.mkdirs(); val moved = source.renameTo(target); if (moved) syncProjectToShared(name); moved } catch (_: Exception) { false }
        }

        @JavascriptInterface fun exportFile(name: String, relative: String) {
            val file = safePath(name, relative) ?: return
            if (!file.isFile || !file.extension.equals("py", true)) return
            try {
                exportText = file.readText(Charsets.UTF_8)
                exportName = file.name
                runOnUiThread {
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TITLE, exportName ?: "main.py")
                    }
                    startActivityForResult(intent, exportRequestCode)
                }
            } catch (e: Exception) { toast("Export impossible : ${e.message}") }
        }

        @JavascriptInterface fun importProjectZip(name: String) {
            if (!validPart.matches(name)) return
            runOnUiThread {
                if (File(root, name).exists()) {
                    toast("Un projet porte déjà ce nom.")
                    return@runOnUiThread
                }
                importZipProjectName = name
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/x-zip-compressed", "application/octet-stream"))
                }
                startActivityForResult(intent, importZipRequestCode)
            }
        }

        @JavascriptInterface fun importFile(name: String) {
            if (project(name) == null) return
            importProjectName = name
            runOnUiThread {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("text/x-python", "text/plain", "application/octet-stream"))
                }
                startActivityForResult(intent, importRequestCode)
            }
        }

        @JavascriptInterface fun shareProject(name: String) {
            val folder = project(name) ?: return
            if (!folder.isDirectory) return
            Thread {
                try {
                    val archive = File(cacheDir, "projet_$name.zip")
                    ZipOutputStream(archive.outputStream().buffered()).use { zip ->
                        folder.walkTopDown().filter { it.isFile }.forEach { file ->
                            zip.putNextEntry(ZipEntry(file.relativeTo(folder).invariantSeparatorsPath))
                            file.inputStream().buffered().use { it.copyTo(zip) }
                            zip.closeEntry()
                        }
                    }
                    val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", archive)
                    runOnUiThread {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "application/zip"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            putExtra(Intent.EXTRA_SUBJECT, "Projet Python : $name")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(intent, "Exporter le projet"))
                    }
                } catch (e: Exception) { toast("Export ZIP impossible : ${e.message}") }
            }.start()
        }

        @JavascriptInterface fun setTheme(light: Boolean) {
            runOnUiThread {
                val color = if (light) Color.parseColor("#F5F7FA") else Color.parseColor("#101820")
                window.statusBarColor = color
                window.navigationBarColor = color
                var flags = window.decorView.systemUiVisibility
                val lightFlags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                flags = if (light) flags or lightFlags else flags and lightFlags.inv()
                window.decorView.systemUiVisibility = flags
            }
        }
    }
}
