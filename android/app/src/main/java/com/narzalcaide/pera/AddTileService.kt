package com.narzalcaide.pera

import android.annotation.SuppressLint
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/** Quick Settings tile that opens quick add. On the lock screen it asks to unlock first. */
class AddTileService : TileService() {
    override fun onStartListening() {
        qsTile?.apply {
            state = Tile.STATE_INACTIVE // a button, not a switch
            updateTile()
        }
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    override fun onClick() {
        if (Build.VERSION.SDK_INT >= 34) {
            // This asks to unlock by itself. Inside unlockAndRun it asks twice and Pera never opens.
            startActivityAndCollapse(QuickAdd.pending(this, QuickAdd.ADD))
        } else if (isLocked) {
            unlockAndRun(::openOld)
        } else {
            openOld()
        }
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    @Suppress("DEPRECATION")
    private fun openOld() = startActivityAndCollapse(QuickAdd.intent(this, QuickAdd.ADD))
}
