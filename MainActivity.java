package com.alexandre.focus;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StepCounterPlugin.class);
        registerPlugin(HealthPlugin.class);
        registerPlugin(OcrPlugin.class);
        registerPlugin(WatchLink.Link.class);
        super.onCreate(savedInstanceState);
    }
}
