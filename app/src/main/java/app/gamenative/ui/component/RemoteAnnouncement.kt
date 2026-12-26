package app.gamenative.ui.component

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalUriHandler
import app.gamenative.BuildConfig
import app.gamenative.PrefManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Remote announcement client. Set ENDPOINT to the deployed Cloudflare Worker URL.
 * All network access runs on Dispatchers.IO and failures are deliberately non-fatal.
 */
private const val ENDPOINT = "https://REPLACE-WITH-YOUR-WORKER.workers.dev/api/announcement"
private const val DISMISSED_ANNOUNCEMENT_KEY = "remote_announcement_dismissed_id"

private data class RemoteAnnouncement(
    val id: String,
    val title: String,
    val body: String,
    val buttonText: String,
    val buttonUrl: String,
    val minVersionCode: Long,
    val maxVersionCode: Long,
)

@Composable
fun RemoteAnnouncementDialog() {
    val uriHandler = LocalUriHandler.current
    val scope = rememberCoroutineScope()
    var announcement by remember { mutableStateOf<RemoteAnnouncement?>(null) }

    LaunchedEffect(Unit) {
        if (ENDPOINT.contains("REPLACE-WITH-YOUR-WORKER")) return@LaunchedEffect
        announcement = withContext(Dispatchers.IO) {
            runCatching {
                val connection = (URL(ENDPOINT).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 2500
                    readTimeout = 2500
                    setRequestProperty("Accept", "application/json")
                }
                try {
                    if (connection.responseCode !in 200..299) return@runCatching null
                    val payload = connection.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(payload)
                    if (!json.optBoolean("enabled", false)) return@runCatching null
                    val id = json.optString("id").trim()
                    val title = json.optString("title").trim()
                    val body = json.optString("body").trim()
                    if (id.isBlank() || title.isBlank() || body.isBlank()) return@runCatching null
                    val min = json.optLong("minVersionCode", 0L)
                    val max = json.optLong("maxVersionCode", Long.MAX_VALUE)
                    val current = BuildConfig.VERSION_CODE.toLong()
                    if (current < min || current > max) return@runCatching null
                    if (PrefManager.getString(DISMISSED_ANNOUNCEMENT_KEY, "") == id) return@runCatching null
                    RemoteAnnouncement(
                        id = id,
                        title = title,
                        body = body,
                        buttonText = json.optString("buttonText", "").trim(),
                        buttonUrl = json.optString("buttonUrl", "").trim(),
                        minVersionCode = min,
                        maxVersionCode = max,
                    )
                } finally {
                    connection.disconnect()
                }
            }.getOrNull()
        }
    }

    val item = announcement ?: return
    fun dismiss() {
        scope.launch {
            PrefManager.setStringAndAwait(DISMISSED_ANNOUNCEMENT_KEY, item.id)
            announcement = null
        }
    }

    AlertDialog(
        onDismissRequest = { dismiss() },
        title = { Text(item.title) },
        text = { Text(item.body) },
        confirmButton = {
            if (item.buttonText.isNotBlank() && item.buttonUrl.startsWith("https://")) {
                Button(onClick = {
                    runCatching { uriHandler.openUri(item.buttonUrl) }
                    dismiss()
                }) { Text(item.buttonText) }
            } else {
                TextButton(onClick = { dismiss() }) { Text("知道了") }
            }
        },
        dismissButton = {
            if (item.buttonText.isNotBlank() && item.buttonUrl.startsWith("https://")) {
                TextButton(onClick = { dismiss() }) { Text("关闭") }
            }
        },
    )
}
