package com.narzalcaide.pera

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

/** Home screen widget: a big + and up to 4 saved entries. */
class QuickAddWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { manager.updateAppWidget(it, build(context, manager.getAppWidgetOptions(it))) }
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        manager.updateAppWidget(id, build(context, options))
    }

    companion object {
        fun updateAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, QuickAddWidget::class.java))
            ids.forEach { manager.updateAppWidget(it, build(context, manager.getAppWidgetOptions(it))) }
        }

        private fun build(context: Context, options: Bundle): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_quick_add)
            val fil = QuickAdd.filipino(context)
            views.setTextViewText(R.id.add_label, context.getString(if (fil) R.string.add_fil else R.string.add))
            views.setTextViewText(R.id.hint, context.getString(if (fil) R.string.widget_hint_fil else R.string.widget_hint))
            views.setOnClickPendingIntent(R.id.add, QuickAdd.pending(context, QuickAdd.ADD))

            // The size when the phone is upright. Narrow: only the +. Short: one row of entries.
            val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
            val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)
            val narrow = width in 1..179
            val short = height in 1..99
            val saved = QuickAdd.saved(context).take(if (short) 2 else 4)
            views.setViewVisibility(R.id.add_label, if (short) View.GONE else View.VISIBLE)
            views.setViewVisibility(R.id.side, if (narrow) View.GONE else View.VISIBLE)
            views.setViewVisibility(R.id.hint, if (saved.isEmpty()) View.VISIBLE else View.GONE)
            listOf(R.id.row0, R.id.row1).forEachIndexed { r, row ->
                val entries = saved.drop(r * 2).take(2)
                views.setViewVisibility(row, if (entries.isEmpty()) View.GONE else View.VISIBLE)
                views.removeAllViews(row)
                entries.forEach { entry ->
                    val cell = RemoteViews(context.packageName, R.layout.widget_saved)
                    cell.setTextViewText(R.id.icon, entry.icon)
                    cell.setTextViewText(R.id.name, entry.name)
                    cell.setOnClickPendingIntent(R.id.cell, QuickAdd.pending(context, entry.link))
                    views.addView(row, cell)
                }
            }
            return views
        }
    }
}
