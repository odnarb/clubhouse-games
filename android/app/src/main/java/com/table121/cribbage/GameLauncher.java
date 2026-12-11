package com.table121.cribbage;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** The app icon opens the chooser. User-pinned shortcuts open their game in the same task. */
public abstract class GameLauncher extends Activity {
    static final String OPEN_POKER = "com.table121.cribbage.OPEN_POKER";
    static final String OPEN_CLUB = "com.table121.cribbage.OPEN_CLUB";
    static final String PINNED_GAME = "com.table121.cribbage.PINNED_GAME";

    public static final class Poker extends GameLauncher {}
    public static final class Club extends GameLauncher {}

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String game = getIntent().getStringExtra(PINNED_GAME);
        String action = OPEN_CLUB;
        if (this instanceof Poker || "poker".equals(game)) action = OPEN_POKER;
        else if ("cribbage".equals(game)) action = Intent.ACTION_MAIN;
        startActivity(new Intent(this, MainActivity.class)
            .setAction(action)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        finish();
    }
}
