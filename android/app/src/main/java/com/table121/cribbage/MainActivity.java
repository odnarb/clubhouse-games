package com.table121.cribbage;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import com.getcapacitor.WebViewListener;
import android.app.ActivityManager;
import android.graphics.Color;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.os.Bundle;
import android.webkit.WebView;
import android.window.SplashScreenView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;

public class MainActivity extends BridgeActivity {
    private SplashScreenView launchCover;
    private boolean firstWebFrame;
    private String gameEntry = "cribbage";
    private boolean loadingBridge = true;

    private static String destination(Intent intent) {
        if (intent == null) return "cribbage";
        if (GameLauncher.OPEN_POKER.equals(intent.getAction())) return "poker";
        if (ClubhouseUpdateJob.TAP.equals(intent.getAction())) return "clubhouse";
        if (GameLauncher.OPEN_CLUB.equals(intent.getAction())) return "clubhouse";
        return "cribbage";
    }

    String getGameEntry() { return gameEntry; }

    void setGameEntry(String value) {
        gameEntry = value;
        if (bridge != null) {
            PluginHandle local = bridge.getPlugin("Table121Local");
            if (local != null && local.getInstance() instanceof Table121LocalPlugin plugin) plugin.updateAlertVisibility();
        }
        if (!"poker".equals(value)) setPokerTableOrientation(false);
    }

    void setPokerTableOrientation(boolean atTable) {
        int rotation = atTable && "poker".equals(gameEntry)
            ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        if (getRequestedOrientation() != rotation) setRequestedOrientation(rotation);
    }

    @Override protected void onNewIntent(Intent intent) {
        if (!loadingBridge && intent != null) {
            setIntent(intent);
            if (!ClubhouseUpdateJob.TAP.equals(intent.getAction())) setGameEntry(destination(intent));
        }
        super.onNewIntent(intent);
    }

    @Override public void onSaveInstanceState(Bundle state) {
        state.putString("clubhouse.gameEntry", gameEntry);
        super.onSaveInstanceState(state);
    }

    private void showWebFrame(WebView view) {
        if (firstWebFrame) return;
        view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
            @Override public void onComplete(long id) {
                firstWebFrame = true;
                if (launchCover != null) {
                    launchCover.remove();
                    launchCover = null;
                }
            }
        });
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        setGameEntry(savedInstanceState == null ? destination(getIntent())
            : savedInstanceState.getString("clubhouse.gameEntry", destination(getIntent())));
        registerPlugin(Table121LocalPlugin.class);
        registerPlugin(Table121Window.class);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override public void onPageCommitVisible(WebView view, String url) {
                // A committed navigation can still be blank while its first image decodes.
                view.evaluateJavascript("Boolean(document.getElementById('root')?.firstElementChild || " +
                    "document.querySelector('.club-launch-mark img')?.naturalWidth)",
                    ready -> { if ("true".equals(ready)) showWebFrame(view); });
            }
            @Override public void onPageLoaded(WebView view) { showWebFrame(view); }
        });
        super.onCreate(savedInstanceState);
        // All three home shortcuts share this task in Android's Recents view.
        setTaskDescription(new ActivityManager.TaskDescription(getString(R.string.app_name), getApplicationInfo().icon));
        loadingBridge = false;
        // Leave Android's branded starting surface above the WebView until its first
        // drawable frame is ready. The WebView can render normally underneath it.
        getSplashScreen().setOnExitAnimationListener(splash -> {
            if (firstWebFrame || bridge == null) splash.remove();
            else launchCover = splash;
        });
        if (BuildConfig.DEBUG && bridge.getConfig().getPluginConfiguration("Table121Local").getBoolean("enabled", false)) {
            // This edition serves its complete UI from packaged assets. Only the
            // restricted native plugin may contact a local server; never the WebView.
            bridge.getWebView().getSettings().setBlockNetworkLoads(true);
        }
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        getWindow().getDecorView().setBackgroundColor(getColor(R.color.table121_ink));
    }
}
