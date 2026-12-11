package com.table121.cribbage;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityManager;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Table121Window")
public class Table121Window extends Plugin {
    private enum GameShortcut {
        POKER("poker", "brasswick-poker", R.string.poker_name, R.mipmap.brasswick),
        CRIBBAGE("cribbage", "table121-cribbage", R.string.cribbage_name, R.mipmap.ic_launcher);

        final String game, id;
        final int label, icon;

        GameShortcut(String game, String id, int label, int icon) {
            this.game = game;
            this.id = id;
            this.label = label;
            this.icon = icon;
        }

        static GameShortcut from(PluginCall call) {
            for (GameShortcut shortcut : values()) {
                if (shortcut.game.equals(call.getString("game"))) return shortcut;
            }
            call.reject("Choose poker or cribbage.");
            return null;
        }

        ShortcutInfo build(Context context) {
            ComponentName club = new ComponentName(context, GameLauncher.Club.class);
            return new ShortcutInfo.Builder(context, id)
                .setActivity(club)
                .setShortLabel(context.getString(label))
                .setIcon(Icon.createWithResource(context, icon))
                .setIntent(Intent.makeMainActivity(club).putExtra(GameLauncher.PINNED_GAME, game))
                .build();
        }
    }
    private AccessibilityManager accessibility;
    private View content;
    private boolean playing;
    private boolean keepAwake;
    private boolean paused;
    private boolean keyboardVisible;

    private JSObject entryResult() {
        JSObject result = new JSObject();
        result.put("entry", ((MainActivity) getActivity()).getGameEntry());
        return result;
    }

    @PluginMethod public void gameEntry(PluginCall call) { call.resolve(entryResult()); }

    private boolean canPin(ShortcutManager manager, GameShortcut game) {
        return manager != null && manager.isRequestPinShortcutSupported() &&
            manager.getPinnedShortcuts().stream().noneMatch(s -> game.id.equals(s.getId()));
    }

    @PluginMethod public void gameShortcutAvailable(PluginCall call) {
        GameShortcut game = GameShortcut.from(call);
        if (game == null) return;
        try {
            JSObject result = new JSObject();
            result.put("available", canPin(getContext().getSystemService(ShortcutManager.class), game));
            call.resolve(result);
        } catch (IllegalStateException | SecurityException e) {
            call.unavailable("Home screen shortcuts are unavailable.");
        }
    }

    @PluginMethod public void pinGameShortcut(PluginCall call) {
        GameShortcut game = GameShortcut.from(call);
        if (game == null) return;
        try {
            ShortcutManager manager = getContext().getSystemService(ShortcutManager.class);
            boolean requested = canPin(manager, game) && manager.requestPinShortcut(game.build(getContext()), null);
            JSObject result = new JSObject();
            result.put("requested", requested);
            call.resolve(result);
        } catch (IllegalStateException | SecurityException e) {
            call.reject("Your launcher could not add the shortcut.", e);
        }
    }

    private void migratePinnedPoker() {
        ShortcutManager manager = getContext().getSystemService(ShortcutManager.class);
        if (manager == null) return;
        ComponentName oldOwner = new ComponentName(getContext(), GameLauncher.Poker.class);
        try {
            for (ShortcutInfo pin : manager.getPinnedShortcuts()) {
                if (GameShortcut.POKER.id.equals(pin.getId()) && oldOwner.equals(pin.getActivity()) && !pin.isImmutable()) {
                    manager.updateShortcuts(java.util.List.of(GameShortcut.POKER.build(getContext())));
                    return;
                }
            }
        } catch (IllegalStateException | SecurityException ignored) {
            // The old explicit target still works if the launcher is locked.
        }
    }

    @PluginMethod public void openGame(PluginCall call) {
        String entry = call.getString("entry", "");
        if (!java.util.Set.of("clubhouse", "poker", "cribbage").contains(entry)) {
            call.reject("Unknown game");
            return;
        }
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).setGameEntry(entry);
            call.resolve(entryResult());
        });
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        if (!ClubhouseUpdateJob.TAP.equals(intent.getAction())) notifyListeners("gameEntryChanged", entryResult());
    }
    private final AccessibilityManager.TouchExplorationStateChangeListener explorationChanged =
        enabled -> applyNavigation();

    @Override
    public void load() {
        migratePinnedPoker();
        getActivity().runOnUiThread(() -> {
            accessibility = getContext().getSystemService(AccessibilityManager.class);
            accessibility.addTouchExplorationStateChangeListener(explorationChanged);
            content = (View) getBridge().getWebView().getParent();
            content.setBackgroundColor(getContext().getColor(R.color.table121_ink));
            ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
                int hardware = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
                int ime = WindowInsetsCompat.Type.ime();
                Insets safe = insets.getInsets(hardware | ime);
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                boolean visible = insets.isVisible(ime);
                if (keyboardVisible != visible) {
                    keyboardVisible = visible;
                    applyNavigation();
                }
                // The WebView and its dialog top layer are already inside the safe rectangle.
                // Deliver updated zeroes on rotation/IME changes instead of dropping the dispatch.
                return new WindowInsetsCompat.Builder(insets)
                    .setDisplayCutout(null)
                    .setInsets(hardware | ime, Insets.NONE)
                    .setInsetsIgnoringVisibility(hardware, Insets.NONE)
                    .setVisible(hardware | ime, false)
                    .build();
            });
            ViewCompat.requestApplyInsets(content);
        });
    }

    @PluginMethod
    public void setPrivateHandoff(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled"));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (enabled) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            call.resolve();
        });
    }

    @PluginMethod
    public void setPlaying(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled"));
        Boolean pokerTable = call.getBoolean("pokerTable");
        getActivity().runOnUiThread(() -> {
            if (pokerTable != null) ((MainActivity) getActivity()).setPokerTableOrientation(pokerTable);
            playing = enabled;
            applyNavigation();
            call.resolve();
        });
    }

    private void applyNavigation() {
        Window window = getActivity().getWindow();
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        if (playing && !keyboardVisible && !accessibility.isTouchExplorationEnabled()) {
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsetsCompat.Type.navigationBars());
        } else {
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
            bars.show(WindowInsetsCompat.Type.navigationBars());
        }
    }

    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled"));
        getActivity().runOnUiThread(() -> {
            keepAwake = enabled;
            applyWakeFlag();
            call.resolve();
        });
    }

    private void applyWakeFlag() {
        Window window = getActivity().getWindow();
        if (keepAwake && !paused) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @Override
    protected void handleOnPause() {
        paused = true;
        applyWakeFlag();
    }

    @Override
    protected void handleOnResume() {
        paused = false;
        applyWakeFlag();
        if (content != null) getActivity().runOnUiThread(this::applyNavigation);
    }

    @Override
    protected void handleOnDestroy() {
        keepAwake = false;
        applyWakeFlag();
        if (accessibility != null) accessibility.removeTouchExplorationStateChangeListener(explorationChanged);
        if (content != null) ViewCompat.setOnApplyWindowInsetsListener(content, null);
    }
}
