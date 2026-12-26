package com.musafir.kiosk

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Button
import android.view.Gravity

class MainActivity : Activity() {

    private lateinit var webView: WebView
    private lateinit var offlineView: LinearLayout
    private val kioskUrl = "https://musafir-3bfe5.web.app/?kiosk=1"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Keep 10-inch tablet screen awake during kiosk service
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#FAF8F5"))
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#FAF8F5"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true // Persist localStorage offline queue & orders
                databaseEnabled = true
                loadWithOverviewMode = true
                useWideViewPort = true
                builtInZoomControls = false
                displayZoomControls = false
                setSupportZoom(false)
                mediaPlaybackRequiresUserGesture = false
                cacheMode = if (isOnline()) WebSettings.LOAD_NO_CACHE else WebSettings.LOAD_CACHE_ELSE_NETWORK
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            }
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return false
                    val host = uri.host ?: ""
                    val scheme = uri.scheme ?: ""
                    // Keep Musafir Cafe & Firebase Auth inside WebView; open payment/email apps externally
                    if (scheme in listOf("mailto", "tel", "revolut", "paypal") ||
                        host.contains("revolut.me") ||
                        host.contains("paypal.com")
                    ) {
                        return try {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                            true
                        } catch (_: Exception) {
                            false
                        }
                    }
                    return false
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    offlineView.visibility = View.GONE
                    webView.visibility = View.VISIBLE
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame == true) {
                        webView.visibility = View.GONE
                        offlineView.visibility = View.VISIBLE
                    }
                }
            }
        }

        offlineView = buildOfflineOverlay()
        offlineView.visibility = View.GONE

        root.addView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        root.addView(offlineView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))

        setContentView(root)
        enableImmersiveKioskMode()

        if (isOnline()) {
            webView.clearCache(false)
        }
        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            val freshUrl = if (isOnline()) "$kioskUrl&t=${System.currentTimeMillis()}" else kioskUrl
            webView.loadUrl(freshUrl)
        }
    }

    private fun buildOfflineOverlay(): LinearLayout {
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#FAF8F5"))
            setPadding(48, 48, 48, 48)
        }
        val title = TextView(this).apply {
            text = "Musafir Cafe · Kiosk POS"
            textSize = 26f
            setTextColor(Color.parseColor("#14532D"))
            gravity = Gravity.CENTER
        }
        val msg = TextView(this).apply {
            text = "No internet connection right now.\nPlease connect Wi-Fi and tap Retry."
            textSize = 16f
            setTextColor(Color.parseColor("#57534E"))
            gravity = Gravity.CENTER
            setPadding(0, 20, 0, 32)
        }
        val retryBtn = Button(this).apply {
            text = "Retry Connection"
            setBackgroundColor(Color.parseColor("#14532D"))
            setTextColor(Color.WHITE)
            setPadding(48, 24, 48, 24)
            setOnClickListener {
                webView.settings.cacheMode = WebSettings.LOAD_DEFAULT
                webView.loadUrl(kioskUrl)
            }
        }
        layout.addView(title)
        layout.addView(msg)
        layout.addView(retryBtn)
        return layout
    }

    private fun isOnline(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val network = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(network) ?: return false
            return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        }
        @Suppress("DEPRECATION")
        return cm.activeNetworkInfo?.isConnected == true
    }

    private fun enableImmersiveKioskMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.let { controller ->
                controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                controller.systemBarsBehavior =
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enableImmersiveKioskMode()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        }
        // In kiosk mode, ignore back press on the main POS screen so customers stay in the app
    }
}
