package com.narzalcaide.pera

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.Icon
import android.net.Uri
import androidx.annotation.WorkerThread
import org.json.JSONArray
import org.json.JSONException
import java.util.concurrent.Executors

/** A saved entry (☆ in quick add), as the page reports it. Names only: no amounts or balances leave the page. */
data class SavedEntry(val id: String, val name: String, val icon: String) {
    val link: Uri get() = Uri.Builder().scheme("pera").authority("saved").appendPath(id).build()
}

/** What the page tells the widget and the shortcuts, and the links they open. A link only opens quick add. */
object QuickAdd {
    val ADD: Uri = Uri.parse("pera://add")

    private val background = Executors.newSingleThreadExecutor() // one at a time, so the latest list wins

    private fun prefs(context: Context) = context.getSharedPreferences("quick_add", Context.MODE_PRIVATE)

    fun saved(context: Context): List<SavedEntry> = parse(prefs(context).getString("saved", null))

    /** The language picked in Pera's Settings. */
    fun filipino(context: Context) = prefs(context).getString("lang", "en") == "fil"

    fun setSaved(context: Context, list: JSONArray) {
        val text = list.toString()
        if (text == prefs(context).getString("saved", "[]")) return
        prefs(context).edit().putString("saved", text).apply()
        QuickAddWidget.updateAll(context)
        val app = context.applicationContext
        background.execute { updateShortcuts(app) }
    }

    fun setLang(context: Context, lang: String) {
        if (lang == prefs(context).getString("lang", "en")) return
        prefs(context).edit().putString("lang", lang).apply()
        QuickAddWidget.updateAll(context)
    }

    private fun parse(text: String?): List<SavedEntry> = try {
        val list = JSONArray(text ?: "[]")
        (0 until minOf(list.length(), 4)).map { list.getJSONObject(it) }
            .map { SavedEntry(it.getString("id"), it.optString("name"), it.optString("icon")) }
            .filter { it.id.isNotEmpty() && it.name.isNotBlank() }
    } catch (_: JSONException) {
        emptyList()
    }

    /** The arguments for the page's peraAction, or null for a link Pera doesn't know. */
    fun args(uri: Uri?): String? {
        if (uri?.scheme != "pera") return null
        val path = uri.pathSegments
        return when {
            uri.authority == "add" && path.isEmpty() -> JSONArray(listOf("add")).toString()
            uri.authority == "saved" && path.size == 1 -> JSONArray(listOf("saved", path[0])).toString()
            else -> null
        }
    }

    fun intent(context: Context, uri: Uri): Intent = Intent(Intent.ACTION_VIEW, uri, context, MainActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    fun pending(context: Context, uri: Uri): PendingIntent = PendingIntent.getActivity(
        context, 0, intent(context, uri), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    /** Long-press on the app icon. "Add" is always there (res/xml/shortcuts.xml); these are the saved entries. */
    @WorkerThread
    private fun updateShortcuts(context: Context) {
        val manager = context.getSystemService(ShortcutManager::class.java) ?: return
        val room = manager.maxShortcutCountPerActivity - manager.manifestShortcuts.size
        val list = saved(context).take(maxOf(room, 0)).mapIndexed { i, entry ->
            ShortcutInfo.Builder(context, entry.id)
                .setShortLabel(entry.name)
                .setIcon(icon(context, entry.icon))
                .setIntent(intent(context, entry.link))
                .setRank(i)
                .build()
        }
        val ids = list.map { it.id }
        try {
            // One pinned to the home screen stays there when its entry is gone, so turn it off.
            manager.disableShortcuts(manager.pinnedShortcuts.filter { !it.isDeclaredInManifest && it.id !in ids }.map { it.id })
            manager.enableShortcuts(ids)
            manager.dynamicShortcuts = list
        } catch (_: IllegalStateException) {
            // The phone is still locked after a restart, or too many updates at once. The next change tries again.
        }
    }

    private fun icon(context: Context, emoji: String): Icon {
        val size = (108 * context.resources.displayMetrics.density).toInt()
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textAlign = Paint.Align.CENTER
            textSize = size * 0.36f
        }
        Canvas(bitmap).apply {
            drawColor(Color.rgb(0xE8, 0xF5, 0xEE))
            drawText(emoji, size / 2f, size / 2f - (paint.ascent() + paint.descent()) / 2, paint)
        }
        return Icon.createWithAdaptiveBitmap(bitmap)
    }
}
