package com.narzalcaide.pera

import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.webkit.JsResult
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONException
import org.json.JSONObject

/** Opens the live Pera web app and adds what a web page can't do inside an app: Back, saving files, matching bars. */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var root: View
    private lateinit var offline: View
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var toSave: String? = null
    private var action: String? = null // from a widget, tile or shortcut, until the page can take it
    private var wantKeyboard = false
    private val prefs by lazy { getSharedPreferences("app", Context.MODE_PRIVATE) }

    private val pickFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data))
        fileCallback = null
    }

    private val pickGmail = registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
        GmailAccess.onPicked(this, result.resultCode, result.data)
    }

    private val saveFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val text = toSave
        toSave = null
        val uri = result.data?.data
        if (result.resultCode != RESULT_OK || uri == null || text == null) return@registerForActivityResult
        val ok = try {
            contentResolver.openOutputStream(uri, "wt")?.use { it.write(text.toByteArray()) } != null
        } catch (_: Exception) {
            false
        }
        Toast.makeText(this, if (ok) "Saved" else "Couldn't save the file", Toast.LENGTH_SHORT).show()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        root = findViewById(R.id.root)
        web = findViewById(R.id.web)
        offline = findViewById(R.id.offline)
        paint(prefs.getString("color", null))

        // Keep the page out from under the status bar, nav bar, cutout and keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime(),
            )
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.webViewClient = Client()
        web.webChromeClient = Chrome()
        // Only Pera's own site can talk to the app.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "PeraAndroid", setOf(ORIGIN)) { _, message, _, isMainFrame, _ ->
                if (isMainFrame) message.data?.let(::receive)
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, BRIDGE, setOf(ORIGIN))
        }

        findViewById<View>(R.id.retry).setOnClickListener { web.loadUrl(START_URL) }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = back()
        })

        if (savedInstanceState == null) handleLink(intent)
        web.loadUrl(START_URL)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleLink(intent)
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        Updater.checkInBackground(this)
    }

    override fun onPause() {
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    /** Closes what's open on the page, then goes to Home, then leaves the app. */
    private fun back() {
        if (offline.visibility == View.VISIBLE) {
            moveTaskToBack(true)
            return
        }
        web.evaluateJavascript("!!(window.peraBack && peraBack())") { handled ->
            if (handled != "true") moveTaskToBack(true)
        }
    }

    /** A tap on the widget, tile or a shortcut. Reopening Pera from recents brings the same intent back, so skip that. */
    private fun handleLink(intent: Intent) {
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        action = QuickAdd.args(intent.data) ?: return
        wantKeyboard = intent.data == QuickAdd.ADD // a saved entry is already filled in and only needs Save
        runAction()
    }

    /** Pera holds the action itself until it's signed in and ready. Here it only waits for the page to exist. */
    private fun runAction() {
        val args = action ?: return
        web.evaluateJavascript("window.peraAction ? String(peraAction(...$args)) : ''") { result ->
            if (result != "\"true\"" && result != "\"false\"") return@evaluateJavascript // not loaded yet: onPageFinished tries again
            if (action == args) action = null
            if (result == "\"true\"") showKeyboard()
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && action == null) showKeyboard()
    }

    private fun showKeyboard() {
        if (!wantKeyboard || !hasWindowFocus()) return // not in front yet: onWindowFocusChanged tries again
        if (!web.hasFocus()) web.requestFocus() // asking again would move to the page's next button
        web.evaluateJavascript("(i => !!i && (i.focus(), true))(document.querySelector('#qa.on #qin'))") { open ->
            if (open != "true" || !wantKeyboard) return@evaluateJavascript // not open yet: the page's "add" message tries again
            wantKeyboard = false
            // Not WindowInsetsController: it asks for focus again, which moves the cursor out of the field.
            getSystemService(InputMethodManager::class.java).showSoftInput(web, 0)
        }
    }

    private fun receive(text: String) {
        val msg = try {
            JSONObject(text)
        } catch (_: JSONException) {
            return
        }
        when (msg.optString("type")) {
            "color" -> {
                val color = msg.optString("color")
                prefs.edit().putString("color", color).apply()
                paint(color)
            }
            "saved" -> QuickAdd.setSaved(this, msg.optJSONArray("saved") ?: return)
            "lang" -> QuickAdd.setLang(this, msg.optString("lang"))
            "add" -> showKeyboard()
            "google" -> GoogleSignIn.start(this) { token, error ->
                val args = listOf(token, error).joinToString(",") { it?.let(JSONObject::quote) ?: "null" }
                if (!isDestroyed) web.evaluateJavascript("if (window.peraGoogle) peraGoogle($args)", null)
            }
            "gmail" -> if (msg.optString("op") == "revoke") GmailAccess.revoke(this) else
                GmailAccess.token(this, msg.optBoolean("interactive"), pickGmail) { token, error ->
                    val args = listOf(JSONObject.quote(token ?: ""), GmailAccess.expiresIn.toString(), JSONObject.quote(error ?: "")).joinToString(",")
                    if (!isDestroyed) web.evaluateJavascript("if (window.peraGmailDone) peraGmailDone($args)", null)
                }
            "save" -> {
                val name = msg.optString("name").substringAfterLast('/').ifBlank { "pera.txt" }
                toSave = msg.optString("text")
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(if (name.endsWith(".csv")) "text/csv" else "application/json")
                    .putExtra(Intent.EXTRA_TITLE, name)
                try {
                    saveFile.launch(intent)
                } catch (_: ActivityNotFoundException) {
                    toSave = null
                    Toast.makeText(this, "No app here can save files", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    /** Puts the page's own background (Light, Dim or Dark in Pera's Settings) behind the status and nav bars. */
    private fun paint(hex: String?) {
        val color = try {
            Color.parseColor(hex ?: return)
        } catch (_: IllegalArgumentException) {
            return
        }
        root.setBackgroundColor(color)
        web.setBackgroundColor(color)
        val light = ColorUtils.calculateLuminance(color) > 0.5
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            if (!request.isForMainFrame || (uri.scheme == "https" && uri.host == HOST)) return false
            // Other sites (the Gmail template, help links) open outside the app.
            try {
                startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
            } catch (_: ActivityNotFoundException) {
            }
            return true
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) offline.visibility = View.VISIBLE
        }

        override fun onPageFinished(view: WebView, url: String?) {
            runAction()
            if (offline.visibility != View.VISIBLE) return
            // Finished can also mean Android's own error page, so look for Pera itself.
            view.evaluateJavascript("!!document.getElementById('app')") { if (it == "true") offline.visibility = View.GONE }
        }

        /** Android can close the page's process to free memory. Start over instead of crashing. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            recreate()
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        // Restore a backup (input type=file).
        override fun onShowFileChooser(
            webView: WebView,
            filePathCallback: ValueCallback<Array<Uri>>,
            fileChooserParams: FileChooserParams,
        ): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = filePathCallback
            return try {
                pickFile.launch(fileChooserParams.createIntent())
                true
            } catch (_: ActivityNotFoundException) {
                fileCallback = null
                false
            }
        }

        // Plain dialogs, without "The page at pera.narzangelo.com says".
        override fun onJsAlert(view: WebView, url: String?, message: String?, result: JsResult): Boolean {
            AlertDialog.Builder(this@MainActivity).setMessage(message)
                .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }

        override fun onJsConfirm(view: WebView, url: String?, message: String?, result: JsResult): Boolean {
            AlertDialog.Builder(this@MainActivity).setMessage(message)
                .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
                .setNegativeButton(android.R.string.cancel) { _, _ -> result.cancel() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }
    }

    companion object {
        const val HOST = "pera.narzangelo.com"
        const val ORIGIN = "https://$HOST"
        const val START_URL = "$ORIGIN/"

        // Runs before the page's own code. "ios-app" is the class Pera's CSS uses for "inside the phone app": it hides
        // keyboard hints and the install step. "native-google" and the webkit handler are the iPhone app's way of running
        // Continue with Google outside the page; here they lead to GoogleSignIn.
        // Pera's code is private to its own scope, so Back uses the same keys and buttons a person would.
        private val BRIDGE = """
(function () {
  if (window.top !== window) return;
  var root = document.documentElement;
  function post(m) { if (window.PeraAndroid) PeraAndroid.postMessage(JSON.stringify(m)); }
  function tag() { (document.documentElement || root).classList.add("ios-app", "android-app"); if (window.PeraAndroid) document.documentElement.classList.add("native-google"); }
  if (root) tag();
  if (window.PeraAndroid) {
    window.peraNativeGoogle = true;
    window.peraNativeGmail = true;
    window.webkit = { messageHandlers: {
      peraGoogle: { postMessage: function () { post({ type: "google" }); } },
      peraGmail: { postMessage: function (m) { post({ type: "gmail", op: m && m.op, interactive: !!(m && m.interactive) }); } } } };
  }
  window.peraShare = function (name, text) { post({ type: "save", name: name, text: text }); };
  function on(id) { var e = document.getElementById(id); return !!e && e.classList.contains("on"); }
  function esc() { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); }
  window.peraBack = function () {
    var app = document.getElementById("app");
    if (!app || app.hidden) return false;
    if (on("qa") || on("modal")) { esc(); return true; }
    var back = document.querySelector('#main [data-act="back"]');
    if (back) { back.click(); return true; }
    var home = document.querySelector('#nav [data-go="home"]');
    if (home && !home.classList.contains("on")) { home.click(); return true; }
    return false;
  };
  document.addEventListener("DOMContentLoaded", function () {
    tag();
    function lang() { post({ type: "lang", lang: document.documentElement.lang }); }
    new MutationObserver(lang).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    lang();
    var qa = document.getElementById("qa");
    if (qa) new MutationObserver(function () { if (on("qa")) post({ type: "add" }); }).observe(qa, { attributes: true, attributeFilter: ["class"] });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    function color() { post({ type: "color", color: meta.content }); }
    new MutationObserver(color).observe(meta, { attributes: true, attributeFilter: ["content"] });
    color();
  });
})();
"""
    }
}
