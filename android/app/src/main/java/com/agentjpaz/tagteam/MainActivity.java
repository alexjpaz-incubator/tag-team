package com.agentjpaz.tagteam;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import com.agentjpaz.updater.UpdateNow;

/** The web app, full screen, with what a page can't do itself: Android's own print window, and updates. */
public final class MainActivity extends Activity {
    /** What the page calls: window.TagTeamAndroid. */
    static final String BRIDGE = "TagTeamAndroid";
    private static final int LONGEST_JOB_NAME = 60;

    private WebView web;

    /** The page an intent asks for. Any app can send one, so only our own address counts. */
    static String pageOf(Intent intent) {
        Uri url = intent.getData();
        return url != null && isApp(url) ? url.toString() : null;
    }

    static boolean isApp(Uri url) {
        Uri base = Uri.parse(BuildConfig.BASE_URL);
        return "https".equals(url.getScheme()) && base.getAuthority().equals(url.getAuthority());
    }

    /** Letter paper with no margins: the pages are drawn at their true size, edge to edge. */
    static PrintAttributes letter() {
        return new PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.NA_LETTER)
                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                .build();
    }

    /** The name of the print job, which is also the name of a saved PDF. The page sends it, so it is tidied. */
    static String jobName(String asked, String fallback) {
        String name = asked == null ? "" : asked.replaceAll("[\\p{Cntrl}/\\\\:*?\"<>|]+", " ").trim();
        if (name.length() > LONGEST_JOB_NAME) name = name.substring(0, LONGEST_JOB_NAME).trim();
        return name.isEmpty() ? fallback : name;
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setUserAgentString(settings.getUserAgentString() + " TagTeamAndroid/" + BuildConfig.VERSION_CODE);
        web.setWebViewClient(new Client());
        web.addJavascriptInterface(new Bridge(), BRIDGE);
        FrameLayout frame = new FrameLayout(this);
        frame.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        keepClearOfSystemBars(frame);
        setContentView(frame);

        if (state == null || web.restoreState(state) == null) {
            String page = pageOf(getIntent());
            web.loadUrl(page == null ? BuildConfig.BASE_URL + "/" : page);
        }
    }

    /** The Print shortcut was used while the app was open. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String page = pageOf(intent);
        if (page != null) web.loadUrl(page);
    }

    /** From Android 15 apps draw under the status bar and keyboard unless they make room. */
    private static void keepClearOfSystemBars(FrameLayout frame) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        web.onResume();
    }

    @Override
    protected void onStop() {
        super.onStop();
        web.onPause();
        // Save the sign-in.
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Whether the page on screen is the app itself, not the sign-in or anything else. */
    private boolean showsApp() {
        String url = web == null ? null : web.getUrl();
        return url != null && isApp(Uri.parse(url)) && !isFinishing();
    }

    /** Opens Android's print window on the pages the page has laid out (its print styles hide the rest). */
    private void printPages(String name) {
        if (!showsApp()) return;
        String job = jobName(name, getString(R.string.print_job));
        PrintManager printer = (PrintManager) getSystemService(PRINT_SERVICE);
        printer.print(job, new Told(web.createPrintDocumentAdapter(job)), letter());
    }

    private void updateNow() {
        UpdateNow.check(this, state -> {
            if (isFinishing()) return;
            int said = state == UpdateNow.NEWEST ? R.string.update_newest
                    : state == UpdateNow.INSTALLING ? R.string.update_installing
                    : state == UpdateNow.OFF ? R.string.update_off : R.string.update_failed;
            Toast.makeText(this, said, Toast.LENGTH_LONG).show();
        });
    }

    /** What the page can ask of the app. Android calls these off the main thread. */
    private final class Bridge {
        @JavascriptInterface
        public void print(String name) {
            runOnUiThread(() -> printPages(name));
        }

        @JavascriptInterface
        public void update() {
            runOnUiThread(() -> {
                if (showsApp()) updateNow();
            });
        }

        @JavascriptInterface
        public int version() {
            return BuildConfig.VERSION_CODE;
        }
    }

    /** The web view's own pages, and a word to the page when the print window closes, as a browser gives. */
    private final class Told extends PrintDocumentAdapter {
        private final PrintDocumentAdapter pages;

        Told(PrintDocumentAdapter pages) {
            this.pages = pages;
        }

        @Override
        public void onStart() {
            pages.onStart();
        }

        @Override
        public void onLayout(PrintAttributes old, PrintAttributes now, CancellationSignal cancel,
                LayoutResultCallback callback, Bundle extras) {
            pages.onLayout(old, now, cancel, callback, extras);
        }

        @Override
        public void onWrite(PageRange[] ranges, ParcelFileDescriptor to, CancellationSignal cancel,
                WriteResultCallback callback) {
            pages.onWrite(ranges, to, cancel, callback);
        }

        @Override
        public void onFinish() {
            pages.onFinish();
            if (web != null) web.evaluateJavascript("dispatchEvent(new Event('afterprint'))", null);
        }
    }

    private final class Client extends WebViewClient {
        private boolean signedIn;

        /** Sign-in pages stay here. A link from the app to somewhere else opens in the browser. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String from = view.getUrl();
            boolean leaving = request.hasGesture() && from != null && isApp(Uri.parse(from)) && !isApp(url);
            boolean download = isApp(url) && url.getPath() != null && url.getPath().endsWith(".apk");
            if (!request.isForMainFrame() || (!leaving && !download)) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
            } catch (ActivityNotFoundException e) {
                return false;
            }
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (signedIn || !isApp(Uri.parse(url))) return;
            signedIn = true;
            CookieManager.getInstance().flush();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame() || isFinishing()) return;
            new AlertDialog.Builder(MainActivity.this)
                    .setMessage(R.string.offline)
                    .setPositiveButton(R.string.try_again, (dialog, which) -> view.reload())
                    .show();
        }
    }
}
