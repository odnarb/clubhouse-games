package com.table121.cribbage;

import com.getcapacitor.BridgeActivity;
import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Table121LocalPlugin.class);
        super.onCreate(savedInstanceState);
        if (BuildConfig.DEBUG && bridge.getConfig().getPluginConfiguration("Table121Local").getBoolean("enabled", false)) {
            // This edition serves its complete UI from packaged assets. Only the
            // restricted native plugin may contact a local server; never the WebView.
            bridge.getWebView().getSettings().setBlockNetworkLoads(true);
        }
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        getWindow().getDecorView().setBackgroundColor(getColor(R.color.table121_ink));
    }
}
