package com.narzalcaide.pera

import android.app.Activity
import android.content.Intent
import android.util.Log
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * "Connect Gmail": Google blocks its popup inside app web views, so Android's own account picker asks for read-only
 * Gmail access and the page gets a short-lived access token. Once allowed, Android hands out new tokens quietly, so
 * later reads need no tap. The "Pera Gmail" Cloud project knows this app by its Android OAuth client (package name
 * and the signing key's SHA-1). No server sees the mail.
 */
object GmailAccess {
    private val SCOPE = Scope("https://www.googleapis.com/auth/gmail.readonly")
    private const val EXPIRES_IN = 3000 // Google's tokens last about an hour; ask again a little before that
    private var pending: ((String?, String?) -> Unit)? = null
    @Volatile private var lastToken: String? = null

    /**
     * Calls [done] with a token, or with "none" (not allowed yet and no tap), "cancelled" or "failed".
     * With [interactive] it may show the account picker through [launcher].
     */
    fun token(activity: Activity, interactive: Boolean, launcher: ActivityResultLauncher<IntentSenderRequest>, done: (String?, String?) -> Unit) {
        val request = AuthorizationRequest.builder().setRequestedScopes(listOf(SCOPE)).build()
        Identity.getAuthorizationClient(activity).authorize(request)
            .addOnSuccessListener(activity) { result ->
                when {
                    !result.hasResolution() -> finish(result, done)
                    !interactive -> done(null, "none")
                    pending != null -> done(null, "failed")
                    else -> {
                        pending = done
                        launcher.launch(IntentSenderRequest.Builder(result.pendingIntent!!.intentSender).build())
                    }
                }
            }
            .addOnFailureListener(activity) { e ->
                Log.w("Pera", "Gmail access: ${e.message}")
                done(null, "failed")
            }
    }

    /** The account picker came back. */
    fun onPicked(activity: Activity, resultCode: Int, data: Intent?) {
        val done = pending ?: return
        pending = null
        if (resultCode != Activity.RESULT_OK) return done(null, "cancelled")
        try {
            finish(Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(data), done)
        } catch (e: Exception) {
            Log.w("Pera", "Gmail access: ${e.message}")
            done(null, "failed")
        }
    }

    private fun finish(result: AuthorizationResult, done: (String?, String?) -> Unit) {
        val token = result.accessToken
        // the box that lets Pera read email can be left unticked
        if (token == null || result.grantedScopes.none { it == SCOPE.scopeUri }) return done(null, if (token == null) "failed" else "cancelled")
        lastToken = token
        done(token, null)
    }

    /** Gives the access back to Google (gets a token quietly first if the app was restarted since). */
    fun revoke(activity: Activity) {
        val token = lastToken
        lastToken = null
        if (token == null) {
            val request = AuthorizationRequest.builder().setRequestedScopes(listOf(SCOPE)).build()
            Identity.getAuthorizationClient(activity).authorize(request).addOnSuccessListener { r ->
                if (!r.hasResolution()) r.accessToken?.let { lastToken = it; revoke(activity) }
            }
            return
        }
        thread {
            try {
                (URL("https://oauth2.googleapis.com/revoke").openConnection() as HttpURLConnection).run {
                    requestMethod = "POST"
                    doOutput = true
                    setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                    outputStream.use { it.write("token=$token".toByteArray()) }
                    responseCode
                    disconnect()
                }
            } catch (_: Exception) { /* it expires within the hour anyway */ }
        }
    }

    val expiresIn get() = EXPIRES_IN
}
