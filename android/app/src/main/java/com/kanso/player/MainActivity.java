package com.kanso.player;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.kanso.player.plugins.KansoAudioPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(KansoAudioPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
