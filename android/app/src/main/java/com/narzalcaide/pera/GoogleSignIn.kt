package com.narzalcaide.pera

import android.app.Activity
import android.os.CancellationSignal
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

/**
 * Google blocks its sign-in inside app web views, so the app shows Android's own account picker and hands the page
 * only the ID token, which Firebase accepts. Google allows it only if the Cloud project has an Android OAuth client
 * with this package name and the signing key's SHA-1.
 */
object GoogleSignIn {
    /**
     * The web OAuth client of the "Pera Gmail" Cloud project (not a secret). The token is made out to it, and Firebase
     * (time-log project) accepts it because it's on the Google provider's list of client IDs from other projects.
     * The app's Android client lives in that same project, so Connect Gmail (GmailAccess) can use the account picker too.
     */
    private const val WEB_CLIENT_ID = "794166477314-cf1fbi3rmi0i12k494up17iisrcl8ibd.apps.googleusercontent.com"
    private var running = false

    /** Calls [done] on the main thread with the ID token, or with "cancelled" or "failed". */
    fun start(activity: Activity, done: (token: String?, error: String?) -> Unit) {
        if (running) return
        running = true
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(GetSignInWithGoogleOption.Builder(WEB_CLIENT_ID).build())
            .build()
        CredentialManager.create(activity).getCredentialAsync(
            activity, request, CancellationSignal(), ContextCompat.getMainExecutor(activity),
            object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                override fun onResult(result: GetCredentialResponse) {
                    running = false
                    val credential = result.credential
                    val token = try {
                        if (credential is CustomCredential &&
                            credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                        ) GoogleIdTokenCredential.createFrom(credential.data).idToken else null
                    } catch (_: Exception) {
                        null
                    }
                    done(token, if (token == null) "failed" else null)
                }

                override fun onError(e: GetCredentialException) {
                    running = false
                    Log.w("Pera", "Google sign-in: ${e.type}: ${e.message}")
                    done(null, if (e is GetCredentialCancellationException) "cancelled" else "failed")
                }
            },
        )
    }
}
