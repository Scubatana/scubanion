package com.scubatana.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

	@Override
	public void onCreate(Bundle savedInstanceState) {
		registerPlugin(StepCounterPlugin.class);
		registerPlugin(PositionPlugin.class);
		registerPlugin(NfcPlugin.class);
		registerPlugin(PhotoCapturePlugin.class);
		super.onCreate(savedInstanceState);
	}
}
